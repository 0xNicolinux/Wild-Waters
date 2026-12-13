// The title logo, drawn after "refencias design/Menu.jpeg": carved wood sign, pine sprigs, a trout and the rod line.
import { STR } from './strings.js';

const sprig = (x, y, angle) => `<g transform="translate(${x} ${y}) rotate(${angle})">
  <path d="M0 0H66" stroke="#4a3418" stroke-width="3"/>
  ${[8, 20, 32, 44, 56].map((d) => `<path d="M${d} 0l16-17M${d} 0l16 17" stroke="#2f5b2a" stroke-width="6" stroke-linecap="round"/>`).join('')}
</g>`;

const word = (text, y, size, width, fill) => `
  <text x="220" y="${y + 6}" font-size="${size}" textLength="${width}" lengthAdjust="spacingAndGlyphs" fill="#2a170a" stroke="#2a170a" stroke-width="13">${text}</text>
  <text x="220" y="${y}" font-size="${size}" textLength="${width}" lengthAdjust="spacingAndGlyphs" fill="url(#${fill})" stroke="#3a2010" stroke-width="9">${text}</text>`;

/** @returns {string} the logo as inline SVG */
export const logoSvg = () => `<svg class="logo" viewBox="0 0 440 232" role="img" aria-label="Wild Waters">
  <defs>
    <linearGradient id="lg-gold" x1="0" y1="0" x2="0" y2="1"><stop offset=".15" stop-color="#fff2c4"/><stop offset=".9" stop-color="#e3a743"/></linearGradient>
    <linearGradient id="lg-teal" x1="0" y1="0" x2="0" y2="1"><stop offset=".15" stop-color="#bdf4ee"/><stop offset=".9" stop-color="#1e8c9c"/></linearGradient>
  </defs>
  <path d="M254 46Q300 -8 370 22Q396 36 396 62" fill="none" stroke="#6b4520" stroke-width="5" stroke-linecap="round"/>
  <path d="M396 62V168q0 14-12 12t-8-12" fill="none" stroke="#d8d8d0" stroke-width="2"/>
  ${sprig(72, 66, 190)}${sprig(368, 56, -12)}${sprig(68, 150, 165)}${sprig(372, 148, 18)}
  <path d="M74 40Q146 20 220 30Q300 18 370 40Q392 70 374 100Q404 116 392 164Q380 194 336 190L104 190Q56 194 48 164Q38 122 68 102Q50 72 74 40Z" fill="#7a4a22" stroke="#3a2010" stroke-width="6"/>
  <path d="M70 72Q220 60 372 74M62 112Q220 102 382 114M58 150Q220 162 386 148" fill="none" stroke="#5d3617" stroke-width="3" opacity=".8"/>
  <g font-family="Rye, Georgia, serif" text-anchor="middle" stroke-linejoin="round" paint-order="stroke">
    ${word('WILD', 100, 76, 226, 'lg-gold')}
    ${word('WATERS', 170, 76, 320, 'lg-teal')}
  </g>
  <path d="M52 84q18-24 44-16q-14 2-16 12q14-6 24 2q-28-4-52 2Z" fill="#8fe0f0" stroke="#1e7c96" stroke-width="2"/>
  <g transform="translate(330 84) rotate(-8)" stroke="#2a3a30" stroke-width="2">
    <path d="M0 14L-14 2V28Z" fill="#c9a24a"/><path d="M-4 15Q22 -8 62 14Q24 38 -4 15Z" fill="#9fc4b4"/>
    <path d="M2 19Q28 34 58 16" fill="none" stroke="#f4ead2" stroke-width="5"/><circle cx="49" cy="11" r="3" fill="#14110e"/>
  </g>
  <path d="M84 190H356L348 204L356 220H84L92 204Z" fill="#f3e6cb" stroke="#6b4520" stroke-width="3"/>
  <text x="220" y="211" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="600" font-size="16" textLength="232" lengthAdjust="spacingAndGlyphs" fill="#4a2c14">${STR.subtitle}</text>
</svg>`;
