/**
 * VF-Production: Surgical Auto-Heal Loop
 * (`framework/production/surgical-auto-heal.mjs`)
 *
 * Closes the loop between pure-vector QA gates (`project-lint-gate`, `canon-fidelity-gate`),
 * targeted single-shot patching, and ShotGrid/Kitsu `StudioReviewStore` escalation.
 *
 * Only failing shots are patched (zero collateral impact on passing shots). Runs up to
 * `maxRounds` (default 2); any unresolved error is automatically logged into SQLite
 * review notes with `CHANGES_REQUESTED` status for director sign-off.
 */
import { synthesizeTurnaroundViewLayers } from "../animation/turnaround-and-principles.mjs";

const r2 = (n) => Number(Number(n).toFixed(2));

/**
 * Maps a single QA diagnostic finding into a deterministic surgical fix plan.
 */
export function planSurgicalFix(finding) {
  const code = String(finding.code || finding.gate || "");
  const msg = String(finding.message || "");
  const key = `${code} ${msg}`.toLowerCase();

  if (key.includes("onearmoccluded") || key.includes("onearmfrozen") || key.includes("arm_occluded")) {
    return {
      shotId: finding.shotId,
      code,
      action: "boost_secondary_arm_and_z",
      patch: { armZBoost: 2, secondaryArmWaveDeg: 14 },
    };
  }
  if (key.includes("crownclipped") || key.includes("framing") || key.includes("out_of_bounds") || key.includes("offscreen")) {
    return {
      shotId: finding.shotId,
      code,
      action: "pull_camera_out",
      patch: { zoomScale: 0.88, panOffsetY: -18 },
    };
  }
  if (key.includes("backturn") || key.includes("turnaround") || key.includes("yaw")) {
    return {
      shotId: finding.shotId,
      code,
      action: "apply_turnaround_adaptation",
      patch: { relativeAngleDeg: Number(finding.expectedAngleDeg ?? 180) },
    };
  }
  if (key.includes("pivotdrift") || key.includes("deformpivot")) {
    return {
      shotId: finding.shotId,
      code,
      action: "normalize_deform_pivot",
      patch: { recenterPivot: true },
    };
  }
  if (key.includes("supinetwineyes") || key.includes("supinehorizontalmouth") || key.includes("supine")) {
    return {
      shotId: finding.shotId,
      code,
      action: "switch_supine_profile_rig",
      patch: { pose: "supine_profile" },
    };
  }
  if (key.includes("narration") || key.includes("uncovered")) {
    return {
      shotId: finding.shotId,
      code,
      action: "inject_narration_bridge",
      patch: { bridgeText: finding.suggestedNarration || "（旁白承接当前剧情转折）" },
    };
  }
  return {
    shotId: finding.shotId,
    code,
    action: "escalate_to_review",
    patch: null,
  };
}

/**
 * Applies a single planned surgical fix in-place to the targeted shot only.
 */
export function applySurgicalFixToShot(shot, fix) {
  if (!shot || !fix || !fix.patch) return false;

  switch (fix.action) {
    case "pull_camera_out": {
      shot.camera = shot.camera || {};
      const zKf = shot.camera.zoom?.keyframes;
      if (Array.isArray(zKf) && zKf.length > 0) {
        shot.camera.zoom.keyframes = zKf.map((kf) => [kf[0], r2(Math.max(0.75, Number(kf[1]) * fix.patch.zoomScale)), ...kf.slice(2)]);
      } else {
        const curZ = Number(shot.camera.zoom ?? 1.0);
        shot.camera.zoom = r2(Math.max(0.75, curZ * fix.patch.zoomScale));
      }
      shot._healed_framing = true;
      return true;
    }

    case "boost_secondary_arm_and_z": {
      for (const layer of shot.layers || []) {
        const id = String(layer.id || "").toLowerCase();
        if (id.includes("arm_l") || id.includes("back_arm") || id.includes("arm_left")) {
          const curZ = typeof layer.transform?.z === "number" ? layer.transform.z : Number(layer.z_index || 0);
          const nextZ = curZ + fix.patch.armZBoost;
          layer.z_index = nextZ;
          if (layer.transform && typeof layer.transform === "object") {
            layer.transform.z = nextZ;
          }
          layer.secondary_arm_wave_deg = fix.patch.secondaryArmWaveDeg;
        }
      }
      shot._healed_arm_occlusion = true;
      return true;
    }

    case "apply_turnaround_adaptation": {
      if (Array.isArray(shot.layers)) {
        const ang = Math.abs(Number(fix.patch.relativeAngleDeg ?? 180));
        const view = ang >= 135 ? "back" : ang >= 65 ? "profile_r" : ang >= 25 ? "three_quarter_r" : "front";
        shot.layers = synthesizeTurnaroundViewLayers(shot.layers, view);
      }
      shot._healed_turnaround = true;
      return true;
    }

    case "normalize_deform_pivot": {
      for (const layer of shot.layers || []) {
        if (layer.deform?.pivot && layer.deform.pivot[0] === 0 && layer.deform.pivot[1] === 0 && layer.bounds) {
          layer.deform.pivot = [
            r2((layer.bounds.minX + layer.bounds.maxX) / 2),
            r2((layer.bounds.minY + layer.bounds.maxY) / 2),
          ];
        }
      }
      shot._healed_pivot = true;
      return true;
    }

    case "switch_supine_profile_rig": {
      for (const layer of shot.layers || []) {
        if (String(layer.pose || "").includes("supine") || String(layer.id || "").includes("supine")) {
          layer.pose = fix.patch.pose;
          layer.face_profile = "side_profile";
        }
      }
      shot._healed_supine = true;
      return true;
    }

    case "inject_narration_bridge": {
      shot.subtitle = shot.subtitle || fix.patch.bridgeText;
      shot.narration = shot.narration || fix.patch.bridgeText;
      shot._healed_narration = true;
      return true;
    }

    default:
      return false;
  }
}

/**
 * Executes the bounded surgical auto-heal loop (default max 2 rounds).
 *
 * @param {object} sceneDoc - VF project/scene document containing `shots: [...]`
 * @param {(doc: object) => Array<{ shotId: string, code: string, message: string }>} inspectFn
 * @param {{ maxRounds?: number, reviewStore?: object, telemetry?: { store: object, runId: string } }} [opts]
 */
export function runSurgicalAutoHealLoop(sceneDoc, inspectFn, opts = {}) {
  const maxRounds = Math.max(1, Math.min(5, Number(opts.maxRounds ?? 2)));
  const reviewStore = opts.reviewStore || null;
  const history = [];
  let totalPatchesApplied = 0;

  let findings = inspectFn(sceneDoc) || [];
  let round = 0;

  while (findings.length > 0 && round < maxRounds) {
    round += 1;
    const roundPatches = [];
    for (const f of findings) {
      const fix = planSurgicalFix(f);
      const targetShot = (sceneDoc.shots || []).find((s) => s.id === f.shotId);
      if (targetShot && fix.patch) {
        const applied = applySurgicalFixToShot(targetShot, fix);
        if (applied) {
          totalPatchesApplied += 1;
          roundPatches.push({ shotId: f.shotId, code: f.code, action: fix.action });
        }
      }
    }
    history.push({ round, findingsBefore: findings.length, patches: roundPatches });
    if (roundPatches.length === 0) break;
    findings = inspectFn(sceneDoc) || [];
  }

  // Escalate any remaining unresolved errors into SQLite StudioReviewStore
  const escalatedShots = [];
  if (findings.length > 0 && reviewStore) {
    if (typeof reviewStore.syncShotsFromProject === "function") {
      reviewStore.syncShotsFromProject(sceneDoc);
    }
    const seen = new Set();
    for (const f of findings) {
      if (!f.shotId) continue;
      reviewStore.addNote(f.shotId, {
        timecodeSec: 0,
        author: "vf-auto-heal",
        body: `[UNRESOLVED ${f.code || "QA"}] ${f.message || "Manual director review required"}`,
      });
      if (!seen.has(f.shotId)) {
        seen.add(f.shotId);
        try {
          // Move wip -> pending_review -> changes_requested if needed
          const cur = reviewStore.getShot(f.shotId);
          if (cur?.status === "wip") reviewStore.transitionShotStatus(f.shotId, "SUBMIT");
          const cur2 = reviewStore.getShot(f.shotId);
          if (cur2?.status === "pending_review") reviewStore.transitionShotStatus(f.shotId, "REQUEST_CHANGES");
        } catch {
          // Ignore invalid transition if shot is already in changes_requested
        }
        escalatedShots.push(f.shotId);
      }
    }
  }

  if (opts.telemetry?.store && opts.telemetry?.runId) {
    opts.telemetry.store.recordEvent(opts.telemetry.runId, {
      department: "shot_healer",
      stage: "blocking",
      modelTier: "flash",
      qaPassed: findings.length === 0,
      autoHeals: totalPatchesApplied,
      notes: `rounds=${round}, remaining=${findings.length}, escalated=${escalatedShots.length}`,
    });
  }

  return {
    healed: findings.length === 0,
    rounds: round,
    totalPatchesApplied,
    remainingErrors: findings,
    escalatedShots,
    history,
  };
}
