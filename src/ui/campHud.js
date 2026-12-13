// Camp prompts, the marshmallow's heat bar and short messages. Display only.
import { STR } from './strings.js';

/** @param {HTMLElement} root the #ui layer  @param {{golden:number, burnt:number}} roast */
export function makeCampHud(root, roast) {
  const el = document.createElement('div');
  el.className = 'camp-hud';
  el.innerHTML = `<div class="fishing-msg"></div>
    <div class="roast" hidden><i class="zone" style="left:${roast.golden * 100}%;width:${(roast.burnt - roast.golden) * 100}%"></i><i class="needle"></i></div>
    <div class="fishing-prompt"></div>`;
  root.appendChild(el);
  const night = document.createElement('div');
  night.className = 'sleep-fade';
  night.textContent = 'z z z';
  root.appendChild(night);
  const q = (s) => el.querySelector(s);
  const msg = q('.fishing-msg'), bar = q('.roast'), needle = q('.needle'), prompt = q('.fishing-prompt');
  let left = 0;
  night.hidden = true;
  const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  return {
    /** @param {number} a 0 awake .. 1 black */
    fade(a) { night.style.opacity = a; night.hidden = a <= 0; },
    /** a message that fades by itself */
    say(key) { msg.textContent = STR.camp[key] ?? ''; left = 3; },
    /** @param {number} dt @param {string} promptKey key of STR.camp, or '' @param {number|null} heat */
    update(dt, promptKey, heat) {
      if ((left -= dt) <= 0) msg.textContent = '';
      set(prompt, promptKey ? STR.camp[promptKey] : '');
      bar.hidden = heat === null;
      if (heat !== null) needle.style.left = `${heat * 100}%`;
    },
  };
}
