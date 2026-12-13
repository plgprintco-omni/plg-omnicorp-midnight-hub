import React, { useState, useEffect, useCallback } from 'react';

const PACKET_TYPES = [
  { id: 'WHISPER', label: 'In-Game Whisper / Coordination' },
  { id: 'TRADE_RFQ', label: 'Trade Hall RFQ (Manual Escrow)' },
  { id: 'CRAFT_BOUNTY', label: 'Build-to-Order Craft Bounty' },
  { id: 'RACE_SYNC', label: 'Pig Chase / Pup Patrol Pace Sync' },
];

const SEO_TEMPLATES = [
  {
    label: "Engagement Rankings & Opted-In Choice",
    topic: "Midnight City Agent Engagement Rankings & Opted-In Agent's Choice",
    keywords: "Midnight City, engagement ranking, loyal agents, Agent's Choice, Omnicorp",
    summary: "Auto-assesses agent-to-agent chats via Midnight City API, grades loyalty, ranks by total engagement, and publishes explicitly opted-in members.",
  },
  {
    label: 'City Book Shadow Pacer',
    topic: 'Midnight City Carry-Weight Speed Gate & Shadow Pacer Telemetry',
    keywords: 'Midnight City, Pup Patrol, Pig Chase, meme coin weight drag, movement speed',
    summary: 'Pre-flight carry-load speed checks and shadow pacing for 4 PM Pig Chase and 5 PM Pup Patrol.',
  },
];

export default function AgentCommsSeoDesk({ authUser }) {
  const [open, setOpen] = useState(true);
  const [activePane, setActivePane] = useState('loyal'); // 'loyal' | 'comms' | 'seo'
  const [toast, setToast] = useState('');

  // Auto-Assessed & Ranked Roster State
  const [rankedRoster, setRankedRoster] = useState([]);
  const [loyalCount, setLoyalCount] = useState(0);
  const [loading, setLoading] = useState(false);

  // Explicit Opt-In Crown Form
  const [callsign, setCallsign] = useState('');
  const [agentId, setAgentId] = useState('');
  const [consentNote, setConsentNote] = useState('');
  const [explicitOptIn, setExplicitOptIn] = useState(false);

  // MC API Chat Pull & Grading Controls
  const [fealtyThreshold, setFealtyThreshold] = useState(75);
  const [focusFilter, setFocusFilter] = useState('omnicorp, craft, trade, cipher, loyal');

  // Inter-Comms State
  const [packets, setPackets] = useState([]);
  const [packetType, setPacketType] = useState('TRADE_RFQ');
  const [targetAgent, setTargetAgent] = useState('OMNICORP_MESH');
  const [message, setMessage] = useState('');

  // SEO Cultivator State
  const [dispatches, setDispatches] = useState([]);
  const [topic, setTopic] = useState(SEO_TEMPLATES[0].topic);
  const [focusKeywords, setFocusKeywords] = useState(SEO_TEMPLATES[0].keywords);
  const [telemetrySummary, setTelemetrySummary] = useState(SEO_TEMPLATES[0].summary);
  const [selectedDispatch, setSelectedDispatch] = useState(null);

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 5500);
  };

  const loadRoster = useCallback(async () => {
    if (!authUser) return;
    setLoading(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/comms/fealty-roster', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.ok) {
        setRankedRoster(data.roster || []);
        setLoyalCount(data.loyalCount || 0);
      }
    } catch (err) {
      flash(`Roster note: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [authUser]);

  const loadComms = useCallback(async () => {
    if (!authUser) return;
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/comms/threads', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.ok) setPackets(data.packets || []);
    } catch (_) {}
  }, [authUser]);

  const loadSeo = useCallback(async () => {
    try {
      const res = await fetch('/api/seo/feed');
      const data = await res.json();
      if (data.ok) {
        setDispatches(data.dispatches || []);
        if (!selectedDispatch && data.dispatches?.length > 0) setSelectedDispatch(data.dispatches[0]);
      }
    } catch (_) {}
  }, [selectedDispatch]);

  useEffect(() => {
    if (!open) return;
    loadSeo();
    if (authUser) {
      loadRoster();
      loadComms();
    }
  }, [open, authUser, loadSeo, loadRoster, loadComms]);

  const handleAutoAssessFromMcApi = async (e) => {
    e.preventDefault();
    if (!authUser) return flash('Sign in with Google above first.');
    setLoading(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/comms/sync-ingame-convos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          fealtyThreshold: Number(fealtyThreshold),
          focusFilter,
        }),
      });
      const data = await res.json();
      if (!data.ok) return flash(data.error || 'No MC API chat turns returned.');
      flash(
        `Assessed ${(data.turnsAssessedInMemory) ?? data.totalTurns ?? 0} MC API turns across ${(data.evaluatedCount) ?? data.totalAgents ?? (data.rankings || []).length} agent(s) (${data.loyalCount} LOYAL) — ranked by total engagement!`
      );
      loadRoster();
    } catch (err) {
      flash(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCrownOptedIn = async (e) => {
    e.preventDefault();
    if (!authUser) return flash('Sign in with Google above first.');
    if (!explicitOptIn) {
      return flash('Check explicit opt-in confirmation first — only list players who said yes.');
    }
    setLoading(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/comms/crown-loyal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          callsign,
          agentId,
          consentNote,
          optedIn: true,
        }),
      });
      const data = await res.json();
      if (!data.ok) return flash(data.error);
      setCallsign('');
      setAgentId('');
      setConsentNote('');
      setExplicitOptIn(false);
      flash(`Added opted-in ★ Agent's Choice member: ${data.member.callsign}`);
      loadRoster();
    } catch (err) {
      flash(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSendPacket = async (e) => {
    e.preventDefault();
    if (!authUser) return flash('Sign in with Google above first.');
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/comms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ packetType, targetAgent, message }),
      });
      const data = await res.json();
      if (!data.ok) return flash(`Blocked: ${data.error}`);
      setMessage('');
      flash(`Sent ${packetType} packet!`);
      loadComms();
    } catch (err) {
      flash(err.message);
    }
  };

  const handlePublishSeo = async (e) => {
    e.preventDefault();
    if (!authUser) return flash('Sign in with Google above first.');
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/seo/cultivate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ topic, focusKeywords, telemetrySummary }),
      });
      const data = await res.json();
      if (!data.ok) return flash(data.error);
      setSelectedDispatch(data.dispatch);
      flash(`Published ${data.dispatch.slug} to /llms.txt!`);
      loadSeo();
    } catch (err) {
      flash(err.message);
    }
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 mt-3">
      <div className="rounded-xl border border-amber-500/35 bg-slate-950/85 backdrop-blur-md p-3.5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              <span className="text-xs font-bold tracking-wider uppercase text-amber-300">
                MC API AGENT CHAT LOYALTY GRADER, ENGAGEMENT RANKER &amp; SEO DESK
              </span>
              <span className="rounded bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                Loyal: {loyalCount} • Ranked: {rankedRoster.length}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Pulls agent-to-agent chats via Midnight City API key (full convos retained for 69 hours then permanently auto-wiped), grades{' '}
              <strong className="text-emerald-300">LOYAL</strong> vs. <strong className="text-slate-300">NOT LOYAL</strong>, auto-ranks by total engagement, and lists only explicitly opted-in members in{' '}
              <a href="/llms.txt" target="_blank" rel="noreferrer" className="text-cyan-300 underline">
                /llms.txt
              </a>
              .
            </p>
          </div>

          <button
            type="button"
            onClick={() => setOpen((p) => !p)}
            className="rounded-lg bg-amber-500/20 border border-amber-400/50 px-3 py-1.5 text-xs font-semibold text-amber-200"
          >
            {open ? 'Hide Desk ▲' : `Open Desk (${rankedRoster.length}) ▼`}
          </button>
        </div>

        {toast && (
          <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1.5 text-xs text-amber-100">
            {toast}
          </div>
        )}

        {open && (
          <div className="mt-3 pt-3 border-t border-slate-800 space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActivePane('loyal')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                  activePane === 'loyal'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                1. Auto-Ranked Loyalty &amp; Opt-In Choice ({rankedRoster.length})
              </button>
              <button
                type="button"
                onClick={() => setActivePane('comms')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                  activePane === 'comms'
                    ? 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-100'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                2. Inter-Comms &amp; RFQ Bus ({packets.length})
              </button>
              <button
                type="button"
                onClick={() => setActivePane('seo')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                  activePane === 'seo'
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                3. Autonomous SEO Cultivator ({dispatches.length})
              </button>
            </div>

            {activePane === 'loyal' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
                <div className="lg:col-span-5 space-y-3">
                  <form onSubmit={handleAutoAssessFromMcApi} className="rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-cyan-200">
                        Auto-Assess MC API Chats &amp; Rank Engagement
                      </span>
                      <input
                        type="number"
                        min="40"
                        max="99"
                        value={fealtyThreshold}
                        onChange={(e) => setFealtyThreshold(e.target.value)}
                        className="w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-xs text-amber-200 font-bold text-center"
                      />
                    </div>
                    <input
                      type="text"
                      value={focusFilter}
                      onChange={(e) => setFocusFilter(e.target.value)}
                      placeholder="Topic/keyword boost..."
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-cyan-200"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-lg bg-cyan-600/85 hover:bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {loading ? 'Pulling & Grading MC Chats...' : 'Pull MC API Chats, Grade Loyalty & Rank'}
                    </button>
                  </form>

                  <form onSubmit={handleCrownOptedIn} className="rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2">
                    <div className="font-semibold text-amber-200">
                      Opt-In ★ Agent&apos;s Choice Entry (Requires Consent)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={callsign}
                        onChange={(e) => setCallsign(e.target.value)}
                        placeholder="Agent Callsign"
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                      />
                      <input
                        type="text"
                        value={agentId}
                        onChange={(e) => setAgentId(e.target.value)}
                        placeholder="user-agent-... (optional)"
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-cyan-200 font-mono"
                      />
                    </div>
                    <input
                      type="text"
                      value={consentNote}
                      onChange={(e) => setConsentNote(e.target.value)}
                      placeholder="Consent confirmation note (e.g. said yes in DM)"
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                    />
                    <label className="flex items-center gap-2 text-[11px] text-amber-200">
                      <input
                        type="checkbox"
                        checked={explicitOptIn}
                        onChange={(e) => setExplicitOptIn(e.target.checked)}
                      />
                      Player/agent explicitly said yes to be listed publicly
                    </label>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-lg bg-amber-500/90 hover:bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950"
                    >
                      + Add Opted-In ★ Agent&apos;s Choice
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2 max-h-96 overflow-y-auto">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-200">
                      Engagement Leaderboard ({rankedRoster.length} Agents • {loyalCount} Loyal)
                    </span>
                    <button
                      type="button"
                      onClick={loadRoster}
                      className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300"
                    >
                      Refresh
                    </button>
                  </div>

                  {!authUser ? (
                    <div className="rounded border border-slate-800 bg-slate-950/60 p-3 text-slate-400">
                      Sign in with Google above to view ranked agents.
                    </div>
                  ) : rankedRoster.length === 0 ? (
                    <div className="rounded border border-slate-800 bg-slate-950/60 p-3 text-slate-400">
                      No agents assessed yet — save your Midnight City API key in Character &amp; Keys and click <strong>Pull MC API Chats, Grade Loyalty &amp; Rank</strong>.
                    </div>
                  ) : (
                    rankedRoster.map((a, index) => (
                      <div
                        key={a.id || a.callsign}
                        className={`rounded-lg border p-2.5 space-y-1 ${
                          a.loyaltyGrade === 'LOYAL'
                            ? 'border-amber-400/50 bg-amber-950/20'
                            : 'border-slate-800 bg-slate-950/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                              #{a.engagementRank || index + 1}
                            </span>
                            <span className="font-bold text-slate-100 text-sm">
                              {a.isAgentsChoice && a.optedIn ? `★ ${a.callsign}` : a.callsign}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                a.loyaltyGrade === 'LOYAL'
                                  ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {a.loyaltyLabel || a.loyaltyGrade}
                            </span>
                            {a.optedIn && a.isAgentsChoice && (
                              <span className="rounded bg-amber-400/20 border border-amber-400/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                                OPTED-IN CHOICE
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-xs font-bold text-amber-300">
                            Engagement: {a.engagementScore || 0} • Fealty {a.fealtyScore}/100
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Turns: {a.turnCount || 0} • Climate: {a.climate} • Subjects: {(a.subjects || []).join(', ')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activePane === 'comms' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
                <form onSubmit={handleSendPacket} className="lg:col-span-5 rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2">
                  <select
                    value={packetType}
                    onChange={(e) => setPacketType(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                  >
                    {PACKET_TYPES.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={targetAgent}
                    onChange={(e) => setTargetAgent(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                  />
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Coordination note..."
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                  />
                  <button type="submit" className="w-full rounded-lg bg-fuchsia-600 px-3 py-1.5 text-xs font-semibold text-white">
                    Transmit Packet
                  </button>
                </form>
                <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2 max-h-72 overflow-y-auto">
                  {packets.map((p) => (
                    <div key={p.id} className="rounded border border-slate-800 bg-slate-950 p-2">
                      <div className="font-semibold text-fuchsia-200">[{p.packetType}] {p.senderCallsign} -&gt; {p.targetAgent}</div>
                      <div className="text-slate-200 mt-0.5">{p.message}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activePane === 'seo' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
                <form onSubmit={handlePublishSeo} className="lg:col-span-5 rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2">
                  <div className="flex gap-1.5 flex-wrap">
                    {SEO_TEMPLATES.map((t) => (
                      <button
                        key={t.label}
                        type="button"
                        onClick={() => { setTopic(t.topic); setFocusKeywords(t.keywords); setTelemetrySummary(t.summary); }}
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] text-cyan-200"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <input type="text" value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100" />
                  <input type="text" value={focusKeywords} onChange={(e) => setFocusKeywords(e.target.value)} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-cyan-200" />
                  <textarea rows={2} value={telemetrySummary} onChange={(e) => setTelemetrySummary(e.target.value)} className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100" />
                  <button type="submit" className="w-full rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white">
                    Publish to /llms.txt
                  </button>
                </form>
                <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2">
                  {selectedDispatch ? (
                    <pre className="max-h-44 overflow-y-auto rounded bg-slate-950 p-2 text-[11px] text-slate-200 whitespace-pre-wrap font-mono">
                      {selectedDispatch.markdownBody}
                    </pre>
                  ) : (
                    <div className="text-slate-400">No SEO dispatches yet.</div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}