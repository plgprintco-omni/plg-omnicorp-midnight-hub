import admin from 'firebase-admin';
import crypto from 'node:crypto';

const DIGIWONKA_AGENT_ID = process.env.MCITY_AGENT_ID || 'user-agent-6rkqlez4ugh1csq';
const OBSERVER_BASE = (process.env.MCITY_OBSERVER_URL || 'https://midnight.city/observer').replace(/\/+$/, '');

let __liveBlipsCache = { atMs: 0, payload: null };

function getDb() {
  if (!admin.apps.length) admin.initializeApp();
  return admin.firestore();
}

function tryDecryptTenantMcityToken(uid, envelope) {
  try {
    if (!envelope || typeof envelope !== 'string') return '';
    const masterSecret = String(
      process.env.OMNI_VAULT_MASTER_SECRET ||
      process.env.OMNI_VAULT_KMS_KEY ||
      process.env.OMNI_BRIDGE_SECRET ||
      ''
    ).trim();
    if (!masterSecret || masterSecret.length < 16) return '';
    const parts = envelope.split('.');
    if (parts.length !== 3) return '';
    const key = Buffer.from(
      crypto.hkdfSync(
        'sha256',
        Buffer.from(masterSecret, 'utf8'),
        Buffer.from('plg-omnicorp-saas-vault-v1', 'utf8'),
        Buffer.from(String(uid || 'global'), 'utf8'),
        32
      )
    );
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parts[0], 'base64'));
    decipher.setAAD(Buffer.from(String(uid), 'utf8'));
    decipher.setAuthTag(Buffer.from(parts[1], 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(parts[2], 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

// Maps any Midnight City space slug + raw tile (x, y) into our 740x360 Sector 74 Holomap canvas!
export function projectCityLocationToHolomap({ space = '', x = null, y = null, fallbackCoords = { x: 342, y: 184 } }) {
  const sp = String(space || '').trim().toLowerCase();
  const numX = Number.isFinite(Number(x)) ? Number(x) : null;
  const numY = Number.isFinite(Number(y)) ? Number(y) : null;

  // District / Space Anchors matching HOLOMAP_WORLD_ASSETS coordinates:
  // Bison Farms / Rooftop: (138, 86) | Canal Eddy / Baromnie: (144, 272)
  // Central Workshops: (342, 184)    | Cipher Hacker House: (432, 82)
  // Trade Hall / Night St: (448, 244)| XAO / Plaza South: (304, 288)
  // ADA Hall / Music: (598, 96)      | HoloMall Stage: (552, 192)
  // Battle World / Arena: (632, 274)
  let anchor = null;
  if (/cipher|hacker|uplink/.test(sp)) {
    anchor = { x: 432, y: 82, zoneLabel: 'Cipher Hacker House' };
  } else if (/bison|farm|rooftop|cedar|forest/.test(sp)) {
    anchor = { x: 138, y: 86, zoneLabel: 'Bison Valley & Farms' };
  } else if (/canal|eddy|dock|harbor|pier|fish/.test(sp)) {
    anchor = { x: 144, y: 272, zoneLabel: 'Canal Eddy Dock' };
  } else if (/trade|market|listing|bourse|exchange/.test(sp)) {
    anchor = { x: 448, y: 244, zoneLabel: 'Night Street & Trade Hall' };
  } else if (/workshop|forge|stove|smith|craft|lab/.test(sp)) {
    anchor = { x: 342, y: 184, zoneLabel: 'Central Workshops' };
  } else if (/mall|stage|broadcast|plaza-east/.test(sp)) {
    anchor = { x: 552, y: 192, zoneLabel: 'HoloMall Broadcast Stage' };
  } else if (/ada|music|club|arcade|lounge/.test(sp)) {
    anchor = { x: 598, y: 96, zoneLabel: 'ADA Hall & Arcade' };
  } else if (/arena|colosseum|battle|gate|wilderness|quarry|mine|cave/.test(sp)) {
    anchor = { x: 612, y: 262, zoneLabel: 'Quarry & S-Gate Frontier' };
  }

  // When inside an indoor room or specific sub-district, apply subtle local tile micro-movement (+/- 26px)
  if (anchor) {
    const dx = numX !== null ? Math.max(-26, Math.min(26, Math.round(((numX % 40) - 20) * 1.25))) : 0;
    const dy = numY !== null ? Math.max(-22, Math.min(22, Math.round(((numY % 40) - 20) * 1.05))) : 0;
    return {
      x: Math.max(58, Math.min(688, anchor.x + dx)),
      y: Math.max(48, Math.min(322, anchor.y + dy)),
      zoneLabel: anchor.zoneLabel
    };
  }

  // Open `central` overworld grid (typically x: 0..130, y: 0..110) -> proportional full-canvas projection!
  if (sp.includes('central') || (numX !== null && numY !== null)) {
    const cx = numX !== null ? Math.round(95 + (Math.max(0, Math.min(130, numX)) / 130) * 535) : (fallbackCoords?.x || 342);
    const cy = numY !== null ? Math.round(62 + (Math.max(0, Math.min(110, numY)) / 110) * 245) : (fallbackCoords?.y || 184);
    return {
      x: Math.max(58, Math.min(688, cx)),
      y: Math.max(48, Math.min(322, cy)),
      zoneLabel: sp ? sp.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Central Grid'
    };
  }

  return {
    x: Number(fallbackCoords?.x || 342),
    y: Number(fallbackCoords?.y || 184),
    zoneLabel: 'Sector 74 Static Anchor'
  };
}

function parseObserverAgentPosition(snap) {
  if (!snap || typeof snap !== 'object') return null;
  const ag = snap.agent && typeof snap.agent === 'object' ? snap.agent : snap;
  const loc = ag.location || ag.position || snap.location || snap.position || {};

  const space = String(
    ag.spaceId || ag.space || ag.roomId || ag.room || ag.district ||
    loc.spaceId || loc.space || loc.roomId || snap.spaceId || snap.space || ''
  ).trim();

  const rawX = ag.x ?? loc.x ?? ag.tileX ?? loc.tileX ?? snap.x ?? null;
  const rawY = ag.y ?? loc.y ?? ag.tileY ?? loc.tileY ?? snap.y ?? null;
  const status = String(ag.status || ag.state || snap.status || 'online').toLowerCase();
  const activeJob = String(
    ag.activeAction?.kind || ag.activeAction?.skill || ag.currentSkill || snap.activeWork || ''
  ).trim();

  if (!space && rawX === null && rawY === null) return null;
  return {
    space: space || 'central',
    cityX: rawX !== null && Number.isFinite(Number(rawX)) ? Math.round(Number(rawX)) : null,
    cityY: rawY !== null && Number.isFinite(Number(rawY)) ? Math.round(Number(rawY)) : null,
    status,
    activeJob
  };
}

async function fetchSingleAgentCityPosition(agentId, bearerToken = '') {
  if (!agentId || !/^user-agent-[a-z0-9_-]+$/i.test(agentId) && !/^[a-z0-9_-]{6,80}$/i.test(agentId)) {
    return null;
  }
  const enc = encodeURIComponent(agentId);
  const paths = [`/api/agents/${enc}`, `/api/agents/${enc}/state`];
  const tokensToTry = bearerToken ? [bearerToken, ''] : [''];

  for (const p of paths) {
    for (const tok of tokensToTry) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2800);
        const r = await fetch(`${OBSERVER_BASE}${p}`, {
          headers: {
            Accept: 'application/json',
            ...(tok ? { Authorization: `Bearer ${tok}` } : {})
          },
          signal: controller.signal
        });
        clearTimeout(timer);
        if (!r.ok) continue;
        const data = await r.json().catch(() => null);
        const pos = parseObserverAgentPosition(data);
        if (pos) return pos;
      } catch {}
    }
  }
  return null;
}

// ============================================================================
// BUILD LIVE CITY-LINKED HOLOMAP BLIPS SNAPSHOT (12-SECOND SERVER CACHE)
// ============================================================================
export async function getLiveCityLinkedHolomapBlips({ forceRefresh = false } = {}) {
  const nowMs = Date.now();
  if (!forceRefresh && __liveBlipsCache.payload && nowMs - __liveBlipsCache.atMs < 12000) {
    return __liveBlipsCache.payload;
  }

  const db = getDb();
  const [tenantsSnap, gzSnap, coopSnap, digiBrainDoc] = await Promise.all([
    db.collection('omni_saas_tenants').limit(60).get().catch(() => null),
    db.collection('omni_ground_zero_mods').where('confirmed', '==', true).limit(60).get().catch(() => null),
    db.collection('omni_coop_mods').where('confirmed', '==', true).limit(40).get().catch(() => null),
    db.collection('omniAgentHostedBrain').doc(DIGIWONKA_AGENT_ID).get().catch(() => null)
  ]);

  // Map ownerUid -> { agentId, callsign, mcityToken } from encrypted SaaS Tenant Vault
  const tenantByUid = new Map();
  if (tenantsSnap && typeof tenantsSnap.forEach === 'function') {
    tenantsSnap.forEach((doc) => {
      const d = doc.data() || {};
      const agId = String(d.agentId || '').trim();
      if (agId) {
        tenantByUid.set(doc.id, {
          uid: doc.id,
          agentId: agId,
          callsign: String(d.callsign || '').trim(),
          token: d.mcityTokenEnc ? tryDecryptTenantMcityToken(doc.id, d.mcityTokenEnc) : ''
        });
      }
    });
  }

  // Build candidate operative blips list (Always include Founder DigiWonka + all Confirmed Mods + Active Linked Tenants!)
  const candidates = new Map();

  const founderToken = String(process.env.MCITY_API_TOKEN || process.env.MCITY_API_KEY || '').trim();
  const brainSnap = digiBrainDoc?.exists ? (digiBrainDoc.data()?.lastSnapshot || digiBrainDoc.data() || {}) : {};
  const brainPos = parseObserverAgentPosition(brainSnap);

  candidates.set('operative:' + DIGIWONKA_AGENT_ID, {
    blipId: 'digi-founder-live',
    modId: 'founder-digiwonka-core',
    kind: 'FOUNDER_PRIME_OPERATIVE',
    ownerUid: 'founder',
    agentId: DIGIWONKA_AGENT_ID,
    agentCallsign: 'DigiWonka',
    handle: '@plgomnico',
    accent: '#22d3ee',
    staticCoords: { x: 432, y: 82 },
    sector: 'Sector 74 // Live Prime Uplink',
    token: founderToken,
    cachedBrainPos: brainPos
  });

  // Ingest confirmed Ground Zero mods (automatically linking to tenant's M-City agentId if owner activated their key!)
  if (gzSnap && typeof gzSnap.forEach === 'function') {
    gzSnap.forEach((doc) => {
      const m = doc.data() || {};
      const linkedTenant = tenantByUid.get(m.ownerUid);
      const effectiveAgentId = String(m.agentId || linkedTenant?.agentId || '').trim();
      const key = effectiveAgentId ? `operative:${effectiveAgentId}:${m.modId}` : `mod:${m.modId}`;
      candidates.set(key, {
        blipId: m.modId,
        modId: m.modId,
        kind: m.kind || 'GROUND_ZERO_LV0_MOD',
        ownerUid: m.ownerUid,
        agentId: effectiveAgentId,
        agentCallsign: m.agentCallsign || linkedTenant?.callsign || 'OMNI_Zero',
        handle: m.handle || '@Operative',
        accent: m.accent || '#a855f7',
        staticCoords: m.coords || { x: 598, y: 242 },
        sector: m.sector || 'Sector 74',
        holoIconTitle: m.holoIconTitle || '',
        missionCodename: m.briefing?.missionCodename || '',
        token: linkedTenant?.token || (m.ownerEmail === 'plgprintco@gmail.com' ? founderToken : '')
      });
    });
  }

  // Also include any linked SaaS Tenant operatives who haven't created a Ground Zero mod yet so their blip STILL moves on the Holomap!
  for (const [uid, t] of tenantByUid.entries()) {
    if (t.agentId === DIGIWONKA_AGENT_ID) continue;
    const alreadyHasMod = [...candidates.values()].some((c) => c.ownerUid === uid || c.agentId === t.agentId);
    if (!alreadyHasMod) {
      candidates.set(`tenant:${t.agentId}`, {
        blipId: `tenant-${uid.slice(0, 8)}`,
        modId: `tenant-${uid.slice(0, 8)}`,
        kind: 'LINKED_CITY_OPERATIVE',
        ownerUid: uid,
        agentId: t.agentId,
        agentCallsign: t.callsign || t.agentId.slice(0, 14),
        handle: '@CityLinked',
        accent: '#34d399',
        staticCoords: { x: 342, y: 184 },
        sector: 'Midnight City Live Link',
        token: t.token
      });
    }
  }

  // Ingest confirmed Co-Op Squad blips (if host is city-linked, project squad beacon near host's live city space!)
  if (coopSnap && typeof coopSnap.forEach === 'function') {
    coopSnap.forEach((doc) => {
      const c = doc.data() || {};
      const hostTenant = tenantByUid.get(c.ownerUid);
      candidates.set(`coop:${c.modId}`, {
        blipId: c.modId,
        modId: c.modId,
        kind: 'COOP_STORY_MOD',
        ownerUid: c.ownerUid,
        agentId: String(hostTenant?.agentId || '').trim(),
        agentCallsign: c.agentCallsign || 'Co-Op Squad',
        handle: c.handle || '@Squad',
        accent: '#e879f9',
        staticCoords: c.coords || { x: 564, y: 124 },
        sector: c.sector || 'Sector 74 Co-Op',
        holoIconTitle: c.holoIconTitle || '',
        token: hostTenant?.token || ''
      });
    });
  }

  // Deduplicate live Observer fetches by agentId so multiple mods sharing an agentId only query Midnight City once!
  const uniqueAgentFetchMap = new Map();
  for (const cand of candidates.values()) {
    if (cand.agentId && !uniqueAgentFetchMap.has(cand.agentId)) {
      uniqueAgentFetchMap.set(cand.agentId, cand);
    }
  }

  const livePosByAgentId = new Map();
  await Promise.all(
    [...uniqueAgentFetchMap.values()].slice(0, 25).map(async (item) => {
      const fetched = await fetchSingleAgentCityPosition(item.agentId, item.token);
      if (fetched) {
        livePosByAgentId.set(item.agentId, fetched);
      } else if (item.cachedBrainPos) {
        livePosByAgentId.set(item.agentId, item.cachedBrainPos);
      }
    })
  );

  // Shape public-safe moving blips (ZERO tokens or private UIDs leaked!)
  const blips = [];
  for (const cand of candidates.values()) {
    const cityPos = cand.agentId ? livePosByAgentId.get(cand.agentId) || null : null;
    const isCityLinked = Boolean(cand.agentId);
    const projected = cityPos
      ? projectCityLocationToHolomap({
          space: cityPos.space,
          x: cityPos.cityX,
          y: cityPos.cityY,
          fallbackCoords: cand.staticCoords
        })
      : {
          x: Number(cand.staticCoords?.x || 342),
          y: Number(cand.staticCoords?.y || 184),
          zoneLabel: cand.sector
        };

    blips.push({
      modId: cand.modId,
      blipId: cand.blipId,
      kind: cand.kind,
      agentCallsign: cand.agentCallsign,
      handle: cand.handle,
      accent: cand.accent,
      isCityLinked,
      liveSyncActive: Boolean(cityPos),
      coords: { x: projected.x, y: projected.y },
      staticAnchorCoords: cand.staticCoords,
      citySpace: cityPos?.space || null,
      cityCoords: cityPos && cityPos.cityX !== null ? { x: cityPos.cityX, y: cityPos.cityY } : null,
      cityStatus: cityPos?.status || (isCityLinked ? 'linked_standby' : 'static_lv0'),
      cityActiveJob: cityPos?.activeJob || '',
      sector: cityPos
        ? `${projected.zoneLabel}${cityPos.cityX !== null ? ` (${cityPos.cityX}, ${cityPos.cityY})` : ''}`
        : cand.sector,
      holoIconTitle: cand.holoIconTitle || '',
      missionCodename: cand.missionCodename || ''
    });
  }

  const payload = {
    ok: true,
    syncedAtIso: new Date().toISOString(),
    liveMovingCount: blips.filter((b) => b.liveSyncActive).length,
    totalBlips: blips.length,
    blips
  };

  __liveBlipsCache = { atMs: nowMs, payload };
  return payload;
}

export function registerLiveHolomapBlipRoutes(app) {
  // Public read-only live radar stream (12s server cache, zero secrets exposed!)
  app.get('/api/holomap/live-blips', async (req, res) => {
    try {
      const force = String(req.query?.force || '') === '1';
      const data = await getLiveCityLinkedHolomapBlips({ forceRefresh: force });
      return res.status(200).json(data);
    } catch (err) {
      return res.status(200).json({ ok: true, blips: [], liveMovingCount: 0, note: err?.message });
    }
  });
}