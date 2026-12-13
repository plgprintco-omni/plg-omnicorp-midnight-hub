import React, { useState, useEffect, useCallback, useRef } from 'react';
import TempestAutoDispatchControls from './TempestAutoDispatchControls';
import { sendOmniPushNotification } from '../utils/omniPushNotifications';
import { McityItemIcon } from '../utils/mcityItemIcons';

export function TempestBuilderDesk(props = {}) {
  const user = props.user || null;
  const [isOpen, setIsOpen] = useState(true);
  const [viewFilter, setViewFilter] = useState('active'); // 'active' | 'archived' | 'all'
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState({
    activeTotal: 0,
    archivedTotal: 0,
    queued: 0,
    crafting: 0,
    delivered: 0,
    paid: 0,
    pendingPayoutCrystals: 0,
    settledPayoutCrystals: 0
  });
  const [loading, setLoading] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedOfferId, setCopiedOfferId] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [deskLinkInput, setDeskLinkInput] = useState('');
  const [newItem, setNewItem] = useState('power_cell');
  const [newQty, setNewQty] = useState(1);
  const [newBuyer, setNewBuyer] = useState('Rimuru');
  const [newGross, setNewGross] = useState(200);
  const knownOrderIdsRef = useRef(new Set());

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/tempest/webhook`
      : 'https://mc-omnihub.web.app/api/tempest/webhook';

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

  const fetchTempestOrders = useCallback(
    async (scanThreads = false) => {
      setLoading(true);
      try {
        const headers = await getHeaders();
        const url = scanThreads
          ? '/api/mcity/tempest-orders?syncThreads=1'
          : '/api/mcity/tempest-orders';
        const res = await fetch(url, { headers });
        const data = await res.json();
        if (res.ok && data.ok) {
          const incoming = Array.isArray(data.orders) ? data.orders : [];
          const hadInitial = knownOrderIdsRef.current.size > 0;
          for (const ord of incoming) {
            const oid = ord.orderId || ord.id;
            if (oid && !knownOrderIdsRef.current.has(oid)) {
              knownOrderIdsRef.current.add(oid);
              if (hadInitial && !ord.archived) {
                sendOmniPushNotification({
                  title: `⚡ New Tempest Dispatch: ${ord.quantity}x ${ord.itemName || ord.itemId}`,
                  body: `Order #${oid} (+${ord.builderShare}c share) arrived & DigiWonka was auto-tasked!`,
                  tag: `tempest-new-${oid}`
                });
              }
            }
          }
          setOrders(incoming);
          if (data.stats) setStats(data.stats);
          if (scanThreads) {
            setSyncNotice(
              `✓ Synced ${incoming.filter((o) => !o.archived).length} active / ${incoming.filter((o) => o.archived).length} archived orders (${new Date().toLocaleTimeString()}).`
            );
          }
        }
      } catch (err) {
        setSyncNotice(`Sync warning: ${err.message}`);
      } finally {
        setLoading(false);
      }
    },
    [getHeaders]
  );

  useEffect(() => {
    fetchTempestOrders(true);
    const iv = setInterval(() => fetchTempestOrders(false), 25000);
    const onStep = () => fetchTempestOrders(false);
    window.addEventListener('omni:tempest-step-result', onStep);
    return () => {
      clearInterval(iv);
      window.removeEventListener('omni:tempest-step-result', onStep);
    };
  }, [fetchTempestOrders]);

  const handlePatchStatus = async (orderObj, nextStatus) => {
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/tempest-orders/upsert', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...orderObj,
          orderId: orderObj.orderId || orderObj.id,
          status: nextStatus
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setOrders(data.orders || []);
        if (data.stats) setStats(data.stats);
      }
    } catch {}
  };

  const handleArchiveToggle = async (orderId, archived = true) => {
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/tempest-orders/archive', {
        method: 'POST',
        headers,
        body: JSON.stringify({ orderId, archived })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setOrders(data.orders || []);
        if (data.stats) setStats(data.stats);
        setSyncNotice(
          archived
            ? `🗄️ Archived Order #${orderId} (90% builder share stays tracked on ledger until settled).`
            : `↩ Restored Order #${orderId} back to Active Queue.`
        );
      }
    } catch {}
  };

  const handleArchiveAllDelivered = async () => {
    try {
      setLoading(true);
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/tempest-orders/archive', {
        method: 'POST',
        headers,
        body: JSON.stringify({ archiveAllDelivered: true })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setOrders(data.orders || []);
        if (data.stats) setStats(data.stats);
        setSyncNotice('🗄️ Archived all Delivered & Paid orders into the Tempest Archive Vault!');
      }
    } catch (err) {
      setSyncNotice(`Archive error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateManualOrder = async (e) => {
    e.preventDefault();
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/tempest-orders/upsert', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          orderId: `tf-${Date.now().toString(36)}`,
          itemId: newItem.trim().toLowerCase().replace(/\s+/g, '_'),
          quantity: Math.max(1, Number(newQty) || 1),
          deliverTo: newBuyer.trim() || 'Rimuru',
          grossCrystals: Math.max(2, Number(newGross) || 200),
          status: 'queued',
          archived: false
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setOrders(data.orders || []);
        if (data.stats) setStats(data.stats);
        setShowAddForm(false);
        setSyncNotice(`✓ Logged new Tempest order for ${newQty}x ${newItem}!`);
      }
    } catch (err) {
      setSyncNotice(`Error adding order: ${err.message}`);
    }
  };

  const activeOrdersList = orders.filter((o) => !o.archived);
  const archivedOrdersList = orders.filter((o) => o.archived);
  const deliveredUnarchivedCount = activeOrdersList.filter((o) =>
    ['delivered', 'paid', 'settled', 'cancelled'].includes(o.status)
  ).length;

  const visibleOrders =
    viewFilter === 'archived'
      ? archivedOrdersList
      : viewFilter === 'all'
        ? orders
        : activeOrdersList;

  return (
    <section className="my-5 rounded-2xl border border-cyan-500/35 bg-[#060a14] p-4 text-zinc-100 font-mono shadow-[0_0_35px_rgba(34,211,238,0.1)]">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-300">
              ⚡ TEMPEST FEDERATION 90% BUILDER DISPATCH DESK
            </span>
            <span className="rounded border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
              Active: {activeOrdersList.length} • Archived: {archivedOrdersList.length}
            </span>
            {stats.pendingPayoutCrystals > 0 && (
              <span className="rounded border border-amber-400/60 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                Ledger Owed Share: {stats.pendingPayoutCrystals.toLocaleString()}c
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-zinc-400">
            Zero-touch webhook auto-tasks DigiWonka on arrival from{' '}
            <a
              href="https://tempest-federation-shop.netlify.app"
              target="_blank"
              rel="noreferrer"
              className="text-cyan-300 underline hover:text-white"
            >
              Tempest Federation Shop
            </a>{' '}
            (90% net after 3% City fee • Weekly / 5,000c settlement).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {deliveredUnarchivedCount > 0 && (
            <button
              type="button"
              onClick={handleArchiveAllDelivered}
              disabled={loading}
              className="rounded-lg border border-amber-400/70 bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-500/35 transition"
            >
              🗄️ Archive All Delivered ({deliveredUnarchivedCount})
            </button>
          )}

          <button
            type="button"
            onClick={() => fetchTempestOrders(true)}
            disabled={loading}
            className="rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/35 transition disabled:opacity-50"
          >
            {loading ? '🔄 SYNCING...' : '🔄 Sync Orders'}
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="rounded-lg border border-fuchsia-400/60 bg-fuchsia-500/15 px-2.5 py-1.5 text-[11px] font-bold text-fuchsia-200 hover:bg-fuchsia-500/30"
          >
            + Log Order
          </button>

          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(webhookUrl);
                setCopiedWebhook(true);
                setTimeout(() => setCopiedWebhook(false), 2200);
              } catch {}
            }}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-cyan-400"
          >
            {copiedWebhook ? '✓ Copied URL' : 'Copy Webhook URL'}
          </button>

          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            className="rounded-lg border border-cyan-500/40 bg-cyan-950/30 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200"
          >
            {isOpen ? `Hide Desk (${activeOrdersList.length}) ▲` : `Open Desk (${activeOrdersList.length}) ▼`}
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
        <div className="flex items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => setViewFilter('active')}
            className={`rounded-lg px-3 py-1 font-bold transition ${
              viewFilter === 'active'
                ? 'border border-cyan-400 bg-cyan-500/25 text-cyan-100'
                : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            ⚡ Active Queue ({activeOrdersList.length})
          </button>
          <button
            type="button"
            onClick={() => setViewFilter('archived')}
            className={`rounded-lg px-3 py-1 font-bold transition ${
              viewFilter === 'archived'
                ? 'border border-amber-400 bg-amber-500/25 text-amber-100'
                : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            🗄️ Archived Delivered ({archivedOrdersList.length})
          </button>
          <button
            type="button"
            onClick={() => setViewFilter('all')}
            className={`rounded-lg px-3 py-1 font-bold transition ${
              viewFilter === 'all'
                ? 'border border-fuchsia-400 bg-fuchsia-500/25 text-fuchsia-100'
                : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            📋 All History ({orders.length})
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!deskLinkInput.trim()) return;
            setLoading(true);
            try {
              const headers = await getHeaders();
              const r = await fetch('/api/mcity/tempest-ingest-link', {
                method: 'POST',
                headers,
                body: JSON.stringify({ deskLink: deskLinkInput.trim() })
              });
              const d = await r.json();
              if (!r.ok || !d.ok) throw new Error(d.error || 'Ingest failed');
              setDeskLinkInput('');
              setSyncNotice(d.autoExecution?.summary || `✓ Ingested & Auto-Tasked Order #${d.orderId}!`);
              fetchTempestOrders(false);
            } catch (err) {
              setSyncNotice(`Ingest error: ${err.message}`);
            } finally {
              setLoading(false);
            }
          }}
          className="flex flex-1 min-w-[240px] max-w-md gap-1.5"
        >
          <input
            type="text"
            value={deskLinkInput}
            onChange={(e) => setDeskLinkInput(e.target.value)}
            placeholder="Paste #d=... builder-desk link to ingest & auto-execute..."
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-200 placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
          />
          {deskLinkInput.trim() && (
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg border border-emerald-400 bg-emerald-500/25 px-2.5 py-1 text-[11px] font-extrabold text-emerald-100"
            >
              ⚡ Ingest
            </button>
          )}
        </form>
      </div>

      {syncNotice && (
        <div className="mt-2.5 rounded-lg border border-cyan-500/30 bg-cyan-950/25 px-3 py-1.5 text-[11px] text-cyan-200 flex items-center justify-between">
          <span>{syncNotice}</span>
          <button type="button" onClick={() => setSyncNotice('')} className="text-zinc-400 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleCreateManualOrder}
          className="mt-3 rounded-xl border border-fuchsia-500/35 bg-zinc-950 p-3 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs"
        >
          <input
            type="text"
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            placeholder="item_id (e.g. power_cell)"
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
          />
          <input
            type="number"
            min="1"
            value={newQty}
            onChange={(e) => setNewQty(Number(newQty) || 1)}
            placeholder="Qty"
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
          />
          <input
            type="text"
            value={newBuyer}
            onChange={(e) => setNewBuyer(e.target.value)}
            placeholder="Deliver to (Rimuru)"
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
          />
          <input
            type="number"
            min="2"
            value={newGross}
            onChange={(e) => setNewGross(Number(e.target.value))}
            placeholder="Shop Gross Crystals"
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
          />
          <button
            type="submit"
            className="rounded-lg border border-emerald-400 bg-emerald-500/25 px-3 py-1.5 font-bold text-emerald-100 hover:bg-emerald-500/40"
          >
            Save to Queue ↵
          </button>
        </form>
      )}

      {isOpen && (
        <div className="mt-3 space-y-2.5">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 rounded-xl border border-zinc-800 bg-zinc-950/85 p-2.5 text-center text-[11px]">
            <div>
              <div className="text-[10px] text-zinc-500">QUEUED</div>
              <div className="font-bold text-amber-300">{stats.queued}</div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">CRAFTING</div>
              <div className="font-bold text-cyan-300">{stats.crafting}</div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">ACTIVE DELIVERED</div>
              <div className="font-bold text-emerald-300">{stats.delivered}</div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">ARCHIVED</div>
              <div className="font-bold text-zinc-300">{archivedOrdersList.length}</div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">OWED 90%</div>
              <div className="font-bold text-amber-200">{stats.pendingPayoutCrystals.toLocaleString()}c</div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">SETTLED</div>
              <div className="font-bold text-emerald-400">{stats.settledPayoutCrystals.toLocaleString()}c</div>
            </div>
          </div>

          {visibleOrders.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/75 p-4 text-center text-xs text-zinc-400">
              {viewFilter === 'archived'
                ? 'No archived Tempest orders yet. Click "🗄️ Archive Delivered" on any delivered card to file it here!'
                : 'Active dispatch queue is clear! New Tempest Shop webhooks auto-populate and task DigiWonka immediately.'}
            </div>
          ) : (
            visibleOrders.map((ord) => {
              const oid = ord.orderId || ord.id;
              const cliCmd = `node scripts/mcity-control.mjs offer-trade ${ord.itemId} ${ord.quantity} crystal 2 --taker ${ord.deliverTo || 'Rimuru'}`;
              return (
                <div
                  key={oid}
                  className={`rounded-xl border p-3 space-y-2 text-xs transition ${
                    ord.archived
                      ? 'border-zinc-800/80 bg-zinc-950/60 opacity-85'
                      : 'border-zinc-800 bg-zinc-950/95'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <McityItemIcon itemId={ord.itemId} name={ord.itemName} size={28} />
                      <div>
                        <span className="font-extrabold text-white">
                          {ord.itemName || ord.itemId} × {ord.quantity}
                        </span>
                        <span className="ml-2 text-[10px] text-zinc-400">
                          (Order #{oid} · Deliver to{' '}
                          <strong className="text-cyan-300">{ord.deliverTo || 'Rimuru'}</strong>)
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-emerald-300">
                        90% Share: +{Number(ord.builderShare || 0).toLocaleString()}c
                      </span>
                      {ord.archived && (
                        <span className="rounded border border-zinc-600 bg-zinc-800 px-2 py-0.5 text-[9px] font-bold text-zinc-300">
                          🗄️ ARCHIVED
                        </span>
                      )}
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          ord.status === 'paid'
                            ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
                            : ord.status === 'delivered'
                              ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                              : ord.status === 'crafting'
                                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                                : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>
                  </div>

                  {ord.autoStatusNote && (
                    <div className="rounded-lg border border-amber-500/35 bg-amber-950/25 px-2.5 py-1.5 text-[11px] text-amber-200">
                      {ord.autoStatusNote}
                    </div>
                  )}
                  {ord.notes && (
                    <div className="text-[11px] text-zinc-400 truncate">Note: {ord.notes}</div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(cliCmd);
                            setCopiedOfferId(oid);
                            setTimeout(() => setCopiedOfferId(''), 2000);
                          } catch {}
                        }}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[10px] text-zinc-200 hover:border-cyan-400"
                      >
                        {copiedOfferId === oid ? '✓ Copied 2c CLI' : 'Copy Named 2c Delivery Offer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePatchStatus(ord, 'crafting')}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] text-cyan-200 hover:border-cyan-400"
                      >
                        Mark Crafting
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePatchStatus(ord, 'delivered')}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] text-amber-200 hover:border-amber-400"
                      >
                        Mark Delivered
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePatchStatus(ord, 'paid')}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] text-emerald-200 hover:border-emerald-400"
                      >
                        Mark Paid
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleArchiveToggle(oid, !ord.archived)}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold transition ${
                        ord.archived
                          ? 'border-cyan-400/60 bg-cyan-950/40 text-cyan-200 hover:bg-cyan-500/25'
                          : 'border-amber-400/60 bg-amber-950/40 text-amber-200 hover:bg-amber-500/25'
                      }`}
                    >
                      {ord.archived ? '↩ Restore to Active' : '🗄️ Archive Delivered'}
                    </button>
                  </div>

                  {!ord.archived && (
                    <TempestAutoDispatchControls
                      order={ord}
                      user={user}
                      onOrderPatched={() => fetchTempestOrders(false)}
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}

export default TempestBuilderDesk;