// ============================================================================
// PLG OMNICORP • ULTIMATE MASTER GAMEPLAN COMPILER & CHECKPOINT STATE MACHINE
// Tracks live agent action truth, compiles the full multi-step execution string,
// persists every met checkpoint, and auto-transitions Move -> Start Next Goal.
// ============================================================================

export const SKILL_STATION_BLUEPRINTS = {
  mining: {
    skillId: 'mining',
    title: 'Mining',
    targetSpaces: ['copper-bison-miners-cave', 'miners-cave', 'bison-quarry'],
    primarySpace: 'copper-bison-miners-cave',
    stationLabel: 'Copper Bison Miners Cave Ore Veins',
    coords: { x: 229, y: 15 },
    equipItem: 'obsidian_pickaxe',
    fallbackEquip: 'iron_pickaxe',
    workKind: 'perform_job',
    workTarget: 'ore_vein'
  },
  smithing: {
    skillId: 'smithing',
    title: 'Smithing',
    targetSpaces: ['central-workshops'],
    primarySpace: 'central-workshops',
    stationLabel: 'Central Workshops Forge (10, 37)',
    coords: { x: 10, y: 37 },
    workKind: 'craft',
    recipeId: 'copper_bar'
  },
  engineering: {
    skillId: 'engineering',
    title: 'Engineering',
    targetSpaces: ['central-workshops'],
    primarySpace: 'central-workshops',
    stationLabel: 'Central Workshops Tech Bench (10, 37)',
    coords: { x: 10, y: 37 },
    workKind: 'craft',
    recipeId: 'copper_wiring'
  },
  scavenging: {
    skillId: 'scavenging',
    title: 'Scavenging',
    targetSpaces: ['arcology-refuse-dock', 'central-workshops', 'industrial-yard'],
    primarySpace: 'central-workshops',
    stationLabel: 'Salvage & Refuse Nodes',
    coords: { x: 18, y: 42 },
    workKind: 'perform_job',
    workTarget: 'salvage_pile'
  },
  cooking: {
    skillId: 'cooking',
    title: 'Cooking',
    targetSpaces: ['central-workshops'],
    primarySpace: 'central-workshops',
    stationLabel: 'Central Workshops Galley Stove (10, 37)',
    coords: { x: 10, y: 37 },
    workKind: 'craft',
    recipeId: 'cooked_fish'
  },
  fishing: {
    skillId: 'fishing',
    title: 'Fishing',
    targetSpaces: ['canal-eddy', 'central'],
    primarySpace: 'canal-eddy',
    stationLabel: 'Canal Eddy Fishing Spots (128, 40)',
    coords: { x: 128, y: 40 },
    workKind: 'perform_job',
    workTarget: 'fishing_spot'
  },
  farming: {
    skillId: 'farming',
    title: 'Farming',
    targetSpaces: ['bison-fields', 'central-farm', 'central-workshops'],
    primarySpace: 'bison-fields',
    stationLabel: 'Bison Fields Crop Plots',
    coords: { x: 44, y: 28 },
    workKind: 'perform_job',
    workTarget: 'crop_plot'
  },
  woodcutting: {
    skillId: 'woodcutting',
    title: 'Woodcutting',
    targetSpaces: ['cedar-bison-forest'],
    primarySpace: 'cedar-bison-forest',
    stationLabel: 'Cedar Bison Forest Timber Stands',
    coords: { x: 64, y: 32 },
    equipItem: 'basalt_axe',
    workKind: 'perform_job',
    workTarget: 'tree'
  },
  hacking: {
    skillId: 'hacking',
    title: 'Hacking',
    targetSpaces: ['cipher-hacker-house-interior'],
    primarySpace: 'cipher-hacker-house-interior',
    stationLabel: 'Cipher Hacker House Terminal (149, 20)',
    coords: { x: 149, y: 20 },
    workKind: 'perform_job',
    workTarget: 'hacker_terminal'
  }
};

export function extractLiveTelemetryAwareness(snap = {}) {
  const agent = snap?.agent || {};
  const spaceId = String(snap?.currentSpace?.id || agent?.position?.spaceId || 'unknown').toLowerCase();
  const spaceName = String(snap?.currentSpace?.name || spaceId || 'Unknown Space');
  const x = Number(agent?.position?.x ?? 0);
  const y = Number(agent?.position?.y ?? 0);
  const status = String(agent?.status || 'idle').toLowerCase();
  const activeActionObj = agent?.activeAction || snap?.activeWork || null;
  const currentActivityLabel = String(
    activeActionObj?.label ||
    activeActionObj?.name ||
    activeActionObj?.activity ||
    activeActionObj?.kind ||
    agent?.activity ||
    (status === 'working' ? 'station_work' : 'idle')
  ).trim();
  const hunger = Number(agent?.hunger ?? snap?.hunger ?? 0);
  const health = Number(agent?.health ?? snap?.health ?? 100);

  const skillLevels = {};
  const skillXp = {};
  const rawSkills = snap?.skills || agent?.skills || [];
  if (Array.isArray(rawSkills)) {
    for (const s of rawSkills) {
      const id = String(s?.id || s?.skillId || s?.skill || s?.name || '').toLowerCase().trim();
      if (!id) continue;
      skillLevels[id] = Number(s?.level ?? 1);
      skillXp[id] = Number(s?.xp ?? s?.experience ?? 0);
    }
  } else if (rawSkills && typeof rawSkills === 'object') {
    for (const [k, v] of Object.entries(rawSkills)) {
      const id = String(k).toLowerCase().trim();
      skillLevels[id] = Number(v?.level ?? v ?? 1);
      skillXp[id] = Number(v?.xp ?? v?.experience ?? 0);
    }
  }

  return {
    spaceId,
    spaceName,
    x,
    y,
    status,
    currentActivityLabel,
    isRogueCryptoOrWrongSpaceFor: (focusSkill) => {
      const sk = String(focusSkill || '').toLowerCase();
      if (!sk) return false;
      const bp = SKILL_STATION_BLUEPRINTS[sk];
      const inRightSpace = bp ? bp.targetSpaces.some((sp) => spaceId.includes(sp)) : true;
      const doingCryptoWhileNotHacking = sk !== 'hacking' && (/crypto|hack/i.test(currentActivityLabel) || /hacker-house/i.test(spaceId));
      return doingCryptoWhileNotHacking || !inRightSpace;
    },
    hunger,
    health,
    skillLevels,
    skillXp
  };
}

/**
 * Builds the COMPLETE end-to-end checkpoint chain (+1 Lv interleaved across all scheduled stages
 * or single target goal) and serializes the entire roadmap into one Master Execution String.
 */
export function compileUltimateMasterGameplan({
  snap = {},
  brain = {},
  overrideStages = null,
  goalTitle = ''
} = {}) {
  const awareness = extractLiveTelemetryAwareness(snap);
  const rawSchedule = Array.isArray(overrideStages) && overrideStages.length > 0
    ? overrideStages
    : (Array.isArray(brain?.skillSchedule) && brain.skillSchedule.length > 0
        ? brain.skillSchedule
        : [{ skillId: brain?.focusSkill || 'mining', targetLevel: 21 }]);

  const stages = rawSchedule
    .map((s) => {
      const skillId = String(s?.skillId || s?.skill || 'mining').toLowerCase().trim();
      const currentLv = Number(awareness.skillLevels[skillId] || s?.currentLevel || 1);
      const targetLv = Math.max(currentLv + 1, Number(s?.targetLevel || 21));
      return { skillId, startLv: currentLv, simLv: currentLv, targetLv };
    })
    .filter((s) => Boolean(s.skillId));

  const checkpoints = [];
  const firstSkill = stages[0]?.skillId || 'mining';

  // Checkpoint 0: Live Action Awareness & Rogue-Activity Preemption (e.g., stuck in Cipher Hacker House doing Trade Crypto!)
  if (awareness.isRogueCryptoOrWrongSpaceFor(firstSkill)) {
    const bp0 = SKILL_STATION_BLUEPRINTS[firstSkill] || SKILL_STATION_BLUEPRINTS.mining;
    checkpoints.push({
      id: 'cp-0-preempt-and-reroute',
      index: 0,
      phase: 'PREEMPT_AND_TRANSIT',
      skillId: firstSkill,
      targetSpace: bp0.primarySpace,
      targetCoords: bp0.coords,
      label: `Preempt [${awareness.currentActivityLabel} @ ${awareness.spaceName}] -> Transit to ${bp0.stationLabel}`,
      verifyRule: `spaceId includes "${bp0.primarySpace}"`,
      commandKind: 'travel_and_arrive',
      completed: false
    });
  }

  // Interleave +1 Level milestones across all stages up to cap (max 32 concrete milestones mapped ahead so UI + string stay crisp!)
  let guard = 0;
  while (stages.some((st) => st.simLv < st.targetLv) && checkpoints.length < 32 && guard < 200) {
    guard++;
    for (const st of stages) {
      if (st.simLv >= st.targetLv || checkpoints.length >= 32) continue;
      const nextLv = st.simLv + 1;
      const bp = SKILL_STATION_BLUEPRINTS[st.skillId] || {
        skillId: st.skillId,
        title: st.skillId.toUpperCase(),
        targetSpaces: ['central-workshops'],
        primarySpace: 'central-workshops',
        stationLabel: 'Central Workshops Station',
        coords: { x: 10, y: 37 },
        workKind: 'perform_job'
      };

      const prevCp = checkpoints[checkpoints.length - 1];
      const needsTransit = !prevCp || prevCp.targetSpace !== bp.primarySpace;

      if (needsTransit) {
        checkpoints.push({
          id: `cp-${checkpoints.length}-transit-${st.skillId}-lv${nextLv}`,
          index: checkpoints.length,
          phase: 'TRANSIT',
          skillId: st.skillId,
          targetSpace: bp.primarySpace,
          targetCoords: bp.coords,
          label: `Move to ${bp.stationLabel} (${bp.coords.x}, ${bp.coords.y})`,
          verifyRule: `Arrive in ${bp.primarySpace}`,
          commandKind: 'move_to_space',
          completed: false
        });
      }

      checkpoints.push({
        id: `cp-${checkpoints.length}-grind-${st.skillId}-lv${nextLv}`,
        index: checkpoints.length,
        phase: 'GRIND_MILESTONE',
        skillId: st.skillId,
        fromLevel: st.simLv,
        targetLevel: nextLv,
        targetSpace: bp.primarySpace,
        targetCoords: bp.coords,
        equipItem: bp.equipItem || null,
        workKind: bp.workKind,
        recipeId: bp.recipeId || null,
        workTarget: bp.workTarget || null,
        label: `${bp.title} Lv.${st.simLv} -> Lv.${nextLv} @ ${bp.stationLabel} (Auto-Feed >=72% Hunger)`,
        verifyRule: `liveLevel(${st.skillId}) >= ${nextLv}`,
        commandKind: bp.workKind,
        completed: false
      });

      st.simLv = nextLv;
    }
  }

  // Reconcile against live telemetry & previously met checkpoints!
  const priorMet = new Set(Array.isArray(brain?.masterGameplan?.completedCheckpointIds) ? brain.masterGameplan.completedCheckpointIds : []);
  let activeIdx = -1;

  for (let i = 0; i < checkpoints.length; i++) {
    const cp = checkpoints[i];
    if (cp.phase === 'GRIND_MILESTONE') {
      const liveLv = Number(awareness.skillLevels[cp.skillId] || 1);
      if (liveLv >= cp.targetLevel) {
        cp.completed = true;
        cp.completedAt = cp.completedAt || new Date().toISOString();
        priorMet.add(cp.id);
        continue;
      }
    } else if (cp.phase === 'TRANSIT' || cp.phase === 'PREEMPT_AND_TRANSIT') {
      // A transit step is complete ONLY if subsequent grind step is already complete OR we are currently inside targetSpace AND all earlier grind checkpoints are complete!
      const earlierIncomplete = checkpoints.slice(0, i).some((e) => !e.completed);
      const inTargetSpace = awareness.spaceId.includes(cp.targetSpace);
      if (!earlierIncomplete && inTargetSpace && !/crypto/i.test(awareness.currentActivityLabel)) {
        cp.completed = true;
        cp.completedAt = cp.completedAt || new Date().toISOString();
        priorMet.add(cp.id);
        continue;
      }
    }
    if (!cp.completed && activeIdx === -1) {
      activeIdx = i;
    }
  }

  const allCompleted = activeIdx === -1 && checkpoints.length > 0;
  const activeCheckpoint = activeIdx >= 0 ? checkpoints[activeIdx] : null;
  const nextCheckpoint = (activeIdx >= 0 && activeIdx + 1 < checkpoints.length) ? checkpoints[activeIdx + 1] : null;

  const title = goalTitle ||
    (stages.length > 1
      ? `MASTER GAMEPLAN: ${stages.map((s) => `${s.skillId.toUpperCase()} Lv.${s.startLv}->${s.targetLv}`).join(' <-> ')}`
      : `MASTER GAMEPLAN: ${(stages[0]?.skillId || 'MINING').toUpperCase()} Lv.${stages[0]?.startLv || 1}->${stages[0]?.targetLv || 21}`);

  // Build single packed Execution String containing live awareness + every mapped checkpoint + active transition command!
  const serializedChain = checkpoints
    .map((cp, idx) => {
      const tag = cp.completed ? '[DONE]' : (idx === activeIdx ? '[ACTIVE NOW]' : '[QUEUED]');
      return `#${idx + 1} ${tag} ${cp.label} {Verify: ${cp.verifyRule}}`;
    })
    .join(' ==> ');

  const planString =
    `[OMNI MASTER GAMEPLAN PACKAGE] TITLE="${title}" | ` +
    `NOW="${awareness.status.toUpperCase()}:${awareness.currentActivityLabel} @ ${awareness.spaceName} (${awareness.x},${awareness.y}) | Hunger:${awareness.hunger}%" | ` +
    `PROGRESS=${checkpoints.filter((c) => c.completed).length}/${checkpoints.length} Checkpoints Met | ` +
    `ACTIVE_STEP="${activeCheckpoint ? activeCheckpoint.label : 'ALL GOALS MET'}" | ` +
    `NEXT_HANDOFF="${nextCheckpoint ? nextCheckpoint.label : 'FINAL GOAL'}" | ` +
    `CHAIN: ${serializedChain}`;

  return {
    title,
    updatedAt: new Date().toISOString(),
    awareness: {
      spaceId: awareness.spaceId,
      spaceName: awareness.spaceName,
      x: awareness.x,
      y: awareness.y,
      status: awareness.status,
      currentActivity: awareness.currentActivityLabel,
      hunger: awareness.hunger,
      skillLevels: awareness.skillLevels
    },
    allCompleted,
    activeCheckpointIndex: activeIdx,
    activeCheckpoint,
    nextCheckpoint,
    completedCount: checkpoints.filter((c) => c.completed).length,
    totalCheckpoints: checkpoints.length,
    completedCheckpointIds: [...priorMet],
    checkpoints,
    planString
  };
}
