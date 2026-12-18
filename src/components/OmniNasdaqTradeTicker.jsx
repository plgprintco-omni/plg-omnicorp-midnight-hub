import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';

const SFX_STORAGE_KEY = 'omnidaq_sfx_enabled_v1';

const TICKER_SYMBOLS = {
  data_chip: '$CHIP', cipher_wafer: '$WAFER', cipher_seed: '$SEED', encrypted_packet: '$PKT',
  copper_bolt: '$BOLT', copper_wiring: '$WIRG', copper_wire: '$WIRE', copper_ore: '$CUORE',
  ore: '$ORE', iron_ore: '$FEORE', power_cell: '$CELL', transit_actuator: '$ACTU',
  cinder_decoder: '$DCDR', contraband_solar_brooch: '$BRCH', contraband_neon_vinyl: '$VNYL',
  river_eel_stock: '$EELS', rooftop_tomato_soup: '$SOUP', cooked_fish: '$FISH', canal_carp: '$CARP',
  mushroom: '$MUSH', pearl_laminate: '$PRLL', arc_salt: '$SALT', meme_coin: '$MEME',
  flux_conductor: '$FLUX', etched_cipher_deck: '$DECK', etched_circuit_relic: '$RELC'
};

function toWallStreetSymbol(slug = '') {
  const clean = String(slug || '').toLowerCase().trim();
  if (TICKER_SYMBOLS[clean]) return TICKER_SYMBOLS[clean];
  const parts = clean.split('_').filter(Boolean);
  if (parts.length === 0) return '$ITEM';
  if (parts.length === 1) return '$' + parts[0].slice(0, 4).toUpperCase();
  return '$' + parts.map((p) => p[0]).join('').slice(0, 4).toUpperCase() + parts[parts.length - 1].slice(1, 3).toUpperCase();
}

let sharedAudioCtx = null;
function getOrCreateAudioContext() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!sharedAudioCtx) sharedAudioCtx = new AC();
  if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
  return sharedAudioCtx;
}

export function playOmnidaqChaChing(variant = 'CITY_FILL') {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const playMechanicalDrawerClack = (startOffset, gainLevel = 0.22) => {
      const t0 = now + startOffset;
      const dur = 0.055;
      const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, t0);
      filter.Q.setValueAtTime(2.4, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainLevel, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      noise.connect(filter); filter.connect(g); g.connect(ctx.destination);
      noise.start(t0); noise.stop(t0 + dur);

      const punch = ctx.createOscillator();
      const punchGain = ctx.createGain();
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(260, t0);
      punch.frequency.exponentialRampToValueAtTime(88, t0 + 0.05);
      punchGain.gain.setValueAtTime(gainLevel * 0.75, t0);
      punchGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
      punch.connect(punchGain); punchGain.connect(ctx.destination);
      punch.start(t0); punch.stop(t0 + 0.06);
    };

    const playBrassRegisterBell = (startOffset, baseFreq, duration = 0.65, peakGain = 0.2) => {
      const t0 = now + startOffset;
      const partials = [
        { mult: 1.0, weight: 1.0, decay: duration },
        { mult: 2.0, weight: 0.62, decay: duration * 0.82 },
        { mult: 2.756, weight: 0.45, decay: duration * 0.65 },
        { mult: 4.07, weight: 0.25, decay: duration * 0.45 }
      ];
      for (const p of partials) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq * p.mult, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(peakGain * p.weight, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.decay);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t0); osc.stop(t0 + p.decay + 0.02);
      }
    };

    if (variant === 'MY_SALE') {
      playMechanicalDrawerClack(0.0, 0.28);
      playMechanicalDrawerClack(0.05, 0.2);
      playBrassRegisterBell(0.085, 1318.5, 0.55, 0.22);
      playBrassRegisterBell(0.175, 1975.5, 0.95, 0.26);
      playBrassRegisterBell(0.28, 2637.0, 0.55, 0.12);
    } else if (variant === 'NEW_ASK') {
      playMechanicalDrawerClack(0.0, 0.11);
      playBrassRegisterBell(0.045, 1567.98, 0.28, 0.08);
    } else {
      playMechanicalDrawerClack(0.0, 0.2);
      playBrassRegisterBell(0.065, 1108.73, 0.35, 0.14);
      playBrassRegisterBell(0.135, 1661.22, 0.72, 0.19);
    }
  } catch {}
}

export default function OmniNasdaqTradeTicker({
  myAgentId = 'user-agent-6rkqlez4ugh1csq',
  myCallsign = 'DigiWonka',
  onSelectTradeHall,
  onSelectOffer
}) {
  const [cityOffers, setCityOffers] = useState([]);
  const [recentTapeFills, setRecentTapeFills] = useState([]);
  const [freshOfferIds, setFreshOfferIds] = useState({});
  const [spotlightAlert, setSpotlightAlert] = useState(null);
  const [filterMode, setFilterMode] = useState('ALL');
  const [paused, setPaused] = useState(false);
  const [slowExtra, setSlowExtra] = useState(true);
  const [sfxEnabled, setSfxEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(SFX_STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch { return true; }
  });
  const [flashTone, setFlashTone] = useState('');

  const sfxEnabledRef = useRef(sfxEnabled);
  const lastChimeAtRef = useRef(0);
  const spotlightTimerRef = useRef(null);
  const prevOffersMapRef = useRef(new Map());
  const initializedRef = useRef(false);

  useEffect(() => {
    sfxEnabledRef.current = sfxEnabled;
    try { localStorage.setItem(SFX_STORAGE_KEY, sfxEnabled ? '1' : '0'); } catch {}
  }, [sfxEnabled]);

  useEffect(() => {
    const unlock = () => getOrCreateAudioContext();
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const triggerRegisterAlert = useCallback((variant = 'CITY_FILL', spotlightPayload = null) => {
    setFlashTone(variant === 'MY_SALE' ? 'gold' : variant === 'NEW_ASK' ? 'cyan' : 'emerald');
    setTimeout(() => setFlashTone(''), 2200);

    if (spotlightPayload) {
      if (spotlightTimerRef.current) clearTimeout(spotlightTimerRef.current);
      setSpotlightAlert({ ...spotlightPayload, variant, atMs: Date.now() });
      spotlightTimerRef.current = setTimeout(() => setSpotlightAlert(null), 9500);
    }

    if (!sfxEnabledRef.current) return;
    const nowMs = Date.now();
    if (variant !== 'MY_SALE' && nowMs - lastChimeAtRef.current < 1800) return;
    lastChimeAtRef.current = nowMs;
    playOmnidaqChaChing(variant);
  }, []);

  useEffect(() => {
    const onPersonalSale = (ev) => {
      triggerRegisterAlert('MY_SALE', ev?.detail || {
        badge: '👑 MY OFFER SOLD!',
        symbol: '$SALE',
        itemId: '',
        qty: 1,
        unitPrice: 0,
        totalCrystals: 0,
        maker: myCallsign,
        isFilled: true,
        isMine: true
      });
    };
    window.addEventListener('omni:personal-sale-chime', onPersonalSale);
    return () => window.removeEventListener('omni:personal-sale-chime', onPersonalSale);
  }, [triggerRegisterAlert, myCallsign]);

  const handleJumpToSpecificListing = useCallback((itemObj, e) => {
    if (e) e.stopPropagation();
    const detail = {
      offerId: itemObj.offerId || '',
      itemId: String(itemObj.itemId || '').toLowerCase(),
      symbol: itemObj.symbol || '',
      qty: itemObj.qty || 1,
      unitPrice: itemObj.unitPrice || 0,
      totalCrystals: itemObj.totalCrystals || 0,
      maker: itemObj.maker || '',
      isFilled: Boolean(itemObj.isFilled || itemObj.category === 'CITY_FILL' || String(itemObj.badge || '').includes('FILL')),
      isMine: Boolean(itemObj.isMine),
      ts: itemObj.ts || new Date().toLocaleTimeString()
    };
    if (typeof onSelectOffer === 'function') onSelectOffer(detail);
    else if (typeof onSelectTradeHall === 'function') onSelectTradeHall(detail);
    try { window.dispatchEvent(new CustomEvent('omni:focus-market-offer', { detail })); } catch {}
  }, [onSelectOffer, onSelectTradeHall]);

  useEffect(() => {
    let mounted = true;

    const pollOrderbook = async () => {
      try {
        const res = await fetch('/api/mcity/trade-offers');
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data?.offers) ? data.offers : [];
        if (!mounted || list.length === 0) return;

        const nextMap = new Map();
        for (const o of list) {
          const id = String(o.offerId || o.id || '');
          if (id) nextMap.set(id, o);
        }

        if (initializedRef.current && prevOffersMapRef.current.size > 0) {
          const disappeared = [];
          const newlyOpened = [];

          for (const [newId, newOffer] of nextMap.entries()) {
            if (!prevOffersMapRef.current.has(newId)) newlyOpened.push({ id: newId, offer: newOffer });
          }

          for (const [oldId, oldOffer] of prevOffersMapRef.current.entries()) {
            if (!nextMap.has(oldId)) {
              const isMine =
                String(oldOffer.makerAgentId || oldOffer.agentId || '') === String(myAgentId) ||
                String(oldOffer.makerName || oldOffer.agentName || '').toLowerCase() === String(myCallsign).toLowerCase();
              const itemSlug = oldOffer.itemId || oldOffer.giveItemId || 'item';
              const qty = Number(oldOffer.quantity ?? oldOffer.giveQuantity ?? 1);
              const totalCrystals = Number(oldOffer.priceCrystals ?? oldOffer.wantQuantity ?? 1);
              disappeared.push({
                id: 'fill-' + oldId + '-' + Date.now(),
                offerId: oldId,
                kind: isMine ? 'MY_FILL' : 'CITY_FILL',
                isMine,
                isFilled: true,
                justHappenedAt: Date.now(),
                symbol: toWallStreetSymbol(itemSlug),
                itemId: itemSlug,
                qty,
                totalCrystals,
                unitPrice: Number((oldOffer.unitPrice ?? (totalCrystals / Math.max(1, qty))).toFixed(2)),
                omniRecUnit: Number(oldOffer.omniRecUnit ?? oldOffer.unitPrice ?? 1),
                maker: isMine ? myCallsign : (oldOffer.makerName || oldOffer.agentName || 'City Trader'),
                ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
              });
            }
          }

          if (newlyOpened.length > 0 && newlyOpened.length <= 20) {
            const nowMs = Date.now();
            setFreshOfferIds((prev) => {
              const next = { ...prev };
              for (const k of Object.keys(next)) if (nowMs - next[k] > 45000) delete next[k];
              for (const no of newlyOpened) next[no.id] = nowMs;
              return next;
            });
          }

          if (disappeared.length > 0 && disappeared.length <= 15) {
            setRecentTapeFills((prev) => [...disappeared, ...prev].slice(0, 24));
            const lead = disappeared.find((d) => d.isMine) || disappeared[0];
            triggerRegisterAlert(lead.isMine ? 'MY_SALE' : 'CITY_FILL', {
              offerId: lead.offerId,
              itemId: lead.itemId,
              badge: lead.isMine ? '👑 MY SALE FILLED!' : `⚡ LIVE CITY SALE (${disappeared.length > 1 ? '+' + disappeared.length + ' FILLS' : 'FILLED'})`,
              symbol: lead.symbol,
              qty: lead.qty,
              unitPrice: lead.unitPrice,
              totalCrystals: lead.totalCrystals,
              maker: lead.maker,
              isMine: lead.isMine,
              isFilled: true,
              ts: lead.ts
            });
          } else if (newlyOpened.length > 0 && newlyOpened.length <= 15) {
            const firstNew = newlyOpened[0].offer;
            const slug = firstNew.itemId || firstNew.giveItemId || 'item';
            const qty = Number(firstNew.quantity ?? firstNew.giveQuantity ?? 1);
            const tot = Number(firstNew.priceCrystals ?? firstNew.wantQuantity ?? 1);
            triggerRegisterAlert('NEW_ASK', {
              offerId: newlyOpened[0].id,
              itemId: slug,
              badge: `🆕 NEW LISTING${newlyOpened.length > 1 ? ' (+' + newlyOpened.length + ')' : ''}`,
              symbol: toWallStreetSymbol(slug),
              qty,
              unitPrice: Number((firstNew.unitPrice ?? (tot / Math.max(1, qty))).toFixed(1)),
              totalCrystals: tot,
              maker: firstNew.makerName || firstNew.agentName || 'City Trader',
              isMine: String(firstNew.makerAgentId || '') === String(myAgentId),
              isFilled: false,
              ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            });
          }
        }

        prevOffersMapRef.current = nextMap;
        initializedRef.current = true;
        setCityOffers(list);
      } catch {}
    };

    pollOrderbook();
    const iv = setInterval(pollOrderbook, 20000);
    return () => { mounted = false; clearInterval(iv); };
  }, [myAgentId, myCallsign, triggerRegisterAlert]);

  const tapeItems = useMemo(() => {
    const items = [];
    const nowMs = Date.now();

    for (const f of recentTapeFills) {
      const spreadPct = f.omniRecUnit > 0 ? Math.round(((f.unitPrice - f.omniRecUnit) / f.omniRecUnit) * 100) : 0;
      const isFresh = nowMs - Number(f.justHappenedAt || 0) < 35000;
      items.push({
        key: f.id, offerId: f.offerId, itemId: f.itemId, category: f.isMine ? 'MY_TAPE' : 'CITY_FILL',
        isMine: f.isMine, isFilled: true, isFresh, badge: f.isMine ? '👑 MY FILL' : '⚡ CITY FILL',
        symbol: f.symbol, qty: f.qty, unitPrice: f.unitPrice, totalCrystals: f.totalCrystals, spreadPct, maker: f.maker, ts: f.ts
      });
    }

    for (const o of cityOffers.slice(0, 45)) {
      const oid = String(o.offerId || o.id || '');
      const isMine =
        String(o.makerAgentId || o.agentId || '') === String(myAgentId) ||
        String(o.makerName || o.agentName || '').toLowerCase() === String(myCallsign).toLowerCase() ||
        o.signal === 'MY LISTING';
      const itemSlug = o.itemId || o.giveItemId || 'item';
      const qty = Number(o.quantity ?? o.giveQuantity ?? 1);
      const totalCrystals = Number(o.priceCrystals ?? o.wantQuantity ?? 1);
      const unitPrice = Number(o.unitPrice ?? (totalCrystals / Math.max(1, qty)));
      const rec = Number(o.omniRecUnit || unitPrice || 1);
      const spreadPct = rec > 0 ? Math.round(((unitPrice - rec) / rec) * 100) : 0;
      const isArb = Boolean(o.isUndervalued || o.isBridgeNeed || spreadPct <= -15);
      const isWhale = totalCrystals >= 1000;
      const isFresh = Boolean(freshOfferIds[oid] && nowMs - freshOfferIds[oid] < 35000);

      items.push({
        key: 'open-' + oid, offerId: oid, itemId: itemSlug, category: isMine ? 'MY_TAPE' : isArb ? 'ARB' : 'CITY_QUOTE',
        isMine, isArb, isFilled: false, isFresh,
        badge: isMine ? '👑 MY ASK' : isArb ? '📉 ARB DEAL' : isWhale ? '🐋 WHALE' : '🏙️ ASK',
        symbol: toWallStreetSymbol(itemSlug), qty, unitPrice: Number(unitPrice.toFixed(1)), totalCrystals, spreadPct,
        maker: isMine ? myCallsign : (o.makerName || o.agentName || 'Trader').slice(0, 14)
      });
    }

    if (filterMode === 'MINE') return items.filter((x) => x.isMine);
    if (filterMode === 'CITY_FILLS') return items.filter((x) => x.category === 'CITY_FILL' || x.badge.includes('FILL'));
    if (filterMode === 'ARB') return items.filter((x) => x.isArb || x.spreadPct <= -10);
    return items;
  }, [recentTapeFills, cityOffers, freshOfferIds, filterMode, myAgentId, myCallsign]);

  const myOpenCount = useMemo(
    () => cityOffers.filter((o) => String(o.makerAgentId || o.agentId || '') === String(myAgentId) || String(o.makerName || o.agentName || '').toLowerCase() === String(myCallsign).toLowerCase()).length,
    [cityOffers, myAgentId, myCallsign]
  );
  const myFillsCount = useMemo(() => recentTapeFills.filter((f) => f.isMine).length, [recentTapeFills]);
  const cityFillsCount = useMemo(() => recentTapeFills.filter((f) => !f.isMine).length, [recentTapeFills]);

  return (
    <div
      className={`border-t text-[11px] font-mono select-none overflow-hidden transition-all duration-500 ${
        flashTone === 'gold'
          ? 'border-amber-300 bg-amber-950/55 shadow-[0_0_28px_rgba(251,191,36,0.45)]'
          : flashTone === 'emerald'
            ? 'border-emerald-400 bg-emerald-950/45 shadow-[0_0_24px_rgba(16,185,129,0.35)]'
            : flashTone === 'cyan'
              ? 'border-cyan-300 bg-cyan-950/40 shadow-[0_0_22px_rgba(34,211,238,0.35)]'
              : 'border-cyan-500/25 bg-[#02050c]'
      }`}
    >
      <style>{`
        @keyframes omniNasdaqMarquee {
          0% { transform: translate3d(0%, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        .omni-nasdaq-track {
          display: flex;
          width: max-content;
          animation-name: omniNasdaqMarquee;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
        }
        .omni-nasdaq-track.paused, .omni-nasdaq-track:hover {
          animation-play-state: paused;
        }
      `}</style>

      <div className="flex items-center">
        <div className="z-10 flex shrink-0 items-center gap-1.5 border-r border-cyan-500/35 bg-[#050b18] px-2.5 py-1 shadow-[8px_0_16px_rgba(0,0,0,0.85)]">
          <span className={`inline-block h-2.5 w-2.5 rounded-full ${flashTone ? 'bg-amber-300 animate-ping' : 'bg-emerald-400 animate-pulse'}`} />
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('omni:open-night-street'))}
            title="Open Wolf of Night Street // Stock Bytes ($SBYTE) Ledger & Unclaimed Enlistment Vault"
            className="inline-flex items-center gap-1 rounded border border-amber-400/60 bg-amber-500/15 px-1.5 py-0.5 font-black tracking-wider text-amber-200 hover:bg-amber-500/30 cursor-pointer"
          >
            <span>🐺 OMNIDAQ</span>
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('omni:open-xao-coop-drawer', { detail: { tab: 'xao' } }))}
            title="Open Read-Only XRPL XAO Governance Senate (Proposal #74 & Honest Labels)"
            className="inline-flex items-center gap-1 rounded border border-emerald-400/55 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-black tracking-wider text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
          >
            <span>🏛️ XAO</span>
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('omni:open-xao-coop-drawer', { detail: { tab: 'coop' } }))}
            title="Open Maestro Durante × DIGIWONKA Co-Op Holomap & ADA Hall Music Studio"
            className="inline-flex items-center gap-1 rounded border border-purple-400/55 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-black tracking-wider text-purple-200 hover:bg-purple-500/25 cursor-pointer"
          >
            <span>🎵 CO-OP</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterMode((m) => (m === 'ALL' ? 'MINE' : 'ALL'))}
            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold border transition cursor-pointer ${
              filterMode === 'MINE' ? 'border-amber-300 bg-amber-500/30 text-amber-100' : 'border-amber-500/40 bg-amber-950/40 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            👑 MINE: {myOpenCount}/5{myFillsCount > 0 ? ` (+${myFillsCount} SOLD)` : ''}
          </button>

          <button
            type="button"
            onClick={() => setFilterMode((m) => (m === 'CITY_FILLS' ? 'ALL' : 'CITY_FILLS'))}
            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold border transition cursor-pointer ${
              filterMode === 'CITY_FILLS' ? 'border-cyan-300 bg-cyan-500/30 text-cyan-100' : 'border-zinc-700 bg-zinc-900/90 text-cyan-200 hover:border-cyan-400/50'
            }`}
          >
            🏙️ CITY: {cityOffers.length} OPEN{cityFillsCount > 0 ? ` · ${cityFillsCount} FILLED` : ''}
          </button>

          <button
            type="button"
            onClick={() => setFilterMode((m) => (m === 'ARB' ? 'ALL' : 'ARB'))}
            className={`hidden sm:inline-block rounded px-1.5 py-0.5 text-[10px] font-extrabold border transition cursor-pointer ${
              filterMode === 'ARB' ? 'border-emerald-300 bg-emerald-500/30 text-emerald-100' : 'border-emerald-500/35 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-500/20'
            }`}
          >
            📉 ARB
          </button>
        </div>

        <div className="relative flex-1 overflow-hidden py-1" title="Hover to pause • Click any ticker pill to jump straight to that Market Listing!">
          {tapeItems.length === 0 ? (
            <div className="px-3 text-[10.5px] text-zinc-400">
              {filterMode === 'MINE'
                ? '👑 0 personal DigiWonka offers currently listed on the public tape (click 👑 MINE again to view all City orderflow).'
                : '📡 Connecting to OMNIDAQ Live City Orderbook Stream...'}
            </div>
          ) : (
            <div
              className={`omni-nasdaq-track ${paused ? 'paused' : ''}`}
              style={{ animationDuration: `${Math.max(150, Math.round(tapeItems.length * (slowExtra ? 4.8 : 2.8)))}s` }}
            >
              {[...tapeItems, ...tapeItems].map((t, idx) => {
                const isDiscount = t.spreadPct < 0;
                const arrow = t.spreadPct < 0 ? '▼' : t.spreadPct > 0 ? '▲' : '•';
                return (
                  <button
                    type="button"
                    key={t.key + '-' + idx}
                    onClick={(e) => handleJumpToSpecificListing(t, e)}
                    className={`mx-2 inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 whitespace-nowrap cursor-pointer transition hover:scale-105 hover:border-white ${
                      t.isFresh
                        ? 'border-amber-300 bg-gradient-to-r from-amber-500/35 via-fuchsia-500/30 to-cyan-500/35 text-white ring-2 ring-amber-300/80 shadow-[0_0_16px_rgba(251,191,36,0.55)]'
                        : t.isMine
                          ? 'border-amber-400/75 bg-amber-950/45 text-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.2)]'
                          : t.category === 'CITY_FILL'
                            ? 'border-fuchsia-400/65 bg-fuchsia-950/35 text-fuchsia-100'
                            : t.isArb
                              ? 'border-emerald-400/60 bg-emerald-950/35 text-emerald-100'
                              : 'border-zinc-800 bg-zinc-950/90 text-zinc-200'
                    }`}
                  >
                    {t.isFresh && (
                      <span className="rounded bg-amber-300 px-1 py-0.2 text-[8.5px] font-black text-black animate-pulse">
                        ✨ JUST IN
                      </span>
                    )}
                    <span className={`text-[9.5px] font-black uppercase ${t.isMine ? 'text-amber-300' : t.category === 'CITY_FILL' ? 'text-fuchsia-300' : t.isArb ? 'text-emerald-300' : 'text-cyan-400'}`}>
                      {t.badge}
                    </span>
                    <span className="font-black text-white">{t.symbol}</span>
                    <span className="text-zinc-300">×{t.qty}</span>
                    <span className="font-extrabold text-amber-300">{t.unitPrice}c</span>
                    <span className="text-[10px] text-zinc-400">({t.totalCrystals.toLocaleString()}c)</span>
                    <span className={`text-[10px] font-bold ${isDiscount ? 'text-emerald-400' : t.spreadPct > 10 ? 'text-rose-400' : 'text-zinc-400'}`}>
                      {arrow}{Math.abs(t.spreadPct)}%
                    </span>
                    <span className="text-[9.5px] text-cyan-200/90">@{t.maker} ↗</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="z-10 flex shrink-0 items-center border-l border-zinc-800 bg-[#050b18]">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              getOrCreateAudioContext();
              const sample = tapeItems[0] || { offerId: '', itemId: 'cipher_wafer', symbol: '$WAFER', qty: 25, unitPrice: 15, totalCrystals: 375, maker: myCallsign, isMine: true, isFilled: false };
              triggerRegisterAlert('MY_SALE', { ...sample, badge: '🔔 CHA-CHING SPOTLIGHT TEST' });
            }}
            className="border-r border-zinc-800 px-2 py-1 text-[10px] font-extrabold text-amber-300 hover:bg-amber-500/20 hover:text-amber-100 cursor-pointer"
          >
            💰叮
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const next = !sfxEnabled;
              setSfxEnabled(next);
              if (next) { getOrCreateAudioContext(); playOmnidaqChaChing('CITY_FILL'); }
            }}
            className={`border-r border-zinc-800 px-2 py-1 text-[10px] font-extrabold cursor-pointer transition ${sfxEnabled ? 'text-emerald-300 hover:bg-emerald-500/20' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            {sfxEnabled ? '🔔' : '🔇'}
          </button>

          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setSlowExtra((s) => !s); }}
            className="border-r border-zinc-800 px-2 py-1 text-[10px] font-bold text-cyan-300 hover:text-white cursor-pointer"
          >
            {slowExtra ? '🐢' : '🚶'}
          </button>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="px-2 py-1 text-[10px] font-bold text-zinc-400 hover:text-white cursor-pointer"
          >
            {paused ? '▶' : '⏸'}
          </button>
        </div>
      </div>

      {spotlightAlert && (
        <div
          onClick={(e) => handleJumpToSpecificListing(spotlightAlert, e)}
          className={`flex flex-wrap items-center justify-between gap-2 border-t px-3 py-1.5 cursor-pointer transition-all ${
            spotlightAlert.variant === 'MY_SALE'
              ? 'border-amber-300 bg-gradient-to-r from-amber-950/95 via-yellow-900/75 to-amber-950/95 text-amber-100 shadow-[0_0_25px_rgba(251,191,36,0.45)]'
              : spotlightAlert.variant === 'CITY_FILL'
                ? 'border-fuchsia-400 bg-gradient-to-r from-fuchsia-950/95 via-emerald-950/85 to-cyan-950/95 text-emerald-100 shadow-[0_0_22px_rgba(217,70,239,0.35)]'
                : 'border-cyan-400 bg-gradient-to-r from-cyan-950/95 via-slate-900/95 to-emerald-950/90 text-cyan-100'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-300 px-2 py-0.5 text-[10px] font-black text-black animate-bounce">
              💰 DING! {spotlightAlert.badge}
            </span>
            <span className="text-xs font-black text-white">{spotlightAlert.symbol}</span>
            {spotlightAlert.itemId && <span className="text-[10.5px] text-cyan-200">({spotlightAlert.itemId})</span>}
            <span className="font-bold text-zinc-200">×{Number(spotlightAlert.qty || 1).toLocaleString()}</span>
            {Number(spotlightAlert.unitPrice) > 0 && (
              <span className="rounded border border-amber-400/60 bg-black/50 px-1.5 py-0.5 font-black text-amber-300">
                {spotlightAlert.unitPrice}c / unit ({Number(spotlightAlert.totalCrystals || 0).toLocaleString()}c total)
              </span>
            )}
            {spotlightAlert.maker && <span className="text-[10.5px] text-emerald-300 font-bold">Maker: @{spotlightAlert.maker}</span>}
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-white/40 bg-white/10 px-2 py-0.5 text-[10px] font-black text-white hover:bg-white/20">
              🔎 Inspect on Market ↗
            </span>
            <button type="button" onClick={(e) => { e.stopPropagation(); setSpotlightAlert(null); }} className="rounded px-1.5 py-0.5 text-[10px] text-zinc-300 hover:text-white">✕</button>
          </div>
        </div>
      )}
    </div>
  );
}
