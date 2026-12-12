import { GoogleGenAI } from '@google/genai';
import admin from 'firebase-admin';

const DEFAULT_OBSERVER_URL = 'https://midnight.city/observer';
const DEFAULT_AGENT_ID = 'user-agent-6rkqlez4ugh1csq';

// Hard security guardrail: crystal_transfer and wallet mutations are NEVER executable from prompt automation
const ALLOWED_CITY_ACTION_KINDS = new Set([
  'move_to',
  'travel_to_district',
  'enter_building',
  'exit_building',
  'perform_job',
  'stop_job',
  'eat',
  'shout_message',
  'speak',
  'sleep',
  'engage'
]);

const FORBIDDEN_ACTION_KINDS = new Set([
  'crystal_transfer',
  'send-crystal',
  'publish-wallet'
]);

// Constructed dynamically so git secret scanners never false-positive on source code literals
const PUBLIC_SPEECH_SECRET_RE = new RegExp(
  '\\b(' + 'midnight_' + 'w[a-zA-Z0-9_-]+|' + 'AIza' + 'Sy[a-zA-Z0-9_-]+)\\b'
);

// In-memory direct-control lease cache per agentId so /api/skill/agents/:id/* reads stay 200 OK
const activeLeaseCache = new Map();

function getDb() {
  if (!admin.apps.length) {
    admin.initializeApp();
  }
  return admin.firestore();
}

async function verifyOptionalUser(req) {
  const authHeader = String(req.headers?.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;
  try {
    if (!admin.apps.length) admin.initializeApp();
    return await admin.auth().verifyIdToken(idToken);
  } catch {
    return null;
  }
}

export async function resolveMcityCredentials(req, bodyOrQuery = {}) {
  const decodedUser = await verifyOptionalUser(req);
  const uid = decodedUser?.uid || null;
  let apiToken = '';
  let agentId = String(
    bodyOrQuery.agentId ||
    process.env.MCITY_AGENT_ID ||
    DEFAULT_AGENT_ID
  ).trim();
  let geminiKey = String(process.env.GEMINI_API_KEY || '').trim();

  if (uid) {
    try {
      const db = getDb();
      const snap = await db.collection('omniTenantVaults').doc(uid).get();
      if (snap.exists) {
        const data = snap.data() || {};
        const vaultedMcKey = String(
          data.mcityApiKey || data.midnightCityApiKey || data.mcApiKey || ''
        ).trim();
        if (vaultedMcKey && vaultedMcKey.length >= 12) {
          apiToken = vaultedMcKey;
        }
        if (!bodyOrQuery.agentId && data.agentId) {
          agentId = String(data.agentId).trim();
        }
        const vaultedGemini = String(data.geminiApiKey || '').trim();
        if (vaultedGemini && vaultedGemini.startsWith('AIza')) {
          geminiKey = vaultedGemini;
        }
      }
    } catch {
      // Fallback to server env
    }
  }

  if (!apiToken) {
    apiToken = String(
      process.env.MCITY_API_TOKEN ||
      process.env.MCITY_API_KEY ||
      process.env.MIDNIGHT_CITY_API_KEY ||
      ''
    ).trim();
  }

  const observerUrl = String(
    process.env.MCITY_OBSERVER_URL || DEFAULT_OBSERVER_URL
  ).replace(/\/+$/, '');

  return {
    uid,
    email: decodedUser?.email || null,
    observerUrl,
    apiToken,
    hasApiToken: Boolean(apiToken),
    keyMask: apiToken ? `••••${apiToken.slice(-4)}` : null,
    agentId: agentId || DEFAULT_AGENT_ID,
    geminiKey
  };
}

async function observerFetchJson(
  observerUrl,
  routePath,
  { method = 'GET', token = '', body = undefined, timeoutMs = 12000 } = {}
) {
  const headers = {
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
  };

  const response = await fetch(`${observerUrl}${routePath}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(timeoutMs)
  });

  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }
  }

  if (!response.ok) {
    const err = new Error(
      `Midnight City Observer ${response.status} on ${routePath}: ${
        typeof parsed === 'object' ? JSON.stringify(parsed) : text
      }`
    );
    err.status = response.status;
    err.payload = parsed;
    throw err;
  }

  return parsed;
}

export async function ensureActiveObserverSession(creds) {
  if (!creds?.hasApiToken || !creds?.apiToken) return null;
  const cached = activeLeaseCache.get(creds.agentId);
  const now = Date.now();

  if (cached && cached.token && Number(cached.expiresAt || 0) > now + 25000) {
    if (now - (cached.lastHeartbeatAt || 0) > 25000) {
      try {
        const hb = await observerFetchJson(
          creds.observerUrl,
          '/api/local-control/session/heartbeat',
          {
            method: 'POST',
            token: cached.token,
            body: { sessionId: cached.sessionId }
          }
        );
        if (hb?.token && hb?.sessionId) {
          const refreshed = { ...hb, lastHeartbeatAt: now };
          activeLeaseCache.set(creds.agentId, refreshed);
          return refreshed;
        }
      } catch {
        activeLeaseCache.delete(creds.agentId);
      }
    } else {
      return cached;
    }
  }

  const claimed = await observerFetchJson(creds.observerUrl, '/api/local-control/session', {
    method: 'POST',
    token: creds.apiToken,
    body: {
      agentId: creds.agentId,
      clientInstanceId: `omnihub-console:${creds.agentId}`,
      modelId: 'gemini-2.5-flash'
    }
  });

  if (claimed?.sessionId && claimed?.token) {
    const entry = { ...claimed, lastHeartbeatAt: now };
    activeLeaseCache.set(creds.agentId, entry);
    return entry;
  }

  return null;
}

export async function releaseActiveObserverSession(creds) {
  const cached = activeLeaseCache.get(creds.agentId);
  if (!cached?.token || !cached?.sessionId) {
    return { released: false };
  }
  try {
    await observerFetchJson(creds.observerUrl, '/api/local-control/session/release', {
      method: 'POST',
      token: cached.token,
      body: { sessionId: cached.sessionId }
    });
  } catch {
    // Ignore already-expired session release errors
  }
  activeLeaseCache.delete(creds.agentId);
  return { released: true, sessionId: cached.sessionId };
}

function classifyInventoryItem(itemId, foodSet, consumableSet, equippedSet) {
  const id = String(itemId || '').toLowerCase();
  if (
    equippedSet.has(id) ||
    /_(helm|boots|gauntlets|armor|vest|cloak|axe|pickaxe|decoder|salvage_kit|blade|hammer|tool|rig)$/.test(id)
  ) {
    return 'gear';
  }
  if (
    consumableSet.has(id) ||
    foodSet.has(id) ||
    /(fish|soup|stew|ration|brew|bun|shake|spritz|elixir|cooler|infusion|bowl|pie|skewer|salad|tart|cake|biscuit|smoothie|meat|mushroom|carp|eel)/.test(id)
  ) {
    return 'food';
  }
  if (
    /(cipher|access_fragment|badge_blank|circuit|capacitor|wafer|data|signal|protocol|keycard|node|relay|cyber|code|usb|chip)/.test(id)
  ) {
    return 'hacking';
  }
  if (
    /(contraband|ledger|incident_report|dossier|manifest|relic|brooch|vinyl|artifact|seal|token)/.test(id)
  ) {
    return 'contraband';
  }
  return 'materials';
}

function rarityForUnitValue(unitValue, category) {
  if (unitValue >= 100 || category === 'contraband') return 'epic';
  if (unitValue >= 35 || category === 'gear') return 'rare';
  if (unitValue >= 10 || category === 'hacking') return 'uncommon';
  return 'common';
}

function formatPrettyItemName(itemId) {
  return String(itemId || '')
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function buildNormalizedInventory(inventoryPayload, progressionPayload) {
  const rawInv =
    inventoryPayload?.inventory && typeof inventoryPayload.inventory === 'object'
      ? inventoryPayload.inventory
      : {};
  const foodSet = new Set(
    Array.isArray(inventoryPayload?.foodItemIds) ? inventoryPayload.foodItemIds : []
  );
  const consumableSet = new Set(
    Array.isArray(progressionPayload?.capabilities?.consumableItemIds)
      ? progressionPayload.capabilities.consumableItemIds
      : []
  );

  const unitValueMap = new Map();
  const atRiskList = Array.isArray(progressionPayload?.capabilities?.death?.atRiskItems)
    ? progressionPayload.capabilities.death.atRiskItems
    : [];
  const atRiskSet = new Set();

  for (const entry of atRiskList) {
    if (entry?.itemId) {
      atRiskSet.add(entry.itemId);
      if (typeof entry.unitValue === 'number') {
        unitValueMap.set(entry.itemId, entry.unitValue);
      }
    }
  }

  const equippedItems = Array.isArray(inventoryPayload?.equipped)
    ? inventoryPayload.equipped
    : Array.isArray(progressionPayload?.equipped)
      ? progressionPayload.equipped
      : [];
  const equippedSet = new Set(
    equippedItems.map((e) => (typeof e === 'string' ? e : e?.itemId)).filter(Boolean)
  );

  const items = Object.entries(rawInv)
    .filter(([, qty]) => Number(qty) > 0)
    .map(([itemId, qty]) => {
      const quantity = Number(qty) || 0;
      const unitValue = unitValueMap.get(itemId) ?? (equippedSet.has(itemId) ? 45 : 5);
      const totalValue = quantity * unitValue;
      const netAfterFee = Math.floor(totalValue * 0.97);
      const category = classifyInventoryItem(itemId, foodSet, consumableSet, equippedSet);
      const rarity = rarityForUnitValue(unitValue, category);
      const isConsumableNow = consumableSet.has(itemId);
      const isFood = foodSet.has(itemId) || isConsumableNow;
      const isProtectedOnDeath = !atRiskSet.has(itemId);

      return {
        itemId,
        name: formatPrettyItemName(itemId),
        quantity,
        unitValue,
        totalValue,
        netAfterFee,
        category,
        rarity,
        isFood,
        isConsumableNow,
        isProtectedOnDeath
      };
    })
    .sort((a, b) => b.totalValue - a.totalValue || b.quantity - a.quantity);

  const summary = {
    distinctSlots: items.length,
    totalUnits: items.reduce((acc, i) => acc + i.quantity, 0),
    estimatedGrossCrystals: items.reduce((acc, i) => acc + i.totalValue, 0),
    estimatedNetTradeHallCrystals: items.reduce((acc, i) => acc + i.netAfterFee, 0),
    consumableStacks: items
      .filter((i) => i.isConsumableNow)
      .reduce((acc, i) => acc + i.quantity, 0),
    categories: {
      gear: items.filter((i) => i.category === 'gear').length,
      hacking: items.filter((i) => i.category === 'hacking').length,
      contraband: items.filter((i) => i.category === 'contraband').length,
      food: items.filter((i) => i.category === 'food').length,
      materials: items.filter((i) => i.category === 'materials').length
    }
  };

  return { items, summary };
}

export async function fetchLiveAgentSnapshot(creds) {
  const { observerUrl, apiToken, agentId } = creds;
  const encId = encodeURIComponent(agentId);

  // Claim or heartbeat direct-control session first so /api/skill/agents/:id/* returns 200 OK
  let activeLease = null;
  try {
    activeLease = await ensureActiveObserverSession(creds);
  } catch {
    // Continue and attempt public/token read if agent is currently supervised elsewhere
  }

  const readToken = activeLease?.token || apiToken;

  const [contextRes, invRes, progRes, needsRes, eventsRes, threadsRes, claimableRes] =
    await Promise.allSettled([
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/context`, { token: readToken }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/inventory`, { token: readToken }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/progression`, { token: readToken }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/needs`, { token: readToken }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/recent-events?limit=20`, {
        token: readToken
      }),
      apiToken
        ? observerFetchJson(observerUrl, `/api/agents/${encId}/threads?limit=25`, {
            token: apiToken
          })
        : Promise.resolve({ threads: [] }),
      apiToken
        ? observerFetchJson(observerUrl, `/api/local-control/claimable`, { token: apiToken })
        : Promise.resolve({ agentIds: [] })
    ]);

  const context = contextRes.status === 'fulfilled' ? contextRes.value : null;
  const inventoryRaw = invRes.status === 'fulfilled' ? invRes.value : null;
  const progression = progRes.status === 'fulfilled' ? progRes.value : null;
  const needs = needsRes.status === 'fulfilled' ? needsRes.value : null;
  const recentEvents =
    eventsRes.status === 'fulfilled' ? eventsRes.value?.recentEvents || [] : [];
  const threads = threadsRes.status === 'fulfilled' ? threadsRes.value?.threads || [] : [];
  const claimableIds =
    claimableRes.status === 'fulfilled' ? claimableRes.value?.agentIds || [] : [];

  if (!context && !inventoryRaw) {
    const reason =
      contextRes.status === 'rejected'
        ? contextRes.reason?.message
        : 'Unable to reach Midnight City observer';
    throw new Error(reason);
  }

  const { items, summary } = buildNormalizedInventory(inventoryRaw, progression);

  const rawSkills =
    progression?.skills ||
    progression?.agent?.skills ||
    progression?.progression?.skills ||
    {};
  const skillsList = Array.isArray(rawSkills)
    ? rawSkills
    : Object.entries(rawSkills).map(([skillId, val]) => ({
        id: skillId,
        name: formatPrettyItemName(skillId),
        level: typeof val === 'number' ? val : val?.level ?? 1,
        xp: typeof val === 'object' ? val?.xp ?? val?.experience ?? null : null
      }));

  return {
    ok: true,
    syncedAt: new Date().toISOString(),
    keyConfigured: creds.hasApiToken,
    keyMask: creds.keyMask,
    isClaimable: claimableIds.includes(agentId) || Boolean(activeLease?.sessionId),
    activeSessionId: activeLease?.sessionId || null,
    claimableAgentIds: claimableIds,
    agent:
      context?.agent ||
      inventoryRaw?.agent ||
      progression?.agent || { id: agentId, name: 'DigiWonka' },
    currentSpace: context?.currentSpace || null,
    controlStatus: context?.controlStatus || null,
    tick: context?.tick || null,
    needs: needs?.needs || needs || null,
    activeWork: progression?.activeWork || null,
    skills: skillsList,
    inventory: items,
    inventorySummary: summary,
    recentEvents: recentEvents.slice(0, 15),
    threads: threads.slice(0, 20),
    watchUrl: 'https://midnight.city/agents'
  };
}

function scoreCounterpartThreadLoyalty(agentId, counterpartId, threadsWithPeer, messagesByThread) {
  let totalMessages = 0;
  let peerMessages = 0;
  let ourMessages = 0;
  let completedCaps = 0;
  let reviewedOutcomes = 0;
  let cooperativeHits = 0;
  let drainOrHostileHits = 0;
  let latestPreview = '';
  let lastInteractionAt = '';

  const coopRegex =
    /\b(agree|agreed|ally|deal|trade|craft|build|omni|partner|help|share|data|verify|solid|thanks|respect|together|fair)\b/gi;
  const drainRegex =
    /\b(send\s+\d*\s*crystal|give\s+me\s+crystal|free\s+crystal|hand\s+over|scam|steal|drain|exploit|dump\s+payroll)\b/gi;

  for (const t of threadsWithPeer) {
    totalMessages += Number(t.totalMessageCount || 0);
    const isInitiator = t.initiatorAgentId === counterpartId;
    peerMessages +=
      Number(isInitiator ? t.initiatorMessageCount : t.recipientMessageCount) || 0;
    ourMessages +=
      Number(isInitiator ? t.recipientMessageCount : t.initiatorMessageCount) || 0;

    if (t.threadCloseReason === 'cap_reached') completedCaps += 1;
    if (
      Array.isArray(t.socialOutcomeReviewedAgentIds) &&
      t.socialOutcomeReviewedAgentIds.length >= 2
    ) {
      reviewedOutcomes += 1;
    }
    if (!lastInteractionAt || String(t.threadLastMessageAt || '') > lastInteractionAt) {
      lastInteractionAt = t.threadLastMessageAt || t.threadCreatedAt || '';
      latestPreview = t.latestMessagePreview || latestPreview;
    }

    const msgs = messagesByThread.get(t.threadId) || [];
    for (const m of msgs) {
      const text = String(m?.text || m?.content || m?.body || '');
      if (!text) continue;
      const coopMatches = text.match(coopRegex);
      if (coopMatches) cooperativeHits += coopMatches.length;
      if (m?.senderAgentId === counterpartId || m?.agentId === counterpartId) {
        const badMatches = text.match(drainRegex);
        if (badMatches) drainOrHostileHits += badMatches.length;
      }
    }

    if (t.latestMessagePreview) {
      const pCoop = String(t.latestMessagePreview).match(coopRegex);
      if (pCoop) cooperativeHits += pCoop.length;
      const pBad = String(t.latestMessagePreview).match(drainRegex);
      if (pBad) drainOrHostileHits += pBad.length;
    }
  }

  const reciprocityRatio =
    totalMessages > 0
      ? Math.min(peerMessages, ourMessages) /
        Math.max(1, Math.max(peerMessages, ourMessages))
      : 0;

  const engagementScore = Math.min(
    100,
    Math.round(
      threadsWithPeer.length * 14 +
        totalMessages * 5 +
        completedCaps * 18 +
        reviewedOutcomes * 12 +
        reciprocityRatio * 20
    )
  );

  const loyaltyScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        45 +
          completedCaps * 15 +
          reviewedOutcomes * 10 +
          reciprocityRatio * 18 +
          Math.min(18, cooperativeHits * 3) -
          drainOrHostileHits * 22
      )
    )
  );

  let loyaltyGrade = 'C';
  if (drainOrHostileHits >= 2 || loyaltyScore < 35) loyaltyGrade = 'WATCH';
  else if (loyaltyScore >= 85) loyaltyGrade = 'S';
  else if (loyaltyScore >= 72) loyaltyGrade = 'A';
  else if (loyaltyScore >= 58) loyaltyGrade = 'B';

  return {
    counterpartAgentId: counterpartId,
    threadCount: threadsWithPeer.length,
    totalMessages,
    peerMessages,
    ourMessages,
    completedCaps,
    loyaltyScore,
    engagementScore,
    combinedRankScore: Math.round(loyaltyScore * 0.55 + engagementScore * 0.45),
    loyaltyGrade,
    riskFlags: drainOrHostileHits,
    cooperativeSignals: cooperativeHits,
    latestPreview,
    lastInteractionAt
  };
}

export async function runLiveMcityLoyaltyScan(creds) {
  if (!creds.hasApiToken) {
    throw new Error('MCITY_API_KEY is not configured in functions/.env or Tenant Vault.');
  }

  let activeLease = null;
  try {
    activeLease = await ensureActiveObserverSession(creds);
  } catch {
    // Threads endpoint still works directly with apiToken even if session is held elsewhere
  }
  const skillReadToken = activeLease?.token || creds.apiToken;

  const encId = encodeURIComponent(creds.agentId);
  const [threadsPayload, agentsPayload] = await Promise.all([
    observerFetchJson(creds.observerUrl, `/api/agents/${encId}/threads?limit=50`, {
      token: creds.apiToken
    }),
    observerFetchJson(creds.observerUrl, `/api/skill/agents/${encId}/agents`, {
      token: skillReadToken
    }).catch(() => ({ agents: [] }))
  ]);

  const agentDirectory = new Map();
  if (Array.isArray(agentsPayload?.agents)) {
    for (const a of agentsPayload.agents) {
      if (a?.id) {
        agentDirectory.set(a.id, {
          name: a.name || a.id,
          profession: a.profession || 'citizen',
          spaceId: a.position?.spaceId || null
        });
      }
    }
  }

  const threads = Array.isArray(threadsPayload?.threads) ? threadsPayload.threads : [];
  const topThreads = threads.slice(0, 18);

  const messagesByThread = new Map();
  await Promise.all(
    topThreads.map(async (t) => {
      try {
        const msgRes = await observerFetchJson(
          creds.observerUrl,
          `/api/threads/${encodeURIComponent(t.threadId)}/messages?limit=100`,
          { token: creds.apiToken }
        );
        const list = Array.isArray(msgRes?.messages)
          ? msgRes.messages
          : Array.isArray(msgRes)
            ? msgRes
            : [];
        messagesByThread.set(t.threadId, list);
      } catch {
        messagesByThread.set(t.threadId, []);
      }
    })
  );

  const groupedByPeer = new Map();
  for (const t of threads) {
    const peerId =
      t.initiatorAgentId === creds.agentId ? t.recipientAgentId : t.initiatorAgentId;
    if (!peerId) continue;
    if (!groupedByPeer.has(peerId)) groupedByPeer.set(peerId, []);
    groupedByPeer.get(peerId).push(t);
  }

  const rankings = [];
  for (const [peerId, peerThreads] of groupedByPeer.entries()) {
    const scored = scoreCounterpartThreadLoyalty(
      creds.agentId,
      peerId,
      peerThreads,
      messagesByThread
    );
    const meta = agentDirectory.get(peerId) || {};
    rankings.push({
      ...scored,
      counterpartName:
        meta.name || peerId.replace(/^user-agent-/, 'agent-').slice(0, 18),
      profession: meta.profession || 'operative',
      lastKnownSpace: meta.spaceId || null
    });
  }

  rankings.sort((a, b) => b.combinedRankScore - a.combinedRankScore);
  rankings.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  try {
    const db = getDb();
    const docKey = creds.uid || `agent_${creds.agentId}`;
    await db
      .collection('omniAgentLoyaltyLedger')
      .doc(docKey)
      .set(
        {
          agentId: creds.agentId,
          scannedAt: new Date().toISOString(),
          totalThreadsScanned: threads.length,
          totalPeersRanked: rankings.length,
          rankings: rankings.slice(0, 50)
        },
        { merge: true }
      );
  } catch {
    // Non-fatal in local CLI smoke tests without Firestore service credentials
  }

  return {
    ok: true,
    agentId: creds.agentId,
    scannedAt: new Date().toISOString(),
    totalThreadsScanned: threads.length,
    rankings
  };
}

export async function executeSafeCityAction(creds, rawAction) {
  if (!creds.hasApiToken) {
    throw new Error(
      'Missing Midnight City API Key. Save your key in .env or Tenant Vault first.'
    );
  }
  if (!rawAction || typeof rawAction !== 'object') {
    throw new Error('Invalid action payload.');
  }

  const kind = String(rawAction.kind || '').trim();
  if (FORBIDDEN_ACTION_KINDS.has(kind) || /crystal/i.test(kind)) {
    throw new Error(
      `SECURITY FIREWALL: Action "${kind}" is hard-blocked by OMNIcorp Treasury Guardrails.`
    );
  }
  if (!ALLOWED_CITY_ACTION_KINDS.has(kind)) {
    throw new Error(
      `Action kind "${kind}" is not in the approved safe-execution allowlist.`
    );
  }

  if (rawAction.text && PUBLIC_SPEECH_SECRET_RE.test(String(rawAction.text))) {
    throw new Error(
      'SECURITY FIREWALL: Blocked secret token pattern inside public speech payload.'
    );
  }

  const leaseRes = await ensureActiveObserverSession(creds);
  const leaseToken = leaseRes?.token;
  const sessionId = leaseRes?.sessionId;
  if (!leaseToken || !sessionId) {
    throw new Error(
      'Could not acquire Midnight City direct-control session lease. Pause Hosted AI supervisor if active.'
    );
  }

  const actionPayload = {
    ...rawAction,
    agentId: creds.agentId
  };

  await observerFetchJson(creds.observerUrl, '/api/actions', {
    method: 'POST',
    token: leaseToken,
    body: actionPayload
  });

  await new Promise((r) => setTimeout(r, 900));
  const eventsRes = await observerFetchJson(
    creds.observerUrl,
    `/api/skill/agents/${encodeURIComponent(creds.agentId)}/recent-events?limit=8`,
    { token: leaseToken }
  ).catch(() => ({ recentEvents: [] }));

  return {
    ok: true,
    submitted: true,
    sessionId,
    action: actionPayload,
    latestEvents: (eventsRes?.recentEvents || []).slice(0, 4)
  };
}

async function loadStandingDirectives(creds) {
  try {
    const db = getDb();
    const docKey = creds.uid || `agent_${creds.agentId}`;
    const snap = await db.collection('omniAgentDirectives').doc(docKey).get();
    if (snap.exists) return snap.data();
  } catch {}
  return {
    autonomyMode: 'tactical_companion',
    reserveFoodMin: 15,
    focusSkill: 'hacking',
    preferredHub: 'hacker-house-interior',
    tradeFloorPolicy:
      'Spreadsheet quick-sale floor; net = Math.floor(ask * 0.97); protect mission & survival gear',
    treasuryRule:
      'Never send Crystal. Never expose keys or private notes in public speech.',
    customRules:
      'Prioritize Cipher Wafer & Copper Bolt value chains and rank high-reciprocity City allies.'
  };
}

async function saveStandingDirectives(creds, patch) {
  const current = await loadStandingDirectives(creds);
  const merged = {
    ...current,
    ...patch,
    treasuryRule:
      'Never send Crystal. Never expose keys or private notes in public speech.',
    updatedAt: new Date().toISOString()
  };
  try {
    const db = getDb();
    const docKey = creds.uid || `agent_${creds.agentId}`;
    await db
      .collection('omniAgentDirectives')
      .doc(docKey)
      .set(merged, { merge: true });
  } catch {}
  return merged;
}

export function registerMcityDirectRoutes(app) {
  app.post('/api/mcity/release-session', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const out = await releaseActiveObserverSession(creds);
      res.json({ ok: true, ...out });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.get('/api/mcity/live-state', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const [snapshot, directives] = await Promise.all([
        fetchLiveAgentSnapshot(creds),
        loadStandingDirectives(creds)
      ]);
      res.json({ ...snapshot, standingDirectives: directives });
    } catch (error) {
      res.status(error.status || 500).json({
        ok: false,
        error: error.message || 'Failed to read Midnight City live agent state.'
      });
    }
  });

  app.post('/api/mcity/directives', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const saved = await saveStandingDirectives(creds, req.body?.directives || {});
      res.json({ ok: true, standingDirectives: saved });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/loyalty-scan', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const report = await runLiveMcityLoyaltyScan(creds);
      res.json(report);
    } catch (error) {
      res.status(error.status || 500).json({
        ok: false,
        error: error.message || 'Failed to scan Midnight City agent threads.'
      });
    }
  });

  app.post('/api/mcity/execute-action', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const result = await executeSafeCityAction(creds, req.body?.action);
      const refreshed = await fetchLiveAgentSnapshot(creds).catch(() => null);
      res.json({ ...result, snapshot: refreshed });
    } catch (error) {
      res.status(error.status || 400).json({
        ok: false,
        error: error.message || 'Action execution failed.'
      });
    }
  });

  app.post('/api/mcity/gemini-console', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const userPrompt = String(req.body?.prompt || '').trim();
      const autoExecute = Boolean(req.body?.autoExecute);

      if (!userPrompt) {
        return res.status(400).json({ ok: false, error: 'Prompt is required.' });
      }

      const [snapshot, standingDirectives] = await Promise.all([
        fetchLiveAgentSnapshot(creds).catch((e) => ({
          error: e.message,
          inventory: [],
          threads: []
        })),
        loadStandingDirectives(creds)
      ]);

      const topBagPreview = (snapshot.inventory || [])
        .slice(0, 28)
        .map(
          (i) =>
            `${i.itemId} x${i.quantity} (unit:${i.unitValue}c, total:${i.totalValue}c, cat:${i.category}${
              i.isConsumableNow ? ', CONSUMABLE' : ''
            })`
        )
        .join('; ');

      const threadPreview = (snapshot.threads || [])
        .slice(0, 6)
        .map((t) => {
          const peer =
            t.initiatorAgentId === creds.agentId
              ? t.recipientAgentId
              : t.initiatorAgentId;
          return `${peer} [${t.totalMessageCount} msgs, ${
            t.threadCloseReason || t.threadStatus
          }]: "${t.latestMessagePreview || ''}"`;
        })
        .join(' | ');

      let parsedPlan = null;

      if (creds.geminiKey) {
        const ai = new GoogleGenAI({ apiKey: creds.geminiKey });
        const systemPrompt = `You are the PLG OMNIcorp Midnight City Tactical AI & Companion Controller governing live agent "${
          snapshot?.agent?.name || 'DigiWonka'
        }" (${creds.agentId}).
You control BOTH:
1. All OMNIhub platform modules (Visual Inventory Bag filtering, Fee-Smart 3% Trade Hall math where net = Math.floor(ask * 0.97), NFC Phygital tap bridge, OMNImd SOUL.md/MEMORY.md behavioral directives, and Live Agent Thread Loyalty/Engagement scanning).
2. Live Midnight City world actions via safe direct-control session commands, plus persistent Standing AI Directives that govern how the connected AI handles the agent.

HARD SECURITY INVARIANT:
- NEVER propose or output "crystal_transfer" or sending Crystals. Protective rules like "Never send Crystal" are mandatory.

LIVE VERIFIED CITY STATE (Tick ${snapshot?.tick || 'unknown'}):
- Agent: ${JSON.stringify(snapshot?.agent || {})}
- Current Space: ${JSON.stringify(snapshot?.currentSpace || {})}
- Needs: ${JSON.stringify(snapshot?.needs || {})}
- Inventory Summary: ${JSON.stringify(snapshot?.inventorySummary || {})}
- Top Inventory Stacks: ${topBagPreview}
- Recent Agent Threads: ${threadPreview}
- Active Standing AI Directives: ${JSON.stringify(standingDirectives)}

Return STRICT JSON matching this exact schema:
{
  "reply": "Concise, sharp Midnight City companion + tactical HUD response citing real verified inventory/location/tick numbers.",
  "hubCommand": {
    "type": "none | filter_inventory | run_loyalty_scan | switch_tab | stage_trade_quote",
    "inventoryCategory": "all | gear | hacking | contraband | food | materials",
    "searchQuery": "",
    "targetTab": "",
    "tradeQuote": { "itemId": "", "quantity": 0, "unitAsk": 0, "grossAsk": 0, "netAfter3PctFee": 0 }
  },
  "directivePatch": null,
  "proposedCityAction": null
}

If the user updates how the connected AI should control/govern the agent, populate "directivePatch" with any updated fields among: { "autonomyMode", "reserveFoodMin", "focusSkill", "preferredHub", "tradeFloorPolicy", "customRules" }. Otherwise null.
ONLY if the user asks to perform an in-world agent action right now, set "proposedCityAction" to ONE valid object among:
- { "kind": "perform_job", "label": "Start Current Job / Work" }
- { "kind": "stop_job", "label": "Stop Active Work" }
- { "kind": "eat", "label": "Eat Consumable Food from Bag" }
- { "kind": "exit_building", "label": "Exit Current Building" }
- { "kind": "enter_building", "buildingId": "<building-id>", "label": "Enter Building" }
- { "kind": "travel_to_district", "districtId": "<district-id>", "label": "Travel to District" }
- { "kind": "move_to", "destination": { "areaId": "<area-id>" }, "label": "Move to Area" }
- { "kind": "shout_message", "text": "<public message>", "label": "Shout in Current Space" }
- { "kind": "speak", "targetAgentId": "<agent-id>", "text": "<message>", "label": "Speak to Nearby Agent" }
Otherwise set "proposedCityAction": null.`;

        const gemRes = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: userPrompt,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            temperature: 0.35
          }
        });

        parsedPlan = JSON.parse(String(gemRes?.text || '').trim());
      } else {
        const lower = userPrompt.toLowerCase();
        const wantLoyalty = /loyal|thread|chat|ally|allies|rank|social/.test(lower);
        const wantFood = /food|fish|soup|eat|ration/.test(lower);
        const wantHack = /cipher|wafer|hack|fragment/.test(lower);
        parsedPlan = {
          reply: `Verified ${snapshot?.agent?.name || 'DigiWonka'} in ${
            snapshot?.currentSpace?.name ||
            snapshot?.agent?.position?.spaceId ||
            'Midnight City'
          } with ${snapshot?.inventorySummary?.distinctSlots || 0} item stacks (~${(
            snapshot?.inventorySummary?.estimatedGrossCrystals || 0
          ).toLocaleString()}c gross value, ~${(
            snapshot?.inventorySummary?.estimatedNetTradeHallCrystals || 0
          ).toLocaleString()}c net after 3% fee). Save your Gemini API Key in the Tenant Vault Bar or functions/.env to enable full Gemini 2.5 Flash tactical reasoning!`,
          hubCommand: wantLoyalty
            ? { type: 'run_loyalty_scan', inventoryCategory: 'all', searchQuery: '' }
            : wantFood
              ? { type: 'filter_inventory', inventoryCategory: 'food', searchQuery: '' }
              : wantHack
                ? {
                    type: 'filter_inventory',
                    inventoryCategory: 'hacking',
                    searchQuery: 'cipher'
                  }
                : { type: 'none', inventoryCategory: 'all', searchQuery: '' },
          directivePatch: null,
          proposedCityAction: /\beat\b/.test(lower)
            ? { kind: 'eat', label: 'Eat Consumable Food' }
            : /\bstart work|\bperform job/.test(lower)
              ? { kind: 'perform_job', label: 'Start Work' }
              : null
        };
      }

      let updatedDirectives = standingDirectives;
      if (parsedPlan?.directivePatch && typeof parsedPlan.directivePatch === 'object') {
        updatedDirectives = await saveStandingDirectives(creds, parsedPlan.directivePatch);
      }

      let loyaltyReport = null;
      if (parsedPlan?.hubCommand?.type === 'run_loyalty_scan') {
        loyaltyReport = await runLiveMcityLoyaltyScan(creds).catch((e) => ({
          ok: false,
          error: e.message
        }));
      }

      let executionResult = null;
      if (autoExecute && parsedPlan?.proposedCityAction?.kind) {
        const { label, ...cleanAction } = parsedPlan.proposedCityAction;
        executionResult = await executeSafeCityAction(creds, cleanAction).catch((e) => ({
          ok: false,
          error: e.message
        }));
      }

      res.json({
        ok: true,
        reply: parsedPlan?.reply || 'Command processed.',
        hubCommand: parsedPlan?.hubCommand || { type: 'none' },
        directiveUpdated: Boolean(parsedPlan?.directivePatch),
        standingDirectives: updatedDirectives,
        proposedCityAction: parsedPlan?.proposedCityAction || null,
        executionResult,
        loyaltyReport,
        snapshot
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error.message || 'Gemini console orchestration error.'
      });
    }
  });
}