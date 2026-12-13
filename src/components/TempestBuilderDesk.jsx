import TempestAutoDispatchControls from './TempestAutoDispatchControls';
import React, { useState, useEffect, useCallback } from 'react';

const WEBHOOK_URL = 'https://mc-omnihub.web.app/api/tempest/webhook';

export default function TempestBuilderDesk({ authUser }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState([]);
  const [owedCrystal, setOwedCrystal] = useState(0);
  const [paidCrystal, setPaidCrystal] = useState(0);
  const [toast, setToast] = useState('');

  const isFounder =
    authUser?.email && authUser.email.toLowerCase() === 'plgprintco@gmail.com';

  const loadDispatches = useCallback(async () => {
    if (!authUser || !isFounder) return;
    setLoading(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/tempest/orders', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.ok) {
        setOrders(data.orders || []);
        setOwedCrystal(data.owedCrystal || 0);
        setPaidCrystal(data.paidCrystal || 0);
      }
    } catch (err) {
      setToast(`Sync note: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [authUser, isFounder]);

  useEffect(() => {
    if (open && isFounder) {
      loadDispatches();
    }
  }, [open, isFounder, loadDispatches]);

  const updateOrderStatus = async (orderId, status) => {
    if (!authUser) return;
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/tempest/orders/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId, status }),
      });
      const data = await res.json();
      if (data.ok) {
        setToast(`Order ${orderId} -> ${status}`);
        loadDispatches();
      }
    } catch (err) {
      setToast(`Status update error: ${err.message}`);
    }
  };

  const copyText = (txt, label) => {
    navigator.clipboard.writeText(txt);
    setToast(`Copied ${label}!`);
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 mt-3">
      <div className="rounded-xl border border-cyan-500/35 bg-slate-950/85 backdrop-blur-md p-3.5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-bold tracking-wider uppercase text-cyan-300">
                TEMPEST FEDERATION 90% BUILDER DISPATCH DESK
              </span>
              <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                DigiWonka Registered • Manual Escrow Gate
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Receives build-to-order JSON dispatches from{' '}
              <a
                href="https://tempest-federation-shop.netlify.app"
                target="_blank"
                rel="noreferrer"
                className="text-cyan-400 underline hover:text-cyan-300"
              >
                Tempest Federation Shop
              </a>{' '}
              (90% net after 3% City fee • Weekly / 5,000c settlement • Never auto-sends unapproved 2c offers).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(WEBHOOK_URL, 'Tempest Builder Webhook URL')}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-400"
            >
              Copy Webhook URL
            </button>
            <button
              type="button"
              onClick={() => setOpen((prev) => !prev)}
              className="rounded-lg bg-cyan-500/20 border border-cyan-400/50 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30"
            >
              {open ? 'Hide Builder Desk ▲' : `Open Builder Desk (${orders.length}) ▼`}
            </button>
          </div>
        </div>

        {toast && (
          <div className="mt-2 rounded-lg border border-cyan-500/40 bg-cyan-950/40 px-3 py-1.5 text-xs text-cyan-200">
            {toast}
          </div>
        )}

        {open && (
          <div className="mt-3 pt-3 border-t border-slate-800 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="text-slate-400">Active Builder Webhook</div>
                <div className="font-mono text-[11px] text-cyan-300 break-all mt-0.5">
                  {WEBHOOK_URL}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="text-slate-400">Pending 90% Builder Share (Toward 5,000c)</div>
                <div className="text-base font-bold text-amber-300 mt-0.5">
                  {owedCrystal.toLocaleString()} Crystal
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 flex items-center justify-between">
                <div>
                  <div className="text-slate-400">Settled Federation Payouts</div>
                  <div className="text-base font-bold text-emerald-300 mt-0.5">
                    {paidCrystal.toLocaleString()} Crystal
                  </div>
                </div>
                {isFounder && (
                  <button
                    type="button"
                    onClick={loadDispatches}
                    disabled={loading}
                    className="rounded border border-cyan-500/40 bg-cyan-950/40 px-2.5 py-1 text-xs text-cyan-200 hover:bg-cyan-900/50"
                  >
                    {loading ? 'Syncing...' : 'Refresh Queue'}
                  </button>
                )}
              </div>
            </div>

            {!isFounder ? (
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-400">
                Sign in as PLG OMNIcorp Treasury Founder (`DigiWonka`) to view and approve incoming Tempest Federation build dispatches.
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-300">
                No queued Tempest build dispatches yet. Webhook is live and listening for{' '}
                <code className="text-cyan-300">type=&quot;build_order&quot;</code> POSTs!
              </div>
            ) : (
              <div className="space-y-2">
                {orders.map((o) => {
                  const craftPrompt = `Craft ${o.qty} ${o.itemId}.`;
                  const handoffPrompt = `Send a named trade offer to ${o.deliverToAgent} offering ${o.qty} ${o.itemId} for 2 crystal.`;
                  return (
                    <div
                      key={o.orderId}
                      className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-slate-100">
                          <span className="text-cyan-300">{o.itemId}</span> × {o.qty}{' '}
                          <span className="text-slate-400 font-normal">
                            (Order #{o.orderId})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-emerald-300 font-bold">
                            Your 90% Share: {Number(o.yourShareCrystal || 0).toLocaleString()}c
                          </span>
                          <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] uppercase text-amber-300">
                            {o.status}
                          </span>
                        </div>
                      </div>

                      <div className="text-slate-400">
                        Deliver to Federation Agent:{' '}
                        <strong className="text-slate-200">{o.deliverToAgent}</strong>{' '}
                        {!o.knownDeliveryAgent && (
                          <span className="text-rose-400 font-semibold">
                            (Warning: Unrecognized delivery callsign — verify with blackwolfx before sending 2c offer!)
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => copyText(craftPrompt, 'DigiWonka Craft Prompt')}
                          className="rounded border border-cyan-500/40 bg-cyan-950/30 px-2.5 py-1 text-cyan-200 hover:bg-cyan-900/40"
                        >
                          1. Copy Craft Prompt
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText(handoffPrompt, 'Named 2c Delivery Prompt')}
                          className="rounded border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1 text-emerald-200 hover:bg-emerald-900/40"
                        >
                          2. Copy Named 2c Delivery Offer
                        </button>
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(o.orderId, 'CRAFTING')}
                          className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200"
                        >
                          Mark Crafting
                        </button>
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(o.orderId, 'DELIVERED_AWAITING_PAYOUT')}
                          className="rounded border border-amber-500/40 bg-amber-950/30 px-2 py-1 text-amber-200"
                        >
                          Mark Delivered (Owed)
                        </button>
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(o.orderId, 'PAID_SETTLED')}
                          className="rounded border border-emerald-500/40 bg-emerald-950/30 px-2 py-1 text-emerald-200"
                        >
                          Mark Paid
                        </button>
                      </div>
                    <TempestAutoDispatchControls order={o}  onOrderPatched={() => {}} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}