import React, { useState } from 'react';
import * as AssetManifestMod from '../data/mcityAssetManifest';

// Dynamically merge all exported objects from mcityAssetManifest without assuming specific export names
const FLAT_ASSET_MAP = (() => {
  const merged = {};
  const modEntries = Object.values({ ...AssetManifestMod });
  for (const entry of modEntries) {
    if (!entry || typeof entry !== 'object') continue;
    for (const [k, v] of Object.entries(entry)) {
      if (typeof v === 'string' && v.startsWith('/')) {
        merged[k.toLowerCase()] = v;
      } else if (v && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) {
          if (typeof sv === 'string' && sv.startsWith('/')) {
            merged[sk.toLowerCase()] = sv;
          }
        }
      }
    }
  }
  return merged;
})();

function normalizeSlug(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function resolveScrapedMcityAssetUrl(itemIdOrName) {
  const slug = normalizeSlug(itemIdOrName);
  if (!slug) return null;

  if (FLAT_ASSET_MAP[slug]) return FLAT_ASSET_MAP[slug];
  const hyphen = slug.replace(/_/g, '-');
  if (FLAT_ASSET_MAP[hyphen]) return FLAT_ASSET_MAP[hyphen];

  const parts = slug.split('_').filter((p) => p.length >= 3);
  let bestUrl = null;
  let bestScore = 0;

  for (const [k, val] of Object.entries(FLAT_ASSET_MAP)) {
    const kl = k.replace(/-/g, '_');
    if (kl === slug) return val;
    let score = 0;
    if (kl.includes(slug) || slug.includes(kl)) score += 8;
    for (const p of parts) {
      if (kl.includes(p)) score += 3;
    }
    if (score > bestScore && score >= 6) {
      bestScore = score;
      bestUrl = val;
    }
  }
  return bestUrl;
}

export function generateItemPixelSvgDataUri(itemIdOrName, categoryHint = '') {
  const slug = normalizeSlug(itemIdOrName);
  const cat = String(categoryHint || '').toLowerCase();

  let bg = '#0b1324';
  let border = '#22d3ee';
  let primary = '#38bdf8';
  let accent = '#a5f3fc';
  let glyph = 'chip';

  if (/(chip|packet|cipher|wafer|decoder|key|kernel|neural|telemetry|routing|badge|deck)/.test(slug) || cat.includes('hack')) {
    bg = '#071a1e'; border = '#10b981'; primary = '#34d399'; accent = '#22d3ee'; glyph = 'chip';
  } else if (/(bolt|wire|wiring|bar|ingot|ore|pickaxe|axe|helm|boots|gauntlets|salvage|steel|metal)/.test(slug) || cat.includes('ammo') || cat.includes('armor')) {
    bg = '#1a1209'; border = '#f59e0b'; primary = '#fbbf24'; accent = '#fde68a'; glyph = 'ingot';
  } else if (/(brooch|vinyl|relic|contraband|pearl|ledger|report|seal|coin|meme)/.test(slug) || cat.includes('relic') || cat.includes('contraband')) {
    bg = '#1c0b26'; border = '#d946ef'; primary = '#e879f9'; accent = '#fde047'; glyph = 'relic';
  } else if (/(soup|carp|eel|fish|stew|salve|sap|salt|coral|brew|food|tomato)/.test(slug) || cat.includes('cook') || cat.includes('food')) {
    bg = '#1f1013'; border = '#fb7185'; primary = '#f43f5e'; accent = '#fcd34d'; glyph = 'food';
  } else if (/(actuator|conductor|rotor|bearing|servo|capacitor|flux|lens|circuit|sensor|charge)/.test(slug) || cat.includes('eng')) {
    bg = '#0b1629'; border = '#38bdf8'; primary = '#0ea5e9'; accent = '#67e8f9'; glyph = 'gear';
  }

  let pixels = '';
  if (glyph === 'chip') {
    pixels = `<rect x="4" y="4" width="8" height="8" fill="${primary}"/><rect x="6" y="6" width="4" height="4" fill="${bg}"/><rect x="7" y="7" width="2" height="2" fill="${accent}"/><rect x="2" y="5" width="2" height="1" fill="${accent}"/><rect x="2" y="9" width="2" height="1" fill="${accent}"/><rect x="12" y="5" width="2" height="1" fill="${accent}"/><rect x="12" y="9" width="2" height="1" fill="${accent}"/><rect x="5" y="2" width="1" height="2" fill="${accent}"/><rect x="9" y="2" width="1" height="2" fill="${accent}"/><rect x="5" y="12" width="1" height="2" fill="${accent}"/><rect x="9" y="12" width="1" height="2" fill="${accent}"/>`;
  } else if (glyph === 'ingot') {
    pixels = `<rect x="3" y="6" width="10" height="5" fill="${primary}"/><rect x="4" y="5" width="8" height="2" fill="${accent}"/><rect x="5" y="11" width="6" height="2" fill="#92400e"/>`;
  } else if (glyph === 'relic') {
    pixels = `<rect x="6" y="3" width="4" height="10" fill="${primary}"/><rect x="3" y="6" width="10" height="4" fill="${primary}"/><rect x="6" y="6" width="4" height="4" fill="${accent}"/>`;
  } else if (glyph === 'food') {
    pixels = `<rect x="3" y="8" width="10" height="4" fill="${primary}"/><rect x="4" y="12" width="8" height="2" fill="${accent}"/><rect x="5" y="4" width="1" height="3" fill="${accent}"/><rect x="8" y="3" width="1" height="4" fill="${accent}"/><rect x="10" y="5" width="1" height="2" fill="${accent}"/>`;
  } else {
    pixels = `<rect x="5" y="3" width="6" height="10" fill="${primary}"/><rect x="3" y="5" width="10" height="6" fill="${primary}"/><rect x="6" y="6" width="4" height="4" fill="${accent}"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect width="16" height="16" rx="2" fill="${bg}"/><rect x="0.5" y="0.5" width="15" height="15" rx="2" fill="none" stroke="${border}" stroke-opacity="0.6"/>${pixels}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function McityItemIcon({ itemId, name, category = '', size = 24, className = '' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const scrapedUrl = !imgFailed ? resolveScrapedMcityAssetUrl(itemId || name) : null;
  const src = scrapedUrl || generateItemPixelSvgDataUri(itemId || name, category);

  return (
    <img
      src={src}
      alt={name || itemId || 'item'}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setImgFailed(true)}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={`inline-block shrink-0 rounded border border-zinc-700/80 bg-zinc-950 object-contain ${className}`}
    />
  );
}

export default McityItemIcon;