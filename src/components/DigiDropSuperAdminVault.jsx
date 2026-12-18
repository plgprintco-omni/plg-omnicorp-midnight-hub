import React, { useState, useCallback, useEffect } from 'react';

export default function DigiDropSuperAdminVault({ authUser, isFounder }) {
  const [pinInput, setPinInput] = useState('');
  const [adminSessionToken, setAdminSessionToken] = useState('');
  const [expiresAtIso, setExpiresAtIso] = useState('');
  const [dashData, setDashData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [toast, setToast] = useState('');

  const [price3d, setPrice3d] = useState(19);
  const [priceWidget, setPriceWidget] = useState(49);
  const [pricePopout, setPricePopout] = useState(99);

  const loadDashboard = useCallback(async (tokOverride = '') => {
    const sessTok = tokOverride || adminSessionToken;
    if (!authUser || !sessTok) return;
    setBusy(true);
    setErrMsg('');
    try {
      const idTok = await authUser.getIdToken();
      const r = await fetch('/api/digidrop/admin/dashboard', {
        headers: {
          Authorization: 'Bearer ' + idTok,
          'X-DigiDrop-Admin-Session': sessTok
        }
      });
      const d = await r.json();
      if (!r.ok || !d.ok) {
        if (r.status === 401) setAdminSessionToken('');
        throw new Error(d?.error || 'Failed loading Super Admin vault');
      }
      setDashData(d);
      if (Array.isArray(d.catalog)) {
        const p1 = d.catalog.find((c) => c.sku === '3d_assets_pack');
        const p2 = d.catalog.find((c) => c.sku === 'widget_starter');
        const p3 = d.catalog.find((c) => c.sku === 'full_popout_opensource');
        if (p1) setPrice3d(Math.round(p1.priceUsdCents / 100));
        if (p2) setPriceWidget(Math.round(p2.priceUsdCents / 100));
        if (p3) setPricePopout(Math.round(p3.priceUsdCents / 100));
      }
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  }, [authUser, adminSessionToken]);

  const handlePinUnlock = async (e) => {
    e.preventDefault();
    if (!authUser) return;
    setBusy(true);
    setErrMsg('');
    try {
      const idTok = await authUser.getIdToken();
      const r = await fetch('/api/digidrop/admin/unlock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idTok
        },
        body: JSON.stringify({ pin: pinInput })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d?.error || 'PIN verification failed');
      setPinInput('');
      setAdminSessionToken(d.adminSessionToken);
      setExpiresAtIso(d.expiresAtIso);
      await loadDashboard(d.adminSessionToken);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const runAdminAction = async (payload, okNotice) => {
    if (!authUser || !adminSessionToken) return;
    setBusy(true);
    setErrMsg('');
    try {
      const idTok = await authUser.getIdToken();
      const r = await fetch('/api/digidrop/admin/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idTok,
          'X-DigiDrop-Admin-Session': adminSessionToken
        },
        body: JSON.stringify(payload)
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d?.error || 'Admin action failed');
      setToast(okNotice);
      await loadDashboard();
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!adminSessionToken) setDashData(null);
  }, [adminSessionToken]);

  if (!isFounder) {
    return (
      <div className="p-8 text-center text-xs text-rose-300">
        🔒 Restricted: DigiDrop Super Admin requires verified Founder Google Authentication + Digi PIN.
      </div>
    );
  }

  // PIN PAD LOCK SCREEN
  if (!adminSessionToken) {
    return (
      <div className="p-6 flex flex-col items-center justify-center min-h-[360px]">
        <form
          onSubmit={handlePinUnlock}
          className="w-full max-w-md rounded-2xl border-2 border-amber-400/80 bg-black/85 p-6 space-y-4 shadow-[0_0_40px_rgba(251,191,36,0.25)] text-center"
        >
          <div className="text-3xl">🔐</div>
          <div className="text-xs font-black uppercase tracking-widest text-amber-300">
            APEX 2FA // DIGIDROP SUPER ADMIN VAULT
          </div>
          <p className="text-[11px] text-slate-300">
            Factor 1 Verified (<span className="text-emerald-300">{authUser?.email}</span>). Enter <strong>Digi&apos;s PIN</strong> to unlock Stripe Revenue, AES-256-GCM Key Transactions, and Instant Key Revocation/Grants.
          </p>

          {errMsg && (
            <div className="rounded-xl border border-rose-500/60 bg-rose-950/70 px-3 py-2 text-xs text-rose-200">
              {errMsg}
            </div>
          )}

          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder="••••"
            className="w-48 mx-auto block rounded-xl border-2 border-cyan-400 bg-slate-950 py-3 text-center text-2xl font-black tracking-[0.5em] text-amber-300 focus:outline-none"
          />

          <div className="grid grid-cols-3 gap-2 max-w-[220px] mx-auto pt-1">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', '⌫'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  if (k === 'CLR') setPinInput('');
                  else if (k === '⌫') setPinInput((p) => p.slice(0, -1));
                  else if (pinInput.length < 8) setPinInput((p) => p + k);
                }}
                className="rounded-lg border border-slate-700 bg-slate-900 py-2 text-xs font-black text-white hover:border-amber-400 cursor-pointer"
              >
                {k}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={busy || pinInput.length < 4}
            className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-fuchsia-500 to-cyan-400 py-2.5 text-xs font-black uppercase text-slate-950 disabled:opacity-40 cursor-pointer"
          >
            {busy ? 'Verifying Scrypt PIN...' : '🔓 Unlock DigiDrop Super Admin (15m Session)'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="p-5 space-y-4">
      {/* TOP VAULT STATUS BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/60 bg-black/75 px-4 py-3">
        <div>
          <div className="text-xs font-black text-amber-300">
            👑 DIGIDROP SUPER ADMIN VAULT UNLOCKED • AES-256-GCM KEY LEDGER
          </div>
          <div className="text-[11px] text-slate-400">
            Stripe Mode: <strong className="text-cyan-300">{dashData?.stripeStatus?.mode || '...'}</strong> •
            Webhook: <code className="text-emerald-300">{dashData?.stripeStatus?.webhookEndpointUrl}</code> •
            PIN Session Expires: {expiresAtIso ? new Date(expiresAtIso).toLocaleTimeString() : '15m'}
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => loadDashboard()}
            className="rounded-lg border border-cyan-400/60 bg-cyan-500/20 px-3 py-1.5 text-xs font-black text-cyan-100 cursor-pointer"
          >
            ↻ Refresh
          </button>
          <button
            type="button"
            onClick={() => { setAdminSessionToken(''); setDashData(null); }}
            className="rounded-lg border border-rose-400/70 bg-rose-950/80 px-3 py-1.5 text-xs font-black text-rose-200 cursor-pointer"
          >
            🔒 Lock Vault Now
          </button>
        </div>
      </div>

      {(errMsg || toast) && (
        <div className="space-y-1">
          {errMsg && <div className="rounded-xl border border-rose-500/50 bg-rose-950/70 px-3 py-2 text-xs text-rose-200">{errMsg}</div>}
          {toast && <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/70 px-3 py-2 text-xs text-emerald-200">{toast}</div>}
        </div>
      )}

      {/* KPI CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-emerald-400/40 bg-black/70 p-3">
          <div className="text-[10px] text-slate-400">STRIPE GROSS REVENUE</div>
          <div className="text-xl font-black text-emerald-300">${dashData?.metrics?.grossRevenueUsd || '0.00'}</div>
        </div>
        <div className="rounded-xl border border-cyan-400/40 bg-black/70 p-3">
          <div className="text-[10px] text-slate-400">PAID / TOTAL ORDERS</div>
          <div className="text-xl font-black text-white">
            {dashData?.metrics?.paidOrders ?? 0} <span className="text-xs text-slate-400">/ {dashData?.metrics?.totalOrders ?? 0}</span>
          </div>
        </div>
        <div className="rounded-xl border border-amber-400/40 bg-black/70 p-3">
          <div className="text-[10px] text-slate-400">ACTIVE RELAY KEYS</div>
          <div className="text-xl font-black text-amber-300">{dashData?.metrics?.activeRelayKeys ?? 0}</div>
        </div>
        <div className="rounded-xl border border-purple-400/40 bg-black/70 p-3">
          <div className="text-[10px] text-slate-400">STRIPE WEBHOOK HMAC</div>
          <div className="text-sm font-black text-purple-200 mt-1">
            {dashData?.stripeStatus?.webhookSecretConfigured ? '🟢 ARMED (whsec_)' : '🟡 SET STRIPE_WEBHOOK_SECRET'}
          </div>
        </div>
      </div>

      {/* LIVE STRIPE PRICING EDITOR */}
      <div className="rounded-2xl border border-slate-800 bg-black/70 p-4 flex flex-wrap items-end justify-between gap-3 text-xs">
        <div className="flex flex-wrap gap-3">
          <div>
            <label className="block text-slate-400 mb-1">Tier 1: 3D Assets ($ USD)</label>
            <input type="number" min="1" value={price3d} onChange={(e) => setPrice3d(e.target.value)} className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white font-bold" />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Tier 2: Self-Host Widget ($ USD)</label>
            <input type="number" min="1" value={priceWidget} onChange={(e) => setPriceWidget(e.target.value)} className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white font-bold" />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Tier 3: Full Pop-Out BYOK ($ USD)</label>
            <input type="number" min="1" value={pricePopout} onChange={(e) => setPricePopout(e.target.value)} className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white font-bold" />
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            runAdminAction(
              { action: 'update_prices', price3dUsd: price3d, priceWidgetUsd: priceWidget, pricePopoutUsd: pricePopout },
              '✅ Updated live Stripe Checkout tier pricing!'
            )
          }
          className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 cursor-pointer"
        >
          💾 Save Live Stripe Prices
        </button>
      </div>

      {/* ORDERS & KEY TRANSACTION CONTROLS + IMMUTABLE AUDIT LOG */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-2xl border border-cyan-500/30 bg-black/75 p-4 space-y-2.5 max-h-80 overflow-y-auto">
          <div className="text-xs font-black text-cyan-300 uppercase">
            🔑 DigiDrop Orders &amp; Key Transaction Controls ({dashData?.orders?.length || 0})
          </div>
          {(dashData?.orders || []).map((o) => (
            <div key={o.orderId} className="rounded-xl border border-slate-800 bg-slate-950/90 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <div className="font-black text-white">
                  {o.orderId} • <span className="text-amber-300">{o.packageName}</span> ({o.priceDisplay || `$${((o.priceUsdCents || 0) / 100).toFixed(0)}`})
                </div>
                <div className="text-[11px] text-slate-400">
                  Buyer: <span className="text-cyan-200">{o.ownerEmail}</span> ({o.agentCallsign}) • Status: <strong className={o.paymentStatus === 'PAID' ? 'text-emerald-300' : 'text-amber-200'}>{o.status}</strong>
                </div>
                <div className="text-[10.5px] text-purple-300">
                  Key: <code>{o.scopedWidgetKeyMasked}</code> {o.providedMcityAgentId ? `• M-City: ${o.providedMcityAgentId}` : ''}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {o.paymentStatus !== 'PAID' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAdminAction({ action: 'comp_fulfill', orderId: o.orderId }, `✅ Comp-fulfilled & minted key for ${o.orderId}!`)}
                    className="rounded-lg border border-emerald-400 bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-black text-emerald-200 cursor-pointer"
                  >
                    ✓ Comp / Fulfill
                  </button>
                )}
                {o.keyIssued && o.packageTier !== '3d_assets_pack' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAdminAction({ action: 'rotate_key', orderId: o.orderId }, `🔄 Rotated AES-256-GCM key for ${o.orderId}!`)}
                      className="rounded-lg border border-cyan-400 bg-cyan-500/20 px-2.5 py-1 text-[10.5px] font-black text-cyan-200 cursor-pointer"
                    >
                      🔄 Rotate Key
                    </button>
                    <button
                      type="button"
                      disabled={busy || o.revoked}
                      onClick={() => runAdminAction({ action: 'revoke_key', orderId: o.orderId }, `🚫 Revoked relay key for ${o.orderId}!`)}
                      className="rounded-lg border border-rose-400 bg-rose-600/25 px-2.5 py-1 text-[10.5px] font-black text-rose-200 disabled:opacity-40 cursor-pointer"
                    >
                      🚫 Revoke
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-amber-500/30 bg-black/75 p-4 space-y-2 max-h-80 overflow-y-auto">
          <div className="text-xs font-black text-amber-300 uppercase">🛡️ Immutable Key Audit Log</div>
          {(dashData?.auditLogs || []).map((log) => (
            <div key={log.id} className="rounded-lg border border-slate-800 bg-slate-950 p-2 text-[10.5px]">
              <div className="font-black text-emerald-300">{log.action}</div>
              <div className="text-slate-400">
                {log.orderId ? `${log.orderId} • ` : ''}{log.ownerEmail || log.email || log.updatedBy || ''}
              </div>
              <div className="text-[9.5px] text-slate-500">{log.createdAtIso ? new Date(log.createdAtIso).toLocaleString() : ''}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}