import * as THREE from 'three';
import { litMaterial, G } from '../gfx/pipeline.js';
import { T, S } from '../gfx/materials.js';
import { clamp, lerp, smooth, fbm2, noise2, polyDist, hash2, rng } from '../core/util.js';
import { tache, trait, courbe, vide } from '../core/pinceau.js';

// Le site : un éperon au-dessus d'une rivière, sa ville, ses champs en lanières et ses bois.
export const GND = -0.9;
export const WATER = -13.4;
const { abs, max, min, hypot, sin, cos, exp } = Math;
export const riverZ = (x) =>
  218 +
  26 * sin(x / 170 + 0.6) +
  14 * sin(x / 67) * smooth(40, 200, abs(x)) +
  max(0, abs(x) - 500) * 0.18 * Math.sign(-x);
export const riverW = (x) => 17 + 5 * sin(x / 90 + 2);
/** Voies : [points, largeur, type] ; type 1 = pavée/boueuse, 0 = chemin de terre. */
export const ROADS = [
  [
    [[-74, 0], [-96, 2], [-128, 8], [-165, 6], [-205, 18], [-262, 10], [-420, 40], [-900, 60]], 7.5,
    1,
  ], // grande rue, parvis vers la porte ouest
  [
    [[-100, 4], [-104, 44], [-92, 88], [-70, 128], [-44, 160], [-30, 190]], 6.5, 1,
  ], // rue de la rivière
  [[[-30, 190], [6, 194], [44, 192], [92, 186]], 9, 1], // quai
  [
    [[44, 192], [66, 150], [74, 104], [66, 70], [30, 58], [-20, 56], [-60, 52], [-102, 46]], 6.5, 0,
  ], // charroi des pierres, du port au chantier
  [[[74, 104], [130, 112], [210, 128], [290, 142], [345, 150]], 6, 0], // chemin de la carrière
  [
    [[-100, 4], [-92, -46], [-62, -84], [-6, -104], [70, -112], [150, -128], [320, -190], [700, -340]],
    6, 1,
  ], // rue nord-est
  [
    [[-128, 8], [-136, -50], [-128, -112], [-104, -170], [-96, -260], [-140, -600]], 5.5, 1,
  ], // rue du Temple
  [[[-165, 6], [-168, 56], [-150, 106], [-116, 140], [-70, 150]], 5, 1],
  [[[-205, 18], [-206, 76], [-184, 130], [-150, 168]], 4.5, 0],
  [[[-150, 106], [-104, 88]], 4.5, 1],
  [[[-136, -50], [-92, -46]], 4.5, 1],
  [[[-205, 18], [-198, -52], [-172, -104], [-128, -112]], 4.5, 1],
  [[[-104, 44], [-166, 52]], 4.5, 1],
  [[[70, -112], [84, -60], [92, 0], [78, 60], [70, 90]], 5, 0],
  [[[-128, -112], [-60, -132], [10, -150], [70, -112]], 4.5, 0],
  [[[-44, 160], [-46, 200], [-48, 232], [-50, 262], [-70, 330], [-60, 600]], 6.5, 1],
];
export const QUARRY = { x: 372, z: 158, r: 58 };
const base = (x, z) => {
  // relief naturel
  const distance = hypot(x + 10, z);
  const progres = smooth(230, 92, distance);
  let h = GND;
  const rz = riverZ(x);
  const d = z - rz;
  const north = smooth(-60, -900, z);
  const east = smooth(140, 900, x);
  h +=
    fbm2(x * 0.0021 + 3, z * 0.0021, 4) * 13 * smooth(150, 700, distance) +
    north * 44 * (0.6 + 0.5 * noise2(x * 0.0011, z * 0.0011 + 5)) +
    east * 26 * smooth(260, -100, z) +
    smooth(330, 1500, z) * 62 * (0.7 + 0.5 * noise2(x * 0.0009 + 9, z * 0.0012));
  h += fbm2(x * 0.011, z * 0.011, 3) * 1.6 * smooth(70, 200, distance);
  const val = smooth(150, 26, abs(d) - (d < 0 ? 0 : 60));
  h = lerp(
    h,
    WATER + 2.2 + max(0, abs(d) - 60) * 0.02,
    d > 0 ? smooth(230, 40, d) : smooth(150, 34, -d) * (1 - progres * 0.2),
  );
  h = lerp(h, GND, progres);
  const w = riverW(x);
  const bk = smooth(w + 9, w - 3, abs(d));
  h = lerp(h, WATER - 2.6, bk);
  return h;
};

export function height(x, z) {
  let h = base(x, z);
  const q = QUARRY;
  const distance = hypot(x - q.x, (z - q.z) * 1.15);
  if (distance < q.r + 40) {
    const floor = base(q.x - 50, q.z) - 1.5;
    const st = Math.floor(clamp((q.r - distance) / 11, -1, 4));
    const hh = floor + max(0, 3.4 - st) * 3.6 * smooth(-0.6, 0.5, (x - q.x) / q.r + 0.25);
    h = lerp(h, min(h + 4, hh), smooth(q.r + 14, q.r - 2, distance));
  } // carrière en gradins

  return h;
}

// ── Carte d'occupation (boue, pavé, cultures) ─────────────────────────────
export const SPLAT = 760;
const SR = 1024;

function splat() {
  const element = document.createElement('canvas');
  element.width = element.height = SR;
  const toile = element.getContext('2d');
  toile.fillStyle = '#000';
  toile.fillRect(0, 0, SR, SR);
  const k = SR / SPLAT;
  const X = (v) => (v + SPLAT / 2) * k;
  toile.globalCompositeOperation = 'lighter';
  toile.lineCap = toile.lineJoin = 'round';
  const hasard = rng(4);
  toile.globalCompositeOperation = 'lighten';
  const P = (pts) => pts.map((p) => [X(p[0]), X(p[1])]);
  for (const [p, w, t] of ROADS) {
    const q = P(courbe(p, 6));
    trait(toile, q, w * 1.9 * k, '150,0,0', 0.2);
    trait(toile, q, w * 1.15 * k, t ? '225,125,0' : '250,0,0', 0.55);
  }

  const yard = (x, z, rx, rz, col, d) =>
    tache(toile, X(x), X(z), rx * k * 1.25, rz * k * 1.25, col, d);
  yard(-92, 0, 24, 26, '215,115,0', 0.6);
  yard(10, 190, 60, 12, '225,75,0', 0.5);
  yard(QUARRY.x, QUARRY.z, 62, 54, '0,0,255', 0.75);
  for (let i = 0; i < 60; i++) {
    yard(-150 + hasard.gauss() * 70, hasard.gauss() * 80, 12, 10, '92,0,0', 0.1);
  }

  const t = new THREE.CanvasTexture(element);
  t.colorSpace = THREE.NoColorSpace;
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

/**
 * Aire du chantier, au décimètre : R ordre d'usure de l'herbe, G poussière et éclats, B ornières.
 */
export const AIRE = { x: -112, z: -52, w: 204, d: 132 };
export const USURE = { tY: { value: null }, uUse: { value: 0.1 } };
const DESSERTE = [
  [[66, 72], [46, 60], [30, 57.5], [4, 53], [-20, 52], [-60, 51], [-102, 46]],
  [
    [30, 57.5], [27, 40], [28, 28.5], [12, 25.8], [-8, 27], [-30, 28.8], [-58, 26.5], [-76, 14],
    [-88, 4],
  ],
  [
    [46, 60], [47, 48], [44, 29], [43, 12], [46, -4], [41, -19], [24, -26], [-10, -25.5],
    [-44, -25], [-68, -20], [-80, -8],
  ],
];
const SENTES = [
  [[-8, 38], [-4, 43], [8, 42]], [[-31, 31], [-26, 28], [-20.5, 31.5], [-14, 36]],
  [[-51, 32], [-40, 28], [-31, 30.5]], [[20, 30], [13, 27.5], [2, 27.5]],
  [[35, 30], [30, 27.5], [22, 26.5]], [[51, 37], [46, 31], [38, 27]],
  [[31, 43], [27, 48], [16, 49]], [[8, 41], [6, 33], [4, 26], [2, 22]], [[-20, 23], [-19.5, 29]],
  [[-88, 4], [-66, 0], [-50, 0], [-20, 0], [12, 0], [34, 0]], [[-34, 23], [-36, 30], [-49, 40]],
  [[8, 49], [4, 53]], [[-8, 30], [-9, 21.5]], [[24, 30], [24, 21]],
];

function aire(fin) {
  const A = AIRE;
  const element = document.createElement('canvas');
  const k = (element.width = fin ? 2048 : 1024) / A.w;
  element.height = Math.round(A.d * k);
  const toile = element.getContext('2d');
  const hasard = rng(77);
  const X = (x) => (x - A.x) * k;
  const Z = (z) => (z - A.z) * k;
  const P = (liste) => liste.map((q) => [X(q[0]), Z(q[1])]);
  const T = (x, z, rx, rz, col, d, a) => tache(toile, X(x), Z(z), rx * k, rz * k, col, d, a);
  toile.fillStyle = '#000';
  toile.fillRect(0, 0, element.width, element.height);
  toile.globalCompositeOperation = 'lighten';
  // l'usure gagne du plus fréquenté au plus calme
  T(-10, 4, 104, 60, '70,0,0', 0.55);
  T(2, 40, 78, 32, '96,0,0', 0.5);
  T(-14, 0, 78, 34, '112,0,0', 0.72);
  for (let i = 0; i < 90; i++) {
    T(
      -14 + hasard.gauss() * 38,
      10 + hasard.gauss() * 20,
      3 + hasard() * 6,
      2 + hasard() * 4,
      `${(80 + hasard() * 80) | 0},0,0`,
      0.1,
      hasard() * 3,
    );
  }

  for (const s of [-1, 1]) {
    trait(
      toile,
      P([[44, s * 20], [-66, s * 22]]),
      13 * k,
      s > 0 ? '176,0,0' : '138,0,0',
      0.3,
    );
  }

  for (const [x, z, a, b, v] of [
    [-8, 34, 14, 8, 214], [-31, 34, 9, 7, 190], [-51, 34, 14, 9, 204], [20, 32, 9, 7, 206],
    [35, 32, 9, 7, 200], [51, 39, 10, 8, 210], [8, 45, 11, 6, 184], [31, 46, 10, 6, 214],
    [-20.5, 30, 4, 4, 230], [-78, 0, 16, 20, 200], [3.6, 31.5, 4, 3, 220], [40, 23, 9, 6, 196],
    [-46, 26, 10, 5, 190], [16, 24.5, 9, 4, 190], [-22, 25, 9, 4, 190],
  ]) {
    T(x, z, a * 1.2, b * 1.2, v + ',0,0', 0.45);
  }

  for (const p of SENTES) {
    trait(toile, P(courbe(p, 7)), 2.1 * k, '236,0,0', 0.25, () => hasard.gauss() * 0.05 * k);
  }

  for (const [i, p] of DESSERTE.entries()) {
    trait(toile, P(courbe(p, 9)), (i ? 4.6 : 5.6) * k, `${i ? 238 : 250},0,0`, 0.45);
  }

  // éclats de taille, copeaux, paille, chaux
  for (const [x, z, a, b, v] of [
    [-8, 34, 11, 6, 215], [-8, 29, 9, 3, 150], [-51, 35, 12, 7, 220], [-46, 27, 9, 4, 150],
    [31, 46, 9, 6, 220], [40, 46, 5, 4, 230], [51, 40, 8, 6, 225], [48, 35, 6, 4, 220],
    [20, 33, 6, 5, 215], [35, 33, 5, 4, 120],
  ]) {
    T(x, z, a, b, `0,${(v * 0.62) | 0},0`, 0.25);
    for (let i = 0; i < 26; i++) {
      T(
        x + hasard.gauss() * a * 0.55,
        z + hasard.gauss() * b * 0.55,
        0.6 + hasard() * 1.6,
        0.4 + hasard() * 1.1,
        `0,${v},0`,
        0.2,
        hasard() * 3,
      );
    }
  }

  for (const s of [-1, 1]) {
    for (let i = 0; i < 90; i++) {
      T(
        44 - hasard() * 108,
        s * (19.6 + abs(hasard.gauss()) * 1.9),
        0.5 + hasard() * 1.5,
        0.4 + hasard() * 0.9,
        `0,${(90 + hasard() * 110) | 0},0`,
        0.15,
        hasard() * 3,
      );
    }
  }

  // ornières : deux roues, plusieurs passages, et des flaques
  for (const [i, p] of DESSERTE.entries()) {
    for (let n = 0; n < (i === 2 ? 2 : 4); n++) {
      const q = courbe(p, 12);
      const o = hasard.gauss() * 0.85;
      const w = 1.38 + hasard() * 0.1;
      const f = (120 + hasard() * 130) | 0;
      for (const e of [-1, 1]) {
        let u = hasard() * 9;
        trait(toile, P(q), (0.24 + hasard() * 0.1) * k + 1.4, `0,0,${f}`, 0.15, () => {
          u += 0.017;
          return (o + (e * w) / 2 + 0.4 * sin(u * 0.55 + n) + 0.1 * sin(u * 1.7 + i)) * k;
        });
      }
    }
  }

  for (let i = 0; i < 120; i++) {
    const liste = DESSERTE[i % 3];
    const j = hasard.int(0, liste.length - 2);
    const t = hasard();
    const x = lerp(liste[j][0], liste[j + 1][0], t) + hasard.gauss() * 2.4;
    const z = lerp(liste[j][1], liste[j + 1][1], t) + hasard.gauss() * 1.8;
    T(
      x,
      z,
      0.4 + hasard() * 1.5,
      0.3 + hasard() * 0.7,
      `0,0,${(120 + hasard() * 110) | 0}`,
      0.1,
      hasard() * 3,
    );
  }

  {
    const m = document.createElement('canvas');
    m.width = 102;
    m.height = 66;
    const h = m.getContext('2d', { willReadFrequently: true });
    h.drawImage(element, 0, 0, 102, 66);
    const data = h.getImageData(0, 0, 102, 66).data;
    USE = new Uint8Array(102 * 66);
    for (let i = 0; i < USE.length; i++) {
      USE[i] = data[i * 4];
    }
  }

  const t = new THREE.CanvasTexture(element);
  t.colorSpace = THREE.NoColorSpace;
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  return t;
}

let USE = null;
/** Vrai si le carré (x, z, côté) n'a plus un brin d'herbe : terre battue partout. */
export function nu(x, z, t) {
  if (!USE) {
    return false;
  }

  const point = AIRE;
  const x0 = Math.floor((x - point.x) / 2);
  const x1 = Math.floor((x + t - point.x) / 2);
  const z0 = Math.floor((z - point.z) / 2);
  const z1 = Math.floor((z + t - point.z) / 2);
  if (x0 < 0 || z0 < 0 || x1 > 101 || z1 > 65) {
    return false;
  }

  const s = (1.62 - USURE.uUse.value * 1.12) * 255;
  if (s > 255) {
    return false;
  }

  for (let j = z0; j <= z1; j++) {
    for (let i = x0; i <= x1; i++) {
      if (USE[j * 102 + i] < s) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Le feutre de la prairie vu de dessus : des brins couchés les uns sur les autres. Rouge : clarté,
 * moyenne un demi ; vert : paille.
 */
function feutre(n = 512) {
  const element = document.createElement('canvas');
  element.width = element.height = n;
  const toile = element.getContext('2d');
  const hasard = rng(31);
  const TOT = 5200;
  toile.fillStyle = 'rgb(46,60,0)';
  toile.fillRect(0, 0, n, n);
  for (let i = 0; i < TOT; i++) {
    const k = i / TOT;
    const x = hasard() * n;
    const y = hasard() * n;
    const angle = hasard() * 6.283;
    const l = n * (0.045 + hasard() * 0.085);
    const w = n * (0.0028 + hasard() * 0.004);
    const b = (hasard() - 0.5) * l * 0.7;
    const cosinus = cos(angle);
    const sinus = sin(angle);
    const v = (52 + 150 * k ** 0.8 * (0.62 + 0.5 * hasard())) | 0;
    const p = hasard() < 0.13 ? 200 : (40 + hasard() * 60) | 0;
    const P = (u, q) => [u * cosinus - q * sinus, u * sinus + q * cosinus];
    const m = P(l * 0.5, b);
    const e = P(l, b * 0.35);
    const o = P(0, w);
    const o2 = P(0, -w);
    const m1 = P(l * 0.5, b + w * 0.8);
    const m2 = P(l * 0.5, b - w * 0.8);
    const R = l + w;
    toile.fillStyle = `rgb(${min(255, v)},${p},0)`;
    void m;
    for (const dx of [0, -n, n]) {
      for (const dy of [0, -n, n]) {
        const X = x + dx;
        const Y = y + dy;
        if (X < -R || Y < -R || X > n + R || Y > n + R) {
          continue;
        }

        toile.beginPath();
        toile.moveTo(X + o[0], Y + o[1]);
        toile.quadraticCurveTo(X + m1[0], Y + m1[1], X + e[0], Y + e[1]);
        toile.quadraticCurveTo(X + m2[0], Y + m2[1], X + o2[0], Y + o2[1]);
        toile.fill();
      }
    }
  }

  const t = new THREE.CanvasTexture(element);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  return t;
}

/** Teinte et vigueur de la prairie, les mêmes pour le sol et pour les brins. */
export const PRE_GLSL = /* glsl */ `
float verdure() {
  return .46+.54*clamp(uSeason.w*1.5, 0., 1.);
}
float touffe(vec4 n2, vec4 n3) {
  return smoothstep(.36, .64, n2.x*.42+n3.x*.58);
}
vec3 pre(vec2 w, vec4 n1, vec4 n2, float ve) {
  vec3 g = mix(vec3(.215, .198, .084), mix(vec3(.090, .146, .036), vec3(.138, .176, .050), smoothstep(.38, .70, textureLod(tN, w*.0011, 0.).z*.5+n1.z*.55)), ve);
  g = mix(g, vec3(.30, .255, .115), uSeason.z*.35);
  g *= .70+.36*n1.x+.40*(n2.x-.35);
  return mix(g, g*vec3(1.13, 1.06, .80), smoothstep(.42, .7, n1.w));
}
`;
/** Usure de l'herbe en un point du chantier : 0 prairie, 1 terre nue. */
export const USURE_GLSL = /* glsl */ `
uniform highp sampler2D tY;
uniform float uUse;
vec4 aire(vec2 p) {
  vec2 u = (p-vec2(${AIRE.x.toFixed(1)}, ${AIRE.z.toFixed(1)}))/vec2(${AIRE.w.toFixed(1)}, ${AIRE.d.toFixed(1)});
  vec2 k = step(vec2(0.), u)*step(u, vec2(1.));
  return textureLod(tY, clamp(u, 0., 1.), 0.)*k.x*k.y;
}
float usure(float r, float n) {
  return smoothstep(0., .26, r+uUse*1.12-1.+n)*smoothstep(.0, .06, r);
}
`;
/** Trous de fondation : zones le long de l'axe, part creusée, part remblayée. */
export const DIG = {
  tDig: { value: null },
  uDigP: { value: 1 },
  uDigZ: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uDigBox: { value: new THREE.Vector4(-80, -30, 132, 60) },
  uTrou: { value: new THREE.Vector4(0, 0, 0, 0) },
  uFo: { value: 0 },
};
export const DIG_GLSL = /* glsl */ `
uniform highp sampler2D tDig;
uniform vec4 uDigZ[5];
uniform vec4 uDigBox, uTrou;
uniform float uFo; // uTrou : trou rond isolé (x, z, rayon, ouvert) ; uFo : tDig donne la hauteur de la terre qu'on creuse à la main
// Vrai là où la terre est ouverte : z = (x est, x ouest, creusé, remblayé)
bool dug(vec2 p) {
  if (uTrou.w>.5) {
    vec2 e = p-uTrou.xy;
    if (dot(e, e)<uTrou.z*uTrou.z)return true;
  }
  vec2 u = (p-uDigBox.xy)/uDigBox.zw;
  if (u.x<0.||u.y<0.||u.x>1.||u.y>1.)return false;
  float d = texture(tDig, u).r;
  if (d>0.)return false;
  for (int i = 0; i<5; i++) {
    vec4 z = uDigZ[i];
    if (p.x<=z.x&&p.x>z.y) {
      float k = (z.x-p.x)/(z.x-z.y);
      if (k<z.z&&k>=z.w)return true;
    }
  }
  return false;
}
// Vrai là où de la terre jetée couvre l'herbe
bool couvert(vec2 p) {
  if (uFo<.5)return false;
  vec2 u = (p-uDigBox.xy)/uDigBox.zw;
  if (u.x<0.||u.y<0.||u.x>1.||u.y>1.)return false;
  return textureLod(tDig, u, 0.).r>.036;
}
`;

export class Terrain {
  constructor(rendu) {
    this.rendu = rendu;
    const nombre = 230;
    const map = (u) => {
      const s = Math.sign(u);
      const a = abs(u);
      return s * (a * 300 + a ** 4.5 * 2900);
    };

    const pos = new Float32Array((nombre + 1) ** 2 * 3);
    const nor = new Float32Array((nombre + 1) ** 2 * 3);
    const xs = Array.from({ length: nombre + 1 }, (_, i) => map((i / nombre) * 2 - 1));
    let k = 0;
    for (let j = 0; j <= nombre; j++) {
      for (let i = 0; i <= nombre; i++) {
        const x = xs[i] + 20;
        const z = xs[j] + 30;
        const e = max(0.8, min(20, (abs(xs[i]) + abs(xs[j])) * 0.01));
        const h = height(x, z);
        pos[k] = x;
        pos[k + 1] = h;
        pos[k + 2] = z;
        const nx = height(x - e, z) - height(x + e, z);
        const nz = height(x, z - e) - height(x, z + e);
        const distance = hypot(nx, 2 * e, nz);
        nor[k] = nx / distance;
        nor[k + 1] = (2 * e) / distance;
        nor[k + 2] = nz / distance;
        k += 3;
      }
    }

    // cinq pièces de côté, qui partagent les mêmes sommets : on n'envoie que celles qui sont dans
    // le champ
    const Q = 5;
    const q = nombre / Q;
    const bufferAttribute = new THREE.BufferAttribute(pos, 3);
    const an = new THREE.BufferAttribute(nor, 3);
    const pieces = [];
    for (let v = 0; v < Q; v++) {
      for (let u = 0; u < Q; u++) {
        const idx = new Uint16Array(q * q * 6);
        const box3 = new THREE.Box3();
        const vecteur = new THREE.Vector3();
        k = 0;
        for (let j = v * q; j < (v + 1) * q; j++) {
          for (let i = u * q; i < (u + 1) * q; i++) {
            const a = j * (nombre + 1) + i;
            const b = a + 1;
            const c = a + nombre + 1;
            const d = c + 1;
            idx[k++] = a;
            idx[k++] = c;
            idx[k++] = b;
            idx[k++] = b;
            idx[k++] = c;
            idx[k++] = d;
            for (const e of [a, d]) {
              box3.expandByPoint(vecteur.fromArray(pos, e * 3));
            }
          }
        }

        const geometrie = new THREE.BufferGeometry();
        geometrie.setAttribute('position', bufferAttribute);
        geometrie.setAttribute('normal', an);
        geometrie.setIndex(new THREE.BufferAttribute(idx, 1));
        box3.min.y -= 3;
        box3.max.y += 3;
        geometrie.boundingBox = box3;
        geometrie.boundingSphere = box3.getBoundingSphere(new THREE.Sphere());
        pieces.push(geometrie);
      }
    }

    this.splat = splat();
    USURE.tY.value ||= aire(rendu.q.sh[0] > 1024);
    vide();
    this.mat = litMaterial({
      name: 'terrain',
      uniforms: {
        tN: T.noise,
        tS: { value: this.splat },
        tH: { value: feutre() },
        ...DIG,
        ...USURE,
        ...S,
      },
      vert: `
in vec3 position, normal;
out vec3 vP, vN;
void main() {
  vP = position;
  vN = normal;
  gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.);
}
`,
      depthFrag: `in vec3 vP;${DIG_GLSL}void main(){if(dug(vP.xz))discard;oCol=vec4(1.);}`,
      frag: /* glsl */ `
in vec3 vP, vN;
uniform sampler2D tN, tS, tH;
uniform float uForces;
${DIG_GLSL}${USURE_GLSL}${PRE_GLSL} vec4 couche(vec2 p, vec2 gx, vec2 gy, float l) {
  float s = .92*exp2(-l), a = l*1.1+.35;
  mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a))*s;
  return textureGrad(tH, m*p+l*.37, m*gx, m*gy);
}
float rows(float v, float p) {
  float f = abs(fract(v/p)-.5)*2.;
  return smoothstep(.25, .75, f);
}
void main() {
  if (dug(vP.xz))discard;
  vec3 V = normalize(cameraPosition-vP), Ng = normalize(vN);
  float dist = length(cameraPosition-vP);
  vec2 p = vP.xz;
  vec4 n0 = texture(tN, p*.0011), n1 = texture(tN, p*.0093+.2), n2 = texture(tN, p*.071);
  vec2 su = p/${SPLAT.toFixed(1)}+.5;
  vec4 sp = texture(tS, clamp(su, 0., 1.))*step(abs(su.x-.5), .5)*step(abs(su.y-.5), .5);
  vec2 pr = vec2(p.x*.891-p.y*.454, p.x*.454+p.y*.891);
  Ph t = Ph(vec3(1.), vec2(0.), .5);
  float t2 = texture(tN, p*.047+.31).x, slope = 1.-Ng.y;
  // herbe
  float lush = sat(uSeason.w), ve = verdure();
  vec3 gr = pre(p, n1, n2, ve);
  vec3 a = gr;
  float rough = .95;
  vec2 gx = dFdx(p), gy = dFdy(p);
  float hb = .5;
  // champs en lanières, hors de la ville
  float far = smoothstep(235., 330., length(p-vec2(-70., 10.)))*smoothstep(.0, .04, .16-slope)*smoothstep(20., 40., abs(p.y-(218.+26.*sin(p.x/170.+.6)))-10.);
  if (far>.01) {
    vec2 cell = floor((p+vec2(n0.x*60., 0.))/vec2(210., 150.));
    float h = hash12(cell+3.);
    float an = h*2.4+.3;
    vec2 q = mat2(cos(an), -sin(an), sin(an), cos(an))*(p+n1.xy*5.);
    float st = floor(q.x/17.);
    float k = hash12(vec2(st, h*91.));
    float rw = rows(q.x, 1.6+k);
    vec3 f;
    float gn = lush;
    if (k<.30)f = mix(vec3(.24, .175, .105), vec3(.15, .10, .06), rw)*(.85+.3*n2.x);
    else if (k<.62) {
      f = mix(vec3(.16, .21, .055), vec3(.55, .42, .17), smoothstep(.35, .9, uSeason.z+(k-.45)*1.2+(1.-gn)*.15));
      f *= .8+.3*rw+.2*n2.x;
    } else if (k<.76)f = mix(vec3(.10, .16, .045), vec3(.22, .16, .09), rows(q.x, 2.6)*.8)*(.8+.4*n2.x);
    else f = gr*1.08;
    f = mix(f, vec3(.085, .115, .035), smoothstep(.93, .97, abs(fract(q.x/17.)-.5)*2.)*.7);
    a = mix(a, f, far*.92);
  }
  // terre battue, boue, pavé
  float gx1 = texture(tN, p*.37+.4).x;
  float dirt = smoothstep(.12, .55, sp.r*1.25+(gx1-.5)*.30+(n2.x-.5)*.4);
  dirt = max(dirt, smoothstep(.34, .55, slope));
  vec4 yd = vec4(0.);
  vec2 yu = (p-vec2(${AIRE.x.toFixed(1)}, ${AIRE.z.toFixed(1)}))/vec2(${AIRE.w.toFixed(1)}, ${AIRE.d.toFixed(1)});
  float dans = step(abs(yu.x-.5), .5)*step(abs(yu.y-.5), .5);
  if (dans>.5)yd = texture(tY, yu);
  float us = usure(yd.r, (gx1-.5)*.26+(n2.x-.5)*.34+(n1.x-.5)*.16), orn = yd.b*smoothstep(.1, .45, uUse)*(.45+.55*us);
  dirt = max(dirt, max(us*.96, orn*.9));
  // la terre d'un vrai chemin, caillouteuse par endroits, fine et foulée ailleurs : les cailloux dépassent, aucun carreau ne se voit
  if (dirt>.004||sp.b>.02||vP.y<${(-13.4 + 1.6).toFixed(1)}) {
    Ph u = photoG(CHEMIN, p*.52, gx*.52, gy*.52), v = photoG(TERRE, pr*.62+.37, vec2(gx.x*.891-gx.y*.454, gx.x*.454+gx.y*.891)*.62, vec2(gy.x*.891-gy.y*.454, gy.x*.454+gy.y*.891)*.62);
    v.t = teinte(v, .55);
    v.n = vec2(.891*v.n.x+.454*v.n.y, -.454*v.n.x+.891*v.n.y);
    t = mele(u, v, smoothstep(.36, .62, n1.z*.45+n2.y*.55+(v.h-u.h)*.30));
    dirt = clamp(dirt+(t.h-.5)*.55*dirt*(1.-dirt)*4., 0., 1.);
  }
  hb = t.h*.5+t2*.5;
  // prairie : touffes, trèfles et fleurs
  // le feutre garde la même finesse à l'écran à toute distance ; sous les brins il est à l'ombre, au loin il en prend la clarté
  float pr0 = (1.-dirt)*(1.-far), loin = smoothstep(5., 40., dist);
  if (pr0>.02) {
    float lo = max(0., log2(max(dist, .5)/3.)), li = min(floor(lo), 6.), lf = smoothstep(.1, .9, min(lo-li, 1.));
    vec4 h1 = couche(p, gx, gy, li), h2 = couche(p, gx, gy, li+1.);
    vec2 h = mix(h1.rg, h2.rg, lf);
    float to = smoothstep(.36, .64, n2.x*.42+gx1*.58);
    vec3 b = mix(a, vec3(.27, .225, .11), smoothstep(.35, .8, h.g)*.5*(1.-loin*.6));
    b *= mix(mix(.10, 1.30, h.r), mix(.52, 1.42, h.r), loin)*mix(.80, 1.16, to);
    b *= mix(.80, .94, loin);
    a = mix(a, b, pr0);
    brillant = 1.-.90*pr0;
  }
  vec3 di = mix(vec3(.36, .285, .19), vec3(.25, .19, .125), n2.x+.1)*teinte(t, .95);
  di = mix(di, di*vec3(.50, .47, .45), uSeason.y*.8*(1.-t.h*.6));
  a = mix(a, di, dirt);
  rough = mix(rough, .90-.5*uSeason.y*(1.-t.h), dirt);
  if (yd.g>.01) {
    vec3 dc = mix(vec3(.72, .67, .55), vec3(.56, .40, .20), smoothstep(-36., -41., p.x)*smoothstep(22., 27., p.y));
    dc = mix(dc, vec3(.62, .49, .22), smoothstep(24., 27., p.x)*smoothstep(40., 42.5, p.y)*smoothstep(46., 43., p.x));
    dc = mix(dc, vec3(.86, .85, .80), smoothstep(43., 46., p.x)*step(26., p.y));
    dc = mix(dc, vec3(.09, .08, .075), smoothstep(12., 15., p.x)*smoothstep(27.5, 26., p.x)*smoothstep(29., 31., p.y)*smoothstep(40., 38., p.y));
    float ec = yd.g*smoothstep(.16, .5, uUse)*smoothstep(.18, .62, yd.g*.7+t.h*.45+(n2.x-.4)*.5);
    a = mix(a, dc*teinte(t, .8)*.94, ec*.82);
  }
  // de près : grain de sable
  if (dirt>.05&&dist<20.) {
    float kd = smoothstep(20., 8., dist)*dirt;
    vec4 g1 = texture(tN, p*1.9), g2 = texture(tN, p*6.3+.4);
    a *= mix(1., (.80+.32*g1.x)*(.86+.28*g2.x), kd);
  }
  a *= 1.-.42*orn*(1.-.4*t.h);
  float cob = smoothstep(.25, .5, sp.g)*step(0., 1.);
  Ph pv = t;
  if (cob>.01) { // pavés : la terre remplit les joints et mange les bords
    vec2 q = vec2(p.x*.966-p.y*.259, p.x*.259+p.y*.966)*.42;
    pv = photoG(PAVE, q, dFdx(q), dFdy(q));
    pv.n = vec2(.966*pv.n.x+.259*pv.n.y, -.259*pv.n.x+.966*pv.n.y);
    cob = smoothstep(.0, .22, cob*1.18-.62+(pv.h-.45)*1.1+(n2.x-.5)*.5+(gx1-.5)*.25);
    a = mix(a, mix(vec3(.45, .415, .355), vec3(.40, .375, .335), n2.y)*teinte(pv, .95), cob*.94);
    rough = mix(rough, .74-.34*uSeason.y, cob);
    hb = mix(hb, pv.h, cob);
  }
  if (sp.b>.02) {
    vec3 q = mix(vec3(.80, .74, .60), vec3(.62, .55, .42), sat(.5*lum(t.t)))*(.85+.25*n2.x);
    q *= .86+.14*rows(vP.y, .55);
    a = mix(a, q, smoothstep(.15, .6, sp.b+(t.h-.5)*.5));
  }
  float sand = smoothstep(${(WATER + 1.4).toFixed(1)}, ${(WATER + 0.2).toFixed(1)}, vP.y+n2.x*.7);
  a = mix(a, vec3(.27, .22, .145)*teinte(t, .6), sand);
  a = mix(a, vec3(lum(a))*vec3(.98, 1., 1.02), .0);
  vec3 N = Ng;
  float dl = sat(1.4-dist*.014);
  if (dl>0.&&dirt>.02)N = bump(Ng, vP, p, mix(t.n, pv.n, cob), 1.05*dl*dirt);
  if (dans>.5&&orn>.004) {
    vec2 e = 1./vec2(textureSize(tY, 0));
    N = normalize(N+vec3(texture(tY, yu+vec2(e.x, 0.)).b-yd.b, 0., texture(tY, yu+vec2(0., e.y)).b-yd.b)*1.5*dl*smoothstep(.1, .45, uUse));
  }
  // flaques et neige
  float pud = uSeason.y*max(smoothstep(.55, .8, dirt)*smoothstep(.46, .36, t2*.6+n2.x*.4), smoothstep(.35, .8, orn)*.9);
  if (pud>.01) {
    a = mix(a, a*.45, pud);
    rough = mix(rough, .06, pud);
    N = normalize(mix(N, Ng, pud));
  }
  float sn = uSeason.x*smoothstep(.0, .35, uSeason.x*1.25-.25+hb*.5-dirt*.36-slope*1.4+(n1.x-.5)*.5);
  a = mix(a, vec3(.86, .89, .94), sn);
  rough = mix(rough, .85, sn);
  if (uForces>.01)a = mix(a, vec3(lum(a)), uForces*.7);
  Surf s;
  s.P = vP;
  s.N = N;
  s.Ng = Ng;
  s.V = V;
  s.alb = a;
  s.rough = rough;
  s.f0 = .03;
  s.metal = 0.;
  s.ao = mix(.7+.3*t.h, .9, pr0);
  s.trans = pr0*(.34+2.2*pow(sat(dot(-V, uSunDir)), 3.));
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    for (const piece of pieces) {
      const maillage = new THREE.Mesh(piece, this.mat);
      maillage.matrixAutoUpdate = false;
      maillage.ws = piece.boundingSphere;
      rendu.add(maillage, { shadow: [2] });
    }

    this.river();
  }

  river() {
    const nombre = 150;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= nombre; i++) {
      const u = (i / nombre) * 2 - 1;
      const x = Math.sign(u) * (abs(u) * 420 + abs(u) ** 3 * 2300);
      const z = riverZ(x);
      const w = riverW(x) + 7;
      pos.push(x, WATER, z - w, x, WATER, z + w);
      if (i) {
        const k = i * 2;
        idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometrie.setIndex(idx);
    geometrie.computeBoundingSphere();
    this.water = litMaterial({
      name: 'eau',
      uniforms: { tN: T.noise, uCrue: { value: 0 } },
      vert: `
in vec3 position;
uniform float uCrue;
out vec3 vP;
void main() {
  vP = position;
  vP.y += uCrue;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      frag: /* glsl */ `
in vec3 vP;
uniform sampler2D tN;
uniform float uCrue;
void main() {
  vec3 V = normalize(cameraPosition-vP);
  float d = length(cameraPosition-vP);
  vec2 p = vP.xz;
  float t = uTime;
  vec2 a = texture(tN, p*.021+vec2(-t*.010, t*.003)).xy+texture(tN, p*.067+vec2(-t*.024, -t*.008)).zx+texture(tN, p*.23+vec2(-t*.04, t*.021)).xz*.6;
  vec2 b = texture(tN, p*.021+vec2(-t*.010, t*.003)+.004).xy+texture(tN, p*.067+vec2(-t*.024, -t*.008)+.004).zx+texture(tN, p*.23+vec2(-t*.04, t*.021)+.006).xz*.6;
  float ka = 2.4/(1.+d*.03);
  vec3 N = normalize(vec3((a.x-b.x)*ka, 1., (a.y-b.y)*ka));
  float ice = uSeason.x*smoothstep(.5, .62, texture(tN, p*.012).x);
  vec3 deep = mix(mix(vec3(.022, .042, .034), vec3(.05, .048, .03), uSeason.y), vec3(.125, .098, .062), sat(uCrue*.62));
  Surf s;
  s.P = vP;
  s.N = N;
  s.Ng = vec3(0., 1., 0.);
  s.V = V;
  s.alb = mix(deep, vec3(.62, .68, .72), ice*.7);
  s.rough = mix(mix(.10, .30, sat(d/160.)), .4, ice);
  s.f0 = .025;
  s.metal = 0.;
  s.ao = 1.;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  float F = .02+.98*pow(1.-max(dot(N, V), 0.), 5.);
  vec3 r = reflect(-V, N);
  r.y = abs(r.y);
  c.rgb = mix(c.rgb, skyRefl(r, .03), F*(1.-ice*.7));
  c.rgb = applyFog(c.rgb, vP);
  oCol = vec4(c.rgb, 0.);
}
`,
    });
    const waterMesh = new THREE.Mesh(geometrie, this.water);
    waterMesh.frustumCulled = false;
    this.rendu.add(waterMesh, {});
    this.waterMesh = waterMesh;
  }
}
