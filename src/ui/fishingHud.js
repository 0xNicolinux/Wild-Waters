// Fishing HUD (pt-BR): prompts, cast power, the catch minigame and the catch card. Reads the Fishing state; never changes it.

import { STR } from './strings.js';
import { coinSvg } from './coin.js';

const MOUSE = '<svg class="mouse" viewBox="0 0 16 20" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="17" rx="6.5"/><path d="M8 1.5V8H1.5V7Q2 2 8 1.5Z" class="btn"/></svg>';

const el = (cls, parent) => {
  const d = document.createElement('div');
  d.className = cls;
  parent.appendChild(d);
  return d;
};

/** a side view of the species, drawn from its colours */
const fishSvg = (s) => `<svg viewBox="0 0 200 100" width="240" height="120" aria-hidden="true">
  <path d="M38 50 L8 22 Q22 50 8 78 Z M82 30 Q108 2 132 30 Z M98 70 L90 90 L120 72 Z" fill="${s.fin}"/>
  <path d="M30 50 Q80 8 150 30 Q182 42 192 52 Q176 70 140 76 Q80 90 30 50 Z" fill="${s.color}"/>
  <path d="M30 50 Q90 62 192 52 Q176 70 140 76 Q80 90 30 50 Z" fill="${s.belly}"/>
  <path d="M146 34 Q134 52 146 72" fill="none" stroke="#0004" stroke-width="3"/>
  <circle cx="166" cy="46" r="6" fill="#fff"/><circle cx="168" cy="46" r="3.5" fill="#14110e"/>
</svg>`;

const kg = (v) => (v < 1 ? `${Math.round(v * 1000)} g` : `${v.toFixed(2).replace('.', ',')} kg`);

const chestSvg = `<svg viewBox="0 0 24 20" width="26" height="22" aria-hidden="true"><path d="M2 8Q2 2 12 2T22 8V18H2Z" fill="#8a5a2b" stroke="#3a2618" stroke-width="2"/><path d="M2 9H22" stroke="#e0b64a" stroke-width="3"/><rect x="10" y="8" width="4" height="5" fill="#f4d675"/></svg>`;
const miniFish = `<svg viewBox="0 0 24 16" width="30" height="20" aria-hidden="true"><path d="M7 8L1 2V14Z M5 8Q12 -1 23 8Q12 17 5 8Z" fill="#e8823c" stroke="#3a2618" stroke-width="1.5"/><circle cx="18" cy="7" r="1.6" fill="#14110e"/></svg>`;
const QUALITY_COLOR = ['#7a6a55', '#8c9aa8', '#c99a1c', '#8a46b8'];

/**
 * @param {HTMLElement} root the #ui layer
 * @param {string[]} qualities quality names, src/data/fishing.json
 * @returns {{update:(f:import('../game/fishing.js').Fishing, show:boolean)=>void}}
 */
export function makeFishingHud(root, qualities) {
  const box = el('fishing', root);
  const card = el('catch', root);
  const msg = el('fishing-msg', box);
  const prompt = el('fishing-prompt', box);
  const bar = el('bar', box), fill = el('fill', bar);
  const info = el('fishing-info', box);
  const baitLine = el('fishing-bait', box);
  const mini = el('minigame', root);
  const track = el('track', mini), catchBar = el('catchbar', track), target = el('target', track), chest = el('chest', track);
  const chestFill = el('fill', el('chest-meter', chest));
  chest.insertAdjacentHTML('beforeend', chestSvg);
  target.innerHTML = miniFish;
  const meter = el('meter', mini), meterFill = el('fill', meter);
  const pct = (v) => `${(v * 100).toFixed(2)}%`;
  let shown = null, last = '', said = null, baitSaid = null;

  return {
    update(f, show, bag, basket = 0) {
      box.hidden = !show;
      const text = f.message ? '' : STR.prompts[f.state];
      msg.textContent = f.message;
      if (text !== said) { said = text; prompt.innerHTML = text ? MOUSE + text : ''; }
      if (f.state !== last) { box.dataset.state = f.state; last = f.state; }
      bar.hidden = f.state !== 'charging';
      if (!bar.hidden) fill.style.width = pct(f.charge);
      info.textContent = f.state === 'idle' ? `Pesca nível ${f.level}${basket ? ` · cesto: ${basket}` : ''}${f.chests ? ` · baús guardados: ${f.chests}` : ''}` : '';

      const bait = bag && f.state === 'idle' ? `Isca: <b>${bag.current.name}</b>${bag.left < 0 ? '' : ` ×${bag.left}`} <kbd>Q</kbd>` : '';
      if (bait !== baitSaid) { baitSaid = bait; baitLine.innerHTML = bait; baitLine.hidden = !bait; }

      const g = f.state === 'minigame' ? f.game : null;
      mini.hidden = !g;
      if (g) {
        catchBar.style.bottom = pct(g.bar); catchBar.style.height = pct(g.barSize);
        catchBar.classList.toggle('on', g.covers(g.fish));
        target.style.bottom = pct(g.fish);
        chest.hidden = !g.chest;
        if (g.chest) { chest.style.bottom = pct(g.chest.y); chestFill.style.width = pct(g.chest.fill); }
        meterFill.style.height = pct(g.progress);
        meterFill.style.background = g.progress < 0.25 ? '#b8321f' : g.progress < 0.6 ? 'var(--accent)' : 'var(--leaf)';
      }

      const fish = f.state === 'caught' ? f.fish : null;
      if (fish === shown) return;
      shown = fish;
      card.classList.toggle('open', !!fish);
      if (fish) {
        const s = fish.species;
        const notes = [fish.perfect && 'Perfeito!', fish.first && 'Primeira pesca', fish.chest && 'Baú guardado', fish.levelUp && `Nível de pesca ${fish.levelUp}!`].filter(Boolean);
        card.innerHTML = `<small>${s.rarity}</small><h2>${s.name}</h2>${fishSvg(s)}
          <p><b>${kg(fish.kg)}</b> · <b>${Math.round(fish.cm)} cm</b></p>
          <p class="quality" style="color:${QUALITY_COLOR[fish.quality]}">★ ${qualities[fish.quality]}</p>
          ${fish.value ? `<p class="value">${coinSvg()} ${fish.value.toLocaleString('pt-BR')} <small>no cesto</small></p>` : ''}
          ${notes.map((n) => `<em>${n}</em>`).join('')}<span>Clique para continuar</span>`;
      }
    },
  };
}
