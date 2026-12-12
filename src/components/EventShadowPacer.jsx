// src/components/EventShadowPacer.jsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  CITY_BOOK_LINKS,
  EVENT_PRESETS,
  calculateShadowPacePlan,
  buildEventPaceMarkdown,
  buildOmnihubExports,
  getNextEventOccurrence,
} from '../utils/cityEventPacer';

export default function EventShadowPacer({ defaultAgent = 'DigiWonka' }) {
  const [presetId, setPresetId] = useState('pup-patrol');
  const [agentName, setAgentName] = useState(defaultAgent);
  const [customTarget, setCustomTarget] = useState('');
  const [targetCadenceSec, setTargetCadenceSec] = useState(24);
  const [trailOffsetSec, setTrailOffsetSec] = useState(4);
  const [paceMultiplier, setPaceMultiplier] = useState(1.0);
  const [totalLegs, setTotalLegs] = useState(12);

  // Hydrate deep-link query params from NFC OMNIcard taps (?tab=pacer&event=pig-chase&target=Guinea+Pig&tick=15&offset=1)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const evParam = params.get('event');
    const targetParam = params.get('target');
    const tickParam = Number(params.get('tick'));
    const offsetParam = Number(params.get('offset'));

    if (evParam && EVENT_PRESETS.some((p) => p.id === evParam)) {
      const found = EVENT_PRESETS.find((p) => p.id === evParam);
      setPresetId(found.id);
      setTargetCadenceSec(found.targetCadenceSec);
      setTrailOffsetSec(found.idealTrailOffsetSec);
      setTotalLegs(found.defaultLegs);
    }
    if (targetParam) setCustomTarget(targetParam);
    if (!Number.isNaN(tickParam) && tickParam >= 3) setTargetCadenceSec(tickParam);
    if (!Number.isNaN(offsetParam) && offsetParam >= 0) setTrailOffsetSec(offsetParam);
  }, []);

  const [memeCoinsInBag, setMemeCoinsInBag] = useState(1);
  const [oreInBag, setOreInBag] = useState(0);
  const [logsInBag, setLogsInBag] = useState(0);
  const [foodStackAvailable, setFoodStackAvailable] = useState(140);
  const [copiedKey, setCopiedKey] = useState('');

  const handleSelectPreset = (preset) => {
    setPresetId(preset.id);
    setCustomTarget('');
    setTargetCadenceSec(preset.targetCadenceSec);
    setTrailOffsetSec(preset.idealTrailOffsetSec);
    setTotalLegs(preset.defaultLegs);
    setPaceMultiplier(1.0);
  };

  const plan = useMemo(
    () =>
      calculateShadowPacePlan({
        presetId,
        agentName,
        customTargetName: customTarget,
        targetCadenceSec,
        trailOffsetSec,
        paceMultiplier,
        totalLegs,
        foodStackAvailable,
        memeCoinsInBag,
        oreInBag,
        logsInBag,
      }),
    [
      presetId,
      agentName,
      customTarget,
      targetCadenceSec,
      trailOffsetSec,
      paceMultiplier,
      totalLegs,
      foodStackAvailable,
      memeCoinsInBag,
      oreInBag,
      logsInBag,
    ]
  );

  const mdExport = useMemo(() => buildEventPaceMarkdown(plan), [plan]);
  const hubExports = useMemo(() => buildOmnihubExports(plan), [plan]);

  const copyText = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch (err) {
      console.error('Clipboard copy failed:', err);
    }
  };

  const cardStyle = {
    background: 'rgba(8, 15, 30, 0.88)',
    border: '1px solid rgba(34, 211, 238, 0.28)',
    borderRadius: '16px',
    padding: '20px',
    color: '#e2e8f0',
    marginBottom: '20px',
    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45)',
  };

  return (
    <section style={{ maxWidth: '1240px', margin: '24px auto', padding: '0 16px', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={cardStyle}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div>
            <span
              style={{
                display: 'inline-block',
                padding: '3px 10px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                background: 'rgba(34, 211, 238, 0.14)',
                border: '1px solid rgba(34, 211, 238, 0.4)',
                color: '#67e8f9',
              }}
            >
              City Book Live Event Radar • OMNI Shadow-Pace Forge
            </span>
            <h2 style={{ margin: '8px 0 4px', fontSize: '24px', fontWeight: 800, color: '#ffffff' }}>
              City Events &amp; Runner Shadow Pacer (Pup Patrol &amp; Pig Chase)
            </h2>
            <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8' }}>
              Synced to{' '}
              <a href={CITY_BOOK_LINKS.events} target="_blank" rel="noreferrer" style={{ color: '#38bdf8', textDecoration: 'underline' }}>
                halfhand.dev/city/events/
              </a>{' '}
              &amp;{' '}
              <a href={CITY_BOOK_LINKS.home} target="_blank" rel="noreferrer" style={{ color: '#38bdf8', textDecoration: 'underline' }}>
                City Book Tested-in-Play
              </a>{' '}
              weight &amp; cadence telemetry.
            </p>
          </div>

          <select
            value={agentName}
            onChange={(e) => setAgentName(e.target.value)}
            style={{
              background: '#0f172a',
              color: '#67e8f9',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              borderRadius: '10px',
              padding: '8px 12px',
              fontSize: '13px',
              fontWeight: 700,
            }}
          >
            <option value="DigiWonka">DigiWonka (Hacking Lv21 • OMNICorp)</option>
            <option value="Vik Von Doom">Vik Von Doom (OMNI Agent)</option>
          </select>
        </div>

        {/* Event Preset Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px', marginTop: '18px' }}>
          {EVENT_PRESETS.map((ev) => {
            const next = getNextEventOccurrence(ev.dailyHourUtc, ev.dailyMinuteUtc);
            const active = presetId === ev.id;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => handleSelectPreset(ev)}
                style={{
                  textAlign: 'left',
                  padding: '16px',
                  borderRadius: '14px',
                  cursor: 'pointer',
                  background: active ? 'rgba(8, 51, 68, 0.55)' : 'rgba(15, 23, 42, 0.75)',
                  border: active ? '1.5px solid #22d3ee' : '1px solid rgba(148, 163, 184, 0.2)',
                  color: '#f8fafc',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '15px' }}>{ev.title}</strong>
                  <span
                    style={{
                      background: 'rgba(16, 185, 129, 0.18)',
                      color: '#6ee7b7',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: 700,
                    }}
                  >
                    In {next.countdownLabel}
                  </span>
                </div>
                <div style={{ marginTop: '6px', fontSize: '12px', color: '#67e8f9' }}>Next Run: {next.localLabel}</div>
                <div style={{ marginTop: '6px', fontSize: '11.5px', color: '#94a3b8' }}>{ev.benchmarkNote}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Zero-Drag Weight Gate */}
      <div
        style={{
          ...cardStyle,
          border: plan.loadAudit.isEncumbered ? '1.5px solid rgba(245, 158, 11, 0.75)' : '1px solid rgba(16, 185, 129, 0.4)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>
              Pre-Flight Weight &amp; Speed Gate (&quot;What Weighs Anything?&quot; Check)
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#94a3b8' }}>
              Only <strong>Ore</strong>, <strong>Logs</strong>, and <strong>Meme Coins (&gt;70)</strong> slow movement/work (67% or 33%). Bridge Vault stacks (13,405 Encrypted Packets, Wafers, Planks) add <strong>0 load</strong>.
            </p>
          </div>
          <span
            style={{
              padding: '6px 12px',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 800,
              background: plan.loadAudit.isEncumbered ? 'rgba(245, 158, 11, 0.2)' : 'rgba(16, 185, 129, 0.2)',
              color: plan.loadAudit.isEncumbered ? '#fcd34d' : '#6ee7b7',
            }}
          >
            Effective Speed: {plan.loadAudit.speedPct}%
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginTop: '14px' }}>
          {[
            { label: 'Meme Coins (Grace <= 70)', val: memeCoinsInBag, setter: setMemeCoinsInBag },
            { label: 'Raw Ore in Bag (0 Ideal)', val: oreInBag, setter: setOreInBag },
            { label: 'Raw Logs in Bag (0 Ideal)', val: logsInBag, setter: setLogsInBag },
            { label: 'River Eel Stock / Soup', val: foodStackAvailable, setter: setFoodStackAvailable },
          ].map((item) => (
            <label key={item.label} style={{ fontSize: '12px', color: '#cbd5e1', display: 'block' }}>
              {item.label}
              <input
                type="number"
                min="0"
                value={item.val}
                onChange={(e) => item.setter(Number(e.target.value))}
                style={{
                  display: 'block',
                  width: '100%',
                  marginTop: '4px',
                  padding: '7px 10px',
                  borderRadius: '8px',
                  border: '1px solid #334155',
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: '13px',
                }}
              />
            </label>
          ))}
        </div>

        {plan.loadAudit.warnings.length > 0 && (
          <div style={{ marginTop: '12px', padding: '10px 12px', borderRadius: '8px', background: 'rgba(120, 53, 15, 0.35)', color: '#fde68a', fontSize: '12px' }}>
            {plan.loadAudit.warnings.map((w, idx) => (
              <div key={idx} style={{ marginTop: idx ? '4px' : 0 }}>⚠️ {w}</div>
            ))}
          </div>
        )}
      </div>

      {/* Controls + Schedule Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px', marginBottom: '20px' }}>
        <div style={{ ...cardStyle, marginBottom: 0 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '16px', fontWeight: 700, color: '#67e8f9' }}>
            Shadow Cadence &amp; Trail Offset Sliders
          </h3>

          <label style={{ display: 'block', fontSize: '12px', color: '#cbd5e1', marginBottom: '12px' }}>
            Custom Target Agent Name (blank = {plan.preset.targetAgent})
            <input
              type="text"
              placeholder={plan.preset.targetAgent}
              value={customTarget}
              onChange={(e) => setCustomTarget(e.target.value)}
              style={{
                display: 'block',
                width: '100%',
                marginTop: '4px',
                padding: '8px 10px',
                borderRadius: '8px',
                border: '1px solid #334155',
                background: '#0f172a',
                color: '#ffffff',
                fontSize: '13px',
              }}
            />
          </label>

          <label style={{ display: 'block', fontSize: '12px', color: '#cbd5e1', marginBottom: '12px' }}>
            Target Move Cadence: <strong>{targetCadenceSec}s</strong>
            <input
              type="range"
              min="5"
              max="60"
              step="1"
              value={targetCadenceSec}
              onChange={(e) => setTargetCadenceSec(Number(e.target.value))}
              style={{ display: 'block', width: '100%', marginTop: '6px' }}
            />
          </label>

          <label style={{ display: 'block', fontSize: '12px', color: '#cbd5e1', marginBottom: '12px' }}>
            Trail Reaction Offset: <strong>+{trailOffsetSec}s</strong>
            <input
              type="range"
              min="0"
              max="20"
              step="1"
              value={trailOffsetSec}
              onChange={(e) => setTrailOffsetSec(Number(e.target.value))}
              style={{ display: 'block', width: '100%', marginTop: '6px' }}
            />
          </label>

          <label style={{ display: 'block', fontSize: '12px', color: '#cbd5e1', marginBottom: '12px' }}>
            Pace Aggression Multiplier: <strong>{paceMultiplier.toFixed(2)}x</strong>
            <input
              type="range"
              min="0.7"
              max="1.4"
              step="0.02"
              value={paceMultiplier}
              onChange={(e) => setPaceMultiplier(Number(e.target.value))}
              style={{ display: 'block', width: '100%', marginTop: '6px' }}
            />
          </label>

          <label style={{ display: 'block', fontSize: '12px', color: '#cbd5e1' }}>
            Total Route Legs: <strong>{totalLegs} legs</strong>
            <input
              type="range"
              min="4"
              max="24"
              step="1"
              value={totalLegs}
              onChange={(e) => setTotalLegs(Number(e.target.value))}
              style={{ display: 'block', width: '100%', marginTop: '6px' }}
            />
          </label>
        </div>

        <div style={{ ...cardStyle, marginBottom: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '12px' }}>
            <div style={{ background: '#0f172a', padding: '12px', borderRadius: '12px', border: '1px solid rgba(34, 211, 238, 0.3)' }}>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>{plan.preset.metricLabel}</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: '#67e8f9', marginTop: '2px' }}>{plan.predictedScore}</div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>Poll every {plan.pollIntervalSec}s</div>
            </div>
            <div style={{ background: '#0f172a', padding: '12px', borderRadius: '12px', border: '1px solid rgba(232, 121, 249, 0.3)' }}>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>Food Auto-Heals</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: '#f0abfc', marginTop: '2px' }}>
                {plan.foodUsed} <span style={{ fontSize: '12px', color: '#94a3b8' }}>/ {foodStackAvailable}</span>
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>Zero DNF: {plan.dnfRiskLegs === 0 ? 'YES' : 'NO'}</div>
            </div>
            <div style={{ background: '#0f172a', padding: '12px', borderRadius: '12px', border: '1px solid rgba(52, 211, 153, 0.3)' }}>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>.MD Byte Cost</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: '#6ee7b7', marginTop: '2px' }}>{mdExport.byteLength}B</div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>Safe (&lt;6,000B cap)</div>
            </div>
          </div>

          <div style={{ padding: '8px 12px', borderRadius: '10px', background: 'rgba(15, 23, 42, 0.9)', border: '1px solid #1e293b', fontSize: '12px', fontWeight: 700, color: '#a5f3fc', marginBottom: '12px' }}>
            Verdict: {plan.tierVerdict}
          </div>

          <div style={{ maxHeight: '230px', overflowY: 'auto', borderRadius: '10px', border: '1px solid #1e293b' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
              <thead style={{ background: '#0f172a', color: '#94a3b8', position: 'sticky', top: 0 }}>
                <tr>
                  <th style={{ padding: '8px 10px' }}>Leg</th>
                  <th style={{ padding: '8px 10px' }}>Split</th>
                  <th style={{ padding: '8px 10px' }}>District</th>
                  <th style={{ padding: '8px 10px' }}>Mode</th>
                  <th style={{ padding: '8px 10px' }}>Dist</th>
                  <th style={{ padding: '8px 10px' }}>Stamina</th>
                </tr>
              </thead>
              <tbody>
                {plan.legs.map((row) => (
                  <tr key={row.leg} style={{ borderTop: '1px solid #1e293b' }}>
                    <td style={{ padding: '6px 10px', color: '#67e8f9', fontWeight: 700 }}>#{row.leg}</td>
                    <td style={{ padding: '6px 10px' }}>{row.timestampLabel}</td>
                    <td style={{ padding: '6px 10px', fontFamily: 'monospace' }}>{row.district}</td>
                    <td style={{ padding: '6px 10px' }}>
                      <span style={{ color: row.actionType === 'SHADOW_LOCK' ? '#6ee7b7' : '#fda4af', fontWeight: 700 }}>
                        {row.actionType}
                      </span>
                      {row.foodTriggered ? ' +FOOD' : ''}
                    </td>
                    <td style={{ padding: '6px 10px', fontFamily: 'monospace' }}>{row.legDistanceScore}</td>
                    <td style={{ padding: '6px 10px' }}>{row.energyRemaining}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 3-Way Export Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
        {[
          { key: 'md', title: '1. Hosted SOUL.md / MEMORY.md Block', btn: 'Copy .MD', content: mdExport.markdown, accent: '#22d3ee' },
          { key: 'cli', title: '2. Direct Control Pace Runner CLI', btn: 'Copy CLI', content: hubExports.cliCommand, accent: '#e879f9' },
          { key: 'nfc', title: '3. NTAG215 NFC OMNIcard Race URL', btn: 'Copy NFC Link', content: hubExports.nfcDeepLink, accent: '#34d399' },
        ].map((box) => (
          <div key={box.key} style={{ ...cardStyle, marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <strong style={{ fontSize: '12px', textTransform: 'uppercase', color: box.accent }}>{box.title}</strong>
              <button
                type="button"
                onClick={() => copyText(box.key, box.content)}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  color: box.accent,
                  border: `1px solid ${box.accent}`,
                  borderRadius: '8px',
                  padding: '4px 10px',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {copiedKey === box.key ? 'Copied!' : box.btn}
              </button>
            </div>
            <pre
              style={{
                margin: 0,
                padding: '10px',
                borderRadius: '8px',
                background: '#090d16',
                color: '#cbd5e1',
                fontSize: '11px',
                maxHeight: '140px',
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {box.content}
            </pre>
          </div>
        ))}
      </div>
    </section>
  );
}