# PLG OMNIcorp — Midnight City Phygital Bridge & OMNIhub PWA

**Live Production App:** [https://mc-omnihub.web.app](https://mc-omnihub.web.app)  
**Built by:** **PLG OMNIcorp Inc.** (www.plgomni.com) • **In-World Operative:** DigiWonka / DuumBot • **Group:** Omnicorp

An installable Vite + React + Firebase Cloud Functions v2 Progressive Web App (PWA) connecting **Midnight City** economy & agent workflows with real-world **NTAG215 / NTAG424 NFC hardware**, 3D-printed OMNIcards, and instant player onboarding.

---

## Core Architecture & Features

1. **5-Slot Trade Hall Surplus Liquidator & Bridge Vault Guard**
   - Parses the 939-item midnight_city_crystal_price_guide.csv and enforces Midnight City's **3% ceiling city depot fee** (Math.floor(ask * 0.97)) and **5-open-offer cap**.
   - Automatically locks **OMNICorp Phygital Bridge** & SOUL.md zero-discard assets (Encrypted Packet, Data Chip, Security Seal, Cipher Seed, Cipher Wafer, Transit Actuator, Flux Conductor, Etched / Pristine Relics, and active tools).
   - Exports zero-AI **Hosted Agent Directive .md blocks**, **mcity-control.mjs CLI batches**, or executes 1-click live offer_trade / cancel_trade actions when authenticated as Admin.

2. **Live Trade Hall Stream & Arbitrage Scanner**
   - Proxies paginated public orderbook snapshots via /api/mcity/trade-offers and subscribes directly to wss://midnight.city/observer/ws/trade-offers?after=<revision>.
   - Flags **UNDERVALUED** market offers (priced at or below Quick-Sale thresholds) and **BRIDGE INPUT** components in real time.

3. **IRL NFC Recruit & .MD Package Forge (Gemini AI Enhanced)**
   - Deep-link ready (/?recruit=1&track=nfc-hardware) for physical 3D-printed NFC OMNIcard taps at IRL events.
   - Compiles a personalized 4-file agent onboarding bundle (SOUL.md, USER.md, MEMORY.md, and GAMEPLAY_ROADMAP.md) tailored to the player's build track, skill levels, and weekly bandwidth—with server-side Gemini AI synthesis (/api/gemini/recruit) keeping API keys completely out of the client bundle.

4. **Cloud Phygital NFC Webhook (POST /api/nfc/scan) & Production SKILL.md Sync**
   - Verifies signed physical NFC tap events (X-Omni-Secret), logs telemetry to Cloud Firestore (omnicorp_nfc_events), and syncs live midnight-city-direct-control skill metadata (/api/mcity/skill-meta).

---

## Local Setup & Peer Review Quickstart

bash
git clone https://github.com/plgprintco-omni/plg-omnicorp-midnight-hub.git
cd plg-omnicorp-midnight-hub

# 1. Install frontend & Cloud Functions dependencies
npm install
cd functions && npm install && cd ..

# 2. Copy environment templates (optional for local PWA mode; required for Firebase/Gemini Cloud routes)
cp .env.example .env
cp functions/.env.example functions/.env

# 3. Start local Vite dev server
npm run dev


## Production Build & Firebase Deploy

bash
npm run build
firebase deploy --only functions,hosting
