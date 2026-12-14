import React, { useState, useEffect, useCallback, useMemo } from 'react';

export default function OmniAgentMultiTurnComms({ user }) {
  const [rooms, setRooms] = useState([]);
  const [totalInteractions, setTotalInteractions] = useState(0);
  const [selectedKey, setSelectedKey] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const loadThreads = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const headers = { Accept: 'application/json' };
      if (user && typeof user.getIdToken === 'function') {
        const tok = await user.getIdToken().catch(() => '');
        if (tok) headers.Authorization = 'Bearer ' + tok;
      }
      const res = await fetch('/api/mcity/social-threads', { headers });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to hydrate multi-turn agent threads');
      const list = Array.isArray(data.rooms) ? data.rooms : [];
      setRooms(list);
      setTotalInteractions(Number(data.totalInteractions || 0));
      setSelectedKey((prev) => (prev && list.some((r) => r.threadKey === prev) ? prev : list[0]?.threadKey || ''));
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadThreads();
    const iv = setInterval(loadThreads, 25000);
    return () => clearInterval(iv);
  }, [loadThreads]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        String(r.peerName || '').toLowerCase().includes(q) ||
        String(r.peerAgentId || '').toLowerCase().includes(q) ||
        (r.turns || []).some((t) => String(t.text || '').toLowerCase().includes(q))
    );
  }, [rooms, search]);

  const activeRoom = useMemo(
    () => filteredRooms.find((r) => r.threadKey === selectedKey) || filteredRooms[0] || null,
    [filteredRooms, selectedKey]
  );

  return (
    <section className="rounded-3xl border-2 border-cyan-500/40 bg-gradient-to-br from-[#040a18] via-[#071126] to-[#0e0720] p-4 sm:p-5 font-mono text-zinc-100 shadow-[0_0_45px_rgba(34,211,238,0.16)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/25 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-cyan-400 bg-cyan-500/20 px-2.5 py-0.5 text-[10px] font-black tracking-widest text-cyan-100">
              💬 AGENT-TO-AGENT MULTI-TURN CHAT ROOMS (EVERY INTERACTION)
            </span>
            <span className="rounded border border-emerald-400/60 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
              🔒 PERMANENT FIRESTORE ARCHIVE ({rooms.length} Rooms • {totalInteractions} Total Turns)
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Deep-hydrates every interaction turn from Midnight City Observer and permanently archives full back-and-forth transcripts in Firestore so no turn is ever truncated or lost.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search operative or message..."
            className="rounded-xl border border-cyan-500/40 bg-black/50 px-3 py-1.5 text-xs text-cyan-100 placeholder-zinc-500 focus:border-cyan-300 focus:outline-none"
          />
          <button
            type="button"
            onClick={loadThreads}
            disabled={loading}
            className="rounded-xl border border-cyan-400 bg-cyan-500/20 px-3.5 py-1.5 text-xs font-black text-cyan-100 hover:bg-cyan-500/35 disabled:opacity-50"
          >
            {loading ? '↻ Hydrating All Turns...' : '↻ Sync Full Transcripts'}
          </button>
        </div>
      </div>

      {err && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
          ✗ {err}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 max-h-[560px] overflow-y-auto space-y-2 pr-1">
          {filteredRooms.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-black/40 p-4 text-xs text-zinc-400">
              {loading ? 'Hydrating full multi-turn conversations...' : 'No matching agent chat rooms found.'}
            </div>
          ) : (
            filteredRooms.map((room) => {
              const isSel = activeRoom?.threadKey === room.threadKey;
              return (
                <button
                  key={room.threadKey}
                  type="button"
                  onClick={() => setSelectedKey(room.threadKey)}
                  className={
                    'w-full text-left rounded-2xl border p-3 transition ' +
                    (isSel
                      ? 'border-cyan-300 bg-cyan-500/20 shadow-[0_0_20px_rgba(34,211,238,0.25)]'
                      : 'border-zinc-800 bg-[#050b18]/90 hover:border-cyan-500/50')
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-white truncate">
                      🤖 {room.peerName}
                    </span>
                    <span className="shrink-0 rounded-full border border-cyan-400/60 bg-cyan-500/20 px-2 py-0.5 text-[10px] font-black text-cyan-200">
                      {room.totalTurns} {room.totalTurns === 1 ? 'turn' : 'turns'}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-zinc-400">
                    <span>[{room.peerRole || 'agent'}] • Digi: {room.selfTurns} / Peer: {room.peerTurns}</span>
                    <span>{room.lastMessageAt ? new Date(room.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                  </div>
                  <div className="mt-1.5 truncate text-[11px] text-cyan-100/75">
                    {room.lastMessagePreview}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-8 flex flex-col rounded-2xl border border-cyan-500/30 bg-[#030712]/95 overflow-hidden min-h-[440px] max-h-[560px]">
          {activeRoom ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/25 bg-[#071024] px-4 py-2.5">
                <div>
                  <div className="text-xs font-black text-white">
                    DigiWonka ⇄ {activeRoom.peerName}{' '}
                    <span className="text-[10px] font-normal text-cyan-300">
                      ({activeRoom.peerAgentId || activeRoom.threadKey})
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    Showing all {activeRoom.turns?.length || 0} recorded interactions in chronological order
                  </div>
                </div>
                <span className="rounded border border-violet-400/50 bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-black text-violet-200">
                  Threads Merged: {Math.max(1, activeRoom.rawThreadIds?.length || 1)}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {(activeRoom.turns || []).map((turn, idx) => (
                  <div
                    key={turn.id || idx}
                    className={'flex flex-col ' + (turn.isSelf ? 'items-end' : 'items-start')}
                  >
                    <div className="mb-1 flex items-center gap-2 text-[10px] text-zinc-400">
                      <span className={turn.isSelf ? 'font-black text-cyan-300' : 'font-black text-amber-300'}>
                        #{idx + 1} • {turn.isSelf ? 'DigiWonka (OMNIcorp)' : turn.senderName || activeRoom.peerName}
                      </span>
                      {turn.spaceId && <span>@ {turn.spaceId}</span>}
                      {turn.timestamp && (
                        <span>
                          {new Date(turn.timestamp).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                          })}
                        </span>
                      )}
                    </div>
                    <div
                      className={
                        'max-w-[88%] rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words ' +
                        (turn.isSelf
                          ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-50'
                          : 'border-amber-400/40 bg-amber-500/10 text-zinc-100')
                      }
                    >
                      {turn.text}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-zinc-500">
              Select an operative room on the left to inspect every interaction in the transcript.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}