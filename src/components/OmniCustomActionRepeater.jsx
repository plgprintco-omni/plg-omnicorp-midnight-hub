import React, { useState, useEffect, useCallback } from 'react';
import { McityItemIcon } from '../utils/mcityItemIcons';

const PRESET_COUNTS = [1, 5, 10, 20, 50, 100, 250];

const QUICK_REPEAT_TEMPLATES = [
  { id: 'cook_fish', label: 'Cook Fish (Outdoor)', kind: 'craft', recipeId: 'cook_fish', itemId: 'cooked_fish' },
  { id: 'refine_river_eel_stock', label: 'Refine River Eel Stock', kind: 'craft', recipeId: 'refine_river_eel_stock', itemId: 'river_eel_stock' },
  { id: 'encode_data_chip', label: 'Craft Data Chip', kind: 'craft', recipeId: 'encode_data_chip', itemId: 'data_chip' },
  { id: 'build_cinder_decoder', label: 'Build Cinder Decoder', kind: 'craft', recipeId: 'build_cinder_decoder', itemId: 'cinder_decoder' },
  { id: 'refine_flux_conductor', label: 'Refine Flux Conductor', kind: 'craft', recipeId: 'refine_flux_conductor', itemId: 'flux_conductor' },
  { id: 'gather_fishing', label: 'Fish Canal Eddy (Raw Fish/Eel)', kind: 'gather', sourceId: 'canal_eddy', skillId: 'fishing', itemId: 'canal_carp' },
  { id: 'gather_farming', label: 'Harvest Mycelium / Crops', kind: 'gather', sourceId: 'mycelium_nursery', skillId: 'farming', itemId: 'mushroom' },
  { id: 'gather_scavenging', label: 'Scavenge Refuse Salvage', kind: 'gather', sourceId: 'arcology_refuse_dock', skillId: 'scavenging', itemId: 'ceramic_fragment' },
  { id: 'eat_ration', label: 'Eat Ration', kind: 'eat', itemId: 'cooked_fish' },
  { id: 'custom_trade', label: 'Post Trade Hall Listing (1–5 Slots)', kind: 'offer_trade', itemId: 'copper_bolt' }
];

export function OmniCustomActionRepeater({ user }) {
  const [selectedTemplateId, setSelectedTemplateId] = useState('cook_fish');
  const [customActionKind, setCustomActionKind] = useState('craft');
  const [customTargetSlug, setCustomTargetSlug] = useState('cook_fish');
  const [tradeGiveQty, setTradeGiveQty] = useState(100);
  const [tradeWantCrystals, setTradeWantCrystals] = useState(3500);
  const [repeatCount, setRepeatCount] = useState(20);
  const [activeJob, setActiveJob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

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

  const pollRepeatQueue = useCallback(async () => {
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/hosted-brain', { headers });
      const data = await res.json();
      if (res.ok && data.ok && data.brain) {
        setActiveJob(data.brain.queuedRepeatJob || null);
      }
    } catch {}
  }, [getHeaders]);

  useEffect(() => {
    pollRepeatQueue();
    const iv = setInterval(pollRepeatQueue, 12000);
    return () => clearInterval(iv);
  }, [pollRepeatQueue]);

  const handleSelectTemplate = (tplId) => {
    setSelectedTemplateId(tplId);
    const hit = QUICK_REPEAT_TEMPLATES.find((t) => t.id === tplId);
    if (!hit) return;
    setCustomActionKind(hit.kind);
    if (hit.kind === 'craft') setCustomTargetSlug(hit.recipeId);
    else if (hit.kind === 'gather') setCustomTargetSlug(hit.sourceId);
    else if (hit.kind === 'offer_trade') {
      setCustomTargetSlug(hit.itemId);
      setRepeatCount((prev) => Math.min(5, Math.max(1, prev)));
    }
  };

  const handleLaunchRepeatAction = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const headers = await getHeaders();
      const tpl = QUICK_REPEAT_TEMPLATES.find((t) => t.id === selectedTemplateId);
      const cleanSlug = customTargetSlug.trim().toLowerCase();

      if (customActionKind === 'offer_trade') {
        const slotsToPost = Math.max(1, Math.min(5, Number(repeatCount) || 1));
        const res = await fetch('/api/mcity/post-trade', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            giveItemId: cleanSlug || 'copper_bolt',
            giveQuantity: Math.max(1, Number(tradeGiveQty) || 1),
            wantItemId: 'crystal',
            wantQuantity: Math.max(1, Number(tradeWantCrystals) || 10),
            repeatCount: slotsToPost
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Trade post failed');
        setStatusMsg(
          `✓ Posted ${data.postedCount}x Trade Hall listing(s): ${tradeGiveQty}x ${cleanSlug} for ${tradeWantCrystals}c!`
        );
        return;
      }

      let actionObj = { kind: customActionKind };
      if (customActionKind === 'craft') {
        actionObj = { kind: 'craft', recipeId: cleanSlug, batches: 1 };
      } else if (customActionKind === 'gather') {
        actionObj = {
          kind: 'gather',
          sourceId: cleanSlug,
          skillId: tpl?.skillId || 'farming'
        };
      } else if (customActionKind === 'eat') {
        actionObj = { kind: 'eat' };
      } else if (customActionKind === 'perform_job') {
        actionObj = { kind: 'perform_job', ...(cleanSlug ? { jobId: cleanSlug } : {}) };
      }

      const res = await fetch('/api/mcity/execute-repeated-action', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          repeatCount: Math.max(1, Math.min(5000, Number(repeatCount) || 1)),
          label: `${customActionKind.toUpperCase()} ${cleanSlug || ''}`.trim(),
          action: actionObj
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to launch custom repeat action');
      setActiveJob(data.job || null);
      setStatusMsg(data.summary || `✓ Launched ${repeatCount}x ${cleanSlug}!`);
    } catch (err) {
      setStatusMsg(`✗ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCancelRepeat = async () => {
    setBusy(true);
    try {
      const headers = await getHeaders();
      await fetch('/api/mcity/execute-repeated-action', {
        method: 'POST',
        headers,
        body: JSON.stringify({ cancel: true })
      });
      setActiveJob(null);
      setStatusMsg('⏹️ Stopped custom repeat queue — returning to standard 24/7 skill schedule.');
    } catch {}
    setBusy(false);
  };

  const activeTpl = QUICK_REPEAT_TEMPLATES.find((t) => t.id === selectedTemplateId);
  const pct =
    activeJob && activeJob.targetRuns > 0
      ? Math.min(100, Math.round((Number(activeJob.completedRuns || 0) / Number(activeJob.targetRuns)) * 100))
      : 0;

  return (
    <section className="my-3 rounded-2xl border border-cyan-500/40 bg-gradient-to-r from-[#060d1a] via-[#07111e] to-[#060c16] p-4 font-mono text-zinc-100 shadow-[0_0_30px_rgba(34,211,238,0.1)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <McityItemIcon itemId={customTargetSlug || activeTpl?.itemId || 'data_chip'} size={24} />
          <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-300">
            🔁 CUSTOM ITEM &amp; ACTION QUANTITY SEQUENCER (RUN × TIMES)
          </span>
          {activeJob && activeJob.status === 'active' && (
            <span className="rounded-full border border-emerald-400 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-100">
              ACTIVE: {activeJob.completedRuns}/{activeJob.targetRuns}× ({pct}%)
            </span>
          )}
        </div>

        {activeJob && activeJob.status === 'active' && (
          <button
            type="button"
            onClick={handleCancelRepeat}
            disabled={busy}
            className="rounded-lg border border-rose-400/70 bg-rose-500/20 px-2.5 py-1 text-[10px] font-extrabold text-rose-100 hover:bg-rose-500/35"
          >
            ⏹️ Stop Queue ({activeJob.completedRuns}/{activeJob.targetRuns})
          </button>
        )}
      </div>

      <form onSubmit={handleLaunchRepeatAction} className="mt-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end text-xs">
        <div className="md:col-span-3">
          <label className="block text-[10px] text-zinc-400 mb-1">Preset Item / Action</label>
          <select
            value={selectedTemplateId}
            onChange={(e) => handleSelectTemplate(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100 focus:border-cyan-400 focus:outline-none"
          >
            {QUICK_REPEAT_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-[10px] text-zinc-400 mb-1">Action Type</label>
          <select
            value={customActionKind}
            onChange={(e) => setCustomActionKind(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-cyan-200 focus:border-cyan-400 focus:outline-none"
          >
            <option value="craft">⚒️ Craft / Cook</option>
            <option value="gather">🌾 Gather / Harvest</option>
            <option value="offer_trade">💎 Post Trade Listing</option>
            <option value="eat">🍲 Eat Ration</option>
            <option value="perform_job">⚙️ Station Job</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-[10px] text-zinc-400 mb-1">
            {customActionKind === 'craft'
              ? 'Recipe ID (e.g. cook_fish, encode_data_chip)'
              : customActionKind === 'gather'
                ? 'Source ID (e.g. canal_eddy, mycelium_nursery)'
                : customActionKind === 'offer_trade'
                  ? 'Item ID to Sell (e.g. copper_bolt)'
                  : 'Target / Optional Slug'}
          </label>
          <input
            type="text"
            value={customTargetSlug}
            onChange={(e) => setCustomTargetSlug(e.target.value)}
            placeholder="recipeId / sourceId / itemId"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-[10px] text-emerald-300 font-bold mb-1">
            How Many Times (×)
          </label>
          <input
            type="number"
            min="1"
            max={customActionKind === 'offer_trade' ? 5 : 5000}
            value={repeatCount}
            onChange={(e) => setRepeatCount(Math.max(1, Number(e.target.value) || 1))}
            className="w-full rounded-lg border border-emerald-400/70 bg-zinc-950 px-2.5 py-1.5 text-center font-extrabold text-emerald-200 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl border border-emerald-400 bg-emerald-500/25 px-3 py-1.5 font-extrabold text-emerald-100 hover:bg-emerald-500/40 disabled:opacity-50"
          >
            {busy ? '⚡ RUNNING...' : `⚡ Run ×${repeatCount}`}
          </button>
        </div>
      </form>

      {customActionKind === 'offer_trade' && (
        <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border border-amber-500/30 bg-amber-950/15 p-2.5 text-xs">
          <div>
            <label className="block text-[10px] text-zinc-400">Stack Qty Per Slot</label>
            <input
              type="number"
              min="1"
              value={tradeGiveQty}
              onChange={(e) => setTradeGiveQty(Math.max(1, Number(e.target.value) || 1))}
              className="mt-0.5 w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-[10px] text-amber-300">Ask Crystals Per Slot</label>
            <input
              type="number"
              min="1"
              value={tradeWantCrystals}
              onChange={(e) => setTradeWantCrystals(Math.max(1, Number(e.target.value) || 1))}
              className="mt-0.5 w-full rounded border border-amber-500/50 bg-zinc-900 px-2 py-1 text-amber-200 font-bold"
            />
          </div>
          <div className="col-span-2 flex items-center text-[11px] text-zinc-300">
            Uses fresh Direct-Control Lease auto-refresh (immune to Observer HTTP 403) &amp; enforces &quot;Never send Crystal&quot;.
          </div>
        </div>
      )}

      {/* Quick Multiplier Preset Pills */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-zinc-500">Quick Qty:</span>
          {PRESET_COUNTS.map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => setRepeatCount(customActionKind === 'offer_trade' ? Math.min(5, cnt) : cnt)}
              className={`rounded-md border px-2 py-0.5 font-bold transition ${
                repeatCount === cnt
                  ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ×{cnt}
            </button>
          ))}
        </div>

        {statusMsg && <span className="text-cyan-200 font-semibold">{statusMsg}</span>}
      </div>

      {activeJob && activeJob.status === 'active' && (
        <div className="mt-2.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900 border border-zinc-800">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

export default OmniCustomActionRepeater;