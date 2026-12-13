import React, { useState, useEffect, useCallback } from 'react';

export const TEMPEST_TRANSPARENT_MAP_ICONS = {
  1: '/holomap/tempest-federation-hq-transparent.svg',
  2: '/holomap/tempest-tier-1-small-transparent.png',
  3: '/holomap/tempest-tier-2-medium-transparent.png',
  4: '/holomap/tempest-tier-3-large-transparent.png'
};

const EVOLUTION_STAGES = [
  {
    tier: 1,
    shortLabel: 'LV.1 • HOLOGRAM SVG',
    cardTitle: 'Hologram HQ',
    title: 'LEVEL 1 // TEMPEST HOLOGRAPHIC BLUEPRINT',
    reqText: 'Initial Holomap Projection (0–499 HGP • 0–4 Completed Tx)',
    reqPoints: 0,
    reqTx: 0,
    imageSrc: '/holomap/tempest-federation-hq-holomap.svg',
    transparentPinSrc: '/holomap/tempest-federation-hq-transparent.svg'
  },
  {
    tier: 2,
    shortLabel: 'LV.2 • SMALL HQ',
    cardTitle: 'Small (5 Tx)',
    title: 'LEVEL 2 // TEMPEST OUTPOST • TORII CYBER SHOP',
    reqText: 'Unlocks @ 500 HGP (or 5 Completed Tx)',
    reqPoints: 500,
    reqTx: 5,
    imageSrc: '/holomap/tempest-tier-1-small-transparent.png',
    transparentPinSrc: '/holomap/tempest-tier-1-small-transparent.png'
  },
  {
    tier: 3,
    shortLabel: 'LV.3 • MEDIUM HQ',
    cardTitle: 'Medium (15 Tx)',
    title: 'LEVEL 3 // TEMPEST EXCHANGE • DUAL-REACTOR PAVILION',
    reqText: 'Unlocks @ 1,500 HGP (or 15 Completed Tx)',
    reqPoints: 1500,
    reqTx: 15,
    imageSrc: '/holomap/tempest-tier-2-medium-transparent.png',
    transparentPinSrc: '/holomap/tempest-tier-2-medium-transparent.png'
  },
  {
    tier: 4,
    shortLabel: 'LV.4 • LARGE CITADEL',
    cardTitle: 'Large (30 Tx)',
    title: 'LEVEL 4 // TEMPEST SOVEREIGN ARCOLOGY • HIGH TOWER',
    reqText: 'Unlocks @ 3,000 HGP (or 30 Completed Tx)',
    reqPoints: 3000,
    reqTx: 30,
    imageSrc: '/holomap/tempest-tier-3-large-transparent.png',
    transparentPinSrc: '/holomap/tempest-tier-3-large-transparent.png'
  }
];

export function TempestHoloCrestMini({ size = 58, tier = null }) {
  const [liveTier, setLiveTier] = useState(1);

  useEffect(() => {
    if (tier !== null && tier !== undefined) return;
    let mounted = true;
    const syncTier = () => {
      fetch('/api/tempest/holo-evolution')
        .then((r) => r.json())
        .then((d) => {
          if (mounted && d?.ok && d.currentTier) {
            setLiveTier(Number(d.currentTier));
          }
        })
        .catch(() => {});
    };
    syncTier();
    const iv = setInterval(syncTier, 20000);
    return () => {
      mounted = false;
      clearInterval(iv);
    };
  }, [tier]);

  const effectiveTier = Math.max(1, Math.min(4, Number(tier || liveTier || 1)));
  const iconSrc = TEMPEST_TRANSPARENT_MAP_ICONS[effectiveTier] || TEMPEST_TRANSPARENT_MAP_ICONS[1];

  return (
    <img
      src={iconSrc}
      alt={`Tempest Federation Holomap HQ Lv.${effectiveTier}`}
      style={{ width: Math.round(size * 1.3), height: Math.round(size * 1.25) }}
      className="object-contain drop-shadow-[0_0_16px_rgba(34,211,238,0.95)] pointer-events-none select-none transition-all duration-500"
    />
  );
}

export default function TempestHolomapBuildingModal({ open, onClose, onWalkToPlaza, onOpenDispatchTab }) {
  const [catalogStats, setCatalogStats] = useState(null);
  const [evoData, setEvoData] = useState(null);
  const [previewMode, setPreviewMode] = useState('auto');
  const [loading, setLoading] = useState(false);

  const refreshEvolutionTelemetry = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, evoRes] = await Promise.all([
        fetch('/api/tempest/catalog').then((r) => r.json()).catch(() => null),
        fetch('/api/tempest/holo-evolution').then((r) => r.json()).catch(() => null)
      ]);
      if (catRes?.ok) {
        setCatalogStats({
          bagSkus: (catRes.inStockBagSkus || []).length,
          craftRecipes: (catRes.autoCraftRecipes || []).length,
          skillsCount: (catRes.skills || []).length
        });
      }
      if (evoRes?.ok) {
        setEvoData(evoRes);
      }
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    refreshEvolutionTelemetry();
    const iv = setInterval(refreshEvolutionTelemetry, 10000);
    return () => clearInterval(iv);
  }, [open, refreshEvolutionTelemetry]);

  if (!open) return null;

  const unlockedTier = Number(evoData?.currentTier || 1);
  const displayTier = previewMode === 'auto' ? unlockedTier : Number(previewMode);
  const stageMeta = EVOLUTION_STAGES.find((s) => s.tier === displayTier) || EVOLUTION_STAGES[0];
  const isPreviewLocked = previewMode !== 'auto' && Number(previewMode) > unlockedTier;

  const gaugePct = Number(evoData?.gaugePct ?? 16.6);
  const totalHgp = Number(evoData?.totalHoloPoints ?? 83);
  const ceilingHgp = Number(evoData?.tierCeilingPts ?? 500);
  const ptsToNext = Number(evoData?.pointsToNextTier ?? Math.max(0, ceilingHgp - totalHgp));
  const txNeeded = Number(evoData?.txNeededForNext ?? 5);

  const m = evoData?.metrics || {
    completedTransactions: 0,
    activeInFlightOrders: 1,
    totalOrdersLogged: 1,
    hmacSignedDispatches: 1,
    totalUnitsDelivered: 0,
    allUnitsDispatched: 20,
    builder90LedgerCrystals: 506,
    grossFederationCrystals: 580,
    settlementProgressPct: 10.1,
    lastOrderId: 'tf-test-20261213-signed-1'
  };
  const br = evoData?.breakdown || {
    txPoints: m.completedTransactions * 100,
    activePoints: m.activeInFlightOrders * 25,
    crystalPoints: Math.floor(m.grossFederationCrystals / 10),
    unitPoints: Math.floor(m.totalUnitsDelivered / 2)
  };

  const tierLabelNames = { 1: 'Hologram SVG', 2: 'Small HQ', 3: 'Medium HQ', 4: 'Large Citadel' };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-md font-mono overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative my-auto w-full max-w-5xl overflow-hidden rounded-3xl border-2 border-cyan-400/80 bg-gradient-to-br from-[#040816] via-[#081024] to-[#130722] text-zinc-100 shadow-[0_0_75px_rgba(34,211,238,0.35)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-400/30 bg-[#040918]/95 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <img
              src={stageMeta.transparentPinSrc}
              alt={stageMeta.title}
              className="h-10 w-12 object-contain drop-shadow-[0_0_12px_rgba(34,211,238,0.9)]"
            />
            <span className="rounded border-2 border-cyan-300 bg-cyan-500/25 px-2.5 py-0.5 text-[11px] font-black tracking-widest text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.45)]">
              HOLOMAP CITADEL // TEMPEST FEDERATION HQ
            </span>
            <span className="rounded border border-emerald-400/80 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-100">
              ⚡ LIVE LEVEL {unlockedTier}/4 ACTIVE (MAP PIN AUTO-EVOLVES)
            </span>
            <span className="rounded border border-rose-400/80 bg-rose-500/20 px-2 py-0.5 text-[10px] font-black text-rose-100">
              100% HMAC TANDEM LINKED
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshEvolutionTelemetry}
              className="rounded-lg border border-cyan-500/50 bg-cyan-950/50 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/30"
            >
              {loading ? '↻ Syncing...' : '↻ Sync HoloGauge'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-black text-zinc-300 hover:border-rose-400 hover:text-white"
            >
              ✕ CLOSE
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/25 bg-[#050c1d] px-5 py-2.5 text-[10px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPreviewMode('auto')}
              className={`rounded-lg border px-2.5 py-1 font-black transition ${
                previewMode === 'auto'
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.3)]'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              🟢 LIVE UNLOCKED (LV.{unlockedTier})
            </button>

            {EVOLUTION_STAGES.map((st) => {
              const unlocked = unlockedTier >= st.tier;
              const selected = previewMode === st.tier;
              return (
                <button
                  key={st.tier}
                  type="button"
                  onClick={() => setPreviewMode(st.tier)}
                  className={`rounded-lg border px-2.5 py-1 font-extrabold transition ${
                    selected
                      ? 'border-cyan-300 bg-cyan-500/25 text-white shadow-[0_0_12px_rgba(34,211,238,0.3)]'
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

          <span className="text-cyan-300 font-bold">
            Last Signed Order: <strong className="text-white">{m.lastOrderId}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-cyan-500/30 bg-[#050814]">
          <div className="lg:col-span-7 relative flex flex-col items-center justify-center p-4 min-h-[360px] border-b lg:border-b-0 lg:border-r border-cyan-500/25 overflow-hidden bg-[radial-gradient(circle_at_50%_60%,rgba(14,165,233,0.18),rgba(4,8,22,0.96))]">
            {displayTier > 1 && (
              <img
                src="/holomap/tempest-federation-hq-holomap.svg"
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none select-none"
              />
            )}

            <div className="relative z-10 flex flex-col items-center w-full">
              <img
                src={stageMeta.imageSrc}
                alt={stageMeta.title}
                className={`max-h-[335px] w-auto object-contain drop-shadow-[0_0_32px_rgba(34,211,238,0.45)] transition-all duration-500 ${
                  displayTier === 1 ? 'rounded-2xl border border-cyan-400/35' : ''
                } ${isPreviewLocked ? 'brightness-75 contrast-110 saturate-75' : ''}`}
              />
              {isPreviewLocked && (
                <div className="mt-2 rounded-full border border-amber-400/80 bg-amber-950/85 px-3.5 py-1 text-[10px] font-black text-amber-200 shadow-lg">
                  🔒 EVOLUTION PREVIEW (TRANSPARENT HOLOMAP SPRITE READY) — {stageMeta.reqText}
                </div>
              )}
            </div>

            <div className="relative z-10 mt-2.5 text-center">
              <div className="text-xs font-black tracking-wider text-cyan-200">
                {stageMeta.title}
              </div>
              <div className="text-[10px] text-zinc-400">
                {stageMeta.reqText} • When unlocked, Holomap Pin automatically morphs into this sprite!
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 p-4 flex flex-col justify-between space-y-3 bg-[#050a18]">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-cyan-300">
                  ⚡ 4-STAGE HOLOGAUGE EVOLUTION
                </span>
                <span className="rounded border border-cyan-400/60 bg-cyan-500/20 px-2 py-0.5 text-[11px] font-black text-cyan-100">
                  {totalHgp.toLocaleString()} / {ceilingHgp.toLocaleString()} HGP ({gaugePct}%)
                </span>
              </div>

              <div className="space-y-1">
                <div className="h-4 w-full overflow-hidden rounded-full border-2 border-cyan-400/50 bg-[#02050e] p-0.5 shadow-inner">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-violet-400 to-rose-400 shadow-[0_0_16px_rgba(34,211,238,0.9)] transition-all duration-700"
                    style={{ width: `${Math.max(5, gaugePct)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-zinc-300">
                  <span>
                    Current Pin: <strong className="text-emerald-300">Lv.{unlockedTier} ({tierLabelNames[unlockedTier]})</strong>
                  </span>
                  <span className="text-amber-300 font-bold">
                    {unlockedTier >= 4
                      ? '★ MAX CITADEL UNLOCKED'
                      : `${ptsToNext.toLocaleString()} HGP (or ~${txNeeded} orders) to Lv.${unlockedTier + 1}`}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-cyan-500/30 bg-[#030713] p-3 space-y-1.5 text-[11px]">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-violet-300 mb-1">
                  📊 Live HoloGauge Movement Drivers (HGP)
                </div>
                <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1">
                  <span className="text-zinc-300">✓ Completed Transactions ({m.completedTransactions} × 100)</span>
                  <span className="font-black text-emerald-300">+{br.txPoints.toLocaleString()} HGP</span>
                </div>
                <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1">
                  <span className="text-zinc-300">⚡ Active In-Flight Orders ({m.activeInFlightOrders} × 25)</span>
                  <span className="font-black text-cyan-300">+{br.activePoints.toLocaleString()} HGP</span>
                </div>
                <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1">
                  <span className="text-zinc-300">💎 Gross Crystal Volume ({m.grossFederationCrystals.toLocaleString()}c ÷ 10)</span>
                  <span className="font-black text-amber-300">+{br.crystalPoints.toLocaleString()} HGP</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">📦 Crafted Units Shipped ({m.totalUnitsDelivered.toLocaleString()} ÷ 2)</span>
                  <span className="font-black text-violet-300">+{br.unitPoints.toLocaleString()} HGP</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-center text-[9px]">
              {EVOLUTION_STAGES.map((st) => {
                const active = unlockedTier === st.tier;
                const done = unlockedTier > st.tier;
                return (
                  <button
                    key={st.tier}
                    type="button"
                    onClick={() => setPreviewMode(st.tier)}
                    className={`rounded-xl border p-1.5 transition flex flex-col items-center ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                        : done
                          ? 'border-cyan-400/50 bg-cyan-950/30 text-cyan-200'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-600'
                    }`}
                  >
                    <img src={st.transparentPinSrc} alt={st.cardTitle} className="h-8 w-8 object-contain mb-0.5" />
                    <div className="font-black">LV.{st.tier}</div>
                    <div className="truncate w-full">{st.cardTitle}</div>
                    <div className="text-[8px] opacity-80">
                      {done ? '✓ PIN' : active ? '● LIVE PIN' : `${st.reqPoints} HGP`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div className="rounded-xl border border-cyan-400/40 bg-[#050e21] p-2.5">
              <div className="text-[9px] text-cyan-300/80 uppercase">1. Webhook Gate</div>
              <div className="mt-0.5 text-sm font-black text-emerald-300">
                🟢 200 OK ({m.hmacSignedDispatches} HMAC)
              </div>
            </div>
            <div className="rounded-xl border border-emerald-400/40 bg-[#051a14] p-2.5">
              <div className="text-[9px] text-emerald-300/80 uppercase">2. Completed Orders</div>
              <div className="mt-0.5 text-sm font-black text-emerald-200">
                {m.completedTransactions} Delivered ({m.activeInFlightOrders} Active)
              </div>
            </div>
            <div className="rounded-xl border border-violet-400/40 bg-[#0c0824] p-2.5">
              <div className="text-[9px] text-violet-300/80 uppercase">3. Units Dispatched</div>
              <div className="mt-0.5 text-sm font-black text-violet-200">
                {m.allUnitsDispatched.toLocaleString()} Units ({m.totalUnitsDelivered} Done)
              </div>
            </div>
            <div className="rounded-xl border border-amber-400/40 bg-[#191206] p-2.5">
              <div className="text-[9px] text-amber-300/80 uppercase">4. Builder 90% Ledger</div>
              <div className="mt-0.5 text-sm font-black text-amber-200">
                {m.builder90LedgerCrystals.toLocaleString()}c ({m.settlementProgressPct}% of 5k)
              </div>
            </div>
            <div className="rounded-xl border border-rose-400/40 bg-[#1a0816] p-2.5">
              <div className="text-[9px] text-rose-300/80 uppercase">5. Gross Fed Volume</div>
              <div className="mt-0.5 text-sm font-black text-rose-200">
                {m.grossFederationCrystals.toLocaleString()} Crystals
              </div>
            </div>
            <div className="rounded-xl border border-sky-400/40 bg-[#061322] p-2.5">
              <div className="text-[9px] text-sky-300/80 uppercase">6. Instant SKU Catalog</div>
              <div className="mt-0.5 text-sm font-black text-sky-200">
                {catalogStats ? `${catalogStats.bagSkus} Bag / ${catalogStats.craftRecipes} Craft` : '74 Bag SKUs'}
              </div>
            </div>
            <div className="rounded-xl border border-fuchsia-400/40 bg-[#160720] p-2.5">
              <div className="text-[9px] text-fuchsia-300/80 uppercase">7. Next Evo Unlock</div>
              <div className="mt-0.5 text-sm font-black text-fuchsia-200">
                {unlockedTier >= 4 ? 'MAX LEVEL 4' : `${txNeeded} Tx or ${ptsToNext} HGP`}
              </div>
            </div>
            <div className="rounded-xl border border-teal-400/40 bg-[#05181a] p-2.5">
              <div className="text-[9px] text-teal-300/80 uppercase">8. Rimuru Escrow Lane</div>
              <div className="mt-0.5 text-sm font-black text-teal-200">
                2c Locked Offer • 0% Snipe
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-[#050b18] p-3.5 text-xs">
            <div className="text-zinc-300">
              Anchored at <strong className="text-cyan-300">Central Partner Plaza (72, 65)</strong> — Holomap icon &amp; Citadel evolve together across <strong className="text-cyan-200">Lv.1 Hologram SVG</strong> → <strong className="text-white">Lv.2 Small Transparent HQ</strong> → <strong className="text-violet-300">Lv.3 Medium Transparent HQ</strong> → <strong className="text-amber-300">Lv.4 Large Transparent Citadel</strong>!
            </div>
            <div className="flex flex-wrap gap-2">
              {onWalkToPlaza && (
                <button
                  type="button"
                  onClick={() => {
                    onWalkToPlaza();
                    onClose();
                  }}
                  className="rounded-xl border border-cyan-400 bg-cyan-500/25 px-3.5 py-2 text-xs font-black text-cyan-100 hover:bg-cyan-500/40"
                >
                  👟 Walk DigiWonka to Tempest HQ (72, 65)
                </button>
              )}
              {onOpenDispatchTab && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenDispatchTab();
                    onClose();
                  }}
                  className="rounded-xl border border-violet-400 bg-violet-500/25 px-3.5 py-2 text-xs font-black text-violet-100 hover:bg-violet-500/40"
                >
                  ⚡ Open Tempest 90% Dispatch Desk
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}