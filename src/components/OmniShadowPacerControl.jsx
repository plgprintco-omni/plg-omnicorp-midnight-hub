import React, { useState, useEffect, useCallback, useRef } from 'react';

export function OmniShadowPacerControl({ user }) {
  const [pacerEnabled, setPacerEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [coordA, setCoordA] = useState({ x: 50, y: 50 });
  const [coordB, setCoordB] = useState({ x: 45, y: 45 });
  const [intervalSec, setIntervalSec] = useState(18);
  const [lastReceipt, setLastReceipt] = useState('Firewall active: unsolicited (50,50) & (45,45) moves are hard-blocked while OFF.');
  const stepRef = useRef(0);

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

  const syncPacerStatus = useCallback(async () => {
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/shadow-pacer', { headers });
      const data = await res.json();
      if (res.ok && data.ok) {
        const isOn = Boolean(data.shadowPacerEnabled);
        setPacerEnabled(isOn);
        setLastReceipt(
          isOn
            ? '🟢 Shadow Pacer ARMED — alternating event waypoints automatically.'
            : '🛑 Shadow Pacer OFF — server firewall blocking all (50,50)/(45,45) moves so Cooking & Tempest run uninterrupted.'
        );
      }
    } catch {}
  }, [getHeaders]);

  useEffect(() => {
    syncPacerStatus();
  }, [syncPacerStatus]);

  const fireSinglePacerStep = useCallback(async () => {
    try {
      const headers = await getHeaders();
      const nextStep = stepRef.current % 2 === 0 ? coordA : coordB;
      stepRef.current += 1;
      setStepIndex(stepRef.current);

      const res = await fetch('/api/mcity/execute-action', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: {
            kind: 'move_to',
            destination: { x: Number(nextStep.x), y: Number(nextStep.y) },
            x: Number(nextStep.x),
            y: Number(nextStep.y),
            _isShadowPacer: true,
            _forceAllowPacer: true,
            label: `Shadow Pacer Step #${stepRef.current} -> (${nextStep.x}, ${nextStep.y})`
          }
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setLastReceipt(
          `✓ Pacer Step #${stepRef.current}: Moved to (${nextStep.x}, ${nextStep.y}) @ ${data.afterPos?.spaceId || 'City'} (${new Date().toLocaleTimeString()})`
        );
      } else {
        setLastReceipt(`! Pacer step notice: ${data.error || 'Move skipped'}`);
      }
    } catch (err) {
      setLastReceipt(`! Pacer error: ${err.message}`);
    }
  }, [coordA, coordB, getHeaders]);

  useEffect(() => {
    if (!pacerEnabled) return undefined;
    const ms = Math.max(8, Number(intervalSec) || 18) * 1000;
    const iv = setInterval(() => {
      fireSinglePacerStep();
    }, ms);
    return () => clearInterval(iv);
  }, [pacerEnabled, intervalSec, fireSinglePacerStep]);

  const handleTogglePacer = async () => {
    setLoading(true);
    const nextState = !pacerEnabled;
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/shadow-pacer', {
        method: 'POST',
        headers,
        body: JSON.stringify({ enabled: nextState })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setPacerEnabled(Boolean(data.shadowPacerEnabled));
        setLastReceipt(
          data.shadowPacerEnabled
            ? `🟢 LIVE SHADOW PACER ON — pacing (${coordA.x},${coordA.y}) <-> (${coordB.x},${coordB.y}) every ${intervalSec}s.`
            : '🛑 LIVE SHADOW PACER OFF — server firewall now blocks any (50,50)/(45,45) coordinate hijacks!'
        );
      }
    } catch (err) {
      setLastReceipt(`Toggle failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      className={`my-3 rounded-2xl border p-3.5 font-mono text-zinc-100 transition ${
        pacerEnabled
          ? 'border-amber-400/70 bg-gradient-to-r from-amber-950/35 via-[#070d19] to-emerald-950/30 shadow-[0_0_30px_rgba(251,191,36,0.16)]'
          : 'border-zinc-800 bg-[#060a13]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              pacerEnabled ? 'bg-amber-400 animate-ping' : 'bg-rose-500'
            }`}
          />
          <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
            🏃 LIVE EVENT &amp; RUNNER SHADOW PACER (PUP PATROL / PIG CHASE)
          </span>
          <span
            className={`rounded border px-2 py-0.5 text-[10px] font-extrabold ${
              pacerEnabled
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-rose-500/60 bg-rose-950/40 text-rose-200'
            }`}
          >
            {pacerEnabled ? `ACTIVE (STEP #${stepIndex})` : 'OFF • (50,50) FIREWALL LOCKED'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 text-[10px] text-zinc-400 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1">
            <span>A:</span>
            <input
              type="number"
              value={coordA.x}
              onChange={(e) => setCoordA((p) => ({ ...p, x: Number(e.target.value) }))}
              className="w-11 rounded bg-zinc-900 border border-zinc-700 px-1 py-0.5 text-center text-zinc-100"
            />
            <input
              type="number"
              value={coordA.y}
              onChange={(e) => setCoordA((p) => ({ ...p, y: Number(e.target.value) }))}
              className="w-11 rounded bg-zinc-900 border border-zinc-700 px-1 py-0.5 text-center text-zinc-100"
            />
            <span className="ml-1">B:</span>
            <input
              type="number"
              value={coordB.x}
              onChange={(e) => setCoordB((p) => ({ ...p, x: Number(e.target.value) }))}
              className="w-11 rounded bg-zinc-900 border border-zinc-700 px-1 py-0.5 text-center text-zinc-100"
            />
            <input
              type="number"
              value={coordB.y}
              onChange={(e) => setCoordB((p) => ({ ...p, y: Number(e.target.value) }))}
              className="w-11 rounded bg-zinc-900 border border-zinc-700 px-1 py-0.5 text-center text-zinc-100"
            />
            <span className="ml-1">Sec:</span>
            <input
              type="number"
              min="8"
              max="120"
              value={intervalSec}
              onChange={(e) => setIntervalSec(Number(e.target.value))}
              className="w-11 rounded bg-zinc-900 border border-zinc-700 px-1 py-0.5 text-center text-amber-200"
            />
          </div>

          <button
            type="button"
            onClick={fireSinglePacerStep}
            disabled={loading}
            className="rounded-lg border border-cyan-500/50 bg-cyan-950/40 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25"
          >
            👟 Step Once
          </button>

          <button
            type="button"
            onClick={handleTogglePacer}
            disabled={loading}
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition ${
              pacerEnabled
                ? 'border-rose-400 bg-rose-500/25 text-rose-100 hover:bg-rose-500/40'
                : 'border-emerald-400 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/40'
            }`}
          >
            {loading
              ? '⏳ SYNCING...'
              : pacerEnabled
                ? '🛑 TURN SHADOW PACER OFF'
                : '⚡ TURN SHADOW PACER ON'}
          </button>
        </div>
      </div>

      <div className="mt-2 text-[11px] text-zinc-400 flex flex-wrap items-center justify-between gap-2">
        <span>{lastReceipt}</span>
      </div>
    </section>
  );
}

export default OmniShadowPacerControl;