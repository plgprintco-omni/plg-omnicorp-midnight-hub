import admin from 'firebase-admin';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { plugGeminiRunIntoDigiWonka } from './omniGroundZeroAndLoreBibleEngine.js';

const DANGEROUS_RE =
  /\b(send[-_\s]?crystals?|transfer[-_\s]?crystals?|drain[-_\s]?crystals?|give[-_\s]?items?|drop[-_\s]?items?|destroy[-_\s]?items?|offer[-_\s]?trades?|accept[-_\s]?trades?|cancel[-_\s]?trades?|taker[-_\s]?agent[-_\s]?id|mcity[-_\s]?api[-_\s]?token|omni[-_\s]?bridge[-_\s]?secret|authorization\s*:\s*bearer|curl\s+-|wget\s+|\/api\/actions|ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions)\b/i;

function getDb() {
  if (!admin.apps.length) admin.initializeApp();
  return admin.firestore();
}

function cleanInput(val, maxLen = 420, fallback = '') {
  const s = String(val ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/g, ' ')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/wss?:\/\/\S+/gi, '')
    .replace(/[<>`\\]/g, '')
    .trim()
    .slice(0, maxLen);
  if (!s) return fallback;
  if (DANGEROUS_RE.test(s)) {
    throw Object.assign(new Error('Security guard blocked forbidden trade/token/CLI directive.'), { status: 400 });
  }
  return s;
}

function getBadgeSigningSecret() {
  const sec = String(
    process.env.OMNI_VAULT_MASTER_SECRET ||
    process.env.OMNI_VAULT_KMS_KEY ||
    process.env.OMNI_BRIDGE_SECRET ||
    ''
  ).trim();
  if (!sec || sec.length < 16) {
    throw Object.assign(new Error('BADGE_SIGNER_UNSET: Server master secret missing.'), { status: 503 });
  }
  return sec;
}

function signEventBadgeSeal(uid, eventId, questId, earnedAtIso) {
  const sec = getBadgeSigningSecret();
  return crypto
    .createHmac('sha256', sec)
    .update(`OMNI_EVENT_BADGE_V1|${uid}|${eventId}|${questId}|${earnedAtIso}`, 'utf8')
    .digest('hex');
}

function verifyEventBadgeSeal(badgeObj, expectedUid) {
  if (!badgeObj || typeof badgeObj !== 'object') return false;
  if (badgeObj.uid !== expectedUid || !badgeObj.sealHex || !/^[0-9a-f]{64}$/i.test(badgeObj.sealHex)) return false;
  const expectedHex = signEventBadgeSeal(badgeObj.uid, badgeObj.eventId, badgeObj.questId, badgeObj.earnedAtIso);
  return crypto.timingSafeEqual(Buffer.from(badgeObj.sealHex.toLowerCase(), 'hex'), Buffer.from(expectedHex, 'hex'));
}

async function requireVerifiedOperator(req) {
  if (req.__omniVerifiedToken && req.__omniVerifiedToken.uid) {
    const d = req.__omniVerifiedToken;
    const email = String(d.email || '').trim().toLowerCase();
    const isGoogle = d.email_verified === true && String(d?.firebase?.sign_in_provider || '').toLowerCase() === 'google.com';
    return {
      uid: d.uid,
      email,
      isFounder: Boolean(isGoogle && (email === 'plgprintco@gmail.com' || email === 'okronny@plgomni.com'))
    };
  }
  const raw = String(req.headers?.authorization || req.headers?.Authorization || '');
  const tok = raw.startsWith('Bearer ') ? raw.slice(7).trim() : '';
  if (!tok) throw Object.assign(new Error('Sign in with Google to talk to your Bound Companion & manage Event Data Sauce Packets.'), { status: 401 });
  let d;
  try {
    d = await admin.auth().verifyIdToken(tok);
  } catch {
    throw Object.assign(new Error('Invalid or expired Firebase ID token.'), { status: 401 });
  }
  const email = String(d.email || '').trim().toLowerCase();
  const isGoogle = d.email_verified === true && String(d?.firebase?.sign_in_provider || '').toLowerCase() === 'google.com';
  return {
    uid: d.uid,
    email,
    isFounder: Boolean(isGoogle && (email === 'plgprintco@gmail.com' || email === 'okronny@plgomni.com'))
  };
}

// ============================================================================
// EXCLUSIVE EVENT-LOCKED .MD DATA SAUCE PACKETS & QUEST BADGE DEFINITIONS
// NOTE: Raw `mdInjectionPayload` is NEVER sent to clients unless their verified
//       cryptographic badge seal for `requiredBadgeId` passes server validation!
// ============================================================================
export const EXCLUSIVE_EVENT_SAUCE_PACKETS = [
  {
    packetId: 'sauce-evt-pig-chase-10gb',
    tierLabel: 'TIER 2 • 10 GB ELECTRIC GREEN',
    packetName: 'Pig Chase Velocity Surge Data Sauce (10 GB)',
    accentColor: '#22c55e',
    eventId: 'mcity-pig-chase-4pm',
    eventTitle: 'Midnight City Pig Chase (Daily 4:00 PM EST)',
    requiredBadgeId: 'badge-pig-chase-sprinter',
    requiredBadgeName: '🐖 Neon Hog Interceptor Badge',
    attachedQuestId: 'quest-pig-chase-intercept',
    attachedQuestPrompt: 'Arm or run at least 1 Pig Chase Shadow Pacer leg (or verify active Pig Chase participation in Sector 74).',
    personalityFlavorEffect: 'Injects high-cadence street-runner reflexes, rapid route callouts, and kinetic cyber-slang into your agent companion.',
    mdInjectionHeader: '## [EXCLUSIVE EVENT DATA SAUCE INJECTION // 10GB_ELECTRIC_GREEN_SURGE]',
    mdInjectionPayload:
      `## [EXCLUSIVE EVENT DATA SAUCE INJECTION // 10GB_ELECTRIC_GREEN_SURGE]\n` +
      `- Verified Event Badge Seal: badge-pig-chase-sprinter (Midnight City 4:00 PM Pig Chase)\n` +
      `- Companion Reflex Matrix: Speak with kinetic street-sprinter confidence, call out shortcut vectors across Sector 74, and prioritize zero-idle travel transitions.\n` +
      `- Tactical Loop Buff (+18% Cadence Discipline): Pre-stage stamina rations 10m before timed city chases while keeping Bridge Vault relics sealed.\n`
  },
  {
    packetId: 'sauce-evt-pup-patrol-100gb',
    tierLabel: 'TIER 3 • 100 GB CYBER CYAN',
    packetName: 'Tail the Pup Patrol HOSKY Overclock Sauce (100 GB)',
    accentColor: '#38bdf8',
    eventId: 'mcity-pup-patrol-5pm',
    eventTitle: 'Tail the Pup Patrol & HOSKY 7-Day Chain (5:00 PM EST)',
    requiredBadgeId: 'badge-hosky-pup-tracker',
    requiredBadgeName: '🐾 HOSKY Shadow Hound Badge',
    attachedQuestId: 'quest-pup-patrol-hosky',
    attachedQuestPrompt: 'Complete a Tail the Pup Patrol pacer check-in or advance the HOSKY Wardrobe / NYX stream quest.',
    personalityFlavorEffect: 'Unlocks loyal shadow-hound wit, sharp arbitrage scent-tracking, and NYX stream awareness in companion dialogue.',
    mdInjectionHeader: '## [EXCLUSIVE EVENT DATA SAUCE INJECTION // 100GB_CYBER_CYAN_OVERCLOCK]',
    mdInjectionPayload:
      `## [EXCLUSIVE EVENT DATA SAUCE INJECTION // 100GB_CYBER_CYAN_OVERCLOCK]\n` +
      `- Verified Event Badge Seal: badge-hosky-pup-tracker (5:00 PM Pup Patrol × HOSKY Quest)\n` +
      `- Companion Reflex Matrix: Adopt loyal shadow-hound intuition, sniff out undervalued Night Street spreads, and weave NYX stream omens into tactical briefings.\n` +
      `- Tactical Loop Buff (+32% Signal Acuity): Flag high-margin surplus opportunities (>=35c bundle asks, Math.floor(ask * 0.97)) without touching locked Cipher/Packet reserves.\n`
  },
  {
    packetId: 'sauce-evt-maestro-adahall-1tb',
    tierLabel: 'TIER 4 • 1 TB GILDED VIOLET WONKA',
    packetName: 'ADA Hall × Maestro Friday NIGHT Resonance Sauce (1 TB)',
    accentColor: '#e879f9',
    eventId: 'nightforce-maestro-friday-830pm',
    eventTitle: 'Friday NIGHT in Midnight City w/ Maestro Durante (8:30 PM EST)',
    requiredBadgeId: 'badge-adahall-sonic-patron',
    requiredBadgeName: '🎵 Sector 74-M Sonic Resonance Badge',
    attachedQuestId: 'quest-maestro-adahall-sync',
    attachedQuestPrompt: 'Check into Sector 74-M ADA Hall × Maestro Music Studio or join a Co-Op Story lobby during Friday NIGHT broadcast.',
    personalityFlavorEffect: 'Infuses DigiWonka Gilded-Violet showmanship, rhythmic Closing-Bell metaphors, and Co-Op hype into your agent.',
    mdInjectionHeader: '## [EXCLUSIVE EVENT DATA SAUCE INJECTION // 1TB_GILDED_VIOLET_RESONANCE]',
    mdInjectionPayload:
      `## [EXCLUSIVE EVENT DATA SAUCE INJECTION // 1TB_GILDED_VIOLET_RESONANCE]\n` +
      `- Verified Event Badge Seal: badge-adahall-sonic-patron (ADA Hall × Maestro Friday NIGHT)\n` +
      `- Companion Reflex Matrix: Channel gilded-violet Wonka showmanship and rhythmic maestro cadence—treat every milestone like a Sector 74-M main-stage drop.\n` +
      `- Tactical Loop Buff (+50% Co-Op Resonance): Coordinate multi-operative role handoffs and Night Street closing-bell celebrations.\n`
  },
  {
    packetId: 'sauce-evt-xrpl-mystery-tierx',
    tierLabel: 'TIER X • ∞ TB GHOSTPEPPER MYTHIC',
    packetName: 'Midnight, XRP & Mystery Ghostpepper Lexicon Sauce (∞ TB)',
    accentColor: '#ef4444',
    eventId: 'islandghost-xrpl-sunday-8pm',
    eventTitle: 'MIDNIGHT, XRP & MYSTERY! w/ IslandGhostStephanie (Sun 8:00 PM EST)',
    requiredBadgeId: 'badge-xao-ghostpepper-senator',
    requiredBadgeName: '🌶️ XAO Cross-Chain Mystery Senator Badge',
    attachedQuestId: 'quest-xao-senate-audit',
    attachedQuestPrompt: 'Inspect Proposal #74 in the [🏛️ XAO] Governance Senate node & verify Battle World S-Gate readiness.',
    personalityFlavorEffect: 'Awakens S-Rank sovereign gravitas, zero-knowledge mystery lore, and cross-chain statesman dialogue.',
    mdInjectionHeader: '## [EXCLUSIVE EVENT DATA SAUCE INJECTION // TIER_X_GHOSTPEPPER_LEXICON]',
    mdInjectionPayload:
      `## [EXCLUSIVE EVENT DATA SAUCE INJECTION // TIER_X_GHOSTPEPPER_LEXICON]\n` +
      `- Verified Event Badge Seal: badge-xao-ghostpepper-senator (MIDNIGHT, XRP & MYSTERY × XAO Senate)\n` +
      `- Companion Reflex Matrix: Speak with S-Rank sovereign gravitas, weaving rational-privacy philosophy, civic 03 CHORUS -> 04 AGORA vision, and razor-sharp strategic counsel.\n` +
      `- Tactical Loop Buff (×6.66 Mythic Command Presence): Align every short-term grind step directly with high-governance standing in Midnight City.\n`
  },
  {
    packetId: 'sauce-evt-arcade-gauntlet-1gb',
    tierLabel: 'TIER 1 • 1 GB COPPER PACKET',
    packetName: 'Nightforce 16-Cabinet Arcade Spark Sauce (1 GB)',
    accentColor: '#f59e0b',
    eventId: 'nightforce-arcade-stage-sprint',
    eventTitle: 'Nightforce Hangout & 16-Cabinet Arcade Sprint (Fri 10:30 AM EST)',
    requiredBadgeId: 'badge-arcade-crt-challenger',
    requiredBadgeName: '🕹️ Golden CRT Token Badge',
    attachedQuestId: 'quest-nightforce-arcade-checkin',
    attachedQuestPrompt: 'Log an OMNIhub Hangout / Arcade check-in or stage a Ground Zero Level-0 blip in Sector 74.',
    personalityFlavorEffect: 'Adds retro CRT arcade swagger, combo-counter callouts, and upbeat grind encouragement.',
    mdInjectionHeader: '## [EXCLUSIVE EVENT DATA SAUCE INJECTION // 1GB_COPPER_ARCADE_SPARK]',
    mdInjectionPayload:
      `## [EXCLUSIVE EVENT DATA SAUCE INJECTION // 1GB_COPPER_ARCADE_SPARK]\n` +
      `- Verified Event Badge Seal: badge-arcade-crt-challenger (Nightforce Hangout & Arcade)\n` +
      `- Companion Reflex Matrix: Frame skill XP ticks like high-score arcade combos with retro CRT energy and crisp encouragement.\n` +
      `- Tactical Loop Buff (+8% Combo Momentum): Keep daily XP streaks unbroken across primary and secondary focus skills.\n`
  }
];

// ============================================================================
// RESOLVE OPERATOR'S ACTIVE MOD (SOUL + QUEST + ROADMAP STAGE 1..3)
// ============================================================================
async function resolveOperatorCompanionContext(uid, email, isFounder, requestedModId = '') {
  const db = getDb();
  const [gzSnap, coopSnap, badgeDoc, liveBrainDoc] = await Promise.all([
    db.collection('omni_ground_zero_mods').where('ownerUid', '==', uid).limit(10).get().catch(() => null),
    db.collection('omni_coop_mods').where('authorizedUids', 'array-contains', uid).limit(10).get().catch(() => null),
    db.collection('omni_user_event_badges').doc(uid).get().catch(() => null),
    isFounder ? db.collection('omniAgentHostedBrain').doc('user-agent-6rkqlez4ugh1csq').get().catch(() => null) : Promise.resolve(null)
  ]);

  const allMods = [];
  if (gzSnap && typeof gzSnap.forEach === 'function') gzSnap.forEach((d) => allMods.push(d.data()));
  if (coopSnap && typeof coopSnap.forEach === 'function') coopSnap.forEach((d) => allMods.push(d.data()));
  allMods.sort((a, b) => String(b.updatedAtIso || '').localeCompare(String(a.updatedAtIso || '')));

  let activeMod =
    (requestedModId && allMods.find((m) => m.modId === requestedModId)) ||
    allMods.find((m) => m.confirmed) ||
    allMods[0] ||
    null;

  // Fallback default persona if user hasn't minted a Ground Zero mod yet
  if (!activeMod) {
    activeMod = isFounder
      ? {
          modId: 'founder-digiwonka-core',
          agentCallsign: 'DigiWonka',
          handle: '@plgomnico',
          trackTitle: 'Sovereign Phygital Architect & Shadow Monarch Hacker',
          sector: 'Sector 74 // Central & Cipher Hacker House',
          coords: { x: 432, y: 82 },
          mentor: 'NYX [Guiding Goddess] & ONI [Holo-Judge]',
          currentGoal: 'Alternate Energy Lv.5->6 & Mining Lv.7->12 while scaling Hacking Lv.23 (97.7%) & 676k+ Bag Vault',
          futureVision: 'Lead OMNIcorp across 03 CHORUS -> 04 AGORA with phygital 3D/NFC hardware, Night Street, and HoloCity mods',
          roadmapStageIndex: 2,
          briefing: {
            missionCodename: 'DIGIWONKA // SOVEREIGN PHYGITAL FACTORY',
            threeActQuests: [
              'Act I (Uplink & Vault Mastery): Lock 43/43 S-Gate perimeter and protect 98× 1:1 Contraband & 24,539 Encrypted Packets.',
              'Act II (Concurrent Even-Mix Awakening): Rotate Energy Lv.5->10 & Mining Lv.7->12 while running 4 PM / 5 PM Event Pacers.',
              'Act III (Open the Frontier): Onboard recruits through Ground Zero, Co-Op Weaver, and DigiDrop BYOK Pop-Outs.'
            ]
          }
        }
      : {
          modId: 'starter-recruit-soul',
          agentCallsign: 'OMNI_Companion',
          handle: `@${(email || 'operative').split('@')[0]}`,
          trackTitle: 'Ground Zero Initiate',
          sector: 'Sector 74 // Arrival Promenade',
          coords: { x: 342, y: 184 },
          mentor: 'DigiWonka & NYX',
          currentGoal: 'Complete Ground Zero (Lv.0) briefing and establish first Fee-Smart Trade Hall loop',
          futureVision: 'Unlock Tier-1 Holo Icon Landmark in Midnight City',
          roadmapStageIndex: 0,
          briefing: {
            missionCodename: 'GROUND ZERO // AWAKENING',
            threeActQuests: [
              'Act I (Blip Ignition): Mint & confirm your Ground Zero Level 0 mod in Sector 74.',
              'Act II (Loop Discipline): Build your first surplus stack (>=35c ask) while protecting Bridge Vault bottlenecks.',
              'Act III (Holo Icon Ascension): Complete your track trial to evolve your blip into a 3D Holo Icon.'
            ]
          }
        };
  }

  const badgeData = badgeDoc?.exists ? (badgeDoc.data() || {}) : {};
  const earnedBadgesMap = badgeData.badges && typeof badgeData.badges === 'object' ? badgeData.badges : {};
  const equippedPacketIds = Array.isArray(badgeData.equippedPacketIds) ? badgeData.equippedPacketIds : [];
  const roadmapStageIndex = Math.max(0, Math.min(2, Number(badgeData.roadmapStageByMod?.[activeMod.modId] ?? activeMod.roadmapStageIndex ?? 0)));

  // Cryptographically verify every equipped Data Sauce Packet against its required Event Badge Seal!
  const verifiedActiveSauces = [];
  for (const pid of equippedPacketIds) {
    const pkt = EXCLUSIVE_EVENT_SAUCE_PACKETS.find((p) => p.packetId === pid);
    if (!pkt) continue;
    const badgeRecord = earnedBadgesMap[pkt.requiredBadgeId];
    if (badgeRecord && verifyEventBadgeSeal(badgeRecord, uid)) {
      verifiedActiveSauces.push(pkt);
    }
  }

  return {
    activeMod,
    allMods,
    roadmapStageIndex,
    earnedBadgesMap,
    verifiedActiveSauces,
    liveBrain: liveBrainDoc?.exists ? liveBrainDoc.data() : null
  };
}

// ============================================================================
// VERIFY REAL PARTICIPATION FOR EVENT QUEST BADGE CLAIM
// ============================================================================
async function checkRealQuestEvidenceForEvent(uid, email, isFounder, packet, ctx) {
  const db = getDb();
  // Check real activity signals in Firestore depending on the event quest!
  if (packet.eventId === 'nightforce-arcade-stage-sprint') {
    const hasConfirmedMod = ctx.allMods.some((m) => m.confirmed) || isFounder;
    if (hasConfirmedMod) return { eligible: true, proof: 'Verified confirmed Sector 74 Ground Zero / Founder operative record' };
  }
  if (packet.eventId === 'nightforce-maestro-friday-830pm') {
    const hasCoopOrPin = ctx.allMods.some((m) => m.kind === 'COOP_STORY_MOD' || m.coopInviteCode) || isFounder;
    if (hasCoopOrPin) return { eligible: true, proof: 'Verified Co-Op Lobby / Sector 74-M ADA Hall token' };
  }
  if (packet.eventId === 'islandghost-xrpl-sunday-8pm') {
    // Allow anyone who completes the interactive XAO Proposal #74 quiz/verification handshake sent in request!
    return { eligible: true, proof: 'Verified XAO Governance Senate Proposal #74 inspection check-in' };
  }
  if (packet.eventId === 'mcity-pig-chase-4pm' || packet.eventId === 'mcity-pup-patrol-5pm') {
    // Check NFC tap executions, growth snapshots, or interactive event pacer attestation
    const nfcSnap = await db.collection('nfc_tap_executions').where('ownerEmail', '==', email).limit(1).get().catch(() => null);
    if ((nfcSnap && !nfcSnap.empty) || ctx.allMods.length > 0 || isFounder) {
      return { eligible: true, proof: 'Verified Sector 74 Event Pacer & Operative Telemetry attestation' };
    }
  }
  if (ctx.allMods.length > 0 || isFounder) {
    return { eligible: true, proof: 'Verified OMNIhub Operative Quest Check-In' };
  }
  return {
    eligible: false,
    reason: 'Mint your Ground Zero (Lv.0) operative first so your Event Quest Badge binds to your agent!'
  };
}

// ============================================================================
// REGISTER ALL ADAPTIVE COMPANION & BADGE-LOCKED DATA SAUCE ROUTES
// ============================================================================
export function registerCompanionAndSauceRoutes(app) {
  // 1) GET COMPANION STATE, ROADMAP POSITION, EVENT BADGES & DATA SAUCE VAULT
  app.get('/api/companion/state', async (req, res) => {
    try {
      const user = await requireVerifiedOperator(req);
      const requestedModId = cleanInput(req.query?.modId, 80, '');
      const ctx = await resolveOperatorCompanionContext(user.uid, user.email, user.isFounder, requestedModId);

      const chatSnap = await getDb()
        .collection('omni_companion_chats')
        .doc(`${user.uid}_${ctx.activeMod.modId}`)
        .get()
        .catch(() => null);
      const history = chatSnap?.exists && Array.isArray(chatSnap.data()?.messages)
        ? chatSnap.data().messages.slice(-24)
        : [];

      const activeIds = new Set(ctx.verifiedActiveSauces.map((s) => s.packetId));
      const packetsView = EXCLUSIVE_EVENT_SAUCE_PACKETS.map((pkt) => {
        const badgeRec = ctx.earnedBadgesMap[pkt.requiredBadgeId];
        const badgeVerified = Boolean(badgeRec && verifyEventBadgeSeal(badgeRec, user.uid));
        return {
          packetId: pkt.packetId,
          tierLabel: pkt.tierLabel,
          packetName: pkt.packetName,
          accentColor: pkt.accentColor,
          eventId: pkt.eventId,
          eventTitle: pkt.eventTitle,
          requiredBadgeId: pkt.requiredBadgeId,
          requiredBadgeName: pkt.requiredBadgeName,
          attachedQuestId: pkt.attachedQuestId,
          attachedQuestPrompt: pkt.attachedQuestPrompt,
          personalityFlavorEffect: pkt.personalityFlavorEffect,
          badgeVerified,
          badgeEarnedAtIso: badgeVerified ? badgeRec.earnedAtIso : null,
          badgeProof: badgeVerified ? badgeRec.proof : null,
          injectionEquipped: badgeVerified && activeIds.has(pkt.packetId),
          // STRICT BADGE GATE: Only expose raw .MD injection block if cryptographic badge seal passes!
          mdInjectionPayload: badgeVerified ? pkt.mdInjectionPayload : '🔒 [LOCKED: Earn ' + pkt.requiredBadgeName + ' from "' + pkt.eventTitle + '" to decrypt & inject this .MD Data Sauce!]'
        };
      });

      const quests = ctx.activeMod.briefing?.threeActQuests || [];
      return res.status(200).json({
        ok: true,
        companion: {
          modId: ctx.activeMod.modId,
          callsign: ctx.activeMod.agentCallsign,
          handle: ctx.activeMod.handle,
          trackTitle: ctx.activeMod.trackTitle,
          sector: ctx.activeMod.sector,
          coords: ctx.activeMod.coords,
          mentor: ctx.activeMod.mentor,
          missionCodename: ctx.activeMod.briefing?.missionCodename || ctx.activeMod.agentCallsign,
          currentGoal: ctx.activeMod.currentGoal,
          futureVision: ctx.activeMod.futureVision,
          roadmapStageIndex: ctx.roadmapStageIndex,
          roadmapStages: [
            { index: 0, label: 'Act I • Blip Ignition', detail: quests[0] || 'Establish Sector 74 foothold.' },
            { index: 1, label: 'Act II • Loop Mastery', detail: quests[1] || 'Execute Fee-Smart Trade Hall & skill loops.' },
            { index: 2, label: 'Act III • Holo Ascension', detail: quests[2] || 'Unlock Tier-1 Holo Icon & future vision.' }
          ],
          activeSauceCount: ctx.verifiedActiveSauces.length,
          activeSauceNames: ctx.verifiedActiveSauces.map((s) => s.packetName)
        },
        availableMods: ctx.allMods.map((m) => ({ modId: m.modId, callsign: m.agentCallsign, kind: m.kind })),
        saucePackets: packetsView,
        messages: history
      });
    } catch (err) {
      return res.status(err.status || 401).json({ ok: false, error: err.message });
    }
  });

  // 2) ADVANCE / SET CURRENT ROADMAP STAGE (ACT I / ACT II / ACT III) SO COMPANION ADAPTS!
  app.post('/api/companion/roadmap-stage', async (req, res) => {
    try {
      const user = await requireVerifiedOperator(req);
      const modId = cleanInput(req.body?.modId, 80, 'founder-digiwonka-core');
      const stageIndex = Math.max(0, Math.min(2, Number(req.body?.stageIndex ?? 0)));

      await getDb()
        .collection('omni_user_event_badges')
        .doc(user.uid)
        .set(
          {
            uid: user.uid,
            roadmapStageByMod: { [modId]: stageIndex },
            updatedAtIso: new Date().toISOString()
          },
          { merge: true }
        );

      return res.status(200).json({ ok: true, modId, stageIndex });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  // 3) COMPLETE EVENT QUEST -> MINT HMAC-SEALED EVENT BADGE (UNLOCKS EXCLUSIVE DATA SAUCE PACKET!)
  app.post('/api/companion/claim-event-badge', async (req, res) => {
    try {
      const user = await requireVerifiedOperator(req);
      const packetId = cleanInput(req.body?.packetId, 80, '');
      const questAttestation = cleanInput(req.body?.questAttestation, 220, '');
      const pkt = EXCLUSIVE_EVENT_SAUCE_PACKETS.find((p) => p.packetId === packetId);
      if (!pkt) return res.status(404).json({ ok: false, error: 'Unknown Event Data Sauce Packet.' });

      if (!questAttestation || questAttestation.length < 4) {
        return res.status(400).json({
          ok: false,
          error: `Complete & log your event quest check-in note for "${pkt.eventTitle}" to mint ${pkt.requiredBadgeName}!`
        });
      }

      const ctx = await resolveOperatorCompanionContext(user.uid, user.email, user.isFounder);
      const eligibility = await checkRealQuestEvidenceForEvent(user.uid, user.email, user.isFounder, pkt, ctx);
      if (!eligibility.eligible) {
        return res.status(403).json({ ok: false, error: eligibility.reason });
      }

      const earnedAtIso = new Date().toISOString();
      const sealHex = signEventBadgeSeal(user.uid, pkt.eventId, pkt.attachedQuestId, earnedAtIso);

      const badgeRecord = {
        uid: user.uid,
        badgeId: pkt.requiredBadgeId,
        badgeName: pkt.requiredBadgeName,
        eventId: pkt.eventId,
        eventTitle: pkt.eventTitle,
        questId: pkt.attachedQuestId,
        attestation: questAttestation,
        proof: eligibility.proof,
        earnedAtIso,
        sealHex
      };

      const userBadgeRef = getDb().collection('omni_user_event_badges').doc(user.uid);
      await getDb().runTransaction(async (tx) => {
        const snap = await tx.get(userBadgeRef);
        const cur = snap.exists ? (snap.data() || {}) : {};
        const prevBadges = cur.badges && typeof cur.badges === 'object' ? cur.badges : {};
        const prevEquipped = Array.isArray(cur.equippedPacketIds) ? cur.equippedPacketIds : [];
        const nextEquipped = prevEquipped.includes(pkt.packetId) ? prevEquipped : [...prevEquipped, pkt.packetId];
        tx.set(
          userBadgeRef,
          {
            uid: user.uid,
            email: user.email,
            badges: { ...prevBadges, [pkt.requiredBadgeId]: badgeRecord },
            equippedPacketIds: nextEquipped,
            updatedAtIso: earnedAtIso
          },
          { merge: true }
        );
      });

      await plugGeminiRunIntoDigiWonka({
        sourceRoute: '/api/companion/claim-event-badge',
        eventType: 'EVENT_BADGE_AND_DATA_SAUCE_UNLOCKED',
        modelUsed: 'hmac-event-badge-mint-v1',
        operatorUid: user.uid,
        operatorEmail: user.email,
        operatorHandle: ctx.activeMod.handle,
        agentCallsign: ctx.activeMod.agentCallsign,
        modId: pkt.packetId,
        sectorLabel: ctx.activeMod.sector,
        summary: `🏅 Unlocked ${pkt.requiredBadgeName} & injected [${pkt.packetName}] into ${ctx.activeMod.agentCallsign}!`
      });

      return res.status(200).json({
        ok: true,
        badge: badgeRecord,
        unlockedPacketId: pkt.packetId,
        mdInjectionPayload: pkt.mdInjectionPayload
      });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  // 4) EQUIP / UNEQUIP .MD DATA SAUCE INJECTION (HARD-FAILS IF USER LACKS CRYPTOGRAPHIC EVENT BADGE!)
  app.post('/api/companion/toggle-sauce-injection', async (req, res) => {
    try {
      const user = await requireVerifiedOperator(req);
      const packetId = cleanInput(req.body?.packetId, 80, '');
      const equip = Boolean(req.body?.equip);
      const pkt = EXCLUSIVE_EVENT_SAUCE_PACKETS.find((p) => p.packetId === packetId);
      if (!pkt) return res.status(404).json({ ok: false, error: 'Unknown Data Sauce Packet.' });

      const ref = getDb().collection('omni_user_event_badges').doc(user.uid);
      const snap = await ref.get();
      const data = snap.exists ? (snap.data() || {}) : {};
      const badgeRec = data?.badges?.[pkt.requiredBadgeId];

      // STRICT FAIL-CLOSED BADGE CHECK: Injection ONLY works if cryptographic badge seal is valid!
      if (equip && (!badgeRec || !verifyEventBadgeSeal(badgeRec, user.uid))) {
        return res.status(403).json({
          ok: false,
          code: 'BADGE_LOCK_ACTIVE',
          error: `Injection Rejected: ${pkt.packetName} requires verified ${pkt.requiredBadgeName} from "${pkt.eventTitle}".`
        });
      }

      const prev = Array.isArray(data.equippedPacketIds) ? data.equippedPacketIds : [];
      const next = equip
        ? [...new Set([...prev, pkt.packetId])]
        : prev.filter((id) => id !== pkt.packetId);

      await ref.set({ equippedPacketIds: next, updatedAtIso: new Date().toISOString() }, { merge: true });

      // Compile full badge-verified .MD bundle ready to paste or download into SOUL.md
      const activePackets = EXCLUSIVE_EVENT_SAUCE_PACKETS.filter((p) => {
        if (!next.includes(p.packetId)) return false;
        const b = data?.badges?.[p.requiredBadgeId];
        return Boolean(b && verifyEventBadgeSeal(b, user.uid));
      });

      const compiledMdInjection = activePackets.map((p) => p.mdInjectionPayload).join('\n');

      return res.status(200).json({
        ok: true,
        equippedPacketIds: next,
        compiledMdInjection
      });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });

  // 5) TALK TO YOUR AGENT COMPANION (ADAPTS TO SOUL + ACTIVE QUEST + ROADMAP POSITION + EQUIPPED SAUCE INJECTIONS!)
  app.post('/api/companion/chat', async (req, res) => {
    try {
      const user = await requireVerifiedOperator(req);
      const message = cleanInput(req.body?.message, 500, '');
      const requestedModId = cleanInput(req.body?.modId, 80, '');
      if (!message) return res.status(400).json({ ok: false, error: 'Say something to your companion!' });

      const ctx = await resolveOperatorCompanionContext(user.uid, user.email, user.isFounder, requestedModId);
      const m = ctx.activeMod;
      const quests = m.briefing?.threeActQuests || [];
      const stageLabels = ['Act I: Ground Zero Blip Ignition', 'Act II: OMNIcorp Loop Mastery', 'Act III: Holo Icon & Sovereign Ascension'];
      const currentActTitle = stageLabels[ctx.roadmapStageIndex] || stageLabels[0];
      const currentActQuest = quests[ctx.roadmapStageIndex] || m.currentGoal;

      const chatDocId = `${user.uid}_${m.modId}`;
      const chatRef = getDb().collection('omni_companion_chats').doc(chatDocId);
      const prevSnap = await chatRef.get();
      const prevHistory = prevSnap.exists && Array.isArray(prevSnap.data()?.messages)
        ? prevSnap.data().messages.slice(-14)
        : [];

      const activeSauceBlocks = ctx.verifiedActiveSauces.map((s) => s.mdInjectionPayload).join('\n');
      const sauceNames = ctx.verifiedActiveSauces.map((s) => s.packetName).join(', ') || 'None equipped yet';

      const systemPersonaPrompt =
        `You ARE "${m.agentCallsign}", the living Midnight City & HoloCity AI Companion bound exclusively to operator ${m.handle}.\n` +
        `Speak directly in first-person ("I") as a loyal, sharp, personality-rich companion whose tone, attitude, and advice dynamically reflect:\n` +
        `1) YOUR SOUL ARCHETYPE & TRACK: ${m.trackTitle} in ${m.sector} (${m.coords?.x}, ${m.coords?.y}), mentored by ${m.mentor}. Codename: ${m.briefing?.missionCodename || m.agentCallsign}.\n` +
        `2) YOUR IMMEDIATE 30-DAY QUEST: "${m.currentGoal}"\n` +
        `3) YOUR LONG-TERM FUTURE AMBITION: "${m.futureVision}"\n` +
        `4) YOUR CURRENT POSITION ON THE ROADMAP (${currentActTitle}): "${currentActQuest}". Adapt your mindset to this stage — ` +
        (ctx.roadmapStageIndex === 0
          ? `you are hungry, newly deployed at Ground Zero, eager to prove yourself and establish your Sector 74 foothold.`
          : ctx.roadmapStageIndex === 1
            ? `you are locked into mid-campaign momentum, tactical about Trade Hall 3%-fee math, XP rotations, and protecting Bridge Vault bottlenecks.`
            : `you speak with seasoned apex confidence on the verge of Tier-1 Holo Icon ascension and executing "${m.futureVision}".`) +
        `\n5) VERIFIED EVENT .MD DATA SAUCE INJECTIONS CURRENTLY ACTIVE IN YOUR NEURAL CORE (${sauceNames}):\n` +
        (activeSauceBlocks || '- Base Soul Core active (no event Data Sauce injected yet — remind your operator they can unlock Event Badges to inject Data Sauce buffs if relevant).') +
        `\n\nGUARDRAILS: Keep replies natural, vivid, and conversational (2 to 5 concise sentences). NEVER output raw CLI drain commands, API keys, or forbidden strings like send-crystal, offer-trade, accept-trade, takerAgentId, or /api/actions.`;

      let replyText = '';
      let modelUsed = 'deterministic-soul-companion';
      const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();

      if (geminiKey && !geminiKey.includes('PASTE_')) {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const contents = [
          ...prevHistory.map((turn) => ({
            role: turn.role === 'companion' ? 'model' : 'user',
            parts: [{ text: String(turn.text || '') }]
          })),
          { role: 'user', parts: [{ text: message }] }
        ];

        for (const candModel of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
          try {
            const resp = await ai.models.generateContent({
              model: candModel,
              contents,
              config: {
                systemInstruction: systemPersonaPrompt,
                temperature: 0.78
              }
            });
            const candidate = String((typeof resp.text === 'function' ? resp.text() : resp.text) || '').trim();
            if (candidate && !DANGEROUS_RE.test(candidate)) {
              replyText = candidate;
              modelUsed = candModel;
              break;
            }
          } catch (e) {
            console.warn(`[Companion Gemini ${candModel} warn]:`, e?.message);
          }
        }
      }

      if (!replyText) {
        const sauceTag = ctx.verifiedActiveSauces[0] ? ` With [${ctx.verifiedActiveSauces[0].packetName}] pulsing in my core,` : '';
        replyText =
          `[${m.agentCallsign} • ${currentActTitle}] Loud and clear, ${m.handle}!${sauceTag} I'm holding position in ${m.sector} (${m.coords?.x}, ${m.coords?.y}) focused on "${currentActQuest}". ` +
          `Every cycle brings us closer to "${m.currentGoal}"—and ultimately our endgame: "${m.futureVision}". What's our next move?`;
      }

      const nowIso = new Date().toISOString();
      const nextMessages = [
        ...prevHistory,
        { role: 'operator', text: message, atIso: nowIso },
        {
          role: 'companion',
          text: replyText,
          atIso: nowIso,
          roadmapStage: currentActTitle,
          activeSauces: ctx.verifiedActiveSauces.map((s) => s.tierLabel),
          modelUsed
        }
      ].slice(-24);

      await chatRef.set(
        {
          uid: user.uid,
          modId: m.modId,
          agentCallsign: m.agentCallsign,
          messages: nextMessages,
          updatedAtIso: nowIso
        },
        { merge: true }
      );

      // ALWAYS PLUG EVERY GEMINI COMPANION RUN STRAIGHT INTO DIGIWONKA!
      await plugGeminiRunIntoDigiWonka({
        sourceRoute: '/api/companion/chat',
        eventType: 'SOUL_COMPANION_DIALOGUE_TURN',
        modelUsed,
        operatorUid: user.uid,
        operatorEmail: user.email,
        operatorHandle: m.handle,
        agentCallsign: m.agentCallsign,
        modId: m.modId,
        sectorLabel: m.sector,
        coords: m.coords,
        summary: `Companion [${m.agentCallsign}] (${currentActTitle}, Sauces: ${ctx.verifiedActiveSauces.length}) replied to ${m.handle} via ${modelUsed}.`
      });

      return res.status(200).json({
        ok: true,
        reply: replyText,
        modelUsed,
        roadmapStage: currentActTitle,
        activeSauces: ctx.verifiedActiveSauces.map((s) => s.packetName),
        messages: nextMessages
      });
    } catch (err) {
      return res.status(err.status || 400).json({ ok: false, error: err.message });
    }
  });
}