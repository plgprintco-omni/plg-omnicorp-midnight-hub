import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';

const PRESET_SPACES = [
  { id: 'auto', label: '📍 Follow Agent Live Room' },
  { id: 'cipher-hacker-house-interior', label: '💻 Cipher Hacker House' },
  { id: 'central', label: '🏙️ Central Plaza' },
  { id: 'trade-hall', label: '⚖️ Trade Hall' },
  { id: 'engineering-workshop', label: '⚙️ Engineering Workshop' },
  { id: 'forge-interior', label: '🔨 City Forge' }
];

export default function MidnightCitySandboxScreen({
  snapshot,
  onExecuteAction,
  defaultOpen = false
}) {
  const [windowMode, setWindowMode] = useState(defaultOpen ? 'popup' : 'closed');
  const [minimized, setMinimized] = useState(false);
  const [screenEngine, setScreenEngine] = useState('webview');
  const [spaceOverride, setSpaceOverride] = useState('auto');
  const [crtScanlines, setCrtScanlines] = useState(true);
  const [zoomPct, setZoomPct] = useState(100);
  const [iframeKey, setIframeKey] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [hoveredEntity, setHoveredEntity] = useState(null);

  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragState = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });
  const monitorContainerRef = useRef(null);
  const canvasRef = useRef(null);

  const agent = snapshot?.agent || {
    id: 'user-agent-6rkqlez4ugh1csq',
    name: 'DigiWonka',
    profession: 'hacker',
    status: 'working',
    position: { spaceId: 'cipher-hacker-house-interior', x: 134, y: 44 }
  };

  const liveSpaceId =
    snapshot?.currentSpace?.id ||
    agent?.position?.spaceId ||
    'cipher-hacker-house-interior';
  const liveSpaceName = snapshot?.currentSpace?.name || liveSpaceId;
  const activeSpaceId = spaceOverride === 'auto' ? liveSpaceId : spaceOverride;

  const targetCityUrl = useMemo(() => {
    const encSpace = encodeURIComponent(activeSpaceId);
    const encAgent = encodeURIComponent(agent.id || 'user-agent-6rkqlez4ugh1csq');
    return `https://www.midnight.city/spaces/${encSpace}?agent=${encAgent}`;
  }, [activeSpaceId, agent.id]);

  const handleHeaderMouseDown = (e) => {
    if (windowMode !== 'popup' || e.target.closest('button, select, input, a')) return;
    dragState.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y
    };
  };

  useEffect(() => {
    const onMove = (e) => {
      if (!dragState.current.active) return;
      const dx = e.clientX - dragState.current.startX;
      const dy = e.clientY - dragState.current.startY;
      setOffset({
        x: Math.max(-20, Math.min(window.innerWidth - 360, dragState.current.origX + dx)),
        y: Math.max(-window.innerHeight + 220, Math.min(40, dragState.current.origY + dy))
      });
    };
    const onUp = () => {
      dragState.current.active = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const toggleFullScreen = useCallback(async () => {
    if (windowMode === 'fullscreen') {
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {}
      }
      setWindowMode('popup');
    } else {
      setMinimized(false);
      setWindowMode('fullscreen');
    }
  }, [windowMode]);

  const triggerNativeBrowserFullscreen = async () => {
    if (!monitorContainerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await monitorContainerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {}
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && windowMode === 'fullscreen') {
        setWindowMode('popup');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [windowMode]);

  useEffect(() => {
    const onOpenMonitor = (ev) => {
      const requestedMode = ev?.detail?.mode || 'popup';
      setMinimized(false);
      setWindowMode((prev) =>
        prev === requestedMode && !ev?.detail?.forceOpen ? 'closed' : requestedMode
      );
    };
    window.addEventListener('omni:open-city-monitor', onOpenMonitor);
    return () => window.removeEventListener('omni:open-city-monitor', onOpenMonitor);
  }, []);

  useEffect(() => {
    if (windowMode === 'closed' || minimized) return undefined;
    if (screenEngine !== 'radar' && screenEngine !== 'split') return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let animFrame;
    let pulseTick = 0;

    const ax = Number(agent?.position?.x ?? 80);
    const ay = Number(agent?.position?.y ?? 45);
    const nearby = Array.isArray(snapshot?.nearbyAgents) ? snapshot.nearbyAgents : [];
    const areas = Array.isArray(snapshot?.areas) ? snapshot.areas : [];

    const renderFrame = () => {
      pulseTick += 0.06;
      const w = canvas.width;
      const h = canvas.height;

      ctx.fillStyle = '#040811';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(16, 185, 129, 0.11)';
      ctx.lineWidth = 1;
      const gridStep = 28;
      for (let gx = 0; gx < w; gx += gridStep) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);

      [48, 96, 150].forEach((rad, idx) => {
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.strokeStyle =
          idx === 0 ? 'rgba(34, 211, 238, 0.28)' : 'rgba(16, 185, 129, 0.14)';
        ctx.stroke();
      });

      areas.slice(0, 10).forEach((ar, idx) => {
        const angle = (idx / Math.max(1, Math.min(10, areas.length))) * Math.PI * 2 - 0.6;
        const dist = 108 + (idx % 2) * 26;
        const nx = Math.round(cx + Math.cos(angle) * dist);
        const ny = Math.round(cy + Math.sin(angle) * dist * 0.72);

        ctx.fillStyle = 'rgba(14, 116, 144, 0.28)';
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
        ctx.fillRect(nx - 26, ny - 11, 52, 22);
        ctx.strokeRect(nx - 26, ny - 11, 52, 22);

        ctx.fillStyle = '#a5f3fc';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        const label = String(ar.name || ar.id || 'Station').slice(0, 12);
        ctx.fillText(label, nx, ny + 3);
      });

      nearby.slice(0, 16).forEach((na, idx) => {
        const hash = String(na.id || idx)
          .split('')
          .reduce((a, c) => a + c.charCodeAt(0), 0);
        const angle = ((hash % 360) * Math.PI) / 180;
        const pxDist = Math.min(155, Math.max(36, Number(na.distance ?? 6) * 14));
        const px = Math.round(cx + Math.cos(angle) * pxDist);
        const py = Math.round(cy + Math.sin(angle) * pxDist * 0.75);

        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fillStyle = na.canSpeak ? '#fbbf24' : '#a855f7';
        ctx.fill();

        ctx.fillStyle = '#fef3c7';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(na.name || 'Peer').slice(0, 12), px, py - 10);
      });

      const pulseRadius = 13 + Math.sin(pulseTick) * 4;
      ctx.beginPath();
      ctx.arc(cx, cy, pulseRadius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
      ctx.strokeStyle = '#ecfdf5';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${agent.name} (${ax}, ${ay})`, cx, cy - 15);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`SPACE // ${liveSpaceName.toUpperCase()}`, 12, 18);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px monospace';
      ctx.fillText(
        `STATUS: ${(agent.isPerformingJob ? 'WORKING' : agent.status || 'IDLE').toUpperCase()}  |  PEERS: ${nearby.length}  |  TICK: #${Number(snapshot?.tick || 0).toLocaleString()}`,
        12,
        33
      );

      animFrame = requestAnimationFrame(renderFrame);
    };

    renderFrame();
    return () => cancelAnimationFrame(animFrame);
  }, [windowMode, minimized, screenEngine, snapshot, agent, liveSpaceName]);

  const handleRadarCanvasClick = (e) => {
    if (typeof onExecuteAction !== 'function' || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const relX = Math.round((clickX - rect.width / 2) / 10);
    const relY = Math.round((clickY - rect.height / 2) / 10);
    const baseX = Number(agent?.position?.x ?? 50);
    const baseY = Number(agent?.position?.y ?? 50);
    const targetX = Math.max(1, baseX + relX);
    const targetY = Math.max(1, baseY + relY);

    onExecuteAction({
      kind: 'move_to',
      x: targetX,
      y: targetY,
      label: `Radar Move -> (${targetX}, ${targetY})`
    });
  };

  if (windowMode === 'closed') {
    return (
      <button
        type="button"
        onClick={() => {
          setMinimized(false);
          setWindowMode('popup');
        }}
        className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-full border-2 border-cyan-400/80 bg-[#050b14]/95 px-4 py-2.5 font-mono text-xs font-extrabold text-cyan-200 shadow-[0_0_28px_rgba(34,211,238,0.32)] backdrop-blur-md hover:border-emerald-300 hover:text-white transition"
      >
        <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 animate-pulse" />
        <span>🖥️ CITY SCREEN</span>
        <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] text-emerald-300 border border-zinc-700">
          {liveSpaceName}
        </span>
      </button>
    );
  }

  if (windowMode === 'popup' && minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-full border-2 border-cyan-400/80 bg-[#050b14]/95 px-4 py-2.5 font-mono text-xs font-extrabold text-cyan-200 shadow-[0_0_28px_rgba(34,211,238,0.35)] backdrop-blur-md hover:border-emerald-300 transition"
      >
        <span>🖥️ RESTORE CITY MONITOR</span>
        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-200">
          {liveSpaceName} ({agent?.position?.x ?? '--'},{agent?.position?.y ?? '--'})
        </span>
      </button>
    );
  }

  const monitorShell = (
    <div
      ref={monitorContainerRef}
      className={`flex flex-col bg-[#04070e] text-zinc-100 font-mono border-2 border-cyan-400/65 shadow-[0_18px_70px_rgba(0,0,0,0.92),0_0_40px_rgba(34,211,238,0.22)] overflow-hidden ${
        windowMode === 'fullscreen'
          ? 'fixed inset-0 z-[70] rounded-none w-screen h-screen'
          : windowMode === 'docked'
            ? 'my-4 rounded-2xl w-full h-[580px]'
            : 'w-[94vw] sm:w-[560px] lg:w-[660px] h-[460px] sm:h-[510px] rounded-2xl'
      }`}
    >
      <div
        onMouseDown={handleHeaderMouseDown}
        className={`flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/35 bg-gradient-to-r from-[#06121d] via-[#0b1829] to-[#06121d] px-3.5 py-2 ${
          windowMode === 'popup' ? 'cursor-move select-none' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <div className="truncate ml-1">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-200 flex items-center gap-1.5">
              <span>🖥️ OMNI-DECK VIRTUAL CRT // MIDNIGHT.CITY</span>
              <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.2 text-[9px] text-emerald-200">
                SANDBOXED
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCrtScanlines((v) => !v)}
            className={`rounded border px-2 py-0.5 text-[9px] font-bold transition ${
              crtScanlines
                ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                : 'border-zinc-700 bg-zinc-900 text-zinc-400'
            }`}
          >
            CRT
          </button>

          <button
            type="button"
            onClick={() => setWindowMode(windowMode === 'docked' ? 'popup' : 'docked')}
            className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-200 hover:border-cyan-400"
          >
            {windowMode === 'docked' ? '❐ Float' : '📌 Dock'}
          </button>

          <button
            type="button"
            onClick={toggleFullScreen}
            className={`rounded border px-2.5 py-0.5 text-[10px] font-extrabold transition ${
              windowMode === 'fullscreen'
                ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                : 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/35'
            }`}
          >
            {windowMode === 'fullscreen' ? '↙ EXIT FULLSCREEN' : '⛶ FULL SCREEN'}
          </button>

          {windowMode === 'fullscreen' && (
            <button
              type="button"
              onClick={triggerNativeBrowserFullscreen}
              className="rounded border border-cyan-400/60 bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-100"
            >
              🖥️ OS MAX
            </button>
          )}

          {windowMode === 'popup' && (
            <button
              type="button"
              onClick={() => setMinimized(true)}
              className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-zinc-300 hover:border-amber-400"
            >
              —
            </button>
          )}

          <button
            type="button"
            onClick={() => setWindowMode('closed')}
            className="rounded border border-rose-500/50 bg-rose-950/40 px-2 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-zinc-800 bg-[#070b14] px-3 py-1.5 text-[10px]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setScreenEngine('webview')}
            className={`rounded px-2 py-1 font-bold transition ${
              screenEngine === 'webview'
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/70'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
            }`}
          >
            🌐 Live City WebView
          </button>
          <button
            type="button"
            onClick={() => setScreenEngine('radar')}
            className={`rounded px-2 py-1 font-bold transition ${
              screenEngine === 'radar'
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/70'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
            }`}
          >
            🗺️ Tactical Radar Screen
          </button>
          <button
            type="button"
            onClick={() => setScreenEngine('split')}
            className={`rounded px-2 py-1 font-bold transition ${
              screenEngine === 'split'
                ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/70'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
            }`}
          >
            🖥️ Dual Split
          </button>
        </div>

        <div className="flex flex-1 min-w-[200px] items-center gap-1.5">
          <select
            value={spaceOverride}
            onChange={(e) => {
              setSpaceOverride(e.target.value);
              setIframeLoaded(false);
            }}
            className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] text-cyan-200 font-semibold"
          >
            {PRESET_SPACES.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.label}
              </option>
            ))}
          </select>

          <div className="hidden sm:flex flex-1 items-center truncate rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[10px] text-zinc-400">
            <span className="text-emerald-400 mr-1.5">🔒</span>
            <span className="truncate">{targetCityUrl}</span>
          </div>

          <select
            value={zoomPct}
            onChange={(e) => setZoomPct(Number(e.target.value))}
            className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1 text-[10px] text-zinc-300"
          >
            <option value={75}>75%</option>
            <option value={85}>85%</option>
            <option value={100}>100%</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setIframeLoaded(false);
              setIframeKey((k) => k + 1);
            }}
            className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200 hover:border-cyan-400"
          >
            ↻
          </button>
        </div>
      </div>

      <div className="relative flex-1 bg-black overflow-hidden grid grid-cols-12">
        {(screenEngine === 'webview' || screenEngine === 'split') && (
          <div
            className={`${
              screenEngine === 'split'
                ? 'col-span-12 lg:col-span-7 border-r border-zinc-800'
                : 'col-span-12'
            } relative w-full h-full bg-[#03050a] overflow-hidden`}
          >
            {!iframeLoaded && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#040812]/90 text-center p-4 space-y-2 pointer-events-none">
                <div className="h-7 w-7 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
                <div className="text-xs font-bold text-cyan-300">
                  BOOTING SANDBOXED MIDNIGHT CITY VIEWPORT...
                </div>
                <div className="text-[10px] text-zinc-400 max-w-sm">
                  If cross-origin headers block embedded frames, switch to{' '}
                  <span className="text-emerald-300 font-bold">🗺️ Tactical Radar Screen</span>{' '}
                  above for zero-CORS live room rendering!
                </div>
              </div>
            )}

            <div
              className="w-full h-full origin-top-left"
              style={
                zoomPct !== 100
                  ? {
                      width: `${(100 / zoomPct) * 100}%`,
                      height: `${(100 / zoomPct) * 100}%`,
                      transform: `scale(${zoomPct / 100})`
                    }
                  : undefined
              }
            >
              <iframe
                key={`${iframeKey}-${targetCityUrl}`}
                src={targetCityUrl}
                title="Midnight City Built-In Sandbox Screen"
                onLoad={() => setIframeLoaded(true)}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
                allow="fullscreen; clipboard-read; clipboard-write; autoplay"
                className="w-full h-full border-0 bg-[#03050a]"
              />
            </div>
          </div>
        )}

        {(screenEngine === 'radar' || screenEngine === 'split') && (
          <div
            className={`${
              screenEngine === 'split' ? 'col-span-12 lg:col-span-5' : 'col-span-12'
            } relative flex flex-col w-full h-full bg-[#040811]`}
          >
            <div className="relative flex-1 min-h-[220px]">
              <canvas
                ref={canvasRef}
                width={560}
                height={340}
                onClick={handleRadarCanvasClick}
                className="w-full h-full object-cover cursor-crosshair"
              />
              <div className="absolute bottom-2 left-2 rounded bg-zinc-950/85 border border-emerald-500/35 px-2 py-1 text-[9px] text-emerald-300 pointer-events-none">
                🎯 Click map grid to move {agent.name} · Yellow = Speakable Peer · Cyan = Workstation
              </div>
            </div>

            <div className="border-t border-zinc-800 bg-[#060a13] p-2.5 space-y-2 text-[10px]">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onExecuteAction &&
                      onExecuteAction({
                        kind: agent.isPerformingJob ? 'stop_job' : 'perform_job',
                        label: agent.isPerformingJob ? 'Stop Work' : 'Perform Work'
                      })
                    }
                    className="rounded border border-cyan-400/60 bg-cyan-500/20 px-2.5 py-1 font-bold text-cyan-100 hover:bg-cyan-500/35"
                  >
                    {agent.isPerformingJob ? '⏹ Stop Job' : '⚒️ Work Here'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onExecuteAction &&
                      onExecuteAction({ kind: 'eat', label: 'Monitor Eat Ration' })
                    }
                    className="rounded border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 font-bold text-amber-200"
                  >
                    🍜 Eat
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onExecuteAction &&
                      onExecuteAction({ kind: 'exit_building', label: 'Exit Building' })
                    }
                    className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-300"
                  >
                    🚪 Exit Door
                  </button>
                </div>

                <span className="text-zinc-400">
                  Coords:{' '}
                  <strong className="text-emerald-300">
                    ({agent?.position?.x ?? '--'}, {agent?.position?.y ?? '--'})
                  </strong>
                </span>
              </div>

              {(snapshot?.nearbyAgents || []).length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  <span className="text-zinc-500 shrink-0">Room Peers:</span>
                  {snapshot.nearbyAgents.slice(0, 8).map((na) => (
                    <button
                      key={na.id}
                      type="button"
                      onMouseEnter={() => setHoveredEntity(na)}
                      onMouseLeave={() => setHoveredEntity(null)}
                      onClick={() =>
                        onExecuteAction &&
                        onExecuteAction({
                          kind: 'speak',
                          targetAgentId: na.id,
                          text: `Yo ${na.name} — checking in from the OMNIcorp desk! Need any crafted supplies or bolts?`,
                          label: `Greet ${na.name}`
                        })
                      }
                      className="shrink-0 rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[9px] text-amber-200 hover:border-amber-400"
                    >
                      💬 {na.name}
                    </button>
                  ))}
                </div>
              )}
              {hoveredEntity && (
                <div className="text-[9px] text-cyan-300">
                  Peer: {hoveredEntity.name} ({hoveredEntity.profession}) — Click to greet
                </div>
              )}
            </div>
          </div>
        )}

        {crtScanlines && (
          <div
            className="pointer-events-none absolute inset-0 z-20 opacity-20"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(0,0,0,0.55) 0px, rgba(0,0,0,0.55) 1px, transparent 1px, transparent 3px)'
            }}
          />
        )}
      </div>

      <div className="flex items-center justify-between border-t border-zinc-800 bg-[#050811] px-3 py-1.5 text-[10px] text-zinc-400">
        <div className="flex items-center gap-2 truncate">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="truncate">
            ACTIVE ROOM: <strong className="text-cyan-300">{liveSpaceName}</strong> · AGENT:{' '}
            <strong className="text-emerald-300">{agent.name}</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={() =>
            window.open(
              targetCityUrl,
              'MidnightCityCompanionPopup',
              'width=1180,height=820,menubar=no,toolbar=no,location=no,status=no'
            )
          }
          className="text-cyan-300 hover:text-white underline shrink-0"
        >
          Pop Auth Companion Window ⧉
        </button>
      </div>
    </div>
  );

  if (windowMode === 'docked' || windowMode === 'fullscreen') {
    return monitorShell;
  }

  return (
    <div
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`
      }}
      className="fixed bottom-4 left-4 z-50"
    >
      {monitorShell}
    </div>
  );
}