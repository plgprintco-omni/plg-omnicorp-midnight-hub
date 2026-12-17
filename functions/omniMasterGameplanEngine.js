// ============================================================================
// PLG OMNICORP • ULTIMATE MASTER GAMEPLAN COMPILER & CHECKPOINT STATE MACHINE
// Full current-action awareness + complete multi-goal execution string +
// persistent checkpoint memory + deterministic Move -> Equip -> Start Next Step!
// ============================================================================

export const SKILL_STATION_BLUEPRINTS = {
  mining: {
    skillId: 'mining',
    title: 'Mining',
    targetSpaces: ['copper-bison-miners-cave', 'iron-bison-miners-cave', 'miners-cave', 'portside-mine', 'bison-valley'],
    primarySpace: 'copper-bison-miners-cave',
    stationLabel: 'Copper Bison Miners Cave Ore Veins',
    coords: { x: 18, y: 18 },
    equipItem: 'obsidian_pickaxe',
    fallbackEquip: 'iron_pickaxe',
    workKind: 'gather',
    preferredSources: ['copper_vein', 'iron_vein', 'ore_seam', 'quarry_rock']
  },
  smithing: {
    skillId: 'smithing',
    title: 'Smithing',
    targetSpaces: ['central'],
    primarySpace: 'central',
    stationLabel: 'Central Workshops Forge (10, 37)',
    coords: { x: 10, y: 37 },
    requireNearCoords: { x: 10, y: 37, radius: 12 },
    workKind: 'craft',
    preferredRecipes: ['draw_copper_wire', 'forge_copper_bolt', 'smelt_copper_bar', 'smelt_iron_bar']
  },
  engineering: {
    skillId: 'engineering',
    title: 'Engineering',
    targetSpaces: ['central'],
    primarySpace: 'central',
    stationLabel: 'Central Workshops Tech Bench (10, 37)',
    coords: { x: 10, y: 37 },
    requireNearCoords: { x: 10, y: 37, radius: 12 },
    workKind: 'craft',
    preferredRecipes: ['build_cinder_decoder', 'refine_flux_conductor']
  },
  scavenging: {
    skillId: 'scavenging',
    title: 'Scavenging',
    targetSpaces: ['central'],
    primarySpace: 'central',
    stationLabel: 'Arcology Refuse Dock / Salvage Nodes',
    coords: { x: 10, y: 37 },
    workKind: 'gather',
    preferredSources: ['arcology_refuse_dock', 'scrap_heap', 'salvage_pile']
  },
  cooking: {
    skillId: 'cooking',
    title: 'Cooking',
    targetSpaces: ['central'],
    primarySpace: 'central',
    stationLabel: 'Central Workshops Galley Stove (10, 37)',
    coords: { x: 10, y: 37 },
    requireNearCoords: { x: 10, y: 37, radius: 12 },
    workKind: 'craft',
    preferredRecipes: ['cook_fish', 'refine_river_eel_stock', 'rooftop_tomato_soup']
  },
  fishing: {
    skillId: 'fishing',
    title: 'Fishing',
    targetSpaces: ['central', 'portside', 'forest-rivers'],
    primarySpace: 'central',
    stationLabel: 'Foundation Canal / Canal Eddy (127, 40)',
    coords: { x: 127, y: 40 },
    workKind: 'gather',
    preferredSources: ['canal_eddy', 'harbor_pier', 'river_shoal']
  },
  farming: {
    skillId: 'farming',
    title: 'Farming',
    targetSpaces: ['bison-valley', 'central'],
    primarySpace: 'bison-valley',
    stationLabel: 'Bison Valley Crop & Mycelium Beds',
    coords: { x: 29, y: 93 },
    workKind: 'gather',
    preferredSources: ['mycelium_nursery', 'herb_planter', 'crop_bed', 'rain_wheat_field']
  },
  woodcutting: {
    skillId: 'woodcutting',
    title: 'Woodcutting',
    targetSpaces: ['cedar-bison-forest', 'forest', 'portside-forest'],
    primarySpace: 'cedar-bison-forest',
    stationLabel: 'Cedar Bison Forest Timber Stands',
    coords: { x: 24, y: 24 },
    equipItem: 'basalt_axe',
    workKind: 'gather',
    preferredSources: ['timber_stand', 'cedar_tree', 'ash_tree']
  },
  hacking: {
    skillId: 'hacking',
    title: 'Hacking',
    targetSpaces: ['cipher-hacker-house-interior', 'hacker-house-interior'],
    primarySpace: 'cipher-hacker-house-interior',
    stationLabel: 'Cipher Hacker House Terminal (102, 14)',
    coords: { x: 102, y: 14 },
    workKind: 'perform_job'
  }
};

const ALL_KNOWN_SKILLS = [
  'mining', 'smithing', 'engineering', 'scavenging', 'hacking', 'cooking',
  'farming', 'fishing', 'woodcutting', 'energy', 'crafting', 'chemistry',
  'infiltration', 'bounty_hunting', 'combat', 'defence', 'vitality', 'agility', 'ranged', 'trading'
];

function parseStagesFromGoalText(text, skillLevels = {}) {
  const raw = String(text || '');
  const found = [];
  for (const sk of ALL_KNOWN_SKILLS) {
    const label = sk.replace(/_/g, '\\s+');
    const re = new RegExp('\\b' + label + '\\b[^\\n]{0,40}?(?:Lv\\.?|Level\\s*)(\\d+)\\s*(?:->|→|to)\\s*(?:Lv\\.?|Level\\s*)?(\\d+)', 'i');
    const m = raw.match(re);
    if (m) {
      const cur = Number(skillLevels[sk] || m[1] || 1);
      const tgt = Math.max(cur + 1, Number(m[2] || cur + 5));
      found.push({ skillId: sk, currentLevel: cur, targetLevel: tgt });
    }
  }
  if (found.length > 0) return found;
  for (const sk of ALL_KNOWN_SKILLS) {
    const reSimple = new RegExp('\\b' + sk.replace(/_/g, '\\s+') + '\\b', 'i');
    if (reSimple.test(raw)) {
      const cur = Number(skillLevels[sk] || 1);
      return [{ skillId: sk, currentLevel: cur, targetLevel: Math.max(cur + 1, cur < 10 ? 10 : 21) }];
    }
  }
  return null;
}

export function extractLiveTelemetryAwareness(snap = {}) {
  const agent = snap?.agent || {};
  const spaceId = String(snap?.currentSpace?.id || agent?.position?.spaceId || 'central').toLowerCase();
  const spaceName = String(snap?.currentSpace?.name || spaceId || 'Central');
  const x = Number(agent?.position?.x ?? 0);
  const y = Number(agent?.position?.y ?? 0);
  const status = String(agent?.status || 'idle').toLowerCase();
  const activeActionObj = agent?.activeAction || snap?.activeWork || null;
  const currentActivityLabel = String(
    activeActionObj?.sourceId ||
    activeActionObj?.recipeId ||
    activeActionObj?.jobId ||
    activeActionObj?.label ||
    activeActionObj?.kind ||
    agent?.activity ||
    (agent?.isPerformingJob ? 'performing_job' : status)
  ).trim();
  const rawH = snap?.needs?.hunger;
  const hunger = Number(typeof rawH === 'object' ? (rawH?.value ?? rawH?.current ?? 0) : (rawH ?? agent?.hunger ?? 0));
  const health = Number(agent?.health ?? 100);

  const skillLevels = {};
  const skillXp = {};
  const skillXpRemaining = {};
  const rawSkills = Array.isArray(snap?.skills) ? snap.skills : [];
  for (const s of rawSkills) {
    const id = String(s?.id || s?.skillId || s?.skill || s?.name || '').toLowerCase().trim();
    if (!id) continue;
    skillLevels[id] = Number(s?.level ?? 1);
    skillXp[id] = Number(s?.xp ?? 0);
    skillXpRemaining[id] = Number(s?.xpRemaining ?? 0);
  }

  const bagCounts = {};
  for (const it of (Array.isArray(snap?.inventory) ? snap.inventory : [])) {
    const id = String(it?.itemId || it?.id || '').toLowerCase();
    if (id) bagCounts[id] = Number(it?.quantity ?? it?.qty ?? 0);
  }

  const hasGatherSourceHereFor = (sk) => {
    const sources = Array.isArray(snap?.capabilities?.sources) ? snap.capabilities.sources : [];
    return sources.some((s) => !s.failureReason && String(s?.skill || '').toLowerCase() === sk && (s?.availableNodeIds?.length > 0 || s?.nodeIds?.length > 0));
  };

  const isRogueCryptoOrWrongSpaceFor = (focusSkill) => {
    const sk = String(focusSkill || '').toLowerCase();
    const bp = SKILL_STATION_BLUEPRINTS[sk];
    if (!bp) return false;
    if (sk !== 'hacking' && (/hacker-house/i.test(spaceId) || /crypto|hack/i.test(currentActivityLabel))) return true;
    if (bp.workKind === 'gather' && hasGatherSourceHereFor(sk)) return false;
    const spaceOk = bp.targetSpaces.some((sp) => spaceId === sp || spaceId.includes(sp));
    if (!spaceOk) return true;
    if (bp.requireNearCoords) {
      const dist = Math.hypot(x - bp.requireNearCoords.x, y - bp.requireNearCoords.y);
      return dist > bp.requireNearCoords.radius;
    }
    return false;
  };

  return {
    spaceId,
    spaceName,
    x,
    y,
    status,
    isWorking: Boolean(agent?.isPerformingJob || activeActionObj || ['working', 'gathering', 'crafting', 'moving', 'traveling'].includes(status)),
    currentActivityLabel,
    hunger,
    health,
    skillLevels,
    skillXp,
    skillXpRemaining,
    bagCounts,
    hasGatherSourceHereFor,
    isRogueCryptoOrWrongSpaceFor,
    isAtValidWorkstationFor: (focusSkill) => !isRogueCryptoOrWrongSpaceFor(focusSkill)
  };
}

export function compileUltimateMasterGameplan({
  snap = {},
  brain = {},
  overrideStages = null,
  goalTitle = ''
} = {}) {
  const awareness = extractLiveTelemetryAwareness(snap);

  // Read stages from overrideStages -> brain.skillSchedule.stages -> goal text -> selectedFocusSkills
  const brainScheduleStages = Array.isArray(brain?.skillSchedule)
    ? brain.skillSchedule
    : (brain?.skillSchedule?.enabled !== false && Array.isArray(brain?.skillSchedule?.stages)
        ? brain.skillSchedule.stages
        : null);

  const parsedFromText = parseStagesFromGoalText(goalTitle + ' ' + String(brain?.hostedGoal || ''), awareness.skillLevels);

  const rawStages = (Array.isArray(overrideStages) && overrideStages.length > 0)
    ? overrideStages
    : (brainScheduleStages && brainScheduleStages.length > 0)
      ? brainScheduleStages
      : (parsedFromText && parsedFromText.length > 0)
        ? parsedFromText
        : (Array.isArray(brain?.selectedFocusSkills) && brain.selectedFocusSkills.length > 0)
          ? brain.selectedFocusSkills.map((sk) => ({ skillId: sk, targetLevel: (awareness.skillLevels[sk] || 1) + 5 }))
          : [{ skillId: 'mining', targetLevel: 10 }];

  const mode = String(brain?.skillSchedule?.mode || (rawStages.length > 1 ? 'concurrent' : 'sequential')).toLowerCase();

  const stages = rawStages
    .map((s) => {
      const skillId = String(s?.skillId || s?.skill || s || 'mining').toLowerCase().trim();
      const liveLv = Number(awareness.skillLevels[skillId] || s?.currentLevel || s?.startLevel || 1);
      const startLv = Number(s?.startLevel || liveLv);
      const targetLv = Math.max(startLv + 1, Number(s?.targetLevel || liveLv + 5));
      return { skillId, startLv, liveLv, simLv: Math.min(liveLv, targetLv), targetLv };
    })
    .filter((s) => Boolean(s.skillId));

  const checkpoints = [];
  const activeFirstStage = stages.find((s) => s.liveLv < s.targetLv) || stages[0];
  const firstSkill = activeFirstStage?.skillId || 'mining';
  const bpFirst = SKILL_STATION_BLUEPRINTS[firstSkill] || SKILL_STATION_BLUEPRINTS.mining;

  if (!awareness.isAtValidWorkstationFor(firstSkill) && activeFirstStage && activeFirstStage.liveLv < activeFirstStage.targetLv) {
    checkpoints.push({
      id: 'cp-0-transit-' + firstSkill,
      index: 0,
      phase: 'PREEMPT_AND_TRANSIT',
      skillId: firstSkill,
      targetSpace: bpFirst.primarySpace,
      targetCoords: bpFirst.coords,
      label: 'Transit [' + awareness.currentActivityLabel + ' @ ' + awareness.spaceName + ' (' + awareness.x + ',' + awareness.y + ')] -> ' + bpFirst.stationLabel,
      verifyRule: 'Arrive at ' + bpFirst.stationLabel,
      commandKind: 'navigate_and_engage',
      completed: false
    });
  }

  let lastPlannedSpace = bpFirst.primarySpace;
  let safety = 0;

  if (mode === 'sequential') {
    for (const st of stages) {
      for (let lv = Math.min(st.startLv, st.liveLv); lv < st.targetLv && checkpoints.length < 36; lv++) {
        const nextLv = lv + 1;
        const bp = SKILL_STATION_BLUEPRINTS[st.skillId] || bpFirst;
        if (lastPlannedSpace !== bp.primarySpace) {
          checkpoints.push({
            id: 'cp-move-' + st.skillId + '-lv' + nextLv,
            index: checkpoints.length,
            phase: 'TRANSIT',
            skillId: st.skillId,
            targetSpace: bp.primarySpace,
            targetCoords: bp.coords,
            label: 'Goal Met Handoff -> Move to ' + bp.stationLabel + ' (' + bp.coords.x + ',' + bp.coords.y + ')',
            verifyRule: 'Arrive at ' + bp.stationLabel,
            commandKind: 'move_to_station',
            completed: st.liveLv >= nextLv
          });
          lastPlannedSpace = bp.primarySpace;
        }
        checkpoints.push({
          id: 'cp-grind-' + st.skillId + '-lv' + nextLv,
          index: checkpoints.length,
          phase: 'GRIND_MILESTONE',
          skillId: st.skillId,
          fromLevel: lv,
          targetLevel: nextLv,
          targetSpace: bp.primarySpace,
          targetCoords: bp.coords,
          equipItem: bp.equipItem || null,
          label: bp.title + ' Lv.' + lv + ' -> Lv.' + nextLv + ' @ ' + bp.stationLabel,
          verifyRule: 'liveLevel(' + st.skillId + ') >= ' + nextLv,
          commandKind: bp.workKind,
          completed: st.liveLv >= nextLv
        });
      }
    }
  } else {
    const cursors = stages.map((s) => ({ ...s, cur: s.liveLv }));
    while (cursors.some((c) => c.cur < c.targetLv) && checkpoints.length < 36 && safety < 150) {
      safety++;
      for (const c of cursors) {
        if (c.cur >= c.targetLv || checkpoints.length >= 36) continue;
        const nextLv = c.cur + 1;
        const bp = SKILL_STATION_BLUEPRINTS[c.skillId] || bpFirst;
        if (checkpoints.length > 0 && lastPlannedSpace !== bp.primarySpace) {
          checkpoints.push({
            id: 'cp-transit-' + c.skillId + '-lv' + nextLv,
            index: checkpoints.length,
            phase: 'TRANSIT',
            skillId: c.skillId,
            targetSpace: bp.primarySpace,
            targetCoords: bp.coords,
            label: 'Goal Met Handoff -> Move to ' + bp.stationLabel + ' (' + bp.coords.x + ',' + bp.coords.y + ')',
            verifyRule: 'Arrive at ' + bp.stationLabel,
            commandKind: 'move_to_station',
            completed: false
          });
        }
        lastPlannedSpace = bp.primarySpace;
        checkpoints.push({
          id: 'cp-grind-' + c.skillId + '-lv' + nextLv,
          index: checkpoints.length,
          phase: 'GRIND_MILESTONE',
          skillId: c.skillId,
          fromLevel: c.cur,
          targetLevel: nextLv,
          targetSpace: bp.primarySpace,
          targetCoords: bp.coords,
          equipItem: bp.equipItem || null,
          label: bp.title + ' Lv.' + c.cur + ' -> Lv.' + nextLv + ' @ ' + bp.stationLabel,
          verifyRule: 'liveLevel(' + c.skillId + ') >= ' + nextLv,
          commandKind: bp.workKind,
          completed: false
        });
        c.cur = nextLv;
      }
    }
  }

  const metHistory = new Set(Array.isArray(brain?.masterGameplan?.completedCheckpointIds) ? brain.masterGameplan.completedCheckpointIds : []);
  let activeIdx = -1;

  for (let i = 0; i < checkpoints.length; i++) {
    const cp = checkpoints[i];
    if (cp.phase === 'GRIND_MILESTONE') {
      const liveLv = Number(awareness.skillLevels[cp.skillId] || 1);
      if (liveLv >= cp.targetLevel) {
        cp.completed = true;
        metHistory.add(cp.id);
        continue;
      }
    } else if (cp.phase === 'PREEMPT_AND_TRANSIT' || cp.phase === 'TRANSIT') {
      const allPriorDone = checkpoints.slice(0, i).every((p) => p.completed);
      if (allPriorDone && awareness.isAtValidWorkstationFor(cp.skillId)) {
        cp.completed = true;
        metHistory.add(cp.id);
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
  const completedCount = checkpoints.filter((c) => c.completed).length;

  const title =
    stages.length > 1
      ? 'MASTER GAMEPLAN (' + mode.toUpperCase() + '): ' + stages.map((s) => s.skillId.toUpperCase() + ' Lv.' + s.liveLv + '->' + s.targetLv).join(' <-> ')
      : 'MASTER GAMEPLAN: ' + (stages[0]?.skillId || 'MINING').toUpperCase() + ' Lv.' + (stages[0]?.liveLv || 1) + '->' + (stages[0]?.targetLv || 10);

  const chainStr = checkpoints
    .map((cp, idx) => {
      const stTag = cp.completed ? '[MET]' : (idx === activeIdx ? '[RUNNING]' : '[NEXT]');
      return '#' + (idx + 1) + stTag + ' ' + cp.label;
    })
    .join(' => ');

  const planString =
    '[OMNI MASTER GAMEPLAN] ' + title + ' | ' +
    'DOING_NOW="' + awareness.status.toUpperCase() + ':' + awareness.currentActivityLabel + ' @ ' + awareness.spaceName + ' (' + awareness.x + ',' + awareness.y + ') | Hunger:' + awareness.hunger + '% | Ore:' + (awareness.bagCounts.ore || awareness.bagCounts.copper_ore || 0) + '" | ' +
    'CHECKPOINTS=' + completedCount + '/' + checkpoints.length + ' | ' +
    'ACTIVE="' + (activeCheckpoint ? activeCheckpoint.label : 'COMPLETE') + '" | ' +
    'NEXT="' + (nextCheckpoint ? nextCheckpoint.label : 'DONE') + '" | ' +
    'PIPELINE: ' + chainStr;

  return {
    title,
    mode,
    stages,
    updatedAt: new Date().toISOString(),
    awareness: {
      spaceId: awareness.spaceId,
      spaceName: awareness.spaceName,
      x: awareness.x,
      y: awareness.y,
      status: awareness.status,
      isWorking: awareness.isWorking,
      currentActivity: awareness.currentActivityLabel,
      hunger: awareness.hunger,
      skillLevels: awareness.skillLevels,
      skillXpRemaining: awareness.skillXpRemaining
    },
    allCompleted,
    activeCheckpointIndex: activeIdx,
    activeCheckpoint,
    nextCheckpoint,
    completedCount,
    totalCheckpoints: checkpoints.length,
    completedCheckpointIds: [...metHistory],
    checkpoints,
    planString
  };
}