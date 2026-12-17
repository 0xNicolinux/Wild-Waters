// Fixed workload, independent of spawning, camera and GPU.
import { Scene } from 'three';
import { makeFauna } from '../src/render/fauna.js';
import { makeSchools } from '../src/render/schools.js';
import cfg from '../src/data/fauna.json' with { type: 'json' };
const context = new Proxy({}, { get: () => () => context });
globalThis.document = { createElement: () => ({ getContext: () => context }) };
const scene = new Scene(), view = makeFauna(scene, cfg), school = makeSchools(scene, 260);
const animals = [];
for (const [type, n] of Object.entries({deer:3, rabbit:4, duck:3, bird:8, minnow:16, butterfly:6, capybara:3})) {
  for (let i=0;i<n;i++) animals.push({type,x:i,y:0,z:0,size:1,phase:i,gait:1,head:0,yaw:0,pitch:0});
}
const fauna = { each(f) { for (const a of animals) { a.phase+=.1; f(a,a.type); } } };
const fish = {t:0,each(f) { for (let i=0;i<24;i++) f(i,0,0,0,.4,{id:['tilapia','tucunare','lambari'][i%3]},i,0); }};
const times=[];
for (let i=0;i<100;i++) {
  const start=performance.now();
  fish.t+=1/60;
  view.update(fauna,()=>0);
  school.update(fish);
  if(i>=20) times.push(performance.now()-start);
}
let draws=0,triangles=0;
scene.traverse(m=>{
  if(!m.isMesh)return;
  const passes=m.userData.shadow?4:1;
  draws+=passes;
  triangles+=passes*m.count*(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
});
times.sort((a,b)=>a-b);
console.log({draws,triangles,medianMs:times[40],p95Ms:times[75]});
