import { escapeHtml } from './api.js';

const THEMES = {
  'violet-cyber': ['#1b0f3a', '#7c4dff', '#e6e8ef'],
  'aether-gold': ['#23153b', '#c68cff', '#ffc83d'],
  'crimson-neon': ['#2b0a20', '#ff4d6d', '#7c4dff'],
  'deep-space': ['#0a122a', '#4f46e5', '#3ddc84'],
  'emerald-matrix': ['#08201c', '#3ddc84', '#7c4dff'],
  'obsidian-violet': ['#150b24', '#5b34c9', '#c0c4d0'],
  'synth-pink': ['#2a0d38', '#ec4899', '#7c4dff'],
  'silver-steel': ['#171a26', '#8b8fa3', '#e6e8ef'],
  'solar-amber': ['#26140a', '#f59e0b', '#7c4dff'],
  'biolum-teal': ['#092229', '#14b8a6', '#a78bfa'],
  'mech-blue': ['#0c1933', '#3b82f6', '#c0c4d0'],
  'ice-silver': ['#101c2e', '#93c5fd', '#e6e8ef'],
  'arcane-purple': ['#1e0c3a', '#a855f7', '#3ddc84'],
  'rally-orange': ['#29130b', '#fb923c', '#c0c4d0'],
  'starlight-indigo': ['#110d30', '#818cf8', '#f472b6'],
  'crimson-pulse': ['#330b1e', '#ff4d6d', '#e6e8ef'],
  'silver-blade': ['#161822', '#c0c4d0', '#7c4dff'],
  'emerald-wave': ['#0a261e', '#3ddc84', '#c0c4d0'],
  'amber-forge': ['#2b1908', '#ffc83d', '#ff4d6d'],
  'ice-prism': ['#0f1f36', '#60a5fa', '#e6e8ef'],
  'indigo-star': ['#151238', '#7c4dff', '#ffc83d'],
  'bot-chrome': ['#1c1830', '#7c4dff', '#3ddc84'],
  'violet-core': ['#1f1142', '#7c4dff', '#c0c4d0'],
};

function getThemeColors(key) {
  return THEMES[key] || THEMES['violet-cyber'];
}

export function renderBrandLogoSvg(size = 34) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="ahGradP" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#9a74ff"/>
          <stop offset="100%" stop-color="#5b34c9"/>
        </linearGradient>
        <linearGradient id="ahGradS" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#e6e8ef"/>
          <stop offset="50%" stop-color="#c0c4d0"/>
          <stop offset="100%" stop-color="#8b8fa3"/>
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="12" fill="url(#ahGradP)" stroke="url(#ahGradS)" stroke-width="2"/>
      <path d="M24 10L36 35H30L27.5 29H20.5L18 35H12L24 10ZM22 24.5H26L24 19.5L22 24.5Z" fill="url(#ahGradS)"/>
      <circle cx="37" cy="12" r="3" fill="#3ddc84"/>
    </svg>
  `;
}

export function renderAvatarSvg(seed, emoji = '🎮', size = 36) {
  const [c1, c2, c3] = getThemeColors(seed);
  const uid = `av_${Math.random().toString(36).slice(2, 8)}`;
  return `
    <svg class="avatar-svg" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="65%" stop-color="${c2}"/>
          <stop offset="100%" stop-color="${c3}" stop-opacity="0.5"/>
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="24" fill="url(#${uid})"/>
      <circle cx="24" cy="24" r="20" fill="none" stroke="rgba(230,232,239,0.22)" stroke-width="1.5"/>
      <text x="24" y="29" text-anchor="middle" font-size="20">${escapeHtml(emoji)}</text>
    </svg>
  `;
}

export function renderGameArtSvg(theme, icon = '🎮', title = '', sceneType = 'cover') {
  const [c1, c2, c3] = getThemeColors(theme);
  const uid = `ga_${Math.random().toString(36).slice(2, 9)}`;
  const safeTitle = escapeHtml(title).slice(0, 28);

  let motif = '';
  if (sceneType === 'boss') {
    motif = `
      <polygon points="240,35 310,165 170,165" fill="${c2}" fill-opacity="0.28" stroke="${c3}" stroke-opacity="0.55" stroke-width="2"/>
      <circle cx="240" cy="100" r="34" fill="${c1}" stroke="${c3}" stroke-width="2"/>
    `;
  } else if (sceneType === 'race') {
    motif = `
      <path d="M20 190 L190 95 L290 95 L460 190" fill="none" stroke="${c3}" stroke-opacity="0.45" stroke-width="3"/>
      <line x1="240" y1="95" x2="240" y2="210" stroke="${c2}" stroke-dasharray="10 8" stroke-width="3"/>
    `;
  } else if (sceneType === 'hud') {
    motif = `
      <rect x="28" y="30" width="120" height="72" rx="8" fill="rgba(10,8,16,0.55)" stroke="${c3}" stroke-opacity="0.4"/>
      <rect x="330" y="30" width="120" height="50" rx="8" fill="rgba(10,8,16,0.55)" stroke="${c2}" stroke-opacity="0.6"/>
      <rect x="44" y="54" width="84" height="8" rx="4" fill="${c2}"/>
      <rect x="44" y="70" width="60" height="8" rx="4" fill="${c3}"/>
    `;
  } else {
    motif = `
      <circle cx="350" cy="70" r="64" fill="${c2}" fill-opacity="0.22"/>
      <circle cx="110" cy="160" r="46" fill="${c3}" fill-opacity="0.12"/>
      <path d="M0 175 L120 125 L230 155 L340 105 L480 165 L480 270 L0 270 Z" fill="rgba(10,8,16,0.52)"/>
    `;
  }

  return `
    <svg viewBox="0 0 480 270" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}_bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="55%" stop-color="${c2}" stop-opacity="0.85"/>
          <stop offset="100%" stop-color="#0a0810"/>
        </linearGradient>
        <pattern id="${uid}_grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(230,232,239,0.07)" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="480" height="270" fill="url(#${uid}_bg)"/>
      <rect width="480" height="270" fill="url(#${uid}_grid)"/>
      ${motif}
      <circle cx="240" cy="118" r="44" fill="rgba(10,8,16,0.55)" stroke="rgba(230,232,239,0.3)" stroke-width="2"/>
      <text x="240" y="132" text-anchor="middle" font-size="42">${escapeHtml(icon)}</text>
      ${safeTitle ? `<text x="240" y="232" text-anchor="middle" fill="#e6e8ef" font-size="18" font-weight="700" font-family="Rajdhani, Inter, sans-serif" letter-spacing="1">${safeTitle}</text>` : ''}
    </svg>
  `;
}
