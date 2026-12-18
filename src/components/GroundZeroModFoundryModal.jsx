import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLiveHolomapBlips } from '../utils/useLiveHolomapBlips';

const TRACK_OPTIONS = [
  { id: 'cipher-uplink', label: '💻 Cipher Uplink & Zero-Day Breacher (Sector 74-H)' },
  { id: 'culinary-baromnie', label: '👨‍🍳 TOP CHEF & BARÓMNIÉ Sea Fleet (Sector 74-M Pier)' },
  { id: 'night-street-bourse', label: '🐺 Wolf of Night Street Arbitrage Broker (Sector 74-B)' },
  { id: 'entertainment-adahall', label: '🎵 Entertainment District, ADA Hall & Arcade (Sector 74-M)' },
  { id: 'phygital-nfc-forge', label: '📲 Phygital 3D-Print & NTAG215 Artificer (Sector 74-S)' }
];

const CLIENT_HOLOMAP_ASSETS = [
  { id: 'rooftop-bison-farms', shortLabel: 'Bison Farms', x: 138, y: 86, color: '#10b981', glyph: '🌱', assetPath: '/holomap/rooftop-bison-farms.png' },
  { id: 'canal-eddy-baromnie', shortLabel: 'BARÓMNIÉ Pier', x: 144, y: 272, color: '#38bdf8', glyph: '🚢', assetPath: '/holomap/canal-eddy-fishing-dock.png' },
  { id: 'central-workshops-stove', shortLabel: 'Central Stove', x: 342, y: 184, color: '#f59e0b', glyph: '🔥', assetPath: '/holomap/central-workshops-stove.png' },
  { id: 'cypher-hacker-pantry', shortLabel: 'Cipher Uplink', x: 432, y: 82, color: '#22d3ee', glyph: '💻', assetPath: '/holomap/cypher-hacker-pantry.png' },
  { id: 'wolf-night-street', shortLabel: 'Night St Bourse', x: 448, y: 244, color: '#fbbf24', glyph: '🐺', assetPath: '/holomap/wolf-of-night-street-transparent.svg' },
  { id: 'xao-governance-senate', shortLabel: 'XAO Senate', x: 304, y: 288, color: '#34d399', glyph: '🏛️', assetPath: '/holomap/datas%20sauce%20packets%204%20tier.webp' },
  { id: 'adahall-maestro-studio', shortLabel: 'ADA Hall Studio', x: 598, y: 96, color: '#e879f9', glyph: '🎵', assetPath: '/holomap/mcity-nyx.jpeg' },
  { id: 'holomall-broadcast-stage', shortLabel: 'HoloMall Stage', x: 552, y: 192, color: '#ec4899', glyph: '🏆', assetPath: '/holomap/holomall-judge-broadcast-stage.png' },
  { id: 'battle-world-sgate', shortLabel: 'Battle World S-Gate', x: 632, y: 274, color: '#a855f7', glyph: '🛡️', assetPath: '/holomap/BWSG-teir-holo.jpeg' }
];

// High-craft 3D Isometric Voxel Cube + Grease-Pencil fallback renderer for BOTH styles (Nyx Voxelized & Oni Shade-Voxel)
// Runs instantaneously on upload while Gemini generates the full AI illustrations on the backend!
function buildDualLocalIsometricPreviews(file, callsign = 'OPERATIVE') {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = (ev) => {
      const rawDataUrl = String(ev.target?.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const grid = 28;
        const samp = document.createElement('canvas');
        samp.width = grid;
        samp.height = grid;
        const sCtx = samp.getContext('2d');
        sCtx.drawImage(img, 0, 0, grid, grid);
        const px = sCtx.getImageData(0, 0, grid, grid).data;

        const renderVariant = (mode) => {
          const W = 300;
          const H = 370;
          const c = document.createElement('canvas');
          c.width = W;
          c.height = H;
          const ctx = c.getContext('2d');

          // Background matching mcity-nyx.jpeg (warm charcoal sketchbook) vs mcity-oni.jpeg (midnight city skyline + neon pedestal)
          if (mode === 'voxelized') {
            ctx.fillStyle = '#262320';
            ctx.fillRect(0, 0, W, H);
            // Golden voxel halo ring behind character (Nyx reference!)
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 8;
            ctx.strokeRect(72, 26, 156, 95);
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 3;
            ctx.strokeRect(68, 22, 164, 103);
          } else {
            const grad = ctx.createLinearGradient(0, 0, 0, H);
            grad.addColorStop(0, '#060c18');
            grad.addColorStop(1, '#100922');
            ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, W, H);
            // Faint sketched skyscraper silhouettes (Oni reference!)
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
            ctx.lineWidth = 1.2;
            [[14, 130, 44, 180], [242, 110, 46, 200], [202, 155, 36, 155]].forEach(([bx, by, bw, bh]) => {
              ctx.strokeRect(bx, by, bw, bh);
            });
            // Cyan-violet voxel halo ring
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 7;
            ctx.strokeRect(70, 24, 160, 96);
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(66, 20, 168, 104);
          }

          // Draw 3D beveled voxel blocks with grease-pencil ink outlines
          const cell = 7.8;
          const ox = Math.round((W - grid * cell) / 2);
          const oy = 68;

          for (let y = 0; y < grid; y++) {
            for (let x = 0; x < grid; x++) {
              const idx = (y * grid + x) * 4;
              const r = px[idx];
              const g = px[idx + 1];
              const b = px[idx + 2];
              const a = px[idx + 3];
              if (a < 30) continue;
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              // Skip flat bright corners if white background
              if (lum > 246 && (x < 3 || x > grid - 4 || y < 3)) continue;

              let fillMain;
              let fillTop;
              if (mode === 'voxelized') {
                // Warm Nyx palette: tactile skin/cloth + royal purple & gold accents + grease-pencil ink
                const pr = Math.min(255, Math.round(r * 0.88 + 28));
                const pg = Math.min(255, Math.round(g * 0.82 + 18));
                const pb = Math.min(255, Math.round(b * 0.88 + 32));
                fillMain = `rgb(${pr},${pg},${pb})`;
                fillTop = `rgb(${Math.min(255, pr + 32)},${Math.min(255, pg + 28)},${Math.min(255, pb + 32)})`;
              } else {
                // Shade-Voxel Oni palette: obsidian shadow body + glowing cyan/gold/purple circuit veins
                if (lum > 185) {
                  fillMain = '#38bdf8';
                  fillTop = '#bae6fd';
                } else if (lum > 130) {
                  fillMain = '#a855f7';
                  fillTop = '#fbbf24';
                } else {
                  fillMain = '#111322';
                  fillTop = '#1e1b38';
                }
              }

              const bx = ox + x * cell;
              const by = oy + y * cell;
              ctx.fillStyle = fillMain;
              ctx.fillRect(bx, by, cell, cell);
              ctx.fillStyle = fillTop;
              ctx.fillRect(bx, by, cell, 2.2);
              // Grease-pencil black ink contour
              ctx.strokeStyle = '#090b12';
              ctx.lineWidth = 0.85;
              ctx.strokeRect(bx, by, cell, cell);
            }
          }

          if (mode === 'shade_voxel') {
            // Glowing cyan pixel eyes + holographic hex pedestal plaque (Oni reference!)
            ctx.fillStyle = '#67e8f9';
            ctx.shadowColor = '#22d3ee';
            ctx.shadowBlur = 12;
            ctx.fillRect(122, 134, 15, 8);
            ctx.fillRect(163, 134, 15, 8);
            ctx.shadowBlur = 0;

            ctx.fillStyle = 'rgba(34, 211, 238, 0.2)';
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(52, 312); ctx.lineTo(150, 294); ctx.lineTo(248, 312);
            ctx.lineTo(222, 342); ctx.lineTo(78, 342); ctx.closePath();
            ctx.fill(); ctx.stroke();
          }

          // Plaque label
          ctx.fillStyle = '#141024';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2;
          ctx.fillRect(68, 326, 164, 28);
          ctx.strokeRect(68, 326, 164, 28);
          ctx.fillStyle = mode === 'voxelized' ? '#fde047' : '#67e8f9';
          ctx.font = '900 12px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            (callsign || 'OPERATIVE').slice(0, 13).toUpperCase(),
            150,
            344
          );

          return c.toDataURL('image/jpeg', 0.86);
        };

        resolve({
          rawDataUrl,
          voxelizedPreview: renderVariant('voxelized'),
          shadeVoxelPreview: renderVariant('shade_voxel')
        });
      };
      img.src = rawDataUrl;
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

function triggerDataUrlDownload(filename, dataUrl) {
  if (!dataUrl) return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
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
  const [trackId, setTrackId] = useState('phygital-nfc-forge');
  const [currentGoal, setCurrentGoal] = useState('');
  const [futureVision, setFutureVision] = useState('');

  const [rawReferenceDataUrl, setRawReferenceDataUrl] = useState('');
  const [voxelizedImage, setVoxelizedImage] = useState('');
  const [shadeVoxelImage, setShadeVoxelImage] = useState('');
  const [portraitBusy, setPortraitBusy] = useState(false);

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
      if (pending && !activeMod) {
        setActiveMod(pending);
        if (pending.voxelizedImageDataUrl) setVoxelizedImage(pending.voxelizedImageDataUrl);
        if (pending.shadeVoxelImageDataUrl) setShadeVoxelImage(pending.shadeVoxelImageDataUrl);
      }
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
    setErrorMsg('');
    try {
      const localPack = await buildDualLocalIsometricPreviews(file, agentCallsign || 'OPERATIVE');
      setRawReferenceDataUrl(localPack.rawDataUrl);
      setVoxelizedImage(localPack.voxelizedPreview);
      setShadeVoxelImage(localPack.shadeVoxelPreview);
      setStatusMsg('Loaded Voxelized + Shade-Voxel previews! Click "✨ Synthesize w/ Gemini AI" below for full Nyx & Oni-grade Gemini artwork.');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleRunGeminiDualPortraits = async () => {
    setPortraitBusy(true);
    setErrorMsg('');
    setStatusMsg('Calling Gemini Multimodal Image Synthesis for Voxelized (Nyx) + Shade-Voxel (Oni) forms & plugging to DigiWonka...');
    try {
      const d = await authedFetch('/api/mods/holostaff-portraits', {
        method: 'POST',
        body: JSON.stringify({
          referenceDataUrl: rawReferenceDataUrl,
          agentCallsign: agentCallsign || 'OMNI_Zero',
          trackId,
          currentGoal
        })
      });
      if (d.voxelizedDataUrl) setVoxelizedImage(d.voxelizedDataUrl);
      if (d.shadeVoxelDataUrl) setShadeVoxelImage(d.shadeVoxelDataUrl);
      if (d.geminiGenerated) {
        setStatusMsg(`✨ Gemini (${d.modelUsed}) generated your Voxelized + Shade-Voxel HoloStaff portraits & synced to DigiWonka!`);
      } else {
        setStatusMsg('HoloStaff Voxelized + Shade-Voxel portraits locked in & plugged to DigiWonka!');
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPortraitBusy(false);
    }
  };

  const handleStartFreshMod = () => {
    setActiveMod(null);
    setDenyFeedback('');
    setErrorMsg('');
    setStatusMsg('Fresh Ground Zero draft armed! Update your operative details or portrait and generate Attempt 1/3.');
  };

  const handleGenerateOrRerollGroundZero = async (isReroll = false, startFresh = false) => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const d = await authedFetch('/api/mods/ground-zero/briefing', {
        method: 'POST',
        body: JSON.stringify({
          startFresh,
          modId: isReroll && !startFresh && activeMod?.modId ? activeMod.modId : '',
          handle,
          agentCallsign,
          agentId,
          trackId,
          currentGoal,
          futureVision,
          voxelizedImageDataUrl: voxelizedImage,
          shadeVoxelImageDataUrl: shadeVoxelImage,
          denyFeedback: isReroll ? (denyFeedback || 'Give me a fresh mission angle and new sector coordinates') : ''
        })
      });
      setActiveMod(d.mod);
      setDenyFeedback('');
      setStatusMsg(d.message || `Mission Briefing ready (Attempt ${d.mod.attemptsUsed}/3)!`);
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
      setStatusMsg('CONFIRMED! Mod bound exclusively to your account, Game Mod Report + Voxel Portraits pushed to DigiWonka & Firebase Storage, and LoreBible updated!');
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
          denyFeedback: isReroll ? (denyFeedback || 'Try a bolder multi-sector heist angle') : ''
        })
      });
      setActiveCoopDraft(d.mod);
      setDenyFeedback('');
      setStatusMsg(`Co-Op Squad Briefing woven (Attempt ${d.mod.attemptsUsed}/3 via ${d.mod.briefing?.modelUsed || 'Gemini'}) & plugged to DigiWonka!`);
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
    if (modObj.voxelizedImageDataUrl || voxelizedImage) {
      setTimeout(() => triggerDataUrlDownload(`${slug}_voxelized_nyx_style.jpg`, modObj.voxelizedImageDataUrl || voxelizedImage), 960);
    }
    if (modObj.shadeVoxelImageDataUrl || shadeVoxelImage) {
      setTimeout(() => triggerDataUrlDownload(`${slug}_shade_voxel_oni_style.jpg`, modObj.shadeVoxelImageDataUrl || shadeVoxelImage), 1120);
    }
  };

  // Live City GPS Sync: If this operative (or peer city-linked players) is moving in Midnight City, track their live coordinates!
  const { liveBlips } = useLiveHolomapBlips(open, 12000);
  const matchingLiveBlip = liveBlips.find(
    (b) =>
      b.liveSyncActive &&
      ((activeMod?.modId && b.modId === activeMod.modId) ||
       (activeMod?.agentId && b.agentId === activeMod.agentId) ||
       (activeMod?.agentCallsign && String(b.agentCallsign || '').toLowerCase() === String(activeMod.agentCallsign).toLowerCase()))
  );
  const blipX = Number(matchingLiveBlip?.coords?.x ?? activeMod?.coords?.x ?? 598);
  const blipY = Number(matchingLiveBlip?.coords?.y ?? activeMod?.coords?.y ?? 242);
  const sortedWorldAssets = [...CLIENT_HOLOMAP_ASSETS]
    .map((lm) => ({ ...lm, dist: Math.round(Math.hypot(lm.x - blipX, lm.y - blipY)) }))
    .sort((a, b) => a.dist - b.dist);
  const nearestThreeIds = new Set(sortedWorldAssets.slice(0, 3).map((x) => x.id));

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
        className="w-full max-w-6xl rounded-2xl border-2 border-cyan-400/70 bg-[#060b18] text-slate-100 shadow-[0_0_55px_rgba(34,211,238,0.28)] overflow-hidden my-auto"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/30 bg-gradient-to-r from-[#130a2a] via-[#081529] to-[#1f1307] px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-gradient-to-r from-cyan-300 via-amber-300 to-fuchsia-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                🎯 LEVEL 0 // GROUND ZERO &amp; CO-OP STORY FOUNDRY v2
              </span>
              <span className="text-[10px] text-emerald-300 font-bold">⚡ ALL GEMINI RUNS PLUGGED TO DIGIWONKA</span>
            </div>
            <h2 className="text-lg font-black text-white mt-0.5">
              OMNIcorp Account-Bound Game Mod, Dual Voxel Forge &amp; Beginner Holomap
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {activeMod && (
              <button
                type="button"
                onClick={handleStartFreshMod}
                className="rounded-lg border border-cyan-400/70 bg-cyan-500/20 px-3 py-1.5 text-xs font-black text-cyan-100 hover:bg-cyan-500/35 cursor-pointer"
              >
                + Start New Ground Zero Mod
              </button>
            )}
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
                Step 1 — Operative Identity, Dual Voxel Forge &amp; Future Trajectory
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Discord / X Handle</label>
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="@DrDuum"
                    className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Agent Callsign</label>
                  <input
                    type="text"
                    value={agentCallsign}
                    onChange={(e) => setAgentCallsign(e.target.value)}
                    placeholder="Ron_Von_Duum"
                    className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-1.5 text-white"
                  />
                </div>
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
                  placeholder="e.g., Master Engineering & Smithing to forge Doom Armor"
                  className="w-full rounded-lg border border-slate-700 bg-black px-2.5 py-1.5 text-white"
                />
              </div>

              <div className="text-xs">
                <label className="block text-slate-400 mb-1">Where Do You Want to Go in the Future w/ Your Agent?</label>
                <textarea
                  rows={2}
                  value={futureVision}
                  onChange={(e) => setFutureVision(e.target.value)}
                  placeholder="e.g., Enter the Government District and run for God Emperor of Midnight City..."
                  className="w-full rounded-lg border border-slate-700 bg-black p-2.5 text-white"
                />
              </div>

              {/* DUAL GEMINI VOXELIZED (NYX) + SHADE-VOXEL (ONI) PORTRAIT FORGE */}
              <div className="rounded-xl border border-purple-500/45 bg-purple-950/20 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-purple-200">✨ Dual HoloStaff Voxel &amp; Shade-Voxel Forge</span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg border border-purple-400 bg-purple-500/25 px-2.5 py-1 text-[10.5px] font-black text-purple-100 cursor-pointer"
                  >
                    📤 Upload Reference
                  </button>
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg border border-amber-400/50 bg-black/70 p-2 text-center">
                    <div className="text-[9.5px] font-black text-amber-300 mb-1">1. VOXELIZED (NYX STYLE)</div>
                    {voxelizedImage ? (
                      <img src={voxelizedImage} alt="Voxelized" className="w-full h-32 object-contain rounded border border-amber-400/40 bg-[#1e1b18]" />
                    ) : (
                      <img src="/holomap/mcity-nyx.jpeg" alt="Nyx Style Ref" className="w-full h-32 object-cover rounded opacity-45" />
                    )}
                  </div>
                  <div className="rounded-lg border border-cyan-400/50 bg-black/70 p-2 text-center">
                    <div className="text-[9.5px] font-black text-cyan-300 mb-1">2. SHADE-VOXEL (ONI STYLE)</div>
                    {shadeVoxelImage ? (
                      <img src={shadeVoxelImage} alt="Shade-Voxel" className="w-full h-32 object-contain rounded border border-cyan-400/40 bg-[#070d1a]" />
                    ) : (
                      <img src="/holomap/mcity-oni.jpeg" alt="Oni Style Ref" className="w-full h-32 object-cover rounded opacity-45" />
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={portraitBusy}
                  onClick={handleRunGeminiDualPortraits}
                  className="w-full rounded-lg border border-fuchsia-400 bg-gradient-to-r from-purple-600/50 via-fuchsia-500/45 to-cyan-500/45 py-1.5 text-[11px] font-black text-white hover:brightness-110 cursor-pointer"
                >
                  {portraitBusy ? '⚡ Gemini Synthesizing Both Voxel Forms...' : '✨ Synthesize Voxelized + Shade-Voxel w/ Gemini AI'}
                </button>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleGenerateOrRerollGroundZero(false, Boolean(activeMod?.confirmed))}
                className="w-full rounded-xl border-2 border-cyan-300 bg-gradient-to-r from-cyan-500/40 via-purple-500/40 to-amber-500/40 py-2.5 text-xs font-black uppercase text-white shadow-[0_0_20px_rgba(34,211,238,0.3)] hover:brightness-110 disabled:opacity-40 cursor-pointer"
              >
                {busy
                  ? '⚡ Synthesizing w/ Gemini & Plugging to DigiWonka...'
                  : activeMod?.confirmed
                    ? '🎯 Forge New Ground Zero Mission (Attempt 1/3)'
                    : '🎯 Generate Ground Zero Mission Briefing (Attempt 1/3)'}
              </button>
            </div>

            {/* RIGHT PANEL: BEGINNER HOLOMAP WITH SURROUNDING SECTOR ASSETS + REROLL GATE */}
            <div className="lg:col-span-7 rounded-2xl border border-amber-400/45 bg-[#081022] p-4 flex flex-col justify-between space-y-4">
              {!activeMod ? (
                <div className="my-auto py-12 text-center space-y-2">
                  <div className="text-3xl">🛰️</div>
                  <div className="text-sm font-black text-white">Beginner Sector Holomap Standby</div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Synthesize your dual <strong>Voxelized + Shade-Voxel</strong> portraits and click <strong>Generate Ground Zero Mission Briefing</strong>. Your beginner map will plot your Level 0 blip surrounded by every nearby Sector 74 Holomap landmark and asset!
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
                        Engine: {activeMod.briefing?.modelUsed || 'gemini-2.5-flash'} • ({blipX}, {blipY})
                      </span>
                    </div>

                    <h3 className="text-lg font-black text-white">{activeMod.briefing?.missionCodename}</h3>
                    <p className="text-xs text-slate-200 leading-relaxed">{activeMod.briefing?.missionHook}</p>

                    {/* FULL BEGINNER HOLOMAP WITH ALL NEARBY HOLOMAP ASSETS & SVG ICONS! */}
                    <div className="rounded-xl border border-cyan-500/40 bg-[#040812] p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                        <span className="text-cyan-300 font-black">
                          🗺️ BEGINNER HOLOMAP — {activeMod.sector} ({blipX}, {blipY})
                        </span>
                        <span className="text-amber-300 font-bold">
                          Nearest: {sortedWorldAssets.slice(0, 3).map((a) => `${a.glyph} ${a.shortLabel} (${a.dist}m)`).join(' • ')}
                        </span>
                      </div>

                      <svg viewBox="0 0 740 340" className="w-full h-auto rounded-lg border border-cyan-500/20 bg-[#061120]">
                        <g stroke="#22d3ee" strokeOpacity="0.12" strokeDasharray="4 6">
                          {[60, 120, 180, 240, 300].map((y) => <line key={y} x1="15" y1={y} x2="725" y2={y} />)}
                          {[120, 260, 400, 540, 660].map((x) => <line key={x} x1={x} y1="15" x2={x} y2="325" />)}
                        </g>

                        {/* Dashed tactical distance links to the 3 closest Holomap assets in the recruit's sector */}
                        {sortedWorldAssets.slice(0, 3).map((lm) => (
                          <g key={`lnk-${lm.id}`}>
                            <line
                              x1={blipX}
                              y1={blipY}
                              x2={lm.x}
                              y2={lm.y}
                              stroke={lm.color}
                              strokeWidth="2"
                              strokeDasharray="5 4"
                              strokeOpacity="0.85"
                            />
                            <text
                              x={Math.round((blipX + lm.x) / 2)}
                              y={Math.round((blipY + lm.y) / 2) - 4}
                              fill="#67e8f9"
                              fontSize="9"
                              textAnchor="middle"
                            >
                              {lm.dist}m
                            </text>
                          </g>
                        ))}

                        {/* Render EVERY Holomap Asset with its real /holomap/* thumbnail inside an isometric hex node! */}
                        {sortedWorldAssets.map((lm) => {
                          const isNear = nearestThreeIds.has(lm.id);
                          return (
                            <g key={lm.id} opacity={isNear ? 1 : 0.62}>
                              <clipPath id={`gz-clip-${lm.id}`}>
                                <circle cx={lm.x} cy={lm.y} r={isNear ? 17 : 13} />
                              </clipPath>
                              <circle
                                cx={lm.x}
                                cy={lm.y}
                                r={isNear ? 21 : 15}
                                fill="#071224"
                                stroke={lm.color}
                                strokeWidth={isNear ? 2.5 : 1.4}
                              />
                              <image
                                href={lm.assetPath}
                                x={lm.x - (isNear ? 17 : 13)}
                                y={lm.y - (isNear ? 17 : 13)}
                                width={isNear ? 34 : 26}
                                height={isNear ? 34 : 26}
                                preserveAspectRatio="xMidYMid slice"
                                clipPath={`url(#gz-clip-${lm.id})`}
                              />
                              <text
                                x={lm.x}
                                y={lm.y + (isNear ? 32 : 26)}
                                textAnchor="middle"
                                fill={isNear ? '#fde047' : '#cbd5e1'}
                                fontSize={isNear ? '9.5' : '8.5'}
                                fontWeight="800"
                              >
                                {lm.glyph} {lm.shortLabel}
                              </text>
                            </g>
                          );
                        })}

                        {/* Other Live City-Linked Players Moving Across Sector 74 */}
                        {liveBlips
                          .filter((b) => b.liveSyncActive && (!matchingLiveBlip || b.blipId !== matchingLiveBlip.blipId))
                          .map((peer) => (
                            <g
                              key={peer.blipId || peer.modId}
                              transform={'translate(' + Number(peer.coords?.x || 432) + ', ' + Number(peer.coords?.y || 82) + ')'}
                              style={{ transition: 'transform 1.35s cubic-bezier(0.22, 1, 0.36, 1)' }}
                              opacity="0.88"
                            >
                              <circle cx="0" cy="0" r="14" fill="#10b981" fillOpacity="0.22" stroke="#34d399" strokeWidth="1.5" strokeDasharray="3 3" />
                              <circle cx="0" cy="0" r="5" fill="#34d399" stroke="#fff" strokeWidth="1.5" />
                              <text x="0" y="-17" textAnchor="middle" fill="#6ee7b7" fontSize="8.2" fontWeight="900">
                                📡 {peer.agentCallsign}
                              </text>
                            </g>
                          ))}

                        {/* Active Operative Blip (Smoothly Glides With Live City Location When Linked!) */}
                        <g
                          transform={'translate(' + blipX + ', ' + blipY + ')'}
                          style={{ transition: 'transform 1.35s cubic-bezier(0.22, 1, 0.36, 1)' }}
                        >
                          <circle
                            cx="0"
                            cy="0"
                            r="30"
                            fill={matchingLiveBlip ? '#10b981' : (activeMod.accent || '#a855f7')}
                            fillOpacity="0.24"
                            stroke={matchingLiveBlip ? '#34d399' : '#fde047'}
                            strokeWidth="2"
                            strokeDasharray="4 3"
                          />
                          <circle cx="0" cy="0" r="8" fill={matchingLiveBlip ? '#34d399' : '#fde047'} stroke="#ffffff" strokeWidth="2.2" />
                          <rect x="-82" y="-38" width="164" height="16" rx="4" fill={matchingLiveBlip ? '#34d399' : '#fde047'} />
                          <text x="0" y="-27" textAnchor="middle" fill="#050915" fontSize="9" fontWeight="900">
                            {matchingLiveBlip
                              ? '📡 ' + activeMod.agentCallsign + (matchingLiveBlip.cityCoords ? ' (' + matchingLiveBlip.cityCoords.x + ',' + matchingLiveBlip.cityCoords.y + ')' : ' [LIVE]')
                              : '★ ' + activeMod.agentCallsign + ' [LV.0]'}
                          </text>
                        </g>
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
                        <span className="text-amber-200 font-bold">
                          Attempt {activeMod.attemptsUsed} / 3 • Retries Left: {activeMod.retriesRemaining}
                        </span>
                      </div>

                      {activeMod.retriesRemaining > 0 && (
                        <input
                          type="text"
                          value={denyFeedback}
                          onChange={(e) => setDenyFeedback(e.target.value)}
                          placeholder="Tell Gemini how to change your reroll (e.g., 'Start closer to Night Street & focus on Doom Armor heist')..."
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
                          onClick={() => handleGenerateOrRerollGroundZero(true, false)}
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
                          <div className="text-xs font-black text-emerald-300">🔓 ACCOUNT-BOUND MOD + VOXEL PACK UNLOCKED!</div>
                          <div className="text-[10.5px] text-slate-300">Includes Rich Sector SVG + Voxelized + Shade-Voxel Portraits + 4 .MD Files!</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadConfirmedPack(activeMod)}
                          className="rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 hover:opacity-95 cursor-pointer"
                        >
                          ⬇ Download Full Mod, Holomap &amp; Voxel Pack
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
                <label className="block text-slate-400 mb-1">Co-Op Invite Code</label>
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
                    placeholder="Forge Quartermaster"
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
                No confirmed Ground Zero or Co-Op mods bound to this account yet.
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
                    <div className="text-xs text-cyan-300">{m.sector} ({m.coords?.x}, {m.coords?.y}) • Upgraded Holomap SVG Ready</div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => downloadConfirmedPack(m)}
                        className="rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-black text-slate-950 cursor-pointer"
                      >
                        ⬇ Download Upgraded Sector SVG &amp; Mod Pack
                      </button>
                      <button
                        type="button"
                        onClick={() => { setActiveMod(m); setTabMode('ground_zero'); }}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        View on Map
                      </button>
                    </div>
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