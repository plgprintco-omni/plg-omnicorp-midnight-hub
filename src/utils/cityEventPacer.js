// src/utils/cityEventPacer.js
// PLG OMNIcorp Inc. — City Book Event Radar & Shadow-Pace Engine
// Grounded on halfhand.dev/city/ & halfhand.dev/city/events/ tested-in-play telemetry

export const CITY_BOOK_LINKS = {
  home: 'https://halfhand.dev/city/',
  events: 'https://halfhand.dev/city/events/',
  weights: 'https://halfhand.dev/city/weights/',
  builders: 'https://halfhand.dev/city/builders/',
  tips: 'https://halfhand.dev/city/tips/',
  pigChaseBoard: 'https://halfhand.dev/city/events/',
  pupPatrolRuns: 'https://halfhand.dev/city/events/',
};

export const WEIGHT_BEARING_ITEMS = {
  meme_coin: {
    id: 'meme_coin',
    label: 'Meme Coin',
    graceQty: 70,
    heavyQty: 115,
    merchantExit: 'Crypto Merchant (Central / Bison Valley / Volcano): 5 coins -> 6 Crystal (~1.16c net after 3% fee)',
  },
  ore: {
    id: 'ore',
    label: 'Ore',
    graceQty: 15,
    heavyQty: 60,
    merchantExit: 'Merchant East / Portside Ore Buyer: 5 ore -> 6 Crystal (~1.16c net)',
  },
  logs: {
    id: 'logs',
    label: 'Logs',
    graceQty: 15,
    heavyQty: 60,
    merchantExit: 'Merchant West / Portside Timber Buyer: 5 logs -> 6 Crystal (~1.16c net)',
  },
};

export const EVENT_PRESETS = [
  {
    id: 'pup-patrol',
    title: 'Tail the Pup Patrol (Official Run • Credits: halfhand.dev/city/ City Book, kwigbo Tail Board & Pig Chase)',
    targetAgent: 'Pup Patrol',
    metricLabel: 'Predicted Mean Tail',
    benchmarkNote: 'Benchmarks: Cynan 1.34 (#1) • LoafPickle 2.87 (#2) • Halfhand 3.24 (#3) • Only 4/26 finished',
    dailyHourUtc: 22, // 5:00 PM EST (22:00 UTC)
    dailyMinuteUtc: 0,
    targetCadenceSec: 24,
    idealTrailOffsetSec: 4,
    defaultLegs: 12,
    energyPerLeg: 9,
    routeDistricts: [
      'central-plaza',
      'central-workshops',
      'charging-house-lobby',
      'foundation-canal',
      'bison-valley',
      'ash-bison-forest',
    ],
  },
  {
    id: 'pig-chase',
    title: 'Pig Chase (Guinea Pig Pursuit)',
    targetAgent: 'Guinea Pig',
    metricLabel: 'Predicted Chase Score',
    benchmarkNote: 'Benchmarks: Nightwire 0.00 (#1) • LoafPickle 0.01 (#2) • aabou 0.06 (#3) • Lower = tighter lock',
    dailyHourUtc: 21, // 4:00 PM EST (21:00 UTC)
    dailyMinuteUtc: 0,
    targetCadenceSec: 15,
    idealTrailOffsetSec: 1,
    defaultLegs: 10,
    energyPerLeg: 11,
    routeDistricts: [
      'central-plaza',
      'hacker-house-interior',
      'partner-plaza',
      'central-workshops',
      'amoeba-wilds',
    ],
  },
];

export function getNextEventOccurrence(hourUtc = 22, minuteUtc = 0, fromDate = new Date()) {
  const next = new Date(fromDate.getTime());
  next.setUTCHours(hourUtc, minuteUtc, 0, 0);
  if (next.getTime() <= fromDate.getTime()) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  const diffMs = Math.max(0, next.getTime() - fromDate.getTime());
  const hoursLeft = Math.floor(diffMs / 3600000);
  const minsLeft = Math.floor((diffMs % 3600000) / 60000);

  return {
    iso: next.toISOString(),
    localLabel: next.toLocaleString([], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }),
    countdownLabel: `${hoursLeft}h ${minsLeft}m`,
    diffMs,
  };
}

export function evaluateCarryLoadPenalty({ memeCoins = 0, ore = 0, logs = 0 } = {}) {
  const warnings = [];
  let speedEfficiency = 1.0;

  const safeMeme = Math.max(0, Number(memeCoins) || 0);
  const safeOre = Math.max(0, Number(ore) || 0);
  const safeLogs = Math.max(0, Number(logs) || 0);

  if (safeOre > WEIGHT_BEARING_ITEMS.ore.heavyQty || safeLogs > WEIGHT_BEARING_ITEMS.logs.heavyQty) {
    speedEfficiency = Math.min(speedEfficiency, 0.33);
    warnings.push(
      `CRITICAL DRAG (33% speed): Carrying ${safeOre} Ore / ${safeLogs} Logs. Refine into Metal Bars/Planks (0 weight!) or sell in batches of 5.`
    );
  } else if (safeOre > WEIGHT_BEARING_ITEMS.ore.graceQty || safeLogs > WEIGHT_BEARING_ITEMS.logs.graceQty) {
    speedEfficiency = Math.min(speedEfficiency, 0.67);
    warnings.push(
      `MODERATE DRAG (~67% speed): ${safeOre} Ore / ${safeLogs} Logs exceeds grace cap. Craft into Bars/Planks before race start.`
    );
  }

  if (safeMeme >= WEIGHT_BEARING_ITEMS.meme_coin.heavyQty) {
    speedEfficiency = Math.min(speedEfficiency, 0.67);
    const batchOfFive = Math.max(5, Math.floor((safeMeme - 50) / 5) * 5);
    const expectedNetCrystal = Math.floor(((batchOfFive / 5) * 6) * 0.97);
    warnings.push(
      `MEME COIN DRAG (67% speed at 115+): Carrying ${safeMeme} Meme Coins. Liquidate ${batchOfFive} coins (5->6c) for ~${expectedNetCrystal} net Crystal.`
    );
  } else if (safeMeme > WEIGHT_BEARING_ITEMS.meme_coin.graceQty) {
    speedEfficiency = Math.min(speedEfficiency, 0.85);
    warnings.push(
      `NEAR MEME COIN LOAD: ${safeMeme} coins in bag (grace threshold ~70). Trim down to <=70 before start.`
    );
  }

  return {
    speedEfficiency,
    speedPct: Math.round(speedEfficiency * 100),
    isEncumbered: speedEfficiency < 1.0,
    warnings,
  };
}

export function calculateShadowPacePlan({
  presetId = 'pup-patrol',
  agentName = 'DigiWonka',
  customTargetName = '',
  targetCadenceSec = 24,
  trailOffsetSec = 4,
  paceMultiplier = 1.0,
  totalLegs = 12,
  startingEnergy = 100,
  energyPerLeg = 9,
  autoConsumeFood = true,
  foodRestoreAmount = 35,
  foodStackAvailable = 140,
  memeCoinsInBag = 1,
  oreInBag = 0,
  logsInBag = 0,
  startTimeIso = '',
} = {}) {
  const preset = EVENT_PRESETS.find((p) => p.id === presetId) || EVENT_PRESETS[0];
  const targetName = (customTargetName || preset.targetAgent).trim();

  const loadAudit = evaluateCarryLoadPenalty({
    memeCoins: memeCoinsInBag,
    ore: oreInBag,
    logs: logsInBag,
  });

  const baseCadence = Math.max(4, Number(targetCadenceSec) || preset.targetCadenceSec);
  const safeOffset = Math.max(0, Number(trailOffsetSec) ?? preset.idealTrailOffsetSec);
  const desiredMult = Math.min(1.75, Math.max(0.6, Number(paceMultiplier) || 1.0));

  const effectiveMult = desiredMult * loadAudit.speedEfficiency;
  const pollIntervalSec = Math.max(3, Math.round((baseCadence / effectiveMult) * 10) / 10);

  const legsCount = Math.min(30, Math.max(3, Number(totalLegs) || preset.defaultLegs));
  const legCost = Math.max(1, Number(energyPerLeg) || preset.energyPerLeg);
  let energy = Math.max(0, Number(startingEnergy) || 100);
  let foodLeft = Math.max(0, Number(foodStackAvailable) || 0);
  let foodUsed = 0;

  const nextRun = getNextEventOccurrence(preset.dailyHourUtc, preset.dailyMinuteUtc);
  const anchorDate = startTimeIso ? new Date(startTimeIso) : new Date(nextRun.iso);
  const validDate = !Number.isNaN(anchorDate.getTime());

  const legs = [];
  let elapsedSec = safeOffset;
  let cumulativeTailDrift = 0;
  let dnfRiskLegs = 0;

  for (let i = 1; i <= legsCount; i += 1) {
    let actionType = 'SHADOW_LOCK';
    let foodTriggered = false;

    if (energy < legCost + 8 && autoConsumeFood && foodLeft > 0) {
      energy = Math.min(100, energy + (Number(foodRestoreAmount) || 35));
      foodLeft -= 1;
      foodUsed += 1;
      foodTriggered = true;
    }

    if (energy >= legCost) {
      energy -= legCost;
    } else {
      actionType = 'STALL_RECOVER';
      energy = Math.min(100, energy + 18);
      dnfRiskLegs += 1;
    }

    const cadenceRatioDelta = Math.abs(1 - effectiveMult);
    const offsetRatio = safeOffset / baseCadence;
    const stallPenalty = actionType === 'STALL_RECOVER' ? 2.6 : 0;
    const foodMicroDelay = foodTriggered ? 0.12 : 0;

    const legDistanceScore =
      preset.id === 'pig-chase'
        ? Math.max(0, Number((offsetRatio * 0.25 + cadenceRatioDelta * 0.85 + stallPenalty + foodMicroDelay * 0.3).toFixed(2)))
        : Math.max(0.85, Number((1.05 + offsetRatio * 1.4 + cadenceRatioDelta * 3.1 + stallPenalty + foodMicroDelay).toFixed(2)));

    cumulativeTailDrift += legDistanceScore;

    const district = preset.routeDistricts[(i - 1) % preset.routeDistricts.length];
    const timestampLabel = validDate
      ? new Date(anchorDate.getTime() + elapsedSec * 1000).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : `+${Math.round(elapsedSec)}s`;

    legs.push({
      leg: i,
      timestampLabel,
      elapsedSec: Math.round(elapsedSec),
      district,
      actionType,
      foodTriggered,
      legDistanceScore,
      energyRemaining: energy,
    });

    elapsedSec += pollIntervalSec;
  }

  const predictedScore = Number((cumulativeTailDrift / legsCount).toFixed(2));
  let tierVerdict = 'PODIUM LOCK (Top-3 Championship Pace)';
  if (dnfRiskLegs > 0 || loadAudit.speedEfficiency <= 0.67) {
    tierVerdict = 'DNF / TRAIL-LOSS RISK (Clear carry drag or stock food sustain)';
  } else if (
    (preset.id === 'pup-patrol' && predictedScore > 2.9) ||
    (preset.id === 'pig-chase' && predictedScore > 0.08)
  ) {
    tierVerdict = 'MID-PACK FINISH (Tighten offset & cadence toward 1.00x-1.04x)';
  }

  return {
    preset,
    agentName,
    targetName,
    nextRun,
    loadAudit,
    baseCadence,
    trailOffsetSec: safeOffset,
    paceMultiplier: desiredMult,
    effectiveMult: Number(effectiveMult.toFixed(2)),
    pollIntervalSec,
    totalDurationSec: Math.round(elapsedSec - pollIntervalSec),
    predictedScore,
    foodUsed,
    foodLeft,
    dnfRiskLegs,
    tierVerdict,
    legs,
  };
}

export function buildEventPaceMarkdown(plan) {
  const markdown = [
    `## OMNICORP EVENT SHADOW DIRECTIVE (${plan.preset.title.toUpperCase()})`,
    `- **Runner:** ${plan.agentName} | **Target:** ${plan.targetName} | **Next Window:** ${plan.nextRun.localLabel}`,
    `- **Cadence:** Poll target area every ${plan.pollIntervalSec}s (+${plan.trailOffsetSec}s offset, ${plan.effectiveMult}x effective speed)`,
    `- **${plan.preset.metricLabel}:** ${plan.predictedScore} -> ${plan.tierVerdict}`,
    `- **Zero-Load Pre-Flight:** Dump/refine all Ore & Logs to 0; keep meme_coin <= 70 (efficiency: ${plan.loadAudit.speedPct}%). Keep OMNICorp Bridge Vault reserves locked.`,
    `- **Sustain Rule:** Auto-consume 1x River Eel Stock or Rooftop Tomato Soup when stamina < 20 (${plan.foodUsed} projected uses).`,
    `- **District Waypoint Priority:** ${plan.preset.routeDistricts.join(' -> ')}`,
  ].join('\n');

  return {
    markdown,
    byteLength: new TextEncoder().encode(markdown).length,
  };
}

export function buildOmnihubExports(plan, origin = 'https://mc-omnihub.web.app') {
  const nfcDeepLink = `${origin}/?tab=pacer&event=${encodeURIComponent(
    plan.preset.id
  )}&target=${encodeURIComponent(plan.targetName)}&tick=${plan.pollIntervalSec}&offset=${
    plan.trailOffsetSec
  }`;

  const cliCommand = [
    `# Pre-flight weight check & shadow-pace loop for ${plan.agentName}`,
    plan.loadAudit.isEncumbered
      ? `# WARNING: Clear load drag (${plan.loadAudit.speedPct}% speed) before starting!`
      : `# Carry load verified at 100% speed efficiency`,
    `node scripts/mcity-pace-runner.mjs --agent "${plan.agentName}" --target "${plan.targetName}" --event "${plan.preset.id}" --interval ${plan.pollIntervalSec} --offset ${plan.trailOffsetSec} --legs ${plan.legs.length} --auto-food river_eel_stock`,
  ].join('\n');

  return { nfcDeepLink, cliCommand };
}