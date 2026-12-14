import React, { useState } from 'react';
import { subscribeToAuthChanges, ensureRecruitIdToken } from '../firebase';
import { evaluateAgentControlAccess } from '../utils/agentOwnershipGuard.js';
import EventShadowPacer from './EventShadowPacer.jsx';

const QUICK_SEQUENCE_RECIPES = [
  { label: '🍲 Refine River Eel Stock', kind: 'craft', target: 'refine_river_eel_stock', skill: 'cooking', qty: 25 },
  { label: '🍅 Cook Rooftop Tomato Soup', kind: 'craft', target: 'rooftop_tomato_soup', skill: 'cooking', qty: 25 },
  { label: '🍄 Harvest Mycelium Nursery', kind: 'gather', target: 'mycelium_nursery', skill: 'farming', qty: 100 },
  { label: '🍅 Harvest Rooftop Tomato Bed', kind: 'gather', target: 'rooftop_tomato_bed', skill: 'farming', qty: 100 },
  { label: '🪙 Hack Crypto Terminal (Memecoin)', kind: 'gather', target: 'crypto_terminal', skill: 'hacking', qty: 50 },
  { label: '⚙️ Refine Cipher Module (Lv.21+)', kind: 'craft', target: 'refine_cipher_module', skill: 'hacking', qty: 25 }
];

export default function OmniQtySequencerDeck({ defaultAgent = 'DigiWonka' }) {
  const [authUser, setAuthUser] = useState(null);
  const [actionKind, setActionKind] = useState('craft');
  const [skillId, setSkillId] = useState('cooking');
  const [targetId, setTargetId] = useState('rooftop_tomato_soup');
  const [repeatCount, setRepeatCount] = useState(25);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  React.useEffect(() => {
    const unsub = subscribeToAuthChanges((u) => setAuthUser(u || null));
    return () => { if (typeof unsub === 'function') unsub(); };
  }, []);

  const gate = evaluateAgentControlAccess({ authUser, agentName: defaultAgent });

  const handleArmSequencer = async () => {
    if (!gate.allowed) {
      setStatusMsg('🔒 ' + gate.message);
      return;
    }
    setBusy(true);
    const cleanQty = Math.max(1, Math.min(5000, Number(repeatCount) || 1));
    setStatusMsg('🔁 Arming ' + cleanQty + '× ' + targetId + ' (' + skillId.toUpperCase() + ') sequence on ' + defaultAgent + '...');
    try {
      let idTok = '';
      try { idTok = await ensureRecruitIdToken({ allowInteractiveFallback: false }); } catch {}
      const res = await fetch('/api/mcity/nfc-trigger-task', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idTok ? { Authorization: 'Bearer ' + idTok } : {})
        },
        body: JSON.stringify({
          tagId: 'QTY-SEQ-' + cleanQty + 'X',
          product: '×' + cleanQty + ' Sequencer (' + targetId + ')',
          task: 'custom_sequencer',
          skill: skillId,
          item: targetId,
          qty: Math.min(500, cleanQty),
          pinFocus: true,
          deviceOrigin: '🔁 ×Qty Sequencer Deck'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) throw new Error(data?.error || ('HTTP ' + res.status));
      setStatusMsg('✅ Armed ' + cleanQty + '× ' + targetId + ' -> ' + (data.tickSummary || 'Running live & tracked in Daily Review!'));
    } catch (err) {
      setStatusMsg('❌ ' + (err?.message || err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 my-3 font-mono text-xs text-slate-100">
      <div className="rounded-2xl border-2 border-indigo-400/55 bg-gradient-to-br from-[#060d1f] via-[#09132a] to-[#110c24] p-4 sm:p-5 shadow-[0_0_32px_rgba(99,102,241,0.18)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-500/25 pb-3">
          <div>
            <span className="rounded-lg border border-indigo-300 bg-indigo-500/25 px-3 py-1 text-xs font-black text-indigo-100">
              🔁 ×QTY REPEAT SEQUENCER (1× – 5,000× DETERMINISTIC BATCH ENGINE)
            </span>
            <p className="mt-1.5 text-[11px] text-slate-300">
              Queue an exact N-cycle gather or workstation batch on <strong className="text-cyan-300">{defaultAgent}</strong> without overlapping active actions — automatically logged in your cross-device Daily Review completion ledger.
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {QUICK_SEQUENCE_RECIPES.map((r) => (
            <button
              key={r.target}
              type="button"
              onClick={() => { setActionKind(r.kind); setSkillId(r.skill); setTargetId(r.target); setRepeatCount(r.qty); }}
              className={"text-left rounded-xl border p-2.5 transition cursor-pointer " + (targetId === r.target ? "border-emerald-400 bg-emerald-950/45" : "border-slate-800 bg-slate-900/80 hover:border-indigo-400/60")}
            >
              <div className="font-black text-white text-[11.5px]">{r.label}</div>
              <div className="mt-0.5 text-[10px] text-cyan-300">{r.skill.toUpperCase()} • {r.kind.toUpperCase()} • Default ×{r.qty}</div>
            </button>
          ))}
        </div>

        <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Action Type</label>
            <select value={actionKind} onChange={(e) => setActionKind(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-cyan-200">
              <option value="craft">CRAFT / REFINE</option>
              <option value="gather">GATHER / HARVEST / HACK</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Skill Track</label>
            <input type="text" value={skillId} onChange={(e) => setSkillId(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-emerald-300 font-bold" />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Recipe / Source ID</label>
            <input type="text" value={targetId} onChange={(e) => setTargetId(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white" />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Repeat Qty (1–5000×)</label>
            <div className="flex gap-1.5">
              <input type="number" min="1" max="5000" value={repeatCount} onChange={(e) => setRepeatCount(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-amber-300 font-bold" />
              <button type="button" disabled={busy} onClick={handleArmSequencer} className="shrink-0 rounded-xl border-2 border-emerald-400 bg-emerald-500/25 px-3.5 py-2 text-xs font-black text-emerald-100 hover:bg-emerald-500/35 cursor-pointer">
                {busy ? '...' : '▶ Run ×Qty'}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-slate-400 mr-1">Quick Multipliers:</span>
          {[10, 25, 50, 100, 250, 500].map((n) => (
            <button key={n} type="button" onClick={() => setRepeatCount(n)} className={"rounded-lg border px-2.5 py-1 text-[10.5px] font-bold cursor-pointer " + (Number(repeatCount) === n ? "border-amber-400 bg-amber-500/25 text-amber-100" : "border-slate-700 bg-slate-900 text-slate-300")}>
              ×{n}
            </button>
          ))}
        </div>

        {statusMsg && (
          <div className="mt-3 rounded-xl border border-cyan-400/45 bg-cyan-950/50 px-3 py-2 text-[11.5px] text-cyan-100">
            {statusMsg}
          </div>
        )}
      </div>
      <EventShadowPacer defaultExpanded={true} />
    </div>
  );
}
