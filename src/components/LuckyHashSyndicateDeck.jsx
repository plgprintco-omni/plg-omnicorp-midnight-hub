import React, { useState } from 'react';

export default function LuckyHashSyndicateDeck({ agentName = 'DigiWonka', onOpenXaoSenate, onOpenCoopMap }) {
  const [serverSeed, setServerSeed] = useState('omni-syndicate-epoch-74-seed');
  const [clientSeed, setClientSeed] = useState('digiwonka-jabami-hand-01');
  const [nonce, setNonce] = useState(7);
  const [fairResult, setFairResult] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const runFairnessCheck = async (e) => {
    e.preventDefault();
    setVerifying(true);
    try {
      const qs = new URLSearchParams({
        serverSeed: serverSeed.trim(),
        clientSeed: clientSeed.trim(),
        nonce: String(nonce)
      });
      const r = await fetch(`/api/luckyhash/verify-fairness?${qs.toString()}`);
      const d = await r.json();
      setFairResult(d);
    } catch (err) {
      setFairResult({ ok: false, error: String(err?.message || err) });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div style={{ margin: '14px 0 18px', background: 'linear-gradient(150deg, #1a0612 0%, #120724 52%, #1f0a1c 100%)', border: '2px solid #f5c542', boxShadow: '0 0 24px rgba(239, 68, 68, 0.25), inset 0 0 0 1px rgba(57, 255, 20, 0.35)', borderRadius: 16, padding: 18, color: '#fef2f2' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, borderBottom: '1px solid rgba(245, 197, 66, 0.35)', paddingBottom: 12, marginBottom: 14 }}>
        <div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ background: 'linear-gradient(90deg, #dc2626, #991b1b)', color: '#fde047', border: '1px solid #fde047', fontWeight: 900, fontSize: 10.5, padding: '3px 9px', borderRadius: 6, letterSpacing: 1 }}>
              SECTOR 74-E // KAIJI × KAKEGURUI SYNDICATE LOUNGE
            </span>
            <span style={{ background: 'rgba(57, 255, 20, 0.12)', border: '1px solid #39ff14', color: '#39ff14', fontWeight: 800, fontSize: 10.5, padding: '3px 9px', borderRadius: 6 }}>
              100% NON-CUSTODIAL PARTNER BRIDGE
            </span>
          </div>
          <h3 style={{ margin: '8px 0 3px', fontSize: 20, color: '#fde047', letterSpacing: 0.5 }}>
            🎲 LUCKYHASH × NIGHTCASINO // PROVABLY FAIR SYNDICATE DECK
          </h3>
          <div style={{ fontSize: 12, color: '#e9d5ff' }}>
            Operative: <strong style={{ color: '#39ff14' }}>{agentName}</strong> • External Provably Fair Venue + Zero-Custody Companion Flair &amp; SHA-256 Hash Bench
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {onOpenXaoSenate && (
            <button onClick={onOpenXaoSenate} style={{ padding: '9px 13px', borderRadius: 10, border: '1.5px solid #39ff14', background: 'rgba(57,255,20,0.14)', color: '#39ff14', fontWeight: 900, fontSize: 12, cursor: 'pointer' }}>
              🏛️ XRPL XAO Senate
            </button>
          )}
          {onOpenCoopMap && (
            <button onClick={onOpenCoopMap} style={{ padding: '9px 13px', borderRadius: 10, border: '1.5px solid #c084fc', background: 'rgba(168,85,247,0.18)', color: '#e9d5ff', fontWeight: 900, fontSize: 12, cursor: 'pointer' }}>
              🗺️ Maestro Co-Op Pins
            </button>
          )}
          <a
            href="https://luckyhash.win/"
            target="_blank"
            rel="noopener noreferrer"
            style={{ padding: '9px 16px', borderRadius: 10, border: '2px solid #fde047', background: 'linear-gradient(90deg, #b91c1c, #dc2626)', color: '#fde047', fontWeight: 900, fontSize: 12.5, textDecoration: 'none', boxShadow: '0 0 14px rgba(220,38,38,0.55)' }}
          >
            ↗ LAUNCH LUCKYHASH.WIN (EXTERNAL)
          </a>
        </div>
      </div>

      <div style={{ background: 'rgba(20, 8, 38, 0.85)', border: '1px solid rgba(245, 197, 66, 0.45)', borderLeft: '4px solid #39ff14', borderRadius: 10, padding: '9px 12px', fontSize: 11.5, color: '#fde68a', marginBottom: 14 }}>
        <strong>⚖️ NON-CUSTODIAL SEPARATION GUARDRAIL (PLG OMNICORP COMPLIANCE):</strong> OMNIhub holds <strong>zero</strong> user deposits, processes <strong>zero</strong> wagers or Crystal bets, and never redeems cash or tokens. All gameplay occurs strictly on external partner venue <code>luckyhash.win</code> where permitted by local law (18+/21+). OMNIhub provides independent SHA-256 cryptographic seed verification and non-cash cosmetic Syndicate Holomap badges only.
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginBottom: 14 }}>
        <div style={{ background: '#170929', border: '1px solid #dc2626', borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 900, color: '#fca5a5' }}>TIER I • UNDERGROUND</div>
          <div style={{ fontSize: 15, fontWeight: 900, color: '#fde047', margin: '3px 0' }}>Espoir Survivor Crest</div>
          <div style={{ fontSize: 11.5, color: '#d8b4fe' }}>Cosmetic crimson Holomap ring • Non-cash companion milestone</div>
        </div>
        <div style={{ background: '#170929', border: '1px solid #f5c542', borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 900, color: '#fde047' }}>TIER II • HIGH COUNCIL</div>
          <div style={{ fontSize: 15, fontWeight: 900, color: '#39ff14', margin: '3px 0' }}>Jabami Crimson Aura</div>
          <div style={{ fontSize: 11.5, color: '#d8b4fe' }}>Unlocks Sector 74-E VIP Holomap beacon &amp; Night Street ticker tag</div>
        </div>
        <div style={{ background: '#170929', border: '1px solid #39ff14', borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 10, fontWeight: 900, color: '#39ff14' }}>TIER III • APEX</div>
          <div style={{ fontSize: 15, fontWeight: 900, color: '#fff', margin: '3px 0' }}>Golden Ticket Sovereign</div>
          <div style={{ fontSize: 11.5, color: '#d8b4fe' }}>HMAC-verified partner achievement • 0 Crystal / 0 cash custody</div>
        </div>
      </div>

      <form onSubmit={runFairnessCheck} style={{ background: '#110622', border: '1px solid #7e22ce', borderRadius: 12, padding: 13 }}>
        <div style={{ fontWeight: 900, fontSize: 12.5, color: '#39ff14', marginBottom: 8 }}>
          🔐 INDEPENDENT SHA-256 / HMAC PROVABLY FAIR ROUND VERIFIER
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 100px auto', gap: 8 }}>
          <input
            value={serverSeed}
            onChange={(e) => setServerSeed(e.target.value)}
            placeholder="Revealed Server Seed"
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #6b21a8', background: '#090314', color: '#fde047', fontSize: 12, fontFamily: 'monospace' }}
          />
          <input
            value={clientSeed}
            onChange={(e) => setClientSeed(e.target.value)}
            placeholder="Player Client Seed"
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #6b21a8', background: '#090314', color: '#fff', fontSize: 12, fontFamily: 'monospace' }}
          />
          <input
            type="number"
            min="0"
            value={nonce}
            onChange={(e) => setNonce(Number(e.target.value))}
            placeholder="Nonce"
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #6b21a8', background: '#090314', color: '#39ff14', fontSize: 12, fontFamily: 'monospace' }}
          />
          <button type="submit" disabled={verifying} style={{ padding: '8px 15px', borderRadius: 8, border: '1.5px solid #f5c542', background: 'rgba(245,197,66,0.2)', color: '#fde047', fontWeight: 900, cursor: 'pointer' }}>
            {verifying ? 'HASHING...' : 'VERIFY HASH'}
          </button>
        </div>
        {fairResult && (
          <div style={{ marginTop: 10, background: '#080211', border: '1px solid #39ff14', borderRadius: 8, padding: 10, fontSize: 11.5, fontFamily: 'monospace', color: '#86efac' }}>
            {fairResult.ok ? (
              <>
                <div><strong>Server Seed SHA-256:</strong> {fairResult.serverSeedHash}</div>
                <div><strong>HMAC-SHA256({fairResult.message}):</strong> {fairResult.hmacSha256}</div>
                <div style={{ marginTop: 4, color: '#fde047', fontSize: 13 }}>
                  <strong>Deterministic Roll:</strong> {fairResult.rollPercentile} / 100.00 • <strong>Tier:</strong> {fairResult.kaijiRank}
                </div>
              </>
            ) : (
              <span style={{ color: '#fca5a5' }}>{fairResult.error}</span>
            )}
          </div>
        )}
      </form>
    </div>
  );
}