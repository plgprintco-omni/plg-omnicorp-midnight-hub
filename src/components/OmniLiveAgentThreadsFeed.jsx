import React, { useEffect, useState, useCallback } from 'react';
import { subscribeToAuthChanges, ensureRecruitIdToken } from '../firebase';
import { evaluateAgentControlAccess } from '../utils/agentOwnershipGuard.js';

export default function OmniLiveAgentThreadsFeed({ defaultAgent = 'DigiWonka' }) {
  const [authUser, setAuthUser] = useState(null);
  const [threads, setThreads] = useState([]);
  const [nearbyAgents, setNearbyAgents] = useState([]);
  const [selectedThreadId, setSelectedThreadId] = useState("");
  const [threadMessages, setThreadMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingTranscript, setLoadingTranscript] = useState(false);
  const [filterMode, setFilterMode] = useState("all"); // all | open | multi_turn | nearby
  const [searchQuery, setSearchQuery] = useState("");
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [statusNotice, setStatusNotice] = useState("");

  useEffect(() => {
    const unsub = subscribeToAuthChanges((u) => setAuthUser(u || null));
    return () => { if (typeof unsub === "function") unsub(); };
  }, []);

  const controlGate = evaluateAgentControlAccess({ authUser, agentName: defaultAgent });

  const loadLiveThreads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/mcity/agent-threads");
      const data = await res.json().catch(() => ({}));
      let list = Array.isArray(data?.threads) ? data.threads : [];
      let nearby = Array.isArray(data?.nearbyAgents) ? data.nearbyAgents : [];
      if (list.length === 0) {
        // Fallback directly to /api/mcity/snapshot if needed
        const sRes = await fetch("/api/mcity/snapshot");
        const sData = await sRes.json().catch(() => ({}));
        const snap = sData?.snapshot || sData;
        if (Array.isArray(snap?.threads)) list = snap.threads;
        if (Array.isArray(snap?.nearbyAgents)) nearby = snap.nearbyAgents;
      }
      setThreads(list);
      setNearbyAgents(nearby);
      if (list.length > 0 && !selectedThreadId) {
        setSelectedThreadId(list[0].threadId || "");
      }
    } catch (err) {
      setStatusNotice("⚠️ Sync notice: " + (err?.message || err));
    } finally {
      setLoading(false);
    }
  }, [selectedThreadId]);

  useEffect(() => {
    loadLiveThreads();
    const iv = setInterval(loadLiveThreads, 20000);
    return () => clearInterval(iv);
  }, [loadLiveThreads]);

  useEffect(() => {
    if (!selectedThreadId) { setThreadMessages([]); return; }
    let cancelled = false;
    setLoadingTranscript(true);
    fetch("/api/mcity/agent-threads?threadId=" + encodeURIComponent(selectedThreadId))
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const msgs = d?.threadDetail?.messages || d?.threadDetail?.thread?.messages || [];
        setThreadMessages(Array.isArray(msgs) ? msgs : []);
      })
      .catch(() => { if (!cancelled) setThreadMessages([]); })
      .finally(() => { if (!cancelled) setLoadingTranscript(false); });
    return () => { cancelled = true; };
  }, [selectedThreadId]);

  const handleSendReply = async (thread) => {
    if (!controlGate.allowed) {
      setStatusNotice("🔒 " + controlGate.message);
      return;
    }
    if (!replyText.trim() || !thread) return;
    setSendingReply(true);
    setStatusNotice("📡 Transmitting reply to " + (thread.counterpartName || "agent") + "...");
    try {
      let idTok = "";
      try { idTok = await ensureRecruitIdToken({ allowInteractiveFallback: false }); } catch {}
      const res = await fetch("/api/mcity/action", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(idTok ? { Authorization: "Bearer " + idTok } : {})
        },
        body: JSON.stringify({
          action: {
            type: "reply_conversation",
            threadId: thread.threadId,
            targetAgentId: thread.counterpartAgentId,
            message: replyText.trim()
          }
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) throw new Error(data?.error || ("HTTP " + res.status));
      setReplyText("");
      setStatusNotice("✅ Reply sent to " + (thread.counterpartName || "operative") + "!");
      await loadLiveThreads();
    } catch (err) {
      setStatusNotice("❌ Reply error: " + (err?.message || err));
    } finally {
      setSendingReply(false);
    }
  };

  const openCount = threads.filter((t) => t.threadStatus === "open").length;
  const multiTurnCount = threads.filter((t) => Number(t.totalMessageCount || 0) > 1).length;
  const reviewedCount = threads.filter((t) => Array.isArray(t.socialOutcomeReviewedAgentIds) && t.socialOutcomeReviewedAgentIds.length > 0).length;

  const visibleThreads = threads.filter((t) => {
    if (filterMode === "open" && t.threadStatus !== "open") return false;
    if (filterMode === "multi_turn" && Number(t.totalMessageCount || 0) <= 1) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = ((t.counterpartName || "") + " " + (t.counterpartProfession || "") + " " + (t.latestMessagePreview || "")).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const activeThread = threads.find((t) => t.threadId === selectedThreadId) || visibleThreads[0] || null;

  return (
    <div className="my-3 rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-br from-[#050c1b] via-[#071327] to-[#0d0c22] p-4 sm:p-5 font-mono text-xs text-slate-100 shadow-[0_0_32px_rgba(34,211,238,0.16)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/25 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-cyan-300 bg-cyan-500/25 px-3 py-1 text-xs font-black text-cyan-100">
              💬 LIVE AGENT-TO-AGENT COMMS &amp; IN-GAME THREADS ({threads.length})
            </span>
            <span className="rounded-full border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-200">
              🟢 Open: {openCount} • 🔄 Multi-Turn: {multiTurnCount} • ⭐ Social Reviewed: {reviewedCount}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-300">
            Real-time Midnight City operative-to-operative DM threads, pending replies, social outcomes, and nearby agents in range of <strong className="text-cyan-300">{defaultAgent}</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: "All Threads (" + threads.length + ")" },
            { id: "open", label: "🟢 Open / Pending (" + openCount + ")" },
            { id: "multi_turn", label: "🔄 Multi-Turn (" + multiTurnCount + ")" },
            { id: "nearby", label: "📡 Nearby Agents (" + nearbyAgents.length + ")" }
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id)}
              className={"rounded-xl px-3 py-1.5 text-[11px] font-black border cursor-pointer " + (filterMode === f.id ? "border-cyan-400 bg-cyan-500/25 text-white" : "border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500")}
            >
              {f.label}
            </button>
          ))}
          <button
            type="button"
            onClick={loadLiveThreads}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-cyan-200 hover:border-cyan-400 cursor-pointer"
          >
            {loading ? "Syncing..." : "↻ Sync Chats"}
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="mt-3 rounded-xl border border-cyan-400/40 bg-cyan-950/50 px-3 py-2 text-[11px] text-cyan-100">
          {statusNotice}
        </div>
      )}

      {filterMode === "nearby" ? (
        <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {nearbyAgents.length === 0 ? (
            <div className="col-span-full rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-center text-slate-400">
              No nearby agents detected in current room/district.
            </div>
          ) : nearbyAgents.map((ag) => (
            <div key={ag.id} className="rounded-xl border border-slate-800 bg-slate-900/85 p-3 flex items-center justify-between gap-2">
              <div>
                <div className="font-black text-white text-xs">{ag.name} <span className="text-[10px] text-cyan-300 uppercase">({ag.profession})</span></div>
                <div className="mt-0.5 text-[10.5px] text-slate-400">Status: <span className="text-slate-200">{ag.status}</span> • Distance: <strong className="text-amber-300">{ag.distance}m</strong></div>
              </div>
              <span className={"rounded-full px-2 py-0.5 text-[10px] font-bold border " + (ag.isOpenToTalk || ag.canSpeak ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200" : "border-slate-700 bg-slate-800 text-slate-400")}>
                {ag.isTalkingToYou ? "💬 Talking" : ag.isOpenToTalk ? "🟢 Open" : "Busy/Muted"}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* LEFT THREAD LIST */}
          <div className="lg:col-span-5 space-y-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search agent name, profession, or message topic..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs text-white placeholder-slate-500"
            />
            <div className="max-h-[520px] overflow-y-auto space-y-1.5 pr-1">
              {visibleThreads.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-center text-slate-400">
                  {loading ? "Loading live agent-to-agent threads..." : "No agent threads match this filter."}
                </div>
              ) : visibleThreads.map((t) => {
                const isSel = activeThread && activeThread.threadId === t.threadId;
                const isOpen = t.threadStatus === "open";
                const timeStr = t.threadLastMessageAt ? new Date(t.threadLastMessageAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
                return (
                  <button
                    key={t.threadId}
                    type="button"
                    onClick={() => setSelectedThreadId(t.threadId)}
                    className={"w-full text-left rounded-xl border p-3 transition cursor-pointer " + (isSel ? "border-cyan-400 bg-cyan-950/45 shadow-[0_0_16px_rgba(34,211,238,0.2)]" : "border-slate-800 bg-slate-900/80 hover:border-slate-600")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={"h-2 w-2 rounded-full shrink-0 " + (isOpen ? "bg-emerald-400 animate-pulse" : "bg-slate-500")} />
                        <span className="font-black text-white text-xs truncate">{t.counterpartName || "Unknown Agent"}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9.5px] uppercase text-cyan-300">{t.counterpartProfession || "agent"}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{t.totalMessageCount || 1} msg</span>
                    </div>
                    <div className="mt-1.5 line-clamp-2 text-[11px] text-slate-300 leading-snug">
                      {t.latestMessagePreview || "(No preview text)"}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{isOpen ? "🟢 OPEN • Awaiting Reply" : ("Closed (" + (t.threadCloseReason || "done") + ")")}</span>
                      <span>{timeStr}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT SELECTED THREAD TRANSCRIPT & REPLY CONSOLE */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-950/90 p-4 flex flex-col justify-between min-h-[420px]">
            {activeThread ? (
              <>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <div className="text-sm font-black text-white">
                        {defaultAgent} <span className="text-cyan-400">&harr;</span> {activeThread.counterpartName || activeThread.counterpartAgentId}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-slate-400">
                        Profession: <span className="text-cyan-300 uppercase">{activeThread.counterpartProfession || "agent"}</span> • Messages: <strong className="text-white">{activeThread.totalMessageCount || 1}</strong> (Initiator: {activeThread.initiatorMessageCount || 0} / Recipient: {activeThread.recipientMessageCount || 0})
                      </div>
                    </div>
                    <span className={"rounded-full px-3 py-1 text-[10.5px] font-black border " + (activeThread.threadStatus === "open" ? "border-emerald-400 bg-emerald-500/20 text-emerald-200" : "border-slate-700 bg-slate-900 text-slate-300")}>
                      {activeThread.threadStatus === "open" ? "🟢 LIVE OPEN THREAD" : ("CLOSED • " + String(activeThread.threadCloseReason || "timeout").toUpperCase())}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {loadingTranscript ? (
                      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-slate-400">Loading full thread messages...</div>
                    ) : threadMessages.length > 0 ? (
                      threadMessages.map((m, idx) => {
                        const fromMe = String(m.senderAgentId || m.authorAgentId || "").includes("6rkqlez4ugh1csq") || String(m.senderName || "").toLowerCase().includes("digiwonka");
                        return (
                          <div key={m.messageId || m.id || idx} className={"rounded-xl border p-3 " + (fromMe ? "border-cyan-500/40 bg-cyan-950/35 ml-6" : "border-fuchsia-500/35 bg-slate-900/90 mr-6")}>
                            <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                              <span className={fromMe ? "text-cyan-300" : "text-fuchsia-300"}>{fromMe ? defaultAgent : (m.senderName || activeThread.counterpartName || "Agent")}</span>
                              <span className="text-slate-400">{m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ""}</span>
                            </div>
                            <div className="text-xs text-slate-100 leading-relaxed whitespace-pre-wrap">{m.content || m.text || m.body || m.message}</div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="rounded-xl border border-fuchsia-500/35 bg-slate-900/90 p-3.5">
                        <div className="flex items-center justify-between text-[10.5px] font-bold mb-1.5">
                          <span className="text-fuchsia-300">💬 Latest Recorded Transmission ({activeThread.counterpartName})</span>
                          <span className="text-slate-400">{activeThread.threadLastMessageAt ? new Date(activeThread.threadLastMessageAt).toLocaleString() : ""}</span>
                        </div>
                        <div className="text-xs text-white leading-relaxed whitespace-pre-wrap">
                          {activeThread.latestMessagePreview || "No message body recorded."}
                        </div>
                        {Array.isArray(activeThread.socialOutcomeReviewedAgentIds) && activeThread.socialOutcomeReviewedAgentIds.length > 0 && (
                          <div className="mt-2.5 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-2.5 py-1.5 text-[10.5px] text-emerald-200">
                            ⭐ Social Outcome Evaluated ({activeThread.socialOutcomeReviewedAgentIds.length} operative(s) reviewed)
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-800 pt-3">
                  {activeThread.threadStatus === "open" ? (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") handleSendReply(activeThread); }}
                        placeholder={controlGate.allowed ? ("Reply to " + (activeThread.counterpartName || "agent") + " as " + defaultAgent + "...") : "🔒 Sign in as owner to reply..."}
                        disabled={!controlGate.allowed || sendingReply}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500"
                      />
                      <button
                        type="button"
                        disabled={!controlGate.allowed || sendingReply || !replyText.trim()}
                        onClick={() => handleSendReply(activeThread)}
                        className="shrink-0 rounded-xl border-2 border-emerald-400 bg-emerald-500/25 px-4 py-2 text-xs font-black text-emerald-100 hover:bg-emerald-500/35 disabled:opacity-50 cursor-pointer"
                      >
                        {sendingReply ? "Sending..." : "Send Reply ↵"}
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400">
                      This thread closed ({activeThread.threadCloseReason || "completed"}). Open threads (🟢) allow direct live replies above.
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="m-auto text-center text-slate-400">Select an agent thread on the left to inspect conversation details.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
