import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { Mason, frame, MAT } from '../arch/builder.js';
import { roseBars } from '../arch/cathedral.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { freeStone } from '../world/pool.js';
import { GND } from '../world/terrain.js';
import { Corde, TENUES } from './objets.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, atan2, sqrt, round } = Math;

// Le trou de la façade : la dalle de plâtre où on le dessine en vraie grandeur, le cercle de
// tonneau qui l'explique,
// la roue de pierre qu'on monte d'abord par terre, et le plateau qui emporte un banc jusqu'en haut.
const forge = (seed, action) => {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  action(macon);
  const g = macon.finish();
  return g.done || g.geo;
};

/**
 * Rayons des trois trous tracés, et arc de la voûte : naissance sous le centre, écart des compas,
 * rayon, demi-largeur.
 */
export const TROUS = [2.6, 3.85, 5.45];
export const ARC = { u: -2.6, e: 3.9, R: 8.8, b: 4.9 };
export const EP = 0.045;

/** Dalle de plâtre. (cx, cz) : centre de la rose ; le haut du dessin regarde la façade (+x). */
export class Aire {
  constructor(monde, cx, cz) {
    const L = 6.75;
    const W = 6.35;
    const nombre = 88;
    const liste = [0, EP, 0];
    const Q = [0, 1, 0];
    const liste2 = [];
    let s = 7;
    const alea = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let j = 0;
    for (let i = 0; i < nombre; i++) {
      const angle = (i / nombre) * 2 * PI;
      const cosinus = cos(angle);
      const q = sin(angle);
      const k = 1 / (abs(cosinus) ** 14 + abs(q) ** 14) ** (1 / 14);
      j = j * 0.55 + (alea() - 0.5) * 0.1;
      const x = cosinus * k * (L + j);
      const z = q * k * (W + j);
      liste.push(x, EP, z, x, EP, z, x * 1.004, -0.04, z * 1.004);
      Q.push(0, 1, 0, cosinus, 0.35, q, cosinus, 0.35, q);
      const n = (i + 1) % nombre;
      const A = 1 + i * 3;
      const B = 1 + n * 3;
      liste2.push(0, B, A, A + 1, B + 1, A + 2, A + 2, B + 1, B + 2);
    }

    const geometrie = (this.g = new THREE.BufferGeometry());
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3));
    geometrie.setIndex(liste2);
    this.cx = cx;
    this.cz = cz;
    this.L = L;
    this.W = W;
    this.u = {
      uC: { value: new THREE.Vector2(cx, cz) },
      uK: { value: new THREE.Vector4(0, 0, 0, 0) },
      uF: { value: new THREE.Vector3(1, 1, 1) },
      uN: { value: 0 },
      uG: { value: new THREE.Vector3(0, 0, 0) },
    };
    const mat = litMaterial({
      name: 'platre',
      uniforms: { tNoise: TX.noise, ...this.u },
      vert:
        'in vec3 position,normal;uniform vec2 uC;out vec3 vP,vN;void main(){vP=position+vec3(uC.x,' +
        GND.toFixed(3) +
        ',uC.y);vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
      frag: /* glsl */ `
in vec3 vP, vN;
uniform sampler2D tNoise;
uniform vec2 uC;
uniform vec4 uK;
uniform vec3 uF, uG;
uniform float uN;
float trait(float d, float w) {
  float a = fwidth(d);
  float v = max(w, a*.62);
  return (1.-smoothstep(v-a*.55, v+a*.55, abs(d)))*min(1., w/(a*.62)+.35);
}
/** Pattes de chat : quatre doigts et un coussinet, à la file, le long d'une ligne. */ float patte(vec2 q) {
  vec2 A = vec2(-6.75, 2.35), D = normalize(vec2(.66, .75)), e = q-A;
  float t = dot(e, D), l = dot(e, vec2(-D.y, D.x));
  if (t<0.||t>5.4)return 0.;
  l += .10*sin(t*1.4);
  float k = floor(t/.17), s = mod(k, 2.)*2.-1.;
  vec2 p = vec2(t-(k+.5)*.17, l-s*.045);
  p.x += .02*sin(k*7.);
  float d = length(p*vec2(1., .82))-.0155;
  for (int i = 0; i<4; i++) {
    float a = (float(i)-1.5)*.42;
    d = min(d, length(p-vec2(cos(a), sin(a))*.0285)-.0072);
  }
  return 1.-smoothstep(-.002, .003, d);
}
void main() {
  vec2 q = vP.xz-uC;
  vec3 V = normalize(cameraPosition-vP), Ng = normalize(vN);
  vec4 n = texture(tNoise, vP.xz*.23), m = texture(tNoise, vP.xz*1.9+.3), f = texture(tNoise, vP.xz*8.7);
  float e = max(abs(q.x)/${L.toFixed(2)}, abs(q.y)/${W.toFixed(2)});
  vec3 al = vec3(.80, .775, .705)*(.88+.16*n.x+.10*(m.y-.5)+.05*(f.x-.5));
  // passes de truelle : de grands arcs à peine visibles
  vec2 g = fract(q*.55+n.zw*.35)-.5;
  float tw = sin(length(g+vec2(.7, .2))*58.+n.x*9.);
  al *= 1.+.018*tw;
  // terre ramenée par les pieds, au bord
  al = mix(al, vec3(.40, .31, .20)*(.8+.4*m.x), smoothstep(.84, 1.02, e+(n.y-.5)*.22+(m.x-.5)*.10)*.75);
  float grain = .50+.50*smoothstep(.30, .62, m.z*.55+f.y*.45), r = length(q), an = atan(q.y, -q.x)/(2.*PI)+.5;
  // axes, à la pointe
  float ax = max(trait(q.y, .006)*step(abs(q.x), 6.), trait(q.x-(${ARC.u.toFixed(2)}), .006)*step(abs(q.y), 5.6));
  al = mix(al, vec3(.38, .36, .33), ax*.55*uK.x);
  // l'arc de la voûte, au charbon
  float sg = q.y<0.?-1.:1., da = q.x>${ARC.u.toFixed(2)}?length(q-vec2(${ARC.u.toFixed(2)}, -sg*${ARC.e.toFixed(2)}))-${ARC.R.toFixed(2)}:abs(q.y)-${ARC.b.toFixed(2)};
  float ka = trait(da, .040)*step(-6.05, q.x)*step(q.x, -6.2+uK.x*12.);
  al = mix(al, vec3(.060, .056, .052), ka*grain*.95);
  // les trois trous, à la sanguine
  vec3 R = vec3(${TROUS.map((v) => v.toFixed(2)).join(',')});
  for (int i = 0; i<3; i++) {
    float k = trait(r-R[i], .036)*step(an, uK[i+1]);
    if (i==2&&uG.z>0.)k *= smoothstep(uG.z-.16, uG.z+.14, length(q-uG.xy)+(m.x-.5)*.22);
    al = mix(al, vec3(.40, .085, .040), k*(.35+.65*grain)*uF[i]);
  }
  al = mix(al, vec3(.20, .17, .14), 1.-smoothstep(.014, .022, r));
  float pc = patte(q);
  al *= 1.-.42*pc;
  vec3 N = normalize(Ng+vec3(m.x-.5, 0., m.z-.5)*.10+vec3(f.x-.5, 0., f.z-.5)*.06);
  float ne = uSeason.x*smoothstep(.60, .90, e+(n.x-.5)*.5+(m.x-.5)*.12-uN)*step(.5, Ng.y);
  al = mix(al, vec3(.86, .89, .94), ne);
  al *= 1.-.30*uSeason.y;
  Surf s;
  s.P = vP;
  s.N = N;
  s.Ng = Ng;
  s.V = V;
  s.alb = al;
  s.rough = mix(.82, .42, uSeason.y);
  s.f0 = .035;
  s.metal = 0.;
  s.ao = 1.-.35*pc;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    const o = (this.m = new THREE.Mesh(geometrie, mat));
    o.matrixAutoUpdate = false;
    o.matrixWorldAutoUpdate = false;
    geometrie.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
    o.ws = new THREE.Sphere(new THREE.Vector3(cx, GND, cz), 9.6);
    monde.rendu.add(o, {});
    this.monde = monde;
  }

  /** Traits montrés, de 0 à 1 : l'arc, puis les trois trous. */
  montre(a, p = 0, m = 0, g = 0) {
    this.u.uK.value.set(a, p, m, g);
    return this;
  }

  /** Force de chaque trou : 1 net, .2 gratté. */
  force(p, m, g) {
    this.u.uF.value.set(p, m, g);
    return this;
  }

  /** Frotte le grand trait autour d'un point (u, v : depuis le centre), sur un rayon r. */
  gratte(u, v, r) {
    this.u.uG.value.set(u, v, r);
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.g.dispose();
    this.mort = true;
  }
}

/**
 * Cercle de tonneau posé à plat : une branche fendue, liée d'osier. serre : 0..1 ; ouvre : 0..1,
 * une fois coupé. an : cap du joueur.
 */
export class Cerceau {
  constructor(recit, x, y, z, an, r = 0.33) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.an = an;
    this.r = r;
    this.c = recit.suit(new Corde(recit.monde, 0.0165, 48, 'rondin'));
    this.l = recit.suit(new Corde(recit.monde, 0.023, 4, 'chapeau'));
    this.forme(0, 0);
  }

  /** u : vers la droite du joueur, v : vers le fond. */
  pt(u, v, h = 0) {
    const cosinus = cos(this.an);
    const sinus = sin(this.an);
    return [this.x - cosinus * u + sinus * v, this.y + h, this.z + sinus * u + cosinus * v];
  }

  forme(serre = 0, ouvre = 0) {
    const r = this.r;
    const k = 1 - 0.6 * ouvre;
    const T = 2 * PI * k;
    const rayon = r / k;
    const liste = [];
    const f = (t) => {
      const angle = -PI / 2 + PI + (t - 0.5) * T;
      return [
        cos(angle) * rayon * (1 - 0.11 * serre),
        (r - rayon + sin(angle) * rayon) * (1 + 0.085 * serre),
        0.0165 + 0.01 * sin(angle * 2 + 1) * ouvre,
      ];
    };

    for (let i = 0; i <= 48; i++) {
      liste.push(this.pt(...f(i / 48)));
    }

    this.c.file(liste);
    this.l.file([0.845, 0.853, 0.861, 0.869].map((t) => this.pt(...f(t))));
    this.larg = rayon * (1 - 0.11 * serre);
    return this;
  }

  montre(b) {
    this.c.montre(b);
    this.l.montre(b);
    return this;
  }
}

/**
 * La roue de pierre, couchée. R : rayon du trou. Rend la roue, le claveau qui manque, et leurs
 * mesures.
 */
const RONDES = new Map();
export function roue(R) {
  let G = RONDES.get(R);
  if (G) {
    return G;
  }

  const nombre = round((2 * PI * (R + 0.18)) / 0.43);
  const w = (2 * PI) / nombre;
  const r0 = R - 0.01;
  const r1 = R + 0.35;
  const h = 0.13;
  const g = 0.006;
  const cl = (macon, a0, a1, o = [0, 0], rot = 0) => {
    const p = (angle, rayon) => {
      const x = cos(angle) * rayon - o[0];
      const y = sin(angle) * rayon - o[1];
      return rot ? [cos(rot) * x + sin(rot) * y, -sin(rot) * x + cos(rot) * y] : [x, y];
    };

    const A = p(a0, r0);
    const B = p(a1, r0);
    const C = p(a1, r1);
    const D = p(a0, r1);
    const am = (a0 + a1) / 2 - rot;
    const nr = [cos(am), sin(am)];
    const nt = [-sin(am), cos(am)];
    macon.quad(...A, h, ...D, h, ...C, h, ...B, h, 0, 0, 1, 0);
    macon.quad(...B, -h, ...C, -h, ...D, -h, ...A, -h, 0, 0, -1, 0);
    macon.quad(...A, -h, ...A, h, ...B, h, ...B, -h, -nr[0], -nr[1], 0, 0);
    macon.quad(...D, h, ...D, -h, ...C, -h, ...C, h, nr[0], nr[1], 0, 0);
    macon.quad(...A, h, ...A, -h, ...D, -h, ...D, h, -nt[0], -nt[1], 0, 0);
    macon.quad(...B, -h, ...B, h, ...C, h, ...C, -h, nt[0], nt[1], 0, 0);
  };

  const m0 = -PI / 2;
  const geo = forge(9100 + nombre, (macon) => {
    roseBars(macon, { y: 0, r: R }, 0.2, 12, 0, 0.5);
    for (let i = 1; i < nombre; i++) {
      macon.stone(0.5, MAT.ASHLAR);
      cl(macon, m0 + (i - 0.5) * w + g / R, m0 + (i + 0.5) * w - g / R);
    }
  });
  // le claveau qui ferme : son milieu à l'origine, le dehors de la roue vers +z, le dessus vers +y
  const cle = forge(9101, (macon) => {
    macon.stone(0.5, MAT.ASHLAR);
    const Z = sin(w / 2 - g / R);
    const a = r0 * Z;
    const c = r1 * Z;
    const z = (r1 - r0) / 2;
    macon.quad(-a, h, -z, -c, h, z, c, h, z, a, h, -z, 0, 1, 0, 0);
    macon.quad(a, -h, -z, c, -h, z, -c, -h, z, -a, -h, -z, 0, -1, 0, 0);
    macon.quad(-a, -h, -z, -a, h, -z, a, h, -z, a, -h, -z, 0, 0, -1, 0);
    macon.quad(-c, h, z, -c, -h, z, c, -h, z, c, h, z, 0, 0, 1, 0);
    macon.quad(-a, h, -z, -a, -h, -z, -c, -h, z, -c, h, z, -1, 0, 0, 0);
    macon.quad(a, -h, -z, a, h, -z, c, h, z, c, -h, z, 1, 0, 0, 0);
  });
  G = { geo, cle, R, rm: (r0 + r1) / 2, h, n: nombre, bord: r1 };
  RONDES.set(R, G);
  return G;
}

const COUCHE = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0),
  ),
);
/**
 * Ce que la roue couchée ajoute sous le pied : on marche sur les pierres, et entre elles sur le
 * plâtre.
 */
const marches = (cx, cz, rayon, k = 12, H = 0.235) => {
  const r1 = rayon * 0.23;
  const r2 = rayon * 0.6;
  const ro = (r2 + rayon) / 2 + 0.02 * rayon;
  const rr = min(rayon * sin(PI / k) * 0.74, (rayon - r2) * 0.5);
  const pas = (2 * PI) / k;
  return (x, z) => {
    const dx = x - cx;
    const dz = z - cz;
    const distance = hypot(dx, dz);
    if (distance > rayon + 0.36 || distance < r1 - 0.11) {
      return 0;
    }

    if (distance > rayon - 0.02 || abs(distance - r1) < 0.11 || abs(distance - r2) < 0.08) {
      return H;
    }

    const angle = atan2(dx, dz);
    if (distance < r2) {
      const e = angle / pas - 0.5;
      return abs(e - round(e)) * pas * distance < 0.13 ? H : 0;
    }

    const i = round(angle / pas) * pas;
    const q = hypot(dz - cos(i) * ro, dx - sin(i) * ro);
    return abs(q - rr) < 0.08 ? H : 0;
  };
};

/**
 * Pose la roue sur la dalle, le trou du claveau vers le parvis. Rend { roue, cle, place, bord }.
 */
export function rouePosee(Q, A, R, manque = true) {
  const G = roue(R);
  const y = GND + EP + G.h + 0.004;
  const o = Q.chose(G.geo, freeStone()).oriente(A.cx, y, A.cz, COUCHE);
  const objet = Q.chose(G.cle, freeStone());
  o.type = 'rouePierre';
  o.m.ws.radius = R + 1;
  objet.tenue = { ...TENUES.bloc, p: [0, -0.6, 0.64], r: [0.2, 0, 0] };
  Q.joueur.relief = marches(A.cx, A.cz, R);
  const place = [A.cx - G.rm, y, A.cz];
  if (!manque) {
    objet.pose(...place, -PI / 2);
  }

  return { o, cle: objet, place, R, rm: G.rm, bord: G.bord };
}

/**
 * Banc rond : les claveaux du trop grand trou, sur deux rangs. L'arc s'ouvre devant (+z), l'origine
 * est au milieu, au sol.
 */
let BR = null;
export const bancRond = (recit) => {
  BR ||= forge(9150, (macon) => {
    const rayon = TROUS[2] + 0.17;
    const n = 84;
    const w = (2 * PI) / n;
    const h = 0.13;
    const zi = 0.18;
    const rang = (k, y, d) => {
      for (let i = -k; i <= k; i++) {
        const t = (i + d) * w;
        const X = rayon * sin(t);
        const Z = rayon - rayon * cos(t);
        macon.f = frame(X, Z, PI - t, y);
        macon.stone(0.5, MAT.ASHLAR);
        const Zs = sin(w / 2 - 0.004);
        const a = (rayon - zi) * Zs;
        const c = (rayon + zi) * Zs;
        macon.quad(-a, h, -zi, -c, h, zi, c, h, zi, a, h, -zi, 0, 1, 0, 0);
        macon.quad(-a, -h, -zi, -a, h, -zi, a, h, -zi, a, -h, -zi, 0, 0, -1, 0);
        macon.quad(-c, h, zi, -c, -h, zi, c, -h, zi, c, h, zi, 0, 0, 1, 0);
        macon.quad(-a, h, -zi, -a, -h, -zi, -c, -h, zi, -c, h, zi, -1, 0, 0, 0);
        macon.quad(a, -h, -zi, a, h, -zi, c, h, zi, c, -h, zi, 1, 0, 0, 0);
      }
    };

    rang(5, 0.045, 0.5);
    rang(5, 0.305, 0);
    macon.f = frame(0, 0, 0);
  });
  const objet = recit.chose(BR, freeStone());
  objet.type = 'bancRond';
  objet.murs = true;
  return objet;
};

/** Un claveau de la grande roue, seul. */
export const claveau = (recit, R = TROUS[2]) => recit.chose(roue(R).cle, freeStone());
/** Chiffon mouillé, roulé en boule sous la main. */
let CH = null;
export const chiffon = (recit) =>
  recit.chose(
    (CH ||= forge(9160, (macon) => {
      macon.stone(1, WM.CLOTH);
      for (const [x, z, r, h] of [
        [0, 0, 0.085, 0.034], [0.055, 0.03, 0.055, 0.026], [-0.05, 0.035, 0.06, 0.024],
        [0.01, -0.055, 0.055, 0.022],
      ]) {
        macon.lathe(
          x,
          z,
          [
            [
              [r, 0, 0.6, 0.4], [r * 0.92, h * 0.55, 0.8, 0.6], [r * 0.55, h * 0.95, 0.3, 1],
              [0.001, h, 0, 1],
            ],
          ],
          { n: 9, g: 0 },
        );
      }
    })),
  );
void clamp;
void lerp;
void sqrt;
void beam;
void pole;
