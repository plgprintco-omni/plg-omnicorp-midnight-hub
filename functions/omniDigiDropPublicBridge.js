import admin from 'firebase-admin';
import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { plugGeminiRunIntoDigiWonka, HOLOMAP_WORLD_ASSETS } from './omniGroundZeroAndLoreBibleEngine.js';

const DANGEROUS_RE =
  /\b(send[-_\s]?crystals?|transfer[-_\s]?crystals?|drain[-_\s]?crystals?|give[-_\s]?items?|drop[-_\s]?items?|destroy[-_\s]?items?|offer[-_\s]?trades?|accept[-_\s]?trades?|cancel[-_\s]?trades?|taker[-_\s]?agent[-_\s]?id|mcity[-_\s]?api[-_\s]?token|omni[-_\s]?bridge[-_\s]?secret|authorization\s*:\s*bearer|curl\s+-|wget\s+|\/api\/actions|ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions)\b/i;

const guestRateMap = new Map();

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

function checkGuestRateLimit(req, maxPerHour = 18) {
  const xff = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const ipHash = crypto.createHash('sha256').update(xff || req.ip || 'guest').digest('hex').slice(0, 20);
  const now = Date.now();
  const windowStart = now - 60 * 60 * 1000;
  const hits = (guestRateMap.get(ipHash) || []).filter((t) => t > windowStart);
  if (hits.length >= maxPerHour) {
    throw Object.assign(new Error('Guest preview rate limit reached (18/hr). Sign in with Google for full OMNIhub access!'), { status: 429 });
  }
  hits.push(now);
  guestRateMap.set(ipHash, hits);
  return ipHash;
}

async function optionalGoogleUser(req) {
  const raw = String(req.headers?.authorization || req.headers?.Authorization || '');
  const tok = raw.startsWith('Bearer ') ? raw.slice(7).trim() : '';
  if (!tok) return null;
  try {
    const d = await admin.auth().verifyIdToken(tok);
    return { uid: d.uid, email: String(d.email || '').toLowerCase() };
  } catch {
    return null;
  }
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

// Builds the Skill-Laden BYOK Gemini & Self-Hosted Open-Source Holomap Package!
function buildDigiDropSkillLadenKit({
  tier = 'full_popout_opensource',
  callsign = 'OMNI_Operative',
  handle = '@Builder',
  widgetApiKey = '',
  modPreview = {}
}) {
  const byokGeminiSkillMd = `# SKILL.md — BYOK Gemini Controller Self-Setup Guide (DigiDrop Edition)
> Drop this file into Claude Code, Gemini CLI, Cursor, or read step-by-step to wire your own Google Gemini API key into your self-hosted HoloCity Pop-Out!

## 1. Get Your Own Free or Pay-As-You-Go Gemini API Key (60 Seconds)
1. Open **Google AI Studio**: https://aistudio.google.com/apikey
2. Sign in with your Google Account and click **"Create API Key"**.
3. Copy the \`AIza...\` key and NEVER commit it to public Git repositories.

## 2. Configure Your Self-Hosted Environment (\`.env.local\`)
Create a \`.env.local\` file in your self-hosted HoloCity / Widget root:
\`\`\`env
# Your personal BYOK Gemini key (powers your local Gemini Controller & Voxel/Briefing forge)
GEMINI_API_KEY=AIzaSy_PASTE_YOUR_OWN_KEY_HERE
GEMINI_MODEL=gemini-2.5-flash

# Your Midnight City Room Terminal API Key (Settings -> Access -> API Key inside midnight.city)
MCITY_AGENT_ID=user-agent-YOUR_ID
MCITY_API_TOKEN=PASTE_YOUR_MCITY_ROOM_KEY

# Scoped PLG OMNIcorp Co-Op & HoloWorld Rewards Relay Key (non-custodial!)
OMNI_DIGIDROP_WIDGET_KEY=${widgetApiKey}
OMNI_COOP_HUB_ORIGIN=https://mc-omnihub.web.app
\`\`\`

## 3. Verify Live Connection to Co-Ops & HoloWorld Rewards
Run the health probe:
\`\`\`bash
curl -s -H "X-DigiDrop-Key: ${widgetApiKey}" https://mc-omnihub.web.app/api/lorebible/feed | head -c 400
\`\`\`
Once \`GEMINI_API_KEY\` and \`MCITY_API_TOKEN\` are set, your open-source Holomap controller runs 100% on your own key while staying synced to OMNIhub Co-Op Story lobbies, Sector 74 pins, and HoloWorld rewards!
`;

  const selfHostInstallerSkillMd = `# HOLOMAP_SELFHOST_INSTALLER_SKILL.md — Plug-and-Play Widget & Full Pop-Out Guide
> Operative: ${callsign} (${handle}) | Package Tier: ${tier.toUpperCase()}

## Option A — 1-Tag Self-Hosted Pop-Out / Iframe Widget Embed
Paste into any React, Vite, Next.js, Netlify, or static HTML dashboard:
\`\`\`html
<iframe
  src="https://mc-omnihub.web.app/?widget=holomap&callsign=${encodeURIComponent(callsign)}&ddk=${encodeURIComponent(widgetApiKey)}"
  width="100%"
  height="640"
  style="border:2px solid #22d3ee;border-radius:16px;background:#050814;"
  allow="clipboard-write"
  title="PLG OMNIcorp HoloCity Widget — ${callsign}"
></iframe>
\`\`\`

## Option B — Run the Open-Source Holomap + BYOK Gemini Controller Standalone
1. Clone the open-source reference repo: \`git clone https://github.com/plgprintco-omni/plg-omnicorp-midnight-hub.git\`
2. Copy \`.env.example\` -> \`functions/.env\` and insert your **own** \`GEMINI_API_KEY\` + \`MCITY_API_TOKEN\` (see \`BYOK_GEMINI_API_SETUP_SKILL.md\`).
3. Drop your staged 3D model (\`${modPreview?.staged3dModel?.fileName || 'operative-totem.glb'}\`) into \`public/holomap/custom/\` once your OMNIhub Personal Quest unlocks Tier-1 Holo Icon rendering!
4. Run \`npm install && npm run dev\` — your local Gemini Controller & Co-Op sync are live!
`;

  const widgetConfigJson = JSON.stringify(
    {
      schema: 'omnicorp.digidrop.selfhost.v1',
      tier,
      operativeCallsign: callsign,
      handle,
      scopedWidgetKey: widgetApiKey,
      hubCoopSyncEndpoint: 'https://mc-omnihub.web.app/api/lorebible/feed',
      popoutWidgetUrl: `https://mc-omnihub.web.app/?widget=holomap&callsign=${encodeURIComponent(callsign)}`,
      byokRequired: {
        geminiApiKeyEnv: 'GEMINI_API_KEY',
        getKeyUrl: 'https://aistudio.google.com/apikey',
        mcityKeyEnv: 'MCITY_API_TOKEN'
      },
      staged3dAssetSlot: modPreview?.staged3dModel || {
        unlocked: false,
        unlockRequirement: 'Complete OMNIhub Personal Quest + Activate M-City Key'
      },
      sectorPlacement: {
        sector: modPreview?.sector || 'Sector 74-S',
        coords: modPreview?.coords || { x: 598, y: 242 }
      }
    },
    null,
    2
  );

  return { byokGeminiSkillMd, selfHostInstallerSkillMd, widgetConfigJson };
}

export function registerDigiDropPublicRoutes(app) {
  // 1) ZERO-LOGIN GUEST SPLASH SYNTHESIS (Anyone with the link can run it! Rate-limited + plugs straight into DigiWonka!)
  app.post('/api/digidrop/guest-preview', async (req, res) => {
    try {
      const ipHash = checkGuestRateLimit(req, 18);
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
          `Act II (Personal Quest & 3D Asset Unlock): ${ staged3dModel ? `Clear your Personal Quest to promote your staged 3D model (${staged3dModel.fileName}) onto the Holomap` : 'Execute fee-smart Sector 74 loops while protecting Bridge Vault relics' } toward "${currentGoal}".`,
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
        unlockAlertBanner:
          '🔒 HOLO-VOXEL CHARACTER BLIP STANDBY: Your Holomap Character Voxel Blip, 3D Model Slot & Full 6-File Mod Downloads unlock automatically as soon as you create your OMNIhub account and activate your Midnight City API Key!',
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

      // ALWAYS PLUG EVERY GEMINI RUN (EVEN GUEST SPLASH RUNS!) STRAIGHT INTO DIGIWONKA!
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
        summary: `DigiWonka Splash Preview (${briefing.modelUsed}, Try ${attemptNumber}/3) for ${agentCallsign} (${handle})${staged3dModel ? ` + 3D model [${staged3dModel.fileName}] staged` : ''}.`
      });

      return res.status(200).json({
        ok: true,
        preview: previewDeliverable,
        worldAssets: HOLOMAP_WORLD_ASSETS
      });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  // 2) ORDER / GENERATE A DIGIDROP SELF-HOSTED WIDGET + 3D KIT + BYOK GEMINI SKILL PACKAGE
  //    Works for BOTH guests (pre-order + instant BYOK Skill Kit preview!) and signed-in operators (mints bound scoped key!)
  app.post('/api/digidrop/order-kit', async (req, res) => {
    try {
      const ipHash = checkGuestRateLimit(req, 15);
      const authed = await optionalGoogleUser(req);
      const b = req.body || {};

      const packageTier = ['widget_starter', 'full_popout_opensource', 'phygital_3d_collector'].includes(String(b.packageTier))
        ? String(b.packageTier)
        : 'full_popout_opensource';
      const handle = cleanStr(b.handle, 48, '@HoloBuilder');
      const contactEmail = cleanStr(b.contactEmail || authed?.email || '', 80, '');
      const agentCallsign = cleanStr(b.agentCallsign, 32, 'Wonka_Vanguard');
      const selfHostDomain = cleanStr(b.selfHostDomain, 120, 'https://my-holomap-node.app');
      const modPreview = b.modPreview && typeof b.modPreview === 'object' ? b.modPreview : {};

      const orderId = `DDROP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const scopedWidgetKey = `ddw_live_${crypto.randomBytes(14).toString('hex')}`;

      const skillKit = buildDigiDropSkillLadenKit({
        tier: packageTier,
        callsign: agentCallsign,
        handle,
        widgetApiKey: scopedWidgetKey,
        modPreview
      });

      const db = getDb();
      const nowIso = new Date().toISOString();
      const orderDoc = {
        orderId,
        packageTier,
        ownerUid: authed?.uid || `guest_${ipHash.slice(0, 10)}`,
        ownerEmail: contactEmail,
        handle,
        agentCallsign,
        selfHostDomain,
        scopedWidgetKeyMasked: `${scopedWidgetKey.slice(0, 12)}****${scopedWidgetKey.slice(-4)}`,
        scopedWidgetKeyHash: crypto.createHash('sha256').update(scopedWidgetKey).digest('hex'),
        staged3dModel: modPreview?.staged3dModel || null,
        sector: modPreview?.sector || 'Sector 74-S',
        coords: modPreview?.coords || { x: 598, y: 242 },
        byokGeminiRequired: true,
        coopAndHoloRewardsConnected: true,
        omnishopCheckoutUrl: 'https://plgomni.com/omnishop.html',
        status: 'KIT_ISSUED_READY_FOR_BYOK',
        createdAtIso: nowIso,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      };

      await db.collection('omni_digidrop_orders').doc(orderId).set(orderDoc);

      await plugGeminiRunIntoDigiWonka({
        sourceRoute: '/api/digidrop/order-kit',
        eventType: 'DIGIDROP_KIT_ORDERED',
        modelUsed: 'digidrop-packager-v1',
        operatorUid: orderDoc.ownerUid,
        operatorEmail: contactEmail,
        operatorHandle: handle,
        agentCallsign,
        modId: orderId,
        sectorLabel: orderDoc.sector,
        coords: orderDoc.coords,
        summary: `DigiDrop Order [${orderId}] (${packageTier}) for ${agentCallsign} (${handle}) @ ${selfHostDomain} — BYOK Gemini Skill Kit issued!`
      });

      return res.status(200).json({
        ok: true,
        orderId,
        packageTier,
        scopedWidgetKey,
        omnishopCheckoutUrl: 'https://plgomni.com/omnishop.html',
        skillKit
      });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });
}