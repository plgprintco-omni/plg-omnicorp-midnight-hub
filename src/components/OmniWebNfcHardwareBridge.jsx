import React, { useEffect, useState } from 'react';
import { subscribeToAuthChanges, subscribeToTenantNfcQueue, ensureRecruitIdToken } from '../firebase';

export default function OmniWebNfcHardwareBridge({ defaultAgent = 'DigiWonka' }) {
  const [authUser, setAuthUser] = useState(null);
  const [tagLabel, setTagLabel] = useState('OMNICARD-DOOM-01');
  const [itemId, setItemId] = useState('cooked_fish');
  const [qty, setQty] = useState(5);
  const [askPrice, setAskPrice] = useState(120);
  const [takerAgentId, setTakerAgentId] = useState('');
  const [tagMode, setTagMode] = useState('hub_deeplink');
  const [ndefSupported, setNdefSupported] = useState(false);
  const [scanningNfc, setScanningNfc] = useState(false);
  const [writingNfc, setWritingNfc] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [statusLog, setStatusLog] = useState('');
  const [lastScannedRecord, setLastScannedRecord] = useState(null);
  const [queueRows, setQueueRows] = useState([]);
  const [decidingId, setDecidingId] = useState('');

  useEffect(() => {
    setNdefSupported(typeof window !== 'undefined' && 'NDEFReader' in window);
    const unsub = subscribeToAuthChanges((u) => setAuthUser(u));
    return () => { if (typeof unsub === 'function') unsub(); };
  }, []);

  useEffect(() => {
    if (!authUser?.uid) {
      setQueueRows([]);
      return () => {};
    }
    const unsubQ = subscribeToTenantNfcQueue(
      authUser.uid,
      (rows) => setQueueRows(Array.isArray(rows) ? rows : []),
      () => {}
    );
    return () => { if (typeof unsubQ === 'function') unsubQ(); };
  }, [authUser?.uid]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://mc-omnihub.web.app';
  const cleanQty = Math.max(1, Number(qty) || 1);
  const cleanAsk = Math.max(1, Number(askPrice) || 1);
  const netAfterFee = Math.floor(cleanAsk * 0.97);

  const generatedNfcUrl = tagMode === 'direct_api'
    ? `${origin}/api/nfc/scan?tenant=${encodeURIComponent(authUser?.uid || 'founder')}&tag=${encodeURIComponent(tagLabel)}&item=${encodeURIComponent(itemId)}&qty=${cleanQty}&ask=${cleanAsk}&nonce=${Date.now()}`
    : `${origin}/?nfc=1&tag=${encodeURIComponent(tagLabel)}&nfc_item=${encodeURIComponent(itemId)}&qty=${cleanQty}&ask=${cleanAsk}${takerAgentId.trim() ? '&taker=' + encodeURIComponent(takerAgentId.trim()) : ''}`;

  const handleCopyNfcUrl = async () => {
    try {
      await navigator.clipboard.writeText(generatedNfcUrl);
      setCopiedUrl(true);
      setStatusLog('Copied NDEF Tag URL to clipboard — ready for NFC Tools or direct Web NFC flash.');
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch (err) {
      setStatusLog('Clipboard copy note: ' + (err?.message || err));
    }
  };

  const handleHardwareWriteTag = async () => {
    if (!('NDEFReader' in window)) {
      setStatusLog('Web NFC Hardware Writer requires Android Chrome (e.g. Galaxy S23 Ultra) over HTTPS. Use Copy NDEF URL or Test Tap on desktop.');
      return;
    }
    setWritingNfc(true);
    setStatusLog('Hold physical NTAG213 / NTAG215 / NTAG216 chip against the back of your phone to flash...');
    try {
      const ndef = new window.NDEFReader();
      await ndef.write({
        records: [{ recordType: 'url', data: generatedNfcUrl }]
      });
      setStatusLog('✅ Successfully flashed NDEF URL onto physical NFC tag (' + tagLabel + ')!');
    } catch (err) {
      setStatusLog('NFC Write failed/cancelled: ' + (err?.message || err));
    } finally {
      setWritingNfc(false);
    }
  };

  const handleHardwareScanTag = async () => {
    if (!('NDEFReader' in window)) {
      setStatusLog('Web NFC Hardware Reader requires Android Chrome over HTTPS. Running Live API Tap Simulation instead...');
      await handleSimulateLiveTap();
      return;
    }
    setScanningNfc(true);
    setStatusLog('📡 Web NFC Scanner armed — tap any OMNIcard, Gacha capsule, or Seat Totem tag now...');
    try {
      const ndef = new window.NDEFReader();
      await ndef.scan();
      ndef.onreading = (event) => {
        const serial = event?.serialNumber || 'UNKNOWN-UID';
        let decoded = '';
        const recs = event?.message?.records || [];
        for (const r of recs) {
          try {
            const dec = new TextDecoder();
            decoded = dec.decode(r.data);
          } catch {}
        }
        setLastScannedRecord({ serial, url: decoded, ts: new Date().toLocaleTimeString() });
        setStatusLog('✅ Physical Tag Read [' + serial + ']: ' + (decoded || '(empty NDEF)'));
        setScanningNfc(false);
      };
      ndef.onreadingerror = () => {
        setStatusLog('Could not read NFC tag — hold tag steady for 1 second.');
      };
    } catch (err) {
      setStatusLog('NFC Scan error: ' + (err?.message || err));
      setScanningNfc(false);
    }
  };

  const handleSimulateLiveTap = async () => {
    setTestingApi(true);
    setStatusLog('Testing live /api/nfc/scan Phygital Bridge endpoint...');
    try {
      const nonce = 'tap_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      const res = await fetch('/api/nfc/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: authUser?.uid || 'founder_test',
          tenantUid: authUser?.uid || 'founder_test',
          tagId: tagLabel,
          itemId,
          quantity: cleanQty,
          askPrice: cleanAsk,
          takerAgentId: takerAgentId.trim() || undefined,
          nonce,
          timestamp: Date.now(),
          simulatedTap: true
        })
      });
      const rawTxt = await res.text();
      let data = null;
      try { data = JSON.parse(rawTxt); } catch {}
      const msg = data?.message || data?.error || data?.status || ('HTTP ' + res.status);
      setLastScannedRecord({
        serial: 'SIM-' + tagLabel,
        url: generatedNfcUrl,
        apiStatus: res.status,
        apiMsg: msg,
        ts: new Date().toLocaleTimeString()
      });
      setStatusLog('📡 /api/nfc/scan responded (HTTP ' + res.status + '): ' + msg);
    } catch (err) {
      setStatusLog('NFC API test error: ' + (err?.message || err));
    } finally {
      setTestingApi(false);
    }
  };

  const handleQueueDecision = async (offerId, decision) => {
    if (!offerId) return;
    setDecidingId(offerId);
    try {
      let token = '';
      try { token = await ensureRecruitIdToken({ allowInteractiveFallback: false }); } catch {}
      const res = await fetch('/api/mcity/nfc-queue-decision', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {})
        },
        body: JSON.stringify({
          uid: authUser?.uid,
          offerId,
          decision
        })
      });
      const data = await res.json().catch(() => ({}));
      setStatusLog('Queue ' + decision.toUpperCase() + ' (' + offerId + '): ' + (data?.message || data?.error || ('HTTP ' + res.status)));
    } catch (err) {
      setStatusLog('Queue decision error: ' + (err?.message || err));
    } finally {
      setDecidingId('');
    }
  };

  return (
    <div className='my-3 rounded-2xl border-2 border-cyan-500/45 bg-slate-950/90 p-3.5 sm:p-4 font-mono text-xs text-slate-200 shadow-[0_0_28px_rgba(34,211,238,0.16)]'>
      <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-cyan-500/25 pb-2.5'>
        <div className='flex flex-wrap items-center gap-2'>
          <span className='rounded-lg border border-cyan-400 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-black text-cyan-200'>
            📲 PHYGITAL WEB NFC HARDWARE &amp; TAP EXECUTOR
          </span>
          <span className={'rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ' + (ndefSupported ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200' : 'border-amber-400/60 bg-amber-500/15 text-amber-200')}>
            {ndefSupported ? '● Android Web NFC Hardware Ready (NDEFReader)' : '● Universal URL / QR / API Tap Mode (Desktop & Mobile)'}
          </span>
        </div>
        <div className='text-[11px] text-slate-400'>
          Operative: <strong className='text-cyan-300'>{defaultAgent}</strong> • Net Escrow (97%): <strong className='text-emerald-300'>{netAfterFee}c</strong>
        </div>
      </div>

      <div className='mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5'>
        <div>
          <label className='block text-[10px] font-bold uppercase text-slate-400 mb-1'>Physical Tag / Totem ID</label>
          <input type='text' value={tagLabel} onChange={(e) => setTagLabel(e.target.value)} className='w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none' />
        </div>
        <div>
          <label className='block text-[10px] font-bold uppercase text-slate-400 mb-1'>Midnight City Item ID</label>
          <input type='text' value={itemId} onChange={(e) => setItemId(e.target.value)} className='w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none' />
        </div>
        <div>
          <label className='block text-[10px] font-bold uppercase text-slate-400 mb-1'>Qty &amp; Ask (Coins)</label>
          <div className='flex gap-1.5'>
            <input type='number' min='1' value={qty} onChange={(e) => setQty(e.target.value)} className='w-1/2 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-emerald-300 focus:border-cyan-400 focus:outline-none' />
            <input type='number' min='1' value={askPrice} onChange={(e) => setAskPrice(e.target.value)} className='w-1/2 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-amber-300 focus:border-cyan-400 focus:outline-none' />
          </div>
        </div>
        <div>
          <label className='block text-[10px] font-bold uppercase text-slate-400 mb-1'>Direct B2B Taker (Optional)</label>
          <input type='text' value={takerAgentId} onChange={(e) => setTakerAgentId(e.target.value)} placeholder='takerAgentId (blank = public)' className='w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none' />
        </div>
        <div>
          <label className='block text-[10px] font-bold uppercase text-slate-400 mb-1'>NFC Payload Target</label>
          <select value={tagMode} onChange={(e) => setTagMode(e.target.value)} className='w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none'>
            <option value='hub_deeplink'>Hub Tap Deep-Link (?nfc=1)</option>
            <option value='direct_api'>Serverless Webhook (/api/nfc/scan)</option>
          </select>
        </div>
      </div>

      <div className='mt-2.5 rounded-xl border border-slate-800 bg-slate-900/90 p-2.5'>
        <div className='text-[10px] font-bold uppercase text-cyan-300 mb-1'>NDEF URI Payload (NTAG213 / 215 / 216 Ready):</div>
        <div className='break-all text-[11px] text-slate-300 select-all'>{generatedNfcUrl}</div>
      </div>

      <div className='mt-3 flex flex-wrap items-center gap-2'>
        <button type='button' onClick={handleCopyNfcUrl} className='rounded-xl border border-cyan-400/70 bg-cyan-500/20 px-3 py-2 text-[11px] font-black text-cyan-100 hover:bg-cyan-500/30 cursor-pointer'>
          {copiedUrl ? '✅ Copied NDEF URL!' : '📋 Copy NDEF Tag URL'}
        </button>
        <button type='button' onClick={handleHardwareWriteTag} disabled={writingNfc} className='rounded-xl border border-fuchsia-400/70 bg-fuchsia-500/20 px-3 py-2 text-[11px] font-black text-fuchsia-100 hover:bg-fuchsia-500/30 cursor-pointer'>
          {writingNfc ? '⏳ Hold Tag to Phone...' : '📲 Flash Physical NFC Tag (Web NFC)'}
        </button>
        <button type='button' onClick={handleHardwareScanTag} disabled={scanningNfc} className='rounded-xl border border-emerald-400/70 bg-emerald-500/20 px-3 py-2 text-[11px] font-black text-emerald-100 hover:bg-emerald-500/30 cursor-pointer'>
          {scanningNfc ? '📡 Listening for NFC Tap...' : '📡 Scan Physical NFC Tag'}
        </button>
        <button type='button' onClick={handleSimulateLiveTap} disabled={testingApi} className='rounded-xl border border-amber-400/70 bg-amber-500/20 px-3 py-2 text-[11px] font-black text-amber-100 hover:bg-amber-500/30 cursor-pointer'>
          {testingApi ? '⏳ Pinging /api/nfc/scan...' : '⚡ Test Live NFC Tap (/api/nfc/scan)'}
        </button>
      </div>

      {statusLog && (
        <div className='mt-2.5 rounded-xl border border-cyan-500/35 bg-cyan-950/40 px-3 py-2 text-[11.5px] text-cyan-100'>
          {statusLog}
        </div>
      )}

      {lastScannedRecord && (
        <div className='mt-2 rounded-xl border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-[11px] text-emerald-200'>
          <strong>Last Tap Diagnostics ({lastScannedRecord.ts}):</strong> UID <code>{lastScannedRecord.serial}</code>
          {lastScannedRecord.apiStatus ? ` • Backend HTTP ${lastScannedRecord.apiStatus} (${lastScannedRecord.apiMsg})` : ''}
        </div>
      )}

      {queueRows.length > 0 && (
        <div className='mt-3 space-y-1.5 border-t border-slate-800 pt-2.5'>
          <div className='text-[11px] font-black text-amber-300'>📥 LIVE PHYGITAL NFC OFFER QUEUE ({queueRows.length})</div>
          {queueRows.slice(0, 6).map((row) => (
            <div key={row.id} className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2'>
              <div>
                <span className='font-bold text-white'>{row.itemId || row.item || 'NFC Payload'}</span>
                <span className='ml-2 text-emerald-300'>×{row.quantity || row.qty || 1}</span>
                {row.askPrice && <span className='ml-2 text-amber-300'>@ {row.askPrice}c</span>}
                <span className='ml-2 text-[10px] text-slate-400'>[{row.status || 'pending'}]</span>
              </div>
              {(!row.status || row.status === 'pending') && (
                <div className='flex items-center gap-1.5'>
                  <button type='button' disabled={decidingId === row.id} onClick={() => handleQueueDecision(row.id, 'approve')} className='rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/35 cursor-pointer'>
                    Approve &amp; Execute
                  </button>
                  <button type='button' disabled={decidingId === row.id} onClick={() => handleQueueDecision(row.id, 'reject')} className='rounded-lg border border-rose-400/60 bg-rose-500/15 px-2.5 py-1 text-[10.5px] font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer'>
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
