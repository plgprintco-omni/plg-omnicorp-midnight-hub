import React, { useState, useEffect } from 'react';

export default function XaoSenateAndCoopDrawer({ open, onClose, initialTab = 'xao', isFounder = false, authToken = '' }) {
  const [tab, setTab] = useState(initialTab);
  const [xaoData, setXaoData] = useState(null);
  const [xaoLoading, setXaoLoading] = useState(false);
  const [verifyAddr, setVerifyAddr] = useState('');
  const [verifyContract, setVerifyContract] = useState('0xF303c233c7f997E3978596D68a136f28044eCA0C');
  const [verifyOut, setVerifyOut] = useState(null);

  const [pins, setPins] = useState([]);
  const [draftPin, setDraftPin] = useState({
    sectorCode: 'SECTOR 74-N',
    title: '',
    coArchitect: 'Maestro Durante × DIGIWONKA',
    district: 'Night Street Corridor',
    x: 58,
    y: 44,
    loreNote: ''
  });
  const [pinSaveMsg, setPinSaveMsg] = useState('');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!open) return;
    setXaoLoading(true);
    fetch('/api/xrpl/xao-governance')
      .then((r) => r.json())
      .then((d) => setXaoData(d))
      .catch(() => {})
      .finally(() => setXaoLoading(false));

    fetch('/api/mcity/coop-holomap-pins')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.pins)) setPins(d.pins);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleVerifyAddress = async (e) => {
    e.preventDefault();
    if (!verifyAddr.trim()) return;
    setVerifyOut({ loading: true });
    try {
      const qs = new URLSearchParams({ address: verifyAddr.trim(), contract: verifyContract.trim() });
      const r = await fetch(`/api/xrpl/xao-verify?${qs.toString()}`);
      const d = await r.json();
      setVerifyOut(d);
    } catch (err) {
      setVerifyOut({ ok: false, error: String(err?.message || err) });
    }
  };

  const handleAddCoopPin = async (e) => {
    e.preventDefault();
    if (!draftPin.title.trim()) return;
    const localNew = {
      pinId: 'local-' + Date.now(),
      ...draftPin,
      coords: { x: Number(draftPin.x), y: Number(draftPin.y) },
      themeColor: '#39ff14',
      status: isFounder ? 'LIVE CO-OP PIN' : 'SESSION DRAFT'
    };
    setPins((prev) => [...prev, localNew]);

    if (isFounder && authToken) {
      try {
        const r = await fetch('/api/mcity/coop-holomap-pins', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify(draftPin)
        });
        const d = await r.json();
        setPinSaveMsg(d.ok ? '✅ Saved permanently to Firestore Holomap Registry!' : `⚠️ Local draft added (${d.error || 'auth check'})`);
      } catch {
        setPinSaveMsg('⚠️ Saved to local session board.');
      }
    } else {
      setPinSaveMsg('✅ Added to live Co-Op Mapping Canvas (Copy Brief below to share with Maestro!)');
    }
    setDraftPin((p) => ({ ...p, title: '', loreNote: '' }));
  };

  const copyMaestroBrief = () => {
    const lines = [
      '🗺️ **NIGHT STREET × HOLOMAP CO-OP CARTOGRAPHY DECK (DIGIWONKA × MAESTRO DURANTE)**',
      ...pins.map((p) => `• **${p.sectorCode} — ${p.title}** (${p.district} @ ${p.coords?.x},${p.coords?.y}) · *${p.coArchitect}* — ${p.loreNote}`)
    ];
    navigator.clipboard?.writeText(lines.join('\n'));
    setPinSaveMsg('📋 Copied full Maestro Co-Op Mapping Brief to clipboard!');
  };

  const prop74 = xaoData?.featuredGoldenProposal || {
    proposalNumber: 74,
    contract: '0xF303c233c7f997E3978596D68a136f28044eCA0C',
    totalVotes: 24,
    totalWeight: '45993'
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(7, 4, 16, 0.86)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 940, maxHeight: '90vh', overflowY: 'auto', background: 'linear-gradient(155deg, #1b0936 0%, #0d061a 55%, #1f0c3d 100%)', border: '2px solid #f5c542', boxShadow: '0 0 32px rgba(57, 255, 20, 0.25)', borderRadius: 16, padding: 20, color: '#f3e8ff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderBottom: '1px solid rgba(245,197,66,0.35)', paddingBottom: 12, marginBottom: 14 }}>
          <div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ background: 'linear-gradient(90deg,#f59e0b,#fde047)', color: '#1a0633', fontWeight: 900, fontSize: 11, padding: '3px 9px', borderRadius: 6 }}>GOLDEN TICKET #002 LIVE NODE</span>
              <span style={{ border: '1px solid #39ff14', color: '#39ff14', background: 'rgba(57,255,20,0.12)', fontWeight: 800, fontSize: 11, padding: '3px 9px', borderRadius: 6 }}>ZERO-CUSTODY // READ-ONLY</span>
            </div>
            <h2 style={{ margin: '6px 0 0', color: '#fde047', fontSize: 19 }}>
              {tab === 'xao' ? '🏛️ SECTOR 74-G // XRPL XAO GOVERNANCE SENATE' : '🗺️ MAESTRO × DIGIWONKA // HOLOMAP CO-OP STUDIO'}
            </h2>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setTab('xao')} style={{ padding: '7px 12px', borderRadius: 8, border: tab === 'xao' ? '1.5px solid #39ff14' : '1px solid #6b21a8', background: tab === 'xao' ? 'rgba(57,255,20,0.16)' : '#1a0b33', color: tab === 'xao' ? '#39ff14' : '#e9d5ff', fontWeight: 800, cursor: 'pointer' }}>🏛️ XAO Senate</button>
            <button onClick={() => setTab('coop')} style={{ padding: '7px 12px', borderRadius: 8, border: tab === 'coop' ? '1.5px solid #f5c542' : '1px solid #6b21a8', background: tab === 'coop' ? 'rgba(245,197,66,0.18)' : '#1a0b33', color: tab === 'coop' ? '#fde047' : '#e9d5ff', fontWeight: 800, cursor: 'pointer' }}>🐺 Maestro Co-Op Map</button>
            <button onClick={onClose} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #ef4444', background: 'rgba(239,68,68,0.15)', color: '#fca5a5', fontWeight: 900, cursor: 'pointer' }}>✕</button>
          </div>
        </div>

        {tab === 'xao' ? (
          <div>
            <div style={{ background: 'rgba(57,255,20,0.08)', border: '1px solid rgba(57,255,20,0.4)', borderRadius: 10, padding: 12, marginBottom: 14, fontSize: 12.5 }}>
              <strong style={{ color: '#39ff14' }}>HONEST LABELS &amp; PRIVACY DISCIPLINE (xao-governance-reader v0.4 spec):</strong> Aggregate tallies never enumerate or dox individual voter rolls. <code>support = 0 → YES</code> is displayed explicitly as an observed inference beside the raw value, proposal open/passing/final status is never overclaimed from event logs alone, and classic <code>r...</code> XRPL addresses return <code>mapping-unavailable</code>.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, marginBottom: 16 }}>
              <div style={{ background: '#17082e', border: '1.5px solid #d4a843', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 10, color: '#fde047', fontWeight: 800 }}>GOLDEN FIXTURE PROPOSAL</div>
                <div style={{ fontSize: 21, fontWeight: 900, color: '#fff', marginTop: 3 }}>Proposal #{prop74.proposalNumber}</div>
                <div style={{ fontSize: 11, color: '#c084fc' }}>XAO DAO • XRPL EVM Sidechain</div>
              </div>
              <div style={{ background: '#17082e', border: '1.5px solid #d4a843', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 10, color: '#fde047', fontWeight: 800 }}>AGGREGATE VOTES CAST</div>
                <div style={{ fontSize: 21, fontWeight: 900, color: '#39ff14', marginTop: 3 }}>{prop74.totalVotes} Votes</div>
                <div style={{ fontSize: 11, color: '#86efac' }}>Voter Roll Exposed: FALSE (Protected)</div>
              </div>
              <div style={{ background: '#17082e', border: '1.5px solid #d4a843', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 10, color: '#fde047', fontWeight: 800 }}>AGGREGATE VOTE WEIGHT</div>
                <div style={{ fontSize: 21, fontWeight: 900, color: '#fde047', marginTop: 3 }}>{Number(prop74.totalWeight || 45993).toLocaleString()}</div>
                <div style={{ fontSize: 11, color: '#e9d5ff' }}>support=0 (YES inferred)</div>
              </div>
              <div style={{ background: '#17082e', border: '1.5px solid #39ff14', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 10, color: '#39ff14', fontWeight: 800 }}>EXPLORER TELEMETRY</div>
                <div style={{ fontSize: 17, fontWeight: 900, color: '#fff', marginTop: 4 }}>
                  {xaoLoading ? 'SYNCING...' : xaoData?.explorerTelemetry?.reachable ? `ONLINE (${xaoData.explorerTelemetry.latencyMs}ms)` : 'GOLDEN CACHE'}
                </div>
                <div style={{ fontSize: 11, color: '#c084fc' }}>60s Read-Only Cache</div>
              </div>
            </div>

            <form onSubmit={handleVerifyAddress} style={{ background: '#150729', border: '1px solid #6b21a8', borderRadius: 12, padding: 14 }}>
              <div style={{ fontWeight: 900, color: '#fde047', fontSize: 13, marginBottom: 8 }}>
                🔎 ZERO-CUSTODY VOTE RECEIPT VERIFIER (Single Sidechain Address — No Wallet Connect)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8 }}>
                <input
                  value={verifyAddr}
                  onChange={(e) => setVerifyAddr(e.target.value)}
                  placeholder="0x... XRPL EVM address (or r... classic XRPL to test guardrail)"
                  style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid #7e22ce', background: '#0c041a', color: '#fff', fontSize: 12 }}
                />
                <input
                  value={verifyContract}
                  onChange={(e) => setVerifyContract(e.target.value)}
                  placeholder="Proposal Contract 0x..."
                  style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid #7e22ce', background: '#0c041a', color: '#86efac', fontSize: 12, fontFamily: 'monospace' }}
                />
                <button type="submit" style={{ padding: '9px 16px', borderRadius: 8, border: '1.5px solid #39ff14', background: 'rgba(57,255,20,0.18)', color: '#39ff14', fontWeight: 900, cursor: 'pointer' }}>
                  VERIFY
                </button>
              </div>
              {verifyOut && (
                <pre style={{ marginTop: 10, background: '#090314', border: '1px solid #39ff14', borderRadius: 8, padding: 10, fontSize: 11.5, color: '#86efac', whiteSpace: 'pre-wrap' }}>
                  {JSON.stringify(verifyOut, null, 2)}
                </pre>
              )}
            </form>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ fontSize: 12.5, color: '#e9d5ff' }}>
                Live Co-Op District &amp; Landmark Pinning Deck for <strong style={{ color: '#fde047' }}>Maestro Durante × DIGIWONKA</strong> (Night Street, LuckyHash Sector 74-E, XAO Senate &amp; BARÓMNIÉ).
              </div>
              <button onClick={copyMaestroBrief} style={{ padding: '7px 13px', borderRadius: 8, border: '1.5px solid #f5c542', background: 'rgba(245,197,66,0.18)', color: '#fde047', fontWeight: 900, cursor: 'pointer', fontSize: 12 }}>
                📋 Copy Discord Mapping Brief for Maestro
              </button>
            </div>

            <div style={{ position: 'relative', height: 220, background: 'radial-gradient(circle at 50% 50%, #241046 0%, #0b0418 100%)', border: '1.5px solid #a855f7', borderRadius: 12, marginBottom: 14, overflow: 'hidden' }}>
              <div style={{ position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(rgba(57,255,20,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(57,255,20,0.08) 1px, transparent 1px)', backgroundSize: '28px 28px' }} />
              {pins.map((p) => (
                <div
                  key={p.pinId}
                  title={`${p.sectorCode}: ${p.title} (${p.loreNote})`}
                  style={{
                    position: 'absolute',
                    left: `${p.coords?.x ?? 50}%`,
                    top: `${p.coords?.y ?? 50}%`,
                    transform: 'translate(-50%, -50%)',
                    background: 'rgba(15, 6, 30, 0.92)',
                    border: `1.5px solid ${p.themeColor || '#39ff14'}`,
                    boxShadow: `0 0 12px ${p.themeColor || '#39ff14'}`,
                    padding: '4px 8px',
                    borderRadius: 999,
                    fontSize: 10.5,
                    fontWeight: 800,
                    color: '#fff',
                    whiteSpace: 'nowrap'
                  }}
                >
                  📍 {p.sectorCode} · {p.title.slice(0, 22)}
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, marginBottom: 14 }}>
              {pins.map((p) => (
                <div key={p.pinId} style={{ background: '#16082c', border: '1px solid rgba(245,197,66,0.4)', borderRadius: 10, padding: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 900, color: p.themeColor || '#39ff14' }}>
                    <span>{p.sectorCode}</span>
                    <span>({p.coords?.x}, {p.coords?.y})</span>
                  </div>
                  <div style={{ fontWeight: 900, color: '#fde047', fontSize: 13, marginTop: 2 }}>{p.title}</div>
                  <div style={{ fontSize: 11, color: '#c084fc', marginBottom: 4 }}>{p.district} • {p.coArchitect}</div>
                  <div style={{ fontSize: 11.5, color: '#e9d5ff' }}>{p.loreNote}</div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddCoopPin} style={{ background: '#140726', border: '1px solid #f5c542', borderRadius: 12, padding: 12 }}>
              <div style={{ fontWeight: 900, color: '#39ff14', fontSize: 12.5, marginBottom: 8 }}>
                ➕ DROP NEW CO-OP HOLOMAP LANDMARK PIN
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 1fr 70px 70px', gap: 8, marginBottom: 8 }}>
                <input value={draftPin.sectorCode} onChange={(e) => setDraftPin({ ...draftPin, sectorCode: e.target.value })} placeholder="SECTOR" style={{ padding: 7, borderRadius: 6, background: '#0b0318', border: '1px solid #6b21a8', color: '#fde047', fontSize: 11.5 }} />
                <input value={draftPin.title} onChange={(e) => setDraftPin({ ...draftPin, title: e.target.value })} placeholder="Landmark Name (e.g. Maestro Soundstage)" style={{ padding: 7, borderRadius: 6, background: '#0b0318', border: '1px solid #6b21a8', color: '#fff', fontSize: 11.5 }} />
                <input value={draftPin.district} onChange={(e) => setDraftPin({ ...draftPin, district: e.target.value })} placeholder="District" style={{ padding: 7, borderRadius: 6, background: '#0b0318', border: '1px solid #6b21a8', color: '#e9d5ff', fontSize: 11.5 }} />
                <input type="number" min="5" max="95" value={draftPin.x} onChange={(e) => setDraftPin({ ...draftPin, x: Number(e.target.value) })} placeholder="X%" style={{ padding: 7, borderRadius: 6, background: '#0b0318', border: '1px solid #6b21a8', color: '#39ff14', fontSize: 11.5 }} />
                <input type="number" min="5" max="95" value={draftPin.y} onChange={(e) => setDraftPin({ ...draftPin, y: Number(e.target.value) })} placeholder="Y%" style={{ padding: 7, borderRadius: 6, background: '#0b0318', border: '1px solid #6b21a8', color: '#39ff14', fontSize: 11.5 }} />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input value={draftPin.loreNote} onChange={(e) => setDraftPin({ ...draftPin, loreNote: e.target.value })} placeholder="Lore & utility note (e.g. Live Night Street options floor / event spawn)..." style={{ flex: 1, padding: 8, borderRadius: 6, background: '#0b0318', border: '1px solid #6b21a8', color: '#fff', fontSize: 11.5 }} />
                <button type="submit" style={{ padding: '8px 16px', borderRadius: 8, border: '1.5px solid #39ff14', background: 'rgba(57,255,20,0.18)', color: '#39ff14', fontWeight: 900, cursor: 'pointer' }}>
                  PIN SECTOR
                </button>
              </div>
              {pinSaveMsg && <div style={{ marginTop: 8, fontSize: 11.5, color: '#fde047', fontWeight: 700 }}>{pinSaveMsg}</div>}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}