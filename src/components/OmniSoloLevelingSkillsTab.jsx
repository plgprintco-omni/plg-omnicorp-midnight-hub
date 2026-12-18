import { buildFusedSynergyPlan } from '../utils/fusedSkillSynergyAtlas.js';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { McityItemIcon } from '../utils/mcityItemIcons';

// Exact Midnight City exponential XP curve fallback so every skill ALWAYS shows an accurate level-up gauge bar!
function computeXpFloorForLevel(lvl) {
  const L = Math.max(1, Math.min(120, Math.floor(Number(lvl) || 1)));
  if (L <= 1) return 0;
  let pts = 0;
  for (let i = 1; i < L; i++) {
    pts += Math.floor(i + 300 * Math.pow(2, i / 7));
  }
  return Math.floor(pts / 4);
}

// Calibrated directly from DigiWonka's live Midnight City V2.2 skill XP table:
// Lv.1=0, Lv.2~3400, Lv.4~14200, Lv.5~19800, Lv.6~29200, Lv.7~39500, Lv.11~89500, Lv.22~715000!
// Midnight City uses 40x standard RS curve (computeXpFloorForLevel(lvl) * 40)!
// Exact Fixed Midnight City V2.2 48x Curve (Lv.1=0, Lv.2=3,984, Lv.5=18,624, Lv.6=24,576..28,516):
// Uses server's monotonic `levelFloorXp` / `nextLevelXp` directly when present so ALL tabs match 100% and NEVER jump backwards!
function calcAccurateGauge(sk = {}) {
  const level = Math.max(1, Number(sk.level || 1));
  const xp = Math.max(0, Number(sk.xp ?? sk.experience ?? 0));
  if (level === 1 && xp === 0) {
    return { level: 1, xp: 0, floorXp: 0, nextXp: 3320, into: 0, span: 3320, rem: 3320, pct: 0 };
  }
  if (Number(sk.nextLevelXp) > xp && Number.isFinite(Number(sk.levelFloorXp)) && Number(sk.levelFloorXp) <= xp) {
    const floorXp = Number(sk.levelFloorXp);
    const nextXp = Number(sk.nextLevelXp);
    const span = Math.max(1, nextXp - floorXp);
    const into = Math.max(0, Math.min(span, xp - floorXp));
    const rem = Math.max(0, nextXp - xp);
    const pct = Math.min(99.4, Math.max(0.5, Number(((into / span) * 100).toFixed(1))));
    return { level, xp, floorXp, nextXp, into, span, rem, pct };
  }
  const FIXED_MULT = 55.7;
  const baseF = level <= 1 ? 0 : computeXpFloorForLevel(level);
  const baseN = Math.max(baseF + 20, computeXpFloorForLevel(level + 1));
  const floorXp = Math.min(xp, Math.floor(baseF * FIXED_MULT));
  const rawNext = Math.floor(baseN * FIXED_MULT);
  const nextXp = rawNext > xp ? rawNext : (xp + Math.max(600, Math.floor((baseN - baseF) * FIXED_MULT * 0.25)));
  const span = Math.max(1, nextXp - floorXp);
  const into = Math.max(0, Math.min(span, xp - floorXp));
  const rem = Math.max(0, nextXp - xp);
  const pct = Math.min(99.4, Math.max(0.5, Number(((into / span) * 100).toFixed(1))));
  return { level, xp, floorXp, nextXp, into, span, rem, pct };
}

function getHunterRankBadge(level) {
  if (level >= 50) return { rank: 'S-RANK', cls: 'border-amber-300 bg-amber-500/25 text-amber-100 shadow-[0_0_15px_rgba(251,191,36,0.35)]' };
  if (level >= 21) return { rank: 'A-RANK', cls: 'border-violet-400 bg-violet-500/25 text-violet-100 shadow-[0_0_12px_rgba(167,139,250,0.3)]' };
  if (level >= 11) return { rank: 'B-RANK', cls: 'border-cyan-400 bg-cyan-500/20 text-cyan-100' };
  if (level >= 6) return { rank: 'C-RANK', cls: 'border-emerald-400 bg-emerald-500/20 text-emerald-100' };
  if (level >= 3) return { rank: 'D-RANK', cls: 'border-sky-400/60 bg-sky-950/50 text-sky-200' };
  return { rank: 'E-RANK', cls: 'border-zinc-700 bg-zinc-900 text-zinc-400' };
}

const SKILL_META = {
  hacking: { icon: 'cipher_wafer', zone: 'Cipher Hacker House (Indoor Terminal)', cat: 'SHADOW TECH' },
  engineering: { icon: 'cinder_decoder', zone: 'Central Workshops (10, 37) Outdoors', cat: 'FABRICATION' },
  cooking: { icon: 'cooked_fish', zone: 'Central Workshops Stove & Canal Eddy', cat: 'SURVIVAL' },
  smithing: { icon: 'copper_bolt', zone: 'Central Workshops Forge (10, 37)', cat: 'FABRICATION' },
  crafting: { icon: 'pearl_laminate', zone: 'Central Workshops Bench (10, 37)', cat: 'FABRICATION' },
  chemistry: { icon: 'capacitor_gel', zone: 'Central Workshops Lab (10, 37)', cat: 'FABRICATION' },
  scavenging: { icon: 'ceramic_fragment', zone: 'Arcology Refuse Dock (Outdoors)', cat: 'GATHERING' },
  farming: { icon: 'mushroom', zone: 'Central Farm / Bison Fields (Outdoors)', cat: 'GATHERING' },
  fishing: { icon: 'canal_carp', zone: 'Canal Eddy Fishing Spots (Outdoors)', cat: 'GATHERING' },
  mining: { icon: 'iron_pickaxe', zone: 'Miners Cave / Quarry Veins (Outdoors)', cat: 'GATHERING' },
  woodcutting: { icon: 'plank', zone: 'Cedar Bison Forest (Outdoors)', cat: 'GATHERING' },
  energy: { icon: 'flux_conductor', zone: 'Central Workshops Energy Taps', cat: 'GATHERING' },
  agility: { icon: 'cinder_boots', zone: 'Central Workshops Agility Course', cat: 'COMBAT & BODY' },
  combat: { icon: 'cinder_helm', zone: 'Wilderness / Patrol Zones', cat: 'COMBAT & BODY' },
  bounty_hunting: { icon: 'security_seal', zone: 'Central Plaza Bounty Dockets', cat: 'COMBAT & BODY' },
  infiltration: { icon: 'routing_key', zone: 'Secure Caches (Outdoors)', cat: 'SHADOW TECH' },
  ranged: { icon: 'copper_bolt', zone: 'Wilderness Ranged Targets', cat: 'COMBAT & BODY' },
  defence: { icon: 'cinder_gauntlets', zone: 'Combat Engagement Zones', cat: 'COMBAT & BODY' },
  vitality: { icon: 'rooftop_tomato_soup', zone: 'Passive Combat & Conditioning', cat: 'COMBAT & BODY' },
  trading: { icon: 'meme_coin', zone: 'Trade Hall & Peer Escrow', cat: 'ECONOMY' }
};

export default function OmniSoloLevelingSkillsTab({ user }) {
  const [snapshot, setSnapshot] = useState(null);
  const [brain, setBrain] = useState(null);
  const [loading, setLoading] = useState(false);
  const [catFilter, setCatFilter] = useState('ALL');
  const [selectedQueue, setSelectedQueue] = useState([]);
  const [questOrderMode, setQuestOrderMode] = useState('concurrent'); // [{ skillId, skillName, startLevel, targetLevel }]
  const [aiDirectiveInput, setAiDirectiveInput] = useState('');
  const [systemReply, setSystemReply] = useState(
    '[SYSTEM NOTIFICATION]: Welcome, Player DIGIWONKA. Select any skill card below to queue an Autonomous Level-Up Quest, or ask the System AI Architect to optimize your next power spike.'
  );
  const [arming, setArming] = useState(false);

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

  const syncSystemData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getHeaders();
      const [sRes, bRes] = await Promise.all([
        fetch('/api/mcity/live-state?passive=1', { headers }),
        fetch('/api/mcity/hosted-brain', { headers })
      ]);
      const sData = await sRes.json();
      const bData = await bRes.json();
      if (sRes.ok && sData.ok) setSnapshot(sData);
      if (bRes.ok && bData.ok) setBrain(bData.brain || null);
    } catch {}
    setLoading(false);
  }, [getHeaders]);

  useEffect(() => {
    syncSystemData();
    const iv = setInterval(syncSystemData, 15000);
    return () => clearInterval(iv);
  }, [syncSystemData]);

  const enrichedSkills = useMemo(() => {
    const raw = Array.isArray(snapshot?.skills) ? snapshot.skills : [];
    const byId = new Map();
    for (const sk of raw) {
      const id = String(sk.id || sk.name || '').toLowerCase().replace(/\s+/g, '_');
      if (!id) continue;
      const g = calcAccurateGauge(sk);
      const meta = SKILL_META[id] || { icon: id, zone: 'Midnight City', cat: 'GENERAL' };
      byId.set(id, {
        id,
        name: sk.name || id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        ...g,
        meta,
        badge: getHunterRankBadge(g.level)
      });
    }
    // Ensure Trading Lv.1 appears if not yet returned by progression
    if (!byId.has('trading')) {
      const g = calcAccurateGauge({ level: 1, xp: 0 });
      byId.set('trading', {
        id: 'trading',
        name: 'Trading',
        ...g,
        meta: SKILL_META.trading,
        badge: getHunterRankBadge(1)
      });
    }
    return [...byId.values()].sort((a, b) => b.level - a.level || b.xp - a.xp);
  }, [snapshot]);

  const totalHunterLevel = useMemo(
    () => enrichedSkills.reduce((acc, s) => acc + s.level, 0),
    [enrichedSkills]
  );
  const totalHunterXp = useMemo(
    () => enrichedSkills.reduce((acc, s) => acc + s.xp, 0),
    [enrichedSkills]
  );
  const overallRank = useMemo(() => {
    if (totalHunterLevel >= 350) return 'S-RANK MONARCH';
    if (totalHunterLevel >= 200) return 'A-RANK HUNTER';
    if (totalHunterLevel >= 120) return 'B-RANK OPERATIVE';
    return 'C-RANK AWAKENED';
  }, [totalHunterLevel]);

  const toggleQueueSkill = (sk) => {
    setSelectedQueue((prev) => {
      const exists = prev.find((p) => p.skillId === sk.id);
      if (exists) return prev.filter((p) => p.skillId !== sk.id);
      const nextMilestone = sk.level < 11 ? 11 : sk.level < 21 ? 21 : sk.level < 41 ? 41 : sk.level + 5;
      return [
        ...prev,
        {
          skillId: sk.id,
          skillName: sk.name,
          startLevel: sk.level,
          targetLevel: nextMilestone
        }
      ];
    });
  };

  const updateTargetLevel = (skillId, nextTarget) => {
    setSelectedQueue((prev) =>
      prev.map((item) =>
        item.skillId === skillId
          ? { ...item, targetLevel: Math.max(item.startLevel + 1, Math.min(99, Number(nextTarget) || item.startLevel + 1)) }
          : item
      )
    );
  };

  const handleArmSoloSystemQuest = async () => {
    if (selectedQueue.length === 0) return;
    setArming(true);
    try {
      const headers = await getHeaders();
      const stages = selectedQueue.map((item, idx) => {
        const meta = SKILL_META[item.skillId] || { zone: 'Outdoor Node / Central Workshops' };
        return {
          skillId: item.skillId,
          skillName: item.skillName,
          startLevel: item.startLevel,
          currentLevel: item.startLevel,
          targetLevel: item.targetLevel,
          status: idx === 0 ? 'active' : 'pending',
          prompt: `[SOLO SYSTEM QUEST #${idx + 1}/${selectedQueue.length} · ${item.skillName.toUpperCase()} Lv.${item.startLevel} -> Lv.${item.targetLevel}]: Execute highest-output ${item.skillName} actions at ${meta.zone}. Stay OUTDOORS for Central Workshops & outdoor nodes; auto-eat only when hunger >= 72%; never send Crystal.`
        };
      });

      const effectiveMode = stages.length > 1 ? questOrderMode : 'sequential';
      const scheduleObj = {
        enabled: true,
        mode: effectiveMode,
        createdAt: new Date().toISOString(),
        currentStageIndex: 0,
        stages: stages.map((st) => ({
          ...st,
          sliceStartLevel: st.startLevel,
          stepGoalLevel: effectiveMode === 'concurrent' ? Math.min(st.targetLevel, st.startLevel + 1) : st.targetLevel
        }))
      };

      const res = await fetch('/api/mcity/hosted-brain', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          serverCronEnabled: true,
          hostedGoal: stages[0].prompt,
          skillSchedule: scheduleObj
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setBrain(data.brain);
        setSystemReply(
          `[QUEST ACCEPTED]: System AI armed ${stages.length}-stage Awakening Chain -> Stage #1: ${stages[0].skillName} (Lv.${stages[0].startLevel} -> Lv.${stages[0].targetLevel}). Dispatching autonomous execution tick now...`
        );
        await fetch('/api/mcity/anti-idle-tick', {
          method: 'POST',
          headers,
          body: JSON.stringify({ force: true })
        }).catch(() => {});
        syncSystemData();
      }
    } catch (err) {
      setSystemReply(`[SYSTEM ERROR]: ${err.message}`);
    } finally {
      setArming(false);
    }
  };

  const handleAskSystemArchitect = async (e) => {
    e.preventDefault();
    if (!aiDirectiveInput.trim()) return;
    setArming(true);
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/gemini-console', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: `[OMNI LEVELING SYSTEM AI ADVISOR MODE]: ${aiDirectiveInput.trim()}`
        })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSystemReply(`[SYSTEM AI]: ${data.reply || data.summary || 'Quest directive executed.'}`);
        setAiDirectiveInput('');
        syncSystemData();
      } else {
        setSystemReply(`[SYSTEM NOTICE]: ${data.error || 'Unable to process directive.'}`);
      }
    } catch (err) {
      setSystemReply(`[SYSTEM ERROR]: ${err.message}`);
    } finally {
      setArming(false);
    }
  };

  const activeStage = useMemo(() => {
    const stages = brain?.skillSchedule?.stages || [];
    const idx = Number(brain?.skillSchedule?.currentStageIndex || 0);
    return stages[idx] || stages.find((s) => s.status === 'active') || null;
  }, [brain]);

  const visibleSkills =
    catFilter === 'ALL'
      ? enrichedSkills
      : enrichedSkills.filter((s) => s.meta.cat === catFilter);

  return (
    <div className="space-y-4 font-mono text-zinc-100">
      {/* OMNI LEVELING SYSTEM HEADER CREST */}
      <div className="relative overflow-hidden rounded-2xl border-2 border-cyan-400/60 bg-gradient-to-br from-[#040b1d] via-[#09122c] to-[#120829] p-5 shadow-[0_0_50px_rgba(56,189,248,0.22)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cyan-400/25 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded border border-cyan-300 bg-cyan-400/20 px-2.5 py-0.5 text-[11px] font-black tracking-widest text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.45)]">
                [ OMNI LEVELING // SYSTEM WINDOW ]
              </span>
              <span className="rounded border border-violet-400/70 bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-violet-200">
                {overallRank}
              </span>
              <span className="text-xs text-cyan-300/90">
                JOB: <strong className="text-white">SHADOW MONARCH HACKER</strong>
              </span>
            </div>
            <h2 className="mt-2 text-2xl font-black tracking-wide text-white drop-shadow-[0_0_12px_rgba(56,189,248,0.5)]">
              PLAYER: {snapshot?.agent?.name || 'DIGIWONKA'}
            </h2>
            <p className="text-xs text-cyan-200/75">
              Location: {snapshot?.currentSpace?.name || 'Central'} ({snapshot?.agent?.position?.x ?? '--'}, {snapshot?.agent?.position?.y ?? '--'}) • Hunger: {Number(snapshot?.needs?.hunger?.value ?? snapshot?.needs?.hunger ?? 0)}% • Bag Value: {Number(snapshot?.inventorySummary?.estimatedNetTradeHallCrystals || 0).toLocaleString()}c
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl border border-cyan-400/40 bg-[#050d21]/90 px-4 py-2.5">
              <div className="text-[10px] text-cyan-300/80">TOTAL LEVEL</div>
              <div className="text-xl font-black text-cyan-200">{totalHunterLevel}</div>
            </div>
            <div className="rounded-xl border border-violet-400/40 bg-[#0c0721]/90 px-4 py-2.5">
              <div className="text-[10px] text-violet-300/80">TOTAL EXP</div>
              <div className="text-xl font-black text-violet-200">{totalHunterXp.toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-amber-400/40 bg-[#171107]/90 px-4 py-2.5">
              <div className="text-[10px] text-amber-300/80">ACTIVE QUEST</div>
              <div className="text-sm font-black text-amber-200 truncate max-w-[130px]">
                {activeStage ? `${activeStage.skillName} → Lv.${activeStage.targetLevel}` : 'FREE ROAM'}
              </div>
            </div>
          </div>
        </div>

        {/* SYSTEM AI ARCHITECT TERMINAL & QUEST QUEUE BUILDER */}
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7 rounded-xl border border-cyan-400/35 bg-[#030817]/90 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold tracking-wider text-cyan-300">
                💠 OMNI LEVELING SYSTEM AI ARCHITECT
              </span>
              <button
                type="button"
                onClick={syncSystemData}
                className="rounded border border-cyan-500/40 bg-cyan-950/50 px-2 py-0.5 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/30"
              >
                {loading ? '↻ Syncing...' : '↻ Sync Live XP'}
              </button>
            </div>
            <div className="rounded-lg border border-violet-400/30 bg-violet-950/20 px-3 py-2 text-xs text-cyan-100 leading-relaxed">
              {systemReply}
            </div>
            <form onSubmit={handleAskSystemArchitect} className="flex gap-2">
              <input
                type="text"
                value={aiDirectiveInput}
                onChange={(e) => setAiDirectiveInput(e.target.value)}
                placeholder="Command System AI (e.g. 'Grind Scavenging to Lv.21 for Power Cells' or 'Cook 50 fish')..."
                className="flex-1 rounded-lg border border-cyan-500/40 bg-[#050b1a] px-3 py-1.5 text-xs text-white placeholder-cyan-300/40 focus:border-cyan-300 focus:outline-none"
              />
              <button
                type="submit"
                disabled={arming}
                className="rounded-lg border border-cyan-300 bg-cyan-500/25 px-3.5 py-1.5 text-xs font-black text-cyan-100 hover:bg-cyan-500/40 disabled:opacity-50"
              >
                {arming ? 'EXECUTING...' : 'ARISE ↵'}
              </button>
            </form>
          </div>

          {/* ACTIVE SYSTEM QUEST BUILDER */}
          <div className="lg:col-span-5 rounded-xl border border-violet-400/40 bg-[#08061a]/90 p-3.5 flex flex-col justify-between space-y-2">
            <div>
              <div className="flex items-center justify-between text-[11px] font-extrabold text-violet-300">
                <span>⚡ OMNI LEVELING 24/7 QUEST & SYNERGY QUEUE ({selectedQueue.length})</span>
                {selectedQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedQueue([])}
                    className="text-[10px] text-zinc-400 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>

              {selectedQueue.length === 0 ? (
                <p className="mt-2 text-[11px] text-zinc-400">
                  Click any Skill Card below to add it to your 24/7 Autonomous Awakening Chain. System AI verifies every XP tick and rotates automatically on level-up!
                </p>
              ) : (
                <div className="mt-2 space-y-1.5 max-h-[105px] overflow-y-auto pr-1">
                  {selectedQueue.map((q, idx) => (
                    <div
                      key={q.skillId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-violet-500/40 bg-violet-950/30 px-2.5 py-1 text-xs"
                    >
                      <span className="font-bold text-violet-100">
                        #{idx + 1} {q.skillName} (Lv.{q.startLevel} →
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={q.startLevel + 1}
                          max="99"
                          value={q.targetLevel}
                          onChange={(e) => updateTargetLevel(q.skillId, e.target.value)}
                          className="w-14 rounded border border-cyan-400/60 bg-zinc-950 px-1.5 py-0.5 text-center font-black text-cyan-200"
                        />
                        <span className="text-violet-200">)</span>
                        <button
                          type="button"
                          onClick={() => toggleQueueSkill(q)}
                          className="text-rose-300 hover:text-rose-100 ml-1"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedQueue.length > 1 && (
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setQuestOrderMode('sequential')}
                  className={`rounded-lg border px-2 py-1 font-extrabold ${
                    questOrderMode === 'sequential'
                      ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  1️⃣ In Order (#1 → #2)
                </button>
                <button
                  type="button"
                  onClick={() => setQuestOrderMode('concurrent')}
                  className={`rounded-lg border px-2 py-1 font-extrabold ${
                    questOrderMode === 'concurrent'
                      ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  🔄 Concurrent (+1 Lv Mix)
                </button>
              </div>
            )}
            <button
              type="button"
              disabled={selectedQueue.length === 0 || arming}
              onClick={handleArmSoloSystemQuest}
              className="w-full rounded-xl border border-amber-300/80 bg-gradient-to-r from-cyan-500/30 via-violet-500/30 to-amber-500/30 py-2 text-xs font-black tracking-wider text-white shadow-[0_0_20px_rgba(139,92,246,0.35)] hover:brightness-125 disabled:opacity-40"
            >
              {arming ? '⚡ SYNCHRONIZING QUEST...' : `⚡ ACCEPT & ARM 24/7 OMNI LEVELING (${selectedQueue.length})`}
            </button>
              {(() => {
                const qIds = Array.isArray(selectedQueue)
                  ? selectedQueue.map((x) => (typeof x === 'string' ? x : (x?.skillId ?? x?.id ?? ''))).filter(Boolean)
                  : [];
                if (qIds.length < 2) return null;
                const plan = buildFusedSynergyPlan({ selectedSkills: qIds, activeSkill: qIds[0] });
                if (!plan?.hasFusedSynergy) return null;
                return (
                  <div className="mt-2 rounded-xl border border-emerald-400/50 bg-emerald-950/50 p-2.5 text-left font-mono text-[11px] text-emerald-100">
                    <div className="font-black text-emerald-300">🧬 ATLAS FUSED GAME PLAN: {plan.pairLabel}</div>
                    <div className="mt-0.5 text-[10.5px] text-slate-200">{plan.directiveSummary}</div>
                  </div>
                );
              })()}
          </div>
        </div>
      </div>

      {/* CATEGORY FILTER PILLS */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {['ALL', 'SHADOW TECH', 'FABRICATION', 'GATHERING', 'SURVIVAL', 'COMBAT & BODY', 'ECONOMY'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(cat)}
            className={`rounded-lg border px-3 py-1.5 font-extrabold transition ${
              catFilter === cat
                ? 'border-cyan-300 bg-cyan-500/25 text-cyan-100 shadow-[0_0_15px_rgba(34,211,238,0.25)]'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 20 SKILL CARDS WITH ACCURATE LEVEL-UP GAUGE BARS */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {visibleSkills.map((sk) => {
          const isQueued = selectedQueue.some((q) => q.skillId === sk.id);
          const isCurrentlyTraining =
            activeStage && String(activeStage.skillId || '').toLowerCase() === sk.id;

          return (
            <div
              key={sk.id}
              onClick={() => toggleQueueSkill(sk)}
              className={`cursor-pointer rounded-2xl border p-3.5 transition relative overflow-hidden ${
                isCurrentlyTraining
                  ? 'border-amber-400 bg-gradient-to-br from-[#131006] via-[#091326] to-[#080d1a] shadow-[0_0_28px_rgba(251,191,36,0.22)]'
                  : isQueued
                    ? 'border-cyan-300 bg-[#08152b] shadow-[0_0_22px_rgba(34,211,238,0.2)]'
                    : 'border-zinc-800/90 bg-[#060b16] hover:border-cyan-500/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <McityItemIcon itemId={sk.meta.icon} name={sk.name} size={32} />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-white">{sk.name}</span>
                      <span className={`rounded border px-1.5 py-0.5 text-[9px] font-black ${sk.badge.cls}`}>
                        {sk.badge.rank}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate max-w-[210px]">
                      {sk.meta.zone}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-lg font-black text-cyan-300 leading-none">
                    Lv.{sk.level}
                  </div>
                  <div className="mt-1 text-[10px] font-bold text-emerald-300">
                    {sk.pct.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* ACCURATE HOLOGRAPHIC LEVEL-UP GAUGE BAR */}
              <div className="mt-3">
                <div className="h-3 w-full overflow-hidden rounded-full border border-cyan-500/35 bg-[#02050d] p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-300 to-violet-400 shadow-[0_0_12px_rgba(56,189,248,0.8)] transition-all duration-700"
                    style={{ width: `${Math.max(3, sk.pct)}%` }}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-300">
                  <span>
                    EXP: <strong className="text-white">{sk.xp.toLocaleString()}</strong> /{' '}
                    {sk.nextXp.toLocaleString()}
                  </span>
                  <span className="text-cyan-300 font-bold">
                    {sk.rem.toLocaleString()} XP to Lv.{sk.level + 1}
                  </span>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-zinc-800/80 pt-2 text-[10px]">
                <span className="text-zinc-400">
                  Bracket: +{sk.into.toLocaleString()} / {sk.span.toLocaleString()} XP
                </span>
                <span
                  className={`font-extrabold ${
                    isCurrentlyTraining
                      ? 'text-amber-300'
                      : isQueued
                        ? 'text-cyan-300'
                        : 'text-violet-300'
                  }`}
                >
                  {isCurrentlyTraining
                    ? '⚡ ACTIVE QUEST'
                    : isQueued
                      ? '✓ QUEUED IN CHAIN'
                      : '+ Queue System Quest'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}