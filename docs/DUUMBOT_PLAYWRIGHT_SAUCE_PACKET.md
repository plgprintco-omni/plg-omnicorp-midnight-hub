> **🤝 COURTESY PARTNER SAUCE PACKET FOR BEOBRAND HALFHAND (`@Beo-Halfhand` / `halfhand.dev`)**
> Shared by **DIGIWONKA / PLG OMNIcorp Inc.** as promised for aligning Playwright CLI + server-error smoke-test gates.
> **Licensing:** Underlying OMNIhub platform code, engines, and assets remain **Copyright © 2026 PLG OMNIcorp Inc. All Rights Reserved (`UNLICENSED`)** — no general public MIT license is granted without explicit written clearance from PLG OMNIcorp Inc.

# 🌶️ DuumBot CLI × Playwright Pre-Commit Smoke Packet

Aligns CLI/skill-deck builds with a deterministic Playwright UI + Backend HTTP + Security gate (`npm run duumbot`) before `firebase deploy` or `git push`.

## Three Coupled Gates (`scripts/duumbot-qa.mjs`)

1. **Real Chrome DOM & Modal Lifecycle Sweep (`serviceWorkers: 'block'`):** Exercises every primary tab, sub-tab, and modal open/close path without stale PWA cache interference.
2. **Backend HTTP & Network Trap (Report Item #8 Fix):** Hooks `page.on('response')` and `page.on('requestfailed')` across `/api/*` and Cloud Run origins. Any `5xx`, failed network request, or unexpected `4xx` on GET telemetry sets `process.exitCode = 1`.
3. **Unauthenticated Write Regression Probes:** Fires anonymous `POST` probes against `/api/mcity/verify-and-resume`, `/api/mcity/trade/create` (1-crystal listing attempt), and `/api/tempest/order` (unsigned fake order) and fails the run if any write is permitted without verified auth/HMAC.
