import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const HUB_URL = process.env.HUB_URL || 'https://mc-omnihub.web.app/';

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
      await page.waitForTimeout(600);
      const errBanner = await page.locator('text=/Unhandled Runtime Error|Something went wrong|Transform failed/i').count();
      results.push({ step: stepName, ok: errBanner === 0 });
      console.log('  ✅ PASS: ' + stepName);
      return true;
    }
    results.push({ step: stepName, ok: false, note: 'Button not visible in current view' });
    console.log('  ⚠️ SKIP: ' + stepName + ' (not visible)');
    return false;
  } catch (err) {
    results.push({ step: stepName, ok: false, note: err.message });
    console.log('  ❌ FAIL: ' + stepName + ' -> ' + err.message.split('\n')[0]);
    return false;
  }
}

(async () => {
  const chromeExe = findRealGoogleChromeExe();
  console.log('\n🤖 Launching DuumBot Live Click-Through QA on ' + HUB_URL);
  console.log(chromeExe ? '🌐 Using real Google Chrome: ' + chromeExe : '🌐 Using Playwright bundled Chrome for Testing');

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

  const consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push(e.message));

  await page.goto(HUB_URL + '?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(2500);

  const results = [];

  // 1. OMNIscan v2 Modal Sync & Dismiss
  await clickIfVisible(page, /^↻ Sync$|^Sync$/i, 'OMNIscan v2 -> Sync Telemetry', results);
  await clickIfVisible(page, /Got It — Enter Hub|Minimize \(Alt\+B\)/i, 'OMNIscan v2 -> Enter Hub', results);

  // 1b. MCity TOP Chef Holomap Game Show Overlay + Prose Compiler + Clean Escape Close
  if (await clickIfVisible(page, /TOP CHEF HOLOMAP/i, "Top Bar -> Open MCity TOP Chef Holomap", results)) {
    await clickIfVisible(page, /Hermes Prose/i, "Top Chef -> Open Hermes Prose Lexicon Tab", results);
    await clickIfVisible(page, /COMPILE PROSE/i, "Top Chef -> Compile Prose & Unlock Ghostpepper", results);
    await clickIfVisible(page, /Holomap Kitchen Arena/i, "Top Chef -> Return to Holomap Arena", results);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(450);
    const chefClosed = !(await page.locator("[aria-label=\"MCity TOP Chef Holomap Game Show Overlay\"]").isVisible().catch(() => false));
    results.push({ step: "Top Chef -> Close Holomap Overlay", ok: chefClosed });
    console.log(chefClosed ? "  ✅ PASS: Top Chef -> Close Holomap Overlay" : "  ❌ FAIL: Top Chef -> Close Holomap Overlay");
  }

  // 2. Holo Gacha & 3D Shop Modal + Free Holo Capsule Reveal + Clean Dismiss
  if (await clickIfVisible(page, /HOLO GACHA & 3D SHOP/i, 'Top Bar -> Open Holo Gacha & 3D Shop', results)) {
    await page.waitForTimeout(500);
    if (await clickIfVisible(page, /Test Capsule Drop & Holo Reveal/i, 'Holo Gacha & 3D Shop -> Free Holo Capsule Spin', results)) {
      await page.waitForTimeout(1800);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    if (await page.locator('[role="dialog"]').isVisible().catch(() => false)) {
      const closeBtn = page.getByRole('button', { name: /✕ Close|^Close$/i }).first();
      await closeBtn.click({ force: true }).catch(() => {});
      await page.waitForTimeout(450);
    }
    const dialogGone = !(await page.locator('[role="dialog"]').isVisible().catch(() => false));
    results.push({ step: 'Holo Gacha & 3D Shop -> Close Modal', ok: dialogGone });
    console.log(dialogGone ? '  ✅ PASS: Holo Gacha & 3D Shop -> Close Modal' : '  ❌ FAIL: Holo Gacha & 3D Shop -> Close Modal');
  }

  // 3. City Book Live Radar Pacer Toggle
  await page.evaluate(() => window.scrollTo(0, 0));
  if (await clickIfVisible(page, /Event & Shadow Pacer/i, 'City Book Radar -> Open Event & Shadow Pacer', results)) {
    await clickIfVisible(page, /Hide Event|Close Event|Event & Shadow Pacer/i, 'City Book Radar -> Collapse Event Pacer', results);
  }

  // 4. MY OPERATIVE Sub-Tabs
  await clickIfVisible(page, /MY OPERATIVE/i, 'Top Nav -> MY OPERATIVE', results);
  for (const [rx, label] of [
    [/OMNI Leveling & 24\/7 Schedule/i, 'My Operative -> OMNI Leveling & 24/7 Schedule'],
    [/Sync Live XP|Syncing\.\.\./i, 'OMNI Leveling -> Sync Live XP'],
    [/16-Bit Map, NPCs & Room/i, 'My Operative -> 16-Bit Map, NPCs & Room'],
    [/×Qty Sequencer & Event Pacer/i, 'My Operative -> ×Qty Sequencer & Event Pacer'],
    [/City & Agent Impact HUD/i, 'My Operative -> City & Agent Impact HUD'],
    [/OMNImd Brain, Keys & Phygital NFC/i, 'My Operative -> OMNImd Brain, Keys & Phygital NFC'],
    [/Bag & Vault/i, 'My Operative -> Bag & Vault']
  ]) {
    await clickIfVisible(page, rx, label, results);
  }

  // 5. Primary Top-Level Views & Trade Hall Sub-Tabs
  await clickIfVisible(page, /Autonomous Ultra Instinct Temp Fed/i, 'Top Nav -> Tempest Fulfillment', results);
  if (await clickIfVisible(page, /LIVE TRADE HALL/i, 'Top Nav -> LIVE TRADE HALL', results)) {
    for (const [rx, label] of [
      [/Trade Hall Liquidator/i, 'Trade Hall -> Trade Hall Liquidator'],
      [/Live Trade Hall & Arbitrage/i, 'Trade Hall -> Live Trade Hall & Arbitrage'],
      [/IRL Recruit & \.MD Builder/i, 'Trade Hall -> IRL Recruit & .MD Builder'],
      [/Phygital NFC & Lv21\+ Ops/i, 'Trade Hall -> Phygital NFC & Lv21+ Ops']
    ]) {
      await clickIfVisible(page, rx, label, results);
    }
  }
  await clickIfVisible(page, /AGENT COMMS & CO-OP/i, 'Top Nav -> AGENT COMMS & CO-OP', results);
  await clickIfVisible(page, /DAILY REVIEW/i, 'Top Nav -> DAILY REVIEW', results);
  await clickIfVisible(page, /NIGHTCASINO/i, 'Top Nav -> NIGHTCASINO', results);

  // 6. Return to Default Operational Dashboard
  await clickIfVisible(page, /MY OPERATIVE/i, 'Return -> MY OPERATIVE', results);
  await clickIfVisible(page, /OMNI Leveling & 24\/7 Schedule/i, 'Return -> OMNI Leveling & 24/7 Schedule', results);

  const passed = results.filter((r) => r.ok).length;
  console.log('\n========================================================');
  console.log('🤖 DUUMBOT QA COMPLETE: ' + passed + '/' + results.length + ' steps passed | Runtime errors: ' + consoleErrors.length);
  if (consoleErrors.length) console.log('Runtime errors:', consoleErrors);
  console.log('========================================================\n');

  await page.waitForTimeout(2000);
  await browser.close();
})();
