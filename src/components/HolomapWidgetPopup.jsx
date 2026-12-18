import React, { useEffect, useState } from 'react';

const DEFAULT_NODES = [
  { id: 'central-workshops', label: 'Central Workshops', coords: [10, 37], tag: 'CRAFT / ENERGY' },
  { id: 'cipher-hacker-house', label: 'Cipher Hacker House', coords: [102, 14], tag: 'HACKING' },
  { id: 'canal-eddy', label: 'Canal Eddy Dock', coords: [19, 74], tag: 'FISHING / BAROMNIE' },
  { id: 'miners-cave', label: 'Copper Bison Miners Cave', coords: [22, 44], tag: 'MINING' }
];

export default function HolomapWidgetPopup({ onClose }) {
  const [manifest, setManifest] = useState({ nodes: DEFAULT_NODES, source: 'fallback' });
  const [selected, setSelected] = useState(DEFAULT_NODES[0]);
  const [statusMsg, setStatusMsg] = useState('Ready');

  useEffect(() => {
    fetch('/api/widget/holomap')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.nodes) && d.nodes.length) {
          setManifest(d);
          setSelected(d.nodes[0]);
        }
      })
      .catch(() => {});
  }, []);

  const emitToHost = (event, payload) => {
    const msg = { source: 'omni-holomap-widget', event, payload, ts: Date.now() };
    try {
      if (window.opener && window.opener !== window) {
        window.opener.postMessage(msg, '*');
      }
    } catch {}
    setStatusMsg(`Sent ${event} (${payload.id})`);
  };

  const dispatchScoped = async () => {
    setStatusMsg('Dispatching...');
    try {
      const res = await fetch('/api/widget/holomap/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'tempest.dispatch.requested', nodeId: selected.id, nonce: String(Date.now()) })
      });
      const data = await res.json().catch(() => ({}));
      setStatusMsg(res.ok ? `Dispatched: ${selected.id}` : `Blocked (${res.status}): ${data.error || data.code || 'auth required'}`);
    } catch (err) {
      setStatusMsg(`Error: ${err.message}`);
    }
  };

  return (
    <div className="min-h-screen bg-[#070510] text-zinc-100 p-4 font-mono">
      <div className="max-w-3xl mx-auto rounded-xl border border-cyan-400/40 bg-[#0d1122] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-3">
          <div>
            <div className="text-xs uppercase tracking-wider text-cyan-300">OMNIhub Pop-Out Holomap Widget</div>
            <div className="text-sm text-zinc-400">Tempest Fed API Bridge • Zero Custody • Origin-Scoped</div>
          </div>
          {onClose && (
            <button type="button" onClick={onClose} className="rounded border border-zinc-700 px-2.5 py-1 text-xs hover:bg-zinc-800">
              Close
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {manifest.nodes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => { setSelected(n); emitToHost('holomap.pin.selected', n); }}
              className={`text-left rounded-lg border p-3 transition ${selected?.id === n.id ? 'border-amber-400 bg-amber-500/15' : 'border-zinc-800 bg-zinc-950/70 hover:border-cyan-500/50'}`}
            >
              <div className="text-xs text-amber-300 font-bold">{n.tag || 'NODE'}</div>
              <div className="text-sm font-semibold">{n.label}</div>
              <div className="text-[11px] text-zinc-400">({n.coords?.[0]}, {n.coords?.[1]})</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
          <div className="text-xs text-emerald-300">{statusMsg}</div>
          <div className="flex gap-2">
            <button type="button" onClick={() => emitToHost('widget.session.ping', selected)} className="rounded border border-cyan-400/60 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200">
              Ping Opener
            </button>
            <button type="button" onClick={dispatchScoped} className="rounded border border-amber-400 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200">
              Dispatch Scoped Action
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
