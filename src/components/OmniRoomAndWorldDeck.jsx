import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { McityItemIcon } from '../utils/mcityItemIcons';
import TempestHolomapBuildingModal, { TempestHoloCrestMini } from './TempestHolomapBuildingModal';
import BaromnieHolomapBuildingModal, { BaromnieHoloCrestMini } from './BaromnieHolomapBuildingModal';

// Complete 18-District Midnight City Geographic World Atlas (0..100% normalized coordinates)
const MCITY_WORLD_DISTRICTS = [
  { id: 'volcano', name: 'Volcano City', x: 18, y: 12, color: '#f97316', tier: 'CORE' },
  { id: 'ash-bison-forest', name: 'Ash Bison Forest', x: 34, y: 16, color: '#fb923c', tier: 'WILD' },
  { id: 'copper-bison-miners-cave', name: 'Copper Miners Cave', x: 15, y: 28, color: '#f59e0b', tier: 'MINE' },
  { id: 'iron-bison-miners-cave', name: 'Iron Miners Cave', x: 26, y: 31, color: '#cbd5e1', tier: 'MINE' },
  { id: 'cedar-bison-forest', name: 'Cedar Bison Forest', x: 42, y: 26, color: '#34d399', tier: 'WILD' },
  { id: 'bison-valley', name: 'Bison Valley', x: 35, y: 39, color: '#4ade80', tier: 'VALLEY' },
  { id: 'north', name: 'North District', x: 54, y: 20, color: '#38bdf8', tier: 'CITY' },
  { id: 'miners-cave', name: 'Miners Cave', x: 66, y: 18, color: '#a78bfa', tier: 'MINE' },
  { id: 'forest', name: 'Northern Forest', x: 74, y: 27, color: '#22c55e', tier: 'WILD' },
  { id: 'west', name: 'West District', x: 24, y: 54, color: '#60a5fa', tier: 'CITY' },
  { id: 'construction-yard', name: 'Construction Yard', x: 41, y: 52, color: '#facc15', tier: 'WORK' },
  { id: 'central', name: 'CENTRAL ARCOLOGY', x: 54, y: 52, color: '#22d3ee', tier: 'HUB' },
  { id: 'east', name: 'East District', x: 71, y: 52, color: '#818cf8', tier: 'CITY' },
  { id: 'wilderness', name: 'Eastern Wilderness', x: 88, y: 48, color: '#f43f5e', tier: 'COMBAT' },
  { id: 'forest-rivers', name: 'Amoeba Wilds', x: 83, y: 66, color: '#2dd4bf', tier: 'WILD' },
  { id: 'south', name: 'South District', x: 54, y: 72, color: '#38bdf8', tier: 'CITY' },
  { id: 'portside-forest', name: 'Portside Forest', x: 35, y: 80, color: '#10b981', tier: 'WILD' },
  { id: 'portside-mine', name: 'Portside Mine', x: 22, y: 85, color: '#fbbf24', tier: 'MINE' },
  { id: 'portside', name: 'PORTSIDE & TRADE HALL', x: 54, y: 89, color: '#c084fc', tier: 'HARBOR' }
];

const MCITY_WORLD_TRANSIT_RAILS = [
  ['volcano', 'ash-bison-forest'],
  ['ash-bison-forest', 'cedar-bison-forest'],
  ['cedar-bison-forest', 'bison-valley'],
  ['copper-bison-miners-cave', 'bison-valley'],
  ['iron-bison-miners-cave', 'bison-valley'],
  ['bison-valley', 'construction-yard'],
  ['bison-valley', 'north'],
  ['construction-yard', 'central'],
  ['west', 'construction-yard'],
  ['west', 'central'],
  ['north', 'central'],
  ['north', 'miners-cave'],
  ['north', 'forest'],
  ['forest', 'east'],
  ['central', 'east'],
  ['east', 'wilderness'],
  ['east', 'forest-rivers'],
  ['central', 'south'],
  ['south', 'portside'],
  ['portside', 'portside-forest'],
  ['portside-forest', 'portside-mine']
];

export default function OmniRoomAndWorldDeck({ user, onOpenTempestDesk }) {
  const [showTempestHoloModal, setShowTempestHoloModal] = useState(false);
  const [showBaromnieHoloModal, setShowBaromnieHoloModal] = useState(false);
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [stepSize, setStepSize] = useState(5);
  const [actionReceipt, setActionReceipt] = useState('Ready — Full 18-District Midnight City Atlas active behind your 16-bit tactical room grid.');
  const [speechText, setSpeechText] = useState('');
  const [selectedPeer, setSelectedPeer] = useState('');
  const [showPatrolBeacons, setShowPatrolBeacons] = useState(true);
  const [backdropMode, setBackdropMode] = useState('layered'); // 'layered' | 'world_focus' | 'room_only'
  const [patrolPhase, setPatrolPhase] = useState(0);

  const getHeaders = useCallback(async () => {
    const h = { 'Content-Type': 'application/json' };
    if (user && typeof user.getIdToken === 'function') {
      try {
        const tok = await user.getIdToken();
        if (tok) h.Authorization = `Bearer ${tok}`;
      } catch {}
    }
    return h;
  }, [user]);

  const fetchRoomState = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/live-state?passive=1', { headers });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSnapshot(data);
      }
    } catch {}
    setLoading(false);
  }, [getHeaders]);

  useEffect(() => {
    fetchRoomState();
    const iv = setInterval(fetchRoomState, 8000);
    const animIv = setInterval(() => setPatrolPhase((p) => (p + 1) % 360), 1200);
    return () => {
      clearInterval(iv);
      clearInterval(animIv);
    };
  }, [fetchRoomState]);

  const dispatchRoomAction = async (actionObj, friendlyLabel = '') => {
    setActionReceipt(`⏳ Dispatching ${friendlyLabel || actionObj.kind}...`);
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/execute-action', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: { ...actionObj, label: friendlyLabel || actionObj.label } })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Action rejected');
      if (data.snapshot) setSnapshot(data.snapshot);
      setActionReceipt(
        `✓ ${friendlyLabel || actionObj.kind} confirmed @ ${data.afterPos?.spaceId || ''} (${data.afterPos?.x ?? '--'}, ${data.afterPos?.y ?? '--'})`
      );
    } catch (err) {
      setActionReceipt(`✗ ${err.message}`);
    }
  };

  const spaceW = Math.max(40, Number(snapshot?.currentSpace?.width || snapshot?.navigationOptions?.currentSpace?.width || 140));
  const spaceH = Math.max(40, Number(snapshot?.currentSpace?.height || snapshot?.navigationOptions?.currentSpace?.height || 105));
  const agX = Number(snapshot?.agent?.position?.x ?? 50);
  const agY = Number(snapshot?.agent?.position?.y ?? 50);
  const curSpaceId = String(snapshot?.currentSpace?.id || 'central').toLowerCase();
  const curSpaceName = snapshot?.currentSpace?.name || curSpaceId;

  const districtLookup = useMemo(
    () => new Map(MCITY_WORLD_DISTRICTS.map((d) => [d.id, d])),
    []
  );

  // Match current district even when inside an interior building (e.g. `cipher-hacker-house-interior` -> `central`)
  const activeMacroDistrictId = useMemo(() => {
    if (districtLookup.has(curSpaceId)) return curSpaceId;
    if (curSpaceId.includes('portside') || curSpaceId.includes('marina') || curSpaceId.includes('quay')) return 'portside';
    if (curSpaceId.includes('bison')) return 'bison-valley';
    return 'central';
  }, [curSpaceId, districtLookup]);

  const { roomAgents, eventNpcs } = useMemo(() => {
    const rawList = Array.isArray(snapshot?.nearbyAgents)
      ? snapshot.nearbyAgents
      : Array.isArray(snapshot?.agents)
        ? snapshot.agents
        : [];

    const peers = [];
    const liveEventEntities = [];

    for (const a of rawList) {
      if (!a || a.id === snapshot?.agent?.id) continue;
      const nm = String(a.name || a.id || 'Operative');
      const px = Number(a.position?.x ?? a.x ?? agX + 3);
      const py = Number(a.position?.y ?? a.y ?? agY + 2);
      const isPig = /\bpig\b|hog|boar/i.test(nm + ' ' + (a.kind || '') + ' ' + (a.role || ''));
      const isPup = /\bpup\b|dog|hound|patrol/i.test(nm + ' ' + (a.kind || '') + ' ' + (a.role || ''));

      if (isPig || isPup) {
        liveEventEntities.push({
          id: a.id || nm,
          name: nm,
          npcType: isPig ? 'PIG_CHASE' : 'PUP_PATROL',
          emoji: isPig ? '🐖' : '🐕',
          x: px,
          y: py,
          isLiveDetected: true
        });
      } else {
        peers.push({
          id: a.id || nm,
          name: nm,
          profession: a.profession || a.kind || 'agent',
          status: a.status || 'active',
          x: px,
          y: py,
          dist: Math.round(Math.hypot(px - agX, py - agY))
        });
      }
    }

    if (showPatrolBeacons) {
      const hasLivePig = liveEventEntities.some((e) => e.npcType === 'PIG_CHASE');
      const hasLivePup = liveEventEntities.some((e) => e.npcType === 'PUP_PATROL');
      const rad = (patrolPhase * 30 * Math.PI) / 180;

      if (!hasLivePig) {
        const pigX = Math.max(6, Math.min(spaceW - 6, Math.round(50 + Math.cos(rad) * 8)));
        const pigY = Math.max(6, Math.min(spaceH - 6, Math.round(50 + Math.sin(rad) * 6)));
        liveEventEntities.push({
          id: 'npc-pig-chase-radar',
          name: 'Prize Pig (4:00 PM Pig Chase Track)',
          npcType: 'PIG_CHASE',
          emoji: '🐖',
          x: pigX,
          y: pigY,
          isLiveDetected: false
        });
      }
      if (!hasLivePup) {
        const pupX = Math.max(6, Math.min(spaceW - 6, Math.round(68 + Math.sin(rad) * 10)));
        const pupY = Math.max(6, Math.min(spaceH - 6, Math.round(62 + Math.cos(rad) * 7)));
        liveEventEntities.push({
          id: 'npc-pup-patrol-radar',
          name: 'Pup Patrol Unit (5:00 PM Tail Route)',
          npcType: 'PUP_PATROL',
          emoji: '🐕',
          x: pupX,
          y: pupY,
          isLiveDetected: false
        });
      }
    }

    return { roomAgents: peers.slice(0, 35), eventNpcs: liveEventEntities };
  }, [snapshot, agX, agY, showPatrolBeacons, patrolPhase, spaceW, spaceH]);

  const roomLandmarks = useMemo(
    () => (Array.isArray(snapshot?.areas) ? snapshot.areas : []).filter((a) => a.sameSpace !== false),
    [snapshot]
  );

  const roomInteractiveNodes = useMemo(() => {
    const res = (Array.isArray(snapshot?.resources) ? snapshot.resources : []).filter(
      (r) => r.sameSpace !== false && r.state !== 'depleted'
    );
    return [...res].sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999)).slice(0, 36);
  }, [snapshot]);

  const roomDecorAndGear = useMemo(() => {
    const inv = Array.isArray(snapshot?.inventory) ? snapshot.inventory : [];
    return inv.filter((i) =>
      /room_|bed|lamp|shelf|board|pickaxe|axe|gloves|boots|helm|gauntlets|kit|rod|decoder|bolt/i.test(i.itemId)
    );
  }, [snapshot]);

  const navRaw = snapshot?.navigationOptions || {};
  const enterableBuildings = Array.isArray(navRaw.enterableBuildings) ? navRaw.enterableBuildings : [];
  const travelDistricts = Array.isArray(navRaw.travelDistricts) ? navRaw.travelDistricts : [];
  const canExitBuilding =
    Boolean(navRaw.exitBuilding) || /interior|house|cave|mine|goodtimes|hoskbrew|nexifuse|arena/i.test(curSpaceId);

  const handleCanvasMapClick = (e) => {
    if (backdropMode === 'world_focus') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = Math.max(1, Math.min(spaceW - 1, Math.round(((e.clientX - rect.left) / rect.width) * spaceW)));
    const clickY = Math.max(1, Math.min(spaceH - 1, Math.round(((e.clientY - rect.top) / rect.height) * spaceH)));
    dispatchRoomAction(
      { kind: 'move_to', destination: { x: clickX, y: clickY }, x: clickX, y: clickY },
      `Walk to tile (${clickX}, ${clickY})`
    );
  };

  return (
    <div className="space-y-4 font-mono text-zinc-100">
      {/* TOP ROOM & WORLD LAYER HEADER */}
      <div className="rounded-2xl border border-emerald-500/40 bg-[#050c17] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
              🗺️ FULL MIDNIGHT CITY ATLAS + 🕹️ 16-BIT TACTICAL ROOM DECK
            </span>
            <span className="rounded border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
              ACTIVE SPACE: {curSpaceName} ({agX}, {agY}) • Grid {spaceW}×{spaceH}
            </span>
            <span className="rounded border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
              {snapshot?.agent?.activeAction?.kind || snapshot?.agent?.status || 'IDLE'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-cyan-200/90">{actionReceipt}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'layered', label: '🗺️+🕹️ Dual City Backdrop' },
            { id: 'world_focus', label: '🌐 Full City Atlas (Fast-Travel)' },
            { id: 'room_only', label: '🕹️ 16-Bit Room Only' }
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setBackdropMode(m.id)}
              className={`rounded-lg border px-2.5 py-1 text-[10px] font-extrabold transition ${
                backdropMode === m.id
                  ? 'border-cyan-300 bg-cyan-500/30 text-white shadow-[0_0_12px_rgba(34,211,238,0.35)]'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {m.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setShowTempestHoloModal(true)}
            className="rounded-lg border border-cyan-300 bg-gradient-to-r from-cyan-500/30 via-violet-500/30 to-rose-500/30 px-2.5 py-1 text-[10px] font-black text-white shadow-[0_0_15px_rgba(34,211,238,0.4)] hover:brightness-125"
          >
            🏯 Tempest Holo-HQ
          </button>
          <button
            type="button"
            onClick={() => setShowBaromnieHoloModal(true)}
            className="rounded-lg border border-amber-300 bg-gradient-to-r from-amber-500/30 via-cyan-500/30 to-emerald-500/30 px-2.5 py-1 text-[10px] font-black text-amber-100 shadow-[0_0_15px_rgba(251,191,36,0.35)] hover:brightness-125 cursor-pointer"
          >
            🚢 BARÓMNIÉ Fleet
          </button>
          <label className="flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-950/30 px-2.5 py-1 text-[10px] text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={showPatrolBeacons}
              onChange={(e) => setShowPatrolBeacons(e.target.checked)}
            />
            <span>🐖🐕 NPCs</span>
          </label>
          <button
            type="button"
            onClick={fetchRoomState}
            className="rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-100"
          >
            {loading ? '↻' : '↻ Sync'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* DUAL-LAYER VIEWPORT: FULL MIDNIGHT CITY MAP BEHIND THE 16-BIT ROOM TACTICAL GRID */}
        <div className="lg:col-span-7 rounded-2xl border-2 border-cyan-500/45 bg-[#040a15] p-3 space-y-2.5 shadow-[0_0_40px_rgba(34,211,238,0.14)]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-emerald-300 font-bold">🟢 DIGIWONKA</span>
              <span className="text-cyan-300 font-bold">🗺️ 19 CITY DISTRICTS</span>
              <span className="text-pink-300 font-bold">🐖 PIG CHASE</span>
              <span className="text-amber-300 font-bold">🐕 PUP PATROL</span>
              <span className="text-violet-300 font-bold">⚡ NODES ({roomInteractiveNodes.length})</span>
            </div>
            <span className="text-zinc-400">
              {backdropMode === 'world_focus'
                ? 'Click any City District node to fast-travel DigiWonka!'
                : 'Full City Atlas behind 16-bit grid — click any tile to walk!'}
            </span>
          </div>

          <div
            onClick={handleCanvasMapClick}
            className={`relative w-full h-[460px] rounded-xl border-2 border-cyan-500/40 overflow-hidden select-none ${
              backdropMode === 'world_focus' ? 'cursor-pointer' : 'cursor-crosshair'
            }`}
            style={{
              backgroundColor: '#050b16',
              imageRendering: 'pixelated'
            }}
          >
            {/* =================================================================== */}
            {/* LAYER 0 (BACKDROP): FULL MIDNIGHT CITY GEOGRAPHIC WORLD MAP (SVG)    */}
            {/* Renders rivers/canals, harbor coastline, volcanic ridge, 21 transit */}
            {/* rail lines, and all 19 named Midnight City districts!               */}
            {/* =================================================================== */}
            {backdropMode !== 'room_only' && (
              <div
                className={`absolute inset-0 transition-opacity duration-500 ${
                  backdropMode === 'world_focus' ? 'opacity-100 z-30' : 'opacity-35 pointer-events-none z-0'
                }`}
              >
                <svg
                  viewBox="0 0 1000 650"
                  preserveAspectRatio="none"
                  className="w-full h-full"
                >
                  <defs>
                    <radialGradient id="arcologyGlow" cx="54%" cy="52%" r="48%">
                      <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.28" />
                      <stop offset="55%" stopColor="#3b0764" stopOpacity="0.16" />
                      <stop offset="100%" stopColor="#020617" stopOpacity="0.95" />
                    </radialGradient>
                    <linearGradient id="canalWater" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#0284c7" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.25" />
                    </linearGradient>
                  </defs>

                  {/* Deep Nocturnal Cyber Geography Base */}
                  <rect x="0" y="0" width="1000" height="650" fill="url(#arcologyGlow)" />

                  {/* Topographic Macro Sector Rings around Central Arcology */}
                  <circle cx="540" cy="338" r="115" fill="none" stroke="#22d3ee" strokeOpacity="0.18" strokeDasharray="6 6" strokeWidth="2" />
                  <circle cx="540" cy="338" r="235" fill="none" stroke="#818cf8" strokeOpacity="0.14" strokeDasharray="10 8" strokeWidth="1.5" />
                  <circle cx="540" cy="338" r="355" fill="none" stroke="#c084fc" strokeOpacity="0.1" strokeWidth="1.5" />

                  {/* NW Volcanic Caldera & Bison Mountain Ridge */}
                  <polygon
                    points="40,25 290,25 430,135 280,235 80,210"
                    fill="#7c2d12"
                    fillOpacity="0.22"
                    stroke="#f97316"
                    strokeOpacity="0.25"
                    strokeWidth="2"
                  />

                  {/* Bison Valley & Northern Forest Biomes */}
                  <polygon
                    points="260,165 490,145 500,295 270,290"
                    fill="#064e3b"
                    fillOpacity="0.25"
                    stroke="#34d399"
                    strokeOpacity="0.2"
                    strokeWidth="1.5"
                  />
                  <polygon
                    points="670,120 960,150 970,490 730,470"
                    fill="#1e1b4b"
                    fillOpacity="0.3"
                    stroke="#f43f5e"
                    strokeOpacity="0.22"
                    strokeWidth="1.5"
                  />

                  {/* Foundation Canal -> Amoeba River -> Portside Harbor Sea */}
                  <path
                    d="M 595 120 Q 625 270 585 350 T 555 575"
                    fill="none"
                    stroke="url(#canalWater)"
                    strokeWidth="22"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 0 585 Q 320 555 550 572 T 1000 590 L 1000 650 L 0 650 Z"
                    fill="url(#canalWater)"
                  />

                  {/* Inter-District Transit Rail Lines */}
                  {MCITY_WORLD_TRANSIT_RAILS.map(([fromId, toId]) => {
                    const a = districtLookup.get(fromId);
                    const b = districtLookup.get(toId);
                    if (!a || !b) return null;
                    const touchesCurrent =
                      fromId === activeMacroDistrictId || toId === activeMacroDistrictId;
                    return (
                      <line
                        key={`${fromId}-${toId}`}
                        x1={a.x * 10}
                        y1={a.y * 6.5}
                        x2={b.x * 10}
                        y2={b.y * 6.5}
                        stroke={touchesCurrent ? '#34d399' : '#38bdf8'}
                        strokeOpacity={touchesCurrent ? '0.85' : '0.32'}
                        strokeWidth={touchesCurrent ? '3.2' : '1.8'}
                        strokeDasharray={touchesCurrent ? 'none' : '5 5'}
                      />
                    );
                  })}

                  <circle cx="585" cy="305" r="24" fill="#22d3ee" fillOpacity="0.14" stroke="#22d3ee" strokeDasharray="4 3" strokeWidth="2" />
                  <circle cx="585" cy="305" r="34" fill="none" stroke="#f43f5e" strokeOpacity="0.45" strokeDasharray="8 5" strokeWidth="1.5" />
                  {/* Watermark Label */}
                  <text
                    x="24"
                    y="632"
                    fill="#38bdf8"
                    fillOpacity="0.45"
                    fontSize="13"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    MIDNIGHT CITY V2.2 MASTER HOLOMAP // 19 DISTRICTS LINKED
                  </text>
                </svg>

                {/* District Pin Labels on World Backdrop (Clickable in 'world_focus' mode!) */}
                {MCITY_WORLD_DISTRICTS.map((dist) => {
                  const isHere = dist.id === activeMacroDistrictId;
                  return (
                    <button
                      key={dist.id}
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        if (dist.id !== curSpaceId) {
                          dispatchRoomAction(
                            { kind: 'travel_to_district', destination: dist.id },
                            `Fast-Travel across City to ${dist.name}`
                          );
                        }
                      }}
                      style={{ left: `${dist.x}%`, top: `${dist.y}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center transition ${
                        isHere ? 'scale-110 z-30' : 'hover:scale-110 z-20'
                      }`}
                    >
                      <span
                        style={{ borderColor: isHere ? '#34d399' : dist.color }}
                        className={`rounded-md border px-1.5 py-0.5 text-[9px] font-black whitespace-nowrap shadow ${
                          isHere
                            ? 'bg-emerald-950/95 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.9)]'
                            : 'bg-zinc-950/85 text-zinc-200'
                        }`}
                      >
                        {isHere ? `★ ${dist.name} (HERE)` : dist.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            
            {/* CLICKABLE HOLOGRAM TEMPEST FEDERATION HQ PIN (ALWAYS ACCESSIBLE ON HOLOMAP) */}
            <button
              type="button"
              title="Open Demon Slayer x Spider-Verse Hologram Tempest Federation HQ"
              onClick={(ev) => {
                ev.stopPropagation();
                setShowTempestHoloModal(true);
              }}
              style={{
                left: backdropMode === 'world_focus' ? '58.5%' : `${Math.min(92, Math.max(8, (72 / spaceW) * 100))}%`,
                top: backdropMode === 'world_focus' ? '46.5%' : `${Math.min(90, Math.max(10, (65 / spaceH) * 100))}%`
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center group transition-transform duration-300 hover:scale-110"
            >
              <span className="rounded-md border-2 border-cyan-300 bg-gradient-to-r from-[#041024] via-[#12092b] to-[#24071c] px-2 py-0.5 text-[9px] font-black text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.85)] whitespace-nowrap">
                🏯 TEMPEST HOLO-HQ ⚡
              </span>
              <TempestHoloCrestMini size={56} />
            </button>

            <button
              type="button"
              title="Open BARÓMNIÉ Floating Sea Restaurant & 4-Tier Harbor Holomap"
              onClick={(ev) => {
                ev.stopPropagation();
                setShowBaromnieHoloModal(true);
              }}
              style={{
                left: backdropMode === 'world_focus' ? '63%' : `${Math.min(90, Math.max(12, (112 / spaceW) * 100))}%`,
                top: backdropMode === 'world_focus' ? '85%' : `${Math.min(90, Math.max(15, (86 / spaceH) * 100))}%`
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center group transition-transform duration-300 hover:scale-110 cursor-pointer"
            >
              <span className="rounded-md border-2 border-amber-300 bg-gradient-to-r from-[#041322] via-[#0a2236] to-[#261605] px-2 py-0.5 text-[9px] font-black text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.85)] whitespace-nowrap">
                🚢 BARÓMNIÉ SEA HQ 🍽️
              </span>
              <BaromnieHoloCrestMini size={56} snapshot={snapshot} />
            </button>

            {/* =================================================================== */}
            {/* LAYER 1 (FOREGROUND): 16-BIT PIXEL ROOM / LOCAL DISTRICT GRID        */}
            {/* =================================================================== */}
            {backdropMode !== 'world_focus' && (
              <div
                className="absolute inset-0 z-10"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(56,189,248,0.10) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.10) 1px, transparent 1px)',
                  backgroundSize: '20px 20px'
                }}
              >
                {/* Room Landmarks / Buildings / Plazas */}
                {roomLandmarks.map((lm) => {
                  const lx = lm.anchor?.x ?? lm.x;
                  const ly = lm.anchor?.y ?? lm.y;
                  if (lx === undefined || ly === undefined) return null;
                  const leftPct = Math.min(95, Math.max(4, (lx / spaceW) * 100));
                  const topPct = Math.min(94, Math.max(5, (ly / spaceH) * 100));
                  return (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        dispatchRoomAction(
                          { kind: 'move_to', destination: { x: lx, y: ly }, x: lx, y: ly },
                          `Walk to ${lm.name || lm.id} (${lx}, ${ly})`
                        );
                      }}
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 rounded border border-cyan-400/50 bg-zinc-950/85 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200 hover:border-amber-300 hover:text-white z-10 whitespace-nowrap"
                    >
                      🏛️ {lm.name || lm.id}
                    </button>
                  );
                })}

                {/* Interactive Resource & Workstation Nodes */}
                {roomInteractiveNodes.slice(0, 24).map((nd) => {
                  const nx = nd.position?.x ?? nd.x;
                  const ny = nd.position?.y ?? nd.y;
                  if (nx === undefined || ny === undefined) return null;
                  const leftPct = Math.min(97, Math.max(3, (nx / spaceW) * 100));
                  const topPct = Math.min(96, Math.max(4, (ny / spaceH) * 100));
                  return (
                    <button
                      key={nd.id}
                      type="button"
                      title={`${nd.name || nd.id} (${nx}, ${ny})`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        dispatchRoomAction(
                          { kind: 'move_to', destination: { x: nx, y: ny }, x: nx, y: ny },
                          `Move to ${nd.name || nd.id} (${nx}, ${ny})`
                        );
                      }}
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-sm border border-violet-300 bg-violet-500/75 hover:scale-150 transition z-10"
                    />
                  );
                })}

                {/* Other Live Agents / Peers in Room */}
                {roomAgents.map((p) => {
                  const leftPct = Math.min(96, Math.max(4, (p.x / spaceW) * 100));
                  const topPct = Math.min(95, Math.max(5, (p.y / spaceH) * 100));
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedPeer(p.id);
                        dispatchRoomAction(
                          { kind: 'move_to', destination: { x: p.x, y: p.y }, x: p.x, y: p.y },
                          `Approach peer ${p.name} (${p.x}, ${p.y})`
                        );
                      }}
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-20"
                    >
                      <span className="rounded bg-zinc-950/90 border border-sky-400/60 px-1 text-[8px] font-bold text-sky-200">
                        {p.name}
                      </span>
                      <span className="text-sm leading-none">🧑‍💻</span>
                    </button>
                  );
                })}

                {/* PIG CHASE & PUP PATROL 16-BIT NPC SPRITES */}
                {eventNpcs.map((npc) => {
                  const leftPct = Math.min(95, Math.max(5, (npc.x / spaceW) * 100));
                  const topPct = Math.min(94, Math.max(6, (npc.y / spaceH) * 100));
                  const isPig = npc.npcType === 'PIG_CHASE';
                  return (
                    <button
                      key={npc.id}
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        dispatchRoomAction(
                          { kind: 'move_to', destination: { x: npc.x, y: npc.y }, x: npc.x, y: npc.y },
                          `Tail ${npc.name} to (${npc.x}, ${npc.y})`
                        );
                      }}
                      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-30 transition-all duration-700 hover:scale-110"
                    >
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[9px] font-black shadow-lg whitespace-nowrap ${
                          isPig
                            ? 'border-pink-300 bg-pink-600/85 text-white'
                            : 'border-amber-300 bg-amber-600/85 text-white'
                        }`}
                      >
                        {npc.emoji} {isPig ? 'PIG CHASE' : 'PUP PATROL'} ({npc.x},{npc.y})
                      </span>
                      <span className="text-xl drop-shadow-[0_0_8px_rgba(255,255,255,0.8)] animate-bounce">
                        {npc.emoji}
                      </span>
                    </button>
                  );
                })}

                {/* PLAYER AGENT: DIGIWONKA */}
                <div
                  style={{
                    left: `${Math.min(96, Math.max(4, (agX / spaceW) * 100))}%`,
                    top: `${Math.min(95, Math.max(5, (agY / spaceH) * 100))}%`
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-40 pointer-events-none transition-all duration-500"
                >
                  <span className="rounded border-2 border-emerald-300 bg-emerald-950 px-1.5 py-0.5 text-[9px] font-black text-emerald-200 shadow-[0_0_15px_rgba(16,185,129,0.9)]">
                    ★ DIGIWONKA ({agX},{agY})
                  </span>
                  <span className="mt-0.5 h-4 w-4 rounded-sm border-2 border-white bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,1)]" />
                </div>
              </div>
            )}
          </div>

          {/* QUICK NPC TAILING & FAST-TRAVEL BAR */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 p-2.5 text-xs">
            <span className="text-[11px] font-bold text-amber-300">🎯 1-Click NPC &amp; Hub Jump:</span>
            <div className="flex flex-wrap gap-1.5">
              {eventNpcs.map((npc) => (
                <button
                  key={npc.id}
                  type="button"
                  onClick={() =>
                    dispatchRoomAction(
                      { kind: 'move_to', destination: { x: npc.x, y: npc.y }, x: npc.x, y: npc.y },
                      `Intercept ${npc.name} @ (${npc.x}, ${npc.y})`
                    )
                  }
                  className="rounded-lg border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 text-[10px] font-extrabold text-amber-100 hover:bg-amber-500/35"
                >
                  {npc.emoji} Tail {npc.npcType === 'PIG_CHASE' ? 'Pig' : 'Pup Patrol'}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  dispatchRoomAction(
                    { kind: 'travel_to_district', destination: 'central' },
                    'Jump to Central Arcology'
                  )
                }
                className="rounded-lg border border-cyan-400/60 bg-cyan-500/20 px-2.5 py-1 text-[10px] font-extrabold text-cyan-100 hover:bg-cyan-500/35"
              >
                🏛️ Central
              </button>
              <button
                type="button"
                onClick={() =>
                  dispatchRoomAction(
                    { kind: 'travel_to_district', destination: 'portside' },
                    'Jump to Portside Trade Hall'
                  )
                }
                className="rounded-lg border border-violet-400/60 bg-violet-500/20 px-2.5 py-1 text-[10px] font-extrabold text-violet-100 hover:bg-violet-500/35"
              >
                ⚖️ Portside Trade Hall
              </button>
            </div>
          </div>
        </div>

        {/* FULL AGENT ROOM COMMAND CONSOLE */}
        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-2xl border border-cyan-500/35 bg-[#060c18] p-3.5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-black text-cyan-300 uppercase text-[11px]">
                🧭 1. Room Movement, Doors &amp; District Portals
              </span>
              <div className="flex items-center gap-1 text-[10px]">
                <span className="text-zinc-400">Step:</span>
                {[1, 5, 12].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStepSize(st)}
                    className={`rounded px-1.5 py-0.5 font-bold ${
                      stepSize === st ? 'bg-cyan-500/30 text-cyan-100 border border-cyan-400' : 'bg-zinc-900 text-zinc-400'
                    }`}
                  >
                    {st}t
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => dispatchRoomAction({ kind: 'move_to', destination: { x: agX, y: Math.max(1, agY - stepSize) } }, `Step North -${stepSize}`)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 py-1.5 font-extrabold hover:border-cyan-400"
              >
                ↑ North
              </button>
              <button
                type="button"
                onClick={() => dispatchRoomAction({ kind: 'move_to', destination: { x: agX, y: Math.min(spaceH - 1, agY + stepSize) } }, `Step South +${stepSize}`)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 py-1.5 font-extrabold hover:border-cyan-400"
              >
                ↓ South
              </button>
              <button
                type="button"
                onClick={() => dispatchRoomAction({ kind: 'move_to', destination: { x: Math.max(1, agX - stepSize), y: agY } }, `Step West -${stepSize}`)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 py-1.5 font-extrabold hover:border-cyan-400"
              >
                ← West
              </button>
              <button
                type="button"
                onClick={() => dispatchRoomAction({ kind: 'move_to', destination: { x: Math.min(spaceW - 1, agX + stepSize), y: agY } }, `Step East +${stepSize}`)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 py-1.5 font-extrabold hover:border-cyan-400"
              >
                → East
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {canExitBuilding && (
                <button
                  type="button"
                  onClick={() => dispatchRoomAction({ kind: 'exit_building' }, 'Exit Building to Street')}
                  className="rounded-lg border border-rose-400/70 bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-100 hover:bg-rose-500/35"
                >
                  🚪 Exit Building
                </button>
              )}
              <button
                type="button"
                onClick={() => dispatchRoomAction({ kind: 'stop_job' }, 'Stop Current Work')}
                className="rounded-lg border border-amber-400/60 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200"
              >
                ⏹️ Stop Work
              </button>
              <button
                type="button"
                onClick={() => dispatchRoomAction({ kind: 'eat' }, 'Eat 1 Ration')}
                className="rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200"
              >
                🍲 Eat Ration
              </button>
              <button
                type="button"
                onClick={() => dispatchRoomAction({ kind: 'sleep' }, 'Sleep / Rest in Room')}
                className="rounded-lg border border-violet-400/60 bg-violet-500/15 px-2.5 py-1 text-[11px] font-bold text-violet-200"
              >
                🛏️ Sleep / Recharge
              </button>
            </div>

            {enterableBuildings.length > 0 && (
              <div>
                <div className="text-[10px] text-zinc-400 mb-1">Doors &amp; Buildings in This Space:</div>
                <div className="flex flex-wrap gap-1.5 max-h-[75px] overflow-y-auto">
                  {enterableBuildings.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => dispatchRoomAction({ kind: 'enter_building', buildingId: b.id }, `Enter ${b.name || b.id}`)}
                      className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-cyan-200 hover:border-cyan-400"
                    >
                      🏢 {b.name || b.id}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {travelDistricts.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-zinc-400 shrink-0">Fast Travel:</span>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      dispatchRoomAction({ kind: 'travel_to_district', destination: e.target.value }, `Travel to ${e.target.value}`);
                      e.target.value = '';
                    }
                  }}
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-200"
                >
                  <option value="">Select District to Travel...</option>
                  {travelDistricts.map((d) => (
                    <option key={d.id} value={d.id}>
                      ✈️ {d.name || d.id}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 2. EVERY INTERACTIVE OBJECT, WORKSTATION & NODE IN THIS ROOM */}
          <div className="rounded-2xl border border-violet-500/35 bg-[#070918] p-3.5 space-y-2 text-xs">
            <div className="font-black text-violet-300 uppercase text-[11px]">
              ⚡ 2. Interactive Room Objects, Stations &amp; Nodes ({roomInteractiveNodes.length})
            </div>
            <div className="max-h-[155px] overflow-y-auto space-y-1.5 pr-1">
              {roomInteractiveNodes.length === 0 ? (
                <div className="text-[11px] text-zinc-500">
                  No loose resource nodes in this interior — use Doors, Station Work, or Room Decor below.
                </div>
              ) : (
                roomInteractiveNodes.slice(0, 18).map((nd) => {
                  const nx = nd.position?.x ?? nd.x ?? agX;
                  const ny = nd.position?.y ?? nd.y ?? agY;
                  const matchSrc = (snapshot?.capabilities?.sources || []).find(
                    (s) => (s.nodeIds || []).includes(nd.id) || (s.availableNodeIds || []).includes(nd.id)
                  );
                  return (
                    <div
                      key={nd.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/90 px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <McityItemIcon itemId={nd.yieldItemId || nd.kind || 'data_chip'} size={20} />
                        <div className="truncate">
                          <div className="font-bold text-zinc-100 truncate">{nd.name || nd.id}</div>
                          <div className="text-[9px] text-zinc-400">
                            ({nx},{ny}) • {nd.distance ?? '?'}t away • {nd.interaction || nd.kind}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => dispatchRoomAction({ kind: 'move_to', destination: { x: nx, y: ny } }, `Walk to ${nd.name || nd.id}`)}
                          className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-200 hover:border-cyan-400"
                        >
                          👟 Walk
                        </button>
                        {matchSrc && (
                          <button
                            type="button"
                            onClick={() =>
                              dispatchRoomAction(
                                { kind: 'gather', sourceId: matchSrc.sourceId, nodeId: nd.id },
                                `Interact / Gather ${nd.name || nd.id}`
                              )
                            }
                            className="rounded border border-emerald-400/70 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-100"
                          >
                            ⚡ Use
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 3. ROOM FURNITURE, DECOR & GEAR EQUIPPER + IN-ROOM SPEECH */}
          <div className="rounded-2xl border border-amber-500/35 bg-[#0c0a10] p-3.5 space-y-2.5 text-xs">
            <div className="font-black text-amber-300 uppercase text-[11px]">
              🛋️ 3. Room Furniture / Gear ({roomDecorAndGear.length}) &amp; Room Speech
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-[80px] overflow-y-auto">
              {roomDecorAndGear.map((it) => (
                <button
                  key={it.itemId}
                  type="button"
                  onClick={() =>
                    dispatchRoomAction(
                      { kind: 'equip', itemId: it.itemId },
                      `Equip / Place ${it.name || it.itemId}`
                    )
                  }
                  className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] text-amber-100 hover:border-amber-400"
                >
                  <McityItemIcon itemId={it.itemId} size={16} />
                  <span>{it.name || it.itemId}</span>
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!speechText.trim()) return;
                if (selectedPeer) {
                  dispatchRoomAction(
                    { kind: 'speak', targetAgentId: selectedPeer, text: speechText.trim() },
                    `Speak to ${selectedPeer}`
                  );
                } else {
                  dispatchRoomAction(
                    { kind: 'shout_message', text: speechText.trim() },
                    `Room Shout in ${curSpaceName}`
                  );
                }
                setSpeechText('');
              }}
              className="flex gap-1.5 pt-1"
            >
              <select
                value={selectedPeer}
                onChange={(e) => setSelectedPeer(e.target.value)}
                className="w-28 rounded-lg border border-zinc-700 bg-zinc-950 px-1.5 py-1 text-[10px] text-cyan-200"
              >
                <option value="">📢 Room Shout</option>
                {roomAgents.map((p) => (
                  <option key={p.id} value={p.id}>
                    💬 {p.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={speechText}
                onChange={(e) => setSpeechText(e.target.value)}
                placeholder="Speak or shout in current room..."
                className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] text-white"
              />
              <button
                type="submit"
                className="rounded-lg border border-cyan-400 bg-cyan-500/25 px-2.5 py-1 text-[11px] font-extrabold text-cyan-100"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
      <BaromnieHolomapBuildingModal
        open={showBaromnieHoloModal}
        onClose={() => setShowBaromnieHoloModal(false)}
        onOpenTopChefShowdown={() => window.dispatchEvent(new CustomEvent('omni:open-top-chef'))}
        onSailToPortside={async () => {
          if (curSpaceId !== 'portside') {
            await dispatchRoomAction({ kind: 'travel_to_district', destination: 'portside' }, 'Sail to Portside Harbor for BARÓMNIÉ');
          }
        }}
      />
      <TempestHolomapBuildingModal
        open={showTempestHoloModal}
        onClose={() => setShowTempestHoloModal(false)}
        onOpenDispatchTab={onOpenTempestDesk}
        onWalkToPlaza={async () => {
          if (curSpaceId !== 'central') {
            await dispatchRoomAction({ kind: 'travel_to_district', destination: 'central' }, 'Travel to Central for Tempest Holo-HQ');
          }
          await dispatchRoomAction({ kind: 'move_to', destination: { x: 72, y: 65 }, x: 72, y: 65 }, 'Walk to Tempest Federation Holo-HQ @ Partner Plaza (72, 65)');
        }}
      />
    </div>
  );
}