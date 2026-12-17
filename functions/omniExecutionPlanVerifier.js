import { normalizeConjuredExecutionPlan, shouldKeepDrivingExecutionPlan } from './omniUnifiedExecutionDriver.js';
// ============================================================================
// PLG OMNICORP • EXECUTION PLAN QUANTITY SIZER, PASSIVE .MD ISOLATOR &
// STRICT CHECK-AND-RESUME VERIFIER (`omniExecutionPlanVerifier.js`)
// ============================================================================

// 1) PASSIVE .MD ISOLATION:
//    Ensures SOUL.md, USER.md, MEMORY.md, and GAMEPLAY_ROADMAP.md are strictly
//    passive exports that NEVER throw errors during saveHostedBrainState and
//    NEVER override `skillSchedule`, `queuedRepeatJob`, or `liveExecutionPlan`!
export function isolatePassiveMdsFromBrainPatch(patch = {}) {
  if (!patch || typeof patch !== 'object') return {};
  const safePatch = { ...patch };

  // Strip any secret-like tokens silently from passive MDs instead of throwing & blocking task deploy!
  for (const mdKey of ['soulMd', 'userMd', 'memoryMd', 'roadmapMd']) {
    if (typeof safePatch[mdKey] === 'string') {
      safePatch[mdKey] = safePatch[mdKey]
        .replace(/\bmidnight_w[a-zA-Z0-9_-]+\b/g, '[REDACTED_MCITY_KEY]')
        .replace(/\bAIzaSy[a-zA-Z0-9_-]+\b/g, '[REDACTED_GEMINI_KEY]')
        .slice(0, 12000);
    }
  }

  // If patch is ONLY updating passive .MDs while a schedule or repeat plan is active,
  // NEVER allow the .MD save to overwrite `hostedGoal`, `preferredHub`, `skillSchedule`, or `queuedRepeatJob`!
  const isMdOnlySave =
    (safePatch.soulMd !== undefined || safePatch.userMd !== undefined || safePatch.memoryMd !== undefined || safePatch.roadmapMd !== undefined) &&
    safePatch.skillSchedule === undefined &&
    safePatch.queuedRepeatJob === undefined &&
    safePatch.liveExecutionPlan === undefined;

  if (isMdOnlySave) {
    delete safePatch.hostedGoal;
    delete safePatch.preferredHub;
    delete safePatch.focusSkill;
    delete safePatch.serverCronEnabled;
  }

  return safePatch;
}

// 2) EXACT QUANTITY CALCULATOR FOR CHOSEN TARGET LEVELS:
//    Reads live skill level, live XP, and `nextLevelXp` (via `enrichSkillGaugeMetrics`
//    or Midnight City's level curve) and computes the exact number of items/batches
//    that MUST be completed for the user's chosen `targetLevel` or `levelsToGain`!
export function computeMcityBaseXp(level) {
  const lvl = Math.max(1, Math.min(120, Math.floor(Number(level) || 1)));
  if (lvl <= 1) return 0;
  let pts = 0;
  for (let l = 1; l < lvl; l++) {
    pts += Math.floor(l + 300 * Math.pow(2, l / 7));
  }
  return Math.floor(pts / 4);
}

const DEFAULT_XP_PER_UNIT_BY_KIND = {
  craft: 180,
  gather: 45,
  perform_job: 60
};

export function computeRequiredRunsForLevelTarget({
  snapshot = null,
  skillId = '',
  targetLevel = null,
  levelsToGain = null,
  actionKind = 'craft',
  explicitRuns = null,
  xpPerUnitOverride = null
} = {}) {
  if (Number(explicitRuns) > 0) {
    const fixed = Math.max(1, Math.min(5000, Math.round(Number(explicitRuns))));
    return {
      skillId: String(skillId || '').toLowerCase(),
      currentLevel: 1,
      targetLevel: Number(targetLevel) || null,
      xpNeeded: fixed * (DEFAULT_XP_PER_UNIT_BY_KIND[actionKind] || 60),
      xpPerUnit: Number(xpPerUnitOverride) || DEFAULT_XP_PER_UNIT_BY_KIND[actionKind] || 60,
      requiredRuns: fixed
    };
  }

  const cleanSkill = String(skillId || '').trim().toLowerCase();
  const skills = Array.isArray(snapshot?.skills) ? snapshot.skills : [];
  const skObj = skills.find(
    (s) => String(s?.id || s?.skillId || s?.name || '').trim().toLowerCase() === cleanSkill
  );

  const curLevel = Math.max(1, Number(skObj?.level ?? 1));
  const curXp = Math.max(0, Number(skObj?.xp ?? 0));

  let desiredLevel = Number(targetLevel);
  if (!Number.isFinite(desiredLevel) || desiredLevel <= curLevel) {
    const addLvls = Math.max(1, Math.round(Number(levelsToGain || 1)));
    desiredLevel = Math.min(99, curLevel + addLvls);
  }

  // Fit dynamic curve scale factor k if Midnight City's skill XP multiplier > 1x standard curve
  const baseCurFloor = Math.max(1, computeMcityBaseXp(curLevel));
  const baseNextFloor = Math.max(baseCurFloor + 80, computeMcityBaseXp(curLevel + 1));
  const liveNextXp = Number(skObj?.nextLevelXp || 0);

  let scaleK = 1;
  if (curXp > baseNextFloor) {
    scaleK = curXp / baseCurFloor;
  } else if (liveNextXp > baseNextFloor) {
    scaleK = liveNextXp / baseNextFloor;
  }

  const targetFloorXp = Math.round(computeMcityBaseXp(desiredLevel) * scaleK);
  const xpRemFirstLevel = Number(skObj?.xpRemaining || 0) > 0
    ? Number(skObj.xpRemaining)
    : Math.max(120, baseNextFloor - Math.max(curXp, baseCurFloor));

  const xpNeeded = desiredLevel <= curLevel + 1
    ? xpRemFirstLevel
    : Math.max(xpRemFirstLevel, targetFloorXp - curXp);

  // Estimate XP per completed unit/batch conservatively so we complete the full level cleanly
  let xpPerUnit = Number(xpPerUnitOverride || 0);
  if (!(xpPerUnit > 0)) {
    if (actionKind === 'craft') {
      xpPerUnit = curLevel >= 10 ? 320 : 180;
    } else if (actionKind === 'gather') {
      xpPerUnit = curLevel >= 10 ? 75 : 45;
    } else {
      xpPerUnit = 65;
    }
  }

  const requiredRuns = Math.max(1, Math.min(5000, Math.ceil(xpNeeded / Math.max(15, xpPerUnit))));

  return {
    skillId: cleanSkill,
    currentLevel: curLevel,
    currentXp: curXp,
    targetLevel: desiredLevel,
    xpNeeded,
    xpPerUnit,
    requiredRuns
  };
}

// 3) STRICT CHECK-ONLY & RESUME VERIFIER:
//    - NEVER interrupts an active moving / crafting / gathering / working tick!
//    - NEVER marks a task or plan complete until `completedRuns >= targetRuns`!
//    - Only checks live telemetry & resumes execution if idle with work remaining.
export async function verifyAndResumeExecutionPlan({
  // __UNIFIED_VERIFIER_CONTINUITY__: Auto-expand 1-step move plans & keep driving until target skill level is reached!
  try {
    if (arguments[0] && arguments[0].plan && typeof arguments[0].plan === 'object') {
      arguments[0].plan = normalizeConjuredExecutionPlan(arguments[0].plan, {
        promptText: arguments[0].plan?.goalText || arguments[0].plan?.prompt || arguments[0].plan?.summary || '',
        scheduleStage: arguments[0].activeStage || arguments[0].scheduleStage || null,
        snapshot: arguments[0].snapshot || arguments[0].liveState || null
      });
    }
  } catch {}
  creds,
  fetchLiveAgentSnapshot,
  loadHostedBrainState,
  saveHostedBrainState,
  runQueuedRepeatJobStep,
  executeAutonomousHostedStep
}) {
  const brain = await loadHostedBrainState(creds.agentId);
  const snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: false });

  if (!snap?.leaseActive) {
    return {
      ok: true,
      verifierState: 'waiting_for_lease',
      resumed: false,
      verifiedComplete: false,
      summary: snap?.leaseNotice || 'Verifier check: waiting for Direct-Control lease.',
      snapshot: snap,
      brain
    };
  }

  const ag = snap.agent || {};
  const status = String(ag.status || '').toLowerCase();
  const isBusyNow = Boolean(
    ag.activeAction ||
    snap.activeWork ||
    ag.isPerformingJob ||
    ['moving', 'traveling', 'crafting', 'gathering', 'working', 'busy'].includes(status)
  );

  const job = brain?.queuedRepeatJob;
  const hasActiveRepeatPlan = Boolean(job && job.status === 'active' && Number(job.targetRuns || 0) > 0);

  // GATE A: Active Execution Plan with explicit `targetRuns` MUST finish 100% of `targetRuns` first!
  if (hasActiveRepeatPlan) {
    const targetRuns = Math.max(1, Number(job.targetRuns || 1));
    const completedRuns = Math.max(0, Number(job.completedRuns || 0));

    if (completedRuns < targetRuns) {
      // If agent is actively working/moving right now, DO NOT TOUCH IT — check passes cleanly!
      if (isBusyNow) {
        return {
          ok: true,
          verifierState: 'check_ok_running',
          resumed: false,
          verifiedComplete: false,
          progress: { completedRuns, targetRuns, remainingRuns: targetRuns - completedRuns },
          summary: `✓ Verifier Check OK: Task actively running (${completedRuns}/${targetRuns} completed — ${ag.activeAction?.kind || status}). Holding off verification until all ${targetRuns} runs complete.`,
          snapshot: snap,
          brain
        };
      }

      // Agent went idle BEFORE reaching targetRuns -> RESUME remaining runs right now!
      const stepRes = await runQueuedRepeatJobStep(creds, snap);
      return {
        ok: true,
        verifierState: 'resumed_incomplete_runs',
        resumed: Boolean(stepRes?.triggered),
        verifiedComplete: Boolean(stepRes?.completed && !job.targetLevel),
        progress: {
          completedRuns: Number(stepRes?.job?.completedRuns ?? completedRuns),
          targetRuns,
          remainingRuns: Math.max(0, targetRuns - Number(stepRes?.job?.completedRuns ?? completedRuns))
        },
        summary: stepRes?.summary || `↻ Verifier Resumed Execution Plan (${completedRuns}/${targetRuns})`,
        snapshot: stepRes?.snapshot || snap,
        brain: await loadHostedBrainState(creds.agentId)
      };
    }

    // All `targetRuns` finished (`completedRuns >= targetRuns`)! Now — and ONLY now — verify targetLevel if one was chosen!
    if (job.targetLevel && job.skillId) {
      const skNow = (snap.skills || []).find(
        (s) => String(s?.id || s?.skillId || '').toLowerCase() === String(job.skillId).toLowerCase()
      );
      const liveLvl = Number(skNow?.level || 1);
      const goalLvl = Number(job.targetLevel);

      if (liveLvl < goalLvl) {
        // Need a top-up burst to finish crossing the exact level threshold!
        const topUp = computeRequiredRunsForLevelTarget({
          snapshot: snap,
          skillId: job.skillId,
          targetLevel: goalLvl,
          actionKind: job.action?.kind || 'craft'
        });
        const extraRuns = Math.max(1, topUp.requiredRuns);
        const extendedJob = {
          ...job,
          status: 'active',
          targetRuns: completedRuns + extraRuns,
          completedRuns,
          lastVerifierNote: `Verifier Check: ${completedRuns} runs done, Lv.${liveLvl}/${goalLvl} (${skNow?.xpRemaining || topUp.xpNeeded} XP left) -> queued +${extraRuns} top-up runs.`
        };
        await saveHostedBrainState(creds.agentId, {
          queuedRepeatJob: extendedJob,
          serverCronEnabled: true,
          lastCronSummary: extendedJob.lastVerifierNote
        });
        const resumedTopUp = isBusyNow ? null : await runQueuedRepeatJobStep(creds, snap);
        return {
          ok: true,
          verifierState: 'top_up_resumed_for_level',
          resumed: !isBusyNow,
          verifiedComplete: false,
          progress: { completedRuns, targetRuns: extendedJob.targetRuns, liveLvl, goalLvl },
          summary: resumedTopUp?.summary || extendedJob.lastVerifierNote,
          snapshot: resumedTopUp?.snapshot || snap,
          brain: await loadHostedBrainState(creds.agentId)
        };
      }
    }
  }

  // GATE B: Standard 24/7 Skill Schedule Check-Only & Resume
  if (isBusyNow) {
    return {
      ok: true,
      verifierState: 'check_ok_schedule_running',
      resumed: false,
      verifiedComplete: false,
      summary: `✓ Verifier Check OK: DigiWonka actively executing (${ag.activeAction?.kind || status}) @ ${snap.currentSpace?.id || 'city'} (${ag.position?.x ?? '--'},${ag.position?.y ?? '--'}).`,
      snapshot: snap,
      brain
    };
  }

  // Idle with active schedule -> cleanly resume next autonomous step!
  const autoStep = await executeAutonomousHostedStep(creds, { isVerifierResume: true });
  return {
    ok: true,
    verifierState: autoStep?.triggered ? 'resumed_schedule' : 'checked_idle',
    resumed: Boolean(autoStep?.triggered),
    verifiedComplete: Boolean(autoStep?.scheduleNotification?.type === 'ALL_STAGES_COMPLETED'),
    summary: autoStep?.summary || 'Verifier checked & resumed schedule.',
    snapshot: autoStep?.snapshot || snap,
    brain: autoStep?.brain || brain
  };
}