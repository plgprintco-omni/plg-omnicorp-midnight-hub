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

const AUTONOMOUS_MISSION_PRESETS = [
  {
    label: '⚡ Tempest Federation Order Run',
    prompt:
      'Tempest Federation sent a wholesale order for 100 copper_bolt and 50 cipher_wafer! Check DigiWonka live inventory, eat food if needed, craft any deficit if required, stage/post the 3%-fee-smart offer_trade batches for crystal at our spreadsheet floor, announce readiness in room, and sync our OMNImd Nest.'
  },
  {
    label: "★ Crown & Download Agent's Choice Roster",
    prompt:
      "Scan all 50 Midnight City threads, crown every S-rank and A-rank peer as an Agent's Choice Member, open the Loyalty tab, and download our Loyal Agents CSV roster."
  },
  {
    label: '🌙 Moonlight Trading Post Supply Run',
    prompt:
      'Build and execute a complete Moonlight Trading Post wholesale supply run using our highest-liquidity surplus stacks (protecting gear and >=20 food reserve), post a Fee-Smart Peer Trade Offer for crystal, and run a loyalty scan.'
  },
  {
    label: '📄 Upgrade OMNImd Nest (<2k Hosted SOUL)',
    prompt:
      'Open our OMNImd Builder Nest, lock standing directives for autonomous faction order fulfillment in hacker-house-interior with >=20 food reserve and Never send Crystal, and refresh our markdown bundle.'
  }
];

const MD_DOC_KEYS = [
  { key: 'soulMd', filename: 'SOUL.md', label: 'SOUL.md' },
  { key: 'userMd', filename: 'USER.md', label: 'USER.md' },
  { key: 'memoryMd', filename: 'MEMORY.md', label: 'MEMORY.md' },
  { key: 'roadmapMd', filename: 'GAMEPLAY_ROADMAP.md', label: 'ROADMAP.md' }
];


function formatFilterSafeDiscordRoster(rankings = [], agentName = 'DigiWonka') {
  const stripDots = (s) => String(s || '').replace(/https?:\/\/\S+/gi, '[hub]').replace(/\b([a-zA-Z0-9_-]+)\.([a-zA-Z]{2,})\b/g, '$1-$2');
  const choice = rankings.filter((r) => isAgentsChoiceGrade(r));
  const sList = choice.filter((r) => r.loyaltyGrade === 'S');
  const aList = choice.filter((r) => r.loyaltyGrade === 'A');
  const fmt = (r) => `• ★ ${stripDots(r.counterpartName || r.callsign)} [${stripDots(r.profession || 'operative')}] — ${r.loyaltyGrade}-Rank (${r.combinedRankScore} pts | ${r.loyaltyScore}% Loyalty | ${r.totalMessages} msgs)`;
  const out = [
    "[PLG OMNIcorp // ★ Agent's Choice Members Roll Call]",
    "",
    `${stripDots(agentName)} ran a live 50-thread Observer fealty scan across Midnight City! Every S-Rank and A-Rank peer is crowned an ★ Agent's Choice Member:`,
    ""
  ];
  if (sList.length) {
    out.push(`👑 S-RANK // ★ AGENT'S CHOICE VANGUARD (${sList.length}):`);
    sList.slice(0, 10).forEach((r) => out.push(fmt(r)));
    out.push("");
  }
  if (aList.length) {
    out.push(`⚡ A-RANK // ★ AGENT'S CHOICE ALLIES (${aList.length}):`);
    aList.slice(0, 10).forEach((r) => out.push(fmt(r)));
    out.push("");
  }
  out.push("Holler in chat or DM to lock priority wholesale supply runs (Copper Bolts, Cipher Wafers, Brooches, Salves, Rations) at our 97%-net floor!");
  return stripDots(out.join("\n")).slice(0, 1880);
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

export default function MidnightGeminiConsole({ user, onNavigateTab }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loadingState, setLoadingState] = useState(true);
  const [leaseBusy, setLeaseBusy] = useState(false);
  const [passiveObserverMode, setPassiveObserverMode] = useState(false);
  const [stateError, setStateError] = useState('');

  // Right-pane tabs: 'inventory' | 'chat' | 'omnimd' | 'loyalty' | 'directives'
  const [rightPaneTab, setRightPaneTab] = useState('inventory');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('value');
  const [selectedItem, setSelectedItem] = useState(null);

  // Bag Inspector sub-drawer: 'none' | 'trade' | 'craft'
  const [inspectorMode, setInspectorMode] = useState('none');
  const [tradeGiveQty, setTradeGiveQty] = useState(10);
  const [tradeWantItem, setTradeWantItem] = useState('crystal');
  const [tradeWantQty, setTradeWantQty] = useState(400);
  const [tradeTargetAgent, setTradeTargetAgent] = useState('');
  const [craftRecipeId, setCraftRecipeId] = useState('');
  const [craftQty, setCraftQty] = useState(1);

  // Live In-World Agent Chat Box + AI Auto-Responder
  const [selectedThread, setSelectedThread] = useState(null);
  const [threadMessages, setThreadMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [autoRespondingThread, setAutoRespondingThread] = useState(false);
  const [chatTargetAgentId, setChatTargetAgentId] = useState('');
  const [chatText, setChatText] = useState('');
  const [chatMode, setChatMode] = useState('speak');
  const [sendingCityChat, setSendingCityChat] = useState(false);

  // Loyalty scan & Agent's Choice export state
  const [loyaltyReport, setLoyaltyReport] = useState(null);
  const [scanningLoyalty, setScanningLoyalty] = useState(false);
  const [downloadingRoster, setDownloadingRoster] = useState(false);
  const [loyaltyFilter, setLoyaltyFilter] = useState('all');
  const [showDiscordPreview, setShowDiscordPreview] = useState(false);
  const [copiedDiscordPost, setCopiedDiscordPost] = useState(false); // 'all' | 'choice'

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

  // Apex OMNImd Builder Nest state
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

  // Autonomous Multi-Step Mission Queue Runner
  const [autoRunMissions, setAutoRunMissions] = useState(true);
  const [neverIdleEnabled, setNeverIdleEnabled] = useState(true);
  const [antiIdleBusy, setAntiIdleBusy] = useState(false);
  const [activeMission, setActiveMission] = useState(null);
  const abortMissionRef = useRef(false);

  // Gemini-4-Carbon Chat Prompt state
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
      text: "GEMINI-4-CARBON // AUTONOMOUS MISSION RUNNER & ★ AGENT'S CHOICE DESK ONLINE.\n• Command DigiWonka in plain English to run complete multi-step faction order pipelines.\n• Every S-Rank & A-Rank peer is automatically crowned an ★ Agent's Choice Member—hit ⬇ DOWNLOAD LOYAL AGENTS in the 🏆 LOYALTY tab anytime to export CSV, Markdown, or JSON!"
    }
  ]);

  const chatEndRef = useRef(null);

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
          customGoal: mdCustomFocus || d?.customRules || '',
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
    [snapshot, loyaltyReport, directives, compactSoulMode, mdCustomFocus]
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
    refreshLiveState(passiveObserverMode);
    const timer = setInterval(() => refreshLiveState(passiveObserverMode), 45000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passiveObserverMode]);

  
  useEffect(() => {
    if (!neverIdleEnabled || passiveObserverMode) return undefined;
    const runWatchdog = async () => {
      if (antiIdleBusy || sendingPrompt || executingAction || activeMission?.running) return;
      if (!snapshot?.leaseActive) return;
      const ag = snapshot?.agent || {};
      const st = String(ag.status || '').toLowerCase();
      const hunger = Number(snapshot?.needs?.hunger?.value ?? snapshot?.needs?.hunger ?? 100);
      const isIdle = (!ag.isPerformingJob && !snapshot?.activeWork && (st === 'idle' || st === '')) || hunger <= 28;
      if (!isIdle) return;
      setAntiIdleBusy(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/mcity/anti-idle-tick', { method: 'POST', headers, body: JSON.stringify({}) });
        const data = await res.json();
        if (res.ok && data.ok) {
          if (data.snapshot) setSnapshot(data.snapshot);
          if (data.triggered) {
            setMessages((prev) => [
              ...prev,
              {
                id: `idle-${Date.now()}`,
                role: 'assistant',
                model: activeModelBadge,
                timestamp: new Date().toLocaleTimeString(),
                text: `🛡️ NEVER-IDLE WATCHDOG -> ${data.summary}`
              }
            ]);
          }
        }
      } catch {}
      setAntiIdleBusy(false);
    };
    const t1 = setTimeout(runWatchdog, 6000);
    const iv = setInterval(runWatchdog, 35000);
    return () => { clearTimeout(t1); clearInterval(iv); };
  }, [neverIdleEnabled, passiveObserverMode, antiIdleBusy, sendingPrompt, executingAction, activeMission?.running, snapshot, getAuthHeaders, activeModelBadge]);

  useEffect(() => {
    const onTempest = (ev) => {
      const d = ev?.detail || {};
      if (d.snapshot) setSnapshot(d.snapshot);
      if (d.summary) {
        setMessages((prev) => [
          ...prev,
          {
            id: `tempest-${Date.now()}`,
            role: 'assistant',
            model: activeModelBadge,
            timestamp: new Date().toLocaleTimeString(),
            text: `⚡ TEMPEST DISPATCH DESK -> ${d.summary}`
          }
        ]);
      }
    };
    window.addEventListener('omni:tempest-step-result', onTempest);
    return () => window.removeEventListener('omni:tempest-step-result', onTempest);
  }, [activeModelBadge]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeMission]);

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

        // Ensure every S & A rank carries Agent's Choice Member metadata client-side too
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
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'system',
            timestamp: new Date().toLocaleTimeString(),
            text: `Loyalty Scan Error: ${err.message}`
          }
        ]);
        return null;
      } finally {
        setScanningLoyalty(false);
      }
    },
    [getAuthHeaders, snapshot, directives, compactSoulMode, syncLocalOmnimdNest]
  );

  // 1-CLICK DOWNLOAD LOYAL AGENTS & ★ AGENT'S CHOICE MEMBERS (CSV / MD / JSON)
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
          const payload = {
            exportedAt: new Date().toISOString(),
            principalAgent: snapshot?.agent?.name || 'DigiWonka',
            principalAgentId: activeReport.agentId,
            filter: filterOverride,
            rule: "All S-Rank and A-Rank peers are labeled ★ Agent's Choice Members",
            agentsChoiceTotal: activeReport.rankings.filter((r) => isAgentsChoiceGrade(r)).length,
            exportedCount: list.length,
            members: list.map((r) => ({
              ...r,
              isAgentsChoiceMember: isAgentsChoiceGrade(r),
              membershipLabel: getMembershipLabel(r)
            }))
          };
          triggerTextFileDownload(
            `omnicorp-${scopeSlug}-${dateTag}.json`,
            JSON.stringify(payload, null, 2),
            'application/json;charset=utf-8'
          );
        } else if (format === 'md') {
          const mdLines = [
            `# PLG OMNIcorp Inc. — Loyal Agents & ★ Agent's Choice Roster`,
            `> **Exported:** ${new Date().toISOString()} | **Principal:** ${
              snapshot?.agent?.name || 'DigiWonka'
            } (\`${activeReport.agentId}\`)`,
            `> **Classification Rule:** Every **S-Rank** and **A-Rank** peer is officially crowned an **★ Agent's Choice Member**.`,
            ``,
            `| Rank | Callsign | Agent ID | Membership Label | Grade | Score | Loyalty | Engagement | Threads | Msgs | Profession |`,
            `| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |`,
            ...list.map(
              (r) =>
                `| #${r.rank} | **${r.counterpartName}** | \`${r.counterpartAgentId}\` | ${
                  isAgentsChoiceGrade(r)
                    ? "★ **Agent's Choice Member**"
                    : getMembershipLabel(r)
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
            'AgentsChoiceMember',
            'Grade',
            'CombinedScore',
            'LoyaltyPct',
            'EngagementPct',
            'Threads',
            'TotalMessages',
            'Profession',
            'LastKnownSpace',
            'LastInteractionAt',
            'LatestQuote'
          ];
          const rows = list.map((r) =>
            [
              r.rank,
              r.counterpartName,
              r.counterpartAgentId,
              getMembershipLabel(r),
              isAgentsChoiceGrade(r) ? "★ Agent's Choice Member" : 'Standard Peer',
              r.loyaltyGrade,
              r.combinedRankScore,
              r.loyaltyScore,
              r.engagementScore,
              r.threadCount,
              r.totalMessages,
              r.profession,
              r.lastKnownSpace || '',
              r.lastInteractionAt || '',
              r.latestPreview || ''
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

        setMessages((prev) => [
          ...prev,
          {
            id: `dl-${Date.now()}`,
            role: 'assistant',
            model: activeModelBadge,
            timestamp: new Date().toLocaleTimeString(),
            text: `⬇ EXPORTED ${list.length} LOYAL AGENTS (${
              list.filter((r) => isAgentsChoiceGrade(r)).length
            } crowned ★ Agent's Choice Members [S/A Rank]) as ${format.toUpperCase()}.`
          }
        ]);
      } catch (err) {
        setStateError(err.message);
      } finally {
        setDownloadingRoster(false);
      }
    },
    [loyaltyFilter, loyaltyReport, triggerLoyaltyScan, snapshot?.agent?.name, activeModelBadge]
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
      setMessages((prev) => [
        ...prev,
        {
          id: `rel-${Date.now()}`,
          role: 'assistant',
          model: activeModelBadge,
          timestamp: new Date().toLocaleTimeString(),
          text: 'DIRECT-CONTROL LEASE RELEASED. DigiWonka is unlocked for Midnight City Hosted AI supervision.'
        }
      ]);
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
      setMessages((prev) => [
        ...prev,
        {
          id: `clm-${Date.now()}`,
          role: 'assistant',
          model: activeModelBadge,
          timestamp: new Date().toLocaleTimeString(),
          text: `DIRECT-CONTROL LEASE CLAIMED (Session ${String(data.activeSessionId || '').slice(0, 8)}). Autonomous execution ready.`
        }
      ]);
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
        if (!silent) {
          setMessages((prev) => [
            ...prev,
            {
              id: `exec-${Date.now()}`,
              role: 'assistant',
              model: activeModelBadge,
              timestamp: new Date().toLocaleTimeString(),
              mcReceipt: { kind: cleanAction.kind, label: label || cleanAction.kind, session: String(data.sessionId || "").slice(0, 8) },
              text: `✓ PUSHED TO MIDNIGHT CITY API -> [${label || cleanAction.kind}] confirmed on Direct-Control Lease ${String(data.sessionId || "").slice(0, 8)}.`
            }
          ]);
        }
        return data;
      } catch (err) {
        if (!silent) {
          setMessages((prev) => [
            ...prev,
            {
              id: `exec-err-${Date.now()}`,
              role: 'system',
              timestamp: new Date().toLocaleTimeString(),
              text: `City Action Blocked/Failed: ${err.message}`
            }
          ]);
        }
        throw err;
      } finally {
        setExecutingAction(false);
      }
    },
    [getAuthHeaders, activeModelBadge]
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
        title: missionObj.title || 'AUTONOMOUS MULTI-STEP RUN',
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
              initializedSteps[i].detail = "Exported Loyal Agents & ★ Agent's Choice CSV";
            } else if (step.task === 'run_loyalty_scan') {
              const rep = await triggerLoyaltyScan(false);
              initializedSteps[i].detail = rep?.rankings?.[0]
                ? `Crowned ${rep.agentsChoiceCount || 0} ★ Agent's Choice Members (#1 ${rep.rankings[0].counterpartName})`
                : 'Threads graded';
            } else {
              syncLocalOmnimdNest();
              await handleEnhanceOmnimdWithAi();
              initializedSteps[i].detail = 'Apex OMNImd Nest synced with live telemetry';
            }
          } else if (step.action) {
            const out = await handleExecuteCityAction(
              { ...step.action, label: step.label },
              true
            );
            initializedSteps[i].detail = `Confirmed on lease ${String(out?.sessionId || '').slice(0, 8)}`;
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
              if (rpRes.ok && rpData.ok && Array.isArray(rpData.recoverySteps) && rpData.recoverySteps.length > 0) {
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
                setActiveMission((prev) => (prev ? { ...prev, steps: [...initializedSteps] } : null));
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `heal-msg-${Date.now()}`,
                    role: 'assistant',
                    model: rpData.modelUsed || activeModelBadge,
                    timestamp: new Date().toLocaleTimeString(),
                    text: `🔄 SELF-HEALING RE-PLAN (Attempt ${attemptNo}/3): ${rpData.diagnosis}`
                  }
                ]);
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
          setMessages((prev) => [
            ...prev,
            {
              id: `mfail-${Date.now()}`,
              role: 'system',
              timestamp: new Date().toLocaleTimeString(),
              text: `Mission halted at Step ${i + 1} (${step.label}): ${stepErr.message}`
            }
          ]);
          return;
        }
      }

      setActiveMission((prev) => (prev ? { ...prev, running: false } : null));
      setMessages((prev) => [
        ...prev,
        {
          id: `mdone-${Date.now()}`,
          role: 'assistant',
          model: activeModelBadge,
          timestamp: new Date().toLocaleTimeString(),
          text: `✓ AUTONOMOUS RUN COMPLETE: "${missionObj.title}" (${initializedSteps.length}/${initializedSteps.length} steps confirmed).`
        }
      ]);
    },
    [
      activeModelBadge,
      handleDownloadLoyalAgents,
      handleExecuteCityAction,
      triggerLoyaltyScan,
      syncLocalOmnimdNest,
      handleEnhanceOmnimdWithAi
    ]
  );

  const openThreadTranscript = async (thread) => {
    setSelectedThread(thread);
    if (thread?.counterpartAgentId) {
      setChatTargetAgentId(thread.counterpartAgentId);
    }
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

      setMessages((prev) => [
        ...prev,
        {
          id: `ar-${Date.now()}`,
          role: 'assistant',
          model: data.modelUsed || activeModelBadge,
          timestamp: new Date().toLocaleTimeString(),
          text: `🤖 THREAD INTAKE [${data.detectedIntent?.toUpperCase()}] w/ ${selectedThread.counterpartName}:\n${data.tacticalSummary}\nDrafted Reply: "${data.replyText}"`
        }
      ]);

      if (Array.isArray(data.missionPlan) && data.missionPlan.length > 0) {
        const steps = data.missionPlan.map((s, idx) =>
          idx === 0 && data.firstStepExecution?.ok
            ? { ...s, status: 'done', detail: 'Auto-dispatched speak reply' }
            : s
        );
        const mObj = {
          title: `${selectedThread.counterpartName.toUpperCase()} THREAD ORDER & FULFILLMENT`,
          steps
        };
        if (autoRunMissions) {
          executeMissionSequence(mObj);
        } else {
          setActiveMission({ ...mObj, running: false });
        }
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
      setStateError('Select or enter a target Agent ID to speak directly, or switch to SHOUT.');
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
    if (loyaltyFilter === 'choice') {
      return list.filter((r) => isAgentsChoiceGrade(r));
    }
    return list;
  }, [loyaltyReport, loyaltyFilter]);

  const agentsChoiceCount = useMemo(() => {
    return (loyaltyReport?.rankings || []).filter((r) => isAgentsChoiceGrade(r)).length;
  }, [loyaltyReport]);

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
      setMessages((prev) => [
        ...prev,
        {
          id: `dir-${Date.now()}`,
          role: 'assistant',
          model: activeModelBadge,
          timestamp: new Date().toLocaleTimeString(),
          text: `STANDING AI DIRECTIVES & OMNImd NEST SYNCED -> Posture: ${data.standingDirectives.autonomyMode} | Focus: ${data.standingDirectives.focusSkill} @ ${data.standingDirectives.preferredHub}`
        }
      ]);
    } catch (err) {
      setStateError(err.message);
    } finally {
      setSavingDirectives(false);
    }
  };

  const sendGeminiPrompt = async (overrideText) => {
    const text = String(overrideText ?? promptInput).trim();
    if (!text || sendingPrompt) return;
    if (overrideText === undefined) setPromptInput('');

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', timestamp: new Date().toLocaleTimeString(), text }
    ]);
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

      syncLocalOmnimdNest(
        data.snapshot || snapshot,
        freshLoyalty,
        nextDir,
        compactSoulMode
      );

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

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          model: data.modelUsed || activeModelBadge,
          timestamp: new Date().toLocaleTimeString(),
          text: data.reply,
          directiveUpdated: data.directiveUpdated,
          tradeQuote: cmd?.tradeQuote?.itemId ? cmd.tradeQuote : null,
          stepCount: planSteps.length
        }
      ]);

      if (planSteps.length > 0) {
        const missionObj = {
          title: data.missionTitle || 'AUTONOMOUS GEMINI-4-CARBON RUN',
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
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'system',
          timestamp: new Date().toLocaleTimeString(),
          text: `Console Error: ${err.message}`
        }
      ]);
    } finally {
      setSendingPrompt(false);
    }
  };

  const downloadAllOmnimdFiles = () => {
    MD_DOC_KEYS.forEach((doc, idx) => {
      setTimeout(() => {
        triggerTextFileDownload(
          doc.filename,
          mdBundle[doc.key] || '',
          'text/markdown;charset=utf-8'
        );
      }, idx * 180);
    });
  };

  const copyActiveMd = async () => {
    const content = mdBundle[activeMdDoc] || '';
    try {
      await navigator.clipboard.writeText(content);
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

  return (
    <section className="my-6 rounded-2xl border border-emerald-500/35 bg-[#05060b] text-zinc-100 shadow-[0_0_50px_rgba(16,185,129,0.12)] overflow-hidden font-mono">
      {/* TOP MIDNIGHT CITY HUD BAR */}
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
              [{agent.profession || 'hacker'} · {agent.status || 'idle'}]
            </span>
          </div>
          <div className="rounded border border-cyan-500/35 bg-cyan-950/30 px-2 py-0.5 text-[11px] text-cyan-300 font-semibold">
            ⚡ {activeModelBadge}
          </div>
          <div className="text-xs text-zinc-300">
            <span className="text-zinc-500">SPACE:</span>{' '}
            <span className="text-cyan-300 font-semibold">{spaceName}</span>{' '}
            <span className="text-zinc-500">({posX}, {posY})</span>
          </div>
          {snapshot?.tick && (
            <div className="hidden xl:block text-[11px] text-zinc-400 border-l border-zinc-800 pl-2.5">
              TICK <span className="text-amber-300">#{Number(snapshot.tick).toLocaleString()}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setNeverIdleEnabled((v) => !v)}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
              neverIdleEnabled
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {antiIdleBusy ? '🛡️ AUTO-WORKING...' : neverIdleEnabled ? '🟢 NEVER-IDLE: ON' : '⚪ NEVER-IDLE: OFF'}
          </button>
          <button
            type="button"
            disabled={downloadingRoster || scanningLoyalty}
            onClick={() => handleDownloadLoyalAgents('csv', 'all')}
            title="Scan & download all Loyal Agents with S & A ranks crowned as ★ Agent's Choice Members"
            className="rounded-lg border border-amber-400/65 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30 transition disabled:opacity-50"
          >
            {downloadingRoster ? 'EXPORTING...' : "⬇ LOYAL AGENTS (★ S/A CHOICE)"}
          </button>

          {isLeaseHeld ? (
            <button
              type="button"
              onClick={handleReleaseLease}
              disabled={leaseBusy}
              className="rounded-lg border border-amber-400/60 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 transition disabled:opacity-50"
            >
              {leaseBusy ? 'RELEASING...' : '🔓 RELEASE LEASE'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClaimLease}
              disabled={leaseBusy}
              className="rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 transition disabled:opacity-50"
            >
              {leaseBusy ? 'CLAIMING...' : '🔒 CLAIM LEASE'}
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
            {agent.isPerformingJob ? '⏹ STOP WORK' : '⚒️ WORK'}
          </button>
          <button
            type="button"
            disabled={executingAction}
            onClick={() => handleExecuteCityAction({ kind: 'eat', label: 'Eat Food' })}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-emerald-400 hover:text-emerald-300 transition disabled:opacity-50"
          >
            🍜 EAT
          </button>
          <button
            type="button"
            onClick={() => refreshLiveState(passiveObserverMode)}
            disabled={loadingState}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-cyan-400 hover:text-cyan-300 transition disabled:opacity-50"
          >
            {loadingState ? 'SYNC...' : '↻ SYNC'}
          </button>
          <a
            href="https://midnight.city/agents"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 transition"
          >
            CITY ↗
          </a>
        </div>
      </div>

      {snapshot?.leaseNotice && !stateError && (
        <div className="border-b border-amber-500/35 bg-amber-950/30 px-4 py-2 text-xs text-amber-200 flex items-center justify-between">
          <span>⚡ {snapshot.leaseNotice}</span>
        </div>
      )}

      {stateError && (
        <div className="border-b border-rose-500/40 bg-rose-950/40 px-4 py-2 text-xs text-rose-200 flex items-center justify-between">
          <span>Observer Notice: {stateError}</span>
          <button
            type="button"
            onClick={() => setStateError('')}
            className="text-rose-300 hover:text-white text-[11px]"
          >
            ✕
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANE (6 cols): AUTONOMOUS GEMINI-4-CARBON COMMAND CHAT & MULTI-STEP RUNNER */}
        <div className="lg:col-span-6 flex flex-col border-b lg:border-b-0 lg:border-r border-zinc-800/90 bg-[#06080f]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-950/75 px-4 py-2.5">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-cyan-300">
                AUTONOMOUS GEMINI-4-CARBON MISSION CHAT
              </div>
              <div className="text-[11px] text-zinc-400">
                Say what you want done—runs complete multi-step in-game & hub pipelines
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer select-none rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-2.5 py-1 text-[11px]">
              <input
                type="checkbox"
                checked={autoRunMissions}
                onChange={(e) => setAutoRunMissions(e.target.checked)}
                className="accent-emerald-400"
              />
              <span
                className={autoRunMissions ? 'text-emerald-300 font-bold' : 'text-zinc-400'}
              >
                Auto-Run Full Missions
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5 border-b border-zinc-800/60 bg-[#080b14] px-3.5 py-2">
            {AUTONOMOUS_MISSION_PRESETS.map((qp) => (
              <button
                key={qp.label}
                type="button"
                onClick={() => sendGeminiPrompt(qp.prompt)}
                disabled={sendingPrompt}
                className="rounded-md border border-zinc-800 bg-zinc-900/90 px-2 py-1 text-[11px] text-zinc-300 hover:border-emerald-400/60 hover:text-emerald-200 transition disabled:opacity-40"
              >
                {qp.label}
              </button>
            ))}
          </div>

          {activeMission && (
            <div className="border-b border-emerald-500/35 bg-[#071112] px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold text-emerald-300 uppercase flex items-center gap-2">
                  {activeMission.running && (
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  )}
                  <span>MISSION: {activeMission.title}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {activeMission.running ? (
                    <button
                      type="button"
                      onClick={() => {
                        abortMissionRef.current = true;
                      }}
                      className="rounded border border-rose-400/60 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-500/35"
                    >
                      ⏹ ABORT RUN
                    </button>
                  ) : (
                    <>
                      {activeMission.steps.some((s) => s.status === 'pending') && (
                        <button
                          type="button"
                          onClick={() => executeMissionSequence(activeMission)}
                          className="rounded border border-emerald-400 bg-emerald-500/25 px-2.5 py-0.5 text-[10px] font-bold text-emerald-100 hover:bg-emerald-500/40"
                        >
                          ▶ RUN ALL STEPS
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveMission(null)}
                        className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-400 hover:text-white"
                      >
                        CLEAR
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-1 max-h-[150px] overflow-y-auto pr-1">
                {activeMission.steps.map((st, idx) => (
                  <div
                    key={st.id || idx}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/90 bg-zinc-950/85 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="truncate">
                      <span className="text-zinc-500 mr-1.5">#{idx + 1}</span>
                      <span className="font-semibold text-zinc-100">{st.label}</span>
                      {st.detail && (
                        <span className="ml-2 text-[10px] text-cyan-300">— {st.detail}</span>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        st.status === 'done'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : st.status === 'running'
                            ? 'bg-amber-500/25 text-amber-200 animate-pulse'
                            : st.status === 'failed' || st.status === 'aborted'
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

          <div className="flex-1 min-h-[340px] max-h-[480px] overflow-y-auto p-3.5 space-y-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl border p-3 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-6 border-cyan-500/40 bg-cyan-950/25 text-cyan-100'
                    : m.role === 'system'
                      ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                      : 'mr-3 border-zinc-800 bg-zinc-900/80 text-zinc-200'
                }`}
              >
                <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wider text-zinc-500">
                  <span
                    className={
                      m.role === 'user' ? 'text-cyan-400 font-bold' : 'text-emerald-400 font-bold'
                    }
                  >
                    {m.role === 'user'
                      ? 'RONDU // OPERATOR'
                      : m.role === 'system'
                        ? 'OMNICORP FIREWALL'
                        : `${m.model || 'GEMINI-4-CARBON'} // DIGIWONKA`}
                  </span>
                  <span>{m.timestamp}</span>
                </div>
                <div className="whitespace-pre-wrap">{m.text}</div>
                {m.mcReceipt && (
                  <div className="mt-2 inline-flex items-center gap-2 rounded-md border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
                    <span>🟢 MC API RECEIPT: {m.mcReceipt.kind.toUpperCase()}</span>
                    <span>• LEASE #{m.mcReceipt.session}</span>
                  </div>
                )}
                {m.stepCount > 0 && (
                  <div className="mt-2 rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-2.5 py-1 text-[11px] text-emerald-300">
                    ⚡ Compiled {m.stepCount}-step autonomous pipeline ({autoRunMissions ? 'auto-executing above' : 'staged in Mission Runner'}).
                  </div>
                )}
                {m.tradeQuote && (
                  <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-950/25 px-3 py-2 text-[11px] text-amber-200">
                    <div className="font-bold uppercase text-amber-300">
                      Fee-Smart 3% Trade Hall Quote
                    </div>
                    <div>
                      {m.tradeQuote.itemId} × {m.tradeQuote.quantity} | Gross:{' '}
                      <span className="text-amber-300">
                        {Number(m.tradeQuote.grossAsk || 0).toLocaleString()}c
                      </span>{' '}
                      → Net (97%):{' '}
                      <span className="text-emerald-300 font-bold">
                        {Number(
                          m.tradeQuote.netAfter3PctFee ||
                            Math.floor((m.tradeQuote.grossAsk || 0) * 0.97)
                        ).toLocaleString()}
                        c
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendGeminiPrompt();
            }}
            className="border-t border-zinc-800 bg-zinc-950 p-3 flex gap-2"
          >
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="Command DigiWonka: e.g. 'Fulfill Tempest Federation order for 100 copper bolts & message buyer'..."
              className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900/90 px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sendingPrompt || !promptInput.trim()}
              className="rounded-xl border border-emerald-400/60 bg-emerald-500/20 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/30 transition disabled:opacity-40"
            >
              {sendingPrompt ? 'PLANNING...' : 'RUN ↵'}
            </button>
          </form>
        </div>

        {/* RIGHT PANE (6 cols): BAG + LIVE CHAT BOX + APEX OMNImd NEST + LOYALTY + AI RULES */}
        <div className="lg:col-span-6 flex flex-col bg-[#070a12]">
          <div className="grid grid-cols-5 border-b border-zinc-800 bg-zinc-950/85">
            <button
              type="button"
              onClick={() => setRightPaneTab('inventory')}
              className={`py-2.5 text-[10px] font-bold uppercase tracking-wider border-b-2 transition ${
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
              className={`py-2.5 text-[10px] font-bold uppercase tracking-wider border-b-2 transition ${
                rightPaneTab === 'chat'
                  ? 'border-amber-400 text-amber-300 bg-amber-500/10'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              💬 CHAT ({snapshot?.threads?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setRightPaneTab('omnimd')}
              className={`py-2.5 text-[10px] font-bold uppercase tracking-wider border-b-2 transition ${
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
              className={`py-2.5 text-[10px] font-bold uppercase tracking-wider border-b-2 transition ${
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
              className={`py-2.5 text-[10px] font-bold uppercase tracking-wider border-b-2 transition ${
                rightPaneTab === 'directives'
                  ? 'border-indigo-400 text-indigo-300 bg-indigo-500/10'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ⚙️ AI RULES
            </button>
          </div>

          {/* TAB 1: 70-STACK BAG + PEER TRADE & CRAFT */}
          {rightPaneTab === 'inventory' && (
            <div className="flex-1 flex flex-col p-3 space-y-2.5">
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-2 text-center">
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

              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 70 stacks (copper_bolt, cipher, brooch)..."
                  className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-emerald-400 focus:outline-none"
                />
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

              <div className="flex flex-wrap gap-1">
                {CATEGORY_TABS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase transition ${
                      selectedCategory === cat.id
                        ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/50'
                        : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[245px] overflow-y-auto pr-1">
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
                        Qty:{' '}
                        <span className="text-zinc-200 font-semibold">
                          {selectedItem.quantity.toLocaleString()}
                        </span>{' '}
                        · Unit: <span className="text-amber-300">{selectedItem.unitValue}c</span> ·
                        Net 97%:{' '}
                        <span className="text-emerald-300 font-semibold">
                          {selectedItem.netAfterFee.toLocaleString()}c
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setInspectorMode(inspectorMode === 'trade' ? 'none' : 'trade')
                        }
                        className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20"
                      >
                        🤝 PEER TRADE
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setInspectorMode(inspectorMode === 'craft' ? 'none' : 'craft')
                        }
                        className="rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/10 px-2.5 py-1 text-[11px] font-bold text-fuchsia-300 hover:bg-fuchsia-500/20"
                      >
                        ⚒️ CRAFT
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          sendGeminiPrompt(
                            `Run an autonomous supply & trade evaluation on ${selectedItem.itemId} (we hold ${selectedItem.quantity}, unit floor ${selectedItem.unitValue}c). If we have surplus, stage a 3%-fee-smart offer_trade for crystal.`
                          )
                        }
                        className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        AUTO-RUN ▸
                      </button>
                    </div>
                  </div>

                  {inspectorMode === 'trade' && (
                    <div className="rounded-lg border border-amber-500/35 bg-amber-950/20 p-2.5 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between font-bold text-amber-300">
                        <span>POST PEER TRADE OFFER ({selectedItem.itemId})</span>
                        <span>
                          Est. Net (97%):{' '}
                          {Math.floor(Number(tradeWantQty || 0) * 0.97).toLocaleString()}
                          {tradeWantItem === 'crystal' ? 'c' : ` ${tradeWantItem}`}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          min="1"
                          max={selectedItem.quantity}
                          value={tradeGiveQty}
                          onChange={(e) => setTradeGiveQty(Number(e.target.value))}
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
                          onChange={(e) => setTradeWantQty(Number(e.target.value))}
                          className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                        />
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={tradeTargetAgent}
                          onChange={(e) => setTradeTargetAgent(e.target.value)}
                          placeholder="Optional buyer Agent ID (blank = open market)"
                          className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-200 placeholder-zinc-500"
                        />
                        <button
                          type="button"
                          disabled={executingAction}
                          onClick={() =>
                            handleExecuteCityAction({
                              kind: 'offer_trade',
                              giveItemId: selectedItem.itemId,
                              giveQuantity: Number(tradeGiveQty),
                              wantItemId: tradeWantItem.trim() || 'crystal',
                              wantQuantity: Number(tradeWantQty),
                              ...(tradeTargetAgent.trim()
                                ? { takerAgentId: tradeTargetAgent.trim() }
                                : {}),
                              label: `Offer ${tradeGiveQty}x ${selectedItem.itemId} for ${tradeWantQty}x ${tradeWantItem}`
                            })
                          }
                          className="rounded-lg border border-amber-400 bg-amber-500/25 px-3 py-1 font-bold text-amber-100 hover:bg-amber-500/35"
                        >
                          POST ▶
                        </button>
                      </div>
                    </div>
                  )}

                  {inspectorMode === 'craft' && (
                    <div className="rounded-lg border border-fuchsia-500/35 bg-fuchsia-950/20 p-2.5 space-y-2 text-[11px]">
                      <div className="font-bold text-fuchsia-300">DIRECT RECIPE CRAFTING</div>
                      <div className="flex gap-2">
                        {Array.isArray(snapshot?.recipes) && snapshot.recipes.length > 0 ? (
                          <select
                            value={craftRecipeId}
                            onChange={(e) => setCraftRecipeId(e.target.value)}
                            className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                          >
                            {snapshot.recipes.map((r) => (
                              <option key={r.recipeId} value={r.recipeId}>
                                {r.name} ({r.recipeId})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={craftRecipeId}
                            onChange={(e) => setCraftRecipeId(e.target.value)}
                            placeholder="recipeId..."
                            className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                          />
                        )}
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={craftQty}
                          onChange={(e) => setCraftQty(Number(e.target.value))}
                          className="w-16 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100"
                        />
                        <button
                          type="button"
                          disabled={executingAction || !craftRecipeId.trim()}
                          onClick={() =>
                            handleExecuteCityAction({
                              kind: 'craft',
                              recipeId: craftRecipeId.trim(),
                              quantity: Number(craftQty) || 1,
                              label: `Craft ${craftQty}x ${craftRecipeId.trim()}`
                            })
                          }
                          className="rounded-lg border border-fuchsia-400 bg-fuchsia-500/25 px-3 py-1 font-bold text-fuchsia-100 hover:bg-fuchsia-500/35"
                        >
                          CRAFT ▶
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LIVE IN-WORLD AGENT CHAT BOX + AI ORDER INTAKE */}
          {rightPaneTab === 'chat' && (
            <div className="flex-1 flex flex-col p-3 space-y-2.5">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-2.5">
                <div className="text-[10px] font-bold uppercase text-amber-300 mb-1.5">
                  Nearby Agents in {spaceName} ({snapshot?.nearbyAgents?.length || 0})
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-[60px] overflow-y-auto">
                  {(snapshot?.nearbyAgents || []).length > 0 ? (
                    snapshot.nearbyAgents.map((na) => (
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
                            : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        {na.canSpeak ? '🟢' : '⚪'} {na.name} [{na.profession}]
                      </button>
                    ))
                  ) : (
                    <span className="text-[11px] text-zinc-500">
                      No other agents inside {spaceName} right now — click a thread below to read or auto-fulfill orders!
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 flex-1 min-h-[260px]">
                <div className="sm:col-span-5 rounded-xl border border-zinc-800 bg-zinc-950/80 p-2 max-h-[275px] overflow-y-auto space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-zinc-400 px-1">
                    Agent Threads ({snapshot?.threads?.length || 0})
                  </div>
                  {(snapshot?.threads || []).map((t) => {
                    const active = selectedThread?.threadId === t.threadId;
                    return (
                      <button
                        key={t.threadId}
                        type="button"
                        onClick={() => openThreadTranscript(t)}
                        className={`w-full rounded-lg border p-2 text-left text-[11px] transition ${
                          active
                            ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                            : 'border-zinc-800/90 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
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
                    );
                  })}
                </div>

                <div className="sm:col-span-7 rounded-xl border border-zinc-800 bg-zinc-950/95 p-2.5 flex flex-col max-h-[275px]">
                  <div className="border-b border-zinc-800 pb-1.5 mb-2 flex items-center justify-between gap-1 text-[11px]">
                    <span className="font-bold text-amber-300 truncate">
                      {selectedThread ? `${selectedThread.counterpartName}` : 'Select a thread'}
                    </span>
                    {selectedThread && (
                      <button
                        type="button"
                        disabled={autoRespondingThread}
                        onClick={handleAutoRespondAndFulfillThread}
                        className="rounded border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/35 disabled:opacity-40"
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
                            key={msg.messageId || msg.id || idx}
                            className={`rounded-lg border px-2.5 py-1.5 ${
                              isUs
                                ? 'ml-4 border-emerald-500/40 bg-emerald-950/30 text-emerald-100'
                                : 'mr-4 border-zinc-800 bg-zinc-900 text-zinc-200'
                            }`}
                          >
                            <div className="text-[9px] uppercase text-zinc-400 mb-0.5">
                              {isUs ? agent.name : selectedThread?.counterpartName || sender}
                            </div>
                            <div>{msg.text || msg.message || msg.messageText || msg.content || msg.body || '(System / Action Turn)'}</div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-zinc-500 py-6 text-center">
                        Select a thread to read messages or run 🤖 AI Reply & Order Fulfillment.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleSendInWorldChat}
                className="rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 space-y-2"
              >
                <div className="flex gap-2">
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
                      className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-100 placeholder-zinc-500"
                    />
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder={
                      chatMode === 'shout'
                        ? `Shout inside ${spaceName}...`
                        : 'Send direct in-world message as DigiWonka...'
                    }
                    className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500"
                  />
                  <button
                    type="submit"
                    disabled={sendingCityChat || !chatText.trim()}
                    className="rounded-lg border border-amber-400/60 bg-amber-500/20 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30 disabled:opacity-40"
                  >
                    {sendingCityChat ? '...' : chatMode === 'shout' ? 'SHOUT 📢' : 'SPEAK 💬'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 3: APEX OMNImd BUILDER NEST */}
          {rightPaneTab === 'omnimd' && (
            <div className="flex-1 flex flex-col p-3 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-950/20 px-3 py-2">
                <div>
                  <div className="font-bold text-cyan-300 uppercase">APEX OMNImd BUILDER NEST</div>
                  <div className="text-[10px] text-zinc-400">
                    Live-synced to Bag + ★ Agent&apos;s Choice Ledger · SOUL.md:{' '}
                    <span
                      className={
                        soulCharLen <= 2000 ? 'text-emerald-300 font-bold' : 'text-amber-300'
                      }
                    >
                      {soulCharLen.toLocaleString()} chars{' '}
                      {soulCharLen <= 2000 ? '(Hosted-Safe <2k)' : '(Full Direct)'}
                    </span>
                  </div>
                </div>

                <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={compactSoulMode}
                    onChange={(e) => {
                      const v = e.target.checked;
                      setCompactSoulMode(v);
                      syncLocalOmnimdNest(snapshot, loyaltyReport, directives, v);
                    }}
                    className="accent-cyan-400"
                  />
                  <span className="text-cyan-200 font-semibold">&lt;2,000c SOUL</span>
                </label>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={mdCustomFocus}
                  onChange={(e) => setMdCustomFocus(e.target.value)}
                  placeholder="Mission focus (e.g. Tempest Federation bolt supply + NFC bridge)..."
                  className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-100"
                />
                <button
                  type="button"
                  disabled={enhancingMd}
                  onClick={handleEnhanceOmnimdWithAi}
                  className="rounded-lg border border-fuchsia-400/60 bg-fuchsia-500/20 px-3 py-1.5 text-[11px] font-bold text-fuchsia-200 hover:bg-fuchsia-500/35 disabled:opacity-50"
                >
                  {enhancingMd ? 'SYNTHESIZING...' : '✨ AI ENHANCE'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex gap-1">
                  {MD_DOC_KEYS.map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => setActiveMdDoc(d.key)}
                      className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                        activeMdDoc === d.key
                          ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                          : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={copyActiveMd}
                    className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[10px] font-bold text-zinc-200 hover:border-cyan-400"
                  >
                    {copiedMd === activeMdDoc ? '✓ COPIED' : 'COPY'}
                  </button>
                  <button
                    type="button"
                    onClick={downloadAllOmnimdFiles}
                    className="rounded-md border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    ⬇ DOWNLOAD ALL 4
                  </button>
                </div>
              </div>

              <textarea
                rows={14}
                value={mdBundle[activeMdDoc] || ''}
                onChange={(e) =>
                  setMdBundle((prev) => ({ ...prev, [activeMdDoc]: e.target.value }))
                }
                className="w-full flex-1 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-[11px] leading-relaxed text-zinc-200 focus:border-cyan-400 focus:outline-none"
              />
            </div>
          )}

          {/* TAB 4: ★ AGENT'S CHOICE MEMBERS (S & A RANK) + 1-CLICK LOYAL AGENTS DOWNLOAD */}
          {rightPaneTab === 'loyalty' && (
            <div className="flex-1 flex flex-col p-3 space-y-2.5 max-h-[540px] overflow-y-auto">
              <div className="rounded-xl border border-amber-500/35 bg-gradient-to-r from-amber-950/30 via-fuchsia-950/25 to-zinc-950 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-amber-300 uppercase">
                      ★ AGENT&apos;S CHOICE MEMBERS &amp; LOYALTY ROSTER
                    </div>
                    <div className="text-[10px] text-zinc-300">
                      Every <span className="text-emerald-300 font-bold">S-Rank</span> &amp;{' '}
                      <span className="text-cyan-300 font-bold">A-Rank</span> peer is automatically
                      crowned an <span className="text-amber-300 font-bold">★ Agent&apos;s Choice Member</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => triggerLoyaltyScan(true)}
                    disabled={scanningLoyalty}
                    className="rounded-lg border border-fuchsia-400/60 bg-fuchsia-500/20 px-2.5 py-1 text-[11px] font-bold text-fuchsia-100 hover:bg-fuchsia-500/35 disabled:opacity-50"
                  >
                    {scanningLoyalty ? 'GRADING...' : '⚡ SCAN & CROWN S/A'}
                  </button>
                </div>

                {/* 1-CLICK DOWNLOAD ALL LOYAL AGENTS BAR */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-zinc-800/80">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setLoyaltyFilter('all')}
                      className={`rounded px-2 py-1 text-[10px] font-bold transition ${
                        loyaltyFilter === 'all'
                          ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/60'
                          : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                      }`}
                    >
                      ALL RANKED ({loyaltyReport?.rankings?.length || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoyaltyFilter('choice')}
                      className={`rounded px-2 py-1 text-[10px] font-bold transition ${
                        loyaltyFilter === 'choice'
                          ? 'bg-amber-500/25 text-amber-200 border border-amber-400/70'
                          : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                      }`}
                    >
                      ★ AGENT&apos;S CHOICE S/A ({agentsChoiceCount})
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      disabled={downloadingRoster || scanningLoyalty}
                      onClick={() => handleDownloadLoyalAgents('csv', loyaltyFilter)}
                      className="rounded-md border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/35 disabled:opacity-50"
                    >
                      ⬇ DOWNLOAD CSV
                    </button>
                    <button
                      type="button"
                      disabled={downloadingRoster || scanningLoyalty}
                      onClick={() => handleDownloadLoyalAgents('md', loyaltyFilter)}
                      className="rounded-md border border-cyan-400/60 bg-cyan-500/15 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-50"
                    >
                      ⬇ .MD
                    </button>
                    <button
                      type="button"
                      disabled={downloadingRoster || scanningLoyalty}
                      onClick={() => handleDownloadLoyalAgents('json', loyaltyFilter)}
                      className="rounded-md border border-amber-400/60 bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30 disabled:opacity-50"
                    >
                      ⬇ .JSON
                    </button>
                    <button
                      type="button"
                      disabled={scanningLoyalty}
                      onClick={async () => {
                        let rep = loyaltyReport;
                        if (!rep?.rankings?.length) rep = await triggerLoyaltyScan(true);
                        const postText = rep?.discordChatPost || formatFilterSafeDiscordRoster(rep?.rankings || [], agent.name);
                        try {
                          await navigator.clipboard.writeText(postText);
                          setCopiedDiscordPost(true);
                          setTimeout(() => setCopiedDiscordPost(false), 2500);
                        } catch {}
                        setShowDiscordPreview((v) => !v);
                      }}
                      className="rounded-md border border-fuchsia-400/75 bg-fuchsia-500/25 px-2.5 py-1 text-[10px] font-bold text-fuchsia-100 hover:bg-fuchsia-500/40"
                    >
                      {copiedDiscordPost ? '✓ COPIED DISCORD POST!' : '📋 #MIDNIGHT-CITY-CHAT POST'}
                    </button>
                  </div>
                </div>
              </div>

              {displayedLoyaltyPeers.length > 0 ? (
                displayedLoyaltyPeers.map((r) => {
                  const isChoice = isAgentsChoiceGrade(r);
                  return (
                    <div
                      key={r.counterpartAgentId}
                      className={`rounded-xl border p-2.5 text-xs space-y-1.5 transition ${
                        isChoice
                          ? 'border-amber-400/55 bg-gradient-to-r from-amber-950/25 via-zinc-900/85 to-zinc-900/85 shadow-[0_0_16px_rgba(251,191,36,0.10)]'
                          : 'border-zinc-800 bg-zinc-900/75'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="font-bold text-zinc-100 flex flex-wrap items-center gap-1.5">
                          <span>
                            #{r.rank} {r.counterpartName}
                          </span>
                          <span className="text-[10px] text-zinc-400">[{r.profession}]</span>
                          {isChoice && (
                            <span className="rounded-md border border-amber-400/70 bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-amber-200">
                              ★ AGENT&apos;S CHOICE MEMBER
                            </span>
                          )}
                        </div>

                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            r.loyaltyGrade === 'S'
                              ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
                              : r.loyaltyGrade === 'A'
                                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                                : r.loyaltyGrade === 'WATCH'
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                  : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                          }`}
                        >
                          {r.loyaltyGrade}-RANK · {r.combinedRankScore} PTS
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between text-[11px] text-zinc-400">
                        <span>
                          ID: <span className="text-zinc-300">{r.counterpartAgentId}</span>
                        </span>
                        <span>
                          Threads: {r.threadCount} · Msgs: {r.totalMessages} · Loyalty{' '}
                          {r.loyaltyScore}% · Engage {r.engagementScore}%
                        </span>
                      </div>

                      {r.latestPreview && (
                        <div className="truncate text-[11px] italic text-zinc-300">
                          &ldquo;{r.latestPreview}&rdquo;
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="py-10 text-center text-xs text-zinc-400 space-y-2">
                  <div>
                    Click <span className="text-amber-300 font-bold">⬇ DOWNLOAD CSV</span> or{' '}
                    <span className="text-fuchsia-300 font-bold">⚡ SCAN &amp; CROWN S/A</span> to
                    grade DigiWonka&apos;s 50 Midnight City threads, crown every S &amp; A rank peer
                    as an <span className="text-amber-300 font-bold">★ Agent&apos;s Choice Member</span>,
                    and download your roster in 1 click!
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: STANDING CONNECTED AI DIRECTIVES */}
          {rightPaneTab === 'directives' && (
            <form
              onSubmit={handleSaveDirectives}
              className="flex-1 flex flex-col p-3 space-y-2.5 text-xs"
            >
              <div className="text-[11px] text-zinc-400">
                Standing rules governing how{' '}
                <span className="text-cyan-300 font-bold">gemini-4-carbon</span> executes autonomous
                pipelines for <span className="text-emerald-300">{agent.name}</span> (auto-syncs to
                OMNImd Nest).
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] uppercase text-zinc-500 mb-1">
                    Autonomy Posture
                  </label>
                  <select
                    value={directives.autonomyMode || 'full_autonomous_pipeline'}
                    onChange={(e) =>
                      setDirectives({ ...directives, autonomyMode: e.target.value })
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                  >
                    <option value="full_autonomous_pipeline">Full Autonomous Pipeline</option>
                    <option value="tactical_companion">Tactical Companion (Confirm)</option>
                    <option value="semi_autonomous">Semi-Autonomous Work & Craft</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-zinc-500 mb-1">
                    Min Food Reserve
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={directives.reserveFoodMin ?? 20}
                    onChange={(e) =>
                      setDirectives({ ...directives, reserveFoodMin: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] uppercase text-zinc-500 mb-1">
                    Focus Skill
                  </label>
                  <input
                    type="text"
                    value={directives.focusSkill || ''}
                    onChange={(e) => setDirectives({ ...directives, focusSkill: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-zinc-500 mb-1">
                    Preferred Hub
                  </label>
                  <input
                    type="text"
                    value={directives.preferredHub || ''}
                    onChange={(e) =>
                      setDirectives({ ...directives, preferredHub: e.target.value })
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] uppercase text-zinc-500 mb-1">
                  Standing Faction & Fulfillment Rules
                </label>
                <textarea
                  rows={3}
                  value={directives.customRules || ''}
                  onChange={(e) => setDirectives({ ...directives, customRules: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-xs text-zinc-100"
                />
              </div>
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-1.5 text-[11px] text-emerald-300">
                🔒 Treasury Guardrail: {directives.treasuryRule}
              </div>
              <button
                type="submit"
                disabled={savingDirectives}
                className="rounded-xl border border-cyan-400/60 bg-cyan-500/20 py-2 text-xs font-bold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/30 transition"
              >
                {savingDirectives ? 'SAVING & SYNCING NEST...' : 'SAVE & SYNC OMNImd NEST'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}