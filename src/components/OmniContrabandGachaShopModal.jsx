import React, { useState, useEffect, useCallback } from 'react';
import ContrabandHoloIcon, {
  ContrabandHoloMachineSvg,
  HOLO_RARITY_PALETTE,
  playGachaHoloSfx
} from './OmniContrabandHoloIcons.jsx';

async function getAuthHeaders() {
  if (typeof window !== 'undefined' && window.__OMNI_LATEST_BEARER__) {
    return { Authorization: window.__OMNI_LATEST_BEARER__ };
  }
  try {
    const token = await new Promise((resolve) => {
      const req = window.indexedDB.open('firebaseLocalStorageDb');
      req.onerror = () => resolve('');
      req.onsuccess = () => {
        try {
          const tx = req.result.transaction('firebaseLocalStorage', 'readonly');
          const all = tx.objectStore('firebaseLocalStorage').getAll();
          all.onsuccess = () => {
            for (const row of (all.result || [])) {
              const t = row?.value?.stsTokenManager?.accessToken;
              if (t && t.length > 40) { resolve('Bearer ' + t); return; }
            }
            resolve('');
          };
          all.onerror = () => resolve('');
        } catch { resolve(''); }
      };
    });
    if (token) return { Authorization: token };
  } catch {}
  return {};
}

const RARITY_STYLES = {
  MYTHIC:    { border: '#ef4444', bg: 'rgba(239,68,68,0.16)', text: '#fca5a5', glow: '0 0 24px rgba(57,255,20,0.42)' },
  LEGENDARY: { border: '#f59e0b', bg: 'rgba(245,158,11,0.16)', text: '#fde68a', glow: '0 0 20px rgba(245,158,11,0.36)' },
  EPIC:      { border: '#ec4899', bg: 'rgba(236,72,153,0.16)', text: '#f9a8d4', glow: '0 0 18px rgba(236,72,153,0.32)' },
  RARE:      { border: '#38bdf8', bg: 'rgba(56,189,248,0.15)', text: '#7dd3fc', glow: '0 0 16px rgba(56,189,248,0.28)' }
};

const INITIAL_CLIENT_CATALOG = [
  { slug: "contraband_solar_brooch", inGameName: "Contraband Solar Brooch", printTitle: "Solar Brooch 3D-Printed NFC Smuggler Medallion", rarity: "EPIC", gachaWeight: 24, recommendedBuyCrystals: 95, priceUsd: 28, shippingCostUsd: 5, inGameQty: 73, soldPhysicalCount: 0, backedAvailable: 73, printerProfile: "Anycubic Kobra 3 Max • Silk Gold + Translucent Amber (NTAG215)", availableColors: ["Silk Solar Gold", "Obsidian Crimson", "UV Uranium Green", "Cyberpunk Cyan"], description: "1:1 physical 3D-printed counterpart backed by an authentic Contraband Solar Brooch held in DigiWonka's Midnight City vault + embedded NTAG215 NFC chip.", imageUrl: "" },
  { slug: "contraband_neon_vinyl", inGameName: "Contraband Neon Vinyl", printTitle: "Contraband Neon Vinyl 3D Micro-Groove NFC Disc", rarity: "EPIC", gachaWeight: 24, recommendedBuyCrystals: 95, priceUsd: 25, shippingCostUsd: 5, inGameQty: 25, soldPhysicalCount: 0, backedAvailable: 25, printerProfile: "Anycubic Kobra X • Matte Carbon + UV Neon Magenta Relief (NTAG215)", availableColors: ["Neon Cyber Magenta", "Radioactive Lime", "Electric Cyan", "Chrome Gold"], description: "Precision micro-grooved 3D-printed contraband record disc with raised Null Cartel runic label and embedded NTAG215 NFC smart chip.", imageUrl: "" },
  { slug: "contraband_canal_pearl", inGameName: "Contraband Canal Pearl", printTitle: "Smuggler Canal Pearl Resin Orb & Tactical Cradle (NFC)", rarity: "RARE", gachaWeight: 20, recommendedBuyCrystals: 85, priceUsd: 22, shippingCostUsd: 5, inGameQty: 0, soldPhysicalCount: 0, backedAvailable: 0, printerProfile: "Anycubic Photon Resin + Kobra X Tactical Hex Cradle (NTAG215)", availableColors: ["Iridescent Pearl", "Abyssal Teal", "Blood Moon Amber"], description: "High-clarity pearlescent 3D artifact seated in a matte-black Foundation Canal hex cradle with embedded NTAG215 NFC tap trigger.", imageUrl: "" },
  { slug: "contraband_arcology_stamp", inGameName: "Contraband Arcology Stamp", printTitle: "Null Cartel Arcology Clearance Stamp & NFC Seal", rarity: "RARE", gachaWeight: 14, recommendedBuyCrystals: 90, priceUsd: 20, shippingCostUsd: 5, inGameQty: 0, soldPhysicalCount: 0, backedAvailable: 0, printerProfile: "Anycubic Kobra X • Dual-Tone Industrial Gunmetal + Crimson Seal (NTAG215)", availableColors: ["Gunmetal & Crimson", "Gold & Obsidian", "Toxic Green & Black"], description: "Tactile 3D-printed Arcology contraband clearance stamp with deep relief sigil and embedded NTAG215 chip.", imageUrl: "" },
  { slug: "contraband_cipher_deck", inGameName: "Contraband Cipher Deck", printTitle: "Shadow Cipher Cyberdeck Hinged NFC EDC Vault", rarity: "LEGENDARY", gachaWeight: 9, recommendedBuyCrystals: 145, priceUsd: 45, shippingCostUsd: 6, inGameQty: 0, soldPhysicalCount: 0, backedAvailable: 0, printerProfile: "Anycubic Kobra 3 Max • 4-Color Hinged Cyberdeck Case (NTAG215)", availableColors: ["Cipher Emerald & Black", "Doom Titanium & Green", "Stealth Matte Black"], description: "Articulated dual-latch 3D-printed Contraband Cipher Deck replica built to hold NFC OMNIcards or SD media.", imageUrl: "" },
  { slug: "contraband_drone_idol", inGameName: "Contraband Drone Idol", printTitle: "Rogue Arcology Drone Idol Articulated Desk Totem (NFC)", rarity: "LEGENDARY", gachaWeight: 5, recommendedBuyCrystals: 155, priceUsd: 42, shippingCostUsd: 6, inGameQty: 0, soldPhysicalCount: 0, backedAvailable: 0, printerProfile: "Anycubic Kobra 3 Max • Copper-Shift Metallic + Neon Core (NTAG215)", availableColors: ["Copper-Toxic Shift", "Chrome & Violet", "Battle-Damaged Brass"], description: "Multi-part 3D-printed Rogue Drone Idol totem with rotating rotor halo and NFC baseplate.", imageUrl: "" },
  { slug: "contraband_circuit_relic", inGameName: "Contraband Circuit Relic", printTitle: "Blacklight-Reactive Contraband Circuit Relic Wall Plaque (NFC)", rarity: "MYTHIC", gachaWeight: 2, recommendedBuyCrystals: 185, priceUsd: 55, shippingCostUsd: 7, inGameQty: 0, soldPhysicalCount: 0, backedAvailable: 0, printerProfile: "Anycubic Kobra 3 Max 8-Color • UV-Fluorescent Trace Relief Frame (NTAG215)", availableColors: ["UV Neon Circuit", "Gold Leaf & Obsidian"], description: "Framed multi-layer 3D circuit trace relief plaque that ignites under UV blacklight.", imageUrl: "" },
  { slug: "contraband_transit_watch", inGameName: "Contraband Transit Watch", printTitle: "1:1 Midnight Smuggler Transit Chronometer Prop + NFC Core", rarity: "MYTHIC", gachaWeight: 2, recommendedBuyCrystals: 210, priceUsd: 65, shippingCostUsd: 7, inGameQty: 0, soldPhysicalCount: 0, backedAvailable: 0, printerProfile: "Anycubic Photon Ultra-Detail Bezel + Kobra X Strap Mount (NTAG215)", availableColors: ["Midnight Gunmetal", "Chrono Gold & Crimson"], description: "Crown-jewel Mythic Gacha Jackpot: 1:1 wearable Midnight Transit Chronometer prop housing a programmable NTAG215 NFC core.", imageUrl: "" }
];
const INITIAL_CLIENT_TRACK = [
  { stage: 1, id: "smuggler_initiate", title: "Stage I: Dead-Drop Initiate", targetUnits: 10, completed: true, progressPct: 100, unlockPerk: "Unlocks Contraband Capsule Machine & 1:1 Vault Scanner" },
  { stage: 2, id: "filament_forger", title: "Stage II: Phygital Forger", targetUnits: 50, completed: true, progressPct: 100, unlockPerk: "Unlocks Custom Filament Colorizer (+$2 OMNIfy Finish) & Multi-Pull Discount" },
  { stage: 3, id: "null_cartel_fence", title: "Stage III: Null Cartel Fence", targetUnits: 100, completed: false, progressPct: 98, unlockPerk: "Unlocks Automated Trade Hall Contraband Buy-Wall & Rare Capsule Boost" },
  { stage: 4, id: "shadow_syndicate", title: "Stage IV: 1:1 Print Syndicate", targetUnits: 200, completed: false, progressPct: 49, unlockPerk: "Unlocks Mythic UV-Reactive Relic Drops & Free Shipping Code GOINGMERRY" },
  { stage: 5, id: "citadel_kingpin", title: "Stage V: Citadel Gacha Kingpin", targetUnits: 500, completed: false, progressPct: 20, unlockPerk: "Unlocks Hologram Contraband Citadel Badge on Digi Holomap + VIP Founder Capsule" }
];

function hasCustomRealPhoto(imageUrl) {
  const u = String(imageUrl || '').trim();
  return u.startsWith('http') && !u.includes('placehold.co');
}

export default function OmniContrabandGachaShopModal(props = {}) {
  const [open, setOpen] = useState(false);
  // __HARD_CLOSE_GACHA_MODAL__: Closes inner holo reveal + modal + parent App state + Escape key in one shot!
  const hardCloseGachaModal = useCallback(() => {
    setActiveCapsuleIdx(null); setOpen(false);
    if (typeof props !== "undefined") {
      props?.onClose?.();
      props?.setOpen?.(false);
    }
  }, [props]);

  useEffect(() => {
    const onOpenEvt = () => setOpen(true);
    const onCloseEvt = () => hardCloseGachaModal();
    const onEsc = (e) => { if (e.key === "Escape") hardCloseGachaModal(); };
    window.addEventListener("omni:open-contraband-gacha", onOpenEvt);
    window.addEventListener("omni:close-contraband-gacha", onCloseEvt);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("omni:open-contraband-gacha", onOpenEvt);
      window.removeEventListener("omni:close-contraband-gacha", onCloseEvt);
      window.removeEventListener("keydown", onEsc);
    };
  }, [hardCloseGachaModal]);
  const [activeTab, setActiveTab] = useState('gacha');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [sfxMuted, setSfxMuted] = useState(false);
  const [market, setMarket] = useState({
    agentName: 'DigiWonka',
    totals: { totalInGameContraband: 98, totalPhysicalSold: 0, totalBackedRemaining: 98, totalPrePrintedReady: 0, omniventureScore: 98 },
    trackStages: INITIAL_CLIENT_TRACK,
    catalog: INITIAL_CLIENT_CATALOG,
    recentOrders: [],
    buyOrders: []
  });

  // Gacha Cinema Animation State: 'idle' | 'vortex' | 'cracking' | 'revealed'
  const [animPhase, setAnimPhase] = useState('idle');
  const [cinemaOpen, setCinemaOpen] = useState(false);
  const [activeCapsuleIdx, setActiveCapsuleIdx] = useState(0);
  const [revealedCapsules, setRevealedCapsules] = useState([]);
  const [isPaidReveal, setIsPaidReveal] = useState(false);

  // Shop Cart & Checkout State
  const [cart, setCart] = useState([]);
  const [selectedColors, setSelectedColors] = useState({});
  const [couponCode, setCouponCode] = useState('');
  const [operativeAgent, setOperativeAgent] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  // Black-Market Acquisition Form
  const [buySlug, setBuySlug] = useState('contraband_solar_brooch');
  const [buyQty, setBuyQty] = useState(5);
  const [buyUnitCrystals, setBuyUnitCrystals] = useState(95);

  // Founder 3D Print Editor State
  const [editItem, setEditItem] = useState(null);

  const loadMarketState = useCallback(async () => {
    setLoading(true);
    try {
      const hdr = await getAuthHeaders();
      const r = await fetch('/api/mcity/contraband/state', { headers: hdr });
      const d = await r.json();
      if (d?.ok) setMarket(d);
    } catch (e) {
      setStatusMsg('Sync warning: ' + e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) loadMarketState();
  }, [open, loadMarketState]);

  // Runs the 3-Phase Capsule Drop -> Split Crack -> Tempest Hologram Beam Cinema!
  const triggerCapsuleRevealCinema = useCallback((capsules, paidMode = false) => {
    if (!Array.isArray(capsules) || capsules.length === 0) return;
    const topRarity = capsules[0]?.rarity || 'EPIC';
    setRevealedCapsules(capsules);
    setActiveCapsuleIdx(0);
    setIsPaidReveal(paidMode);
    setCinemaOpen(true);
    setAnimPhase('vortex');
    playGachaHoloSfx('spin', topRarity, sfxMuted);

    setTimeout(() => {
      setAnimPhase('cracking');
      playGachaHoloSfx('crack', topRarity, sfxMuted);
    }, 900);

    setTimeout(() => {
      setAnimPhase('revealed');
      playGachaHoloSfx('reveal', topRarity, sfxMuted);
    }, 1750);
  }, [sfxMuted]);

  // Handle Return from Live Stripe Purchase (`?contraband_success=true&session_id=...`)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('session_id');
    if (params.get('contraband_success') === 'true' && sid) {
      setOpen(true);
      setActiveTab('gacha');
      setCinemaOpen(true);
      setAnimPhase('vortex');
      setStatusMsg('Verifying Live Stripe payment & charging Contraband Capsule Dispenser...');
      fetch('/api/mcity/contraband/verify-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sid })
      })
        .then((r) => r.json())
        .then((d) => {
          if (d?.ok && d.order) {
            let won = Array.isArray(d.order.wonCapsules) ? d.order.wonCapsules : [];
            if (won.length === 0 && Array.isArray(d.order.items) && d.order.items.length > 0) {
              // Also fire celebratory Holo Reveal for Direct 1:1 3D Shop purchases!
              won = d.order.items
                .filter((it) => !/shipping/i.test(it.description || ''))
                .map((it) => ({
                  slug: String(it.description || '').toLowerCase().includes('vinyl')
                    ? 'contraband_neon_vinyl'
                    : String(it.description || '').toLowerCase().includes('pearl')
                    ? 'contraband_canal_pearl'
                    : String(it.description || '').toLowerCase().includes('deck')
                    ? 'contraband_cipher_deck'
                    : String(it.description || '').toLowerCase().includes('watch')
                    ? 'contraband_transit_watch'
                    : String(it.description || '').toLowerCase().includes('circuit')
                    ? 'contraband_circuit_relic'
                    : String(it.description || '').toLowerCase().includes('drone')
                    ? 'contraband_drone_idol'
                    : String(it.description || '').toLowerCase().includes('stamp')
                    ? 'contraband_arcology_stamp'
                    : 'contraband_solar_brooch',
                  rarity: 'EPIC',
                  printTitle: it.description,
                  printerProfile: 'Queued 1:1 in Chambersburg 3D Print Forge + NTAG215 NFC'
                }));
            }
            if (won.length > 0) {
              triggerCapsuleRevealCinema(won, true);
              setStatusMsg('🎉 OFFICIAL 1:1 CONTRABAND UNLOCKED! Queued in Chambersburg 3D Print Forge + receipt emailed!');
            }
            loadMarketState();
          } else {
            setCinemaOpen(false);
            setAnimPhase('idle');
            setStatusMsg('Order verification note: ' + (d?.error || 'Check email receipt.'));
          }
          window.history.replaceState({}, document.title, window.location.pathname);
        })
        .catch((err) => {
          setCinemaOpen(false);
          setAnimPhase('idle');
          setStatusMsg('Verification error: ' + err.message);
        });
    } else if (params.get('contraband_canceled') === 'true') {
      setOpen(true);
      setStatusMsg('Checkout canceled — your 1:1 Contraband reserve remains unlocked.');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [loadMarketState, triggerCapsuleRevealCinema]);

  const handleFreePreviewSpin = async () => {
    setCinemaOpen(true);
    setAnimPhase("vortex");
    setIsPaidReveal(false);
    playGachaHoloSfx("spin", "EPIC", sfxMuted);
    setStatusMsg("Spinning Contraband Gacha Drum across live 1:1 Midnight City Vault...");
    let cap = null;
    try {
      const r = await fetch("/api/mcity/contraband/free-preview-spin", {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      const ct = r.headers?.get?.("content-type") || "";
      if (r.ok && ct.includes("application/json")) {
        const d = await r.json();
        if (d?.ok && d.capsule) cap = d.capsule;
      }
    } catch {}
    if (!cap) {
      const pool = (market.catalog || INITIAL_CLIENT_CATALOG).filter((x) => x.backedAvailable > 0);
      const list = pool.length > 0 ? pool : INITIAL_CLIENT_CATALOG;
      const tot = list.reduce((s, i) => s + Math.max(1, Number(i.gachaWeight || 10)), 0);
      let roll = Math.random() * tot;
      cap = list[0];
      for (const item of list) {
        roll -= Math.max(1, Number(item.gachaWeight || 10));
        if (roll <= 0) { cap = item; break; }
      }
    }
    setRevealedCapsules([cap]);
    setActiveCapsuleIdx(0);
    setTimeout(() => {
      setAnimPhase("cracking");
      playGachaHoloSfx("crack", cap.rarity || "EPIC", sfxMuted);
    }, 760);
    setTimeout(() => {
      setAnimPhase("revealed");
      playGachaHoloSfx("reveal", cap.rarity || "EPIC", sfxMuted);
      setStatusMsg(`🎲 HOLO PREVIEW PULL: [${cap.rarity}] ${cap.printTitle}! Pull a Live Capsule ($18) to mint & ship the physical 3D NFC relic!`);
    }, 1560);
  };

  const handleStripeGachaPull = async (pullsCount) => {
    setCheckingOut(true);
    playGachaHoloSfx('spin', 'LEGENDARY', sfxMuted);
    setStatusMsg(`Opening Live Stripe Checkout for ${pullsCount}x 1:1 Contraband NFC Gacha Capsule(s)...`);
    try {
      const r = await fetch('/api/mcity/contraband/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderMode: 'gacha_pull',
          gachaPulls: pullsCount,
          fbCoupon: couponCode,
          inGameAgent: operativeAgent,
          returnOrigin: window.location.origin
        })
      });
      const d = await r.json();
      if (d?.ok && d.checkoutUrl) {
        window.location.href = d.checkoutUrl;
      } else {
        throw new Error(d?.error || 'Could not create Stripe session');
      }
    } catch (e) {
      setStatusMsg('Stripe Checkout Error: ' + e.message);
      setCheckingOut(false);
    }
  };

  const addToCart = (item) => {
    const customColor = selectedColors[item.slug] || '';
    const key = item.slug + (customColor ? '::' + customColor : '');
    setCart((prev) => {
      const existing = prev.find((x) => x.key === key);
      const totalSlugInCart = prev.filter((x) => x.slug === item.slug).reduce((s, x) => s + x.quantity, 0);
      if (totalSlugInCart + 1 > item.backedAvailable) {
        setStatusMsg(`⚠️ 1:1 Scarcity Limit: Only ${item.backedAvailable} backed unit(s) of ${item.inGameName} currently in DigiWonka's vault!`);
        return prev;
      }
      if (existing) {
        return prev.map((x) => x.key === key ? { ...x, quantity: x.quantity + 1 } : x);
      }
      return [...prev, {
        key,
        slug: item.slug,
        rarity: item.rarity,
        title: item.printTitle,
        inGameName: item.inGameName,
        priceUsd: Number(item.priceUsd || 25),
        shippingCostUsd: Number(item.shippingCostUsd || 5),
        customColor,
        inGameQty: item.inGameQty,
        imageUrl: item.imageUrl,
        quantity: 1
      }];
    });
    setCinemaOpen(false);
    setActiveTab('shop');
    setStatusMsg(`Added "${item.printTitle}"${customColor ? ' (' + customColor + ' +$2)' : ''} to Contraband Cart!`);
  };

  const handleDirectShopCheckout = async () => {
    if (cart.length === 0) return;
    setCheckingOut(true);
    setStatusMsg('Connecting to PLG Live Stripe Checkout...');
    try {
      const r = await fetch('/api/mcity/contraband/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderMode: 'direct_3d_shop',
          items: cart,
          fbCoupon: couponCode,
          inGameAgent: operativeAgent,
          returnOrigin: window.location.origin
        })
      });
      const d = await r.json();
      if (d?.ok && d.checkoutUrl) {
        window.location.href = d.checkoutUrl;
      } else {
        throw new Error(d?.error || 'Stripe session failed');
      }
    } catch (e) {
      setStatusMsg('Checkout Error: ' + e.message);
      setCheckingOut(false);
    }
  };

  const handleAcquireContraband = async (mode) => {
    setStatusMsg(mode === 'infiltration_run' ? 'Dispatching DigiWonka to Arcology Dead-Drops...' : 'Posting Contraband Buy Order on Midnight City Trade Hall...');
    try {
      const hdr = await getAuthHeaders();
      const r = await fetch('/api/mcity/contraband/acquire-ingame', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...hdr },
        body: JSON.stringify({
          mode,
          slug: buySlug,
          qty: Number(buyQty),
          unitCrystals: Number(buyUnitCrystals)
        })
      });
      const d = await r.json();
      setStatusMsg(d?.ok ? ('✅ ' + d.message) : ('❌ ' + (d?.error || 'Failed')));
      loadMarketState();
    } catch (e) {
      setStatusMsg('Error: ' + e.message);
    }
  };

  const handleSaveFounderEdit = async (e) => {
    e.preventDefault();
    if (!editItem) return;
    setStatusMsg('Saving 1:1 3D Print listing & filament specs...');
    try {
      const hdr = await getAuthHeaders();
      const r = await fetch('/api/mcity/contraband/admin-update-item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...hdr },
        body: JSON.stringify(editItem)
      });
      const d = await r.json();
      if (d?.ok) {
        setStatusMsg(`✅ Saved 3D Print SKU specs for ${editItem.slug}!`);
        setEditItem(null);
        loadMarketState();
      } else {
        setStatusMsg('❌ ' + (d?.error || 'Save failed'));
      }
    } catch (err) {
      setStatusMsg('Error: ' + err.message);
    }
  };

  const cartSubtotal = cart.reduce((sum, item) => sum + ((item.priceUsd + (item.customColor ? 2 : 0)) * item.quantity), 0);
  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const activeCap = revealedCapsules[activeCapsuleIdx] || revealedCapsules[0] || null;
  const activePal = HOLO_RARITY_PALETTE[activeCap?.rarity] || HOLO_RARITY_PALETTE.EPIC;

  return (
    <>
      <style>{`
        @keyframes omniHoloSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes omniHoloSpinRev {
          0% { transform: rotate(360deg); }
          100% { transform: rotate(0deg); }
        }
        @keyframes omniHoloFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-7px); }
        }
        @keyframes omniCapsuleShake {
          0%, 100% { transform: translate(0, 0) rotate(0deg) scale(1); }
          20% { transform: translate(-7px, 2px) rotate(-10deg) scale(1.06); }
          40% { transform: translate(8px, -3px) rotate(11deg) scale(1.09); }
          60% { transform: translate(-8px, 3px) rotate(-12deg) scale(1.12); }
          80% { transform: translate(7px, -2px) rotate(9deg) scale(1.14); }
        }
        @keyframes omniTopDomeFly {
          0% { transform: translateY(0) rotate(0deg); opacity: 1; }
          100% { transform: translateY(-76px) rotate(-24deg) scale(0.92); opacity: 0.15; }
        }
        @keyframes omniBottomBaseOpen {
          0% { transform: translateY(0); }
          100% { transform: translateY(58px) scale(1.06); }
        }
        @keyframes omniShockwaveExpand {
          0% { transform: scale(0.2); opacity: 1; }
          100% { transform: scale(2.8); opacity: 0; }
        }
        @keyframes omniHoloBeamRise {
          0% { transform: scaleY(0.05) translateY(50px); opacity: 0; }
          100% { transform: scaleY(1) translateY(0px); opacity: 1; }
        }
        @keyframes omniRelicMaterialize {
          0% { transform: scale(0.25) translateY(48px); opacity: 0; filter: brightness(2.5); }
          65% { transform: scale(1.08) translateY(-6px); opacity: 1; filter: brightness(1.3); }
          100% { transform: scale(1) translateY(0px); opacity: 1; filter: brightness(1); }
        }
      `}</style>

      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Open OMNIventure Contraband Gacha Machine & 1:1 3D-Printed Stripe Shop"
        style={{
          position: 'fixed',
          bottom: '16px',
          left: '758px',
          zIndex: 9985,
          display: open ? 'none' : 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '5px 13px',
          borderRadius: '999px',
          border: '1px solid rgba(236, 72, 153, 0.85)',
          background: 'linear-gradient(135deg, rgba(48, 8, 38, 0.95), rgba(20, 10, 36, 0.95))',
          backdropFilter: 'blur(10px)',
          color: '#fbcfe8',
          fontSize: '11px',
          fontWeight: 900,
          letterSpacing: '0.04em',
          cursor: 'pointer',
          boxShadow: '0 0 20px rgba(236, 72, 153, 0.38)'
        }}
      >
        <span>🎰</span>
        <span>CONTRABAND GACHA &amp; 3D SHOP</span>
        <span style={{ padding: '1px 6px', borderRadius: '999px', background: 'rgba(57,255,20,0.2)', color: '#39FF14', fontSize: '10px' }}>
          {market.totals?.totalBackedRemaining} 1:1
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => (setOpen(false), props?.onClose?.(), props?.setOpen?.(false))}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100175,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            padding: '18px 12px',
            background: 'rgba(3, 5, 14, 0.92)',
            backdropFilter: 'blur(16px)',
            overflowY: 'auto'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: '1180px',
              margin: 'auto 0',
              borderRadius: '20px',
              border: '1px solid rgba(236, 72, 153, 0.55)',
              background: 'linear-gradient(165deg, rgba(15, 10, 28, 0.99) 0%, rgba(5, 8, 18, 0.99) 100%)',
              boxShadow: '0 30px 100px rgba(0,0,0,0.95)',
              padding: '22px 24px',
              color: '#e2e8f0',
              overflow: 'hidden'
            }}
          >
            {/* ============================================================== */}
            {/* FULL-STAGE CAPSULE DROP, CRACK & TEMPEST HOLOGRAM REVEAL CINEMA */}
            {/* ============================================================== */}
            {cinemaOpen && (
              <div
                style={{
                  position: 'fixed',
                  inset: 0,
                  zIndex: 100250,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '18px',
                  background: 'radial-gradient(circle at center, rgba(17, 12, 38, 0.96) 0%, rgba(2, 4, 12, 0.98) 100%)',
                  backdropFilter: 'blur(18px)'
                }}
              >
                <div
                  style={{
                    width: '100%',
                    maxWidth: '640px',
                    borderRadius: '22px',
                    border: `2px solid ${activePal.primary}`,
                    background: 'linear-gradient(180deg, rgba(12, 16, 32, 0.98) 0%, rgba(4, 7, 16, 0.99) 100%)',
                    boxShadow: `0 0 70px ${activePal.bgGlow}, inset 0 0 40px rgba(0,0,0,0.8)`,
                    padding: '24px',
                    textAlign: 'center',
                    position: 'relative'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '10.5px', fontWeight: 900, letterSpacing: '0.12em', color: isPaidReveal ? '#39FF14' : '#f472b6' }}>
                      {isPaidReveal
                        ? '🏆 LIVE STRIPE 1:1 PHYGITAL CAPSULE UNLOCKED'
                        : '🎲 TEMPEST HOLO-DRUM CAPSULE SIMULATION'}
                    </span>
                    <button
                      type="button"
                      onClick={() => { setCinemaOpen(false); setAnimPhase('idle'); }}
                      style={{ padding: '4px 10px', borderRadius: '8px', border: '1px solid rgba(148,163,184,0.35)', background: 'rgba(30,41,59,0.8)', color: '#e2e8f0', fontSize: '11px', fontWeight: 800, cursor: 'pointer' }}
                    >
                      ✕ Exit Stage
                    </button>
                  </div>

                  {/* PHASE 1: VORTEX DRUM CHARGE */}
                  {animPhase === 'vortex' && (
                    <div style={{ padding: '26px 0' }}>
                      <ContrabandHoloMachineSvg spinning={true} />
                      <div style={{ marginTop: '14px', fontSize: '15px', fontWeight: 900, color: '#38bdf8', letterSpacing: '0.08em' }}>
                        CHARGING 1:1 CONTRABAND HOLO-CHAMBER...
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '4px' }}>
                        Verifying Midnight City Vault Backing ({market.agentName})
                      </div>
                    </div>
                  )}

                  {/* PHASE 2: MECHANICAL NFC CAPSULE SHAKE & CRACK-SPLIT */}
                  {animPhase === 'cracking' && (
                    <div style={{ height: '275px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                      {/* Expanding Energy Shockwave */}
                      <div
                        style={{
                          position: 'absolute',
                          width: '130px',
                          height: '130px',
                          borderRadius: '999px',
                          border: `3px solid ${activePal.primary}`,
                          boxShadow: `0 0 35px ${activePal.primary}`,
                          animation: 'omniShockwaveExpand 0.85s ease-out forwards'
                        }}
                      />
                      {/* Cracking 2-Piece SVG Gacha Capsule */}
                      <div style={{ animation: 'omniCapsuleShake 0.45s ease-in-out 1' }}>
                        <svg viewBox="0 0 180 180" width="165" height="165" style={{ overflow: 'visible' }}>
                          {/* Top Colored Capsule Dome Flying Open */}
                          <g style={{ animation: 'omniTopDomeFly 0.55s 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
                            <path d="M 38 90 A 52 52 0 0 1 142 90 Z" fill={activePal.primary} stroke="#ffffff" strokeWidth="2.5" />
                            <path d="M 54 64 A 38 38 0 0 1 112 48" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" opacity="0.6" />
                          </g>
                          {/* Flash Core Burst */}
                          <circle cx="90" cy="90" r="24" fill="#ffffff" opacity="0.9">
                            <animate attributeName="r" values="8;44;18" dur="0.75s" fill="freeze" />
                          </circle>
                          {/* Bottom Matte Obsidian NTAG215 Base Dropping Open */}
                          <g style={{ animation: 'omniBottomBaseOpen 0.55s 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
                            <path d="M 38 90 A 52 52 0 0 0 142 90 Z" fill="#0f172a" stroke={activePal.primary} strokeWidth="2.5" />
                            <rect x="72" y="84" width="36" height="12" rx="6" fill="#050811" stroke="#fff" strokeWidth="2" />
                            <circle cx="90" cy="90" r="3.5" fill={activePal.primary} />
                          </g>
                        </svg>
                      </div>
                      <div style={{ marginTop: '10px', fontSize: '14px', fontWeight: 900, color: activePal.primary, letterSpacing: '0.1em' }}>
                        ⚡ CAPSULE SEAL BREACHED — PROJECTING HOLOGRAM...
                      </div>
                    </div>
                  )}

                  {/* PHASE 3: TEMPEST VOLUMETRIC HOLOGRAM BEAM + SVG RELIC REVEAL */}
                  {animPhase === 'revealed' && activeCap && (
                    <div style={{ paddingTop: '4px' }}>
                      {/* Multi-Capsule Selector Pills (for 3x Smuggler Pack!) */}
                      {revealedCapsules.length > 1 && (
                        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '10px' }}>
                          {revealedCapsules.map((c, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setActiveCapsuleIdx(idx);
                                playGachaHoloSfx('reveal', c.rarity || 'EPIC', sfxMuted);
                              }}
                              style={{
                                padding: '5px 12px',
                                borderRadius: '999px',
                                border: activeCapsuleIdx === idx ? `1px solid ${activePal.primary}` : '1px solid #334155',
                                background: activeCapsuleIdx === idx ? 'rgba(57,255,20,0.18)' : '#090d16',
                                color: activeCapsuleIdx === idx ? '#fff' : '#94a3b8',
                                fontSize: '11px',
                                fontWeight: 900,
                                cursor: 'pointer'
                              }}
                            >
                              Capsule #{idx + 1}: [{c.rarity}]
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Hologram Projection Chamber */}
                      <div style={{ position: 'relative', height: '245px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                        {/* Volumetric Holo Cone Beam */}
                        <div
                          style={{
                            position: 'absolute',
                            bottom: '18px',
                            width: '230px',
                            height: '195px',
                            background: `linear-gradient(0deg, ${activePal.beam} 0%, rgba(56,189,248,0.06) 65%, transparent 100%)`,
                            clipPath: 'polygon(34% 100%, 66% 100%, 100% 0%, 0% 0%)',
                            transformOrigin: 'bottom center',
                            animation: 'omniHoloBeamRise 0.45s ease-out forwards',
                            pointerEvents: 'none'
                          }}
                        />

                        {/* Materialized Animated Tempest SVG Holo Icon */}
                        <div style={{ zIndex: 2, animation: 'omniRelicMaterialize 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
                          <ContrabandHoloIcon slug={activeCap.slug} rarity={activeCap.rarity} size={184} animated={true} />
                        </div>

                        {/* Open NFC Capsule Projector Base */}
                        <svg viewBox="0 0 180 42" width="160" height="36" style={{ marginTop: '-6px', zIndex: 3 }}>
                          <ellipse cx="90" cy="18" rx="54" ry="11" fill="#050811" stroke={activePal.primary} strokeWidth="2.2" />
                          <ellipse cx="90" cy="18" rx="34" ry="6" fill={activePal.primary} opacity="0.45" />
                        </svg>
                      </div>

                      {/* Rarity & Item Specs */}
                      <div style={{ marginTop: '4px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 12px',
                            borderRadius: '999px',
                            border: `1px solid ${activePal.primary}`,
                            background: activePal.bgGlow,
                            color: activePal.primary,
                            fontSize: '11px',
                            fontWeight: 900,
                            letterSpacing: '0.12em',
                            marginBottom: '6px'
                          }}
                        >
                          ★ {activePal.label} ★
                        </span>
                        <h3 style={{ margin: '2px 0 4px 0', fontSize: '20px', fontWeight: 900, color: '#ffffff' }}>
                          {activeCap.printTitle}
                        </h3>
                        <div style={{ fontSize: '11.5px', fontFamily: 'monospace', color: '#38bdf8', marginBottom: '6px' }}>
                          1:1 Vault Token: {activeCap.slug} • {activeCap.printerProfile}
                        </div>
                        {isPaidReveal && (
                          <div style={{ padding: '8px 12px', borderRadius: '10px', background: 'rgba(57,255,20,0.12)', border: '1px solid rgba(57,255,20,0.45)', color: '#bbf7d0', fontSize: '12px', fontWeight: 800, marginBottom: '12px' }}>
                            ✅ Logged to Rondu&apos;s Chambersburg 3D Print Queue + NTAG215 NFC Encoder!
                          </div>
                        )}
                      </div>

                      {/* Action Buttons Inside Reveal Cinema */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '9px', justifyContent: 'center', marginTop: '12px' }}>
                        <button
                          type="button"
                          onClick={() => triggerCapsuleRevealCinema(revealedCapsules, isPaidReveal)}
                          style={{ padding: '9px 14px', borderRadius: '10px', border: '1px solid rgba(148,163,184,0.4)', background: 'rgba(15,23,42,0.9)', color: '#e2e8f0', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
                        >
                          🎬 Replay Drop
                        </button>
                        {!isPaidReveal && (
                          <>
                            <button
                              type="button"
                              onClick={handleFreePreviewSpin}
                              style={{ padding: '9px 14px', borderRadius: '10px', border: '1px solid #f472b6', background: 'rgba(236,72,153,0.18)', color: '#fbcfe8', fontSize: '12px', fontWeight: 900, cursor: 'pointer' }}
                            >
                              🎲 Spin Preview Again
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStripeGachaPull(1)}
                              style={{ padding: '9px 16px', borderRadius: '10px', border: '1px solid #39FF14', background: '#39FF14', color: '#000', fontSize: '12px', fontWeight: 900, cursor: 'pointer' }}
                            >
                              ⚡ Pull Real 3D Capsule ($18) ▸
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const match = market.catalog.find((c) => c.slug === activeCap.slug);
                                if (match) addToCart(match);
                              }}
                              style={{ padding: '9px 14px', borderRadius: '10px', border: '1px solid #38bdf8', background: 'rgba(56,189,248,0.16)', color: '#7dd3fc', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
                            >
                              🛒 Buy This Specific Print
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* HEADER */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', borderBottom: '1px solid rgba(236,72,153,0.25)', paddingBottom: '14px', marginBottom: '14px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 900, color: '#f472b6', letterSpacing: '0.1em' }}>
                  🎰 OMNIVENTURE TRACK • PHYGITAL BLACK MARKET • POWERED BY PLG LIVE STRIPE
                </div>
                <h2 style={{ margin: '4px 0 0 0', fontSize: '24px', fontWeight: 900, color: '#fff' }}>
                  Contraband <span style={{ color: '#39FF14' }}>1:1 Gacha</span> &amp; <span style={{ color: '#f472b6' }}>3D Print Syndicate</span>
                </h2>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <div style={{ padding: '6px 12px', borderRadius: '10px', background: 'rgba(57,255,20,0.1)', border: '1px solid rgba(57,255,20,0.4)', fontSize: '11.5px', fontWeight: 800, color: '#39FF14' }}>
                  🔒 Vault Backed: {market.totals?.totalBackedRemaining} Units ({market.agentName})
                </div>
                <button
                  type="button"
                  onClick={() => setSfxMuted((m) => !m)}
                  style={{ padding: '7px 11px', borderRadius: '9px', border: '1px solid rgba(244,114,182,0.4)', background: 'rgba(48,12,40,0.5)', color: '#fbcfe8', fontSize: '11.5px', fontWeight: 800, cursor: 'pointer' }}
                >
                  {sfxMuted ? '🔇 SFX Off' : '🔊 Holo SFX'}
                </button>
                <button
                  type="button"
                  onClick={loadMarketState}
                  style={{ padding: '7px 12px', borderRadius: '9px', border: '1px solid rgba(56,189,248,0.45)', background: 'rgba(14,116,144,0.25)', color: '#7dd3fc', fontSize: '11.5px', fontWeight: 800, cursor: 'pointer' }}
                >
                  {loading ? '↻ Syncing...' : '↻ Sync Vault'}
                </button>
                <button
                  type="button"
                  onClick={() => (setOpen(false), props?.onClose?.(), props?.setOpen?.(false))}
                  style={{ padding: '7px 13px', borderRadius: '9px', border: '1px solid rgba(148,163,184,0.35)', background: 'rgba(30,41,59,0.85)', color: '#f8fafc', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
                >
                  ✕ Close
                </button>
              </div>
            </div>

            {/* TABS */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
              {[
                { id: 'gacha',   label: '🎰 Gacha Machine & OMNIventure Track' },
                { id: 'shop',    label: `🛒 1:1 3D Print Shop (${cartCount} in Cart)` },
                { id: 'acquire', label: '🕶️ Black-Market Contraband Buy-Desk' },
                { id: 'forge',   label: `🖨️ Founder 3D Print Forge (${market.recentOrders?.length || 0} Orders)` }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  style={{
                    padding: '8px 15px',
                    borderRadius: '10px',
                    border: activeTab === t.id ? '1px solid #39FF14' : '1px solid rgba(148,163,184,0.25)',
                    background: activeTab === t.id ? 'rgba(57,255,20,0.16)' : 'rgba(15,23,42,0.75)',
                    color: activeTab === t.id ? '#39FF14' : '#cbd5e1',
                    fontSize: '12px',
                    fontWeight: 900,
                    cursor: 'pointer'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {statusMsg && (
              <div style={{ marginBottom: '14px', padding: '10px 14px', borderRadius: '10px', background: 'rgba(236,72,153,0.14)', border: '1px solid rgba(236,72,153,0.45)', color: '#fbcfe8', fontSize: '12.5px', fontWeight: 700 }}>
                {statusMsg}
              </div>
            )}

            {/* TAB 1: GACHA MACHINE & OMNIVENTURE TRACK */}
            {activeTab === 'gacha' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '18px' }}>
                <div style={{ padding: '20px', borderRadius: '16px', border: '2px solid rgba(236,72,153,0.55)', background: 'radial-gradient(circle at top, rgba(88,28,135,0.38), rgba(9,13,24,0.96))', textAlign: 'center' }}>
                  <div style={{ fontSize: '11px', fontWeight: 900, color: '#f472b6', letterSpacing: '0.1em', marginBottom: '6px' }}>
                    NTAG215 NFC • 1:1 CONTRABAND-BACKED CAPSULE DRUM
                  </div>

                  {/* Animated SVG Hologram Gacha Dispenser */}
                  <div onClick={handleFreePreviewSpin} style={{ cursor: 'pointer' }} title="Click Machine to Test Spin!">
                    <ContrabandHoloMachineSvg spinning={animPhase === 'vortex'} />
                  </div>

                  <h3 style={{ margin: '6px 0 6px 0', fontSize: '20px', fontWeight: 900, color: '#fff' }}>
                    Midnight Contraband Gacha Machine
                  </h3>
                  <p style={{ fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.5, marginBottom: '14px' }}>
                    Every capsule cracks open in full <strong>Tempest Hologram Projection</strong> and dispenses a physical <strong>3D-Printed Contraband Relic + NTAG215 NFC Chip</strong> backed <strong>1:1</strong> by <strong>{market.agentName}</strong>&apos;s Midnight City vault!
                  </p>

                  <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                    <input
                      value={operativeAgent}
                      onChange={(e) => setOperativeAgent(e.target.value)}
                      placeholder="Your Midnight City Agent (optional)"
                      style={{ padding: '8px 11px', borderRadius: '8px', border: '1px solid #334155', background: '#090d16', color: '#fff', fontSize: '12px', width: '220px' }}
                    />
                    <input
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      placeholder="Promo Code (e.g. GOINGMERRY)"
                      style={{ padding: '8px 11px', borderRadius: '8px', border: '1px solid #334155', background: '#090d16', color: '#39FF14', fontSize: '12px', width: '195px' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                    <button
                      type="button"
                      disabled={checkingOut}
                      onClick={() => handleStripeGachaPull(1)}
                      style={{ padding: '12px 10px', borderRadius: '12px', border: '1px solid #39FF14', background: 'linear-gradient(135deg, rgba(57,255,20,0.22), rgba(16,185,129,0.25))', color: '#39FF14', fontWeight: 900, fontSize: '13px', cursor: 'pointer' }}
                    >
                      ⚡ PULL 1× CAPSULE — $18
                      <div style={{ fontSize: '10px', color: '#bbf7d0', fontWeight: 700 }}>Ships 1 Real 3D NFC Relic</div>
                    </button>
                    <button
                      type="button"
                      disabled={checkingOut}
                      onClick={() => handleStripeGachaPull(3)}
                      style={{ padding: '12px 10px', borderRadius: '12px', border: '1px solid #fbbf24', background: 'linear-gradient(135deg, rgba(245,158,11,0.28), rgba(236,72,153,0.28))', color: '#fde68a', fontWeight: 900, fontSize: '13px', cursor: 'pointer' }}
                    >
                      🔥 PULL 3× SMUGGLER PACK — $45
                      <div style={{ fontSize: '10px', color: '#fef3c7', fontWeight: 700 }}>Save $9 • Ships 3 Real NFC Relics</div>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleFreePreviewSpin}
                    style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid rgba(56,189,248,0.5)', background: 'rgba(14,116,144,0.25)', color: '#7dd3fc', fontSize: '12.5px', fontWeight: 900, cursor: 'pointer' }}
                  >
                    🎲 Test Capsule Drop &amp; Holo Reveal (Free Spin)
                  </button>

                  {/* Mini Last-Pulled Holo Card Summary */}
                  {revealedCapsules.length > 0 && !cinemaOpen && (
                    <div
                      onClick={() => triggerCapsuleRevealCinema(revealedCapsules, isPaidReveal)}
                      style={{ marginTop: '14px', padding: '10px 14px', borderRadius: '12px', border: '1px dashed #39FF14', background: 'rgba(2,6,23,0.9)', display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer', textAlign: 'left' }}
                    >
                      <div style={{ flexShrink: 0 }}>
                        <ContrabandHoloIcon slug={revealedCapsules[0].slug} rarity={revealedCapsules[0].rarity} size={64} animated={true} />
                      </div>
                      <div style={{ flexGrow: 1 }}>
                        <div style={{ fontSize: '10px', fontWeight: 900, color: '#39FF14' }}>
                          LAST HOLO PULL (CLICK TO REPLAY DROP 🎬)
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: 900, color: '#fff' }}>
                          [{revealedCapsules[0].rarity}] {revealedCapsules[0].printTitle}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* OMNIVENTURE TRACK + HOLO PRIZE POOL PREVIEW */}
                <div style={{ padding: '20px', borderRadius: '16px', border: '1px solid rgba(57,255,20,0.35)', background: 'rgba(10, 15, 28, 0.92)' }}>
                  <div style={{ fontSize: '11px', fontWeight: 900, color: '#39FF14', letterSpacing: '0.08em' }}>
                    🗺️ OMNIVENTURE QUESTLINE • HOLOGRAM CITADEL PROGRESSION
                  </div>
                  <h3 style={{ margin: '3px 0 8px 0', fontSize: '18px', fontWeight: 900, color: '#fff' }}>
                    Contraband Syndicate Track ({market.totals?.omniventureScore} / 500 Pts)
                  </h3>
                  <p style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '12px' }}>
                    1 Contraband acquired in Midnight City = <strong>+1 Track Pt &amp; +1 Physical Print Slot</strong>. Every 3D Print sold via Stripe = <strong>+5 Track Pts</strong>!
                  </p>

                  {/* Mini Holo Icon Showcase Strip */}
                  <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '10px', marginBottom: '12px' }}>
                    {(market.catalog || []).map((c) => (
                      <div
                        key={c.slug}
                        onClick={() => triggerCapsuleRevealCinema([c], false)}
                        title={`Preview ${c.printTitle} Holo Animation`}
                        style={{ minWidth: '76px', padding: '6px', borderRadius: '10px', background: '#060a14', border: `1px solid ${c.backedAvailable > 0 ? '#39FF14' : '#1e293b'}`, textAlign: 'center', cursor: 'pointer' }}
                      >
                        <ContrabandHoloIcon slug={c.slug} rarity={c.rarity} size={56} animated={false} />
                        <div style={{ fontSize: '9px', fontWeight: 800, color: c.backedAvailable > 0 ? '#39FF14' : '#64748b', marginTop: '3px' }}>
                          {c.backedAvailable}× 1:1
                        </div>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                    {(market.trackStages || []).map((st) => (
                      <div key={st.id} style={{ padding: '10px 12px', borderRadius: '12px', border: st.completed ? '1px solid rgba(57,255,20,0.6)' : '1px solid rgba(148,163,184,0.2)', background: st.completed ? 'rgba(57,255,20,0.08)' : 'rgba(15,23,42,0.75)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 900, color: st.completed ? '#39FF14' : '#f8fafc', marginBottom: '4px' }}>
                          <span>{st.completed ? '✅ ' : '🔒 '}{st.title}</span>
                          <span>{st.progressPct}% ({st.targetUnits} pts)</span>
                        </div>
                        <div style={{ width: '100%', height: '6px', borderRadius: '999px', background: '#1e293b', overflow: 'hidden', marginBottom: '4px' }}>
                          <div style={{ width: `${st.progressPct}%`, height: '100%', background: st.completed ? '#39FF14' : '#ec4899' }} />
                        </div>
                        <div style={{ fontSize: '10.5px', color: '#cbd5e1' }}>{st.unlockPerk}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: 1:1 3D PRINT SHOP WITH HOLO SVG ARTWORK */}
            {activeTab === 'shop' && (
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '14px 16px', borderRadius: '14px', border: '1px solid rgba(57,255,20,0.45)', background: 'rgba(6,24,14,0.85)', marginBottom: '16px' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 900, color: '#39FF14' }}>
                      🛒 Tactical Contraband Cart: {cartCount} Item(s) • Subtotal: ${cartSubtotal.toFixed(2)} USD
                    </div>
                    {cart.length > 0 && (
                      <div style={{ fontSize: '11.5px', color: '#cbd5e1', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {cart.map((c) => (
                          <span key={c.key} style={{ padding: '2px 8px', borderRadius: '6px', background: 'rgba(0,0,0,0.55)', border: '1px solid #334155' }}>
                            {c.quantity}× {c.title}{c.customColor ? ` [${c.customColor}]` : ''}{' '}
                            <button
                              type="button"
                              onClick={() => setCart((prev) => prev.filter((x) => x.key !== c.key))}
                              style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontWeight: 900 }}
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      placeholder="Coupon (GOINGMERRY)"
                      style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #334155', background: '#050811', color: '#39FF14', fontSize: '12px', width: '160px' }}
                    />
                    <button
                      type="button"
                      disabled={cart.length === 0 || checkingOut}
                      onClick={handleDirectShopCheckout}
                      style={{
                        padding: '10px 18px',
                        borderRadius: '10px',
                        border: '1px solid #39FF14',
                        background: cart.length === 0 ? 'rgba(30,41,59,0.5)' : '#39FF14',
                        color: cart.length === 0 ? '#64748b' : '#000',
                        fontWeight: 900,
                        fontSize: '13px',
                        cursor: cart.length === 0 ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {checkingOut ? 'Redirecting to Stripe...' : '💳 Checkout via Live Stripe ▸'}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: '14px', maxHeight: '58vh', overflowY: 'auto', paddingRight: '4px' }}>
                  {(market.catalog || []).map((item) => {
                    const rStyle = RARITY_STYLES[item.rarity] || RARITY_STYLES.EPIC;
                    const unlocked = item.backedAvailable > 0;
                    const showCustomImg = hasCustomRealPhoto(item.imageUrl);
                    return (
                      <div
                        key={item.slug}
                        style={{
                          borderRadius: '14px',
                          border: `1px solid ${unlocked ? rStyle.border : 'rgba(71,85,105,0.4)'}`,
                          background: 'rgba(13, 18, 32, 0.94)',
                          boxShadow: unlocked ? rStyle.glow : 'none',
                          display: 'flex',
                          flexDirection: 'column',
                          overflow: 'hidden',
                          opacity: unlocked ? 1 : 0.8
                        }}
                      >
                        <div
                          onClick={() => triggerCapsuleRevealCinema([item], false)}
                          title="Click to launch Tempest Hologram Capsule Preview!"
                          style={{ position: 'relative', height: '175px', background: 'radial-gradient(circle at center, rgba(30,27,75,0.55) 0%, #050811 100%)', borderBottom: '1px solid #1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                        >
                          {showCustomImg ? (
                            <img src={item.imageUrl} alt={item.printTitle} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <ContrabandHoloIcon slug={item.slug} rarity={item.rarity} size={146} animated={unlocked} />
                          )}
                          <span style={{ position: 'absolute', top: '8px', left: '8px', padding: '3px 8px', borderRadius: '999px', background: rStyle.bg, border: `1px solid ${rStyle.border}`, color: rStyle.text, fontSize: '10px', fontWeight: 900 }}>
                            {item.rarity}
                          </span>
                          <span style={{ position: 'absolute', top: '8px', right: '8px', padding: '3px 8px', borderRadius: '999px', background: unlocked ? 'rgba(6,28,18,0.92)' : 'rgba(30,41,59,0.92)', border: `1px solid ${unlocked ? '#39FF14' : '#64748b'}`, color: unlocked ? '#39FF14' : '#94a3b8', fontSize: '10px', fontWeight: 900 }}>
                            {unlocked ? `${item.backedAvailable} Backed 1:1` : '0 in Vault'}
                          </span>
                        </div>

                        <div style={{ padding: '13px', display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '4px' }}>
                            <div style={{ fontSize: '13.5px', fontWeight: 900, color: '#fff', lineHeight: 1.25 }}>{item.printTitle}</div>
                            <div style={{ fontSize: '16px', fontWeight: 900, color: '#39FF14' }}>${item.priceUsd}</div>
                          </div>
                          <div style={{ fontSize: '10.5px', fontFamily: 'monospace', color: '#f472b6', marginBottom: '6px' }}>
                            Backed by: {item.slug} (In Bag: {item.inGameQty} • Sold: {item.soldPhysicalCount})
                          </div>
                          <p style={{ fontSize: '11.5px', color: '#94a3b8', lineHeight: 1.45, margin: '0 0 10px 0', flexGrow: 1 }}>
                            {item.description}
                          </p>

                          <select
                            value={selectedColors[item.slug] || ''}
                            onChange={(e) => setSelectedColors((p) => ({ ...p, [item.slug]: e.target.value }))}
                            style={{ width: '100%', padding: '6px 8px', borderRadius: '8px', border: '1px solid #334155', background: '#070b14', color: '#e2e8f0', fontSize: '11px', marginBottom: '8px' }}
                          >
                            <option value="">Standard Vault Colorway ($0)</option>
                            {(item.availableColors || []).map((col) => (
                              <option key={col} value={col}>Custom Filament: {col} (+$2)</option>
                            ))}
                          </select>

                          {unlocked ? (
                            <button
                              type="button"
                              onClick={() => addToCart(item)}
                              style={{ width: '100%', padding: '9px', borderRadius: '9px', border: '1px solid #39FF14', background: 'rgba(57,255,20,0.14)', color: '#39FF14', fontWeight: 900, fontSize: '12px', cursor: 'pointer' }}
                            >
                              + Add 1:1 3D Print to Cart
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setBuySlug(item.slug);
                                setBuyUnitCrystals(item.recommendedBuyCrystals || 110);
                                setActiveTab('acquire');
                              }}
                              style={{ width: '100%', padding: '9px', borderRadius: '9px', border: '1px solid #f59e0b', background: 'rgba(245,158,11,0.14)', color: '#fde68a', fontWeight: 800, fontSize: '11.5px', cursor: 'pointer' }}
                            >
                              🕶️ Acquire in Midnight City to Unlock ▸
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: BLACK-MARKET CONTRABAND BUY-DESK */}
            {activeTab === 'acquire' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '18px' }}>
                <div style={{ padding: '18px', borderRadius: '14px', border: '1px solid rgba(245,158,11,0.45)', background: 'rgba(15, 18, 30, 0.92)' }}>
                  <div style={{ fontSize: '11px', fontWeight: 900, color: '#fbbf24', letterSpacing: '0.08em' }}>
                    🕶️ AUTOMATED TRADE HALL CONTRABAND BUYER
                  </div>
                  <h3 style={{ margin: '4px 0 8px 0', fontSize: '18px', fontWeight: 900, color: '#fff' }}>
                    Buy Contraband in Midnight City → Unlock 1:1 3D Prints
                  </h3>
                  <div style={{ margin: '10px 0' }}>
                    <ContrabandHoloIcon
                      slug={buySlug}
                      rarity={(market.catalog.find((c) => c.slug === buySlug)?.rarity) || 'EPIC'}
                      size={110}
                      animated={true}
                    />
                  </div>

                  <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '4px' }}>Target Contraband Item</label>
                  <select
                    value={buySlug}
                    onChange={(e) => {
                      const s = e.target.value;
                      setBuySlug(s);
                      const found = market.catalog.find((c) => c.slug === s);
                      if (found?.recommendedBuyCrystals) setBuyUnitCrystals(found.recommendedBuyCrystals);
                    }}
                    style={{ width: '100%', padding: '9px', borderRadius: '8px', border: '1px solid #334155', background: '#070b14', color: '#fff', fontSize: '12.5px', marginBottom: '10px' }}
                  >
                    {(market.catalog || []).map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.inGameName} ({c.slug}) — Currently {c.inGameQty} in Bag
                      </option>
                    ))}
                  </select>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '4px' }}>Quantity to Buy</label>
                      <input type="number" min="1" max="100" value={buyQty} onChange={(e) => setBuyQty(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #334155', background: '#070b14', color: '#fff', fontSize: '12.5px' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '4px' }}>Crystal Bid / Unit</label>
                      <input type="number" min="1" value={buyUnitCrystals} onChange={(e) => setBuyUnitCrystals(e.target.value)} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #334155', background: '#070b14', color: '#39FF14', fontSize: '12.5px' }} />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                    <button
                      type="button"
                      onClick={() => handleAcquireContraband('buy_order')}
                      style={{ padding: '11px', borderRadius: '10px', border: '1px solid #39FF14', background: 'rgba(57,255,20,0.16)', color: '#39FF14', fontWeight: 900, fontSize: '12.5px', cursor: 'pointer' }}
                    >
                      💎 Post Trade Hall Buy Order ({Number(buyQty) * Number(buyUnitCrystals)} Crystals → {buyQty}× {buySlug})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAcquireContraband('infiltration_run')}
                      style={{ padding: '10px', borderRadius: '10px', border: '1px solid #c084fc', background: 'rgba(192,132,252,0.16)', color: '#e9d5ff', fontWeight: 800, fontSize: '12px', cursor: 'pointer' }}
                    >
                      🕵️ Dispatch {market.agentName} to Arcology (34,18) Infiltration Run
                    </button>
                  </div>
                </div>

                <div style={{ padding: '18px', borderRadius: '14px', border: '1px solid rgba(148,163,184,0.25)', background: 'rgba(10, 15, 28, 0.92)' }}>
                  <h3 style={{ margin: '0 0 10px 0', fontSize: '16px', fontWeight: 900, color: '#fff' }}>
                    Recent Contraband Buy Orders &amp; Runs
                  </h3>
                  {(market.buyOrders || []).length === 0 ? (
                    <p style={{ fontSize: '12px', color: '#64748b' }}>No Contraband buy orders logged yet — your existing 73× Solar Brooch &amp; 25× Neon Vinyl are already synced!</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto' }}>
                      {market.buyOrders.map((bo) => (
                        <div key={bo.id} style={{ padding: '9px 11px', borderRadius: '9px', background: '#070b14', border: '1px solid #1e293b', fontSize: '11.5px' }}>
                          <strong style={{ color: '#fde68a' }}>{bo.mode === 'infiltration_run' ? '🕵️ Infiltration Run' : '💎 Buy Order'}:</strong>{' '}
                          <span style={{ color: '#fff' }}>{bo.qty}× {bo.slug}</span>{' '}
                          <span style={{ color: '#39FF14' }}>({bo.totalCrystalOffer} Crystals)</span>
                          <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>{bo.createdAt}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: FOUNDER 3D PRINT FORGE & PAID ORDER QUEUE */}
            {activeTab === 'forge' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '18px' }}>
                <div style={{ padding: '18px', borderRadius: '14px', border: '1px solid rgba(56,189,248,0.35)', background: 'rgba(10, 16, 30, 0.94)' }}>
                  <h3 style={{ margin: '0 0 10px 0', fontSize: '17px', fontWeight: 900, color: '#7dd3fc' }}>
                    🖨️ 1:1 Contraband Print SKU Studio (Click Any Item to Edit)
                  </h3>
                  {editItem ? (
                    <form onSubmit={handleSaveFounderEdit} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ fontSize: '12px', fontWeight: 900, color: '#39FF14' }}>Editing: {editItem.slug}</div>
                      <input value={editItem.printTitle || ''} onChange={(e) => setEditItem({ ...editItem, printTitle: e.target.value })} placeholder="3D Print Product Title" style={{ padding: '8px', borderRadius: '8px', border: '1px solid #334155', background: '#050811', color: '#fff', fontSize: '12px' }} />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                        <input type="number" value={editItem.priceUsd ?? 25} onChange={(e) => setEditItem({ ...editItem, priceUsd: e.target.value })} placeholder="Price ($)" style={{ padding: '8px', borderRadius: '8px', border: '1px solid #334155', background: '#050811', color: '#39FF14', fontSize: '12px' }} />
                        <input type="number" value={editItem.shippingCostUsd ?? 5} onChange={(e) => setEditItem({ ...editItem, shippingCostUsd: e.target.value })} placeholder="Ship ($)" style={{ padding: '8px', borderRadius: '8px', border: '1px solid #334155', background: '#050811', color: '#fff', fontSize: '12px' }} />
                        <input type="number" value={editItem.prePrintedReady ?? 0} onChange={(e) => setEditItem({ ...editItem, prePrintedReady: e.target.value })} placeholder="Pre-Printed Qty" style={{ padding: '8px', borderRadius: '8px', border: '1px solid #334155', background: '#050811', color: '#fde68a', fontSize: '12px' }} />
                      </div>
                      <input value={editItem.printerProfile || ''} onChange={(e) => setEditItem({ ...editItem, printerProfile: e.target.value })} placeholder="Printer & Filament Profile (Kobra 3 Max / Kobra X / Photon)" style={{ padding: '8px', borderRadius: '8px', border: '1px solid #334155', background: '#050811', color: '#cbd5e1', fontSize: '12px' }} />
                      <input value={editItem.imageUrl || ''} onChange={(e) => setEditItem({ ...editItem, imageUrl: e.target.value })} placeholder="Optional Real Photo URL (leave empty/default to display Tempest SVG Holo Icon)" style={{ padding: '8px', borderRadius: '8px', border: '1px solid #334155', background: '#050811', color: '#7dd3fc', fontSize: '12px' }} />
                      <input value={editItem.modelUrl || ''} onChange={(e) => setEditItem({ ...editItem, modelUrl: e.target.value })} placeholder="Optional 3D Model .GLB URL (auto-emailed on purchase!)" style={{ padding: '8px', borderRadius: '8px', border: '1px solid #334155', background: '#050811', color: '#c084fc', fontSize: '12px' }} />
                      <textarea rows={2} value={editItem.description || ''} onChange={(e) => setEditItem({ ...editItem, description: e.target.value })} placeholder="Product Description" style={{ padding: '8px', borderRadius: '8px', border: '1px solid #334155', background: '#050811', color: '#fff', fontSize: '12px' }} />
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button type="submit" style={{ flex: 1, padding: '9px', borderRadius: '8px', border: '1px solid #39FF14', background: '#39FF14', color: '#000', fontWeight: 900, cursor: 'pointer' }}>Save 3D SKU</button>
                        <button type="button" onClick={() => setEditItem(null)} style={{ padding: '9px 14px', borderRadius: '8px', border: '1px solid #475569', background: '#1e293b', color: '#fff', cursor: 'pointer' }}>Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', maxHeight: '360px', overflowY: 'auto' }}>
                      {(market.catalog || []).map((c) => (
                        <div key={c.slug} onClick={() => setEditItem(c)} style={{ padding: '8px 11px', borderRadius: '9px', background: '#060a14', border: '1px solid #1e293b', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                          <div style={{ flexShrink: 0 }}>
                            <ContrabandHoloIcon slug={c.slug} rarity={c.rarity} size={44} animated={false} />
                          </div>
                          <div style={{ flexGrow: 1 }}>
                            <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#fff' }}>{c.printTitle}</div>
                            <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>In-Game: {c.inGameQty} • Sold: {c.soldPhysicalCount} • Pre-Printed: {c.prePrintedReady || 0}</div>
                          </div>
                          <span style={{ fontSize: '12px', fontWeight: 900, color: '#39FF14' }}>${c.priceUsd} ✏️</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ padding: '18px', borderRadius: '14px', border: '1px solid rgba(57,255,20,0.35)', background: 'rgba(10, 16, 30, 0.94)' }}>
                  <h3 style={{ margin: '0 0 10px 0', fontSize: '17px', fontWeight: 900, color: '#39FF14' }}>
                    📦 Paid Stripe 3D-Print &amp; Gacha Fulfillment Queue
                  </h3>
                  {(market.recentOrders || []).length === 0 ? (
                    <p style={{ fontSize: '12px', color: '#94a3b8' }}>No paid Contraband orders yet — pull a Gacha Capsule or test checkout with promo code <code>GOINGMERRY</code>!</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '9px', maxHeight: '360px', overflowY: 'auto' }}>
                      {market.recentOrders.map((ord) => (
                        <div
                          key={ord.sessionId}
                          onClick={() => ord.wonCapsules?.length && triggerCapsuleRevealCinema(ord.wonCapsules, true)}
                          style={{ padding: '10px 12px', borderRadius: '10px', background: '#060a14', border: '1px solid rgba(57,255,20,0.3)', fontSize: '11.5px', cursor: ord.wonCapsules?.length ? 'pointer' : 'default' }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, color: '#39FF14' }}>
                            <span>{ord.orderMode === 'gacha_pull' ? '🎰 GACHA PULL' : '🛒 3D SHOP'} — {ord.customerName}</span>
                            <span>${Number(ord.amountTotal || 0).toFixed(2)}</span>
                          </div>
                          {(ord.wonCapsules || []).map((wc, i) => (
                            <div key={i} style={{ color: '#fde68a', marginTop: '3px' }}>• Dispensed: [{wc.rarity}] {wc.printTitle} (Click to replay holo 🎬)</div>
                          ))}
                          <div style={{ color: '#94a3b8', fontSize: '10.5px', marginTop: '4px' }}>
                            Status: {ord.printQueueStatus} • {ord.createdAt}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}