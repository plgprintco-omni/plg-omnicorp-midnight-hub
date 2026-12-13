import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { McityItemIcon } from '../utils/mcityItemIcons';

export default function OmniRoomAndWorldDeck({ user }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(false);
  const [stepSize, setStepSize] = useState(5);
  const [actionReceipt, setActionReceipt] = useState('Ready — click any tile, NPC (🐖 Pig / 🐕 Pup Patrol), workstation, resource node, or door.');
  const [speechText, setSpeechText] = useState('');
  const [selectedPeer, setSelectedPeer] = useState('');
  const [showPatrolBeacons, setShowPatrolBeacons] = useState(true);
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
        `✓ ${friendlyLabel || actionObj.kind} confirmed @ (${data.afterPos?.x ?? '--'}, ${data.afterPos?.y ?? '--'}) [Lease #${String(data.sessionId || '').slice(0, 8)}]`
      );
    } catch (err) {
      setActionReceipt(`✗ ${err.message}`);
    }
  };

  const spaceW = Math.max(40, Number(snapshot?.currentSpace?.width || snapshot?.navigationOptions?.currentSpace?.width || 140));
  const spaceH = Math.max(40, Number(snapshot?.currentSpace?.height || snapshot?.navigationOptions?.currentSpace?.height || 105));
  const agX = Number(snapshot?.agent?.position?.x ?? 50);
  const agY = Number(snapshot?.agent?.position?.y ?? 50);
  const curSpaceId = String(snapshot?.currentSpace?.id || 'central');
  const curSpaceName = snapshot?.currentSpace?.name || curSpaceId;

  // Live peers & NPCs in the room + Pig Chase & Pup Patrol NPC radar!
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

    // Always render Pig Chase & Pup Patrol NPC patrol radar markers on the 16-bit map when enabled
    // (shows LIVE SERVER NPC if active right now, or animated Patrol Route Beacon @ Central Plaza / Event Track!)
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

  // Same-space Areas / Landmarks & Interactive Room Objects / Nodes
  const roomLandmarks = useMemo(
    () => (Array.isArray(snapshot?.areas) ? snapshot.areas : []).filter((a) => a.sameSpace !== false),
    [snapshot]
  );

  const roomInteractiveNodes = useMemo(() => {
    const res = (Array.isArray(snapshot?.resources) ? snapshot.resources : []).filter(
      (r) => r.sameSpace !== false && r.state !== 'depleted'
    );
    // Group/dedupe by kind + areaId + nearest so operator sees every distinct interactive object in the room!
    const sorted = [...res].sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999));
    return sorted.slice(0, 36);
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
      {/* TOP ROOM STATUS & RECEIPT BAR */}
      <div className="rounded-2xl border border-emerald-500/40 bg-[#050c17] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
              🕹️ 16-BIT TACTICAL WORLD MAP &amp; FULL AGENT ROOM CONTROLLER
            </span>
            <span className="rounded border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
              SPACE: {curSpaceName} ({agX}, {agY}) • Map {spaceW}×{spaceH}
            </span>
            <span className="rounded border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
              {snapshot?.agent?.activeAction?.kind || snapshot?.agent?.status || 'IDLE'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-cyan-200/90">{actionReceipt}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-950/30 px-2.5 py-1 text-[11px] text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={showPatrolBeacons}
              onChange={(e) => setShowPatrolBeacons(e.target.checked)}
            />
            <span>🐖🐕 Show Pig &amp; Pup Patrol NPCs</span>
          </label>
          <button
            type="button"
            onClick={fetchRoomState}
            className="rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/35"
          >
            {loading ? '↻ Syncing...' : '↻ Refresh Room'}
          </button>
        </div>
      </div>

      {/* MAIN 2-COLUMN LAYOUT: 16-BIT INTERACTIVE MAP (LEFT 7 COLS) + ROOM CONTROLS (RIGHT 5 COLS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 16-BIT PIXEL TACTICAL MAP WITH NPCS (PIG CHASE, PUP PATROL, PEERS, NODES & LANDMARKS) */}
        <div className="lg:col-span-7 rounded-2xl border-2 border-cyan-500/45 bg-[#07111e] p-3 space-y-2.5 shadow-[0_0_35px_rgba(34,211,238,0.12)]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-emerald-300 font-bold">🟢 DIGIWONKA</span>
              <span className="text-pink-300 font-bold">🐖 PIG CHASE NPC</span>
              <span className="text-amber-300 font-bold">🐕 PUP PATROL NPC</span>
              <span className="text-cyan-300 font-bold">👤 PEERS ({roomAgents.length})</span>
              <span className="text-violet-300 font-bold">⚡ NODES ({roomInteractiveNodes.length})</span>
            </div>
            <span className="text-zinc-400">Click anywhere on map to walk there</span>
          </div>

          {/* 16-BIT RETRO GRID VIEWPORT */}
          <div
            onClick={handleCanvasMapClick}
            className="relative w-full h-[430px] rounded-xl border-2 border-zinc-700 overflow-hidden cursor-crosshair select-none"
            style={{
              backgroundColor: canExitBuilding ? '#121324' : '#0b1d19',
              backgroundImage:
                'linear-gradient(to right, rgba(56,189,248,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.08) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
              imageRendering: 'pixelated'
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
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded border border-cyan-400/40 bg-zinc-950/80 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200 hover:border-amber-300 hover:text-white z-10 whitespace-nowrap"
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
                  title={`${nd.name || nd.id} (${nx}, ${ny}) — Click to walk/interact`}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    dispatchRoomAction(
                      { kind: 'move_to', destination: { x: nx, y: ny }, x: nx, y: ny },
                      `Move to ${nd.name || nd.id} (${nx}, ${ny})`
                    );
                  }}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 h-3 w-3 rounded-sm border border-violet-300 bg-violet-500/70 hover:scale-150 transition z-10"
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
                    setSelectedPeer(p.name);
                    dispatchRoomAction(
                      { kind: 'move_to', destination: { x: p.x, y: p.y }, x: p.x, y: p.y },
                      `Approach peer ${p.name} (${p.x}, ${p.y})`
                    );
                  }}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-20 group"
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

          {/* QUICK NPC TAILING BAR */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 p-2.5 text-xs">
            <span className="text-[11px] font-bold text-amber-300">🎯 1-Click NPC Event Intercept:</span>
            <div className="flex flex-wrap gap-2">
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
                  className="rounded-lg border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-100 hover:bg-amber-500/35"
                >
                  {npc.emoji} Tail {npc.npcType === 'PIG_CHASE' ? 'Pig' : 'Pup Patrol'} ({npc.x},{npc.y})
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* FULL AGENT ROOM COMMAND CONSOLE (ALL OBJECTS, DOORS, STATIONS, GEAR & SOCIAL IN ROOM) */}
        <div className="lg:col-span-5 space-y-3">
          {/* 1. MOVEMENT D-PAD, DOORS & DISTRICT TRANSIT */}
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
            <div className="max-h-[145px] overflow-y-auto space-y-1.5 pr-1">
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
    </div>
  );
}