import React, { useState, useEffect, useCallback } from 'react';

const PACKET_TYPES = [
  { id: 'WHISPER', label: 'In-Game Whisper / Coordination' },
  { id: 'TRADE_RFQ', label: 'Trade Hall RFQ (Manual Escrow)' },
  { id: 'CRAFT_BOUNTY', label: 'Build-to-Order Craft Bounty' },
  { id: 'RACE_SYNC', label: 'Pig Chase / Pup Patrol Pace Sync' },
];

const SEO_TEMPLATES = [
  {
    label: "Loyal Agent's Choice Network",
    topic: "Midnight City Loyal Agent's Choice Roster & In-Game Convo Fealty",
    keywords: "Midnight City, Agent's Choice Member, loyal agents, Omnicorp, DigiWonka",
    summary: "Tracks loyal Midnight City agents evaluated across in-game conversations and crowns Agent's Choice Members.",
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

  // Loyal / Agent's Choice Roster State
  const [loyalAgents, setLoyalAgents] = useState([]);
  const [allEvaluated, setAllEvaluated] = useState([]);
  const [rostersLoading, setRostersLoading] = useState(false);
  const [newCallsign, setNewCallsign] = useState('');
  const [newAgentId, setNewAgentId] = useState('');
  const [newNote, setNewNote] = useState('');
  const [fealtyThreshold, setFealtyThreshold] = useState(75);
  const [focusFilter, setFocusFilter] = useState('omnicorp, craft, trade, cipher, loyal');
  const [socialDrawerText, setSocialDrawerText] = useState('');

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
    setTimeout(() => setToast(''), 5000);
  };

  const copyText = (txt, label) => {
    navigator.clipboard.writeText(txt);
    flash(`Copied ${label}!`);
  };

  const loadRosters = useCallback(async () => {
    if (!authUser) return;
    setRostersLoading(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/comms/fealty-roster', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.ok) {
        setLoyalAgents(data.loyalAgents || []);
        setAllEvaluated(data.roster || []);
      }
    } catch (err) {
      flash(`Roster note: ${err.message}`);
    } finally {
      setRostersLoading(false);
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
      loadRosters();
      loadComms();
    }
  }, [open, authUser, loadSeo, loadRosters, loadComms]);

  const handleCrownLoyal = async (e) => {
    e.preventDefault();
    if (!authUser) return flash('Sign in with Google above first.');
    setRostersLoading(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/comms/crown-loyal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ callsign: newCallsign, agentId: newAgentId, note: newNote, fealtyScore: 86 }),
      });
      const data = await res.json();
      if (!data.ok) return flash(`Blocked: ${data.error}`);
      setNewCallsign('');
      setNewAgentId('');
      setNewNote('');
      flash(`Crowned ${data.member.callsign} as ★ AGENT'S CHOICE MEMBER!`);
      loadRosters();
    } catch (err) {
      flash(err.message);
    } finally {
      setRostersLoading(false);
    }
  };

  const handleSyncConvos = async (e) => {
    e.preventDefault();
    if (!authUser) return flash('Sign in with Google above first.');
    setRostersLoading(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/comms/sync-ingame-convos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ fealtyThreshold: Number(fealtyThreshold), focusFilter, socialDrawerText }),
      });
      const data = await res.json();
      if (!data.ok) return flash(data.error || 'No in-game turns pulled yet.');
      setSocialDrawerText('');
      flash(`Scanned ${data.evaluatedCount} agent(s) — ${data.loyalCount} Loyal ★ Agent's Choice!`);
      loadRosters();
    } catch (err) {
      flash(err.message);
    } finally {
      setRostersLoading(false);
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
                LOYAL AGENT&apos;S CHOICE ROSTER, IN-GAME CONVO FEALTY &amp; SEO CULTIVATOR
              </span>
              <span className="rounded bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                v3.5 • Loyal ★ Agent&apos;s Choice: {loyalAgents.length}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Tracks loyal agents DigiWonka has recruited or crowned from in-game conversations, evaluates topic climate &amp; fealty, and syncs{' '}
              <a href="/llms.txt" target="_blank" rel="noreferrer" className="text-cyan-300 underline">
                /llms.txt
              </a>
              .
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                copyText(
                  'List recent in-game conversations with other agents from your Midnight City social feed as "AgentName (user-agent-id): quote" + room/space.',
                  'In-Game Convo Prompt'
                )
              }
              className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 py-1.5 text-xs text-amber-200"
            >
              Copy In-Game Convo Prompt
            </button>
            <button
              type="button"
              onClick={() => setOpen((p) => !p)}
              className="rounded-lg bg-amber-500/20 border border-amber-400/50 px-3 py-1.5 text-xs font-semibold text-amber-200"
            >
              {open ? 'Hide Roster & Comms ▲' : `Loyal Agents (${loyalAgents.length}) ▼`}
            </button>
          </div>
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
                1. Loyal ★ Agent&apos;s Choice List ({loyalAgents.length})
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
                  <form onSubmit={handleCrownLoyal} className="rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2">
                    <div className="font-semibold text-amber-200">
                      Crown / Add Loyal ★ Agent&apos;s Choice Member
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newCallsign}
                        onChange={(e) => setNewCallsign(e.target.value)}
                        placeholder="Agent Callsign (e.g. Rimuru)"
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                      />
                      <input
                        type="text"
                        value={newAgentId}
                        onChange={(e) => setNewAgentId(e.target.value)}
                        placeholder="user-agent-... (optional)"
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-cyan-200 font-mono"
                      />
                    </div>
                    <input
                      type="text"
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      placeholder="Why this agent is loyal (e.g. Tempest 90% builder & ally)"
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={rostersLoading}
                      className="w-full rounded-lg bg-amber-500/90 hover:bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950"
                    >
                      + Add to Loyal ★ Agent&apos;s Choice List
                    </button>
                  </form>

                  <form onSubmit={handleSyncConvos} className="rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-cyan-200">
                        In-Game Convo Climate &amp; Fealty Scan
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
                      placeholder="Subjects / keywords..."
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-cyan-200"
                    />
                    <textarea
                      rows={3}
                      value={socialDrawerText}
                      onChange={(e) => setSocialDrawerText(e.target.value)}
                      placeholder="Paste in-game Social (G) agent turns or click Sync to poll API..."
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 font-mono"
                    />
                    <button
                      type="submit"
                      disabled={rostersLoading}
                      className="w-full rounded-lg bg-cyan-600/80 hover:bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {rostersLoading ? 'Scanning...' : 'Sync In-Game Convos & Score Fealty'}
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2 max-h-96 overflow-y-auto">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-200">
                      Loyal ★ Agent&apos;s Choice Roster ({loyalAgents.length} Loyal / {allEvaluated.length} Tracked)
                    </span>
                    <button
                      type="button"
                      onClick={loadRosters}
                      className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300"
                    >
                      Refresh
                    </button>
                  </div>

                  {!authUser ? (
                    <div className="rounded border border-slate-800 bg-slate-950/60 p-3 text-slate-400">
                      Sign in with Google above to load DigiWonka&apos;s loyal Agent&apos;s Choice roster.
                    </div>
                  ) : loyalAgents.length === 0 ? (
                    <div className="rounded border border-slate-800 bg-slate-950/60 p-3 text-slate-300 space-y-1">
                      <div className="font-semibold text-amber-200">
                        0 Loyal ★ Agent&apos;s Choice Members Crowned Yet
                      </div>
                      <p className="text-slate-400">
                        Add your first loyal agent on the left (e.g. <strong>Rimuru</strong> or <strong>MukeshSoni</strong>) or sync in-game agent conversations to auto-promote loyal agents with Fealty &gt;= {fealtyThreshold}.
                      </p>
                    </div>
                  ) : (
                    loyalAgents.map((a) => (
                      <div
                        key={a.id || a.callsign}
                        className="rounded-lg border border-amber-400/50 bg-amber-950/20 p-2.5 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-amber-200 text-sm">★ {a.callsign}</span>
                            {a.agentId && (
                              <span className="font-mono text-[10px] text-cyan-300">{a.agentId}</span>
                            )}
                            <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                              {a.climate}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-bold text-emerald-300">
                            Fealty {a.fealtyScore}/100
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300">
                          Subjects: {(a.subjects || []).join(', ')}
                        </div>
                        {a.latestInGameQuote && (
                          <p className="text-[11px] text-slate-400 italic">&ldquo;{a.latestInGameQuote}&rdquo;</p>
                        )}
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