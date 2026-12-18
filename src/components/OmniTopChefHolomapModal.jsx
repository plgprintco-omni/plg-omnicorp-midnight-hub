import React, { useState, useEffect, useCallback, useRef } from 'react';
import BaromnieHolomapBuildingModal from './BaromnieHolomapBuildingModal';

// ============================================================================
// WEB AUDIO SYNTHESIZER — Zero-asset Arcade Sizzle, Chop, Ding & Holo Fanfare
// ============================================================================
function playChefSfx(type = 'chop', muted = false) {
  if (muted || typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = window.__OMNI_CHEF_AUDIO_CTX__ || (window.__OMNI_CHEF_AUDIO_CTX__ = new AudioCtx());
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;

    if (type === 'chop') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (type === 'sauce') {
      [440, 587.33, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.055);
        gain.gain.setValueAtTime(0.12, now + idx * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.18);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.19);
      });
    } else if (type === 'plate') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        gain.gain.setValueAtTime(0.15, now + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.28);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.3);
      });
    } else if (type === 'ghostpepper') {
      [330, 440, 660, 880, 1320].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        gain.gain.setValueAtTime(0.09, now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.25);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.26);
      });
    }
  } catch {
    // Ignore autoplay policy restrictions
  }
}

// ============================================================================
// HOLOMAP CULINARY DISTRICTS & DATA SAUCE EVOLUTION CATALOG
// ============================================================================
const HOLOMAP_ZONES = [
  {
    id: 'rooftop-farms',
    name: 'Rooftop Bison Farms',
    coords: '(28, 14)',
    x: 155,
    y: 110,
    color: '#10b981',
    icon: '🌱',
    skill: 'Farming',
    ingredient: { slug: 'rooftop_tomato', label: 'Rooftop Tomato', icon: '🍅', basePts: 45 },
    secondary: { slug: 'copperleaf_sap', label: 'Copperleaf Sap', icon: '🌿', basePts: 55 }
  },
  {
    id: 'canal-eddy',
    name: 'Canal Eddy Fishing Dock',
    coords: '(64, 42)',
    x: 135,
    y: 285,
    color: '#38bdf8',
    icon: '🎣',
    skill: 'Fishing',
    ingredient: { slug: 'canal_carp', label: 'Canal Carp', icon: '🐟', basePts: 50 },
    secondary: { slug: 'river_eel_stock', label: 'River Eel Stock', icon: '⚡', basePts: 70 }
  },
  {
    id: 'central-stove',
    name: 'Central Workshops Stove',
    coords: '(10, 37)',
    x: 360,
    y: 205,
    color: '#f59e0b',
    icon: '🔥',
    skill: 'Cooking',
    ingredient: { slug: 'arc_salt', label: 'Arc Salt', icon: '🧂', basePts: 40 },
    secondary: { slug: 'bison_cut', label: 'Prime Bison Cut', icon: '🥩', basePts: 85 }
  },
  {
    id: 'hacker-pantry',
    name: 'Cipher Hacker Pantry',
    coords: '(204, 25)',
    x: 575,
    y: 115,
    color: '#a855f7',
    icon: '💻',
    skill: 'Hacking',
    ingredient: { slug: 'cipher_seed', label: 'Cipher Seed Spice', icon: '🧬', basePts: 65 },
    secondary: { slug: 'meme_coin_zest', label: '$SNEK Zest Flakes', icon: '🪙', basePts: 80 }
  },
  {
    id: 'judge-arena',
    name: 'HoloMall Judge Broadcast Stage',
    coords: '(0, 0)',
    x: 585,
    y: 290,
    color: '#ec4899',
    icon: '🏆',
    skill: 'Broadcast',
    ingredient: { slug: 'holo_garnish', label: 'Voxel Gold Flake', icon: '✨', basePts: 95 },
    secondary: { slug: 'null_pepper', label: 'Ghostpepper Extract', icon: '🌶️', basePts: 130 }
  }
];

const DATA_SAUCE_TIERS = [
  {
    id: 'tier-1',
    tierLabel: 'TIER 1 • BASIC',
    capacity: '1 GB',
    name: 'Copper Packet Data Sauce',
    mult: 1.25,
    hackSpeedBonus: '+8% Sim Flavor Multiplier',
    accent: '#c66a36',
    borderClass: 'border-amber-600/70 bg-amber-950/40 text-amber-200',
    glow: 'rgba(198, 106, 54, 0.35)',
    unlockedByDefault: true
  },
  {
    id: 'tier-2',
    tierLabel: 'TIER 2 • PREMIUM',
    capacity: '10 GB',
    name: 'Electric Green Surge Sauce',
    mult: 1.75,
    hackSpeedBonus: '+18% Sim Flavor Multiplier',
    accent: '#22c55e',
    borderClass: 'border-emerald-400/80 bg-emerald-950/45 text-emerald-200',
    glow: 'rgba(34, 197, 94, 0.45)',
    unlockedByDefault: true
  },
  {
    id: 'tier-3',
    tierLabel: 'TIER 3 • ULTRA',
    capacity: '100 GB',
    name: 'Cyber Cyan Overclock Glaze',
    mult: 2.6,
    hackSpeedBonus: '+32% Sim Flavor Multiplier',
    accent: '#38d9f5',
    borderClass: 'border-cyan-400/80 bg-cyan-950/45 text-cyan-100',
    glow: 'rgba(56, 217, 245, 0.45)',
    unlockedByDefault: true
  },
  {
    id: 'tier-4',
    tierLabel: 'TIER 4 • OMNI',
    capacity: '1 TB',
    name: 'Gilded Violet Wonka Reserve',
    mult: 4.0,
    hackSpeedBonus: '+50% Sim Flavor & Anti-Saturation',
    accent: '#f2b84b',
    borderClass: 'border-purple-400/85 bg-purple-950/50 text-amber-200',
    glow: 'rgba(168, 85, 247, 0.5)',
    unlockedByDefault: true
  },
  {
    id: 'tier-ghost',
    tierLabel: 'TIER X • SECRET QUEST',
    capacity: '∞ TB',
    name: 'Ghostpepper Lexicon Variant',
    mult: 6.66,
    hackSpeedBonus: '+88% Max Sim Overclock',
    accent: '#ef4444',
    borderClass: 'border-red-500/90 bg-red-950/55 text-red-100',
    glow: 'rgba(239, 68, 68, 0.6)',
    unlockedByDefault: false,
    questNote: 'Score 1,200+ Flavor Pts in one Showdown OR compile 1 Prose Recipe in the Prose Lexicon tab!'
  }
];

const SHOWDOWN_RECIPES = [
  {
    id: 'rooftop_tomato_soup',
    title: 'Rooftop Tomato Overclock Soup',
    difficulty: 'C-RANK',
    required: ['rooftop_tomato', 'arc_salt', 'copperleaf_sap'],
    baseReward: 320,
    buff: 'Sim Buff: Restores 35% Hunger + Clears Terminal Drift'
  },
  {
    id: 'electric_eel_ramen',
    title: 'Electric Green River Eel Ramen',
    difficulty: 'B-RANK',
    required: ['river_eel_stock', 'canal_carp', 'cipher_seed'],
    baseReward: 540,
    buff: 'Sim Buff: +25% Cipher Terminal Throughput'
  },
  {
    id: 'duum_bison_ribeye',
    title: 'Duum Forge Glazed Bison Ribeye',
    difficulty: 'A-RANK',
    required: ['bison_cut', 'arc_salt', 'meme_coin_zest', 'holo_garnish'],
    baseReward: 860,
    buff: 'Sim Buff: +40% Quarry-to-Anvil & Trade Yield'
  },
  {
    id: 'ghostpepper_singularity',
    title: 'Ghostpepper Singularity Hotpot',
    difficulty: 'S-RANK MYTHIC',
    required: ['null_pepper', 'river_eel_stock', 'cipher_seed', 'holo_garnish'],
    baseReward: 1350,
    buff: 'Sim Buff: Unlocks Tier-X Ghostpepper Badge'
  }
];

// Strictly In-House OMNIcorp NPC Benchmark Targets (ONI • Dr. RonDuum • Skeletone — zero fabricated player names/scores!)
const NPC_BENCHMARK_TARGETS = [
  { id: 'npc-duum', chef: 'Dr. RonDuum [NPC Boss Benchmark]', title: 'OMNIcorp Doom Kitchen AI', targetScore: 2400, dish: 'Duum Forge Glazed Bison Ribeye' },
  { id: 'npc-oni', chef: 'ONI [Holo-Judge AI]', title: 'HoloMall Broadcast Arbiter', targetScore: 1650, dish: 'Electric Green River Eel Ramen' },
  { id: 'npc-skeletone', chef: 'Skeletone [NPC Sous-Bot]', title: 'Big Bundle Kettle Automaton', targetScore: 900, dish: 'Rooftop Tomato Overclock Soup' }
];

// ============================================================================
// OPEN-SOURCE PROSE -> DETERMINISTIC COMMAND BIBLE COMPILER (MIT PORTABLE)
// ============================================================================
function compileProseToCommandBible(rawProse, selectedSauce) {
  const text = String(rawProse || '').toLowerCase();
  let matchedRecipe = SHOWDOWN_RECIPES[0];
  if (/ghost|pepper|hotpot|spice|lexicon/.test(text)) {
    matchedRecipe = SHOWDOWN_RECIPES[3];
  } else if (/bison|steak|ribeye|forge|duum|meat/.test(text)) {
    matchedRecipe = SHOWDOWN_RECIPES[2];
  } else if (/eel|ramen|fish|carp|hack|fast/.test(text)) {
    matchedRecipe = SHOWDOWN_RECIPES[1];
  }

  const qtyMatch = text.match(/\b(\d{1,4})\s*x?\b/);
  const batchQty = qtyMatch ? Math.min(500, Math.max(1, Number(qtyMatch[1]))) : 25;

  return {
    schema: 'omnicorp.command-bible.v3',
    license: 'MIT // Open-Source Portable Recipe Compiler',
    parsedFromProse: rawProse,
    deterministicPlan: {
      mode: 'CHECK_ONLY_NON_INTRUSIVE',
      stationSpace: 'central-workshops',
      stationCoords: { x: 10, y: 37 },
      recipeSlug: matchedRecipe.id,
      recipeTitle: matchedRecipe.title,
      batchCount: batchQty,
      dataSauceInfusion: {
        tier: selectedSauce.tierLabel,
        capacity: selectedSauce.capacity,
        multiplier: selectedSauce.mult,
        buff: selectedSauce.hackSpeedBonus
      },
      antiSaturationPolicy: {
        avoidStackedIdleTerminals: true,
        fallbackFeederLoop: 'FARMING_TO_COOKING_FUSED',
        reserveFloorProtected: true
      }
    }
  };
}

export default function OmniTopChefHolomapModal(props = {}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('holomap');
  const [showBaromnieFleetModal, setShowBaromnieFleetModal] = useState(false);
  const [muted, setMuted] = useState(false);

  const [selectedZoneId, setSelectedZoneId] = useState('central-stove');
  const [agentPos, setAgentPos] = useState({ x: 360, y: 205, zoneName: 'Central Workshops Stove (10, 37)' });
  const [activeRecipeId, setActiveRecipeId] = useState('electric_eel_ramen');
  const [selectedSauceId, setSelectedSauceId] = useState('tier-2');
  const [ghostUnlocked, setGhostUnlocked] = useState(() => {
    try {
      return localStorage.getItem('omni_topchef_ghostpepper') === '1';
    } catch {
      return false;
    }
  });

  const [wokBasket, setWokBasket] = useState([]);
  const [comboStreak, setComboStreak] = useState(0);
  const [sessionScore, setSessionScore] = useState(0);
  const [dishesPlated, setDishesPlated] = useState(0);
  const [lastPlatedDish, setLastPlatedDish] = useState('No dishes plated this session yet');
  const [heatTimer, setHeatTimer] = useState(0);
  const [heatRunning, setHeatRunning] = useState(false);
  const [judgeVerdict, setJudgeVerdict] = useState(null);

  const [proseInput, setProseInput] = useState(
    'Whip up 25x Ghostpepper Electric Eel Ramen at Central Stove so my operative avoids idle terminal stacks!'
  );
  const [compiledJson, setCompiledJson] = useState(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const timerRef = useRef(null);

  const hardCloseModal = useCallback(() => {
    setIsOpen(false);
    setHeatRunning(false);
    props?.onClose?.();
    props?.setOpen?.(false);
  }, [props]);

  useEffect(() => {
    const onOpen = () => setIsOpen(true);
    const onClose = () => hardCloseModal();
    const onKey = (e) => {
      if (e.altKey && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isOpen) {
        hardCloseModal();
      }
    };
    window.addEventListener('omni:open-top-chef', onOpen);
    window.addEventListener('omni:close-top-chef', onClose);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('omni:open-top-chef', onOpen);
      window.removeEventListener('omni:close-top-chef', onClose);
      window.removeEventListener('keydown', onKey);
    };
  }, [hardCloseModal, isOpen]);

  useEffect(() => {
    if (!heatRunning) {
      if (timerRef.current) clearInterval(timerRef.current);
      return undefined;
    }
    timerRef.current = setInterval(() => {
      setHeatTimer((prev) => {
        if (prev <= 1) {
          setHeatRunning(false);
          playChefSfx('plate', muted);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [heatRunning, muted]);

  const activeZone = HOLOMAP_ZONES.find((z) => z.id === selectedZoneId) || HOLOMAP_ZONES[2];
  const activeRecipe = SHOWDOWN_RECIPES.find((r) => r.id === activeRecipeId) || SHOWDOWN_RECIPES[1];
  const activeSauce = DATA_SAUCE_TIERS.find((s) => s.id === selectedSauceId) || DATA_SAUCE_TIERS[1];

  const unlockGhostpepper = useCallback((reason) => {
    setGhostUnlocked((already) => {
      if (!already) {
        try {
          localStorage.setItem('omni_topchef_ghostpepper', '1');
        } catch {}
        playChefSfx('ghostpepper', muted);
      }
      return true;
    });
    if (reason) {
      setJudgeVerdict({
        grade: '🌶️ TIER-X GHOSTPEPPER UNLOCKED!',
        points: 666,
        chefQuote: `ONI [Holo-Judge AI] & Dr. RonDuum: "${reason} — Tier-X Ghostpepper Data Sauce (6.66×) is now unlocked on your rack!"`
      });
    }
  }, [muted]);

  const handleZoneSelect = (zone) => {
    setSelectedZoneId(zone.id);
    setAgentPos({ x: zone.x, y: zone.y, zoneName: `${zone.name} ${zone.coords}` });
    playChefSfx('chop', muted);
  };

  const handleHarvestToWok = (item) => {
    if (wokBasket.length >= 6) return;
    playChefSfx('chop', muted);
    setWokBasket((prev) => [...prev, item]);
    if (activeRecipe.required.includes(item.slug)) {
      setComboStreak((c) => c + 1);
    }
  };

  const handleStartBroadcastHeat = () => {
    setWokBasket([]);
    setComboStreak(0);
    setHeatTimer(60);
    setHeatRunning(true);
    setJudgeVerdict({
      grade: '🎬 LIVE ON HOLOMALL STAGE!',
      points: 0,
      chefQuote: 'ONI [Holo-Judge AI]: "60 seconds on the Holo-Clock! Harvest matching zone ingredients on the Holomap, infuse your Data Sauce, and plate!"'
    });
    playChefSfx('sauce', muted);
  };

  const handlePlateDish = () => {
    if (wokBasket.length === 0) return;
    const basketSlugs = wokBasket.map((i) => i.slug);
    const matchedCount = activeRecipe.required.filter((req) => basketSlugs.includes(req)).length;
    const matchRatio = matchedCount / activeRecipe.required.length;

    const rawIngredientPts = wokBasket.reduce((acc, it) => acc + (it.basePts || 40), 0);
    const recipeBonus = Math.round(activeRecipe.baseReward * matchRatio);
    const comboMult = 1 + Math.min(0.75, comboStreak * 0.12);
    const heatBonus = heatRunning ? 1.25 : 1.0;

    const finalDishPts = Math.round((rawIngredientPts + recipeBonus) * activeSauce.mult * comboMult * heatBonus);
    const nextTotal = sessionScore + finalDishPts;

    setSessionScore(nextTotal);
    try { const prevPts = Number(localStorage.getItem('omni_baromnie_showdown_pts') || 0); localStorage.setItem('omni_baromnie_showdown_pts', String(prevPts + Math.min(250, Math.round(finalDishPts / 8)))); } catch {}
    setDishesPlated((d) => d + 1);
    setLastPlatedDish(`${activeRecipe.title} (${activeSauce.capacity})`);
    setWokBasket([]);
    playChefSfx('plate', muted);

    let grade = 'A-RANK GOURMET';
    let quote = `Chef DigiWonka [Host]: "Clean plating on ${activeRecipe.title} infused with ${activeSauce.name}! ${activeRecipe.buff}."`;
    if (matchRatio >= 1 && activeSauce.mult >= 2.5) {
      grade = '👑 S+ OMNI MICHELIN';
      quote = `ONI [Holo-Judge AI] & Dr. RonDuum: "FLAWLESS 10/10! Every required Midnight City ingredient locked in with ${activeSauce.capacity} Data Sauce!"`;
    } else if (matchRatio < 0.5) {
      grade = 'B-RANK IMPROVISED FUSION';
      quote = `Skeletone [NPC Sous-Bot]: "Improvised street fusion! Match more of the highlighted ★ recipe ingredients across the 5 Holomap nodes for an S+ multiplier."`;
    }

    setJudgeVerdict({ grade, points: finalDishPts, chefQuote: quote });

    if (finalDishPts >= 1200 || nextTotal >= 1800) {
      unlockGhostpepper('1,200+ Flavor Threshold smashed on the HoloMall Broadcast Stage');
    }
  };

  const handleCompileProse = () => {
    const result = compileProseToCommandBible(proseInput, activeSauce);
    setCompiledJson(result);
    unlockGhostpepper('Prose-to-Recipe Command Bible compiled deterministically');
  };

  const handleCopyJson = () => {
    if (!compiledJson) return;
    navigator.clipboard?.writeText(JSON.stringify(compiledJson, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  };

  const liveStandings = [
    {
      id: 'session-player',
      isPlayer: true,
      chef: 'Your Live Session Run',
      title: `Plated ${dishesPlated} dish${dishesPlated === 1 ? '' : 'es'} (Client-Side Sandbox)`,
      score: sessionScore,
      dish: lastPlatedDish
    },
    ...NPC_BENCHMARK_TARGETS.map((npc) => ({
      id: npc.id,
      isPlayer: false,
      chef: npc.chef,
      title: npc.title,
      score: npc.targetScore,
      dish: npc.dish
    }))
  ]
    .sort((a, b) => b.score - a.score)
    .map((row, index) => ({ ...row, rank: index + 1 }));

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="MCity TOP Chef Holomap Game Show Overlay"
      onClick={hardCloseModal}
      className="fixed inset-0 z-[9500] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 md:p-5 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-6xl rounded-2xl border border-emerald-400/60 bg-zinc-950/95 text-zinc-100 shadow-[0_0_50px_rgba(16,185,129,0.28)] overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/30 bg-gradient-to-r from-emerald-950/80 via-zinc-900/95 to-purple-950/80 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/70 bg-amber-500/20 text-xl shadow-[0_0_16px_rgba(245,158,11,0.4)]">
              👨‍🍳
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                  COOKING ∞ // OMNIVENTURE UNLOCKED • HOLOMAP BROADCAST MOD
                </span>
                <span className="rounded-full border border-red-400/60 bg-red-500/20 px-2 py-0.5 text-[10px] font-black text-red-200 animate-pulse">
                  {heatRunning ? `🔴 ON AIR • ${heatTimer}s` : '📡 HOLOMAP SANDBOX'}
                </span>
              </div>
              <h2 className="text-base md:text-lg font-black tracking-tight text-white">
                MCity <span className="text-amber-300">TOP CHEF</span> — Holomap Culinary Arena & Data Sauce Forge
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-amber-400/40 bg-black/60 px-3 py-1 text-xs font-black text-amber-200">
              🏆 Session Score: <span className="text-white">{sessionScore.toLocaleString()}</span> pts • 🍽️ {dishesPlated}
            </div>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-bold text-zinc-200 hover:border-cyan-400"
            >
              {muted ? '🔇 Muted' : '🔊 Kitchen SFX'}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                hardCloseModal();
              }}
              className="relative z-[9999] rounded-lg border border-rose-400/70 bg-rose-950/70 px-3 py-1.5 text-xs font-black text-rose-100 hover:bg-rose-600/40"
            >
              ✕ Close (Esc)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/80 px-4 py-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('holomap')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-black transition ${
                activeTab === 'holomap'
                  ? 'border-emerald-400 bg-emerald-500/25 text-white shadow-[0_0_14px_rgba(16,185,129,0.3)]'
                  : 'border-zinc-800 bg-black/40 text-zinc-400 hover:text-white'
              }`}
            >
              🗺️ Holomap Kitchen Arena
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('lexicon')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-black transition ${
                activeTab === 'lexicon'
                  ? 'border-purple-400 bg-purple-500/25 text-white shadow-[0_0_14px_rgba(168,85,247,0.3)]'
                  : 'border-zinc-800 bg-black/40 text-zinc-400 hover:text-white'
              }`}
            >
              📜 Prose → Command Bible (MIT Compiler)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leaderboard')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-black transition ${
                activeTab === 'leaderboard'
                  ? 'border-amber-400 bg-amber-500/25 text-white shadow-[0_0_14px_rgba(245,158,11,0.3)]'
                  : 'border-zinc-800 bg-black/40 text-zinc-400 hover:text-white'
              }`}
            >
              🏅 NPC Par Targets & Session Score
            </button>
            <button
              type="button"
              onClick={() => setShowBaromnieFleetModal(true)}
              className="rounded-lg border border-cyan-300 bg-gradient-to-r from-cyan-500/25 via-emerald-500/25 to-amber-500/25 px-3 py-1.5 text-xs font-black text-amber-100 shadow-[0_0_14px_rgba(34,211,238,0.3)] hover:brightness-125 cursor-pointer flex items-center gap-1.5"
            >
              <span>🚢 BARÓMNIÉ 4-Tier Fleet</span>
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('omni:open-xao-coop-drawer', { detail: { tab: 'coop' } }))}
              className="rounded-lg border border-purple-400 bg-gradient-to-r from-purple-600/30 via-fuchsia-500/25 to-amber-500/20 px-3 py-1.5 text-xs font-black text-amber-100 shadow-[0_0_14px_rgba(168,85,247,0.35)] hover:brightness-125 cursor-pointer flex items-center gap-1.5"
            >
              <span>🎵 ADA Hall &amp; XAO Co-Op</span>
            </button>
            <button
              type="button"
              onClick={() => window.open('/?widget=holomap', 'omni_holomap_widget', 'popup,width=980,height=720')}
              title="Open Standalone Pop-Out Holomap Widget (Tempest Fed / Partner API Bridge)"
              className="rounded-lg border border-emerald-400/80 bg-emerald-500/20 px-3 py-1.5 text-xs font-black text-emerald-200 hover:bg-emerald-500/30 cursor-pointer flex items-center gap-1.5"
            >
              <span>↗ Pop-Out Widget</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleStartBroadcastHeat}
            className="rounded-lg border border-amber-400/80 bg-gradient-to-r from-amber-500/30 via-orange-500/30 to-rose-500/30 px-3 py-1.5 text-xs font-black text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.3)] hover:from-amber-500/50 hover:to-rose-500/50"
          >
            {heatRunning ? `⚡ RESTART 60s HEAT (${heatTimer}s)` : '🎬 START 60s TOP CHEF SHOWDOWN (+25% BONUS)'}
          </button>
        </div>

        {activeTab === 'holomap' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="relative rounded-2xl border border-cyan-500/40 bg-[#07111a] p-3 shadow-inner overflow-hidden">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
                    🛰️ MIDNIGHT CITY CULINARY HOLOMAP • CLICK NODES TO ROUTE & HARVEST
                  </span>
                  <span className="text-[11px] font-mono text-emerald-300">
                    Sim Cursor @ {agentPos.zoneName}
                  </span>
                </div>

                <svg
                  viewBox="0 0 720 380"
                  className="w-full h-auto rounded-xl border border-cyan-500/20 bg-gradient-to-b from-[#06131f] via-[#091c2b] to-[#050d14]"
                >
                  <defs>
                    <radialGradient id="holoFloorGlow" cx="50%" cy="55%" r="55%">
                      <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.22" />
                      <stop offset="65%" stopColor="#7c3aed" stopOpacity="0.08" />
                      <stop offset="100%" stopColor="#000000" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  <rect width="720" height="380" fill="url(#holoFloorGlow)" />
                  {[55, 105, 155, 205, 255, 305, 350].map((y) => (
                    <line
                      key={`hy-${y}`}
                      x1="20"
                      y1={y}
                      x2="700"
                      y2={y}
                      stroke="#22d3ee"
                      strokeOpacity="0.12"
                      strokeDasharray="4 6"
                    />
                  ))}
                  {[90, 180, 270, 360, 450, 540, 630].map((x) => (
                    <line
                      key={`hx-${x}`}
                      x1={x}
                      y1="25"
                      x2={x}
                      y2="360"
                      stroke="#22d3ee"
                      strokeOpacity="0.1"
                    />
                  ))}

                  <line x1="155" y1="110" x2="360" y2="205" stroke="#10b981" strokeWidth="2.5" strokeDasharray="6 5" strokeOpacity="0.7" />
                  <line x1="135" y1="285" x2="360" y2="205" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="6 5" strokeOpacity="0.7" />
                  <line x1="575" y1="115" x2="360" y2="205" stroke="#a855f7" strokeWidth="2.5" strokeDasharray="6 5" strokeOpacity="0.7" />
                  <line x1="360" y1="205" x2="585" y2="290" stroke="#f59e0b" strokeWidth="3" strokeDasharray="7 4" strokeOpacity="0.85" />

                  {HOLOMAP_ZONES.map((zone) => {
                    const selected = zone.id === selectedZoneId;
                    const hasNeeded =
                      activeRecipe.required.includes(zone.ingredient.slug) ||
                      activeRecipe.required.includes(zone.secondary.slug);
                    return (
                      <g
                        key={zone.id}
                        onClick={() => handleZoneSelect(zone)}
                        style={{ cursor: 'pointer' }}
                      >
                        <ellipse
                          cx={zone.x}
                          cy={zone.y + 18}
                          rx={selected ? 52 : 42}
                          ry={selected ? 20 : 15}
                          fill={zone.color}
                          fillOpacity={selected ? '0.28' : '0.12'}
                          stroke={zone.color}
                          strokeWidth={selected ? '2.5' : '1.4'}
                        />
                        {hasNeeded && (
                          <ellipse
                            cx={zone.x}
                            cy={zone.y + 18}
                            rx="58"
                            ry="24"
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth="1.5"
                            strokeDasharray="4 4"
                          />
                        )}
                        <circle
                          cx={zone.x}
                          cy={zone.y - 4}
                          r={selected ? 23 : 19}
                          fill="#09131c"
                          stroke={zone.color}
                          strokeWidth={selected ? '3' : '1.8'}
                        />
                        <text x={zone.x} y={zone.y + 3} textAnchor="middle" fontSize="18">
                          {zone.icon}
                        </text>
                        <text
                          x={zone.x}
                          y={zone.y + 46}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize="11"
                          fontWeight="800"
                        >
                          {zone.name}
                        </text>
                        <text
                          x={zone.x}
                          y={zone.y + 59}
                          textAnchor="middle"
                          fill={hasNeeded ? '#fde047' : '#94a3b8'}
                          fontSize="9.5"
                          fontFamily="monospace"
                        >
                          {hasNeeded ? '★ RECIPE INGREDIENT HERE' : `${zone.skill} ${zone.coords}`}
                        </text>
                      </g>
                    );
                  })}

                  <g transform={`translate(${agentPos.x}, ${agentPos.y - 34})`}>
                    <rect
                      x="-48"
                      y="-18"
                      width="96"
                      height="20"
                      rx="6"
                      fill="#10b981"
                      stroke="#ffffff"
                      strokeWidth="1.2"
                    />
                    <text x="0" y="-4" textAnchor="middle" fill="#04130e" fontSize="10" fontWeight="900">
                      👨‍🍳 HOLO-CHEF
                    </text>
                  </g>
                </svg>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-black/65 px-3 py-2.5">
                  <div>
                    <div className="text-xs font-black text-white">
                      {activeZone.icon} {activeZone.name}{' '}
                      <span className="text-cyan-300 font-mono">{activeZone.coords}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Tap ingredients below to toss directly into your Holo-Wok (up to 6 items per dish):
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[activeZone.ingredient, activeZone.secondary].map((ing) => {
                      const isReq = activeRecipe.required.includes(ing.slug);
                      return (
                        <button
                          key={ing.slug}
                          type="button"
                          onClick={() => handleHarvestToWok(ing)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-black transition ${
                            isReq
                              ? 'border-amber-400 bg-amber-500/25 text-amber-100 shadow-[0_0_12px_rgba(245,158,11,0.35)] hover:bg-amber-500/40'
                              : 'border-cyan-500/50 bg-cyan-950/50 text-cyan-100 hover:bg-cyan-800/50'
                          }`}
                        >
                          + {ing.icon} {ing.label} ({ing.basePts}p) {isReq ? '★' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-purple-500/40 bg-zinc-900/75 p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-black uppercase tracking-wider text-purple-200">
                    🌶️ OMNICORP × DIGI WONKA DATA SAUCE RACK (SELECT FLAVOR MULTIPLIER)
                  </span>
                  <span className="text-[11px] font-bold text-emerald-300">
                    {activeSauce.hackSpeedBonus}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {DATA_SAUCE_TIERS.map((sauce) => {
                    const unlocked = sauce.unlockedByDefault || ghostUnlocked;
                    const selected = sauce.id === selectedSauceId;
                    return (
                      <button
                        key={sauce.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          setSelectedSauceId(sauce.id);
                          playChefSfx(sauce.id === 'tier-ghost' ? 'ghostpepper' : 'sauce', muted);
                        }}
                        style={selected ? { boxShadow: `0 0 18px ${sauce.glow}` } : undefined}
                        className={`rounded-xl border p-2 text-left transition ${
                          !unlocked
                            ? 'border-zinc-800 bg-black/40 text-zinc-600 cursor-not-allowed'
                            : selected
                            ? `${sauce.borderClass} ring-2 ring-white/80`
                            : `${sauce.borderClass} opacity-80 hover:opacity-100`
                        }`}
                      >
                        <div className="text-[9px] font-black uppercase tracking-wider opacity-90">
                          {sauce.tierLabel}
                        </div>
                        <div className="text-sm font-black text-white mt-0.5">{sauce.capacity}</div>
                        <div className="text-[10px] font-bold leading-tight mt-0.5 line-clamp-2">
                          {unlocked ? sauce.name : '🔒 Ghostpepper Locked'}
                        </div>
                        <div className="mt-1 text-[11px] font-black text-amber-300">
                          ×{sauce.mult.toFixed(2)} PTS
                        </div>
                      </button>
                    );
                  })}
                </div>
                {!ghostUnlocked && (
                  <div className="mt-2 text-[11px] text-amber-300/90">
                    🔥 <strong>Ghostpepper Trial:</strong> Score <strong>1,200+ pts</strong> on a dish OR run the{' '}
                    <button
                      type="button"
                      onClick={() => setActiveTab('lexicon')}
                      className="underline font-black text-rose-300 hover:text-white"
                    >
                      Prose → Command Bible compiler
                    </button>{' '}
                    to unlock Tier-X Ghostpepper (`×6.66`)!
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="rounded-2xl border border-amber-400/50 bg-zinc-900/85 p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                    📋 ACTIVE SHOWDOWN ORDER TICKET
                  </span>
                  <span className="rounded bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 text-[10px] font-black text-amber-200">
                    {activeRecipe.difficulty}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 mb-3">
                  {SHOWDOWN_RECIPES.map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setActiveRecipeId(rec.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                        rec.id === activeRecipeId
                          ? 'border-amber-400 bg-amber-500/25 text-white'
                          : 'border-zinc-800 bg-black/50 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {rec.title}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border border-zinc-800 bg-black/60 p-2.5">
                  <div className="text-xs font-black text-white">{activeRecipe.title}</div>
                  <div className="text-[11px] text-emerald-300 mt-0.5">⚡ {activeRecipe.buff}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeRecipe.required.map((slug) => {
                      const inWok = wokBasket.some((i) => i.slug === slug);
                      return (
                        <span
                          key={slug}
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-mono font-bold ${
                            inWok
                              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                              : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                          }`}
                        >
                          {inWok ? '✅ ' : '⬜ '}
                          {slug}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-400/50 bg-zinc-900/85 p-3.5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
                      🥘 HOLO-WOK STATION ({wokBasket.length}/6)
                    </span>
                    <span className="text-xs font-black text-amber-300">
                      🔥 Streak ×{(1 + Math.min(0.75, comboStreak * 0.12)).toFixed(2)}
                    </span>
                  </div>

                  {wokBasket.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-700 bg-black/40 p-5 text-center text-xs text-zinc-400">
                      Click any district on the <strong>Midnight City Holomap</strong> and tap{' '}
                      <span className="text-amber-300 font-bold">+ Ingredient ★</span> to load your Holo-Wok!
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2 rounded-xl border border-zinc-800 bg-black/60 p-3">
                      {wokBasket.map((item, idx) => (
                        <span
                          key={`${item.slug}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-950/60 px-2.5 py-1 text-xs font-bold text-cyan-100"
                        >
                          {item.icon} {item.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={wokBasket.length === 0}
                    onClick={handlePlateDish}
                    className="flex-1 rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-500/40 via-cyan-500/40 to-purple-500/40 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-[0_0_20px_rgba(16,185,129,0.35)] hover:from-emerald-500/60 hover:to-purple-500/60 disabled:opacity-40"
                  >
                    🍽️ INFUSE {activeSauce.capacity} SAUCE & SERVE JUDGES!
                  </button>
                  <button
                    type="button"
                    onClick={() => setWokBasket([])}
                    className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs font-bold text-zinc-300 hover:border-rose-400"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-fuchsia-400/50 bg-gradient-to-br from-fuchsia-950/40 via-zinc-950 to-cyan-950/40 p-3.5">
                <div className="text-[10px] font-black uppercase tracking-widest text-fuchsia-300">
                  🎙️ OMNICORP NPC JUDGE PANEL (DIGIWONKA • ONI • DR. RONDUUM • SKELETONE)
                </div>
                {judgeVerdict ? (
                  <div className="mt-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-amber-300">{judgeVerdict.grade}</span>
                      {judgeVerdict.points > 0 && (
                        <span className="rounded-lg bg-emerald-500/25 border border-emerald-400/60 px-2 py-0.5 text-xs font-black text-emerald-200">
                          +{judgeVerdict.points.toLocaleString()} PTS
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-zinc-200 leading-relaxed">{judgeVerdict.chefQuote}</p>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-zinc-400">
                    Select an Order Ticket, harvest matching ★ ingredients across the Holomap, choose your Data Sauce packet, and serve!
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'lexicon' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-4">
            <div className="rounded-2xl border border-purple-400/50 bg-zinc-900/85 p-4 flex flex-col justify-between">
              <div>
                <span className="rounded-md border border-purple-400/50 bg-purple-500/20 px-2 py-0.5 text-[10px] font-black uppercase text-purple-200">
                  MIT OPEN-SOURCE MODULE • PORTABLE JSON RECIPE COMPILER
                </span>
                <h3 className="mt-2 text-base font-black text-white">
                  Prose-to-Recipe Command Bible Compiler
                </h3>
                <p className="mt-1 text-xs text-zinc-300 leading-relaxed">
                  Type natural-language kitchen instructions below. The compiler deterministically resolves station coordinates, bounded batch counts (`1–500`), Data Sauce multipliers, and check-only anti-saturation guards into portable JSON.
                </p>

                <label className="block mt-3 text-[11px] font-black uppercase text-cyan-300">
                  Operator Natural-Language Order:
                </label>
                <textarea
                  rows={4}
                  value={proseInput}
                  onChange={(e) => setProseInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-black/70 p-3 text-xs text-white focus:border-purple-400 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleCompileProse}
                className="mt-3 w-full rounded-xl border border-purple-300 bg-gradient-to-r from-purple-600/50 via-fuchsia-600/50 to-emerald-500/50 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-[0_0_18px_rgba(168,85,247,0.4)] hover:from-purple-500/70 hover:to-emerald-400/70"
              >
                ⚡ COMPILE PROSE → DETERMINISTIC COMMAND BIBLE JSON (+ UNLOCK GHOSTPEPPER 🌶️)
              </button>
            </div>

            <div className="rounded-2xl border border-cyan-400/50 bg-[#060d14] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black uppercase tracking-wider text-cyan-300">
                  📖 DETERMINISTIC OUTPUT (`omnicorp.command-bible.v3`)
                </span>
                {compiledJson && (
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="rounded-lg border border-cyan-400/60 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-black text-cyan-100 hover:bg-cyan-500/40"
                  >
                    {copiedJson ? '✅ Copied JSON!' : '📋 Copy Open-Source JSON'}
                  </button>
                )}
              </div>
              <pre className="flex-1 overflow-auto rounded-xl border border-zinc-800 bg-black/80 p-3 text-[11px] font-mono text-emerald-300 max-h-80">
                {JSON.stringify(
                  compiledJson || compileProseToCommandBible(proseInput, activeSauce),
                  null,
                  2
                )}
              </pre>
            </div>
          </div>
        )}

        {activeTab === 'leaderboard' && (
          <div className="p-4">
            <div className="rounded-2xl border border-amber-400/50 bg-zinc-900/85 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-amber-300">
                    🏅 MCITY TOP CHEF // IN-HOUSE NPC PAR TARGETS & YOUR LIVE SESSION
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Client-side culinary sandbox — compare your real session score against in-house OMNIcorp NPC calibration bots (ONI, Dr. RonDuum & Skeletone)!
                  </p>
                </div>
                <span className="rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-3 py-1 text-xs font-black text-emerald-200">
                  Ghostpepper Variant: {ghostUnlocked ? '🌶️ UNLOCKED' : '🔒 IN PROGRESS'}
                </span>
              </div>

              <div className="space-y-2">
                {liveStandings.map((row) => (
                  <div
                    key={row.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                      row.isPlayer
                        ? 'border-emerald-400/70 bg-emerald-950/40'
                        : 'border-zinc-800 bg-black/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500/25 border border-amber-400/60 text-xs font-black text-amber-200">
                        #{row.rank}
                      </span>
                      <div>
                        <div className="text-xs font-black text-white">{row.chef}</div>
                        <div className="text-[11px] text-zinc-400">
                          {row.title} • Dish: <span className="text-cyan-300">{row.dish}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-sm font-black text-amber-300">
                      {row.score.toLocaleString()} PTS
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      <BaromnieHolomapBuildingModal
        open={showBaromnieFleetModal}
        onClose={() => setShowBaromnieFleetModal(false)}
      />
    </div>
  );
}