import React, { useState, useEffect, useCallback } from 'react';
import { useLiveHolomapBlips } from '../utils/useLiveHolomapBlips';

const DEFAULT_WORLD_ASSETS = [
  { id: 'rooftop-bison-farms', shortLabel: 'Bison Farms', x: 138, y: 86, color: '#10b981', glyph: '🌱', assetPath: '/holomap/rooftop-bison-farms.png' },
  { id: 'canal-eddy-baromnie', shortLabel: 'BARÓMNIÉ Pier', x: 144, y: 272, color: '#38bdf8', glyph: '🚢', assetPath: '/holomap/canal-eddy-fishing-dock.png' },
  { id: 'central-workshops-stove', shortLabel: 'Central Stove', x: 342, y: 184, color: '#f59e0b', glyph: '🔥', assetPath: '/holomap/central-workshops-stove.png' },
  { id: 'cypher-hacker-pantry', shortLabel: 'Cipher Uplink', x: 432, y: 82, color: '#22d3ee', glyph: '💻', assetPath: '/holomap/cypher-hacker-pantry.png' },
  { id: 'wolf-night-street', shortLabel: 'Night St Bourse', x: 448, y: 244, color: '#fbbf24', glyph: '🐺', assetPath: '/holomap/wolf-of-night-street-transparent.svg' },
  { id: 'xao-governance-senate', shortLabel: 'XAO Senate', x: 304, y: 288, color: '#34d399', glyph: '🏛️', assetPath: '/holomap/datas%20sauce%20packets%204%20tier.webp' },
  { id: 'adahall-maestro-studio', shortLabel: 'ADA Hall Studio', x: 598, y: 96, color: '#e879f9', glyph: '🎵', assetPath: '/holomap/mcity-nyx.jpeg' },
  { id: 'holomall-broadcast-stage', shortLabel: 'HoloMall Stage', x: 552, y: 192, color: '#ec4899', glyph: '🏆', assetPath: '/holomap/holomall-judge-broadcast-stage.png' },
  { id: 'battle-world-sgate', shortLabel: 'Battle World S-Gate', x: 632, y: 274, color: '#a855f7', glyph: '🛡️', assetPath: '/holomap/BWSG-teir-holo.jpeg' }
];

export default function OmniLoreBiblePage({ authUser, isFounder, onOpenGroundZero }) {
  const [feed, setFeed] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('ALL');
  const [showPublishBox, setShowPublishBox] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualSector, setManualSector] = useState('Sector 74-M // Entertainment District');
  const [manualSummary, setManualSummary] = useState('');
  const [publishing, setPublishing] = useState(false);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/lorebible/feed');
      const d = await r.json();
      if (d?.ok) setFeed(d);
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeed();
    const onRefresh = () => loadFeed();
    window.addEventListener('omni:lorebible-updated', onRefresh);
    return () => window.removeEventListener('omni:lorebible-updated', onRefresh);
  }, [loadFeed]);

  const handleFounderPublish = async (e) => {
    e.preventDefault();
    if (!manualTitle.trim() || !manualSummary.trim()) return;
    setPublishing(true);
    try {
      const tok = authUser && typeof authUser.getIdToken === 'function' ? await authUser.getIdToken() : '';
      const r = await fetch('/api/lorebible/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
        body: JSON.stringify({
          editionTag: '📖 FOUNDER DISPATCH',
          title: manualTitle,
          sector: manualSector,
          summary: manualSummary
        })
      });
      const d = await r.json();
      if (d?.ok) {
        setManualTitle('');
        setManualSummary('');
        setShowPublishBox(false);
        loadFeed();
      }
    } catch {} finally {
      setPublishing(false);
    }
  };

  const entries = Array.isArray(feed?.entries) ? feed.entries : [];
  const filteredEntries = entries.filter((en) => {
    if (filterType === 'ALL') return true;
    if (filterType === 'GROUND_ZERO') return en.entryType === 'GROUND_ZERO_ENLISTMENT';
    if (filterType === 'COOP') return en.entryType === 'COOP_CAMPAIGN_IGNITED';
    return en.entryType === 'LOREBIBLE_CHRONICLE_EDITION' || en.entryType === 'FOUNDER_LORE_CHRONICLE';
  });

  const { liveBlips, liveMovingCount, lastSyncedAt, refreshBlips } = useLiveHolomapBlips(true, 14000);
  const radarBlips = liveBlips.length > 0 ? liveBlips : (Array.isArray(feed?.radarBlips) ? feed.radarBlips : []);
  const worldAssets = Array.isArray(feed?.worldAssets) && feed.worldAssets.length > 0 ? feed.worldAssets : DEFAULT_WORLD_ASSETS;

  return (
    <div className="mx-auto max-w-[1640px] px-3 sm:px-6 py-5 font-mono space-y-5">
      <div className="rounded-2xl border-2 border-amber-400/70 bg-gradient-to-r from-[#130b29] via-[#071326] to-[#1e1208] p-5 shadow-[0_0_36px_rgba(245,158,11,0.22)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-fuchsia-400 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-slate-950">
                📖 PLG OMNICORP // CANON LOREBIBLE &amp; MOD ARCHIVE
              </span>
              <span className="rounded-md border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-black text-cyan-200">
                CIV SCALE: {feed?.civScale?.stage || '03 / 06'} • {feed?.civScale?.name || 'CHORUS • EMERGING'}
              </span>
              <span className="rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black text-emerald-200">
                🤖 DIGIWONKA GEMINI PLUG: {feed?.digiGeminiTelemetry?.totalGeminiRunsPlugged ?? 0} RUNS SYNCED
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white mt-2">
              Midnight City <span className="text-amber-300">LoreBible</span> — Highlights, Events, Ground Zero Blips &amp; Co-Op Chronicles
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-4xl">
              Every confirmed <strong>Ground Zero (Level 0)</strong> enlistment and <strong>Co-Op Story Weaver</strong> campaign automatically uploads its Game Mod Report to Firebase Storage, alerts <strong>DigiWonka</strong>, and inscribes its sector blip beside all Sector 74 Holomap landmarks below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenGroundZero && onOpenGroundZero('ground_zero')}
              className="rounded-xl border-2 border-cyan-300 bg-gradient-to-r from-cyan-500/35 via-purple-500/35 to-amber-500/35 px-4 py-2 text-xs font-black text-white shadow-[0_0_20px_rgba(34,211,238,0.35)] hover:brightness-110 cursor-pointer"
            >
              🎯 Start Ground Zero (Lv.0 Mod)
            </button>
            <button
              type="button"
              onClick={() => onOpenGroundZero && onOpenGroundZero('coop')}
              className="rounded-xl border border-fuchsia-400/80 bg-fuchsia-500/20 px-3.5 py-2 text-xs font-black text-fuchsia-100 hover:bg-fuchsia-500/35 cursor-pointer"
            >
              🤝 Co-Op Story Weaver
            </button>
            {isFounder && (
              <button
                type="button"
                onClick={() => setShowPublishBox((v) => !v)}
                className="rounded-xl border border-amber-400/80 bg-amber-500/20 px-3 py-2 text-xs font-black text-amber-200 hover:bg-amber-500/35 cursor-pointer"
              >
                ✍️ Publish Chronicle
              </button>
            )}
            <button
              type="button"
              onClick={loadFeed}
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-cyan-200 hover:border-cyan-400 cursor-pointer"
            >
              {loading ? 'Syncing...' : '↻ Refresh'}
            </button>
          </div>
        </div>

        {showPublishBox && isFounder && (
          <form onSubmit={handleFounderPublish} className="mt-4 rounded-xl border border-amber-400/40 bg-black/70 p-4 space-y-3">
            <div className="text-xs font-black text-amber-300 uppercase">Publish Canon LoreBible Dispatch</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Chronicle Headline..."
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={manualSector}
                onChange={(e) => setManualSector(e.target.value)}
                placeholder="Sector / Coordinates..."
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <textarea
              rows={3}
              value={manualSummary}
              onChange={(e) => setManualSummary(e.target.value)}
              placeholder="Highlights, events, faction lore, or quest milestones..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs text-white"
            />
            <button
              type="submit"
              disabled={publishing}
              className="rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-black text-slate-950 cursor-pointer"
            >
              {publishing ? 'Publishing...' : 'Append to Live LoreBible'}
            </button>
          </form>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-cyan-500/40 bg-[#06101d] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-cyan-300">
              🛰️ Sector 74 Holomap Assets &amp; Live Blips ({worldAssets.length + radarBlips.length})
            </span>
            <span className="text-[10px] text-emerald-300 font-bold">📡 {liveMovingCount} Live City GPS Moving {lastSyncedAt ? '• ' + lastSyncedAt : ''}</span>
          </div>

          <svg viewBox="0 0 740 360" className="w-full h-auto rounded-xl border border-cyan-500/25 bg-[#040914]">
            <g stroke="#22d3ee" strokeOpacity="0.12" strokeDasharray="4 6">
              {[60, 120, 180, 240, 300].map((y) => <line key={y} x1="15" y1={y} x2="725" y2={y} />)}
              {[120, 260, 400, 540, 660].map((x) => <line key={x} x1={x} y1="15" x2={x} y2="345" />)}
            </g>

            {/* All 9 Real Project Holomap Assets */}
            {worldAssets.map((lm) => (
              <g key={lm.id}>
                <clipPath id={`lb-clip-${lm.id}`}>
                  <circle cx={lm.x} cy={lm.y} r="15" />
                </clipPath>
                <circle cx={lm.x} cy={lm.y} r="17" fill="#071326" stroke={lm.color} strokeWidth="2" />
                <image
                  href={lm.assetPath}
                  x={lm.x - 15}
                  y={lm.y - 15}
                  width="30"
                  height="30"
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#lb-clip-${lm.id})`}
                />
                <text x={lm.x} y={lm.y + 28} textAnchor="middle" fill="#cbd5e1" fontSize="8.8" fontWeight="800">
                  {lm.glyph} {lm.shortLabel}
                </text>
              </g>
            ))}

            {/* Live City-Moving Player Blips & Static Lv.0 Blips (Smooth CSS SVG Glide!) */}
            {radarBlips.map((bl) => {
              const bx = Number(bl.coords?.x || 320);
              const by = Number(bl.coords?.y || 180);
              const isLive = Boolean(bl.liveSyncActive);
              const isTraveling = bl.cityStatus === 'traveling' || bl.cityStatus === 'moving';
              const col = isLive ? '#34d399' : bl.kind === 'COOP_STORY_MOD' ? '#e879f9' : (bl.accent || '#fde047');
              const badgeText = (isLive ? (isTraveling ? '✈️ ' : '📡 ') : '★ ') + bl.agentCallsign + (bl.cityCoords ? ' (' + bl.cityCoords.x + ',' + bl.cityCoords.y + ')' : '');
              return (
                <g
                  key={bl.blipId || bl.modId}
                  transform={'translate(' + bx + ', ' + by + ')'}
                  style={{ transition: 'transform 1.35s cubic-bezier(0.22, 1, 0.36, 1)' }}
                >
                  <circle cx="0" cy="0" r={isLive ? '24' : '19'} fill={col} fillOpacity={isLive ? '0.26' : '0.18'} stroke={isLive ? '#34d399' : '#fde047'} strokeWidth="1.8" strokeDasharray={isLive ? '5 3' : '3 3'} />
                  <circle cx="0" cy="0" r="7" fill={isLive ? '#34d399' : '#fde047'} stroke="#ffffff" strokeWidth="2.2" />
                  <rect x="-74" y="-33" width="148" height="15" rx="4" fill={isLive ? '#10b981' : '#fde047'} />
                  <text x="0" y="-22.5" textAnchor="middle" fill="#040812" fontSize="8.2" fontWeight="900">
                    {badgeText.slice(0, 26)}
                  </text>
                  {bl.citySpace && (
                    <text x="0" y="34" textAnchor="middle" fill="#a7f3d0" fontSize="8" fontWeight="800">
                      @{bl.citySpace}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          <div className="rounded-xl border border-slate-800 bg-black/60 p-3 text-[11px] text-slate-300 space-y-1">
            <div className="font-black text-amber-300">⚡ Scheduled Midnight City &amp; Nightforce Events Radar</div>
            <div>• <strong>Daily 4:00 PM / 5:00 PM EST:</strong> Pig Chase &amp; Tail the Pup Patrol (Shadow Pacer Ready)</div>
            <div>• <strong>Fri 8:30 PM EST:</strong> Friday NIGHT in Midnight City w/ Maestro Durante (Sector 74-M Live)</div>
            <div>• <strong>Sun 8:00 PM EST:</strong> MIDNIGHT, XRP &amp; MYSTERY! w/ IslandGhostStephanie (YT Live)</div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'ALL', label: `📚 All Chronicles (${entries.length})` },
              { id: 'EDITIONS', label: '📖 World Lore & Sweeps' },
              { id: 'GROUND_ZERO', label: '🎯 Ground Zero Enlistments' },
              { id: 'COOP', label: '🤝 Co-Op Squad Campaigns' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-black cursor-pointer transition ${
                  filterType === tab.id
                    ? 'border-amber-300 bg-amber-500/25 text-white'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="space-y-3 max-h-[760px] overflow-y-auto pr-1">
            {filteredEntries.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-cyan-500/30 bg-[#0a1224]/95 p-4 space-y-2.5 shadow-lg"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black text-amber-200">
                    {item.editionTag || item.entryType}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {item.sector} • {item.createdAtIso ? new Date(item.createdAtIso).toLocaleString() : 'Live'}
                  </span>
                </div>

                <h3 className="text-base font-black text-white">{item.title}</h3>
                <div className="text-xs text-cyan-300 font-bold">
                  Operative / Squad: <span className="text-white">{item.callsign}</span> ({item.handle}) • Mentor: <span className="text-fuchsia-300">{item.mentor}</span>
                </div>
                {Array.isArray(item.nearbyLandmarks) && item.nearbyLandmarks.length > 0 && (
                  <div className="text-[11px] text-amber-200">
                    📍 Surrounding Sector Assets: {item.nearbyLandmarks.join(' • ')}
                  </div>
                )}
                <p className="text-xs text-slate-200 leading-relaxed">{item.summary}</p>

                {Array.isArray(item.highlights) && item.highlights.length > 0 && (
                  <div className="rounded-xl border border-amber-400/25 bg-amber-950/20 p-3 space-y-1">
                    <div className="text-[10px] font-black uppercase text-amber-300">✨ Verified Community Highlights</div>
                    {item.highlights.map((h, i) => (
                      <div key={i} className="text-[11px] text-amber-100">• {h}</div>
                    ))}
                  </div>
                )}

                {Array.isArray(item.quests) && item.quests.length > 0 && (
                  <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/20 p-3 space-y-1">
                    <div className="text-[10px] font-black uppercase text-emerald-300">⚡ Active Quest &amp; Ascension Objectives</div>
                    {item.quests.map((q, i) => (
                      <div key={i} className="text-[11px] text-emerald-100">{i + 1}. {q}</div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10.5px] text-slate-400">
                  <span>🔒 Holo Icon Target: <strong className="text-amber-200">{item.holoIconTarget}</strong></span>
                  {item.storagePathLabel && (
                    <span className="text-cyan-300 truncate max-w-md" title={item.storagePathLabel}>
                      📦 Report: {item.storagePathLabel}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}