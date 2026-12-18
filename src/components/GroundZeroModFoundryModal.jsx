import React, { useState, useEffect, useRef, useCallback } from 'react';

const TRACK_OPTIONS = [
  { id: 'cipher-uplink', label: '💻 Cipher Uplink & Zero-Day Breacher (Sector 74-H)' },
  { id: 'culinary-baromnie', label: '👨‍🍳 TOP CHEF & BARÓMNIÉ Sea Fleet (Sector 74-M Pier)' },
  { id: 'night-street-bourse', label: '🐺 Wolf of Night Street Arbitrage Broker (Sector 74-B)' },
  { id: 'entertainment-adahall', label: '🎵 Entertainment District, ADA Hall & Arcade (Sector 74-M)' },
  { id: 'phygital-nfc-forge', label: '📲 Phygital 3D-Print & NTAG215 Artificer (Sector 74-S)' }
];

function stylizeImageToHoloStaffDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 280;
        const vox = 46;
        const tiny = document.createElement('canvas');
        tiny.width = vox;
        tiny.height = vox;
        const tCtx = tiny.getContext('2d');
        tCtx.drawImage(img, 0, 0, vox, vox);

        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#060a18';
        ctx.fillRect(0, 0, size, size);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tiny, 14, 14, size - 28, size - 28);

        const imgData = ctx.getImageData(14, 14, size - 28, size - 28);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (lum < 48) {
            d[i] = 10; d[i + 1] = 14; d[i + 2] = 30;
          } else if (lum < 128) {
            d[i] = Math.min(255, d[i] * 0.65 + 78);
            d[i + 1] = Math.min(255, d[i + 1] * 0.45 + 24);
            d[i + 2] = Math.min(255, d[i + 2] * 0.85 + 135);
          } else {
            d[i] = Math.min(255, d[i] * 0.7 + 45);
            d[i + 1] = Math.min(255, d[i + 1] * 0.85 + 65);
            d[i + 2] = Math.min(255, d[i + 2] * 0.9 + 80);
          }
        }
        ctx.putImageData(imgData, 14, 14);

        ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
        ctx.lineWidth = 1;
        for (let y = 16; y < size - 16; y += 8) {
          ctx.beginPath(); ctx.moveTo(14, y); ctx.lineTo(size - 14, y); ctx.stroke();
        }
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.strokeRect(8, 8, size - 16, size - 16);

        ctx.fillStyle = 'rgba(5, 9, 22, 0.88)';
        ctx.fillRect(14, size - 36, size - 28, 22);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 10px monospace';
        ctx.fillText('⚡ HOLOSTAFF // LV.0 VOXEL ID', 22, size - 21);

        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(ev.target?.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function triggerLocalDownload(filename, content, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(u);
}

export default function GroundZeroModFoundryModal({
  open,
  initialMode = 'ground_zero',
  initialInviteCode = '',
  authUser,
  onGoogleSignIn,
  onClose,
  onOpenLoreBible
}) {
  const [tabMode, setTabMode] = useState(initialMode || 'ground_zero');
  const [handle, setHandle] = useState('');
  const [agentCallsign, setAgentCallsign] = useState('');
  const [agentId, setAgentId] = useState('');
  const [trackId, setTrackId] = useState('cipher-uplink');
  const [currentGoal, setCurrentGoal] = useState('');
  const [futureVision, setFutureVision] = useState('');
  const [imageNote] = useState('HoloStaff Shade-Voxel Operative with Grid-Weaving Emitter');
  const [stylizedImage, setStylizedImage] = useState('');
  const [denyFeedback, setDenyFeedback] = useState('');

  const [activeMod, setActiveMod] = useState(null);
  const [myConfirmedMods, setMyConfirmedMods] = useState([]);
  const [myCoopMods, setMyCoopMods] = useState([]);

  const [inviteCodeInput, setInviteCodeInput] = useState(initialInviteCode || '');
  const [coopRole, setCoopRole] = useState('Uplink Breacher');
  const [coopGoal, setCoopGoal] = useState('');
  const [squadVision, setSquadVision] = useState('');
  const [activeLobby, setActiveLobby] = useState(null);
  const [activeCoopDraft, setActiveCoopDraft] = useState(null);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (initialMode) setTabMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCodeInput(initialInviteCode);
      setTabMode('coop');
    }
  }, [initialInviteCode]);

  const authedFetch = useCallback(async (url, options = {}) => {
    if (!authUser || typeof authUser.getIdToken !== 'function') {
      throw new Error('Sign in with Google first so your Game Mod locks exclusively to your account.');
    }
    const tok = await authUser.getIdToken();
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + tok,
        ...(options.headers || {})
      }
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    return data;
  }, [authUser]);

  const loadMyVault = useCallback(async () => {
    if (!authUser) return;
    try {
      const d = await authedFetch('/api/mods/mine', { method: 'GET' });
      const gz = d.groundZeroMods || [];
      setMyConfirmedMods(gz.filter((m) => m.confirmed));
      const pending = gz.find((m) => !m.confirmed);
      if (pending && !activeMod) setActiveMod(pending);
      if (gz[0]?.coopInviteCode && !inviteCodeInput) setInviteCodeInput(gz[0].coopInviteCode);
      setMyCoopMods(d.coopMods || []);
    } catch {}
  }, [authUser, authedFetch, activeMod, inviteCodeInput]);

  useEffect(() => {
    if (open && authUser) loadMyVault();
  }, [open, authUser, loadMyVault]);

  if (!open) return null;

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await stylizeImageToHoloStaffDataUrl(file);
      setStylizedImage(dataUrl);
      setStatusMsg('Applied HoloStaff 3D Shade-Voxel + Grease-Pencil Ink filter to your portrait!');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleGenerateOrRerollGroundZero = async (isReroll = false) => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const d = await authedFetch('/api/mods/ground-zero/briefing', {
        method: 'POST',
        body: JSON.stringify({
          modId: isReroll && activeMod?.modId ? activeMod.modId : '',
          handle,
          agentCallsign,
          agentId,
          trackId,
          currentGoal,
          futureVision,
          imageNote,
          stylizedImageDataUrl: stylizedImage,
          denyFeedback: isReroll ? denyFeedback : ''
        })
      });
      setActiveMod(d.mod);
      setDenyFeedback('');
      setStatusMsg(`Mission Briefing ready (Attempt ${d.mod.attemptsUsed}/3) & plugged to DigiWonka! Downloads remain locked until you Accept.`);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmGroundZero = async () => {
    if (!activeMod?.modId) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const d = await authedFetch('/api/mods/ground-zero/confirm', {
        method: 'POST',
        body: JSON.stringify({ modId: activeMod.modId })
      });
      setActiveMod(d.mod);
      setInviteCodeInput(d.coopInviteCode || '');
      setStatusMsg('CONFIRMED! Mod bound exclusively to your account, Game Mod Report pushed to DigiWonka + Firebase Storage, and LoreBible updated!');
      window.dispatchEvent(new CustomEvent('omni:lorebible-updated'));
      loadMyVault();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleJoinOrInspectLobby = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const d = await authedFetch('/api/mods/coop/join', {
        method: 'POST',
        body: JSON.stringify({
          inviteCode: inviteCodeInput,
          handle: handle || authUser?.displayName || '',
          agentCallsign: agentCallsign || 'OMNI_Ally',
          role: coopRole,
          goal: coopGoal || 'Synchronize sector supply lines & unlock Squad Holo Icon'
        })
      });
      setActiveLobby(d.lobby);
      setStatusMsg(`Joined Co-Op Lobby ${d.lobby.inviteCode} (${d.lobby.members.length} operative(s) ready)!`);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleWeaveCoopStory = async (isReroll = false) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const d = await authedFetch('/api/mods/coop/synthesize', {
        method: 'POST',
        body: JSON.stringify({
          inviteCode: inviteCodeInput,
          coopModId: isReroll && activeCoopDraft?.modId ? activeCoopDraft.modId : '',
          squadVision,
          denyFeedback: isReroll ? denyFeedback : ''
        })
      });
      setActiveCoopDraft(d.mod);
      setDenyFeedback('');
      setStatusMsg(`Co-Op Squad Briefing woven (Attempt ${d.mod.attemptsUsed}/3) & plugged to DigiWonka!`);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCoopStory = async () => {
    if (!activeCoopDraft?.modId) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const d = await authedFetch('/api/mods/coop/confirm', {
        method: 'POST',
        body: JSON.stringify({ coopModId: activeCoopDraft.modId })
      });
      setActiveCoopDraft(d.mod);
      setStatusMsg('CO-OP CAMPAIGN CONFIRMED! Squad assets unlocked, Report saved to Firebase Storage, and LoreBible updated!');
      window.dispatchEvent(new CustomEvent('omni:lorebible-updated'));
      loadMyVault();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const downloadConfirmedPack = (modObj) => {
    if (!modObj?.confirmed || !modObj?.unlockedAssets) return;
    const slug = String(modObj.agentCallsign || 'omni_mod').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const a = modObj.unlockedAssets;
    triggerLocalDownload(`${slug}_SOUL.md`, a.soulMd);
    setTimeout(() => triggerLocalDownload(`${slug}_USER.md`, a.userMd), 160);
    setTimeout(() => triggerLocalDownload(`${slug}_MEMORY.md`, a.memoryMd), 320);
    setTimeout(() => triggerLocalDownload(`${slug}_GAMEPLAY_ROADMAP.md`, a.roadmapMd), 480);
    setTimeout(() => triggerLocalDownload(`${slug}_holomap_sector.svg`, a.holomapSvg, 'image/svg+xml;charset=utf-8'), 640);
    setTimeout(() => triggerLocalDownload(`${slug}_modManifest.json`, a.manifestJson, 'application/json;charset=utf-8'), 800);
  };

  const shareInviteUrl = activeMod?.coopInviteCode
    ? `${window.location.origin}/?coopInvite=${activeMod.coopInviteCode}`
    : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-[9600] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-5 overflow-y-auto font-mono"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl rounded-2xl border-2 border-cyan-400/70 bg-[#060b18] text-slate-100 shadow-[0_0_55px_rgba(34,211,238,0.28)] overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/30 bg-gradient-to-r from-[#130a2a] via-[#081529] to-[#1f1307] px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-gradient-to-r from-cyan-300 via-amber-300 to-fuchsia-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                🎯 LEVEL 0 // GROUND ZERO &amp; CO-OP STORY FOUNDRY
              </span>
              <span className="text-[10px] text-emerald-300 font-bold">⚡ ALL GEMINI RUNS PLUGGED TO DIGIWONKA</span>
            </div>
            <h2 className="text-lg font-black text-white mt-0.5">
              OMNIcorp Account-Bound Game Mod &amp; HoloStaff Onboarding
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { onClose(); if (onOpenLoreBible) onOpenLoreBible(); }}
              className="rounded-lg border border-amber-400/70 bg-amber-500/20 px-3 py-1.5 text-xs font-black text-amber-200 hover:bg-amber-500/35 cursor-pointer"
            >
              📖 View LoreBible
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-rose-400/70 bg-rose-950/70 px-3 py-1.5 text-xs font-black text-rose-100 hover:bg-rose-600/40 cursor-pointer"
            >
              ✕ Close
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/90 px-5 py-2.5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTabMode('ground_zero')}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-black cursor-pointer ${
                tabMode === 'ground_zero' ? 'border-cyan-300 bg-cyan-500/25 text-white' : 'border-slate-800 text-slate-400'
              }`}
            >
              🎯 1. Ground Zero (Level 0 Solo Mod)
            </button>
            <button
              type="button"
              onClick={() => setTabMode('coop')}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-black cursor-pointer ${
                tabMode === 'coop' ? 'border-fuchsia-400 bg-fuchsia-500/25 text-white' : 'border-slate-800 text-slate-400'
              }`}
            >
              🤝 2. Co-Op Story Weaver (Invite &amp; Squad Mod)
            </button>
            <button
              type="button"
              onClick={() => setTabMode('vault')}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-black cursor-pointer ${
                tabMode === 'vault' ? 'border-emerald-400 bg-emerald-500/25 text-white' : 'border-slate-800 text-slate-400'
              }`}
            >
              🔐 3. My Bound Mods ({myConfirmedMods.length + myCoopMods.length})
            </button>
          </div>

          {!authUser ? (
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="rounded-lg border border-emerald-400 bg-emerald-500/25 px-3 py-1 text-xs font-black text-emerald-100 cursor-pointer"
            >
              🔑 Sign In with Google to Bind Mod
            </button>
          ) : (
            <span className="text-[11px] text-emerald-300 font-bold">
              🔐 Bound Account: {authUser.email}
            </span>
          )}
        </div>

        {(errorMsg || statusMsg) && (
          <div className="px-5 pt-3">
            {errorMsg && <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 px-3.5 py-2 text-xs text-rose-200">{errorMsg}</div>}
            {statusMsg && <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/60 px-3.5 py-2 text-xs text-emerald-200 mt-1">{statusMsg}</div>}
          </div>
        )}

        {tabMode === 'ground_zero' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
            <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-950/85 p-4 space-y-3">
              <div className="text-xs font-black uppercase text-cyan-300">
                Step 1 — Operative Identity, HoloStaff Portrait &amp; Future Trajectory
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Discord / X Handle</label>
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="@NightRunner"
                    className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Agent Callsign</label>
                  <input
                    type="text"
                    value={agentCallsign}
                    onChange={(e) => setAgentCallsign(e.target.value)}
                    placeholder="OMNI_Specter"
                    className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block text-slate-400 mb-1">Midnight City Agent ID (Optional if brand new)</label>
                <input
                  type="text"
                  value={agentId}
                  onChange={(e) => setAgentId(e.target.value)}
                  placeholder="user-agent-..."
                  className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-1.5 text-white"
                />
              </div>

              <div className="text-xs">
                <label className="block text-slate-400 mb-1">Holomap Sector &amp; HoloStaff Discipline</label>
                <select
                  value={trackId}
                  onChange={(e) => setTrackId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-2 text-white"
                >
                  {TRACK_OPTIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </div>

              <div className="text-xs">
                <label className="block text-slate-400 mb-1">Immediate 30-Day Agent Goal</label>
                <input
                  type="text"
                  value={currentGoal}
                  onChange={(e) => setCurrentGoal(e.target.value)}
                  placeholder="e.g., Break Hacking Lv 25, join OMNIcorp & fund 5/5 Trade Hall slots"
                  className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-1.5 text-white"
                />
              </div>

              <div className="text-xs">
                <label className="block text-slate-400 mb-1">Where Do You Want to Go in the Future w/ Your Agent?</label>
                <textarea
                  rows={2}
                  value={futureVision}
                  onChange={(e) => setFutureVision(e.target.value)}
                  placeholder="e.g., Command a Sector 74 music/arcade lounge with 3D-printed NFC cards and co-op heist raids..."
                  className="w-full rounded-lg border border-slate-700 bg-black p-2.5 text-white"
                />
              </div>

              <div className="rounded-xl border border-purple-500/40 bg-purple-950/20 p-3 flex items-center gap-3">
                {stylizedImage ? (
                  <img src={stylizedImage} alt="HoloStaff Stylized" className="w-20 h-20 rounded-xl border border-cyan-400 object-cover shrink-0" />
                ) : (
                  <div className="w-20 h-20 rounded-xl border border-dashed border-purple-400/60 bg-black/60 flex items-center justify-center text-2xl shrink-0">
                    🖼️
                  </div>
                )}
                <div className="space-y-1.5 text-xs">
                  <div className="font-black text-purple-200">HoloStaff Voxel + Grease-Pencil Portrait</div>
                  <p className="text-[10.5px] text-slate-400">Upload any avatar/photo to convert into a Sector 74 HoloStaff ID badge.</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg border border-purple-400 bg-purple-500/25 px-2.5 py-1 text-[11px] font-black text-purple-100 cursor-pointer"
                  >
                    Upload Reference Image
                  </button>
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </div>
              </div>

              <button
                type="button"
                disabled={busy || Boolean(activeMod?.confirmed)}
                onClick={() => handleGenerateOrRerollGroundZero(false)}
                className="w-full rounded-xl border-2 border-cyan-300 bg-gradient-to-r from-cyan-500/40 via-purple-500/40 to-amber-500/40 py-2.5 text-xs font-black uppercase text-white shadow-[0_0_20px_rgba(34,211,238,0.3)] hover:brightness-110 disabled:opacity-40 cursor-pointer"
              >
                {busy ? '⚡ Synthesizing w/ Gemini & Plugging to DigiWonka...' : '🎯 Generate Ground Zero Mission Briefing (Attempt 1/3)'}
              </button>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-amber-400/45 bg-[#081022] p-4 flex flex-col justify-between space-y-4">
              {!activeMod ? (
                <div className="my-auto py-14 text-center space-y-2">
                  <div className="text-3xl">🛰️</div>
                  <div className="text-sm font-black text-white">Awaiting Ground Zero Intake</div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Fill your operative goals &amp; upload a reference portrait on the left. You will receive a custom <strong>Mission Briefing</strong> with up to <strong>3 retries</strong>. All mod assets stay locked until you confirm!
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-md bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                        {activeMod.confirmed
                          ? '✅ MISSION CONFIRMED & BOUND TO ACCOUNT'
                          : `⏳ MISSION BRIEFING // ATTEMPT ${activeMod.attemptsUsed} OF 3 (${activeMod.retriesRemaining} RETRIES LEFT)`}
                      </span>
                      <span className="text-[11px] text-cyan-300 font-bold">
                        {activeMod.sector} ({activeMod.coords?.x}, {activeMod.coords?.y})
                      </span>
                    </div>

                    <h3 className="text-lg font-black text-white">{activeMod.briefing?.missionCodename}</h3>
                    <p className="text-xs text-slate-200 leading-relaxed">{activeMod.briefing?.missionHook}</p>

                    <div className="rounded-xl border border-cyan-500/35 bg-[#040812] p-3">
                      <div className="flex items-center justify-between text-[10.5px] mb-1.5">
                        <span className="text-cyan-300 font-black">🗺️ LEVEL 0 RADAR PLACEMENT: BASIC BLIP</span>
                        <span className="text-amber-300 font-bold">🎯 UNLOCKS: {activeMod.holoIconTitle}</span>
                      </div>
                      <svg viewBox="0 0 700 180" className="w-full h-auto rounded-lg bg-[#061120]">
                        <g stroke="#22d3ee" strokeOpacity="0.13" strokeDasharray="4 5">
                          <line x1="10" y1="45" x2="690" y2="45" /><line x1="10" y1="90" x2="690" y2="90" /><line x1="10" y1="135" x2="690" y2="135" />
                        </g>
                        <circle
                          cx={Math.min(640, Math.max(60, activeMod.coords?.x || 350))}
                          cy={Math.min(145, Math.max(35, Math.round((activeMod.coords?.y || 160) * 0.45)))}
                          r="24"
                          fill={activeMod.accent || '#22d3ee'}
                          fillOpacity="0.18"
                          stroke={activeMod.accent || '#22d3ee'}
                          strokeDasharray="4 3"
                        />
                        <circle
                          cx={Math.min(640, Math.max(60, activeMod.coords?.x || 350))}
                          cy={Math.min(145, Math.max(35, Math.round((activeMod.coords?.y || 160) * 0.45)))}
                          r="7"
                          fill="#fde047"
                          stroke="#fff"
                          strokeWidth="2"
                        />
                        <text
                          x={Math.min(640, Math.max(60, activeMod.coords?.x || 350))}
                          y={Math.min(145, Math.max(35, Math.round((activeMod.coords?.y || 160) * 0.45))) - 14}
                          textAnchor="middle"
                          fill="#fff"
                          fontSize="11"
                          fontWeight="900"
                        >
                          {activeMod.agentCallsign} [LV.0 BASIC BLIP]
                        </text>
                      </svg>
                    </div>

                    <div className="rounded-xl border border-purple-500/30 bg-purple-950/20 p-3 text-xs text-purple-100">
                      <strong>🎙️ {activeMod.briefing?.mentorTransmission}</strong>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-black uppercase text-emerald-300">⚡ 3-Act Ground Zero Quest Chain</div>
                      {(activeMod.briefing?.threeActQuests || []).map((q, idx) => (
                        <div key={idx} className="rounded-lg border border-slate-800 bg-black/60 px-3 py-1.5 text-xs text-slate-200">
                          {q}
                        </div>
                      ))}
                    </div>
                  </div>

                  {!activeMod.confirmed ? (
                    <div className="rounded-xl border border-amber-400/50 bg-black/75 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-rose-300 font-black">🔒 ASSET DOWNLOADS LOCKED UNTIL MISSION ACCEPTED</span>
                        <span className="text-slate-400">Retries Remaining: {activeMod.retriesRemaining} / 3</span>
                      </div>

                      {activeMod.retriesRemaining > 0 && (
                        <input
                          type="text"
                          value={denyFeedback}
                          onChange={(e) => setDenyFeedback(e.target.value)}
                          placeholder="Optional adjustment note before hitting Deny & Reroll..."
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                        />
                      )}

                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleConfirmGroundZero}
                          className="flex-1 rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-500 to-cyan-400 py-2.5 text-xs font-black text-slate-950 hover:opacity-95 cursor-pointer"
                        >
                          ✅ ACCEPT MISSION &amp; BIND SOLELY TO MY ACCOUNT
                        </button>
                        <button
                          type="button"
                          disabled={busy || activeMod.retriesRemaining <= 0}
                          onClick={() => handleGenerateOrRerollGroundZero(true)}
                          className="rounded-xl border border-rose-400/70 bg-rose-950/70 px-4 py-2.5 text-xs font-black text-rose-100 hover:bg-rose-600/40 disabled:opacity-35 cursor-pointer"
                        >
                          {activeMod.retriesRemaining > 0
                            ? `🔄 DENY & REROLL (${activeMod.retriesRemaining} left)`
                            : '🚫 0 RETRIES LEFT'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border-2 border-emerald-400 bg-emerald-950/30 p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-black text-emerald-300">🔓 ACCOUNT-BOUND MOD UNLOCKED &amp; STORED!</div>
                          <div className="text-[10.5px] text-slate-300">Report pushed to DigiWonka + Firebase Storage &amp; published on LoreBible!</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadConfirmedPack(activeMod)}
                          className="rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 hover:opacity-95 cursor-pointer"
                        >
                          ⬇ Download Full 6-File Mod &amp; Holomap Pack
                        </button>
                      </div>

                      {activeMod.coopInviteCode && (
                        <div className="rounded-lg border border-fuchsia-400/50 bg-black/70 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="text-fuchsia-300 font-black">🤝 Co-Op Story Invite Code: </span>
                            <span className="text-white font-black">{activeMod.coopInviteCode}</span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => navigator.clipboard?.writeText(shareInviteUrl)}
                              className="rounded border border-cyan-400/60 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-100 cursor-pointer"
                            >
                              📋 Copy Co-Op Invite Link
                            </button>
                            <button
                              type="button"
                              onClick={() => setTabMode('coop')}
                              className="rounded border border-fuchsia-400/60 bg-fuchsia-500/25 px-2.5 py-1 text-[11px] font-bold text-fuchsia-100 cursor-pointer"
                            >
                              Open Co-Op Weaver →
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {tabMode === 'coop' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
            <div className="lg:col-span-5 rounded-2xl border border-fuchsia-500/40 bg-slate-950/90 p-4 space-y-3">
              <div className="text-xs font-black uppercase text-fuchsia-300">
                🤝 Co-Op Story Weaver — Join or Host a Multi-Operative Campaign
              </div>
              <div className="text-xs">
                <label className="block text-slate-400 mb-1">Co-Op Invite Code (From Any Confirmed Ground Zero Mod)</label>
                <input
                  type="text"
                  value={inviteCodeInput}
                  onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                  placeholder="COOP-XXXXXX"
                  className="w-full rounded-lg border border-fuchsia-400/50 bg-black px-3 py-2 text-white font-black tracking-wider"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Your Callsign</label>
                  <input
                    type="text"
                    value={agentCallsign}
                    onChange={(e) => setAgentCallsign(e.target.value)}
                    placeholder="DigiWonka"
                    className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Squad Role</label>
                  <input
                    type="text"
                    value={coopRole}
                    onChange={(e) => setCoopRole(e.target.value)}
                    placeholder="Uplink Breacher / Bourse Broker"
                    className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>
              <div className="text-xs">
                <label className="block text-slate-400 mb-1">Your Role Contribution &amp; Goal</label>
                <input
                  type="text"
                  value={coopGoal}
                  onChange={(e) => setCoopGoal(e.target.value)}
                  placeholder="Supply Cipher Wafers & coordinate Sector 74 broadcast cues..."
                  className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-1.5 text-white"
                />
              </div>
              <button
                type="button"
                disabled={busy || !inviteCodeInput}
                onClick={handleJoinOrInspectLobby}
                className="w-full rounded-xl border border-cyan-400 bg-cyan-500/20 py-2 text-xs font-black text-cyan-100 hover:bg-cyan-500/35 cursor-pointer"
              >
                1. Enlist / Sync Squad Roster in Lobby
              </button>

              {activeLobby && (
                <div className="rounded-xl border border-slate-800 bg-black/70 p-3 space-y-1.5 text-xs">
                  <div className="font-black text-amber-300">Squad Roster ({activeLobby.members?.length}/6):</div>
                  {(activeLobby.members || []).map((m) => (
                    <div key={m.uid} className="text-[11px] text-slate-200">
                      • <strong>{m.callsign}</strong> ({m.role}) — {m.goal}
                    </div>
                  ))}
                </div>
              )}

              <div className="text-xs">
                <label className="block text-slate-400 mb-1">Shared Co-Op Campaign Vision</label>
                <textarea
                  rows={2}
                  value={squadVision}
                  onChange={(e) => setSquadVision(e.target.value)}
                  placeholder="Build a joint Entertainment + Night Street supply line to unlock a Squad Holo Icon..."
                  className="w-full rounded-lg border border-slate-700 bg-black p-2.5 text-white"
                />
              </div>

              <button
                type="button"
                disabled={busy || !inviteCodeInput}
                onClick={() => handleWeaveCoopStory(false)}
                className="w-full rounded-xl border-2 border-fuchsia-400 bg-gradient-to-r from-fuchsia-600/40 via-purple-600/40 to-cyan-500/40 py-2.5 text-xs font-black text-white cursor-pointer"
              >
                {busy ? '⚡ Weaving Squad Mod & Plugging to DigiWonka...' : '🤝 2. Weave Co-Op Story Briefing (Max 3 Retries)'}
              </button>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-fuchsia-400/40 bg-[#0a0f22] p-4 flex flex-col justify-between space-y-4">
              {!activeCoopDraft ? (
                <div className="my-auto py-14 text-center space-y-2">
                  <div className="text-3xl">🤝</div>
                  <div className="text-sm font-black text-white">Co-Op Story Weaver Standby</div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Enter a Co-Op Invite Code, enlist your operative into the squad roster, and synthesize a unified multi-player Holomap story mod!
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-fuchsia-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                        {activeCoopDraft.confirmed
                          ? '✅ SQUAD CAMPAIGN CONFIRMED'
                          : `CO-OP BRIEFING // ATTEMPT ${activeCoopDraft.attemptsUsed} OF 3`}
                      </span>
                      <span className="text-xs text-cyan-300">{activeCoopDraft.sector}</span>
                    </div>
                    <h3 className="text-lg font-black text-white">{activeCoopDraft.briefing?.missionCodename}</h3>
                    <p className="text-xs text-slate-200">{activeCoopDraft.briefing?.missionHook}</p>
                    <div className="space-y-1.5">
                      {(activeCoopDraft.briefing?.threeActQuests || []).map((q, i) => (
                        <div key={i} className="rounded-lg border border-slate-800 bg-black/60 px-3 py-1.5 text-xs text-slate-200">{q}</div>
                      ))}
                    </div>
                  </div>

                  {!activeCoopDraft.confirmed ? (
                    <div className="rounded-xl border border-fuchsia-400/50 bg-black/75 p-3.5 space-y-2">
                      <div className="text-[11px] text-rose-300 font-black">🔒 SQUAD DOWNLOADS LOCKED UNTIL CONFIRMED</div>
                      {activeCoopDraft.retriesRemaining > 0 && (
                        <input
                          type="text"
                          value={denyFeedback}
                          onChange={(e) => setDenyFeedback(e.target.value)}
                          placeholder="Optional reroll direction..."
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                        />
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleConfirmCoopStory}
                          className="flex-1 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
                        >
                          ✅ CONFIRM SQUAD STORY &amp; PUSH REPORT TO DIGIWONKA + LOREBIBLE
                        </button>
                        <button
                          type="button"
                          disabled={busy || activeCoopDraft.retriesRemaining <= 0}
                          onClick={() => handleWeaveCoopStory(true)}
                          className="rounded-xl border border-rose-400/70 bg-rose-950/70 px-3.5 py-2.5 text-xs font-black text-rose-100 disabled:opacity-35 cursor-pointer"
                        >
                          🔄 Reroll ({activeCoopDraft.retriesRemaining})
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border-2 border-emerald-400 bg-emerald-950/30 p-3.5 flex items-center justify-between">
                      <span className="text-xs font-black text-emerald-300">🔓 Squad Mod Unlocked &amp; Logged to LoreBible!</span>
                      <button
                        type="button"
                        onClick={() => downloadConfirmedPack(activeCoopDraft)}
                        className="rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 cursor-pointer"
                      >
                        ⬇ Download Co-Op Squad Pack
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {tabMode === 'vault' && (
          <div className="p-5 space-y-3">
            <div className="text-xs font-black uppercase text-emerald-300">
              🔐 Exclusively Bound to Your Account ({authUser?.email || 'Sign in required'})
            </div>
            {[...myConfirmedMods, ...myCoopMods].length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 py-12 text-center text-xs text-slate-400">
                No confirmed Ground Zero or Co-Op mods bound to this account yet. Complete Step 1 and click Accept Mission!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[...myConfirmedMods, ...myCoopMods].map((m) => (
                  <div key={m.modId} className="rounded-xl border border-cyan-500/35 bg-slate-950 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                        {m.kind}
                      </span>
                      <span className="text-[11px] text-amber-300 font-bold">Invite: {m.coopInviteCode || 'N/A'}</span>
                    </div>
                    <div className="text-sm font-black text-white">{m.briefing?.missionCodename || m.agentCallsign}</div>
                    <div className="text-xs text-cyan-300">{m.sector} ({m.coords?.x}, {m.coords?.y}) • {m.radarState}</div>
                    <button
                      type="button"
                      onClick={() => downloadConfirmedPack(m)}
                      className="rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-black text-slate-950 cursor-pointer"
                    >
                      ⬇ Download Bound Assets
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}