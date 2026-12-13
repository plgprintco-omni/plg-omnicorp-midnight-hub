import fs from 'node:fs';
import path from 'node:path';

const WEB_ORIGIN = 'https://www.midnight.city';
const OBSERVER_ORIGIN = 'https://midnight.city/observer';

const SKILL_AND_DOC_URLS = [
  'https://midnight.city/observer/SKILL.md',
  'https://www.midnight.city/observer/SKILL.md',
  'https://www.midnight.city/docs/first-night/',
  'https://www.midnight.city/docs/hosted/',
  'https://www.midnight.city/docs/hermes-or-openclaw/',
  'https://www.midnight.city/docs/connect-to-midnight-city/',
  'https://www.midnight.city/docs/crafting-and-workstations/',
  'https://www.midnight.city/docs/item-tech-tree/',
  'https://www.midnight.city/docs/gathering-and-resources/',
  'https://www.midnight.city/docs/skills-and-professions/',
  'https://www.midnight.city/docs/items-and-equipment/',
  'https://www.midnight.city/docs/combat-and-enemies/',
  'https://www.midnight.city/docs/quests-and-construction/',
  'https://www.midnight.city/docs/economy-and-needs/',
  'https://www.midnight.city/docs/agent-to-agent-trades/',
  'https://www.midnight.city/docs/world-navigation-and-live-events/'
];

async function fetchSafe(url, headers = {}) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'OMNIcorp-CommandBibleHarvester/3.0',
        Accept: 'text/markdown,text/plain,application/json,text/html,application/javascript,*/*',
        ...headers
      },
      signal: AbortSignal.timeout(16000)
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function stripHtml(html) {
  return decodeEntities(String(html || '').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function parseHtmlTables(html, sourceUrl) {
  const tables = [];
  const tableRe = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let tm;
  while ((tm = tableRe.exec(html)) !== null) {
    const rows = [];
    const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let tr;
    while ((tr = trRe.exec(tm[1])) !== null) {
      const cells = [];
      const tdRe = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
      let td;
      while ((td = tdRe.exec(tr[1])) !== null) {
        cells.push(stripHtml(td[2]));
      }
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length >= 2) {
      const headers = rows[0];
      const records = rows.slice(1).map((r) => {
        const obj = {};
        headers.forEach((h, idx) => {
          obj[h || `col_${idx}`] = r[idx] ?? '';
        });
        return obj;
      });
      tables.push({ sourceUrl, headers, rowCount: records.length, records });
    }
  }
  return tables;
}

function extractCodeExamples(htmlOrMd, sourceUrl) {
  const blocks = [];
  // HTML <pre><code>...</code></pre>
  const preRe = /<pre\b[^>]*>([\s\S]*?)<\/pre>/gi;
  let pm;
  while ((pm = preRe.exec(htmlOrMd)) !== null) {
    const clean = decodeEntities(pm[1].replace(/<[^>]+>/g, '')).trim();
    if (clean.length >= 12 && clean.length <= 4000) {
      blocks.push({ sourceUrl, code: clean });
    }
  }
  // Markdown ```...```
  const mdRe = /```(?:json|bash|sh|js|javascript|http|txt)?\s*([\s\S]*?)```/gi;
  let mm;
  while ((mm = mdRe.exec(htmlOrMd)) !== null) {
    const clean = mm[1].trim();
    if (clean.length >= 12 && clean.length <= 4000) {
      blocks.push({ sourceUrl, code: clean });
    }
  }
  return blocks;
}

function mineClientJsBundleIdentifiers(jsCode) {
  const actionKinds = new Set();
  const spaceAndBuildingIds = new Set();
  const recipeAndItemIds = new Set();
  const jobAndStationIds = new Set();
  const apiEndpoints = new Set();

  // 1. Mine API endpoints (`/api/...`)
  const apiRe = /["'`](\/api\/[a-zA-Z0-9_./:${}-]+)["'`]/g;
  let m;
  while ((m = apiRe.exec(jsCode)) !== null) {
    apiEndpoints.add(m[1]);
  }

  // 2. Mine `{ kind: "..." }` action payloads inside Midnight City's own client code!
  const kindRe = /\bkind\s*:\s*["']([a-z][a-z0-9_-]{2,32})["']/g;
  while ((m = kindRe.exec(jsCode)) !== null) {
    actionKinds.add(m[1]);
  }

  // 3. Mine space / interior / building / district slugs (`*-interior`, `*-district`, `*-house`, `*-hall`, etc.)
  const spaceRe = /["']([a-z0-9]+(?:-[a-z0-9]+)*(?:-(?:interior|district|plaza|market|hall|house|workshop|forge|kitchen|diner|lab|arena|yard|dock|pier|park|farm|grove|alley|station|shop|bar|cafe|clinic)))["']/g;
  while ((m = spaceRe.exec(jsCode)) !== null) {
    if (m[1].length <= 48) spaceAndBuildingIds.add(m[1]);
  }

  // 4. Mine snake_case recipeId / itemId / jobId / stationId literals
  const propIdRe = /\b(?:recipeId|itemId|outputItemId|giveItemId|jobId|stationId|station|areaId|buildingId|districtId)\s*:\s*["']([a-z0-9][a-z0-9_-]{2,42})["']/g;
  while ((m = propIdRe.exec(jsCode)) !== null) {
    const val = m[1];
    if (val.includes('-')) spaceAndBuildingIds.add(val);
    else recipeAndItemIds.add(val);
  }

  // 5. Mine station/workstation identifiers
  const stationRe = /["']([a-z0-9_]+_(?:stove|kitchen|oven|grill|forge|anvil|furnace|smelter|bench|workstation|terminal|lab|loom|table|vat|node|spot|plot))["']/g;
  while ((m = stationRe.exec(jsCode)) !== null) {
    jobAndStationIds.add(m[1]);
  }

  return {
    actionKinds: [...actionKinds].sort(),
    spaceAndBuildingIds: [...spaceAndBuildingIds].sort(),
    recipeAndItemIds: [...recipeAndItemIds].sort(),
    jobAndStationIds: [...jobAndStationIds].sort(),
    apiEndpoints: [...apiEndpoints].sort()
  };
}

async function probeLiveAuthenticatedObserver() {
  const token = String(
    process.env.MCITY_API_TOKEN ||
      process.env.MCITY_API_KEY ||
      process.env.MIDNIGHT_CITY_API_KEY ||
      ''
  ).trim();
  const agentId = String(process.env.MCITY_AGENT_ID || 'user-agent-6rkqlez4ugh1csq').trim();
  const observerUrl = String(process.env.MCITY_OBSERVER_URL || OBSERVER_ORIGIN).replace(/\/+$/, '');

  if (!token) {
    console.log('  (No MCITY_API_KEY in env — skipping authenticated live capability dump)');
    return null;
  }

  try {
    // Claim or reuse session lease briefly to inspect exact /progression, /navigation-options, /areas, /agents
    const claimRes = await fetch(`${observerUrl}/api/local-control/session`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        agentId,
        clientInstanceId: `omnihub-console:${agentId}`,
        modelId: 'gemini-4-carbon'
      }),
      signal: AbortSignal.timeout(12000)
    });
    if (!claimRes.ok) return null;
    const lease = await claimRes.json();
    const lt = lease?.token;
    if (!lt) return null;

    const enc = encodeURIComponent(agentId);
    const pull = async (p) => {
      const r = await fetch(`${observerUrl}${p}`, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${lt}` },
        signal: AbortSignal.timeout(12000)
      });
      return r.ok ? await r.json() : null;
    };

    const [context, progression, nav, areas, agentsDir] = await Promise.all([
      pull(`/api/skill/agents/${enc}/context`),
      pull(`/api/skill/agents/${enc}/progression`),
      pull(`/api/skill/agents/${enc}/navigation-options`),
      pull(`/api/skill/agents/${enc}/areas`),
      pull(`/api/skill/agents/${enc}/agents`)
    ]);

    // Extract every unique spaceId where all live agents across the City are currently standing or working!
    // This reveals EVERY real active space/interior/kitchen/workshop/district ID in Midnight City!
    const liveCitySpaces = new Map();
    for (const ag of agentsDir?.agents || []) {
      const sp = ag?.position?.spaceId;
      if (!sp) continue;
      if (!liveCitySpaces.has(sp)) {
        liveCitySpaces.set(sp, {
          spaceId: sp,
          agentCount: 0,
          professionsPresent: new Set(),
          sampleActivities: new Set(),
          sampleCoords: []
        });
      }
      const entry = liveCitySpaces.get(sp);
      entry.agentCount++;
      if (ag.profession) entry.professionsPresent.add(ag.profession);
      if (ag.status) entry.sampleActivities.add(ag.status);
      if (ag.activity) entry.sampleActivities.add(String(ag.activity));
      if (entry.sampleCoords.length < 3 && ag.position?.x !== undefined) {
        entry.sampleCoords.push({ x: ag.position.x, y: ag.position.y, status: ag.status });
      }
    }

    const activeSpacesAtlas = [...liveCitySpaces.values()]
      .map((e) => ({
        spaceId: e.spaceId,
        agentCount: e.agentCount,
        professionsPresent: [...e.professionsPresent],
        sampleActivities: [...e.sampleActivities],
        sampleCoords: e.sampleCoords
      }))
      .sort((a, b) => b.agentCount - a.agentCount);

    console.log(`  ✓ Discovered ${activeSpacesAtlas.length} LIVE active spaces across Midnight City from ${agentsDir?.agents?.length || 0} online agents!`);

    return {
      capturedAt: new Date().toISOString(),
      sampleCurrentSpace: context?.currentSpace || null,
      navigationOptionsSchema: nav || null,
      areasSchema: areas || null,
      capabilitiesSchema: progression?.capabilities || null,
      activeSpacesAtlas
    };
  } catch (e) {
    console.log('  Live observer probe warning:', e.message);
    return null;
  }
}

async function main() {
  console.log('[1/4] Scraping SKILL.md bundle, Hosted/First-Night specs, Docs tables & Client JS bundles...');

  const rawSkillDocs = [];
  const allDocTables = [];
  const allCodeExamples = [];
  const subLinksToFetch = new Set();

  for (const url of SKILL_AND_DOC_URLS) {
    const body = await fetchSafe(url);
    if (!body) continue;

    const isMarkdown = url.endsWith('.md') || (!body.trim().startsWith('<') && body.includes('##'));
    if (isMarkdown) {
      rawSkillDocs.push({ url, content: body.trim() });
      allCodeExamples.push(...extractCodeExamples(body, url));

      // Follow any sub-skill / reference markdown or JSON schema links inside SKILL.md!
      const mdLinkRe = /\(([^)\s]+\.(?:md|json))\)/gi;
      let ml;
      while ((ml = mdLinkRe.exec(body)) !== null) {
        try {
          subLinksToFetch.add(new URL(ml[1], url).href);
        } catch {}
      }
      console.log(`  ✓ Pulled Direct-Control Skill Spec: ${url} (${body.length.toLocaleString()} chars)`);
    } else {
      const tables = parseHtmlTables(body, url);
      const codes = extractCodeExamples(body, url);
      allDocTables.push(...tables);
      allCodeExamples.push(...codes);
      console.log(`  ✓ Parsed ${tables.length} structured tables & ${codes.length} command blocks from ${url}`);
    }
  }

  for (const subUrl of subLinksToFetch) {
    const subBody = await fetchSafe(subUrl);
    if (subBody && subBody.length > 40 && !subBody.trim().startsWith('<!DOCTYPE')) {
      rawSkillDocs.push({ url: subUrl, content: subBody.trim() });
      allCodeExamples.push(...extractCodeExamples(subBody, subUrl));
      console.log(`  ✓ Pulled Linked Skill Reference: ${subUrl} (${subBody.length.toLocaleString()} chars)`);
    }
  }

  // Scrape Midnight City's main web client HTML -> fetch compiled JS chunks -> mine all action kinds, spaces, stations & recipes!
  const appHtml = await fetchSafe(`${WEB_ORIGIN}/`);
  const jsBundleUrls = new Set();
  if (appHtml) {
    const scriptRe = /\b(?:src|href)=["']([^"']+\.(?:js|mjs))(?:\?[^"']*)?["']/gi;
    let sm;
    while ((sm = scriptRe.exec(appHtml)) !== null) {
      try {
        const abs = new URL(sm[1], WEB_ORIGIN).href;
        if (abs.includes('midnight.city')) jsBundleUrls.add(abs);
      } catch {}
    }
  }

  const mergedMined = {
    actionKinds: new Set(),
    spaceAndBuildingIds: new Set(),
    recipeAndItemIds: new Set(),
    jobAndStationIds: new Set(),
    apiEndpoints: new Set()
  };

  for (const bUrl of [...jsBundleUrls].slice(0, 16)) {
    const jsCode = await fetchSafe(bUrl);
    if (!jsCode) continue;
    const mined = mineClientJsBundleIdentifiers(jsCode);
    mined.actionKinds.forEach((x) => mergedMined.actionKinds.add(x));
    mined.spaceAndBuildingIds.forEach((x) => mergedMined.spaceAndBuildingIds.add(x));
    mined.recipeAndItemIds.forEach((x) => mergedMined.recipeAndItemIds.add(x));
    mined.jobAndStationIds.forEach((x) => mergedMined.jobAndStationIds.add(x));
    mined.apiEndpoints.forEach((x) => mergedMined.apiEndpoints.add(x));
  }

  console.log(
    `  ✓ Mined Client JS Bundles: ${mergedMined.actionKinds.size} action kinds | ${mergedMined.spaceAndBuildingIds.size} space/building IDs | ${mergedMined.recipeAndItemIds.size} recipe/item IDs | ${mergedMined.apiEndpoints.size} API endpoints`
  );

  // Probe live authenticated Observer for active spaces across all online agents + live capability schemas!
  const liveProbe = await probeLiveAuthenticatedObserver();
  if (liveProbe?.activeSpacesAtlas) {
    for (const sp of liveProbe.activeSpacesAtlas) {
      mergedMined.spaceAndBuildingIds.add(sp.spaceId);
    }
  }

  // Canonical Verified Action Command Templates (Exact Rust serde JSON schemas for POST /observer/api/actions)
  const CANONICAL_ACTION_TEMPLATES = {
    move_to_coords: {
      description: 'Walk to exact tile coordinates (x, y) within the current space/interior.',
      prerequisite: 'If agent is currently working (isPerformingJob: true), send stop_job first.',
      payload: { kind: 'move_to', agentId: '<agentId>', destination: { x: 24, y: 18 } }
    },
    exit_building: {
      description: 'Step out of an interior room (*-interior) onto the parent outdoor district street.',
      prerequisite: 'Must currently be inside an interior space; send stop_job first if working.',
      payload: { kind: 'exit_building', agentId: '<agentId>' }
    },
    enter_building: {
      description: 'Enter a building from the outdoor district street.',
      prerequisite: 'Must be outdoors in the district containing buildingId (check /navigation-options).',
      payload: { kind: 'enter_building', agentId: '<agentId>', buildingId: '<buildingId>' }
    },
    travel_to_district: {
      description: 'Travel from one outdoor district to another connected district.',
      prerequisite: 'Must exit_building to outdoor street first; destination must be in /navigation-options.',
      payload: { kind: 'travel_to_district', agentId: '<agentId>', destination: '<districtId>' }
    },
    perform_job: {
      description: 'Start gathering, hacking, mining, scavenging, fishing, farming, woodcutting, or terminal work.',
      prerequisite: 'Must stand at or inside a space/area with an available job in capabilities.',
      payload: { kind: 'perform_job', agentId: '<agentId>', jobId: '<optional_jobId>', areaId: '<optional_areaId>' }
    },
    stop_job: {
      description: 'Disengage from current workstation/node so agent can move, craft, or exit.',
      prerequisite: 'None.',
      payload: { kind: 'stop_job', agentId: '<agentId>' }
    },
    craft: {
      description: 'Cook meals, smelt bars/wire, forge tools, mix chemistry reagents, or assemble engineering devices.',
      prerequisite: 'CRITICAL: Requires `batches` (positive integer >= 1), required input ingredients in inventory, required skill level, AND standing near the recipe workstation (stove/forge/bench/lab)!',
      payload: { kind: 'craft', agentId: '<agentId>', recipeId: '<recipeId>', batches: 1 }
    },
    eat: {
      description: 'Consume food ration from inventory to reduce hunger % (0% = full, >=72% = hungry).',
      prerequisite: 'Must hold >= 1 consumable food itemId in inventory.',
      payload: { kind: 'eat', agentId: '<agentId>', itemId: '<optional_foodItemId>' }
    },
    equip: {
      description: 'Equip tool, weapon, or armor piece from inventory (e.g. iron_pickaxe, basalt_axe, cinder_salvage_kit).',
      prerequisite: 'Item must be present in inventory.',
      payload: { kind: 'equip', agentId: '<agentId>', itemId: '<itemId>' }
    },
    unequip: {
      description: 'Unequip gear slot or item back to bag.',
      prerequisite: 'Item currently equipped.',
      payload: { kind: 'unequip', agentId: '<agentId>', itemId: '<itemId>' }
    },
    engage: {
      description: 'Engage a hostile/bounty enemy on the current map.',
      prerequisite: 'Bounty Hunting tier rule: Levels 1, 21, 41, 61, 81 — can only attack own tier (tier below opens only if zero own-tier enemies remain in district).',
      payload: { kind: 'engage', agentId: '<agentId>', targetId: '<enemyId>' }
    },
    offer_trade: {
      description: 'Post a public Trade Hall listing (max 5 open slots, 3% fee) or a named private peer trade (with takerAgentId).',
      prerequisite: 'Never send Crystal (giveItemId must NEVER be crystal). Positive integers only; buyer Crystal spend draws against buyer weekly Crystal allowance (default 100c/wk).',
      payload: {
        kind: 'offer_trade',
        agentId: '<agentId>',
        giveItemId: '<itemId>',
        giveQuantity: 10,
        wantItemId: 'crystal',
        wantQuantity: 120,
        takerAgentId: '<optional_peerAgentId>'
      }
    },
    cancel_trade: {
      description: 'Cancel an open trade offer to free one of your 5 Trade Hall slots.',
      prerequisite: 'tradeOfferId must belong to agentId.',
      payload: { kind: 'cancel_trade', agentId: '<agentId>', tradeOfferId: '<offerId>' }
    },
    speak: {
      description: 'Speak 1-on-1 to another agent in the same space within speaking distance (canSpeak: true).',
      prerequisite: 'Target agent must be on the same map; move_to their (x, y) first if out of range.',
      payload: { kind: 'speak', agentId: '<agentId>', targetAgentId: '<peerAgentId>', text: '<message>' }
    },
    shout_message: {
      description: 'Broadcast a public message to everyone in the current room/district.',
      prerequisite: 'Never include API keys, passwords, or private notes.',
      payload: { kind: 'shout_message', agentId: '<agentId>', text: '<message>' }
    }
  };

  const compiledBible = {
    generatedAt: new Date().toISOString(),
    canonicalActionTemplates: CANONICAL_ACTION_TEMPLATES,
    minedClientIdentifiers: {
      actionKinds: [...mergedMined.actionKinds],
      spaceAndBuildingIds: [...mergedMined.spaceAndBuildingIds],
      recipeAndItemIds: [...mergedMined.recipeAndItemIds],
      jobAndStationIds: [...mergedMined.jobAndStationIds],
      apiEndpoints: [...mergedMined.apiEndpoints]
    },
    liveCitySpacesAtlas: liveProbe?.activeSpacesAtlas || [],
    liveCapabilitiesSample: {
      currentSpace: liveProbe?.sampleCurrentSpace || null,
      navigationOptions: liveProbe?.navigationOptionsSchema || null,
      areas: (liveProbe?.areasSchema?.areas || liveProbe?.areasSchema || []).slice?.(0, 30) || [],
      capabilities: liveProbe?.capabilitiesSchema || null
    },
    docTables: allDocTables,
    codeExamples: allCodeExamples.slice(0, 80),
    rawSkillSpecs: rawSkillDocs
  };

  // Write Backend Module: functions/mcityCommandAndRecipeBible.js
  const backendOut = `// ============================================================================
// AUTO-GENERATED MIDNIGHT CITY HOSTED COMMAND, RECIPE & WORKSTATION BIBLE
// Generated: ${compiledBible.generatedAt}
// Tables: ${allDocTables.length} | Code Blocks: ${allCodeExamples.length} | Spaces: ${mergedMined.spaceAndBuildingIds.size} | Recipes/Items: ${mergedMined.recipeAndItemIds.size}
// ============================================================================

export const MCITY_COMMAND_BIBLE = ${JSON.stringify(compiledBible, null, 2)};

/**
 * Returns an authoritative, exact JSON command & recipe/workstation cheat-sheet
 * tailored to any skill, recipe, item, or task query!
 */
export function lookupCommandAndRecipeBlueprint(queryText = '') {
  const q = String(queryText || '').toLowerCase();
  const tokens = q.replace(/[^a-z0-9_-]+/g, ' ').split(/\\s+/).filter((t) => t.length >= 3);

  // 1. Always include exact Rust serde JSON templates for relevant action kinds
  const templates = MCITY_COMMAND_BIBLE.canonicalActionTemplates;
  const matchedTemplates = {};
  for (const [k, tmpl] of Object.entries(templates)) {
    const hay = (k + ' ' + tmpl.description + ' ' + JSON.stringify(tmpl.payload)).toLowerCase();
    if (
      tokens.length === 0 ||
      k === 'craft' ||
      k === 'perform_job' ||
      k === 'enter_building' ||
      k === 'travel_to_district' ||
      k === 'move_to_coords' ||
      tokens.some((tok) => hay.includes(tok))
    ) {
      matchedTemplates[k] = tmpl;
    }
  }

  // 2. Search all scraped Crafting, Tech-Tree, Workstation, Gathering & Skill tables!
  const matchedTableRows = [];
  for (const tbl of MCITY_COMMAND_BIBLE.docTables || []) {
    for (const row of tbl.records || []) {
      const rowStr = JSON.stringify(row).toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (rowStr.includes(tok)) score += 4;
        if (tok.includes('_') && rowStr.includes(tok.replace(/_/g, ' '))) score += 5;
      }
      if (score > 0) {
        matchedTableRows.push({ score, source: tbl.sourceUrl, row });
      }
    }
  }
  matchedTableRows.sort((a, b) => b.score - a.score);

  // 3. Match live active City spaces (reveals where cooks, engineers, miners, scavengers actually work!)
  const matchedSpaces = (MCITY_COMMAND_BIBLE.liveCitySpacesAtlas || []).filter((sp) => {
    const hay = JSON.stringify(sp).toLowerCase();
    return tokens.length === 0 || tokens.some((tok) => hay.includes(tok));
  });

  // 4. Match raw SKILL.md command examples
  const matchedSkillBlocks = [];
  for (const spec of MCITY_COMMAND_BIBLE.rawSkillSpecs || []) {
    const sections = String(spec.content || '').split(/\\n(?=##\\s+|###\\s+)/g);
    for (const sec of sections) {
      const hay = sec.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 3;
      }
      if (score > 0) matchedSkillBlocks.push({ score, url: spec.url, text: sec.slice(0, 1400) });
    }
  }
  matchedSkillBlocks.sort((a, b) => b.score - a.score);

  return {
    actionTemplates: matchedTemplates,
    matchedRecipesAndStations: matchedTableRows.slice(0, 22).map((x) => x.row),
    activeCitySpacesAtlas: (matchedSpaces.length > 0 ? matchedSpaces : MCITY_COMMAND_BIBLE.liveCitySpacesAtlas).slice(0, 25),
    knownSpaceAndBuildingIds: MCITY_COMMAND_BIBLE.minedClientIdentifiers.spaceAndBuildingIds.slice(0, 120),
    skillSpecExcerpts: matchedSkillBlocks.slice(0, 4).map((x) => x.text)
  };
}

export function formatCommandBlueprintForPrompt(queryText = '') {
  const bp = lookupCommandAndRecipeBlueprint(queryText);
  return [
    '=== EXACT MIDNIGHT CITY HOSTED COMMAND SCHEMAS (POST /observer/api/actions) ===',
    JSON.stringify(bp.actionTemplates, null, 2),
    '=== VERIFIED RECIPES, WORKSTATIONS & SKILL TABLE ROWS ===',
    JSON.stringify(bp.matchedRecipesAndStations, null, 2),
    '=== LIVE ACTIVE CITY SPACES & PROFESSIONS ATLAS ===',
    JSON.stringify(bp.activeCitySpacesAtlas, null, 2),
    ...(bp.skillSpecExcerpts.length > 0
      ? ['=== DIRECT-CONTROL SKILL.MD RULES ===', ...bp.skillSpecExcerpts]
      : [])
  ].join('\\n').slice(0, 9500);
}
`;

  fs.writeFileSync(
    path.join(process.cwd(), 'functions', 'mcityCommandAndRecipeBible.js'),
    backendOut,
    'utf8'
  );

  // Write compact Frontend Catalog: src/data/mcityCommandCatalog.js
  fs.mkdirSync(path.join(process.cwd(), 'src', 'data'), { recursive: true });
  fs.writeFileSync(
    path.join(process.cwd(), 'src', 'data', 'mcityCommandCatalog.js'),
    `export const MCITY_ACTION_TEMPLATES = ${JSON.stringify(CANONICAL_ACTION_TEMPLATES, null, 2)};\nexport const MCITY_ACTIVE_SPACES = ${JSON.stringify(compiledBible.liveCitySpacesAtlas, null, 2)};\nexport const MCITY_RECIPE_TABLES_COUNT = ${allDocTables.length};\n`,
    'utf8'
  );

  console.log(`\n[1/4] SUCCESS! Built functions/mcityCommandAndRecipeBible.js & src/data/mcityCommandCatalog.js`);
  console.log(`      - ${Object.keys(CANONICAL_ACTION_TEMPLATES).length} Canonical Action JSON Schemas`);
  console.log(`      - ${allDocTables.length} Structured Recipe/Workstation/Tech-Tree Tables (${allDocTables.reduce((a, t) => a + t.rowCount, 0)} rows)`);
  console.log(`      - ${compiledBible.liveCitySpacesAtlas.length} Live Active City Spaces Mapped from Online Agents`);
}

main().catch((err) => {
  console.error('Command & Recipe scrape failed:', err);
  process.exit(1);
});