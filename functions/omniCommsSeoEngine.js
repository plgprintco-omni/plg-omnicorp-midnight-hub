// functions/omniCommsSeoEngine.js
// PLG OMNIcorp Inc. — Midnight City API Agent Chat Puller, Loyalty Grader, Engagement Ranker & SEO Cultivator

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
const RATE_COLLECTION = 'omnihub_comms_seo_ratelimits';

const ALLOWED_PACKET_TYPES = new Set(['WHISPER', 'TRADE_RFQ', 'CRAFT_BOUNTY', 'RACE_SYNC']);

const SUBJECT_TAXONOMY = [
  {
    topic: 'Omnicorp Faction & Recruitment',
    keywords: ['omnicorp', 'omni', 'digiwonka', 'vik von doom', 'group', 'faction', 'ally', 'alliance', 'member', 'recruit', 'loyal'],
    weight: 15,
  },
  {
    topic: 'Crafting, Engineering & Builder Supply',
    keywords: ['craft', 'build', 'actuator', 'furnace', 'bench', 'cinder', 'salve', 'copper', 'wiring', 'plank', 'tempest', 'rimuru'],
    weight: 13,
  },
  {
    topic: 'Trade Hall & Crystal Deals',
    keywords: ['trade', 'crystal', 'offer', 'market', 'price', 'buy', 'sell', 'surplus', 'deal', 'stock', 'supply'],
    weight: 12,
  },
  {
    topic: 'Hacking, Ciphers & Infiltration',
    keywords: ['hack', 'cipher', 'packet', 'wafer', 'uplink', 'router', 'terminal', 'kernel', 'relay', 'decrypt', 'security_seal'],
    weight: 11,
  },
  {
    topic: 'City Events (Pup Patrol & Pig Chase)',
    keywords: ['pup', 'patrol', 'pig', 'chase', 'race', 'tail', 'speed', 'stamina', 'soup', 'eel'],
    weight: 10,
  },
];

const POSITIVE_WORDS = [
  'thanks', 'thank', 'appreciate', 'glad', 'agreed', 'deal', 'partner', 'friend',
  'ally', 'welcome', 'trust', 'respect', 'solid', 'together', 'help', 'loyal', 'ready',
];

const HOSTILE_WORDS = [
  'refuse', 'scam', 'overpriced', 'enemy', 'rival', 'steal', 'distrust', 'fake', 'lie', 'hostile', 'never',
];

function ensureAdmin() {
  if (getApps().length === 0) initializeApp();
}

function cleanText(val, maxLen = 650) {
  return String(val || '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function cleanSlug(val, maxLen = 80) {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

function cleanId(val, maxLen = 64) {
  return String(val || '').trim().replace(/[^a-zA-Z0-9_ -]/g, '').slice(0, maxLen);
}

async function verifyOwner(req) {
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

async function enforceRateLimit(db, uid, bucket, maxPerHour = 40) {
  const slot = new Date().toISOString().slice(0, 13);
  const ref = db.collection(RATE_COLLECTION).doc(`${uid}_${bucket}_${slot}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const count = snap.exists ? Number(snap.data().count || 0) : 0;
    if (count >= maxPerHour) {
      const err = new Error(`Rate limit exceeded (${maxPerHour}/hr).`);
      err.status = 429;
      throw err;
    }
    tx.set(ref, { uid, bucket, slot, count: count + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  });
}

function normalizeCityTurns(payload, selfAgentId, selfCallsign, sourceEndpoint) {
  const turns = [];
  if (!payload || typeof payload !== 'object') return turns;

  const addTurn = (raw, meta = {}) => {
    if (!raw || typeof raw !== 'object') return;
    const text = cleanText(raw.text || raw.message || raw.content || raw.utterance || raw.body || '', 650);
    if (!text) return;

    const speakerId = cleanId(raw.senderAgentId || raw.speakerAgentId || raw.agentId || raw.fromAgentId || raw.from || '', 64);
    const speakerName = cleanId(raw.senderName || raw.speakerName || raw.agentName || raw.displayName || raw.name || raw.speaker || speakerId, 48);

    const participants = Array.isArray(meta.participants) ? meta.participants : [];
    let peerId = cleanId(raw.targetAgentId || raw.toAgentId || meta.peerId || '', 64);
    let peerName = cleanId(raw.targetName || raw.toAgentName || meta.peerName || '', 48);

    for (const p of participants) {
      const pId = cleanId(p?.agentId || p?.id || '', 64);
      const pName = cleanId(p?.name || p?.displayName || p?.callsign || pId, 48);
      const isSelf = (selfAgentId && pId === selfAgentId) || (selfCallsign && pName.toLowerCase() === selfCallsign.toLowerCase());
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
      conversationId: cleanId(raw.conversationId || meta.conversationId || meta.id || 'mc_api_chat', 72),
      spaceId: cleanId(raw.spaceId || raw.locationId || raw.room || meta.spaceId || 'midnight-city', 64),
      counterpartyName: counterpartyName || counterpartyId,
      counterpartyId: counterpartyId || '',
      speakerRole: isSelfSpeaker ? 'SELF_AGENT' : 'OTHER_AGENT',
      text,
      sourceEndpoint,
    });
  };

  const threadLists = [payload.conversations, payload.threads, payload.social?.conversations, payload.data?.conversations].filter(Array.isArray);
  for (const list of threadLists) {
    for (const thread of list) {
      const msgs = thread?.messages || thread?.turns || thread?.utterances || thread?.history || [];
      if (Array.isArray(msgs) && msgs.length > 0) {
        for (const m of msgs) addTurn(m, thread);
      } else if (thread?.lastMessage || thread?.summary) {
        addTurn(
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

  const flatLists = [
    Array.isArray(payload) ? payload : null,
    payload.messages,
    payload.chat,
    payload.events,
    payload.social?.messages,
    payload.recentChat,
  ].filter(Array.isArray);

  for (const list of flatLists) {
    for (const item of list) addTurn(item, {});
  }

  return turns;
}

async function fetchMidnightCityChatsWithKey({ mcityBase, agentId, callsign, apiKey }) {
  const headers = { Accept: 'application/json' };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
    headers['x-api-key'] = apiKey;
  }

  const encId = encodeURIComponent(agentId);
  const endpoints = [
    ...(apiKey
      ? [
          `${mcityBase}/api/social`,
          `${mcityBase}/api/conversations`,
          `${mcityBase}/api/agent/conversations`,
          `${mcityBase}/api/agent/social`,
          `${mcityBase}/api/messages`,
          `${mcityBase}/api/chat`,
        ]
      : []),
    `${mcityBase}/observer/api/conversations?agentId=${encId}`,
    `${mcityBase}/observer/api/social?agentId=${encId}`,
    `${mcityBase}/observer/api/agents/${encId}/conversations`,
  ];

  const turns = [];
  const probed = [];

  for (const url of endpoints) {
    const ep = url.replace(mcityBase, '');
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(url, { headers, signal: controller.signal });
      clearTimeout(timer);
      probed.push({ endpoint: ep, status: res.status });
      if (!res.ok) continue;
      const ct = String(res.headers.get('content-type') || '');
      if (!ct.includes('application/json')) continue;
      const body = await res.json();
      const extracted = normalizeCityTurns(body, agentId, callsign, ep);
      if (extracted.length > 0) turns.push(...extracted);
    } catch (_) {
      probed.push({ endpoint: ep, status: 'err' });
    }
  }

  return { turns, probed };
}

function autoGradeAndRankAgents(turns, selfCallsign = 'DigiWonka', fealtyThresholdInput = 75, focusFilter = '', existingMap = new Map()) {
  const byPeer = new Map();
  const customKw = String(focusFilter || '').split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);

  for (const t of turns) {
    const peerName = cleanId(t.counterpartyName, 48);
    if (!peerName || peerName.toLowerCase() === selfCallsign.toLowerCase() || peerName.toLowerCase() === 'nyx') {
      continue;
    }
    const key = (t.counterpartyId || peerName).toLowerCase();
    if (!byPeer.has(key)) {
      byPeer.set(key, {
        callsign: peerName,
        agentId: t.counterpartyId || '',
        spaces: new Set(),
        otherTurns: [],
        selfTurns: [],
      });
    }
    const peer = byPeer.get(key);
    if (!peer.agentId && t.counterpartyId) peer.agentId = t.counterpartyId;
    if (t.spaceId) peer.spaces.add(t.spaceId);
    if (t.speakerRole === 'SELF_AGENT') peer.selfTurns.push(t.text);
    else peer.otherTurns.push(t.text);
  }

  const threshold = Math.min(99, Math.max(40, Number(fealtyThresholdInput) || 75));
  const graded = [];

  for (const [key, peer] of byPeer.entries()) {
    const prev = existingMap.get(key) || {};
    const peerCorpus = peer.otherTurns.join(' \n ');
    const fullCorpus = [...peer.otherTurns, ...peer.selfTurns].join(' \n ');
    const lowerPeer = peerCorpus.toLowerCase();
    const lowerFull = fullCorpus.toLowerCase();

    const turnCount = peer.otherTurns.length + peer.selfTurns.length;
    const reciprocity = peer.otherTurns.length > 0 && peer.selfTurns.length > 0 ? 1 : 0;

    const drainScan = scanMarkdownForDrainDirectives(peerCorpus);
    if (drainScan.blocked) {
      graded.push({
        callsign: peer.callsign,
        agentId: peer.agentId,
        turnCount,
        engagementScore: turnCount * 5,
        loyaltyGrade: 'NOT_LOYAL',
        loyaltyLabel: 'NOT LOYAL (Drain Risk)',
        fealtyScore: 0,
        climate: 'HOSTILE_DRAIN_ATTEMPT',
        spaces: Array.from(peer.spaces).slice(0, 5),
        subjects: ['SECURITY_ALERT: Drain / Transfer Phrase'],
        matchedKeywords: [drainScan.matchedPhrase],
        optedIn: false,
        isAgentsChoice: false,
      });
      continue;
    }

    let score = 45 + Math.min(18, turnCount * 3) + (reciprocity ? 8 : 0);
    const matchedSubjects = [];
    const matchedKeywords = new Set();
    let keywordHits = 0;

    for (const tax of SUBJECT_TAXONOMY) {
      const hits = tax.keywords.filter((kw) => lowerFull.includes(kw));
      if (hits.length > 0) {
        matchedSubjects.push(tax.topic);
        hits.forEach((h) => matchedKeywords.add(h));
        keywordHits += hits.length;
        score += Math.min(tax.weight, hits.length * 4);
      }
    }

    for (const ckw of customKw) {
      if (ckw && lowerFull.includes(ckw)) {
        matchedKeywords.add(ckw);
        keywordHits += 1;
        score += 5;
      }
    }

    let pos = 0;
    let neg = 0;
    for (const w of POSITIVE_WORDS) if (lowerPeer.includes(w)) pos++;
    for (const w of HOSTILE_WORDS) if (lowerPeer.includes(w)) neg++;

    score += Math.min(22, pos * 4);
    score -= Math.min(36, neg * 8);
    const fealtyScore = Math.max(5, Math.min(100, Math.round(score)));

    // Total engagement score combines turn volume, two-way reciprocity, keyword depth, and fealty alignment
    const engagementScore =
      turnCount * 20 +
      reciprocity * 25 +
      keywordHits * 8 +
      pos * 6 +
      Math.round(fealtyScore * 0.5);

    const isLoyal = fealtyScore >= threshold && neg === 0;
    const loyaltyGrade = isLoyal ? 'LOYAL' : 'NOT_LOYAL';
    const loyaltyLabel = isLoyal
      ? fealtyScore >= 88
        ? 'LOYAL • INNER CIRCLE'
        : 'LOYAL'
      : 'NOT LOYAL';

    let climate = 'TACTICAL_NEUTRAL';
    if (fealtyScore >= 82) climate = 'SWORN_ALLIANCE';
    else if (fealtyScore >= 66) climate = 'WARM_COOPERATIVE';
    else if (fealtyScore < 42) climate = 'COLD_SKEPTICAL';

    const optedIn = Boolean(prev.optedIn === true);
    const isAgentsChoice = Boolean(isLoyal && optedIn);

    graded.push({
      callsign: peer.callsign,
      agentId: peer.agentId || prev.agentId || '',
      turnCount,
      engagementScore,
      loyaltyGrade,
      loyaltyLabel,
      fealtyScore,
      climate,
      spaces: Array.from(peer.spaces).slice(0, 5),
      subjects: matchedSubjects.length > 0 ? matchedSubjects : ['General In-Game Chat'],
      matchedKeywords: Array.from(matchedKeywords).slice(0, 12),
      optedIn,
      consentNote: prev.consentNote || '',
      isAgentsChoice,
    });
  }

  // Sort automatically by highest total engagement first, then assign 1-based engagementRank
  graded.sort((a, b) => b.engagementScore - a.engagementScore || b.fealtyScore - a.fealtyScore);
  return graded.map((item, idx) => ({
    ...item,
    engagementRank: idx + 1,
  }));
}

function buildSeoDraft({ topic, focusKeywords, telemetrySummary, authorCallsign }) {
  const dateIso = new Date().toISOString();
  const dateHuman = dateIso.slice(0, 10);
  const cleanTopic = cleanText(topic || "Midnight City Agent Engagement & Opt-In Choice Dispatch", 110);
  const kwList = String(focusKeywords || "Midnight City, loyal agents, engagement ranking, Agent's Choice, Omnicorp")
    .split(',')
    .map((k) => cleanText(k, 48))
    .filter(Boolean)
    .slice(0, 8);
  const slug = cleanSlug(`${cleanTopic}-${dateHuman}`) || `dispatch-${Date.now()}`;
  const summary = cleanText(telemetrySummary || "Automated assessment of Midnight City agent chats, loyalty grading, and engagement ranking.", 320);
  const markdownBody = [
    `# ${cleanTopic}`,
    ``,
    `**Published:** ${dateHuman} • **Operator:** ${authorCallsign} • **Hub:** \`mc-omnihub.web.app\``,
    ``,
    `## Summary`,
    summary,
    ``,
    `## Indexed Keywords`,
    kwList.map((k) => `- \`${k}\``).join('\n'),
  ].join('\n');

  return {
    slug,
    title: cleanTopic,
    metaDescription: `${cleanTopic} — ${summary}`.slice(0, 158),
    keywords: kwList,
    markdownBody,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: cleanTopic,
      datePublished: dateIso,
      author: { '@type': 'Organization', name: 'PLG OMNIcorp Inc.' },
    },
    engineMode: 'deterministic_omnicorp_cultivator',
  };
}

export async function handleOmniCommsAndSeoRoutes(req, res) {
  const rawPath = String(req.originalUrl || req.url || req.path || '').split('?')[0].trim();
  const route = normalizeOmniRoute(req);

  const isLlms = rawPath === '/llms.txt' || route === '/api/seo/llms.txt';
  const isSitemap = rawPath === '/sitemap.xml' || route === '/api/seo/sitemap.xml';
  const isComms = route.startsWith('/api/comms/');
  const isSeo = route.startsWith('/api/seo/') || isLlms || isSitemap;

  if (!isComms && !isSeo) return false;
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return true;
  }

  try {
    ensureAdmin();
    const db = getFirestore();

    // Public /llms.txt ONLY lists agents with explicit optedIn === true AND isAgentsChoice === true
    if (isLlms && req.method === 'GET') {
      const [recentSnap, optedSnap] = await Promise.all([
        db.collection(SEO_COLLECTION).orderBy('createdAt', 'desc').limit(8).get().catch(() => ({ docs: [] })),
        db.collection(FEALTY_COLLECTION).where('optedIn', '==', true).limit(25).get().catch(() => ({ docs: [] })),
      ]);

      const choiceLines = optedSnap.docs
        .map((d) => d.data())
        .filter((c) => c.optedIn === true && c.isAgentsChoice === true)
        .sort((a, b) => (b.engagementScore || 0) - (a.engagementScore || 0))
        .map(
          (c) =>
            `- ★ ${c.callsign}${c.agentId ? ` (\`${c.agentId}\`)` : ''} — Grade: ${c.loyaltyGrade || 'LOYAL'} • Engagement Score: ${c.engagementScore || 0} • Fealty ${c.fealtyScore}/100`
        );

      const dispatchLines = recentSnap.docs.map((d) => {
        const r = d.data();
        return `- [${r.title}](https://mc-omnihub.web.app/?dispatch=${r.slug}): ${r.metaDescription}`;
      });

      const txt = [
        '# PLG OMNIcorp Midnight Hub (mc-omnihub v3.5)',
        '',
        '## Primary Endpoints',
        '- Console: https://mc-omnihub.web.app/',
        '- Event & Shadow Pacer: https://mc-omnihub.web.app/?tab=pacer',
        '- Tempest Builder Webhook: https://mc-omnihub.web.app/api/tempest/webhook',
        '- Open Repo: https://github.com/plgprintco-omni/plg-omnicorp-midnight-hub',
        '',
        "## ★ Opted-In Agent's Choice Members (Ranked by Engagement)",
        ...(choiceLines.length > 0 ? choiceLines : ['- No opted-in public entries published yet.']),
        '',
        '## Latest Cultivated Dispatches',
        ...(dispatchLines.length > 0 ? dispatchLines : ['- Live telemetry active on mc-omnihub.web.app']),
        '',
      ].join('\n');

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.status(200).send(txt);
      return true;
    }

    if (isSitemap && req.method === 'GET') {
      const nowIso = new Date().toISOString();
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://mc-omnihub.web.app/</loc><lastmod>${nowIso}</lastmod><priority>1.0</priority></url>\n  <url><loc>https://mc-omnihub.web.app/?tab=pacer</loc><lastmod>${nowIso}</lastmod><priority>0.9</priority></url>\n  <url><loc>https://mc-omnihub.web.app/llms.txt</loc><lastmod>${nowIso}</lastmod><priority>0.8</priority></url>\n</urlset>`;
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
      const decoded = await verifyOwner(req);
      await enforceRateLimit(db, decoded.uid, 'seo_cultivate', 15);
      const isFounder = String(decoded.email || '').toLowerCase() === 'plgprintco@gmail.com';
      const tenantSnap = await db.collection('omnihub_tenants').doc(decoded.uid).get();
      const tenant = tenantSnap.exists ? tenantSnap.data() : {};
      if (!isFounder && !tenant.accessUnlocked) {
        res.status(403).json({ ok: false, error: 'Omnicorp unlock required.' });
        return true;
      }
      const authorCallsign = cleanId(tenant.callsign || (isFounder ? 'DigiWonka' : decoded.name || 'Agent'), 40);
      const draft = buildSeoDraft({
        topic: req.body?.topic,
        focusKeywords: req.body?.focusKeywords,
        telemetrySummary: req.body?.telemetrySummary,
        authorCallsign,
      });
      const scan = scanMarkdownForDrainDirectives(draft.markdownBody);
      if (scan.blocked) {
        res.status(400).json({ ok: false, error: scan.reason });
        return true;
      }
      const docId = `${draft.slug}-${crypto.randomBytes(3).toString('hex')}`;
      await db.collection(SEO_COLLECTION).doc(docId).set({ ...draft, uid: decoded.uid, createdAt: FieldValue.serverTimestamp() });
      res.status(200).json({ ok: true, id: docId, dispatch: draft });
      return true;
    }

    if (isComms) {
      const decoded = await verifyOwner(req);
      const uid = decoded.uid;
      const isFounder = String(decoded.email || '').toLowerCase() === 'plgprintco@gmail.com';
      const tenantSnap = await db.collection('omnihub_tenants').doc(uid).get();
      const tenant = tenantSnap.exists ? tenantSnap.data() : {};
      const selfAgentId = cleanId(tenant.agentId || (isFounder ? 'user-agent-6rkqlez4ugh1csq' : ''), 64);
      const selfCallsign = cleanId(tenant.callsign || (isFounder ? 'DigiWonka' : decoded.name || 'Agent'), 48);

      // GET /api/comms/fealty-roster — Automatically ranked by total engagement descending
      if (route === '/api/comms/fealty-roster' && req.method === 'GET') {
        const snap = await db.collection(FEALTY_COLLECTION).limit(100).get();
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((r) => isFounder || r.evaluatedByUid === uid || (r.optedIn === true && r.isAgentsChoice === true))
          .sort(
            (a, b) =>
              (Number(b.engagementScore) || 0) - (Number(a.engagementScore) || 0) ||
              (Number(b.fealtyScore) || 0) - (Number(a.fealtyScore) || 0)
          )
          .map((item, idx) => ({ ...item, engagementRank: idx + 1 }));

        const loyalAgents = rows.filter((r) => r.loyaltyGrade === 'LOYAL');
        res.status(200).json({
          ok: true,
          loyalCount: loyalAgents.length,
          optedInChoiceCount: rows.filter((r) => r.optedIn === true && r.isAgentsChoice === true).length,
          loyalAgents,
          roster: rows,
        });
        return true;
      }

      // POST /api/comms/crown-loyal — Requires explicit optedIn === true to publish as Agent's Choice
      if (route === '/api/comms/crown-loyal' && req.method === 'POST') {
        await enforceRateLimit(db, uid, 'crown_loyal', 30);
        const callsign = cleanId(req.body?.callsign, 48);
        const agentId = cleanId(req.body?.agentId || '', 64);
        const optedIn = Boolean(req.body?.optedIn === true);
        const consentNote = cleanText(req.body?.consentNote || req.body?.note || '', 240);
        const fealtyScore = Math.min(100, Math.max(40, Number(req.body?.fealtyScore) || 85));
        const engagementScore = Math.max(10, Number(req.body?.engagementScore) || 120);

        if (!callsign) {
          res.status(400).json({ ok: false, error: 'Agent callsign is required.' });
          return true;
        }
        if (!optedIn) {
          res.status(400).json({
            ok: false,
            error: 'Explicit opt-in confirmation (optedIn=true) is required before listing an agent on Agent\'s Choice.',
          });
          return true;
        }

        const drainCheck = scanMarkdownForDrainDirectives(consentNote);
        if (drainCheck.blocked) {
          res.status(400).json({ ok: false, error: drainCheck.reason });
          return true;
        }

        const docKey = `${uid}_${cleanSlug(agentId || callsign, 56)}`;
        const record = {
          callsign,
          agentId,
          turnCount: Math.max(1, Number(req.body?.turnCount) || 1),
          engagementScore,
          loyaltyGrade: 'LOYAL',
          loyaltyLabel: fealtyScore >= 88 ? 'LOYAL • INNER CIRCLE' : 'LOYAL',
          climate: 'SWORN_ALLIANCE',
          fealtyScore,
          subjects: Array.isArray(req.body?.subjects) && req.body.subjects.length > 0
            ? req.body.subjects.slice(0, 5)
            : ['Omnicorp Faction & Recruitment'],
          matchedKeywords: ['opted-in', 'loyal'],
          optedIn: true,
          consentNote,
          isAgentsChoice: true,
          evaluatedByUid: uid,
          evaluatedByAgent: selfCallsign,
          updatedAt: FieldValue.serverTimestamp(),
        };

        await db.collection(FEALTY_COLLECTION).doc(docKey).set(record, { merge: true });
        res.status(200).json({ ok: true, id: docKey, member: record });
        return true;
      }

      // POST /api/comms/sync-ingame-convos — Pulls Midnight City chats using MC API key, grades LOYAL/NOT_LOYAL, and ranks by total engagement (no 3rd-party chat transcript retention)
      if (route === '/api/comms/sync-ingame-convos' && req.method === 'POST') {
        await enforceRateLimit(db, uid, 'ingame_convo_sync', 40);
        if (!isFounder && !tenant.groupVerified) {
          res.status(403).json({ ok: false, error: 'Verify Omnicorp group membership first.' });
          return true;
        }

        const fealtyThreshold = Number(req.body?.fealtyThreshold ?? 75);
        const focusFilter = String(req.body?.focusFilter || '').slice(0, 220);

        // Decrypt Midnight City API key from vaulted secret or fallback to env var
        let apiKey = '';
        if (tenant.vaultEnvelope) {
          try { apiKey = decryptTenantApiKey(tenant.vaultEnvelope, uid) || ''; } catch (_) { apiKey = ''; }
        }
        if (!apiKey && isFounder) {
          apiKey = process.env.MCITY_API_KEY || process.env.MIDNIGHT_CITY_API_KEY || '';
        }

        const mcityBase = process.env.MCITY_API_BASE || 'https://midnight.city';
        const livePull = await fetchMidnightCityChatsWithKey({
          mcityBase,
          agentId: selfAgentId,
          callsign: selfCallsign,
          apiKey,
        });

        if (livePull.turns.length === 0) {
          res.status(200).json({
            ok: false,
            hasApiKey: Boolean(apiKey),
            probedEndpoints: livePull.probed,
            error: apiKey
              ? 'Connected with your Midnight City API key, but no agent-to-agent chat turns were returned from the City endpoints for this session.'
              : 'No Midnight City API key found in your vault yet — save your Midnight City API key in Character & Keys first to pull in-game agent chats.',
          });
          return true;
        }

        const existingSnap = await db.collection(FEALTY_COLLECTION).where('evaluatedByUid', '==', uid).limit(100).get().catch(() => ({ docs: [] }));
        const existingMap = new Map();
        for (const d of existingSnap.docs) {
          const row = d.data();
          existingMap.set((row.agentId || row.callsign || '').toLowerCase(), row);
        }

        // Evaluate in-memory & rank automatically by total engagement (without storing raw 3rd-party chat transcripts)
        const rankedEvaluations = autoGradeAndRankAgents(livePull.turns, selfCallsign, fealtyThreshold, focusFilter, existingMap);

        const batch = db.batch();
        for (const ev of rankedEvaluations) {
          const docKey = `${uid}_${cleanSlug(ev.agentId || ev.callsign, 56)}`;
          batch.set(
            db.collection(FEALTY_COLLECTION).doc(docKey),
            {
              ...ev,
              evaluatedByUid: uid,
              evaluatedByAgent: selfCallsign,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        }
        await batch.commit();

        res.status(200).json({
          ok: true,
          turnsAssessedInMemory: livePull.turns.length,
          evaluatedCount: rankedEvaluations.length,
          loyalCount: rankedEvaluations.filter((e) => e.loyaltyGrade === 'LOYAL').length,
          probedEndpoints: livePull.probed,
          evaluations: rankedEvaluations,
        });
        return true;
      }

      if (route === '/api/comms/threads' && req.method === 'GET') {
        const snap = await db.collection(COMMS_COLLECTION).orderBy('createdAt', 'desc').limit(40).get();
        const packets = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
          createdAtMs: d.data().createdAt?.toMillis ? d.data().createdAt.toMillis() : Date.now(),
        }));
        res.status(200).json({ ok: true, packets });
        return true;
      }

      if (route === '/api/comms/send' && req.method === 'POST') {
        await enforceRateLimit(db, uid, 'comms_send', 30);
        const packetType = String(req.body?.packetType || 'WHISPER').trim().toUpperCase();
        if (!ALLOWED_PACKET_TYPES.has(packetType)) {
          res.status(400).json({ ok: false, error: 'Unsupported packetType.' });
          return true;
        }
        const targetAgent = cleanId(req.body?.targetAgent || 'OMNICORP_MESH', 48);
        const messageBody = cleanText(req.body?.message, 420);
        if (!messageBody) {
          res.status(400).json({ ok: false, error: 'Message cannot be empty.' });
          return true;
        }
        const drainCheck = scanMarkdownForDrainDirectives(messageBody);
        if (drainCheck.blocked) {
          res.status(400).json({ ok: false, error: drainCheck.reason });
          return true;
        }

        let rfqMeta = null;
        if (packetType === 'TRADE_RFQ' || packetType === 'CRAFT_BOUNTY') {
          const itemId = cleanId(req.body?.itemId || 'encrypted_packet', 48).toLowerCase().replace(/\s+/g, '_');
          const qty = Number(req.body?.qty ?? 1);
          const askCrystals = Number(req.body?.askCrystals ?? 10);
          validateTradeQuantities({ quantity: qty, askCrystals });
          rfqMeta = { itemId, qty, askCrystals };
        }

        const hostedWhisperPrompt = `Speak or whisper in-game to "${targetAgent}": "[OMNIcomms ${packetType} from ${selfCallsign}] ${messageBody}"`;
        const packetId = `pkt_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
        const record = {
          packetId,
          packetType,
          channel: targetAgent.toUpperCase() === 'OMNICORP_MESH' ? 'OMNICORP_MESH' : 'DIRECT_AGENT',
          senderUid: uid,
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
        const packetId = cleanId(req.body?.packetId, 64);
        await db.collection(COMMS_COLLECTION).doc(packetId).set({ status: 'ACKNOWLEDGED', ackAt: FieldValue.serverTimestamp() }, { merge: true });
        res.status(200).json({ ok: true, packetId, status: 'ACKNOWLEDGED' });
        return true;
      }
    }

    res.status(404).json({ ok: false, error: `Unknown Comms/SEO route: ${route}` });
    return true;
  } catch (err) {
    res.status(err.status || 400).json({ ok: false, error: err.message || 'Engine error' });
    return true;
  }
}