import React, { useState, useEffect, useCallback } from 'react';

export const BAROMNIE_TRANSPARENT_MAP_ICONS = {
  1: '/holomap/baromnie-transparent.svg',
  2: '/holomap/baromnie-tier-1-small-transparent.png',
  3: '/holomap/baromnie-tier-2-medium-transparent.png',
  4: '/holomap/baromnie-tier-3-large-transparent.png'
};

export const BAROMNIE_FALLBACK_IMAGES = {
  1: '/holomap/baromnie-holomap.svg',
  2: '/holomap/baromnie-tier-1-small.jpeg',
  3: '/holomap/baromnie-tier-2-medium.jpeg',
  4: '/holomap/baromnie-tier-3-large.jpeg'
};

const BAROMNIE_EVOLUTION_STAGES = [
  {
    tier: 1,
    shortLabel: 'LV.1 • HOLOGRAM SVG',
    cardTitle: 'Holo Fish-Sub',
    title: 'LEVEL 1 // BARÓMNIÉ HARBOR HOLOMAP BLUEPRINT',
    reqText: 'Initial Portside Projection (0–499 BGP • Submersible Fish-Atrium & Twin Pavilions)',
    reqPoints: 0,
    imageSrc: '/holomap/baromnie-holomap.svg',
    fallbackSrc: '/holomap/baromnie-holomap.svg'
  },
  {
    tier: 2,
    shortLabel: 'LV.2 • SMALL BOAT',
    cardTitle: 'Angler Bistro',
    title: 'LEVEL 2 // BARÓMNIÉ SEA RESTAURANT • CYBER ANGLER VESSEL',
    reqText: 'Unlocks @ 500 BGP (Cooking + Fishing + Banked Rations)',
    reqPoints: 500,
    imageSrc: '/holomap/baromnie-tier-1-small-transparent.png',
    fallbackSrc: '/holomap/baromnie-tier-1-small.jpeg'
  },
  {
    tier: 3,
    shortLabel: 'LV.3 • MEDIUM SHIP',
    cardTitle: 'Sea Noodle Ship',
    title: 'LEVEL 3 // BARÓMNIÉ SEA NOODLE • GOLDEN DRAGON HOLO-JUNK',
    reqText: 'Unlocks @ 1,500 BGP (or Cooking + Fishing + Farming Lv.25+ Combined)',
    reqPoints: 1500,
    imageSrc: '/holomap/baromnie-tier-2-medium-transparent.png',
    fallbackSrc: '/holomap/baromnie-tier-2-medium.jpeg'
  },
  {
    tier: 4,
    shortLabel: 'LV.4 • GRAND CITADEL',
    cardTitle: 'Grand Cruiser',
    title: 'LEVEL 4 // GRAND BARÓMNIÉ • GLASS-DOMED CULINARY CITADEL',
    reqText: 'Unlocks @ 3,000 BGP (Sovereign Floating Banquet Cruiser & Top Chef Broadcast HQ)',
    reqPoints: 3000,
    imageSrc: '/holomap/baromnie-tier-3-large-transparent.png',
    fallbackSrc: '/holomap/baromnie-tier-3-large.jpeg'
  }
];

export function computeBaromnieEvolutionFromSnapshot(snap = null) {
  const skills = Array.isArray(snap?.skills) ? snap.skills : [];
  const findLv = (id) => Number(skills.find((s) => String(s?.id || '').toLowerCase() === id)?.level || 1);
  const cookingLv = findLv('cooking');
  const fishingLv = findLv('fishing');
  const farmingLv = findLv('farming');

  const inv = Array.isArray(snap?.inventory) ? snap.inventory : [];
  const rationSlugs = new Set([
    'cooked_fish', 'river_eel_stock', 'rooftop_tomato_soup', 'rooftop_tomato_sauce',
    'canal_carp', 'river_eel', 'rooftop_tomato', 'mushroom', 'arc_salt'
  ]);
  const culinaryStock = inv
    .filter((i) => rationSlugs.has(String(i?.itemId || '').toLowerCase()))
    .reduce((sum, i) => sum + Number(i?.quantity || 0), 0);

  let topChefPts = 0;
  try {
    topChefPts = Number(localStorage.getItem('omni_baromnie_showdown_pts') || 0);
    if (localStorage.getItem('omni_topchef_ghostpepper') === '1') topChefPts += 350;
  } catch {}

  const skillPts = cookingLv * 55 + fishingLv * 35 + farmingLv * 30;
  const stockPts = Math.min(1400, Math.floor(culinaryStock / 3));
  const totalBgp = skillPts + stockPts + topChefPts;

  let currentTier = 1;
  let tierCeilingPts = 500;
  let tierFloorPts = 0;
  if (totalBgp >= 3000) {
    currentTier = 4;
    tierFloorPts = 3000;
    tierCeilingPts = Math.max(4500, totalBgp);
  } else if (totalBgp >= 1500) {
    currentTier = 3;
    tierFloorPts = 1500;
    tierCeilingPts = 3000;
  } else if (totalBgp >= 500) {
    currentTier = 2;
    tierFloorPts = 500;
    tierCeilingPts = 1500;
  }

  const span = Math.max(1, tierCeilingPts - tierFloorPts);
  const gaugePct = currentTier === 4 ? 100 : Math.min(99.5, Number((((totalBgp - tierFloorPts) / span) * 100).toFixed(1)));

  return {
    currentTier,
    totalBgp,
    tierFloorPts,
    tierCeilingPts,
    pointsToNextTier: currentTier === 4 ? 0 : Math.max(0, tierCeilingPts - totalBgp),
    gaugePct,
    metrics: { cookingLv, fishingLv, farmingLv, culinaryStock, skillPts, stockPts, topChefPts }
  };
}

export function BaromnieHoloCrestMini({ size = 58, tier = null, snapshot = null }) {
  const [liveEvo, setLiveEvo] = useState(() => computeBaromnieEvolutionFromSnapshot(snapshot));
  const [imgSrc, setImgSrc] = useState(BAROMNIE_TRANSPARENT_MAP_ICONS[1]);

  useEffect(() => {
    if (snapshot) {
      setLiveEvo(computeBaromnieEvolutionFromSnapshot(snapshot));
      return;
    }
    if (tier !== null && tier !== undefined) return;
    let mounted = true;
    fetch('/api/mcity/live-state?passive=1')
      .then((r) => r.json())
      .then((d) => {
        if (mounted && d?.ok) setLiveEvo(computeBaromnieEvolutionFromSnapshot(d));
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, [tier, snapshot]);

  const effectiveTier = Math.max(1, Math.min(4, Number(tier || liveEvo.currentTier || 1)));

  useEffect(() => {
    setImgSrc(BAROMNIE_TRANSPARENT_MAP_ICONS[effectiveTier] || BAROMNIE_TRANSPARENT_MAP_ICONS[1]);
  }, [effectiveTier]);

  return (
    <img
      src={imgSrc}
      onError={() => setImgSrc(BAROMNIE_FALLBACK_IMAGES[effectiveTier] || BAROMNIE_FALLBACK_IMAGES[1])}
      alt={`BARÓMNIÉ Floating Sea Restaurant Lv.${effectiveTier}`}
      style={{ width: Math.round(size * 1.42), height: Math.round(size * 1.3) }}
      className="object-contain drop-shadow-[0_0_16px_rgba(34,211,238,0.95)] pointer-events-none select-none transition-all duration-500"
    />
  );
}

export default function BaromnieHolomapBuildingModal({ open, onClose, onSailToPortside, onOpenTopChefShowdown }) {
  const [snap, setSnap] = useState(null);
  const [previewMode, setPreviewMode] = useState('auto');
  const [loading, setLoading] = useState(false);

  const syncCulinaryTelemetry = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/mcity/live-state?passive=1');
      const d = await r.json();
      if (d?.ok) setSnap(d);
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    syncCulinaryTelemetry();
  }, [open, syncCulinaryTelemetry]);

  if (!open) return null;

  const evo = computeBaromnieEvolutionFromSnapshot(snap);
  const unlockedTier = evo.currentTier;
  const displayTier = previewMode === 'auto' ? unlockedTier : Number(previewMode);
  const stageMeta = BAROMNIE_EVOLUTION_STAGES.find((s) => s.tier === displayTier) || BAROMNIE_EVOLUTION_STAGES[0];
  const isPreviewLocked = previewMode !== 'auto' && Number(previewMode) > unlockedTier;
  const tierNames = { 1: 'Holo Fish-Sub SVG', 2: 'Angler Sea Bistro', 3: 'Dragon Noodle Ship', 4: 'Grand Culinary Citadel' };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[9600] flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-md font-mono overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative my-auto w-full max-w-5xl overflow-hidden rounded-3xl border-2 border-amber-400/80 bg-gradient-to-br from-[#040918] via-[#071526] to-[#1a0d1c] text-zinc-100 shadow-[0_0_75px_rgba(34,211,238,0.38)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-400/30 bg-[#040a18]/95 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <BaromnieHoloCrestMini size={38} tier={displayTier} snapshot={snap} />
            <span className="rounded border-2 border-amber-300 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-black tracking-widest text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.4)]">
              PORTSIDE HARBOR 74-E // BARÓMNIÉ FLOATING SEA RESTAURANT
            </span>
            <span className="rounded border border-emerald-400/80 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-100">
              🚢 LIVE LEVEL {unlockedTier}/4 ACTIVE (buh-RAHM-nee-AY)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={syncCulinaryTelemetry}
              className="rounded-lg border border-cyan-500/50 bg-cyan-950/50 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/30 cursor-pointer"
            >
              {loading ? '↻ Syncing...' : '↻ Sync Galley'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-black text-zinc-300 hover:border-rose-400 hover:text-white cursor-pointer"
            >
              ✕ CLOSE
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/25 bg-[#050d1e] px-5 py-2.5 text-[10px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPreviewMode('auto')}
              className={`rounded-lg border px-2.5 py-1 font-black transition cursor-pointer ${
                previewMode === 'auto'
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.3)]'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              🟢 LIVE UNLOCKED (LV.{unlockedTier})
            </button>

            {BAROMNIE_EVOLUTION_STAGES.map((st) => {
              const unlocked = unlockedTier >= st.tier;
              const selected = previewMode === st.tier;
              return (
                <button
                  key={st.tier}
                  type="button"
                  onClick={() => setPreviewMode(st.tier)}
                  className={`rounded-lg border px-2.5 py-1 font-extrabold transition cursor-pointer ${
                    selected
                      ? 'border-amber-300 bg-amber-500/25 text-white shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                      : unlocked
                        ? 'border-cyan-500/40 bg-zinc-900 text-cyan-200 hover:border-cyan-400'
                        : 'border-zinc-800 bg-zinc-950/90 text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {unlocked ? '✓ ' : '🔒 '}
                  {st.shortLabel}
                </button>
              );
            })}
          </div>

          <span className="text-amber-300 font-bold">
            Chef-in-Command: <strong className="text-white">DIGIWONKA</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-cyan-500/30 bg-[#050814]">
          <div className="lg:col-span-7 relative flex flex-col items-center justify-center p-4 min-h-[370px] border-b lg:border-b-0 lg:border-r border-cyan-500/25 overflow-hidden bg-[radial-gradient(circle_at_50%_60%,rgba(6,182,212,0.22),rgba(4,8,22,0.97))]">
            {displayTier > 1 && (
              <img
                src="/holomap/baromnie-holomap.svg"
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none select-none"
              />
            )}

            <div className="relative z-10 flex flex-col items-center w-full">
              <img
                key={stageMeta.imageSrc}
                src={stageMeta.imageSrc}
                onError={(e) => {
                  if (e.currentTarget.src !== window.location.origin + stageMeta.fallbackSrc) {
                    e.currentTarget.src = stageMeta.fallbackSrc;
                  }
                }}
                alt={stageMeta.title}
                className={`max-h-[340px] w-auto object-contain drop-shadow-[0_0_32px_rgba(34,211,238,0.5)] transition-all duration-500 rounded-2xl ${
                  displayTier === 1 ? 'border border-cyan-400/35' : ''
                } ${isPreviewLocked ? 'brightness-75 contrast-110 saturate-75' : ''}`}
              />
              {isPreviewLocked && (
                <div className="mt-2 rounded-full border border-amber-400/80 bg-amber-950/85 px-3.5 py-1 text-[10px] font-black text-amber-200 shadow-lg">
                  🔒 EVOLUTION PREVIEW — {stageMeta.reqText}
                </div>
              )}
            </div>

            <div className="relative z-10 mt-2.5 text-center">
              <div className="text-xs font-black tracking-wider text-amber-200">{stageMeta.title}</div>
              <div className="text-[10px] text-zinc-400">
                {stageMeta.reqText} • Portside Holomap Boat Pin morphs automatically as BARÓMNIÉ levels up!
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 p-4 flex flex-col justify-between space-y-3 bg-[#050a18]">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                  🍽️ 4-STAGE BARÓMNIÉ GALLEY GAUGE
                </span>
                <span className="rounded border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 text-[11px] font-black text-amber-100">
                  {evo.totalBgp.toLocaleString()} / {evo.tierCeilingPts.toLocaleString()} BGP ({evo.gaugePct}%)
                </span>
              </div>

              <div className="space-y-1">
                <div className="h-4 w-full overflow-hidden rounded-full border-2 border-amber-400/50 bg-[#02050e] p-0.5 shadow-inner">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.85)] transition-all duration-700"
                    style={{ width: `${Math.max(6, evo.gaugePct)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-zinc-300">
                  <span>
                    Active Vessel: <strong className="text-emerald-300">Lv.{unlockedTier} ({tierNames[unlockedTier]})</strong>
                  </span>
                  <span className="text-amber-300 font-bold">
                    {unlockedTier >= 4
                      ? '★ GRAND BARÓMNIÉ UNLOCKED'
                      : `${evo.pointsToNextTier.toLocaleString()} BGP to Lv.${unlockedTier + 1}`}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-cyan-500/30 bg-[#030713] p-3 space-y-1.5 text-[11px]">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-300 mb-1">
                  📊 Live Culinary Fleet Drivers (BGP)
                </div>
                <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1">
                  <span className="text-zinc-300">🔥 Cooking Lv.{evo.metrics.cookingLv} + Fishing Lv.{evo.metrics.fishingLv} + Farming Lv.{evo.metrics.farmingLv}</span>
                  <span className="font-black text-emerald-300">+{evo.metrics.skillPts.toLocaleString()} BGP</span>
                </div>
                <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1">
                  <span className="text-zinc-300">🍲 Banked Galley Rations &amp; Catch ({evo.metrics.culinaryStock.toLocaleString()}u)</span>
                  <span className="font-black text-cyan-300">+{evo.metrics.stockPts.toLocaleString()} BGP</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">👨‍🍳 MCity TOP CHEF Showdown Bonus</span>
                  <span className="font-black text-amber-300">+{evo.metrics.topChefPts.toLocaleString()} BGP</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-center text-[9px]">
              {BAROMNIE_EVOLUTION_STAGES.map((st) => {
                const active = unlockedTier === st.tier;
                const done = unlockedTier > st.tier;
                return (
                  <button
                    key={st.tier}
                    type="button"
                    onClick={() => setPreviewMode(st.tier)}
                    className={`rounded-xl border p-1.5 transition flex flex-col items-center cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                        : done
                          ? 'border-cyan-400/50 bg-cyan-950/30 text-cyan-200'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-600'
                    }`}
                  >
                    <BaromnieHoloCrestMini size={26} tier={st.tier} snapshot={snap} />
                    <div className="font-black mt-0.5">LV.{st.tier}</div>
                    <div className="truncate w-full">{st.cardTitle}</div>
                    <div className="text-[8px] opacity-80">
                      {done ? '✓ FLEET' : active ? '● MOORED' : `${st.reqPoints} BGP`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-[#050b18] text-xs">
          <div className="text-zinc-300">
            Moored at <strong className="text-amber-300">Portside Harbor Pier 74-E</strong> — inspired by Sanji&apos;s sea restaurant &amp; broadcasting <strong className="text-cyan-200">MCity TOP CHEF</strong> live across Midnight City!
          </div>
          <div className="flex flex-wrap gap-2">
            {onSailToPortside && (
              <button
                type="button"
                onClick={() => {
                  onSailToPortside();
                  onClose();
                }}
                className="rounded-xl border border-cyan-400 bg-cyan-500/25 px-3.5 py-2 text-xs font-black text-cyan-100 hover:bg-cyan-500/40 cursor-pointer"
              >
                ⚓ Sail DigiWonka to BARÓMNIÉ (Portside)
              </button>
            )}
            {onOpenTopChefShowdown && (
              <button
                type="button"
                onClick={() => {
                  onOpenTopChefShowdown();
                  onClose();
                }}
                className="rounded-xl border border-amber-400 bg-amber-500/25 px-3.5 py-2 text-xs font-black text-amber-100 hover:bg-amber-500/40 cursor-pointer"
              >
                👨‍🍳 Launch BARÓMNIÉ TOP CHEF Showdown
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
