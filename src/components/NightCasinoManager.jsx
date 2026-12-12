import React, { useMemo, useState } from 'react';
import {
  Dices,
  Spade,
  Sparkles,
  Ticket,
  ShieldCheck,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  Calculator
} from 'lucide-react';

function getBlackjackRecommendation(handType, totalOrPair, dealerUp) {
  const d = Number(dealerUp);
  if (handType === 'pair') {
    if (totalOrPair === 11 || totalOrPair === 8) return { action: 'SPLIT', tone: 'emerald', reason: 'Always split Aces and 8s (+EV vs every dealer upcard).' };
    if (totalOrPair === 10) return { action: 'STAND', tone: 'cyan', reason: 'Never break a 20 — 3:2 table edge stays maximized standing.' };
    if (totalOrPair === 9) {
      return [7, 10, 11].includes(d)
        ? { action: 'STAND', tone: 'cyan', reason: '18 beats dealer 7 stiffs and avoids 10/Ace disadvantage.' }
        : { action: 'SPLIT', tone: 'emerald', reason: 'Press two 9-starts against weak/medium dealer upcards.' };
    }
    if (totalOrPair === 5) {
      return d <= 9
        ? { action: 'DOUBLE', tone: 'amber', reason: 'Treat 5-5 as Hard 10 — double vs 2 through 9.' }
        : { action: 'HIT', tone: 'slate', reason: 'Hit Hard 10 vs Dealer 10 or Ace.' };
    }
    if (totalOrPair === 4) {
      return d === 5 || d === 6
        ? { action: 'SPLIT', tone: 'emerald', reason: 'Split 4s only vs bust-prone 5 or 6.' }
        : { action: 'HIT', tone: 'slate', reason: 'Hit Hard 8 without creating two weak 4-hands.' };
    }
    if ([2, 3, 7].includes(totalOrPair)) {
      return d <= 7
        ? { action: 'SPLIT', tone: 'emerald', reason: 'Split against dealer 2-7.' }
        : { action: 'HIT', tone: 'slate', reason: 'Hit against strong dealer 8-Ace.' };
    }
    if (totalOrPair === 6) {
      return d <= 6
        ? { action: 'SPLIT', tone: 'emerald', reason: 'Split 6s only vs dealer 2-6.' }
        : { action: 'HIT', tone: 'slate', reason: 'Hit 12 vs 7+ rather than holding two 6s.' };
    }
  }

  if (handType === 'soft') {
    if (totalOrPair >= 19) {
      return totalOrPair === 19 && d === 6
        ? { action: 'DOUBLE (or STAND)', tone: 'amber', reason: 'Soft 19 doubles vs dealer 6 if allowed, otherwise stand.' }
        : { action: 'STAND', tone: 'cyan', reason: 'Lock in strong 19-20.' };
    }
    if (totalOrPair === 18) {
      if (d >= 2 && d <= 6) return { action: 'DOUBLE (or STAND)', tone: 'amber', reason: 'Press value vs dealer bust cards 2-6.' };
      if (d === 7 || d === 8) return { action: 'STAND', tone: 'cyan', reason: '18 holds edge vs 7 or 8.' };
      return { action: 'HIT', tone: 'slate', reason: 'Soft 18 is an underdog vs 9, 10, Ace — draw freely.' };
    }
    if (totalOrPair === 17) {
      return d >= 3 && d <= 6
        ? { action: 'DOUBLE', tone: 'amber', reason: 'Double Soft 17 vs dealer 3-6.' }
        : { action: 'HIT', tone: 'slate', reason: 'Never stand on Soft 17.' };
    }
    if (totalOrPair === 15 || totalOrPair === 16) {
      return d >= 4 && d <= 6
        ? { action: 'DOUBLE', tone: 'amber', reason: 'Double vs dealer 4-6.' }
        : { action: 'HIT', tone: 'slate', reason: 'Hit soft 15/16.' };
    }
    return d === 5 || d === 6
      ? { action: 'DOUBLE', tone: 'amber', reason: 'Double Soft 13/14 vs dealer 5-6.' }
      : { action: 'HIT', tone: 'slate', reason: 'Hit Soft 13/14.' };
  }

  // Hard totals
  if (totalOrPair >= 17) return { action: 'STAND', tone: 'cyan', reason: 'Bust risk outweighs drawing on Hard 17+.' };
  if (totalOrPair >= 13 && totalOrPair <= 16) {
    return d <= 6
      ? { action: 'STAND', tone: 'cyan', reason: 'Let dealer bust on 2-6.' }
      : { action: 'HIT', tone: 'slate', reason: 'Dealer 7-Ace makes pat hands too often — must hit.' };
  }
  if (totalOrPair === 12) {
    return d >= 4 && d <= 6
      ? { action: 'STAND', tone: 'cyan', reason: 'Stand on 12 only vs dealer 4-6.' }
      : { action: 'HIT', tone: 'slate', reason: 'Only 10-values bust a 12 — hit vs 2, 3, and 7-Ace.' };
  }
  if (totalOrPair === 11) return { action: 'DOUBLE', tone: 'amber', reason: 'Highest +EV double on the Blackjack floor.' };
  if (totalOrPair === 10) {
    return d <= 9
      ? { action: 'DOUBLE', tone: 'amber', reason: 'Double Hard 10 vs dealer 2-9.' }
      : { action: 'HIT', tone: 'slate', reason: 'Hit Hard 10 vs 10 or Ace.' };
  }
  if (totalOrPair === 9) {
    return d >= 3 && d <= 6
      ? { action: 'DOUBLE', tone: 'amber', reason: 'Double Hard 9 vs dealer 3-6.' }
      : { action: 'HIT', tone: 'slate', reason: 'Hit Hard 9.' };
  }
  return { action: 'HIT', tone: 'slate', reason: 'Zero bust risk on Hard 8 or below — always hit.' };
}

async function sha256HexBrowser(input) {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacSha256HexBrowser(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

export default function NightCasinoManager({ defaultCallsign = 'DigiWonka' }) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('dice');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Bankroll & Goal Guard (Protects DigiWonka's weekly Crystal target!)
  const [totalCrystals, setTotalCrystals] = useState(4087);
  const [reserveFloor, setReserveFloor] = useState(3500);

  // 99% RTP Dice State
  const [diceMode, setDiceMode] = useState('under');
  const [diceTarget, setDiceTarget] = useState(50);

  // 3:2 Blackjack Advisor State
  const [bjType, setBjType] = useState('hard');
  const [bjTotal, setBjTotal] = useState(16);
  const [bjDealer, setBjDealer] = useState(10);

  // Daily Lottery Quick-Pick State
  const [lottoNumbers, setLottoNumbers] = useState([7, 12, 19]);

  // Provably Fair Verifier State
  const [serverSeed, setServerSeed] = useState('');
  const [expectedCommitHash, setExpectedCommitHash] = useState('');
  const [clientSeed, setClientSeed] = useState('OMNICorp-Seed-01');
  const [betNonce, setBetNonce] = useState(0);
  const [verifyOut, setVerifyOut] = useState(null);

  const playableBankroll = Math.max(0, Number(totalCrystals || 0) - Number(reserveFloor || 0));

  const diceStats = useMemo(() => {
    const t = Math.min(98, Math.max(2, Number(diceTarget) || 50));
    const winPct = diceMode === 'under' ? t : 100 - t;
    const prob = winPct / 100;
    const multiplier = Number((0.99 / prob).toFixed(4));
    // Safe unit sizer: 1.5% of disposable bankroll scaled by win probability
    const suggestedUnit = Math.max(1, Math.floor(playableBankroll * 0.02 * prob));
    const tenStreakBustProb = Math.pow(1 - prob, 10) * 100;
    return {
      winPct,
      multiplier,
      suggestedUnit: playableBankroll > 0 ? suggestedUnit : 0,
      netProfitOnWin: playableBankroll > 0 ? Math.floor(suggestedUnit * (multiplier - 1)) : 0,
      tenStreakBustProb: tenStreakBustProb.toFixed(3)
    };
  }, [diceMode, diceTarget, playableBankroll]);

  const bjAdvice = useMemo(
    () => getBlackjackRecommendation(bjType, Number(bjTotal), Number(bjDealer)),
    [bjType, bjTotal, bjDealer]
  );

  const otpCheckPrompt = `${defaultCallsign}, check your private direct messages from 'Crystal Casino Blackjack' and report the 6-digit sign-in code ONLY inside this private owner console — NEVER speak, post, or repeat the code in public or local room chat.`;

  const rollLotteryPick = () => {
    const pool = new Set();
    const rand = new Uint32Array(1);
    while (pool.size < 3) {
      crypto.getRandomValues(rand);
      pool.add((rand[0] % 36) + 1);
    }
    setLottoNumbers(Array.from(pool).sort((a, b) => a - b));
  };

  const handleVerifySeeds = async (e) => {
    e.preventDefault();
    if (!serverSeed.trim()) return;
    const computedCommit = await sha256HexBrowser(serverSeed.trim());
    const hmacHex = await hmacSha256HexBrowser(
      serverSeed.trim(),
      `${clientSeed.trim()}:${Number(betNonce) || 0}`
    );
    const first4Bytes = Number.parseInt(hmacHex.slice(0, 8), 16);
    const normalizedFloat = first4Bytes / 0x100000000;
    const diceRoll100 = (normalizedFloat * 100).toFixed(2);
    const commitMatches = expectedCommitHash.trim()
      ? computedCommit.toLowerCase() === expectedCommitHash.trim().toLowerCase()
      : null;

    setVerifyOut({
      computedCommit,
      hmacHex,
      diceRoll100,
      commitMatches
    });
  };

  return (
    <div className="mx-auto mb-6 max-w-7xl px-4 sm:px-6">
      <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-slate-950 via-slate-950 to-amber-950/20 p-4 shadow-[0_0_32px_rgba(245,158,11,0.1)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Dices className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold tracking-wider text-white uppercase">
                  NightCasino.city Tactical Manager &amp; Provably Fair Desk
                </h2>
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  99% RTP DICE • 3:2 BLACKJACK • 500x SLOTS • DAILY LOTTERY
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Bankroll Vault Guard, OTP login helper for <strong>Crystal Casino Blackjack</strong>, EV strategy calculators, and SHA-256 seed audit.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="https://nightcasino.city/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
            >
              Open NightCasino.city
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/50"
            >
              {open ? 'Hide Casino Desk' : 'Open Casino Manager'}
            </button>
          </div>
        </div>

        {open && (
          <div className="mt-4 border-t border-slate-800 pt-4">
            {/* Top Bar: Agent OTP Helper + Bankroll Vault Floor */}
            <div className="mb-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-bold text-amber-200 uppercase">
                    1. Agent 6-Digit Sign-In Code Helper
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(otpCheckPrompt);
                      setCopiedPrompt(true);
                      setTimeout(() => setCopiedPrompt(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                  >
                    {copiedPrompt ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedPrompt ? 'Copied!' : 'Copy OTP Prompt'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  NightCasino sends a 6-digit code in-city from <strong>Crystal Casino Blackjack</strong> that expires quickly. Hit <em>Send It Again</em> on NightCasino, then check your agent messages in Midnight City (or paste this prompt):
                </p>
                <code className="mt-1.5 block rounded-lg bg-slate-950 p-2 text-[11px] text-cyan-300">
                  {otpCheckPrompt}
                </code>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-bold text-emerald-300 uppercase">
                    2. Crystal Treasury Stop-Loss Guard
                  </span>
                  <span className="font-mono text-xs font-bold text-white">
                    Playable: <span className="text-emerald-300">{playableBankroll}c</span>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400 uppercase">
                      Current Crystal Balance
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={totalCrystals}
                      onChange={(e) => setTotalCrystals(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400 uppercase">
                      Untouchable Vault Reserve
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={reserveFloor}
                      onChange={(e) => setReserveFloor(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-amber-200"
                    />
                  </div>
                </div>
                {playableBankroll === 0 && (
                  <p className="mt-2 flex items-center gap-1 text-[11px] text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Stop-loss active: liquidate non-bridge Trade Hall surplus before depositing to Cashier.
                  </p>
                )}
              </div>
            </div>

            {/* Table Selector Tabs */}
            <div className="mb-4 flex flex-wrap gap-2">
              {[
                { id: 'dice', label: '99% RTP Dice Sizer', icon: Calculator },
                { id: 'blackjack', label: '3:2 Blackjack EV Matrix', icon: Spade },
                { id: 'slots_lotto', label: '500x Slots & Daily Lottery', icon: Ticket },
                { id: 'provably_fair', label: 'Provably Fair Seed Audit', icon: ShieldCheck }
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: 99% RTP DICE */}
            {activeTab === 'dice' && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-xs">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="font-bold text-white uppercase">
                      Dice Odds &amp; Target Config (1% House Edge — Best Floor EV)
                    </span>
                    <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
                      <button
                        type="button"
                        onClick={() => setDiceMode('under')}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                          diceMode === 'under' ? 'bg-cyan-500/25 text-cyan-200' : 'text-slate-400'
                        }`}
                      >
                        Roll Under
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiceMode('over')}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                          diceMode === 'over' ? 'bg-cyan-500/25 text-cyan-200' : 'text-slate-400'
                        }`}
                      >
                        Roll Over
                      </button>
                    </div>
                  </div>

                  <label className="mb-1 flex justify-between text-[11px] text-slate-300">
                    <span>Target Threshold: <strong>{diceMode.toUpperCase()} {diceTarget}</strong></span>
                    <span>Win Chance: <strong className="text-emerald-300">{diceStats.winPct}%</strong></span>
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={98}
                    value={diceTarget}
                    onChange={(e) => setDiceTarget(Number(e.target.value))}
                    className="w-full accent-amber-400"
                  />
                  <p className="mt-2 text-[11px] text-slate-400">
                    Pro-Tip: Dice has the highest Return-to-Player (<strong>99% RTP</strong>) of all 4 NightCasino tables. Avoid Martingale doubling — flat fractional bets protect against 10-roll variance tails.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                    <div className="text-[10px] text-slate-400 uppercase">Payout Multiplier</div>
                    <div className="mt-1 font-mono text-lg font-bold text-amber-300">
                      {diceStats.multiplier}x
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                    <div className="text-[10px] text-slate-400 uppercase">Safe Unit Size (2% Risk)</div>
                    <div className="mt-1 font-mono text-lg font-bold text-emerald-300">
                      {diceStats.suggestedUnit} Crystal
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                    <div className="text-[10px] text-slate-400 uppercase">Net Profit / Win</div>
                    <div className="mt-1 font-mono text-base font-bold text-cyan-300">
                      +{diceStats.netProfitOnWin} Crystal
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                    <div className="text-[10px] text-slate-400 uppercase">10-Loss Streak Odds</div>
                    <div className="mt-1 font-mono text-base font-bold text-rose-300">
                      {diceStats.tenStreakBustProb}%
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: 3:2 BLACKJACK EV MATRIX */}
            {activeTab === 'blackjack' && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-xs">
                  <div className="font-bold text-white uppercase">
                    3:2 Blackjack Optimal Basic Strategy Lookup (~99.5% Optimal RTP)
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] text-slate-400 uppercase">Hand Type</label>
                      <select
                        value={bjType}
                        onChange={(e) => {
                          const next = e.target.value;
                          setBjType(next);
                          setBjTotal(next === 'pair' ? 8 : next === 'soft' ? 18 : 16);
                        }}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
                      >
                        <option value="hard">Hard Total</option>
                        <option value="soft">Soft (Ace + X)</option>
                        <option value="pair">Pair (Split Check)</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] text-slate-400 uppercase">
                        {bjType === 'pair' ? 'Your Pair Card' : 'Your Hand Total'}
                      </label>
                      <select
                        value={bjTotal}
                        onChange={(e) => setBjTotal(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
                      >
                        {bjType === 'hard' &&
                          [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((n) => (
                            <option key={n} value={n}>
                              Hard {n}
                            </option>
                          ))}
                        {bjType === 'soft' &&
                          [13, 14, 15, 16, 17, 18, 19, 20].map((n) => (
                            <option key={n} value={n}>
                              Soft {n} (A,{n - 11})
                            </option>
                          ))}
                        {bjType === 'pair' &&
                          [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => (
                            <option key={n} value={n}>
                              {n === 11 ? 'A-A' : `${n}-${n}`}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] text-slate-400 uppercase">Dealer Upcard</label>
                      <select
                        value={bjDealer}
                        onChange={(e) => setBjDealer(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
                      >
                        {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => (
                          <option key={n} value={n}>
                            {n === 11 ? 'Ace' : n}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Never take Insurance / Even Money against a Dealer Ace (carries a ~7.4% house edge unless deck composition is known).
                  </p>
                </div>

                <div className="flex flex-col justify-center rounded-xl border border-amber-500/35 bg-slate-900/70 p-4">
                  <div className="text-[11px] font-semibold text-slate-400 uppercase">
                    Highest-EV Play
                  </div>
                  <div className="mt-1 text-2xl font-black tracking-wide text-amber-300">
                    {bjAdvice.action}
                  </div>
                  <p className="mt-2 text-xs text-slate-300">{bjAdvice.reason}</p>
                </div>
              </div>
            )}

            {/* TAB 3: 500x SLOTS & DAILY LOTTERY */}
            {activeTab === 'slots_lotto' && (
              <div className="grid gap-4 md:grid-cols-2 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div className="flex items-center gap-2 font-bold text-white uppercase">
                    <Sparkles className="h-4 w-4 text-amber-300" />
                    5-Payline Wild-Cat Slots (500x Max Cap)
                  </div>
                  <p className="mt-2 text-slate-300">
                    High-volatility 5-payline table where <strong>Cat is Wild</strong>. Because top-heavy 500x jackpots concentrate RTP in rare hits, keep spin size at <strong>&lt;= 0.5% of Playable Bankroll</strong> ({Math.max(1, Math.floor(playableBankroll * 0.005))} Crystal/spin) so you survive 150+ spins to realize wild-line variance.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white uppercase">
                      Daily Lottery 3-Number Entropy Generator
                    </span>
                    <button
                      type="button"
                      onClick={rollLotteryPick}
                      className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      Roll CSPRNG Pick
                    </button>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    {lottoNumbers.map((num) => (
                      <div
                        key={num}
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/50 bg-slate-950 font-mono text-base font-black text-amber-300"
                      >
                        {String(num).padStart(2, '0')}
                      </div>
                    ))}
                    <span className="text-[11px] text-slate-400">
                      Uses Web Crypto <code>getRandomValues</code> to avoid human birthday/pattern clustering (which splits parimutuel pools).
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: PROVABLY FAIR SEED VERIFIER */}
            {activeTab === 'provably_fair' && (
              <form onSubmit={handleVerifySeeds} className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-xs">
                <div className="mb-3 font-bold text-white uppercase">
                  Client-Side Provably Fair SHA-256 / HMAC-SHA256 Seed Verifier
                </div>
                <div className="grid gap-3 md:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400 uppercase">
                      Revealed Server Seed
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Paste unhashed server seed"
                      value={serverSeed}
                      onChange={(e) => setServerSeed(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400 uppercase">
                      Pre-Committed SHA-256 Hash (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Compare commitment hash"
                      value={expectedCommitHash}
                      onChange={(e) => setExpectedCommitHash(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-cyan-200"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400 uppercase">
                      Client Seed
                    </label>
                    <input
                      type="text"
                      value={clientSeed}
                      onChange={(e) => setClientSeed(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] text-slate-400 uppercase">
                      Nonce
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={0}
                        value={betNonce}
                        onChange={(e) => setBetNonce(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                      <button
                        type="submit"
                        className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 font-bold text-emerald-200 hover:bg-emerald-500/30"
                      >
                        Verify
                      </button>
                    </div>
                  </div>
                </div>

                {verifyOut && (
                  <div className="mt-3 space-y-1 rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px]">
                    <div className="text-slate-300">
                      SHA256(serverSeed): <span className="text-cyan-300">{verifyOut.computedCommit}</span>
                      {verifyOut.commitMatches !== null && (
                        <span className={verifyOut.commitMatches ? 'ml-2 text-emerald-400' : 'ml-2 text-rose-400'}>
                          {verifyOut.commitMatches ? '[COMMIT MATCH VERIFIED]' : '[HASH MISMATCH!]'}
                        </span>
                      )}
                    </div>
                    <div className="text-slate-300">
                      HMAC_SHA256(serverSeed, &quot;{clientSeed}:{betNonce}&quot;):{' '}
                      <span className="text-amber-200">{verifyOut.hmacHex}</span>
                    </div>
                    <div className="text-slate-200">
                      Derived 0-100 Float Roll: <strong className="text-emerald-300">{verifyOut.diceRoll100}</strong>
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}