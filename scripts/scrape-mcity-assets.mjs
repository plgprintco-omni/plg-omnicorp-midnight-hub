import fs from 'node:fs';
import path from 'node:path';

const ORIGINS = ['https://www.midnight.city', 'https://midnight.city'];
const DOC_PAGES = [
  '/',
  '/docs/',
  '/docs/items-and-equipment/',
  '/docs/item-tech-tree/',
  '/docs/crafting-and-workstations/',
  '/docs/gathering-and-resources/',
  '/docs/skills-and-professions/',
  '/docs/combat-and-enemies/',
  '/docs/world-navigation-and-live-events/',
  '/docs/economy-and-needs/',
  '/docs/agent-to-agent-trades/',
  '/docs/quests-and-construction/'
];

const OUT_DIR = path.join(process.cwd(), 'public', 'assets', 'mcity');
const MANIFEST_OUT = path.join(process.cwd(), 'src', 'data', 'mcityAssetManifest.js');

async function fetchText(url) {
  try {
    const r = await fetch(url, {
      headers: {
        'User-Agent': 'OMNIcorp-AssetIndexer/2.3',
        Accept: 'text/html,application/javascript,text/css,*/*'
      },
      signal: AbortSignal.timeout(14000)
    });
    if (!r.ok) return null;
    return await r.text();
  } catch {
    return null;
  }
}

async function downloadBinary(url, destFile) {
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': 'OMNIcorp-AssetIndexer/2.3' },
      signal: AbortSignal.timeout(12000)
    });
    if (!r.ok) return false;
    const ct = String(r.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) return false;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 40) return false;
    fs.writeFileSync(destFile, buf);
    return true;
  } catch {
    return false;
  }
}

function normalizeAssetKey(filenameOrUrl) {
  const base = path
    .basename(String(filenameOrUrl || '').split('?')[0])
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/-[A-Za-z0-9_]{7,12}$/, '') // strip Vite content hash suffix like copper_bolt-Dq82a1Z.png
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base;
}

async function main() {
  console.log('[1/5] Scraping item, object, workstation & skill assets from Midnight City & Docs...');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(MANIFEST_OUT), { recursive: true });

  const discoveredAssetUrls = new Map(); // normalizedKey -> { remoteUrl, altText, source }
  const bundleUrls = new Set();

  for (const route of DOC_PAGES) {
    const baseOrigin = ORIGINS[0];
    const fullUrl = `${baseOrigin}${route}`;
    const html = await fetchText(fullUrl);
    if (!html) continue;

    // 1. Extract <img src="..." alt="..."> tags
    const imgTagRe = /<img\b[^>]*>/gi;
    let imgTag;
    while ((imgTag = imgTagRe.exec(html)) !== null) {
      const tag = imgTag[0];
      const srcM = tag.match(/\bsrc=["']([^"']+)["']/i);
      const altM = tag.match(/\balt=["']([^"']*)["']/i);
      if (!srcM) continue;
      const rawSrc = srcM[1].trim();
      if (rawSrc.startsWith('data:')) continue;
      try {
        const abs = new URL(rawSrc, fullUrl).href;
        if (/\.(png|webp|gif|svg|jpg|jpeg)(\?.*)?$/i.test(abs)) {
          const keyByFile = normalizeAssetKey(abs);
          const keyByAlt = altM && altM[1] ? normalizeAssetKey(altM[1]) : '';
          if (keyByFile) discoveredAssetUrls.set(keyByFile, { remoteUrl: abs, alt: altM?.[1] || '', source: route });
          if (keyByAlt && keyByAlt.length >= 3 && !discoveredAssetUrls.has(keyByAlt)) {
            discoveredAssetUrls.set(keyByAlt, { remoteUrl: abs, alt: altM?.[1] || '', source: route });
          }
        }
      } catch {}
    }

    // 2. Extract CSS/inline url(...) and asset strings
    const assetPathRe = /["'(](\/(?:assets|images|sprites|items|icons|tiles|objects|media)\/[A-Za-z0-9_./-]+\.(?:png|webp|gif|svg))["')]/gi;
    let ap;
    while ((ap = assetPathRe.exec(html)) !== null) {
      try {
        const abs = new URL(ap[1], fullUrl).href;
        const k = normalizeAssetKey(abs);
        if (k && !discoveredAssetUrls.has(k)) {
          discoveredAssetUrls.set(k, { remoteUrl: abs, alt: k, source: route });
        }
      } catch {}
    }

    // 3. Collect JS/CSS bundle URLs on main app & docs to scan embedded sprite manifests!
    const scriptCssRe = /\b(?:src|href)=["']([^"']+\.(?:js|mjs|css))(?:\?[^"']*)?["']/gi;
    let sc;
    while ((sc = scriptCssRe.exec(html)) !== null) {
      try {
        const abs = new URL(sc[1], fullUrl).href;
        if (abs.includes('midnight.city') && bundleUrls.size < 25) {
          bundleUrls.add(abs);
        }
      } catch {}
    }
  }

  // Scan discovered Midnight City JS/CSS bundles for item/object/skill sprite paths!
  for (const bUrl of bundleUrls) {
    const code = await fetchText(bUrl);
    if (!code) continue;
    const spriteRe = /["'`](\/?(?:assets|sprites|items|icons|images|objects|workstations|skills|tilesets?)\/[A-Za-z0-9_./-]+\.(?:png|webp|gif|svg))["'`]/gi;
    let m;
    while ((m = spriteRe.exec(code)) !== null) {
      try {
        const rel = m[1].startsWith('/') ? m[1] : `/${m[1]}`;
        const abs = new URL(rel, ORIGINS[0]).href;
        const k = normalizeAssetKey(abs);
        if (k && !discoveredAssetUrls.has(k)) {
          discoveredAssetUrls.set(k, { remoteUrl: abs, alt: k, source: 'app-bundle' });
        }
      } catch {}
    }
  }

  console.log(`  Discovered ${discoveredAssetUrls.size} unique Midnight City asset URLs across app & docs.`);

  // Download up to 180 sprites locally into public/assets/mcity/ for fast offline/PWA rendering
  const assetMap = {};
  let downloadedCount = 0;
  const entries = [...discoveredAssetUrls.entries()].slice(0, 180);

  await Promise.all(
    entries.map(async ([key, meta]) => {
      const extMatch = meta.remoteUrl.split('?')[0].match(/\.(png|webp|gif|svg|jpg|jpeg)$/i);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'png';
      const safeFile = `${key.slice(0, 64)}.${ext}`;
      const localDiskPath = path.join(OUT_DIR, safeFile);
      const publicWebPath = `/assets/mcity/${safeFile}`;

      if (fs.existsSync(localDiskPath) && fs.statSync(localDiskPath).size > 40) {
        assetMap[key] = publicWebPath;
        downloadedCount++;
        return;
      }
      const ok = await downloadBinary(meta.remoteUrl, localDiskPath);
      if (ok) {
        assetMap[key] = publicWebPath;
        downloadedCount++;
      } else {
        assetMap[key] = meta.remoteUrl;
      }
    })
  );

  // Build deterministic 16-bit Pixel SVG Icon Generator for any item/object/skill key without a separate PNG
  const manifestSource = `// ============================================================================
// AUTO-GENERATED MIDNIGHT CITY ITEM, OBJECT & SKILL ASSET MANIFEST
// Scraped At: ${new Date().toISOString()} | Indexed Assets: ${Object.keys(assetMap).length} (${downloadedCount} cached locally)
// ============================================================================

export const MCITY_SCRAPED_ASSETS = ${JSON.stringify(assetMap, null, 2)};

export const SKILL_TRAINING_METADATA = {
  hacking: {
    icon: '💻',
    color: '#22d3ee',
    hub: 'cipher-hacker-house-interior',
    hubLabel: 'Cipher Hacker House Interior',
    actionHint: 'Enter Cipher Hacker House Interior and perform_job on hacking / trade_crypto terminals'
  },
  engineering: {
    icon: '⚙️',
    color: '#38bdf8',
    hub: 'engineering-workshop',
    hubLabel: 'Engineering Workshop',
    actionHint: 'Work at Engineering Workshop benches; craft Copper Bolts, Transit Actuators, and Lv.21 Power Cell devices'
  },
  smithing: {
    icon: '🔨',
    color: '#fb923c',
    hub: 'forge-interior',
    hubLabel: 'City Forge / Smelter',
    actionHint: 'Smelt ore into Metal Bars and forge Copper Wire (distinct from Copper Wiring) & tools at the Forge'
  },
  mining: {
    icon: '⛏️',
    color: '#a3e635',
    hub: 'quarry-district',
    hubLabel: 'Mining Nodes & Quarry',
    actionHint: 'Equip Pickaxe and perform_job at ore veins to feed Smithing & Engineering'
  },
  scavenging: {
    icon: '🧲',
    color: '#facc15',
    hub: 'industrial-salvage',
    hubLabel: 'Salvage Yards',
    actionHint: 'Equip Salvage Kit and scavenge scrap nodes (unlocks Battery Casings at Lv.21 for Power Cells)'
  },
  bounty_hunting: {
    icon: '🎯',
    color: '#f43f5e',
    hub: 'combat-district',
    hubLabel: 'District Bounty Grounds',
    actionHint: 'Engage enemies matching exact Bounty tier (Lv.1, 21, 41, 61, 81 — lower tier opens only if own tier is empty)'
  },
  combat: {
    icon: '⚔️',
    color: '#ef4444',
    hub: 'combat-district',
    hubLabel: 'Combat Zones',
    actionHint: 'Equip weapon & Cinder armor, maintain >=25% food buffer, and engage tier-matched hostiles'
  },
  defence: {
    icon: '🛡️',
    color: '#60a5fa',
    hub: 'combat-district',
    hubLabel: 'Combat Zones (Defensive)',
    actionHint: 'Equip Cinder Helm/Boots/Gauntlets and train defensive combat engagements'
  },
  cooking: {
    icon: '🍜',
    color: '#fbbf24',
    hub: 'kitchen-interior',
    hubLabel: 'Kitchen Workstation',
    actionHint: 'Cook Canal Carp, River Eel Stock & Rooftop Tomato Soup to sustain >=20 zero-idle ration reserve'
  },
  farming: {
    icon: '🌱',
    color: '#4ade80',
    hub: 'rooftop-farms',
    hubLabel: 'Rooftop Farms',
    actionHint: 'Harvest rooftop crops & herbs for Cooking and Chemistry reagents'
  },
  fishing: {
    icon: '🎣',
    color: '#34d399',
    hub: 'canal-docks',
    hubLabel: 'Canal Fishing Docks',
    actionHint: 'Harvest raw fish & Canal Carp at docks to supply Cooking rations'
  },
  woodcutting: {
    icon: '🪓',
    color: '#a78bfa',
    hub: 'timber-groves',
    hubLabel: 'Timber Nodes',
    actionHint: 'Equip Basalt Axe and harvest timber for Planks & Construction quests'
  },
  chemistry: {
    icon: '🧪',
    color: '#c084fc',
    hub: 'chem-lab-interior',
    hubLabel: 'Chemistry Lab',
    actionHint: 'Refine Capacitor Gel, Aegis Reagent Salves & Copperleaf compounds at Lab benches'
  },
  crafting: {
    icon: '🧵',
    color: '#e879f9',
    hub: 'crafting-hall',
    hubLabel: 'Artisan Crafting Bench',
    actionHint: 'Refine Biofiber Thread, Pearl Laminate, Badge Blanks & equipment linings'
  },
  energy: {
    icon: '⚡',
    color: '#fde047',
    hub: 'power-substation',
    hubLabel: 'Energy & Flux Nodes',
    actionHint: 'Harvest Static Charge, Flux Crystals & Power Cell precursors'
  },
  agility: {
    icon: '👟',
    color: '#2dd4bf',
    hub: 'rooftop-course',
    hubLabel: 'District Traversal & Courses',
    actionHint: 'Run rooftop agility routes and fast multi-district traversal loops'
  },
  infiltration: {
    icon: '🕶️',
    color: '#f472b6',
    hub: 'shadow-sector',
    hubLabel: 'Infiltration & Recon Sectors',
    actionHint: 'Run stealth recon jobs for Ledger Shards, Incident Reports & Contraband relics'
  },
  trading: {
    icon: '⚖️',
    color: '#fbbf24',
    hub: 'trade-hall',
    hubLabel: 'Central Trade Hall',
    actionHint: 'Cycle 5/5 Fee-Smart 97%-net surplus Trade Hall offers and wholesale contracts'
  }
};

function buildPixelBadgeDataUri(idStr, category = 'materials') {
  const clean = String(idStr || 'item').toLowerCase();
  const palette = {
    gear: ['#0f172a', '#22d3ee', '#38bdf8'],
    hacking: ['#090d16', '#10b981', '#34d399'],
    contraband: ['#16091c', '#d946ef', '#f0abfc'],
    food: ['#1c1208', '#f59e0b', '#fcd34d'],
    materials: ['#111827', '#94a3b8', '#e2e8f0'],
    skill: ['#071318', '#22d3ee', '#a7f3d0']
  }[category] || ['#111827', '#10b981', '#6ee7b7'];

  // Deterministic 5x5 symmetric 16-bit pixel sprite seeded by itemId!
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  let rects = '';
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      const bit = (hash >>> ((y * 3 + x) % 24)) & 1;
      const hi = (hash >>> ((y * 3 + x + 7) % 24)) & 1;
      if (bit) {
        const fill = hi ? palette[2] : palette[1];
        const px1 = 3 + x * 2;
        const px2 = 3 + (4 - x) * 2;
        const py = 3 + y * 2;
        rects += \`<rect x="\${px1}" y="\${py}" width="2" height="2" fill="\${fill}"/>\`;
        if (px2 !== px1) {
          rects += \`<rect x="\${px2}" y="\${py}" width="2" height="2" fill="\${fill}"/>\`;
        }
      }
    }
  }

  const svg = \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect width="16" height="16" rx="2" fill="\${palette[0]}"/><rect x="0.5" y="0.5" width="15" height="15" rx="1.5" fill="none" stroke="\${palette[1]}" stroke-opacity="0.45"/>\${rects}</svg>\`;
  return \`data:image/svg+xml;utf8,\${encodeURIComponent(svg)}\`;
}

export function resolveMcityAssetUrl(itemId, category = 'materials') {
  const key = String(itemId || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (MCITY_SCRAPED_ASSETS[key]) return MCITY_SCRAPED_ASSETS[key];

  // Fuzzy match without prefix/suffix (e.g. pristine_cipher_deck -> cipher_deck)
  const stripped = key.replace(/^(pristine|etched|antique|contraband|cinder|basalt|obsidian)_/, '');
  if (MCITY_SCRAPED_ASSETS[stripped]) return MCITY_SCRAPED_ASSETS[stripped];

  const partialKey = Object.keys(MCITY_SCRAPED_ASSETS).find(
    (k) => k.length >= 4 && (key === k || key.endsWith('_' + k) || k.endsWith('_' + key))
  );
  if (partialKey) return MCITY_SCRAPED_ASSETS[partialKey];

  return buildPixelBadgeDataUri(key, category);
}
`;

  fs.writeFileSync(MANIFEST_OUT, manifestSource, 'utf8');
  console.log(`  ✓ Wrote src/data/mcityAssetManifest.js (${Object.keys(assetMap).length} scraped assets + deterministic 16-bit pixel sprite generator)`);
}

main().catch((e) => {
  console.error('Asset scrape error:', e);
  process.exit(1);
});