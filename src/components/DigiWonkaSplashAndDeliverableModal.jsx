import React, { useState, useEffect, useRef, useCallback } from 'react';
import DigiDropSuperAdminVault from './DigiDropSuperAdminVault.jsx';

const GUEST_DRAFT_STORAGE_KEY = 'omni_digidrop_guest_draft_v1';

const SPLASH_TRACKS = [
  { id: 'phygital-nfc-forge', label: '📲 Phygital 3D-Print & NTAG215 Artificer (Sector 74-S)' },
  { id: 'cipher-uplink', label: '💻 Cipher Uplink & Zero-Day Breacher (Sector 74-H)' },
  { id: 'night-street-bourse', label: '🐺 Wolf of Night Street Arbitrage Broker (Sector 74-B)' },
  { id: 'entertainment-adahall', label: '🎵 Entertainment District, ADA Hall & Arcade (Sector 74-M)' },
  { id: 'culinary-baromnie', label: '👨‍🍳 TOP CHEF & BARÓMNIÉ Sea Fleet (Sector 74-M Pier)' }
];

const SHOP_PACKAGES_DEFAULT = [
  {
    sku: '3d_assets_pack',
    badge: 'TIER 1 // ZERO KEYS NEEDED',
    priceDisplay: '$19',
    accentCls: 'border-emerald-400 bg-emerald-950/35',
    title: 'DigiDrop 3D & Dual-Voxel Assets Kit',
    keyBadge: '🟢 NO API KEYS NEEDED AT ALL',
    bullets: [
      'Requires ONLY your OMNIhub Account + Stripe Checkout — zero M-City or Gemini keys!',
      'Full Voxelized (Nyx) + Shade-Voxel (Oni) + 3D .GLB/.STL Asset Manifest Kit',
      'Ready for physical 3D print & NFC hardware pairing on PLG OMNIshop'
    ],
    needsMcityKey: false,
    needsByokGemini: false
  },
  {
    sku: 'widget_starter',
    badge: 'TIER 2 // SELF-HOSTED WIDGET',
    priceDisplay: '$49',
    accentCls: 'border-cyan-300 bg-cyan-950/35',
    title: 'Mod-to-Widget Kit + Scoped Relay API Key',
    keyBadge: '🔵 PROVIDE M-CITY KEY WHEN ACTIVATING LIVE AGENT SYNC',
    bullets: [
      'No key needed to buy! Turns your Mod Package into an embeddable self-hosted widget',
      'Mints an AES-256-GCM encrypted ddw_live_... Co-Op & HoloWorld Relay API Key upon Stripe settlement',
      'Provide your M-City Agent ID / Room Key (now or post-purchase) to stream live agent telemetry'
    ],
    needsMcityKey: true,
    needsByokGemini: false
  },
  {
    sku: 'full_popout_opensource',
    badge: 'TIER 3 // FULL OPEN-SOURCE POP-OUT ★',
    priceDisplay: '$99',
    accentCls: 'border-amber-300 bg-purple-950/45',
    title: 'Full Pop-Out Open-Source Holomap + BYOK Gemini Controller',
    keyBadge: '🟣 PLUG IN M-CITY KEY + YOUR OWN GEMINI KEY (GUIDED BY SKILL PACK)',
    bullets: [
      'No key needed to buy! Run the full open-source Holomap pop-out & Gemini Controller on your host',
      'Stays live-connected to your OMNIhub Co-Ops & HoloWorld Rewards',
      'Unlocks the Skill-Laden Self-Setup Package (BYOK_GEMINI_API_SETUP_SKILL.md) upon Stripe payment!'
    ],
    needsMcityKey: true,
    needsByokGemini: true
  }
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
  initialTab = 'builder',
  authUser,
  onClose,
  onCreateOmnihubAccountOnly,
  onLoginAndActivateKey,
  onOpenFullGroundZero
}) {
  const [stepTab, setStepTab] = useState(initialTab || 'builder');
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

  // Stripe DigiDrop Shop & Key Transaction Vault State
  const [shopPackages, setShopPackages] = useState(SHOP_PACKAGES_DEFAULT);
  const [stripeArmed, setStripeArmed] = useState(true);
  const [selectedTier, setSelectedTier] = useState('full_popout_opensource');
  const [contactEmail, setContactEmail] = useState('');
  const [selfHostDomain, setSelfHostDomain] = useState('');
  const [optionalMcityAgentId, setOptionalMcityAgentId] = useState('');
  const [myOrders, setMyOrders] = useState([]);
  const [unlockedKeyBundle, setUnlockedKeyBundle] = useState(null);
  const [copiedWhich, setCopiedWhich] = useState('');

  const portraitInputRef = useRef(null);
  const model3dInputRef = useRef(null);

  const isFounder = Boolean(
    authUser?.email &&
    ['plgprintco@gmail.com', 'okronny@plgomni.com'].includes(String(authUser.email).toLowerCase())
  );

  useEffect(() => {
    if (initialTab) setStepTab(initialTab);
  }, [initialTab, open]);

  // Fetch authoritative server catalog prices + Stripe status
  useEffect(() => {
    if (!open) return;
    fetch('/api/digidrop/catalog')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) {
          setStripeArmed(Boolean(d.stripeCheckoutArmed));
          if (Array.isArray(d.packages)) {
            setShopPackages((prev) =>
              prev.map((p) => {
                const match = d.packages.find((sp) => sp.sku === p.sku);
                return match ? { ...p, priceDisplay: match.priceDisplay } : p;
              })
            );
          }
        }
      })
      .catch(() => {});
  }, [open]);

  const loadMyPaidOrders = useCallback(async () => {
    if (!authUser || typeof authUser.getIdToken !== 'function') return;
    try {
      const tok = await authUser.getIdToken();
      const r = await fetch('/api/digidrop/my-orders', {
        headers: { Authorization: 'Bearer ' + tok }
      });
      const d = await r.json();
      if (d?.ok) setMyOrders(d.orders || []);
    } catch {}
  }, [authUser]);

  useEffect(() => {
    if (open && authUser) loadMyPaidOrders();
  }, [open, authUser, loadMyPaidOrders]);

  // Auto-verify returning Stripe Checkout session (?stripe_success=1&order_id=...&session_id=...)
  useEffect(() => {
    if (!open || !authUser || typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('stripe_success') === '1' && sp.get('order_id') && sp.get('session_id')) {
      setStepTab('digidrop_store');
      const oid = sp.get('order_id');
      const sid = sp.get('session_id');
      (async () => {
        setBusy(true);
        try {
          const tok = await authUser.getIdToken();
          const r = await fetch('/api/digidrop/verify-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
            body: JSON.stringify({ orderId: oid, sessionId: sid })
          });
          const d = await r.json();
          if (d?.ok) {
            setToast(`🎉 Stripe Payment Verified for ${oid}! Click "Reveal Key & Download Pack" in your vault on the right.`);
            window.history.replaceState({}, '', '/digidrop-shop');
            await loadMyPaidOrders();
          }
        } catch {} finally {
          setBusy(false);
        }
      })();
    }
  }, [open, authUser, loadMyPaidOrders]);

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
  const shopShareLink = `${window.location.origin}/digidrop-shop`;

  const copyLink = (kind, url) => {
    navigator.clipboard?.writeText(url);
    setCopiedWhich(kind);
    setTimeout(() => setCopiedWhich(''), 2200);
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

  const handle3dFileSelect = async (file) => {
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toUpperCase();
    if (!['GLB', 'GLTF', 'STL', 'OBJ', 'FBX'].includes(ext)) {
      setErrMsg('Drop a .GLB, .GLTF, .STL, .OBJ, or .FBX 3D model file.');
      return;
    }
    const sizeKB = Math.max(1, Math.round(file.size / 1024));
    let estimatedTriangles = Math.max(120, Math.round(sizeKB * 18));
    if (ext === 'STL' && file.size > 84) {
      try {
        const buf = await file.slice(80, 84).arrayBuffer();
        const tri = new DataView(buf).getUint32(0, true);
        if (tri > 0 && tri < 20000000) estimatedTriangles = tri;
      } catch {}
    }
    setStaged3dModel({
      fileName: file.name,
      format: ext,
      sizeKB,
      estimatedTriangles
    });
    setErrMsg('');
    setToast(`🧊 Staged 3D Asset "${file.name}" (${ext} • ${sizeKB.toLocaleString()} KB)!`);
  };

  const handleRunZeroLoginOperation = async (isReroll = false) => {
    const nextTry = isReroll ? Math.min(3, attemptNum + 1) : 1;
    if (isReroll && attemptNum >= 3) {
      setErrMsg('Max 3 free Splash rerolls used — Activate your Account or visit the DigiDrop Shop!');
      return;
    }
    setBusy(true);
    setErrMsg('');
    try {
      const tok = authUser && typeof authUser.getIdToken === 'function' ? await authUser.getIdToken().catch(() => '') : '';
      const r = await fetch('/api/digidrop/guest-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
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
        localStorage.setItem(GUEST_DRAFT_STORAGE_KEY, JSON.stringify({ handle, agentCallsign, trackId, currentGoal, futureVision, staged3dModel, previewData: d.preview }));
      } catch {}
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  // Launch Official Stripe Checkout Session (Requires ONLY OMNIhub Google Account!)
  const handleLaunchStripeCheckout = async () => {
    setErrMsg('');
    if (!authUser) {
      if (onCreateOmnihubAccountOnly) await onCreateOmnihubAccountOnly();
      return;
    }
    setBusy(true);
    try {
      const tok = await authUser.getIdToken();
      const r = await fetch('/api/digidrop/checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify({
          packageTier: selectedTier,
          handle: handle || authUser.displayName || '@HoloBuilder',
          contactEmail: contactEmail || authUser.email || '',
          agentCallsign: agentCallsign || previewData?.agentCallsign || 'Wonka_Vanguard',
          selfHostDomain: selfHostDomain || 'https://my-holomap-node.app',
          mcityAgentId: optionalMcityAgentId,
          modPreview: previewData || { staged3dModel }
        })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d?.error || 'Stripe Checkout session failed');
      if (d.checkoutUrl) {
        window.location.href = d.checkoutUrl;
      }
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleKeyVaultTransaction = async (orderId, action = 'reveal') => {
    if (!authUser) return;
    setBusy(true);
    setErrMsg('');
    try {
      const tok = await authUser.getIdToken();
      const r = await fetch('/api/digidrop/reveal-or-rotate-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify({ orderId, action })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d?.error || 'Key transaction failed');
      setUnlockedKeyBundle(d);
      await loadMyPaidOrders();
      setToast(action === 'rotate' ? `🔄 Rotated AES-256-GCM Relay Key for ${orderId}!` : `🔓 Decrypted Key & BYOK Skill Pack for ${orderId}!`);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const downloadSkillLadenPack = (bundle) => {
    if (!bundle?.skillKit) return;
    const k = bundle.skillKit;
    const slug = String(bundle.orderId || 'digidrop').toLowerCase();
    downloadText(`${slug}_BYOK_GEMINI_API_SETUP_SKILL.md`, k.byokGeminiSkillMd);
    setTimeout(() => downloadText(`${slug}_HOLOMAP_SELFHOST_INSTALLER_SKILL.md`, k.selfHostInstallerSkillMd), 180);
    setTimeout(() => downloadText(`${slug}_digidrop.config.json`, k.widgetConfigJson, 'application/json;charset=utf-8'), 360);
  };

  const activeShopPkg = shopPackages.find((p) => p.sku === selectedTier) || shopPackages[2];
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
        {/* TOP MASTHEAD */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-amber-400/40 bg-gradient-to-r from-[#240d3d] via-[#101c38] to-[#2b1706] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-fuchsia-600 via-purple-700 to-amber-500 flex items-center justify-center text-2xl shadow-[0_0_24px_rgba(251,191,36,0.45)]">
              {stepTab === 'super_admin_pin' ? '🔐' : stepTab === 'digidrop_store' ? '🛍️' : '🎩'}
            </div>
            <div>
              <span className="rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-fuchsia-400 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-slate-950">
                {stepTab === 'super_admin_pin'
                  ? '🔐 DIGIDROP SUPER ADMIN // PIN-LOCKED STRIPE & KEY TRANSACTION VAULT'
                  : stepTab === 'digidrop_store'
                    ? '💳 STRIPE CHECKOUT // ACCOUNT-ONLY SHOPPING • APEX AES-256-GCM KEY VAULT'
                    : '🎫 DIGIWONKA GOLDEN TICKET // ZERO-LOGIN HOLOCITY SPLASH'}
              </span>
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-white mt-1">
                PLG OMNIcorp <span className="text-amber-300">DigiDrop Shop</span> &amp; <span className="text-cyan-300">HoloCity Splash</span>
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => copyLink('splash', splashShareLink)}
              className="rounded-xl border border-cyan-300/80 bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-black text-cyan-100 hover:bg-cyan-500/35 cursor-pointer"
            >
              {copiedWhich === 'splash' ? '✅ Copied /digidrop!' : '🔗 Splash Link (/digidrop)'}
            </button>
            <button
              type="button"
              onClick={() => copyLink('shop', shopShareLink)}
              className="rounded-xl border border-amber-300/80 bg-amber-400/20 px-2.5 py-1.5 text-[11px] font-black text-amber-100 hover:bg-amber-400/35 cursor-pointer"
            >
              {copiedWhich === 'shop' ? '✅ Copied /digidrop-shop!' : '🛍️ Shop Link (/digidrop-shop)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-600 bg-black/60 px-3 py-1.5 text-[11px] font-black text-slate-200 hover:border-rose-400 hover:text-white cursor-pointer"
            >
              Full Hub ✕
            </button>
          </div>
        </div>

        {/* NAVIGATION TABS + DEDICATED PIN-LOCKED SUPER ADMIN TAB */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-500/30 bg-black/65 px-5 py-2.5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStepTab('builder')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-black cursor-pointer transition ${
                stepTab === 'builder' ? 'border-amber-300 bg-amber-500/25 text-white' : 'border-slate-800 bg-slate-950 text-slate-400'
              }`}
            >
              🧪 1. Zero-Login Builder &amp; 3D Dropzone
            </button>
            <button
              type="button"
              onClick={() => setStepTab('deliverable_popup')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-black cursor-pointer transition ${
                stepTab === 'deliverable_popup' ? 'border-cyan-300 bg-cyan-500/25 text-white' : 'border-slate-800 bg-slate-950 text-slate-400'
              }`}
            >
              🎁 2. Visual Deliverable &amp; Voxel Blip Alert
            </button>
            <button
              type="button"
              onClick={() => setStepTab('digidrop_store')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-black cursor-pointer transition ${
                stepTab === 'digidrop_store' ? 'border-fuchsia-400 bg-gradient-to-r from-fuchsia-600/40 to-amber-500/35 text-white' : 'border-slate-800 bg-slate-950 text-slate-400'
              }`}
            >
              💳 3. DigiDrop Stripe Shop (/digidrop-shop)
            </button>
            {isFounder && (
              <button
                type="button"
                onClick={() => setStepTab('super_admin_pin')}
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-black cursor-pointer transition ${
                  stepTab === 'super_admin_pin'
                    ? 'border-amber-300 bg-gradient-to-r from-amber-500/45 to-rose-500/40 text-white shadow-[0_0_16px_rgba(251,191,36,0.4)]'
                    : 'border-amber-500/40 bg-slate-950 text-amber-200 hover:border-amber-300'
                }`}
              >
                🔐 Super Admin (PIN)
              </button>
            )}
          </div>
          <span className="text-[11px] text-emerald-300 font-bold">
            {authUser ? `✅ Account: ${authUser.email}` : '🌐 Guest Mode (No Key Needed)'}
          </span>
        </div>

        {(errMsg || toast) && stepTab !== 'super_admin_pin' && (
          <div className="px-5 pt-3 space-y-1">
            {errMsg && <div className="rounded-xl border border-rose-400/60 bg-rose-950/70 px-3.5 py-2 text-xs text-rose-100">{errMsg}</div>}
            {toast && <div className="rounded-xl border border-emerald-400/60 bg-emerald-950/70 px-3.5 py-2 text-xs text-emerald-100">{toast}</div>}
          </div>
        )}

        {/* TAB 4: DEDICATED PIN-LOCKED SUPER ADMIN VAULT */}
        {stepTab === 'super_admin_pin' && (
          <DigiDropSuperAdminVault authUser={authUser} isFounder={isFounder} />
        )}

        {/* TAB 1: ZERO-LOGIN BUILDER */}
        {stepTab === 'builder' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
            <div className="lg:col-span-6 rounded-2xl border border-purple-500/40 bg-black/60 p-4 space-y-3">
              <div className="text-xs font-black uppercase text-amber-300">
                🎩 Step A — Design Your HoloCity Operative (No Login Needed!)
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-300 mb-1">Your Handle (Discord / X)</label>
                  <input type="text" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@HoloPioneer" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Agent Callsign</label>
                  <input type="text" value={agentCallsign} onChange={(e) => setAgentCallsign(e.target.value)} placeholder="Wonka_Vanguard" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
                </div>
              </div>
              <div className="text-xs">
                <label className="block text-slate-300 mb-1">Choose Your HoloCity Sector &amp; Track</label>
                <select value={trackId} onChange={(e) => setTrackId(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white">
                  {SPLASH_TRACKS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </div>
              <div className="text-xs">
                <label className="block text-slate-300 mb-1">30-Day Agent Goal</label>
                <input type="text" value={currentGoal} onChange={(e) => setCurrentGoal(e.target.value)} placeholder="e.g., Forge elite armor & trade on Night Street" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
              </div>
              <div className="text-xs">
                <label className="block text-slate-300 mb-1">Long-Term HoloCity Future Vision</label>
                <textarea rows={2} value={futureVision} onChange={(e) => setFutureVision(e.target.value)} placeholder="e.g., Run a self-hosted 3D landmark in Sector 74..." className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-white" />
              </div>

              <div className="rounded-xl border border-cyan-500/35 bg-[#081226] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-cyan-200">🖼️ Portrait → Voxelized (Nyx) &amp; Shade-Voxel (Oni)</span>
                  <button type="button" onClick={() => portraitInputRef.current?.click()} className="rounded-lg border border-cyan-400 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-black text-cyan-100 cursor-pointer">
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

            <div className="lg:col-span-6 flex flex-col justify-between rounded-2xl border border-amber-400/45 bg-black/60 p-4 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-fuchsia-300">🧊 Step B — Drop a 3D Model Asset (.GLB / .STL / .OBJ)</span>
                  <span className="rounded bg-amber-400/20 border border-amber-300/50 px-2 py-0.5 text-[9.5px] font-black text-amber-200">QUEST-UNLOCKABLE SLOT</span>
                </div>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files?.[0]) handle3dFileSelect(e.dataTransfer.files[0]); }}
                  onClick={() => model3dInputRef.current?.click()}
                  className="rounded-2xl border-2 border-dashed border-fuchsia-400/60 bg-gradient-to-b from-purple-950/35 to-black/80 p-5 text-center cursor-pointer hover:border-amber-300 transition"
                >
                  <input ref={model3dInputRef} type="file" accept=".glb,.gltf,.stl,.obj,.fbx" onChange={(e) => handle3dFileSelect(e.target.files?.[0])} className="hidden" />
                  {!staged3dModel ? (
                    <div className="space-y-1.5">
                      <div className="text-3xl">🧊</div>
                      <div className="text-xs font-black text-white">Drag &amp; Drop Your Custom 3D Model Here (or Click)</div>
                      <p className="text-[11px] text-slate-400 max-w-md mx-auto">
                        Staged onto your Personal Mod Manifest and unlocked as your live Sector 74 Holomap asset via OMNIhub quest participation!
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="text-2xl">✅</div>
                      <div className="text-xs font-black text-emerald-300">{staged3dModel.fileName} ({staged3dModel.format})</div>
                      <div className="text-[10.5px] text-cyan-200">{staged3dModel.sizeKB.toLocaleString()} KB • ~{staged3dModel.estimatedTriangles.toLocaleString()} Tris • Quest-Gated</div>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleRunZeroLoginOperation(false)}
                className="w-full rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-fuchsia-500 to-cyan-400 py-3.5 text-sm font-black uppercase text-slate-950 shadow-[0_0_30px_rgba(251,191,36,0.45)] cursor-pointer"
              >
                {busy ? '🎩 DigiWonka Synthesizing Deliverable...' : '🎩 Launch My Visual HoloCity Deliverable Preview →'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: VISUAL DELIVERABLE POPUP + VOXEL BLIP UNLOCK ALERT + LOGIN CTA */}
        {stepTab === 'deliverable_popup' && (
          <div className="p-5 space-y-4">
            <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-950/90 via-purple-950/90 to-cyan-950/90 p-4 shadow-[0_0_32px_rgba(251,191,36,0.3)] flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-3xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-3 py-0.5 text-[10px] font-black text-slate-950">
                  🚨 DIGIWONKA HOLOMAP CHARACTER VOXEL BLIP ALERT
                </div>
                <div className="text-sm sm:text-base font-black text-white">
                  {authUser
                    ? '✅ OMNIhub Account Active! Activate Your Midnight City Key to Unlock Your Live Holomap Character Voxel Blip!'
                    : '🔒 Your Holomap Character Voxel Blip Will Unlock When You Create an OMNIhub Account & Activate Your Midnight City Key!'}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => { if (onLoginAndActivateKey) onLoginAndActivateKey(); }}
                  className="rounded-xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-400 via-cyan-300 to-amber-300 px-5 py-3 text-xs font-black uppercase text-slate-950 cursor-pointer"
                >
                  {authUser ? '🔑 Activate M-City Key & Unlock Blip →' : '🔑 Login / Create Account & Activate Key →'}
                </button>
                <button
                  type="button"
                  onClick={() => setStepTab('digidrop_store')}
                  className="rounded-xl border border-fuchsia-300 bg-fuchsia-600/35 px-4 py-3 text-xs font-black text-white cursor-pointer"
                >
                  💳 DigiDrop Stripe Shop →
                </button>
              </div>
            </div>

            {!previewData ? (
              <div className="rounded-2xl border border-dashed border-slate-700 py-14 text-center">
                <button type="button" onClick={() => setStepTab('builder')} className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 cursor-pointer">
                  ← Go to Step 1 &amp; Generate Preview
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 rounded-2xl border border-cyan-400/50 bg-[#050c1a] p-4 space-y-3">
                  <svg viewBox="0 0 740 300" className="w-full h-auto rounded-xl border border-cyan-500/25 bg-[#040915]">
                    {sortedAssets.slice(0, 3).map((lm) => (
                      <line key={lm.id} x1={blipX} y1={blipY} x2={lm.x} y2={lm.y} stroke={lm.color} strokeWidth="2" strokeDasharray="5 4" />
                    ))}
                    {sortedAssets.map((lm) => {
                      const near = nearSet.has(lm.id);
                      return (
                        <g key={lm.id} opacity={near ? 1 : 0.6}>
                          <circle cx={lm.x} cy={lm.y} r={near ? 17 : 13} fill="#071326" stroke={lm.color} strokeWidth="2" />
                          <text x={lm.x} y={lm.y + 4} textAnchor="middle" fontSize="13">{lm.glyph}</text>
                          <text x={lm.x} y={lm.y + 27} textAnchor="middle" fill="#fde047" fontSize="8.5" fontWeight="800">{lm.shortLabel}</text>
                        </g>
                      );
                    })}
                    <circle cx={blipX} cy={blipY} r="24" fill="#e879f9" fillOpacity="0.22" stroke="#fde047" strokeWidth="2" strokeDasharray="4 3" />
                    <circle cx={blipX} cy={blipY} r="7" fill="#fde047" stroke="#fff" strokeWidth="2" />
                  </svg>
                </div>

                <div className="lg:col-span-5 rounded-2xl border border-purple-400/45 bg-[#0b0d20] p-4 space-y-2.5">
                  <h3 className="text-base font-black text-white">{previewData.briefing?.missionCodename}</h3>
                  <p className="text-xs text-purple-100">{previewData.briefing?.mentorTransmission}</p>
                  <div className="space-y-2">
                    {(previewData.deliverableCardsPreview || []).map((card, i) => (
                      <div key={i} className="rounded-xl border border-slate-800 bg-black/70 p-2.5 text-xs">
                        <div className="font-black text-amber-200">{card.file}</div>
                        <div className="text-[11px] text-slate-300">{card.snippet}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: STRIPE DIGIDROP SHOP + APEX AES-256-GCM KEY TRANSACTION VAULT */}
        {stepTab === 'digidrop_store' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
            <div className="lg:col-span-7 space-y-3.5">
              <div className="rounded-2xl border border-emerald-400/60 bg-emerald-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-black text-emerald-300">
                    💳 OFFICIAL STRIPE CHECKOUT • ZERO API KEYS REQUIRED TO SHOP!
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Sign in with just your free OMNIhub Account to checkout securely via Stripe. Relay keys are minted with <strong>Apex AES-256-GCM envelope encryption</strong> only after verified payment!
                  </div>
                </div>
                {!authUser && (
                  <button
                    type="button"
                    onClick={onCreateOmnihubAccountOnly}
                    className="rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-black text-slate-950 cursor-pointer shrink-0"
                  >
                    🔑 Create / Sign In OMNIhub Account
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {shopPackages.map((pkg) => {
                  const active = selectedTier === pkg.sku;
                  return (
                    <div
                      key={pkg.sku}
                      onClick={() => setSelectedTier(pkg.sku)}
                      className={`rounded-2xl border-2 p-3.5 cursor-pointer transition flex flex-col justify-between ${
                        active ? `${pkg.accentCls} shadow-[0_0_24px_rgba(251,191,36,0.22)]` : 'border-slate-800 bg-black/60 hover:border-slate-600'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="rounded bg-amber-300 px-2 py-0.5 text-[8.5px] font-black text-slate-950">{pkg.badge}</span>
                          <span className="text-sm font-black text-emerald-300">{pkg.priceDisplay}</span>
                        </div>
                        <h3 className="text-xs font-black text-white mt-2">{pkg.title}</h3>
                        <ul className="mt-2 space-y-1 text-[10.5px] text-slate-300">
                          {pkg.bullets.map((b, idx) => <li key={idx}>• {b}</li>)}
                        </ul>
                      </div>
                      <div className="mt-3 pt-2 border-t border-white/10 text-[9.5px] font-black text-cyan-200">
                        {pkg.keyBadge}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-black/70 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-black text-amber-300">
                    ⚙️ Checkout Details: <span className="text-white">{activeShopPkg.title} ({activeShopPkg.priceDisplay})</span>
                  </span>
                  <span className="text-[10px] text-emerald-300 font-bold">🔒 TLS + AES-256-GCM</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Operative Callsign</label>
                    <input type="text" value={agentCallsign} onChange={(e) => setAgentCallsign(e.target.value)} placeholder="Wonka_Vanguard" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Stripe Receipt &amp; Vault Email</label>
                    <input type="email" value={contactEmail || authUser?.email || ''} onChange={(e) => setContactEmail(e.target.value)} placeholder="builder@domain.com" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white" />
                  </div>
                </div>

                {activeShopPkg.needsMcityKey && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-cyan-300 mb-1">Self-Hosted Origin URL (For Widget CORS)</label>
                      <input type="text" value={selfHostDomain} onChange={(e) => setSelfHostDomain(e.target.value)} placeholder="https://my-holomap-node.netlify.app" className="w-full rounded-xl border border-cyan-500/40 bg-slate-950 px-3 py-2 text-white" />
                    </div>
                    <div>
                      <label className="block text-cyan-300 mb-1">M-City Agent ID (Optional now — bind anytime)</label>
                      <input type="text" value={optionalMcityAgentId} onChange={(e) => setOptionalMcityAgentId(e.target.value)} placeholder="user-agent-..." className="w-full rounded-xl border border-cyan-500/40 bg-slate-950 px-3 py-2 text-white" />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleLaunchStripeCheckout}
                className="w-full rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-400 via-fuchsia-500 to-cyan-400 py-3.5 text-xs font-black uppercase text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.35)] cursor-pointer"
              >
                {busy
                  ? '⚡ Redirecting to Secure Stripe Checkout...'
                  : !authUser
                    ? '🔑 Sign In / Create OMNIhub Account to Pay w/ Stripe →'
                    : `💳 Proceed to Stripe Checkout — ${activeShopPkg.title} (${activeShopPkg.priceDisplay})`}
              </button>
              {!stripeArmed && isFounder && (
                <div className="text-[11px] text-amber-300">
                  👑 Founder Note: Add <code>STRIPE_SECRET_KEY</code> in <code>functions/.env</code> for live card redirects, or use your <strong>🔐 Super Admin (PIN 0808)</strong> tab right now to comp-fulfill &amp; test key rotation!
                </div>
              )}
            </div>

            {/* RIGHT PANEL: CUSTOMER APEX KEY TRANSACTION VAULT */}
            <div className="lg:col-span-5 rounded-2xl border border-emerald-400/45 bg-[#06131c] p-4 flex flex-col justify-between space-y-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-emerald-300">
                    🔐 My Apex Key Transaction Vault ({myOrders.length})
                  </span>
                  {authUser && (
                    <button type="button" onClick={loadMyPaidOrders} className="text-[11px] text-cyan-300 underline cursor-pointer">
                      ↻ Sync
                    </button>
                  )}
                </div>

                {myOrders.length === 0 ? (
                  <div className="py-10 text-center space-y-2 text-xs text-slate-300">
                    <div className="text-3xl">🛡️</div>
                    <div className="font-black text-white">Zero Unpaid Keys Stored in Plaintext</div>
                    <p className="text-[11px] text-slate-400">
                      As soon as Stripe confirms payment, your AES-256-GCM encrypted relay key and <code>BYOK_GEMINI_API_SETUP_SKILL.md</code> bundle unlock here for one-click decryption or key rotation.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {myOrders.map((ord) => (
                      <div key={ord.orderId} className="rounded-xl border border-slate-800 bg-black/80 p-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-amber-300">{ord.orderId}</span>
                          <span className={`text-[10px] font-black ${ord.paymentStatus === 'PAID' ? 'text-emerald-300' : 'text-amber-200'}`}>
                            {ord.paymentStatus}
                          </span>
                        </div>
                        <div className="text-[11px] text-white font-bold">{ord.packageName}</div>
                        <div className="text-[10.5px] text-cyan-200">Key: <code>{ord.scopedWidgetKeyMasked}</code></div>
                        {ord.paymentStatus === 'PAID' && !ord.revoked && (
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleKeyVaultTransaction(ord.orderId, 'reveal')}
                              className="rounded-lg bg-emerald-400 px-2.5 py-1 text-[10.5px] font-black text-slate-950 cursor-pointer"
                            >
                              🔓 Reveal Key &amp; Kit
                            </button>
                            {ord.packageTier !== '3d_assets_pack' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleKeyVaultTransaction(ord.orderId, 'rotate')}
                                className="rounded-lg border border-cyan-400 bg-cyan-500/20 px-2.5 py-1 text-[10.5px] font-black text-cyan-100 cursor-pointer"
                              >
                                🔄 Rotate Key
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {unlockedKeyBundle && (
                  <div className="rounded-xl border-2 border-amber-300 bg-black/90 p-3 space-y-2">
                    <div className="text-[10.5px] font-black text-amber-300">
                      🔑 DECRYPTED RELAY KEY ({unlockedKeyBundle.orderId}):
                    </div>
                    <div className="rounded bg-slate-950 border border-cyan-500/40 p-2 text-xs font-black text-emerald-300 break-all">
                      {unlockedKeyBundle.scopedWidgetKey}
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadSkillLadenPack(unlockedKeyBundle)}
                      className="w-full rounded-lg bg-amber-400 py-2 text-xs font-black text-slate-950 cursor-pointer"
                    >
                      ⬇ Download 3-File BYOK Gemini Skill &amp; Widget Pack
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}