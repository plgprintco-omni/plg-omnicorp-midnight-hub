import React from 'react';

export const HOLO_RARITY_PALETTE = {
  MYTHIC: {
    primary: '#39FF14',
    secondary: '#ef4444',
    accent: '#fde047',
    bgGlow: 'rgba(57, 255, 20, 0.24)',
    beam: 'rgba(57, 255, 20, 0.34)',
    label: 'MYTHIC JACKPOT'
  },
  LEGENDARY: {
    primary: '#fbbf24',
    secondary: '#10b981',
    accent: '#fef08a',
    bgGlow: 'rgba(251, 191, 36, 0.24)',
    beam: 'rgba(251, 191, 36, 0.32)',
    label: 'LEGENDARY RELIC'
  },
  EPIC: {
    primary: '#f472b6',
    secondary: '#fb923c',
    accent: '#38bdf8',
    bgGlow: 'rgba(244, 114, 182, 0.24)',
    beam: 'rgba(244, 114, 182, 0.32)',
    label: 'EPIC CONTRABAND'
  },
  RARE: {
    primary: '#38bdf8',
    secondary: '#a855f7',
    accent: '#bae6fd',
    bgGlow: 'rgba(56, 189, 248, 0.22)',
    beam: 'rgba(56, 189, 248, 0.30)',
    label: 'RARE SMUGGLER'
  }
};

// Procedural Web-Audio Cyber-Arcade Gacha Synthesizer (Zero external audio files!)
export function playGachaHoloSfx(stage = 'spin', rarity = 'EPIC', muted = false) {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!window.__OMNI_GACHA_AUDIO_CTX__) {
      window.__OMNI_GACHA_AUDIO_CTX__ = new AudioCtx();
    }
    const ctx = window.__OMNI_GACHA_AUDIO_CTX__;
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;

    const note = (freq, startOffset, dur, type = 'sine', vol = 0.06, slideTo = null) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + startOffset + dur);
      }
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.linearRampToValueAtTime(vol, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (stage === 'spin') {
      [220, 277, 330, 440, 554, 659, 880].forEach((f, idx) => {
        note(f, idx * 0.11, 0.13, 'triangle', 0.05, f * 1.15);
      });
    } else if (stage === 'crack') {
      note(150, 0, 0.22, 'sawtooth', 0.08, 55);
      note(740, 0.12, 0.18, 'square', 0.05, 1480);
    } else if (stage === 'reveal') {
      const chord = rarity === 'MYTHIC'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : rarity === 'LEGENDARY'
        ? [440, 554.37, 659.25, 880]
        : [392, 493.88, 587.33, 783.99];
      chord.forEach((f, idx) => {
        note(f, idx * 0.07, 0.55, 'triangle', 0.065);
      });
    }
  } catch {}
}

export function ContrabandHoloMachineSvg({ spinning = false }) {
  return (
    <svg viewBox="0 0 220 230" style={{ width: '168px', height: '176px', margin: '0 auto', display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id="om-dome-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
          <stop offset="50%" stopColor="#ec4899" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#39FF14" stopOpacity="0.26" />
        </linearGradient>
        <linearGradient id="om-body-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1e1b4b" />
          <stop offset="100%" stopColor="#090d16" />
        </linearGradient>
        <filter id="om-neon-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Outer Tempest Target Halo */}
      <circle
        cx="110"
        cy="86"
        r="74"
        fill="none"
        stroke="#ec4899"
        strokeWidth="1.2"
        strokeDasharray="7 5"
        opacity="0.6"
        style={{ transformOrigin: '110px 86px', animation: spinning ? 'omniHoloSpin 1.1s linear infinite' : 'omniHoloSpin 16s linear infinite' }}
      />
      <circle
        cx="110"
        cy="86"
        r="66"
        fill="url(#om-dome-grad)"
        stroke="#38bdf8"
        strokeWidth="2.2"
        filter="url(#om-neon-glow)"
      />

      {/* Swirling Hologram Capsules Inside Glass Dome */}
      <g style={{ transformOrigin: '110px 86px', animation: spinning ? 'omniHoloSpin 0.42s linear infinite' : 'omniHoloFloat 3.6s ease-in-out infinite' }}>
        <g transform="translate(80, 62) rotate(-22)">
          <circle cx="0" cy="0" r="13" fill="#0f172a" stroke="#f59e0b" strokeWidth="2" />
          <path d="M -13 0 A 13 13 0 0 1 13 0 Z" fill="#f59e0b" opacity="0.85" />
          <circle cx="0" cy="0" r="3.5" fill="#fff" />
        </g>
        <g transform="translate(136, 66) rotate(28)">
          <circle cx="0" cy="0" r="13" fill="#0f172a" stroke="#ec4899" strokeWidth="2" />
          <path d="M -13 0 A 13 13 0 0 1 13 0 Z" fill="#ec4899" opacity="0.85" />
          <circle cx="0" cy="0" r="3.5" fill="#fff" />
        </g>
        <g transform="translate(110, 108) rotate(8)">
          <circle cx="0" cy="0" r="14" fill="#0f172a" stroke="#39FF14" strokeWidth="2.2" />
          <path d="M -14 0 A 14 14 0 0 1 14 0 Z" fill="#39FF14" opacity="0.85" />
          <circle cx="0" cy="0" r="4" fill="#fff" />
        </g>
        <g transform="translate(94, 96) rotate(-40)">
          <circle cx="0" cy="0" r="11" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.8" />
          <path d="M -11 0 A 11 11 0 0 1 11 0 Z" fill="#38bdf8" opacity="0.85" />
        </g>
        <g transform="translate(128, 98) rotate(36)">
          <circle cx="0" cy="0" r="11" fill="#0f172a" stroke="#ef4444" strokeWidth="1.8" />
          <path d="M -11 0 A 11 11 0 0 1 11 0 Z" fill="#ef4444" opacity="0.85" />
        </g>
      </g>

      {/* Dome Specular Glass Reflection */}
      <path d="M 62 56 A 54 54 0 0 1 134 34" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.35" />

      {/* Pedestal Chassis */}
      <path d="M 54 140 L 166 140 L 178 214 L 42 214 Z" fill="url(#om-body-grad)" stroke="#ec4899" strokeWidth="2.2" />
      <rect x="60" y="147" width="100" height="14" rx="4" fill="#050811" stroke="#38bdf8" strokeWidth="1.2" />
      <text x="110" y="157" textAnchor="middle" fill="#39FF14" fontSize="8.5" fontWeight="900" fontFamily="monospace" letterSpacing="1.4">
        OMNICORP • NTAG215
      </text>

      {/* Rotary Holo Crank Dial */}
      <g style={{ transformOrigin: '82px 184px', animation: spinning ? 'omniHoloSpin 0.35s linear infinite' : 'none' }}>
        <circle cx="82" cy="184" r="15" fill="#0f172a" stroke="#fbbf24" strokeWidth="2" />
        <rect x="70" y="181" width="24" height="6" rx="3" fill="#fbbf24" />
        <circle cx="82" cy="184" r="4" fill="#090d16" />
      </g>

      {/* Glowing Capsule Exit Chute */}
      <rect x="114" y="170" width="42" height="32" rx="6" fill="#030712" stroke="#39FF14" strokeWidth="2" filter="url(#om-neon-glow)" />
      <line x1="120" y1="178" x2="150" y2="178" stroke="#39FF14" strokeWidth="1.2" opacity="0.6" />
      {spinning && (
        <circle cx="135" cy="188" r="8" fill="#39FF14" opacity="0.9">
          <animate attributeName="r" values="5;10;5" dur="0.4s" repeatCount="indefinite" />
        </circle>
      )}
    </svg>
  );
}

export default function ContrabandHoloIcon({ slug = '', rarity = 'EPIC', size = 140, animated = true }) {
  const pal = HOLO_RARITY_PALETTE[rarity] || HOLO_RARITY_PALETTE.EPIC;
  const uid = `holo-${slug || 'generic'}-${size}`.replace(/[^a-z0-9-]/gi, '');
  const s = String(slug || '').toLowerCase();

  const renderRelicGeometry = () => {
    // 1) SOLAR BROOCH (8-Point Radiant Astrolabe Medallion + NFC Core)
    if (s.includes('solar_brooch')) {
      return (
        <g>
          <g style={{ transformOrigin: '100px 100px', animation: animated ? 'omniHoloSpin 14s linear infinite' : 'none' }}>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <polygon
                key={deg}
                points="100,26 108,58 100,50 92,58"
                fill="#fbbf24"
                stroke="#fef08a"
                strokeWidth="1.2"
                transform={`rotate(${deg} 100 100)`}
              />
            ))}
          </g>
          <circle cx="100" cy="100" r="40" fill="rgba(245,158,11,0.18)" stroke="#fbbf24" strokeWidth="2.5" />
          <circle cx="100" cy="100" r="31" fill="none" stroke="#f472b6" strokeWidth="1.4" strokeDasharray="5 3" />
          <polygon points="100,68 124,100 100,132 76,100" fill="rgba(251,191,36,0.35)" stroke="#fef08a" strokeWidth="2.2" />
          <circle cx="100" cy="100" r="11" fill="#fef08a" stroke="#f59e0b" strokeWidth="2.5" />
          <circle cx="100" cy="100" r="4.5" fill="#090d16" />
        </g>
      );
    }

    // 2) NEON VINYL (Spinning Cyber Micro-Groove Disc + Laser Tonearm)
    if (s.includes('neon_vinyl')) {
      return (
        <g>
          <g style={{ transformOrigin: '100px 100px', animation: animated ? 'omniHoloSpin 6s linear infinite' : 'none' }}>
            <circle cx="100" cy="100" r="56" fill="#090d16" stroke="#ec4899" strokeWidth="2.8" />
            <circle cx="100" cy="100" r="47" fill="none" stroke="#38bdf8" strokeWidth="1.1" strokeDasharray="16 10" opacity="0.8" />
            <circle cx="100" cy="100" r="38" fill="none" stroke="#ec4899" strokeWidth="1.1" strokeDasharray="22 8" opacity="0.75" />
            <circle cx="100" cy="100" r="29" fill="none" stroke="#39FF14" strokeWidth="1.1" strokeDasharray="10 6" opacity="0.7" />
            <path d="M 60 60 A 56 56 0 0 1 138 58 L 116 84 A 22 22 0 0 0 84 84 Z" fill="#ec4899" opacity="0.22" />
            <circle cx="100" cy="100" r="20" fill="#1e1b4b" stroke="#f472b6" strokeWidth="2.2" />
            <polygon points="100,85 113,107 87,107" fill="none" stroke="#39FF14" strokeWidth="1.8" />
            <circle cx="100" cy="100" r="5" fill="#050811" stroke="#fff" strokeWidth="1.5" />
          </g>
          {/* Laser Stylus Arm */}
          <path d="M 152 48 L 146 98 L 124 114" fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
          <circle cx="152" cy="48" r="5" fill="#38bdf8" />
          <circle cx="124" cy="114" r="3.5" fill="#39FF14" />
        </g>
      );
    }

    // 3) CANAL PEARL (Tactical Hex NFC Cradle + Levitating Iridescent Orb)
    if (s.includes('canal_pearl')) {
      return (
        <g>
          {/* Tactical Hex Base */}
          <polygon points="52,136 100,154 148,136 134,118 66,118" fill="rgba(15,23,42,0.92)" stroke="#38bdf8" strokeWidth="2.2" />
          <ellipse cx="100" cy="132" rx="30" ry="9" fill="none" stroke="#a855f7" strokeWidth="1.5" strokeDasharray="4 3" />
          {/* Levitating Pearl Sphere */}
          <g style={{ animation: animated ? 'omniHoloFloat 2.8s ease-in-out infinite' : 'none' }}>
            <circle cx="100" cy="86" r="34" fill="rgba(56,189,248,0.22)" stroke="#bae6fd" strokeWidth="2.6" />
            <circle cx="100" cy="86" r="24" fill="rgba(168,85,247,0.22)" stroke="#38bdf8" strokeWidth="1.4" />
            <ellipse cx="90" cy="74" rx="10" ry="6" transform="rotate(-28 90 74)" fill="#ffffff" opacity="0.7" />
            <circle cx="100" cy="86" r="7" fill="#39FF14" opacity="0.85" />
          </g>
          <path d="M 74 126 Q 100 108 126 126" fill="none" stroke="#38bdf8" strokeWidth="1.5" opacity="0.75" />
        </g>
      );
    }

    // 4) ARCOLOGY STAMP (Obelisk Press Handle + Glowing Null Cartel Sigil Matrix)
    if (s.includes('arcology_stamp')) {
      return (
        <g>
          {/* Projected Floor Seal */}
          <ellipse cx="100" cy="148" rx="46" ry="14" fill="rgba(168,85,247,0.2)" stroke="#c084fc" strokeWidth="2" />
          <ellipse cx="100" cy="148" rx="32" ry="9" fill="none" stroke="#ef4444" strokeWidth="1.4" strokeDasharray="5 3" />
          {/* Stamp Body & Obelisk Grip */}
          <g style={{ animation: animated ? 'omniHoloFloat 2.6s ease-in-out infinite' : 'none' }}>
            <path d="M 88 46 L 112 46 L 106 96 L 94 96 Z" fill="#1e1b4b" stroke="#c084fc" strokeWidth="2.2" />
            <circle cx="100" cy="40" r="11" fill="#a855f7" stroke="#f3e8ff" strokeWidth="2" />
            <rect x="64" y="96" width="72" height="18" rx="4" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
            <rect x="70" y="114" width="60" height="8" rx="2" fill="#ef4444" stroke="#fca5a5" strokeWidth="1.5" />
            <text x="100" y="108" textAnchor="middle" fill="#e9d5ff" fontSize="8" fontWeight="900" fontFamily="monospace">
              NULL•SEAL
            </text>
          </g>
        </g>
      );
    }

    // 5) CIPHER DECK (Hinged Shadow Cyberdeck EDC Terminal + Matrix OLED)
    if (s.includes('cipher_deck')) {
      return (
        <g>
          {/* Upper Hinged OLED Lid */}
          <polygon points="52,48 148,48 156,98 44,98" fill="#061a14" stroke="#10b981" strokeWidth="2.4" />
          <polygon points="60,55 140,55 146,91 54,91" fill="#020617" stroke="#39FF14" strokeWidth="1.4" />
          {/* Matrix Code Bars */}
          <line x1="64" y1="64" x2="108" y2="64" stroke="#39FF14" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="64" y1="73" x2="132" y2="73" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
          <line x1="64" y1="82" x2="96" y2="82" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          <circle cx="130" cy="64" r="4" fill="#39FF14" />
          {/* Antenna */}
          <line x1="144" y1="48" x2="154" y2="28" stroke="#fbbf24" strokeWidth="2.2" />
          <circle cx="154" cy="28" r="3.5" fill="#39FF14" />
          {/* Lower Mechanical Keyboard Deck */}
          <polygon points="44,102 156,102 168,144 32,144" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.4" />
          {[0, 1, 2, 3, 4, 5].map((col) => (
            <rect key={col} x={52 + col * 16} y="110" width="11" height="7" rx="1.5" fill="#1e293b" stroke="#10b981" strokeWidth="1" />
          ))}
          {[0, 1, 2, 3, 4].map((col) => (
            <rect key={col} x={58 + col * 17} y="122" width="12" height="7" rx="1.5" fill="#1e293b" stroke="#38bdf8" strokeWidth="1" />
          ))}
          {/* Dual Tactical Latches */}
          <rect x="52" y="141" width="18" height="8" rx="2" fill="#fbbf24" />
          <rect x="130" y="141" width="18" height="8" rx="2" fill="#fbbf24" />
        </g>
      );
    }

    // 6) DRONE IDOL (Articulated Quad-Rotor Rogue Drone Totem + Cyclops Optic)
    if (s.includes('drone_idol')) {
      return (
        <g style={{ animation: animated ? 'omniHoloFloat 2.4s ease-in-out infinite' : 'none' }}>
          {/* Diagonal Arms */}
          <line x1="52" y1="58" x2="148" y2="122" stroke="#fbbf24" strokeWidth="3.5" />
          <line x1="148" y1="58" x2="52" y2="122" stroke="#fbbf24" strokeWidth="3.5" />
          {/* 4 Spinning Rotor Halos */}
          {[
            [52, 58],
            [148, 58],
            [52, 122],
            [148, 122]
          ].map(([cx, cy], i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r="17" fill="rgba(34,211,238,0.14)" stroke="#22d3ee" strokeWidth="2" strokeDasharray="6 4" />
              <circle cx={cx} cy={cy} r="4.5" fill="#fbbf24" />
            </g>
          ))}
          {/* Central Totem Core */}
          <polygon points="100,56 126,90 100,128 74,90" fill="#0f172a" stroke="#22d3ee" strokeWidth="2.5" />
          <circle cx="100" cy="90" r="12" fill="#050811" stroke="#fbbf24" strokeWidth="2" />
          <circle cx="100" cy="90" r="6" fill="#ef4444" />
          {/* NFC Pedestal */}
          <polygon points="72,148 128,148 138,160 62,160" fill="#1e293b" stroke="#39FF14" strokeWidth="1.8" />
        </g>
      );
    }

    // 7) CIRCUIT RELIC (UV Blacklight-Reactive PCB Monolith Plaque)
    if (s.includes('circuit_relic')) {
      return (
        <g>
          <rect x="46" y="38" width="108" height="124" rx="10" fill="#050a08" stroke="#39FF14" strokeWidth="2.8" />
          <rect x="54" y="46" width="92" height="108" rx="6" fill="none" stroke="#a855f7" strokeWidth="1.4" />
          {/* High-Voltage Traces */}
          <path d="M 64 60 L 82 60 L 92 76 M 136 60 L 118 60 L 108 76 M 64 140 L 82 140 L 92 124 M 136 140 L 118 140 L 108 124" fill="none" stroke="#39FF14" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M 100 46 L 100 72 M 100 128 L 100 154 M 54 100 L 74 100 M 126 100 L 146 100" fill="none" stroke="#fde047" strokeWidth="2" />
          {[
            [64, 60],
            [136, 60],
            [64, 140],
            [136, 140]
          ].map(([x, y], idx) => (
            <circle key={idx} cx={x} cy={y} r="4" fill="#fde047" />
          ))}
          {/* Central Quantum Diamond Die */}
          <polygon points="100,72 128,100 100,128 72,100" fill="rgba(57,255,20,0.22)" stroke="#39FF14" strokeWidth="2.5" />
          <rect x="91" y="91" width="18" height="18" rx="3" fill="#fde047" stroke="#050811" strokeWidth="1.5" />
        </g>
      );
    }

    // 8) TRANSIT WATCH (Mythic 1:1 Smuggler Chronometer + Tourbillon NFC Core)
    if (s.includes('transit_watch')) {
      return (
        <g>
          {/* Tactical Strap Lugs */}
          <rect x="80" y="26" width="40" height="24" rx="5" fill="#1e293b" stroke="#fbbf24" strokeWidth="2" />
          <rect x="80" y="150" width="40" height="24" rx="5" fill="#1e293b" stroke="#fbbf24" strokeWidth="2" />
          {/* Crown & Pushers */}
          <rect x="152" y="94" width="9" height="12" rx="2" fill="#fbbf24" />
          <rect x="148" y="72" width="7" height="8" rx="2" fill="#ef4444" transform="rotate(20 148 72)" />
          {/* Chrono Bezel */}
          <circle cx="100" cy="100" r="52" fill="#090d16" stroke="#ef4444" strokeWidth="3.2" />
          <circle cx="100" cy="100" r="44" fill="none" stroke="#fbbf24" strokeWidth="1.6" strokeDasharray="3 6" />
          {/* Sweeping Chrono Hands */}
          <g style={{ transformOrigin: '100px 100px', animation: animated ? 'omniHoloSpin 8s linear infinite' : 'none' }}>
            <line x1="100" y1="100" x2="100" y2="63" stroke="#39FF14" strokeWidth="2.6" strokeLinecap="round" />
          </g>
          <line x1="100" y1="100" x2="126" y2="100" stroke="#fde047" strokeWidth="3" strokeLinecap="round" />
          {/* Tourbillon NFC Subdial */}
          <circle cx="100" cy="122" r="11" fill="rgba(57,255,20,0.16)" stroke="#39FF14" strokeWidth="1.5" />
          <circle cx="100" cy="100" r="5.5" fill="#ef4444" stroke="#fff" strokeWidth="1.5" />
        </g>
      );
    }

    // DYNAMIC FALLBACK: Tempest Holographic Diamond Relic Core
    return (
      <g style={{ animation: animated ? 'omniHoloFloat 2.8s ease-in-out infinite' : 'none' }}>
        <polygon points="100,38 148,100 100,162 52,100" fill="rgba(57,255,20,0.18)" stroke={pal.primary} strokeWidth="2.8" />
        <polygon points="100,56 132,100 100,144 68,100" fill="none" stroke={pal.accent} strokeWidth="1.6" />
        <circle cx="100" cy="100" r="14" fill={pal.primary} />
      </g>
    );
  };

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      style={{ display: 'block', margin: '0 auto', overflow: 'visible', filter: `drop-shadow(0 0 14px ${pal.bgGlow})` }}
    >
      <defs>
        <radialGradient id={`${uid}-bg`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={pal.primary} stopOpacity="0.28" />
          <stop offset="65%" stopColor={pal.secondary} stopOpacity="0.09" />
          <stop offset="100%" stopColor="#050811" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ambient Hologram Aura */}
      <circle cx="100" cy="100" r="88" fill={`url(#${uid}-bg)`} />

      {/* Outer Tempest Radar Ring */}
      <circle
        cx="100"
        cy="100"
        r="82"
        fill="none"
        stroke={pal.primary}
        strokeWidth="1.3"
        strokeDasharray="10 6 2 6"
        opacity="0.65"
        style={{ transformOrigin: '100px 100px', animation: animated ? 'omniHoloSpin 18s linear infinite' : 'none' }}
      />
      <circle
        cx="100"
        cy="100"
        r="73"
        fill="none"
        stroke={pal.secondary}
        strokeWidth="1"
        strokeDasharray="4 8"
        opacity="0.5"
        style={{ transformOrigin: '100px 100px', animation: animated ? 'omniHoloSpinRev 12s linear infinite' : 'none' }}
      />

      {/* Corner Tempest Targeting Brackets */}
      <path d="M 24 42 L 24 24 L 42 24" fill="none" stroke={pal.primary} strokeWidth="2" opacity="0.8" />
      <path d="M 176 42 L 176 24 L 158 24" fill="none" stroke={pal.primary} strokeWidth="2" opacity="0.8" />
      <path d="M 24 158 L 24 176 L 42 176" fill="none" stroke={pal.primary} strokeWidth="2" opacity="0.8" />
      <path d="M 176 158 L 176 176 L 158 176" fill="none" stroke={pal.primary} strokeWidth="2" opacity="0.8" />

      {/* Main Contraband Relic SVG Artwork */}
      {renderRelicGeometry()}

      {/* Bottom NTAG215 Holo Telemetry Tag */}
      <rect x="54" y="172" width="92" height="15" rx="7.5" fill="rgba(5,8,17,0.9)" stroke={pal.primary} strokeWidth="1.1" />
      <text x="100" y="182.5" textAnchor="middle" fill={pal.primary} fontSize="7.8" fontWeight="900" fontFamily="monospace" letterSpacing="1">
        1:1 HOLO • NFC
      </text>
    </svg>
  );
}