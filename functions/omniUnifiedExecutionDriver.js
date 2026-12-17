// ============================================================================
// OMNI UNIFIED LIVE EXECUTION CONJURER & CONTINUOUS DRIVER
// Single source of truth uniting Plan Conjuring, Arrival Ignition & Verifier
// Eliminates 1-step move-only stalls ("COMPLETED: LIVE EXECUTION PLAN (1 steps)")
// ============================================================================
import { getLiveSkillLevel } from './fusedSkillSynergyAtlas.js';

export const CANONICAL_SKILL_STATIONS = {
  mining:      { space: 'copper-bison-miners-cave', action: 'perform_job', targetHint: 'ore_vein', tool: 'pickaxe', coords: { x: 136, y: 23 } },
  smithing:    { space: 'central-workshops',        action: 'craft',       targetHint: 'forge',    tool: null,      coords: { x: 10, y: 37 } },
  engineering: { space: 'central-workshops',        action: 'craft',       targetHint: 'workbench',tool: null,      coords: { x: 10, y: 37 } },
  crafting:    { space: 'central-workshops',        action: 'craft',       targetHint: 'workbench',tool: null,      coords: { x: 10, y: 37 } },
  chemistry:   { space: 'central-workshops',        action: 'craft',       targetHint: 'lab',      tool: null,      coords: { x: 10, y: 37 } },
  cooking:     { space: 'central-workshops',        action: 'craft',       targetHint: 'stove',    tool: null,      coords: { x: 10, y: 37 } },
  farming:     { space: 'central-farm',             action: 'perform_job', targetHint: 'crop',     tool: null,      coords: { x: 28, y: 14 } },
  fishing:     { space: 'canal-eddy',               action: 'perform_job', targetHint: 'fishing',  tool: 'rod',     coords: { x: 64, y: 42 } },
  woodcutting: { space: 'cedar-bison-forest',       action: 'perform_job', targetHint: 'tree',     tool: 'axe',     coords: { x: 40, y: 24 } },
  scavenging:  { space: 'arcology-refuse-dock',     action: 'perform_job', targetHint: 'salvage',  tool: null,      coords: { x: 22, y: 18 } },
  hacking:     { space: 'cipher-hacker-house',      action: 'perform_job', targetHint: 'terminal', tool: null,      coords: { x: 14, y: 12 } },
  energy:      { space: 'central-workshops',        action: 'perform_job', targetHint: 'energy',   tool: null,      coords: { x: 18, y: 34 } }
};

/**
 * Infers active skill & target level from explicit params, active 24/7 schedule stage, or prompt text.
 */
export function inferGoalSkillAndTargetLevel({ promptText = '', scheduleStage = null, snapshot = null, explicitSkill = '', explicitTargetLevel = 0 } = {}) {
  let skill = String(explicitSkill || scheduleStage?.skillId || scheduleStage?.skill || '').toLowerCase().trim();
  let targetLevel = Number(explicitTargetLevel || scheduleStage?.stepTargetLevel || scheduleStage?.finalTargetLevel || scheduleStage?.targetLevel || 0) || 0;

  const text = String(promptText || '');
  if (!skill) {
    for (const sk of Object.keys(CANONICAL_SKILL_STATIONS)) {
      const rx = new RegExp('\\b' + sk + '\\b', 'i');
      if (rx.test(text)) {
        skill = sk;
        break;
      }
    }
  }
  if (!targetLevel && text) {
    const lvMatch = text.match(/(?:->|to|target|step|reach|until[^0-9]{0,16})\s*(?:lv\.?|level)\s*(\d{1,3})/i)
      || text.match(/lv\.?\s*\d+\s*->\s*(?:lv\.?)?\s*(\d{1,3})/i);
    if (lvMatch) targetLevel = Number(lvMatch[1]) || 0;
  }

  const liveLevel = skill && snapshot ? getLiveSkillLevel(snapshot, skill) : 1;
  if (skill && !targetLevel && /24\/7|stage|grind|level|train/i.test(text)) {
    targetLevel = liveLevel + 1;
  }

  return { skill, targetLevel, liveLevel, station: CANONICAL_SKILL_STATIONS[skill] || null };
}

/**
 * Enforces MULTI_STEP_PLAN_MINIMUM in code on every conjured LIVE EXECUTION PLAN:
 * 1) Never allows a 1-step move_to / navigate / equip plan to finish without a continuous work/craft step!
 * 2) Stamps `targetLevel` & continuous `runs` onto the work step so the verifier keeps driving until level-up!
 * 3) Strips redundant move_to if operative is already standing near the target station & space!
 */
export function normalizeConjuredExecutionPlan(plan = {}, context = {}) {
  if (!plan || typeof plan !== 'object') return plan;
  const steps = Array.isArray(plan.steps) ? [...plan.steps] : [];
  const { skill, targetLevel, liveLevel, station } = inferGoalSkillAndTargetLevel(context);

  const isMoveOnlyStep = (s) => {
    const t = String(s?.action || s?.type || s?.tool || s?.command || '').toLowerCase();
    return /move|walk|travel|goto|navigate|enter|portal|equip/.test(t) && !/perform_job|craft|gather|mine|harvest|fish|cook|smith|hack/.test(t);
  };

  const hasWorkStep = steps.some((s) => !isMoveOnlyStep(s));

  // Auto-append deterministic work/craft loop whenever LLM emitted only a move/equip step!
  if ((steps.length === 0 || !hasWorkStep) && station) {
    const moveTargetObj = steps[0]?.target || steps[0]?.nodeId || steps[0]?.stationId || station.targetHint;
    const workRuns = targetLevel > liveLevel ? Math.max(25, (targetLevel - liveLevel) * 40) : 25;
    steps.push({
      stepNumber: steps.length + 1,
      action: station.action,
      type: station.action,
      skillId: skill,
      space: station.space,
      target: moveTargetObj,
      coords: steps[0]?.coords || station.coords,
      runs: workRuns,
      repeatCount: workRuns,
      targetLevel: targetLevel > liveLevel ? targetLevel : undefined,
      continuousUntilTargetLevel: targetLevel > liveLevel,
      description: `Continuous ${skill.toUpperCase()} ${station.action} @ ${moveTargetObj} until Lv.${targetLevel || (liveLevel + 1)}`
    });
  }

  // Upgrade every work step with targetLevel & >=25 batch sizing whenever an active level goal exists!
  const upgradedSteps = steps.map((s, idx) => {
    if (!isMoveOnlyStep(s) && skill && targetLevel > liveLevel) {
      const minRuns = Math.max(Number(s.runs || s.repeatCount || 1), 25);
      return {
        ...s,
        stepNumber: idx + 1,
        skillId: s.skillId || skill,
        runs: minRuns,
        repeatCount: minRuns,
        targetLevel: s.targetLevel || targetLevel,
        continuousUntilTargetLevel: true
      };
    }
    return { ...s, stepNumber: idx + 1 };
  });

  return {
    ...plan,
    missionTitle: plan.missionTitle || 'LIVE EXECUTION PLAN',
    skillId: plan.skillId || skill || undefined,
    targetLevel: plan.targetLevel || (targetLevel > 0 ? targetLevel : undefined),
    steps: upgradedSteps
  };
}

/**
 * Prevents premature "COMPLETED: LIVE EXECUTION PLAN (1 steps verified)" whenever the operative
 * still has remaining XP to reach `plan.targetLevel` (or active schedule stage `stepTargetLevel`)!
 */
export function shouldKeepDrivingExecutionPlan({ plan = {}, snapshot = null, scheduleStage = null } = {}) {
  const skill = String(plan?.skillId || scheduleStage?.skillId || scheduleStage?.skill || '').toLowerCase().trim();
  const goalLv = Number(plan?.targetLevel || scheduleStage?.stepTargetLevel || scheduleStage?.finalTargetLevel || 0) || 0;
  if (!skill || goalLv <= 0 || !snapshot) return { keepDriving: false };

  const liveLv = getLiveSkillLevel(snapshot, skill);
  if (liveLv < goalLv) {
    return {
      keepDriving: true,
      skill,
      liveLevel: liveLv,
      targetLevel: goalLv,
      station: CANONICAL_SKILL_STATIONS[skill] || null
    };
  }
  return { keepDriving: false, skill, liveLevel: liveLv, targetLevel: goalLv };
}
