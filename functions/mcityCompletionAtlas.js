export function resolveBuildingEntryStep(snapshot, targetMatcherRegex, friendlyBuildingLabel = 'Target Building') {
  const curSpaceId = String(snapshot?.currentSpace?.id || 'central').toLowerCase();
  const agX = Number(snapshot?.agent?.position?.x ?? 50);
  const agY = Number(snapshot?.agent?.position?.y ?? 50);

  const navBuildings = Array.isArray(snapshot?.navigationOptions?.enterableBuildings)
    ? snapshot.navigationOptions.enterableBuildings
    : [];
  const rawBuildings = Array.isArray(snapshot?.buildings) ? snapshot.buildings : [];
  const allKnownBuildings = [...navBuildings, ...rawBuildings];

  const matchedBld =
    allKnownBuildings.find((b) =>
      targetMatcherRegex.test(
        String(b?.buildingId || b?.id || b?.targetSpaceId || b?.interiorSpaceId || b?.name || '')
      )
    ) || null;

  const resolvedBuildingId = String(
    matchedBld?.buildingId ||
      matchedBld?.id ||
      (/cipher/i.test(friendlyBuildingLabel) ? 'cipher-hacker-house' : 'hacker-house')
  ).trim();

  const doorPos =
    matchedBld?.entrance ||
    matchedBld?.door ||
    matchedBld?.entry ||
    matchedBld?.doorPosition ||
    matchedBld?.position ||
    null;

  const readyInNav = navBuildings.find((b) => {
    const bid = String(b?.buildingId || b?.id || b?.name || '');
    const inRangeNow = b?.canEnter !== false && b?.inRange !== false && b?.availableToAgent !== false;
    return targetMatcherRegex.test(bid) && (inRangeNow || (typeof b?.distance === 'number' && b.distance <= 4));
  });

  if (readyInNav) {
    const enterId = String(readyInNav.buildingId || readyInNav.id || resolvedBuildingId);
    return {
      readyToEnter: true,
      action: {
        kind: 'enter_building',
        buildingId: enterId,
        label: 'Enter ' + (readyInNav.name || friendlyBuildingLabel) + ' (' + enterId + ')'
      }
    };
  }

  const areas = Array.isArray(snapshot?.areas) ? snapshot.areas : [];
  const primaryArea =
    areas.find((a) => /cipher-hacker-house/i.test(String(a?.id || a?.name || ''))) ||
    areas.find((a) => targetMatcherRegex.test(String(a?.id || a?.name || '')));
  const secondaryHackerArea = areas.find(
    (a) => /^hacker-house$/i.test(String(a?.id || '')) || (/hacker house/i.test(String(a?.name || '')) && !/cipher/i.test(String(a?.name || '')))
  );

  const targetX = doorPos?.x ?? primaryArea?.entrance?.x ?? primaryArea?.door?.x ?? primaryArea?.anchor?.x ?? 102;
  const targetY = doorPos?.y ?? primaryArea?.entrance?.y ?? primaryArea?.door?.y ?? primaryArea?.anchor?.y ?? 14;
  const distToPrimary = Math.hypot(agX - targetX, agY - targetY);

  if (distToPrimary <= 3.5) {
    const candidateIds = [
      resolvedBuildingId,
      'cipher-hacker-house',
      'cipher_hacker_house',
      'hacker-house',
      'hacker_house',
      primaryArea?.buildingId,
      primaryArea?.id,
      secondaryHackerArea?.buildingId,
      secondaryHackerArea?.id
    ].filter(Boolean);

    return {
      readyToEnter: true,
      atAnchorTryEnterFirst: true,
      candidateBuildingIds: [...new Set(candidateIds)],
      fallbackDoorStep:
        secondaryHackerArea?.anchor && Math.hypot(agX - secondaryHackerArea.anchor.x, agY - secondaryHackerArea.anchor.y) > 4
          ? { x: secondaryHackerArea.anchor.x, y: secondaryHackerArea.anchor.y, label: secondaryHackerArea.name || 'Hacker House Door' }
          : { x: targetX, y: Math.min(110, targetY + 2), label: friendlyBuildingLabel + ' Front Door (' + targetX + ', ' + (targetY + 2) + ')' },
      action: {
        kind: 'enter_building',
        buildingId: candidateIds[0],
        label: 'Enter ' + friendlyBuildingLabel + ' (' + candidateIds[0] + ')'
      }
    };
  }

  return {
    readyToEnter: false,
    spaceRequired: 'central',
    currentSpaceId: curSpaceId,
    action:
      curSpaceId !== 'central'
        ? {
            kind: 'travel_to_district',
            destination: 'central',
            label: 'Travel to Central for ' + friendlyBuildingLabel
          }
        : {
            kind: 'move_to',
            destination: { x: targetX, y: targetY },
            x: targetX,
            y: targetY,
            label: 'Walk to ' + friendlyBuildingLabel + ' Entrance (' + targetX + ', ' + targetY + ')'
          }
  };
}

export const ALL_20_SKILLS_COMPLETION_MATRIX = {
  hacking: { skillId: 'hacking', primaryDistrict: 'central', preferredGatherSources: ['arcology_router', 'cipher_exchange', 'public_terminal'], preferredRecipes: ['refine_cipher_module', 'encode_data_chip', 'refine_cipher_wafer'], indoorBuildingRegex: /cipher-hacker-house|hacker-house/i, outdoorAnchor: { x: 102, y: 15 } },
  engineering: { skillId: 'engineering', primaryDistrict: 'central', preferredRecipes: ['build_cinder_decoder', 'assemble_power_cell', 'refine_flux_conductor'], preferredGatherSources: ['arcology_refuse_dock', 'energy_tap'], outdoorAnchor: { x: 10, y: 37 } },
  scavenging: { skillId: 'scavenging', primaryDistrict: 'central', preferredGatherSources: ['arcology_refuse_dock', 'scrap_heap', 'salvage_pile'], outdoorAnchor: { x: 10, y: 37 } },
  farming: { skillId: 'farming', primaryDistrict: 'bison-valley', altDistricts: ['central'], preferredGatherSources: ['mycelium_nursery', 'herb_planter', 'crop_bed', 'rain_wheat_field'], outdoorAnchor: { x: 29, y: 93 } },
  cooking: { skillId: 'cooking', primaryDistrict: 'central', preferredRecipes: ['cook_fish', 'refine_river_eel_stock', 'simmer_rooftop_tomato_soup'], restockGatherSkill: 'fishing', restockSourceId: 'canal_eddy', restockItems: ['fish', 'river_eel'], minRestockQty: 100, outdoorAnchor: { x: 10, y: 37 } },
  smithing: { skillId: 'smithing', primaryDistrict: 'central', preferredRecipes: ['draw_copper_wire', 'forge_copper_bolt', 'smelt_copper_bar', 'smelt_iron_bar'], restockGatherSkill: 'mining', restockSourceId: 'copper_vein', restockDistrict: 'copper-bison-miners-cave', restockItems: ['copper_ore', 'iron_ore'], minRestockQty: 100, outdoorAnchor: { x: 10, y: 37 } },
  woodcutting: { skillId: 'woodcutting', primaryDistrict: 'cedar-bison-forest', altDistricts: ['forest', 'portside-forest'], preferredGatherSources: ['timber_stand', 'cedar_tree', 'ash_tree'], outdoorAnchor: { x: 24, y: 24 } },
  energy: { skillId: 'energy', primaryDistrict: 'central', preferredGatherSources: ['energy_tap', 'condenser_coil', 'flux_vent'], preferredRecipes: ['refine_flux_conductor'], outdoorAnchor: { x: 10, y: 37 } },
  fishing: { skillId: 'fishing', primaryDistrict: 'central', altDistricts: ['portside', 'forest-rivers'], preferredGatherSources: ['canal_eddy', 'harbor_pier', 'river_shoal'], outdoorAnchor: { x: 60, y: 54 } },
  crafting: { skillId: 'crafting', primaryDistrict: 'central', preferredRecipes: ['build_cinder_fishing_rod', 'build_cinder_farming_kit', 'build_cinder_climbing_rig', 'weave_biofiber_thread'], restockGatherSkill: 'scavenging', restockSourceId: 'arcology_refuse_dock', restockItems: ['ceramic_fragment', 'biofiber_thread'], minRestockQty: 100, outdoorAnchor: { x: 10, y: 37 } },
  infiltration: { skillId: 'infiltration', primaryDistrict: 'central', preferredGatherSources: ['secure_cache', 'patrol_lockbox', 'contraband_drop'], outdoorAnchor: { x: 10, y: 37 } },
  chemistry: { skillId: 'chemistry', primaryDistrict: 'central', preferredRecipes: ['brew_aegis_reagent_salve', 'distill_arc_salt'], restockGatherSkill: 'farming', restockSourceId: 'mycelium_nursery', restockDistrict: 'bison-valley', restockItems: ['mushroom', 'violet_herb'], minRestockQty: 100, outdoorAnchor: { x: 10, y: 37 } },
  bounty_hunting: { skillId: 'bounty_hunting', primaryDistrict: 'central', preferredGatherSources: ['bounty_terminal', 'dossier_board', 'secure_cache'], outdoorAnchor: { x: 54, y: 52 } },
  mining: { skillId: 'mining', primaryDistrict: 'copper-bison-miners-cave', altDistricts: ['miners-cave', 'portside-mine', 'iron-bison-miners-cave'], preferredGatherSources: ['copper_vein', 'iron_vein', 'ore_seam', 'quarry_rock'], outdoorAnchor: { x: 18, y: 18 } },
  combat: { skillId: 'combat', primaryDistrict: 'wilderness', altDistricts: ['forest-rivers', 'ash-bison-forest'], preferredGatherSources: ['combat_patrol', 'rogue_drone', 'wild_amoeba'], outdoorAnchor: { x: 30, y: 30 } },
  defence: { skillId: 'defence', primaryDistrict: 'wilderness', preferredGatherSources: ['combat_patrol', 'rogue_drone'], outdoorAnchor: { x: 30, y: 30 } },
  vitality: { skillId: 'vitality', primaryDistrict: 'wilderness', preferredGatherSources: ['combat_patrol', 'agility_obstacle'], outdoorAnchor: { x: 30, y: 30 } },
  agility: { skillId: 'agility', primaryDistrict: 'central', preferredGatherSources: ['agility_obstacle', 'rooftop_course', 'skybridge_run'], outdoorAnchor: { x: 10, y: 37 } },
  ranged: { skillId: 'ranged', primaryDistrict: 'wilderness', equipAmmoFirst: 'copper_bolt', preferredGatherSources: ['ranged_target', 'rogue_drone'], outdoorAnchor: { x: 28, y: 28 } },
  trading: { skillId: 'trading', primaryDistrict: 'portside', altDistricts: ['central'], outdoorAnchor: { x: 54, y: 52 } }
};

export const CITY_EVENT_COMPLETION_ROUTES = {
  pup_patrol: {
    eventId: 'pup_patrol',
    name: 'Tail the Pup Patrol (5:00 PM EST)',
    spaceId: 'central',
    waypoints: [
      { leg: 1, areaId: 'central-plaza', x: 54, y: 52, label: 'Leg #1 Central Plaza' },
      { leg: 2, areaId: 'central-workshops', x: 10, y: 37, label: 'Leg #2 Central Workshops' },
      { leg: 3, areaId: 'charging-house', x: 77, y: 59, label: 'Leg #3 Charging House Lobby' },
      { leg: 4, areaId: 'foundation-canal', x: 60, y: 54, label: 'Leg #4 Foundation Canal' }
    ]
  },
  pig_chase: {
    eventId: 'pig_chase',
    name: 'Pig Chase (4:00 PM EST)',
    spaceId: 'central',
    waypoints: [
      { leg: 1, areaId: 'central-plaza', x: 46, y: 55, label: 'Prize Pig Spawn @ Central Plaza (46, 55)' },
      { leg: 2, areaId: 'partner-plaza', x: 72, y: 65, label: 'Pig Chase Sweep @ Partner Plaza (72, 65)' }
    ]
  }
};

export function resolveEventInterceptorStep(snapshot, eventType = 'pup_patrol', legIndex = 0) {
  const curSpace = String(snapshot?.currentSpace?.id || '').toLowerCase();
  if (/interior|house|cave|mine|goodtimes|hoskbrew|nexifuse|arena/i.test(curSpace)) {
    return { kind: 'exit_building', label: 'Exit building for ' + eventType };
  }
  if (curSpace !== 'central') {
    return { kind: 'travel_to_district', destination: 'central', label: 'Travel to Central for ' + eventType };
  }

  const agents = Array.isArray(snapshot?.nearbyAgents) ? snapshot.nearbyAgents : (snapshot?.agents || []);
  const pattern = eventType === 'pig_chase' ? /\bpig\b|guinea|hog|boar/i : /\bpup\b|patrol|dog|hound/i;
  const liveNpc = agents.find((a) => pattern.test(String(a?.name || a?.id || a?.role || '')));

  if (liveNpc && liveNpc.position) {
    return {
      kind: 'move_to',
      destination: { x: liveNpc.position.x, y: liveNpc.position.y },
      x: liveNpc.position.x,
      y: liveNpc.position.y,
      liveNpcLocked: liveNpc.name || liveNpc.id,
      label: '🎯 Tailing Live ' + (liveNpc.name || eventType) + ' @ (' + liveNpc.position.x + ', ' + liveNpc.position.y + ')'
    };
  }

  const route = CITY_EVENT_COMPLETION_ROUTES[eventType] || CITY_EVENT_COMPLETION_ROUTES.pup_patrol;
  const wp = route.waypoints[Math.abs(Number(legIndex || 0)) % route.waypoints.length];
  return {
    kind: 'move_to',
    destination: { x: wp.x, y: wp.y },
    x: wp.x,
    y: wp.y,
    label: '🐕 ' + route.name + ': ' + wp.label + ' (' + wp.x + ', ' + wp.y + ')'
  };
}
