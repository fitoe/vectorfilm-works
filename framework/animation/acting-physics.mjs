/**
 * VF-Framework v4 — 12-Principles Continuous Acting, Theatrical Poses & Intra-Shot Beat Physics
 * (`framework/animation/acting-physics.mjs`)
 *
 * Eliminates flat "standing-and-waving" puppetry with deterministic, zero-jitter physical acting:
 *  1. Volume-Conserving Breathing (`awake` stationary characters only; zero motion when `unconscious`!).
 *  2. 12-Principles Locomotion: stride bounce, forward momentum lean, Z-depth perspective scale travel,
 *     and arrival foot-plant cushion — seamlessly chaining into post-arrival dialogue gesture!
 *  3. Theatrical Pose Physics (`recoil`, `weep`, `lean_over`, `kneel`, `seated`, `raise_high`, `gesture`):
 *     even on prefabs with fewer SVG pose slots, physical recoil step-backs, bowed weeping tremors,
 *     forward-leaning tenderness, and intra-shot delayed beat inflections (`act_delay`) read clearly!
 *  4. Conversational Gaze Inclination & Vowel-Synced Phrase Nods.
 */

const r2 = (n) => Number(Number(n).toFixed(2));
const r3 = (n) => Number(Number(n).toFixed(3));
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t) => {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
};

/**
 * Computes fully baked `{ position, scale, rotation }` tracks for an Actor `SymbolInstance`.
 */
export function buildActorPerformanceTransform(
  pa,
  shotDuration,
  { partner = null, visemeKeyframes = null, speakerAccentTime = null, speakerIntensity = 0.5, seedIdx = 0 } = {}
) {
  const dur = r2(shotDuration);
  const flipSign = pa.facing === "left" ? -1 : 1;
  const endS = pa.scale || 1.0;
  const startS = pa.start_scale || endS;

  // Unconscious / Supine / Immobile Pedestal Spirits: 100% rock-solid stillness!
  if (pa.vitality !== "awake" || pa.posture === "lying_supine" || pa.locomotion === "none") {
    return {
      position: pa.end_pos,
      scale: [r3(endS * flipSign), r3(endS)],
      rotation: 0,
    };
  }

  // Gaze inclination toward a shorter, kneeling, seated, or supine partner
  let gazeTilt = 0;
  if (partner && Math.abs(partner.end_pos[0] - pa.end_pos[0]) > 40) {
    const partnerHeadY = partner.world_box?.head_top_y ?? partner.end_pos[1] - 200;
    const myHeadY = pa.world_box?.head_top_y ?? pa.end_pos[1] - 250;
    if (partnerHeadY - myHeadY > 65) {
      gazeTilt = r2(flipSign * 1.55);
    }
  }

  const poseReq = pa.pose_requested || "idle";

  // ==========================================================================
  // CASE A: Moving Actor (12-Principles Stride Bob + Z-Depth Scale + Arrival Beat!)
  // ==========================================================================
  if (pa.is_moving && pa.move_dur > 0.25) {
    const md = pa.move_dur;
    const stepDur = 0.23;
    const posKfs = [[0, [r2(pa.start_pos[0]), r2(pa.start_pos[1])]]];
    const isFloat = pa.locomotion === "float" || pa.locomotion === "fly";
    const bobAmp = isFloat ? 8.5 : 5.2;

    let t = stepDur * 0.5;
    let step = 0;
    while (t < md - 0.08) {
      const u = easeOutCubic(t / md);
      const bx = pa.start_pos[0] + (pa.end_pos[0] - pa.start_pos[0]) * u;
      const by = pa.start_pos[1] + (pa.end_pos[1] - pa.start_pos[1]) * u;
      const curScale = startS + (endS - startS) * u;
      const yOffset = step % 2 === 0 ? -bobAmp * curScale : 0;
      posKfs.push([r2(t), [r2(bx), r2(by + yOffset)]]);
      t += stepDur * 0.5;
      step++;
    }
    posKfs.push([r2(md), [r2(pa.end_pos[0]), r2(pa.end_pos[1])], "ease_out"]);
    if (md < dur - 0.05) {
      posKfs.push([dur, [r2(pa.end_pos[0]), r2(pa.end_pos[1])]]);
    }

    const scaleKfs = [[0, [r3(startS * flipSign), r3(startS)]]];
    scaleKfs.push([r2(md), [r3(endS * 1.016 * flipSign), r3(endS * 0.984)], "ease_out"]);
    const settleT = r2(Math.min(dur, md + 0.22));
    if (settleT > md + 0.04) {
      scaleKfs.push([settleT, [r3(endS * flipSign), r3(endS)], "ease_in_out"]);
    }
    let bt = settleT + 1.25;
    while (bt + 1.1 < dur) {
      scaleKfs.push([r2(bt), [r3(endS * 0.996 * flipSign), r3(endS * 1.011)], "ease_in_out"]);
      scaleKfs.push([r2(bt + 1.1), [r3(endS * flipSign), r3(endS)], "ease_in_out"]);
      bt += 2.4;
    }

    const leanDeg = r2(flipSign * (isFloat ? 3.2 : 2.1));
    const rotKfs = [
      [0, 0],
      [r2(Math.min(0.22, md * 0.25)), leanDeg, "ease_out"],
      [r2(Math.max(0.25, md - 0.14)), leanDeg],
      [r2(md + 0.14 <= dur ? md + 0.14 : md), gazeTilt, "ease_out"],
    ];
    if (rotKfs[rotKfs.length - 1][0] < dur) {
      rotKfs.push([dur, gazeTilt]);
    }

    return {
      position: { keyframes: posKfs },
      scale: { keyframes: scaleKfs },
      rotation: { keyframes: rotKfs },
    };
  }

  // ==========================================================================
  // CASE B: Stationary Awake Actor (Intra-Shot Delayed Beat + Theatrical Pose Physics!)
  // ==========================================================================
  const actDelay = typeof pa.act_delay === "number" && pa.act_delay > 0.08 && pa.act_delay < dur - 0.5
    ? r2(pa.act_delay)
    : 0;

  const baseX = r2(pa.end_pos[0]);
  const baseY = r2(pa.end_pos[1]);
  const scaleKfs = [[0, [r3(endS * flipSign), r3(endS)]]];
  const posKfs = [[0, [baseX, baseY]]];
  const rotKfs = [[0, gazeTilt]];
  let tCursor = actDelay;

  if (actDelay > 0) {
    scaleKfs.push([actDelay, [r3(endS * flipSign), r3(endS)]]);
    posKfs.push([actDelay, [baseX, baseY]]);
    rotKfs.push([actDelay, gazeTilt]);
  }

  // 1. Smooth 3-Angle Turn-Around Flip
  if (pa.turn_from_facing && pa.turn_from_facing !== pa.facing && dur - actDelay > 0.7) {
    const prevSign = pa.turn_from_facing === "left" ? -1 : 1;
    scaleKfs.length = 0;
    posKfs.length = 0;
    scaleKfs.push([0, [r3(endS * prevSign), r3(endS)]]);
    posKfs.push([0, [baseX, baseY]]);
    if (actDelay > 0) {
      scaleKfs.push([actDelay, [r3(endS * prevSign), r3(endS)]]);
      posKfs.push([actDelay, [baseX, baseY]]);
    }
    scaleKfs.push(
      [r2(actDelay + 0.15), [r3(endS * 0.12 * prevSign), r3(endS * 1.022)], "ease_in"],
      [r2(actDelay + 0.32), [r3(endS * flipSign), r3(endS)], "ease_out"]
    );
    posKfs.push(
      [r2(actDelay + 0.15), [baseX, r2(baseY - 3.5)], "ease_out"],
      [r2(actDelay + 0.32), [baseX, baseY], "ease_in_out"]
    );
    tCursor = r2(actDelay + 0.36);
  } else if (poseReq === "recoil" && dur - actDelay > 0.7) {
    // Startled defensive recoil: step backward away from facing direction + sharp lean back!
    const backX = r2(baseX - flipSign * 14 * endS);
    const backRot = r2(gazeTilt - flipSign * 3.4);
    posKfs.push(
      [r2(actDelay + 0.18), [backX, r2(baseY - 2.5)], "ease_out"],
      [r2(Math.min(dur, actDelay + 0.65)), [r2(baseX - flipSign * 10 * endS), baseY], "ease_in_out"],
      [dur, [r2(baseX - flipSign * 10 * endS), baseY]]
    );
    scaleKfs.push(
      [r2(actDelay + 0.16), [r3(endS * 0.985 * flipSign), r3(endS * 1.022)], "ease_out"],
      [r2(Math.min(dur, actDelay + 0.48)), [r3(endS * flipSign), r3(endS)], "ease_in_out"]
    );
    rotKfs.push(
      [r2(actDelay + 0.18), backRot, "ease_out"],
      [r2(Math.min(dur, actDelay + 0.75)), r2(gazeTilt - flipSign * 1.8), "ease_in_out"]
    );
    tCursor = r2(Math.min(dur, actDelay + 0.55));
  } else if (poseReq === "weep" && dur - actDelay > 0.8) {
    // Bowed sorrowful posture + subtle shoulder sobs
    const bowRot = r2(gazeTilt + flipSign * 3.0);
    rotKfs.push([r2(actDelay + 0.35), bowRot, "ease_in_out"]);
    let st = actDelay + 0.55;
    while (st + 0.7 < dur) {
      scaleKfs.push(
        [r2(st), [r3(endS * 1.008 * flipSign), r3(endS * 0.988)], "ease_out"],
        [r2(st + 0.32), [r3(endS * 0.996 * flipSign), r3(endS * 1.006)], "ease_in_out"]
      );
      st += 0.95;
    }
    tCursor = dur;
  } else if (poseReq === "lean_over" && dur - actDelay > 0.7) {
    // Tender forward inclination toward partner / object
    const leanRot = r2(gazeTilt + flipSign * 4.2);
    const fwdX = r2(baseX + flipSign * 8 * endS);
    posKfs.push([r2(actDelay + 0.38), [fwdX, baseY], "ease_in_out"], [dur, [fwdX, baseY]]);
    rotKfs.push([r2(actDelay + 0.38), leanRot, "ease_in_out"]);
    gazeTilt = leanRot;
    tCursor = r2(Math.min(dur, actDelay + 0.45));
  } else if (poseReq === "kneel" && !pa.poses_available?.includes("kneel")) {
    // Fallback physical dip for legacy prefabs without a dedicated SVG `kneel` slot
    const dipS = r3(endS * 0.90);
    scaleKfs.push([r2(Math.min(dur, actDelay + 0.38)), [r3(endS * flipSign), dipS], "ease_in_out"], [dur, [r3(endS * flipSign), dipS]]);
    rotKfs.push([r2(Math.min(dur, actDelay + 0.38)), r2(gazeTilt + flipSign * 2.4), "ease_in_out"]);
    tCursor = dur;
  } else if ((poseReq === "gesture" || poseReq === "raise_high") && dur - actDelay > 0.8) {
    // 12-Principles Anticipation Dip -> Expressive Lift Overshoot -> Settle
    const swT = actDelay + Math.min(0.24, (dur - actDelay) * 0.2);
    const liftMul = poseReq === "raise_high" ? 1.028 : 1.018;
    scaleKfs.push(
      [r2(Math.max(actDelay + 0.06, swT - 0.10)), [r3(endS * 1.012 * flipSign), r3(endS * 0.985)], "ease_out"],
      [r2(swT + 0.12), [r3(endS * 0.990 * flipSign), r3(endS * liftMul)], "ease_out"],
      [r2(Math.min(dur, swT + 0.36)), [r3(endS * flipSign), r3(endS)], "ease_in_out"]
    );
    tCursor = r2(Math.min(dur, swT + 0.40));
  }

  // 3. Volume-Conserving Continuous Breathing Cycle (or Action-Reaction Listener Micro-Flinch / Lean!)
  if (
    !Array.isArray(visemeKeyframes) &&
    typeof speakerAccentTime === "number" &&
    speakerAccentTime > 0.06 &&
    speakerAccentTime + 0.5 < dur &&
    tCursor <= speakerAccentTime
  ) {
    const reactT = r2(speakerAccentTime + 0.14);
    const m = String(pa.mood || "").toLowerCase();
    const isThreatened = speakerIntensity >= 0.72 || /ominous|fury|poison|cold/.test(m);
    const shiftX = r2(baseX + flipSign * (isThreatened ? -4.5 : 3.2) * endS);
    const tiltDelta = isThreatened ? -1.4 : 1.1;
    posKfs.push(
      [r2(Math.max(tCursor, reactT - 0.02)), [baseX, baseY]],
      [r2(reactT + 0.16), [shiftX, baseY], "ease_out"],
      [r2(Math.min(dur, reactT + 0.62)), [r2(baseX + (shiftX - baseX) * 0.55), baseY], "ease_in_out"]
    );
    rotKfs.push(
      [r2(Math.max(tCursor, reactT - 0.02)), gazeTilt],
      [r2(reactT + 0.16), r2(gazeTilt + flipSign * tiltDelta), "ease_out"],
      [r2(Math.min(dur, reactT + 0.62)), gazeTilt, "ease_in_out"]
    );
    tCursor = r2(Math.min(dur, reactT + 0.62));
  }

  let bt = r2(tCursor + 0.95 + (seedIdx % 3) * 0.35);
  while (bt + 1.25 < dur) {
    scaleKfs.push([r2(bt), [r3(endS * 0.996 * flipSign), r3(endS * 1.012)], "ease_in_out"]);
    scaleKfs.push([r2(bt + 1.25), [r3(endS * flipSign), r3(endS)], "ease_in_out"]);
    bt += 2.55;
  }
  if (scaleKfs[scaleKfs.length - 1][0] < dur) {
    scaleKfs.push([dur, [r3(endS * flipSign), r3(endS)], "ease_in_out"]);
  }

  // 4. Conversational Phrase Emphasis Micro-Nods
  if (Array.isArray(visemeKeyframes) && visemeKeyframes.length > 2) {
    let lastNodT = Math.max(0.2, tCursor);
    let nodDir = 1;
    for (const [vt, code] of visemeKeyframes) {
      if ((code === "D" || code === "C") && vt - lastNodT >= 1.15 && vt + 0.45 < dur) {
        const peakDeg = r2(gazeTilt + flipSign * (1.15 * nodDir));
        if (rotKfs[rotKfs.length - 1][0] < vt) {
          rotKfs.push([r2(vt), gazeTilt]);
        }
        rotKfs.push([r2(vt + 0.18), peakDeg, "ease_out"]);
        rotKfs.push([r2(vt + 0.44), gazeTilt, "ease_in_out"]);
        lastNodT = vt + 0.45;
        nodDir = -nodDir;
      }
    }
  }
  if (rotKfs.length > 1 && rotKfs[rotKfs.length - 1][0] < dur) {
    rotKfs.push([dur, gazeTilt]);
  }

  return {
    position: posKfs.length > 1 ? { keyframes: posKfs } : [baseX, baseY],
    scale: scaleKfs.length > 1 ? { keyframes: scaleKfs } : [r3(endS * flipSign), r3(endS)],
    rotation: rotKfs.length > 1 ? { keyframes: rotKfs } : gazeTilt,
  };
}
