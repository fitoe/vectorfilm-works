/**
 * VF-Cinema Script Supervisor Continuity Ledger (World & Prop State Tracker)
 *
 * Tracks actor props, physical status (present/fled/asleep), and scene time-of-day
 * across every shot to catch classic film continuity errors ("穿帮") at compile time.
 */

export function auditContinuityLedger({ shoot, beats }) {
  const issues = [];
  const ledger = [];
  const sceneMeta = new Map((beats?.scenes || []).map((s) => [s.id, s]));

  // Persistent world state across shots
  const actorState = new Map();
  let lastSceneId = null;

  for (const shot of shoot.shots || []) {
    const curSceneId = shot.scene_id || "default";
    const sceneChanged = lastSceneId !== null && curSceneId !== lastSceneId;
    const sc = sceneMeta.get(curSceneId);

    // On scene cut, reset transient "fled" presence while preserving persistent props/status if desired
    if (sceneChanged) {
      for (const st of actorState.values()) {
        if (st.status === "fled") st.status = "present";
      }
    }

    const shotActors = [];
    for (const b of shot.blocking || []) {
      const prev = actorState.get(b.actor);
      const curProp = b.prop || "none";
      const explicitChange = Boolean(b.state_change);

      if (prev && prev.last_scene === curSceneId) {
        // 1. Prop continuity within the same continuous scene
        if (prev.prop !== curProp && !explicitChange) {
          issues.push({
            severity: "warning",
            code: "prop_discontinuity",
            target: `${shot.id}.${b.actor}`,
            message: `Actor '${b.actor}' prop changed '${prev.prop}' -> '${curProp}' inside continuous scene '${curSceneId}' without declaring 'state_change'.`,
            hint: "Keep prop consistent across cuts or declare state_change (e.g. 'sheathe_sword' / 'take_apple').",
          });
        }

        // 2. Exited/fled actor reappearing in same scene
        if (prev.status === "fled" && !b.reenter) {
          issues.push({
            severity: "error",
            code: "exited_actor_reappears",
            target: `${shot.id}.${b.actor}`,
            message: `Actor '${b.actor}' exited/fled in shot '${prev.last_shot}' but reappears in '${shot.id}' within the same scene.`,
            hint: "Cut to a new scene_id or mark blocking entry with reenter: true.",
          });
        }
      }

      // 3. Asleep/unconscious actor suddenly running without wake
      if (prev && (prev.status === "asleep" || prev.status === "unconscious") && ["run", "march", "dance_panic"].includes(b.clip) && !explicitChange) {
        issues.push({
          severity: "error",
          code: "asleep_actor_active",
          target: `${shot.id}.${b.actor}`,
          message: `Actor '${b.actor}' was '${prev.status}' after '${prev.last_shot}' but performs '${b.clip}' in '${shot.id}' without waking.`,
          hint: "Add a 'wake' transition shot or declare state_change: 'awakened'.",
        });
      }

      // Derive post-shot status
      let nextStatus = b.post_status || prev?.status || "present";
      if (b.clip === "sleep") nextStatus = "asleep";
      else if (b.clip === "wake" || b.state_change === "awakened") nextStatus = "present";
      else if (b.move_to_mark && /exit|flee|escape/i.test(b.move_to_mark)) nextStatus = "fled";

      const snap = {
        actor: b.actor,
        prop: curProp,
        expr: b.expr || "neutral",
        mark: b.move_to_mark || b.mark,
        status: nextStatus,
        last_shot: shot.id,
        last_scene: curSceneId,
      };
      actorState.set(b.actor, snap);
      shotActors.push(snap);
    }

    ledger.push({
      shot: shot.id,
      scene_id: curSceneId,
      time_of_day: sc?.time_of_day || "UNKNOWN",
      stage: shot.stage,
      variant: shot.variant || "default",
      actors: shotActors,
    });

    lastSceneId = curSceneId;
  }

  return {
    schema: "vf-cinema.continuity-ledger/v1",
    project: shoot.project,
    shots_audited: ledger.length,
    issues,
    ledger,
  };
}
