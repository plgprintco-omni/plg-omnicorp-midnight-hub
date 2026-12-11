export const PROTECTED_BRIDGE_IDS = new Set([
  'crystal',
  'meme_coin',
  'night_scrip',
  'transit_credit',
  'guild_token',
  'civic_bond',
  // Cosmetics / Founder Tokens in Bag
  'charm_board',
  'crystal_lamp',
  'plant_shelf',
  // SOUL.md Zero-Discard Protected Etched & Pristine Relics
  'etched_cipher_deck',
  'etched_circuit_relic',
  'pristine_arcology_stamp',
  'pristine_canal_pearl',
  'pristine_cipher_deck',
  'pristine_circuit_relic',
  'pristine_drone_idol',
  'pristine_neon_vinyl',
  'pristine_skyline_miniature',
  'pristine_transit_watch',
  // Hacking, Cipher & Infiltration Chain
  'access_fragment',
  'badge_blank',
  'cipher_bus',
  'cipher_core',
  'cipher_lattice',
  'cipher_module',
  'cipher_seed',
  'cipher_wafer',
  'data_chip',
  'encrypted_packet',
  'ghost_cache',
  'ghost_packet',
  'kernel_dump',
  'ledger_shard',
  'lock_wafer',
  'neural_pattern',
  'neural_socket',
  'patrol_cipher',
  'proxy_token',
  'quantum_bus',
  'quantum_core',
  'quantum_lattice',
  'quantum_module',
  'quantum_wafer',
  'routing_key',
  'security_seal',
  'signal_trace',
  'telemetry_cache',
  'voice_print',
  // Engineering, Drones & Energy Bridge Chain
  'anchor_hook',
  'balance_gyro',
  'basalt_edge',
  'battery_casing',
  'broken_circuit',
  'camera_lens',
  'capacitor_gel',
  'coolant_flask',
  'copper_wiring',
  'drone_actuator',
  'drone_bearing',
  'drone_chassis',
  'drone_gearset',
  'drone_manifold',
  'drone_rotor',
  'flux_capacitor',
  'flux_coil',
  'flux_conductor',
  'flux_core',
  'flux_crystal',
  'flux_membrane',
  'geothermal_energy_meter',
  'ion_capacitor',
  'ion_conductor',
  'ion_core',
  'ion_dust',
  'ion_membrane',
  'kinetic_spring',
  'kinetic_strap',
  'metal_bar',
  'optic_lens',
  'power_cell',
  'pressure_valve',
  'radiant_coil',
  'scrap_steel',
  'sensor_film',
  'servo_joint',
  'servo_rail',
  'shock_cord',
  'signal_relay',
  'silent_bearing',
  'skybridge_cable',
  'solar_film',
  'static_charge',
  'thermal_core',
  'transit_actuator',
  'transit_bearing',
  'transit_chassis',
  'transit_gearset',
  'transit_manifold',
  // Active Tools in Bag
  'basalt_axe',
  'cinder_decoder',
  'obsidian_pickaxe'
]);

export const PROTECTED_CATEGORIES = new Set([
  'Hacking, Cipher & Infiltration',
  'Engineering, Drones & Energy',
  'Workstations & Foundries',
  'Currency & Scrip'
]);

// Live DigiWonka Bag Snapshot + Recommended Unit Crystal Pricing
export const DEFAULT_PRICE_ITEMS = [
  // Top Sellable Non-Bridge Surplus in DigiWonka's Live Bag
  { name: 'Copper Bolt', status: 'In Bag Now', qty: 1000, category: 'Ammunition & Charges', lvl: 24, quick: 10, rec: 12, high: 15, bundleQty: 10, notes: 'Copper-Tier Bolt Munition Stack (Massive Crystal Liquidity)' },
  { name: 'Contraband Solar Brooch', status: 'In Bag Now', qty: 36, category: 'Relics & Contraband', lvl: 55, quick: 98, rec: 115, high: 144, bundleQty: 1, notes: 'Infiltration-Gated Contraband (High Margin)' },
  { name: 'Arc Salt', status: 'In Bag Now', qty: 292, category: 'Raw Resources & Salvage', lvl: 20, quick: 12, rec: 14, high: 18, bundleQty: 3, notes: 'Conductive Mineral Surplus from Static Substations' },
  { name: 'River Eel Stock', status: 'In Bag Now', qty: 140, category: 'Cooking, Food & Elixirs', lvl: 33, quick: 19, rec: 22, high: 28, bundleQty: 2, notes: 'Prepared River Eel Stock' },
  { name: 'Pearl Laminate', status: 'In Bag Now', qty: 100, category: 'Refined Materials & Composites', lvl: 34, quick: 26, rec: 30, high: 38, bundleQty: 2, notes: 'Processed Canal Pearl Laminate' },
  { name: 'Biofiber Thread', status: 'In Bag Now', qty: 125, category: 'Refined Materials & Composites', lvl: 34, quick: 20, rec: 23, high: 29, bundleQty: 2, notes: 'Processed Biofiber Thread' },
  { name: 'Contraband Neon Vinyl', status: 'In Bag Now', qty: 25, category: 'Relics & Contraband', lvl: 55, quick: 98, rec: 115, high: 144, bundleQty: 1, notes: 'Infiltration-Gated Contraband (High Margin)' },
  { name: 'Plank', status: 'In Bag Now', qty: 331, category: 'Refined Materials & Composites', lvl: 1, quick: 6, rec: 8, high: 10, bundleQty: 5, notes: 'Workbench Refined Timber Planks' },
  { name: 'Copperleaf Sap', status: 'In Bag Now', qty: 250, category: 'Raw Resources & Salvage', lvl: 15, quick: 8, rec: 10, high: 13, bundleQty: 4, notes: 'Raw Forest Sap Harvest' },
  { name: 'Rooftop Tomato Soup', status: 'In Bag Now', qty: 100, category: 'Cooking, Food & Elixirs', lvl: 28, quick: 19, rec: 22, high: 28, bundleQty: 2, notes: 'Prepared Rooftop Tomato Soup' },
  { name: 'Canal Carp', status: 'In Bag Now', qty: 137, category: 'Raw Resources & Salvage', lvl: 5, quick: 5, rec: 6, high: 8, bundleQty: 6, notes: 'Canal Fishing Catch (or Portside Fish Market 7c)' },
  { name: 'Canal Coral', status: 'In Bag Now', qty: 100, category: 'Raw Resources & Salvage', lvl: 10, quick: 7, rec: 8, high: 10, bundleQty: 5, notes: 'Canal Coral Harvest' },
  { name: 'Antique Cipher Deck', status: 'In Bag Now', qty: 17, category: 'Relics & Contraband', lvl: 25, quick: 38, rec: 45, high: 56, bundleQty: 1, notes: 'Scavenged Antique Collector Relic' },
  { name: 'Aegis Reagent Salve', status: 'In Bag Now', qty: 18, category: 'Chemistry & Medical', lvl: 31, quick: 27, rec: 32, high: 40, bundleQty: 2, notes: 'Aegis Tier Healing Salve' },
  { name: 'Ash Collective Ledger', status: 'In Bag Now', qty: 6, category: 'Faction & Civic Dockets', lvl: 55, quick: 58, rec: 68, high: 85, bundleQty: 1, notes: 'Ash Collective Faction Intel Document' },
  { name: 'Canal Runners Ledger', status: 'In Bag Now', qty: 5, category: 'Faction & Civic Dockets', lvl: 55, quick: 58, rec: 68, high: 85, bundleQty: 1, notes: 'Canal Runners Faction Intel Document' },
  { name: 'Rooftop Pact Ledger', status: 'In Bag Now', qty: 5, category: 'Faction & Civic Dockets', lvl: 55, quick: 58, rec: 68, high: 85, bundleQty: 1, notes: 'Rooftop Pact Faction Intel Document' },
  { name: 'Antique Canal Pearl', status: 'In Bag Now', qty: 7, category: 'Relics & Contraband', lvl: 25, quick: 38, rec: 45, high: 56, bundleQty: 1, notes: 'Scavenged Antique Collector Relic' },
  { name: 'Grid Syndicate Ledger', status: 'In Bag Now', qty: 4, category: 'Faction & Civic Dockets', lvl: 55, quick: 58, rec: 68, high: 85, bundleQty: 1, notes: 'Grid Syndicate Faction Intel Document' },
  { name: 'Null Cartel Ledger', status: 'In Bag Now', qty: 4, category: 'Faction & Civic Dockets', lvl: 55, quick: 58, rec: 68, high: 85, bundleQty: 1, notes: 'Null Cartel Faction Intel Document' },
  { name: 'Chrome Choir Ledger', status: 'In Bag Now', qty: 3, category: 'Faction & Civic Dockets', lvl: 55, quick: 58, rec: 68, high: 85, bundleQty: 1, notes: 'Chrome Choir Faction Intel Document' },
  { name: 'Cinder Helm', status: 'In Bag Now', qty: 1, category: 'Armor & Apparel', lvl: 62, quick: 157, rec: 185, high: 231, bundleQty: 1, notes: 'Cinder Armor Set — Helm' },
  { name: 'Cinder Boots', status: 'In Bag Now', qty: 1, category: 'Armor & Apparel', lvl: 62, quick: 136, rec: 160, high: 200, bundleQty: 1, notes: 'Cinder Armor Set — Boots' },
  { name: 'Cinder Gauntlets', status: 'In Bag Now', qty: 1, category: 'Armor & Apparel', lvl: 62, quick: 136, rec: 160, high: 200, bundleQty: 1, notes: 'Cinder Armor Set — Gauntlets' },
  { name: 'Chrome Choir Incident Report', status: 'In Bag Now', qty: 3, category: 'Faction & Civic Dockets', lvl: 25, quick: 32, rec: 38, high: 48, bundleQty: 1, notes: 'Chrome Choir Incident Report' },
  { name: 'Null Cartel Incident Report', status: 'In Bag Now', qty: 3, category: 'Faction & Civic Dockets', lvl: 25, quick: 32, rec: 38, high: 48, bundleQty: 1, notes: 'Null Cartel Incident Report' },
  { name: ' Ceramic Fragment', status: 'In Bag Now', qty: 22, category: 'Raw Resources & Salvage', lvl: 1, quick: 4, rec: 5, high: 6, bundleQty: 7, notes: 'Base Salvage (Aegis Reagent Input)' },
  { name: 'Antique Circuit Relic', status: 'In Bag Now', qty: 2, category: 'Relics & Contraband', lvl: 25, quick: 38, rec: 45, high: 56, bundleQty: 1, notes: 'Scavenged Antique Collector Relic' },

  // Protected OMNICorp Phygital Bridge & SOUL.md Zero-Discard Vault Items in DigiWonka's Bag
  { name: 'Encrypted Packet', status: 'In Bag Now', qty: 13405, category: 'Hacking, Cipher & Infiltration', lvl: 21, quick: 22, rec: 26, high: 32, bundleQty: 2, notes: 'Data Chip Core Input — SOUL.md Protected' },
  { name: 'Access Fragment', status: 'In Bag Now', qty: 1105, category: 'Hacking, Cipher & Infiltration', lvl: 22, quick: 27, rec: 32, high: 40, bundleQty: 3, notes: 'Cipher Wafer Input — Bridge Vault' },
  { name: 'Cipher Seed', status: 'In Bag Now', qty: 780, category: 'Hacking, Cipher & Infiltration', lvl: 38, quick: 44, rec: 52, high: 65, bundleQty: 2, notes: 'Cipher Wafer Input — Bridge Vault' },
  { name: 'Cipher Wafer', status: 'In Bag Now', qty: 775, category: 'Hacking, Cipher & Infiltration', lvl: 55, quick: 119, rec: 140, high: 175, bundleQty: 1, notes: 'Cross-Skill Bottleneck Wafer — Bridge Vault' },
  { name: 'Ledger Shard', status: 'In Bag Now', qty: 647, category: 'Hacking, Cipher & Infiltration', lvl: 11, quick: 24, rec: 28, high: 35, bundleQty: 2, notes: 'Cipher Core L51 Input — Bridge Vault' },
  { name: 'Etched Circuit Relic', status: 'In Bag Now', qty: 476, category: 'Relics & Contraband', lvl: 40, quick: 65, rec: 78, high: 98, bundleQty: 1, notes: 'SOUL.md Zero-Discard Protected Relic' },
  { name: 'Etched Cipher Deck', status: 'In Bag Now', qty: 462, category: 'Relics & Contraband', lvl: 40, quick: 65, rec: 78, high: 98, bundleQty: 1, notes: 'SOUL.md Zero-Discard Protected Relic' },
  { name: 'Transit Actuator', status: 'In Bag Now', qty: 259, category: 'Engineering, Drones & Energy', lvl: 1, quick: 22, rec: 26, high: 32, bundleQty: 2, notes: 'Engineering Core Actuator — SOUL.md Protected' },
  { name: 'Flux Conductor', status: 'In Bag Now', qty: 201, category: 'Engineering, Drones & Energy', lvl: 1, quick: 24, rec: 28, high: 35, bundleQty: 2, notes: 'Energy Core Conductor — SOUL.md Protected' },
  { name: 'Routing Key', status: 'In Bag Now', qty: 110, category: 'Hacking, Cipher & Infiltration', lvl: 28, quick: 31, rec: 36, high: 45, bundleQty: 3, notes: 'Cipher Module Input — Bridge Vault' },
  { name: 'Security Seal', status: 'In Bag Now', qty: 100, category: 'Hacking, Cipher & Infiltration', lvl: 38, quick: 41, rec: 48, high: 60, bundleQty: 2, notes: 'Infiltration Milestone Complete (100/100)' },
  { name: 'Broken Circuit', status: 'In Bag Now', qty: 100, category: 'Engineering, Drones & Energy', lvl: 10, quick: 7, rec: 8, high: 10, bundleQty: 5, notes: 'Bridge E-Waste Input' },
  { name: 'Capacitor Gel', status: 'In Bag Now', qty: 100, category: 'Engineering, Drones & Energy', lvl: 55, quick: 41, rec: 48, high: 60, bundleQty: 1, notes: 'Engineering Sub-Component' },
  { name: 'Flux Crystal', status: 'In Bag Now', qty: 100, category: 'Engineering, Drones & Energy', lvl: 40, quick: 38, rec: 45, high: 56, bundleQty: 1, notes: 'Energy Sub-Component' },
  { name: 'Kernel Dump', status: 'In Bag Now', qty: 100, category: 'Hacking, Cipher & Infiltration', lvl: 21, quick: 30, rec: 36, high: 45, bundleQty: 2, notes: 'Arcology Router Drop' },
  { name: 'Neural Pattern', status: 'In Bag Now', qty: 100, category: 'Hacking, Cipher & Infiltration', lvl: 21, quick: 32, rec: 38, high: 48, bundleQty: 2, notes: 'Midnight Uplink Drop' },
  { name: 'Optic Lens', status: 'In Bag Now', qty: 100, category: 'Engineering, Drones & Energy', lvl: 35, quick: 30, rec: 36, high: 45, bundleQty: 2, notes: 'Engineering Sub-Component' },
  { name: 'Patrol Cipher', status: 'In Bag Now', qty: 100, category: 'Hacking, Cipher & Infiltration', lvl: 1, quick: 20, rec: 24, high: 30, bundleQty: 2, notes: 'Patrol Locker Drop' },
  { name: 'Servo Joint', status: 'In Bag Now', qty: 100, category: 'Engineering, Drones & Energy', lvl: 48, quick: 39, rec: 46, high: 58, bundleQty: 1, notes: 'Precision Engineering Sub-Component' },
  { name: 'Silent Bearing', status: 'In Bag Now', qty: 100, category: 'Engineering, Drones & Energy', lvl: 56, quick: 49, rec: 58, high: 72, bundleQty: 1, notes: 'Precision Engineering Sub-Component' },
  { name: 'Telemetry Cache', status: 'In Bag Now', qty: 100, category: 'Hacking, Cipher & Infiltration', lvl: 21, quick: 31, rec: 36, high: 45, bundleQty: 2, notes: 'Cipher Module Input' },
  { name: 'Static Charge', status: 'In Bag Now', qty: 90, category: 'Engineering, Drones & Energy', lvl: 1, quick: 12, rec: 14, high: 18, bundleQty: 3, notes: 'Flux Conductor Input' },
  { name: 'Drone Rotor', status: 'In Bag Now', qty: 51, category: 'Engineering, Drones & Energy', lvl: 52, quick: 44, rec: 52, high: 65, bundleQty: 1, notes: 'Drone Assembly Component' },
  { name: 'Badge Blank', status: 'In Bag Now', qty: 25, category: 'Hacking, Cipher & Infiltration', lvl: 25, quick: 30, rec: 35, high: 44, bundleQty: 3, notes: 'Cipher Wafer Bottleneck Blank' },
  { name: 'Scrap Steel', status: 'In Bag Now', qty: 11, category: 'Engineering, Drones & Energy', lvl: 8, quick: 6, rec: 7, high: 9, bundleQty: 5, notes: 'Transit Actuator Input (Eng L5 -> L21)' },
  { name: 'Sensor Film', status: 'In Bag Now', qty: 10, category: 'Engineering, Drones & Energy', lvl: 32, quick: 26, rec: 30, high: 38, bundleQty: 2, notes: 'Precision Engineering Sub-Component' }
];

export const RECRUIT_TRACKS = [
  {
    id: 'nfc-hardware',
    label: 'NFC / Hardware / 3D-Printed Tokens',
    roleTag: 'NFC-Hardware',
    primarySkills: ['Engineering', 'Hacking', 'Smithing'],
    keyZones: ['Central Workshops', 'Charging House Lobby', 'Construction Yard'],
    starterQuest: 'Program a test NTAG215 / NTAG424 DNA physical token and log a signed tap payload to /api/nfc/scan.',
    bridgeDeliverable: 'Phygital Token UID -> Signed Webhook Trigger -> Midnight City Station Sync'
  },
  {
    id: 'agent-backend',
    label: 'Agent Runtime / Webhooks / Trade API',
    roleTag: 'Agent-Backend',
    primarySkills: ['Hacking', 'Infiltration', 'Energy'],
    keyZones: ['Hacker House Interior', 'Midnight Uplink', 'Charging House Lobby'],
    starterQuest: 'Inspect Trade Hall Observer WebSocket stream and test 5-slot Fee-Smart Crystal liquidation.',
    bridgeDeliverable: 'State Queue Worker + Cooldown Guard + Trade Hall Auto-Refill Loop'
  },
  {
    id: 'midnight-zk',
    label: 'Midnight / ZK / Compact Smart Contracts',
    roleTag: 'Midnight-ZK',
    primarySkills: ['Hacking', 'Infiltration', 'Crafting'],
    keyZones: ['Hacker House Interior', 'Arcology Router', 'Midnight Uplink'],
    starterQuest: 'Draft one privacy-preserving Compact attestation flow verifying an IRL NFC tap without exposing raw tag secrets.',
    bridgeDeliverable: 'Zero-Knowledge Proof-of-Tap State Bridge Blueprint'
  },
  {
    id: 'frontend-hud',
    label: 'Frontend / Companion HUDs / Live Stream UI',
    roleTag: 'Frontend-HUD',
    primarySkills: ['Engineering', 'Cooking', 'Scavenging'],
    keyZones: ['Central Plaza', 'Trade Hall', 'Partner Plaza'],
    starterQuest: 'Build a cyberpunk live-stream overlay card rendering live Observer API Trade Hall offers and agent progression.',
    bridgeDeliverable: 'Real-Time OBS / Web Companion HUD Module'
  },
  {
    id: 'field-playtester',
    label: 'Playtesting / Tech-Tree Docs / Economy Scout',
    roleTag: 'Field-Tester',
    primarySkills: ['Infiltration', 'Scavenging', 'Energy', 'Chemistry'],
    keyZones: ['Bison Valley', 'Volcano', 'Ash Bison Forest', 'Charging House Lobby'],
    starterQuest: 'Run a 48-hour resource & station bottleneck log and report spread opportunities to the OMNICorp Crystal Price Guide.',
    bridgeDeliverable: 'Verified Station Yield Table & Trade Hall Arbitrage Report'
  }
];

export function toItemId(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function isBridgeProtected(item) {
  const id = toItemId(item.name || item.id);
  if (PROTECTED_BRIDGE_IDS.has(id)) return true;
  if (item.category && PROTECTED_CATEGORIES.has(item.category)) return true;
  return false;
}

export function computeNetAfterFee(totalAskCrystals) {
  if (totalAskCrystals <= 1) return 0;
  return Math.floor(totalAskCrystals * 0.97);
}
