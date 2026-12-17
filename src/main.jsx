import './utils/firebaseBearerFetchShim.js';
import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import EventShadowPacer from './components/EventShadowPacer.jsx';
import OmniAuthStatusBanner from './components/OmniAuthStatusBanner.jsx';
import './index.css';

function OmniRootShell() {
  const [showPacer, setShowPacer] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'pacer' || params.get('pace') === '1') {
      setShowPacer(true);
    }
  }, []);

  return (
    <>
      <div
        style={{
          background: 'linear-gradient(90deg, #061326 0%, #0b2545 50%, #061326 100%)',
          borderBottom: '1px solid rgba(34, 211, 238, 0.35)',
          padding: '7px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '10px',
          fontFamily: 'Inter, system-ui, sans-serif'
        }}
      >
        <div style={{ fontSize: '12px', color: '#94a3b8' }}>
          <strong style={{ color: '#67e8f9' }}>CITY BOOK LIVE RADAR:</strong> Pig Chase (4:00 PM EST) • Tail the Pup Patrol (5:00 PM EST)
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
          <button
            type='button'
            onClick={() => setShowPacer((v) => !v)}
            style={{
              background: showPacer ? '#22d3ee' : 'rgba(34, 211, 238, 0.16)',
              color: showPacer ? '#020617' : '#67e8f9',
              border: '1px solid #22d3ee',
              borderRadius: '999px',
              padding: '5px 13px',
              fontSize: '11.5px',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            {showPacer ? 'Hide Event & Shadow Pacer ▲' : 'Open Event & Shadow Pacer (Pup Patrol / Pig Chase) ▼'}
          </button>
          <OmniAuthStatusBanner />
        </div>
      </div>

      {showPacer && <EventShadowPacer defaultAgent='DigiWonka' />}
      <App />
    </>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <OmniRootShell />
  </React.StrictMode>
);

// OMNI_SW_FORCE_UPDATE: immediately activate any waiting service worker so new deploys appear on first load
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) {
      try { reg.update(); } catch {}
      if (reg.waiting) {
        try { reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch {}
      }
    }
  }).catch(() => {});
}
