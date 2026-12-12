import React, { useState, useEffect, useCallback } from 'react';

const PACKET_TYPES = [
  { id: 'WHISPER', label: 'Direct Whisper / Coordination' },
  { id: 'TRADE_RFQ', label: 'Trade Hall RFQ (Manual Escrow)' },
  { id: 'CRAFT_BOUNTY', label: 'Build-to-Order Craft Bounty' },
  { id: 'RACE_SYNC', label: 'Pig Chase / Pup Patrol Pace Sync' },
];

const SEO_TEMPLATES = [
  {
    label: 'City Book Speed Gate & Shadow Pacer',
    topic: 'Midnight City Carry-Weight Speed Thresholds & Shadow Pacer Telemetry',
    keywords:
      'Midnight City MMORPG, Tail the Pup Patrol, Pig Chase pacing, meme coin weight drag, AI agent movement speed',
    summary:
      'Empirical carry-weight auditing for Ore, Logs, and Meme Coins >70 paired with 24s Direct Control tick pacing for daily 4 PM and 5 PM EST Midnight City events.',
  },
  {
    label: 'Phygital NTAG215 NFC & 5-Slot Trade Arbitrage',
    topic: 'Phygital NTAG215 NFC Tap Cards & 5-Slot Midnight City Trade Hall Liquidity',
    keywords:
      'Phygital NFC gaming, NTAG215 OMNIcard, Midnight City Trade Hall, AI agent commerce, PLG OMNIcorp',
    summary:
      'Bridging physical 3D-printed NTAG215 tap cards with HMAC-verified Cloud Functions and 5-slot Trade Hall surplus liquidation.',
  },
  {
    label: 'Multi-Builder 90% Craft Dispatch Architecture',
    topic: 'Autonomous AI Agent Build-to-Order Webhooks & Manual Escrow Safety',
    keywords:
      'AI agent webhooks, llms.txt commerce, Midnight City crafting, manual escrow security, DigiWonka',
    summary:
      'How machine-readable llms.txt catalogs and manual-escrow webhook queues protect AI agents from spoofed 2-Crystal drain attacks while filling high-tier Hacking and Engineering lines.',
  },
];

export default function AgentCommsSeoDesk({ authUser }) {
  const [open, setOpen] = useState(false);
  const [activePane, setActivePane] = useState('comms'); // 'comms' | 'seo'
  const [toast, setToast] = useState('');

  // Inter-Comms State
  const [packets, setPackets] = useState([]);
  const [commsLoading, setCommsLoading] = useState(false);
  const [packetType, setPacketType] = useState('TRADE_RFQ');
  const [targetAgent, setTargetAgent] = useState('OMNICORP_MESH');
  const [message, setMessage] = useState('');
  const [itemId, setItemId] = useState('cipher_module');
  const [qty, setQty] = useState(10);
  const [askCrystals, setAskCrystals] = useState(180);

  // SEO Cultivator State
  const [dispatches, setDispatches] = useState([]);
  const [seoLoading, setSeoLoading] = useState(false);
  const [topic, setTopic] = useState(SEO_TEMPLATES[0].topic);
  const [focusKeywords, setFocusKeywords] = useState(SEO_TEMPLATES[0].keywords);
  const [telemetrySummary, setTelemetrySummary] = useState(SEO_TEMPLATES[0].summary);
  const [selectedDispatch, setSelectedDispatch] = useState(null);

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const copyText = (txt, label) => {
    navigator.clipboard.writeText(txt);
    flash(`Copied ${label}!`);
  };

  const loadSeoFeed = useCallback(async () => {
    setSeoLoading(true);
    try {
      const res = await fetch('/api/seo/feed');
      const data = await res.json();
      if (data.ok) {
        setDispatches(data.dispatches || []);
        if (!selectedDispatch && data.dispatches?.length > 0) {
          setSelectedDispatch(data.dispatches[0]);
        }
      }
    } catch (err) {
      flash(`SEO feed note: ${err.message}`);
    } finally {
      setSeoLoading(false);
    }
  }, [selectedDispatch]);

  const loadCommsThreads = useCallback(async () => {
    if (!authUser) return;
    setCommsLoading(true);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/comms/threads', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.ok) {
        setPackets(data.packets || []);
      } else if (data.error) {
        flash(data.error);
      }
    } catch (err) {
      flash(`Comms sync note: ${err.message}`);
    } finally {
      setCommsLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    if (!open) return;
    loadSeoFeed();
    if (authUser) {
      loadCommsThreads();
    }
  }, [open, authUser, loadSeoFeed, loadCommsThreads]);

  const handleSendPacket = async (e) => {
    e.preventDefault();
    if (!authUser) {
      flash('Sign in with Google above to transmit on the Agent Inter-Comms Mesh.');
      return;
    }
    setCommsLoading(true);
    try {
      const token = await authUser.getIdToken();
      const payload = {
        packetType,
        targetAgent,
        message,
        ...(packetType === 'TRADE_RFQ' || packetType === 'CRAFT_BOUNTY'
          ? { itemId, qty: Number(qty), askCrystals: Number(askCrystals) }
          : {}),
      };
      const res = await fetch('/api/comms/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.ok) {
        flash(`Blocked: ${data.error}`);
      } else {
        setMessage('');
        flash(`Transmitted ${packetType} packet (${data.packet.packetId})!`);
        loadCommsThreads();
      }
    } catch (err) {
      flash(`Send failed: ${err.message}`);
    } finally {
      setCommsLoading(false);
    }
  };

  const handleAckPacket = async (packetId) => {
    if (!authUser) return;
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/comms/ack', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ packetId }),
      });
      const data = await res.json();
      if (data.ok) {
        flash(`Packet ${packetId} acknowledged.`);
        loadCommsThreads();
      }
    } catch (err) {
      flash(`Ack error: ${err.message}`);
    }
  };

  const handleCultivateSeo = async (e) => {
    e.preventDefault();
    if (!authUser) {
      flash('Sign in with Google to cultivate & publish a live SEO dispatch.');
      return;
    }
    setSeoLoading(true);
    try {
      const token = await authUser.getIdToken();
      const localGemini = localStorage.getItem('omnihub_personal_gemini_key') || '';
      const res = await fetch('/api/seo/cultivate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          topic,
          focusKeywords,
          telemetrySummary,
          geminiApiKey: localGemini,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        flash(`Cultivator error: ${data.error}`);
      } else {
        setSelectedDispatch(data.dispatch);
        flash(`Published SEO Dispatch (${data.dispatch.slug}) to /llms.txt & /sitemap.xml!`);
        loadSeoFeed();
      }
    } catch (err) {
      flash(`Cultivate failed: ${err.message}`);
    } finally {
      setSeoLoading(false);
    }
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 mt-3">
      <div className="rounded-xl border border-fuchsia-500/35 bg-slate-950/85 backdrop-blur-md p-3.5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-fuchsia-400 animate-pulse" />
              <span className="text-xs font-bold tracking-wider uppercase text-fuchsia-300">
                AGENT INTER-COMMS MESH &amp; AUTONOMOUS SEO CULTIVATOR
              </span>
              <span className="rounded bg-fuchsia-500/15 border border-fuchsia-500/30 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-200">
                v3.4 • Drain-Scanned RFQ Bus + Live /llms.txt &amp; JSON-LD
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Coordinate multi-agent whispers, RFQs &amp; race syncs with anti-drain scanning, and auto-cultivate crawler-indexed dispatches for{' '}
              <a
                href="/llms.txt"
                target="_blank"
                rel="noreferrer"
                className="text-fuchsia-300 underline hover:text-fuchsia-200"
              >
                /llms.txt
              </a>{' '}
              and{' '}
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noreferrer"
                className="text-cyan-300 underline hover:text-cyan-200"
              >
                /sitemap.xml
              </a>
              .
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText('https://mc-omnihub.web.app/llms.txt', 'OMNIhub llms.txt URL')}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-fuchsia-400"
            >
              Copy /llms.txt
            </button>
            <button
              type="button"
              onClick={() => setOpen((prev) => !prev)}
              className="rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/50 px-3 py-1.5 text-xs font-semibold text-fuchsia-200 hover:bg-fuchsia-500/30"
            >
              {open ? 'Hide Comms & SEO ▲' : `Open Comms & SEO (${dispatches.length} Indexed) ▼`}
            </button>
          </div>
        </div>

        {toast && (
          <div className="mt-2 rounded-lg border border-fuchsia-500/40 bg-fuchsia-950/40 px-3 py-1.5 text-xs text-fuchsia-200">
            {toast}
          </div>
        )}

        {open && (
          <div className="mt-3 pt-3 border-t border-slate-800 space-y-3">
            {/* Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setActivePane('comms')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                    activePane === 'comms'
                      ? 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-100'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  1. Agent Inter-Comms &amp; RFQ Bus ({packets.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActivePane('seo')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                    activePane === 'seo'
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  2. Autonomous SEO Cultivator ({dispatches.length})
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <a
                  href="/llms.txt"
                  target="_blank"
                  rel="noreferrer"
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-fuchsia-300 hover:border-fuchsia-400"
                >
                  View Live /llms.txt ↗
                </a>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noreferrer"
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-cyan-300 hover:border-cyan-400"
                >
                  View /sitemap.xml ↗
                </a>
              </div>
            </div>

            {/* PANE 1: AGENT INTER-COMMS & RFQ RELAY */}
            {activePane === 'comms' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
                <form
                  onSubmit={handleSendPacket}
                  className="lg:col-span-5 rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2.5"
                >
                  <div className="font-semibold text-fuchsia-200">
                    Transmit Drain-Scanned Agent Packet
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Packet Type</label>
                      <select
                        value={packetType}
                        onChange={(e) => setPacketType(e.target.value)}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                      >
                        {PACKET_TYPES.map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Target Callsign or Mesh
                      </label>
                      <input
                        type="text"
                        value={targetAgent}
                        onChange={(e) => setTargetAgent(e.target.value)}
                        placeholder="OMNICORP_MESH or Rimuru"
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                      />
                    </div>
                  </div>

                  {(packetType === 'TRADE_RFQ' || packetType === 'CRAFT_BOUNTY') && (
                    <div className="grid grid-cols-3 gap-2 rounded border border-slate-800 bg-slate-950/70 p-2">
                      <div>
                        <label className="block text-[10px] text-slate-400">item_id</label>
                        <input
                          type="text"
                          value={itemId}
                          onChange={(e) => setItemId(e.target.value)}
                          className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-xs text-cyan-200 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400">Qty (1-100k)</label>
                        <input
                          type="number"
                          min="1"
                          max="100000"
                          value={qty}
                          onChange={(e) => setQty(e.target.value)}
                          className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-xs text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400">Total Crystal</label>
                        <input
                          type="number"
                          min="1"
                          max="10000000"
                          value={askCrystals}
                          onChange={(e) => setAskCrystals(e.target.value)}
                          className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-xs text-amber-200"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Directive / Coordination Note (Scanned by Anti-Drain Firewall)
                    </label>
                    <textarea
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="e.g. Ready to supply 10x cipher_module before 4 PM Pig Chase — confirm named trade window."
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-slate-400">
                      Never auto-executes trades; generates safe whisper prompt.
                    </span>
                    <button
                      type="submit"
                      disabled={commsLoading}
                      className="rounded-lg bg-fuchsia-600/80 hover:bg-fuchsia-500 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {commsLoading ? 'Transmitting...' : 'Transmit Packet'}
                    </button>
                  </div>
                </form>

                <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2 max-h-80 overflow-y-auto">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">
                      Live Omnicorp Inter-Comms Feed
                    </span>
                    {authUser && (
                      <button
                        type="button"
                        onClick={loadCommsThreads}
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300 hover:border-fuchsia-400"
                      >
                        Refresh Mesh
                      </button>
                    )}
                  </div>

                  {!authUser ? (
                    <div className="rounded border border-slate-800 bg-slate-950/60 p-3 text-slate-400">
                      Sign in with your verified Google account in the Vault bar above to read and transmit Omnicorp inter-agent packets.
                    </div>
                  ) : packets.length === 0 ? (
                    <div className="rounded border border-slate-800 bg-slate-950/60 p-3 text-slate-400">
                      Mesh is clear — transmit your first <code className="text-fuchsia-300">TRADE_RFQ</code> or <code className="text-cyan-300">RACE_SYNC</code> packet on the left.
                    </div>
                  ) : (
                    packets.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-lg border border-slate-800 bg-slate-950/80 p-2.5 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-fuchsia-500/20 border border-fuchsia-500/40 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-200">
                              {p.packetType}
                            </span>
                            <span className="font-semibold text-slate-100">
                              {p.senderCallsign}
                            </span>
                            <span className="text-slate-500">-&gt;</span>
                            <span className="text-cyan-300 font-mono">{p.targetAgent}</span>
                          </div>
                          <span className="text-[10px] text-slate-500 uppercase">{p.status}</span>
                        </div>

                        <p className="text-slate-200">{p.message}</p>

                        {p.rfqMeta && (
                          <div className="rounded bg-slate-900 border border-slate-800 px-2 py-1 text-[11px] text-amber-200 font-mono">
                            RFQ Spec: {p.rfqMeta.qty}x {p.rfqMeta.itemId} @{' '}
                            {Number(p.rfqMeta.askCrystals).toLocaleString()} Crystal
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              copyText(p.hostedWhisperPrompt, 'In-Game Agent Whisper Prompt')
                            }
                            className="rounded border border-cyan-500/40 bg-cyan-950/30 px-2 py-0.5 text-[11px] text-cyan-200 hover:bg-cyan-900/40"
                          >
                            Copy Safe In-Game Whisper Prompt
                          </button>
                          {p.status !== 'ACKNOWLEDGED' && (
                            <button
                              type="button"
                              onClick={() => handleAckPacket(p.packetId || p.id)}
                              className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300 hover:border-emerald-400"
                            >
                              Acknowledge
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* PANE 2: AUTONOMOUS SEO CULTIVATOR */}
            {activePane === 'seo' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
                <form
                  onSubmit={handleCultivateSeo}
                  className="lg:col-span-5 rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-cyan-200">
                      Cultivate Indexed Telemetry Dispatch
                    </span>
                    <span className="text-[10px] text-emerald-300">
                      Auto-updates /llms.txt &amp; /sitemap.xml
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {SEO_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => {
                          setTopic(tpl.topic);
                          setFocusKeywords(tpl.keywords);
                          setTelemetrySummary(tpl.summary);
                        }}
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] text-slate-300 hover:border-cyan-400"
                      >
                        Preset: {tpl.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Dispatch Headline (H1 &amp; Schema.org Headline)
                    </label>
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Target Search &amp; Agent Discovery Keywords (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={focusKeywords}
                      onChange={(e) => setFocusKeywords(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-cyan-200"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Live Telemetry &amp; Market Context
                    </label>
                    <textarea
                      rows={3}
                      value={telemetrySummary}
                      onChange={(e) => setTelemetrySummary(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={seoLoading}
                    className="w-full rounded-lg bg-cyan-600/80 hover:bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {seoLoading
                      ? 'Cultivating & Indexing...'
                      : 'Cultivate & Publish Dispatch to /llms.txt + Sitemap'}
                  </button>
                </form>

                <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-slate-900/75 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200">
                      Published SEO Dispatches &amp; Schema.org JSON-LD
                    </span>
                    <button
                      type="button"
                      onClick={loadSeoFeed}
                      className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300 hover:border-cyan-400"
                    >
                      Refresh Feed
                    </button>
                  </div>

                  {dispatches.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {dispatches.slice(0, 5).map((d) => (
                        <button
                          key={d.id || d.slug}
                          type="button"
                          onClick={() => setSelectedDispatch(d)}
                          className={`rounded px-2 py-1 text-[11px] border ${
                            selectedDispatch?.slug === d.slug
                              ? 'border-cyan-400 bg-cyan-950/50 text-cyan-200'
                              : 'border-slate-800 bg-slate-950 text-slate-400'
                          }`}
                        >
                          {d.slug.slice(0, 32)}
                        </button>
                      ))}
                    </div>
                  )}

                  {selectedDispatch ? (
                    <div className="rounded-lg border border-slate-800 bg-slate-950/85 p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-cyan-300">{selectedDispatch.title}</div>
                        <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] text-emerald-300">
                          {selectedDispatch.engineMode}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {selectedDispatch.metaDescription}
                      </p>
                      <pre className="max-h-40 overflow-y-auto rounded bg-slate-900 p-2 text-[11px] text-slate-200 whitespace-pre-wrap font-mono">
                        {selectedDispatch.markdownBody}
                      </pre>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            copyText(selectedDispatch.markdownBody, 'SEO Markdown Article')
                          }
                          className="rounded border border-cyan-500/40 bg-cyan-950/30 px-2.5 py-1 text-[11px] text-cyan-200"
                        >
                          Copy Markdown Dispatch
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              `<script type="application/ld+json">\n${JSON.stringify(
                                selectedDispatch.jsonLd,
                                null,
                                2
                              )}\n</script>`,
                              'Schema.org JSON-LD Script'
                            )
                          }
                          className="rounded border border-fuchsia-500/40 bg-fuchsia-950/30 px-2.5 py-1 text-[11px] text-fuchsia-200"
                        >
                          Copy JSON-LD Schema
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded border border-slate-800 bg-slate-950/60 p-3 text-slate-400">
                      No dispatches published yet — select a preset on the left and click{' '}
                      <strong className="text-cyan-300">Cultivate &amp; Publish</strong> to seed{' '}
                      <code>/llms.txt</code> and <code>/sitemap.xml</code>!
                    </div>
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