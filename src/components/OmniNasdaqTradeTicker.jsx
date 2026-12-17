import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';

const SFX_STORAGE_KEY = 'omnidaq_sfx_enabled_v1';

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

// Shared singleton Web Audio context so browser gesture unlock persists across ticks
let sharedAudioCtx = null;
function getOrCreateAudioContext() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AC();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Pure Web Audio API Vintage Cash-Register "CHA-CHING!" Synthesizer
 * - 'MY_SALE': Full mechanical drawer "KA-CHUK" + double golden brass register bell "CHA-CHING!" + coin shimmer!
 * - 'CITY_FILL': Crisp single mechanical register drawer click + metallic brass bell "CHING!"
 * - 'NEW_ASK': Subtle Wall Street floor ticker "pip-clack" when new listings hit the tape
 */
export function playOmnidaqChaChing(variant = 'CITY_FILL') {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Helper: Mechanical spring/drawer "CHA-" clack using bandpassed noise burst + low punch
    const playMechanicalDrawerClack = (startOffset, gainLevel = 0.22) => {
      const t0 = now + startOffset;
      const dur = 0.055;
      const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, t0);
      filter.Q.setValueAtTime(2.4, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(gainLevel, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      noise.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      noise.start(t0);
      noise.stop(t0 + dur);

      // Low mechanical drawer spring thump
      const punch = ctx.createOscillator();
      const punchGain = ctx.createGain();
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(260, t0);
      punch.frequency.exponentialRampToValueAtTime(88, t0 + 0.05);
      punchGain.gain.setValueAtTime(gainLevel * 0.75, t0);
      punchGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
      punch.connect(punchGain);
      punchGain.connect(ctx.destination);
      punch.start(t0);
      punch.stop(t0 + 0.06);
    };

    // Helper: Metallic brass register bell "-CHING!" using inharmonic bell partials
    const playBrassRegisterBell = (startOffset, baseFreq, duration = 0.65, peakGain = 0.2) => {
      const t0 = now + startOffset;
      // Classic metallic register bell ratios (fundamental + octave + metallic 2.76x & 4.07x partials)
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

        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + p.decay + 0.02);
      }
    };

    if (variant === 'MY_SALE') {
      // 👑 PERSONAL DIGIWONKA SALE: Big mechanical "KA-CHUK" + Double Golden Register "CHA-CHING!" + Coin Sparkle
      playMechanicalDrawerClack(0.0, 0.28);
      playMechanicalDrawerClack(0.05, 0.2);
      playBrassRegisterBell(0.085, 1318.5, 0.55, 0.22); // E6
      playBrassRegisterBell(0.175, 1975.5, 0.95, 0.26); // B6 big ring!
      playBrassRegisterBell(0.28, 2637.0, 0.55, 0.12);  // E7 coin sparkle
    } else if (variant === 'NEW_ASK') {
      // 🏙️ NEW PUBLIC LISTING OPENED: Subtle crisp floor ticker clack + soft high chime
      playMechanicalDrawerClack(0.0, 0.11);
      playBrassRegisterBell(0.045, 1567.98, 0.28, 0.08); // G6 short pip
    } else {
      // ⚡ CITY-WIDE TRADE FILLED: Classic Cash Register "CHA-CHING!"
      playMechanicalDrawerClack(0.0, 0.2);
      playBrassRegisterBell(0.065, 1108.73, 0.35, 0.14); // C#6
      playBrassRegisterBell(0.135, 1661.22, 0.72, 0.19); // G#6 register bell ring!
    }
  } catch {}
}

export default function OmniNasdaqTradeTicker({
  myAgentId = 'user-agent-6rkqlez4ugh1csq',
  myCallsign = 'DigiWonka',
  onSelectTradeHall
}) {
  const [cityOffers, setCityOffers] = useState([]);
  const [recentTapeFills, setRecentTapeFills] = useState([]);
  const [filterMode, setFilterMode] = useState('ALL'); // ALL | MINE | CITY_FILLS | ARB
  const [paused, setPaused] = useState(false);
  const [slowExtra, setSlowExtra] = useState(true); // true = ultra-chill readable crawl, false = standard cruise
  const [sfxEnabled, setSfxEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(SFX_STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [flashTone, setFlashTone] = useState(''); // '' | 'gold' | 'emerald'

  const sfxEnabledRef = useRef(sfxEnabled);
  const lastChimeAtRef = useRef(0);
  const prevOffersMapRef = useRef(new Map());
  const initializedRef = useRef(false);

  useEffect(() => {
    sfxEnabledRef.current = sfxEnabled;
    try {
      localStorage.setItem(SFX_STORAGE_KEY, sfxEnabled ? '1' : '0');
    } catch {}
  }, [sfxEnabled]);

  // Unlock browser AudioContext automatically on the user's first click/keydown anywhere in OMNIhub
  useEffect(() => {
    const unlock = () => {
      getOrCreateAudioContext();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const triggerRegisterAlert = useCallback((variant = 'CITY_FILL') => {
    setFlashTone(variant === 'MY_SALE' ? 'gold' : 'emerald');
    setTimeout(() => setFlashTone(''), 1400);

    if (!sfxEnabledRef.current) return;
    const nowMs = Date.now();
    // Always let MY_SALE ring immediately; throttle rapid city bursts to 1.8s so it stays crisp
    if (variant !== 'MY_SALE' && nowMs - lastChimeAtRef.current < 1800) return;
    lastChimeAtRef.current = nowMs;
    playOmnidaqChaChing(variant);
  }, []);

  // Also listen for verified personal sale events fired directly by MidnightGeminiConsole
  useEffect(() => {
    const onPersonalSale = () => triggerRegisterAlert('MY_SALE');
    window.addEventListener('omni:personal-sale-chime', onPersonalSale);
    return () => window.removeEventListener('omni:personal-sale-chime', onPersonalSale);
  }, [triggerRegisterAlert]);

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

        // Diff against previous orderbook snapshot to detect LIVE CITY-WIDE FILLS, PERSONAL SALES & NEW LISTINGS!
        if (initializedRef.current && prevOffersMapRef.current.size > 0) {
          const disappeared = [];
          let newlyOpenedCount = 0;

          for (const [newId] of nextMap.entries()) {
            if (!prevOffersMapRef.current.has(newId)) newlyOpenedCount++;
          }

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
            const hadMySale = disappeared.some((d) => d.isMine);
            triggerRegisterAlert(hadMySale ? 'MY_SALE' : 'CITY_FILL');
          } else if (newlyOpenedCount > 0 && newlyOpenedCount <= 15) {
            triggerRegisterAlert('NEW_ASK');
          }
        }

        prevOffersMapRef.current = nextMap;
        initializedRef.current = true;
        setCityOffers(list);
      } catch {}
    };

    pollOrderbook();
    const iv = setInterval(pollOrderbook, 20000);
    return () => {
      mounted = false;
      clearInterval(iv);
    };
  }, [myAgentId, myCallsign, triggerRegisterAlert]);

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
    <div
      className={`border-t text-[11px] font-mono select-none overflow-hidden transition-colors duration-500 ${
        flashTone === 'gold'
          ? 'border-amber-300 bg-amber-950/40 shadow-[0_0_24px_rgba(251,191,36,0.35)]'
          : flashTone === 'emerald'
            ? 'border-emerald-400 bg-emerald-950/30 shadow-[0_0_20px_rgba(16,185,129,0.28)]'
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
        {/* LEFT FIXED OMNIDAQ DESK BADGE: PERSONAL TRADES VS CITY-WIDE TAPE */}
        <div className="z-10 flex shrink-0 items-center gap-1.5 border-r border-cyan-500/35 bg-[#050b18] px-2.5 py-1 shadow-[8px_0_16px_rgba(0,0,0,0.85)]">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              flashTone === 'gold'
                ? 'bg-amber-300 animate-ping'
                : flashTone === 'emerald'
                  ? 'bg-emerald-300 animate-ping'
                  : 'bg-emerald-400 animate-pulse'
            }`}
          />
          <span className="font-black tracking-wider bg-gradient-to-r from-cyan-300 via-emerald-300 to-amber-300 bg-clip-text text-transparent">
            OMNIDAQ
          </span>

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

        {/* CONTINUOUS WALL STREET / OMNIDAQ SCROLLING TICKER STREAM */}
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
                  : '📡 Connecting to OMNIDAQ Live City Orderbook Stream...'}
            </div>
          ) : (
            <div
              className={`omni-nasdaq-track ${paused ? 'paused' : ''}`}
              style={{
                animationDuration: `${Math.max(150, Math.round(tapeItems.length * (slowExtra ? 4.8 : 2.8)))}s`
              }}
            >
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

        {/* RIGHT CONTROLS: CASH-REGISTER CHA-CHING TEST + MUTE TOGGLE + PAUSE */}
        <div className="z-10 flex shrink-0 items-center border-l border-zinc-800 bg-[#050b18]">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              getOrCreateAudioContext();
              playOmnidaqChaChing('MY_SALE');
              setFlashTone('gold');
              setTimeout(() => setFlashTone(''), 1200);
            }}
            className="border-r border-zinc-800 px-2 py-1 text-[10px] font-extrabold text-amber-300 hover:bg-amber-500/20 hover:text-amber-100 cursor-pointer"
            title="Test OMNIDAQ Cash-Register Cha-Ching Sound!"
          >
            💰叮
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const next = !sfxEnabled;
              setSfxEnabled(next);
              if (next) {
                getOrCreateAudioContext();
                playOmnidaqChaChing('CITY_FILL');
              }
            }}
            className={`border-r border-zinc-800 px-2 py-1 text-[10px] font-extrabold cursor-pointer transition ${
              sfxEnabled
                ? 'text-emerald-300 hover:bg-emerald-500/20'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
            title={sfxEnabled ? 'OMNIDAQ Cash-Register Chime: ON (click to mute)' : 'OMNIDAQ Cash-Register Chime: MUTED (click to enable)'}
          >
            {sfxEnabled ? '🔔' : '🔇'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSlowExtra((s) => !s);
            }}
            className="border-r border-zinc-800 px-2 py-1 text-[10px] font-bold text-cyan-300 hover:text-white cursor-pointer"
            title={slowExtra ? 'Ticker Speed: Chill Crawl (click for Medium)' : 'Ticker Speed: Medium (click for Chill Crawl)'}
          >
            {slowExtra ? '🐢' : '🚶'}
          </button>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="px-2 py-1 text-[10px] font-bold text-zinc-400 hover:text-white cursor-pointer"
            title={paused ? 'Resume OMNIDAQ Ticker' : 'Pause OMNIDAQ Ticker'}
          >
            {paused ? '▶' : '⏸'}
          </button>
        </div>
      </div>
    </div>
  );
}
