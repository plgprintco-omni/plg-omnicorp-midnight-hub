import crypto from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';

function makeMsgId(msg, idx = 0) {
  const sender = String(msg.senderName || msg.senderId || msg.from || msg.author || 'agent').trim();
  const body = String(msg.text || msg.content || msg.body || msg.message || '').trim();
  const ts = String(msg.createdAt || msg.timestamp || msg.sentAt || msg.time || idx);
  return crypto.createHash('sha1').update(sender + '|' + ts + '|' + body).digest('hex').slice(0, 20);
}

function normalizeTurn(raw, idx, fallbackPeer, selfAgentId) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const clean = raw.trim();
    if (!clean) return null;
    return {
      id: makeMsgId({ senderName: fallbackPeer, text: clean, createdAt: idx }, idx),
      senderId: fallbackPeer || 'operative',
      senderName: fallbackPeer || 'Operative',
      isSelf: false,
      text: clean,
      channel: 'direct',
      spaceId: '',
      timestamp: null,
      orderHint: idx
    };
  }
  if (typeof raw !== 'object') return null;

  const text = String(
    raw.text ?? raw.content ?? raw.body ?? raw.message ?? raw.speech ?? raw.utterance ?? raw.preview ?? raw.summary ?? ''
  ).trim();
  if (!text) return null;

  const senderId = String(
    raw.senderId || raw.fromAgentId || raw.speakerId || raw.authorId || raw.agentId || raw.from || ''
  ).trim();
  const senderName = String(
    raw.senderName ||
      raw.fromName ||
      raw.speakerName ||
      raw.authorName ||
      raw.agentName ||
      raw.speaker ||
      (senderId && senderId === selfAgentId ? 'DigiWonka' : fallbackPeer || senderId || 'Operative')
  ).trim();

  const isSelf =
    (selfAgentId && senderId === selfAgentId) ||
    /^digiwonka$/i.test(senderName) ||
    raw.isSelf === true ||
    raw.fromSelf === true ||
    raw.direction === 'outbound';

  const rawTs =
    raw.createdAt || raw.timestamp || raw.sentAt || raw.updatedAt || raw.lastMessageAt || raw.startedAt || raw.time || null;
  let isoTs = null;
  if (rawTs) {
    const d = typeof rawTs === 'number' ? new Date(rawTs > 1e12 ? rawTs : rawTs * 1000) : new Date(rawTs);
    if (!Number.isNaN(d.getTime())) isoTs = d.toISOString();
  }

  return {
    id: String(raw.id || raw.messageId || raw.turnId || makeMsgId({ senderName, text, createdAt: isoTs || idx }, idx)),
    senderId: senderId || (isSelf ? selfAgentId : fallbackPeer),
    senderName: isSelf ? 'DigiWonka' : senderName,
    isSelf,
    text,
    channel: String(raw.channel || raw.kind || raw.type || 'direct'),
    spaceId: String(raw.spaceId || raw.district || ''),
    timestamp: isoTs,
    orderHint: idx
  };
}

export async function fetchAndPersistFullAgentThreads(creds, leaseToken = null, liveSnapshot = null) {
  const db = getFirestore();
  const enc = encodeURIComponent(creds.agentId);
  const tokens = [leaseToken, creds.apiKey].filter(Boolean);

  async function observerGet(ep) {
    for (const tok of tokens) {
      try {
        const r = await fetch(creds.observerUrl + ep, {
          headers: { Accept: 'application/json', Authorization: 'Bearer ' + tok }
        });
        if (r.ok) return await r.json();
      } catch {}
    }
    return null;
  }

  // Query ALL Observer social, context, conversation & speech endpoints!
  const [socialRes, convListA, convListB, rawContext, recentMsgs] = await Promise.all([
    observerGet('/api/skill/agents/' + enc + '/social'),
    observerGet('/api/skill/agents/' + enc + '/conversations?limit=150'),
    observerGet('/api/skill/agents/' + enc + '/chats?limit=150'),
    observerGet('/api/skill/agents/' + enc + '/context'),
    observerGet('/api/skill/agents/' + enc + '/messages?limit=300')
  ]);

  const extractList = (obj) => {
    if (!obj) return [];
    if (Array.isArray(obj)) return obj;
    const out = [];
    for (const k of [
      'conversations',
      'activeConversations',
      'recentConversations',
      'closedConversations',
      'threads',
      'chats',
      'rooms',
      'interactions',
      'items',
      'data'
    ]) {
      if (Array.isArray(obj[k])) out.push(...obj[k]);
    }
    if (obj.social && typeof obj.social === 'object') out.push(...extractList(obj.social));
    return out;
  };

  const rawThreads = [
    ...extractList(liveSnapshot),
    ...extractList(socialRes),
    ...extractList(convListA),
    ...extractList(convListB),
    ...extractList(rawContext)
  ];

  const threadBuckets = new Map();

  function ensureBucket(key, meta = {}) {
    const cleanKey = String(key || 'unknown-thread')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .slice(0, 80);
    if (!threadBuckets.has(cleanKey)) {
      threadBuckets.set(cleanKey, {
        threadKey: cleanKey,
        rawThreadIds: new Set(),
        peerName: meta.peerName || 'Operative',
        peerAgentId: meta.peerAgentId || '',
        peerRole: meta.peerRole || 'agent',
        status: meta.status || 'open',
        turnsMap: new Map()
      });
    }
    const b = threadBuckets.get(cleanKey);
    if (meta.rawId) b.rawThreadIds.add(String(meta.rawId));
    if (meta.peerName && (b.peerName === 'Operative' || b.peerName === b.peerAgentId)) b.peerName = meta.peerName;
    if (meta.peerAgentId && !b.peerAgentId) b.peerAgentId = meta.peerAgentId;
    if (meta.peerRole && b.peerRole === 'agent') b.peerRole = meta.peerRole;
    if (meta.status === 'open') b.status = 'open';
    return b;
  }

  const detailJobs = [];
  const seenDetailIds = new Set();

  for (const th of rawThreads) {
    if (!th || typeof th !== 'object') continue;
    const rawId = String(th.conversationId || th.threadId || th.chatId || th.roomId || th.id || '').trim();
    const participants = Array.isArray(th.participants)
      ? th.participants
      : Array.isArray(th.members)
      ? th.members
      : Array.isArray(th.agents)
      ? th.agents
      : [];

    const peerObj =
      participants.find(
        (p) =>
          String(p?.id || p?.agentId || '') !== creds.agentId &&
          !/^digiwonka$/i.test(String(p?.name || p?.displayName || ''))
      ) ||
      th.peer ||
      th.partner ||
      th.otherAgent ||
      th.counterparty ||
      th.target ||
      {};

    const peerAgentId = String(
      peerObj.agentId ||
        peerObj.id ||
        th.peerAgentId ||
        th.otherAgentId ||
        th.partnerAgentId ||
        th.partnerId ||
        th.withAgentId ||
        th.speakerId ||
        th.fromAgentId ||
        ''
    ).trim();

    const peerName = String(
      peerObj.name ||
        peerObj.displayName ||
        th.peerName ||
        th.otherAgentName ||
        th.partnerName ||
        th.withName ||
        th.speakerName ||
        th.fromName ||
        th.agentName ||
        th.title ||
        th.topic ||
        peerAgentId ||
        rawId ||
        'Operative'
    ).trim();

    if (/^digiwonka$/i.test(peerName) && (!peerAgentId || peerAgentId === creds.agentId)) continue;

    const peerRole = String(
      peerObj.role || peerObj.archetype || peerObj.profession || th.peerRole || th.archetype || th.role || 'agent'
    ).trim();

    // Group by Operative (peerAgentId or peerName) so ALL separate 1-turn & multi-turn threads with e.g. `sxght` merge into one full chronological room!
    const bucketKey = (peerAgentId && peerAgentId !== creds.agentId ? peerAgentId : peerName || rawId).toLowerCase();
    const bucket = ensureBucket(bucketKey, {
      rawId,
      peerName,
      peerAgentId: peerAgentId !== creds.agentId ? peerAgentId : '',
      peerRole,
      status: String(th.status || (th.closed ? 'closed' : 'open'))
    });

    const inlineArrays = [
      th.messages,
      th.turns,
      th.history,
      th.transcript,
      th.recentMessages,
      th.entries,
      th.utterances,
      th.events
    ];
    let turnCounter = bucket.turnsMap.size;
    for (const arr of inlineArrays) {
      if (Array.isArray(arr)) {
        for (const m of arr) {
          const norm = normalizeTurn(m, turnCounter++, peerName, creds.agentId);
          if (norm) bucket.turnsMap.set(norm.id, norm);
        }
      }
    }

    // Also capture opening / latest preview fields so even 1-message threads always display their full message!
    for (const singleField of [
      th.firstMessage,
      th.openingMessage,
      th.initialMessage,
      th.prompt,
      th.lastMessage,
      th.latestMessage,
      th.preview,
      th.text,
      th.message,
      th.content,
      th.reply,
      th.response
    ]) {
      if (!singleField) continue;
      const wrapped =
        typeof singleField === 'string'
          ? {
              text: singleField,
              senderName: th.lastSenderName || th.speakerName || peerName,
              senderId: th.lastSenderId || peerAgentId,
              createdAt: th.lastMessageAt || th.updatedAt || th.createdAt || th.startedAt
            }
          : singleField;
      const norm = normalizeTurn(wrapped, turnCounter++, peerName, creds.agentId);
      if (norm) bucket.turnsMap.set(norm.id, norm);
    }

    // Deep-fetch full thread messages from Observer if rawId hasn't been fetched yet
    if (rawId && !seenDetailIds.has(rawId) && detailJobs.length < 45) {
      seenDetailIds.add(rawId);
      detailJobs.push(
        (async () => {
          const encTid = encodeURIComponent(rawId);
          const [d1, d2, d3, d4] = await Promise.all([
            observerGet('/api/skill/agents/' + enc + '/conversations/' + encTid),
            observerGet('/api/skill/agents/' + enc + '/conversations/' + encTid + '/messages?limit=200'),
            observerGet('/api/skill/agents/' + enc + '/social/conversations/' + encTid),
            observerGet('/api/conversations/' + encTid)
          ]);
          for (const p of [d1, d2, d3, d4]) {
            if (!p) continue;
            const list = Array.isArray(p)
              ? p
              : p.messages || p.turns || p.history || p.transcript || p.conversation?.messages || p.conversation?.turns || [];
            if (Array.isArray(list)) {
              list.forEach((m, idx) => {
                const norm = normalizeTurn(m, 200 + idx, bucket.peerName, creds.agentId);
                if (norm) bucket.turnsMap.set(norm.id, norm);
              });
            }
          }
        })()
      );
    }
  }

  await Promise.all(detailJobs);

  // Also ingest flat speech/message feeds from `recentMsgs`, `rawContext`, and `liveSnapshot`
  const flatMessages = [
    ...(Array.isArray(recentMsgs) ? recentMsgs : recentMsgs?.messages || recentMsgs?.items || []),
    ...(Array.isArray(socialRes?.messages) ? socialRes.messages : []),
    ...(Array.isArray(rawContext?.messages) ? rawContext.messages : []),
    ...(Array.isArray(rawContext?.recentMessages) ? rawContext.recentMessages : []),
    ...(Array.isArray(rawContext?.recentSpeech) ? rawContext.recentSpeech : []),
    ...(Array.isArray(liveSnapshot?.recentMessages) ? liveSnapshot.recentMessages : []),
    ...(Array.isArray(liveSnapshot?.messages) ? liveSnapshot.messages : []),
    ...(Array.isArray(liveSnapshot?.speechLog) ? liveSnapshot.speechLog : [])
  ];

  flatMessages.forEach((m, idx) => {
    if (!m || typeof m !== 'object') return;
    const txt = String(m.text ?? m.content ?? m.body ?? m.message ?? m.speech ?? '').trim();
    if (!txt) return;
    const sId = String(m.senderId || m.fromAgentId || m.speakerId || m.agentId || '').trim();
    const rId = String(m.recipientId || m.toAgentId || m.targetAgentId || '').trim();
    const sName = String(m.senderName || m.fromName || m.speakerName || m.agentName || m.speaker || '').trim();
    const rName = String(m.recipientName || m.toName || m.targetName || '').trim();

    const isSelfSender = sId === creds.agentId || /^digiwonka$/i.test(sName);
    const peerId = isSelfSender ? rId : sId;
    const peerName = isSelfSender ? rName || peerId || 'City Room Chat' : sName || peerId || 'Operative';
    if (/^digiwonka$/i.test(peerName) && (!peerId || peerId === creds.agentId)) return;

    const bucket = ensureBucket((peerId || peerName).toLowerCase(), { peerName, peerAgentId: peerId });
    const norm = normalizeTurn(m, 1000 + idx, peerName, creds.agentId);
    if (norm) bucket.turnsMap.set(norm.id, norm);
  });

  // Merge with permanent Firestore chat archive (`omniAgentChatHistory`) AND any existing loyalty/social cache collections!
  const [archivedSnap, loyaltySnap] = await Promise.all([
    db.collection('omniAgentChatHistory').limit(200).get().catch(() => null),
    db.collection('omniLoyaltyRoster').limit(100).get().catch(() => null)
  ]);

  if (archivedSnap && !archivedSnap.empty) {
    archivedSnap.forEach((doc) => {
      const d = doc.data() || {};
      const bucket = ensureBucket(doc.id, {
        peerName: d.peerName || doc.id,
        peerAgentId: d.peerAgentId || '',
        peerRole: d.peerRole || 'agent'
      });
      (Array.isArray(d.rawThreadIds) ? d.rawThreadIds : []).forEach((id) => bucket.rawThreadIds.add(id));
      (Array.isArray(d.turns) ? d.turns : []).forEach((t, idx) => {
        const norm = normalizeTurn(t, idx, bucket.peerName, creds.agentId);
        if (norm && !bucket.turnsMap.has(norm.id)) bucket.turnsMap.set(norm.id, norm);
      });
    });
  }

  if (loyaltySnap && !loyaltySnap.empty) {
    loyaltySnap.forEach((doc) => {
      const d = doc.data() || {};
      const pName = String(d.name || d.agentName || doc.id).trim();
      if (!pName || /^digiwonka$/i.test(pName)) return;
      const msgs = Array.isArray(d.messages) ? d.messages : d.lastMessage ? [d.lastMessage] : [];
      if (msgs.length === 0) return;
      const bucket = ensureBucket((d.agentId || pName).toLowerCase(), {
        peerName: pName,
        peerAgentId: d.agentId || '',
        peerRole: d.role || 'agent'
      });
      msgs.forEach((m, idx) => {
        const norm = normalizeTurn(m, idx, pName, creds.agentId);
        if (norm && !bucket.turnsMap.has(norm.id)) bucket.turnsMap.set(norm.id, norm);
      });
    });
  }

  const hydratedRooms = [];
  const batch = db.batch();
  let batchWrites = 0;

  for (const bucket of threadBuckets.values()) {
    const turns = [...bucket.turnsMap.values()].sort((a, b) => {
      if (a.timestamp && b.timestamp) return a.timestamp.localeCompare(b.timestamp);
      if (a.timestamp) return -1;
      if (b.timestamp) return 1;
      return (a.orderHint || 0) - (b.orderHint || 0);
    });

    if (turns.length === 0) continue;

    const selfTurns = turns.filter((t) => t.isSelf).length;
    const peerTurns = turns.length - selfTurns;
    const lastTurn = turns[turns.length - 1];

    const roomRecord = {
      threadKey: bucket.threadKey,
      rawThreadIds: [...bucket.rawThreadIds],
      peerName: bucket.peerName,
      peerAgentId: bucket.peerAgentId,
      peerRole: bucket.peerRole,
      status: bucket.status,
      totalTurns: turns.length,
      selfTurns,
      peerTurns,
      lastMessageAt: lastTurn?.timestamp || new Date().toISOString(),
      lastMessagePreview: lastTurn?.text || '',
      turns
    };

    hydratedRooms.push(roomRecord);

    if (batchWrites < 400) {
      batch.set(
        db.collection('omniAgentChatHistory').doc(bucket.threadKey),
        {
          ...roomRecord,
          permanentArchive: true,
          retentionPolicy: '69H_EPHEMERAL', expiresAt: new Date(Date.now() + 69 * 3600 * 1000).toISOString(),
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      batchWrites++;
    }
  }

  if (batchWrites > 0) await batch.commit().catch(() => null);

  hydratedRooms.sort((a, b) => {
    if (b.totalTurns !== a.totalTurns) return b.totalTurns - a.totalTurns;
    return String(b.lastMessageAt || '').localeCompare(String(a.lastMessageAt || ''));
  });

  return {
    ok: true,
    agentId: creds.agentId,
    totalRooms: hydratedRooms.length,
    totalInteractions: hydratedRooms.reduce((acc, r) => acc + r.totalTurns, 0),
    rooms: hydratedRooms
  };
}

export async function syncPermanentTempestVault() {
  const db = getFirestore();
  const ordersSnap = await db.collection('omniTempestOrders').get();
  const orders = [];
  const batch = db.batch();
  let writes = 0;

  let grossVol = 0;
  let builder90Vol = 0;
  let deliveredCount = 0;
  let totalUnitsDelivered = 0;

  for (const doc of ordersSnap.docs) {
    const d = doc.data() || {};
    const ordId = String(d.orderId || doc.id);
    const status = String(d.status || 'queued').toLowerCase();
    const isDelivered = ['delivered', 'paid', 'settled', 'completed'].includes(status);
    const gross = Number(d.grossCrystals || d.totalCrystals || 580);
    const share = Number(d.builderShare || Math.floor(gross * 0.9));
    const qty = Number(d.quantity || 0);

    if (isDelivered) {
      deliveredCount++;
      grossVol += gross;
      builder90Vol += share;
      totalUnitsDelivered += qty;
    }

    if (d.permanentRecord !== true || d.archived === true) {
      if (writes < 400) {
        batch.set(
          db.collection('omniTempestOrders').doc(doc.id),
          {
            orderId: ordId,
            archived: false,
            permanentRecord: true,
            retentionPolicy: '69H_EPHEMERAL', expiresAt: new Date(Date.now() + 69 * 3600 * 1000).toISOString(),
            engineMode: 'Autonomous Ultra Instinct Temp Fed Fulfillment',
            vaultSyncedAt: new Date().toISOString()
          },
          { merge: true }
        );
        batch.set(
          db.collection('omniTempestLedgerEvents').doc(ordId),
          {
            ...d,
            orderId: ordId,
            archived: false,
            permanentRecord: true,
            retentionPolicy: '69H_EPHEMERAL', expiresAt: new Date(Date.now() + 69 * 3600 * 1000).toISOString(),
            engineMode: 'Autonomous Ultra Instinct Temp Fed Fulfillment',
            mirroredAt: new Date().toISOString()
          },
          { merge: true }
        );
        writes += 2;
      }
    }

    orders.push({ ...d, id: doc.id, orderId: ordId, archived: false, permanentRecord: true });
  }

  batch.set(
    db.collection('omniTempestVault').doc('lifetimeMetrics'),
    {
      featureTitle: 'Autonomous Ultra Instinct Temp Fed Fulfillment',
      totalOrdersEver: orders.length,
      deliveredOrdersEver: deliveredCount,
      inFlightOrders: orders.length - deliveredCount,
      lifetimeGrossCrystals: grossVol,
      lifetimeBuilder90Crystals: builder90Vol,
      lifetimeUnitsDelivered: totalUnitsDelivered,
      retentionPolicy: 'FOREVER_IMMUTABLE',
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );

  await batch.commit().catch(() => null);
  orders.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  return {
    ok: true,
    featureTitle: 'Autonomous Ultra Instinct Temp Fed Fulfillment',
    retentionPolicy: 'FOREVER_IMMUTABLE',
    metrics: {
      totalOrdersEver: orders.length,
      deliveredOrdersEver: deliveredCount,
      inFlightOrders: orders.length - deliveredCount,
      lifetimeGrossCrystals: grossVol,
      lifetimeBuilder90Crystals: builder90Vol,
      lifetimeUnitsDelivered: totalUnitsDelivered
    },
    orders
  };
}

export async function recordGrowthSnapshot(snapshot, extra = {}) {
  if (!snapshot || !Array.isArray(snapshot.skills) || snapshot.skills.length === 0) return null;
  const db = getFirestore();
  const now = new Date();
  const iso = now.toISOString();
  const dayKey = iso.slice(0, 10);
  const halfHourBucket = iso.slice(0, 13) + (now.getUTCMinutes() >= 30 ? '-30' : '-00');

  const skillsMap = {};
  let totalLevels = 0;
  let totalXp = 0;
  for (const sk of snapshot.skills) {
    const sid = String(sk.id || sk.skillId || sk.name || '').toLowerCase();
    if (!sid) continue;
    const lv = Math.max(1, Number(sk.level || 1));
    const xp = Math.max(0, Number(sk.xp ?? sk.experience ?? 0));
    skillsMap[sid] = { level: lv, xp };
    totalLevels += lv;
    totalXp += xp;
  }

  const inv = Array.isArray(snapshot.inventory) ? snapshot.inventory : [];
  let bagUnits = 0;
  let crystalBalance = Number(snapshot?.agent?.crystals ?? snapshot?.crystals ?? snapshot?.wallet?.crystals ?? 0);
  for (const item of inv) {
    const q = Math.max(0, Number(item.quantity || 0));
    if (String(item.itemId || '').toLowerCase() === 'crystal') crystalBalance = Math.max(crystalBalance, q);
    bagUnits += q;
  }

  const [tfVaultDoc, chatCountSnap] = await Promise.all([
    db.collection('omniTempestVault').doc('lifetimeMetrics').get().catch(() => null),
    db.collection('omniAgentChatHistory').get().catch(() => null)
  ]);

  const tfMetrics = tfVaultDoc?.exists ? tfVaultDoc.data() : {};
  let totalChatTurns = 0;
  let totalChatRooms = 0;
  if (chatCountSnap && !chatCountSnap.empty) {
    totalChatRooms = chatCountSnap.size;
    chatCountSnap.forEach((d) => {
      totalChatTurns += Number(d.data()?.totalTurns || 0);
    });
  }

  const point = {
    recordedAt: iso,
    epochMs: now.getTime(),
    dayKey,
    agentId: String(snapshot?.agent?.id || extra.agentId || 'user-agent-6rkqlez4ugh1csq'),
    spaceId: String(snapshot?.currentSpace?.id || 'central'),
    position: snapshot?.agent?.position || { x: 0, y: 0 },
    totalLevels,
    totalXp,
    bagStacks: inv.length,
    bagUnits,
    crystalBalance,
    skills: skillsMap,
    tempestDeliveredOrders: Number(tfMetrics?.deliveredOrdersEver || 0),
    tempestBuilderCrystals: Number(tfMetrics?.lifetimeBuilder90Crystals || 0),
    tempestUnitsDelivered: Number(tfMetrics?.lifetimeUnitsDelivered || 0),
    totalChatRooms,
    totalChatTurns
  };

  await db.collection('omniGrowthSnapshots').doc(halfHourBucket).set(point, { merge: true });
  const dayStartRef = db.collection('omniGrowthSnapshots').doc('dayStart-' + dayKey);
  if (!(await dayStartRef.get()).exists) await dayStartRef.set({ ...point, isDayStartAnchor: true });
  const genesisRef = db.collection('omniGrowthSnapshots').doc('genesis-anchor');
  if (!(await genesisRef.get()).exists) await genesisRef.set({ ...point, isGenesisAnchor: true });
  return point;
}

export async function buildGrowthReviewReport({ startIso, endIso, preset = '24h', liveSnapshot = null }) {
  const db = getFirestore();
  if (liveSnapshot) await recordGrowthSnapshot(liveSnapshot).catch(() => null);

  const nowMs = Date.now();
  let fromMs = nowMs - 24 * 3600 * 1000;
  let toMs = nowMs + 60 * 1000;
  if (preset === '7d') fromMs = nowMs - 7 * 24 * 3600 * 1000;
  else if (preset === '30d') fromMs = nowMs - 30 * 24 * 3600 * 1000;
  else if (preset === 'all') fromMs = 0;
  else if (preset === 'today') {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    fromMs = d.getTime();
  }
  if (startIso && !Number.isNaN(new Date(startIso).getTime())) fromMs = new Date(startIso).getTime();
  if (endIso && !Number.isNaN(new Date(endIso).getTime())) toMs = new Date(endIso).getTime() + 86399999;

  const allSnap = await db.collection('omniGrowthSnapshots').limit(500).get();
  const points = [];
  allSnap.forEach((doc) => {
    const d = doc.data();
    if (d && typeof d.epochMs === 'number') points.push({ id: doc.id, ...d });
  });
  points.sort((a, b) => a.epochMs - b.epochMs);

  const inWindow = points.filter((p) => p.epochMs >= fromMs && p.epochMs <= toMs);
  const latestPoint = inWindow[inWindow.length - 1] || points[points.length - 1] || null;
  const priorPoints = points.filter((p) => p.epochMs <= fromMs);
  const baselinePoint =
    (priorPoints.length > 0 ? priorPoints[priorPoints.length - 1] : null) ||
    inWindow[0] ||
    points[0] ||
    latestPoint;

  if (!latestPoint || !baselinePoint) {
    return { ok: true, preset, snapshotsCount: points.length };
  }

  const skillBreakdown = [];
  const allSkillIds = new Set([...Object.keys(baselinePoint.skills || {}), ...Object.keys(latestPoint.skills || {})]);
  for (const sid of allSkillIds) {
    const b = baselinePoint.skills?.[sid] || { level: 1, xp: 0 };
    const c = latestPoint.skills?.[sid] || { level: b.level, xp: b.xp };
    skillBreakdown.push({
      skillId: sid,
      startLevel: b.level,
      currentLevel: c.level,
      levelGain: Math.max(0, c.level - b.level),
      startXp: b.xp,
      currentXp: c.xp,
      xpGain: Math.max(0, c.xp - b.xp)
    });
  }
  skillBreakdown.sort((a, b) => (b.xpGain !== a.xpGain ? b.xpGain - a.xpGain : b.currentLevel - a.currentLevel));

  const tfVault = await syncPermanentTempestVault();
  const deliveredInWindow = (tfVault.orders || []).filter((o) => {
    const ts = new Date(o.deliveredAt || o.updatedAt || o.createdAt || 0).getTime();
    return (
      !Number.isNaN(ts) &&
      ts >= fromMs &&
      ts <= toMs &&
      ['delivered', 'paid', 'settled', 'completed'].includes(String(o.status || '').toLowerCase())
    );
  });

  return {
    ok: true,
    preset,
    windowStart: new Date(fromMs).toISOString(),
    windowEnd: new Date(toMs).toISOString(),
    baselineRecordedAt: baselinePoint.recordedAt,
    latestRecordedAt: latestPoint.recordedAt,
    snapshotsCount: points.length,
    totals: {
      currentTotalLevels: latestPoint.totalLevels,
      levelGain: Math.max(0, latestPoint.totalLevels - baselinePoint.totalLevels),
      currentTotalXp: latestPoint.totalXp,
      xpGain: Math.max(0, latestPoint.totalXp - baselinePoint.totalXp),
      currentBagUnits: latestPoint.bagUnits,
      bagUnitsDelta: latestPoint.bagUnits - baselinePoint.bagUnits,
      currentBagStacks: latestPoint.bagStacks,
      currentCrystals: latestPoint.crystalBalance,
      crystalsDelta: latestPoint.crystalBalance - baselinePoint.crystalBalance,
      tempestOrdersInWindow: deliveredInWindow.length,
      tempestCrystalsInWindow: deliveredInWindow.reduce((s, o) => s + Number(o.builderShare || 506), 0),
      lifetimeTempestMetrics: tfVault.metrics,
      currentChatRooms: latestPoint.totalChatRooms || 0,
      currentChatTurns: latestPoint.totalChatTurns || 0,
      chatTurnsGain: Math.max(0, (latestPoint.totalChatTurns || 0) - (baselinePoint.totalChatTurns || 0))
    },
    skillBreakdown
  };
}