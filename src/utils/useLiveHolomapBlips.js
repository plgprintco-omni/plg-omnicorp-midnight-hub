import { useState, useEffect, useCallback } from 'react';

export function projectClientCityCoords(space = '', x = null, y = null, fallback = { x: 432, y: 82 }) {
  const sp = String(space || '').trim().toLowerCase();
  const numX = Number.isFinite(Number(x)) ? Number(x) : null;
  const numY = Number.isFinite(Number(y)) ? Number(y) : null;

  let anchor = null;
  if (/cipher|hacker|uplink/.test(sp)) anchor = { x: 432, y: 82, zone: 'Cipher Hacker House' };
  else if (/bison|farm|rooftop|cedar|forest/.test(sp)) anchor = { x: 138, y: 86, zone: 'Bison Valley' };
  else if (/canal|eddy|dock|harbor|pier|fish/.test(sp)) anchor = { x: 144, y: 272, zone: 'Canal Eddy' };
  else if (/trade|market|listing|bourse|exchange/.test(sp)) anchor = { x: 448, y: 244, zone: 'Trade Hall' };
  else if (/workshop|forge|stove|smith|craft|lab/.test(sp)) anchor = { x: 342, y: 184, zone: 'Central Workshops' };
  else if (/mall|stage|broadcast/.test(sp)) anchor = { x: 552, y: 192, zone: 'HoloMall Stage' };
  else if (/ada|music|club|arcade/.test(sp)) anchor = { x: 598, y: 96, zone: 'ADA Hall' };
  else if (/arena|colosseum|battle|gate|wilderness|quarry|mine|cave/.test(sp)) anchor = { x: 612, y: 262, zone: 'Quarry & Frontier' };

  if (anchor) {
    const dx = numX !== null ? Math.max(-26, Math.min(26, Math.round(((numX % 40) - 20) * 1.25))) : 0;
    const dy = numY !== null ? Math.max(-22, Math.min(22, Math.round(((numY % 40) - 20) * 1.05))) : 0;
    return { x: Math.max(58, Math.min(688, anchor.x + dx)), y: Math.max(48, Math.min(322, anchor.y + dy)), zone: anchor.zone };
  }
  if (sp.includes('central') || (numX !== null && numY !== null)) {
    const cx = numX !== null ? Math.round(95 + (Math.max(0, Math.min(130, numX)) / 130) * 535) : (fallback?.x || 432);
    const cy = numY !== null ? Math.round(62 + (Math.max(0, Math.min(110, numY)) / 110) * 245) : (fallback?.y || 82);
    return { x: Math.max(58, Math.min(688, cx)), y: Math.max(48, Math.min(322, cy)), zone: 'Central' };
  }
  return { x: fallback?.x || 432, y: fallback?.y || 82, zone: 'Sector 74' };
}

export function useLiveHolomapBlips(enabled = true, pollMs = 14000) {
  const [liveBlips, setLiveBlips] = useState([]);
  const [liveMovingCount, setLiveMovingCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  const fetchBlips = useCallback(async () => {
    try {
      const r = await fetch('/api/holomap/live-blips');
      const d = await r.json();
      if (d?.ok && Array.isArray(d.blips)) {
        setLiveBlips(d.blips);
        setLiveMovingCount(Number(d.liveMovingCount || 0));
        setLastSyncedAt(new Date().toLocaleTimeString());
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    fetchBlips();
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetchBlips();
    }, pollMs);

    // Instant sub-second update whenever OMNIhub receives a live Midnight City telemetry snapshot!
    const onLiveSnap = (ev) => {
      const snap = ev?.detail;
      const ag = snap?.agent;
      if (!ag) return;
      const sp = ag.spaceId || ag.space || snap.spaceId || '';
      const cx = ag.x ?? ag.location?.x ?? null;
      const cy = ag.y ?? ag.location?.y ?? null;
      if (!sp && cx === null) return;
      const callsign = String(ag.name || 'DigiWonka').toLowerCase();
      const proj = projectClientCityCoords(sp, cx, cy);

      setLiveBlips((prev) =>
        prev.map((b) => {
          if (String(b.agentCallsign || '').toLowerCase() !== callsign && b.agentId !== ag.id) return b;
          return {
            ...b,
            liveSyncActive: true,
            isCityLinked: true,
            coords: { x: proj.x, y: proj.y },
            citySpace: sp,
            cityCoords: cx !== null ? { x: Math.round(Number(cx)), y: Math.round(Number(cy)) } : b.cityCoords,
            cityStatus: String(ag.status || 'online').toLowerCase(),
            sector: `${proj.zone}${cx !== null ? ` (${Math.round(Number(cx))}, ${Math.round(Number(cy))})` : ''}`
          };
        })
      );
    };

    window.addEventListener('omni:live-snapshot', onLiveSnap);
    return () => {
      clearInterval(timer);
      window.removeEventListener('omni:live-snapshot', onLiveSnap);
    };
  }, [enabled, pollMs, fetchBlips]);

  return { liveBlips, liveMovingCount, lastSyncedAt, refreshBlips: fetchBlips };
}