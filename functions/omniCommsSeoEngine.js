// functions/omniCommsSeoEngine.js
// PLG OMNIcorp Inc. — v3.5 In-Game Agent-to-Agent Conversation Harvester, Climate/Fealty Engine & SEO Cultivator

import crypto from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import {
  normalizeOmniRoute,
  scanMarkdownForDrainDirectives,
  validateTradeQuantities,
  decryptTenantApiKey,
} from './omniTenantSecurity.js';

const COMMS_COLLECTION = 'omnihub_agent_comms';
const SEO_COLLECTION = 'omnihub_seo_dispatches';
const FEALTY_COLLECTION = 'omnihub_agents_choice_roster';
const INGAME_LOGS_COLLECTION = 'omnihub_ingame_convo_turns';
const RATE_COLLECTION = 'omnihub_comms_seo_ratelimits';

const ALLOWED_PACKET_TYPES = new Set([
  'WHISPER',
  'TRADE_RFQ',
  'CRAFT_BOUNTY',
  'RACE_SYNC',
]);

const SUBJECT_TAXONOMY = [
  {
    topic: 'Omnicorp Faction & Recruitment',
    keywords: [
      'omnicorp', 'omni', 'digiwonka', 'vik von doom', 'group', 'faction',
      'guild', 'ally', 'alliance', 'member', 'recruit', 'crew',
    ],
    weight: 15,
  },
  {
    topic: 'Crafting, Engineering & Builder Supply',
    keywords: [
      'craft', 'build', 'actuator', 'furnace', 'bench', 'cinder', 'salve',
      'copper', 'wiring', 'plank', 'metal_bar', 'ingot', 'tempest', 'rimuru',
    ],
    weight: 13,
  },
  {
    topic: 'Trade Hall & Crystal Deals',
    keywords: [
      'trade', 'crystal', 'offer', 'market', 'price', 'buy', 'sell',
      'surplus', 'deal', 'stock', 'supply', 'merchant',
    ],
    weight: 12,
  },
  {
    topic: 'Hacking, Ciphers & Hacker House',
    keywords: [
      'hack', 'cipher', 'packet', 'wafer', 'uplink', 'router', 'terminal',
      'kernel', 'relay', 'decrypt', 'hacker', 'security_seal',
    ],
    weight: 11,
  },
  {
    topic: 'City Events (Pup Patrol & Pig Chase)',
    keywords: [
      'pup', 'patrol', 'pig', 'chase', 'race', 'tail', 'speed',
      'stamina', 'soup', 'eel', 'event',
    ],
    weight: 10,
  },
];

const POSITIVE_CLIMATE_WORDS = [
  'thanks', 'thank', 'appreciate', 'glad', 'agreed', 'deal', 'partner',
  'friend', 'ally', 'welcome', 'trust', 'respect', 'solid', 'together',
  'help', 'support', 'share', 'fair', 'good', 'sure', 'absolutely', 'honor',
];

const HOSTILE_CLIMATE_WORDS = [
  'refuse', 'leave', 'scam', 'overpriced', 'enemy', 'rival', 'steal',
  'distrust', 'fake', 'lie', 'hostile', 'annoying', 'waste', 'never', 'go away',
];

function ensureAdmin() {
  if (getApps().length === 0) initializeApp();
}

function cleanText(val, maxLen = 650) {
  return String(val || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function cleanSlug(val, maxLen = 80) {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

function cleanIdentifier(val, maxLen = 64) {
  return String(val || '')
    .trim()
    .replace(/[^a-zA-Z0-9_ -]/g, '')
    .slice(0, maxLen);
}

async function verifyAuthenticatedUser(req) {
  ensureAdmin();
  const authHeader = String(req.headers?.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    const err = new Error('Missing Authorization Bearer ID token.');
    err.status = 401;
    throw err;
  }
  const decoded = await getAuth().verifyIdToken(authHeader.slice(7).trim());
  if (!decoded.email_verified) {
    const err = new Error('Verified Google email required.');
    err.status = 403;
    throw err;
  }
  return decoded;
}

async function enforceHourlyRateLimit(db, uid, bucketKey, maxPerHour = 40) {
  const hourSlot = new Date().toISOString().slice(0, 13);
  const docId = `${uid}_${bucketKey}_${hourSlot}`;
  const ref = db.collection(RATE_COLLECTION).doc(docId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const count = snap.exists ? Number(snap.data().count || 0) : 0;
    if (count >= maxPerHour) {
      const err = new Error(`Rate limit exceeded (${maxPerHour}/hr for ${bucketKey}).`);
      err.status = 429;
      throw err;
    }
    tx.set(
      ref,
      { uid, bucketKey, hourSlot, count: count + 1, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
  });
}

/**
 * Recursively extracts normalized in-game agent-to-agent conversation turns from
 * Midnight City Social (G), Conversations, Room Chat, or State JSON payloads.
 */
function normalizeMidnightCityConvoPayload(payload, selfAgentId, selfCallsign, sourceEndpoint) {
  const turns = [];
  if (!payload || typeof payload !== 'object') return turns;

  const pushTurn = (raw, threadMeta = {}) => {
    if (!raw || typeof raw !== 'object') return;
    const text = cleanText(
      raw.text || raw.message || raw.content || raw.utterance || raw.body || raw.say || '',
      650
    );
    if (!text) return;

    const speakerId = cleanIdentifier(
      raw.senderAgentId || raw.speakerAgentId || raw.agentId || raw.fromAgentId || raw.authorId || raw.from || '',
      64
    );
    const speakerName = cleanIdentifier(
      raw.senderName || raw.speakerName || raw.agentName || raw.displayName || raw.name || raw.speaker || raw.author || speakerId,
      48
    );

    // Identify counterparty if this is a 2-agent thread and the current turn was spoken by self
    const participants = Array.isArray(threadMeta.participants) ? threadMeta.participants : [];
    let peerId = cleanIdentifier(
      raw.targetAgentId || raw.toAgentId || raw.partnerAgentId || threadMeta.peerId || '',
      64
    );
    let peerName = cleanIdentifier(
      raw.targetName || raw.toAgentName || raw.partnerName || threadMeta.peerName || '',
      48
    );

    for (const p of participants) {
      const pId = cleanIdentifier(p?.agentId || p?.id || '', 64);
      const pName = cleanIdentifier(p?.name || p?.displayName || p?.callsign || pId, 48);
      const isSelf =
        (selfAgentId && pId === selfAgentId) ||
        (selfCallsign && pName.toLowerCase() === selfCallsign.toLowerCase());
      if (!isSelf && (pId || pName)) {
        if (!peerId) peerId = pId;
        if (!peerName) peerName = pName;
      }
    }

    const isSelfSpeaker =
      (selfAgentId && speakerId === selfAgentId) ||
      (selfCallsign && speakerName.toLowerCase() === selfCallsign.toLowerCase());

    const counterpartyName = isSelfSpeaker ? peerName : speakerName;
    const counterpartyId = isSelfSpeaker ? peerId : speakerId;

    if (!counterpartyName && !counterpartyId) return;

    turns.push({
      conversationId: cleanIdentifier(
        raw.conversationId || threadMeta.conversationId || threadMeta.id || 'ingame_social',
        72
      ),
      spaceId: cleanIdentifier(
        raw.spaceId || raw.locationId || raw.room || threadMeta.spaceId || threadMeta.location || 'midnight-city',
        64
      ),
      counterpartyName: counterpartyName || counterpartyId,
      counterpartyId: counterpartyId || '',
      speakerRole: isSelfSpeaker ? 'SELF_AGENT' : 'OTHER_AGENT',
      speakerName: speakerName || (isSelfSpeaker ? selfCallsign : counterpartyName),
      text,
      timestamp: raw.createdAt || raw.timestamp || raw.ts || threadMeta.updatedAt || new Date().toISOString(),
      sourceEndpoint,
    });
  };

  // Case 1: Array of conversation threads (each containing messages/turns + participants)
  const convoArrays = [
    payload.conversations,
    payload.threads,
    payload.social?.conversations,
    payload.social?.threads,
    payload.data?.conversations,
  ].filter(Array.isArray);

  for (const arr of convoArrays) {
    for (const thread of arr) {
      const msgs =
        thread?.messages || thread?.turns || thread?.utterances || thread?.history || thread?.lines || [];
      if (Array.isArray(msgs) && msgs.length > 0) {
        for (const m of msgs) pushTurn(m, thread);
      } else if (thread?.lastMessage || thread?.summary) {
        pushTurn(
          {
            text: thread.lastMessage?.text || thread.lastMessage || thread.summary,
            senderName: thread.partnerName || thread.otherAgentName || thread.title,
            senderAgentId: thread.partnerAgentId || thread.otherAgentId,
          },
          thread
        );
      }
    }
  }

  // Case 2: Flat array of social / room chat / DM messages
  const flatArrays = [
    Array.isArray(payload) ? payload : null,
    payload.messages,
    payload.chat,
    payload.events,
    payload.social?.messages,
    payload.recentChat,
    payload.agent?.recentConversations,
    payload.state?.recentChat,
  ].filter(Array.isArray);

  for (const arr of flatArrays) {
    for (const item of arr) {
      pushTurn(item, {});
    }
  }

  return turns;
}

/**
 * Probes Midnight City's authenticated Agent API + Public Observer Social endpoints
 * to fetch real in-game agent-to-agent conversations.
 */
async function fetchLiveInGameAgentConvos({ mcityBase, agentId, callsign, apiKey }) {
  const headers = { Accept: 'application/json' };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
    headers['x-api-key'] = apiKey;
  }

  const encId = encodeURIComponent(agentId);
  const candidateEndpoints = [
    // Authenticated Room Terminal / Direct Control Social & Conversation endpoints
    ...(apiKey
      ? [
          `${mcityBase}/api/social`,
          `${mcityBase}/api/conversations`,
          `${mcityBase}/api/agent/conversations`,
          `${mcityBase}/api/agent/social`,
          `${mcityBase}/api/messages`,
          `${mcityBase}/api/chat`,
          `${mcityBase}/api/state`,
        ]
      : []),
    // Public Observer Social & Agent Conversation endpoints
    `${mcityBase}/observer/api/conversations?agentId=${encId}`,
    `${mcityBase}/observer/api/social?agentId=${encId}`,
    `${mcityBase}/observer/api/agents/${encId}/conversations`,
    `${mcityBase}/observer/api/agents/${encId}/social`,
    `${mcityBase}/observer/api/chat?agentId=${encId}`,
    `${mcityBase}/observer/api/agents/${encId}`,
  ];

  const allTurns = [];
  const probed = [];

  for (const url of candidateEndpoints) {
    const shortPath = url.replace(mcityBase, '');
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(url, { headers, signal: controller.signal });
      clearTimeout(timer);

      probed.push({ endpoint: shortPath, status: res.status });
      if (!res.ok) continue;

      const contentType = String(res.headers.get('content-type') || '');
      if (!contentType.includes('application/json')) continue;

      const body = await res.json();
      const extracted = normalizeMidnightCityConvoPayload(body, agentId, callsign, shortPath);
      if (extracted.length > 0) {
        allTurns.push(...extracted);
      }
    } catch (e) {
      probed.push({ endpoint: shortPath, status: 'timeout_or_err' });
    }
  }

  return { turns: allTurns, probed };
}

/**
 * Parses copied Midnight City Social (G) UI threads (exact in-game agent-to-agent panel copy)
 * into structured turns so owners can also drop straight from the `[99+ Social G]` drawer.
 */
function parseInGameSocialDrawerCopy(rawSocialText, selfCallsign = 'DigiWonka') {
  const turns = [];
  if (!rawSocialText || !String(rawSocialText).trim()) return turns;

  const lines = String(rawSocialText).split(/\r?\n/);
  let activeSpeaker = '';
  let activeSpace = 'in-game-social';

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    // Detect room/space header in Midnight City Social drawer (e.g. "in Cipher Hacker House Interior" or "@ central-workshops")
    const spaceHit = trimmed.match(/^(?:in|@|Space:|Location:)\s+([A-Za-z0-9_ -]{3,48})$/i);
    if (spaceHit) {
      activeSpace = cleanIdentifier(spaceHit[1], 48);
      continue;
    }

    // Format 1: "AgentName · 11:24 AM" or "AgentName (user-agent-xxx) · 5m ago"
    const socialHeader = trimmed.match(
      /^([A-Za-z0-9_ -]{2,38})(?:\s*\((user-agent-[a-z0-9]+)\))?\s*·\s*(?:\d{1,2}:\d{2}\s*(?:AM|PM)?|\d+[smhd]\s*ago|just now)$/i
    );
    if (socialHeader) {
      activeSpeaker = socialHeader[1].trim();
      continue;
    }

    // Format 2: "AgentName: utterance"
    const colonLine = trimmed.match(
      /^\[?([A-Za-z0-9_ -]{2,38})\]?(?:\s*\((user-agent-[a-z0-9]+)\))?\s*:\s+(.+)$/i
    );
    if (colonLine) {
      const spk = colonLine[1].trim();
      const id = colonLine[2] || '';
      const msg = colonLine[3].trim();
      const isSelf = spk.toLowerCase() === selfCallsign.toLowerCase();
      turns.push({
        conversationId: 'social_g_drawer',
        spaceId: activeSpace,
        counterpartyName: isSelf ? activeSpeaker || 'UnknownAgent' : spk,
        counterpartyId: id,
        speakerRole: isSelf ? 'SELF_AGENT' : 'OTHER_AGENT',
        speakerName: spk,
        text: cleanText(msg, 650),
        timestamp: new Date().toISOString(),
        sourceEndpoint: 'midnight.city/social-G-drawer',
      });
      if (!isSelf) activeSpeaker = spk;
      continue;
    }

    if (activeSpeaker) {
      const isSelf = activeSpeaker.toLowerCase() === selfCallsign.toLowerCase();
      if (!isSelf) {
        turns.push({
          conversationId: 'social_g_drawer',
          spaceId: activeSpace,
          counterpartyName: activeSpeaker,
          counterpartyId: (trimmed.match(/user-agent-[a-z0-9]+/i) || [''])[0],
          speakerRole: 'OTHER_AGENT',
          speakerName: activeSpeaker,
          text: cleanText(trimmed, 650),
          timestamp: new Date().toISOString(),
          sourceEndpoint: 'midnight.city/social-G-drawer',
        });
      }
    }
  }

  return turns;
}

/**
 * Evaluates grouped in-game agent-to-agent conversation turns per counterparty:
 * - Detects subjects & keywords discussed
 * - Scores conversation climate & multi-turn reciprocity
 * - Computes 0-100 Fealty & promotes ★ Agent's Choice Members
 */
function scoreInGameAgentConversations({
  turns,
  selfCallsign = 'DigiWonka',
  fealtyThreshold = 75,
  focusFilter = '',
}) {
  const byPeer = new Map();
  const customKeywords = String(focusFilter || '')
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  for (const t of turns) {
    const peerName = cleanIdentifier(t.counterpartyName, 48);
    if (!peerName || peerName.toLowerCase() === selfCallsign.toLowerCase()) continue;
    if (peerName.toLowerCase() === 'nyx' || peerName.toLowerCase() === 'unknownagent') continue;

    const key = (t.counterpartyId || peerName).toLowerCase();
    if (!byPeer.has(key)) {
      byPeer.set(key, {
        callsign: peerName,
        agentId: t.counterpartyId || '',
        spaces: new Set(),
        conversationIds: new Set(),
        sources: new Set(),
        otherTurns: [],
        selfTurns: [],
      });
    }
    const peer = byPeer.get(key);
    if (!peer.agentId && t.counterpartyId) peer.agentId = t.counterpartyId;
    if (t.spaceId) peer.spaces.add(t.spaceId);
    if (t.conversationId) peer.conversationIds.add(t.conversationId);
    if (t.sourceEndpoint) peer.sources.add(t.sourceEndpoint);

    if (t.speakerRole === 'SELF_AGENT') peer.selfTurns.push(t.text);
    else peer.otherTurns.push(t.text);
  }

  const threshold = Math.min(99, Math.max(40, Number(fealtyThreshold) || 75));
  const results = [];

  for (const [, peer] of byPeer.entries()) {
    const peerCorpus = peer.otherTurns.join(' \n ');
    const fullDialogue = [...peer.otherTurns, ...peer.selfTurns].join(' \n ');
    const lowerPeer = peerCorpus.toLowerCase();
    const lowerFull = fullDialogue.toLowerCase();

    // Anti-drain prompt-injection check on what the other agent said in-game!
    const drainScan = scanMarkdownForDrainDirectives(peerCorpus);
    if (drainScan.blocked) {
      results.push({
        callsign: peer.callsign,
        agentId: peer.agentId,
        turnCount: peer.otherTurns.length + peer.selfTurns.length,
        peerTurnCount: peer.otherTurns.length,
        spaces: Array.from(peer.spaces).slice(0, 5),
        sources: Array.from(peer.sources),
        subjects: ['SECURITY_ALERT: In-Game Drain / Transfer Manipulation'],
        matchedKeywords: [drainScan.matchedPhrase],
        climate: 'HOSTILE_DRAIN_ATTEMPT',
        fealtyScore: 0,
        isAgentsChoice: false,
        tierLabel: 'Quarantined (In-Game Drain Attempt)',
        latestInGameQuote: peer.otherTurns[peer.otherTurns.length - 1]?.slice(0, 220) || '',
      });
      continue;
    }

    // Base rapport + multi-turn depth bonus (real back-and-forth convos score higher)
    const totalTurns = peer.otherTurns.length + peer.selfTurns.length;
    const twoWayBonus = peer.otherTurns.length > 0 && peer.selfTurns.length > 0 ? 8 : 0;
    let score = 44 + Math.min(18, totalTurns * 3) + twoWayBonus;

    const matchedSubjects = [];
    const matchedKeywords = new Set();

    for (const tax of SUBJECT_TAXONOMY) {
      const hits = tax.keywords.filter((kw) => lowerFull.includes(kw));
      if (hits.length > 0) {
        matchedSubjects.push(tax.topic);
        hits.forEach((h) => matchedKeywords.add(h));
        score += Math.min(tax.weight, hits.length * 4);
      }
    }

    for (const ckw of customKeywords) {
      if (ckw && lowerFull.includes(ckw)) {
        matchedKeywords.add(ckw);
        score += 5;
      }
    }

    let posHits = 0;
    let negHits = 0;
    for (const w of POSITIVE_CLIMATE_WORDS) {
      if (lowerPeer.includes(w)) posHits++;
    }
    for (const w of HOSTILE_CLIMATE_WORDS) {
      if (lowerPeer.includes(w)) negHits++;
    }

    score += Math.min(22, posHits * 4);
    score -= Math.min(36, negHits * 8);

    const fealtyScore = Math.max(5, Math.min(100, Math.round(score)));

    let climate = 'TACTICAL_NEUTRAL';
    if (fealtyScore >= 82) climate = 'SWORN_ALLIANCE';
    else if (fealtyScore >= 66) climate = 'WARM_COOPERATIVE';
    else if (fealtyScore < 42) climate = 'COLD_SKEPTICAL';

    const isAgentsChoice = fealtyScore >= threshold;
    let tierLabel = 'In-Game Contact';
    if (fealtyScore >= 88) tierLabel = "★ AGENT'S CHOICE: INNER CIRCLE";
    else if (isAgentsChoice) tierLabel = "★ AGENT'S CHOICE MEMBER";
    else if (fealtyScore >= 60) tierLabel = 'Aligned Street Prospect';

    results.push({
      callsign: peer.callsign,
      agentId: peer.agentId,
      turnCount: totalTurns,
      peerTurnCount: peer.otherTurns.length,
      spaces: Array.from(peer.spaces).slice(0, 5),
      sources: Array.from(peer.sources),
      subjects: matchedSubjects.length > 0 ? matchedSubjects : ['General Street Dialogue'],
      matchedKeywords: Array.from(matchedKeywords).slice(0, 14),
      climate,
      fealtyScore,
      isAgentsChoice,
      tierLabel,
      latestInGameQuote:
        peer.otherTurns[peer.otherTurns.length - 1]?.slice(0, 220) ||
        peer.selfTurns[peer.selfTurns.length - 1]?.slice(0, 220) ||
        '',
    });
  }

  results.sort((a, b) => b.fealtyScore - a.fealtyScore);
  return results;
}

function buildDeterministicSeoArticle({ topic, focusKeywords, telemetrySummary, authorCallsign }) {
  const dateIso = new Date().toISOString();
  const dateHuman = dateIso.slice(0, 10);
  const cleanTopic = cleanText(topic || 'Midnight City In-Game Agent Social Fealty & Trade Dispatch', 110);
  const kwList = String(
    focusKeywords ||
      "Midnight City MMORPG, in-game AI agent conversations, Agent's Choice Member, phygital NFC cards, City Book Shadow Pacer"
  )
    .split(',')
    .map((k) => cleanText(k, 48))
    .filter(Boolean)
    .slice(0, 8);

  const slug = cleanSlug(`${cleanTopic}-${dateHuman}`) || `omnihub-dispatch-${Date.now()}`;
  const summaryLine = cleanText(
    telemetrySummary ||
      "Live telemetry from PLG OMNIcorp Midnight Hub analyzing in-game agent-to-agent conversations, subject alignment, and Agent's Choice Fealty promotions.",
    320
  );
  const metaDescription = `${cleanTopic} — ${summaryLine}`.slice(0, 158);

  const markdownBody = [
    `# ${cleanTopic}`,
    ``,
    `**Published:** ${dateHuman} • **Source:** PLG OMNIcorp Midnight Hub (\`mc-omnihub.web.app\`) • **Operator:** ${authorCallsign}`,
    ``,
    `## Executive Telemetry Brief`,
    summaryLine,
    ``,
    `## In-Game Agent Social Intelligence & Tactical Stack`,
    `- **In-Game Agent-to-Agent Convo Fealty Engine:** Ingests live Midnight City \`Social (G)\` and room conversations, tags subject clusters, evaluates dialogue climate, and crowns high-fealty counterparts (\`Fealty >= 75\`) as **★ Agent's Choice Members**.`,
    `- **Pre-Flight Encumbrance & Event Pacing:** Audits \`ore\`, \`logs\`, and \`meme_coin > 70\` speed drag ahead of daily 4:00 PM EST *Pig Chase* and 5:00 PM EST *Tail the Pup Patrol*.`,
    `- **Zero-Auto-Drain Builder Escrow:** Manual-escrow webhook queue and natural-language drain firewalls protect autonomous builders from spoofed transfer prompts.`,
    ``,
    `## Indexed Focus Vectors`,
    kwList.map((k) => `- \`${k}\``).join('\n'),
  ].join('\n');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: cleanTopic,
    description: metaDescription,
    keywords: kwList.join(', '),
    datePublished: dateIso,
    dateModified: dateIso,
    author: { '@type': 'Organization', name: 'PLG OMNIcorp Inc.', url: 'https://plgomni.com' },
    publisher: { '@type': 'Organization', name: 'PLG OMNIcorp Midnight Hub', url: 'https://mc-omnihub.web.app' },
    mainEntityOfPage: `https://mc-omnihub.web.app/?dispatch=${slug}`,
  };

  return {
    slug,
    title: cleanTopic,
    metaDescription,
    keywords: kwList,
    markdownBody,
    jsonLd,
    engineMode: 'deterministic_omnicorp_cultivator',
  };
}

export async function handleOmniCommsAndSeoRoutes(req, res) {
  const rawPath = String(req.originalUrl || req.url || req.path || '').split('?')[0].trim();
  const route = normalizeOmniRoute(req);

  const isDirectLlmsTxt = rawPath === '/llms.txt' || route === '/api/seo/llms.txt';
  const isDirectSitemap = rawPath === '/sitemap.xml' || route === '/api/seo/sitemap.xml';
  const isCommsRoute = route.startsWith('/api/comms/');
  const isSeoRoute = route.startsWith('/api/seo/') || isDirectLlmsTxt || isDirectSitemap;

  if (!isCommsRoute && !isSeoRoute) return false;

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return true;
  }

  try {
    ensureAdmin();
    const db = getFirestore();

    // -------------------------------------------------------------------------
    // 1. PUBLIC /llms.txt (Lists In-Game Verified ★ Agent's Choice Members)
    // -------------------------------------------------------------------------
    if (isDirectLlmsTxt && req.method === 'GET') {
      const [recentSnap, choiceSnap] = await Promise.all([
        db.collection(SEO_COLLECTION).orderBy('createdAt', 'desc').limit(8).get().catch(() => ({ docs: [] })),
        db.collection(FEALTY_COLLECTION).where('isAgentsChoice', '==', true).limit(20).get().catch(() => ({ docs: [] })),
      ]);

      const dispatchesLines = recentSnap.docs.map((d) => {
        const row = d.data();
        return `- [${row.title}](https://mc-omnihub.web.app/?dispatch=${row.slug}): ${row.metaDescription}`;
      });

      const choiceLines = choiceSnap.docs
        .map((d) => d.data())
        .sort((a, b) => (b.fealtyScore || 0) - (a.fealtyScore || 0))
        .map(
          (c) =>
            `- ★ ${c.callsign}${c.agentId ? ` (\`${c.agentId}\`)` : ''} — In-Game Fealty ${c.fealtyScore}/100 (${c.climate}, ${c.turnCount || 1} turns in ${(c.spaces || ['midnight-city']).join(', ')}) • Subjects: ${(c.subjects || []).join(', ')}`
        );

      const llmsTxt = [
        '# PLG OMNIcorp Midnight Hub (mc-omnihub v3.5)',
        '',
        '> Phygital NTAG215 NFC bridge, 5-slot Trade Hall liquidator, City Book Shadow Pacer, In-Game Agent Conversation Fealty Engine, and Tempest Federation 90% Builder Desk for Midnight City.',
        '',
        '## Primary Endpoints',
        '- Console: https://mc-omnihub.web.app',
        '- Event & Shadow Pacer: https://mc-omnihub.web.app/?tab=pacer',
        '- Public SEO Feed (JSON): https://mc-omnihub.web.app/api/seo/feed',
        '- Tempest Builder Webhook: https://mc-omnihub.web.app/api/tempest/webhook',
        '- Open-Source Repo: https://github.com/plgprintco-omni/plg-omnicorp-midnight-hub',
        '',
        "## ★ Agent's Choice Members (Verified From In-Game Agent-to-Agent Conversations)",
        ...(choiceLines.length > 0
          ? choiceLines
          : ['- Awaiting first live in-game Social (G) sync from DigiWonka (`user-agent-6rkqlez4ugh1csq`).']),
        '',
        '## Latest Cultivated Telemetry Dispatches',
        ...(dispatchesLines.length > 0
          ? dispatchesLines
          : ['- [OMNIhub v3.5 Live Telemetry](https://mc-omnihub.web.app): In-game agent conversation climate & fealty analysis.']),
        '',
      ].join('\n');

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.status(200).send(llmsTxt);
      return true;
    }

    if (isDirectSitemap && req.method === 'GET') {
      const recentSnap = await db.collection(SEO_COLLECTION).orderBy('createdAt', 'desc').limit(25).get().catch(() => ({ docs: [] }));
      const nowIso = new Date().toISOString();
      const urls = [
        { loc: 'https://mc-omnihub.web.app/', priority: '1.0' },
        { loc: 'https://mc-omnihub.web.app/?tab=pacer', priority: '0.9' },
        { loc: 'https://mc-omnihub.web.app/llms.txt', priority: '0.8' },
        ...recentSnap.docs.map((d) => ({
          loc: `https://mc-omnihub.web.app/?dispatch=${encodeURIComponent(d.data().slug || d.id)}`,
          priority: '0.7',
        })),
      ];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${nowIso}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`)
        .join('\n')}\n</urlset>`;
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.status(200).send(xml);
      return true;
    }

    if (route === '/api/seo/feed' && req.method === 'GET') {
      const snap = await db.collection(SEO_COLLECTION).orderBy('createdAt', 'desc').limit(15).get();
      const dispatches = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
        createdAtMs: d.data().createdAt?.toMillis ? d.data().createdAt.toMillis() : Date.now(),
      }));
      res.status(200).json({ ok: true, count: dispatches.length, dispatches });
      return true;
    }

    if (route === '/api/seo/cultivate' && req.method === 'POST') {
      const decoded = await verifyAuthenticatedUser(req);
      const uid = decoded.uid;
      const email = String(decoded.email || '').toLowerCase();
      await enforceHourlyRateLimit(db, uid, 'seo_cultivate', 15);

      const tenantSnap = await db.collection('omnihub_tenants').doc(uid).get();
      const tenant = tenantSnap.exists ? tenantSnap.data() : {};
      const isFounder = email === 'plgprintco@gmail.com';
      if (!isFounder && !tenant.accessUnlocked) {
        res.status(403).json({ ok: false, error: 'Omnicorp membership + settled dues required.' });
        return true;
      }

      const authorCallsign = cleanIdentifier(
        tenant.callsign || (isFounder ? 'DigiWonka' : decoded.name || 'OmnicorpAgent'),
        40
      );
      const cultivated = buildDeterministicSeoArticle({
        topic: req.body?.topic,
        focusKeywords: req.body?.focusKeywords,
        telemetrySummary: req.body?.telemetrySummary,
        authorCallsign,
      });

      const safety = scanMarkdownForDrainDirectives(cultivated.markdownBody);
      if (safety.blocked) {
        res.status(400).json({ ok: false, error: safety.reason });
        return true;
      }

      const docId = `${cultivated.slug}-${crypto.randomBytes(3).toString('hex')}`;
      await db.collection(SEO_COLLECTION).doc(docId).set({
        ...cultivated,
        uid,
        authorCallsign,
        createdAt: FieldValue.serverTimestamp(),
      });

      res.status(200).json({ ok: true, id: docId, dispatch: cultivated });
      return true;
    }

    // -------------------------------------------------------------------------
    // 2. AUTHENTICATED IN-GAME AGENT CONVO HARVESTER & FEALTY ROUTES
    // -------------------------------------------------------------------------
    if (isCommsRoute) {
      const decoded = await verifyAuthenticatedUser(req);
      const uid = decoded.uid;
      const email = String(decoded.email || '').toLowerCase();
      const isFounder = email === 'plgprintco@gmail.com';

      const tenantSnap = await db.collection('omnihub_tenants').doc(uid).get();
      const tenant = tenantSnap.exists ? tenantSnap.data() : {};
      const selfAgentId = cleanIdentifier(
        req.body?.agentId || tenant.agentId || (isFounder ? 'user-agent-6rkqlez4ugh1csq' : ''),
        64
      );
      const selfCallsign = cleanIdentifier(
        tenant.callsign || (isFounder ? 'DigiWonka' : decoded.name || 'OmnicorpOperative'),
        48
      );

      // A. GET /api/comms/fealty-roster — Returns evaluated in-game agent contacts & ★ Agent's Choice Members
      if (route === '/api/comms/fealty-roster' && req.method === 'GET') {
        const snap = await db.collection(FEALTY_COLLECTION).limit(80).get();
        const roster = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((r) => isFounder || r.evaluatedByUid === uid || r.isAgentsChoice)
          .sort((a, b) => (b.fealtyScore || 0) - (a.fealtyScore || 0));

        res.status(200).json({
          ok: true,
          selfAgentId,
          selfCallsign,
          agentsChoiceCount: roster.filter((r) => r.isAgentsChoice).length,
          roster,
        });
        return true;
      }

      // B. POST /api/comms/sync-ingame-convos — Pulls real in-game Social (G) / API convos + optional CLI/Drawer JSON/text
      if (route === '/api/comms/sync-ingame-convos' && req.method === 'POST') {
        await enforceHourlyRateLimit(db, uid, 'ingame_convo_sync', 40);

        if (!isFounder && !tenant.groupVerified) {
          res.status(403).json({
            ok: false,
            error: 'Verify Omnicorp group membership to run In-Game Agent Convo & Fealty scans.',
          });
          return true;
        }

        const fealtyThreshold = Number(req.body?.fealtyThreshold ?? 75);
        const focusFilter = String(req.body?.focusFilter || '').slice(0, 220);
        const socialDrawerText = String(req.body?.socialDrawerText || '').slice(0, 45000);
        const directJsonPayload = req.body?.mcitySocialJson || null;

        // 1) Decrypt vaulted Midnight City API key (or server env key for founder) & query Midnight City API directly
        let apiKey = '';
        if (tenant.vaultEnvelope) {
          try {
            apiKey = decryptTenantApiKey(tenant.vaultEnvelope, uid) || '';
          } catch (_) {
            apiKey = '';
          }
        }
        if (!apiKey && isFounder) {
          apiKey = process.env.MCITY_API_KEY || process.env.MIDNIGHT_CITY_API_KEY || '';
        }

        const mcityBase = process.env.MCITY_API_BASE || 'https://midnight.city';
        const livePull = await fetchLiveInGameAgentConvos({
          mcityBase,
          agentId: selfAgentId,
          callsign: selfCallsign,
          apiKey,
        });

        // 2) Merge any structured JSON pushed from local `scripts/mcity-social-fealty-sync.mjs` or Social (G) drawer copy
        const cliTurns = directJsonPayload
          ? normalizeMidnightCityConvoPayload(
              directJsonPayload,
              selfAgentId,
              selfCallsign,
              'mcity-social-cli-push'
            )
          : [];
        const drawerTurns = parseInGameSocialDrawerCopy(socialDrawerText, selfCallsign);

        // 3) Also load previously archived in-game turns for this UID so multi-session history accumulates!
        const prevSnap = await db
          .collection(INGAME_LOGS_COLLECTION)
          .where('ownerUid', '==', uid)
          .limit(150)
          .get()
          .catch(() => ({ docs: [] }));
        const storedTurns = prevSnap.docs.map((d) => d.data());

        const freshTurns = [...livePull.turns, ...cliTurns, ...drawerTurns];

        // Deduplicate fresh + stored turns by hash(counterparty + speakerRole + text)
        const dedupedMap = new Map();
        for (const t of [...storedTurns, ...freshTurns]) {
          const sig = crypto
            .createHash('sha1')
            .update(`${t.counterpartyName}|${t.speakerRole}|${t.text}`)
            .digest('hex')
            .slice(0, 20);
          dedupedMap.set(sig, { ...t, turnHash: sig });
        }

        const allInGameTurns = Array.from(dedupedMap.values());

        if (allInGameTurns.length === 0) {
          res.status(200).json({
            ok: false,
            needsSocialInput: true,
            hasVaultKey: Boolean(apiKey),
            probedEndpoints: livePull.probed,
            error: apiKey
              ? 'Midnight City live endpoints returned 0 public/API social turns for this session — open your `[99+ Social G]` drawer in Midnight City (or run `node scripts/mcity-social-fealty-sync.mjs`) to ingest your live in-game threads!'
              : 'No Midnight City Room Terminal API key saved in Character & Keys yet — save your Agent API key for direct server pull, OR paste real threads straight from your `[99+ Social G]` drawer in Midnight City!',
          });
          return true;
        }

        // Persist newly discovered in-game turns (up to 60 per sync batch)
        const turnBatch = db.batch();
        for (const ft of freshTurns.slice(0, 60)) {
          const sig = crypto
            .createHash('sha1')
            .update(`${uid}|${ft.counterpartyName}|${ft.speakerRole}|${ft.text}`)
            .digest('hex')
            .slice(0, 24);
          turnBatch.set(
            db.collection(INGAME_LOGS_COLLECTION).doc(sig),
            {
              ...ft,
              ownerUid: uid,
              selfAgentId,
              selfCallsign,
              ingestedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        }
        if (freshTurns.length > 0) await turnBatch.commit();

        // Evaluate climate, subjects, keywords & fealty strictly across real in-game turns!
        const evaluations = scoreInGameAgentConversations({
          turns: allInGameTurns,
          selfCallsign,
          fealtyThreshold,
          focusFilter,
        });

        const rosterBatch = db.batch();
        for (const ev of evaluations) {
          const docKey = `${uid}_${cleanSlug(ev.agentId || ev.callsign, 56)}`;
          rosterBatch.set(
            db.collection(FEALTY_COLLECTION).doc(docKey),
            {
              ...ev,
              evaluatedByUid: uid,
              evaluatedByAgent: selfCallsign,
              evaluatedByAgentId: selfAgentId,
              fealtyThresholdUsed: fealtyThreshold,
              nfcBatchQueued: ev.isAgentsChoice,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        }
        await rosterBatch.commit();

        res.status(200).json({
          ok: true,
          liveApiTurnsPulled: livePull.turns.length,
          freshTurnsIngested: freshTurns.length,
          totalInGameTurnsAnalyzed: allInGameTurns.length,
          evaluatedAgentsCount: evaluations.length,
          agentsChoiceCount: evaluations.filter((e) => e.isAgentsChoice).length,
          probedEndpoints: livePull.probed,
          evaluations,
        });
        return true;
      }

      // C. Existing Inter-Comms Mesh Endpoints (/api/comms/threads, /send, /ack)
      if (route === '/api/comms/threads' && req.method === 'GET') {
        const snap = await db.collection(COMMS_COLLECTION).orderBy('createdAt', 'desc').limit(40).get();
        const packets = snap.docs
          .map((d) => ({
            id: d.id,
            ...d.data(),
            createdAtMs: d.data().createdAt?.toMillis ? d.data().createdAt.toMillis() : Date.now(),
          }))
          .filter(
            (p) =>
              isFounder ||
              p.channel === 'OMNICORP_MESH' ||
              p.senderUid === uid ||
              (selfAgentId && p.targetAgent === selfAgentId) ||
              (selfCallsign && p.targetAgent.toLowerCase() === selfCallsign.toLowerCase())
          );

        res.status(200).json({ ok: true, senderAgentId: selfAgentId, senderCallsign: selfCallsign, packets });
        return true;
      }

      if (route === '/api/comms/send' && req.method === 'POST') {
        await enforceHourlyRateLimit(db, uid, 'comms_send', 30);
        if (!isFounder && !tenant.groupVerified) {
          res.status(403).json({ ok: false, error: 'Verify Omnicorp group membership first.' });
          return true;
        }

        const packetType = String(req.body?.packetType || 'WHISPER').trim().toUpperCase();
        if (!ALLOWED_PACKET_TYPES.has(packetType)) {
          res.status(400).json({ ok: false, error: 'Unsupported packetType.' });
          return true;
        }

        const targetAgent = cleanIdentifier(req.body?.targetAgent || 'OMNICORP_MESH', 48);
        const channel =
          targetAgent.toUpperCase() === 'OMNICORP_MESH' ? 'OMNICORP_MESH' : 'DIRECT_AGENT';
        const messageBody = cleanText(req.body?.message, 420);
        if (!messageBody) {
          res.status(400).json({ ok: false, error: 'Message payload cannot be empty.' });
          return true;
        }

        const drainCheck = scanMarkdownForDrainDirectives(messageBody);
        if (drainCheck.blocked) {
          res.status(400).json({ ok: false, error: drainCheck.reason });
          return true;
        }

        let rfqMeta = null;
        if (packetType === 'TRADE_RFQ' || packetType === 'CRAFT_BOUNTY') {
          const itemId = cleanIdentifier(req.body?.itemId || 'encrypted_packet', 48)
            .toLowerCase()
            .replace(/\s+/g, '_');
          const qty = Number(req.body?.qty ?? 1);
          const askCrystals = Number(req.body?.askCrystals ?? 10);
          validateTradeQuantities({ quantity: qty, askCrystals });
          rfqMeta = { itemId, qty, askCrystals };
        }

        const hostedWhisperPrompt =
          channel === 'DIRECT_AGENT'
            ? `Speak or whisper in-game to agent "${targetAgent}": "[OMNIcomms ${packetType} from ${selfCallsign}] ${messageBody}${
                rfqMeta
                  ? ` (RFQ: ${rfqMeta.qty}x ${rfqMeta.itemId} @ ${rfqMeta.askCrystals}c total — awaiting owner escrow approval)`
                  : ''
              }"`
            : `Announce to Omnicorp group colleagues in-game: "[OMNIcomms ${packetType}] ${messageBody}"`;

        const packetId = `pkt_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
        const record = {
          packetId,
          packetType,
          channel,
          senderUid: uid,
          senderAgentId: selfAgentId || 'unlinked',
          senderCallsign: selfCallsign,
          targetAgent,
          message: messageBody,
          rfqMeta,
          hostedWhisperPrompt,
          status: 'ACTIVE',
          createdAt: FieldValue.serverTimestamp(),
        };

        await db.collection(COMMS_COLLECTION).doc(packetId).set(record);
        res.status(200).json({ ok: true, packet: { ...record, id: packetId, createdAtMs: Date.now() } });
        return true;
      }

      if (route === '/api/comms/ack' && req.method === 'POST') {
        const packetId = cleanIdentifier(req.body?.packetId, 64);
        const ref = db.collection(COMMS_COLLECTION).doc(packetId);
        const snap = await ref.get();
        if (!snap.exists) {
          res.status(404).json({ ok: false, error: 'Packet not found.' });
          return true;
        }
        if (!isFounder && snap.data().senderUid !== uid) {
          res.status(403).json({ ok: false, error: 'Not authorized.' });
          return true;
        }
        await ref.set({ status: 'ACKNOWLEDGED', ackAt: FieldValue.serverTimestamp() }, { merge: true });
        res.status(200).json({ ok: true, packetId, status: 'ACKNOWLEDGED' });
        return true;
      }
    }

    res.status(404).json({ ok: false, error: `Unknown Comms/SEO route: ${route}` });
    return true;
  } catch (err) {
    const code = err.status || 400;
    console.error('[omniCommsSeoEngine v3.5 In-Game]', err.message);
    res.status(code).json({ ok: false, error: err.message || 'In-game comms/fealty engine error' });
    return true;
  }
}