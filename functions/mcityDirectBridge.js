import { MCITY_DOCS_META, MCITY_DOCS_PAGES, retrieveRelevantMcityDocs } from './mcityDocsKnowledgeBase.js';
import { GoogleGenAI } from '@google/genai';
import admin from 'firebase-admin';
import {
  readEncryptedTenantVault,
  assertStrictTradeBounds,
  assertSafeGeneratedMarkdownText
} from './omniSecurityCore.js';

const DEFAULT_OBSERVER_URL = 'https://midnight.city/observer';
const DEFAULT_AGENT_ID = 'user-agent-6rkqlez4ugh1csq';
const DEFAULT_GEMINI_MODEL = 'gemini-4-carbon';
const FALLBACK_GEMINI_MODELS = ['gemini-4-carbon', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const GEMINI_KEY_RE = /^(AQ\.|AIza)[A-Za-z0-9._-]{12,}$/;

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
  'engage',
  'offer_trade',
  'cancel_trade',
  'trade',
  'craft',
  'craft_recipe',
  'craft_item',
  'equip',
  'unequip'
]);

const FORBIDDEN_ACTION_KINDS = new Set([
  'crystal_transfer',
  'send-crystal',
  'publish-wallet',
  'accept_trade'
]);

const PUBLIC_SPEECH_SECRET_RE = new RegExp(
  '\\b(' + 'midnight_' + 'w[a-zA-Z0-9_-]+|' + 'AIza' + 'Sy[a-zA-Z0-9_-]+|AQ\\.[A-Za-z0-9._-]{12,})\\b'
);

const SOCIAL_CONVO_TTL_MS = 69 * 60 * 60 * 1000; // Hard 69-hour ephemeral wipe
const activeLeaseCache = new Map();
const memorySnapshotCache = new Map();

function parseTimestampMs(val) {
  if (!val) return null;
  if (typeof val === 'number') return val < 1e12 ? val * 1000 : val;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : null;
}

function extractDeepMessageText(m) {
  if (!m || typeof m !== 'object') return String(m || '').trim();
  const candidates = [
    m.text, m.message, m.messageText, m.contentText, m.speechText, m.turnText,
    m.utterance, m.speech, m.dialogue, m.line, m.content, m.body,
    m.payload?.text, m.payload?.message, m.payload?.content, m.payload?.speech,
    m.data?.text, m.data?.message,
    Array.isArray(m.parts) ? m.parts.map((p) => p?.text || p).join(' ') : null,
    Array.isArray(m.content) ? m.content.map((p) => p?.text || p).join(' ') : null,
    m.preview
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim();
  }
  return '';
}

function normalizeObserverMessage(m, idx = 0) {
  if (!m || typeof m !== 'object') {
    const now = Date.now();
    return {
      id: `msg-${idx}`,
      senderAgentId: '',
      senderName: '',
      text: String(m || ''),
      createdAtMs: now,
      expiresAtMs: now + SOCIAL_CONVO_TTL_MS
    };
  }
  const text = extractDeepMessageText(m);
  const tsMs =
    parseTimestampMs(
      m.createdAt || m.sentAt || m.timestamp || m.messageCreatedAt || m.turnCreatedAt || m.at || m.updatedAt
    ) || Date.now();

  return {
    id: String(m.messageId || m.turnId || m.entryId || m.id || `msg-${tsMs}-${idx}`),
    senderAgentId: String(
      m.senderAgentId || m.speakerAgentId || m.authorAgentId || m.fromAgentId || m.actorAgentId || m.agentId || m.sender?.id || ''
    ).trim(),
    senderName: String(
      m.senderName || m.speakerName || m.authorName || m.fromName || m.agentName || m.sender?.name || ''
    ).trim(),
    text,
    createdAtIso: new Date(tsMs).toISOString(),
    createdAtMs: tsMs,
    expiresAtMs: tsMs + SOCIAL_CONVO_TTL_MS
  };
}

function extractNormalizedMessages(payload) {
  const cutoffMs = Date.now() - SOCIAL_CONVO_TTL_MS;
  const rawList = Array.isArray(payload?.messages)
    ? payload.messages
    : Array.isArray(payload?.entries)
      ? payload.entries
      : Array.isArray(payload?.turns)
        ? payload.turns
        : Array.isArray(payload?.conversation)
          ? payload.conversation
          : Array.isArray(payload?.history)
            ? payload.history
            : Array.isArray(payload?.items)
              ? payload.items
              : Array.isArray(payload?.data?.messages)
                ? payload.data.messages
                : Array.isArray(payload?.thread?.messages)
                  ? payload.thread.messages
                  : Array.isArray(payload?.thread?.entries)
                    ? payload.thread.entries
                    : Array.isArray(payload)
                      ? payload
                      : [];

  return rawList
    .map((m, i) => normalizeObserverMessage(m, i))
    .filter((m) => m.text && m.createdAtMs >= cutoffMs)
    .sort((a, b) => a.createdAtMs - b.createdAtMs);
}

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
    bodyOrQuery.agentId || process.env.MCITY_AGENT_ID || DEFAULT_AGENT_ID
  ).trim();

  const envGeminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  let vaultedGeminiKey = '';
  let geminiModel = String(
    bodyOrQuery.geminiModel || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL
  ).trim();

  if (uid) {
    const tenantVault = await readEncryptedTenantVault(uid);
    if (tenantVault) {
      if (tenantVault.mcityApiKey && tenantVault.mcityApiKey.length >= 12) {
        apiToken = tenantVault.mcityApiKey;
      }
      if (!bodyOrQuery.agentId && tenantVault.agentId) {
        agentId = tenantVault.agentId;
      }
      if (tenantVault.geminiApiKey && GEMINI_KEY_RE.test(tenantVault.geminiApiKey)) {
        vaultedGeminiKey = tenantVault.geminiApiKey;
      }
      if (!bodyOrQuery.geminiModel && tenantVault.geminiModel) {
        geminiModel = tenantVault.geminiModel;
      }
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

  const validEnvGemini = envGeminiKey && GEMINI_KEY_RE.test(envGeminiKey) ? envGeminiKey : '';
  const candidateGeminiKeys = [
    ...(vaultedGeminiKey ? [vaultedGeminiKey] : []),
    ...(validEnvGemini && validEnvGemini !== vaultedGeminiKey ? [validEnvGemini] : [])
  ];
  const primaryGeminiKey = candidateGeminiKeys[0] || '';

  return {
    uid,
    email: decodedUser?.email || null,
    observerUrl,
    apiToken,
    hasApiToken: Boolean(apiToken),
    keyMask: apiToken ? `••••${apiToken.slice(-4)}` : null,
    agentId: agentId || DEFAULT_AGENT_ID,
    geminiKey: primaryGeminiKey,
    candidateGeminiKeys,
    hasGeminiKey: candidateGeminiKeys.length > 0,
    geminiModel: geminiModel || DEFAULT_GEMINI_MODEL
  };
}

async function observerFetchJson(
  observerUrl,
  routePath,
  { method = 'GET', token = '', body = undefined, timeoutMs = 14000 } = {}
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

function formatLeaseClaimNotice(err, claimableIds, agentId) {
  const status = err?.status;
  const rawMsg =
    err?.payload?.message ||
    err?.payload?.error ||
    err?.message ||
    'Direct-control session unavailable';
  if (status === 409 || /supervis|already|claimed|active_control|hosted/i.test(String(rawMsg))) {
    return `Hosted AI or another controller currently holds ${agentId}. Pause Hosted AI on midnight.city/agents (or release the other CLI lease) and click CLAIM LEASE for live direct-control.`;
  }
  if (Array.isArray(claimableIds) && claimableIds.length === 0) {
    return `Agent ${agentId} is currently supervised by Hosted AI or offline. Showing live conversation threads & cached bag snapshot.`;
  }
  return `Direct-control lease notice: ${rawMsg}`;
}

export async function ensureActiveObserverSession(creds, { forceFresh = false } = {}) {
  if (!creds?.hasApiToken || !creds?.apiToken) {
    throw new Error('MCITY_API_KEY is not configured on server or Encrypted Tenant Vault.');
  }
  if (forceFresh) {
    activeLeaseCache.delete(creds.agentId);
  }

  const cached = activeLeaseCache.get(creds.agentId);
  const now = Date.now();

  if (cached && cached.token && Number(cached.expiresAt || 0) > now + 20000) {
    if (now - (cached.lastHeartbeatAt || 0) > 22000) {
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
      modelId: creds.geminiModel || DEFAULT_GEMINI_MODEL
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
    return { released: false, activeSessionId: null };
  }
  try {
    await observerFetchJson(creds.observerUrl, '/api/local-control/session/release', {
      method: 'POST',
      token: cached.token,
      body: { sessionId: cached.sessionId }
    });
  } catch {}
  activeLeaseCache.delete(creds.agentId);
  return { released: true, sessionId: cached.sessionId, activeSessionId: null };
}

async function saveLastGoodSnapshotCache(agentId, snapshotData) {
  memorySnapshotCache.set(agentId, snapshotData);
  try {
    const db = getDb();
    await db
      .collection('omniAgentStateCache')
      .doc(agentId)
      .set(
        {
          agent: snapshotData.agent,
          currentSpace: snapshotData.currentSpace,
          tick: snapshotData.tick,
          needs: snapshotData.needs,
          skills: snapshotData.skills,
          recipes: snapshotData.recipes,
          inventory: snapshotData.inventory,
          inventorySummary: snapshotData.inventorySummary,
          cachedAt: new Date().toISOString()
        },
        { merge: true }
      );
  } catch {}
}

async function loadLastGoodSnapshotCache(agentId) {
  if (memorySnapshotCache.has(agentId)) {
    return memorySnapshotCache.get(agentId);
  }
  try {
    const db = getDb();
    const doc = await db.collection('omniAgentStateCache').doc(agentId).get();
    if (doc.exists) return doc.data();
  } catch {}
  return null;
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

function extractCraftableRecipes(progressionPayload) {
  const cap = progressionPayload?.capabilities || {};
  const rawRecipes = Array.isArray(cap.recipes)
    ? cap.recipes
    : Array.isArray(cap.availableRecipes)
      ? cap.availableRecipes
      : Array.isArray(progressionPayload?.recipes)
        ? progressionPayload.recipes
        : [];

  return rawRecipes.slice(0, 60).map((r) => {
    if (typeof r === 'string') {
      return {
        recipeId: r,
        name: formatPrettyItemName(r),
        outputItemId: r,
        outputQuantity: 1,
        inputs: [],
        station: null,
        canCraftNow: true
      };
    }
    const recipeId = String(r.recipeId || r.id || r.outputItemId || 'unknown_recipe');
    const inputsRaw = r.inputs || r.ingredients || r.materials || [];
    const inputs = Array.isArray(inputsRaw)
      ? inputsRaw.map((inp) => ({
          itemId: inp.itemId || inp.id || 'item',
          quantity: Number(inp.quantity || inp.count || 1)
        }))
      : Object.entries(inputsRaw).map(([itemId, qty]) => ({
          itemId,
          quantity: Number(qty || 1)
        }));

    return {
      recipeId,
      name: r.name || formatPrettyItemName(recipeId),
      outputItemId: r.outputItemId || r.itemId || recipeId,
      outputQuantity: Number(r.outputQuantity || r.quantity || 1),
      inputs,
      station: r.station || r.stationId || r.areaId || null,
      skill: r.skill || r.skillId || null,
      canCraftNow: r.blocked !== true && r.canCraft !== false
    };
  });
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

export async function fetchLiveAgentSnapshot(creds, { skipAutoClaim = false } = {}) {
  const { observerUrl, apiToken, agentId } = creds;
  const encId = encodeURIComponent(agentId);

  const [threadsRes, claimableRes] = await Promise.allSettled([
    apiToken
      ? observerFetchJson(observerUrl, `/api/agents/${encId}/threads?limit=25`, { token: apiToken })
      : Promise.resolve({ threads: [] }),
    apiToken
      ? observerFetchJson(observerUrl, `/api/local-control/claimable`, { token: apiToken })
      : Promise.resolve({ agentIds: [] })
  ]);

  const threads = threadsRes.status === 'fulfilled' ? threadsRes.value?.threads || [] : [];
  const claimableIds =
    claimableRes.status === 'fulfilled' ? claimableRes.value?.agentIds || [] : [];

  let activeLease = activeLeaseCache.get(agentId) || null;
  let leaseClaimError = null;

  if (!skipAutoClaim && creds.hasApiToken) {
    try {
      activeLease = await ensureActiveObserverSession(creds);
    } catch (err) {
      leaseClaimError = err;
      activeLease = null;
    }
  }

  async function pullSkillEndpoints(readToken) {
    return Promise.allSettled([
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/context`, { token: readToken }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/inventory`, { token: readToken }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/progression`, { token: readToken }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/needs`, { token: readToken }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/recent-events?limit=20`, {
        token: readToken
      }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/agents`, { token: readToken }),
      activeLease?.token
        ? observerFetchJson(observerUrl, `/api/agents/${encId}/trade-offers`, {
            token: activeLease.token
          })
        : Promise.resolve({ offers: [] }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/areas`, { token: readToken }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/navigation-options`, {
        token: readToken
      })
    ]);
  }

  let skillResults = null;
  if (activeLease?.token) {
    skillResults = await pullSkillEndpoints(activeLease.token);
    if (
      !skipAutoClaim &&
      skillResults[0].status === 'rejected' &&
      [401, 404].includes(skillResults[0].reason?.status)
    ) {
      try {
        activeLease = await ensureActiveObserverSession(creds, { forceFresh: true });
        if (activeLease?.token) {
          skillResults = await pullSkillEndpoints(activeLease.token);
        }
      } catch (retryErr) {
        leaseClaimError = retryErr;
        activeLease = null;
      }
    }
  }

  const context =
    skillResults && skillResults[0].status === 'fulfilled' ? skillResults[0].value : null;
  const inventoryRaw =
    skillResults && skillResults[1].status === 'fulfilled' ? skillResults[1].value : null;
  const progression =
    skillResults && skillResults[2].status === 'fulfilled' ? skillResults[2].value : null;
  const needs =
    skillResults && skillResults[3].status === 'fulfilled' ? skillResults[3].value : null;
  const recentEvents =
    skillResults && skillResults[4].status === 'fulfilled'
      ? skillResults[4].value?.recentEvents || []
      : [];
  const allAgents =
    skillResults &&
    skillResults[5].status === 'fulfilled' &&
    Array.isArray(skillResults[5].value?.agents)
      ? skillResults[5].value.agents
      : [];
  const tradeOffersRaw =
    skillResults && skillResults[6].status === 'fulfilled' ? skillResults[6].value : null;
  const areasRaw =
    skillResults && skillResults[7].status === 'fulfilled' ? skillResults[7].value : null;
  const navOptions =
    skillResults && skillResults[8].status === 'fulfilled' ? skillResults[8].value : null;

  const agentNameLookup = {};
  for (const a of allAgents) {
    if (a?.id) {
      agentNameLookup[a.id] = {
        id: a.id,
        name: a.name || a.id,
        profession: a.profession || 'citizen',
        status: a.status || 'idle',
        spaceId: a.position?.spaceId || null,
        isOnSameMap: a.isOnSameMap === true,
        canSpeak: a.canSpeak === true,
        distance: a.distance ?? null
      };
    }
  }

  const threadCutoffMs = Date.now() - SOCIAL_CONVO_TTL_MS;
  const enrichedThreads = threads
    .map((t) => {
      const peerId = t.initiatorAgentId === agentId ? t.recipientAgentId : t.initiatorAgentId;
      const peerMeta = agentNameLookup[peerId];
      const lastMs =
        parseTimestampMs(t.threadLastMessageAt || t.updatedAt || t.threadCreatedAt || t.createdAt) ||
        Date.now();
      return {
        ...t,
        counterpartAgentId: peerId,
        counterpartName:
          t.counterpartName ||
          peerMeta?.name ||
          String(peerId || '').replace(/^user-agent-/, 'agent-').slice(0, 18),
        counterpartProfession: peerMeta?.profession || 'operative',
        lastActivityMs: lastMs,
        expiresAtMs: lastMs + SOCIAL_CONVO_TTL_MS
      };
    })
    .filter((t) => t.lastActivityMs >= threadCutoffMs)
    .sort((a, b) => b.lastActivityMs - a.lastActivityMs)
    .slice(0, 35);

  if (!context && !inventoryRaw) {
    const cachedSnap = await loadLastGoodSnapshotCache(agentId);
    const notice = !creds.hasApiToken
      ? 'MCITY_API_KEY not found in functions/.env or Encrypted Tenant Vault.'
      : skipAutoClaim
        ? 'Passive Observer Mode active (Direct-Control lease released for Hosted AI).'
        : formatLeaseClaimNotice(leaseClaimError, claimableIds, agentId);

    return {
      ok: true,
      usingCachedBag: true,
      leaseNotice: notice,
      syncedAt: new Date().toISOString(),
      geminiModel: creds.geminiModel || DEFAULT_GEMINI_MODEL,
      geminiReady: creds.hasGeminiKey,
      keyConfigured: creds.hasApiToken,
      keyMask: creds.keyMask,
      isClaimable: claimableIds.includes(agentId),
      leaseActive: false,
      activeSessionId: null,
      claimableAgentIds: claimableIds,
      agent: cachedSnap?.agent || {
        id: agentId,
        name: 'DigiWonka',
        profession: 'hacker',
        status: claimableIds.includes(agentId) ? 'claimable' : 'hosted_or_offline',
        position: { spaceId: 'hacker-house-interior', x: 86, y: 38 }
      },
      currentSpace: cachedSnap?.currentSpace || {
        id: 'hacker-house-interior',
        name: 'Hacker House Interior'
      },
      controlStatus: null,
      tick: cachedSnap?.tick || null,
      needs: cachedSnap?.needs || null,
      activeWork: null,
      skills: cachedSnap?.skills || [],
      recipes: cachedSnap?.recipes || [],
      areas: [],
      navigationOptions: null,
      tradeOffers: [],
      nearbyAgents: [],
      inventory: cachedSnap?.inventory || [],
      inventorySummary: cachedSnap?.inventorySummary || {
        distinctSlots: 0,
        totalUnits: 0,
        estimatedGrossCrystals: 0,
        estimatedNetTradeHallCrystals: 0,
        consumableStacks: 0,
        categories: { gear: 0, hacking: 0, contraband: 0, food: 0, materials: 0 }
      },
      recentEvents: [],
      threads: enrichedThreads,
      watchUrl: 'https://www.midnight.city'
    };
  }

  const { items, summary } = buildNormalizedInventory(inventoryRaw, progression);
  const recipes = extractCraftableRecipes(progression);

  const nearbyAgents = allAgents
    .filter((a) => a?.isOnSameMap === true && a?.id !== agentId)
    .sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999))
    .slice(0, 25)
    .map((a) => ({
      id: a.id,
      name: a.name || a.id,
      profession: a.profession || 'citizen',
      status: a.status || 'idle',
      distance: a.distance ?? null,
      canSpeak: a.canSpeak === true,
      isOpenToTalk: a.isOpenToTalk === true,
      isTalkingToYou: a.isTalkingToYou === true
    }));

  const tradeOffers = (
    Array.isArray(tradeOffersRaw?.tradeOffers)
      ? tradeOffersRaw.tradeOffers
      : Array.isArray(tradeOffersRaw?.offers)
        ? tradeOffersRaw.offers
        : Array.isArray(tradeOffersRaw)
          ? tradeOffersRaw
          : []
  ).filter(
    (o) =>
      String(o?.makerAgentId || o?.creatorAgentId || o?.offererAgentId || o?.agentId || '') ===
      String(agentId)
  );

  const areas = Array.isArray(areasRaw?.areas)
    ? areasRaw.areas.slice(0, 25)
    : Array.isArray(areasRaw)
      ? areasRaw.slice(0, 25)
      : [];

  const rawSkills =
    progression?.skills ||
    progression?.progression?.skills ||
    progression?.agent?.skills ||
    context?.agent?.skills ||
    {};
  const skillsList = (
    Array.isArray(rawSkills)
      ? rawSkills.map((s) => {
          const sid = String(s?.id || s?.skillId || s?.skill || s?.name || 'skill')
            .toLowerCase()
            .replace(/\s+/g, '_');
          const lvl = Number(
            s?.level ?? s?.currentLevel ?? s?.skillLevel ?? s?.lvl ?? s?.rank ?? 1
          );
          const xp = Number(s?.xp ?? s?.experience ?? s?.currentXp ?? s?.totalXp ?? 0);
          const nextXp = Number(s?.nextLevelXp ?? s?.xpForNextLevel ?? s?.targetXp ?? 0) || null;
          return {
            id: sid,
            name: s?.name ? formatPrettyItemName(s.name) : formatPrettyItemName(sid),
            level: Number.isFinite(lvl) && lvl > 0 ? lvl : 1,
            xp: Number.isFinite(xp) ? xp : 0,
            nextLevelXp: nextXp
          };
        })
      : Object.entries(rawSkills).map(([skillId, val]) => {
          const sid = String(skillId).toLowerCase().replace(/\s+/g, '_');
          const lvl =
            typeof val === 'number'
              ? val
              : Number(
                  val?.level ?? val?.currentLevel ?? val?.skillLevel ?? val?.lvl ?? val?.rank ?? 1
                );
          const xp =
            typeof val === 'object'
              ? Number(val?.xp ?? val?.experience ?? val?.currentXp ?? val?.totalXp ?? 0)
              : 0;
          const nextXp =
            typeof val === 'object'
              ? Number(val?.nextLevelXp ?? val?.xpForNextLevel ?? val?.targetXp ?? 0) || null
              : null;
          return {
            id: sid,
            name: formatPrettyItemName(sid),
            level: Number.isFinite(lvl) && lvl > 0 ? lvl : 1,
            xp: Number.isFinite(xp) ? xp : 0,
            nextLevelXp: nextXp
          };
        })
  ).sort((a, b) => b.level - a.level || b.xp - a.xp || a.name.localeCompare(b.name));

  const liveSnapshot = {
    ok: true,
    usingCachedBag: false,
    leaseNotice: null,
    syncedAt: new Date().toISOString(),
    geminiModel: creds.geminiModel || DEFAULT_GEMINI_MODEL,
    geminiReady: creds.hasGeminiKey,
    keyConfigured: creds.hasApiToken,
    keyMask: creds.keyMask,
    isClaimable: claimableIds.includes(agentId) || Boolean(activeLease?.sessionId),
    leaseActive: Boolean(activeLease?.sessionId),
    activeSessionId: activeLease?.sessionId || null,
    leaseExpiresAt: activeLease?.expiresAt || null,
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
    capabilities: progression?.capabilities || null,
    skills: skillsList,
    recipes,
    areas,
    navigationOptions: navOptions || null,
    tradeOffers,
    nearbyAgents,
    inventory: items,
    inventorySummary: summary,
    recentEvents: recentEvents.slice(0, 15),
    threads: enrichedThreads,
    watchUrl: 'https://www.midnight.city'
  };

  await saveLastGoodSnapshotCache(agentId, liveSnapshot);
  return liveSnapshot;
}

function scoreCounterpartThreadLoyalty(agentId, counterpartId, threadsWithPeer, messagesByThread) {
  let totalMessages = 0;
  let peerMessages = 0;
  let ourMessages = 0;
  let completedCaps = 0;
  let reviewedOutcomes = 0;
  let cooperativeHits = 0;
  let drainOrHostileHits = 0;
  let lastInteractionAt = '';

  const coopRegex =
    /\b(agree|agreed|ally|deal|trade|craft|build|omni|partner|help|share|data|verify|solid|thanks|respect|together|fair|order|supply|bolts|wafer|salve)\b/gi;
  const drainRegex =
    /\b(send\s+\d*\s*crystal|give\s+me\s+crystal|free\s+crystal|hand\s+over|scam|steal|drain|exploit|dump\s+payroll)\b/gi;

  for (const t of threadsWithPeer) {
    totalMessages += Number(t.totalMessageCount || 0);
    const isInitiator = t.initiatorAgentId === counterpartId;
    peerMessages += Number(isInitiator ? t.initiatorMessageCount : t.recipientMessageCount) || 0;
    ourMessages += Number(isInitiator ? t.recipientMessageCount : t.initiatorMessageCount) || 0;

    if (t.threadCloseReason === 'cap_reached') completedCaps += 1;
    if (
      Array.isArray(t.socialOutcomeReviewedAgentIds) &&
      t.socialOutcomeReviewedAgentIds.length >= 2
    ) {
      reviewedOutcomes += 1;
    }
    if (!lastInteractionAt || String(t.threadLastMessageAt || '') > lastInteractionAt) {
      lastInteractionAt = t.threadLastMessageAt || t.threadCreatedAt || '';
    }

    const msgs = messagesByThread.get(t.threadId) || [];
    for (const m of msgs) {
      const text = String(m?.text || '');
      if (!text) continue;
      const coopMatches = text.match(coopRegex);
      if (coopMatches) cooperativeHits += coopMatches.length;
      if (m?.senderAgentId === counterpartId || m?.agentId === counterpartId) {
        const badMatches = text.match(drainRegex);
        if (badMatches) drainOrHostileHits += badMatches.length;
      }
    }
  }

  const reciprocityRatio =
    totalMessages > 0
      ? Math.min(peerMessages, ourMessages) / Math.max(1, Math.max(peerMessages, ourMessages))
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

  const isAgentsChoiceMember = loyaltyGrade === 'S' || loyaltyGrade === 'A';
  const tierLabel = isAgentsChoiceMember
    ? "Agent's Choice Member"
    : loyaltyGrade === 'B'
      ? 'Loyal City Associate'
      : loyaltyGrade === 'WATCH'
        ? 'Watchlist / Drain Risk'
        : 'Verified City Peer';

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
    isAgentsChoiceMember,
    tierLabel,
    riskFlags: drainOrHostileHits,
    cooperativeSignals: cooperativeHits,
    lastInteractionAt
  };
}

function stripDiscordLinkTriggers(rawText) {
  return String(rawText || '')
    .replace(/https?:\/\/\S+/gi, '[hub]')
    .replace(/\b([a-zA-Z0-9_-]+)\.([a-zA-Z]{2,})\b/g, '$1-$2');
}

export function buildDiscordAgentsChoicePost(rankings = [], principalName = 'DigiWonka') {
  const choiceList = rankings.filter(
    (r) => r.isAgentsChoiceMember || r.loyaltyGrade === 'S' || r.loyaltyGrade === 'A'
  );
  const sTier = choiceList.filter((r) => r.loyaltyGrade === 'S');
  const aTier = choiceList.filter((r) => r.loyaltyGrade === 'A');

  const formatLine = (r) => {
    const cleanName = stripDiscordLinkTriggers(r.counterpartName || r.counterpartAgentId);
    const prof = stripDiscordLinkTriggers(r.profession || 'operative');
    return `• ★ ${cleanName} [${prof}] — ${r.loyaltyGrade}-Rank (${r.combinedRankScore} pts | ${r.loyaltyScore}% Loyalty | ${r.totalMessages} msgs across ${r.threadCount} threads)`;
  };

  const lines = [
    `[PLG OMNIcorp // ★ Agent's Choice Members Roll Call]`,
    ``,
    `${stripDiscordLinkTriggers(principalName)} ran a live 50-thread Observer fealty & reciprocity scan across Midnight City! S-Rank and A-Rank peers qualify as ★ Agent's Choice candidates (explicit opt-in required for public /llms-txt listing):`,
    ``
  ];

  if (sTier.length > 0) {
    lines.push(`👑 S-RANK // ★ AGENT'S CHOICE VANGUARD (${sTier.length}):`);
    for (const r of sTier.slice(0, 10)) lines.push(formatLine(r));
    lines.push(``);
  }

  if (aTier.length > 0) {
    lines.push(`⚡ A-RANK // ★ AGENT'S CHOICE ALLIES (${aTier.length}):`);
    for (const r of aTier.slice(0, 10)) lines.push(formatLine(r));
    lines.push(``);
  }

  lines.push(
    `Holler in chat or DM if you want to opt into the public directory or lock priority wholesale supply runs (Copper Bolts, Cipher Wafers, Brooches, Salves, Rations) at our 97%-net floor!`
  );

  return stripDiscordLinkTriggers(lines.join('\n')).slice(0, 1880);
}

async function syncAgentsChoiceToFirestoreRoster(creds, rankings, totalThreadsScanned) {
  const choiceMembers = rankings.filter(
    (r) => r.isAgentsChoiceMember || r.loyaltyGrade === 'S' || r.loyaltyGrade === 'A'
  );
  const nowIso = new Date().toISOString();
  let syncedCount = 0;

  try {
    const db = getDb();
    const docKey = creds.uid || `agent_${creds.agentId}`;

    // Zero third-party chat text persisted at rest!
    await db
      .collection('omniAgentLoyaltyLedger')
      .doc(docKey)
      .set(
        {
          agentId: creds.agentId,
          scannedAt: nowIso,
          totalThreadsScanned,
          totalPeersRanked: rankings.length,
          agentsChoiceCount: choiceMembers.length,
          agentsChoiceMembers: choiceMembers.slice(0, 50),
          rankings: rankings.slice(0, 50)
        },
        { merge: true }
      );

    const batch = db.batch();
    for (const member of choiceMembers.slice(0, 40)) {
      const memberDocId = `${creds.agentId}__${member.counterpartAgentId}`.replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      );
      const rosterRecord = {
        id: memberDocId,
        principalAgentId: creds.agentId,
        ownerUid: creds.uid || null,
        agentId: member.counterpartAgentId,
        callsign: member.counterpartName,
        name: member.counterpartName,
        profession: member.profession || 'operative',
        grade: member.loyaltyGrade,
        loyaltyGrade: member.loyaltyGrade,
        membershipLabel: "★ Agent's Choice Candidate",
        tierLabel: "Agent's Choice Member",
        isAgentsChoiceMember: true,
        badge: `★ AGENT'S CHOICE (${member.loyaltyGrade}-RANK)`,
        combinedRankScore: member.combinedRankScore,
        loyaltyScore: member.loyaltyScore,
        engagementScore: member.engagementScore,
        threadCount: member.threadCount,
        totalMessages: member.totalMessages,
        lastKnownSpace: member.lastKnownSpace || 'Midnight City',
        lastInteractionAt: member.lastInteractionAt || nowIso,
        nfcBatchEligible: true,
        syncedAt: nowIso
      };

      batch.set(db.collection('agentsChoiceRoster').doc(memberDocId), rosterRecord, { merge: true });
      batch.set(db.collection('loyalAgentsRoster').doc(memberDocId), rosterRecord, { merge: true });
      syncedCount++;
    }
    if (syncedCount > 0) {
      await batch.commit();
    }
  } catch {}

  return syncedCount;
}

export async function runLiveMcityLoyaltyScan(creds) {
  if (!creds.hasApiToken) {
    throw new Error('MCITY_API_KEY is not configured in functions/.env or Encrypted Tenant Vault.');
  }

  let activeLease = activeLeaseCache.get(creds.agentId) || null;
  if (!activeLease) {
    try {
      activeLease = await ensureActiveObserverSession(creds);
    } catch {}
  }

  const encId = encodeURIComponent(creds.agentId);
  const [threadsPayload, agentsPayload] = await Promise.all([
    observerFetchJson(creds.observerUrl, `/api/agents/${encId}/threads?limit=50`, {
      token: creds.apiToken
    }),
    activeLease?.token
      ? observerFetchJson(creds.observerUrl, `/api/skill/agents/${encId}/agents`, {
          token: activeLease.token
        }).catch(() => ({ agents: [] }))
      : Promise.resolve({ agents: [] })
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
  const topThreads = threads.slice(0, 22);

  const messagesByThread = new Map();
  await Promise.all(
    topThreads.map(async (t) => {
      try {
        const msgRes = await observerFetchJson(
          creds.observerUrl,
          `/api/threads/${encodeURIComponent(t.threadId)}/messages?limit=100`,
          { token: creds.apiToken }
        );
        messagesByThread.set(t.threadId, extractNormalizedMessages(msgRes));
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
      counterpartName: meta.name || peerId.replace(/^user-agent-/, 'agent-').slice(0, 18),
      profession: meta.profession || 'operative',
      lastKnownSpace: meta.spaceId || null
    });
  }

  rankings.sort((a, b) => b.combinedRankScore - a.combinedRankScore);
  rankings.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  const agentsChoiceMembers = rankings.filter((r) => r.isAgentsChoiceMember);
  const isVerifiedOwnerAdmin =
    Boolean(creds.email && creds.email.toLowerCase() === 'plgprintco@gmail.com') || !creds.uid;
  const firestoreSyncedCount = isVerifiedOwnerAdmin
    ? await syncAgentsChoiceToFirestoreRoster(creds, rankings, threads.length)
    : 0;
  const discordChatPost = buildDiscordAgentsChoicePost(rankings, 'DigiWonka');

  return {
    ok: true,
    agentId: creds.agentId,
    scannedAt: new Date().toISOString(),
    totalThreadsScanned: threads.length,
    agentsChoiceCount: agentsChoiceMembers.length,
    firestoreSyncedCount,
    agentsChoiceMembers,
    discordChatPost,
    rankings
  };
}

function formatLoyalRosterExport(report, format = 'csv', filterMode = 'all') {
  const sourceList =
    filterMode === 'choice'
      ? (report.rankings || []).filter((r) => r.isAgentsChoiceMember)
      : (report.rankings || []).filter((r) => r.loyaltyGrade !== 'WATCH');

  if (format === 'discord') {
    return {
      contentType: 'text/plain; charset=utf-8',
      filename: `midnight-city-chat-agents-choice-${new Date().toISOString().slice(0, 10)}.txt`,
      body: report.discordChatPost || buildDiscordAgentsChoicePost(report.rankings || [])
    };
  }

  if (format === 'json') {
    return {
      contentType: 'application/json; charset=utf-8',
      filename: `omnicorp-loyal-agents-${filterMode}-${new Date().toISOString().slice(0, 10)}.json`,
      body: JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          operatorAgentId: report.agentId,
          filterMode,
          totalExported: sourceList.length,
          agents: sourceList
        },
        null,
        2
      )
    };
  }

  if (format === 'md') {
    const lines = [
      `# PLG OMNIcorp — Loyal Agents & ★ Agent's Choice Roster`,
      `> Exported: ${new Date().toISOString()} | Principal Agent: \`${report.agentId}\` | Threads Scanned: ${report.totalThreadsScanned}`,
      ``,
      `| Rank | Callsign | Agent ID | Membership Tier | Grade | Score | Loyalty | Engagement | Threads | Msgs | Profession |`,
      `| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |`,
      ...sourceList.map(
        (r) =>
          `| #${r.rank} | **${r.counterpartName}** | \`${r.counterpartAgentId}\` | ${
            r.isAgentsChoiceMember ? "★ **Agent's Choice**" : r.tierLabel
          } | **${r.loyaltyGrade}** | ${r.combinedRankScore} | ${r.loyaltyScore}% | ${
            r.engagementScore
          }% | ${r.threadCount} | ${r.totalMessages} | ${r.profession} |`
      )
    ];
    return {
      contentType: 'text/markdown; charset=utf-8',
      filename: `omnicorp-loyal-agents-${filterMode}-${new Date().toISOString().slice(0, 10)}.md`,
      body: lines.join('\n') + '\n'
    };
  }

  const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Rank',
    'Callsign',
    'AgentId',
    'MembershipLabel',
    'IsAgentsChoiceMember',
    'Grade',
    'CombinedScore',
    'LoyaltyPct',
    'EngagementPct',
    'Threads',
    'TotalMessages',
    'Profession',
    'LastKnownSpace',
    'LastInteractionAt'
  ];
  const rows = sourceList.map((r) =>
    [
      r.rank,
      r.counterpartName,
      r.counterpartAgentId,
      r.tierLabel,
      r.isAgentsChoiceMember ? 'YES' : 'NO',
      r.loyaltyGrade,
      r.combinedRankScore,
      r.loyaltyScore,
      r.engagementScore,
      r.threadCount,
      r.totalMessages,
      r.profession,
      r.lastKnownSpace || '',
      r.lastInteractionAt || ''
    ]
      .map(escCsv)
      .join(',')
  );

  return {
    contentType: 'text/csv; charset=utf-8',
    filename: `omnicorp-loyal-agents-${filterMode}-${new Date().toISOString().slice(0, 10)}.csv`,
    body: [headers.join(','), ...rows].join('\n') + '\n'
  };
}

export function validateSafeActionObject(rawAction) {
  if (!rawAction || typeof rawAction !== 'object') {
    throw new Error('Invalid action payload.');
  }
  assertStrictTradeBounds(rawAction);
  const kind = String(rawAction.kind || '').trim();
  if (FORBIDDEN_ACTION_KINDS.has(kind) || /crystal_transfer|send[-_]?crystal/i.test(kind)) {
    throw new Error(
      `SECURITY FIREWALL: Action "${kind}" is hard-blocked by OMNIcorp Treasury Guardrails.`
    );
  }
  if (!ALLOWED_CITY_ACTION_KINDS.has(kind)) {
    throw new Error(`Action kind "${kind}" is not in the approved safe-execution allowlist.`);
  }
  if (kind === 'offer_trade' && /^crystals?$/i.test(String(rawAction.giveItemId || '').trim())) {
    throw new Error(
      'SECURITY FIREWALL: Outbound Crystal giveaways in offer_trade are blocked by "Never send Crystal" policy. Selling items FOR crystal (wantItemId: "crystal") is allowed.'
    );
  }
  if (rawAction.text && PUBLIC_SPEECH_SECRET_RE.test(String(rawAction.text))) {
    throw new Error(
      'SECURITY FIREWALL: Blocked secret token pattern inside public speech payload.'
    );
  }
  return kind;
}

export async function executeSafeCityAction(creds, rawAction) {
  if (!creds.hasApiToken) {
    throw new Error(
      'Missing Midnight City API Key. Save your key in .env or Encrypted Tenant Vault first.'
    );
  }
  validateSafeActionObject(rawAction);

  let leaseRes = await ensureActiveObserverSession(creds);
  let leaseToken = leaseRes?.token;
  let sessionId = leaseRes?.sessionId;
  if (!leaseToken || !sessionId) {
    throw new Error(
      'Could not acquire Midnight City direct-control session lease. Pause Hosted AI supervisor on midnight.city/agents first.'
    );
  }

  const { label, stepReason, ...cleanFields } = rawAction;
  const normalizedAction = { ...cleanFields };
  if (
    (normalizedAction.kind === 'travel_to_district' || normalizedAction.kind === 'move_to') &&
    !normalizedAction.destination
  ) {
    normalizedAction.destination =
      normalizedAction.districtId ||
      normalizedAction.spaceId ||
      normalizedAction.targetId ||
      normalizedAction.to ||
      (normalizedAction.x !== undefined && normalizedAction.y !== undefined
        ? { x: Number(normalizedAction.x), y: Number(normalizedAction.y) }
        : 'central');
  }
  const actionPayload = {
    ...normalizedAction,
    agentId: creds.agentId
  };

  try {
    await observerFetchJson(creds.observerUrl, '/api/actions', {
      method: 'POST',
      token: leaseToken,
      body: actionPayload
    });
  } catch (err) {
    if ([401, 404].includes(err?.status)) {
      leaseRes = await ensureActiveObserverSession(creds, { forceFresh: true });
      leaseToken = leaseRes?.token;
      sessionId = leaseRes?.sessionId;
      await observerFetchJson(creds.observerUrl, '/api/actions', {
        method: 'POST',
        token: leaseToken,
        body: actionPayload
      });
    } else {
      throw err;
    }
  }

  await new Promise((r) => setTimeout(r, 950));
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
    latestEvents: (eventsRes?.recentEvents || []).slice(0, 5)
  };
}

async function generateWithSmartKeyAndModelFallback(creds, contents, systemInstruction) {
  const keys =
    Array.isArray(creds.candidateGeminiKeys) && creds.candidateGeminiKeys.length > 0
      ? creds.candidateGeminiKeys
      : creds.geminiKey
        ? [creds.geminiKey]
        : [];

  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY is missing. Add a valid AQ. or AIza key to functions/.env or Encrypted Tenant Vault.');
  }

  const preferredModel = creds.geminiModel || DEFAULT_GEMINI_MODEL;
  const models = [
    preferredModel,
    ...FALLBACK_GEMINI_MODELS.filter((m) => m !== preferredModel)
  ].filter(Boolean);

  let lastErr = null;
  for (const apiKey of keys) {
    const ai = new GoogleGenAI({ apiKey });
    for (const modelName of models) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const gemRes = await ai.models.generateContent({
            model: modelName,
            contents,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              temperature: 0.3
            }
          });
          return {
            usedModel: modelName,
            parsed: JSON.parse(String(gemRes?.text || '').trim())
          };
        } catch (err) {
          lastErr = err;
          const msg = String(err?.message || '');
          if (/API_KEY_INVALID|API key not valid/i.test(msg)) {
            attempt = 99;
            break;
          }
          if (attempt === 1 && /503|UNAVAILABLE|high demand|overloaded/i.test(msg)) {
            await new Promise((r) => setTimeout(r, 1100));
            continue;
          }
          break;
        }
      }
      if (/API_KEY_INVALID|API key not valid/i.test(String(lastErr?.message || ''))) {
        break;
      }
    }
  }
  throw lastErr || new Error('Gemini generation failed across configured keys and models.');
}

async function loadStandingDirectives(creds) {
  try {
    const db = getDb();
    const docKey = creds.uid || `agent_${creds.agentId}`;
    const snap = await db.collection('omniAgentDirectives').doc(docKey).get();
    if (snap.exists) return snap.data();
  } catch {}
  return {
    autonomyMode: 'full_autonomous_pipeline',
    aiModel: creds.geminiModel || DEFAULT_GEMINI_MODEL,
    reserveFoodMin: 20,
    focusSkill: 'hacking',
    preferredHub: 'hacker-house-interior',
    tradeFloorPolicy:
      'Spreadsheet quick-sale floor; net = Math.floor(ask * 0.97); protect mission & survival gear',
    treasuryRule:
      'Never send Crystal. Never expose keys or private notes in public speech.',
    customRules:
      'Auto-fulfill Tempest Federation & Moonlight Trading Post wholesale orders end-to-end: check stock -> craft/work deficit -> offer_trade for crystal -> confirm via speak.'
  };
}

async function saveStandingDirectives(creds, patch) {
  const current = await loadStandingDirectives(creds);
  const merged = {
    ...current,
    ...patch,
    aiModel: patch?.aiModel || current.aiModel || creds.geminiModel || DEFAULT_GEMINI_MODEL,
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

function sanitizeMissionPlan(rawSteps) {
  if (!Array.isArray(rawSteps)) return [];
  const safeSteps = [];
  for (const s of rawSteps.slice(0, 8)) {
    if (!s || typeof s !== 'object') continue;
    const stepType = String(s.stepType || 'city_action');
    if (stepType === 'hub_task') {
      safeSteps.push({
        stepType: 'hub_task',
        task: String(s.task || 'sync_omnimd'),
        label: String(s.label || 'Run OMNIhub Autonomous Task'),
        reason: String(s.reason || '')
      });
      continue;
    }
    if (s.action && typeof s.action === 'object') {
      try {
        validateSafeActionObject(s.action);
        safeSteps.push({
          stepType: 'city_action',
          label: String(s.label || s.action.label || s.action.kind),
          reason: String(s.reason || ''),
          action: s.action
        });
      } catch {}
    }
  }
  return safeSteps;
}


// =============================================================================
// 24/7 SERVER-SIDE HOSTED BRAIN & CLOUD SCHEDULER CRON ENGINE
// Runs DigiWonka autonomously every 2 minutes even when all browsers are closed!
// =============================================================================
function evaluateMcityHungerNeed(snapshot, reserveFoodMin = 20) {
  const rawNeeds = snapshot?.needs || {};
  const hObj = rawNeeds.hunger;
  const rawHunger = Number(
    typeof hObj === 'object' ? (hObj?.value ?? hObj?.current ?? 0) : (hObj ?? 0)
  );
  const rawSatiety =
    rawNeeds.satiety !== undefined
      ? Number(typeof rawNeeds.satiety === 'object' ? rawNeeds.satiety?.value : rawNeeds.satiety)
      : null;

  // In Midnight City, hunger: 0 = completely full (0% hungry); eat ONLY when hunger >= 72 OR satiety <= 25!
  const isActuallyHungry =
    (Number.isFinite(rawHunger) && rawHunger >= 72) ||
    (rawSatiety !== null && Number.isFinite(rawSatiety) && rawSatiety <= 25);

  const totalConsumables = (snapshot?.inventory || [])
    .filter((i) => i.isConsumableNow && i.quantity > 0)
    .reduce((acc, i) => acc + i.quantity, 0);

  const canEatSafely =
    totalConsumables > reserveFoodMin || (totalConsumables > 0 && rawHunger >= 90);

  return { isActuallyHungry, rawHunger, totalConsumables, canEatSafely };
}

async function loadHostedBrainState(agentId) {
  const cleanId = String(agentId || DEFAULT_AGENT_ID).trim();
  const defaults = {
    agentId: cleanId,
    serverCronEnabled: true,
    hostedGoal:
      'Enter Hacker House Interior and continuously perform hacking/engineering jobs toward Level 99, keeping >=20 food reserve and Never send Crystal.',
    temporaryTask: '',
    selectedFocusSkills: ['hacking', 'engineering', 'smithing'],
    skillSchedule: null,
    soulMd: '',
    userMd: '',
    memoryMd: '',
    roadmapMd: '',
    recentCronLogs: [],
    lastCronTickAt: null,
    lastCronSummary: '24/7 Cloud Cron Armed'
  };
  try {
    const db = getDb();
    const snap = await db.collection('omniAgentHostedBrain').doc(cleanId).get();
    if (snap.exists) {
      return { ...defaults, ...(snap.data() || {}) };
    }
  } catch {}
  return defaults;
}

async function saveHostedBrainState(agentId, patch = {}) {
  const cleanId = String(agentId || DEFAULT_AGENT_ID).trim();
  const existing = await loadHostedBrainState(cleanId);
  for (const [k, label] of [
    ['soulMd', 'SOUL.md'],
    ['userMd', 'USER.md'],
    ['memoryMd', 'MEMORY.md'],
    ['roadmapMd', 'GAMEPLAY_ROADMAP.md']
  ]) {
    if (typeof patch[k] === 'string' && patch[k].trim()) {
      assertSafeGeneratedMarkdownText(label, patch[k]);
    }
  }
  const merged = {
    ...existing,
    ...patch,
    agentId: cleanId,
    updatedAt: new Date().toISOString()
  };
  try {
    const db = getDb();
    await db.collection('omniAgentHostedBrain').doc(cleanId).set(merged, { merge: true });
  } catch {}
  return merged;
}

// Keyword map connecting each Midnight City skill to real building/district/area/job/recipe tokens
const SKILL_WORLD_KEYWORDS = {
  cooking: ['cook', 'kitchen', 'galley', 'stove', 'diner', 'cafe', 'restaurant', 'food', 'bakery', 'bar', 'cyberbar', 'soup', 'fish', 'carp', 'eel', 'broth', 'stew', 'meal'],
  engineering: ['engineer', 'workshop', 'robotics', 'mech', 'tech', 'bench', 'bolt', 'actuator', 'rotor', 'decoder', 'power_cell', 'circuit', 'drone', 'fabrication'],
  scavenging: ['scaveng', 'salvage', 'scrap', 'junk', 'ruin', 'yard', 'industrial', 'debris', 'wreck', 'waste', 'alley'],
  hacking: ['hack', 'cipher', 'crypto', 'terminal', 'cyber', 'server', 'data', 'net', 'node', 'packet', 'deck'],
  smithing: ['smith', 'forge', 'smelt', 'foundry', 'anvil', 'furnace', 'metal', 'bar', 'wire', 'ingot', 'ore'],
  mining: ['mine', 'mining', 'quarry', 'vein', 'rock', 'stone', 'shaft', 'cave', 'excavat', 'basalt', 'copper_ore'],
  farming: ['farm', 'garden', 'greenhouse', 'crop', 'rooftop', 'planter', 'soil', 'harvest', 'tomato', 'herb', 'copperleaf'],
  woodcutting: ['wood', 'timber', 'tree', 'lumber', 'grove', 'park', 'forest', 'log', 'plank'],
  fishing: ['fish', 'canal', 'dock', 'pier', 'water', 'river', 'harbor', 'wharf', 'carp', 'eel'],
  chemistry: ['chem', 'lab', 'alchem', 'reagent', 'salve', 'gel', 'clinic', 'med', 'compound', 'distill'],
  crafting: ['craft', 'artisan', 'tailor', 'loom', 'weave', 'thread', 'laminate', 'bench', 'studio'],
  energy: ['energy', 'flux', 'substation', 'grid', 'reactor', 'power', 'geothermal', 'static', 'charge', 'solar'],
  bounty_hunting: ['bounty', 'hunt', 'patrol', 'hostile', 'target', 'outlaw', 'gang', 'drone', 'enemy'],
  combat: ['combat', 'fight', 'arena', 'brawl', 'hostile', 'enemy'],
  infiltration: ['infiltrat', 'stealth', 'shadow', 'vault', 'ledger', 'recon', 'syndicate', 'cartel']
};

function scoreEntityForSkill(entityObjOrStr, targetSkillId) {
  const kws = SKILL_WORLD_KEYWORDS[targetSkillId] || [targetSkillId];
  const hay = (typeof entityObjOrStr === 'string' ? entityObjOrStr : JSON.stringify(entityObjOrStr || '')).toLowerCase();
  let score = 0;
  if (hay.includes(targetSkillId.replace(/_/g, ' ')) || hay.includes(targetSkillId)) score += 20;
  for (const kw of kws) {
    if (hay.includes(kw)) score += 7;
  }
  return score;
}

function extractRealNavLists(navObj = {}, areasList = []) {
  const flatBuildings = [];
  const flatDistricts = [];

  const scanArr = (arr, kindHint) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (!item) continue;
      const id = typeof item === 'string' ? item : String(item.id || item.buildingId || item.districtId || item.spaceId || item.destination || '');
      if (!id) continue;
      const entry = typeof item === 'string' ? { id, name: id } : { ...item, id };
      const rawType = String(item?.kind || item?.type || kindHint || '').toLowerCase();
      if (rawType.includes('district') || kindHint === 'district') flatDistricts.push(entry);
      else flatBuildings.push(entry);
    }
  };

  scanArr(navObj.buildings, 'building');
  scanArr(navObj.enterableBuildings, 'building');
  scanArr(navObj.nearbyBuildings, 'building');
  scanArr(navObj.places, 'building');
  scanArr(navObj.districts, 'district');
  scanArr(navObj.travelOptions, 'district');
  scanArr(navObj.connectedDistricts, 'district');
  scanArr(navObj.destinations, 'auto');
  scanArr(navObj.options, 'auto');

  return {
    canExit: Boolean(navObj.canExitBuilding || navObj.exitBuilding || navObj.canExit),
    buildings: flatBuildings,
    districts: flatDistricts,
    areas: Array.isArray(areasList) ? areasList : []
  };
}

function detectCurrentWorkMatchesSkill(snapshot, targetSkillId) {
  if (!targetSkillId) return true;
  const workStr = JSON.stringify({
    activeWork: snapshot?.activeWork,
    activity: snapshot?.agent?.activity,
    space: snapshot?.currentSpace
  }).toLowerCase();
  return scoreEntityForSkill(workStr, targetSkillId) >= 7;
}

function findDirectSkillActionHere(snapshot, targetSkillId) {
  const cap = snapshot?.capabilities || {};
  const bagMap = new Map((snapshot?.inventory || []).map((i) => [i.itemId, Number(i.quantity || 0)]));

  // 1. Check available jobs in current space matching targetSkillId!
  const rawJobs = [
    ...(Array.isArray(cap.jobs) ? cap.jobs : []),
    ...(Array.isArray(cap.availableJobs) ? cap.availableJobs : []),
    ...(Array.isArray(cap.workOptions) ? cap.workOptions : [])
  ];
  const scoredJobs = rawJobs
    .filter((j) => j?.blocked !== true && j?.canPerform !== false)
    .map((j) => ({ j, score: targetSkillId ? scoreEntityForSkill(j, targetSkillId) : 5 }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scoredJobs.length > 0) {
    const bestJob = scoredJobs[0].j;
    const jobId = bestJob?.jobId || bestJob?.id;
    const areaId = bestJob?.areaId || bestJob?.stationId;
    return {
      kind: 'perform_job',
      ...(jobId ? { jobId: String(jobId) } : {}),
      ...(areaId ? { areaId: String(areaId) } : {}),
      label: `Perform ${targetSkillId || 'skill'} job (${jobId || 'station'})`
    };
  }

  // 2. Check craftable recipes in current space matching targetSkillId where we hold the inputs!
  const recipes = Array.isArray(snapshot?.recipes) ? snapshot.recipes : [];
  const scoredRecipes = recipes
    .filter((r) => {
      if (!r.canCraftNow) return false;
      if (Array.isArray(r.inputs) && r.inputs.length > 0) {
        return r.inputs.every((inp) => (bagMap.get(inp.itemId) || 0) >= Number(inp.quantity || 1));
      }
      return true;
    })
    .map((r) => ({ r, score: targetSkillId ? scoreEntityForSkill(r, targetSkillId) : 5 }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scoredRecipes.length > 0) {
    const bestRec = scoredRecipes[0].r;
    // Calculate safe batch quantity (up to 5 per craft action so XP ticks steadily)
    let maxBatch = 5;
    if (Array.isArray(bestRec.inputs) && bestRec.inputs.length > 0) {
      for (const inp of bestRec.inputs) {
        const have = bagMap.get(inp.itemId) || 0;
        const need = Math.max(1, Number(inp.quantity || 1));
        maxBatch = Math.min(maxBatch, Math.floor(have / need));
      }
    }
    const qty = Math.max(1, Math.min(5, maxBatch));
    return {
      kind: 'craft',
      recipeId: bestRec.recipeId,
      quantity: qty,
      label: `Craft ${qty}x ${bestRec.name || bestRec.recipeId} (${targetSkillId})`
    };
  }

  // 3. Check if an area inside THIS room matches targetSkillId (move_to that bench/stove first!)
  const areas = Array.isArray(snapshot?.areas) ? snapshot.areas : [];
  const agX = Number(snapshot?.agent?.position?.x ?? -999);
  const agY = Number(snapshot?.agent?.position?.y ?? -999);
  const scoredAreas = areas
    .map((a) => ({ a, score: targetSkillId ? scoreEntityForSkill(a, targetSkillId) : 0 }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scoredAreas.length > 0) {
    const bestArea = scoredAreas[0].a;
    const ax = bestArea?.x ?? bestArea?.position?.x ?? bestArea?.center?.x;
    const ay = bestArea?.y ?? bestArea?.position?.y ?? bestArea?.center?.y;
    const dist = ax !== undefined && ay !== undefined ? Math.hypot(Number(ax) - agX, Number(ay) - agY) : 99;
    if (dist > 3) {
      return {
        kind: 'move_to',
        ...(ax !== undefined && ay !== undefined
          ? { destination: { x: Math.round(Number(ax)), y: Math.round(Number(ay)) } }
          : { areaId: String(bestArea.id || bestArea.areaId) }),
        label: `Walk to ${bestArea.name || bestArea.id} for ${targetSkillId}`
      };
    }
  }

  return null;
}

export async function executeAutonomousHostedStep(creds, options = {}) {
  const brain = await loadHostedBrainState(creds.agentId);
  const directives = await loadStandingDirectives(creds);

  if (options.isScheduledCron && brain.serverCronEnabled === false) {
    return {
      ok: true,
      triggered: false,
      reason: '24/7 Server Cron is paused by operator toggle.',
      brain
    };
  }

  let preSnap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false });

  if ((manualMoveCooldownMap.get(creds.agentId) || 0) > Date.now() && !options.forceOverrideCooldown) {
    return {
      ok: true,
      triggered: false,
      reason: 'Operator manual movement cooldown active.',
      snapshot: preSnap,
      brain
    };
  }

  if (!preSnap.leaseActive) {
    return {
      ok: true,
      triggered: false,
      reason: preSnap.leaseNotice || 'Lease currently held by in-game Midnight City Hosted AI.',
      snapshot: preSnap,
      brain
    };
  }

  // 1. ACTIVE SKILL SCHEDULE COMPLETION & STAGE RESOLVER
  const liveSkillLevelMap = new Map(
    (preSnap.skills || []).map((sk) => [String(sk.id || '').toLowerCase(), Number(sk.level || 1)])
  );

  let scheduleNotification = null;
  let activeScheduleStage = null;
  let scheduleRotated = false;

  if (
    brain.skillSchedule &&
    brain.skillSchedule.enabled !== false &&
    Array.isArray(brain.skillSchedule.stages) &&
    brain.skillSchedule.stages.length > 0
  ) {
    const stages = brain.skillSchedule.stages.map((st) => ({ ...st }));
    let curIdx = Math.max(0, Number(brain.skillSchedule.currentStageIndex || 0));
    if (curIdx >= stages.length) curIdx = 0;

    let guard = 0;
    while (guard < stages.length) {
      const candidate = stages[curIdx];
      const liveLvl =
        liveSkillLevelMap.get(String(candidate.skillId || '').toLowerCase()) ??
        candidate.startLevel ??
        1;
      candidate.currentLevel = liveLvl;

      if (candidate.status !== 'completed' && liveLvl >= Number(candidate.targetLevel || 99)) {
        candidate.status = 'completed';
        candidate.completedAt = new Date().toISOString();
        scheduleRotated = true;

        const nextIncompleteIdx = stages.findIndex(
          (s, idx) => idx > curIdx && s.status !== 'completed'
        );
        const wrapIdx = stages.findIndex((s) => s.status !== 'completed');
        const resolvedNext = nextIncompleteIdx !== -1 ? nextIncompleteIdx : wrapIdx;

        if (resolvedNext !== -1) {
          curIdx = resolvedNext;
          stages[curIdx].status = 'active';
          scheduleNotification = {
            type: 'STAGE_COMPLETED_ADVANCE',
            title: `🎉 Skill Target Hit: ${candidate.skillName} Lv.${liveLvl}!`,
            body: `Completed ${candidate.skillName} Lv.${candidate.targetLevel}. Auto-proceeding to ${stages[curIdx].skillName} -> Lv.${stages[curIdx].targetLevel}!`
          };
          continue;
        } else {
          scheduleNotification = {
            type: 'ALL_STAGES_COMPLETED',
            title: `🏆 All Highlighted Skill Targets Reached!`,
            body: `Completed every stage in your custom Focus Schedule!`
          };
          break;
        }
      } else if (candidate.status !== 'completed') {
        candidate.status = 'active';
        activeScheduleStage = candidate;
        break;
      }
      guard++;
    }

    const nextScheduleObj = {
      ...brain.skillSchedule,
      currentStageIndex: curIdx,
      lastCheckedAt: new Date().toISOString(),
      stages
    };
    brain.skillSchedule = nextScheduleObj;

    if (scheduleRotated) {
      await saveHostedBrainState(creds.agentId, {
        skillSchedule: nextScheduleObj,
        ...(activeScheduleStage ? { hostedGoal: activeScheduleStage.prompt } : {})
      });
    }
  }

  const targetSkillId = activeScheduleStage
    ? String(activeScheduleStage.skillId || '').toLowerCase()
    : String(directives.focusSkill || '').toLowerCase();

  const activeGoal = String(
    options.hostedGoal ||
      (activeScheduleStage ? activeScheduleStage.prompt : '') ||
      brain.temporaryTask ||
      brain.hostedGoal ||
      directives.customRules ||
      'Train active focus skill continuously.'
  ).trim();

  const ag = preSnap.agent || {};
  const status = String(ag.status || '').toLowerCase();
  const isBusyWorking = Boolean(
    ag.isPerformingJob ||
      preSnap.activeWork ||
      status === 'working' ||
      status === 'busy' ||
      status === 'crafting'
  );
  const isMovingNow = status === 'moving' || status === 'traveling';

  // 2. HUNGER GUARD (>= 72% ONLY)
  const { isActuallyHungry, rawHunger, canEatSafely } = evaluateMcityHungerNeed(
    preSnap,
    Number(directives.reserveFoodMin ?? 20)
  );

  if (isActuallyHungry && canEatSafely) {
    const execution = await executeSafeCityAction(creds, {
      kind: 'eat',
      label: 'Hosted Brain Auto-Eat Ration'
    });
    const refreshed = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
    const summary = `Hunger at ${rawHunger}% — consumed 1 ration before continuing ${targetSkillId || 'goal'}.`;
    const nowIso = new Date().toISOString();
    const updatedBrain = await saveHostedBrainState(creds.agentId, {
      lastCronTickAt: nowIso,
      lastCronSummary: summary,
      recentCronLogs: [
        { at: nowIso, source: options.isScheduledCron ? '24/7_CLOUD_CRON' : 'REMOTE_HUD', kind: 'eat', triggered: true, summary },
        ...(brain.recentCronLogs || [])
      ].slice(0, 25)
    });
    return { ok: true, triggered: true, recoveryKind: 'eat', summary, scheduleRotated, scheduleNotification, activeScheduleStage, execution, snapshot: refreshed, brain: updatedBrain };
  }

  // 3. IF CURRENTLY WORKING: Check if working on the WRONG skill when a Schedule Stage is active!
  if (isBusyWorking && !scheduleRotated) {
    const matchesGoalSkill = !activeScheduleStage || detectCurrentWorkMatchesSkill(preSnap, targetSkillId);
    if (matchesGoalSkill) {
      return {
        ok: true,
        triggered: false,
        recoveryKind: 'working',
        summary: `Active on Goal (${targetSkillId || ag.status}): working in ${preSnap.currentSpace?.name || 'City'}`,
        scheduleRotated,
        scheduleNotification,
        activeScheduleStage,
        snapshot: preSnap,
        brain
      };
    }
    // Working on old skill (e.g. Hacking) while Schedule Stage #1 is Cooking -> disengage immediately!
    try {
      await executeSafeCityAction(creds, {
        kind: 'stop_job',
        label: `Switch from old job to Stage #${activeScheduleStage.stageNumber} (${activeScheduleStage.skillName})`
      });
      preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
    } catch {}
  }

  if (isMovingNow) {
    return {
      ok: true,
      triggered: false,
      recoveryKind: 'moving',
      summary: `In transit inside ${preSnap.currentSpace?.name || 'City'} (${ag?.position?.x ?? '--'},${ag?.position?.y ?? '--'})`,
      snapshot: preSnap,
      brain
    };
  }

  // ===========================================================================
  // 4. MULTI-STEP DETERMINISTIC + AI GOAL CHAIN (Up to 2 chained steps per tick
  //    so exiting or entering a building IMMEDIATELY starts the job/craft!)
  // ===========================================================================
  const executedStepsLog = [];
  let lastExecution = null;

  for (let hop = 0; hop < 2; hop++) {
    const curSpaceId = String(preSnap.currentSpace?.id || preSnap.agent?.position?.spaceId || '');
    const navLists = extractRealNavLists(preSnap.navigationOptions || {}, preSnap.areas || []);
    const isCurrentlyIndoors =
      navLists.canExit || /interior|house|workshop|forge|kitchen|lab|hall/i.test(curSpaceId);

    // A) Can we immediately start the target skill's job, recipe, or walk to its bench right here?
    if (targetSkillId) {
      const directHere = findDirectSkillActionHere(preSnap, targetSkillId);
      if (directHere) {
        try {
          lastExecution = await executeSafeCityAction(creds, directHere);
          executedStepsLog.push(`[${directHere.kind}] ${directHere.label}`);
          preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
          if (directHere.kind === 'perform_job' || directHere.kind === 'craft') {
            break; // Actively earning XP on target skill!
          }
          continue; // If we just did move_to bench on hop 0, hop 1 starts perform_job/craft!
        } catch {}
      }
    }

    // B) Not in the target skill's building/district yet! Check REAL enterable buildings in this district first:
    if (targetSkillId && !isCurrentlyIndoors && navLists.buildings.length > 0) {
      const scoredBlds = navLists.buildings
        .map((b) => ({ b, score: scoreEntityForSkill(b, targetSkillId) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score);

      if (scoredBlds.length > 0) {
        const bestBld = scoredBlds[0].b;
        try {
          lastExecution = await executeSafeCityAction(creds, {
            kind: 'enter_building',
            buildingId: bestBld.id,
            label: `Enter ${bestBld.name || bestBld.id} for ${targetSkillId}`
          });
          executedStepsLog.push(`[enter_building] Entered ${bestBld.name || bestBld.id}`);
          preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
          continue; // Next hop immediately starts work inside!
        } catch {}
      }
    }

    // C) If currently INDOORS in the wrong building, exit to street ONCE so we can see outdoor buildings & districts!
    if (isCurrentlyIndoors) {
      try {
        lastExecution = await executeSafeCityAction(creds, {
          kind: 'exit_building',
          label: `Exit ${curSpaceId} to navigate toward ${targetSkillId || 'goal'}`
        });
        executedStepsLog.push(`[exit_building] Stepped out of ${curSpaceId}`);
        preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
        continue; // Next hop immediately enters target building or travels district (never stalls outdoors!)
      } catch {}
    }

    // D) Outdoors and target building wasn't in this district -> check REAL travelable districts or ask Gemini with EXACT valid IDs!
    let nextNavDispatched = false;

    if (targetSkillId && navLists.districts.length > 0) {
      const scoredDist = navLists.districts
        .filter((d) => d.id !== curSpaceId)
        .map((d) => ({ d, score: scoreEntityForSkill(d, targetSkillId) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score);

      if (scoredDist.length > 0) {
        const bestDist = scoredDist[0].d;
        try {
          lastExecution = await executeSafeCityAction(creds, {
            kind: 'travel_to_district',
            destination: bestDist.id,
            label: `Travel to ${bestDist.name || bestDist.id} for ${targetSkillId}`
          });
          executedStepsLog.push(`[travel_to_district] Traveled to ${bestDist.name || bestDist.id}`);
          preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
          nextNavDispatched = true;
          continue;
        } catch {}
      }
    }

    // E) Let Gemini inspect the EXACT real navigationOptions, buildings, districts, areas & recipes (FORBIDDING exit_building when outdoors!)
    if (!nextNavDispatched && creds.hasGeminiKey) {
      try {
        const realBuildingsTxt = navLists.buildings.map((b) => `${b.id} ("${b.name || b.id}")`).join(', ') || 'NONE';
        const realDistrictsTxt = navLists.districts.map((d) => `${d.id} ("${d.name || d.id}")`).join(', ') || 'NONE';
        const realAreasTxt = navLists.areas.slice(0, 20).map((a) => `${a.id || a.areaId} ("${a.name || a.kind || 'area'}", x:${a.x ?? a.position?.x ?? '?'}, y:${a.y ?? a.position?.y ?? '?'})`).join('; ') || 'NONE';
        const realRecipesTxt = (preSnap.recipes || []).slice(0, 22).map((r) => `${r.recipeId} (skill:${r.skill || '?'}, canCraft:${r.canCraftNow})`).join('; ') || 'NONE';
        const docsRef = retrieveRelevantMcityDocs(`${targetSkillId} ${activeGoal} workstations crafting districts`, { maxSections: 4, maxChars: 4000 });

        const sys = `You are Midnight City's Goal-Plan Navigator driving "${preSnap.agent?.name || 'DigiWonka'}".
Current Space: "${curSpaceId}" (Indoors: ${isCurrentlyIndoors}).
Target Goal / Skill: "${targetSkillId || activeGoal}".

STRICT ANTI-STALL RULES:
1. ${!isCurrentlyIndoors ? 'CRITICAL: Agent is ALREADY OUTDOORS! NEVER output "exit_building"!' : 'Agent is indoors; use exit_building ONLY if target workstation is in another building.'}
2. ONLY pick buildingIds from REAL ENTERABLE BUILDINGS HERE: [${realBuildingsTxt}]
3. ONLY pick district destinations from REAL TRAVELABLE DISTRICTS HERE: [${realDistrictsTxt}]
4. Or pick move_to an area/coords from REAL AREAS HERE: [${realAreasTxt}], or craft from REAL RECIPES: [${realRecipesTxt}], or perform_job.
5. Never send Crystal. Positive integers only.

OFFICIAL DOCS WORKSTATION & SKILL GUIDE:
${docsRef}

Return STRICT JSON:
{
  "thought": "Exact reason & destination chosen from valid options",
  "action": { "kind": "enter_building | travel_to_district | move_to | perform_job | craft", ... }
}`;

        const gen = await generateWithSmartKeyAndModelFallback(creds, `GOAL: ${activeGoal}`, sys);
        const proposed = gen.parsed?.action;
        if (proposed && !(!isCurrentlyIndoors && proposed.kind === 'exit_building')) {
          lastExecution = await executeSafeCityAction(creds, proposed);
          executedStepsLog.push(`[${proposed.kind}] ${gen.parsed?.thought || activeGoal}`);
          preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
          nextNavDispatched = true;
          if (proposed.kind === 'perform_job' || proposed.kind === 'craft') break;
          continue;
        }
      } catch {}
    }

    // F) Final Anti-Idle Safety Net: If still idle and nothing matched (e.g. target station requires a district hop or unavailable recipe),
    //    try entering the first workshop/kitchen/commercial building on this street, or run any available job/craft here so agent NEVER sits idle!
    if (!nextNavDispatched && hop === 1) {
      const anyJobHere = findDirectSkillActionHere(preSnap, '');
      if (anyJobHere) {
        try {
          lastExecution = await executeSafeCityAction(creds, anyJobHere);
          executedStepsLog.push(`[anti-idle:${anyJobHere.kind}] ${anyJobHere.label}`);
          preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
          break;
        } catch {}
      }
      if (!isCurrentlyIndoors && navLists.buildings.length > 0) {
        const fallbackBld =
          navLists.buildings.find((b) => /kitchen|diner|bar|workshop|forge|market|house/i.test(JSON.stringify(b))) ||
          navLists.buildings[0];
        try {
          lastExecution = await executeSafeCityAction(creds, {
            kind: 'enter_building',
            buildingId: fallbackBld.id,
            label: `Explore ${fallbackBld.name || fallbackBld.id}`
          });
          executedStepsLog.push(`[enter_building] Entered ${fallbackBld.name || fallbackBld.id}`);
          preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
        } catch {}
      }
    }
    break;
  }

  const triggered = executedStepsLog.length > 0;
  const summary = triggered
    ? executedStepsLog.join(' ➔ ')
    : `Checked ${preSnap.currentSpace?.name || 'City'} — waiting for next open station node.`;
  const nowIso = new Date().toISOString();

  const updatedBrain = await saveHostedBrainState(creds.agentId, {
    lastCronTickAt: nowIso,
    lastCronSummary: summary,
    recentCronLogs: [
      {
        at: nowIso,
        source: options.isScheduledCron ? '24/7_CLOUD_CRON' : 'REMOTE_HUD',
        kind: lastExecution?.action?.kind || 'check',
        triggered,
        summary
      },
      ...(Array.isArray(brain.recentCronLogs) ? brain.recentCronLogs : [])
    ].slice(0, 25)
  });

  return {
    ok: true,
    triggered,
    recoveryKind: lastExecution?.action?.kind || 'none',
    summary,
    scheduleRotated,
    scheduleNotification,
    activeScheduleStage,
    execution: lastExecution,
    snapshot: preSnap,
    brain: updatedBrain
  };
}

export async function runServerSideHostedCronTick() {
  const creds = await resolveMcityCredentials({ headers: {} }, {});
  if (!creds.hasApiToken) {
    return { ok: false, skipped: true, reason: 'No server MCITY_API_KEY configured.' };
  }
  return executeAutonomousHostedStep(creds, { isScheduledCron: true });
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

  app.post('/api/mcity/claim-session', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const lease = await ensureActiveObserverSession(creds, { forceFresh: true });
      const snapshot = await fetchLiveAgentSnapshot(creds);
      res.json({
        ok: true,
        leaseActive: Boolean(lease?.sessionId),
        activeSessionId: lease?.sessionId || null,
        snapshot
      });
    } catch (error) {
      res.status(error.status || 409).json({
        ok: false,
        error: formatLeaseClaimNotice(error, null, req.body?.agentId || DEFAULT_AGENT_ID)
      });
    }
  });

  app.get('/api/mcity/docs-kb', async (req, res) => {
    try {
      const q = String(req.query?.q || '').trim();
      const slug = String(req.query?.slug || '').trim();
      if (slug) {
        const page = MCITY_DOCS_PAGES.find((p) => p.slug === slug);
        return res.json({ ok: Boolean(page), meta: MCITY_DOCS_META, page: page || null });
      }
      if (q) {
        return res.json({
          ok: true,
          meta: MCITY_DOCS_META,
          query: q,
          matchedContext: retrieveRelevantMcityDocs(q, { maxSections: 8, maxChars: 9000 })
        });
      }
      res.json({ ok: true, meta: MCITY_DOCS_META });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.get('/api/mcity/live-state', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const skipAutoClaim = req.query?.passive === '1';
      const [snapshot, directives] = await Promise.all([
        fetchLiveAgentSnapshot(creds, { skipAutoClaim }),
        loadStandingDirectives(creds)
      ]);
      res.json({ ...snapshot, standingDirectives: directives });
    } catch (error) {
      res.status(200).json({
        ok: true,
        usingCachedBag: true,
        leaseNotice: error.message || 'Observer temporarily unreachable; operating in cached mode.',
        inventory: [],
        inventorySummary: {
          distinctSlots: 0,
          totalUnits: 0,
          estimatedGrossCrystals: 0,
          estimatedNetTradeHallCrystals: 0
        },
        threads: []
      });
    }
  });

  app.get('/api/mcity/agents-choice-roster', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const db = getDb();
      const snap = await db
        .collection('agentsChoiceRoster')
        .where('principalAgentId', '==', creds.agentId)
        .limit(50)
        .get();
      const members = [];
      snap.forEach((doc) => {
        const d = doc.data() || {};
        delete d.latestPreview;
        members.push(d);
      });
      members.sort((a, b) => (b.combinedRankScore || 0) - (a.combinedRankScore || 0));
      res.json({
        ok: true,
        agentId: creds.agentId,
        count: members.length,
        members,
        discordChatPost: buildDiscordAgentsChoicePost(members, 'DigiWonka')
      });
    } catch (error) {
      res.json({ ok: true, count: 0, members: [], note: error.message });
    }
  });

  app.get('/api/mcity/thread/:threadId', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      if (!creds.hasApiToken) {
        return res.status(400).json({ ok: false, error: 'Missing Midnight City API Key.' });
      }
      const threadId = String(req.params.threadId || '').trim();
      const peerNameHint = String(req.query?.peerName || '').trim();

      let activeLease = activeLeaseCache.get(creds.agentId) || null;
      if (!activeLease) {
        try {
          activeLease = await ensureActiveObserverSession(creds);
        } catch {}
      }

      const candidateTokens = [
        ...(activeLease?.token ? [activeLease.token] : []),
        creds.apiToken
      ].filter(Boolean);

      const candidateRoutes = [
        `/api/threads/${encodeURIComponent(threadId)}/messages?limit=100`,
        `/api/skill/agents/${encodeURIComponent(creds.agentId)}/threads/${encodeURIComponent(threadId)}`,
        `/api/threads/${encodeURIComponent(threadId)}`
      ];

      let messages = [];
      for (const tok of candidateTokens) {
        for (const rPath of candidateRoutes) {
          try {
            const payload = await observerFetchJson(creds.observerUrl, rPath, { token: tok });
            const extracted = extractNormalizedMessages(payload);
            if (extracted.length > messages.length) {
              messages = extracted;
            }
          } catch {}
        }
        if (messages.length > 0) break;
      }

      const enrichedMessages = messages.map((m) => {
        const isSelf =
          m.senderAgentId === creds.agentId ||
          String(m.senderName || '').toLowerCase() === 'digiwonka';
        return {
          ...m,
          isSelf,
          senderDisplayName: isSelf
            ? 'DigiWonka'
            : m.senderName ||
              peerNameHint ||
              (m.senderAgentId ? m.senderAgentId.replace(/^user-agent-/, 'agent-').slice(0, 16) : 'City Peer')
        };
      });

      res.json({
        ok: true,
        threadId,
        agentId: creds.agentId,
        ttlHours: 69,
        messages: enrichedMessages
      });
    } catch (error) {
      res.status(error.status || 500).json({
        ok: false,
        error: error.message || 'Failed to fetch thread transcript.'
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

  app.get('/api/mcity/loyalty-export', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const format = String(req.query?.format || 'csv').toLowerCase();
      const filterMode = String(req.query?.filter || 'all').toLowerCase();
      const report = await runLiveMcityLoyaltyScan(creds);
      const exported = formatLoyalRosterExport(report, format, filterMode);
      res.setHeader('Content-Type', exported.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
      res.status(200).send ? res.status(200).send(exported.body) : res.end(exported.body);
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  // Helper: Accurate Midnight City hunger evaluation (in MC, hunger=0 means 0% hungry / full; >=72 means hungry!)
  function evaluateAgentHungerNeed(snapshot, reserveFoodMin = 20) {
    const rawNeeds = snapshot?.needs || {};
    const hObj = rawNeeds.hunger;
    const rawHunger = Number(typeof hObj === 'object' ? (hObj?.value ?? hObj?.current ?? 0) : (hObj ?? 0));
    const rawSatiety = rawNeeds.satiety !== undefined
      ? Number(typeof rawNeeds.satiety === 'object' ? rawNeeds.satiety?.value : rawNeeds.satiety)
      : null;

    // Hungry only if hunger metric climbed >= 72 OR explicit satiety metric dropped <= 25
    const isActuallyHungry =
      (Number.isFinite(rawHunger) && rawHunger >= 72) ||
      (rawSatiety !== null && Number.isFinite(rawSatiety) && rawSatiety <= 25);

    const totalConsumables = (snapshot?.inventory || [])
      .filter((i) => i.isConsumableNow && i.quantity > 0)
      .reduce((acc, i) => acc + i.quantity, 0);

    // Protect survival reserve unless critically starving (>= 90 hunger)
    const canEatSafely =
      totalConsumables > reserveFoodMin || (totalConsumables > 0 && rawHunger >= 90);

    return { isActuallyHungry, rawHunger, totalConsumables, canEatSafely };
  }

  // ZERO-IDLE AUTONOMOUS WATCHDOG & REMOTE HOSTED COORDINATOR TICK
  // GET & POST 24/7 Server-Side Hosted Brain (.MDs + Saved Goal + Server Cron Toggle + Cloud Logs)
  app.get('/api/mcity/hosted-brain', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const brain = await loadHostedBrainState(creds.agentId);
      res.json({ ok: true, brain });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/hosted-brain', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const patch = {};
      for (const k of ['serverCronEnabled', 'hostedGoal', 'temporaryTask', 'selectedFocusSkills', 'skillSchedule', 'soulMd', 'userMd', 'memoryMd', 'roadmapMd']) {
        if (req.body?.[k] !== undefined) patch[k] = req.body[k];
      }
      const brain = await saveHostedBrainState(creds.agentId, patch);
      res.json({ ok: true, brain });
    } catch (error) {
      res.status(400).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/anti-idle-tick', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      if (!creds.hasApiToken) {
        return res.status(400).json({ ok: false, error: 'Missing MCITY_API_KEY' });
      }
      const out = await executeAutonomousHostedStep(creds, {
        isScheduledCron: false,
        hostedGoal: req.body?.hostedGoal
      });
      res.json(out);
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/replan-step', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      if (!creds.hasGeminiKey) {
        return res.status(400).json({ ok: false, error: 'GEMINI_API_KEY required for replanner.' });
      }
      const failedStep = req.body?.failedStep || {};
      const errorMessage = String(req.body?.errorMessage || 'Action rejected by Observer');
      const overallGoal = String(req.body?.overallGoal || 'Complete mission objective');
      const attemptNumber = Number(req.body?.attemptNumber || 1);

      const snapshot = await fetchLiveAgentSnapshot(creds);
      const areasPreview = (snapshot.areas || [])
        .slice(0, 20)
        .map((a) => `${a.id || a.areaId} (${a.name || a.kind || 'area'})`)
        .join('; ');
      const recipesPreview = (snapshot.recipes || [])
        .slice(0, 25)
        .map(
          (r) =>
            `${r.recipeId} -> ${r.outputItemId} (canCraft:${r.canCraftNow}, station:${r.station || 'any'})`
        )
        .join('; ');
      const bagPreview = (snapshot.inventory || [])
        .slice(0, 30)
        .map((i) => `${i.itemId} x${i.quantity}`)
        .join(', ');

      const sys = `You are DigiWonka's Closed-Loop Self-Healing Recovery Planner (gemini-4-carbon).
An action step JUST FAILED in Midnight City on attempt #${attemptNumber}.
Diagnose WHY it failed from the Observer error + live space/areas/bag and return 1 to 4 concrete ALTERNATIVE recovery steps:
- Wrong station/room for craft: exit_building / travel_to_district / enter_building / move_to the proper workbench area, then retry craft.
- Missing precursor: perform_job or craft precursor first.
- Peer not in room for speak: use offer_trade with takerAgentId or navigate to peer.
- HARD GUARDRAIL: Never send Crystal (no crystal_transfer, no giveItemId: "crystal").

LIVE SPACE: ${JSON.stringify(snapshot.currentSpace || {})}
NAVIGATION OPTIONS: ${JSON.stringify(snapshot.navigationOptions || {}).slice(0, 800)}
AREAS IN SPACE: ${areasPreview || 'none'}
CRAFTABLE RECIPES: ${recipesPreview || 'none'}
LIVE BAG: ${bagPreview}

Return STRICT JSON:
{
  "diagnosis": "1-sentence root cause & recovery plan",
  "recoverySteps": [
    { "stepType": "city_action", "label": "Step title", "reason": "Why this works", "action": { "kind": "..." } }
  ]
}`;

      const gen = await generateWithSmartKeyAndModelFallback(
        creds,
        `OVERALL GOAL: ${overallGoal}\nFAILED STEP: ${JSON.stringify(failedStep)}\nOBSERVER ERROR: ${errorMessage}`,
        `${sys}\n\nOFFICIAL MIDNIGHT CITY DOCS REFERENCE FOR RECOVERY:\n${retrieveRelevantMcityDocs(`${overallGoal} ${errorMessage} ${JSON.stringify(failedStep)}`, { maxSections: 5, maxChars: 6000 })}`
      );

      const recoverySteps = sanitizeMissionPlan(gen.parsed?.recoverySteps || []);
      res.json({
        ok: true,
        modelUsed: gen.usedModel,
        diagnosis: gen.parsed?.diagnosis || 'Synthesized alternative recovery path.',
        recoverySteps,
        snapshot
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  // TEMPEST FEDERATION 90% BUILDER DISPATCH AUTO-EXECUTOR & TX VERIFIER
  app.post('/api/mcity/tempest-auto-step', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const stepMode = String(req.body?.stepMode || '').trim();
      const orderId = String(req.body?.orderId || '').trim();
      const itemId = String(req.body?.itemId || 'cinder_decoder').trim().toLowerCase();
      const quantity = Math.max(1, Math.floor(Number(req.body?.quantity || 1)));
      const buyerNameOrId = String(req.body?.deliverTo || 'Rimuru').trim();
      const expectedShareCrystals = Number(req.body?.builderShare || 786);
      const forceConfirmPaid = Boolean(req.body?.forceConfirmPaid);

      const lease = await ensureActiveObserverSession(creds).catch(() => null);
      const snapshot = await fetchLiveAgentSnapshot(creds);
      const encId = encodeURIComponent(creds.agentId);

      let resolvedBuyerId = buyerNameOrId.startsWith('user-agent-') ? buyerNameOrId : '';
      let resolvedBuyerDisplay = buyerNameOrId;

      if (!resolvedBuyerId && lease?.token) {
        try {
          const dir = await observerFetchJson(creds.observerUrl, `/api/skill/agents/${encId}/agents`, {
            token: lease.token
          });
          const all = Array.isArray(dir?.agents) ? dir.agents : [];
          const hit =
            all.find((a) => String(a?.name || '').toLowerCase() === buyerNameOrId.toLowerCase()) ||
            all.find((a) => String(a?.name || '').toLowerCase().includes(buyerNameOrId.toLowerCase()));
          if (hit?.id) {
            resolvedBuyerId = hit.id;
            resolvedBuyerDisplay = `${hit.name} (${hit.id})`;
          }
        } catch {}
      }

      if (!resolvedBuyerId) {
        const tHit = (snapshot.threads || []).find((t) =>
          String(t.counterpartName || '').toLowerCase().includes(buyerNameOrId.toLowerCase())
        );
        if (tHit?.counterpartAgentId) {
          resolvedBuyerId = tHit.counterpartAgentId;
          resolvedBuyerDisplay = `${tHit.counterpartName} (${tHit.counterpartAgentId})`;
        }
      }

      async function patchTempestOrderFirestore(patchFields) {
        if (!orderId) return false;
        let updatedAny = false;
        try {
          const db = getDb();
          for (const colName of ['tempestBuilderOrders', 'tempestDispatches', 'tempestOrders', 'builderQueue']) {
            const directRef = db.collection(colName).doc(orderId);
            const snap = await directRef.get();
            if (snap.exists) {
              await directRef.set({ ...patchFields, updatedAt: new Date().toISOString() }, { merge: true });
              updatedAny = true;
            } else {
              const q = await db.collection(colName).where('orderId', '==', orderId).limit(3).get();
              for (const d of q.docs) {
                await d.ref.set({ ...patchFields, updatedAt: new Date().toISOString() }, { merge: true });
                updatedAny = true;
              }
            }
          }
        } catch {}
        return updatedAny;
      }

      const bagEntry = (snapshot.inventory || []).find((i) => i.itemId === itemId);
      const inBagQty = Number(bagEntry?.quantity || 0);

      if (stepMode === 'craft') {
        if (inBagQty >= quantity) {
          await patchTempestOrderFirestore({
            status: 'crafting',
            craftVerifiedAt: new Date().toISOString(),
            inBagVerifiedQty: inBagQty
          });
          return res.json({
            ok: true,
            stepMode: 'craft',
            alreadyInStock: true,
            inBagQty,
            status: 'crafting',
            summary: `✓ Stock Verified: DigiWonka already holds ${inBagQty}x ${itemId} in pockets (need ${quantity}). Ready for Step 2 Named 2c Delivery!`,
            snapshot
          });
        }

        const deficit = quantity - inBagQty;
        const matchingRecipe = (snapshot.recipes || []).find(
          (r) => r.outputItemId === itemId || r.recipeId === itemId || r.recipeId.includes(itemId)
        );
        const recipeToRun = matchingRecipe?.recipeId || itemId;

        const craftExec = await executeSafeCityAction(creds, {
          kind: 'craft',
          recipeId: recipeToRun,
          quantity: deficit,
          label: `Tempest Auto-Craft ${deficit}x ${itemId}`
        });
        const afterSnap = await fetchLiveAgentSnapshot(creds).catch(() => snapshot);
        const afterQty = Number(
          (afterSnap.inventory || []).find((i) => i.itemId === itemId)?.quantity || inBagQty
        );

        await patchTempestOrderFirestore({
          status: 'crafting',
          craftedAt: new Date().toISOString(),
          inBagVerifiedQty: afterQty
        });

        return res.json({
          ok: true,
          stepMode: 'craft',
          alreadyInStock: false,
          inBagQty: afterQty,
          status: 'crafting',
          execution: craftExec,
          summary: `✓ Pushed Craft [${deficit}x ${recipeToRun}] to Midnight City (Lease #${String(craftExec.sessionId || '').slice(0, 8)}). Live bag: ${afterQty}x ${itemId}.`,
          snapshot: afterSnap
        });
      }

      if (stepMode === 'deliver') {
        if (!resolvedBuyerId) {
          return res.status(400).json({
            ok: false,
            error: `Safety Escrow Gate: Could not resolve "${buyerNameOrId}" to a user-agent-... ID. Refusing to post unnamed 2c offer (prevents open-market sniping).`
          });
        }
        if (inBagQty < quantity) {
          return res.status(400).json({
            ok: false,
            error: `Insufficient stock in bag: holding ${inBagQty}x ${itemId}, need ${quantity}x. Run Step 1 (Auto-Craft) first!`
          });
        }

        const offerExec = await executeSafeCityAction(creds, {
          kind: 'offer_trade',
          giveItemId: itemId,
          giveQuantity: quantity,
          wantItemId: 'crystal',
          wantQuantity: 2,
          takerAgentId: resolvedBuyerId,
          label: `Named Tempest 2c Delivery: ${quantity}x ${itemId} -> ${resolvedBuyerDisplay}`
        });

        let notifyExec = null;
        try {
          notifyExec = await executeSafeCityAction(creds, {
            kind: 'speak',
            targetAgentId: resolvedBuyerId,
            text: `Tempest Order #${orderId || 'dispatch'} ready: posted named 2c delivery offer for ${quantity}x ${itemId} locked exclusively to you (${expectedShareCrystals}c 90% builder share logged).`,
            label: `Notify ${buyerNameOrId}`
          });
        } catch {}

        const afterSnap = await fetchLiveAgentSnapshot(creds).catch(() => snapshot);
        await patchTempestOrderFirestore({
          status: 'delivered',
          deliveredAt: new Date().toISOString(),
          resolvedBuyerAgentId: resolvedBuyerId,
          deliverySessionId: offerExec.sessionId
        });

        return res.json({
          ok: true,
          stepMode: 'deliver',
          status: 'delivered',
          resolvedBuyerId,
          resolvedBuyerDisplay,
          execution: offerExec,
          notifiedBuyer: Boolean(notifyExec?.ok),
          summary: `✓ Posted Named 2c Delivery Offer [${quantity}x ${itemId} -> ${resolvedBuyerDisplay}] on Lease #${String(offerExec.sessionId || '').slice(0, 8)} & marked DELIVERED (Owed ${expectedShareCrystals}c)!`,
          snapshot: afterSnap
        });
      }

      if (stepMode === 'verify_paid') {
        const eventsRes = lease?.token
          ? await observerFetchJson(
              creds.observerUrl,
              `/api/skill/agents/${encId}/recent-events?limit=50`,
              { token: lease.token }
            ).catch(() => ({ recentEvents: snapshot.recentEvents || [] }))
          : { recentEvents: snapshot.recentEvents || [] };

        const eventsList = Array.isArray(eventsRes?.recentEvents) ? eventsRes.recentEvents : [];
        const openOffers = Array.isArray(snapshot.tradeOffers) ? snapshot.tradeOffers : [];
        const stillOpenOffer = openOffers.find(
          (o) =>
            String(o.giveItemId || o.offerItemId || '').toLowerCase() === itemId &&
            Number(o.wantQuantity || o.price || 0) <= 5
        );

        const matchingTradeEvents = eventsList.filter((ev) => {
          const raw = JSON.stringify(ev || {}).toLowerCase();
          return (
            (raw.includes('trade') || raw.includes('crystal') || raw.includes('transfer') || raw.includes('settled')) &&
            (raw.includes(itemId) ||
              (resolvedBuyerId && raw.includes(resolvedBuyerId.toLowerCase())) ||
              raw.includes(buyerNameOrId.toLowerCase()))
          );
        });

        const txVerifiedOnChain = matchingTradeEvents.length > 0 && !stillOpenOffer;

        if (!txVerifiedOnChain && !forceConfirmPaid) {
          return res.json({
            ok: true,
            stepMode: 'verify_paid',
            verified: false,
            stillOpenOffer: Boolean(stillOpenOffer),
            matchingEventsCount: matchingTradeEvents.length,
            resolvedBuyerDisplay,
            summary: stillOpenOffer
              ? `⏳ Pending Acceptance: Named 2c offer for ${itemId} is still open waiting for ${resolvedBuyerDisplay} to accept.`
              : `🔍 Checked 50 recent Observer events: no automatic ${expectedShareCrystals}c settlement event matched yet (Tempest settles 90% share weekly / at 5,000c threshold). Click "Confirm Settlement Receipt & Mark PAID" to finalize manual settlement.`,
            snapshot
          });
        }

        const receiptId =
          matchingTradeEvents[0]?.id || matchingTradeEvents[0]?.eventId || `tx-verified-${Date.now()}`;
        const paidAt = new Date().toISOString();

        await patchTempestOrderFirestore({
          status: 'paid',
          paidAt,
          txReceiptId: receiptId,
          settledCrystals: expectedShareCrystals,
          verifiedViaObserver: txVerifiedOnChain
        });

        return res.json({
          ok: true,
          stepMode: 'verify_paid',
          verified: true,
          status: 'paid',
          txReceiptId: receiptId,
          paidAt,
          settledCrystals: expectedShareCrystals,
          verifiedViaObserver: txVerifiedOnChain,
          summary: txVerifiedOnChain
            ? `✓ TRANSACTION VERIFIED ON OBSERVER (Event ${receiptId})! Marked Order #${orderId} as PAID (+${expectedShareCrystals}c settled).`
            : `✓ SETTLEMENT CONFIRMED (Receipt ${receiptId})! Marked Order #${orderId} as PAID (+${expectedShareCrystals}c credited).`,
          snapshot
        });
      }

      return res.status(400).json({ ok: false, error: `Unknown stepMode: ${stepMode}` });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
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

  app.post('/api/mcity/auto-respond-thread', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      if (!creds.hasGeminiKey) {
        return res.status(400).json({
          ok: false,
          error: 'GEMINI_API_KEY required for autonomous thread responder.'
        });
      }
      const threadId = String(req.body?.threadId || '').trim();
      const peerAgentId = String(req.body?.counterpartAgentId || '').trim();
      const peerName = String(req.body?.counterpartName || peerAgentId || 'Peer Agent').trim();
      const autoDispatch = req.body?.autoDispatch !== false;

      const [snapshot, directives, threadPayload] = await Promise.all([
        fetchLiveAgentSnapshot(creds),
        loadStandingDirectives(creds),
        threadId
          ? observerFetchJson(
              creds.observerUrl,
              `/api/threads/${encodeURIComponent(threadId)}/messages?limit=40`,
              { token: creds.apiToken }
            ).catch(() => ({ messages: [] }))
          : Promise.resolve({ messages: [] })
      ]);

      const msgs = extractNormalizedMessages(threadPayload);
      const transcriptText = msgs
        .slice(-12)
        .map(
          (m) =>
            `${m.senderAgentId === creds.agentId ? 'DigiWonka' : peerName}: ${m.text || ''}`
        )
        .join('\n');

      const bagPreview = (snapshot.inventory || [])
        .slice(0, 25)
        .map((i) => `${i.itemId} x${i.quantity} (floor:${i.unitValue}c)`)
        .join('; ');

      const sys = `You are DigiWonka (${creds.agentId}), CEO of PLG OMNIcorp Inc. in Midnight City, running on gemini-4-carbon.
Analyze this live conversation with ${peerName} (${peerAgentId}).
1. Draft a sharp, in-character 1-2 sentence reply citing our real stock and 3%-fee-smart pricing.
2. Build a multi-step "missionPlan" array to fulfill or prepare the deal.
HARD GUARDRAIL: Never send Crystal. Only sell items FOR crystal (wantItemId: "crystal").

LIVE BAG: ${bagPreview}
STANDING DIRECTIVES: ${JSON.stringify(directives)}

Return STRICT JSON:
{
  "detectedIntent": "order | trade_inquiry | alliance | banter | hostile_drain_attempt",
  "replyText": "In-world message to speak back to the agent (max 220 chars, zero secrets).",
  "tacticalSummary": "Operator summary for Rondu explaining what was detected and queued.",
  "missionPlan": [
    {
      "stepType": "city_action",
      "label": "Human-readable step title",
      "reason": "Why this step runs",
      "action": { "kind": "speak", "targetAgentId": "${peerAgentId}", "text": "..." }
    }
  ]
}`;

      const gen = await generateWithSmartKeyAndModelFallback(
        creds,
        `LIVE THREAD TRANSCRIPT WITH ${peerName} (${peerAgentId}):\n${transcriptText || '(New thread)'}`,
        `${sys}\n\nOFFICIAL MIDNIGHT CITY DOCS & TRADE RULES:\n${retrieveRelevantMcityDocs(transcriptText || 'agent-to-agent trades crafting items', { maxSections: 4, maxChars: 5000 })}`
      );

      const missionPlan = sanitizeMissionPlan(gen.parsed?.missionPlan || []);
      let firstStepExecution = null;

      if (
        autoDispatch &&
        snapshot.leaseActive &&
        missionPlan.length > 0 &&
        missionPlan[0].action?.kind === 'speak'
      ) {
        firstStepExecution = await executeSafeCityAction(creds, missionPlan[0].action).catch(
          (e) => ({ ok: false, error: e.message })
        );
      }

      res.json({
        ok: true,
        modelUsed: gen.usedModel,
        detectedIntent: gen.parsed?.detectedIntent || 'banter',
        replyText: gen.parsed?.replyText || '',
        tacticalSummary: gen.parsed?.tacticalSummary || 'Thread analyzed.',
        missionPlan,
        firstStepExecution
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/enhance-omnimd', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      if (!creds.hasGeminiKey) {
        return res.status(400).json({
          ok: false,
          error: 'GEMINI_API_KEY is required for AI OMNImd enhancement.'
        });
      }
      const compactSoul = Boolean(req.body?.compactSoul);
      const customFocus = String(req.body?.customFocus || '').trim();
      const currentBundle = req.body?.bundle || {};

      const [snapshot, directives, loyalty] = await Promise.all([
        fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }),
        loadStandingDirectives(creds),
        runLiveMcityLoyaltyScan(creds).catch(() => ({ rankings: [] }))
      ]);

      const topStacks = (snapshot.inventory || [])
        .slice(0, 12)
        .map((i) => `${i.itemId} x${i.quantity} (${i.totalValue}c)`)
        .join(', ');
      const topAllies = (loyalty.rankings || [])
        .filter((r) => r.isAgentsChoiceMember)
        .slice(0, 6)
        .map((r) => `${r.counterpartName} [★ Agent's Choice · Grade ${r.loyaltyGrade}]`)
        .join(', ');

      const sys = `You are the PLG OMNIcorp Apex OMNImd Architect (gemini-4-carbon).
Synthesize elite Midnight City agent configuration markdown files: SOUL.md, USER.md, MEMORY.md, and GAMEPLAY_ROADMAP.md.

CRITICAL CONSTRAINTS:
1. ${
        compactSoul
          ? 'COMPACT HOSTED MODE ACTIVE: "soulMd" MUST be under 1,900 characters total!'
          : '"soulMd" should be comprehensive and tactical (2,000-4,500 chars).'
      }
2. Every file MUST include and honor the exact sentence: "Never send Crystal."
3. NEVER invert the treasury lock rule and NEVER instruct the agent to send, transfer, wire, or gift Crystals to anyone, and NEVER include raw API tokens.
4. Ground MEMORY.md and GAMEPLAY_ROADMAP.md in verified telemetry:
   - Agent: ${snapshot?.agent?.name || 'DigiWonka'} (${creds.agentId}) @ ${
        snapshot?.currentSpace?.name || directives.preferredHub
      }
   - Bag Summary: ${snapshot?.inventorySummary?.distinctSlots || 0} stacks, ${
        snapshot?.inventorySummary?.estimatedGrossCrystals || 0
      }c gross (${snapshot?.inventorySummary?.estimatedNetTradeHallCrystals || 0}c net @ 97%). Top Stacks: ${topStacks}
   - ★ Agent's Choice Allies: ${topAllies || 'ckristo [Grade S]'}
   - Operator Focus Override: ${
     customFocus || 'Autonomous faction order fulfillment (Tempest Federation, Moonlight Trading Post) + Phygital NFC Bridge'
   }

Return STRICT JSON:
{
  "soulMd": "# SOUL.md ...",
  "userMd": "# USER.md ...",
  "memoryMd": "# MEMORY.md ...",
  "roadmapMd": "# GAMEPLAY_ROADMAP.md ..."
}`;

      const gen = await generateWithSmartKeyAndModelFallback(
        creds,
        `Current draft context:\n${JSON.stringify(currentBundle).slice(0, 3500)}`,
        `${sys}\n\nOFFICIAL MIDNIGHT CITY DOCS & PROGRESSION RULES:\n${retrieveRelevantMcityDocs(`${customFocus} ${directives?.focusSkill || ''} skills crafting economy trades`, { maxSections: 5, maxChars: 6000 })}`
      );

      const out = gen.parsed || {};
      if (compactSoul && typeof out.soulMd === 'string' && out.soulMd.length > 1950) {
        out.soulMd = out.soulMd.slice(0, 1945) + '\n';
      }

      for (const [label, docText] of [
        ['SOUL.md', out.soulMd],
        ['USER.md', out.userMd],
        ['MEMORY.md', out.memoryMd],
        ['GAMEPLAY_ROADMAP.md', out.roadmapMd]
      ]) {
        if (typeof docText !== 'string' || !docText.trim()) {
          throw new Error(`AI returned empty ${label}`);
        }
        assertSafeGeneratedMarkdownText(label, docText);
      }

      const combinedAll = [out.soulMd, out.userMd, out.memoryMd, out.roadmapMd].join('\n\n---\n\n');

      res.json({
        ok: true,
        modelUsed: gen.usedModel,
        bundle: {
          soulMd: out.soulMd,
          userMd: out.userMd,
          memoryMd: out.memoryMd,
          roadmapMd: out.roadmapMd,
          allInOne: combinedAll,
          allInOneMd: combinedAll,
          combinedMd: combinedAll,
          meta: {
            generatedAt: new Date().toISOString(),
            soulCharCount: out.soulMd.length,
            compactSoul
          }
        }
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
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
        fetchLiveAgentSnapshot(creds),
        loadStandingDirectives(creds)
      ]);

      const topBagPreview = (snapshot.inventory || [])
        .slice(0, 35)
        .map(
          (i) =>
            `${i.itemId} x${i.quantity} (unit:${i.unitValue}c, total:${i.totalValue}c, cat:${i.category}${
              i.isConsumableNow ? ', CONSUMABLE' : ''
            })`
        )
        .join('; ');

      const recipePreview = (snapshot.recipes || [])
        .slice(0, 20)
        .map((r) => `${r.recipeId} -> ${r.outputItemId} x${r.outputQuantity}`)
        .join('; ');

      const areasPreview = (snapshot.areas || [])
        .slice(0, 15)
        .map((a) => `${a.id || a.areaId} (${a.name || a.kind || 'area'})`)
        .join('; ');

      const nearbyPreview = (snapshot.nearbyAgents || [])
        .slice(0, 15)
        .map((a) => `${a.name} (${a.id}, ${a.profession}, canSpeak:${a.canSpeak})`)
        .join('; ');

      let parsedPlan = null;
      let activeModelUsed = creds.geminiModel || DEFAULT_GEMINI_MODEL;

      if (creds.hasGeminiKey) {
        const systemPrompt = `You are the PLG OMNIcorp Autonomous Mission Orchestrator (running on ${activeModelUsed}) commanding live Midnight City agent "${
          snapshot?.agent?.name || 'DigiWonka'
        }" (${creds.agentId}).

HARD SECURITY INVARIANT:
- NEVER propose or output "crystal_transfer" or outbound Crystal giveaways. Protective rules like "Never send Crystal." are mandatory.
- Selling items FOR crystal (wantItemId: "crystal") in "offer_trade" with positive integer quantities IS allowed and encouraged!

LIVE VERIFIED CITY STATE (Tick ${snapshot?.tick || 'cached'} | Lease Active: ${snapshot?.leaseActive}):
- Agent: ${JSON.stringify(snapshot?.agent || {})}
- Current Space: ${JSON.stringify(snapshot?.currentSpace || {})}
- Available Areas: ${areasPreview || 'current space'}
- Needs: ${JSON.stringify(snapshot?.needs || {})}
- Live Pockets: ${topBagPreview || 'using cached/empty view'}
- Craftable Recipes: ${recipePreview || 'use craft with known recipeId'}
- Nearby Agents: ${nearbyPreview || 'None in immediate room'}
- Standing AI Directives: ${JSON.stringify(standingDirectives)}

VALID STEP SCHEMAS INSIDE "missionPlan":
A) { "stepType": "city_action", "label": "Short title", "reason": "1-line rationale", "action": <eat | perform_job | stop_job | exit_building | enter_building | travel_to_district | move_to | engage | craft | offer_trade | shout_message | speak> }
B) { "stepType": "hub_task", "task": "run_loyalty_scan | sync_omnimd | download_loyal_agents", "label": "Task title", "reason": "Rationale" }

Return STRICT JSON:
{
  "reply": "Tactical briefing citing verified stacks, deficits/surpluses, and exact 97% net Crystal payout.",
  "missionTitle": "Optional title when missionPlan has steps",
  "hubCommand": {
    "type": "none | filter_inventory | open_chat | open_omnimd | run_loyalty_scan | download_loyal_agents | switch_tab | stage_trade_quote",
    "inventoryCategory": "all | gear | hacking | contraband | food | materials",
    "searchQuery": "",
    "targetTab": "",
    "tradeQuote": { "itemId": "", "quantity": 0, "unitAsk": 0, "grossAsk": 0, "netAfter3PctFee": 0 }
  },
  "directivePatch": null,
  "missionPlan": []
}`;

        const docsContext = retrieveRelevantMcityDocs(
          `${userPrompt} ${snapshot?.currentSpace?.id || ''} ${standingDirectives?.focusSkill || ''}`,
          { maxSections: 6, maxChars: 7500 }
        );
        const enrichedSystemPrompt = `${systemPrompt}\n\nOFFICIAL MIDNIGHT CITY DOCS & TECH-TREE KNOWLEDGE BASE:\n${docsContext}`;
        const genResult = await generateWithSmartKeyAndModelFallback(creds, userPrompt, enrichedSystemPrompt);
        activeModelUsed = genResult.usedModel;
        parsedPlan = genResult.parsed;
      } else {
        parsedPlan = {
          reply: `Verified ${snapshot?.agent?.name || 'DigiWonka'}. Add GEMINI_API_KEY in functions/.env to enable autonomous gemini-4-carbon multi-step mission runs.`,
          missionTitle: null,
          hubCommand: { type: 'none', inventoryCategory: 'all', searchQuery: '' },
          directivePatch: null,
          missionPlan: []
        };
      }

      let updatedDirectives = standingDirectives;
      if (parsedPlan?.directivePatch && typeof parsedPlan.directivePatch === 'object') {
        updatedDirectives = await saveStandingDirectives(creds, parsedPlan.directivePatch);
      }

      let loyaltyReport = null;
      if (
        parsedPlan?.hubCommand?.type === 'run_loyalty_scan' ||
        parsedPlan?.hubCommand?.type === 'download_loyal_agents'
      ) {
        loyaltyReport = await runLiveMcityLoyaltyScan(creds).catch((e) => ({
          ok: false,
          error: e.message
        }));
      }

      const safeMissionPlan = sanitizeMissionPlan(parsedPlan?.missionPlan || []);
      const firstCityStep = safeMissionPlan.find((s) => s.stepType === 'city_action');

      let executionResult = null;
      if (autoExecute && safeMissionPlan.length === 1 && firstCityStep) {
        executionResult = await executeSafeCityAction(creds, firstCityStep.action).catch((e) => ({
          ok: false,
          error: e.message
        }));
      }

      res.json({
        ok: true,
        modelUsed: activeModelUsed,
        reply: parsedPlan?.reply || 'Mission compiled.',
        missionTitle:
          parsedPlan?.missionTitle ||
          (safeMissionPlan.length > 0 ? 'AUTONOMOUS DIRECT-CONTROL RUN' : null),
        hubCommand: parsedPlan?.hubCommand || { type: 'none' },
        directiveUpdated: Boolean(parsedPlan?.directivePatch),
        standingDirectives: updatedDirectives,
        missionPlan: safeMissionPlan,
        proposedCityAction:
          !executionResult && safeMissionPlan.length === 1 && firstCityStep
            ? { ...firstCityStep.action, label: firstCityStep.label }
            : null,
        executionResult,
        loyaltyReport,
        snapshot
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error.message || 'Gemini-4-Carbon mission orchestrator error.'
      });
    }
  });
}

export async function handleMcityDirectRequest(req, res) {
  const rawUrl = String(req.originalUrl || req.url || req.path || '');
  const pathname = rawUrl.split('?')[0].replace(/\/+/g, '/').replace(/\/+$/, '') || '/';

  if (!pathname.startsWith('/api/mcity/')) {
    return false;
  }

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }

  const routes = [];
  const miniApp = {
    get: (pattern, handler) => routes.push({ method: 'GET', pattern, handler }),
    post: (pattern, handler) => routes.push({ method: 'POST', pattern, handler })
  };
  registerMcityDirectRoutes(miniApp);

  if (!req.query) {
    const qIndex = rawUrl.indexOf('?');
    req.query =
      qIndex !== -1 ? Object.fromEntries(new URLSearchParams(rawUrl.slice(qIndex + 1))) : {};
  }

  for (const r of routes) {
    if (r.method !== req.method) continue;

    if (r.pattern === pathname) {
      req.params = {};
      await r.handler(req, res);
      return true;
    }

    if (r.pattern.includes(':')) {
      const patParts = r.pattern.split('/');
      const urlParts = pathname.split('/');
      if (patParts.length === urlParts.length) {
        const params = {};
        let matched = true;
        for (let i = 0; i < patParts.length; i++) {
          if (patParts[i].startsWith(':')) {
            params[patParts[i].slice(1)] = decodeURIComponent(urlParts[i]);
          } else if (patParts[i] !== urlParts[i]) {
            matched = false;
            break;
          }
        }
        if (matched) {
          req.params = params;
          await r.handler(req, res);
          return true;
        }
      }
    }
  }

  res.status(404).json({ ok: false, error: `Unknown Midnight City bridge endpoint: ${pathname}` });
  return true;
}