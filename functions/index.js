import { onRequest } from 'firebase-functions/v2/https';
import admin from 'firebase-admin';
import { GoogleGenAI, Type } from '@google/genai';

admin.initializeApp();
const db = admin.firestore();

const getEnv = (key, fallback = '') => process.env[key] || fallback;

function setCors(res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Omni-Secret');
}

async function verifyOmniAdminRequest(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new Error('Missing Firebase Admin Bearer token. Sign in with Google first.');
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  const decoded = await admin.auth().verifyIdToken(idToken);
  const allowedEmail = getEnv('OMNI_ADMIN_EMAIL', 'plgprintco@gmail.com').toLowerCase();
  if (!decoded.email || decoded.email.toLowerCase() !== allowedEmail) {
    throw new Error(`Unauthorized account (${decoded.email || 'unknown'}). Locked to ${allowedEmail}.`);
  }
  return decoded;
}

async function mcityObserverFetch(pathWithQuery, options = {}, useAgentToken = false) {
  const baseUrl = getEnv('MCITY_OBSERVER_URL', 'https://midnight.city/observer').replace(/\/+$/, '');
  const token = getEnv('MCITY_API_TOKEN', '');
  if (useAgentToken && !token) {
    throw new Error(
      'MCITY_API_TOKEN is not set in functions/.env yet. Add your key from Midnight City -> Settings -> Access -> API Key.'
    );
  }

  const headers = {
    Accept: 'application/json, text/plain, */*',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(useAgentToken && token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${baseUrl}${pathWithQuery}`, {
    method: options.method || 'GET',
    headers,
    body: options.body
  });

  const raw = await response.text();
  let parsed;
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {
    parsed = { text: raw };
  }

  if (!response.ok) {
    const err = new Error(parsed?.error || parsed?.reason || `Midnight City Observer HTTP ${response.status}`);
    err.status = response.status;
    err.payload = parsed;
    throw err;
  }
  return parsed;
}

export const omniApi = onRequest(
  {
    region: 'us-central1',
    invoker: 'public',
    timeoutSeconds: 120,
    memory: '512MiB'
  },
  async (req, res) => {
    setCors(res);
    if (req.method === 'OPTIONS') {
      return res.status(204).send('');
    }

    const urlObj = new URL(req.url, 'https://mc-omnihub.web.app');
    const route = urlObj.pathname.replace(/\/+$/, '');

    try {
      // 1. Health & Connection Capabilities Check
      if (route === '/api/health' && req.method === 'GET') {
        return res.json({
          ok: true,
          service: 'PLG OMNIcorp Midnight City Bridge v2',
          geminiModel: getEnv('GEMINI_MODEL', 'gemini-4-carbon'),
          geminiConfigured: Boolean(getEnv('GEMINI_API_KEY') && !getEnv('GEMINI_API_KEY').includes('PASTE_')),
          mcityTokenConfigured: Boolean(getEnv('MCITY_API_TOKEN')),
          defaultAgentId: getEnv('MCITY_AGENT_ID', 'user-agent-6rkqlez4ugh1csq')
        });
      }

      // 2. Public Midnight City Trade Hall Orderbook (Paginated up to 300 offers + Revision for WebSocket)
      if (route === '/api/mcity/trade-offers' && req.method === 'GET') {
        const itemId = (urlObj.searchParams.get('itemId') || '').trim();
        const maxPages = Math.min(3, Math.max(1, Number(urlObj.searchParams.get('pages') || 2)));

        let allOffers = [];
        let revision = null;
        let cursor = null;

        for (let page = 0; page < maxPages; page++) {
          const params = new URLSearchParams();
          if (itemId) params.set('itemId', itemId);
          if (cursor) params.set('cursor', cursor);
          const qs = params.toString() ? `?${params.toString()}` : '';

          const snap = await mcityObserverFetch(`/api/trade-offers${qs}`, {}, false);
          if (page === 0) revision = snap.revision || null;
          if (Array.isArray(snap.offers)) {
            allOffers = allOffers.concat(snap.offers);
          }
          if (!snap.nextCursor) break;
          cursor = snap.nextCursor;
        }

        return res.json({
          ok: true,
          revision,
          count: allOffers.length,
          offers: allOffers
        });
      }

      // 3. Live Production Midnight City SKILL.md Sync Check
      if (route === '/api/mcity/skill-meta' && req.method === 'GET') {
        const data = await mcityObserverFetch('/api/skill/SKILL.md', {}, false);
        const text = data?.text || JSON.stringify(data);
        const firstLines = text.split(/\r?\n/).slice(0, 18).join('\n');
        return res.json({
          ok: true,
          length: text.length,
          preview: firstLines
        });
      }

      // 4. Authenticated Agent Trade Offers View (DigiWonka's 5 Open Slots + Named Offers)
      if (route === '/api/mcity/agent-offers' && req.method === 'GET') {
        await verifyOmniAdminRequest(req);
        const agentId = (
          urlObj.searchParams.get('agentId') ||
          getEnv('MCITY_AGENT_ID', 'user-agent-6rkqlez4ugh1csq')
        ).trim();

        const data = await mcityObserverFetch(
          `/api/agents/${encodeURIComponent(agentId)}/trade-offers`,
          {},
          true
        );
        const offers = Array.isArray(data?.offers) ? data.offers : [];
        const ownOffers = offers.filter((o) => o.makerAgentId === agentId);
        const namedOffers = offers.filter((o) => o.takerAgentId === agentId);

        return res.json({
          ok: true,
          agentId,
          ownCount: ownOffers.length,
          maxSlots: 5,
          ownOffers,
          namedOffers,
          allOffers: offers
        });
      }

      // 5. Authenticated In-Game Trade Action Executor (offer_trade | accept_trade | cancel_trade)
      if (route === '/api/mcity/trade-action' && req.method === 'POST') {
        await verifyOmniAdminRequest(req);
        const body = req.body || {};
        const kind = body.kind;
        const agentId = (body.agentId || getEnv('MCITY_AGENT_ID', 'user-agent-6rkqlez4ugh1csq')).trim();

        if (!['offer_trade', 'accept_trade', 'cancel_trade'].includes(kind)) {
          return res.status(400).json({ ok: false, error: `Unsupported trade action kind: ${kind}` });
        }

        let actionPayload;
        if (kind === 'offer_trade') {
          actionPayload = {
            kind: 'offer_trade',
            agentId,
            giveItemId: String(body.giveItemId || '').trim(),
            giveQuantity: Number(body.giveQuantity),
            wantItemId: String(body.wantItemId || 'crystal').trim(),
            wantQuantity: Number(body.wantQuantity),
            ...(body.takerAgentId ? { takerAgentId: String(body.takerAgentId).trim() } : {})
          };
        } else {
          actionPayload = {
            kind,
            agentId,
            offerId: String(body.offerId || '').trim()
          };
        }

        const outcome = await mcityObserverFetch(
          '/api/actions',
          {
            method: 'POST',
            body: JSON.stringify(actionPayload)
          },
          true
        );

        await db.collection('omnicorp_trade_logs').add({
          agentId,
          actionPayload,
          outcome,
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        return res.json({ ok: true, agentId, outcome });
      }

      // 6. Server-Side Gemini 4 Carbon IRL Recruit Markdown Package Enhancer
      if (route === '/api/gemini/recruit' && req.method === 'POST') {
        const geminiKey = getEnv('GEMINI_API_KEY');
        const modelName = getEnv('GEMINI_MODEL', 'gemini-4-carbon');
        if (!geminiKey || geminiKey.includes('PASTE_')) {
          return res.status(500).json({
            ok: false,
            error: 'GEMINI_API_KEY is not configured in functions/.env yet.'
          });
        }

        const { recruitForm = {}, baseBundle = {} } = req.body || {};
        const ai = new GoogleGenAI({ apiKey: geminiKey });

        const systemInstruction = `You are the PLG OMNIcorp Inc. Midnight City Tactical Architect (founded by Rondu / DigiWonka at www.plgomni.com).
Tailor a complete 4-file Markdown onboarding bundle (SOUL.md, USER.md, MEMORY.md, and GAMEPLAY_ROADMAP.md) for an IRL or Discord recruit joining OMNICorp in Midnight City.

STRICT OMNICORP & MIDNIGHT CITY RULES:
1. OMNICorp Phygital Bridge Vault (NEVER SELL OR DISCARD):
   - Hacking / Cipher / Infiltration: Access Fragment, Badge Blank, Routing Key, Encrypted Packet, Data Chip (Lv 30, 40c), Security Seal (Lv 38, 48c), Signal Trace, Cipher Seed (Lv 38, 52c), Cipher Wafer (Lv 55 cross-skill bottleneck, 140c), Ledger Shard, Kernel Dump, Neural Pattern, Patrol Cipher, Telemetry Cache.
   - Engineering / Drones / Energy: Broken Circuit, Scrap Steel, Transit Actuator, Flux Conductor, Flux Crystal, Capacitor Gel, Optic Lens, Sensor Film, Servo Joint, Silent Bearing, Static Charge, Drone Rotor.
   - Protected Relics & Tools: Etched Cipher Deck, Etched Circuit Relic, all Pristine Relics, Basalt Axe, Cinder Decoder, Obsidian Pickaxe.
2. Trade Hall Mechanics (/listings):
   - Maximum 5 open offers per agent (24h expiry, whole-offer atomic fills, no escrow).
   - 3% ceiling city depot fee on Crystal receivers (1-Crystal asks fail; bundle low-unit surplus >= 35 Crystal total ask).
   - Liquidate non-bridge surplus for Crystal funding: Contraband (115c), Cinder Armor (160-185c), Faction Ledgers (68c), Incident Reports (38c), Antique Relics (45c), Pearl Laminate (30c), Aegis Reagent Salve (32c, bundle 2+), Biofiber Thread (23c, bundle 2+), River Eel Stock / Rooftop Tomato Soup (22c, bundle 2+), Arc Salt / Aegis Reagent (14c, bundle 3+), Copper Bolt (12c, bundle 10+).
3. Include the in-world directive to join the group 'Omnicorp' and tailor tick loops, stations, and the 48-hour NFC/phygital starter quest directly to the player's current skill levels, bandwidth, hardware stack, and custom goal.`;

        const prompt = `Customize this OMNICorp Recruit Markdown Bundle using ${modelName}:

PLAYER PROFILE:
- Handle: ${recruitForm.handle || '@Recruit'}
- Agent Callsign: ${recruitForm.agentName || 'OMNI_Operative'}
- Time Zone: ${recruitForm.timezone || 'EST (UTC-5)'}
- Track: ${baseBundle?.track?.label || recruitForm.trackId}
- Experience: ${recruitForm.experience}
- Bandwidth: ${recruitForm.bandwidth}
- Skills: Hacking Lv ${recruitForm.hackingLvl} | Infiltration Lv ${recruitForm.infiltrationLvl} | Engineering Lv ${recruitForm.engineeringLvl}
- Hardware / Stack: ${recruitForm.techStack}
- Custom Goal: ${recruitForm.customGoal || 'Scale toward Lv 55 Cipher Wafers, keep 5/5 Trade Hall slots funded with surplus, and sync physical NFC OMNIcard taps.'}

BASE PACKAGE:
${baseBundle.combinedMd || ''}`;

        let response;
        try {
          response = await ai.models.generateContent({
            model: modelName,
          contents: prompt,
          config: {
            systemInstruction,
            temperature: 0.65,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                soulMd: { type: Type.STRING },
                userMd: { type: Type.STRING },
                memoryMd: { type: Type.STRING },
                roadmapMd: { type: Type.STRING }
              },
              required: ['soulMd', 'userMd', 'memoryMd', 'roadmapMd']
              }
            }
          });
        } catch (modelErr) {
          if (String(modelErr.message || '').includes('not found') || modelErr.status === 404) {
            response = await ai.models.generateContent({
              model: 'gemini-2.5-flash',
              contents: prompt,
              config: {
                systemInstruction,
                temperature: 0.65,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    soulMd: { type: Type.STRING },
                    userMd: { type: Type.STRING },
                    memoryMd: { type: Type.STRING },
                    roadmapMd: { type: Type.STRING }
                  },
                  required: ['soulMd', 'userMd', 'memoryMd', 'roadmapMd']
                }
              }
            });
          } else {
            throw modelErr;
          }
        }

        const rawText = typeof response.text === 'function' ? response.text() : response.text;
        const parsed = JSON.parse(rawText);

        return res.json({
          ok: true,
          model: modelName,
          ...parsed
        });
      }

      // 7. Real Cloud Phygital NFC Tap Webhook (POST https://mc-omnihub.web.app/api/nfc/scan)
      if (route === '/api/nfc/scan' && req.method === 'POST') {
        const expectedSecret = getEnv('OMNI_BRIDGE_SECRET', '');
        const providedSecret =
          req.headers['x-omni-secret'] || req.body?.secret || '';

        if (expectedSecret && providedSecret !== expectedSecret) {
          return res.status(401).json({ ok: false, error: 'Invalid OMNI_BRIDGE_SECRET on NFC tap.' });
        }

        const tapDoc = {
          tagUid: String(req.body?.tagUid || 'UNKNOWN_UID'),
          command: String(req.body?.command || 'SYNC_UPLINK_STATE').toUpperCase(),
          agentId: String(req.body?.agentId || getEnv('MCITY_AGENT_ID', 'user-agent-6rkqlez4ugh1csq')),
          meta: req.body?.meta || {},
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        };

        const ref = await db.collection('omnicorp_nfc_events').add(tapDoc);

        // Optional: if NFC tap sends an explicit trade offer payload and MCITY_API_TOKEN is configured, post it live!
        let mcityActionOutcome = null;
        if (tapDoc.command === 'OFFER_SURPLUS_STACK' && req.body?.offer && getEnv('MCITY_API_TOKEN')) {
          mcityActionOutcome = await mcityObserverFetch(
            '/api/actions',
            {
              method: 'POST',
              body: JSON.stringify({
                kind: 'offer_trade',
                agentId: tapDoc.agentId,
                giveItemId: req.body.offer.giveItemId,
                giveQuantity: Number(req.body.offer.giveQuantity),
                wantItemId: 'crystal',
                wantQuantity: Number(req.body.offer.wantQuantity)
              })
            },
            true
          );
        }

        return res.json({
          ok: true,
          eventId: ref.id,
          loggedCommand: tapDoc.command,
          agentId: tapDoc.agentId,
          mcityActionOutcome
        });
      }

      return res.status(404).json({ ok: false, error: `Unknown OMNI API route: ${route}` });
    } catch (err) {
      console.error('[OMNI Cloud Function Error]', err);
      return res.status(err.status || 500).json({
        ok: false,
        error: err.message || 'Internal Server Error',
        details: err.payload || null
      });
    }
  }
);