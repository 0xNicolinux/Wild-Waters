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

function hide(node, value) {
  if (node.hidden !== value) node.hidden = value;
}

function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

const kg = (v) => (v < 1 ? `${Math.round(v * 1000)} g` : `${v.toFixed(2).replace('.', ',')} kg`);

const chestSvg = `<svg viewBox="0 0 40 34" aria-hidden="true">
  <defs><linearGradient id="cw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98a45"/><stop offset="1" stop-color="#7a4620"/></linearGradient>
  <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset="1" stop-color="#d9a02c"/></linearGradient></defs>
  <path d="M3 15Q3 3 20 3T37 15V31H3Z" fill="url(#cw)" stroke="#2f1b0c" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M3 15H37" stroke="#2f1b0c" stroke-width="2.4"/>
  <path d="M10 5Q9 15 10 31M30 5Q31 15 30 31" stroke="#e8b24a" stroke-width="3" fill="none"/>
  <path d="M10 5Q9 15 10 31M30 5Q31 15 30 31" stroke="#2f1b0c" stroke-width=".8" fill="none" opacity=".6"/>
  <rect x="16" y="12" width="8" height="10" rx="2" fill="url(#cg)" stroke="#2f1b0c" stroke-width="1.8"/>
  <circle cx="20" cy="16.5" r="1.4" fill="#2f1b0c"/><path d="M20 17.5v2.6" stroke="#2f1b0c" stroke-width="1.4"/>
  <path d="M7 9Q10 5 15 4" stroke="#fff3c8" stroke-width="2" stroke-linecap="round" fill="none" opacity=".7"/>
</svg>`;
/** the fish on the track: its body colours come from the species (CSS --fish, --belly, --fin) */
const miniFish = `<svg viewBox="0 0 48 30" aria-hidden="true">
  <path d="M10 15L1 5Q-1 15 1 25Z" fill="var(--fin)" stroke="#1c120a" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M18 5Q24 -1 31 5Z" fill="var(--fin)" stroke="#1c120a" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M16 24Q20 30 26 25Z" fill="var(--fin)" stroke="#1c120a" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M6 15Q14 1 32 3Q44 6 47 15Q44 24 32 27Q14 29 6 15Z" fill="var(--fish)" stroke="#1c120a" stroke-width="2" stroke-linejoin="round"/>
  <path d="M7 17Q16 26 32 26Q43 24 46 16Q34 22 7 17Z" fill="var(--belly)" opacity=".95"/>
  <path d="M14 7Q17 3 22 3.4" stroke="#fff" stroke-opacity=".5" stroke-width="2.2" fill="none" stroke-linecap="round"/>
  <path d="M30 6Q33 15 30 25" stroke="#1c120a" stroke-opacity=".35" stroke-width="1.6" fill="none"/>
  <circle cx="38" cy="12" r="3.6" fill="#fff" stroke="#1c120a" stroke-width="1.2"/><circle cx="39" cy="12.3" r="2.1" fill="#14110e"/><circle cx="39.7" cy="11.4" r=".7" fill="#fff"/>
</svg>`;
const hookSvg = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9 2.5v8.5a3.5 3.5 0 0 1-7 0M2 11l-1.2-2.6M2 11l2.4-1.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="2" r="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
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
  mini.innerHTML = `<h3>${STR.fishing.reel}</h3><div class="mini-tags"><strong class="weight"></strong><em class="alert"></em></div>
    <div class="mini-body">
      <div class="track"><i class="depth"></i><div class="catchbar"></div><div class="target">${miniFish}</div>
        <div class="chest" hidden><span class="ring"></span><span class="life"></span>${chestSvg}</div></div>
      <div class="meter"><div class="fill"></div><span class="cap top">${miniFish}</span><span class="cap bot">${hookSvg}</span></div>
    </div>
    <div class="mini-toast" hidden></div>
    <p>${MOUSE}${STR.fishing.hold}</p>`;
  const [catchBar, target, chest, meterFill] = ['.catchbar', '.target', '.chest', '.meter .fill'].map((s) => mini.querySelector(s));
  const life = chest.querySelector('.life'), toast = mini.querySelector('.mini-toast');
  // Restart short effects without a forced layout between class changes.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let toastUntil = 0, toastAnimation, jolt;
  /** a short message on the panel (chest found, grabbed or lost) */
  const say = (text, kind) => {
    toast.textContent = text; toast.dataset.kind = kind; toast.hidden = false;
    toastAnimation?.cancel();
    if (!reduced.matches) toastAnimation = toast.animate([
      { opacity: 0, transform: 'translateY(12px) scale(.6)' },
      { offset: .10, opacity: 1, transform: 'scale(1.1)' },
      { offset: .16, transform: 'scale(1)' },
      { offset: .85, opacity: 1, transform: 'translateY(0)' },
      { opacity: 0, transform: 'translateY(-14px)' },
    ], { duration: 2200, fill: 'both' });
    toastUntil = performance.now() + 2200;
  };
  const weight = mini.querySelector('.weight'), alert = mini.querySelector('.alert');
  let running = 0;
  const pct = (v) => `${(v * 100).toFixed(2)}%`;
  let shown = null, last = '', said = null, activeGame = null;
  let previousBait = null, previousCount = null;

  return {
    update(f, show, bag, events = []) {
      hide(box, !show);
      const state = f.message ? '' : f.state;
      const text = ['idle', 'waiting'].includes(state) || state === 'charging' ? STR.prompts[f.state] : '';
      setText(msg, f.message ?? '');
      if (text !== said) { said = text; prompt.innerHTML = text ? MOUSE + text : ''; }
      if (f.state !== last) { box.dataset.state = f.state; last = f.state; }
      hide(call, !show || f.state !== 'bite');
      hide(bar, f.state !== 'charging');
      if (!bar.hidden) fill.style.width = pct(f.charge);
      setText(info, f.state === 'idle' ? `${STR.fishing.level(f.level)}${f.chests ? ` · ${STR.fishing.chests(f.chests)}` : ''}` : '');

      const bait = bag && f.state === 'idle' ? bag.current : null;
      const count = bait ? bag.left : null;
      if (bait !== previousBait || count !== previousCount) {
        previousBait = bait; previousCount = count;
        baitLine.innerHTML = bait ? `<span>${STR.fishing.bait}</span><b>${bait.name}</b><u title="${STR.fishing.appeal(bait.tier)}">${'◆'.repeat(bait.tier)}${'◇'.repeat(4 - bait.tier)}</u>${count < 0 ? '' : `<i>×${count}</i>`}<kbd>Q</kbd>` : '';
      }
      hide(plate, !text && !bait);

      const g = f.state === 'minigame' ? f.game : null;
      hide(mini, !show || !g);
      if (activeGame !== g) {
        activeGame = g;
        running = toastUntil = 0;
        toast.hidden = true;
        jolt?.cancel();
        if (g) {
          const sp = f.fish.species;
          mini.style.setProperty('--fish', sp.color); mini.style.setProperty('--belly', sp.belly); mini.style.setProperty('--fin', sp.fin);
          weight.textContent = STR.fishing.weights[f.fish.weightClass] ?? '';
          mini.dataset.weight = f.fish.weightClass;
          catchBar.style.height = pct(g.barSize);
        }
      }
      if (g) {
        const on = g.covers(g.fish);
        // Both offsets use the track's content height, regardless of UI scale.
        catchBar.style.transform = `translateY(${-100 * g.bar}cqh)`;
        catchBar.classList.toggle('on', on);
        target.classList.toggle('on', on);
        target.style.transform = `translateY(${-100 * g.fish}cqh)`;
        hide(chest, !g.chest);
        if (g.chest) {
          chest.style.bottom = pct(g.chest.y);
          chest.style.setProperty('--fill', `${(g.chest.fill * 360).toFixed(1)}deg`);
          life.style.transform = `scaleX(${Math.max(0, g.chest.life / g.cfg.chest.life).toFixed(3)})`;
          chest.classList.toggle('on', g.chest.fill > 0.02);
          chest.classList.toggle('fading', g.chest.life < 1.5);
        }
        if (events.includes('chestShow')) say(STR.fishing.chestShow, 'show');
        else if (events.includes('chest')) say(STR.fishing.chestGot, 'got');
        else if (events.includes('chestLost')) say(STR.fishing.chestLost, 'lost');
        if (toastUntil && performance.now() > toastUntil) { toast.hidden = true; toastUntil = 0; }
        meterFill.style.transform = `scaleY(${g.progress})`;
        // the panel jumps when the fish runs, and goes red when it is nearly gone
        if (events.includes('run')) {
          running = performance.now() + 700;
          jolt?.cancel();
          if (!reduced.matches) jolt = mini.animate({
            translate: ['0px', '-9px 3px', '8px -3px', '-5px 1px', '3px 0px', '0px'],
          }, 350);
        }
        const danger = g.progress < 0.2 && g.time > 1;
        mini.classList.toggle('danger', danger);
        setText(alert, danger ? STR.fishing.danger : performance.now() < running ? STR.fishing.run : '');
        const level = g.progress < 0.25 ? 'low' : g.progress < 0.6 ? 'mid' : 'high';
        if (mini.dataset.level !== level) mini.dataset.level = level;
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
