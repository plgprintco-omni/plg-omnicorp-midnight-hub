import React, { useState } from 'react';

export default function OmniSaasAuthAndKeyModal({
  open,
  onClose,
  user,
  saasState,
  onGoogleSignIn,
  onSignOut,
  onRefreshSaas
}) {
  const [inviteCode, setInviteCode] = useState('');
  const [agentId, setAgentId] = useState(saasState?.keyVaultStatus?.agentId || '');
  const [agentName, setAgentName] = useState(saasState?.keyVaultStatus?.agentName || '');
  const [mcityApiKey, setMcityApiKey] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  if (!open) return null;

  const isSuperAdmin = Boolean(saasState?.authUser?.isSuperAdmin);
  const profile = saasState?.profile || {};
  const vault = saasState?.keyVaultStatus || {};
  const isActivated = isSuperAdmin || profile.status === 'active';

  async function authedPost(url, payload) {
    const tok = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : '';
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(tok ? { Authorization: 'Bearer ' + tok } : {})
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  const handleRedeemInvite = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const out = await authedPost('/api/saas/redeem-invite', { inviteCode });
      setMsg('✓ Co-Op Account Activated (' + out.role + ')! Now link your Midnight City API key below.');
      setInviteCode('');
      if (onRefreshSaas) await onRefreshSaas();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVaultKeys = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const out = await authedPost('/api/saas/vault/save-keys', {
        agentId: agentId || vault.agentId,
        agentName: agentName || vault.agentName,
        mcityApiKey,
        geminiApiKey
      });
      // Immediately wipe raw inputs from React memory after server AES-256-GCM encryption!
      setMcityApiKey('');
      setGeminiApiKey('');
      setMsg('🔒 ' + out.message);
      if (onRefreshSaas) await onRefreshSaas();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const handleClearKeys = async () => {
    if (!window.confirm('Remove your encrypted keys from the OMNIhub server vault?')) return;
    setBusy(true);
    setErr('');
    try {
      await authedPost('/api/saas/vault/clear-keys', {});
      setMsg('Vault cleared. You can re-enter new keys anytime.');
      if (onRefreshSaas) await onRefreshSaas();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-md font-mono">
      <div className="w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-cyan-400/80 bg-gradient-to-br from-[#040917] via-[#071229] to-[#120724] text-zinc-100 shadow-[0_0_65px_rgba(34,211,238,0.35)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/30 bg-[#030714] px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded border border-cyan-300 bg-cyan-500/20 px-2.5 py-0.5 text-[10px] font-black tracking-widest text-cyan-100">
                🔐 OMNICORP CO-OP SAAS ACCOUNT &amp; AES-256 KEY VAULT
              </span>
              {isSuperAdmin && (
                <span className="rounded border border-amber-300 bg-amber-500/25 px-2 py-0.5 text-[10px] font-black text-amber-100">
                  👑 SUPER ADMIN (plgprintco@gmail.com)
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-zinc-400">
              Zero-exposure server encryption: keys are encrypted via AES-256-GCM on Cloud Functions and never stored in browser storage, .env commits, or client DB reads.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs font-black text-zinc-200 hover:border-cyan-400"
          >
            ✕ Close
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
          {!user ? (
            <div className="rounded-2xl border border-cyan-400/40 bg-[#061024] p-5 text-center space-y-3">
              <div className="text-sm font-black text-white">
                Sign in with Google to Launch Your Isolated Midnight City Co-Op Hub
              </div>
              <p className="text-xs text-zinc-300 max-w-lg mx-auto">
                Play Midnight City in co-op tandem with PLG OMNIcorp — your own character, encrypted key vault, 24/7 skill scheduler, Trade Hall desk, and assigned OMNIverse Theme Mod.
              </p>
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-cyan-300 bg-gradient-to-r from-cyan-500/35 to-violet-500/35 px-6 py-2.5 text-xs font-black text-white shadow-[0_0_25px_rgba(34,211,238,0.4)] hover:brightness-125"
              >
                <span>🔑 Sign In with Google</span>
              </button>
            </div>
          ) : (
            <>
              {/* SIGNED-IN IDENTITY BAR */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-black/45 p-3.5">
                <div className="flex items-center gap-3">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="" className="h-9 w-9 rounded-full border border-cyan-400" />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full border border-cyan-400 bg-cyan-500/20 font-black">
                      {(user.email || 'O')[0].toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="font-black text-white">{user.displayName || user.email}</div>
                    <div className="text-[11px] text-cyan-300">
                      {user.email} • Role:{' '}
                      <strong className="uppercase text-emerald-300">
                        {isSuperAdmin ? 'SUPER ADMIN' : profile.role || 'pending'}
                      </strong>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="rounded-xl border border-rose-500/50 bg-rose-950/40 px-3 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-900/60"
                >
                  Sign Out
                </button>
              </div>

              {err && (
                <div className="rounded-xl border border-rose-400/60 bg-rose-950/50 px-3.5 py-2.5 text-rose-200">
                  ✗ {err}
                </div>
              )}
              {msg && (
                <div className="rounded-xl border border-emerald-400/60 bg-emerald-950/50 px-3.5 py-2.5 text-emerald-200">
                  {msg}
                </div>
              )}

              {/* STEP 1 FOR NEW FRIENDS: REDEEM CO-OP INVITE CODE */}
              {!isActivated && (
                <form
                  onSubmit={handleRedeemInvite}
                  className="rounded-2xl border-2 border-amber-400/60 bg-[#171005]/90 p-4 space-y-2.5"
                >
                  <div className="text-xs font-black uppercase text-amber-200">
                    🎟️ Step 1: Enter Your OMNIcorp Co-Op or Peer-Review Invite Code
                  </div>
                  <p className="text-[11px] text-zinc-300">
                    Ask Rondu (DigiWonka) for your personal Co-Op Invite Code (e.g. <code>OMNI-COOP-XXXX</code>), or wait for Super Admin 1-click approval.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      placeholder="OMNI-COOP-XXXXXX"
                      className="flex-1 rounded-xl border border-amber-400/50 bg-black/60 px-3 py-2 text-xs font-black text-amber-100 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !inviteCode.trim()}
                      className="rounded-xl border border-amber-300 bg-amber-500/30 px-4 py-2 text-xs font-black text-white hover:bg-amber-500/45 disabled:opacity-50"
                    >
                      {busy ? 'Activating...' : 'Unlock Co-Op Hub ▸'}
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: USER-FRIENDLY AES-256-GCM ENCRYPTED API KEY VAULT */}
              {isActivated && profile.role !== 'peer_reviewer' && (
                <form
                  onSubmit={handleSaveVaultKeys}
                  className="rounded-2xl border border-emerald-400/45 bg-[#041413]/90 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase text-emerald-200">
                      🔒 Personal Encrypted API Key Vault (AES-256-GCM • .env Safe)
                    </span>
                    <span className="rounded border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                      {vault.configured
                        ? '✓ Linked: ' + (vault.agentName || vault.agentId) + ' (' + (vault.maskedMcityKey || 'Active') + ')'
                        : 'Pending Key Setup'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-cyan-200 mb-1">
                        Midnight City Agent ID *
                      </label>
                      <input
                        type="text"
                        value={agentId}
                        onChange={(e) => setAgentId(e.target.value)}
                        placeholder={vault.agentId || 'user-agent-...'}
                        className="w-full rounded-xl border border-cyan-500/40 bg-black/60 px-3 py-2 text-xs text-white focus:border-cyan-300 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-cyan-200 mb-1">
                        Character Display Name
                      </label>
                      <input
                        type="text"
                        value={agentName}
                        onChange={(e) => setAgentName(e.target.value)}
                        placeholder={vault.agentName || 'Auto-detected on verify'}
                        className="w-full rounded-xl border border-cyan-500/40 bg-black/60 px-3 py-2 text-xs text-white focus:border-cyan-300 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-bold uppercase text-emerald-200">
                        Midnight City Observer Bearer / Skill API Key *
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowKey((v) => !v)}
                        className="text-[10px] text-cyan-300 underline"
                      >
                        {showKey ? 'Hide Keys' : 'Show While Typing'}
                      </button>
                    </div>
                    <input
                      type={showKey ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck="false"
                      value={mcityApiKey}
                      onChange={(e) => setMcityApiKey(e.target.value)}
                      placeholder={
                        vault.maskedMcityKey
                          ? 'Stored securely (' + vault.maskedMcityKey + ') — paste new key only to rotate'
                          : 'Paste your Midnight City API Key...'
                      }
                      className="w-full rounded-xl border border-emerald-500/45 bg-black/60 px-3 py-2 text-xs text-emerald-100 focus:border-emerald-300 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-violet-200 mb-1">
                      Personal Gemini API Key (Optional — For Your Agent AI Architect)
                    </label>
                    <input
                      type={showKey ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck="false"
                      value={geminiApiKey}
                      onChange={(e) => setGeminiApiKey(e.target.value)}
                      placeholder={
                        vault.maskedGeminiKey
                          ? 'Stored securely (' + vault.maskedGeminiKey + ') — paste new key only to rotate'
                          : 'AIza... (optional — encrypted in server vault)'
                      }
                      className="w-full rounded-xl border border-violet-500/40 bg-black/60 px-3 py-2 text-xs text-violet-100 focus:border-violet-300 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-zinc-400">
                      🛡️ Zero localStorage • Zero client Firestore read • Immediate memory wipe on save
                    </span>
                    <div className="flex items-center gap-2">
                      {vault.hasCustomVaultKey && (
                        <button
                          type="button"
                          onClick={handleClearKeys}
                          disabled={busy}
                          className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-[11px] font-bold text-rose-200 hover:bg-rose-900/50"
                        >
                          Wipe Vault
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-600 to-cyan-600 px-4 py-2 text-xs font-black text-white shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:brightness-110 disabled:opacity-50"
                      >
                        {busy ? '🔒 Encrypting & Verifying...' : '🔒 Verify & Lock in Encrypted Vault'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* ASSIGNED OMNIVERSE THEME MOD & CO-OP OMNIQUESTS CARD */}
              {saasState?.activeThemeMod && (
                <div className="rounded-2xl border border-violet-400/45 bg-[#0c0720]/90 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-violet-200">
                      🎮 Active OMNIverse Theme Mod: {saasState.activeThemeMod.title}
                    </span>
                    <span className="rounded border border-violet-300/60 bg-violet-500/20 px-2 py-0.5 text-[10px] font-black text-violet-100">
                      {saasState.activeThemeMod.badgeLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    {saasState.activeThemeMod.storyline}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    {(saasState.activeThemeMod.omniquests || []).map((q) => (
                      <div key={q.id} className="rounded-xl border border-violet-500/30 bg-black/40 p-2.5">
                        <div className="text-[11px] font-bold text-white">{q.title}</div>
                        <div className="mt-1 text-[10px] text-amber-300">🏅 {q.rewardBadge}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}