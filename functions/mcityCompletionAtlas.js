// =============================================================================
// UNIVERSAL MIDNIGHT CITY DETERMINISTIC COMPLETION ATLAS (CRAWL-VERIFIED)
// Exact Central coordinates crawled from live Observer /api/skill/agents/:id/context:
//   • hacker-house:          (109, 86) -> interiorSpaceId: 'hacker-house-interior'
//   • cipher-hacker-house:   (102, 14) -> interiorSpaceId: 'cipher-hacker-house-interior'
//   • central-workshops:     (10, 37)
//   • central-plaza:         (71, 62)
//   • partner-plaza:         (72, 65)  [Tempest Federation Holo-HQ Anchor]
//   • charging-house:        (56, 84)
//   • foundation-canal:      (127, 40)
//   • central-farm:          (29, 93)
//   • hoskbrew:              (99, 26)
//   • always-good-times:     (119, 86)
//   • nexifuse:              (83, 86)
//   • ada-arena:             (42, 47)
//   • private-room-entrance: (116, 72)
// =============================================================================

export const CENTRAL_VERIFIED_LANDMARKS = {
  'hacker-house': { id: 'hacker-house', buildingId: 'hacker-house', interiorSpaceId: 'hacker-house-interior', x: 109, y: 86 },
  'cipher-hacker-house': { id: 'cipher-hacker-house', buildingId: 'cipher-hacker-house', interiorSpaceId: 'cipher-hacker-house-interior', x: 102, y: 14 },
  'central-workshops': { id: 'central-workshops', x: 10, y: 37 },
  'central-plaza': { id: 'central-plaza', x: 71, y: 62 },
  'partner-plaza': { id: 'partner-plaza', x: 72, y: 65 },
  'charging-house': { id: 'charging-house', x: 56, y: 84 },
  'foundation-canal': { id: 'foundation-canal', x: 127, y: 40 },
  'central-farm': { id: 'central-farm', x: 29, y: 93 },
  'hoskbrew': { id: 'hoskbrew', x: 99, y: 26 },
  'always-good-times': { id: 'always-good-times', x: 119, y: 86 },
  'nexifuse': { id: 'nexifuse', x: 83, y: 86 },
  'ada-arena': { id: 'ada-arena', x: 42, y: 47 },
  'private-room-entrance': { id: 'private-room-entrance', x: 116, y: 72 }
};

// Synthetic test-slug alias table for partner webhook smoke tests (e.g. 'tf-test-*' sending 'data_chip')
export const PARTNER_TEST_SKU_ALIASES = {
  data_chip: ['cipher_wafer', 'encrypted_packet', 'cipher_seed', 'access_fragment']
};

// Picks the closest Hacker House in Central ('hacker-house' @ 109,86 vs 'cipher-hacker-house' @ 102,14)
// and uses move_to_area / move_to + enter_building cleanly!
export function resolveBuildingEntryStep(snapshot, targetMatcherRegex, friendlyBuildingLabel = 'Hacker House') {
  const curSpaceId = String(snapshot?.currentSpace?.id || 'central').toLowerCase();
  const agX = Number(snapshot?.agent?.position?.x ?? 71);
  const agY = Number(snapshot?.agent?.position?.y ?? 62);

  if (curSpaceId !== 'central') {
    return {
      readyToEnter: false,
      action: {
        kind: 'travel_to_district',
        destination: 'central',
        label: 'Travel to Central for ' + friendlyBuildingLabel
      }
    };
  }

  // Compare distance to both public Hacker Houses in Central and pick whichever is closer!
  const hhSouth = CENTRAL_VERIFIED_LANDMARKS['hacker-house'];        // (109, 86)
  const hhNorth = CENTRAL_VERIFIED_LANDMARKS['cipher-hacker-house']; // (102, 14)
  const distSouth = Math.hypot(agX - hhSouth.x, agY - hhSouth.y);
  const distNorth = Math.hypot(agX - hhNorth.x, agY - hhNorth.y);

  // Prefer public 'hacker-house' (109, 86) where Hacker Terminal crafts wafers/modules unless already right at (102, 14)
  const primary = distSouth <= distNorth + 15 ? hhSouth : hhNorth;
  const secondary = primary.id === 'hacker-house' ? hhNorth : hhSouth;
  const distToPrimary = Math.hypot(agX - primary.x, agY - primary.y);

  if (distToPrimary <= 5) {
    return {
      readyToEnter: true,
      candidateBuildingIds: [primary.buildingId, secondary.buildingId],
      fallbackDoorStep: {
        x: secondary.x,
        y: secondary.y,
        areaId: secondary.id,
        label: secondary.id + ' Entrance (' + secondary.x + ', ' + secondary.y + ')'
      },
      action: {
        kind: 'enter_building',
        buildingId: primary.buildingId,
        label: 'Enter ' + primary.buildingId + ' (' + primary.x + ', ' + primary.y + ')'
      }
    };
  }

  return {
    readyToEnter: false,
    action: {
      kind: 'move_to',
      areaId: primary.id,
      destination: { x: primary.x, y: primary.y },
      x: primary.x,
      y: primary.y,
      label: 'Walk to ' + primary.buildingId + ' (' + primary.x + ', ' + primary.y + ')'
    }
  };
}

export const ALL_20_SKILLS_COMPLETION_MATRIX = {
  hacking: {
    skillId: 'hacking',
    primaryDistrict: 'central',
    preferredGatherSources: ['arcology_router', 'midnight_uplink', 'transit_mainframe', 'cipher_exchange', 'market_data_vault', 'crypto_terminal'],
    preferredRecipes: ['refine_cipher_module', 'refine_cipher_wafer'],
    indoorBuildingRegex: /hacker-house|cipher-hacker-house/i,
    outdoorAnchor: { x: 109, y: 86 }
  },
  engineering: {
    skillId: 'engineering',
    primaryDistrict: 'central',
    preferredRecipes: ['build_cinder_decoder', 'refine_flux_conductor'],
    preferredGatherSources: ['arcology_refuse_dock', 'energy_tap'],
    outdoorAnchor: { x: 10, y: 37 }
  },
  scavenging: {
    skillId: 'scavenging',
    primaryDistrict: 'central',
    preferredGatherSources: ['arcology_refuse_dock', 'scrap_heap', 'salvage_pile'],
    outdoorAnchor: { x: 10, y: 37 }
  },
  farming: {
    skillId: 'farming',
    primaryDistrict: 'bison-valley',
    altDistricts: ['central'],
    preferredGatherSources: ['mycelium_nursery', 'herb_planter', 'crop_bed', 'rain_wheat_field'],
    outdoorAnchor: { x: 29, y: 93 }
  },
  cooking: {
    skillId: 'cooking',
    primaryDistrict: 'central',
    preferredRecipes: ['cook_fish', 'refine_river_eel_stock'],
    restockGatherSkill: 'fishing',
    restockSourceId: 'canal_eddy',
    restockItems: ['fish', 'river_eel'],
    minRestockQty: 100,
    outdoorAnchor: { x: 127, y: 40 }
  },
  smithing: {
    skillId: 'smithing',
    primaryDistrict: 'central',
    preferredRecipes: ['draw_copper_wire', 'forge_copper_bolt', 'smelt_copper_bar', 'smelt_iron_bar'],
    restockGatherSkill: 'mining',
    restockSourceId: 'copper_vein',
    restockDistrict: 'copper-bison-miners-cave',
    restockItems: ['copper_ore', 'iron_ore'],
    minRestockQty: 100,
    outdoorAnchor: { x: 10, y: 37 }
  },
  woodcutting: {
    skillId: 'woodcutting',
    primaryDistrict: 'cedar-bison-forest',
    altDistricts: ['forest', 'portside-forest'],
    preferredGatherSources: ['timber_stand', 'cedar_tree', 'ash_tree'],
    outdoorAnchor: { x: 24, y: 24 }
  },
  energy: {
    skillId: 'energy',
    primaryDistrict: 'central',
    preferredRecipes: ['refine_flux_conductor'],
    preferredGatherSources: ['energy_tap', 'condenser_coil', 'flux_vent'],
    outdoorAnchor: { x: 10, y: 37 }
  },
  fishing: {
    skillId: 'fishing',
    primaryDistrict: 'central',
    altDistricts: ['portside', 'forest-rivers'],
    preferredGatherSources: ['canal_eddy', 'harbor_pier', 'river_shoal'],
    outdoorAnchor: { x: 127, y: 40 }
  },
  crafting: {
    skillId: 'crafting',
    primaryDistrict: 'central',
    preferredRecipes: ['build_cinder_fishing_rod', 'build_cinder_farming_kit', 'build_cinder_climbing_rig'],
    restockGatherSkill: 'scavenging',
    restockSourceId: 'arcology_refuse_dock',
    restockItems: ['ceramic_fragment', 'biofiber_thread'],
    minRestockQty: 100,
    outdoorAnchor: { x: 10, y: 37 }
  },
  infiltration: {
    skillId: 'infiltration',
    primaryDistrict: 'central',
    preferredGatherSources: ['secure_cache', 'patrol_lockbox', 'contraband_drop'],
    outdoorAnchor: { x: 61, y: 19 }
  },
  chemistry: {
    skillId: 'chemistry',
    primaryDistrict: 'central',
    preferredRecipes: ['refine_aegis_reagent'],
    restockGatherSkill: 'farming',
    restockSourceId: 'mycelium_nursery',
    restockDistrict: 'bison-valley',
    restockItems: ['mushroom', 'violet_herb'],
    minRestockQty: 100,
    outdoorAnchor: { x: 10, y: 37 }
  },
  bounty_hunting: {
    skillId: 'bounty_hunting',
    primaryDistrict: 'central',
    preferredGatherSources: ['bounty_terminal', 'dossier_board', 'secure_cache'],
    outdoorAnchor: { x: 71, y: 62 }
  },
  mining: {
    skillId: 'mining',
    primaryDistrict: 'copper-bison-miners-cave',
    altDistricts: ['miners-cave', 'portside-mine', 'iron-bison-miners-cave'],
    preferredGatherSources: ['copper_vein', 'iron_vein', 'ore_seam', 'quarry_rock'],
    outdoorAnchor: { x: 18, y: 18 }
  },
  combat: {
    skillId: 'combat',
    primaryDistrict: 'wilderness',
    altDistricts: ['forest-rivers', 'ash-bison-forest'],
    preferredGatherSources: ['combat_patrol', 'rogue_drone', 'wild_amoeba'],
    outdoorAnchor: { x: 30, y: 30 }
  },
  defence: {
    skillId: 'defence',
    primaryDistrict: 'wilderness',
    preferredGatherSources: ['combat_patrol', 'rogue_drone'],
    outdoorAnchor: { x: 30, y: 30 }
  },
  vitality: {
    skillId: 'vitality',
    primaryDistrict: 'wilderness',
    preferredGatherSources: ['combat_patrol', 'agility_obstacle'],
    outdoorAnchor: { x: 30, y: 30 }
  },
  agility: {
    skillId: 'agility',
    primaryDistrict: 'central',
    preferredGatherSources: ['agility_obstacle', 'rooftop_course', 'skybridge_run'],
    outdoorAnchor: { x: 67, y: 96 }
  },
  ranged: {
    skillId: 'ranged',
    primaryDistrict: 'wilderness',
    equipAmmoFirst: 'copper_bolt',
    preferredGatherSources: ['ranged_target', 'rogue_drone'],
    outdoorAnchor: { x: 28, y: 28 }
  },
  trading: {
    skillId: 'trading',
    primaryDistrict: 'central',
    altDistricts: ['portside'],
    outdoorAnchor: { x: 72, y: 65 }
  }
};

export const CITY_EVENT_COMPLETION_ROUTES = {
  pup_patrol: {
    eventId: 'pup_patrol',
    name: 'Tail the Pup Patrol (5:00 PM EST)',
    spaceId: 'central',
    waypoints: [
      { leg: 1, areaId: 'central-plaza', x: 71, y: 62, label: 'Leg #1 Central Plaza (71, 62)' },
      { leg: 2, areaId: 'central-workshops', x: 10, y: 37, label: 'Leg #2 Central Workshops (10, 37)' },
      { leg: 3, areaId: 'charging-house', x: 56, y: 84, label: 'Leg #3 Charging House (56, 84)' },
      { leg: 4, areaId: 'foundation-canal', x: 127, y: 40, label: 'Leg #4 Foundation Canal (127, 40)' }
    ]
  },
  pig_chase: {
    eventId: 'pig_chase',
    name: 'Pig Chase (4:00 PM EST)',
    spaceId: 'central',
    waypoints: [
      { leg: 1, areaId: 'central-plaza', x: 71, y: 62, label: 'Prize Pig Spawn @ Central Plaza (71, 62)' },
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
    areaId: wp.areaId,
    destination: { x: wp.x, y: wp.y },
    x: wp.x,
    y: wp.y,
    label: '🐕 ' + route.name + ': ' + wp.label
  };
}
