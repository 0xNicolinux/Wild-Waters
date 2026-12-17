// Sol, the village shopkeeper. Each moving joint has one vertex-coloured mesh.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { customerYaw } from '../character/keeper.js';

const gold = 0xffbc3c;
const { PI, sin, cos } = Math;

/** An articulated shopkeeper with an approach greeting and a nod after a trade. */
export function merchant(shadow, cfg, resident = null) {
  const [coat,skin,ink,hair,sea,deep,coral] = resident?.colors ??
    [0xffe3aa,0xbb6947,0x322136,0x482735,0x147571,0x124754,0xe65039];
  const look = resident?.look ?? 'market';
  const root = new T.Group(), paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: .86 });
  root.name = resident?.name ?? cfg.name;
  root.scale.setScalar(resident?.height ?? 1);
  const pieces = new Map();
  function joint(parent, name, x, y, z) {
    const g = new T.Group();
    g.name = name;
    g.position.set(x,y,z);
    parent.add(g);
    pieces.set(g, []);
    return g;
  }
  function add(g, geo, color, x,y,z, angle=0) {
    const part = geo.index ? geo.toNonIndexed() : geo;
    part.rotateZ(angle).translate(x,y,z);
    const data = new Float32Array(part.attributes.position.count * 3), tint = new T.Color(color);
    for (let i=0; i<data.length; i+=3) tint.toArray(data,i);
    part.setAttribute('color', new T.BufferAttribute(data,3));
    pieces.get(g).push(part);
  }
  function oval(g,c,x,y,z,w,h=w,d=w,r=0) {
    add(g,new T.SphereGeometry(1,12,8).scale(w,h,d),c,x,y,z,r);
  }
  function block(g,c,x,y,z,w,h,d,r=0) {
    add(g,new RoundedBoxGeometry(w,h,d,1,Math.min(.035,w/3,h/3,d/3)),c,x,y,z,r);
  }
  const legs = [], body = joint(root,'Apron',0,.56,0);
  const head = joint(body,'Head',0,.605,.02), eyes = joint(head,'Eyes',0,.107,.275);
  for (const s of [-1,1]) {
    const leg = joint(root,'Leg'+s,s*.125,.58,0);
    legs.push(leg);
    block(leg,deep,0,-.23,0,.19,.51,.21);
    block(leg,ink,0,-.48,.04,.212,.2,.315);
  }
  oval(body,coat,0,.255,0,.313,.353,.209);
  block(body,sea,0,.172,.133,.488,.55,.179);
  block(body,deep,0,.104,.222,.355,.167,.024);
  block(body,gold,0,.183,.24,.357,.022,.015);
  if (look === 'market') {
    oval(body,gold,.008,.108,.243,.065,.033,.008);
    add(body,new T.ConeGeometry(.046,.064,3).rotateZ(-PI/2),gold,-.075,.108,.244);
  } else if (look === 'runner' || look === 'ranger') {
    block(body,0x75432b,0,.234,-.237,.49,.54,.246);
    block(body,0xc67d3f,0,.371,-.345,.51,.21,.081);
    block(body,gold,0,.331,-.405,.089,.093,.021);
    block(body,0x894a2e,0,.26,.248,.071,.631,.034,.683);
    if (look === 'ranger') for (const s of [-1,1]) {
      add(body,new T.CylinderGeometry(.059,.069,.179,10),ink,.074*s,.303,.304);
      oval(body,0x74c3ca,.074*s,.211,.304,.053,.017,.053);
    }
  } else if (look === 'reader') {
    block(body,0x9e402d,.15,.17,.261,.239,.288,.061,-.19);
    block(body,0xffdb88,.15,.17,.3,.155,.029,.018,-.19);
  } else if (look === 'builder') {
    block(body,0x734126,0,.122,.238,.525,.106,.062);
    for (let i=-1;i<=1;i++) block(body,gold,i*.112,.202,.263,.051,.167,.049,-.1*i);
  } else for (const y of [.09,.18,.27]) block(body,coat,0,y,.25,.428,.038,.017);
  for (const s of [-1,1]) {
    block(body,sea,s*.176,.456,.143,.069,.215,.064,-s*.15);
    oval(body,gold,s*.176,.406,.23,.025,.025,.012);
  }
  oval(body,coral,0,.536,0,.243,.085,.206);
  block(body,coral,.085,.481,.209,.086,.15,.048,.56);
  oval(body,gold,.043,.523,.213,.043);
  oval(head,skin,0,.121,0,.321,.304,.288);
  oval(head,hair,0,.206,-.091,.359,.324,.299);
  for (let i=0;i<11;i++) {
    const a = .6 + i*(2*PI-1.2)/10;
    oval(head,i%2 ? hair : ink,.305*sin(a),.282+.024*cos(3*a),.211*cos(a),.104,.11,.101);
  }
  for (const s of [-1,1]) {
    oval(head,skin,s*.304,.08,-.008,.063,.079,.058);
    if (look === 'market' || look === 'reader') add(head,new T.TorusGeometry(.044,.01,6,16),gold,s*.336,.01,.029);
    oval(head,0xa74334,s*.173,.062,.229,.051,.023,.014,-s*.16);
    oval(eyes,ink,s*.113,0,-.009,.029,.047,.024);
    oval(eyes,0xfff6d4,s*.113-.007,.016,.012,.009);
    oval(head,hair,s*.113,.202,.263,.059,.014,.012,-s*.14);
    for (let i=0;i<3;i++) oval(head,hair,s*(.138+i*.021),.074+.008*(i%2),.261-i*.012,.005);
  }
  oval(head,0xd88053,0,.068,.276,.045,.029,.029);
  add(head,new T.TorusGeometry(.077,.01,6,16,1.94),ink,0,.071,.265,PI+.60);
  if (look === 'reader' || look === 'ranger') {
    for (const s of [-1,1]) add(head,new T.TorusGeometry(.087,.009,6,16),gold,s*.11,.11,.292);
    block(head,gold,0,.11,.296,.057,.015,.015);
  }
  if (look === 'reader') {
    oval(head,hair,0,.393,-.066,.34,.14,.297);
    oval(head,hair,0,.52,-.212,.181,.166,.175);
  } else if (look === 'ranger' || look === 'sailor') {
    const straw = look === 'ranger' ? 0xe8ad4f : 0xffeed1;
    add(head,new T.CylinderGeometry(.314,.357,.188,18),straw,0,.407,0);
    add(head,new T.CylinderGeometry(.365,.365,.057,18),sea,0,.36,0);
    oval(head,straw,0,.316,0,look === 'ranger' ? .53 : .39,.041,.41);
    if (look === 'sailor') {
      oval(head,hair,0,-.041,.197,.241,.133,.124);
      oval(head,ink,0,-.012,.312,.081,.019,.015);
    }
  } else if (look === 'builder') {
    oval(head,coral,0,.34,0,.384,.217,.371);
    oval(head,coral,0,.318,.093,.407,.042,.39);
    block(head,coat,0,.42,.347,.115,.113,.045);
  } else {
  // Rolled cap with a brass sun pin, a slanted brim and a tied scarf.
  oval(head,sea,0,.395,-.024,.369,.185,.341,.08);
  oval(head,deep,0,.325,.025,.373,.079,.348);
  oval(head,sea,.018,.303,.223,.317,.041,.203,.045);
  oval(head,gold,-.05,.42,.313,.069,.069,.012);
  oval(head,coral,-.05,.42,.327,.039,.039,.008);
  oval(head,deep,0,.578,-.057,.046,.025,.046);
  }
  const arms = [];
  for (const s of [-1,1]) {
    const upper = joint(body,'Sleeve'+s,s*.304,.404,0);
    oval(upper,coat,s*.039,-.105,.031,.117,.195,.123,s*.18);
    block(upper,coral,s*.059,-.221,.053,.181,.06,.187);
    const fore = joint(upper,'Wrist'+s,s*.058,-.234,.054);
    oval(fore,skin,0,0,.144,.076,.073,.195);
    oval(fore,gold,0,0,.27,.077,.078,.022);
    oval(fore,skin,0,0,.362,.087,.061,.114);
    oval(fore,skin,-s*.066,.025,.332,.045,.039,.061);
    arms.push({ upper, fore, s });
  }
  for (const [g, list] of pieces) {
    const mesh = new T.Mesh(mergeGeometries(list), paint);
    if (shadow) mesh.userData.shadow = shadow;
    g.add(mesh);
  }
  const blinkOffset = .8 + (root.name.charCodeAt(0)%6)*.78;
  let t=0, stride=0, wave=0, nod=0, greeted=false;
  function update(dt, customer, travel=0, pace=1) {
    const distance = Math.hypot(customer.x-root.position.x,customer.z-root.position.z);
    root.visible = distance < cfg.visible;
    if (distance > cfg.reset) greeted = false;
    if (!root.visible) return;
    const front = (customer.x-root.position.x)*sin(root.rotation.y)+(customer.z-root.position.z)*cos(root.rotation.y);
    if (!greeted && distance < cfg.greet && front > 0) { wave = 1; greeted = true; }
    t += dt;
    stride = (stride + travel/pace) % 1;
    const walking = travel > 0;
    for (let i=0;i<legs.length;i++) {
      const phase = (stride+i*.5)%1;
      const swing = Math.max(0,2*phase-1);
      const z = phase < .5 ? .25-phase : -.25*cos(PI*swing);
      const leg = legs[i];
      leg.rotation.x = walking ? -Math.asin(z*pace/(.58*root.scale.y)) : 0;
      leg.position.y = .58*cos(leg.rotation.x) + (walking ? .102*sin(PI*swing)**2 : 0);
    }
    wave = Math.max(0,wave-dt/cfg.waveTime);
    nod = Math.max(0,nod-dt/cfg.nodTime);
    const hello = walking ? 0 : sin(PI*wave)**2, breath = sin(t*2.5);
    head.rotation.y = T.MathUtils.damp(head.rotation.y,customerYaw(root,customer),8,dt);
    head.rotation.x = .033*breath + .248*sin(PI*nod);
    head.rotation.z = .052*hello + .018*sin(t*1.14);
    eyes.scale.y = 1-.95*Math.max(0,cos(t*1.83+blinkOffset))**160;
    body.position.y = .56 + .009*breath;
    for (const { upper, fore, s } of arms) {
      const k = s>0 ? hello : 0;
      upper.rotation.z = s*(.105+.98*k);
      upper.rotation.x = resident ? -.065 - (walking ? s*.43*cos(stride*2*PI) : 0) : -.23-.12*k;
      fore.rotation.x = resident ? 1.13 - 2.3*k : -.036 - 1.18*k;
      fore.rotation.order = 'ZXY';
      fore.rotation.z = k*(-1.25+.42*sin(wave*PI*6));
    }
  }
  return { root, update, thank() { nod=1; wave=0; } };
}
