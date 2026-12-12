// functions/omniCommsSeoEngine.js
// PLG OMNIcorp Inc. — v3.5 In-Game Agent Convo Fealty, Loyal Agent's Choice Roster & SEO Cultivator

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

function parseSocialTurns(rawText, selfCallsign = 'DigiWonka') {
  const turns = [];
  if (!rawText || !String(rawText).trim()) return turns;
  let activeSpeaker = '';
  let activeSpace = 'in-game-social';

  for (const raw of String(rawText).split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const spaceHit = trimmed.match(/^(?:in|@|Space:|Location:)\s+([A-Za-z0-9_ -]{3,48})$/i);
    if (spaceHit) {
      activeSpace = cleanId(spaceHit[1], 48);
      continue;
    }

    const socialHeader = trimmed.match(
      /^([A-Za-z0-9_ -]{2,38})(?:\s*\((user-agent-[a-z0-9]+)\))?\s*·\s*(?:\d{1,2}:\d{2}\s*(?:AM|PM)?|\d+[smhd]\s*ago|just now)$/i
    );
    if (socialHeader) {
      activeSpeaker = socialHeader[1].trim();
      continue;
    }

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
        sourceEndpoint: 'midnight.city/social-G-drawer',
      });
      if (!isSelf) activeSpeaker = spk;
      continue;
    }

    if (activeSpeaker && activeSpeaker.toLowerCase() !== selfCallsign.toLowerCase()) {
      turns.push({
        conversationId: 'social_g_drawer',
        spaceId: activeSpace,
        counterpartyName: activeSpeaker,
        counterpartyId: (trimmed.match(/user-agent-[a-z0-9]+/i) || [''])[0],
        speakerRole: 'OTHER_AGENT',
        speakerName: activeSpeaker,
        text: cleanText(trimmed, 650),
        sourceEndpoint: 'midnight.city/social-G-drawer',
      });
    }
  }
  return turns;
}

function scoreTurns(turns, selfCallsign = 'DigiWonka', thresholdInput = 75, focusFilter = '') {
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

  const threshold = Math.min(99, Math.max(40, Number(thresholdInput) || 75));
  const list = [];

  for (const [, peer] of byPeer.entries()) {
    const peerCorpus = peer.otherTurns.join(' \n ');
    const fullCorpus = [...peer.otherTurns, ...peer.selfTurns].join(' \n ');
    const lowerPeer = peerCorpus.toLowerCase();
    const lowerFull = fullCorpus.toLowerCase();

    const drainScan = scanMarkdownForDrainDirectives(peerCorpus);
    if (drainScan.blocked) {
      list.push({
        callsign: peer.callsign,
        agentId: peer.agentId,
        turnCount: peer.otherTurns.length + peer.selfTurns.length,
        spaces: Array.from(peer.spaces).slice(0, 5),
        subjects: ['SECURITY_ALERT: Drain / Transfer Phrase'],
        matchedKeywords: [drainScan.matchedPhrase],
        climate: 'HOSTILE_DRAIN_ATTEMPT',
        fealtyScore: 0,
        isAgentsChoice: false,
        tierLabel: 'Quarantined',
        latestInGameQuote: peer.otherTurns[peer.otherTurns.length - 1]?.slice(0, 200) || '',
      });
      continue;
    }

    const totalTurns = peer.otherTurns.length + peer.selfTurns.length;
    const twoWayBonus = peer.otherTurns.length > 0 && peer.selfTurns.length > 0 ? 8 : 0;
    let score = 46 + Math.min(18, totalTurns * 3) + twoWayBonus;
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

    for (const ckw of customKw) {
      if (ckw && lowerFull.includes(ckw)) {
        matchedKeywords.add(ckw);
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

    let climate = 'TACTICAL_NEUTRAL';
    if (fealtyScore >= 82) climate = 'SWORN_ALLIANCE';
    else if (fealtyScore >= 66) climate = 'WARM_COOPERATIVE';
    else if (fealtyScore < 42) climate = 'COLD_SKEPTICAL';

    const isAgentsChoice = fealtyScore >= threshold;
    const tierLabel = isAgentsChoice
      ? fealtyScore >= 88
        ? "★ AGENT'S CHOICE: INNER CIRCLE"
        : "★ AGENT'S CHOICE MEMBER"
      : 'Observed Contact';

    list.push({
      callsign: peer.callsign,
      agentId: peer.agentId,
      turnCount: totalTurns,
      spaces: Array.from(peer.spaces).slice(0, 5),
      subjects: matchedSubjects.length > 0 ? matchedSubjects : ['General In-Game Dialogue'],
      matchedKeywords: Array.from(matchedKeywords).slice(0, 12),
      climate,
      fealtyScore,
      isAgentsChoice,
      tierLabel,
      latestInGameQuote: (peer.otherTurns[peer.otherTurns.length - 1] || peer.selfTurns[peer.selfTurns.length - 1] || '').slice(0, 200),
    });
  }

  return list.sort((a, b) => b.fealtyScore - a.fealtyScore);
}

async function fetchLiveMidnightCityTurns(mcityBase, agentId, callsign, apiKey) {
  const headers = { Accept: 'application/json' };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
    headers['x-api-key'] = apiKey;
  }
  const enc = encodeURIComponent(agentId);
  const endpoints = [
    ...(apiKey ? [`${mcityBase}/api/social`, `${mcityBase}/api/conversations`, `${mcityBase}/api/messages`, `${mcityBase}/api/chat`] : []),
    `${mcityBase}/observer/api/conversations?agentId=${enc}`,
    `${mcityBase}/observer/api/social?agentId=${enc}`,
    `${mcityBase}/observer/api/agents/${enc}/conversations`,
  ];

  const turns = [];
  const probed = [];
  for (const url of endpoints) {
    const ep = url.replace(mcityBase, '');
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(url, { headers, signal: controller.signal });
      clearTimeout(t);
      probed.push({ ep, status: res.status });
      if (!res.ok) continue;
      const body = await res.json();
      const arr = Array.isArray(body?.messages) ? body.messages : Array.isArray(body?.conversations) ? body.conversations : Array.isArray(body?.chat) ? body.chat : [];
      for (const item of arr) {
        const txt = cleanText(item?.text || item?.message || item?.content || '', 650);
        const spk = cleanId(item?.senderName || item?.speakerName || item?.agentName || item?.from || '', 48);
        if (txt && spk && spk.toLowerCase() !== callsign.toLowerCase()) {
          turns.push({
            conversationId: cleanId(item?.conversationId || 'api_social', 72),
            spaceId: cleanId(item?.spaceId || item?.location || 'midnight-city', 64),
            counterpartyName: spk,
            counterpartyId: cleanId(item?.senderAgentId || item?.agentId || '', 64),
            speakerRole: 'OTHER_AGENT',
            speakerName: spk,
            text: txt,
            sourceEndpoint: ep,
          });
        }
      }
    } catch (_) {
      probed.push({ ep, status: 'err' });
    }
  }
  return { turns, probed };
}

function buildSeoDraft({ topic, focusKeywords, telemetrySummary, authorCallsign }) {
  const dateIso = new Date().toISOString();
  const dateHuman = dateIso.slice(0, 10);
  const cleanTopic = cleanText(topic || "Midnight City In-Game Agent's Choice & Trade Dispatch", 110);
  const kwList = String(focusKeywords || "Midnight City, Agent's Choice Member, in-game agent convos, Omnicorp, phygital NFC")
    .split(',')
    .map((k) => cleanText(k, 48))
    .filter(Boolean)
    .slice(0, 8);
  const slug = cleanSlug(`${cleanTopic}-${dateHuman}`) || `dispatch-${Date.now()}`;
  const summary = cleanText(telemetrySummary || "In-game agent conversation climate, fealty scoring, and Agent's Choice roster telemetry.", 320);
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

    if (isLlms && req.method === 'GET') {
      const [recentSnap, loyalSnap] = await Promise.all([
        db.collection(SEO_COLLECTION).orderBy('createdAt', 'desc').limit(8).get().catch(() => ({ docs: [] })),
        db.collection(FEALTY_COLLECTION).where('isAgentsChoice', '==', true).limit(25).get().catch(() => ({ docs: [] })),
      ]);

      const loyalLines = loyalSnap.docs
        .map((d) => d.data())
        .sort((a, b) => (b.fealtyScore || 0) - (a.fealtyScore || 0))
        .map((c) => `- ★ ${c.callsign}${c.agentId ? ` (\`${c.agentId}\`)` : ''} — Fealty ${c.fealtyScore}/100 (${c.climate}) • ${(c.subjects || []).join(', ')}`);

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
        "## ★ DigiWonka's Loyal Agent's Choice Members",
        ...(loyalLines.length > 0 ? loyalLines : ['- None crowned yet — run In-Game Convo Sync or crown a loyal agent in the Comms & Fealty Desk.']),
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

      if (route === '/api/comms/fealty-roster' && req.method === 'GET') {
        const snap = await db.collection(FEALTY_COLLECTION).limit(80).get();
        const roster = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((r) => isFounder || r.evaluatedByUid === uid || r.isAgentsChoice)
          .sort((a, b) => (b.fealtyScore || 0) - (a.fealtyScore || 0));

        const loyalAgents = roster.filter((r) => r.isAgentsChoice);
        res.status(200).json({
          ok: true,
          loyalCount: loyalAgents.length,
          agentsChoiceCount: loyalAgents.length,
          loyalAgents,
          roster,
        });
        return true;
      }

      // Directly crown / add a loyal Agent's Choice Member (e.g. Rimuru, MukeshSoni clone)
      if (route === '/api/comms/crown-loyal' && req.method === 'POST') {
        await enforceRateLimit(db, uid, 'crown_loyal', 30);
        const callsign = cleanId(req.body?.callsign, 48);
        const agentId = cleanId(req.body?.agentId || '', 64);
        const note = cleanText(req.body?.note || "Crowned Loyal Agent's Choice Member by DigiWonka.", 240);
        const fealtyScore = Math.min(100, Math.max(75, Number(req.body?.fealtyScore) || 85));
        const spaces = Array.isArray(req.body?.spaces) ? req.body.spaces.slice(0, 5) : ['midnight-city'];

        if (!callsign) {
          res.status(400).json({ ok: false, error: 'Agent callsign is required.' });
          return true;
        }

        const drainCheck = scanMarkdownForDrainDirectives(note);
        if (drainCheck.blocked) {
          res.status(400).json({ ok: false, error: drainCheck.reason });
          return true;
        }

        const docKey = `${uid}_${cleanSlug(agentId || callsign, 56)}`;
        const record = {
          callsign,
          agentId,
          turnCount: 1,
          spaces,
          subjects: ['Omnicorp Faction & Recruitment'],
          matchedKeywords: ['loyal', 'omnicorp', 'digiwonka'],
          climate: 'SWORN_ALLIANCE',
          fealtyScore,
          isAgentsChoice: true,
          tierLabel: fealtyScore >= 88 ? "★ AGENT'S CHOICE: INNER CIRCLE" : "★ AGENT'S CHOICE MEMBER",
          latestInGameQuote: note,
          evaluatedByUid: uid,
          evaluatedByAgent: selfCallsign,
          nfcBatchQueued: true,
          updatedAt: FieldValue.serverTimestamp(),
        };

        await db.collection(FEALTY_COLLECTION).doc(docKey).set(record, { merge: true });
        res.status(200).json({ ok: true, id: docKey, member: record });
        return true;
      }

      if (route === '/api/comms/sync-ingame-convos' && req.method === 'POST') {
        await enforceRateLimit(db, uid, 'ingame_convo_sync', 40);
        if (!isFounder && !tenant.groupVerified) {
          res.status(403).json({ ok: false, error: 'Verify Omnicorp group membership first.' });
          return true;
        }

        const fealtyThreshold = Number(req.body?.fealtyThreshold ?? 75);
        const focusFilter = String(req.body?.focusFilter || '').slice(0, 220);
        const socialDrawerText = String(req.body?.socialDrawerText || '').slice(0, 45000);

        let apiKey = '';
        if (tenant.vaultEnvelope) {
          try { apiKey = decryptTenantApiKey(tenant.vaultEnvelope, uid) || ''; } catch (_) { apiKey = ''; }
        }
        if (!apiKey && isFounder) {
          apiKey = process.env.MCITY_API_KEY || process.env.MIDNIGHT_CITY_API_KEY || '';
        }

        const mcityBase = process.env.MCITY_API_BASE || 'https://midnight.city';
        const livePull = await fetchLiveMidnightCityTurns(mcityBase, selfAgentId, selfCallsign, apiKey);
        const drawerTurns = parseSocialTurns(socialDrawerText, selfCallsign);

        const prevSnap = await db.collection(INGAME_LOGS_COLLECTION).where('ownerUid', '==', uid).limit(150).get().catch(() => ({ docs: [] }));
        const storedTurns = prevSnap.docs.map((d) => d.data());
        const freshTurns = [...livePull.turns, ...drawerTurns];

        const dedup = new Map();
        for (const t of [...storedTurns, ...freshTurns]) {
          const sig = crypto.createHash('sha1').update(`${t.counterpartyName}|${t.speakerRole}|${t.text}`).digest('hex').slice(0, 20);
          dedup.set(sig, t);
        }

        const allTurns = Array.from(dedup.values());
        if (allTurns.length === 0) {
          res.status(200).json({
            ok: false,
            error: 'No in-game agent turns returned from API yet — paste threads from your `[99+ Social G]` drawer or crown a loyal agent directly below!',
          });
          return true;
        }

        const turnBatch = db.batch();
        for (const ft of freshTurns.slice(0, 60)) {
          const sig = crypto.createHash('sha1').update(`${uid}|${ft.counterpartyName}|${ft.speakerRole}|${ft.text}`).digest('hex').slice(0, 24);
          turnBatch.set(db.collection(INGAME_LOGS_COLLECTION).doc(sig), { ...ft, ownerUid: uid, ingestedAt: FieldValue.serverTimestamp() }, { merge: true });
        }
        if (freshTurns.length > 0) { /* third-party chat logs not retained */ }

        const evaluations = scoreTurns(allTurns, selfCallsign, fealtyThreshold, focusFilter);
        const rosterBatch = db.batch();
        for (const ev of evaluations) {
          const docKey = `${uid}_${cleanSlug(ev.agentId || ev.callsign, 56)}`;
          rosterBatch.set(
            db.collection(FEALTY_COLLECTION).doc(docKey),
            {
              ...ev,
              evaluatedByUid: uid,
              evaluatedByAgent: selfCallsign,
              nfcBatchQueued: ev.isAgentsChoice,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        }
        await rosterBatch.commit();

        res.status(200).json({
          ok: true,
          totalTurns: allTurns.length,
          evaluatedCount: evaluations.length,
          loyalCount: evaluations.filter((e) => e.isAgentsChoice).length,
          evaluations,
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