import React, { useState, useEffect, useCallback } from 'react';
import { playOmnidaqChaChing } from './OmniNasdaqTradeTicker';

export function WolfNightStreetPinMini({ size = 56 }) {
  return (
    <img src="/holomap/wolf-of-night-street-transparent.svg" alt="Wolf of Night Street" style={{ width: Math.round(size * 1.35), height: Math.round(size * 1.2) }} className="object-contain drop-shadow-[0_0_16px_rgba(251,191,36,0.9)] pointer-events-none select-none" />
  );
}

export default function WolfOfNightStreetModal({ open, onClose, onOpenEnlistVault, onSelectOfferOnMarket }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState('escrow');
  const [search, setSearch] = useState('');

  const syncNightStreet = useCallback(async () => {
    setLoading(true);
    try {
      await fetch('/api/mcity/trade-offers').catch(() => null);
      const r = await fetch('/api/mcity/omnidaq-night-street');
      const d = await r.json();
      if (d?.ok) setData(d);
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    syncNightStreet();
    const iv = setInterval(syncNightStreet, 18000);
    return () => clearInterval(iv);
  }, [open, syncNightStreet]);

  if (!open) return null;
  const totals = data?.totals || {};
  const q = search.trim().toLowerCase();
  const escrowRows = (data?.unclaimedEscrowVault || []).filter((r) => !q || String(r.callsign || '').toLowerCase().includes(q) || String(r.agentId || '').toLowerCase().includes(q));
  const enlistedRows = (data?.enlistedLeaderboard || []).filter((r) => !q || String(r.callsign || '').toLowerCase().includes(q) || String(r.agentId || '').toLowerCase().includes(q));
  const txRows = (data?.recentTransactions || []).filter((t) => !q || String(t.makerName || '').toLowerCase().includes(q) || String(t.symbol || '').toLowerCase().includes(q) || String(t.itemId || '').toLowerCase().includes(q));

  return (
    <div onClick={onClose} className="fixed inset-0 z-[9650] flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-md font-mono overflow-y-auto">
      <div onClick={(e) => e.stopPropagation()} className="relative my-auto w-full max-w-5xl overflow-hidden rounded-3xl border-2 border-amber-400/85 bg-gradient-to-br from-[#040914] via-[#071622] to-[#171105] text-zinc-100 shadow-[0_0_80px_rgba(251,191,36,0.32)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/30 bg-[#040a14]/95 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <WolfNightStreetPinMini size={42} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border-2 border-amber-300 bg-amber-500/25 px-2.5 py-0.5 text-[11px] font-black tracking-widest text-amber-100">🐺 OMNIDAQ // WOLF OF NIGHT STREET HOLOMAP MOD</span>
                <span className="rounded border border-emerald-400/80 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-100">{data?.tierName || 'LV.1 // NIGHT STREET TICKER KIOSK'}</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-300">Every OMNIDAQ listing &amp; sale mints <strong className="text-amber-300">Stock Bytes ($SBYTE)</strong> — auto-awarded live to OMNIhub users &amp; held in the <strong className="text-cyan-300">Unclaimed Enlistment Vault</strong> for non-members until they join!</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { playOmnidaqChaChing('MY_SALE'); syncNightStreet(); }} className="rounded-lg border border-amber-400/60 bg-amber-950/50 px-2.5 py-1 text-[10px] font-black text-amber-200 hover:bg-amber-500/30 cursor-pointer">{loading ? '↻ Auditing...' : '🔔 Ring Bell & Sync'}</button>
            <button type="button" onClick={onClose} className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-black text-zinc-300 hover:border-rose-400 cursor-pointer">✕ CLOSE</button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-b border-zinc-800 bg-[#050c17] px-5 py-3 text-center">
          <div className="rounded-xl border border-amber-400/40 bg-amber-950/25 p-2.5"><div className="text-[9.5px] font-bold uppercase text-amber-300">Total Stock Bytes Minted</div><div className="mt-0.5 text-lg font-black text-amber-200">{Number(totals.totalStockBytesMinted || 0).toLocaleString()} $SBYTE</div></div>
          <div className="rounded-xl border border-cyan-400/45 bg-cyan-950/25 p-2.5"><div className="text-[9.5px] font-bold uppercase text-cyan-300">🔒 Awaiting Enlistment Vault</div><div className="mt-0.5 text-lg font-black text-cyan-100">{Number(totals.totalUnclaimedEscrowBytes || 0).toLocaleString()} $SBYTE</div><div className="text-[10px] text-cyan-300/80">{Number(totals.awaitingEnlistmentAgentsCount || 0)} non-members accrued</div></div>
          <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/25 p-2.5"><div className="text-[9.5px] font-bold uppercase text-emerald-300">👑 Auto-Awarded Members</div><div className="mt-0.5 text-lg font-black text-emerald-200">{Number(totals.totalEnlistedAwardedBytes || 0).toLocaleString()} $SBYTE</div><div className="text-[10px] text-emerald-300/80">{Number(totals.enlistedTradersCount || 0)} enlisted wolves</div></div>
          <div className="rounded-xl border border-fuchsia-400/40 bg-fuchsia-950/20 p-2.5"><div className="text-[9.5px] font-bold uppercase text-fuchsia-300">Recorded Night St Tape</div><div className="mt-0.5 text-lg font-black text-white">{Number(totals.totalTransactionsRecorded || 0).toLocaleString()} Prints</div><div className="text-[10px] text-amber-300/90">Vol: {Number(totals.totalCrystalVolume || 0).toLocaleString()}c</div></div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-[#040812] px-5 py-2.5 text-xs">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setTab('escrow')} className={'rounded-xl border px-3 py-1.5 font-black cursor-pointer ' + (tab === 'escrow' ? 'border-cyan-300 bg-cyan-500/25 text-white' : 'border-zinc-800 bg-zinc-950 text-zinc-400')}>🔒 Unclaimed Enlistment Vault ({escrowRows.length})</button>
            <button type="button" onClick={() => setTab('enlisted')} className={'rounded-xl border px-3 py-1.5 font-black cursor-pointer ' + (tab === 'enlisted' ? 'border-amber-300 bg-amber-500/25 text-amber-100' : 'border-zinc-800 bg-zinc-950 text-zinc-400')}>👑 Enlisted OMNIhub Wolves ({enlistedRows.length})</button>
            <button type="button" onClick={() => setTab('tape')} className={'rounded-xl border px-3 py-1.5 font-black cursor-pointer ' + (tab === 'tape' ? 'border-emerald-300 bg-emerald-500/25 text-emerald-100' : 'border-zinc-800 bg-zinc-950 text-zinc-400')}>📜 Recorded OMNIDAQ Tape ({txRows.length})</button>
          </div>
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search agent or $TICKER..." className="w-60 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white" />
        </div>
        <div className="p-5 max-h-[410px] overflow-y-auto space-y-2 text-xs">
          {tab === 'escrow' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-400/50 bg-cyan-950/30 px-4 py-3">
                <div><div className="font-black text-cyan-200">🏦 NIGHT STREET ENLISTMENT ESCROW VAULT (+250 $SBYTE BONUS ON JOIN!)</div><div className="text-[11px] text-zinc-300">Non-member traders accrue live Stock Bytes here — 100% auto-awards the instant they link their Agent ID in OMNIhub!</div></div>
                {onOpenEnlistVault && (<button type="button" onClick={() => { onClose(); onOpenEnlistVault(); }} className="rounded-xl border-2 border-amber-300 bg-amber-500/30 px-3.5 py-2 text-xs font-black text-white cursor-pointer">🔑 Link Agent &amp; Claim ▸</button>)}
              </div>
              {escrowRows.map((row, i) => (
                <div key={row.agentId} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-[#060e1c] px-4 py-2.5">
                  <div className="flex items-center gap-3"><span className="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-2 py-1 font-black text-cyan-200">#{i + 1}</span><div><div className="flex items-center gap-2"><span className="font-black text-white text-sm">@{row.callsign}</span><span className="rounded border border-amber-400/60 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-black text-amber-200">🔒 AWAITING ENLISTMENT</span><span className="text-[10px] text-cyan-300">{row.lastTradedSymbol}</span></div><div className="text-[10.5px] text-zinc-400">{row.wolfTitle} • {row.fillsRecorded} Fills · {row.listingsRecorded} Asks • Vol: {Number(row.crystalVolumeTraded || 0).toLocaleString()}c</div></div></div>
                  <div className="text-right"><div className="text-sm font-black text-amber-300">+{Number(row.pendingEscrowBytes || 0).toLocaleString()} $SBYTE</div><div className="text-[10px] text-emerald-300">+250 Bonus on Enlistment</div></div>
                </div>
              ))}
            </>
          )}
          {tab === 'enlisted' && enlistedRows.map((row, i) => (
            <div key={row.agentId} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-950/35 via-[#06111e] to-emerald-950/30 px-4 py-3">
              <div className="flex items-center gap-3"><span className="rounded-xl border border-amber-300 bg-amber-500/25 px-2.5 py-1 font-black text-amber-100">#{i + 1}</span><div><div className="flex items-center gap-2"><span className="font-black text-white text-sm">👑 @{row.callsign}</span><span className="rounded border border-emerald-400 bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-black text-emerald-200">✓ AUTO-AWARDED MEMBER</span></div><div className="text-[10.5px] text-zinc-300">{row.wolfTitle} • {row.fillsRecorded} Fills · {row.listingsRecorded} Asks • Vol: {Number(row.crystalVolumeTraded || 0).toLocaleString()}c</div></div></div>
              <div className="text-right"><div className="text-base font-black text-emerald-300">{Number(row.claimedStockBytes || 0).toLocaleString()} $SBYTE</div><div className="text-[10px] text-amber-200">Active Holomap Wallet</div></div>
            </div>
          ))}
          {tab === 'tape' && txRows.map((tx) => (
            <div key={tx.id || tx.txId} onClick={() => { if (tx.txType !== 'ENLISTMENT_VAULT_CLAIM' && onSelectOfferOnMarket) { onClose(); onSelectOfferOnMarket({ offerId: tx.offerId || '', itemId: tx.itemId || '', symbol: tx.symbol || '', qty: tx.quantity || 1, unitPrice: tx.unitPrice || 0, totalCrystals: tx.priceCrystals || 0, maker: tx.makerName || '', isFilled: tx.txType === 'FILLED_TRADE' }); } }} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2 hover:border-amber-400/60 cursor-pointer">
              <div className="flex flex-wrap items-center gap-2"><span className="rounded bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 text-[9.5px] font-black text-amber-200">{tx.txType === 'FILLED_TRADE' ? '⚡ FILLED SALE' : tx.txType === 'ENLISTMENT_VAULT_CLAIM' ? '🐺 VAULT CLAIMED' : '🛎️ NEW ASK'}</span><strong className="text-white">{tx.symbol}</strong><span className="text-zinc-400">×{Number(tx.quantity || 1).toLocaleString()}</span><span className="font-bold text-amber-300">{Number(tx.priceCrystals || 0).toLocaleString()}c</span><span className="text-cyan-300 font-bold">@{tx.makerName}</span></div>
              <div className="flex items-center gap-2"><span className="font-black text-emerald-300">+{Number(tx.stockBytesAwarded || 0).toLocaleString()} $SBYTE</span><span className={'rounded px-1.5 py-0.5 text-[9px] font-bold ' + (tx.isOmnihubMember ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-500/20 text-amber-200')}>{tx.isOmnihubMember ? '✓ AUTO-CREDITED' : '🔒 IN ESCROW'}</span></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}