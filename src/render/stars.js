// The stars: the real HYG catalogue (V <= 7.6) plus faint synthetic ones that follow the Milky Way,
// drawn as point spread functions integrated per pixel (so they never crawl or pop) into their own HDR
// target, which the composite adds where the sky shows. Method from the author's game Pirates!.
import * as THREE from 'three';
import { rt } from './lib.js';
import { G } from './common.js';
import { SKYU } from './sky.js';

/** J2000 equatorial -> galactic */
const EQ_GAL = [[-0.0548756, -0.8734371, -0.4838350], [0.4941094, -0.4448296, 0.7469822], [-0.8676661, -0.1980764, 0.4559838]];
const FAINT = 60000;

function blackbody(k) {
  const t = k / 100;
  const r = t <= 66 ? 1 : 1.292936 * (t - 60) ** -0.1332047;
  const g = t <= 66 ? 0.3900816 * Math.log(t) - 0.6318414 : 1.129891 * (t - 60) ** -0.0755148;
  const b = t >= 66 ? 1 : t <= 19 ? 0 : 0.5432068 * Math.log(t - 10) - 1.1962541;
  return [r, g, b].map((v) => Math.min(1, Math.max(0, v)));
}
function tint(bv) {
  const c = blackbody(Math.min(30000, Math.max(2400, 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62)))));
  const m = Math.max(...c);
  const s = c.map((v) => 1 + (v / m - 1) * 0.75);
  const l = 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
  return s.map((v) => v / l);
}

/** reads the panorama's brightness so faint stars crowd where the galaxy glows */
async function bandWeights() {
  const img = await createImageBitmap(await (await fetch('/sky/milkyway.jpg')).blob(), { resizeWidth: 512, resizeHeight: 256 });
  const c = new OffscreenCanvas(512, 256).getContext('2d');
  c.drawImage(img, 0, 0);
  const px = c.getImageData(0, 0, 512, 256).data;
  const cum = new Float64Array(512 * 256);
  let sum = 0;
  for (let i = 0; i < cum.length; i++) {
    const lat = (0.5 - (Math.floor(i / 512) + 0.5) / 256) * Math.PI;
    const lum = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 765;
    sum += (lum + 0.02) ** 1.6 * Math.cos(lat);
    cum[i] = sum;
  }
  return cum;
}

/** Loads the catalogue and returns {render(renderer, camera), texture, setSize(w,h)}. */
export async function makeStars(W, H) {
  const [txt, cum] = await Promise.all([fetch('/sky/stars.txt').then((r) => r.text()), bandWeights()]);
  const dirs = [], cols = [], mags = [];
  const push = (x, y, z, mag, bv) => { dirs.push(x, y, z); cols.push(...tint(bv)); mags.push(mag); };
  for (const line of txt.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [ra, dec, v, bv] = line.split(',').map(Number);
    const a = ra * Math.PI / 180, d = dec * Math.PI / 180;
    push(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d), v, bv);
  }
  let s = 1977;
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const total = cum[cum.length - 1];
  for (let i = 0; i < FAINT; i++) {
    const want = rand() * total;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < want) lo = m + 1; else hi = m; }
    const l = (0.5 - ((lo % 512) + rand()) / 512) * Math.PI * 2;
    const b = (0.5 - (Math.floor(lo / 512) + rand()) / 256) * Math.PI;
    const g = [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
    const e = [0, 1, 2].map((k) => EQ_GAL[0][k] * g[0] + EQ_GAL[1][k] * g[1] + EQ_GAL[2][k] * g[2]); // transpose
    push(e[0], e[1], e[2], 7.6 + 2.6 * rand() ** 0.45, 0.2 + 1.3 * rand());
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(dirs, 3));
  geo.setAttribute('tint', new THREE.Float32BufferAttribute(cols, 3));
  geo.setAttribute('mag', new THREE.Float32BufferAttribute(mags, 1));
  const uniforms = { uT: G.uT, uCam: G.uCam, uCelestial: SKYU.uCelestial, uRes: { value: new THREE.Vector2(W, H) } };
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `precision highp float;
      in vec3 position, tint; in float mag;
      uniform mat4 projectionMatrix, viewMatrix; uniform mat3 uCelestial; uniform vec3 uCam; uniform vec2 uRes; uniform float uT;
      out vec3 vE; out vec2 vC; out float vS;
      void main(){
        vec3 d=uCelestial*position;
        vec4 clip=projectionMatrix*viewMatrix*vec4(uCam+d*1000.,1.);
        if(clip.w<=0. || d.y<-.03){ gl_Position=vec4(2.,2.,0.,1.); gl_PointSize=1.; return; }
        // extinction by air mass, and scintillation: stronger low down, never off
        float air=1./(max(d.y,0.)+.04);
        float m=mag+.22*min(air-1.,8.);
        float h=fract(sin(dot(position,vec3(12.99,78.23,37.72)))*43758.55);
        float amp=clamp(.03+.09*(air-1.),0.,.45);
        float tw=1.+amp*sin(uT*(5.+h*9.)+h*40.)*sin(uT*(3.1+h*4.)+h*17.);
        float e=.0116*pow(10.,.4*.62*(6.5-m))*14.;
        vE=tint*e*tw;
        vS=.6*(1.+.22*max(2.-mag,0.))*max(uRes.y/900.,1.);
        vC=(clip.xy/clip.w*.5+.5)*uRes;
        gl_PointSize=ceil(vS*7.)+2.;
        gl_Position=vec4(clip.xy,clip.w*.5,clip.w);
      }`,
    fragmentShader: `precision highp float;
      in vec3 vE; in vec2 vC; in float vS; layout(location=0) out vec4 O;
      float erf_(float x){ float x2=x*x; return sign(x)*sqrt(1.-exp(-x2*(1.2732+.147*x2)/(1.+.147*x2))); }
      void main(){
        vec2 o=gl_FragCoord.xy-vC; float k=.7071/vS;
        vec2 a=(o+.5)*k, b=(o-.5)*k;
        float p=.25*(erf_(a.x)-erf_(b.x))*(erf_(a.y)-erf_(b.y));
        float glare=exp(-length(o)/1.6)*.012*smoothstep(1.2,2.,vS*2.);   // bright ones bleed a little
        O=vec4(vE*(p+glare),1.);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(points);
  let target = rt(W, H);
  return {
    get texture() { return target.texture; },
    setSize(w, h) { target.dispose(); target = rt(w, h); uniforms.uRes.value.set(w, h); },
    render(renderer, camera) {
      renderer.setRenderTarget(target); renderer.setClearColor(0, 1); renderer.clear(true, false, false);
      if (G.uNight.value > 0.01) renderer.render(scene, camera);
    },
  };
}
