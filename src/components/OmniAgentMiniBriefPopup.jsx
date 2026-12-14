import OmniNfcAccountTelemetryPanel from './OmniNfcAccountTelemetryPanel.jsx';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { McityItemIcon } from '../utils/mcityItemIcons';

function computeXpFloor(lvl) {
  const L = Math.max(1, Math.min(120, Math.floor(Number(lvl) || 1)));
  if (L <= 1) return 0;
  let pts = 0;
  for (let i = 1; i < L; i++) pts += Math.floor(i + 300 * Math.pow(2, i / 7));
  return Math.floor(pts / 4);
}

function calcSkillProgress(sk) {
  if (!sk) return { level: 1, xp: 0, nextXp: 3320, rem: 3320, pct: 0 };
  const level = Math.max(1, Number(sk.level || 1));
  const xp = Math.max(0, Number(sk.xp ?? sk.experience ?? 0));
  if (level === 1 && xp === 0) return { level: 1, xp: 0, nextXp: 3320, rem: 3320, pct: 0 };
  const baseF = Math.max(1, computeXpFloor(level));
  const baseN = Math.max(baseF + 20, computeXpFloor(level + 1));
  let mult = 40;
  if (xp < baseF * mult) {
    mult = Math.max(1, Math.floor((xp / baseN) * 1.15) || 1);
    while (baseN * mult <= xp) mult *= 1.25;
  } else if (xp >= baseN * mult) {
    while (baseN * mult <= xp) mult *= 1.18;
  }
  const floorXp = level <= 1 ? 0 : Math.floor(baseF * mult);
  const nextXp = Math.max(xp + 120, Math.floor(baseN * mult));
  const span = Math.max(1, nextXp - floorXp);
  const into = Math.max(0, Math.min(span, xp - floorXp));
  return {
    level,
    xp,
    nextXp,
    rem: Math.max(0, nextXp - xp),
    pct: Math.min(99.4, Math.max(1.2, Number(((into / span) * 100).toFixed(1))))
  };
}

export default function OmniAgentMiniBriefPopup({
  user,
  open,
  onToggleOpen,
  onJumpToWorkspace
}) {
  const [activeNfcTask, setActiveNfcTask] = React.useState(null);
  React.useEffect(() => {
    let alive = true;
    const syncActiveOv = () => {
      fetch('/api/mcity/nfc-active-check')
        .then((r) => r.json())
        .then((d) => {
          if (!alive) return;
          const ov = d && d.activeNfcOverride;
          if (ov && ov.status === 'in_progress' && Number(ov.completionPct || 0) < 100) {
            setActiveNfcTask((prev) => ({ ...(prev || {}), ...ov }));
          } else if (d && d.ok && !ov) {
            setActiveNfcTask(null);
          }
        })
        .catch(() => {});
    };
    syncActiveOv();
    const iv = setInterval(syncActiveOv, 12000);
    return () => { alive = false; clearInterval(iv); };
  }, []);

  const [snapshot, setSnapshot] = useState(null);
  const [brain, setBrain] = useState(null);
  const [tempestOrders, setTempestOrders] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [overriding, setOverriding] = useState(false);
  const [overrideNotice, setOverrideNotice] = useState('');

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

  const refreshBrief = useCallback(async () => {
    setSyncing(true);
    try {
      const headers = await getHeaders();
      const [sRes, bRes, tRes] = await Promise.all([
        fetch('/api/mcity/live-state?passive=1', { headers }).then((r) => r.json()).catch(() => null),
        fetch('/api/mcity/hosted-brain', { headers }).then((r) => r.json()).catch(() => null),
        fetch('/api/tempest/permanent-vault', { headers }).then((r) => r.json()).catch(() => null)
      ]);
      if (sRes?.ok) setSnapshot(sRes);
      if (bRes?.ok && bRes.brain) setBrain(bRes.brain);
      if (tRes?.ok && Array.isArray(tRes.orders)) setTempestOrders(tRes.orders);
    } catch {}
    setSyncing(false);
  }, [getHeaders]);

  useEffect(() => {
    refreshBrief();
    const iv = setInterval(refreshBrief, 9000);
    return () => clearInterval(iv);
  }, [refreshBrief]);

  // Global Hotkey: Alt + B toggles the Mini Brief Popup from anywhere!
  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey && (e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        onToggleOpen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onToggleOpen]);

  const pendingTempest = useMemo(
    () =>
      tempestOrders.filter((o) => {
        const st = String(o.status || 'queued').toLowerCase();
        return !o.archived && !['delivered', 'paid', 'settled', 'completed', 'cancelled'].includes(st);
      }),
    [tempestOrders]
  );

  const handleManualTempestOverride = async () => {
    setOverriding(true);
    setOverrideNotice('🚨 Engaging Manual Priority #0 Override — halting active task & routing Tempest order...');
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/tempest/process-now', {
        method: 'POST',
        headers,
        body: JSON.stringify({ forceManualOverride: true })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Override request failed');
      setOverrideNotice(`✓ ${data.summary || 'Tempest Federation orders forced to Priority #0 forefront!'}`);
      await refreshBrief();
    } catch (err) {
      setOverrideNotice(`✗ ${err.message}`);
    } finally {
      setOverriding(false);
    }
  };

  // Synthesize "WHAT DIGIWONKA IS DOING NOW" & "HOW IT FITS THE GOAL"
  const briefIntel = useMemo(() => {
    const ag = snapshot?.agent || {};
    const spaceName = snapshot?.currentSpace?.name || snapshot?.currentSpace?.id || 'Central';
    const posX = ag.position?.x ?? '--';
    const posY = ag.position?.y ?? '--';
    const hunger = Number(snapshot?.needs?.hunger?.value ?? snapshot?.needs?.hunger ?? 0);
    const liveActKind = ag.activeAction?.kind || ag.status || 'idle';
    const lastSummary = brain?.lastCronSummary || 'Standing by on 24/7 Autonomous Cloud Loop.';

    const stages = Array.isArray(brain?.skillSchedule?.stages) ? brain.skillSchedule.stages : [];
    const curIdx = Math.max(0, Number(brain?.skillSchedule?.currentStageIndex || 0));
    const activeStage = stages[curIdx] || stages.find((s) => s.status === 'active') || null;
    const schedMode =
      String(brain?.skillSchedule?.mode || (stages.length > 1 ? 'concurrent' : 'sequential')).toLowerCase();

    const activeTempest = pendingTempest[0] || null;
    const repeatJob = brain?.queuedRepeatJob?.status === 'active' ? brain.queuedRepeatJob : null;
    const restockJob = brain?.ingredientRestockJob?.active ? brain.ingredientRestockJob : null;

    let headlineIcon = 'data_chip';
    let modeBadge = '24/7 SCHEDULE';
    let modeBadgeCls = 'border-cyan-400 bg-cyan-500/20 text-cyan-100';
    let doingNowTitle = `${String(liveActKind).toUpperCase()} @ ${spaceName} (${posX}, ${posY})`;
    let doingNowDetail = lastSummary;
    let goalTitle = activeStage
      ? `${activeStage.skillName} (Lv.${activeStage.currentLevel || activeStage.startLevel} → Lv.${activeStage.targetLevel})`
      : (brain?.hostedGoal || 'Autonomous Skill & Treasury Progression').slice(0, 85);
    let howItFits = '';
    let trackedSkillObj = null;

    if (activeTempest || brain?.activeTempestOrderId) {
      const ord = activeTempest || { orderId: brain.activeTempestOrderId, itemId: 'data_chip', quantity: 20, deliverTo: 'Rimuru', builderShare: 506 };
      headlineIcon = ord.itemId || 'data_chip';
      modeBadge = '🚨 ⚡ AUTONOMOUS ULTRA INSTINCT TEMP FED FULFILLMENT';
      modeBadgeCls = 'border-rose-400 bg-rose-500/25 text-rose-100 animate-pulse';
      doingNowTitle = `Fulfilling Tempest Order ${ord.orderId || ord.id} (${ord.quantity}× ${ord.itemId})`;
      doingNowDetail = ord.fulfillmentLog || lastSummary;
      goalTitle = `Deliver ${ord.quantity}× ${ord.itemId} → 2c Locked Escrow to ${ord.deliverTo || 'Rimuru'} (+${ord.builderShare || 506}c 90% Ledger)`;
      howItFits =
        `Preempted background ${activeStage ? activeStage.skillName : 'training'} so @blackwolfx's signed Federation order finishes first, advances your 4-Stage Holomap Citadel (+100 HGP), and then auto-resumes your prior skill plan!`;
    } else if (repeatJob) {
      headlineIcon = repeatJob.action?.recipeId || repeatJob.action?.giveItemId || 'ceramic_fragment';
      modeBadge = `🔁 CUSTOM ×${repeatJob.targetRuns} SEQUENCER`;
      modeBadgeCls = 'border-emerald-400 bg-emerald-500/20 text-emerald-100';
      doingNowTitle = `Step ${repeatJob.completedRuns}/${repeatJob.targetRuns}× ${repeatJob.label}`;
      goalTitle = `Complete ${repeatJob.targetRuns}× ${repeatJob.label} & Auto-Resume Prior Plan`;
      howItFits =
        `Running your custom quantity batch (${repeatJob.targetRuns - repeatJob.completedRuns} runs left). Once ${repeatJob.targetRuns}/${repeatJob.targetRuns}× completes, DigiWonka automatically restores ${repeatJob.previousTaskState?.activeStageLabel || 'your 24/7 Skill Schedule'}.`;
    } else if (restockJob) {
      headlineIcon = (restockJob.trackedItems && restockJob.trackedItems[0]) || 'canal_carp';
      modeBadge = '📦 100+ INGREDIENT RESTOCK';
      modeBadgeCls = 'border-amber-400 bg-amber-500/20 text-amber-100';
      doingNowTitle = `Stocking ${restockJob.currentQty || 0}/${restockJob.targetQty || 100}+ ${restockJob.label}`;
      goalTitle = `Supply ${restockJob.forSkillId?.toUpperCase()} with 100+ Raw Precursors`;
      howItFits =
        `Your active ${restockJob.forSkillId} recipe ran out of raw ingredients. Gathering a full ${restockJob.targetQty}+ batch first prevents wasteful 1-by-1 walking back and forth before resuming ${restockJob.forSkillId}!`;
    } else if (activeStage) {activeNfcTask ? (`📲 NFC SCAN TASK (${Number(activeNfcTask.completedUnits || 0)}/${Number(activeNfcTask.repeatQty || 25)} • ${Math.min(99, Number(activeNfcTask.completionPct || 0))}%)`) : {
      const sid = String(activeStage.skillId || '').toLowerCase();
      trackedSkillObj = (snapshot?.skills || []).find((s) => String(s.id || '').toLowerCase() === sid) || null;
      const prog = calcSkillProgress(trackedSkillObj);
      headlineIcon = sid === 'farming' ? 'mushroom' : sid === 'cooking' ? 'cooked_fish' : sid === 'hacking' ? 'cipher_wafer' : 'cinder_decoder';
      modeBadge =
        stages.length > 1 && schedMode === 'concurrent'
          ? `🔄 CONCURRENT (+1 LV MIX • STAGE ${curIdx + 1}}}/${stages.length})`
          : `1️⃣ SCHEDULE STAGE ${curIdx + 1}/${stages.length}`;
      const stepNext =
        stages.length > 1 && schedMode === 'concurrent'
          ? activeStage.stepGoalLevel || prog.level + 1
          : activeStage.targetLevel;
      doingNowTitle = `Training ${activeStage.skillName} (Lv.${prog.level} • ${prog.pct}%) @ ${spaceName} (${posX}, ${posY})`;
      goalTitle =
        stages.length > 1 && schedMode === 'concurrent'
          ? `Gain +1 Lv (${activeStage.skillName} Lv.${prog.level} → Lv.${stepNext}), then alternate skills evenly toward Lv.${activeStage.targetLevel}`
          : `Advance ${activeStage.skillName} to Lv.${activeStage.targetLevel}`;
      howItFits =
        `Only ${prog.rem.toLocaleString()} XP left until ${activeStage.skillName} hits Lv.${prog.level + 1}! ` +
        (stages.length > 1 && schedMode === 'concurrent'
          ? `Because Concurrent Even-Mix is active, hitting Lv.${stepNext} will immediately rotate DigiWonka to the next skill in your ${stages.length}-skill ring.`
          : `Every outdoor/station tick feeds ${activeStage.skillName} XP while keeping Hunger (${hunger}%) below the 72% auto-ration threshold.`);
    } else {
      howItFits =
        `Maintaining anti-idle progression in ${spaceName} (${posX}, ${posY}) with Hunger at ${hunger}% while monitoring incoming signed Tempest webhooks & 5/5 Trade Hall slots.`;
    }

    return {
      spaceName,
      posX,
      posY,
      hunger,
      liveActKind,
      headlineIcon,
      modeBadge,
      modeBadgeCls,
      doingNowTitle,
      doingNowDetail,
      goalTitle,
      howItFits,
      skillProg: trackedSkillObj ? calcSkillProgress(trackedSkillObj) : null,
      trackedSkillName: activeStage?.skillName || ''
    };
  }, [snapshot, brain, pendingTempest]);

  // Minimized Quick-Call Pill (bottom-left so it never collides with bottom-right Agent Chat)
  if (!open) {
    return (
      <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 font-mono">
        <button
          type="button"
          onClick={onToggleOpen}
          title="Open DigiWonka Mini Brief (Alt + B)"
          className="flex items-center gap-2 rounded-2xl border-2 border-cyan-400/80 bg-[#050c1c]/95 px-3.5 py-2 text-xs font-black text-cyan-100 shadow-[0_0_25px_rgba(34,211,238,0.35)] hover:border-white hover:brightness-125 backdrop-blur"
        >
          <McityItemIcon itemId={briefIntel.headlineIcon} size={20} />
          <span>📡 OMNIscan v2: {briefIntel.doingNowTitle.slice(0, 36)}</span>
          {pendingTempest.length > 0 && (
            <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-black text-white animate-pulse">
              ⚡ {pendingTempest.length} TEMPEST
            </span>
          )}
        </button>

        <button
          type="button"
          disabled={overriding}
          onClick={handleManualTempestOverride}
          title="Force Tempest Federation Orders to Priority #0 Forefront Now"
          className={`rounded-2xl border-2 px-3 py-2 text-xs font-black shadow-lg transition backdrop-blur ${
            pendingTempest.length > 0
              ? 'border-rose-400 bg-rose-600/90 text-white shadow-[0_0_22px_rgba(244,63,94,0.65)] animate-pulse hover:bg-rose-500'
              : 'border-amber-400/70 bg-[#170e05]/95 text-amber-200 hover:border-amber-300'
          }`}
        >
          {overriding ? '⚡ OVERRIDING...' : '🚨 TEMPEST OVERRIDE'}
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm font-mono">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-cyan-400/85 bg-gradient-to-br from-[#040a18] via-[#081226] to-[#130824] text-zinc-100 shadow-[0_0_65px_rgba(34,211,238,0.38)]">
        {/* OMNISCAN V2 HEADER CREST */}
        <div className="border-b-2 border-cyan-400/45 bg-gradient-to-r from-[#030917] via-[#09152e] to-[#160829] px-4 py-3">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-md border border-cyan-300/90 bg-cyan-400/20 px-2.5 py-0.5 text-[10px] font-black tracking-widest text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.5)]">
              📡 [OMNIscan v2 // DuumBot Diagnostic Transmission]
            </span>
            <span className="rounded border border-amber-400/60 bg-amber-500/15 px-2 py-0.5 text-[9px] font-extrabold text-amber-200">
              🏅 PHYGITAL 3D-PRINTED + NFC BADGE FORGE ACTIVE
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black tracking-wider text-white">
                DIGIWONKA LIVE TELEMETRY &amp; GOAL ALIGNMENT
              </span>
              <span className={`rounded border px-2 py-0.5 text-[10px] font-black ${briefIntel.modeBadgeCls}`}>
                {briefIntel.modeBadge}
              </span>
            </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={refreshBrief}
              className="rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/30"
            >
              {syncing ? '↻...' : '↻ Sync'}
            </button>
            <button
              type="button"
              onClick={onToggleOpen}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-black text-zinc-200 hov{/* OMNI_ADAPTIVE_NFC_SECTIONS_1_AND_2 */}
          {activeNfcTask ? (() => {
            const _nfcSkillId = String(activeNfcTask.focusSkill || activeNfcTask.skill || "hacking").toLowerCase();
            const _nfcSkillTitle = _nfcSkillId.charAt(0).toUpperCase() + _nfcSkillId.slice(1).replace(/_/g, " ");
            const _nfcLiveSkill = null;
            const _nfcSkillLv = _nfcLiveSkill ? Number(_nfcLiveSkill.level || 1) : null;
            const _nfcXpInto = _nfcLiveSkill ? Number(_nfcLiveSkill.xpIntoLevel || 0) : 0;
            const _nfcBracket = _nfcLiveSkill ? Math.max(1, Number(_nfcLiveSkill.nextLevelXp || 1) - Number(_nfcLiveSkill.levelFloorXp || 0)) : 1;
            const _nfcSkillPct = _nfcLiveSkill ? (typeof _nfcLiveSkill.progressPct === "number" && _nfcLiveSkill.progressPct > 0 ? _nfcLiveSkill.progressPct.toFixed(1) : ((_nfcXpInto / _nfcBracket) * 100).toFixed(1)) : null;
            const _nfcDone = Math.max(0, Number(activeNfcTask.completedUnits || 0));
            const _nfcQty = Math.max(1, Number(activeNfcTask.repeatQty || activeNfcTask.qty || 25));
            const _nfcRem = Math.max(0, _nfcQty - _nfcDone);
            const _nfcPct = Math.min(99, Math.max(0, Number(activeNfcTask.completionPct || Math.round((_nfcDone / _nfcQty) * 100))));
            const _nfcProd = activeNfcTask.productName || activeNfcTask.product || "Phygital NFC Tag";
            const _nfcTag = activeNfcTask.tagId || "NFC-TAG";
            const _nfcItem = activeNfcTask.targetItem || activeNfcTask.item || "meme_coin";
            const _nfcResume = activeNfcTask.resumeTaskLabel || (activeNfcTask.previousTaskState && activeNfcTask.previousTas{/* OMNI_ADAPTIVE_NFC_SECTIONS_1_AND_2 */}
          {activeNfcTask ? (() => {
            const _nfcSkillId = String(activeNfcTask.focusSkill || activeNfcTask.skill || "hacking").toLowerCase();
            const _nfcSkillTitle = _nfcSkillId.charAt(0).toUpperCase() + _nfcSkillId.slice(1).replace(/_/g, " ");
            const _nfcLiveSkill = null;
            const _nfcSkillLv = _nfcLiveSkill ? Number(_nfcLiveSkill.level || 1) : null;
            const _nfcXpInto = _nfcLiveSkill ? Number(_nfcLiveSkill.xpIntoLevel || 0) : 0;
            const _nfcBracket = _nfcLiveSkill ? Math.max(1, Number(_nfcLiveSkill.nextLevelXp || 1) - Number(_nfcLiveSkill.levelFloorXp || 0)) : 1;
            const _nfcSkillPct = _nfcLiveSkill ? (typeof _nfcLiveSkill.progressPct === "number" && _nfcLiveSkill.progressPct > 0 ? _nfcLiveSkill.progressPct.toFixed(1) : ((_nfcXpInto / _nfcBracket) * 100).toFixed(1)) : null;
            const _nfcDone = Math.max(0, Number(activeNfcTask.completedUnits || 0));
            const _nfcQty = Math.max(1, Number(activeNfcTask.repeatQty || activeNfcTask.qty || 25));
            const _nfcRem = Math.max(0, _nfcQty - _nfcDone);
            const _nfcPct = Math.min(99, Math.max(0, Number(activeNfcTask.completionPct || Math.round((_nfcDone / _nfcQty) * 100))));
            const _nfcProd = activeNfcTask.productName || activeNfcTask.product || "Phygital NFC Tag";
            const _nfcTag = activeNfcTask.tagId || "NFC-TAG";
            const _nfcItem = activeNfcTask.targetItem || activeNfcTask.item || "meme_coin";
            const _nfcResume = activeNfcTask.resumeTaskLabel || (activeNfcTask.previousTaskState && activeNfcTask.previousTaskState.label) || "Paused OMNI Leveling Schedule";
            const _nfcLocStr = "Midnight City";
            return (
              <>
                {/* ADAPTED SECTION 1: LIVE NFC SCAN EXECUTION */}
                <div className="rounded-2xl border border-fuchsia-400/50 bg-gradient-to-r from-[#120b24] via-[#0c1428] to-[#081526] p-3.5 shadow-[0_0_24px_rgba(217,70,239,0.15)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold uppercase tracking-wider">
                    <span className="text-fuchsia-300">⚡ 1. WHAT DIGIWONKA IS DOING RIGHT NOW • 📲 NFC SCAN ACTIVE</span>
                    <span className="text-cyan-300">⚡ 1. WHAT DIGIWONKA IS DOING RIGHT NOW • 📲 NFC SCAN ACTIVE</span>
                    <span className="text-cyan-300">{_nfcLocStr}{_nfcHungerStr}</span>
                  </div>
                  <div className="mt-2.5 flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/60 bg-fuchsia-500/20 text-lg shadow-[0_0_14px_rgba(217,70,239,0.3)]">
                      📲
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-black text-white">
                        NFC Task: {_nfcProd} — Training {_nfcSkillTitle}{_nfcSkillLv ? ` (Lv.${_nfcSkillLv}${_nfcSkillPct ? " • " + _nfcSkillPct + "%" : ""})` : ""} @ {_nfcLocStr}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-300">
                        Only <strong className="text-white">{_nfcRem} cycle{_nfcRem === 1 ? "" : "s"}</strong> left ({_nfcDone}/{_nfcQty} • {_nfcPct}%) on scanned tag <span className="text-cyan-200">[{_nfcTag}]</span>. Your previous task (<strong className="text-amber-200">{_nfcResume}</strong>) is paused safely and will automatically resume the moment {_nfcQty}/{_nfcQty} finishes.
                      </div>
                      <div className="mt-1 text-[10.5px] text-fuchsia-200">
                        Tag <span className="font-bold text-cyan-200">[{_nfcTag}]</span> &rarr; <strong className="text-emerald-300">{_nfcItem} &times;{_nfcQty}</strong> ({_nfcDone}/{_nfcQty} completed)
                      </div>
                    </div>
                  </div>
                </div>

                {/* ADAPTED SECTION 2: HOW THIS NFC SCAN FITS YOUR ACTIVE GOAL & AUTO-RESUME */}
                <div className="rounded-2xl border border-cyan-400/45 bg-gradient-to-r from-[#081326] via-[#0b132b] to-[#130b24] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold uppercase tracking-wider">
                    <span className="text-cyan-300">🎯 2. HOW THIS FITS YOUR ACTIVE GOAL (NFC FOREFRONT OVERRIDE)</span>
                    <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-black text-amber-200">
                      🔄 AUTO-RESUME ARMED
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-black text-emerald-300">
                    Active NFC Goal: Complete {_nfcProd} ({_nfcSkillTitle.toUpperCase()} &rarr; {_nfcItem} &times;{_nfcQty}), then auto-resume {_nfcResume}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">
                    Only <strong className="text-white">{_nfcRem} cycle{_nfcRem === 1 ? "" : "s"}</strong> left ({_nfcDone}/{_nfcQty} • {_nfcPct}%) on scanned tag <span className="text-cyan-200">[{_nfcTag}]</span>! Your previous task (<strong className="text-amber-200">{_nfcResume}</strong>) is safely paused in cloud memory and will immediately resume the moment cycle {_nfcQty}/{_nfcQty} finishes.
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold">
                    <span className="text-fuchsia-200">📲 {_nfcProd} ({_nfcItem})</span>
                    <span className="text-cyan-200">{_nfcPct}% ({_nfcDone} / {_nfcQty} cycles • {_nfcRem} left)</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-emerald-400 transition-all"
                      style={{ width: `${Math.max(6, _nfcPct)}%` }}
                    />
                  </div>
                </div>
              </>
            );
          })() : (
            <>
              <div className="rounded-2xl border border-fuchsia-400/50 bg-gradient-to-r from-[#120b24] via-[#0c1428] to-[#081526] p-3.5 shadow-[0_0_24px_rgba(217,70,239,0.15)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold uppercase tracking-wider">
                    <span className="text-fuchsia-300">⚡ 1. WHAT DIGIWONKA IS DOING RIGHT NOW • 📲 NFC SCAN ACTIVE</span>
                    <span className="text-cyan-300">{_nfcLocStr}{_nfcHungerStr}</span>
                  </div>
                  <div className="mt-2.5 flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/60 bg-fuchsia-500/20 text-lg">
                      📲
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-black text-white">
                        NFC Scan Task: {_nfcProd} — {_nfcSkillTitle}{_nfcSkillLv ? ` (Lv.${_nfcSkillLv}${_nfcSkillPct ? " • " + _nfcSkillPct + "%" : ""})` : ""} @ {_nfcLocStr}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-300">
                        {activeNfcTask.tickSummary || `Executing ${_nfcSkillTitle.toUpperCase()} (${_nfcItem} ×${_nfcQty}) for ${_nfcProd}`}
                      </div>
                      <div className="mt-1 text-[10.5px] text-fuchsia-200">
                        Tag <span className="font-bold text-cyan-200">[{_nfcTag}]</span> &rarr; <strong className="text-emerald-300">{_nfcItem} &times;{_nfcQty}</strong> ({_nfcDone}/{_nfcQty} completed)
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-cyan-400/45 bg-gradient-to-r from-[#081326] via-[#0b132b] to-[#130b24] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold uppercase tracking-wider">
                    <span className="text-cyan-300">🎯 2. HOW THIS FITS YOUR ACTIVE GOAL (NFC FOREFRONT OVERRIDE)</span>
                    <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-black text-amber-200">
                      🔄 AUTO-RESUME ARMED
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-black text-emerald-300">
                    Active NFC Goal: Complete {_nfcProd} ({_nfcSkillTitle.toUpperCase()} &rarr; {_nfcItem} &times;{_nfcQty}), then auto-resume {_nfcResume}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">
                    Only <strong className="text-white">{_nfcRem} cycle{_nfcRem === 1 ? "" : "s"}</strong> left ({_nfcDone}/{_nfcQty} • {_nfcPct}%) on scanned tag <span className="text-cyan-200">[{_nfcTag}]</span>. Your previous task (<strong className="text-amber-200">{_nfcResume}</strong>) is paused safely and will automatically resume the moment {_nfcQty}/{_nfcQty} finishes.
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold">
                    <span className="text-fuchsia-200">📲 {_nfcProd} ({_nfcItem})</span>
                    <span className="text-cyan-200">{_nfcPct}% ({_nfcDone} / {_nfcQty} cycles • {_nfcRem} left)</span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-emerald-400 transition-all"
                      style={{ width: `${Math.max(6, _nfcPct)}%` }}
                    />
                  </div>
                </div>
              </>
            );
          })() : (
            <>
              <div className="p-4 sm:p-5 space-y-3.5 text-xs">
          {/* 1. WHAT DIGIWONKA IS CURRENTLY DOING */}
          <div className="rounded-2xl border border-cyan-400/40 bg-[#050e20]/90 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-cyan-300 font-extrabold uppercase tracking-wider">
              <span>⚡ 1. What DigiWonka Is Doing Right Now</span>
              <span>
                {briefIntel.spaceName} ({briefIntel.posX}, {briefIntel.posY}) • Hunger {briefIntel.hunger}%
              </span>
            </div>
            <div className="flex items-start gap-3 pt-0.5">
              <McityItemIcon itemId={briefIntel.headlineIcon} size={34} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-white leading-snug">
                  {briefIntel.doingNowTitle}
                </div>
                <div className="mt-1 text-[11px] text-cyan-100/80 break-words">
                  {briefIntel.doingNowDetail}
                </div>
              </div>
            </div>
          </div>

          {/* 2. HOW IT FITS THE ACTIVE GOAL */}
          <div className="rounded-2xl border border-violet-400/40 bg-[#0a0820]/90 p-3.5 space-y-2">
            <div className="text-[10px] text-violet-300 font-extrabold uppercase tracking-wider">
              🎯 2. How This Fits Your Active Goal
            </div>
            <div className="text-xs font-black text-emerald-300">
              Goal: {briefIntel.goalTitle}
            </div>
            <p className="text-[11px] text-zinc-300 leading-relaxed">
              {briefIntel.howItFits}
            </p>

            {briefIntel.skillProg && (
              <div className="pt-1">
                <div className="flex items-center justify-between text-[10px] text-cyan-200 mb-1">
                  <span>
                    {briefIntel.trackedSkillName} Lv.{briefIntel.skillProg.level} → Lv.{briefIntel.skillProg.level + 1}
                  </span>
                  <span className="font-black">
                    {briefIntel.skillProg.pct}% ({briefIntel.skillProg.rem.toLocaleString()} XP left)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full border border-cyan-500/40 bg-zinc-950 p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-all duration-500"
                    style={{ width: `${Math.max(4, briefIntel.skillProg.pct)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 3. MANUAL TEMPEST FEDERATION FOREFRONT OVERRIDE CONTROL */}
            </>
          )}
            </>
          )}

                         </div>
              </div>
            )}
          </div>

          {/* 3. MANUAL TEMPEST FEDERATION FOREFRONT OVERRIDE CONTROL */}
            </>
          )}

          {/* OMNISCAN_NFC_CLOUD_MODULE */}
          <OmniNfcAccountTelemetryPanel
            mode="omniscan"
            defaultAgent="DigiWonka"
            onActiveNfcTaskChange={setActiveNfcTask}
            onOpenTagProgrammer={() => {
              if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('omni:open-nfc-programmer'));
              if (typeof onToggleOpen === 'function') onToggleOpen();
            }}
          />

          <div className="rounded-2xl border-2 border-rose-500/55 bg-gradient-to-r from-[#1c0713] via-[#17091e] to-[#0b0f24] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-rose-300">
                  🚨 ⚡ Autonomous Ultra Instinct Temp Fed Fulfillment
                </div>
                <div className="text-[11px] text-zinc-300">
                  {pendingTempest.length > 0
                    ? `${pendingTempest.length} Tempest order(s) waiting (${pendingTempest[0].quantity}× ${pendingTempest[0].itemId} → ${pendingTempest[0].deliverTo || 'Rimuru'}) — click to seize forefront now!`
                    : '0 pending orders in queue — click anytime to preempt active tasks & force an immediate Tempest queue sweep.'}
                </div>
              </div>

              <button
                type="button"
                disabled={overriding}
                onClick={handleManualTempestOverride}
                className="rounded-xl border-2 border-rose-300 bg-gradient-to-r from-rose-600 to-amber-600 px-4 py-2 text-xs font-black text-white shadow-[0_0_24px_rgba(244,63,94,0.55)] hover:brightness-110 disabled:opacity-50"
              >
                {overriding
                  ? '⚡ SEIZING FOREFRONT...'
                  : '🚨 FORCE TEMPEST TO FOREFRONT'}
              </button>
            </div>

            {overrideNotice && (
              <div className="rounded-xl border border-amber-400/40 bg-black/40 px-3 py-2 text-[11px] text-amber-200">
                {overrideNotice}
              </div>
            )}
          </div>

          {/* FOOTER QUICK JUMPS */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {onJumpToWorkspace && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToWorkspace('tempest_desk');
                      onToggleOpen();
                    }}
                    className="rounded-lg border border-rose-400/50 bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30"
                  >
                    ⚡ Autonomous Ultra Instinct Temp Fed
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToWorkspace('skills_system');
                      onToggleOpen();
                    }}
                    className="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    💠 OMNI Leveling
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToWorkspace('room_map');
                      onToggleOpen();
                    }}
                    className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    🕹️ 16-Bit Map &amp; Holo-HQ
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleOpen}
              className="rounded-xl border border-cyan-400 bg-cyan-500/25 px-4 py-1.5 text-xs font-black text-cyan-100 hover:bg-cyan-500/40"
            >
              Got It — Enter Hub ▸
            </button>
          </div>
        </div>
      </div>
    </div>
  );
          }