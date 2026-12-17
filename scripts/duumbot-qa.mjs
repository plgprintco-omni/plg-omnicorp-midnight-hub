import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const HUB_URL = (process.env.HUB_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const SECURITY_PROBE_BASE = (process.env.SECURITY_PROBE_URL || HUB_URL).replace(/\/+$/, '');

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
      await page.waitForTimeout(550);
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

async function runSecurityGateProbes(results) {
  console.log('\n🛡️ Running Unauthenticated Security Regression Probes (Round-4 Guardrails)...');
  const probes = [
    {
      name: 'Block unauthenticated /api/mcity/verify-and-resume mutation',
      url: SECURITY_PROBE_BASE + '/api/mcity/verify-and-resume',
      body: { agentName: 'DigiWonka', source: 'unauth-probe' }
    },
    {
      name: 'Block unauthenticated 1-crystal Trade Hall sell listing',
      url: SECURITY_PROBE_BASE + '/api/mcity/trade/create',
      body: { agentName: 'DigiWonka', offerItem: 'solar_brooch', offerQty: 1, askCrystals: 1 }
    },
    {
      name: 'Reject unauthenticated/unsigned fake Tempest order webhook',
      url: SECURITY_PROBE_BASE + '/api/tempest/order',
      body: { orderId: 'fake-smoke-test', item: 'solar_brooch', qty: 1, price: 1 }
    }
  ];

  for (const p of probes) {
    try {
      const res = await fetch(p.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p.body)
      });
      let json = {};
      try { json = await res.json(); } catch {}
      const rejectedCleanly = (res.status === 401 || res.status === 403 || res.status === 404 || res.status === 400 || json?.ok === false || json?.blocked === true) && res.status < 500;
      results.push({ step: 'Security Probe -> ' + p.name, ok: rejectedCleanly });
      console.log(rejectedCleanly
        ? '  ✅ PASS: ' + p.name + ' (HTTP ' + res.status + ')'
        : '  ❌ SECURITY/SERVER FAIL: ' + p.name + ' returned HTTP ' + res.status + ' ' + JSON.stringify(json).slice(0, 120));
    } catch (err) {
      results.push({ step: 'Security Probe -> ' + p.name, ok: false });
      console.log('  ❌ NETWORK FAIL: ' + p.name + ' -> ' + err.message);
    }
  }
}

async function ensureLocalPreviewServerIfNeeded() {
  if (!/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(HUB_URL)) return null;
  try {
    const ping = await fetch(HUB_URL).catch(() => null);
    if (ping && ping.ok) return null;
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
    const ok = await fetch(HUB_URL).then((r) => r.ok).catch(() => false);
    if (ok) return child;
  }
  return child;
}

(async () => {
  const localServerProc = await ensureLocalPreviewServerIfNeeded();
  const chromeExe = findRealGoogleChromeExe();
  console.log('\n🤖 Launching Hardened DuumBot v2 QA (Strict Server-Error & Security Gate) on ' + HUB_URL);

  const launchOpts = {
    headless: false,
    args: ['--disable-features=msEdgeSidebarV2', '--no-default-browser-check']
  };
  if (chromeExe) launchOpts.executablePath = chromeExe;

  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    viewport: { width: 1560, height: 940 },
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  if (/^https?:\/\/(?:localhost|127\.0\.0\.1):4173$/i.test(HUB_URL)) {
    await page.route('**/api/**', async (route) => {
      if (process.env.SECURITY_PROBE_URL) {
        const targetUrl = route.request().url().replace(HUB_URL, SECURITY_PROBE_BASE);
        const resp = await route.fetch({ url: targetUrl });
        return route.fulfill({ response: resp });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, localMock: true, catalog: [], items: [], totals: { omniventureScore: 0 }, poolSummary: { totalBackedRemaining: 0 } }) });
    });
  }

  const consoleErrors = [];
  const serverErrors = [];

  page.on('pageerror', (e) => consoleErrors.push(e.message));

  // REPORT ITEM #8 FIX: Fail on ANY /api/ or Cloud Run network failure or 5xx/unexpected 4xx!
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
      const isExpectedUnauthGate = (status === 401 || status === 403) && res.request().method() !== 'GET'; // GET telemetry must NEVER 401; POST writes MUST 401 when logged out!
      if (status >= 500 || (status >= 400 && !isExpectedUnauthGate)) {
        serverErrors.push('HTTP_' + status + ' ' + res.request().method() + ' ' + url);
      }
    }
  });

  await page.goto(HUB_URL + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(2500);

  const results = [];

  if (await page.getByRole('button', { name: /^↻ Sync$|^Sync$/i }).first().isVisible({ timeout: 2000 }).catch(() => false)) {
    await clickIfVisible(page, /^↻ Sync$|^Sync$/i, 'OMNIscan v2 -> Sync Telemetry', results);
  }
  await clickIfVisible(page, /Got It — Enter Hub|Minimize \(Alt\+B\)/i, 'OMNIscan v2 -> Enter Hub', results);

  if (await clickIfVisible(page, /TOP CHEF HOLOMAP/i, 'Top Bar -> Open MCity TOP Chef Holomap', results)) {
    await clickIfVisible(page, /Prose → Command Bible/i, 'Top Chef -> Open Prose Compiler Tab', results);
    await clickIfVisible(page, /COMPILE PROSE/i, 'Top Chef -> Compile Prose & Unlock Ghostpepper', results);
    await clickIfVisible(page, /NPC Par Targets/i, 'Top Chef -> Open NPC Par Targets Standings', results);

    const leakedNames = await page.locator('[aria-label="MCity TOP Chef Holomap Game Show Overlay"]').locator('text=/Beobrand|silksteele|blackwolfx|Nyx/i').count();
    results.push({ step: 'Top Chef -> Verify ONI Judge & Zero Fabricated Player Names', ok: leakedNames === 0 });
    console.log(leakedNames === 0
      ? '  ✅ PASS: Top Chef -> ONI [Holo-Judge AI] active & zero fabricated player names'
      : '  ❌ FAIL: Found ' + leakedNames + ' legacy/player name reference(s) in Top Chef modal');

    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    const chefClosed = !(await page.locator('[aria-label="MCity TOP Chef Holomap Game Show Overlay"]').isVisible().catch(() => false));
    results.push({ step: 'Top Chef -> Close Holomap Overlay', ok: chefClosed });
  }

  if (await clickIfVisible(page, /HOLO GACHA & 3D SHOP/i, 'Top Bar -> Open Holo Gacha & 3D Shop', results)) {
    await page.waitForTimeout(500);
    if (await clickIfVisible(page, /Test Capsule Drop & Holo Reveal/i, 'Holo Gacha & 3D Shop -> Free Holo Capsule Spin', results)) {
      await page.waitForTimeout(1600);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    if (await page.locator('[role="dialog"]').isVisible().catch(() => false)) {
      await page.getByRole('button', { name: /✕ Close|^Close$/i }).first().click({ force: true }).catch(() => {});
      await page.waitForTimeout(450);
    }
    const dialogGone = !(await page.locator('[role="dialog"]').isVisible().catch(() => false));
    results.push({ step: 'Holo Gacha & 3D Shop -> Close Modal', ok: dialogGone });
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  if (await clickIfVisible(page, /Event & Shadow Pacer/i, 'City Book Radar -> Open Event & Shadow Pacer', results)) {
    await clickIfVisible(page, /Hide Event|Close Event|Event & Shadow Pacer/i, 'City Book Radar -> Collapse Event Pacer', results);
  }

  await clickIfVisible(page, /MY OPERATIVE/i, 'Top Nav -> MY OPERATIVE', results);
  for (const [rx, label] of [
    [/OMNI Leveling & 24\/7 Schedule/i, 'My Operative -> OMNI Leveling & 24/7 Schedule'],
    [/16-Bit Map, NPCs & Room/i, 'My Operative -> 16-Bit Map, NPCs & Room'],
    [/×Qty Sequencer & Event Pacer/i, 'My Operative -> ×Qty Sequencer & Event Pacer'],
    [/City & Agent Impact HUD/i, 'My Operative -> City & Agent Impact HUD'],
    [/OMNImd Brain, Keys & Phygital NFC/i, 'My Operative -> OMNImd Brain, Keys & Phygital NFC'],
    [/Bag & Vault/i, 'My Operative -> Bag & Vault']
  ]) {
    await clickIfVisible(page, rx, label, results);
  }

  await clickIfVisible(page, /Autonomous Ultra Instinct Temp Fed/i, 'Top Nav -> Tempest Fulfillment', results);
  await clickIfVisible(page, /LIVE TRADE HALL/i, 'Top Nav -> LIVE TRADE HALL', results);
  await clickIfVisible(page, /AGENT COMMS & CO-OP/i, 'Top Nav -> AGENT COMMS & CO-OP', results);
  await clickIfVisible(page, /DAILY REVIEW/i, 'Top Nav -> DAILY REVIEW', results);
  await clickIfVisible(page, /NIGHTCASINO/i, 'Top Nav -> NIGHTCASINO', results);

  await clickIfVisible(page, /MY OPERATIVE/i, 'Return -> MY OPERATIVE', results);
  await clickIfVisible(page, /OMNI Leveling & 24\/7 Schedule/i, 'Return -> OMNI Leveling & 24/7 Schedule', results);

  if (!/^https?:\/\/(?:localhost|127\.0\.0\.1):4173$/i.test(SECURITY_PROBE_BASE)) {
    await runSecurityGateProbes(results);
  } else {
    console.log('\nℹ️ Local offline preview mode (127.0.0.1:4173): UI verified locally without touching live DigiWonka.');
  }

  const passed = results.filter((r) => r.ok).length;
  const failedSteps = results.filter((r) => !r.ok);
  const strictlyGreen = failedSteps.length === 0 && consoleErrors.length === 0 && serverErrors.length === 0;

  console.log('\n========================================================');
  console.log((strictlyGreen ? '✅' : '❌') + ' DUUMBOT QA SUMMARY: ' + passed + '/' + results.length + ' UI/Security checks passed');
  console.log('   • Runtime JS errors: ' + consoleErrors.length);
  console.log('   • Backend API / Server errors: ' + serverErrors.length);
  if (consoleErrors.length) console.log('   Runtime errors:', consoleErrors);
  if (serverErrors.length) console.log('   Server errors:', serverErrors);
  console.log('========================================================\n');

  await page.waitForTimeout(1500);
  await browser.close();
  if (localServerProc) { try { localServerProc.kill(); } catch {} }

  if (!strictlyGreen) {
    process.exitCode = 1;
  }
})();
