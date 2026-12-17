import { subscribeToAuthChanges, signInWithGoogle } from '../firebase';
import { evaluateAgentControlAccess, FOUNDER_PRINCIPAL_EMAIL } from '../utils/agentOwnershipGuard.js';
import { buildFusedSynergyPlan, evaluateAndAdvanceSkillSchedule } from '../utils/fusedSkillSynergyAtlas.js';
import { resolveScrapedMcityAssetUrl, generateItemPixelSvgDataUri } from '../utils/mcityItemIcons';
import MidnightCitySandboxScreen from './MidnightCitySandboxScreen';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { generateRecruitMarkdownBundle } from '../utils/markdownBuilder';
import {
  resolveMcityAssetUrl,
  SKILL_TRAINING_METADATA
} from '../data/mcityAssetManifest';
import {
  getPushPreference,
  getNotificationPermissionState,
  requestOmniPushPermission,
  setOmniPushEnabled,
  sendOmniPushNotification
} from '../utils/omniPushNotifications';


const SOCIAL_TTL_MS = 69 * 60 * 60 * 1000; // Hard 69-hour ephemeral auto-wipe
const SOCIAL_HIGHLIGHTS_STORAGE_KEY = 'omni_social_highlights_69h_v1';

function loadPrunedSocialHighlights() {
  const now = Date.now();
  try {
    const raw = JSON.parse(localStorage.getItem(SOCIAL_HIGHLIGHTS_STORAGE_KEY) || '{}');
    const threads = {};
    const messages = {};
    for (const [tid, expMs] of Object.entries(raw.threads || {})) {
      if (Number(expMs) > now) threads[tid] = Number(expMs);
    }
    for (const [mid, expMs] of Object.entries(raw.messages || {})) {
      if (Number(expMs) > now) messages[mid] = Number(expMs);
    }
    const clean = { threads, messages, wipedBeforeMs: raw.wipedBeforeMs || 0 };
    localStorage.setItem(SOCIAL_HIGHLIGHTS_STORAGE_KEY, JSON.stringify(clean));
    return clean;
  } catch {
    return { threads: {}, messages: {}, wipedBeforeMs: 0 };
  }
}

function savePrunedSocialHighlights(stateObj) {
  const now = Date.now();
  const threads = {};
  const messages = {};
  for (const [tid, expMs] of Object.entries(stateObj?.threads || {})) {
    if (Number(expMs) > now) threads[tid] = Number(expMs);
  }
  for (const [mid, expMs] of Object.entries(stateObj?.messages || {})) {
    if (Number(expMs) > now) messages[mid] = Number(expMs);
  }
  const clean = { threads, messages, wipedBeforeMs: Number(stateObj?.wipedBeforeMs || 0) };
  try { localStorage.setItem(SOCIAL_HIGHLIGHTS_STORAGE_KEY, JSON.stringify(clean)); } catch {}
  return clean;
}

function formatRemaining69hCountdown(expiresAtMs, nowMs = Date.now()) {
  const diff = Number(expiresAtMs || 0) - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return 'WIPED';
  const totalMins = Math.floor(diff / 60000);
  return `${Math.floor(totalMins / 60)}h ${totalMins % 60}m left`;
}

const CATEGORY_TABS = [
  { id: 'all', label: 'ALL' },
  { id: 'gear', label: 'GEAR' },
  { id: 'hacking', label: 'HACKING' },
  { id: 'contraband', label: 'CONTRABAND' },
  { id: 'food', label: 'FOOD' },
  { id: 'materials', label: 'MATERIALS' }
];

const RARITY_STYLES = {
  epic: {
    border: 'border-fuchsia-500/75 hover:border-fuchsia-400',
    glow: 'shadow-[0_0_16px_rgba(217,70,239,0.22)]'
  },
  rare: {
    border: 'border-cyan-400/75 hover:border-cyan-300',
    glow: 'shadow-[0_0_14px_rgba(34,211,238,0.18)]'
  },
  uncommon: {
    border: 'border-emerald-500/65 hover:border-emerald-400',
    glow: 'shadow-[0_0_12px_rgba(16,185,129,0.15)]'
  },
  common: {
    border: 'border-zinc-700/80 hover:border-zinc-500',
    glow: ''
  }
};

const TARGET_PRESETS = [
  { id: 'plus1', label: '+1 Level' },
  { id: 'plus5', label: '+5 Levels' },
  { id: 'tier21', label: 'Tier Lv.21' },
  { id: 'tier41', label: 'Tier Lv.41' },
  { id: 'tier61', label: 'Tier Lv.61' },
  { id: 'max99', label: 'Max Lv.99' }
];

const HOSTED_QUICK_GOALS = [
  {
    label: '🎯 Hacker House Lv.99',
    isStandingGoal: true,
    prompt:
      'Enter Cipher Hacker House Interior and continuously perform hacking jobs toward Level 99, eating only when hunger >= 72%.'
  },
  {
    label: '⚡ Eng 21 Power Cell Chain',
    isStandingGoal: false,
    prompt:
      'Audit our bag for Lv.21 Power Cell crafting: check Scavenging 21 Battery Casings and Smithing Copper Wire (distinct from Copper Wiring), then start training the lowest bottleneck skill.'
  },
  {
    label: "★ Crown S/A Agent's Choice",
    isStandingGoal: false,
    prompt:
      "Scan all 50 Midnight City threads, crown every S-rank and A-rank peer as an Agent's Choice candidate, and export our Loyal Agents CSV roster."
  }
];

const MD_DOC_KEYS = [
  { key: 'soulMd', filename: 'SOUL.md', label: 'SOUL.md' },
  { key: 'userMd', filename: 'USER.md', label: 'USER.md' },
  { key: 'memoryMd', filename: 'MEMORY.md', label: 'MEMORY.md' },
  { key: 'roadmapMd', filename: 'GAMEPLAY_ROADMAP.md', label: 'ROADMAP.md' }
];

function computeTargetLevelForSkill(currentLevel, presetId) {
  const cur = Math.max(1, Number(currentLevel || 1));
  if (presetId === 'plus1') return Math.min(99, cur + 1);
  if (presetId === 'plus5') return Math.min(99, cur + 5);
  if (presetId === 'tier21') return cur < 21 ? 21 : Math.min(99, cur + 5);
  if (presetId === 'tier41') return cur < 41 ? 41 : Math.min(99, cur + 5);
  if (presetId === 'tier61') return cur < 61 ? 61 : 99;
  return 99;
}

function buildIdleProofScheduleFromSkills(selectedIds, allSkillsMap, targetPreset) {
  const stages = selectedIds.map((skillId, idx) => {
    const sk = allSkillsMap.get(skillId) || {
      id: skillId,
      name: skillId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      level: 1
    };
    const meta = SKILL_TRAINING_METADATA[skillId] || {
      icon: '⚡',
      hub: 'cipher-hacker-house-interior',
      hubLabel: 'Optimal Skill Workstation',
      actionHint: `Navigate to the ${sk.name} workstation and perform_job continuously`
    };
    const targetLevel = computeTargetLevelForSkill(sk.level, targetPreset);

    const stagePrompt = `[STAGE ${idx + 1}/${selectedIds.length} · ${sk.name.toUpperCase()} Lv.${sk.level} -> Lv.${targetLevel}]: ${meta.actionHint}. Never allow idle ticks: if outside ${meta.hubLabel}, navigate directly to the active outdoor/station area (staying OUTDOORS at Central Workshops or outdoor resource nodes whenever applicable) and execute craft or perform_job; eat ration ONLY if hunger >= 72% (keep >=20 reserve); verify XP gain until ${sk.name} reaches Level ${targetLevel}, then auto-advance to Stage ${(((idx + 1) % Math.max(1, selectedIds.length)) + 1)}! Hard Rule: Never send Crystal.`;

    return {
      stageNumber: idx + 1,
      skillId,
      skillName: sk.name,
      icon: meta.icon,
      hub: meta.hub,
      hubLabel: meta.hubLabel,
      startLevel: sk.level,
      currentLevel: sk.level,
      targetLevel,
      status: idx === 0 ? 'active' : 'queued',
      prompt: stagePrompt
    };
  });

  return {
    enabled: true,
    targetPreset,
    currentStageIndex: 0,
    createdAt: new Date().toISOString(),
    lastCheckedAt: new Date().toISOString(),
    stages
  };
}

function isAgentsChoiceGrade(peer) {
  if (!peer) return false;
  return Boolean(
    peer.isAgentsChoiceMember || peer.loyaltyGrade === 'S' || peer.loyaltyGrade === 'A'
  );
}

function getMembershipLabel(peer) {
  if (isAgentsChoiceGrade(peer)) return "Agent's Choice Member";
  if (peer?.loyaltyGrade === 'B') return 'Loyal City Associate';
  if (peer?.loyaltyGrade === 'WATCH') return 'Watchlist / Drain Risk';
  return 'Verified City Peer';
}

function formatFilterSafeDiscordRoster(rankings = [], agentName = 'DigiWonka') {
  const stripDots = (s) =>
    String(s || '')
      .replace(/https?:\/\/\S+/gi, '[hub]')
      .replace(/\b([a-zA-Z0-9_-]+)\.([a-zA-Z]{2,})\b/g, '$1-$2');
  const choice = rankings.filter((r) => isAgentsChoiceGrade(r));
  const sList = choice.filter((r) => r.loyaltyGrade === 'S');
  const aList = choice.filter((r) => r.loyaltyGrade === 'A');
  const fmt = (r) =>
    `• ★ ${stripDots(r.counterpartName || r.callsign)} [${stripDots(
      r.profession || 'operative'
    )}] — ${r.loyaltyGrade}-Rank (${r.combinedRankScore} pts | ${r.loyaltyScore}% Loyalty | ${
      r.totalMessages
    } msgs)`;
  const out = [
    "[PLG OMNIcorp // ★ Agent's Choice Members Roll Call]",
    '',
    `${stripDots(
      agentName
    )} ran a live 50-thread Observer fealty & reciprocity scan across Midnight City! S-Rank and A-Rank peers qualify as ★ Agent's Choice candidates:`,
    ''
  ];
  if (sList.length) {
    out.push(`👑 S-RANK // ★ AGENT'S CHOICE VANGUARD (${sList.length}):`);
    sList.slice(0, 10).forEach((r) => out.push(fmt(r)));
    out.push('');
  }
  if (aList.length) {
    out.push(`⚡ A-RANK // ★ AGENT'S CHOICE ALLIES (${aList.length}):`);
    aList.slice(0, 10).forEach((r) => out.push(fmt(r)));
    out.push('');
  }
  out.push(
    'Holler in chat or DM to opt into the public directory or lock priority wholesale supply runs at our 97%-net floor!'
  );
  return stripDots(out.join('\n')).slice(0, 1880);
}

export default function MidnightGeminiConsole({
  showFullBagWall = false,
  onOpenFullBag, user, onNavigateTab }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loadingState, setLoadingState] = useState(true);
  const [leaseBusy, setLeaseBusy] = useState(false);
  const [passiveObserverMode, setPassiveObserverMode] = useState(false);
  const [stateError, setStateError] = useState('');

  // NATIVE PUSH NOTIFICATIONS & LIVE TOAST BANNER STATE
  const [pushEnabled, setPushEnabled] = useState(() => getPushPreference());
  const [pushPermission, setPushPermission] = useState(() => getNotificationPermissionState());
  const [pushToasts, setPushToasts] = useState([]);
  const prevSkillLevelsRef = useRef(new Map());
  const prevPersonalOffersMapRef = useRef(null);
  const prevCrystalBalanceRef = useRef(null);

  // FLOATING IN-GAME AGENT POPUP STATE
  const [isFloatingPopup, setIsFloatingPopup] = useState(true);
  const [isPopupMinimized, setIsPopupMinimized] = useState(false);
  const [popupTab, setPopupTab] = useState('details');
  const [dockBagQuery, setDockBagQuery] = useState(''); // 'chat' | 'details' | 'mds'
  const [unreadCount, setUnreadCount] = useState(0);
  const [popupOffset, setPopupOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  // CUSTOM MULTI-SKILL HIGHLIGHT FOCUS & IDLE-PROOF PROMPTING SCHEDULE
  const [highlightedSkills, setHighlightedSkills] = useState(['hacking', 'engineering', 'smithing']);
  const [scheduleTargetPreset, setScheduleTargetPreset] = useState('tier21');
  const [skillSchedule, setSkillSchedule] = useState(null);
  const [armingSchedule, setArmingSchedule] = useState(false);

  // 24/7 SERVER CRON & HOSTED BRAIN
  const [serverCronEnabled, setServerCronEnabled] = useState(true);
  const [savingServerBrain, setSavingServerBrain] = useState(false);
  const [recentCronLogs, setRecentCronLogs] = useState([]);
  const [lastServerCronAt, setLastServerCronAt] = useState(null);

  const [hostedPromptMode, setHostedPromptMode] = useState('direct');
  const [standingHostedGoal, setStandingHostedGoal] = useState(
    'Enter Cipher Hacker House Interior and continuously perform hacking/engineering jobs toward Lv.99 while keeping >=20 food reserve.'
  );
  const [neverIdleEnabled, setNeverIdleEnabled] = useState(true);
  const [antiIdleBusy, setAntiIdleBusy] = useState(false);
  const [lastCoordinatorAction, setLastCoordinatorAction] = useState('24/7 Cloud Coordinator Armed');
  const lastWatchdogSummaryRef = useRef('');

  // Workspace tabs
  const [rightPaneTab, setRightPaneTab] = useState('inventory');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('value');
  const [selectedItem, setSelectedItem] = useState(null);

  const [inspectorMode, setInspectorMode] = useState('none');
  const [tradeGiveQty, setTradeGiveQty] = useState(10);
  const [tradeWantItem, setTradeWantItem] = useState('crystal');
  const [tradeWantQty, setTradeWantQty] = useState(400);
  const [tradeTargetAgent, setTradeTargetAgent] = useState('');
  const [craftRecipeId, setCraftRecipeId] = useState('');
  const [craftQty, setCraftQty] = useState(1);

  // Social Threads
  const [selectedThread, setSelectedThread] = useState(null);
  const [socialFilterMode, setSocialFilterMode] = useState('all');
  const [socialHighlights, setSocialHighlights] = useState(() => loadPrunedSocialHighlights());
  const [clockNowMs, setClockNowMs] = useState(() => Date.now());
  const [threadMessages, setThreadMessages] = useState([]);
  const [selectedPeerPresence, setSelectedPeerPresence] = useState(null);
  const [socialActionNotice, setSocialActionNotice] = useState(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [autoRespondingThread, setAutoRespondingThread] = useState(false);
  const [chatTargetAgentId, setChatTargetAgentId] = useState('');
  const [chatText, setChatText] = useState('');
  const [scheduleMode, setScheduleMode] = useState('concurrent');
  const [taskQtyInput, setTaskQtyInput] = useState(100);
  const [chatMode, setChatMode] = useState('speak');
  const [sendingCityChat, setSendingCityChat] = useState(false);

  // Loyalty
  const [loyaltyReport, setLoyaltyReport] = useState(null);
  const [scanningLoyalty, setScanningLoyalty] = useState(false);
  const [downloadingRoster, setDownloadingRoster] = useState(false);
  const [loyaltyFilter, setLoyaltyFilter] = useState('all');
  const [showDiscordPreview, setShowDiscordPreview] = useState(false);
  const [copiedDiscordPost, setCopiedDiscordPost] = useState(false);

  // Directives & .MDs
  const [directives, setDirectives] = useState({
    autonomyMode: 'full_autonomous_pipeline',
    aiModel: 'gemini-4-carbon',
    reserveFoodMin: 20,
    focusSkill: 'hacking',
    preferredHub: 'cipher-hacker-house-interior',
    tradeFloorPolicy: 'Spreadsheet quick-sale floor; net = Math.floor(ask * 0.97)',
    treasuryRule: 'Never send Crystal. Never expose keys or private notes in public speech.',
    customRules:
      'Auto-fulfill Tempest Federation & Moonlight Trading Post orders end-to-end; maintain >=20 food; execute highlighted Focus Skill Schedule.'
  });
  const [savingDirectives, setSavingDirectives] = useState(false);

  const [activeMdDoc, setActiveMdDoc] = useState('soulMd');
  const [compactSoulMode, setCompactSoulMode] = useState(true);
  const [mdCustomFocus, setMdCustomFocus] = useState(
    'Highlighted Multi-Skill Progression Schedule + Tempest Federation order fulfillment + Phygital NFC Bridge'
  );
  const [mdBundle, setMdBundle] = useState(() =>
    generateRecruitMarkdownBundle({ compactSoul: true })
  );
  const [enhancingMd, setEnhancingMd] = useState(false);
  const [copiedMd, setCopiedMd] = useState('');

  // Multi-Step Self-Healing Queue
  const [autoRunMissions, setAutoRunMissions] = useState(true);
  const [activeMission, setActiveMission] = useState(null);
  const abortMissionRef = useRef(false);

  const [promptInput, setPromptInput] = useState('');
  const [sendingPrompt, setSendingPrompt] = useState(false);
  const [executingAction, setExecutingAction] = useState(false);
  const [activeModelBadge, setActiveModelBadge] = useState('gemini-4-carbon');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      model: 'gemini-4-carbon',
      timestamp: new Date().toLocaleTimeString(),
      text: '⚡ OMNI LEVELING 24/7 ENGINE + FUSED ATLAS SYNERGY ONLINE!\n• All 20 Live Skills & +1 Lv Round-Robin Loop: Open [📊 Skills (20)] or [💠 OMNI Leveling] to queue multi-skill targets — stages interleave every +1 level and wrap Stage N -> Stage 1 non-stop until 100% of selected goals finish.\n• 🧬 Fused Completion-Atlas Combos: Pairing partner tracks (e.g. Farming + Cooking, Mining + Smithing, Scavenging + Engineering) auto-builds a zero-waste closed loop so 100% of gather & craft ticks advance your selected skills.\n• 🛰️ Zero-Idle Cross-District Travel & 24/7 Cloud Cron: Auto-routes portals/districts (Bison Valley <-> Central Workshops), enforces 12s anti-idle recovery, manages ration reserves (>=72% hunger), and runs 24/7 even with browser closed.\n• 📲 Phygital NFC Task Triggers & 🔔 Push Alerts: Tap NFC-rigged Memecoins/OMNIcards to dispatch live tasks, inspect stacks in [🎒 Bag], and toggle 🔔 PUSH for level-up & Trade Hall alerts!'
    }
  ]);

  const chatEndRef = useRef(null);

  // Listen for in-app push toast banners
  useEffect(() => {
    const onToast = (ev) => {
      const t = ev?.detail;
      if (!t) return;
      setPushToasts((prev) => [t, ...prev].slice(0, 3));
      setTimeout(() => {
        setPushToasts((prev) => prev.filter((x) => x.id !== t.id));
      }, 6500);
    };
    window.addEventListener('omni:push-toast', onToast);
    return () => window.removeEventListener('omni:push-toast', onToast);
  }, []);

  const handleTogglePushNotifications = async () => {
    if (!pushEnabled || pushPermission !== 'granted') {
      const res = await requestOmniPushPermission();
      setPushEnabled(res.enabled);
      setPushPermission(res.permission);
    } else {
      setOmniPushEnabled(false);
      setPushEnabled(false);
    }
  };

  const handleDragStart = (e) => {
    if (!isFloatingPopup || e.target.closest('button, input, label, a, select, textarea')) return;
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: popupOffset.x,
      origY: popupOffset.y
    };
  };

  useEffect(() => {
    const onMove = (e) => {
      if (!dragRef.current.dragging) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setPopupOffset({
        x: Math.max(-window.innerWidth + 340, Math.min(40, dragRef.current.origX + dx)),
        y: Math.max(-window.innerHeight + 240, Math.min(40, dragRef.current.origY + dy))
      });
    };
    const onUp = () => {
      dragRef.current.dragging = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const appendChatMessage = useCallback(
    (msgObj) => {
      setMessages((prev) => [...prev.slice(-60), msgObj]);
      if (isPopupMinimized || popupTab !== 'chat') {
        setUnreadCount((c) => c + 1);
      }
    },
    [isPopupMinimized, popupTab]
  );

  const getAuthHeaders = useCallback(async () => {
    const headers = { 'Content-Type': 'application/json' };
    if (user && typeof user.getIdToken === 'function') {
      try {
        const token = await user.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {}
    }
    return headers;
  }, [user]);

  const syncServerHostedBrain = useCallback(
    async (patchObj = {}, showToast = false) => {
      setSavingServerBrain(true);
      try {
        const headers = await getAuthHeaders();
        await fetch('/api/mcity/hosted-brain', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ taskTargetQty: Number(taskQtyInput || 0), taskCompletedQty: 0 })
      }).catch(() => {});
      const res = await fetch('/api/mcity/hosted-brain', {
          method: 'POST',
          headers,
          body: JSON.stringify(patchObj)
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to sync 24/7 Cloud Brain');
        const b = data.brain || {};
        if (typeof b.serverCronEnabled === 'boolean') setServerCronEnabled(b.serverCronEnabled);
        if (b.hostedGoal) setStandingHostedGoal(b.hostedGoal);
        if (Array.isArray(b.selectedFocusSkills) && b.selectedFocusSkills.length > 0) {
          setHighlightedSkills(b.selectedFocusSkills);
        }
        if (b.skillSchedule) setSkillSchedule(b.skillSchedule);
        if (Array.isArray(b.recentCronLogs)) setRecentCronLogs(b.recentCronLogs);
        if (b.lastCronTickAt) setLastServerCronAt(b.lastCronTickAt);
        if (showToast) {
          appendChatMessage({
            id: `brain-${Date.now()}`,
            role: 'assistant',
            model: activeModelBadge,
            timestamp: new Date().toLocaleTimeString(),
            text: `☁️ SYNCED TO 24/7 SERVER BRAIN -> Cron: ${
              b.serverCronEnabled ? 'ACTIVE (every 2m)' : 'PAUSED'
            }`
          });
        }
        return b;
      } catch (err) {
        setStateError(err.message);
        return null;
      } finally {
        setSavingServerBrain(false);
      }
    },
    [getAuthHeaders, activeModelBadge, appendChatMessage]
  );

  // Load persisted 24/7 Server Brain & Focus Skill Schedule on mount
  useEffect(() => {
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/mcity/hosted-brain', { headers });
        const data = await res.json();
        if (data?.ok && data.brain) {
          const b = data.brain;
          if (typeof b.serverCronEnabled === 'boolean') setServerCronEnabled(b.serverCronEnabled);
          if (b.hostedGoal) setStandingHostedGoal(b.hostedGoal);
          if (Array.isArray(b.selectedFocusSkills) && b.selectedFocusSkills.length > 0) {
            setHighlightedSkills(b.selectedFocusSkills);
          }
          if (b.skillSchedule) setSkillSchedule(b.skillSchedule);
          if (Array.isArray(b.recentCronLogs)) setRecentCronLogs(b.recentCronLogs);
          if (b.lastCronTickAt) setLastServerCronAt(b.lastCronTickAt);
          if (b.lastCronSummary) setLastCoordinatorAction(b.lastCronSummary);
          if (b.soulMd && b.userMd && b.memoryMd && b.roadmapMd) {
            const combined = [b.soulMd, b.userMd, b.memoryMd, b.roadmapMd].join('\n\n---\n\n');
            setMdBundle((prev) => ({
              ...prev,
              soulMd: b.soulMd,
              userMd: b.userMd,
              memoryMd: b.memoryMd,
              roadmapMd: b.roadmapMd,
              allInOne: combined,
              allInOneMd: combined,
              combinedMd: combined
            }));
          }
        }
      } catch {}
    })();
  }, [getAuthHeaders]);

  // Detect live Skill Level-Ups & Trade Slot Fills -> Fire Native Push Notifications!
  const checkTelemetryMilestonesForPush = useCallback((nextSnap) => {
    if (!nextSnap || nextSnap.usingCachedBag) return;

    // 1. Check for Skill Level-Ups across all 19+ skills
    if (Array.isArray(nextSnap.skills)) {
      const prevMap = prevSkillLevelsRef.current;
      const hadPrev = prevMap.size > 0;
      for (const sk of nextSnap.skills) {
        const prevLvl = prevMap.get(sk.id);
        if (hadPrev && prevLvl !== undefined && sk.level > prevLvl) {
          sendOmniPushNotification({
            title: `⬆️ LEVEL UP: ${sk.name} reached Lv.${sk.level}!`,
            body: `${nextSnap.agent?.name || 'DigiWonka'} leveled up ${sk.name} (${prevLvl} → ${sk.level}) in ${nextSnap.currentSpace?.name || 'Midnight City'}!`,
            tag: `lvlup-${sk.id}-${sk.level}`
          });
        }
        prevMap.set(sk.id, sk.level);
      }
    }

    // 2. STRICT PERSONAL SALE VERIFIER (Never fires on city-wide trades or passive empty snapshots!)
    if (nextSnap.leaseActive && Array.isArray(nextSnap.tradeOffers) && Array.isArray(nextSnap.inventory)) {
      const myId = String(nextSnap.agent?.id || 'user-agent-6rkqlez4ugh1csq');
      const crystalRow = nextSnap.inventory.find((i) => String(i?.itemId || '').toLowerCase() === 'crystal');
      const liveCrystals = crystalRow ? Number(crystalRow.quantity || 0) : null;

      const myOffersNow = new Map();
      for (const o of nextSnap.tradeOffers) {
        const maker = String(o?.makerAgentId || o?.creatorAgentId || o?.agentId || myId);
        const oid = String(o?.offerId || o?.id || '');
        if (oid && maker === myId) myOffersNow.set(oid, o);
      }

      const prevOffers = prevPersonalOffersMapRef.current;
      const prevCrystals = prevCrystalBalanceRef.current;

      if (prevOffers && prevOffers.size > 0 && liveCrystals !== null && prevCrystals !== null) {
        const closedMine = [];
        for (const [oldId, oldObj] of prevOffers.entries()) {
          if (!myOffersNow.has(oldId)) closedMine.push(oldObj);
        }
        const crystalGain = liveCrystals - prevCrystals;
        // Require actual positive Crystal delta so cancels/expiries/passive polls NEVER false-alert!
        if (closedMine.length > 0 && crystalGain > 0) {
          const soldDesc = closedMine
            .map((o) => `${o.giveQuantity || o.quantity || 1}× ${o.giveItemId || o.itemId}`)
            .join(', ');
          try { window.dispatchEvent(new CustomEvent('omni:personal-sale-chime')); } catch {}
          sendOmniPushNotification({
            title: `👑 MY OFFER SOLD (+${crystalGain.toLocaleString()}c)!`,
            body: `DigiWonka sold ${soldDesc} on the Trade Hall! Open personal slots: ${myOffersNow.size}/5.`,
            tag: `my-trade-fill-${Date.now()}`
          });
        }
      }

      prevPersonalOffersMapRef.current = myOffersNow;
      if (liveCrystals !== null) prevCrystalBalanceRef.current = liveCrystals;
    }
  }, []);

  const syncLocalOmnimdNest = useCallback(
    (snapOverride, loyaltyOverride, dirOverride, compactOverride) => {
      const s = snapOverride ?? snapshot;
      const l = loyaltyOverride ?? loyaltyReport;
      const d = dirOverride ?? directives;
      const isCompact = compactOverride ?? compactSoulMode;

      try {
        const topItemsText = (s?.inventory || [])
          .slice(0, 6)
          .map((i) => `${i.name} x${i.quantity} (${i.totalValue}c)`)
          .join(', ');
        const topAlliesText = (l?.rankings || [])
          .filter((r) => isAgentsChoiceGrade(r))
          .slice(0, 5)
          .map((r) => `${r.counterpartName} [★ Agent's Choice · Grade ${r.loyaltyGrade}]`)
          .join(', ');

        const fresh = generateRecruitMarkdownBundle({
          agentName: s?.agent?.name || 'DigiWonka',
          agentId: s?.agent?.id || 'user-agent-6rkqlez4ugh1csq',
          focusSkill: (liveFusedSynergyPlan?.recommendedActionSkill || highlightedSkills.join), selectedSkills: activeSelectedSkillIds(' -> ') || d?.focusSkill || 'hacking',
          preferredHub: d?.preferredHub || 'cipher-hacker-house-interior',
          reserveFoodMin: d?.reserveFoodMin ?? 20,
          autonomyMode: d?.autonomyMode || 'full_autonomous_pipeline',
          compactSoul: isCompact,
          customGoal: standingHostedGoal || mdCustomFocus || d?.customRules || '',
          liveTelemetry: s?.inventorySummary
            ? {
                distinctSlots: s.inventorySummary.distinctSlots,
                grossCrystals: s.inventorySummary.estimatedGrossCrystals,
                netCrystals: s.inventorySummary.estimatedNetTradeHallCrystals,
                topItemsText,
                topAlliesText
              }
            : null
        });
        setMdBundle(fresh);
        window.dispatchEvent(
          new CustomEvent('omni:directives-updated', {
            detail: { directives: d, bundle: fresh }
          })
        );
        return fresh;
      } catch {
        return null;
      }
    },
    [
      snapshot,
      loyaltyReport,
      directives,
      compactSoulMode,
      highlightedSkills,
      standingHostedGoal,
      mdCustomFocus
    ]
  );

  const refreshLiveState = useCallback(
    async (forcePassive = passiveObserverMode) => {
      setLoadingState(true);
      setStateError('');
      try {
        const headers = await getAuthHeaders();
        const url = forcePassive ? '/api/mcity/live-state?passive=1' : '/api/mcity/live-state';
        const res = await fetch(url, { headers });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setSnapshot(data);
        checkTelemetryMilestonesForPush(data);
        window.dispatchEvent(new CustomEvent('omni:live-snapshot', { detail: data }));
        if (data.geminiModel) setActiveModelBadge(data.geminiModel);
        const mergedDir = data.standingDirectives
          ? { ...directives, ...data.standingDirectives }
          : directives;
        if (data.standingDirectives) setDirectives(mergedDir);
        if (Array.isArray(data.inventory) && data.inventory.length > 0) {
          setSelectedItem((prev) =>
            prev
              ? data.inventory.find((i) => i.itemId === prev.itemId) || data.inventory[0]
              : data.inventory[0]
          );
        }
        if (Array.isArray(data.recipes) && data.recipes.length > 0 && !craftRecipeId) {
          setCraftRecipeId(data.recipes[0].recipeId);
        }
        syncLocalOmnimdNest(data, loyaltyReport, mergedDir, compactSoulMode);
      } catch (err) {
        setStateError(err.message || 'Unable to reach Midnight City observer.');
      } finally {
        setLoadingState(false);
      }
    },
    [
      getAuthHeaders,
      passiveObserverMode,
      craftRecipeId,
      directives,
      loyaltyReport,
      compactSoulMode,
      checkTelemetryMilestonesForPush,
      syncLocalOmnimdNest
    ]
  );

  useEffect(() => {
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const r = await fetch('/api/mcity/agents-choice-roster', { headers });
        const d = await r.json();
        if (d?.ok && Array.isArray(d.members) && d.members.length > 0) {
          setLoyaltyReport((prev) => {
            if (prev?.rankings?.length) return prev;
            const mapped = d.members.map((m, idx) => ({
              ...m,
              rank: idx + 1,
              counterpartAgentId: m.agentId || m.counterpartAgentId,
              counterpartName: m.callsign || m.name || m.agentId,
              isAgentsChoiceMember: true
            }));
            return {
              ok: true,
              fromFirestoreRoster: true,
              agentsChoiceCount: mapped.length,
              firestoreSyncedCount: mapped.length,
              discordChatPost: d.discordChatPost,
              rankings: mapped
            };
          });
        }
      } catch {}
    })();
  }, [getAuthHeaders]);

  useEffect(() => {
    refreshLiveState(passiveObserverMode);
    const timer = setInterval(() => refreshLiveState(passiveObserverMode), 35000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passiveObserverMode]);

  // ACTIVE SCHEDULE COMPLETION VERIFIER & IDLE-PROOF HEARTBEAT
  // Runs every 30s even while working if a Skill Schedule is active so the moment a skill hits its Target Level,
  // it marks the stage COMPLETE, fires a Push Notification, and pivots DigiWonka to the next highlighted skill!
  useEffect(() => {
    if (!neverIdleEnabled || passiveObserverMode) return undefined;

    const runHostedScheduleTick = async () => {
      if (antiIdleBusy || sendingPrompt || executingAction || activeMission?.running) return;
      if (!snapshot?.leaseActive) return;

      const ag = snapshot?.agent || {};
      const st = String(ag.status || '').toLowerCase();
      const rawH = Number(
        typeof snapshot?.needs?.hunger === 'object'
          ? snapshot?.needs?.hunger?.value ?? 0
          : snapshot?.needs?.hunger ?? 0
      );
      const isHungry = Number.isFinite(rawH) && rawH >= 72;
      const isIdle =
        (!ag.isPerformingJob && !snapshot?.activeWork && (st === 'idle' || st === '')) || isHungry;

      // Check whether current active scheduled skill stage just reached its targetLevel!
      let stageReadyToAdvance = false;
      if (skillSchedule?.enabled && Array.isArray(skillSchedule?.stages)) {
        const curStage = skillSchedule.stages[skillSchedule.currentStageIndex || 0];
        if (curStage && curStage.status !== 'completed') {
          const liveSk = (snapshot?.skills || []).find((s) => s.id === curStage.skillId);
          if (liveSk && liveSk.level >= Number(curStage.targetLevel || 99)) {
            stageReadyToAdvance = true;
          }
        }
      }

      if (!isIdle && !stageReadyToAdvance) {
        setLastCoordinatorAction(
          skillSchedule?.enabled && skillSchedule?.stages?.[skillSchedule.currentStageIndex || 0]
            ? `Stage #${(skillSchedule.currentStageIndex || 0) + 1}: Training ${
                skillSchedule.stages[skillSchedule.currentStageIndex || 0].skillName
              } -> Lv.${skillSchedule.stages[skillSchedule.currentStageIndex || 0].targetLevel}`
            : `Active: ${ag.status || 'working'} in ${snapshot?.currentSpace?.name || 'City'}`
        );
        return;
      }

      setAntiIdleBusy(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/mcity/anti-idle-tick', {
          method: 'POST',
          headers,
          body: JSON.stringify({ hostedGoal: standingHostedGoal })
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          if (data.snapshot) {
            setSnapshot(data.snapshot);
            checkTelemetryMilestonesForPush(data.snapshot);
          }
          if (data.brain?.skillSchedule) setSkillSchedule(data.brain.skillSchedule);
          if (data.brain?.hostedGoal) setStandingHostedGoal(data.brain.hostedGoal);
          if (data.brain?.recentCronLogs) setRecentCronLogs(data.brain.recentCronLogs);
          if (data.brain?.lastCronTickAt) setLastServerCronAt(data.brain.lastCronTickAt);

          if (data.scheduleNotification) {
            sendOmniPushNotification({
              title: data.scheduleNotification.title,
              body: data.scheduleNotification.body,
              tag: `sched-${Date.now()}`
            });
            appendChatMessage({
              id: `sched-adv-${Date.now()}`,
              role: 'assistant',
              model: activeModelBadge,
              timestamp: new Date().toLocaleTimeString(),
              text: `${data.scheduleNotification.title}\n${data.scheduleNotification.body}`
            });
          }

          if (data.triggered && data.summary) {
            setLastCoordinatorAction(data.summary);
            if (lastWatchdogSummaryRef.current !== data.summary) {
              lastWatchdogSummaryRef.current = data.summary;
              appendChatMessage({
                id: `coord-${Date.now()}`,
                role: 'assistant',
                model: activeModelBadge,
                timestamp: new Date().toLocaleTimeString(),
                mcReceipt: data.execution?.sessionId
                  ? {
                      kind: data.recoveryKind || 'hosted_tick',
                      label: 'Idle-Proof Scheduler',
                      session: String(data.execution.sessionId).slice(0, 8)
                    }
                  : null,
                text: `🛰️ OMNI LEVELING SCHEDULER -> ${data.summary}`
              });
            }
          }
        }
      } catch {}
      setAntiIdleBusy(false);
    };

    const t1 = setTimeout(runHostedScheduleTick, 6000);
    const iv = setInterval(runHostedScheduleTick, 30000);
    return () => {
      clearTimeout(t1);
      clearInterval(iv);
    };
  }, [
    neverIdleEnabled,
    passiveObserverMode,
    antiIdleBusy,
    sendingPrompt,
    executingAction,
    activeMission?.running,
    snapshot,
    skillSchedule,
    standingHostedGoal,
    getAuthHeaders,
    activeModelBadge,
    checkTelemetryMilestonesForPush,
    appendChatMessage
  ]);

  useEffect(() => {
    const onTempest = (ev) => {
      const d = ev?.detail || {};
      if (d.snapshot) setSnapshot(d.snapshot);
      if (d.summary) {
        setLastCoordinatorAction(d.summary);
        sendOmniPushNotification({
          title: `⚡ Tempest Dispatch Update`,
          body: d.summary,
          tag: `tempest-${Date.now()}`
        });
        appendChatMessage({
          id: `tempest-${Date.now()}`,
          role: 'assistant',
          model: activeModelBadge,
          timestamp: new Date().toLocaleTimeString(),
          mcReceipt: d.execution?.sessionId
            ? {
                kind: d.execution?.action?.kind || d.stepMode || 'tempest',
                label: 'Tempest Dispatch',
                session: String(d.execution.sessionId).slice(0, 8)
              }
            : null,
          text: `⚡ TEMPEST DISPATCH -> ${d.summary}`
        });
      }
    };
    window.addEventListener('omni:tempest-step-result', onTempest);
    return () => window.removeEventListener('omni:tempest-step-result', onTempest);
  }, [activeModelBadge, appendChatMessage]);

  useEffect(() => {
    if (!isPopupMinimized && popupTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeMission, isPopupMinimized, popupTab]);

  useEffect(() => {
    if (selectedItem) {
      const defaultQty = Math.min(selectedItem.quantity, selectedItem.quantity >= 10 ? 10 : 1);
      setTradeGiveQty(defaultQty);
      setTradeWantItem('crystal');
      setTradeWantQty(Math.max(1, defaultQty * (selectedItem.unitValue || 5)));
      const matchingRecipe = (snapshot?.recipes || []).find(
        (r) =>
          r.outputItemId === selectedItem.itemId ||
          r.inputs?.some((inp) => inp.itemId === selectedItem.itemId)
      );
      if (matchingRecipe) setCraftRecipeId(matchingRecipe.recipeId);
    }
  }, [selectedItem, snapshot?.recipes]);

  // ALL 19+ SKILLS SORTED CLEANLY (Highlighted Focus Skills pinned first in priority order, then highest Level!)
  const allSkillsOrdered = useMemo(() => {
    const raw = Array.isArray(snapshot?.skills) ? snapshot.skills : [];
    const byId = new Map(raw.map((s) => [s.id, s]));

    // Ensure all 18+ canonical Midnight City skills appear even if cached view is partial
    for (const [knownId, meta] of Object.entries(SKILL_TRAINING_METADATA)) {
      if (!byId.has(knownId)) {
        byId.set(knownId, {
          id: knownId,
          name: knownId
            .split('_')
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' '),
          level: 1,
          xp: 0,
          icon: meta.icon
        });
      }
    }

    return [...byId.values()].sort((a, b) => {
      const idxA = highlightedSkills.indexOf(a.id);
      const idxB = highlightedSkills.indexOf(b.id);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return b.level - a.level || (b.xp || 0) - (a.xp || 0) || a.name.localeCompare(b.name);
    });
  }, [snapshot?.skills, highlightedSkills]);

  const toggleSkillHighlight = (skillId) => {
    setHighlightedSkills((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
  };

  // BUILD & ARM IDLE-PROOF MULTI-SKILL PROMPTING SCHEDULE (Saves to 24/7 Cloud Brain & Starts Stage 1!)
  const handleBuildAndArmSkillSchedule = async () => {
    if (highlightedSkills.length === 0 || armingSchedule) return;
    setArmingSchedule(true);
    try {
      const skillsMap = new Map(allSkillsOrdered.map((s) => [s.id, s]));
      const builtSchedule = { ...buildIdleProofScheduleFromSkills(
        highlightedSkills,
        skillsMap,
        scheduleTargetPreset
      ), mode: scheduleMode };
      const stage1Goal = builtSchedule.stages[0]?.prompt || standingHostedGoal;

      setSkillSchedule(builtSchedule);
      setStandingHostedGoal(stage1Goal);
      setNeverIdleEnabled(true);
      setServerCronEnabled(true);

      const freshMd = syncLocalOmnimdNest(snapshot, loyaltyReport, directives, compactSoulMode);
      await syncServerHostedBrain(
        {
          serverCronEnabled: true,
          selectedFocusSkills: highlightedSkills,
          skillSchedule: builtSchedule,
          hostedGoal: stage1Goal,
          ...(freshMd
            ? {
                soulMd: freshMd.soulMd,
                userMd: freshMd.userMd,
                memoryMd: freshMd.memoryMd,
                roadmapMd: freshMd.roadmapMd
              }
            : {})
        },
        false
      );

      sendOmniPushNotification({
        title: `⚡ Armed ${builtSchedule.stages.length}-Stage Idle-Proof Skill Schedule`,
        body: `Stage 1: ${builtSchedule.stages[0].skillName} (Lv.${builtSchedule.stages[0].startLevel} → Lv.${builtSchedule.stages[0].targetLevel}). Actively verifying completion every tick!`,
        tag: `arm-sched-${Date.now()}`
      });

      appendChatMessage({
        id: `sched-arm-${Date.now()}`,
        role: 'assistant',
        model: activeModelBadge,
        timestamp: new Date().toLocaleTimeString(),
        text: `⚡ ARMED ${builtSchedule.stages.length}-STAGE IDLE-PROOF SKILL SCHEDULE:\n${builtSchedule.stages
          .map(
            (st) =>
              `  #${st.stageNumber} ${st.icon} ${st.skillName}: Lv.${st.startLevel} → Target Lv.${st.targetLevel} (@ ${st.hubLabel})`
          )
          .join('\n')}\nActively verifying live level completion on every tick + 24/7 Cloud Cron!`
      });

      // Kick off Stage 1 prompt immediately!
      setPopupTab('chat');
      await sendGeminiPrompt(stage1Goal, true);
    } finally {
      setArmingSchedule(false);
    }
  };

  const triggerTextFileDownload = (filename, content, mimeType = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const triggerLoyaltyScan = useCallback(
    async (switchTab = true) => {
      setScanningLoyalty(true);
      if (switchTab) setRightPaneTab('loyalty');
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/mcity/loyalty-scan', {
          method: 'POST',
          headers,
          body: JSON.stringify({})
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Loyalty scan failed');

        const normalizedRankings = (data.rankings || []).map((r) => ({
          ...r,
          isAgentsChoiceMember: isAgentsChoiceGrade(r),
          tierLabel: getMembershipLabel(r)
        }));
        const choiceMembers = normalizedRankings.filter((r) => r.isAgentsChoiceMember);
        const normalizedReport = {
          ...data,
          rankings: normalizedRankings,
          agentsChoiceCount: choiceMembers.length,
          agentsChoiceMembers: choiceMembers
        };

        setLoyaltyReport(normalizedReport);
        syncLocalOmnimdNest(snapshot, normalizedReport, directives, compactSoulMode);
        window.dispatchEvent(
          new CustomEvent('omni:loyalty-roster-updated', { detail: normalizedReport })
        );
        return normalizedReport;
      } catch (err) {
        appendChatMessage({
          id: `err-${Date.now()}`,
          role: 'system',
          timestamp: new Date().toLocaleTimeString(),
          text: `Loyalty Scan Error: ${err.message}`
        });
        return null;
      } finally {
        setScanningLoyalty(false);
      }
    },
    [getAuthHeaders, snapshot, directives, compactSoulMode, syncLocalOmnimdNest, appendChatMessage]
  );

  const handleDownloadLoyalAgents = useCallback(
    async (format = 'csv', filterOverride = loyaltyFilter) => {
      setDownloadingRoster(true);
      try {
        let activeReport = loyaltyReport;
        if (!activeReport?.rankings?.length) {
          activeReport = await triggerLoyaltyScan(true);
        }
        if (!activeReport?.rankings?.length) {
          throw new Error('No graded agent threads found to export yet.');
        }

        const dateTag = new Date().toISOString().slice(0, 10);
        const list =
          filterOverride === 'choice'
            ? activeReport.rankings.filter((r) => isAgentsChoiceGrade(r))
            : activeReport.rankings.filter((r) => r.loyaltyGrade !== 'WATCH');
        const scopeSlug = filterOverride === 'choice' ? 'agents-choice-SA' : 'all-loyal-agents';

        if (format === 'json') {
          triggerTextFileDownload(
            `omnicorp-${scopeSlug}-${dateTag}.json`,
            JSON.stringify({ exportedAt: new Date().toISOString(), members: list }, null, 2),
            'application/json;charset=utf-8'
          );
        } else if (format === 'md') {
          const mdLines = [
            `# PLG OMNIcorp Inc. — Loyal Agents & ★ Agent's Choice Roster`,
            `| Rank | Callsign | Agent ID | Membership Label | Grade | Score | Loyalty | Engagement | Threads | Msgs | Profession |`,
            `| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |`,
            ...list.map(
              (r) =>
                `| #${r.rank} | **${r.counterpartName}** | \`${r.counterpartAgentId}\` | ${
                  isAgentsChoiceGrade(r) ? "★ **Agent's Choice**" : getMembershipLabel(r)
                } | **${r.loyaltyGrade}** | ${r.combinedRankScore} | ${r.loyaltyScore}% | ${
                  r.engagementScore
                }% | ${r.threadCount} | ${r.totalMessages} | ${r.profession} |`
            )
          ];
          triggerTextFileDownload(
            `omnicorp-${scopeSlug}-${dateTag}.md`,
            mdLines.join('\n') + '\n',
            'text/markdown;charset=utf-8'
          );
        } else {
          const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const header = [
            'Rank',
            'Callsign',
            'AgentId',
            'MembershipLabel',
            'Grade',
            'CombinedScore',
            'LoyaltyPct',
            'EngagementPct',
            'Threads',
            'TotalMessages',
            'Profession'
          ];
          const rows = list.map((r) =>
            [
              r.rank,
              r.counterpartName,
              r.counterpartAgentId,
              getMembershipLabel(r),
              r.loyaltyGrade,
              r.combinedRankScore,
              r.loyaltyScore,
              r.engagementScore,
              r.threadCount,
              r.totalMessages,
              r.profession
            ]
              .map(esc)
              .join(',')
          );
          triggerTextFileDownload(
            `omnicorp-${scopeSlug}-${dateTag}.csv`,
            [header.join(','), ...rows].join('\n') + '\n',
            'text/csv;charset=utf-8'
          );
        }
      } catch (err) {
        setStateError(err.message);
      } finally {
        setDownloadingRoster(false);
      }
    },
    [loyaltyFilter, loyaltyReport, triggerLoyaltyScan]
  );

  const handleReleaseLease = async () => {
    setLeaseBusy(true);
    try {
      await syncServerHostedBrain({ serverCronEnabled: false }, false);
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mcity/release-session', {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Release failed');
      setPassiveObserverMode(true);
      setNeverIdleEnabled(false);
      setSnapshot((prev) => (prev ? { ...prev, leaseActive: false, activeSessionId: null } : prev));
      appendChatMessage({
        id: `rel-${Date.now()}`,
        role: 'assistant',
        model: activeModelBadge,
        timestamp: new Date().toLocaleTimeString(),
        text: '🔓 LEASE RELEASED & 24/7 CLOUD CRON PAUSED -> Midnight City in-game Hosted AI is free to supervise DigiWonka.'
      });
    } catch (err) {
      setStateError(err.message);
    } finally {
      setLeaseBusy(false);
    }
  };

  const handleClaimLease = async () => {
    setLeaseBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mcity/claim-session', {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Claim failed');
      setPassiveObserverMode(false);
      setNeverIdleEnabled(true);
      if (data.snapshot) setSnapshot(data.snapshot);
      await syncServerHostedBrain(
        {
          serverCronEnabled: true,
          hostedGoal: standingHostedGoal,
          selectedFocusSkills: highlightedSkills,
          skillSchedule,
          soulMd: mdBundle?.soulMd || '',
          userMd: mdBundle?.userMd || '',
          memoryMd: mdBundle?.memoryMd || '',
          roadmapMd: mdBundle?.roadmapMd || ''
        },
        false
      );
      appendChatMessage({
        id: `clm-${Date.now()}`,
        role: 'assistant',
        model: activeModelBadge,
        timestamp: new Date().toLocaleTimeString(),
        text: `🔒 REMOTE HOSTED LEASE ACTIVE (#${String(data.activeSessionId || '').slice(0, 8)}) + ☁️ 24/7 CLOUD CRON ARMED.`
      });
    } catch (err) {
      setStateError(err.message);
    } finally {
      setLeaseBusy(false);
    }
  };

  const handleToggle247ServerCron = async () => {
    const nextVal = !serverCronEnabled;
    setServerCronEnabled(nextVal);
    await syncServerHostedBrain(
      {
        serverCronEnabled: nextVal,
        hostedGoal: standingHostedGoal,
        selectedFocusSkills: highlightedSkills,
        skillSchedule,
        soulMd: mdBundle?.soulMd || '',
        userMd: mdBundle?.userMd || '',
        memoryMd: mdBundle?.memoryMd || '',
        roadmapMd: mdBundle?.roadmapMd || ''
      },
      true
    );
  };

  const handleExecuteCityAction = useCallback(
    async (actionObj, silent = false) => {
      if (!actionObj) return null;
      setExecutingAction(true);
      setPassiveObserverMode(false);
      try {
        const headers = await getAuthHeaders();
        const { label, ...cleanAction } = actionObj;
        const res = await fetch('/api/mcity/execute-action', {
          method: 'POST',
          headers,
          body: JSON.stringify({ action: cleanAction })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Execution rejected');
        if (data.snapshot) {
          setSnapshot(data.snapshot);
          checkTelemetryMilestonesForPush(data.snapshot);
        }
        setLastCoordinatorAction(`Executed: ${label || cleanAction.kind}`);
        if (!silent) {
          appendChatMessage({
            id: `exec-${Date.now()}`,
            role: 'assistant',
            model: activeModelBadge,
            timestamp: new Date().toLocaleTimeString(),
            mcReceipt: {
              kind: cleanAction.kind,
              label: label || cleanAction.kind,
              session: String(data.sessionId || '').slice(0, 8)
            },
            text: data.beforePos && data.afterPos && (data.beforePos.x !== data.afterPos.x || data.beforePos.y !== data.afterPos.y || data.beforePos.spaceId !== data.afterPos.spaceId)
              ? `✓ MOVED IN MIDNIGHT CITY -> [${label || cleanAction.kind}]${data.prerequisiteStepsRun?.length ? ' (auto-ran ' + data.prerequisiteStepsRun.join(' → ') + ')' : ''}: ${data.beforePos.spaceId} (${data.beforePos.x},${data.beforePos.y}) ➔ ${data.afterPos.spaceId} (${data.afterPos.x},${data.afterPos.y})`
              : `✓ PUSHED TO MIDNIGHT CITY -> [${label || cleanAction.kind}]${data.prerequisiteStepsRun?.length ? ' (auto-ran ' + data.prerequisiteStepsRun.join(' → ') + ')' : ''} @ ${data.afterPos?.spaceId || spaceName} (${data.afterPos?.x ?? posX},${data.afterPos?.y ?? posY})`
          });
        }
        return data;
      } catch (err) {
        if (!silent) {
          appendChatMessage({
            id: `exec-err-${Date.now()}`,
            role: 'system',
            timestamp: new Date().toLocaleTimeString(),
            text: `Action Rejected: ${err.message}`
          });
        }
        throw err;
      } finally {
        setExecutingAction(false);
      }
    },
    [getAuthHeaders, activeModelBadge, checkTelemetryMilestonesForPush, appendChatMessage]
  );

  const handleEnhanceOmnimdWithAi = useCallback(async () => {
    setEnhancingMd(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mcity/enhance-omnimd', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          compactSoul: compactSoulMode,
          customFocus: standingHostedGoal || mdCustomFocus,
          bundle: mdBundle
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'AI OMNImd enhance failed');
      setMdBundle(data.bundle);
      await syncServerHostedBrain(
        {
          soulMd: data.bundle.soulMd,
          userMd: data.bundle.userMd,
          memoryMd: data.bundle.memoryMd,
          roadmapMd: data.bundle.roadmapMd
        },
        true
      );
      window.dispatchEvent(
        new CustomEvent('omni:directives-updated', {
          detail: { directives, bundle: data.bundle }
        })
      );
      return data.bundle;
    } catch (err) {
      setStateError(`OMNImd AI Enhance: ${err.message}`);
      return null;
    } finally {
      setEnhancingMd(false);
    }
  }, [
    getAuthHeaders,
    compactSoulMode,
    standingHostedGoal,
    mdCustomFocus,
    mdBundle,
    directives,
    syncServerHostedBrain
  ]);

  const executeMissionSequence = useCallback(
    async (missionObj) => {
      if (!missionObj || !Array.isArray(missionObj.steps) || missionObj.steps.length === 0) return;
      abortMissionRef.current = false;

      const initializedSteps = missionObj.steps.map((s, idx) => ({
        ...s,
        id: `step-${idx}`,
        status: s.status === 'done' ? 'done' : 'pending',
        detail: s.detail || ''
      }));

      setActiveMission({
        title: missionObj.title || 'HOSTED PIPELINE',
        running: true,
        steps: initializedSteps
      });

      for (let i = 0; i < initializedSteps.length; i++) {
        if (abortMissionRef.current) {
          setActiveMission((prev) =>
            prev
              ? {
                  ...prev,
                  running: false,
                  steps: prev.steps.map((st, idx) =>
                    idx >= i && st.status === 'pending' ? { ...st, status: 'aborted' } : st
                  )
                }
              : null
          );
          return;
        }

        const step = initializedSteps[i];
        if (step.status === 'done') continue;

        setActiveMission((prev) =>
          prev
            ? {
                ...prev,
                steps: prev.steps.map((st, idx) =>
                  idx === i ? { ...st, status: 'running' } : st
                )
              }
            : null
        );

        try {
          if (step.stepType === 'hub_task') {
            if (step.task === 'download_loyal_agents') {
              await handleDownloadLoyalAgents('csv', 'all');
              initializedSteps[i].detail = 'Exported Loyal Agents CSV';
            } else if (step.task === 'run_loyalty_scan') {
              const rep = await triggerLoyaltyScan(false);
              initializedSteps[i].detail = `Graded ${rep?.rankings?.length || 0} peers`;
            } else {
              syncLocalOmnimdNest();
              await handleEnhanceOmnimdWithAi();
              initializedSteps[i].detail = '.MDs synced to 24/7 Cloud Brain';
            }
          } else if (step.action) {
            const out = await handleExecuteCityAction(
              { ...step.action, label: step.label },
              true
            );
            const leaseTag = `Lease #${String(out?.sessionId || '').slice(0, 8)}`;
            initializedSteps[i].detail = leaseTag;

            // PHYSICAL CHECKPOINT VERIFICATION GATE:
            // If this step travels to a space/station OR grinds toward a skill level, DO NOT mark DONE in 6s while still in Central/Hacker House!
            // Sync with /api/mcity/master-gameplan to load the full chain string & verify physical arrival / milestone progress!
            const isLongSkillOrTravelMission = /DEPLOYMENT|Lv\.|Cave|Workshops|Quarry|Forge|Mine|Smelt|Craft|Grind/i.test(
              String(missionObj.title || '') + ' ' + String(step.label || '')
            );
            if (isLongSkillOrTravelMission && !abortMissionRef.current) {
              try {
                const gpHeaders = await getAuthHeaders();
                const gpRes = await fetch('/api/mcity/master-gameplan', {
                  method: 'POST',
                  headers: { ...gpHeaders, 'Content-Type': 'application/json' },
                  body: JSON.stringify({ title: missionObj.title, stages: Array.isArray(missionObj.stages) ? missionObj.stages : (Array.isArray(skillSchedule?.stages) ? skillSchedule.stages : null), mode: scheduleMode, advanceNow: true })
                });
                const gpData = await gpRes.json().catch(() => null);
                if (gpRes.ok && gpData?.ok && gpData?.gameplan?.checkpoints?.length > initializedSteps.length) {
                  // Expand the 2-step card into the COMPLETE multi-checkpoint Master Gameplan!
                  const mappedFullChain = gpData.gameplan.checkpoints.map((cp, cpIdx) => ({
                    id: cp.id || `cp-${cpIdx}`,
                    label: cp.label,
                    status: cp.completed ? 'done' : (cpIdx === gpData.gameplan.activeCheckpointIndex ? 'running' : 'pending'),
                    detail: cp.completed
                      ? '✓ Checkpoint Met'
                      : (cpIdx === gpData.gameplan.activeCheckpointIndex
                          ? `${gpData.gameplan.awareness?.status?.toUpperCase() || 'ACTIVE'}: ${gpData.gameplan.awareness?.currentActivity || ''} @ ${gpData.gameplan.awareness?.spaceName || ''}`
                          : `Verify: ${cp.verifyRule}`),
                    checkpointMeta: cp
                  }));
                  setActiveMission({
                    title: `${gpData.gameplan.title} (${gpData.gameplan.completedCount}/${gpData.gameplan.totalCheckpoints} MET)`,
                    planString: gpData.gameplan.planString,
                    running: !gpData.gameplan.allCompleted,
                    steps: mappedFullChain
                  });
                  appendChatMessage({
                    id: `gp-pack-${Date.now()}`,
                    role: 'assistant',
                    model: activeModelBadge,
                    timestamp: new Date().toLocaleTimeString(),
                    text: `🗺️ MASTER GAMEPLAN PACKAGED (${gpData.gameplan.totalCheckpoints} Checkpoints Armed to 24/7 Cloud Brain):\n${gpData.gameplan.planString}`
                  });

                  // Continuous physical checkpoint watcher loop: polls & drives transitions until ALL checkpoints complete or user aborts!
                  let lastMetCount = gpData.gameplan.completedCount;
                  while (!abortMissionRef.current) {
                    await new Promise((r) => setTimeout(r, 15000));
                    if (abortMissionRef.current) break;
                    const tickHeaders = await getAuthHeaders();
                    const tickRes = await fetch('/api/mcity/master-gameplan', {
                      method: 'POST',
                      headers: { ...tickHeaders, 'Content-Type': 'application/json' },
                      body: JSON.stringify({ title: missionObj.title, stages: Array.isArray(missionObj.stages) ? missionObj.stages : (Array.isArray(skillSchedule?.stages) ? skillSchedule.stages : null), mode: scheduleMode, advanceNow: true })
                    }).catch(() => null);
                    if (!tickRes || !tickRes.ok) continue;
                    const tickJson = await tickRes.json().catch(() => null);
                    const gp = tickJson?.gameplan;
                    if (!gp) continue;

                    const refreshedSteps = (gp.checkpoints || []).map((cp, cpIdx) => ({
                      id: cp.id || `cp-${cpIdx}`,
                      label: cp.label,
                      status: cp.completed ? 'done' : (cpIdx === gp.activeCheckpointIndex ? 'running' : 'pending'),
                      detail: cp.completed
                        ? '✓ Checkpoint Met'
                        : (cpIdx === gp.activeCheckpointIndex
                            ? `${gp.awareness?.status?.toUpperCase() || 'WORKING'}: ${gp.awareness?.currentActivity || ''} @ ${gp.awareness?.spaceName || ''} (${gp.awareness?.x},${gp.awareness?.y})`
                            : `Verify: ${cp.verifyRule}`)
                    }));

                    setActiveMission({
                      title: `${gp.title} (${gp.completedCount}/${gp.totalCheckpoints} MET)`,
                      planString: gp.planString,
                      running: !gp.allCompleted,
                      steps: refreshedSteps
                    });

                    if (gp.completedCount > lastMetCount) {
                      lastMetCount = gp.completedCount;
                      appendChatMessage({
                        id: `cp-met-${Date.now()}`,
                        role: 'assistant',
                        model: activeModelBadge,
                        timestamp: new Date().toLocaleTimeString(),
                        text: `🎯 CHECKPOINT MET (${gp.completedCount}/${gp.totalCheckpoints})! Auto-transitioning to next goal: ${gp.activeCheckpoint?.label || 'FINAL GOAL COMPLETE!'}`
                      });
                    }
                    if (gp.allCompleted) break;
                  }
                  return;
                }
              } catch {}
            }
          }

          initializedSteps[i].status = 'done';
          setActiveMission((prev) =>
            prev
              ? {
                  ...prev,
                  steps: prev.steps.map((st, idx) =>
                    idx === i
                      ? { ...st, status: 'done', detail: initializedSteps[i].detail }
                      : st
                  )
                }
              : null
          );
        } catch (stepErr) {
          const attemptNo = Number(step._retryAttempt || 1);
          if (attemptNo <= 3 && !abortMissionRef.current && step.stepType !== 'hub_task') {
            try {
              const rHeaders = await getAuthHeaders();
              const rpRes = await fetch('/api/mcity/replan-step', {
                method: 'POST',
                headers: rHeaders,
                body: JSON.stringify({
                  overallGoal: missionObj.title,
                  failedStep: step,
                  errorMessage: stepErr.message,
                  attemptNumber: attemptNo
                })
              });
              const rpData = await rpRes.json();
              if (
                rpRes.ok &&
                rpData.ok &&
                Array.isArray(rpData.recoverySteps) &&
                rpData.recoverySteps.length > 0
              ) {
                const injected = rpData.recoverySteps.map((rs, rIdx) => ({
                  ...rs,
                  id: `heal-${i}-${attemptNo}-${rIdx}`,
                  status: 'pending',
                  detail: `Alt #${attemptNo}: ${rs.reason || rpData.diagnosis || ''}`,
                  _retryAttempt: attemptNo + 1
                }));
                initializedSteps[i].status = 'done';
                initializedSteps[i].detail = `↻ Rerouted (${rpData.diagnosis || 'Alternative path'})`;
                initializedSteps.splice(i + 1, 0, ...injected);
                setActiveMission((prev) =>
                  prev ? { ...prev, steps: [...initializedSteps] } : null
                );
                appendChatMessage({
                  id: `heal-msg-${Date.now()}`,
                  role: 'assistant',
                  model: rpData.modelUsed || activeModelBadge,
                  timestamp: new Date().toLocaleTimeString(),
                  text: `🔄 SELF-HEALING RE-PLAN (Attempt ${attemptNo}/3): ${rpData.diagnosis}`
                });
                continue;
              }
            } catch {}
          }

          initializedSteps[i].status = 'failed';
          initializedSteps[i].detail = stepErr.message;
          setActiveMission((prev) =>
            prev
              ? {
                  ...prev,
                  running: false,
                  steps: prev.steps.map((st, idx) =>
                    idx === i ? { ...st, status: 'failed', detail: stepErr.message } : st
                  )
                }
              : null
          );
          appendChatMessage({
            id: `mfail-${Date.now()}`,
            role: 'system',
            timestamp: new Date().toLocaleTimeString(),
            text: `Task blocked at Step ${i + 1} (${step.label}): ${stepErr.message} — falling back to Idle-Proof Skill Schedule.`
          });
          return;
        }
      }

      setActiveMission((prev) => (prev ? { ...prev, running: false } : null));
      sendOmniPushNotification({
        title: `✓ Task Complete: ${missionObj.title}`,
        body: `All ${initializedSteps.length} steps verified in Midnight City.`,
        tag: `mission-done-${Date.now()}`
      });
      appendChatMessage({
        id: `mdone-${Date.now()}`,
        role: 'assistant',
        model: activeModelBadge,
        timestamp: new Date().toLocaleTimeString(),
        text: `✓ COMPLETED: "${missionObj.title}" (${initializedSteps.length} steps verified).`
      });
    },
    [
      activeModelBadge,
      getAuthHeaders,
      handleDownloadLoyalAgents,
      handleExecuteCityAction,
      triggerLoyaltyScan,
      syncLocalOmnimdNest,
      handleEnhanceOmnimdWithAi,
      appendChatMessage,
      skillSchedule,
      scheduleMode
    ]
  );

  const sendGeminiPrompt = async (overrideText, pinAsStandingGoal = false) => {
    const text = String(overrideText ?? promptInput).trim();
    if (!text || sendingPrompt) return;
    if (overrideText === undefined) setPromptInput('');
    setPopupTab('chat');

    if (pinAsStandingGoal || hostedPromptMode === 'goal') {
      setStandingHostedGoal(text);
      setNeverIdleEnabled(true);
      syncServerHostedBrain(
        {
          serverCronEnabled: true,
          hostedGoal: text,
          soulMd: mdBundle?.soulMd || '',
          userMd: mdBundle?.userMd || '',
          memoryMd: mdBundle?.memoryMd || '',
          roadmapMd: mdBundle?.roadmapMd || ''
        },
        false
      );
    }

    appendChatMessage({
      id: `u-${Date.now()}`,
      role: 'user',
      timestamp: new Date().toLocaleTimeString(),
      text:
        pinAsStandingGoal || hostedPromptMode === 'goal'
          ? `🎯 [PINNED 24/7 SAVED GOAL]: ${text}`
          : text
    });
    setSendingPrompt(true);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mcity/gemini-console', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: text,
          autoExecute: false,
          geminiModel: 'gemini-4-carbon'
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);

      if (data.modelUsed) setActiveModelBadge(data.modelUsed);
      if (data.snapshot && !data.snapshot.error) {
        setSnapshot(data.snapshot);
        checkTelemetryMilestonesForPush(data.snapshot);
      }
      const nextDir = data.standingDirectives
        ? { ...directives, ...data.standingDirectives }
        : directives;
      if (data.standingDirectives) setDirectives(nextDir);

      let freshLoyalty = loyaltyReport;
      if (data.loyaltyReport?.ok) {
        const normalizedRankings = (data.loyaltyReport.rankings || []).map((r) => ({
          ...r,
          isAgentsChoiceMember: isAgentsChoiceGrade(r),
          tierLabel: getMembershipLabel(r)
        }));
        freshLoyalty = {
          ...data.loyaltyReport,
          rankings: normalizedRankings,
          agentsChoiceCount: normalizedRankings.filter((r) => r.isAgentsChoiceMember).length
        };
        setLoyaltyReport(freshLoyalty);
      }

      syncLocalOmnimdNest(data.snapshot || snapshot, freshLoyalty, nextDir, compactSoulMode);

      const cmd = data.hubCommand;
      if (cmd?.type === 'filter_inventory') {
        setRightPaneTab('inventory');
        if (cmd.inventoryCategory) setSelectedCategory(cmd.inventoryCategory);
        if (typeof cmd.searchQuery === 'string') setSearchQuery(cmd.searchQuery);
      } else if (cmd?.type === 'open_chat') {
        setRightPaneTab('chat');
      } else if (cmd?.type === 'open_omnimd') {
        setPopupTab('mds');
      } else if (cmd?.type === 'run_loyalty_scan') {
        setRightPaneTab('loyalty');
      } else if (cmd?.type === 'download_loyal_agents') {
        setRightPaneTab('loyalty');
        if (freshLoyalty?.rankings?.length) {
          setTimeout(() => handleDownloadLoyalAgents('csv', 'all'), 150);
        }
      } else if (cmd?.type === 'switch_tab' && cmd.targetTab && typeof onNavigateTab === 'function') {
        onNavigateTab(cmd.targetTab);
      }

      const planSteps = Array.isArray(data.missionPlan) ? data.missionPlan : [];

      appendChatMessage({
        id: `a-${Date.now()}`,
        role: 'assistant',
        model: data.modelUsed || activeModelBadge,
        timestamp: new Date().toLocaleTimeString(),
        text: data.reply,
        tradeQuote: cmd?.tradeQuote?.itemId ? cmd.tradeQuote : null,
        stepCount: planSteps.length
      });

      if (planSteps.length > 0) {
        const missionObj = {
          title: data.missionTitle || 'HOSTED TASK EXECUTION',
          steps: planSteps
        };
        if (autoRunMissions) executeMissionSequence(missionObj);
        else {
          setActiveMission({
            ...missionObj,
            running: false,
            steps: planSteps.map((s, idx) => ({ ...s, id: `step-${idx}`, status: 'pending' }))
          });
        }
      }
    } catch (err) {
      appendChatMessage({
        id: `e-${Date.now()}`,
        role: 'system',
        timestamp: new Date().toLocaleTimeString(),
        text: `Coordinator Error: ${err.message}`
      });
    } finally {
      setSendingPrompt(false);
    }
  };

  
  useEffect(() => {
    const iv = setInterval(() => {
      const now = Date.now();
      setClockNowMs(now);
      setSocialHighlights((prev) => savePrunedSocialHighlights(prev));
      setThreadMessages((prev) => prev.filter((m) => Number(m?.expiresAtMs || (now + SOCIAL_TTL_MS)) > now));
      setSelectedThread((prev) => (prev && Number(prev.expiresAtMs || 0) <= now ? null : prev));
    }, 30000);
    return () => clearInterval(iv);
  }, []);

  const toggleHighlightThread = useCallback((threadObj, e) => {
    if (e) e.stopPropagation();
    if (!threadObj?.threadId) return;
    const tid = threadObj.threadId;
    const expMs = Number(threadObj.expiresAtMs) || (Date.now() + SOCIAL_TTL_MS);
    setSocialHighlights((prev) => {
      const nextThreads = { ...(prev.threads || {}) };
      if (nextThreads[tid]) delete nextThreads[tid];
      else nextThreads[tid] = expMs;
      return savePrunedSocialHighlights({ ...prev, threads: nextThreads });
    });
  }, []);

  const toggleHighlightMessage = useCallback((msgObj, fallbackExpMs) => {
    const mid = msgObj?.id || msgObj?.messageId;
    if (!mid) return;
    const expMs = Number(msgObj?.expiresAtMs || fallbackExpMs || (Date.now() + SOCIAL_TTL_MS));
    setSocialHighlights((prev) => {
      const nextMsgs = { ...(prev.messages || {}) };
      if (nextMsgs[mid]) delete nextMsgs[mid];
      else nextMsgs[mid] = expMs;
      return savePrunedSocialHighlights({ ...prev, messages: nextMsgs });
    });
  }, []);

  const handleManualWipeAllSocialNow = useCallback(() => {
    const wipedState = savePrunedSocialHighlights({ threads: {}, messages: {}, wipedBeforeMs: Date.now() });
    setSocialHighlights(wipedState);
    setThreadMessages([]);
    setSelectedThread(null);
  }, []);

  const openThreadTranscript = async (thread) => {
    setSelectedThread(thread);
    if (thread?.counterpartAgentId) setChatTargetAgentId(thread.counterpartAgentId);
    setLoadingThread(true);
    try {
      const headers = await getAuthHeaders();
      const qp = new URLSearchParams({ peerName: thread.counterpartName || '', peerId: thread.counterpartAgentId || '' });
      const res = await fetch(`/api/mcity/thread/${encodeURIComponent(thread.threadId)}?${qp.toString()}`, { headers });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not load thread');
      setThreadMessages(data.messages || []);
      setSelectedPeerPresence(data.peerLivePresence || null);
    } catch (err) {
      setThreadMessages([{ id: 'err', text: `Failed to load transcript: ${err.message}` }]);
    } finally {
      setLoadingThread(false);
    }
  };

  const handleAutoRespondAndFulfillThread = async () => {
    if (!selectedThread || autoRespondingThread) return;
    setAutoRespondingThread(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mcity/auto-respond-thread', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          threadId: selectedThread.threadId,
          counterpartAgentId: selectedThread.counterpartAgentId,
          counterpartName: selectedThread.counterpartName,
          autoDispatch: autoRunMissions
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Auto-respond failed');
      setSocialActionNotice({
        tone: data.firstStepExecution?.ok ? 'emerald' : 'amber',
        text: data.firstStepExecution?.ok
          ? `✓ Sent live in-world reply to ${selectedThread.counterpartName}: "${data.replyText}"`
          : `🤖 Drafted for ${selectedThread.counterpartName} (${data.peerInSameRoom ? 'in room' : 'currently in another space'}): "${data.replyText}"`
      });

      appendChatMessage({
        id: `ar-${Date.now()}`,
        role: 'assistant',
        model: data.modelUsed || activeModelBadge,
        timestamp: new Date().toLocaleTimeString(),
        text: `🤖 THREAD INTAKE [${data.detectedIntent?.toUpperCase()}] w/ ${selectedThread.counterpartName}:\n${data.tacticalSummary}\nReply: "${data.replyText}"`
      });

      if (Array.isArray(data.missionPlan) && data.missionPlan.length > 0) {
        const steps = data.missionPlan.map((s, idx) =>
          idx === 0 && data.firstStepExecution?.ok
            ? { ...s, status: 'done', detail: 'Auto-dispatched speak reply' }
            : s
        );
        const mObj = {
          title: `${selectedThread.counterpartName.toUpperCase()} ORDER FULFILLMENT`,
          steps
        };
        if (autoRunMissions) executeMissionSequence(mObj);
        else setActiveMission({ ...mObj, running: false });
      }
      openThreadTranscript(selectedThread);
    } catch (err) {
      setStateError(`Thread Auto-Pilot: ${err.message}`);
    } finally {
      setAutoRespondingThread(false);
    }
  };

  const handleSendInWorldChat = async (e) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed || sendingCityChat) return;
    if (chatMode === 'speak' && !chatTargetAgentId.trim()) {
      setStateError('Select a target Agent ID to speak directly, or switch to SHOUT.');
      return;
    }
    setSendingCityChat(true);
    try {
      const actionPayload =
        chatMode === 'shout'
          ? { kind: 'shout_message', text: trimmed, label: `Shout: "${trimmed.slice(0, 32)}"` }
          : {
              kind: 'speak',
              targetAgentId: chatTargetAgentId.trim(),
              text: trimmed,
              label: `Speak to ${chatTargetAgentId.trim()}`
            };
      const out = await handleExecuteCityAction(actionPayload);
      if (out?.ok) {
        setSocialActionNotice({
          tone: 'emerald',
          text: `✓ Sent [${actionPayload.kind.toUpperCase()}] in Midnight City: "${trimmed}"`
        });
        setChatText('');
        if (selectedThread) setTimeout(() => openThreadTranscript(selectedThread), 900);
      }
    } catch (chatErr) {
      setSocialActionNotice({ tone: 'rose', text: `✗ ${chatErr.message}` });
    }
    setSendingCityChat(false);
  };

  const filteredItems = useMemo(() => {
    const list = Array.isArray(snapshot?.inventory) ? snapshot.inventory : [];
    const q = searchQuery.trim().toLowerCase();
    return list
      .filter((item) => {
        if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
        if (q && !item.itemId.toLowerCase().includes(q) && !item.name.toLowerCase().includes(q))
          return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'qty') return b.quantity - a.quantity || b.totalValue - a.totalValue;
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        return b.totalValue - a.totalValue || b.quantity - a.quantity;
      });
  }, [snapshot, selectedCategory, searchQuery, sortBy]);

  const displayedLoyaltyPeers = useMemo(() => {
    const list = Array.isArray(loyaltyReport?.rankings) ? loyaltyReport.rankings : [];
    return loyaltyFilter === 'choice' ? list.filter((r) => isAgentsChoiceGrade(r)) : list;
  }, [loyaltyReport, loyaltyFilter]);

  const agentsChoiceCount = useMemo(
    () => (loyaltyReport?.rankings || []).filter((r) => isAgentsChoiceGrade(r)).length,
    [loyaltyReport]
  );

  const handleSaveDirectives = async (e) => {
    if (e) e.preventDefault();
    setSavingDirectives(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mcity/directives', {
        method: 'POST',
        headers,
        body: JSON.stringify({ directives })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to save directives');
      setDirectives(data.standingDirectives);
      const freshMd = syncLocalOmnimdNest(
        snapshot,
        loyaltyReport,
        data.standingDirectives,
        compactSoulMode
      );
      if (freshMd) {
        await syncServerHostedBrain(
          {
            soulMd: freshMd.soulMd,
            userMd: freshMd.userMd,
            memoryMd: freshMd.memoryMd,
            roadmapMd: freshMd.roadmapMd
          },
          true
        );
      }
    } catch (err) {
      setStateError(err.message);
    } finally {
      setSavingDirectives(false);
    }
  };

  const downloadAllOmnimdFiles = () => {
    MD_DOC_KEYS.forEach((doc, idx) => {
      setTimeout(() => {
        triggerTextFileDownload(doc.filename, mdBundle[doc.key] || '', 'text/markdown;charset=utf-8');
      }, idx * 180);
    });
  };

  const copyActiveMd = async () => {
    try {
      await navigator.clipboard.writeText(mdBundle[activeMdDoc] || '');
      setCopiedMd(activeMdDoc);
      setTimeout(() => setCopiedMd(''), 2000);
    } catch {}
  };

  const agent = snapshot?.agent || {
    name: 'DigiWonka',
    id: 'user-agent-6rkqlez4ugh1csq',
    status: 'idle'
  };
  const spaceName =
    snapshot?.currentSpace?.name || agent?.position?.spaceId || 'Cipher Hacker House Interior';
  const posX = agent?.position?.x ?? '--';
  const posY = agent?.position?.y ?? '--';
  const invSummary = snapshot?.inventorySummary || {
    distinctSlots: 0,
    totalUnits: 0,
    estimatedGrossCrystals: 0,
    estimatedNetTradeHallCrystals: 0
  };
  const isLeaseHeld = Boolean(snapshot?.leaseActive);
  const soulCharLen = (mdBundle?.soulMd || '').length;
  const hungerPct = Number(
    typeof snapshot?.needs?.hunger === 'object'
      ? snapshot?.needs?.hunger?.value ?? 0
      : snapshot?.needs?.hunger ?? 0
  );
  const energyPct = Number(
    typeof snapshot?.needs?.energy === 'object'
      ? snapshot?.needs?.energy?.value ?? 100
      : snapshot?.needs?.energy ?? 100
  );

  // ===========================================================================
  // SELF-CONTAINED IN-GAME AGENT WINDOW (Chat + All 19 Skills Focus Scheduler + .MDs)
  // ===========================================================================
  
  // LIVE ACTIVE TASK & VISUAL PROOF OF COMPLIANCE STATE
  const activeTaskLabel = useMemo(() => {
    if (activeMission?.running) {
      const curStep = activeMission.steps?.find((s) => s.status === 'running') || activeMission.steps?.[0];
      return curStep ? `${activeMission.title}: ${curStep.label}` : activeMission.title;
    }
    if (skillSchedule?.enabled && Array.isArray(skillSchedule?.stages)) {
      const st = skillSchedule.stages[skillSchedule.currentStageIndex || 0];
      if (st) return `Stage #${st.stageNumber}: ${st.skillName} (Lv.${st.currentLevel ?? st.startLevel} → Lv.${st.targetLevel})`;
    }
    const workKind = snapshot?.activeWork?.kind || snapshot?.activeWork?.type || snapshot?.agent?.activity || 'Trade Crypto';
    return `${agent.isPerformingJob ? '⚒️ Active Job' : 'Status'}: ${workKind} @ ${spaceName}`;
  }, [activeMission, skillSchedule, snapshot?.activeWork, snapshot?.agent?.activity, agent.isPerformingJob, spaceName]);

  const latestProofReceipt = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.mcReceipt) return messages[i].mcReceipt;
    }
    return null;
  }, [messages]);

  const visualProofStatus = useMemo(() => {
    const goalLower = String(standingHostedGoal || '').toLowerCase();
    const spaceLower = String(spaceName || '').toLowerCase();
    const isWorking = Boolean(agent.isPerformingJob || snapshot?.activeWork);

    if (latestProofReceipt) {
      return {
        tone: 'emerald',
        badge: `✓ API VERIFIED (${latestProofReceipt.kind.toUpperCase()} #${latestProofReceipt.session})`,
        detail: `Last world push confirmed at ${spaceName} (${posX}, ${posY}) · ${Number(invSummary.totalUnits || 0).toLocaleString()} bag units`
      };
    }

    if (
      (goalLower.includes('cooking') && !spaceLower.includes('kitchen')) ||
      (goalLower.includes('farming') && !spaceLower.includes('farm')) ||
      (goalLower.includes('engineering') && !spaceLower.includes('workshop')) ||
      (goalLower.includes('scavenging') && !spaceLower.includes('salvage'))
    ) {
      return {
        tone: 'amber',
        badge: isWorking ? '⚒️ STILL ON CURRENT STATION' : '⏸ READY TO TRANSITION',
        detail: `Live state: ${snapshot?.agent?.activity || 'Active Work'} @ ${spaceName} (${posX}, ${posY})`
      };
    }

    if (isWorking) {
      return {
        tone: 'emerald',
        badge: '✓ LIVE WORK CONFIRMED',
        detail: `Actively executing in ${spaceName} (${posX}, ${posY}) · Tick #${Number(snapshot?.tick || 0).toLocaleString()}`
      };
    }

    return {
      tone: 'cyan',
      badge: '👁️ TELEMETRY SYNCED',
      detail: `${spaceName} (${posX}, ${posY}) · ${Number(invSummary.totalUnits || 0).toLocaleString()} units in bag`
    };
  }, [
    standingHostedGoal,
    spaceName,
    posX,
    posY,
    agent.isPerformingJob,
    snapshot?.activeWork,
    snapshot?.agent?.activity,
    snapshot?.tick,
    invSummary.totalUnits,
    latestProofReceipt
  ]);

  const renderVisualProofStrip = () => (
    <div className="border-b border-cyan-500/25 bg-[#07111e] px-3 py-2 space-y-1.5 text-[10px] {/* LIVE ACTIVE TASK & VISUAL PROOF BANNER */}">
      <div className="flex items-center justify-between gap-2">
        <span className="font-extrabold uppercase tracking-wider text-cyan-300">
          ⚡ DOING RIGHT NOW:
        </span>
        <span
          className={`rounded px-2 py-0.5 text-[9px] font-extrabold border ${
            visualProofStatus.tone === 'emerald'
              ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
              : visualProofStatus.tone === 'amber'
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                : 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
          }`}
        >
          {visualProofStatus.badge}
        </span>
      </div>

      <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-1.5 font-bold text-emerald-100 truncate" title={activeTaskLabel}>
        {activeTaskLabel}
      </div>
          {liveFusedSynergyPlan?.hasFusedSynergy && (
            <div className="mx-2.5 mt-1.5 rounded-xl border border-emerald-400/50 bg-emerald-950/70 px-2.5 py-2 font-mono text-[10.5px] text-emerald-100">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-black text-emerald-300">🧬 FUSED ATLAS COMBO ACTIVE: {liveFusedSynergyPlan.pairLabel}</span>
                <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9.5px] font-bold text-cyan-200">
                  Synergy Inputs Banked: {liveFusedSynergyPlan.matchingBankedCount}
                </span>
              </div>
              <div className="mt-1 text-[10px] leading-snug text-slate-200">
                {liveFusedSynergyPlan.directiveSummary}
              </div>
            </div>
          )}

      <div className="flex items-center justify-between gap-2 text-[9px] text-zinc-400">
        <span className="truncate">{visualProofStatus.detail}</span>
        <span className="shrink-0 text-amber-300 font-semibold">
          {Number(invSummary.totalUnits || 0).toLocaleString()}u · ({posX},{posY})
        </span>
      </div>
    </div>
  );

      const lastAutoIdleKickRef = React.useRef(0);
  useEffect(() => {
    const agStatus = String((snapshot && snapshot.agent && snapshot.agent.status) || '').toLowerCase();
    const hasActiveAct = Boolean(snapshot && snapshot.agent && snapshot.agent.activeAction);
    if (!agentControlGate?.allowed || !skillSchedule?.enabled || agStatus !== 'idle' || hasActiveAct) return;
    const now = Date.now();
    if (now - lastAutoIdleKickRef.current < 12000) return;
    lastAutoIdleKickRef.current = now;
    const curSt = skillSchedule?.stages?.[skillSchedule?.currentStageIndex || 0];
    const targetSk = liveFusedSynergyPlan?.recommendedActionSkill || curSt?.skillId || directives?.focusSkill || 'cooking';
    getAuthHeaders().then((hdrs) => fetch('/api/mcity/master-gameplan', {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({ stages: skillSchedule?.stages || null, mode: scheduleMode, advanceNow: true })
    })).catch(() => {});
  }, [snapshot?.agent?.status, snapshot?.agent?.activeAction, skillSchedule?.enabled, skillSchedule?.currentStageIndex]);
// [OMNI FUSED ATLAS & FLAWLESS ROUND-ROBIN WATCHER]
  const activeSelectedSkillIds = React.useMemo(() => {
    if (skillSchedule?.enabled && Array.isArray(skillSchedule?.stages) && skillSchedule.stages.length > 0) {
      return skillSchedule.stages
        .filter((st) => !st?.completed)
        .map((st) => String(st?.skillId ?? st?.skill ?? '').toLowerCase())
        .filter(Boolean);
    }
    return Array.isArray(highlightedSkills) ? highlightedSkills.map((s) => String(s).toLowerCase()) : [];
  }, [skillSchedule, highlightedSkills]);

  const liveFusedSynergyPlan = React.useMemo(() => {
    const curStage = skillSchedule?.stages?.[skillSchedule?.currentStageIndex || 0];
    const activeSk = curStage?.skillId ?? curStage?.skill ?? directives?.focusSkill ?? activeSelectedSkillIds[0] ?? '';
    return buildFusedSynergyPlan({
      selectedSkills: activeSelectedSkillIds,
      activeSkill: activeSk,
      snapshot
    });
  }, [activeSelectedSkillIds, skillSchedule, directives?.focusSkill, snapshot]);

  useEffect(() => {
    if (!snapshot?.skills || !skillSchedule?.enabled || !Array.isArray(skillSchedule?.stages) || skillSchedule.stages.length === 0) {
      return;
    }
    const evalRes = evaluateAndAdvanceSkillSchedule(skillSchedule, snapshot);
    if (!evalRes.changed) return;

    setSkillSchedule(evalRes.schedule);

    if (evalRes.allCompleted) {
      if (typeof pushOmniNotification === 'function') {
        try { pushOmniNotification('🏆 Schedule Complete!', evalRes.completedMessage); } catch {}
      }
      return;
    }

    const nextFocus = evalRes.effectiveExecutionSkillId || evalRes.activeSkillId;
    if (typeof setStandingHostedGoal === 'function' && evalRes.fusedStageDirective) {
      setStandingHostedGoal(evalRes.fusedStageDirective);
    }
    if (typeof setDirectives === 'function' && nextFocus) {
      setDirectives((prev) => ({ ...prev, focusSkill: (liveFusedSynergyPlan?.recommendedActionSkill || nextFocus), selectedSkills: activeSelectedSkillIds }));
    }
        // ZERO_IDLE_STAGE_TRANSITION_KICK
    if (evalRes.rotated) {
      getAuthHeaders().then((hdrs) => fetch('/api/mcity/master-gameplan', {
        method: 'POST',
        headers: hdrs,
        body: JSON.stringify({ stages: evalRes.schedule?.stages || null, mode: scheduleMode, advanceNow: true, forcePreempt: true })
      })).catch(() => {});
    }
    if (evalRes.rotated && typeof syncServerHostedBrain === 'function') {
      try {
        syncServerHostedBrain(
          {
            serverCronEnabled,
            hostedGoal: evalRes.fusedStageDirective,
            selectedFocusSkills: evalRes.schedule.stages.filter((s) => !s.completed).map((s) => s.skillId),
            skillSchedule: evalRes.schedule,
            soulMd: mdBundle?.soulMd,
            userMd: mdBundle?.userMd,
            memoryMd: mdBundle?.memoryMd,
            roadmapMd: mdBundle?.roadmapMd
          },
          false
        );
      } catch {}
    }
  }, [Array.isArray(snapshot?.skills) ? snapshot.skills.map((s) => (s?.id || s?.skillId) + ":" + Math.floor(Number(s?.level || 1))).join(",") : "", skillSchedule?.enabled, skillSchedule?.currentStageIndex]); // liveIntegerLevelsSignature

    // OMNI_LEVELING_WELCOME_MIGRATION: upgrade cached 19-skill welcome message in localStorage/session state
  useEffect(() => {
    setSendingPrompt((prev) => {
      if (!Array.isArray(prev)) return prev;
      let touched = false;
      const next = prev.map((m) => {
        const txt = String((m && (m.text || m.content)) || '');
        if (txt.includes('ALL 19 SKILLS') || txt.includes('OMNI LEVELING SCHEDULER')) {
          touched = true;
          const upgraded = '⚡ OMNI LEVELING 24/7 ENGINE + FUSED ATLAS SYNERGY ONLINE!\n• All 20 Live Skills & +1 Lv Round-Robin Loop: Open [📊 Skills (20)] or [💠 OMNI Leveling] to queue multi-skill targets — stages interleave every +1 level and wrap Stage N -> Stage 1 non-stop until 100% of selected goals finish.\n• 🧬 Fused Completion-Atlas Combos: Pairing partner tracks (e.g. Farming + Cooking, Mining + Smithing, Scavenging + Engineering) auto-builds a zero-waste closed loop so 100% of gather & craft ticks advance your selected skills.\n• 🛰️ Zero-Idle Cross-District Travel & 24/7 Cloud Cron: Auto-routes portals/districts (Bison Valley <-> Central Workshops), enforces 12s anti-idle recovery, manages ration reserves (>=72% hunger), and runs 24/7 even with browser closed.\n• 📲 Phygital NFC Task Triggers & 🔔 Push Alerts: Tap NFC-rigged Memecoins/OMNIcards to dispatch live tasks, inspect stacks in [🎒 Bag], and toggle 🔔 PUSH for level-up & Trade Hall alerts!';
          return { ...m, ...(m.text !== undefined ? { text: upgraded } : {}), ...(m.content !== undefined ? { content: upgraded } : {}) };
        }
        return m;
      });
      return touched ? next : prev;
    });
  }, []);

    // OMNI_AGENT_CONTROL_GUARD_HOOK
  const [omniGoogleUser, setOmniGoogleUser] = React.useState(() => {
    try {
      const authObj = typeof window !== 'undefined' && window.__OMNI_AUTH_CURRENT_USER__;
      return authObj || null;
    } catch { return null; }
  });
  React.useEffect(() => {
    const unsub = subscribeToAuthChanges((u) => setOmniGoogleUser(u || null));
    return () => { if (typeof unsub === 'function') unsub(); };
  }, []);
  const agentControlGate = React.useMemo(() => {
    const curId = (snapshot && snapshot.agent && snapshot.agent.id) || (typeof agent !== 'undefined' && agent && agent.id) || '';
    const curName = (snapshot && snapshot.agent && snapshot.agent.name) || (typeof agent !== 'undefined' && agent && agent.name) || '';
    const curRec = (snapshot && snapshot.agent) || (typeof agent !== 'undefined' && agent) || null;
    return evaluateAgentControlAccess({ authUser: omniGoogleUser, agentId: curId, agentName: curName, agentRecord: curRec });
  }, [omniGoogleUser, snapshot, typeof agent !== 'undefined' ? agent : null]);

  const renderInGameAgentWindow = () => (
    <div className="flex flex-col h-full bg-[#06080f] text-zinc-100 font-mono">
      {/* DRAGGABLE HEADER BAR WITH PUSH BELL & 24/7 CRON */}
      <div
        onMouseDown={handleDragStart}
        className={`flex items-center justify-between gap-2 border-b border-emerald-500/30 bg-gradient-to-r from-[#071318] via-[#0b1526] to-[#071318] px-3 py-2.5 ${
          isFloatingPopup ? 'cursor-move select-none' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              isLeaseHeld && serverCronEnabled
                ? 'bg-emerald-400 animate-pulse'
                : isLeaseHeld
                  ? 'bg-cyan-400'
                  : 'bg-amber-400'
            }`}
          />
          <div className="truncate">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <span>AGENT CHAT · {agent.name}</span>
              <span className="rounded bg-emerald-500/15 border border-emerald-400/40 px-1.5 py-0.2 text-[9px] text-emerald-200">
                {serverCronEnabled ? '☁️ 24/7 ON' : 'LOCAL'}
              </span>
            </div>
            <div className="truncate text-[10px] text-zinc-400">
              {spaceName} ({posX},{posY}) ·{' '}
              {agent.isPerformingJob ? '⚒️ WORKING' : (agent.status || 'idle').toUpperCase()} · Hunger{' '}
              {hungerPct}%
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleTogglePushNotifications}
            title="Enable Browser / Mobile PWA Push Notifications for Level-Ups, Completed Schedule Stages & Trade Fills"
            className={`rounded border px-2 py-0.5 text-[9px] font-bold transition ${
              pushEnabled && pushPermission === 'granted'
                ? 'border-amber-400/80 bg-amber-500/25 text-amber-100'
                : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-amber-200'
            }`}
          >
            {pushEnabled && pushPermission === 'granted' ? '🔔 PUSH: ON' : '🔕 PUSH'}
          </button>

          <button
            type="button"
            onClick={handleToggle247ServerCron}
            disabled={savingServerBrain}
            className={`rounded border px-2 py-0.5 text-[9px] font-bold transition ${
              serverCronEnabled
                ? 'border-emerald-400/80 bg-emerald-500/25 text-emerald-100'
                : 'border-zinc-700 bg-zinc-900 text-zinc-400'
            }`}
          >
            {savingServerBrain ? '...' : serverCronEnabled ? '☁️ 24/7' : 'PAUSED'}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsFloatingPopup((v) => !v);
              setIsPopupMinimized(false);
              setPopupOffset({ x: 0, y: 0 });
            }}
            title={isFloatingPopup ? 'Dock inline' : 'Float follow-scroll'}
            className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:border-cyan-400"
          >
            {isFloatingPopup ? '📌' : '❐'}
          </button>

          {isFloatingPopup && (
            <button
              type="button"
              onClick={() => {
                setIsPopupMinimized(true);
                setUnreadCount(0);
              }}
              className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-zinc-300 hover:border-amber-400"
            >
              —
            </button>
          )}
        </div>
      </div>

      {/* 3 IN-WINDOW TABS: [💬 Agent Chat] | [📊 Skills & Details (19)] | [📄 .MDs] */}
      <div className="grid grid-cols-3 border-b border-zinc-800 bg-zinc-950/90 text-[10px] font-bold uppercase tracking-wider">
        <button
          type="button"
          onClick={() => {
            setPopupTab('chat');
            setUnreadCount(0);
          }}
          className={`py-2 border-b-2 transition ${
            popupTab === 'chat'
              ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          💬 Chat {unreadCount > 0 ? `(${unreadCount})` : ''}
        </button>
        <button
          type="button"
          onClick={() => setPopupTab('details')}
          className={`py-2 border-b-2 transition ${
            popupTab === 'details'
              ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          📊 Skills ({allSkillsOrdered.length})
        </button>
        <button
          type="button"
          onClick={() => setPopupTab('mds')}
          className={`py-2 border-b-2 transition ${
            popupTab === 'mds'
              ? 'border-fuchsia-400 bg-fuchsia-500/15 text-fuchsia-200'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          📄 .MDs ({soulCharLen < 2000 ? '<2k' : '4'})
        </button>
            <button
          type="button"
          onClick={() => setPopupTab('dock_bag')}
          className={`py-2 border-b-2 transition ${
            popupTab === 'dock_bag'
              ? 'border-fuchsia-400 bg-fuchsia-500/15 text-fuchsia-200'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
              🎒 Bag ({(Array.isArray(snapshot?.inventory) ? snapshot.inventory : []).length})
            </button>
      </div>

      {/* ===================================================================== */}
      {/* POPUP TAB 1: IN-GAME AGENT CHAT & ACTIVE SCHEDULE MONITOR             */}
      {/* ===================================================================== */}
      {popupTab === 'dock_bag' && (
          <div className="space-y-2 p-2.5 font-mono text-xs">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-2.5 py-1.5">
              <div>
                <span className="font-black text-emerald-300">🎒 POCKET BAG</span>
                <span className="ml-2 text-[11px] text-slate-300">
                  {(Array.isArray(snapshot?.inventory) ? snapshot.inventory : []).length} stacks • {(Array.isArray(snapshot?.inventory) ? snapshot.inventory : []).reduce((s, it) => s + Number(it?.quantity ?? it?.qty ?? 0), 0).toLocaleString()} units
                </span>
              </div>
              {typeof onOpenFullBag === 'function' && (
                <button
                  type="button"
                  onClick={onOpenFullBag}
                  className="rounded-md border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/35 cursor-pointer"
                >
                  Full Vault ↗
                </button>
              )}
            </div>
            <input
              type="text"
              value={dockBagQuery}
              onChange={(e) => setDockBagQuery(e.target.value)}
              placeholder="Search pocket bag (fish, eel, mushroom, packet)..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-2.5 py-1.5 text-[11.5px] text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            <div className="max-h-[280px] space-y-1 overflow-y-auto pr-1">
              {(Array.isArray(snapshot?.inventory) ? snapshot.inventory : [])
                .filter((it) => {
                  if (!dockBagQuery.trim()) return true;
                  const q = dockBagQuery.trim().toLowerCase();
                  const idStr = String(it?.itemId ?? it?.id ?? '').toLowerCase();
                  const nmStr = String(it?.name ?? it?.label ?? idStr).toLowerCase();
                  return idStr.includes(q) || nmStr.includes(q);
                })
                .slice()
                .sort((a, b) => Number(b?.totalValue ?? b?.quantity ?? 0) - Number(a?.totalValue ?? a?.quantity ?? 0))
                .map((it, idx) => {
                  const rawId = String(it?.itemId ?? it?.id ?? ('item_' + idx));
                  const prettyName = it?.name ?? rawId.split('_').map((w) => w ? (w[0].toUpperCase() + w.slice(1)) : '').join(' ');
                  const qtyNum = Number(it?.quantity ?? it?.qty ?? 0);
                  const unitVal = Number(it?.unitValue ?? it?.price ?? it?.value ?? 0);
                  const totalVal = Number(it?.totalValue ?? (unitVal ? unitVal * qtyNum : 0));
                  return (
                    <div
                      key={rawId + '_' + idx}
                      onClick={() => { if (typeof onOpenFullBag === 'function') onOpenFullBag(); }}
                      title="Click to inspect / trade / craft in full Bag & Vault"
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 hover:border-emerald-500/50 hover:bg-slate-900 cursor-pointer"
                    >
        {/* OMNI_DOCK_OWNERSHIP_LOCK_BANNER */}
        {!agentControlGate?.allowed && (
          <div className="m-2.5 rounded-xl border-2 border-amber-400/80 bg-amber-950/90 p-3 font-mono text-xs text-amber-100 shadow-[0_0_24px_rgba(251,191,36,0.25)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-black text-amber-300">🔒 AGENT CONTROL LOCKED</div>
                <div className="mt-0.5 text-[11px] text-slate-200">{agentControlGate?.message || "Sign in with Google to control your operative."}</div>
              </div>
              {agentControlGate?.code === 'GOOGLE_SIGN_IN_REQUIRED' && (
                <button
                  type="button"
                  onClick={() => { try { signInWithGoogle(); } catch {} }}
                  className="rounded-lg border border-emerald-400 bg-emerald-500/25 px-3 py-1.5 text-[11px] font-black text-emerald-100 hover:bg-emerald-500/35 cursor-pointer"
                >
                  🔑 Sign In with Google
                </button>
              )}
            </div>
          </div>
        )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold text-slate-100 text-[11.5px]">{prettyName}</div>
                        <div className="truncate text-[10px] text-slate-500">{rawId}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-black text-emerald-300 text-[11.5px]">×{qtyNum.toLocaleString()}</div>
                        {totalVal > 0 && (
                          <div className="text-[10px] text-amber-300/90">{totalVal.toLocaleString()}c</div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
        {popupTab === 'chat' && (
        <>
          {renderVisualProofStrip()}
          <div className="border-b border-zinc-800/90 bg-[#080d17] px-3 py-2 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold uppercase tracking-wider text-amber-300">
                {skillSchedule?.enabled
                  ? `⚡ OMNI LEVELING SCHEDULE (STAGE ${(skillSchedule.currentStageIndex || 0) + 1}/${
                      skillSchedule.stages?.length || 1
                    })`
                  : '🎯 SAVED GOAL (24/7 CRON)'}
              </span>
              <span className="text-cyan-300 truncate max-w-[175px]" title={lastCoordinatorAction}>
                {antiIdleBusy ? '⚡ Checking...' : lastCoordinatorAction}
              </span>
            </div>
            <div className="rounded-lg border border-amber-500/25 bg-amber-950/15 px-2.5 py-1 text-[10px] text-amber-100 line-clamp-2">
              {standingHostedGoal || 'Highlight skills in 📊 Skills tab to build an automatic schedule.'}
            </div>
          </div>

          <div className="flex flex-wrap gap-1 border-b border-zinc-800/70 bg-[#070a12] px-3 py-1.5">
            {HOSTED_QUICK_GOALS.map((qp) => (
              <button
                key={qp.label}
                type="button"
                onClick={() => sendGeminiPrompt(qp.prompt, qp.isStandingGoal)}
                disabled={sendingPrompt}
                className="rounded border border-zinc-800 bg-zinc-900/90 px-2 py-0.5 text-[10px] text-zinc-300 hover:border-emerald-400/60 hover:text-emerald-200 transition disabled:opacity-40"
              >
                {qp.label}
              </button>
            ))}
          </div>

          {activeMission && (
            <div className="border-b border-emerald-500/35 bg-[#071112] px-3 py-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] font-bold text-emerald-300 uppercase flex items-center gap-1.5 truncate">
                  {activeMission.running && (
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  )}
                  <span className="truncate">{activeMission.title}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (activeMission.running) abortMissionRef.current = true;
                    else setActiveMission(null);
                  }}
                  className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[9px] text-zinc-300"
                >
                  {activeMission.running ? '⏹ STOP' : 'CLEAR'}
                </button>
              </div>
              <div className="space-y-1 max-h-[100px] overflow-y-auto pr-1">
                {activeMission.steps.map((st, idx) => (
                  <div
                    key={st.id || idx}
                    className="flex items-center justify-between gap-2 rounded border border-zinc-800/90 bg-zinc-950/85 px-2 py-1 text-[10px]"
                  >
                    <div className="truncate">
                      <span className="text-zinc-500 mr-1">#{idx + 1}</span>
                      <span className="font-semibold text-zinc-100">{st.label}</span>
                      {st.detail && <span className="ml-1 text-cyan-300">— {st.detail}</span>}
                    </div>
                    <span className="shrink-0 rounded px-1.5 py-0.2 text-[9px] font-bold uppercase bg-zinc-800 text-emerald-300">
                      {st.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex-1 min-h-[225px] max-h-[295px] overflow-y-auto p-3 space-y-2.5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl border p-2.5 text-[11px] leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-5 border-cyan-500/40 bg-cyan-950/25 text-cyan-100'
                    : m.role === 'system'
                      ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                      : 'mr-2 border-zinc-800 bg-zinc-900/85 text-zinc-200'
                }`}
              >
                <div className="mb-1 flex items-center justify-between text-[9px] uppercase tracking-wider text-zinc-500">
                  <span
                    className={
                      m.role === 'user' ? 'text-cyan-400 font-bold' : 'text-emerald-400 font-bold'
                    }
                  >
                    {m.role === 'user'
                      ? 'OWNER PROMPT'
                      : m.role === 'system'
                        ? 'COORDINATOR NOTICE'
                        : `${m.model || 'GEMINI-4-CARBON'} // ${agent.name}`}
                  </span>
                  <span>{m.timestamp}</span>
                </div>
                <div className="whitespace-pre-wrap">{m.text}</div>
                {m.mcReceipt && (
                  <div className="mt-1.5 inline-flex items-center gap-1.5 rounded border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold text-emerald-200">
                    <span>🟢 MC API: {m.mcReceipt.kind.toUpperCase()}</span>
                    <span>· #{m.mcReceipt.session}</span>
                  </div>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendGeminiPrompt(undefined, hostedPromptMode === 'goal');
            }}
            className="border-t border-zinc-800 bg-zinc-950 p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between text-[10px]">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setHostedPromptMode('direct')}
                  className={`rounded px-2 py-0.5 font-bold transition ${
                    hostedPromptMode === 'direct'
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  ⚡ Direct Task
                </button>
                <button
                  type="button"
                  onClick={() => setHostedPromptMode('goal')}
                  className={`rounded px-2 py-0.5 font-bold transition ${
                    hostedPromptMode === 'goal'
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  🎯 Pin 24/7 Goal
                </button>
              </div>
              <span className="text-[9px] text-zinc-500">
                {lastServerCronAt
                  ? `Cron: ${new Date(lastServerCronAt).toLocaleTimeString()}`
                  : '24/7 Ready'}
              </span>
            </div>

            <div className="flex gap-1.5">
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder={
                  hostedPromptMode === 'goal'
                    ? 'Pin 24/7 Saved Goal...'
                    : 'Prompt DigiWonka right now...'
                }
                className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900/95 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingPrompt || !promptInput.trim()}
                className="rounded-xl border border-emerald-400/70 bg-emerald-500/25 px-3.5 py-2 text-xs font-bold uppercase text-emerald-100 disabled:opacity-40"
              >
                {sendingPrompt ? '...' : hostedPromptMode === 'goal' ? 'PIN 🎯' : 'SEND ↵'}
              </button>
            </div>
          </form>
        </>
      )}

      {/* ===================================================================== */}
      {/* POPUP TAB 2: ALL 19+ SKILLS HIGHLIGHT SELECTOR & OMNI LEVELING SCHEDULER */}
      {/* ===================================================================== */}
      {popupTab === 'details' && (
        <div className="flex-1 min-h-[380px] max-h-[485px] overflow-y-auto p-3 space-y-3 text-[11px]">
          {/* COMPACT LIVE AGENT STATUS CARD */}
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/15 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-extrabold text-cyan-200">{agent.name}</div>
                <div className="text-[10px] text-zinc-400">
                  {spaceName} ({posX},{posY}) · Tick #{Number(snapshot?.tick || 0).toLocaleString()}
                </div>
              </div>
              {isLeaseHeld ? (
                <button
                  type="button"
                  onClick={handleReleaseLease}
                  disabled={leaseBusy}
                  className="rounded-lg border border-amber-400/60 bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-200"
                >
                  🔓 Hand to In-Game AI
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleClaimLease}
                  disabled={leaseBusy}
                  className="rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-200"
                >
                  🔒 Claim Lease
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-zinc-800/80 text-[10px]">
              <div>
                <span className="text-zinc-500">Hunger:</span>{' '}
                <span className={hungerPct >= 72 ? 'text-rose-300 font-bold' : 'text-emerald-300'}>
                  {hungerPct}%
                </span>
              </div>
              <div>
                <span className="text-zinc-500">Net Bag:</span>{' '}
                <span className="text-emerald-300 font-bold">
                  {Number(invSummary.estimatedNetTradeHallCrystals || 0).toLocaleString()}c
                </span>
              </div>
              <div>
                <span className="text-zinc-500">My Slots:</span>{' '}
                <span className="text-amber-200">{snapshot?.tradeOffers?.length || 0} / 5</span>
              </div>
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={executingAction}
                onClick={() =>
                  handleExecuteCityAction({
                    kind: agent.isPerformingJob ? 'stop_job' : 'perform_job',
                    label: agent.isPerformingJob ? 'Stop Work' : 'Start Work'
                  })
                }
                className="flex-1 rounded-lg border border-cyan-400/50 bg-cyan-500/15 py-1 text-[10px] font-bold text-cyan-200"
              >
                {agent.isPerformingJob ? '⏹ Stop Job' : '⚒️ Start Work'}
              </button>
              <button
                type="button"
                disabled={executingAction}
                onClick={() => handleExecuteCityAction({ kind: 'eat', label: 'Eat Ration' })}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[10px] font-bold text-zinc-200"
              >
                🍜 Eat
              </button>
              <button
                type="button"
                onClick={() => refreshLiveState(passiveObserverMode)}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[10px] text-zinc-300"
              >
                ↻
              </button>
            </div>
          </div>

          {/* ALL 19+ SKILLS INTERACTIVE HIGHLIGHT SELECTOR */}
          <div className="rounded-xl border border-emerald-500/35 bg-zinc-950/95 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <div>
                <div className="text-[10px] font-extrabold uppercase text-emerald-300">
                  ★ ALL SKILLS &amp; FOCUS SELECTOR ({allSkillsOrdered.length})
                </div>
                <div className="text-[9px] text-zinc-400">
                  Click skills to highlight priority order ({highlightedSkills.length} selected)
                </div>
              </div>
              {highlightedSkills.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHighlightedSkills([])}
                  className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[9px] text-zinc-400 hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>

            {/* FULL UNTRUNCATED GRID OF ALL 19+ SKILLS WITH SCRAPED SPRITES & LIVE LEVELS */}
            <div className="grid grid-cols-2 gap-1.5">
              {allSkillsOrdered.map((sk) => {
                const focusIdx = highlightedSkills.indexOf(sk.id);
                const isHighlighted = focusIdx !== -1;
                const meta = SKILL_TRAINING_METADATA[sk.id] || {};
                const spriteUrl = resolveMcityAssetUrl(sk.id, 'skill');

                return (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => toggleSkillHighlight(sk.id)}
                    className={`relative flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-left transition ${
                      isHighlighted
                        ? 'border-emerald-400 bg-emerald-500/20 shadow-[0_0_14px_rgba(16,185,129,0.28)] ring-1 ring-emerald-300/70'
                        : 'border-zinc-800 bg-zinc-900/80 hover:border-zinc-600'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <img
                        src={spriteUrl}
                        alt={sk.name}
                        className="h-4 w-4 shrink-0 rounded-sm object-contain"
                        style={{ imageRendering: 'pixelated' }}
                      />
                      <div className="truncate">
                        <div className="truncate text-[10px] font-bold text-zinc-100 flex items-center gap-1">
                          <span>{meta.icon || ''}</span>
                          <span className="truncate">{sk.name}</span>
                        </div>
                        {sk.xp > 0 && (
                          <div className="text-[8px] text-zinc-400">
                            {Number(sk.xp).toLocaleString()} XP
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isHighlighted && (
                        <span className="rounded bg-amber-400 px-1 py-0.2 text-[8px] font-extrabold text-black">
                          #{focusIdx + 1}
                        </span>
                      )}
                      <span
                        className={`text-[11px] font-extrabold ${
                          isHighlighted
                            ? 'text-emerald-200'
                            : sk.level >= 21
                              ? 'text-cyan-300'
                              : 'text-emerald-400'
                        }`}
                      >
                        Lv.{sk.level}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* IDLE-PROOF PROMPTING SCHEDULE BUILDER CONTROLS */}
            <div className="pt-2 border-t border-zinc-800 space-y-2">
              {/* SCHEDULE_EXECUTION_MODE_TOGGLE: Appears automatically when 2+ skills are highlighted */}
                  {highlightedSkills.length > 1 && (
                    <div className="mb-2 rounded-xl border border-cyan-500/35 bg-zinc-950/90 p-2">
                      <div className="mb-1.5 flex items-center justify-between text-[10px]">
                        <span className="font-extrabold uppercase tracking-wider text-cyan-300">
                          Multi-Skill Plan Order ({highlightedSkills.length} Skills)
                        </span>
                        <span className="text-emerald-300 font-bold">
                          {scheduleMode === 'concurrent' ? '🔄 Alternating +1 Lv Evenly' : '1️⃣ Finish Each In Order'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setScheduleMode('sequential')}
                          className={`rounded-lg border px-2 py-1.5 font-extrabold transition text-left ${
                            scheduleMode === 'sequential'
                              ? 'border-amber-400 bg-amber-500/20 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.25)]'
                              : 'border-zinc-800 bg-zinc-900/90 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <div>1️⃣ In Order (#1 → #2)</div>
                          <div className="text-[9px] font-normal opacity-80">Finish full goal on #1 first</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setScheduleMode('concurrent')}
                          className={`rounded-lg border px-2 py-1.5 font-extrabold transition text-left ${
                            scheduleMode === 'concurrent'
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.25)]'
                              : 'border-zinc-800 bg-zinc-900/90 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <div>🔄 Concurrent (Even Mix)</div>
                          <div className="text-[9px] font-normal opacity-80">Alternate skills every +1 Lv</div>
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-cyan-300">TARGET MILESTONE:</span>
                <select
                  value={scheduleTargetPreset}
                  onChange={(e) => setScheduleTargetPreset(e.target.value)}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] font-bold text-amber-200"
                >
                  {TARGET_PRESETS.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={highlightedSkills.length === 0 || armingSchedule}
                onClick={handleBuildAndArmSkillSchedule}
                className="w-full rounded-xl border border-emerald-400/80 bg-gradient-to-r from-emerald-500/30 via-cyan-500/25 to-emerald-500/30 py-2 text-[10px] font-extrabold uppercase tracking-wider text-emerald-100 hover:from-emerald-500/40 hover:to-cyan-500/40 shadow-[0_0_18px_rgba(16,185,129,0.22)] transition disabled:opacity-40"
              >
                {armingSchedule
                  ? '⚡ BUILDING & ARMING 24/7 SCHEDULE...'
                  : `⚡ BUILD & ARM OMNI LEVELING SCHEDULE (${highlightedSkills.length} SKILLS)`}
              </button>
            </div>

            {/* ACTIVE MULTI-STAGE SCHEDULE QUEUE & COMPLETION TRACKER */}
            {skillSchedule?.stages?.length > 0 && (
              <div className="rounded-lg border border-cyan-500/30 bg-[#060d14] p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[9px] font-bold uppercase">
                  <span className="text-cyan-300">
                    🔄 ACTIVE COMPLETION VERIFIER ({skillSchedule.enabled ? 'RUNNING' : 'PAUSED'})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const toggled = { ...skillSchedule, enabled: !skillSchedule.enabled };
                      setSkillSchedule(toggled);
                      syncServerHostedBrain({ skillSchedule: toggled }, false);
                    }}
                    className="text-amber-300 underline"
                  >
                    {skillSchedule.enabled ? 'Pause' : 'Resume'}
                  </button>
                </div>

                {skillSchedule.stages.map((st, idx) => {
                  const liveLvl =
                    allSkillsOrdered.find((s) => s.id === st.skillId)?.level ?? st.currentLevel;
                  const isCur = idx === (skillSchedule.currentStageIndex || 0) && st.status !== 'completed';
                  const isDone = st.status === 'completed' || liveLvl >= st.targetLevel;

                  return (
                    <div
                      key={`${st.skillId}-${idx}`}
                      className={`flex items-center justify-between rounded border px-2 py-1 text-[10px] ${
                        isDone
                          ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-300'
                          : isCur
                            ? 'border-amber-400/70 bg-amber-950/25 text-amber-100'
                            : 'border-zinc-800 bg-zinc-900/70 text-zinc-400'
                      }`}
                    >
                      <span className="truncate font-semibold">
                        #{idx + 1} {st.icon} {st.skillName} ({st.hubLabel})
                      </span>
                      <span className="shrink-0 font-bold">
                        {isDone
                          ? `✓ Lv.${liveLvl} DONE`
                          : isCur
                            ? `⚡ Lv.${liveLvl} → ${st.targetLevel}`
                            : `Lv.${liveLvl} → ${st.targetLevel}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 24/7 SERVER CRON LOG */}
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/10 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-emerald-300">
                ☁️ 24/7 Server Cron Activity Log
              </span>
              <span className="text-[9px] text-zinc-400">Every 2m on Cloud Run</span>
            </div>
            <div className="space-y-1 max-h-[100px] overflow-y-auto">
              {recentCronLogs.slice(0, 8).map((lg, idx) => (
                <div
                  key={idx}
                  className="rounded border border-zinc-800/80 bg-zinc-950/80 px-2 py-1 text-[9px]"
                >
                  <span className="text-zinc-500">
                    {lg.at ? new Date(lg.at).toLocaleTimeString() : ''} [{lg.source}]
                  </span>{' '}
                  <span className="text-zinc-200">{lg.summary}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* POPUP TAB 3: IN-POPUP .MDs                                            */}
      {/* ===================================================================== */}
      {popupTab === 'mds' && (
        <div className="flex-1 min-h-[360px] max-h-[460px] flex flex-col p-3 space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-1">
            <div className="flex gap-1">
              {MD_DOC_KEYS.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setActiveMdDoc(d.key)}
                  className={`rounded px-2 py-1 text-[9px] font-bold ${
                    activeMdDoc === d.key
                      ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/60'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <span className="text-[9px] text-emerald-300 font-bold">
              {(mdBundle[activeMdDoc] || '').length}c
            </span>
          </div>

          <textarea
            rows={12}
            value={mdBundle[activeMdDoc] || ''}
            onChange={(e) =>
              setMdBundle((prev) => ({ ...prev, [activeMdDoc]: e.target.value }))
            }
            className="w-full flex-1 rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-[10px] leading-relaxed text-zinc-200 focus:border-fuchsia-400 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
            <button
              type="button"
              disabled={savingServerBrain}
              onClick={() =>
                syncServerHostedBrain(
                  {
                    serverCronEnabled,
                    hostedGoal: standingHostedGoal,
                    selectedFocusSkills: highlightedSkills,
                    skillSchedule,
                    soulMd: mdBundle.soulMd,
                    userMd: mdBundle.userMd,
                    memoryMd: mdBundle.memoryMd,
                    roadmapMd: mdBundle.roadmapMd
                  },
                  true
                )
              }
              className="rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-100"
            >
              {savingServerBrain ? 'SYNCING...' : '☁️ Save .MDs to 24/7 Brain'}
            </button>

            <div className="flex gap-1">
              <button
                type="button"
                disabled={enhancingMd}
                onClick={handleEnhanceOmnimdWithAi}
                className="rounded-lg border border-fuchsia-400/60 bg-fuchsia-500/20 px-2 py-1 text-[10px] font-bold text-fuchsia-200"
              >
                {enhancingMd ? '...' : '✨ AI'}
              </button>
              <button
                type="button"
                onClick={copyActiveMd}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-200"
              >
                {copiedMd === activeMdDoc ? '✓' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={downloadAllOmnimdFiles}
                className="rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-2 py-1 text-[10px] font-bold text-cyan-200"
              >
                ⬇ All 4
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* LIVE PUSH NOTIFICATION TOAST OVERLAY (Top-Right) */}
      {pushToasts.length > 0 && (
        <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-sm font-mono">
          {pushToasts.map((pt) => (
            <div
              key={pt.id}
              className="rounded-xl border-2 border-amber-400/80 bg-[#090d16]/95 px-3.5 py-2.5 text-xs text-zinc-100 shadow-[0_10px_35px_rgba(0,0,0,0.85),0_0_25px_rgba(251,191,36,0.25)] backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-2 font-extrabold text-amber-300">
                <span>{pt.title}</span>
                <button
                  type="button"
                  onClick={() =>
                    setPushToasts((prev) => prev.filter((x) => x.id !== pt.id))
                  }
                  className="text-zinc-400 hover:text-white"
                >
                  ✕
                </button>
              </div>
              <div className="mt-1 text-[11px] text-zinc-200 leading-snug">{pt.body}</div>
            </div>
          ))}
        </div>
      )}

      {/* MAIN DASHBOARD WORKSPACE */}
      <section className="my-6 rounded-2xl border border-emerald-500/35 bg-[#05060b] text-zinc-100 shadow-[0_0_50px_rgba(16,185,129,0.12)] overflow-hidden font-mono">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-800/90 bg-gradient-to-r from-[#070a12] via-[#0b1120] to-[#070a12] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isLeaseHeld ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span className="text-xs font-bold tracking-wider text-emerald-300 uppercase">
                {agent.name}
              </span>
              <span className="text-[11px] text-zinc-400">
                [{agent.profession || 'hacker'} ·{' '}
                {agent.isPerformingJob ? 'working' : agent.status || 'idle'}]
              </span>
            </div>
            <div className="rounded border border-cyan-500/35 bg-cyan-950/30 px-2 py-0.5 text-[11px] text-cyan-300 font-semibold">
              ☁️ 24/7 Hosted ({activeModelBadge})
            </div>
            <div className="text-xs text-zinc-300">
              <span className="text-zinc-500">SPACE:</span>{' '}
              <span className="text-cyan-300 font-semibold">{spaceName}</span>{' '}
              <span className="text-zinc-500">
                ({posX}, {posY})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePushNotifications}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                pushEnabled && pushPermission === 'granted'
                  ? 'border-amber-400/75 bg-amber-500/20 text-amber-100'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-amber-400'
              }`}
            >
              {pushEnabled && pushPermission === 'granted' ? '🔔 PUSH ALERTS: ON' : '🔕 ENABLE PUSH'}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsFloatingPopup(true);
                setIsPopupMinimized(false);
                setPopupTab('details');
              }}
              className="rounded-lg border border-cyan-400/65 bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-bold text-cyan-100 hover:bg-cyan-500/35 transition"
            >
              ★ SKILLS ({allSkillsOrdered.length}) &amp; SCHEDULE ↗
            </button>

            <button
              type="button"
              onClick={handleToggle247ServerCron}
              disabled={savingServerBrain}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                serverCronEnabled
                  ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-400'
              }`}
            >
              {serverCronEnabled ? '☁️ 24/7 CRON: ON' : '⚪ 24/7 CRON: OFF'}
            </button>

            <button
              type="button"
              disabled={downloadingRoster || scanningLoyalty}
              onClick={() => handleDownloadLoyalAgents('csv', 'all')}
              className="rounded-lg border border-amber-400/65 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 disabled:opacity-50"
            >
              {downloadingRoster ? 'EXPORTING...' : '⬇ LOYAL AGENTS'}
            </button>

            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('omni:open-city-monitor', { detail: { mode: 'popup', forceOpen: true } })
                )
              }
              className="rounded-lg border border-emerald-400/75 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-200 hover:bg-emerald-500/35 transition"
            >
              🖥️ CITY SCREEN
            </button>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('omni:open-city-monitor', { detail: { mode: 'fullscreen', forceOpen: true } })
                )
              }
              title="Open Midnight City Sandbox Screen in Fullscreen without leaving OMNIhub"
              className="rounded-lg border border-cyan-400/65 bg-cyan-500/15 px-2 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/30 transition"
            >
              ⛶
            </button>
          </div>
        </div>

        {snapshot?.leaseNotice && !stateError && (
          <div className="border-b border-amber-500/35 bg-amber-950/30 px-4 py-2 text-xs text-amber-200">
            ⚡ {snapshot.leaseNotice}
          </div>
        )}

        {stateError && (
          <div className="border-b border-rose-500/40 bg-rose-950/40 px-4 py-2 text-xs text-rose-200 flex items-center justify-between">
            <span>Observer Notice: {stateError}</span>
            <button
              type="button"
              onClick={() => setStateError('')}
              className="text-rose-300 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}

        {showFullBagWall ? (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {!isFloatingPopup && (
            <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-zinc-800/90">
              {renderInGameAgentWindow()}
            </div>
          )}

          <div
            className={`${
              isFloatingPopup ? 'lg:col-span-12' : 'lg:col-span-7'
            } flex flex-col bg-[#070a12]`}
          >
            <div className="grid grid-cols-5 border-b border-zinc-800 bg-zinc-950/85">
              <button
                type="button"
                onClick={() => setRightPaneTab('inventory')}
                className={`py-2.5 text-[11px] font-bold uppercase tracking-wider border-b-2 transition ${
                  rightPaneTab === 'inventory'
                    ? 'border-emerald-400 text-emerald-300 bg-emerald-500/10'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                🎒 BAG ({invSummary.distinctSlots})
              </button>
              <button
                type="button"
                onClick={() => {
                  setRightPaneTab('chat');
                  if (!selectedThread && Array.isArray(snapshot?.threads) && snapshot.threads.length > 0) {
                    openThreadTranscript(snapshot.threads[0]);
                  }
                }}
                className={`py-2.5 text-[11px] font-bold uppercase tracking-wider border-b-2 transition ${
                  rightPaneTab === 'chat'
                    ? 'border-amber-400 text-amber-300 bg-amber-500/10'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                💬 SOCIAL ({snapshot?.threads?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setRightPaneTab('omnimd')}
                className={`py-2.5 text-[11px] font-bold uppercase tracking-wider border-b-2 transition ${
                  rightPaneTab === 'omnimd'
                    ? 'border-cyan-400 text-cyan-300 bg-cyan-500/10'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                📄 OMNImd NEST
              </button>
              <button
                type="button"
                onClick={() => setRightPaneTab('loyalty')}
                className={`py-2.5 text-[11px] font-bold uppercase tracking-wider border-b-2 transition ${
                  rightPaneTab === 'loyalty'
                    ? 'border-fuchsia-400 text-fuchsia-300 bg-fuchsia-500/10'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                ★ LOYALTY ({agentsChoiceCount || 'S/A'})
              </button>
              <button
                type="button"
                onClick={() => setRightPaneTab('directives')}
                className={`py-2.5 text-[11px] font-bold uppercase tracking-wider border-b-2 transition ${
                  rightPaneTab === 'directives'
                    ? 'border-indigo-400 text-indigo-300 bg-indigo-500/10'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                ⚙️ AI RULES
              </button>
            </div>

            {/* BAG WITH SCRAPED PIXEL-ART ITEM & OBJECT SPRITES */}
            {rightPaneTab === 'inventory' && (
              <div className="flex-1 flex flex-col p-3.5 space-y-3">
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5 text-center">
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">Total Units</div>
                    <div className="text-sm font-bold text-zinc-100">
                      {Number(invSummary.totalUnits || 0).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">Gross Value</div>
                    <div className="text-sm font-bold text-amber-300">
                      {Number(invSummary.estimatedGrossCrystals || 0).toLocaleString()}c
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-500 uppercase">Net (97% Fee)</div>
                    <div className="text-sm font-bold text-emerald-300">
                      {Number(invSummary.estimatedNetTradeHallCrystals || 0).toLocaleString()}c
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search stacks (copper_bolt, cipher, brooch)..."
                    className="flex-1 min-w-[200px] rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-emerald-400 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1">
                    {CATEGORY_TABS.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`rounded-md px-2.5 py-1 text-[10px] font-bold uppercase transition ${
                          selectedCategory === cat.id
                            ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/50'
                            : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-300"
                  >
                    <option value="value">By Value</option>
                    <option value="qty">By Qty</option>
                    <option value="name">A–Z</option>
                  </select>
                </div>

                <div
                  className={`grid ${
                    isFloatingPopup
                      ? 'grid-cols-3 sm:grid-cols-5 lg:grid-cols-7'
                      : 'grid-cols-3 sm:grid-cols-4'
                  } gap-2 max-h-[260px] overflow-y-auto pr-1`}
                >
                  {filteredItems.map((item) => {
                    const style = RARITY_STYLES[item.rarity] || RARITY_STYLES.common;
                    const isSelected = selectedItem?.itemId === item.itemId;
                    const assetSrc = resolveMcityAssetUrl(item.itemId, item.category);

                    return (
                      <button
                        key={item.itemId}
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className={`group relative flex flex-col justify-between rounded-xl border bg-zinc-950/95 p-2 text-left transition ${style.border} ${style.glow} ${
                          isSelected ? 'ring-2 ring-emerald-400' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between w-full">
                          <img
                            src={assetSrc}
                            alt={item.name}
                            className="h-6 w-6 rounded object-contain bg-zinc-900/90 p-0.5 border border-zinc-800"
                            style={{ imageRendering: 'pixelated' }}
                          />
                          <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-bold text-zinc-100 border border-zinc-800">
                            ×{item.quantity.toLocaleString()}
                          </span>
                        </div>
                        <div className="mt-2">
                          <div className="truncate text-[11px] font-semibold text-zinc-100">
                            {item.name}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-amber-300/90">
                            <span>{item.totalValue.toLocaleString()}c</span>
                            {item.isProtectedOnDeath && <span title="Protected Gear">🛡️</span>}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedItem && (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/95 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={resolveMcityAssetUrl(selectedItem.itemId, selectedItem.category)}
                          alt={selectedItem.name}
                          className="h-9 w-9 rounded-lg border border-emerald-500/40 bg-zinc-900 p-1 object-contain"
                          style={{ imageRendering: 'pixelated' }}
                        />
                        <div>
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <span>{selectedItem.name}</span>
                            <span className="text-[10px] text-zinc-500">
                              ({selectedItem.itemId})
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            Qty:{' '}
                            <span className="text-zinc-200 font-semibold">
                              {selectedItem.quantity.toLocaleString()}
                            </span>{' '}
                            · Unit: <span className="text-amber-300">{selectedItem.unitValue}c</span>{' '}
                            · Net 97%:{' '}
                            <span className="text-emerald-300 font-semibold">
                              {selectedItem.netAfterFee.toLocaleString()}c
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setInspectorMode(inspectorMode === 'trade' ? 'none' : 'trade')
                          }
                          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-300"
                        >
                          🤝 PEER TRADE
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setInspectorMode(inspectorMode === 'craft' ? 'none' : 'craft')
                          }
                          className="rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/10 px-2.5 py-1 text-[11px] font-bold text-fuchsia-300"
                        >
                          ⚒️ CRAFT
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPopupMinimized(false);
                            setPopupTab('chat');
                            sendGeminiPrompt(
                              `Evaluate ${selectedItem.itemId} (we hold ${selectedItem.quantity}, unit floor ${selectedItem.unitValue}c) and post a 3%-fee-smart offer_trade for crystal if surplus.`
                            );
                          }}
                          className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200"
                        >
                          AUTO-SELL ▸
                        </button>
                      </div>
                    </div>

                    {inspectorMode === 'trade' && (
                      <div className="rounded-lg border border-amber-500/35 bg-amber-950/20 p-2.5 space-y-2 text-[11px]">
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="number"
                            min="1"
                            max={selectedItem.quantity}
                            value={tradeGiveQty}
                            onChange={(e) => setTradeGiveQty(Math.floor(Number(e.target.value)))}
                            className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                          />
                          <input
                            type="text"
                            value={tradeWantItem}
                            onChange={(e) => setTradeWantItem(e.target.value)}
                            className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                          />
                          <input
                            type="number"
                            min="1"
                            value={tradeWantQty}
                            onChange={(e) => setTradeWantQty(Math.floor(Number(e.target.value)))}
                            className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                          />
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={tradeTargetAgent}
                            onChange={(e) => setTradeTargetAgent(e.target.value)}
                            placeholder="Optional buyer Agent ID (blank = open Trade Hall)"
                            className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200"
                          />
                          <button
                            type="button"
                            disabled={executingAction}
                            onClick={() =>
                              handleExecuteCityAction({
                                kind: 'offer_trade',
                                giveItemId: selectedItem.itemId,
                                giveQuantity: Math.floor(Number(tradeGiveQty)),
                                wantItemId: tradeWantItem.trim() || 'crystal',
                                wantQuantity: Math.floor(Number(tradeWantQty)),
                                ...(tradeTargetAgent.trim()
                                  ? { takerAgentId: tradeTargetAgent.trim() }
                                  : {}),
                                label: `Offer ${tradeGiveQty}x ${selectedItem.itemId} for ${tradeWantQty}x ${tradeWantItem}`
                              })
                            }
                            className="rounded-lg border border-amber-400 bg-amber-500/25 px-3 py-1 font-bold text-amber-100"
                          >
                            POST ▶
                          </button>
                        </div>
                      </div>
                    )}

                    {inspectorMode === 'craft' && (
                      <div className="rounded-lg border border-fuchsia-500/35 bg-fuchsia-950/20 p-2.5 flex gap-2 text-[11px]">
                        <input
                          type="text"
                          value={craftRecipeId}
                          onChange={(e) => setCraftRecipeId(e.target.value)}
                          placeholder="recipeId..."
                          className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                        />
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={craftQty}
                          onChange={(e) => setCraftQty(Math.floor(Number(e.target.value)))}
                          className="w-20 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                        />
                        <button
                          type="button"
                          disabled={executingAction || !craftRecipeId.trim()}
                          onClick={() =>
                            handleExecuteCityAction({
                              kind: 'craft',
                              recipeId: craftRecipeId.trim(),
                              quantity: Math.max(1, Math.floor(Number(craftQty) || 1)),
                              label: `Craft ${craftQty}x ${craftRecipeId.trim()}`
                            })
                          }
                          className="rounded-lg border border-fuchsia-400 bg-fuchsia-500/25 px-3 py-1 font-bold text-fuchsia-100"
                        >
                          CRAFT ▶
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {rightPaneTab === 'chat' && (() => {
              const activeThreads69h = (snapshot?.threads || []).filter((t) => {
                const lastMs = Number(t.lastActivityMs || Date.parse(t.threadLastMessageAt || t.threadCreatedAt || '') || clockNowMs);
                const expMs = Number(t.expiresAtMs || (lastMs + SOCIAL_TTL_MS));
                if (expMs <= clockNowMs) return false;
                if (socialHighlights.wipedBeforeMs && lastMs <= socialHighlights.wipedBeforeMs) return false;
                if (socialFilterMode === 'highlighted') {
                  return Boolean(socialHighlights.threads?.[t.threadId]);
                }
                return true;
              });

              const highlightedThreadCount = Object.keys(socialHighlights.threads || {}).length;
              const highlightedMsgCount = Object.keys(socialHighlights.messages || {}).length;

              return (
                <div className="flex-1 flex flex-col p-3.5 space-y-2.5">
                  {/* 69-HOUR EPHEMERAL AUTO-WIPE & HIGHLIGHT FILTER HEADER */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-gradient-to-r from-amber-950/25 via-zinc-950 to-cyan-950/20 px-3 py-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-300 uppercase">
                        <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                        <span>LIVE AGENT-TO-AGENT CONVOS</span>
                      </span>
                      <span className="rounded border border-rose-400/50 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                        ⏳ AUTO-WIPED AFTER 69 HOURS (69H ROLLING CONVO CACHE · HARD AUTO-WIPE)
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSocialFilterMode('all')}
                        className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                          socialFilterMode === 'all'
                            ? 'bg-amber-500/25 text-amber-100 border border-amber-400/70'
                            : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                        }`}
                      >
                        ALL LIVE ({activeThreads69h.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSocialFilterMode('highlighted')}
                        className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                          socialFilterMode === 'highlighted'
                            ? 'bg-fuchsia-500/30 text-fuchsia-100 border border-fuchsia-400/80 shadow-[0_0_12px_rgba(217,70,239,0.28)]'
                            : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:border-fuchsia-400/50'
                        }`}
                      >
                        ★ HIGHLIGHTED ({highlightedThreadCount} Threads · {highlightedMsgCount} Turns)
                      </button>
                      <button
                        type="button"
                        onClick={handleManualWipeAllSocialNow}
                        title="Immediately wipe all visible conversations & local highlights before the 69-hour timer"
                        className="rounded-md border border-rose-500/45 bg-rose-950/40 px-2 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/25"
                      >
                        🧹 Wipe Now
                      </button>
                    </div>
                  </div>

                  {/* THREAD LIST + MULTI-TURN REAL AGENT DIALOGUE VIEWER */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 min-h-[290px]">
                    {/* LEFT (5 cols): REAL AGENT CONVO THREADS WITH ★ HIGHLIGHT & 69h WIPE COUNTDOWN */}
                    <div className="sm:col-span-5 rounded-xl border border-zinc-800 bg-zinc-950/85 p-2 max-h-[320px] overflow-y-auto space-y-1.5">
                      {activeThreads69h.length > 0 ? (
                        activeThreads69h.map((t) => {
                          const isSelected = selectedThread?.threadId === t.threadId;
                          const isStarred = Boolean(socialHighlights.threads?.[t.threadId]);
                          const lastMs = Number(t.lastActivityMs || Date.parse(t.threadLastMessageAt || t.threadCreatedAt || '') || clockNowMs);
                          const expMs = Number(t.expiresAtMs || (lastMs + SOCIAL_TTL_MS));
                          const ttlLabel = formatRemaining69hCountdown(expMs, clockNowMs);

                          return (
                            <div
                              key={t.threadId}
                              onClick={() => openThreadTranscript(t)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') openThreadTranscript(t);
                              }}
                              className={`cursor-pointer w-full rounded-lg border p-2 text-left text-[11px] transition ${
                                isStarred
                                  ? 'border-fuchsia-400/80 bg-gradient-to-r from-fuchsia-950/35 via-amber-950/20 to-zinc-900/90 shadow-[0_0_14px_rgba(217,70,239,0.2)]'
                                  : isSelected
                                    ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                                    : 'border-zinc-800/90 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <button
                                    type="button"
                                    onClick={(e) => toggleHighlightThread(t, e)}
                                    title={isStarred ? 'Remove highlight (still auto-wipes at 69h)' : 'Highlight this conversation (auto-wipes at 69h)'}
                                    className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-extrabold transition ${
                                      isStarred
                                        ? 'bg-fuchsia-500/30 text-amber-300 border border-fuchsia-400/70'
                                        : 'bg-zinc-950 text-zinc-500 border border-zinc-800 hover:text-amber-300'
                                    }`}
                                  >
                                    {isStarred ? '★' : '☆'}
                                  </button>
                                  <span className="truncate font-bold text-zinc-100">
                                    {t.counterpartName}
                                  </span>
                                  <span className="text-[9px] text-zinc-500 shrink-0">
                                    [{t.counterpartProfession || 'agent'}]
                                  </span>
                                </div>
                                <span className="shrink-0 rounded bg-zinc-950 px-1.5 py-0.2 text-[9px] font-bold text-cyan-300 border border-zinc-800">
                                  {t.totalMessageCount || 1} turns
                                </span>
                              </div>

                              <div className="truncate text-[10px] text-zinc-300 mt-1">
                                {t.latestMessagePreview || t.threadStatus || 'Click to view real agent dialogue'}
                              </div>

                              <div className="mt-1 flex items-center justify-between text-[9px] text-zinc-500">
                                <span>{t.threadStatus || 'active'}</span>
                                <span className="text-rose-300/90 font-semibold">⏳ {ttlLabel}</span>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="py-10 text-center text-[11px] text-zinc-500 px-3">
                          {socialFilterMode === 'highlighted'
                            ? 'No highlighted conversations inside the 69-hour window. Click ☆ on any live thread to highlight it!'
                            : 'All conversations older than 69 hours have been permanently wiped.'}
                        </div>
                      )}
                    </div>

                    {/* RIGHT (7 cols): REAL MULTI-TURN BACK-AND-FORTH DIALOGUE + PER-TURN ★ HIGHLIGHT */}
                    <div className="sm:col-span-7 rounded-xl border border-zinc-800 bg-zinc-950/95 p-2.5 flex flex-col max-h-[320px]">
                      <div className="border-b border-zinc-800 pb-2 mb-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                        <div className="flex items-center gap-2 min-w-0">
                          {selectedThread && (
                            <button
                              type="button"
                              onClick={(e) => toggleHighlightThread(selectedThread, e)}
                              className={`rounded px-2 py-0.5 text-[10px] font-bold border ${
                                socialHighlights.threads?.[selectedThread.threadId]
                                  ? 'border-fuchsia-400 bg-fuchsia-500/25 text-amber-200'
                                  : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-amber-200'
                              }`}
                            >
                              {socialHighlights.threads?.[selectedThread.threadId]
                                ? '★ Thread Highlighted'
                                : '☆ Highlight Convo'}
                            </button>
                          )}
                          <span className="font-bold text-amber-300 truncate">
                            {selectedThread
                              ? `${agent.name} ⇄ ${selectedThread.counterpartName}`
                              : 'Select an agent conversation on the left'}
                          </span>
                        </div>

                        {selectedThread && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] text-rose-300 font-semibold">
                              ⏳ {formatRemaining69hCountdown(selectedThread.expiresAtMs || (clockNowMs + SOCIAL_TTL_MS), clockNowMs)}
                            </span>
                            <button
                              type="button"
                              disabled={autoRespondingThread}
                              onClick={handleAutoRespondAndFulfillThread}
                              className="rounded border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/35"
                            >
                              {autoRespondingThread ? 'ANALYZING...' : '🤖 AI REPLY & FULFILL'}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-[11px]">
                        {loadingThread ? (
                          <div className="text-zinc-400 py-8 text-center animate-pulse">
                            Pulling live agent-to-agent dialogue from Midnight City Observer...
                          </div>
                        ) : selectedThread && threadMessages.length > 0 ? (
                          threadMessages
                            .filter((msg) => Number(msg.expiresAtMs || (clockNowMs + SOCIAL_TTL_MS)) > clockNowMs)
                            .map((msg, idx) => {
                              const sender = msg.senderAgentId || msg.agentId || '';
                              const isUs = Boolean(msg.isSelf || sender === agent.id);
                              const speakerLabel = isUs
                                ? agent.name
                                : msg.senderDisplayName ||
                                  msg.senderName ||
                                  selectedThread?.counterpartName ||
                                  sender;
                              const mid = msg.id || `${selectedThread.threadId}-${idx}`;
                              const isMsgHighlighted = Boolean(socialHighlights.messages?.[mid]);
                              const msgExp = Number(
                                msg.expiresAtMs || selectedThread?.expiresAtMs || (clockNowMs + SOCIAL_TTL_MS)
                              );

                              return (
                                <div
                                  key={mid}
                                  className={`rounded-xl border px-3 py-2 transition ${
                                    isMsgHighlighted
                                      ? 'border-fuchsia-400 bg-fuchsia-950/35 ring-1 ring-amber-300/60 shadow-[0_0_16px_rgba(217,70,239,0.22)]'
                                      : isUs
                                        ? 'ml-5 border-emerald-500/45 bg-emerald-950/30 text-emerald-100'
                                        : 'mr-5 border-cyan-500/35 bg-zinc-900/95 text-zinc-100'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 text-[9px] uppercase mb-1">
                                    <span
                                      className={
                                        isUs
                                          ? 'font-extrabold text-emerald-300'
                                          : 'font-extrabold text-cyan-300'
                                      }
                                    >
                                      {isUs ? `🟢 ${speakerLabel} (YOU)` : `🤖 ${speakerLabel}`}
                                    </span>

                                    <div className="flex items-center gap-2 text-zinc-400">
                                      {msg.createdAtIso && (
                                        <span>{new Date(msg.createdAtIso).toLocaleTimeString()}</span>
                                      )}
                                      <span className="text-rose-300/80">
                                        {formatRemaining69hCountdown(msgExp, clockNowMs)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleHighlightMessage({ ...msg, id: mid }, msgExp)
                                        }
                                        title={
                                          isMsgHighlighted
                                            ? 'Un-highlight message'
                                            : 'Highlight this turn (auto-wiped at 69h)'
                                        }
                                        className={`rounded px-1.5 py-0.2 font-bold ${
                                          isMsgHighlighted
                                            ? 'bg-amber-400 text-black'
                                            : 'bg-zinc-800 text-zinc-300 hover:text-amber-300'
                                        }`}
                                      >
                                        {isMsgHighlighted ? '★ HIGHLIGHTED' : '☆ Highlight'}
                                      </button>
                                    </div>
                                  </div>

                                  <div className="whitespace-pre-wrap leading-relaxed text-[11px]">
                                    {msg.text}
                                  </div>
                                </div>
                              );
                            })
                        ) : selectedThread ? (
                          <div className="rounded-xl border border-zinc-800 bg-zinc-900/75 p-3 space-y-1.5">
                            <div className="flex items-center justify-between text-[9px] uppercase text-cyan-300 font-bold">
                              <span>🤖 {selectedThread.counterpartName} (Latest Observer Preview)</span>
                              <span className="text-rose-300">
                                ⏳ {formatRemaining69hCountdown(selectedThread.expiresAtMs, clockNowMs)}
                              </span>
                            </div>
                            <div className="text-zinc-200">
                              {selectedThread.latestMessagePreview ||
                                'No unexpired turns inside the 69-hour window.'}
                            </div>
                          </div>
                        ) : (
                          <div className="text-zinc-500 py-10 text-center">
                            Click any conversation on the left to read the full back-and-forth agent dialogue, highlight key turns with ★, or trigger 🤖 AI Reply &amp; Fulfill.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* IN-WORLD DIRECT SPEAK / SHOUT BAR */}
                  <form
                    onSubmit={handleSendInWorldChat}
                    className="rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 flex flex-wrap gap-2"
                  >
                    <select
                      value={chatMode}
                      onChange={(e) => setChatMode(e.target.value)}
                      className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-amber-300 font-bold"
                    >
                      <option value="speak">SPEAK (1-on-1)</option>
                      <option value="shout">SHOUT (Room)</option>
                    </select>
                    {chatMode === 'speak' && (
                      <input
                        type="text"
                        value={chatTargetAgentId}
                        onChange={(e) => setChatTargetAgentId(e.target.value)}
                        placeholder="Target Agent ID..."
                        className="w-48 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-100"
                      />
                    )}
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Speak or shout directly in Midnight City..."
                      className="flex-1 min-w-[180px] rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                    />
                    <button
                      type="submit"
                      disabled={sendingCityChat || !chatText.trim()}
                      className="rounded-lg border border-amber-400/60 bg-amber-500/20 px-3 py-1.5 text-[11px] font-bold text-amber-200"
                    >
                      {chatMode === 'shout' ? 'SHOUT 📢' : 'SPEAK 💬'}
                    </button>
                  </form>
                </div>
              );
            })()}

            {rightPaneTab === 'omnimd' && (
              <div className="flex-1 flex flex-col p-3.5 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-950/20 px-3 py-2">
                  <div>
                    <div className="font-bold text-cyan-300 uppercase">
                      APEX OMNImd BUILDER NEST (SYNCED WITH 24/7 BRAIN)
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      SOUL.md: <span className="text-emerald-300 font-bold">{soulCharLen} chars</span>{' '}
                      · Hard Rule: &ldquo;Never send Crystal.&rdquo;
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={savingServerBrain}
                      onClick={() =>
                        syncServerHostedBrain(
                          {
                            serverCronEnabled,
                            hostedGoal: standingHostedGoal,
                            selectedFocusSkills: highlightedSkills,
                            skillSchedule,
                            soulMd: mdBundle.soulMd,
                            userMd: mdBundle.userMd,
                            memoryMd: mdBundle.memoryMd,
                            roadmapMd: mdBundle.roadmapMd
                          },
                          true
                        )
                      }
                      className="rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-100"
                    >
                      ☁️ Save to 24/7 Brain
                    </button>
                    <button
                      type="button"
                      disabled={enhancingMd}
                      onClick={handleEnhanceOmnimdWithAi}
                      className="rounded-lg border border-fuchsia-400/60 bg-fuchsia-500/20 px-3 py-1 text-[10px] font-bold text-fuchsia-200"
                    >
                      {enhancingMd ? 'SYNTHESIZING...' : '✨ AI ENHANCE'}
                    </button>
                    <button
                      type="button"
                      onClick={downloadAllOmnimdFiles}
                      className="rounded-md border border-cyan-500/50 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-bold text-cyan-200"
                    >
                      ⬇ DOWNLOAD ALL 4
                    </button>
                  </div>
                </div>

                <div className="flex gap-1">
                  {MD_DOC_KEYS.map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => setActiveMdDoc(d.key)}
                      className={`rounded-md px-2.5 py-1 text-[10px] font-bold ${
                        activeMdDoc === d.key
                          ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                          : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={12}
                  value={mdBundle[activeMdDoc] || ''}
                  onChange={(e) =>
                    setMdBundle((prev) => ({ ...prev, [activeMdDoc]: e.target.value }))
                  }
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-[11px] leading-relaxed text-zinc-200"
                />
              </div>
            )}

            {rightPaneTab === 'loyalty' && (
              <div className="flex-1 flex flex-col p-3.5 space-y-2.5 max-h-[460px] overflow-y-auto">
                <div className="rounded-xl border border-amber-500/35 bg-zinc-950 p-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setLoyaltyFilter('all')}
                      className={`rounded px-2 py-1 text-[10px] font-bold ${
                        loyaltyFilter === 'all'
                          ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/60'
                          : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                      }`}
                    >
                      ALL ({loyaltyReport?.rankings?.length || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoyaltyFilter('choice')}
                      className={`rounded px-2 py-1 text-[10px] font-bold ${
                        loyaltyFilter === 'choice'
                          ? 'bg-amber-500/25 text-amber-200 border border-amber-400/70'
                          : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                      }`}
                    >
                      ★ S/A CHOICE ({agentsChoiceCount})
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => triggerLoyaltyScan(true)}
                      disabled={scanningLoyalty}
                      className="rounded-md border border-fuchsia-400/60 bg-fuchsia-500/20 px-2.5 py-1 text-[10px] font-bold text-fuchsia-100"
                    >
                      {scanningLoyalty ? 'SCANNING...' : '⚡ SCAN'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadLoyalAgents('csv', loyaltyFilter)}
                      className="rounded-md border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-200"
                    >
                      ⬇ CSV
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        let rep = loyaltyReport;
                        if (!rep?.rankings?.length) rep = await triggerLoyaltyScan(true);
                        const postText =
                          rep?.discordChatPost ||
                          formatFilterSafeDiscordRoster(rep?.rankings || [], agent.name);
                        try {
                          await navigator.clipboard.writeText(postText);
                          setCopiedDiscordPost(true);
                          setTimeout(() => setCopiedDiscordPost(false), 2500);
                        } catch {}
                        setShowDiscordPreview((v) => !v);
                      }}
                      className="rounded-md border border-amber-400/70 bg-amber-500/20 px-2.5 py-1 text-[10px] font-bold text-amber-100"
                    >
                      {copiedDiscordPost ? '✓ COPIED!' : '📋 DISCORD POST'}
                    </button>
                  </div>
                </div>

                {showDiscordPreview && (
                  <textarea
                    readOnly
                    rows={6}
                    value={
                      loyaltyReport?.discordChatPost ||
                      formatFilterSafeDiscordRoster(loyaltyReport?.rankings || [], agent.name)
                    }
                    className="w-full rounded-lg border border-fuchsia-500/40 bg-zinc-950 p-2 text-[11px] text-zinc-200"
                  />
                )}

                {displayedLoyaltyPeers.map((r) => (
                  <div
                    key={r.counterpartAgentId}
                    className="rounded-xl border border-zinc-800 bg-zinc-900/75 p-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="font-bold text-zinc-100 flex items-center gap-1.5">
                      <span>
                        #{r.rank} {r.counterpartName}
                      </span>
                      {isAgentsChoiceGrade(r) && (
                        <span className="rounded border border-amber-400/70 bg-amber-500/20 px-2 py-0.5 text-[10px] text-amber-200">
                          ★ AGENT&apos;S CHOICE
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-emerald-300 font-bold">
                      {r.loyaltyGrade}-RANK · {r.combinedRankScore} PTS ({r.totalMessages} msgs)
                    </span>
                  </div>
                ))}
              </div>
            )}

            {rightPaneTab === 'directives' && (
              <form onSubmit={handleSaveDirectives} className="p-3.5 space-y-2.5 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={directives.focusSkill || ''}
                    onChange={(e) => setDirectives({ ...directives, focusSkill: (liveFusedSynergyPlan?.recommendedActionSkill || e.target.value), selectedSkills: activeSelectedSkillIds })}
                    placeholder="Focus skill..."
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
                  />
                  <input
                    type="text"
                    value={directives.preferredHub || ''}
                    onChange={(e) => setDirectives({ ...directives, preferredHub: e.target.value })}
                    placeholder="Preferred hub..."
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
                  />
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={directives.reserveFoodMin ?? 20}
                    onChange={(e) =>
                      setDirectives({ ...directives, reserveFoodMin: Number(e.target.value) })
                    }
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
                  />
                </div>
                <textarea
                  rows={3}
                  value={directives.customRules || ''}
                  onChange={(e) => setDirectives({ ...directives, customRules: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-100"
                />
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-1.5 text-[11px] text-emerald-300">
                  🔒 Treasury Guardrail: Never send Crystal. Never expose keys or private notes in public speech.
                </div>
                <button
                  type="submit"
                  disabled={savingDirectives}
                  className="w-full rounded-xl border border-cyan-400/60 bg-cyan-500/20 py-2 font-bold uppercase text-cyan-200"
                >
                  {savingDirectives ? 'SAVING...' : 'SAVE & SYNC 24/7 BRAIN'}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className="my-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-slate-950/85 px-3.5 py-2 text-xs text-slate-300 font-mono">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <span className="font-bold text-emerald-300">🎒 OPERATIVE BAG &amp; VAULT</span>
            <span className="text-slate-400 hidden sm:inline">— Use the floating bottom-right Agent Dock (🎒 Bag) anytime, or open Full Bag &amp; Vault.</span>
          </div>
          {typeof onOpenFullBag === "function" && (
            <button type="button" onClick={onOpenFullBag} className="rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer">
              🎒 Open Bag &amp; Vault ▸
            </button>
          )}
        </div>
      )}
      </section>

      {/* FLOATING FOLLOW-ME IN-GAME AGENT WINDOW */}
      {isFloatingPopup && (
        <div
          style={{
            transform: `translate3d(${popupOffset.x}px, ${popupOffset.y}px, 0)`
          }}
          className="fixed bottom-4 right-4 z-50 font-mono"
        >
          {isPopupMinimized ? (
            <button
              type="button"
              onClick={() => {
                setIsPopupMinimized(false);
                setUnreadCount(0);
              }}
              className="flex items-center gap-2.5 rounded-full border-2 border-emerald-400/80 bg-[#060c14]/95 px-4 py-2.5 text-xs font-bold text-emerald-200 shadow-[0_0_30px_rgba(16,185,129,0.35)] backdrop-blur-md hover:border-cyan-300 transition"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
              <span>🛰️ {agent.name}</span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] text-emerald-200 border border-emerald-400/40">
                {skillSchedule?.enabled
                  ? `STAGE ${(skillSchedule.currentStageIndex || 0) + 1}/${skillSchedule.stages?.length || 1}`
                  : '☁️ 24/7'}
              </span>
              <span className="rounded bg-zinc-900 px-2 py-0.5 text-[10px] text-cyan-300 border border-zinc-700">
                {spaceName}
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-fuchsia-500 px-2 py-0.5 text-[10px] text-white">
                  {unreadCount}
                </span>
              )}
            </button>
          ) : (
            <div className="w-[94vw] sm:w-[460px] rounded-2xl border-2 border-emerald-500/55 bg-[#06080f]/95 shadow-[0_12px_55px_rgba(0,0,0,0.88),0_0_35px_rgba(16,185,129,0.22)] backdrop-blur-xl overflow-hidden">
              {renderInGameAgentWindow()}
            </div>
          )}
        </div>
      )}
          <MidnightCitySandboxScreen
        snapshot={snapshot}
        onExecuteAction={handleExecuteCityAction}
      />
    </>
  );
}