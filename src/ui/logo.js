// The title logo, drawn after "refencias design/Menu.jpeg": a bevelled carved-wood sign with nails and grain, chunky
// gold and teal lettering with a lit top edge, pine sprigs, a splash, a trout, two lures and the rod line.
import { STR } from './strings.js';

let serial = 0;

const sprig = (x, y, angle, flip = 1) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(1 ${flip})">
  <path d="M0 0H70" stroke="#3b2a12" stroke-width="3.5" stroke-linecap="round"/>
  ${[8, 19, 30, 41, 52, 63].map((d, i) => `<path d="M${d} 0l${17 - i}-${15 - i * 0.6}M${d} 0l${17 - i} ${15 - i * 0.6}" stroke="#244a24" stroke-width="7" stroke-linecap="round"/>
  <path d="M${d} 0l${17 - i}-${15 - i * 0.6}M${d} 0l${17 - i} ${15 - i * 0.6}" stroke="#3f7d37" stroke-width="3.2" stroke-linecap="round"/>`).join('')}
</g>`;

const nail = (x, y) => `<circle cx="${x}" cy="${y}" r="4.6" fill="#2a170a"/><circle cx="${x}" cy="${y - 0.6}" r="3.6" fill="#b9a27a"/><circle cx="${x - 1.2}" cy="${y - 1.6}" r="1.2" fill="#fff6dc"/>`;

/** a big letter line: dark drop, outline, gradient face, lit top edge */
const word = (text, y, size, width, fill, lit) => `
  <text x="220" y="${y + 7}" font-size="${size}" textLength="${width}" lengthAdjust="spacingAndGlyphs" fill="#1d0f06" stroke="#1d0f06" stroke-width="16">${text}</text>
  <text x="220" y="${y}" font-size="${size}" textLength="${width}" lengthAdjust="spacingAndGlyphs" fill="#4a2a12" stroke="#4a2a12" stroke-width="12">${text}</text>
  <text x="220" y="${y}" font-size="${size}" textLength="${width}" lengthAdjust="spacingAndGlyphs" fill="url(#${fill})" stroke="#fff3d0" stroke-opacity=".55" stroke-width="2">${text}</text>
  <text x="220" y="${y}" font-size="${size}" textLength="${width}" lengthAdjust="spacingAndGlyphs" fill="#fff" fill-opacity=".38" clip-path="url(#${lit})">${text}</text>`;

/** @returns {string} the logo as inline SVG */
export const logoSvg = () => {
  const id = `lg${++serial}`;
  return `<svg class="logo" viewBox="0 0 440 240" role="img" aria-label="Wild Waters">
  <defs>
    <linearGradient id="${id}-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6cf"/><stop offset=".45" stop-color="#ffd668"/><stop offset="1" stop-color="#d98a22"/></linearGradient>
    <linearGradient id="${id}-teal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6fbf4"/><stop offset=".45" stop-color="#47c4c4"/><stop offset="1" stop-color="#157c92"/></linearGradient>
    <linearGradient id="${id}-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a06a34"/><stop offset=".5" stop-color="#7d4b22"/><stop offset="1" stop-color="#5e3517"/></linearGradient>
    <linearGradient id="${id}-rib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6e0"/><stop offset="1" stop-color="#ecd6a6"/></linearGradient>
    <linearGradient id="${id}-fish" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f8f6a"/><stop offset=".55" stop-color="#a9cfae"/><stop offset="1" stop-color="#f3e7c8"/></linearGradient>
    <clipPath id="${id}-l1"><rect x="0" y="0" width="440" height="76"/></clipPath><clipPath id="${id}-l2"><rect x="0" y="0" width="440" height="146"/></clipPath>
  </defs>
  <g class="rod">
    <path d="M250 50Q300 -12 372 20Q402 36 400 70" fill="none" stroke="#4a2c12" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M250 50Q300 -12 372 20Q402 36 400 70" fill="none" stroke="#b27a3c" stroke-width="2" stroke-linecap="round"/>
    <path d="M400 70V160" stroke="#e6e6dc" stroke-width="1.6"/>
    <path d="M400 160v10q0 9-8 9t-6-8" fill="none" stroke="#c9ccd0" stroke-width="2.4" stroke-linecap="round"/>
  </g>
  ${sprig(78, 62, 188)}${sprig(366, 52, -10, -1)}${sprig(72, 160, 168, -1)}${sprig(370, 160, 14)}
  <path d="M74 46Q146 24 220 34Q300 22 372 44Q394 74 376 104Q406 120 394 168Q382 198 338 194L102 194Q56 198 48 168Q38 126 68 106Q50 76 74 46Z" fill="#1d0f06" transform="translate(0 6)"/>
  <path d="M74 40Q146 18 220 28Q300 16 370 38Q392 68 374 98Q404 114 392 162Q380 192 336 188L104 188Q56 192 48 162Q38 120 68 100Q50 70 74 40Z" fill="#3a2010"/>
  <path d="M78 46Q148 26 220 36Q298 24 366 44Q384 70 368 98Q396 116 385 160Q376 182 334 181L106 181Q64 184 56 160Q47 124 74 104Q58 76 78 46Z" fill="url(#${id}-wood)"/>
  <path d="M82 49Q150 31 220 40Q296 29 362 47" fill="none" stroke="#e1a964" stroke-width="3" stroke-linecap="round" opacity=".75"/>
  <path d="M72 76Q220 62 372 78M64 112Q220 100 384 116M60 148Q220 160 388 148" fill="none" stroke="#4a2a12" stroke-width="2.4" opacity=".7"/>
  <path d="M110 58q30 4 56-2M250 88q40-4 70 2M96 126q34-5 70 0M272 134q30 5 66 0M130 166q40 4 80-1" fill="none" stroke="#5a3515" stroke-width="1.6" opacity=".55" stroke-linecap="round"/>
  ${nail(76, 60)}${nail(366, 62)}${nail(70, 160)}${nail(372, 158)}
  <g font-family="Rye, Georgia, serif" text-anchor="middle" stroke-linejoin="round" paint-order="stroke">
    ${word('WILD', 104, 80, 232, `${id}-gold`, `${id}-l1`)}
    ${word('WATERS', 174, 80, 322, `${id}-teal`, `${id}-l2`)}
  </g>
  <g transform="translate(44 94)" stroke-linejoin="round">
    <path d="M0 18Q-4 -2 14 -6Q10 4 16 8Q18 -6 30 -10Q24 2 30 10Q32 0 40 -2Q34 14 22 24Q8 28 0 18Z" fill="#9be8f5" stroke="#1e7c96" stroke-width="2.2"/>
    <circle cx="-6" cy="-4" r="3" fill="#bff3fb" stroke="#1e7c96" stroke-width="1.6"/><circle cx="42" cy="-10" r="2.2" fill="#bff3fb" stroke="#1e7c96" stroke-width="1.4"/>
  </g>
  <g transform="translate(322 82) rotate(-9)" stroke="#23352b" stroke-width="2.2" stroke-linejoin="round">
    <path d="M2 16L-14 2Q-10 16 -14 30Z" fill="#cf9b3c"/>
    <path d="M30 2Q42 -8 52 -2Q42 4 40 8Z" fill="#c9893a"/>
    <path d="M-4 16Q22 -10 66 14Q24 42 -4 16Z" fill="url(#${id}-fish)"/>
    <path d="M6 20Q32 30 62 15" fill="none" stroke="#e8836f" stroke-width="5" stroke-linecap="butt"/>
    <path d="M14 11q4 6 0 12M24 8q4 8 0 16" fill="none" stroke="#3b6a4c" stroke-width="1.6" opacity=".7"/>
    <circle cx="53" cy="11" r="4" fill="#fff"/><circle cx="54" cy="11.5" r="2.4" fill="#14110e"/><circle cx="54.8" cy="10.6" r=".8" fill="#fff"/>
  </g>
  <g transform="translate(36 150) rotate(-35)" stroke="#2a170a" stroke-width="1.8" stroke-linejoin="round">
    <path d="M0 0Q14-12 30-4Q14 10 0 0Z" fill="#e8742c"/><path d="M6 0q10-6 20-2" fill="none" stroke="#ffd09a" stroke-width="2"/><path d="M-8 4l8-4-2 8Z" fill="#3a2a18"/>
  </g>
  <g transform="translate(398 176) rotate(14)" stroke="#2a170a" stroke-width="1.8" stroke-linejoin="round">
    <ellipse cx="0" cy="12" rx="6" ry="14" fill="#f2c82c"/><path d="M-5 6q5 4 10 0M-6 14q6 4 12 0" fill="none" stroke="#c8461e" stroke-width="3"/><path d="M0 26q-2 10 6 10" fill="none" stroke="#c9ccd0" stroke-width="2.4"/>
  </g>
  <path d="M96 188H344L334 207L346 226H96L106 207Z" fill="#a8864c" transform="translate(0 4)"/>
  <path d="M90 186H350L340 205L352 224H90L100 205Z" fill="url(#${id}-rib)" stroke="#5a3a18" stroke-width="3.2" stroke-linejoin="round"/>
  <path d="M96 190H344" stroke="#fff" stroke-opacity=".8" stroke-width="1.6"/>
  <text x="220" y="212.5" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="600" font-size="15" textLength="232" lengthAdjust="spacingAndGlyphs" fill="#4a2a10">${STR.subtitle}</text>
</svg>`;
};
