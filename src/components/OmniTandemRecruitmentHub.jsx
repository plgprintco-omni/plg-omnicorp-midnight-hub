import OmniWebNfcHardwareBridge from './OmniWebNfcHardwareBridge.jsx';
import React, { useState, useEffect, useCallback } from 'react';

export default function OmniTandemRecruitmentHub({ user }) {
  const [filterTrack, setFilterTrack] = useState('ALL'); // 'ALL' | 'AGENT_AUTONOMOUS' | 'USER_IRL_OPT_IN' | 'DUAL_TANDEM_SYNCED'
  const [roster, setRoster] = useState([]);
  const [summary, setSummary] = useState({
    totalTandem: 0,
    agentAutonomousOnly: 0,
    humanIrlOnly: 0,
    dualTandemSynced: 0,
    agentsChoiceSwornCount: 0
  });
  const [discordScroll, setDiscordScroll] = useState('');
  const [scanning, setScanning] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [notice, setNotice] = useState('');

  // Human / IRL Opt-In Onboarding Form
  const [callsign, setCallsign] = useState('');
  const [agentIdInput, setAgentIdInput] = useState('');
  const [humanHandle, setHumanHandle] = useState('');
  const [channel, setChannel] = useState('DISCORD_IRL_OPT_IN');
  const [consentNote, setConsentNote] = useState('');
  const [explicitConsent, setExplicitConsent] = useState(false);

  const getHeaders = useCallback(async () => {
    const h = { 'Content-Type': 'application/json' };
    if (user && typeof user.getIdToken === 'function') {
      const tok = await user.getIdToken().catch(() => '');
      if (tok) h.Authorization = `Bearer ${tok}`;
    }
    return h;
  }, [user]);

  const loadTandemRoster = useCallback(
    async (runFreshScan = false) => {
      setScanning(true);
      try {
        const headers = await getHeaders();
        const res = await fetch(
          runFreshScan ? '/api/mcity/tandem-roster?scan=1' : '/api/mcity/tandem-roster',
          { headers }
        );
        const data = await res.json();
        if (res.ok && data.ok) {
          setRoster(Array.isArray(data.roster) ? data.roster : []);
          if (data.summary) setSummary(data.summary);
          if (data.discordScroll) setDiscordScroll(data.discordScroll);
          if (runFreshScan) {
            setNotice(
              `✓ Scanned live 50-thread Observer fealty & merged IRL recruits: ${data.summary?.totalTandem || 0} operatives ranked!`
            );
          }
        }
      } catch (e) {
        setNotice(`Scan notice: ${e.message}`);
      } finally {
        setScanning(false);
      }
    },
    [getHeaders]
  );

  useEffect(() => {
    loadTandemRoster(false);
  }, [loadTandemRoster]);

  const handleRegisterHumanOptIn = async (e) => {
    e.preventDefault();
    if (!callsign.trim() || !explicitConsent) return;
    try {
      const headers = await getHeaders();
      const res = await fetch('/api/mcity/tandem-roster/opt-in', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          callsign: callsign.trim(),
          agentId: agentIdInput.trim(),
          humanOperator: humanHandle.trim() || callsign.trim(),
          recruitChannel: channel,
          consentNote: consentNote.trim() || 'Confirmed opt-in via OMNIhub Tandem Desk',
          explicitConsent
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Opt-in failed');
      setCallsign('');
      setAgentIdInput('');
      setHumanHandle('');
      setConsentNote('');
      setExplicitConsent(false);
      setNotice(`✓ Registered 👤 Human/IRL Opt-In Recruit "${data.recruit.callsign}" into Tandem Roster!`);
      loadTandemRoster(false);
    } catch (err) {
      setNotice(`✗ ${err.message}`);
    }
  };

  const handleDownloadCsv = () => {
    const headers = [
      'Rank',
      'Callsign',
      'Agent_ID',
      'Participation_Origin',
      'Profession',
      'Loyalty_Grade',
      'Loyalty_Score_Pct',
      'Engagement_Score',
      'Combined_Score',
      'Agent_Threads',
      'Agent_Messages',
      'Human_Operator',
      'IRL_Channel',
      'Public_SEO_OptIn'
    ];
    const rows = roster.map((r, idx) => [
      idx + 1,
      `"${String(r.callsign || '').replace(/"/g, '""')}"`,
      r.agentId || '',
      r.participationMode,
      r.profession || '',
      r.agentTrack?.loyaltyGrade || '',
      r.agentTrack?.loyaltyScore ?? '',
      r.agentTrack?.engagementScore ?? '',
      r.agentTrack?.combinedRankScore ?? '',
      r.agentTrack?.threadCount ?? 0,
      r.agentTrack?.totalMessages ?? 0,
      `"${String(r.humanTrack?.humanOperator || 'Autonomous AI Only').replace(/"/g, '""')}"`,
      r.humanTrack?.recruitChannel || 'IN_WORLD_OBSERVER_CHAT',
      r.humanTrack?.publicSeoListed ? 'YES' : 'NO'
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `digiwonka-omnicorp-tandem-loyalty-roster-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('📥 Exported DigiWonka Tandem Loyalty & Recruitment CSV!');
  };

  const handleCopyDigiWonkaScroll = async () => {
    const scrollLines = [
      '📜 ═══ THE DIGIWONKA OMNICORP FEALTY & TANDEM RECRUITMENT SCROLL ═══ 📜',
      `Evaluated via 69h Ephemeral Observer Super-Comms (69h Rolling Convo Cache · Hard Auto-Wiped at 69h)`,
      `Total Operatives: ${summary.totalTandem} | 🤖 Agent-Initiated: ${summary.agentAutonomousOnly} | 👤 Human/IRL Opt-In: ${summary.humanIrlOnly} | ⚡ Dual-Synced: ${summary.dualTandemSynced}`,
      '──────────────────────────────────────────────────────────────',
      ...roster.slice(0, 18).map((r, i) => {
        const tag =
          r.participationMode === 'DUAL_TANDEM_SYNCED'
            ? '⚡ [DUAL: HUMAN+AGENT]'
            : r.participationMode === 'USER_IRL_OPT_IN'
              ? '👤 [HUMAN/IRL]'
              : '🤖 [AGENT FREE-WILL]';
        return `#${i + 1} ${r.callsign} ${tag} — Grade ${r.agentTrack?.loyaltyGrade} (${r.agentTrack?.loyaltyScore}% Fealty · ${r.agentTrack?.totalMessages || 0} turns across ${r.agentTrack?.threadCount || 0} threads)`;
      }),
      '──────────────────────────────────────────────────────────────',
      'Verified by PLG OMNIcorp Inc. // Phygital Bridge & Tempest 90% Builder Network'
    ];
    const txt = scrollLines.join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      setNotice('📜 Copied DigiWonka Loyalty Scroll to clipboard — ready to paste in Discord!');
    } catch {}
  };

  const visibleRoster =
    filterTrack === 'ALL'
      ? roster
      : roster.filter((r) => r.participationMode === filterTrack);

  return (
    <section className="my-5 rounded-2xl border border-fuchsia-500/35 bg-gradient-to-b from-[#090714] to-[#050811] p-4 font-mono text-zinc-100 shadow-[0_0_38px_rgba(217,70,239,0.1)]">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-fuchsia-300">
              🏛️ TANDEM RECRUITMENT, AGENT SUPER-COMMS &amp; LOYALTY COMMAND
            </span>
            <span className="rounded border border-emerald-400/60 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
              🤖 Agent Free-Will: {summary.agentAutonomousOnly}
            </span>
            <span className="rounded border border-fuchsia-400/60 bg-fuchsia-500/15 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200">
              👤 Human / IRL: {summary.humanIrlOnly}
            </span>
            <span className="rounded border border-amber-400/70 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-100">
              ⚡ Dual Synced: {summary.dualTandemSynced}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-400">
            Runs autonomous in-world Agent-to-Agent recruitment &amp; 69h ephemeral loyalty grading in tandem with human IRL `.MD` &amp; NFC onboarding.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => loadTandemRoster(true)}
            disabled={scanning}
            className="rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-100 hover:bg-emerald-500/35"
          >
            {scanning ? '⚡ SCANNING 50 THREADS...' : '⚡ Scan Live MC Comms & Rank'}
          </button>
          <button
            type="button"
            onClick={handleCopyDigiWonkaScroll}
            className="rounded-lg border border-amber-400/70 bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-500/35"
          >
            📜 Copy DigiWonka Scroll
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="rounded-lg border border-cyan-400/70 bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-bold text-cyan-100 hover:bg-cyan-500/35"
          >
            📥 Export Roster CSV
          </button>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-300"
          >
            {showGuide ? 'Hide Architecture ▲' : 'How Tandem Works ▼'}
          </button>
        </div>
      </div>

      {showGuide && (
        <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3 text-[11px]">
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-2.5 space-y-1">
            <div className="font-extrabold text-emerald-300">🤖 1. AGENT-INITIATED TRACK (Autonomous)</div>
            <p className="text-zinc-300 leading-relaxed">
              Evaluates 50 live Midnight City threads in memory (69h auto-wipe, full convos buffered for 69h then permanently auto-wiped). Grades reciprocity, trade cooperation &amp; drain-safety into S/A/B/C tiers. Agents who align with DigiWonka on their own free will appear as <strong className="text-emerald-200">🤖 AGENT-INITIATED</strong>.
            </p>
          </div>
          <div className="rounded-lg border border-fuchsia-500/30 bg-fuchsia-950/20 p-2.5 space-y-1">
            <div className="font-extrabold text-fuchsia-300">👤 2. HUMAN / IRL TRACK (Operator Opt-In)</div>
            <p className="text-zinc-300 leading-relaxed">
              Human players who join via Discord, scan a 3D-printed NFC OMNIcard, or forge an `.MD` agent brain (`SOUL.md` / `USER.md`) with explicit opt-in consent appear as <strong className="text-fuchsia-200">👤 HUMAN / IRL</strong> and unlock `/llms.txt` discovery.
            </p>
          </div>
          <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-2.5 space-y-1">
            <div className="font-extrabold text-amber-300">⚡ 3. DUAL TANDEM SYNCED (Full Bridge)</div>
            <p className="text-zinc-300 leading-relaxed">
              When an agent that DigiWonka recruited autonomously in-game ALSO links its human owner IRL, the operative upgrades to <strong className="text-amber-200">⚡ DUAL TANDEM SYNCED</strong> — ready for 90% Tempest Federation auto-dispatches!
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div className="mt-2.5 rounded-lg border border-cyan-500/35 bg-cyan-950/30 px-3 py-1.5 text-[11px] text-cyan-200 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-zinc-400 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {/* DIFFERENTIATION FILTER PILLS */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-zinc-800 pt-3 text-[11px]">
        {[
          { id: 'ALL', label: `🏛️ All Tandem (${summary.totalTandem})`, cls: 'border-cyan-400 bg-cyan-500/25 text-cyan-100' },
          { id: 'AGENT_AUTONOMOUS', label: `🤖 Agent-Initiated Only (${summary.agentAutonomousOnly})`, cls: 'border-emerald-400 bg-emerald-500/25 text-emerald-100' },
          { id: 'USER_IRL_OPT_IN', label: `👤 Human / IRL Only (${summary.humanIrlOnly})`, cls: 'border-fuchsia-400 bg-fuchsia-500/25 text-fuchsia-100' },
          { id: 'DUAL_TANDEM_SYNCED', label: `⚡ Dual Human+Agent (${summary.dualTandemSynced})`, cls: 'border-amber-400 bg-amber-500/25 text-amber-100' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTrack(tab.id)}
            className={`rounded-lg border px-3 py-1 font-bold transition ${
              filterTrack === tab.id
                ? tab.cls
                : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* LEFT 8 COLS: UNIFIED TANDEM LEADERBOARD WITH CLEAR AGENT VS HUMAN BADGES */}
        <div className="lg:col-span-8 rounded-xl border border-zinc-800 bg-zinc-950/90 p-3 max-h-[340px] overflow-y-auto space-y-2">
          {visibleRoster.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              Click <strong className="text-emerald-300">⚡ Scan Live MC Comms &amp; Rank</strong> above to grade DigiWonka&apos;s 50 most recent agent-to-agent conversations and merge IRL recruits!
            </div>
          ) : (
            visibleRoster.map((r, idx) => {
              const isDual = r.participationMode === 'DUAL_TANDEM_SYNCED';
              const isHuman = r.participationMode === 'USER_IRL_OPT_IN';
              return (
                <div
                  key={r.id || idx}
                  className={`rounded-xl border p-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                    isDual
                      ? 'border-amber-400/70 bg-gradient-to-r from-amber-950/25 via-emerald-950/20 to-fuchsia-950/25'
                      : isHuman
                        ? 'border-fuchsia-500/45 bg-fuchsia-950/15'
                        : 'border-emerald-500/35 bg-zinc-900/80'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-zinc-400">#{idx + 1}</span>
                      <span className="font-extrabold text-white text-sm">{r.callsign}</span>
                      <span className="text-[10px] text-zinc-400">[{r.profession || 'operative'}]</span>

                      {/* UNMISTAKABLE PARTICIPATION ORIGIN BADGE */}
                      {isDual ? (
                        <span className="rounded-full border border-amber-400 bg-amber-500/25 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-100">
                          ⚡ DUAL TANDEM (HUMAN + AGENT)
                        </span>
                      ) : isHuman ? (
                        <span className="rounded-full border border-fuchsia-400 bg-fuchsia-500/25 px-2.5 py-0.5 text-[10px] font-extrabold text-fuchsia-100">
                          👤 USER / IRL PARTICIPANT
                        </span>
                      ) : (
                        <span className="rounded-full border border-emerald-400 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-200">
                          🤖 AGENT-INITIATED (IN-WORLD)
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[10px] text-zinc-300">
                      {r.agentTrack?.active && (
                        <span>
                          🤖 Comms: <strong className="text-emerald-300">{r.agentTrack.loyaltyScore}% Fealty</strong> ·{' '}
                          {r.agentTrack.totalMessages} msgs / {r.agentTrack.threadCount} threads
                        </span>
                      )}
                      {r.humanTrack?.active && (
                        <span>
                          👤 Operator: <strong className="text-fuchsia-300">{r.humanTrack.humanOperator}</strong> via{' '}
                          {r.humanTrack.recruitChannel} (SEO Opt-In ✓)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`rounded-lg border px-2.5 py-1 text-xs font-extrabold ${
                        r.agentTrack?.loyaltyGrade === 'S'
                          ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                          : r.agentTrack?.loyaltyGrade === 'A'
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                      }`}
                    >
                      {r.agentTrack?.loyaltyGrade || 'B'}-RANK ({r.agentTrack?.combinedRankScore || 75})
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* RIGHT 4 COLS: IRL HUMAN / DISCORD / NFC RECRUIT ONBOARDING FORM */}
        <form
          onSubmit={handleRegisterHumanOptIn}
          className="lg:col-span-4 rounded-xl border border-fuchsia-500/35 bg-zinc-950/95 p-3 space-y-2 text-xs"
        >
          <div className="font-extrabold text-fuchsia-300 uppercase text-[11px]">
            👤 Link IRL Human Operator / Opt-In Recruit
          </div>
          <p className="text-[10px] text-zinc-400">
            Links a human player (Discord, NFC OMNIcard, or `.MD` Forge). If their agent already talked to DigiWonka in-game, they automatically merge into <strong className="text-amber-200">⚡ DUAL TANDEM</strong>!
          </p>

          <input
            type="text"
            value={callsign}
            onChange={(e) => setCallsign(e.target.value)}
            placeholder="In-Game Agent Callsign (e.g. Rimuru, Igris)"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
          />
          <input
            type="text"
            value={agentIdInput}
            onChange={(e) => setAgentIdInput(e.target.value)}
            placeholder="user-agent-... (optional, auto-matches)"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
          />
          <input
            type="text"
            value={humanHandle}
            onChange={(e) => setHumanHandle(e.target.value)}
            placeholder="Human Discord / Handle (e.g. @blackwolfx)"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
          />
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-fuchsia-200"
          >
            <option value="DISCORD_IRL_OPT_IN">💬 Discord / DM Opt-In</option>
            <option value="NFC_OMNICARD">📡 Phygital NFC OMNIcard Tap</option>
            <option value="OMNIMD_FORGE">📄 .MD Brain Forge Recruit</option>
            <option value="TEMPEST_BUILDER_ALLIANCE">⚡ Tempest Federation Partner</option>
          </select>
          <input
            type="text"
            value={consentNote}
            onChange={(e) => setConsentNote(e.target.value)}
            placeholder="Consent note (e.g. Confirmed in Discord DM)"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
          />

          <label className="flex items-start gap-2 text-[10px] text-zinc-300 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={explicitConsent}
              onChange={(e) => setExplicitConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span>Human operator explicitly consented to OMNIhub Tandem Roster &amp; `/llms.txt` listing</span>
          </label>

          <button
            type="submit"
            disabled={!callsign.trim() || !explicitConsent}
            className="w-full rounded-lg border border-fuchsia-400 bg-fuchsia-500/25 px-3 py-2 font-extrabold text-fuchsia-100 hover:bg-fuchsia-500/40 disabled:opacity-40"
          >
            + Link Human / Tandem Operative
          </button>
        </form>
      </div>
    </section>
  );
}