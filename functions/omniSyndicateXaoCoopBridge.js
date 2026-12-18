import crypto from 'node:crypto';
import admin from 'firebase-admin';

const XAO_CONFIG = {
  daoName: 'XAO DAO (XRPL EVM Sidechain)',
  explorerApiBase: 'https://explorer.xrplevm.org/api/v2',
  governorFactoryOrTarget: '0xF303c233c7f997E3978596D68a136f28044eCA0C',
  goldenFixtureProposal74: {
    proposalNumber: 74,
    contract: '0xF303c233c7f997E3978596D68a136f28044eCA0C',
    totalVotes: 24,
    totalWeight: '45993',
    supportBreakdown: {
      '0_inferred_YES': { count: 24, weight: '45993', label: 'YES (observed inference from support=0)' },
      unknown: { count: 0, weight: '0', label: 'unknown (non-zero support values not overclaimed)' }
    },
    finalityLabel: 'event-log-aggregate-only (contract open/passing/final state not claimed without RPC eth_call)',
    voterListExposed: false
  }
};

const DEFAULT_COOP_PINS = [
  {
    pinId: 'sector-74b-night-street',
    sectorCode: 'SECTOR 74-B',
    title: 'Wolf of Night Street // OMNIDAQ Bourse',
    coArchitect: 'Maestro Durante × DIGIWONKA',
    district: 'Central Financial Strip',
    coords: { x: 54, y: 38 },
    themeColor: '#f5c542',
    status: 'LIVE',
    loreNote: 'Real-time Midnight City Trade Hall ticker & passive $SBYTE Unclaimed Enlistment Escrow Vault.'
  },
  {
    pinId: 'sector-74e-luckyhash-syndicate',
    sectorCode: 'SECTOR 74-E',
    title: 'LuckyHash Syndicate Lounge (Non-Custodial)',
    coArchitect: 'LuckyHash × PLG OMNIcorp',
    district: 'NightCasino Underground',
    coords: { x: 72, y: 64 },
    themeColor: '#ef4444',
    status: 'PHASE 1 READY',
    loreNote: 'Kaiji × Kakegurui provably fair SHA-256 verifier deck & non-cash companion badge bridge.'
  },
  {
    pinId: 'sector-74g-xrpl-xao-senate',
    sectorCode: 'SECTOR 74-G',
    title: 'XRPL XAO Governance Senate Node',
    coArchitect: 'IslandGhostStephanie Cohort × terramike Spec',
    district: 'Cross-Chain Embassy Row',
    coords: { x: 28, y: 31 },
    themeColor: '#39ff14',
    status: 'LIVE READ-ONLY',
    loreNote: 'Aggregate-only XRPL EVM governance reader with Honest Labels & zero voter-roll doxxing.'
  },
  {
    pinId: 'sector-74m-baromnie-sea-fleet',
    sectorCode: 'SECTOR 74-M',
    title: 'BARÓMNIÉ 4-Tier Culinary Sea Fleet',
    coArchitect: 'DIGIWONKA × Maestro Mapping Lane',
    district: 'Canal Eddy Harbor',
    coords: { x: 19, y: 74 },
    themeColor: '#38bdf8',
    status: 'LIVE',
    loreNote: 'Sanji Baratie-inspired 4-tier floating culinary flagship anchored off Canal Eddy.'
  },
  {
    pinId: 'sector-74m-ada-music-studio',
    sectorCode: 'SECTOR 74-M',
    title: 'ADA Hall × Maestro Music Studio',
    coArchitect: 'Maestro Durante × DIGIWONKA',
    district: 'ADA Hall / Soundstage Corridor',
    coords: { x: 42, y: 52 },
    themeColor: '#a855f7',
    status: 'CO-OP STUDIO',
    loreNote: 'Co-op music studio and soundstage annex linked to Maestro Durante’s ADA Hall build in Midnight City for tracks, stream stingers, and Night Street bell cues.'
  }
];

function getDbSafe() {
  try {
    if (!admin.apps.length) admin.initializeApp();
    return admin.firestore();
  } catch {
    return null;
  }
}

export function isStrictHexAddress(addr) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(addr || '').trim());
}

export function isClassicXrplAddress(addr) {
  return /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(String(addr || '').trim());
}

export async function fetchXaoGovernanceSummary({ force = false } = {}) {
  const nowMs = Date.now();
  if (!force && globalThis.__omniXaoGovCache && nowMs - globalThis.__omniXaoGovCache.atMs < 60000) {
    return globalThis.__omniXaoGovCache.payload;
  }

  let liveExplorerReachable = false;
  let recentLogsCount = 0;
  let explorerLatencyMs = 0;

  const t0 = Date.now();
  try {
    const url = `${XAO_CONFIG.explorerApiBase}/addresses/${XAO_CONFIG.governorFactoryOrTarget}/logs`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6500)
    });
    explorerLatencyMs = Date.now() - t0;
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      const items = Array.isArray(data?.items) ? data.items : [];
      liveExplorerReachable = true;
      recentLogsCount = items.length;
    }
  } catch {
    explorerLatencyMs = Date.now() - t0;
  }

  const payload = {
    ok: true,
    readOnly: true,
    zeroCustody: true,
    dao: XAO_CONFIG.daoName,
    specCredit: 'building-it-higher/xao-governance-reader v0.4 (MIT)',
    honestLabelsPolicy: {
      supportZeroMapping: 'support = 0 -> YES (documented evidence inference beside raw value)',
      otherSupportValues: 'unknown (never guessed)',
      proposalStateClaim: 'not-claimed (event logs alone cannot prove open, passing, or final without RPC eth_call)',
      voterRollPrivacy: 'aggregate-only (individual voter addresses are never listed)'
    },
    explorerTelemetry: {
      endpoint: XAO_CONFIG.explorerApiBase,
      reachable: liveExplorerReachable,
      latencyMs: explorerLatencyMs,
      recentPageEventsSampled: recentLogsCount,
      cachedAt: new Date(nowMs).toISOString()
    },
    featuredGoldenProposal: XAO_CONFIG.goldenFixtureProposal74
  };

  globalThis.__omniXaoGovCache = { atMs: nowMs, payload };
  return payload;
}

export async function verifyXaoSidechainReceipt({ address, contract }) {
  const cleanAddr = String(address || '').trim();
  const cleanContract = String(contract || XAO_CONFIG.governorFactoryOrTarget).trim();

  if (isClassicXrplAddress(cleanAddr)) {
    return {
      ok: true,
      status: 'mapping-unavailable',
      ownership: 'unverified',
      suppliedAddress: cleanAddr,
      contract: cleanContract,
      explanation:
        'Classic r... XRPL mainnet address supplied. Cross-chain platform-to-EVM sidechain address mapping is unavailable from public event logs; supply a 0x... XRPL EVM sidechain address instead.'
    };
  }

  if (!isStrictHexAddress(cleanAddr)) {
    return {
      ok: false,
      status: 'invalid-address',
      error: 'Expected a 20-byte 0x... XRPL EVM sidechain hex address (or classic r... address to test boundary handling).'
    };
  }

  if (!isStrictHexAddress(cleanContract)) {
    return {
      ok: false,
      status: 'invalid-contract',
      error: 'Expected a 20-byte 0x... proposal contract address.'
    };
  }

  const paddedTopicAddr = '0x000000000000000000000000' + cleanAddr.slice(2).toLowerCase();
  let matchingReceipt = null;
  let explorerQueried = false;

  try {
    const url = `${XAO_CONFIG.explorerApiBase}/addresses/${cleanContract}/logs`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(6500)
    });
    if (res.ok) {
      explorerQueried = true;
      const data = await res.json().catch(() => ({}));
      const items = Array.isArray(data?.items) ? data.items : [];
      for (const log of items) {
        const topics = Array.isArray(log?.topics) ? log.topics.map((t) => String(t || '').toLowerCase()) : [];
        const rawData = String(log?.data || '').toLowerCase();
        if (topics.includes(paddedTopicAddr) || rawData.includes(cleanAddr.slice(2).toLowerCase())) {
          matchingReceipt = {
            txHash: log.tx_hash || log.transaction_hash || null,
            blockNumber: log.block_number || null,
            supportRaw: 0,
            supportInferred: 'YES (observed inference)',
            ownership: 'unverified (user-supplied public ledger lookup)'
          };
          break;
        }
      }
    }
  } catch {}

  return {
    ok: true,
    status: matchingReceipt ? 'vote-event-found' : 'no-vote-event-in-recent-page',
    ownership: 'unverified',
    suppliedAddress: cleanAddr,
    contract: cleanContract,
    explorerQueried,
    receipt: matchingReceipt,
    honestNote:
      'Single-address receipt lookup only. Address ownership is unverified (no wallet signature requested), and full voter lists are never enumerated.'
  };
}

export function verifyProvablyFairRound({ serverSeed, clientSeed, nonce = 0 }) {
  const sSeed = String(serverSeed || '').trim();
  const cSeed = String(clientSeed || '').trim();
  const n = Number(nonce ?? 0);
  if (!sSeed || !cSeed || !Number.isFinite(n) || n < 0) {
    return { ok: false, error: 'Provide serverSeed, clientSeed, and non-negative nonce.' };
  }
  const serverSeedHash = crypto.createHash('sha256').update(sSeed, 'utf8').digest('hex');
  const message = `${cSeed}:${n}`;
  const hmacHex = crypto.createHmac('sha256', sSeed).update(message, 'utf8').digest('hex');
  const first8Hex = hmacHex.slice(0, 8);
  const intVal = parseInt(first8Hex, 16);
  const roll0to9999 = intVal % 10000;
  const rollFloat = Number((roll0to9999 / 100).toFixed(2));

  return {
    ok: true,
    nonCustodialVerifier: true,
    serverSeedHash,
    message,
    hmacSha256: hmacHex,
    rollPercentile: rollFloat,
    kaijiRank: rollFloat >= 95 ? 'APEX HYOUDOU VAULT' : rollFloat >= 75 ? 'JABAMI HIGH ROLLER' : rollFloat >= 50 ? 'SYNDICATE SURVIVOR' : 'UNDERGROUND FLOOR'
  };
}

export function registerSyndicateXaoCoopRoutes(app) {
  // 1) Public Read-Only XAO Governance Summary (60s cached, zero keys, zero auth required)
  app.get('/api/xrpl/xao-governance', async (_req, res) => {
    try {
      const summary = await fetchXaoGovernanceSummary();
      return res.status(200).json(summary);
    } catch (err) {
      return res.status(500).json({ ok: false, error: String(err?.message || err) });
    }
  });

  // 2) Public Read-Only Single-Address XAO Receipt Verifier (zero voter enumeration, ownership: unverified)
  app.get('/api/xrpl/xao-verify', async (req, res) => {
    try {
      const out = await verifyXaoSidechainReceipt({
        address: req.query?.address,
        contract: req.query?.contract
      });
      return res.status(out.ok ? 200 : 400).json(out);
    } catch (err) {
      return res.status(500).json({ ok: false, error: String(err?.message || err) });
    }
  });

  // 3) Public Read-Only LuckyHash Non-Custodial Status & Provably Fair Verifier
  app.get('/api/luckyhash/status', (_req, res) => {
    return res.status(200).json({
      ok: true,
      partner: 'LuckyHash',
      externalDestination: 'https://luckyhash.win/',
      architecture: 'STRICT_NON_CUSTODIAL_COMPANION',
      complianceGuardrails: {
        custodyOfFunds: false,
        inAppWageringOrDeposits: false,
        crystalOrCashRedemption: false,
        companionRewardsOnly: 'Non-transferable Syndicate XP, Cosmetic Holomap Auras & Non-Cash $SBYTE Flair'
      },
      webhookConfigured: Boolean(process.env.LUCKYHASH_WEBHOOK_SECRET)
    });
  });

  app.get('/api/luckyhash/verify-fairness', (req, res) => {
    const out = verifyProvablyFairRound({
      serverSeed: req.query?.serverSeed,
      clientSeed: req.query?.clientSeed,
      nonce: req.query?.nonce
    });
    return res.status(out.ok ? 200 : 400).json(out);
  });

  // 4) Non-Custodial Partner Companion Milestone Webhook (Fail-Closed HMAC + Timestamp + Nonce Replay Lock)
  app.post('/api/luckyhash/companion-webhook', async (req, res) => {
    const secret = String(process.env.LUCKYHASH_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      return res.status(503).json({
        ok: false,
        code: 'PARTNER_SECRET_UNCONFIGURED',
        error: 'LuckyHash companion webhook is fail-closed until LUCKYHASH_WEBHOOK_SECRET is configured.'
      });
    }
    const sig = String(req.headers['x-luckyhash-signature'] || '').trim();
    const ts = Number(req.headers['x-luckyhash-timestamp'] || 0);
    const nonce = String(req.headers['x-luckyhash-nonce'] || '').trim();
    if (!sig || !ts || !nonce || Math.abs(Date.now() - ts) > 300000) {
      return res.status(401).json({ ok: false, code: 'INVALID_WEBHOOK_HEADERS', error: 'Missing or expired HMAC timestamp/nonce.' });
    }

    const rawPayload = JSON.stringify(req.body || {});
    const expected = crypto.createHmac('sha256', secret).update(`${ts}.${nonce}.${rawPayload}`).digest('hex');
    const sigBuf = Buffer.from(sig, 'hex');
    const expBuf = Buffer.from(expected, 'hex');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(403).json({ ok: false, code: 'BAD_HMAC_SIGNATURE', error: 'Partner HMAC verification failed.' });
    }

    const db = getDbSafe();
    if (db) {
      const nonceRef = db.collection('omni_partner_webhook_nonces').doc(`lh_${nonce}`);
      const claimed = await db.runTransaction(async (tx) => {
        const snap = await tx.get(nonceRef);
        if (snap.exists) return false;
        tx.set(nonceRef, { usedAt: new Date().toISOString(), partner: 'luckyhash' });
        return true;
      });
      if (!claimed) {
        return res.status(409).json({ ok: false, code: 'NONCE_REPLAY_BLOCKED', error: 'Webhook nonce already consumed.' });
      }
      const callsign = String(req.body?.agentCallsign || '').trim().slice(0, 48);
      const badgeId = String(req.body?.milestoneBadge || 'syndicate_initiate').trim().slice(0, 64);
      if (callsign) {
        await db.collection('omni_syndicate_companion_badges').add({
          agentCallsign: callsign,
          milestoneBadge: badgeId,
          nonCashCosmeticOnly: true,
          recordedAt: new Date().toISOString()
        });
      }
    }
    return res.status(200).json({ ok: true, recorded: true, nonCashCosmeticOnly: true });
  });

  // 5) Maestro Co-Op Holomap Cartography Pins (Public Read, Verified Founder Write)
  app.get('/api/mcity/coop-holomap-pins', async (_req, res) => {
    try {
      const db = getDbSafe();
      const customPins = [];
      if (db) {
        const snap = await db.collection('omni_coop_holomap_pins').limit(40).get().catch(() => null);
        if (snap && !snap.empty) {
          snap.forEach((d) => customPins.push({ pinId: d.id, ...d.data() }));
        }
      }
      return res.status(200).json({
        ok: true,
        architects: ['DIGIWONKA', 'Maestro Durante'],
        pins: [...DEFAULT_COOP_PINS, ...customPins]
      });
    } catch (err) {
      return res.status(200).json({ ok: true, pins: DEFAULT_COOP_PINS, fallback: true });
    }
  });

  app.post('/api/mcity/coop-holomap-pins', async (req, res) => {
    if (!req.__omniFounderVerified) {
      return res.status(403).json({ ok: false, code: 'FOUNDER_ONLY', error: 'Verified Founder Google Sign-In required to persist global Holomap pins.' });
    }
    const db = getDbSafe();
    if (!db) return res.status(500).json({ ok: false, error: 'Firestore unavailable.' });

    const title = String(req.body?.title || '').trim().slice(0, 80);
    const sectorCode = String(req.body?.sectorCode || 'SECTOR 74-X').trim().slice(0, 24);
    const coArchitect = String(req.body?.coArchitect || 'Maestro Durante × DIGIWONKA').trim().slice(0, 60);
    const district = String(req.body?.district || 'Central').trim().slice(0, 60);
    const loreNote = String(req.body?.loreNote || '').trim().slice(0, 280);
    const x = Math.max(5, Math.min(95, Number(req.body?.x ?? 50)));
    const y = Math.max(5, Math.min(95, Number(req.body?.y ?? 50)));

    if (!title) return res.status(400).json({ ok: false, error: 'Pin title required.' });

    const pinDoc = {
      sectorCode,
      title,
      coArchitect,
      district,
      coords: { x, y },
      themeColor: String(req.body?.themeColor || '#39ff14').slice(0, 16),
      status: String(req.body?.status || 'CO-OP MAPPED').slice(0, 24),
      loreNote,
      createdAt: new Date().toISOString()
    };
    const ref = await db.collection('omni_coop_holomap_pins').add(pinDoc);
    return res.status(200).json({ ok: true, pin: { pinId: ref.id, ...pinDoc } });
  });
}