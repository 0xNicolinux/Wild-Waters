// Title and pause menu over the painted backgrounds. Mouse, keyboard (arrows/WS, Enter, Esc) and gamepad
// (d-pad/stick, A, B, Start). It only asks for things through the callbacks; it never touches game state.
import { STR } from './strings.js';
import { logoSvg } from './logo.js';
import { SETTINGS } from './settings.js';
import { backgroundFor } from './geo.js';

const ICONS = {
  play: '<path d="M7 4L20 12L7 20Z"/>',
  settings: '<path d="M10 2h4l.6 3 2 .9 2.7-1.7 2.8 2.8-1.7 2.6.8 2 3.1.7v4l-3.1.6-.8 2 1.7 2.7-2.8 2.8-2.7-1.7-2 .8-.6 3h-4l-.7-3-2-.8-2.6 1.7-2.8-2.8 1.7-2.6-.9-2-3-.7v-4l3-.7.9-2-1.7-2.6 2.8-2.8 2.6 1.7 2-.9ZM12 8.5a3.5 3.5 0 1 0 .01 0Z" fill-rule="evenodd"/>',
  credits: '<circle cx="12" cy="8" r="4"/><path d="M4 21q1-8 8-8t8 8Z"/><circle cx="4" cy="10" r="2.5"/><circle cx="20" cy="10" r="2.5"/>',
  quit: '<path d="M4 2h11v5h-3V5H8v14h4v-2h3v5H4ZM13 10.5h5V7l5 5-5 5v-3.5h-5Z"/>',
  back: '<path d="M14 4L5 12l9 8v-5h6V9h-6Z"/>',
};
const button = (id, label) => `<button type="button" data-action="${id}"><svg viewBox="0 0 24 24">${ICONS[id]}</svg><span>${label}</span></button>`;

const percent = (v) => `${Math.round(v * 100)}%`;
const choiceLabel = (id, v) => `${STR[id]}: ${STR[`${id}Names`][v]}`;
const control = (id, v) => {
  const d = SETTINGS[id];
  if (d.options) return `<button type="button" class="choice" data-setting="${id}" data-value="${v}"><span>${choiceLabel(id, v)}</span></button>`;
  return `<label><span>${STR[id]}</span><input type="range" data-setting="${id}" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}"><output>${percent(v)}</output></label>`;
};

/**
 * @param {HTMLElement} root
 * @param {{bands:object[], version:string, settings:object, onPlay:()=>void, onSetting:(id:string,v:number|string)=>void}} opts
 */
export function makeMenu(root, { bands, version, settings, onPlay, onSetting }) {
  const el = document.createElement('div');
  el.className = 'menu'; el.hidden = true;
  el.innerHTML = `<div class="menu-bg"></div>
    <div class="menu-center">
      ${logoSvg()}
      <div class="page" data-page="main">${button('play', STR.play)}${button('settings', STR.settings)}${button('credits', STR.credits)}${button('quit', STR.quit)}</div>
      <div class="page panel" data-page="settings">${Object.keys(SETTINGS).map((k) => control(k, settings[k])).join('')}${button('back', STR.back)}</div>
      <div class="page panel" data-page="credits">${STR.creditsLines.map((l) => `<p>${l}</p>`).join('')}${button('back', STR.back)}</div>
      <div class="page panel" data-page="quit"><h2>${STR.goodbye}</h2><p>${STR.goodbyeNote}</p>${button('back', STR.back)}</div>
    </div>
    <div class="menu-version">v${version}</div>
    <div class="menu-tag">${STR.tagline}</div>`;
  root.appendChild(el);

  let page = 'main';
  const controls = () => [...el.querySelectorAll(`[data-page="${page}"] :is(button,input)`)];
  const show = (name, focus) => {
    page = name;
    for (const p of el.querySelectorAll('.page')) p.hidden = p.dataset.page !== name;
    (focus ?? controls()[0]).focus();
  };
  const play = () => { el.hidden = true; document.activeElement?.blur(); onPlay(); };
  const back = () => {
    if (page === 'main') return false;
    const from = page;
    show('main', el.querySelector(`[data-action="${from}"]`));
    return true;
  };
  const move = (step) => {
    const c = controls(), i = c.indexOf(document.activeElement);
    c[(i + step + c.length) % c.length].focus();
  };
  /** next (or previous) option of a choice button */
  const cycle = (b, step = 1) => {
    const id = b.dataset.setting, o = SETTINGS[id].options;
    const v = o[(o.indexOf(b.dataset.value) + step + o.length) % o.length];
    b.dataset.value = v;
    b.querySelector('span').textContent = choiceLabel(id, v);
    onSetting(id, v);
  };

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const a = b.dataset.action;
    if (b.dataset.setting) cycle(b);
    else if (a === 'play') play();
    else if (a === 'back') back();
    else show(a);
  });
  // the highlighted (gold) button follows the mouse too
  el.addEventListener('pointerover', (e) => e.target.closest('button')?.focus());
  el.addEventListener('input', (e) => {
    const id = e.target.dataset.setting, v = Number(e.target.value);
    e.target.nextElementSibling.textContent = percent(v);
    onSetting(id, v);
  });
  addEventListener('keydown', (e) => {
    if (el.hidden) return;
    const step = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1 }[e.code];
    if (step) { e.preventDefault(); move(step); }
    else if (e.code === 'Escape' && !e.repeat && !back() && el.dataset.paused) play();
  });

  let held = {};
  return {
    get isOpen() { return !el.hidden; },
    /** @param {boolean} paused true when a game is under way @param {number} hour picks the painting */
    open(paused, hour) {
      el.dataset.paused = paused ? '1' : '';
      el.querySelector('[data-action="play"] span').textContent = paused ? STR.resume : STR.play;
      el.querySelector('.menu-bg').style.backgroundImage = `url(/ui/${backgroundFor(bands, hour)}.jpg)`;
      el.hidden = false;
      show('main');
    },
    /** call every frame: gamepad navigation; Start opens the menu through `onStart` */
    pollGamepad(onStart) {
      const pad = navigator.getGamepads?.().find(Boolean);
      if (!pad) return;
      const b = (i) => !!pad.buttons[i]?.pressed, y = pad.axes[1] ?? 0, x = pad.axes[0] ?? 0;
      const now = { up: b(12) || y < -0.5, down: b(13) || y > 0.5, left: b(14) || x < -0.5, right: b(15) || x > 0.5, a: b(0), b: b(1), start: b(9) };
      const hit = (k) => now[k] && !held[k];
      if (el.hidden) { if (hit('start')) onStart(); }
      else {
        const f = document.activeElement, side = hit('left') ? -1 : hit('right') ? 1 : 0;
        if (hit('up')) move(-1);
        if (hit('down')) move(1);
        if (side && f?.type === 'range') { f[side < 0 ? 'stepDown' : 'stepUp'](); f.dispatchEvent(new Event('input', { bubbles: true })); }
        if (side && f?.classList.contains('choice')) cycle(f, side);
        if (hit('a') && f?.tagName === 'BUTTON') f.click();
        if (hit('b') && !back() && el.dataset.paused) play();
        if (hit('start') && el.dataset.paused) play();
      }
      held = now;
    },
  };
}
