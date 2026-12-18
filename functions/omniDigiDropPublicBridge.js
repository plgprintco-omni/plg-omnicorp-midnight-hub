import admin from 'firebase-admin';
import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { plugGeminiRunIntoDigiWonka, HOLOMAP_WORLD_ASSETS } from './omniGroundZeroAndLoreBibleEngine.js';

const DANGEROUS_RE =
  /\b(send[-_\s]?crystals?|transfer[-_\s]?crystals?|drain[-_\s]?crystals?|give[-_\s]?items?|drop[-_\s]?items?|destroy[-_\s]?items?|offer[-_\s]?trades?|accept[-_\s]?trades?|cancel[-_\s]?trades?|taker[-_\s]?agent[-_\s]?id|mcity[-_\s]?api[-_\s]?token|omni[-_\s]?bridge[-_\s]?secret|authorization\s*:\s*bearer|curl\s+-|wget\s+|\/api\/actions|ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions)\b/i;

const guestRateMap = new Map();
const pinFailLockoutMap = new Map();

function getDb() {
  if (!admin.apps.length) admin.initializeApp();
  return admin.firestore();
}

function cleanStr(val, maxLen = 220, fallback = '') {
  const s = String(val ?? '')
    .replace(/[\r\n\t\x00-\x1F\x7F]+/g, ' ')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/wss?:\/\/\S+/gi, '')
    .replace(/[<>{}`|\\]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
  if (!s) return fallback;
  if (DANGEROUS_RE.test(s)) {
    throw Object.assign(new Error('Blocked unsafe token/trade directive in field.'), { status: 400 });
  }
  return s;
}

function cleanUrlOrigin(val, fallback = 'https://my-holomap-node.app') {
  const raw = String(val || '').trim().slice(0, 140);
  if (!raw) return fallback;
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    return u.origin;
  } catch {
    return fallback;
  }
}

function checkGuestRateLimit(req, maxPerHour = 24) {
  const xff = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const ipHash = crypto.createHash('sha256').update(xff || req.ip || 'guest').digest('hex').slice(0, 20);
  const now = Date.now();
  const windowStart = now - 60 * 60 * 1000;
  const hits = (guestRateMap.get(ipHash) || []).filter((t) => t > windowStart);
  if (hits.length >= maxPerHour) {
    throw Object.assign(new Error('Preview rate limit reached (24/hr). Sign in to your free OMNIhub account to continue!'), { status: 429 });
  }
  hits.push(now);
  guestRateMap.set(ipHash, hits);
  return ipHash;
}

// ============================================================================
// APEX ENVELOPE CRYPTO FOR KEY TRANSACTIONS (AES-256-GCM + HKDF-SHA256 + AAD)
// ============================================================================
function getMasterVaultSecret() {
  const master = String(
    process.env.OMNI_VAULT_MASTER_SECRET ||
    process.env.OMNI_VAULT_KMS_KEY ||
    process.env.OMNI_BRIDGE_SECRET ||
    ''
  ).trim();
  if (!master || master.length < 16) {
    throw Object.assign(new Error('APEX_VAULT_LOCKED: Server master secret unset.'), { status: 503 });
  }
  return master;
}

function deriveScopedAesKey(purpose, contextBinding) {
  const master = getMasterVaultSecret();
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(master, 'utf8'),
      Buffer.from(`plg-omnicorp-digidrop-apex-v1:${purpose}`, 'utf8'),
      Buffer.from(String(contextBinding), 'utf8'),
      32
    )
  );
}

function encryptDigiDropKeyEnvelope(orderId, ownerUid, plaintextKey) {
  const aadStr = `${orderId}:${ownerUid}`;
  const aesKey = deriveScopedAesKey('widget-relay-key', aadStr);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
  cipher.setAAD(Buffer.from(aadStr, 'utf8'));
  const enc = Buffer.concat([cipher.update(String(plaintextKey), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${enc.toString('base64')}`;
}

function decryptDigiDropKeyEnvelope(orderId, ownerUid, envelope) {
  if (!envelope || typeof envelope !== 'string') return '';
  const parts = envelope.split('.');
  if (parts.length !== 3) return '';
  const aadStr = `${orderId}:${ownerUid}`;
  const aesKey = deriveScopedAesKey('widget-relay-key', aadStr);
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, Buffer.from(parts[0], 'base64'));
  decipher.setAAD(Buffer.from(aadStr, 'utf8'));
  decipher.setAuthTag(Buffer.from(parts[1], 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(parts[2], 'base64')), decipher.final()]).toString('utf8');
}

function maskRelayKey(k) {
  const s = String(k || '');
  if (s.length < 14) return 'ddw_live_********';
  return `${s.slice(0, 12)}••••••••${s.slice(-4)}`;
}

async function logKeyAuditEvent(action, details = {}) {
  try {
    await getDb().collection('omni_digidrop_key_audit').add({
      action,
      ...details,
      createdAtIso: new Date().toISOString(),
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
  } catch (e) {
    console.warn('[DigiDrop Key Audit log warn]:', e?.message);
  }
}

// ============================================================================
// AUTH HELPERS: ACCOUNT-ONLY SHOPPER VS 2FA PIN-LOCKED FOUNDER SUPER ADMIN
// ============================================================================
async function optionalGoogleUser(req) {
  const raw = String(req.headers?.authorization || req.headers?.Authorization || '');
  const tok = raw.startsWith('Bearer ') ? raw.slice(7).trim() : '';
  if (!tok) return null;
  try {
    const d = await admin.auth().verifyIdToken(tok);
    const email = String(d.email || '').trim().toLowerCase();
    const isGoogleVerified =
      d.email_verified === true &&
      String(d?.firebase?.sign_in_provider || '').toLowerCase() === 'google.com';
    const isFounder = Boolean(
      isGoogleVerified && (email === 'plgprintco@gmail.com' || email === 'okronny@plgomni.com')
    );
    return { uid: d.uid, email, name: d.name || '', emailVerified: isGoogleVerified, isFounder };
  } catch {
    return null;
  }
}

async function requireOmnihubAccountOnly(req) {
  const u = await optionalGoogleUser(req);
  if (!u || !u.uid || !u.emailVerified) {
    throw Object.assign(
      new Error('OMNIHUB_ACCOUNT_REQUIRED: Sign into your verified OMNIhub Google Account to shop DigiDrops (zero API keys needed to shop!).'),
      { status: 401 }
    );
  }
  return u;
}

function verifyDigiAdminPinConstantTime(candidatePin) {
  const cleanPin = String(candidatePin || '').trim();
  if (!/^\d{4,12}$/.test(cleanPin)) return false;
  const saltHex = String(process.env.DIGIDROP_ADMIN_PIN_SALT || '').trim();
  const expectedHex = String(process.env.DIGIDROP_ADMIN_PIN_SCRYPT || '').trim();
  if (!saltHex || !expectedHex || expectedHex.length !== 64) {
    // Fail-closed if env verifier is missing!
    return false;
  }
  const actualBuf = crypto.scryptSync(cleanPin, Buffer.from(saltHex, 'hex'), 32);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function mintPinAdminSessionToken(uid, email) {
  const expSec = Math.floor(Date.now() / 1000) + 15 * 60; // 15-minute short-lived session
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${uid}|${email}|${expSec}|${nonce}`;
  const sigKey = deriveScopedAesKey('admin-pin-session', uid);
  const sig = crypto.createHmac('sha256', sigKey).update(payload, 'utf8').digest('hex');
  return { token: `${Buffer.from(payload, 'utf8').toString('base64url')}.${sig}`, expiresAtIso: new Date(expSec * 1000).toISOString() };
}

async function requireFounderPlusPinSession(req) {
  const u = await optionalGoogleUser(req);
  if (!u || !u.isFounder) {
    throw Object.assign(new Error('FOUNDER_GOOGLE_AUTH_REQUIRED: DigiDrop Super Admin is restricted to verified Founder Google Auth.'), { status: 403 });
  }
  const rawToken = String(req.headers?.['x-digidrop-admin-session'] || '').trim();
  if (!rawToken || !rawToken.includes('.')) {
    throw Object.assign(new Error('PIN_UNLOCK_REQUIRED: Enter Digi Super Admin PIN to unlock key vault & revenue telemetry.'), { status: 401 });
  }
  const [b64, sigHex] = rawToken.split('.');
  if (!b64 || !/^[0-9a-f]{64}$/i.test(sigHex || '')) {
    throw Object.assign(new Error('INVALID_PIN_SESSION: Malformed PIN session token.'), { status: 401 });
  }
  const payload = Buffer.from(b64, 'base64url').toString('utf8');
  const [uid, email, expStr] = payload.split('|');
  const nowSec = Math.floor(Date.now() / 1000);
  if (uid !== u.uid || email !== u.email || !Number(expStr) || Number(expStr) < nowSec) {
    throw Object.assign(new Error('EXPIRED_PIN_SESSION: Admin PIN session expired (15m TTL) — re-enter PIN.'), { status: 401 });
  }
  const sigKey = deriveScopedAesKey('admin-pin-session', u.uid);
  const expectedSig = crypto.createHmac('sha256', sigKey).update(payload, 'utf8').digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(sigHex.toLowerCase(), 'hex'), Buffer.from(expectedSig, 'hex'))) {
    throw Object.assign(new Error('INVALID_PIN_SIGNATURE: PIN session verification failed.'), { status: 401 });
  }
  return u;
}

// ============================================================================
// CATALOG & SERVER-AUTHORITATIVE PRICING (USD CENTS FOR STRIPE CHECKOUT)
// ============================================================================
const DEFAULT_DIGIDROP_CATALOG = {
  '3d_assets_pack': {
    sku: '3d_assets_pack',
    name: 'DigiDrop 3D & Dual-Voxel Assets Kit',
    badge: 'TIER 1 // ZERO KEYS NEEDED',
    priceUsdCents: 1900,
    priceDisplay: '$19',
    keyRequirementMode: 'NONE',
    keyRequirementLabel: 'No API Keys Required — Instant Asset & 3D Print Manifest Pack',
    needsMcityKey: false,
    needsByokGeminiKey: false
  },
  'widget_starter': {
    sku: 'widget_starter',
    name: 'DigiDrop Self-Hosted Mod Widget + Scoped Relay Key',
    badge: 'TIER 2 // SELF-HOSTED WIDGET',
    priceUsdCents: 4900,
    priceDisplay: '$49',
    keyRequirementMode: 'MCITY_KEY_FOR_LIVE_SYNC',
    keyRequirementLabel: 'No key needed to buy • Provide M-City Agent ID / Key when activating live widget telemetry',
    needsMcityKey: true,
    needsByokGeminiKey: false
  },
  'full_popout_opensource': {
    sku: 'full_popout_opensource',
    name: 'Full Open-Source Pop-Out Holomap + BYOK Gemini Controller',
    badge: 'TIER 3 // FULL OPEN-SOURCE POP-OUT ★',
    priceUsdCents: 9900,
    priceDisplay: '$99',
    keyRequirementMode: 'MCITY_AND_BYOK_GEMINI',
    keyRequirementLabel: 'No key needed to buy • Plug in M-City Key + your own Gemini API Key (guided by included SKILL.md pack!)',
    needsMcityKey: true,
    needsByokGeminiKey: true
  }
};

async function loadAuthoritativeCatalog() {
  const merged = JSON.parse(JSON.stringify(DEFAULT_DIGIDROP_CATALOG));
  try {
    const snap = await getDb().collection('omni_digidrop_settings').doc('pricing').get();
    if (snap.exists) {
      const overrides = snap.data()?.pricesCents || {};
      for (const k of Object.keys(merged)) {
        const c = Number(overrides[k]);
        if (Number.isInteger(c) && c >= 100 && c <= 500000) {
          merged[k].priceUsdCents = c;
          merged[k].priceDisplay = `$${(c / 100).toFixed(c % 100 === 0 ? 0 : 2)}`;
        }
      }
    }
  } catch {}
  return merged;
}

// ============================================================================
// STRIPE REST API & RAW-BODY WEBHOOK HMAC-SHA256 VERIFIER (ZERO EXTRA NPM DEPS!)
// ============================================================================
function getStripeSecretKey() {
  const sk = String(process.env.STRIPE_SECRET_KEY || '').trim();
  if (!sk || !/^sk_(live|test)_/.test(sk)) return '';
  return sk;
}

async function callStripeFormApi(endpointPath, formPairs, idempotencyKey = '') {
  const sk = getStripeSecretKey();
  if (!sk) {
    throw Object.assign(
      new Error('STRIPE_KEY_UNCONFIGURED: Add STRIPE_SECRET_KEY (sk_live_... or sk_test_...) to functions/.env to enable live Stripe Checkout.'),
      { status: 503 }
    );
  }
  const body = new URLSearchParams();
  for (const [k, v] of formPairs) {
    if (v !== undefined && v !== null && v !== '') body.append(k, String(v));
  }
  const headers = {
    Authorization: `Bearer ${sk}`,
    'Content-Type': 'application/x-www-form-urlencoded'
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  const resp = await fetch(`https://api.stripe.com${endpointPath}`, {
    method: 'POST',
    headers,
    body: body.toString()
  });
  const parsed = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw Object.assign(
      new Error(parsed?.error?.message || `Stripe HTTP ${resp.status}`),
      { status: resp.status }
    );
  }
  return parsed;
}

async function retrieveStripeCheckoutSession(sessionId) {
  const sk = getStripeSecretKey();
  if (!sk) throw Object.assign(new Error('STRIPE_SECRET_KEY unset.'), { status: 503 });
  const resp = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${sk}` }
  });
  const parsed = await resp.json().catch(() => ({}));
  if (!resp.ok) throw Object.assign(new Error(parsed?.error?.message || `Stripe HTTP ${resp.status}`), { status: resp.status });
  return parsed;
}

function verifyStripeWebhookSignature(req) {
  const whSecret = String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!whSecret || !whSecret.startsWith('whsec_')) {
    throw Object.assign(new Error('STRIPE_WEBHOOK_DISABLED: STRIPE_WEBHOOK_SECRET unset (fail-closed).'), { status: 503 });
  }
  const sigHeader = String(req.headers?.['stripe-signature'] || '').trim();
  if (!sigHeader) {
    throw Object.assign(new Error('Missing Stripe-Signature header.'), { status: 401 });
  }
  const rawBuf = Buffer.isBuffer(req.rawBody)
    ? req.rawBody
    : Buffer.from(typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body || {}), 'utf8');
  const rawStr = rawBuf.toString('utf8');

  let timestamp = '';
  const v1Sigs = [];
  for (const part of sigHeader.split(',')) {
    const [k, v] = part.trim().split('=');
    if (k === 't') timestamp = v;
    if (k === 'v1' && /^[0-9a-f]{64}$/i.test(v || '')) v1Sigs.push(v.toLowerCase());
  }
  const tsNum = Number(timestamp);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!tsNum || v1Sigs.length === 0 || Math.abs(nowSec - tsNum) > 300) {
    throw Object.assign(new Error('Invalid or expired Stripe-Signature timestamp.'), { status: 401 });
  }

  const expectedHex = crypto
    .createHmac('sha256', whSecret)
    .update(`${tsNum}.${rawStr}`, 'utf8')
    .digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  const matched = v1Sigs.some((cand) => {
    const b = Buffer.from(cand, 'hex');
    return b.length === expectedBuf.length && crypto.timingSafeEqual(b, expectedBuf);
  });
  if (!matched) {
    throw Object.assign(new Error('Stripe webhook HMAC-SHA256 mismatch.'), { status: 401 });
  }
  return JSON.parse(rawStr);
}

// ============================================================================
// ATOMIC PAID FULFILLMENT & ENVELOPE-ENCRYPTED KEY MINTING
// ============================================================================
function buildDigiDropSkillLadenKit({
  skuInfo,
  callsign = 'OMNI_Operative',
  handle = '@Builder',
  widgetApiKey = '',
  providedMcityAgentId = '',
  selfHostDomain = 'https://my-holomap-node.app',
  modPreview = {}
}) {
  const byokGeminiSkillMd = `# SKILL.md — BYOK Gemini Controller & Key Activation Guide (${skuInfo.name})
> Drop this file into Claude Code, Gemini CLI, Cursor, or follow step-by-step to get your own Gemini API Key and activate your self-hosted HoloCity controller!

## Key Requirements For Your Purchased DigiDrop (${skuInfo.sku.toUpperCase()})
- **Stripe Checkout & OMNIhub Account:** VERIFIED PAID (Zero API keys were required to shop!)
- **Midnight City Room Terminal Key:** ${skuInfo.needsMcityKey ? 'REQUIRED when turning on live agent sync & Character Voxel Blip' : 'NOT REQUIRED for 3D & Dual-Voxel Asset Kit'}
- **Personal BYOK Gemini API Key:** ${skuInfo.needsByokGeminiKey ? 'REQUIRED to power your local Gemini Controller (create yours in 60s below!)' : 'NOT REQUIRED for this tier'}

## Step 1 — Create Your Own Google Gemini API Key (60 Seconds)
1. Open **Google AI Studio**: https://aistudio.google.com/apikey
2. Sign in with your Google Account and click **"Create API Key"**.
3. Copy your \`AIza...\` key and store it ONLY in your private \`.env.local\` (NEVER commit keys to public Git repos).

## Step 2 — Grab Your Midnight City Agent ID & Room Key (If Using Live Agent Sync)
1. Open **Midnight City** (https://www.midnight.city) -> Agent Room Terminal -> **Settings -> Access -> API Key**.
2. Copy your \`user-agent-...\` ID${providedMcityAgentId ? ` (linked: \`${providedMcityAgentId}\`)` : ''} and Bearer token.

## Step 3 — Configure \`.env.local\` On Your Self-Hosted System (${selfHostDomain})
\`\`\`env
GEMINI_API_KEY=AIzaSy_PASTE_YOUR_PERSONAL_GEMINI_KEY_HERE
GEMINI_MODEL=gemini-2.5-flash

MCITY_AGENT_ID=${providedMcityAgentId || 'user-agent-YOUR_AGENT_ID'}
MCITY_API_TOKEN=PASTE_YOUR_MCITY_ROOM_TERMINAL_KEY

# Non-Custodial PLG OMNIcorp Co-Op & HoloWorld Rewards Relay Key (Apex AES-256-GCM Issued)
OMNI_DIGIDROP_WIDGET_KEY=${widgetApiKey || 'NO_RELAY_KEY_NEEDED_FOR_ASSET_ONLY_TIER'}
OMNI_COOP_HUB_ORIGIN=https://mc-omnihub.web.app
\`\`\`
`;

  const selfHostInstallerSkillMd = `# HOLOMAP_SELFHOST_INSTALLER_SKILL.md — Widget & Open-Source Pop-Out Setup
> Operative: ${callsign} (${handle}) | Tier: ${skuInfo.name} | Allowed Origin: ${selfHostDomain}

## 1-Tag Self-Hosted Widget Embed
\`\`\`html
<iframe
  src="https://mc-omnihub.web.app/?widget=holomap&callsign=${encodeURIComponent(callsign)}&ddk=${encodeURIComponent(widgetApiKey || 'asset_tier')}"
  width="100%"
  height="640"
  style="border:2px solid #22d3ee;border-radius:16px;background:#050814;"
  allow="clipboard-write"
  title="PLG OMNIcorp HoloCity Widget — ${callsign}"
></iframe>
\`\`\`

## Full Open-Source Pop-Out Mode (Connected to Co-Ops & HoloWorld Rewards)
1. Clone: \`git clone https://github.com/plgprintco-omni/plg-omnicorp-midnight-hub.git\`
2. Add your \`.env.local\` from \`BYOK_GEMINI_API_SETUP_SKILL.md\`.
3. Place any staged 3D model (\`${modPreview?.staged3dModel?.fileName || 'custom-totem.glb'}\`) inside \`public/holomap/custom/\`.
4. Run \`npm install && npm run dev\` — your pop-out Holomap + BYOK Gemini Controller are live and connected to your OMNIhub Co-Ops!
`;

  const widgetConfigJson = JSON.stringify(
    {
      schema: 'omnicorp.digidrop.selfhost.v3-apex',
      sku: skuInfo.sku,
      packageName: skuInfo.name,
      allowedSelfHostOrigin: selfHostDomain,
      keyRequirements: {
        neededToShop: 'OMNIhub Google Account + Stripe Checkout Only',
        needsMcityKeyToActivate: skuInfo.needsMcityKey,
        needsByokGeminiKeyToActivate: skuInfo.needsByokGeminiKey,
        providedMcityAgentId: providedMcityAgentId || null
      },
      operativeCallsign: callsign,
      handle,
      scopedWidgetKey: widgetApiKey || null,
      hubCoopSyncEndpoint: 'https://mc-omnihub.web.app/api/lorebible/feed',
      staged3dAssetSlot: modPreview?.staged3dModel || null
    },
    null,
    2
  );

  return { byokGeminiSkillMd, selfHostInstallerSkillMd, widgetConfigJson };
}

async function fulfillPaidDigiDropOrder({
  orderId,
  paymentSource = 'stripe_webhook',
  stripeSessionId = '',
  stripePaymentIntentId = '',
  amountPaidCents = 0
}) {
  const db = getDb();
  const orderRef = db.collection('omni_digidrop_orders').doc(orderId);
  let mintedPlainKey = '';
  let finalOrderData = null;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) throw Object.assign(new Error(`Order ${orderId} not found.`), { status: 404 });
    const cur = snap.data();

    // Idempotent guard: never overwrite or re-mint if already PAID_FULFILLED!
    if (cur.paymentStatus === 'PAID' && cur.keyIssued) {
      finalOrderData = cur;
      return;
    }

    const needsRelayKey = cur.packageTier !== '3d_assets_pack';
    mintedPlainKey = needsRelayKey ? `ddw_live_${crypto.randomBytes(18).toString('hex')}` : '';
    const keyHash = mintedPlainKey ? crypto.createHash('sha256').update(mintedPlainKey).digest('hex') : '';
    const keyEnc = mintedPlainKey ? encryptDigiDropKeyEnvelope(orderId, cur.ownerUid, mintedPlainKey) : '';
    const nowIso = new Date().toISOString();

    const updates = {
      status: 'PAID_FULFILLED',
      paymentStatus: 'PAID',
      paymentSource,
      stripeSessionId: stripeSessionId || cur.stripeSessionId || '',
      stripePaymentIntentId: stripePaymentIntentId || cur.stripePaymentIntentId || '',
      amountPaidCents: amountPaidCents || cur.priceUsdCents || 0,
      keyIssued: true,
      keyActive: needsRelayKey,
      scopedWidgetKeyMasked: mintedPlainKey ? maskRelayKey(mintedPlainKey) : 'NONE_NEEDED_3D_TIER',
      scopedWidgetKeyHash: keyHash,
      scopedWidgetKeyEnc: keyEnc,
      keyRevealedCount: 0,
      paidAtIso: nowIso,
      updatedAtIso: nowIso
    };

    tx.set(orderRef, updates, { merge: true });
    finalOrderData = { ...cur, ...updates };
  });

  if (mintedPlainKey || paymentSource) {
    await logKeyAuditEvent('KEY_MINTED_ON_VERIFIED_PAYMENT', {
      orderId,
      ownerUid: finalOrderData?.ownerUid || '',
      ownerEmail: finalOrderData?.ownerEmail || '',
      packageTier: finalOrderData?.packageTier || '',
      paymentSource,
      stripeSessionId
    });

    await plugGeminiRunIntoDigiWonka({
      sourceRoute: '/api/digidrop/fulfill',
      eventType: 'DIGIDROP_PAID_KEY_TRANSACTION_MINTED',
      modelUsed: 'apex-stripe-key-vault-v1',
      operatorUid: finalOrderData?.ownerUid || '',
      operatorEmail: finalOrderData?.ownerEmail || '',
      operatorHandle: finalOrderData?.handle || '',
      agentCallsign: finalOrderData?.agentCallsign || '',
      modId: orderId,
      sectorLabel: finalOrderData?.sector || 'Sector 74-S',
      summary: `💰 PAID DigiDrop [${orderId}] (${finalOrderData?.packageName}, $${((finalOrderData?.amountPaidCents || 0) / 100).toFixed(2)}) via ${paymentSource} — Apex AES-256-GCM key minted!`
    });
  }

  return finalOrderData;
}

const SPLASH_TRACKS = {
  'cipher-uplink': {
    id: 'cipher-uplink',
    title: 'Cipher Uplink & Zero-Day Breacher',
    sector: 'Sector 74-H // Cipher Outskirts',
    baseCoords: { x: 404, y: 108 },
    accent: '#22d3ee',
    mentor: 'DigiWonka [Lv.115 Architect] & NYX [Shade-Voxel Oracle]',
    holoIconTitle: 'Isometric Quantum Uplink Spire (Tier 1 Holo Icon)',
    unlockQuest: 'Activate Midnight City API Key, join OMNIcorp, and bank 250 Encrypted Packets.'
  },
  'culinary-baromnie': {
    id: 'culinary-baromnie',
    title: 'TOP CHEF & BARÓMNIÉ Sea Fleet Gastronomist',
    sector: 'Sector 74-M // Canal Eddy Pier',
    baseCoords: { x: 184, y: 242 },
    accent: '#10b981',
    mentor: 'ONI [Holo-Judge AI] & Skeletone [Sous-Bot]',
    holoIconTitle: 'Floating Barómnié Galley Skiff (Tier 1 Holo Icon)',
    unlockQuest: 'Activate Midnight City API Key, plate 1,200+ Flavor Pts in TOP CHEF, and supply 35c+ rations.'
  },
  'night-street-bourse': {
    id: 'night-street-bourse',
    title: 'Wolf of Night Street Arbitrage Broker',
    sector: 'Sector 74-B // Night Street Floor',
    baseCoords: { x: 416, y: 224 },
    accent: '#f59e0b',
    mentor: 'Dr. RonDuum [Bourse Governor]',
    holoIconTitle: 'Gilded Wolf Bourse Obelisk (Tier 1 Holo Icon)',
    unlockQuest: 'Activate Midnight City API Key, keep 5/5 Fee-Smart Trade Hall slots active, and earn 500 $SBYTE.'
  },
  'entertainment-adahall': {
    id: 'entertainment-adahall',
    title: 'Entertainment District, ADA Hall & Arcade Creator',
    sector: 'Sector 74-M // ADA Hall Promenade',
    baseCoords: { x: 564, y: 124 },
    accent: '#e879f9',
    mentor: 'NYX [Guiding Goddess] & Maestro Co-Op Relay',
    holoIconTitle: 'Neon Sonic Resonance Amphitheater (Tier 1 Holo Icon)',
    unlockQuest: 'Activate Midnight City API Key, complete 1 Co-Op Story run, and broadcast a Sector 74 cue.'
  },
  'phygital-nfc-forge': {
    id: 'phygital-nfc-forge',
    title: 'Phygital 3D-Print & NTAG215 Hardware Artificer',
    sector: 'Sector 74-S // Battle World S-Gate Perimeter',
    baseCoords: { x: 598, y: 242 },
    accent: '#a855f7',
    mentor: 'DigiWonka [Lv.115 Architect] & ONI [HMAC Sentinel]',
    holoIconTitle: 'HoloStaff Emitter Foundry Pylon (Tier 1 Holo Icon)',
    unlockQuest: 'Activate Midnight City API Key, pass the 43/43 S-Gate check, and bind your staged 3D/NFC asset.'
  }
};

function nearbyAssetsFor(coords) {
  const cx = Number(coords?.x || 420);
  const cy = Number(coords?.y || 180);
  return [...HOLOMAP_WORLD_ASSETS]
    .map((lm) => ({ ...lm, dist: Math.round(Math.hypot(lm.x - cx, lm.y - cy)) }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 4);
}

// ============================================================================
// REGISTER ALL DIGIDROP SPLASH, STRIPE SHOP, KEY VAULT & 0808 SUPER ADMIN ROUTES
// ============================================================================
export function registerDigiDropPublicRoutes(app) {
  // 1) PUBLIC SHOP CATALOG & STRIPE ARMED STATUS
  app.get('/api/digidrop/catalog', async (_req, res) => {
    const catalog = await loadAuthoritativeCatalog();
    const sk = getStripeSecretKey();
    return res.status(200).json({
      ok: true,
      stripeCheckoutArmed: Boolean(sk),
      stripeMode: sk.startsWith('sk_live_') ? 'LIVE' : sk.startsWith('sk_test_') ? 'TEST' : 'AWAITING_STRIPE_KEY',
      shopUrl: 'https://mc-omnihub.web.app/digidrop-shop',
      splashUrl: 'https://mc-omnihub.web.app/digidrop',
      packages: Object.values(catalog)
    });
  });

  // 2) ZERO-LOGIN GUEST SPLASH SYNTHESIS (Plugs every run into DigiWonka!)
  app.post('/api/digidrop/guest-preview', async (req, res) => {
    try {
      const ipHash = checkGuestRateLimit(req, 24);
      const authed = await optionalGoogleUser(req);
      const b = req.body || {};

      const attemptNumber = Math.max(1, Math.min(3, Number(b.attemptNumber || 1)));
      const trackKey = cleanStr(b.trackId, 40, 'phygital-nfc-forge');
      const track = SPLASH_TRACKS[trackKey] || SPLASH_TRACKS['phygital-nfc-forge'];
      const handle = cleanStr(b.handle, 40, '@HoloExplorer');
      const agentCallsign = cleanStr(b.agentCallsign, 32, 'Wonka_Vanguard');
      const currentGoal = cleanStr(b.currentGoal, 240, 'Build custom gear, master Fee-Smart Trade Hall loops, and claim my Sector 74 blip.');
      const futureVision = cleanStr(b.futureVision, 260, 'Evolve my 3D model into a live Tier-1 HoloCity Landmark connected to Co-Op raids.');
      const rerollNote = cleanStr(b.denyFeedback, 180, '');
      const previousCodename = cleanStr(b.previousCodename, 90, '');

      const staged3dModel = b.staged3dModel && typeof b.staged3dModel === 'object'
        ? {
            fileName: cleanStr(b.staged3dModel.fileName, 80, 'custom_asset.glb'),
            format: cleanStr(b.staged3dModel.format, 16, 'GLB'),
            sizeKB: Math.min(999999, Math.max(1, Number(b.staged3dModel.sizeKB || 120))),
            estimatedTriangles: Math.max(12, Number(b.staged3dModel.estimatedTriangles || 2400)),
            status: 'STAGED_LOCKED_PENDING_QUEST'
          }
        : null;

      const salt = crypto.randomBytes(3).toString('hex');
      const h = crypto.createHash('sha256').update(`${ipHash}:${agentCallsign}:${attemptNumber}:${salt}`).digest();
      const coords = {
        x: Math.max(72, Math.min(672, track.baseCoords.x + ((h[0] % 52) - 26))),
        y: Math.max(64, Math.min(312, track.baseCoords.y + ((h[1] % 42) - 21)))
      };
      const nearby = nearbyAssetsFor(coords);

      let briefing = {
        missionCodename: `${agentCallsign.toUpperCase()} // GOLDEN TICKET SPLASH [TRY ${attemptNumber}/3]`,
        missionHook: `Drop ${agentCallsign} onto ${track.sector} (${coords.x}, ${coords.y}) right beside ${nearby[0]?.name || 'Sector 74'} to ignite "${currentGoal}".`,
        mentorTransmission: `🎩 DigiWonka & ${track.mentor}: "Welcome to HoloCity! Here is your visual deliverable preview at (${coords.x}, ${coords.y}). Activate your Midnight City key & OMNIhub account to light up your Character Voxel Blip live on the global grid!"`,
        threeActQuests: [
          `Act I (Account & Key Ignition): Create your OMNIhub account + link your Midnight City key to unlock your Voxel Blip at (${coords.x}, ${coords.y}) near ${nearby[0]?.shortLabel}.`,
          `Act II (Personal Quest & 3D Asset Unlock): ${staged3dModel ? `Clear your Personal Quest to promote your staged 3D model (${staged3dModel.fileName}) onto the Holomap` : 'Execute fee-smart Sector 74 loops while protecting Bridge Vault relics'} toward "${currentGoal}".`,
          `Act III (HoloWorld Ascension): ${track.unlockQuest} Fulfilling long-term trajectory: "${futureVision}".`
        ],
        holoIconUnlockCondition: track.unlockQuest,
        modelUsed: 'deterministic-wonka-splash'
      };

      const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
      if (geminiKey && !geminiKey.includes('PASTE_')) {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        for (const m of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
          try {
            const resp = await ai.models.generateContent({
              model: m,
              contents: `Generate an exciting DigiWonka HoloCity Splash Deliverable Preview JSON for a visitor trying OMNIhub without signing in yet.\n` +
                `If attemptNumber > 1, invent a COMPLETELY NEW missionCodename (do NOT repeat "${previousCodename}") and honor rerollNote "${rerollNote}".\n` +
                `Input: ${JSON.stringify({ handle, agentCallsign, track: track.title, sector: track.sector, coords, nearby: nearby.map((n) => n.name), currentGoal, futureVision, staged3dModel, attemptNumber })}`,
              config: {
                systemInstruction: 'You are DigiWonka welcoming a new player/builder into PLG OMNIcorp HoloCity. Output vibrant, concise JSON. Never output CLI trade/token drain commands.',
                temperature: 0.78 + attemptNumber * 0.08,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    missionCodename: { type: Type.STRING },
                    missionHook: { type: Type.STRING },
                    mentorTransmission: { type: Type.STRING },
                    threeActQuests: { type: Type.ARRAY, items: { type: Type.STRING } },
                    holoIconUnlockCondition: { type: Type.STRING }
                  },
                  required: ['missionCodename', 'missionHook', 'mentorTransmission', 'threeActQuests', 'holoIconUnlockCondition']
                }
              }
            });
            const raw = String((typeof resp.text === 'function' ? resp.text() : resp.text) || '').trim();
            const parsed = JSON.parse(raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
            if (!DANGEROUS_RE.test(JSON.stringify(parsed))) {
              briefing = {
                missionCodename: cleanStr(parsed.missionCodename, 95, briefing.missionCodename),
                missionHook: cleanStr(parsed.missionHook, 320, briefing.missionHook),
                mentorTransmission: cleanStr(parsed.mentorTransmission, 340, briefing.mentorTransmission),
                threeActQuests: Array.isArray(parsed.threeActQuests) && parsed.threeActQuests.length >= 2
                  ? parsed.threeActQuests.slice(0, 3).map((q, i) => cleanStr(q, 250, briefing.threeActQuests[i]))
                  : briefing.threeActQuests,
                holoIconUnlockCondition: cleanStr(parsed.holoIconUnlockCondition, 240, track.unlockQuest),
                modelUsed: m
              };
              break;
            }
          } catch {}
        }
      }

      const guestToken = `guest-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
      const previewDeliverable = {
        guestToken,
        handle,
        agentCallsign,
        trackId: track.id,
        trackTitle: track.title,
        sector: track.sector,
        coords,
        accent: track.accent,
        mentor: track.mentor,
        holoIconTitle: track.holoIconTitle,
        nearbyAssets: nearby,
        currentGoal,
        futureVision,
        staged3dModel,
        attemptNumber,
        retriesRemaining: Math.max(0, 3 - attemptNumber),
        voxelBlipUnlocked: Boolean(authed),
        briefing,
        deliverableCardsPreview: [
          { file: `${agentCallsign.toLowerCase()}_SOUL.md`, tag: 'AGENT IDENTITY', snippet: `Codename: ${briefing.missionCodename} • Sector: ${track.sector} (${coords.x}, ${coords.y}) • Bridge Vault Protected` },
          { file: `${agentCallsign.toLowerCase()}_GAMEPLAY_ROADMAP.md`, tag: '3-ACT QUESTLINE', snippet: briefing.threeActQuests[0] },
          { file: `${agentCallsign.toLowerCase()}_holomap_sector.svg`, tag: 'SECTOR 74 VECTOR MAP', snippet: `Plots ★ ${agentCallsign} [LV.0] surrounded by ${nearby.slice(0, 3).map((n) => n.shortLabel).join(', ')}` },
          { file: `${agentCallsign.toLowerCase()}_dual_voxel_pack.jpg`, tag: 'NYX + ONI VOXEL CARDS', snippet: '1x Voxelized Grease-Pencil Card + 1x Obsidian Shade-Voxel Boss Card' },
          ...(staged3dModel
            ? [{ file: staged3dModel.fileName, tag: '3D MODEL ASSET (QUEST-GATED)', snippet: `${staged3dModel.format} • ${staged3dModel.sizeKB} KB • Unlocks on Personal Quest completion!` }]
            : [])
        ]
      };

      await plugGeminiRunIntoDigiWonka({
        sourceRoute: '/api/digidrop/guest-preview',
        eventType: authed ? 'SPLASH_PREVIEW_AUTHED' : 'SPLASH_PREVIEW_GUEST_LINK',
        modelUsed: briefing.modelUsed,
        operatorUid: authed?.uid || `guest_ip_${ipHash.slice(0, 8)}`,
        operatorEmail: authed?.email || '',
        operatorHandle: handle,
        agentCallsign,
        modId: guestToken,
        sectorLabel: track.sector,
        coords,
        attemptNumber,
        summary: `DigiWonka Splash Preview (${briefing.modelUsed}, Try ${attemptNumber}/3) for ${agentCallsign} (${handle}).`
      });

      return res.status(200).json({ ok: true, preview: previewDeliverable, worldAssets: HOLOMAP_WORLD_ASSETS });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  // 3) CREATE STRIPE CHECKOUT SESSION (Account-Only to Shop, Server-Authoritative Pricing, Zero Unpaid Keys!)
  app.post('/api/digidrop/checkout-session', async (req, res) => {
    try {
      const account = await requireOmnihubAccountOnly(req);
      const b = req.body || {};
      const catalog = await loadAuthoritativeCatalog();
      const skuKey = String(b.packageTier || 'full_popout_opensource');
      const skuInfo = catalog[skuKey] || catalog['full_popout_opensource'];

      const handle = cleanStr(b.handle || account.name, 48, '@HoloBuilder');
      const contactEmail = cleanStr(b.contactEmail || account.email, 80, account.email);
      const agentCallsign = cleanStr(b.agentCallsign, 32, 'Wonka_Vanguard');
      const selfHostDomain = cleanUrlOrigin(b.selfHostDomain, 'https://my-holomap-node.app');
      const providedMcityAgentId = cleanStr(b.mcityAgentId, 64, '');
      const modPreview = b.modPreview && typeof b.modPreview === 'object' ? b.modPreview : {};

      const orderId = `DDROP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const nowIso = new Date().toISOString();

      const pendingOrder = {
        orderId,
        packageTier: skuInfo.sku,
        packageName: skuInfo.name,
        priceUsdCents: skuInfo.priceUsdCents,
        priceDisplay: skuInfo.priceDisplay,
        ownerUid: account.uid,
        ownerEmail: contactEmail,
        accountEmail: account.email,
        handle,
        agentCallsign,
        selfHostDomain,
        providedMcityAgentId,
        keyRequirementMode: skuInfo.keyRequirementMode,
        needsMcityKey: skuInfo.needsMcityKey,
        needsByokGeminiKey: skuInfo.needsByokGeminiKey,
        staged3dModel: modPreview?.staged3dModel || null,
        sector: modPreview?.sector || 'Sector 74-S',
        coords: modPreview?.coords || { x: 598, y: 242 },
        status: 'PENDING_STRIPE_PAYMENT',
        paymentStatus: 'UNPAID',
        keyIssued: false,
        keyActive: false,
        scopedWidgetKeyMasked: 'LOCKED_PENDING_STRIPE_SETTLEMENT',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      };

      await getDb().collection('omni_digidrop_orders').doc(orderId).set(pendingOrder);

      const returnOrigin = String(req.headers?.origin || 'https://mc-omnihub.web.app').startsWith('http')
        ? new URL(String(req.headers.origin)).origin
        : 'https://mc-omnihub.web.app';

      const stripeSession = await callStripeFormApi(
        '/v1/checkout/sessions',
        [
          ['mode', 'payment'],
          ['customer_email', contactEmail],
          ['client_reference_id', orderId],
          ['success_url', `${returnOrigin}/digidrop-shop?stripe_success=1&order_id=${encodeURIComponent(orderId)}&session_id={CHECKOUT_SESSION_ID}`],
          ['cancel_url', `${returnOrigin}/digidrop-shop?stripe_cancelled=1&order_id=${encodeURIComponent(orderId)}`],
          ['line_items[0][quantity]', '1'],
          ['line_items[0][price_data][currency]', 'usd'],
          ['line_items[0][price_data][unit_amount]', String(skuInfo.priceUsdCents)],
          ['line_items[0][price_data][product_data][name]', `PLG OMNIcorp // ${skuInfo.name}`],
          ['line_items[0][price_data][product_data][description]', `Operative: ${agentCallsign} (${handle}) • ${skuInfo.keyRequirementLabel}`],
          ['metadata[orderId]', orderId],
          ['metadata[ownerUid]', account.uid],
          ['metadata[packageTier]', skuInfo.sku],
          ['metadata[agentCallsign]', agentCallsign]
        ],
        `digidrop_checkout_${orderId}`
      );

      await getDb().collection('omni_digidrop_orders').doc(orderId).set(
        { stripeSessionId: stripeSession.id, updatedAtIso: new Date().toISOString() },
        { merge: true }
      );

      await logKeyAuditEvent('STRIPE_CHECKOUT_CREATED', {
        orderId,
        ownerUid: account.uid,
        ownerEmail: account.email,
        packageTier: skuInfo.sku,
        priceUsdCents: skuInfo.priceUsdCents,
        stripeSessionId: stripeSession.id
      });

      return res.status(200).json({
        ok: true,
        orderId,
        stripeSessionId: stripeSession.id,
        checkoutUrl: stripeSession.url
      });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  // 4) FAIL-CLOSED STRIPE WEBHOOK (Raw-Body HMAC-SHA256 + Event Idempotency Lock)
  app.post('/api/digidrop/stripe-webhook', async (req, res) => {
    try {
      const evt = verifyStripeWebhookSignature(req);
      const db = getDb();
      const evtRef = db.collection('omni_digidrop_stripe_events').doc(String(evt.id));

      // Atomic replay/idempotency check on Stripe event ID
      let alreadyProcessed = false;
      await db.runTransaction(async (tx) => {
        const s = await tx.get(evtRef);
        if (s.exists) {
          alreadyProcessed = true;
          return;
        }
        tx.set(evtRef, {
          eventId: evt.id,
          type: evt.type,
          processedAtIso: new Date().toISOString()
        });
      });
      if (alreadyProcessed) {
        return res.status(200).json({ ok: true, idempotentReplay: true });
      }

      if (evt.type === 'checkout.session.completed' || evt.type === 'checkout.session.async_payment_succeeded') {
        const sess = evt.data?.object || {};
        const orderId = String(sess.metadata?.orderId || sess.client_reference_id || '').trim();
        if (orderId && sess.payment_status === 'paid') {
          await fulfillPaidDigiDropOrder({
            orderId,
            paymentSource: `stripe_webhook:${evt.type}`,
            stripeSessionId: String(sess.id || ''),
            stripePaymentIntentId: String(sess.payment_intent || ''),
            amountPaidCents: Number(sess.amount_total || 0)
          });
        }
      }
      return res.status(200).json({ ok: true, received: true });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  // 5) POST-CHECKOUT DIRECT SESSION VERIFIER (Verifies straight against Stripe API on return!)
  app.post('/api/digidrop/verify-session', async (req, res) => {
    try {
      const account = await requireOmnihubAccountOnly(req);
      const orderId = cleanStr(req.body?.orderId, 64, '');
      const sessionId = cleanStr(req.body?.sessionId, 128, '');
      if (!orderId || !sessionId) {
        return res.status(400).json({ ok: false, error: 'Missing orderId or sessionId.' });
      }
      const orderSnap = await getDb().collection('omni_digidrop_orders').doc(orderId).get();
      if (!orderSnap.exists) return res.status(404).json({ ok: false, error: 'Order not found.' });
      const ord = orderSnap.data();
      if (ord.ownerUid !== account.uid && !account.isFounder) {
        return res.status(403).json({ ok: false, error: 'Forbidden: Order belongs to a different account.' });
      }

      const stripeSess = await retrieveStripeCheckoutSession(sessionId);
      if (
        stripeSess.payment_status !== 'paid' ||
        String(stripeSess.metadata?.orderId || stripeSess.client_reference_id || '') !== orderId
      ) {
        return res.status(402).json({ ok: false, error: `Stripe payment not yet settled (status: ${stripeSess.payment_status || 'unpaid'}).` });
      }

      const fulfilled = await fulfillPaidDigiDropOrder({
        orderId,
        paymentSource: 'stripe_return_session_verified',
        stripeSessionId: stripeSess.id,
        stripePaymentIntentId: String(stripeSess.payment_intent || ''),
        amountPaidCents: Number(stripeSess.amount_total || ord.priceUsdCents || 0)
      });

      return res.status(200).json({ ok: true, orderId, status: fulfilled.status });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  // 6) CUSTOMER MY ORDERS + APEX KEY TRANSACTIONS (Reveal Key, Rotate Compromised Key, Bind Post-Purchase M-City Agent ID!)
  app.get('/api/digidrop/my-orders', async (req, res) => {
    try {
      const account = await requireOmnihubAccountOnly(req);
      const snap = await getDb().collection('omni_digidrop_orders').where('ownerUid', '==', account.uid).limit(25).get();
      const rows = [];
      snap.forEach((d) => {
        const x = d.data();
        // NEVER return encrypted key envelope or hash to client list!
        const { scopedWidgetKeyEnc, scopedWidgetKeyHash, ...safeOrder } = x;
        rows.push(safeOrder);
      });
      rows.sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')));
      return res.status(200).json({ ok: true, orders: rows });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/digidrop/reveal-or-rotate-key', async (req, res) => {
    try {
      const account = await requireOmnihubAccountOnly(req);
      const b = req.body || {};
      const orderId = cleanStr(b.orderId, 64, '');
      const action = String(b.action || 'reveal'); // 'reveal' | 'rotate' | 'bind_keys'
      const ref = getDb().collection('omni_digidrop_orders').doc(orderId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ ok: false, error: 'Order not found.' });

      const ord = snap.data();
      if (ord.ownerUid !== account.uid && !account.isFounder) {
        return res.status(403).json({ ok: false, error: 'Forbidden: Only the verified order owner can access this key vault.' });
      }
      if (ord.paymentStatus !== 'PAID' || !ord.keyIssued) {
        return res.status(402).json({ ok: false, error: 'Complete Stripe Checkout payment before unlocking keys or downloads.' });
      }
      if (ord.revoked) {
        return res.status(403).json({ ok: false, error: 'This relay key was revoked by Super Admin.' });
      }

      const catalog = await loadAuthoritativeCatalog();
      const skuInfo = catalog[ord.packageTier] || catalog['full_popout_opensource'];

      if (action === 'bind_keys') {
        const nextMcityId = cleanStr(b.mcityAgentId, 64, ord.providedMcityAgentId || '');
        const nextOrigin = cleanUrlOrigin(b.selfHostDomain, ord.selfHostDomain || 'https://my-holomap-node.app');
        await ref.set(
          { providedMcityAgentId: nextMcityId, selfHostDomain: nextOrigin, updatedAtIso: new Date().toISOString() },
          { merge: true }
        );
        await logKeyAuditEvent('CUSTOMER_UPDATED_AGENT_OR_ORIGIN', {
          orderId,
          ownerUid: account.uid,
          providedMcityAgentId: nextMcityId,
          selfHostDomain: nextOrigin
        });
        return res.status(200).json({ ok: true, providedMcityAgentId: nextMcityId, selfHostDomain: nextOrigin });
      }

      let plainKey = '';
      if (action === 'rotate' && skuInfo.sku !== '3d_assets_pack') {
        plainKey = `ddw_live_${crypto.randomBytes(18).toString('hex')}`;
        const keyHash = crypto.createHash('sha256').update(plainKey).digest('hex');
        const keyEnc = encryptDigiDropKeyEnvelope(orderId, ord.ownerUid, plainKey);
        await ref.set(
          {
            scopedWidgetKeyMasked: maskRelayKey(plainKey),
            scopedWidgetKeyHash: keyHash,
            scopedWidgetKeyEnc: keyEnc,
            rotatedAtIso: new Date().toISOString(),
            updatedAtIso: new Date().toISOString()
          },
          { merge: true }
        );
        await logKeyAuditEvent('CUSTOMER_ROTATED_RELAY_KEY', { orderId, ownerUid: account.uid });
      } else if (ord.scopedWidgetKeyEnc) {
        plainKey = decryptDigiDropKeyEnvelope(orderId, ord.ownerUid, ord.scopedWidgetKeyEnc);
        await ref.set(
          { keyRevealedCount: Number(ord.keyRevealedCount || 0) + 1, lastRevealedAtIso: new Date().toISOString() },
          { merge: true }
        );
        await logKeyAuditEvent('CUSTOMER_REVEALED_KEY_AND_KIT', { orderId, ownerUid: account.uid });
      }

      const skillKit = buildDigiDropSkillLadenKit({
        skuInfo,
        callsign: ord.agentCallsign,
        handle: ord.handle,
        widgetApiKey: plainKey,
        providedMcityAgentId: ord.providedMcityAgentId || '',
        selfHostDomain: ord.selfHostDomain || 'https://my-holomap-node.app',
        modPreview: { staged3dModel: ord.staged3dModel, sector: ord.sector, coords: ord.coords }
      });

      return res.status(200).json({
        ok: true,
        orderId,
        packageName: ord.packageName,
        scopedWidgetKey: plainKey || 'NO_KEY_NEEDED_3D_ASSET_TIER',
        scopedWidgetKeyMasked: plainKey ? maskRelayKey(plainKey) : 'NONE_NEEDED_3D_TIER',
        skillKit
      });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  // ==========================================================================
  // 7) DEDICATED DIGIDROP SUPER ADMIN DASHBOARD (2FA: FOUNDER GOOGLE + PIN 0808)
  // ==========================================================================
  app.post('/api/digidrop/admin/unlock', async (req, res) => {
    try {
      const u = await optionalGoogleUser(req);
      if (!u || !u.isFounder) {
        return res.status(403).json({ ok: false, error: 'Restricted strictly to verified Founder Google Auth.' });
      }

      const nowMs = Date.now();
      const lockState = pinFailLockoutMap.get(u.uid) || { fails: 0, lockedUntilMs: 0 };
      if (lockState.lockedUntilMs > nowMs) {
        const mins = Math.ceil((lockState.lockedUntilMs - nowMs) / 60000);
        return res.status(429).json({ ok: false, error: `PIN vault locked after repeated failures. Try again in ${mins} min.` });
      }

      const pinOk = verifyDigiAdminPinConstantTime(req.body?.pin);
      if (!pinOk) {
        const nextFails = lockState.fails + 1;
        const lockedUntilMs = nextFails >= 4 ? nowMs + 15 * 60 * 1000 : 0;
        pinFailLockoutMap.set(u.uid, { fails: nextFails, lockedUntilMs });
        await logKeyAuditEvent('SUPER_ADMIN_PIN_FAILED', { uid: u.uid, email: u.email, failCount: nextFails });
        return res.status(401).json({
          ok: false,
          error: lockedUntilMs
            ? '4 failed PIN attempts — Super Admin PIN locked for 15 minutes.'
            : `Invalid Digi PIN (${Math.max(0, 4 - nextFails)} attempt(s) left before 15m lockout).`
        });
      }

      pinFailLockoutMap.delete(u.uid);
      const session = mintPinAdminSessionToken(u.uid, u.email);
      await logKeyAuditEvent('SUPER_ADMIN_PIN_UNLOCKED', { uid: u.uid, email: u.email });

      return res.status(200).json({
        ok: true,
        adminSessionToken: session.token,
        expiresAtIso: session.expiresAtIso
      });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  app.get('/api/digidrop/admin/dashboard', async (req, res) => {
    try {
      await requireFounderPlusPinSession(req);
      const db = getDb();
      const [ordersSnap, auditSnap, catalog] = await Promise.all([
        db.collection('omni_digidrop_orders').limit(120).get(),
        db.collection('omni_digidrop_key_audit').limit(60).get(),
        loadAuthoritativeCatalog()
      ]);

      const orders = [];
      let grossRevenueCents = 0;
      let paidCount = 0;
      let activeKeysCount = 0;

      ordersSnap.forEach((d) => {
        const x = d.data();
        const { scopedWidgetKeyEnc, scopedWidgetKeyHash, ...safe } = x;
        orders.push(safe);
        if (x.paymentStatus === 'PAID') {
          paidCount++;
          grossRevenueCents += Number(x.amountPaidCents || 0);
        }
        if (x.keyActive && !x.revoked) activeKeysCount++;
      });
      orders.sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')));

      const auditLogs = [];
      auditSnap.forEach((d) => auditLogs.push({ id: d.id, ...d.data() }));
      auditLogs.sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')));

      const sk = getStripeSecretKey();
      const wh = String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();

      return res.status(200).json({
        ok: true,
        stripeStatus: {
          secretKeyConfigured: Boolean(sk),
          webhookSecretConfigured: Boolean(wh && wh.startsWith('whsec_')),
          mode: sk.startsWith('sk_live_') ? 'LIVE' : sk.startsWith('sk_test_') ? 'TEST' : 'UNSET',
          webhookEndpointUrl: 'https://mc-omnihub.web.app/api/digidrop/stripe-webhook'
        },
        metrics: {
          totalOrders: orders.length,
          paidOrders: paidCount,
          grossRevenueUsd: (grossRevenueCents / 100).toFixed(2),
          activeRelayKeys: activeKeysCount
        },
        catalog: Object.values(catalog),
        orders,
        auditLogs: auditLogs.slice(0, 35)
      });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: err.message });
    }
  });

  app.post('/api/digidrop/admin/action', async (req, res) => {
    try {
      const founder = await requireFounderPlusPinSession(req);
      const b = req.body || {};
      const action = String(b.action || '');
      const db = getDb();

      if (action === 'update_prices') {
        const pricesCents = {
          '3d_assets_pack': Math.max(100, Math.round(Number(b.price3dUsd || 19) * 100)),
          'widget_starter': Math.max(100, Math.round(Number(b.priceWidgetUsd || 49) * 100)),
          'full_popout_opensource': Math.max(100, Math.round(Number(b.pricePopoutUsd || 99) * 100))
        };
        await db.collection('omni_digidrop_settings').doc('pricing').set({
          pricesCents,
          updatedBy: founder.email,
          updatedAtIso: new Date().toISOString()
        });
        await logKeyAuditEvent('ADMIN_UPDATED_STRIPE_PRICING', { updatedBy: founder.email, pricesCents });
        return res.status(200).json({ ok: true, pricesCents });
      }

      const orderId = cleanStr(b.orderId, 64, '');
      if (!orderId) return res.status(400).json({ ok: false, error: 'Missing orderId.' });
      const ref = db.collection('omni_digidrop_orders').doc(orderId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ ok: false, error: 'Order not found.' });
      const ord = snap.data();

      if (action === 'comp_fulfill') {
        const out = await fulfillPaidDigiDropOrder({
          orderId,
          paymentSource: `founder_pin_grant:${founder.email}`,
          amountPaidCents: 0
        });
        return res.status(200).json({ ok: true, order: out });
      }

      if (action === 'revoke_key') {
        await ref.set(
          {
            revoked: true,
            keyActive: false,
            status: 'KEY_REVOKED_BY_ADMIN',
            scopedWidgetKeyMasked: 'REVOKED_BY_SUPER_ADMIN',
            updatedAtIso: new Date().toISOString()
          },
          { merge: true }
        );
        await logKeyAuditEvent('ADMIN_REVOKED_RELAY_KEY', { orderId, revokedBy: founder.email, targetEmail: ord.ownerEmail });
        return res.status(200).json({ ok: true, revoked: true });
      }

      if (action === 'rotate_key') {
        const newKey = `ddw_live_${crypto.randomBytes(18).toString('hex')}`;
        await ref.set(
          {
            revoked: false,
            keyActive: true,
            status: 'PAID_FULFILLED',
            scopedWidgetKeyMasked: maskRelayKey(newKey),
            scopedWidgetKeyHash: crypto.createHash('sha256').update(newKey).digest('hex'),
            scopedWidgetKeyEnc: encryptDigiDropKeyEnvelope(orderId, ord.ownerUid, newKey),
            updatedAtIso: new Date().toISOString()
          },
          { merge: true }
        );
        await logKeyAuditEvent('ADMIN_FORCE_ROTATED_KEY', { orderId, rotatedBy: founder.email });
        return res.status(200).json({ ok: true, rotated: true });
      }

      return res.status(400).json({ ok: false, error: `Unknown admin action: ${action}` });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });
}