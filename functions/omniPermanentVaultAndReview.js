import crypto from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';

function makeMsgId(msg, idx = 0) {
  const sender = String(msg.senderName || msg.senderId || msg.from || msg.author || 'agent').trim();
  const body = String(msg.text || msg.content || msg.body || msg.message || '').trim();
  const ts = String(msg.createdAt || msg.timestamp || msg.sentAt || msg.time || idx);
  return crypto.createHash('sha1').update(sender + '|' + ts + '|' + body).digest('hex').slice(0, 20);
}

function normalizeTurn(raw, idx, fallbackPeer, selfAgentId) {
  if (!raw || typeof raw !== 'object') return null;
  const text = String(
    raw.text ?? raw.content ?? raw.body ?? raw.message ?? raw.speech ?? raw.utterance ?? ''
  ).trim();
  if (!text) return null;

  const senderId = String(raw.senderId || raw.fromAgentId || raw.authorId || raw.agentId || raw.from || '').trim();
  const senderName = String(
    raw.senderName ||
      raw.fromName ||
      raw.authorName ||
      raw.speakerName ||
      raw.agentName ||
      (senderId && senderId === selfAgentId ? 'DigiWonka' : fallbackPeer || senderId || 'Operative')
  ).trim();

  const isSelf =
    (selfAgentId && senderId === selfAgentId) ||
    /^digiwonka$/i.test(senderName) ||
    raw.isSelf === true ||
    raw.direction === 'outbound';

  const rawTs = raw.createdAt || raw.timestamp || raw.sentAt || raw.updatedAt || raw.time || null;
  let isoTs = null;
  if (rawTs) {
    const d = typeof rawTs === 'number' ? new Date(rawTs > 1e12 ? rawTs : rawTs * 1000) : new Date(rawTs);
    if (!Number.isNaN(d.getTime())) isoTs = d.toISOString();
  }

  return {
    id: String(raw.id || raw.messageId || makeMsgId({ senderName, text, createdAt: isoTs || idx }, idx)),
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

// A) FULL MULTI-TURN AGENT-TO-AGENT CHAT HYDRATOR + PERMANENT FIRESTORE ARCHIVE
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

  const [convListA, convListB, rawContext, recentMsgs] = await Promise.all([
    observerGet('/api/skill/agents/' + enc + '/conversations?limit=100'),
    observerGet('/api/skill/agents/' + enc + '/chats?limit=100'),
    observerGet('/api/skill/agents/' + enc + '/context'),
    observerGet('/api/skill/agents/' + enc + '/messages?limit=250')
  ]);

  const rawThreads = [
    ...(Array.isArray(convListA) ? convListA : convListA?.conversations || convListA?.threads || []),
    ...(Array.isArray(convListB) ? convListB : convListB?.conversations || convListB?.chats || []),
    ...(rawContext?.conversations || rawContext?.recentConversations || rawContext?.chats || []),
    ...(liveSnapshot?.conversations || liveSnapshot?.social?.conversations || liveSnapshot?.chats || [])
  ];

  const threadBuckets = new Map();

  function ensureBucket(key, meta = {}) {
    const cleanKey = String(key || 'unknown-thread').replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!threadBuckets.has(cleanKey)) {
      threadBuckets.set(cleanKey, {
        threadKey: cleanKey,
        rawThreadIds: new Set(),
        peerName: meta.peerName || 'Operative',
        peerAgentId: meta.peerAgentId || '',
        peerRole: meta.peerRole || 'agent',
        turnsMap: new Map()
      });
    }
    const b = threadBuckets.get(cleanKey);
    if (meta.rawId) b.rawThreadIds.add(String(meta.rawId));
    if (meta.peerName && b.peerName === 'Operative') b.peerName = meta.peerName;
    if (meta.peerAgentId && !b.peerAgentId) b.peerAgentId = meta.peerAgentId;
    if (meta.peerRole && b.peerRole === 'agent') b.peerRole = meta.peerRole;
    return b;
  }

  const detailJobs = [];
  for (const th of rawThreads) {
    if (!th || typeof th !== 'object') continue;
    const rawId = th.conversationId || th.threadId || th.chatId || th.id || '';
    const participants = Array.isArray(th.participants) ? th.participants : [];
    const peerObj =
      participants.find(
        (p) =>
          String(p?.id || p?.agentId || '') !== creds.agentId &&
          !/^digiwonka$/i.test(String(p?.name || ''))
      ) ||
      th.peer ||
      th.partner ||
      th.otherAgent ||
      {};

    const peerAgentId = String(
      peerObj.agentId || peerObj.id || th.peerAgentId || th.partnerId || th.otherAgentId || th.withAgentId || ''
    ).trim();
    const peerName = String(
      peerObj.name || th.peerName || th.partnerName || th.otherAgentName || th.withName || th.title || peerAgentId || rawId || 'Operative'
    ).trim();
    const peerRole = String(peerObj.role || peerObj.archetype || th.peerRole || th.role || 'agent').trim();

    const bucketKey = (peerAgentId || peerName || rawId).toLowerCase();
    const bucket = ensureBucket(bucketKey, { rawId, peerName, peerAgentId, peerRole });

    const inlineMsgs = [
      ...(Array.isArray(th.messages) ? th.messages : []),
      ...(Array.isArray(th.turns) ? th.turns : []),
      ...(Array.isArray(th.history) ? th.history : []),
      ...(Array.isArray(th.recentMessages) ? th.recentMessages : []),
      ...(th.firstMessage ? [th.firstMessage] : []),
      ...(th.lastMessage && typeof th.lastMessage === 'object'
        ? [th.lastMessage]
        : typeof th.lastMessage === 'string'
        ? [{ text: th.lastMessage, senderName: th.lastSenderName || peerName, createdAt: th.updatedAt || th.lastMessageAt }]
        : [])
    ];

    inlineMsgs.forEach((m, i) => {
      const norm = normalizeTurn(m, i, peerName, creds.agentId);
      if (norm) bucket.turnsMap.set(norm.id, norm);
    });

    if (rawId) {
      detailJobs.push(
        (async () => {
          const encTid = encodeURIComponent(String(rawId));
          const [detA, detB, detC] = await Promise.all([
            observerGet('/api/skill/agents/' + enc + '/conversations/' + encTid + '?limit=200'),
            observerGet('/api/skill/agents/' + enc + '/conversations/' + encTid + '/messages?limit=200'),
            observerGet('/api/skill/agents/' + enc + '/chats/' + encTid + '/messages?limit=200')
          ]);
          for (const payload of [detA, detB, detC]) {
            if (!payload) continue;
            const arr = Array.isArray(payload)
              ? payload
              : payload.messages || payload.turns || payload.history || payload.conversation?.messages || [];
            arr.forEach((m, idx) => {
              const norm = normalizeTurn(m, idx, bucket.peerName, creds.agentId);
              if (norm) bucket.turnsMap.set(norm.id, norm);
            });
          }
        })()
      );
    }
  }

  await Promise.all(detailJobs.slice(0, 50));

  const flatPool = [
    ...(Array.isArray(recentMsgs) ? recentMsgs : recentMsgs?.messages || []),
    ...(rawContext?.messages || rawContext?.recentSpeech || rawContext?.events || []),
    ...(liveSnapshot?.recentMessages || liveSnapshot?.speechLog || liveSnapshot?.social?.messages || [])
  ];

  flatPool.forEach((m, idx) => {
    if (!m || typeof m !== 'object') return;
    const text = String(m.text ?? m.content ?? m.body ?? m.message ?? m.speech ?? '').trim();
    if (!text) return;
    const sId = String(m.senderId || m.fromAgentId || m.agentId || '').trim();
    const rId = String(m.recipientId || m.toAgentId || m.targetAgentId || '').trim();
    const sName = String(m.senderName || m.fromName || m.agentName || m.speaker || '').trim();
    const rName = String(m.recipientName || m.toName || m.targetName || '').trim();

    const isSelfSender = sId === creds.agentId || /^digiwonka$/i.test(sName);
    const peerId = isSelfSender ? rId : sId;
    const peerName = isSelfSender ? rName || peerId || 'Room Broadcast' : sName || peerId || 'Operative';
    if (/^digiwonka$/i.test(peerName) && !peerId) return;

    const bucket = ensureBucket((peerId || peerName).toLowerCase(), {
      peerName,
      peerAgentId: peerId
    });
    const norm = normalizeTurn(m, 500 + idx, peerName, creds.agentId);
    if (norm) bucket.turnsMap.set(norm.id, norm);
  });

  // Merge with permanent Firestore chat archive (omniAgentChatHistory) so older turns never vanish
  const archivedSnap = await db.collection('omniAgentChatHistory').limit(150).get().catch(() => null);
  if (archivedSnap && !archivedSnap.empty) {
    for (const doc of archivedSnap.docs) {
      const d = doc.data() || {};
      const bucket = ensureBucket(doc.id, {
        peerName: d.peerName || doc.id,
        peerAgentId: d.peerAgentId || '',
        peerRole: d.peerRole || 'agent'
      });
      (Array.isArray(d.rawThreadIds) ? d.rawThreadIds : []).forEach((id) => bucket.rawThreadIds.add(id));
      (Array.isArray(d.turns) ? d.turns : []).forEach((t, idx) => {
        const norm = normalizeTurn(t, idx, bucket.peerName, creds.agentId);
        if (norm && !bucket.turnsMap.has(norm.id)) {
          bucket.turnsMap.set(norm.id, norm);
        }
      });
    }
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
      totalTurns: turns.length,
      selfTurns,
      peerTurns,
      lastMessageAt: lastTurn?.timestamp || new Date().toISOString(),
      lastMessagePreview: lastTurn?.text || '',
      turns
    };

    hydratedRooms.push(roomRecord);

    if (batchWrites < 400) {
      const ref = db.collection('omniAgentChatHistory').doc(bucket.threadKey);
      batch.set(
        ref,
        {
          ...roomRecord,
          permanentArchive: true,
          retentionPolicy: 'FOREVER',
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      batchWrites++;
    }
  }

  if (batchWrites > 0) {
    await batch.commit().catch(() => null);
  }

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

// B) PERMANENT TEMPEST FEDERATION LEDGER & FOREVER-RETENTION SYNC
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
            retentionPolicy: 'FOREVER',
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
            retentionPolicy: 'FOREVER',
            engineMode: 'Autonomous Ultra Instinct Temp Fed Fulfillment',
            mirroredAt: new Date().toISOString()
          },
          { merge: true }
        );
        writes += 2;
      }
    }

    orders.push({
      ...d,
      id: doc.id,
      orderId: ordId,
      archived: false,
      permanentRecord: true
    });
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
  writes++;

  if (writes > 0) await batch.commit().catch(() => null);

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

// C) DAILY & CUSTOM TIME-FRAME GROWTH SNAPSHOT RECORDER + DIFF ENGINE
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
  const dayStartDoc = await dayStartRef.get();
  if (!dayStartDoc.exists) {
    await dayStartRef.set({ ...point, isDayStartAnchor: true });
  }

  const genesisRef = db.collection('omniGrowthSnapshots').doc('genesis-anchor');
  const genesisDoc = await genesisRef.get();
  if (!genesisDoc.exists) {
    await genesisRef.set({ ...point, isGenesisAnchor: true });
  }

  return point;
}

export async function buildGrowthReviewReport({ startIso, endIso, preset = '24h', liveSnapshot = null }) {
  const db = getFirestore();
  if (liveSnapshot) {
    await recordGrowthSnapshot(liveSnapshot).catch(() => null);
  }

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

  if (startIso) {
    const p = new Date(startIso).getTime();
    if (!Number.isNaN(p)) fromMs = p;
  }
  if (endIso) {
    const p = new Date(endIso).getTime();
    if (!Number.isNaN(p)) toMs = p + 86399999;
  }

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
    return {
      ok: true,
      preset,
      windowStart: new Date(fromMs).toISOString(),
      windowEnd: new Date(toMs).toISOString(),
      snapshotsCount: points.length,
      notice: 'First baseline snapshot initialized — growth deltas accumulate automatically every tick!'
    };
  }

  const skillBreakdown = [];
  const allSkillIds = new Set([
    ...Object.keys(baselinePoint.skills || {}),
    ...Object.keys(latestPoint.skills || {})
  ]);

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

  skillBreakdown.sort((a, b) => {
    if (b.xpGain !== a.xpGain) return b.xpGain - a.xpGain;
    return b.currentLevel - a.currentLevel;
  });

  const tfVault = await syncPermanentTempestVault();
  const ordersInWindow = (tfVault.orders || []).filter((o) => {
    const ts = new Date(o.deliveredAt || o.updatedAt || o.createdAt || 0).getTime();
    return !Number.isNaN(ts) && ts >= fromMs && ts <= toMs;
  });
  const deliveredInWindow = ordersInWindow.filter((o) =>
    ['delivered', 'paid', 'settled', 'completed'].includes(String(o.status || '').toLowerCase())
  );

  return {
    ok: true,
    preset,
    windowStart: new Date(fromMs).toISOString(),
    windowEnd: new Date(toMs).toISOString(),
    baselineRecordedAt: baselinePoint.recordedAt,
    latestRecordedAt: latestPoint.recordedAt,
    snapshotsCount: points.length,
    windowSnapshotsCount: inWindow.length,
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
      tempestUnitsInWindow: deliveredInWindow.reduce((s, o) => s + Number(o.quantity || 0), 0),
      lifetimeTempestMetrics: tfVault.metrics,
      currentChatRooms: latestPoint.totalChatRooms || 0,
      currentChatTurns: latestPoint.totalChatTurns || 0,
      chatTurnsGain: Math.max(0, (latestPoint.totalChatTurns || 0) - (baselinePoint.totalChatTurns || 0))
    },
    skillBreakdown,
    timeline: (inWindow.length > 0 ? inWindow : points.slice(-24)).map((p) => ({
      recordedAt: p.recordedAt,
      totalXp: p.totalXp,
      totalLevels: p.totalLevels,
      bagUnits: p.bagUnits,
      tempestBuilderCrystals: p.tempestBuilderCrystals || 0
    }))
  };
}