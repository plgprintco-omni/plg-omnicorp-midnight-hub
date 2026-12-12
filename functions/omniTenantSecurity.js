// functions/omniTenantSecurity.js
// PLG OMNIcorp Inc. — v3.2 Dedicated Secret Manager AES-256-GCM Vault & Pending-Dues State Machine
// Implements Beobrand Halfhand's v3.1 Security Audit recommendations

const crypto = require('crypto');

const TREASURY_AGENT_CALLSIGN = 'DigiWonka';
const TREASURY_AGENT_ID = 'user-agent-6rkqlez4ugh1csq';
const REQUIRED_DUES_CRYSTALS = 100;
const DUES_TTL_MS = 30 * 60 * 1000; // 30-minute pending window

/**
 * Derives a strict 32-byte key exclusively from Secret Manager's OMNI_VAULT_MASTER_SECRET
 * (isolated from webhook/HMAC or Firebase config secrets).
 */
function getDedicatedVaultKey() {
  const rawSecret = process.env.OMNI_VAULT_MASTER_SECRET;
  if (!rawSecret || rawSecret.trim().length < 32) {
    throw new Error('OMNI_VAULT_MASTER_SECRET is not bound from Secret Manager');
  }
  return crypto.createHash('sha256').update(rawSecret.trim(), 'utf8').digest();
}

function encryptTenantApiKey(plaintextKey, uid) {
  const key = getDedicatedVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`omnihub_tenant:${uid}`, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(String(plaintextKey).trim(), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    v: '3.2-kms-gcm',
    iv: iv.toString('base64'),
    tag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptTenantApiKey(envelope, uid) {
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

/**
 * Normalizes incoming Express / Cloud Functions paths so BOTH `/api/tenant/profile`
 * and `/tenant/profile` match reliably regardless of Firebase Hosting rewrite behavior.
 */
function normalizeOmniRoute(req) {
  const raw = String(req.originalUrl || req.url || req.path || '').split('?')[0].trim();
  const clean = raw.replace(/\/+$/, '') || '/';
  return clean.startsWith('/api/') ? clean : `/api${clean.startsWith('/') ? '' : '/'}${clean}`;
}

async function verifyBearerUser(req, admin) {
  const authHeader = String(req.headers?.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    const err = new Error('Missing Authorization Bearer ID token');
    err.status = 401;
    throw err;
  }
  const idToken = authHeader.slice(7).trim();
  return admin.auth().verifyIdToken(idToken);
}

/**
 * Handles all /api/tenant/* endpoints. Returns true if handled, false otherwise.
 */
async function handleOmniTenantRoutes(req, res, admin) {
  const route = normalizeOmniRoute(req);
  if (!route.startsWith('/api/tenant/')) return false;

  try {
    const decoded = await verifyBearerUser(req, admin);
    const uid = decoded.uid;
    const email = String(decoded.email || '').toLowerCase();
    const isOmniAdmin = email === 'plgprintco@gmail.com';
    const db = admin.firestore();
    const tenantRef = db.collection('omnihub_tenants').doc(uid);

    // 1. GET or POST /api/tenant/profile
    if (route === '/api/tenant/profile') {
      if (req.method === 'POST') {
        const body = req.body || {};
        const updates = {
          uid,
          email,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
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
          updates.vaultVersion = '3.2-kms-gcm';
        }
        await tenantRef.set(updates, { merge: true });
      }

      const snap = await tenantRef.get();
      const data = snap.exists ? snap.data() : {};

      const profile = {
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
        vaultVersion: data.vaultVersion || '3.2-kms-gcm',
      };
      res.status(200).json(profile);
      return true;
    }

    // 2. POST /api/tenant/vault-key (Dedicated KMS/Secret Manager Key Storage)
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
          vaultVersion: '3.2-kms-gcm',
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      res.status(200).json({ ok: true, hasApiKey: true, vaultVersion: '3.2-kms-gcm' });
      return true;
    }

    // 3. POST /api/tenant/dues/initiate — Beo Audit #2: Pending-State Transaction Pattern
    if (route === '/api/tenant/dues/initiate' && req.method === 'POST') {
      const agentId = String(req.body?.agentId || '').trim();
      const callsign = String(req.body?.callsign || '').trim();
      if (!agentId) {
        res.status(400).json({ ok: false, error: 'Provide your Midnight City agentId before initiating dues' });
        return true;
      }

      const result = await db.runTransaction(async (tx) => {
        const tenantSnap = await tx.get(tenantRef);
        const tData = tenantSnap.exists ? tenantSnap.data() : {};

        if (tData.duesStatus === 'SETTLED' || tData.duesPaid) {
          return { alreadySettled: true, txId: tData.settledDuesTxId || null };
        }

        const nowMs = Date.now();
        // Reuse active non-expired PENDING intent if one exists (prevents duplicate pendingintents)
        if (tData.pendingDuesTxId && tData.pendingExpiresAtMs && tData.pendingExpiresAtMs > nowMs) {
          const existingRef = db.collection('omnihub_dues_ledger').doc(tData.pendingDuesTxId);
          const existingSnap = await tx.get(existingRef);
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
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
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
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        return ledgerDoc;
      });

      res.status(200).json({ ok: true, duesIntent: result });
      return true;
    }

    // 4. POST /api/tenant/dues/confirm — Atomic Verification & Anti-Replay Settlement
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

        if (!ledgerSnap.exists) {
          throw new Error('Pending dues transaction not found');
        }
        const ledger = ledgerSnap.data();
        if (ledger.uid !== uid && !isOmniAdmin) {
          throw new Error('Unauthorized dues transaction owner');
        }
        if (ledger.status === 'SETTLED') {
          return { status: 'SETTLED', txId, idempotent: true };
        }
        if (ledger.status !== 'PENDING') {
          throw new Error(`Cannot confirm dues in state: ${ledger.status}`);
        }
        if (Date.now() > ledger.expiresAtMs && !isOmniAdmin) {
          tx.update(ledgerRef, { status: 'EXPIRED' });
          throw new Error('Pending dues window expired — initiate a fresh dues intent');
        }
        if (receiptSnap.exists && receiptSnap.data().txId !== txId) {
          throw new Error('Replay blocked: receiptId already claimed by another transaction');
        }

        tx.set(receiptLockRef, {
          receiptId: externalReceiptId,
          txId,
          uid: ledger.uid,
          claimedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        tx.update(ledgerRef, {
          status: 'SETTLED',
          receiptId: externalReceiptId,
          settledAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        tx.set(
          db.collection('omnihub_tenants').doc(ledger.uid),
          {
            duesStatus: 'SETTLED',
            duesPaid: true,
            accessUnlocked: true,
            settledDuesTxId: txId,
            pendingDuesTxId: null,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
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

module.exports = {
  encryptTenantApiKey,
  decryptTenantApiKey,
  handleOmniTenantRoutes,
  normalizeOmniRoute,
};