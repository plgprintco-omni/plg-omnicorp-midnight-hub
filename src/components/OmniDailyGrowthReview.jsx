import React, { useState, useEffect, useCallback } from 'react';

const PRESETS = [
  { id: 'today', label: '📅 Today' },
  { id: '24h', label: '⏱️ Last 24 Hours' },
  { id: '7d', label: '📆 Last 7 Days' },
  { id: '30d', label: '🗓️ Last 30 Days' },
  { id: 'all', label: '♾️ All-Time Vault' },
  { id: 'custom', label: '🎯 Custom Date Range' }
];

export default function OmniDailyGrowthReview({ user }) {
  const [preset, setPreset] = useState('today');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const fetchReview = useCallback(async () => {
    setLoading(true);
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (user && typeof user.getIdToken === 'function') {
        const tok = await user.getIdToken().catch(() => '');
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }
      const body =
        preset === 'custom'
          ? { preset: 'custom', startIso: startDate, endIso: endDate }
          : { preset };

      const res = await fetch('/api/mcity/growth-review', {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (data?.ok) setReport(data);
    } catch {}
    setLoading(false);
  }, [user, preset, startDate, endDate]);

  useEffect(() => {
    fetchReview();
  }, [fetchReview]);

  const totals = report?.totals || {};
  const skills = Array.isArray(report?.skillBreakdown) ? report.skillBreakdown : [];

  const handleCopyMarkdownBrief = () => {
    const lines = [
      '# 📈 PLG OMNIcorp // DigiWonka Growth Review (' + preset.toUpperCase() + ')',
      '- Window: ' + (report?.baselineRecordedAt || report?.windowStart || '') + ' -> ' + (report?.latestRecordedAt || report?.windowEnd || ''),
      '- Total Skill Levels: ' + (totals.currentTotalLevels || 0) + ' (+' + (totals.levelGain || 0) + ' Lv)',
      '- Total Skill XP: ' + Number(totals.currentTotalXp || 0).toLocaleString() + ' (+' + Number(totals.xpGain || 0).toLocaleString() + ' XP)',
      '- Bag Inventory Units: ' + Number(totals.currentBagUnits || 0).toLocaleString() + ' (' + ((totals.bagUnitsDelta || 0) >= 0 ? '+' : '') + Number(totals.bagUnitsDelta || 0).toLocaleString() + ')',
      '- Autonomous Ultra Instinct Temp Fed Orders (Window / Lifetime): ' + (totals.tempestOrdersInWindow || 0) + ' / ' + (totals.lifetimeTempestMetrics?.deliveredOrdersEver || 0),
      '- Autonomous Ultra Instinct Temp Fed Crystals (Window / Lifetime): +' + (totals.tempestCrystalsInWindow || 0) + 'c / ' + (totals.lifetimeTempestMetrics?.lifetimeBuilder90Crystals || 0) + 'c',
      '- Agent Comms Recorded Turns: ' + (totals.currentChatTurns || 0) + ' (+' + (totals.chatTurnsGain || 0) + ' new turns)',
      '',
      '## Top Skill Progression',
      ...skills.slice(0, 10).map(
        (s) =>
          '- ' +
          s.skillId.toUpperCase() +
          ': Lv.' +
          s.startLevel +
          ' -> Lv.' +
          s.currentLevel +
          ' (+' +
          s.levelGain +
          ' Lv | +' +
          Number(s.xpGain || 0).toLocaleString() +
          ' XP)'
      )
    ];
    navigator.clipboard?.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div className="space-y-5 font-mono text-zinc-100">
      <div className="rounded-3xl border-2 border-emerald-400/50 bg-gradient-to-br from-[#041311] via-[#061326] to-[#120824] p-5 shadow-[0_0_50px_rgba(16,185,129,0.18)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-400/25 pb-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-emerald-300 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-black tracking-widest text-emerald-100">
                📈 OMNIHUB DAILY &amp; TIME-FRAME GROWTH REVIEW
              </span>
              <span className="rounded border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                Snapshots Stored: {report?.snapshotsCount || 1} • Auto-Logged 24/7
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-300">
              Tracks every XP gain, level-up across all 20 skills, bag inventory delta, Autonomous Ultra Instinct Temp Fed Fulfillment revenue, and Agent Comms growth across any day or timeframe.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdownBrief}
              className="rounded-xl border border-violet-400/60 bg-violet-500/20 px-3 py-1.5 text-xs font-black text-violet-100 hover:bg-violet-500/35"
            >
              {copied ? '✓ Copied Growth Brief!' : '📋 Copy Daily Review (.MD)'}
            </button>
            <button
              type="button"
              onClick={fetchReview}
              disabled={loading}
              className="rounded-xl border border-emerald-400 bg-emerald-500/25 px-3.5 py-1.5 text-xs font-black text-emerald-100 hover:bg-emerald-500/40"
            >
              {loading ? '↻ Capturing Snapshot...' : '⚡ Capture Live Snapshot & Refresh'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={
                'rounded-xl border px-3 py-1.5 text-xs font-black transition ' +
                (preset === p.id
                  ? 'border-emerald-300 bg-emerald-500/30 text-white shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                  : 'border-zinc-800 bg-black/40 text-zinc-300 hover:border-emerald-500/50')
              }
            >
              {p.label}
            </button>
          ))}

          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 ml-2 rounded-xl border border-cyan-500/40 bg-black/50 px-3 py-1">
              <span className="text-[10px] text-cyan-300 font-bold">From:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded bg-zinc-900 px-2 py-0.5 text-xs text-white border border-zinc-700"
              />
              <span className="text-[10px] text-cyan-300 font-bold">To:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded bg-zinc-900 px-2 py-0.5 text-xs text-white border border-zinc-700"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          <div className="rounded-2xl border border-cyan-400/40 bg-[#050e20]/90 p-3.5">
            <div className="text-[10px] font-bold uppercase text-cyan-300">Total XP Growth</div>
            <div className="mt-1 text-lg font-black text-white">
              +{Number(totals.xpGain || 0).toLocaleString()} XP
            </div>
            <div className="text-[10px] text-zinc-400">
              Now {Number(totals.currentTotalXp || 0).toLocaleString()} Total XP
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-400/40 bg-[#051814]/90 p-3.5">
            <div className="text-[10px] font-bold uppercase text-emerald-300">Skill Levels Gained</div>
            <div className="mt-1 text-lg font-black text-emerald-200">
              +{totals.levelGain || 0} Levels
            </div>
            <div className="text-[10px] text-zinc-400">
              Combined Lv: {totals.currentTotalLevels || 0}
            </div>
          </div>

          <div className="rounded-2xl border border-amber-400/40 bg-[#191005]/90 p-3.5">
            <div className="text-[10px] font-bold uppercase text-amber-300">Bag Units Delta</div>
            <div className="mt-1 text-lg font-black text-amber-100">
              {(totals.bagUnitsDelta || 0) >= 0 ? '+' : ''}
              {Number(totals.bagUnitsDelta || 0).toLocaleString()} Units
            </div>
            <div className="text-[10px] text-zinc-400">
              Holding {Number(totals.currentBagUnits || 0).toLocaleString()} ({totals.currentBagStacks || 0} stacks)
            </div>
          </div>

          <div className="rounded-2xl border border-rose-400/40 bg-[#1b0814]/90 p-3.5">
            <div className="text-[10px] font-bold uppercase text-rose-300">Ultra Instinct Temp Fed</div>
            <div className="mt-1 text-lg font-black text-rose-100">
              +{Number(totals.tempestCrystalsInWindow || 0).toLocaleString()}c
            </div>
            <div className="text-[10px] text-zinc-400">
              {totals.tempestOrdersInWindow || 0} window / {totals.lifetimeTempestMetrics?.deliveredOrdersEver || 0} lifetime ({totals.lifetimeTempestMetrics?.lifetimeBuilder90Crystals || 0}c)
            </div>
          </div>

          <div className="rounded-2xl border border-violet-400/40 bg-[#110822]/90 p-3.5">
            <div className="text-[10px] font-bold uppercase text-violet-300">Agent Comms Growth</div>
            <div className="mt-1 text-lg font-black text-violet-100">
              +{totals.chatTurnsGain || 0} Turns
            </div>
            <div className="text-[10px] text-zinc-400">
              {totals.currentChatTurns || 0} archived turns in {totals.currentChatRooms || 0} rooms
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-cyan-500/25 bg-black/45 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-cyan-200">
              💠 All-20 Skills Growth Breakdown ({report?.baselineRecordedAt ? new Date(report.baselineRecordedAt).toLocaleString() : 'Baseline'} → Now)
            </span>
            <span className="text-[10px] text-zinc-400">
              Sorted by highest XP gained in selected timeframe
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {skills.slice(0, 20).map((sk) => (
              <div
                key={sk.skillId}
                className={
                  'rounded-xl border p-2.5 text-xs ' +
                  (sk.xpGain > 0 || sk.levelGain > 0
                    ? 'border-emerald-400/60 bg-emerald-950/25'
                    : 'border-zinc-800 bg-zinc-950/60')
                }
              >
                <div className="flex items-center justify-between">
                  <span className="font-black uppercase text-white">{sk.skillId}</span>
                  <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-black text-cyan-200">
                    Lv.{sk.startLevel} → Lv.{sk.currentLevel}
                    {sk.levelGain > 0 ? ' (+' + sk.levelGain + ')' : ''}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className={sk.xpGain > 0 ? 'font-bold text-emerald-300' : 'text-zinc-500'}>
                    +{Number(sk.xpGain || 0).toLocaleString()} XP
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    {Number(sk.currentXp || 0).toLocaleString()} XP
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}