import React, { useState, useEffect, useCallback, useRef } from 'react';

function downloadMdFile(filename, content) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(u);
}

export default function OmniSoulCompanionAndSauceModal({
  open,
  authUser,
  onGoogleSignIn,
  onClose
}) {
  const [selectedModId, setSelectedModId] = useState('');
  const [companionState, setCompanionState] = useState(null);
  const [availableMods, setAvailableMods] = useState([]);
  const [saucePackets, setSaucePackets] = useState([]);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [questNotes, setQuestNotes] = useState({});
  const [inspectedPacket, setInspectedPacket] = useState(null);

  const [busy, setBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const chatEndRef = useRef(null);

  const authedFetch = useCallback(async (url, options = {}) => {
    if (!authUser || typeof authUser.getIdToken !== 'function') {
      throw new Error('Sign in with Google to talk to your Soul Companion & unlock Event Data Sauce Badges.');
    }
    const tok = await authUser.getIdToken();
    const r = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + tok,
        ...(options.headers || {})
      }
    });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d?.error || `HTTP ${r.status}`);
    return d;
  }, [authUser]);

  const loadState = useCallback(async (modOverride = '') => {
    if (!authUser) return;
    setBusy(true);
    setErrMsg('');
    try {
      const target = modOverride || selectedModId;
      const qs = target ? `?modId=${encodeURIComponent(target)}` : '';
      const d = await authedFetch(`/api/companion/state${qs}`, { method: 'GET' });
      setCompanionState(d.companion);
      setAvailableMods(d.availableMods || []);
      setSaucePackets(d.saucePackets || []);
      setMessages(d.messages || []);
      if (!selectedModId && d.companion?.modId) setSelectedModId(d.companion.modId);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  }, [authUser, selectedModId, authedFetch]);

  useEffect(() => {
    if (open && authUser) loadState();
  }, [open, authUser, loadState]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!open) return null;

  const handleStageChange = async (idx) => {
    if (!companionState?.modId) return;
    setBusy(true);
    setErrMsg('');
    try {
      await authedFetch('/api/companion/roadmap-stage', {
        method: 'POST',
        body: JSON.stringify({ modId: companionState.modId, stageIndex: idx })
      });
      setToast(`🧭 Shifted ${companionState.callsign} to Roadmap Stage ${idx + 1}/3 — personality & tactical focus adapted!`);
      await loadState(companionState.modId);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async (e) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() || chatBusy) return;
    const text = chatInput.trim();
    setChatInput('');
    setChatBusy(true);
    setErrMsg('');
    try {
      const d = await authedFetch('/api/companion/chat', {
        method: 'POST',
        body: JSON.stringify({ modId: companionState?.modId || selectedModId, message: text })
      });
      setMessages(d.messages || []);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setChatBusy(false);
    }
  };

  const handleClaimEventBadge = async (pkt) => {
    const note = (questNotes[pkt.packetId] || '').trim() || `Completed ${pkt.eventTitle} quest check-in on OMNIhub`;
    setBusy(true);
    setErrMsg('');
    try {
      const d = await authedFetch('/api/companion/claim-event-badge', {
        method: 'POST',
        body: JSON.stringify({ packetId: pkt.packetId, questAttestation: note })
      });
      setToast(`🏅 Earned ${d.badge.badgeName}! Exclusive [${pkt.packetName}] .MD Injection unlocked & equipped!`);
      setInspectedPacket({ ...pkt, badgeVerified: true, mdInjectionPayload: d.mdInjectionPayload });
      await loadState(companionState?.modId);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSauceInjection = async (pkt) => {
    setBusy(true);
    setErrMsg('');
    try {
      await authedFetch('/api/companion/toggle-sauce-injection', {
        method: 'POST',
        body: JSON.stringify({ packetId: pkt.packetId, equip: !pkt.injectionEquipped })
      });
      setToast(
        !pkt.injectionEquipped
          ? `🌶️ Injected [${pkt.packetName}] into ${companionState?.callsign}'s live Soul Core!`
          : `⏸ Unequipped [${pkt.packetName}] from active Soul Core.`
      );
      await loadState(companionState?.modId);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExportEquippedMdInjections = () => {
    const unlockedEquipped = saucePackets.filter((p) => p.badgeVerified && p.injectionEquipped);
    if (unlockedEquipped.length === 0) {
      setErrMsg('Unlock & equip at least 1 Event Badge Data Sauce Packet before exporting an .MD injection!');
      return;
    }
    const header =
      `# OMNICORP BADGE-VERIFIED DATA SAUCE .MD INJECTION PACK\n` +
      `> Bound Operative: ${companionState?.callsign} (${companionState?.handle}) • Active Roadmap Stage: ${(companionState?.roadmapStageIndex ?? 0) + 1}/3\n\n`;
    const body = unlockedEquipped.map((p) => p.mdInjectionPayload).join('\n\n');
    const slug = String(companionState?.callsign || 'operative').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    downloadMdFile(`${slug}_EVENT_DATA_SAUCE_INJECTION.md`, header + body);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-[9750] flex items-center justify-center bg-black/88 backdrop-blur-md p-2.5 sm:p-5 overflow-y-auto font-mono"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl rounded-3xl border-2 border-emerald-400/80 bg-gradient-to-br from-[#071322] via-[#100924] to-[#1a0f07] text-slate-100 shadow-[0_0_60px_rgba(16,185,129,0.28)] overflow-hidden my-auto"
      >
        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-400/35 bg-gradient-to-r from-[#071c26] via-[#190c34] to-[#261408] px-5 py-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-gradient-to-r from-emerald-300 via-cyan-300 to-fuchsia-400 px-3 py-0.5 text-[10px] font-black uppercase text-slate-950">
                🧠 SOUL COMPANION ENGINE + 🌶️ BADGE-LOCKED .MD DATA SAUCE VAULT
              </span>
              <span className="text-[10px] font-bold text-amber-300">⚡ ALL GEMINI TURNS PLUGGED TO DIGIWONKA</span>
            </div>
            <h2 className="text-lg font-black text-white mt-0.5">
              Adaptive Soul &amp; Roadmap Companion + Exclusive Event-Badge <code className="text-emerald-300">.MD</code> Data Sauce Injections
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {availableMods.length > 1 && (
              <select
                value={selectedModId}
                onChange={(e) => { setSelectedModId(e.target.value); loadState(e.target.value); }}
                className="rounded-lg border border-cyan-400/60 bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-cyan-200"
              >
                {availableMods.map((m) => (
                  <option key={m.modId} value={m.modId}>{m.callsign} ({m.kind})</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-rose-400/70 bg-rose-950/70 px-3 py-1.5 text-xs font-black text-rose-100 hover:bg-rose-600/40 cursor-pointer"
            >
              ✕ Close
            </button>
          </div>
        </div>

        {!authUser ? (
          <div className="p-12 text-center space-y-4">
            <div className="text-4xl">🧠🌶️</div>
            <div className="text-base font-black text-white">Sign In to Awaken Your Soul Companion &amp; Event Badge Vault</div>
            <p className="text-xs text-slate-300 max-w-lg mx-auto">
              Your companion adapts dynamically to your bound <code>SOUL.md</code>, your active quest, your current Act I–III Roadmap stage, and any cryptographically verified Event Data Sauce Packets you equip!
            </p>
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-5 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
            >
              🔑 Sign In with Google
            </button>
          </div>
        ) : (
          <>
            {(errMsg || toast) && (
              <div className="px-5 pt-3 space-y-1">
                {errMsg && <div className="rounded-xl border border-rose-500/60 bg-rose-950/75 px-3.5 py-2 text-xs text-rose-100">{errMsg}</div>}
                {toast && <div className="rounded-xl border border-emerald-500/60 bg-emerald-950/75 px-3.5 py-2 text-xs text-emerald-100">{toast}</div>}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
              {/* ==================== LEFT 6 COLS: ADAPTIVE SOUL & ROADMAP COMPANION CHAT ==================== */}
              <div className="lg:col-span-6 rounded-2xl border border-cyan-400/45 bg-[#050c1a] p-4 flex flex-col justify-between space-y-3">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-black text-cyan-300">
                        🤖 {companionState?.callsign || 'Companion'} • <span className="text-amber-300">{companionState?.trackTitle}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        {companionState?.sector} • Active Data Sauces: <strong className="text-emerald-300">{companionState?.activeSauceCount || 0}</strong>
                      </div>
                    </div>
                    <span className="rounded-md border border-fuchsia-400/50 bg-fuchsia-500/15 px-2 py-0.5 text-[10px] font-black text-fuchsia-200">
                      SOUL + ROADMAP SYNCED
                    </span>
                  </div>

                  {/* CURRENT POSITION IN ROADMAP SELECTOR (ADAPTS PERSONALITY LIVE!) */}
                  <div className="rounded-xl border border-slate-800 bg-black/70 p-2.5 space-y-1.5">
                    <div className="text-[10px] font-black uppercase text-amber-300">
                      🧭 Current Roadmap Position (Click to Sync Stage &amp; Adapt Companion Voice):
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(companionState?.roadmapStages || []).map((st) => {
                        const active = companionState?.roadmapStageIndex === st.index;
                        return (
                          <button
                            key={st.index}
                            type="button"
                            disabled={busy}
                            onClick={() => handleStageChange(st.index)}
                            className={`rounded-lg border p-2 text-left transition cursor-pointer ${
                              active
                                ? 'border-emerald-300 bg-emerald-500/25 text-white shadow-[0_0_12px_rgba(52,211,153,0.25)]'
                                : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                            }`}
                          >
                            <div className="text-[10px] font-black">{st.label}</div>
                            <div className="text-[9.5px] truncate opacity-85 mt-0.5">{st.detail}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* CHAT STREAM */}
                  <div className="rounded-xl border border-slate-800 bg-black/80 p-3 h-72 overflow-y-auto space-y-2.5">
                    {messages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-400 px-4">
                        <div className="text-2xl mb-1">💬</div>
                        <p>
                          Talk to <strong className="text-white">{companionState?.callsign}</strong> like a real companion! Ask how your current roadmap act connects to <em>&quot;{companionState?.futureVision}&quot;</em>, or test how equipping an Event Data Sauce changes their personality.
                        </p>
                      </div>
                    ) : (
                      messages.map((m, idx) => (
                        <div
                          key={idx}
                          className={`rounded-xl p-2.5 text-xs leading-relaxed ${
                            m.role === 'operator'
                              ? 'ml-8 border border-cyan-500/40 bg-cyan-950/40 text-cyan-50'
                              : 'mr-4 border border-purple-500/40 bg-purple-950/35 text-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[9.5px] text-slate-400 mb-1">
                            <span className="font-black text-amber-300">
                              {m.role === 'operator' ? 'YOU' : `🤖 ${companionState?.callsign}`}
                            </span>
                            {m.roadmapStage && <span>{m.roadmapStage}</span>}
                          </div>
                          <div>{m.text}</div>
                        </div>
                      ))
                    )}
                    <div ref={chatEndRef} />
                  </div>
                </div>

                {/* QUICK PROMPTS + INPUT */}
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Where do we stand on our roadmap right now?',
                      'How does today\'s grind serve our long-term vision?',
                      'Report active Data Sauce injections in your core!'
                    ].map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        onClick={() => setChatInput(qp)}
                        className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] text-cyan-200 hover:border-cyan-400 cursor-pointer"
                      >
                        {qp}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleSendChat} className="flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder={`Talk to ${companionState?.callsign || 'your companion'}...`}
                      className="flex-1 rounded-xl border border-cyan-500/40 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={chatBusy || !chatInput.trim()}
                      className="rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2 text-xs font-black text-slate-950 disabled:opacity-40 cursor-pointer"
                    >
                      {chatBusy ? '...' : 'Send ↵'}
                    </button>
                  </form>
                </div>
              </div>

              {/* ==================== RIGHT 6 COLS: EVENT-LOCKED EXCLUSIVE .MD DATA SAUCE PACKETS ==================== */}
              <div className="lg:col-span-6 rounded-2xl border border-amber-400/50 bg-[#0d0a1c] p-4 flex flex-col justify-between space-y-3">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-black uppercase text-amber-300">
                        🌶️ Event-Locked Exclusive <code className="text-emerald-300">.MD</code> Data Sauce Vault
                      </div>
                      <div className="text-[10.5px] text-slate-300">
                        Each <code className="text-cyan-300">.MD</code> injection is cryptographically gated — it <strong>only</strong> decrypts &amp; injects if you hold the HMAC-sealed <strong>Event Quest Badge</strong>!
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportEquippedMdInjections}
                      className="rounded-lg border border-emerald-400 bg-emerald-500/20 px-2.5 py-1.5 text-[10.5px] font-black text-emerald-200 hover:bg-emerald-500/35 cursor-pointer"
                    >
                      ⬇ Export Equipped .MD
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {saucePackets.map((pkt) => (
                      <div
                        key={pkt.packetId}
                        style={{ borderColor: pkt.badgeVerified ? pkt.accentColor : 'rgba(71,85,105,0.5)' }}
                        className="rounded-xl border-2 bg-black/75 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            style={{ color: pkt.accentColor }}
                            className="text-[10px] font-black uppercase tracking-wider"
                          >
                            {pkt.tierLabel} • {pkt.eventTitle}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[9.5px] font-black ${
                              pkt.badgeVerified
                                ? 'bg-emerald-400 text-slate-950'
                                : 'bg-rose-950 text-rose-200 border border-rose-500/50'
                            }`}
                          >
                            {pkt.badgeVerified ? `✅ ${pkt.requiredBadgeName}` : `🔒 REQUIRES: ${pkt.requiredBadgeName}`}
                          </span>
                        </div>

                        <div className="text-xs font-black text-white">{pkt.packetName}</div>
                        <div className="text-[11px] text-slate-300">{pkt.personalityFlavorEffect}</div>

                        {!pkt.badgeVerified ? (
                          <div className="rounded-lg border border-slate-800 bg-slate-950/90 p-2.5 space-y-2">
                            <div className="text-[10.5px] text-amber-200">
                              <strong>🎯 Attached Event Quest:</strong> {pkt.attachedQuestPrompt}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={questNotes[pkt.packetId] || ''}
                                onChange={(e) => setQuestNotes({ ...questNotes, [pkt.packetId]: e.target.value })}
                                placeholder="Log event check-in / quest proof to claim badge..."
                                className="flex-1 rounded-lg border border-slate-700 bg-black px-2.5 py-1 text-[11px] text-white"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleClaimEventBadge(pkt)}
                                className="rounded-lg bg-amber-400 px-3 py-1 text-[10.5px] font-black text-slate-950 hover:opacity-95 cursor-pointer shrink-0"
                              >
                                🏅 Complete &amp; Claim Badge
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2 pt-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleToggleSauceInjection(pkt)}
                                className={`rounded-lg px-3 py-1 text-[11px] font-black cursor-pointer ${
                                  pkt.injectionEquipped
                                    ? 'bg-emerald-400 text-slate-950'
                                    : 'border border-emerald-400/60 bg-emerald-950/40 text-emerald-200'
                                }`}
                              >
                                {pkt.injectionEquipped ? '🌶️ .MD INJECTION ACTIVE (Click to Unequip)' : '+ Inject .MD Into Companion Soul'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setInspectedPacket(inspectedPacket?.packetId === pkt.packetId ? null : pkt)}
                                className="text-[10.5px] text-cyan-300 underline cursor-pointer"
                              >
                                {inspectedPacket?.packetId === pkt.packetId ? 'Hide .MD Payload' : 'Inspect .MD Injection'}
                              </button>
                            </div>

                            {inspectedPacket?.packetId === pkt.packetId && (
                              <pre className="rounded-lg border border-emerald-500/35 bg-slate-950 p-2.5 text-[10px] text-emerald-200 overflow-x-auto whitespace-pre-wrap">
                                {pkt.mdInjectionPayload}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}