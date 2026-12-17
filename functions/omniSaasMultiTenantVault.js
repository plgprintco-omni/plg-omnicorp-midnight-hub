import crypto from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export const SUPER_ADMIN_EMAIL = 'plgprintco@gmail.com';

export const DEFAULT_OMNIVERSE_THEME_MODS = [
  {
    id: 'solo_respawn',
    title: 'Solo Awakening // Respawn Shadow Protocol',
    patron: 'Respawn (OMNIverse Spawn Variant)',
    accent: 'violet',
    badgeLabel: '🗡️ SHADOW MONARCH MOD',
    storyline:
      'Hunt creatures in the Wilderness, harvest Soul Shards from high-tier nodes, and forge autonomous Combat Shades & Sprite assistants while climbing E-Rank -> S-Rank.',
    omniquests: [
      { id: 'sq-1', title: 'Awakening Trial: Reach Combined Skill Lv. 50', rewardBadge: 'E->C Rank Hunter Crest' },
      { id: 'sq-2', title: 'Wilderness Soul Harvest: 100+ Gather/Combat Ticks', rewardBadge: 'Shade Summoner Sigil' },
      { id: 'sq-3', title: 'Co-Op Tandem Trade: Complete 3 Peer Escrows with Party', rewardBadge: 'Shadow Guild Phygital 3D Badge' }
    ]
  },
  {
    id: 'doom_omniscan',
    title: 'Vik Von Doom // Latverian DuumBot Protocol',
    patron: 'Vik Von Doom (DR DUUM)',
    accent: 'emerald',
    badgeLabel: '🛡️ DOOMBOT COMMAND MOD',
    storyline:
      'Operate under OMNIscan v2 telemetry discipline — dominate Hacking terminals, automate .MD sub-agents, and fortify sovereign industrial stockpiles.',
    omniquests: [
      { id: 'dq-1', title: 'Cipher Supremacy: Train Hacking & Engineering +5 Levels', rewardBadge: 'OMNIscan v2 Architect Crest' },
      { id: 'dq-2', title: 'Iron Reserve: Accumulate 10,000+ Units in Operative Bag', rewardBadge: 'Latverian Vault Seal' },
      { id: 'dq-3', title: 'Co-Op Supply Drop: Reinforce an Allied OMNIcorp Operative', rewardBadge: '3D-Printed Doom Mask Emblem' }
    ]
  },
  {
    id: 'skeletone_syndicate',
    title: 'Skeletone // Bone-Vault Arbitrage Syndicate',
    patron: 'Skeletone',
    accent: 'amber',
    badgeLabel: '💀 BONE-VAULT SYNDICATE MOD',
    storyline:
      'Corner Midnight City Trade Hall spreads, keep 5/5 trade slots cycling high-margin contraband & tech, and stack Crystal liquidity in tandem.',
    omniquests: [
      { id: 'sk-1', title: '5-Slot Market Maker: Fill All 5 Trade Hall Slots', rewardBadge: 'Bone-Vault Broker Pin' },
      { id: 'sk-2', title: 'Crystal Surge: Cross 2,500c Liquid Balance', rewardBadge: 'Syndicate Treasury Crest' }
    ]
  },
  {
    id: 'tempest_citadel',
    title: 'Tempest Federation // Rimuru × Citadel Tandem',
    patron: 'Rimuru & @blackwolfx',
    accent: 'cyan',
    badgeLabel: '🏯 TEMPEST CITADEL MOD',
    storyline:
      'Fulfill high-priority crafting & supply dispatches alongside Tempest Federation to evolve the 4-Stage Holo-Citadel at Partner Plaza.',
    omniquests: [
      { id: 'tf-1', title: 'Citadel Contributor: Supply 100+ Precursor Materials', rewardBadge: 'Tempest Citadel Builder Badge' },
      { id: 'tf-2', title: 'Stage II Torii Push: Advance Group HGP Milestone', rewardBadge: 'Phygital NFC Citadel Totem' }
    ]
  },
  {
    id: 'omnicorp_standard',
    title: 'PLG OMNIcorp // Phygital Co-Op Operative',
    patron: 'DigiWonka (Founder)',
    accent: 'cyan',
    badgeLabel: '⚡ OMNICORP CO-OP OPERATIVE',
    storyline:
      'Full autonomous 24/7 Midnight City Co-Op progression with your own encrypted key vault, Solo System scheduler, Trade Hall desk, and Daily Growth Review.',
    omniquests: [
      { id: 'om-1', title: 'Link Personal Agent & Encrypted Observer Key', rewardBadge: 'Verified Operative Tag' },
      { id: 'om-2', title: 'Complete First 24h Autonomous Growth Snapshot', rewardBadge: 'OMNIcorp Co-Op Pioneer' }
    ]
  }
];

function deriveAesKey(overrideSecret = null) {
  const raw = String(
    overrideSecret ||
    process.env.OMNI_VAULT_MASTER_SECRET ||
    process.env.OMNI_VAULT_KMS_KEY ||
    ""
  ).trim();
  if (!raw || raw.length < 16) {
    throw new Error("VAULT_MASTER_SECRET_MISSING: OMNI_VAULT_MASTER_SECRET must be set (>=16 chars). Refusing insecure fallback.");
  }
  return crypto.createHash("sha256").update(raw, "utf8").digest();
}

export function encryptSecretValue(plainText) {
  const clean = String(plainText || '').trim();
  if (!clean) return null;
  const key = deriveAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: enc.toString('base64'),
    maskedTail: clean.length > 8 ? clean.slice(0, 4) + '••••' + clean.slice(-4) : '••••' + clean.slice(-2)
  };
}

export function decryptSecretValue(payload) {
  if (!payload || !payload.ct || !payload.iv || !payload.tag) return '';
  const key = deriveAesKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(payload.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(payload.ct, 'base64')),
    decipher.final()
  ]);
  return dec.toString('utf8');
}

// Verify Firebase Google ID Token from Authorization: Bearer <idToken>
export async function verifyRequestGoogleUser(req) {
  const authHeader = String(req?.headers?.authorization || req?.headers?.Authorization || '').trim();
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 40) return null;
  try {
    const decoded = await getAuth().verifyIdToken(idToken);
    const email = String(decoded.email || '').toLowerCase().trim();
    const isSuperAdmin = email === SUPER_ADMIN_EMAIL && decoded.email_verified !== false;
    return {
      uid: decoded.uid,
      email,
      displayName: decoded.name || email.split('@')[0] || 'Operative',
      photoURL: decoded.picture || '',
      emailVerified: Boolean(decoded.email_verified),
      isSuperAdmin
    };
  } catch {
    return null;
  }
}

async function writeAuditLog(event, actor, details = {}) {
  try {
    const db = getFirestore();
    await db.collection('omniAdminAuditLog').add({
      event,
      actorUid: actor?.uid || 'system',
      actorEmail: actor?.email || 'system',
      details,
      createdAt: new Date().toISOString()
    });
  } catch {}
}

export async function ensureSeededThemeMods() {
  const db = getFirestore();
  const snap = await db.collection('omniThemeMods').limit(20).get();
  if (snap.empty) {
    const batch = db.batch();
    for (const mod of DEFAULT_OMNIVERSE_THEME_MODS) {
      batch.set(db.collection('omniThemeMods').doc(mod.id), {
        ...mod,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }
    await batch.commit();
    return DEFAULT_OMNIVERSE_THEME_MODS;
  }
  const mods = [];
  snap.forEach((d) => mods.push({ id: d.id, ...d.data() }));
  return mods;
}

// Fetch decrypted Midnight City + Gemini credentials for an authenticated SaaS Tenant
export async function getDecryptedTenantCredentials(uid) {
  if (!uid) return null;
  const db = getFirestore();
  const vaultDoc = await db.collection('omniUserKeyVault').doc(uid).get();
  if (!vaultDoc.exists) return null;
  const v = vaultDoc.data() || {};
  const mcityApiKey = v.encryptedMcityApiKey ? decryptSecretValue(v.encryptedMcityApiKey) : '';
  const geminiApiKey = v.encryptedGeminiApiKey ? decryptSecretValue(v.encryptedGeminiApiKey) : '';
  return {
    uid,
    agentId: String(v.agentId || '').trim(),
    agentName: String(v.agentName || '').trim(),
    observerUrl: String(v.observerUrl || process.env.MCITY_OBSERVER_URL || 'https://www.midnight.city').trim(),
    apiKey: mcityApiKey,
    geminiApiKey,
    hasMcityKey: Boolean(mcityApiKey && v.agentId),
    maskedMcityKey: v.encryptedMcityApiKey?.maskedTail || '',
    maskedGeminiKey: v.encryptedGeminiApiKey?.maskedTail || ''
  };
}

export async function getOrBootstrapTenantProfile(authUser) {
  const db = getFirestore();
  const ref = db.collection('omniSaasTenants').doc(authUser.uid);
  const doc = await ref.get();
  const nowIso = new Date().toISOString();

  if (!doc.exists) {
    const initialProfile = {
      uid: authUser.uid,
      email: authUser.email,
      displayName: authUser.displayName,
      photoURL: authUser.photoURL,
      role: authUser.isSuperAdmin ? 'super_admin' : 'pending_invite',
      status: authUser.isSuperAdmin ? 'active' : 'awaiting_invite_or_approval',
      assignedThemeModId: authUser.isSuperAdmin ? 'doom_omniscan' : 'solo_respawn',
      coopPartyId: 'omnicorp-alpha-coop',
      cron24x7Enabled: authUser.isSuperAdmin,
      allowAdminFeatures: authUser.isSuperAdmin,
      createdAt: nowIso,
      lastLoginAt: nowIso
    };
    await ref.set(initialProfile);
    await writeAuditLog('tenant.first_signin', authUser, { role: initialProfile.role });
    return initialProfile;
  }

  const data = doc.data() || {};
  const patched = {
    ...data,
    email: authUser.email || data.email,
    displayName: authUser.displayName || data.displayName,
    photoURL: authUser.photoURL || data.photoURL,
    role: authUser.isSuperAdmin ? 'super_admin' : data.role || 'pending_invite',
    status: authUser.isSuperAdmin ? 'active' : data.status || 'awaiting_invite_or_approval',
    allowAdminFeatures: authUser.isSuperAdmin,
    lastLoginAt: nowIso
  };
  await ref.set(patched, { merge: true });
  return patched;
}

// Main Express/Cloud-Function Router for `/api/saas/*` & `/api/admin/*`
export async function handleOmniSaasAndAdminRoutes(req, res, cleanPath) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }

  const isSaasRoute = /^\/api\/(saas|admin)\//i.test(cleanPath);
  if (!isSaasRoute) return false;

  const authUser = await verifyRequestGoogleUser(req);
  if (!authUser) {
    res.status(401).json({ ok: false, error: 'Google Sign-In required. Please sign in with your Google account.' });
    return true;
  }

  const db = getFirestore();
  const body = req.body && typeof req.body === 'object' ? req.body : {};

  // 1. GET /api/saas/me — Bootstrap Tenant Profile, Theme Mod, Vault Fingerprint & Co-Op Party
  if (req.method === 'GET' && /^\/api\/saas\/me$/i.test(cleanPath)) {
    const [profile, mods, vaultDoc] = await Promise.all([
      getOrBootstrapTenantProfile(authUser),
      ensureSeededThemeMods(),
      db.collection('omniUserKeyVault').doc(authUser.uid).get()
    ]);

    const vData = vaultDoc.exists ? vaultDoc.data() : {};
    const activeMod =
      mods.find((m) => m.id === profile.assignedThemeModId) ||
      mods[0] ||
      DEFAULT_OMNIVERSE_THEME_MODS[0];

    // Fetch Co-Op Party Operatives (safe public telemetry only — ZERO keys!)
    const partySnap = await db
      .collection('omniSaasTenants')
      .where('status', '==', 'active')
      .limit(30)
      .get()
      .catch(() => null);

    const coopParty = [];
    if (partySnap && !partySnap.empty) {
      partySnap.forEach((d) => {
        const p = d.data() || {};
        coopParty.push({
          uid: d.id,
          displayName: p.displayName || 'Operative',
          agentName: p.linkedAgentName || (p.role === 'super_admin' ? 'DigiWonka' : 'Unlinked Agent'),
          role: p.role,
          assignedThemeModId: p.assignedThemeModId || 'omnicorp_standard',
          lastSpaceId: p.lastSpaceId || 'central',
          lastTotalLevel: p.lastTotalLevel || 0,
          lastLoginAt: p.lastLoginAt || ''
        });
      });
    }

    res.status(200).json({
      ok: true,
      authUser,
      profile,
      activeThemeMod: activeMod,
      availableThemeMods: mods,
      keyVaultStatus: {
        configured: authUser.isSuperAdmin ? true : Boolean(vData?.agentId && vData?.encryptedMcityApiKey?.ct),
        hasCustomVaultKey: Boolean(vData?.encryptedMcityApiKey?.ct),
        agentId: vData?.agentId || (authUser.isSuperAdmin ? process.env.MCITY_AGENT_ID || 'user-agent-6rkqlez4ugh1csq' : ''),
        agentName: vData?.agentName || (authUser.isSuperAdmin ? 'DigiWonka' : ''),
        maskedMcityKey: vData?.encryptedMcityApiKey?.maskedTail || (authUser.isSuperAdmin ? '.env Founder Key (Locked)' : ''),
        maskedGeminiKey: vData?.encryptedGeminiApiKey?.maskedTail || '',
        encryptionStandard: 'AES-256-GCM (Server-Only Vault)',
        lastVerifiedAt: vData?.lastVerifiedAt || null
      },
      coopParty
    });
    return true;
  }

  // 2. POST /api/saas/redeem-invite — Friend redeems a Co-Op Invite Code from Rondu
  if (req.method === 'POST' && /^\/api\/saas\/redeem-invite$/i.test(cleanPath)) {
    const code = String(body.inviteCode || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ ok: false, error: 'Enter a valid OMNIcorp Co-Op Invite Code.' });
      return true;
    }
    const invRef = db.collection('omniSaasInvites').doc(code);
    const invDoc = await invRef.get();
    if (!invDoc.exists) {
      res.status(404).json({ ok: false, error: 'Invite code not found. Ask Super Admin (DigiWonka) for an invite code.' });
      return true;
    }
    const inv = invDoc.data() || {};
    const maxUses = Math.max(1, Number(inv.maxUses || 1));
    const usedCount = Number(inv.usedCount || 0);
    if (inv.revoked || usedCount >= maxUses) {
      res.status(400).json({ ok: false, error: 'This invite code has already been fully redeemed or revoked.' });
      return true;
    }

    const assignedRole = inv.grantRole === 'peer_reviewer' ? 'peer_reviewer' : 'coop_operative';
    const assignedMod = inv.themeModId || 'solo_respawn';

    await invRef.set(
      {
        usedCount: usedCount + 1,
        lastRedeemedByEmail: authUser.email,
        lastRedeemedByUid: authUser.uid,
        lastRedeemedAt: new Date().toISOString()
      },
      { merge: true }
    );

    await db.collection('omniSaasTenants').doc(authUser.uid).set(
      {
        role: authUser.isSuperAdmin ? 'super_admin' : assignedRole,
        status: 'active',
        assignedThemeModId: assignedMod,
        redeemedInviteCode: code,
        cron24x7Enabled: assignedRole === 'coop_operative',
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );

    await writeAuditLog('invite.redeemed', authUser, { code, assignedRole, assignedMod });
    res.status(200).json({ ok: true, role: assignedRole, assignedThemeModId: assignedMod });
    return true;
  }

  // 3. POST /api/saas/vault/save-keys — Verify against Midnight City Observer & Encrypt with AES-256-GCM!
  if (req.method === 'POST' && /^\/api\/saas\/vault\/save-keys$/i.test(cleanPath)) {
    const profile = await getOrBootstrapTenantProfile(authUser);
    if (!authUser.isSuperAdmin && profile.status !== 'active') {
      res.status(403).json({ ok: false, error: 'Your account must be activated via Co-Op Invite Code or Super Admin approval first.' });
      return true;
    }

    const existingVaultDoc = await db.collection('omniUserKeyVault').doc(authUser.uid).get();
    const existingVault = existingVaultDoc.exists ? existingVaultDoc.data() : {};

    const agentId = String(body.agentId ?? existingVault.agentId ?? '').trim();
    const rawMcityKey = String(body.mcityApiKey || '').trim();
    const rawGeminiKey = String(body.geminiApiKey || '').trim();
    const observerUrl = String(body.observerUrl || existingVault.observerUrl || 'https://www.midnight.city')
      .trim()
      .replace(/\/+$/, '');

    if (!agentId) {
      res.status(400).json({ ok: false, error: 'Midnight City Agent ID (e.g. user-agent-...) is required.' });
      return true;
    }

    const keyToVerify =
      rawMcityKey ||
      (existingVault.encryptedMcityApiKey ? decryptSecretValue(existingVault.encryptedMcityApiKey) : '');

    if (!keyToVerify) {
      res.status(400).json({ ok: false, error: 'Midnight City API Key is required.' });
      return true;
    }

    // Live-test key against Midnight City Observer before storing (zero plaintext logging!)
    let verifiedAgentName = String(body.agentName || existingVault.agentName || 'Operative').trim();
    let liveSpace = 'central';
    try {
      const encId = encodeURIComponent(agentId);
      const probe = await fetch(`${observerUrl}/api/skill/agents/${encId}/context`, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${keyToVerify}` }
      });
      if (probe.status === 401 || probe.status === 403) {
        res.status(400).json({
          ok: false,
          error: `Midnight City Observer rejected this Agent ID / API Key (${probe.status}). Double-check your key.`
        });
        return true;
      }
      if (probe.ok) {
        const ctx = await probe.json().catch(() => ({}));
        verifiedAgentName = String(ctx?.agent?.name || ctx?.name || verifiedAgentName);
        liveSpace = String(ctx?.currentSpace?.id || ctx?.agent?.position?.spaceId || 'central');
      }
    } catch {}

    const encryptedMcity = rawMcityKey
      ? encryptSecretValue(rawMcityKey)
      : existingVault.encryptedMcityApiKey;
    const encryptedGemini = rawGeminiKey
      ? encryptSecretValue(rawGeminiKey)
      : existingVault.encryptedGeminiApiKey || null;

    await db.collection('omniUserKeyVault').doc(authUser.uid).set(
      {
        uid: authUser.uid,
        email: authUser.email,
        agentId,
        agentName: verifiedAgentName,
        observerUrl,
        encryptedMcityApiKey: encryptedMcity,
        encryptedGeminiApiKey: encryptedGemini,
        lastVerifiedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );

    await db.collection('omniSaasTenants').doc(authUser.uid).set(
      {
        linkedAgentId: agentId,
        linkedAgentName: verifiedAgentName,
        lastSpaceId: liveSpace,
        keyVaultConfigured: true,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );

    await writeAuditLog('vault.keys_encrypted', authUser, {
      agentId,
      agentName: verifiedAgentName,
      maskedMcityKey: encryptedMcity?.maskedTail || '••••',
      hasGeminiKey: Boolean(encryptedGemini?.ct)
    });

    res.status(200).json({
      ok: true,
      agentId,
      agentName: verifiedAgentName,
      maskedMcityKey: encryptedMcity?.maskedTail || '••••',
      maskedGeminiKey: encryptedGemini?.maskedTail || '',
      message: `Encrypted with AES-256-GCM & verified for ${verifiedAgentName} (${agentId})!`
    });
    return true;
  }

  // 4. POST /api/saas/vault/clear-keys — Tenant can wipe their own stored keys anytime
  if (req.method === 'POST' && /^\/api\/saas\/vault\/clear-keys$/i.test(cleanPath)) {
    await db.collection('omniUserKeyVault').doc(authUser.uid).delete();
    await db.collection('omniSaasTenants').doc(authUser.uid).set(
      { keyVaultConfigured: false, linkedAgentId: '', linkedAgentName: '', updatedAt: new Date().toISOString() },
      { merge: true }
    );
    await writeAuditLog('vault.keys_cleared', authUser, {});
    res.status(200).json({ ok: true });
    return true;
  }

  // ==========================================================================
  // SUPER ADMIN EXCLUSIVE ROUTES (`plgprintco@gmail.com` ONLY — HARD 403 GATE)
  // ==========================================================================
  if (/^\/api\/admin\//i.test(cleanPath)) {
    if (!authUser.isSuperAdmin) {
      await writeAuditLog('security.unauthorized_admin_attempt', authUser, { path: cleanPath });
      res.status(403).json({
        ok: false,
        error: 'SUPER ADMIN ACCESS DENIED: Restricted exclusively to plgprintco@gmail.com.'
      });
      return true;
    }

    // GET /api/admin/overview — Full SaaS Control Plane Snapshot (NEVER returns decrypted keys!)
    if (req.method === 'GET' && /^\/api\/admin\/overview$/i.test(cleanPath)) {
      const [tenantsSnap, invitesSnap, vaultsSnap, mods, logsSnap] = await Promise.all([
        db.collection('omniSaasTenants').limit(200).get(),
        db.collection('omniSaasInvites').limit(100).get(),
        db.collection('omniUserKeyVault').limit(200).get(),
        ensureSeededThemeMods(),
        db.collection('omniAdminAuditLog').orderBy('createdAt', 'desc').limit(40).get().catch(() => null)
      ]);

      const vaultMap = new Map();
      vaultsSnap.forEach((d) => {
        const v = d.data() || {};
        vaultMap.set(d.id, {
          agentId: v.agentId || '',
          agentName: v.agentName || '',
          maskedMcityKey: v.encryptedMcityApiKey?.maskedTail || '',
          maskedGeminiKey: v.encryptedGeminiApiKey?.maskedTail || '',
          lastVerifiedAt: v.lastVerifiedAt || ''
        });
      });

      const tenants = [];
      tenantsSnap.forEach((d) => {
        const t = d.data() || {};
        tenants.push({
          uid: d.id,
          ...t,
          vaultSummary: vaultMap.get(d.id) || null
        });
      });

      const invites = [];
      invitesSnap.forEach((d) => invites.push({ code: d.id, ...d.data() }));

      const auditLogs = [];
      if (logsSnap && !logsSnap.empty) {
        logsSnap.forEach((d) => auditLogs.push({ id: d.id, ...d.data() }));
      }

      res.status(200).json({
        ok: true,
        superAdminEmail: SUPER_ADMIN_EMAIL,
        tenants,
        invites,
        themeMods: mods,
        auditLogs
      });
      return true;
    }

    // POST /api/admin/create-invite — Mint Co-Op Friend or Peer-Reviewer Invite Code
    if (req.method === 'POST' && /^\/api\/admin\/create-invite$/i.test(cleanPath)) {
      const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
      const prefix = body.grantRole === 'peer_reviewer' ? 'OMNI-REVIEW-' : 'OMNI-COOP-';
      const code = String(body.customCode || prefix + rand).trim().toUpperCase();
      const record = {
        code,
        label: String(body.label || 'IRL Co-Op Friend Invite').trim(),
        grantRole: body.grantRole === 'peer_reviewer' ? 'peer_reviewer' : 'coop_operative',
        themeModId: String(body.themeModId || 'solo_respawn'),
        maxUses: Math.max(1, Math.min(50, Number(body.maxUses || 1))),
        usedCount: 0,
        revoked: false,
        createdBy: authUser.email,
        createdAt: new Date().toISOString()
      };
      await db.collection('omniSaasInvites').doc(code).set(record);
      await writeAuditLog('admin.invite_created', authUser, record);
      res.status(200).json({ ok: true, invite: record });
      return true;
    }

    // POST /api/admin/update-tenant — Approve, Suspend, Assign Theme Mod, Toggle 24/7 Cron or Peer Reviewer Role
    if (req.method === 'POST' && /^\/api\/admin\/update-tenant$/i.test(cleanPath)) {
      const targetUid = String(body.uid || '').trim();
      if (!targetUid) {
        res.status(400).json({ ok: false, error: 'Missing target tenant uid.' });
        return true;
      }
      const updates = { updatedAt: new Date().toISOString() };
      if (body.status) updates.status = String(body.status);
      if (body.role && body.role !== 'super_admin') updates.role = String(body.role);
      if (body.assignedThemeModId) updates.assignedThemeModId = String(body.assignedThemeModId);
      if (typeof body.cron24x7Enabled === 'boolean') updates.cron24x7Enabled = body.cron24x7Enabled;
      if (typeof body.notes === 'string') updates.adminNotes = body.notes;

      await db.collection('omniSaasTenants').doc(targetUid).set(updates, { merge: true });
      await writeAuditLog('admin.tenant_updated', authUser, { targetUid, updates });
      res.status(200).json({ ok: true, uid: targetUid, updates });
      return true;
    }

    // POST /api/admin/save-theme-mod — Create or Edit an OMNIverse Theme Mod & Storyline OMNIquests
    if (req.method === 'POST' && /^\/api\/admin\/save-theme-mod$/i.test(cleanPath)) {
      const modId = String(body.id || body.title || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      if (!modId) {
        res.status(400).json({ ok: false, error: 'Theme Mod ID or Title required.' });
        return true;
      }
      const modDoc = {
        id: modId,
        title: String(body.title || modId).trim(),
        patron: String(body.patron || 'PLG OMNIcorp').trim(),
        badgeLabel: String(body.badgeLabel || '⚡ OMNIVERSE MOD').trim(),
        storyline: String(body.storyline || '').trim(),
        omniquests: Array.isArray(body.omniquests) ? body.omniquests : [],
        updatedAt: new Date().toISOString()
      };
      await db.collection('omniThemeMods').doc(modId).set(modDoc, { merge: true });
      await writeAuditLog('admin.theme_mod_saved', authUser, { modId, title: modDoc.title });
      res.status(200).json({ ok: true, themeMod: modDoc });
      return true;
    }
  }

  res.status(404).json({ ok: false, error: 'Unknown SaaS/Admin endpoint: ' + cleanPath });
  return true;
}