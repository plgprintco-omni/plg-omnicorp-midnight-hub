// Sign-in gate check. Runs your real functions/index.js on this computer, with a pretend Firebase, a pretend City
// and fake keys. It never opens the live app and never talks to the real City.
//   cd functions && npm install && cd .. && node scripts/signin-gate-check.mjs
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import { createRequire, register } from 'node:module';

// --- Nothing leaves this computer -------------------------------------------------------------------------------
const realConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const o = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (o?.host !== '127.0.0.1') throw new Error('BLOCKED: this check does not use the network (' + o?.host + ')');
  return realConnect.apply(this, args);
};
globalThis.WebSocket = class { constructor() { throw new Error('BLOCKED: no WebSocket in this check'); } };

const DIGIWONKA = 'user-agent-6rkqlez4ugh1csq';
const OWNER_KEY = 'FAKE-OWNER-CITY-KEY';
const TEMPEST_SECRET = 'fake-tempest-secret-000000';
Object.assign(process.env, {
  MCITY_API_TOKEN: OWNER_KEY, MCITY_API_KEY: OWNER_KEY, MIDNIGHT_CITY_API_KEY: OWNER_KEY, MCITY_AGENT_ID: DIGIWONKA,
  GEMINI_API_KEY: '', OMNI_BRIDGE_SECRET: 'fake-bridge-secret-000000', OMNI_VAULT_MASTER_SECRET: 'fake-vault-secret-000000000000',
  TEMPEST_WEBHOOK_SECRET: TEMPEST_SECRET, TEMPEST_SHOP_CALLBACK_URL: '', GCLOUD_PROJECT: 'fake-project'
});

// --- Pretend Firebase, kept in memory ---------------------------------------------------------------------------
const people = {
  'fake.owner.token': { uid: 'u-owner', email: 'plgprintco@gmail.com' },
  'fake.stranger.token': { uid: 'u-stranger', email: 'stranger@example.test' }
};
const store = new Map();
const snapOf = (path) => ({ id: path.split('/').pop(), exists: store.has(path), ref: docAt(path), data: () => structuredClone(store.get(path)) });
const save = (path, data, merge) => void store.set(path, { ...(merge ? store.get(path) : {}), ...data });
const docAt = (path) => ({
  id: path.split('/').pop(), path,
  get: async () => snapOf(path), set: async (d, o) => save(path, d, o?.merge), update: async (d) => save(path, d, true),
  delete: async () => void store.delete(path), collection: (c) => collectionAt(path + '/' + c),
  create: async (d) => { if (store.has(path)) throw Object.assign(new Error('ALREADY_EXISTS'), { code: 6 }); save(path, d); }
});
const collectionAt = (path, tests = [], max = Infinity) => ({
  doc: (id) => docAt(path + '/' + (id || crypto.randomUUID())),
  add: async (d) => { const ref = docAt(path + '/' + crypto.randomUUID()); await ref.set(d); return ref; },
  where: (f, op, v) => collectionAt(path, [...tests, [f, op, v]], max), orderBy: () => collectionAt(path, tests, max),
  limit: (n) => collectionAt(path, tests, n),
  get: async () => {
    const docs = [...store.keys()].filter((k) => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/'))
      .filter((k) => tests.every(([f, op, v]) => op !== '==' || store.get(k)[f] === v)).slice(0, max).map(snapOf);
    return { docs, size: docs.length, empty: !docs.length, forEach: (f) => docs.forEach(f) };
  }
});
const direct = { get: (r) => r.get(), set: (r, ...a) => r.set(...a), update: (r, d) => r.update(d), delete: (r) => r.delete() };
const firestore = Object.assign(() => ({
  collection: (c) => collectionAt(c), doc: docAt, runTransaction: (f) => f(direct),
  batch: () => ({ ...direct, commit: async () => {} })
}), { FieldValue: { serverTimestamp: () => 'now', increment: (n) => n, delete: () => null } });
const auth = () => ({
  verifyIdToken: async (t) => {
    if (!people[t]) throw new Error('bad token');
    return { ...people[t], email_verified: true, firebase: { sign_in_provider: 'google.com' } };
  }
});
globalThis.__pretend = { firestore, auth, apps: [{}], initializeApp() {} };
const pretend = {
  'firebase-admin': 'export default globalThis.__pretend;',
  'firebase-admin/app': 'export const getApps = () => [{}]; export const initializeApp = () => ({});',
  'firebase-admin/auth': 'export const getAuth = globalThis.__pretend.auth;',
  'firebase-admin/firestore': 'export const getFirestore = globalThis.__pretend.firestore; export const FieldValue = globalThis.__pretend.firestore.FieldValue;'
};
register('data:text/javascript,' + encodeURIComponent(
  `const pretend = ${JSON.stringify(pretend)};
   export const resolve = (name, ctx, next) => pretend[name]
     ? { url: 'data:text/javascript,' + encodeURIComponent(pretend[name]), shortCircuit: true } : next(name, ctx);`));

// --- Pretend City: writes down every order it is given, and whose key was used ----------------------------------
const cityCalls = [];
globalThis.fetch = async (url, init = {}) => {
  const path = new URL(String(url)).pathname;
  const key = String(init.headers?.Authorization || init.headers?.authorization || '').replace(/^Bearer /, '');
  const body = init.body ? JSON.parse(init.body) : {};
  cityCalls.push({ path, key, body });
  const answer =
    path.endsWith('/session') ? { sessionId: 's', token: 'lease for ' + key, expiresAt: Date.now() + 600000 }
    : path.endsWith('/claimable') ? { agentIds: [DIGIWONKA] }
    : path.endsWith('/actions') ? { ok: true, actionId: 'a1' }
    : path.endsWith('/context') ? { agent: { id: DIGIWONKA, name: 'DigiWonka', status: 'idle', position: { x: 10, y: 37, spaceId: 'central' } }, currentSpace: { id: 'central' } }
    : path.endsWith('/inventory') ? { inventory: { copper_bolt: 500 } }
    : path.endsWith('/progression') ? { skills: [{ id: 'cooking', level: 6, xp: 5000 }] } : {};
  return new Response(JSON.stringify(answer), { headers: { 'content-type': 'application/json' } });
};

// --- Your server, behind the same Express and body readers Google runs it with -----------------------------------
const quiet = { log: console.log, error: console.error, warn: console.warn };
console.error = console.warn = () => {};
const express = createRequire(new URL('../functions/package.json', import.meta.url))('express');
const { omniApi, omniHostedAgentCron } = await import('../functions/index.js');
const app = express();
const keepRaw = (req, _res, buf) => { req.rawBody = buf; };
app.use(express.json({ verify: keepRaw }), express.urlencoded({ extended: true, verify: keepRaw }),
  express.text({ type: 'text/*', verify: keepRaw }), express.raw({ type: '*/*', limit: '32mb', verify: keepRaw }));
app.all('/*', omniApi);
const server = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });

async function send(method, address, { as, body, headers = {}, raw } = {}) {
  const text = raw ?? (method === 'GET' ? '' : JSON.stringify(body || {}));
  const before = cityCalls.length;
  const docs = new Map([...store].map(([k, v]) => [k, JSON.stringify(v)]));
  const reply = await new Promise((ok, bad) => {
    const r = http.request({ host: '127.0.0.1', port: server.address().port, method, path: address, agent: false,
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), ...(as ? { authorization: `Bearer fake.${as}.token` } : {}), ...headers } },
    (res) => { let t = ''; res.on('data', (d) => { t += d; }).on('end', () => ok({ status: res.statusCode, text: t })); });
    r.on('error', bad).end(text);
  });
  return { ...reply,
    usedOwnerKey: cityCalls.slice(before).some((c) => c.key.includes(OWNER_KEY)),
    orders: cityCalls.slice(before).filter((c) => c.path.endsWith('/actions')).length,
    saved: [...store.keys()].filter((k) => docs.get(k) !== JSON.stringify(store.get(k))) };
}

const results = [];
function check(name, ok, seen) {
  results.push(ok);
  console.log((ok ? '  ✅ PASS: ' : '  ❌ FAIL: ') + name + (ok ? '' : '  -> ' + seen));
}
const seen = (r) => `HTTP ${r.status}${r.usedOwnerKey ? ', your key was used' : ''}${r.orders ? ', ' + r.orders + ' order(s) sent to the City' : ''}${r.saved.length ? ', saved ' + r.saved.join(' ') : ''}`;
async function refused(name, method, address, opts = {}) {
  const r = await send(method, address, opts);
  const status = opts.as ? [400, 401, 403, 404] : [401];
  check(name, status.includes(r.status) && !r.usedOwnerKey && !r.orders && !r.saved.some((k) => /Tempest|tempest_disp/.test(k)), seen(r));
}

const SALE = { giveItemId: 'copper_bolt', giveQuantity: 100, wantItemId: 'crystal', wantQuantity: 1, takerAgentId: 'user-agent-stranger' };
const ORDER = { orderId: 'forged-1', itemId: 'copper_bolt', quantity: 100, deliverTo: 'Stranger', deliverToAgentId: 'user-agent-stranger' };
const CRON_FLAG = { __omniInternalCron: true };
const YOUR_EMAIL = { __verifiedEmail: 'plgprintco@gmail.com' };

console.log('\n🛡️ 1. Another spelling of the address, nobody signed in (each must say 401)');
await refused('Capital letters: /api/MCITY/trade-action', 'POST', '/api/MCITY/trade-action', { body: SALE });
await refused('Capital API: /API/mcity/event-pacer', 'POST', '/API/mcity/event-pacer', { body: {} });
for (const r of ['trade-action', 'trades', 'liquidate', 'post-listing', 'fill-top5-slots', 'loyalty', 'agent-comms', 'chats']) {
  await refused('No mcity part: /api/' + r, 'POST', '/api/' + r, { body: SALE });
}
await refused('No mcity part, reading: GET /api/trade-offers', 'GET', '/api/trade-offers');
await refused('Extra words in front: /api/x/api/mcity/event-pacer', 'POST', '/api/x/api/mcity/event-pacer', { body: {} });
await refused('Double slashes: GET //api/mcity/tempest-orders', 'GET', '//api/mcity/tempest-orders');
await refused('Double slashes, signed-in stranger: //api/mcity/tempest-orders/upsert', 'POST', '//api/mcity/tempest-orders/upsert', { as: 'stranger', body: { ...ORDER, agentId: 'user-agent-stranger' } });

console.log('\n⚡ 2. Tempest with a capital T gets the same strict check');
const signed = (extra = {}) => {
  const raw = JSON.stringify({ ...ORDER, ...extra });
  return { raw, headers: { 'x-tempest-signature': crypto.createHmac('sha256', TEMPEST_SECRET).update(raw).digest('hex') } };
};
await refused('Signed, but with no time and no nonce (could be sent again)', 'POST', '/api/Tempest/webhook', signed());
await refused('GET /api/TEMPEST/orders, nobody signed in', 'GET', '/api/TEMPEST/orders');
await refused('POST /api/TEMPEST/process-now, nobody signed in', 'POST', '/api/TEMPEST/process-now', { body: {} });
process.env.TEMPEST_WEBHOOK_SECRET = '';
const open = await send('POST', '/api/Tempest/webhook', { body: ORDER });
check('No secret set on the server: closed, not open', open.status === 503 && !open.saved.length, seen(open));
process.env.TEMPEST_WEBHOOK_SECRET = TEMPEST_SECRET;

console.log('\n🔑 3. Cron flag or your email typed into the request');
for (const [what, extra] of [['cron flag', CRON_FLAG], ['your email', YOUR_EMAIL], ['a made-up sign-in', { __omniVerifiedToken: { uid: 'x', email: 'plgprintco@gmail.com' } }]]) {
  await refused(`Nobody signed in, ${what} in the body: /api/trade-action`, 'POST', '/api/trade-action', { body: { ...SALE, ...extra } });
}
await refused('Signed-in stranger, cron flag in the body: /api/mcity/execute-action', 'POST', '/api/mcity/execute-action', { as: 'stranger', body: { agentId: 'user-agent-stranger', action: { kind: 'stop_job' }, ...CRON_FLAG } });
await refused('Signed-in stranger, cron flag in the body: /api/mcity/post-trade', 'POST', '/api/mcity/post-trade', { as: 'stranger', body: { agentId: 'user-agent-stranger', ...SALE, ...CRON_FLAG } });
for (const q of ['__verifiedEmail=plgprintco@gmail.com', '__omniVerifiedToken[email]=plgprintco@gmail.com', '%5F%5FverifiedEmail=plgprintco@gmail.com']) {
  const r = await send('GET', '/api/mcity/live-state?' + q);
  check('Public page with ' + q + ' does not use your key', !r.usedOwnerKey, seen(r));
}

console.log('\n🌙 4. What should work still works');
for (const a of ['/api/health', '/api/mcity/live-state', '/api/mcity/hosted-brain', '/api/mcity/world-impact-stats', '/api/mcity/agent-threads', '/api/mcity/contraband/state', '/api/tempest/permanent-vault', '/api/tempest/holo-evolution']) {
  const r = await send('GET', a);
  check('Public page, nobody signed in: GET ' + a, r.status === 200, seen(r));
}
for (const a of ['/api/mcity/trades', '/api/mcity/tempest-orders', '/api/tempest/orders', '/api/mcity/thread/Th-MixedCase_1']) {
  const r = await send('GET', a, { as: 'owner' });
  check('You, signed in: GET ' + a, r.status === 200, seen(r));
}
const yours = await send('POST', '/api/mcity/trade-action', { as: 'owner', body: { ...SALE, wantQuantity: 900 } });
check('You, signed in: your own sale reaches the City on your key', yours.status === 200 && yours.orders === 1 && yours.usedOwnerKey, seen(yours));
check('IDs keep their capitals (thread Th-MixedCase_1)', cityCalls.some((c) => c.path.includes('Th-MixedCase_1')), 'the ID was changed');
store.set('omniTempestOrders/Ord-MixedCase', { orderId: 'Ord-MixedCase' });
const order = await send('GET', '/api/tempest/orders/Ord-MixedCase', { as: 'owner' });
check('IDs keep their capitals (order Ord-MixedCase)', order.status === 200, seen(order));
const memory = process.memoryUsage().rss;
const upload = await send('POST', '/api/nothing-here', { raw: Buffer.alloc(12e6), headers: { 'content-type': 'application/octet-stream' } });
const grew = Math.round((process.memoryUsage().rss - memory) / 1e6);
check('A 12 MB upload from a stranger does not fill the memory', upload.status === 404 && grew < 200, `HTTP ${upload.status}, ${grew} MB more`);
let cronError = '';
await omniHostedAgentCron.run({}).catch((e) => { cronError = e.message; });
check('The 2-minute cron still runs to the end', !cronError, cronError);

server.close();
console.log = quiet.log;
const failed = results.filter((ok) => !ok).length;
console.log(`\n${failed ? '❌' : '✅'} ${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
