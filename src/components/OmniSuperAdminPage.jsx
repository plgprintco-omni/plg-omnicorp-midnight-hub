import React, { useState, useEffect, useCallback } from 'react';

export default function OmniSuperAdminPage({ user, onRefreshSaas }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');

  // Invite generator state
  const [invLabel, setInvLabel] = useState('IRL Co-Op Friend');
  const [invRole, setInvRole] = useState('coop_operative');
  const [invMod, setInvMod] = useState('solo_respawn');
  const [invMaxUses, setInvMaxUses] = useState(1);

  // New Theme Mod Forge state
  const [modTitle, setModTitle] = useState('');
  const [modPatron, setModPatron] = useState('');
  const [modBadge, setModBadge] = useState('⚡ OMNIVERSE MOD');
  const [modStory, setModStory] = useState('');
  const [modQuestsRaw, setModQuestsRaw] = useState('Reach Lv.15 in Target Skill | Phygital 3D Crest\nComplete 3 Co-Op Escrows | Tandem Guild Sigil');

  const authedFetch = useCallback(
    async (url, opts = {}) => {
      const tok = user && typeof user.getIdToken === 'function' ? await user.getIdToken() : '';
      const res = await fetch(url, {
        ...opts,
        headers: {
          'Content-Type': 'application/json',
          ...(opts.headers || {}),
          ...(tok ? { Authorization: 'Bearer ' + tok } : {})
        }
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Admin request failed');
      return data;
    },
    [user]
  );

  const loadAdminOverview = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const data = await authedFetch('/api/admin/overview');
      setOverview(data);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [authedFetch]);

  useEffect(() => {
    loadAdminOverview();
  }, [loadAdminOverview]);

  const handleMintInvite = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const out = await authedFetch('/api/admin/create-invite', {
        method: 'POST',
        body: JSON.stringify({
          label: invLabel,
          grantRole: invRole,
          themeModId: invMod,
          maxUses: Number(invMaxUses || 1)
        })
      });
      navigator.clipboard?.writeText(out.invite.code);
      setNotice('✓ Created & copied Invite Code: ' + out.invite.code + ' (' + out.invite.grantRole + ')');
      await loadAdminOverview();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleTenantPatch = async (uid, patch) => {
    setErr('');
    try {
      await authedFetch('/api/admin/update-tenant', {
        method: 'POST',
        body: JSON.stringify({ uid, ...patch })
      });
      setNotice('✓ Updated operative ' + uid);
      await loadAdminOverview();
      if (onRefreshSaas) await onRefreshSaas();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const handleSaveThemeMod = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const omniquests = modQuestsRaw
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line, i) => {
          const [t, r] = line.split('|').map((s) => s.trim());
          return { id: 'q-' + (i + 1), title: t || line, rewardBadge: r || 'OMNIcorp Phygital Badge' };
        });

      const out = await authedFetch('/api/admin/save-theme-mod', {
        method: 'POST',
        body: JSON.stringify({
          title: modTitle,
          patron: modPatron,
          badgeLabel: modBadge,
          storyline: modStory,
          omniquests
        })
      });
      setNotice('✓ Saved OMNIverse Theme Mod: ' + out.themeMod.title);
      setModTitle('');
      setModStory('');
      await loadAdminOverview();
      if (onRefreshSaas) await onRefreshSaas();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const tenants = overview?.tenants || [];
  const invites = overview?.invites || [];
  const mods = overview?.themeMods || [];
  const logs = overview?.auditLogs || [];

  return (
    <div className="space-y-6 font-mono text-zinc-100">
      {/* TOP COMMAND BANNER */}
      <section className="rounded-3xl border-2 border-amber-400/70 bg-gradient-to-br from-[#190e03] via-[#091225] to-[#160726] p-5 shadow-[0_0_55px_rgba(245,158,11,0.22)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/30 pb-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-amber-300 bg-amber-500/25 px-2.5 py-0.5 text-[10px] font-black tracking-widest text-amber-100">
                👑 PLG OMNICORP INC. // SUPER ADMIN SAAS COMMAND CENTER
              </span>
              <span className="rounded border border-emerald-400/60 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                HARD-LOCKED TO: plgprintco@gmail.com • AES-256-GCM VAULT ACTIVE
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-300">
              Manage Co-Op friend tenants, Trusted Peer Reviewers, 1-click Invite Codes, OMNIverse Theme Mods &amp; Storyline OMNIquests, 24/7 Cloud Cron slots, and commercial repo licensing.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAdminOverview}
            disabled={loading}
            className="rounded-xl border border-amber-300 bg-amber-500/25 px-4 py-2 text-xs font-black text-amber-100 hover:bg-amber-500/40"
          >
            {loading ? '↻ Syncing Control Plane...' : '↻ Refresh SaaS Control Plane'}
          </button>
        </div>

        {err && (
          <div className="rounded-xl border border-rose-400 bg-rose-950/50 px-3.5 py-2 text-xs text-rose-200">
            ✗ {err}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-emerald-400 bg-emerald-950/50 px-3.5 py-2 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        {/* KPI CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-cyan-400/40 bg-black/45 p-3.5">
            <div className="text-[10px] font-bold uppercase text-cyan-300">Total SaaS Accounts</div>
            <div className="mt-1 text-xl font-black text-white">{tenants.length}</div>
            <div className="text-[10px] text-zinc-400">
              Active Co-Op: {tenants.filter((t) => t.status === 'active').length}
            </div>
          </div>
          <div className="rounded-2xl border border-emerald-400/40 bg-black/45 p-3.5">
            <div className="text-[10px] font-bold uppercase text-emerald-300">Encrypted Key Vaults</div>
            <div className="mt-1 text-xl font-black text-emerald-200">
              {tenants.filter((t) => t.vaultSummary?.maskedMcityKey || t.role === 'super_admin').length}
            </div>
            <div className="text-[10px] text-zinc-400">Zero plaintext exposure (AES-256-GCM)</div>
          </div>
          <div className="rounded-2xl border border-violet-400/40 bg-black/45 p-3.5">
            <div className="text-[10px] font-bold uppercase text-violet-300">OMNIverse Theme Mods</div>
            <div className="mt-1 text-xl font-black text-violet-200">{mods.length}</div>
            <div className="text-[10px] text-zinc-400">Assignable Co-Op Storyline Packs</div>
          </div>
          <div className="rounded-2xl border border-amber-400/40 bg-black/45 p-3.5">
            <div className="text-[10px] font-bold uppercase text-amber-300">Repo &amp; SaaS License</div>
            <div className="mt-1 text-sm font-black text-amber-100">PROPRIETARY LOCKED</div>
            <div className="text-[10px] text-zinc-400">PLG OMNIcorp Inc. (Trusted Peer Review Only)</div>
          </div>
        </div>
      </section>

      {/* GRID: INVITE GENERATOR + THEME MOD FORGE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 1. CO-OP & PEER-REVIEW INVITE CODE GENERATOR */}
        <form
          onSubmit={handleMintInvite}
          className="rounded-3xl border border-cyan-500/40 bg-[#050c1d]/95 p-5 space-y-3.5 text-xs"
        >
          <div className="text-xs font-black uppercase tracking-wider text-cyan-200">
            🎟️ 1. Mint Co-Op Friend or Trusted Peer-Reviewer Invite Code
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Friend / Reviewer Label</label>
              <input
                type="text"
                value={invLabel}
                onChange={(e) => setInvLabel(e.target.value)}
                className="w-full rounded-xl border border-cyan-500/40 bg-black/50 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Account Access Tier</label>
              <select
                value={invRole}
                onChange={(e) => setInvRole(e.target.value)}
                className="w-full rounded-xl border border-cyan-500/40 bg-zinc-950 px-3 py-2 text-white"
              >
                <option value="coop_operative">🎮 Co-Op Operative (Full Hub minus Admin)</option>
                <option value="peer_reviewer">🔍 Trusted Peer Reviewer (Read-Only Audit)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Starting OMNIverse Theme Mod</label>
              <select
                value={invMod}
                onChange={(e) => setInvMod(e.target.value)}
                className="w-full rounded-xl border border-cyan-500/40 bg-zinc-950 px-3 py-2 text-white"
              >
                {mods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Max Redemptions</label>
              <input
                type="number"
                min={1}
                max={50}
                value={invMaxUses}
                onChange={(e) => setInvMaxUses(e.target.value)}
                className="w-full rounded-xl border border-cyan-500/40 bg-black/50 px-3 py-2 text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="rounded-xl border border-cyan-300 bg-cyan-500/25 px-4 py-2 text-xs font-black text-white hover:bg-cyan-500/40"
          >
            ⚡ Generate &amp; Copy Invite Code
          </button>

          <div className="max-h-48 overflow-y-auto space-y-1.5 pt-2 border-t border-cyan-500/20">
            {invites.map((inv) => (
              <div
                key={inv.code}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black/40 px-3 py-2 text-[11px]"
              >
                <div>
                  <span className="font-black text-amber-300">{inv.code}</span>{' '}
                  <span className="text-zinc-400">({inv.label})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-violet-500/20 px-2 py-0.5 text-[10px] text-violet-200">
                    {inv.grantRole} • {inv.themeModId}
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    {inv.usedCount || 0}/{inv.maxUses || 1} used
                  </span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(inv.code)}
                    className="rounded border border-cyan-500/40 px-2 py-0.5 text-[10px] text-cyan-200 hover:bg-cyan-500/20"
                  >
                    Copy
                  </button>
                </div>
              </div>
            ))}
          </div>
        </form>

        {/* 2. OMNIVERSE THEME MOD & CO-OP OMNIQUEST FORGE */}
        <form
          onSubmit={handleSaveThemeMod}
          className="rounded-3xl border border-violet-500/40 bg-[#0b071e]/95 p-5 space-y-3 text-xs"
        >
          <div className="text-xs font-black uppercase tracking-wider text-violet-200">
            🌌 2. Forge New OMNIverse Theme Mod &amp; Co-Op Storyline Quests
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={modTitle}
              onChange={(e) => setModTitle(e.target.value)}
              placeholder="Mod Title (e.g. Necro Shade Protocol)"
              className="rounded-xl border border-violet-500/40 bg-black/50 px-3 py-2 text-white"
            />
            <input
              type="text"
              value={modPatron}
              onChange={(e) => setModPatron(e.target.value)}
              placeholder="Story Patron (e.g. Respawn / Vik Von Doom)"
              className="rounded-xl border border-violet-500/40 bg-black/50 px-3 py-2 text-white"
            />
            <input
              type="text"
              value={modBadge}
              onChange={(e) => setModBadge(e.target.value)}
              placeholder="HUD Crest Badge"
              className="rounded-xl border border-violet-500/40 bg-black/50 px-3 py-2 text-white"
            />
          </div>
          <textarea
            rows={2}
            value={modStory}
            onChange={(e) => setModStory(e.target.value)}
            placeholder="Storyline brief shown inside recruited operative's hub..."
            className="w-full rounded-xl border border-violet-500/40 bg-black/50 p-3 text-white"
          />
          <div>
            <label className="block text-[10px] text-zinc-400 mb-1">
              Co-Op OMNIquests (one per line: <code>Quest Objective | Phygital Badge Reward</code>)
            </label>
            <textarea
              rows={3}
              value={modQuestsRaw}
              onChange={(e) => setModQuestsRaw(e.target.value)}
              className="w-full rounded-xl border border-violet-500/40 bg-black/50 p-2.5 text-[11px] text-violet-100"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl border border-violet-300 bg-violet-500/25 px-4 py-2 text-xs font-black text-white hover:bg-violet-500/40"
          >
            ✨ Publish Theme Mod to SaaS Catalog
          </button>
        </form>
      </div>

      {/* 3. TENANT & CO-OP OPERATIVE MANAGEMENT TABLE */}
      <section className="rounded-3xl border border-emerald-500/35 bg-[#041014]/95 p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-emerald-200">
            👥 3. SaaS Tenant Accounts, Co-Op Operatives &amp; Peer Reviewers ({tenants.length})
          </span>
          <span className="text-[10px] text-zinc-400">
            API keys are encrypted in omniUserKeyVault — even Admin view only displays masked 4-char tails
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-[10px] uppercase text-zinc-400">
                <th className="py-2 pr-3">Operative / Google Email</th>
                <th className="py-2 pr-3">Role &amp; Status</th>
                <th className="py-2 pr-3">Midnight City Agent &amp; Vault</th>
                <th className="py-2 pr-3">Assigned Theme Mod</th>
                <th className="py-2 pr-3">24/7 Cron</th>
                <th className="py-2">Admin Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {tenants.map((t) => (
                <tr key={t.uid} className="hover:bg-white/5">
                  <td className="py-2.5 pr-3">
                    <div className="font-black text-white">{t.displayName || 'Operative'}</div>
                    <div className="text-[10px] text-cyan-300">{t.email}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-200">
                      {t.role}
                    </span>
                    <div className="mt-1 text-[10px] text-zinc-400">Status: {t.status}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-[11px]">
                    {t.role === 'super_admin' ? (
                      <span className="text-amber-300 font-bold">DigiWonka • Founder Vault ✓</span>
                    ) : t.vaultSummary?.agentId ? (
                      <div>
                        <span className="font-bold text-emerald-300">
                          {t.vaultSummary.agentName || t.vaultSummary.agentId}
                        </span>
                        <div className="text-[10px] text-zinc-400">
                          Key: {t.vaultSummary.maskedMcityKey || 'Encrypted ✓'}
                        </div>
                      </div>
                    ) : (
                      <span className="text-zinc-500">Not linked yet</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">
                    <select
                      value={t.assignedThemeModId || 'omnicorp_standard'}
                      onChange={(e) => handleTenantPatch(t.uid, { assignedThemeModId: e.target.value })}
                      className="rounded-lg border border-violet-500/40 bg-zinc-950 px-2 py-1 text-[11px] text-violet-100"
                    >
                      {mods.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 pr-3">
                    <button
                      type="button"
                      onClick={() => handleTenantPatch(t.uid, { cron24x7Enabled: !t.cron24x7Enabled })}
                      className={
                        'rounded-lg border px-2.5 py-1 text-[10px] font-black ' +
                        (t.cron24x7Enabled
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-zinc-700 bg-zinc-900 text-zinc-400')
                      }
                    >
                      {t.cron24x7Enabled ? 'ON (24/7)' : 'OFF'}
                    </button>
                  </td>
                  <td className="py-2.5">
                    {t.email !== 'plgprintco@gmail.com' && (
                      <div className="flex flex-wrap gap-1.5">
                        {t.status !== 'active' ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleTenantPatch(t.uid, { status: 'active', role: 'coop_operative', cron24x7Enabled: true })
                            }
                            className="rounded-lg border border-emerald-400 bg-emerald-500/25 px-2.5 py-1 text-[10px] font-black text-emerald-100"
                          >
                            ✓ Approve Co-Op
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleTenantPatch(t.uid, { status: 'suspended', cron24x7Enabled: false })}
                            className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-2.5 py-1 text-[10px] font-bold text-rose-200"
                          >
                            Suspend
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleTenantPatch(t.uid, {
                              status: 'active',
                              role: t.role === 'peer_reviewer' ? 'coop_operative' : 'peer_reviewer'
                            })
                          }
                          className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-200"
                        >
                          {t.role === 'peer_reviewer' ? '-> Co-Op' : '-> Reviewer'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. SECURITY AUDIT TRAIL */}
      <section className="rounded-3xl border border-zinc-800 bg-black/60 p-4 space-y-2 text-xs">
        <div className="text-[11px] font-black uppercase text-zinc-300">
          🛡️ 4. Immutable Security &amp; Key Vault Audit Trail ({logs.length})
        </div>
        <div className="max-h-44 overflow-y-auto space-y-1 text-[11px]">
          {logs.map((lg) => (
            <div key={lg.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-900 py-1">
              <span className="text-cyan-300 font-bold">{lg.event}</span>
              <span className="text-zinc-300">{lg.actorEmail}</span>
              <span className="text-zinc-500">{lg.createdAt ? new Date(lg.createdAt).toLocaleString() : ''}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}