import OmniNasdaqTradeTicker from './components/OmniNasdaqTradeTicker.jsx';
import OmniTopChefHolomapModal from './components/OmniTopChefHolomapModal.jsx';
import OmniContrabandGachaShopModal from './components/OmniContrabandGachaShopModal.jsx';
import OmniLiveAgentThreadsFeed from './components/OmniLiveAgentThreadsFeed.jsx';
import OmniNfcPreemptConfirmModal from './components/OmniNfcPreemptConfirmModal.jsx';
import OmniQtySequencerDeck from './components/OmniQtySequencerDeck.jsx';
import EventShadowPacer from './components/EventShadowPacer.jsx';
import OmniNfcAccountTelemetryPanel from './components/OmniNfcAccountTelemetryPanel.jsx';
import OmniWebNfcHardwareBridge from './components/OmniWebNfcHardwareBridge.jsx';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as firebaseSignOut, signInWithRedirect, getRedirectResult } from 'firebase/auth';
import OmniSuperAdminPage from './components/OmniSuperAdminPage';
import OmniSaasAuthAndKeyModal from './components/OmniSaasAuthAndKeyModal';
import OmniDailyGrowthReview from './components/OmniDailyGrowthReview';
import OmniAgentMultiTurnComms from './components/OmniAgentMultiTurnComms';
import OmniAgentMiniBriefPopup from './components/OmniAgentMiniBriefPopup';
import OmniSoloLevelingSkillsTab from './components/OmniSoloLevelingSkillsTab';
import OmniRoomAndWorldDeck from './components/OmniRoomAndWorldDeck';
import OmniCustomActionRepeater from './components/OmniCustomActionRepeater';
import OmniShadowPacerControl from './components/OmniShadowPacerControl';
import OmniWorldImpactHud from './components/OmniWorldImpactHud';
import OmniTandemRecruitmentHub from './components/OmniTandemRecruitmentHub';
import { McityItemIcon } from './utils/mcityItemIcons';
import AgentCommsSeoDesk from './components/AgentCommsSeoDesk';
import TempestBuilderDesk from './components/TempestBuilderDesk';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Cpu,
  ShoppingBag,
  Users,
  Radio,
  Download,
  Upload,
  ShieldCheck,
  Sparkles,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  Layers,
  Terminal,
  FileText,
  Smartphone,
  Lock,
  Wand2,
  RotateCcw,
  LogIn,
  LogOut,
  X,
  Trash2,
  ArrowUpRight,
  Send,
  Activity,
  TrendingDown
} from 'lucide-react';
import {
  DEFAULT_PRICE_ITEMS,
  RECRUIT_TRACKS,
  toItemId,
  isBridgeProtected,
  computeNetAfterFee
} from './data/omniData';
import { generateRecruitMarkdownBundle } from './utils/markdownBuilder';
import { logRecruitToFirestore,
  isFirebaseConfigured,
  OMNI_ADMIN_EMAIL,
  isAuthorizedOmniAdmin,
  subscribeToAuthChanges,
  signInOmniAdmin,
  signOutOmniAdmin,
  subscribeToRecruitRoster,
  deleteRecruitFromFirestore, signInOmniOperator } from './firebase';
import {
  enhanceRecruitPackageWithGemini,
  GEMINI_MODEL_NAME,
  hasLocalGeminiKey
} from './gemini';
import {
  checkBackendHealth,
  fetchPublicTradeOffers,
  fetchSkillMdMeta,
  fetchAgentTradeOffers,
  submitAgentTradeAction,
  sendCloudNfcTap,
  connectTradeOffersWebSocket, isSaasAccessUnlocked } from './mcityApi';
import TenantVaultBar from './components/TenantVaultBar';
import NightCasinoManager from './components/NightCasinoManager';
import WolfOfNightStreetModal from './components/WolfOfNightStreetModal.jsx';
import LuckyHashSyndicateDeck from './components/LuckyHashSyndicateDeck.jsx';
import XaoSenateAndCoopDrawer from './components/XaoSenateAndCoopDrawer.jsx';
import HolomapWidgetPopup from './components/HolomapWidgetPopup.jsx';
import OmniLoreBiblePage from './components/OmniLoreBiblePage.jsx';
import GroundZeroModFoundryModal from './components/GroundZeroModFoundryModal.jsx';
import DigiWonkaSplashAndDeliverableModal from './components/DigiWonkaSplashAndDeliverableModal.jsx';
import OmniSoulCompanionAndSauceModal from './components/OmniSoulCompanionAndSauceModal.jsx';

import MidnightGeminiConsole from './components/MidnightGeminiConsole';
function parseCsvRow(line) {
  const cols = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (ch === ',' && !quoted) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function downloadTextFile(filename, content, mime = 'text/markdown;charset=utf-8') {
  const blob = ((saasTenantState?.authUser)?.email?.toLowerCase() !== OMNI_ADMIN_EMAIL.toLowerCase() && !isSaasAccessUnlocked() ? (() => { alert('Omnicorp Access Gate: Join the Omnicorp group in Midnight City and settle Crystal dues to DigiWonka in the top Vault bar to download OMNImd files.'); throw new Error('Paywall locked'); })() : null) || new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [showContrabandGacha, setShowContrabandGacha] = React.useState(false);
  React.useEffect(() => {
    const onOpen = () => setShowContrabandGacha(true);
    const onKey = (e) => {
      if (e.altKey && (e.key === "g" || e.key === "G")) {
        e.preventDefault();
        setShowContrabandGacha((prev) => !prev);
      }
    };
    window.addEventListener("omni:open-contraband-gacha", onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("omni:open-contraband-gacha", onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  const [omniLiveAuthUser, setOmniLiveAuthUser] = React.useState(null);
  const [incomingNfcTapBanner, setIncomingNfcTapBanner] = React.useState(null);
  const [coldNfcPreemptPrompt, setColdNfcPreemptPrompt] = React.useState(null);
  const [coldNfcBusy, setColdNfcBusy] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOpenProg = () => {
      setOmniTopPage('digiwonka');
      setDigiSubSection('omnimd_vault');
    };
    window.addEventListener('omni:open-nfc-programmer', onOpenProg);
    return () => window.removeEventListener('omni:open-nfc-programmer', onOpenProg);
  }, []);
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const isTaskTrigger = params.get('nfc_trigger') === '1' || params.get('nfc_executed') === '1';
    if (!isTaskTrigger) return;
    const tagId = params.get('tag') || 'MEMECOIN-SNEK-01';
    const product = params.get('product') || 'SNEK Phygital Memecoin';
    const task = params.get('task') || 'hack_memecoin';
    const skill = params.get('skill') || 'hacking';
    const item = params.get('item') || 'meme_coin';
    const qty = params.get('qty') || '25';
    const alreadyExecuted = params.get('nfc_executed') === '1';
    setOmniTopPage('digiwonka');
    setDigiSubSection('omnimd_vault');
    setIncomingNfcTapBanner({
      tagId,
      item: product + ' -> ' + skill.toUpperCase() + ' (' + item + ')',
      qty,
      ts: new Date().toLocaleTimeString()
    });
    if (!alreadyExecuted) {
      let nfcColdTapFired = false;
      const unsubTapAuth = subscribeToAuthChanges(async (u) => {
        if (!u || nfcColdTapFired) return;
        nfcColdTapFired = true;
        let tok = "";
        try { tok = await u.getIdToken(); } catch {}
        fetch('/api/mcity/nfc-trigger-task', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
        body: JSON.stringify({ tagId, product, task, skill, item, qty: Number(qty) || 25, pinFocus: params.get('pinFocus') !== '0' })
      })
        .then((r) => r.json())
        .then((data) => {
          if (data && data.tickSummary) {
            setIncomingNfcTapBanner({
              tagId,
              item: product + ' -> ' + data.tickSummary,
              qty,
              ts: new Date().toLocaleTimeString()
            });
          }
        })
        .catch(() => {});
      });
      return () => { if (typeof unsubTapAuth === 'function') unsubTapAuth(); };
    }
  }, []);

  React.useEffect(() => {
    const unsub = subscribeToAuthChanges((u) => setOmniLiveAuthUser(u));
    return () => { if (typeof unsub === 'function') unsub(); };
  }, []);

  // Auto-route physical NFC OMNIcard / Gacha / Totem taps (?nfc=1, ?tap=..., ?nfc_item=..., ?tab=nfc)
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const nfcFlag = params.get('nfc') || params.get('tap') || params.get('nfc_item') || params.get('totem') || (params.get('tab') === 'nfc' ? '1' : '');
    if (nfcFlag) {
      const tappedItem = params.get('nfc_item') || params.get('item') || '';
      const tappedQty = params.get('qty') || '1';
      const tappedTagId = params.get('tag') || params.get('totem') || params.get('tap') || 'OMNICARD-LIVE';
      const tappedHmac = params.get('sig') || params.get('hmac') || '';
      setIncomingNfcTapBanner({
        tagId: tappedTagId,
        item: tappedItem,
        qty: tappedQty,
        sig: tappedHmac,
        ts: new Date().toLocaleTimeString()
      });
      try {
        setOmniTopPage('digiwonka');
        setDigiSubSection('omnimd_vault');
      } catch {}
    }
  }, []);

  // OMNI_ARRIVAL_IGNITION_WATCHDOG: Uses real telemetry snapshot + auth token (never scrapes bodyText or interrupts active mining!)
  useEffect(() => {
    let latestSnap = null;
    const onSnap = (ev) => { if (ev?.detail) latestSnap = ev.detail; };
    window.addEventListener('omni:live-snapshot', onSnap);
    let busy = false;
    let sawTraveling = false;
    const timer = setInterval(async () => {
      if (busy || !latestSnap || latestSnap.usingCachedBag || !latestSnap.leaseActive) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const st = String(latestSnap?.agent?.status || '').toLowerCase();
      const hasAct = Boolean(latestSnap?.agent?.activeAction || latestSnap?.activeWork || latestSnap?.agent?.isPerformingJob);
      if (st === 'traveling' || st === 'moving') {
        sawTraveling = true;
        return;
      }
      if (sawTraveling && st === 'idle' && !hasAct) {
        sawTraveling = false;
        const u = getAuth().currentUser;
        if (!u) return;
        busy = true;
        try {
          const tok = await u.getIdToken();
          await fetch('/api/mcity/arrival-ignite', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
            body: JSON.stringify({ reason: 'verified_arrival_transition' })
          });
        } catch {} finally {
          busy = false;
        }
      }
    }, 5000);
    return () => {
      window.removeEventListener('omni:live-snapshot', onSnap);
      clearInterval(timer);
    };
  }, []);

  const [omniTopPage, setOmniTopPage] = React.useState('digiwonka');
  const [digiSubSection, setDigiSubSection] = React.useState('skills_system');
  const [saasTenantState, setSaasTenantState] = React.useState(null);
  const [showKeyVaultModal, setShowKeyVaultModal] = React.useState(false);
  const isSuperAdmin = Boolean(
    (typeof user !== 'undefined' && (saasTenantState?.authUser)?.email && (saasTenantState?.authUser)?.email.toLowerCase() === 'plgprintco@gmail.com') ||
    saasTenantState?.authUser?.isSuperAdmin
  );
  const activeOperativeLabel = isSuperAdmin
    ? '🤖 DIGIWONKA'
    : '🤖 ' + String(saasTenantState?.keyVaultStatus?.agentName || (saasTenantState?.authUser)?.displayName || 'MY OPERATIVE').toUpperCase();

  const refreshSaasProfile = React.useCallback(async (u = typeof user !== 'undefined' ? user : null) => {
    if (!u || typeof u.getIdToken !== 'function') {
      setSaasTenantState(null);
      return;
    }
    try {
      const tok = await u.getIdToken();
      const r = await window.fetch('/api/saas/me', { headers: { Authorization: 'Bearer ' + tok } });
      const d = await r.json();
      if (d?.ok) {
        setSaasTenantState(d);
        const _inShopRoute = typeof window !== 'undefined' && (
          window.location.pathname.toLowerCase().includes('digidrop') ||
          new URLSearchParams(window.location.search).has('shop') ||
          new URLSearchParams(window.location.search).has('splash')
        );
        if (!_inShopRoute && !d.authUser?.isSuperAdmin && (!d.keyVaultStatus?.configured || d.profile?.status !== 'active')) {
          setShowKeyVaultModal(true);
        }
      }
    } catch {}
  }, [typeof user !== 'undefined' ? user : null]);

  React.useEffect(() => {
    const curU = typeof user !== 'undefined' ? user : null;
    if (!curU) {
      setSaasTenantState(null);
      return;
    }
    // Automatically attach verified Firebase ID token to same-origin /api/* calls for seamless multi-tenant isolation!
    const origFetch = window.__omniOrigFetch || window.fetch.bind(window);
    window.__omniOrigFetch = origFetch;
    window.fetch = async (input, init = {}) => {
      const urlStr = typeof input === 'string' ? input : input?.url || '';
      if (urlStr.startsWith('/api/') && curU && typeof curU.getIdToken === 'function') {
        const tok = await curU.getIdToken().catch(() => '');
        if (tok) {
          const mergedHeaders = new Headers(init.headers || {});
          if (!mergedHeaders.has('Authorization')) mergedHeaders.set('Authorization', 'Bearer ' + tok);
          return origFetch(input, { ...init, headers: mergedHeaders });
        }
      }
      return origFetch(input, init);
    };
    refreshSaasProfile(curU);
  }, [typeof user !== 'undefined' ? user : null, refreshSaasProfile]);

  const handleOmniGoogleSignIn = async () => {
    try {
      await signInOmniOperator();
    } catch (e) {
      alert('Google Sign-In error: ' + (e?.message || e));
    }
  };

  const handleOmniSignOut = async () => {
    try {
      await firebaseSignOut(getAuth());
      setSaasTenantState(null);
      setOmniTopPage('digiwonka');
    } catch {}
  };

  const omniWorkspaceTab =
    omniTopPage === 'tempest' ? 'tempest_desk'
    : omniTopPage === 'trade_hall' ? 'trade_bag_vault'
    : omniTopPage === 'agent_comms' ? 'tandem_loyalty'
    : omniTopPage === 'daily_review' ? 'daily_review_only'
    : omniTopPage === 'casino' ? 'casino_only'
    : omniTopPage === 'lorebible' ? 'lorebible_only'
    : digiSubSection;
  const setOmniWorkspaceTab = React.useCallback((tabId) => {
    if (tabId === 'tempest_desk') setOmniTopPage('tempest');
    else if (tabId === 'trade_bag_vault') { setOmniTopPage('trade_hall'); if (typeof setActiveTab === 'function') setActiveTab('liquidator'); }
    else if (tabId === 'tandem_loyalty') setOmniTopPage('agent_comms');
    else if (tabId === 'daily_review') setOmniTopPage('daily_review');
    else { setOmniTopPage('digiwonka'); setDigiSubSection(tabId); }
  }, []);
  const [showMiniBrief, setShowMiniBrief] = React.useState(true);
  const [activeTab, setActiveTab] = useState('liquidator');
  const [items, setItems] = useState(DEFAULT_PRICE_ITEMS);
  const [priceTier, setPriceTier] = useState('rec');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyInBag, setOnlyInBag] = useState(true);
  const [copiedId, setCopiedId] = useState('');
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  // Cloud Backend & Midnight City Connection Health
  const [backendHealth, setBackendHealth] = useState(null);
  const [agentId, setAgentId] = useState(
    import.meta.env.VITE_MCITY_AGENT_ID || 'user-agent-6rkqlez4ugh1csq'
  );
  const [agentOwnOffers, setAgentOwnOffers] = useState([]);
  const [tradeActionStatus, setTradeActionStatus] = useState('');
  const [focusedMarketEvent, setFocusedMarketEvent] = useState(null);
  const handleSwitchTradeSubTab = (nextTab) => { setActiveTab(nextTab === 'arbitrage' ? 'market' : nextTab); };
  const [tradeActionBusy, setTradeActionBusy] = useState(false);

  // Admin Auth & Slide-Over Roster Drawer State
  const [authUser, setAuthUser] = useState(null);
  const [authError, setAuthError] = useState('');
  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterItems, setRosterItems] = useState([]);
  const [rosterError, setRosterError] = useState('');
  const [rosterSearch, setRosterSearch] = useState('');

  const isAdmin = isAuthorizedOmniAdmin(authUser);

  // Live Observer Trade Hall + WebSocket State
  const [liveOffers, setLiveOffers] = useState([]);
  const [liveRevision, setLiveRevision] = useState(null);
  const [wsStatus, setWsStatus] = useState('IDLE');
  const [wsEvents, setWsEvents] = useState([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [liveFilterItem, setLiveFilterItem] = useState('');
  const [onlyArbitrageDeals, setOnlyArbitrageDeals] = useState(false);
  const wsCleanupRef = useRef(null);

  // IRL Recruit Form State
  const [recruitForm, setRecruitForm] = useState({
    handle: '',
    agentName: '',
    timezone: 'EST (UTC-5)',
    trackId: 'nfc-hardware',
    experience: 'Builder / Intermediate',
    bandwidth: '5–10 hrs/week (Core Pod)',
    hackingLvl: 21,
    infiltrationLvl: 18,
    engineeringLvl: 20,
    techStack: 'NTAG215 NFC, 3D Printing, React/Vite, Node.js',
    customGoal: ''
  });
  const [activeMdPreview, setActiveMdPreview] = useState('combinedMd');
  const [recruitSaveStatus, setRecruitSaveStatus] = useState('');

  // Gemini 4 Carbon Enhancement State
  const [aiEnhancedBundle, setAiEnhancedBundle] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // NFC Cloud Webhook & SKILL.md Sync State
  const [nfcUid, setNfcUid] = useState('04:A2:8F:92:C1:68:80');
  const [nfcAction, setNfcAction] = useState('SYNC_UPLINK_STATE');
  const [nfcSecret, setNfcSecret] = useState('');
  const [nfcLog, setNfcLog] = useState([]);
  const [skillPreview, setSkillPreview] = useState('');

  // Startup: URL Deep-Links, PWA Prompt, Firebase Auth & Cloud Function Health
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('recruit') === '1') setActiveTab('recruit');
    const trackParam = params.get('track');
    if (trackParam && RECRUIT_TRACKS.some((t) => t.id === trackParam)) {
      setRecruitForm((prev) => ({ ...prev, trackId: trackParam }));
      setActiveTab('recruit');
    }

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    checkBackendHealth()
      .then((h) => {
        setBackendHealth(h);
        if (h.defaultAgentId) setAgentId(h.defaultAgentId);
      })
      .catch(() => setBackendHealth(null));

    const unsubAuth = subscribeToAuthChanges((user) => {
      setAuthUser(user);
      if (!isAuthorizedOmniAdmin(user)) {
        setRosterOpen(false);
        setRosterItems([]);
        setAgentOwnOffers([]);
      }
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      unsubAuth();
      if (wsCleanupRef.current) wsCleanupRef.current();
    };
  }, []);

  // Real-time Firestore Recruit Roster + Live Agent Trade Slots when Admin Signs In
  useEffect(() => {
    if (!isAdmin) return undefined;
    setRosterError('');
    const unsubRoster = subscribeToRecruitRoster(
      (rows) => setRosterItems(rows),
      (err) => setRosterError(err.message || 'Failed to read omnicorp_recruits.')
    );

    if (authUser) {
      fetchAgentTradeOffers(authUser, agentId)
        .then((res) => setAgentOwnOffers(res.ownOffers || []))
        .catch(() => {});
    }

    return () => unsubRoster();
  }, [isAdmin, authUser, agentId, backendHealth]);

  // Auto-load Live Trade Hall + WebSocket Stream when opening Live Observer Tab
  useEffect(() => {
    if (activeTab === 'market' && liveOffers.length === 0 && !liveLoading) {
      handleFetchLiveTradeHall();
    }
  }, [activeTab]);

  const handleFetchLiveTradeHall = async (overrideItemSlug = null) => {
    setLiveLoading(true);
    setLiveError('');
    if (wsCleanupRef.current) {
      wsCleanupRef.current();
      wsCleanupRef.current = null;
    }

    try {
      const rawFilter = typeof overrideItemSlug === 'string' ? overrideItemSlug : liveFilterItem;
      const itemQuery = rawFilter.trim() ? toItemId(rawFilter) : '';
      const data = await fetchPublicTradeOffers(itemQuery);
      setLiveOffers(data.offers || []);
      setLiveRevision(data.revision || null);

      if (data.revision) {
        wsCleanupRef.current = connectTradeOffersWebSocket({
          revision: data.revision,
          itemId: itemQuery,
          onStatus: (st) => setWsStatus(st),
          onEvent: (msg) => {
            if (msg.type === 'opened' && msg.offer) {
              setLiveOffers((prev) => {
                const filtered = prev.filter((o) => o.offerId !== msg.offer.offerId);
                return [msg.offer, ...filtered];
              });
              setWsEvents((prev) => [
                `OPENED: ${msg.offer.giveQuantity}x ${msg.offer.giveItemId} for ${msg.offer.wantQuantity}x ${msg.offer.wantItemId}`,
                ...prev.slice(0, 7)
              ]);
            } else if (msg.type === 'removed' && msg.offerId) {
              setLiveOffers((prev) => prev.filter((o) => o.offerId !== msg.offerId));
              setWsEvents((prev) => [
                `CLOSED (${msg.reason || 'filled'}): offer ${msg.offerId.slice(0, 8)}...`,
                ...prev.slice(0, 7)
              ]);
            } else if (msg.type === 'reset') {
              handleFetchLiveTradeHall();
            }
          }
        });
      }
    } catch (err) {
      setLiveError(`Observer fetch failed: ${err.message}`);
    } finally {
      setLiveLoading(false);
    }
  };


  const handleFocusMarketOfferFromOmnidaq = React.useCallback((detail) => {
    if (!detail) return;
    setOmniTopPage('trade_hall');
    setActiveTab('market');
    setOnlyArbitrageDeals(false);
    const slug = String(detail.itemId || '').trim().toLowerCase();
    setLiveFilterItem(slug);
    setFocusedMarketEvent({ ...detail, clickedAt: Date.now() });
    handleFetchLiveTradeHall(slug);
  }, []);

  useEffect(() => {
    const onFocusEvt = (ev) => {
      if (ev?.detail) handleFocusMarketOfferFromOmnidaq(ev.detail);
    };
    window.addEventListener('omni:focus-market-offer', onFocusEvt);
    return () => window.removeEventListener('omni:focus-market-offer', onFocusEvt);
  }, [handleFocusMarketOfferFromOmnidaq]);

  useEffect(() => {
    if (!focusedMarketEvent?.offerId || activeTab !== 'market') return;
    const t = setTimeout(() => {
      const el = document.getElementById('market-offer-' + focusedMarketEvent.offerId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 320);
    return () => clearTimeout(t);
  }, [focusedMarketEvent, liveOffers.length, activeTab]);

  // Admin 1-Click Live In-Game Trade Actions
  const handleRefreshAgentSlots = async () => {
    if (!isAdmin) return;
    setTradeActionBusy(true);
    setTradeActionStatus('');
    try {
      const data = await fetchAgentTradeOffers(authUser, agentId);
      setAgentOwnOffers(Array.isArray(data?.offers) ? data.offers : (data.ownOffers || []));
      setTradeActionStatus(`Synced ${data?.ownCount ?? data?.openSlots ?? data?.ownOffers?.length ?? 0}/5 open Trade Hall slots for ${data?.agentId || agentId}.`);
    } catch (err) {
      setTradeActionStatus(`Sync note: ${err.message}`);
    } finally {
      setTradeActionBusy(false);
    }
  };

  const handlePublishLiveOffer = async (slot) => {
    if (!isAdmin) return;
    setTradeActionBusy(true);
    setTradeActionStatus('');
    try {
      await submitAgentTradeAction(authUser, {
        kind: 'offer_trade',
        agentId,
        giveItemId: slot.id,
        giveQuantity: slot.qty,
        wantItemId: 'crystal',
        wantQuantity: slot.totalAsk
      });
      setTradeActionStatus(
        `LIVE IN MIDNIGHT CITY: Listed ${slot.qty}x ${slot.name.trim()} for ${slot.totalAsk} Crystal!`
      );
      await handleRefreshAgentSlots();
    } catch (err) {
      setTradeActionStatus(`Trade post error: ${err.message}`);
    } finally {
      setTradeActionBusy(false);
    }
  };

  const handleCancelLiveOffer = async (offerId) => {
    if (!isAdmin) return;
    setTradeActionBusy(true);
    try {
      await submitAgentTradeAction(authUser, {
        kind: 'cancel_trade',
        agentId,
        offerId
      });
      setTradeActionStatus(`Cancelled offer ${offerId.slice(0, 8)}...`);
      await handleRefreshAgentSlots();
    } catch (err) {
      setTradeActionStatus(`Cancel error: ${err.message}`);
    } finally {
      setTradeActionBusy(false);
    }
  };

  const handleAcceptPublicOffer = async (offerId) => {
    if (!isAdmin) return;
    setTradeActionBusy(true);
    try {
      await submitAgentTradeAction(authUser, {
        kind: 'accept_trade',
        agentId,
        offerId
      });
      setTradeActionStatus(`Accepted Trade Hall offer ${offerId.slice(0, 8)} in-game!`);
      handleFetchLiveTradeHall();
    } catch (err) {
      setTradeActionStatus(`Accept error: ${err.message}`);
    } finally {
      setTradeActionBusy(false);
    }
  };

  const handleAdminSignIn = async () => {
    setAuthError('');
    try {
      await signInOmniAdmin();
    } catch (err) {
      setAuthError(err.message || 'Google Sign-In failed.');
    }
  };

  const handleAdminSignOut = async () => {
    await signOutOmniAdmin();
    setRosterOpen(false);
  };

  const handleLoadRecruitIntoForge = (rec) => {
    setRecruitForm({
      handle: rec.handle || '',
      agentName: rec.agentName || '',
      timezone: rec.timezone || 'EST (UTC-5)',
      trackId: rec.trackId || 'nfc-hardware',
      experience: rec.experience || 'Builder / Intermediate',
      bandwidth: rec.bandwidth || '5–10 hrs/week (Core Pod)',
      hackingLvl: Number(rec.hackingLvl) || 1,
      infiltrationLvl: Number(rec.infiltrationLvl) || 1,
      engineeringLvl: Number(rec.engineeringLvl) || 1,
      techStack: rec.techStack || '',
      customGoal: rec.customGoal || ''
    });
    setAiEnhancedBundle(null);
    setActiveTab('recruit');
    setRosterOpen(false);
    setRecruitSaveStatus(`Loaded ${rec.handle || rec.agentName} from Firestore into Forge!`);
  };

  const handleDeleteRecruit = async (id, label) => {
    if (!window.confirm(`Delete recruit intake for ${label} from Firestore?`)) return;
    try {
      await deleteRecruitFromFirestore(id);
    } catch (err) {
      setRosterError(err.message || 'Could not delete recruit document.');
    }
  };

  const handleExportRosterCsv = () => {
    const header = [
      'Timestamp',
      'Handle',
      'Agent Callsign',
      'Track',
      'Experience',
      'Bandwidth',
      'Hacking Lvl',
      'Infiltration Lvl',
      'Engineering Lvl',
      'Tech Stack',
      'Custom Goal',
      'AI Enhanced'
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = rosterItems.map((r) =>
      [
        r.createdAtIso,
        r.handle,
        r.agentName,
        r.trackLabel || r.trackId,
        r.experience,
        r.bandwidth,
        r.hackingLvl,
        r.infiltrationLvl,
        r.engineeringLvl,
        r.techStack,
        r.customGoal,
        r.aiEnhanced ? 'Yes' : 'No'
      ]
        .map(escapeCsv)
        .join(',')
    );
    downloadTextFile(
      `omnicorp_recruits_${new Date().toISOString().slice(0, 10)}.csv`,
      [header.join(','), ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const filteredRoster = useMemo(() => {
    if (!rosterSearch.trim()) return rosterItems;
    const q = rosterSearch.toLowerCase();
    return rosterItems.filter(
      (r) =>
        (r.handle && r.handle.toLowerCase().includes(q)) ||
        (r.agentName && r.agentName.toLowerCase().includes(q)) ||
        (r.trackLabel && r.trackLabel.toLowerCase().includes(q)) ||
        (r.techStack && r.techStack.toLowerCase().includes(q)) ||
        (r.customGoal && r.customGoal.toLowerCase().includes(q))
    );
  }, [rosterItems, rosterSearch]);

  const triggerPwaInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  const copyText = (key, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId(''), 2000);
  };

  const handleCsvUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = String(evt.target?.result || '');
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) return;

      const existingQtyMap = new Map(items.map((it) => [toItemId(it.name), it.qty]));
      const parsed = [];

      for (let i = 1; i < lines.length; i++) {
        const c = parseCsvRow(lines[i]);
        if (c.length < 9) continue;
        const name = c[0];
        const status = c[1] || 'Catalog';
        const category = c[2] || 'General';
        const lvl = Number(c[3]) || 1;
        const quick = Number(c[4]) || 1;
        const rec = Number(c[5]) || 1;
        const high = Number(c[6]) || 1;
        const bundleQty = Math.max(1, Number(c[8]) || 1);
        const notes = c[12] || '';
        const id = toItemId(name);
        const defaultQty = existingQtyMap.has(id)
          ? existingQtyMap.get(id)
          : status.toLowerCase().includes('in bag')
            ? bundleQty
            : 0;

        parsed.push({ name, status, qty: defaultQty, category, lvl, quick, rec, high, bundleQty, notes });
      }
      if (parsed.length > 0) setItems(parsed);
    };
    reader.readAsText(file);
  };

  const updateItemQty = (name, nextQty) => {
    const clean = Math.max(0, Number(nextQty) || 0);
    setItems((prev) =>
      prev.map((it) =>
        it.name === name
          ? { ...it, qty: clean, status: clean > 0 ? 'In Bag Now' : 'Catalog' }
          : it
      )
    );
  };

  const priceGuideMap = useMemo(() => {
    const m = new Map();
    for (const it of items) {
      m.set(toItemId(it.name), it);
    }
    return m;
  }, [items]);

  const { surplusQueue, protectedVault, topFiveSlots, totalTopFiveNet } = useMemo(() => {
    const surplus = [];
    const vault = [];
    const alreadyOpenIds = new Set(agentOwnOffers.map((o) => o.giveItemId));

    for (const item of items) {
      const id = toItemId(item.name);
      const protectedFlag = isBridgeProtected(item);
      const unitAsk = item[priceTier] || item.rec;
      const effectiveQty = item.qty > 0 ? item.qty : 0;
      const totalAsk = effectiveQty * unitAsk;
      const netCrystals = computeNetAfterFee(totalAsk);
      const effectiveFeePct =
        totalAsk > 0 ? (((totalAsk - netCrystals) / totalAsk) * 100).toFixed(2) : '0.00';

      const enriched = {
        ...item,
        id,
        protectedFlag,
        unitAsk,
        totalAsk,
        netCrystals,
        effectiveFeePct,
        alreadyListedLive: alreadyOpenIds.has(id)
      };

      if (protectedFlag) {
        if (effectiveQty > 0) vault.push(enriched);
      } else if (effectiveQty > 0 && netCrystals > 0) {
        surplus.push(enriched);
      }
    }

    surplus.sort((a, b) => b.totalAsk - a.totalAsk);
    const availableSlots = Math.max(0, 5 - agentOwnOffers.length);
    const topFive = surplus.filter((s) => !s.alreadyListedLive).slice(0, availableSlots);
    const topNet = topFive.reduce((sum, x) => sum + x.netCrystals, 0);

    return {
      surplusQueue: surplus,
      protectedVault: vault,
      topFiveSlots: topFive,
      totalTopFiveNet: topNet
    };
  }, [items, priceTier, agentOwnOffers]);

  const filteredCatalog = useMemo(() => {
    return items.filter((it) => {
      if (onlyInBag && it.qty <= 0 && !it.status.toLowerCase().includes('in bag')) return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        it.name.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        (it.notes && it.notes.toLowerCase().includes(q))
      );
    });
  }, [items, onlyInBag, searchTerm]);

  const enrichedLiveOffers = useMemo(() => {
    const mapped = liveOffers.map((o) => {
      const guideMatch = priceGuideMap.get(o.giveItemId);
      const isCrystalSale = o.wantItemId === 'crystal' && o.giveQuantity > 0;
      const impliedUnitNum = isCrystalSale ? o.wantQuantity / o.giveQuantity : null;
      const isUndervalued =
        guideMatch && impliedUnitNum !== null && impliedUnitNum <= guideMatch.quick;
      const isBridgeNeed = isBridgeProtected({ name: o.giveItemId, category: guideMatch?.category });

      return {
        ...o,
        guideMatch,
        impliedUnitNum,
        isUndervalued,
        isBridgeNeed
      };
    });

    if (onlyArbitrageDeals) {
      return mapped.filter((m) => m.isUndervalued || m.isBridgeNeed);
    }
    return mapped;
  }, [liveOffers, priceGuideMap, onlyArbitrageDeals]);

  const hostedDirectiveBlock = useMemo(() => {
    const lines = topFiveSlots.map(
      (s, i) =>
        `${i + 1}. SELL ${s.qty}x ${s.name.trim()} (\`${s.id}\`) -> Ask ${s.totalAsk} Crystal (${s.unitAsk}/unit, Net ${s.netCrystals} after 3% fee)`
    );
    return `## OMNICORP TRADE HALL LIQUIDATION DIRECTIVE (5-SLOT CAP)
Keep ALL Hacking, Cipher, Infiltration, Engineering, Etched/Pristine Relics, and Active Tools LOCKED in bag for the OMNICorp Phygital Bridge (${protectedVault.slice(0, 10).map((v) => v.name.trim()).join(', ')}...).

Post these exact top ${topFiveSlots.length} non-bridge surplus offers on the Trade Hall for Crystals:
${lines.length ? lines.join('\n') : '- All 5 slots filled or no non-bridge surplus stacks queued.'}`;
  }, [topFiveSlots, protectedVault]);

  const cliCommandsBlock = useMemo(() => {
    if (topFiveSlots.length === 0) return '# Add bag quantities > 0 to generate offer-trade CLI commands';
    return topFiveSlots
      .map((s) => `node scripts/mcity-control.mjs offer-trade ${s.id} ${s.qty} crystal ${s.totalAsk}`)
      .join('\n');
  }, [topFiveSlots]);

  const baseRecruitBundle = useMemo(() => generateRecruitMarkdownBundle(recruitForm), [recruitForm]);
  const recruitBundle = aiEnhancedBundle || baseRecruitBundle;

  const handleEnhanceWithGemini = async () => {
    setAiLoading(true);
    setAiError('');
    setRecruitSaveStatus('');
    try {
      const enhanced = await enhanceRecruitPackageWithGemini(recruitForm, baseRecruitBundle);
      setAiEnhancedBundle(enhanced);
      setActiveMdPreview('roadmapMd');
      setRecruitSaveStatus(`Tailored all 4 Markdown deliverables using ${enhanced.modelUsed}!`);
    } catch (err) {
      setAiError(err.message || 'Gemini enhancement failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleDownloadAllRecruitFiles = async () => {
    const cleanPayload = {
      ...recruitForm,
      handle: recruitForm.handle.trim() || '@AnonymousRecruit',
      agentName: recruitForm.agentName.trim() || 'OMNI_Operative',
      trackLabel: recruitBundle.track.label,
      aiEnhanced: Boolean(aiEnhancedBundle)
    };

    const prefix = toItemId(cleanPayload.agentName || cleanPayload.handle || 'omni_recruit');
    downloadTextFile(`${prefix}_SOUL.md`, recruitBundle.soulMd);
    setTimeout(() => downloadTextFile(`${prefix}_USER.md`, recruitBundle.userMd), 180);
    setTimeout(() => downloadTextFile(`${prefix}_MEMORY.md`, recruitBundle.memoryMd), 360);
    setTimeout(() => downloadTextFile(`${prefix}_GAMEPLAY_ROADMAP.md`, recruitBundle.roadmapMd), 540);

    try {
      const res = await logRecruitToFirestore(cleanPayload);
      setRecruitSaveStatus(
        res.logged
          ? `Logged recruit intake to Firestore (#${res.id.slice(0, 6)})`
          : 'Downloaded 4-file .md package locally!'
      );
    } catch (err) {
      setRecruitSaveStatus(`Downloaded 4-file .md package locally (${err.message})`);
    }
  };

  const handleTriggerCloudNfc = async () => {
    try {
      const topCandidate = topFiveSlots[0];
      const payload = {
        tagUid: nfcUid,
        command: nfcAction,
        agentId,
        ...(nfcAction === 'OFFER_SURPLUS_STACK' && topCandidate
          ? {
              offer: {
                giveItemId: topCandidate.id,
                giveQuantity: topCandidate.qty,
                wantQuantity: topCandidate.totalAsk
              }
            }
          : {})
      };
      const res = await sendCloudNfcTap(payload, nfcSecret);
      setNfcLog((prev) => [
        { ts: new Date().toLocaleTimeString(), uid: nfcUid, payload: JSON.stringify(res) },
        ...prev.slice(0, 5)
      ]);
    } catch (err) {
      setNfcLog((prev) => [
        {
          ts: new Date().toLocaleTimeString(),
          uid: nfcUid,
          payload: `LOCAL SIM (${err.message}): ${JSON.stringify({ tagUid: nfcUid, command: nfcAction, agentId })}`
        },
        ...prev.slice(0, 5)
      ]);
    }
  };

  const handleCheckSkillMd = async () => {
    try {
      const meta = await fetchSkillMdMeta();
      setSkillPreview(meta.preview || 'Connected to Midnight City SKILL.md');
    } catch (err) {
      setSkillPreview(`Could not fetch SKILL.md via /api/mcity/skill-meta (${err.message})`);
    }
  };

  const geminiReady = Boolean(backendHealth?.geminiConfigured || hasLocalGeminiKey);
  const activeModelLabel = backendHealth?.geminiModel || GEMINI_MODEL_NAME;
  const shareableRecruitLink = `${window.location.origin}/?recruit=1&track=${recruitForm.trackId}`;

  return (
    <div className="min-h-screen flex flex-col">
      {/* ==================== UNIFIED STICKY TOP BANNER NAVIGATION (ZERO DUPLICATE TABS) ==================== */}
      <style id="omni-page-visibility-styles">{
        /* Always hide legacy duplicate mid-page bars & duplicate 1-turn loyalty grader */
        '.omni-legacy-workspace-nav, .omni-legacy-subtab-bar, .omni-legacy-loyalty-desk { display: none !important; } ' +
        /* STRICT PAGE ISOLATION: Hide DigiWonka header/cockpit whenever viewing Tempest, Trade Hall, Comms, Daily Review, Casino, or Super Admin! */
        (omniTopPage !== 'digiwonka'
          ? '.omni-digi-hero-only, .omni-legacy-header-strip, .omni-digi-cockpit-shell, [data-digi-only="true"] { display: none !important; } '
          : '') +
        /* Only show Trade Hall 5-Slot / Arbitrage main block on LIVE TRADE HALL (or DIGIWONKA -> OMNImd/NFC sub-tab)! */
        (omniTopPage !== 'trade_hall' && !(omniTopPage === 'digiwonka' && (digiSubSection === 'omnimd_vault' || digiSubSection === 'bag_vault'))
          ? '.omni-trade-only-block { display: none !important; } '
          : '')
      }</style>

      {coldNfcPreemptPrompt && (
        <OmniNfcPreemptConfirmModal
          promptData={coldNfcPreemptPrompt}
          busy={coldNfcBusy}
          onCancel={() => setColdNfcPreemptPrompt(null)}
          onQueueAfterCurrent={async () => {
            setColdNfcBusy(true);
            try {
              let tok = "";
              try { tok = await ensureRecruitIdToken({ allowInteractiveFallback: false }); } catch {}
              const inc = coldNfcPreemptPrompt.incomingTask;
              const res = await fetch('/api/mcity/nfc-trigger-task', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
                body: JSON.stringify({ tagId: inc.tagId, product: inc.productName, task: inc.presetKey, skill: inc.focusSkill, item: inc.targetItem, qty: inc.repeatQty, pinFocus: true, executionMode: 'queue_after', deviceOrigin: '📱 Direct Physical NFC Tap' })
              }).then((x) => x.json());
              setColdNfcPreemptPrompt(null);
              setIncomingNfcTapBanner((prev) => prev ? { ...prev, summary: res?.tickSummary || "Queued behind active task!" } : null);
            } finally { setColdNfcBusy(false); }
          }}
          onConfirmStopAndStart={async () => {
            setColdNfcBusy(true);
            try {
              let tok = "";
              try { tok = await ensureRecruitIdToken({ allowInteractiveFallback: false }); } catch {}
              const inc = coldNfcPreemptPrompt.incomingTask;
              const res = await fetch('/api/mcity/nfc-trigger-task', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) },
                body: JSON.stringify({ tagId: inc.tagId, product: inc.productName, task: inc.presetKey, skill: inc.focusSkill, item: inc.targetItem, qty: inc.repeatQty, pinFocus: true, executionMode: 'preempt_and_resume', forcePush: true, deviceOrigin: '📱 Direct Physical NFC Tap' })
              }).then((x) => x.json());
              setColdNfcPreemptPrompt(null);
              setIncomingNfcTapBanner((prev) => prev ? { ...prev, summary: res?.tickSummary || "Stopped previous task & started NFC task (auto-resume armed)!" } : null);
            } finally { setColdNfcBusy(false); }
          }}
        />
      )}
      {incomingNfcTapBanner && (
        <div className="mx-auto max-w-[1660px] px-3 pt-2 font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-cyan-400 bg-cyan-950/90 px-4 py-2.5 text-xs text-cyan-100 shadow-[0_0_24px_rgba(34,211,238,0.35)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-cyan-300 animate-ping" />
              <strong className="text-cyan-200">📲 PHYGITAL NFC TAG DETECTED ({incomingNfcTapBanner.tagId})</strong>
              {incomingNfcTapBanner.item && (
                <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-emerald-300 font-bold">
                  Payload: {incomingNfcTapBanner.item} ×{incomingNfcTapBanner.qty}
                </span>
              )}
              <span className="text-slate-300">Routed straight to Phygital NFC Ops ({incomingNfcTapBanner.ts})</span>
            </div>
            <button
              type="button"
              onClick={() => setIncomingNfcTapBanner(null)}
              className="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/30"
            >
              Dismiss ✕
            </button>
          </div>
        </div>
      )}

      <div className="sticky top-0 z-40 border-b-2 border-cyan-500/45 bg-[#030714]/95 backdrop-blur-md shadow-[0_10px_35px_rgba(0,0,0,0.85)] font-mono">
        <div className="mx-auto max-w-[1660px] px-3 sm:px-5 py-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-lg border border-cyan-400 bg-cyan-500/20 px-2.5 py-1 text-xs font-black tracking-wider text-cyan-100 shadow-[0_0_15px_rgba(34,211,238,0.3)]">
                🏯 PLG OMNICORP • MIDNIGHT HUB
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'digiwonka', label: activeOperativeLabel, cls: 'border-cyan-400 bg-cyan-500/25 text-white shadow-[0_0_16px_rgba(34,211,238,0.35)]' },
                ...((isSuperAdmin || !(typeof user !== 'undefined' && user))
                  ? [{ id: 'tempest', label: '⚡ Autonomous Ultra Instinct Temp Fed Fulfillment', cls: 'border-rose-400 bg-gradient-to-r from-rose-600/40 to-amber-500/35 text-white shadow-[0_0_18px_rgba(244,63,94,0.45)]' }]
                  : []),
                { id: 'trade_hall', label: '💎 LIVE TRADE HALL', cls: 'border-amber-400 bg-amber-500/25 text-white shadow-[0_0_16px_rgba(245,158,11,0.35)]' },
                { id: 'agent_comms', label: '💬 AGENT COMMS & CO-OP', cls: 'border-violet-400 bg-violet-500/25 text-white shadow-[0_0_16px_rgba(167,139,250,0.35)]' },
                { id: 'daily_review', label: '📈 DAILY REVIEW', cls: 'border-emerald-400 bg-emerald-500/25 text-white shadow-[0_0_16px_rgba(16,185,129,0.35)]' },
                { id: 'casino', label: '🎰 NIGHTCASINO', cls: 'border-fuchsia-400 bg-fuchsia-500/25 text-white shadow-[0_0_16px_rgba(217,70,239,0.35)]' },
                { id: 'lorebible', label: '📖 LOREBIBLE', cls: 'border-amber-300 bg-gradient-to-r from-amber-500/35 via-purple-500/30 to-cyan-500/30 text-white shadow-[0_0_18px_rgba(251,191,36,0.4)]' },
                ...(isSuperAdmin
                  ? [{ id: 'super_admin', label: '👑 SUPER ADMIN', cls: 'border-amber-300 bg-gradient-to-r from-amber-500/40 to-rose-500/35 text-amber-50 shadow-[0_0_20px_rgba(245,158,11,0.5)]' }]
                  : [])
              ].map((pg) => (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => {
                    setOmniTopPage(pg.id);
                    if (pg.id === 'trade_hall') handleSwitchTradeSubTab('liquidator');
                  }}
                  className={
                    'rounded-xl border px-3 py-1.5 text-xs font-black transition ' +
                    (omniTopPage === pg.id
                      ? pg.cls
                      : 'border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:border-cyan-400/60 hover:text-white')
                  }
                >
                  {pg.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("omni:open-digidrop-splash", { detail: { tab: "builder" } }))}
                className="px-3 py-1.5 rounded-lg text-xs font-black tracking-wide border-2 border-amber-300 bg-gradient-to-r from-amber-500/35 via-fuchsia-500/35 to-cyan-500/35 text-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.4)] hover:brightness-115 transition-all cursor-pointer"
                title="Zero-Login DigiWonka HoloCity Splash & 3D Asset Dropzone (/digidrop)"
              >
                🎩 DIGIDROP
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("omni:open-digidrop-splash", { detail: { tab: "digidrop_store" } }))}
                className="px-3 py-1.5 rounded-lg text-xs font-black tracking-wide border border-fuchsia-300 bg-fuchsia-600/30 text-fuchsia-100 shadow-[0_0_14px_rgba(217,70,239,0.35)] hover:bg-fuchsia-500/45 transition-all cursor-pointer"
                title="Standalone DigiDrop Shop — Only OMNIhub Account needed to shop, no API key required! (/digidrop-shop)"
              >
                🛍️ DIGIDROP SHOP
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("omni:open-soul-companion"))}
                className="px-3 py-1.5 rounded-lg text-xs font-black tracking-wide border border-emerald-300 bg-gradient-to-r from-emerald-500/35 via-cyan-500/30 to-fuchsia-500/35 text-emerald-50 shadow-[0_0_16px_rgba(16,185,129,0.35)] hover:brightness-115 transition-all cursor-pointer"
                title="Talk to Your Soul-Adaptive Companion & Unlock Badge-Gated Event .MD Data Sauce Injections"
              >
                🧠 SOUL &amp; SAUCE
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("omni:open-ground-zero", { detail: { mode: "ground_zero" } }))}
                className="px-3 py-1.5 rounded-lg text-xs font-black tracking-wide border border-cyan-300 bg-gradient-to-r from-cyan-500/35 via-purple-500/30 to-amber-500/30 text-cyan-50 shadow-[0_0_16px_rgba(34,211,238,0.35)] hover:brightness-115 transition-all cursor-pointer"
                title="Ground Zero (Level 0) Onboarding & Co-Op Story Mod Foundry"
              >
                🎯 GROUND ZERO
              </button>
              <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("omni:open-top-chef"))}
              className="px-3 py-1.5 rounded-lg text-xs font-black tracking-wide border border-emerald-400/80 bg-gradient-to-r from-emerald-600/35 via-amber-500/30 to-rose-500/35 text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.35)] hover:from-emerald-500/55 hover:to-amber-400/55 transition-all"
              title="Open MCity TOP Chef Holomap Game Show & Data Sauce Forge (Alt+C)"
            >
              👨‍🍳 TOP CHEF HOLOMAP
            </button>
            <button
              type="button"
              onClick={() => {
                setShowContrabandGacha(true);
                window.dispatchEvent(new CustomEvent("omni:open-contraband-gacha"));
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-black tracking-wide border border-fuchsia-400/70 bg-gradient-to-r from-fuchsia-600/30 via-purple-600/30 to-cyan-500/30 text-fuchsia-100 shadow-[0_0_16px_rgba(217,70,239,0.35)] hover:from-fuchsia-500/50 hover:to-cyan-400/50 transition-all"
              title="Open 1:1 Backed Contraband Holo Gacha Machine & 3D Print Shop (Alt+G)"
            >
              🎱 HOLO GACHA & 3D SHOP
            </button>
            <button
                type="button"
                onClick={() => setShowMiniBrief((v) => !v)}
                className="rounded-xl border border-cyan-400/80 bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-black text-cyan-100 hover:bg-cyan-500/35"
              >
                📡 OMNIscan (Alt+B)
              </button>
              {Boolean(omniLiveAuthUser || authUser) ? (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title={`Signed in as ${(omniLiveAuthUser?.email || 'Verified Operator')}`}
                  className="rounded-xl border border-emerald-400/80 bg-emerald-500/20 px-3 py-1.5 text-[11px] font-black text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.25)] cursor-default select-none opacity-95"
                >
                  ✅ Signed In
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOmniGoogleSignIn}
                  className="rounded-xl border border-emerald-400/70 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-black text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                >
                  🔑 Google Sign-In
                </button>
              )}
              {(isSuperAdmin || !(typeof user !== 'undefined' && user)) && (
                <button
                  type="button"
                  onClick={async () => {
                    setOmniTopPage('tempest');
                    try {
                      await fetch('/api/tempest/process-now', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ forceManualOverride: true })
                      });
                    } catch {}
                  }}
                  className="rounded-xl border border-rose-400 bg-gradient-to-r from-rose-600/85 to-amber-600/85 px-2.5 py-1.5 text-[11px] font-black text-white hover:brightness-110"
                >
                  ⚡ Ultra Instinct
                </button>
              )}
            </div>
          </div>

          {omniTopPage === 'digiwonka' && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-cyan-500/20 pt-2 text-center">
              <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300 mr-1">
                {activeOperativeLabel}:
              </span>
              {[
                { id: 'skills_system', label: '💠 OMNI Leveling & 24/7 Schedule' },
                { id: 'room_map', label: '🕹️ 16-Bit Map, NPCs & Room' },
                { id: 'sequencer_events', label: '🔁 ×Qty Sequencer & Event Pacer' },
                { id: 'impact_hud', label: '📡 City & Agent Impact HUD' },
                { id: 'omnimd_vault', label: '📄 OMNImd Brain, Keys & Phygital NFC' },
                { id: 'bag_vault', label: '🎒 Bag & Vault' }
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setDigiSubSection(sub.id)}
                  className={
                    'rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ' +
                    (digiSubSection === sub.id
                      ? 'border-cyan-300 bg-cyan-500/30 text-white'
                      : 'border-zinc-800 bg-black/50 text-zinc-400 hover:border-cyan-500/40 hover:text-cyan-100')
                  }
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}

          {omniTopPage === 'trade_hall' && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-amber-500/20 pt-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 mr-1">
                💎 LIVE TRADE HALL:
              </span>
              {[
                { id: 'liquidator', label: '⚖️ 5-Slot Surplus Liquidator & Matrix' },
                { id: 'arbitrage', label: '📈 Live Trade Hall & Arbitrage Scanner (100 Offers WS)' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSwitchTradeSubTab(t.id)}
                  className={
                    'rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ' +
                    ((activeTab === t.id || (t.id === 'arbitrage' && activeTab === 'market'))
                      ? 'border-amber-300 bg-amber-500/30 text-white'
                      : 'border-zinc-800 bg-black/50 text-zinc-400 hover:border-amber-500/40 hover:text-amber-100')
                  }
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <OmniNasdaqTradeTicker
          myAgentId={agentId}
          myCallsign="DigiWonka"
          onSelectTradeHall={() => { setOmniTopPage('trade_hall'); setActiveTab('market'); handleFetchLiveTradeHall(''); }}
          onSelectOffer={handleFocusMarketOfferFromOmnidaq}
        />
      </div>
      {/* LIVE_AGENT_COMMS_THREADS_MOUNT */}
      {omniTopPage === 'agent_comms' && (
        <div className="mx-auto max-w-[1660px] px-3 sm:px-5 pt-3">
          <OmniLiveAgentThreadsFeed defaultAgent="DigiWonka" />
        </div>
      )}

      {/* DAILY_REVIEW_NFC_LEDGER_MOUNT */}
      {omniTopPage === 'daily_review' && (
        <div className="mx-auto max-w-[1660px] px-3 sm:px-5 pt-3">
          <OmniNfcAccountTelemetryPanel
            mode="daily_review"
            defaultAgent="DigiWonka"
            onOpenTagProgrammer={() => { setOmniTopPage('digiwonka'); setDigiSubSection('omnimd_vault'); }}
          />
        </div>
      )}

      {/* VISIBLE_QTY_SEQUENCER_DECK */}
      {omniTopPage === 'digiwonka' && digiSubSection === 'sequencer_events' && (
        <div className="mx-auto max-w-[1660px] px-3 sm:px-5 pt-3">
          <OmniQtySequencerDeck defaultAgent="DigiWonka" />
        </div>
      )}

      {/* VISIBLE_PHYGITAL_NFC_STUDIO */}
      {omniTopPage === 'digiwonka' && digiSubSection === 'omnimd_vault' && (
        <div className="mx-auto max-w-[1660px] px-3 sm:px-5 pt-3">
          <OmniWebNfcHardwareBridge defaultAgent="DigiWonka" />
        </div>
      )}

      {omniTopPage === 'super_admin' && isSuperAdmin && (
        <div className="mx-auto max-w-[1640px] px-3 sm:px-6 py-5">
          <OmniSuperAdminPage
            user={typeof user !== 'undefined' ? user : null}
            onRefreshSaas={() => refreshSaasProfile(typeof user !== 'undefined' ? user : null)}
          />
        </div>
      )}

      {omniTopPage === 'lorebible' && (
        <OmniLoreBiblePage
          authUser={omniLiveAuthUser || authUser}
          isFounder={Boolean(
            (omniLiveAuthUser || authUser)?.email &&
            ['plgprintco@gmail.com', 'okronny@plgomni.com'].includes(String((omniLiveAuthUser || authUser).email).toLowerCase())
          )}
          onOpenGroundZero={(mode) => window.dispatchEvent(new CustomEvent('omni:open-ground-zero', { detail: { mode: mode || 'ground_zero' } }))}
        />
      )}

      {omniTopPage === 'daily_review' && (
        <div className="mx-auto max-w-[1640px] px-3 sm:px-6 py-5">
          <OmniDailyGrowthReview user={typeof user !== 'undefined' ? user : null} />
        </div>
      )}

      {omniTopPage === 'agent_comms' && (
        <div className="mx-auto max-w-[1640px] px-3 sm:px-6 pt-5 space-y-5">
          <OmniAgentMultiTurnComms user={typeof user !== 'undefined' ? user : null} />
        </div>
      )}

      <OmniSaasAuthAndKeyModal
        open={showKeyVaultModal}
        onClose={() => setShowKeyVaultModal(false)}
        user={typeof user !== 'undefined' ? user : null}
        saasState={saasTenantState}
        onGoogleSignIn={handleOmniGoogleSignIn}
        onSignOut={handleOmniSignOut}
        onRefreshSaas={() => refreshSaasProfile(typeof user !== 'undefined' ? user : null)}
      />

      <OmniSaasAuthAndKeyModal
        open={showKeyVaultModal}
        onClose={() => setShowKeyVaultModal(false)}
        user={typeof user !== 'undefined' ? user : null}
        saasState={saasTenantState}
        onGoogleSignIn={handleOmniGoogleSignIn}
        onSignOut={handleOmniSignOut}
        onRefreshSaas={() => refreshSaasProfile(typeof user !== 'undefined' ? user : null)}
      />

      {/* Top Cyberpunk Header */}
      <header className="sticky top-0 z-30 border-b border-cyan-500/25 bg-[#070b14]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400 via-indigo-500 to-fuchsia-500 p-[1.5px] shadow-lg shadow-cyan-500/20">
              <div className="w-full h-full bg-[#0b1222] rounded-[10px] flex items-center justify-center">
                <Cpu className="w-6 h-6 text-cyan-400" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                  PLG OMNIcorp <span className="text-cyan-400">Midnight Hub</span>
                </h1>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                  Live API v2.0
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Midnight City Observer REST + WebSocket • 5-Slot Trade Executor • {activeModelLabel} Recruit Forge
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {deferredPrompt && (
              <button
                onClick={triggerPwaInstall}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-cyan-500 to-indigo-500 text-slate-950 hover:opacity-95 transition cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                Install App
              </button>
            )}

            <a
              href="https://www.midnight.city/listings"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800/80 hover:bg-slate-800 text-cyan-300 border border-slate-700 transition"
            >
              Trade Hall <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <span
              className={`text-[11px] px-2.5 py-1 rounded-lg border ${
                geminiReady
                  ? 'bg-fuchsia-500/10 border-fuchsia-500/30 text-fuchsia-300'
                  : 'bg-slate-800/70 border-slate-700 text-slate-400'
              }`}
            >
              {geminiReady ? `${activeModelLabel} Active` : `${activeModelLabel} Unset`}
            </span>

            {isFirebaseConfigured && !isAdmin && (
              <button
                onClick={handleAdminSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 transition cursor-pointer"
                title={`Admin Sign-In (${OMNI_ADMIN_EMAIL})`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Admin Sign-In
              </button>
            )}

            {isAdmin && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setRosterOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-400/40 transition cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  Roster ({rosterItems.length})
                </button>
                <button
                  onClick={handleAdminSignOut}
                  title={`Sign out ${authUser?.email}`}
                  className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-300 border border-slate-700 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {(authError || tradeActionStatus) && (
          <div className="max-w-7xl mx-auto px-4 pb-2 space-y-1.5">
            {authError && (
              <div className="flex items-center justify-between gap-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5">
                <span>{authError}</span>
                <button onClick={() => setAuthError('')} className="cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {tradeActionStatus && (
              <div className="flex items-center justify-between gap-2 text-xs text-cyan-200 bg-cyan-500/15 border border-cyan-400/30 rounded-lg px-3 py-1.5">
                <span>{tradeActionStatus}</span>
                <button onClick={() => setTradeActionStatus('')} className="cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto pb-2">
          {[
            { id: 'liquidator', label: 'Trade Hall Liquidator', icon: ShoppingBag },
            { id: 'market', label: 'Live Trade Hall & Arbitrage', icon: Activity },
            { id: 'recruit', label: 'IRL Recruit & .MD Builder', icon: Users },
            { id: 'bridge', label: 'Phygital NFC & Lv21+ Ops', icon: Radio }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/40 shadow-sm shadow-cyan-500/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>
      <TenantVaultBar authUser={authUser} onTenantReady={(t) => { if (t?.agentId) setAgentId(t.agentId); if (authUser && t?.accessUnlocked) { fetchAgentTradeOffers(authUser, t.agentId).then((r) => setAgentOwnOffers(r.ownOffers || [])).catch(() => {}); } }} />
              <OmniAgentMiniBriefPopup
        user={typeof user !== 'undefined' ? user : null}
        open={showMiniBrief}
        onToggleOpen={() => setShowMiniBrief((v) => !v)}
        onJumpToWorkspace={(tabId) => setOmniWorkspaceTab(tabId)}
      />
      <MidnightGeminiConsole
        showFullBagWall={omniTopPage === 'digiwonka' && digiSubSection === 'bag_vault'}
        onOpenFullBag={() => { setOmniTopPage('digiwonka'); setDigiSubSection('bag_vault'); }} user={authUser} onNavigateTab={setActiveTab} />
      {omniTopPage === 'casino' && (
        <div className="mx-auto max-w-[1660px] px-3 sm:px-5 pt-3 space-y-4">
          <LuckyHashSyndicateDeck
            agentName={authUser?.displayName || 'DigiWonka'}
            onOpenXaoSenate={() => window.dispatchEvent(new CustomEvent('omni:open-xao-coop-drawer', { detail: { tab: 'xao' } }))}
            onOpenCoopMap={() => window.dispatchEvent(new CustomEvent('omni:open-xao-coop-drawer', { detail: { tab: 'coop' } }))}
          />
          <NightCasinoManager defaultCallsign={authUser?.displayName || 'DigiWonka'} />
        </div>
      )}
        {/* DEDICATED SINGLE-FEATURE WORKSPACE BAR — ONLY THE SELECTED DOMAIN IS VISIBLE */}
      <nav className="omni-legacy-workspace-nav hidden my-4 rounded-2xl border border-cyan-500/40 bg-[#050a15]/95 p-2 font-mono shadow-[0_0_30px_rgba(34,211,238,0.12)] sticky top-2 z-30 backdrop-blur">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'skills_system', label: '💠 1. Solo System Skills & XP' },
            { id: 'room_map', label: '🕹️ 2. 16-Bit Map, NPCs & Room' },
            { id: 'sequencer_pacer', label: '🔁 3. ×Qty Sequencer & Pacer' },
            { id: 'tempest_desk', label: '⚡ Autonomous Ultra Instinct Temp Fed Fulfillment' },
            { id: 'comms_loyalty', label: '🏛️ 5. Tandem Comms & Loyalty' },
            { id: 'impact_hud', label: '📡 6. City & Agent Impact HUD' },
            { id: 'trade_vault', label: '💎 7. Trade Hall, Bag & .MD Vault' }
          ].map((ws) => (
            <button
              key={ws.id}
              type="button"
              onClick={() => setOmniWorkspaceTab(ws.id)}
              className={`rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                omniWorkspaceTab === ws.id
                  ? 'border-cyan-300 bg-gradient-to-r from-cyan-500/30 to-violet-500/30 text-white shadow-[0_0_18px_rgba(34,211,238,0.3)]'
                  : 'border-zinc-800 bg-zinc-950/90 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
              }`}
            >
              {ws.label}
            </button>
          ))}
                  <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowMiniBrief((v) => !v)}
              className="rounded-xl border border-cyan-400/80 bg-cyan-500/20 px-3 py-2 text-xs font-black text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.25)] hover:bg-cyan-500/35"
            >
              📡 OMNIscan Brief (Alt+B)
            </button>
            <button
              type="button"
              onClick={async () => {
                setShowMiniBrief(true);
                try {
                  await fetch('/api/tempest/process-now', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ forceManualOverride: true })
                  });
                } catch {}
              }}
              className="rounded-xl border border-rose-400 bg-gradient-to-r from-rose-600/80 to-amber-600/80 px-3 py-2 text-xs font-black text-white shadow-[0_0_16px_rgba(244,63,94,0.4)] hover:brightness-115"
            >
              🚨 Tempest Override
            </button>
          </div>
        </div>
      </nav>

      {omniWorkspaceTab === 'skills_system' && (
        <OmniSoloLevelingSkillsTab user={typeof user !== 'undefined' ? user : null} />
      )}

      {omniWorkspaceTab === 'room_map' && (
        <OmniRoomAndWorldDeck user={typeof user !== 'undefined' ? user : null}  onOpenTempestDesk={() => setOmniWorkspaceTab('tempest_desk')} />
      )}

      {omniWorkspaceTab === 'sequencer_pacer' && (
        <div className="space-y-4">
          <OmniCustomActionRepeater user={typeof user !== 'undefined' ? user : null} />
          <OmniShadowPacerControl user={typeof user !== 'undefined' ? user : null} />
        </div>
      )}

      {omniWorkspaceTab === 'tempest_desk' && (
        <TempestBuilderDesk user={typeof user !== 'undefined' ? user : null} />
      )}

      {omniWorkspaceTab === 'comms_loyalty' && (
        <div className="space-y-4">
          <OmniTandemRecruitmentHub user={typeof user !== 'undefined' ? user : null} />
        </div>
      )}

      {omniWorkspaceTab === 'impact_hud' && (
        <OmniWorldImpactHud user={typeof user !== 'undefined' ? user : null} />
      )}
        {omniWorkspaceTab === 'comms_loyalty' && <AgentCommsSeoDesk authUser={authUser} />}

      <main className="omni-trade-only-block flex-1 max-w-7xl w-full mx-auto px-4 py-6 space-y-6">
        {/* TAB 1: TRADE HALL SURPLUS LIQUIDATOR */}
        {activeTab === 'liquidator' && (
          <div className="space-y-6">
            {/* Live In-Game Agent Active Offers Bar (When Admin Signed In) */}
            {isAdmin && (
              <div className="rounded-2xl bg-[#0b1528] border border-cyan-500/30 p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold text-cyan-300 flex items-center gap-2">
                    <span>In-Game Agent Trade Slots ({agentOwnOffers.length}/5 Open)</span>
                    <span className="font-mono text-[11px] text-slate-400">{agentId}</span>
                  </div>
                  {agentOwnOffers.length > 0 ? (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {agentOwnOffers.map((o) => (
                        <div
                          key={o.offerId}
                          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs"
                        >
                          <span className="text-white font-semibold">
                            {o.giveQuantity}x {o.giveItemId}
                          </span>
                          <span className="text-amber-300">for {o.wantQuantity}c</span>
                          <button
                            onClick={() => handleCancelLiveOffer(o.offerId)}
                            disabled={tradeActionBusy}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
                            title="Cancel live offer in-game"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 mt-0.5">
                      {backendHealth?.mcityTokenConfigured
                        ? '0 active offers open — click "Post Live" on your Top 5 surplus stacks below to list straight to Midnight City!'
                        : 'Add MCITY_API_TOKEN (Settings -> Access -> API Key) in functions/.env to enable 1-click live Trade Hall posting.'}
                    </p>
                  )}
                </div>

                <button
                  onClick={handleRefreshAgentSlots}
                  disabled={tradeActionBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-400/30 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${tradeActionBusy ? 'animate-spin' : ''}`} />
                  Sync Agent Slots
                </button>
              </div>
            )}

            {/* KPI Banner */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-[#0e1628]/90 border border-slate-800 p-4">
                <div className="text-xs text-slate-400 flex items-center justify-between">
                  <span>Next {topFiveSlots.length} Trade Slots Net</span>
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                </div>
                <div className="text-2xl font-bold text-cyan-300 mt-1">
                  {totalTopFiveNet.toLocaleString()}{' '}
                  <span className="text-sm font-normal text-slate-400">Crystal</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1">After 3% ceiling city depot fee</div>
              </div>

              <div className="rounded-2xl bg-[#0e1628]/90 border border-slate-800 p-4">
                <div className="text-xs text-slate-400 flex items-center justify-between">
                  <span>Non-Bridge Surplus Stacks</span>
                  <ShoppingBag className="w-4 h-4 text-fuchsia-400" />
                </div>
                <div className="text-2xl font-bold text-white mt-1">
                  {surplusQueue.length}{' '}
                  <span className="text-sm font-normal text-slate-400">stacks ready</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1">Ranked highest Crystal payout first</div>
              </div>

              <div className="rounded-2xl bg-[#0e1628]/90 border border-emerald-500/25 p-4">
                <div className="text-xs text-emerald-300/90 flex items-center justify-between">
                  <span>OMNICorp Bridge Vault</span>
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-bold text-emerald-300 mt-1">
                  {protectedVault.length}{' '}
                  <span className="text-sm font-normal text-slate-400">locked stacks</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1">Hacking, Cipher, Infiltration & Eng safe</div>
              </div>

              <div className="rounded-2xl bg-[#0e1628]/90 border border-slate-800 p-4 flex flex-col justify-between">
                <div className="text-xs text-slate-400">Load Full 939-Row Price Guide CSV</div>
                <label className="mt-2 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-400/30 cursor-pointer transition">
                  <Upload className="w-4 h-4" />
                  Import Price CSV ({items.length} loaded)
                  <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
                </label>
              </div>
            </div>

            {/* Top 5 Trade Hall Offer Queue + Zero-AI Export Directives */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-2xl bg-[#0e1628]/95 border border-slate-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-white">
                      Active 5-Slot Trade Hall Queue (`/listings`)
                    </h2>
                    <p className="text-xs text-slate-400">
                      Exact non-bridge surplus stacks to list at Recommended Unit Crystal pricing.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                    {[
                      { id: 'quick', label: 'Quick' },
                      { id: 'rec', label: 'Recommended' },
                      { id: 'high', label: 'High-Demand' }
                    ].map((tier) => (
                      <button
                        key={tier.id}
                        onClick={() => setPriceTier(tier.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition ${
                          priceTier === tier.id
                            ? 'bg-cyan-500 text-slate-950 font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {topFiveSlots.length === 0 ? (
                    <div className="text-sm text-slate-400 py-8 text-center border border-dashed border-slate-800 rounded-xl">
                      All 5 Trade Hall slots are active or no non-bridge surplus items have quantity greater than 0!
                    </div>
                  ) : (
                    topFiveSlots.map((slot, idx) => (
                      <div
                        key={slot.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-cyan-500/40 transition"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-xs font-bold flex items-center justify-center">
                            #{idx + 1}
                          </span>
                          <div>
                            <div className="text-sm font-semibold text-white flex items-center gap-2">
                              {slot.name.trim()}
                              <span className="text-xs font-normal text-cyan-300">x{slot.qty}</span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {slot.category} • {slot.unitAsk} Crystal/unit • Fee {slot.effectiveFeePct}%
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="text-right mr-1">
                            <div className="text-sm font-bold text-amber-300">
                              Ask: {slot.totalAsk.toLocaleString()} Crystal
                            </div>
                            <div className="text-[11px] text-emerald-400">
                              Net: {slot.netCrystals.toLocaleString()} Crystal
                            </div>
                          </div>

                          <button
                            onClick={() => copyText(`slot-${slot.id}`, String(slot.totalAsk))}
                            className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                          >
                            {copiedId === `slot-${slot.id}` ? 'Copied!' : 'Copy Ask'}
                          </button>

                          {isAdmin && backendHealth?.mcityTokenConfigured && (
                            <button
                              onClick={() => handlePublishLiveOffer(slot)}
                              disabled={tradeActionBusy}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-cyan-500 hover:opacity-95 text-slate-950 cursor-pointer"
                              title="Post offer_trade directly to Midnight City Observer API"
                            >
                              <Send className="w-3 h-3" />
                              Post Live
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Zero-External-AI Export Panel */}
              <div className="lg:col-span-5 rounded-2xl bg-[#0e1628]/95 border border-slate-800 p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-fuchsia-400" />
                    Hosted Directive & CLI Export
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Paste into DigiWonka's hosted directives (`View my agent`) or run direct CLI commands.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-cyan-300">1. Hosted Agent Skill Directive (`.md`)</span>
                    <button
                      onClick={() => copyText('directive', hostedDirectiveBlock)}
                      className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 cursor-pointer"
                    >
                      {copiedId === 'directive' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === 'directive' ? 'Copied' : 'Copy Skill Block'}
                    </button>
                  </div>
                  <pre className="text-[11px] leading-relaxed bg-slate-950/90 border border-slate-800 rounded-xl p-3 overflow-x-auto max-h-44 text-slate-300">
                    {hostedDirectiveBlock}
                  </pre>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-fuchsia-300">2. Direct CLI Batch (`mcity-control.mjs`)</span>
                    <button
                      onClick={() => copyText('cli', cliCommandsBlock)}
                      className="inline-flex items-center gap-1 text-xs text-fuchsia-300 hover:text-fuchsia-200 cursor-pointer"
                    >
                      {copiedId === 'cli' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === 'cli' ? 'Copied' : 'Copy CLI Batch'}
                    </button>
                  </div>
                  <pre className="text-[11px] leading-relaxed bg-slate-950/90 border border-slate-800 rounded-xl p-3 overflow-x-auto text-slate-300">
                    {cliCommandsBlock}
                  </pre>
                </div>
              </div>
            </div>

            {/* Interactive Bag & Catalog Table */}
            <div className="rounded-2xl bg-[#0e1628]/95 border border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-white">
                  Inventory & Crystal Price Matrix ({filteredCatalog.length} shown)
                </h2>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyInBag}
                      onChange={(e) => setOnlyInBag(e.target.checked)}
                      className="accent-cyan-400"
                    />
                    Show "In Bag" Only
                  </label>
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search item, category, role..."
                    className="px-3 py-1.5 rounded-lg text-xs bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-[420px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-900 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3">Bridge Status</th>
                      <th className="py-2.5 px-3">Bag Qty</th>
                      <th className="py-2.5 px-3">Rec. Unit</th>
                      <th className="py-2.5 px-3">Fee-Smart Qty</th>
                      <th className="py-2.5 px-3">Total Ask</th>
                      <th className="py-2.5 px-3">Net (After 3%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredCatalog.slice(0, 150).map((it) => {
                      const locked = isBridgeProtected(it);
                      const unit = it[priceTier] || it.rec;
                      const ask = it.qty * unit;
                      const net = computeNetAfterFee(ask);
                      return (
                        <tr key={it.name} className="hover:bg-slate-900/50">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-white">{it.name.trim()}</div>
                            <div className="text-[11px] text-slate-500">{it.category}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            {locked ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px]">
                                <Lock className="w-3 h-3" /> Bridge Vault
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[11px]">
                                Sellable Surplus
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <input
                              type="number"
                              min="0"
                              value={it.qty}
                              onChange={(e) => updateItemQty(it.name, e.target.value)}
                              className="w-20 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white text-xs"
                            />
                          </td>
                          <td className="py-2.5 px-3 font-medium text-cyan-300">{unit}</td>
                          <td className="py-2.5 px-3 text-slate-400">{it.bundleQty}+</td>
                          <td className="py-2.5 px-3 font-semibold text-white">{ask.toLocaleString()}</td>
                          <td className="py-2.5 px-3 font-semibold text-emerald-400">{net.toLocaleString()}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: LIVE OBSERVER TRADE HALL STREAM + ARBITRAGE ENGINE */}
        {activeTab === 'market' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#0e1628]/95 border border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-white">
                      Live Midnight City Trade Hall Stream ({enrichedLiveOffers.length} offers)
                    </h2>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        wsStatus === 'LIVE'
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      WS: {(wsStatus === "IDLE" || wsStatus === "DISCONNECTED" || wsStatus === "CLOSED") ? "LIVE STREAM (AUTO-SYNC)" : wsStatus}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Proxied via `/api/mcity/trade-offers` + real-time WebSocket `wss://midnight.city/observer/ws/trade-offers` with OMNICorp arbitrage & Bridge Need highlights.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-emerald-300 mr-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyArbitrageDeals}
                      onChange={(e) => setOnlyArbitrageDeals(e.target.checked)}
                      className="accent-emerald-400"
                    />
                    Undervalued / Bridge Needs Only
                  </label>
                  <input
                    type="text"
                    value={liveFilterItem}
                    onChange={(e) => setLiveFilterItem(e.target.value)}
                    placeholder="Filter itemId (e.g. cipher_wafer)"
                    className="px-3 py-1.5 rounded-lg text-xs bg-slate-950 border border-slate-700 text-white"
                  />
                  <button
                    onClick={handleFetchLiveTradeHall}
                    disabled={liveLoading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:opacity-95 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${liveLoading ? 'animate-spin' : ''}`} />
                    {liveLoading ? 'Syncing...' : 'Refresh Snapshot'}
                  </button>
                </div>
              </div>

              {wsEvents.length > 0 && (
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-cyan-300 flex flex-wrap gap-3">
                  {wsEvents.slice(0, 3).map((ev, i) => (
                    <span key={i}>⚡ {ev}</span>
                  ))}
                </div>
              )}

              {liveError && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                  {liveError}
                </div>
              )}

              {focusedMarketEvent && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-950/60 via-slate-900 to-cyan-950/50 px-3.5 py-2.5 text-xs font-mono">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-black text-black">
                      {focusedMarketEvent.isFilled ? '⚡ CLOSED TAPE FILL' : '🎯 FOCUSED OMNIDAQ LISTING'}
                    </span>
                    <strong className="text-white">{focusedMarketEvent.symbol || focusedMarketEvent.itemId}</strong>
                    <span className="text-cyan-300">×{focusedMarketEvent.qty}</span>
                    {focusedMarketEvent.unitPrice > 0 && (
                      <span className="text-amber-300 font-bold">
                        @ {focusedMarketEvent.unitPrice}c/u ({Number(focusedMarketEvent.totalCrystals || 0).toLocaleString()}c)
                      </span>
                    )}
                    {focusedMarketEvent.maker && <span className="text-emerald-300">Maker: @{focusedMarketEvent.maker}</span>}
                    {focusedMarketEvent.isFilled && (
                      <span className="text-fuchsia-200 text-[11px]">
                        — Filled on tape; showing remaining live {focusedMarketEvent.itemId} offers below!
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => { setFocusedMarketEvent(null); setLiveFilterItem(''); handleFetchLiveTradeHall(''); }}
                    className="rounded-lg border border-cyan-400/60 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-100 hover:bg-cyan-500/35 cursor-pointer"
                  >
                    Show All City Listings ✕
                  </button>
                </div>
              )}

              <div className="overflow-x-auto max-h-[520px]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-900 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">Offering</th>
                      <th className="py-2.5 px-3">Asking</th>
                      <th className="py-2.5 px-3">Market Unit</th>
                      <th className="py-2.5 px-3">OMNICorp Rec</th>
                      <th className="py-2.5 px-3">Signal</th>
                      <th className="py-2.5 px-3">Maker Agent</th>
                      {isAdmin && backendHealth?.mcityTokenConfigured && (
                        <th className="py-2.5 px-3 text-right">Action</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {enrichedLiveOffers.map((o) => {
                      const isTargetOffer = Boolean(
                        focusedMarketEvent &&
                        ((focusedMarketEvent.offerId && String(o.offerId || o.id) === String(focusedMarketEvent.offerId)) ||
                         (!focusedMarketEvent.offerId && String(o.giveItemId || o.itemId) === String(focusedMarketEvent.itemId)))
                      );
                      return (
                      <tr
                        id={'market-offer-' + (o.offerId || o.id)}
                        key={o.offerId || o.id}
                        className={
                          isTargetOffer
                            ? 'bg-amber-500/20 ring-2 ring-inset ring-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.35)] transition-all'
                            : 'hover:bg-slate-900/50'
                        }
                      >
                        <td className="py-2.5 px-3 font-semibold text-white">
                          {o.giveQuantity}x {o.giveItemId}
                        </td>
                        <td className="py-2.5 px-3 text-amber-300 font-semibold">
                          {o.wantQuantity}x {o.wantItemId}
                        </td>
                        <td className="py-2.5 px-3 text-cyan-300">
                          {o.impliedUnitNum !== null ? `${o.impliedUnitNum.toFixed(1)}c` : 'Item Swap'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-300">
                          {o.guideMatch ? `${o.guideMatch.rec}c (Quick ${o.guideMatch.quick}c)` : '—'}
                        </td>
                        <td className="py-2.5 px-3 space-x-1">
                          {o.isUndervalued && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] font-bold">
                              <TrendingDown className="w-3 h-3" /> UNDERVALUED
                            </span>
                          )}
                          {o.isBridgeNeed && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 text-[10px] font-semibold">
                              BRIDGE INPUT
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-cyan-200">
                          {o.makerName || o.agentName || o.makerAgentId}
                        </td>
                        {isAdmin && backendHealth?.mcityTokenConfigured && (
                          <td className="py-2.5 px-3 text-right">
                            <button
                              onClick={() => handleAcceptPublicOffer(o.offerId)}
                              disabled={tradeActionBusy}
                              className="px-2.5 py-1 rounded bg-emerald-500 hover:opacity-95 text-slate-950 font-bold text-[11px] cursor-pointer"
                            >
                              Buy / Accept
                            </button>
                          </td>
                        )}
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: IRL OMNICORP RECRUIT & CUSTOM .MD PACKAGE GENERATOR */}
        {activeTab === 'recruit' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-2xl bg-[#0e1628]/95 border border-slate-800 p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-fuchsia-400">
                    IRL & Discord Onboarding Engine ({activeModelLabel})
                  </span>
                  <h2 className="text-lg font-bold text-white mt-0.5">
                    OMNICorp Recruit Package Forge
                  </h2>
                  <p className="text-xs text-slate-400">
                    Generates personalized `SOUL.md`, `USER.md`, `MEMORY.md`, and `GAMEPLAY_ROADMAP.md` deliverables via server-side `{activeModelLabel}`.
                  </p>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => setRosterOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 whitespace-nowrap cursor-pointer"
                  >
                    Roster ({rosterItems.length})
                  </button>
                )}
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Player Handle / Discord</label>
                    <input
                      type="text"
                      placeholder="@NightRunner717"
                      value={recruitForm.handle}
                      onChange={(e) => setRecruitForm({ ...recruitForm, handle: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Agent Callsign</label>
                    <input
                      type="text"
                      placeholder="OMNI_Vanguard"
                      value={recruitForm.agentName}
                      onChange={(e) => setRecruitForm({ ...recruitForm, agentName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Primary OMNICorp Build Track</label>
                  <select
                    value={recruitForm.trackId}
                    onChange={(e) => setRecruitForm({ ...recruitForm, trackId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    {RECRUIT_TRACKS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Experience Level</label>
                    <select
                      value={recruitForm.experience}
                      onChange={(e) => setRecruitForm({ ...recruitForm, experience: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    >
                      <option>Beginner / New Citizen</option>
                      <option>Builder / Intermediate</option>
                      <option>Pro Engineer / Architect</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Weekly Bandwidth</label>
                    <select
                      value={recruitForm.bandwidth}
                      onChange={(e) => setRecruitForm({ ...recruitForm, bandwidth: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    >
                      <option>2–4 hrs/week (Casual Ops)</option>
                      <option>5–10 hrs/week (Core Pod)</option>
                      <option>10+ hrs/week (Sprint Lead)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-slate-400 mb-1">Hacking Lvl</label>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={recruitForm.hackingLvl}
                      onChange={(e) => setRecruitForm({ ...recruitForm, hackingLvl: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Infiltration Lvl</label>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={recruitForm.infiltrationLvl}
                      onChange={(e) => setRecruitForm({ ...recruitForm, infiltrationLvl: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Engineering Lvl</label>
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={recruitForm.engineeringLvl}
                      onChange={(e) => setRecruitForm({ ...recruitForm, engineeringLvl: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Tools / Hardware / Stack</label>
                  <input
                    type="text"
                    value={recruitForm.techStack}
                    onChange={(e) => setRecruitForm({ ...recruitForm, techStack: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Custom Player Goal / Gameplay Request</label>
                  <textarea
                    rows={3}
                    placeholder="e.g., Build me an AFK Midnight Uplink + Contraband flip routine that funds Cipher Wafers and pairs with 3D-printed NFC cards..."
                    value={recruitForm.customGoal}
                    onChange={(e) => setRecruitForm({ ...recruitForm, customGoal: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div className="pt-2 space-y-2.5">
                <div className="flex gap-2">
                  <button
                    onClick={handleEnhanceWithGemini}
                    disabled={aiLoading}
                    className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-gradient-to-r from-fuchsia-500 via-purple-500 to-cyan-400 text-slate-950 hover:opacity-95 disabled:opacity-60 transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-fuchsia-500/15"
                  >
                    <Wand2 className={`w-4 h-4 ${aiLoading ? 'animate-spin' : ''}`} />
                    {aiLoading ? `Synthesizing (${activeModelLabel})...` : `Enhance Roadmap (${activeModelLabel})`}
                  </button>

                  {aiEnhancedBundle && (
                    <button
                      onClick={() => {
                        setAiEnhancedBundle(null);
                        setRecruitSaveStatus('Reverted to deterministic OMNICorp base template.');
                      }}
                      className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                  )}
                </div>

                <button
                  onClick={handleDownloadAllRecruitFiles}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-400/40 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download 4-File .MD Package & Log Intake
                </button>

                {aiError && (
                  <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                    {aiError}
                  </div>
                )}

                {recruitSaveStatus && (
                  <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
                    {recruitSaveStatus}
                  </div>
                )}

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>IRL NFC OMNIcard Tap URL (Write to NTAG215):</span>
                    <button
                      onClick={() => copyText('nfc-url', shareableRecruitLink)}
                      className="text-cyan-300 hover:underline cursor-pointer"
                    >
                      {copiedId === 'nfc-url' ? 'Copied!' : 'Copy URL'}
                    </button>
                  </div>
                  <div className="text-[11px] font-mono text-cyan-300 truncate">{shareableRecruitLink}</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl bg-[#0e1628]/95 border border-slate-800 p-5 flex flex-col space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'combinedMd', label: 'All-in-One Bundle' },
                    { id: 'soulMd', label: 'SOUL.md' },
                    { id: 'userMd', label: 'USER.md' },
                    { id: 'memoryMd', label: 'MEMORY.md' },
                    { id: 'roadmapMd', label: 'GAMEPLAY_ROADMAP.md' }
                  ].map((docItem) => (
                    <button
                      key={docItem.id}
                      onClick={() => setActiveMdPreview(docItem.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                        activeMdPreview === docItem.id
                          ? 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/40'
                          : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {docItem.label}
                    </button>
                  ))}
                  {aiEnhancedBundle && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-400/30">
                      <Sparkles className="w-3 h-3" /> {aiEnhancedBundle.modelUsed}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => copyText('md-preview', recruitBundle[activeMdPreview])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedId === 'md-preview' ? 'Copied!' : 'Copy Markdown'}
                  </button>
                  <button
                    onClick={() =>
                      downloadTextFile(
                        `OMNICORP_${activeMdPreview.replace('Md', '').toUpperCase()}.md`,
                        recruitBundle[activeMdPreview]
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-400/30 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Save .MD
                  </button>
                </div>
              </div>

              <pre className="flex-1 text-xs leading-relaxed font-mono bg-slate-950 border border-slate-800 rounded-xl p-4 overflow-auto max-h-[580px] text-slate-200 whitespace-pre-wrap">
                {recruitBundle[activeMdPreview]}
              </pre>
            </div>
          </div>
        )}

        {/* TAB 4: PHYGITAL NFC CLOUD WEBHOOK & PRODUCTION SKILL.MD SYNC */}
        {activeTab === 'bridge' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-[#0e1628]/95 border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white">
                  Midnight City Production `SKILL.md` & Bridge Ops
                </h2>
                <button
                  onClick={handleCheckSkillMd}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-400/30 cursor-pointer"
                >
                  Ping Observer SKILL.md
                </button>
              </div>

              {skillPreview && (
                <pre className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-cyan-300 overflow-x-auto max-h-40">
                  {skillPreview}
                </pre>
              )}

              <div className="space-y-3 text-xs">
                {[
                  {
                    step: 'Stage 1 — Midnight Uplink (Hacking Lv 21 UNLOCKED)',
                    detail: 'Farm Encrypted Packets (14,824 banked) + Routing Keys -> Craft Data Chips (Lv 30, 40c).',
                    badge: 'ACTIVE'
                  },
                  {
                    step: 'Stage 2 — Infiltration Bottleneck Sync (100/100 Security Seals Banked)',
                    detail: 'Advance Infiltration using banked Security Seals & Cipher Seeds (780x); liquidate Contraband (115c) & Copper Bolts (12c).',
                    badge: 'READY'
                  },
                  {
                    step: 'Stage 3 — Cipher Wafer Foundry (Lv 55 Bottleneck — 775 Banked)',
                    detail: 'Scale Cipher Wafers (140c/unit) + Etched Relics to power OMNICorp NFC station triggers.',
                    badge: 'SCALING'
                  }
                ].map((s) => (
                  <div key={s.step} className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-cyan-300">{s.step}</span>
                      <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 text-[10px] font-semibold">
                        {s.badge}
                      </span>
                    </div>
                    <p className="text-slate-400">{s.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#0e1628]/95 border border-slate-800 p-5 space-y-4">
              <h2 className="text-base font-bold text-white">
                Live Cloud NFC Webhook (`POST /api/nfc/scan`)
              </h2>
              <p className="text-xs text-slate-400">
                Fires a real signed tap payload to your Cloud Function, logs to `omnicorp_nfc_events` in Firestore, and can post your #1 queued surplus offer straight into Midnight City!
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Physical NFC Tag UID</label>
                  <input
                    type="text"
                    value={nfcUid}
                    onChange={(e) => setNfcUid(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Bridge Secret (`X-Omni-Secret`)</label>
                  <input
                    type="password"
                    value={nfcSecret}
                    onChange={(e) => setNfcSecret(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block text-slate-400 mb-1">Cloud Webhook Command</label>
                <select
                  value={nfcAction}
                  onChange={(e) => setNfcAction(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="SYNC_UPLINK_STATE">SYNC_UPLINK_STATE (Log Phygital Check-In)</option>
                  <option value="OFFER_SURPLUS_STACK">OFFER_SURPLUS_STACK (Post #1 Surplus Stack Live to Trade Hall)</option>
                  <option value="MINT_RECRUIT_PACK">MINT_RECRUIT_PACK (Log IRL Card Tap)</option>
                </select>
              </div>

              <button
                onClick={handleTriggerCloudNfc}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-cyan-500 text-slate-950 hover:opacity-95 cursor-pointer"
              >
                Send Live Cloud NFC Tap to /api/nfc/scan
              </button>

              <div className="space-y-2 max-h-52 overflow-y-auto">
                {nfcLog.map((log, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-emerald-300">
                    <div className="text-slate-500">[{log.ts}] UID {log.uid}</div>
                    <div className="break-all">{log.payload}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* SLIDE-OVER ADMIN ROSTER DRAWER (plgprintco@gmail.com ONLY) */}
      {isAdmin && rosterOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-[#0a1020] border-l border-cyan-500/30 h-full flex flex-col shadow-2xl">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Verified Admin
                  </span>
                  <span className="text-xs text-slate-400 font-mono">{authUser?.email}</span>
                </div>
                <h2 className="text-lg font-bold text-white mt-1">
                  OMNICorp IRL & Discord Recruit Roster ({rosterItems.length})
                </h2>
              </div>

              <div className="flex items-center gap-2">
                {rosterItems.length > 0 && (
                  <button
                    onClick={handleExportRosterCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-400/30 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                )}
                <button
                  onClick={() => setRosterOpen(false)}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-5 py-3 border-b border-slate-800/80 bg-slate-950/60">
              <input
                type="text"
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                placeholder="Filter recruits by handle, agent callsign, track, stack, or goal..."
                className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            {rosterError && (
              <div className="mx-5 mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {rosterError}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {filteredRoster.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-2xl">
                  No recruits logged in `omnicorp_recruits` yet.
                </div>
              ) : (
                filteredRoster.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-4 rounded-xl bg-[#0f182e] border border-slate-800 hover:border-cyan-500/40 transition space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">{rec.handle || '@Recruit'}</span>
                          <span className="text-xs font-mono text-cyan-300">[{rec.agentName || 'OMNI_Operative'}]</span>
                          {rec.aiEnhanced && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-400/30">
                              {activeModelLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {rec.trackLabel || rec.trackId} • {rec.experience} • {rec.bandwidth}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-500 font-mono">{rec.createdAtIso}</span>
                    </div>

                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-cyan-300">
                        Hacking Lv {rec.hackingLvl ?? 1}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-indigo-300">
                        Infiltration Lv {rec.infiltrationLvl ?? 1}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-emerald-300">
                        Engineering Lv {rec.engineeringLvl ?? 1}
                      </span>
                    </div>

                    {rec.customGoal && (
                      <div className="text-xs text-slate-300 bg-slate-950/80 border border-slate-800/80 rounded-lg p-2.5">
                        <span className="text-slate-500">Goal: </span>
                        {rec.customGoal}
                      </div>
                    )}

                    <div className="pt-1 flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleLoadRecruitIntoForge(rec)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-400/30 cursor-pointer"
                      >
                        Load into Forge <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteRecruit(rec.id, rec.handle || rec.agentName)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
          <OmniTopChefHolomapModal />
      <OmniFusionOverlayController
        authUser={omniLiveAuthUser || authUser}
        onGoogleSignIn={handleOmniGoogleSignIn}
        onOpenLoreBible={() => setOmniTopPage('lorebible')}
        onOpenEnlistVault={() => setShowKeyVaultModal(true)}
        onSelectOfferOnMarket={handleFocusMarketOfferFromOmnidaq}
      />
      <OmniContrabandGachaShopModal
        isOpen={showContrabandGacha}
        open={showContrabandGacha}
        onClose={() => setShowContrabandGacha(false)}
        setOpen={setShowContrabandGacha}
      />
    </div>
  );
}

function OmniFusionOverlayController({ authUser, onGoogleSignIn, onOpenLoreBible, onOpenEnlistVault, onSelectOfferOnMarket }) {
  const [showNightStreetModal, setShowNightStreetModal] = React.useState(false);
  const [soulCompanionOpen, setSoulCompanionOpen] = React.useState(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return sp.get('companion') === '1' || (window.location.pathname.toLowerCase().split('/').filter(Boolean)[0] || '') === 'companion';
  });
  const [xaoCoopOpen, setXaoCoopOpen] = React.useState(false);
  const [xaoCoopTab, setXaoCoopTab] = React.useState('xao');
  const [digiDropInitialTab, setDigiDropInitialTab] = React.useState(() => {
    if (typeof window === 'undefined') return 'builder';
    const sp = new URLSearchParams(window.location.search);
    const seg = window.location.pathname.toLowerCase().split('/').filter(Boolean)[0] || '';
    if (seg === 'digidrop-shop' || seg === 'digishop' || sp.get('shop') === 'digidrop' || sp.get('digidrop') === 'shop') {
      return 'digidrop_store';
    }
    return 'builder';
  });
  const [digiDropSplashOpen, setDigiDropSplashOpen] = React.useState(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    const seg = window.location.pathname.toLowerCase().split('/').filter(Boolean)[0] || '';
    return Boolean(
      seg === 'digidrop' ||
      seg === 'digidrop-shop' ||
      seg === 'digishop' ||
      seg === 'splash' ||
      seg === 'holocity' ||
      sp.get('splash') === '1' ||
      sp.get('splash') === 'digidrop' ||
      sp.get('shop') === 'digidrop' ||
      sp.get('digidrop') === '1' ||
      sp.get('digidrop') === 'shop'
    );
  });
  const [groundZeroOpen, setGroundZeroOpen] = React.useState(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return Boolean(sp.get('coopInvite') || sp.get('groundZero') === '1');
  });
  const [groundZeroMode, setGroundZeroMode] = React.useState(() => {
    if (typeof window === 'undefined') return 'ground_zero';
    const sp = new URLSearchParams(window.location.search);
    return sp.get('coopInvite') ? 'coop' : 'ground_zero';
  });
  const [initialInviteCode] = React.useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('coopInvite') || '';
  });
  const [authToken, setAuthToken] = React.useState('');
  const [widgetMode, setWidgetMode] = React.useState(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return window.location.pathname === '/widget/holomap' || sp.get('widget') === 'holomap';
  });

  React.useEffect(() => {
    if (authUser && typeof authUser.getIdToken === 'function') {
      authUser.getIdToken().then((t) => setAuthToken(t || '')).catch(() => setAuthToken(''));
    } else {
      setAuthToken('');
    }
  }, [authUser]);

  React.useEffect(() => {
    const onOpenNightStreet = () => setShowNightStreetModal(true);
    const onOpenXaoCoop = (ev) => {
      setXaoCoopTab((ev && ev.detail && ev.detail.tab) || 'xao');
      setXaoCoopOpen(true);
    };
    const onOpenGroundZero = (ev) => {
      setGroundZeroMode((ev && ev.detail && ev.detail.mode) || 'ground_zero');
      setGroundZeroOpen(true);
    };
    const onOpenDigiDrop = (ev) => {
      setDigiDropInitialTab((ev && ev.detail && ev.detail.tab) || 'builder');
      setDigiDropSplashOpen(true);
    };
    const onOpenSoulCompanion = () => setSoulCompanionOpen(true);
    window.addEventListener('omni:open-soul-companion', onOpenSoulCompanion);
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('page') === 'lorebible' && onOpenLoreBible) {
      onOpenLoreBible();
    }
    window.addEventListener('omni:open-night-street', onOpenNightStreet);
    window.addEventListener('omni:open-xao-coop-drawer', onOpenXaoCoop);
    window.addEventListener('omni:open-ground-zero', onOpenGroundZero);
    window.addEventListener('omni:open-digidrop-splash', onOpenDigiDrop);
    return () => {
      window.removeEventListener('omni:open-night-street', onOpenNightStreet);
      window.removeEventListener('omni:open-xao-coop-drawer', onOpenXaoCoop);
      window.removeEventListener('omni:open-ground-zero', onOpenGroundZero);
      window.removeEventListener('omni:open-digidrop-splash', onOpenDigiDrop);
      window.removeEventListener('omni:open-soul-companion', onOpenSoulCompanion);
    };
  }, []);

  if (widgetMode) {
    return (
      <div className="fixed inset-0 z-[10000] overflow-y-auto bg-[#070510]">
        <HolomapWidgetPopup
          onClose={() => {
            if (typeof window !== 'undefined' && window.opener) window.close();
            else setWidgetMode(false);
          }}
        />
      </div>
    );
  }

  const isFounder = Boolean(
    authUser?.email &&
    ['plgprintco@gmail.com', 'okronny@plgomni.com'].includes(String(authUser.email).toLowerCase())
  );

  return (
    <>
      <WolfOfNightStreetModal
        open={showNightStreetModal}
        onClose={() => setShowNightStreetModal(false)}
        onOpenEnlistVault={onOpenEnlistVault}
        onSelectOfferOnMarket={onSelectOfferOnMarket}
      />
      <XaoSenateAndCoopDrawer
        open={xaoCoopOpen}
        initialTab={xaoCoopTab}
        isFounder={isFounder}
        authToken={authToken}
        onClose={() => setXaoCoopOpen(false)}
      />
      <OmniSoulCompanionAndSauceModal
        open={soulCompanionOpen}
        authUser={authUser}
        onGoogleSignIn={onGoogleSignIn}
        onClose={() => setSoulCompanionOpen(false)}
      />
      <GroundZeroModFoundryModal
        open={groundZeroOpen}
        initialMode={groundZeroMode}
        initialInviteCode={initialInviteCode}
        authUser={authUser}
        onGoogleSignIn={onGoogleSignIn}
        onOpenLoreBible={onOpenLoreBible}
        onClose={() => setGroundZeroOpen(false)}
      />
      <DigiWonkaSplashAndDeliverableModal
        open={digiDropSplashOpen}
        initialTab={digiDropInitialTab}
        authUser={authUser}
        onCreateOmnihubAccountOnly={async () => {
          if (!authUser && onGoogleSignIn) {
            await onGoogleSignIn();
          }
        }}
        onClose={() => setDigiDropSplashOpen(false)}
        onOpenFullGroundZero={() => {
          setDigiDropSplashOpen(false);
          setGroundZeroMode('ground_zero');
          setGroundZeroOpen(true);
        }}
        onLoginAndActivateKey={async () => {
          if (!authUser && onGoogleSignIn) {
            await onGoogleSignIn();
          }
          setDigiDropSplashOpen(false);
          if (onOpenEnlistVault) onOpenEnlistVault();
        }}
      />
    </>
  );
}
