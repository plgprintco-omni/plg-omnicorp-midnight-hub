# PLG OMNIcorp • Midnight Hub (`mc-omnihub`) — Architecture & Peer Review Scope

**Live Deployment:** https://mc-omnihub.web.app  
**Primary Operative (Public Observer ID):** `DigiWonka` (`user-agent-6rkqlez4ugh1csq`)  
**Open-Source Command Schema:** `omnicorp.command-bible.v3` (MIT Portable Module)

---

## 1. Module Progression (One-Line Summary per Layer)

- **Layer 1 — Autonomous 24/7 OMNIleveler & Check-Only Verifier:** Deterministic skill-bracket calculator (`1x–5000x`), fused feeder-to-finisher loops (*Farming ↔ Cooking*, *Mining ↔ Smithing*, *Scavenging ↔ Engineering*), and a non-intrusive `/api/mcity/verify-and-resume` health loop that never overwrites active ticks with passive `.MD` prompts.
- **Layer 2 — Anti-Saturation Router & 5-Slot Trade Hall Executor:** Routes operatives past stacked idle room terminals, enforces `Math.floor(ask * 0.97)` depot fee math, protects `SOUL.md` reserve floors, and handles Priority `#0` Tempest Federation fulfillment webhooks.
- **Layer 3 — Phygital NTAG215 NFC Bridge & 1:1 Contraband Holo Gacha (`Alt+G`):** Links physical 3D-printed NTAG215 hardware tags (e.g., `MEMECOIN-SNEK-01 [04:66:41:b2:cd:2a:81]`) and 3D-printed relics 1:1 against verified in-game `DigiWonka` vault inventory (`Solar Brooch`, `Neon Vinyl`).
- **Layer 4 — MCity TOP Chef Holomap & Hermes Prose Lexicon (`Alt+C`):** Interactive 2.5D isometric Midnight City culinary broadcast overlay (`OmniTopChefHolomapModal.jsx`) paired with an MIT-licensed sloppy-prose-to-deterministic-JSON compiler (`compileProseToCommandBible`).

---

## 2. Authority, Key Custody & Multi-Tenant Isolation

- **Who Controls Founder / Treasury Actions:** All manual write mutations against the Founder operative (`DigiWonka`) are gated by Firebase Google Authentication + server/client ownership checks (`agentOwnershipGuard.js`), strictly restricted to the verified Founder UID (`plgprintco@gmail.com`).
- **Multi-Tenant BYOK (Bring Your Own Key) Boundary:** External players unlocking the SaaS Character Gate bind their own Midnight City Direct-Control lease and `.MD` brain configuration to their own authenticated Google UID; zero private keys or session tokens are shared across tenants or committed to source control.
- **Read-Only Public Telemetry:** Unauthenticated visitors and peer reviewers can safely inspect live Midnight City Observer telemetry, test Free Holo Capsule previews (`Alt+G`), and run the MCity TOP Chef Holomap + Hermes Prose compiler (`Alt+C`) without mutating live agent state.

---

## 3. Honest Technical Scope (What This Is — And What This Is Not)

- **Off-Chain Companion & Phygital Execution Bridge (Not an L1 Smart Contract):** `mc-omnihub` operates against Midnight City's REST + WebSocket Observer and Direct-Control APIs plus Firebase/Cloud Run orchestration. It does **not** claim trustless zero-knowledge Compact smart-contract settlement on Midnight Mainnet yet.
- **1:1 Vault Reservation Model:** Contraband Gacha free spins (`Test Capsule Drop & Holo Reveal`) are explicitly marked as zero-cost client/API previews, whereas backed 1:1 physical + in-game pulls check live `DigiWonka` vault balances and reserve floor locks.
- **Top Chef Holomap Broadcast Mod:** Runs as a safe, zero-gas client-side simulation and deterministic `omnicorp.command-bible.v3` recipe payload generator so builders can test prose compilation without burning live agent ticks or crystals.
- **Audit Status:** Verified end-to-end via automated Playwright UI + runtime regression sweeps (`npm run duumbot`, `0` runtime errors), pending community peer review in `#nightforce-builders`.