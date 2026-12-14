import React from 'react';

export default function OmniNfcPreemptConfirmModal({
  promptData,
  busy = false,
  onConfirmStopAndStart,
  onQueueAfterCurrent,
  onCancel
}) {
  if (!promptData) return null;
  const inc = promptData.incomingTask || promptData;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 font-mono">
      <div className="w-full max-w-lg rounded-2xl border-2 border-fuchsia-400 bg-gradient-to-br from-[#080e22] via-[#0d142c] to-[#1a0b26] p-5 text-xs text-slate-100 shadow-[0_0_50px_rgba(217,70,239,0.35)]">
        <div className="flex items-center justify-between gap-2 border-b border-fuchsia-500/30 pb-3">
          <span className="rounded-lg border border-fuchsia-300 bg-fuchsia-500/25 px-3 py-1 text-xs font-black text-fuchsia-100">
            📲 NFC TAG SCANNED • ACTIVE TASK DETECTED
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-slate-500 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <p className="mt-3 text-[12px] leading-relaxed text-slate-200">
          An active task is currently running on your operative. Do you want to <strong className="text-amber-300">stop the current task</strong> and start the scanned NFC tag task now?
        </p>

        <div className="mt-3 space-y-2">
          <div className="rounded-xl border border-amber-400/45 bg-amber-950/35 p-3">
            <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">⏸️ Current Running Task (Will Pause &amp; Auto-Resume After):</div>
            <div className="mt-1 text-xs font-bold text-white">{promptData.currentTaskLabel || "Active Operative Task"}</div>
          </div>

          <div className="rounded-xl border border-cyan-400/50 bg-cyan-950/35 p-3">
            <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">🚀 New Scanned NFC Task To Start:</div>
            <div className="mt-1 text-xs font-black text-white">
              {inc.productName || inc.product || "Phygital NFC Tag"} <span className="text-cyan-300">[{inc.tagId || inc.tagLabel}]</span>
            </div>
            <div className="mt-1 text-[11px] text-emerald-300 font-bold">
              {String(inc.focusSkill || inc.skill || "hacking").toUpperCase()} &rarr; {inc.targetItem || inc.item || "meme_coin"} &times;{inc.repeatQty || inc.qty || 25} cycles
            </div>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-emerald-400/35 bg-emerald-950/30 px-3 py-2 text-[11px] text-emerald-200">
          🔄 <strong>Guaranteed Auto-Resume:</strong> As soon as all <strong>{inc.repeatQty || inc.qty || 25}&times;</strong> cycles finish, your operative automatically restores and resumes <strong>{promptData.currentTaskLabel || "your previous task"}</strong>!
        </div>

        <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-slate-300 hover:border-slate-500 cursor-pointer"
          >
            Keep Current Task
          </button>
          {typeof onQueueAfterCurrent === "function" && (
            <button
              type="button"
              disabled={busy}
              onClick={onQueueAfterCurrent}
              className="rounded-xl border border-cyan-400/70 bg-cyan-500/20 px-3.5 py-2.5 text-xs font-black text-cyan-100 hover:bg-cyan-500/30 cursor-pointer"
            >
              📥 Queue After Current
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onConfirmStopAndStart}
            className="rounded-xl border-2 border-emerald-400 bg-gradient-to-r from-emerald-600/80 to-cyan-600/80 px-4 py-2.5 text-xs font-black text-white shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:brightness-110 cursor-pointer"
          >
            {busy ? "⚡ Switching Task..." : "🛑 Stop Current & Start New (Auto-Resume)"}
          </button>
        </div>
      </div>
    </div>
  );
}
