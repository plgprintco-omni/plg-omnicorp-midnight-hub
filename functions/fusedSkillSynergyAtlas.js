// ============================================================================
// OMNIHUB FUSED COMPLETION ATLAS & FLAWLESS MULTI-SKILL ROUND-ROBIN ENGINE
// ============================================================================

export const SKILL_PRODUCER_CATALOG = {
  farming: {
    skillId: 'farming',
    stationHint: 'Bison Valley / Central & Rooftop Crop Beds (Outdoors)',
    preferredSpaces: ['bison-valley', 'central', 'rooftop-farms'],
    itemKeywords: ['mushroom', 'mycelium', 'grain', 'wheat', 'flour', 'potato', 'carrot', 'corn', 'tomato', 'berry', 'berries', 'herb', 'cabbage', 'onion', 'pumpkin', 'bean', 'rice', 'crop', 'vegetable', 'apple', 'fruit', 'leaf', 'root', 'fungus', 'spore', 'soy', 'oat', 'barley', 'hops'],
    exactItems: ['mushroom', 'wild_mushroom', 'cave_mushroom', 'glow_mushroom', 'mycelium', 'wheat', 'grain', 'potato', 'carrot', 'herb', 'healing_herb', 'berries', 'wild_berries', 'corn', 'cabbage', 'onion', 'vegetable', 'crop']
  },
  fishing: {
    skillId: 'fishing',
    stationHint: 'Central Canal Eddy / River Docks (Outdoors)',
    preferredSpaces: ['central', 'canal', 'docks'],
    itemKeywords: ['fish', 'eel', 'carp', 'trout', 'salmon', 'perch', 'crab', 'shrimp', 'kelp', 'minnow', 'catfish', 'pike'],
    exactItems: ['fish', 'raw_fish', 'river_eel', 'canal_carp']
  },
  mining: {
    skillId: 'mining',
    stationHint: 'Miners Cave / Quarry Veins (Outdoors)',
    preferredSpaces: ['miners-cave', 'quarry', 'bison-valley'],
    itemKeywords: ['ore', 'copper', 'iron', 'coal', 'tin', 'silver', 'gold', 'quartz', 'stone', 'crystal_shard', 'mineral', 'lead', 'titanium'],
    exactItems: ['copper_ore', 'iron_ore', 'coal', 'tin_ore', 'stone', 'quartz']
  },
  woodcutting: {
    skillId: 'woodcutting',
    stationHint: 'Cedar Bison Forest (Outdoors)',
    preferredSpaces: ['bison-valley', 'cedar-forest', 'forest'],
    itemKeywords: ['wood', 'log', 'timber', 'cedar', 'oak', 'pine', 'birch', 'plank', 'bark', 'resin', 'branch'],
    exactItems: ['wood', 'cedar_log', 'oak_log', 'pine_log', 'log', 'timber']
  },
  scavenging: {
    skillId: 'scavenging',
    stationHint: 'Arcology Refuse Dock / Scrap Yards (Outdoors)',
    preferredSpaces: ['central', 'refuse-dock', 'scrapyard'],
    itemKeywords: ['scrap', 'wire', 'circuit', 'battery', 'cell', 'capacitor', 'plastic', 'polymer', 'salvage', 'component', 'bolt', 'gear', 'chip', 'board', 'relay'],
    exactItems: ['scrap_metal', 'copper_wire', 'damaged_circuit', 'salvage_parts', 'polymer_scrap', 'electronic_scrap', 'battery_cell']
  },
  energy: {
    skillId: 'energy',
    stationHint: 'Central Workshops Energy Taps (Outdoors)',
    preferredSpaces: ['central'],
    itemKeywords: ['energy', 'charge', 'spark', 'flux', 'cell', 'plasma', 'volt', 'power'],
    exactItems: ['energy_cell', 'charge_pack', 'flux_charge', 'raw_energy']
  }
};

export const CONSUMER_SYNERGY_MATRIX = {
  cooking: {
    consumerSkill: 'cooking',
    stationHint: 'Central Workshops Stove (10, 37)',
    preferredProducersInOrder: ['farming', 'fishing', 'woodcutting'],
    recipeHintsByProducer: {
      farming: {
        label: 'FUSED FARM-TO-STOVE LOOP (Farming <-> Cooking)',
        gatherItems: ['mushroom', 'wheat', 'grain', 'potato', 'carrot', 'berries', 'herb', 'corn', 'cabbage', 'vegetable'],
        cookKeywords: ['mushroom', 'stew', 'soup', 'bread', 'pie', 'roast', 'veggie', 'ration', 'broth', 'salad', 'meal', 'skewer', 'cooked', 'baked', 'grilled'],
        forbidUnselectedSkills: ['fishing'],
        forbidItemKeywordsWhenSelectedOnly: ['eel', 'fish', 'carp', 'salmon', 'trout']
      },
      fishing: {
        label: 'FUSED ANGLER-TO-STOVE LOOP (Fishing <-> Cooking)',
        gatherItems: ['fish', 'river_eel', 'canal_carp'],
        cookKeywords: ['fish', 'eel', 'carp', 'seafood', 'fillet', 'stock', 'grilled'],
        forbidUnselectedSkills: ['farming'],
        forbidItemKeywordsWhenSelectedOnly: []
      }
    }
  },
  chemistry: {
    consumerSkill: 'chemistry',
    stationHint: 'Central Workshops Chemistry Lab (10, 37)',
    preferredProducersInOrder: ['farming', 'mining', 'scavenging', 'fishing'],
    recipeHintsByProducer: {
      farming: {
        label: 'FUSED BOTANICAL ALCHEMY LOOP (Farming <-> Chemistry)',
        gatherItems: ['herb', 'mushroom', 'berries', 'healing_herb', 'glow_mushroom'],
        cookKeywords: ['salve', 'tonic', 'potion', 'elixir', 'extract', 'stim', 'med', 'antidote', 'reagent'],
        forbidUnselectedSkills: ['fishing'],
        forbidItemKeywordsWhenSelectedOnly: []
      },
      mining: {
        label: 'FUSED MINERAL REAGENT LOOP (Mining <-> Chemistry)',
        gatherItems: ['quartz', 'coal', 'copper_ore', 'stone'],
        cookKeywords: ['acid', 'compound', 'catalyst', 'powder', 'flux', 'reagent'],
        forbidUnselectedSkills: [],
        forbidItemKeywordsWhenSelectedOnly: []
      }
    }
  },
  smithing: {
    consumerSkill: 'smithing',
    stationHint: 'Central Workshops Forge (10, 37)',
    preferredProducersInOrder: ['mining', 'scavenging'],
    recipeHintsByProducer: {
      mining: {
        label: 'FUSED QUARRY-TO-ANVIL LOOP (Mining <-> Smithing)',
        gatherItems: ['copper_ore', 'iron_ore', 'coal', 'tin_ore'],
        cookKeywords: ['bar', 'ingot', 'bolt', 'plate', 'blade', 'frame', 'rivet', 'fitting'],
        forbidUnselectedSkills: [],
        forbidItemKeywordsWhenSelectedOnly: []
      },
      scavenging: {
        label: 'FUSED SCRAP-FORGE LOOP (Scavenging <-> Smithing)',
        gatherItems: ['scrap_metal', 'salvage_parts'],
        cookKeywords: ['bar', 'bolt', 'plate', 'frame', 'repair'],
        forbidUnselectedSkills: [],
        forbidItemKeywordsWhenSelectedOnly: []
      }
    }
  },
  engineering: {
    consumerSkill: 'engineering',
    stationHint: 'Central Workshops Engineering Bench (10, 37)',
    preferredProducersInOrder: ['scavenging', 'smithing', 'mining', 'energy'],
    recipeHintsByProducer: {
      scavenging: {
        label: 'FUSED SALVAGE-TO-FABRICATOR LOOP (Scavenging <-> Engineering)',
        gatherItems: ['scrap_metal', 'copper_wire', 'electronic_scrap', 'damaged_circuit', 'polymer_scrap'],
        cookKeywords: ['circuit', 'cell', 'relay', 'module', 'drone', 'servo', 'coil', 'capacitor', 'device', 'component'],
        forbidUnselectedSkills: [],
        forbidItemKeywordsWhenSelectedOnly: []
      },
      smithing: {
        label: 'FUSED FORGE-TO-ENGINEERING LOOP (Smithing <-> Engineering)',
        gatherItems: ['copper_bar', 'iron_bar', 'copper_bolt'],
        cookKeywords: ['gear', 'chassis', 'housing', 'coil', 'module', 'cell'],
        forbidUnselectedSkills: [],
        forbidItemKeywordsWhenSelectedOnly: []
      },
      energy: {
        label: 'FUSED POWER-CELL ENGINEERING LOOP (Energy <-> Engineering)',
        gatherItems: ['energy_cell', 'charge_pack', 'flux_charge'],
        cookKeywords: ['power_cell', 'battery', 'capacitor', 'core', 'reactor'],
        forbidUnselectedSkills: [],
        forbidItemKeywordsWhenSelectedOnly: []
      }
    }
  },
  crafting: {
    consumerSkill: 'crafting',
    stationHint: 'Central Workshops Crafting Bench (10, 37)',
    preferredProducersInOrder: ['woodcutting', 'farming', 'mining', 'scavenging', 'smithing'],
    recipeHintsByProducer: {
      woodcutting: {
        label: 'FUSED TIMBER-TO-BENCH LOOP (Woodcutting <-> Crafting)',
        gatherItems: ['wood', 'cedar_log', 'oak_log', 'timber'],
        cookKeywords: ['plank', 'handle', 'frame', 'stock', 'crate', 'tool', 'bow', 'staff'],
        forbidUnselectedSkills: [],
        forbidItemKeywordsWhenSelectedOnly: []
      },
      farming: {
        label: 'FUSED FIBER-TO-BENCH LOOP (Farming <-> Crafting)',
        gatherItems: ['herb', 'grain', 'wheat', 'fiber', 'cotton', 'flax'],
        cookKeywords: ['cloth', 'rope', 'wrap', 'pouch', 'bandage', 'weave'],
        forbidUnselectedSkills: [],
        forbidItemKeywordsWhenSelectedOnly: []
      }
    }
  },
  hacking: {
    consumerSkill: 'hacking',
    stationHint: 'Cipher Hacker House Terminal',
    preferredProducersInOrder: ['engineering', 'scavenging', 'infiltration', 'energy'],
    recipeHintsByProducer: {
      engineering: {
        label: 'FUSED HARDWARE-CIPHER LOOP (Engineering <-> Hacking)',
        gatherItems: ['circuit', 'relay', 'power_cell', 'module'],
        cookKeywords: ['cipher', 'packet', 'decrypt', 'exploit', 'firmware', 'node'],
        forbidUnselectedSkills: [],
        forbidItemKeywordsWhenSelectedOnly: []
      }
    }
  }
};

function normSkill(id) {
  return String(id || '').trim().toLowerCase().split(' ').join('_');
}

export function getLiveSkillLevel(snapshot, skillId) {
  // __AUTHORITATIVE_SERVER_LEVEL_PRIORITY__: Always trust Midnight City's authoritative skill.level when present!
  try {
    const skMap = snapshot?.skills || snapshot?.agent?.skills || snapshot?.character?.skills || null;
    if (skMap && skillId) {
      const key = String(skillId).toLowerCase().trim();
      const hit = skMap[key] ?? skMap[skillId] ?? Object.entries(skMap).find(([k]) => k.toLowerCase() === key)?.[1];
      if (hit && typeof hit === 'object') {
        const srvLv = Math.floor(Number(hit.level ?? hit.lvl ?? 0));
        if (srvLv >= 1) return srvLv;
      } else if (typeof hit === 'number' && hit >= 1 && hit <= 120) {
        return Math.floor(hit);
      }
    }
  } catch {}
  const target = normSkill(skillId);
  const skills = Array.isArray(snapshot?.skills) ? snapshot.skills : [];
  for (const sk of skills) {
    const sid = normSkill(sk?.skillId ?? sk?.id ?? sk?.name);
    if (sid === target) {
      return Math.max(1, Number(sk?.level ?? 1));
    }
  }
  const mapObj = snapshot?.agent?.skills ?? snapshot?.skillMap ?? null;
  if (mapObj && typeof mapObj === 'object' && mapObj[target]) {
    const val = mapObj[target];
    return Math.max(1, Number(typeof val === 'object' ? val.level : val) || 1);
  }
  return 1;
}

function matchesProducerItem(itemId, producerId) {
  const cleanId = String(itemId || '').toLowerCase();
  if (!cleanId) return false;
  const cat = SKILL_PRODUCER_CATALOG[normSkill(producerId)];
  if (!cat) return false;
  if (cat.exactItems.includes(cleanId)) return true;
  return cat.itemKeywords.some((kw) => cleanId.includes(kw));
}

export function buildFusedSynergyPlan({ selectedSkills = [], activeSkill = '', snapshot = null, batchTarget = 100 } = {}) {
  const normalizedSet = [...new Set(selectedSkills.map(normSkill).filter(Boolean))];
  const focus = normSkill(activeSkill) || normalizedSet[0] || '';
  const inv = Array.isArray(snapshot?.inventory) ? snapshot.inventory : [];
  const recipes = Array.isArray(snapshot?.recipes)
    ? snapshot.recipes
    : (Array.isArray(snapshot?.availableRecipes) ? snapshot.availableRecipes : []);

  const fusedPairs = [];
  for (const sk of normalizedSet) {
    const consumerCfg = CONSUMER_SYNERGY_MATRIX[sk];
    if (!consumerCfg) continue;
    for (const prod of consumerCfg.preferredProducersInOrder) {
      if (normalizedSet.includes(prod)) {
        const hint = consumerCfg.recipeHintsByProducer?.[prod] || null;
        fusedPairs.push({
          consumer: sk,
          producer: prod,
          label: hint?.label || ('FUSED ' + prod.toUpperCase() + ' <-> ' + sk.toUpperCase() + ' LOOP'),
          gatherItems: hint?.gatherItems || SKILL_PRODUCER_CATALOG[prod]?.exactItems || [],
          cookKeywords: hint?.cookKeywords || [],
          forbidUnselectedSkills: (hint?.forbidUnselectedSkills || []).filter((u) => !normalizedSet.includes(u)),
          forbidItemKeywords: hint?.forbidItemKeywordsWhenSelectedOnly || []
        });
      }
    }
  }

  const asConsumer = fusedPairs.find((p) => p.consumer === focus) || null;
  const asProducer = fusedPairs.find((p) => p.producer === focus) || null;
  const primaryPair = asConsumer || asProducer || fusedPairs[0] || null;

  if (!primaryPair) {
    return {
      hasFusedSynergy: false,
      focusSkill: focus,
      selectedSkills: normalizedSet,
      preferredGatherSkill: null,
      forbidUnselectedSkills: [],
      forbidItemKeywords: [],
      matchingBankedCount: 0,
      matchingBankedItems: [],
      needsSynergyRestock: false,
      recommendedActionSkill: focus,
      directiveSummary: ''
    };
  }

  const finishedPrefixes = ['cooked_', 'grilled_', 'baked_', 'roasted_', 'fried_'];
  const finishedSuffixes = ['_stock', '_stew', '_soup', '_pie', '_bread', '_meal', '_ration', '_salve', '_tonic', '_potion', '_bar', '_ingot'];

  const liveConsumerLevel = getLiveSkillLevel(snapshot, primaryPair.consumer);
  const dynamicValidInputs = new Set();
  const dynamicValidRecipes = [];

  for (const r of recipes) {
    const rSkill = normSkill(r?.skill ?? r?.skillId ?? r?.category);
    const reqLvl = Number(r?.level ?? r?.requiredLevel ?? 1);
    if (rSkill && rSkill !== primaryPair.consumer) continue;
    if (reqLvl > liveConsumerLevel) continue;

    const ingList = Array.isArray(r?.ingredients)
      ? r.ingredients
      : (Array.isArray(r?.inputs) ? r.inputs : []);
    if (ingList.length === 0) continue;

    let usesProducer = false;
    let requiresForbidden = false;
    for (const ing of ingList) {
      const iid = String(ing?.itemId ?? ing?.id ?? ing?.item ?? '').toLowerCase();
      if (matchesProducerItem(iid, primaryPair.producer)) usesProducer = true;
      for (const forbSk of primaryPair.forbidUnselectedSkills) {
        if (matchesProducerItem(iid, forbSk)) requiresForbidden = true;
      }
    }
    if (usesProducer && !requiresForbidden) {
      dynamicValidRecipes.push(String(r?.recipeId ?? r?.id ?? r?.outputItemId ?? r?.name ?? ''));
      for (const ing of ingList) {
        const iid = String(ing?.itemId ?? ing?.id ?? ing?.item ?? '').toLowerCase();
        if (matchesProducerItem(iid, primaryPair.producer)) dynamicValidInputs.add(iid);
      }
    }
  }

  const matchingBankedItems = [];
  let matchingBankedCount = 0;

  for (const stack of inv) {
    const iid = String(stack?.itemId ?? stack?.id ?? '').toLowerCase();
    const qty = Number(stack?.quantity ?? stack?.qty ?? 0);
    if (!iid || qty <= 0) continue;

    const looksFinished =
      finishedPrefixes.some((pre) => iid.startsWith(pre)) ||
      finishedSuffixes.some((suf) => iid.endsWith(suf));
    if (looksFinished) continue;

    const isForbiddenItem = primaryPair.forbidItemKeywords.some((kw) => iid.includes(kw));
    if (isForbiddenItem) continue;

    const isDynamicInput = dynamicValidInputs.has(iid);
    const isCatalogProducerItem =
      primaryPair.gatherItems.includes(iid) || matchesProducerItem(iid, primaryPair.producer);

    if (isDynamicInput || isCatalogProducerItem) {
      matchingBankedCount += qty;
      matchingBankedItems.push({ itemId: iid, quantity: qty });
    }
  }

  const minStartThreshold = 5;
  const needsSynergyRestock = Boolean(asConsumer) && matchingBankedCount < minStartThreshold;
  const recommendedActionSkill = needsSynergyRestock ? primaryPair.producer : focus;

  const producerStation = SKILL_PRODUCER_CATALOG[primaryPair.producer]?.stationHint || primaryPair.producer;
  const consumerStation = CONSUMER_SYNERGY_MATRIX[primaryPair.consumer]?.stationHint || primaryPair.consumer;

  const forbidClause = primaryPair.forbidUnselectedSkills.length > 0
    ? (' STRICT SYNERGY LOCK: Do NOT detour into unselected skill [' +
       primaryPair.forbidUnselectedSkills.join(', ').toUpperCase() +
       '] (skip river_eel/fish fishing detours) so 100% of gather ticks advance ' +
       primaryPair.producer.toUpperCase() + '!')
    : '';

  const bankedPreview = matchingBankedItems.length > 0
    ? matchingBankedItems.slice(0, 4).map((x) => x.itemId + ' x' + x.quantity).join(', ')
    : 'none banked yet';

  const directiveSummary =
    '[' + primaryPair.label + ']: ' +
    (focus === primaryPair.producer
      ? ('Harvest ' + primaryPair.consumer.toUpperCase() + '-compatible ' + primaryPair.producer.toUpperCase() +
         ' crops/inputs at ' + producerStation + ' (target ' + batchTarget + '+ stack; banked: ' + matchingBankedCount + ' [' + bankedPreview + ']) so every gather tick levels ' +
         primaryPair.producer.toUpperCase() + ' AND feeds ' + primaryPair.consumer.toUpperCase() + '!')
      : ('Cook/craft banked ' + primaryPair.producer.toUpperCase() + ' inputs (' + matchingBankedCount + ' ready: ' + bankedPreview + ') at ' +
         consumerStation + ' to level ' + primaryPair.consumer.toUpperCase() +
         (needsSynergyRestock
           ? (' — raw ' + primaryPair.producer.toUpperCase() + ' inputs <' + minStartThreshold + ', auto-pivoting to ' +
              primaryPair.producer.toUpperCase() + ' at ' + producerStation + ' until ' + batchTarget + '+ synergistic inputs are banked!')
           : '!'))) +
    forbidClause;

  return {
    hasFusedSynergy: true,
    pairLabel: primaryPair.label,
    producerSkill: primaryPair.producer,
    consumerSkill: primaryPair.consumer,
    focusSkill: focus,
    selectedSkills: normalizedSet,
    preferredGatherSkill: primaryPair.producer,
    preferredGatherItems: [...new Set([...dynamicValidInputs, ...primaryPair.gatherItems])],
    dynamicValidRecipes,
    forbidUnselectedSkills: primaryPair.forbidUnselectedSkills,
    forbidItemKeywords: primaryPair.forbidItemKeywords,
    matchingBankedCount,
    matchingBankedItems,
    needsSynergyRestock,
    recommendedActionSkill,
    directiveSummary
  };
}

export function evaluateAndAdvanceSkillSchedule(schedule, snapshot) {
  if (!schedule || !schedule.enabled || !Array.isArray(schedule.stages) || schedule.stages.length === 0) {
    return { changed: false, rotated: false, allCompleted: false, schedule };
  }

  const rawStages = schedule.stages;
  const totalStages = rawStages.length;
  let currentIdx = Number(schedule.currentStageIndex) || 0;
  if (currentIdx < 0 || currentIdx >= totalStages) currentIdx = 0;

  let mutated = false;
  const stages = rawStages.map((st, idx) => {
    const sid = normSkill(st?.skillId ?? st?.skill ?? st?.id);
    const liveLvl = getLiveSkillLevel(snapshot, sid);
    const finalTarget = Math.max(
      2,
      Number(st?.finalTargetLevel ?? st?.goalLevel ?? st?.targetLevel ?? (liveLvl + 1))
    );
    const isCompleted = liveLvl >= finalTarget;

    const entryInt = Math.floor(Number(st?.entryLevel ?? st?.sliceStartLevel ?? st?.startLevel ?? liveLvl));
    let stepTarget = Math.floor(Number(st?.stepTargetLevel ?? st?.stepGoalLevel ?? 0));
    if (idx === currentIdx) {
      if (!stepTarget || stepTarget > finalTarget || stepTarget <= Number(st?.lastRotatedAtLevel || 0)) {
        stepTarget = totalStages > 1 ? Math.min(finalTarget, liveLvl + 1) : finalTarget;
        mutated = true;
      }
    } else if (!stepTarget || stepTarget > finalTarget) {
      stepTarget = totalStages > 1 ? Math.min(finalTarget, liveLvl + 1) : finalTarget;
    }

    if (
      st?.finalTargetLevel !== finalTarget ||
      st?.stepTargetLevel !== stepTarget ||
      Boolean(st?.completed) !== isCompleted ||
      st?.currentLiveLevel !== liveLvl
    ) {
      mutated = true;
    }

    return {
      ...st,
      skillId: sid,
      currentLiveLevel: liveLvl,
      finalTargetLevel: finalTarget,
      targetLevel: finalTarget,
      stepTargetLevel: stepTarget,
      completed: isCompleted
    };
  });

  const incompleteIndices = stages
    .map((st, i) => (st.currentLiveLevel < st.finalTargetLevel ? i : -1))
    .filter((i) => i !== -1);

  if (incompleteIndices.length === 0) {
    return {
      changed: true,
      rotated: false,
      allCompleted: true,
      completedMessage: '🏆 ALL SELECTED SKILL GOALS COMPLETED! (' + stages.map((s) => s.skillId.toUpperCase() + ' Lv.' + s.currentLiveLevel).join(' • ') + ')',
      schedule: {
        ...schedule,
        stages,
        allCompleted: true,
        completedAt: Date.now()
      }
    };
  }

  const activeStage = stages[currentIdx];
  const activeSkillId = activeStage.skillId;
  const activeLiveLvl = activeStage.currentLiveLevel;

  const hitFinalGoal = activeLiveLvl >= activeStage.finalTargetLevel;
  // OMNI_STRICT_INTEGER_ENTRY_TRIGGER: switch the exact instant integer level rises above entryLevel (0.0% of new level — never wait for prior completion %!)
  const activeEntryInt = Math.floor(Number(activeStage?.entryLevel ?? activeStage?.sliceStartLevel ?? (activeStage.stepTargetLevel - 1)));
  const hitRoundRobinStep = totalStages > 1 && (Math.floor(activeLiveLvl) > activeEntryInt || Math.floor(activeLiveLvl) >= Math.floor(activeStage.stepTargetLevel));

  let rotated = false;
  let rotationReason = '';
  let nextIdx = currentIdx;

  if (hitFinalGoal || hitRoundRobinStep) {
    for (let offset = 1; offset <= totalStages; offset++) {
      const candIdx = (currentIdx + offset) % totalStages;
      if (stages[candIdx].currentLiveLevel < stages[candIdx].finalTargetLevel) {
        nextIdx = candIdx;
        break;
      }
    }

    const nextStage = stages[nextIdx];
    const nextLive = nextStage.currentLiveLevel;
    const nextStepTarget =
      incompleteIndices.length > 1
        ? Math.min(nextStage.finalTargetLevel, nextLive + 1)
        : nextStage.finalTargetLevel;

    stages[currentIdx] = {
      ...stages[currentIdx],
      lastRotatedAtLevel: activeLiveLvl
    };
    stages[nextIdx] = {
      ...nextStage,
      entryLevel: nextLive,
      stepTargetLevel: nextStepTarget
    };

    rotated = nextIdx !== currentIdx || hitFinalGoal;
    mutated = true;
    rotationReason = hitFinalGoal
      ? (activeSkillId.toUpperCase() + ' hit final goal Lv.' + activeLiveLvl + '/' + activeStage.finalTargetLevel + ' -> rotating to Stage #' + (nextIdx + 1) + ' (' + nextStage.skillId.toUpperCase() + ')!')
      : (activeSkillId.toUpperCase() + ' gained +1 level (Lv.' + activeLiveLvl + ', goal Lv.' + activeStage.finalTargetLevel + ') -> round-robin rotating to Stage #' + (nextIdx + 1) + ' (' + nextStage.skillId.toUpperCase() + ' Lv.' + nextLive + ' -> step Lv.' + nextStepTarget + ' / goal Lv.' + nextStage.finalTargetLevel + ')!');
  }

  const selectedSkills = stages
    .filter((s) => s.currentLiveLevel < s.finalTargetLevel)
    .map((s) => s.skillId);

  const currentFocusSkill = stages[nextIdx].skillId;
  const synergyPlan = buildFusedSynergyPlan({
    selectedSkills,
    activeSkill: currentFocusSkill,
    snapshot
  });

  let nextWrapIdx = nextIdx;
  for (let offset = 1; offset <= totalStages; offset++) {
    const c = (nextIdx + offset) % totalStages;
    if (stages[c].currentLiveLevel < stages[c].finalTargetLevel) {
      nextWrapIdx = c;
      break;
    }
  }

  const activeSt = stages[nextIdx];
  const nextWrapSt = stages[nextWrapIdx];
  const wrapClause = nextWrapIdx !== nextIdx
    ? ('on reaching Lv.' + activeSt.stepTargetLevel + ' (final goal Lv.' + activeSt.finalTargetLevel + '), auto-rotate round-robin to Stage #' + (nextWrapIdx + 1) + '/' + totalStages + ' (' + nextWrapSt.skillId.toUpperCase() + ' -> Lv.' + nextWrapSt.finalTargetLevel + ')')
    : ('continue until final goal Lv.' + activeSt.finalTargetLevel + ' is complete');

  const fusedStageDirective =
    '[STAGE ' + (nextIdx + 1) + '/' + totalStages + ' · ' + activeSt.skillId.toUpperCase() +
    ' Lv.' + activeSt.currentLiveLevel + ' -> Step Lv.' + activeSt.stepTargetLevel + ' (Goal Lv.' + activeSt.finalTargetLevel + ')]: ' +
    (synergyPlan.hasFusedSynergy ? (synergyPlan.directiveSummary + ' ') : '') +
    'Never allow idle ticks: navigate directly to the active station/node, execute craft/gather/perform_job continuously, eat ration ONLY if hunger >= 72% (keep >=20 reserve), and ' +
    wrapClause + '! Hard Rule: Never send Crystal.';

  return {
    changed: mutated || rotated,
    rotated,
    allCompleted: false,
    rotationReason,
    activeStageIndex: nextIdx,
    activeSkillId: currentFocusSkill,
    effectiveExecutionSkillId: synergyPlan.recommendedActionSkill || currentFocusSkill,
    synergyPlan,
    fusedStageDirective,
    schedule: {
      ...schedule,
      allCompleted: false,
      currentStageIndex: nextIdx,
      activeSkillId: currentFocusSkill,
      effectiveExecutionSkillId: synergyPlan.recommendedActionSkill || currentFocusSkill,
      synergyPairLabel: synergyPlan.pairLabel || null,
      stages
    }
  };
}