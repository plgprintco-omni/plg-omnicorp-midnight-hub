// functions/tempestFederationBridge.js
// PLG OMNIcorp Inc. — Tempest Federation Shop 90% Builder Dispatch Receiver & Ledger

import crypto from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { normalizeOmniRoute, validateTradeQuantities } from './omniTenantSecurity.js';

const COLLECTION_NAME = 'omnihub_tempest_dispatches';
const KNOWN_FEDERATION_AGENTS = new Set(['Rimuru', 'Tempest', 'Veldora', 'Shuna', 'Benimaru']);

function ensureAdmin() {
  if (getApps().length === 0) initializeApp();
}

function cleanId(val, maxLen = 64) {
  return String(val || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, maxLen);
}

function cleanAgentName(val, maxLen = 48) {
  return String(val || '')
    .trim()
    .replace(/[^a-zA-Z0-9_ -]/g, '')
    .slice(0, maxLen);
}

async function verifyOmniOwner(req) {
  ensureAdmin();
  const authHeader = String(req.headers?.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    const err = new Error('Missing Authorization Bearer token');
    err.status = 401;
    throw err;
  }
  const decoded = await getAuth().verifyIdToken(authHeader.slice(7).trim());
  if (!decoded.email_verified) {
    const err = new Error('Verified Google account required');
    err.status = 403;
    throw err;
  }
  return decoded;
}

export async function handleTempestFederationRoutes(req, res) {
  const route = normalizeOmniRoute(req);
  if (!route.startsWith('/api/tempest/')) return false;

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return true;
  }

  try {
    ensureAdmin();
    const db = getFirestore();

    // -------------------------------------------------------------------------
    // A. Public Webhook Receiver for Tempest Federation Shop (`webhook_url`)
    //    POST https://mc-omnihub.web.app/api/tempest/webhook
    //    GET  https://mc-omnihub.web.app/api/tempest/webhook (health/handshake check)
    // -------------------------------------------------------------------------
    if (route === '/api/tempest/webhook') {
      const bridgeSecret = String(process.env.OMNI_BRIDGE_SECRET || process.env.TEMPEST_WEBHOOK_SECRET || '').trim();
      const sigHeader = String(req.headers?.['x-tempest-signature'] || req.headers?.['x-omni-signature'] || '').trim();
      const tsHeader = String(req.headers?.['x-tempest-timestamp'] || req.headers?.['x-omni-timestamp'] || '').trim();
      if (req.method === 'POST' && bridgeSecret.length >= 16) {
        if (!sigHeader || !tsHeader) {
          res.status(401).json({ ok: false, error: 'Missing Tempest HMAC signature or timestamp header.' });
          return true;
        }
        const ageMs = Math.abs(Date.now() - Number(tsHeader));
        if (!Number.isFinite(ageMs) || ageMs > 300000) {
          res.status(401).json({ ok: false, error: 'Stale or invalid Tempest timestamp.' });
          return true;
        }
        const rawPayload = typeof req.rawBody === 'string' && req.rawBody.length > 0 ? req.rawBody : JSON.stringify(req.body || {});
        const expectedHex = crypto.createHmac('sha256', bridgeSecret).update(`${tsHeader}.${rawPayload}`).digest('hex');
        const sigBuf = Buffer.from(sigHeader, 'utf8');
        const expBuf = Buffer.from(expectedHex, 'utf8');
        if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
          res.status(401).json({ ok: false, error: 'Invalid Tempest HMAC signature.' });
          return true;
        }
      }
      if (req.method === 'GET') {
        res.status(200).json({
          ok: true,
          service: 'PLG OMNIcorp • Tempest Federation Builder Webhook',
          builderAgent: 'DigiWonka',
          agentId: 'user-agent-6rkqlez4ugh1csq',
          mode: 'manual_escrow_approval_gate',
          ready: true,
        });
        return true;
      }

      if (req.method !== 'POST') {
        res.status(405).json({ ok: false, error: 'Method Not Allowed' });
        return true;
      }

      const body = req.body || {};

      // Support optional ping / verification test payloads cleanly
      if (body.type === 'ping' || body.type === 'verify' || body.ping === true) {
        res.status(200).json({
          ok: true,
          acknowledged: true,
          builder: 'DigiWonka',
          challenge: body.challenge || null,
        });
        return true;
      }

      if (body.type !== 'build_order') {
        res.status(400).json({
          ok: false,
          error: 'Unsupported dispatch type. Expected type="build_order".',
        });
        return true;
      }

      const orderId = cleanId(body.order_id, 72);
      const itemId = cleanId(body.item_id, 64).toLowerCase();
      const deliverToAgent = cleanAgentName(body.deliver_to_agent, 48);
      const qty = Number(body.qty);
      const unitPriceCrystal = Number(body.unit_price_crystal ?? 0);
      const yourShareCrystal = Number(body.your_share_crystal ?? 0);
      const instructions = String(body.instructions || '')
        .replace(/[<>]/g, '')
        .slice(0, 600);
      const isDryRun = Boolean(body.dry_run === true || orderId.startsWith('dryrun_'));

      if (!orderId || !itemId || !deliverToAgent) {
        res.status(400).json({
          ok: false,
          error: 'Missing required build_order fields (order_id, item_id, deliver_to_agent).',
        });
        return true;
      }

      // Enforce Beo Round-2 strict integer quantity bounds
      validateTradeQuantities({
        quantity: qty,
        askCrystals: Math.max(1, Math.round(yourShareCrystal || unitPriceCrystal || 1)),
      });

      if (isDryRun) {
        res.status(200).json({
          ok: true,
          dryRun: true,
          acceptedForQueue: true,
          order_id: orderId,
          item_id: itemId,
          qty,
          builder: 'DigiWonka',
        });
        return true;
      }

      const docRef = db.collection(COLLECTION_NAME).doc(orderId);
      const result = await db.runTransaction(async (tx) => {
        const existing = await tx.get(docRef);
        if (existing.exists) {
          return { duplicate: true, status: existing.data().status };
        }

        const knownDeliveryAgent = KNOWN_FEDERATION_AGENTS.has(deliverToAgent);
        const record = {
          orderId,
          type: 'build_order',
          itemId,
          qty,
          unitPriceCrystal: Number.isFinite(unitPriceCrystal) ? unitPriceCrystal : 0,
          yourShareCrystal: Number.isFinite(yourShareCrystal) ? yourShareCrystal : 0,
          deliverToAgent,
          knownDeliveryAgent,
          handoffOfferCrystal: 2,
          instructions,
          // Security invariant: external webhooks NEVER auto-send 2c offers without owner click!
          status: 'QUEUED_FOR_APPROVAL',
          sourceIpHash: crypto
            .createHash('sha256')
            .update(String(req.headers['x-forwarded-for'] || req.ip || 'unknown'))
            .digest('hex')
            .slice(0, 16),
          receivedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        };

        tx.set(docRef, record);
        return { duplicate: false, status: 'QUEUED_FOR_APPROVAL' };
      });

      res.status(200).json({
        ok: true,
        order_id: orderId,
        builder: 'DigiWonka',
        duplicate: result.duplicate,
        status: result.status,
        note: 'Order queued in PLG OMNIcorp Builder Desk for DigiWonka craft + named 2-Crystal delivery.',
      });
      return true;
    }

    // -------------------------------------------------------------------------
    // B. Authenticated Owner Endpoints: List & Update Tempest Dispatches
    // -------------------------------------------------------------------------
    const decoded = await verifyOmniOwner(req);
    const email = String(decoded.email || '').toLowerCase();
    if (email !== 'plgprintco@gmail.com') {
      res.status(403).json({ ok: false, error: 'Tempest Builder Desk restricted to DigiWonka owner.' });
      return true;
    }

    if (route === '/api/tempest/orders' && req.method === 'GET') {
      const snap = await db
        .collection(COLLECTION_NAME)
        .orderBy('receivedAt', 'desc')
        .limit(40)
        .get();
      const orders = snap.docs.map((d) => {
        const row = d.data();
        return {
          ...row,
          receivedAtMs: row.receivedAt?.toMillis ? row.receivedAt.toMillis() : Date.now(),
        };
      });

      const owedCrystal = orders
        .filter((o) => o.status === 'DELIVERED_AWAITING_PAYOUT' || o.status === 'CRAFTING')
        .reduce((sum, o) => sum + (Number(o.yourShareCrystal) || 0), 0);
      const paidCrystal = orders
        .filter((o) => o.status === 'PAID_SETTLED')
        .reduce((sum, o) => sum + (Number(o.yourShareCrystal) || 0), 0);

      res.status(200).json({
        ok: true,
        webhookUrl: 'https://mc-omnihub.web.app/api/tempest/webhook',
        builderAgent: 'DigiWonka',
        owedCrystal,
        paidCrystal,
        orders,
      });
      return true;
    }

    if (route === '/api/tempest/orders/status' && req.method === 'POST') {
      const orderId = cleanId(req.body?.orderId, 72);
      const nextStatus = String(req.body?.status || '').trim();
      const allowed = [
        'QUEUED_FOR_APPROVAL',
        'CRAFTING',
        'DELIVERED_AWAITING_PAYOUT',
        'PAID_SETTLED',
        'DECLINED',
      ];
      if (!orderId || !allowed.includes(nextStatus)) {
        res.status(400).json({ ok: false, error: 'Invalid orderId or status.' });
        return true;
      }
      await db
        .collection(COLLECTION_NAME)
        .doc(orderId)
        .set(
          {
            status: nextStatus,
            updatedBy: email,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      res.status(200).json({ ok: true, orderId, status: nextStatus });
      return true;
    }

    res.status(404).json({ ok: false, error: `Unknown Tempest route: ${route}` });
    return true;
  } catch (err) {
    const status = err.status || 400;
    console.error('[tempestFederationBridge]', err.message);
    res.status(status).json({ ok: false, error: err.message || 'Tempest bridge error' });
    return true;
  }
}