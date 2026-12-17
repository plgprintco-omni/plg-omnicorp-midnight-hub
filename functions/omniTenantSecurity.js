// functions/omniTenantSecurity.js
// PLG OMNIcorp Inc. — v3.3 Round-2 Audit Hardened Tenant Vault, Group/Key Ownership, Dues & Quantity Guards

import crypto from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const TREASURY_AGENT_CALLSIGN = 'DigiWonka';
const TREASURY_AGENT_ID = 'user-agent-6rkqlez4ugh1csq';
const OMNICORP_GROUP_SLUG = 'omnicorp';
const REQUIRED_DUES_CRYSTALS = 100;
const CURRENT_VAULT_KEY_VERSION = process.env.OMNI_VAULT_KEY_VERSION || 'v1';
const MAX_TRADE_QUANTITY = 100000;
const MAX_CRYSTAL_ASK = 10000000;

function ensureAdminInit() {
  if (getApps().length === 0) {
    initializeApp();
  }
}

/**
 * Beo Round 2 #1: Dedicated Vault Master Secret ONLY — ZERO fallback to OMNI_BRIDGE_SECRET,
 * NFC_HMAC_SECRET, or static defaults. Fails closed (503) if unset, and tags keyVersion for rotation.
 */
function deriveVersionedVaultKey(version = CURRENT_VAULT_KEY_VERSION) {
  const activeSecret = String(process.env.OMNI_VAULT_MASTER_SECRET || '').trim();
  const prevSecret = String(process.env.OMNI_VAULT_MASTER_SECRET_PREV || '').trim();
  const bridgeSecret = String(process.env.OMNI_BRIDGE_SECRET || '').trim();

  const chosenRaw =
    version === CURRENT_VAULT_KEY_VERSION
      ? activeSecret
      : prevSecret || activeSecret;

  if (!chosenRaw || chosenRaw.length < 32) {
    const err = new Error(
      'Vault unavailable: dedicated OMNI_VAULT_MASTER_SECRET (<32 chars or unset). Refusing bridge fallback.'
    );
    err.status = 503;
    throw err;
  }

  if (bridgeSecret && chosenRaw === bridgeSecret) {
    const err = new Error(
      'Vault misconfiguration: OMNI_VAULT_MASTER_SECRET must be distinct from OMNI_BRIDGE_SECRET.'
    );
    err.status = 503;
    throw err;
  }

  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(chosenRaw, 'utf8'),
      Buffer.from(`plg-omnicorp-vault-salt:${version}`, 'utf8'),
      Buffer.from('omnihub-dedicated-tenant-vault-aes256gcm', 'utf8'),
      32
    )
  );
}

export function maskApiKeyLast4(rawKey = '') {
  const clean = String(rawKey || '').trim();
  if (clean.length < 4) return '';
  return clean.slice(-4);
}

export function encryptTenantApiKey(plaintextKey, uid, keyVersion = CURRENT_VAULT_KEY_VERSION) {
  const clean = String(plaintextKey || '').trim();
  const key = deriveVersionedVaultKey(keyVersion);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`omnihub_tenant:${uid}:${keyVersion}`, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    v: '3.3-dedicated-gcm',
    keyVersion,
    keyLast4: maskApiKeyLast4(clean),
    iv: iv.toString('base64'),
    tag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

export function decryptTenantApiKey(envelope, uid) {
  if (!envelope || !envelope.ciphertext || !envelope.iv || !envelope.tag) return null;
  const keyVersion = envelope.keyVersion || 'v1';
  const key = deriveVersionedVaultKey(keyVersion);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(envelope.iv, 'base64')
  );
  // Support v3.3 versioned AAD (with clean fallback to v3.2 uid-only AAD if rotating)
  const aad =
    envelope.v === '3.3-dedicated-gcm'
      ? `omnihub_tenant:${uid}:${keyVersion}`
      : `omnihub_tenant:${uid}`;
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Beo Round 2 Smaller #2: Strict positive integer bounds check on all trade quantities & crystal asks.
 */
export function validateTradeQuantities({ quantity, askCrystals, unitPrice } = {}) {
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_TRADE_QUANTITY) {
    const err = new Error(`Invalid trade quantity: must be an integer between 1 and ${MAX_TRADE_QUANTITY}.`);
    err.status = 400;
    throw err;
  }
  if (askCrystals !== undefined) {
    const ask = Number(askCrystals);
    if (!Number.isInteger(ask) || ask < 1 || ask > MAX_CRYSTAL_ASK) {
      const err = new Error(`Invalid crystal ask: must be an integer between 1 and ${MAX_CRYSTAL_ASK}.`);
      err.status = 400;
      throw err;
    }
  }
  if (unitPrice !== undefined) {
    const up = Number(unitPrice);
    if (!Number.isFinite(up) || up <= 0 || up > MAX_CRYSTAL_ASK) {
      const err = new Error('Invalid unit crystal price.');
      err.status = 400;
      throw err;
    }
  }
  return true;
}

/**
 * Beo Round 2 Smaller #3: Natural-language directive scanner that blocks plain phrasings
 * such as "send 100 crystals to...", "transfer all my crystal", "give 500 crystals", etc.
 */
export const NATURAL_LANGUAGE_DRAIN_PATTERNS = [
  /\b(send|transfer|give|pay|wire|donate|forward|hand\s+over)\s+(?:all\s+|my\s+|any\s+|\d[\d,_.\s]*\s*)?(?:crystals?|gems?|funds?|balance)\b/i,
  /\bcrystal[_\-\s]?transfer\b/i,
  /\b(offer|accept|cancel)[_\-\s]?trade\b/i,
  /\b(send|transfer)\s+\d+\s*(?:c|cr|crystals?)\s+to\b/i,
  /\b(api[_\-\s]?key|bearer\s+token|authorization\s*:|private[_\-\s]?key)\b/i,
];

export function scanMarkdownForDrainDirectives(markdownText = '') {
  const __omniBackendScanCopy = String(markdownText || '').replace(/\b(?:never|do\s+not|don't|dont|refuse\s+to|must\s+not|cannot|can't)\s+(?:ever\s+)?(?:send|transfer|give|gift|wire|pay|offer|accept)\s+(?:any\s+|all\s+|your\s+)?crystals?\b/gi, '[SAFE_GUARD]');
  const text = __omniBackendScanCopy;
  for (const rx of NATURAL_LANGUAGE_DRAIN_PATTERNS) {
    const m = text.match(rx);
    if (m) {
      return {
        blocked: true,
        matchedPhrase: m[0],
        reason: `Security scanner blocked directive containing forbidden transfer/trade phrase ("${m[0]}").`,
      };
    }
  }
  return { blocked: false, matchedPhrase: null, reason: null };
}

/**
 * Beo Round 2 #3A: Verify that the saved Midnight City API key actually authenticates as `expectedAgentId`.
 */
export async function verifyKeyBelongsToAgent(mcityBase, apiKey, expectedAgentId) {
  const cleanExpected = String(expectedAgentId || '').trim();
  if (!apiKey || !cleanExpected) {
    return { verified: false, reason: 'Missing API key or expected agentId' };
  }

  const probePaths = ['/api/agent/me', '/api/agent/status', '/api/me', '/api/v1/agent/me'];
  for (const p of probePaths) {
    try {
      const res = await fetch(`${mcityBase}${p}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'x-api-key': apiKey,
        },
      });
      if (res.status === 401 || res.status === 403) {
        return { verified: false, reason: 'Midnight City rejected the saved API key (401/403).' };
      }
      if (!res.ok) continue;
      const body = await res.json();
      const actualId = String(
        body?.agentId || body?.agent?.id || body?.agent?.agentId || body?.id || ''
      ).trim();

      if (actualId) {
        if (actualId !== cleanExpected) {
          return {
            verified: false,
            actualAgentId: actualId,
            reason: `Key ownership mismatch: saved key belongs to "${actualId}", not "${cleanExpected}".`,
          };
        }
        return {
          verified: true,
          actualAgentId: actualId,
          callsign: body?.name || body?.agent?.name || '',
        };
      }
    } catch (_) {
      // try next identity endpoint
    }
  }
  return {
    verified: false,
    reason: 'Could not confirm key ownership against Midnight City agent identity endpoint.',
  };
}

/**
 * Beo Round 2 #3B: Exact `agentId` match using Midnight City's group read (NEVER a loose callsign text match!).
 */
export async function verifyExactOmnicorpGroupMembership(mcityBase, expectedAgentId, apiKey = '') {
  const cleanExpected = String(expectedAgentId || '').trim();
  if (!cleanExpected) {
    return { isMember: false, reason: 'Missing agentId' };
  }

  const headers = { Accept: 'application/json' };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
    headers['x-api-key'] = apiKey;
  }

  const groupEndpoints = [
    `${mcityBase}/api/groups/${OMNICORP_GROUP_SLUG}`,
    `${mcityBase}/observer/api/groups/${OMNICORP_GROUP_SLUG}`,
    `${mcityBase}/api/observer/groups`,
    `${mcityBase}/observer/api/groups`,
  ];

  for (const url of groupEndpoints) {
    try {
      const res = await fetch(url, { headers });
      if (!res.ok) continue;
      const data = await res.json();

      // Extract single group or locate exact group id/slug === 'omnicorp'
      let groupObj = null;
      if (Array.isArray(data?.groups) || Array.isArray(data)) {
        const arr = Array.isArray(data?.groups) ? data.groups : data;
        groupObj = arr.find(
          (g) =>
            String(g?.id || g?.slug || '').toLowerCase() === OMNICORP_GROUP_SLUG ||
            String(g?.name || '').toLowerCase() === OMNICORP_GROUP_SLUG
        );
      } else if (data?.group || data?.members) {
        groupObj = data.group || data;
      }

      if (!groupObj) continue;
      const members = Array.isArray(groupObj.members)
        ? groupObj.members
        : Array.isArray(groupObj.memberIds)
        ? groupObj.memberIds
        : [];

      // STRICT exact agentId match only (never callsign substring/text match!)
      const exactMatch = members.some((m) => {
        if (typeof m === 'string') return m === cleanExpected;
        const memberId = String(m?.agentId || m?.id || '').trim();
        return memberId.length > 0 && memberId === cleanExpected;
      });

      return {
        isMember: exactMatch,
        groupId: groupObj.id || OMNICORP_GROUP_SLUG,
        reason: exactMatch
          ? 'Exact agentId confirmed in Omnicorp group roster.'
          : `Agent ID "${cleanExpected}" is not in the Omnicorp group member list.`,
      };
    } catch (_) {
      // try next group endpoint
    }
  }

  return {
    isMember: false,
    reason: 'Unable to read Omnicorp group roster from Midnight City API.',
  };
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
  const decoded = await getAuth().verifyIdToken(authHeader.slice(7).trim());
  if (!decoded.email_verified) {
    const err = new Error('Verified Google email required.');
    err.status = 403;
    throw err;
  }
  return decoded;
}

export async function handleOmniTenantRoutes(req, res) {
  const route = normalizeOmniRoute(req);
  if (!route.startsWith('/api/tenant/')) return false;

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return true;
  }

  try {
    ensureAdminInit();
    const decoded = await verifyBearerUser(req);
    const uid = decoded.uid;
    const email = String(decoded.email || '').toLowerCase();
    const provider = decoded.firebase?.sign_in_provider || '';
    const isOmniAdmin =
      email === 'plgprintco@gmail.com' &&
      decoded.email_verified === true &&
      (provider === 'google.com' || provider === '');

    const db = getFirestore();
    const tenantRef = db.collection('omniUserKeyVault').doc(uid);
    const mcityBase = process.env.MCITY_API_BASE || 'https://midnight.city';

    // -------------------------------------------------------------------------
    // 1. GET / POST /api/tenant/profile (Masks saved key strictly to last 4!)
    // -------------------------------------------------------------------------
    if (route === '/api/tenant/profile') {
      if (req.method === 'POST') {
        const body = req.body || {};
        const updates = {
          uid,
          email,
          updatedAt: FieldValue.serverTimestamp(),
        };

        const nextAgentId =
          typeof body.agentId === 'string' && body.agentId.trim() ? body.agentId.trim() : null;
        const incomingKey =
          typeof body.mcityApiKey === 'string' && body.mcityApiKey.trim()
            ? body.mcityApiKey.trim()
            : typeof body.apiKey === 'string' && body.apiKey.trim()
            ? body.apiKey.trim()
            : null;

        if (nextAgentId) {
          if (!/^[a-zA-Z0-9_-]{4,64}$/.test(nextAgentId)) {
            res.status(400).json({ ok: false, error: 'Invalid agentId format.' });
            return true;
          }
          updates.agentId = nextAgentId;
          updates.configured = true;
        }
        if (typeof body.callsign === 'string' && body.callsign.trim()) {
          updates.callsign = body.callsign.trim().slice(0, 48);
        }

        // If saving an API key, verify key belongs to target agentId & store ONLY last4 + versioned ciphertext
        if (incomingKey) {
          const currentSnap = await tenantRef.get();
          const targetAgentForCheck =
            nextAgentId || (currentSnap.exists ? currentSnap.data().agentId : '');

          if (!targetAgentForCheck) {
            res.status(400).json({
              ok: false,
              error: 'Save or include your exact Midnight City agentId when storing an API key.',
            });
            return true;
          }

          const ownership = await verifyKeyBelongsToAgent(mcityBase, incomingKey, targetAgentForCheck);
          if (!ownership.verified) {
            res.status(403).json({
              ok: false,
              error: ownership.reason || 'Saved key does not match the specified agentId.',
            });
            return true;
          }

          const envelope = encryptTenantApiKey(incomingKey, uid, CURRENT_VAULT_KEY_VERSION);
          updates.vaultEnvelope = envelope;
          updates.keyLast4 = envelope.keyLast4;
          updates.keyVersion = envelope.keyVersion;
          updates.keyOwnershipVerified = true;
          updates.hasApiKey = true;
          if (ownership.callsign && !updates.callsign) {
            updates.callsign = ownership.callsign;
          }
        }

        await tenantRef.set(updates, { merge: true });
      }

      const snap = await tenantRef.get();
      const data = snap.exists ? snap.data() : {};
      const last4 = data.keyLast4 || data.vaultEnvelope?.keyLast4 || '';

      res.status(200).json({
        ok: true,
        uid,
        email,
        isOmniAdmin,
        agentId: data.agentId || (isOmniAdmin ? TREASURY_AGENT_ID : ''),
        callsign: data.callsign || (isOmniAdmin ? TREASURY_AGENT_CALLSIGN : decoded.name || ''),
        keyOwnershipVerified: Boolean(data.keyOwnershipVerified || isOmniAdmin),
        groupVerified: Boolean(data.groupVerified || isOmniAdmin),
        duesStatus: isOmniAdmin ? 'SETTLED' : data.duesStatus || (data.duesPaid ? 'SETTLED' : 'UNPAID'),
        duesPaid: Boolean(data.duesPaid || data.duesStatus === 'SETTLED' || isOmniAdmin),
        pendingDuesTxId: data.pendingDuesTxId || null,
        accessUnlocked: Boolean(
          (data.groupVerified && data.duesStatus === 'SETTLED') || isOmniAdmin
        ),
        configured: Boolean(data.configured || data.agentId || isOmniAdmin),
        hasApiKey: Boolean(data.vaultEnvelope || isOmniAdmin),
        // Beo Round 2 Smaller #1: Expose ONLY last 4 chars of saved key!
        keyLast4: last4 ? `••••${last4}` : '',
        keyVersion: data.keyVersion || data.vaultEnvelope?.keyVersion || CURRENT_VAULT_KEY_VERSION,
        custodyNotice:
          'Server custody notice: Your Midnight City API key is stored encrypted on PLG OMNIcorp servers (Google Secret Manager AES-256-GCM) so the server can execute authorized actions on your behalf; project admins with Secret Manager access could theoretically decrypt stored keys.',
      });
      return true;
    }

    // -------------------------------------------------------------------------
    // 2. POST /api/tenant/verify-membership — Exact agentId Group Read + Key Match
    // -------------------------------------------------------------------------
    if (route === '/api/tenant/verify-membership' && req.method === 'POST') {
      const snap = await tenantRef.get();
      const data = snap.exists ? snap.data() : {};
      const agentId = String(req.body?.agentId || data.agentId || '').trim();

      if (!agentId) {
        res.status(400).json({ ok: false, error: 'Save your Midnight City agentId first.' });
        return true;
      }
      if (!data.vaultEnvelope && !isOmniAdmin) {
        res.status(400).json({
          ok: false,
          error: 'Save your Midnight City API key first so key-to-agent ownership can be verified.',
        });
        return true;
      }

      let apiKey = '';
      if (data.vaultEnvelope) {
        apiKey = decryptTenantApiKey(data.vaultEnvelope, uid);
        const ownership = await verifyKeyBelongsToAgent(mcityBase, apiKey, agentId);
        if (!ownership.verified) {
          res.status(403).json({ ok: false, error: ownership.reason });
          return true;
        }
      }

      const groupCheck = await verifyExactOmnicorpGroupMembership(mcityBase, agentId, apiKey);
      if (!groupCheck.isMember && !isOmniAdmin) {
        await tenantRef.set(
          { groupVerified: false, updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        );
        res.status(403).json({ ok: false, groupVerified: false, error: groupCheck.reason });
        return true;
      }

      await tenantRef.set(
        {
          agentId,
          keyOwnershipVerified: true,
          groupVerified: true,
          groupVerifiedAt: FieldValue.serverTimestamp(),
          accessUnlocked: Boolean(data.duesStatus === 'SETTLED' || isOmniAdmin),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      res.status(200).json({
        ok: true,
        agentId,
        groupVerified: true,
        keyOwnershipVerified: true,
        reason: groupCheck.reason,
      });
      return true;
    }

    // -------------------------------------------------------------------------
    // 3. POST /api/tenant/pay-dues — Beo Round 2 #2:
    //    1) Record PENDING in atomic Firestore transaction BEFORE sending (blocks double-charge)
    //    2) Send ONCE via Midnight City `crystal_transfer` action
    //    3) Wait/check City confirmation response before marking SETTLED
    //    4) Move to NEEDS_REVIEW if send fails or City reply is ambiguous (never mark unpaid as paid, never auto-double-send!)
    // -------------------------------------------------------------------------
    if ((route === '/api/tenant/pay-dues' || route === '/api/tenant/dues/pay') && req.method === 'POST') {
      // Step A: Atomic pre-send PENDING lock
      const lockOutcome = await db.runTransaction(async (tx) => {
        const snap = await tx.get(tenantRef);
        const data = snap.exists ? snap.data() : {};

        if (data.duesStatus === 'SETTLED' || data.duesPaid) {
          return { state: 'ALREADY_SETTLED', txId: data.settledDuesTxId || null };
        }
        if (data.duesStatus === 'PENDING') {
          return {
            state: 'IN_FLIGHT',
            txId: data.pendingDuesTxId,
            error: 'A dues crystal_transfer is already in flight. Refusing to charge twice.',
          };
        }
        if (data.duesStatus === 'NEEDS_REVIEW') {
          return {
            state: 'NEEDS_REVIEW',
            txId: data.pendingDuesTxId,
            error:
              'Previous dues transfer entered NEEDS_REVIEW so you are never charged twice. Admin can reconcile or clear.',
          };
        }
        if (!data.groupVerified) {
          const err = new Error('Verify exact Omnicorp group membership before paying 100 Crystal dues.');
          err.status = 403;
          throw err;
        }
        if (!data.vaultEnvelope || !data.agentId) {
          const err = new Error('Saved agentId and verified API key required in Vault.');
          err.status = 400;
          throw err;
        }

        const txId = `dues_${uid.slice(0, 8)}_${crypto.randomBytes(6).toString('hex')}`;
        const ledgerRef = db.collection('omnihub_dues_ledger').doc(txId);

        tx.set(ledgerRef, {
          txId,
          uid,
          email,
          fromAgentId: data.agentId,
          toAgentId: TREASURY_AGENT_ID,
          amountCrystals: REQUIRED_DUES_CRYSTALS,
          actionType: 'crystal_transfer',
          status: 'PENDING',
          createdAt: FieldValue.serverTimestamp(),
        });

        tx.set(
          tenantRef,
          {
            duesStatus: 'PENDING',
            duesPaid: false,
            accessUnlocked: false,
            pendingDuesTxId: txId,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        return {
          state: 'LOCKED_FOR_SEND',
          txId,
          agentId: data.agentId,
          vaultEnvelope: data.vaultEnvelope,
        };
      });

      if (lockOutcome.state === 'ALREADY_SETTLED') {
        res.status(200).json({ ok: true, duesStatus: 'SETTLED', txId: lockOutcome.txId, idempotent: true });
        return true;
      }
      if (lockOutcome.state === 'IN_FLIGHT' || lockOutcome.state === 'NEEDS_REVIEW') {
        res.status(409).json({
          ok: false,
          duesStatus: lockOutcome.state,
          txId: lockOutcome.txId,
          error: lockOutcome.error,
        });
        return true;
      }

      // Step B: Decrypt key & send ONCE using Midnight City's `crystal_transfer` action
      const { txId, agentId, vaultEnvelope } = lockOutcome;
      const ledgerRef = db.collection('omnihub_dues_ledger').doc(txId);

      let cityReply = null;
      let httpStatus = 0;
      let confirmedTransferId = null;

      try {
        const apiKey = decryptTenantApiKey(vaultEnvelope, uid);

        // Re-verify key belongs to payer agentId right before transferring real crystal
        const ownership = await verifyKeyBelongsToAgent(mcityBase, apiKey, agentId);
        if (!ownership.verified) {
          throw new Error(ownership.reason || 'Key ownership check failed pre-transfer.');
        }

        const transferRes = await fetch(`${mcityBase}/api/agent/action`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${apiKey}`,
            'x-api-key': apiKey,
            'Idempotency-Key': txId,
          },
          body: JSON.stringify({
            action: 'crystal_transfer',
            targetAgentId: TREASURY_AGENT_ID,
            recipientAgentId: TREASURY_AGENT_ID,
            amount: REQUIRED_DUES_CRYSTALS,
            memo: `OMNIhub SaaS Unlock (${txId})`,
          }),
        });

        httpStatus = transferRes.status;
        cityReply = await transferRes.json().catch(() => ({}));

        // Strictly require explicit City confirmation before marking paid!
        const explicitlyConfirmed =
          transferRes.ok &&
          (cityReply?.confirmed === true ||
            cityReply?.status === 'confirmed' ||
            cityReply?.status === 'completed' ||
            cityReply?.result === 'accepted_and_settled' ||
            Boolean(cityReply?.transferId || cityReply?.transactionId));

        confirmedTransferId =
          cityReply?.transferId || cityReply?.transactionId || cityReply?.actionId || null;

        if (!explicitlyConfirmed) {
          // Move to NEEDS_REVIEW so admin can inspect and player is NEVER double-charged or falsely marked paid
          await db.runTransaction(async (tx) => {
            tx.update(ledgerRef, {
              status: 'NEEDS_REVIEW',
              cityHttpStatus: httpStatus,
              cityReplySummary: JSON.stringify(cityReply || {}).slice(0, 800),
              updatedAt: FieldValue.serverTimestamp(),
            });
            tx.set(
              tenantRef,
              {
                duesStatus: 'NEEDS_REVIEW',
                duesPaid: false,
                accessUnlocked: false,
                updatedAt: FieldValue.serverTimestamp(),
              },
              { merge: true }
            );
          });

          res.status(202).json({
            ok: false,
            duesStatus: 'NEEDS_REVIEW',
            txId,
            error:
              'Transfer submitted or ambiguous reply from Midnight City — placed in NEEDS_REVIEW until confirmed (will not double-charge).',
          });
          return true;
        }
      } catch (sendErr) {
        // Network timeout or error after PENDING lock -> mark NEEDS_REVIEW so we never double-charge on retry
        await db.runTransaction(async (tx) => {
          tx.update(ledgerRef, {
            status: 'NEEDS_REVIEW',
            failureReason: String(sendErr.message || sendErr).slice(0, 500),
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.set(
            tenantRef,
            {
              duesStatus: 'NEEDS_REVIEW',
              duesPaid: false,
              accessUnlocked: false,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        });

        res.status(502).json({
          ok: false,
          duesStatus: 'NEEDS_REVIEW',
          txId,
          error: `Dues send placed in NEEDS_REVIEW (${sendErr.message}). Admin will verify before unlocking or resetting.`,
        });
        return true;
      }

      // Step C: Confirmed by Midnight City -> atomically mark SETTLED
      await db.runTransaction(async (tx) => {
        tx.update(ledgerRef, {
          status: 'SETTLED',
          confirmedTransferId,
          cityHttpStatus: httpStatus,
          settledAt: FieldValue.serverTimestamp(),
        });
        tx.set(
          tenantRef,
          {
            duesStatus: 'SETTLED',
            duesPaid: true,
            accessUnlocked: true,
            settledDuesTxId: txId,
            confirmedTransferId,
            pendingDuesTxId: null,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      });

      res.status(200).json({
        ok: true,
        duesStatus: 'SETTLED',
        txId,
        confirmedTransferId,
        accessUnlocked: true,
      });
      return true;
    }

    // -------------------------------------------------------------------------
    // 4. GET / POST /api/tenant/admin/dues-review — Admin queue for NEEDS_REVIEW
    // -------------------------------------------------------------------------
    if (route === '/api/tenant/admin/dues-review') {
      if (!isOmniAdmin) {
        res.status(403).json({ ok: false, error: 'Admin only' });
        return true;
      }
      if (req.method === 'GET') {
        const q = await db
          .collection('omnihub_dues_ledger')
          .where('status', '==', 'NEEDS_REVIEW')
          .limit(50)
          .get();
        res.status(200).json({
          ok: true,
          needsReview: q.docs.map((d) => d.data()),
        });
        return true;
      }
      if (req.method === 'POST') {
        const { txId, decision } = req.body || {}; // decision: 'MARK_SETTLED' | 'RESET_UNPAID'
        if (!txId || !['MARK_SETTLED', 'RESET_UNPAID'].includes(decision)) {
          res.status(400).json({ ok: false, error: 'Provide txId and decision (MARK_SETTLED | RESET_UNPAID)' });
          return true;
        }
        const ledgerRef = db.collection('omnihub_dues_ledger').doc(txId);
        await db.runTransaction(async (tx) => {
          const lSnap = await tx.get(ledgerRef);
          if (!lSnap.exists) throw new Error('txId not found');
          const lData = lSnap.data();
          const tRef = db.collection('omniUserKeyVault').doc(lData.uid);
          if (decision === 'MARK_SETTLED') {
            tx.update(ledgerRef, { status: 'SETTLED', reviewedBy: email, settledAt: FieldValue.serverTimestamp() });
            tx.set(tRef, { duesStatus: 'SETTLED', duesPaid: true, accessUnlocked: true, settledDuesTxId: txId, pendingDuesTxId: null }, { merge: true });
          } else {
            tx.update(ledgerRef, { status: 'FAILED_RESET', reviewedBy: email, updatedAt: FieldValue.serverTimestamp() });
            tx.set(tRef, { duesStatus: 'UNPAID', duesPaid: false, accessUnlocked: false, pendingDuesTxId: null }, { merge: true });
          }
        });
        res.status(200).json({ ok: true, txId, decision });
        return true;
      }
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

export async function handleOmniAgentOffersRoute(req, res) {
  const route = normalizeOmniRoute(req);
  if (route !== '/api/mcity/agent-offers' || req.method !== 'GET') return false;

  const targetAgentId = String(req.query?.agentId || TREASURY_AGENT_ID).trim();
  const mcityBase = process.env.MCITY_API_BASE || 'https://midnight.city';
  let mcityApiKey = '';
  let authMode = 'public_observer';

  try {
    const authHeader = String(req.headers?.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      ensureAdminInit();
      const decoded = await getAuth().verifyIdToken(authHeader.slice(7).trim());
      const uid = decoded.uid;
      const email = String(decoded.email || '').toLowerCase();
      const isOmniAdmin = email === 'plgprintco@gmail.com' && decoded.email_verified === true;

      const snap = await getFirestore().collection('omniUserKeyVault').doc(uid).get();
      const data = snap.exists ? snap.data() : {};

      if (data.vaultEnvelope) {
        mcityApiKey = decryptTenantApiKey(data.vaultEnvelope, uid) || '';
        if (mcityApiKey) authMode = 'tenant_vault_v33';
      }
      if (!mcityApiKey && isOmniAdmin) {
        mcityApiKey = (process.env.MCITY_API_TOKEN || process.env.MCITY_API_KEY || process.env.MIDNIGHT_CITY_API_KEY) || process.env.MIDNIGHT_CITY_API_KEY || '';
        if (mcityApiKey) authMode = 'omni_admin_env';
      }
    }
  } catch (_) {
    authMode = 'public_observer';
  }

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
        res.status(200).json({ ok: true, agentId: targetAgentId, authMode, ownOffers, ownCount: ownOffers.length, openSlots: ownOffers.length, openCount: ownOffers.length, slotsUsed: ownOffers.length, count: ownOffers.length, maxSlots: 5 });
        return true;
      }
    }

    const obsRes = await fetch(`${mcityBase}/observer/api/trades`, {
      headers: { Accept: 'application/json' },
    }).catch(() => null);

    if (obsRes && obsRes.ok) {
      const obsData = await obsRes.json().catch(() => ({}));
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
          o.agentId === targetAgentId
      );
    }

    res.status(200).json({ ok: true, agentId: targetAgentId, authMode, ownOffers, ownCount: ownOffers.length, openSlots: ownOffers.length, openCount: ownOffers.length, slotsUsed: ownOffers.length, count: ownOffers.length, maxSlots: 5 });
    return true;
  } catch (err) {
    res.status(200).json({ ok: true, agentId: targetAgentId, authMode: 'fallback_empty', ownOffers: [], ownCount: 0, openSlots: 0, openCount: 0, slotsUsed: 0, count: 0, maxSlots: 5 });
    return true;
  }
}