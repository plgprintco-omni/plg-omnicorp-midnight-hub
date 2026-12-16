// __CANONICAL_MCITY_SKILL_RESOLVER__ — Unifies UI cards, OMNIscan pill & 24/7 Stage Rotation
export function resolveCanonicalSkillProgress(skillEntry, fallbackXpFn) {
  const rawXp = Math.max(0, Number(skillEntry?.xp ?? skillEntry?.experience ?? (typeof skillEntry === 'number' ? skillEntry : 0)) || 0);
  const serverLv = Number(skillEntry?.level ?? skillEntry?.lvl ?? 0);
  const serverNextXp = Number(skillEntry?.nextLevelXp ?? skillEntry?.xpForNextLevel ?? skillEntry?.nextXp ?? 0);
  const serverFloorXp = Number(skillEntry?.currentLevelXp ?? skillEntry?.levelStartXp ?? skillEntry?.prevXp ?? 0);

  const calcXpForLv = typeof fallbackXpFn === 'function'
    ? fallbackXpFn
    : (lv) => (lv <= 1 ? 0 : Math.floor(3320 * Math.pow(lv - 1, 1.82)));

  // Authoritative level: trust live Midnight City server level whenever >= 1!
  let level = serverLv >= 1 ? serverLv : 1;
  if (serverLv < 1) {
    while (level < 99 && rawXp >= calcXpForLv(level + 1)) level++;
  }

  let floorXp = serverFloorXp > 0 && serverFloorXp <= rawXp ? serverFloorXp : calcXpForLv(level);
  if (floorXp > rawXp) floorXp = Math.floor(rawXp * 0.85);

  let ceilingXp = serverNextXp > rawXp ? serverNextXp : calcXpForLv(level + 1);
  if (ceilingXp <= rawXp) {
    // Guarantee monotonic ceiling > rawXp when local curve lags real Midnight City server bracket
    const stepSpan = Math.max(1500, calcXpForLv(level + 1) - calcXpForLv(level));
    ceilingXp = rawXp + Math.max(250, stepSpan - ((rawXp - floorXp) % stepSpan));
  }

  const bracketEarned = Math.max(0, rawXp - floorXp);
  const bracketSpan = Math.max(1, ceilingXp - floorXp);
  const pct = Math.min(99.9, Math.max(0, Number(((bracketEarned / bracketSpan) * 100).toFixed(1))));
  const xpRemaining = Math.max(0, ceilingXp - rawXp);

  return { level, xp: rawXp, floorXp, ceilingXp, bracketEarned, bracketSpan, pct, xpRemaining };
}
