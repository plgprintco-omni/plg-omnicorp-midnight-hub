import React, { useState } from 'react';

export default function TempestAutoDispatchControls({ order, user, onOrderPatched }) {
  const [busyStep, setBusyStep] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [needsManualConfirmPaid, setNeedsManualConfirmPaid] = useState(false);

  const orderId = order?.orderId || order?.id || '';
  const itemId = order?.itemId || order?.item || 'cinder_decoder';
  const quantity = Math.max(1, Math.floor(Number(order?.quantity || order?.qty || 1)));
  const deliverTo = order?.deliverTo || order?.federationAgent || order?.buyerAgent || 'Rimuru';
  const builderShare = Number(order?.builderShare || order?.yourShare || order?.payoutCrystals || 786);

  const buildHeaders = async () => {
    const h = { 'Content-Type': 'application/json' };
    if (user && typeof user.getIdToken === 'function') {
      try {
        const tok = await user.getIdToken();
        if (tok) h.Authorization = `Bearer ${tok}`;
      } catch {}
    }
    return h;
  };

  const runStep = async (stepMode, forceConfirmPaid = false) => {
    setBusyStep(stepMode);
    setFeedback(null);
    try {
      const headers = await buildHeaders();
      let res = await fetch('/api/mcity/tempest-auto-step', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          stepMode,
          orderId,
          itemId,
          quantity,
          deliverTo,
          builderShare,
          forceConfirmPaid
        })
      });
      let data = await res.json();

      if (!res.ok && stepMode === 'craft') {
        setFeedback({
          tone: 'amber',
          text: `Station/craft check: ${data.error} — invoking Self-Healing Re-Planner...`
        });
        const rpRes = await fetch('/api/mcity/replan-step', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            overallGoal: `Craft ${quantity}x ${itemId} for Tempest Order #${orderId}`,
            failedStep: {
              stepType: 'city_action',
              label: `Craft ${itemId}`,
              action: { kind: 'craft', recipeId: itemId, quantity }
            },
            errorMessage: data.error,
            attemptNumber: 1
          })
        });
        const rpData = await rpRes.json();
        if (rpRes.ok && rpData.ok && Array.isArray(rpData.recoverySteps)) {
          for (const st of rpData.recoverySteps) {
            if (st.action) {
              await fetch('/api/mcity/execute-action', {
                method: 'POST',
                headers,
                body: JSON.stringify({ action: st.action })
              });
            }
          }
          res = await fetch('/api/mcity/tempest-auto-step', {
            method: 'POST',
            headers,
            body: JSON.stringify({ stepMode: 'craft', orderId, itemId, quantity, deliverTo, builderShare })
          });
          data = await res.json();
        }
      }

      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Step ${stepMode} failed`);
      }

      window.dispatchEvent(new CustomEvent('omni:tempest-step-result', { detail: data }));

      if (stepMode === 'verify_paid' && data.verified === false) {
        setNeedsManualConfirmPaid(true);
        setFeedback({ tone: 'amber', text: data.summary });
      } else {
        setNeedsManualConfirmPaid(false);
        setFeedback({ tone: 'emerald', text: data.summary });
        if (typeof onOrderPatched === 'function' && data.status) {
          onOrderPatched(orderId, data.status, data);
        }
      }
      return data;
    } catch (err) {
      setFeedback({ tone: 'rose', text: `✗ ${err.message}` });
      return null;
    } finally {
      setBusyStep('');
    }
  };

  const runFullPipeline = async () => {
    const c = await runStep('craft');
    if (!c?.ok) return;
    const d = await runStep('deliver');
    if (!d?.ok) return;
    await runStep('verify_paid', false);
  };

  return (
    <div className="mt-2.5 pt-2.5 border-t border-cyan-500/20 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 mr-1">
          ⚡ LIVE API AUTO-DISPATCH:
        </span>

        <button
          type="button"
          disabled={Boolean(busyStep)}
          onClick={() => runStep('craft')}
          className="rounded-lg border border-cyan-400/60 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/30 transition disabled:opacity-50"
        >
          {busyStep === 'craft' ? '⚒️ CRAFTING...' : '⚡ 1. Auto-Craft / Verify Bag'}
        </button>

        <button
          type="button"
          disabled={Boolean(busyStep)}
          onClick={() => runStep('deliver')}
          className="rounded-lg border border-emerald-400/65 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30 transition disabled:opacity-50"
        >
          {busyStep === 'deliver'
            ? '📦 POSTING 2c OFFER...'
            : `📦 2. Auto-Post Named 2c Offer (${deliverTo})`}
        </button>

        <button
          type="button"
          disabled={Boolean(busyStep)}
          onClick={() => runStep('verify_paid', false)}
          className="rounded-lg border border-amber-400/70 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30 transition disabled:opacity-50"
        >
          {busyStep === 'verify_paid'
            ? '🔍 VERIFYING TX...'
            : `🔍 3. Confirm Tx & Mark Paid (${builderShare}c)`}
        </button>

        {needsManualConfirmPaid && (
          <button
            type="button"
            disabled={Boolean(busyStep)}
            onClick={() => runStep('verify_paid', true)}
            className="rounded-lg border border-emerald-300 bg-emerald-500/30 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-500/45 animate-pulse transition"
          >
            ✓ Confirm Settlement Receipt &amp; Mark PAID
          </button>
        )}

        <button
          type="button"
          disabled={Boolean(busyStep)}
          onClick={runFullPipeline}
          className="rounded-lg border border-fuchsia-400/65 bg-fuchsia-500/20 px-2.5 py-1 text-[11px] font-bold text-fuchsia-100 hover:bg-fuchsia-500/35 transition disabled:opacity-50"
        >
          🚀 Run Steps 1→3
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
            feedback.tone === 'emerald'
              ? 'border-emerald-500/45 bg-emerald-950/35 text-emerald-200'
              : feedback.tone === 'amber'
                ? 'border-amber-500/45 bg-amber-950/35 text-amber-200'
                : 'border-rose-500/45 bg-rose-950/40 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
}