// The nine squares at the bottom, the bucket window and short notices. Display and clicks; rules in game/inventory.js.
import { STR } from './strings.js';

const svg = (body) => `<svg viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
const ICONS = {
  hands: svg('<path d="M9 17V9a2 2 0 0 1 4 0v6-9a2 2 0 0 1 4 0v9-8a2 2 0 0 1 4 0v9-6a2 2 0 0 1 4 0v10c0 5-3 9-8 9s-8-3-10-8l-2-5c1-2 3-2 4 0Z" fill="#f2c9a0" stroke="#3a2618" stroke-width="1.6" stroke-linejoin="round"/>'),
  rod: svg('<path d="M5 29 27 3" stroke="#8a5a2b" stroke-width="3" stroke-linecap="round"/><path d="M27 3Q30 14 25 22" fill="none" stroke="#3a2618" stroke-width="1.2"/><circle cx="25" cy="24" r="3" fill="#c8362c"/><circle cx="10" cy="23" r="3" fill="#e0b64a" stroke="#3a2618"/>'),
  bucket: svg('<path d="M6 11h20l-3 18H9Z" fill="#8d9aa3" stroke="#3a2618" stroke-width="1.6"/><ellipse cx="16" cy="11" rx="10" ry="3" fill="#3f7f93" stroke="#3a2618" stroke-width="1.6"/><path d="M6 11C6 1 26 1 26 11" fill="none" stroke="#3a2618" stroke-width="1.6"/>'),
  minhoca: svg('<path d="M5 22c5-9 8 4 13-3s5-8 9-7" fill="none" stroke="#d9756b" stroke-width="5" stroke-linecap="round"/>'),
  grilo: svg('<ellipse cx="17" cy="17" rx="9" ry="5" fill="#6f8f3a" stroke="#3a2618" stroke-width="1.4"/><circle cx="26" cy="15" r="3.5" fill="#6f8f3a" stroke="#3a2618"/><path d="M12 20 6 27M17 21l1 6M15 14 8 8l-3 6M27 12l3-5" fill="none" stroke="#3a2618" stroke-width="1.6"/>'),
  peixinho: svg('<path d="M9 16 3 10v12Z M7 16Q17 5 29 16 17 27 7 16Z" fill="#9fc3d6" stroke="#3a2618" stroke-width="1.4"/><circle cx="23" cy="14" r="1.6" fill="#14110e"/>'),
  colher: svg('<ellipse cx="21" cy="11" rx="6" ry="8" transform="rotate(45 21 11)" fill="#cfd6da" stroke="#3a2618" stroke-width="1.4"/><path d="M17 15 6 27" stroke="#cfd6da" stroke-width="3.5" stroke-linecap="round"/>'),
};
const fishIcon = (s) => svg(`<path d="M9 16 2 9v14Z" fill="${s.fin}"/><path d="M6 16Q17 3 30 16 17 29 6 16Z" fill="${s.color}" stroke="#3a2618" stroke-width="1.2"/><path d="M8 17Q18 21 29 17 18 28 8 17Z" fill="${s.belly}"/><circle cx="24" cy="13" r="1.7" fill="#14110e"/>`);
const kg = (v = 0) => (v < 1 ? `${Math.round(v * 1000)} g` : `${v.toFixed(2).replace('.', ',')} kg`);

const div = (cls, parent) => { const d = document.createElement('div'); d.className = cls; parent.appendChild(d); return d; };

/**
 * @param {HTMLElement} hud the #ui layer  @param {HTMLElement} body where the bucket window goes
 * @param {{inv:import('../game/inventory.js').Inventory, species:object[], baits:object[], onChange:()=>void, onPlace:()=>void, onClose:()=>void}} o
 */
export function makeHotbar(hud, body, { inv, species, baits, onChange, onPlace, onClose }) {
  const S = STR.items;
  const fishOf = new Map(species.map((s) => [s.id, s])), baitOf = new Map(baits.map((b) => [b.id, b]));
  const name = (item) => (!item ? '' : item.type === 'fish' ? `${fishOf.get(item.fish.id).name} · ${kg(item.fish.kg)}`
    : item.type === 'bait' ? `${baitOf.get(item.id).name} ×${item.n}` : S[item.type]);
  const icon = (item) => (!item ? '' : item.type === 'fish' ? fishIcon(fishOf.get(item.fish.id))
    : item.type === 'bait' ? `${ICONS[item.id]}<i>${item.n}</i>` : ICONS[item.type]);

  const wrap = div('hotbar', hud), label = div('hotbar-name', wrap), bar = div('hotbar-slots', wrap);
  const action = div('hands-prompt', hud), notice = div('notice', hud);
  const panel = div('bucket-window', body);
  panel.hidden = true; action.hidden = notice.hidden = true;
  let drawn = '', noticeTimer = 0;

  const square = (item, attrs, n) => `<button type="button" class="slot"${attrs} title="${name(item)}">${n ? `<b>${n}</b>` : ''}${icon(item)}</button>`;

  function drawPanel() {
    const bucket = Array.from({ length: inv.cfg.bucketSize }, (_, k) => square(inv.bucket[k], ` data-from="${k}"`)).join('');
    const mine = inv.slots.map((item, i) => square(item, ` data-to="${i}"`, i + 1)).join('');
    panel.innerHTML = `<div class="bucket-box"><header><h2>${S.bucket}</h2>
      ${inv.holding === 'bucket' ? `<button type="button" data-do="place">${S.place}</button>` : ''}<button type="button" data-do="close">${STR.market.close}</button></header>
      <div class="grid">${bucket}</div><p>${S.bucketHelp}</p><div class="row">${mine}</div></div>`;
  }

  const api = {
    get isOpen() { return !panel.hidden; },
    open() { drawPanel(); panel.hidden = false; },
    close() { if (panel.hidden) return; panel.hidden = true; onClose(); },
    /** @param {string} text shown above the bar for a moment */
    say(text) { notice.textContent = text; notice.hidden = false; noticeTimer = 2.6; },
    /**
     * @param {number} dt
     * @param {{action:string|null, searching:number|null}} hands
     */
    update(dt, hands) {
      if (noticeTimer > 0 && (noticeTimer -= dt) <= 0) notice.hidden = true;
      const state = JSON.stringify([inv.slots, inv.selected]);
      if (state !== drawn) {
        drawn = state;
        bar.innerHTML = inv.slots.map((item, i) => square(item, i === inv.selected ? ' aria-current="true"' : '', i + 1)).join('');
        label.textContent = name(inv.held);
      }
      const text = hands.searching !== null ? S.searching[hands.action] : S.actions[hands.action] ?? '';
      action.hidden = !text;
      if (action.textContent !== text) action.textContent = text;
      action.style.setProperty('--done', `${(hands.searching ?? 0) * 100}%`);
    },
  };

  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { do: what, from, to } = b.dataset;
    if (what === 'close') return api.close();
    if (what === 'place') { api.close(); return onPlace(); }
    if (from !== undefined && !inv.fromBucket(Number(from)) && inv.bucket[from]) api.say(S.full);
    if (to !== undefined) inv.toBucket(Number(to));
    onChange();
    drawPanel();
  });
  return api;
}
