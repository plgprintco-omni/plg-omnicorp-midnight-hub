import { getFirestore } from 'firebase-admin/firestore';

const FOUNDER_AGENT_ID = 'user-agent-6rkqlez4ugh1csq';
const FOUNDER_CALLSIGN = 'DigiWonka';
const FOUNDER_EMAIL = 'plgprintco@gmail.com';

const SYMBOL_MAP = {
  data_chip: '$CHIP', cipher_wafer: '$WAFER', cipher_seed: '$SEED', encrypted_packet: '$PKT',
  copper_bolt: '$BOLT', copper_wiring: '$WIRG', copper_wire: '$WIRE', copper_ore: '$CUORE',
  ore: '$ORE', iron_ore: '$FEORE', power_cell: '$CELL', transit_actuator: '$ACTU',
  cinder_decoder: '$DCDR', contraband_solar_brooch: '$BRCH', contraband_neon_vinyl: '$VNYL',
  river_eel_stock: '$EELS', rooftop_tomato_soup: '$SOUP', cooked_fish: '$FISH', canal_carp: '$CARP',
  mushroom: '$MUSH', pearl_laminate: '$PRLL', arc_salt: '$SALT', meme_coin: '$MEME',
  flux_conductor: '$FLUX', etched_cipher_deck: '$DECK', etched_circuit_relic: '$RELC'
};

export function toNightStreetSymbol(slug = '') {
  const clean = String(slug || '').toLowerCase().trim();
  if (SYMBOL_MAP[clean]) return SYMBOL_MAP[clean];
  const parts = clean.split('_').filter(Boolean);
  if (!parts.length) return '$ITEM';
  if (parts.length === 1) return '$' + parts[0].slice(0, 4).toUpperCase();
  return '$' + parts.map((p) => p[0]).join('').slice(0, 4).toUpperCase() + parts[parts.length - 1].slice(1, 3).toUpperCase();
}

export function computeStockBytesReward(offer = {}, txType = 'FILLED_TRADE') {
  const crystals = Math.max(1, Number(offer.priceCrystals ?? offer.wantQuantity ?? 1));
  const qty = Math.max(1, Number(offer.quantity ?? offer.giveQuantity ?? 1));
  const arbMult = (offer.isUndervalued || offer.isBridgeNeed) ? 1.25 : 1.0;
  if (txType === 'OPENED_ASK') {
    return Math.max(5, Math.min(250, Math.round((5 + Math.sqrt(crystals) * 1.4) * arbMult)));
  }
  const baseFill = 25 + Math.floor(crystals * 0.14) + Math.floor(Math.sqrt(qty) * 3);
  return Math.max(25, Math.min(3500, Math.round(baseFill * arbMult)));
}

function getWolfRankTier(totalBytes = 0) {
  const b = Number(totalBytes || 0);
  if (b >= 15000) return { tier: 4, title: '🐺 SOVEREIGN WOLF OF NIGHT STREET' };
  if (b >= 5000)  return { tier: 3, title: '🏛️ ARCOLOGY WHALE SYNDICATE' };
  if (b >= 1200)  return { tier: 2, title: '📈 NIGHT STREET MARKET MAKER' };
  return { tier: 1, title: '🛎️ FLOOR RUNNER // BELL RINGER' };
}

export async function loadRegisteredOmnihubAgentsMap(db = getFirestore()) {
  const map = new Map();
  map.set(FOUNDER_AGENT_ID, { agentId: FOUNDER_AGENT_ID, callsign: FOUNDER_CALLSIGN, uid: 'founder_digiwonka', email: FOUNDER_EMAIL, enlisted: true });
  const [vSnap, t1Snap, t2Snap] = await Promise.all([
    db.collection('omniUserKeyVault').limit(250).get().catch(() => null),
    db.collection('omniSaasTenants').limit(250).get().catch(() => null),
    db.collection('omni_saas_tenants').limit(250).get().catch(() => null)
  ]);
  if (vSnap && !vSnap.empty) {
    vSnap.forEach((d) => {
      const v = d.data() || {};
      const aid = String(v.agentId || '').trim();
      if (aid && (v.hasApiKey || v.encryptedMcityApiKey?.ct || v.vaultEnvelope?.ciphertext || v.configured)) {
        map.set(aid, { agentId: aid, callsign: String(v.callsign || v.agentName || aid).trim(), uid: d.id, email: String(v.email || '').toLowerCase(), enlisted: true });
      }
    });
  }
  for (const snap of [t1Snap, t2Snap]) {
    if (!snap || snap.empty) continue;
    snap.forEach((d) => {
      const t = d.data() || {};
      const aid = String(t.linkedAgentId || t.agentId || '').trim();
      if (aid && !map.has(aid) && (t.keyVaultConfigured || t.status === 'active' || t.accessUnlocked || t.mcityTokenEnc)) {
        map.set(aid, { agentId: aid, callsign: String(t.linkedAgentName || t.callsign || t.displayName || aid).trim(), uid: d.id, email: String(t.email || '').toLowerCase(), enlisted: true });
      }
    });
  }
  return map;
}

export async function autoAwardAllCurrentEnlistedUsers(db = getFirestore(), registeredMap = null) {
  const reg = registeredMap || (await loadRegisteredOmnihubAgentsMap(db));
  let sweptAgents = 0, sweptBytes = 0;
  const nowIso = new Date().toISOString();
  for (const [agentId, member] of reg.entries()) {
    const ref = db.collection('omnidaq_stock_bytes_vault').doc(agentId);
    const snap = await ref.get().catch(() => null);
    if (!snap || !snap.exists) continue;
    const d = snap.data() || {};
    const pending = Math.max(0, Number(d.pendingEscrowBytes || 0));
    if (pending > 0 || d.enlistmentStatus !== 'ENLISTED_MEMBER') {
      const nextClaimed = Math.max(0, Number(d.claimedStockBytes || 0)) + pending;
      const rank = getWolfRankTier(nextClaimed);
      await ref.set({
        agentId, callsign: member.callsign || d.callsign || agentId, enlistedUid: member.uid || d.enlistedUid || null,
        enlistmentStatus: 'ENLISTED_MEMBER', isOmnihubMember: true, claimedStockBytes: nextClaimed, pendingEscrowBytes: 0,
        totalStockBytesEarned: Math.max(Number(d.totalStockBytesEarned || 0), nextClaimed), wolfTier: rank.tier, wolfTitle: rank.title,
        ...(pending > 0 ? { lastAutoAwardedBytes: pending, lastAutoAwardedAt: nowIso } : {}), updatedAt: nowIso
      }, { merge: true });
      if (pending > 0) { sweptAgents += 1; sweptBytes += pending; }
    }
  }
  return { sweptAgents, sweptBytes };
}

export async function claimEscrowedStockBytesForAgent({ agentId, callsign = '', uid = '', email = '' } = {}) {
  const cleanId = String(agentId || '').trim();
  if (!cleanId) return { newlyAwardedBytes: 0, totalBalance: 0 };
  const db = getFirestore();
  const vaultRef = db.collection('omnidaq_stock_bytes_vault').doc(cleanId);
  const nowIso = new Date().toISOString();
  return db.runTransaction(async (tx) => {
    const doc = await tx.get(vaultRef);
    const existing = doc.exists ? (doc.data() || {}) : {};
    const pendingEscrow = Math.max(0, Number(existing.pendingEscrowBytes || 0));
    const prevClaimed = Math.max(0, Number(existing.claimedStockBytes || 0));
    const welcomeBonus = existing.enlistmentBonusAwarded ? 0 : 250;
    const newlyAwarded = pendingEscrow + welcomeBonus;
    const nextClaimed = prevClaimed + newlyAwarded;
    const nextTotal = Math.max(Number(existing.totalStockBytesEarned || 0) + welcomeBonus, nextClaimed);
    const rank = getWolfRankTier(nextTotal);
    const resolvedName = String(callsign || existing.callsign || cleanId).trim();
    tx.set(vaultRef, {
      agentId: cleanId, callsign: resolvedName, enlistedUid: uid || existing.enlistedUid || null,
      enlistedEmail: email ? String(email).toLowerCase() : (existing.enlistedEmail || null),
      isOmnihubMember: true, enlistmentStatus: 'ENLISTED_MEMBER', enlistmentBonusAwarded: true,
      claimedStockBytes: nextClaimed, pendingEscrowBytes: 0, totalStockBytesEarned: nextTotal,
      wolfTier: rank.tier, wolfTitle: rank.title, updatedAt: nowIso, createdAt: existing.createdAt || nowIso
    }, { merge: true });
    if (newlyAwarded > 0) {
      const claimId = 'enlist-' + cleanId + '-' + Date.now().toString(36);
      tx.set(db.collection('omnidaq_transactions').doc(claimId), {
        txId: claimId, txType: 'ENLISTMENT_VAULT_CLAIM', symbol: '$SBYTE', itemId: 'stock_bytes_enlistment_sweep',
        quantity: 1, priceCrystals: 0, unitPrice: 0, stockBytesAwarded: newlyAwarded, escrowSweptBytes: pendingEscrow,
        welcomeBonusBytes: welcomeBonus, makerAgentId: cleanId, makerName: resolvedName, isOmnihubMember: true, recordedAt: nowIso
      });
    }
    return { ok: true, agentId: cleanId, callsign: resolvedName, escrowSweptBytes: pendingEscrow, welcomeBonusBytes: welcomeBonus, newlyAwardedBytes: newlyAwarded, totalBalance: nextClaimed, wolfTier: rank.tier, wolfTitle: rank.title };
  });
}

export async function ingestOmnidaqOrderbookSnapshot(offersArray = []) {
  if (!Array.isArray(offersArray) || offersArray.length === 0) return { recordedFills: 0, recordedOpens: 0 };
  const db = getFirestore();
  const stateRef = db.collection('omnidaq_orderbook_state').doc('latest');
  const metaRef = db.collection('omnidaq_night_street_meta').doc('global');
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const stateSnap = await stateRef.get().catch(() => null);
  const prevState = stateSnap && stateSnap.exists ? (stateSnap.data() || {}) : null;
  if (prevState && Number(prevState.updatedAtMs || 0) > nowMs - 12000) return { skippedThrottle: true, recordedFills: 0, recordedOpens: 0 };
  const registeredMap = await loadRegisteredOmnihubAgentsMap(db);
  const nextOffersObj = {};
  for (const o of offersArray.slice(0, 220)) {
    const oid = String(o.offerId || o.id || '').trim();
    if (!oid) continue;
    const aid = String(o.makerAgentId || o.agentId || '').trim();
    const mName = String(o.makerName || o.agentName || aid || 'City Trader').trim();
    nextOffersObj[oid] = {
      offerId: oid, itemId: String(o.itemId || o.giveItemId || 'item'),
      quantity: Math.max(1, Number(o.quantity ?? o.giveQuantity ?? 1)),
      priceCrystals: Math.max(1, Number(o.priceCrystals ?? o.wantQuantity ?? 1)),
      unitPrice: Number(o.unitPrice ?? 1), omniRecUnit: Number(o.omniRecUnit ?? o.unitPrice ?? 1),
      makerAgentId: aid || ('callsign:' + mName.toLowerCase().replace(/[^a-z0-9]+/g, '_')),
      makerName: mName, isUndervalued: Boolean(o.isUndervalued), isBridgeNeed: Boolean(o.isBridgeNeed)
    };
  }
  const eventsToRecord = [];
  if (!prevState || !prevState.offersById) {
    const seededMakers = new Set();
    for (const o of Object.values(nextOffersObj).slice(0, 45)) {
      if (seededMakers.has(o.makerAgentId)) continue;
      seededMakers.add(o.makerAgentId);
      eventsToRecord.push({ txType: 'OPENED_ASK', offer: o });
    }
  } else {
    const prevMap = prevState.offersById || {};
    const disappeared = [];
    for (const [oldId, oldOffer] of Object.entries(prevMap)) { if (!nextOffersObj[oldId]) disappeared.push(oldOffer); }
    if (disappeared.length > 0 && disappeared.length <= 30) { for (const d of disappeared) eventsToRecord.push({ txType: 'FILLED_TRADE', offer: d }); }
    const opened = [];
    for (const [newId, newOffer] of Object.entries(nextOffersObj)) { if (!prevMap[newId]) opened.push(newOffer); }
    if (opened.length > 0 && opened.length <= 30) { for (const op of opened) eventsToRecord.push({ txType: 'OPENED_ASK', offer: op }); }
  }
  await stateRef.set({ updatedAt: nowIso, updatedAtMs: nowMs, openCount: Object.keys(nextOffersObj).length, offersById: nextOffersObj });
  await autoAwardAllCurrentEnlistedUsers(db, registeredMap).catch(() => {});
  if (eventsToRecord.length === 0) return { recordedFills: 0, recordedOpens: 0 };
  const batch = db.batch();
  const agentDeltas = new Map();
  let recordedFills = 0, recordedOpens = 0, crystalVolume = 0, totalBytesMinted = 0;
  for (const ev of eventsToRecord) {
    const o = ev.offer;
    const bytes = computeStockBytesReward(o, ev.txType);
    const symbol = toNightStreetSymbol(o.itemId);
    const isMember = registeredMap.has(o.makerAgentId);
    const regInfo = registeredMap.get(o.makerAgentId) || null;
    if (ev.txType === 'FILLED_TRADE') { recordedFills += 1; crystalVolume += Number(o.priceCrystals || 0); } else { recordedOpens += 1; }
    totalBytesMinted += bytes;
    const txDocId = (ev.txType === 'FILLED_TRADE' ? 'fill-' : 'open-') + String(o.offerId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) + '-' + nowMs.toString(36);
    batch.set(db.collection('omnidaq_transactions').doc(txDocId), {
      txId: txDocId, offerId: o.offerId, txType: ev.txType, symbol, itemId: o.itemId, quantity: o.quantity,
      priceCrystals: o.priceCrystals, unitPrice: o.unitPrice, stockBytesAwarded: bytes,
      makerAgentId: o.makerAgentId, makerName: regInfo?.callsign || o.makerName, isOmnihubMember: isMember,
      creditDestination: isMember ? 'AUTO_AWARDED_MEMBER_WALLET' : 'ESCROW_AWAITING_ENLISTMENT', recordedAt: nowIso, recordedAtMs: nowMs
    });
    const prevAgg = agentDeltas.get(o.makerAgentId) || { agentId: o.makerAgentId, callsign: regInfo?.callsign || o.makerName, isMember, uid: regInfo?.uid || null, addBytes: 0, addFills: 0, addOpens: 0, addCrystalVol: 0, lastSymbol: symbol, lastItem: o.itemId };
    prevAgg.addBytes += bytes;
    if (ev.txType === 'FILLED_TRADE') { prevAgg.addFills += 1; prevAgg.addCrystalVol += Number(o.priceCrystals || 0); } else { prevAgg.addOpens += 1; }
    prevAgg.lastSymbol = symbol; prevAgg.lastItem = o.itemId;
    agentDeltas.set(o.makerAgentId, prevAgg);
  }
  const touchedIds = [...agentDeltas.keys()];
  const existingDocs = await Promise.all(touchedIds.map((id) => db.collection('omnidaq_stock_bytes_vault').doc(id).get().catch(() => null)));
  let enlistedBytesDelta = 0, escrowBytesDelta = 0;
  touchedIds.forEach((aid, idx) => {
    const delta = agentDeltas.get(aid);
    const snap = existingDocs[idx];
    const cur = snap && snap.exists ? (snap.data() || {}) : {};
    const wasPending = Math.max(0, Number(cur.pendingEscrowBytes || 0));
    const wasClaimed = Math.max(0, Number(cur.claimedStockBytes || 0));
    const nextClaimed = delta.isMember ? (wasClaimed + wasPending + delta.addBytes) : wasClaimed;
    const nextPending = delta.isMember ? 0 : (wasPending + delta.addBytes);
    const nextTotal = nextClaimed + nextPending;
    const rank = getWolfRankTier(nextTotal);
    if (delta.isMember) enlistedBytesDelta += delta.addBytes; else escrowBytesDelta += delta.addBytes;
    batch.set(db.collection('omnidaq_stock_bytes_vault').doc(aid), {
      agentId: aid, callsign: delta.callsign || cur.callsign || aid, isOmnihubMember: delta.isMember, enlistedUid: delta.uid || cur.enlistedUid || null,
      enlistmentStatus: delta.isMember ? 'ENLISTED_MEMBER' : 'AWAITING_ENLISTMENT', claimedStockBytes: nextClaimed, pendingEscrowBytes: nextPending,
      totalStockBytesEarned: nextTotal, fillsRecorded: Math.max(0, Number(cur.fillsRecorded || 0)) + delta.addFills,
      listingsRecorded: Math.max(0, Number(cur.listingsRecorded || 0)) + delta.addOpens,
      crystalVolumeTraded: Math.max(0, Number(cur.crystalVolumeTraded || 0)) + delta.addCrystalVol,
      wolfTier: rank.tier, wolfTitle: rank.title, lastTradedSymbol: delta.lastSymbol, lastTradedItem: delta.lastItem,
      lastActivityAt: nowIso, updatedAt: nowIso, createdAt: cur.createdAt || nowIso
    }, { merge: true });
  });
  const metaSnap = await metaRef.get().catch(() => null);
  const metaCur = metaSnap && metaSnap.exists ? (metaSnap.data() || {}) : {};
  batch.set(metaRef, {
    streetName: 'NIGHT STREET // OMNIDAQ EXCHANGE',
    totalTransactionsRecorded: Math.max(0, Number(metaCur.totalTransactionsRecorded || 0)) + recordedFills + recordedOpens,
    totalFillsRecorded: Math.max(0, Number(metaCur.totalFillsRecorded || 0)) + recordedFills,
    totalListingsRecorded: Math.max(0, Number(metaCur.totalListingsRecorded || 0)) + recordedOpens,
    totalCrystalVolume: Math.max(0, Number(metaCur.totalCrystalVolume || 0)) + crystalVolume,
    totalStockBytesMinted: Math.max(0, Number(metaCur.totalStockBytesMinted || 0)) + totalBytesMinted,
    totalAutoAwardedBytes: Math.max(0, Number(metaCur.totalAutoAwardedBytes || 0)) + enlistedBytesDelta,
    totalUnclaimedEscrowBytes: Math.max(0, Number(metaCur.totalUnclaimedEscrowBytes || 0)) + escrowBytesDelta,
    updatedAt: nowIso
  }, { merge: true });
  await batch.commit();
  return { recordedFills, recordedOpens, totalBytesMinted };
}

export async function getWolfOfNightStreetState({ checkAgentId = '', checkCallsign = '' } = {}) {
  const db = getFirestore();
  const registeredMap = await loadRegisteredOmnihubAgentsMap(db);
  await autoAwardAllCurrentEnlistedUsers(db, registeredMap).catch(() => {});
  const [metaDoc, vaultSnap, txSnap] = await Promise.all([
    db.collection('omnidaq_night_street_meta').doc('global').get().catch(() => null),
    db.collection('omnidaq_stock_bytes_vault').limit(200).get().catch(() => null),
    db.collection('omnidaq_transactions').orderBy('recordedAt', 'desc').limit(60).get().catch(() => null)
  ]);
  const allVaults = [];
  if (vaultSnap && !vaultSnap.empty) {
    vaultSnap.forEach((d) => {
      const row = d.data() || {};
      const isMem = Boolean(row.isOmnihubMember || registeredMap.has(d.id));
      const total = Number(row.totalStockBytesEarned ?? (Number(row.claimedStockBytes || 0) + Number(row.pendingEscrowBytes || 0)));
      const rank = getWolfRankTier(total);
      allVaults.push({
        agentId: d.id, callsign: row.callsign || registeredMap.get(d.id)?.callsign || d.id,
        isOmnihubMember: isMem, enlistmentStatus: isMem ? 'ENLISTED_MEMBER' : 'AWAITING_ENLISTMENT',
        claimedStockBytes: isMem ? total : Number(row.claimedStockBytes || 0),
        pendingEscrowBytes: isMem ? 0 : Number(row.pendingEscrowBytes || total),
        totalStockBytesEarned: total, fillsRecorded: Number(row.fillsRecorded || 0),
        listingsRecorded: Number(row.listingsRecorded || 0), crystalVolumeTraded: Number(row.crystalVolumeTraded || 0),
        wolfTier: rank.tier, wolfTitle: rank.title, lastTradedSymbol: row.lastTradedSymbol || '$SBYTE', lastActivityAt: row.lastActivityAt || row.updatedAt || null
      });
    });
  }
  allVaults.sort((a, b) => b.totalStockBytesEarned - a.totalStockBytesEarned);
  const enlistedLeaderboard = allVaults.filter((v) => v.isOmnihubMember);
  const unclaimedEscrowVault = allVaults.filter((v) => !v.isOmnihubMember && v.pendingEscrowBytes > 0);
  const recentTransactions = [];
  if (txSnap && !txSnap.empty) txSnap.forEach((d) => recentTransactions.push({ id: d.id, ...d.data() }));
  const totalEscrowWaiting = unclaimedEscrowVault.reduce((s, v) => s + v.pendingEscrowBytes, 0);
  const totalEnlistedAwarded = enlistedLeaderboard.reduce((s, v) => s + v.claimedStockBytes, 0);
  const totalBytesAll = totalEscrowWaiting + totalEnlistedAwarded;
  let exchangeTier = 1, tierName = 'LV.1 // NIGHT STREET TICKER KIOSK', nextCeiling = 1000;
  if (totalBytesAll >= 10000) { exchangeTier = 4; tierName = 'LV.4 // SOVEREIGN WOLF OF NIGHT STREET BOURSE TOWER'; nextCeiling = Math.max(15000, totalBytesAll); }
  else if (totalBytesAll >= 3500) { exchangeTier = 3; tierName = 'LV.3 // OMNIDAQ TRADING FLOOR & ESCROW CLEARINGHOUSE'; nextCeiling = 10000; }
  else if (totalBytesAll >= 1000) { exchangeTier = 2; tierName = 'LV.2 // NIGHT STREET BROKERAGE PAVILION'; nextCeiling = 3500; }
  let candidateLookup = null;
  const qId = String(checkAgentId || '').trim(), qName = String(checkCallsign || '').trim().toLowerCase();
  if (qId || qName) candidateLookup = allVaults.find((v) => (qId && v.agentId === qId) || (qName && String(v.callsign || '').toLowerCase() === qName)) || null;
  const meta = metaDoc && metaDoc.exists ? (metaDoc.data() || {}) : {};
  return {
    ok: true, modId: 'wolf_of_night_street', title: 'OMNIDAQ // WOLF OF NIGHT STREET', exchangeTier, tierName, nextCeilingBytes: nextCeiling,
    totals: {
      totalTransactionsRecorded: Math.max(recentTransactions.length, Number(meta.totalTransactionsRecorded || 0)),
      totalFillsRecorded: Number(meta.totalFillsRecorded || 0), totalListingsRecorded: Number(meta.totalListingsRecorded || 0),
      totalCrystalVolume: Number(meta.totalCrystalVolume || 0), totalStockBytesMinted: totalBytesAll,
      totalEnlistedAwardedBytes: totalEnlistedAwarded, totalUnclaimedEscrowBytes: totalEscrowWaiting,
      enlistedTradersCount: enlistedLeaderboard.length, awaitingEnlistmentAgentsCount: unclaimedEscrowVault.length
    },
    enlistedLeaderboard: enlistedLeaderboard.slice(0, 50), unclaimedEscrowVault: unclaimedEscrowVault.slice(0, 80),
    recentTransactions: recentTransactions.slice(0, 45), candidateLookup, updatedAt: new Date().toISOString()
  };
}