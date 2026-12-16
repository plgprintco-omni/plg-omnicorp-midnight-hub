// ============================================================================
// PLG OMNICORP • OMNIVENTURE CONTRABAND GACHA & 1:1 3D-PRINT STRIPE MARKET
// ============================================================================
import Stripe from 'stripe';
import nodemailer from 'nodemailer';
import admin from 'firebase-admin';

const HUB_DOMAIN = 'https://mc-omnihub.web.app';
const ADMIN_EMAIL = process.env.PLG_ADMIN_EMAIL || 'plgprintco@gmail.com';
const CC_EMAIL = process.env.PLG_CC_EMAIL || 'okronny@plgomni.com';

let stripeInstance = null;
function getStripe() {
  if (!stripeInstance) {
    const key = process.env.STRIPE_LIVE_SECRET_KEY || process.env.STRIPE_SECRET_KEY || '';
    if (!key) throw new Error('Missing STRIPE_LIVE_SECRET_KEY in functions/.env');
    stripeInstance = new Stripe(key);
  }
  return stripeInstance;
}

let mailTransporter = null;
function getMailer() {
  if (!mailTransporter) {
    const user = process.env.PLG_GMAIL_USER || 'plgprintco@gmail.com';
    const pass = process.env.PLG_GMAIL_APP_PASS || '';
    if (!pass) return null;
    mailTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass }
    });
  }
  return mailTransporter;
}

export const DEFAULT_CONTRABAND_CATALOG = [
  {
    slug: 'contraband_solar_brooch',
    inGameName: 'Contraband Solar Brooch',
    printTitle: 'Solar Brooch 3D-Printed NFC Smuggler Medallion',
    rarity: 'EPIC',
    gachaWeight: 24,
    recommendedBuyCrystals: 95,
    priceUsd: 28,
    shippingCostUsd: 5,
    printerProfile: 'Anycubic Kobra 3 Max • Silk Gold + Translucent Amber + Matte Black (NTAG215)',
    availableColors: ['Silk Solar Gold', 'Obsidian Crimson', 'UV Uranium Green', 'Cyberpunk Cyan'],
    description: "1:1 physical 3D-printed counterpart backed by an authentic Contraband Solar Brooch held in DigiWonka's Midnight City vault. Embedded with an NTAG215 NFC core programmed to trigger live Midnight City Infiltration & Relic quests on tap.",
    imageUrl: 'https://placehold.co/600x600/0b0f19/f59e0b?text=Solar+Brooch+3D+NFC',
    modelUrl: ''
  },
  {
    slug: 'contraband_neon_vinyl',
    inGameName: 'Contraband Neon Vinyl',
    printTitle: 'Contraband Neon Vinyl 3D Micro-Groove NFC Disc',
    rarity: 'EPIC',
    gachaWeight: 24,
    recommendedBuyCrystals: 95,
    priceUsd: 25,
    shippingCostUsd: 5,
    printerProfile: 'Anycubic Kobra X • Matte Carbon + UV Neon Magenta/Green Relief (NTAG215)',
    availableColors: ['Neon Cyber Magenta', 'Radioactive Lime', 'Electric Cyan', 'Chrome Gold'],
    description: 'Precision micro-grooved 3D-printed contraband record disc with raised Null Cartel runic label and embedded NTAG215 NFC smart chip. Backed 1:1 by an in-game Contraband Neon Vinyl locked inside OMNIcorp Smuggler Reserve.',
    imageUrl: 'https://placehold.co/600x600/0b0f19/ec4899?text=Neon+Vinyl+3D+NFC',
    modelUrl: ''
  },
  {
    slug: 'contraband_canal_pearl',
    inGameName: 'Contraband Canal Pearl',
    printTitle: 'Smuggler Canal Pearl Resin Orb & Tactical Cradle (NFC)',
    rarity: 'RARE',
    gachaWeight: 20,
    recommendedBuyCrystals: 85,
    priceUsd: 22,
    shippingCostUsd: 5,
    printerProfile: 'Anycubic Photon Resin + Kobra X Tactical Hex Cradle (NTAG215)',
    availableColors: ['Iridescent Pearl', 'Abyssal Teal', 'Blood Moon Amber'],
    description: 'High-clarity pearlescent 3D artifact seated in a matte-black Foundation Canal hex cradle with embedded NTAG215 NFC tap trigger. 1:1 backed by an acquired Contraband Canal Pearl in Midnight City.',
    imageUrl: 'https://placehold.co/600x600/0b0f19/38bdf8?text=Canal+Pearl+3D+NFC',
    modelUrl: ''
  },
  {
    slug: 'contraband_arcology_stamp',
    inGameName: 'Contraband Arcology Stamp',
    printTitle: 'Null Cartel Arcology Clearance Stamp & NFC Seal',
    rarity: 'RARE',
    gachaWeight: 14,
    recommendedBuyCrystals: 90,
    priceUsd: 20,
    shippingCostUsd: 5,
    printerProfile: 'Anycubic Kobra X • Dual-Tone Industrial Gunmetal + Crimson Seal (NTAG215)',
    availableColors: ['Gunmetal & Crimson', 'Gold & Obsidian', 'Toxic Green & Black'],
    description: 'Tactile 3D-printed Arcology contraband clearance stamp with deep relief sigil and embedded NTAG215 chip. Each physical unit corresponds 1:1 to a vaulted Midnight City Contraband Arcology Stamp.',
    imageUrl: 'https://placehold.co/600x600/0b0f19/a855f7?text=Arcology+Stamp+3D+NFC',
    modelUrl: ''
  },
  {
    slug: 'contraband_cipher_deck',
    inGameName: 'Contraband Cipher Deck',
    printTitle: 'Shadow Cipher Cyberdeck Hinged NFC EDC Vault',
    rarity: 'LEGENDARY',
    gachaWeight: 9,
    recommendedBuyCrystals: 145,
    priceUsd: 45,
    shippingCostUsd: 6,
    printerProfile: 'Anycubic Kobra 3 Max • 4-Color Mechanical Interlocking Cyberdeck Case (NTAG215)',
    availableColors: ['Cipher Emerald & Black', 'Doom Titanium & Green', 'Stealth Matte Black'],
    description: 'Articulated dual-latch 3D-printed Contraband Cipher Deck replica built to hold NFC OMNIcards or SD media, paired 1:1 with an in-game Contraband Cipher Deck.',
    imageUrl: 'https://placehold.co/600x600/0b0f19/10b981?text=Cipher+Deck+3D+NFC',
    modelUrl: ''
  },
  {
    slug: 'contraband_drone_idol',
    inGameName: 'Contraband Drone Idol',
    printTitle: 'Rogue Arcology Drone Idol Articulated Desk Totem (NFC)',
    rarity: 'LEGENDARY',
    gachaWeight: 5,
    recommendedBuyCrystals: 155,
    priceUsd: 42,
    shippingCostUsd: 6,
    printerProfile: 'Anycubic Kobra 3 Max • Copper-Shift Metallic + Neon Core (NTAG215)',
    availableColors: ['Copper-Toxic Shift', 'Chrome & Violet', 'Battle-Damaged Brass'],
    description: 'Multi-part 3D-printed Rogue Drone Idol totem with rotating rotor halo and NFC baseplate, minted strictly 1:1 against in-game Contraband Drone Idols acquired by DigiWonka.',
    imageUrl: 'https://placehold.co/600x600/0b0f19/22d3ee?text=Drone+Idol+3D+NFC',
    modelUrl: ''
  },
  {
    slug: 'contraband_circuit_relic',
    inGameName: 'Contraband Circuit Relic',
    printTitle: 'Blacklight-Reactive Contraband Circuit Relic Wall Plaque (NFC)',
    rarity: 'MYTHIC',
    gachaWeight: 2,
    recommendedBuyCrystals: 185,
    priceUsd: 55,
    shippingCostUsd: 7,
    printerProfile: 'Anycubic Kobra 3 Max 8-Color • UV-Fluorescent Trace Relief Frame (NTAG215)',
    availableColors: ['UV Neon Circuit', 'Gold Leaf & Obsidian'],
    description: 'Framed multi-layer 3D circuit trace relief plaque that ignites under UV blacklight. Strict 1:1 phygital mint backed by a Midnight City Contraband Circuit Relic.',
    imageUrl: 'https://placehold.co/600x600/0b0f19/39ff14?text=Circuit+Relic+UV+3D',
    modelUrl: ''
  },
  {
    slug: 'contraband_transit_watch',
    inGameName: 'Contraband Transit Watch',
    printTitle: '1:1 Midnight Smuggler Transit Chronometer Prop + NFC Core',
    rarity: 'MYTHIC',
    gachaWeight: 2,
    recommendedBuyCrystals: 210,
    priceUsd: 65,
    shippingCostUsd: 7,
    printerProfile: 'Anycubic Photon Ultra-Detail Bezel + Kobra X Tactical Strap Mount (NTAG215)',
    availableColors: ['Midnight Gunmetal', 'Chrono Gold & Crimson'],
    description: 'Crown-jewel Mythic Gacha Jackpot: 1:1 wearable Midnight Transit Chronometer prop housing a programmable NTAG215 NFC core, minted strictly 1:1 when DigiWonka secures a Contraband Transit Watch.',
    imageUrl: 'https://placehold.co/600x600/0b0f19/ef4444?text=Transit+Chrono+Mythic',
    modelUrl: ''
  }
];

export const OMNIVENTURE_GACHA_TRACK = [
  { stage: 1, id: 'smuggler_initiate', title: 'Stage I: Dead-Drop Initiate',    targetUnits: 10,  xpReward: '+250 OMNIventure pts',   unlockPerk: 'Unlocks Contraband Capsule Machine & 1:1 Vault Scanner' },
  { stage: 2, id: 'filament_forger',   title: 'Stage II: Phygital Forger',      targetUnits: 50,  xpReward: '+750 OMNIventure pts',   unlockPerk: 'Unlocks Custom Filament Colorizer (+$2 OMNIfy Finish) & Multi-Pull Discount' },
  { stage: 3, id: 'null_cartel_fence', title: 'Stage III: Null Cartel Fence',   targetUnits: 100, xpReward: '+1,500 OMNIventure pts', unlockPerk: 'Unlocks Automated Trade Hall Contraband Buy-Wall & Rare Capsule Boost' },
  { stage: 4, id: 'shadow_syndicate',  title: 'Stage IV: 1:1 Print Syndicate',  targetUnits: 200, xpReward: '+3,500 OMNIventure pts', unlockPerk: 'Unlocks Mythic UV-Reactive Relic Drops & Free Shipping Code GOINGMERRY' },
  { stage: 5, id: 'citadel_kingpin',   title: 'Stage V: Citadel Gacha Kingpin', targetUnits: 500, xpReward: '+10,000 OMNIventure pts', unlockPerk: 'Unlocks Hologram Contraband Citadel Badge on Digi Holomap + VIP Founder Capsule' }
];

function extractLiveContrabandCounts(snap = {}) {
  const counts = {};
  const rawInv = snap?.inventory || snap?.bag || snap?.agent?.inventory || snap?.items || [];
  if (Array.isArray(rawInv)) {
    for (const row of rawInv) {
      const slug = String(row?.slug || row?.item || row?.id || row?.name || '').trim().toLowerCase().replace(/\s+/g, '_');
      const qty = Number(row?.quantity ?? row?.qty ?? row?.count ?? 0);
      if (!slug || qty <= 0) continue;
      if (slug.includes('contraband')) {
        counts[slug] = (counts[slug] || 0) + qty;
      }
    }
  } else if (rawInv && typeof rawInv === 'object') {
    for (const [k, v] of Object.entries(rawInv)) {
      const slug = String(k).trim().toLowerCase().replace(/\s+/g, '_');
      const qty = Number(typeof v === 'object' ? (v?.quantity ?? v?.qty ?? 0) : v);
      if (slug.includes('contraband') && qty > 0) counts[slug] = qty;
    }
  }
  return counts;
}

function pickWeightedCapsule(pool) {
  const totalWeight = pool.reduce((s, item) => s + Math.max(1, Number(item.gachaWeight || 10)), 0);
  let roll = Math.random() * totalWeight;
  for (const item of pool) {
    roll -= Math.max(1, Number(item.gachaWeight || 10));
    if (roll <= 0) return item;
  }
  return pool[0];
}

async function sendTacticalOrderEmail({ session, orderDoc, wonCapsules = [] }) {
  const mailer = getMailer();
  if (!mailer) return false;
  const customerEmail = orderDoc.customerEmail && orderDoc.customerEmail !== 'N/A' ? orderDoc.customerEmail : '';
  const addr = orderDoc.shippingAddress;
  const shippingHtml = addr
    ? `<p style="margin:4px 0;color:#fff;"><strong>${orderDoc.customerName}</strong></p>
       <p style="margin:4px 0;color:#cbd5e1;">${addr.line1 || ''} ${addr.line2 || ''}</p>
       <p style="margin:4px 0;color:#cbd5e1;">${addr.city || ''}, ${addr.state || ''} ${addr.postal_code || ''} (${addr.country || 'US'})</p>`
    : '<p style="color:#94a3b8;">Address collected on Stripe Receipt</p>';

  const capsuleBanner = wonCapsules.length > 0
    ? `<div style="margin:18px 0;padding:14px;border:1px solid #f59e0b;background:#1c1305;border-radius:10px;">
         <div style="color:#fbbf24;font-weight:900;font-size:13px;letter-spacing:0.08em;">🎰 OMNIVENTURE GACHA CAPSULE PULL UNLOCKED (1:1 IN-GAME BACKED)</div>
         <ul style="margin:8px 0 0 0;padding-left:18px;color:#fde68a;">
           ${wonCapsules.map((c) => `<li><strong>[${c.rarity}] ${c.printTitle}</strong> — Backed 1:1 by <code>${c.slug}</code> in DigiWonka Vault</li>`).join('')}
         </ul>
       </div>`
    : '';

  const itemsHtml = (orderDoc.items || []).map((i) => `
    <li style="margin-bottom:10px;">
      <strong style="color:#fff;">${i.quantity}x ${i.description}</strong>
      ${i.customColor ? `<span style="color:#c084fc;"> (Custom Filament: ${i.customColor})</span>` : ''}
      <br><span style="color:#39FF14;">$${Number(i.amount || 0).toFixed(2)}</span>
      ${i.modelUrl ? `<br><a href="${i.modelUrl}" style="color:#38bdf8;font-weight:bold;">⬇️ Download Attached 3D .GLB Asset</a>` : ''}
    </li>
  `).join('');

  const html = `
    <div style="font-family:'Courier New',monospace;background:#090d16;color:#e2e8f0;padding:24px;border:2px solid #39FF14;border-radius:12px;">
      <h2 style="color:#39FF14;border-bottom:1px solid #1e293b;padding-bottom:10px;margin-top:0;">
        [CONTRABAND DEPLOYMENT CONFIRMED] PLG OMNIcorp 1:1 Phygital Print Forge
      </h2>
      <p style="font-size:13px;color:#94a3b8;">Every physical 3D print in this order is 1:1 backed by authentic contraband secured inside Midnight City by Operative <strong>DigiWonka</strong>.</p>
      ${capsuleBanner}
      <table style="width:100%;border-collapse:collapse;margin-top:14px;font-size:13px;">
        <tr style="background:#111827;"><td style="padding:10px;border:1px solid #334155;color:#94a3b8;">Operative</td><td style="padding:10px;border:1px solid #334155;"><strong>${orderDoc.customerName}</strong> ${orderDoc.inGameAgent ? `(Agent: ${orderDoc.inGameAgent})` : ''}</td></tr>
        <tr><td style="padding:10px;border:1px solid #334155;color:#94a3b8;">Total Settled</td><td style="padding:10px;border:1px solid #334155;color:#39FF14;font-weight:bold;">$${Number(orderDoc.amountTotal || 0).toFixed(2)} USD</td></tr>
      </table>
      <h3 style="color:#39FF14;margin-top:22px;">3D Print Queue &amp; Phygital Relics</h3>
      <ul style="border-left:3px solid #39FF14;background:#0f172a;padding:14px 24px;list-style:none;">${itemsHtml}</ul>
      <h3 style="color:#cbd5e1;margin-top:18px;">Shipping Coordinates</h3>
      <div style="background:#0f172a;padding:14px;border:1px solid #334155;border-radius:8px;">${shippingHtml}</div>
      <p style="font-size:11px;color:#64748b;margin-top:22px;">Stripe Session: ${session.id}</p>
    </div>
  `;

  const toList = [ADMIN_EMAIL];
  if (customerEmail && customerEmail.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) toList.push(customerEmail);

  await mailer.sendMail({
    from: '"PLG Contraband Forge" <plgprintco@gmail.com>',
    to: toList.join(', '),
    cc: CC_EMAIL,
    subject: wonCapsules.length > 0
      ? `[GACHA PULL CONFIRMED] ${wonCapsules[0].printTitle} Queued for 3D Print!`
      : '[CONTRABAND SHOP] 1:1 3D-Printed Relic Order Confirmed',
    html
  });
  return true;
}

async function finalizePaidContrabandSession(adminDb, session) {
  if (!adminDb || !session?.id) return null;
  const orderRef = adminDb.collection('omni_contraband_orders').doc(session.id);
  const existing = await orderRef.get();
  if (existing.exists && existing.data()?.processed === true) {
    return existing.data();
  }

  const stripe = getStripe();
  const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 30 });
  const meta = session.metadata || {};
  const isGacha = meta.order_mode === 'gacha_pull';
  const pullCount = Math.max(1, Number(meta.gacha_pulls || 1));

  const overridesSnap = await adminDb.collection('omni_contraband_catalog').get().catch(() => ({ docs: [] }));
  const overrideMap = {};
  for (const d of overridesSnap.docs) overrideMap[d.id] = d.data();

  const mergedCatalog = DEFAULT_CONTRABAND_CATALOG.map((base) => ({
    ...base,
    ...(overrideMap[base.slug] || {})
  }));

  const wonCapsules = [];
  if (isGacha) {
    const eligible = mergedCatalog.filter((c) => Number(c.backedAvailable ?? c.lastKnownInGameQty ?? 1) > 0);
    const pool = eligible.length > 0 ? eligible : mergedCatalog;
    for (let i = 0; i < pullCount; i++) {
      const picked = pickWeightedCapsule(pool);
      wonCapsules.push({
        slug: picked.slug,
        rarity: picked.rarity,
        printTitle: picked.printTitle,
        printerProfile: picked.printerProfile,
        imageUrl: picked.imageUrl
      });
      await adminDb.collection('omni_contraband_catalog').doc(picked.slug).set({
        soldPhysicalCount: admin.firestore.FieldValue.increment(1),
        gachaDispensedCount: admin.firestore.FieldValue.increment(1),
        lastSoldAt: new Date().toISOString()
      }, { merge: true });
    }
  } else {
    const slugsCsv = String(meta.item_slugs || '');
    for (const pair of slugsCsv.split(',').filter(Boolean)) {
      const [slug, qStr] = pair.split(':');
      const qty = Math.max(1, Number(qStr || 1));
      if (slug) {
        await adminDb.collection('omni_contraband_catalog').doc(slug).set({
          soldPhysicalCount: admin.firestore.FieldValue.increment(qty),
          lastSoldAt: new Date().toISOString()
        }, { merge: true });
      }
    }
  }

  const rawAddress = session.shipping_details?.address || session.customer_details?.address || null;
  const rawName = session.shipping_details?.name || session.customer_details?.name || meta.customer_name || 'Midnight Operative';
  const customerEmail = session.customer_details?.email || 'N/A';

  const orderDoc = {
    sessionId: session.id,
    processed: true,
    orderMode: isGacha ? 'gacha_pull' : 'direct_3d_shop',
    gachaPullCount: isGacha ? pullCount : 0,
    wonCapsules,
    customerName: rawName,
    customerEmail,
    inGameAgent: meta.in_game_agent || '',
    userId: meta.user_id || '',
    fbCoupon: meta.fb_coupon || '',
    amountTotal: Number(session.amount_total || 0) / 100,
    items: (lineItems?.data || []).map((li) => ({
      description: li.description,
      quantity: li.quantity || 1,
      amount: Number(li.amount_total || 0) / 100
    })),
    shippingAddress: rawAddress,
    printQueueStatus: 'Queued for 3D Print (Chambersburg Forge)',
    createdAt: new Date().toISOString()
  };

  await orderRef.set(orderDoc, { merge: true });

  await adminDb.collection('omni_contraband_print_queue').doc(session.id).set({
    sessionId: session.id,
    customerName: rawName,
    customerEmail,
    inGameAgent: meta.in_game_agent || '',
    wonCapsules,
    items: orderDoc.items,
    shippingAddress: rawAddress,
    status: 'PENDING_3D_PRINT',
    nfcTagStatus: 'AWAITING_NTAG215_ENCODE',
    createdAt: new Date().toISOString()
  }, { merge: true });

  await sendTacticalOrderEmail({ session, orderDoc, wonCapsules }).catch((e) => {
    console.warn('[Contraband Mailer warn]:', e.message);
  });

  return orderDoc;
}

export function registerContrabandGachaAndShopRoutes(app, {
  resolveMcityCredentials,
  fetchLiveAgentSnapshot,
  executeSafeCityAction,
  adaptMdsToIssuedCommand,
  loadHostedBrainState,
  saveHostedBrainState,
  loadStandingDirectives,
  saveStandingDirectives
}) {
  app.get(['/api/mcity/contraband/state', '/api/contraband/state'], async (req, res) => {
    try {
      const adminDb = admin.firestore();
      const creds = await resolveMcityCredentials(req, req.query || {}).catch(() => null);
      let liveBagCounts = {};
      let agentName = 'DigiWonka';

      if (creds?.hasApiToken) {
        const snap = await fetchLiveAgentSnapshot(creds, { skipAutoClaim: true }).catch(() => null);
        if (snap) {
          liveBagCounts = extractLiveContrabandCounts(snap);
          agentName = snap?.agent?.name || snap?.name || agentName;
        }
      }

      const [catSnap, ordersSnap, buyOrdersSnap] = await Promise.all([
        adminDb.collection('omni_contraband_catalog').get().catch(() => ({ docs: [] })),
        adminDb.collection('omni_contraband_orders').orderBy('createdAt', 'desc').limit(15).get().catch(() => ({ docs: [] })),
        adminDb.collection('omni_contraband_buy_orders').orderBy('createdAt', 'desc').limit(20).get().catch(() => ({ docs: [] }))
      ]);

      const storedMap = {};
      for (const d of catSnap.docs) storedMap[d.id] = d.data();

      for (const [slug, qty] of Object.entries(liveBagCounts)) {
        if (qty > 0 && (!storedMap[slug] || storedMap[slug].lastKnownInGameQty !== qty)) {
          storedMap[slug] = { ...(storedMap[slug] || {}), lastKnownInGameQty: qty };
          adminDb.collection('omni_contraband_catalog').doc(slug).set({
            lastKnownInGameQty: qty,
            lastSyncedBagAt: new Date().toISOString()
          }, { merge: true }).catch(() => {});
        }
      }

      // Include any newly discovered contraband_* slug from DigiWonka's bag automatically!
      const knownSlugs = new Set(DEFAULT_CONTRABAND_CATALOG.map((c) => c.slug));
      const dynamicExtras = [];
      for (const [slug, qty] of Object.entries(liveBagCounts)) {
        if (!knownSlugs.has(slug)) {
          const pretty = slug.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
          dynamicExtras.push({
            slug,
            inGameName: pretty,
            printTitle: pretty + ' 1:1 3D-Printed NFC Relic',
            rarity: 'EPIC',
            gachaWeight: 12,
            recommendedBuyCrystals: 110,
            priceUsd: 30,
            shippingCostUsd: 5,
            printerProfile: 'Anycubic Kobra 3 Max Multi-Color + Embedded NTAG215 NFC',
            availableColors: ['Midnight Obsidian', 'Neon Cyber Green', 'Solar Gold'],
            description: `Authentic 1:1 3D-printed NFC counterpart backed directly by ${pretty} held in DigiWonka's Midnight City vault.`,
            imageUrl: `https://placehold.co/600x600/0b0f19/39ff14?text=${encodeURIComponent(pretty)}`,
            modelUrl: ''
          });
        }
      }

      let totalInGameContraband = 0;
      let totalPhysicalSold = 0;
      let totalMintedReady = 0;

      const catalog = [...DEFAULT_CONTRABAND_CATALOG, ...dynamicExtras].map((base) => {
        const ov = storedMap[base.slug] || {};
        const fallbackSeed = base.slug === 'contraband_solar_brooch' ? 73 : (base.slug === 'contraband_neon_vinyl' ? 25 : 0);
        const inGameQty = Number(liveBagCounts[base.slug] ?? ov.lastKnownInGameQty ?? fallbackSeed);
        const soldQty = Number(ov.soldPhysicalCount || 0);
        const prePrintedReady = Number(ov.prePrintedReady || 0);
        const backedAvailable = Math.max(0, inGameQty - soldQty);

        totalInGameContraband += inGameQty;
        totalPhysicalSold += soldQty;
        totalMintedReady += prePrintedReady;

        return {
          ...base,
          ...ov,
          inGameQty,
          soldPhysicalCount: soldQty,
          prePrintedReady,
          backedAvailable,
          is1to1Unlocked: backedAvailable > 0
        };
      });

      const omniScore = totalInGameContraband + (totalPhysicalSold * 5);
      const trackStages = OMNIVENTURE_GACHA_TRACK.map((st) => ({
        ...st,
        completed: omniScore >= st.targetUnits,
        progressPct: Math.min(100, Math.round((omniScore / st.targetUnits) * 100))
      }));

      res.json({
        ok: true,
        agentName,
        totals: {
          totalInGameContraband,
          totalPhysicalSold,
          totalBackedRemaining: Math.max(0, totalInGameContraband - totalPhysicalSold),
          totalPrePrintedReady: totalMintedReady,
          omniventureScore: omniScore
        },
        trackStages,
        catalog,
        recentOrders: ordersSnap.docs.map((d) => d.data()),
        buyOrders: buyOrdersSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post(['/api/mcity/contraband/acquire-ingame', '/api/contraband/acquire-ingame'], async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      if (!creds?.hasApiToken) {
        return res.status(401).json({ ok: false, error: 'Sign in as Founder Operative to dispatch Contraband Buy Orders.' });
      }
      const adminDb = admin.firestore();
      const { mode = 'buy_order', slug = 'contraband_solar_brooch', qty = 5, unitCrystals = 95 } = req.body || {};
      const cleanSlug = String(slug).trim().toLowerCase();
      const cleanQty = Math.max(1, Math.min(100, Number(qty || 5)));
      const totalCrystalOffer = Math.max(1, Math.round(cleanQty * Number(unitCrystals || 95)));

      let actionResult = null;
      if (mode === 'infiltration_run') {
        if (typeof adaptMdsToIssuedCommand === 'function') {
          await adaptMdsToIssuedCommand({
            creds,
            promptText: `OMNIVENTURE CONTRABAND RUN: Travel to arcology (34, 18) and run Infiltration dead-drops continuously to acquire ${cleanSlug} for 1:1 3D-Print Gacha Vault! Lock all contraband_* items from auto-liquidation.`,
            sourceTag: 'contraband_omniventure',
            loadBrainFn: loadHostedBrainState,
            saveBrainFn: saveHostedBrainState,
            loadDirectivesFn: loadStandingDirectives,
            saveDirectivesFn: saveStandingDirectives
          }).catch(() => {});
        }
        actionResult = await executeSafeCityAction(creds, {
          kind: 'travel_to_district',
          district: 'arcology',
          target: 'arcology'
        }).catch((e) => ({ ok: false, steeredViaMds: true, notice: e.message }));
      } else {
        actionResult = await executeSafeCityAction(creds, {
          kind: 'offer_trade',
          offerItem: 'crystal',
          offerQty: totalCrystalOffer,
          requestItem: cleanSlug,
          requestQty: cleanQty
        }).catch((e) => ({ ok: false, notice: e.message }));
      }

      const logDoc = {
        mode,
        slug: cleanSlug,
        qty: cleanQty,
        unitCrystals: Number(unitCrystals || 95),
        totalCrystalOffer,
        actionResult,
        createdAt: new Date().toISOString()
      };
      await adminDb.collection('omni_contraband_buy_orders').add(logDoc);

      res.json({
        ok: true,
        message: mode === 'infiltration_run'
          ? `Dispatched DigiWonka to Arcology (34,18) Infiltration Dead-Drops + updated .MDs for ${cleanSlug}!`
          : `Posted Black-Market Buy Order: ${totalCrystalOffer} Crystals -> ${cleanQty}x ${cleanSlug} (each unit acquired unlocks 1 physical 3D print!)`,
        logDoc
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post(['/api/mcity/contraband/admin-update-item', '/api/contraband/admin-update-item'], async (req, res) => {
    try {
      const creds = await resolveMcityCredentials(req, req.body || {});
      if (!creds?.hasApiToken) {
        return res.status(401).json({ ok: false, error: 'Founder authentication required.' });
      }
      const adminDb = admin.firestore();
      const { slug, printTitle, priceUsd, shippingCostUsd, prePrintedReady, printerProfile, imageUrl, modelUrl, description, recommendedBuyCrystals } = req.body || {};
      if (!slug) return res.status(400).json({ ok: false, error: 'Missing contraband slug.' });

      const patch = { updatedAt: new Date().toISOString() };
      if (printTitle !== undefined) patch.printTitle = String(printTitle).trim();
      if (priceUsd !== undefined) patch.priceUsd = Math.max(1, Number(priceUsd));
      if (shippingCostUsd !== undefined) patch.shippingCostUsd = Math.max(0, Number(shippingCostUsd));
      if (prePrintedReady !== undefined) patch.prePrintedReady = Math.max(0, Number(prePrintedReady));
      if (printerProfile !== undefined) patch.printerProfile = String(printerProfile).trim();
      if (imageUrl !== undefined && String(imageUrl).trim()) patch.imageUrl = String(imageUrl).trim();
      if (modelUrl !== undefined) patch.modelUrl = String(modelUrl).trim();
      if (description !== undefined && String(description).trim()) patch.description = String(description).trim();
      if (recommendedBuyCrystals !== undefined) patch.recommendedBuyCrystals = Math.max(1, Number(recommendedBuyCrystals));

      await adminDb.collection('omni_contraband_catalog').doc(String(slug).trim()).set(patch, { merge: true });
      res.json({ ok: true, slug, patch });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post(['/api/mcity/contraband/free-preview-spin', '/api/contraband/free-preview-spin'], async (req, res) => {
    try {
      const adminDb = admin.firestore();
      const catSnap = await adminDb.collection('omni_contraband_catalog').get().catch(() => ({ docs: [] }));
      const ovMap = {};
      for (const d of catSnap.docs) ovMap[d.id] = d.data();
      const merged = DEFAULT_CONTRABAND_CATALOG.map((b) => {
        const ov = ovMap[b.slug] || {};
        const inGame = Number(ov.lastKnownInGameQty ?? (b.slug === 'contraband_solar_brooch' ? 73 : b.slug === 'contraband_neon_vinyl' ? 25 : 0));
        const sold = Number(ov.soldPhysicalCount || 0);
        return { ...b, ...ov, backedAvailable: Math.max(0, inGame - sold) };
      });
      const backedPool = merged.filter((x) => x.backedAvailable > 0);
      const winner = pickWeightedCapsule(backedPool.length > 0 ? backedPool : merged);
      res.json({
        ok: true,
        previewOnly: true,
        capsule: winner,
        backedPoolSize: backedPool.reduce((s, i) => s + i.backedAvailable, 0)
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post(['/api/mcity/contraband/create-checkout', '/api/contraband/create-checkout'], async (req, res) => {
    try {
      const stripe = getStripe();
      const adminDb = admin.firestore();
      const {
        orderMode = 'direct_3d_shop',
        gachaPulls = 1,
        items = [],
        fbCoupon = '',
        customerName = 'Midnight Operative',
        inGameAgent = '',
        userId = '',
        returnOrigin = HUB_DOMAIN
      } = req.body || {};

      const safeOrigin = /^https?:\/\/(localhost:\d+|mc-omnihub\.web\.app|mc-omnihub\.firebaseapp\.com)/i.test(String(returnOrigin))
        ? String(returnOrigin).replace(/\/$/, '')
        : HUB_DOMAIN;

      const lineItems = [];
      let totalShippingCents = 0;
      const slugPairs = [];

      if (orderMode === 'gacha_pull') {
        const pulls = Number(gachaPulls) === 3 ? 3 : 1;
        const priceCents = pulls === 3 ? 4500 : 1800;
        totalShippingCents = 500;
        lineItems.push({
          price_data: {
            currency: 'usd',
            product_data: {
              name: pulls === 3
                ? '🎰 3x OMNIventure Contraband Gacha Capsules (1:1 Physical 3D-Printed NFC Relics)'
                : '🎰 1x OMNIventure Contraband Gacha Capsule (1:1 Physical 3D-Printed NFC Relic)',
              description: "Dispenses authentic 3D-printed + NTAG215 NFC Contraband Relic(s) backed 1:1 by DigiWonka's Midnight City contraband vault, shipped from PLG OMNIcorp."
            },
            unit_amount: priceCents
          },
          quantity: 1
        });
      } else {
        if (!Array.isArray(items) || items.length === 0) {
          return res.status(400).json({ ok: false, error: 'Your Contraband Cart is empty.' });
        }

        const catSnap = await adminDb.collection('omni_contraband_catalog').get().catch(() => ({ docs: [] }));
        const ovMap = {};
        for (const d of catSnap.docs) ovMap[d.id] = d.data();

        for (const rawItem of items) {
          const slug = String(rawItem.slug || '').trim();
          const qty = Math.max(1, Number(rawItem.quantity || 1));
          const base = DEFAULT_CONTRABAND_CATALOG.find((c) => c.slug === slug) || {};
          const ov = ovMap[slug] || {};
          const fallbackSeed = slug === 'contraband_solar_brooch' ? 73 : (slug === 'contraband_neon_vinyl' ? 25 : 0);
          const inGame = Number(rawItem.inGameQty ?? ov.lastKnownInGameQty ?? fallbackSeed);
          const sold = Number(ov.soldPhysicalCount || 0);
          const avail = Math.max(0, inGame - sold);

          if (avail < qty) {
            return res.status(400).json({
              ok: false,
              error: `1:1 Scarcity Gate: Only ${avail} backed unit(s) of ${ov.printTitle || base.printTitle || slug} available until DigiWonka acquires more in Midnight City!`
            });
          }

          let name = ov.printTitle || base.printTitle || rawItem.title || 'Contraband 3D Print';
          let unitCents = Math.round(Number(ov.priceUsd ?? base.priceUsd ?? rawItem.priceUsd ?? 25) * 100);
          if (rawItem.customColor && String(rawItem.customColor).trim()) {
            name += ` (Custom Filament: ${String(rawItem.customColor).trim()})`;
            unitCents += 200;
          }

          const shipUsd = Number(ov.shippingCostUsd ?? base.shippingCostUsd ?? 5);
          totalShippingCents += Math.round(shipUsd * 100) * qty;
          slugPairs.push(`${slug}:${qty}`);

          const img = String(ov.imageUrl || base.imageUrl || '').trim();
          lineItems.push({
            price_data: {
              currency: 'usd',
              product_data: {
                name,
                description: `1:1 Backed by Midnight City [${slug}] • Includes embedded NTAG215 Phygital NFC chip`,
                images: img.startsWith('http') ? [img] : undefined
              },
              unit_amount: unitCents
            },
            quantity: qty
          });
        }
      }

      const isFreeShipping = String(fbCoupon || '').trim().toUpperCase() === 'GOINGMERRY';
      if (!isFreeShipping && totalShippingCents > 0) {
        lineItems.push({
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'Tactical Smuggler Shipping (Chambersburg 3D Forge)',
              description: 'Tracked USPS Ground Advantage Protective Capsule Packaging'
            },
            unit_amount: totalShippingCents
          },
          quantity: 1
        });
      }

      const session = await stripe.checkout.sessions.create({
        line_items: lineItems,
        mode: 'payment',
        shipping_address_collection: { allowed_countries: ['US', 'CA', 'GB'] },
        billing_address_collection: 'required',
        allow_promotion_codes: true,
        success_url: `${safeOrigin}/?contraband_success=true&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${safeOrigin}/?contraband_canceled=true`,
        metadata: {
          order_mode: orderMode,
          gacha_pulls: String(gachaPulls || 1),
          item_slugs: slugPairs.join(','),
          customer_name: String(customerName || 'Midnight Operative').slice(0, 120),
          in_game_agent: String(inGameAgent || '').slice(0, 80),
          fb_coupon: String(fbCoupon || '').slice(0, 40),
          user_id: String(userId || '').slice(0, 120)
        }
      });

      res.json({ ok: true, sessionId: session.id, checkoutUrl: session.url });
    } catch (err) {
      console.error('[Contraband Stripe Checkout Error]:', err);
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post(['/api/mcity/contraband/verify-session', '/api/contraband/verify-session'], async (req, res) => {
    try {
      const { sessionId } = req.body || {};
      if (!sessionId) return res.status(400).json({ ok: false, error: 'Missing sessionId' });
      const stripe = getStripe();
      const session = await stripe.checkout.sessions.retrieve(String(sessionId));
      if (session.payment_status !== 'paid') {
        return res.status(400).json({ ok: false, error: 'Session not yet marked paid.' });
      }
      const orderDoc = await finalizePaidContrabandSession(admin.firestore(), session);
      res.json({ ok: true, order: orderDoc });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post(['/api/mcity/contraband/stripe-webhook', '/api/contraband/stripe-webhook'], async (req, res) => {
    try {
      const event = req.body;
      if (event?.type === 'checkout.session.completed' && event?.data?.object) {
        await finalizePaidContrabandSession(admin.firestore(), event.data.object);
      }
      res.status(200).send('Contraband webhook processed');
    } catch (err) {
      console.error('[Contraband Webhook Error]:', err);
      res.status(500).send('Webhook failed');
    }
  });
}