import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  ShieldCheck,
  UserCheck,
  RefreshCw,
  Trash2,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  LogIn,
  LogOut,
  Radio,
  Terminal,
  Gem,
  Users,
  Lock,
  Unlock
} from 'lucide-react';
import {
  signInOmniOperator,
  signOutOmniAdmin,
  isSuperAdminOmni,
  subscribeToTenantNfcQueue
} from '../firebase';
import {
  fetchTenantProfile,
  saveTenantProfile,
  verifyOmnicorpGroupAndPaywall,
  payOmnicorpCrystalDues,
  rotateTenantNfcSecret,
  wipeTenantVault,
  decideQueuedNfcOffer,
  setActiveSaasTenantState
} from '../mcityApi';

export default function TenantVaultBar({ authUser, onTenantReady }) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);
  const [freshNfcSecret, setFreshNfcSecret] = useState('');
  const [copiedField, setCopiedField] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [savedKeyLast4, setSavedKeyLast4] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [queuedOffers, setQueuedOffers] = useState([]);

  const [form, setForm] = useState({
    callsign: '',
    agentId: '',
    mcityApiToken: '',
    geminiApiKey: '',
    nfcAutoPost: false,
    minNfcCrystalAsk: 35
  });

  const isSuperAdmin = Boolean(authUser && isSuperAdminOmni(authUser));

  useEffect(() => {
    if (!authUser) {
      setProfile(null);
      setQueuedOffers([]);
      setFreshNfcSecret('');
      setActiveSaasTenantState('', false);
      if (onTenantReady) onTenantReady(null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const data = await fetchTenantProfile(authUser);
        if (cancelled) return;
        setProfile(data.tenant);
        if (!data.tenant?.accessUnlocked && !isSuperAdminOmni(authUser)) {
          setExpanded(true);
        }
        setForm((prev) => ({
          ...prev,
          callsign: data.tenant?.callsign || '',
          agentId: data.tenant?.agentId || '',
          mcityApiToken: '',
          geminiApiKey: '',
          nfcAutoPost: Boolean(data.tenant?.nfcAutoPost),
          minNfcCrystalAsk: Number(data.tenant?.minNfcCrystalAsk || 35)
        }));
        if (onTenantReady) onTenantReady(data.tenant);
      } catch (err) {
        if (!cancelled) setErrorMsg(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    const unsubQueue = subscribeToTenantNfcQueue(authUser.uid, (rows) => {
      if (!cancelled) setQueuedOffers(rows.filter((r) => r.status === 'PENDING_ADMIN_APPROVAL'));
    });

    return () => {
      cancelled = true;
      unsubQueue();
    };
  }, [authUser]);

  const handleCopy = (label, text) => {
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(''), 1800);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    try {
      setLoading(true);
      const data = await saveTenantProfile(authUser, form);
      setProfile(data.tenant);
      if (data.generatedNfcSecret) {
        setFreshNfcSecret(data.generatedNfcSecret);
      }
      setForm((prev) => ({ ...prev, mcityApiToken: '', geminiApiKey: '' }));
      setStatusMsg('Character & encrypted API keys locked in. Complete Steps 2 & 3 below to unlock full OMNIhub + OMNImd access.');
      if (onTenantReady) onTenantReady(data.tenant);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyGroup = async (autoJoinGroup = false) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      setLoading(true);
      const data = await verifyOmnicorpGroupAndPaywall(authUser, { autoJoinGroup });
      setProfile(data.tenant);
      setStatusMsg(data.message || 'Verified Omnicorp group membership!');
      if (onTenantReady) onTenantReady(data.tenant);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePayDues = async (mode = 'auto_send') => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      setLoading(true);
      const data = await payOmnicorpCrystalDues(authUser, { mode });
      setProfile(data.tenant);
      setStatusMsg(data.message || 'Crystal dues settled to DigiWonka! Full OMNImd & OMNIhub unlocked.');
      if (onTenantReady) onTenantReady(data.tenant);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRotateNfc = async () => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      setLoading(true);
      const data = await rotateTenantNfcSecret(authUser);
      setFreshNfcSecret(data.nfcBridgeSecret);
      setProfile(data.tenant);
      setStatusMsg('Generated new 24-byte HMAC NFC secret. Copy it below (shown once).');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleWipe = async () => {
    if (!window.confirm('Wipe your stored Midnight City & Gemini keys from the server vault?')) {
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    try {
      setLoading(true);
      await wipeTenantVault(authUser);
      setProfile(null);
      setFreshNfcSecret('');
      setForm({
        callsign: '',
        agentId: '',
        mcityApiToken: '',
        geminiApiKey: '',
        nfcAutoPost: false,
        minNfcCrystalAsk: 35
      });
      setStatusMsg('All encrypted keys wiped from server vault.');
      if (onTenantReady) onTenantReady(null);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleQueueDecision = async (queueId, decision) => {
    setErrorMsg('');
    try {
      setLoading(true);
      await decideQueuedNfcOffer(authUser, queueId, decision);
      setStatusMsg(
        decision === 'approve'
          ? `Approved & posted NFC offer ${queueId} to Midnight City!`
          : `Rejected queued NFC offer ${queueId}.`
      );
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const webhookUrl = authUser
    ? `${window.location.origin}/api/nfc/scan/${authUser.uid}`
    : '';
  const duesRequired = Number(profile?.duesAmountCrystals || 100);
  const treasuryCallsign = profile?.treasuryCallsign || 'DigiWonka';
  const isUnlocked = Boolean(isSuperAdmin || profile?.accessUnlocked);

  return (
    <div className="mx-auto mb-4 max-w-7xl px-4 pt-3 sm:px-6">
      <div className="rounded-2xl border border-cyan-500/35 bg-slate-950/90 p-4 shadow-[0_0_30px_rgba(6,182,212,0.14)] backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                isUnlocked
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-400/50 bg-amber-500/15 text-amber-300'
              }`}
            >
              {isUnlocked ? <Unlock className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold tracking-wider text-white uppercase">
                  OMNIhub SaaS Character Gate &amp; Key Vault
                </span>
                {isSuperAdmin && (
                  <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    FOUNDER / TREASURY ({treasuryCallsign})
                  </span>
                )}
                {isUnlocked ? (
                  <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    OMNICORP VERIFIED • OMNImd + HUB UNLOCKED
                  </span>
                ) : (
                  <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                    GATE: Join &apos;Omnicorp&apos; + {duesRequired} Crystal Dues to {treasuryCallsign}
                  </span>
                )}
                {queuedOffers.length > 0 && (
                  <span className="rounded-full border border-fuchsia-400/50 bg-fuchsia-500/20 px-2.5 py-0.5 text-[11px] font-bold text-fuchsia-200">
                    {queuedOffers.length} NFC Tap{queuedOffers.length > 1 ? 's' : ''} Queued
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Link your Midnight City character, verify in-game <strong className="text-cyan-300">Omnicorp</strong> group membership, and settle <strong className="text-emerald-300">{duesRequired} Crystals</strong> to <strong>{treasuryCallsign}</strong> to unlock your <code className="text-cyan-300">OMNImd</code> package &amp; 5-Slot Executor.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!authUser ? (
              <button
                type="button"
                onClick={async () => {
                  setErrorMsg('');
                  try {
                    await signInOmniOperator();
                    setExpanded(true);
                  } catch (err) {
                    setErrorMsg(err.message);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-500/20 px-3.5 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/30"
              >
                <LogIn className="h-4 w-4" />
                Sign In With Google (Unlock Character)
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-slate-900 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:border-cyan-400"
                >
                  <UserCheck className="h-4 w-4" />
                  {expanded ? 'Hide Gate & Vault' : isUnlocked ? 'Character & Keys' : 'Complete Unlock Steps'}
                  {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => signOutOmniAdmin()}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-300 hover:border-rose-500/50 hover:text-rose-200"
                  title="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
            {statusMsg}
          </div>
        )}

        {/* 3-Step In-Game Omnicorp Membership + Crystal Treasury Paywall Checklist */}
        {authUser && !isSuperAdmin && (
          <div className="mt-3 grid gap-2.5 md:grid-cols-3">
            <div
              className={`rounded-xl border p-3 text-xs ${
                profile?.configured
                  ? 'border-emerald-500/40 bg-emerald-950/20'
                  : 'border-slate-800 bg-slate-900/70'
              }`}
            >
              <div className="flex items-center justify-between font-bold text-white">
                <span className="flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-cyan-400" />
                  1. Link Agent &amp; Key
                </span>
                <span className={profile?.configured ? 'text-emerald-300' : 'text-amber-300'}>
                  {profile?.configured ? 'READY' : 'PENDING'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Save your Midnight City Agent ID &amp; room terminal <code>api</code> key below.
              </p>
            </div>

            <div
              className={`rounded-xl border p-3 text-xs ${
                profile?.groupVerified
                  ? 'border-emerald-500/40 bg-emerald-950/20'
                  : 'border-slate-800 bg-slate-900/70'
              }`}
            >
              <div className="flex items-center justify-between font-bold text-white">
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-cyan-400" />
                  2. In-Game Group: Omnicorp
                </span>
                <span className={profile?.groupVerified ? 'text-emerald-300' : 'text-amber-300'}>
                  {profile?.groupVerified ? 'IN OMNICORP' : 'UNVERIFIED'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Prompt agent: <code className="text-cyan-300">Join the group &apos;Omnicorp&apos;</code> or auto-join below.
              </p>
              {profile?.configured && !profile?.groupVerified && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleVerifyGroup(true)}
                    className="rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    1-Click Join &amp; Verify
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleVerifyGroup(false)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-400"
                  >
                    Re-Check Group
                  </button>
                </div>
              )}
            </div>

            <div
              className={`rounded-xl border p-3 text-xs ${
                profile?.duesPaid
                  ? 'border-emerald-500/40 bg-emerald-950/20'
                  : 'border-slate-800 bg-slate-900/70'
              }`}
            >
              <div className="flex items-center justify-between font-bold text-white">
                <span className="flex items-center gap-1.5">
                  <Gem className="h-3.5 w-3.5 text-emerald-400" />
                  3. Send {duesRequired} Crystals
                </span>
                <span className={profile?.duesPaid ? 'text-emerald-300' : 'text-amber-300'}>
                  {profile?.duesPaid ? 'PAID' : `${duesRequired}c DUE`}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                One-time Crystal send to <strong>{treasuryCallsign}</strong> unlocks your OMNImd bundle &amp; SaaS Hub.
              </p>
              {profile?.configured && !profile?.duesPaid && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={loading || !profile?.groupVerified}
                    onClick={() => handlePayDues('auto_send')}
                    className="rounded-lg border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40"
                    title={!profile?.groupVerified ? 'Verify Omnicorp group membership in Step 2 first' : ''}
                  >
                    Send {duesRequired}c to {treasuryCallsign}
                  </button>
                  <button
                    type="button"
                    disabled={loading || !profile?.groupVerified}
                    onClick={() => handlePayDues('verify_existing')}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-400 disabled:opacity-40"
                  >
                    Verify Manual Send
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {authUser && queuedOffers.length > 0 && (
          <div className="mt-3 space-y-2 rounded-xl border border-fuchsia-500/40 bg-fuchsia-950/25 p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-fuchsia-200 uppercase">
              <Radio className="h-4 w-4" />
              Pending Phygital NFC Trade Approvals ({queuedOffers.length})
            </div>
            {queuedOffers.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-fuchsia-500/30 bg-slate-950/80 px-3 py-2 text-xs"
              >
                <span className="text-slate-200">
                  Tag <code className="text-cyan-300">{item.tagUid}</code> -&gt; Offer{' '}
                  <strong>
                    {item.offer?.giveQuantity}x {item.offer?.giveItemId}
                  </strong>{' '}
                  for <strong className="text-emerald-300">{item.offer?.wantQuantity} Crystal</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQueueDecision(item.id, 'approve')}
                    className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 font-bold text-emerald-200 hover:bg-emerald-500/30"
                  >
                    Approve &amp; Post
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleQueueDecision(item.id, 'reject')}
                    className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-rose-200 hover:bg-rose-500/25"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {authUser && expanded && (
          <form onSubmit={handleSave} className="mt-4 border-t border-slate-800 pt-4">
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-cyan-500/25 bg-cyan-950/20 px-3 py-2 text-xs text-cyan-100">
              <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <div>
                <strong>Where to grab your Agent ID &amp; API Key:</strong> Open{' '}
                <a
                  href="https://midnight.city"
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-cyan-400"
                >
                  Midnight City
                </a>
                , enter your room, click your <strong>Room Terminal</strong>, type{' '}
                <code className="rounded bg-slate-900 px-1.5 py-0.5 text-cyan-300">api</code>, and paste them below.
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300 uppercase">
                  Character Callsign
                </label>
                <input
                  type="text"
                  maxLength={28}
                  placeholder="e.g. Sxght"
                  value={form.callsign}
                  onChange={(e) => setForm({ ...form, callsign: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300 uppercase">
                  Midnight City Agent ID
                </label>
                <input
                  type="text"
                  maxLength={64}
                  required={!profile?.agentId}
                  placeholder="e.g. user-agent-xxxxxxxx"
                  value={form.agentId}
                  onChange={(e) => setForm({ ...form, agentId: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300 uppercase">
                  Midnight City API Key (Room Terminal -&gt; <code className="text-cyan-300">api</code>)
                </label>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder={
                    profile?.hasMcityToken
                      ? `Saved (${profile.maskedMcityToken}) — paste new key only to replace`
                      : 'Paste your Midnight City Agent API Key'
                  }
                  value={form.mcityApiToken}
                  onChange={(e) => setForm({ ...form, mcityApiToken: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-emerald-200 focus:border-cyan-400 focus:outline-none"
                />
            <p className="mt-1.5 text-[11px] text-amber-300/95 leading-snug">Server custody notice: Our server holds your encrypted City key (dedicated Secret Manager AES-256-GCM) and can use it for your actions; project admins with secret access could decrypt stored keys.</p>
                  {savedKeyLast4 && (
                    <span className="ml-2 inline-block rounded bg-emerald-500/15 border border-emerald-400/40 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                      Vaulted Key: ••••{savedKeyLast4}
                    </span>
                  )}/p>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300 uppercase">
                  Personal Gemini API Key (Optional BYOK — 60/hr AI Synthesis)
                </label>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder={
                    profile?.hasCustomGeminiKey
                      ? `Saved (${profile.maskedGeminiKey}) — leave blank to keep`
                      : 'Optional: AIza... (blank uses shared OMNICorp tier once unlocked)'
                  }
                  value={form.geminiApiKey}
                  onChange={(e) => setForm({ ...form, geminiApiKey: e.target.value })}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-amber-200 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs">
              <label className="flex items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={form.nfcAutoPost}
                  onChange={(e) => setForm({ ...form, nfcAutoPost: e.target.checked })}
                  className="rounded border-slate-600 bg-slate-800 text-cyan-400"
                />
                Auto-post verified NFC surplus taps (unchecked = queue for 1-click approval)
              </label>

              <div className="flex items-center gap-2">
                <span className="text-slate-400">Min NFC Bundle Ask (Crystal):</span>
                <input
                  type="number"
                  min={35}
                  max={100000}
                  value={form.minNfcCrystalAsk}
                  onChange={(e) =>
                    setForm({ ...form, minNfcCrystalAsk: Math.max(35, Number(e.target.value) || 35) })
                  }
                  className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center font-mono text-xs text-cyan-200"
                />
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-300">Your Personal NFC Webhook URL: </span>
                  <code className="text-cyan-300">{webhookUrl}</code>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy('url', webhookUrl)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-200 hover:border-cyan-400"
                  >
                    {copiedField === 'url' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy URL
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleRotateNfc}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-500/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {profile?.hasNfcSecret ? 'Rotate NFC Secret' : 'Generate NFC Secret'}
                  </button>
                </div>
              </div>

              {freshNfcSecret && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/50 bg-amber-950/40 px-3 py-2">
                  <div className="font-mono text-[11px] text-amber-200">
                    NEW HMAC SECRET (Copy now — shown once): <strong>{freshNfcSecret}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('secret', freshNfcSecret)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100"
                  >
                    {copiedField === 'secret' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy Secret
                  </button>
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/60 bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {loading ? 'Encrypting & Saving...' : 'Save Character & Encrypt Keys'}
              </button>

              {profile?.configured && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleWipe}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Disconnect &amp; Wipe Keys
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}