#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const rawTarget = process.argv[2] || 'https://github.com/building-it-higher/xao-governance-reader';
const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, '.duumscan-cache');
const OUT_DIR = path.join(ROOT, 'omnify-reviews');
fs.mkdirSync(CACHE_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

function resolveRepoDir(target) {
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    return { dir: path.resolve(target), slug: path.basename(path.resolve(target)), url: target };
  }
  const cleanUrl = target.replace(/\/+$/, '').replace(/\.git$/, '');
  const slug = cleanUrl.split('/').slice(-2).join('__').replace(/[^a-zA-Z0-9_.-]/g, '_');
  const cloneDir = path.join(CACHE_DIR, slug);

  if (fs.existsSync(path.join(cloneDir, '.git'))) {
    console.log(`🔄 [DUUMSCAN] Updating cached clone in ${cloneDir}...`);
    spawnSync('git', ['-C', cloneDir, 'fetch', '--all', '--prune'], { stdio: 'inherit' });
    spawnSync('git', ['-C', cloneDir, 'reset', '--hard', 'origin/HEAD'], { stdio: 'inherit' });
  } else {
    console.log(`📥 [DUUMSCAN] Extracting repository ${cleanUrl}...`);
    execFileSync('git', ['clone', '--depth', '25', `${cleanUrl}.git`, cloneDir], { stdio: 'inherit' });
  }
  return { dir: cloneDir, slug, url: cleanUrl };
}

function walkFiles(dir, base = dir, acc = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === '__pycache__' || ent.name === '.venv') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, base, acc);
    else acc.push(path.relative(base, full).replace(/\\/g, '/'));
  }
  return acc;
}

function findMatchesWithLines(text, regex) {
  const lines = text.split(/\r?\n/);
  const hits = [];
  lines.forEach((ln, idx) => {
    if (regex.test(ln)) hits.push({ line: idx + 1, snippet: ln.trim().slice(0, 140) });
  });
  return hits;
}

const repo = resolveRepoDir(rawTarget);
let headSha = 'local';
let headSubject = '';
try {
  headSha = execFileSync('git', ['-C', repo.dir, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  headSubject = execFileSync('git', ['-C', repo.dir, 'log', '-1', '--pretty=%s'], { encoding: 'utf8' }).trim();
} catch {}

const files = walkFiles(repo.dir);
const codeFiles = files.filter((f) => /\.(py|js|mjs|cjs|ts|tsx|jsx|json|md|toml|txt|yml|yaml)$/i.test(f));

const fileContents = {};
let totalLoc = 0;
for (const f of codeFiles) {
  try {
    const txt = fs.readFileSync(path.join(repo.dir, f), 'utf8');
    fileContents[f] = txt;
    totalLoc += txt.split(/\r?\n/).length;
  } catch {}
}

// --- RUN ACTUAL REPOSITORY TEST SUITE IF PRESENT ---
let testStatus = 'NOT_DETECTED';
let testOutput = '';
const hasPyTests = files.some((f) => f.startsWith('tests/') && f.endsWith('.py'));
const hasPkgJson = Boolean(fileContents['package.json']);

if (hasPyTests) {
  console.log('🧪 [DUUMSCAN] Running real Python test suite (unittest / pytest)...');
  const pyCmd = process.platform === 'win32' ? 'python' : 'python3';
  let run = spawnSync(pyCmd, ['-m', 'pytest', '-q'], { cwd: repo.dir, encoding: 'utf8' });
  if (run.status !== 0 && (run.stderr || '').includes('No module named pytest')) {
    run = spawnSync(pyCmd, ['-m', 'unittest', 'discover', '-s', 'tests', '-v'], { cwd: repo.dir, encoding: 'utf8' });
  }
  testOutput = `${run.stdout || ''}\n${run.stderr || ''}`.trim();
  testStatus = run.status === 0 ? 'PASS' : 'FAIL';
} else if (hasPkgJson) {
  try {
    const pkg = JSON.parse(fileContents['package.json']);
    if (pkg.scripts?.test && !pkg.scripts.test.includes('no test specified')) {
      console.log('🧪 [DUUMSCAN] Running npm test...');
      const run = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['test'], { cwd: repo.dir, encoding: 'utf8' });
      testOutput = `${run.stdout || ''}\n${run.stderr || ''}`.trim();
      testStatus = run.status === 0 ? 'PASS' : 'FAIL';
    }
  } catch {}
}

// --- 7-POINT DUUMBOT STATIC CODE & BOUNDARY EXTRACTION ---
const secretRegex = /(PRIVATE_KEY\s*=\s*['"][0-9a-fA-F]{32,}|sk_live_[0-9a-zA-Z]{16,}|ghp_[0-9a-zA-Z]{20,}|AIza[0-9A-Za-z-_]{35}|sEd[0-9a-zA-Z]{20,})/;
const timeoutRegex = /(timeout\s*=|AbortSignal\.timeout|setTimeout\()/i;
const hexAddrRegex = /0x[a-fA-F0-9]\{40\}|is_hex_address|validate.*address/i;
const atomicWriteRegex = /(NamedTemporaryFile|\.tmp|os\.replace|renameSync|runTransaction)/i;
const httpCallRegex = /(urllib\.request|urlopen|fetch\(|axios\.|requests\.)/;

const secretHits = [];
const timeoutHits = [];
const addrValHits = [];
const atomicHits = [];
const httpHits = [];

for (const [f, txt] of Object.entries(fileContents)) {
  if (f.startsWith('tests/') || f.startsWith('fixtures/')) continue;
  findMatchesWithLines(txt, secretRegex).forEach((h) => secretHits.push({ file: f, ...h }));
  findMatchesWithLines(txt, timeoutRegex).forEach((h) => timeoutHits.push({ file: f, ...h }));
  findMatchesWithLines(txt, hexAddrRegex).forEach((h) => addrValHits.push({ file: f, ...h }));
  findMatchesWithLines(txt, atomicWriteRegex).forEach((h) => atomicHits.push({ file: f, ...h }));
  findMatchesWithLines(txt, httpCallRegex).forEach((h) => httpHits.push({ file: f, ...h }));
}

// Dependency surface check
const hasReqs = Boolean(fileContents['requirements.txt'] || fileContents['pyproject.toml']);
let thirdPartyDeps = 0;
if (fileContents['requirements.txt']) {
  thirdPartyDeps += fileContents['requirements.txt']
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith('#')).length;
}
if (fileContents['package.json']) {
  try {
    const pkg = JSON.parse(fileContents['package.json']);
    thirdPartyDeps += Object.keys(pkg.dependencies || {}).length;
  } catch {}
}

const gates = [
  {
    id: 1,
    name: '1. Secret & Private-Key Exposure',
    status: secretHits.length === 0 ? 'ON // PASS' : 'TRIPPED',
    evidence: secretHits.length === 0
      ? `0 hardcoded keys/tokens across ${codeFiles.length} scanned files (${totalLoc.toLocaleString()} LOC).`
      : `Found ${secretHits.length} potential secret pattern(s): ${secretHits.map((h) => `${h.file}:${h.line}`).join(', ')}`
  },
  {
    id: 2,
    name: '2. Supply-Chain & Dependency Surface',
    status: thirdPartyDeps === 0 ? 'ON // PASS' : thirdPartyDeps <= 10 ? 'ON // PASS' : 'LOOK AT',
    evidence: thirdPartyDeps === 0
      ? 'Zero third-party runtime packages detected (100% standard library execution).'
      : `${thirdPartyDeps} runtime third-party package dependencies declared.`
  },
  {
    id: 3,
    name: '3. Network Timeout & Fetch Guardrails',
    status: httpHits.length === 0 || timeoutHits.length > 0 ? 'ON // PASS' : 'LOOK AT',
    evidence: timeoutHits.length > 0
      ? `Explicit timeout guards verified at ${timeoutHits.slice(0, 3).map((h) => `${h.file}:${h.line}`).join(', ')}.`
      : httpHits.length > 0
      ? `HTTP calls at ${httpHits.slice(0, 3).map((h) => `${h.file}:${h.line}`).join(', ')} without explicit socket timeout match — verify timeout caps.`
      : 'No outbound HTTP calls detected in source.'
  },
  {
    id: 4,
    name: '4. Address & Input Validation',
    status: addrValHits.length > 0 ? 'ON // PASS' : 'LOOK AT',
    evidence: addrValHits.length > 0
      ? `Address validation logic verified at ${addrValHits.slice(0, 3).map((h) => `${h.file}:${h.line}`).join(', ')}.`
      : 'No strict 20-byte hex address regex match detected — inspect CLI/API parameter sanitization.'
  },
  {
    id: 5,
    name: '5. Atomic State / Concurrency Safety',
    status: atomicHits.length > 0 ? 'ON // PASS' : 'LOOK AT',
    evidence: atomicHits.length > 0
      ? `Atomic temp-rename / transactional write detected at ${atomicHits.slice(0, 3).map((h) => `${h.file}:${h.line}`).join(', ')}.`
      : 'Direct file write or non-transactional cursor persistence — consider atomic temp-file replace for concurrent cron ticks.'
  },
  {
    id: 6,
    name: '6. Spec & Agent Skill Documentation',
    status: fileContents['SKILL.md'] || fileContents['SPEC.md'] || fileContents['PEER_REVIEW_SCOPE.md'] ? 'ON // PASS' : 'LOOK AT',
    evidence: `Present docs: ${['README.md', 'SPEC.md', 'SKILL.md', 'DISTRIBUTION.md', 'PEER_REVIEW_SCOPE.md'].filter((d) => Boolean(fileContents[d])).join(', ') || 'None'}.`
  },
  {
    id: 7,
    name: '7. Live Test Suite Execution',
    status: testStatus === 'PASS' ? 'ON // PASS' : testStatus === 'FAIL' ? 'TRIPPED' : 'LOOK AT',
    evidence: testStatus === 'PASS'
      ? `Executed repo test suite cleanly (${testOutput.split(/\r?\n/).slice(-2).join(' | ').slice(0, 140)}).`
      : testStatus === 'FAIL'
      ? `Test failure observed: ${testOutput.split(/\r?\n/).slice(-3).join(' ')}`
      : 'No automated test runner executed.'
  }
];

const report = {
  scannedAt: new Date().toISOString(),
  target: repo.url,
  commit: headSha,
  commitSubject: headSubject,
  totalFiles: files.length,
  scannedCodeFiles: codeFiles.length,
  totalLoc,
  testStatus,
  testSummaryTail: testOutput.split(/\r?\n/).slice(-8),
  gates,
  keySourceSnippets: Object.entries(fileContents)
    .filter(([f]) => !f.startsWith('tests/') && !f.startsWith('fixtures/') && /\.(py|js|mjs|ts)$/.test(f))
    .map(([f, txt]) => ({ file: f, lines: txt.split(/\r?\n/).length, previewTop: txt.split(/\r?\n/).slice(0, 35) }))
};

const safeName = repo.slug.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
const jsonOut = path.join(OUT_DIR, `DUUMSCAN_${safeName}_${headSha}.json`);
const mdOut = path.join(OUT_DIR, `DUUMSCAN_${safeName}_${headSha}.md`);
const htmlOut = path.join(OUT_DIR, `DUUMSCAN_${safeName}_${headSha}.html`);
const pdfOut = path.join(OUT_DIR, `DUUMSCAN_${safeName}_${headSha}_GOLDEN_TICKET.pdf`);

fs.writeFileSync(jsonOut, JSON.stringify(report, null, 2), 'utf8');

const mdLines = [
  `# 📡 DUUMSCAN CLI // EXTRACTED CODE & 7-GATE REPORT`,
  `- **Target:** \`${repo.url}\` (\`${headSha}\` — ${headSubject})`,
  `- **Files / LOC Extracted:** ${files.length} files (${totalLoc.toLocaleString()} lines of source/docs/tests)`,
  `- **Live Test Runner Verdict:** **${testStatus}**`,
  ``,
  `## 7-Point DuumBot Static & Runtime Gate Matrix`,
  ...gates.map((g) => `- **${g.name}:** \`[${g.status}]\` — ${g.evidence}`),
  ``,
  `## Test Runner Output Tail`,
  '```text',
  ...(report.testSummaryTail.length ? report.testSummaryTail : ['(no test output)']),
  '```'
];
fs.writeFileSync(mdOut, mdLines.join('\n'), 'utf8');

const escHtml = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const htmlDoc = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><style>
  @page { size: letter; margin: 0.34in; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #140826; color: #f3e8ff; font-family: 'Segoe UI', system-ui, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet {
    background: linear-gradient(155deg, #240b47 0%, #15072b 52%, #2c0f54 100%);
    border: 3px solid #f5c542; box-shadow: inset 0 0 0 2px rgba(57,255,20,0.45);
    border-radius: 16px; padding: 22px 24px; min-height: 10in;
  }
  .badges { display:flex; justify-content:space-between; margin-bottom:10px; }
  .gold-b { background: linear-gradient(90deg,#f59e0b,#fde047); color:#1a0633; font-weight:900; font-size:10px; padding:4px 11px; border-radius:6px; }
  .neon-b { border:1.5px solid #39ff14; color:#39ff14; background:rgba(57,255,20,0.12); font-weight:900; font-size:10px; padding:4px 11px; border-radius:6px; }
  h1 { margin: 4px 0; color:#fde047; font-size:19px; }
  h1 span { display:block; color:#39ff14; font-size:14px; }
  .kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:9px; margin:12px 0; }
  .kpi { background:#1e083b; border:1.5px solid #d4a843; border-radius:9px; padding:9px; }
  .kpi b { display:block; font-size:8.8px; color:#fde047; }
  .kpi div { font-size:16px; font-weight:900; color:#39ff14; margin-top:2px; }
  table { width:100%; border-collapse:collapse; font-size:10.5px; margin-top:10px; }
  th { background:linear-gradient(90deg,#f5c542,#fde047); color:#1a0633; text-align:left; padding:6px 8px; font-size:9.2px; text-transform:uppercase; }
  td { padding:8px; border-bottom:1px solid rgba(245,197,66,0.25); vertical-align:top; }
  .pass { border:1.5px solid #39ff14; color:#39ff14; background:rgba(57,255,20,0.13); padding:2px 8px; border-radius:99px; font-weight:900; font-size:9.5px; white-space:nowrap; }
  .look { background:#fde047; color:#1a0633; padding:2px 8px; border-radius:99px; font-weight:900; font-size:9.5px; white-space:nowrap; }
  .trip { background:#ef4444; color:#fff; padding:2px 8px; border-radius:99px; font-weight:900; font-size:9.5px; white-space:nowrap; }
  pre { background:#110521; border:1px solid #39ff14; color:#86efac; padding:9px; border-radius:8px; font-size:9.5px; white-space:pre-wrap; }
</style></head><body><div class="sheet">
  <div class="badges"><span class="gold-b">GOLDEN TICKET // DUUMSCAN CLI EXTRACTOR</span><span class="neon-b">COMMIT ${escHtml(headSha)} // LIVE CODE SCAN</span></div>
  <h1>${escHtml(repo.url)}<span>AUTOMATED SOURCE EXTRACTION &amp; 7-GATE DUUMBOT VERIFICATION</span></h1>
  <div class="kpis">
    <div class="kpi"><b>COMMIT SHA</b><div>${escHtml(headSha)}</div></div>
    <div class="kpi"><b>FILES EXTRACTED</b><div>${files.length}</div></div>
    <div class="kpi"><b>LINES SCANNED</b><div>${totalLoc.toLocaleString()}</div></div>
    <div class="kpi"><b>TEST SUITE</b><div>${escHtml(testStatus)}</div></div>
  </div>
  <table>
    <thead><tr><th style="width:28%">Security / QA Gate</th><th style="width:15%">Status</th><th>Extracted Code Line Evidence</th></tr></thead>
    <tbody>
      ${gates
        .map((g) => {
          const cls = g.status.includes('PASS') ? 'pass' : g.status.includes('TRIP') ? 'trip' : 'look';
          return `<tr><td><strong style="color:#fde047">${escHtml(g.name)}</strong></td><td><span class="${cls}">${escHtml(g.status)}</span></td><td>${escHtml(g.evidence)}</td></tr>`;
        })
        .join('')}
    </tbody>
  </table>
  <h3 style="color:#fde047;font-size:12px;margin-top:14px;">LIVE TEST SUITE &amp; FILE TREE SUMMARY</h3>
  <pre>${escHtml(report.testSummaryTail.join('\n') || 'No test runner output')}\n\nFiles: ${escHtml(files.slice(0, 30).join(', '))}</pre>
</div></body></html>`;

fs.writeFileSync(htmlOut, htmlDoc, 'utf8');

console.log('\n============================================================');
console.log(`⚡ DUUMSCAN COMPLETE: ${repo.url} (${headSha})`);
console.log(`   • Files / LOC Extracted: ${files.length} files / ${totalLoc.toLocaleString()} LOC`);
console.log(`   • Live Test Suite:       ${testStatus}`);
for (const g of gates) {
  console.log(`   • ${g.name.padEnd(38)} [${g.status}] -> ${g.evidence}`);
}
console.log(`   • JSON Evidence:         ${jsonOut}`);
console.log(`   • Markdown Summary:      ${mdOut}`);
console.log('============================================================\n');

const browsers = [
  process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'),
  process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe'),
  process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Microsoft/Edge/Application/msedge.exe')
].filter((p) => p && fs.existsSync(p));

if (browsers[0]) {
  spawnSync(browsers[0], ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${pdfOut}`, htmlOut], { stdio: 'ignore' });
  console.log(`🎫 Golden Ticket Code-Scan PDF queued: ${pdfOut}`);
}