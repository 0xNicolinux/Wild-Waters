// Fishing HUD (pt-BR): the tackle plate (bait, level, what to do), cast power, the bite call, the catch minigame
// and the catch card. Reads the Fishing state; never changes it.

import { STR } from './strings.js';
import { coinSvg } from './coin.js';

const MOUSE = '<svg class="mouse" viewBox="0 0 16 20" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="17" rx="6.5"/><path d="M8 1.5V8H1.5V7Q2 2 8 1.5Z" class="btn"/></svg>';

const el = (cls, parent) => {
  const d = document.createElement('div');
  d.className = cls;
  parent.appendChild(d);
  return d;
};

const kg = (v) => (v < 1 ? `${Math.round(v * 1000)} g` : `${v.toFixed(2).replace('.', ',')} kg`);

const chestSvg = `<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M2 8Q2 2 12 2T22 8V18H2Z" fill="#8a5a2b" stroke="#3a2618" stroke-width="2"/><path d="M2 9H22" stroke="#e0b64a" stroke-width="3"/><rect x="10" y="8" width="4" height="5" fill="#f4d675"/></svg>`;
const miniFish = `<svg viewBox="0 0 24 16" aria-hidden="true"><path d="M7 8L1 2V14Z M5 8Q12 -1 23 8Q12 17 5 8Z" fill="#f29a45" stroke="#3a2618" stroke-width="1.3"/><circle cx="18" cy="7" r="1.6" fill="#14110e"/></svg>`;
/** by rarity (src/data/fishing.json): the colour of the card's ribbon */
const RARITY_COLOR = { Comum: '#5d7a35', Incomum: '#2f6f8f', Raro: '#7a46a8', 'Lendário': '#b8741a' };
const stars = (n, of) => Array.from({ length: of }, (_, i) => `<i class="${i <= n ? 'on' : ''}" style="--i:${i}">★</i>`).join('');

/**
 * @param {HTMLElement} root the #ui layer
 * @param {string[]} qualities quality names, src/data/fishing.json
 * @param {(id:string)=>string} portrait a picture of the species (render/fishPortrait.js)
 * @returns {{update:(f:import('../game/fishing.js').Fishing, show:boolean)=>void}}
 */
export function makeFishingHud(root, qualities, portrait) {
  const box = el('fishing', root);
  const card = el('catch', root);
  const call = el('fishing-call', root);
  call.innerHTML = `<b>${STR.fishing.bite}</b><span>${MOUSE}${STR.fishing.biteNow}</span>`;
  const msg = el('fishing-msg', box);
  const bar = el('cast', box);
  bar.innerHTML = `<small>${STR.fishing.power}</small><div class="cast-track"><div class="cast-fill"></div></div>`;
  const fill = bar.querySelector('.cast-fill');
  const plate = el('tackle', box);
  const baitLine = el('tackle-bait', plate), prompt = el('tackle-prompt', plate), info = el('tackle-level', plate);
  const mini = el('minigame', root);
  mini.innerHTML = `<h3>${STR.fishing.reel}</h3><strong class="weight"></strong><em class="alert"></em>
    <div class="mini-body">
      <div class="track"><div class="catchbar"></div><div class="target">${miniFish}</div><div class="chest"><div class="chest-meter"><div class="fill"></div></div>${chestSvg}</div></div>
      <div class="meter"><div class="fill"></div></div>
    </div>
    <p>${MOUSE}${STR.fishing.hold}</p>`;
  const [catchBar, target, chest, meterFill] = ['.catchbar', '.target', '.chest', '.meter .fill'].map((s) => mini.querySelector(s));
  const chestFill = chest.querySelector('.fill');
  const weight = mini.querySelector('.weight'), alert = mini.querySelector('.alert');
  let running = 0;
  const pct = (v) => `${(v * 100).toFixed(2)}%`;
  let shown = null, last = '', said = null, baitSaid = null;

  return {
    update(f, show, bag, events = []) {
      box.hidden = !show;
      const state = f.message ? '' : f.state;
      const text = ['idle', 'waiting'].includes(state) || state === 'charging' ? STR.prompts[f.state] : '';
      msg.textContent = f.message;
      if (text !== said) { said = text; prompt.innerHTML = text ? MOUSE + text : ''; }
      if (f.state !== last) { box.dataset.state = f.state; last = f.state; }
      call.hidden = !show || f.state !== 'bite';
      bar.hidden = f.state !== 'charging';
      if (!bar.hidden) fill.style.width = pct(f.charge);
      info.textContent = f.state === 'idle' ? `${STR.fishing.level(f.level)}${f.chests ? ` · ${STR.fishing.chests(f.chests)}` : ''}` : '';

      const bait = bag && f.state === 'idle' ? `<span>${STR.fishing.bait}</span><b>${bag.current.name}</b><u title="${STR.fishing.appeal(bag.current.tier)}">${'◆'.repeat(bag.current.tier)}${'◇'.repeat(4 - bag.current.tier)}</u>${bag.left < 0 ? '' : `<i>×${bag.left}</i>`}<kbd>Q</kbd>` : '';
      if (bait !== baitSaid) { baitSaid = bait; baitLine.innerHTML = bait; }
      plate.hidden = !text && !bait;

      const g = f.state === 'minigame' ? f.game : null;
      mini.hidden = !show || !g;
      if (g) {
        const on = g.covers(g.fish);
        catchBar.style.bottom = pct(g.bar); catchBar.style.height = pct(g.barSize);
        catchBar.classList.toggle('on', on);
        target.classList.toggle('on', on);
        target.style.bottom = pct(g.fish);
        chest.hidden = !g.chest;
        if (g.chest) { chest.style.bottom = pct(g.chest.y); chestFill.style.width = pct(g.chest.fill); }
        meterFill.style.height = pct(g.progress);
        // the panel jumps when the fish runs, and goes red when it is nearly gone
        if (events.includes('run')) { mini.classList.remove('jolt'); void mini.offsetWidth; mini.classList.add('jolt'); running = performance.now() + 700; }
        const danger = g.progress < 0.2 && g.time > 1;
        mini.classList.toggle('danger', danger);
        alert.textContent = danger ? STR.fishing.danger : performance.now() < running ? STR.fishing.run : '';
        weight.textContent = STR.fishing.weights[f.fish.weightClass] ?? '';
        mini.dataset.weight = f.fish.weightClass;
        meterFill.style.background = g.progress < 0.25 ? '#c4432c' : g.progress < 0.6 ? '#e59a2c' : '#6f9e2f';
      }

      const fish = f.state === 'caught' ? f.fish : null;
      if (fish === shown) return;
      shown = fish;
      card.classList.toggle('open', !!fish);
      card.classList.toggle('trophy', fish?.quality === qualities.length - 1);
      if (fish) {
        const s = fish.species, C = STR.fishing;
        const notes = [fish.perfect && C.perfect, fish.first && C.first, fish.chest && C.chest, fish.levelUp && C.levelUp(fish.levelUp)].filter(Boolean);
        card.style.setProperty('--rarity', RARITY_COLOR[s.rarity] ?? RARITY_COLOR.Comum);
        card.innerHTML = `<small class="ribbon">${s.rarity}</small><h2>${s.name}</h2><div class="portrait"><img src="${portrait(s.id)}" alt=""></div>
          <p class="quality">${stars(fish.quality, qualities.length)}<span>${qualities[fish.quality]}</span></p>
          <dl><div><dt>${C.weight}</dt><dd>${kg(fish.kg)}</dd></div><div><dt>${C.length}</dt><dd>${Math.round(fish.cm)} cm</dd></div></dl>
          ${fish.value ? `<p class="value">${coinSvg()} ${fish.value.toLocaleString('pt-BR')} <small>${fish.released ? C.released : C.kept}</small></p>` : ''}
          ${notes.map((n) => `<em>${n}</em>`).join('')}<footer>${MOUSE}${C.next}</footer>`;
      }
    },
  };
}
