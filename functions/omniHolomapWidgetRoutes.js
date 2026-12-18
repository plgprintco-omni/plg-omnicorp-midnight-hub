import crypto from 'node:crypto';

const WIDGET_NODES = [
  { id: 'central-workshops', label: 'Central Workshops', coords: [10, 37], tag: 'CRAFT / ENERGY' },
  { id: 'cipher-hacker-house', label: 'Cipher Hacker House', coords: [102, 14], tag: 'HACKING' },
  { id: 'canal-eddy', label: 'Canal Eddy Dock', coords: [19, 74], tag: 'FISHING / BAROMNIE' },
  { id: 'miners-cave', label: 'Copper Bison Miners Cave', coords: [22, 44], tag: 'MINING' }
];

function verifyWidgetHmac(req) {
  const secret = String(process.env.HOLOMAP_WIDGET_WEBHOOK_SECRET || '').trim();
  if (!secret) return { ok: false, status: 503, code: 'WIDGET_SECRET_UNCONFIGURED', error: 'Fail-closed: widget secret not set.' };
  const sig = String(req.headers['x-omni-signature'] || '').trim();
  const ts = Number(req.headers['x-omni-timestamp'] || 0);
  const nonce = String(req.headers['x-omni-nonce'] || '').trim();
  if (!sig || !ts || !nonce || Math.abs(Date.now() - ts) > 300000) {
    return { ok: false, status: 401, code: 'INVALID_HEADERS', error: 'Missing or expired timestamp/nonce.' };
  }
  const raw = JSON.stringify(req.body || {});
  const expected = crypto.createHmac('sha256', secret).update(`${ts}.${nonce}.${raw}`).digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 403, code: 'BAD_SIGNATURE', error: 'HMAC check failed.' };
  }
  return { ok: true };
}

export function registerHolomapWidgetRoutes(app) {
  app.get('/api/widget/holomap', (req, res) => {
    const allowed = String(process.env.HOLOMAP_WIDGET_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const origin = String(req.headers.origin || '').trim();
    if (allowed.length && origin && allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    return res.status(200).json({
      ok: true,
      lane: 'tempest-fed-widget',
      custody: 'none',
      nodes: WIDGET_NODES
    });
  });

  app.post('/api/widget/holomap/dispatch', (req, res) => {
    const check = verifyWidgetHmac(req);
    if (!check.ok) {
      return res.status(check.status).json({ ok: false, code: check.code, error: check.error });
    }
    const event = String(req.body?.event || '').trim();
    const allowedEvents = new Set(['holomap.pin.selected', 'widget.session.ping', 'tempest.dispatch.requested']);
    if (!allowedEvents.has(event)) {
      return res.status(400).json({ ok: false, code: 'DISALLOWED_EVENT', error: 'Event outside widget allowlist.' });
    }
    return res.status(200).json({
      ok: true,
      accepted: true,
      event,
      nodeId: String(req.body?.nodeId || '').trim(),
      receivedAt: new Date().toISOString()
    });
  });
}
