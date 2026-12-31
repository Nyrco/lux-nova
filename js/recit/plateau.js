import * as THREE from 'three';
import { Mason, frame } from '../arch/builder.js';
import { beam } from '../arch/roof.js';
import { WM, pole } from '../world/works.js';
import { freeCraft } from '../world/pool.js';
import { GND } from '../world/terrain.js';
import { litMaterial } from '../gfx/pipeline.js';
import { levels } from '../arch/west.js';
import { Corde, quat } from './objets.js';
import { tactile } from './gestes.js';
import { GrandeRoue, SOL_ROUE } from './engins.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, floor } = Math;

// Le plateau qui monte le long de la façade : quatre cordes, un cadre, une poulie tout en haut, et
// Perrin dans la roue, en bas.
const forge = (seed, action) => {
  const macon = new Mason(seed);
  macon.f = frame(0, 0, 0);
  action(macon);
  const g = macon.finish();
  return g.done || g.geo;
};

const GEO = {};
const HX = 1.3;
const HZ = 1.28;
const CADRE = 2.56;
const ANNEAU = 3.42;
/**
 * Le plateau ; l'origine est au-dessus des planches, au milieu. x : vers la façade, z : vers le
 * sud.
 */
const plateau = () =>
  (GEO.p ||= forge(7301, (macon) => {
    for (let i = 0; i < 11; i++) {
      const x = lerp(-HX + 0.12, HX - 0.12, i / 10);
      macon.tint = i % 3 === 1 ? 1 : 0;
      beam(
        macon,
        [x, -0.024, -HZ - 0.03 + ((i * 7) % 5) * 0.012],
        [x, -0.024, HZ + 0.03 - ((i * 5) % 4) * 0.012],
        0.232,
        0.044,
        1,
      );
    }

    macon.tint = 0;
    for (const s of [-1, 1]) {
      beam(macon, [-HX - 0.16, -0.13, s * 1.02], [HX + 0.16, -0.13, s * 1.02], 0.15, 0.165, 1);
      beam(macon, [s * (HX - 0.03), 0.055, -HZ], [s * (HX - 0.03), 0.055, HZ], 0.045, 0.11, 1);
    }

    // garde-corps, côté ville et derrière le banc
    for (const [x, z] of [
      [-HX + 0.05, HZ - 0.06], [-HX + 0.05, -HZ + 0.06], [HX - 0.05, -HZ + 0.06],
    ]) {
      beam(macon, [x, -0.1, z], [x, 1.03, z], 0.075, 0.075, 1);
    }

    beam(macon, [-HX + 0.05, 1.03, -HZ], [-HX + 0.05, 1.03, HZ], 0.085, 0.06, 1);
    beam(macon, [-HX + 0.05, 0.52, -HZ], [-HX + 0.05, 0.52, HZ], 0.06, 0.045, 1);
    beam(macon, [-HX, 1.03, -HZ + 0.06], [HX, 1.03, -HZ + 0.06], 0.06, 0.085, 1);
    beam(macon, [-HX, 0.52, -HZ + 0.06], [HX, 0.52, -HZ + 0.06], 0.045, 0.06, 1);
    // cadre du haut, anneau
    for (const s of [-1, 1]) {
      beam(macon, [-HX - 0.22, CADRE, s * 1.02], [HX + 0.22, CADRE, s * 1.02], 0.11, 0.13, 1);
      beam(
        macon,
        [s * (HX + 0.12), CADRE + 0.11, -1.18],
        [s * (HX + 0.12), CADRE + 0.11, 1.18],
        0.11,
        0.11,
        1,
      );
    }

    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        pole(
          macon,
          [x * (HX + 0.12), -0.24, z * 1.02],
          [x * (HX + 0.12), CADRE, z * 1.02],
          0.017,
          0.017,
          1,
          WM.ROPE,
          6,
        );
        pole(
          macon,
          [x * (HX + 0.12), -0.21, z * 1.02],
          [x * (HX + 0.12), 0.02, z * 1.02],
          0.034,
          0.034,
          1,
          WM.ROPE,
          7,
        );
        pole(
          macon,
          [x * (HX + 0.12), CADRE - 0.08, z * 1.02],
          [x * (HX + 0.12), CADRE + 0.18, z * 1.02],
          0.034,
          0.034,
          1,
          WM.ROPE,
          7,
        );
        pole(
          macon,
          [x * (HX + 0.12), CADRE + 0.06, z * 1.02],
          [0, ANNEAU, 0],
          0.017,
          0.017,
          1,
          WM.ROPE,
          6,
        );
      }
    }

    macon.stone(1, WM.IRON);
    {
      const nombre = 14;
      const rayon = 0.085;
      const c = (i) => [
        cos((i / nombre) * 2 * PI) * rayon, ANNEAU + 0.06 + sin((i / nombre) * 2 * PI) * rayon, 0,
      ];
      for (let i = 0; i < nombre; i++) {
        pole(macon, c(i), c(i + 1), 0.016, 0.016, 1, WM.IRON, 5);
      }
    }
  }));
/**
 * La potence, sortie de la galerie haute. L'origine est à l'aplomb du plateau, à hauteur du sol nu
 * de la nef.
 */
export const potence = (X, y) =>
  (GEO['q' + y] ||= forge(7302, (macon) => {
    for (const s of [-1, 1]) {
      beam(macon, [-0.62, y, s * 0.17], [X + 2.2, y, s * 0.17], 0.19, 0.24, 1);
      beam(macon, [X - 0.95, y - 1.35, s * 0.17], [X - 3.1, y - 0.08, s * 0.17], 0.14, 0.15, 1);
    }

    beam(macon, [0, y - 0.19, -0.55], [0, y - 0.19, 2.62], 0.16, 0.15, 1);
    beam(macon, [-0.45, y + 0.18, -0.4], [-0.45, y + 0.18, 0.4], 0.13, 0.11, 1);
    beam(macon, [X - 1.4, y + 0.18, -0.8], [X - 1.4, y + 0.18, 0.8], 0.15, 0.13, 1);
    for (const z of [0, 2.34]) {
      macon.stone(1, WM.OAK);
      pole(
        macon,
        [-0.001, y - 0.42, z - 0.045],
        [0.001, y - 0.42, z + 0.045],
        0.17,
        0.17,
        1,
        WM.OAK,
        18,
      );
      pole(macon, [0, y - 0.42, z - 0.13], [0, y - 0.42, z + 0.13], 0.018, 0.018, 1, WM.IRON, 6);
      for (const q of [-1, 1]) {
        beam(macon, [0, y - 0.16, z + q * 0.09], [0, y - 0.52, z + q * 0.09], 0.11, 0.035, 1);
      }
    }
  }));

/** Une planche pendue à deux cordes, où se tient un maçon. */
export const nacelle = () =>
  (GEO.n ||= forge(7304, (b) => {
    for (const x of [-0.14, 0.14]) {
      beam(b, [x, -0.026, -0.85], [x, -0.026, 0.85], 0.25, 0.05, 1);
    }

    for (const z of [-0.66, 0.66]) {
      beam(b, [-0.3, -0.09, z], [0.3, -0.09, z], 0.07, 0.075, 1);
      for (const x of [-0.27, 0.27]) {
        pole(b, [x, -0.1, z], [0, 1.9, z], 0.012, 0.012, 1, WM.ROPE, 5);
      }

      pole(b, [0, 1.9, z], [0, 19, z], 0.013, 0.013, 1, WM.ROPE, 5);
    }

    beam(b, [-0.27, 0.95, -0.7], [-0.27, 0.95, 0.7], 0.05, 0.05, 1);
  }));

/** La corde nouée autour d'une pierre (blocP). */
export const lien = () =>
  (GEO.l ||= forge(7305, (macon) => {
    macon.stone(1, WM.OAK);
    macon.tint = 1;
    for (const [z0, z1] of [[-0.235, -0.085], [-0.075, 0.075], [0.085, 0.235]]) {
      macon.box(-0.31, 0.31, -0.06, -0.024, z0, z1, [2, 2, 2, 2, 0, 0]);
    }

    for (const x of [-0.2, 0.2]) {
      macon.box(x - 0.04, x + 0.04, -0.095, -0.06, -0.23, 0.23, [2, 2, 2, 2, 0, 0]);
    }

    macon.tint = 0;
    const r = 0.0155;
    const X = 0.236;
    const Z = 0.176;
    const A = -0.014;
    const B = 0.414;
    for (const [p, q] of [
      [[-X, A, 0], [X, A, 0]], [[X, A, 0], [X, B, 0]], [[X, B, 0], [-X, B, 0]],
      [[-X, B, 0], [-X, A, 0]], [[0, A, -Z], [0, A, Z]], [[0, A, Z], [0, B, Z]],
      [[0, B, Z], [0, B, -Z]], [[0, B, -Z], [0, A, -Z]],
    ]) {
      pole(macon, p, q, r, r, 1, WM.HIDE, 6, true);
    }

    pole(macon, [0, 0.405, 0], [0, 0.475, 0], 0.031, 0.017, 1, WM.ROPE, 8, true);
  }));

/**
 * Les assises d'un contrefort de la façade, du sol vers le haut : { y0, y1, x : saillie depuis
 * l'axe du mur }. Un glacis compte pour une.
 */
export const rangs = (D) => {
  const macon = new Mason(1);
  const v = levels(D);
  const liste = [];
  for (const [i, [y0, y1, d]] of [
    [GND, v.g1, 3.0], [v.g1, v.g2, 2.5], [v.g2, v.r1, 1.95],
  ].entries()) {
    const C = macon.courses(y0, y1 - 0.7, 0.42, 84 + i);
    for (let k = 0; k < C.length - 1; k++) {
      liste.push({ y0: C[k], y1: C[k + 1], x: d + 0.6 + (C[k] < 1.2 && !i ? 0.17 : 0) });
    }

    liste.push({ y0: y1 - 0.7, y1, x: d + 0.55 });
  }

  return liste;
};

/** Lueur posée sur l'assise que l'on compte. */
export class Rang {
  constructor(monde, w, z, L) {
    this.w = w;
    this.L = L;
    this.z = z;
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, -1, 0, 0, 1, 0, 1, 1, 0, 1, -1], 3),
    );
    geometrie.setIndex([0, 1, 2, 0, 2, 3]);
    geometrie.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);
    this.u = {
      uR: { value: new THREE.Vector4(0, 0, 0, 0) },
      uZ: { value: new THREE.Vector2(z, 1.17) },
    };
    const mat = litMaterial({
      name: 'rang',
      side: THREE.DoubleSide,
      uniforms: this.u,
      vert: `
in vec3 position;
uniform vec4 uR;
uniform vec2 uZ;
out vec2 vU;
void main() {
  vU = vec2(position.z*uZ.y, mix(uR.x, uR.y, position.y));
  gl_Position = projectionMatrix*viewMatrix*vec4(uR.z, vU.y, uZ.x+vU.x, 1.);
}
`,
      frag: /* glsl */ `
in vec2 vU;
uniform vec4 uR;
uniform vec2 uZ;
void main() {
  float b = min(min(vU.y-uR.x, uR.y-vU.y), uZ.y-abs(vU.x)), e = fwidth(vU.y);
  bool bord = b<max(.040, e*1.3);
  if (uR.w<=0.||!bord&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y), 2.)>.5)discard;
  vec3 P = vec3(uR.z, vU.y, uZ.x+vU.x);
  Surf s;
  s.P = P;
  s.N = s.Ng = vec3(-1., 0., 0.);
  s.V = normalize(cameraPosition-P);
  s.alb = bord?vec3(.40, .075, .030):vec3(.62, .19, .075);
  s.rough = .95;
  s.f0 = .02;
  s.metal = 0.;
  s.ao = 1.;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, P);
  oCol = vec4(c.rgb, 0.);
}
`,
    });
    const m = (this.m = new THREE.Mesh(geometrie, mat));
    m.matrixAutoUpdate = false;
    m.matrixWorldAutoUpdate = false;
    m.ws = geometrie.boundingSphere;
    monde.rendu.add(m, {});
    this.monde = monde;
  }

  /** n : rang compté depuis 1 ; 0 : rien. */
  sur(n) {
    const q = this.L[n - 1];
    if (!q) {
      this.u.uR.value.w = 0;
      return this;
    }

    this.u.uR.value.set(q.y0 + 0.012, q.y1 - 0.012, this.w - q.x - 0.035, 1);
    this.y = (q.y0 + q.y1) / 2;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.m.geometry.dispose();
    this.mort = true;
  }
}
const UN = [
  'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze',
  'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf',
];
const DIZ = ['', '', 'vingt', 'trente', 'quarante', 'cinquante'];
/** Un nombre en toutes lettres, jusqu'à cinquante-neuf. */
export const lettres = (n) =>
  n < 20 ? UN[n] : DIZ[floor(n / 10)] + (n % 10 === 1 ? ' et un' : n % 10 ? '-' + UN[n % 10] : '');

export class Plateau {
  /**
   * largeur : nu de la façade ; roue : [x, z] de la grande roue ; hauteur : hauteur de la potence.
   */
  constructor(recit, largeur, { h: hauteur = 34.75, roue = [largeur - 9.2, 7.1] } = {}) {
    this.Q = recit;
    this.X = largeur - 4.95;
    this.h = hauteur;
    this.bas = GND + 0.24;
    this.v = 0;
    const monde = recit.monde;
    this.p = recit.chose(plateau(), freeCraft());
    this.p.type = 'plateau';
    this.p.m.ws.radius = 4;
    this.q = recit.chose(potence(4.95, hauteur), freeCraft());
    this.q.pose(this.X, 0, 0);
    this.q.m.ws.radius = 9;
    this.q.m.ws.center.set(this.X, hauteur, 0);
    this.c = recit.suit(new Corde(monde, 0.021, 2));
    this.r = recit.suit(new Corde(monde, 0.021, 30));
    const y = hauteur - 0.25;
    const liste = [this.X - 0.02, y - 0.34, 2.5];
    const W = (this.W = new GrandeRoue(recit, roue[0], roue[1], liste));
    const B = W.brin(liste);
    this.r.file([
      [this.X, y, 0.02],
      [this.X, y, 1.2],
      [this.X, y - 0.02, 2.3],
      liste,
      ...[0.25, 0.5, 0.75, 1].map((k) => liste.map((q, j) => lerp(q, B[j], k))),
    ]);
    this.gens = [];
    this.va(this.bas);
    this.stop = recit.chaque((dt) => {
      W.tourne(this.v * dt * 0.38);
      this.marcheur?.fait(abs(this.v) > 0.06 ? 'roue' : 'repos');
    });
  }

  /** Quelqu'un dans la roue. */
  dans(acteur) {
    const W = this.W;
    this.marcheur = W.marcheur(acteur);
    acteur.pose(W.x, W.z + 0.12, PI / 2, 'repos');
    acteur.sol = acteur.p.y = W.y - SOL_ROUE;
    acteur.a1 = PI / 2;
    acteur.salue = 0;
    return this;
  }

  /** Ce qui monte avec lui : objets et gens, posés par rapport au plateau. */
  porte(A, dy = 0) {
    this.gens.push([A, dy]);
    this.va(this.y);
    return this;
  }

  va(y, v = 0) {
    this.y = y;
    this.v = v;
    const X = this.X;
    this.p.pose(X, y, 0);
    this.c.tend([X, y + ANNEAU + 0.12, 0], [X, this.h - 0.42, 0]);
    for (const [acteur, dy] of this.gens) {
      if (acteur.p) {
        acteur.sol = y + dy;
      } else {
        acteur.pose(acteur.x, y + dy, acteur.z, acteur.a);
      }
    }

    if (this.niv) {
      this.niv.y = y;
    }

    return this;
  }

  /** Le joueur est dessus. */
  monte(x, z, vers) {
    const X = this.X;
    this.niv = {
      y: this.y,
      bois: 1,
      colle: 1,
      sol: (x, z) => x > X - HX + 0.26 && x < X + HX - 0.12 && z > -0.3 && z < HZ - 0.1,
    };
    this.Q.joueur.pose(X + x, z, vers, this.niv);
  }

  descend(x, z, vers) {
    this.niv = null;
    this.Q.joueur.pose(x, z, vers);
  }
}
/** Bras levé : on monte ; bras baissé : tout s'arrête. Le regard reste libre. */
export async function hisserA(Q, P, y1, txt, { nom = 'Lever le bras', vm = 1.35, fn } = {}) {
  const joueur = Q.joueur;
  const monde = Q.monde;
  let v = P.v;
  let avancee = 0;
  let g = 1.2;
  Q.but(txt);
  const sens = y1 > P.y ? 1 : -1;
  Q.mainsScene = () => {
    if (avancee < 0.02) {
      return {};
    }

    const sinus = sin(joueur.cap);
    const cosinus = cos(joueur.cap);
    const position = monde.rendu.camera.position;
    const f = lerp(0.3, 0.46, avancee);
    const r = lerp(0.3, 0.25, avancee);
    const u = lerp(-0.62, 0.02, avancee);
    return {
      d: {
        g: [
          position.x - sinus * f + cosinus * r, position.y + u,
          position.z - cosinus * f - sinus * r,
        ],
        ax: [cosinus * 0.25, 1, -sinus * 0.25],
        dn: [-sinus, 0.1, -cosinus],
        ouv: 1,
      },
    };
  };

  await Q.tiens(
    nom,
    'main',
    (dt, on) => {
      avancee += ((on ? 1 : 0) - avancee) * min(1, dt * 6);
      const r = abs(y1 - P.y);
      const c = on ? min(vm, 0.16 + r * 0.9) : 0;
      v += (c - v) * min(1, dt * (on ? 1.5 : 3.2));
      P.va(P.y + sens * min(v * dt, r), v);
      if (v > 0.2 && (g -= dt) < 0) {
        g = 1.7 + Math.random() * 1.4;
        Q.jeu.son('grince');
      }

      fn?.(P.y);
      return r < 0.012;
    },
    { seul: 1 },
  );
  Q.but(null);
  P.v = 0;
  const b0 = avancee;
  await Q.anime(0.25, (avancee2) => {
    avancee = b0 * (1 - avancee2);
  });
  Q.mainsScene = null;
  void tactile;
  void floor;
  void max;
}
