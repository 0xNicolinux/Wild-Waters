import { greeting } from '../game/village.js';

/** A conversation supports mouse choices, numeric shortcuts and a keyboard-only exit. */
export function conversation(onClose) {
  const panel = document.createElement('dialog');
  panel.className = 'conversation';
  panel.setAttribute('aria-labelledby','speaker');
  panel.innerHTML = '<header><i class="village-face" aria-hidden="true"></i><b id="speaker"></b><small></small></header><p aria-live="polite"></p><div></div><button class="leave">Até mais · E</button>';
  document.body.appendChild(panel);
  let person, records;
  const close = () => {
    if (!panel.open) return;
    panel.close();
    person.model?.thank();
    onClose();
  };
  const line = panel.querySelector('p'), choices = panel.querySelector('div');
  function choose(index) {
    const topic = person.def.topics[index];
    if (!topic) return;
    const [,reply,challenge] = topic;
    const best = challenge && records[challenge.id];
    line.textContent = best ? challenge.reply.replace('{kg}', best.kg.toFixed(2).replace('.', ',')) : reply;
    panel.scrollTop = 0;
    Array.from(choices.children).forEach((b,i) => b.setAttribute('aria-pressed',String(index===i)));
  }
  panel.querySelector('.leave').onclick = close;
  panel.oncancel = e => { e.preventDefault(); close(); };
  return {
    get isOpen() { return panel.open; },
    open(p, sky, cfg, catches = {}) {
      records = catches;
      person=p;
      panel.querySelector('i').style.backgroundPosition = (100*p.portrait/cfg.residents.length)+'% 0';
      panel.querySelector('b').textContent = p.def.name;
      panel.querySelector('small').textContent = p.def.role;
      line.textContent = greeting(p,sky,cfg);
      p.visits++;
      choices.replaceChildren(...p.def.topics.map(([label],i) => {
        const button = document.createElement('button');
        button.textContent = (i+1)+' · '+label;
        button.onclick = () => choose(i);
        return button;
      }));
      panel.showModal();
      panel.scrollTop = 0;
    },
    key(e) {
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (['KeyE','Escape'].includes(e.code)) { e.preventDefault(); close(); }
      else if (/^[1-4]$/.test(e.key)) choose(Number(e.key)-1);
    },
    close,
  };
}
