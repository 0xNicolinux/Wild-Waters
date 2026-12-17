// Village carpentry. All parts use local metres and share one draw per building.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material, depth } from './camp.js';
import { frame } from './cluster.js';

let painted;
function walls() {
  if (painted) return painted;
  painted = material(0xffffff, .08);
  painted.vertexColors = true;
  painted.defines = { COTTAGE: 1 };
  const map = new T.TextureLoader().load(new URL('../assets/cottages.webp', import.meta.url).href);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  painted.uniforms.uCottage = { value: map };
  return painted;
}

const wood = '#67422f', dark = '#412d28', cream = '#ffeac1', rock = '#988475';
const plain = 0, tile = 1, masonry = 2, timber = 3, glass = 4;

/** Fit a cottage to uneven ground. Pass a material for headless geometry checks. */
export function cottage(terrain, h, paint = walls()) {
  const yaw = h.yaw * Math.PI / 180, at = frame(h.x, 0, h.z, yaw);
  const { w, d, roof, wall, trim, rise } = h, W = w / 2, D = d / 2, H = 2.9;
  const ground = (x, z) => { const p = at(x, 0, z); return terrain.heightAt(p.x, p.z); };
  const corners = [ground(-W,-D), ground(-W,D), ground(W,-D), ground(W,D)];
  const floor = Math.max(...corners) + .25, footing = floor - Math.min(...corners) + .22;
  const pieces = [];
  function add(g, tint, surface) {
    const col = new T.Color(tint), n = g.attributes.position.count;
    const colors = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) col.toArray(colors, 3 * i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    g.setAttribute('surface', new T.BufferAttribute(new Float32Array(n).fill(surface), 1));
    pieces.push(g.index ? g.toNonIndexed() : g);
  }
  function box(x,y,z,a,b,c,tint,surface=plain,rx=0,rz=0) {
    const g = new T.BoxGeometry(a,b,c), { uv, normal } = g.attributes;
    for (let i=0; i<uv.count; i++) {
      const u = normal.getX(i) ? c : a, v = normal.getY(i) ? c : b;
      const period = surface === tile ? 3.7 : 2.8;
      uv.setXY(i, uv.getX(i)*u/period, (surface === tile && rx < 0 ? 1-uv.getY(i) : uv.getY(i))*v/period);
    }
    add(g.rotateX(rx).rotateZ(rz).translate(x,y,z), tint, surface);
  }
  function brace(x,y,z,dx,dy,size,tint=wood) {
    box(x,y,z,Math.hypot(dx,dy),size,size,tint,timber,0,Math.atan2(dy,dx));
  }
  function gable(x,y,z,width,height,tint,side=false) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-width/2,0,0,width/2,0,0,0,height,0],3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0,0,width/3,0,width/6,height/3],2));
    g.computeVertexNormals();
    if (side) g.rotateY(Math.PI/2);
    add(g.translate(x,y,z),tint,timber);
  }
  box(0,-footing/2,0,w+.24,footing,d+.24,rock,masonry);
  box(0,H/2,0,w,H,d,wall,h.logs ? timber : plain);
  if (h.logs) {
    for (let row=0; row<12; row++) {
      const y = (row+.5)*H/12;
      for (const s of [-1,1]) {
        const log = new T.CylinderGeometry(.134,.134,w+.49,10).rotateZ(Math.PI/2);
        add(log.translate(0,y,s*(D-.08)),row%2 ? '#956444' : '#a46e49',timber);
        const side = new T.CylinderGeometry(.134,.134,d+.46,10).rotateX(Math.PI/2);
        add(side.translate(s*(W-.08),y,0),row%2 ? '#a46e49' : '#956444',timber);
      }
    }
  }
  const angle = Math.atan2(rise,D), run = D+.48, ridge = H+rise;
  const eaves = ridge - run*Math.tan(angle);
  for (const s of [-1,1]) {
    gable(s*W,H,0,d,rise,wall,true);
    box(0,(ridge+eaves)/2,s*run/2,w+.85,.16,run/Math.cos(angle),roof,tile,s*angle);
    box(0,eaves-.06,s*run,w+.95,.19,.14,dark,timber);
    box(0,H-.09,s*D,w+.22,.21,.2,wood,timber);
    box(0,.11,s*D,w+.17,.22,.16,wood,timber);
    box(s*W,H+rise/2,0,.16,rise,.15,wood,timber);
    box(s*W,H,0,.2,.2,d,wood,timber);
    for (const z of [-1,1]) box(s*W,1.45,z*1.19,.14,H,.13,wood,timber);
    for (const end of [-1,1]) {
      box(s*W,H/2,end*D,.21,H,.21,wood,timber);
      box(s*(W+.42),(ridge+eaves)/2,end*run/2,.16,.22,run/Math.cos(angle)+.1,cream,timber,end*angle);
      brace(s*(W-.43),H-.45,end*(D+.02),.72,s*.72,.13);
    }
  }
  box(0,ridge+.07,0,w+1,.18,.26,roof,tile);
  // Projecting dormer with a separate ridge and an illuminated loft.
  const door = -w*.18;
  const dormers = h.twin ? [-W*.48,W*.48] : h.gable ? [door] : h.dormer ? [W*.36] : [];
  for (const x of dormers) {
    const z = h.gable ? D+.48 : D*.74, y = h.gable ? H-.26 : H+rise*.24;
    if (h.gable) {
      box(x,H-.08,z-.69,1.88,.38,1.38,wall,timber);
      for (const s of [-1,1]) box(x+s*.86,1.42,z-.44,.16,2.84,.17,wood,timber);
    }
    box(x,y+.34,z-.55,1.36,.8,1.1,wall,timber);
    gable(x,y+.74,z,1.36,.57,wall);
    for (const s of [-1,1]) {
      box(x+s*.409,y+.972,z-.56,1.09,.112,1.52,roof,tile,0,-s*.698);
      brace(x+s*.409,y+.966,z+.207,.82,-s*.688,.094,cream);
    }
    box(x,y+.47,z+.035,.81,.71,.09,dark);
    box(x,y+.47,z+.087,.66,.57,.04,'#ffc26f',glass);
    box(x,y+.47,z+.115,.055,.58,.04,cream);
  }
  // Recessed panes, painted shutters, window boxes and trailing flowers.
  function windowAt(x,z,side,flowers) {
    const part = (u,y,v,a,b,c,color,type) => side
      ? box(x+side*v,y,z+u,c,b,a,color,type)
      : box(x+u,y,z+v,a,b,c,color,type);
    part(0,1.56,.045,1.29,1.31,.13,dark);
    part(0,1.56,.12,1.08,1.1,.045,'#ffbd68',glass);
    part(0,1.56,.156,.066,1.13,.055,cream);
    part(0,1.56,.156,1.12,.064,.055,cream);
    for (const s of [-1,1]) {
      part(0,1.56+s*.623,.12,1.43,.114,.23,cream);
      part(.84*s,1.56,.09,.36,1.16,.08,trim,timber);
      for (const t of [-1,1]) part(.84*s,1.56+.38*t,.15,.36,.075,.07,dark);
    }
    if (!flowers) return;
    part(0,.8,.204,1.38,.24,.34,wood,timber);
    for (let i=-3; i<=3; i++) {
      part(i*.182,.956,.29,.19,.15,.2,i%2?'#689249':'#426540');
      part(i*.182,1.04+.05*Math.sin(i*4),.31,.102,.105,.103,i%2?'#ffcb50':'#df6142');
    }
  }
  windowAt(.24*w,D,0,true);
  for (const s of [-1,1]) windowAt(s*W,0,s,!h.logs);
  for (const s of [-1,1]) {
    box(s*W*.49,1.56,-D-.03,1.05,1.15,.12,wood);
    box(s*W*.49,1.56,-D-.1,.87,.95,.06,'#ffbf78',glass);
    box(s*W*.49,1.56,-D-.15,.06,1,.05,cream);
  }
  box(door,1.085,D+.04,1.25,2.17,.174,dark);
  for (let i=-2; i<=2; i++) box(door+i*.202,1.008,D+.14,.193,2.016,.08,trim,timber);
  for (const y of [.26,1.79]) box(door,y,D+.203,1,.098,.06,wood);
  box(door+.344,1,D+.239,.102,.102,.12,'#ecb651');
  if (h.canopy) {
    box(0,2.383,D+.474,w+.57,.146,1.22,roof,tile,.32);
    box(0,2.16,D+1.03,w+.65,.126,.119,wood,timber);
    for (const s of [-1,1]) {
      box(s*(W-.136),1.05,D+.55,.145,2.1,.15,wood,timber);
      brace(s*(W-.43),1.81,D+.55,.56,s*.49,.093);
    }
    box(0,-footing/2,D+.335,w,footing,.67,rock,masonry);
  } else if (!h.gable) box(door,2.395,D+.483,1.86,.14,1.31,roof,tile,.32);
  if (!h.gable) for (const s of [-1,1]) box(door+s*.719,2.109,D+.385,.096,.11,.93,wood,timber,-.4);
  const stepDepth = Math.max(.18,floor-ground(door,D+(h.canopy ? 1.07 : .4))+.15);
  for (let i=0; i<3; i++) {
    const height = stepDepth*(1-i/3);
    box(door,height/2-stepDepth,D+(h.canopy ? .795 : .125)+i*.25,1.4,height,.25,rock,masonry);
  }
  const lamp = door-.847;
  box(lamp,1.645,D+.166,.186,.285,.196,'#ffad43',glass);
  for (const s of [-1,1]) box(lamp,1.645+s*.156,D+.166,.253,.051,.248,dark);
  const cx = h.chimney*W*.62, cz = -D*.41;
  box(cx,ridge-.06,cz,.64,2.1,.62,rock,masonry);
  box(cx,ridge+.96,cz,.79,.17,.78,cream,masonry);
  box(cx,ridge+1.08,cz,.57,.11,.55,dark);
  const mesh = new T.Mesh(mergeGeometries(pieces),paint);
  mesh.name = 'cottage:' + h.x;
  mesh.userData.shadow = depth;
  mesh.rotation.y = yaw;
  mesh.position.set(h.x,floor,h.z);
  return mesh;
}
