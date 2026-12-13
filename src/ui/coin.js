// The game's currency: a gold coin with a fish engraved in the middle.

const FISH = 'M11 32 L18 24 Q19 29 22 30 Q29 20 41 22 Q50 24 54 32 Q50 40 41 42 Q29 44 22 34 Q19 35 18 40 Z';
let n = 0;

/** @param {string} [cls] extra class on the svg */
export function coinSvg(cls = '') {
  const g = `coin${n++}`;
  return `<svg class="coin ${cls}" viewBox="0 0 64 64" aria-hidden="true">
    <defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff0a8"/><stop offset=".45" stop-color="#f2bd36"/><stop offset="1" stop-color="#a8690f"/>
    </linearGradient></defs>
    <circle cx="32" cy="32" r="30" fill="url(#${g})" stroke="#6b410a" stroke-width="2.5"/>
    <circle cx="32" cy="32" r="27" fill="none" stroke="#8a560d" stroke-width="2.5" stroke-dasharray="1.6 2.6"/>
    <circle cx="32" cy="32" r="23.5" fill="#e5ab2c" stroke="#fff2b0" stroke-width="1.5"/>
    <path d="${FISH}" transform="translate(1 1.4)" fill="#ffe892"/>
    <path d="${FISH}" fill="#96600e"/>
    <circle cx="45" cy="29.5" r="2.2" fill="#ffe892"/>
    <path d="M37 24 Q33 32 37 40" fill="none" stroke="#ffe892" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`;
}
