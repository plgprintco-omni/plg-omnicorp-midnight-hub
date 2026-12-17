export { normalizeConjuredExecutionPlan, shouldKeepDrivingExecutionPlan, CANONICAL_SKILL_STATIONS } from './omniUnifiedExecutionDriver.js';
import { getFirestore } from 'firebase-admin/firestore';
import {
  fetchLiveAgentSnapshot,
  executeSafeCityAction,
  ensureActiveObserverSession,
  resolveMcityCredentials,
  executeAutonomousHostedStep
} from './mcityDirectBridge.js';

export async function resolveSafeFounderOrTenantCreds(req, body = {}) {
  const vEmail = String((req && req.__omniVerifiedToken && req.__omniVerifiedToken.email) || "").trim().toLowerCase();
  const isAllowedFounder = Boolean((req && req.__omniInternalCron === true) || vEmail === "plgprintco@gmail.com" || vEmail === "okronny@plgomni.com");
  if (!isAllowedFounder) return { apiBase: "https://midnight.city", baseUrl: "https://www.midnight.city", observerUrl: "https://midnight.city/observer", origin: "https://www.midnight.city", apiOrigin: "https://www.midnight.city", apiToken: "", agentId: "", geminiApiKey: "", unauthorized: true };
  try {
    const c = await resolveMcityCredentials(req, body);
    if (c && c.hasApiToken && c.apiToken && c.agentId) return c;
  } catch (err) {
    if (body && body.strictTenantOnly) throw err;
  }
  const apiToken = process.env.MCITY_API_TOKEN || (process.env.MCITY_API_TOKEN || process.env.MCITY_API_KEY || process.env.MIDNIGHT_CITY_API_KEY) || process.env.MIDNIGHT_CITY_API_KEY || "";
  const agentId = process.env.MCITY_AGENT_ID || "user-agent-6rkqlez4ugh1csq";
  const observerUrl = (process.env.MCITY_OBSERVER_URL || "https://midnight.city/observer").replace(/\/+$/, "");
  if (!apiToken) throw new Error("Missing MCITY_API_TOKEN / MCITY_API_KEY in Cloud Functions env");
  return {
    uid: null,
    email: null,
    observerUrl,
    apiToken,
    hasApiToken: true,
    keyMask: "••••" + String(apiToken).slice(-4),
    agentId,
    geminiKey: (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) || "",
    candidateGeminiKeys: (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) ? [(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)] : [],
    hasGeminiKey: Boolean((process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)),
    geminiModel: process.env.GEMINI_MODEL || "gemini-4-carbon"
  };
}

export async function syncBrainFocusAndHub(agentId, patch = {}) {
  if (!agentId) return null;
  try {
    const db = getFirestore();
    const ref = db.collection("omniAgentHostedBrain").doc(String(agentId));
    if (Object.keys(patch).length > 0) await ref.set(patch, { merge: true });
    const doc = await ref.get();
    return doc.exists ? doc.data() : null;
  } catch {
    return null;
  }
}

function getSkillXp(snap, sk) {
  const list = snap?.skills || snap?.agent?.skills || [];
  if (Array.isArray(list)) {
    const found = list.find((s) => String(s.id || s.skillId || s.skill || s.name || "").toLowerCase() === sk);
    if (found) return Number(found.xp ?? found.experience ?? 0);
  } else if (list && typeof list === "object" && list[sk]) {
    return Number(list[sk].xp ?? list[sk].experience ?? list[sk] ?? 0);
  }
  return 0;
}

function isActivelyWorkingNonMove(snap, sk) {
  const st = String(snap?.agent?.status || "").toLowerCase();
  const act = snap?.agent?.activeAction;
  const spaceId = String(snap?.currentSpace?.id || "").toLowerCase();
  if ((/hacker-house/i.test(spaceId) || /crypto|hack/i.test(String(act?.label || act?.name || snap?.agent?.activity || ""))) && sk !== "hacking") return false;
  if (act && act.kind && act.kind !== "move_to") return true;
  if ((st === "working" || st === "gathering" || st === "crafting" || st === "busy") && (!act || act.kind !== "move_to")) return true;
  return false;
}

export async function ensureArrivedAndWorking(creds, rawSkillId = "", maxWaitMs = 24000) {
  const started = Date.now();
  let sk = String(rawSkillId || "").trim().toLowerCase();
  const brainDoc = await syncBrainFocusAndHub(creds.agentId);
  if (!sk) {
    const schedStages = Array.isArray(brainDoc?.skillSchedule) ? brainDoc.skillSchedule : (Array.isArray(brainDoc?.skillSchedule?.stages) ? brainDoc.skillSchedule.stages : []);
    const schedIdx = Math.max(0, Number(brainDoc?.skillSchedule?.currentStageIndex || 0));
    const activeSt = schedStages[schedIdx] || schedStages.find((s) => s && s.status !== "completed") || schedStages[0];
    const schedSkill = activeSt?.skillId || activeSt?.skill || brainDoc?.masterGameplan?.activeCheckpoint?.skillId || brainDoc?.selectedFocusSkills?.[0] || brainDoc?.focusSkill || "mining";
    sk = String(schedSkill).trim().toLowerCase();
  }

  const cleanHub = sk === "hacking" ? "cipher-hacker-house-interior" : "central-workshops";
  if (sk !== "hacking" && /hacker-house/i.test(String(brainDoc?.preferredHub || ""))) {
    await syncBrainFocusAndHub(creds.agentId, { focusSkill: sk, preferredHub: cleanHub });
  }

  let snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false }).catch(() => null);
  if (!snap) return { ok: false, reason: "no_snapshot" };

  if (String(snap.agent?.status || "").toLowerCase() === "claimable" || !(snap.inventory || []).length) {
    await ensureActiveObserverSession(creds, { forceFresh: true }).catch(() => null);
    snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false }).catch(() => snap);
  }

  const xpBefore = getSkillXp(snap, sk);

  // 1) If already actively working a non-move job (gather/craft/job) outside wrong Hacker House, let him cook/fish!
  if (isActivelyWorkingNonMove(snap, sk)) {
    return {
      ok: true,
      alreadyWorking: true,
      focusSkill: sk,
      status: snap?.agent?.status,
      summary: "WORKING (" + (snap?.agent?.activeAction?.kind || "active") + ") @ " + snap?.currentSpace?.id + " (" + snap?.agent?.position?.x + "," + snap?.agent?.position?.y + ")",
      snapshot: snap
    };
  }

  // 2) If currently TRAVELING, wait up to budget until DigiWonka finishes arriving at destination!
  while (snap && String(snap.agent?.status || "").toLowerCase() === "traveling" && (Date.now() - started) < (maxWaitMs - 5000)) {
    await new Promise((r) => setTimeout(r, 1500));
    snap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
  }

  if (String(snap?.agent?.status || "").toLowerCase() === "traveling") {
    const dest = snap?.agent?.activeAction?.destination;
    const msg = "Walking (" + snap?.agent?.position?.x + "," + snap?.agent?.position?.y + (dest ? " -> " + dest.x + "," + dest.y : "") + ") — will auto-start " + sk.toUpperCase() + " on arrival";
    return { ok: true, stillTraveling: true, focusSkill: sk, summary: msg, snapshot: snap };
  }

  // 3) NOW DIGIWONKA IS IDLE AT HIS CURRENT TILE! Run `executeAutonomousHostedStep` (the full 20-skill + restock
  //    completion atlas that knows how to craft ready recipes OR walk to Canal Eddy fishing-spot-128-40 to restock fish/eels!).
  const step1 = await executeAutonomousHostedStep(creds, {
    focusSkill: sk,
    preferredHub: cleanHub,
    reason: "arrival_verified_step_1"
  });

  snap = step1?.snapshot || (await fetchLiveAgentSnapshot(creds).catch(() => snap));

  // 4) CRITICAL FIX FOR "ARRIVES AT DESTINATION AND DOESNT START TASK":
  //    If `step1` dispatched a movement (e.g. walked to fishing-spot-128-40 or Central Workshops (10,37)),
  //    WAIT FOR THAT WALK TO LAND ON THE TILE RIGHT NOW AND IMMEDIATELY RUN `step2` SO THE GATHER/CRAFT STARTS!
  if (snap && String(snap.agent?.status || "").toLowerCase() === "traveling" && (Date.now() - started) < (maxWaitMs - 3000)) {
    while (snap && String(snap.agent?.status || "").toLowerCase() === "traveling" && (Date.now() - started) < (maxWaitMs - 2000)) {
      await new Promise((r) => setTimeout(r, 1400));
      snap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
    }
    // The EXACT moment he lands from `traveling` -> `idle`, fire `executeAutonomousHostedStep` a 2nd time to start the gather/craft!
    if (String(snap?.agent?.status || "").toLowerCase() === "idle") {
      const step2 = await executeAutonomousHostedStep(creds, {
        focusSkill: sk,
        preferredHub: cleanHub,
        reason: "post_arrival_immediate_task_start"
      });
      snap = step2?.snapshot || (await fetchLiveAgentSnapshot(creds).catch(() => snap));
      const xpAfter2 = getSkillXp(snap, sk);
      const sum2 = (step1?.summary ? step1.summary + " => " : "") + (step2?.summary || "Ignited task on arrival");
      await syncBrainFocusAndHub(creds.agentId, { focusSkill: sk, preferredHub: cleanHub, lastCronTickAt: new Date().toISOString(), lastCronSummary: sum2 });
      return {
        ok: true,
        ignited: isActivelyWorkingNonMove(snap, sk) || xpAfter2 > xpBefore,
        xpDelta: xpAfter2 - xpBefore,
        focusSkill: sk,
        summary: sum2,
        snapshot: snap
      };
    }
  }

  const xpAfter = getSkillXp(snap, sk);
  const workingNow = isActivelyWorkingNonMove(snap, sk);
  const stillWalking = String(snap?.agent?.status || "").toLowerCase() === "traveling";
  const finalSummary = step1?.summary || ("Status: " + snap?.agent?.status + " @ (" + snap?.agent?.position?.x + "," + snap?.agent?.position?.y + ")");

  return {
    ok: true,
    ignited: workingNow || xpAfter > xpBefore,
    stillTraveling: stillWalking,
    xpDelta: xpAfter - xpBefore,
    focusSkill: sk,
    summary: finalSummary,
    snapshot: snap
  };
}
