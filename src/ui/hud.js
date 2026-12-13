// In-game HUD: place and compass, minimap, coin balance. Display only.
import { STR } from './strings.js';
import { coinSvg } from './coin.js';
import { makeMinimap } from './minimap.js';
import { bearing, compassPoint } from './geo.js';

/**
 * @param {HTMLElement} root the #ui layer
 * @param {{heightAt:(x:number,z:number)=>number}} terrain
 * @param {{village?:object}} map src/data/menu.json minimap, plus the village position
 */
export function makeHud(root, terrain, map) {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `<div class="money" title="${STR.coins}">${coinSvg()}<b></b></div>
    <div class="place">
      <svg viewBox="0 0 24 24"><path d="M12 1a8 8 0 0 0-8 8c0 6 8 14 8 14s8-8 8-14a8 8 0 0 0-8-8Zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z"/></svg>
      <div class="name"><b></b><small>${STR.lake}</small></div>
      <div class="compass"><b></b><small></small></div>
    </div>
    <div class="minimap"></div>`;
  root.appendChild(el);
  const q = (s) => el.querySelector(s);
  const money = q('.money b'), moneyBox = q('.money'), title = q('.name b'), point = q('.compass b'), deg = q('.compass small');
  const minimap = makeMinimap(q('.minimap'), terrain, map, map.village);
  let coins = null;
  const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };

  return {
    /** a short banner for a newly discovered region */
    discovered(name, seconds) {
      const n = document.createElement('div');
      n.className = 'discovered';
      n.innerHTML = `<small>${STR.map.found}</small><b></b>`;
      n.querySelector('b').textContent = name;
      el.appendChild(n);
      setTimeout(() => n.remove(), seconds * 1000);
    },
    /** @param {{pos:{x,z}, yaw:number, cameraYaw:number, coins:number, region:string, spot:object|null}} s */
    update(s) {
      if (s.coins !== coins) {
        if (coins !== null) { moneyBox.classList.remove('gain'); void moneyBox.offsetWidth; moneyBox.classList.add('gain'); }
        coins = s.coins; money.textContent = coins.toLocaleString('pt-BR');
      }
      set(title, s.region.toUpperCase());
      const d = bearing(s.cameraYaw);
      set(point, compassPoint(d)); set(deg, `${d}°`);
      minimap.draw(s.pos, s.yaw, s.cameraYaw, s.spot, s.camps);
    },
  };
}
