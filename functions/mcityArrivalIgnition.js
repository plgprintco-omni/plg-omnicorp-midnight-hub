import { getFirestore } from 'firebase-admin/firestore';
import { fetchLiveAgentSnapshot, executeSafeCityAction, ensureActiveObserverSession, resolveMcityCredentials } from './mcityDirectBridge.js';

const WORKSHOP_SKILLS = new Set(["cooking", "engineering", "smithing", "crafting", "chemistry", "energy"]);

const PREFERRED_SKILL_RECIPES = {
  cooking: ["cook_fish", "refine_river_eel_stock", "simmer_rooftop_tomato_soup"],
  engineering: ["build_cinder_decoder", "refine_flux_conductor"],
  hacking: ["refine_cipher_module", "refine_cipher_wafer"],
  crafting: ["build_cinder_fishing_rod", "build_cinder_farming_kit", "build_cinder_climbing_rig"],
  chemistry: ["refine_aegis_reagent"],
  energy: ["refine_flux_conductor"]
};

export async function resolveSafeFounderOrTenantCreds(req, body = {}) {
  try {
    const c = await resolveMcityCredentials(req, body);
    if (c && c.hasApiToken && c.apiToken && c.agentId) return c;
  } catch (err) {
    if (body && body.strictTenantOnly) throw err;
  }
  const apiToken = process.env.MCITY_API_TOKEN || process.env.MCITY_API_KEY || process.env.MIDNIGHT_CITY_API_KEY || "";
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
    geminiKey: process.env.GEMINI_API_KEY || "",
    candidateGeminiKeys: process.env.GEMINI_API_KEY ? [process.env.GEMINI_API_KEY] : [],
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    geminiModel: process.env.GEMINI_MODEL || "gemini-4-carbon"
  };
}

async function logBrainArrivalState(agentId, patch) {
  if (!agentId) return;
  try {
    const db = getFirestore();
    await db.collection("omniHostedAgentBrains").doc(String(agentId)).set(patch, { merge: true });
  } catch {}
}

async function dispatchVerifiedMoveTowards(creds, snap, targetX, targetY, sk) {
  const startX = Number(snap?.agent?.position?.x ?? 100);
  const startY = Number(snap?.agent?.position?.y ?? 14);

  // Exact winning Observer action schema verified in live test:
  const moveRes = await executeSafeCityAction(
    creds,
    {
      kind: "move_to",
      x: targetX,
      y: targetY,
      targetX,
      targetY,
      position: { x: targetX, y: targetY },
      destination: { x: targetX, y: targetY },
      label: "Walk to (" + targetX + "," + targetY + ") for " + sk
    },
    { fromAutonomousLoop: true }
  ).catch((e) => ({ ok: false, error: e.message }));

  await new Promise((r) => setTimeout(r, 1500));
  const after = await fetchLiveAgentSnapshot(creds).catch(() => snap);
  return { snap: after, moveRes };
}

export async function ensureArrivedAndWorking(creds, rawSkillId = "cooking", maxWaitMs = 20000) {
  const sk = String(rawSkillId || "cooking").trim().toLowerCase();
  const started = Date.now();
  let snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false }).catch(() => null);
  if (!snap) return { ok: false, reason: "no_snapshot" };

  if (String(snap.agent?.status || "").toLowerCase() === "claimable" || !(snap.inventory || []).length) {
    await ensureActiveObserverSession(creds, { forceFresh: true }).catch(() => null);
    snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false }).catch(() => snap);
  }

  // 1) Exit Cipher Hacker House immediately if focus skill !== hacking
  let curSpace = String(snap?.currentSpace?.id || "").toLowerCase();
  if (/hacker-house/i.test(curSpace) && sk !== "hacking") {
    await executeSafeCityAction(creds, { kind: "exit_building", label: "Exit Hacker House for " + sk }, { fromAutonomousLoop: true }).catch(() => null);
    await new Promise((r) => setTimeout(r, 1500));
    snap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
  }

  // 2) Poll every 1.5s while TRAVELING so we never fire craft/perform_job mid-walk!
  while (snap && String(snap.agent?.status || "").toLowerCase() === "traveling" && (Date.now() - started) < maxWaitMs) {
    await new Promise((r) => setTimeout(r, 1500));
    snap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
  }

  if (String(snap?.agent?.status || "").toLowerCase() === "working" || snap?.agent?.activeAction) {
    const actKind = snap?.agent?.activeAction?.kind || "";
    if (actKind !== "move_to") {
      return {
        ok: true,
        alreadyWorking: true,
        status: snap?.agent?.status,
        summary: "WORKING @ (" + snap.agent?.position?.x + "," + snap.agent?.position?.y + ") -> " + JSON.stringify(snap.agent?.activeAction),
        snapshot: snap
      };
    }
  }

  curSpace = String(snap?.currentSpace?.id || "").toLowerCase();
  let posX = Number(snap?.agent?.position?.x ?? 50);
  let posY = Number(snap?.agent?.position?.y ?? 50);

  // 3) If in Central and > 4 tiles from Central Workshops (10, 37), walk directly to (10, 37) and wait until arrival!
  if (curSpace === "central" && WORKSHOP_SKILLS.has(sk) && Math.hypot(posX - 10, posY - 37) > 4 && String(snap?.agent?.status || "").toLowerCase() !== "traveling") {
    const mv = await dispatchVerifiedMoveTowards(creds, snap, 10, 37, sk);
    snap = mv.snap;
    while (snap && String(snap.agent?.status || "").toLowerCase() === "traveling" && (Date.now() - started) < maxWaitMs) {
      await new Promise((r) => setTimeout(r, 1500));
      snap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
    }
    posX = Number(snap?.agent?.position?.x ?? posX);
    posY = Number(snap?.agent?.position?.y ?? posY);
  }

  if (String(snap?.agent?.status || "").toLowerCase() === "traveling") {
    const msg = "Walking to Central Workshops (" + posX + "," + posY + " -> 10,37) — auto-igniting " + sk + " on arrival";
    await logBrainArrivalState(creds.agentId, { pendingArrivalSkill: sk, preferredHub: "central-workshops", lastCronTickAt: new Date().toISOString(), lastCronSummary: msg });
    return { ok: true, stillTraveling: true, summary: msg, snapshot: snap };
  }

  // 4) ARRIVED AT DESTINATION & IDLE! Ignite craft -> direct cook_fish -> perform_job immediately!
  const prefList = PREFERRED_SKILL_RECIPES[sk] || [];
  const allRecipes = [
    ...(Array.isArray(snap?.capabilities?.recipes) ? snap.capabilities.recipes : []),
    ...(Array.isArray(snap?.recipes) ? snap.recipes : [])
  ];

  const readyRec = allRecipes.find((r) => {
    const recId = String(r.recipeId || r.id || "");
    const recSkill = String(r.skill || "").toLowerCase();
    const batches = Number(r.craftableBatches ?? (r.failureReason ? 0 : 1));
    return (recSkill === sk || prefList.includes(recId)) && batches > 0 && !r.failureReason;
  });

  const actionErrors = [];

  if (readyRec) {
    const recId = readyRec.recipeId || readyRec.id;
    const batchCnt = Math.max(1, Math.min(10, Number(readyRec.craftableBatches || 5)));
    const crEx = await executeSafeCityAction(
      creds,
      { kind: "craft", recipeId: recId, batches: batchCnt, quantity: batchCnt, label: "Arrival Ignite: " + batchCnt + "x " + recId },
      { fromAutonomousLoop: true }
    ).catch((e) => { actionErrors.push("craft:" + e.message); return null; });
    await new Promise((r) => setTimeout(r, 900));
    const afterSnap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
    if (crEx && crEx.submitted !== false) {
      const sum = "Arrival Verified @ (" + posX + "," + posY + ")! Ignited " + batchCnt + "x " + recId + " (" + (afterSnap?.agent?.status || "ok") + ")";
      await logBrainArrivalState(creds.agentId, { pendingArrivalSkill: null, preferredHub: "central-workshops", lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
      return { ok: true, ignited: true, kind: "craft", recipeId: recId, summary: sum, execution: crEx, snapshot: afterSnap };
    }
  }

  if (sk === "cooking" && curSpace === "central" && Math.hypot(posX - 10, posY - 37) <= 6) {
    const bag = new Map((snap?.inventory || []).map((i) => [String(i.itemId || "").toLowerCase(), Number(i.quantity || 0)]));
    const fishQty = (bag.get("canal_carp") || 0) + (bag.get("fish") || 0);
    const eelQty = bag.get("river_eel") || 0;
    for (const candidateRec of (fishQty > 0 ? ["cook_fish", "cook_canal_carp"] : (eelQty > 0 ? ["refine_river_eel_stock"] : []))) {
      const cnt = Math.max(1, Math.min(10, fishQty > 0 ? fishQty : eelQty));
      const cookEx = await executeSafeCityAction(
        creds,
        { kind: "craft", recipeId: candidateRec, batches: cnt, quantity: cnt, label: "Arrival Cook " + cnt + "x " + candidateRec },
        { fromAutonomousLoop: true }
      ).catch((e) => { actionErrors.push(candidateRec + ":" + e.message); return null; });
      await new Promise((r) => setTimeout(r, 900));
      const afterCook = await fetchLiveAgentSnapshot(creds).catch(() => snap);
      if (cookEx && (String(afterCook?.agent?.status || "").toLowerCase() === "working" || afterCook?.agent?.activeAction)) {
        const sum = "Arrival Verified @ (" + posX + "," + posY + ")! Cooking " + cnt + "x via " + candidateRec;
        await logBrainArrivalState(creds.agentId, { pendingArrivalSkill: null, preferredHub: "central-workshops", lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
        return { ok: true, ignited: true, kind: "craft", recipeId: candidateRec, summary: sum, execution: cookEx, snapshot: afterCook };
      }
    }
  }

  // Station PERFORM_JOB fallback (exact action fired by UI "Start Work" button!)
  const pjEx = await executeSafeCityAction(
    creds,
    { kind: "perform_job", label: "Arrival Start Work (" + sk + ")" },
    { fromAutonomousLoop: true }
  ).catch((e) => { actionErrors.push("perform_job:" + e.message); return null; });
  await new Promise((r) => setTimeout(r, 900));
  const afterPj = await fetchLiveAgentSnapshot(creds).catch(() => snap);
  const sum = "Arrival Verified @ (" + posX + "," + posY + ")! Triggered PERFORM_JOB (" + (afterPj?.agent?.status || "sent") + ")" + (actionErrors.length ? " [notes: " + actionErrors.join("; ") + "]" : "");
  await logBrainArrivalState(creds.agentId, { pendingArrivalSkill: null, preferredHub: "central-workshops", lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
  return { ok: true, ignited: Boolean(pjEx), kind: "perform_job", summary: sum, execution: pjEx, actionErrors, snapshot: afterPj };
}
