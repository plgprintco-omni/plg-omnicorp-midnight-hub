import React, { useState, useEffect, useRef } from 'react';

const GUEST_DRAFT_STORAGE_KEY = 'omni_digidrop_guest_draft_v1';

const SPLASH_TRACKS = [
  { id: 'phygital-nfc-forge', label: '📲 Phygital 3D-Print & NTAG215 Artificer (Sector 74-S)' },
  { id: 'cipher-uplink', label: '💻 Cipher Uplink & Zero-Day Breacher (Sector 74-H)' },
  { id: 'night-street-bourse', label: '🐺 Wolf of Night Street Arbitrage Broker (Sector 74-B)' },
  { id: 'entertainment-adahall', label: '🎵 Entertainment District, ADA Hall & Arcade (Sector 74-M)' },
  { id: 'culinary-baromnie', label: '👨‍🍳 TOP CHEF & BARÓMNIÉ Sea Fleet (Sector 74-M Pier)' }
];

const WORLD_ASSETS = [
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

// Instant zero-login client-side Nyx (Voxelized) + Oni (Shade-Voxel) renderer so guests get immediate visual magic!
function renderGuestDualVoxelCards(file, callsign = 'WONKA_ZERO') {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed reading portrait'));
    reader.onload = (ev) => {
      const src = String(ev.target?.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const G = 28;
        const sm = document.createElement('canvas');
        sm.width = G; sm.height = G;
        const sctx = sm.getContext('2d');
        sctx.drawImage(img, 0, 0, G, G);
        const px = sctx.getImageData(0, 0, G, G).data;

        const paint = (style) => {
          const W = 280, H = 340;
          const c = document.createElement('canvas');
          c.width = W; c.height = H;
          const ctx = c.getContext('2d');
          ctx.fillStyle = style === 'nyx' ? '#24201d' : '#060c1a';
          ctx.fillRect(0, 0, W, H);

          // Voxel Halo Crest
          ctx.strokeStyle = style === 'nyx' ? '#f59e0b' : '#38bdf8';
          ctx.lineWidth = 7;
          ctx.strokeRect(64, 20, 152, 88);
          ctx.strokeStyle = style === 'nyx' ? '#fde047' : '#c084fc';
          ctx.lineWidth = 2.2;
          ctx.strokeRect(60, 16, 160, 96);

          const cell = 7.2;
          const ox = Math.round((W - G * cell) / 2);
          const oy = 62;

          for (let y = 0; y < G; y++) {
            for (let x = 0; x < G; x++) {
              const i = (y * G + x) * 4;
              if (px[i + 3] < 30) continue;
              const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
              if (lum > 246 && (x < 2 || x > G - 3 || y < 2)) continue;

              if (style === 'nyx') {
                ctx.fillStyle = `rgb(${Math.min(255, px[i] * 0.9 + 26)},${Math.min(255, px[i + 1] * 0.84 + 16)},${Math.min(255, px[i + 2] * 0.9 + 30)})`;
              } else {
                ctx.fillStyle = lum > 182 ? '#38bdf8' : lum > 128 ? '#a855f7' : '#101325';
              }
              const bx = ox + x * cell, by = oy + y * cell;
              ctx.fillRect(bx, by, cell, cell);
              ctx.strokeStyle = '#080a12';
              ctx.lineWidth = 0.8;
              ctx.strokeRect(bx, by, cell, cell);
            }
          }

          if (style === 'oni') {
            ctx.fillStyle = '#67e8f9';
            ctx.fillRect(112, 124, 14, 7);
            ctx.fillRect(154, 124, 14, 7);
          }

          ctx.fillStyle = '#140d26';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2;
          ctx.fillRect(54, 298, 172, 26);
          ctx.strokeRect(54, 298, 172, 26);
          ctx.fillStyle = style === 'nyx' ? '#fde047' : '#67e8f9';
          ctx.font = '900 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText((callsign || 'WONKA_ZERO').slice(0, 14).toUpperCase(), 140, 315);
          return c.toDataURL('image/jpeg', 0.84);
        };

        resolve({ voxelized: paint('nyx'), shadeVoxel: paint('oni') });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function downloadText(filename, text, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(u);
}

export default function DigiWonkaSplashAndDeliverableModal({
  open,
  authUser,
  onClose,
  onLoginAndActivateKey,
  onOpenFullGroundZero
}) {
  const [stepTab, setStepTab] = useState('builder'); // 'builder' | 'deliverable_popup' | 'digidrop_store'
  const [handle, setHandle] = useState('');
  const [agentCallsign, setAgentCallsign] = useState('');
  const [trackId, setTrackId] = useState('phygital-nfc-forge');
  const [currentGoal, setCurrentGoal] = useState('');
  const [futureVision, setFutureVision] = useState('');
  const [rerollFeedback, setRerollFeedback] = useState('');

  const [voxelImg, setVoxelImg] = useState('');
  const [shadeImg, setShadeImg] = useState('');
  const [staged3dModel, setStaged3dModel] = useState(null);

  const [previewData, setPreviewData] = useState(null);
  const [attemptNum, setAttemptNum] = useState(0);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // DigiDrop Store / Self-Hosted BYOK Order state
  const [selectedTier, setSelectedTier] = useState('full_popout_opensource');
  const [contactEmail, setContactEmail] = useState('');
  const [selfHostDomain, setSelfHostDomain] = useState('');
  const [issuedDigiDrop, setIssuedDigiDrop] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const portraitInputRef = useRef(null);
  const model3dInputRef = useRef(null);

  // Hydrate saved guest draft so nothing is lost across Google Sign-In redirect!
  useEffect(() => {
    try {
      const raw = localStorage.getItem(GUEST_DRAFT_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.handle) setHandle(saved.handle);
        if (saved.agentCallsign) setAgentCallsign(saved.agentCallsign);
        if (saved.trackId) setTrackId(saved.trackId);
        if (saved.currentGoal) setCurrentGoal(saved.currentGoal);
        if (saved.futureVision) setFutureVision(saved.futureVision);
        if (saved.staged3dModel) setStaged3dModel(saved.staged3dModel);
        if (saved.previewData) setPreviewData(saved.previewData);
      }
    } catch {}
  }, []);

  if (!open) return null;

  const splashShareLink = `${window.location.origin}/digidrop`;

  const handleCopyShareLink = () => {
    navigator.clipboard?.writeText(splashShareLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const handlePortraitChange = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const out = await renderGuestDualVoxelCards(f, agentCallsign || 'WONKA_ZERO');
      setVoxelImg(out.voxelized);
      setShadeImg(out.shadeVoxel);
      setToast('✨ Rendered Voxelized (Nyx) + Shade-Voxel (Oni) HoloStaff Cards!');
    } catch (err) {
      setErrMsg(err.message);
    }
  };

  // 3D Model (.GLB / .GLTF / .STL / .OBJ) Dropzone Parser & Quest-Lock Stager!
  const handle3dFileSelect = async (file) => {
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toUpperCase();
    if (!['GLB', 'GLTF', 'STL', 'OBJ', 'FBX'].includes(ext)) {
      setErrMsg('Drop a .GLB, .GLTF, .STL, .OBJ, or .FBX 3D model file.');
      return;
    }
    const sizeKB = Math.max(1, Math.round(file.size / 1024));
    let estimatedTriangles = Math.max(120, Math.round(sizeKB * 18));
    // Quick binary STL triangle count header read if .STL
    if (ext === 'STL' && file.size > 84) {
      try {
        const buf = await file.slice(80, 84).arrayBuffer();
        const tri = new DataView(buf).getUint32(0, true);
        if (tri > 0 && tri < 20000000) estimatedTriangles = tri;
      } catch {}
    }
    const modelMeta = {
      fileName: file.name,
      format: ext,
      sizeKB,
      estimatedTriangles,
      unlockRule: 'Unlocks as your live 3D Holomap Landmark upon completing Act II of your OMNIhub Personal Quest!'
    };
    setStaged3dModel(modelMeta);
    setErrMsg('');
    setToast(`🧊 Staged 3D Asset "${file.name}" (${ext} • ${sizeKB.toLocaleString()} KB • ~${estimatedTriangles.toLocaleString()} tris) for Personal Quest unlock!`);
  };

  const handleRunZeroLoginOperation = async (isReroll = false) => {
    const nextTry = isReroll ? Math.min(3, attemptNum + 1) : 1;
    if (isReroll && attemptNum >= 3) {
      setErrMsg('Max 3 free Splash rerolls used — proceed to Activate your Account or Order a DigiDrop Kit!');
      return;
    }
    setBusy(true);
    setErrMsg('');
    try {
      const tok = authUser && typeof authUser.getIdToken === 'function' ? await authUser.getIdToken().catch(() => '') : '';
      const r = await fetch('/api/digidrop/guest-preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tok ? { Authorization: 'Bearer ' + tok } : {})
        },
        body: JSON.stringify({
          handle: handle || '@HoloExplorer',
          agentCallsign: agentCallsign || 'Wonka_Vanguard',
          trackId,
          currentGoal,
          futureVision,
          staged3dModel,
          attemptNumber: nextTry,
          denyFeedback: isReroll ? rerollFeedback : '',
          previousCodename: previewData?.briefing?.missionCodename || ''
        })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d?.error || 'Synthesis failed');

      setPreviewData(d.preview);
      setAttemptNum(nextTry);
      setRerollFeedback('');
      setStepTab('deliverable_popup');

      try {
        localStorage.setItem(
          GUEST_DRAFT_STORAGE_KEY,
          JSON.stringify({
            handle,
            agentCallsign,
            trackId,
            currentGoal,
            futureVision,
            staged3dModel,
            previewData: d.preview
          })
        );
      } catch {}
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleOrderDigiDropKit = async () => {
    setBusy(true);
    setErrMsg('');
    try {
      const tok = authUser && typeof authUser.getIdToken === 'function' ? await authUser.getIdToken().catch(() => '') : '';
      const r = await fetch('/api/digidrop/order-kit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(tok ? { Authorization: 'Bearer ' + tok } : {})
        },
        body: JSON.stringify({
          packageTier: selectedTier,
          handle: handle || '@HoloBuilder',
          contactEmail: contactEmail || authUser?.email || '',
          agentCallsign: agentCallsign || previewData?.agentCallsign || 'Wonka_Vanguard',
          selfHostDomain: selfHostDomain || 'https://my-holomap-node.app',
          modPreview: previewData || { staged3dModel }
        })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d?.error || 'Could not generate DigiDrop order');
      setIssuedDigiDrop(d);
      setToast(`🎩 DigiDrop Kit ${d.orderId} Minted! Download your BYOK Gemini Skill-Laden Self-Setup Pack below!`);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const downloadSkillLadenPack = () => {
    if (!issuedDigiDrop?.skillKit) return;
    const k = issuedDigiDrop.skillKit;
    const slug = String(agentCallsign || 'digidrop').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    downloadText(`${slug}_BYOK_GEMINI_API_SETUP_SKILL.md`, k.byokGeminiSkillMd);
    setTimeout(() => downloadText(`${slug}_HOLOMAP_SELFHOST_INSTALLER_SKILL.md`, k.selfHostInstallerSkillMd), 180);
    setTimeout(() => downloadText(`${slug}_digidrop.config.json`, k.widgetConfigJson, 'application/json;charset=utf-8'), 360);
  };

  const blipX = Number(previewData?.coords?.x || 598);
  const blipY = Number(previewData?.coords?.y || 242);
  const sortedAssets = [...WORLD_ASSETS]
    .map((a) => ({ ...a, dist: Math.round(Math.hypot(a.x - blipX, a.y - blipY)) }))
    .sort((a, b) => a.dist - b.dist);
  const nearSet = new Set(sortedAssets.slice(0, 3).map((x) => x.id));

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[9800] flex items-center justify-center bg-[#04020a]/92 backdrop-blur-lg p-2.5 sm:p-5 overflow-y-auto font-mono"
    >
      <div className="w-full max-w-6xl rounded-3xl border-2 border-amber-400/85 bg-gradient-to-br from-[#130826] via-[#060d1f] to-[#1a0f05] text-white shadow-[0_0_70px_rgba(245,158,11,0.32)] overflow-hidden my-auto">
        {/* WONKA GOLDEN TICKET TOP MASTHEAD */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-amber-400/40 bg-gradient-to-r from-[#240d3d] via-[#101c38] to-[#2b1706] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-fuchsia-600 via-purple-700 to-amber-500 flex items-center justify-center text-2xl shadow-[0_0_24px_rgba(251,191,36,0.45)]">
              🎩
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-gradient-to-r from-fde047 via-amber-400 to-fuchsia-400 bg-amber-300 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-slate-950">
                  🎫 DIGIWONKA GOLDEN TICKET // ZERO-LOGIN HOLOCITY EXPERIENCE
                </span>
                <span className="rounded-md border border-cyan-400/60 bg-cyan-500/20 px-2 py-0.5 text-[10px] font-black text-cyan-200">
                  NO SIGN-IN REQUIRED TO TEST-DRIVE
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-white mt-1">
                Forge Your <span className="text-amber-300">HoloCity Mod</span>, Stage Your <span className="text-cyan-300">3D Asset</span> &amp; Launch a <span className="text-fuchsia-300">Self-Hosted DigiDrop</span>
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="rounded-xl border border-amber-300/80 bg-amber-400/20 px-3 py-1.5 text-xs font-black text-amber-100 hover:bg-amber-400/35 cursor-pointer"
              title="Send this direct link to anyone — opens straight into this zero-login HoloCity builder!"
            >
              {copiedLink ? '✅ Link Copied (/digidrop)!' : '🔗 Copy Shareable Link (/digidrop)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-600 bg-black/60 px-3 py-1.5 text-xs font-black text-slate-200 hover:border-rose-400 hover:text-white cursor-pointer"
            >
              Enter Full Hub ✕
            </button>
          </div>
        </div>

        {/* 3-STAGE WONKA FUNNEL NAV */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-500/30 bg-black/65 px-5 py-2.5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStepTab('builder')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-black cursor-pointer transition ${
                stepTab === 'builder'
                  ? 'border-amber-300 bg-amber-500/25 text-white shadow-[0_0_15px_rgba(251,191,36,0.3)]'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              🧪 1. Build Operatives, Voxel Cards &amp; 3D Model
            </button>
            <button
              type="button"
              onClick={() => setStepTab('deliverable_popup')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-black cursor-pointer transition ${
                stepTab === 'deliverable_popup'
                  ? 'border-cyan-300 bg-cyan-500/25 text-white shadow-[0_0_15px_rgba(34,211,238,0.3)]'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              🎁 2. Visual Deliverable &amp; Voxel Blip Unlock Alert
            </button>
            <button
              type="button"
              onClick={() => setStepTab('digidrop_store')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-black cursor-pointer transition ${
                stepTab === 'digidrop_store'
                  ? 'border-fuchsia-400 bg-gradient-to-r from-fuchsia-600/35 to-amber-500/30 text-white shadow-[0_0_16px_rgba(217,70,239,0.35)]'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              📦 3. Order DigiDrop (3D Kit + Self-Hosted Widget + BYOK Gemini Skill)
            </button>
          </div>
          <span className="text-[11px] text-emerald-300 font-bold">
            🤖 Live Telemetry Connected to DigiWonka
          </span>
        </div>

        {(errMsg || toast) && (
          <div className="px-5 pt-3 space-y-1">
            {errMsg && <div className="rounded-xl border border-rose-400/60 bg-rose-950/70 px-3.5 py-2 text-xs text-rose-100">{errMsg}</div>}
            {toast && <div className="rounded-xl border border-emerald-400/60 bg-emerald-950/70 px-3.5 py-2 text-xs text-emerald-100">{toast}</div>}
          </div>
        )}

        {/* ==================== STEP 1: ZERO-LOGIN INTERACTIVE BUILDER + 3D DROPZONE ==================== */}
        {stepTab === 'builder' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
            <div className="lg:col-span-6 rounded-2xl border border-purple-500/40 bg-black/60 p-4 space-y-3">
              <div className="text-xs font-black uppercase text-amber-300">
                🎩 Step A — Design Your Midnight City &amp; HoloCity Operative (No Login Needed!)
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-300 mb-1">Your Handle (Discord / X)</label>
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="@HoloPioneer"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Agent Callsign</label>
                  <input
                    type="text"
                    value={agentCallsign}
                    onChange={(e) => setAgentCallsign(e.target.value)}
                    placeholder="Wonka_Vanguard"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block text-slate-300 mb-1">Choose Your HoloCity Sector &amp; Track</label>
                <select
                  value={trackId}
                  onChange={(e) => setTrackId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                >
                  {SPLASH_TRACKS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </div>

              <div className="text-xs">
                <label className="block text-slate-300 mb-1">30-Day Agent Goal</label>
                <input
                  type="text"
                  value={currentGoal}
                  onChange={(e) => setCurrentGoal(e.target.value)}
                  placeholder="e.g., Forge elite armor, trade on Night Street & dominate arcade leaderboards"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                />
              </div>

              <div className="text-xs">
                <label className="block text-slate-300 mb-1">Long-Term HoloCity Future Vision</label>
                <textarea
                  rows={2}
                  value={futureVision}
                  onChange={(e) => setFutureVision(e.target.value)}
                  placeholder="e.g., Run a self-hosted 3D landmark in Sector 74 connected to co-op raids & physical NFC drops..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-white"
                />
              </div>

              {/* PORTRAIT -> DUAL NYX/ONI VOXEL PREVIEW */}
              <div className="rounded-xl border border-cyan-500/35 bg-[#081226] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-cyan-200">🖼️ Portrait → Voxelized (Nyx) &amp; Shade-Voxel (Oni)</span>
                  <button
                    type="button"
                    onClick={() => portraitInputRef.current?.click()}
                    className="rounded-lg border border-cyan-400 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-black text-cyan-100 cursor-pointer"
                  >
                    Upload Image
                  </button>
                  <input ref={portraitInputRef} type="file" accept="image/*" onChange={handlePortraitChange} className="hidden" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg border border-amber-400/40 bg-black/60 p-1.5 text-center">
                    <div className="text-[9px] font-black text-amber-300 mb-1">VOXELIZED (GREASE-PENCIL)</div>
                    <img src={voxelImg || '/holomap/mcity-nyx.jpeg'} alt="Voxelized" className="w-full h-28 object-contain rounded" />
                  </div>
                  <div className="rounded-lg border border-cyan-400/40 bg-black/60 p-1.5 text-center">
                    <div className="text-[9px] font-black text-cyan-300 mb-1">SHADE-VOXEL (SHADOW FORM)</div>
                    <img src={shadeImg || '/holomap/mcity-oni.jpeg'} alt="Shade-Voxel" className="w-full h-28 object-contain rounded" />
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: 3D MODEL ASSET DROPZONE + LAUNCH DELIVERABLE POPUP CTA */}
            <div className="lg:col-span-6 flex flex-col justify-between rounded-2xl border border-amber-400/45 bg-black/60 p-4 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-fuchsia-300">
                    🧊 Step B — Drop a 3D Model Asset (.GLB / .STL / .OBJ)
                  </span>
                  <span className="rounded bg-amber-400/20 border border-amber-300/50 px-2 py-0.5 text-[9.5px] font-black text-amber-200">
                    QUEST-UNLOCKABLE SLOT
                  </span>
                </div>

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files?.[0]) handle3dFileSelect(e.dataTransfer.files[0]);
                  }}
                  onClick={() => model3dInputRef.current?.click()}
                  className="rounded-2xl border-2 border-dashed border-fuchsia-400/60 bg-gradient-to-b from-purple-950/35 to-black/80 p-5 text-center cursor-pointer hover:border-amber-300 transition"
                >
                  <input
                    ref={model3dInputRef}
                    type="file"
                    accept=".glb,.gltf,.stl,.obj,.fbx"
                    onChange={(e) => handle3dFileSelect(e.target.files?.[0])}
                    className="hidden"
                  />
                  {!staged3dModel ? (
                    <div className="space-y-1.5">
                      <div className="text-3xl">🧊</div>
                      <div className="text-xs font-black text-white">
                        Drag &amp; Drop Your Custom 3D Model Here (or Click to Browse)
                      </div>
                      <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                        Supports <strong>.GLB, .GLTF, .STL, .OBJ</strong>. Your 3D model gets staged onto your Personal Mod Manifest and unlocks as your live Sector 74 Holomap asset through OMNIhub quest participation (or via a <strong>DigiDrop Kit</strong>)!
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <svg viewBox="0 0 220 96" className="w-44 h-20 mx-auto">
                        <polygon points="110,8 175,34 110,60 45,34" fill="rgba(168,85,247,0.28)" stroke="#e879f9" strokeWidth="2" />
                        <polygon points="45,34 110,60 110,90 45,64" fill="rgba(34,211,238,0.22)" stroke="#22d3ee" strokeWidth="2" />
                        <polygon points="175,34 110,60 110,90 175,64" fill="rgba(245,158,11,0.24)" stroke="#fbbf24" strokeWidth="2" />
                      </svg>
                      <div className="text-xs font-black text-emerald-300">
                        ✅ 3D ASSET STAGED: {staged3dModel.fileName}
                      </div>
                      <div className="text-[10.5px] text-cyan-200">
                        Format: {staged3dModel.format} • {staged3dModel.sizeKB.toLocaleString()} KB • ~{staged3dModel.estimatedTriangles.toLocaleString()} Triangles
                      </div>
                      <div className="inline-block rounded-lg border border-amber-400/60 bg-amber-500/15 px-2.5 py-1 text-[10px] font-black text-amber-200">
                        🔒 Unlocks Live on Holomap via OMNIhub Personal Quest Participation
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-cyan-500/30 bg-[#071122] p-3.5 text-xs space-y-1.5">
                  <div className="font-black text-amber-300">✨ What Happens When You Click Launch Below:</div>
                  <div className="text-slate-300 text-[11px]">1. Gemini synthesizes your custom <strong>HoloCity Mission Briefing</strong> &amp; plots your <strong>Sector 74 Map</strong> surrounded by real Holomap landmarks.</div>
                  <div className="text-slate-300 text-[11px]">2. Opens the <strong>DigiWonka Visual Deliverable Popup</strong> so you can inspect every card &amp; see how your Voxel Blip activates.</div>
                  <div className="text-slate-300 text-[11px]">3. Lets you either <strong>Create Your OMNIhub Account</strong> or <strong>Order a Self-Hosted DigiDrop Widget &amp; BYOK Gemini Skill Kit</strong>!</div>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleRunZeroLoginOperation(false)}
                className="w-full rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-fuchsia-500 to-cyan-400 py-3.5 text-sm font-black uppercase tracking-wide text-slate-950 shadow-[0_0_30px_rgba(251,191,36,0.45)] hover:brightness-110 cursor-pointer"
              >
                {busy ? '🎩 DigiWonka Synthesizing Your HoloCity Deliverable...' : '🎩 Launch My Visual HoloCity Deliverable Preview →'}
              </button>
            </div>
          </div>
        )}

        {/* ==================== STEP 2: DIGIWONKA VISUAL DELIVERABLE POPUP + VOXEL BLIP UNLOCK ALERT + LOGIN CTA ==================== */}
        {stepTab === 'deliverable_popup' && (
          <div className="p-5 space-y-4">
            {/* HIGH-VISIBILITY DIGIWONKA VOXEL BLIP UNLOCK ALERT + DIRECT LOGIN CTA */}
            <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-950/90 via-purple-950/90 to-cyan-950/90 p-4 shadow-[0_0_32px_rgba(251,191,36,0.3)]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-3xl">
                  <div className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-3 py-0.5 text-[10px] font-black text-slate-950">
                    🚨 DIGIWONKA HOLOMAP CHARACTER VOXEL BLIP ALERT
                  </div>
                  <div className="text-sm sm:text-base font-black text-white">
                    {authUser
                      ? '✅ Google Account Connected! Link & Activate Your Midnight City API Key to Unlock Your Live Character Voxel Blip!'
                      : '🔒 Your Holomap Character Voxel Blip & 3D Asset Slot Will Unlock When You Create an OMNIhub Account & Activate Your Midnight City Key!'}
                  </div>
                  <p className="text-xs text-amber-100/90">
                    Your guest deliverable preview is staged below. Sign in and activate your M-City key to promote your pulsing preview marker into an official account-bound <strong>Character Voxel Blip</strong> on the live Sector 74 Holomap — or grab a <strong>DigiDrop Self-Hosted Kit</strong>!
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (onLoginAndActivateKey) onLoginAndActivateKey();
                    }}
                    className="rounded-xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-400 via-cyan-300 to-amber-300 px-5 py-3 text-xs font-black uppercase text-slate-950 shadow-[0_0_24px_rgba(52,211,153,0.45)] hover:brightness-105 cursor-pointer"
                  >
                    {authUser
                      ? '🔑 Activate M-City Key & Claim Voxel Blip →'
                      : '🔑 Login / Create OMNIhub Account & Activate Key →'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStepTab('digidrop_store')}
                    className="rounded-xl border border-fuchsia-300 bg-fuchsia-600/35 px-4 py-3 text-xs font-black text-white hover:bg-fuchsia-500/50 cursor-pointer"
                  >
                    📦 Or Order DigiDrop Kit →
                  </button>
                </div>
              </div>
            </div>

            {!previewData ? (
              <div className="rounded-2xl border border-dashed border-slate-700 py-14 text-center space-y-3">
                <div className="text-3xl">🎫</div>
                <div className="text-sm font-black text-white">No Deliverable Generated Yet</div>
                <button
                  type="button"
                  onClick={() => setStepTab('builder')}
                  className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 cursor-pointer"
                >
                  ← Go to Step 1 &amp; Generate Preview
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* VISUAL HOLOMAP + DUAL VOXEL SHOWCASE */}
                <div className="lg:col-span-7 rounded-2xl border border-cyan-400/50 bg-[#050c1a] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-cyan-300">
                      🛰️ LIVE SECTOR 74 DELIVERABLE MAP — {previewData.sector} ({blipX}, {blipY})
                    </span>
                    <span className="rounded bg-amber-400/20 border border-amber-300/60 px-2 py-0.5 text-[10px] font-black text-amber-200">
                      {authUser ? 'READY TO BIND' : '🔒 PREVIEW BLIP (UNLOCKS W/ ACCOUNT + MCITY KEY)'}
                    </span>
                  </div>

                  <svg viewBox="0 0 740 320" className="w-full h-auto rounded-xl border border-cyan-500/25 bg-[#040915]">
                    <g stroke="#22d3ee" strokeOpacity="0.12" strokeDasharray="4 6">
                      {[60, 120, 180, 240, 290].map((y) => <line key={y} x1="15" y1={y} x2="725" y2={y} />)}
                      {[120, 260, 400, 540, 660].map((x) => <line key={x} x1={x} y1="15" x2={x} y2="305" />)}
                    </g>

                    {sortedAssets.slice(0, 3).map((lm) => (
                      <line
                        key={`dl-${lm.id}`}
                        x1={blipX}
                        y1={blipY}
                        x2={lm.x}
                        y2={lm.y}
                        stroke={lm.color}
                        strokeWidth="2"
                        strokeDasharray="5 4"
                      />
                    ))}

                    {sortedAssets.map((lm) => {
                      const near = nearSet.has(lm.id);
                      return (
                        <g key={lm.id} opacity={near ? 1 : 0.6}>
                          <clipPath id={`sp-clip-${lm.id}`}>
                            <circle cx={lm.x} cy={lm.y} r={near ? 16 : 12} />
                          </clipPath>
                          <circle cx={lm.x} cy={lm.y} r={near ? 19 : 14} fill="#071326" stroke={lm.color} strokeWidth={near ? 2.4 : 1.3} />
                          <image
                            href={lm.assetPath}
                            x={lm.x - (near ? 16 : 12)}
                            y={lm.y - (near ? 16 : 12)}
                            width={near ? 32 : 24}
                            height={near ? 32 : 24}
                            preserveAspectRatio="xMidYMid slice"
                            clipPath={`url(#sp-clip-${lm.id})`}
                          />
                          <text x={lm.x} y={lm.y + (near ? 30 : 24)} textAnchor="middle" fill={near ? '#fde047' : '#cbd5e1'} fontSize="8.5" fontWeight="800">
                            {lm.glyph} {lm.shortLabel}
                          </text>
                        </g>
                      );
                    })}

                    <circle cx={blipX} cy={blipY} r="28" fill="#e879f9" fillOpacity="0.22" stroke="#fde047" strokeWidth="2" strokeDasharray="4 3" />
                    <circle cx={blipX} cy={blipY} r="8" fill="#fde047" stroke="#ffffff" strokeWidth="2" />
                    <rect x={Math.max(12, Math.min(560, blipX - 84))} y={Math.max(12, blipY - 38)} width="168" height="17" rx="4" fill="#fde047" />
                    <text x={Math.max(96, Math.min(644, blipX))} y={Math.max(24, blipY - 26)} textAnchor="middle" fill="#060913" fontSize="9" fontWeight="900">
                      🔒 {previewData.agentCallsign} [VOXEL BLIP]
                    </text>
                  </svg>

                  {/* VISUAL VOXEL + 3D ASSET STRIP */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl border border-amber-400/40 bg-black/70 p-2 text-center">
                      <div className="text-[9px] font-black text-amber-300">VOXELIZED BLIP ART</div>
                      <img src={voxelImg || '/holomap/mcity-nyx.jpeg'} alt="Voxelized" className="w-full h-24 object-contain rounded mt-1" />
                    </div>
                    <div className="rounded-xl border border-cyan-400/40 bg-black/70 p-2 text-center">
                      <div className="text-[9px] font-black text-cyan-300">SHADE-VOXEL BOSS ART</div>
                      <img src={shadeImg || '/holomap/mcity-oni.jpeg'} alt="Shade-Voxel" className="w-full h-24 object-contain rounded mt-1" />
                    </div>
                    <div className="rounded-xl border border-fuchsia-400/40 bg-black/70 p-2 flex flex-col justify-between text-center">
                      <div className="text-[9px] font-black text-fuchsia-300">3D HOLOMAP ASSET</div>
                      <div className="text-2xl my-auto">🧊</div>
                      <div className="text-[9.5px] text-slate-300 truncate">
                        {staged3dModel ? `${staged3dModel.fileName} (Quest-Gated)` : 'Drop .GLB/.STL in Step 1'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* VISUAL DELIVERABLE CARDS + 3-ATTEMPT REROLL */}
                <div className="lg:col-span-5 rounded-2xl border border-purple-400/45 bg-[#0b0d20] p-4 flex flex-col justify-between space-y-3">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-fuchsia-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                        ATTEMPT {previewData.attemptNumber} / 3 • {previewData.briefing?.modelUsed}
                      </span>
                      <span className="text-[10.5px] text-amber-300 font-bold">
                        Target: {previewData.holoIconTitle}
                      </span>
                    </div>

                    <h3 className="text-base font-black text-white">{previewData.briefing?.missionCodename}</h3>
                    <p className="text-xs text-purple-100 bg-purple-950/35 border border-purple-500/30 rounded-xl p-2.5">
                      {previewData.briefing?.mentorTransmission}
                    </p>

                    <div className="text-[11px] font-black uppercase text-cyan-300 pt-1">
                      📂 Visual Deliverable Bundle ({previewData.deliverableCardsPreview?.length || 4} Generated Artifacts)
                    </div>
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {(previewData.deliverableCardsPreview || []).map((card, i) => (
                        <div key={i} className="rounded-xl border border-slate-800 bg-black/70 p-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-amber-200">{card.file}</span>
                            <span className="rounded bg-cyan-500/15 border border-cyan-400/40 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                              {card.tag}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 mt-1">{card.snippet}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* REROLL OR CLAIM */}
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    {previewData.retriesRemaining > 0 && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={rerollFeedback}
                          onChange={(e) => setRerollFeedback(e.target.value)}
                          placeholder="Want a different angle? Type feedback & Reroll..."
                          className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRunZeroLoginOperation(true)}
                          className="rounded-lg border border-rose-400/70 bg-rose-950/70 px-3 py-1.5 text-xs font-black text-rose-100 cursor-pointer"
                        >
                          🔄 Reroll ({previewData.retriesRemaining})
                        </button>
                      </div>
                    )}

                    {authUser && onOpenFullGroundZero && (
                      <button
                        type="button"
                        onClick={() => { onClose(); onOpenFullGroundZero(); }}
                        className="w-full rounded-xl border border-cyan-300 bg-cyan-500/25 py-2 text-xs font-black text-cyan-100 hover:bg-cyan-500/40 cursor-pointer"
                      >
                        🎯 Open Bound Ground Zero Vault to Confirm &amp; Download →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== STEP 3: ORDER A DIGIDROP (3D ASSETS + WIDGET API KEY + OPEN-SOURCE BYOK GEMINI SKILL PACK) ==================== */}
        {stepTab === 'digidrop_store' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
            <div className="lg:col-span-7 space-y-3">
              <div className="text-xs font-black uppercase text-amber-300">
                📦 Choose Your DigiDrop Self-Hosted Widget &amp; Open-Source BYOK Package
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div
                  onClick={() => setSelectedTier('widget_starter')}
                  className={`rounded-2xl border-2 p-4 cursor-pointer transition ${
                    selectedTier === 'widget_starter'
                      ? 'border-cyan-300 bg-cyan-950/35 shadow-[0_0_22px_rgba(34,211,238,0.25)]'
                      : 'border-slate-800 bg-black/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-cyan-400 px-2 py-0.5 text-[10px] font-black text-slate-950">TIER 1 // WIDGET KIT</span>
                    <span className="text-xs font-black text-cyan-300">Embed Ready</span>
                  </div>
                  <h3 className="text-sm font-black text-white mt-2">DigiDrop 3D Assets + Scoped Widget API Key</h3>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-300">
                    <li>• Turns your Mod Package into a drop-in Widget for your self-hosted dashboard</li>
                    <li>• Includes Voxelized + Shade-Voxel + 3D Asset Manifest Kit</li>
                    <li>• Scoped <code className="text-cyan-300">ddw_live_...</code> Co-Op &amp; HoloWorld Relay Key</li>
                  </ul>
                </div>

                <div
                  onClick={() => setSelectedTier('full_popout_opensource')}
                  className={`rounded-2xl border-2 p-4 cursor-pointer transition ${
                    selectedTier === 'full_popout_opensource'
                      ? 'border-amber-300 bg-purple-950/40 shadow-[0_0_25px_rgba(251,191,36,0.3)]'
                      : 'border-slate-800 bg-black/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-amber-300 px-2 py-0.5 text-[10px] font-black text-slate-950">TIER 2 // FULL POP-OUT OS</span>
                    <span className="text-xs font-black text-amber-300">★ Builder Favorite</span>
                  </div>
                  <h3 className="text-sm font-black text-white mt-2">Full Open-Source Pop-Out + BYOK Gemini Controller</h3>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-300">
                    <li>• Full open-source Holomap pop-out where you plug in your own M-City &amp; <strong>own Gemini API Key</strong></li>
                    <li>• Stays live-connected to <strong>OMNIhub Co-Ops &amp; HoloWorld Rewards</strong></li>
                    <li>• Includes the <strong>Skill-Laden Self-Setup Package</strong> (<code className="text-amber-200">BYOK_GEMINI_API_SETUP_SKILL.md</code>) so you or your AI agent wire it up effortlessly!</li>
                  </ul>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-black/65 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Delivery / Operator Email</label>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder={authUser?.email || 'builder@domain.com'}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Your Self-Hosted Origin URL (For Widget CORS)</label>
                  <input
                    type="text"
                    value={selfHostDomain}
                    onChange={(e) => setSelfHostDomain(e.target.value)}
                    placeholder="https://my-midnight-node.netlify.app"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleOrderDigiDropKit}
                  className="flex-1 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-fuchsia-500 to-cyan-400 py-3 text-xs font-black uppercase text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.35)] cursor-pointer"
                >
                  {busy ? '⚡ Minting DigiDrop Package...' : '🎩 Mint My DigiDrop Widget Key & BYOK Gemini Skill Pack'}
                </button>
                <a
                  href="https://plgomni.com/omnishop.html"
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-2xl border border-cyan-400 bg-cyan-500/20 px-4 py-3 text-xs font-black text-cyan-100 hover:bg-cyan-500/35 flex items-center"
                >
                  🛒 Physical 3D/NFC Add-On (OMNIshop) ↗
                </a>
              </div>
            </div>

            {/* ISSUED DIGIDROP + SKILL-LADEN BYOK DOWNLOAD PANEL */}
            <div className="lg:col-span-5 rounded-2xl border border-emerald-400/45 bg-[#06131c] p-4 flex flex-col justify-between space-y-3">
              {!issuedDigiDrop ? (
                <div className="my-auto py-10 text-center space-y-2">
                  <div className="text-3xl">🧰</div>
                  <div className="text-sm font-black text-white">Skill-Laden BYOK Self-Setup Vault</div>
                  <p className="text-xs text-slate-300 max-w-sm mx-auto leading-relaxed">
                    Mint your DigiDrop on the left to generate your scoped <strong>Widget Relay Key</strong> plus the step-by-step <strong>SKILL.md installer pack</strong> that guides you (or Claude Code / Cursor / Gemini CLI) through getting your own <strong>Google AI Studio Gemini API Key</strong> and connecting to HoloWorld Co-Op rewards!
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-emerald-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                        ✅ DIGIDROP ISSUED: {issuedDigiDrop.orderId}
                      </span>
                      <span className="text-[10.5px] text-cyan-300 font-bold">CO-OP &amp; HOLOWORLD LINKED</span>
                    </div>

                    <div className="rounded-xl border border-cyan-500/40 bg-black/80 p-3 space-y-1">
                      <div className="text-[10px] text-slate-400">Scoped Widget &amp; Co-Op Relay Key:</div>
                      <div className="text-xs font-black text-amber-300 break-all">{issuedDigiDrop.scopedWidgetKey}</div>
                    </div>

                    <div className="text-[11px] font-black text-fuchsia-300">
                      📜 Included in Your Skill-Laden Self-Setup Download:
                    </div>
                    <pre className="rounded-xl border border-slate-800 bg-black/85 p-3 text-[10.5px] text-emerald-200 max-h-52 overflow-auto whitespace-pre-wrap">
                      {issuedDigiDrop.skillKit?.byokGeminiSkillMd}
                    </pre>
                  </div>

                  <button
                    type="button"
                    onClick={downloadSkillLadenPack}
                    className="w-full rounded-xl bg-emerald-400 py-3 text-xs font-black uppercase text-slate-950 hover:opacity-95 cursor-pointer"
                  >
                    ⬇ Download 3-File BYOK Gemini Skill &amp; Widget Installer Pack
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}