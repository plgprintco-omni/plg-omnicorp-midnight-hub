> **🔒 INTELLECTUAL PROPERTY & LICENSING NOTICE (ALL RIGHTS RESERVED)**
> Copyright © 2026 **PLG OMNIcorp Inc.** (`UNLICENSED` — Proprietary). **No public MIT or open-source license is granted** without express written clearance from PLG OMNIcorp Inc.
> **Scoped Authorization:** **Beobrand Halfhand** (`@Beo-Halfhand` / `halfhand.dev`) is expressly authorized to audit, run offline/containerized verification tests, and contribute peer-review security patches to this repository, and to reference the CLI Playwright pattern in `docs/DUUMBOT_PLAYWRIGHT_SAUCE_PACKET.md`.

# PLG OMNIcorp • Midnight Hub (`mc-omnihub`) — Architecture & Peer Review Scope

**Live Deployment:** https://mc-omnihub.web.app  
**Security Baseline:** Restored Round-4 backend security, `firestore.rules`, Secret Manager `defineSecret`, unified `omniUserKeyVault`, and Cloud Cron HMAC (`c8831a8..1afd0e4`) while preserving clean non-intrusive agent prompting UI  
**Primary Operative (Public Observer ID):** `DigiWonka` (`user-agent-6rkqlez4ugh1csq`)  
**Open-Source Command Schema:** `omnicorp.command-bible.v3` (MIT Portable Recipe Compiler)

---

## 1. Fixes Addressed From `13bf244` Peer Review

1. **Restored Dec 14–15 Backend & Firestore Security Fixes (`c8831a8..1afd0e4`):** Restored unified `omniApi` auth, `omniUserKeyVault`, Secret Manager bindings, locked `firestore.rules`, 1-crystal unauthenticated Trade Hall protection, and Tempest webhook verification — while skipping the later `.MD` auto-rewrite commits that altered agent prompting flow.
2. **Cleaned Top Chef Standings & Judge Panel (`ONI [Holo-Judge AI]`):** Removed all real players' names, mock scores, and attributed quotes from `OmniTopChefHolomapModal.jsx`; local sandbox runs compare strictly against in-house NPC par targets (`Dr. RonDuum [NPC]`, `ONI [Holo-Judge AI]`, `Skeletone [NPC]`).
3. **Hardened `npm run duumbot` Smoke Gate (Report Item #8):** `scripts/duumbot-qa.mjs` now fails (`exitCode = 1`) on any `/api/*` or Cloud Run `5xx`/unexpected `4xx` server error, network failure, or unauthenticated write regression.
4. **Added Playwright CLI Sauce Packet:** Added `docs/DUUMBOT_PLAYWRIGHT_SAUCE_PACKET.md`.

---

## 2. Honest Technical Scope & Key Custody Status

- **Single-Operator Key Custody Only (External Players' BYOK Keys Closed):** External multi-tenant Direct-Control key custody is **not open for production use** pending completion and re-audit of per-tenant vault/lease isolation items. Live Direct-Control mutations are restricted to the Founder operative (`DigiWonka`).
- **Off-Chain Companion & Phygital Execution Bridge:** Operates over Midnight City REST + WebSocket APIs and Firebase/Cloud Run orchestration; does not claim L1 Compact zero-knowledge smart-contract settlement.
