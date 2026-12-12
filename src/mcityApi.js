let activeSaasTenantUid = '';
let activeTenantAccessUnlocked = false;

export function setActiveSaasTenantState(uid = '', unlocked = false) {
  activeSaasTenantUid = String(uid || '').trim();
  activeTenantAccessUnlocked = Boolean(unlocked);
}

export function isSaasAccessUnlocked() {
  return activeTenantAccessUnlocked;
}

export async function checkBackendHealth() {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error(`Backend HTTP ${res.status}`);
  return res.json();
}

export async function fetchTenantProfile(authUser) {
  if (!authUser) throw new Error('Sign in with Google first.');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/tenant/profile', {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Tenant profile HTTP ${res.status}`);
  }
  setActiveSaasTenantState(
    data.tenant?.hasNfcSecret ? authUser.uid : '',
    Boolean(data.tenant?.accessUnlocked)
  );
  return data;
}

export async function saveTenantProfile(authUser, payload) {
  if (!authUser) throw new Error('Sign in with Google first.');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/tenant/profile', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Save tenant profile HTTP ${res.status}`);
  }
  setActiveSaasTenantState(
    data.tenant?.hasNfcSecret ? authUser.uid : '',
    Boolean(data.tenant?.accessUnlocked)
  );
  return data;
}

export async function verifyOmnicorpGroupAndPaywall(authUser, { autoJoinGroup = false } = {}) {
  if (!authUser) throw new Error('Sign in with Google first.');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/tenant/verify-membership', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ autoJoinGroup })
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Group verification HTTP ${res.status}`);
  }
  setActiveSaasTenantState(
    data.tenant?.hasNfcSecret ? authUser.uid : '',
    Boolean(data.tenant?.accessUnlocked)
  );
  return data;
}

export async function payOmnicorpCrystalDues(authUser, { mode = 'auto_send' } = {}) {
  if (!authUser) throw new Error('Sign in with Google first.');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/tenant/pay-dues', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ mode })
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Crystal dues settlement HTTP ${res.status}`);
  }
  setActiveSaasTenantState(
    data.tenant?.hasNfcSecret ? authUser.uid : '',
    Boolean(data.tenant?.accessUnlocked)
  );
  return data;
}

export async function rotateTenantNfcSecret(authUser) {
  if (!authUser) throw new Error('Sign in with Google first.');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/tenant/rotate-nfc-secret', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Rotate NFC secret HTTP ${res.status}`);
  }
  setActiveSaasTenantState(authUser.uid, Boolean(data.tenant?.accessUnlocked));
  return data;
}

export async function wipeTenantVault(authUser) {
  if (!authUser) throw new Error('Sign in with Google first.');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/tenant/wipe', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Wipe tenant vault HTTP ${res.status}`);
  }
  setActiveSaasTenantState('', false);
  return data;
}

export async function fetchPublicTradeOffers(itemId = '', maxPages = 20) {
  const clampedPages = Math.min(25, Math.max(1, Number(maxPages) || 20));
  const qs = itemId
    ? `?itemId=${encodeURIComponent(itemId)}&pages=${clampedPages}`
    : `?pages=${clampedPages}`;

  try {
    const res = await fetch(`/api/mcity/trade-offers${qs}`);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      return await res.json();
    }
  } catch {
    // Fallback to direct Observer pagination during local dev
  }

  let allOffers = [];
  let revision = null;
  let cursor = null;

  for (let page = 0; page < clampedPages; page++) {
    const params = new URLSearchParams();
    if (itemId) params.set('itemId', itemId);
    if (cursor) params.set('cursor', cursor);
    const directQs = params.toString() ? `?${params.toString()}` : '';

    const directRes = await fetch(`https://midnight.city/observer/api/trade-offers${directQs}`);
    if (!directRes.ok) throw new Error(`Observer HTTP ${directRes.status}`);
    const snap = await directRes.json();

    if (page === 0) revision = snap.revision || null;
    if (Array.isArray(snap.offers)) {
      allOffers = allOffers.concat(snap.offers);
    }
    if (!snap.nextCursor) break;
    cursor = snap.nextCursor;
  }

  return {
    ok: true,
    revision,
    count: allOffers.length,
    offers: allOffers
  };
}

export async function fetchSkillMdMeta() {
  const res = await fetch('/api/mcity/skill-meta');
  if (!res.ok) throw new Error(`SKILL.md check HTTP ${res.status}`);
  return res.json();
}

export async function fetchAgentTradeOffers(authUser, agentId = '') {
  if (!authUser) throw new Error('Sign in with Google first.');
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
  if (!authUser) throw new Error('Sign in with Google first.');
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

export async function decideQueuedNfcOffer(authUser, queueId, decision = 'approve') {
  if (!authUser) throw new Error('Sign in with Google first.');
  const token = await authUser.getIdToken();
  const res = await fetch('/api/mcity/nfc-queue-decision', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ queueId, decision })
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `NFC queue decision HTTP ${res.status}`);
  }
  return data;
}

function generateRandomNonceHex(byteLength = 16) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function computeHmacSha256Hex(secret, message) {
  if (!crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable (HTTPS or localhost required for HMAC signing).');
  }
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sigBuf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sendCloudNfcTap(payload, secret, explicitTenantUid = '') {
  const trimmedSecret = String(secret || '').trim();
  if (!trimmedSecret) {
    throw new Error('Enter your NFC Bridge Secret to sign the HMAC payload.');
  }

  const targetUid = String(explicitTenantUid || activeSaasTenantUid || '').trim();
  const rawBody = JSON.stringify(payload || {});
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = generateRandomNonceHex(16);
  const signature = await computeHmacSha256Hex(
    trimmedSecret,
    `${timestamp}.${nonce}.${rawBody}`
  );

  const endpoint = targetUid
    ? `/api/nfc/scan/${encodeURIComponent(targetUid)}`
    : '/api/nfc/scan';

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Omni-Timestamp': timestamp,
      'X-Omni-Nonce': nonce,
      'X-Omni-Signature': signature
    },
    body: rawBody
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `NFC webhook HTTP ${res.status}`);
  }
  return data;
}

export function connectTradeOffersWebSocket({ revision, itemId = '', onEvent, onStatus }) {
  if (!revision || typeof WebSocket === 'undefined') {
    if (onStatus) onStatus('IDLE');
    return () => {};
  }

  let closedByClient = false;
  let ws = null;
  let currentRev = revision;
  let reconnectAttempt = 0;
  let reconnectTimer = null;

  const scheduleReconnect = () => {
    if (closedByClient) return;
    if (onStatus) onStatus('RECONNECTING');
    const expDelay = Math.min(60000, 2000 * Math.pow(2, reconnectAttempt));
    const jitter = Math.floor(Math.random() * 1000);
    reconnectAttempt += 1;

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!closedByClient) openSocket();
    }, expDelay + jitter);
  };

  const openSocket = () => {
    const params = new URLSearchParams({ after: currentRev });
    if (itemId) params.set('itemId', itemId);
    const wsUrl = `wss://midnight.city/observer/ws/trade-offers?${params.toString()}`;

    if (onStatus) onStatus('CONNECTING');
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      reconnectAttempt = 0;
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
      scheduleReconnect();
    };
  };

  openSocket();

  return () => {
    closedByClient = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) ws.close();
  };
}