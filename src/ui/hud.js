// In-game HUD: place and compass, minimap, coin balance. Display only.
import { STR } from './strings.js';
import { coinSvg } from './coin.js';
import { makeMinimap } from './minimap.js';
import { bearing, compassPoint } from './geo.js';

const symbols = {
  clear:'<circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  night:'<path fill="currentColor" d="M10 2a10 10 0 1 0 12 12A10 10 0 0 1 10 2Z"/>',
  cloudy:'<path fill="currentColor" d="M6 18a5 5 0 0 1 0-10 7 7 0 0 1 13 2 4 4 0 1 1-1 8Z"/>',
  rain:'<path d="M6 17l-2 4m8-4-2 4m8-4-2 4"/>',
  storm:'<path d="M13 15l-3 4h4l-3 4"/>',
};

/** Local time at the lake, wrapped at midnight. */
export function lakeTime(hour) {
  const minutes = Math.floor(hour*60) % 1440;
  return [Math.floor(minutes/60),minutes%60].map(n => String(n).padStart(2,'0')).join(':');
}

/**
 * @param {HTMLElement} root the #ui layer
 * @param {{heightAt:(x:number,z:number)=>number}} terrain
 * @param {{village?:object}} map src/data/menu.json minimap, plus the village position
 */
export function makeHud(root, terrain, map) {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `<div class="forecast"><svg viewBox="0 0 24 24" aria-hidden="true"></svg><time></time><span></span></div>
    <div class="money" title="${STR.coins}">${coinSvg()}<b></b></div>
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
  const clock=q('time'), icon=q('.forecast svg'), label=q('.forecast span');
  let coins = null, condition, minute;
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
    /** @param {{pos:{x,z}, yaw:number, cameraYaw:number, hour:number, night:boolean, weather:string, coins:number, region:string, spot:object|null}} s */
    update(s) {
      if (minute !== Math.floor(s.hour*60)) {
        minute=Math.floor(s.hour*60);
        set(clock,lakeTime(s.hour));
      }
      const sky=s.night && s.weather==='clear' ? 'night' : s.weather;
      if (sky !== condition) {
        condition=sky;
        const cloud=sky==='rain'||sky==='storm' ? `<g transform="translate(2 -2) scale(.84)">${symbols.cloudy}</g>` : '';
        icon.innerHTML=cloud+symbols[sky];
        set(label,STR.weather[sky]);
      }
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
