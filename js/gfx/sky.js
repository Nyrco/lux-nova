import * as THREE from 'three';
import { Pass, rt } from './pass.js';
import { NOISE } from './glsl.js';
import { clamp, lerp, smooth } from '../core/util.js';

// Atmosphère physique (diffusion de Rayleigh et de Mie, ozone), nuages volumétriques amortis sur
// plusieurs images,
// éphémérides solaires pour la latitude de l'Île-de-France.
const Re = 6360e3;
const Ra = 6440e3;
const HR = 8000;
const HM = 1200;
const bR = [5.802e-6, 13.558e-6, 33.1e-6];
const bO = [0.65e-6, 1.881e-6, 0.085e-6];
const E0 = 15;

const ATMO = /* glsl */ `
const float Re = 6360e3, Ra = 6440e3, HR = 8000., HM = 1200.;
const vec3 bR = vec3(5.802e-6, 13.558e-6, 33.1e-6), bO = vec3(.65e-6, 1.881e-6, .085e-6);
uniform float uMie;
float sph(vec3 o, vec3 d, float R) {
  float b = dot(o, d), c = dot(o, o)-R*R, h = b*b-c;
  return h<0.?-1.:-b+sqrt(h);
}
vec3 dens(float h) {
  return vec3(exp(-h/HR), exp(-h/HM), max(0., 1.-abs(h-25e3)/15e3));
}
vec3 ext(vec3 od) {
  return bR*od.x+uMie*1.11*od.y+bO*od.z;
}
vec3 sunT(vec3 p, vec3 s) {
  float t = sph(p, s, Ra);
  float dt = t/8.;
  vec3 od = vec3(0.);
  for (int i = 0; i<8; i++) {
    vec3 q = p+s*(dt*(float(i)+.5));
    od += dens(length(q)-Re)*dt;
  }
  float g = dot(p, s), hh = length(p);
  float hor = -sqrt(max(0., 1.-(Re*Re)/(hh*hh)));
  return exp(-ext(od))*smoothstep(-.02, .02, g/hh-hor);
}
vec3 atmo(vec3 d, vec3 s, out vec3 tr) {
  vec3 o = vec3(0., Re+200., 0.);
  d.y = max(d.y, .002);
  d = normalize(d);
  float t = sph(o, d, Ra);
  const int N = 18;
  float mu = dot(d, s);
  float pR = .0596831*(1.+mu*mu);
  float g = .78;
  float pM = .1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu, 1.5));
  vec3 od = vec3(0.), L = vec3(0.);
  float pt = 0.;
  for (int i = 0; i<N; i++) {
    float x = (float(i)+1.)/float(N);
    float nt = t*x*x;
    float dt = nt-pt;
    vec3 q = o+d*(pt+dt*.5);
    pt = nt;
    float h = length(q)-Re;
    vec3 de = dens(h);
    od += de*dt;
    vec3 T = exp(-ext(od-de*dt*.5));
    vec3 st = sunT(q, s);
    float ms = .055*smoothstep(-.18, .3, s.y);
    L += T*dt*(bR*de.x*(pR*st+ms*vec3(.9, 1., 1.05))+uMie*de.y*(pM*st+ms));
  }
  tr = exp(-ext(od));
  return L*${E0.toFixed(1)};
}
`;

/**
 * Le modèle à diffusion simple rend un ciel trop saturé pour éclairer : on garde la couleur du
 * dôme, on tempère celle de sa lumière.
 */
export const CIEL_SAT = 0.62;
// Même modèle côté processeur (couleur du soleil, harmoniques sphériques de l'ambiante)
const sphJ = (ox, oy, oz, dx, dy, dz, R) => {
  const b = ox * dx + oy * dy + oz * dz;
  const c = ox * ox + oy * oy + oz * oz - R * R;
  const h = b * b - c;
  return h < 0 ? -1 : -b + Math.sqrt(h);
};

function sunTrans(ox, oy, oz, point, mie, out) {
  const t = sphJ(ox, oy, oz, point.x, point.y, point.z, Ra);
  const dt = t / 8;
  let r = 0;
  let m = 0;
  let o = 0;
  for (let i = 0; i < 8; i++) {
    const k = dt * (i + 0.5);
    const h = Math.hypot(ox + point.x * k, oy + point.y * k, oz + point.z * k) - Re;
    r += Math.exp(-h / HR) * dt;
    m += Math.exp(-h / HM) * dt;
    o += Math.max(0, 1 - Math.abs(h - 25e3) / 15e3) * dt;
  }

  const distance = Math.hypot(ox, oy, oz);
  const g = (ox * point.x + oy * point.y + oz * point.z) / distance;
  const hor = -Math.sqrt(Math.max(0, 1 - (Re * Re) / (distance * distance)));
  const v = smooth(-0.02, 0.02, g - hor);
  for (let c = 0; c < 3; c++) {
    out[c] = Math.exp(-(bR[c] * r + mie * 1.11 * m + bO[c] * o)) * v;
  }

  return out;
}

const _st = [0, 0, 0];

function atmoJ(dx, dy, dz, point, mie, out) {
  dy = Math.max(dy, 0.01);
  const distance = Math.hypot(dx, dy, dz);
  dx /= distance;
  dy /= distance;
  dz /= distance;
  const oy = Re + 200;
  const t = sphJ(0, oy, 0, dx, dy, dz, Ra);
  const nombre = 10;
  const mu = dx * point.x + dy * point.y + dz * point.z;
  const g = 0.78;
  const pR = 0.0596831 * (1 + mu * mu);
  const pM =
    (0.1193662 * ((1 - g * g) * (1 + mu * mu))) /
    ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
  let r = 0;
  let m = 0;
  let o = 0;
  let pt = 0;
  out[0] = out[1] = out[2] = 0;
  const ms = 0.055 * smooth(-0.18, 0.3, point.y);
  const mc = [0.9, 1, 1.05];
  for (let i = 0; i < nombre; i++) {
    const x = (i + 1) / nombre;
    const nt = t * x * x;
    const dt = nt - pt;
    const k = pt + dt * 0.5;
    pt = nt;
    const px = dx * k;
    const py = oy + dy * k;
    const pz = dz * k;
    const h = Math.hypot(px, py, pz) - Re;
    const dr = Math.exp(-h / HR);
    const dm = Math.exp(-h / HM);
    const dO = Math.max(0, 1 - Math.abs(h - 25e3) / 15e3);
    const r2 = r + dr * dt * 0.5;
    const m2 = m + dm * dt * 0.5;
    const o2 = o + dO * dt * 0.5;
    r += dr * dt;
    m += dm * dt;
    o += dO * dt;
    sunTrans(px, py, pz, point, mie, _st);
    for (let c = 0; c < 3; c++) {
      out[c] +=
        Math.exp(-(bR[c] * r2 + mie * 1.11 * m2 + bO[c] * o2)) *
        dt *
        (bR[c] * dr * (pR * _st[c] + ms * mc[c]) + mie * dm * (pM * _st[c] + ms));
    }
  }

  for (let c = 0; c < 3; c++) {
    out[c] *= E0;
  }

  return out;
}

const CLOUD_NOISE = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 o;
uniform float uZ;
vec3 h3(vec3 p, float n) {
  p = mod(p, n);
  p = fract(p*vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
float gn(vec3 p, float n) {
  vec3 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
#define G(a) dot(h3(i+a,n)*2.-1.,f-a)
  return mix(mix(mix(G(vec3(0, 0, 0)), G(vec3(1, 0, 0)), u.x), mix(G(vec3(0, 1, 0)), G(vec3(1, 1, 0)), u.x), u.y), mix(mix(G(vec3(0, 0, 1)), G(vec3(1, 0, 1)), u.x), mix(G(vec3(0, 1, 1)), G(vec3(1, 1, 1)), u.x), u.y), u.z);
}
float wo(vec3 p, float n) {
  vec3 i = floor(p), f = fract(p);
  float d = 1.;
  for (int x = -1; x<=1; x++)for(int y = -1; y<=1; y++)for(int z = -1; z<=1; z++) {
    vec3 g = vec3(x, y, z);
    vec3 r = g+h3(i+g, n)-f;
    d = min(d, dot(r, r));
  }
  return 1.-sqrt(d);
}
void main() {
  vec3 p = vec3(vUv.x, uZ, vUv.y);
  float pe = 0., a = .5;
  for (float f = 4.; f<40.; f *= 2.) {
    pe += a*gn(p*f, f);
    a *= .5;
  }
  pe = clamp(pe*1.15+.5, 0., 1.);
  float w1 = wo(p*4., 4.)*.6+wo(p*8., 8.)*.3+wo(p*16., 16.)*.1;
  float w2 = wo(p*8., 8.)*.55+wo(p*16., 16.)*.3+wo(p*32., 32.)*.15;
  float r = clamp(mix(pe, w1, .45)*1.15-.03, 0., 1.);
  o = vec4(r, w2, pe, w1);
}
`;

const CHAMP = /* glsl */ `
// Des champs de cumulus et des trouées : une carte du temps à grande échelle règle la couverture et la hauteur des sommets.
float champ(vec2 q, float c, out float w) {
  w = texture(uC3, vec3(q.x/36000., .61, q.y/36000.)).b*.6+texture(uC3, vec3(q.y/15500.+.37, .13, q.x/15500.)).b*.4-.5;
  return c+w*1.25*(1.-abs(2.*c-1.));
}
`;

/** Ombre des nuages au sol, sur six kilomètres : le même champ, projeté selon le soleil. */
const OMBRE_FRAG = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;
in vec2 vUv;
layout(location = 0) out vec4 o;
uniform highp sampler3D uC3;
uniform vec3 uSun;
uniform vec4 uCl;
${CHAMP}void main() {
  vec2 q = (vUv-.5)*6000.+uSun.xz*(1650./max(uSun.y, .15))+uCl.yz;
  float w, cov = champ(q, uCl.x, w);
  float b = texture(uC3, vec3(q.x/9400., .36, q.y/9400.)).r;
  float d = clamp((b-(1.-cov)-.03)/.17, 0., 1.);
  o = vec4(d*d*(3.-2.*d));
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;
in vec2 vUv;
layout(location = 0) out vec4 o;
${NOISE}${ATMO} uniform vec3 uSun, uMoon, uMoonCol, uSunC, uAmb;
uniform highp sampler3D uC3;
uniform sampler2D uLut;
uniform vec4 uCl;
uniform vec3 uClP;
uniform float uNight, uFrame, uVoile, uMix, uCalc;
uniform sampler2D uPrev;
// uCl: couverture, dx, dz, densité ; uClP: base, sommet, cirrus
vec3 lut(vec3 d) {
  return textureLod(uLut, hemiOct(d), 0.).rgb;
}
${CHAMP}float cl(vec3 p, float h, bool det) {
  vec2 q = p.xz+uCl.yz;
  float w, cov = champ(q, uCl.x, w);
  float y = h/clamp(.42+w*2.1+(uCl.x-.4)*.9, .20, 1.);
  if (y>1.)return 0.;
  float b = texture(uC3, vec3(q.x/9400., .32+h*.19, q.y/9400.)).r;
  float g = smoothstep(0., .11, h)*(1.-.94*smoothstep(.12, 1., y));
  float d = sat((b-(1.-cov)-(1.-g)*.27)/.21);
  if (det&&d>0.) {
    float e = texture(uC3, vec3(q.x/1850., h*.95+.1, q.y/1850.)).g, e2 = texture(uC3, vec3(q.x/560.+.2, h*3.2, q.y/560.)).g;
    float k = 1.-d*d;
    d = sat((d-(1.-e)*.62*k-(1.-e2)*.26*k)*1.25);
  }
  return d*uCl.w;
}
float hg(float m, float g) {
  return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*m, 1.5));
}
void main() {
  vec3 d = hemiOctDir(vUv);
  vec3 col = lut(d)*(1.-.95*uVoile);
  // cirrus
  float c0 = 0.;
  {
    float t = 9000./max(d.y, .04);
    vec2 q = (d.xz*t+uCl.yz*.4)/26000.;
    vec2 w = vec2(texture(uC3, vec3(q.x*.7, .1, q.y*.7)).b, texture(uC3, vec3(q.x*.7, .6, q.y*.7)).b)-.5;
    float n = texture(uC3, vec3(q.x*.9+w.x*.35, .8, q.y*3.1+w.y*.3)).b*.6+texture(uC3, vec3(q.x*2.8+w.x, .2, q.y*7.3)).b*.4;
    c0 = smoothstep(.5, .85, n)*uClP.z*smoothstep(.02, .22, d.y)*mix(smoothstep(.44, .66, texture(uC3, vec3(q.y*.31+.2, .45, q.x*.31)).b)*.7, 1., uCalc);
  }
  float mu = dot(d, uSun);
  col = mix(col, (uSunC*(.10+.55*hg(mu, .72))+uAmb*1.1)*.9, c0*.55);
  float gris = smoothstep(.70, .98, uCl.x);
  col = mix(col, vec3(dot(col, vec3(.2126, .7152, .0722))), gris*.85); // ciel bouché : plus de bleu, même à l'horizon
  float jour = 1.; // part du ciel visible à travers les nuages
  // cumulus : marche volumétrique
  if (uCalc>.003&&uCl.x>.02&&d.y>.012) {
    vec3 ro = vec3(0., Re, 0.);
    float t0 = sph(ro, d, Re+uClP.x), t1 = sph(ro, d, Re+uClP.y);
    t1 = min(t1, t0+9000.);
    const int N = STEPS;
    float dt = (t1-t0)/float(N);
    float j = hash12(gl_FragCoord.xy+uFrame*7.31);
    float T = 1.;
    vec3 L = vec3(0.);
    float far = smoothstep(42000., 9000., t0)*uCalc;
    float ph = mix(hg(mu, .8), hg(mu, -.18), .45)*1.0+.035;
    if (far>0.)for(int i = 0; i<N; i++) {
      float t = t0+(float(i)+j)*dt;
      vec3 p = d*t;
      float h = (length(ro+p)-Re-uClP.x)/(uClP.y-uClP.x);
      float de = cl(p, h, true);
      if (de>.003) {
        float ld = 0.;
        float ls = 70.;
        vec3 lp = p;
        for (int k = 0; k<5; k++) {
          lp += uSun*ls;
          float lh = (length(ro+lp)-Re-uClP.x)/(uClP.y-uClP.x);
          if (lh>1.||lh<0.)break;
          ld += cl(lp, lh, k<2)*ls;
          ls *= 1.7;
        }
        float be = exp(-ld*.0135)*.8+exp(-ld*.0030)*.24;
        float po = 1.-exp(-de*dt*.03-.15);
        vec3 S = uSunC*be*ph*(.55+.9*po)*3.3+uAmb*(.42+.62*sat(h));
        float ex = exp(-de*dt*.0125);
        L += T*S*(1.-ex);
        T *= ex;
        if (T<.01)break;
      }
    }
    float haze = 1.-exp(-t0/30000.);
    vec3 cc = mix(L, col*(1.-T), haze*.85);
    col = mix(col, col*T+cc, far);
    jour = mix(1., T, far);
  }
  if (gris>.01) {
    float t = 1500./max(d.y, .07);
    vec2 q = (d.xz*t+uCl.yz)/17000.;
    float n = texture(uC3, vec3(q.x, .3, q.y)).b*.6+texture(uC3, vec3(q.y*2.6+.4, .7, q.x*2.6)).b*.4;
    col *= 1.+gris*(n-.5)*1.5*smoothstep(.02, .3, d.y);
  } // le ventre des nuages de pluie
  // nuit
  col += uNight*vec3(.0035, .0055, .011)*(1.-.5*d.y);
  col += uMoonCol*(pow(max(dot(d, uMoon), 0.), 60.)*.02+pow(max(dot(d, uMoon), 0.), 900.)*.05);
  o = vec4(min(col, vec3(40.)), jour*(1.-.45*c0));
  if (uMix<.99)o = mix(textureLod(uPrev, vUv, 0.), o, uMix);
}
`;

export class Sky {
  constructor(renderer, size = 1024, tiles = 8) {
    this.renderer = renderer;
    this.size = size;
    this.tiles = tiles;
    this.hour = 10;
    this.day = 172;
    this.cover = 0.45;
    this.wind = [0, 0];
    this.windSpeed = 14;
    this.mie = 5e-6;
    this.cirrus = 0.6;
    this.density = 1;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.moonDir = new THREE.Vector3(0, -1, 0);
    this.keyDir = new THREE.Vector3(0, 1, 0);
    this.sunCol = new THREE.Vector3();
    this.keyCol = new THREE.Vector3();
    this.moonCol = new THREE.Vector3();
    this.amb = new THREE.Vector3();
    this.sh = Array.from({ length: 9 }, () => new THREE.Vector3());
    this.night = 0;
    // bruit 3D
    const n = 80;
    const ny = 32;
    this.c3 = new THREE.WebGL3DRenderTarget(n, n, ny, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    for (const k of ['wrapS', 'wrapT', 'wrapR']) {
      this.c3.texture[k] = THREE.RepeatWrapping;
    }

    const pass = new Pass(CLOUD_NOISE, { uZ: { value: 0 } });
    for (let i = 0; i < ny; i++) {
      pass.u.uZ.value = (i + 0.5) / ny;
      pass.render(renderer, this.c3, i);
    }

    // LUT + cartes du ciel
    this.lut = rt(256, 256);
    this.maps = [0, 1].map(() =>
      rt(size, size, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }),
    );
    this.cur = 0;
    this.tile = 0;
    this.frame = 0;
    const V = () => new THREE.Vector3();
    this.lutPass = new Pass(
      `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 o;
${NOISE}${ATMO}uniform vec3 uSun;
void main() {
  vec3 t;
  vec3 d = hemiOctDir(vUv);
  o = vec4(atmo(d, uSun, t), 1.);
}
`,
      { uSun: { value: this.sunDir }, uMie: { value: this.mie } },
    );
    this.pass = new Pass(
      SKY_FRAG.replace('STEPS', size >= 1200 ? '52' : size >= 1000 ? '44' : '36'),
      {
        uSun: { value: this.keyDir },
        uMoon: { value: this.moonDir },
        uMoonCol: { value: this.moonCol },
        uSunC: { value: this.keyCol },
        uAmb: { value: this.amb },
        uC3: { value: this.c3.texture },
        uLut: { value: this.lut.texture },
        uCl: { value: new THREE.Vector4() },
        uClP: { value: new THREE.Vector3(1300, 2700, 0.5) },
        uNight: { value: 0 },
        uFrame: { value: 0 },
        uMie: { value: this.mie },
        uVoile: { value: 0 },
        uMix: { value: 1 },
        uCalc: { value: 1 },
        uPrev: { value: null },
      },
    );
    this.neuf = true;
    this.texture = this.maps[0].texture;
    this.ombre = rt(256, 256, { type: THREE.UnsignedByteType });
    this.ombres = new Pass(OMBRE_FRAG, {
      uC3: { value: this.c3.texture },
      uSun: { value: this.keyDir },
      uCl: { value: new THREE.Vector4() },
    });
  }

  /**
   * Part des nuages photographiés (beau temps), et part des nuages calculés (ciel chargé, pluie),
   * qui montent derrière eux.
   */
  photo() {
    return this.nuages ? 1 - smooth(0.66, 0.86, this.cover) : 0;
  }

  calcul() {
    return this.nuages ? smooth(0.5, 0.78, this.cover) : 1;
  }

  /** Couverture demandée (0..1) traduite en seuil du champ de nuages. */
  part() {
    const part = clamp(this.cover);
    return part < 0.62
      ? 0.285 + 0.345 * part
      : lerp(0.499, 1, Math.pow((part - 0.62) / 0.38, 1.25));
  }

  /** Position du soleil : heure solaire, jour de l'année (1-365), latitude 49,4° N. */
  setTime(hour, day) {
    this.hour = hour;
    this.day = day;
    const phi = (49.4 * Math.PI) / 180;
    const dec = ((-23.44 * Math.PI) / 180) * Math.cos((2 * Math.PI * (day + 10)) / 365);
    const H = ((hour - 12) * Math.PI) / 12;
    const sa = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H);
    const alt = Math.asin(clamp(sa, -1, 1));
    const angle = Math.atan2(
      Math.sin(H),
      Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi),
    );
    this.sunDir.set(-Math.sin(angle) * Math.cos(alt), sa, Math.cos(angle) * Math.cos(alt));
    this.altitude = alt;
    // lune : à peu près à l'opposé, un peu plus haute l'hiver
    const mH = H + Math.PI * 0.93;
    const md = -dec * 0.8;
    const ms = Math.sin(phi) * Math.sin(md) + Math.cos(phi) * Math.cos(md) * Math.cos(mH);
    const ma = Math.asin(clamp(ms, -1, 1));
    const mz = Math.atan2(
      Math.sin(mH),
      Math.cos(mH) * Math.sin(phi) - Math.tan(md) * Math.cos(phi),
    );
    this.moonDir.set(-Math.sin(mz) * Math.cos(ma), ms, Math.cos(mz) * Math.cos(ma));
  }

  /** Recalcule couleurs et harmoniques. */
  light() {
    const sunDir = this.sunDir;
    const out = [0, 0, 0];
    sunTrans(0, Re + 200, 0, sunDir, this.mie, out);
    const ec = 1 - 0.985 * (this.voile || 0);
    const ov =
      (1 - 0.84 * smooth(0.62, 1.02, this.cover)) *
      (1 - 0.92 * smooth(0.88, 0.99, this.cover)) *
      ec;
    const progres = smooth(-0.03, 0.035, sunDir.y);
    this.sunCol.set(out[0], out[1], out[2]).multiplyScalar(E0 * progres * ov);
    this.night = smooth(0.02, -0.16, sunDir.y);
    const mk = this.night * smooth(-0.02, 0.1, this.moonDir.y) * (1 - 0.6 * this.cover);
    this.moonCol.set(0.55, 0.72, 1.0).multiplyScalar(0.125 * mk);
    if (this.sunCol.y > 0.004 || sunDir.y > -0.02) {
      this.keyDir.copy(sunDir);
      this.keyCol.copy(this.sunCol);
      if (sunDir.y < 0.01) {
        this.keyDir.y = Math.max(0.01, sunDir.y);
        this.keyDir.normalize();
      }
    } else {
      this.keyDir.copy(this.moonDir);
      if (this.keyDir.y < 0.05) {
        this.keyDir.y = 0.05;
        this.keyDir.normalize();
      }

      this.keyCol.copy(this.moonCol);
    }

    // harmoniques sphériques : ciel + sol
    const sh = this.sh;
    for (const v of sh) {
      v.set(0, 0, 0);
    }

    let compte = 0;
    const c = [0, 0, 0];
    let ax = 0;
    let ay = 0;
    let az = 0;
    let aw = 0;
    const NT = 7;
    const NP = 12;
    const grey = smooth(0.35, 0.95, this.cover);
    for (let i = 0; i < NT * 2; i++) {
      for (let j = 0; j < NP; j++) {
        const y = 1 - (i + 0.5) / NT;
        const racine = Math.sqrt(1 - y * y);
        const p = ((j + 0.5 * (i & 1)) / NP) * Math.PI * 2;
        const x = Math.cos(p) * racine;
        const z = Math.sin(p) * racine;
        if (y > 0) {
          atmoJ(x, y, z, sunDir, this.mie, c);
          const l0 = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
          for (let k = 0; k < 3; k++) {
            c[k] = lerp(l0, c[k], CIEL_SAT);
          }

          const g = ((c[0] + c[1] + c[2]) / 3) * 1.15;
          for (let k = 0; k < 3; k++) {
            c[k] =
              lerp(c[k], g + this.sunCol.getComponent(k) * 0.055, grey * 0.75) +
              this.sunCol.getComponent(k) * 0.012 +
              this.night * [0.0088, 0.0128, 0.0215][k] +
              this.moonCol.getComponent(k) * 0.03;
          }

          const wy = y;
          ax += c[0] * wy;
          ay += c[1] * wy;
          az += c[2] * wy;
          aw += wy;
        } else {
          const e = Math.max(0, this.keyDir.y);
          const al = [0.2, 0.185, 0.13];
          const am = [ax / Math.max(aw, 1), ay / Math.max(aw, 1), az / Math.max(aw, 1)];
          for (let k = 0; k < 3; k++) {
            c[k] = al[k] * (am[k] + ((this.keyCol.getComponent(k) * e) / Math.PI) * 0.75);
          }
        }

        const b = [
          0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z,
          0.315392 * (3 * y * y - 1), 1.092548 * x * z, 0.546274 * (x * x - z * z),
        ];
        for (let k = 0; k < 9; k++) {
          sh[k].x += c[0] * b[k];
          sh[k].y += c[1] * b[k];
          sh[k].z += c[2] * b[k];
        }

        compte++;
      }
    }

    const el = 1 - 0.93 * (this.voile || 0);
    for (const v of sh) {
      v.multiplyScalar(((4 * Math.PI) / compte) * 0.98 * el);
    }

    this.amb.set((ax / aw) * el, (ay / aw) * el, (az / aw) * el);
  }

  update(dt, all = false) {
    this.wind[0] += dt * this.windSpeed * 0.93;
    this.wind[1] += dt * this.windSpeed * 0.36;
    const renderer = this.renderer;
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    const nombre = all ? this.tiles : 1;
    if (all && this.neuf) {
      this.tile = 0;
    }

    for (let k = 0; k < nombre; k++) {
      if (this.tile === 0) {
        this.light();
        this.lutPass.u.uMie.value = this.mie;
        this.lutPass.render(renderer, this.lut);
        const u = this.pass.u;
        u.uCl.value.set(this.part(), this.wind[0], this.wind[1], this.density);
        this.ombres.u.uSun.value = this.keyDir;
        this.ombres.u.uCl.value = u.uCl.value;
        this.ombres.render(renderer, this.ombre);
        u.uCalc.value = this.calcul();
        u.uClP.value.z = this.cirrus;
        u.uNight.value = this.night;
        u.uVoile.value = this.voile || 0;
        u.uMie.value = this.mie;
        u.uFrame.value = this.frame % 64; // moyenne avec la carte précédente : le grain de la marche disparaît
        u.uMix.value = this.neuf ? 1 : all ? 0.5 : 0.34;
        u.uPrev.value = this.maps[this.cur].texture;
        this.neuf = false;
      }

      const back = this.maps[1 - this.cur];
      const h = this.size / this.tiles;
      const last = this.tile === this.tiles - 1;
      back.scissorTest = true;
      back.scissor.set(0, Math.floor(this.tile * h), this.size, Math.ceil(h));
      back.viewport.set(0, 0, this.size, this.size);
      back.texture.generateMipmaps = last;
      this.pass.render(renderer, back);
      this.tile++;
      if (last) {
        this.tile = 0;
        this.frame++;
        this.cur = 1 - this.cur;
        this.texture = this.maps[this.cur].texture;
      }
    }

    renderer.autoClear = autoClear;
    renderer.setRenderTarget(null);
  }
}

/** Dôme visible : carte du ciel, disque solaire, lune, étoiles. */
export const SKY_DOME_FRAG = (u) => /* glsl */ `
in vec3 vD;
uniform vec3 uTrueSun, uSunDisk, uMoonDir, uMoonCol2, uAmbC;
uniform float uNight, uVoile;
uniform sampler2D tNu;
uniform vec4 uNu, uNu2;
// Nuages de beau temps : leur forme et leur modelé viennent d'une photographie, leur lumière de l'heure qu'il est.
// uNu : présence, cosinus et sinus du cap (il suit le soleil, puis dérive), sens ; uNu2 : manque de nuages, temps
void nuages(vec3 d, inout vec3 c, inout float cl) {
  vec3 q = vec3(d.x*uNu.y+d.z*uNu.z, d.y, (d.z*uNu.y-d.x*uNu.z)*uNu.w);
  vec2 uv = hemiOct(q), b = q.xz/(q.y+.12)*5.;
  vec2 n = texture(tNu, uv+(vec2(vnoise(b+uNu2.y), vnoise(b.yx+31.-uNu2.y))-.5)*.004*sat(d.y*3.)).ra;
  float k = uNu2.x;
  if (k>.01)k = min(k*(.5+1.5*vnoise(q.xz*2.6/(q.y+.35)+uNu.w*9.)+.7*(.65-n.x)), .98); // peu de nuages : les uns maigrissent, d'autres disparaissent
  float a = sat((n.y-k)/(1.-k))*uNu.x*smoothstep(.0, .03, d.y);
  if (a<.003)return;
  float e = n.x*n.x*1.25, mu = dot(d, uSunDir), dir = sat((e-.26)/.74);
  vec3 L = uSunCol*dir*(.30+.34*pow(sat(mu), 6.)*(1.3-a))+uAmbC*(.50+.45*e);
  float bas = smoothstep(.16, .02, uTrueSun.y)*smoothstep(-.16, -.05, uTrueSun.y);
  if (bas>.01) {
    vec3 g = textureLod(uSky, hemiOct(normalize(vec3(uTrueSun.x, .05, uTrueSun.z))), 3.).rgb;
    L += g*vec3(1.25, .85, .72)*bas*e*(.25+.55*pow(sat(mu*.5+.5), 2.));
  } // le couchant éclaire le dessous des nuages
  float t = 1200./max(d.y, .02);
  L = mix(L, c, 1.-exp(-t/21000.));
  c = mix(c, L, a);
  cl *= 1.-a*.97;
}
void main() {
  vec3 d = normalize(vD);
  vec2 uv = hemiOct(d);
  vec4 sk = textureLod(uSky, uv, 0.);
  vec3 c = sk.rgb;
  float cl = sk.a;
  if (uNu.x>.003&&d.y>0.)nuages(d, c, cl);
  if (d.y<0.) {
    c = mix(c, c*vec3(.55, .55, .5), sat(-d.y*6.));
  }
  float m = dot(d, uTrueSun);
  c += uSunDisk*(smoothstep(.99994, .99998, m)*26.*cl*cl+(pow(max(m, 0.), 2200.)*.9+pow(max(m, 0.), 260.)*.10)*mix(.12, 1., cl))*step(-.01, d.y);
  if (uVoile>.02) {
    float k = smoothstep(.5, 1., uVoile);
    vec3 sx = normalize(cross(uTrueSun, vec3(0., 1., 0.))), sy = cross(sx, uTrueSun);
    vec2 q = vec2(dot(d, sx), dot(d, sy));
    float rr = length(q)*58.;
    float an = atan(q.y, q.x);
    float co = pow(max(0., 1.02/max(rr, 1.)), 2.6)*(1.+.35*vnoise(vec2(an*3., 2.))+.3*sin(an*2.+.6));
    c += k*vec3(.95, .97, 1.08)*co*smoothstep(.98, 1.04, rr)*.42;
    float bite = smoothstep(1.03, .97, length(q*58.-vec2((1.-uVoile)*2.2, (1.-uVoile)*.5)));
    if (m>0.)c *= 1.-bite*smoothstep(1.06, 1., rr);
  }
  float mm = dot(d, uMoonDir);
  vec2 mq = vec2(dot(d, normalize(cross(uMoonDir, vec3(0, 1, 0)))), d.y-uMoonDir.y)*130.;
  float disk = smoothstep(.99986, .99989, mm);
  float ph = smoothstep(-.6, .5, mq.x+mq.y*.25);
  c += uMoonCol2*disk*(.35+.65*vnoise(mq*2.+4.))*ph*9.*cl*cl;
  if (uNight>.01) {
    vec3 q = d*220.;
    vec3 i = floor(q);
    vec3 h = hash33(i);
    vec3 p = (i+.2+.6*h)/220.;
    float fw = length(fwidth(d))*.75, sr = max(.00062, fw);
    float s = max(0., 1.-length(d-normalize(p))/sr)*min(1., .0011/sr);
    float b = pow(h.x, 100.)*2.8+pow(h.y, 420.)*16.;
    float tw = .75+.25*sin(uTime*3.+h.z*40.);
    float dark = (1.-sat(lum(c)*40.))*cl*cl*cl;
    c += uNight*s*s*b*tw*dark*mix(vec3(1., .85, .7), vec3(.75, .85, 1.2), h.z)*sat(d.y*7.);
    // Voie lactée : une bande de poussière d'étoiles, à peine visible
    vec3 g = normalize(vec3(.62, .38, -.69));
    float ga = dot(d, g), gm = exp(-ga*ga*26.)*(.45+.75*fbm(d.xz*5.+d.y*3.))*smoothstep(.62, .30, fbm(d.zx*7.-d.y*4.)*exp(-ga*ga*160.));
    c += uNight*vec3(.0042, .0048, .0066)*gm*cl*cl*cl*(1.-sat(lum(uMoonCol2)*3.))*sat(d.y*4.);
  }
  oCol = vec4(c, 0.);
}
`;
