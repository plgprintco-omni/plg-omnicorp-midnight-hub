export async function checkBackendHealth() {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error(`Backend HTTP ${res.status}`);
  return res.json();
}

export async function fetchPublicTradeOffers(itemId = '') {
  const qs = itemId ? `?itemId=${encodeURIComponent(itemId)}&pages=2` : '?pages=2';
  try {
    const res = await fetch(`/api/mcity/trade-offers${qs}`);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      return await res.json();
    }
  } catch {
    // Fallback to direct Observer call during pure local `vite` dev without Functions emulator
  }

  const directQs = itemId ? `?itemId=${encodeURIComponent(itemId)}` : '';
  const directRes = await fetch(`https://midnight.city/observer/api/trade-offers${directQs}`);
  if (!directRes.ok) throw new Error(`Observer HTTP ${directRes.status}`);
  const snap = await directRes.json();
  return {
    ok: true,
    revision: snap.revision || null,
    count: Array.isArray(snap.offers) ? snap.offers.length : 0,
    offers: Array.isArray(snap.offers) ? snap.offers : []
  };
}

export async function fetchSkillMdMeta() {
  const res = await fetch('/api/mcity/skill-meta');
  if (!res.ok) throw new Error(`SKILL.md check HTTP ${res.status}`);
  return res.json();
}

export async function fetchAgentTradeOffers(authUser, agentId = '') {
  if (!authUser) throw new Error('Sign in as Admin first.');
  const token = await authUser.getIdToken();
  const qs = agentId ? `?agentId=${encodeURIComponent(agentId)}` : '';
  const res = await fetch(`/api/mcity/agent-offers${qs}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Agent offers HTTP ${res.status}`);
  }
  return data;
}

export async function submitAgentTradeAction(authUser, payload) {
  if (!authUser) throw new Error('Sign in as Admin first.');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/mcity/trade-action', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Trade action HTTP ${res.status}`);
  }
  return data;
}

export async function sendCloudNfcTap(payload, secret) {
  const res = await fetch('/api/nfc/scan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Omni-Secret': secret
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `NFC webhook HTTP ${res.status}`);
  }
  return data;
}

// Live Browser WebSocket Connection to Midnight City Observer Stream
export function connectTradeOffersWebSocket({ revision, itemId = '', onEvent, onStatus }) {
  if (!revision || typeof WebSocket === 'undefined') {
    if (onStatus) onStatus('IDLE');
    return () => {};
  }

  let closedByClient = false;
  let ws = null;
  let currentRev = revision;

  const openSocket = () => {
    const params = new URLSearchParams({ after: currentRev });
    if (itemId) params.set('itemId', itemId);
    const wsUrl = `wss://midnight.city/observer/ws/trade-offers?${params.toString()}`;

    if (onStatus) onStatus('CONNECTING');
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      if (onStatus) onStatus('LIVE');
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data));
        if (msg.revision) currentRev = msg.revision;
        if (onEvent) onEvent(msg);
      } catch {
        // Ignore malformed frames
      }
    };

    ws.onerror = () => {
      if (onStatus) onStatus('ERROR');
    };

    ws.onclose = () => {
      if (closedByClient) return;
      if (onStatus) onStatus('RECONNECTING');
      setTimeout(() => {
        if (!closedByClient) openSocket();
      }, 4500);
    };
  };

  openSocket();

  return () => {
    closedByClient = true;
    if (ws) ws.close();
  };
}