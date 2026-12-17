// The village stall: sell the basket, buy bait, buy and pick rods. Display and clicks; rules in game/progress.js.
import { STR } from './strings.js';
import { coinSvg } from './coin.js';

const num = (v) => v.toLocaleString('pt-BR');
const kg = (v) => (v < 1 ? `${Math.round(v * 1000)} g` : `${v.toFixed(2).replace('.', ',')} kg`);

/**
 * @param {HTMLElement} root
 * @param {{progress:import('../game/progress.js').Progress, wallet:{coins:number}, species:object[], qualities:string[], vehicles:object[], upgrades:object[], onClose:()=>void, onTrade?:()=>void}} o
 */
export function makeMarket(root, { progress, wallet, species, qualities, vehicles, upgrades, onClose, onTrade }) {
  const S = STR.market;
  const el = document.createElement('div');
  el.className = 'market';
  el.setAttribute('role','dialog');
  el.setAttribute('aria-modal','true');
  el.setAttribute('aria-label',S.title); el.hidden = true;
  root.appendChild(el);
  const name = (id) => species.find((s) => s.id === id)?.name ?? id;
  const button = (action, id, label, on = true) => `<button type="button" data-do="${action}" data-id="${id}"${on ? '' : ' disabled'}>${label}</button>`;
  const price = (v) => `${coinSvg()} ${num(v)}`;

  let tab = 'sell', message = '';
  const welcome = {
    sell: 'Posso pesar um peixe ou levar o lote inteiro.',
    fish: 'Nícolas sempre levava duas iscas. “Uma pra minha ideia e outra pra ideia do peixe.” Use Q pra trocar.',
    rides: 'Os veículos ficam aqui perto. O bote espera no píer.',
    camp: 'Escolha uma melhoria para todos os seus acampamentos.',
  };

  function draw() {
    const fish = progress.basket.map((f, i) => `<li><span><b>${name(f.id)}</b><small>${kg(f.kg)} · ${Math.round(f.cm)} cm · ${qualities[f.quality]}</small></span>
      ${button('sell', i, price(f.value))}</li>`).join('');
    const baits = progress.shop.baits.map((b) => {
      const def = progress.bag.list.find((d) => d.id === b.id), owned = b.once && progress.bag.has(b.id);
      const room = progress.inv.roomFor(b.id);
      const have = owned ? '' : !room ? '<small class="full">Sem espaço no inventário</small>'
        : b.once ? '<small>Reutilizável</small>' : `<small>Na mochila · ${progress.bag.count(b.id)}</small>`;
      return `<li><span><b>${def.name}${b.pack > 1 ? ` ×${b.pack}` : ''}</b>${have}<small>${STR.fishing.appeal(def.tier)}</small></span>
        ${button('bait', b.id, owned ? S.owned : price(b.price), !owned && room && wallet.coins >= b.price)}</li>`;
    }).join('');
    const rods = progress.shop.rods.map((r) => {
      const owned = progress.rods.has(r.id), inHand = progress.rodId === r.id;
      return `<li><span><b>${r.name}</b><small>${r.note}</small></span>
        ${button('rod', r.id, inHand ? S.inHand : owned ? S.use : price(r.price), !inHand && (owned || wallet.coins >= r.price))}</li>`;
    }).join('');
    const b = progress.shop.boat;
    const boat = `<li><span><b>${b.name}</b><small>${b.note}</small></span>
      ${button('boat', 'boat', progress.boat ? S.owned : price(b.price), !progress.boat && wallet.coins >= b.price)}</li>`;
    const rides = vehicles.map((v) => {
      const owned = progress.vehicles.has(v.id);
      return `<li><span><b>${v.name}</b><small>${v.note}</small></span>
        ${button('vehicle', v.id, owned ? S.owned : price(v.price), !owned && wallet.coins >= v.price)}</li>`;
    }).join('');
    const gear = upgrades.map((u) => {
      const owned = progress.campUpgrades.has(u.id);
      return `<li><span><b>${u.name}</b><small>${u.note}</small></span>
        ${button('camp', u.id, owned ? S.owned : price(u.price), !owned && wallet.coins >= u.price)}</li>`;
    }).join('');
    const scroll = el.querySelector('.page')?.scrollTop ?? 0;
    const selected = document.activeElement?.dataset;
    const weight = progress.basket.reduce((n,f) => n+f.kg,0);
    const pages = {
      sell: [S.tabSell, `<section class="wide"><h3>${S.sell} <small>${progress.basket.length} · ${kg(weight)}</small></h3><ul class="fish-list">${fish || `<li class="empty">${S.empty}</li>`}</ul>
        ${button('all', '', `${S.sellAll} · ${price(progress.basketValue)}`, progress.basket.length > 0)}</section>`],
      fish: [S.tabFish, `<section><h3>${S.baits}</h3><ul>${baits}</ul></section><section><h3>${S.rods}</h3><ul>${rods}</ul></section>`],
      rides: [S.transport, `<section class="wide"><h3>${S.transport}</h3><ul>${rides}${boat}</ul></section>`],
      camp: [S.camp, `<section class="wide"><h3>${S.campNote}</h3><ul>${gear}</ul></section>`],
    };
    const tabs = Object.entries(pages).map(([id, [label]]) => `<button type="button" aria-pressed="${id === tab}" class="tab${id === tab ? ' on' : ''}" data-do="tab" data-id="${id}">${label}</button>`).join('');
    el.innerHTML = `<div class="market-box">
      <header><h2>${S.title}</h2><p aria-label="Saldo de ${num(wallet.coins)} moedas">${price(wallet.coins)}</p>${button('close', '', S.close)}</header>
      <aside><i class="village-face" aria-hidden="true"></i><div><b>${progress.shop.merchant.name}</b><span role="status">${message || welcome[tab]}</span></div></aside>
      <nav aria-label="Seções do mercado">${tabs}</nav>
      <div class="page">${pages[tab][1]}</div>
    </div>`;
    el.querySelector('.page').scrollTop = scroll;
    const next = [...el.querySelectorAll('button:enabled')].find(b => selected?.do === b.dataset.do && selected.id === b.dataset.id);
    (next ?? el.querySelector('button.on')).focus({ preventScroll:true });
  }

  const market = {
    get isOpen() { return !el.hidden; },
    open() { message=''; tab = progress.basket.length ? 'sell' : 'fish'; el.hidden = false; draw(); },
    close() { if (el.hidden) return; el.hidden = true; onClose(); },
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const { do: action, id } = b.dataset;
    if (action === 'close') return market.close();
    if (action === 'tab') {
      tab = id;
      message = '';
      draw();
      el.querySelector('.page').scrollTop = 0;
      return;
    }
    const before = wallet.coins;
    const actions = {
      camp: () => progress.buyCampUpgrade(wallet, upgrades.find(u => u.id === id)),
      sell: () => progress.sell(wallet, Number(id)),
      all: () => progress.sell(wallet),
      bait: () => progress.buyBait(wallet,id),
      rod: () => progress.takeRod(wallet,id),
      boat: () => progress.buyBoat(wallet),
      vehicle: () => progress.buyVehicle(wallet,vehicles.find(v => v.id === id)),
    };
    const label = b.closest('li')?.querySelector('b')?.textContent;
    const success = actions[action]();
    const change = wallet.coins - before;
    if (success) {
      message = change > 0 ? `${label || 'Lote'} vendido por ${num(change)} moedas.`
        : action === 'rod' ? `${label} em uso.` : `${label} · Compra feita por ${num(-change)} moedas.`;
      onTrade?.();
    } else message = 'Não consegui concluir a troca. Confira o saldo e o espaço disponível.';
    draw();
  });
  return market;
}
