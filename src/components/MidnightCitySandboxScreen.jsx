import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';

export default function MidnightCitySandboxScreen({
  snapshot,
  onExecuteAction,
  defaultOpen = false
}) {
  // 'closed' | 'popup' | 'docked' | 'fullscreen'
  const [windowMode, setWindowMode] = useState(defaultOpen ? 'popup' : 'closed');
  const [minimized, setMinimized] = useState(false);

  // Default to 'world2d' so it renders live immediately with ZERO CSP refused-to-connect errors!
  // Modes: 'world2d' | 'tabstream' | 'split'
  const [screenEngine, setScreenEngine] = useState('world2d');
  const [crtScanlines, setCrtScanlines] = useState(true);
  const [hoveredEntity, setHoveredEntity] = useState(null);
  const [streamActive, setStreamActive] = useState(false);
  const [streamError, setStreamError] = useState('');

  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragState = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });
  const monitorContainerRef = useRef(null);
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const mediaStreamRef = useRef(null);

  const agent = snapshot?.agent || {
    id: 'user-agent-6rkqlez4ugh1csq',
    name: 'DigiWonka',
    profession: 'hacker',
    status: 'working',
    isPerformingJob: true,
    position: { spaceId: 'cipher-hacker-house-interior', x: 134, y: 44 }
  };

  const liveSpaceId =
    snapshot?.currentSpace?.id ||
    agent?.position?.spaceId ||
    'cipher-hacker-house-interior';
  const liveSpaceName = snapshot?.currentSpace?.name || liveSpaceId;

  const targetCityUrl = useMemo(() => {
    const encSpace = encodeURIComponent(liveSpaceId);
    return `https://www.midnight.city/spaces/${encSpace}`;
  }, [liveSpaceId]);

  // Stop tab capture cleanly if unmounted
  const stopLiveTabMirror = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamActive(false);
  }, []);

  useEffect(() => () => stopLiveTabMirror(), [stopLiveTabMirror]);

  // Attach MediaStream to <video> whenever tabstream/split renders
  useEffect(() => {
    if (videoRef.current && mediaStreamRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [screenEngine, streamActive, windowMode, minimized]);

  // Bypass CSP `frame-ancestors` legally & natively by mirroring the user's open Midnight.City browser tab at 60 FPS!
  const startLiveTabMirror = async () => {
    setStreamError('');
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw new Error('Screen/Tab capture is not supported in this browser.');
      }
      stopLiveTabMirror();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 30, max: 60 }
        },
        audio: false
      });
      mediaStreamRef.current = stream;
      setStreamActive(true);
      if (screenEngine === 'world2d') {
        setScreenEngine('tabstream');
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setStreamActive(false);
        mediaStreamRef.current = null;
      });
    } catch (err) {
      setStreamError(
        err?.name === 'NotAllowedError'
          ? 'Tab mirror cancelled — select your open "Midnight City" Chrome tab when prompted.'
          : err.message || 'Could not start tab stream.'
      );
    }
  };

  // Dragging logic for floating popup monitor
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

  // ===========================================================================
  // 16-BIT PIXEL CYBER-ROOM WORLD CANVAS (Zero-CSP Live Observer Renderer)
  // ===========================================================================
  useEffect(() => {
    if (windowMode === 'closed' || minimized) return undefined;
    if (screenEngine !== 'world2d' && screenEngine !== 'split') return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let animFrame;
    let frameTick = 0;

    const ax = Number(agent?.position?.x ?? 134);
    const ay = Number(agent?.position?.y ?? 44);
    const isWorking = Boolean(agent?.isPerformingJob || snapshot?.activeWork);
    const nearby = Array.isArray(snapshot?.nearbyAgents) ? snapshot.nearbyAgents : [];
    const areas = Array.isArray(snapshot?.areas) ? snapshot.areas : [];
    const latestEvent = snapshot?.recentEvents?.[0];

    const isInterior = String(liveSpaceId).includes('interior') || String(liveSpaceId).includes('house') || String(liveSpaceId).includes('workshop');

    const drawPixelSprite = (x, y, bodyColor, visorColor, label, subLabel, bobOffset = 0, workingSpark = false) => {
      const py = Math.round(y + bobOffset);
      const px = Math.round(x);

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.ellipse(px, y + 13, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // 16-bit Pixel Character Body & Hood/Helmet
      ctx.fillStyle = bodyColor;
      ctx.fillRect(px - 6, py - 8, 12, 14);
      ctx.fillRect(px - 5, py - 14, 10, 7);
      // Legs
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px - 5, py + 6, 4, 6);
      ctx.fillRect(px + 1, py + 6, 4, 6);
      // Cyber Visor
      ctx.fillStyle = visorColor;
      ctx.fillRect(px - 3, py - 11, 7, 3);

      // Animated work terminal data sparks when working!
      if (workingSpark) {
        for (let s = 0; s < 3; s++) {
          const sx = px + Math.cos(frameTick * 2.2 + s * 2.1) * 14;
          const sy = py - 8 + Math.sin(frameTick * 3 + s * 1.7) * 8;
          ctx.fillStyle = s % 2 === 0 ? '#22d3ee' : '#34d399';
          ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
        }
      }

      // Nameplate Tag
      ctx.font = 'bold 10px monospace';
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(5, 10, 20, 0.86)';
      ctx.fillRect(Math.round(px - tw / 2), py - 28, Math.round(tw), 13);
      ctx.strokeStyle = visorColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(px - tw / 2), py - 28, Math.round(tw), 13);

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.fillText(label, px, py - 18);

      if (subLabel) {
        ctx.fillStyle = visorColor;
        ctx.font = '9px monospace';
        ctx.fillText(subLabel, px, py + 23);
      }
    };

    const renderWorld = () => {
      frameTick += 0.05;
      const w = canvas.width;
      const h = canvas.height;

      // 1. Cyber Room Floor Tile Pattern
      ctx.fillStyle = isInterior ? '#070d1a' : '#050b12';
      ctx.fillRect(0, 0, w, h);

      const tile = 28;
      for (let ty = 42; ty < h; ty += tile) {
        for (let tx = 0; tx < w; tx += tile) {
          const checker = ((tx / tile + ty / tile) | 0) % 2 === 0;
          ctx.fillStyle = isInterior
            ? checker
              ? '#0a1324'
              : '#08101e'
            : checker
              ? '#071219'
              : '#050d14';
          ctx.fillRect(tx, ty, tile - 1, tile - 1);
        }
      }

      // 2. Interior Cyber Neon Wall Header & Server Racks
      ctx.fillStyle = '#0d192b';
      ctx.fillRect(0, 0, w, 44);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 44);
      ctx.lineTo(w, 44);
      ctx.stroke();

      // Blinking server rack LEDs along top wall
      for (let rx = 24; rx < w - 30; rx += 56) {
        ctx.fillStyle = '#060a13';
        ctx.fillRect(rx, 8, 34, 30);
        ctx.strokeStyle = 'rgba(34,211,238,0.35)';
        ctx.strokeRect(rx, 8, 34, 30);
        for (let row = 0; row < 3; row++) {
          const blink = Math.sin(frameTick * 3 + rx + row) > 0;
          ctx.fillStyle = blink ? '#10b981' : '#0891b2';
          ctx.fillRect(rx + 5, 13 + row * 8, 6, 3);
          ctx.fillStyle = !blink ? '#f59e0b' : '#1e293b';
          ctx.fillRect(rx + 15, 13 + row * 8, 12, 3);
        }
      }

      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2) + 14;

      // 3. Draw Room Workstations / Terminals / Doors
      const stationList =
        areas.length > 0
          ? areas.slice(0, 8)
          : [
              { id: 'crypto_terminal', name: 'Crypto Terminal' },
              { id: 'cipher_bench', name: 'Cipher Bench' },
              { id: 'api_console', name: 'Room Terminal' },
              { id: 'exit_door', name: 'Street Exit' }
            ];

      stationList.forEach((ar, idx) => {
        const angle = (idx / stationList.length) * Math.PI * 2 - 0.55;
        const rx = Math.round(cx + Math.cos(angle) * 145);
        const ry = Math.round(cy + Math.sin(angle) * 92);

        // Desk / Workstation pixel block
        ctx.fillStyle = '#0c1f2e';
        ctx.fillRect(rx - 30, ry - 13, 60, 24);
        ctx.strokeStyle = idx === 0 && isWorking ? '#10b981' : '#22d3ee';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx - 30, ry - 13, 60, 24);

        // Glowing monitor bar on workstation
        ctx.fillStyle = idx === 0 && isWorking ? '#34d399' : '#38bdf8';
        ctx.fillRect(rx - 18, ry - 9, 36, 4);

        ctx.fillStyle = '#cffafe';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(ar.name || ar.id || 'Station').slice(0, 14), rx, ry + 6);
      });

      // If DigiWonka is actively working, draw a glowing cyber-link beam to primary workstation
      if (isWorking) {
        const tx = Math.round(cx + Math.cos(-0.55) * 145);
        const ty = Math.round(cy + Math.sin(-0.55) * 92);
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -frameTick * 12;
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 4);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();
      }

      // 4. Draw Nearby Peer Agents in the Room
      nearby.slice(0, 14).forEach((na, idx) => {
        const seed = String(na.id || idx)
          .split('')
          .reduce((a, c) => a + c.charCodeAt(0), 0);
        const angle = ((seed % 360) * Math.PI) / 180;
        const distPx = Math.min(185, Math.max(48, Number(na.distance ?? 5) * 15));
        const px = cx + Math.cos(angle) * distPx;
        const py = Math.max(72, Math.min(h - 34, cy + Math.sin(angle) * distPx * 0.68));
        const bob = Math.sin(frameTick * 1.8 + idx) * 1.5;

        drawPixelSprite(
          px,
          py,
          na.canSpeak ? '#78350f' : '#3b0764',
          na.canSpeak ? '#fbbf24' : '#e879f9',
          String(na.name || 'Peer').slice(0, 13),
          na.profession || '',
          bob,
          na.status === 'working'
        );
      });

      // 5. Draw Principal Agent (DigiWonka)
      const selfBob = isWorking ? Math.sin(frameTick * 4) * 1.5 : Math.sin(frameTick * 1.5) * 1.2;
      drawPixelSprite(
        cx,
        cy,
        '#065f46',
        '#34d399',
        `${agent.name} [${ax},${ay}]`,
        isWorking ? '⚒️ WORKING' : (agent.status || 'ONLINE').toUpperCase(),
        selfBob,
        isWorking
      );

      // 6. Top HUD Overlay Bar
      ctx.fillStyle = 'rgba(4, 8, 17, 0.82)';
      ctx.fillRect(8, 50, 295, 36);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
      ctx.strokeRect(8, 50, 295, 36);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`📍 ${liveSpaceName.toUpperCase()}`, 15, 64);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '9px monospace';
      ctx.fillText(
        `Tick #${Number(snapshot?.tick || 0).toLocaleString()} · Peers: ${nearby.length} · Hunger: ${Number(snapshot?.needs?.hunger?.value ?? snapshot?.needs?.hunger ?? 0)}%`,
        15,
        78
      );

      if (latestEvent) {
        const evTxt =
          typeof latestEvent === 'string'
            ? latestEvent
            : latestEvent.summary || latestEvent.type || latestEvent.kind || '';
        if (evTxt) {
          ctx.fillStyle = 'rgba(4, 8, 17, 0.85)';
          ctx.fillRect(8, h - 26, w - 16, 18);
          ctx.fillStyle = '#38bdf8';
          ctx.font = '9px monospace';
          ctx.fillText(`⚡ LATEST EVENT: ${String(evTxt).slice(0, 74)}`, 14, h - 14);
        }
      }

      animFrame = requestAnimationFrame(renderWorld);
    };

    renderWorld();
    return () => cancelAnimationFrame(animFrame);
  }, [windowMode, minimized, screenEngine, snapshot, agent, liveSpaceId, liveSpaceName]);

  
  const stepAgentByDelta = (dx, dy, dirLabel) => {
    if (typeof onExecuteAction !== 'function') return;
    const baseX = Number(agent?.position?.x ?? 89);
    const baseY = Number(agent?.position?.y ?? 38);
    const nx = Math.max(1, baseX + dx);
    const ny = Math.max(1, baseY + dy);
    onExecuteAction({
      kind: 'move_to',
      destination: { x: nx, y: ny },
      x: nx,
      y: ny,
      label: `Step ${dirLabel} -> (${nx}, ${ny})`
    });
  };

  const handleWorldCanvasClick = (e) => {
    if (typeof onExecuteAction !== 'function' || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const relX = Math.round((clickX - rect.width / 2) / 10);
    const relY = Math.round((clickY - rect.height / 2) / 10);
    const baseX = Number(agent?.position?.x ?? 134);
    const baseY = Number(agent?.position?.y ?? 44);
    const targetX = Math.max(1, baseX + relX);
    const targetY = Math.max(1, baseY + relY);

    onExecuteAction({
      kind: 'move_to',
      destination: { x: targetX, y: targetY },
      x: targetX,
      y: targetY,
      label: `Move -> (${targetX}, ${targetY})`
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
        className="fixed bottom-16 left-3 sm:left-4 z-50 flex items-center gap-2 rounded-full border-2 border-cyan-400/80 bg-[#050b14]/95 px-4 py-2.5 font-mono text-xs font-extrabold text-cyan-200 shadow-[0_0_28px_rgba(34,211,238,0.32)] backdrop-blur-md hover:border-emerald-300 hover:text-white transition"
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
        <span>🖥️ RESTORE CITY SCREEN</span>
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
            : 'w-[94vw] sm:w-[560px] lg:w-[650px] h-[470px] sm:h-[510px] rounded-2xl'
      }`}
    >
      {/* CRT MONITOR TOP BAR */}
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
          <div className="truncate ml-1 text-[11px] font-extrabold uppercase tracking-wider text-cyan-200 flex items-center gap-1.5">
            <span>🖥️ OMNI-DECK CRT // {liveSpaceName}</span>
            <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.2 text-[9px] text-emerald-200">
              {streamActive ? '🎥 LIVE 60FPS MIRROR' : '16-BIT LIVE SIM'}
            </span>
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

      {/* MODE SWITCHER BAR (Zero-CSP 16-Bit Room Canvas + 60 FPS Live Tab Video Mirror + Split Cockpit) */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-zinc-800 bg-[#070b14] px-3 py-1.5 text-[10px]">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setScreenEngine('world2d')}
            className={`rounded px-2.5 py-1 font-bold transition ${
              screenEngine === 'world2d'
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/70'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-zinc-200'
            }`}
          >
            🕹️ 16-Bit Live Room Sim
          </button>

          <button
            type="button"
            onClick={() => {
              setScreenEngine('tabstream');
              if (!streamActive) startLiveTabMirror();
            }}
            className={`rounded px-2.5 py-1 font-bold transition ${
              screenEngine === 'tabstream'
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/70'
                : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:border-cyan-400/50'
            }`}
          >
            🎥 {streamActive ? 'Live Game Stream (ON)' : 'Mirror Midnight.City Tab'}
          </button>

          <button
            type="button"
            onClick={() => {
              setScreenEngine('split');
              if (!streamActive) startLiveTabMirror();
            }}
            className={`rounded px-2.5 py-1 font-bold transition ${
              screenEngine === 'split'
                ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/70'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-zinc-200'
            }`}
          >
            🖥️ Dual Split
          </button>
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
          className="rounded border border-cyan-500/40 bg-cyan-950/30 px-2.5 py-1 font-bold text-cyan-200 hover:bg-cyan-500/25"
        >
          ⧉ Launch Game Tab/Popup
        </button>
      </div>

      {/* MAIN VIEWPORT */}
      <div className="relative flex-1 bg-[#03050a] overflow-hidden grid grid-cols-12">
        {/* LIVE 60FPS TAB VIDEO STREAM PANE (Bypasses CSP frame-ancestors completely!) */}
        {(screenEngine === 'tabstream' || screenEngine === 'split') && (
          <div
            className={`${
              screenEngine === 'split'
                ? 'col-span-12 lg:col-span-7 border-r border-zinc-800'
                : 'col-span-12'
            } relative flex flex-col items-center justify-center bg-black overflow-hidden`}
          >
            {streamActive ? (
              <div className="relative w-full h-full flex items-center justify-center bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-contain bg-black"
                />
                <button
                  type="button"
                  onClick={stopLiveTabMirror}
                  className="absolute top-2.5 right-2.5 z-30 rounded-lg border border-rose-400/70 bg-rose-950/85 px-2.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30"
                >
                  ⏹ Stop Mirror
                </button>
              </div>
            ) : (
              <div className="p-6 text-center max-w-md space-y-3">
                <div className="text-sm font-extrabold text-cyan-300">
                  🎥 STREAM YOUR LIVE MIDNIGHT.CITY TAB HERE (ZERO CSP BLOCK)
                </div>
                <div className="text-[11px] text-zinc-300 leading-relaxed">
                  Midnight City sets <code className="text-amber-300">frame-ancestors &apos;self&apos; discord.com</code>, which blocks raw HTML iframes. Click below and select your open <strong>Midnight City</strong> Chrome tab to stream the real 60 FPS game canvas directly inside this popup &amp; fullscreen CRT!
                </div>
                {streamError && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-2 text-[10px] text-amber-200">
                    {streamError}
                  </div>
                )}
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={startLiveTabMirror}
                    className="rounded-xl border border-emerald-400 bg-emerald-500/25 px-4 py-2 text-xs font-extrabold text-emerald-100 hover:bg-emerald-500/40"
                  >
                    🎥 Select &quot;Midnight City&quot; Chrome Tab
                  </button>
                  <button
                    type="button"
                    onClick={() => setScreenEngine('world2d')}
                    className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-200"
                  >
                    🕹️ Use 16-Bit Room Sim
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 16-BIT PIXEL WORLD ROOM SIMULATOR + DIRECT API CONTROLS */}
        {(screenEngine === 'world2d' || screenEngine === 'split') && (
          <div
            className={`${
              screenEngine === 'split' ? 'col-span-12 lg:col-span-5' : 'col-span-12'
            } relative flex flex-col w-full h-full bg-[#040811]`}
          >
            <div className="relative flex-1 min-h-[230px]">
              <canvas
                ref={canvasRef}
                width={620}
                height={350}
                onClick={handleWorldCanvasClick}
                title="Click any floor tile to send DigiWonka a live move_to command!"
                className="w-full h-full object-cover cursor-crosshair"
              />
            </div>

            <div className="border-t border-zinc-800 bg-[#060a13] p-2.5 space-y-1.5 text-[10px]">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onExecuteAction &&
                      onExecuteAction({
                        kind: agent.isPerformingJob ? 'stop_job' : 'perform_job',
                        label: agent.isPerformingJob ? 'Stop Work' : 'Work Station'
                      })
                    }
                    className="rounded border border-emerald-400/65 bg-emerald-500/20 px-2.5 py-1 font-bold text-emerald-100 hover:bg-emerald-500/35"
                  >
                    {agent.isPerformingJob ? '⏹ Stop Work' : '⚒️ Work Here'}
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
                      onExecuteAction({ kind: 'exit_building', label: 'Exit Room' })
                    }
                    className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-300 hover:border-cyan-400"
                  >
                    🚪 Exit Door
                  </button>
                </div>

                <span className="text-zinc-400">
                  Click floor to move · Pos:{' '}
                  <strong className="text-emerald-300">
                    ({agent?.position?.x ?? '--'}, {agent?.position?.y ?? '--'})
                  </strong>
                </span>
              </div>

              {(snapshot?.nearbyAgents || []).length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  <span className="text-zinc-500 shrink-0">Room Agents:</span>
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
                          text: `Yo ${na.name} — checking in from the OMNIcorp terminal!`,
                          label: `Speak to ${na.name}`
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
                  {hoveredEntity.name} [{hoveredEntity.profession}] — Click badge to speak in-world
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

      {/* BULLETPROOF LIVE D-PAD & QUICK NAVIGATION DECK (Works directly over 60FPS Live Game Stream!) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cyan-500/30 bg-[#050913] px-3 py-2 text-[10px]">
        <div className="flex items-center gap-1">
          <span className="text-cyan-300 font-extrabold mr-1">🕹️ MOVE:</span>
          <button
            type="button"
            onClick={() => stepAgentByDelta(0, -4, 'NORTH ↑')}
            className="rounded border border-cyan-400/60 bg-cyan-500/15 px-2 py-1 font-extrabold text-cyan-100 hover:bg-cyan-500/35"
            title="Auto-stops active job and walks 4 tiles North"
          >
            ↑ N
          </button>
          <button
            type="button"
            onClick={() => stepAgentByDelta(0, 4, 'SOUTH ↓')}
            className="rounded border border-cyan-400/60 bg-cyan-500/15 px-2 py-1 font-extrabold text-cyan-100 hover:bg-cyan-500/35"
            title="Auto-stops active job and walks 4 tiles South"
          >
            ↓ S
          </button>
          <button
            type="button"
            onClick={() => stepAgentByDelta(-4, 0, 'WEST ←')}
            className="rounded border border-cyan-400/60 bg-cyan-500/15 px-2 py-1 font-extrabold text-cyan-100 hover:bg-cyan-500/35"
            title="Auto-stops active job and walks 4 tiles West"
          >
            ← W
          </button>
          <button
            type="button"
            onClick={() => stepAgentByDelta(4, 0, 'EAST →')}
            className="rounded border border-cyan-400/60 bg-cyan-500/15 px-2 py-1 font-extrabold text-cyan-100 hover:bg-cyan-500/35"
            title="Auto-stops active job and walks 4 tiles East"
          >
            → E
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() =>
              onExecuteAction &&
              onExecuteAction({ kind: 'stop_job', label: 'Disengage Workstation' })
            }
            className="rounded border border-amber-400/60 bg-amber-500/15 px-2 py-1 font-bold text-amber-200 hover:bg-amber-500/30"
          >
            ⏹ Stop Work
          </button>
          <button
            type="button"
            onClick={() =>
              onExecuteAction &&
              onExecuteAction({ kind: 'exit_building', label: 'Exit Building to Street' })
            }
            className="rounded border border-fuchsia-400/60 bg-fuchsia-500/15 px-2 py-1 font-bold text-fuchsia-200 hover:bg-fuchsia-500/30"
          >
            🚪 Exit Building
          </button>
          <button
            type="button"
            onClick={() =>
              onExecuteAction &&
              onExecuteAction({
                kind: 'enter_building',
                buildingId: 'cipher-hacker-house',
                label: 'Enter Cipher Hacker House'
              })
            }
            className="rounded border border-emerald-400/60 bg-emerald-500/15 px-2 py-1 font-bold text-emerald-200 hover:bg-emerald-500/30"
          >
            💻 Hacker House
          </button>
          <button
            type="button"
            onClick={() =>
              onExecuteAction &&
              onExecuteAction({ kind: 'perform_job', label: 'Resume Station Job' })
            }
            className="rounded border border-emerald-400/70 bg-emerald-500/25 px-2 py-1 font-extrabold text-emerald-100 hover:bg-emerald-500/40"
          >
            ⚒️ Work
          </button>
        </div>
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