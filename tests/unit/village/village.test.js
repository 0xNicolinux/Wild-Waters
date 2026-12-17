import { expect,it,vi } from 'vitest';
import { conversation } from '../../../src/ui/conversation.js';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { heightOnGrid } from '../../../src/game/ground.js';
import { Solids } from '../../../src/game/collision.js';
import { walkable } from '../../../src/game/pier.js';
import { Village, greeting } from '../../../src/game/village.js';
import { merchant } from '../../../src/models/merchant.js';
import { atCounter, marketBuilding, marketShapes } from '../../../src/render/market.js';
import { PierIntro } from '../../../src/character/pierIntro.js';
import { styledPlayer } from '../../../src/character/styled.js';
import { loadSettings, TABS } from '../../../src/ui/settings.js';
import cfg from '../../../src/data/villagers.json';
import menu from '../../../src/data/menu.json';
import landmarks from '../../../src/data/landmarks.json';
import shop from '../../../src/data/shop.json';

const flat = {heightAt:()=>1};
const day = {rain:0,night:false};
it('ignores the old avatar setting and retains other preferences',()=>{
  const data=loadSettings({getItem:()=>JSON.stringify({character:'f',volume:.4})});
  expect(data.character).toBeUndefined();
  expect(data.volume).toBe(.4);
  expect(TABS).not.toContain('character');
});

it('uses the same styled actor on the title pier and when standing',()=>{
  const scene=new Scene(), camera=new PerspectiveCamera();
  const intro=new PierIntro({pier:landmarks.pier,cfg:menu.title}), rig=styledPlayer(scene,null);
  const step = () => { intro.update(.05,camera); rig.opening(.05,intro,intro.root); };
  step();
  intro.rise({position:new Vector3(-794,3,-240),look:intro.stood.clone()},()=>{});
  for(let i=0;i<120 && intro.active;i++) step();
  expect(intro.active).toBe(false);
  expect(scene.children).toHaveLength(1);
  expect(rig.actor.root.position.distanceTo(intro.stood)).toBeLessThan(.001);
  expect(camera.quaternion.toArray().every(Number.isFinite)).toBe(true);
});

it('keeps the counter accessible only from the front and merges the lit and unlit parts',()=>{
  const {x,z}=shop.stall;
  expect(atCounter({x:x+3,z},shop.stall)).toBe(true);
  expect(atCounter({x:x-3,z},shop.stall)).toBe(false);
  expect(marketBuilding(flat,shop.stall).children).toHaveLength(2);
});
it('walks each route on actual terrain, stops for a visitor and returns at night',()=>{
  const grid=JSON.parse(readFileSync('public/assets/terrain.json'));
  const bytes=readFileSync('public/assets/terrain_relief.bin');
  grid.relief=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
  const terrain=walkable({heightAt:(x,z)=>heightOnGrid(grid,x,z)},landmarks.pier);
  const solids=new Solids(), village=new Village(cfg,terrain,solids);
  for (const shape of marketShapes(terrain,shop.stall)) solids.add(shape);
  solids.extra=()=>village.people;
  const far={x:-876,z:-255};
  for (let i=0;i<240;i++) village.update(.05,far,day);
  for(const p of village.people) {
    const [x,z]=p.def.path[0];
    expect(Math.hypot(x-p.x,z-p.z),p.def.name).toBeGreaterThan(1);
    const visitor={x:p.x+.8,y:p.y,z:p.z};
    village.update(.05,visitor,day);
    expect(p.travel).toBe(0);
    expect(village.nearest(visitor)).toBe(p);
  }
  for (let i=0;i<500;i++) village.update(.05,far,{rain:0,night:true});
  for(const p of village.people) {
    const [x,z]=p.def.path[0];
    expect(Math.hypot(x-p.x,z-p.z),p.def.name).toBeLessThanOrEqual(cfg.arrive);
  }
});
it.each(cfg.residents)('gives $name four choices, contextual greetings and a finite animated pose', def=>{
  const p={def,visits:0};
  expect(greeting(p,day,cfg)).toBe(def.hello);
  p.visits++;
  expect(new Set([day,{rain:1},{night:true}].map(s=>greeting(p,s,cfg))).size).toBe(3);
  expect(def.topics).toHaveLength(4);
  const rig=merchant(null,shop.merchant,def);
  for(let i=0;i<30;i++) rig.update(.05,{x:1,z:2},.05,cfg.pace);
  rig.root.updateMatrixWorld(true);
  rig.root.traverse(o=>expect(o.matrixWorld.elements.every(Number.isFinite)).toBe(true));
});

it('supports both dialogue choices, return visits and keyboard exits', () => {
  const nodes = {};
  const panel = {
    setAttribute() {},
    querySelector(key) {
      return nodes[key] ??= {style:{},replaceChildren(...items){this.children=items;}};
    },
    showModal(){this.open=true;},
    close(){this.open=false;},
  };
  vi.stubGlobal('document', {
    body:{appendChild(){}},
    createElement: tag => tag==='dialog' ? panel : {setAttribute(){}},
  });
  try {
    const done=vi.fn(), chat=conversation(done);
    const p={def:cfg.residents[0],portrait:1,visits:0};
    const press=(code,key)=>chat.key({code,key,stopImmediatePropagation(){},preventDefault(){}});
    chat.open(p,{},cfg);
    expect(nodes.p.textContent).toBe(p.def.hello);
    press('Digit1','1');
    expect(nodes.p.textContent).toBe(p.def.topics[0][1]);
    nodes.div.children[1].onclick();
    expect(nodes.p.textContent).toBe(p.def.topics[1][1]);
    press('Digit3','3');
    expect(nodes.p.textContent).toContain('Vira-Ilha');
    press('Digit4','4');
    expect(nodes.p.textContent).toBe(p.def.topics[3][1]);
    press('KeyE','e');
    expect(chat.isOpen).toBe(false);
    chat.open(p,{},cfg,{carpa:{kg:1.25}});
    expect(nodes.p.textContent).toBe(p.def.again);
    press('Digit4','4');
    expect(nodes.p.textContent).toContain('1,25 kg');
    press('Escape','Escape');
    expect(done).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
