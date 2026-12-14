import OmniNfcPreemptConfirmModal from './OmniNfcPreemptConfirmModal.jsx';
import React, { useEffect, useState, useCallback } from 'react';
import { subscribeToAuthChanges, signInWithGoogle, ensureRecruitIdToken } from '../firebase';
import { evaluateAgentControlAccess } from '../utils/agentOwnershipGuard.js';

const DEFAULT_CLOUD_TAG_PRESETS = [
  { id: 'hack_memecoin', badge: '🪙 $SNEK MEMECOIN', product: 'SNEK Phygital Memecoin', tagId: 'MEMECOIN-SNEK-01', skill: 'hacking', item: 'meme_coin', qty: 25 },
  { id: 'forge_doombot', badge: '🎭 DUUM RELIC', product: 'Dr. Duum Mask NFC Relic', tagId: 'OMNICARD-DUUM-01', skill: 'engineering', item: 'transit_actuator', qty: 20 },
  { id: 'gacha_contraband', badge: '🎱 GOLDEN GACHA', product: 'Golden Ball Gacha Capsule', tagId: 'GACHA-GOLD-01', skill: 'infiltration', item: 'contraband_solar_brooch', qty: 15 },
  { id: 'bistro_ration', badge: '🍲 BISTRO RATION', product: 'Midnight Bistro Token', tagId: 'TOTEM-STOVE-01', skill: 'cooking', item: 'rooftop_tomato_soup', qty: 20 }
];

function detectDeviceLabel(ua = '') {
  const s = String(ua || '');
  if (/SM-S918|Galaxy|Android/i.test(s)) return '📱 Android / Web NFC';
  if (/iPhone|iPad|iOS/i.test(s)) return '📱 iOS NFC Tap';
  if (/Windows/i.test(s)) return '💻 Windows PC / ROG Ally';
  if (/Macintosh|Mac OS/i.test(s)) return '💻 macOS';
  return '🌐 Cloud Terminal';
}

export default function OmniNfcAccountTelemetryPanel({
  mode = 'daily_review', // 'daily_review' | 'omniscan'
  defaultAgent = 'DigiWonka',
  onOpenTagProgrammer,
  onActiveNfcTaskChange
}) {
  const [authUser, setAuthUser] = useState(null);
  const [taps, setTaps] = useState([]);
  const [savedProfiles, setSavedProfiles] = useState(DEFAULT_CLOUD_TAG_PRESETS);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'in_progress' | 'completed'
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const unsub = subscribeToAuthChanges((u) => setAuthUser(u || null));
    return () => { if (typeof unsub === 'function') unsub(); };
  }, []);


  useEffect(() => {
    if (typeof onActiveNfcTaskChange !== "function") return;
    const runningTap = taps.find((t) => t && t.status === "in_progress" && Number(t.completionPct || 0) < 100) || null;
    onActiveNfcTaskChange(runningTap);
  }, [taps, onActiveNfcTaskChange]);
  const accessGate = evaluateAgentControlAccess({ authUser, agentName: defaultAgent });

  const fetchAccountNfcTaps = useCallback(async () => {
    if (!authUser?.email) {
      setTaps([]);
      return;
    }
    setLoading(true);
    try {
      let idTok = '';
      try { idTok = await ensureRecruitIdToken({ allowInteractiveFallback: false }); } catch {}
      const res = await fetch('/api/mcity/nfc-taps?limit=60', {
        method: 'GET',
        headers: {
          ...(idTok ? { Authorization: 'Bearer ' + idTok } : {})
        }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        if (Array.isArray(data.taps)) setTaps(data.taps);
        if (Array.isArray(data.savedProfiles) && data.savedProfiles.length > 0) {
          setSavedProfiles(data.savedProfiles);
        }
      }
    } catch {}
    finally {
      setLoading(false);
    }
  }, [authUser?.email]);

  useEffect(() => {
    fetchAccountNfcTaps();
    if (!authUser?.email) return () => {};
    const timer = setInterval(fetchAccountNfcTaps, 15000);
    return () => clearInterval(timer);
  }, [authUser?.email, fetchAccountNfcTaps]);

  const [pendingPreemptPrompt, setPendingPreemptPrompt] = useState(null);

  const executeNfcDispatchWithMode = async (presetObj, executionMode = "preempt_and_resume") => {
    if (!accessGate.allowed) {
      setFeedback("🔒 " + accessGate.message);
      return;
    }
    const key = presetObj.id || presetObj.tagId || "tap";
    setBusyId(key);
    setFeedback("🚀 Pushing Phygital NFC Task [" + (presetObj.product || presetObj.productName) + "]...");
    try {
      let idTok = "";
      try { idTok = await ensureRecruitIdToken({ allowInteractiveFallback: false }); } catch {}
      const isExistingInProgress = presetObj.id && presetObj.status === "in_progress" && Number(presetObj.completedUnits || 0) === 0;
      const res = await fetch("/api/mcity/nfc-trigger-task", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(idTok ? { Authorization: "Bearer " + idTok } : {})
        },
        body: JSON.stringify({
          ...(isExistingInProgress ? { existingTapId: presetObj.id } : {}),
          tagId: presetObj.tagId || "MEMECOIN-SNEK-01",
          product: presetObj.product || presetObj.productName || "SNEK Phygital Memecoin",
          task: presetObj.presetKey || presetObj.id || "hack_memecoin",
          skill: presetObj.focusSkill || presetObj.skill || "hacking",
          item: presetObj.targetItem || presetObj.item || "meme_coin",
          qty: Number(presetObj.repeatQty || presetObj.qty || 25),
          pinFocus: true,
          executionMode,
          forcePush: executionMode === "preempt_and_resume",
          deviceOrigin: presetObj.deviceOrigin || detectDeviceLabel(typeof navigator !== "undefined" ? navigator.userAgent : "")
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        throw new Error(data?.error || ("HTTP " + res.status));
      }
      if (data.needsConfirmation) {
        setPendingPreemptPrompt({
          currentTaskLabel: data.currentTaskLabel,
          incomingTask: { ...presetObj, ...(data.incomingTask || {}) }
        });
        setFeedback("⏸️ Active task detected — confirm whether to stop current task & auto-resume after!");
        return;
      }
      setPendingPreemptPrompt(null);
      setFeedback("🚀 " + (data.tickSummary || ("Pushed [" + (data.productName || presetObj.product) + "] — auto-resumes previous task on completion!")));
      await fetchAccountNfcTaps();
    } catch (err) {
      setFeedback("❌ " + (err?.message || err));
    } finally {
      setBusyId("");
    }
  };

  // Ask for confirmation if an active task is currently running!
  const handleTriggerPresetOrRetap = async (presetObj) => {
    await executeNfcDispatchWithMode(presetObj, "ask_if_busy");
  };

  // Direct `🚀 Push Task` button: checks if busy -> prompts to stop current & auto-resume!
  const handlePushTaskButton = async (presetObj) => {
    await executeNfcDispatchWithMode(presetObj, "ask_if_busy");
  };

  const handleMarkCompleted = async (tapDocId) => {
    if (!accessGate.allowed || !tapDocId) return;
    setBusyId(tapDocId);
    try {
      let idTok = '';
      try { idTok = await ensureRecruitIdToken({ allowInteractiveFallback: false }); } catch {}
      const res = await fetch('/api/mcity/nfc-taps/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idTok ? { Authorization: 'Bearer ' + idTok } : {})
        },
        body: JSON.stringify({ tapId: tapDocId, status: 'completed' })
      });
      if (res.ok) {
        await fetchAccountNfcTaps();
      }
    } catch {}
    finally {
      setBusyId('');
    }
  };

  const totalTaps = taps.length;
  const completedCount = taps.filter((t) => t.status === 'completed' || Number(t.completionPct || 0) >= 100).length;
  const activeCount = taps.filter((t) => t.status !== 'completed' && Number(t.completionPct || 0) < 100).length;

  const filteredTaps = taps.filter((t) => {
    const isDone = t.status === 'completed' || Number(t.completionPct || 0) >= 100;
    if (filterStatus === 'completed') return isDone;
    if (filterStatus === 'in_progress') return !isDone;
    return true;
  });

  if (!authUser?.email) {
    return (
      <div className="my-3 rounded-2xl border border-cyan-500/40 bg-slate-950/90 p-4 font-mono text-xs text-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-black text-cyan-300">📲 CROSS-DEVICE PHYGITAL NFC ACCOUNT LEDGER</div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              Sign in with Google so all physical NFC taps, saved tag profiles, and live task completion states sync across your phone, tablet, handheld, and PC.
            </div>
          </div>
          <button
            type="button"
            onClick={() => { try { signInWithGoogle(); } catch {} }}
            className="rounded-xl border border-emerald-400 bg-emerald-500/25 px-3.5 py-2 text-xs font-black text-emerald-100 hover:bg-emerald-500/35 cursor-pointer"
          >
            🔑 Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  // COMPACT MODE FOR `📡 OMNIscan v2` DIAGNOSTIC MODAL
  if (mode === 'omniscan') {
    const latestTap = taps[0] || null;
    const latestDone = latestTap && (latestTap.status === 'completed' || Number(latestTap.completionPct || 0) >= 100);
    return (
      <div className="mt-3 rounded-2xl border border-fuchsia-400/45 bg-gradient-to-br from-[#0a0f24] via-[#091529] to-[#120b24] p-3.5 font-mono text-xs text-slate-100 shadow-[0_0_24px_rgba(217,70,239,0.16)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-fuchsia-500/25 pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-fuchsia-400/80 bg-fuchsia-500/20 px-2.5 py-0.5 text-[11px] font-black text-fuchsia-200">
              📲 OMNISCAN PHYGITAL NFC CLOUD SYNC
            </span>
            <span className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
              ☁️ Synced: {authUser.email}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10.5px]">
            <span className="rounded bg-slate-900 px-2 py-0.5 text-cyan-200 font-bold">Total: {totalTaps}</span>
            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-amber-200 font-bold">⏳ Active: {activeCount}</span>
            <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-200 font-bold">✅ Done: {completedCount}</span>
            <button
              type="button"
              onClick={fetchAccountNfcTaps}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-cyan-200 hover:border-cyan-400 cursor-pointer"
            >
              {loading ? '...' : '↻'}
            </button>
          </div>
        </div>

        {/* LATEST CROSS-DEVICE TAP STATUS */}
        {latestTap ? (
          <div className="mt-2.5 rounded-xl border border-cyan-500/30 bg-slate-950/85 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-cyan-200">
                Latest Tap: {latestTap.productName || latestTap.tagId} <span className="text-slate-400">[{latestTap.tagId}]</span>
              </div>
              <span className={'rounded-full px-2.5 py-0.5 text-[10px] font-black border ' + (latestDone ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200' : 'border-amber-400 bg-amber-500/20 text-amber-200')}>
                {latestDone ? '✅ COMPLETED (100%)' : ('⏳ IN PROGRESS (' + (latestTap.completedUnits || 0) + '/' + (latestTap.repeatQty || 1) + ' • ' + Math.min(99, Number(latestTap.completionPct || 0)) + '%)')}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-300">
              <span>Task: <strong className="text-emerald-300">{String(latestTap.focusSkill || '').toUpperCase()}</strong> • {latestTap.targetItem} ×{latestTap.repeatQty}</span>
              <span className="text-slate-400">{latestTap.deviceOrigin || detectDeviceLabel(latestTap.userAgent)} • {latestTap.createdAt ? new Date(latestTap.createdAt).toLocaleTimeString() : 'Live'}</span>
            </div>
                        {!latestDone && (
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-[10px] text-amber-300 truncate">
                  {latestTap.resumeTaskLabel ? ("🔄 Auto-resumes: " + latestTap.resumeTaskLabel) : "⏸️ Waiting to preempt active schedule"}
                </span>
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => handlePushTaskButton(latestTap)}
                  className="shrink-0 rounded-lg border border-emerald-400 bg-emerald-500/25 px-2.5 py-1 text-[10px] font-black text-emerald-100 hover:bg-emerald-500/35 cursor-pointer"
                >
                  🚀 Push Task
                </button>
              </div>
            )}
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={'h-full transition-all ' + (latestDone ? 'bg-emerald-400' : 'bg-gradient-to-r from-cyan-400 to-fuchsia-400')}
                style={{ width: Math.max(6, Math.min(100, Number(latestTap.completionPct || (latestDone ? 100 : 8)))) + '%' }}
              />
            </div>
          </div>
        ) : (
          <div className="mt-2.5 rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-[11px] text-slate-400">
            No NFC taps recorded yet on this account — tap any flashed physical tag on your phone or fire a synced preset below!
          </div>
        )}

        {/* ACCOUNT-SYNCED 1-CLICK PHYGITAL TAG TRIGGERS (WORKS ON ANY DEVICE!) */}
        <div className="mt-2.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-fuchsia-300">
              ⚡ Account-Bound NFC Tag Profiles (Trigger From Any Device):
            </span>
            {typeof onOpenTagProgrammer === 'function' && (
              <button
                type="button"
                onClick={onOpenTagProgrammer}
                className="rounded-lg border border-cyan-400/70 bg-cyan-500/20 px-2.5 py-1 text-[10px] font-black text-cyan-100 hover:bg-cyan-500/30 cursor-pointer"
              >
                📲 Open NFC Tag Programmer ▸
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {savedProfiles.slice(0, 4).map((p) => (
              <button
                key={p.id || p.tagId}
                type="button"
                disabled={busyId === (p.id || p.tagId)}
                onClick={() => handleTriggerPresetOrRetap(p)}
                className="rounded-xl border border-slate-700/90 bg-slate-900/90 p-2 text-left hover:border-fuchsia-400/70 transition cursor-pointer"
              >
                <div className="text-[10.5px] font-black text-fuchsia-300 truncate">{p.badge || ('📲 ' + p.tagId)}</div>
                <div className="text-[10px] text-slate-300 truncate">{String(p.skill || p.focusSkill || '').toUpperCase()} ×{p.qty || p.repeatQty}</div>
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <div className="mt-2 rounded-lg border border-cyan-400/40 bg-cyan-950/50 px-2.5 py-1.5 text-[10.5px] text-cyan-100">
            {feedback}
          </div>
        )}
      <OmniNfcPreemptConfirmModal
        promptData={pendingPreemptPrompt}
        busy={Boolean(busyId)}
        onConfirmStopAndStart={() => pendingPreemptPrompt && executeNfcDispatchWithMode(pendingPreemptPrompt.incomingTask, "preempt_and_resume")}
        onQueueAfterCurrent={() => pendingPreemptPrompt && executeNfcDispatchWithMode(pendingPreemptPrompt.incomingTask, "queue_after")}
        onCancel={() => setPendingPreemptPrompt(null)}
      />
      </div>
    );
  }

  // FULL DAILY REVIEW AUDIT LEDGER MODE (`mode === 'daily_review'`)
  return (
    <div id="daily-review-nfc-ledger" className="my-4 rounded-2xl border-2 border-cyan-400/55 bg-gradient-to-br from-[#050d1d] via-[#071428] to-[#0b0e22] p-4 sm:p-5 font-mono text-xs text-slate-100 shadow-[0_0_32px_rgba(34,211,238,0.16)]">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-cyan-500/25 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-cyan-300 bg-cyan-500/25 px-3 py-1 text-xs font-black text-cyan-100">
              📲 DAILY REVIEW • PHYGITAL NFC TAPS &amp; COMPLETION LEDGER
            </span>
            <span className="rounded-full border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-200">
              ☁️ Account-Synced ({authUser.email}) — All Devices
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-300">
            Real-time log of every physical NFC tag tap &amp; remote trigger tied to your Google account across phone, tablet, handheld, and desktop — with live bag/XP verification showing whether each triggered task has finished yet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'All (' + totalTaps + ')' },
            { id: 'in_progress', label: '⏳ In Progress (' + activeCount + ')' },
            { id: 'completed', label: '✅ Completed (' + completedCount + ')' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={'rounded-xl px-3 py-1.5 text-[11px] font-black border cursor-pointer ' + (filterStatus === tab.id ? 'border-cyan-400 bg-cyan-500/25 text-white' : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500')}
            >
              {tab.label}
            </button>
          ))}
          <button
            type="button"
            onClick={fetchAccountNfcTaps}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-cyan-200 hover:border-cyan-400 cursor-pointer"
          >
            {loading ? 'Syncing...' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {/* KPI SUMMARY STRIP */}
      <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
          <div className="text-[10px] font-bold uppercase text-slate-400">Total Account NFC Taps</div>
          <div className="mt-1 text-xl font-black text-white">{totalTaps}</div>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3">
          <div className="text-[10px] font-bold uppercase text-emerald-300">Completed Tasks</div>
          <div className="mt-1 text-xl font-black text-emerald-300">{completedCount}</div>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-3">
          <div className="text-[10px] font-bold uppercase text-amber-300">In-Progress / Pending</div>
          <div className="mt-1 text-xl font-black text-amber-300">{activeCount}</div>
        </div>
        <div className="rounded-xl border border-fuchsia-500/30 bg-fuchsia-950/25 p-3">
          <div className="text-[10px] font-bold uppercase text-fuchsia-300">Completion Rate</div>
          <div className="mt-1 text-xl font-black text-fuchsia-200">
            {totalTaps > 0 ? Math.round((completedCount / totalTaps) * 100) + '%' : '—'}
          </div>
        </div>
      </div>

      {feedback && (
        <div className="mt-3 rounded-xl border border-cyan-400/45 bg-cyan-950/50 px-3 py-2 text-[11.5px] text-cyan-100">
          {feedback}
        </div>
      )}

      {/* TAP EXECUTION ROWS */}
      <div className="mt-3.5 space-y-2">
        {filteredTaps.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-center text-slate-400">
            No NFC tap executions match this filter yet. Tap any flashed physical NFC Memecoin / OMNIcard on your phone or trigger a preset from OMNIscan / Phygital NFC!
          </div>
        ) : (
          filteredTaps.map((tap) => {
            const isDone = tap.status === 'completed' || Number(tap.completionPct || 0) >= 100;
            const pct = isDone ? 100 : Math.max(0, Math.min(99, Number(tap.completionPct || 0)));
            const doneUnits = isDone ? Number(tap.repeatQty || 1) : Number(tap.completedUnits || 0);
            const targetUnits = Math.max(1, Number(tap.repeatQty || 1));
            const tsStr = tap.createdAt ? new Date(tap.createdAt).toLocaleString() : 'Recent';
            const doneAtStr = tap.completedAt ? new Date(tap.completedAt).toLocaleTimeString() : '';

            return (
              <div
                key={tap.id}
                className={'rounded-xl border p-3 transition ' + (isDone ? 'border-emerald-500/40 bg-emerald-950/20' : 'border-amber-400/45 bg-slate-900/90')}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={'rounded-full px-2.5 py-0.5 text-[10.5px] font-black border ' + (isDone ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200' : 'border-amber-400 bg-amber-500/20 text-amber-200')}>
                      {isDone ? '✅ COMPLETED' : '⏳ IN PROGRESS (' + pct + '%)'}
                    </span>
                    <span className="font-black text-white text-xs">
                      {tap.productName || 'Phygital NFC Product'}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10.5px] text-cyan-300 font-bold">
                      Tag: {tap.tagId || 'NFC-TAG'}
                    </span>
                    <span className="rounded bg-slate-800/80 px-2 py-0.5 text-[10px] text-slate-300">
                      {tap.deviceOrigin || detectDeviceLabel(tap.userAgent)}
                    </span>
                  </div>

                  <div className="text-[10.5px] text-slate-400">
                    Tapped: {tsStr} {isDone && doneAtStr ? ('• Finished ' + doneAtStr) : ''}
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-5 text-[11px] text-slate-200">
                    Task: <strong className="text-emerald-300">{String(tap.focusSkill || 'hacking').toUpperCase()}</strong>
                    {' -> '}
                    <span className="text-cyan-200">{tap.targetItem || 'meme_coin'}</span>
                    {' • '}
                    <strong className="text-amber-200">{doneUnits} / {targetUnits} cycles</strong>
                    {tap.xpDelta > 0 ? <span className="ml-1.5 text-emerald-300">(+{tap.xpDelta.toLocaleString()} XP)</span> : null}
                  </div>

                  <div className="sm:col-span-4">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={'h-full transition-all ' + (isDone ? 'bg-emerald-400' : 'bg-gradient-to-r from-amber-400 via-cyan-400 to-fuchsia-400')}
                        style={{ width: Math.max(5, pct) + '%' }}
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                    {!isDone && (
                      <button
                        type="button"
                        disabled={busyId === tap.id}
                        onClick={() => handleMarkCompleted(tap.id)}
                        className="rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        ✓ Mark Done
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === tap.id}
                      onClick={() => handleTriggerPresetOrRetap(tap)}
                      className="rounded-lg border border-cyan-400/60 bg-cyan-500/15 px-2.5 py-1 text-[10.5px] font-bold text-cyan-100 hover:bg-cyan-500/25 cursor-pointer"
                    >
                      🚀 Push Task
                    </button>
                    <button
                      type="button"
                      disabled={busyId === tap.id}
                      onClick={() => executeNfcDispatchWithMode(tap, "preempt_and_resume")}
                      title="Force-push immediately (stops current task & auto-resumes when finished)"
                      className="rounded-lg border border-fuchsia-400/75 bg-fuchsia-500/20 px-2.5 py-1 text-[10.5px] font-black text-fuchsia-100 hover:bg-fuchsia-500/30 cursor-pointer"
                    >
                      ⚡ Force Now
                    </button>
                  </div>
                </div>

                {tap.resumeTaskLabel && !isDone && (
                  <div className="mt-1.5 text-[10.5px] text-amber-300 font-bold">
                    🔄 Auto-Resumes on 100% Completion: <span className="text-white">{tap.resumeTaskLabel}</span>
                  </div>
                )}
                {tap.tickSummary && (
                  <div className="mt-1.5 text-[10.5px] text-slate-400">
                    Dispatch Summary: <span className="text-slate-300">{tap.tickSummary}</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
      <OmniNfcPreemptConfirmModal
        promptData={pendingPreemptPrompt}
        busy={Boolean(busyId)}
        onConfirmStopAndStart={() => pendingPreemptPrompt && executeNfcDispatchWithMode(pendingPreemptPrompt.incomingTask, "preempt_and_resume")}
        onQueueAfterCurrent={() => pendingPreemptPrompt && executeNfcDispatchWithMode(pendingPreemptPrompt.incomingTask, "queue_after")}
        onCancel={() => setPendingPreemptPrompt(null)}
      />
    </div>
  );
}