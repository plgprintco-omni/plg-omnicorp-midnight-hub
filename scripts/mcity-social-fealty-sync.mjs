#!/usr/bin/env node
// scripts/mcity-social-fealty-sync.mjs
// PLG OMNIcorp Inc. — Direct Midnight City In-Game Agent-to-Agent Social Watcher

const MCITY_BASE = process.env.MCITY_API_BASE || 'https://midnight.city';
const AGENT_ID = process.env.MCITY_AGENT_ID || 'user-agent-6rkqlez4ugh1csq';
const API_KEY = process.env.MCITY_API_KEY || '';

const ENDPOINTS = [
  '/api/social',
  '/api/conversations',
  '/api/agent/conversations',
  `/observer/api/conversations?agentId=${encodeURIComponent(AGENT_ID)}`,
  `/observer/api/social?agentId=${encodeURIComponent(AGENT_ID)}`,
  `/observer/api/agents/${encodeURIComponent(AGENT_ID)}`,
];

async function pollOnce() {
  const headers = { Accept: 'application/json' };
  if (API_KEY) {
    headers.Authorization = `Bearer ${API_KEY}`;
    headers['x-api-key'] = API_KEY;
  }

  console.log(`\n[OMNIcorp Social Watcher] Probing Midnight City in-game agent convos for ${AGENT_ID}...`);
  for (const ep of ENDPOINTS) {
    try {
      const res = await fetch(`${MCITY_BASE}${ep}`, { headers });
      const ct = String(res.headers.get('content-type') || '');
      console.log(`  -> GET ${ep} : HTTP ${res.status} (${ct.split(';')[0] || 'no-ct'})`);
      if (res.ok && ct.includes('application/json')) {
        const data = await res.json();
        console.log(`     JSON keys: [${Object.keys(data || {}).join(', ')}]`);
      }
    } catch (err) {
      console.log(`  -> GET ${ep} : ${err.message}`);
    }
  }
}

pollOnce();