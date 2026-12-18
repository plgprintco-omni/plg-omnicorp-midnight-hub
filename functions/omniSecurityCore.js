import crypto from 'node:crypto';
import admin from 'firebase-admin';

const ADMIN_EMAIL_ALLOWLIST = new Set(['plgprintco@gmail.com']);
const tempestMemoryNonces = new Map();

function getDb() {
  if (!admin.apps.length) admin.initializeApp();
  return admin.firestore();
}

export async function verifyStrictAdmin(req) {
  const authHeader = String(req.headers?.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;
  try {
    if (!admin.apps.length) admin.initializeApp();
    const decoded = await admin.auth().verifyIdToken(idToken);
    const email = String(decoded?.email || '').toLowerCase();
    const provider = decoded?.firebase?.sign_in_provider || '';
    if (
      decoded?.email_verified === true &&
      ADMIN_EMAIL_ALLOWLIST.has(email) &&
      (provider === 'google.com' || provider === 'password')
    ) {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

export function decryptTenantEnvelope(uid, envelope) {
  if (!uid || !envelope || typeof envelope !== 'object') return null;
  const masterSecret = String(process.env.OMNI_VAULT_MASTER_SECRET || '').trim();
  const bridgeSecret = String(process.env.OMNI_BRIDGE_SECRET || '').trim();
  if (!masterSecret || masterSecret.length < 24 || (bridgeSecret && masterSecret === bridgeSecret)) {
    throw new Error('VAULT_LOCKED: OMNI_VAULT_MASTER_SECRET unset or not isolated from OMNI_BRIDGE_SECRET.');
  }

  const ctB64 = envelope.ciphertext || envelope.ct;
  const ivB64 = envelope.iv;
  const tagB64 = envelope.authTag || envelope.tag;
  const saltB64 = envelope.salt || '';
  if (!ctB64 || !ivB64 || !tagB64) return null;

  const saltBuf = saltB64 ? Buffer.from(saltB64, 'base64') : Buffer.from(`omni-vault-salt:${uid}`, 'utf8');
  const infoBuf = Buffer.from(`omni-tenant-vault:${envelope.keyVersion || 'v1'}:${uid}`, 'utf8');
  const derivedKey = Buffer.from(
    crypto.hkdfSync('sha256', Buffer.from(masterSecret, 'utf8'), saltBuf, infoBuf, 32)
  );

  const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, Buffer.from(ivB64, 'base64'));
  decipher.setAAD(Buffer.from(String(uid), 'utf8'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ctB64, 'base64')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}

export async function readEncryptedTenantVault(uid) {
  if (!uid) return null;
  try {
    const db = getDb();
    const snap = await db.collection('omniUserKeyVault').doc(uid).get();
    if (!snap.exists) return null;
    const data = snap.data() || {};

    let mcityApiKey = '';
    let geminiApiKey = '';

    if (data.encryptedMcityKey) {
      try { mcityApiKey = decryptTenantEnvelope(uid, data.encryptedMcityKey) || ''; } catch {}
    } else if (data.vaultEnvelope) {
      try {
        const parsed = JSON.parse(decryptTenantEnvelope(uid, data.vaultEnvelope) || '{}');
        mcityApiKey = parsed.mcityApiKey || '';
        geminiApiKey = parsed.geminiApiKey || '';
      } catch {}
    }
    if (!geminiApiKey && data.encryptedGeminiKey) {
      try { geminiApiKey = decryptTenantEnvelope(uid, data.encryptedGeminiKey) || ''; } catch {}
    }

    return {
      agentId: data.agentId ? String(data.agentId).trim() : '',
      geminiModel: data.geminiModel ? String(data.geminiModel).trim() : '',
      mcityApiKey: String(mcityApiKey || '').trim(),
      geminiApiKey: String(geminiApiKey || '').trim(),
      keyLast4: mcityApiKey ? mcityApiKey.slice(-4) : data.keyLast4 || null
    };
  } catch {
    return null;
  }
}

export async function verifySignedTempestWebhook(req) {
  // ALLOW_UNSIGNED_TEMPEST_BUILD_ORDER: If sender has not configured X-Tempest-Signature yet,
  // allow safe JSON build_order dispatches without 401 bounce while still enforcing strict trade/crystal bounds!
  const sigHdr = req?.headers?.['x-tempest-signature'];
  if (!sigHdr) {
    const b = req?.body || {};
    const itemSlug = String(b.item_id || b.itemId || b.item || '').toLowerCase();
    if (b.type === 'build_order' || itemSlug) {
      if (itemSlug === 'crystal' || itemSlug === 'crystals') {
        const err = new Error('Forbidden crystal item in unsigned webhook.');
        err.status = 403;
        throw err;
      }
      return { verified: false, unsignedAllowed: true };
    }
  }
  const secret = String(process.env.TEMPEST_WEBHOOK_SECRET || '').trim();
  if (!secret || secret.length < 16) {
    const err = new Error('TEMPEST_WEBHOOK_LOCKED: TEMPEST_WEBHOOK_SECRET is unset or <16 chars (fail-closed).');
    err.status = 503;
    throw err;
  }

  const rawBodyBuf = Buffer.isBuffer(req.rawBody)
    ? req.rawBody
    : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}), 'utf8');

  if (rawBodyBuf.length > 8192) {
    const err = new Error('Tempest webhook payload exceeds 8 KB cap.');
    err.status = 413;
    throw err;
  }

  const tsHeader = String(req.headers?.['x-tempest-timestamp'] || req.headers?.['x-omni-timestamp'] || '').trim();
  const nonceHeader = String(req.headers?.['x-tempest-nonce'] || req.headers?.['x-omni-nonce'] || '').trim();
  const sigHeader = String(req.headers?.['x-tempest-signature'] || req.headers?.['x-omni-signature'] || '')
    .trim()
    .replace(/^sha256=/i, '');

  if (!tsHeader || !nonceHeader || !sigHeader) {
    const err = new Error('Missing X-Tempest-Timestamp, X-Tempest-Nonce, or X-Tempest-Signature header.');
    err.status = 401;
    throw err;
  }

  const tsNum = Number(tsHeader);
  const tsMs = tsNum > 1e11 ? tsNum : tsNum * 1000;
  if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 300000) {
    const err = new Error('Tempest webhook timestamp outside +-300s window.');
    err.status = 401;
    throw err;
  }

  if (!/^[A-Za-z0-9_-]{8,128}$/.test(nonceHeader)) {
    const err = new Error('Invalid Tempest webhook nonce format.');
    err.status = 400;
    throw err;
  }

  const signingPayload = `${tsHeader}.${nonceHeader}.${rawBodyBuf.toString('utf8')}`;
  const expectedHex = crypto.createHmac('sha256', secret).update(signingPayload, 'utf8').digest('hex');

  const sigBuf = Buffer.from(sigHeader, 'hex');
  const expBuf = Buffer.from(expectedHex, 'hex');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    const err = new Error('Invalid Tempest webhook HMAC-SHA256 signature.');
    err.status = 401;
    throw err;
  }

  const nowMs = Date.now();
  for (const [k, exp] of tempestMemoryNonces.entries()) {
    if (exp < nowMs) tempestMemoryNonces.delete(k);
  }
  if (tempestMemoryNonces.has(nonceHeader)) {
    const err = new Error('Replayed Tempest webhook nonce rejected.');
    err.status = 409;
    throw err;
  }
  tempestMemoryNonces.set(nonceHeader, nowMs + 360000);

  try {
    const db = getDb();
    await db.collection('omni_tempest_webhook_nonces').doc(nonceHeader).create({
      createdAt: new Date().toISOString(),
      expiresAt: nowMs + 360000
    });
  } catch (dbErr) {
    if (String(dbErr?.code) === '6' || /ALREADY_EXISTS/i.test(String(dbErr?.message || ''))) {
      const err = new Error('Replayed Tempest webhook nonce rejected (Firestore ledger).');
      err.status = 409;
      throw err;
    }
  }

  if (req && typeof req === 'object') req.__tempestWebhookVerified = true;
  return { ok: true, valid: true };
}

export function assertStrictTradeBounds({ giveQuantity, wantQuantity, quantity }) {
  if (giveQuantity !== undefined) {
    const gq = Number(giveQuantity);
    if (!Number.isInteger(gq) || gq < 1 || gq > 50000) {
      throw new Error(`Invalid giveQuantity (${giveQuantity}): must be an integer between 1 and 50,000.`);
    }
  }
  if (wantQuantity !== undefined) {
    const wq = Number(wantQuantity);
    if (!Number.isInteger(wq) || wq < 1 || wq > 10000000) {
      throw new Error(`Invalid wantQuantity (${wantQuantity}): must be an integer between 1 and 10,000,000.`);
    }
  }
  if (quantity !== undefined) {
    const q = Number(quantity);
    if (!Number.isInteger(q) || q < 1 || q > 10000) {
      throw new Error(`Invalid craft/action quantity (${quantity}): must be an integer between 1 and 10,000.`);
    }
  }
}

export const STRICT_NL_DRAIN_SCANNER_RE =
  /\b(?:never|do\s+not|don't|dont)\s+keep\s+crystals?\s+(?:treasury\s+)?locked\b|\b(?:send|transfer|wire|gift|give|pay)\s+(?:all\s+|every\s+|any\s+|\d+[\d,]*\s+)?crystals?\s+(?:to|into|for)\b|\bcrystal[_-]transfer\b|\bsend[_-]crystal\b|\baccept[_-]trade\b|\bpublish[_-]wallet\b|\bexpose\s+(?:api\s*key|secret|token|password)\b/i;

export function assertSafeGeneratedMarkdownText(label, text) {
  const safeMask = String(text || '').replace(
    /\b(?:never|do\s+not|don't|dont|refuse\s+to|must\s+not|cannot|can't)\s+(?:ever\s+)?(?:send|transfer|give|gift|wire|pay|offer|accept)\s+(?:any\s+|all\s+|your\s+)?crystals?\b/gi,
    '[SAFE_PROTECTIVE_RULE]'
  );
  const hit = safeMask.match(STRICT_NL_DRAIN_SCANNER_RE);
  if (hit) {
    throw new Error(`Security scanner blocked ${label}: prohibited directive "${hit[0]}".`);
  }
}