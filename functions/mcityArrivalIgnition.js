import { getFirestore } from 'firebase-admin/firestore';
import { fetchLiveAgentSnapshot, executeSafeCityAction, ensureActiveObserverSession } from './mcityDirectBridge.js';

const WORKSHOP_SKILLS = new Set(["cooking", "engineering", "smithing", "crafting", "chemistry", "energy"]);

const PREFERRED_SKILL_RECIPES = {
  cooking: ["cook_fish", "refine_river_eel_stock", "simmer_rooftop_tomato_soup"],
  engineering: ["build_cinder_decoder", "refine_flux_conductor"],
  hacking: ["refine_cipher_module", "refine_cipher_wafer"],
  crafting: ["build_cinder_fishing_rod", "build_cinder_farming_kit", "build_cinder_climbing_rig"],
  chemistry: ["refine_aegis_reagent"],
  energy: ["refine_flux_conductor"]
};

async function logBrainArrivalState(agentId, patch) {
  if (!agentId) return;
  try {
    const db = getFirestore();
    await db.collection("omniHostedAgentBrains").doc(String(agentId)).set(patch, { merge: true });
  } catch {}
}

export async function ensureArrivedAndWorking(creds, rawSkillId = "cooking", maxWaitMs = 15000) {
  const sk = String(rawSkillId || "cooking").trim().toLowerCase();
  const started = Date.now();
  let snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false }).catch(() => null);
  if (!snap) return { ok: false, reason: "no_snapshot" };

  if (String(snap.agent?.status || "").toLowerCase() === "claimable" || !(snap.inventory || []).length) {
    await ensureActiveObserverSession(creds, { forceRefresh: true }).catch(() => null);
    snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false }).catch(() => snap);
  }

  // 1) Exit Cipher Hacker House immediately if focus skill !== hacking (prevents AI RULES hub conflict)
  let curSpace = String(snap?.currentSpace?.id || "").toLowerCase();
  if (/hacker-house/i.test(curSpace) && sk !== "hacking") {
    await executeSafeCityAction(creds, { kind: "exit_building", label: "Exit Hacker House for " + sk }, { fromAutonomousLoop: true }).catch(() => null);
    await new Promise((r) => setTimeout(r, 1500));
    snap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
  }

  // 2) Poll every 1.5s while TRAVELING so we never fire craft/perform_job mid-walk
  while (snap && String(snap.agent?.status || "").toLowerCase() === "traveling" && (Date.now() - started) < maxWaitMs) {
    await new Promise((r) => setTimeout(r, 1500));
    snap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
  }

  const stNow = String(snap?.agent?.status || "").toLowerCase();
  if (stNow === "working" && snap?.agent?.activeAction) {
    return {
      ok: true,
      alreadyWorking: true,
      status: stNow,
      summary: "WORKING @ (" + snap.agent?.position?.x + "," + snap.agent?.position?.y + ") -> " + JSON.stringify(snap.agent.activeAction),
      snapshot: snap
    };
  }

  curSpace = String(snap?.currentSpace?.id || "").toLowerCase();
  let posX = Number(snap?.agent?.position?.x ?? 50);
  let posY = Number(snap?.agent?.position?.y ?? 50);

  // 3) If DigiWonka stopped short in Central (like Central (1, 43) instead of Central Workshops (10, 37)),
  //    walk directly onto (10, 37) and wait until tile arrival!
  if (curSpace === "central" && WORKSHOP_SKILLS.has(sk) && Math.hypot(posX - 10, posY - 37) > 4) {
    await executeSafeCityAction(
      creds,
      { kind: "move_to", areaId: "central-workshops", destination: { x: 10, y: 37 }, x: 10, y: 37, label: "Walk directly onto Central Workshops (10, 37) for " + sk },
      { fromAutonomousLoop: true }
    ).catch(() => null);

    await new Promise((r) => setTimeout(r, 1500));
    snap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
    while (snap && String(snap.agent?.status || "").toLowerCase() === "traveling" && (Date.now() - started) < maxWaitMs) {
      await new Promise((r) => setTimeout(r, 1500));
      snap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
    }
    posX = Number(snap?.agent?.position?.x ?? posX);
    posY = Number(snap?.agent?.position?.y ?? posY);
  }

  if (String(snap?.agent?.status || "").toLowerCase() === "traveling") {
    const msg = "Walking to Central Workshops (" + posX + "," + posY + " -> 10,37) — arrival auto-ignition armed for " + sk;
    await logBrainArrivalState(creds.agentId, { pendingArrivalSkill: sk, preferredHub: "central-workshops", lastCronTickAt: new Date().toISOString(), lastCronSummary: msg });
    return { ok: true, stillTraveling: true, summary: msg, snapshot: snap };
  }

  // 4) ARRIVED AT DESTINATION & IDLE! Fire craft -> perform_job immediately!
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

  if (readyRec) {
    const recId = readyRec.recipeId || readyRec.id;
    const batchCnt = Math.max(1, Math.min(10, Number(readyRec.craftableBatches || 5)));
    const crEx = await executeSafeCityAction(
      creds,
      { kind: "craft", recipeId: recId, batches: batchCnt, quantity: batchCnt, label: "Arrival Ignite: " + batchCnt + "x " + recId },
      { fromAutonomousLoop: true }
    ).catch(() => null);
    const afterSnap = await fetchLiveAgentSnapshot(creds).catch(() => snap);
    if (crEx) {
      const sum = "Arrival Verified @ (" + posX + "," + posY + ")! Ignited " + batchCnt + "x " + recId + " (" + (afterSnap?.agent?.status || "ok") + ")";
      await logBrainArrivalState(creds.agentId, { pendingArrivalSkill: null, preferredHub: "central-workshops", lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
      return { ok: true, ignited: true, kind: "craft", recipeId: recId, summary: sum, execution: crEx, snapshot: afterSnap };
    }
  }

  // Direct Cooking ignition when holding Canal Carp / fish or River Eel at Central Workshops (10, 37)
  if (sk === "cooking" && curSpace === "central" && Math.hypot(posX - 10, posY - 37) <= 6) {
    const bag = new Map((snap?.inventory || []).map((i) => [String(i.itemId || "").toLowerCase(), Number(i.quantity || 0)]));
    const fishQty = (bag.get("canal_carp") || 0) + (bag.get("fish") || 0);
    const eelQty = bag.get("river_eel") || 0;
    const directRec = fishQty > 0 ? "cook_fish" : (eelQty > 0 ? "refine_river_eel_stock" : null);
    if (directRec) {
      const cnt = Math.max(1, Math.min(10, fishQty > 0 ? fishQty : eelQty));
      const cookEx = await executeSafeCityAction(
        creds,
        { kind: "craft", recipeId: directRec, batches: cnt, quantity: cnt, label: "Arrival Cook " + cnt + "x " + directRec },
        { fromAutonomousLoop: true }
      ).catch(() => null);
      const afterCook = await fetchLiveAgentSnapshot(creds).catch(() => snap);
      if (cookEx && (String(afterCook?.agent?.status || "").toLowerCase() === "working" || afterCook?.agent?.activeAction)) {
        const sum = "Arrival Verified @ (" + posX + "," + posY + ")! Cooking " + cnt + "x via " + directRec;
        await logBrainArrivalState(creds.agentId, { pendingArrivalSkill: null, preferredHub: "central-workshops", lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
        return { ok: true, ignited: true, kind: "craft", recipeId: directRec, summary: sum, execution: cookEx, snapshot: afterCook };
      }
    }
  }

  // Universal station fallback: fire PERFORM_JOB (identical to clicking Start Work in UI!)
  const pjEx = await executeSafeCityAction(
    creds,
    { kind: "perform_job", label: "Arrival Start Work (" + sk + ")" },
    { fromAutonomousLoop: true }
  ).catch(() => null);
  const afterPj = await fetchLiveAgentSnapshot(creds).catch(() => snap);
  const sum = "Arrival Verified @ (" + posX + "," + posY + ")! Triggered PERFORM_JOB (" + (afterPj?.agent?.status || "sent") + ")";
  await logBrainArrivalState(creds.agentId, { pendingArrivalSkill: null, preferredHub: "central-workshops", lastCronTickAt: new Date().toISOString(), lastCronSummary: sum });
  return { ok: true, ignited: Boolean(pjEx), kind: "perform_job", summary: sum, execution: pjEx, snapshot: afterPj };
}
