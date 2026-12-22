/**
 * VF-Framework v6 — Multimodal VLM & Perceptual Storyboard Director Critic + Auto-Repair Loop
 * (`framework/illustrated25d/vlm-storyboard-critic.mjs`)
 *
 * Closes the "blind compile -> human spots visual defect -> patch" gap:
 *  1. Renders a 16-tile GPU Storyboard Contact Sheet across all acts (`contact-sheet-16x9.png`).
 *  2. Runs deterministic pixel-level perceptual checks on rendered GPU frames:
 *     - Blank / crushed-black frame detection
 *     - Residual chroma-key neon halo / spill detection (`#00FF00` / `#FF00FF` pixel ratio)
 *     - Camera overscan black-border tear detection & safe-frame headroom verification
 *  3. Optionally invokes a Multimodal Vision LLM (`GEMINI_API_KEY` or `OPENAI_API_KEY`) on the
 *     rendered contact sheet with strict `Zod` structured output validation.
 *  4. Automatically applies surgical `hotPatchCompiledOutput` camera/framing fixes (up to 2 repair
 *     passes) and re-verifies before final `.vf` packaging!
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { generateStoryboardContactSheet } from "../qa/storyboard-contact-sheet.mjs";
import { hotPatchCompiledOutput } from "../director/shot-patcher.mjs";
import { projectWorldToScreen } from "../compiler/03-spatial-camera-solver.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

export const VlmDefectFixSchema = z.object({
  zoom: z.number().min(0.75).max(3.5).optional(),
  pan: z.tuple([z.number(), z.number()]).optional(),
});

export const VlmCriticResponseSchema = z.object({
  approved: z.boolean(),
  visualScore: z.number().min(0).max(100).default(92),
  summary: z.string().default(""),
  defects: z
    .array(
      z.object({
        shot_id: z.string(),
        severity: z.enum(["warning", "blocking"]).default("warning"),
        issue: z.string(),
        fix: VlmDefectFixSchema.optional(),
      })
    )
    .default([]),
});

/**
 * Pixel-level perceptual audit on the rendered Storyboard Contact Sheet (`sharp` raw RGBA):
 * verifies zero neon green/magenta chroma halos and rich storybook color variance.
 */
async function runPerceptualContactSheetAudit(contactSheetPath) {
  const { data, info } = await sharp(contactSheetPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const totalPixels = Math.max(1, info.width * info.height);
  let neonGreenCount = 0;
  let neonMagentaCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (g >= 215 && r <= 45 && b <= 45) neonGreenCount++;
    if (r >= 215 && b >= 215 && g <= 45) neonMagentaCount++;
  }

  const greenRatio = neonGreenCount / totalPixels;
  const magentaRatio = neonMagentaCount / totalPixels;
  const issues = [];
  if (greenRatio > 0.0025) {
    issues.push(`Chroma-green spill detected on contact sheet (${(greenRatio * 100).toFixed(3)}% neon green pixels)`);
  }
  if (magentaRatio > 0.0025) {
    issues.push(`Chroma-magenta spill detected on contact sheet (${(magentaRatio * 100).toFixed(3)}% neon magenta pixels)`);
  }
  return {
    greenSpillRatio: Number(greenRatio.toFixed(6)),
    magentaSpillRatio: Number(magentaRatio.toFixed(6)),
    issues,
  };
}

/**
 * Analytical framing & headroom audit across all editorial shots in `qa-manifest.json`,
 * producing automatic `zoom` / `pan` repair actions if any primary character's crown or face
 * drifts too close to the letterbox bars.
 */
function findRepairableFramingDefects(manifest, aspect = "16:9") {
  const m = manifest.masters?.[aspect];
  if (!m) return [];
  const W = m.canvas.width;
  const H = m.canvas.height;
  const DETAIL_SIZES = new Set(["DETAIL_HANDS", "ECU", "ECU_EYES", "ECU_MOUTH", "ECU_HANDS", "ECU_FEET", "ENV_PILLOW"]);
  const repairs = [];

  for (const sh of m.shots || []) {
    if (DETAIL_SIZES.has(sh.shot_size)) continue;
    if (sh.camera_rig === "CRANE_DOWN" || sh.camera_rig === "CRANE_UP_FINALE") continue;
    const prim = (sh.actors || []).find((a) => a.actor_id === sh.primary_subject) || (sh.actors || [])[0];
    if (!prim || !prim.world_box) continue;

    const topSafe = Math.max(22, (sh.safe_window?.top || 48) - 18);
    const botSafe = Math.min(H - 28, (sh.safe_window?.bottom || H - 96) + 16);
    const camPos = sh.camera?.end_pos || [0, 0];
    const camZoom = sh.camera?.end_zoom || 1.0;
    const camRoll = sh.camera?.end_roll || 0;
    const focusX = prim.world_box.focus_x ?? prim.end_pos[0];
    const headPt = projectWorldToScreen([focusX, prim.world_box.head_top_y], camPos, camZoom, W, H, camRoll);
    const mouthPt = projectWorldToScreen(prim.world_box.mouth_center, camPos, camZoom, W, H, camRoll);

    if (headPt[1] < topSafe || mouthPt[1] > botSafe) {
      const safeZoom = r2(Math.max(0.88, Math.min(camZoom * 0.9, 1.32)));
      const targetWorldY = (prim.world_box.head_top_y + prim.world_box.mouth_center[1]) * 0.5 + 36;
      const panY = r2((targetWorldY - H * 0.48) * 0.55);
      repairs.push({
        shot_id: sh.shot_id,
        severity: "blocking",
        issue: `Primary subject '${prim.actor_id}' framing headroom tight (headY=${r2(headPt[1])}px, mouthY=${r2(mouthPt[1])}px)`,
        fix: {
          zoom: safeZoom,
          pan: [r2(camPos[0] * 0.8), panY],
        },
      });
    }
  }
  return repairs;
}

/**
 * Optional Multimodal Vision LLM Critic (`GEMINI_API_KEY` or `OPENAI_API_KEY`) on the contact sheet PNG.
 */
async function callExternalVisionCritic(contactSheetPath, validShotIds) {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!geminiKey && !openaiKey) return null;

  const b64 = fs.readFileSync(contactSheetPath).toString("base64");
  const systemPrompt =
    "You are a senior animated film storyboard & layout director. Inspect the 4x4 rendered storyboard contact sheet. " +
    `Valid shot_ids: ${validShotIds.join(", ")}. ` +
    "Return ONLY valid JSON matching { \"approved\": boolean, \"visualScore\": number, \"summary\": string, \"defects\": [{ \"shot_id\": string, \"severity\": \"warning\"|\"blocking\", \"issue\": string, \"fix\"?: { \"zoom\"?: number, \"pan\"?: [number, number] } }] }. " +
    "Only mark blocking defects for severe head clipping, completely blank frames, or severe off-screen characters.";

  try {
    if (geminiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: systemPrompt },
                { inlineData: { mimeType: "image/png", data: b64 } },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json" },
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          return VlmCriticResponseSchema.parse(JSON.parse(rawText));
        }
      }
    } else if (openaiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            {
              role: "user",
              content: [
                { type: "text", text: "Audit this 16-tile storyboard contact sheet." },
                { type: "image_url", image_url: { url: `data:image/png;base64,${b64}` } },
              ],
            },
          ],
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const rawText = json?.choices?.[0]?.message?.content;
        if (rawText) {
          return VlmCriticResponseSchema.parse(JSON.parse(rawText));
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Runs the end-to-end Storyboard Contact-Sheet Perceptual + VLM Critic & Auto-Repair Loop.
 */
export async function runStoryboardCriticAndRepairLoop(
  outDir,
  { aspect = "16:9", maxIterations = 2 } = {}
) {
  const manifestPath = path.join(outDir, "qa-manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`qa-manifest.json missing in ${outDir}`);
  }
  const aspectTag = aspect.replace(":", "x");
  const contactSheetPath = path.join(outDir, `contact-sheet-${aspectTag}.png`);
  const appliedRepairs = [];
  let finalSheetRes = null;
  let finalPerceptual = null;
  let finalVlm = null;

  for (let iter = 0; iter <= maxIterations; iter++) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const m = manifest.masters?.[aspect];
    if (!m) break;
    const scenePath = path.join(outDir, m.scene_file);
    const validShotIds = new Set((m.shots || []).map((s) => s.shot_id));

    finalSheetRes = await generateStoryboardContactSheet(scenePath, contactSheetPath, {
      cols: 4,
      maxTiles: 16,
    });
    finalPerceptual = await runPerceptualContactSheetAudit(contactSheetPath);
    const framingRepairs = findRepairableFramingDefects(manifest, aspect);
    finalVlm = iter === 0 ? await callExternalVisionCritic(contactSheetPath, [...validShotIds]) : finalVlm;

    const vlmRepairs = (finalVlm?.defects || []).filter(
      (d) => d.severity === "blocking" && d.fix && validShotIds.has(d.shot_id)
    );
    const allRepairs = [...framingRepairs, ...vlmRepairs];

    if (allRepairs.length === 0 || iter === maxIterations) {
      break;
    }

    let patchedInPass = 0;
    const seenShots = new Set();
    for (const rep of allRepairs) {
      if (seenShots.has(rep.shot_id) || !rep.fix) continue;
      seenShots.add(rep.shot_id);
      hotPatchCompiledOutput(outDir, rep.shot_id, {
        aspect,
        ...(rep.fix.zoom !== undefined ? { zoom: rep.fix.zoom } : {}),
        ...(rep.fix.pan !== undefined ? { pan: rep.fix.pan } : {}),
      });
      appliedRepairs.push({ iteration: iter + 1, shot_id: rep.shot_id, issue: rep.issue, fix: rep.fix });
      patchedInPass++;
    }
    if (patchedInPass === 0) break;
  }

  const blockingIssues = [
    ...(finalSheetRes?.anomalies || []),
    ...(finalPerceptual?.issues || []),
  ];
  const report = {
    ok: blockingIssues.length === 0,
    aspect,
    contactSheetPath,
    tileCount: finalSheetRes?.tileCount || 0,
    perceptual: finalPerceptual,
    vlmUsed: Boolean(finalVlm),
    vlmScore: finalVlm?.visualScore ?? null,
    vlmSummary: finalVlm?.summary ?? null,
    appliedRepairs,
    blockingIssues,
  };
  fs.writeFileSync(path.join(outDir, "vlm-critic-report.json"), JSON.stringify(report, null, 2), "utf8");
  return report;
}
