// Fishing HUD (pt-BR): prompts, cast power, line tension and the catch card. Reads the Fishing state; never changes it.

const PROMPTS = {
  idle: 'Segure o botão esquerdo para lançar',
  charging: 'Solte para lançar',
  flying: '',
  waiting: 'Aguarde a fisgada · clique para recolher',
  bite: 'FISGOU! Clique!',
  fighting: 'Segure para recolher · solte quando o peixe puxar',
  caught: '',
};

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

/**
 * @param {HTMLElement} root the #ui layer
 * @returns {{update:(f:import('../game/fishing.js').Fishing, show:boolean)=>void}}
 */
export function makeFishingHud(root) {
  const box = el('fishing', root);
  const card = el('catch', root);
  const msg = el('fishing-msg', box);
  const prompt = el('fishing-prompt', box);
  const bar = el('bar', box), fill = el('fill', bar);
  const info = el('fishing-info', box);
  let shown = null, last = '';

  return {
    update(f, show) {
      box.hidden = !show;
      const text = f.message || PROMPTS[f.state];
      msg.textContent = f.message;
      prompt.textContent = f.message ? '' : text;
      if (f.state !== last) { box.dataset.state = f.state; last = f.state; }
      const fighting = f.state === 'fighting';
      bar.hidden = !(fighting || f.state === 'charging');
      if (!bar.hidden) {
        const v = fighting ? f.tension : f.charge;
        fill.style.width = `${Math.min(100, v * 100)}%`;
        fill.style.background = !fighting ? 'var(--leaf)' : v > 0.82 || v < 0.15 ? '#b8321f' : v > 0.65 ? 'var(--accent)' : 'var(--leaf)';
      }
      info.textContent = fighting ? `Linha: ${f.distance.toFixed(1).replace('.', ',')} m${f.pulling ? ' · o peixe está puxando!' : ''}` : '';

      const fish = f.state === 'caught' ? f.fish : null;
      if (fish === shown) return;
      shown = fish;
      card.classList.toggle('open', !!fish);
      if (fish) {
        const s = fish.species;
        card.innerHTML = `<small>${s.rarity}</small><h2>${s.name}</h2>${fishSvg(s)}
          <p><b>${kg(fish.kg)}</b> · <b>${Math.round(fish.cm)} cm</b></p><span>Clique para continuar</span>`;
      }
    },
  };
}
