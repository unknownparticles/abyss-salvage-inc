// Hand-drawn inline SVG icon set (no external assets, works offline on GitHub Pages).
const UI_PATHS = {
  sonar: '<circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.6 4.6a10.5 10.5 0 0 0 0 14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8"/>',
  boost: '<path d="M12 3c2.8 2.3 4.2 4.6 4.2 7.1 0 1.2-.3 2.2-.8 3.1h2.4l-2.2 3.2H16L12 21l-4-4.6h.4l-2.2-3.2h2.4c-.5-.9-.8-1.9-.8-3.1C7.8 7.6 9.2 5.3 12 3Z"/><path d="M12 8.5c-1 1-1.5 1.9-1.5 2.9 0 .9.5 1.7 1.5 2.4 1-.7 1.5-1.5 1.5-2.4 0-1-.5-1.9-1.5-2.9Z" fill="currentColor" stroke="none"/>',
  light: '<path d="M9 18h6M10 21h4"/><path d="M8.5 14.5a6 6 0 1 1 7 0c-.8.6-1.2 1.3-1.3 2.5h-4.4c-.1-1.2-.5-1.9-1.3-2.5Z"/><path d="M12 2v1.6M4.3 5.3l1.1 1.1M19.7 5.3l-1.1 1.1M2 12h1.6M20.4 12H22"/>',
  extract: '<path d="M12 20V7M6.5 12.5 12 7l5.5 5.5M5 3.5h14"/>',
  arm: '<path d="M4 20h5l2.2-5.2 5-2.1L19 8"/><path d="M17.3 5.2 19 8l3-1.4M14.2 12.8l2.1 3.2"/><circle cx="4" cy="20" r="1.4" fill="currentColor" stroke="none"/><path d="M17.3 5.2 15 4l1 2.8"/>',
  oxygen: '<rect x="8" y="7" width="8" height="14" rx="3"/><path d="M10 7V4.5h4V7M10.5 3.5h3M8 13h8M12 10v6M9 13h6"/>',
  hull: '<path d="M12 2.8 4.5 6v5.4c0 4.6 3 8 7.5 9.8 4.5-1.8 7.5-5.2 7.5-9.8V6L12 2.8Z"/><path d="M9 12.2 11.2 14.5 15.2 10"/>',
  cash: '<rect x="2.8" y="6" width="18.4" height="12" rx="2.2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9v.01M18 15v.01"/>',
  debt: '<path d="M12 2.8 4.5 6v5.4c0 4.6 3 8 7.5 9.8 4.5-1.8 7.5-5.2 7.5-9.8V6L12 2.8Z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
  settings: '<circle cx="12" cy="12" r="3.1"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/><circle cx="12" cy="12" r="7.3"/>',
  archive: '<path d="M4 4.5h16v4H4zM5.5 8.5v11h13v-11M9 12.5h6M9 16h6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.3a2.7 2.7 0 1 1 4.2 2.2c-1 .7-1.6 1.2-1.6 2.5"/><circle cx="12" cy="17.2" r=".7" fill="currentColor" stroke="none"/>',
  upgrade: '<path d="M12 19V5M6 11l6-6 6 6"/><path d="M4 21h16"/>',
  play: '<path d="M7 4.5 19 12 7 19.5Z"/>',
  pause: '<path d="M7 5v14M17 5v14"/>',
  sound: '<path d="M4 9.5v5h3.5l4.5 3.8V5.7L7.5 9.5H4Z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5v5h3.5l4.5 3.8V5.7L7.5 9.5H4Z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.5"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  warn: '<path d="M12 3.5 22 20H2L12 3.5Z"/><path d="M12 9.5v5"/><circle cx="12" cy="17" r=".8" fill="currentColor" stroke="none"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.4l3.5 2"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/>',
  close: '<path d="m5.5 5.5 13 13M18.5 5.5l-13 13"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4.5v4.2h-4.2"/>',
  arrow: '<path d="M12 20V5M6 11l6-6 6 6"/>',
  joystick: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
  ping: '<circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="5.5" opacity=".6"/><circle cx="12" cy="12" r="9" opacity=".3"/>',
  canister: '<rect x="8" y="6.5" width="8" height="14.5" rx="3"/><path d="M10 6.5V3.8h4v2.7M11 2.8h2M8 12.5h8M4.8 9.2c-1.2 1.8-1.2 4.4 0 6.2M19.2 9.2c1.2 1.8 1.2 4.4 0 6.2"/>',
  wrench: '<path d="M14.7 6.2a4.6 4.6 0 0 0-6 6L3 18l3 3 5.8-5.7a4.6 4.6 0 0 0 6-6l-3.1 3.1-2.6-.6-.6-2.6 3.2-3Z"/>',
  decoy: '<circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="8.8" stroke-dasharray="2 3"/><path d="M12 3.2V1.5M12 22.5v-1.7M3.2 12H1.5M22.5 12h-1.7"/>',
  supply: '<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M12 11v6M9 14h6M8 8V5h8v3"/>'
};

export function uiIcon(name, className = '') {
  const body = UI_PATHS[name] || UI_PATHS.target;
  return `<svg class="ico ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

const ITEM_ART = {
  scrap_metal: `
    <path d="M7 30 15 12l10 3-2 9 12 5-4 9-20-1-6-5Z" fill="#7d9098" stroke="#c8d6da" stroke-width="1.4"/>
    <path d="M15 12l6 11-4 6M25 15l-4 8 12 5" fill="none" stroke="#3d515a" stroke-width="1.4"/>
    <circle cx="13" cy="32" r="1.5" fill="#25343b"/><circle cx="31" cy="30" r="1.5" fill="#25343b"/><circle cx="26" cy="38" r="1.5" fill="#25343b"/>
    <path d="M9 34c3-3 7 1 10-2" fill="none" stroke="#8f5a3a" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  copper_coil: `
    <ellipse cx="19" cy="28" rx="12" ry="7" fill="#8f4f2d" stroke="#f0a36a" stroke-width="1.5"/>
    <ellipse cx="19" cy="24" rx="12" ry="7" fill="#b66a3c" stroke="#ffc08d" stroke-width="1.5"/>
    <ellipse cx="19" cy="20" rx="12" ry="7" fill="#d27e48" stroke="#ffd0a4" stroke-width="1.5"/>
    <ellipse cx="19" cy="20" rx="5.5" ry="3" fill="#2e454d" stroke="#f5b37d" stroke-width="1.2"/>
    <path d="M29 19c5 0 9 3 10 7M31 24c4-4 7-5 11-3" fill="none" stroke="#f09b5f" stroke-width="2" stroke-linecap="round"/>`,
  old_toolbox: `
    <rect x="7" y="18" width="34" height="20" rx="3" fill="#7d3d25" stroke="#f2b84b" stroke-width="1.6"/>
    <path d="M7 25h34" stroke="#f2b84b" stroke-width="1.4"/>
    <path d="M16 18v-4a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v4" fill="none" stroke="#d8c3a5" stroke-width="2.2"/>
    <rect x="20" y="23" width="8" height="6" rx="1" fill="#f2b84b"/>
    <path d="M11 32h5M32 32h5" stroke="#3a2118" stroke-width="1.6" opacity=".6"/>
    <path d="M10 38c3-1 6 0 9 0" stroke="#d98a4e" stroke-width="1.8" opacity=".6"/>`,
  wreck_crate: `
    <rect x="6" y="13" width="36" height="25" rx="2.5" fill="#23485a" stroke="#8fb8d8" stroke-width="1.8"/>
    <path d="M6 20h36M6 31h36M16 13v25M32 13v25" stroke="#6f9db9" stroke-width="1.2" opacity=".8"/>
    <path d="M6 25.5 42 25.5" stroke="#F2B84B" stroke-width="5" opacity=".85"/>
    <path d="M6 25.5h36" stroke="#1a2a31" stroke-width="5" stroke-dasharray="4 4" opacity=".7"/>
    <rect x="20" y="21" width="8" height="9" rx="1.5" fill="#f2b84b" stroke="#3c2e15" stroke-width="1.2"/>
    <circle cx="24" cy="25.5" r="1.4" fill="#2a2f2c"/>
    <path d="M11 17c2-1 5 0 7 0M31 34c2 1 5 0 7-1" stroke="#9bc7de" stroke-width="1.3" opacity=".7"/>`,
  silverware: `
    <g transform="rotate(-24 24 24)">
      <path d="M13 6v11c0 2 1.4 3 3 3s3-1 3-3V6M16 6v9M11 6v7M21 6v7" fill="none" stroke="#dbe7ea" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M16 20v22" stroke="#b9c9ce" stroke-width="3" stroke-linecap="round"/>
      <path d="M33 6c-4 4-4 12 0 17v19" fill="none" stroke="#eaf3f4" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M31 6c-2 4-2 10 0 13" fill="none" stroke="#a8bcc3" stroke-width="1.4" stroke-linecap="round"/>
    </g>
    <circle cx="34" cy="35" r="2" fill="#ffffff" opacity=".7"/>`,
  gold_watch: `
    <path d="M24 6c6-4 12 0 11 5" fill="none" stroke="#F2B84B" stroke-width="1.8" stroke-dasharray="2 2.5"/>
    <circle cx="35" cy="11" r="3.2" fill="#F2B84B" stroke="#fff1c4" stroke-width="1"/>
    <rect x="21" y="9" width="6" height="5" rx="1.5" fill="#b98524"/>
    <circle cx="24" cy="27" r="14.5" fill="#3b2c16" stroke="#F2B84B" stroke-width="2.4"/>
    <circle cx="24" cy="27" r="11" fill="#f7e7b6" stroke="#a47525" stroke-width="1.2"/>
    <path d="M24 17v2M24 35v2M14 27h2M32 27h2" stroke="#6d5324" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M24 27V20M24 27l5.5 4.5" stroke="#2c2416" stroke-width="2" stroke-linecap="round"/>
    <circle cx="24" cy="27" r="1.8" fill="#8a5a21"/>
    <path d="M18 37c4 2 9 2 13-1" fill="none" stroke="#b07b25" stroke-width="1.3" opacity=".8"/>`,
  ancient_statue: `
    <path d="M14 42h20l-2-8-8-2-8 2Z" fill="#526a70" stroke="#a6c4c9" stroke-width="1.4"/>
    <path d="M16 20c0-8 4-12 8-12s8 4 8 12c0 6-2 10-4 12h-8c-2-2-4-6-4-12Z" fill="#6f8d92" stroke="#c4dde0" stroke-width="1.5"/>
    <path d="M17 19h14M15 26h18M20 34l4 6 4-6" fill="none" stroke="#3d5459" stroke-width="1.4"/>
    <path d="M20 22.5 22.5 24l-2.5 1.5M28 22.5 25.5 24l2.5 1.5" fill="#57D6C5" stroke="none"/>
    <path d="M21 30h6" stroke="#2d4044" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M19 11c2-2 4-3 5-3M29 11c-1-1-2-2-4-3" fill="none" stroke="#57D6C5" stroke-width="1.4" opacity=".6"/>`,
  black_box: `
    <path d="M11 14h26l4 6v17a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V17a3 3 0 0 1 3-3Z" fill="#1a252c" stroke="#6e8792" stroke-width="1.6"/>
    <path d="M8 25h32" stroke="#F2B84B" stroke-width="3" opacity=".9"/>
    <path d="M8 30h32" stroke="#E45C4C" stroke-width="1.2" opacity=".8"/>
    <circle cx="15" cy="18" r="1.6" fill="#E45C4C"/><circle cx="21" cy="18" r="1.6" fill="#F2B84B"/><circle cx="27" cy="18" r="1.6" fill="#57D6C5"/>
    <rect x="14" y="34" width="20" height="3" rx="1" fill="#50636b"/>
    <path d="M24 14V5M20 7l4-3 4 3" fill="none" stroke="#9bb0b8" stroke-width="1.7" stroke-linecap="round"/>`,
  deep_crystal: `
    <path d="M24 4 33 18l-4 24-10 0-5-24Z" fill="#1aa8a4" stroke="#9ffcf0" stroke-width="1.6"/>
    <path d="M24 4v38M19 18l5 6 5-6M20 30l4 5 5-8" fill="none" stroke="#c8fff8" stroke-width="1.3" opacity=".85"/>
    <path d="M13 17 9 26l4 13 5-4Z" fill="#12727f" stroke="#69e5d8" stroke-width="1.4"/>
    <path d="M35 15l5 8-4 15-5-3Z" fill="#e9b44c" stroke="#ffe5a6" stroke-width="1.4" opacity=".92"/>
    <path d="M11 9l2 4M39 8l-1 4M8 40l2-2M40 39l-1-2" stroke="#d9fff9" stroke-width="1.3" stroke-linecap="round" opacity=".7"/>`,
  ancient_relic: `
    <circle cx="24" cy="24" r="19" fill="none" stroke="#D9AEFF" stroke-width="1.1" stroke-dasharray="3 4" opacity=".55"/>
    <path d="M24 5 35 20l-4 21H17l-4-21Z" fill="#3b2358" stroke="#D9AEFF" stroke-width="1.8"/>
    <path d="M24 5v36M17 20h14M15 32l9 5 9-5" fill="none" stroke="#f0d8ff" stroke-width="1.2" opacity=".8"/>
    <ellipse cx="24" cy="24" rx="5.2" ry="3.2" fill="#F0C86A" stroke="#fff3cc" stroke-width="1"/>
    <circle cx="24" cy="24" r="1.6" fill="#1c1128"/>
    <path d="M11 15l3 2M37 15l-3 2M9 35l3-1M39 35l-3-1" stroke="#D9AEFF" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M24 10v3M24 35v3" stroke="#F0C86A" stroke-width="1.4" stroke-linecap="round"/>`
};

const FALLBACK_ART = `<circle cx="24" cy="24" r="12" fill="none" stroke="currentColor" stroke-width="2"/>`;

export function itemIconSvg(type, size = 40, className = '') {
  return `<svg class="item-art ${className}" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">${ITEM_ART[type] || FALLBACK_ART}</svg>`;
}

export function itemIconDataUri(type) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48">${ITEM_ART[type] || FALLBACK_ART}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
