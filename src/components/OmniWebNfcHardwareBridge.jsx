import OmniNfcPreemptConfirmModal from './OmniNfcPreemptConfirmModal.jsx';
import { evaluateAgentControlAccess } from '../utils/agentOwnershipGuard.js';
import React, { useEffect, useState } from 'react';
import { subscribeToAuthChanges, subscribeToTenantNfcQueue, ensureRecruitIdToken } from '../firebase';

const PHYGITAL_TASK_PRESETS = [
  {
    id: 'hack_memecoin',
    badge: '🪙 MEMECOIN HACK',
    label: 'Phygital Memecoin -> Hack Memecoin Task',
    defaultProduct: 'SNEK Phygital Memecoin',
    defaultTagId: 'MEMECOIN-SNEK-01',
    skill: 'hacking',
    targetItem: 'meme_coin',
    qty: 25
  },
  {
    id: 'forge_doombot',
    badge: '🎭 DOOMBOT FORGE',
    label: 'Duum Mask / Relic -> Forge Engineering Parts',
    defaultProduct: 'Dr. Duum Mask NFC Relic',
    defaultTagId: 'OMNICARD-DUUM-01',
    skill: 'engineering',
    targetItem: 'transit_actuator',
    qty: 20
  },
  {
    id: 'gacha_contraband',
    badge: '🎱 GACHA DROP',
    label: 'Gacha Capsule -> Infiltration Contraband Run',
    defaultProduct: 'Golden Ball Gacha Capsule',
    defaultTagId: 'GACHA-GOLD-01',
    skill: 'infiltration',
    targetItem: 'contraband_solar_brooch',
    qty: 15
  },
  {
    id: 'bistro_ration',
    badge: '🍲 BISTRO RATION',
    label: 'Chef Token -> Farm-to-Stove Cooking Batch',
    defaultProduct: 'Midnight Bistro Token',
    defaultTagId: 'TOTEM-STOVE-01',
    skill: 'cooking',
    targetItem: 'rooftop_tomato_soup',
    qty: 20
  },
  {
    id: 'custom_task',
    badge: '🛠️ CUSTOM TASK',
    label: 'Custom Any-Skill Phygital Trigger',
    defaultProduct: 'PLG Custom OMNIcard',
    defaultTagId: 'OMNICARD-CUSTOM-01',
    skill: 'hacking',
    targetItem: 'encrypted_packet',
    qty: 30
  }
];

const ALL_MCITY_SKILLS = [
  'hacking', 'infiltration', 'engineering', 'smithing', 'mining',
  'farming', 'cooking', 'chemistry', 'crafting', 'woodcutting',
  'scavenging', 'fishing', 'energy', 'combat', 'defence',
  'vitality', 'bounty_hunting', 'agility', 'ranged', 'trading'
];

export default function OmniWebNfcHardwareBridge({ defaultAgent = 'DigiWonka', onTaskTriggered }) {
  const [authUser, setAuthUser] = useState(null);
  const [bridgeMode, setBridgeMode] = useState('task_trigger');
  const [selectedPresetId, setSelectedPresetId] = useState('hack_memecoin');
  const [productName, setProductName] = useState('SNEK Phygital Memecoin');
  const [tagLabel, setTagLabel] = useState('MEMECOIN-SNEK-01');
  const [taskSkill, setTaskSkill] = useState('hacking');
  const [targetItem, setTargetItem] = useState('meme_coin');
  const [repeatQty, setRepeatQty] = useState(25);
  const [coinTicker, setCoinTicker] = useState('SNEK');
  const [autoPinSchedule, setAutoPinSchedule] = useState(true);
  const [urlRoutingStyle, setUrlRoutingStyle] = useState('hub_autorun');

  const [askPrice, setAskPrice] = useState(120);
  const [takerAgentId, setTakerAgentId] = useState('');

  const [ndefSupported, setNdefSupported] = useState(false);
  const [writingNfc, setWritingNfc] = useState(false);
  const [scanningNfc, setScanningNfc] = useState(false);
  const [firingTap, setFiringTap] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [statusLog, setStatusLog] = useState('');
  const [lastExecution, setLastExecution] = useState(null);
  const [nfcPreemptModalData, setNfcPreemptModalData] = useState(null);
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

  const applyPreset = (preset) => {
    setSelectedPresetId(preset.id);
    setProductName(preset.defaultProduct);
    setTagLabel(preset.defaultTagId);
    setTaskSkill(preset.skill);
    setTargetItem(preset.targetItem);
    setRepeatQty(preset.qty);
    setBridgeMode('task_trigger');
    setStatusLog('Loaded preset: ' + preset.label + ' — ready to flash onto NTAG213/215/216 or test live!');
  };

  const handleCoinTickerChange = (ticker) => {
    setCoinTicker(ticker);
    if (selectedPresetId === 'hack_memecoin') {
      setProductName(ticker + ' Phygital Memecoin');
      setTagLabel('MEMECOIN-' + ticker + '-01');
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://mc-omnihub.web.app';
  const cleanQty = Math.max(1, Math.min(500, Number(repeatQty) || 1));
  const cleanAsk = Math.max(1, Number(askPrice) || 1);
  const netAfterFee = Math.floor(cleanAsk * 0.97);

  const encodedNdefUrl = bridgeMode === 'task_trigger'
    ? (urlRoutingStyle === 'direct_webhook'
        ? (origin + '/api/mcity/nfc-trigger-task?tag=' + encodeURIComponent(tagLabel) +
           '&product=' + encodeURIComponent(productName) +
           '&task=' + encodeURIComponent(selectedPresetId) +
           '&skill=' + encodeURIComponent(taskSkill) +
           '&item=' + encodeURIComponent(targetItem) +
           '&qty=' + cleanQty +
           '&pinFocus=' + (autoPinSchedule ? '1' : '0'))
        : (origin + '/?nfc_trigger=1&tag=' + encodeURIComponent(tagLabel) +
           '&product=' + encodeURIComponent(productName) +
           '&task=' + encodeURIComponent(selectedPresetId) +
           '&skill=' + encodeURIComponent(taskSkill) +
           '&item=' + encodeURIComponent(targetItem) +
           '&qty=' + cleanQty +
           '&pinFocus=' + (autoPinSchedule ? '1' : '0')))
    : (origin + '/?nfc=1&tag=' + encodeURIComponent(tagLabel) +
       '&nfc_item=' + encodeURIComponent(targetItem) +
       '&qty=' + cleanQty +
       '&ask=' + cleanAsk +
       (takerAgentId.trim() ? '&taker=' + encodeURIComponent(takerAgentId.trim()) : ''));

  const byteLen = new TextEncoder().encode(encodedNdefUrl).length + 7;
  const chipFitLabel = byteLen <= 137
    ? 'Fits NTAG213 (144B), NTAG215 & NTAG216'
    : (byteLen <= 492 ? 'Fits NTAG215 (504B) & NTAG216' : 'Fits NTAG216 (888B)');

  const handleCopyNdefUrl = async () => {
    try {
      await navigator.clipboard.writeText(encodedNdefUrl);
      setCopiedUrl(true);
      setStatusLog('✅ Copied NDEF Tag URI (' + byteLen + 'B — ' + chipFitLabel + ')! Paste into NFC Tools -> Write -> URL/URI, or flash directly on Android Chrome.');
      setTimeout(() => setCopiedUrl(false), 2600);
    } catch (err) {
      setStatusLog('Clipboard error: ' + (err?.message || err));
    }
  };

  const handleSaveCloudProfile = async () => {
    if (!nfcControlGate.allowed) {
      setStatusLog("🔒 " + nfcControlGate.message);
      return;
    }
    try {
      let idTok = "";
      try { idTok = await ensureRecruitIdToken({ allowInteractiveFallback: false }); } catch {}
      const res = await fetch("/api/mcity/nfc-profiles", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(idTok ? { Authorization: "Bearer " + idTok } : {})
        },
        body: JSON.stringify({
          profile: {
            id: selectedPresetId + "_" + tagLabel,
            badge: "📲 " + productName.slice(0, 22),
            product: productName,
            tagId: tagLabel,
            skill: taskSkill,
            item: targetItem,
            qty: cleanQty
          }
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) throw new Error(data?.error || ("HTTP " + res.status));
      setStatusLog("☁️ Saved [" + productName + " / " + tagLabel + "] to your Google account — now accessible inside OMNIscan & Daily Review on every device!");
    } catch (err) {
      setStatusLog("❌ Cloud save failed: " + (err?.message || err));
    }
  };
  const handleDownloadTagSpec = () => {
    const spec = {
      schema: 'plg-omnicorp-phygital-ndef-v2',
      tagId: tagLabel,
      productName,
      bridgeMode,
      preset: selectedPresetId,
      skill: taskSkill,
      targetItem,
      repeatQty: cleanQty,
      ndefRecords: [{ recordType: 'url', data: encodedNdefUrl }],
      estimatedBytes: byteLen,
      compatibleChips: ['NTAG213', 'NTAG215', 'NTAG216', 'NTAG424-DNA']
    };
    const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = tagLabel.toLowerCase().replace(/[^a-z0-9_-]/g, '-') + '-ndef.json';
    a.click();
    setStatusLog('💾 Downloaded ' + a.download + ' NFC programmer spec!');
  };

  const handleFlashPhysicalTag = async () => {
    if (!('NDEFReader' in window)) {
      setStatusLog('ℹ️ Direct browser NFC tag writing requires Chrome on Android (e.g. your Galaxy S23 Ultra). On PC, click "📋 Copy NDEF URL" or "📱 Phone QR" to write via NFC Tools, or click "🚀 Push Task Now" to launch the live Memecoin Hack task right now!');
      return;
    }
    setWritingNfc(true);
    setStatusLog('📲 HOLD PHYSICAL NFC STICKER / 3D-PRINTED MEMECOIN TO BACK OF PHONE NOW — writing ' + byteLen + 'B NDEF payload...');
    try {
      const ndef = new window.NDEFReader();
      await ndef.write({ records: [{ recordType: 'url', data: encodedNdefUrl }] });
      setStatusLog('✅ TAG FLASHED! Physical tag [' + tagLabel + '] is now armed: tapping "' + productName + '" automatically starts ' + taskSkill.toUpperCase() + ' (' + targetItem + ' ×' + cleanQty + ')!');
    } catch (err) {
      setStatusLog('❌ Web NFC Write aborted/failed: ' + (err?.message || err));
    } finally {
      setWritingNfc(false);
    }
  };

  const decodeNdefRecordPayload = (record) => {
    if (!record || !record.data) return "";
    try {
      const bytes = new Uint8Array(record.data.buffer, record.data.byteOffset, record.data.byteLength);
      if (record.recordType === "url" || record.recordType === "absolute-url") {
        return new TextDecoder().decode(bytes);
      }
      if (record.recordType === "text" && bytes.length > 1) {
        const langLen = bytes[0] & 0x3f;
        return new TextDecoder().decode(bytes.subarray(1 + langLen));
      }
      return new TextDecoder().decode(bytes);
    } catch {
      return "";
    }
  };

  const handleScanPhysicalTag = async () => {
    if (!("NDEFReader" in window)) {
      await handleExecuteLiveTapNow("");
      return;
    }
    setScanningNfc(true);
    setStatusLog("📡 Web NFC Scanner ARMED — hold your flashed Memecoin, Mask, or OMNIcard to the back of your phone...");
    try {
      const ndef = new window.NDEFReader();
      await ndef.scan();
      ndef.onreading = async (event) => {
        const serial = event?.serialNumber || "UID-VERIFIED";
        let scannedUrl = "";
        const recs = (event && event.message && event.message.records) || [];
        for (const r of recs) {
          const decoded = decodeNdefRecordPayload(r).trim();
          if (decoded.startsWith("http://") || decoded.startsWith("https://") || decoded.includes("nfc_trigger=") || decoded.includes("nfc-trigger-task")) {
            scannedUrl = decoded;
            break;
          }
        }
        let overridePayload = null;
        if (scannedUrl) {
          try {
            const parsed = new URL(scannedUrl, window.location.origin);
            const sp = parsed.searchParams;
            overridePayload = {
              tagLabel: sp.get("tag") || sp.get("tagId") || tagLabel,
              productName: sp.get("product") || productName,
              presetId: sp.get("task") || sp.get("preset") || selectedPresetId,
              skill: sp.get("skill") || sp.get("focusSkill") || taskSkill,
              item: sp.get("item") || sp.get("targetItem") || targetItem,
              qty: Math.max(1, Math.min(500, Number(sp.get("qty") || repeatQty) || 25)),
              pinFocus: sp.get("pinFocus") ? sp.get("pinFocus") !== "0" : autoPinSchedule
            };
            setTagLabel(overridePayload.tagLabel);
            setProductName(overridePayload.productName);
            setSelectedPresetId(overridePayload.presetId);
            setTaskSkill(overridePayload.skill);
            setTargetItem(overridePayload.item);
            setRepeatQty(overridePayload.qty);
          } catch {}
        }
        setScanningNfc(false);
        await handleExecuteLiveTapNow(serial, overridePayload);
      };
    } catch (err) {
      setScanningNfc(false);
      setStatusLog("NFC Scan error: " + (err?.message || err));
    }
  };

  const nfcControlGate = evaluateAgentControlAccess({ authUser, agentName: defaultAgent });

  const handleExecuteLiveTapNow = async (hardwareUid = "", tagOverride = null, executionMode = "ask_if_busy") => {
    if (!nfcControlGate.allowed) {
      setStatusLog("🔒 " + nfcControlGate.message);
      return;
    }
    const effProduct = (tagOverride && tagOverride.productName) || productName;
    const effTag = (tagOverride && tagOverride.tagLabel) || tagLabel;
    const effPreset = (tagOverride && tagOverride.presetId) || selectedPresetId;
    const effSkill = (tagOverride && tagOverride.skill) || taskSkill;
    const effItem = (tagOverride && tagOverride.item) || targetItem;
    const effQty = (tagOverride && tagOverride.qty) || cleanQty;
    const effPin = tagOverride && typeof tagOverride.pinFocus === "boolean" ? tagOverride.pinFocus : autoPinSchedule;

    setFiringTap(true);
    setStatusLog("⚡ Tapping \"" + effProduct + "\" (" + effTag + ") -> dispatching live " + effSkill.toUpperCase() + " (" + effItem + " ×" + effQty + ") task to " + defaultAgent + "...");
    try {
      if (bridgeMode === "task_trigger") {
        let idTok = "";
        try { idTok = await ensureRecruitIdToken({ allowInteractiveFallback: false }); } catch {}
        const res = await fetch("/api/mcity/nfc-trigger-task", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(idTok ? { Authorization: "Bearer " + idTok } : {})
          },
          body: JSON.stringify({
            tagId: hardwareUid ? (effTag + " [" + hardwareUid + "]") : effTag,
            product: effProduct,
            task: effPreset,
            skill: effSkill,
            item: effItem,
            qty: effQty,
            pinFocus: effPin,
            executionMode,
            forcePush: executionMode === "preempt_and_resume"
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data?.ok === false) {
          throw new Error(data?.error || ("HTTP " + res.status));
        }
        if (data.needsConfirmation) {
          setNfcPreemptModalData({
            hardwareUid,
            tagOverride: { tagLabel: effTag, productName: effProduct, presetId: effPreset, skill: effSkill, item: effItem, qty: effQty, pinFocus: effPin },
            currentTaskLabel: data.currentTaskLabel,
            incomingTask: data.incomingTask || { tagId: effTag, productName: effProduct, focusSkill: effSkill, targetItem: effItem, repeatQty: effQty }
          });
          setStatusLog("⏸️ Active task detected (" + data.currentTaskLabel + ") — confirm whether to stop it & start [" + effProduct + "] (auto-resumes after)!");
          return;
        }
        setNfcPreemptModalData(null);
        setLastExecution({
          ts: new Date().toLocaleTimeString(),
          productName: data.productName || effProduct,
          tagId: data.tagId || effTag,
          skill: data.focusSkill || effSkill,
          targetItem: data.targetItem || effItem,
          qty: data.repeatQty || effQty,
          summary: data.tickSummary || "Live task started in Midnight City!"
        });
        setStatusLog("🚀 LIVE TASK DISPATCHED! [" + (data.productName || effProduct) + "] -> " + (data.tickSummary || "Started in Midnight City!"));
        if (typeof onTaskTriggered === "function") onTaskTriggered(data);
      } else {
        const res = await fetch("/api/nfc/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantUid: authUser?.uid || "founder_test",
            tagId: effTag,
            itemId: effItem,
            quantity: effQty,
            askPrice: cleanAsk,
            takerAgentId: takerAgentId.trim() || undefined,
            nonce: "tap_" + Date.now()
          })
        });
        const txt = await res.text();
        setStatusLog("📡 Trade Escrow NFC Endpoint (/api/nfc/scan) HTTP " + res.status + ": " + txt.slice(0, 180));
      }
    } catch (err) {
      setStatusLog("❌ Trigger error: " + (err?.message || err));
    } finally {
      setFiringTap(false);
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
        body: JSON.stringify({ uid: authUser?.uid, offerId, decision })
      });
      const data = await res.json().catch(() => ({}));
      setStatusLog('Queue ' + decision.toUpperCase() + ': ' + (data?.message || data?.error || ('HTTP ' + res.status)));
    } catch (err) {
      setStatusLog('Queue decision error: ' + (err?.message || err));
    } finally {
      setDecidingId('');
    }
  };

  const qrImgUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=' + encodeURIComponent(encodedNdefUrl);

  return (
    <div id="omni-nfc-tag-programmer" className="my-3 rounded-2xl border-2 border-cyan-400/60 bg-gradient-to-br from-[#040d1a] via-[#071326] to-[#090d1f] p-3.5 sm:p-5 font-mono text-xs text-slate-100 shadow-[0_0_35px_rgba(34,211,238,0.2)]">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 border-b border-cyan-500/25 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-cyan-300 bg-cyan-500/25 px-3 py-1 text-xs font-black tracking-wide text-cyan-100">
              📲 PHYGITAL NFC TAG PROGRAMMER &amp; MEMECOIN TASK FORGE
            </span>
            <span className={'rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ' + (ndefSupported ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-amber-400/70 bg-amber-500/15 text-amber-200')}>
              {ndefSupported ? '● Android Chrome Web NFC Writer Ready' : '● Universal NDEF Tag Programmer + Live Tap Trigger'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-300">
            Load any NTAG213 / NTAG215 / NTAG216 sticker inside a 3D-printed Memecoin, Mask, OMNIcard, or Gacha Capsule so tapping it launches a live Midnight City task on <strong className="text-cyan-300">{defaultAgent}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-1.5 self-start md:self-center">
          <button
            type="button"
            onClick={() => setBridgeMode('task_trigger')}
            className={'rounded-xl px-3 py-1.5 text-[11px] font-black border cursor-pointer ' + (bridgeMode === 'task_trigger' ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100' : 'border-slate-700 bg-slate-900 text-slate-400')}
          >
            ⚡ Tap -&gt; Start Game Task
          </button>
          <button
            type="button"
            onClick={() => setBridgeMode('trade_escrow')}
            className={'rounded-xl px-3 py-1.5 text-[11px] font-black border cursor-pointer ' + (bridgeMode === 'trade_escrow' ? 'border-amber-400 bg-amber-500/25 text-amber-100' : 'border-slate-700 bg-slate-900 text-slate-400')}
          >
            💎 Tap -&gt; Trade Hall Drop
          </button>
        </div>
      </div>

      {bridgeMode === 'task_trigger' && (
        <div className="mt-3">
          <div className="text-[10.5px] font-black uppercase tracking-wider text-cyan-300 mb-1.5">
            1. Select Phygital Product Template to Program Onto NFC Tag:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {PHYGITAL_TASK_PRESETS.map((p) => {
              const active = selectedPresetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={'text-left rounded-xl p-2.5 border transition cursor-pointer ' + (active ? 'border-emerald-400 bg-emerald-950/55 shadow-[0_0_16px_rgba(16,185,129,0.25)]' : 'border-slate-800 bg-slate-900/80 hover:border-cyan-500/50')}
                >
                  <div className="text-[11px] font-black text-emerald-300">{p.badge}</div>
                  <div className="mt-0.5 text-[11px] font-bold text-white leading-snug">{p.defaultProduct}</div>
                  <div className="mt-1 text-[10px] text-slate-400">{p.skill.toUpperCase()} • {p.targetItem} ×{p.qty}</div>
                </button>
              );
            })}
          </div>

          {selectedPresetId === 'hack_memecoin' && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-fuchsia-500/35 bg-fuchsia-950/25 px-3 py-2">
              <span className="text-[10.5px] font-black text-fuchsia-300 mr-1">🪙 MEMECOIN EDITION:</span>
              {['SNEK', 'HOSKY', 'NIGHT', 'ADA', 'MONERO', 'DOOMCOIN'].map((tk) => (
                <button
                  key={tk}
                  type="button"
                  onClick={() => handleCoinTickerChange(tk)}
                  className={'rounded-lg px-2.5 py-1 text-[10.5px] font-black border cursor-pointer ' + (coinTicker === tk ? 'border-fuchsia-400 bg-fuchsia-500/30 text-white' : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-fuchsia-400/50')}
                >
                  ${tk}
                </button>
              ))}
              <span className="ml-auto text-[10.5px] text-emerald-300 font-bold">
                Tap Action: Launches HACKING Memecoin Task (meme_coin / encrypted_packet)
              </span>
            </div>
          )}
        </div>
      )}

      <div className="mt-3.5">
        <div className="text-[10.5px] font-black uppercase tracking-wider text-cyan-300 mb-1.5">
          2. Customize Exact NFC Tag Task Parameters:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Phygital Product</label>
            <input type="text" value={productName} onChange={(e) => setProductName(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none" />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Tag Serial ID</label>
            <input type="text" value={tagLabel} onChange={(e) => setTagLabel(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none" />
          </div>

          {bridgeMode === 'task_trigger' ? (
            <>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Triggered Skill</label>
                <select value={taskSkill} onChange={(e) => setTaskSkill(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-emerald-300 font-bold focus:border-cyan-400 focus:outline-none">
                  {ALL_MCITY_SKILLS.map((sk) => (
                    <option key={sk} value={sk}>{sk.toUpperCase()}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Target Item / Node</label>
                <input type="text" value={targetItem} onChange={(e) => setTargetItem(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none" />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cycles (1-500×)</label>
                <input type="number" min="1" max="500" value={repeatQty} onChange={(e) => setRepeatQty(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-amber-300 font-bold focus:border-cyan-400 focus:outline-none" />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Tap Routing</label>
                <select value={urlRoutingStyle} onChange={(e) => setUrlRoutingStyle(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none">
                  <option value="hub_autorun">Open Hub + Auto-Start Task</option>
                  <option value="direct_webhook">Direct Webhook (/api/mcity/nfc-trigger-task)</option>
                </select>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Trade Item ID</label>
                <input type="text" value={targetItem} onChange={(e) => setTargetItem(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white" />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Qty</label>
                <input type="number" min="1" value={repeatQty} onChange={(e) => setRepeatQty(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-emerald-300" />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Ask Crystal (Net {netAfterFee}c)</label>
                <input type="number" min="1" value={askPrice} onChange={(e) => setAskPrice(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-amber-300" />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">B2B Taker Agent</label>
                <input type="text" value={takerAgentId} onChange={(e) => setTakerAgentId(e.target.value)} placeholder="Public if blank" className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white" />
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mt-3.5 rounded-xl border border-cyan-500/30 bg-slate-950/95 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <span className="text-[10.5px] font-black uppercase text-cyan-300">
            3. Encoded NDEF Tag Payload ({byteLen} Bytes • {chipFitLabel}):
          </span>
          <label className="inline-flex items-center gap-1.5 text-[10.5px] text-emerald-300 cursor-pointer">
            <input type="checkbox" checked={autoPinSchedule} onChange={(e) => setAutoPinSchedule(e.target.checked)} className="accent-emerald-400" />
            Pin as active operative focus on tap
          </label>
        </div>
        <div className="break-all rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-2 text-[11px] text-emerald-200 select-all">
          {encodedNdefUrl}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleFlashPhysicalTag} disabled={writingNfc} className="rounded-xl border-2 border-fuchsia-400 bg-gradient-to-r from-fuchsia-600/40 to-cyan-600/40 px-3.5 py-2 text-xs font-black text-white hover:brightness-110 cursor-pointer">
            {writingNfc ? '⏳ Hold NFC Tag to Phone Back...' : '📲 Flash Physical NFC Tag (Android Web NFC)'}
          </button>

          <button type="button" onClick={() => handleExecuteLiveTapNow('')} disabled={firingTap} className="rounded-xl border-2 border-emerald-400 bg-emerald-500/25 px-3.5 py-2 text-xs font-black text-emerald-100 hover:bg-emerald-500/35 cursor-pointer">
            {firingTap ? '⚡ Dispatching Task...' : '⚡ Simulate Physical Tap Now (Start Task Live!)'}
          </button>

          <button type="button" onClick={handleCopyNdefUrl} className="rounded-xl border border-cyan-400/70 bg-cyan-500/20 px-3 py-2 text-[11px] font-black text-cyan-100 hover:bg-cyan-500/30 cursor-pointer">
            {copiedUrl ? '✅ Copied NDEF URL!' : '📋 Copy NDEF URL (NFC Tools / PC Writer)'}
          </button>

          <button type="button" onClick={handleScanPhysicalTag} disabled={scanningNfc} className="rounded-xl border border-sky-400/70 bg-sky-500/20 px-3 py-2 text-[11px] font-black text-sky-100 hover:bg-sky-500/30 cursor-pointer">
            {scanningNfc ? '📡 Tap Tag Now...' : '📡 Read & Trigger Tag'}
          </button>

          <button type="button" onClick={() => setShowQr((v) => !v)} className="rounded-xl border border-slate-600 bg-slate-800/80 px-3 py-2 text-[11px] font-bold text-slate-200 hover:border-cyan-400 cursor-pointer">
            {showQr ? 'Hide Phone QR ▲' : '📱 Phone QR / NFC Tools ▼'}
          </button>

          <button type="button" onClick={handleDownloadTagSpec} className="rounded-xl border border-slate-600 bg-slate-800/80 px-3 py-2 text-[11px] font-bold text-slate-200 hover:border-cyan-400 cursor-pointer">
            💾 Export .ndef.json
          </button>

          <button type="button" onClick={handleSaveCloudProfile} className="rounded-xl border border-emerald-400/70 bg-emerald-500/20 px-3 py-2 text-[11px] font-black text-emerald-100 hover:bg-emerald-500/30 cursor-pointer">
            ☁️ Save Tag to Account (All Devices)
          </button>
        </div>

        {showQr && (
          <div className="mt-3 flex flex-col sm:flex-row items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <img src={qrImgUrl} alt="NFC Payload QR" className="h-36 w-36 rounded-lg border border-cyan-400/50 bg-white p-1.5" />
            <div className="space-y-1.5 text-[11px] text-slate-300">
              <div className="font-black text-cyan-200">Flash NTAG213 / 215 / 216 Stickers in 10 Seconds:</div>
              <div>1. <strong>Galaxy S23 Ultra (Zero Apps):</strong> Open <code>mc-omnihub.web.app</code> in Chrome on Android, select <strong>🪙 MEMECOIN HACK</strong>, tap <strong>📲 Flash Physical NFC Tag</strong>, and hold your 3D-printed Memecoin against the back of your phone.</div>
              <div>2. <strong>NFC Tools / Desktop ACR122U:</strong> Scan QR or click <strong>📋 Copy NDEF URL</strong>, choose <strong>Write -&gt; URL/URI</strong> in NFC Tools, and write onto the chip.</div>
              <div>3. <strong>Tap Action:</strong> Any Android or iPhone tapping the Memecoin fires the encoded URL and immediately launches <strong>Hack Memecoin</strong> on <strong>{defaultAgent}</strong>!</div>
            </div>
          </div>
        )}
      </div>

      {statusLog && (
        <div className="mt-2.5 rounded-xl border border-cyan-400/45 bg-cyan-950/50 px-3 py-2 text-[11.5px] text-cyan-100">
          {statusLog}
        </div>
      )}

      {lastExecution && (
        <div className="mt-2.5 rounded-xl border-2 border-emerald-400/70 bg-emerald-950/45 px-3.5 py-2.5 text-[11.5px] text-emerald-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black text-emerald-300">
              🚀 PHYGITAL TAP DISPATCHED ({lastExecution.ts}) • {lastExecution.productName} [{lastExecution.tagId}]
            </span>
            <span className="rounded bg-emerald-500/25 px-2 py-0.5 text-[10.5px] font-bold text-white">
              {lastExecution.skill.toUpperCase()} • {lastExecution.targetItem} ×{lastExecution.qty}
            </span>
          </div>
          <div className="mt-1 text-slate-200">{lastExecution.summary}</div>
        </div>
      )}

      {queueRows.length > 0 && (
        <div className="mt-3 space-y-1.5 border-t border-slate-800 pt-2.5">
          <div className="text-[11px] font-black text-amber-300">📥 PENDING PHYGITAL NFC ESCROW QUEUE ({queueRows.length})</div>
          {queueRows.slice(0, 5).map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2">
              <div>
                <span className="font-bold text-white">{row.itemId || row.item || 'NFC Payload'}</span>
                <span className="ml-2 text-emerald-300">×{row.quantity || row.qty || 1}</span>
                <span className="ml-2 text-[10px] text-slate-400">[{row.status || 'pending'}]</span>
              </div>
              {(!row.status || row.status === 'pending') && (
                <div className="flex items-center gap-1.5">
                  <button type="button" disabled={decidingId === row.id} onClick={() => handleQueueDecision(row.id, 'approve')} className="rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200 cursor-pointer">
                    Approve
                  </button>
                  <button type="button" disabled={decidingId === row.id} onClick={() => handleQueueDecision(row.id, 'reject')} className="rounded-lg border border-rose-400/60 bg-rose-500/15 px-2.5 py-1 text-[10.5px] font-bold text-rose-200 cursor-pointer">
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <OmniNfcPreemptConfirmModal
        promptData={nfcPreemptModalData}
        busy={firingTap}
        onConfirmStopAndStart={() => nfcPreemptModalData && handleExecuteLiveTapNow(nfcPreemptModalData.hardwareUid, nfcPreemptModalData.tagOverride, "preempt_and_resume")}
        onQueueAfterCurrent={() => nfcPreemptModalData && handleExecuteLiveTapNow(nfcPreemptModalData.hardwareUid, nfcPreemptModalData.tagOverride, "queue_after")}
        onCancel={() => setNfcPreemptModalData(null)}
      />
    </div>
  );
}