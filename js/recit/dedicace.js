import * as THREE from 'three';
import { litMaterial, G } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { Mason, frame, MAT } from '../arch/builder.js';
import { Decor, PORTES } from '../arch/portails.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { freeCraft, freeStone } from '../world/pool.js';
import { Marque } from './objets.js';
import { devant } from './gestes.js';
import { DOIGT } from './doigt.js';
import { clamp, damp, lerp } from '../core/util.js';
const { PI, sin, cos, hypot, atan2, max, min, abs, floor, random } = Math;
const TAU = PI * 2;

// Le jour de la dédicace : douze croix rouges et leurs chandelles, deux bandes de cendre où
// l'évêque écrit toutes
// les lettres, la dalle du vieux maître, et la grande porte qu'on ouvre du dedans.

// ── Les lettres ───────────────────────────────────────────────────────────────
const arc = (cx, cy, rx, ry, a0, a1, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const angle = (lerp(a0, a1, i / n) * PI) / 180;
    return [cx + rx * cos(angle), cy + ry * sin(angle)];
  });
/**
 * Vingt-trois lettres au trait, comme on les trace du doigt : hauteur 1, axe au milieu. Ni J, ni U,
 * ni W : le siècle s'en passe.
 */
export const TRAITS = {
  A: [[[-0.33, 0], [0, 1]], [[0, 1], [0.33, 0]], [[-0.21, 0.35], [0.21, 0.35]]],
  B: [
    [[-0.24, 1], [-0.24, 0]],
    [[-0.24, 1], [-0.02, 1], ...arc(-0.02, 0.76, 0.25, 0.24, 90, -90), [-0.24, 0.52]],
    [[-0.24, 0.52], [0, 0.52], ...arc(0, 0.26, 0.3, 0.26, 90, -90), [-0.24, 0]],
  ],
  C: [arc(0.06, 0.5, 0.4, 0.5, 48, 312, 22)],
  D: [
    [[-0.26, 1], [-0.26, 0]],
    [[-0.26, 1], [-0.08, 1], ...arc(-0.08, 0.5, 0.42, 0.5, 90, -90, 18), [-0.26, 0]],
  ],
  E: [
    [[-0.22, 1], [-0.22, 0]], [[-0.22, 1], [0.26, 1]], [[-0.22, 0.52], [0.18, 0.52]],
    [[-0.22, 0], [0.28, 0]],
  ],
  F: [[[-0.22, 1], [-0.22, 0]], [[-0.22, 1], [0.28, 1]], [[-0.22, 0.52], [0.18, 0.52]]],
  G: [arc(0.04, 0.5, 0.4, 0.5, 48, 330, 22), [[0.39, 0.06], [0.39, 0.44], [0.12, 0.44]]],
  H: [[[-0.28, 1], [-0.28, 0]], [[0.28, 1], [0.28, 0]], [[-0.28, 0.52], [0.28, 0.52]]],
  I: [[[0, 1], [0, 0]], [[-0.1, 1], [0.1, 1]], [[-0.1, 0], [0.1, 0]]],
  K: [[[-0.24, 1], [-0.24, 0]], [[0.28, 1], [-0.24, 0.44]], [[-0.08, 0.6], [0.31, 0]]],
  L: [[[-0.22, 1], [-0.22, 0], [0.28, 0]]],
  M: [
    [[-0.36, 0], [-0.27, 1]], [[-0.27, 1], [0, 0.22]], [[0, 0.22], [0.27, 1]],
    [[0.27, 1], [0.36, 0]],
  ],
  N: [[[-0.28, 0], [-0.28, 1]], [[-0.28, 1], [0.28, 0]], [[0.28, 0], [0.28, 1]]],
  O: [arc(0, 0.5, 0.42, 0.5, 90, 450, 30)],
  P: [
    [[-0.22, 1], [-0.22, 0]],
    [[-0.22, 1], [0, 1], ...arc(0, 0.74, 0.27, 0.26, 90, -90), [-0.22, 0.48]],
  ],
  Q: [arc(0, 0.5, 0.42, 0.5, 90, 450, 30), [[0.1, 0.22], [0.42, -0.08]]],
  R: [
    [[-0.24, 1], [-0.24, 0]],
    [[-0.24, 1], [-0.02, 1], ...arc(-0.02, 0.75, 0.26, 0.25, 90, -90), [-0.24, 0.5]],
    [[-0.02, 0.5], [0.3, 0]],
  ],
  S: [[...arc(0, 0.75, 0.25, 0.25, 30, 270, 16), ...arc(0, 0.25, 0.27, 0.25, 90, -150, 16)]],
  T: [[[-0.34, 1], [0.34, 1]], [[0, 1], [0, 0]]],
  V: [[[-0.33, 1], [0, 0]], [[0, 0], [0.33, 1]]],
  X: [[[-0.32, 1], [0.32, 0]], [[0.32, 1], [-0.32, 0]]],
  Y: [[[-0.33, 1], [0, 0.48]], [[0.33, 1], [0, 0.48]], [[0, 0.48], [0, 0]]],
  Z: [[[-0.29, 1], [0.29, 1], [-0.29, 0], [0.29, 0]]],
};
export const ALPHABET = Object.keys(TRAITS);
const long = (liste) => {
  let s = 0;
  for (let i = 1; i < liste.length; i++) {
    s += hypot(liste[i][0] - liste[i - 1][0], liste[i][1] - liste[i - 1][1]);
  }

  return s;
};

/**
 * Où est le doigt quand la lettre est tracée à la part k ; leve : il passe d'un trait à l'autre.
 */
export function doigtSur(c, k) {
  const liste = TRAITS[c];
  const T = liste.map(long);
  const saut = 0.16;
  const tot = T.reduce((total, valeur) => total + valeur, 0) + saut * (liste.length - 1);
  let s = clamp(k) * tot;
  for (let i = 0; i < liste.length; i++) {
    if (s <= T[i] || (i === liste.length - 1 && s <= T[i] + 1e-6)) {
      let q = min(s, T[i]);
      for (let j = 1; j < liste[i].length; j++) {
        const a = liste[i][j - 1];
        const b = liste[i][j];
        const distance = hypot(b[0] - a[0], b[1] - a[1]);
        if (q <= distance || j === liste[i].length - 1) {
          const f = distance ? min(1, q / distance) : 0;
          return { u: lerp(a[0], b[0], f), v: lerp(a[1], b[1], f), leve: 0 };
        }

        q -= distance;
      }
    }

    s -= T[i];
    if (s < saut && i < liste.length - 1) {
      const a = liste[i][liste[i].length - 1];
      const b = liste[i + 1][0];
      const f = s / saut;
      return { u: lerp(a[0], b[0], f), v: lerp(a[1], b[1], f), leve: sin(f * PI) };
    }

    s -= saut;
  }

  const l = liste[liste.length - 1];
  const p = l[l.length - 1];
  return { u: p[0], v: p[1], leve: 0 };
}

/**
 * Les traits d'un mot couché ou gravé, pour Marque. h : hauteur des lettres ; le mot est centré sur
 * o.
 */
export function ecrit(mot, h, { pas = 0.86, x = 0, y = 0 } = {}) {
  const nombre = mot.length;
  const liste = [];
  [...mot].forEach((c, i) => {
    const X = x + (i - (nombre - 1) / 2) * pas * h;
    for (const l of TRAITS[c] || []) {
      liste.push(l.map((p) => [X + p[0] * h, y + p[1] * h]));
    }
  });
  return liste;
}

// Planche des lettres : dans chaque case, à quel moment le trait passe (rouge) et à quelle distance
// il est (vert).
const CASE = 96;
const COL = 6;
const LIG = 4;
const PORTE = 0.2;
const planches = new WeakMap();

function planche(monde) {
  let t = planches.get(monde.rendu);
  if (t) {
    return t;
  }

  const W = CASE * COL;
  const H = CASE * LIG;
  const octets = new Uint8Array(W * H * 4);
  ALPHABET.forEach((c, rang) => {
    const liste = TRAITS[c];
    const T = liste.map(long);
    const saut = 0.16;
    const tot = T.reduce((total, valeur) => total + valeur, 0) + saut * (liste.length - 1);
    const liste2 = [];
    let s0 = 0;
    liste.forEach((l, i) => {
      let s = s0;
      for (let j = 1; j < l.length; j++) {
        const a = l[j - 1];
        const b = l[j];
        const distance = hypot(b[0] - a[0], b[1] - a[1]);
        liste2.push([
          a[0],
          a[1],
          b[0] - a[0],
          b[1] - a[1],
          distance * distance || 1e-9,
          s / tot,
          distance / tot,
        ]);
        s += distance;
      }

      s0 += T[i] + saut;
    });
    const cx = (rang % COL) * CASE;
    const cy = floor(rang / COL) * CASE;
    for (let y = 0; y < CASE; y++) {
      for (let x = 0; x < CASE; x++) {
        const u = ((x + 0.5) / CASE - 0.5) * 1.4;
        const v = ((y + 0.5) / CASE) * 1.4 - 0.2;
        let d = 9;
        let k = 1;
        for (const q of liste2) {
          const part = clamp(((u - q[0]) * q[2] + (v - q[1]) * q[3]) / q[4]);
          const distance = hypot(u - q[0] - q[2] * part, v - q[1] - q[3] * part);
          if (distance < d) {
            d = distance;
            k = q[5] + q[6] * part;
          }
        }

        const o = ((cy + y) * W + cx + x) * 4;
        octets[o] = k * 250;
        octets[o + 1] = min(1, d / PORTE) * 255;
        octets[o + 3] = 255;
      }
    }
  });
  t = new THREE.DataTexture(octets, W, H);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  planches.set(monde.rendu, t);
  return t;
}

/**
 * Une bande de cendre sur le dallage. De A vers B, le mot est écrit une lettre par pas, debout pour qui marche de A vers B
 * (ligne : couché en travers, pour qui le lit de face). verse : longueur versée ; k : nombre de lettres écrites.
 */
export class Cendre {
  constructor(
    monde,
    A,
    B,
    mot,
    { w: largeur = 1.32, y = 0.007, ligne = 0, h: hauteur = 0.98, trait = 0.08, plein = 0 } = {},
  ) {
    const dx = B[0] - A[0];
    const dz = B[1] - A[1];
    const l = (this.long = hypot(dx, dz));
    const e = [dx / l, dz / l];
    const n = [e[1], -e[0]];
    const liste = [];
    const liste2 = [];
    const liste3 = [];
    this.A = A;
    this.e = e;
    this.n = n;
    this.mot = mot;
    this.pas = l / mot.length;
    this.ligne = ligne;
    this.h = hauteur;
    this.y = y; // n : à gauche quand on va de A vers B
    const nombre = max(1, Math.ceil(l / 2));
    for (let i = 0; i <= nombre; i++) {
      for (const t of [-1, 1]) {
        const s = (i / nombre) * l;
        liste.push(
          A[0] + e[0] * s + (n[0] * t * largeur) / 2,
          y,
          A[1] + e[1] * s + (n[1] * t * largeur) / 2,
        );
        liste2.push(s, (t * largeur) / 2);
      }
    }

    for (let i = 0; i < nombre; i++) {
      const k = i * 2;
      liste3.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(liste2, 2));
    geometrie.setIndex(liste3);
    const idx = new Float32Array(16).fill(-1);
    [...mot].slice(0, 16).forEach((c, i) => {
      idx[i] = ALPHABET.indexOf(c);
    });
    this.u = {
      uV: { value: plein ? 1e3 : 0 },
      uK: { value: 0 },
      uM: { value: new THREE.Vector4(l, largeur, this.pas, mot.length) },
      uH: { value: new THREE.Vector3(hauteur, trait, ligne) },
      uI: { value: idx },
      uB: { value: new THREE.Vector4(e[0], e[1], n[0], n[1]) },
      uS: { value: new THREE.Vector2(-1, 0) },
    };
    const mat = litMaterial({
      name: 'cendre',
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -6,
      uniforms: { tNoise: TX.noise, tAlpha: { value: planche(monde) }, ...this.u },
      vert: `
in vec3 position;
in vec2 uv;
out vec3 vP;
out vec2 vU;
void main() {
  vP = position;
  vU = uv;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      frag: /* glsl */ `
in vec3 vP;
in vec2 vU;
uniform sampler2D tNoise, tAlpha;
uniform float uV, uK, uI[16];
uniform vec4 uM, uB;
uniform vec3 uH;
uniform vec2 uS;
float haut(vec2 s) {
  float e = 0., r = clamp(floor(s.x/uM.z), 0., uM.w-1.);
  int i = int(r);
  float g = uI[i];
  if (g<0.)return 0.;
  vec2 c = vec2(s.x-(r+.5)*uM.z, s.y);
  vec2 q = uH.z>.5?vec2(c.x, c.y+uH.x*.5):vec2(-c.y, c.x+uH.x*.5);
  q /= uH.x;
  vec2 t = vec2(q.x/1.4+.5, (q.y+.2)/1.4);
  if (t.x<.01||t.x>.99||t.y<.01||t.y>.99)return 0.;
  vec4 a = textureLod(tAlpha, (vec2(mod(g, ${COL}.), floor(g/${COL}.))+t)/vec2(${COL}., ${LIG}.), 0.);
  if (a.x*1.02>clamp(uK-r, 0., 1.)*1.03)return 0.;
  float d = a.y*${PORTE.toFixed(2)}/uH.y;
  return d<1.?-1.+d*d*.9:.42*exp(-(d-1.)*(d-1.)*7.);
}
void main() {
  vec4 n = texture(tNoise, vP.xz*.71), m = texture(tNoise, vP.xz*3.9), f = texture(tNoise, vP.xz*13.);
  float b = abs(vU.y)/(uM.y*.5), j = b+(n.x-.5)*.34+(m.y-.5)*.22;
  float bo = min(vU.x, uM.x-vU.x)/.22;
  if (j>.92||bo+(m.x-.5)*.8<.18||(uV<0.?uM.x-vU.x:vU.x)>abs(uV)+(m.x-.5)*.35)discard;
  float h = haut(vU);
  if (h<-.50+(f.x-.5)*.34)discard;
  float mince = smoothstep(.62, .92, j);
  if (f.y<mince*.62)discard;
  vec2 E = vec2(.012, 0.);
  float hx = haut(vU+E.xy)-haut(vU-E.xy), hy = haut(vU+E.yx)-haut(vU-E.yx);
  vec2 r = vec2(hx, hy)*.42+(m.xy-.5)*.34+(f.xy-.5)*.30;
  Surf s;
  s.P = vP;
  s.Ng = vec3(0., 1., 0.);
  s.N = normalize(vec3(-r.x*uB.x-r.y*uB.z, 1., -r.x*uB.y-r.y*uB.w));
  s.V = normalize(cameraPosition-vP);
  s.alb = mix(vec3(.50, .485, .46), vec3(.80, .785, .755), smoothstep(.22, .62, n.y*.45+m.z*.55))*(.90+.20*f.z)*(1.+.22*max(h, 0.))*(1.+uS.y*(1.-smoothstep(.34, .64, abs(vU.x/uM.z-.5-uS.x))));
  s.rough = .98;
  s.f0 = .02;
  s.metal = 0.;
  s.ao = 1.-.35*smoothstep(0., -.42, h);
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
    geometrie.computeBoundingSphere();
    o.ws = geometrie.boundingSphere;
    monde.rendu.add(o, {});
    this.monde = monde;
  }

  /** Milieu de la i-ème lettre, au sol. */
  lettre(i) {
    const s = (i + 0.5) * this.pas;
    return [this.A[0] + this.e[0] * s, this.A[1] + this.e[1] * s];
  }

  /** Un point de la i-ème lettre : u à droite, v vers le haut de la lettre, de 0 à 1. */
  point(i, u, v) {
    const [x, z] = this.lettre(i);
    const a = u * this.h;
    const b = (v - 0.5) * this.h;
    const { e, n } = this;
    return this.ligne
      ? [x + e[0] * a + n[0] * b, this.y, z + e[1] * a + n[1] * b]
      : [x + e[0] * b - n[0] * a, this.y, z + e[1] * b - n[1] * a];
  }

  /** Longueur versée depuis A ; négative : depuis B. */
  verse(s) {
    this.u.uV.value = s;
    return this;
  }

  lettres(k) {
    this.u.uK.value = k;
    return this;
  }

  /** Éclaircit la lettre qu'on regarde (-1 : aucune). */
  vise(i, v = 0.5) {
    this.u.uS.value.set(i, i < 0 ? 0 : v);
    return this;
  }

  montre(b) {
    this.m.visible = b;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}

// ── Les croix et leurs chandelles ─────────────────────────────────────────────
/** Rayon du cercle de la croix, hauteur de son milieu, et place de la flamme devant elle. */
export const RC = 0.27;
export const YC = 1.74;
export const FL = [-0.165, 0.175];
/**
 * Une croix peinte sur son rond de chaux. o : milieu, contre le mur ; n : sens du mur, vers l'église.
 * k : le cercle (0 à 1, puis le second de 1 à 2) ; a : les quatre arcs (0 à 4) ; f : les quatre bras remplis (0 à 4).
 */
export class Croix {
  constructor(monde, o, n, { fini = 1, seed = 0 } = {}) {
    const d = [n[1], -n[0]];
    const R = RC * 1.34;
    const liste = [];
    const liste2 = [];
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      liste.push(
        o[0] + d[0] * u * R + n[0] * 0.006,
        o[1] + v * R,
        o[2] + d[1] * u * R + n[1] * 0.006,
      );
      liste2.push(u * 1.34, v * 1.34);
    }

    this.o = o;
    this.n = n;
    this.d = d;
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(liste2, 2));
    geometrie.setIndex([0, 1, 2, 0, 2, 3]);
    this.u = {
      uE: { value: new THREE.Vector4(fini ? 2 : 0, fini ? 4 : 0, fini ? 4 : 0, 0) },
      uN: { value: new THREE.Vector3(n[0], 0, n[1]) },
      uS: { value: seed },
    };
    const mat = litMaterial({
      name: 'croix',
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -4,
      uniforms: { tNoise: TX.noise, ...this.u },
      vert: `
in vec3 position;
in vec2 uv;
out vec3 vP;
out vec2 vU;
void main() {
  vP = position;
  vU = uv;
  gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.);
}
`,
      frag: /* glsl */ `
in vec3 vP;
in vec2 vU;
uniform sampler2D tNoise;
uniform vec4 uE;
uniform vec3 uN;
uniform float uS;
void main() {
  vec2 q = vU, w = q*.27+uS*.37;
  float r = length(q);
  vec4 n = texture(tNoise, w*1.9), m = texture(tNoise, w*6.7), g = grain(PIERRE, w*1.6);
  float bo = 1.24+(n.x-.5)*.16+(m.y-.5)*.07;
  if (r>bo)discard;
  if (m.z<smoothstep(bo-.16, bo, r)*.62)discard;
  float L = .030, li = 0., a = fract(atan(q.x, q.y)/6.2831853+1.);
  if (a<uE.x)li = 1.-smoothstep(L*.55, L, abs(r-1.)+(m.x-.5)*.016);
  if (a<uE.x-1.)li = max(li, 1.-smoothstep(L*.40, L*.8, abs(r-1.125)+(m.x-.5)*.014));
  float de = step(r, .985);
  for (int i = 0; i<4; i++) {
    float x = float(i)*1.5707963+.7853982;
    vec2 c = vec2(sin(x), cos(x)), d = q-c;
    float l = length(d), t = (atan(-c.x*d.y+c.y*d.x, -dot(c, d))+1.32)/2.64;
    de *= smoothstep(.612, .628, l+(m.x-.5)*.012);
    if (r<1.&&t<clamp(uE.y-float(i), 0., 1.))li = max(li, 1.-smoothstep(L*.5, L*.92, abs(l-.62)+(m.x-.5)*.014));
  }
  int p = abs(q.y)>abs(q.x)?(q.y>0.?0:2):(q.x>0.?1:3);
  float f = clamp(uE.z-float(p), 0., 1.), pe = de*smoothstep(.0, .05, f*1.22-r+(m.w-.5)*.12+(texture(tNoise, (p%2==0?w.yx:w.xy)*vec2(1.5, 17.)).x-.5)*.20);
  vec3 cx = vec3(.80, .745, .62)*(.84+.26*m.x)*(.9+.2*n.y), ro = vec3(.46, .070, .030)*(.70+.5*m.y)*(.86+.28*g.w);
  float e = max(li, pe)*(.90+.10*m.z);
  Surf s;
  s.P = vP;
  s.Ng = uN;
  s.V = normalize(cameraPosition-vP);
  s.N = normalize(uN+vec3(uN.z, 0., -uN.x)*(m.x-.5)*.22+vec3(0., 1., 0.)*(m.y-.5)*.22);
  s.alb = mix(cx, ro, e);
  s.rough = .94;
  s.f0 = .03;
  s.metal = 0.;
  s.ao = 1.;
  s.trans = 0.;
  float y = q.y+.55;
  s.emis = s.alb*vec3(1., .55, .23)*uE.w*1.5/(.42+q.x*q.x+y*y);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    const m = (this.m = new THREE.Mesh(geometrie, mat));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    geometrie.computeBoundingSphere();
    m.ws = geometrie.boundingSphere;
    monde.rendu.add(m, {});
    this.monde = monde;
  }

  cercle(k) {
    this.u.uE.value.x = k;
    return this;
  }

  arcs(k) {
    this.u.uE.value.y = k;
    return this;
  }

  rouge(k) {
    this.u.uE.value.z = k;
    return this;
  }

  lueur(k) {
    this.u.uE.value.w = k;
    return this;
  }

  /** Un point du mur, en rayons de croix. */
  point(u, v, e = 0) {
    return [
      this.o[0] + this.d[0] * u * RC + this.n[0] * e, this.o[1] + v * RC,
      this.o[2] + this.d[1] * u * RC + this.n[1] * e,
    ];
  }

  montre(b) {
    this.m.visible = b;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}
const st = (liste) =>
  liste.map((p, i) => {
    const a = liste[max(0, i - 1)];
    const b = liste[min(liste.length - 1, i + 1)];
    const x = b[0] - a[0];
    const y = b[1] - a[1];
    const distance = hypot(x, y) || 1;
    return [p[0], p[1], y / distance, -x / distance];
  });
const fait = (seed, action) => {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  action(macon);
  const g = macon.finish();
  return g.done || g.geo;
};

const GEO = {};
/**
 * Le bras de fer sous la croix, et sa chandelle neuve. Origine au milieu de la croix, +z vers
 * l'église.
 */
const bras = () =>
  (GEO.b ||= fait(8810, (macon) => {
    const F = WM.IRON;
    macon.stone(1, F);
    macon.box(-0.028, 0.028, -0.5, -0.385, 0, 0.01, [0, 0, 0, 0, 0, 0]);
    const liste = [[-0.475, 0.008], [-0.47, 0.06], [-0.445, 0.11], [-0.4, 0.15], [-0.345, FL[1]]];
    for (let i = 1; i < liste.length; i++) {
      pole(
        macon,
        [0, liste[i - 1][0], liste[i - 1][1]],
        [0, liste[i][0], liste[i][1]],
        0.0085,
        0.008,
        1,
        F,
        6,
        i === liste.length - 1,
      );
    }

    pole(macon, [0, -0.4, 0.008], [0, -0.415, 0.125], 0.006, 0.006, 1, F, 5);
    const v = Array.from({ length: 11 }, (_, i) => {
      const angle = -PI / 2 + (i / 10) * 1.6 * PI;
      const rayon = 0.034 * (1 - i / 14);
      return [-0.44 + rayon * sin(angle) + 0.02, 0.05 + rayon * cos(angle)];
    });
    for (let i = 1; i < v.length; i++) {
      pole(macon, [0, v[i - 1][0], v[i - 1][1]], [0, v[i][0], v[i][1]], 0.0055, 0.0052, 1, F, 5);
    }

    const q = macon.f;
    macon.f = frame(0, FL[1], 0, -0.345);
    macon.stone(1, F);
    macon.lathe(
      0,
      0,
      [
        st([ [0.001, 0], [0.046, 0.005], [0.053, 0.019], ]),
        st([ [0.053, 0.019], [0.044, 0.013], [0.017, 0.011], ]),
      ],
      { n: 14, g: 0 },
    );
    macon.stone(1, WM.CLOTH);
    macon.lathe(
      0,
      0,
      [
        st([ [0.018, 0.01], [0.0165, 0.09], [0.015, 0.165], ]),
        [[0.015, 0.165, 0, 1], [0.001, 0.16, 0, 1]],
      ],
      { n: 11, g: 0 },
    );
    macon.lathe(
      0.011,
      0.009,
      [st([ [0.004, 0.03], [0.0058, 0.09], [0.003, 0.15], ])],
      { n: 6, g: 0 },
    );
    macon.stone(1, WM.HIDE);
    pole(macon, [0, 0.16, 0], [0.002, 0.18, 0], 0.0016, 0.0012, 1, WM.HIDE, 4);
    macon.f = q;
  }));
/** Un chandelier de fer sur pied, sa chandelle à hauteur de visage. */
const PIED = 1.34;
const pied = () =>
  (GEO.p ||= fait(8811, (macon) => {
    const F = WM.IRON;
    for (let i = 0; i < 3; i++) {
      const angle = (i * TAU) / 3 + 0.3;
      const cosinus = cos(angle);
      const sinus = sin(angle);
      const liste = [
        [0.012, 0.34], [0.075, 0.25], [0.125, 0.11], [0.185, 0.03], [0.225, 0.012], [0.25, 0.03],
      ];
      for (let j = 1; j < liste.length; j++) {
        pole(
          macon,
          [cosinus * liste[j - 1][0], liste[j - 1][1], sinus * liste[j - 1][0]],
          [cosinus * liste[j][0], liste[j][1], sinus * liste[j][0]],
          0.0095,
          0.009,
          1,
          F,
          6,
          j === liste.length - 1,
        );
      }
    }

    macon.stone(1, F);
    macon.lathe(
      0,
      0,
      [
        st([
          [0.0125, 0.3], [0.012, 0.54], [0.0225, 0.565], [0.0225, 0.585], [0.012, 0.61],
          [0.0112, 0.92], [0.0205, 0.945], [0.0205, 0.962], [0.011, 0.985], [0.0105, PIED - 0.195],
        ]),
        st([[0.0105, PIED - 0.195], [0.056, PIED - 0.188], [0.064, PIED - 0.17]]),
        st([[0.064, PIED - 0.17], [0.054, PIED - 0.176], [0.018, PIED - 0.179]]),
      ],
      { n: 12, g: 0 },
    );
    macon.stone(1, WM.CLOTH);
    macon.lathe(
      0,
      0,
      [
        st([ [0.02, PIED - 0.18], [0.018, PIED - 0.09], [0.0165, PIED - 0.02], ]),
        [[0.0165, PIED - 0.02, 0, 1], [0.001, PIED - 0.026, 0, 1]],
      ],
      { n: 11, g: 0 },
    );
    macon.lathe(
      0.012,
      0.01,
      [st([ [0.004, PIED - 0.15], [0.0062, PIED - 0.09], [0.003, PIED - 0.03], ])],
      { n: 6, g: 0 },
    );
    macon.stone(1, WM.HIDE);
    pole(macon, [0, PIED - 0.025, 0], [0.002, PIED - 0.004, 0], 0.0016, 0.0012, 1, WM.HIDE, 4);
  }));
/** Un bout de chandelle dans sa coupelle de terre, à poser par terre. */
const LUMIGNON = 0.135;
const lumignon = () =>
  (GEO.lu ||= fait(8813, (macon) => {
    macon.stone(1, WM.EARTH);
    macon.lathe(
      0,
      0,
      [
        st([ [0.034, 0], [0.058, 0.01], [0.066, 0.028], ]),
        st([ [0.066, 0.028], [0.058, 0.024], [0.02, 0.012], ]),
      ],
      { n: 14, g: 0 },
    );
    macon.stone(1, WM.CLOTH);
    macon.lathe(
      0,
      0,
      [
        st([ [0.019, 0.012], [0.018, 0.07], [0.0165, LUMIGNON - 0.018], ]),
        [[0.0165, LUMIGNON - 0.018, 0, 1], [0.001, LUMIGNON - 0.024, 0, 1]],
      ],
      { n: 10, g: 0 },
    );
    macon.stone(1, WM.HIDE);
    pole(
      macon,
      [0, LUMIGNON - 0.024, 0],
      [0.0015, LUMIGNON - 0.003, 0],
      0.0016,
      0.0012,
      1,
      WM.HIDE,
      4,
    );
  }));
/** Le cierge qu'on porte à la main. */
const cierge = () =>
  (GEO.c ||= fait(8812, (macon) => {
    macon.stone(1, WM.CLOTH);
    macon.lathe(
      0,
      0,
      [
        [[0.001, -0.12, 0, -1], [0.0125, -0.12, 0, -1]],
        st([ [0.0125, -0.12], [0.0118, 0.1], [0.01, 0.3], ]),
        [[0.01, 0.3, 0, 1], [0.001, 0.296, 0, 1]],
      ],
      { n: 10, g: 0 },
    );
    macon.lathe(
      0.0085,
      0.003,
      [st([ [0.003, 0.12], [0.005, 0.2], [0.003, 0.29], ])],
      { n: 6, g: 0 },
    );
    macon.stone(1, WM.HIDE);
    pole(macon, [0, 0.296, 0], [0.002, 0.318, 0], 0.0016, 0.0012, 1, WM.HIDE, 4);
  }));
const TENUE_CIERGE = {
  p: [0.2, -0.27, 0.5],
  r: [0.1, 0, -0.06],
  d: { g: [0, -0.03, 0], ax: [0, 1, 0] },
};
const vecteur = new THREE.Vector3();

/**
 * Toutes les chandelles de l'église, et le cierge du joueur : les flammes, et la lumière des plus
 * proches.
 */
export class Chandelles {
  /**
   * nb : combien de flammes éclairent la pierre à la fois ; nuit : l'œil fait au noir voit plus
   * loin (1 à 10).
   */
  constructor(recit) {
    this.Q = recit;
    this.L = [];
    this.main = null;
    this.vent = 0;
    this.arret = recit.chaque((dt) => this.pas(dt));
    recit.suit(this);
  }

  /**
   * Une croix finie (ou à peindre) et sa chandelle. mur : [x, z] du milieu, contre le mur ; n :
   * vers l'église.
   */
  croix(cle, [x, z], n, { fini = 1, bras: b = 1, y = YC, allumee = 0 } = {}) {
    const recit = this.Q;
    const c = recit.suit(new Croix(recit.monde, [x, y, z], n, { fini, seed: this.L.length + 1 }));
    const l = {
      cle,
      c,
      x,
      y,
      z,
      n,
      k: allumee,
      v: allumee,
      f: 0,
      t: random() * 9,
      p: [x + n[0] * FL[1], y + FL[0], z + n[1] * FL[1]],
    };
    if (b) {
      this.bras(l);
    }

    this.L.push(l);
    return l;
  }

  /**
   * Un chandelier sur pied, allumé. f : ce qu'il donne de lumière (davantage en plein jour, où
   * l'œil est moins ouvert).
   */
  pied(cle, x, z, { f = 1, a = 0, k = 1 } = {}) {
    const recit = this.Q;
    const o = recit.chose(pied(), freeCraft()).pose(x, 0, z, a);
    const l = {
      cle,
      c: { lueur() {} },
      o,
      x,
      y: PIED,
      z,
      n: [0, 0],
      k,
      v: k,
      f: 0,
      t: random() * 9,
      p: [x, PIED - 0.004, z],
      jamais: 1,
      e: f,
    };
    o.d = [0.14, 0.6, 0.14];
    this.L.push(l);
    return l;
  }

  /** Une petite chandelle posée par terre. */
  sol(cle, x, z, { f = 1, k = 1, y = 0 } = {}) {
    const recit = this.Q;
    const o = recit.chose(lumignon(), freeCraft()).pose(x, y, z, random() * 6);
    const l = {
      cle,
      c: { lueur() {} },
      o,
      x,
      y: y + LUMIGNON,
      z,
      n: [0, 0],
      k,
      v: 0,
      f: 0,
      t: random() * 9,
      p: [x, y + LUMIGNON, z],
      jamais: 1,
      e: f,
    };
    this.L.push(l);
    return l;
  }

  bras(l) {
    l.b = this.Q.chose(bras(), freeCraft()).pose(l.x, l.y, l.z, atan2(l.n[0], l.n[1]));
    return l;
  }

  de(cle) {
    return this.L.find((element) => element.cle === cle);
  }

  /** Quelqu'un marche avec un cierge allumé : sa flamme le suit. */
  porteur(acteur, oui = true) {
    this.gens = (this.gens || []).filter((q) => q !== acteur);
    acteur.outil = oui ? 'CANDLE' : 0;
    acteur.geste = oui ? 'veille' : 'repos';
    if (!acteur.route) {
      acteur.prend();
    }

    if (oui) {
      acteur.feu ||= { c: { lueur() {} }, p: [0, 0, 0], k: 1, v: 1, f: 0, e: 0.85 };
      this.gens.push(acteur);
    }

    return acteur;
  }

  allume(l, k = 1) {
    l.k = k;
    return this;
  }

  tout(k = 1, net = false) {
    for (const l of this.L) {
      if (!l.jamais) {
        l.k = k;
        if (net) {
          l.v = k;
        }
      }
    }

    return this;
  }

  /** Donne au joueur un cierge allumé (ou le lui reprend). */
  porte(b) {
    const recit = this.Q;
    if (b) {
      const main = (this.main = recit.chose(cierge(), freeCraft()));
      main.tenue = TENUE_CIERGE;
      main.feu = 1;
      recit.tient(main);
    } else if (this.main) {
      if (recit.tenu === this.main) {
        recit.lache();
      }

      recit.jette(this.main);
      this.main = null;
    }

    return this.main;
  }

  /** Où brûle le cierge du joueur. */
  bout(h = 0.316) {
    const elements = this.main.m.matrixWorld.elements;
    return [
      elements[4] * h + elements[12], elements[5] * h + elements[13],
      elements[6] * h + elements[14],
    ];
  }

  pas(dt) {
    const recit = this.Q;
    const monde = recit.monde;
    const value = G.uBout.value;
    const position = monde.rendu.camera.position;
    const liste = [];
    const liste2 = [];
    const nombre = this.nb || 5;
    const nuit = this.nuit || 1;
    const fx = -sin(recit.joueur.cap);
    const fz = -cos(recit.joueur.cap);
    let n = 0;
    if (this.main && this.main.feu > 0.02) {
      const p = this.main.tenu || this.main.libre ? this.bout() : null;
      if (p) {
        const k = this.main.feu;
        value[n++].set(p[0], p[1] + 0.04, p[2], 0.95 * k);
        liste.push([p[0] + this.vent * 0.01, p[1], p[2], 0.046 * k * (0.94 + random() * 0.12), 0]);
      }
    }

    for (const l of this.L) {
      l.v = damp(l.v, l.k, l.k > l.v ? 3.2 : 5, dt);
      l.t += dt;
      if (l.v > 0.02) {
        const vent = l.vent || 0;
        const k = l.v * (l.gene ?? 1);
        liste.push([
          l.p[0] + vent * 0.02 * l.n[1], l.p[1] - 0.002 - abs(vent) * 0.004,
          l.p[2] - vent * 0.02 * l.n[0],
          0.054 * k * (1 - 0.4 * abs(vent)) * (0.95 + random() * 0.1), 0,
        ]);
        l.d = vecteur.set(...l.p).distanceTo(position);
        liste[liste.length - 1][3] *= 1 + max(0, l.d - 5) * 0.055 * (0.6 + 0.4 * nuit ** 0.5); // de loin, dans le noir, l'œil grossit les flammes
        liste2.push(l);
      } else {
        l.f = 0;
      }
    }

    for (const acteur of this.gens || []) {
      if (acteur.p.fade > 0.3) {
        const feu = acteur.feu;
        const q = acteur.p;
        const cosinus = cos(q.a);
        const sinus = sin(q.a);
        const x = q.x + (0.3 * sinus - 0.07 * cosinus) * q.s;
        const z = q.z + (0.3 * cosinus + 0.07 * sinus) * q.s;
        const y = q.y + 1.435 * q.s;
        feu.p[0] = x;
        feu.p[1] = y - 0.03;
        feu.p[2] = z;
        feu.d = vecteur.set(x, y, z).distanceTo(position);
        liste.push([
          x, y - 0.022, z, 0.046 * (0.94 + random() * 0.12) * (1 + max(0, feu.d - 5) * 0.055), 0,
        ]);
        liste2.push(feu);
      }
    }

    for (const l of liste2) {
      if (l.d > 9 && (l.p[0] - position.x) * fx + (l.p[2] - position.z) * fz < 0) {
        l.d *= 2.6;
      }
    } // loin derrière soi, une flamme n'éclaire rien de ce qu'on voit

    liste2.sort((premier, second) => premier.d - second.d);
    const m = nombre - n;
    liste2.forEach((element, i) => {
      const v = i < m ? 1 : 0;
      element.f = damp(element.f, v, v ? 2.6 : 9, dt);
      element.c.lueur(element.v * (element.gene ?? 1) * (1 - element.f) * 0.9 * nuit);
    });
    for (const l of liste2) {
      if (n >= nombre) {
        break;
      }

      if (l.f > 0.03) {
        value[n++].set(
          l.p[0],
          l.p[1] + 0.045,
          l.p[2],
          1.05 * nuit * (l.e || 1) * l.f * l.v * (l.gene ?? 1),
        );
      }
    }

    for (; n < value.length; n++) {
      value[n].w = 0;
    }

    monde.brasier = this.autres ? liste.concat(this.autres) : liste;
    monde.tf = 0;
  }

  ote() {
    this.arret?.();
    for (const b of G.uBout.value) {
      b.w = 0;
    }

    this.Q.monde.brasier = null;
    this.mort = true;
  }
}

// ── La dalle du vieux maître ──────────────────────────────────────────────────
const pierreDalle = () =>
  (GEO.d ||= fait(8820, (macon) => {
    macon.stone(0, MAT.ASHLAR);
    macon.box(-0.56, 0.56, -0.03, 0.012, -1.12, 1.12, [0, 0, 0, 0, 0, 0]);
  }));
/** Posée à plat dans le dallage, elle se lit debout, au bout, en regardant vers a. */
export function dalle(Q, x, z, a = PI / 2) {
  const monde = Q.monde;
  Q.chose(pierreDalle(), freeStone()).pose(x, 0, z, a);
  const h = [sin(a), 0, cos(a)];
  const d = [-cos(a), 0, sin(a)];
  const o = [x, 0.0135, z];
  const n = [0, 1, 0];
  const liste = [];
  for (const e of [0.5, 0.465]) {
    const f = 1.06 - (0.5 - e);
    liste.push([[-e, -f], [e, -f], [e, f], [-e, f], [-e, -f]]);
  }

  liste.push(
    ...ecrit('ICI·DORT', 0.125, { y: 0.8 }),
    ...ecrit('LE·MAITRE', 0.125, { y: 0.6, pas: 0.8 }),
    ...ecrit('IL·DISAIT', 0.105, { y: -0.72, pas: 0.84 }),
    ...ecrit('DEMAIN', 0.15, { y: -0.96, pas: 0.86 }),
  );
  {
    const y = 0.44;
    liste.push(
      [[0, y], [-0.235, -0.42]],
      [[0.018, y - 0.02], [0.255, -0.42]],
      arc(0, y + 0.035, 0.038, 0.038, 0, 360, 12),
      [[-0.105, 0.055], ...arc(0, 0.44, 0.4, 0.4, 254.8, 285.2, 6), [0.112, 0.055]],
    );
  } // le compas ouvert

  liste.push(
    [[-0.36, -0.5], [-0.36, 0.3]],
    [[-0.36, -0.5], [0.36, -0.5]],
    [[-0.32, -0.46], [-0.32, 0.3], [-0.36, 0.3]],
    [[-0.32, -0.46], [0.36, -0.46], [0.36, -0.5]],
  ); // l'équerre
  Q.suit(new Marque(monde, liste, o, d, n, 0.0085, h));
  return { x, z, a };
}

/** Le drap jeté sur la dalle, tant qu'elle n'est pas montrée. */
export const drap = (recit, x, z, a) =>
  recit
    .chose(
      (GEO.drap ||= fait(8822, (macon) => {
        macon.stone(1, WM.CLOTH);
        const X = 0.74;
        const Z = 1.32;
        const nx = 22;
        const nz = 34;
        const H = (u, v) => {
          const e = max(abs(u), abs(v));
          const pli = 0.5 + 0.5 * sin(u * 7 + sin(v * 3.1) * 1.6) * sin(v * 5.3 + u * 2);
          const bo = max(0, 1 - max(0, e - 0.8) / 0.2);
          return (
            0.006 +
            bo * 0.02 +
            pli * 0.016 * (0.35 + 0.65 * bo) +
            0.01 * sin(u * 23 + v * 9) * (1 - bo)
          );
        };

        const liste = [];
        for (let i = 0; i <= nx; i++) {
          const liste2 = [];
          for (let j = 0; j <= nz; j++) {
            const u = (i / nx) * 2 - 1;
            const v = (j / nz) * 2 - 1;
            const e = 0.02;
            const y = H(u, v);
            const hx = (H(u + e, v) - H(u - e, v)) / (2 * e * X);
            const hz = (H(u, v + e) - H(u, v - e)) / (2 * e * Z);
            const distance = hypot(hx, 1, hz);
            const w = 1 + 0.03 * sin(v * 9 + 2) * abs(u) + 0.02 * sin(u * 11) * abs(v);
            liste2.push(
              macon.v(
                u * X * w,
                y,
                v * Z * w,
                -hx / distance,
                1 / distance,
                -hz / distance,
                1,
                1,
                u * X,
                v * Z,
              ),
            );
          }

          liste.push(liste2);
        }

        for (let i = 0; i < nx; i++) {
          for (let j = 0; j < nz; j++) {
            macon.tri(liste[i][j], liste[i][j + 1], liste[i + 1][j], 0);
            macon.tri(liste[i + 1][j], liste[i][j + 1], liste[i + 1][j + 1], 0);
          }
        }
      })),
      freeCraft(),
    )
    .pose(x, 0.012, z, a);
/** Un mot gravé dans le dallage, à la place de la cendre. */
export const grave = (recit, C) => {
  const liste = [];
  [...C.mot].forEach((c, i) => {
    for (const l of TRAITS[c]) {
      liste.push(
        l.map((p) => {
          const q = C.point(i, p[0], p[1]);
          return [q[0] - C.A[0], q[2] - C.A[1]];
        }),
      );
    }
  });
  return recit.suit(
    new Marque(
      recit.monde,
      liste,
      [C.A[0], 0.0045, C.A[1]],
      [1, 0, 0],
      [0, 1, 0],
      0.012,
      [0, 0, 1],
    ),
  );
};

// ── La grande porte ───────────────────────────────────────────────────────────
/**
 * Les deux battants du portail du milieu, et le fléau qui les tient : une barre sur son pivot,
 * qu'on fait tourner d'un quart de tour. ouvre(k) : 0 fermé, 1 grand ouvert.
 */
export class Portail {
  constructor(recit, { barre = 1, ouvert = 0 } = {}) {
    const monde = recit.monde;
    const centre = PORTES.centre;
    const w = monde.plan.D.xF;
    this.Q = recit;
    this.x = w + centre.z + 0.57;
    this.w = w;
    this.kb = 0;
    this.cache = (monde.batiment.by['fa-port'] || []).filter((i) => i.p.key === 'vantC');
    for (const i of this.cache) {
      i.m.visible = false;
      i.cache = 1;
    }

    this.V = [0, 1].map((k) => {
      const g = (GEO['v' + k] ||= ((q) => q.done || q.geo)(
        Decor.vantaux(centre, { seul: k }).finish(),
      ));
      const objet = recit.chose(g, freeCraft());
      objet.k = k;
      objet.murs = true;
      return objet;
    });
    this.garde = recit.chaque(() => {
      for (const i of this.cache) {
        if (i.m.visible) {
          i.m.visible = false;
        }
      }
    });
    if (barre) {
      this.b = recit.chose(
        (GEO.fleau ||= fait(8830, (macon) => {
          beam(macon, [-1.06, 0, 0], [1.06, 0, 0], 0.128, 0.1, 1, WM.OAK);
          pole(macon, [0, 0, -0.13], [0, 0, 0.066], 0.022, 0.022, 1, WM.IRON, 10, true);
          macon.stone(1, WM.IRON);
          macon.box(-0.055, 0.055, -0.07, 0.07, 0.05, 0.057, [0, 0, 0, 0, 0, 0]);
          for (const x of [-0.98, 0.98]) {
            macon.stone(1, WM.IRON);
            macon.box(x - 0.022, x + 0.022, -0.067, 0.067, -0.053, 0.053, [0, 0, 0, 0, 0, 0]);
          }
        })),
        freeCraft(),
      );
      this.cr = [0, 1].map(() =>
        recit.chose(
          (GEO.cran ||= fait(8831, (macon) => {
            const F = WM.IRON;
            const q = [0, 0, 0, 0, 0, 0];
            macon.stone(1, F);
            macon.box(-0.03, 0.03, -0.17, 0.1, 0.027, 0.036, q);
            macon.stone(1, F);
            macon.box(-0.03, 0.03, -0.086, -0.069, 0.03, 0.224, q);
            macon.stone(1, F);
            macon.box(-0.03, 0.03, -0.086, 0.02, 0.207, 0.224, q);
          })),
          freeCraft(),
        ),
      );
    }

    this.ouvre(ouvert);
    recit.suit(this);
  }

  /** Un point du battant j : à lx de son gond, à e devant le bois. Il tourne avec lui. */
  sur(j, lx, y, e = 0) {
    const o = this.V[j];
    const x = j ? -lx : lx;
    const cosinus = cos(o.aa);
    const sinus = sin(o.aa);
    return [this.x + x * cosinus + e * sinus, y, o.zz - x * sinus + e * cosinus];
  }

  /** Un battant ne s'ouvre pas tout à fait comme l'autre. */
  ouvre(k, j = null) {
    this.V.forEach((element, i) => {
      if (j != null && j !== i) {
        return;
      }

      const sens = i ? 1 : -1;
      const centre = PORTES.centre;
      element.ouv = k;
      element.aa = PI / 2 + sens * k * (i ? 1.44 : 1.4);
      element.zz = -sens * (centre.w + 0.055);
      element.pose(this.x, 0, element.zz, element.aa);
    });
    return this.barre(this.kb);
  }

  /** Le fléau : 0 en travers des deux battants, 1 debout contre celui du midi. */
  barre(k) {
    this.kb = k;
    if (!this.b) {
      return this;
    }

    const a = this.V[0].aa;
    this.b.pose(...this.sur(0, 1.685, 1.25, 0.15), a, 0, (k * PI) / 2);
    this.cr[0].pose(...this.sur(1, 1.205, 1.25), this.V[1].aa);
    this.cr[1].pose(...this.sur(0, 0.765, 1.25), a, 0, PI);
    return this;
  }

  /** Un coup frappé du dehors : la porte sonne, tremble, et lâche sa poussière. */
  heurt(v = 1) {
    const recit = this.Q;
    const F = recit.monde.fx;
    recit.jeu.son('heurt');
    let t = 0;
    const f = recit.chaque((dt) => {
      t += dt;
      if (!this.V[0].ouv0) {
        this.ouvre(max(0, 0.006 * v * Math.exp(-t * 6) * sin(t * 44)));
      }

      if (t > 0.8) {
        f();
        this.ouvre(0);
      }
    });
    for (let i = 0; i < 3; i++) {
      F.puff(
        this.x + 0.5,
        4.3 + random() * 0.7,
        (i - 1) * 1.1,
        0.75,
        [0.2, 0.18, 0.15],
        [0.1, -0.75, 0],
        2.6,
      );
    }
  }

  ote() {
    this.garde?.();
    for (const i of this.cache) {
      i.m.visible = true;
      i.cache = 0;
    }

    this.mort = true;
  }
}
/** Faire tourner le fléau, puis tirer le battant du midi. fn(k) suit le battant, de 0 à 1. */
export async function ouvrePortail(Q, po, { barre, tire, fn } = {}) {
  const joueur = Q.joueur;
  let b = 0;
  let v = 0;
  let k = 0;
  let phase = 0;
  let son = 0;
  joueur.fige([po.x + 1.02, 1.6, -0.04], [po.x, 1.36, -0.04], 0.9);
  Q.mainsScene = () => {
    if (!phase) {
      const angle2 = (b * PI) / 2;
      const sinus = sin(angle2);
      const cosinus = cos(angle2);
      const o = po.sur(0, 1.685, 1.25, 0.15);
      const g = (r, d) => [
        o[0] + 0.055, o[1] + r * sinus - d * cosinus, o[2] - r * cosinus - d * sinus,
      ];
      return {
        d: {
          g: g(0.6, 0.012),
          ax: [0, -sinus, cosinus],
          dn: [-0.25, cosinus * 0.97, sinus * 0.97],
        },
        g: {
          g: g(-0.44, 0.012),
          ax: [0, sinus, -cosinus],
          dn: [-0.25, cosinus * 0.97, sinus * 0.97],
        },
      };
    }

    const angle = po.V[0].aa - PI / 2;
    const f = [-cos(angle), 0, sin(angle)];
    const o = po.sur(0, 1.685, 0, 0.165);
    return {
      d: { g: [o[0], 1.5, o[2]], ax: [0, 1, 0], dn: f },
      g: { g: [o[0], 1.16, o[2]], ax: [0, 1, 0], dn: f },
    };
  };

  await Q.attend(1.0);
  Q.but(barre);
  await Q.tiens('Tourner', 'main', (dt, on) => {
    v = damp(v, on ? 0.62 : b > 0.02 && b < 0.75 ? -0.35 : 0, 5, dt);
    b = clamp(b + v * dt);
    if (b > 0.08 && !son) {
      son = 1;
      Q.jeu.son('bois');
    }

    po.barre(b);
    return b >= 0.999;
  });
  Q.but(null);
  Q.jeu.son('choc');
  po.barre(1);
  await Q.attend(0.5);
  phase = 1;
  v = 0;
  son = 0;
  await Q.attend(0.4);
  Q.but(tire);
  await Q.tiens('Tirer', 'main', (dt, on) => {
    v = damp(v, on ? 0.4 : 0, 3.2, dt);
    k = min(1, k + v * dt);
    if (k - son > 0.24) {
      son = k;
      Q.jeu.son('grince');
    }

    po.ouvre(k, 0);
    const e = k * k * (3 - 2 * k);
    joueur.fixe.d = 0.001;
    joueur.fixe.p = [po.x + 1.02 + 1.95 * e, 1.6 + 0.02 * e, -0.04 - 0.1 * e];
    joueur.fixe.v = [po.x - 0.4 * e, 1.36 + 0.16 * e, -0.04 + 0.92 * e];
    fn?.(k);
    return k >= 1;
  });
  Q.but(null);
  Q.jeu.son('choc');
  po.V[0].ouv0 = 1;
  Q.mainsScene = null;
}

// ── Les gestes ────────────────────────────────────────────────────────────────
const brosse = () =>
  (GEO.br ||= fait(8840, (macon) => {
    macon.stone(1, WM.HAY);
    macon.tint = 1;
    pole(macon, [0, 0, 0.004], [0, 0, 0.042], 0.0075, 0.0125, 1, WM.HIDE, 9, true);
    macon.tint = 0;
    pole(macon, [0, 0, 0.038], [0, 0, 0.07], 0.0125, 0.0118, 1, WM.ROPE, 9, true);
    pole(macon, [0, 0, 0.062], [0, 0, 0.29], 0.0085, 0.007, 1, WM.OAK, 9, true);
  }));
const clou = () =>
  (GEO.cl ||= fait(8841, (b) => {
    pole(b, [0, 0, -0.03], [0, 0, 0.055], 0.003, 0.0042, 1, WM.IRON, 6);
    pole(b, [0, 0, 0.052], [0, 0, 0.06], 0.01, 0.008, 1, WM.IRON, 7, true);
  }));
const norme = (liste) => {
  const distance = hypot(...liste) || 1;
  return liste.map((v) => v / distance);
};

/**
 * Tracer une croix au clou et à la corde : le cercle, quatre arcs, puis le rouge. Le regard reste
 * au mur d'un geste à l'autre.
 */
export class Traceur {
  constructor(recit, l) {
    const c = (this.c = l.c);
    const angle = (this.a = atan2(l.n[0], l.n[1]));
    this.Q = recit;
    this.l = l;
    this.q = devant(recit, l.x, l.y + 0.02, l.z, 0.84, { a: angle, h: 1.62, sol: 0, t: 1.0 });
    const r = (this.r = [cos(angle), 0, -sin(angle)]);
    const f = (this.f = [-sin(angle), 0, -cos(angle)]);
    const dir = (u, v, w) => norme([f[0] * w + r[0] * u, v, f[2] * w + r[2] * u]);
    this.H = dir(0.5, -0.42, -0.76);
    this.doigts = dir(-0.35, 0.72, 0.6);
    this.o = recit.chose(brosse(), freeCraft());
    this.cl = recit.chose(clou(), freeCraft());
    this.cd = recit.corde(0.0026, 12);
    this.P = c.point(1.6, -2.6, 0.1);
    this.C = [0, 0];
    this.mou = 0.1;
    this.lien = 1;
    this.t = 0;
    recit.mainsScene = (dt) => {
      this.t += dt;
      const { P: liste, H, o } = this;
      o.pose(liste[0], liste[1], liste[2], atan2(H[0], H[2]), Math.asin(-H[1]));
      const n = c.point(this.C[0], this.C[1], 0.01);
      this.cl.pose(n[0], n[1], n[2], angle);
      this.cl.montre(this.lien > 0);
      this.cd.montre(this.lien > 0);
      if (this.lien) {
        this.cd.tend(
          c.point(this.C[0], this.C[1], 0.04),
          liste.map((v, i) => v + H[i] * 0.055),
          this.mou,
          () => 0,
        );
      }

      return {
        d: { g: liste.map((v, i) => v + H[i] * 0.165), ax: H.map((v) => -v), dn: this.doigts },
      };
    };
  }

  /** Mène la brosse vers un point du mur (en rayons), en s secondes. */
  async va(u, v, s = 0.4, e = 0.006, arc = 0.05) {
    const morceau = this.P.slice();
    const p1 = this.c.point(u, v, e);
    await this.Q.anime(s, (avancee) => {
      const h = arc * sin(avancee * PI);
      this.P = morceau.map((q, i) => lerp(q, p1[i], avancee) - this.f[i] * h);
    });
  }

  /** Le cercle : on avance tant qu'on tient. fn(k) à chaque pas. */
  async cercle(txt, { s = 5.6, fn } = {}) {
    const recit = this.Q;
    const c = this.c;
    let k = 0;
    let b = 0;
    await this.va(0, 1, 0.7);
    recit.but(txt);
    await recit.tiens('Tracer', 'corde', (dt, on) => {
      this.mou = damp(this.mou, on ? 0.0012 : 0.05, 9, dt);
      if (on) {
        k = min(1, k + dt / s);
        if (k - b > 0.055) {
          b = k;
          recit.jeu.son('plume');
        }
      }

      const t = k * TAU;
      const w = on ? 0 : 0.006 * sin(this.t * 2);
      this.P = c.point(sin(t), cos(t), 0.006 + w);
      c.cercle(k);
      fn?.(k);
      return k >= 1;
    });
    recit.but(null);
    c.cercle(1);
    this.mou = 0.03;
    recit.jeu.son('fini');
  }

  /** Les quatre arcs : le clou passe d'un quart à l'autre. */
  async arcs(txt) {
    const recit = this.Q;
    const c = this.c;
    const A = 1.256;
    for (let i = 0; i < 4; i++) {
      const x = (i * PI) / 2 + PI / 4;
      const C = [sin(x), cos(x)];
      const pt = (t) => {
        const g = lerp(-A, A, t);
        const d = [-C[0], -C[1]];
        return [
          C[0] + 0.62 * (d[0] * cos(g) - d[1] * sin(g)),
          C[1] + 0.62 * (d[0] * sin(g) + d[1] * cos(g)),
        ];
      };

      const morceau = this.C.slice();
      const p = pt(0);
      this.va(p[0], p[1], 0.55, 0.006, 0.06);
      await recit.anime(0.5, (avancee) => {
        this.C = [lerp(morceau[0], C[0], avancee), lerp(morceau[1], C[1], avancee)];
      });
      recit.jeu.son('pose');
      await recit.attend(0.1);
      if (!i) {
        recit.but(txt);
      }

      await recit.toc('Tracer', 'corde');
      recit.but(null);
      this.mou = 0.001;
      recit.jeu.son('plume');
      await recit.anime(
        0.95,
        (avancee) => {
          const q = pt(avancee);
          this.P = c.point(q[0], q[1], 0.006);
          c.arcs(i + avancee);
        },
        false,
      );
      c.arcs(i + 1);
      this.mou = 0.03;
    }

    this.lien = 0;
    await this.va(1.5, -1.1, 0.4, 0.08);
  }

  /** Le rouge : un bras de la croix à chaque fois. */
  async rouge(txt) {
    const recit = this.Q;
    const c = this.c;
    for (let i = 0; i < 4; i++) {
      const D = [[0, 1], [1, 0], [0, -1], [-1, 0]][i];
      if (!i) {
        recit.but(txt);
      }

      await recit.toc('Peindre', 'main');
      recit.but(null);
      await this.va(D[0] * 0.1, D[1] * 0.1, 0.28);
      recit.jeu.son('plume');
      let avancee = 0;
      await recit.anime(
        1.0,
        (avancee2) => {
          const z = sin(avancee2 * PI * 7) * (0.1 + 0.34 * avancee2);
          const s = 0.1 + 0.82 * avancee2;
          this.P = c.point(D[0] * s + D[1] * z, D[1] * s + D[0] * z, 0.006);
          c.rouge(i + avancee2);
          if (floor(avancee2 * 3) !== avancee) {
            avancee = floor(avancee2 * 3);
            recit.jeu.son('plume');
          }
        },
        false,
      );
      c.rouge(i + 1);
    }

    this.va(1.7, -2.4, 0.5, 0.1, 0.02);
    await recit.anime(0.9, (avancee) => c.cercle(1 + avancee), false);
  }

  fin(garde) {
    const recit = this.Q;
    recit.mainsScene = null;
    recit.jette(this.o);
    recit.jette(this.cl);
    recit.jette(this.cd);
    if (!garde) {
      recit.joueur.defige(this.q.x + sin(this.a) * 0.5, this.q.z + cos(this.a) * 0.5);
    }
  }
}

const vecteur2 = new THREE.Vector3(0, 1, 0);
const vecteur3 = new THREE.Vector3();
const quaternion = new THREE.Quaternion();

/**
 * Mène le cierge à la main : W, l'endroit où porter la flamme ; H, comment il penche (vers la
 * flamme). k va de 0 (tenu devant soi) à 1 (la flamme en W).
 */
function mene(recit, C, point, angle, liste, H) {
  const main = C.main;
  const r = [cos(angle), -sin(angle)];
  const f = [-sin(angle), -cos(angle)];
  const b = liste.map((v, i) => v - H[i] * 0.325);
  const q1 = quaternion.setFromUnitVectors(vecteur2, vecteur3.set(...H)).clone();
  const q2 = new THREE.Quaternion();
  const qk = new THREE.Quaternion();
  const rep = [point.x + r[0] * 0.21 + f[0] * 0.5, 1.33, point.z + r[1] * 0.21 + f[1] * 0.5];
  const o = { k: 0, t: 0 };
  main.libre = 1;
  recit.mainsScene = (dt) => {
    o.t += dt;
    const p = [0, 1, 2].map(
      (i) =>
        lerp(rep[i], b[i], o.k) + (i === 1 ? 0.05 * sin(o.k * PI) + 0.002 * sin(o.t * 1.9) : 0),
    );
    qk.slerpQuaternions(q2, q1, o.k);
    main.oriente(p[0], p[1], p[2], qk);
    return { d: prisesCierge(main) };
  };

  o.va = (k, s) => {
    const k0 = o.k;
    return recit.anime(s, (v) => {
      o.k = lerp(k0, k, v);
    });
  };

  o.fin = (x, z) => {
    recit.mainsScene = null;
    main.libre = 0;
    if (x != null) {
      recit.joueur.defige(x, z);
    }
  };

  return o;
}

/**
 * Passe la flamme du cierge à une chandelle ; prend : c'est la chandelle qui rallume le cierge. d :
 * recul de l'œil.
 */
export async function allume(Q, C, l, { d = 1.12, h = 1.6, garde = 0, prend = 0, avant } = {}) {
  const angle = atan2(l.n[0], l.n[1]);
  const point = devant(Q, l.x, l.y - 0.04, l.z, d, { a: angle, h, sol: 0, t: 0.8 });
  const r = [cos(angle), -sin(angle)];
  const f = [-sin(angle), -cos(angle)];
  const H = norme([-r[0] * 0.42 + f[0] * 0.3, 0.8, -r[1] * 0.42 + f[1] * 0.3]);
  const o = mene(
    Q,
    C,
    point,
    angle,
    [l.p[0] + r[0] * 0.006, l.p[1] + (prend ? 0.03 : 0.006), l.p[2] + r[1] * 0.006],
    H,
  );
  await Q.attend(0.75);
  await avant?.(o);
  await o.va(1, 0.62);
  await Q.attend(0.28);
  if (prend) {
    Q.anime(0.5, (avancee) => {
      C.main.feu = avancee;
    });
  } else {
    C.allume(l);
  }

  Q.jeu.son('flambe');
  await Q.attend(0.6);
  await o.va(0, 0.5);
  if (garde) {
    return { q: point, o };
  }

  o.fin(point.x + sin(angle) * 0.25, point.z + cos(angle) * 0.25);
  return point;
}

/**
 * Approche la flamme d'un détail du mur, à la lumière rasante. p : le détail ; n : vers l'église.
 * Renvoie de quoi se relever.
 */
export async function rase(Q, C, p, n, { d = 0.42, h = p[1] + 0.16 } = {}) {
  const angle = atan2(n[0], n[1]);
  const point = devant(Q, p[0], p[1], p[2], d, { a: angle, h, sol: 0, t: 1.0 });
  const r = [cos(angle), -sin(angle)];
  const f = [-sin(angle), -cos(angle)];
  const o = mene(
    Q,
    C,
    point,
    angle,
    [p[0] + r[0] * 0.125 + n[0] * 0.085, p[1] + 0.055, p[2] + r[1] * 0.125 + n[1] * 0.085],
    norme([-r[0] * 0.3 + f[0] * 0.12, 0.92, -r[1] * 0.3 + f[1] * 0.12]),
  );
  await Q.attend(0.5);
  await o.va(1, 1.1);
  return async () => {
    await o.va(0, 0.5);
    o.fin(point.x + n[0] * 0.5, point.z + n[1] * 0.5);
  };
}

/** Un coup de vent par la porte : les flammes se couchent, celle qu'on porte s'éteint. */
export async function rafale(Q, C, { main = 1 } = {}) {
  Q.jeu.son('rafale');
  const c = C.main;
  await Q.anime(
    1.5,
    (avancee) => {
      const v = sin(avancee * PI);
      C.vent = 5 * v;
      for (const l of C.L) {
        l.vent = v * (0.8 + 0.3 * sin(avancee * 40 + l.x));
        l.gene = 1 - 0.55 * v;
      }

      if (main && c) {
        c.feu = min(c.feu, 1 - clamp((avancee - 0.22) / 0.22));
      }
    },
    false,
  );
  C.vent = 0;
  for (const l of C.L) {
    l.vent = 0;
  }
}

/** Le pouce de quelqu'un, dans un joint. o : au milieu, contre le mur ; n : vers l'église. */
export class Pouce {
  constructor(monde, o, n) {
    const d = [n[1], 0, -n[0]];
    const W = 0.062;
    const H = 0.044;
    const liste = [];
    const liste2 = [];
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      liste.push(
        o[0] + d[0] * u * W + n[0] * 0.004,
        o[1] + v * H,
        o[2] + d[2] * u * W + n[1] * 0.004,
      );
      liste2.push(u * W, v * H);
    }

    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(liste2, 2));
    geometrie.setIndex([0, 1, 2, 0, 2, 3]);
    const mat = litMaterial({
      name: 'pouce',
      side: THREE.DoubleSide,
      uniforms: { tNoise: TX.noise, uN: { value: new THREE.Vector3(n[0], 0, n[1]) } },
      vert: `
in vec3 position;
in vec2 uv;
out vec3 vP;
out vec2 vU;
void main() {
  vP = position;
  vU = uv;
  gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.);
}
`,
      frag: /* glsl */ `
in vec3 vP;
in vec2 vU;
uniform vec3 uN;
uniform sampler2D tNoise;
float bord(vec2 p) {
  return length(p/vec2(.052, .034))+(texture(tNoise, p*5.3).x-.5)*.55+(texture(tNoise, p*17.).y-.5)*.16;
}
float haut(vec2 p) {
  vec2 q = p-vec2(.004, -.001);
  q = vec2(q.x*.94+q.y*.34, q.y*.94-q.x*.34);
  float e = length(q/vec2(.0098, .0132)), c = 1.-smoothstep(.45, 1.08, e), r = smoothstep(.95, 1.12, e)*(1.-smoothstep(1.12, 1.55, e));
  return .0050*(1.-smoothstep(.55, 1., bord(p)))-.0062*c+.0012*r+c*.00030*sin(length(q-vec2(0., -.006))*5200.)+.0008*(texture(tNoise, p*23.).y-.5);
}
void main() {
  float b = bord(vU);
  if (b>1.)discard;
  const float e = .0004;
  float h = haut(vU);
  vec2 g = vec2(haut(vU+vec2(e, 0.))-h, haut(vU+vec2(0., e))-h)/e;
  vec3 T = vec3(uN.z, 0., -uN.x);
  Surf s;
  s.P = vP;
  s.Ng = uN;
  s.V = normalize(cameraPosition-vP);
  s.N = normalize(uN-T*g.x-vec3(0., 1., 0.)*g.y);
  vec4 m = texture(tNoise, vU*9.);
  s.alb = vec3(.66, .61, .50)*(.86+.22*m.x)*(.65+.35*smoothstep(-.006, -.001, h-.0045));
  s.rough = .92;
  s.f0 = .03;
  s.metal = 0.;
  s.ao = 1.-.45*(1.-smoothstep(-.0005, .0035, h))*(1.-smoothstep(.3, .6, b));
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    const m = (this.m = new THREE.Mesh(geometrie, mat));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    geometrie.computeBoundingSphere();
    m.ws = geometrie.boundingSphere;
    monde.rendu.add(m, {});
    this.monde = monde;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}
/** Tire vers soi le drap posé sur la dalle : il se ramasse en plis, puis tombe aux pieds. */
export async function tireDrap(Q, dr, txt) {
  const joueur = Q.joueur;
  const x0 = dr.x - 1.32;
  const z = dr.z;
  const qd = new THREE.Quaternion().setFromAxisAngle(vecteur2, PI / 2);
  const vecteur4 = new THREE.Vector3();
  let u = 0;
  let v = 0;
  joueur.fige([x0 - 0.66, 1.18, z], [x0 + 0.75, 0, z], 1.0);
  const pose = () => {
    const s = 1 - 0.9 * u;
    const x = x0 - 0.34 * v;
    vecteur4.set(1 - 0.12 * u, 1 + 5 * u, s);
    dr.oriente(x + 1.32 * s, 0.012 + 0.16 * v, z, qd, vecteur4);
  };

  Q.mainsScene = () => {
    const g = (s) => ({
      g: [x0 - 0.34 * v - 0.015, 0.075 + 0.2 * v, z + 0.27 * s],
      ax: [0.2, 0.25, -s],
      dn: [0.88, -0.44, -0.1 * s],
    });
    return { d: g(1), g: g(-1) };
  };

  await Q.attend(1.0);
  Q.but(txt);
  let b = 0;
  await Q.tiens('Tirer', 'main', (dt, on) => {
    if (on) {
      u = min(1, u + dt / 1.5);
    }

    if (u - b > 0.16) {
      b = u;
      Q.jeu.son('toile');
    }

    pose();
    return u >= 1;
  });
  Q.but(null);
  await Q.anime(0.5, (avancee) => {
    v = avancee;
    pose();
  });
  Q.mainsScene = null;
  Q.jette(dr);
  Q.jeu.son('toile');
}

const prisesCierge = (c) => {
  const elements = c.m.matrixWorld.elements;
  const g = -0.03;
  return {
    g: [
      elements[4] * g + elements[12], elements[5] * g + elements[13],
      elements[6] * g + elements[14],
    ],
    ax: [elements[4], elements[5], elements[6]],
  };
};

/** Souffle le cierge qu'on porte. */
export async function souffleCierge(Q, C, txt) {
  const joueur = Q.joueur;
  const main = C.main;
  const angle = joueur.cap;
  const f = [-sin(angle), -cos(angle)];
  const E = joueur.fixe ? joueur.fixe.p : [joueur.x, joueur.y + 1.6, joueur.z];
  const o = mene(
    Q,
    C,
    { x: E[0], z: E[2] },
    angle,
    [E[0] + f[0] * 0.46 + cos(angle) * 0.03, E[1] - 0.13, E[2] + f[1] * 0.46 - sin(angle) * 0.03],
    norme([f[0] * 0.1 - cos(angle) * 0.1, 1, f[1] * 0.1 + sin(angle) * 0.1]),
  );
  await o.va(1, 0.8);
  if (txt) {
    Q.but(txt);
  }

  await Q.toc('Souffler', 'feu');
  Q.but(null);
  Q.jeu.son('soufflet');
  await Q.anime(0.3, (avancee) => {
    main.feu = 1 - avancee;
  });
  const p = C.bout();
  Q.monde.fx.puff(p[0], p[1], p[2], 0.05, [0.42, 0.42, 0.44], [0, 0.25, 0], 1.6);
  await Q.attend(0.5);
  await o.va(0, 0.6);
  o.fin();
  C.porte(0);
}

/**
 * Le joueur verse la cendre en marchant le long d'une bande, d'un bout à l'autre ; rev : en partant
 * de l'autre bout.
 */
export async function verseCendre(Q, C, txt, { rev = 0, nom = 'Verser' } = {}) {
  const joueur = Q.joueur;
  const L = C.long;
  const A = rev ? [C.A[0] + C.e[0] * L, C.A[1] + C.e[1] * L] : C.A;
  const e = rev ? [-C.e[0], -C.e[1]] : C.e;
  const ou = (d) => [A[0] + e[0] * d, 0.5, A[1] + e[1] * d];
  let s = 0;
  let b = 0;
  let va = 0;
  Q.but(txt, () => (s > L - 0.5 ? null : ou(min(L, s + (s > 0.1 ? 3.4 : 0.2)))));
  void nom;
  const stop = Q.chaque(() => {
    const dx = joueur.x - A[0];
    const dz = joueur.z - A[1];
    const t = dx * e[0] + dz * e[1];
    const x = abs(dx * e[1] - dz * e[0]);
    if (!va) {
      if (hypot(dx, dz) < 1.3) {
        va = 1;
        Q.jeu.son('gravier');
      } else {
        return;
      }
    }

    if (x > 1.35 || t < s - 0.5 || t > s + 1.5) {
      return;
    }

    const u = min(L, t + 0.3);
    if (u <= s) {
      return;
    }

    s = u;
    C.verse((rev ? -1 : 1) * (s >= L - 0.5 ? 1e3 : s));
    if (s - b > 0.5) {
      b = s;
      Q.jeu.son('sable');
      const p = ou(s);
      Q.monde.fx.puff(p[0], 0.14, p[2], 0.3, [0.62, 0.6, 0.57], [0, 0.1, 0], 1.0);
    }
  });
  await Q.quand(() => s >= L - 0.5);
  stop();
  C.verse(1e3);
  Q.but(null);
  Q.jeu.son('fini');
}

/**
 * La main droite du joueur tend l'index (ou se rouvre) : on déplace ses sommets dans le maillage de
 * près.
 */
function tendIndex(M, oui) {
  const { position: P, normal: N } = M.folk.lots.court[0].g.attributes;
  const { d, n: nombre } = DOIGT;
  const dec = (s, T) => new T(Uint8Array.from(atob(s), (texte) => texte.charCodeAt(0)).buffer);
  DOIGT.p ||= dec(DOIGT.P, Int16Array);
  DOIGT.nn ||= dec(DOIGT.N, Int8Array);
  DOIGT.p0 ||= P.array.slice(d * 3, (d + nombre) * 3);
  DOIGT.n0 ||= N.array.slice(d * 4, (d + nombre) * 4);
  P.array.set(oui ? DOIGT.p : DOIGT.p0, d * 3);
  for (let i = 0; i < nombre; i++) {
    for (let j = 0; j < 3; j++) {
      N.array[(d + i) * 4 + j] = oui ? DOIGT.nn[i * 3 + j] : DOIGT.n0[i * 4 + j];
    }
  }

  for (const [q, k] of [[P, 3], [N, 4]]) {
    q.clearUpdateRanges();
    q.addUpdateRange(d * k, nombre * k);
    q.needsUpdate = true;
  }
}

/**
 * Écrire du doigt dans la cendre, lettre après lettre : le doigt suit le trait tant qu'on tient.
 * fn(i) après chaque lettre.
 */
export async function auDoigt(
  Q,
  C,
  { h = 0.92, d = 0.6, s = 2.3, nom = 'Écrire', txt, fn, vue = 0 } = {},
) {
  const joueur = Q.joueur;
  const { e, n } = C;
  const nombre = C.mot.length;
  let P = null;
  let lev = 1;
  const oeil = (i) => {
    const [x, z] = C.lettre(i);
    return [
      [x - n[0] * (C.h * 0.5 + d), h, z - n[1] * (C.h * 0.5 + d)],
      [x + n[0] * (0.05 + vue), 0, z + n[1] * (0.05 + vue)],
    ];
  };

  const [E0, V0] = oeil(0);
  joueur.fige(E0, V0, 1.2);
  const morceau = E0.slice();
  const V1 = V0.slice();
  const au = (i, k) => {
    const q = doigtSur(C.mot[i], k);
    const p = C.point(i, q.u, q.v);
    lev = q.leve;
    return p;
  };

  const rep = (i) => {
    const p = C.point(i, 0.62, 0.25);
    return [p[0], 0.2, p[2]];
  };

  P = rep(0);
  // la main : à plat au-dessus de la cendre, un peu tournée vers la gauche, l'index qui descend
  // jusqu'au trait
  const ta = 0.4;
  const ya = 0.42;
  const hd = [n[0] * cos(ya) - e[0] * sin(ya), n[1] * cos(ya) - e[1] * sin(ya)];
  const ax = [-e[0] * cos(ya) - n[0] * sin(ya), 0, -e[1] * cos(ya) - n[1] * sin(ya)];
  const dn = [hd[0] * cos(ta), -sin(ta), hd[1] * cos(ta)];
  const pa = [-hd[0] * sin(ta), -cos(ta), -hd[1] * sin(ta)];
  const liste = [0, 1, 2].map((j) => 0.0667 * dn[j] + 0.0309 * ax[j] + 0.0653 * pa[j]);
  tendIndex(Q.monde, true);
  const rend = {
    ote() {
      if (rend.f) {
        return;
      }

      rend.f = 1;
      tendIndex(Q.monde, false);
    },
  };
  Q.suit(rend);
  Q.mainsScene = () => ({
    d: { g: [P[0] - liste[0], P[1] + lev * 0.05 - liste[1], P[2] - liste[2]], ax, dn, ouv: 1 },
  });
  await Q.attend(1.2);
  for (let i = 0; i < nombre; i++) {
    const [E1, V2] = oeil(i);
    const a = morceau.slice();
    const b = V1.slice();
    const p0 = P.slice();
    const p1 = au(i, 0);
    lev = 0;
    await Q.anime(i ? 0.55 : 0.5, (avancee) => {
      for (let j = 0; j < 3; j++) {
        morceau[j] = lerp(a[j], E1[j], avancee);
        V1[j] = lerp(b[j], V2[j], avancee);
        P[j] = lerp(p0[j], p1[j], avancee) + (j === 1 ? 0.07 * sin(avancee * PI) : 0);
      }

      if (i) {
        joueur.fixe.p = morceau.slice();
        joueur.fixe.v = V1.slice();
        joueur.fixe.d = 0.001;
      }
    });
    let k = 0;
    let br = 0;
    if (txt) {
      Q.but(typeof txt === 'function' ? txt(i) : txt);
    }

    await Q.tiens(nom, 'main', (dt, on) => {
      if (on) {
        k = min(1, k + dt / s);
        br += dt;
        if (br > 0.32) {
          br = 0;
          Q.jeu.son('raclage');
        }
      }

      const q = au(i, k);
      P = [q[0], q[1] - 0.002, q[2]];
      C.lettres(i + k);
      return k >= 1;
    });
    C.lettres(i + 1);
    lev = 0;
    Q.but(null);
    await fn?.(i);
  }

  const p0 = P.slice();
  await Q.anime(0.5, (avancee) => {
    P = [p0[0] - n[0] * 0.3 * avancee, p0[1] + 0.25 * avancee, p0[2] - n[1] * 0.3 * avancee];
  });
  Q.mainsScene = null;
  rend.ote();
  return oeil;
}
