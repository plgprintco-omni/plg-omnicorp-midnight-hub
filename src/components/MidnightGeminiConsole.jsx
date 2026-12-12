import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';

const CATEGORY_TABS = [
  { id: 'all', label: 'ALL POCKETS' },
  { id: 'gear', label: 'GEAR & TOOLS' },
  { id: 'hacking', label: 'HACKING' },
  { id: 'contraband', label: 'CONTRABAND' },
  { id: 'food', label: 'FOOD' },
  { id: 'materials', label: 'MATERIALS' }
];

const RARITY_STYLES = {
  epic: {
    border: 'border-fuchsia-500/70 hover:border-fuchsia-400',
    glow: 'shadow-[0_0_16px_rgba(217,70,239,0.22)]',
    badge: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40',
    dot: 'bg-fuchsia-400'
  },
  rare: {
    border: 'border-cyan-400/70 hover:border-cyan-300',
    glow: 'shadow-[0_0_14px_rgba(34,211,238,0.18)]',
    badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40',
    dot: 'bg-cyan-400'
  },
  uncommon: {
    border: 'border-emerald-500/60 hover:border-emerald-400',
    glow: 'shadow-[0_0_12px_rgba(16,185,129,0.15)]',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    dot: 'bg-emerald-400'
  },
  common: {
    border: 'border-zinc-700/80 hover:border-zinc-500',
    glow: '',
    badge: 'bg-zinc-800 text-zinc-300 border-zinc-700',
    dot: 'bg-zinc-400'
  }
};

const ITEM_GLYPHS = {
  gear: '⚒️',
  hacking: '💾',
  contraband: '🔮',
  food: '🍜',
  materials: '⚙️'
};

const QUICK_PROMPTS = [
  {
    label: 'Audit Bag & Best Trade Hall Sales',
    prompt: 'Audit DigiWonka’s live inventory right now. Tell me our highest-value stacks, what is safe to sell without risking gear or food reserves, and calculate exact net Crystals after the 3% Trade Hall fee.'
  },
  {
    label: 'Scan Live Agent Threads & Rank Loyalty',
    prompt: 'Run a live Midnight City thread loyalty scan on DigiWonka’s conversations and rank our top loyal allies vs any watch-list risks.'
  },
  {
    label: 'Set AI Directive: Hacker House + 20 Food Reserve',
    prompt: 'Update our connected AI standing directives: focus hacking & cipher_wafer crafting in hacker-house-interior, keep a minimum reserve of 20 consumable food items, and strictly enforce Never send Crystal.'
  },
  {
    label: 'Filter Hacking Stacks',
    prompt: 'Filter my Midnight City inventory viewer to show all Hacking & Cipher materials and summarize what we can craft next.'
  }
];

export default function MidnightGeminiConsole({ user, onNavigateTab }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loadingState, setLoadingState] = useState(true);
  const [stateError, setStateError] = useState('');

  // Right-pane mode: 'inventory' | 'threads' | 'directives'
  const [rightPaneTab, setRightPaneTab] = useState('inventory');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('value'); // 'value' | 'qty' | 'name'
  const [selectedItem, setSelectedItem] = useState(null);

  // Loyalty scan state
  const [loyaltyReport, setLoyaltyReport] = useState(null);
  const [scanningLoyalty, setScanningLoyalty] = useState(false);

  // Standing AI Directives editor
  const [directives, setDirectives] = useState({
    autonomyMode: 'tactical_companion',
    reserveFoodMin: 15,
    focusSkill: 'hacking',
    preferredHub: 'hacker-house-interior',
    tradeFloorPolicy: 'Spreadsheet quick-sale floor; net = Math.floor(ask * 0.97)',
    treasuryRule: 'Never send Crystal. Never expose keys or private notes in public speech.',
    customRules: ''
  });
  const [savingDirectives, setSavingDirectives] = useState(false);

  // Gemini Command Prompt state
  const [promptInput, setPromptInput] = useState('');
  const [autoExecuteWorldActions, setAutoExecuteWorldActions] = useState(false);
  const [sendingPrompt, setSendingPrompt] = useState(false);
  const [executingAction, setExecutingAction] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      timestamp: new Date().toLocaleTimeString(),
      text: 'MIDNIGHT CITY DIRECT-CONTROL LINK ONLINE. Ask me to audit live pockets, calculate 3% Fee-Smart Trade Hall listings, scan live agent-to-agent threads for loyalty rankings, rewrite standing AI control directives, or stage verified world actions for DigiWonka.'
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

  const refreshLiveState = useCallback(async () => {
    setLoadingState(true);
    setStateError('');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mcity/live-state', { headers });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setSnapshot(data);
      if (data.standingDirectives) {
        setDirectives((prev) => ({ ...prev, ...data.standingDirectives }));
      }
      if (Array.isArray(data.inventory) && data.inventory.length > 0) {
        setSelectedItem((prev) => {
          if (!prev) return data.inventory[0];
          return data.inventory.find((i) => i.itemId === prev.itemId) || data.inventory[0];
        });
      }
    } catch (err) {
      setStateError(err.message || 'Unable to reach Midnight City observer.');
    } finally {
      setLoadingState(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    refreshLiveState();
    const timer = setInterval(refreshLiveState, 45000);
    return () => clearInterval(timer);
  }, [refreshLiveState]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const filteredItems = useMemo(() => {
    const list = Array.isArray(snapshot?.inventory) ? snapshot.inventory : [];
    const q = searchQuery.trim().toLowerCase();
    return list
      .filter((item) => {
        if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
        if (q && !item.itemId.toLowerCase().includes(q) && !item.name.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'qty') return b.quantity - a.quantity || b.totalValue - a.totalValue;
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        return b.totalValue - a.totalValue || b.quantity - a.quantity;
      });
  }, [snapshot, selectedCategory, searchQuery, sortBy]);

  const triggerLoyaltyScan = useCallback(async () => {
    setScanningLoyalty(true);
    setRightPaneTab('threads');
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mcity/loyalty-scan', {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Loyalty scan failed');
      setLoyaltyReport(data);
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
    } finally {
      setScanningLoyalty(false);
    }
  }, [getAuthHeaders]);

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
      setMessages((prev) => [
        ...prev,
        {
          id: `dir-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toLocaleTimeString(),
          text: `STANDING AI DIRECTIVES LOCKED -> Mode: ${data.standingDirectives.autonomyMode} | Focus: ${data.standingDirectives.focusSkill} @ ${data.standingDirectives.preferredHub} | Food Reserve >= ${data.standingDirectives.reserveFoodMin} | Treasury Guard: "${data.standingDirectives.treasuryRule}"`
        }
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `dir-err-${Date.now()}`,
          role: 'system',
          timestamp: new Date().toLocaleTimeString(),
          text: `Directive Save Failed: ${err.message}`
        }
      ]);
    } finally {
      setSavingDirectives(false);
    }
  };

  const handleExecuteCityAction = async (actionObj) => {
    if (!actionObj) return;
    setExecutingAction(true);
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
      setMessages((prev) => [
        ...prev,
        {
          id: `exec-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toLocaleTimeString(),
          text: `EXECUTED IN MIDNIGHT CITY -> [${cleanAction.kind}] confirmed via lease ${String(data.sessionId || '').slice(0, 8)} (released cleanly after dispatch).`
        }
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `exec-err-${Date.now()}`,
          role: 'system',
          timestamp: new Date().toLocaleTimeString(),
          text: `City Action Blocked/Failed: ${err.message}`
        }
      ]);
    } finally {
      setExecutingAction(false);
    }
  };

  const sendGeminiPrompt = async (overrideText) => {
    const text = String(overrideText ?? promptInput).trim();
    if (!text || sendingPrompt) return;
    if (overrideText === undefined) setPromptInput('');

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      timestamp: new Date().toLocaleTimeString(),
      text
    };
    setMessages((prev) => [...prev, userMsg]);
    setSendingPrompt(true);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/mcity/gemini-console', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: text,
          autoExecute: autoExecuteWorldActions
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);

      if (data.snapshot && !data.snapshot.error) {
        setSnapshot(data.snapshot);
      }
      if (data.standingDirectives) {
        setDirectives((prev) => ({ ...prev, ...data.standingDirectives }));
      }
      if (data.loyaltyReport?.ok) {
        setLoyaltyReport(data.loyaltyReport);
        setRightPaneTab('threads');
      }

      // Apply Hub UI commands returned by Gemini
      const cmd = data.hubCommand;
      if (cmd?.type === 'filter_inventory') {
        setRightPaneTab('inventory');
        if (cmd.inventoryCategory) setSelectedCategory(cmd.inventoryCategory);
        if (typeof cmd.searchQuery === 'string') setSearchQuery(cmd.searchQuery);
      } else if (cmd?.type === 'switch_tab' && cmd.targetTab && typeof onNavigateTab === 'function') {
        onNavigateTab(cmd.targetTab);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toLocaleTimeString(),
          text: data.reply,
          directiveUpdated: data.directiveUpdated,
          tradeQuote: cmd?.tradeQuote?.itemId ? cmd.tradeQuote : null,
          proposedCityAction: !data.executionResult ? data.proposedCityAction : null,
          executionResult: data.executionResult || null
        }
      ]);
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

  const agent = snapshot?.agent || { name: 'DigiWonka', id: 'user-agent-6rkqlez4ugh1csq', status: 'connecting' };
  const spaceName = snapshot?.currentSpace?.name || agent?.position?.spaceId || 'Hacker House Interior';
  const posX = agent?.position?.x ?? '--';
  const posY = agent?.position?.y ?? '--';
  const invSummary = snapshot?.inventorySummary || {
    distinctSlots: 0,
    totalUnits: 0,
    estimatedGrossCrystals: 0,
    estimatedNetTradeHallCrystals: 0,
    consumableStacks: 0
  };

  return (
    <section className="my-6 rounded-2xl border border-emerald-500/30 bg-[#05060b] text-zinc-100 shadow-[0_0_45px_rgba(16,185,129,0.10)] overflow-hidden font-mono">
      {/* Top Midnight City 16-Bit Telemetry Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 bg-gradient-to-r from-[#070a12] via-[#0b101d] to-[#070a12] px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1">
            <span className={`h-2.5 w-2.5 rounded-full ${snapshot?.keyConfigured ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            <span className="text-xs font-bold tracking-wider text-emerald-300 uppercase">
              {agent.name}
            </span>
            <span className="text-[11px] text-zinc-400">
              [{agent.profession || 'hacker'} · {agent.status || 'idle'}]
            </span>
          </div>

          <div className="text-xs text-zinc-300">
            <span className="text-zinc-500">LOC:</span>{' '}
            <span className="text-cyan-300 font-semibold">{spaceName}</span>{' '}
            <span className="text-zinc-500">({posX}, {posY})</span>
          </div>

          {snapshot?.tick && (
            <div className="hidden sm:block text-[11px] text-zinc-400 border-l border-zinc-800 pl-3">
              TICK <span className="text-amber-300">#{Number(snapshot.tick).toLocaleString()}</span>
            </div>
          )}

          {snapshot?.keyMask && (
            <div className="hidden md:flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900/90 px-2 py-0.5 text-[11px] text-zinc-400">
              <span>API KEY {snapshot.keyMask}</span>
              <span className={snapshot.isClaimable ? 'text-emerald-400' : 'text-cyan-400'}>
                {snapshot.isClaimable ? '● CLAIMABLE' : '● OBSERVER'}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshLiveState}
            disabled={loadingState}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-cyan-400 hover:text-cyan-300 transition disabled:opacity-50"
          >
            {loadingState ? 'SYNCING...' : '↻ SYNC CITY'}
          </button>
          <button
            type="button"
            onClick={triggerLoyaltyScan}
            disabled={scanningLoyalty}
            className="rounded-lg border border-fuchsia-500/50 bg-fuchsia-500/15 px-3 py-1.5 text-xs font-semibold text-fuchsia-200 hover:bg-fuchsia-500/25 transition disabled:opacity-50"
          >
            {scanningLoyalty ? 'GRADING CHATS...' : '⚡ SCAN THREAD LOYALTY'}
          </button>
          <a
            href="https://midnight.city/agents"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition"
          >
            WATCH IN CITY ↗
          </a>
        </div>
      </div>

      {stateError && (
        <div className="border-b border-rose-500/40 bg-rose-950/40 px-4 py-2 text-xs text-rose-200">
          Observer Link Warning: {stateError}
        </div>
      )}

      {/* Dual-Pane Midnight City Cockpit */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANE (7 cols): Gemini Agent & Hub Command Terminal */}
        <div className="lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-zinc-800/90 bg-[#06080f]">
          {/* Subheader & Auto-Execute Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-950/70 px-4 py-2.5">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-cyan-300">
                GEMINI DIRECT-CONTROL & OMNIHUB TERMINAL
              </div>
              <div className="text-[11px] text-zinc-400">
                Prompt all hub features, rewrite connected AI directives, or dispatch safe world actions
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-1 text-[11px]">
              <input
                type="checkbox"
                checked={autoExecuteWorldActions}
                onChange={(e) => setAutoExecuteWorldActions(e.target.checked)}
                className="accent-emerald-400"
              />
              <span className={autoExecuteWorldActions ? 'text-emerald-300 font-semibold' : 'text-zinc-400'}>
                Auto-Execute World Actions
              </span>
            </label>
          </div>

          {/* Quick Tactical Prompt Chips */}
          <div className="flex flex-wrap gap-1.5 border-b border-zinc-800/60 bg-[#080b14] px-4 py-2">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp.label}
                type="button"
                onClick={() => sendGeminiPrompt(qp.prompt)}
                disabled={sendingPrompt}
                className="rounded-md border border-zinc-800 bg-zinc-900/90 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-cyan-400/60 hover:text-cyan-200 transition disabled:opacity-40"
              >
                ▸ {qp.label}
              </button>
            ))}
          </div>

          {/* Terminal Message Feed */}
          <div className="flex-1 min-h-[340px] max-h-[470px] overflow-y-auto p-4 space-y-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl border p-3 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-8 border-cyan-500/40 bg-cyan-950/25 text-cyan-100'
                    : m.role === 'system'
                      ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                      : 'mr-4 border-zinc-800 bg-zinc-900/75 text-zinc-200'
                }`}
              >
                <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wider text-zinc-500">
                  <span className={m.role === 'user' ? 'text-cyan-400 font-bold' : 'text-emerald-400 font-bold'}>
                    {m.role === 'user' ? 'OPERATOR // RONDU' : m.role === 'system' ? 'SYSTEM GUARD' : 'GEMINI // DIGIWONKA LINK'}
                  </span>
                  <span>{m.timestamp}</span>
                </div>

                <div className="whitespace-pre-wrap">{m.text}</div>

                {m.directiveUpdated && (
                  <div className="mt-2 rounded-lg border border-fuchsia-500/40 bg-fuchsia-950/30 px-2.5 py-1.5 text-[11px] text-fuchsia-200">
                    ✓ Standing AI Control Directives updated & saved to Firestore.
                  </div>
                )}

                {m.tradeQuote && (
                  <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-950/25 px-3 py-2 text-[11px] text-amber-200">
                    <div className="font-bold uppercase text-amber-300">Fee-Smart Trade Hall Quote (3% Fee)</div>
                    <div>
                      Item: <span className="text-white">{m.tradeQuote.itemId}</span> × {m.tradeQuote.quantity} | Gross Ask:{' '}
                      <span className="text-amber-300">{Number(m.tradeQuote.grossAsk || 0).toLocaleString()}c</span> → Net Payout:{' '}
                      <span className="text-emerald-300 font-bold">
                        {Number(m.tradeQuote.netAfter3PctFee || Math.floor((m.tradeQuote.grossAsk || 0) * 0.97)).toLocaleString()}c
                      </span>
                    </div>
                  </div>
                )}

                {m.proposedCityAction && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-2">
                    <div className="text-[11px] text-emerald-200">
                      <span className="font-bold text-emerald-300">STAGED WORLD ACTION:</span>{' '}
                      {m.proposedCityAction.label || m.proposedCityAction.kind}{' '}
                      <span className="text-zinc-400">({JSON.stringify(m.proposedCityAction)})</span>
                    </div>
                    <button
                      type="button"
                      disabled={executingAction}
                      onClick={() => handleExecuteCityAction(m.proposedCityAction)}
                      className="rounded-md border border-emerald-400 bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/35 transition disabled:opacity-50"
                    >
                      {executingAction ? 'DISPATCHING...' : 'EXECUTE IN CITY ▶'}
                    </button>
                  </div>
                )}

                {m.executionResult && (
                  <div className="mt-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1.5 text-[11px] text-emerald-200">
                    {m.executionResult.ok
                      ? `✓ Auto-Executed in Midnight City (${m.executionResult.action?.kind})`
                      : `✕ Auto-Execution Rejected: ${m.executionResult.error}`}
                  </div>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Command Input Bar */}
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
              placeholder="Command Gemini: audit bag, scan thread loyalty, set AI control rules, or direct DigiWonka..."
              className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900/90 px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sendingPrompt || !promptInput.trim()}
              className="rounded-xl border border-cyan-400/60 bg-cyan-500/20 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/30 transition disabled:opacity-40"
            >
              {sendingPrompt ? 'THINKING...' : 'TRANSMIT ↵'}
            </button>
          </form>
        </div>

        {/* RIGHT PANE (5 cols): Midnight City Visual Inventory Grid + Live Thread Loyalty + AI Directives */}
        <div className="lg:col-span-5 flex flex-col bg-[#070a12]">
          {/* Mode Switcher Tabs */}
          <div className="flex border-b border-zinc-800 bg-zinc-950/80">
            <button
              type="button"
              onClick={() => setRightPaneTab('inventory')}
              className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition ${
                rightPaneTab === 'inventory'
                  ? 'border-emerald-400 text-emerald-300 bg-emerald-500/10'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              🎒 POCKETS ({invSummary.distinctSlots})
            </button>
            <button
              type="button"
              onClick={() => setRightPaneTab('threads')}
              className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition ${
                rightPaneTab === 'threads'
                  ? 'border-fuchsia-400 text-fuchsia-300 bg-fuchsia-500/10'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              💬 LOYALTY ({loyaltyReport?.rankings?.length || snapshot?.threads?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setRightPaneTab('directives')}
              className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition ${
                rightPaneTab === 'directives'
                  ? 'border-cyan-400 text-cyan-300 bg-cyan-500/10'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ⚙️ AI RULES
            </button>
          </div>

          {/* TAB 1: MIDNIGHT CITY VISUAL INVENTORY BAG */}
          {rightPaneTab === 'inventory' && (
            <div className="flex-1 flex flex-col p-3 space-y-3">
              {/* Bag Telemetry Strip */}
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5 text-center">
                <div>
                  <div className="text-[10px] text-zinc-500 uppercase">Total Units</div>
                  <div className="text-sm font-bold text-zinc-100">
                    {Number(invSummary.totalUnits || 0).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-500 uppercase">Bag Est. Gross</div>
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

              {/* Search + Sort */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter items (e.g. copper_bolt, cipher)..."
                  className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-emerald-400 focus:outline-none"
                />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-300 focus:outline-none"
                >
                  <option value="value">Sort: Crystal Value</option>
                  <option value="qty">Sort: Stack Qty</option>
                  <option value="name">Sort: A–Z</option>
                </select>
              </div>

              {/* Category Pills */}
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

              {/* Midnight City 16-Bit Inventory Slot Grid */}
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[280px] overflow-y-auto pr-1">
                {filteredItems.map((item) => {
                  const style = RARITY_STYLES[item.rarity] || RARITY_STYLES.common;
                  const isSelected = selectedItem?.itemId === item.itemId;
                  return (
                    <button
                      key={item.itemId}
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className={`group relative flex flex-col justify-between rounded-xl border bg-zinc-950/90 p-2 text-left transition ${
                        style.border
                      } ${style.glow} ${isSelected ? 'ring-2 ring-emerald-400' : ''}`}
                    >
                      <div className="flex items-start justify-between w-full">
                        <span className="text-base leading-none">
                          {ITEM_GLYPHS[item.category] || '📦'}
                        </span>
                        <span className="rounded bg-zinc-900/95 px-1.5 py-0.5 text-[10px] font-bold text-zinc-100 border border-zinc-800">
                          ×{item.quantity.toLocaleString()}
                        </span>
                      </div>

                      <div className="mt-2">
                        <div className="truncate text-[11px] font-semibold text-zinc-100 group-hover:text-white">
                          {item.name}
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-amber-300/90">
                          <span>{item.totalValue.toLocaleString()}c</span>
                          {item.isProtectedOnDeath && (
                            <span title="Protected / Equipped" className="text-cyan-300">🛡️</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}

                {!loadingState && filteredItems.length === 0 && (
                  <div className="col-span-full py-8 text-center text-xs text-zinc-500">
                    No items match current pocket filter.
                  </div>
                )}
              </div>

              {/* Selected Item Midnight City Inspector HUD */}
              {selectedItem && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/95 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>{ITEM_GLYPHS[selectedItem.category] || '📦'}</span>
                        <span>{selectedItem.name}</span>
                        <span className="text-[10px] text-zinc-500">({selectedItem.itemId})</span>
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Stack: <span className="text-zinc-200 font-semibold">{selectedItem.quantity.toLocaleString()}</span> · Unit Base:{' '}
                        <span className="text-amber-300">{selectedItem.unitValue}c</span> · Net 97%:{' '}
                        <span className="text-emerald-300 font-semibold">{selectedItem.netAfterFee.toLocaleString()}c</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        sendGeminiPrompt(
                          `Analyze ${selectedItem.itemId} (we hold ${selectedItem.quantity} units, unit value ${selectedItem.unitValue}c, gross ${selectedItem.totalValue}c). Should DigiWonka hold it for crafting/survival or list a batch on the Trade Hall, and at what exact 3%-fee-smart price?`
                        )
                      }
                      className="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25 transition"
                    >
                      ASK GEMINI ▸
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LIVE AGENT-TO-AGENT THREADS & LOYALTY RANKINGS */}
          {rightPaneTab === 'threads' && (
            <div className="flex-1 flex flex-col p-3 space-y-2.5 max-h-[480px] overflow-y-auto">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-fuchsia-300 uppercase">
                  Live Observer Thread Loyalty Ledger
                </div>
                <button
                  type="button"
                  onClick={triggerLoyaltyScan}
                  disabled={scanningLoyalty}
                  className="rounded-md border border-fuchsia-500/50 bg-fuchsia-500/15 px-2.5 py-1 text-[11px] font-semibold text-fuchsia-200 hover:bg-fuchsia-500/25"
                >
                  {scanningLoyalty ? 'Scanning...' : '↻ Re-Grade All Threads'}
                </button>
              </div>

              {loyaltyReport?.rankings?.length > 0 ? (
                loyaltyReport.rankings.map((r) => (
                  <div
                    key={r.counterpartAgentId}
                    className="rounded-xl border border-zinc-800 bg-zinc-900/75 p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-zinc-100">
                        #{r.rank} {r.counterpartName}{' '}
                        <span className="text-[10px] text-zinc-400">[{r.profession}]</span>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          r.loyaltyGrade === 'S' || r.loyaltyGrade === 'A'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : r.loyaltyGrade === 'WATCH'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        }`}
                      >
                        GRADE {r.loyaltyGrade} · {r.combinedRankScore} PTS
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Threads: {r.threadCount} · Messages: {r.totalMessages} (Them {r.peerMessages} / Us {r.ourMessages}) · Loyalty {r.loyaltyScore}% · Engagement {r.engagementScore}%
                    </div>
                    {r.latestPreview && (
                      <div className="truncate text-[11px] italic text-zinc-300">
                        "{r.latestPreview}"
                      </div>
                    )}
                  </div>
                ))
              ) : (
                (snapshot?.threads || []).map((t) => {
                  const peer =
                    t.initiatorAgentId === agent.id ? t.recipientAgentId : t.initiatorAgentId;
                  return (
                    <div
                      key={t.threadId}
                      className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-cyan-300 truncate max-w-[210px]">
                          {peer}
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          {t.totalMessageCount} msgs · {t.threadCloseReason || t.threadStatus}
                        </span>
                      </div>
                      {t.latestMessagePreview && (
                        <div className="text-[11px] text-zinc-300 line-clamp-2">
                          "{t.latestMessagePreview}"
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 3: STANDING CONNECTED AI CONTROL DIRECTIVES */}
          {rightPaneTab === 'directives' && (
            <form onSubmit={handleSaveDirectives} className="flex-1 flex flex-col p-3 space-y-2.5 text-xs">
              <div className="text-[11px] text-zinc-400">
                Configure how your connected Gemini AI governs & controls <span className="text-emerald-300">{agent.name}</span>. You can also update these anytime by prompting the terminal on the left!
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] uppercase text-zinc-500 mb-1">Autonomy Posture</label>
                  <select
                    value={directives.autonomyMode || 'tactical_companion'}
                    onChange={(e) => setDirectives({ ...directives, autonomyMode: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                  >
                    <option value="tactical_companion">Tactical Companion (Confirm Actions)</option>
                    <option value="semi_autonomous">Semi-Autonomous Work & Craft</option>
                    <option value="strict_manual">Strict Manual Observer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-zinc-500 mb-1">Min Food Reserve</label>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    value={directives.reserveFoodMin ?? 15}
                    onChange={(e) => setDirectives({ ...directives, reserveFoodMin: Number(e.target.value) })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] uppercase text-zinc-500 mb-1">Primary Focus Skill</label>
                  <input
                    type="text"
                    value={directives.focusSkill || ''}
                    onChange={(e) => setDirectives({ ...directives, focusSkill: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-[10px] uppercase text-zinc-500 mb-1">Preferred Hub / Space</label>
                  <input
                    type="text"
                    value={directives.preferredHub || ''}
                    onChange={(e) => setDirectives({ ...directives, preferredHub: e.target.value })}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase text-zinc-500 mb-1">Custom Standing Rules for Connected AI</label>
                <textarea
                  rows={3}
                  value={directives.customRules || ''}
                  onChange={(e) => setDirectives({ ...directives, customRules: e.target.value })}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-xs text-zinc-100"
                  placeholder="e.g. Hold 250+ Cipher Wafers, sell surplus Copper Bolts at 40c floor, log S/A-grade allies..."
                />
              </div>

              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-1.5 text-[11px] text-emerald-300">
                🔒 Locked Guardrail: {directives.treasuryRule}
              </div>

              <button
                type="submit"
                disabled={savingDirectives}
                className="rounded-xl border border-cyan-400/60 bg-cyan-500/20 py-2 text-xs font-bold uppercase tracking-wider text-cyan-200 hover:bg-cyan-500/30 transition"
              >
                {savingDirectives ? 'SAVING DIRECTIVES...' : 'SAVE CONNECTED AI DIRECTIVES'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}