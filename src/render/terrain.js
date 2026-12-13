// The ground: one grid tile drawn many times, shaded per biome.
// Ported from crossps/world-turtle-3js web/terrain.js (MIT License, Copyright (c) 2026 crossps), used with the author's permission.
// Changes: biomes of the mountain lake (forest, autumn, alpine, meadow, beach, lake bed); no dome; terrain
// self-shadow from horizon maps (moving sun); the water surface is its own pass (render/water.js) so that
// fish and the lake bed show through it.
import * as THREE from 'three';
import { mat, loadRaw } from './lib.js';
import { G, U, COMMON, SHADOW, TERRAIN_GLSL } from './common.js';
import { shapeBed } from '../game/lakebed.js';
import LAKEBED from '../data/lakebed.json';

export async function loadTerrain() {
  const meta = await (await fetch('/assets/terrain.json')).json();
  const [r, a, b, l, h] = await Promise.all(['relief', 'ma', 'mb', 'light', 'hz'].map((n) => loadRaw(`/assets/terrain_${n}.bin`)));
  const { nx, nz } = meta;
  const relief = new Float32Array(r), ma = new Uint8Array(a), mb = new Uint8Array(b), lm = new Uint8Array(l), hz = new Uint8Array(h);
  const tex = (data, format, type, mips) => {
    const t = new THREE.DataTexture(data, nx, nz, format, type);
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = mips; t.anisotropy = mips ? 8 : 1; t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  };
  shapeBed(LAKEBED, relief, meta);
  G.uRelief.value = tex(relief, THREE.RedFormat, THREE.FloatType, false);
  G.uMA.value = tex(ma, THREE.RGBAFormat, THREE.UnsignedByteType, true);
  G.uMB.value = tex(mb, THREE.RGBAFormat, THREE.UnsignedByteType, true);
  G.uLM.value = tex(lm, THREE.RGBAFormat, THREE.UnsignedByteType, true);
  const plane = nx * nz * 4;
  G.uHZA.value = tex(hz.subarray(0, plane), THREE.RGBAFormat, THREE.UnsignedByteType, false);
  G.uHZB.value = tex(hz.subarray(plane, plane * 2), THREE.RGBAFormat, THREE.UnsignedByteType, false);
  G.uTMin.value.set(meta.xmin, meta.zmin); G.uTSize.value.set(nx, nz); G.uTCell.value = meta.cell; G.uPlateau.value = meta.plateau;
  // CPU-side sampling for gameplay (player, fish, boats)
  const at = (x, z) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - meta.xmin) / meta.cell)), fz = Math.min(nz - 1.001, Math.max(0, (z - meta.zmin) / meta.cell));
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, k = j * nx + i;
    return (relief[k] * (1 - tx) + relief[k + 1] * tx) * (1 - tz) + (relief[k + nx] * (1 - tx) + relief[k + nx + 1] * tx) * tz;
  };
  const mask = (arr, x, z, ch) => {
    const i = Math.round((x - meta.xmin) / meta.cell), j = Math.round((z - meta.zmin) / meta.cell);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return 0;
    return arr[(j * nx + i) * 4 + ch] / 255;
  };
  return { meta, relief, ma, mb, lm, nx, nz, heightAt: at, water: (x, z) => mask(mb, x, z, 3), aoAt: (x, z) => mask(lm, x, z, 1),
    // how much of each kind of ground the shader paints here (weights as in the fragment shader below)
    biome: (x, z) => ({ forest: mask(ma, x, z, 0), autumn: mask(ma, x, z, 1), snow: mask(ma, x, z, 2), meadow: mask(ma, x, z, 3), beach: mask(mb, x, z, 0) }) };
}

const VS = `
in vec3 position;          // x,z in 0..1 of the tile, y = 1 on the skirt
in vec3 aTile;             // tile origin x,z and size
${COMMON}
${TERRAIN_GLSL}
out vec3 vW;
void main(){
  vec2 xz=aTile.xy+position.xz*aTile.z;
  float y=reliefAt(xz);
  y-=position.y*(10.+aTile.z*.04);
  vW=vec3(xz.x,y,xz.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}`;

const FS = `
${COMMON}
${SHADOW}
${TERRAIN_GLSL}
in vec3 vW;
layout(location=0) out vec4 O;

// slope of a tiled noise channel at scale s metres, strength h metres
vec2 bump(vec2 xz, float s, float h){
  vec2 uv=xz/s; float e=1.5/1024.;
  float c=textureLod(uN2,uv,0.).g, x=textureLod(uN2,uv+vec2(e,0),0.).g, z=textureLod(uN2,uv+vec2(0,e),0.).g;
  return vec2(x-c,z-c)*h/(e*s);
}

void main(){
  vec2 xz=vW.xz;
  vec2 uv=tuv(xz);
  float rel=textureLod(uRelief,uv,0.).r;
  vec4 ma=texture(uMA,uv), mb=texture(uMB,uv), lm=texture(uLM,uv);
  float wf=ma.r, wa=ma.g, ws=ma.b, wm=ma.a, wb=mb.r, water=mb.a;
  float ao=lm.g, dep=lm.b;
  vec3 V=uCam-vW; float dist=length(V); V/=dist;
  float e=uTCell;
  // detail finer than a pixel is faded to its average (it would only alias into sparkle)
  float fw=length(fwidth(xz))+1e-4;
  float f140=1.-smoothstep(.03,.15,fw/140.), f37=1.-smoothstep(.03,.15,fw/37.), f9=1.-smoothstep(.03,.15,fw/9.5), f2=1.-smoothstep(.03,.15,fw/2.1);
  vec2 g=vec2(reliefAt(xz+vec2(e,0))-reliefAt(xz-vec2(e,0)), reliefAt(xz+vec2(0,e))-reliefAt(xz-vec2(0,e)))/(2.*e);
  vec3 base=normalize(vec3(-g.x,1.,-g.y));
  float flat_=clamp(base.y,0.,1.);          // 1 on level ground, 0 on a wall

  float n1=texture(uN2,xz/820.).r, n2=texture(uN2,xz/190.+vec2(.31,.67)).g, n3=texture(uN2,xz/43.).r, n4=mix(.5,texture(uN2,xz/9.5).a,f9);
  float cl=texture(uN2,xz/260.).b;

  float sh=horizonShadow(xz, .035);
  float treeSh = dist<5200. ? sunShadow(vW+base*1.5, 1.4) : 1.;
  sh*=treeSh;
  if(dist<60.) sh*=contactShadow(vW+vec3(0.,.02,0.));

  // fine relief
  float near=1.-smoothstep(500.,1600.,dist);
  vec2 db=vec2(0.);
  db+=bump(xz,140.,2.9)*(wf+wa+ws*1.4+wm*.4)*f140;
  db+=bump(xz,37.,.85)*(wf+wa*.8+ws*.6+wm*.5)*f37*.7;
  if(near>0.) db+=bump(xz,9.,.2)*near*(1.-ws*.6)*f9*.5;
  // rock faces break into ledges
  float steep=1.-smoothstep(.55,.86,flat_);
  float ledge=0.;
  if(steep>0.){
    float yy=vW.y*.085+n2*3.2+n3*.9;
    ledge=smoothstep(.0,.35,fract(yy))-smoothstep(.6,1.,fract(yy));
    db+=bump(vec2(xz.x+xz.y,vW.y*1.7),55.,2.6)*steep;
  }
  vec3 N=normalize(vec3(base.x-db.x*base.y, base.y, base.z-db.y*base.y));

  // forest floor (the reference's jungle): moss, dark soil, wet black rock
  vec3 cj=mix(vec3(.012,.034,.006), vec3(.045,.095,.014), smoothstep(.35,.7,n3));
  cj=mix(cj, vec3(.07,.045,.022), smoothstep(.55,.75,n2)*.6);
  vec3 cjr=mix(vec3(.038,.040,.034), vec3(.12,.115,.095), ledge*n3);
  cjr=mix(cjr, vec3(.03,.07,.012), smoothstep(.46,.62,n2+n4*.2)*(1.-steep*.45));
  cj=mix(cj,cjr,steep);
  // autumn: gold grass, rust leaf litter
  vec3 ca=mix(vec3(.17,.105,.018), vec3(.30,.20,.035), smoothstep(.35,.68,n3));
  ca=mix(ca, vec3(.22,.045,.008), smoothstep(.52,.72,n2));
  ca=mix(ca, vec3(.07,.09,.015), smoothstep(.55,.75,n1));
  ca*=.7+.6*n4;
  ca=mix(ca, mix(vec3(.085,.075,.065),vec3(.20,.175,.14),ledge), steep);
  // snow over dark rock
  float snowK=smoothstep(.60,.76,flat_+(n3-.5)*.34+(n4-.5)*.16+smoothstep(380.,700.,rel)*.14)*smoothstep(260.,420.,rel+n2*120.);
  vec3 rock=mix(vec3(.030,.031,.038), vec3(.13,.115,.11), ledge*smoothstep(.2,.8,n3));
  vec3 snow=mix(vec3(.62,.70,.82), vec3(.86,.88,.92), smoothstep(.3,.7,n2));
  vec3 cs=mix(rock, snow, snowK);
  // alpine grass below the snow line
  cs=mix(mix(vec3(.025,.085,.012), vec3(.11,.17,.025), n3)*(.7+.5*n4), cs, smoothstep(140.,300.,rel+n2*90.)*1.);
  cs=mix(cs, rock, steep*(1.-snowK*.6));
  // meadows (the reference's island green)
  vec3 cm=mix(vec3(.025,.085,.012), vec3(.11,.17,.025), n3);
  cm=mix(cm, vec3(.17,.105,.018)*1.4, smoothstep(.62,.8,n1)*.45);
  cm*=.93+.14*n4;
  vec3 lime=mix(vec3(.11,.095,.070), vec3(.34,.28,.19), ledge*n3+n4*.25);
  lime=mix(lime, vec3(.022,.065,.012), smoothstep(.46,.66,n3+n4*.25-.1));
  cm=mix(cm, lime, steep);

  float tot=max(wf+wa+ws+wm,.001);
  vec3 alb=(cj*wf+ca*wa+cs*ws+cm*wm)/tot;
  // beach
  vec3 beach=vec3(.74,.58,.36)*(.85+.3*n4);
  alb=mix(alb, beach, wb*(1.-steep));
  // a cliff is textured by its height as well as its place: beds, cracks, hanging green
  if(steep>0.){
    vec2 wc=vec2(xz.x*.83+xz.y*.55, vW.y);
    float r1=texture(uN2,wc/118.+vec2(.2)).g, r2=texture(uN2,wc/31.+vec2(r1*.4,0.)).r, r3=mix(.5,texture(uN2,wc/7.5).a,f9);
    float cr=smoothstep(.0,.055,abs(texture(uN2,vec2(wc.x/41., wc.y/260.+r2*.1)).g-.5));
    float bed=texture(uN2,vec2(.5+r1*.05, wc.y/130.)).r;
    float rock_=(.30+1.5*r2*r1+.55*r3)*(.45+.55*cr)*(.7+.6*bed);
    alb*=mix(1., rock_, steep*(1.-ws*.5));
    float vine=smoothstep(.57,.72,texture(uN2,wc/54.+vec2(.7,.1)).g*.7+texture(uN2,vec2(wc.x/9., wc.y/75.)).r*.45);
    alb=mix(alb, mix(vec3(.012,.044,.006),vec3(.075,.14,.018),r3), vine*steep*clamp(wf+wm*.8,0.,1.));
    vec3 side=normalize(vec3(base.z,0.,-base.x)+1e-4);
    N=normalize(N+(side*(r2-.5)*1.5+vec3(0.,1.,0.)*(r3-.5)*.9)*steep);
  }
  // the lake bed: sand at the margin, silt beneath (the reference's floor colours)
  float wl=smoothstep(.6,-1.5,rel);
  if(wl>0.){
    float fn=texture(uN2,xz/48.).r;
    vec3 sandF=mix(vec3(.56,.46,.28), vec3(.70,.60,.40), fn);
    vec3 floorC=mix(sandF, vec3(.10,.075,.040), smoothstep(-.8,-5.,rel+fn*2.));
    floorC=mix(floorC, vec3(.035,.06,.02), smoothstep(.55,.72,texture(uN2,xz/23.).g)*smoothstep(-1.,-4.,rel)*.8); // weed beds
    alb=mix(alb, floorC, wl);
  }
  // damp margins and silt
  alb*=1.-.45*smoothstep(3.5,.3,rel)*(1.-ws)*(1.-wl*.6);
  alb=mix(alb, alb*1.18+vec3(.01), dep*.35);
  alb=mix(alb, alb*vec3(.72,.78,.86), uWet*.5*(1.-steep));

  // painted light (same language as the characters): wrap diffuse cut into two soft bands, the band
  // edges wobbled by a large brush noise; shade is cool and coloured, never black
  // the bands follow the big forms (slopes, ledges); fine relief only shades inside a band
  vec3 Nb=normalize(mix(base, N, .3+.5*steep));
  float fine=clamp(dot(N,uSun)-dot(Nb,uSun),-.3,.3)*.5;
  float brush=(texture(uN2,xz/31.+vec2(.4,.1)).g-.5)*.12*f37;
  float wrap=clamp((dot(Nb,uSun)+.3)/1.3,0.,1.);
  float band=smoothstep(.33+brush,.47+brush,wrap)*.6+smoothstep(.63+brush,.75+brush,wrap)*.4;
  band=clamp(band+fine,0.,1.);
  float ndl=band;
  float aoo=mix(1.,ao,.75)*(1.-.3*wf*(1.-steep));
  float lit=band*smoothstep(.3,.7,sh);
  vec3 shadeTint=mix(vec3(.85,.95,1.25), vec3(1.), lit);
  vec3 col=alb*(uSunCol*lit*.95 + hemi(N)*aoo*1.3*shadeTint);
  // a wall turned from the sun still has the whole bright valley to look at
  if(steep>0.){
    float turned=1.-ndl*sh;
    float fd=clamp(dot(N,normalize(vec3(.45,.55,.70)))*1.5-.12,0.,1.);
    vec3 fillC=(uSkyCol*1.4+uSunCol*.08+vec3(.015,.035,.02))*(.12+1.1*fd*fd);
    vec3 rp=vW*vec3(1.,.42,1.);
    float k1=vn3(rp/17.), k2=mix(.5,vn3(rp/6.3+k1*1.7),f9), k3=mix(.5,vn3(rp/2.1+9.),f2);
    float carve=smoothstep(.22,.82,k1*.52+k2*.34+k3*.22-.04)*2.1+.08;
    col*=mix(1., clamp(.45+carve*.55,0.,1.5), steep*(1.-ws));
    col+=(alb*1.35+.003)*fillC*carve*steep*turned*(wf+wm*.5+wa*.4+ws*.25)/tot*(.45+.55*aoo);
  }
  // snow catches the sun in points, and glows blue in its shade
  if(ws>.3){
    float snk=snowK*ws;
    col+=vec3(.03,.07,.16)*snk*(1.-sh)*aoo;
    col+=uSunCol*.12*snk*lit;                  // snow glows in the sun (no per-pixel glitter)
  }
  // caustic net on the lake bed (the reference's, moved here from its water branch)
  if(wl>0. && rel<0.){
    float depth=-rel;
    vec2 cp=xz/7.; cp+=vec2(texture(uN2,cp/9.+uT*.021).r, texture(uN2,cp/9.-uT*.017).g)*2.6;
    float ca1=1.-abs(sin(cp.x*2.1+uT*.9)+sin(cp.y*1.8-uT*.7))*.5;
    float caus=pow(clamp(ca1,0.,1.),5.)*(1.-smoothstep(200.,900.,dist))*f9;
    col+=alb*uSunCol*max(uSun.y*.8,.0)*sh*caus*2.2*exp(-depth*.22)*wl;
  }
  col+=alb*fireLight(vW,N);
  O=vec4(col,1.);
}`;

function tileGeometry(n) {
  const pos = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(i / n, 0, j / n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // a skirt hides the seams between levels of detail
  const edge = (list, flip) => {
    const base = pos.length / 3;
    for (const [x, z] of list) pos.push(x, 1, z);
    for (let k = 0; k < list.length - 1; k++) {
      const top0 = Math.round(list[k][1] * n) * (n + 1) + Math.round(list[k][0] * n);
      const top1 = Math.round(list[k + 1][1] * n) * (n + 1) + Math.round(list[k + 1][0] * n);
      const s0 = base + k, s1 = base + k + 1;
      if (flip) idx.push(top0, s0, top1, top1, s0, s1); else idx.push(top0, top1, s0, top1, s1, s0);
    }
  };
  const seq = [...Array(n + 1).keys()].map((i) => i / n);
  edge(seq.map((u) => [u, 0]), false); edge(seq.map((u) => [u, 1]), true);
  edge(seq.map((u) => [0, u]), true); edge(seq.map((u) => [1, u]), false);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Terrain module: { solid, update(camera) }. */
export function makeTerrain(T) {
  const TILE = 200, M = T.meta;
  const tiles = [];
  const x0 = M.xmin, z0 = M.zmin, x1 = M.xmin + (T.nx - 1) * M.cell, z1 = M.zmin + (T.nz - 1) * M.cell;
  for (let z = z0; z < z1; z += TILE) for (let x = x0; x < x1; x += TILE) {
    let lo = 1e9, hi = -1e9;
    for (let j = 0; j <= 10; j++) for (let i = 0; i <= 10; i++) {
      const y = T.heightAt(x + i * TILE / 10, z + j * TILE / 10);
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    tiles.push({ x, z, box: new THREE.Box3(new THREE.Vector3(x, lo - 20, z), new THREE.Vector3(x + TILE, hi + 20, z + TILE)) });
  }
  const material = mat(VS, FS, U(), { side: THREE.DoubleSide });
  const levels = [[50, 1100], [25, 2600], [12, 1e12]].map(([n, far]) => {
    const g = tileGeometry(n);
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(tiles.length * 3), 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aTile', attr);
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    return { mesh, attr, far, count: 0 };
  });
  const group = new THREE.Group();
  levels.forEach((l) => group.add(l.mesh));
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  return {
    solid: group,
    update(camera) {
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pm, THREE.WebGLCoordinateSystem, camera.reversedDepth);
      for (const l of levels) l.count = 0;
      for (const tl of tiles) {
        if (!frustum.intersectsBox(tl.box)) continue;
        const d = tl.box.distanceToPoint(camera.position);
        const l = levels.find((q) => d < q.far);
        l.attr.array.set([tl.x, tl.z, TILE], l.count * 3); l.count++;
      }
      for (const l of levels) {
        l.mesh.geometry.instanceCount = l.count; l.mesh.visible = l.count > 0;
        l.attr.clearUpdateRanges(); l.attr.addUpdateRange(0, Math.max(3, l.count * 3)); l.attr.needsUpdate = true;
      }
    },
  };
}
