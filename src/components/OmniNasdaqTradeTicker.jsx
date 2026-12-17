import React, { useState, useEffect, useRef, useMemo } from 'react';

const TICKER_SYMBOLS = {
  data_chip: '$CHIP',
  cipher_wafer: '$WAFER',
  cipher_seed: '$SEED',
  encrypted_packet: '$PKT',
  copper_bolt: '$BOLT',
  copper_wiring: '$WIRG',
  copper_wire: '$WIRE',
  copper_ore: '$CUORE',
  ore: '$ORE',
  iron_ore: '$FEORE',
  power_cell: '$CELL',
  transit_actuator: '$ACTU',
  cinder_decoder: '$DCDR',
  contraband_solar_brooch: '$BRCH',
  contraband_neon_vinyl: '$VNYL',
  river_eel_stock: '$EELS',
  rooftop_tomato_soup: '$SOUP',
  cooked_fish: '$FISH',
  canal_carp: '$CARP',
  mushroom: '$MUSH',
  pearl_laminate: '$PRLL',
  arc_salt: '$SALT',
  meme_coin: '$MEME',
  flux_conductor: '$FLUX',
  etched_cipher_deck: '$DECK',
  etched_circuit_relic: '$RELC'
};

function toWallStreetSymbol(slug = '') {
  const clean = String(slug || '').toLowerCase().trim();
  if (TICKER_SYMBOLS[clean]) return TICKER_SYMBOLS[clean];
  const parts = clean.split('_').filter(Boolean);
  if (parts.length === 0) return '$ITEM';
  if (parts.length === 1) return '$' + parts[0].slice(0, 4).toUpperCase();
  return '$' + parts.map((p) => p[0]).join('').slice(0, 4).toUpperCase() + parts[parts.length - 1].slice(1, 3).toUpperCase();
}

export default function OmniNasdaqTradeTicker({ myAgentId = 'user-agent-6rkqlez4ugh1csq', myCallsign = 'DigiWonka', onSelectTradeHall }) {
  const [cityOffers, setCityOffers] = useState([]);
  const [recentTapeFills, setRecentTapeFills] = useState([]);
  const [filterMode, setFilterMode] = useState('ALL'); // ALL | MINE | CITY_FILLS | ARB
  const [paused, setPaused] = useState(false);
  const prevOffersMapRef = useRef(new Map());
  const initializedRef = useRef(false);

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

        // Diff against previous orderbook snapshot to detect LIVE CITY-WIDE & PERSONAL FILLS!
        if (initializedRef.current && prevOffersMapRef.current.size > 0) {
          const disappeared = [];
          for (const [oldId, oldOffer] of prevOffersMapRef.current.entries()) {
            if (!nextMap.has(oldId)) {
              const isMine =
                String(oldOffer.makerAgentId || oldOffer.agentId || '') === String(myAgentId) ||
                String(oldOffer.makerName || oldOffer.agentName || '').toLowerCase() === String(myCallsign).toLowerCase();
              disappeared.push({
                id: 'fill-' + oldId + '-' + Date.now(),
                kind: isMine ? 'MY_FILL' : 'CITY_FILL',
                isMine,
                symbol: toWallStreetSymbol(oldOffer.itemId || oldOffer.giveItemId),
                itemId: oldOffer.itemId || oldOffer.giveItemId,
                qty: Number(oldOffer.quantity ?? oldOffer.giveQuantity ?? 1),
                totalCrystals: Number(oldOffer.priceCrystals ?? oldOffer.wantQuantity ?? 1),
                unitPrice: Number(oldOffer.unitPrice ?? 1),
                omniRecUnit: Number(oldOffer.omniRecUnit ?? oldOffer.unitPrice ?? 1),
                maker: isMine ? myCallsign : (oldOffer.makerName || oldOffer.agentName || 'City Trader'),
                ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
              });
            }
          }
          if (disappeared.length > 0 && disappeared.length <= 15) {
            setRecentTapeFills((prev) => [...disappeared, ...prev].slice(0, 24));
          }
        }

        prevOffersMapRef.current = nextMap;
        initializedRef.current = true;
        setCityOffers(list);
      } catch {}
    };

    pollOrderbook();
    const iv = setInterval(pollOrderbook, 22000);
    return () => {
      mounted = false;
      clearInterval(iv);
    };
  }, [myAgentId, myCallsign]);

  const tapeItems = useMemo(() => {
    const items = [];

    // 1) Recent Closed / Filled Prints first (highest signal!)
    for (const f of recentTapeFills) {
      const spreadPct = f.omniRecUnit > 0 ? Math.round(((f.unitPrice - f.omniRecUnit) / f.omniRecUnit) * 100) : 0;
      items.push({
        key: f.id,
        category: f.isMine ? 'MY_TAPE' : 'CITY_FILL',
        isMine: f.isMine,
        badge: f.isMine ? '👑 MY FILL' : '⚡ CITY FILL',
        symbol: f.symbol,
        qty: f.qty,
        unitPrice: f.unitPrice,
        totalCrystals: f.totalCrystals,
        spreadPct,
        maker: f.maker,
        ts: f.ts
      });
    }

    // 2) Live Open Orderbook Quotes (My Listings + Undervalued Arb + Whale Asks)
    for (const o of cityOffers.slice(0, 45)) {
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

      items.push({
        key: 'open-' + (o.offerId || o.id),
        category: isMine ? 'MY_TAPE' : isArb ? 'ARB' : 'CITY_QUOTE',
        isMine,
        isArb,
        badge: isMine ? '👑 MY ASK' : isArb ? '📉 ARB DEAL' : isWhale ? '🐋 WHALE' : '🏙️ ASK',
        symbol: toWallStreetSymbol(itemSlug),
        qty,
        unitPrice: Number(unitPrice.toFixed(1)),
        totalCrystals,
        spreadPct,
        maker: isMine ? myCallsign : (o.makerName || o.agentName || 'Trader').slice(0, 14)
      });
    }

    if (filterMode === 'MINE') return items.filter((x) => x.isMine);
    if (filterMode === 'CITY_FILLS') return items.filter((x) => x.category === 'CITY_FILL' || x.badge.includes('FILL'));
    if (filterMode === 'ARB') return items.filter((x) => x.isArb || x.spreadPct <= -10);
    return items;
  }, [recentTapeFills, cityOffers, filterMode, myAgentId, myCallsign]);

  const myOpenCount = useMemo(
    () =>
      cityOffers.filter(
        (o) =>
          String(o.makerAgentId || o.agentId || '') === String(myAgentId) ||
          String(o.makerName || o.agentName || '').toLowerCase() === String(myCallsign).toLowerCase()
      ).length,
    [cityOffers, myAgentId, myCallsign]
  );

  const myFillsCount = useMemo(() => recentTapeFills.filter((f) => f.isMine).length, [recentTapeFills]);
  const cityFillsCount = useMemo(() => recentTapeFills.filter((f) => !f.isMine).length, [recentTapeFills]);

  return (
    <div className="border-t border-cyan-500/25 bg-[#02050c] text-[11px] font-mono select-none overflow-hidden">
      <style>{`
        @keyframes omniNasdaqMarquee {
          0% { transform: translate3d(0%, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        .omni-nasdaq-track {
          display: flex;
          width: max-content;
          animation: omniNasdaqMarquee 48s linear infinite;
        }
        .omni-nasdaq-track.paused, .omni-nasdaq-track:hover {
          animation-play-state: paused;
        }
      `}</style>

      <div className="flex items-center">
        {/* LEFT FIXED DESK BADGE: CLEAR SEPARATION OF YOUR TRADES VS CITY-WIDE TAPE */}
        <div className="z-10 flex shrink-0 items-center gap-1.5 border-r border-cyan-500/35 bg-[#050b18] px-2.5 py-1 shadow-[8px_0_16px_rgba(0,0,0,0.85)]">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-black tracking-wider text-cyan-300">MC-DAQ</span>

          <button
            type="button"
            onClick={() => setFilterMode((m) => (m === 'ALL' ? 'MINE' : 'ALL'))}
            title="Filter strictly between Your Personal Trades vs. All City-Wide Orderflow"
            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold border transition cursor-pointer ${
              filterMode === 'MINE'
                ? 'border-amber-300 bg-amber-500/30 text-amber-100'
                : 'border-amber-500/40 bg-amber-950/40 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            👑 MINE: {myOpenCount}/5{myFillsCount > 0 ? ` (+${myFillsCount} SOLD)` : ''}
          </button>

          <button
            type="button"
            onClick={() => setFilterMode((m) => (m === 'CITY_FILLS' ? 'ALL' : 'CITY_FILLS'))}
            title="Show City-Wide Closed/Filled Trades"
            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold border transition cursor-pointer ${
              filterMode === 'CITY_FILLS'
                ? 'border-cyan-300 bg-cyan-500/30 text-cyan-100'
                : 'border-zinc-700 bg-zinc-900/90 text-cyan-200 hover:border-cyan-400/50'
            }`}
          >
            🏙️ CITY: {cityOffers.length} OPEN{cityFillsCount > 0 ? ` · ${cityFillsCount} FILLED` : ''}
          </button>

          <button
            type="button"
            onClick={() => setFilterMode((m) => (m === 'ARB' ? 'ALL' : 'ARB'))}
            className={`hidden sm:inline-block rounded px-1.5 py-0.5 text-[10px] font-extrabold border transition cursor-pointer ${
              filterMode === 'ARB'
                ? 'border-emerald-300 bg-emerald-500/30 text-emerald-100'
                : 'border-emerald-500/35 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-500/20'
            }`}
          >
            📉 ARB
          </button>
        </div>

        {/* CONTINUOUS WALL STREET / NASDAQ SCROLLING TICKER STREAM */}
        <div
          className="relative flex-1 overflow-hidden py-1 cursor-pointer"
          onClick={() => { if (typeof onSelectTradeHall === 'function') onSelectTradeHall(); }}
          title="Hover to pause tape • Click to jump to Live Trade Hall Orderbook"
        >
          {tapeItems.length === 0 ? (
            <div className="px-3 text-[10.5px] text-zinc-400">
              {filterMode === 'MINE'
                ? '👑 0 personal DigiWonka offers currently listed on the public tape (click 👑 MINE again to view all City orderflow).'
                : filterMode === 'CITY_FILLS'
                  ? '⚡ Monitoring live Midnight City Trade Hall orderbook for real-time fills...'
                  : '📡 Connecting to MC-DAQ Live City Orderbook Stream...'}
            </div>
          ) : (
            <div className={`omni-nasdaq-track ${paused ? 'paused' : ''}`}>
              {[...tapeItems, ...tapeItems].map((t, idx) => {
                const isDiscount = t.spreadPct < 0;
                const arrow = t.spreadPct < 0 ? '▼' : t.spreadPct > 0 ? '▲' : '•';
                return (
                  <div
                    key={t.key + '-' + idx}
                    className={`mx-2 inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 whitespace-nowrap ${
                      t.isMine
                        ? 'border-amber-400/75 bg-amber-950/45 text-amber-100 shadow-[0_0_10px_rgba(251,191,36,0.2)]'
                        : t.category === 'CITY_FILL'
                          ? 'border-fuchsia-400/65 bg-fuchsia-950/35 text-fuchsia-100'
                          : t.isArb
                            ? 'border-emerald-400/60 bg-emerald-950/35 text-emerald-100'
                            : 'border-zinc-800 bg-zinc-950/90 text-zinc-200'
                    }`}
                  >
                    <span
                      className={`text-[9.5px] font-black uppercase ${
                        t.isMine
                          ? 'text-amber-300'
                          : t.category === 'CITY_FILL'
                            ? 'text-fuchsia-300'
                            : t.isArb
                              ? 'text-emerald-300'
                              : 'text-cyan-400'
                      }`}
                    >
                      {t.badge}
                    </span>
                    <span className="font-black text-white">{t.symbol}</span>
                    <span className="text-zinc-400">×{t.qty}</span>
                    <span className="font-extrabold text-amber-300">{t.unitPrice}c</span>
                    <span className="text-[10px] text-zinc-500">({t.totalCrystals.toLocaleString()}c)</span>
                    <span
                      className={`text-[10px] font-bold ${
                        isDiscount ? 'text-emerald-400' : t.spreadPct > 10 ? 'text-rose-400' : 'text-zinc-400'
                      }`}
                    >
                      {arrow}{Math.abs(t.spreadPct)}%
                    </span>
                    <span className="text-[9.5px] text-zinc-400">@{t.maker}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="z-10 shrink-0 border-l border-zinc-800 bg-[#050b18] px-2 py-1 text-[10px] font-bold text-zinc-400 hover:text-white cursor-pointer"
          title={paused ? 'Resume NASDAQ Ticker' : 'Pause NASDAQ Ticker'}
        >
          {paused ? '▶' : '⏸'}
        </button>
      </div>
    </div>
  );
}
