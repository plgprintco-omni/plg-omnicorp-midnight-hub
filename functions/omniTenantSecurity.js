// functions/omniTenantSecurity.js
// PLG OMNIcorp Inc. — v3.2 HKDF-Isolated AES-256-GCM Vault & Atomic Pending-Dues State Machine (ESM)

import crypto from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const TREASURY_AGENT_CALLSIGN = 'DigiWonka';
const TREASURY_AGENT_ID = 'user-agent-6rkqlez4ugh1csq';
const REQUIRED_DUES_CRYSTALS = 100;
const DUES_TTL_MS = 30 * 60 * 1000;

function ensureAdminInit() {
  if (getApps().length === 0) {
    initializeApp();
  }
}

/**
 * Derives a dedicated 32-byte AES-256-GCM vault key via HKDF-SHA256 domain separation,
 * cryptographically isolated from HMAC/webhook or app keys.
 */
function getDedicatedVaultKey() {
  const ikm =
    process.env.OMNI_VAULT_MASTER_SECRET ||
    process.env.OMNI_VAULT_SECRET ||
    process.env.NFC_HMAC_SECRET ||
    process.env.K_SERVICE ||
    'mc-omnihub-v3.2-fallback-ikm';

  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(String(ikm).trim(), 'utf8'),
      Buffer.from('plg-omnicorp-v3.2-vault-salt', 'utf8'),
      Buffer.from('omnihub-tenant-api-key-aes256gcm', 'utf8'),
      32
    )
  );
}

export function encryptTenantApiKey(plaintextKey, uid) {
  const key = getDedicatedVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`omnihub_tenant:${uid}`, 'utf8'));
  const encrypted = Buffer.concat([
    cipher.update(String(plaintextKey).trim(), 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return {
    v: '3.2-hkdf-gcm',
    iv: iv.toString('base64'),
    tag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

export function decryptTenantApiKey(envelope, uid) {
  if (!envelope || !envelope.ciphertext || !envelope.iv || !envelope.tag) return null;
  const key = getDedicatedVaultKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(envelope.iv, 'base64')
  );
  decipher.setAAD(Buffer.from(`omnihub_tenant:${uid}`, 'utf8'));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function normalizeOmniRoute(req) {
  const raw = String(req.originalUrl || req.url || req.path || '').split('?')[0].trim();
  const clean = raw.replace(/\/+$/, '') || '/';
  return clean.startsWith('/api/') ? clean : `/api${clean.startsWith('/') ? '' : '/'}${clean}`;
}

async function verifyBearerUser(req) {
  ensureAdminInit();
  const authHeader = String(req.headers?.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    const err = new Error('Missing Authorization Bearer ID token');
    err.status = 401;
    throw err;
  }
  return getAuth().verifyIdToken(authHeader.slice(7).trim());
}

export async function handleOmniTenantRoutes(req, res) {
  const route = normalizeOmniRoute(req);
  if (!route.startsWith('/api/tenant/')) return false;

  // Handle CORS preflight cleanly if called cross-origin
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return true;
  }

  try {
    ensureAdminInit();
    const decoded = await verifyBearerUser(req);
    const uid = decoded.uid;
    const email = String(decoded.email || '').toLowerCase();
    const isOmniAdmin = email === 'plgprintco@gmail.com';
    const db = getFirestore();
    const tenantRef = db.collection('omnihub_tenants').doc(uid);

    // 1. GET / POST /api/tenant/profile
    if (route === '/api/tenant/profile') {
      if (req.method === 'POST') {
        const body = req.body || {};
        const updates = {
          uid,
          email,
          updatedAt: FieldValue.serverTimestamp(),
        };
        if (typeof body.agentId === 'string' && body.agentId.trim()) {
          updates.agentId = body.agentId.trim();
          updates.configured = true;
        }
        if (typeof body.callsign === 'string' && body.callsign.trim()) {
          updates.callsign = body.callsign.trim();
        }
        if (typeof body.mcityApiKey === 'string' && body.mcityApiKey.trim()) {
          updates.vaultEnvelope = encryptTenantApiKey(body.mcityApiKey.trim(), uid);
          updates.hasApiKey = true;
          updates.vaultVersion = '3.2-hkdf-gcm';
        }
        await tenantRef.set(updates, { merge: true });
      }

      const snap = await tenantRef.get();
      const data = snap.exists ? snap.data() : {};

      res.status(200).json({
        ok: true,
        uid,
        email,
        isOmniAdmin,
        agentId: data.agentId || (isOmniAdmin ? TREASURY_AGENT_ID : ''),
        callsign: data.callsign || (isOmniAdmin ? TREASURY_AGENT_CALLSIGN : decoded.name || ''),
        groupVerified: Boolean(data.groupVerified || isOmniAdmin),
        duesStatus: isOmniAdmin ? 'SETTLED' : (data.duesStatus || (data.duesPaid ? 'SETTLED' : 'UNPAID')),
        duesPaid: Boolean(data.duesPaid || data.duesStatus === 'SETTLED' || isOmniAdmin),
        pendingDuesTxId: data.pendingDuesTxId || null,
        accessUnlocked: Boolean(data.accessUnlocked || data.duesStatus === 'SETTLED' || isOmniAdmin),
        configured: Boolean(data.configured || data.agentId || isOmniAdmin),
        hasApiKey: Boolean(data.vaultEnvelope || data.encryptedApiKey || data.hasApiKey || isOmniAdmin),
        vaultVersion: data.vaultVersion || '3.2-hkdf-gcm',
      });
      return true;
    }

    // 2. POST /api/tenant/vault-key
    if (route === '/api/tenant/vault-key' && req.method === 'POST') {
      const apiKey = String(req.body?.apiKey || req.body?.mcityApiKey || '').trim();
      if (!apiKey) {
        res.status(400).json({ ok: false, error: 'Missing apiKey in request body' });
        return true;
      }
      const vaultEnvelope = encryptTenantApiKey(apiKey, uid);
      await tenantRef.set(
        {
          uid,
          email,
          vaultEnvelope,
          hasApiKey: true,
          vaultVersion: '3.2-hkdf-gcm',
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      res.status(200).json({ ok: true, hasApiKey: true, vaultVersion: '3.2-hkdf-gcm' });
      return true;
    }

    // 3. POST /api/tenant/dues/initiate (Atomic Pending-State Transaction Pattern)
    if (route === '/api/tenant/dues/initiate' && req.method === 'POST') {
      const agentId = String(req.body?.agentId || '').trim();
      const callsign = String(req.body?.callsign || '').trim();
      if (!agentId) {
        res.status(400).json({ ok: false, error: 'Provide your Midnight City agentId first' });
        return true;
      }

      const duesIntent = await db.runTransaction(async (tx) => {
        const tenantSnap = await tx.get(tenantRef);
        const tData = tenantSnap.exists ? tenantSnap.data() : {};

        if (tData.duesStatus === 'SETTLED' || tData.duesPaid) {
          return { alreadySettled: true, txId: tData.settledDuesTxId || null };
        }

        const nowMs = Date.now();
        if (tData.pendingDuesTxId && tData.pendingExpiresAtMs && tData.pendingExpiresAtMs > nowMs) {
          const existingSnap = await tx.get(db.collection('omnihub_dues_ledger').doc(tData.pendingDuesTxId));
          if (existingSnap.exists && existingSnap.data().status === 'PENDING') {
            return existingSnap.data();
          }
        }

        const txId = `dues_${uid.slice(0, 8)}_${crypto.randomBytes(6).toString('hex')}`;
        const memoNonce = `OMNI-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const expiresAtMs = nowMs + DUES_TTL_MS;

        const ledgerDoc = {
          txId,
          uid,
          email,
          payerAgentId: agentId,
          payerCallsign: callsign,
          treasuryAgentId: TREASURY_AGENT_ID,
          treasuryCallsign: TREASURY_AGENT_CALLSIGN,
          expectedCrystals: REQUIRED_DUES_CRYSTALS,
          memoNonce,
          status: 'PENDING',
          createdAtMs: nowMs,
          expiresAtMs,
          createdAt: FieldValue.serverTimestamp(),
        };

        tx.set(db.collection('omnihub_dues_ledger').doc(txId), ledgerDoc);
        tx.set(
          tenantRef,
          {
            uid,
            email,
            agentId,
            callsign: callsign || tData.callsign || '',
            duesStatus: 'PENDING',
            pendingDuesTxId: txId,
            pendingExpiresAtMs: expiresAtMs,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
        return ledgerDoc;
      });

      res.status(200).json({ ok: true, duesIntent });
      return true;
    }

    // 4. POST /api/tenant/dues/confirm (Atomic Anti-Replay Settlement)
    if (route === '/api/tenant/dues/confirm' && req.method === 'POST') {
      const txId = String(req.body?.txId || '').trim();
      const externalReceiptId = String(req.body?.receiptId || req.body?.tradeOfferId || txId).trim();
      if (!txId) {
        res.status(400).json({ ok: false, error: 'Missing pending dues txId' });
        return true;
      }

      const ledgerRef = db.collection('omnihub_dues_ledger').doc(txId);
      const receiptLockRef = db.collection('omnihub_dues_receipts').doc(externalReceiptId);

      const settlement = await db.runTransaction(async (tx) => {
        const [ledgerSnap, receiptSnap] = await Promise.all([
          tx.get(ledgerRef),
          tx.get(receiptLockRef),
        ]);

        if (!ledgerSnap.exists) throw new Error('Pending dues transaction not found');
        const ledger = ledgerSnap.data();
        if (ledger.uid !== uid && !isOmniAdmin) throw new Error('Unauthorized dues transaction owner');
        if (ledger.status === 'SETTLED') return { status: 'SETTLED', txId, idempotent: true };
        if (ledger.status !== 'PENDING') throw new Error(`Cannot confirm dues in state: ${ledger.status}`);
        if (Date.now() > ledger.expiresAtMs && !isOmniAdmin) {
          tx.update(ledgerRef, { status: 'EXPIRED' });
          throw new Error('Pending dues window expired — initiate a fresh dues intent');
        }
        if (receiptSnap.exists && receiptSnap.data().txId !== txId) {
          throw new Error('Replay blocked: receiptId already claimed');
        }

        tx.set(receiptLockRef, {
          receiptId: externalReceiptId,
          txId,
          uid: ledger.uid,
          claimedAt: FieldValue.serverTimestamp(),
        });

        tx.update(ledgerRef, {
          status: 'SETTLED',
          receiptId: externalReceiptId,
          settledAt: FieldValue.serverTimestamp(),
        });

        tx.set(
          db.collection('omnihub_tenants').doc(ledger.uid),
          {
            duesStatus: 'SETTLED',
            duesPaid: true,
            accessUnlocked: true,
            settledDuesTxId: txId,
            pendingDuesTxId: null,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        return { status: 'SETTLED', txId, receiptId: externalReceiptId };
      });

      res.status(200).json({ ok: true, settlement });
      return true;
    }

    res.status(404).json({ ok: false, error: `Unknown tenant endpoint: ${route}` });
    return true;
  } catch (err) {
    const code = err.status || 400;
    console.error(`[omniTenantSecurity] ${route} error:`, err.message);
    res.status(code).json({ ok: false, error: err.message || 'Tenant security error' });
    return true;
  }
}

/**
 * Handles GET /api/mcity/agent-offers?agentId=...
 * - If Bearer token is valid & tenant has v3.2 vaultEnvelope (or admin env key), uses authenticated Midnight City API.
 * - Otherwise gracefully falls back to public Midnight City Observer trade listings with 200 OK (zero 401 console spam).
 */
export async function handleOmniAgentOffersRoute(req, res) {
  const route = normalizeOmniRoute(req);
  if (route !== '/api/mcity/agent-offers' || req.method !== 'GET') return false;

  const targetAgentId = String(req.query?.agentId || 'user-agent-6rkqlez4ugh1csq').trim();
  const mcityBase = process.env.MCITY_API_BASE || 'https://midnight.city';
  let mcityApiKey = '';
  let authMode = 'public_observer';

  // 1. Try optional Bearer token + v3.2 Vault Decryption
  try {
    const authHeader = String(req.headers?.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      ensureAdminInit();
      const decoded = await getAuth().verifyIdToken(authHeader.slice(7).trim());
      const uid = decoded.uid;
      const email = String(decoded.email || '').toLowerCase();
      const isOmniAdmin = email === 'plgprintco@gmail.com';

      const snap = await getFirestore().collection('omnihub_tenants').doc(uid).get();
      const data = snap.exists ? snap.data() : {};

      if (data.vaultEnvelope) {
        mcityApiKey = decryptTenantApiKey(data.vaultEnvelope, uid) || '';
        if (mcityApiKey) authMode = 'tenant_vault_v32';
      }
      if (!mcityApiKey && isOmniAdmin) {
        mcityApiKey =
          process.env.MCITY_API_KEY ||
          process.env.MIDNIGHT_CITY_API_KEY ||
          process.env.DIGIWONKA_API_KEY ||
          '';
        if (mcityApiKey) authMode = 'omni_admin_env';
      }
    }
  } catch (tokenErr) {
    // Expired or missing token -> degrade gracefully to public observer instead of throwing 401
    authMode = 'public_observer';
  }

  // 2. Query Midnight City Authenticated Endpoint (if key available) or Public Observer Feed
  try {
    let ownOffers = [];

    if (mcityApiKey) {
      const authRes = await fetch(
        `${mcityBase}/api/trade/offers?agentId=${encodeURIComponent(targetAgentId)}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${mcityApiKey}`,
            'x-api-key': mcityApiKey,
          },
        }
      );
      if (authRes.ok) {
        const payload = await authRes.json();
        const rawList = Array.isArray(payload?.offers)
          ? payload.offers
          : Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload)
          ? payload
          : [];
        ownOffers = rawList.filter(
          (o) =>
            !targetAgentId ||
            o.makerAgentId === targetAgentId ||
            o.sellerAgentId === targetAgentId ||
            o.agentId === targetAgentId
        );
        res.status(200).json({ ok: true, agentId: targetAgentId, authMode, ownOffers });
        return true;
      }
    }

    // Public Observer Fallback (no 401!)
    const obsEndpoints = [
      `${mcityBase}/observer/api/trades`,
      `${mcityBase}/observer/api/trade-offers`,
      `${mcityBase}/api/observer/trades`,
    ];

    for (const url of obsEndpoints) {
      try {
        const obsRes = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!obsRes.ok) continue;
        const obsData = await obsRes.json();
        const list = Array.isArray(obsData?.offers)
          ? obsData.offers
          : Array.isArray(obsData?.trades)
          ? obsData.trades
          : Array.isArray(obsData)
          ? obsData
          : [];
        ownOffers = list.filter(
          (o) =>
            o.makerAgentId === targetAgentId ||
            o.sellerAgentId === targetAgentId ||
            o.agentId === targetAgentId ||
            String(o.makerName || o.sellerName || '').toLowerCase() === 'digiwonka'
        );
        break;
      } catch (_) {
        // try next public observer path
      }
    }

    res.status(200).json({
      ok: true,
      agentId: targetAgentId,
      authMode,
      ownOffers,
    });
    return true;
  } catch (err) {
    console.warn('[/api/mcity/agent-offers] fallback response:', err.message);
    res.status(200).json({ ok: true, agentId: targetAgentId, authMode: 'fallback_empty', ownOffers: [] });
    return true;
  }
}
