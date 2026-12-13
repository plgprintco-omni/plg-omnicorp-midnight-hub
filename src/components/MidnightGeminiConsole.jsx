import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { generateRecruitMarkdownBundle } from '../utils/markdownBuilder';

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

const ITEM_GLYPHS = {
  gear: '⚒️',
  hacking: '💾',
  contraband: '🔮',
  food: '🍜',
  materials: '⚙️'
};

const HOSTED_QUICK_GOALS = [
  {
    label: '🎯 Hacker House Lv.99 Loop',
    isStandingGoal: true,
    prompt:
      'Enter Hacker House Interior and keep performing hacking jobs continuously toward Level 99, eating only when truly hungry (>=75%).'
  },
  {
    label: '⚡ Tempest Order Run',
    isStandingGoal: false,
    prompt:
      'Tempest Federation sent a wholesale order for 100 copper_bolt and 50 cipher_wafer! Check DigiWonka live inventory, craft any deficit if required, stage/post 3%-fee-smart offer_trade batches for crystal at our spreadsheet floor, and sync OMNImd.'
  },
  {
    label: "★ Crown S/A Agent's Choice",
    isStandingGoal: false,
    prompt:
      "Scan all 50 Midnight City threads, crown every S-rank and A-rank peer as an Agent's Choice candidate, and export our Loyal Agents CSV roster."
  },
  {
    label: '🌙 Moonlight Surplus Fill',
    isStandingGoal: false,
    prompt:
      'Post a Fee-Smart Peer Trade Offer for crystal using our highest-liquidity non-bridge surplus stack while keeping >=20 food reserve locked.'
  }
];

const MD_DOC_KEYS = [
  { key: 'soulMd', filename: 'SOUL.md', label: 'SOUL.md' },
  { key: 'userMd', filename: 'USER.md', label: 'USER.md' },
  { key: 'memoryMd', filename: 'MEMORY.md', label: 'MEMORY.md' },
  { key: 'roadmapMd', filename: 'GAMEPLAY_ROADMAP.md', label: 'ROADMAP.md' }
];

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

export default function MidnightGeminiConsole({ user, onNavigateTab }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loadingState, setLoadingState] = useState(true);
  const [leaseBusy, setLeaseBusy] = useState(false);
  const [passiveObserverMode, setPassiveObserverMode] = useState(false);
  const [stateError, setStateError] = useState('');

  // FLOATING REMOTE GAME-HOSTED POPUP STATE (Follows scroll anywhere on page!)
  const [isFloatingPopup, setIsFloatingPopup] = useState(true);
  const [isPopupMinimized, setIsPopupMinimized] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [popupOffset, setPopupOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  // REMOTE GAME-HOSTED COORDINATOR STATE (Works like Midnight City's Hosted Prompt & Saved Goal!)
  const [hostedPromptMode, setHostedPromptMode] = useState('direct'); // 'direct' | 'goal'
  const [standingHostedGoal, setStandingHostedGoal] = useState(() => {
    try {
      return (
        localStorage.getItem('omni_remote_hosted_goal') ||
        'Enter Hacker House Interior and continuously perform hacking/engineering work toward Lv.99 while keeping >=20 food reserve.'
      );
    } catch {
      return 'Enter Hacker House Interior and continuously perform hacking/engineering work toward Lv.99.';
    }
  });
  const [neverIdleEnabled, setNeverIdleEnabled] = useState(true);
  const [antiIdleBusy, setAntiIdleBusy] = useState(false);
  const [lastCoordinatorAction, setLastCoordinatorAction] = useState('Remote Hosted Supervisor Armed');
  const lastWatchdogSummaryRef = useRef('');

  // Workspace tabs: 'inventory' | 'chat' | 'omnimd' | 'loyalty' | 'directives'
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

  // In-World Agent Threads
  const [selectedThread, setSelectedThread] = useState(null);
  const [threadMessages, setThreadMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [autoRespondingThread, setAutoRespondingThread] = useState(false);
  const [chatTargetAgentId, setChatTargetAgentId] = useState('');
  const [chatText, setChatText] = useState('');
  const [chatMode, setChatMode] = useState('speak');
  const [sendingCityChat, setSendingCityChat] = useState(false);

  // Loyalty & Agent's Choice
  const [loyaltyReport, setLoyaltyReport] = useState(null);
  const [scanningLoyalty, setScanningLoyalty] = useState(false);
  const [downloadingRoster, setDownloadingRoster] = useState(false);
  const [loyaltyFilter, setLoyaltyFilter] = useState('all');
  const [showDiscordPreview, setShowDiscordPreview] = useState(false);
  const [copiedDiscordPost, setCopiedDiscordPost] = useState(false);

  // Standing AI Directives
  const [directives, setDirectives] = useState({
    autonomyMode: 'full_autonomous_pipeline',
    aiModel: 'gemini-4-carbon',
    reserveFoodMin: 20,
    focusSkill: 'hacking',
    preferredHub: 'hacker-house-interior',
    tradeFloorPolicy: 'Spreadsheet quick-sale floor; net = Math.floor(ask * 0.97)',
    treasuryRule: 'Never send Crystal. Never expose keys or private notes in public speech.',
    customRules:
      'Auto-fulfill Tempest Federation & Moonlight Trading Post orders end-to-end; maintain >=20 food; prioritize Cipher Wafer & Copper Bolt margins.'
  });
  const [savingDirectives, setSavingDirectives] = useState(false);

  // OMNImd Builder Nest
  const [activeMdDoc, setActiveMdDoc] = useState('soulMd');
  const [compactSoulMode, setCompactSoulMode] = useState(true);
  const [mdCustomFocus, setMdCustomFocus] = useState(
    'Tempest Federation & Moonlight Trading Post autonomous order fulfillment + Phygital NFC Bridge + 1-to-99 mastery'
  );
  const [mdBundle, setMdBundle] = useState(() =>
    generateRecruitMarkdownBundle({ compactSoul: true })
  );
  const [enhancingMd, setEnhancingMd] = useState(false);
  const [copiedMd, setCopiedMd] = useState('');

  // Multi-Step Self-Healing Mission Queue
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
      text: 'REMOTE HOSTED AGENT COORDINATOR ONLINE.\n• Floating popup moves with you anywhere on the hub (drag title bar, minimize to pill, or dock inline).\n• Send immediate Direct Prompts OR pin a Standing Saved Goal—DigiWonka executes autonomously in Midnight City and self-heals blocked steps!'
    }
  ]);

  const chatEndRef = useRef(null);

  // Drag handlers for Floating Popup header
  const handleDragStart = (e) => {
    if (!isFloatingPopup || e.target.closest('button, input, label, a, select')) return;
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
        x: Math.max(-window.innerWidth + 320, Math.min(40, dragRef.current.origX + dx)),
        y: Math.max(-window.innerHeight + 220, Math.min(40, dragRef.current.origY + dy))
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
      if (isPopupMinimized) {
        setUnreadCount((c) => c + 1);
      }
    },
    [isPopupMinimized]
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
          focusSkill: d?.focusSkill || 'hacking',
          preferredHub: d?.preferredHub || 'hacker-house-interior',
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
    [snapshot, loyaltyReport, directives, compactSoulMode, standingHostedGoal, mdCustomFocus]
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
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        setSnapshot(data);
        window.dispatchEvent(new CustomEvent('omni:live-snapshot', { detail: data }));
        if (data.geminiModel) setActiveModelBadge(data.geminiModel);
        const mergedDir = data.standingDirectives
          ? { ...directives, ...data.standingDirectives }
          : directives;
        if (data.standingDirectives) {
          setDirectives(mergedDir);
        }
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
    const timer = setInterval(() => refreshLiveState(passiveObserverMode), 40000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passiveObserverMode]);

  // REMOTE GAME-HOSTED COORDINATOR & ZERO-IDLE HEARTBEAT (Fixed Hunger>=72 & Deduplicated Log!)
  useEffect(() => {
    if (!neverIdleEnabled || passiveObserverMode) return undefined;

    const runHostedCoordinatorTick = async () => {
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

      if (!isIdle) {
        setLastCoordinatorAction(`Active: ${ag.status || 'working'} in ${snapshot?.currentSpace?.name || 'City'}`);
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
          if (data.snapshot) setSnapshot(data.snapshot);
          if (data.triggered && data.summary) {
            setLastCoordinatorAction(data.summary);
            // Deduplicate identical consecutive status lines so the chat feed stays crisp like Midnight City's Hosted Feed!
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
                      label: 'Remote Hosted Tick',
                      session: String(data.execution.sessionId).slice(0, 8)
                    }
                  : null,
                text: `🛰️ REMOTE HOSTED COORDINATOR -> ${data.summary}`
              });
            }
          }
        }
      } catch {}
      setAntiIdleBusy(false);
    };

    const t1 = setTimeout(runHostedCoordinatorTick, 8000);
    const iv = setInterval(runHostedCoordinatorTick, 35000);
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
    standingHostedGoal,
    getAuthHeaders,
    activeModelBadge,
    appendChatMessage
  ]);

  // Receive Tempest Dispatch Desk telemetry right inside the Floating Popup too!
  useEffect(() => {
    const onTempest = (ev) => {
      const d = ev?.detail || {};
      if (d.snapshot) setSnapshot(d.snapshot);
      if (d.summary) {
        setLastCoordinatorAction(d.summary);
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
    if (!isPopupMinimized) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeMission, isPopupMinimized]);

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
      if (matchingRecipe) {
        setCraftRecipeId(matchingRecipe.recipeId);
      }
    }
  }, [selectedItem, snapshot?.recipes]);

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
            JSON.stringify(
              {
                exportedAt: new Date().toISOString(),
                principalAgent: snapshot?.agent?.name || 'DigiWonka',
                principalAgentId: activeReport.agentId,
                exportedCount: list.length,
                members: list
              },
              null,
              2
            ),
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

        appendChatMessage({
          id: `dl-${Date.now()}`,
          role: 'assistant',
          model: activeModelBadge,
          timestamp: new Date().toLocaleTimeString(),
          text: `⬇ EXPORTED ${list.length} LOYAL AGENTS as ${format.toUpperCase()}.`
        });
      } catch (err) {
        setStateError(err.message);
      } finally {
        setDownloadingRoster(false);
      }
    },
    [
      loyaltyFilter,
      loyaltyReport,
      triggerLoyaltyScan,
      snapshot?.agent?.name,
      activeModelBadge,
      appendChatMessage
    ]
  );

  const handleReleaseLease = async () => {
    setLeaseBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mcity/release-session', {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Release failed');
      setPassiveObserverMode(true);
      setSnapshot((prev) => (prev ? { ...prev, leaseActive: false, activeSessionId: null } : prev));
      appendChatMessage({
        id: `rel-${Date.now()}`,
        role: 'assistant',
        model: activeModelBadge,
        timestamp: new Date().toLocaleTimeString(),
        text: 'HANDED LEASE TO CITY SERVER: Direct-Control released so Midnight City in-game Hosted AI can run.'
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
      if (data.snapshot) setSnapshot(data.snapshot);
      appendChatMessage({
        id: `clm-${Date.now()}`,
        role: 'assistant',
        model: activeModelBadge,
        timestamp: new Date().toLocaleTimeString(),
        text: `REMOTE HOSTED LEASE ACTIVE (#${String(data.activeSessionId || '').slice(0, 8)}). Controlling DigiWonka remotely from OMNIhub.`
      });
    } catch (err) {
      setStateError(err.message);
    } finally {
      setLeaseBusy(false);
    }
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
        if (data.snapshot) setSnapshot(data.snapshot);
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
            text: `✓ PUSHED TO MIDNIGHT CITY -> [${label || cleanAction.kind}]`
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
    [getAuthHeaders, activeModelBadge, appendChatMessage]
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
          customFocus: mdCustomFocus,
          bundle: mdBundle
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'AI OMNImd enhance failed');
      setMdBundle(data.bundle);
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
  }, [getAuthHeaders, compactSoulMode, mdCustomFocus, mdBundle, directives]);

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
        title: missionObj.title || 'REMOTE HOSTED PIPELINE',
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
              initializedSteps[i].detail = 'OMNImd Nest synced';
            }
          } else if (step.action) {
            const out = await handleExecuteCityAction(
              { ...step.action, label: step.label },
              true
            );
            initializedSteps[i].detail = `Lease #${String(out?.sessionId || '').slice(0, 8)}`;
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
            text: `Halted at Step ${i + 1} (${step.label}): ${stepErr.message}`
          });
          return;
        }
      }

      setActiveMission((prev) => (prev ? { ...prev, running: false } : null));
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
      appendChatMessage
    ]
  );

  const sendGeminiPrompt = async (overrideText, pinAsStandingGoal = false) => {
    const text = String(overrideText ?? promptInput).trim();
    if (!text || sendingPrompt) return;
    if (overrideText === undefined) setPromptInput('');

    if (pinAsStandingGoal || hostedPromptMode === 'goal') {
      setStandingHostedGoal(text);
      try {
        localStorage.setItem('omni_remote_hosted_goal', text);
      } catch {}
      setNeverIdleEnabled(true);
    }

    appendChatMessage({
      id: `u-${Date.now()}`,
      role: 'user',
      timestamp: new Date().toLocaleTimeString(),
      text: pinAsStandingGoal || hostedPromptMode === 'goal' ? `🎯 [SAVED HOSTED GOAL]: ${text}` : text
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
      if (data.snapshot && !data.snapshot.error) setSnapshot(data.snapshot);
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
        setRightPaneTab('omnimd');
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
          title: data.missionTitle || 'REMOTE HOSTED EXECUTION',
          steps: planSteps
        };
        if (autoRunMissions) {
          executeMissionSequence(missionObj);
        } else {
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

  const openThreadTranscript = async (thread) => {
    setSelectedThread(thread);
    if (thread?.counterpartAgentId) setChatTargetAgentId(thread.counterpartAgentId);
    setLoadingThread(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/mcity/thread/${encodeURIComponent(thread.threadId)}`, {
        headers
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not load thread');
      setThreadMessages(data.messages || []);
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
        setChatText('');
        if (selectedThread) openThreadTranscript(selectedThread);
      }
    } catch {}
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
      syncLocalOmnimdNest(snapshot, loyaltyReport, data.standingDirectives, compactSoulMode);
      appendChatMessage({
        id: `dir-${Date.now()}`,
        role: 'assistant',
        model: activeModelBadge,
        timestamp: new Date().toLocaleTimeString(),
        text: `STANDING DIRECTIVES SYNCED -> ${data.standingDirectives.focusSkill} @ ${data.standingDirectives.preferredHub}`
      });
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
    snapshot?.currentSpace?.name || agent?.position?.spaceId || 'Hacker House Interior';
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

  // Reusable Remote Hosted Agent Chat Console Card (renders either as Floating Follow-Me Popup OR Docked Left Pane!)
  const renderHostedChatCoordinator = () => (
    <div className="flex flex-col h-full bg-[#06080f] text-zinc-100 font-mono">
      {/* DRAGGABLE REMOTE HOSTED TITLE BAR */}
      <div
        onMouseDown={handleDragStart}
        className={`flex items-center justify-between gap-2 border-b border-emerald-500/30 bg-gradient-to-r from-[#071318] via-[#0b1526] to-[#071318] px-3.5 py-2.5 ${
          isFloatingPopup ? 'cursor-move select-none' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              isLeaseHeld && neverIdleEnabled
                ? 'bg-emerald-400 animate-pulse'
                : isLeaseHeld
                  ? 'bg-cyan-400'
                  : 'bg-amber-400'
            }`}
          />
          <div className="truncate">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <span>🛰️ AGENT CHAT · {agent.name}</span>
              <span className="rounded bg-cyan-500/15 border border-cyan-400/40 px-1.5 py-0.2 text-[9px] text-cyan-200">
                REMOTE HOSTED
              </span>
            </div>
            <div className="truncate text-[10px] text-zinc-400">
              {spaceName} ({posX},{posY}) · {agent.isPerformingJob ? '⚒️ WORKING' : (agent.status || 'idle').toUpperCase()}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setNeverIdleEnabled((v) => !v)}
            title="Toggle continuous Remote Game-Hosted supervision"
            className={`rounded border px-2 py-0.5 text-[10px] font-bold transition ${
              neverIdleEnabled
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                : 'border-zinc-700 bg-zinc-900 text-zinc-400'
            }`}
          >
            {neverIdleEnabled ? 'HOSTED: ON' : 'PAUSED'}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsFloatingPopup((v) => !v);
              setIsPopupMinimized(false);
              setPopupOffset({ x: 0, y: 0 });
            }}
            title={isFloatingPopup ? 'Dock back into main dashboard' : 'Pop out into floating follow-scroll window'}
            className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-300 hover:border-cyan-400 hover:text-cyan-200"
          >
            {isFloatingPopup ? '📌 Dock' : '❐ Pop Out'}
          </button>

          {isFloatingPopup && (
            <button
              type="button"
              onClick={() => {
                setIsPopupMinimized(true);
                setUnreadCount(0);
              }}
              title="Minimize to floating corner pill"
              className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-zinc-300 hover:border-amber-400 hover:text-white"
            >
              —
            </button>
          )}
        </div>
      </div>

      {/* PINNED STANDING SAVED GOAL BANNER (Mirrors Midnight City In-Game Hosted Goal!) */}
      <div className="border-b border-zinc-800/90 bg-[#080d17] px-3 py-2 space-y-1">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-bold uppercase tracking-wider text-amber-300">
            🎯 ACTIVE SAVED GOAL (24/7 COORDINATOR)
          </span>
          <span className="text-cyan-300 truncate max-w-[180px]" title={lastCoordinatorAction}>
            {antiIdleBusy ? '⚡ Stepping...' : lastCoordinatorAction}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-950/15 px-2.5 py-1 text-[11px] text-amber-100">
          <span className="line-clamp-2 leading-snug">{standingHostedGoal || 'No standing goal pinned.'}</span>
          {standingHostedGoal && (
            <button
              type="button"
              onClick={() => {
                setStandingHostedGoal('');
                try {
                  localStorage.removeItem('omni_remote_hosted_goal');
                } catch {}
              }}
              className="shrink-0 text-[10px] text-zinc-400 hover:text-rose-300"
              title="Clear standing goal"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* QUICK HOSTED PRESETS */}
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

      {/* ACTIVE MULTI-STEP PIPELINE DRAWER */}
      {activeMission && (
        <div className="border-b border-emerald-500/35 bg-[#071112] px-3 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[10px] font-bold text-emerald-300 uppercase flex items-center gap-1.5 truncate">
              {activeMission.running && (
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              )}
              <span className="truncate">{activeMission.title}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {activeMission.running ? (
                <button
                  type="button"
                  onClick={() => {
                    abortMissionRef.current = true;
                  }}
                  className="rounded border border-rose-400/60 bg-rose-500/20 px-2 py-0.5 text-[9px] font-bold text-rose-200"
                >
                  ⏹ STOP
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveMission(null)}
                  className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[9px] text-zinc-400 hover:text-white"
                >
                  CLEAR
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1 max-h-[115px] overflow-y-auto pr-1">
            {activeMission.steps.map((st, idx) => (
              <div
                key={st.id || idx}
                className="flex items-center justify-between gap-2 rounded border border-zinc-800/90 bg-zinc-950/85 px-2 py-1 text-[10px]"
              >
                <div className="truncate">
                  <span className="text-zinc-500 mr-1">#{idx + 1}</span>
                  <span className="font-semibold text-zinc-100">{st.label}</span>
                  {st.detail && <span className="ml-1.5 text-cyan-300">— {st.detail}</span>}
                </div>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.2 text-[9px] font-bold uppercase ${
                    st.status === 'done'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : st.status === 'running'
                        ? 'bg-amber-500/25 text-amber-200 animate-pulse'
                        : st.status === 'failed'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {st.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CHAT STREAM */}
      <div className="flex-1 min-h-[230px] max-h-[320px] overflow-y-auto p-3 space-y-2.5">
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
                  ? 'OPERATOR PROMPT'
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

      {/* GAME-HOSTED PROMPT BAR (Direct Immediate Command vs. Pin Saved Goal) */}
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
              ⚡ Direct Prompt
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
              🎯 Set Saved Goal
            </button>
          </div>

          <label className="flex items-center gap-1.5 cursor-pointer text-zinc-400">
            <input
              type="checkbox"
              checked={autoRunMissions}
              onChange={(e) => setAutoRunMissions(e.target.checked)}
              className="accent-emerald-400"
            />
            <span className={autoRunMissions ? 'text-emerald-300 font-semibold' : ''}>
              Auto-Execute
            </span>
          </label>
        </div>

        <div className="flex gap-1.5">
          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder={
              hostedPromptMode === 'goal'
                ? "Set standing goal (e.g. 'Work in Hacker House & sell surplus bolts')..."
                : "Prompt DigiWonka remotely just like in-game Agent Chat..."
            }
            className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900/95 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-emerald-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sendingPrompt || !promptInput.trim()}
            className={`rounded-xl border px-3.5 py-2 text-xs font-bold uppercase transition disabled:opacity-40 ${
              hostedPromptMode === 'goal'
                ? 'border-amber-400/70 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35'
                : 'border-emerald-400/70 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35'
            }`}
          >
            {sendingPrompt ? '...' : hostedPromptMode === 'goal' ? 'PIN 🎯' : 'SEND ↵'}
          </button>
        </div>
      </form>
    </div>
  );

  return (
    <>
      {/* MAIN DASHBOARD WORKSPACE */}
      <section className="my-6 rounded-2xl border border-emerald-500/35 bg-[#05060b] text-zinc-100 shadow-[0_0_50px_rgba(16,185,129,0.12)] overflow-hidden font-mono">
        {/* TOP REMOTE HOSTED HUD BAR */}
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
                [{agent.profession || 'hacker'} · {agent.isPerformingJob ? 'working' : agent.status || 'idle'}]
              </span>
            </div>
            <div className="rounded border border-cyan-500/35 bg-cyan-950/30 px-2 py-0.5 text-[11px] text-cyan-300 font-semibold">
              🛰️ Remote Hosted ({activeModelBadge})
            </div>
            <div className="text-xs text-zinc-300">
              <span className="text-zinc-500">SPACE:</span>{' '}
              <span className="text-cyan-300 font-semibold">{spaceName}</span>{' '}
              <span className="text-zinc-500">({posX}, {posY})</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsFloatingPopup(true);
                setIsPopupMinimized(false);
                setUnreadCount(0);
              }}
              className="rounded-lg border border-cyan-400/65 bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-bold text-cyan-100 hover:bg-cyan-500/35 transition"
            >
              💬 FLOATING AGENT CHAT {unreadCount > 0 ? `(${unreadCount})` : '↗'}
            </button>

            <button
              type="button"
              onClick={() => setNeverIdleEnabled((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                neverIdleEnabled
                  ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {antiIdleBusy ? '⚡ COORDINATING...' : neverIdleEnabled ? '🟢 REMOTE HOSTED: ON' : '⚪ REMOTE HOSTED: OFF'}
            </button>

            <button
              type="button"
              disabled={downloadingRoster || scanningLoyalty}
              onClick={() => handleDownloadLoyalAgents('csv', 'all')}
              className="rounded-lg border border-amber-400/65 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30 transition disabled:opacity-50"
            >
              {downloadingRoster ? 'EXPORTING...' : '⬇ LOYAL AGENTS'}
            </button>

            {isLeaseHeld ? (
              <button
                type="button"
                onClick={handleReleaseLease}
                disabled={leaseBusy}
                className="rounded-lg border border-amber-400/60 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 transition disabled:opacity-50"
              >
                {leaseBusy ? 'RELEASING...' : '🔓 HAND TO IN-GAME AI'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClaimLease}
                disabled={leaseBusy}
                className="rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 transition disabled:opacity-50"
              >
                {leaseBusy ? 'CLAIMING...' : '🔒 CLAIM REMOTE HOST'}
              </button>
            )}

            <button
              type="button"
              disabled={executingAction}
              onClick={() =>
                handleExecuteCityAction({
                  kind: agent.isPerformingJob ? 'stop_job' : 'perform_job',
                  label: agent.isPerformingJob ? 'Stop Job' : 'Start Work'
                })
              }
              className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20 transition disabled:opacity-50"
            >
              {agent.isPerformingJob ? '⏹ STOP' : '⚒️ WORK'}
            </button>
            <button
              type="button"
              onClick={() => refreshLiveState(passiveObserverMode)}
              disabled={loadingState}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-cyan-400 transition disabled:opacity-50"
            >
              {loadingState ? '...' : '↻ SYNC'}
            </button>
            <a
              href="https://www.midnight.city"
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 transition"
            >
              CITY ↗
            </a>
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
            <button type="button" onClick={() => setStateError('')} className="text-rose-300 hover:text-white">
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* ONLY RENDER INLINE LEFT PANE WHEN USER DOCKS THE FLOATING POPUP */}
          {!isFloatingPopup && (
            <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-zinc-800/90">
              {renderHostedChatCoordinator()}
            </div>
          )}

          {/* EXPANDABLE WORKSPACE (Full 12-Col Width When Chat Is Floating!) */}
          <div className={`${isFloatingPopup ? 'lg:col-span-12' : 'lg:col-span-7'} flex flex-col bg-[#070a12]`}>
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
                onClick={() => setRightPaneTab('chat')}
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
                    placeholder="Search 70 stacks (copper_bolt, cipher, brooch)..."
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
                            : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-zinc-200'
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
                    isFloatingPopup ? 'grid-cols-3 sm:grid-cols-5 lg:grid-cols-7' : 'grid-cols-3 sm:grid-cols-4'
                  } gap-2 max-h-[260px] overflow-y-auto pr-1`}
                >
                  {filteredItems.map((item) => {
                    const style = RARITY_STYLES[item.rarity] || RARITY_STYLES.common;
                    const isSelected = selectedItem?.itemId === item.itemId;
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
                          <span className="text-base leading-none">
                            {ITEM_GLYPHS[item.category] || '📦'}
                          </span>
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
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span>{ITEM_GLYPHS[selectedItem.category] || '📦'}</span>
                          <span>{selectedItem.name}</span>
                          <span className="text-[10px] text-zinc-500">({selectedItem.itemId})</span>
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Qty: <span className="text-zinc-200 font-semibold">{selectedItem.quantity.toLocaleString()}</span> ·
                          Unit: <span className="text-amber-300">{selectedItem.unitValue}c</span> ·
                          Net 97%: <span className="text-emerald-300 font-semibold">{selectedItem.netAfterFee.toLocaleString()}c</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectorMode(inspectorMode === 'trade' ? 'none' : 'trade')}
                          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20"
                        >
                          🤝 PEER TRADE
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectorMode(inspectorMode === 'craft' ? 'none' : 'craft')}
                          className="rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/10 px-2.5 py-1 text-[11px] font-bold text-fuchsia-300 hover:bg-fuchsia-500/20"
                        >
                          ⚒️ CRAFT
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPopupMinimized(false);
                            sendGeminiPrompt(
                              `Evaluate ${selectedItem.itemId} (we hold ${selectedItem.quantity}, unit floor ${selectedItem.unitValue}c) and post a 3%-fee-smart offer_trade for crystal if surplus.`
                            );
                          }}
                          className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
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

            {rightPaneTab === 'chat' && (
              <div className="flex-1 flex flex-col p-3.5 space-y-2.5">
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-2.5">
                  <div className="text-[10px] font-bold uppercase text-amber-300 mb-1.5">
                    Nearby Agents in {spaceName} ({snapshot?.nearbyAgents?.length || 0})
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-[60px] overflow-y-auto">
                    {(snapshot?.nearbyAgents || []).map((na) => (
                      <button
                        key={na.id}
                        type="button"
                        onClick={() => {
                          setChatMode('speak');
                          setChatTargetAgentId(na.id);
                        }}
                        className={`rounded-md border px-2 py-0.5 text-[10px] transition ${
                          chatTargetAgentId === na.id
                            ? 'border-amber-400 bg-amber-500/25 text-amber-200 font-bold'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                        }`}
                      >
                        {na.canSpeak ? '🟢' : '⚪'} {na.name} [{na.profession}]
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 min-h-[250px]">
                  <div className="sm:col-span-5 rounded-xl border border-zinc-800 bg-zinc-950/80 p-2 max-h-[270px] overflow-y-auto space-y-1.5">
                    {(snapshot?.threads || []).map((t) => (
                      <button
                        key={t.threadId}
                        type="button"
                        onClick={() => openThreadTranscript(t)}
                        className={`w-full rounded-lg border p-2 text-left text-[11px] transition ${
                          selectedThread?.threadId === t.threadId
                            ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                            : 'border-zinc-800/90 bg-zinc-900/70 text-zinc-300'
                        }`}
                      >
                        <div className="flex items-center justify-between font-bold">
                          <span className="truncate">{t.counterpartName}</span>
                          <span className="text-[10px] text-zinc-400">{t.totalMessageCount}m</span>
                        </div>
                        <div className="truncate text-[10px] text-zinc-400 mt-0.5">
                          {t.latestMessagePreview || t.threadStatus}
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="sm:col-span-7 rounded-xl border border-zinc-800 bg-zinc-950/95 p-2.5 flex flex-col max-h-[270px]">
                    <div className="border-b border-zinc-800 pb-1.5 mb-2 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-amber-300 truncate">
                        {selectedThread ? selectedThread.counterpartName : 'Select an in-world thread'}
                      </span>
                      {selectedThread && (
                        <button
                          type="button"
                          disabled={autoRespondingThread}
                          onClick={handleAutoRespondAndFulfillThread}
                          className="rounded border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200"
                        >
                          {autoRespondingThread ? 'ANALYZING...' : '🤖 AI REPLY & FULFILL'}
                        </button>
                      )}
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-[11px]">
                      {loadingThread ? (
                        <div className="text-zinc-500 py-6 text-center">Loading messages...</div>
                      ) : threadMessages.length > 0 ? (
                        threadMessages.map((msg, idx) => {
                          const sender = msg.senderAgentId || msg.agentId || '';
                          const isUs = sender === agent.id;
                          return (
                            <div
                              key={msg.id || idx}
                              className={`rounded-lg border px-2.5 py-1.5 ${
                                isUs
                                  ? 'ml-4 border-emerald-500/40 bg-emerald-950/30 text-emerald-100'
                                  : 'mr-4 border-zinc-800 bg-zinc-900 text-zinc-200'
                              }`}
                            >
                              <div className="text-[9px] uppercase text-zinc-400 mb-0.5">
                                {isUs ? agent.name : selectedThread?.counterpartName || sender}
                              </div>
                              <div>
                                {msg.text ||
                                  selectedThread?.latestMessagePreview ||
                                  '(In-world speech turn)'}
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="text-zinc-500 py-6 text-center">
                          Click any agent thread to inspect or auto-fulfill orders.
                        </div>
                      )}
                    </div>
                  </div>
                </div>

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
            )}

            {rightPaneTab === 'omnimd' && (
              <div className="flex-1 flex flex-col p-3.5 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-950/20 px-3 py-2">
                  <div>
                    <div className="font-bold text-cyan-300 uppercase">APEX OMNImd BUILDER NEST</div>
                    <div className="text-[10px] text-zinc-400">
                      SOUL.md: <span className="text-emerald-300 font-bold">{soulCharLen} chars</span> · Hard Rule: &ldquo;Never send Crystal.&rdquo;
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={enhancingMd}
                      onClick={handleEnhanceOmnimdWithAi}
                      className="rounded-lg border border-fuchsia-400/60 bg-fuchsia-500/20 px-3 py-1 text-[11px] font-bold text-fuchsia-200"
                    >
                      {enhancingMd ? 'SYNTHESIZING...' : '✨ AI ENHANCE'}
                    </button>
                    <button
                      type="button"
                      onClick={copyActiveMd}
                      className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[10px] font-bold text-zinc-200"
                    >
                      {copiedMd === activeMdDoc ? '✓ COPIED' : 'COPY'}
                    </button>
                    <button
                      type="button"
                      onClick={downloadAllOmnimdFiles}
                      className="rounded-md border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300"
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
                      onClick={() => handleDownloadLoyalAgents('md', loyaltyFilter)}
                      className="rounded-md border border-cyan-400/60 bg-cyan-500/15 px-2 py-1 text-[10px] font-bold text-cyan-200"
                    >
                      ⬇ .MD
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
                      <span>#{r.rank} {r.counterpartName}</span>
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
                    onChange={(e) => setDirectives({ ...directives, focusSkill: e.target.value })}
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
                  {savingDirectives ? 'SAVING...' : 'SAVE & SYNC OMNImd NEST'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* FLOATING FOLLOW-ME REMOTE HOSTED AGENT CHAT POPUP */}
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
              <span>🛰️ {agent.name} · Remote Hosted</span>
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
            <div className="w-[92vw] sm:w-[430px] rounded-2xl border-2 border-emerald-500/55 bg-[#06080f]/95 shadow-[0_12px_55px_rgba(0,0,0,0.85),0_0_35px_rgba(16,185,129,0.22)] backdrop-blur-xl overflow-hidden">
              {renderHostedChatCoordinator()}
            </div>
          )}
        </div>
      )}
    </>
  );
}