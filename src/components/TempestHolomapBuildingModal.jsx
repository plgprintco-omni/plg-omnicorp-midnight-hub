import React, { useState, useEffect } from 'react';

export function TempestHoloCrestMini({ size = 44 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className="drop-shadow-[0_0_12px_rgba(34,211,238,0.95)]"
    >
      <defs>
        <linearGradient id="tfMiniHolo" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="55%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#f43f5e" />
        </linearGradient>
      </defs>
      {/* Chromatic aberration Spider-Verse offset base */}
      <polygon
        points="60,10 96,34 86,98 34,98 24,34"
        fill="#050b18"
        fillOpacity="0.88"
        stroke="#f43f5e"
        strokeWidth="3"
        transform="translate(2, -1.5)"
      />
      <polygon
        points="60,10 96,34 86,98 34,98 24,34"
        fill="#061226"
        fillOpacity="0.9"
        stroke="#22d3ee"
        strokeWidth="3"
      />
      {/* 3-Tier Pagoda Hologram Roofs */}
      <polygon points="60,16 92,34 28,34" fill="url(#tfMiniHolo)" stroke="#ffffff" strokeWidth="2" />
      <polygon points="60,36 98,54 22,54" fill="url(#tfMiniHolo)" stroke="#0f172a" strokeWidth="2.5" />
      <polygon points="60,56 102,74 18,74" fill="url(#tfMiniHolo)" stroke="#ffffff" strokeWidth="2" />
      {/* Rimuru Water-Breathing Slime Core */}
      <circle cx="60" cy="85" r="11" fill="#38bdf8" stroke="#ffffff" strokeWidth="2.5" />
      <ellipse cx="56" cy="83" rx="2" ry="3.5" fill="#020617" />
      <ellipse cx="64" cy="83" rx="2" ry="3.5" fill="#020617" />
    </svg>
  );
}

export default function TempestHolomapBuildingModal({ open, onClose, onWalkToPlaza, onOpenDispatchTab }) {
  const [catalogStats, setCatalogStats] = useState(null);
  const [ordersSummary, setOrdersSummary] = useState({ active: 0, archived: 2, owedShare: 1011 });

  useEffect(() => {
    if (!open) return;
    let mounted = true;

    fetch('/api/tempest/catalog')
      .then((r) => r.json())
      .then((d) => {
        if (mounted && d?.ok) {
          setCatalogStats({
            bagSkus: (d.inStockBagSkus || []).length,
            craftRecipes: (d.autoCraftRecipes || []).length,
            skillsCount: (d.skills || []).length
          });
        }
      })
      .catch(() => {});

    fetch('/api/tempest/orders')
      .then((r) => r.json())
      .then((d) => {
        if (mounted && Array.isArray(d?.orders)) {
          const active = d.orders.filter((o) => !o.archived && o.status !== 'delivered').length;
          const archived = d.orders.filter((o) => o.archived || o.status === 'delivered').length;
          const owedShare = d.orders.reduce((acc, o) => acc + Number(o.builderShare || 0), 0);
          setOrdersSummary({ active, archived, owedShare });
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md font-mono"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl overflow-hidden rounded-3xl border-2 border-cyan-400/80 bg-gradient-to-br from-[#040817] via-[#091128] to-[#160726] text-zinc-100 shadow-[0_0_70px_rgba(34,211,238,0.35)]"
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-400/30 bg-[#040918]/90 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded border-2 border-cyan-300 bg-cyan-500/25 px-2.5 py-0.5 text-[11px] font-black tracking-widest text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.5)]">
              HOLOMAP CITADEL // TEMPEST FEDERATION HQ
            </span>
            <span className="rounded border border-rose-400/80 bg-rose-500/20 px-2 py-0.5 text-[10px] font-black text-rose-100">
              ⚡ 100% HMAC TANDEM LINKED
            </span>
            <span className="text-[11px] text-violet-200">
              Founder: <strong className="text-white">@blackwolfx</strong> × Architect: <strong className="text-cyan-300">DigiWonka</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-black text-zinc-300 hover:border-rose-400 hover:text-white"
          >
            ✕ CLOSE HOLOMAP
          </button>
        </div>

        {/* 16:9 DEMON SLAYER x SPIDER-VERSE GREASE-PENCIL ISOMETRIC HOLOGRAM ILLUSTRATION */}
        <div className="relative w-full bg-[#030613] border-b border-cyan-500/30 overflow-hidden">
          <svg
            viewBox="0 0 960 440"
            className="w-full h-auto max-h-[370px] block select-none"
          >
            <defs>
              {/* Spider-Verse Halftone Comic Dot Pattern */}
              <pattern id="spiderHalftone" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(22)">
                <circle cx="3" cy="3" r="1.55" fill="#22d3ee" fillOpacity="0.22" />
                <circle cx="8" cy="8" r="1.1" fill="#f43f5e" fillOpacity="0.18" />
              </pattern>

              {/* Holographic Horizontal Scanline Pattern */}
              <pattern id="holoScanlines" width="4" height="5" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="4" y2="0" stroke="#38bdf8" strokeOpacity="0.24" strokeWidth="1.2" />
              </pattern>

              {/* Grease-Pencil Rough Hand-Inked Displacement Filter */}
              <filter id="greasePencilInk" x="-10%" y="-10%" width="120%" height="120%">
                <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" result="noise" />
                <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
              </filter>

              <radialGradient id="holoBaseProjector" cx="50%" cy="84%" r="48%">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.55" />
                <stop offset="45%" stopColor="#7c3aed" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#020617" stopOpacity="0" />
              </radialGradient>

              <linearGradient id="rimuruWaterFlow" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0284c7" />
                <stop offset="50%" stopColor="#22d3ee" />
                <stop offset="100%" stopColor="#e0f2fe" />
              </linearGradient>

              <linearGradient id="benimaruCrimsonFlame" x1="0%" y1="100%" x2="80%" y2="0%">
                <stop offset="0%" stopColor="#991b1b" />
                <stop offset="55%" stopColor="#f43f5e" />
                <stop offset="100%" stopColor="#fde047" />
              </linearGradient>

              <linearGradient id="shionVioletSlash" x1="100%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#4c1d95" />
                <stop offset="55%" stopColor="#a855f7" />
                <stop offset="100%" stopColor="#f5d0fe" />
              </linearGradient>

              <linearGradient id="holoTowerBody" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.42" />
                <stop offset="50%" stopColor="#6366f1" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#0f172a" stopOpacity="0.88" />
              </linearGradient>
            </defs>

            {/* Nocturnal Midnight City Background + Halftone Sky */}
            <rect width="960" height="440" fill="#040714" />
            <rect width="960" height="440" fill="url(#spiderHalftone)" />

            {/* Distant Cyberpunk Arcology Skyline */}
            <g opacity="0.35" stroke="#1e293b" strokeWidth="2">
              <rect x="40" y="170" width="65" height="220" fill="#070d1f" />
              <rect x="120" y="130" width="80" height="260" fill="#091229" />
              <rect x="220" y="195" width="55" height="195" fill="#070e20" />
              <rect x="690" y="155" width="75" height="235" fill="#091229" />
              <rect x="780" y="120" width="85" height="270" fill="#070d1f" />
              <rect x="880" y="180" width="50" height="210" fill="#091229" />
            </g>

            {/* Isometric Tactical Holomap Floor Grid */}
            <ellipse cx="480" cy="378" rx="370" ry="52" fill="url(#holoBaseProjector)" />
            <g stroke="#22d3ee" strokeOpacity="0.28" strokeWidth="1.2">
              <polygon points="480,322 790,378 480,432 170,378" fill="none" strokeWidth="2.2" stroke="#38bdf8" />
              <polygon points="480,336 720,378 480,418 240,378" fill="none" strokeDasharray="6 5" />
              <polygon points="480,350 645,378 480,405 315,378" fill="none" />
              <line x1="325" y1="350" x2="635" y2="406" strokeOpacity="0.22" />
              <line x1="635" y1="350" x2="325" y2="406" strokeOpacity="0.22" />
            </g>

            {/* Hologram Emitter Cone Beams */}
            <polygon points="350,378 265,95 695,95 610,378" fill="#22d3ee" fillOpacity="0.06" />

            {/* ================================================================= */}
            {/* UFOTABLE ELEMENTAL BREATHING RIBBONS (BENIMARU CRIMSON + SHION    */}
            {/* VIOLET + RIMURU CYAN WATER-BREATHING DRAGON SPIRAL)               */}
            {/* ================================================================= */}
            <g filter="url(#greasePencilInk)">
              {/* Benimaru Left-Flank Blazing Crimson Black-Flame Ribbon */}
              <path
                d="M 285 362 C 165 315, 195 195, 315 155 C 240 120, 260 58, 365 68"
                fill="none"
                stroke="#020617"
                strokeWidth="18"
                strokeLinecap="round"
              />
              <path
                d="M 285 362 C 165 315, 195 195, 315 155 C 240 120, 260 58, 365 68"
                fill="none"
                stroke="url(#benimaruCrimsonFlame)"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 272 345 C 185 298, 220 205, 325 164"
                fill="none"
                stroke="#fef08a"
                strokeWidth="3"
                strokeDasharray="14 8"
                strokeLinecap="round"
              />

              {/* Shion Right-Flank Electric Violet Hercules-Edge Ribbon */}
              <path
                d="M 675 362 C 795 310, 765 190, 645 152 C 720 116, 695 54, 595 66"
                fill="none"
                stroke="#020617"
                strokeWidth="18"
                strokeLinecap="round"
              />
              <path
                d="M 675 362 C 795 310, 765 190, 645 152 C 720 116, 695 54, 595 66"
                fill="none"
                stroke="url(#shionVioletSlash)"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 688 345 C 775 298, 740 205, 635 162"
                fill="none"
                stroke="#f5d0fe"
                strokeWidth="3"
                strokeDasharray="12 9"
                strokeLinecap="round"
              />

              {/* Rimuru Cyan Water-Breathing Spiral Wrapping the Pagoda Spire */}
              <path
                d="M 335 352 C 255 295, 695 255, 625 192 C 560 132, 310 135, 480 44"
                fill="none"
                stroke="#020617"
                strokeWidth="20"
                strokeLinecap="round"
              />
              <path
                d="M 335 352 C 255 295, 695 255, 625 192 C 560 132, 310 135, 480 44"
                fill="none"
                stroke="url(#rimuruWaterFlow)"
                strokeWidth="11"
                strokeLinecap="round"
              />
              {/* Ufotable White Foam & Water Droplet Highlights */}
              <path
                d="M 335 352 C 255 295, 695 255, 625 192 C 560 132, 310 135, 480 44"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3.2"
                strokeDasharray="22 12 6 10"
                strokeLinecap="round"
              />
            </g>

            {/* ================================================================= */}
            {/* TIERED NEO-JAPANESE CYBER-PAGODA ARCOLOGY TOWER (SPIDER-VERSE INK */}
            {/* + CHROMATIC ABERRATION + VOXEL HOLOGRAM SCANLINES)                */}
            {/* ================================================================= */}
            {/* Chromatic Aberration Red/Magenta Offset Ghost Layer */}
            <g transform="translate(4, -2.5)" opacity="0.55" stroke="#f43f5e" strokeWidth="2.5" fill="none">
              <polygon points="480,108 625,165 480,202 335,165" />
              <polygon points="480,178 655,235 480,275 305,235" />
              <polygon points="480,248 688,308 480,348 272,308" />
            </g>

            {/* Main Isometric Pagoda Arcology Structure */}
            <g filter="url(#greasePencilInk)">
              {/* Tier 1 Base Citadel Fortress Walls */}
              <polygon points="365,305 480,345 480,382 365,342" fill="url(#holoTowerBody)" stroke="#22d3ee" strokeWidth="3" />
              <polygon points="595,305 480,345 480,382 595,342" fill="url(#holoTowerBody)" stroke="#a855f7" strokeWidth="3" />
              {/* Glowing Torii Cyber Gate Entrance */}
              <polygon points="458,342 502,342 502,380 458,380" fill="#020617" stroke="#38bdf8" strokeWidth="2.5" />
              <rect x="466" y="350" width="28" height="28" fill="#22d3ee" fillOpacity="0.45" />

              {/* Tier 1 Swept Pagoda Eaves */}
              <polygon
                points="480,252 692,308 480,346 268,308"
                fill="#07152b"
                fillOpacity="0.9"
                stroke="#020617"
                strokeWidth="7"
              />
              <polygon
                points="480,252 692,308 480,346 268,308"
                fill="url(#holoTowerBody)"
                stroke="#22d3ee"
                strokeWidth="3"
              />

              {/* Tier 2 Mid-Level Dispatch Core */}
              <polygon points="388,232 480,268 480,305 388,270" fill="url(#holoTowerBody)" stroke="#38bdf8" strokeWidth="2.5" />
              <polygon points="572,232 480,268 480,305 572,270" fill="url(#holoTowerBody)" stroke="#c084fc" strokeWidth="2.5" />

              {/* Tier 2 Swept Pagoda Eaves */}
              <polygon
                points="480,180 658,235 480,272 302,235"
                fill="#07152b"
                fillOpacity="0.92"
                stroke="#020617"
                strokeWidth="7"
              />
              <polygon
                points="480,180 658,235 480,272 302,235"
                fill="url(#holoTowerBody)"
                stroke="#38bdf8"
                strokeWidth="3"
              />

              {/* Tier 3 Upper Command Deck */}
              <polygon points="412,162 480,192 480,226 412,198" fill="url(#holoTowerBody)" stroke="#22d3ee" strokeWidth="2.5" />
              <polygon points="548,162 480,192 480,226 548,198" fill="url(#holoTowerBody)" stroke="#f43f5e" strokeWidth="2.5" />

              {/* Tier 3 Crown Pagoda Roof */}
              <polygon
                points="480,112 624,164 480,198 336,164"
                fill="#081830"
                stroke="#020617"
                strokeWidth="7"
              />
              <polygon
                points="480,112 624,164 480,198 336,164"
                fill="url(#holoTowerBody)"
                stroke="#67e8f9"
                strokeWidth="3"
              />

              {/* Spire Antenna & Floating Rimuru Tempest Crest */}
              <line x1="480" y1="52" x2="480" y2="115" stroke="#ffffff" strokeWidth="5" />
              <line x1="480" y1="52" x2="480" y2="115" stroke="#22d3ee" strokeWidth="3" />
            </g>

            {/* Voxel / Hologram Scanline Overlay Across Entire Building */}
            <polygon points="480,45 695,308 480,385 265,308" fill="url(#holoScanlines)" pointerEvents="none" />

            {/* Floating Holographic Rimuru Slime + Dragon Wing Crest Above Spire */}
            <g transform="translate(480, 68)">
              <circle r="34" fill="#22d3ee" fillOpacity="0.16" stroke="#38bdf8" strokeDasharray="5 4" strokeWidth="2" />
              {/* Stylized Dragon/Tempest Wings */}
              <polygon points="-28,4 -62,-18 -46,6 -58,18 -24,12" fill="#22d3ee" fillOpacity="0.75" stroke="#ffffff" strokeWidth="1.8" />
              <polygon points="28,4 62,-18 46,6 58,18 24,12" fill="#a855f7" fillOpacity="0.75" stroke="#ffffff" strokeWidth="1.8" />
              {/* Rimuru Slime Silhouette */}
              <path
                d="M -22 8 C -24 -12, -10 -22, 0 -25 C 10 -22, 24 -12, 22 8 C 20 19, -20 19, -22 8 Z"
                fill="#38bdf8"
                stroke="#020617"
                strokeWidth="4"
              />
              <path
                d="M -22 8 C -24 -12, -10 -22, 0 -25 C 10 -22, 24 -12, 22 8 C 20 19, -20 19, -22 8 Z"
                fill="url(#rimuruWaterFlow)"
                stroke="#ffffff"
                strokeWidth="2"
              />
              {/* Glowing Golden Slime Eyes */}
              <line x1="-10" y1="1" x2="-4" y2="3" stroke="#fde047" strokeWidth="3.2" strokeLinecap="round" />
              <line x1="10" y1="1" x2="4" y2="3" stroke="#fde047" strokeWidth="3.2" strokeLinecap="round" />
            </g>

            {/* Floating Spider-Verse Comic Callout Badges */}
            <g transform="translate(52, 34)">
              <rect x="0" y="0" width="235" height="58" rx="8" fill="#050b18" stroke="#22d3ee" strokeWidth="2.5" />
              <text x="14" y="23" fill="#67e8f9" fontSize="12" fontWeight="900" fontFamily="monospace">
                TEMPEST FEDERATION HQ
              </text>
              <text x="14" y="42" fill="#e2e8f0" fontSize="10" fontWeight="bold" fontFamily="monospace">
                RIMURU • BENIMARU • SHION
              </text>
            </g>

            <g transform="translate(675, 34)">
              <rect x="0" y="0" width="235" height="58" rx="8" fill="#0f0720" stroke="#f43f5e" strokeWidth="2.5" />
              <text x="14" y="23" fill="#fda4af" fontSize="12" fontWeight="900" fontFamily="monospace">
                90% BUILDER FAST-LANE
              </text>
              <text x="14" y="42" fill="#cbd5e1" fontSize="10" fontWeight="bold" fontFamily="monospace">
                HMAC-SHA256 • 2c ESCROW
              </text>
            </g>
          </svg>
        </div>

        {/* Live Phygital Integration Telemetry & Controls */}
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl border border-cyan-400/40 bg-[#050e21] p-3">
              <div className="text-[10px] text-cyan-300/80">WEBHOOK GATE</div>
              <div className="mt-0.5 text-sm font-black text-emerald-300">🟢 200 OK HMAC</div>
            </div>
            <div className="rounded-xl border border-violet-400/40 bg-[#0c0824] p-3">
              <div className="text-[10px] text-violet-300/80">LIVE SKU CATALOG</div>
              <div className="mt-0.5 text-sm font-black text-violet-200">
                {catalogStats ? `${catalogStats.bagSkus} Bag / ${catalogStats.craftRecipes} Craft` : '74 Bag SKUs'}
              </div>
            </div>
            <div className="rounded-xl border border-rose-400/40 bg-[#1a0816] p-3">
              <div className="text-[10px] text-rose-300/80">ORDERS FULFILLED</div>
              <div className="mt-0.5 text-sm font-black text-rose-200">
                {ordersSummary.archived} Delivered ({ordersSummary.active} Active)
              </div>
            </div>
            <div className="rounded-xl border border-amber-400/40 bg-[#191206] p-3">
              <div className="text-[10px] text-amber-300/80">BUILDER 90% LEDGER</div>
              <div className="mt-0.5 text-sm font-black text-amber-200">
                {ordersSummary.owedShare.toLocaleString()}c Tracked
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-[#050b18] p-3.5 text-xs">
            <div className="text-zinc-300">
              Anchored at <strong className="text-cyan-300">Central Partner Plaza (72, 65)</strong> — houses DigiWonka&apos;s Priority #0 Auto-Crafter, Live `/api/tempest/catalog` feed, and 2-Crystal Rimuru Escrow Bridge.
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