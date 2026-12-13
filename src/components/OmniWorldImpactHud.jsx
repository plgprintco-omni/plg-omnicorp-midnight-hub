import React, { useState, useEffect, useCallback } from 'react';
import { McityItemIcon } from '../utils/mcityItemIcons';

export default function OmniWorldImpactHud({ user }) {
  const [expanded, setExpanded] = useState(true);
  const [filterSource, setFilterSource] = useState('ALL'); // 'ALL' | 'OPERATOR_DIRECT' | 'AGENT_24_7' | 'CITY_ENGINE'
  const [telemetry, setTelemetry] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchImpactStats = useCallback(async () => {
    setLoading(true);
    try {
      const headers = {};
      if (user && typeof user.getIdToken === 'function') {
        const tok = await user.getIdToken().catch(() => '');
        if (tok) headers.Authorization = `Bearer ${tok}`;
      }
      const res = await fetch('/api/mcity/world-impact-stats', { headers });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTelemetry(data);
      }
    } catch {}
    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchImpactStats();
    const iv = setInterval(fetchImpactStats, 18000);
    return () => clearInterval(iv);
  }, [fetchImpactStats]);

  const c = telemetry?.impact?.counters || {};
  const ag = telemetry?.liveAgentSummary || {};
  const ts = telemetry?.tempestStats || {};
  const spacesVisited = telemetry?.impact?.spacesVisited || [];
  const rawFeed = telemetry?.impact?.eventFeed || [];

  const filteredFeed =
    filterSource === 'ALL' ? rawFeed : rawFeed.filter((e) => e.source === filterSource);

  const statTiles = [
    { label: 'SUCCESSFUL ACTIONS', val: Number(c.totalSuccessfulActions || 0).toLocaleString(), sub: 'Verified API Executions', accent: 'text-emerald-300 border-emerald-500/35' },
    { label: 'WORLD MOVEMENT', val: `${Number(c.tilesMoved || 0).toLocaleString()} tiles`, sub: `${c.districtsTraveled || 0} Districts · ${(c.buildingsEntered || 0) + (c.buildingsExited || 0)} Doors`, accent: 'text-cyan-300 border-cyan-500/35' },
    { label: 'ITEMS CRAFTED / COOKED', val: Number(c.itemsCraftedTotal || 0).toLocaleString(), sub: `${c.craftActions || 0} Batches · ${c.jobsStarted || 0} Work Shifts`, accent: 'text-amber-300 border-amber-500/35' },
    { label: 'TRADE & TEMPEST IMPACT', val: `${Number(ag.netBagCrystals || 0).toLocaleString()}c`, sub: `${c.tradesOffered || 0} Offers · ${ts.pendingPayoutCrystals || 0}c Tempest Share`, accent: 'text-fuchsia-300 border-fuchsia-500/35' },
    { label: 'SOCIAL & COMMS IMPACT', val: `${(c.speechesSent || 0) + (c.shoutsBroadcast || 0)} turns`, sub: `${ag.activeThreads69h || 0} Active 69h Agent Convos`, accent: 'text-sky-300 border-sky-500/35' },
    { label: 'SURVIVAL & PROGRESSION', val: `${ag.totalSkillsCount || 20} Skills`, sub: `Hunger ${ag.hunger ?? 0}% · ${c.mealsEaten || 0} Rations · ${spacesVisited.length} Rooms`, accent: 'text-rose-300 border-rose-500/35' }
  ];

  return (
    <section className="my-4 rounded-2xl border border-emerald-500/40 bg-gradient-to-b from-[#050c16] to-[#04070f] p-4 font-mono text-zinc-100 shadow-[0_0_40px_rgba(16,185,129,0.12)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
            📡 OMNI WORLD &amp; AGENT IMPACT TELEMETRY HUD
          </span>
          <span className="rounded border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
            {ag.name || 'DigiWonka'} @ {ag.spaceName || 'Central'} ({ag.x ?? '--'},{ag.y ?? '--'}) · Tick #{Number(ag.tick || 0).toLocaleString()}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={fetchImpactStats}
            className="rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30"
          >
            {loading ? '↻ Syncing...' : '↻ Sync Telemetry'}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[10px] font-bold text-zinc-300"
          >
            {expanded ? 'Collapse HUD ▲' : 'Expand Impact HUD ▼'}
          </button>
        </div>
      </div>

      {/* 6-PILLAR LIVE IMPACT COUNTER GRID */}
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {statTiles.map((t) => (
          <div
            key={t.label}
            className={`rounded-xl border bg-zinc-950/90 p-2.5 ${t.accent}`}
          >
            <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">
              {t.label}
            </div>
            <div className="mt-1 text-base font-extrabold">{t.val}</div>
            <div className="mt-0.5 text-[9px] text-zinc-400 truncate">{t.sub}</div>
          </div>
        ))}
      </div>

      {expanded && (
        <div className="mt-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* LEFT 4 COLS: ACTION BREAKDOWN & TOP SKILLS */}
          <div className="lg:col-span-4 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3 space-y-2.5 text-[11px]">
            <div className="font-extrabold text-cyan-300 uppercase text-[10px]">
              ⚡ Verified Action Breakdown (City Impact)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(telemetry?.impact?.byActionKind || {}).length > 0 ? (
                Object.entries(telemetry.impact.byActionKind).map(([kind, count]) => (
                  <span
                    key={kind}
                    className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-200"
                  >
                    <strong className="text-emerald-300">{kind}</strong>: {count}
                  </span>
                ))
              ) : (
                <span className="text-[10px] text-zinc-500">
                  Counters increment automatically on every verified move, craft, trade, job &amp; speech turn.
                </span>
              )}
            </div>

            {(ag.topSkills || []).length > 0 && (
              <div className="pt-1 border-t border-zinc-800/80 space-y-1">
                <div className="text-[10px] font-bold uppercase text-amber-300">
                  🏆 Top Active Skills Driving City Output
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {ag.topSkills.map((sk) => (
                    <div
                      key={sk.id}
                      className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900/75 px-2 py-1 text-[10px]"
                    >
                      <span className="truncate text-zinc-200">{sk.name}</span>
                      <span className="font-extrabold text-emerald-300">Lv.{sk.level}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT 8 COLS: REAL-TIME VERIFIED WORLD & AGENT EVENT STREAM */}
          <div className="lg:col-span-8 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3 flex flex-col max-h-[245px]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2 mb-2 text-[10px]">
              <span className="font-extrabold uppercase text-emerald-300">
                📜 Live City &amp; Agent Impact Stream ({filteredFeed.length})
              </span>
              <div className="flex flex-wrap gap-1">
                {[
                  { id: 'ALL', label: 'All Events' },
                  { id: 'OPERATOR_DIRECT', label: '👤 User Commands' },
                  { id: 'AGENT_24_7', label: '🤖 Agent 24/7 Auto' },
                  { id: 'CITY_ENGINE', label: '🏙️ City Engine' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterSource(f.id)}
                    className={`rounded px-2 py-0.5 font-bold ${
                      filterSource === f.id
                        ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/70'
                        : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-[11px]">
              {filteredFeed.length === 0 ? (
                <div className="py-8 text-center text-zinc-500">
                  Syncing live Midnight City world events...
                </div>
              ) : (
                filteredFeed.slice(0, 40).map((ev) => {
                  const isUser = ev.source === 'OPERATOR_DIRECT';
                  const isAuto = ev.source === 'AGENT_24_7';
                  return (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/90 bg-zinc-900/70 px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {ev.itemId && <McityItemIcon itemId={ev.itemId} size={18} />}
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.2 text-[9px] font-extrabold ${
                            isUser
                              ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/50'
                              : isAuto
                                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                                : 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                          }`}
                        >
                          {isUser ? '👤 USER' : isAuto ? '🤖 AGENT' : '🏙️ CITY'}
                        </span>
                        <span className="truncate text-zinc-100">{ev.summary}</span>
                      </div>
                      <span className="shrink-0 text-[9px] text-zinc-400">
                        {ev.spaceId} {ev.coords} ·{' '}
                        {ev.at ? new Date(ev.at).toLocaleTimeString() : ''}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}