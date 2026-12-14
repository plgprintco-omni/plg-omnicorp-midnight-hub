import OmniNfcAccountTelemetryPanel from './OmniNfcAccountTelemetryPanel.jsx';
import React, { useState, useEffect, useCallback } from 'react';
import { McityItemIcon } from '../utils/mcityItemIcons';

export default function TempestBuilderDesk({ user }) {
  const [orders, setOrders] = useState([]);
  const [evo, setEvo] = useState(null);
  const [hmacArmed, setHmacArmed] = useState(true);
  const [tabView, setTabView] = useState('active');
  const [busy, setBusy] = useState(false);
  const [statusBanner, setStatusBanner] = useState(
    '🟢 100% HMAC-SHA256 Signed Fast-Lane Active — Autonomous Ultra Instinct Temp Fed Fulfillment • Permanent Forever-DB & 2c Rimuru Locked Escrow Armed.'
  );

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

  const syncTempestDesk = useCallback(async () => {
    try {
      const headers = await getHeaders();
      const [ordRes, evoRes] = await Promise.all([
        fetch('/api/tempest/permanent-vault', { headers }).then((r) => r.json()).catch(() => null),
        fetch('/api/tempest/holo-evolution', { headers }).then((r) => r.json()).catch(() => null)
      ]);
      if (ordRes?.ok && Array.isArray(ordRes.orders)) {
        setOrders(ordRes.orders);
        if (typeof ordRes.hmacArmed === 'boolean') setHmacArmed(ordRes.hmacArmed);
      }
      if (evoRes?.ok) {
        setEvo(evoRes);
      }
    } catch {}
  }, [getHeaders]);

  useEffect(() => {
    syncTempestDesk();
    const iv = setInterval(syncTempestDesk, 8000);
    return () => clearInterval(iv);
  }, [syncTempestDesk]);

  // AUTO_DRIVE_ACTIVE_TEMPEST_QUEUE: Whenever an unfinished Tempest order is in queue,
  // automatically drive Priority #0 fulfillment every 5.5s until the 2c Rimuru offer posts!
  useEffect(() => {
    const hasPending = orders.some((o) => {
      const st = String(o.status || 'queued').toLowerCase();
      return !o.archived && !['delivered', 'paid', 'settled', 'completed', 'awaiting_precursors'].includes(st);
    });
    if (!hasPending || busy) return;
    const timer = setTimeout(() => {
      handleProcessNow('');
    }, 5500);
    return () => clearTimeout(timer);
  }, [orders, busy]);

  const handleProcessNow = async (retryOrderId = '') => {
    setBusy(true);
    setStatusBanner('⚡ Running Priority #0 Tempest Auto-Craft & 2c Rimuru Escrow Step...');
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/tempest/process-now', {
        method: 'POST',
        headers,
        body: JSON.stringify(retryOrderId ? { retryOrderId } : {})
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Priority #0 step failed');
      setStatusBanner(`✓ ${data.summary || 'Priority #0 step executed!'}`);
      await syncTempestDesk();
    } catch (err) {
      setStatusBanner(`✗ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const activeOrders = orders.filter((o) => {
    const st = String(o.status || 'queued').toLowerCase();
    return !o.archived && !['delivered', 'paid', 'settled', 'completed'].includes(st);
  });

  const completedOrders = orders.filter((o) => {
    const st = String(o.status || '').toLowerCase();
    return Boolean(o.archived) || ['delivered', 'paid', 'settled', 'completed'].includes(st);
  });

  const totalShareCrystals = orders.reduce((s, o) => s + Math.max(0, Number(o.builderShare || 0)), 0);
  const totalGrossCrystals = orders.reduce((s, o) => s + Math.max(0, Number(o.grossCrystals || 0)), 0);

  return (
    <section className="my-3 rounded-3xl border-2 border-cyan-400/50 bg-gradient-to-br from-[#040a18] via-[#081126] to-[#120722] p-5 font-mono text-zinc-100 shadow-[0_0_45px_rgba(34,211,238,0.18)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/25 pb-3.5">
        <div>
          {/* OMNISCAN_NFC_CLOUD_MODULE */}
          <OmniNfcAccountTelemetryPanel
            mode="omniscan"
            defaultAgent="DigiWonka"
            onOpenTagProgrammer={() => { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('omni:open-nfc-programmer')); }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border-2 border-cyan-300 bg-cyan-500/25 px-2.5 py-0.5 text-[11px] font-black tracking-wider text-cyan-100">
              ⚡ ⚡ AUTONOMOUS ULTRA INSTINCT TEMP FED FULFILLMENT
            </span>
            <span className="rounded border border-emerald-400 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-black text-emerald-100">
              {hmacArmed ? '🔒 HMAC-SHA256 ARMED (100% OFFICIAL)' : '⚠️ UNSIGNED TEST MODE'}
            </span>
            {evo && (
              <span className="rounded border border-violet-400/80 bg-violet-500/20 px-2.5 py-0.5 text-[10px] font-black text-violet-100">
                🏯 HOLOMAP LV.{evo.currentTier}/4 ({evo.totalHoloPoints}/{evo.tierCeilingPts} HGP)
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs text-cyan-200/90">{statusBanner}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleProcessNow('')}
            className="rounded-xl border border-emerald-400 bg-emerald-500/25 px-3.5 py-2 text-xs font-black text-emerald-100 hover:bg-emerald-500/40 disabled:opacity-50"
          >
            {busy ? '⚡ EXECUTING...' : '⚡ Execute Priority #0 Queue Now'}
          </button>
          <button
            type="button"
            onClick={syncTempestDesk}
            className="rounded-xl border border-cyan-500/50 bg-cyan-950/50 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30"
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
        <div className="rounded-2xl border border-cyan-400/35 bg-[#050e20] p-3">
          <div className="text-[10px] text-cyan-300/80">ACTIVE IN-FLIGHT</div>
          <div className="mt-0.5 text-xl font-black text-cyan-100">{activeOrders.length} Orders</div>
        </div>
        <div className="rounded-2xl border border-emerald-400/35 bg-[#051914] p-3">
          <div className="text-[10px] text-emerald-300/80">DELIVERED TO RIMURU</div>
          <div className="mt-0.5 text-xl font-black text-emerald-200">{completedOrders.length} Orders</div>
        </div>
        <div className="rounded-2xl border border-amber-400/35 bg-[#181105] p-3">
          <div className="text-[10px] text-amber-300/80">ULTRA INSTINCT BUILDER LEDGER (90%)</div>
          <div className="mt-0.5 text-xl font-black text-amber-200">{totalShareCrystals.toLocaleString()}c</div>
        </div>
        <div className="rounded-2xl border border-violet-400/35 bg-[#0e0822] p-3">
          <div className="text-[10px] text-violet-300/80">GROSS FEDERATION VOL</div>
          <div className="mt-0.5 text-xl font-black text-violet-200">{totalGrossCrystals.toLocaleString()}c</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800 pb-2 text-xs">
        <button
          type="button"
          onClick={() => setTabView('active')}
          className={`rounded-xl border px-3 py-1.5 font-black transition ${
            tabView === 'active'
              ? 'border-cyan-300 bg-cyan-500/25 text-white'
              : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          ⚡ Active Priority #0 Queue ({activeOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTabView('completed')}
          className={`rounded-xl border px-3 py-1.5 font-black transition ${
            tabView === 'completed'
              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
              : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          ✅ Delivered &amp; Settled Ledger ({completedOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTabView('spec')}
          className={`rounded-xl border px-3 py-1.5 font-black transition ${
            tabView === 'spec'
              ? 'border-violet-400 bg-violet-500/25 text-violet-100'
              : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          🔗 Live Endpoints &amp; Handshake Spec
        </button>
      </div>

      {(tabView === 'active' || tabView === 'completed') && (
        <div className="space-y-2.5">
          {(tabView === 'active' ? activeOrders : completedOrders).length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-6 text-center text-xs text-zinc-400">
              {tabView === 'active'
                ? 'Queue clear — standing by for incoming signed Tempest Federation webhook orders!'
                : 'No completed deliveries logged yet.'}
            </div>
          ) : (
            (tabView === 'active' ? activeOrders : completedOrders).map((ord) => {
              const ordId = ord.orderId || ord.id;
              const isSigned = String(ord.authMode || '').includes('hmac');
              return (
                <div
                  key={ordId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-[#050b18]/95 p-3.5 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <McityItemIcon itemId={ord.itemId || 'data_chip'} size={34} />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-white">
                          {ord.quantity}× {ord.itemName || ord.itemId}
                        </span>
                        <span className="rounded border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200 uppercase">
                          {ord.status || 'queued'}
                        </span>
                        {isSigned && (
                          <span className="rounded border border-emerald-400/60 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                            ✓ HMAC VERIFIED
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-400">
                        Order <strong className="text-zinc-200">{ordId}</strong> • Deliver 2c Offer →{' '}
                        <strong className="text-cyan-300">{ord.deliverTo || 'Rimuru'}</strong>
                        {ord.deliverToAgentId ? ` (${ord.deliverToAgentId})` : ''}
                      </div>
                      {ord.fulfillmentLog && (
                        <div className="mt-1 text-[11px] text-amber-200">{ord.fulfillmentLog}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-sm font-black text-amber-300">
                        +{Number(ord.builderShare || 0).toLocaleString()}c (90%)
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        Gross: {Number(ord.grossCrystals || 0).toLocaleString()}c
                      </div>
                    </div>

                    {tabView === 'active' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleProcessNow(ordId)}
                        className="rounded-xl border border-cyan-400 bg-cyan-500/25 px-3 py-1.5 text-[11px] font-black text-cyan-100 hover:bg-cyan-500/40"
                      >
                        ⚡ Craft &amp; Deliver
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tabView === 'spec' && (
        <div className="rounded-2xl border border-violet-500/30 bg-[#060919] p-4 space-y-2 text-xs text-zinc-300">
          <div>
            <strong className="text-cyan-300">1. Signed Order &amp; Completion Webhook:</strong>{' '}
            <code className="text-white">POST https://mc-omnihub.web.app/api/tempest/webhook</code>
          </div>
          <div>
            <strong className="text-cyan-300">2. Real-Time 74-SKU Instant Catalog Feed:</strong>{' '}
            <code className="text-white">GET https://mc-omnihub.web.app/api/tempest/catalog</code>
          </div>
          <div>
            <strong className="text-cyan-300">3. Live Single-Order Status Poll:</strong>{' '}
            <code className="text-white">GET https://mc-omnihub.web.app/api/tempest/orders/:orderId</code>
          </div>
          <div>
            <strong className="text-cyan-300">4. Live 4-Stage Holomap Citadel Telemetry:</strong>{' '}
            <code className="text-white">GET https://mc-omnihub.web.app/api/tempest/holo-evolution</code>
          </div>
        </div>
      )}
    </section>
  );
}