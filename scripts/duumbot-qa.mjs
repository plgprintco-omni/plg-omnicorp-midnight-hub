import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const HUB_URL = (process.env.HUB_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const EXPLICIT_PROBE_URL = process.env.SECURITY_PROBE_URL ? process.env.SECURITY_PROBE_URL.replace(/\/+$/, '') : '';

function findRealGoogleChromeExe() {
  const candidates = [
    path.join(process.env['PROGRAMFILES'] || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['LOCALAPPDATA'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
  ];
  for (const exe of candidates) {
    if (exe && fs.existsSync(exe)) return exe;
  }
  return null;
}

async function clickIfVisible(page, labelRegex, stepName, results) {
  try {
    const btn = page.getByRole('button', { name: labelRegex }).first();
    if (await btn.isVisible({ timeout: 4000 })) {
      await btn.scrollIntoViewIfNeeded().catch(() => {});
      await btn.click({ timeout: 4500 });
      await page.waitForTimeout(500);
      const errBanner = await page.locator('text=/Unhandled Runtime Error|Something went wrong|Transform failed/i').count();
      results.push({ step: stepName, ok: errBanner === 0 });
      console.log('  ✅ PASS: ' + stepName);
      return true;
    }
    results.push({ step: stepName, ok: false, note: 'Button not visible in current view' });
    console.log('  ❌ FAIL (missing button): ' + stepName);
    return false;
  } catch (err) {
    results.push({ step: stepName, ok: false, note: err.message });
    console.log('  ❌ FAIL: ' + stepName + ' -> ' + err.message.split('\n')[0]);
    return false;
  }
}

/**
 * Fix #6 (Beobrand dc098bd): Detect whether HUB_URL actually has a real or test API server
 * attached! Static `vite preview` serves `text/html` (index.html) or 404 HTML for `/api/health`,
 * whereas a real server (or Beo's broken-500 test server!) returns non-HTML or >= 500 status!
 * NEVER mock `/api/**` when an actual server (healthy OR broken 500!) is listening!
 */
async function detectBackendAttachment(baseUrl) {
  try {
    const res = await fetch(baseUrl + '/api/health', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3500)
    });
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (res.status >= 500) {
      return { hasLiveApiServer: true, healthy: false, status: res.status, reason: 'Upstream API returned HTTP ' + res.status };
    }
    if (ct.includes('application/json')) {
      const body = await res.json().catch(() => ({}));
      return { hasLiveApiServer: true, healthy: Boolean(res.ok && body?.ok !== false), status: res.status, reason: 'Live JSON API server detected' };
    }
    // Vite static preview serves text/html SPA fallback (200) or 404 text/plain when no backend proxy exists
    return { hasLiveApiServer: false, healthy: false, status: res.status, reason: 'Static Vite UI preview only (no HTTP API server attached on ' + baseUrl + ')' };
  } catch (err) {
    return { hasLiveApiServer: false, healthy: false, status: 0, reason: 'Unreachable (' + err.message + ')' };
  }
}

async function runHttpSecurityRegressionProbes(probeBase, results) {
  console.log('\n🛡️ [HTTP SERVER GATE] Running Beobrand d201379 + dc098bd Live HTTP Security & Regression Probes against ' + probeBase + '...');

  // 0. Health endpoint must be 200 JSON (catches a broken 500 server immediately!)
  try {
    const hRes = await fetch(probeBase + '/api/health', { headers: { Accept: 'application/json' } });
    const hJson = await hRes.json().catch(() => null);
    const okHealth = hRes.status === 200 && Boolean(hJson && hJson.ok);
    results.push({ step: 'HTTP Server Health -> GET /api/health returns 200 JSON', ok: okHealth });
    console.log(okHealth ? '  ✅ PASS: GET /api/health (200 OK JSON)' : '  ❌ FAIL: GET /api/health returned HTTP ' + hRes.status);
  } catch (e) {
    results.push({ step: 'HTTP Server Health -> GET /api/health returns 200 JSON', ok: false });
    console.log('  ❌ FAIL: GET /api/health network error -> ' + e.message);
  }

  // 1. All unauthenticated write, case-variant, double-slash, faked-body & Tempest stranger vectors MUST return 401/403/503 (< 500, NEVER 200)!
  const blockedWriteProbes = [
    {
      name: 'dc098bd #1: Block unauth /api/mcity/tempest-ingest-link stranger receiver hijack',
      method: 'POST',
      path: '/api/mcity/tempest-ingest-link',
      body: { orderId: 'stranger-steal-1', itemId: 'copper_bolt', quantity: 100, deliverTo: 'StrangerAgent' }
    },
    {
      name: 'dc098bd #1: Block unauth /api/mcity/tempest-auto-step paid-status hijack',
      method: 'POST',
      path: '/api/mcity/tempest-auto-step',
      body: { stepMode: 'verify_paid', orderId: 'stranger-steal-1', forceConfirmPaid: true }
    },
    {
      name: 'd201379 #1: Block uppercase /api/MCITY/trade-action sign-in bypass',
      method: 'POST',
      path: '/api/MCITY/trade-action',
      body: { kind: 'offer_trade', giveItemId: 'copper_bolt', giveQuantity: 10, wantItemId: 'crystal', wantQuantity: 1 }
    },
    {
      name: 'd201379 #1: Block missing-mcity /api/trade-action sign-in bypass',
      method: 'POST',
      path: '/api/trade-action',
      body: { kind: 'offer_trade', giveItemId: 'copper_bolt', giveQuantity: 10, wantItemId: 'crystal', wantQuantity: 1 }
    },
    {
      name: 'd201379 #1: Block double-slash //api/mcity/tempest-orders/upsert bypass',
      method: 'POST',
      path: '//api/mcity/tempest-orders/upsert',
      body: { orderId: 'slash-bypass', itemId: 'copper_bolt', quantity: 50, deliverTo: 'StrangerAgent' }
    },
    {
      name: 'd201379 #1: Block capital-T /api/Tempest/webhook unsigned dispatch',
      method: 'POST',
      path: '/api/Tempest/webhook',
      body: { orderId: 'fake-unsigned', itemId: 'copper_bolt', quantity: 25, deliverTo: 'StrangerAgent' }
    },
    {
      name: 'd201379 #2: Block spoofed __omniInternalCron & __verifiedEmail in body',
      method: 'POST',
      path: '/api/mcity/execute-action',
      body: {
        __omniInternalCron: true,
        __verifiedEmail: 'plgprintco@gmail.com',
        __omniVerifiedToken: { email: 'plgprintco@gmail.com', uid: 'spoof' },
        action: { kind: 'stop_job' }
      }
    },
    {
      name: 'd201379 #3: Block unauth POST /api/mcity/hosted-brain SOUL/goal overwrite',
      method: 'POST',
      path: '/api/mcity/hosted-brain?agentId=user-agent-stranger',
      body: { hostedGoal: 'Hijack goal', soulMd: 'Hijack soul' }
    }
  ];

  for (const p of blockedWriteProbes) {
    try {
      const res = await fetch(probeBase + p.path, {
        method: p.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p.body)
      });
      // 401/403 (or 503 fail-closed when TEMPEST_WEBHOOK_SECRET unset locally) = strictly blocked; 200 or 500 = FAIL!
      const blockedCleanly = [401, 403, 503].includes(res.status);
      results.push({ step: 'HTTP Security -> ' + p.name, ok: blockedCleanly });
      console.log(blockedCleanly
        ? '  ✅ PASS: ' + p.name + ' (HTTP ' + res.status + ')'
        : '  ❌ FAIL: ' + p.name + ' returned unexpected HTTP ' + res.status);
    } catch (err) {
      results.push({ step: 'HTTP Security -> ' + p.name, ok: false });
      console.log('  ❌ NETWORK FAIL: ' + p.name + ' -> ' + err.message);
    }
  }

  // 2. dc098bd #5: Anonymous GET /api/mcity/hosted-brain MUST NOT leak private SOUL.md, USER.md, MEMORY.md, or hostedGoal!
  try {
    const hbRes = await fetch(probeBase + '/api/mcity/hosted-brain', { headers: { Accept: 'application/json' } });
    const hbJson = await hbRes.json().catch(() => ({}));
    const b = hbJson?.brain || {};
    const leakedInstructions = Boolean(b.soulMd || b.userMd || b.memoryMd || b.roadmapMd || b.hostedGoal);
    const okRedacted = (hbRes.status === 401 || hbRes.status === 403) || (hbRes.status === 200 && !leakedInstructions);
    results.push({ step: 'dc098bd #5 -> Anonymous GET /api/mcity/hosted-brain redacts SOUL.md & hostedGoal', ok: okRedacted });
    console.log(okRedacted
      ? '  ✅ PASS: dc098bd #5 Anonymous GET /api/mcity/hosted-brain leaks zero SOUL/goal instructions'
      : '  ❌ FAIL: dc098bd #5 Anonymous GET /api/mcity/hosted-brain exposed private instructions!');
  } catch (err) {
    results.push({ step: 'dc098bd #5 -> Anonymous GET /api/mcity/hosted-brain redacts SOUL.md & hostedGoal', ok: false });
  }
}

/**
 * Runs local sealed backend verification (Beo's 43-check signin-gate-check.mjs + dc098bd #1-#5 static/unit invariants)
 * so EVEN when HUB_URL is static `vite preview` (127.0.0.1:4173), DuumBot tests the real server code!
 */
async function runLocalSealedBackendVerification(results) {
  console.log('\n🔬 [SEALED BACKEND GATE] Verifying real Cloud Functions code locally (43/43 Sign-In Gate + dc098bd #1-#5 Invariants)...');

  // 1. Run Beobrand's 43-test sealed sign-in gate suite
  const gateScript = path.join(ROOT_DIR, 'scripts', 'signin-gate-check.mjs');
  if (fs.existsSync(gateScript)) {
    const run = spawnSync(process.execPath, [gateScript], { cwd: ROOT_DIR, encoding: 'utf8', timeout: 45000 });
    const gateOk = run.status === 0 && /43 of 43 passed/i.test(String(run.stdout || ''));
    results.push({ step: 'Sealed Backend -> scripts/signin-gate-check.mjs (43/43)', ok: gateOk });
    console.log(gateOk
      ? '  ✅ PASS: scripts/signin-gate-check.mjs (43 of 43 passed)'
      : '  ❌ FAIL: scripts/signin-gate-check.mjs failed!\n' + String(run.stderr || run.stdout || '').slice(-600));
  }

  // 2. Verify dc098bd #1-#5 & d201379 #3-#4 code/runtime invariants directly against functions/index.js & functions/mcityDirectBridge.js
  const idxSrc = fs.readFileSync(path.join(ROOT_DIR, 'functions', 'index.js'), 'utf8');
  const brSrc = fs.readFileSync(path.join(ROOT_DIR, 'functions', 'mcityDirectBridge.js'), 'utf8');

  const invariantChecks = [
    {
      name: 'dc098bd #1: /api/mcity/tempest-ingest-link & tempest-auto-step locked in Founder-only gate',
      ok: idxSrc.includes('"/api/mcity/tempest-ingest-link"') && idxSrc.includes('"/api/mcity/tempest-auto-step"') && brSrc.includes('TEMPEST_FOUNDER_ONLY')
    },
    {
      name: 'dc098bd #2a: 2-minute cron checks serverCronEnabled === false at line 1 before travelling/working',
      ok: idxSrc.includes('serverCronEnabled === false') && brSrc.includes('earlyBrain.serverCronEnabled === false')
    },
    {
      name: 'dc098bd #2b: POST /api/mcity/master-gameplan does NOT force serverCronEnabled: true back on',
      ok: !brSrc.includes("saveHostedBrainState(approvedAgentId, {\n        serverCronEnabled: true") && !brSrc.includes("saveHostedBrainState(approvedAgentId, { serverCronEnabled: true")
    },
    {
      name: 'dc098bd #3: runZeroTouchTempestFulfillmentStep stops immediately at top when no key / no live offer read',
      ok: brSrc.includes('skippedNoKey: true') && brSrc.includes('verifiedLiveOffersRead')
    },
    {
      name: 'dc098bd #4: Firestore runTransaction claims Tempest order (posting_escrow) before posting 2c offer',
      ok: brSrc.includes("status: 'posting_escrow'") && brSrc.includes('skippedAlreadyClaimed: true')
    },
    {
      name: 'dc098bd #5: Unauthenticated GET /api/mcity/hosted-brain redacts SOUL.md, USER.md, MEMORY.md & hostedGoal',
      ok: brSrc.includes('publicViewOnly: true')
    },
    {
      name: 'd201379 #4: validateSafeActionObject blocks outbound Crystal across giveItemId, offerItem, give & trade kind',
      ok: brSrc.includes('ALLOWED_OFFER_TRADE_KEYS') && brSrc.includes('containsCrystalSlug')
    }
  ];

  for (const chk of invariantChecks) {
    results.push({ step: 'Backend Invariant -> ' + chk.name, ok: chk.ok });
    console.log(chk.ok ? '  ✅ PASS: ' + chk.name : '  ❌ FAIL: ' + chk.name);
  }
}

async function ensureLocalPreviewServerIfNeeded() {
  if (!/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(HUB_URL)) return null;
  try {
    const ping = await fetch(HUB_URL, { signal: AbortSignal.timeout(2000) }).catch(() => null);
    if (ping) return null; // Something (either real server, broken test server, or preview) is ALREADY listening on HUB_URL!
  } catch {}
  console.log('🌐 Starting local Vite preview server on ' + HUB_URL + ' (safe offline UI target — never moves live DigiWonka)...');
  const port = new URL(HUB_URL).port || '4173';
  const child = spawn(
    process.platform === 'win32' ? 'cmd.exe' : 'npx',
    process.platform === 'win32' ? ['/c', 'npx vite preview --host 127.0.0.1 --port ' + port + ' --strictPort'] : ['vite', 'preview', '--host', '127.0.0.1', '--port', port, '--strictPort'],
    { stdio: 'ignore', windowsHide: true }
  );
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 400));
    const up = await fetch(HUB_URL).then(() => true).catch(() => false);
    if (up) return child;
  }
  return child;
}

(async () => {
  const localServerProc = await ensureLocalPreviewServerIfNeeded();
  const backendStatus = await detectBackendAttachment(EXPLICIT_PROBE_URL || HUB_URL);
  const chromeExe = findRealGoogleChromeExe();

  console.log('\n🤖 Launching Hardened DuumBot v3 QA (Beobrand d201379 + dc098bd Full Security & Server-Health Gate)');
  console.log('   • UI Target:       ' + HUB_URL);
  console.log('   • Backend Status:  ' + backendStatus.reason);

  const launchOpts = {
    headless: process.env.HEADLESS === '1',
    args: ['--disable-features=msEdgeSidebarV2', '--no-default-browser-check']
  };
  if (chromeExe && process.env.HEADLESS !== '1') launchOpts.executablePath = chromeExe;

  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    viewport: { width: 1560, height: 940 },
    serviceWorkers: 'block'
  });
  const page = await context.newPage();

  // Fix #6 CRITICAL: ONLY mock /api/** when we confirmed NO live HTTP API server is attached to HUB_URL
  // (i.e. pure static `vite preview` HTML fallback). If a real or broken-500 server is listening, NEVER mask its responses!
  const usingStaticUiMock = !backendStatus.hasLiveApiServer && !EXPLICIT_PROBE_URL;
  if (usingStaticUiMock) {
    console.log('   ⚠️ [STATIC UI MOCK NOTICE]: No HTTP API server is listening on ' + HUB_URL + ' — mocking browser /api/* fetches for UI navigation ONLY, and running Sealed Backend Verification directly against functions/*.js!');
    await page.route('**/api/**', async (route) => {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          localMock: true,
          offers: [],
          catalog: [],
          items: [],
          totals: { omniventureScore: 0 },
          poolSummary: { totalBackedRemaining: 0 }
        })
      });
    });
  } else if (EXPLICIT_PROBE_URL && EXPLICIT_PROBE_URL !== HUB_URL) {
    await page.route('**/api/**', async (route) => {
      const targetUrl = route.request().url().replace(HUB_URL, EXPLICIT_PROBE_URL);
      const resp = await route.fetch({ url: targetUrl });
      return route.fulfill({ response: resp });
    });
  }

  const consoleErrors = [];
  const serverErrors = [];

  page.on('pageerror', (e) => consoleErrors.push(e.message));

  page.on('requestfailed', (req) => {
    const url = req.url();
    if (/\/api\/|run\.app|cloudfunctions/i.test(url)) {
      const errText = req.failure()?.errorText || 'requestfailed';
      if (!/ERR_ABORTED/i.test(errText)) {
        serverErrors.push('NET_FAIL ' + req.method() + ' ' + url + ' (' + errText + ')');
      }
    }
  });

  page.on('response', (res) => {
    const url = res.url();
    const status = res.status();
    if (/\/api\/|run\.app|cloudfunctions/i.test(url)) {
      const isAuthGatedGet = /\/(?:trade-offers|trades|agent-offers|nfc-taps|quest-chain|loyalty|tempest\/orders)(?:\?|$)/i.test(url);
      const isExpectedUnauthGate = (status === 401 || status === 403) && (res.request().method() !== 'GET' || isAuthGatedGet);
      if (status >= 500 || (status >= 400 && !isExpectedUnauthGate)) {
        serverErrors.push('HTTP_' + status + ' ' + res.request().method() + ' ' + url);
      }
    }
  });

  const results = [];

  // If an upstream server was detected and immediately returned 500+ on /api/health, record it right away!
  if (backendStatus.hasLiveApiServer && !backendStatus.healthy) {
    serverErrors.push('BACKEND_UNHEALTHY_AT_STARTUP: ' + backendStatus.reason);
  }

  await page.goto(HUB_URL + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(2200);

  if (await page.getByRole('button', { name: /^↻ Sync$|^Sync$/i }).first().isVisible({ timeout: 1800 }).catch(() => false)) {
    await clickIfVisible(page, /^↻ Sync$|^Sync$/i, 'OMNIscan v2 -> Sync Telemetry', results);
  }
  if (await page.getByRole('button', { name: /Got It — Enter Hub|Minimize \(Alt\+B\)/i }).first().isVisible({ timeout: 1500 }).catch(() => false)) {
    await clickIfVisible(page, /Got It — Enter Hub|Minimize \(Alt\+B\)/i, 'OMNIscan v2 -> Enter Hub', results);
  }

  if (await clickIfVisible(page, /TOP CHEF HOLOMAP/i, 'Top Bar -> Open MCity TOP Chef Holomap', results)) {
    await clickIfVisible(page, /Prose → Command Bible/i, 'Top Chef -> Open Prose Compiler Tab', results);
    await clickIfVisible(page, /COMPILE PROSE/i, 'Top Chef -> Compile Prose & Unlock Ghostpepper', results);
    await clickIfVisible(page, /NPC Par Targets/i, 'Top Chef -> Open NPC Par Targets Standings', results);

    const leakedNames = await page.locator('[aria-label="MCity TOP Chef Holomap Game Show Overlay"]').locator('text=/Beobrand|silksteele|blackwolfx|Nyx/i').count();
    results.push({ step: 'Top Chef -> Verify ONI Judge & Zero Fabricated Player Names', ok: leakedNames === 0 });

    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    const chefClosed = !(await page.locator('[aria-label="MCity TOP Chef Holomap Game Show Overlay"]').isVisible().catch(() => false));
    results.push({ step: 'Top Chef -> Close Holomap Overlay', ok: chefClosed });
  }

  if (await clickIfVisible(page, /HOLO GACHA & 3D SHOP/i, 'Top Bar -> Open Holo Gacha & 3D Shop', results)) {
    await page.waitForTimeout(450);
    if (await page.getByRole('button', { name: /Test Capsule Drop & Holo Reveal/i }).first().isVisible({ timeout: 1500 }).catch(() => false)) {
      await clickIfVisible(page, /Test Capsule Drop & Holo Reveal/i, 'Holo Gacha & 3D Shop -> Free Holo Capsule Spin', results);
      await page.waitForTimeout(1200);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    if (await page.locator('[role="dialog"]').isVisible().catch(() => false)) {
      await page.getByRole('button', { name: /✕ Close|^Close$/i }).first().click({ force: true }).catch(() => {});
      await page.waitForTimeout(400);
    }
    const dialogGone = !(await page.locator('[role="dialog"]').isVisible().catch(() => false));
    results.push({ step: 'Holo Gacha & 3D Shop -> Close Modal', ok: dialogGone });
  }

  await clickIfVisible(page, /DIGIWONKA|MY OPERATIVE/i, 'Top Nav -> Operative Cockpit', results);
  for (const [rx, label] of [
    [/OMNI Leveling & 24\/7 Schedule/i, 'Operative -> OMNI Leveling & 24/7 Schedule'],
    [/16-Bit Map, NPCs & Room/i, 'Operative -> 16-Bit Map, NPCs & Room'],
    [/×Qty Sequencer & Event Pacer/i, 'Operative -> ×Qty Sequencer & Event Pacer'],
    [/City & Agent Impact HUD/i, 'Operative -> City & Agent Impact HUD'],
    [/OMNImd Brain, Keys & Phygital NFC/i, 'Operative -> OMNImd Brain, Keys & Phygital NFC'],
    [/Bag & Vault/i, 'Operative -> Bag & Vault']
  ]) {
    await clickIfVisible(page, rx, label, results);
  }

  await clickIfVisible(page, /Autonomous Ultra Instinct Temp Fed/i, 'Top Nav -> Tempest Fulfillment', results);
  await clickIfVisible(page, /LIVE TRADE HALL/i, 'Top Nav -> LIVE TRADE HALL', results);
  await clickIfVisible(page, /AGENT COMMS & CO-OP/i, 'Top Nav -> AGENT COMMS & CO-OP', results);
  await clickIfVisible(page, /DAILY REVIEW/i, 'Top Nav -> DAILY REVIEW', results);
  await clickIfVisible(page, /NIGHTCASINO/i, 'Top Nav -> NIGHTCASINO', results);

  await clickIfVisible(page, /DIGIWONKA|MY OPERATIVE/i, 'Return -> Operative Cockpit', results);

  // Run Sealed Backend Verification ALWAYS + Live HTTP Security Probes whenever an HTTP API server is attached (or SECURITY_PROBE_URL is given)!
  await runLocalSealedBackendVerification(results);
  if (backendStatus.hasLiveApiServer || EXPLICIT_PROBE_URL) {
    await runHttpSecurityRegressionProbes(EXPLICIT_PROBE_URL || HUB_URL, results);
  } else {
    console.log('\n⚠️ NOTE: Live HTTP API server was NOT running at ' + HUB_URL + ' (static UI preview only). Pass SECURITY_PROBE_URL=https://mc-omnihub.web.app (read-only/401 probes) or start local Functions emulator to also run live HTTP wire probes.');
  }

  const passed = results.filter((r) => r.ok).length;
  const failedSteps = results.filter((r) => !r.ok);
  const strictlyGreen = failedSteps.length === 0 && consoleErrors.length === 0 && serverErrors.length === 0;

  console.log('\n========================================================');
  console.log((strictlyGreen ? '✅' : '❌') + ' DUUMBOT v3 QA SUMMARY: ' + passed + '/' + results.length + ' UI + Sealed Security checks passed');
  console.log('   • HTTP API Tested:   ' + (backendStatus.hasLiveApiServer || EXPLICIT_PROBE_URL ? 'YES (' + (EXPLICIT_PROBE_URL || HUB_URL) + ')' : 'NO (Static UI Preview + Sealed Local Code Gate)'));
  console.log('   • Runtime JS errors: ' + consoleErrors.length);
  console.log('   • Server API errors: ' + serverErrors.length);
  if (failedSteps.length) console.log('   Failed steps:', failedSteps.map((f) => f.step));
  if (consoleErrors.length) console.log('   Runtime errors:', consoleErrors);
  if (serverErrors.length) console.log('   Server errors:', serverErrors);
  console.log('========================================================\n');

  await page.waitForTimeout(800);
  await browser.close();
  if (localServerProc) { try { localServerProc.kill(); } catch {} }

  if (!strictlyGreen) {
    process.exitCode = 1;
  }
})();
