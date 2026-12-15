// The sky behind the air: sun, moon, stars, milky way, aurora, meteors; and in front of it, rain and lightning.
// Every star, meteor and bolt is drawn at its true angular position and anti-aliased against the pixel
// footprint (uPix, radians per pixel), so nothing crawls or pops as the camera turns.
import * as THREE from 'three';

/** sky & weather uniforms (written by TimeOfDay and the weather each frame) */
export const SKYU = {
  uMoon: { value: new THREE.Vector3(0, 1, 0) },
  uMoonPhase: { value: Math.PI * 0.85 },   // 0 new, PI full
  uMoonLit: { value: 1 },                  // illuminated fraction
  uCelestial: { value: new THREE.Matrix3() }, // J2000 equatorial -> world
  tStars: { value: null }, tMW: { value: null }, tMoon: { value: null }, tMoonN: { value: null },
  uAfterglow: { value: new THREE.Vector3() },
  uSunR: { value: 0.017 }, uMoonR: { value: 0.024 },
  uAurora: { value: 0 },                   // 0..1
  uMeteor: { value: 0 },                   // 0 = a stray shooting star now and then, 1 = a shower
  uRadiant: { value: new THREE.Vector3(0.3, 0.75, 0.6).normalize() },
  uBolt: { value: new THREE.Vector4(0, 0, 0, 2000) }, // azimuth, seed, brightness, distance (m)
};

export const SKYGLSL = `
uniform vec3 uMoon, uRadiant, uAfterglow;
uniform float uMoonPhase, uSunR, uMoonR, uStarRot, uAurora, uMeteor;
vec3 skyPoints;   // the stars and meteors in the last skyDome(): the composite hides them harder behind cloud

uniform mat3 uCelestial;
uniform float uMoonLit;
uniform sampler2D tStars, tMW, tMoon, tMoonN;

// ESO panorama, galactic equirectangular; dust lanes deepened from the photo's own local contrast
vec3 milkyWay(vec3 d){
  vec3 eq=transpose(uCelestial)*d;
  const mat3 EQ_GAL=mat3(-.0548756,.4941094,-.8676661, -.8734371,-.4448296,-.1980764, -.4838350,.7469822,.4559838);
  vec3 g=EQ_GAL*eq;
  vec2 uv=vec2(.5-atan(g.y,g.x)/TAU, .5-asin(clamp(g.z,-1.,1.))/PI);
  vec3 tex=textureLod(tMW,uv,0.).rgb;
  vec3 wide=textureLod(tMW,uv,2.).rgb, wider=textureLod(tMW,uv,3.5).rgb;
  tex=min(tex, wider*2.+.006);
  tex=max(tex+min(wide-wider,vec3(0.))*.6, 0.);
  vec3 glow=max(tex-vec3(.010,.011,.013),0.);
  float lum=dot(glow,vec3(.2126,.7152,.0722));
  return glow*pow(lum+1e-4,-.15);
}
// extinction through the air mass near the horizon
vec3 airT(float y){ float m=1./(max(y,0.)+.05); return exp(-vec3(.045,.095,.20)*m*.6); }
// curtains: one 2-D ribbon pattern on the ground plane, sampled up a column, so it hangs as sheets
float auroraRibbon(vec2 p){
  float w=p.y*.2+vn(vec2(p.x*.07, uT*.02))*4.2+vn(vec2(p.x*.42+5., uT*.045))*.7;
  float id=floor(w), d=abs(fract(w)-.5);
  float on=smoothstep(.3,.6,hash11(id*3.7+1.));             // not every ribbon is lit
  float rib=smoothstep(.1,.0,d)+.3*smoothstep(.28,.0,d);
  float rays=.25+.75*pow(vn(vec2(p.x*12.+uT*.35, id)),2.);  // vertical rays down the sheet
  return rib*on*rays*(.4+.6*vn(vec2(p.x*.8+uT*.12, id*5.)));
}
vec3 aurora(vec3 rd){
  if(rd.y<.03) return vec3(0.);
  vec3 acc=vec3(0.);
  float jit=hash12(gl_FragCoord.xy);
  const int N=40;
  for(int i=0;i<N;i++){
    float f=(float(i)+jit)/float(N);
    float H=1.+f*1.8;
    vec2 p=rd.xz/rd.y*H*2.2+vec2(0.,-3.);
    float r=auroraRibbon(p);
    float region=smoothstep(-.1,.6,normalize(rd.xz).y)*smoothstep(9.,3.,length(p-vec2(0.,8.))*.6);
    vec3 c=mix(vec3(.10,1.,.42), vec3(.55,.18,.85), smoothstep(.25,.95,f));
    acc+=c*r*region*exp(-f*3.)*(1./float(N));
  }
  return acc*smoothstep(.03,.2,rd.y)*2.6;
}

// shooting stars: a few slots on their own clocks; a shower adds slots and aims them all from the radiant
vec3 meteors(vec3 rd, float px){
  vec3 acc=vec3(0.);
  int n=1+int(uMeteor*9.+.5);
  for(int k=0;k<10;k++){
    if(k>=n) break;
    float fk=float(k);
    float period=mix(22.,4.,uMeteor)*(1.+.31*fk);
    float tt=uT/period+hash11(fk*7.13+.5);
    float id=floor(tt), ph=fract(tt);
    vec3 h=hash33(vec3(id, fk, 3.7));
    float life=(.7+.6*h.x)/period;
    if(ph>life) continue;
    float a=ph/life;
    float az=h.y*TAU, el=.3+.55*h.z;
    vec3 c=vec3(cos(az)*cos(el), sin(el), sin(az)*cos(el));
    float cd=dot(rd,c); if(cd<.8) continue;
    vec3 t;
    if(uMeteor>.5) t=c*dot(c,uRadiant)-uRadiant;                 // away from the radiant
    else t=cross(c, normalize(vec3(h.z-.5, 2., h.x-.5)))+vec3(0.,-.4,0.);
    t=normalize(t-c*dot(t,c));
    vec3 b=cross(c,t);
    vec3 q=rd/cd-c;
    float x=dot(q,t), y=dot(q,b);
    float L=.12+.12*h.x, head=L*a, tail=.05+.06*h.y;
    float along=clamp((x-(head-tail))/tail,0.,1.)*step(x,head+px);
    float w=px*.9;
    float line=exp(-y*y/(w*w))*along*along;
    float headGlow=exp(-(pow(x-head,2.)+y*y)/(w*w*2.5));
    float env=sin(a*PI)*smoothstep(0.,.15,a);
    acc+=(vec3(.85,.95,1.)*line*2.4+vec3(1.,.95,.8)*headGlow*2.5)*env;
  }
  return acc;
}

// the moon: NASA colour and relief maps on a sphere, Lunar-Lambert shading, earthshine
vec4 moonDisc(vec3 rd, float px){
  float r=uMoonR, ma=length(rd-uMoon);
  if(ma>r+px*2.) return vec4(0.);
  vec3 pole=uCelestial*vec3(0.,0.,1.);
  vec3 right=normalize(cross(uMoon, abs(dot(pole,uMoon))>.99?vec3(0.,1.,0.):pole)), up=cross(right,uMoon);
  vec2 p=vec2(dot(rd,right),dot(rd,up))/r; float rr=length(p);
  float cover=clamp((1.-rr)*r/px+.5,0.,1.);
  p/=max(rr,1.);
  vec3 n=vec3(p, sqrt(max(1.-dot(p,p),0.)));
  vec2 uv=vec2(atan(n.x,n.z)/TAU+.5, .5-asin(clamp(n.y,-1.,1.))/PI);
  float lod=max(log2(px/r*512./PI),0.);
  vec3 tex=textureLod(tMoon,uv,lod).rgb;
  float lum=dot(tex,vec3(.2126,.7152,.0722));
  float albedo=.22*pow(lum/.22,1.25);
  vec3 tnt=mix(vec3(1.),tex/max(lum,1e-3),.5);
  vec2 nt=textureLod(tMoonN,uv,lod).rg*2.-1.;
  vec3 tx=normalize(vec3(n.z,0.,-n.x)+vec3(1e-5,0.,0.)), ty=cross(n,tx);
  vec3 nb=normalize(n+tx*nt.x+ty*nt.y);
  // the sun in the disc's frame, from the phase
  vec2 sd=vec2(dot(uSunDir,right),dot(uSunDir,up)); sd=length(sd)>1e-3?normalize(sd):vec2(1.,0.);
  vec3 l=vec3(sd*sin(uMoonPhase), -cos(uMoonPhase));
  float alpha=degrees(acos(clamp(l.z,-1.,1.)));
  float L=clamp(1.-.019*alpha+.000242*alpha*alpha-.00000146*alpha*alpha*alpha,0.,1.);
  float mu0=max(dot(nb,l),0.), mu=max(nb.z,.05);
  float refl=2.*L*mu0/(mu0+mu+1e-4)+(1.-L)*mu0;
  refl*=smoothstep(-.1,.02,dot(n,l));
  float earth=.02*pow(1.-uMoonLit,2.)*(1.-smoothstep(-.05,.1,dot(n,l)));
  vec3 col=vec3(1.,.97,.92)*tnt*albedo*refl*(1.+.35*exp(-alpha/7.))*2.2 + vec3(.7,.82,1.)*albedo*earth;
  col*=mix(vec3(1.,.8,.6),vec3(1.),smoothstep(0.,.35,uMoon.y));
  return vec4(col, cover);
}

// the sun: limb-darkened disc reddened by the air, with a tight glow (the atmosphere draws the wide one)
vec3 sunDisc(vec3 rd, float px){
  float sa=length(rd-uSunDir);
  float vis=smoothstep(-.03,.02,uSunDir.y)*(1.-.97*uOvercast)*smoothstep(-.02,.03,rd.y);
  if(vis<=0.) return vec3(0.);
  float disc=clamp((uSunR-sa)/px+.5,0.,1.);
  float mu=sqrt(max(1.-sa*sa/(uSunR*uSunR),0.));
  vec3 gold=vec3(1.,.74,.34);                  // warm, so it reads against white cloud
  return airT(uSunDir.y)*(gold*disc*(1.-.45*(1.-mu))*34.+gold*(exp(-sa/(uSunR*.8))*1.1+exp(-sa/(uSunR*4.))*.3))*vis;
}

vec3 skyDome(vec3 rd, float px){
  vec3 col=skyAtmos(rd);
  float above=smoothstep(-.02,.03,rd.y);
  // A broad band of light behind the clouds, strongest toward the low sun.
  float toward=max(dot(rd.xz,uSunDir.xz),0.);
  col+=uAfterglow*toward*toward*above*(1.-smoothstep(.1,.52,rd.y));
  float dark=smoothstep(.25,.9,uNight)*(1.-.97*uOvercast);
  vec4 moon=moonDisc(rd,px); moon.a*=above*(1.-.95*uOvercast);
  vec3 T=airT(rd.y);

  // night: milky way and stars, aurora, meteors
  skyPoints=vec3(0.);
  if(uNight>.01 && rd.y>-.02){
    float wash=1.-.55*uMoonLit*smoothstep(-.05,.2,uMoon.y);           // moonlight drowns the faint sky
    col+=milkyWay(rd)*T*dark*wash*.42*smoothstep(-.02,.1,rd.y)*(1.-moon.a);
    skyPoints=(texture(tStars,vUv).rgb*(1.-.3*(1.-wash))*(1.-moon.a)+meteors(rd,px))*dark;
    col+=skyPoints;
    if(uAurora>.01) col+=aurora(rd)*uAurora*dark;
  }

  col+=sunDisc(rd,px);

  // the moon sits behind the air's glow (additive), with a soft aureole
  col+=moon.rgb*moon.a*T*mix(.25,1.,uNight);
  float g=uMoonLit*uNight*above*(1.-.9*uOvercast);
  float out_=max(length(rd-uMoon)-uMoonR,0.);
  col+=vec3(.55,.68,1.)*(exp(-out_/.012)*.05+exp(-out_/.12)*.012)*g*smoothstep(-.02,.1,uMoon.y);

  return col+vec3(.7,.75,.9)*uFlash*.5;
}
`;

// In front of the air: rain streaks on cylinders around the camera, and the lightning bolt.
export const STORMGLSL = `
uniform vec4 uBolt;
// one ring of falling streaks at radius r (m); hidden behind anything nearer than r
vec4 rainLayer(vec3 rd, float r, float tHit, float px, float k){
  float hl=length(rd.xz);
  if(hl<.08) return vec4(0.);
  float t=r/hl;
  if(t>tHit) return vec4(0.);
  float h=rd.y*t;                       // height on the ring, m
  float mpp=px*t;                       // metres per pixel there
  float n=floor(TAU/(px*15.));          // whole columns around the ring (same for every pixel): no seam
  float ang=atan(rd.z,rd.x)/TAU+.5;
  float slant=.12*uWind;
  float speed=8.5+k*.7;
  float cw=TAU*r/n, ch=cw*14.;
  float x=ang*n + h*slant/cw;
  float y=(h+uCam.y*.0+uT*speed)/ch;
  vec2 c=vec2(floor(x), floor(y));
  vec3 hh=hash33(vec3(c, k*13.1));
  if(hh.x>uRain*.55) return vec4(0.);
  float xo=.2+.6*hh.y, yo=fract(y+hh.z);
  float dx=(fract(x)-xo)*cw/mpp;        // pixels across the streak
  float w=max(.9, .0025/mpp);
  float len=.38+.2*hh.z;
  float along=smoothstep(0.,.08,yo)*smoothstep(len,len*.55,yo);
  float a=exp(-dx*dx/(w*w))*along/max(w,1.)*.9;
  return vec4(vec3(a), a);
}
vec3 bolt(vec3 rd, float tHit, float px){
  float I=uBolt.z; if(I<.01) return vec3(0.);
  float D=uBolt.w; if(tHit<D) return vec3(0.);
  float top=atan(950.-uCam.y, D);
  float el=asin(clamp(rd.y,-1.,1.));
  if(el>top || el<-.02) return vec3(0.);
  float da=atan(rd.z,rd.x)-uBolt.x; da=mod(da+PI,TAU)-PI;
  float x=da*cos(el);                         // angular distance across, radians
  float y=el/top;                             // 0 ground .. 1 cloud base
  float s=uBolt.y;
  // jagged: piecewise-straight steps at two scales
  float y1=y*9., y2=y*31.;
  float j1=mix(hash11(floor(y1)+s), hash11(floor(y1)+1.+s), fract(y1))-.5;
  float j2=mix(hash11(floor(y2)+s+40.), hash11(floor(y2)+1.+s+40.), fract(y2))-.5;
  float path=((vn(vec2(y*2.,s))-.5)*.8+j1*.45+j2*.12)*top*.6;
  float w=px*.9;
  float core=exp(-pow((x-path)/w,2.));
  // one branch leaving the trunk partway down
  float yb=.45+.3*hash11(s), yl=yb-.25-.15*hash11(s+1.);
  float pb=path+(yb-y)*top*(.35+.3*hash11(s+2.))*sign(hash11(s+3.)-.5)+(hash11(floor(y*24.)+s+9.)-.5)*.06*top;
  float br=exp(-pow((x-pb)/(w*.8),2.))*step(yl,y)*step(y,yb)*smoothstep(yl,yb,y)*.7;
  float glow=exp(-abs(x-path)/(top*.07))*.2;
  return vec3(.78,.84,1.)*I*((core+br)*7.+glow);
}
`;
