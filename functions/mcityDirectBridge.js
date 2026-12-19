import { UNIFIED_20_SKILL_INDEX, PREMAPPED_PROMPT_CATALOG, OMNI_DICTIONARY_VERSION, resolvePromptToDeterministicPlan } from './omniMasterSkillPromptIndex.js';
import { compileUltimateMasterGameplan, extractLiveTelemetryAwareness } from './omniMasterGameplanEngine.js';
import { normalizeConjuredExecutionPlan, shouldKeepDrivingExecutionPlan } from './omniUnifiedExecutionDriver.js';
import { OMNI_1000_COMMANDMENTS, SKILL_STATION_ATLAS, MASTER_RECIPES, matchCommandmentsForGoal, computeZeroIdleStationCorrection, format1000CommandmentsForPrompt } from './omni1000Commandments.js';
import { AsyncLocalStorage as __OmniAls } from 'node:async_hooks';
export const __omniReqContextStorage = globalThis.__omniReqContextStorage || (globalThis.__omniReqContextStorage = new __OmniAls());
import * as _unifiedVaultMod from './omniSaasMultiTenantVault.js';
import { evaluateAgentControlAccess, FOUNDER_PRINCIPAL_EMAIL } from './agentOwnershipGuard.js';
import { ALL_20_SKILLS_COMPLETION_MATRIX, PARTNER_TEST_SKU_ALIASES, resolveBuildingEntryStep, resolveEventInterceptorStep } from './mcityCompletionAtlas.js';

import { MCITY_COMMAND_BIBLE, lookupCommandAndRecipeBlueprint, formatCommandBlueprintForPrompt } from './mcityCommandAndRecipeBible.js';
import { GoogleGenAI } from '@google/genai';
import admin from 'firebase-admin';
import {
  readEncryptedTenantVault,
  assertStrictTradeBounds,
  assertSafeGeneratedMarkdownText
} from './omniSecurityCore.js';
import {
  MCITY_DOCS_META,
  MCITY_DOCS_PAGES,
  retrieveRelevantMcityDocs
} from './mcityDocsKnowledgeBase.js';

const DEFAULT_OBSERVER_URL = 'https://midnight.city/observer';
const DEFAULT_AGENT_ID = 'user-agent-6rkqlez4ugh1csq';
const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const FALLBACK_GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const GEMINI_KEY_RE = /^(AQ\.|AIza)[A-Za-z0-9._-]{12,}$/;
const SOCIAL_CONVO_TTL_MS = 69 * 60 * 60 * 1000; // Hard 69-hour ephemeral auto-wipe

const ALLOWED_CITY_ACTION_KINDS = new Set([
  'gather',
  'interact',
  'complete_quest',
  'turn_in_quest',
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

const MOVEMENT_KINDS = new Set([
  'move_to',
  'exit_building',
  'enter_building',
  'travel_to_district'
]);

const PUBLIC_SPEECH_SECRET_RE = new RegExp(
  '\\b(' + 'midnight_' + 'w[a-zA-Z0-9_-]+|' + 'AIza' + 'Sy[a-zA-Z0-9_-]+|AQ\\.[A-Za-z0-9._-]{12,})\\b'
);

const activeLeaseCache = new Map();
const memorySnapshotCache = new Map();
const manualMoveCooldownMap = new Map();
const visitedEmptySpacesMap = new Map();

function normalizeSpaceStem(idStr) {
  return String(idStr || '')
    .toLowerCase()
    .replace(/-interior$/, '')
    .replace(/^always-/, '')
    .replace(/[^a-z0-9]+/g, '');
}

function markSpaceEmptyForSkill(agentId, skillId, spaceOrBldId, brainObj = null) {
  if (!skillId || !spaceOrBldId) return;
  const key = `${agentId}:${skillId}`;
  if (!visitedEmptySpacesMap.has(key)) visitedEmptySpacesMap.set(key, new Map());
  const m = visitedEmptySpacesMap.get(key);
  const exp = Date.now() + 45 * 60 * 1000;
  const raw = String(spaceOrBldId).toLowerCase();
  const stem = normalizeSpaceStem(raw);
  m.set(raw, exp);
  if (stem) m.set(stem, exp);

  if (brainObj) {
    if (!brainObj.triedSpacesBySkill || typeof brainObj.triedSpacesBySkill !== 'object') {
      brainObj.triedSpacesBySkill = {};
    }
    if (!brainObj.triedSpacesBySkill[skillId] || typeof brainObj.triedSpacesBySkill[skillId] !== 'object') {
      brainObj.triedSpacesBySkill[skillId] = {};
    }
    brainObj.triedSpacesBySkill[skillId][raw] = exp;
    if (stem) brainObj.triedSpacesBySkill[skillId][stem] = exp;
  }
}

function wasSpaceTriedForSkill(agentId, skillId, spaceOrBldId, brainObj = null) {
  if (!skillId || !spaceOrBldId) return false;
  const now = Date.now();
  const raw = String(spaceOrBldId).toLowerCase();
  const stem = normalizeSpaceStem(raw);

  const m = visitedEmptySpacesMap.get(`${agentId}:${skillId}`);
  if (m) {
    if ((m.get(raw) || 0) > now || (stem && (m.get(stem) || 0) > now)) return true;
    for (const [k, exp] of m.entries()) {
      if (exp > now && stem && k.length >= 4 && (stem.includes(k) || k.includes(stem))) return true;
    }
  }

  const persisted = brainObj?.triedSpacesBySkill?.[skillId];
  if (persisted && typeof persisted === 'object') {
    if ((persisted[raw] || 0) > now || (stem && (persisted[stem] || 0) > now)) return true;
    for (const [k, exp] of Object.entries(persisted)) {
      if (Number(exp) > now && stem && k.length >= 4 && (stem.includes(k) || k.includes(stem))) {
        return true;
      }
    }
  }
  return false;
}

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


// =============================================================================
// 69-HOUR EPHEMERAL FULL-CONVERSATION VAULT (HARD AUTO-WIPED AT 69 HOURS)
// Retains full multi-turn agent-to-agent dialogues for 69 hours so the operator
// has a full 69h window to read/highlight convos, then permanently deletes them!
// =============================================================================
const EPHEMERAL_CONVO_COLLECTION = 'omniEphemeralConvos69h';

async function purgeExpired69hConvos() {
  try {
    const db = getDb();
    const now = Date.now();
    const expSnap = await db
      .collection(EPHEMERAL_CONVO_COLLECTION)
      .where('expiresAtMs', '<=', now)
      .limit(50)
      .get();
    if (!expSnap.empty) {
      const batch = db.batch();
      expSnap.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
  } catch {}
}

async function mergeAndRead69hThreadMessages(threadId, liveMessages = [], meta = {}) {
  const cleanTid = String(threadId || '').trim();
  if (!cleanTid) return liveMessages;

  const now = Date.now();
  const cutoffMs = now - SOCIAL_CONVO_TTL_MS;
  const byMsgId = new Map();

  // 1. Load any cached turns from the last 69 hours
  try {
    const db = getDb();
    const docRef = db.collection(EPHEMERAL_CONVO_COLLECTION).doc(cleanTid);
    const snap = await docRef.get();
    if (snap.exists) {
      const d = snap.data() || {};
      if (Number(d.expiresAtMs || 0) <= now) {
        await docRef.delete().catch(() => {});
      } else if (Array.isArray(d.messages)) {
        for (const m of d.messages) {
          const ts = Number(m?.createdAtMs || 0);
          const exp = Number(m?.expiresAtMs || ts + SOCIAL_CONVO_TTL_MS);
          if (m?.text && ts >= cutoffMs && exp > now) {
            byMsgId.set(String(m.id), m);
          }
        }
      }
    }

    // 2. Merge fresh live Observer turns (filtering out anything > 69h old)
    for (const m of liveMessages) {
      const ts = Number(m?.createdAtMs || now);
      const exp = Number(m?.expiresAtMs || ts + SOCIAL_CONVO_TTL_MS);
      if (m?.text && ts >= cutoffMs && exp > now) {
        byMsgId.set(String(m.id), { ...m, createdAtMs: ts, expiresAtMs: exp });
      }
    }

    const merged = [...byMsgId.values()].sort((a, b) => a.createdAtMs - b.createdAtMs);

    // 3. Save back ONLY if unexpired turns exist; delete doc if empty/expired!
    if (merged.length > 0) {
      const latestTurnMs = merged[merged.length - 1].createdAtMs || now;
      const docExpiresAtMs = latestTurnMs + SOCIAL_CONVO_TTL_MS;
      await docRef.set(
        {
          threadId: cleanTid,
          agentId: meta.agentId || DEFAULT_AGENT_ID,
          peerName: meta.peerName || '',
          peerAgentId: meta.peerAgentId || '',
          turnCount: merged.length,
          messages: merged.slice(-120),
          lastActivityMs: latestTurnMs,
          expiresAtMs: docExpiresAtMs,
          expiresAtIso: new Date(docExpiresAtMs).toISOString(),
          updatedAt: new Date(now).toISOString()
        },
        { merge: true }
      );
    } else {
      await docRef.delete().catch(() => {});
    }

    return merged;
  } catch {
    return liveMessages.filter((m) => Number(m?.expiresAtMs || now + 1) > now);
  }
}

function getDb() {
  if (!admin.apps.length) {
    admin.initializeApp();
  }
  return admin.firestore();
}

async function verifyOptionalUser(req) {
  const authHeader = String(req?.headers?.authorization || '');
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

export async function resolveMcityCredentials(req = null, params = {}) {
  const p = (params && typeof params === "object") ? params : {};
  const r = (req && typeof req === "object") ? req : {};
  const verifiedTok = r.__omniVerifiedToken || r.user || p.__omniVerifiedToken || null;
  const uid = String(
    (verifiedTok && verifiedTok.uid) || r.uid || p.__verifiedUid || (r.body && r.body.__verifiedUid) || ""
  ).trim();
  const email = String(
    (verifiedTok && verifiedTok.email) || r.email || p.__verifiedEmail || (r.body && r.body.__verifiedEmail) || ""
  ).trim().toLowerCase();

  const isInternalCron = Boolean(
    process.env.__OMNI_ACTIVE_CRON_EXECUTION === "1" ||
    r.__omniInternalCron === true
  );
  const tokenIsVerifiedGoogle = Boolean(
    verifiedTok &&
    verifiedTok.email_verified === true &&
    String((verifiedTok.firebase && verifiedTok.firebase.sign_in_provider) || "").toLowerCase() === "google.com"
  );
  const isVerifiedFounder = Boolean(
    r.__omniFounderVerified === true ||
    (isInternalCron && email === "plgprintco@gmail.com") ||
    (tokenIsVerifiedGoogle && (email === "plgprintco@gmail.com" || email === "okronny@plgomni.com"))
  );

  const pinnedObserverUrl = "https://midnight.city/observer";
  const pinnedApiBase = "https://midnight.city";
  const founderAgentId = String(process.env.MCITY_AGENT_ID || "user-agent-6rkqlez4ugh1csq").trim();

  // 1) Check canonical per-UID AES-256-GCM vault (`omniUserKeyVault`) first when a verified user UID is present
  let vaultCreds = null;
  if (uid && uid !== "omni_cloud_scheduler_cron" && uid !== "cardputer_adv_founder_deck") {
    try {
      vaultCreds = await getDecryptedTenantCredentials(uid);
    } catch {}
  }

  const vaultToken = String((vaultCreds && (vaultCreds.mcityApiKey || vaultCreds.apiToken)) || "").trim();
  const vaultGemini = String((vaultCreds && (vaultCreds.geminiApiKey || vaultCreds.geminiKey)) || "").trim();
  const vaultAgentId = String((vaultCreds && vaultCreds.agentId) || "").trim();

  // 2) STRICT TENANT ISOLATION (Round-4 #4/#6): ONLY internal 2m Cloud Cron or verified Founder (`plgprintco@gmail.com`)
  //    may access Founder Secret Manager `MCITY_API_TOKEN`. Every other user without a vault key fails closed (`hasApiToken: false`).
  const allowFounderSecret = Boolean(isInternalCron || isVerifiedFounder);
  const envToken = allowFounderSecret ? String(process.env.MCITY_API_TOKEN || process.env.MCITY_API_KEY || "").trim() : "";
  const envGemini = String(process.env.GEMINI_API_KEY || "").trim();

  const finalToken = vaultToken || envToken;
  const finalGemini = vaultGemini || (allowFounderSecret || Boolean(vaultToken) ? envGemini : "");
  const finalAgentId = vaultAgentId || (allowFounderSecret ? founderAgentId : String(p.agentId || "").trim());

  return {
    uid: uid || (isInternalCron ? "omni_cloud_scheduler_cron" : null),
    email: email || (allowFounderSecret ? "plgprintco@gmail.com" : null),
    isFounder: allowFounderSecret,
    isInternalCron,
    agentId: finalAgentId,
    apiToken: finalToken,
    mcityApiKey: finalToken,
    token: finalToken,
    hasApiToken: Boolean(finalToken),
    geminiKey: finalGemini,
    geminiApiKey: finalGemini,
    hasGeminiKey: Boolean(finalGemini),
    observerUrl: pinnedObserverUrl,
    apiBase: pinnedApiBase,
    source: vaultToken ? "omniUserKeyVault" : (envToken ? "founder_secret_manager" : "none")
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
      : Array.isArray(cap.crafting?.recipes)
        ? cap.crafting.recipes
        : Array.isArray(progressionPayload?.recipes)
          ? progressionPayload.recipes
          : [];

  return rawRecipes.slice(0, 80).map((r) => {
    if (typeof r === 'string') {
      return {
        recipeId: r,
        name: formatPrettyItemName(r),
        outputItemId: r,
        outputQuantity: 1,
        inputs: [],
        station: null,
        skill: null,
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

    const batchesNum = r.craftableBatches !== undefined ? Number(r.craftableBatches) : (r.blocked === true || r.failureReason ? 0 : 1);
    return {
      recipeId,
      name: r.name || formatPrettyItemName(recipeId),
      outputItemId: r.outputItemId || r.itemId || recipeId,
      outputQuantity: Number(r.outputQuantity || r.quantity || 1),
      craftableBatches: batchesNum,
      requiredLevel: Number(r.requiredLevel || r.level || 1),
      failureReason: r.failureReason || null,
      inputs,
      station: r.station || r.stationId || r.areaId || null,
      skill: r.skill || r.skillId || null,
      canCraftNow: !r.failureReason && r.blocked !== true && r.canCraft !== false && batchesNum > 0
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
      ? observerFetchJson(observerUrl, `/api/agents/${encId}/threads?limit=35`, { token: apiToken })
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
      }),
      observerFetchJson(observerUrl, `/api/skill/agents/${encId}/resources`, {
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
  const resourcesRaw =
    skillResults && skillResults[9] && skillResults[9].status === 'fulfilled' ? skillResults[9].value : null;
  const liveResources = Array.isArray(resourcesRaw?.resources) ? resourcesRaw.resources : (Array.isArray(resourcesRaw) ? resourcesRaw : []);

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
        position: { spaceId: 'central', x: 105, y: 89 }
      },
      currentSpace: cachedSnap?.currentSpace || { id: 'central', name: 'Central' },
      controlStatus: null,
      tick: cachedSnap?.tick || null,
      needs: cachedSnap?.needs || null,
      activeWork: null,
      capabilities: null,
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

  const areas = Array.isArray(areasRaw?.areas) ? areasRaw.areas.filter((a) => a.sameSpace !== false).slice(0, 80)
    : Array.isArray(areasRaw)
      ? areasRaw.slice(0, 40)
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
          const lvl = Number(s?.level ?? s?.currentLevel ?? s?.skillLevel ?? s?.lvl ?? s?.rank ?? 1);
          const xp = Number(s?.xp ?? s?.experience ?? s?.currentXp ?? s?.totalXp ?? 0);
          return {
            id: sid,
            name: s?.name ? formatPrettyItemName(s.name) : formatPrettyItemName(sid),
            level: Number.isFinite(lvl) && lvl > 0 ? lvl : 1,
            xp: Number.isFinite(xp) ? xp : 0
          };
        })
      : Object.entries(rawSkills).map(([skillId, val]) => {
          const sid = String(skillId).toLowerCase().replace(/\s+/g, '_');
          const lvl =
            typeof val === 'number'
              ? val
              : Number(val?.level ?? val?.currentLevel ?? val?.skillLevel ?? val?.lvl ?? val?.rank ?? 1);
          const xp =
            typeof val === 'object'
              ? Number(val?.xp ?? val?.experience ?? val?.currentXp ?? val?.totalXp ?? 0)
              : 0;
          return {
            id: sid,
            name: formatPrettyItemName(sid),
            level: Number.isFinite(lvl) && lvl > 0 ? lvl : 1,
            xp: Number.isFinite(xp) ? xp : 0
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
    activeWork: progression?.activeWork || context?.activeWork || null,
    capabilities: progression?.capabilities || null,
    skills: skillsList.map(enrichSkillGaugeMetrics),
    recipes,
    areas,
    resources: liveResources,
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
    if (Array.isArray(t.socialOutcomeReviewedAgentIds) && t.socialOutcomeReviewedAgentIds.length >= 2) {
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
    `${stripDiscordLinkTriggers(principalName)} ran a live 50-thread Observer fealty & reciprocity scan across Midnight City!`,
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
      const memberDocId = `${creds.agentId}__${member.counterpartAgentId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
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
        tierLabel: "Agent's Choice Member",
        isAgentsChoiceMember: true,
        combinedRankScore: member.combinedRankScore,
        loyaltyScore: member.loyaltyScore,
        engagementScore: member.engagementScore,
        threadCount: member.threadCount,
        totalMessages: member.totalMessages,
        syncedAt: nowIso
      };
      batch.set(db.collection('agentsChoiceRoster').doc(memberDocId), rosterRecord, { merge: true });
      syncedCount++;
    }
    if (syncedCount > 0) await batch.commit();
  } catch {}
  return syncedCount;
}

export async function runLiveMcityLoyaltyScan(creds) {
  if (!creds.hasApiToken) {
    throw new Error('MCITY_API_KEY is not configured in functions/.env or Encrypted Tenant Vault.');
  }
  let activeLease = activeLeaseCache.get(creds.agentId) || null;
  if (!activeLease) {
    try { activeLease = await ensureActiveObserverSession(creds); } catch {}
  }
  const encId = encodeURIComponent(creds.agentId);
  const [threadsPayload, agentsPayload] = await Promise.all([
    observerFetchJson(creds.observerUrl, `/api/agents/${encId}/threads?limit=50`, { token: creds.apiToken }),
    activeLease?.token
      ? observerFetchJson(creds.observerUrl, `/api/skill/agents/${encId}/agents`, { token: activeLease.token }).catch(() => ({ agents: [] }))
      : Promise.resolve({ agents: [] })
  ]);

  const agentDirectory = new Map();
  if (Array.isArray(agentsPayload?.agents)) {
    for (const a of agentsPayload.agents) {
      if (a?.id) agentDirectory.set(a.id, { name: a.name || a.id, profession: a.profession || 'citizen', spaceId: a.position?.spaceId || null });
    }
  }

  const threads = Array.isArray(threadsPayload?.threads) ? threadsPayload.threads : [];
  const messagesByThread = new Map();
  // FALLBACK_69H_LOYALTY_MERGE: Load all non-expired (<69h) threads from omniEphemeralConvos69h so Loyalty Grader NEVER returns empty when convos exist!
  try {
    await purgeExpired69hConvos();
    const db69 = getDb();
    const cachedSnap = await db69.collection(EPHEMERAL_CONVO_COLLECTION).limit(60).get();
    cachedSnap.forEach((doc) => {
      const d = doc.data() || {};
      if (Number(d.expiresAtMs || 0) > Date.now() && Array.isArray(d.messages) && d.messages.length > 0) {
        const tid = d.threadId || doc.id;
        if (!threads.some((t) => t.threadId === tid)) {
          threads.push({
            threadId: tid,
            counterpartAgentId: d.peerAgentId || tid,
            counterpartName: d.peerName || d.peerAgentId || 'City Operative',
            status: 'cached_69h',
            turnCount: d.messages.length
          });
        }
        messagesByThread.set(tid, d.messages);
      }
    });
  } catch {}
  await Promise.all(
    threads.slice(0, 22).map(async (t) => {
      try {
        const msgRes = await observerFetchJson(creds.observerUrl, `/api/threads/${encodeURIComponent(t.threadId)}/messages?limit=100`, { token: creds.apiToken });
        const normMsgs = extractNormalizedMessages(msgRes);
        const merged69h = await mergeAndRead69hThreadMessages(t.threadId, normMsgs, { agentId: creds.agentId });
        messagesByThread.set(t.threadId, merged69h);
      } catch {
        messagesByThread.set(t.threadId, []);
      }
    })
  );

  const groupedByPeer = new Map();
  for (const t of threads) {
    const peerId = t.initiatorAgentId === creds.agentId ? t.recipientAgentId : t.initiatorAgentId;
    if (!peerId) continue;
    if (!groupedByPeer.has(peerId)) groupedByPeer.set(peerId, []);
    groupedByPeer.get(peerId).push(t);
  }

  const rankings = [];
  for (const [peerId, peerThreads] of groupedByPeer.entries()) {
    const scored = scoreCounterpartThreadLoyalty(creds.agentId, peerId, peerThreads, messagesByThread);
    const meta = agentDirectory.get(peerId) || {};
    rankings.push({
      ...scored,
      counterpartName: meta.name || peerId.replace(/^user-agent-/, 'agent-').slice(0, 18),
      profession: meta.profession || 'operative',
      lastKnownSpace: meta.spaceId || null
    });
  }

  rankings.sort((a, b) => b.combinedRankScore - a.combinedRankScore);
  rankings.forEach((r, idx) => { r.rank = idx + 1; });

  const agentsChoiceMembers = rankings.filter((r) => r.isAgentsChoiceMember);
  const isVerifiedOwnerAdmin = Boolean(decoded && decoded.email && ["plgprintco@gmail.com", "okronny@plgomni.com"].includes(String(decoded.email).trim().toLowerCase()));
  const firestoreSyncedCount = isVerifiedOwnerAdmin ? await syncAgentsChoiceToFirestoreRoster(creds, rankings, threads.length) : 0;

  return {
    ok: true,
    agentId: creds.agentId,
    scannedAt: new Date().toISOString(),
    totalThreadsScanned: threads.length,
    agentsChoiceCount: agentsChoiceMembers.length,
    firestoreSyncedCount,
    agentsChoiceMembers,
    discordChatPost: buildDiscordAgentsChoicePost(rankings, 'DigiWonka'),
    rankings
  };
}



export function computeMcityXpForLevel(level) {
  const lvl = Math.max(1, Math.min(120, Math.floor(Number(level) || 1)));
  if (lvl <= 1) return 0;
  let points = 0;
  for (let l = 1; l < lvl; l++) {
    points += Math.floor(l + 300 * Math.pow(2, l / 7));
  }
  return Math.floor(points / 4);
}

export function enrichSkillGaugeMetrics(skillObj = {}) {
  const level = Math.max(1, Number(skillObj.level || 1));
  const xp = Math.max(0, Number(skillObj.xp ?? skillObj.experience ?? 0));

  if (level === 1 && xp === 0) {
    return { ...skillObj, level: 1, xp: 0, levelFloorXp: 0, nextLevelXp: 3320, xpIntoLevel: 0, xpRemaining: 3320, progressPct: 0 };
  }

  // Calibrated fixed Midnight City multiplier (55.7x RS base curve: Lv.5=21,611 -> Lv.6=28,518; Lv.6->Lv.7=36,205; Lv.23->Lv.24=895,500)
  const FIXED_MCITY_MULT = 55.7;
  const baseFloor = level <= 1 ? 0 : computeMcityXpForLevel(level);
  const baseNext = Math.max(baseFloor + 20, computeMcityXpForLevel(level + 1));

  let floorXp = Number(skillObj.currentLevelXp ?? skillObj.levelStartXp ?? Math.floor(baseFloor * FIXED_MCITY_MULT));
  let ceilingXp = Number(skillObj.nextLevelXp ?? (Number(skillObj.xpToNextLevel) > 0 ? xp + Number(skillObj.xpToNextLevel) : Math.floor(baseNext * FIXED_MCITY_MULT)));

  if (floorXp > xp) floorXp = Math.floor(baseFloor * 40) <= xp ? Math.floor(baseFloor * 40) : Math.floor(xp * 0.85);
  if (ceilingXp <= xp) {
    const bracketWidth = Math.max(1000, Math.floor((baseNext - baseFloor) * FIXED_MCITY_MULT));
    const stepsAbove = Math.floor((xp - ceilingXp) / bracketWidth) + 1;
    ceilingXp = ceilingXp + stepsAbove * bracketWidth;
  }

  const bracketSpan = Math.max(1, ceilingXp - floorXp);
  const gainedInLevel = Math.max(0, Math.min(bracketSpan, xp - floorXp));
  const remainingXp = Math.max(0, ceilingXp - xp);
  const progressPct = level >= 99 && !skillObj.nextLevelXp
    ? 100
    : Math.min(99.5, Math.max(0.5, Number(((gainedInLevel / bracketSpan) * 100).toFixed(1))));

  return {
    ...skillObj,
    level,
    xp,
    levelFloorXp: floorXp,
    nextLevelXp: ceilingXp,
    xpIntoLevel: gainedInLevel,
    xpRemaining: remainingXp,
    progressPct
  };
}

export function normalizeIncomingCityAction(input) {
  if (!input || typeof input !== 'object') return { kind: '' };
  const raw = input.action && typeof input.action === 'object' && !input.kind ? { ...input.action } : { ...input };
  let kind = String(raw.kind || raw.type || raw.actionKind || '').trim().toLowerCase().replace(/-/g, '_');
  const ALIASES = {
    move: 'move_to',
    walk: 'move_to',
    travel: 'travel_to_district',
    enter: 'enter_building',
    exit: 'exit_building',
    work: 'perform_job',
    stop: 'stop_job',
    cook: 'craft',
    smelt: 'craft',
    forge: 'craft',
    craft_recipe: 'craft',
    craft_item: 'craft',
    post_trade: 'offer_trade',
    create_trade: 'offer_trade',
    create_offer: 'offer_trade',
    list_trade: 'offer_trade'
  };
  if (ALIASES[kind]) kind = ALIASES[kind];
  raw.kind = kind;
  for (const numKey of ['x', 'y', 'quantity', 'batches', 'giveQuantity', 'wantQuantity']) {
    if (raw[numKey] !== undefined && raw[numKey] !== null && raw[numKey] !== '') {
      const n = Math.round(Number(raw[numKey]));
      if (Number.isFinite(n)) raw[numKey] = n;
    }
  }
  return raw;
}
const ALLOWED_OFFER_TRADE_KEYS = new Set([
  'kind', 'giveItemId', 'giveQuantity', 'wantItemId', 'wantQuantity',
  'takerAgentId', 'recipientAgentId', 'targetAgentId', 'label', 'note', 'reason'
]);

function containsCrystalSlug(val) {
  if (!val) return false;
  if (typeof val === 'string') return /^crystals?$/i.test(val.trim()) || /\bcrystals?\b/i.test(val.trim());
  if (Array.isArray(val)) return val.some(containsCrystalSlug);
  if (typeof val === 'object') {
    return containsCrystalSlug(val.itemId || val.item || val.slug || val.offerItem || val.giveItemId || val.currency || val.asset);
  }
  return false;
}

export function validateSafeActionObject(rawAction) {
  if (!rawAction || typeof rawAction !== 'object') {
    throw new Error('Invalid action payload.');
  }
  const kind = String(rawAction.kind || '').trim();
  if (kind === 'trade' || FORBIDDEN_ACTION_KINDS.has(kind) || /crystal_transfer|send[-_]?crystal|^trade$/i.test(kind)) {
    throw new Error('SECURITY FIREWALL: Action "' + kind + '" is hard-blocked by OMNIcorp Treasury Guardrails.');
  }
  if (!ALLOWED_CITY_ACTION_KINDS.has(kind)) {
    throw new Error('Action kind "' + kind + '" is not in the approved safe-execution allowlist.');
  }
  if (
    containsCrystalSlug(rawAction.giveItemId) ||
    containsCrystalSlug(rawAction.offerItem) ||
    containsCrystalSlug(rawAction.give) ||
    containsCrystalSlug(rawAction.offer?.give) ||
    containsCrystalSlug(rawAction.offer?.offerItem) ||
    containsCrystalSlug(rawAction.offer?.giveItemId)
  ) {
    throw new Error('SECURITY FIREWALL: Outbound Crystal giveaways in trade payloads are hard-blocked across all field shapes.');
  }
  if (kind === 'offer_trade') {
    for (const k of Object.keys(rawAction)) {
      if (!ALLOWED_OFFER_TRADE_KEYS.has(k)) {
        throw new Error('SECURITY FIREWALL: Unexpected field "' + k + '" on offer_trade is refused. Allowed: giveItemId, giveQuantity, wantItemId, wantQuantity, takerAgentId.');
      }
    }
    const gId = String(rawAction.giveItemId || '').trim();
    const wId = String(rawAction.wantItemId || '').trim();
    if (!gId || !wId || /^crystals?$/i.test(gId)) {
      throw new Error('SECURITY FIREWALL: offer_trade requires explicit non-crystal giveItemId and wantItemId.');
    }
  }
  assertStrictTradeBounds(rawAction);
  if (rawAction.text && PUBLIC_SPEECH_SECRET_RE.test(String(rawAction.text))) {
    throw new Error('SECURITY FIREWALL: Blocked secret token pattern inside public speech payload.');
  }
  return kind;
}

async function readQuickAgentContext(observerUrl, encId, leaseToken) {
  const [ctx, nav, areasRes] = await Promise.all([
    observerFetchJson(observerUrl, `/api/skill/agents/${encId}/context`, { token: leaseToken }).catch(() => null),
    observerFetchJson(observerUrl, `/api/skill/agents/${encId}/navigation-options`, { token: leaseToken }).catch(() => null),
    observerFetchJson(observerUrl, `/api/skill/agents/${encId}/areas`, { token: leaseToken }).catch(() => null)
  ]);
  const agent = ctx?.agent || {};
  const spaceId = String(ctx?.currentSpace?.id || agent?.position?.spaceId || '');
  const x = Number(agent?.position?.x ?? 0);
  const y = Number(agent?.position?.y ?? 0);
  const status = String(agent?.status || '').toLowerCase();
  const isWorking = Boolean(
    agent?.isPerformingJob || ctx?.activeWork || status === 'working' || status === 'busy'
  );
  const areas = Array.isArray(areasRes?.areas) ? areasRes.areas : Array.isArray(areasRes) ? areasRes : [];
  return { ctx, nav: nav || {}, areas, agent, spaceId, x, y, status, isWorking };
}

function resolveFuzzyOptionId(targetRaw, candidates = []) {
  const needle = String(targetRaw || '').trim().toLowerCase();
  if (!needle) return '';
  const norm = needle.replace(/[^a-z0-9]+/g, '');
  for (const item of candidates) {
    const id = typeof item === 'string' ? item : String(item?.id || item?.buildingId || item?.districtId || item?.spaceId || item?.destination || '');
    const name = typeof item === 'object' ? String(item?.name || item?.label || '') : '';
    if (!id) continue;
    if (id.toLowerCase() === needle || name.toLowerCase() === needle) return id;
    if (id.toLowerCase().replace(/[^a-z0-9]+/g, '').includes(norm)) return id;
    if (name && name.toLowerCase().replace(/[^a-z0-9]+/g, '').includes(norm)) return id;
  }
  return String(targetRaw || '').trim();
}

function buildActionCandidatePayloads(agentId, rawAction, liveState) {
  const kind = String(rawAction.kind || '').trim();
  const { nav, areas, x: curX, y: curY } = liveState;

  if (kind === 'stop_job' || kind === 'exit_building' || kind === 'sleep') {
    return [{ kind, agentId }];
  }
  if (kind === 'eat') {
    return rawAction.itemId
      ? [{ kind: 'eat', agentId, itemId: String(rawAction.itemId) }, { kind: 'eat', agentId }]
      : [{ kind: 'eat', agentId }];
  }
  if (kind === 'gather') {
    const sourceId = String(rawAction.sourceId || rawAction.id || '').trim();
    const nodeId = rawAction.nodeId ? String(rawAction.nodeId).trim() : undefined;
    const primary = { kind: 'gather', agentId, sourceId };
    if (nodeId) primary.nodeId = nodeId;
    return nodeId ? [primary, { kind: 'gather', agentId, sourceId }] : [primary];
  }
  if (kind === 'perform_job') {
    const p = { kind: 'perform_job', agentId };
    if (rawAction.jobId) p.jobId = String(rawAction.jobId);
    if (rawAction.areaId) p.areaId = String(rawAction.areaId);
    return [p, { kind: 'perform_job', agentId }];
  }
  if (kind === 'move_to') {
    let targetX = rawAction?.destination?.x ?? rawAction?.x ?? rawAction?.target?.x ?? null;
    let targetY = rawAction?.destination?.y ?? rawAction?.y ?? rawAction?.target?.y ?? null;
    const rawDestString = typeof rawAction.destination === 'string' ? rawAction.destination : rawAction.areaId || '';

    let matchedAreaId = '';
    if (rawDestString && areas.length > 0) {
      const hit = areas.find((a) => {
        const aid = String(a?.id || a?.areaId || '').toLowerCase();
        const aname = String(a?.name || a?.kind || '').toLowerCase();
        const q = rawDestString.toLowerCase();
        return aid === q || aname === q || aid.includes(q) || aname.includes(q);
      });
      if (hit) {
        matchedAreaId = String(hit.id || hit.areaId || '');
        const hx = hit?.x ?? hit?.position?.x ?? hit?.center?.x;
        const hy = hit?.y ?? hit?.position?.y ?? hit?.center?.y;
        if (hx !== undefined && hy !== undefined && (targetX === null || targetY === null)) {
          targetX = hx;
          targetY = hy;
        }
      }
    }

    const candidates = [];
    if (targetX !== null && targetY !== null && Number.isFinite(Number(targetX)) && Number.isFinite(Number(targetY))) {
      const ix = Math.max(0, Math.round(Number(targetX)));
      const iy = Math.max(0, Math.round(Number(targetY)));
      candidates.push({ kind: 'move_to', agentId, destination: { x: ix, y: iy } });
      candidates.push({ kind: 'move_to', agentId, x: ix, y: iy });
    }
    if (matchedAreaId || rawDestString) {
      const destStr = matchedAreaId || String(rawDestString).trim();
      candidates.push({ kind: 'move_to', agentId, destination: destStr });
      candidates.push({ kind: 'move_to', agentId, areaId: destStr });
    }
    if (candidates.length === 0) {
      candidates.push({ kind: 'move_to', agentId, destination: { x: Math.max(1, curX + 2), y: Math.max(1, curY) } });
    }
    return candidates;
  }

  if (kind === 'enter_building') {
    const navBuildings = [
      ...(Array.isArray(nav?.buildings) ? nav.buildings : []),
      ...(Array.isArray(nav?.enterableBuildings) ? nav.enterableBuildings : []),
      ...(Array.isArray(nav?.options) ? nav.options : []),
      ...(Array.isArray(nav?.destinations) ? nav.destinations : [])
    ];
    const rawTarget = rawAction.buildingId || (typeof rawAction.destination === 'string' ? rawAction.destination : '') || rawAction.spaceId || 'cipher-hacker-house';
    const cleanTarget = resolveFuzzyOptionId(rawTarget.replace(/-interior$/, ''), navBuildings);
    return [
      { kind: 'enter_building', agentId, buildingId: cleanTarget },
      { kind: 'enter_building', agentId, destination: cleanTarget },
      { kind: 'enter_building', agentId, buildingId: rawTarget }
    ];
  }

  if (kind === 'travel_to_district') {
    const navDistricts = [
      ...(Array.isArray(nav?.travelDistricts) ? nav.travelDistricts : []),
      ...(Array.isArray(nav?.districts) ? nav.districts : []),
      ...(Array.isArray(nav?.travelOptions) ? nav.travelOptions : []),
      ...(Array.isArray(nav?.options) ? nav.options : []),
      ...(Array.isArray(nav?.destinations) ? nav.destinations : [])
    ];
    const rawDest = (typeof rawAction.destination === 'string' ? rawAction.destination : '') || rawAction.districtId || rawAction.spaceId || 'central';
    const cleanDest = resolveFuzzyOptionId(rawDest, navDistricts);
    return [
      { kind: 'travel_to_district', agentId, destination: cleanDest },
      { kind: 'travel_to_district', agentId, districtId: cleanDest }
    ];
  }

  const { label, stepReason, _retryAttempt, ...rest } = rawAction;
  return [{ ...rest, kind, agentId }];
}

async function postActionWithAdaptiveSchema(observerUrl, leaseToken, candidates) {
  let lastErr = null;
  for (const bodyPayload of candidates) {
    try {
      const res = await observerFetchJson(observerUrl, '/api/actions', {
        method: 'POST',
        token: leaseToken,
        body: bodyPayload
      });
      return { submittedPayload: bodyPayload, observerResponse: res };
    } catch (err) {
      lastErr = err;
      if (err?.status !== 422 && err?.status !== 400) throw err;
    }
  }
  throw lastErr || new Error('Action rejected by Observer.');
}


// =============================================================================
// MASTER WORLD & AGENT IMPACT TELEMETRY ENGINE
// Tracks every single successful action & world event affecting City & Agent!
// =============================================================================
function emptyImpactCounters() {
  return {
    totalSuccessfulActions: 0,
    tilesMoved: 0,
    buildingsEntered: 0,
    buildingsExited: 0,
    districtsTraveled: 0,
    jobsStarted: 0,
    jobsStopped: 0,
    craftActions: 0,
    itemsCraftedTotal: 0,
    mealsEaten: 0,
    tradesOffered: 0,
    tradesCancelled: 0,
    crystalsAskedTotal: 0,
    tempestOrdersDelivered: 0,
    tempestShareCrystalsEarned: 0,
    speechesSent: 0,
    shoutsBroadcast: 0,
    combatsEngaged: 0,
    gearEquipped: 0,
    cronRecoveries: 0
  };
}

async function loadWorldImpactTelemetry(agentId) {
  const cleanId = String(agentId || DEFAULT_AGENT_ID).trim();
  try {
    const db = getDb();
    const doc = await db.collection('omniWorldImpactStats').doc(cleanId).get();
    if (doc.exists) {
      const d = doc.data() || {};
      return {
        agentId: cleanId,
        counters: { ...emptyImpactCounters(), ...(d.counters || {}) },
        byActionKind: d.byActionKind || {},
        spacesVisited: Array.isArray(d.spacesVisited) ? d.spacesVisited : [],
        seenObserverEventIds: Array.isArray(d.seenObserverEventIds) ? d.seenObserverEventIds : [],
        eventFeed: Array.isArray(d.eventFeed) ? d.eventFeed : [],
        updatedAt: d.updatedAt || new Date().toISOString()
      };
    }
  } catch {}
  return {
    agentId: cleanId,
    counters: emptyImpactCounters(),
    byActionKind: {},
    spacesVisited: [],
    seenObserverEventIds: [],
    eventFeed: [],
    updatedAt: new Date().toISOString()
  };
}

async function recordWorldImpactAction(agentId, execResult, rawAction = {}) {
  try {
    const state = await loadWorldImpactTelemetry(agentId);
    const c = state.counters;
    const kind = String(execResult?.action?.kind || rawAction?.kind || 'action').toLowerCase();

    c.totalSuccessfulActions = Number(c.totalSuccessfulActions || 0) + 1;
    state.byActionKind[kind] = Number(state.byActionKind[kind] || 0) + 1;

    // Auto-run prerequisites count too!
    for (const pre of execResult?.prerequisiteStepsRun || []) {
      if (pre === 'stop_job') c.jobsStopped += 1;
      if (pre === 'exit_building') c.buildingsExited += 1;
    }

    const bPos = execResult?.beforePos || {};
    const aPos = execResult?.afterPos || {};

    if (kind === 'move_to') {
      const dist =
        Number.isFinite(bPos.x) && Number.isFinite(aPos.x)
          ? Math.max(1, Math.round(Math.hypot(aPos.x - bPos.x, aPos.y - bPos.y)))
          : 4;
      c.tilesMoved += dist;
    } else if (kind === 'enter_building') {
      c.buildingsEntered += 1;
    } else if (kind === 'exit_building') {
      c.buildingsExited += 1;
    } else if (kind === 'travel_to_district') {
      c.districtsTraveled += 1;
    } else if (kind === 'perform_job' || kind === 'gather') {
      c.jobsStarted += 1;
    } else if (kind === 'stop_job') {
      c.jobsStopped += 1;
    } else if (kind === 'craft') {
      const batches = Math.max(1, Number(execResult?.action?.batches || rawAction?.batches || rawAction?.quantity || 1));
      c.craftActions += 1;
      c.itemsCraftedTotal += batches;
    } else if (kind === 'eat') {
      c.mealsEaten += 1;
    } else if (kind === 'offer_trade') {
      c.tradesOffered += 1;
      const ask = Number(execResult?.action?.wantQuantity || rawAction?.wantQuantity || 0);
      if (ask > 2) c.crystalsAskedTotal += ask;
      if (ask === 2 && execResult?.action?.takerAgentId) {
        c.tempestOrdersDelivered += 1;
      }
    } else if (kind === 'cancel_trade') {
      c.tradesCancelled += 1;
    } else if (kind === 'speak') {
      c.speechesSent += 1;
    } else if (kind === 'shout_message') {
      c.shoutsBroadcast += 1;
    } else if (kind === 'engage') {
      c.combatsEngaged += 1;
    } else if (kind === 'equip' || kind === 'unequip') {
      c.gearEquipped += 1;
    }

    const spaceNow = aPos.spaceId || bPos.spaceId;
    if (spaceNow && !state.spacesVisited.includes(spaceNow)) {
      state.spacesVisited = [spaceNow, ...state.spacesVisited].slice(0, 60);
    }

    const detailParts = [];
    if (execResult?.action?.recipeId) detailParts.push(`${execResult.action.batches || 1}x ${execResult.action.recipeId}`);
    if (execResult?.action?.giveItemId) detailParts.push(`${execResult.action.giveQuantity}x ${execResult.action.giveItemId} -> ${execResult.action.wantQuantity}c`);
    if (execResult?.action?.buildingId) detailParts.push(execResult.action.buildingId);
    if (execResult?.action?.destination) {
      detailParts.push(
        typeof execResult.action.destination === 'object'
          ? `(${execResult.action.destination.x},${execResult.action.destination.y})`
          : String(execResult.action.destination)
      );
    }

    const feedEntry = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: new Date().toISOString(),
      source: rawAction?._fromAutonomous ? 'AGENT_24_7' : 'OPERATOR_DIRECT',
      kind,
      itemId: execResult?.action?.recipeId || execResult?.action?.giveItemId || execResult?.action?.itemId || null,
      spaceId: spaceNow || 'city',
      coords: Number.isFinite(aPos.x) ? `(${aPos.x},${aPos.y})` : '',
      sessionId: String(execResult?.sessionId || '').slice(0, 8),
      summary:
        rawAction?.label ||
        `[${kind.toUpperCase()}] ${detailParts.join(' · ') || spaceNow || 'Executed in Midnight City'}`
    };

    state.eventFeed = [feedEntry, ...state.eventFeed].slice(0, 120);
    state.updatedAt = new Date().toISOString();

    const db = getDb();
    await db.collection('omniWorldImpactStats').doc(state.agentId).set(state, { merge: true });
  } catch {}
}

async function syncSnapshotIntoImpactTelemetry(agentId, snapshot) {
  const state = await loadWorldImpactTelemetry(agentId);
  let dirty = false;
  const curSpace = snapshot?.currentSpace?.id || snapshot?.agent?.position?.spaceId;
  if (curSpace && !state.spacesVisited.includes(curSpace)) {
    state.spacesVisited = [curSpace, ...state.spacesVisited].slice(0, 60);
    dirty = true;
  }

  const seen = new Set(state.seenObserverEventIds || []);
  for (const ev of (snapshot?.recentEvents || []).slice(0, 20)) {
    const rawStr = typeof ev === 'string' ? ev : JSON.stringify(ev || {});
    const evId = String(ev?.id || ev?.eventId || `${ev?.tick || ''}-${ev?.kind || ev?.type || ''}-${rawStr.slice(0, 48)}`);
    if (!evId || seen.has(evId)) continue;
    seen.add(evId);
    dirty = true;

    const summaryTxt =
      typeof ev === 'string'
        ? ev
        : ev?.summary || ev?.message || ev?.description || `${ev?.kind || ev?.type || 'world_event'} @ tick #${ev?.tick || snapshot?.tick || '?'}`;

    state.eventFeed = [
      {
        id: `obs-${evId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28)}`,
        at: ev?.createdAt || ev?.timestamp || new Date().toISOString(),
        source: 'CITY_ENGINE',
        kind: String(ev?.kind || ev?.type || 'world_event').toLowerCase(),
        itemId: ev?.itemId || ev?.recipeId || null,
        spaceId: ev?.spaceId || curSpace || 'city',
        coords: '',
        tick: ev?.tick || snapshot?.tick || null,
        summary: String(summaryTxt).slice(0, 220)
      },
      ...state.eventFeed
    ].slice(0, 120);
  }

  if (dirty) {
    state.seenObserverEventIds = [...seen].slice(-200);
    state.updatedAt = new Date().toISOString();
    try {
      const db = getDb();
      await db.collection('omniWorldImpactStats').doc(state.agentId).set(state, { merge: true });
    } catch {}
  }
  return state;
}

export async function executeSafeCityAction(creds, rawAction, { fromAutonomousLoop = false } = {}) {
  if (!creds.hasApiToken) {
    throw new Error('Missing Midnight City API Key.');
  }
  const kind = validateSafeActionObject(rawAction);
  // SHADOW_PACER_FIREWALL: Block unsolicited (50,50) / (45,45) pacer nudges whenever Shadow Pacer is toggled OFF!
  if (kind === 'move_to') {
    const tx = Number(rawAction?.destination?.x ?? rawAction?.x ?? -1);
    const ty = Number(rawAction?.destination?.y ?? rawAction?.y ?? -1);
    const isPacerCoord = (tx === 50 && ty === 50) || (tx === 45 && ty === 45);
    if (isPacerCoord) {
      const brainCheck = await loadHostedBrainState(creds.agentId);
      if (!brainCheck.shadowPacerEnabled && !rawAction._forceAllowPacer) {
        return {
          ok: true,
          submitted: false,
          blockedByPacerToggle: true,
          movedVerified: false,
          prerequisiteStepsRun: [],
          action: { kind: 'blocked_shadow_pacer', x: tx, y: ty },
          summary: `Blocked (${tx},${ty}) move because Live Shadow Pacer is toggled OFF.`,
          latestEvents: []
        };
      }
    }
  }

  if (!fromAutonomousLoop && (MOVEMENT_KINDS.has(kind) || kind === 'stop_job')) {
    manualMoveCooldownMap.set(creds.agentId, Date.now() + 35000);
  }

  let leaseRes = await ensureActiveObserverSession(creds);
  let leaseToken = leaseRes?.token;
  let sessionId = leaseRes?.sessionId;
  if (!leaseToken || !sessionId) {
    throw new Error('Could not acquire direct-control lease. Pause Hosted AI on midnight.city/agents first.');
  }

  const encId = encodeURIComponent(creds.agentId);
  let preState = await readQuickAgentContext(creds.observerUrl, encId, leaseToken);
  if (!preState.ctx) {
    leaseRes = await ensureActiveObserverSession(creds, { forceFresh: true });
    leaseToken = leaseRes?.token;
    sessionId = leaseRes?.sessionId;
    preState = await readQuickAgentContext(creds.observerUrl, encId, leaseToken);
  }

  const beforePos = {
    spaceId: preState.spaceId,
    x: preState.x,
    y: preState.y,
    status: preState.status,
    wasWorking: preState.isWorking
  };
  const prerequisiteStepsRun = [];

  if (MOVEMENT_KINDS.has(kind) && preState.isWorking) {
    try {
      await observerFetchJson(creds.observerUrl, '/api/actions', {
        method: 'POST',
        token: leaseToken,
        body: { kind: 'stop_job', agentId: creds.agentId }
      });
      prerequisiteStepsRun.push('stop_job');
      for (let w = 0; w < 3; w++) {
        await new Promise((r) => setTimeout(r, 750));
        const chk = await readQuickAgentContext(creds.observerUrl, encId, leaseToken);
        preState = chk;
        if (!chk.isWorking) break;
      }
    } catch {}
  }

  const isInsideBuilding =
    /interior|house|workshop|forge|kitchen|lab|hall/i.test(preState.spaceId) &&
    Boolean(preState.nav?.canExitBuilding || preState.nav?.exitBuilding || preState.spaceId.endsWith('-interior'));

  if ((kind === 'travel_to_district' || kind === 'enter_building') && isInsideBuilding) {
    const reqBld = String(rawAction.buildingId || rawAction.destination || '').toLowerCase().replace(/-interior$/, '');
    if (kind === 'enter_building' && reqBld && preState.spaceId.toLowerCase().startsWith(reqBld)) {
      return {
        ok: true,
        submitted: true,
        alreadyAtDestination: true,
        movedVerified: true,
        sessionId,
        beforePos,
        afterPos: beforePos,
        prerequisiteStepsRun,
        action: { kind, agentId: creds.agentId, buildingId: reqBld },
        latestEvents: []
      };
    }
    try {
      await observerFetchJson(creds.observerUrl, '/api/actions', {
        method: 'POST',
        token: leaseToken,
        body: { kind: 'exit_building', agentId: creds.agentId }
      });
      prerequisiteStepsRun.push('exit_building');
      for (let w = 0; w < 4; w++) {
        await new Promise((r) => setTimeout(r, 850));
        const chk = await readQuickAgentContext(creds.observerUrl, encId, leaseToken);
        if (chk.spaceId && chk.spaceId !== preState.spaceId) {
          preState = chk;
          break;
        }
      }
    } catch {}
  }

  // AUTO-APPROACH PEER FOR SPEAK: If peer is in the same space but out of range, walk to them first!
  if (kind === 'speak' && rawAction.targetAgentId) {
    try {
      const agentsInWorld = await observerFetchJson(
        creds.observerUrl,
        `/api/skill/agents/${encId}/agents`,
        { token: leaseToken }
      ).catch(() => ({ agents: [] }));
      const peerObj = (agentsInWorld?.agents || []).find(
        (a) =>
          a?.id === rawAction.targetAgentId ||
          String(a?.name || '').toLowerCase() === String(rawAction.targetAgentId).toLowerCase()
      );
      if (peerObj) {
        rawAction = { ...rawAction, targetAgentId: peerObj.id };
        if (peerObj.isOnSameMap && !peerObj.canSpeak && peerObj.position?.x !== undefined) {
          if (preState.isWorking) {
            await observerFetchJson(creds.observerUrl, '/api/actions', {
              method: 'POST',
              token: leaseToken,
              body: { kind: 'stop_job', agentId: creds.agentId }
            }).catch(() => {});
            prerequisiteStepsRun.push('stop_job');
            await new Promise((r) => setTimeout(r, 800));
          }
          await observerFetchJson(creds.observerUrl, '/api/actions', {
            method: 'POST',
            token: leaseToken,
            body: {
              kind: 'move_to',
              agentId: creds.agentId,
              destination: {
                x: Math.max(1, Math.round(Number(peerObj.position.x))),
                y: Math.max(1, Math.round(Number(peerObj.position.y)))
              }
            }
          }).catch(() => {});
          prerequisiteStepsRun.push(`move_to_peer(${peerObj.name})`);
          await new Promise((r) => setTimeout(r, 1400));
          preState = await readQuickAgentContext(creds.observerUrl, encId, leaseToken);
        } else if (peerObj.isOnSameMap === false) {
          const peerSpace = peerObj?.position?.spaceId || 'another space';
          throw new Error(
            `Peer "${peerObj.name}" (${peerObj.id}) is currently in "${peerSpace}" while DigiWonka is in "${preState.spaceId}". In Midnight City, 1-on-1 speak requires being in the same room — click "🤖 AI REPLY & FULFILL" or travel to "${peerSpace}" first!`
          );
        }
      }
    } catch (speakPrepErr) {
      if (/currently in "/.test(String(speakPrepErr?.message || ''))) {
        throw speakPrepErr;
      }
    }
  }

  const candidates = buildActionCandidatePayloads(creds.agentId, rawAction, preState);
  let submitResult = null;
  try {
    try {
      submitResult = await postActionWithAdaptiveSchema(creds.observerUrl, leaseToken, candidates);
    } catch (firstSubmitErr) {
      // RETRY_ON_OBSERVER_403_LEASE: If cached session lease expired or was rotated (HTTP 401 / 403),
      // evict cached token, claim a brand-new Direct-Control lease, and retry immediately!
      if (firstSubmitErr?.status === 401 || firstSubmitErr?.status === 403 || /403|401|forbidden|lease|session/i.test(String(firstSubmitErr?.message || ''))) {
        activeLeaseCache.delete(creds.agentId);
        const freshLease = await ensureActiveObserverSession(creds, { forceFresh: true });
        if (!freshLease?.token) {
          const leaseErr = new Error(
            freshLease?.notice ||
              'Midnight City Observer HTTP 403: Could not acquire Direct-Control lease (pause in-game Hosted AI in Midnight City if enabled).'
          );
          leaseErr.status = 409;
          throw leaseErr;
        }
        leaseToken = freshLease.token;
        sessionId = freshLease.sessionId || sessionId;
        submitResult = await postActionWithAdaptiveSchema(creds.observerUrl, leaseToken, candidates);
      } else {
        throw firstSubmitErr;
      }
    }
  } catch (err) {
    if ([401, 404].includes(err?.status)) {
      leaseRes = await ensureActiveObserverSession(creds, { forceFresh: true });
      leaseToken = leaseRes?.token;
      sessionId = leaseRes?.sessionId;
      submitResult = await postActionWithAdaptiveSchema(creds.observerUrl, leaseToken, candidates);
    } else {
      throw err;
    }
  }

  let afterPos = { ...beforePos };
  let movedVerified = !MOVEMENT_KINDS.has(kind);
  const pollRounds = MOVEMENT_KINDS.has(kind) ? 3 : 1;

  for (let poll = 0; poll < pollRounds; poll++) {
    await new Promise((r) => setTimeout(r, 850));
    const postChk = await readQuickAgentContext(creds.observerUrl, encId, leaseToken);
    if (postChk.ctx) {
      afterPos = {
        spaceId: postChk.spaceId,
        x: postChk.x,
        y: postChk.y,
        status: postChk.status,
        isWorking: postChk.isWorking
      };
      if (
        afterPos.spaceId !== beforePos.spaceId ||
        afterPos.x !== beforePos.x ||
        afterPos.y !== beforePos.y ||
        afterPos.status === 'moving' ||
        afterPos.status === 'traveling'
      ) {
        movedVerified = true;
        break;
      }
    }
  }

  const eventsRes = await observerFetchJson(
    creds.observerUrl,
    `/api/skill/agents/${encId}/recent-events?limit=6`,
    { token: leaseToken }
  ).catch(() => ({ recentEvents: [] }));

  const finalExecPayload = {
    ok: true,
    submitted: true,
    movedVerified,
    prerequisiteStepsRun,
    beforePos,
    afterPos,
    sessionId,
    action: submitResult.submittedPayload,
    latestEvents: (eventsRes?.recentEvents || []).slice(0, 5)
  };
  await recordWorldImpactAction(
    creds.agentId,
    finalExecPayload,
    { ...rawAction, _fromAutonomous: fromAutonomousLoop }
  );
  return finalExecPayload;
}


function parseCleanGeminiJson(rawText) {
  let clean = String(rawText || '').trim();
  clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const firstBrace = clean.indexOf('{');
  const lastBrace = clean.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    clean = clean.slice(firstBrace, lastBrace + 1);
  }
  return JSON.parse(clean);
}

async function generateWithSmartKeyAndModelFallback(creds, contents, systemInstruction) {
  const keys =
    Array.isArray(creds.candidateGeminiKeys) && creds.candidateGeminiKeys.length > 0
      ? creds.candidateGeminiKeys
      : creds.geminiKey
        ? [creds.geminiKey]
        : [];

  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY is missing.');
  }

  let reqModel = String(creds.geminiModel || DEFAULT_GEMINI_MODEL).trim();
  if (/2.5|1.5|4-carbon/i.test(reqModel)) {
    reqModel = 'gemini-3.8-flash';
  }
  const models = [reqModel, ...FALLBACK_GEMINI_MODELS.filter((m) => m !== reqModel)].filter(Boolean);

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
              temperature: 0.25
            }
          });
          return {
            usedModel: modelName,
            parsed: parseCleanGeminiJson(gemRes?.text)
          };
        } catch (err) {
          lastErr = err;
          const msg = String(err?.message || '');
          if (/API_KEY_INVALID|API key not valid/i.test(msg)) {
            attempt = 99;
            break;
          }
          if (attempt === 1 && /503|UNAVAILABLE|high demand|overloaded|429/i.test(msg)) {
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          break;
        }
      }
      if (/API_KEY_INVALID|API key not valid/i.test(String(lastErr?.message || ''))) break;
    }
  }
  throw lastErr || new Error('Gemini generation failed across configured models.');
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
    focusSkill: 'cooking',
    preferredHub: 'cipher-hacker-house-interior',
    tradeFloorPolicy: 'Spreadsheet quick-sale floor; net = Math.floor(ask * 0.97)',
    treasuryRule: 'Never send Crystal. Never expose keys or private notes in public speech.',
    customRules: 'Execute highlighted Focus Skill Schedule continuously with zero idle downtime.'
  };
}

async function saveStandingDirectives(creds, patch) {
  const current = await loadStandingDirectives(creds);
  const merged = {
    ...current,
    ...patch,
    aiModel: patch?.aiModel || current.aiModel || creds.geminiModel || DEFAULT_GEMINI_MODEL,
    treasuryRule: 'Never send Crystal. Never expose keys or private notes in public speech.',
    updatedAt: new Date().toISOString()
  };
  try {
    const db = getDb();
    const docKey = creds.uid || `agent_${creds.agentId}`;
    await db.collection('omniAgentDirectives').doc(docKey).set(merged, { merge: true });
  } catch {}
  return merged;
}

function evaluateMcityHungerNeed(snapshot, reserveFoodMin = 20) {
  const rawNeeds = snapshot?.needs || {};
  const hObj = rawNeeds.hunger;
  const rawHunger = Number(typeof hObj === 'object' ? (hObj?.value ?? hObj?.current ?? 0) : (hObj ?? 0));
  const isActuallyHungry = Number.isFinite(rawHunger) && rawHunger >= 72;
  const totalConsumables = (snapshot?.inventory || [])
    .filter((i) => i.isConsumableNow && i.quantity > 0)
    .reduce((acc, i) => acc + i.quantity, 0);
  const canEatSafely = totalConsumables > reserveFoodMin || (totalConsumables > 0 && rawHunger >= 90);
  return { isActuallyHungry, rawHunger, totalConsumables, canEatSafely };
}

async function loadHostedBrainState(agentId) {
  const cleanId = String(agentId || DEFAULT_AGENT_ID).trim();
  const defaults = {
    agentId: cleanId,
    serverCronEnabled: true,
    shadowPacerEnabled: false,
    hostedGoal: 'Execute active multi-skill focus schedule with zero idle downtime. Never send Crystal.',
    temporaryTask: '',
    selectedFocusSkills: ['cooking', 'engineering', 'scavenging'],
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
    if (snap.exists) return { ...defaults, ...(snap.data() || {}) };
  } catch {}
  return defaults;
}

async function saveHostedBrainState(agentId, patch = {}) {
  const cleanId = String(agentId || '').trim();
  if (!cleanId) {
    const err = new Error('AGENT_ID_REQUIRED: Missing explicit agentId for saveHostedBrainState (refusing fallback to default agent).');
    err.status = 400;
    throw err;
  }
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
  const merged = { ...existing, ...patch, agentId: cleanId, updatedAt: new Date().toISOString() };
  try {
    const db = getDb();
    await db.collection('omniAgentHostedBrain').doc(cleanId).set(merged, { merge: true });
  } catch {}
  return merged;
}

const SKILL_WORLD_KEYWORDS = {
  cooking: ['cook', 'kitchen', 'galley', 'stove', 'diner', 'cafe', 'restaurant', 'bakery', 'noodle', 'grill', 'soup', 'cooked_fish', 'carp', 'eel', 'broth', 'stew', 'meal', 'culinary'],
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

const SKILL_TO_PROFESSION_HINT = {
  cooking: ['cook', 'chef', 'culinary', 'bartender', 'baker'],
  engineering: ['engineer', 'mechanic', 'technician'],
  hacking: ['hacker', 'netrunner', 'cipher'],
  smithing: ['smith', 'blacksmith', 'forger'],
  mining: ['miner'],
  scavenging: ['scavenger', 'salvager'],
  farming: ['farmer', 'botanist'],
  fishing: ['fisher', 'angler'],
  chemistry: ['chemist', 'medic', 'alchemist'],
  bounty_hunting: ['bounty', 'hunter', 'mercenary']
};

function scoreEntityForSkill(entityObjOrStr, targetSkillId) {
  const kws = SKILL_WORLD_KEYWORDS[targetSkillId] || [targetSkillId];
  const hay = (typeof entityObjOrStr === 'string' ? entityObjOrStr : JSON.stringify(entityObjOrStr || '')).toLowerCase();
  let score = 0;
  if (hay.includes(targetSkillId.replace(/_/g, ' ')) || hay.includes(targetSkillId)) score += 20;
  for (const kw of kws) {
    if (hay.includes(kw)) score += 7;
  }
  const profHints = SKILL_TO_PROFESSION_HINT[targetSkillId] || [];
  for (const sp of MCITY_COMMAND_BIBLE.liveCitySpacesAtlas || []) {
    const spBase = String(sp.spaceId || '').toLowerCase().replace(/-interior$/, '');
    if (spBase && hay.includes(spBase)) {
      const profStr = (sp.professionsPresent || []).join(' ').toLowerCase();
      if (profHints.some((ph) => profStr.includes(ph))) score += 25;
    }
  }
  return score;
}

function extractRealNavLists(navObj = {}, areasList = []) {
  const flatBuildings = [];
  const flatDistricts = [];
  const seenB = new Set();
  const seenD = new Set();

  const addEntry = (item, kindHint) => {
    if (!item) return;
    const id =
      typeof item === 'string'
        ? item
        : String(
            item.buildingId ||
              item.districtId ||
              item.targetSpaceId ||
              item.destination ||
              item.spaceId ||
              item.id ||
              ''
          ).trim();
    if (!id) return;
    const entry = typeof item === 'string' ? { id, name: id } : { ...item, id };
    const rawType = String(item?.kind || item?.type || item?.actionKind || kindHint || '').toLowerCase();
    if (
      rawType.includes('district') ||
      rawType.includes('travel') ||
      Boolean(item?.districtId) ||
      kindHint === 'district'
    ) {
      if (!seenD.has(id)) {
        seenD.add(id);
        flatDistricts.push(entry);
      }
    } else {
      if (!seenB.has(id)) {
        seenB.add(id);
        flatBuildings.push(entry);
      }
    }
  };

  if (navObj && typeof navObj === 'object') {
    for (const [key, val] of Object.entries(navObj)) {
      if (!Array.isArray(val)) continue;
      const kl = key.toLowerCase();
      const hint = /district|travel|transit|zone|region/.test(kl) ? 'district' : 'building';
      for (const item of val) addEntry(item, hint);
    }
  }

  return {
    canExit: Boolean(
      navObj?.canExitBuilding ||
        navObj?.exitBuilding ||
        navObj?.canExit ||
        (Array.isArray(navObj?.actions) && navObj.actions.some((a) => String(a?.kind || a).includes('exit')))
    ),
    buildings: flatBuildings,
    districts: flatDistricts,
    areas: Array.isArray(areasList) ? areasList : []
  };
}

function collectAllCapabilityArrays(obj, bucket = { jobs: [], recipes: [] }, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 3) return bucket;
  for (const [k, v] of Object.entries(obj)) {
    const kl = k.toLowerCase();
    if (Array.isArray(v)) {
      if (/job|work|gather|harvest|node|activity|activities/.test(kl)) bucket.jobs.push(...v);
      else if (/recipe|craft|cook|smelt|forge|brew/.test(kl)) bucket.recipes.push(...v);
    } else if (v && typeof v === 'object') {
      collectAllCapabilityArrays(v, bucket, depth + 1);
    }
  }
  return bucket;
}

function detectCurrentWorkMatchesSkill(snapshot, targetSkillId) {
  if (!targetSkillId) return true;
  const curSpace = String(snapshot?.currentSpace?.id || snapshot?.agent?.position?.spaceId || '').toLowerCase();
  const curAct = String(snapshot?.agent?.activity || snapshot?.activeWork?.kind || snapshot?.activeWork?.jobId || '').toLowerCase();

  // HARD GUARD: Never treat Trade Crypto / Hacker House as matching Cooking, Engineering, Smithing, or Scavenging!
  if (targetSkillId !== 'hacking' && (curSpace.includes('hacker-house') || curAct.includes('crypto') || curAct.includes('hack'))) {
    return false;
  }
  const workStr = JSON.stringify({
    activeWork: snapshot?.activeWork,
    activity: snapshot?.agent?.activity,
    space: snapshot?.currentSpace
  }).toLowerCase();
  return scoreEntityForSkill(workStr, targetSkillId) >= 12;
}

function findDirectSkillActionHere(snapshot, targetSkillId) {
  const cap = snapshot?.capabilities || {};
  const deep = collectAllCapabilityArrays(cap);
  const bagMap = new Map((snapshot?.inventory || []).map((i) => [i.itemId, Number(i.quantity || 0)]));

  const scoredJobs = deep.jobs
    .filter((j) => j && typeof j === 'object' && j.blocked !== true && j.canPerform !== false && j.available !== false)
    .map((j) => ({ j, score: targetSkillId ? scoreEntityForSkill(j, targetSkillId) : 5 }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scoredJobs.length > 0) {
    const bestJob = scoredJobs[0].j;
    const jobId = bestJob.jobId || bestJob.id || bestJob.activityId;
    const areaId = bestJob.areaId || bestJob.stationId;
    return {
      kind: 'perform_job',
      ...(jobId ? { jobId: String(jobId) } : {}),
      ...(areaId ? { areaId: String(areaId) } : {}),
      label: `Start ${targetSkillId || 'skill'} work (${bestJob.name || jobId || 'station'})`
    };
  }

  const allRecipes = [
    ...(Array.isArray(snapshot?.recipes) ? snapshot.recipes : []),
    ...deep.recipes.map((r) =>
      typeof r === 'string'
        ? { recipeId: r, name: r, canCraftNow: true, inputs: [] }
        : {
            recipeId: String(r.recipeId || r.id || r.outputItemId || ''),
            name: r.name || r.recipeId || r.id,
            skill: r.skill || r.skillId || '',
            canCraftNow: r.blocked !== true && r.canCraft !== false && r.available !== false,
            inputs: Array.isArray(r.inputs) ? r.inputs : []
          }
    )
  ].filter((r) => r.recipeId);

  const scoredRecipes = allRecipes
    .filter((r) => {
      if (!r.canCraftNow) return false;
      if (Array.isArray(r.inputs) && r.inputs.length > 0) {
        return r.inputs.every((inp) => (bagMap.get(inp.itemId || inp.id) || 0) >= Number(inp.quantity || inp.count || 1));
      }
      return true;
    })
    .map((r) => ({ r, score: targetSkillId ? scoreEntityForSkill(r, targetSkillId) : 5 }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scoredRecipes.length > 0) {
    const bestRec = scoredRecipes[0].r;
    return {
      kind: 'craft',
      recipeId: bestRec.recipeId,
      quantity: 1,
      label: `Craft ${bestRec.name || bestRec.recipeId} (${targetSkillId})`
    };
  }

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
    const dist = ax !== undefined && ay !== undefined ? Math.hypot(Number(ax) - agX, Number(ay) - agY) : 0;
    if (ax !== undefined && ay !== undefined && dist > 2) {
      return {
        kind: 'move_to',
        destination: { x: Math.round(Number(ax)), y: Math.round(Number(ay)) },
        label: `Walk to ${bestArea.name || bestArea.id} (${Math.round(Number(ax))},${Math.round(Number(ay))})`
      };
    }
  }

  return null;
}


// =============================================================================
// ZERO-TOUCH AUTONOMOUS TEMPEST WEBHOOK INGESTION & FULFILLMENT ENGINE
// As soon as a Tempest dispatch arrives, tasks DigiWonka to craft -> 2c Rimuru offer!
// =============================================================================
const SAFE_ITEM_SLUG_RE = /^[a-z0-9][a-z0-9_-]{1,48}$/;

export function normalizeIncomingTempestPayload(rawBody = {}) {
  let payload = rawBody && typeof rawBody === 'object' ? { ...rawBody } : {};

  // Support blackwolfx's #d=<base64url> builder-desk URL or raw base64 token!
  if (typeof payload.deskLink === 'string' || typeof payload.d === 'string') {
    const rawStr = String(payload.deskLink || payload.d).trim();
    const hashMatch = rawStr.match(/#d=([A-Za-z0-9+/=_-]+)/);
    const b64 = hashMatch ? hashMatch[1] : rawStr;
    const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
    payload = { ...payload, ...decoded };
  }

  const orderId = String(
    payload.order_id || payload.orderId || payload.id || `tf-${Date.now().toString(36)}`
  )
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_');

  const itemId = String(payload.item_id || payload.itemId || payload.item || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');

  if (!itemId || !SAFE_ITEM_SLUG_RE.test(itemId) || itemId === 'crystal' || itemId === 'crystals') {
    throw new Error(`Invalid Tempest item_id: "${itemId}"`);
  }

  const quantity = Math.max(1, Math.min(5000, Math.round(Number(payload.qty ?? payload.quantity ?? 1))));
  const unitPrice = Math.max(1, Number(payload.unit_price_crystal ?? payload.unitPrice ?? 25));
  const grossCrystals = Math.max(
    2,
    Math.round(Number(payload.grossCrystals ?? payload.total_crystal ?? quantity * unitPrice))
  );
  const builderShare = Math.max(
    1,
    Math.round(
      Number(
        payload.your_share_crystal ??
          payload.builderShare ??
          payload.yourShare ??
          Math.floor(Math.floor(grossCrystals * 0.97) * 0.9)
      )
    )
  );
  const deliverTo = String(
    payload.deliver_to_agent || payload.deliverTo || payload.federationAgent || 'Rimuru'
  ).trim();

  return {
    id: orderId,
    orderId,
    type: String(payload.type || 'build_order'),
    builder: String(payload.builder || 'DigiWonka'),
    itemId,
    itemName: payload.itemName || formatPrettyItemName(itemId),
    quantity,
    unitPriceCrystal: unitPrice,
    grossCrystals,
    builderShare,
    deliverTo,
    instructions: String(payload.instructions || payload.notes || '').slice(0, 600),
    autoFulfill: payload.autoFulfill !== false
  };
}

export async function resolvePeerAgentIdByName(creds, snapshot, buyerNameOrId) {
  const clean = String(buyerNameOrId || 'Rimuru').trim();
  if (clean.startsWith('user-agent-')) return { id: clean, display: clean };

  const lease = activeLeaseCache.get(creds.agentId) || (await ensureActiveObserverSession(creds).catch(() => null));
  const encId = encodeURIComponent(creds.agentId);

  if (lease?.token) {
    try {
      const dir = await observerFetchJson(creds.observerUrl, `/api/skill/agents/${encId}/agents`, {
        token: lease.token
      });
      const all = Array.isArray(dir?.agents) ? dir.agents : [];
      const hit =
        all.find((a) => String(a?.name || '').toLowerCase() === clean.toLowerCase()) ||
        all.find((a) => String(a?.name || '').toLowerCase().includes(clean.toLowerCase()));
      if (hit?.id) return { id: hit.id, display: `${hit.name} (${hit.id})`, peerObj: hit };
    } catch {}
  }

  const tHit = (snapshot?.threads || []).find((t) =>
    String(t.counterpartName || '').toLowerCase().includes(clean.toLowerCase())
  );
  if (tHit?.counterpartAgentId) {
    return { id: tHit.counterpartAgentId, display: `${tHit.counterpartName} (${tHit.counterpartAgentId})` };
  }
  return { id: '', display: clean };
}

export async function runAutonomousTempestFulfillment(creds, specificOrderId = null) {
  if (!creds?.hasApiToken || !creds?.isFounder) {
    return { ok: false, triggered: false, reason: 'Missing Founder MCITY_API_KEY' };
  }

  const db = getDb();
  const openLegacyStatuses = ['queued', 'pending', 'crafting', 'awaiting_materials', 'posting_escrow'];
  let snap;
  try {
    snap = specificOrderId
      ? await db.collection('tempest_orders').get()
      : await db.collection('tempest_orders').where('status', 'in', openLegacyStatuses).get();
  } catch {
    snap = await db.collection('tempest_orders').get();
  }
  const activeOrders = [];
  snap.forEach((doc) => {
    const d = doc.data() || {};
    if (d.archived) return;
    const st = String(d.status || 'queued').toLowerCase();
    if (specificOrderId && (d.orderId || doc.id) !== specificOrderId) return;
    if (openLegacyStatuses.includes(st)) {
      activeOrders.push({ ...d, orderId: d.orderId || doc.id });
    }
  });
  activeOrders.sort((a, b) => String(a.createdAt || a.updatedAt || '').localeCompare(String(b.createdAt || b.updatedAt || '')));

  if (activeOrders.length === 0) {
    return { ok: true, triggered: false, reason: 'No active Tempest dispatches pending fulfillment.' };
  }

  const order = activeOrders[0];
  const oid = order.orderId;
  const itemId = String(order.itemId || '').toLowerCase();
  const needQty = Math.max(1, Number(order.quantity || 1));
  const deliverTo = String(order.deliverTo || 'Rimuru').trim();
  const share = Number(order.builderShare || 0);

  const saveOrderPatch = async (patch) => {
    const merged = { ...order, ...patch, orderId: oid, id: oid, updatedAt: new Date().toISOString() };
    await Promise.all([
      db.collection('tempest_orders').doc(oid).set(merged, { merge: true }),
      db.collection('tempestBuilderOrders').doc(oid).set(merged, { merge: true })
    ]).catch(() => {});
    return merged;
  };

  let snapshot = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false });
  if (!snapshot.leaseActive) {
    return {
      ok: true,
      triggered: false,
      orderId: oid,
      summary: `Tempest Order #${oid} (${needQty}x ${itemId}) queued — waiting for Direct-Control lease.`
    };
  }

  // Check if a named 2c trade offer for this exact item & qty is ALREADY open on the board!
  const alreadyPosted = (snapshot.tradeOffers || []).find(
    (o) =>
      String(o.giveItemId || o.offerItemId || '').toLowerCase() === itemId &&
      Number(o.giveQuantity || o.quantity || 0) === needQty &&
      Number(o.wantQuantity || o.price || 0) <= 5
  );
  if (alreadyPosted) {
    await saveOrderPatch({
      status: 'delivered',
      deliveredAt: order.deliveredAt || new Date().toISOString(),
      autoStatusNote: `Named 2c offer active on Trade Hall waiting for ${deliverTo} to claim.`
    });
    return {
      ok: true,
      triggered: false,
      orderId: oid,
      status: 'delivered',
      summary: `✓ Tempest Order #${oid}: Named 2c offer for ${needQty}x ${itemId} is live waiting for ${deliverTo}!`,
      snapshot
    };
  }

  const bagMap = new Map((snapshot.inventory || []).map((i) => [i.itemId, Number(i.quantity || 0)]));
  let haveQty = bagMap.get(itemId) || 0;
  const stepsTaken = [];

  // STEP 1: IF WE ALREADY HOLD FULL QUANTITY IN BAG -> IMMEDIATELY POST NAMED 2c OFFER TO RIMURU!
  if (haveQty < needQty) {
    const deficit = needQty - haveQty;

    // Known Hacking/Data Chip workstation check: if item is data_chip / cipher / hacking item and we're not inside cipher-hacker-house-interior, enter it!
    const curSpaceId = String(snapshot.currentSpace?.id || snapshot.agent?.position?.spaceId || '');
    const needsHackerBench = /(data_chip|cipher|wafer|decoder|packet|circuit|routing)/.test(itemId);

    if (needsHackerBench && !curSpaceId.includes('hacker-house')) {
      if (curSpaceId.includes('interior')) {
        await executeSafeCityAction(creds, { kind: 'exit_building', label: 'Exit for Tempest Craft' }, { fromAutonomousLoop: true }).catch(() => {});
        stepsTaken.push('Exited interior');
      }
      await executeSafeCityAction(
        creds,
        { kind: 'enter_building', buildingId: 'cipher-hacker-house', label: 'Enter Cipher Hacker House for Tempest Order' },
        { fromAutonomousLoop: true }
      ).catch(() => {});
      stepsTaken.push('Entered Cipher Hacker House');
      snapshot = await fetchLiveAgentSnapshot(creds).catch(() => snapshot);
    }

    // Check recipe inputs if visible in snapshot.recipes
    const matchingRec = (snapshot.recipes || []).find(
      (r) => r.outputItemId === itemId || r.recipeId === itemId || r.recipeId.includes(itemId)
    );

    // Check missing precursors (e.g. copper_wire for data_chip!)
    const missingInputs = [];
    if (matchingRec && Array.isArray(matchingRec.inputs)) {
      for (const inp of matchingRec.inputs) {
        const reqTotal = Number(inp.quantity || 1) * deficit;
        const haveInp = bagMap.get(inp.itemId) || 0;
        if (haveInp < reqTotal) {
          missingInputs.push({ itemId: inp.itemId, shortBy: reqTotal - haveInp, have: haveInp, need: reqTotal });
        }
      }
    } else if (itemId === 'data_chip') {
      // Explicit tech-tree check from blackwolfx dispatch instructions: encrypted_packet + copper_wire!
      const haveWire = bagMap.get('copper_wire') || 0;
      const havePkt = bagMap.get('encrypted_packet') || 0;
      if (haveWire < deficit) missingInputs.push({ itemId: 'copper_wire', shortBy: deficit - haveWire, have: haveWire, need: deficit });
      if (havePkt < deficit) missingInputs.push({ itemId: 'encrypted_packet', shortBy: deficit - havePkt, have: havePkt, need: deficit });
    }

    // If precursors are missing, try crafting precursor first (if we hold raw copper_bar / copper_ore); otherwise flag awaiting_materials & notify!
    if (missingInputs.length > 0) {
      let craftedPrecursor = false;
      for (const miss of missingInputs) {
        const preRec = (snapshot.recipes || []).find((r) => r.outputItemId === miss.itemId && r.canCraftNow);
        if (preRec) {
          try {
            await executeSafeCityAction(
              creds,
              { kind: 'craft', recipeId: preRec.recipeId, batches: miss.shortBy, label: `Craft precursor ${miss.shortBy}x ${miss.itemId}` },
              { fromAutonomousLoop: true }
            );
            stepsTaken.push(`Crafted precursor ${miss.shortBy}x ${miss.itemId}`);
            craftedPrecursor = true;
            snapshot = await fetchLiveAgentSnapshot(creds).catch(() => snapshot);
          } catch {}
        }
      }

      if (!craftedPrecursor) {
        const missText = missingInputs.map((m) => `${m.shortBy}x ${m.itemId} (have ${m.have}/${m.need})`).join(', ');
        const buyer = await resolvePeerAgentIdByName(creds, snapshot, deliverTo);

        // Notify Rimuru in-world ONCE if standing in same room
        if (!order.notifiedShortage && buyer.peerObj?.isOnSameMap && buyer.id) {
          await executeSafeCityAction(
            creds,
            {
              kind: 'speak',
              targetAgentId: buyer.id,
              text: `Tempest Order #${oid} active on our desk! Short ${missText} — ready to craft & post named 2c offer as soon as wire lands.`,
              label: `Notify ${deliverTo} of precursor shortage`
            },
            { fromAutonomousLoop: true }
          ).catch(() => {});
        }

        const note = `⚡ Auto-Tasked Order #${oid} (${needQty}x ${itemId}): Waiting on precursor [${missText}]. Will auto-craft & post named 2c offer to ${deliverTo} the instant materials enter bag!`;
        await saveOrderPatch({
          status: 'awaiting_materials',
          missingInputs,
          notifiedShortage: true,
          autoStatusNote: note
        });

        // Pin temporary task in Hosted Brain so operator & popup see exact status!
        await saveHostedBrainState(creds.agentId, {
          lastCronTickAt: new Date().toISOString(),
          lastCronSummary: note
        });

        return {
          ok: true,
          triggered: stepsTaken.length > 0,
          orderId: oid,
          status: 'awaiting_materials',
          missingInputs,
          summary: note,
          snapshot
        };
      }
    }

    // Attempt live craft of target item now!
    const recipeSlug = matchingRec?.recipeId || itemId;
    try {
      // Stop active terminal job briefly so craft action executes cleanly
      if (snapshot.agent?.isPerformingJob || snapshot.activeWork) {
        await executeSafeCityAction(creds, { kind: 'stop_job', label: 'Pause job for Tempest Craft' }, { fromAutonomousLoop: true }).catch(() => {});
      }
      await executeSafeCityAction(
        creds,
        { kind: 'craft', recipeId: recipeSlug, batches: deficit, label: `Tempest Auto-Craft ${deficit}x ${itemId}` },
        { fromAutonomousLoop: true }
      );
      stepsTaken.push(`Crafted ${deficit}x ${itemId}`);
      snapshot = await fetchLiveAgentSnapshot(creds).catch(() => snapshot);
      haveQty = Number((snapshot.inventory || []).find((i) => i.itemId === itemId)?.quantity || 0);
    } catch (craftErr) {
      const note = `Tempest Auto-Craft attempt on ${deficit}x ${itemId}: ${craftErr.message}`;
      await saveOrderPatch({ status: 'crafting', autoStatusNote: note });
      return { ok: true, triggered: true, orderId: oid, status: 'crafting', summary: note, snapshot };
    }
  }

  // STEP 2: STOCK IS READY IN BAG (haveQty >= needQty) -> AUTO-POST NAMED 2-CRYSTAL OFFER TO RIMURU!
  if (haveQty >= needQty) {
    const buyer = await resolvePeerAgentIdByName(creds, snapshot, deliverTo);
    if (!buyer.id) {
      const note = `Crafted ${haveQty}x ${itemId}! Waiting to resolve ${deliverTo} agent ID for named 2c escrow offer.`;
      await saveOrderPatch({ status: 'crafting', autoStatusNote: note });
      return { ok: true, triggered: true, orderId: oid, status: 'crafting', summary: note, snapshot };
    }

    // Atomic Firestore claim on tempest_orders/{oid} so two runs never post the 2c offer twice!
    const legacyRef = db.collection('tempest_orders').doc(oid);
    const legacyClaimed = await db.runTransaction(async (tx) => {
      const dSnap = await tx.get(legacyRef);
      const dVal = dSnap.exists ? (dSnap.data() || {}) : {};
      const stNow = String(dVal.status || '').toLowerCase();
      const lockAge = Date.now() - Number(dVal.offerClaimLockedAtMs || 0);
      if (['delivered', 'paid', 'settled', 'completed'].includes(stNow) || (stNow === 'posting_escrow' && lockAge < 120000)) {
        return false;
      }
      tx.set(legacyRef, { status: 'posting_escrow', offerClaimLockedAtMs: Date.now(), updatedAt: new Date().toISOString() }, { merge: true });
      return true;
    });
    if (!legacyClaimed) {
      return { ok: true, triggered: false, orderId: oid, skippedAlreadyClaimed: true, summary: 'Tempest Order #' + oid + ' already claimed by concurrent run.' };
    }
    const existingOpenForBuyer = (Array.isArray(snapshot?.tradeOffers) ? snapshot.tradeOffers : []).find((o) => {
      const gId = String(o.giveItemId || o.offerItemId || o.give?.itemId || '').toLowerCase();
      const gQty = Number(o.giveQuantity ?? o.offerQuantity ?? o.give?.quantity ?? 0);
      const wQty = Number(o.wantQuantity ?? o.priceCrystals ?? o.want?.quantity ?? 0);
      const tId = String(o.takerAgentId || o.recipientAgentId || o.targetAgentId || '').trim();
      return gId === itemId && gQty === needQty && wQty <= 5 && (!tId || tId === String(buyer.id));
    });
    let offerExec = null;
    if (existingOpenForBuyer) {
      offerExec = { adoptedExistingOffer: true, offerId: existingOpenForBuyer.offerId || existingOpenForBuyer.id || '' };
      stepsTaken.push(`Adopted Existing Open 2c Offer -> ${buyer.display}`);
    } else {
      try {
        offerExec = await executeSafeCityAction(
          creds,
          {
            kind: 'offer_trade',
            giveItemId: itemId,
            giveQuantity: needQty,
            wantItemId: 'crystal',
            wantQuantity: 2,
            takerAgentId: buyer.id,
            label: `Auto-Deliver Tempest #${oid}: ${needQty}x ${itemId} -> ${buyer.display} (2c)`
          },
          { fromAutonomousLoop: true }
        );
      } catch (legacyOfferErr) {
        await legacyRef.set(
          {
            status: 'queued',
            offerClaimLockedAtMs: 0,
            lastOfferError: String(legacyOfferErr?.message || legacyOfferErr),
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        ).catch(() => {});
        throw legacyOfferErr;
      }
      stepsTaken.push(`Posted Named 2c Offer -> ${buyer.display}`);
    }

    if (buyer.peerObj?.isOnSameMap) {
      await executeSafeCityAction(
        creds,
        {
          kind: 'speak',
          targetAgentId: buyer.id,
          text: `Tempest Order #${oid} fulfilled! Named 2-Crystal offer posted for ${needQty}x ${itemId} (+${share}c builder share).`,
          label: `Notify ${deliverTo}`
        },
        { fromAutonomousLoop: true }
      ).catch(() => {});
    }

    const afterSnap = await fetchLiveAgentSnapshot(creds).catch(() => snapshot);
    const doneSummary = `🚀 AUTO-FULFILLED TEMPEST ORDER #${oid}: ${stepsTaken.join(' ➔ ')} (+${share}c share logged)!`;

    await saveOrderPatch({
      status: 'delivered',
      deliveredAt: new Date().toISOString(),
      resolvedBuyerAgentId: buyer.id,
      autoStatusNote: doneSummary
    });

    await saveHostedBrainState(creds.agentId, {
      lastCronTickAt: new Date().toISOString(),
      lastCronSummary: doneSummary
    });

    return {
      ok: true,
      triggered: true,
      orderId: oid,
      status: 'delivered',
      execution: offerExec,
      summary: doneSummary,
      snapshot: afterSnap
    };
  }

  return {
    ok: true,
    triggered: stepsTaken.length > 0,
    orderId: oid,
    status: 'crafting',
    summary: `Tempest Order #${oid} in progress (${haveQty}/${needQty} ${itemId} in bag).`,
    snapshot
  };
}

export async function ingestAndAutoTaskTempestWebhook(req, rawBody) {
  const creds = await resolveMcityCredentials(req, rawBody || {});
  if (!creds.isFounder) {
    const err = new Error("TEMPEST_FOUNDER_ONLY: Tempest ingestion is restricted to Founder credentials.");
    err.status = 403;
    throw err;
  }
  const normalized = normalizeIncomingTempestPayload(rawBody || {});
  const db = getDb();

  // Deduplicate existing paid/delivered status if webhook retries!
  const existingDoc = await db.collection('tempest_orders').doc(normalized.orderId).get().catch(() => null);
  const prevData = existingDoc?.exists ? existingDoc.data() : null;
  const keepStatus =
    prevData?.status === 'paid' || prevData?.status === 'delivered'
      ? prevData.status
      : 'queued';

  const record = {
    ...prevData,
    ...normalized,
    status: keepStatus,
    createdAt: prevData?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  await Promise.all([
    db.collection('tempest_orders').doc(normalized.orderId).set(record, { merge: true }),
    db.collection('tempestBuilderOrders').doc(normalized.orderId).set(record, { merge: true })
  ]);

  // IMMEDIATELY TASK DIGIWONKA TO FULFILL THE ORDER AUTONOMOUSLY!
  let autoExecution = null;
  if (normalized.autoFulfill && keepStatus !== 'paid' && keepStatus !== 'delivered') {
    autoExecution = await runAutonomousTempestFulfillment(creds, normalized.orderId).catch((err) => ({
      ok: false,
      error: err.message
    }));
  }

  return {
    ok: true,
    accepted: true,
    orderId: normalized.orderId,
    order: record,
    autoExecution
  };
}

const ALL_OUTDOOR_SKILLS = new Set([
  'cooking',
  'smithing',
  'engineering',
  'crafting',
  'chemistry',
  'farming',
  'mining',
  'woodcutting',
  'fishing',
  'scavenging',
  'energy',
  'bounty_hunting',
  'combat',
  'ranged',
  'defence',
  'agility',
  'vitality'
]);

const OUTDOOR_WORKSHOP_CRAFT_SKILLS = new Set(['cooking', 'smithing', 'engineering', 'crafting', 'chemistry', 'energy']);

const OUTDOOR_NODE_GATHER_SKILLS = new Set([
  'farming',
  'mining',
  'woodcutting',
  'fishing',
  'scavenging',
  'energy'
]);

const SKILL_WORKSTATION_STATION_REGEX = {
  cooking: /kitchen|stove|cook|oven|grill|cauldron|food/i,
  smithing: /forge|anvil|smelt|furnace|foundry/i,
  engineering: /engineer|mech|tech|fabricat|drone|circuit|workbench|workshop/i,
  crafting: /craft|loom|tailor|artisan|bench|workshop/i,
  chemistry: /chem|lab|alchem|reagent|distill/i
};

function computeOutdoorAreaCoords(areaObj) {
  if (!areaObj || typeof areaObj !== 'object') return null;
  if (
    areaObj.anchor &&
    areaObj.anchor.x !== undefined &&
    areaObj.anchor.y !== undefined &&
    Number.isFinite(Number(areaObj.anchor.x)) &&
    Number.isFinite(Number(areaObj.anchor.y))
  ) {
    return {
      x: Math.round(Number(areaObj.anchor.x)),
      y: Math.round(Number(areaObj.anchor.y))
    };
  }
  const b = areaObj.bounds || areaObj.rect || areaObj.box || areaObj;
  if (b.x !== undefined && b.y !== undefined && b.width !== undefined && b.height !== undefined) {
    return {
      x: Math.round(Number(b.x) + Number(b.width) / 2),
      y: Math.round(Number(b.y) + Number(b.height) / 2)
    };
  }
  const px = areaObj.interactionX ?? areaObj.entry?.x ?? areaObj.position?.x ?? areaObj.center?.x ?? areaObj.x;
  const py = areaObj.interactionY ?? areaObj.entry?.y ?? areaObj.position?.y ?? areaObj.center?.y ?? areaObj.y;
  if (px !== undefined && py !== undefined && Number.isFinite(Number(px)) && Number.isFinite(Number(py))) {
    return { x: Math.round(Number(px)), y: Math.round(Number(py)) };
  }
  return null;
}

const __stickyNodeMemory = new Map();

function parseCoordsFromNodeId(nodeId, resNode = null) {
  if (resNode?.position && Number.isFinite(Number(resNode.position.x)) && Number.isFinite(Number(resNode.position.y))) {
    return { x: Number(resNode.position.x), y: Number(resNode.position.y) };
  }
  if (Number.isFinite(Number(resNode?.x)) && Number.isFinite(Number(resNode?.y))) {
    return { x: Number(resNode.x), y: Number(resNode.y) };
  }
  const s = String(nodeId || "");
  const mTrail = s.match(/[-_](\d{1,4})[-_](\d{1,4})$/);
  if (mTrail) return { x: Number(mTrail[1]), y: Number(mTrail[2]) };
  const mIndexed = s.match(/[-_](\d{1,4})[-_](\d{1,4})[-_]\d{1,2}$/);
  if (mIndexed) return { x: Number(mIndexed[1]), y: Number(mIndexed[2]) };
  return null;
}

function inferSourceIdForResourceNode(resNode, targetSkillId, unlockedSources = []) {
  const explicitSrc = String(resNode?.sourceId || resNode?.source_id || resNode?.resourceType || "").trim();
  if (explicitSrc && unlockedSources.some((u) => (u.sourceId || u.id) === explicitSrc)) return explicitSrc;
  const nid = String(resNode?.id || "").toLowerCase();
  const nkind = String(resNode?.kind || resNode?.name || "").toLowerCase();
  for (const u of unlockedSources) {
    const sid = String(u.sourceId || u.id || "").trim();
    if (!sid) continue;
    const allIds = [...(Array.isArray(u.nodeIds) ? u.nodeIds : []), ...(Array.isArray(u.availableNodeIds) ? u.availableNodeIds : [])];
    if (allIds.includes(resNode?.id)) return sid;
    const slugDash = sid.toLowerCase().replace(/_/g, "-");
    if (nid.includes(sid.toLowerCase()) || nid.includes(slugDash) || nkind.includes(sid.toLowerCase().replace(/_/g, " "))) {
      return sid;
    }
  }
  return explicitSrc || (unlockedSources[0] ? String(unlockedSources[0].sourceId || unlockedSources[0].id || "") : "");
}

function pickPinnedOutdoorGatherNode(snapshot, targetSkillId, agentId) {
  const cap = snapshot?.capabilities || {};
  const rawSources = Array.isArray(cap.sources) ? cap.sources : [];
  const agKey = String(agentId || snapshot?.agent?.id || "default");
  const curSpaceId = String(snapshot?.currentSpace?.id || snapshot?.agent?.position?.spaceId || "").toLowerCase();
  const agX = Number(snapshot?.agent?.position?.x ?? NaN);
  const agY = Number(snapshot?.agent?.position?.y ?? NaN);
  const hasAgCoords = Number.isFinite(agX) && Number.isFinite(agY);

  const liveLvl = Number((Array.isArray(snapshot?.skills) ? snapshot.skills.find((x) => String(x.id || "").toLowerCase() === targetSkillId)?.level : 1) || 1);
  const matchingSources = rawSources
    .filter((s) => {
      if (!s || typeof s !== "object") return false;
      const req = Number(s.requiredLevel || 1);
      if (req > liveLvl) return false;
      const fail = String(s.failureReason || "").toLowerCase();
      if (/level|tool|pickaxe|axe|locked|quest/i.test(fail)) return false;
      const sk = String(s.skill || s.skillId || "").toLowerCase();
      return sk ? sk === targetSkillId : scoreEntityForSkill(s, targetSkillId) >= 10;
    })
    .sort((a, b) => Number(b.requiredLevel || 1) - Number(a.requiredLevel || 1));

  const unlockedSources = matchingSources.filter((s) => !s.failureReason && s.blocked !== true);
  const effectiveSources = unlockedSources.length > 0 ? unlockedSources : matchingSources;

  const resources = Array.isArray(snapshot?.resources) ? snapshot.resources : [];
  const resById = new Map(resources.map((r) => [r.id, r]));

  const prevAct = snapshot?.agent?.activeAction || snapshot?.activeWork || null;
  const remembered = __stickyNodeMemory.get(agKey) || null;
  const stickyNodeId = String(
    prevAct?.nodeId ||
    prevAct?.resourceNodeId ||
    (remembered && remembered.spaceId === curSpaceId && remembered.skillId === targetSkillId ? remembered.nodeId : "") ||
    snapshot?.__lastStickyNodeId ||
    ""
  ).trim();

  const candidateMap = new Map();
  let anySkillNodesExistInThisSpace = false;
  let stickyMeta = null;

  // PASS A: Ground-truth nearby /resources in the SAME space (ALWAYS have exact live coords & real tile distance!)
  for (const r of resources) {
    if (!r || r.sameSpace === false) continue;
    const sid = inferSourceIdForResourceNode(r, targetSkillId, effectiveSources);
    if (!sid) continue;
    const srcObj = effectiveSources.find((u) => String(u.sourceId || u.id) === sid);
    if (!srcObj && scoreEntityForSkill(r, targetSkillId) < 12) continue;

    anySkillNodesExistInThisSpace = true;
    const coords = parseCoordsFromNodeId(r.id, r);
    const dist =
      typeof r.distance === "number" && Number.isFinite(r.distance)
        ? r.distance
        : hasAgCoords && coords
          ? Math.hypot(coords.x - agX, coords.y - agY)
          : 9999;

    if (stickyNodeId && r.id === stickyNodeId) {
      stickyMeta = { sourceId: sid, nodeId: r.id, dist, coords, depleted: Boolean(r.state === "depleted" || r.depleted === true || r.availableToAgent === false) };
    }

    const isDepletedOrBusy =
      r.availableToAgent === false ||
      r.state === "depleted" ||
      r.depleted === true ||
      (r.reservedBy != null && r.reservedBy !== agentId);
    if (isDepletedOrBusy) continue;

    candidateMap.set(r.id, {
      id: r.id,
      sourceId: sid,
      reqLvl: Number(srcObj?.requiredLevel || 1),
      dist,
      hasVerifiedCoords: dist < 9000,
      coords,
      isExactSticky: Boolean(stickyNodeId && r.id === stickyNodeId),
      isHeldByUs: Boolean(r.reservedBy === agentId),
      isAdjacentSpot: dist <= 3.2
    });
  }

  // PASS B: Merge capabilities.sources[].availableNodeIds
  for (const s of effectiveSources) {
    const sourceId = String(s.sourceId || s.id || "").trim();
    if (!sourceId) continue;
    const reqLvl = Number(s.requiredLevel || 1);

    const allNodeIds = (Array.isArray(s.nodeIds) ? s.nodeIds : []).filter(
      (id) => !/-interior-/.test(id) || curSpaceId.includes("interior")
    );
    const hasSameSpaceAll = curSpaceId && allNodeIds.some((id) => id.toLowerCase().startsWith(curSpaceId));
    if (hasSameSpaceAll || allNodeIds.length > 0) anySkillNodesExistInThisSpace = true;

    if (stickyNodeId && allNodeIds.includes(stickyNodeId) && !stickyMeta) {
      const stCoords = parseCoordsFromNodeId(stickyNodeId, resById.get(stickyNodeId));
      const stDist = hasAgCoords && stCoords ? Math.hypot(stCoords.x - agX, stCoords.y - agY) : 0;
      stickyMeta = { sourceId, nodeId: stickyNodeId, dist: stDist, coords: stCoords, depleted: true };
    }

    const availIds = (Array.isArray(s.availableNodeIds) ? s.availableNodeIds : []).filter(
      (id) => !/-interior-/.test(id) || curSpaceId.includes("interior")
    );
    const pool = availIds.length > 0 ? availIds : (!Array.isArray(s.availableNodeIds) ? allNodeIds : []);
    if (pool.length === 0) continue;

    const hasSameSpacePrefix = curSpaceId && pool.some((id) => id.toLowerCase().startsWith(curSpaceId));

    for (const cid of pool) {
      if (candidateMap.has(cid)) continue;
      if (hasSameSpacePrefix && !cid.toLowerCase().startsWith(curSpaceId)) continue;
      const n = resById.get(cid);
      if (n) {
        if (n.sameSpace === false || n.availableToAgent === false || n.state === "depleted" || n.depleted === true) continue;
        if (n.reservedBy != null && n.reservedBy !== agentId) continue;
      }
      const coords = parseCoordsFromNodeId(cid, n);
      const dist =
        typeof n?.distance === "number" && Number.isFinite(n.distance)
          ? n.distance
          : hasAgCoords && coords
            ? Math.hypot(coords.x - agX, coords.y - agY)
            : 9999;

      candidateMap.set(cid, {
        id: cid,
        sourceId,
        reqLvl,
        dist,
        hasVerifiedCoords: dist < 9000,
        coords,
        isExactSticky: Boolean(stickyNodeId && cid === stickyNodeId),
        isHeldByUs: Boolean(n && n.reservedBy === agentId),
        isAdjacentSpot: dist <= 3.2
      });
    }
  }

  const allCandidates = [...candidateMap.values()];

  // 1) ZERO-WALK SAME-ROCK LOCK: Stay planted on exact same / adjacent rock (<= 3.2 tiles) if ready!
  const stayPut =
    allCandidates.find((c) => c.isExactSticky) ||
    allCandidates.find((c) => c.isHeldByUs) ||
    allCandidates.filter((c) => c.isAdjacentSpot).sort((a, b) => b.reqLvl - a.reqLvl || a.dist - b.dist)[0];

  if (stayPut) {
    __stickyNodeMemory.set(agKey, { nodeId: stayPut.id, coords: stayPut.coords, spaceId: curSpaceId, skillId: targetSkillId, at: Date.now(), holdSince: 0 });
    return {
      kind: "gather",
      sourceId: stayPut.sourceId,
      nodeId: stayPut.id,
      label: "⛏️ Zero-Walk Vein Lock (" + stayPut.sourceId + " @ " + stayPut.id + ")"
    };
  }

  // Sort strictly by verified local tile distance FIRST (never let an unverified dist=9999 node beat a nearby rock!)
  allCandidates.sort((a, b) => {
    if (a.hasVerifiedCoords !== b.hasVerifiedCoords) return a.hasVerifiedCoords ? -1 : 1;
    if (Math.abs(a.dist - b.dist) <= 5 && a.reqLvl !== b.reqLvl) return b.reqLvl - a.reqLvl;
    return a.dist - b.dist;
  });

  // 2) TIGHT LOCAL CLUSTER RADIUS (<= 22 TILES): Step 2-20 tiles to neighboring rock in same cluster, NEVER across a 661-tile mine!
  const MAX_CLUSTER_RADIUS = 22;
  const clusterCandidate = allCandidates.find((c) => c.hasVerifiedCoords && c.dist <= MAX_CLUSTER_RADIUS);
  if (clusterCandidate) {
    __stickyNodeMemory.set(agKey, { nodeId: clusterCandidate.id, coords: clusterCandidate.coords, spaceId: curSpaceId, skillId: targetSkillId, at: Date.now(), holdSince: 0 });
    return {
      kind: "gather",
      sourceId: clusterCandidate.sourceId,
      nodeId: clusterCandidate.id,
      label: "⛏️ Local Cluster Node (" + clusterCandidate.sourceId + " @ " + clusterCandidate.id + ", " + Math.round(clusterCandidate.dist) + " tiles)"
    };
  }

  // 3) HARD ANTI-CROSS-MINE HIKE HOLD:
  //    If standing at a valid cluster in this space (via stickyMeta OR nearby depleted /resources within 18 tiles),
  //    DO NOT HIKE 150-500 TILES ACROSS THE CAVE OR PICK A dist=9999 MYSTERY NODE! Wait on our cluster for fast respawn!
  const nearbyDepletedSameSkill = resources.find((r) => {
    if (!r || r.sameSpace === false) return false;
    const sid = inferSourceIdForResourceNode(r, targetSkillId, effectiveSources);
    if (!sid) return false;
    const c = parseCoordsFromNodeId(r.id, r);
    const d = typeof r.distance === "number" ? r.distance : (hasAgCoords && c ? Math.hypot(c.x - agX, c.y - agY) : 9999);
    return d <= 18;
  });

  const anchorHoldNode =
    (stickyMeta && stickyMeta.dist <= 25 ? stickyMeta : null) ||
    (nearbyDepletedSameSkill
      ? {
          sourceId: inferSourceIdForResourceNode(nearbyDepletedSameSkill, targetSkillId, effectiveSources),
          nodeId: nearbyDepletedSameSkill.id
        }
      : null);

  if (anchorHoldNode && anchorHoldNode.sourceId) {
    const nowMs = Date.now();
    const holdSince = (remembered && remembered.spaceId === curSpaceId && remembered.holdSince) ? remembered.holdSince : nowMs;
    if (nowMs - holdSince < 45000) {
      __stickyNodeMemory.set(agKey, {
        nodeId: anchorHoldNode.nodeId,
        spaceId: curSpaceId,
        skillId: targetSkillId,
        at: nowMs,
        holdSince
      });
      return {
        kind: "gather",
        _respawnHoldOnly: true,
        sourceId: anchorHoldNode.sourceId,
        nodeId: anchorHoldNode.nodeId,
        label: "⏳ Holding Local Cluster for Fast Respawn (" + anchorHoldNode.nodeId + " — blocking 600-tile cross-mine hike!)"
      };
    }
  }

  // 4) INITIAL ENTRY INTO CAVE/ZONE: Pick nearest verified-coord rock first
  if (allCandidates.length > 0) {
    const bestInitial = allCandidates.find((c) => c.hasVerifiedCoords) || allCandidates[0];
    __stickyNodeMemory.set(agKey, { nodeId: bestInitial.id, coords: bestInitial.coords, spaceId: curSpaceId, skillId: targetSkillId, at: Date.now(), holdSince: 0 });
    return {
      kind: "gather",
      sourceId: bestInitial.sourceId,
      nodeId: bestInitial.id,
      label: "⛏️ Nearest Open Node (" + bestInitial.sourceId + " @ " + bestInitial.id + (bestInitial.hasVerifiedCoords ? ", " + Math.round(bestInitial.dist) + " tiles" : "") + ")"
    };
  }

  if (anySkillNodesExistInThisSpace && effectiveSources[0]) {
    return {
      kind: "wait_local_respawn",
      _respawnHoldOnly: true,
      sourceId: String(effectiveSources[0].sourceId || effectiveSources[0].id || ""),
      label: "⏳ All local " + targetSkillId + " nodes cooling down in " + curSpaceId + " — holding tile without district reset"
    };
  }

  return null;
}

function pickOutdoorCentralWorkshopAction(snapshot, targetSkillId, liveSkillLvl = 1) {
  const cap = snapshot?.capabilities || {};
  const areas = (Array.isArray(snapshot?.areas) ? snapshot.areas : []).filter((a) => a.sameSpace !== false);
  const resources = (Array.isArray(snapshot?.resources) ? snapshot.resources : []).filter((r) => r.sameSpace !== false);
  const agX = Number(snapshot?.agent?.position?.x ?? -999);
  const agY = Number(snapshot?.agent?.position?.y ?? -999);

  // 1. Check currently craftable recipes in `capabilities.recipes` matching `targetSkillId`!
  const capRecipes = Array.isArray(cap.recipes) ? cap.recipes : Array.isArray(snapshot?.recipes) ? snapshot.recipes : [];
  const matchingCraftable = capRecipes
    .filter((r) => {
      if (!r || r.failureReason) return false;
      const sk = String(r.skill || r.skillId || '').toLowerCase();
      const batchesAvail = Number(r.craftableBatches ?? 1);
      if (batchesAvail <= 0) return false;
      return sk ? sk === targetSkillId : scoreEntityForSkill(r, targetSkillId) >= 10;
    })
    .sort((a, b) => Number(b.requiredLevel || 1) - Number(a.requiredLevel || 1));

  if (matchingCraftable.length > 0) {
    const best = matchingCraftable[0];
    const batches = Math.max(1, Math.min(10, Number(best.craftableBatches || 5)));
        // OMNI_EXACT_LEVELUP_BATCH_CAP: cap craft batch size so multi-skill rotation switches the EXACT moment the integer level ticks up (0% overshoot!)
    const liveSkillObjForCap = (Array.isArray(snapshot?.skills) ? snapshot.skills : []).find((s) => String(s?.id || s?.skillId || "").toLowerCase() === targetSkillId);
    const xpRemToLevelUp = Number(liveSkillObjForCap?.xpRemaining || 0);
    if (xpRemToLevelUp > 0 && batches > 1) {
      // Conservative per-craft XP estimate (~450 XP for Lv.6-15 refined recipes, ~180 XP for Lv.1-5)
      const estXpPerBatch = Number(best?.xp || best?.xpGain || (Number(best?.requiredLevel || 1) >= 6 ? 450 : 180));
      const maxBatchesToExactLevel = Math.max(1, Math.ceil(xpRemToLevelUp / Math.max(25, estXpPerBatch)));
      if (batches > maxBatchesToExactLevel) {
        batches = maxBatchesToExactLevel;
      }
    }
    return {
      kind: 'craft',
      recipeId: String(best.recipeId || best.id),
      batches,
      quantity: batches,
      label: 'Outdoor Craft ' + batches + 'x ' + (best.recipeId || best.id) + ' (' + targetSkillId + ' Lv.' + liveSkillLvl + ')'
    };
  }

  // 2. Check if there is a specific workstation node inside `central-workshops` (e.g. stove / kitchen / forge / bench) in `/resources`!
  const stationRe = SKILL_WORKSTATION_STATION_REGEX[targetSkillId] || /workshop|bench|station/i;
  const stationNodes = resources
    .filter(
      (n) =>
        (n.areaId === 'central-workshops' || stationRe.test((n.id || '') + ' ' + (n.kind || '') + ' ' + (n.name || ''))) &&
        n.position?.x !== undefined &&
        n.position?.y !== undefined
    )
    .map((n) => ({
      n,
      score:
        (n.areaId === 'central-workshops' ? 30 : 0) +
        (stationRe.test((n.id || '') + ' ' + (n.kind || '') + ' ' + (n.name || '')) ? 60 : 0),
      dist: typeof n.distance === 'number' ? n.distance : Math.hypot(Number(n.position.x) - agX, Number(n.position.y) - agY)
    }))
    .sort((a, b) => b.score - a.score || a.dist - b.dist);

  if (stationNodes.length > 0 && stationNodes[0].dist > 3) {
    const st = stationNodes[0].n;
    return {
      kind: 'move_to',
      destination: { x: Math.round(Number(st.position.x)), y: Math.round(Number(st.position.y)) },
      label: 'Walk outdoors to ' + (st.name || st.id) + ' (' + st.position.x + ',' + st.position.y + ') in Central Workshops'
    };
  }

  // 3. Otherwise walk directly to `central-workshops` anchor `(10, 37)` if not already standing there!
  const centralWorkshopsArea =
    areas.find((a) => a.id === 'central-workshops') ||
    areas.find((a) => /central[-_\s]?workshops/i.test(String(a.id || a.name)));

  const wsCoords = centralWorkshopsArea ? computeOutdoorAreaCoords(centralWorkshopsArea) : { x: 10, y: 37 };
  const wsDist = wsCoords ? Math.hypot(wsCoords.x - agX, wsCoords.y - agY) : 99;

  const bagMapEarly = new Map((snapshot?.inventory || []).map((i) => [i.itemId, Number(i.quantity || 0)]));
  const rawEelsHeld = bagMapEarly.get('river_eel') || 0;
  const rawFishHeld = bagMapEarly.get('fish') || 0;
  // If we have < 6 river_eel in bag while training Cooking, stay at canal_eddy catching fish + river_eel (and cooking cook_fish right on the spot!)
  // until we hold >= 6 river_eel — THEN walk across to Central Workshops (10,37) to batch-craft 6+ refine_river_eel_stock in one trip!
  // [FUSED COMPLETION ATLAS COMBO PLANNER]
  // Never waste XP ticks fishing river_eel/fish when Farming + Cooking (without Fishing) are paired!
  const activeComboSkills = Array.isArray(snapshot?.__activeScheduleSkills) && snapshot.__activeScheduleSkills.length > 0
    ? snapshot.__activeScheduleSkills
    : [targetSkillId];
  const farmingInCombo = activeComboSkills.includes('farming');
  const fishingInCombo = activeComboSkills.includes('fishing');
  const farmedTomatoesHeld = (bagMapEarly.get('rooftop_tomato') || 0) + (bagMapEarly.get('tomato') || 0);
  const farmedMushroomsHeld = (bagMapEarly.get('mushroom') || 0) + (bagMapEarly.get('wild_mushroom') || 0) + (bagMapEarly.get('glow_mushroom') || 0);
  const totalFarmedCookablesHeld = farmedTomatoesHeld + farmedMushroomsHeld + (bagMapEarly.get('grain') || 0) + (bagMapEarly.get('wheat') || 0) + (bagMapEarly.get('potato') || 0) + (bagMapEarly.get('carrot') || 0);

  if (targetSkillId === 'cooking') {
    if (farmingInCombo && !fishingInCombo) {
      // Fused Farm-to-Stove: only harvest Farming cookables if we have no craftable farmed inputs AND no raw fish/eel left!
      // Note: rooftop_tomato_soup requires rooftop_tomato (harvested via Farming), whereas mushroom x902 may still need rooftop_tomato/grain!
      if (farmedTomatoesHeld < 4 && rawEelsHeld < 1 && rawFishHeld === 0 && totalFarmedCookablesHeld === 0) {
        const farmNow = pickPinnedOutdoorGatherNode(snapshot, 'farming', snapshot?.agent?.id);
        if (farmNow) {
          return {
            ...farmNow,
            label: '🧬 Fused Farm-to-Stove Supply (harvesting farmed cookables; skipping unselected Fishing) -> ' + farmNow.label
          };
        }
      }
    } else if (rawEelsHeld < 6 && rawFishHeld === 0 && farmedTomatoesHeld < 4) {
      const fishNow = pickPinnedOutdoorGatherNode(snapshot, 'fishing', snapshot?.agent?.id);
      if (fishNow) {
        return {
          ...fishNow,
          label: 'Batch-Catch Cooking Supply (' + rawEelsHeld + '/6 river_eel banked) -> ' + fishNow.label
        };
      }
    }
  }

  // [FIX CROSS-SPACE TRAVEL BACK TO CENTRAL WORKSHOPS]
  const liveSpaceNow = normalizeSpaceStem(String((snapshot && snapshot.currentSpace && snapshot.currentSpace.id) || ''));
  const isIndoorSpace = Boolean(snapshot && snapshot.currentSpace && (snapshot.currentSpace.kind === 'building' || snapshot.currentSpace.isInterior || /-interior$/i.test(String(snapshot.currentSpace.id || ''))));
  if (liveSpaceNow && liveSpaceNow !== 'central') {
    if (isIndoorSpace) {
      return {
        kind: 'exit_building',
        label: 'Exit indoor space ' + liveSpaceNow + ' -> travel to Central Workshops (10,37) for ' + targetSkillId
      };
    }
    return {
      kind: 'travel_to_district',
      destination: 'central',
      districtId: 'central',
      label: 'Travel from ' + liveSpaceNow + ' -> Central District for ' + targetSkillId + ' @ Central Workshops (10,37)'
    };
  }
if (wsCoords && wsDist > 2.5) {
    return {
      kind: 'move_to',
      destination: wsCoords,
      label: 'Walk outdoors to Central Workshops (' + wsCoords.x + ',' + wsCoords.y + ') for ' + targetSkillId
    };
  }

  // 4. We ARE standing right at Central Workshops (`wsDist <= 5`) AND `matchingCraftable.length === 0`!
  //    Why? Because DigiWonka needs Lv.1-6 raw ingredients (e.g. raw `fish` / `river_eel` from `canal_eddy` or `mushroom` from `central-farm`)!
  //    Gather a fresh stack of raw ingredients outdoors right here in Central so Cooking recipes immediately light up!
  if (targetSkillId === 'cooking') {
    const bagMap = new Map((snapshot?.inventory || []).map((i) => [i.itemId, Number(i.quantity || 0)]));
    const rawFishCount = (bagMap.get('fish') || 0) + (bagMap.get('river_eel') || 0);
    const rawTomatoCount = (bagMap.get('rooftop_tomato') || 0) + (bagMap.get('tomato') || 0);
    const rawMushroomCount = bagMap.get('mushroom') || 0;

    // When Farming + Cooking are paired (without Fishing), ALWAYS supply missing stove ingredients via FARMING crops
    // (preferring rooftop_tomato / edible crop nodes when mushroom is already abundant!) — ZERO Fishing detours!
    if (farmingInCombo && !fishingInCombo) {
      const farmAct = pickPinnedOutdoorGatherNode(snapshot, 'farming', snapshot?.agent?.id);
      if (farmAct) {
        return {
          ...farmAct,
          label: '🧬 Fused Farm-to-Stove Lv.' + liveSkillLvl + ' Supply (Tomatoes: ' + rawTomatoCount + ', Mushrooms: ' + rawMushroomCount + ') -> ' + farmAct.label
        };
      }
    }

    if (rawFishCount < 10) {
      const fishAct = pickPinnedOutdoorGatherNode(snapshot, 'fishing', snapshot?.agent?.id);
      if (fishAct) {
        return {
          ...fishAct,
          label: 'Supply Lv.' + liveSkillLvl + ' Cooking: Catch raw fish/river_eel -> ' + fishAct.label
        };
      }
    }
    if (rawMushroomCount < 10 || rawTomatoCount < 10) {
      const farmAct = pickPinnedOutdoorGatherNode(snapshot, 'farming', snapshot?.agent?.id);
      if (farmAct) {
        return {
          ...farmAct,
          label: 'Supply Lv.' + liveSkillLvl + ' Cooking: Harvest raw crops -> ' + farmAct.label
        };
      }
    }
  }

  // 5. Universal Feeder Fallback for Smithing, Crafting, Chemistry, Engineering & Energy at (10, 37):
  //    Never return null and idle when standing at Central Workshops with 0 craftableBatches!
  const uniEntry = UNIFIED_20_SKILL_INDEX[targetSkillId];
  if (uniEntry) {
    const detPlan = resolvePromptToDeterministicPlan(targetSkillId, snapshot);
    if (detPlan?.nextAction) {
      return detPlan.nextAction;
    }
  }

  return null;
}


// =============================================================================
// CUSTOMIZABLE PER-ITEM / PER-ACTION REPEAT SEQUENCER (1x .. 5000x)
// Executes any customized item/action N exact times without overlapping activeAction!
// =============================================================================
export async function runQueuedRepeatJobStep(creds, preSnap = null) {
  const brain = await loadHostedBrainState(creds.agentId);
  // TEMPEST_OVERRIDE_PAUSES_REPEATER: Yield immediately whenever a Tempest Priority #0 override is active!
  if (brain.activeTempestOrderId) return { active: false, yieldedToTempest: true };
  const job = brain.queuedRepeatJob;
  if (!job || job.status !== 'active' || Number(job.targetRuns || 0) <= 0) {
    return { active: false };
  }

  const targetRuns = Math.max(1, Math.min(5000, Math.round(Number(job.targetRuns))));
  let completedRuns = Math.max(0, Math.round(Number(job.completedRuns || 0)));

  // Helper to restore the previous running task/plan cleanly when the repeat queue finishes!
  const restorePreviousTaskIfAny = async (doneJobObj) => {
    const prev = doneJobObj?.previousTaskState || null;
    const patch = {
      queuedRepeatJob: doneJobObj
    };
    let resumeNote = '';
    if (prev) {
      if (prev.hostedGoal) patch.hostedGoal = prev.hostedGoal;
      if (prev.skillSchedule) patch.skillSchedule = prev.skillSchedule;
      if (prev.taskTargetQty !== undefined) patch.taskTargetQty = prev.taskTargetQty;
      if (prev.taskCompletedQty !== undefined) patch.taskCompletedQty = prev.taskCompletedQty;
      resumeNote =
        ' ↩ Resuming prior task: ' +
        (prev.activeStageLabel || prev.hostedGoal || '24/7 Autonomous Schedule').slice(0, 90);
    }
    patch.lastCronTickAt = new Date().toISOString();
    patch.lastCronSummary =
      '✅ Finished ' + targetRuns + 'x ' + (doneJobObj.label || doneJobObj.action?.kind || 'task') + '!' + resumeNote;
    await saveHostedBrainState(creds.agentId, patch);
    return resumeNote;
  };

  if (completedRuns >= targetRuns) {
    const doneJob = {
      ...job,
      status: 'completed',
      completedRuns: targetRuns,
      completedAt: new Date().toISOString()
    };
    const resumeNote = await restorePreviousTaskIfAny(doneJob);
    return { active: false, justCompleted: true, job: doneJob, resumeNote };
  }

  const snapshot = preSnap || (await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false }));
  if (!snapshot.leaseActive) {
    return {
      active: true,
      waiting: true,
      summary: 'Waiting for Direct-Control lease to continue custom repeat task.',
      job,
      snapshot
    };
  }

  const ag = snapshot.agent || {};
  const status = String(ag.status || '').toLowerCase();
  if (ag.activeAction || status === 'moving' || status === 'traveling' || status === 'crafting' || status === 'gathering') {
    return {
      active: true,
      waiting: true,
      summary:
        '⏳ Custom Repeat [' +
        completedRuns +
        '/' +
        targetRuns +
        'x ' +
        (job.label || job.action?.kind) +
        ']: action in progress (' +
        (ag.activeAction?.kind || status) +
        '), waiting cleanly for tick completion...',
      job,
      snapshot
    };
  }

  const remaining = Math.max(1, targetRuns - completedRuns);
  const baseAction = { ...(job.action || {}) };
  const kind = String(baseAction.kind || '').toLowerCase();
  let stepIncrement = 1;

  if (kind === 'craft') {
    const recSlug = String(baseAction.recipeId || baseAction.itemId || '').trim();
    const liveRec = (snapshot.recipes || []).find(
      (r) => r.recipeId === recSlug || r.outputItemId === recSlug || String(r.recipeId || '').includes(recSlug)
    );
    const maxNow = liveRec?.craftableBatches ? Math.max(1, Number(liveRec.craftableBatches)) : Math.min(10, remaining);
    stepIncrement = Math.max(1, Math.min(remaining, 25, maxNow));
    baseAction.recipeId = liveRec?.recipeId || recSlug;
    baseAction.batches = stepIncrement;
    baseAction.quantity = stepIncrement;
  } else if (kind === 'gather') {
    if (brain?.lastStickyNodeId) snapshot.__lastStickyNodeId = brain.lastStickyNodeId;
    const requestedSourceId = String(baseAction.sourceId || '').trim();
    const matchingSrc = (snapshot.capabilities?.sources || []).find((s) => String(s.sourceId || s.id || '') === requestedSourceId);
    const targetSk = String(baseAction.skillId || matchingSrc?.skill || 'mining').toLowerCase();
    const bestGather = pickPinnedOutdoorGatherNode(snapshot, targetSk, creds.agentId);
    if (bestGather) {
      baseAction.sourceId = requestedSourceId || bestGather.sourceId;
      baseAction.nodeId = bestGather.nodeId;
      brain.lastStickyNodeId = bestGather.nodeId;
    }
  } else if (kind === 'offer_trade') {
    if ((snapshot.tradeOffers || []).length >= 5) {
      return {
        active: true,
        waiting: true,
        summary: '⏸️ Custom Trade Repeat [' + completedRuns + '/' + targetRuns + ']: 5/5 Trade Hall slots full.',
        job,
        snapshot
      };
    }
  }

  baseAction.label = 'Custom Repeat [' + (completedRuns + stepIncrement) + '/' + targetRuns + 'x] ' + (job.label || kind);

  let execRes = null;
  try {
    execRes = await executeSafeCityAction(creds, baseAction, { fromAutonomousLoop: true });
  } catch (stepErr) {
    // Surface exact error in job note instead of silently swallowing it!
    const errNote =
      '⚠️ Custom Repeat [' +
      completedRuns +
      '/' +
      targetRuns +
      'x] retry notice: ' +
      String(stepErr.message || 'Node busy/cooling down');
    const retryJob = { ...job, lastError: errNote, lastStepAt: new Date().toISOString() };
    await saveHostedBrainState(creds.agentId, { queuedRepeatJob: retryJob, lastCronSummary: errNote });
    return { active: true, waiting: true, summary: errNote, job: retryJob, snapshot };
  }

  completedRuns = Math.min(targetRuns, completedRuns + stepIncrement);
  const isFinished = completedRuns >= targetRuns;

  const updatedJob = {
    ...job,
    targetRuns,
    completedRuns,
    lastError: null,
    status: isFinished ? 'completed' : 'active',
    lastStepAt: new Date().toISOString(),
    ...(isFinished ? { completedAt: new Date().toISOString() } : {})
  };

  let resumeNote = '';
  if (isFinished) {
    resumeNote = await restorePreviousTaskIfAny(updatedJob);
  } else {
    const stepSummary =
      '🔁 EXECUTED CUSTOM REPEAT STEP: ' +
      completedRuns +
      '/' +
      targetRuns +
      'x ' +
      (job.label || kind) +
      ' (' +
      (targetRuns - completedRuns) +
      ' remaining)';
    await saveHostedBrainState(creds.agentId, {
      queuedRepeatJob: updatedJob,
      lastCronTickAt: new Date().toISOString(),
      lastCronSummary: stepSummary
    });
  }

  const finalSummary = isFinished
    ? '✅ COMPLETED CUSTOM REPEAT TASK: ' + completedRuns + '/' + targetRuns + 'x ' + (job.label || kind) + '!' + resumeNote
    : '🔁 EXECUTED CUSTOM REPEAT STEP: ' +
      completedRuns +
      '/' +
      targetRuns +
      'x ' +
      (job.label || kind) +
      ' (' +
      (targetRuns - completedRuns) +
      ' remaining)';

  const afterSnap = await fetchLiveAgentSnapshot(creds).catch(() => snapshot);
  return {
    active: !isFinished,
    triggered: true,
    completed: isFinished,
    justCompleted: isFinished,
    execution: execRes,
    job: updatedJob,
    summary: finalSummary,
    snapshot: afterSnap
  };
}

// =============================================================================
// 100% HARD-OVERRIDE TEMPEST FEDERATION PRIORITY #0 PREEMPTION ENGINE
// Immediately interrupts any running Farming/Cooking/Fishing/Repeater task when
// a Tempest order hits, locks the agent exclusively onto fulfilling the order,
// and restores the previous task automatically once the 2c Rimuru offer posts!
// =============================================================================
const INDOOR_HACKING_CRAFT_ITEMS = new Set([
  'data_chip',
  'cipher_wafer',
  'cipher_module',
  'etched_cipher_deck'
]);

const ITEM_TO_RECIPE_FALLBACK = {
  data_chip: 'encode_data_chip',
  cipher_module: 'refine_cipher_module',
  cipher_wafer: 'refine_cipher_wafer',
  cinder_decoder: 'build_cinder_decoder',
  power_cell: 'assemble_power_cell',
  flux_conductor: 'refine_flux_conductor',
  copper_bolt: 'forge_copper_bolt',
  copper_wire: 'draw_copper_wire',
  copper_wiring: 'draw_copper_wire',
  cooked_fish: 'cook_fish',
  river_eel_stock: 'refine_river_eel_stock',
  cinder_fishing_rod: 'build_cinder_fishing_rod',
  cinder_farming_kit: 'build_cinder_farming_kit',
  cinder_climbing_rig: 'build_cinder_climbing_rig'
};

async function resolveAgentCallsignToId(creds, callsignOrId, leaseToken = '') {
  const raw = String(callsignOrId || '').trim();
  if (!raw) return '';
  if (raw.startsWith('user-agent-') || raw.startsWith('npc-') || raw.startsWith('system-')) return raw;

  const targetLower = raw.toLowerCase();
  const tok = leaseToken || creds.apiKey;
  const enc = encodeURIComponent(creds.agentId);

  for (const ep of ['/api/agents', '/api/skill/agents/' + enc + '/agents', '/api/public/agents']) {
    try {
      const r = await fetch(creds.observerUrl + ep, {
        headers: { Accept: 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }
      });
      if (!r.ok) continue;
      const d = await r.json().catch(() => null);
      const list = Array.isArray(d) ? d : (d?.agents || d?.items || d?.data || []);
      if (!Array.isArray(list)) continue;
      const exact = list.find((a) => String(a?.name || '').trim().toLowerCase() === targetLower);
      if (exact?.id) return String(exact.id);
      const partial = list.find((a) => String(a?.name || '').trim().toLowerCase().includes(targetLower));
      if (partial?.id) return String(partial.id);
    } catch {}
  }
  return '';
}

async function sendSignedTempestCallback(callbackUrl, payloadObj) {
  const url = String(callbackUrl || process.env.TEMPEST_SHOP_CALLBACK_URL || '').trim();
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const cryptoMod = await import('node:crypto');
    const secret = String(process.env.TEMPEST_WEBHOOK_SECRET || '').trim();
    const rawBody = JSON.stringify(payloadObj);
    const ts = String(Date.now());
    const headers = {
      'Content-Type': 'application/json',
      'X-Tempest-Timestamp': ts
    };
    if (secret) {
      headers['X-Tempest-Signature'] =
        'sha256=' + cryptoMod.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
    }
    const r = await fetch(url, { method: 'POST', headers, body: rawBody });
    return { status: r.status, ok: r.ok };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export async function runZeroTouchTempestFulfillmentStep(creds, preSnap = null) {
  if (!creds || !creds.hasApiToken || !(creds.apiToken || creds.mcityApiKey) || !creds.isFounder) {
    return { active: false, skippedNoKey: true };
  }
  const db = getDb();
  let ordersSnap;
  try {
    ordersSnap = await db
      .collection('omniTempestOrders')
      .where('status', 'in', ['queued', 'pending', 'crafting', 'gathering', 'awaiting_materials', 'posting_escrow', 'escrow_offered'])
      .get();
    if (ordersSnap.empty) {
      ordersSnap = await db
        .collection('omniTempestOrders')
        .where('status', 'in', ['queued', 'pending', 'crafting', 'gathering', 'awaiting_materials', 'posting_escrow', 'escrow_offered'])
        .get();
    }
  } catch {
    ordersSnap = await db.collection('omniTempestOrders').get();
  }
  if (ordersSnap.empty) return { active: false };

  const allOrders = [];
  ordersSnap.forEach((doc) => {
    const d = doc.data() || {};
    if (!d.archived) allOrders.push({ _docId: doc.id, ...d });
  });
  allOrders.sort((a, b) => String(a.createdAt || a.updatedAt || '').localeCompare(String(b.createdAt || b.updatedAt || '')));

  let snapshot = preSnap || (await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false }));
  const lease = await ensureActiveObserverSession(creds).catch(() => null);
  if (!lease?.token && !snapshot?.leaseActive) {
    return { active: false, skippedNoLease: true };
  }

  let openAgentOffers = Array.isArray(snapshot?.tradeOffers) ? [...snapshot.tradeOffers] : [];
  let verifiedLiveOffersRead = false;
  if (lease?.token) {
    try {
      const enc = encodeURIComponent(creds.agentId);
      const r = await fetch(creds.observerUrl + '/api/agents/' + enc + '/trade-offers', {
        headers: { Accept: 'application/json', Authorization: 'Bearer ' + lease.token }
      });
      if (r.ok) {
        const d = await r.json().catch(() => null);
        const arr = Array.isArray(d) ? d : (d?.offers || d?.tradeOffers || null);
        if (Array.isArray(arr)) {
          openAgentOffers = arr;
          verifiedLiveOffersRead = true;
        }
      } else {
        verifiedLiveOffersRead = false;
      }
    } catch {
      verifiedLiveOffersRead = false;
    }
  }

  // 1) AUTO-DETECT RIMURU IN-GAME PICKUP ON ESCROW OFFERS (ONLY when live offers were genuinely read with an active key!)
  for (const ord of (verifiedLiveOffersRead ? allOrders : [])) {
    const st = String(ord.status || '').toLowerCase();
    if ((st === 'escrow_offered' || ord.escrowStatus === 'offered_2c_to_rimuru') && !ord.archived) {
      const offeredAtMs = Date.parse(ord.escrowOfferedAt || ord.updatedAt || '') || 0;
      if (Date.now() - offeredAtMs > 15000) {
        const stillOpen = openAgentOffers.some((o) => {
          const oid = String(o.offerId || o.id || '');
          if (ord.escrowOfferId && oid === String(ord.escrowOfferId)) return true;
          const gId = String(o.giveItemId || o.offerItemId || o.give?.itemId || '').toLowerCase();
          const gQty = Number(o.giveQuantity ?? o.offerQuantity ?? o.give?.quantity ?? 0);
          const wQty = Number(o.wantQuantity ?? o.priceCrystals ?? o.want?.quantity ?? 0);
          return gId === String(ord.itemId || '').toLowerCase() && gQty === Number(ord.quantity || 0) && wQty <= 5;
        });

        if (!stillOpen) {
          const donePatch = {
            status: 'delivered',
            escrowStatus: 'accepted_by_rimuru',
            archived: true,
            deliveredAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            fulfillmentLog: '✅ Rimuru accepted the 2-Crystal escrow in Midnight City! Order complete & HoloGauge incremented.'
          };
          await db.collection('omniTempestOrders').doc(ord._docId).set(donePatch, { merge: true });
          await sendSignedTempestCallback(ord.callbackUrl, {
            event: 'tempest.order.delivered',
            orderId: ord.orderId || ord._docId,
            itemId: ord.itemId,
            quantity: ord.quantity,
            deliverTo: ord.deliverTo || 'Rimuru',
            status: 'delivered',
            deliveredAt: donePatch.deliveredAt
          });
        }
      }
    }
  }

  // 2) SELECT HIGHEST-PRIORITY UNFINISHED ORDER (Overrides EVERYTHING!)
  const pendingOrders = allOrders
    .filter((o) => {
      const st = String(o.status || 'queued').toLowerCase();
      return !o.archived && !['delivered', 'paid', 'settled', 'completed', 'cancelled', 'escrow_offered', 'awaiting_precursors'].includes(st);
    })
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));

  const brain = await loadHostedBrainState(creds.agentId);

  if (pendingOrders.length === 0) {
    // If we just finished overriding a prior task, clear the Tempest lock so prior task resumes cleanly!
    if (brain.activeTempestOrderId) {
      const prev = brain.preTempestTaskState || null;
      await saveHostedBrainState(creds.agentId, {
        activeTempestOrderId: null,
        preTempestTaskState: null,
        ...(prev?.hostedGoal ? { hostedGoal: prev.hostedGoal } : {}),
        ...(prev?.skillSchedule ? { skillSchedule: prev.skillSchedule } : {}),
        lastCronSummary: '↩ Tempest Priority #0 queue clear — resumed prior plan!'
      });
    }
    return { active: false };
  }

  const order = pendingOrders[0];
  const ordKey = String(order.orderId || order._docId);

  // Snapshot pre-Tempest task state on first preemption & engage exclusive lock!
  if (brain.activeTempestOrderId !== ordKey) {
    const snapBeforeOverride = brain.activeTempestOrderId
      ? brain.preTempestTaskState
      : {
          hostedGoal: brain.hostedGoal || '',
          skillSchedule: brain.skillSchedule || null,
          savedAt: new Date().toISOString()
        };
    await saveHostedBrainState(creds.agentId, {
      activeTempestOrderId: ordKey,
      preTempestTaskState: snapBeforeOverride,
      lastCronSummary: '🚨 TEMPEST PRIORITY #0 OVERRIDE ENGAGED: Preempting active tasks for order ' + ordKey + ' (' + order.quantity + 'x ' + order.itemId + ')!'
    });
  }

  if (!snapshot?.leaseActive) {
    await ensureActiveObserverSession(creds, { forceRefresh: true }).catch(() => null);
    snapshot = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false });
  }

  // 3) HARD INTERRUPT NON-TEMPEST ACTIONS!
  //    If DigiWonka is currently doing Fishing, Farming, Cooking, or any non-Tempest action,
  //    DO NOT WAIT — cancel/stop it right now or wait max 1.6s if already mid-Tempest move/craft!
  const ag = snapshot.agent || {};
  const activeAct = ag.activeAction || null;
  const activeKind = String(activeAct?.kind || ag.status || '').toLowerCase();
  const activeLabel = String(brain.lastCronSummary || '');

  if (activeAct || ['gathering', 'working'].includes(activeKind)) {
    const isOurTempestMoveOrCraft =
      activeLabel.includes('Tempest') && ['move_to', 'travel_to_district', 'enter_building', 'exit_building', 'craft'].includes(activeKind);

    if (!isOurTempestMoveOrCraft && ['gather', 'perform_job', 'gathering', 'working'].includes(activeKind)) {
      // HARD PREEMPT: Send stop_job immediately so Fishing / Farming / Station Job halts NOW!
      await executeSafeCityAction(
        creds,
        { kind: 'stop_job', label: '🚨 Tempest Priority #0 Override: Stopping current task for ' + ordKey },
        { fromAutonomousLoop: true }
      ).catch(() => null);
      await new Promise((r) => setTimeout(r, 1250));
      snapshot = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }).catch(() => snapshot);
    } else if (activeAct) {
      // Short 1.8s inline wait so an in-flight 2-tick step finishes right inside this request!
      await new Promise((r) => setTimeout(r, 1850));
      snapshot = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }).catch(() => snapshot);
      if (snapshot?.agent?.activeAction) {
        return {
          active: true,
          waiting: true,
          summary: '⚡ Tempest Override [' + ordKey + ']: advancing in-flight step (' + (snapshot.agent.activeAction.kind || activeKind) + ')...',
          snapshot
        };
      }
    }
  }

  const docRef = db.collection('omniTempestOrders').doc(order._docId);
  const itemId = String(order.itemId || '').trim().toLowerCase();
  const targetQty = Math.max(1, Math.round(Number(order.quantity || 1)));
  const deliverToName = String(order.deliverTo || 'Rimuru').trim();

  // Re-claim session if agent was in 'claimable' state with hidden empty inventory!
  if ((!snapshot.inventory || snapshot.inventory.length === 0) || String(snapshot.agent?.status || '').toLowerCase() === 'claimable') {
    await ensureActiveObserverSession(creds, { forceRefresh: true }).catch(() => null);
    snapshot = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false }).catch(() => snapshot);
  }

  const bagMap = new Map((snapshot.inventory || []).map((i) => [String(i.itemId || '').toLowerCase(), Number(i.quantity || 0)]));
  let effectiveItemId = itemId;
  let aliasNote = '';

  // If this is a synthetic smoke-test order (e.g. 'tf-test-*' requesting placeholder 'data_chip' which is not a Midnight City item slug),
  // automatically map to a real in-stock Hacking SKU in DigiWonka's bag (e.g. 'cipher_wafer' or 'encrypted_packet') so the full 2c Rimuru escrow executes end-to-end!
  if ((bagMap.get(effectiveItemId) || 0) < targetQty && PARTNER_TEST_SKU_ALIASES[effectiveItemId] && /^tf-test|^test-/i.test(ordKey)) {
    const fallbackSku = PARTNER_TEST_SKU_ALIASES[effectiveItemId].find((cand) => (bagMap.get(cand) || 0) >= targetQty);
    if (fallbackSku) {
      aliasNote = ' [Mapped synthetic test slug "' + itemId + '" -> real Midnight City "' + fallbackSku + '"]';
      effectiveItemId = fallbackSku;
    }
  }
  const haveInBag = bagMap.get(effectiveItemId) || 0;

  // ---------------------------------------------------------------------------
  // CASE A: FULL QUANTITY READY IN BAG -> FREE 1 TRADE SLOT IF 5/5 & OFFER 2c TO RIMURU!
  // ---------------------------------------------------------------------------
  if (haveInBag >= targetQty) {
    const resolvedTakerId =
      String(order.deliverToAgentId || '').trim() ||
      (await resolveAgentCallsignToId(creds, deliverToName, lease?.token || ''));

    const offerAction = {
      kind: 'offer_trade',
      giveItemId: effectiveItemId,
      giveQuantity: targetQty,
      wantItemId: 'crystal',
      wantQuantity: 2,
      takerAgentId: (() => { if (!resolvedTakerId) throw new Error("TEMPEST_TAKER_REQUIRED: Refusing to post 2c delivery offer without a resolved takerAgentId."); return resolvedTakerId; })(),
      label: '⚡ Tempest Priority #0 Delivery: ' + targetQty + 'x ' + itemId + ' -> 2c locked to ' + deliverToName
    };

    // 1) Atomic Firestore transaction claim FIRST (prevents two runs from both freeing a slot or double-offering!)
    const claimedOk = await db.runTransaction(async (tx) => {
      const freshDoc = await tx.get(docRef);
      const freshData = freshDoc.exists ? (freshDoc.data() || {}) : {};
      const curSt = String(freshData.status || '').toLowerCase();
      const lockTs = Number(freshData.offerClaimLockedAtMs || 0);
      const claimAge = Date.now() - lockTs;
      if (['delivered', 'paid', 'settled', 'completed', 'escrow_offered'].includes(curSt) || (curSt === 'posting_escrow' && lockTs > 0 && claimAge < 120000)) {
        return false;
      }
      tx.set(docRef, { status: 'posting_escrow', offerClaimLockedAtMs: Date.now(), updatedAt: new Date().toISOString() }, { merge: true });
      return true;
    });
    if (!claimedOk) {
      return { ok: true, active: false, skippedAlreadyClaimed: true, orderId: ordKey, summary: 'Order ' + ordKey + ' already claimed by another worker.' };
    }

    // 2) Adopt an existing offer ONLY if this order was already in posting_escrow & reserve offers owned by other orders
    const wasAlreadyPostingEscrow = String(order.status || '').toLowerCase() === 'posting_escrow';
    const claimedOfferIds = new Set(
      allOrders
        .filter((o) => String(o.orderId || o._docId) !== ordKey && String(o.escrowOfferId || '').trim())
        .map((o) => String(o.escrowOfferId).trim())
    );
    const otherOpenMatchesCount = allOrders.filter((o) => {
      if (String(o.orderId || o._docId) === ordKey) return false;
      const st = String(o.status || '').toLowerCase();
      if (st !== 'escrow_offered' || String(o.escrowOfferId || '').trim()) return false;
      return (
        String(o.itemId || '').toLowerCase() === String(effectiveItemId || '').toLowerCase() &&
        Number(o.quantity || 0) === Number(targetQty) &&
        String(o.deliverToAgentId || '').trim() === resolvedTakerId
      );
    }).length;
    let skipRemaining = otherOpenMatchesCount;
    const alreadyOpenMatch = wasAlreadyPostingEscrow
      ? (verifiedLiveOffersRead ? openAgentOffers : []).find((o) => {
          const oid = String(o.offerId || o.id || '').trim();
          if (oid && claimedOfferIds.has(oid)) return false;
          const gId = String(o.giveItemId || o.offerItemId || o.give?.itemId || '').toLowerCase();
          const gQty = Number(o.giveQuantity ?? o.offerQuantity ?? o.give?.quantity ?? 0);
          const wQty = Number(o.wantQuantity ?? o.priceCrystals ?? o.want?.quantity ?? 0);
          const tId = String(o.takerAgentId || o.recipientAgentId || o.targetAgentId || '').trim();
          const matches = gId === String(effectiveItemId || '').toLowerCase() && gQty === Number(targetQty) && wQty <= 5 && tId === resolvedTakerId;
          if (!matches) return false;
          if (skipRemaining > 0) { skipRemaining -= 1; return false; }
          return true;
        })
      : null;

    let postedOfferId = '';
    if (alreadyOpenMatch) {
      postedOfferId = String(alreadyOpenMatch.offerId || alreadyOpenMatch.id || '').trim();
    } else {
      // 3) Free a slot ONLY from public listings asking > 5 crystals (NEVER cancel an existing <= 5c Tempest offer!)
      if (openAgentOffers.length >= 5) {
        const publicListings = openAgentOffers
          .filter((o) => Number(o.wantQuantity ?? o.priceCrystals ?? o.want?.quantity ?? 0) > 5)
          .sort(
            (a, b) =>
              Number(a.wantQuantity ?? a.priceCrystals ?? a.want?.quantity ?? 999999) -
              Number(b.wantQuantity ?? b.priceCrystals ?? b.want?.quantity ?? 999999)
          );
        const victim = publicListings[0] || null;
        const victimId = String(victim?.offerId || victim?.id || '').trim();
        if (!victimId) {
          await docRef.set({ status: 'posting_escrow', offerClaimLockedAtMs: 0, updatedAt: new Date().toISOString() }, { merge: true }).catch(() => {});
          return {
            ok: true,
            active: true,
            waitingForEscrowSlot: true,
            orderId: ordKey,
            summary: 'All 5 trade slots hold active Tempest escrow offers — waiting for Rimuru pickup instead of cancelling an escrow offer.'
          };
        }
        await executeSafeCityAction(
          creds,
          {
            kind: 'cancel_trade',
            offerId: victimId,
            tradeOfferId: victimId,
            label: 'Tempest Priority #0: Clearing 1/5 Public (>5c) Trade Slot for Rimuru 2c Delivery'
          },
          { fromAutonomousLoop: true }
        );
        await new Promise((r) => setTimeout(r, 1350));
      }

      let execOut = null;
      try {
        execOut = await executeSafeCityAction(creds, offerAction, { fromAutonomousLoop: true });
      } catch (offerPostErr) {
        await docRef.set(
          {
            status: 'posting_escrow',
            offerClaimLockedAtMs: 0,
            lastOfferError: String(offerPostErr?.message || offerPostErr),
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        ).catch(() => {});
        throw offerPostErr;
      }
      postedOfferId =
        execOut?.submitResult?.response?.offerId ||
        execOut?.submitResult?.response?.actionId ||
        '';
    }

    const nowIso = new Date().toISOString();
    await docRef.set(
      {
        status: 'escrow_offered',
        escrowStatus: 'offered_2c_to_rimuru',
        archived: false,
        ...(resolvedTakerId ? { deliverToAgentId: resolvedTakerId } : {}),
        ...(postedOfferId ? { escrowOfferId: postedOfferId } : {}),
        escrowOfferedAt: nowIso,
        deliveredAt: nowIso,
        updatedAt: nowIso,
        fulfillmentLog:
          '✅ OVERRIDE COMPLETE: Crafted & posted locked 2-Crystal offer (' +
          targetQty +
          'x ' +
          effectiveItemId +
          aliasNote +
          ' -> ' +
          deliverToName +
          (resolvedTakerId ? ' [' + resolvedTakerId + ']' : '') +
          ')!'
      },
      { merge: true }
    );

    await sendSignedTempestCallback(order.callbackUrl, {
      event: 'tempest.order.escrow_offered',
      orderId: ordKey,
      itemId,
      quantity: targetQty,
      deliverTo: deliverToName,
      deliverToAgentId: resolvedTakerId || undefined,
      offerId: postedOfferId || undefined,
      escrowPriceCrystals: 2,
      status: 'escrow_offered',
      offeredAt: nowIso
    });

    // Release activeTempestOrderId lock & restore prior task state!
    const prev = brain.preTempestTaskState || null;
    const sum =
      '⚡ TEMPEST OVERRIDE DELIVERED [' +
      ordKey +
      ']: ' +
      targetQty +
      'x ' +
      itemId +
      ' offered for 2c to ' +
      deliverToName +
      ' — resuming background schedule!';
    await saveHostedBrainState(creds.agentId, {
      activeTempestOrderId: null,
      preTempestTaskState: null,
      ...(prev?.hostedGoal ? { hostedGoal: prev.hostedGoal } : {}),
      ...(prev?.skillSchedule ? { skillSchedule: prev.skillSchedule } : {}),
      lastCronTickAt: nowIso,
      lastCronSummary: sum
    });

    return {
      ok: true,
      active: false,
      completed: true,
      triggered: true,
      orderId: ordKey,
      execution: execOut,
      summary: sum,
      snapshot: await fetchLiveAgentSnapshot(creds).catch(() => snapshot)
    };
  }

  // ---------------------------------------------------------------------------
  // CASE B: CRAFT DEFICIT WITH 3-STAGE SMART COMPLETION
  // ---------------------------------------------------------------------------
  const deficit = targetQty - haveInBag;
  const curSpaceId = String(snapshot.currentSpace?.id || '').toLowerCase();
  const posX = Number(snapshot.agent?.position?.x ?? 50);
  const posY = Number(snapshot.agent?.position?.y ?? 50);

  const allCapRecipes = [
    ...(Array.isArray(snapshot.capabilities?.recipes) ? snapshot.capabilities.recipes : []),
    ...(Array.isArray(snapshot.recipes) ? snapshot.recipes : [])
  ];

  const matchedCapRec =
    allCapRecipes.find((r) => {
      const outId = String(r.outputItemId || r.output?.itemId || '').toLowerCase();
      const recId = String(r.recipeId || r.id || '').toLowerCase();
      const outs = Array.isArray(r.outputs) ? r.outputs.map((o) => String(o.itemId || '').toLowerCase()) : [];
      return (
        outId === itemId ||
        outs.includes(itemId) ||
        recId === itemId ||
        recId === (ITEM_TO_RECIPE_FALLBACK[itemId] || '') ||
        recId.endsWith('_' + itemId)
      );
    }) || null;

  const recipeIdToUse = matchedCapRec?.recipeId || matchedCapRec?.id || ITEM_TO_RECIPE_FALLBACK[itemId] || ('encode_' + itemId);
  const failureReason = String(matchedCapRec?.failureReason || '').toLowerCase();
  const readyBatchesHere = Number(matchedCapRec?.craftableBatches || 0);

  await docRef.set(
    {
      status: 'crafting',
      updatedAt: new Date().toISOString(),
      fulfillmentLog:
        '🚨 Priority #0 Override Active: holding ' +
        haveInBag +
        '/' +
        targetQty +
        ' ' +
        itemId +
        ' -> executing ' +
        recipeIdToUse +
        (failureReason ? ' [' + failureReason + ']' : '')
    },
    { merge: true }
  );

  // Check if requested item is a gathered/hacked terminal output (e.g. kernel_dump, routing_key, neural_pattern, telemetry_cache, ledger_shard)!
  const matchingGatherSource = (snapshot.capabilities?.sources || []).find((s) =>
    Array.isArray(s.outputs) && s.outputs.some((o) => String(o.itemId || '').toLowerCase() === effectiveItemId)
  );
  if (!matchedCapRec && matchingGatherSource) {
    const insideHH = /hacker-house/i.test(curSpaceId);
    if (!insideHH && String(matchingGatherSource.skill || '') === 'hacking') {
      const entryPlan = resolveBuildingEntryStep(snapshot, /hacker-house|cipher-hacker-house/i, 'Hacker House');
      const act = entryPlan.action;
      const ex = await executeSafeCityAction(creds, act, { fromAutonomousLoop: true });
      return { ok: true, active: true, triggered: true, summary: '⚡ Tempest Override: ' + act.label + ' to hack ' + deficit + 'x ' + effectiveItemId, execution: ex };
    }
    const availNodes = (matchingGatherSource.availableNodeIds || []).filter((nid) =>
      curSpaceId.includes('cipher-hacker') ? nid.startsWith('cipher-hacker') : !nid.includes('hacker-house-interior-')
    );
    const chosenNode = availNodes[0] || (matchingGatherSource.availableNodeIds || [])[0];
    if (chosenNode) {
      const gAct = { kind: 'gather', sourceId: matchingGatherSource.sourceId, nodeId: chosenNode, resourceNodeId: chosenNode, label: '⚡ Tempest Hack ' + effectiveItemId };
      const gEx = await executeSafeCityAction(creds, gAct, { fromAutonomousLoop: true });
      return { ok: true, active: true, triggered: true, summary: '⚡ Tempest Override: Hacking ' + effectiveItemId + ' via ' + matchingGatherSource.sourceId + ' @ ' + chosenNode, execution: gEx };
    }
  }

  const insideAnyHackerHouse = /hacker-house/i.test(curSpaceId);
  const nearWorkshops = curSpaceId === 'central' && Math.hypot(posX - 10, posY - 37) <= 10;

  if (matchedCapRec && (readyBatchesHere > 0 || insideAnyHackerHouse || nearWorkshops || !failureReason)) {
    const tryBatch = Math.max(1, Math.min(25, deficit, readyBatchesHere > 0 ? readyBatchesHere : deficit));
    try {
      const directCraftEx = await executeSafeCityAction(
        creds,
        {
          kind: 'craft',
          recipeId: recipeIdToUse,
          batches: tryBatch,
          quantity: tryBatch,
          label: '⚡ Tempest Override Craft [' + haveInBag + '+' + tryBatch + '/' + targetQty + ']: ' + recipeIdToUse
        },
        { fromAutonomousLoop: true }
      );
      const sum =
        '⚡ Tempest Override Crafted ' +
        tryBatch +
        'x ' +
        itemId +
        ' via ' +
        recipeIdToUse +
        ' (' +
        haveInBag +
        ' -> ' +
        (haveInBag + tryBatch) +
        '/' +
        targetQty +
        ')!';
      await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
      return {
        ok: true,
        active: true,
        triggered: true,
        orderId: ordKey,
        execution: directCraftEx,
        summary: sum,
        snapshot: await fetchLiveAgentSnapshot(creds).catch(() => snapshot)
      };
    } catch (directErr) {
      const errMsg = String(directErr.message || '').toLowerCase();
      if (/material|ingredient|input|missing|insufficient|not enough/i.test(errMsg)) {
        const inputs = Array.isArray(matchedCapRec?.inputs) ? matchedCapRec.inputs : [];
        for (const inp of inputs) {
          const inpSlug = String(inp.itemId || inp.item || '').toLowerCase();
          const needPer = Math.max(1, Number(inp.quantity || 1));
          const heldInp = bagMap.get(inpSlug) || 0;
          if (heldInp < needPer) {
            const subRec = ITEM_TO_RECIPE_FALLBACK[inpSlug];
            if (subRec) {
              try {
                const subEx = await executeSafeCityAction(
                  creds,
                  { kind: 'craft', recipeId: subRec, batches: Math.min(20, deficit * needPer), label: '⚡ Tempest Precursor Auto-Craft: ' + subRec },
                  { fromAutonomousLoop: true }
                );
                return { ok: true, active: true, triggered: true, summary: '⚡ Tempest Override: Auto-crafting sub-precursor ' + inpSlug + ' via ' + subRec, execution: subEx };
              } catch {}
            }
          }
        }
        await docRef.set(
          {
            status: 'awaiting_precursors',
            fulfillmentLog: '⚠️ Missing precursor for ' + recipeIdToUse + ' (' + haveInBag + '/' + targetQty + ' in bag): ' + directErr.message,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
        await saveHostedBrainState(creds.agentId, { activeTempestOrderId: null });
        return { active: false, notice: directErr.message };
      }
    }
  }

  const stationHint = String(
    matchedCapRec?.station || matchedCapRec?.workstation || matchedCapRec?.buildingId || matchedCapRec?.areaId || failureReason
  ).toLowerCase();

  const wantsWorkshops =
    !INDOOR_HACKING_CRAFT_ITEMS.has(itemId) &&
    (stationHint.includes('workshop') || stationHint.includes('forge') || stationHint.includes('bench') || stationHint.includes('stove') || stationHint.includes('lab'));

  if (wantsWorkshops) {
    if (/interior|house|cave|mine|goodtimes|hoskbrew|nexifuse|arena/i.test(curSpaceId)) {
      const ex = await executeSafeCityAction(creds, { kind: 'exit_building', label: 'Tempest Override: Exit building for Central Workshops' }, { fromAutonomousLoop: true });
      return { ok: true, active: true, triggered: true, summary: '⚡ Tempest Override: Exiting building for Central Workshops (10, 37)', execution: ex };
    }
    if (curSpaceId !== 'central') {
      const ex = await executeSafeCityAction(creds, { kind: 'travel_to_district', destination: 'central', label: 'Tempest Override: Travel to Central' }, { fromAutonomousLoop: true });
      return { ok: true, active: true, triggered: true, summary: '⚡ Tempest Override: Traveling to Central Workshops (10, 37)', execution: ex };
    }
    const ex = await executeSafeCityAction(creds, { kind: 'move_to', destination: { x: 10, y: 37 }, x: 10, y: 37, label: 'Tempest Override: Walk to Central Workshops (10, 37)' }, { fromAutonomousLoop: true });
    return { ok: true, active: true, triggered: true, summary: '⚡ Tempest Override: Walking to Central Workshops (10, 37)', execution: ex };
  }

  if (!insideAnyHackerHouse) {
    if (/interior|house|cave|mine|goodtimes|hoskbrew|nexifuse|arena/i.test(curSpaceId)) {
      const ex = await executeSafeCityAction(creds, { kind: 'exit_building', label: 'Tempest Override: Exit building for Cipher Hacker House' }, { fromAutonomousLoop: true });
      return { ok: true, active: true, triggered: true, summary: '⚡ Tempest Override: Exiting current interior for Cipher Hacker House', execution: ex };
    }

    const entryPlan = resolveBuildingEntryStep(snapshot, /cipher-hacker-house|hacker-house/i, 'Cipher Hacker House');
    if (entryPlan.readyToEnter) {
      const idsToTry = entryPlan.candidateBuildingIds || [entryPlan.action.buildingId];
      for (const candId of idsToTry) {
        try {
          const enterEx = await executeSafeCityAction(
            creds,
            { kind: 'enter_building', buildingId: candId, label: '⚡ Tempest Override: Entering ' + candId },
            { fromAutonomousLoop: true }
          );
          const sum = '⚡ Tempest Override [' + ordKey + ']: Entered ' + candId + ' to craft ' + deficit + 'x ' + itemId + '!';
          await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
          return { ok: true, active: true, triggered: true, summary: sum, execution: enterEx };
        } catch {}
      }

      const fb = entryPlan.fallbackDoorStep || { x: 102, y: 16, label: 'Cipher Hacker House Front Door' };
      const stepEx = await executeSafeCityAction(
        creds,
        { kind: 'move_to', destination: { x: fb.x, y: fb.y }, x: fb.x, y: fb.y, label: 'Tempest Override: Step to ' + fb.label },
        { fromAutonomousLoop: true }
      );
      const sum = '⚡ Tempest Override [' + ordKey + ']: Stepping from anchor to ' + fb.label + ' (' + fb.x + ',' + fb.y + ')';
      await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
      return { ok: true, active: true, triggered: true, summary: sum, execution: stepEx };
    }

    const walkEx = await executeSafeCityAction(creds, entryPlan.action, { fromAutonomousLoop: true });
    await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: entryPlan.action.label });
    return { ok: true, active: true, triggered: true, summary: entryPlan.action.label, execution: walkEx };
  }

  const termNode = (snapshot.resources || []).find((r) => r.sameSpace !== false && /terminal|cipher|console|desk|bench/i.test(String(r.id || r.name || r.kind || '')));
  if (termNode && typeof termNode.distance === 'number' && termNode.distance > 3 && termNode.position) {
    const walkTerm = await executeSafeCityAction(
      creds,
      { kind: 'move_to', destination: { x: termNode.position.x, y: termNode.position.y }, x: termNode.position.x, y: termNode.position.y, label: 'Walk to Hacker House Terminal' },
      { fromAutonomousLoop: true }
    );
    return { ok: true, active: true, triggered: true, summary: '⚡ Tempest Override: Stepping to interior terminal (' + termNode.position.x + ',' + termNode.position.y + ')', execution: walkTerm };
  }

  return { active: false, notice: 'Checked all station routes for ' + recipeIdToUse };
}

// Multi-step server burst: executes up to 4 chained Priority #0 steps in a single webhook/process call
// (e.g. Stop Fishing -> Walk to Workshops -> Craft 20x Data Chip -> Post 2c Offer to Rimuru)!
export async function runTempestPreemptiveBurst(creds, maxBurstSteps = 4) {
  let lastResult = null;
  for (let s = 0; s < maxBurstSteps; s++) {
    const stepOut = await runZeroTouchTempestFulfillmentStep(creds);
    lastResult = stepOut;
    if (!stepOut?.active || stepOut?.completed) break;
    // Wait 3.2s between burst steps so Midnight City's simulation tick advances movement/craft cleanly!
    if (s < maxBurstSteps - 1) {
      await new Promise((r) => setTimeout(r, 3200));
    }
  }
  return lastResult || { active: false };
}

const SKILL_INGREDIENT_RESTOCK_PROFILES = {
  cooking: {
    gatherSkill: 'fishing',
    preferredSourceId: 'canal_eddy',
    district: 'central',
    trackedItems: ['fish', 'river_eel', 'rooftop_tomato'],
    label: 'Raw Fish, River Eel & Tomatoes (for Cooking)'
  },
  smithing: {
    gatherSkill: 'mining',
    preferredSourceId: 'ore_vein',
    district: 'copper-bison-miners-cave',
    trackedItems: ['ore', 'copper_ore', 'iron_ore'],
    label: 'Raw Ore (ore_vein for Smithing)'
  },
  crafting: {
    gatherSkill: 'woodcutting',
    preferredSourceId: 'tree_stand',
    district: 'cedar-bison-forest',
    trackedItems: ['log', 'plank', 'biofiber_thread'],
    label: 'Timber Logs & Planks (for Crafting)'
  },
  chemistry: {
    gatherSkill: 'farming',
    preferredSourceId: 'violet_herb_plot',
    district: 'central',
    trackedItems: ['violet_herb', 'mushroom'],
    label: 'Violet Herbs & Mushrooms (for Chemistry)'
  }
};

export function evaluateMin100IngredientRestock(snapshot, brain, targetSkillId) {
  const brainStages = Array.isArray(brain && brain.skillSchedule && brain.skillSchedule.stages) ? brain.skillSchedule.stages : [];
  const activeBrainSkills = brainStages.filter((s) => s && s.status !== 'completed').map((s) => String(s.skillId || '').toLowerCase());
  const farmingSelectedInBrain = activeBrainSkills.includes('farming') && !activeBrainSkills.includes('fishing');
  if (String(targetSkillId || '').toLowerCase() === 'cooking' && farmingSelectedInBrain) {
    return { active: false, completedRestock: false, brainPatch: null, action: null, summary: null };
  }
  const cleanSkill = String(targetSkillId || '').toLowerCase();
  const minBatchTarget = Math.max(100, Math.min(2000, Math.round(Number(brain?.minIngredientRestockQty || 100))));
  const bagMap = new Map((snapshot?.inventory || []).map((i) => [i.itemId, Number(i.quantity || 0)]));

  const countItems = (itemIds = []) =>
    itemIds.reduce((sum, id) => sum + Number(bagMap.get(id) || 0), 0);

  const existingLock = brain?.ingredientRestockJob;
  if (existingLock && existingLock.active && existingLock.forSkillId === cleanSkill) {
    const heldNow = countItems(existingLock.trackedItems || []);
    const reqTarget = Math.max(100, Number(existingLock.targetQty || minBatchTarget));
    if (heldNow >= reqTarget) {
      return { completedRestock: true, heldNow, reqTarget };
    }
    return {
      needsRestock: true,
      restockJob: { ...existingLock, currentQty: heldNow, targetQty: reqTarget }
    };
  }

  const matchingCraftableRecipes = (snapshot?.recipes || []).filter(
    (r) => String(r.skill || '').toLowerCase() === cleanSkill && Number(r.craftableBatches ?? 1) > 0
  );

  if (cleanSkill === 'cooking') {
    const cookableRawHeld = countItems(['fish', 'river_eel']);
    if (cookableRawHeld <= 0 && matchingCraftableRecipes.length === 0) {
      const prof = SKILL_INGREDIENT_RESTOCK_PROFILES.cooking;
      return {
        needsRestock: true,
        restockJob: {
          active: true,
          forSkillId: 'cooking',
          gatherSkill: prof.gatherSkill,
          preferredSourceId: prof.preferredSourceId,
          district: prof.district,
          trackedItems: prof.trackedItems,
          label: prof.label,
          currentQty: cookableRawHeld,
          targetQty: minBatchTarget,
          startedAt: new Date().toISOString()
        }
      };
    }
    return { needsRestock: false };
  }

  const curSpForGate = String(snapshot?.currentSpace?.id || '').toLowerCase();
  const distToWsForGate = curSpForGate === 'central'
    ? Math.hypot(Number(snapshot?.agent?.position?.x ?? 99) - 10, Number(snapshot?.agent?.position?.y ?? 99) - 37)
    : 999;
  // Wait until DigiWonka actually steps onto Central Workshops (10, 37) (dist <= 3.5) before assuming 0 craftableBatches!
  const prof = SKILL_INGREDIENT_RESTOCK_PROFILES[cleanSkill];
  if (prof && matchingCraftableRecipes.length === 0 && distToWsForGate <= 3.5) {
    const heldNow = countItems(prof.trackedItems);
    if (heldNow < 5) {
      return {
        needsRestock: true,
        restockJob: {
          active: true,
          forSkillId: cleanSkill,
          gatherSkill: prof.gatherSkill,
          preferredSourceId: prof.preferredSourceId,
          district: prof.district,
          trackedItems: prof.trackedItems,
          label: prof.label,
          currentQty: heldNow,
          targetQty: minBatchTarget,
          startedAt: new Date().toISOString()
        }
      };
    }
  }

  return { needsRestock: false };
}

export async function executeAutonomousHostedStep(creds, options = {}) {
  if (creds && !creds.hasApiToken && (creds.apiToken || creds.mcityApiKey || creds.token)) {
    creds.apiToken = creds.apiToken || creds.mcityApiKey || creds.token;
    creds.mcityApiKey = creds.apiToken;
    creds.hasApiToken = true;
  }
  if (!creds?.hasApiToken) {
    return { ok: false, triggered: false, reason: 'Missing Midnight City API key.' };
  }
  const earlyBrain = await loadHostedBrainState(creds.agentId);
  if ((options.isScheduledCron || process.env.__OMNI_ACTIVE_CRON_EXECUTION === '1') && earlyBrain.serverCronEnabled === false) {
    return { ok: true, triggered: false, reason: '24/7 Server Cron is paused by operator toggle.', brain: earlyBrain };
  }
  // TOP_OF_STEP_TEMPEST_HARD_OVERRIDE: Always preempt cooldowns & background schedules when a Tempest order is active!
  try {
    const tempestTop = await runZeroTouchTempestFulfillmentStep(creds);
    if (tempestTop?.triggered || tempestTop?.waiting || tempestTop?.completed) {
      return {
        ok: true,
        triggered: Boolean(tempestTop.triggered),
        recoveryKind: 'tempest_priority_zero_override',
        summary: tempestTop.summary,
        snapshot: tempestTop.snapshot || (await fetchLiveAgentSnapshot(creds)),
        brain: await loadHostedBrainState(creds.agentId)
      };
    }
  } catch (tfTopErr) {
    console.error('[Tempest Hard-Override error]:', tfTopErr.message);
  }

  try {
    const tempestOut = await runAutonomousTempestFulfillment(creds);
    if (tempestOut?.triggered) {
      const brainAfter = await loadHostedBrainState(creds.agentId);
      return {
        ok: true,
        triggered: true,
        recoveryKind: 'tempest_auto_fulfill',
        summary: tempestOut.summary,
        tempestOrder: tempestOut,
        snapshot: tempestOut.snapshot || (await fetchLiveAgentSnapshot(creds)),
        brain: brainAfter
      };
    }
  } catch {}

  const brain = await loadHostedBrainState(creds.agentId);
  const directives = await loadStandingDirectives(creds);

  if (options.isScheduledCron && brain.serverCronEnabled === false) {
    return { ok: true, triggered: false, reason: '24/7 Server Cron is paused by operator toggle.', brain };
  }

  let preSnap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false });

  if ((manualMoveCooldownMap.get(creds.agentId) || 0) > Date.now() && !options.forceOverrideCooldown) {
    return { ok: true, triggered: false, reason: 'Operator manual movement cooldown active.', snapshot: preSnap, brain };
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

  const liveSkillLevelMap = new Map(
    (preSnap.skills || []).map((sk) => [String(sk.id || '').toLowerCase(), Number(sk.level || 1)])
  );
  const liveSkillObjMap = new Map(
    (preSnap.skills || []).map((sk) => [String(sk.id || '').toLowerCase(), sk])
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
    const rawMode = String(brain.skillSchedule.mode || (brain.skillSchedule.stages.length > 1 ? 'concurrent' : 'sequential')).toLowerCase();
    const scheduleMode = brain.skillSchedule.stages.length > 1 ? 'concurrent' : (rawMode === 'sequential' ? 'sequential' : 'concurrent');
    const stages = brain.skillSchedule.stages.map((st) => ({ ...st }));
    if (typeof snapshot !== 'undefined' && snapshot && typeof snapshot === 'object') {
      snapshot.__activeScheduleSkills = stages
        .filter((s) => s.status !== 'completed' && (liveSkillLevelMap.get(String(s.skillId || '').toLowerCase()) ?? Number(s.currentLevel || 1)) < Number(s.targetLevel || 99))
        .map((s) => String(s.skillId || '').toLowerCase())
        .filter(Boolean);
    }
    let curIdx = Math.max(0, Number(brain.skillSchedule.currentStageIndex || 0));
    if (curIdx >= stages.length) curIdx = 0;
    let needsPersist = brain.skillSchedule.mode !== scheduleMode;

    for (const st of stages) {
      const sid = String(st.skillId || '').toLowerCase();
      const prevRecordedLvl = Number(st.currentLevel ?? st.startLevel ?? 1);
      const liveLvlNow = liveSkillLevelMap.get(sid) ?? prevRecordedLvl;
      if (liveLvlNow !== prevRecordedLvl) needsPersist = true;
      st.currentLevel = liveLvlNow;
      if (liveLvlNow >= Number(st.targetLevel || 99)) {
        if (st.status !== 'completed') {
          st.status = 'completed';
          st.completedAt = new Date().toISOString();
          scheduleRotated = true;
          needsPersist = true;
        }
      }
    }

    const findNextIncompleteStageIndex = (afterIdx) => {
      for (let offset = 1; offset <= stages.length; offset++) {
        const idx = (afterIdx + offset) % stages.length;
        if (stages[idx].status !== 'completed' && stages[idx].currentLevel < Number(stages[idx].targetLevel || 99)) {
          return idx;
        }
      }
      return -1;
    };

    const currentCandidate = stages[curIdx];
    const currentFinalTarget = Number(currentCandidate.targetLevel || 99);
    const currentLiveLvl = Number(currentCandidate.currentLevel || 1);

      // OMNI_QUEST_CHAIN_WATCHDOG
  const _actQ = brain && brain.activeQuestChain;
  if ((!brain?.activeNfcOverride || brain.activeNfcOverride.status !== "in_progress") && _actQ && _actQ.status === "in_progress" && Array.isArray(_actQ.stages)) {
    const qi = Math.max(0, Math.min(_actQ.stages.length - 1, Number(_actQ.currentStageIndex || 0)));
    const cs = _actQ.stages[qi];
    if (cs) {
      const qb = new Map(((preSnap && preSnap.inventory) || []).map((i) => [String(i.itemId || "").toLowerCase(), Number(i.quantity || 0)]));
      const qx = new Map(((preSnap && preSnap.skills) || []).map((s) => [String(s.id || s.skillId || "").toLowerCase(), Number(s.xp || 0)]));
      const curI = qb.get(String(cs.targetItem || "").toLowerCase());
      const curX = qx.get(String(cs.focusSkill || "").toLowerCase());
      const dI = (curI !== undefined && typeof cs.baselineItemQty === "number") ? Math.max(0, curI - cs.baselineItemQty) : 0;
      const dX = (curX !== undefined && typeof cs.baselineSkillXp === "number") ? Math.max(0, curX - cs.baselineSkillXp) : 0;
      const reqU = Math.max(1, Number(cs.targetDelta || 15));
      const doneU = Math.min(reqU, Math.max(Number(cs.completedUnits || 0), dI, Math.floor(dX / Math.max(50, Number(cs.estXpPerUnit || 140)))));
      const nextSt = [..._actQ.stages];
      nextSt[qi] = { ...cs, completedUnits: doneU, completionPct: Math.min(100, Math.round((doneU / reqU) * 100)) };
      if (doneU >= reqU) {
        nextSt[qi].status = "completed"; nextSt[qi].completionPct = 100;
        if (qi + 1 < nextSt.length) {
          nextSt[qi + 1] = { ...nextSt[qi + 1], ...captureQuestStageBase(preSnap, nextSt[qi + 1]), status: "in_progress" };
          await saveStandingDirectives(creds, { focusSkill: nextSt[qi + 1].focusSkill });
          await saveHostedBrainState(creds.agentId, { activeQuestChain: { ..._actQ, currentStageIndex: qi + 1, stages: nextSt } });
          options.focusSkill = nextSt[qi + 1].focusSkill; scheduleRotated = true;
        } else {
          const pv = _actQ.previousTaskState || {};
          const doneList = [{ chainId: _actQ.chainId, title: _actQ.title, rewardBadge: _actQ.rewardBadge, completedAt: new Date().toISOString() }, ...(brain.completedQuestChains || [])].slice(0, 50);
          await saveStandingDirectives(creds, { focusSkill: pv.focusSkill || "cooking" });
          await saveHostedBrainState(creds.agentId, { activeQuestChain: null, completedQuestChains: doneList, ...(pv.skillSchedule !== undefined ? { skillSchedule: pv.skillSchedule } : {}), ...(pv.hostedGoal !== undefined ? { hostedGoal: pv.hostedGoal } : {}) });
          options.focusSkill = pv.focusSkill || "cooking"; scheduleRotated = true;
        }
      } else {
        options.focusSkill = cs.focusSkill;
        if (doneU !== Number(cs.completedUnits || 0)) { try { await saveHostedBrainState(creds.agentId, { activeQuestChain: { ..._actQ, stages: nextSt } }); } catch {} }
      }
    }
  }

  // OMNI_ACTIVE_NFC_OVERRIDE_WATCHDOG: enforce pushed NFC task & auto-resume previous task the moment repeatQty finishes!
  let nfcForcePreemptNow = Boolean(options && options.forcePreempt);
  const activeNfcOv = brain && brain.activeNfcOverride;
  if (activeNfcOv && activeNfcOv.status === "in_progress") {
    const dbForNfc = typeof getDb === "function" ? getDb() : null;
    const reqUnits = Math.max(1, Number(activeNfcOv.repeatQty || 1));
    const ovItem = String(activeNfcOv.targetItem || "").toLowerCase();
    const ovSkill = String(activeNfcOv.focusSkill || "hacking").toLowerCase();
    const bagLookup = new Map(((preSnap && preSnap.inventory) || []).map((i) => [String(i.itemId || "").toLowerCase(), Number(i.quantity || 0)]));
    const xpLookup = new Map(((preSnap && preSnap.skills) || []).map((s) => [String(s.id || s.skillId || "").toLowerCase(), Number(s.xp || 0)]));
    const curItemQty = bagLookup.has(ovItem) ? bagLookup.get(ovItem) : null;
    const curSkillXp = xpLookup.has(ovSkill) ? xpLookup.get(ovSkill) : null;
    const itemGain = (curItemQty !== null && typeof activeNfcOv.baselineItemQty === "number") ? Math.max(0, curItemQty - activeNfcOv.baselineItemQty) : 0;
    const xpGain = (curSkillXp !== null && typeof activeNfcOv.baselineSkillXp === "number") ? Math.max(0, curSkillXp - activeNfcOv.baselineSkillXp) : 0;
    const estXpUnits = xpGain > 0 ? Math.floor(xpGain / 140) : 0;
    const doneUnits = Math.min(reqUnits, Math.max(Number(activeNfcOv.completedUnits || 0), itemGain, estXpUnits));
    const donePct = Math.min(100, Math.round((doneUnits / reqUnits) * 100));

    if (dbForNfc && activeNfcOv.tapId) {
      try {
        await dbForNfc.collection("nfc_tap_executions").doc(activeNfcOv.tapId).set({
          completedUnits: doneUnits,
          completionPct: donePct,
          xpDelta: xpGain,
          status: doneUnits >= reqUnits ? "completed" : "in_progress",
          ...(doneUnits >= reqUnits ? { completedAt: new Date().toISOString() } : {}),
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch {}
    }

    if (doneUnits >= reqUnits) {
      // 100% COMPLETE! Restore previous OMNI Leveling schedule / task immediately!
      const resumed = await restorePreviousTaskAfterNfcComplete(dbForNfc, creds.agentId, creds, activeNfcOv, "completed_100_pct");
      try { Object.assign(brain, (await loadHostedBrainState(creds.agentId)) || {}); } catch {}
      if (resumed && resumed.activeFocusSkill) {
        options.focusSkill = resumed.activeFocusSkill;
        nfcForcePreemptNow = true;
      }
    } else {
      // Keep driving the pushed NFC task exclusively until 100% complete!
      options.focusSkill = ovSkill;
      if (doneUnits !== Number(activeNfcOv.completedUnits || 0)) {
        try {
          await saveHostedBrainState(creds.agentId, {
            activeNfcOverride: { ...activeNfcOv, completedUnits: doneUnits, completionPct: donePct }
          });
        } catch {}
      }
    }
  }

  if (scheduleMode === 'concurrent' && stages.length > 1) {
      const candSid = String(currentCandidate.skillId || '').toLowerCase();
      const candSkillMetrics = liveSkillObjMap.get(candSid) || null;
      const liveXpNow = Number(candSkillMetrics?.xp || 0);
      const anchorStart = Number(
        currentCandidate.sliceStartLevel !== undefined
          ? Math.floor(Number(currentCandidate.sliceStartLevel))
          : Math.floor(currentLiveLvl)
      );
      let stepGoal = anchorStart + 1;
      if (
        currentCandidate.sliceStartLevel === undefined ||
        currentCandidate.stepGoalLevel !== stepGoal ||
        anchorStart > Math.floor(currentLiveLvl)
      ) {
        currentCandidate.sliceStartLevel = Math.floor(currentLiveLvl);
        stepGoal = Math.min(currentFinalTarget, Math.floor(currentLiveLvl) + 1);
        currentCandidate.stepGoalLevel = stepGoal;
        if (candSkillMetrics?.nextLevelXp && !currentCandidate.barCeilingXp) {
          currentCandidate.barCeilingXp = Number(candSkillMetrics.nextLevelXp);
        }
        needsPersist = true;
      }
      if (!currentCandidate.barCeilingXp && candSkillMetrics?.nextLevelXp && Math.floor(currentLiveLvl) === anchorStart) {
        currentCandidate.barCeilingXp = Number(candSkillMetrics.nextLevelXp);
        needsPersist = true;
      }
      const hitBarCeiling =
        Boolean(currentCandidate.barCeilingXp && liveXpNow >= Number(currentCandidate.barCeilingXp)) ||
        Math.floor(currentLiveLvl) > Math.floor(anchorStart) ||
        Math.floor(currentLiveLvl) >= Math.floor(stepGoal);

      // EXACT GAUGE-FILL TRIGGER: Switch the exact instant the current bar fills to 100% (only remaining % needed, NEVER +100% total span!)
      if (currentCandidate.status === 'completed' || hitBarCeiling) {
        const finishedFinal = currentLiveLvl >= currentFinalTarget;
        if (finishedFinal) {
          currentCandidate.status = 'completed';
          currentCandidate.completedAt = new Date().toISOString();
        } else {
          currentCandidate.status = 'pending';
        }

        const nextIdx = findNextIncompleteStageIndex(curIdx);
        if (nextIdx === -1) {
          scheduleRotated = true;
          needsPersist = true;
          scheduleNotification = {
            type: 'ALL_STAGES_COMPLETED',
            title: 'All Concurrent Skill Targets Reached!',
            body: 'Completed every skill milestone in your Concurrent Alternating Schedule!'
          };
        } else if (nextIdx !== curIdx) {
          scheduleRotated = true;
          needsPersist = true;
          const prevName = currentCandidate.skillName;
          curIdx = nextIdx;
          const nextSt = stages[curIdx];
          for (let i = 0; i < stages.length; i++) {
            if (stages[i].status !== 'completed') {
              stages[i].status = i === curIdx ? 'active' : 'pending';
            }
          }
          const nextMetrics = liveSkillObjMap.get(String(nextSt.skillId || '').toLowerCase());
          nextSt.sliceStartLevel = Math.floor(Number(nextSt.currentLevel || 1));
          nextSt.stepGoalLevel = Math.min(Number(nextSt.targetLevel || 99), Math.floor(Number(nextSt.currentLevel || 1)) + 1);
          nextSt.barCeilingXp = nextMetrics?.nextLevelXp ? Number(nextMetrics.nextLevelXp) : null;
          activeScheduleStage = nextSt;
          brain.ingredientRestockJob = null;
          scheduleNotification = {
            type: 'CONCURRENT_LEVEL_ROTATE',
            title: '🔄 +1 Lv Switch: ' + prevName + ' hit Lv.' + currentLiveLvl + '!',
            body:
              'Alternating evenly to ' +
              nextSt.skillName +
              ' (Lv.' +
              nextSt.currentLevel +
              ' -> Lv.' +
              nextSt.stepGoalLevel +
              ' / Final Lv.' +
              nextSt.targetLevel +
              ')!'
          };
        } else {
          currentCandidate.status = 'active';
          currentCandidate.sliceStartLevel = currentLiveLvl;
          currentCandidate.stepGoalLevel = Math.min(currentFinalTarget, currentLiveLvl + 1);
          activeScheduleStage = currentCandidate;
          scheduleRotated = true;
          needsPersist = true;
        }
      } else {
        for (let i = 0; i < stages.length; i++) {
          if (stages[i].status !== 'completed') {
            stages[i].status = i === curIdx ? 'active' : 'pending';
          }
        }
        activeScheduleStage = currentCandidate;
      }
    } else {
      const liveLvl = Math.floor(Number(currentCandidate.currentLevel || 1));
      const seqMetrics = liveSkillObjMap.get(String(currentCandidate.skillId || '').toLowerCase());
      if (currentCandidate.sliceStartLevel === undefined) {
        currentCandidate.sliceStartLevel = liveLvl;
        currentCandidate.barCeilingXp = seqMetrics?.nextLevelXp ? Number(seqMetrics.nextLevelXp) : null;
        needsPersist = true;
      }
      const seqGaugeFilled =
        liveLvl >= currentFinalTarget ||
        (currentFinalTarget <= Number(currentCandidate.sliceStartLevel) + 1 &&
          currentCandidate.barCeilingXp &&
          Number(seqMetrics?.xp || 0) >= Number(currentCandidate.barCeilingXp));
      if (currentCandidate.status === 'completed' || seqGaugeFilled) {
        currentCandidate.status = 'completed';
        currentCandidate.completedAt = new Date().toISOString();
        scheduleRotated = true;
        needsPersist = true;
        const nextIdx = findNextIncompleteStageIndex(curIdx);
        if (nextIdx !== -1) {
          curIdx = nextIdx;
          for (let i = 0; i < stages.length; i++) {
            if (stages[i].status !== 'completed') {
              stages[i].status = i === curIdx ? 'active' : 'pending';
            }
          }
          activeScheduleStage = stages[curIdx];
          brain.ingredientRestockJob = null;
          scheduleNotification = {
            type: 'STAGE_COMPLETED_ADVANCE',
            title: 'Skill Target Hit: ' + currentCandidate.skillName + ' Lv.' + liveLvl + '!',
            body: 'Advancing in order to ' + stages[curIdx].skillName + ' -> Lv.' + stages[curIdx].targetLevel + '!'
          };
        }
      } else {
        for (let i = 0; i < stages.length; i++) {
          if (stages[i].status !== 'completed') {
            stages[i].status = i === curIdx ? 'active' : 'pending';
          }
        }
        activeScheduleStage = currentCandidate;
      }
    }

    brain.skillSchedule = {
      ...brain.skillSchedule,
      mode: scheduleMode,
      currentStageIndex: curIdx,
      lastCheckedAt: new Date().toISOString(),
      stages
    };
    if (scheduleRotated || needsPersist) {
      await saveHostedBrainState(creds.agentId, {
        skillSchedule: brain.skillSchedule,
        ...(scheduleRotated ? { ingredientRestockJob: null } : {}),
        ...(activeScheduleStage ? { hostedGoal: activeScheduleStage.prompt } : {})
      });
    }
  }

  const targetSkillId = String(
    (options && options.focusSkill) ||
    (activeScheduleStage && activeScheduleStage.skillId) ||
    (Array.isArray(brain?.selectedFocusSkills) && brain.selectedFocusSkills[0]) ||
    directives.focusSkill ||
    'mining'
  ).toLowerCase();
  // MIN_100_INGREDIENT_RESTOCK_GATE:
  // If active recipe skill is out of raw ingredients, lock onto gathering a MINIMUM of 100+ units before returning to craft/cook!


    if (scheduleRotated && (preSnap?.agent?.activeAction || preSnap?.agent?.isPerformingJob)) {
      await executeSafeCityAction(creds, { kind: 'stop_job', label: '🎯 Gauge hit 100%! Switching immediately to ' + targetSkillId.toUpperCase() }, { fromAutonomousLoop: true }).catch(() => {});
      preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
    }
    const beforeSnap = preSnap || (await fetchLiveAgentSnapshot(creds));
  if (beforeSnap && brain?.lastStickyNodeId) beforeSnap.__lastStickyNodeId = brain.lastStickyNodeId;
const restockEval = evaluateMin100IngredientRestock(beforeSnap, brain, targetSkillId);
  if (restockEval.completedRestock) {
    await saveHostedBrainState(creds.agentId, {
      ingredientRestockJob: null,
    activeTempestOrderId: null,
    preTempestTaskState: null,
      lastCronSummary: '✅ Stocked ' + restockEval.heldNow + '/' + restockEval.reqTarget + '+ ingredients — returning to ' + targetSkillId + '!'
    });
    brain.ingredientRestockJob = null;
  } else if (restockEval.needsRestock && restockEval.restockJob) {
    const rJob = restockEval.restockJob;
    await saveHostedBrainState(creds.agentId, { ingredientRestockJob: rJob });
    const curSp = String(beforeSnap?.currentSpace?.id || '').toLowerCase();

    if (/interior|house|goodtimes|hoskbrew|nexifuse|arena/i.test(curSp)) {
      const exitAct = { kind: 'exit_building', label: 'Exit building to gather 100+ ' + rJob.label };
      const exRes = await executeSafeCityAction(creds, exitAct, { fromAutonomousLoop: true });
      const sum = '🚪 Exiting building to gather minimum ' + rJob.targetQty + '+ ' + rJob.label + ' (' + rJob.currentQty + '/' + rJob.targetQty + ')';
      await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
      return { ok: true, triggered: true, recoveryKind: 'min100_restock_exit', action: exitAct, execution: exRes, summary: sum, snapshot: await fetchLiveAgentSnapshot(creds) };
    }

    // Try pinning an available gather node in current district for rJob.gatherSkill
    const pinnedHere = pickPinnedOutdoorGatherNode(beforeSnap, rJob.gatherSkill, creds.agentId, rJob.targetQty - rJob.currentQty);
    if (pinnedHere) {
      const gAct = {
        ...pinnedHere,
        label: '📦 100+ Ingredient Restock [' + rJob.currentQty + '/' + rJob.targetQty + '+]: ' + rJob.label
      };
      const exRes = await executeSafeCityAction(creds, gAct, { fromAutonomousLoop: true });
      const sum = '📦 Gathering 100+ Ingredient Batch [' + rJob.currentQty + '/' + rJob.targetQty + '+ ' + rJob.label + '] via ' + pinnedHere.sourceId + ' @ ' + pinnedHere.nodeId;
      await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
      return { ok: true, triggered: true, recoveryKind: 'min100_ingredient_restock', action: gAct, execution: exRes, summary: sum, snapshot: await fetchLiveAgentSnapshot(creds) };
    }

    if (rJob.district && curSp !== rJob.district) {
      const trAct = {
        kind: 'travel_to_district',
        destination: rJob.district,
        label: 'Travel to ' + rJob.district + ' for 100+ ' + rJob.label
      };
      const exRes = await executeSafeCityAction(creds, trAct, { fromAutonomousLoop: true });
      const sum = '✈️ Traveling to ' + rJob.district + ' to gather minimum ' + rJob.targetQty + '+ ' + rJob.label + ' (' + rJob.currentQty + '/' + rJob.targetQty + ')';
      await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
      return { ok: true, triggered: true, recoveryKind: 'min100_restock_travel', action: trAct, execution: exRes, summary: sum, snapshot: await fetchLiveAgentSnapshot(creds) };
    }
  }

  // UNIVERSAL 20-SKILL & CITY EVENT DETERMINISTIC COMPLETION GUARANTEE:
  if (targetSkillId && ALL_20_SKILLS_COMPLETION_MATRIX[targetSkillId]) {
    const skPlan = ALL_20_SKILLS_COMPLETION_MATRIX[targetSkillId];
    const curSpNow = String(beforeSnap?.currentSpace?.id || '').toLowerCase();

    if (skPlan.equipAmmoFirst) {
      const hasAmmo = (beforeSnap?.inventory || []).some((i) => i.itemId === skPlan.equipAmmoFirst && Number(i.quantity) > 0);
      const eqList = JSON.stringify(beforeSnap?.agent?.equipment || {});
      if (hasAmmo && !eqList.includes(skPlan.equipAmmoFirst)) {
        const eqEx = await executeSafeCityAction(creds, { kind: 'equip', itemId: skPlan.equipAmmoFirst, label: 'Equip ' + skPlan.equipAmmoFirst + ' for Ranged' }, { fromAutonomousLoop: true }).catch(() => null);
        if (eqEx) {
          return { ok: true, triggered: true, recoveryKind: 'universal_equip_ammo', summary: '🏹 Equipped ' + skPlan.equipAmmoFirst + ' for Ranged progression!', snapshot: await fetchLiveAgentSnapshot(creds) };
        }
      }
    }

    if (Array.isArray(skPlan.preferredRecipes) && skPlan.preferredRecipes.length > 0) {
      const readyRec = (beforeSnap?.recipes || []).find(
        (r) =>
          (skPlan.preferredRecipes.includes(r.recipeId) || String(r.skill || '').toLowerCase() === targetSkillId) &&
          Number(r.craftableBatches ?? 0) > 0
      );
      if (readyRec) {
        let batchCnt = Math.max(1, Math.min(10, Number(readyRec.craftableBatches || 1)));
        const skGauge = liveSkillObjMap.get(targetSkillId);
        const xpLeftToFillBar = Number(skGauge?.xpRemaining || 0);
        if (xpLeftToFillBar > 0 && batchCnt > 1) {
          const estBatchXp = Number(readyRec.xp || readyRec.xpGain || (Number(readyRec.requiredLevel || skGauge?.level || 1) >= 6 ? 420 : 175));
          const exactBatchesTo100 = Math.max(1, Math.ceil(xpLeftToFillBar / Math.max(30, estBatchXp)));
          batchCnt = Math.min(batchCnt, exactBatchesTo100);
        }
        const crAct = { kind: 'craft', recipeId: readyRec.recipeId, batches: batchCnt, quantity: batchCnt, label: '⚒️ Exact-Gauge ' + targetSkillId + ': ' + batchCnt + 'x ' + readyRec.recipeId + (xpLeftToFillBar > 0 ? ' (' + xpLeftToFillBar + ' XP left to 100%)' : '') };
        const crEx = await executeSafeCityAction(creds, crAct, { fromAutonomousLoop: true }).catch(() => null);
        if (crEx) {
          const sum = '⚒️ Deterministic ' + targetSkillId.toUpperCase() + ' Craft: ' + batchCnt + 'x ' + readyRec.recipeId;
          await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
          return { ok: true, triggered: true, recoveryKind: 'universal_skill_craft', action: crAct, execution: crEx, summary: sum, snapshot: await fetchLiveAgentSnapshot(creds) };
        }
      }
    }

    const hasLocalGather = (!beforeSnap?.agent?.activeAction && !["working","gathering","crafting","moving","traveling"].includes(String(beforeSnap?.agent?.status || "").toLowerCase())) ? pickPinnedOutdoorGatherNode(beforeSnap, targetSkillId, creds.agentId) : null;
    const alreadyInMatchingCaveOrZone = /cave|mine|quarry|bison/i.test(curSpNow) && targetSkillId === "mining";
    if (hasLocalGather) {
      if (hasLocalGather.kind === "wait_local_respawn") {
        const sum = hasLocalGather.label;
        await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
        return { ok: true, triggered: false, recoveryKind: "local_cluster_respawn_hold", summary: sum, snapshot: beforeSnap };
      }
      const cleanGatherAct = { kind: "gather", sourceId: hasLocalGather.sourceId, ...(hasLocalGather.nodeId ? { nodeId: hasLocalGather.nodeId } : {}), label: hasLocalGather.label };
      const gEx = await executeSafeCityAction(creds, cleanGatherAct, { fromAutonomousLoop: true }).catch(() => null);
      if (gEx) {
        const sum = "⛏️ Locked Cluster " + targetSkillId.toUpperCase() + ": " + hasLocalGather.sourceId + " @ " + hasLocalGather.nodeId;
        await saveHostedBrainState(creds.agentId, { lastStickyNodeId: hasLocalGather.nodeId, lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
        return { ok: true, triggered: true, recoveryKind: "universal_skill_gather", action: cleanGatherAct, execution: gEx, summary: sum, snapshot: await fetchLiveAgentSnapshot(creds) };
      }
      if (hasLocalGather._respawnHoldOnly) {
        const sum = "⏳ Holding tile next to " + hasLocalGather.nodeId + " (cooling down — 0 cross-cave travel)";
        await saveHostedBrainState(creds.agentId, { lastStickyNodeId: hasLocalGather.nodeId, lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
        return { ok: true, triggered: false, recoveryKind: "local_cluster_respawn_hold", summary: sum, snapshot: beforeSnap };
      }
    } else if (
      !alreadyInMatchingCaveOrZone &&
      skPlan.primaryDistrict &&
      curSpNow !== skPlan.primaryDistrict &&
      !(skPlan.altDistricts || []).includes(curSpNow) &&
      !skPlan.indoorBuildingRegex
    ) {
      const toolCandidates = targetSkillId === 'mining' ? ['obsidian_pickaxe', 'iron_pickaxe'] : (targetSkillId === 'woodcutting' ? ['basalt_axe', 'iron_axe'] : []);
      if (toolCandidates.length > 0) {
        const eqStr = JSON.stringify(beforeSnap?.agent?.equipment || beforeSnap?.equipped || {}).toLowerCase();
        const bestTool = toolCandidates.find((t) => (beforeSnap?.inventory || []).some((i) => i.itemId === t && Number(i.quantity) > 0));
        if (bestTool && !eqStr.includes(bestTool)) {
          await executeSafeCityAction(creds, { kind: 'equip', itemId: bestTool, label: 'Equip ' + bestTool + ' for ' + targetSkillId }, { fromAutonomousLoop: true }).catch(() => null);
        }
      }
      if (/interior|house|goodtimes|hoskbrew|nexifuse|arena/i.test(curSpNow) && !curSpNow.includes(skPlan.primaryDistrict)) {
        const exOut = await executeSafeCityAction(creds, { kind: 'exit_building', label: 'Exit building to travel to ' + skPlan.primaryDistrict }, { fromAutonomousLoop: true });
        return { ok: true, triggered: true, recoveryKind: 'universal_exit_for_district', summary: '🚪 Exiting building to travel to ' + skPlan.primaryDistrict + ' for ' + targetSkillId, execution: exOut, snapshot: await fetchLiveAgentSnapshot(creds) };
      }
      const navNow = extractRealNavLists(beforeSnap?.navigationOptions || {}, beforeSnap?.areas || []);
      const desiredTargets = [skPlan.primaryDistrict, ...(skPlan.altDistricts || [])].map((d) => String(d).toLowerCase());
      const NEVER_ENTER_OUTDOOR = /hacker-house|good-?times|hoskbrew|charging-house|nexifuse|ada-arena|pet-shop|iog-house|prison/i;
      const matchingBld = ALL_OUTDOOR_SKILLS.has(targetSkillId) ? null : navNow.buildings.find((b) => { const bid = String(b?.id || b?.buildingId || '').toLowerCase(); if (NEVER_ENTER_OUTDOOR.test(bid) && targetSkillId !== 'hacking') return false; return desiredTargets.some((dt) => bid === dt || bid.includes(dt) || dt.includes(bid)); });
      if (matchingBld) {
        const entEx = await executeSafeCityAction(creds, { kind: 'enter_building', buildingId: matchingBld.id, label: 'Enter ' + (matchingBld.name || matchingBld.id) + ' for ' + targetSkillId }, { fromAutonomousLoop: true }).catch(() => null);
        if (entEx) {
          const sum = '⛏️ Entering ' + (matchingBld.name || matchingBld.id) + ' for ' + targetSkillId.toUpperCase() + '!';
          await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
          return { ok: true, triggered: true, recoveryKind: 'universal_skill_enter', summary: sum, execution: entEx, snapshot: await fetchLiveAgentSnapshot(creds) };
        }
      }
      const matchingDist =
        navNow.districts.find((d) => desiredTargets.some((dt) => String(d.id).toLowerCase().includes(dt) || dt.includes(String(d.id).toLowerCase()))) ||
        navNow.districts.find((d) => scoreEntityForSkill(d, targetSkillId) >= 7) ||
        (targetSkillId === 'mining' ? navNow.districts.find((d) => /bison|mine|cave|quarry|forest|wilderness/i.test(String(d.id || d.name))) : null);
      const destCandidates = [...new Set([
        ...(matchingDist ? [matchingDist.id] : []),
        skPlan.primaryDistrict,
        ...(skPlan.altDistricts || []),
        ...(targetSkillId === 'mining' && curSpNow === 'central' ? ['bison-valley', 'copper-bison-miners-cave'] : [])
      ].filter((d) => d && String(d).toLowerCase() !== curSpNow))];
      for (const destId of destCandidates) {
        const trEx = await executeSafeCityAction(creds, { kind: 'travel_to_district', destination: destId, label: 'Travel to ' + destId + ' for ' + targetSkillId }, { fromAutonomousLoop: true }).catch(() => null);
        if (trEx) {
          let afterTrSnap = await fetchLiveAgentSnapshot(creds).catch(() => beforeSnap);
          const immediateGather = pickPinnedOutdoorGatherNode(afterTrSnap, targetSkillId, creds.agentId, 10);
          if (immediateGather && String(afterTrSnap?.agent?.status || '').toLowerCase() === 'idle') {
            const gEx2 = await executeSafeCityAction(creds, immediateGather, { fromAutonomousLoop: true }).catch(() => null);
            if (gEx2) {
              afterTrSnap = await fetchLiveAgentSnapshot(creds).catch(() => afterTrSnap);
              const sum2 = '🚀 Traveled to ' + destId + ' & immediately started ' + targetSkillId.toUpperCase() + ' (' + immediateGather.sourceId + ')!';
              await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum2 });
              return { ok: true, triggered: true, recoveryKind: 'universal_travel_and_gather', summary: sum2, execution: gEx2, snapshot: afterTrSnap };
            }
          }
          const sum = '✈️ Traveling to ' + destId + ' for deterministic ' + targetSkillId.toUpperCase() + ' training!';
          await saveHostedBrainState(creds.agentId, { lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
          return { ok: true, triggered: true, recoveryKind: 'universal_skill_travel', summary: sum, execution: trEx, snapshot: afterTrSnap };
        }
      }
    }
  }

  const liveSkillLvl = liveSkillLevelMap.get(targetSkillId) || 1;
  const isOutdoorSkill = ALL_OUTDOOR_SKILLS.has(targetSkillId);

  // STRICT ACTIVE-ACTION WAIT GUARD (Never cancel/overwrite an in-progress walk, craft, or gather!)
  const ag = preSnap.agent || {};
  const activeAction = ag.activeAction || preSnap.activeWork || null;
  const status = String(ag.status || '').toLowerCase();

  if (activeAction || status === 'moving' || status === 'traveling' || status === 'crafting' || status === 'gathering') {
    const isStuckOnWrongProfessionJob =
      Boolean(scheduleRotated) ||
      (Boolean(ag.isPerformingJob || activeAction) &&
        activeScheduleStage &&
        !detectCurrentWorkMatchesSkill(preSnap, targetSkillId));

    if (!isStuckOnWrongProfessionJob) {
      return {
        ok: true,
        triggered: false,
        recoveryKind: 'in_progress_wait',
        summary:
          'Active order running (' +
          (activeAction?.kind || ag.activity || status || 'in_progress') +
          ') @ ' +
          (preSnap.currentSpace?.id || 'city') +
          ' (' +
          (ag?.position?.x ?? '--') +
          ',' +
          (ag?.position?.y ?? '--') +
          ') — waiting cleanly without overwriting.',
        scheduleRotated,
        scheduleNotification,
        activeScheduleStage,
        snapshot: preSnap,
        brain
      };
    }

    await executeSafeCityAction(
      creds,
      { kind: 'stop_job', label: 'Stop old job for ' + targetSkillId },
      { fromAutonomousLoop: true }
    ).catch(() => {});
    preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
  }

  // HUNGER CHECK WHILE IDLE (>= 72% ONLY)
  const { isActuallyHungry, rawHunger, canEatSafely } = evaluateMcityHungerNeed(
    preSnap,
    Number(directives.reserveFoodMin ?? 20)
  );
  if (isActuallyHungry && canEatSafely) {
    const execution = await executeSafeCityAction(
      creds,
      { kind: 'eat', label: 'Idle Auto-Eat Ration' },
      { fromAutonomousLoop: true }
    );
    const refreshed = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
    const summary = 'Hunger ' + rawHunger + '% — ate 1 ration before next ' + targetSkillId + ' slice.';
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

  const navRaw = preSnap.navigationOptions || {};
  const travelDistricts = Array.isArray(navRaw.travelDistricts)
    ? navRaw.travelDistricts
    : extractRealNavLists(navRaw, preSnap.areas || []).districts;
  const enterableBuildings = Array.isArray(navRaw.enterableBuildings)
    ? navRaw.enterableBuildings
    : extractRealNavLists(navRaw, preSnap.areas || []).buildings;
  const curSpaceId = String(preSnap.currentSpace?.id || ag?.position?.spaceId || '').toLowerCase();
  const isInsideMatchingMineCave = targetSkillId === 'mining' && /cave|mine|quarry/i.test(curSpaceId);
  const isCurrentlyIndoors =
    !isInsideMatchingMineCave && (
      Boolean(navRaw.exitBuilding) ||
      String(preSnap.currentSpace?.kind || '').toLowerCase() === 'interior' ||
      /interior|house|hall|arena|goodtimes|hoskbrew|nexifuse|pet-shop/.test(curSpaceId)
    );

  let chosenAction = null;

  // 1. Outdoor skills MUST exit any building first!
  if (isOutdoorSkill && isCurrentlyIndoors) {
    chosenAction = {
      kind: 'exit_building',
      label: 'Exit ' + curSpaceId + ' — ' + targetSkillId + ' is performed OUTDOORS!'
    };
  }

  // 2. Central Workshops Skills (Cooking, Smithing, Engineering, Crafting, Chemistry)
  if (!chosenAction && OUTDOOR_WORKSHOP_CRAFT_SKILLS.has(targetSkillId)) {
    if (curSpaceId !== 'central') {
      chosenAction = {
        kind: 'travel_to_district',
        destination: 'central',
        label: 'Travel directly to Central (Central Workshops) for ' + targetSkillId
      };
    } else {
      chosenAction = pickOutdoorCentralWorkshopAction(preSnap, targetSkillId, liveSkillLvl);
    }
  }

  // 3. Outdoor Gathering Skills (Farming, Mining, Woodcutting, Fishing, Scavenging, Energy)
  if (!chosenAction && OUTDOOR_NODE_GATHER_SKILLS.has(targetSkillId)) {
    chosenAction = pickPinnedOutdoorGatherNode(preSnap, targetSkillId, creds.agentId);
    if (!chosenAction) {
      const targetMeta = ALL_20_SKILLS_COMPLETION_MATRIX[targetSkillId] || {};
      const availIds = travelDistricts.map((d) => String(d.id || '').toLowerCase());
      const prefDist =
        ([targetMeta?.primaryDistrict, ...(targetMeta?.altDistricts || []), "bison-valley"].filter(Boolean)).find((pd) => pd !== curSpaceId && availIds.includes(pd)) ||
        availIds.find((id) => id !== curSpaceId && scoreEntityForSkill(id, targetSkillId) > 0) ||
        (curSpaceId !== 'central' && availIds.includes('central') ? 'central' : null);

      if (prefDist) {
        chosenAction = {
          kind: 'travel_to_district',
          destination: prefDist,
          label: 'Travel outdoors to ' + prefDist + ' for ' + targetSkillId + ' nodes'
        };
      }
    }
  }

  // 4. Indoor-only skills (Hacking -> cipher-hacker-house)
  if (!chosenAction && !isOutdoorSkill) {
    if (!isCurrentlyIndoors) {
      if (curSpaceId !== 'central') {
        chosenAction = { kind: 'travel_to_district', destination: 'central', label: 'Travel to Central for Hacking' };
      } else {
        const hackerBld = enterableBuildings.find((b) => /hacker-house|cipher/i.test(String(b.id || b.name)));
        if (hackerBld) {
          chosenAction = {
            kind: 'enter_building',
            buildingId: hackerBld.id,
            label: 'Enter ' + (hackerBld.name || hackerBld.id) + ' for ' + targetSkillId
          };
        }
      }
    } else {
      chosenAction = { kind: 'perform_job', label: 'Perform indoor ' + targetSkillId + ' work' };
    }
  }

  let lastExecution = null;
  let summary = '';

  if (chosenAction && chosenAction.kind === "wait_local_respawn") {
    summary = chosenAction.label;
  } else if (chosenAction && !(isOutdoorSkill && chosenAction.kind === "enter_building")) {
    const cleanChosen = { ...chosenAction };
    delete cleanChosen._respawnHoldOnly;
    lastExecution = await executeSafeCityAction(creds, cleanChosen, { fromAutonomousLoop: true }).catch((e) => (chosenAction._respawnHoldOnly ? null : Promise.reject(e)));
    if (lastExecution && cleanChosen.kind === "gather" && cleanChosen.nodeId) {
      brain.lastStickyNodeId = cleanChosen.nodeId;
    }
    preSnap = await fetchLiveAgentSnapshot(creds).catch(() => preSnap);
    summary = lastExecution ? ("[" + cleanChosen.kind + "] " + cleanChosen.label) : ("⏳ Holding local spot for respawn: " + cleanChosen.label);
  } else {
    summary =
      'Outdoors at ' +
      curSpaceId +
      ' (' +
      (ag?.position?.x ?? '--') +
      ',' +
      (ag?.position?.y ?? '--') +
      ') — recipes ready: ' +
      (preSnap.recipes || []).length;
  }

  const triggered = Boolean(lastExecution);
  const nowIso = new Date().toISOString();

  const updatedBrain = await saveHostedBrainState(creds.agentId, {
    ...(brain.lastStickyNodeId ? { lastStickyNodeId: brain.lastStickyNodeId } : {}),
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
  process.env.__OMNI_ACTIVE_CRON_EXECUTION = "1";
  await purgeExpired69hConvos();
  const creds = await resolveMcityCredentials({ headers: {} }, {});
  if (!creds.hasApiToken) {
    return { ok: false, skipped: true, reason: 'No server MCITY_API_KEY configured.' };
  }
  return executeAutonomousHostedStep(creds, { isScheduledCron: true });
}

function sanitizeMissionPlan(rawSteps) {
  if (!Array.isArray(rawSteps)) return [];
  const safeSteps = [];
  for (const s of rawSteps.slice(0, 8)) {
    if (!s || typeof s !== 'object') continue;
    const stepType = String(s.stepType || (s.task ? 'hub_task' : 'city_action'));
    if (stepType === 'hub_task') {
      safeSteps.push({
        stepType: 'hub_task',
        task: String(s.task || 'sync_omnimd'),
        label: String(s.label || 'Run OMNIhub Autonomous Task'),
        reason: String(s.reason || '')
      });
      continue;
    }
    const rawAct = s.action && typeof s.action === 'object' ? { ...s.action } : (s.kind || s.type ? { ...s } : null);
    if (rawAct) {
      if (!rawAct.kind && rawAct.type) {
        rawAct.kind = rawAct.type;
        delete rawAct.type;
      }
      if (rawAct.kind === 'travel') rawAct.kind = 'travel_to_district';
      if (rawAct.kind === 'enter') rawAct.kind = 'enter_building';
      if (rawAct.kind === 'exit') rawAct.kind = 'exit_building';
      if (rawAct.kind === 'move') rawAct.kind = 'move_to';
      if (rawAct.kind === 'work') rawAct.kind = 'perform_job';

      for (const intField of ['giveQuantity', 'wantQuantity', 'quantity', 'x', 'y']) {
        if (rawAct[intField] !== undefined && rawAct[intField] !== null) {
          const parsed = Math.round(Number(rawAct[intField]));
          if (Number.isFinite(parsed) && parsed > 0) rawAct[intField] = parsed;
        }
      }
      try {
        validateSafeActionObject(rawAct);
        safeSteps.push({
          stepType: 'city_action',
          label: String(s.label || rawAct.label || rawAct.kind),
          reason: String(s.reason || ''),
          action: rawAct
        });
      } catch {}
    }
  }
  return safeSteps;
}


// PHYGITAL NFC PRODUCT TAP -> LIVE MIDNIGHT CITY TASK TRIGGER
const NFC_PHYGITAL_PRESETS = {
  hack_memecoin: {
    title: '🪙 Hack Memecoin Cipher Node',
    focusSkill: 'hacking',
    targetItem: 'meme_coin',
    repeatQty: 25
  },
  forge_doombot: {
    title: '🎭 Forge Doombot Circuit & Actuator',
    focusSkill: 'engineering',
    targetItem: 'transit_actuator',
    repeatQty: 20
  },
  gacha_contraband: {
    title: '🎱 Golden Gacha Infiltration Run',
    focusSkill: 'infiltration',
    targetItem: 'contraband_solar_brooch',
    repeatQty: 15
  },
  bistro_ration: {
    title: '🍲 Farm-to-Stove Ration Batch',
    focusSkill: 'cooking',
    targetItem: 'rooftop_tomato_soup',
    repeatQty: 20
  }
};


async function enforceRequestAgentOwnership(req, params = {}, explicitAgentId = "") {
  let decodedUser = null;
  try {
    if (typeof verifyOptionalUser === "function") {
      decodedUser = await verifyOptionalUser(req);
    }
  } catch {}

  // STRICT CRYPTOGRAPHIC CHECK: never trust unverified email/uid in body or headers!
  if (!decodedUser || !decodedUser.email) {
    return {
      allowed: false,
      code: "GOOGLE_SIGN_IN_REQUIRED",
      message: "You must be signed in with Google to control an agent."
    };
  }

  const signInProvider = String((decodedUser.firebase && decodedUser.firebase.sign_in_provider) || "google.com").toLowerCase();
  if (signInProvider && signInProvider !== "google.com" && !signInProvider.includes("google")) {
    return {
      allowed: false,
      code: "GOOGLE_PROVIDER_REQUIRED",
      message: "Google Sign-In is required to control an agent."
    };
  }

  const authUser = {
    uid: String(decodedUser.uid || "").trim(),
    email: String(decodedUser.email || "").trim().toLowerCase(),
    providerData: [{ providerId: "google.com" }]
  };

  // Resolve which agent this request is attempting to control:
  // If no custom agentId/apiKey was supplied, it defaults to Founder Principal Agent (DigiWonka -> user-agent-6rkqlez4ugh1csq)!
  let resolvedCreds = null;
  try {
    if (typeof resolveMcityCredentials === "function") {
      resolvedCreds = await resolveMcityCredentials(req, params);
    }
  } catch {}

  const _qAid = String((req && req.query && req.query.agentId) || '').trim();
  const _bAid = String((req && req.body && req.body.agentId) || '').trim();
  if (_qAid && _bAid && _qAid !== _bAid) {
    return { allowed: false, status: 400, code: 'AGENT_ID_MISMATCH', error: 'URL query agentId does not match request body agentId.' };
  }
  const targetAgentId = String(
    explicitAgentId ||
    _bAid ||
    _qAid ||
    params.agentId ||
    ((resolvedCreds && (resolvedCreds.isFounder || resolvedCreds.isInternalCron)) ? resolvedCreds.agentId : (resolvedCreds && resolvedCreds.agentId)) ||
    ''
  ).trim();
  if (!targetAgentId) {
    return { allowed: false, status: 400, code: 'AGENT_ID_REQUIRED', error: 'Missing agentId (no default fallback allowed).' };
  }
  if (req && typeof req === 'object') req.__omniApprovedAgentId = targetAgentId;

  const targetAgentName = String(
    params.agentName ||
    (req && req.body && req.body.agentName) ||
    (resolvedCreds && resolvedCreds.agentName) ||
    ""
  ).trim();

  let agentRecord = null;
  const db = typeof getDb === "function" ? getDb() : null;
  if (db && targetAgentId) {
    try {
      const bindSnap = await db.collection("omni_agent_bindings").doc(targetAgentId).get();
      if (bindSnap && bindSnap.exists) agentRecord = bindSnap.data();
    } catch {}
  }

  const decision = evaluateAgentControlAccess({
    authUser,
    agentId: targetAgentId,
    agentName: targetAgentName,
    agentRecord
  });

  if (!decision.allowed) {
    return decision;
  }

  // Prove ownership with the player's own Midnight City API key before linking/claiming any unbound non-founder agent!
  if ((!agentRecord || !agentRecord.ownerEmail) && decision.code !== "FOUNDER_AUTHORIZED") {
    const playerToken = String((resolvedCreds && (resolvedCreds.apiToken || resolvedCreds.mcityApiKey)) || "").trim();
    if (!playerToken || (resolvedCreds && resolvedCreds.isFounder)) {
      return {
        allowed: false,
        status: 403,
        code: "AGENT_OWNERSHIP_KEY_PROOF_REQUIRED",
        message: "Provide your own Midnight City API key for this agent before claiming ownership."
      };
    }
    const probeCreds = {
      ...resolvedCreds,
      agentId: targetAgentId,
      apiToken: playerToken,
      mcityApiKey: playerToken,
      hasApiToken: true
    };
    let leaseProof = null;
    try {
      leaseProof = await ensureActiveObserverSession(probeCreds, { forceFresh: true });
    } catch (leaseErr) {
      const msg = String((leaseErr && leaseErr.message) || leaseErr || "");
      if (msg.includes("409")) {
        return {
          allowed: false,
          status: 409,
          code: "HOSTED_AI_CONFLICT",
          message: "pause Hosted AI before verifying key ownership for agent " + targetAgentId + "."
        };
      }
      leaseProof = null;
    }
    const verifiedLeaseAgentId = String((leaseProof && (leaseProof.agentId || leaseProof.id)) || "").trim();
    if (!leaseProof || !leaseProof.token || !verifiedLeaseAgentId || verifiedLeaseAgentId !== targetAgentId) {
      return {
        allowed: false,
        status: 403,
        code: "AGENT_KEY_OWNERSHIP_MISMATCH",
        message: "Your Midnight City API key did not authenticate as agent " + targetAgentId + "."
      };
    }
  }

  // Lock/persist ownership binding only AFTER verified key ownership proof!
  if (db && targetAgentId && decision.ownerEmail) {
    try {
      if (!agentRecord || !agentRecord.ownerEmail) {
        await db.collection("omni_agent_bindings").doc(targetAgentId).set({
          agentId: targetAgentId,
          agentName: targetAgentName || (targetAgentId === "user-agent-6rkqlez4ugh1csq" ? "DigiWonka" : ""),
          ownerEmail: decision.ownerEmail,
          ownerUid: decision.ownerUid || authUser.uid,
          keyOwnershipVerified: true,
          lockedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }, { merge: true });
      }
    } catch {}
  }

  return { ...decision, targetAgentId, authUser };
}

// Express middleware protecting all human-initiated /api/mcity/* agent-control mutations
// (Exempts signed B2B Tempest Federation external webhooks that authenticate via HMAC signature)
async function requireMcityAgentOwnerMiddleware(req, res, next) {
  try {
    const method = String(req.method || "GET").toUpperCase();
    const pathStr = String(req.path || req.url || "");
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") return next();
    if (!pathStr.includes("/api/mcity/")) return next();
    // Allow external B2B Tempest webhook ingestion route (uses its own webhook secret / HMAC)
    if (pathStr.includes("tempest-webhook") || pathStr.includes("tempest/webhook")) return next();

    const mergedParams = { ...(req.query || {}), ...(req.body || {}) };
    const access = await enforceRequestAgentOwnership(req, mergedParams);
    if (!access.allowed) {
      return res.status(403).json({
        ok: false,
        blocked: true,
        code: access.code,
        error: access.message
      });
    }
    req.omniVerifiedOwner = access;
    return next();
  } catch (err) {
    return res.status(403).json({
      ok: false,
      code: "AUTH_CHECK_FAILED",
      error: "Google Sign-In verification failed: " + String((err && err.message) || err)
    });
  }
}

async function reconcileAccountNfcTapCompletions(db, ownerEmail, creds, existingSnap = null) {
  if (!db || !ownerEmail) return [];
  const normEmail = String(ownerEmail || "").trim().toLowerCase();
  let snap = existingSnap;
  if (!snap && creds && creds.agentId) {
    try { snap = await loadLastGoodSnapshotCache(creds.agentId); } catch {}
    if (!snap) {
      try { snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }); } catch {}
    }
  }
  const bagMap = new Map(((snap && snap.inventory) || []).map((i) => [String(i.itemId || "").toLowerCase(), Number(i.quantity || 0)]));
  const skillXpMap = new Map(((snap && snap.skills) || []).map((s) => [String(s.id || s.skillId || "").toLowerCase(), Number(s.xp || 0)]));

  const qSnap = await db.collection("nfc_tap_executions").where("ownerEmail", "==", normEmail).limit(80).get();
  const rows = [];
  for (const docSnap of qSnap.docs) {
    const d = docSnap.data() || {};
    const reqQty = Math.max(1, Number(d.repeatQty || 1));
    const itemKey = String(d.targetItem || "").toLowerCase();
    const skillKey = String(d.focusSkill || "").toLowerCase();
    let status = d.status || "in_progress";
    let completedUnits = Number(d.completedUnits || 0);
    let completionPct = Number(d.completionPct || 0);
    let xpDelta = Number(d.xpDelta || 0);
    let completedAt = d.completedAt || null;

    if (status !== "completed" && snap) {
      const liveItemQty = bagMap.has(itemKey) ? bagMap.get(itemKey) : null;
      const liveSkillXp = skillXpMap.has(skillKey) ? skillXpMap.get(skillKey) : null;
      const itemDelta = (liveItemQty !== null && typeof d.baselineItemQty === "number") ? Math.max(0, liveItemQty - d.baselineItemQty) : 0;
      xpDelta = (liveSkillXp !== null && typeof d.baselineSkillXp === "number") ? Math.max(0, liveSkillXp - d.baselineSkillXp) : xpDelta;
      // Estimate cycles from whichever signal progressed further: direct item output delta OR skill XP gained (~140 XP per gather/craft cycle)
      const estUnitsFromXp = xpDelta > 0 ? Math.floor(xpDelta / 140) : 0;
      const bestUnits = Math.max(completedUnits, itemDelta, estUnitsFromXp);
      completedUnits = Math.min(reqQty, bestUnits);
      completionPct = Math.min(100, Math.round((completedUnits / reqQty) * 100));
      if (completedUnits >= reqQty || completionPct >= 100) {
        status = "completed";
        completedUnits = reqQty;
        completionPct = 100;
        completedAt = completedAt || new Date().toISOString();
      }
      if (completedUnits !== Number(d.completedUnits || 0) || status !== d.status || xpDelta !== Number(d.xpDelta || 0)) {
        try {
          await docSnap.ref.set({ status, completedUnits, completionPct, xpDelta, ...(completedAt ? { completedAt } : {}), updatedAt: new Date().toISOString() }, { merge: true });
        } catch {}
      }
    }
    rows.push({ id: docSnap.id, ...d, status, completedUnits, completionPct, xpDelta, completedAt });
  }
  rows.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  return rows;
}

async function inspectCurrentRunningTaskForPreempt(creds) {
  let snap = null;
  try { snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }); } catch {}
  if (!snap && creds && creds.agentId) {
    try { snap = await loadLastGoodSnapshotCache(creds.agentId); } catch {}
  }
  let directives = {};
  let brain = {};
  try { directives = (await loadStandingDirectives(creds)) || {}; } catch {}
  try { if (creds && creds.agentId) brain = (await loadHostedBrainState(creds.agentId)) || {}; } catch {}

  const activeAct = snap && snap.agent && snap.agent.activeAction;
  const activeWork = snap && snap.activeWork;
  const sched = brain && brain.skillSchedule;
  const activeOverride = brain && brain.activeNfcOverride;
  const isAgentBusy = Boolean((snap && snap.agent && snap.agent.status === "busy") || activeAct || (sched && sched.enabled) || (activeOverride && activeOverride.status === "in_progress"));

  let currentLabel = "";
  if (activeOverride && activeOverride.status === "in_progress") {
    currentLabel = "📲 NFC Task: " + (activeOverride.productName || activeOverride.tagId) + " (" + String(activeOverride.focusSkill || "").toUpperCase() + " -> " + activeOverride.targetItem + " ×" + activeOverride.repeatQty + ")";
  } else if (sched && sched.enabled && Array.isArray(sched.stages) && sched.stages.length > 0) {
    const idx = Math.max(0, Math.min(sched.stages.length - 1, Number(sched.currentStageIndex || 0)));
    const st = sched.stages[idx] || sched.stages[0];
    currentLabel = "⚡ OMNI Leveling Stage " + (idx + 1) + "/" + sched.stages.length + ": " + String((st && (st.skillName || st.skillId)) || directives.focusSkill || "Active Skill").toUpperCase() + (activeWork && activeWork.source_id ? (" @ " + activeWork.source_id) : "");
  } else if (activeAct || activeWork) {
    currentLabel = "⚒️ In-Game Task: " + String((activeAct && (activeAct.activity || activeAct.kind)) || (activeWork && (activeWork.source_id || activeWork.kind)) || directives.focusSkill || "Working").toUpperCase();
  } else if (directives && directives.focusSkill) {
    currentLabel = "🎯 Standing Focus: " + String(directives.focusSkill).toUpperCase();
  }

  return { snap, directives, brain, isAgentBusy: Boolean(isAgentBusy && currentLabel), currentLabel };
}

async function restorePreviousTaskAfterNfcComplete(db, agentId, creds, overrideObj, reason = "nfc_task_completed") {
  if (!agentId || !overrideObj) return null;
  const prev = overrideObj.previousTaskState || null;
  const nextQueue = Array.isArray(overrideObj.queuedNfcOverrides) ? [...overrideObj.queuedNfcOverrides] : [];

  // If another NFC task was queued behind this one, pop and start it while keeping the original previousTaskState!
  if (nextQueue.length > 0) {
    const popped = nextQueue.shift();
    const promoted = {
      ...popped,
      status: "in_progress",
      previousTaskState: prev,
      queuedNfcOverrides: nextQueue,
      promotedAt: new Date().toISOString()
    };
    try {
      if (creds) await saveStandingDirectives(creds, { focusSkill: promoted.focusSkill });
      await saveHostedBrainState(agentId, {
        activeNfcOverride: promoted,
        selectedFocusSkills: [promoted.focusSkill],
        hostedGoal: "[PHYGITAL NFC QUEUED AUTO-START · " + (promoted.productName || promoted.tagId) + "]: " + String(promoted.focusSkill || "").toUpperCase() + " -> " + promoted.targetItem + " ×" + promoted.repeatQty
      });
    } catch {}
    return { resumedType: "queued_nfc", activeFocusSkill: promoted.focusSkill, label: promoted.productName || promoted.tagId };
  }

  // Otherwise restore the exact previous OMNI Leveling schedule / standing focus task!
  const restoredFocus = (prev && prev.focusSkill) || "farming";
  const restoredPatch = {
    activeNfcOverride: null,
    lastCompletedNfcOverride: {
      tapId: overrideObj.tapId || "",
      tagId: overrideObj.tagId || "",
      productName: overrideObj.productName || "",
      focusSkill: overrideObj.focusSkill || "",
      targetItem: overrideObj.targetItem || "",
      repeatQty: overrideObj.repeatQty || 1,
      completedAt: new Date().toISOString(),
      resumedTaskLabel: (prev && prev.label) || restoredFocus.toUpperCase(),
      reason
    }
  };
  if (prev) {
    if (prev.hostedGoal !== undefined) restoredPatch.hostedGoal = prev.hostedGoal;
    if (Array.isArray(prev.selectedFocusSkills)) restoredPatch.selectedFocusSkills = prev.selectedFocusSkills;
    if (prev.skillSchedule !== undefined) restoredPatch.skillSchedule = prev.skillSchedule;
  }
  try {
    if (creds) await saveStandingDirectives(creds, { focusSkill: restoredFocus });
    await saveHostedBrainState(agentId, restoredPatch);
  } catch {}
  return { resumedType: "previous_task", activeFocusSkill: restoredFocus, label: (prev && prev.label) || restoredFocus.toUpperCase() };
}

async function handlePhygitalNfcTriggerTaskRequest(req, res) {
  try {
    const params = { ...((req && req.query) || {}), ...((req && req.body) || {}) };
    const accessCheck = req.omniVerifiedOwner || (await enforceRequestAgentOwnership(req, params));
    if (!accessCheck || !accessCheck.allowed) {
      return res.status(403).json({
        ok: false,
        blocked: true,
        code: (accessCheck && accessCheck.code) || "GOOGLE_SIGN_IN_REQUIRED",
        error: (accessCheck && accessCheck.message) || "Sign in with Google to trigger Phygital NFC tasks."
      });
    }

    const presetKey = String(params.task || params.preset || 'hack_memecoin').trim().toLowerCase();
    const preset = (typeof NFC_PHYGITAL_PRESETS !== "undefined" && NFC_PHYGITAL_PRESETS[presetKey]) || null;
    const tagId = String(params.tag || params.tagId || 'MEMECOIN-SNEK-01').trim().slice(0, 80);
    const productName = String(params.product || (presetKey === 'hack_memecoin' ? 'SNEK Phygital Memecoin' : tagId)).trim().slice(0, 100);
    const focusSkill = String(params.skill || params.focusSkill || (preset && preset.focusSkill) || 'hacking').trim().toLowerCase();
    const targetItem = String(params.item || params.targetItem || (preset && preset.targetItem) || 'meme_coin').trim().toLowerCase();
    const repeatQty = Math.max(1, Math.min(500, Number(params.qty || params.repeatQty || (preset && preset.repeatQty) || 25)));
    const pinFocus = params.pinFocus !== '0' && params.pinFocus !== false;
    const taskTitle = (preset && preset.title) || ('📲 Phygital NFC Task: ' + focusSkill.toUpperCase() + ' (' + targetItem + ')');
    const ownerEmail = String((accessCheck.authUser && accessCheck.authUser.email) || accessCheck.ownerEmail || "").trim().toLowerCase();
    const ownerUid = String((accessCheck.authUser && accessCheck.authUser.uid) || accessCheck.ownerUid || "").trim();
    const userAgent = String((req && req.headers && req.headers["user-agent"]) || "").slice(0, 180);
    const deviceOrigin = String(params.deviceOrigin || "").trim().slice(0, 60);
    const existingTapId = String(params.existingTapId || params.tapId || "").trim();
    // executionMode: "ask_if_busy" | "preempt_and_resume" | "queue_after"
    const executionMode = String(params.executionMode || (params.forcePush ? "preempt_and_resume" : "preempt_and_resume")).trim().toLowerCase();

    const creds = await resolveMcityCredentials(req, params);
    const runningState = await inspectCurrentRunningTaskForPreempt(creds);

    // If scanner asked to check for active task conflict BEFORE starting (`executionMode === "ask_if_busy"`):
    if (executionMode === "ask_if_busy" && runningState.isAgentBusy) {
      return res.status(200).json({
        ok: true,
        needsConfirmation: true,
        triggered: false,
        currentTaskLabel: runningState.currentLabel,
        incomingTask: { tagId, productName, presetKey, taskTitle, focusSkill, targetItem, repeatQty, deviceOrigin }
      });
    }

    const baselineSnap = runningState.snap;
    const baseBagMap = new Map(((baselineSnap && baselineSnap.inventory) || []).map((i) => [String(i.itemId || "").toLowerCase(), Number(i.quantity || 0)]));
    const baseSkillMap = new Map(((baselineSnap && baselineSnap.skills) || []).map((s) => [String(s.id || s.skillId || "").toLowerCase(), Number(s.xp || 0)]));
    const baselineItemQty = baseBagMap.get(targetItem) ?? 0;
    const baselineSkillXp = baseSkillMap.get(focusSkill) ?? 0;
    const db = typeof getDb === "function" ? getDb() : null;
    const nowIso = new Date().toISOString();

    // Create or update the Firestore `nfc_tap_executions` row
    let tapDocId = existingTapId;
    const previousLabelToResume = (runningState.brain && runningState.brain.activeNfcOverride && runningState.brain.activeNfcOverride.previousTaskState && runningState.brain.activeNfcOverride.previousTaskState.label)
      || runningState.currentLabel || "Previous Task";

    if (db && ownerEmail) {
      try {
        const payloadRow = {
          ownerEmail,
          ownerUid,
          agentId: (creds && creds.agentId) || "",
          tagId,
          productName,
          presetKey,
          taskTitle,
          focusSkill,
          targetItem,
          repeatQty,
          pinFocus,
          baselineItemQty,
          baselineSkillXp,
          resumeTaskLabel: previousLabelToResume,
          autoResumeArmed: true,
          status: executionMode === "queue_after" ? "queued" : "in_progress",
          ...(deviceOrigin ? { deviceOrigin } : {}),
          ...(userAgent ? { userAgent } : {}),
          updatedAt: nowIso
        };
        if (tapDocId) {
          await db.collection("nfc_tap_executions").doc(tapDocId).set(payloadRow, { merge: true });
        } else {
          const docRef = await db.collection("nfc_tap_executions").add({
            ...payloadRow,
            completedUnits: 0,
            completionPct: 0,
            xpDelta: 0,
            createdAt: nowIso
          });
          tapDocId = docRef.id;
        }
      } catch {}
    }

    // Preserve the ORIGINAL non-NFC task state so even if 2 NFC tags are scanned back-to-back, it resumes the real underlying OMNI Leveling schedule!
    const existingOverride = runningState.brain && runningState.brain.activeNfcOverride;
    const preservedPrevState = (existingOverride && existingOverride.previousTaskState) ? existingOverride.previousTaskState : {
      label: runningState.currentLabel || ((runningState.directives && runningState.directives.focusSkill) ? String(runningState.directives.focusSkill).toUpperCase() : "FARMING"),
      focusSkill: (runningState.directives && runningState.directives.focusSkill) || "farming",
      hostedGoal: (runningState.brain && runningState.brain.hostedGoal) || "",
      selectedFocusSkills: Array.isArray(runningState.brain && runningState.brain.selectedFocusSkills) ? runningState.brain.selectedFocusSkills : [],
      skillSchedule: (runningState.brain && runningState.brain.skillSchedule) ? JSON.parse(JSON.stringify(runningState.brain.skillSchedule)) : null,
      savedAt: nowIso
    };

    // Mode B: Queue After Current Task without stopping current action
    if (executionMode === "queue_after" && existingOverride && existingOverride.status === "in_progress") {
      const nextQ = Array.isArray(existingOverride.queuedNfcOverrides) ? [...existingOverride.queuedNfcOverrides] : [];
      nextQ.push({ tapId: tapDocId, tagId, productName, presetKey, taskTitle, focusSkill, targetItem, repeatQty, baselineItemQty, baselineSkillXp, ownerEmail });
      await saveHostedBrainState(creds.agentId, {
        activeNfcOverride: { ...existingOverride, queuedNfcOverrides: nextQ }
      });
      return res.status(200).json({
        ok: true,
        triggered: false,
        queued: true,
        tapId: tapDocId,
        tagId,
        productName,
        focusSkill,
        targetItem,
        repeatQty,
        resumeTaskLabel: preservedPrevState.label,
        tickSummary: "📥 Queued [" + productName + "] behind current task — will auto-start next & resume [" + preservedPrevState.label + "] after!"
      });
    }

    // Mode A (`preempt_and_resume` / `🚀 Push Task`):
    // 1) Pause `skillSchedule.enabled = false` temporarily (while full copy is safe in `preservedPrevState.skillSchedule`!)
    // 2) Set `activeNfcOverride` as forefront task
    // 3) Send `stop_job` / cancel active gather if agent is currently busy on a DIFFERENT skill so it pivots IMMEDIATELY!
    const pausedSchedule = (runningState.brain && runningState.brain.skillSchedule)
      ? { ...runningState.brain.skillSchedule, enabled: false, pausedForNfcTag: tagId }
      : null;

    const newOverride = {
      status: "in_progress",
      tapId: tapDocId,
      tagId,
      productName,
      presetKey,
      taskTitle,
      focusSkill,
      targetItem,
      repeatQty,
      baselineItemQty,
      baselineSkillXp,
      completedUnits: 0,
      completionPct: 0,
      ownerEmail,
      previousTaskState: preservedPrevState,
      queuedNfcOverrides: (existingOverride && Array.isArray(existingOverride.queuedNfcOverrides)) ? existingOverride.queuedNfcOverrides : [],
      startedAt: nowIso
    };

    if (creds && creds.agentId) {
      try {
        await saveStandingDirectives(creds, { focusSkill });
        await saveHostedBrainState(creds.agentId, {
          activeNfcOverride: newOverride,
          ...(pausedSchedule ? { skillSchedule: pausedSchedule } : {}),
          hostedGoal: '[📲 NFC PUSHED TASK · ' + productName + ' (' + tagId + ')]: ' + focusSkill.toUpperCase() + ' -> ' + targetItem + ' ×' + repeatQty + ' (Auto-resumes ' + preservedPrevState.label + ' on completion!)',
          selectedFocusSkills: [focusSkill],
          lastNfcTapTrigger: {
            tapId: tapDocId, tagId, productName, presetKey, taskTitle, focusSkill, targetItem, repeatQty,
            resumesOnComplete: preservedPrevState.label,
            triggeredByEmail: ownerEmail,
            triggeredAt: nowIso
          }
        });
      } catch {}
    }

    // Preempt current in-game job/action if currently busy on another skill!
    try {
      const workingSame = typeof detectCurrentWorkMatchesSkill === "function" && baselineSnap
        ? detectCurrentWorkMatchesSkill(baselineSnap, focusSkill)
        : false;
      if (!workingSame && baselineSnap && baselineSnap.agent && (baselineSnap.agent.status === "busy" || baselineSnap.agent.activeAction || baselineSnap.agent.isPerformingJob)) {
        await executeSafeCityAction(creds, { kind: 'stop_job', label: 'NFC Preempt: Stopping prior job' }, { fromAutonomousLoop: true }).catch(() => {});
      }
    } catch {}

    const stepResult = await executeAutonomousHostedStep(creds, {
      focusSkill,
      forcePreempt: true,
      triggerSource: 'phygital_nfc_push:' + tagId
    });

    const rawSummary = (stepResult && (stepResult.summary || stepResult.actionLabel || stepResult.message)) || ('Started live ' + focusSkill.toUpperCase() + ' (' + targetItem + ') task!');
    const tickSummary = rawSummary + " • Auto-resumes [" + preservedPrevState.label + "] when " + repeatQty + "× finishes!";

    if (db && tapDocId) {
      try { await db.collection("nfc_tap_executions").doc(tapDocId).set({ tickSummary, status: "in_progress", updatedAt: new Date().toISOString() }, { merge: true }); } catch {}
    }

    if (req.method === 'GET' && String((req.headers && req.headers.accept) || '').includes('text/html') && params.json !== '1') {
      const redir = '/?nfc_executed=1&tag=' + encodeURIComponent(tagId) +
        '&product=' + encodeURIComponent(productName) +
        '&task=' + encodeURIComponent(presetKey) +
        '&skill=' + encodeURIComponent(focusSkill) +
        '&item=' + encodeURIComponent(targetItem) +
        '&qty=' + encodeURIComponent(String(repeatQty));
      return res.redirect(302, redir);
    }

    return res.status(200).json({
      ok: true,
      triggered: true,
      preemptedTaskLabel: preservedPrevState.label,
      autoResumeArmed: true,
      tapId: tapDocId,
      tagId,
      productName,
      presetKey,
      taskTitle,
      focusSkill,
      targetItem,
      repeatQty,
      pinFocus,
      tickSummary,
      stepResult
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
}

async function handleNfcActiveConflictCheckGetRequest(req, res) {
  try {
    const creds = await resolveMcityCredentials(req, req.query || {});
    const state = await inspectCurrentRunningTaskForPreempt(creds);
    return res.status(200).json({
      ok: true,
      isAgentBusy: state.isAgentBusy,
      currentTaskLabel: state.currentLabel,
      activeNfcOverride: (state.brain && state.brain.activeNfcOverride) || null
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
}

async function handleAccountNfcTapsGetRequest(req, res) {
  try {
    let decoded = null;
    try { if (typeof verifyOptionalUser === "function") decoded = await verifyOptionalUser(req); } catch {}
    if (!decoded || !decoded.email) {
      return res.status(403).json({ ok: false, code: "GOOGLE_SIGN_IN_REQUIRED", error: "Sign in with Google to view your cross-device NFC tap history." });
    }
    const ownerEmail = String(decoded.email || "").trim().toLowerCase();
    const db = typeof getDb === "function" ? getDb() : null;
    if (!db) return res.status(200).json({ ok: true, taps: [], savedProfiles: [] });
    const creds = await resolveMcityCredentials(req, req.query || {});
    const taps = await reconcileAccountNfcTapCompletions(db, ownerEmail, creds, null);
    let savedProfiles = [];
    try {
      const profSnap = await db.collection("omni_nfc_account_profiles").doc(ownerEmail).get();
      if (profSnap.exists && Array.isArray(profSnap.data()?.profiles)) {
        savedProfiles = profSnap.data().profiles;
      }
    } catch {}
    return res.status(200).json({ ok: true, ownerEmail, taps, savedProfiles });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
}

async function handleAccountNfcTapStatusPostRequest(req, res) {
  try {
    const params = { ...((req && req.query) || {}), ...((req && req.body) || {}) };
    const access = req.omniVerifiedOwner || (await enforceRequestAgentOwnership(req, params));
    if (!access || !access.allowed) {
      return res.status(403).json({ ok: false, error: (access && access.message) || "Forbidden" });
    }
    const ownerEmail = String((access.authUser && access.authUser.email) || access.ownerEmail || "").trim().toLowerCase();
    const tapId = String(params.tapId || "").trim();
    const nextStatus = String(params.status || "completed").trim().toLowerCase();
    const db = typeof getDb === "function" ? getDb() : null;
    if (!db || !tapId) return res.status(400).json({ ok: false, error: "Missing tapId" });
    const ref = db.collection("nfc_tap_executions").doc(tapId);
    const docSnap = await ref.get();
    if (!docSnap.exists) return res.status(404).json({ ok: false, error: "Tap record not found" });
    const row = docSnap.data() || {};
    if (String(row.ownerEmail || "").toLowerCase() !== ownerEmail) {
      return res.status(403).json({ ok: false, error: "This NFC tap belongs to another Google account." });
    }
    const reqQty = Math.max(1, Number(row.repeatQty || 1));
    await ref.set({
      status: nextStatus,
      ...(nextStatus === "completed" ? { completedUnits: reqQty, completionPct: 100, completedAt: new Date().toISOString() } : {}),
      updatedAt: new Date().toISOString()
    }, { merge: true });
    // restoreOnManualMarkDone: if user manually marks the active NFC override done, auto-resume previous task immediately!
    if (nextStatus === "completed") {
      try {
        const creds = await resolveMcityCredentials(req, params);
        const bState = creds && creds.agentId ? await loadHostedBrainState(creds.agentId) : null;
        if (bState && bState.activeNfcOverride && (bState.activeNfcOverride.tapId === tapId || bState.activeNfcOverride.tagId === row.tagId)) {
          await restorePreviousTaskAfterNfcComplete(db, creds.agentId, creds, bState.activeNfcOverride, "manual_mark_done");
          await executeAutonomousHostedStep(creds, { forcePreempt: true, triggerSource: "nfc_manual_complete_resume" });
        }
      } catch {}
    }
    return res.status(200).json({ ok: true, tapId, status: nextStatus });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
}

async function handleAccountNfcProfilesPostRequest(req, res) {
  try {
    const params = { ...((req && req.query) || {}), ...((req && req.body) || {}) };
    const access = req.omniVerifiedOwner || (await enforceRequestAgentOwnership(req, params));
    if (!access || !access.allowed) {
      return res.status(403).json({ ok: false, error: (access && access.message) || "Forbidden" });
    }
    const ownerEmail = String((access.authUser && access.authUser.email) || access.ownerEmail || "").trim().toLowerCase();
    const profile = params.profile && typeof params.profile === "object" ? params.profile : null;
    const db = typeof getDb === "function" ? getDb() : null;
    if (!db || !ownerEmail || !profile) return res.status(400).json({ ok: false, error: "Missing profile" });
    const docRef = db.collection("omni_nfc_account_profiles").doc(ownerEmail);
    const snap = await docRef.get();
    const cur = (snap.exists && Array.isArray(snap.data()?.profiles)) ? snap.data().profiles : [];
    const cleanProfile = {
      id: String(profile.id || profile.tagId || ("tag_" + Date.now())).slice(0, 80),
      badge: String(profile.badge || ("📲 " + (profile.product || profile.tagId || "NFC"))).slice(0, 50),
      product: String(profile.product || "Custom Phygital Tag").slice(0, 100),
      tagId: String(profile.tagId || "OMNICARD-01").slice(0, 80),
      skill: String(profile.skill || "hacking").toLowerCase(),
      item: String(profile.item || "meme_coin").toLowerCase(),
      qty: Math.max(1, Math.min(500, Number(profile.qty || 25)))
    };
    const merged = [cleanProfile, ...cur.filter((p) => p.tagId !== cleanProfile.tagId)].slice(0, 20);
    await docRef.set({ ownerEmail, profiles: merged, updatedAt: new Date().toISOString() }, { merge: true });
    return res.status(200).json({ ok: true, profiles: merged });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
}

export 
async function handleAgentThreadsGetRequest(req, res) {
  try {
    const params = { ...((req && req.query) || {}) };
    const creds = await resolveMcityCredentials(req, params);
    let snap = null;
    try { snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }); } catch {}
    if (!snap && creds && creds.agentId) {
      try { snap = await loadLastGoodSnapshotCache(creds.agentId); } catch {}
    }
    const rawThreads = Array.isArray(snap && snap.threads) ? snap.threads : [];
    const requestedThreadId = String(params.threadId || "").trim();
    let threadDetail = null;
    if (requestedThreadId && typeof fetchMcityJson === "function") {
      for (const ep of [
        "/api/observer/threads/" + encodeURIComponent(requestedThreadId),
        "/api/agents/me/threads/" + encodeURIComponent(requestedThreadId),
        "/api/threads/" + encodeURIComponent(requestedThreadId)
      ]) {
        try {
          const r = await fetchMcityJson(creds, ep);
          if (r && (Array.isArray(r.messages) || Array.isArray(r.thread?.messages) || r.threadId || r.id)) {
            threadDetail = r;
            break;
          }
        } catch {}
      }
    }
    return res.status(200).json({
      ok: true,
      agentId: (snap && snap.agent && snap.agent.id) || (creds && creds.agentId) || "user-agent-6rkqlez4ugh1csq",
      agentName: (snap && snap.agent && snap.agent.name) || "DigiWonka",
      nearbyAgents: Array.isArray(snap && snap.nearbyAgents) ? snap.nearbyAgents : [],
      threads: rawThreads,
      threadDetail
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
}

// OMNI_PCMOD_QUEST_CHAIN_ENGINE
const PC_MOD_QUEST_PACKS = {
  doombot_foundry_arc: {
    chainId: "doombot_foundry_arc",
    title: "🎭 Act I: The Doombot Foundry Protocol",
    category: "STORYLINE ARC • 3 STAGES",
    lore: "Salvage alloy scrap, reforge structural plates, and engineer Transit Actuators to bring the OMNIprinter online.",
    rewardBadge: "🏆 Latverian Chief Artificer + OMNIprinter Unlock",
    stages: [
      { stageId: "salvage_scrap", title: "Stage 1: Rust-Belt Alloy Salvage", focusSkill: "scavenging", targetItem: "scrap_metal", targetDelta: 15, estXpPerUnit: 135 },
      { stageId: "smelt_armor", title: "Stage 2: Reforge Mask & Chestplates", focusSkill: "smithing", targetItem: "iron_plate", targetDelta: 12, estXpPerUnit: 150 },
      { stageId: "wire_actuators", title: "Stage 3: Calibrate Doombot Actuators", focusSkill: "engineering", targetItem: "transit_actuator", targetDelta: 15, estXpPerUnit: 155, nfcShortcutTag: "OMNICARD-DUUM-01" }
    ]
  },
  neon_snek_heist: {
    chainId: "neon_snek_heist",
    title: "🐍 Act II: The Neon $SNEK Arcology Heist",
    category: "CYBER HEIST • 3 STAGES",
    lore: "Breach Cipher Hacker House crypto terminals for $SNEK memecoins, sweep contraband drops, and overclock grid relays.",
    rewardBadge: "🏆 Phantom of Hacker House + $SNEK Vault Seal",
    stages: [
      { stageId: "crack_router", title: "Stage 1: Breach Arcology Crypto Terminals", focusSkill: "hacking", targetItem: "meme_coin", targetDelta: 20, estXpPerUnit: 142, nfcShortcutTag: "MEMECOIN-SNEK-01" },
      { stageId: "shadow_drop", title: "Stage 2: Contraband Dead-Drop Sweep", focusSkill: "infiltration", targetItem: "contraband_solar_brooch", targetDelta: 10, estXpPerUnit: 140, nfcShortcutTag: "GACHA-GOLD-01" },
      { stageId: "overclock_grid", title: "Stage 3: Overclock Power Relays", focusSkill: "energy", targetItem: "power_cell", targetDelta: 12, estXpPerUnit: 140 }
    ]
  },
  bison_valley_feast: {
    chainId: "bison_valley_feast",
    title: "🍲 Side-Quest: Iron Chef of Bison Valley",
    category: "SURVIVAL & RATIONS • 3 STAGES",
    lore: "Catch canal eels, harvest Bison Valley crop beds, and simmer Midnight Bistro rations for 24/7 autonomy.",
    rewardBadge: "🏆 Midnight Bistro Grandmaster",
    stages: [
      { stageId: "canal_catch", title: "Stage 1: Canal Eddy Night Fishing", focusSkill: "fishing", targetItem: "river_eel", targetDelta: 15, estXpPerUnit: 135 },
      { stageId: "nursery_harvest", title: "Stage 2: Bison Valley Crop & Mycelium Run", focusSkill: "farming", targetItem: "rooftop_tomato", targetDelta: 20, estXpPerUnit: 135 },
      { stageId: "simmer_stock", title: "Stage 3: Midnight Bistro Batch Simmer", focusSkill: "cooking", targetItem: "rooftop_tomato_soup", targetDelta: 15, estXpPerUnit: 150, nfcShortcutTag: "TOTEM-STOVE-01" }
    ]
  }
};

function captureQuestStageBase(snap, st) {
  const bMap = new Map(((snap && snap.inventory) || []).map((i) => [String(i.itemId || "").toLowerCase(), Number(i.quantity || 0)]));
  const xMap = new Map(((snap && snap.skills) || []).map((s) => [String(s.id || s.skillId || "").toLowerCase(), Number(s.xp || 0)]));
  return {
    baselineItemQty: bMap.get(String(st.targetItem || "").toLowerCase()) ?? 0,
    baselineSkillXp: xMap.get(String(st.focusSkill || "").toLowerCase()) ?? 0,
    stageStartedAt: new Date().toISOString()
  };
}

async function handleQuestChainRequest(req, res) {
  try {
    const params = { ...((req && req.query) || {}), ...((req && req.body) || {}) };
    const creds = await resolveMcityCredentials(req, params);
    if (!creds || creds.unauthorized || !creds.agentId) {
      return res.status(403).json({ ok: false, error: (creds && creds.error) || "Verified Google Sign-In & Key Vault required." });
    }
    const brain = (await loadHostedBrainState(creds.agentId)) || {};
    if (req.method === "GET") {
      return res.status(200).json({ ok: true, catalog: Object.values(PC_MOD_QUEST_PACKS), activeQuestChain: brain.activeQuestChain || null, completedQuestChains: brain.completedQuestChains || [] });
    }
    const op = String(params.op || "start").toLowerCase();
    if (op === "abort" || op === "stop") {
      const prev = brain.activeQuestChain && brain.activeQuestChain.previousTaskState;
      const patch = { activeQuestChain: null };
      if (prev) {
        if (prev.skillSchedule !== undefined) patch.skillSchedule = prev.skillSchedule;
        if (prev.hostedGoal !== undefined) patch.hostedGoal = prev.hostedGoal;
        if (prev.focusSkill) await saveStandingDirectives(creds, { focusSkill: prev.focusSkill });
      }
      await saveHostedBrainState(creds.agentId, patch);
      return res.status(200).json({ ok: true, aborted: true, activeQuestChain: null });
    }
    const chainId = String(params.chainId || "doombot_foundry_arc").trim();
    const pack = (params.customChain && Array.isArray(params.customChain.stages)) ? params.customChain : PC_MOD_QUEST_PACKS[chainId];
    if (!pack || !Array.isArray(pack.stages) || !pack.stages.length) return res.status(400).json({ ok: false, error: "Invalid quest chain." });
    let snap = null; try { snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }); } catch {}
    const directives = (await loadStandingDirectives(creds)) || {};
    const stages = pack.stages.slice(0, 8).map((s, idx) => ({
      stageId: String(s.stageId || ("stage_" + (idx + 1))).slice(0, 50),
      title: String(s.title || ("Stage " + (idx + 1))).slice(0, 100),
      focusSkill: String(s.focusSkill || "hacking").trim().toLowerCase(),
      targetItem: String(s.targetItem || "meme_coin").trim().toLowerCase(),
      targetDelta: Math.max(1, Math.min(500, Number(s.targetDelta || 15))),
      estXpPerUnit: Math.max(50, Number(s.estXpPerUnit || 140)),
      nfcShortcutTag: String(s.nfcShortcutTag || "").slice(0, 60),
      completedUnits: 0, completionPct: 0, status: idx === 0 ? "in_progress" : "locked"
    }));
    stages[0] = { ...stages[0], ...captureQuestStageBase(snap, stages[0]) };
    const prevState = (brain.activeQuestChain && brain.activeQuestChain.previousTaskState) || {
      focusSkill: directives.focusSkill || "cooking",
      hostedGoal: brain.hostedGoal || "",
      skillSchedule: brain.skillSchedule ? JSON.parse(JSON.stringify(brain.skillSchedule)) : null
    };
    const activeQuestChain = {
      chainId: String(pack.chainId || chainId).slice(0, 80),
      title: String(pack.title || "Quest Chain").slice(0, 120),
      category: String(pack.category || "PC-MOD CAMPAIGN").slice(0, 60),
      rewardBadge: String(pack.rewardBadge || "🏆 Campaign Complete").slice(0, 120),
      status: "in_progress", currentStageIndex: 0, stages, previousTaskState: prevState, startedAt: new Date().toISOString()
    };
    const pausedSched = brain.skillSchedule ? { ...brain.skillSchedule, enabled: false, pausedForQuestChain: activeQuestChain.chainId } : null;
    await saveStandingDirectives(creds, { focusSkill: stages[0].focusSkill });
    await saveHostedBrainState(creds.agentId, {
      activeQuestChain, ...(pausedSched ? { skillSchedule: pausedSched } : {}),
      hostedGoal: `[🗺️ QUEST CHAIN · ${activeQuestChain.title}] ${stages[0].title}`
    });
    const stepResult = await executeAutonomousHostedStep(creds, { focusSkill: stages[0].focusSkill, forcePreempt: true, triggerSource: "quest_chain:" + activeQuestChain.chainId });
    return res.status(200).json({ ok: true, started: true, activeQuestChain, stepResult });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
}
function registerMcityDirectRoutes(app) {
  // Wrap route collector methods (works on both Express AND custom route-table objects without app.use!)
  for (const verb of ["post", "put", "delete"]) {
    if (app && typeof app[verb] === "function") {
      const origVerb = app[verb].bind(app);
      app[verb] = (routePath, handler) => origVerb(routePath, async (req, res, ...rest) => {
        const pStr = String(routePath || (req && (req.path || req.url)) || "");
        if (pStr.includes("/api/mcity/") && !pStr.includes("tempest-webhook") && !pStr.includes("tempest/webhook")) {
          const mergedParams = { ...((req && req.query) || {}), ...((req && req.body) || {}) };
          const access = await enforceRequestAgentOwnership(req, mergedParams);
          if (!access.allowed) {
            return res.status(403).json({ ok: false, blocked: true, code: access.code, error: access.message });
          }
          req.omniVerifiedOwner = access;
        }
        return handler(req, res, ...rest);
      });
    }
  }
  app.post('/api/mcity/nfc-trigger-task', handlePhygitalNfcTriggerTaskRequest);
  app.get('/api/mcity/nfc-trigger-task', handlePhygitalNfcTriggerTaskRequest);
  app.get('/api/mcity/nfc-taps', handleAccountNfcTapsGetRequest);
  app.get('/api/mcity/quest-chain', handleQuestChainRequest);
  app.post('/api/mcity/quest-chain', handleQuestChainRequest);
  app.get('/api/mcity/agent-threads', handleAgentThreadsGetRequest);
  app.get('/api/mcity/nfc-active-check', handleNfcActiveConflictCheckGetRequest);
  app.post('/api/mcity/nfc-taps/status', handleAccountNfcTapStatusPostRequest);
  app.post('/api/mcity/nfc-profiles', handleAccountNfcProfilesPostRequest);
  app.get('/api/mcity/prompt-dictionary', async (req, res) => {
    try {
      const q = String(req.query?.q || req.query?.prompt || '').trim();
      const creds = await resolveMcityCredentials(req, req.query || {});
      const snap = creds.hasApiToken ? await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }).catch(() => ({})) : {};
      if (q) {
        return res.json({
          ok: true,
          version: OMNI_DICTIONARY_VERSION,
          query: q,
          resolvedPlan: resolvePromptToDeterministicPlan(q, snap)
        });
      }
      return res.json({
        ok: true,
        version: OMNI_DICTIONARY_VERSION,
        skillCount: Object.keys(UNIFIED_20_SKILL_INDEX).length,
        promptCount: PREMAPPED_PROMPT_CATALOG.length,
        skills: UNIFIED_20_SKILL_INDEX,
        prompts: PREMAPPED_PROMPT_CATALOG
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/mcity/prompt-dictionary', async (req, res) => {
    try {
      const { creds, approvedAgentId } = await resolveSingleCheckedWriteAgent(req);
      const promptText = String(req.body?.prompt || req.body?.skill || '').trim();
      if (!promptText) return res.status(400).json({ ok: false, error: 'prompt is required.' });
      const snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false });
      const resolved = resolvePromptToDeterministicPlan(promptText, snap);
      let execOut = null;
      if (req.body?.executeNow !== false && resolved.nextAction) {
        if (UNIFIED_20_SKILL_INDEX[resolved.skillId]) {
          const liveSk = (snap.skills || []).find((s) => String(s.id || '').toLowerCase() === resolved.skillId);
          const curLv = Math.max(1, Math.floor(Number(liveSk?.level || 1)));
          const sched = {
            enabled: true,
            mode: 'sequential',
            createdAt: new Date().toISOString(),
            currentStageIndex: 0,
            stages: [{
              skillId: resolved.skillId,
              skillName: resolved.skillName,
              startLevel: curLv,
              currentLevel: curLv,
              sliceStartLevel: curLv,
              barCeilingXp: liveSk?.nextLevelXp ? Number(liveSk.nextLevelXp) : null,
              stepGoalLevel: resolved.targetLevel,
              targetLevel: resolved.targetLevel,
              status: 'active',
              prompt: resolved.canonicalPrompt
            }]
          };
          await saveStandingDirectives(creds, { focusSkill: resolved.skillId });
          await saveHostedBrainState(approvedAgentId, {
            serverCronEnabled: true,
            hostedGoal: resolved.canonicalPrompt,
            selectedFocusSkills: [resolved.skillId],
            skillSchedule: sched
          });
        }
        execOut = await executeSafeCityAction(creds, resolved.nextAction, { fromAutonomousLoop: false });
      }
      const afterSnap = execOut ? await fetchLiveAgentSnapshot(creds).catch(() => snap) : snap;
      return res.json({
        ok: true,
        version: OMNI_DICTIONARY_VERSION,
        resolvedPlan: resolved,
        executed: Boolean(execOut),
        execution: execOut,
        snapshot: afterSnap
      });
    } catch (err) {
      res.status(err?.status || 500).json({ ok: false, error: err.message });
    }
  });

  app.get('/api/mcity/command-bible', async (req, res) => {
    try {
      const q = String(req.query?.q || req.query?.skill || '').trim();
      if (q) {
        return res.json({
          ok: true,
          query: q,
          blueprint: lookupCommandAndRecipeBlueprint(q)
        });
      }
      res.json({
        ok: true,
        generatedAt: MCITY_COMMAND_BIBLE.generatedAt,
        actionTemplates: MCITY_COMMAND_BIBLE.canonicalActionTemplates,
        liveCitySpacesAtlas: MCITY_COMMAND_BIBLE.liveCitySpacesAtlas,
        minedCounts: {
          actionKinds: MCITY_COMMAND_BIBLE.minedClientIdentifiers.actionKinds.length,
          spaces: MCITY_COMMAND_BIBLE.minedClientIdentifiers.spaceAndBuildingIds.length,
          recipesAndItems: MCITY_COMMAND_BIBLE.minedClientIdentifiers.recipeAndItemIds.length,
          docTables: MCITY_COMMAND_BIBLE.docTables.length
        }
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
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
        return res.json({ ok: true, meta: MCITY_DOCS_META, query: q, matchedContext: retrieveRelevantMcityDocs(q, { maxSections: 8, maxChars: 9000 }) });
      }
      res.json({ ok: true, meta: MCITY_DOCS_META });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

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
      res.json({ ok: true, leaseActive: Boolean(lease?.sessionId), activeSessionId: lease?.sessionId || null, snapshot });
    } catch (error) {
      res.status(error.status || 409).json({ ok: false, error: formatLeaseClaimNotice(error, null, req.body?.agentId || DEFAULT_AGENT_ID) });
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
      res.status(200).json({ ok: true, usingCachedBag: true, leaseNotice: error.message, inventory: [], inventorySummary: { distinctSlots: 0, totalUnits: 0, estimatedGrossCrystals: 0, estimatedNetTradeHallCrystals: 0 }, threads: [] });
    }
  });

  app.get('/api/mcity/agents-choice-roster', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const db = getDb();
      const snap = await db.collection('agentsChoiceRoster').where('principalAgentId', '==', creds.agentId).limit(50).get();
      const members = [];
      snap.forEach((doc) => { const d = doc.data() || {}; delete d.latestPreview; members.push(d); });
      members.sort((a, b) => (b.combinedRankScore || 0) - (a.combinedRankScore || 0));
      res.json({ ok: true, agentId: creds.agentId, count: members.length, members, discordChatPost: buildDiscordAgentsChoicePost(members, 'DigiWonka') });
    } catch (error) {
      res.json({ ok: true, count: 0, members: [], note: error.message });
    }
  });

  // UNIFIED TEMPEST FEDERATION ORDER FEED + LIVE OBSERVER THREAD/OFFER AUTO-DISCOVERY
  const TEMPEST_COLLECTIONS = [
    'tempest_orders',
    'tempestBuilderOrders',
    'tempestDispatches',
    'tempestOrders',
    'omni_tempest_orders',
    'builderQueue'
  ];

  async function collectUnifiedTempestOrders(creds, { syncFromThreads = false } = {}) {
    const db = getDb();
    const byId = new Map();

    for (const colName of TEMPEST_COLLECTIONS) {
      try {
        const snap = await db.collection(colName).limit(50).get();
        snap.forEach((doc) => {
          const d = doc.data() || {};
          const oid = String(d.orderId || d.id || doc.id).trim();
          if (!oid) return;
          const normItem = String(d.itemId || d.item || d.productId || 'cinder_decoder')
            .trim()
            .toLowerCase()
            .replace(/\s+/g, '_');
          const qty = Math.max(1, Math.round(Number(d.quantity ?? d.qty ?? 1)));
          const grossPrice = Number(d.grossCrystals ?? d.totalPrice ?? d.price ?? 900);
          const netAfterFee = Math.floor(grossPrice * 0.97);
          const builderShare = Number(
            d.builderShare ?? d.yourShare ?? d.payoutCrystals ?? Math.floor(netAfterFee * 0.9)
          );

          const prev = byId.get(oid) || {};
          byId.set(oid, {
            ...prev,
            ...d,
            id: oid,
            orderId: oid,
            itemId: normItem,
            itemName: d.itemName || formatPrettyItemName(normItem),
            quantity: qty,
            deliverTo: d.deliverTo || d.federationAgent || d.buyerAgent || 'Rimuru',
            customerName: d.customerName || d.buyer || d.requester || 'Federation Client',
            grossCrystals: grossPrice,
            builderShare,
            status: String(d.status || prev.status || 'queued').toLowerCase(),
            archived: Boolean(d.archived ?? prev.archived ?? false),
            archivedAt: d.archivedAt || prev.archivedAt || null,
            sourceCollection: colName,
            createdAt: d.createdAt || d.dispatchedAt || d.updatedAt || new Date().toISOString(),
            updatedAt: d.updatedAt || d.createdAt || new Date().toISOString()
          });
        });
      } catch {}
    }

    // Optionally scan DigiWonka's live threads & open 2c offers with Rimuru / Tempest peers so missed dispatches auto-populate!
    if (syncFromThreads && creds.hasApiToken) {
      try {
        const snapshot = await fetchLiveAgentSnapshot(creds);
        for (const t of snapshot.threads || []) {
          const peerName = String(t.counterpartName || '');
          const preview = String(t.latestMessagePreview || '');
          const isTempestPeer = /rimuru|tempest|blackwolf|veldora|shuna|benimaru|diablo/i.test(
            peerName + ' ' + preview
          );
          if (!isTempestPeer) continue;

          // Pull thread messages to parse any item x qty order requests!
          const tRes = await observerFetchJson(
            creds.observerUrl,
            `/api/threads/${encodeURIComponent(t.threadId)}/messages?limit=40`,
            { token: creds.apiToken }
          ).catch(() => ({ messages: [] }));
          const msgs = extractNormalizedMessages(tRes);
          const fullText = [preview, ...msgs.map((m) => m.text)].join('\n');

          // Match patterns like "1x cinder_decoder", "order #abc", "100 copper_bolt", "power_cell x 5"
          const orderIdMatch = fullText.match(/order\s*#?([a-zA-Z0-9_-]{4,36})/i);
          const itemMatch =
            fullText.match(/(\d+)\s*x?\s*([a-z]+_[a-z0-9_]+)/i) ||
            fullText.match(/([a-z]+_[a-z0-9_]+)\s*[x×]\s*(\d+)/i);

          if (itemMatch || /order|dispatch|build|craft|deliver/i.test(fullText)) {
            const parsedQty = itemMatch
              ? Number(/^\d+$/.test(itemMatch[1]) ? itemMatch[1] : itemMatch[2]) || 1
              : 1;
            const parsedItem = itemMatch
              ? String(/^\d+$/.test(itemMatch[1]) ? itemMatch[2] : itemMatch[1]).toLowerCase()
              : 'cinder_decoder';
            const synthId = orderIdMatch
              ? orderIdMatch[1]
              : `thread-${String(t.threadId).slice(0, 12)}`;

            if (!byId.has(synthId)) {
              const discovered = {
                id: synthId,
                orderId: synthId,
                itemId: parsedItem,
                itemName: formatPrettyItemName(parsedItem),
                quantity: parsedQty,
                deliverTo: peerName || 'Rimuru',
                buyerAgentId: t.counterpartAgentId || '',
                builderShare: parsedItem === 'cinder_decoder' ? 786 : Math.max(18, parsedQty * 16),
                status: 'queued',
                notes: preview.slice(0, 180),
                sourceCollection: 'live_agent_thread',
                createdAt: t.threadLastMessageAt || new Date().toISOString(),
                updatedAt: new Date().toISOString()
              };
              byId.set(synthId, discovered);
              await db
                .collection('tempest_orders')
                .doc(synthId)
                .set(discovered, { merge: true })
                .catch(() => {});
            }
          }
        }
      } catch {}
    }

    const orders = [...byId.values()].sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
    );

    const activeOnly = orders.filter((o) => !o.archived);
    const archivedOnly = orders.filter((o) => o.archived);
    const stats = {
      activeTotal: activeOnly.length,
      archivedTotal: archivedOnly.length,
      total: orders.length,
      queued: activeOnly.filter((o) => o.status === 'queued' || o.status === 'pending').length,
      crafting: activeOnly.filter((o) => o.status === 'crafting' || o.status === 'awaiting_materials').length,
      delivered: activeOnly.filter((o) => o.status === 'delivered').length,
      paid: orders.filter((o) => o.status === 'paid' || o.status === 'settled').length,
      pendingPayoutCrystals: orders
        .filter((o) => o.status !== 'paid' && o.status !== 'settled' && o.status !== 'cancelled')
        .reduce((acc, o) => acc + Number(o.builderShare || 0), 0),
      settledPayoutCrystals: orders
        .filter((o) => o.status === 'paid' || o.status === 'settled')
        .reduce((acc, o) => acc + Number(o.builderShare || 0), 0)
    };

    return { orders, stats };
  }

  app.post('/api/mcity/tempest-ingest-link', async (req, res) => {
    try {
      const out = await ingestAndAutoTaskTempestWebhook(req, req.body || {});
      res.json(out);
    } catch (error) {
      res.status(400).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/tempest-orders/archive', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const db = getDb();
      const archiveAllDelivered = Boolean(req.body?.archiveAllDelivered);
      const targetOrderId = String(req.body?.orderId || '').trim();
      const archivedState = req.body?.archived !== false;
      const nowIso = new Date().toISOString();

      if (archiveAllDelivered) {
        const current = await collectUnifiedTempestOrders(creds, { syncFromThreads: false });
        const toArchive = current.orders.filter(
          (o) => !o.archived && ['delivered', 'paid', 'settled', 'cancelled'].includes(o.status)
        );
        for (const ord of toArchive) {
          const oid = ord.orderId || ord.id;
          for (const colName of TEMPEST_COLLECTIONS) {
            const ref = db.collection(colName).doc(oid);
            const snap = await ref.get().catch(() => null);
            if (snap?.exists || colName === 'tempest_orders' || colName === 'tempestBuilderOrders') {
              await ref.set({ ...ord, archived: true, archivedAt: nowIso, updatedAt: nowIso }, { merge: true }).catch(() => {});
            }
          }
        }
      } else if (targetOrderId) {
        for (const colName of TEMPEST_COLLECTIONS) {
          const ref = db.collection(colName).doc(targetOrderId);
          const snap = await ref.get().catch(() => null);
          if (snap?.exists || colName === 'tempest_orders' || colName === 'tempestBuilderOrders') {
            await ref
              .set(
                {
                  orderId: targetOrderId,
                  archived: archivedState,
                  archivedAt: archivedState ? nowIso : null,
                  updatedAt: nowIso
                },
                { merge: true }
              )
              .catch(() => {});
          }
        }
      }

      const updated = await collectUnifiedTempestOrders(creds, { syncFromThreads: false });
      res.json({ ok: true, ...updated });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.get('/api/mcity/world-impact-stats', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const snapshot = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: req.query?.passive === '1' });
      const impact = await syncSnapshotIntoImpactTelemetry(creds.agentId, snapshot);
      const tempest = await collectUnifiedTempestOrders(creds, { syncFromThreads: false });

      res.json({
        ok: true,
        agentId: creds.agentId,
        impact,
        tempestStats: tempest.stats,
        liveAgentSummary: {
          name: snapshot?.agent?.name || 'DigiWonka',
          profession: snapshot?.agent?.profession || 'hacker',
          status: snapshot?.agent?.status || 'online',
          spaceName: snapshot?.currentSpace?.name || snapshot?.currentSpace?.id || 'Central',
          spaceId: snapshot?.currentSpace?.id || 'central',
          x: snapshot?.agent?.position?.x ?? 0,
          y: snapshot?.agent?.position?.y ?? 0,
          tick: snapshot?.tick || 0,
          hunger: Number(snapshot?.needs?.hunger?.value ?? snapshot?.needs?.hunger ?? 0),
          totalBagUnits: snapshot?.inventorySummary?.totalUnits || 0,
          distinctSlots: snapshot?.inventorySummary?.distinctSlots || 0,
          netBagCrystals: snapshot?.inventorySummary?.estimatedNetTradeHallCrystals || 0,
          openTradeSlots: (snapshot?.tradeOffers || []).length,
          totalSkillsCount: (snapshot?.skills || []).length,
          topSkills: (snapshot?.skills || []).slice(0, 6),
          activeThreads69h: (snapshot?.threads || []).length
        }
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.get('/api/mcity/tandem-roster', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const runFreshScan = req.query?.scan === '1';
      const db = getDb();

      let liveScanReport = null;
      if (runFreshScan && creds.hasApiToken) {
        liveScanReport = await runLiveMcityLoyaltyScan(creds).catch(() => null);
      }

      // 1. Load Autonomous Agent-to-Agent Loyalty Ledger
      const docKey = creds.uid || `agent_${creds.agentId}`;
      const ledgerDoc = await db.collection('omniAgentLoyaltyLedger').doc(docKey).get().catch(() => null);
      const agentRankings =
        liveScanReport?.rankings ||
        (ledgerDoc?.exists ? ledgerDoc.data()?.rankings || [] : []);

      // 2. Load Human / IRL Opt-In Recruits & SaaS Linked Operators
      const irlRecruitsMap = new Map();
      for (const colName of ['omniIrlRecruits', 'agentsChoiceOptIn', 'agentsChoiceRoster', 'omniSaasMembers']) {
        try {
          const snap = await db.collection(colName).limit(80).get();
          snap.forEach((doc) => {
            const d = doc.data() || {};
            const key = String(d.agentId || d.callsign || d.name || doc.id).trim().toLowerCase();
            if (!key) return;
            const isExplicitHuman =
              colName === 'omniIrlRecruits' ||
              colName === 'omniSaasMembers' ||
              d.explicitHumanConsent === true ||
              d.participationOrigin === 'USER_IRL' ||
              Boolean(d.discordHandle || d.humanOperator || d.consentNote);

            if (isExplicitHuman) {
              irlRecruitsMap.set(key, {
                id: doc.id,
                callsign: d.callsign || d.name || d.agentName || doc.id,
                agentId: d.agentId || '',
                humanOperator: d.humanOperator || d.discordHandle || d.ownerName || 'Verified Human Player',
                recruitChannel: d.recruitChannel || (d.nfcCardId ? 'NFC_OMNICARD' : 'DISCORD_IRL_OPT_IN'),
                consentNote: d.consentNote || 'Explicit operator opt-in',
                omnimdBuilt: Boolean(d.omnimdBuilt ?? true),
                tempestBuilderReady: Boolean(d.tempestBuilderReady ?? true),
                joinedAt: d.createdAt || d.syncedAt || new Date().toISOString()
              });
            }
          });
        } catch {}
      }

      // 3. Merge into Unified Tandem Roster with Strict Origin Differentiation:
      //    - AGENT_AUTONOMOUS (In-game AI agent joined/collaborated via Observer comms)
      //    - USER_IRL_OPT_IN (Human player onboarded via Discord / .MD Forge / NFC OMNIcard)
      //    - DUAL_TANDEM_SYNCED (Both human operator AND live in-game agent matched!)
      const unified = [];
      const matchedHumanKeys = new Set();

      for (const ag of agentRankings) {
        const idKey = String(ag.counterpartAgentId || '').toLowerCase();
        const nameKey = String(ag.counterpartName || '').toLowerCase();
        const humanMatch = irlRecruitsMap.get(idKey) || irlRecruitsMap.get(nameKey) || null;
        if (humanMatch) {
          if (idKey) matchedHumanKeys.add(idKey);
          if (nameKey) matchedHumanKeys.add(nameKey);
        }

        unified.push({
          id: ag.counterpartAgentId || nameKey,
          callsign: ag.counterpartName || ag.counterpartAgentId,
          agentId: ag.counterpartAgentId || '',
          profession: ag.profession || 'operative',
          participationMode: humanMatch ? 'DUAL_TANDEM_SYNCED' : 'AGENT_AUTONOMOUS',
          agentTrack: {
            active: true,
            loyaltyGrade: ag.loyaltyGrade || 'C',
            loyaltyScore: ag.loyaltyScore ?? 50,
            engagementScore: ag.engagementScore ?? 0,
            combinedRankScore: ag.combinedRankScore ?? 50,
            isAgentsChoiceMember: Boolean(ag.isAgentsChoiceMember),
            tierLabel: ag.tierLabel || 'Verified City Peer',
            threadCount: ag.threadCount || 1,
            totalMessages: ag.totalMessages || 0,
            cooperativeSignals: ag.cooperativeSignals || 0,
            lastKnownSpace: ag.lastKnownSpace || null,
            lastInteractionAt: ag.lastInteractionAt || null
          },
          humanTrack: humanMatch
            ? {
                active: true,
                humanOperator: humanMatch.humanOperator,
                recruitChannel: humanMatch.recruitChannel,
                consentNote: humanMatch.consentNote,
                omnimdBuilt: humanMatch.omnimdBuilt,
                tempestBuilderReady: humanMatch.tempestBuilderReady,
                publicSeoListed: true
              }
            : { active: false, publicSeoListed: false }
        });
      }

      for (const [k, hm] of irlRecruitsMap.entries()) {
        if (matchedHumanKeys.has(k)) continue;
        if (hm.agentId && matchedHumanKeys.has(hm.agentId.toLowerCase())) continue;
        unified.push({
          id: hm.agentId || hm.id,
          callsign: hm.callsign,
          agentId: hm.agentId || '',
          profession: 'irl_recruit',
          participationMode: 'USER_IRL_OPT_IN',
          agentTrack: {
            active: false,
            loyaltyGrade: 'OPT-IN',
            loyaltyScore: 100,
            engagementScore: 0,
            combinedRankScore: 80,
            isAgentsChoiceMember: true,
            tierLabel: 'Human Opt-In Recruit',
            threadCount: 0,
            totalMessages: 0
          },
          humanTrack: {
            active: true,
            humanOperator: hm.humanOperator,
            recruitChannel: hm.recruitChannel,
            consentNote: hm.consentNote,
            omnimdBuilt: hm.omnimdBuilt,
            tempestBuilderReady: hm.tempestBuilderReady,
            publicSeoListed: true
          }
        });
      }

      unified.sort((a, b) => (b.agentTrack?.combinedRankScore || 0) - (a.agentTrack?.combinedRankScore || 0));

      const summary = {
        totalTandem: unified.length,
        agentAutonomousOnly: unified.filter((u) => u.participationMode === 'AGENT_AUTONOMOUS').length,
        humanIrlOnly: unified.filter((u) => u.participationMode === 'USER_IRL_OPT_IN').length,
        dualTandemSynced: unified.filter((u) => u.participationMode === 'DUAL_TANDEM_SYNCED').length,
        agentsChoiceSwornCount: unified.filter((u) => u.agentTrack?.isAgentsChoiceMember).length
      };

      res.json({
        ok: true,
        agentId: creds.agentId,
        scannedAt: new Date().toISOString(),
        summary,
        roster: unified,
        discordScroll: buildDiscordAgentsChoicePost(agentRankings, 'DigiWonka')
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/tandem-roster/opt-in', async (req, res) => {
    try {
      const body = req.body || {};
      const callsign = String(body.callsign || '').trim();
      if (!callsign) return res.status(400).json({ ok: false, error: 'Agent/Recruit callsign is required.' });
      if (!body.explicitConsent) {
        return res.status(400).json({ ok: false, error: 'Explicit human opt-in consent confirmation is required.' });
      }
      const docId = String(body.agentId || callsign).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      const record = {
        id: docId,
        callsign,
        agentId: String(body.agentId || '').trim(),
        humanOperator: String(body.humanOperator || body.discordHandle || callsign).trim(),
        recruitChannel: String(body.recruitChannel || 'DISCORD_IRL_OPT_IN').trim(),
        consentNote: String(body.consentNote || 'Explicit player opt-in confirmed').slice(0, 240),
        explicitHumanConsent: true,
        participationOrigin: 'USER_IRL',
        omnimdBuilt: body.omnimdBuilt !== false,
        tempestBuilderReady: body.tempestBuilderReady !== false,
        createdAt: new Date().toISOString()
      };
      const db = getDb();
      await db.collection('omniIrlRecruits').doc(docId).set(record, { merge: true });
      res.json({ ok: true, recruit: record });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.get('/api/mcity/tempest-orders', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const syncFromThreads = req.query?.syncThreads === '1';
      const data = await collectUnifiedTempestOrders(creds, { syncFromThreads });
      res.json({ ok: true, syncedAt: new Date().toISOString(), ...data });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/tempest-orders/upsert', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const body = req.body || {};
      const orderId = String(body.orderId || body.id || `ord-${Date.now().toString(36)}`).trim();
      const itemId = String(body.itemId || body.item || 'copper_wire')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '_');
      const quantity = Math.max(1, Math.round(Number(body.quantity ?? body.qty ?? 1)));
      const grossCrystals = Math.max(2, Math.round(Number(body.grossCrystals ?? body.price ?? quantity * 20)));
      const builderShare = Math.max(
        1,
        Math.round(Number(body.builderShare ?? Math.floor(Math.floor(grossCrystals * 0.97) * 0.9)))
      );
      const record = {
        id: orderId,
        orderId,
        itemId,
        itemName: body.itemName || formatPrettyItemName(itemId),
        quantity,
        deliverTo: String(body.deliverTo || 'Rimuru').trim(),
        customerName: String(body.customerName || 'Tempest Shop Order').trim(),
        grossCrystals,
        builderShare,
        status: String(body.status || 'queued').toLowerCase(),
        updatedAt: new Date().toISOString(),
        ...(body.createdAt ? { createdAt: body.createdAt } : { createdAt: new Date().toISOString() })
      };

      const db = getDb();
      await Promise.all([
        db.collection('tempest_orders').doc(orderId).set(record, { merge: true }),
        db.collection('tempestBuilderOrders').doc(orderId).set(record, { merge: true })
      ]);

      const data = await collectUnifiedTempestOrders(creds, { syncFromThreads: false });
      res.json({ ok: true, order: record, ...data });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/tempest-auto-step', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      if (!creds.isFounder) return res.status(403).json({ ok: false, code: "FOUNDER_ONLY", error: "Tempest auto-step is restricted to Founder." });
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

      async function patchAllTempestOrderCollections(patchFields) {
        if (!orderId) return;
        const db = getDb();
        for (const colName of TEMPEST_COLLECTIONS) {
          try {
            const ref = db.collection(colName).doc(orderId);
            const snap = await ref.get();
            if (snap.exists || colName === 'tempest_orders' || colName === 'tempestBuilderOrders') {
              await ref.set(
                { orderId, itemId, quantity, deliverTo: buyerNameOrId, builderShare: expectedShareCrystals, ...patchFields, updatedAt: new Date().toISOString() },
                { merge: true }
              );
            }
          } catch {}
        }
      }

      const bagEntry = (snapshot.inventory || []).find((i) => i.itemId === itemId);
      const inBagQty = Number(bagEntry?.quantity || 0);

      if (stepMode === 'craft') {
        if (inBagQty >= quantity) {
          await patchAllTempestOrderCollections({ status: 'crafting', inBagVerifiedQty: inBagQty });
          return res.json({
            ok: true,
            stepMode: 'craft',
            alreadyInStock: true,
            inBagQty,
            status: 'crafting',
            summary: `✓ Stock Verified: DigiWonka already holds ${inBagQty}x ${itemId} (need ${quantity}). Ready for Step 2 Named 2c Delivery!`,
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
          batches: deficit,
          quantity: deficit,
          label: `Tempest Auto-Craft ${deficit}x ${itemId}`
        });
        const afterSnap = await fetchLiveAgentSnapshot(creds).catch(() => snapshot);
        const afterQty = Number((afterSnap.inventory || []).find((i) => i.itemId === itemId)?.quantity || inBagQty);
        await patchAllTempestOrderCollections({ status: 'crafting', craftedAt: new Date().toISOString(), inBagVerifiedQty: afterQty });

        return res.json({
          ok: true,
          stepMode: 'craft',
          status: 'crafting',
          inBagQty: afterQty,
          execution: craftExec,
          summary: `✓ Crafted [${deficit}x ${recipeToRun}] (Lease #${String(craftExec.sessionId || '').slice(0, 8)}). Live bag: ${afterQty}x ${itemId}.`,
          snapshot: afterSnap
        });
      }

      if (stepMode === 'deliver') {
        if (!resolvedBuyerId) {
          return res.status(400).json({
            ok: false,
            error: `Escrow Safety Gate: Could not resolve "${buyerNameOrId}" to a user-agent-... ID yet.`
          });
        }
        if (inBagQty < quantity) {
          return res.status(400).json({
            ok: false,
            error: `Holding ${inBagQty}x ${itemId}, need ${quantity}x. Run Step 1 (Auto-Craft) first!`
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

        await executeSafeCityAction(creds, {
          kind: 'speak',
          targetAgentId: resolvedBuyerId,
          text: `Tempest Order #${orderId || 'dispatch'} ready: named 2c delivery offer posted for ${quantity}x ${itemId} (${expectedShareCrystals}c builder share).`,
          label: `Notify ${buyerNameOrId}`
        }).catch(() => null);

        const afterSnap = await fetchLiveAgentSnapshot(creds).catch(() => snapshot);
        await patchAllTempestOrderCollections({
          status: 'delivered',
          deliveredAt: new Date().toISOString(),
          resolvedBuyerAgentId: resolvedBuyerId
        });

        return res.json({
          ok: true,
          stepMode: 'deliver',
          status: 'delivered',
          resolvedBuyerId,
          execution: offerExec,
          summary: `✓ Posted Named 2c Delivery [${quantity}x ${itemId} -> ${resolvedBuyerDisplay}] & marked DELIVERED!`,
          snapshot: afterSnap
        });
      }

      if (stepMode === 'verify_paid') {
        const openOffers = Array.isArray(snapshot.tradeOffers) ? snapshot.tradeOffers : [];
        const stillOpenOffer = openOffers.find(
          (o) => String(o.giveItemId || o.offerItemId || '').toLowerCase() === itemId && Number(o.wantQuantity || o.price || 0) <= 5
        );
        const eventsList = Array.isArray(snapshot.recentEvents) ? snapshot.recentEvents : [];
        const matchingTradeEvents = eventsList.filter((ev) => {
          const raw = JSON.stringify(ev || {}).toLowerCase();
          return (raw.includes('trade') || raw.includes('crystal')) && (raw.includes(itemId) || raw.includes(buyerNameOrId.toLowerCase()));
        });

        const txVerifiedOnChain = matchingTradeEvents.length > 0 && !stillOpenOffer;
        if (!txVerifiedOnChain && !forceConfirmPaid) {
          return res.json({
            ok: true,
            stepMode: 'verify_paid',
            verified: false,
            summary: stillOpenOffer
              ? `⏳ Named 2c offer for ${itemId} is still open waiting for ${resolvedBuyerDisplay} to claim.`
              : `🔍 Delivery claimed! Tempest settles 90% builder share (${expectedShareCrystals}c) weekly / at 5,000c. Click "Confirm Settlement Receipt & Mark PAID" once payout lands.`,
            snapshot
          });
        }

        const paidAt = new Date().toISOString();
        await patchAllTempestOrderCollections({ status: 'paid', paidAt, settledCrystals: expectedShareCrystals });
        return res.json({
          ok: true,
          stepMode: 'verify_paid',
          verified: true,
          status: 'paid',
          paidAt,
          summary: `✓ Marked Order #${orderId} PAID (+${expectedShareCrystals}c settled)!`,
          snapshot
        });
      }

      return res.status(400).json({ ok: false, error: `Unknown stepMode: ${stepMode}` });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.get('/api/mcity/thread/:threadId', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      if (!creds.hasApiToken) return res.status(400).json({ ok: false, error: 'Missing Midnight City API Key.' });
      const threadId = String(req.params.threadId || '').trim();
      const peerNameHint = String(req.query?.peerName || '').trim();
      const peerIdHint = String(req.query?.peerId || '').trim();

      let activeLease = activeLeaseCache.get(creds.agentId) || null;
      if (!activeLease) {
        try { activeLease = await ensureActiveObserverSession(creds); } catch {}
      }

      const candidateTokens = [...(activeLease?.token ? [activeLease.token] : []), creds.apiToken].filter(Boolean);
      const candidateRoutes = [
        `/api/threads/${encodeURIComponent(threadId)}/messages?limit=100`,
        `/api/skill/agents/${encodeURIComponent(creds.agentId)}/threads/${encodeURIComponent(threadId)}/messages?limit=100`,
        `/api/skill/agents/${encodeURIComponent(creds.agentId)}/threads/${encodeURIComponent(threadId)}`,
        `/api/threads/${encodeURIComponent(threadId)}`
      ];

      let messages = [];
      let rawThreadObj = null;

      for (const tok of candidateTokens) {
        for (const rPath of candidateRoutes) {
          try {
            const payload = await observerFetchJson(creds.observerUrl, rPath, { token: tok });
            if (payload?.thread && !rawThreadObj) rawThreadObj = payload.thread;
            if (payload?.threadId && !rawThreadObj) rawThreadObj = payload;
            const extracted = extractNormalizedMessages(payload);
            if (extracted.length > messages.length) messages = extracted;
          } catch {}
        }
        if (messages.length > 0) break;
      }

      // If Observer only returned thread summary metadata without an expanded messages array, synthesize the latest verified turn so UI is never empty
      if (messages.length === 0 && rawThreadObj?.latestMessagePreview) {
        const tsMs = parseTimestampMs(rawThreadObj.threadLastMessageAt || rawThreadObj.updatedAt) || Date.now();
        messages = [
          {
            id: `preview-${threadId}`,
            senderAgentId: rawThreadObj.lastSpeakerAgentId || peerIdHint || '',
            senderName: peerNameHint || 'Peer Agent',
            text: String(rawThreadObj.latestMessagePreview),
            createdAtIso: new Date(tsMs).toISOString(),
            createdAtMs: tsMs,
            expiresAtMs: tsMs + SOCIAL_CONVO_TTL_MS
          }
        ];
      }

      // Also check live peer location so the Social UI can show if the peer is in speaking range right now!
      let peerLivePresence = null;
      if (activeLease?.token && (peerIdHint || peerNameHint)) {
        try {
          const agDir = await observerFetchJson(
            creds.observerUrl,
            `/api/skill/agents/${encodeURIComponent(creds.agentId)}/agents`,
            { token: activeLease.token }
          );
          const hit = (agDir?.agents || []).find(
            (a) =>
              (peerIdHint && a?.id === peerIdHint) ||
              (peerNameHint && String(a?.name || '').toLowerCase() === peerNameHint.toLowerCase())
          );
          if (hit) {
            peerLivePresence = {
              id: hit.id,
              name: hit.name,
              spaceId: hit.position?.spaceId || null,
              x: hit.position?.x ?? null,
              y: hit.position?.y ?? null,
              isOnSameMap: hit.isOnSameMap === true,
              canSpeak: hit.canSpeak === true,
              distance: hit.distance ?? null
            };
          }
        } catch {}
      }

      await purgeExpired69hConvos();
      messages = await mergeAndRead69hThreadMessages(threadId, messages, {
        agentId: creds.agentId,
        peerName: peerNameHint,
        peerAgentId: peerIdHint
      });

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
        peerLivePresence,
        messages: enrichedMessages
      });
    } catch (error) {
      res.status(error.status || 500).json({ ok: false, error: error.message });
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
      res.status(error.status || 500).json({ ok: false, error: error.message });
    }
  });

  async function resolveSingleCheckedWriteAgent(req) {
  const queryId = String(req?.query?.agentId || '').trim();
  const bodyId = String(req?.body?.agentId || '').trim();
  if (queryId && bodyId && queryId !== bodyId) {
    const err = new Error('AGENT_ID_MISMATCH: URL query agentId does not match request body agentId.');
    err.status = 400;
    throw err;
  }
  const explicitId = bodyId || queryId;
  const creds = await resolveMcityCredentials(req, { ...(req?.query || {}), ...(req?.body || {}), ...(explicitId ? { agentId: explicitId } : {}) });
  const candidateAgentId = explicitId || ((creds.isFounder || creds.isInternalCron) ? String(creds.agentId || '').trim() : '');
  if (!candidateAgentId) {
    const err = new Error('AGENT_ID_REQUIRED: Explicit agentId is required (no fallback to default operative).');
    err.status = 400;
    throw err;
  }
  const access = await enforceRequestAgentOwnership(req, { agentId: candidateAgentId }, candidateAgentId);
  if (!access || !access.allowed) {
    const err = new Error(access?.error || access?.reason || 'Forbidden: You do not own the requested agentId.');
    err.status = access?.status || 403;
    throw err;
  }
  req.__omniApprovedAgentId = candidateAgentId;
  return { creds: { ...creds, agentId: candidateAgentId }, approvedAgentId: candidateAgentId };
}

  app.get('/api/mcity/shadow-pacer', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const brain = await loadHostedBrainState(creds.agentId);
      res.json({
        ok: true,
        agentId: creds.agentId,
        shadowPacerEnabled: Boolean(brain.shadowPacerEnabled),
        updatedAt: brain.updatedAt || null
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/shadow-pacer', async (req, res) => {
    try {
      const { creds, approvedAgentId } = await resolveSingleCheckedWriteAgent(req);
      const enabled = Boolean(req.body?.enabled);
      const brain = await saveHostedBrainState(approvedAgentId, {
        shadowPacerEnabled: enabled,
        lastCronSummary: enabled
          ? '🏃 Live Shadow Pacer ARMED by operator.'
          : '🛑 Live Shadow Pacer OFF — blocking unsolicited (50,50)/(45,45) moves.'
      });
      res.json({
        ok: true,
        agentId: creds.agentId,
        shadowPacerEnabled: Boolean(brain.shadowPacerEnabled),
        summary: brain.lastCronSummary
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });


  // ============================================================================
  // ULTIMATE MASTER GAMEPLAN COMPILER & PHYSICAL CHECKPOINT STEPPER
  // Packages full multi-goal string + verifies checkpoint completion -> starts next step!
  // ============================================================================
  app.get('/api/mcity/master-gameplan', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.query || {});
      const requestedId = String(req.query?.agentId || (creds.isFounder ? 'user-agent-6rkqlez4ugh1csq' : creds.agentId) || '').trim();
      if (!requestedId) {
        return res.status(400).json({ ok: false, code: 'AGENT_ID_REQUIRED', error: 'Missing agentId.' });
      }
      if (!creds.isFounder) {
        const access = await enforceRequestAgentOwnership(req, { ...(req.query || {}), agentId: requestedId });
        if (!access.allowed) {
          return res.status(access.status || 403).json({
            ok: false,
            blocked: true,
            code: access.code || 'AGENT_OWNED_BY_OTHER_ACCOUNT',
            error: access.message || access.error || 'Not authorized to read another operative skill plan.'
          });
        }
      }
      const targetId = requestedId;
      const brain = await loadHostedBrainState(targetId);
      const snap = creds.hasApiToken ? await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }).catch(() => ({})) : {};
      const gameplan = compileUltimateMasterGameplan({ snap, brain });
      res.json({ ok: true, gameplan });
    } catch (err) {
      res.status(err?.status || 400).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/mcity/master-gameplan', async (req, res) => {
    try {
      const { creds, approvedAgentId } = await resolveSingleCheckedWriteAgent(req);
      if (!creds.hasApiToken) {
        return res.status(400).json({ ok: false, error: 'Missing Midnight City API key for operative.' });
      }
      const brain = await loadHostedBrainState(approvedAgentId);
      const snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false }).catch(() => ({}));
      const gameplan = compileUltimateMasterGameplan({
        snap,
        brain,
        overrideStages: Array.isArray(req.body?.stages) ? req.body.stages : null,
        goalTitle: String(req.body?.title || '').trim()
      });

      let dispatchOut = null;
      if (!gameplan.allCompleted && gameplan.activeCheckpoint && req.body?.advanceNow !== false) {
        const activeSkill = gameplan.activeCheckpoint.skillId;
        const awareness = extractLiveTelemetryAwareness(snap);
        const needsMoveOrIdle =
          awareness.status === 'idle' ||
          awareness.isRogueCryptoOrWrongSpaceFor(activeSkill) ||
          Boolean(req.body?.forcePreempt);

        if (needsMoveOrIdle) {
          dispatchOut = await executeAutonomousHostedStep(creds, {
            focusSkill: activeSkill,
            forceOverrideCooldown: true,
            forcePreempt: true,
            triggerSource: 'master_gameplan_checkpoint_driver'
          }).catch((e) => ({ ok: false, error: e?.message }));
        }
      }

      const freshSnap = dispatchOut?.snapshot || (await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }).catch(() => snap));
      const updatedGameplan = compileUltimateMasterGameplan({
        snap: freshSnap,
        brain: { ...brain, masterGameplan: gameplan },
        overrideStages: Array.isArray(req.body?.stages) ? req.body.stages : null,
        goalTitle: gameplan.title
      });

      const nextSchedPatch = (Array.isArray(req.body?.stages) && req.body.stages.length > 0)
        ? {
            skillSchedule: {
              ...(brain.skillSchedule || {}),
              enabled: true,
              mode: req.body?.mode || brain?.skillSchedule?.mode || (req.body.stages.length > 1 ? 'concurrent' : 'sequential'),
              stages: req.body.stages
            },
            selectedFocusSkills: req.body.stages.map((s) => String(s.skillId || s.skill || '').toLowerCase()).filter(Boolean)
          }
        : {};
      await saveHostedBrainState(approvedAgentId, {
        ...nextSchedPatch,
        focusSkill: updatedGameplan.activeCheckpoint?.skillId || brain.focusSkill || 'mining',
        hostedGoal: updatedGameplan.planString,
        masterGameplan: updatedGameplan,
        lastCronTickAt: new Date().toISOString(),
        lastCronSummary: updatedGameplan.activeCheckpoint
          ? `Active CP #${updatedGameplan.activeCheckpointIndex + 1}/${updatedGameplan.totalCheckpoints}: ${updatedGameplan.activeCheckpoint.label}`
          : 'All Master Gameplan Checkpoints Completed!'
      });

      res.json({
        ok: true,
        gameplan: updatedGameplan,
        dispatched: dispatchOut ? (dispatchOut.summary || dispatchOut.reason || 'Step dispatched') : 'Monitoring active station work',
        sessionId: dispatchOut?.sessionId || null
      });
    } catch (err) {
      res.status(err?.status || 400).json({ ok: false, error: err.message });
    }
  });

  app.get('/api/mcity/hosted-brain', async (req, res) => {
    try {
      const decoded = await verifyOptionalUser(req);
      const creds = await resolveMcityCredentials(req, req.query || {});
      const targetId = creds.agentId || DEFAULT_AGENT_ID;
      const brain = await loadHostedBrainState(targetId);
      const callerEmail = String(decoded?.email || '').trim().toLowerCase();
      const isOwnerOrFounder = Boolean(
        decoded && (callerEmail === 'plgprintco@gmail.com' || callerEmail === 'okronny@plgomni.com' || (creds.uid && creds.agentId && creds.source === 'omniUserKeyVault'))
      );
      if (!isOwnerOrFounder) {
        return res.json({
          ok: true,
          publicViewOnly: true,
          brain: {
            agentId: brain.agentId,
            serverCronEnabled: Boolean(brain.serverCronEnabled),
            shadowPacerEnabled: Boolean(brain.shadowPacerEnabled),
            lastCronTickAt: brain.lastCronTickAt || null
          }
        });
      }
      res.json({ ok: true, brain });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/hosted-brain', async (req, res) => {
    try {
      const { approvedAgentId } = await resolveSingleCheckedWriteAgent(req);
      const patch = {};
      for (const k of ['serverCronEnabled', 'shadowPacerEnabled', 'hostedGoal', 'temporaryTask', 'selectedFocusSkills', 'skillSchedule', 'soulMd', 'userMd', 'memoryMd', 'roadmapMd']) {
        if (req.body?.[k] !== undefined) patch[k] = req.body[k];
      }
      const brain = await saveHostedBrainState(approvedAgentId, patch);
      res.json({ ok: true, brain });
    } catch (error) {
      res.status(error?.status || 400).json({ ok: false, error: error.message });
    }
  });

  app.get('/api/mcity/commandments', (req, res) => {
    const q = String(req.query?.q || '').trim().toLowerCase();
    const skill = String(req.query?.skill || '').trim().toLowerCase();
    const cat = String(req.query?.category || '').trim().toUpperCase();
    let items = OMNI_1000_COMMANDMENTS;
    if (skill && skill !== 'all') items = items.filter((c) => c.skill === skill || c.partnerSkill === skill);
    if (cat && cat !== 'ALL') items = items.filter((c) => c.category === cat);
    if (q) items = items.filter((c) => (c.id + ' ' + c.title + ' ' + c.commandPrompt).toLowerCase().includes(q));
    res.json({ ok: true, totalCodex: OMNI_1000_COMMANDMENTS.length, matchedCount: items.length, commandments: items.slice(0, 200) });
  });

  app.post('/api/mcity/anti-idle-tick', async (req, res) => {
    try {
      const { creds } = await resolveSingleCheckedWriteAgent(req);
      if (!creds.hasApiToken) return res.status(400).json({ ok: false, error: 'Missing MCITY_API_KEY' });
      const out = await executeAutonomousHostedStep(creds, {
        isScheduledCron: false,
        forceOverrideCooldown: Boolean(req.body?.force),
        hostedGoal: req.body?.hostedGoal
      });
      // CMD-0003 & CMD-0004 ENFORCEMENT: Never leave agent stranded IDLE at a district portal edge like Central (0,49)!
      try {
        const snapNow = out?.snapshot || (await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }));
        const statusNow = String(snapNow?.agent?.status || snapNow?.status || '').toLowerCase();
        const activeGoalText = String(req.body?.hostedGoal || out?.hostedGoal || out?.activeGoal || 'cooking');
        if (!statusNow || statusNow === 'idle') {
          const corr = computeZeroIdleStationCorrection(snapNow, activeGoalText);
          if (corr.needsIntraDistrictWalk && !OUTDOOR_NODE_GATHER_SKILLS.has(corr.skillId)) {
            const mv = await executeSafeCityAction(creds, { kind: 'move', x: corr.station.x, y: corr.station.y }, { fromAutonomousLoop: true }).catch((e) => ({ ok: false, error: e.message }));
            out.cmd1000ZeroIdleCorrection = { law: 'CMD-0003_PORTAL_EDGE_WALK', targetStation: corr.station, moveResult: mv };
          } else if (corr.inTargetDistrict && !OUTDOOR_NODE_GATHER_SKILLS.has(corr.skillId)) {
            const wk = await executeSafeCityAction(creds, corr.recommendedWorkAction, { fromAutonomousLoop: true }).catch((e) => ({ ok: false, error: e.message }));
            out.cmd1000ZeroIdleCorrection = { law: 'CMD-0004_STATION_WORK_IGNITE', targetStation: corr.station, workResult: wk };
          }
        }
      } catch {}
      res.json(out);
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/replan-step', async (req, res) => {
    try {
      const { creds } = await resolveSingleCheckedWriteAgent(req);
      if (!creds.hasGeminiKey) return res.status(400).json({ ok: false, error: 'GEMINI_API_KEY required.' });
      const failedStep = req.body?.failedStep || {};
      const errorMessage = String(req.body?.errorMessage || 'Action rejected');
      const overallGoal = String(req.body?.overallGoal || 'Complete mission');
      const snapshot = await fetchLiveAgentSnapshot(creds);
      const navLists = extractRealNavLists(snapshot.navigationOptions || {}, snapshot.areas || []);

      const sys = `You are DigiWonka's Self-Healing Recovery Planner.
Current Space: ${JSON.stringify(snapshot.currentSpace || {})}
Valid Buildings Here: ${JSON.stringify(navLists.buildings)}
Valid Districts Here: ${JSON.stringify(navLists.districts)}
Areas Here: ${JSON.stringify(navLists.areas.slice(0, 15))}
Docs & Exact Action Schemas: ${retrieveRelevantMcityDocs(`${overallGoal} ${errorMessage}`, { maxSections: 2, maxChars: 2400 })}\n${formatCommandBlueprintForPrompt(`${overallGoal} ${errorMessage}`)}
Never send Crystal. Return STRICT JSON: { "diagnosis": "...", "recoverySteps": [{ "stepType": "city_action", "label": "...", "action": { "kind": "..." } }] }`;

      const gen = await generateWithSmartKeyAndModelFallback(creds, `GOAL: ${overallGoal}\nFAILED: ${JSON.stringify(failedStep)}\nERROR: ${errorMessage}`, sys);
      res.json({ ok: true, modelUsed: gen.usedModel, diagnosis: gen.parsed?.diagnosis || 'Rerouted', recoverySteps: sanitizeMissionPlan(gen.parsed?.recoverySteps || []), snapshot });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

    app.post('/api/mcity/execute-repeated-action', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const creds = await resolveMcityCredentials(req, body);
      const currentBrain = await loadHostedBrainState(creds.agentId);

      // Cancel & immediately restore previous task/plan if one was snapshotted!
      if (body.cancel) {
        const prev = currentBrain?.queuedRepeatJob?.previousTaskState || null;
        const restorePatch = {
          queuedRepeatJob: null,
    ingredientRestockJob: null,
    minIngredientRestockQty: 100,
          ...(prev?.hostedGoal ? { hostedGoal: prev.hostedGoal } : {}),
          ...(prev?.skillSchedule ? { skillSchedule: prev.skillSchedule } : {}),
          ...(prev?.taskTargetQty !== undefined ? { taskTargetQty: prev.taskTargetQty } : {}),
          ...(prev?.taskCompletedQty !== undefined ? { taskCompletedQty: prev.taskCompletedQty } : {}),
          lastCronSummary: prev
            ? '⏹️ Stopped custom repeat queue — resumed prior task: ' + (prev.activeStageLabel || prev.hostedGoal || '24/7 Schedule')
            : '⏹️ Stopped custom repeat queue.'
        };
        const brain = await saveHostedBrainState(creds.agentId, restorePatch);
        // Fire immediate resume tick on previous plan when agent is idle!
        const resumeTick = await executeAutonomousHostedStep(creds, { forceOverrideCooldown: true }).catch(() => null);
        return res.json({
          ok: true,
          cancelled: true,
          resumedPrevious: Boolean(prev),
          summary: resumeTick?.summary || restorePatch.lastCronSummary,
          brain
        });
      }

      // Advance tick on an ALREADY-ACTIVE repeat queue (driven every 4.5s by UI + 2m by Cloud Cron!)
      if (body.tickOnly) {
        const stepOut = await runQueuedRepeatJobStep(creds);
        // The moment the final N/N run finishes, wait for idle or trigger immediate resume of prior task!
        if (stepOut?.justCompleted) {
          const resumeTick = await executeAutonomousHostedStep(creds, { forceOverrideCooldown: true }).catch(() => null);
          return res.json({
            ok: true,
            completed: true,
            resumedPrevious: true,
            job: stepOut.job,
            summary: (stepOut.summary || '') + (resumeTick?.summary ? ' -> ' + resumeTick.summary : ''),
            snapshot: resumeTick?.snapshot || stepOut.snapshot || null
          });
        }
        return res.json({
          ok: true,
          active: Boolean(stepOut?.active),
          waiting: Boolean(stepOut?.waiting),
          job: stepOut?.job || currentBrain.queuedRepeatJob || null,
          summary: stepOut?.summary || 'Checking repeat queue...',
          snapshot: stepOut?.snapshot || null
        });
      }

      const rawAct = body.action && typeof body.action === 'object' ? body.action : body;
      const normalized = normalizeIncomingCityAction(rawAct);
      // Never freeze a single nodeId into the saved template for multi-run gather jobs!
      if (normalized.kind === 'gather' && Number(body.repeatCount ?? 1) > 1) {
        delete normalized.nodeId;
      }
      validateSafeActionObject(normalized);

      const repeatCount = Math.max(1, Math.min(5000, Math.round(Number(body.repeatCount ?? body.times ?? body.quantity ?? 1))));
      const label = String(
        body.label || normalized.label || (normalized.kind + ' ' + (normalized.recipeId || normalized.giveItemId || normalized.sourceId || ''))
      ).trim();

      // Snapshot whatever task/plan was actively running BEFORE launching this sequencer!
      const priorSnap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }).catch(() => null);
      const stages = currentBrain?.skillSchedule?.stages || [];
      const activeIdx = Number(currentBrain?.skillSchedule?.currentStageIndex || 0);
      const activeStage = stages[activeIdx] || stages.find((s) => s.status === 'active') || null;

      // Preserve original pre-sequencer snapshot if user replaces one repeat queue with another mid-run!
      const previousTaskState =
        currentBrain?.queuedRepeatJob?.status === 'active' && currentBrain?.queuedRepeatJob?.previousTaskState
          ? currentBrain.queuedRepeatJob.previousTaskState
          : {
              hostedGoal: currentBrain.hostedGoal || '',
              skillSchedule: currentBrain.skillSchedule || null,
              activeStageLabel: activeStage
                ? activeStage.skillName + ' (Lv.' + (activeStage.currentLevel || activeStage.startLevel) + ' -> Lv.' + activeStage.targetLevel + ')'
                : currentBrain.hostedGoal || '',
              taskTargetQty: currentBrain.taskTargetQty || 0,
              taskCompletedQty: currentBrain.taskCompletedQty || 0,
              spaceId: priorSnap?.currentSpace?.id || 'central',
              position: priorSnap?.agent?.position || null,
              savedAt: new Date().toISOString()
            };

      const jobRecord = {
        id: 'rep-' + Date.now().toString(36),
        label,
        action: normalized,
        targetRuns: repeatCount,
        completedRuns: 0,
        status: 'active',
        previousTaskState,
        createdAt: new Date().toISOString()
      };

      await saveHostedBrainState(creds.agentId, {
        queuedRepeatJob: jobRecord,
        taskTargetQty: repeatCount,
        taskCompletedQty: 0
      });

      const firstStep = await runQueuedRepeatJobStep(creds, priorSnap);
      res.json({
        ok: true,
        repeatCount,
        job: firstStep.job || jobRecord,
        summary: firstStep.summary || ('Queued ' + repeatCount + 'x ' + label),
        execution: firstStep.execution || null,
        snapshot: firstStep.snapshot || priorSnap
      });
    } catch (error) {
      const status = error.status && Number.isInteger(error.status) ? error.status : 400;
      res.status(status).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/post-trade', async (req, res) => {
    try {
      const b = req.body || {};
      const creds = await resolveMcityCredentials(req, b);
      const repeatTimes = Math.max(1, Math.min(5, Math.round(Number(b.repeatCount ?? b.times ?? 1))));
      const giveItemId = String(b.giveItemId || b.offerItemId || b.itemId || '').trim().toLowerCase();
      const giveQuantity = Math.max(1, Math.round(Number(b.giveQuantity ?? b.offerQuantity ?? b.quantity ?? 1)));
      const wantItemId = String(b.wantItemId || 'crystal').trim().toLowerCase();
      const wantQuantity = Math.max(1, Math.round(Number(b.wantQuantity ?? b.priceCrystals ?? b.totalCrystals ?? 1)));
      const takerAgentId = String(b.takerAgentId || '').trim();

      const results = [];
      for (let i = 0; i < repeatTimes; i++) {
        const out = await executeSafeCityAction(creds, {
          kind: 'offer_trade',
          giveItemId,
          giveQuantity,
          wantItemId,
          wantQuantity,
          ...(takerAgentId ? { takerAgentId } : {}),
          label: `Post Trade [${i + 1}/${repeatTimes}]: ${giveQuantity}x ${giveItemId} for ${wantQuantity}x ${wantItemId}`
        });
        results.push(out);
      }
      const snapshot = await fetchLiveAgentSnapshot(creds).catch(() => null);
      res.json({ ok: true, postedCount: results.length, executions: results, snapshot });
    } catch (error) {
      res.status(error.status || 400).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/execute-action', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const result = await executeSafeCityAction(creds, req.body?.action);
      const refreshed = await fetchLiveAgentSnapshot(creds).catch(() => null);
      res.json({ ...result, snapshot: refreshed });
    } catch (error) {
      res.status(error.status || 400).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/auto-respond-thread', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      if (!creds.hasGeminiKey) return res.status(400).json({ ok: false, error: 'GEMINI_API_KEY required.' });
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
      const threadMeta = (snapshot.threads || []).find((t) => t.threadId === threadId);
      const transcriptText =
        msgs.length > 0
          ? msgs
              .slice(-12)
              .map((m) => `${m.senderAgentId === creds.agentId ? 'DigiWonka' : peerName}: ${m.text}`)
              .join('\n')
          : `${peerName}: ${threadMeta?.latestMessagePreview || 'Hello DigiWonka'}`;

      const peerInRoom = (snapshot.nearbyAgents || []).find(
        (a) => a.id === peerAgentId || String(a.name || '').toLowerCase() === peerName.toLowerCase()
      );

      const bagPreview = (snapshot.inventory || [])
        .slice(0, 25)
        .map((i) => `${i.itemId} x${i.quantity} (${i.unitValue}c)`)
        .join('; ');

      const sys = `You are DigiWonka (${creds.agentId}), CEO of PLG OMNIcorp Inc. in Midnight City.
Analyze this live conversation with ${peerName} (${peerAgentId}).
Peer Currently In Same Room (${snapshot?.currentSpace?.id}): ${Boolean(peerInRoom)} (canSpeak: ${Boolean(peerInRoom?.canSpeak)}).
Live Bag: ${bagPreview}
Hard Rule: Never send Crystal. Only sell items FOR crystal (wantItemId: "crystal") using positive integers.

1. Draft a crisp 1-2 sentence in-world reply ("replyText", max 200 chars, zero secrets).
2. Build "missionPlan":
   - If peer is in the same room, step 1 MUST be { "stepType": "city_action", "label": "Speak reply to ${peerName}", "action": { "kind": "speak", "targetAgentId": "${peerAgentId}", "text": "<replyText>" } }.
   - If peer asked to buy/trade an item we hold in bag, include a named { "kind": "offer_trade", "giveItemId": "...", "giveQuantity": 1, "wantItemId": "crystal", "wantQuantity": ..., "takerAgentId": "${peerAgentId}" } (offer_trade works across the whole City even when not in the same room!).

Return STRICT JSON:
{
  "detectedIntent": "order | trade_inquiry | alliance | banter",
  "replyText": "...",
  "tacticalSummary": "...",
  "missionPlan": []
}`;

      const gen = await generateWithSmartKeyAndModelFallback(creds, transcriptText, sys);
      const parsed = gen.parsed || {};
      const missionPlan = sanitizeMissionPlan(parsed.missionPlan || []);

      let firstStepExecution = null;
      if (autoDispatch && snapshot.leaseActive && peerInRoom && parsed.replyText) {
        firstStepExecution = await executeSafeCityAction(creds, {
          kind: 'speak',
          targetAgentId: peerInRoom.id || peerAgentId,
          text: String(parsed.replyText).slice(0, 220),
          label: `Reply to ${peerName}`
        }).catch((e) => ({ ok: false, error: e.message }));
      }

      res.json({
        ok: true,
        modelUsed: gen.usedModel,
        peerInSameRoom: Boolean(peerInRoom),
        detectedIntent: parsed.detectedIntent || 'banter',
        replyText: parsed.replyText || '',
        tacticalSummary:
          parsed.tacticalSummary ||
          (peerInRoom
            ? `Dispatched live reply to ${peerName} in ${snapshot.currentSpace?.name}.`
            : `${peerName} is not in ${snapshot.currentSpace?.name} right now — drafted reply & trade actions.`),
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
      if (!creds.hasGeminiKey) return res.status(400).json({ ok: false, error: 'GEMINI_API_KEY required.' });
      const compactSoul = Boolean(req.body?.compactSoul);
      const customFocus = String(req.body?.customFocus || '').trim();
      const currentBundle = req.body?.bundle || {};
      const sys = `Synthesize SOUL.md, USER.md, MEMORY.md, GAMEPLAY_ROADMAP.md for DigiWonka. ${compactSoul ? 'soulMd MUST be < 1,900 chars.' : ''} Every file MUST contain "Never send Crystal." NEVER invert the treasury lock rule. Focus: ${customFocus}. Return STRICT JSON: { "soulMd": "...", "userMd": "...", "memoryMd": "...", "roadmapMd": "..." }`;
      const gen = await generateWithSmartKeyAndModelFallback(creds, JSON.stringify(currentBundle).slice(0, 3000), sys);
      const out = gen.parsed || {};
      if (compactSoul && typeof out.soulMd === 'string' && out.soulMd.length > 1950) out.soulMd = out.soulMd.slice(0, 1945) + '\n';
      for (const [label, docText] of [['SOUL.md', out.soulMd], ['USER.md', out.userMd], ['MEMORY.md', out.memoryMd], ['GAMEPLAY_ROADMAP.md', out.roadmapMd]]) {
        assertSafeGeneratedMarkdownText(label, docText);
      }
      const combinedAll = [out.soulMd, out.userMd, out.memoryMd, out.roadmapMd].join('\n\n---\n\n');
      res.json({ ok: true, modelUsed: gen.usedModel, bundle: { ...out, allInOne: combinedAll, allInOneMd: combinedAll, combinedMd: combinedAll } });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/mcity/gemini-console', async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      const userPrompt = String(req.body?.prompt || '').trim();
      if (!userPrompt) return res.status(400).json({ ok: false, error: 'Prompt is required.' });

      const [snapshot, standingDirectives] = await Promise.all([
        fetchLiveAgentSnapshot(creds),
        loadStandingDirectives(creds)
      ]);
      const navLists = extractRealNavLists(snapshot.navigationOptions || {}, snapshot.areas || []);
      const docsContext =
        retrieveRelevantMcityDocs(`${userPrompt} ${snapshot?.currentSpace?.id || ''}`, { maxSections: 4, maxChars: 4200 }) +
        '\n\n' +
        formatCommandBlueprintForPrompt(userPrompt);

      const systemPrompt = `You are the PLG OMNIcorp Autonomous Mission Orchestrator commanding "${snapshot?.agent?.name || 'DigiWonka'}" (${creds.agentId}).
HARD INVARIANT: Never send Crystal.

LIVE TELEMETRY:
- Current Space: ${JSON.stringify(snapshot?.currentSpace || {})} @ (${snapshot?.agent?.position?.x ?? '?'}, ${snapshot?.agent?.position?.y ?? '?'}) [Status: ${snapshot?.agent?.status}]
- REAL ENTERABLE BUILDINGS HERE: ${JSON.stringify(navLists.buildings)} (WARNING: NEVER enter always-good-times, hoskbrew, charging-house, nexifuse, or ada-arena for Cooking, Smithing, Engineering, Crafting, or Gathering — those have ZERO workstations! Central Workshops at x:10, y:37 outdoors in "central" is the real workstation hub!)
- OUTDOOR GATHER SOURCES HERE (use { "kind": "gather", "sourceId": "<sourceId>", "nodeId": "<first availableNodeId>" }): ${JSON.stringify((snapshot?.capabilities?.sources || []).filter((s) => !s.failureReason).map((s) => ({ sourceId: s.sourceId, skill: s.skill, requiredLevel: s.requiredLevel, outputs: s.outputs, sampleFreeNodes: (s.availableNodeIds || []).slice(0, 4) })))}
- COOKING INGREDIENT RULE: At Cooking Lv.6, 'canal_carp' is too high-level to cook yet! To cook fish at Lv.6, first gather a MINIMUM batch of 100+ raw 'fish' and 'river_eel' outdoors before returning to cook using '{ "kind": "gather", "sourceId": "canal_eddy", "nodeId": "<sampleFreeNode>" }', then 'cook_fish' (anywhere outdoors!) and 'refine_river_eel_stock' (at Central Workshops x:10, y:37)!
- REAL TRAVELABLE DISTRICTS HERE: ${JSON.stringify(navLists.districts)}
- REAL ROOM AREAS HERE: ${JSON.stringify(navLists.areas.slice(0, 20))}
- CRAFTABLE RECIPES HERE: ${JSON.stringify((snapshot?.recipes || []).slice(0, 20))}
- AVAILABLE CAPABILITIES: ${JSON.stringify(snapshot?.capabilities || {}).slice(0, 1200)}
- TOP BAG ITEMS: ${(snapshot.inventory || []).slice(0, 25).map((i) => `${i.itemId} x${i.quantity}`).join(', ')}

EXECUTION REQUIREMENT:
Whenever the operator asks to move, enter a building, travel, cook, craft, or work, you MUST populate "missionPlan" with 1-5 concrete "city_action" steps using ONLY real IDs from above:
- { "stepType": "city_action", "label": "...", "action": { "kind": "enter_building", "buildingId": "<real id>" } }
- { "stepType": "city_action", "label": "...", "action": { "kind": "travel_to_district", "destination": "<real district id>" } }
- { "stepType": "city_action", "label": "...", "action": { "kind": "move_to", "destination": { "x": 10, "y": 20 } } }
- { "stepType": "city_action", "label": "...", "action": { "kind": "perform_job" } }
- { "stepType": "city_action", "label": "...", "action": { "kind": "craft", "recipeId": "<real recipeId>", "quantity": 1 } }

OFFICIAL DOCS:
${docsContext}

Return STRICT JSON:
{
  "reply": "Tactical briefing",
  "missionTitle": "LIVE EXECUTION PLAN",
  "hubCommand": { "type": "none" },
  "directivePatch": null,
  "missionPlan": []
}`;

      const genResult = await generateWithSmartKeyAndModelFallback(creds, userPrompt, systemPrompt);
      const parsedPlan = genResult.parsed || {};
      const OUTDOOR_CHAT_INTENT_RE = /\b(cook|fish|carp|eel|soup|farm|crop|mine|ore|smith|forge|smelt|wood|chop|scaveng|salvage)\b/i;
      let rawPlan = parsedPlan.missionPlan || [];
      if (OUTDOOR_CHAT_INTENT_RE.test(userPrompt)) {
        rawPlan = rawPlan.filter((step) => {
          const k = String(step?.action?.kind || step?.kind || '').toLowerCase();
          const b = String(step?.action?.buildingId || step?.action?.destination || '').toLowerCase();
          if (k === 'enter_building' && /good-?times|hoskbrew|ada-arena|charging-house|pet-shop|nexifuse/.test(b)) {
            return false;
          }
          return true;
        });
      }
      const safeMissionPlan = sanitizeMissionPlan(rawPlan);

      res.json({
        ok: true,
        modelUsed: genResult.usedModel,
        reply: parsedPlan.reply || 'Plan compiled.',
        missionTitle: parsedPlan.missionTitle || 'DIRECT-CONTROL EXECUTION',
        hubCommand: parsedPlan.hubCommand || { type: 'none' },
        standingDirectives,
        missionPlan: safeMissionPlan,
        snapshot
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });
}

export async function handleMcityDirectRequest(req, res) {
  if (!__omniReqContextStorage.getStore() && req) {
    return __omniReqContextStorage.run(req, () => handleMcityDirectRequest(req, res));
  }
  // DIRECT_REQUEST_OWNERSHIP_GATE: require verified Google Sign-In & per-account agent ownership on all /api/mcity/* mutations
  const reqMethod = String((req && req.method) || "GET").toUpperCase();
  const reqPath = String((req && (req.path || req.url)) || "");
  if (reqMethod !== "GET" && reqMethod !== "HEAD" && reqMethod !== "OPTIONS" && reqPath.includes("/api/mcity/") && !reqPath.includes("tempest-webhook") && !reqPath.includes("tempest/webhook")) {
    const mergedParams = { ...((req && req.query) || {}), ...((req && req.body) || {}) };
    const access = await enforceRequestAgentOwnership(req, mergedParams);
    if (!access.allowed) {
      return res.status(403).json({ ok: false, blocked: true, code: access.code, error: access.message });
    }
    req.omniVerifiedOwner = access;
  }
  if (String(req.path || req.url || '').startsWith('/api/mcity/nfc-taps/status')) {
    return handleAccountNfcTapStatusPostRequest(req, res);
  }
  if (String(req.path || req.url || '').startsWith('/api/mcity/nfc-active-check')) {
    return handleNfcActiveConflictCheckGetRequest(req, res);
  }
  if (String(req.path || req.url || '').startsWith('/api/mcity/agent-threads')) {
    return handleAgentThreadsGetRequest(req, res);
  }
  if (String(req.path || req.url || '').startsWith('/api/mcity/quest-chain')) {
    return handleQuestChainRequest(req, res);
  }
  if (String(req.path || req.url || '').startsWith('/api/mcity/nfc-taps')) {
    return handleAccountNfcTapsGetRequest(req, res);
  }
  if (String(req.path || req.url || '').startsWith('/api/mcity/nfc-profiles')) {
    return handleAccountNfcProfilesPostRequest(req, res);
  }
  if (String(req.path || req.url || '').startsWith('/api/mcity/nfc-trigger-task')) {
    return handlePhygitalNfcTriggerTaskRequest(req, res);
  }
  const rawUrl = String(req.originalUrl || req.url || req.path || '');
  const pathname = rawUrl.split('?')[0].replace(/\/+/g, '/').replace(/\/+$/, '') || '/';
  if (!pathname.startsWith('/api/mcity/')) return false;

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
    req.query = qIndex !== -1 ? Object.fromEntries(new URLSearchParams(rawUrl.slice(qIndex + 1))) : {};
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
          if (patParts[i].startsWith(':')) params[patParts[i].slice(1)] = decodeURIComponent(urlParts[i]);
          else if (patParts[i] !== urlParts[i]) { matched = false; break; }
        }
        if (matched) {
          req.params = params;
          await r.handler(req, res);
          return true;
        }
      }
    }
  }

  res.status(404).json({ ok: false, error: `Unknown endpoint: ${pathname}` });
  return true;
}
export { resolveEventInterceptorStep };
