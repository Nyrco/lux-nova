import * as THREE from 'three';
import { G } from '../gfx/pipeline.js';
import { FRAG_LIT, NOISE } from '../gfx/glsl.js';
import { SMOKES, YARD } from './site.js';
import { GND, height } from './terrain.js';
import { rng, clamp } from '../core/util.js';
const { PI, cos, sin, max, min } = Math;

// L'air du chantier : fumées, poussières, pluie, neige, feuilles, oiseaux, flammes, étincelles,
// éboulements.
// Tout est animé par le processeur graphique ; le programme ne pose que des sources et des dates.
const VH =
  `
precision highp float;
precision highp int;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 cameraPosition;
uniform float uTime;
in vec3 position;
` + NOISE;
const BLEND = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};
const ADD = { ...BLEND, blendDst: THREE.OneFactor, blendDstAlpha: THREE.OneFactor };

function inst(P, n, attrs, vert, frag, u = {}, o = BLEND, base = null, order = 60) {
  const geometrie = new THREE.InstancedBufferGeometry();
  const b = base || new THREE.PlaneGeometry(1, 1);
  geometrie.index = b.index;
  geometrie.setAttribute('position', b.attributes.position);
  if (b.attributes.normal) {
    geometrie.setAttribute('normal', b.attributes.normal);
  }

  const table = {};
  for (const cle in attrs) {
    const instancedBufferAttribute = new THREE.InstancedBufferAttribute(
      attrs[cle],
      attrs[cle].length / n,
    );
    instancedBufferAttribute.setUsage(THREE.DynamicDrawUsage);
    geometrie.setAttribute(cle, instancedBufferAttribute);
    table[cle] = instancedBufferAttribute;
  }

  geometrie.instanceCount = n;
  const maillage = new THREE.Mesh(
    geometrie,
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VH + vert,
      fragmentShader: FRAG_LIT + frag,
      uniforms: { ...G, ...u },
      ...o,
    }),
  );
  maillage.frustumCulled = false;
  maillage.renderOrder = order;
  maillage.matrixAutoUpdate = false;
  P.scene.add(maillage);
  return { m: maillage, g: geometrie, A: table, u, n };
}

const f4 = (n) => new Float32Array(n * 4);
const LIT = /* glsl */ `
vec3 lit(vec3 P, float th) {
  vec3 v = normalize(P-cameraPosition);
  float mu = dot(v, uSunDir);
  float ph = .35+1.1*pow(max(mu, 0.), 6.)+.25*th;
  vec3 a = ambientAt(P, vec3(0., 1., 0.)).rgb;
  return a*.85+uSunCol*sunFast(P)*ph*.30;
}
`;

export class Fx {
  constructor(rendu, town, q = 1) {
    this.rendu = rendu;
    this.t = 0;
    const r = (this.r = rng(4021));
    this.wind = { x: 0.9, z: 0.35 };
    const W = (this.uW = { value: new THREE.Vector4(1, 0.4, 0, 0) });
    // ── Fumées : ateliers d'abord, puis foyers des maisons
    const src = [];
    for (const cle in SMOKES) {
      const [x, y, z, s] = SMOKES[cle];
      const point = YARD[cle];
      const cosinus = cos(point.a);
      const n = sin(point.a);
      src.push({ x: point.x + x, y: GND + y, z: point.z + z, s, k: cle });
    }

    this.shop = {};
    const liste = town.placed.filter(
      (element) => element.top && Math.hypot(element.x + 20, element.z) < 330,
    );
    for (let i = 0; i < 46 * q && liste.length; i++) {
      const h = liste[r.int(0, liste.length - 1)];
      src.push({ x: h.x, y: h.top - 0.3, z: h.z, s: 0.3 + r() * 0.2, k: 'ville', s0: r() });
    }

    const NP = 13;
    const n = src.length * NP;
    const a = f4(n);
    const b = f4(n);
    src.forEach((element, i) => {
      (this.shop[element.k] ||= []).push(i);
      for (let j = 0; j < NP; j++) {
        const k = (i * NP + j) * 4;
        a[k] = element.x;
        a[k + 1] = element.y;
        a[k + 2] = element.z;
        a[k + 3] = (j + r() * 0.5) / NP;
        b[k] = element.s;
        b[k + 1] = element.k === 'ville' ? 0 : 0;
        b[k + 2] = r();
        b[k + 3] = element.k === 'chaux' ? 1 : 0;
      }
    });
    this.src = src;
    this.NP = NP;
    this.smoke = inst(
      rendu,
      n,
      { aA: a, aB: b },
      `
in vec4 aA, aB;
uniform vec4 uW;
out vec3 vP;
out vec2 vU;
out float vA, vS;
void main() {
  float L = 9.+4.*aB.z, q = uTime/L+aA.w, t = fract(q), cy = floor(q);
  vS = aB.z*17.+cy*3.7;
  float s = aB.x*(.82+7.4*t);
  vec3 c = aA.xyz;
  float h = (1.-exp(-t*1.55))*(6.+5.*aB.x*2.);
  c.y += h;
  c.xz += uW.xy*(t*t*9.+t*2.)*(1.+.3*sin(vS));
  c.x += sin(vS+t*5.)*.35*t*4.*aB.x;
  c.z += cos(vS*1.7+t*4.)*.3*t*4.*aB.x;
  vec3 f = normalize(cameraPosition-c), rx = normalize(cross(vec3(0., 1., 0.), f)), uy = cross(f, rx);
  float an = vS+t*1.3;
  vec2 p = mat2(cos(an), -sin(an), sin(an), cos(an))*position.xy;
  vP = c+(rx*p.x+uy*p.y)*s*2.;
  vU = position.xy;
  vA = aB.y*smoothstep(0., .025, t)*pow(1.-t, 2.3);
  gl_Position = vA<.004?vec4(0., 0., 9., 1.):projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      `
in vec3 vP;
in vec2 vU;
in float vA, vS;
${LIT} void main() {
  float d = length(vU)*2.;
  vec2 q = vU*2.4+vS;
  float n = fbm(q+vec2(0., uTime*.12))*.9+fbm(q*2.7-vS)*.35;
  float a = smoothstep(1., .15, d+(n-.55)*.9)*min(1., vA*1.25);
  if (a<.004)discard;
  vec3 c = vec3(.80, .79, .78)*lit(vP, 1.-d);
  c = applyFog(c, vP);
  oCol = vec4(c*a, a);
}
`,
      { uW: W },
    );
    // ── Poussières (réserve tournante)
    this.nd = 120;
    this.di = 0;
    this.dust = inst(
      rendu,
      this.nd,
      { aA: f4(this.nd), aB: f4(this.nd), aC: f4(this.nd) },
      `
in vec4 aA, aB, aC;
uniform vec4 uW;
out vec3 vP;
out vec2 vU;
out vec3 vC;
out float vA, vS;
void main() {
  float t = (uTime-aA.w)/max(aB.w, .01);
  if (aA.w<=0.||t<0.||t>1.) {
    gl_Position = vec4(0., 0., 9., 1.);
    return;
  }
  vS = aC.w*31.;
  float e = 1.-pow(1.-t, 3.);
  vec3 c = aA.xyz+aB.xyz*e+vec3(uW.x, 0., uW.y)*t*t*2.;
  float s = aC.w>1.?(aC.w-1.)*(.35+1.1*e):aC.w*(.35+1.1*e);
  vec3 f = normalize(cameraPosition-c), rx = normalize(cross(vec3(0., 1., 0.), f)), uy = cross(f, rx);
  float an = vS+t;
  vec2 p = mat2(cos(an), -sin(an), sin(an), cos(an))*position.xy;
  vP = c+(rx*p.x+uy*p.y)*s*2.;
  vU = position.xy;
  vC = aC.xyz;
  vA = smoothstep(0., .06, t)*pow(1.-t, 1.6);
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      `
in vec3 vP, vC;
in vec2 vU;
in float vA, vS;
${LIT} void main() {
  float d = length(vU)*2.;
  float n = fbm(vU*3.2+vS)+.4*fbm(vU*8.-vS);
  float a = smoothstep(1., .1, d+(n-.6)*.9)*min(1., vA*1.1)*smoothstep(${(GND - 0.05).toFixed(2)}, ${(GND + 0.5).toFixed(2)}, vP.y);
  if (a<.004)discard;
  vec3 c = vC*lit(vP, .6);
  c = applyFog(c, vP);
  oCol = vec4(c*a, a);
}
`,
      { uW: W },
    );
    // ── Précipitations dans une boîte qui suit la caméra ; les zones couvertes restent au sec
    const np = Math.round(5200 * q);
    const pa = f4(np);
    for (let i = 0; i < np * 4; i++) {
      pa[i] = r();
    }

    this.cover = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, -99)) };
    this.rain = inst(
      rendu,
      np,
      { aA: pa },
      `
in vec4 aA;
uniform vec4 uW, uFall;
uniform vec4 uCover[6], uAbri;
out vec3 vP;
out vec2 vU;
flat out float vK;
void main() {
  float md = uFall.z>0.&&aA.w>1.-uFall.z?2.:(uFall.y>uFall.x?1.:0.);
  float den = md>1.5?1.:max(uFall.x, uFall.y);
  vK = md;
  vec3 B = md<.5?vec3(26., 20., 26.):vec3(46., 28., 46.);
  float v = md<.5?15.:md<1.5?1.5:1.1;
  vec3 q = aA.xyz*B;
  q.y -= uTime*v*(.8+.4*fract(aA.w*7.));
  float w = md<.5?.18:md<1.5?1.:1.4;
  q.x += uTime*uW.x*w*1.2;
  q.z += uTime*uW.y*w*1.2;
  if (md>.5) {
    q.x += sin(uTime*(.6+aA.w)+aA.x*40.)*(md>1.5?1.1:.45);
    q.z += cos(uTime*(.5+aA.w)+aA.y*40.)*(md>1.5?1.1:.45);
  }
  vec3 o = cameraPosition-B*.5;
  vec3 p = o+mod(q-o, B);
  bool dry = fract(aA.w*13.7)>den||p.y<${(GND + 0.02).toFixed(2)};
  for (int i = 0; i<5; i++) {
    vec4 c = uCover[i];
    if (p.x>c.x&&p.x<c.y&&abs(p.z)<c.z&&p.y<c.w)dry = true;
  }
  {
    vec4 c = uCover[5];
    float rz = p.x>c.y?length(p.xz-vec2(c.y, 0.)):abs(p.z);
    if (p.x>c.x&&rz>6.1&&rz<c.z&&p.y<c.w)dry = true;
  }
  {
    vec2 d = abs(p.xz-uAbri.xy);
    if (d.x<uAbri.z&&d.y<uAbri.w&&p.y<1.30+max(0., uAbri.w-.52-d.y)*1.06)dry = true;
  }
  if (dry) {
    gl_Position = vec4(0., 0., 9., 1.);
    return;
  }
  vec3 f = normalize(cameraPosition-p);
  vec3 up = md<.5?normalize(vec3(uW.x*.05, 1., uW.y*.05)):normalize(vec3(sin(uTime*2.+aA.x*50.), cos(uTime*1.7+aA.y*50.), sin(uTime*1.3+aA.z*50.)));
  if (md>.5&&md<1.5)up = vec3(0., 1., 0.);
  vec3 rx = normalize(cross(up, f));
  if (md>.5&&md<1.5)up = cross(f, rx);
  vec2 s = md<.5?vec2(.0085, .62):md<1.5?vec2(.034+.03*aA.w):vec2(.05, .08);
  float dc = distance(cameraPosition, p);
  s *= 1.+dc*.03;
  vP = p+rx*position.x*s.x*2.+up*position.y*s.y;
  vU = position.xy;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      `
in vec3 vP;
in vec2 vU;
flat in float vK;
${LIT} void main() {
  float a;
  vec3 c;
  if (vK<.5) {
    a = (1.-abs(vU.x)*2.)*(1.-abs(vU.y)*1.7)*.40;
    c = vec3(.95)*lit(vP, .3)*1.4;
  } else if (vK<1.5) {
    a = smoothstep(.5, .12, length(vU))*.92;
    c = vec3(.95)*lit(vP, .8)*1.05;
  } else {
    a = step(length(vU*vec2(1.6, 1.)), .5);
    c = mix(vec3(.42, .20, .05), vec3(.55, .38, .08), fract(vP.x))*lit(vP, .5);
  }
  a *= vK<.5?smoothstep(1.2, 5., distance(cameraPosition, vP)):smoothstep(.6, 2., distance(cameraPosition, vP));
  if (a<.01)discard;
  oCol = vec4(c*a, a);
}
`,
      {
        uW: W,
        uFall: { value: new THREE.Vector4() },
        uCover: this.cover,
        uAbri: (this.abri = { value: new THREE.Vector4(0, 0, -1, -1) }),
      },
      BLEND,
      null,
      70,
    );
    // ── Éclats de pluie au sol
    this.ng = Math.round(170 * min(1, q + 0.4));
    this.gi = 0;
    this.gout = inst(
      rendu,
      this.ng,
      { aA: f4(this.ng) },
      `
in vec4 aA;
out vec3 vP;
out vec2 vU;
flat out float vT;
void main() {
  float t = (uTime-aA.w)/.24;
  if (aA.w<=0.||t<0.||t>1.) {
    gl_Position = vec4(0., 0., 9., 1.);
    return;
  }
  vT = t;
  vec3 f = normalize(cameraPosition-aA.xyz), rx = normalize(cross(vec3(0., 1., 0.), f));
  float dc = distance(cameraPosition, aA.xyz), s = .034*(1.+dc*.13)*(.7+.6*fract(aA.x*13.));
  vU = vec2(position.x*2., position.y+.5);
  vP = aA.xyz+rx*position.x*s*2.+vec3(0., (position.y+.5)*s*1.1+.004, 0.);
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      `
in vec3 vP;
in vec2 vU;
flat in float vT;
${LIT} void main() {
  float h = 3.2*vT*(1.-vT), R = .18+.62*vT+.22*vU.y, a = smoothstep(.30, .02, abs(abs(vU.x)-R))*step(vU.y, h)*(1.-.5*vU.y);
  a += smoothstep(.32, .05, length(vec2(vU.x, (vU.y-h*.9)*1.2)))*step(vT, .6)*.8;
  a *= (1.-vT)*.52;
  if (a<.02)discard;
  vec3 c = vec3(1.)*lit(vP, .4)*1.35;
  oCol = vec4(c*a, a);
}
`,
      {},
      BLEND,
      null,
      71,
    );
    // ── Oiseaux : choucas et pigeons autour des tours
    const nb = Math.round(46 * q);
    const ba = f4(nb);
    const bb = f4(nb);
    for (let i = 0; i < nb; i++) {
      const fl = i % 5;
      ba[i * 4] = [0, -56, 22, 60, -30][fl] + (r() - 0.5) * 16;
      ba[i * 4 + 1] = [44, 58, 40, 30, 34][fl] + (r() - 0.5) * 9;
      ba[i * 4 + 2] = [0, 0, 0, 90, -90][fl] + (r() - 0.5) * 16;
      ba[i * 4 + 3] = r() * 6.28;
      bb[i * 4] = 13 + r() * 26;
      bb[i * 4 + 1] = (r() < 0.5 ? -1 : 1) * (7 + r() * 4);
      bb[i * 4 + 2] = r();
      bb[i * 4 + 3] = r() < 0.6 ? 0.16 : 0.42;
    }

    const wing = new THREE.BufferGeometry();
    wing.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          0, 0, 0.16, 0, 0, -0.22, 0.3, 0, -0.02, 0.3, 0, -0.02, 0, 0, -0.22, 0.62, 0, -0.14, 0, 0,
          0.16, -0.3, 0, -0.02, 0, 0, -0.22, -0.3, 0, -0.02, -0.62, 0, -0.14, 0, 0, -0.22, 0, 0.02,
          0.3, 0.05, 0, 0, -0.05, 0, 0, 0, 0.02, -0.42, -0.07, 0, 0, 0.07, 0, 0,
        ]),
        3,
      ),
    );
    wing.setIndex([...Array(18).keys()]);
    this.birds = inst(
      rendu,
      nb,
      { aA: ba, aB: bb },
      `
in vec4 aA, aB;
uniform float uOn;
out vec3 vP;
out float vC;
void main() {
  float w = aB.y/aB.x, an = aA.w+uTime*w*(1.+.1*sin(uTime*.13+aA.w*3.));
  float R = aB.x*(1.+.22*sin(uTime*.21+aB.z*9.));
  vec3 c = aA.xyz+vec3(cos(an)*R, sin(uTime*.33+aB.z*20.)*3.5, sin(an)*R);
  vec3 f = normalize(vec3(-sin(an), .12*cos(uTime*.33+aB.z*20.), cos(an))*sign(w)), r = normalize(cross(vec3(0., 1., 0.), f)), u = cross(f, r);
  float bank = .45*sign(w);
  vec3 r2 = r*cos(bank)+u*sin(bank), u2 = u*cos(bank)-r*sin(bank);
  float gl = smoothstep(.2, .6, sin(uTime*.7+aB.z*40.)), fl = sin(uTime*(17.+5.*aB.z)+aB.z*30.)*(1.-gl)*.9+gl*.18;
  vec3 q = position;
  float ax = abs(q.x);
  q.y += ax*fl;
  q.x *= 1.-.25*abs(fl);
  vP = c+(r2*q.x+u2*q.y+f*q.z)*.62;
  vC = aB.w;
  gl_Position = uOn<.5?vec4(0., 0., 9., 1.):projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      `
in vec3 vP;
in float vC;
${LIT}void main() {
  vec3 c = vec3(vC*.45)*lit(vP, .4);
  c = applyFog(c, vP);
  oCol = vec4(c, 1.);
}
`,
      { uOn: { value: 1 } },
      { side: THREE.DoubleSide },
      wing,
      5,
    );
    // ── Flammes, cierges, torches, halo
    this.nf = 90;
    this.fl = inst(
      rendu,
      this.nf,
      { aA: f4(this.nf) },
      `
in vec4 aA;
out vec2 vU;
out float vS;
flat out float vG;
out vec3 vP;
void main() {
  float s = abs(aA.w);
  vG = step(aA.w, 0.);
  if (s<.001) {
    gl_Position = vec4(0., 0., 9., 1.);
    return;
  }
  vS = fract(aA.x*7.13+aA.z*3.71)*20.;
  vec3 f = normalize(cameraPosition-aA.xyz);
  f.y *= .25;
  f = normalize(f);
  vec3 rx = normalize(cross(vec3(0., 1., 0.), f)), uy = cross(f, rx);
  vU = position.xy*vec2(2.6, 2.9)+vec2(0., .5);
  vP = aA.xyz+(rx*vU.x+uy*vU.y)*s+f*min(.05, s*.5);
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      `
in vec2 vU;
in float vS;
flat in float vG;
in vec3 vP;
void main() {
  float y = vU.y, t = uTime*1.6+vS;
  float n = vnoise(vec2(vU.x*3.+vS, y*2.6-t*2.4))-.5, x = vU.x+n*.34*y;
  float w = .34*sqrt(max(y+.12, 0.))*exp(-y*1.35)*1.5;
  float f = smoothstep(w, w*.25, abs(x))*smoothstep(-.12, .05, y)*smoothstep(1.7, .6, y+n*.5);
  float fk = .86+.14*sin(t*7.)*sin(t*3.1);
  vec3 c = mix(vec3(1., .30, .04), vec3(1., .72, .30), f)*f*7.;
  float h = exp(-dot(vU-vec2(0., .35), vU-vec2(0., .35))*3.2)*.22;
  c += vec3(1., .42, .10)*h*fk*smoothstep(1.3, .7, length(vU-vec2(0., .35)));
  if (vG>.5)c = mix(c.ggg*mix(vec3(.12, .95, .50), vec3(.66, 1.12, .34), f), c, .08+.62*smoothstep(.62, .02, y+n*.3));
  oCol = vec4(c*fk, 0.);
}
`,
      {},
      ADD,
      null,
      80,
    );
    // Halo posé au sol : lueur d'un feu
    this.nh = 26;
    this.halo = inst(
      rendu,
      this.nh,
      { aA: f4(this.nh) },
      `
in vec4 aA;
out vec2 vU;
out float vS;
void main() {
  vS = aA.x;
  vU = position.xy*2.;
  vec3 p = vec3(aA.x+position.x*aA.w*2., aA.y, aA.z+position.y*aA.w*2.);
  gl_Position = aA.w<.01?vec4(0., 0., 9., 1.):projectionMatrix*viewMatrix*vec4(p, 1.);
}
`,
      `
in vec2 vU;
in float vS;
uniform float uK;
void main() {
  float d = dot(vU, vU);
  float fk = .88+.12*sin(uTime*9.+vS)*sin(uTime*5.3+vS*2.);
  float a = pow(max(0., 1.-d), 2.2)*fk*uK;
  oCol = vec4(vec3(1., .44, .13)*a*.10, 0.);
}
`,
      { uK: { value: 0 } },
      {
        ...ADD,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      },
      null,
      55,
    );
    // ── Étincelles de la forge
    const ns = 42;
    const sa = f4(ns);
    for (let i = 0; i < ns * 4; i++) {
      sa[i] = r();
    }

    this.spark = inst(
      rendu,
      ns,
      { aA: sa },
      `
in vec4 aA;
uniform vec4 uAt;
out vec2 vU;
out float vA;
void main() {
  float T = .95, q = uTime/T+floor(aA.w*3.)*.0, t = fract(q)*T-.02*aA.x;
  vec3 v = vec3((aA.x-.5)*3.4, 1.2+2.2*aA.y, (aA.z-.5)*3.4+.6);
  vec3 p = uAt.xyz+v*t+vec3(0., -4.9, 0.)*t*t;
  vA = uAt.w*(1.-smoothstep(.25, .6, t))*step(0., t)*step(aA.w, .8);
  vec3 f = normalize(cameraPosition-p), d = normalize(v+vec3(0., -9.8, 0.)*t), rx = normalize(cross(d, f));
  vU = position.xy;
  p += rx*position.x*.018+d*position.y*.10;
  gl_Position = vA<.01||p.y<${GND.toFixed(2)}?vec4(0., 0., 9., 1.):projectionMatrix*viewMatrix*vec4(p, 1.);
}
`,
      `
in vec2 vU;
in float vA;
void main() {
  oCol = vec4(vec3(1., .55, .18)*14.*vA*(1.-abs(vU.x)*1.6), 0.);
}
`,
      { uAt: { value: new THREE.Vector4(YARD.forge.x - 0.3, GND + 0.86, YARD.forge.z + 0.2, 0) } },
      ADD,
      null,
      81,
    );
    // ── Éboulement : blocs en chute libre
    this.nr = 90;
    const cube = new THREE.BoxGeometry(1, 1, 1);
    this.rock = inst(
      rendu,
      this.nr,
      { aA: f4(this.nr), aB: f4(this.nr) },
      `
in vec3 normal;
in vec4 aA, aB;
uniform float uY;
out vec3 vP, vN;
void main() {
  float t = uTime-aA.w;
  if (aA.w<=0.||t<0.||t>14.) {
    gl_Position = vec4(0., 0., 9., 1.);
    return;
  }
  float g = 9.81, y0 = aA.y-uY-.2, vy = aB.y, th = (vy+sqrt(max(vy*vy+2.*g*y0, 0.)))/g, s = min(t, th);
  vec3 c = aA.xyz+vec3(aB.x, 0., aB.z)*s*(1.+.0*t);
  c.y = aA.y+vy*s-.5*g*s*s;
  float b = max(0., t-th);
  if (b>0.&&b<.5)c.y += max(0., 1.9*b-3.8*b*b)*.7;
  c.xz += vec2(aB.x, aB.z)*.35*(1.-exp(-b*3.));
  float an = (s+.25*(1.-exp(-b*4.)))*(2.+aB.w*4.);
  vec3 ax = normalize(vec3(sin(aB.w*30.), .4, cos(aB.w*50.)));
  float ca = cos(an), sa = sin(an);
  vec3 sz = vec3(.5+.5*fract(aB.w*7.), .3+.2*fract(aB.w*11.), .34)*(1.-smoothstep(11., 14., t));
  vec3 q = position*sz, n = normal;
  q = q*ca+cross(ax, q)*sa+ax*dot(ax, q)*(1.-ca);
  n = n*ca+cross(ax, n)*sa+ax*dot(ax, n)*(1.-ca);
  vP = c+q;
  vN = n;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      `
in vec3 vP, vN;
void main() {
  Surf s;
  s.P = vP;
  s.N = s.Ng = normalize(vN);
  s.V = normalize(cameraPosition-vP);
  s.alb = vec3(.60, .54, .43)*(.8+.3*vnoise(vP.xz*9.));
  s.rough = .9;
  s.f0 = .03;
  s.metal = 0.;
  s.ao = 1.;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
      { uY: { value: 0 } },
      { side: THREE.FrontSide },
      cube,
      4,
    );
    this.flames = [];
    this.halos = [];
  }

  /** Bouffée de poussière. c : teinte ; s : taille ; v : dérive. */
  /** L'air redevient clair d'un coup (après une page). */
  vide() {
    const a = this.dust.A.aA;
    for (let i = 0; i < this.nd; i++) {
      a.setW(i, -99);
    }

    a.needsUpdate = true;
  }

  puff(x, y, z, s = 1, c = [0.62, 0.56, 0.45], v = [0, 0.5, 0], life = 2.4) {
    const i = (this.di = (this.di + 1) % this.nd);
    const { aA, aB, aC } = this.dust.A;
    aA.setXYZW(i, x, y, z, G.uTime.value + 1e-3);
    aB.setXYZW(i, v[0], v[1], v[2], life);
    aC.setXYZW(i, c[0], c[1], c[2], s);
    aA.needsUpdate = aB.needsUpdate = aC.needsUpdate = true;
  }

  /** Effondrement : blocs et nuage. */
  fall(x, y, z, rx, rz, floor = 0, n = 90) {
    const { aA, aB } = this.rock.A;
    const alea = this.r;
    const t = G.uTime.value;
    this.rock.u.uY.value = floor;
    for (let i = 0; i < min(n, this.nr); i++) {
      aA.setXYZW(
        i,
        x + (alea() - 0.5) * 2 * rx,
        y + (alea() - 0.5) * 2,
        z + (alea() - 0.5) * 2 * rz,
        t + alea() * 1.1 + 0.01,
      );
      aB.setXYZW(i, (alea() - 0.5) * 2.4, -alea() * 2, (alea() - 0.5) * 2.4, alea());
    }

    aA.needsUpdate = aB.needsUpdate = true;
    for (let i = 0; i < 34; i++) {
      const angle = alea() * 6.28;
      const d = alea();
      setTimeout(
        () =>
          this.puff(
            x + cos(angle) * rx * d,
            floor + alea() * 3,
            z + sin(angle) * rz * d,
            3 + alea() * 4,
            [0.66, 0.61, 0.52],
            [cos(angle) * 5, 1.5 + alea() * 4, sin(angle) * 5],
            6 + alea() * 5,
          ),
        900 + alea() * 1500,
      );
    }
  }

  /**
   * Liste des feux : [x, y, z, taille, halo]. Une taille négative donne une flamme verte (le
   * cuivre).
   */
  setFlames(liste) {
    const a = this.fl.A.aA;
    const h = this.halo.A.aA;
    let k = 0;
    for (let i = 0; i < this.nf; i++) {
      const f = liste[i];
      if (f) {
        a.setXYZW(i, f[0], f[1], f[2], f[3]);
        if (f[4] && k < this.nh) {
          h.setXYZW(k++, f[0], f[5] ?? GND + 0.04, f[2], f[4]);
        }
      } else {
        a.setXYZW(i, 0, 0, 0, 0);
      }
    }

    for (; k < this.nh; k++) {
      h.setXYZW(k, 0, 0, 0, 0);
    }

    a.needsUpdate = h.needsUpdate = true;
    this.fl.g.instanceCount = max(1, min(liste.length, this.nf));
  }

  /** Active une source de fumée (0..1). ville : part des foyers allumés. */
  setSmoke(k, v) {
    const { aB } = this.smoke.A;
    let ch = false;
    for (const i of this.shop[k] || []) {
      const w = k === 'ville' ? clamp((v - this.src[i].s0) * 6) * 0.7 : v;
      for (let j = 0; j < this.NP; j++) {
        const q = i * this.NP + j;
        if (Math.abs(aB.getY(q) - w) > 0.02) {
          aB.setY(q, w);
          ch = true;
        }
      }
    }

    if (ch) {
      aB.needsUpdate = true;
    }
  }

  goutte(x, y, z) {
    const i = (this.gi = (this.gi + 1) % this.ng);
    const { aA } = this.gout.A;
    aA.setXYZW(i, x, y, z, G.uTime.value + 1e-3);
    aA.needsUpdate = true;
  }

  /** w : { pluie, neige, feuilles, vent, dir } ; nuit 0..1 */
  update(dt, w, night) {
    const value = this.uW.value;
    const dir = w.dir ?? 0.4;
    value.set(cos(dir) * w.vent, sin(dir) * w.vent, 0, 0);
    this.rain.u.uFall.value.set(w.pluie, w.neige, w.feuilles || 0, 0);
    this.rain.m.visible = w.pluie > 0.01 || w.neige > 0.01 || w.feuilles > 0.01;
    this.gout.m.visible = w.pluie > 0.04;
    this.birds.u.uOn.value = night < 0.5 && w.pluie < 0.3 ? 1 : 0;
    this.halo.u.uK.value = clamp(night * 1.3);
    this.halo.m.visible = night > 0.02;
  }
}
