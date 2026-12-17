// Title and pause menu: the title over the live lake, the pause over the frozen frame. Mouse, keyboard (arrows/WS, Enter, Esc) and gamepad
// (d-pad/stick, A, B, Start). It only asks for things through the callbacks; it never touches game state.
import { STR } from './strings.js';
import { logoSvg } from './logo.js';
import { SETTINGS, TABS } from './settings.js';

const ICONS = {
  play: '<path d="M7 4L20 12L7 20Z"/>',
  settings: '<path d="M10 2h4l.6 3 2 .9 2.7-1.7 2.8 2.8-1.7 2.6.8 2 3.1.7v4l-3.1.6-.8 2 1.7 2.7-2.8 2.8-2.7-1.7-2 .8-.6 3h-4l-.7-3-2-.8-2.6 1.7-2.8-2.8 1.7-2.6-.9-2-3-.7v-4l3-.7.9-2-1.7-2.6 2.8-2.8 2.6 1.7 2-.9ZM12 8.5a3.5 3.5 0 1 0 .01 0Z" fill-rule="evenodd"/>',
  credits: '<circle cx="12" cy="8" r="4"/><path d="M4 21q1-8 8-8t8 8Z"/><circle cx="4" cy="10" r="2.5"/><circle cx="20" cy="10" r="2.5"/>',
  newGame: '<path d="M12 4a8 8 0 1 0 8 8h-3a5 5 0 1 1-5-5v3.500L18 5.500 12 1Z"/>',
  diary: '<path d="M4 3h7q1 0 1 1v17q-1-2-4-2H4ZM20 3h-7q-1 0-1 1v17q1-2 4-2h4Z"/>',
  howto: '<path d="M12 2a10 10 0 1 0 .01 0ZM8.500 9a3.500 3.500 0 1 1 5 3.200q-.5.300-.5 1.300h-2q0-2.300 1.500-3a1.500 1.500 0 1 0-2-1.500ZM10.700 15.500h2.600v2.600h-2.600Z" fill-rule="evenodd"/>',
  back: '<path d="M14 4L5 12l9 8v-5h6V9h-6Z"/>',
};
const button = (id, label) => `<button type="button" data-action="${id}"><svg viewBox="0 0 24 24">${ICONS[id]}</svg><span>${label}</span></button>`;

const written = (id, v) => (SETTINGS[id].unit ? `${v}${SETTINGS[id].unit}` : `${Math.round(v * 100)}%`);
const choiceLabel = (id, v) => `${STR[id]}: ${STR[`${id}Names`][v]}`;
const control = (id, v) => {
  const d = SETTINGS[id];
  if (d.options) return `<button type="button" class="choice" data-setting="${id}" data-value="${v}"><span>${choiceLabel(id, v)}</span></button>`;
  return `<label><span>${STR[id]}</span><input type="range" data-setting="${id}" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}"><output>${written(id, v)}</output></label>`;
};
const fishCard = (f) => {
  const where = `${STR.diaryWhen[f.when]}${f.region ? `, ${STR.diaryOnly(f.region)}` : ''}`;
  const best = f.record ? `${f.record.kg.toFixed(2).replace('.', ',')} kg · ${Math.round(f.record.cm)} cm · ${STR.diaryTimes(f.record.n)}` : STR.diaryNoRecord;
  return `<li class="${f.caught ? '' : 'unknown'}"><img src="${f.picture}" alt=""><b>${f.caught ? f.name : STR.diaryUnknown}</b><small>${f.rarity} · ${where}</small><small>${f.caught ? best : ''}</small></li>`;
};
const howto = () => `<h2>${STR.howto}</h2><div class="howto">${STR.howtoGroups.map(([name, rows]) =>
  `<section><h3>${name}</h3><dl>${rows.map(([k, what]) => `<dt>${k}</dt><dd>${what}</dd>`).join('')}</dl></section>`).join('')}</div><p><small>${STR.padNote}</small></p>`;

/**
 * Enters or leaves full screen. Never throws: a refusal, or a browser without the API (iPhone Safari), changes nothing.
 * @param {Document} doc
 * @returns {Promise<void>}
 */
export function toggleFullscreen(doc) {
  // called at once, inside the click, so the browser still counts it as the player's gesture
  const asked = doc.fullscreenElement ? doc.exitFullscreen?.() : doc.documentElement.requestFullscreen?.();
  return Promise.resolve(asked).then(() => {}, () => {});
}

/**
 * @param {HTMLElement} root
 * @param {{version:string, settings:object, onPlay:()=>void, onSetting:(id:string,v:number|string)=>void,
 *   hasSave:()=>boolean, onNewGame:()=>void, diary:()=>object[]}} opts diary: one entry per species
 */
export function makeMenu(root, { version, settings, onPlay, onSetting, hasSave, onNewGame, diary }) {
  const el = document.createElement('div');
  el.setAttribute('role','dialog');
  el.setAttribute('aria-label','Wild Waters');
  el.className = 'menu'; el.hidden = true;
  const tabs = TABS.map((t) => `<button type="button" role="tab" data-tab="${t}">${STR.tabs[t]}</button>`).join('');
  const bodies = TABS.map((t) => `<div class="tab-body" data-body="${t}">${Object.keys(SETTINGS).filter((k) => SETTINGS[k].tab === t).map((k) => control(k, settings[k])).join('')}${
    t === 'graphics' ? `<button type="button" class="full" data-action="fullscreen">${STR.fullscreen}</button>` : ''}</div>`).join('');
  el.innerHTML = `<div class="menu-bg"></div>
    <div class="menu-center">
      ${logoSvg()}
      <div class="pause-title">${STR.paused}</div>
      <div class="page" data-page="main">${button('play', STR.play)}${button('newGame', STR.newGame)}${button('diary', STR.diary)}${button('howto', STR.howto)}${button('settings', STR.settings)}${button('credits', STR.credits)}</div>
      <div class="page panel" data-page="settings"><h2>${STR.settings}</h2><div class="tabs" role="tablist">${tabs}</div>${bodies}${button('back', STR.back)}</div>
      <div class="page panel wide" data-page="diary"><h2>${STR.diary}</h2><p class="count" aria-live="polite"></p><progress class="collection" aria-label="${STR.diary}"></progress>
        <div class="tabs">${Object.entries(STR.filters).map(([id,name]) => `<button data-filter="${id}">${name}</button>`).join('')}</div>
        <ul class="diary" tabindex="0" aria-label="${STR.diary}"></ul><p class="empty"></p>${button('back', STR.back)}</div>
      <div class="page panel wide" data-page="howto">${howto()}${button('back', STR.back)}</div>
      <div class="page panel" data-page="credits">${STR.creditsLines.map((l) => `<p>${l}</p>`).join('')}${button('back', STR.back)}</div>
      <div class="page panel" data-page="newGame"><h2>${STR.confirmNew}</h2><p>${STR.confirmNewNote}</p><button type="button" class="full" data-action="back">${STR.confirmNo}</button><button type="button" class="full" data-action="erase">${STR.confirmYes}</button></div>
    </div>
    <div class="menu-version">v${version}</div>
    <div class="menu-tag" aria-hidden="true">
      <svg viewBox="0 0 160 54" fill="currentColor">
        <circle cx="81" cy="23" r="16" fill="#ffca65"/>
        <path d="M0 40Q24 38 47 28L77 39 103 29 160 40ZM24 37l9-14h-5L39 6l10 17h-5l9 14ZM48 36l7-11h-4l8-13 9 13h-4l7 11ZM96 36l10-15h-5L114 1l12 20h-6l10 15ZM123 38l7-10h-4l9-12 8 12h-4l7 10Z"/>
        <path d="M32 45h60m6 0h25m-66 5h48" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>${STR.lake}</div>
    <div class="menu-keys">${STR.menuKeys}</div>`;
  root.appendChild(el);

  let page = 'main', entries = [];
  function filterDiary(id) {
    for (const b of el.querySelectorAll('[data-filter]')) b.setAttribute('aria-pressed', b.dataset.filter === id);
    const list = el.querySelector('.diary');
    const fish = entries.filter(f => id === 'all' || Boolean(f.caught) === (id === 'caught'));
    list.innerHTML = fish.map(fishCard).join('');
    list.scrollTop = 0;
    list.hidden = !fish.length;
    el.querySelector('.empty').textContent = fish.length ? '' : id === 'missing' ? STR.fullDiary : STR.emptyDiary;
  }
  const controls = () => [...el.querySelectorAll(`[data-page="${page}"] :is(button,input)`)].filter((c) => !c.closest('[hidden]'));
  const tab = (name) => {
    for (const b of el.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === name);
    for (const d of el.querySelectorAll('[data-body]')) d.hidden = d.dataset.body !== name;
  };
  tab(TABS[0]);
  const show = (name, focus) => {
    page = el.dataset.view = name;
    for (const p of el.querySelectorAll('.page')) p.hidden = p.dataset.page !== name;
    el.querySelector(`[data-page="${name}"]`).scrollTop = 0;
    if (name === 'diary') {
      const fish = entries = diary();
      el.querySelector('.count').textContent = STR.diaryCount(fish.filter((f) => f.caught).length, fish.length);
      const meter = el.querySelector('.collection');
      meter.max = fish.length || 1;
      meter.value = fish.filter(f => f.caught).length;
      filterDiary('all');
    }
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
    if (b.dataset.filter) filterDiary(b.dataset.filter);
    else if (b.dataset.setting) cycle(b);
    else if (b.dataset.tab) tab(b.dataset.tab);
    else if (a === 'fullscreen') toggleFullscreen(document);
    else if (a === 'erase') onNewGame();
    else if (a === 'play') play();
    else if (a === 'back') back();
    else show(a);
  });
  // the highlighted (gold) button follows the mouse too
  el.addEventListener('pointerover', (e) => e.target.closest('button')?.focus());
  el.addEventListener('input', (e) => {
    const id = e.target.dataset.setting, v = Number(e.target.value);
    e.target.nextElementSibling.textContent = written(id, v);
    onSetting(id, v);
  });
  addEventListener('keydown', (e) => {
    if (el.hidden) return;
    const active = document.activeElement;
    if (e.code === 'Tab') {
      const focusable = [...el.querySelectorAll('button,input,[tabindex="0"]')].filter(c => !c.closest('[hidden]'));
      const index = focusable.indexOf(active);
      e.preventDefault();
      focusable[(index + (e.shiftKey ? -1 : 1) + focusable.length) % focusable.length].focus();
      return;
    }
    const side = e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowRight' ? 1 : 0;
    if (side && active?.dataset?.setting && active.type !== 'range') {
      e.preventDefault(); cycle(active,side); return;
    }
    if (side && active?.closest('.tabs')) {
      e.preventDefault();
      const buttons = [...active.parentNode.children];
      const next = buttons[(buttons.indexOf(active)+side+buttons.length)%buttons.length];
      next.focus(); next.click(); return;
    }
    if (page === 'diary' && ['PageDown','PageUp','ArrowUp','ArrowDown'].includes(e.code)) {
      const list = el.querySelector('.diary');
      if (!list.hidden && (active === list || e.code.startsWith('Page'))) {
        e.preventDefault(); list.scrollTop += (e.code.endsWith('Up') ? -1 : 1)*list.clientHeight*.8; return;
      }
    }
    const step = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1 }[e.code];
    if (step) { e.preventDefault(); move(step); }
    else if (e.code === 'Escape' && !e.repeat && !back() && el.dataset.paused) play();
  });

  let held = {};
  return {
    get isOpen() { return !el.hidden; },
    /** @param {boolean} paused true when a game is under way */
    open(paused) {
      el.dataset.paused = paused ? '1' : '';
      const saved = hasSave();
      el.querySelector('[data-action="play"] span').textContent = paused || saved ? STR.resume : STR.play;
      el.querySelector('[data-action="newGame"]').hidden = !(paused || saved);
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
        if (page === 'diary' && side) {
          const list=el.querySelector('.diary');
          list.scrollTop += side*list.clientHeight*.8;
        }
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
