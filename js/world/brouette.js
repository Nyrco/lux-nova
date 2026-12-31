import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { Mason, frame } from '../arch/builder.js';
import { beam } from '../arch/roof.js';
import { clamp, lerp, rng } from '../core/util.js';
import { WM, pole } from './works.js';
import { VFREE } from './pool.js';
import { MIETTES, boule } from './terre.js';
const { PI, sin, cos, hypot, atan, max, min, abs, sqrt, exp } = Math;

// La brouette : deux brancards qui portent une caisse de planches évasée, et une roue à rayons
// entre leurs bouts.
// x va des poignées (−1,34) à la roue (+0,93) ; y = 0 au sol, posée sur ses pieds.
export const ROUE = { x: 0.93, y: 0.275, r: 0.272 };
const PENTE = atan((0.59 - ROUE.y) / (ROUE.x + 0.98));
const CP = cos(PENTE);
const SP = sin(PENTE);
const Y0 = 0.59 - (0.98 * (0.59 - ROUE.y)) / (ROUE.x + 0.98);
/** Le brancard : hauteur et écart de son axe en x. */
const by = (x) => 0.59 - ((x + 0.98) * (0.59 - ROUE.y)) / (ROUE.x + 0.98);
const bz = (x) => 0.295 - 0.0995 * (x + 0.98);
/**
 * La caisse : son fond suit les brancards. u le long du fond, h au-dessus de lui ; les quatre côtés
 * s'évasent.
 */
const CAISSE = { a: -0.5, b: 0.52, h: 0.245, arr: 0.24, av: 0.3, flanc: 0.4 };
const SOL = 0.058;
const Q = (u, h) => [u * CP + (h + SOL) * SP, Y0 - u * SP + (h + SOL) * CP];
const demi = (u, h) => lerp(0.25, 0.178, (u - CAISSE.a) / (CAISSE.b - CAISSE.a)) + h * CAISSE.flanc;
const P = (u, h, z) => {
  const q = Q(u, h);
  return [q[0], q[1], z];
};

/** Une planche : quatre coins (p0→p1 suit le fil du bois), et son épaisseur vers n. */
function planche(macon, p0, p1, p2, p3, liste, e, ton = 0, seche = 1) {
  const fin = macon.fin;
  macon.stone(1, WM.OAK);
  macon.tint = ton;
  const D = (a, c) => hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
  const dehors = (p) => [p[0] + liste[0] * e, p[1] + liste[1] * e, p[2] + liste[2] * e];
  const A = [p0, p1, p2, p3];
  const B = A.map(dehors);
  const face = (C, N) => {
    const l = D(C[0], C[1]);
    const w = D(C[1], C[2]);
    const E = [[0, 0], [l, 0], [l, w], [0, w]];
    const I = C.map((p, rang) =>
      macon.v(
        p[0],
        p[1],
        p[2],
        N[0],
        N[1],
        N[2],
        E[rang][0],
        E[rang][1],
        l - E[rang][0],
        w - E[rang][1],
      ),
    );
    macon.quadI(I[0], I[1], I[2], I[3], 0);
  };

  const m = liste.map((x) => -x);
  const cote = (i, j) => {
    const u = [0, 1, 2].map((k) => A[j][k] - A[i][k]);
    const N = [
      u[1] * liste[2] - u[2] * liste[1], u[2] * liste[0] - u[0] * liste[2],
      u[0] * liste[1] - u[1] * liste[0],
    ];
    const c = [0, 1, 2].map((k) => (p0[k] + p1[k] + p2[k] + p3[k]) / 4);
    const sens =
      [0, 1, 2].reduce((total, valeur) => total + N[valeur] * (A[i][valeur] - c[valeur]), 0) < 0
        ? -1
        : 1;
    const distance = hypot(...N) || 1;
    face(
      [A[i], A[j], B[j], B[i]],
      N.map((x) => (x * sens) / distance),
    );
  };

  face(A, m);
  face(B, liste);
  cote(0, 1);
  cote(2, 3);
  macon.tint = seche ? 3 : ton;
  cote(1, 2);
  cote(3, 0);
  macon.tint = 0;
  macon.fin = fin;
}

/**
 * Une pièce ronde ou carrée qui change de section en route. liste : [x, y, z, demi-largeur,
 * demi-hauteur, rondeur 0..1].
 */
function fuseau(macon, liste, nombre = 12) {
  macon.stone(1, WM.OAK);
  const R = liste.map(([x, y, z, largeur, hauteur, k], i) => {
    let s = 0;
    let l = 0;
    for (let j = 1; j <= i; j++) {
      s += hypot(
        liste[j][0] - liste[j - 1][0],
        liste[j][1] - liste[j - 1][1],
        liste[j][2] - liste[j - 1][2],
      );
    }

    const liste2 = [];
    const a = liste[max(0, i - 1)];
    const c = liste[min(liste.length - 1, i + 1)];
    const tx = c[0] - a[0];
    const ty = c[1] - a[1];
    const distance = hypot(tx, ty) || 1;
    for (let j = 0; j <= nombre; j++) {
      const t = (j / nombre + 0.5 / nombre) * 2 * PI;
      const u = cos(t);
      const v = sin(t);
      const m = lerp(1 / max(abs(u), abs(v)), 1, k);
      const py = v * m * hauteur;
      const pz = u * m * largeur;
      const ny = lerp(abs(v) >= abs(u) ? Math.sign(v) : 0, v, k);
      const nz = lerp(abs(u) > abs(v) ? Math.sign(u) : 0, u, k);
      l = (j / nombre) * PI * (largeur + hauteur);
      liste2.push(
        macon.v(
          x - (ty / distance) * py,
          y + (tx / distance) * py,
          z + pz,
          (-ty / distance) * ny,
          (tx / distance) * ny,
          nz,
          s,
          l + 0.02,
          1,
          1,
        ),
      );
    }

    return liste2;
  });
  for (let i = 0; i < R.length - 1; i++) {
    for (let j = 0; j < nombre; j++) {
      macon.quadI(R[i][j], R[i][j + 1], R[i + 1][j + 1], R[i + 1][j], 0);
    }
  }

  for (const [i, s] of [[0, -1], [liste.length - 1, 1]]) {
    const [x, y, z, w, h, k] = liste[i];
    const c = macon.v(x, y, z, s, 0, 0, 0.1, 0.1, 1, 1);
    let p = -1;
    for (let j = 0; j <= nombre; j++) {
      const t = (j / nombre + 0.5 / nombre) * 2 * PI;
      const u = cos(t);
      const v = sin(t);
      const m = lerp(1 / max(abs(u), abs(v)), 1, k);
      const q = macon.v(
        x,
        y + v * m * h,
        z + u * m * w,
        s,
        0,
        0,
        0.1 + u * 0.02,
        0.1 + v * 0.02,
        1,
        1,
      );
      if (p >= 0) {
        macon.tri(c, p, q, 0);
      }

      p = q;
    }
  }
}

/** Une tête de clou forgé, posée en p, tournée vers n. */
function clou(macon, p, n, r = 0.0066) {
  const liste = [0, 1, 2].map((k) => p[k] - n[k] * 0.002);
  const c = [0, 1, 2].map((k) => p[k] + n[k] * 0.0034);
  pole(macon, liste, c, r, r * 0.55, 1, WM.IRON, 6, true);
}

/**
 * Brancards, pieds, caisse. fin : détail vu de près ; sans lui, une forme simple pour le chantier
 * au loin.
 */
export function chassis(b, fin = 1) {
  const hasard = rng(41);
  const j = (s) => (hasard() - 0.5) * s;
  for (const s of [-1, 1]) {
    if (fin) {
      fuseau(b, [
        [-1.345, 0.65, s * 0.3045, 0.0155, 0.0155, 1],
        [-1.335, 0.648, s * 0.3045, 0.0195, 0.0195, 1],
        [-1.22, 0.628, s * 0.303, 0.0185, 0.0185, 1], [-1.12, 0.613, s * 0.3015, 0.019, 0.0195, 1],
        [-1.02, by(-1.02) + 0.002, s * 0.298, 0.0205, 0.0225, 0.85],
        [-0.9, by(-0.9) + 0.001, s * bz(-0.9), 0.0232, 0.0275, 0.45],
        [-0.76, by(-0.76) + 0.001, s * bz(-0.76), 0.0252, 0.0312, 0.06],
        [-0.3, by(-0.3) + 0.003, s * bz(-0.3), 0.026, 0.0325, 0],
        [0.45, by(0.45), s * bz(0.45), 0.025, 0.032, 0],
        [1.015, by(1.015), s * bz(1.015), 0.0235, 0.03, 0],
      ]);
    } else {
      beam(b, [-1.32, 0.645, s * 0.305], [1.0, by(1.0), s * bz(1.0)], 0.046, 0.06, 1);
    }

    beam(
      b,
      [-0.395, by(-0.395) + 0.02, s * (bz(-0.395) + 0.03)],
      [-0.505, 0, s * 0.335],
      0.04,
      0.056,
      1,
    ); // le pied, cloué contre le brancard
    beam(
      b,
      [-0.475, 0.15, s * 0.3],
      [0.09, by(0.09) - 0.012, s * (bz(0.09) + 0.002)],
      0.026,
      0.04,
      1,
    ); // son écharpe
    if (fin) {
      for (const [u, h] of [[-0.385, 0.008], [-0.405, -0.014]]) {
        clou(b, [u, by(u) + h, s * (bz(u) + 0.0505)], [0, 0, s]);
      }

      b.stone(1, WM.IRON);
      for (const x of [0.875, 0.985]) {
        beam(
          b,
          [x, by(x), s * (bz(x) - 0.0255)],
          [x, by(x), s * (bz(x) + 0.0255)],
          0.018,
          0.066,
          1,
          WM.IRON,
        );
      } // les frettes qui empêchent le bout de fendre
    }
  }

  beam(b, [-0.462, 0.185, -0.332], [-0.462, 0.185, 0.332], 0.036, 0.046, 1);
  for (const x of [-0.44, 0.4]) {
    beam(b, [x, by(x) + 0.012, -bz(x) - 0.036], [x, by(x) + 0.012, bz(x) + 0.036], 0.05, 0.03, 1);
  } // traverses

  // le fond : quatre planches en long, à peine disjointes
  for (let i = 0; i < 4; i++) {
    const g = 0.0016;
    const a0 = lerp(-1, 1, i / 4);
    const a1 = lerp(-1, 1, (i + 1) / 4);
    const z = (u, a, d) => demi(u, 0) * a + d;
    planche(
      b,
      P(CAISSE.a - 0.012 + j(0.01), 0, z(CAISSE.a, a0, g)),
      P(CAISSE.b + 0.01 + j(0.01), 0, z(CAISSE.b, a0, g)),
      P(CAISSE.b + 0.01 + j(0.01), 0, z(CAISSE.b, a1, -g)),
      P(CAISSE.a - 0.012 + j(0.01), 0, z(CAISSE.a, a1, -g)),
      [-SP, -CP, 0],
      0.024,
      i % 2 ? 0 : 1,
    );
  }

  // les flancs : deux planches chacun, évasées, qui dépassent un peu devant et derrière
  const distance = hypot(1, CAISSE.flanc);
  const bord = [0, 0.117, CAISSE.h];
  const bout = (h, av) => (av ? CAISSE.b + h * CAISSE.av + 0.03 : CAISSE.a - h * CAISSE.arr - 0.03);
  for (const s of [-1, 1]) {
    const N = [(-SP * CAISSE.flanc) / distance, (-CP * CAISSE.flanc) / distance, s / distance];
    for (let i = 0; i < 2; i++) {
      const h0 = bord[i] + (i ? 0.0022 : -0.022);
      const h1 = bord[i + 1];
      const c = i ? j(0.012) : 0;
      const u0 = bout(h0, 0);
      const u1 = bout(h0, 1);
      const v0 = bout(h1, 0);
      const v1 = bout(h1, 1);
      planche(
        b,
        P(u0, h0, s * demi(u0, h0)),
        P(u1, h0, s * demi(u1, h0)),
        P(v1, h1 + c, s * demi(v1, h1)),
        P(v0, h1 - c, s * demi(v0, h1)),
        N,
        0.021,
        i ? 0 : 1,
      );
    }

    if (fin) {
      for (const u of [-0.315, 0.335]) {
        // les montants, cloués par-dessus
        const d = 0.021;
        const o = (h, e) => {
          const q = P(u, h, s * demi(u, h));
          return [q[0] + N[0] * e, q[1] + N[1] * e, q[2] + N[2] * e];
        };

        const w = 0.023;
        const A = o(-0.075, d);
        const B = o(CAISSE.h + 0.012, d);
        const m = (p, k) => [p[0] + CP * k, p[1] - SP * k, p[2] - s * 0.0706 * k];
        planche(b, m(A, -w), m(B, -w), m(B, w), m(A, w), N, 0.024, 0);
        for (const h of [0.03, 0.088, 0.148, 0.212]) {
          const c = o(h + j(0.006), d + 0.0242);
          clou(b, m(c, j(0.018)), N);
        }
      }
    }
  }

  // devant, un dossier plus haut ; derrière, une planche plus basse. Ils tiennent entre les flancs.
  for (const av of [1, 0]) {
    const k = av ? CAISSE.av : -CAISSE.arr;
    const u0 = av ? CAISSE.b : CAISSE.a;
    const L = hypot(1, k);
    const N = av
      ? [(CP - SP * k) / L, (-SP - CP * k) / L, 0]
      : [(-CP + SP * k) / L, (SP + CP * k) / L, 0];
    const H = av ? [0, 0.15, 0.305] : [0, 0.105, 0.215];
    for (let i = 0; i < 2; i++) {
      const h0 = H[i] + (i ? 0.002 : -0.024);
      const h1 = H[i + 1];
      const u = (h) => u0 + h * k;
      const z = (h) => demi(u(h), h) - 0.002;
      planche(
        b,
        P(u(h0), h0, -z(h0)),
        P(u(h0), h0, z(h0)),
        P(u(h1), h1 + j(0.008), z(h1)),
        P(u(h1), h1 + j(0.008), -z(h1)),
        N,
        0.021,
        i ? 1 : 0,
      );
    }

    if (fin) {
      for (const s of [-1, 1]) {
        const z = s * (av ? 0.098 : 0.13);
        const e = (h, d) => {
          const q = Q(u0 + h * k, h);
          return [q[0] + N[0] * d, q[1] + N[1] * d, z];
        };

        const w = 0.021;
        const A = e(-0.075, 0.021);
        const B = e(H[2] + 0.01, 0.021);
        const m = (p, d) => [p[0], p[1], p[2] + d];
        planche(b, m(A, -w), m(B, -w), m(B, w), m(A, w), N, 0.023, 0);
        for (const h of [0.04, H[1] - 0.035, H[1] + 0.035, H[2] - 0.035]) {
          clou(b, m(e(h, 0.0442), j(0.016)), N);
        }
      }
    }
  }
}

/** La roue seule, son axe en (0, 0) : six rayons, six jantes, un moyeu, un bandage de fer. */
export function roue(b, n = 30, fin = 1) {
  const J = 6;
  const R = ROUE.r - 0.007;
  const r = R - 0.047;
  const w = 0.024;
  const q = b.fin;
  b.fin = 0;
  const anneau = (r0, r1, z, mat, ton, k0, k1, jeu = 0) => {
    // couronne à section carrée, d'une corde à l'autre
    b.stone(1, mat);
    b.tint = ton;
    const nombre = max(2, Math.round(n * (k1 - k0)));
    const a = (i) => lerp(k0 * 2 * PI + jeu, k1 * 2 * PI - jeu, i / nombre);
    const l = (k1 - k0) * 2 * PI * r1;
    for (let i = 0; i < nombre; i++) {
      const A = a(i);
      const B = a(i + 1);
      const c = [cos(A), sin(A)];
      const d = [cos(B), sin(B)];
      const s0 = (i / nombre) * l;
      const s1 = ((i + 1) / nombre) * l;
      const h = r1 - r0;
      for (const s of [-1, 1]) {
        const liste = [
          [r0, c, s0, 0], [r0, d, s1, 0], [r1, d, s1, h], [r1, c, s0, h],
        ].map(([m, t, e, f]) => b.v(t[0] * m, t[1] * m, s * z, 0, 0, s, e, f, l - e, h - f));
        b.quadI(liste[0], liste[1], liste[2], liste[3], 0);
      }

      for (const [m, s] of [[r0, -1], [r1, 1]]) {
        const liste = [
          [c, -z, s0, 0], [d, -z, s1, 0], [d, z, s1, 2 * z], [c, z, s0, 2 * z],
        ].map(([t, y, e, f]) =>
          b.v(t[0] * m, t[1] * m, y, t[0] * s, t[1] * s, 0, e, f, l - e, 2 * z - f),
        );
        b.quadI(liste[0], liste[1], liste[2], liste[3], 0);
      }
    }

    if (jeu) {
      for (const [A, s] of [[a(0), -1], [a(nombre), 1]]) {
        const t = [cos(A), sin(A)];
        const nx = -sin(A) * s;
        const ny = cos(A) * s;
        const h = r1 - r0;
        const liste = [
          [r0, -z, 0, 0], [r1, -z, h, 0], [r1, z, h, 2 * z], [r0, z, 0, 2 * z],
        ].map(([m, y, e, f]) => b.v(t[0] * m, t[1] * m, y, nx, ny, 0, e, f, h - e, 2 * z - f));
        b.quadI(liste[0], liste[1], liste[2], liste[3], 0);
      }
    }
  };

  b.fin = fin;
  for (let i = 0; i < J; i++) {
    anneau(r, R, w, WM.OAK, 0, i / J, (i + 1) / J, 0.004);
  }

  b.tint = 0;
  for (let i = 0; i < J; i++) {
    const angle = ((i + 0.5) / J) * 2 * PI;
    const cosinus = cos(angle);
    const sinus = sin(angle);
    const t = 0.019;
    const e = 0.013;
    const A = [cosinus * 0.045, sinus * 0.045, 0];
    const B = [cosinus * (r + 0.01), sinus * (r + 0.01), 0];
    const m = (p, u, z) => [p[0] - sinus * u, p[1] + cosinus * u, z];
    planche(
      b,
      m(A, -t, -e),
      m(B, -t * 0.8, -e),
      m(B, t * 0.8, -e),
      m(A, t, -e),
      [0, 0, 1],
      e * 2,
      0,
    );
  }

  b.fin = 0;
  pole(b, [0, 0, -0.07], [0, 0, 0.07], 0.047, 0.047, 1, WM.OAK, 14, true);
  for (const s of [-1, 1]) {
    pole(b, [0, 0, s * 0.05], [0, 0, s * 0.064], 0.0505, 0.0505, 1, WM.IRON, 14, true);
  }

  b.fin = fin;
  anneau(R, ROUE.r, w + 0.002, WM.IRON, 0, 0, 1);
  pole(b, [0, 0, -0.15], [0, 0, 0.15], 0.011, 0.011, 1, WM.IRON, 8, true);
  b.fin = q;
  b.tint = 0;
}

const matrice = new THREE.Matrix4();
const M1 = new THREE.Matrix4();
/**
 * Tourne la roue avec le chemin parcouru par la brouette, et la met à sa place. e : { m, t, x, z }
 * gardé d'une fois sur l'autre.
 */
export function roule(roue, W, e) {
  const elements = W.elements;
  const x = elements[0] * ROUE.x + elements[4] * ROUE.y + elements[12];
  const z = elements[2] * ROUE.x + elements[6] * ROUE.y + elements[14];
  if (e.x != null) {
    const distance = hypot(elements[0], elements[2]) || 1;
    const d = ((x - e.x) * elements[0] + (z - e.z) * elements[2]) / distance;
    if (abs(d) < 0.6) {
      e.t = (e.t - d / ROUE.r) % (2 * PI);
    }
  }

  e.x = x;
  e.z = z;
  roue.matrixWorld
    .multiplyMatrices(W, M1.makeTranslation(ROUE.x, ROUE.y, 0))
    .multiply(matrice.makeRotationZ(e.t));
}

// ── La terre dans la caisse ──────────────────────────────────────────────────
// Elle touche les planches partout, monte avec elles, et bombe au milieu. Des mottes roulent
// dessus.
const NU = 40;
const NV = 24;
const NM = 84;
const FRAG_T = /* glsl */ `
in vec3 vP, vN, vL;
in vec4 vE;
flat in vec4 vI;
in float vA;
flat in float vF;
uniform sampler2D tNoise;
${MIETTES} void main() {
  vec3 Ng = normalize(vN), V = normalize(cameraPosition-vP);
  float ds = length(cameraPosition-vP), mot = step(.5, vF);
  vec2 p = vL.xz+vec2(vL.y*.35, vL.y*.6)*mot+vI.x*mot*5., ux = dFdx(p), uy = dFdy(p);
  vec4 n = texture(tNoise, p*.9+.3), n2 = texture(tNoise, p*3.1), ff = texture(tNoise, p*8.3);
  Ph g = photo(TERRE, p*.92+.2), f = photo(TERRE, vec2(p.x*.80-p.y*.60, p.x*.60+p.y*.80)*2.3);
  vec3 hum = vec3(.118, .083, .050), bru = vec3(.265, .180, .102);
  vec3 a = mix(hum*1.12, bru, clamp(.34+(n.z-.5)*1.5+(n2.x-.5)*.9+(vI.x-.5)*.5*mot, 0., 1.));
  a *= 1.10*teinte(g, .9)*teinte(f, .4)*(.90+.20*ff.x);
  vec3 N = bumpG(Ng, vP, ux, uy, g.n*1.15+f.n*.5+(ff.xz-.5)*.18, .95);
  float ao = vI.z/255.*mix(1., .62+.62*g.h, .8);
  float pr = smoothstep(9., 2.5, ds)*(1.-mot);
  if (pr>.01) {
    vec4 c1 = miettes(p, 14., .52), c2 = miettes(p+3.7, 34., .78);
    float k1 = step(.001, c1.z)*pr, k2 = step(.001, c2.z)*pr*(1.-k1*.5);
    N = normalize(N+vec3(c1.x, 0., c1.y)*k1*.70+vec3(c2.x, 0., c2.y)*k2*.55);
    a *= mix(1., .80+.40*c1.w, k1*.8)*mix(1., .82+.36*c2.w, k2*.7);
    float cr = 1.-.26*pr*(1.-k1)*(1.-k2);
    a *= cr;
    ao *= mix(1., cr, .6);
  }
  a = mix(a, a*.5, uSeason.y*.4);
  Surf q;
  q.P = vP;
  q.N = N;
  q.Ng = Ng;
  q.V = V;
  q.alb = a;
  q.rough = .96;
  q.f0 = .03;
  q.metal = 0.;
  q.ao = ao;
  q.trans = 0.;
  q.emis = vec3(0.);
  vec4 c = shade(q);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`;
let mT = null;
const matT = () =>
  (mT ||= litMaterial({
    name: 'charge',
    vert: VFREE,
    frag: FRAG_T,
    uniforms: { tNoise: TX.noise },
    side: THREE.DoubleSide,
  }));
// Ce que chaque pelletée a laissé : des bosses de toutes tailles, un peu carrées, l'une sur
// l'autre.
const BOSSES = (() => {
  const hasard = rng(52);
  const liste = [];
  for (let i = 0; i < 74; i++) {
    const q = hasard();
    const angle = hasard() * PI;
    liste.push([
      (hasard() * 2 - 1) * 0.52,
      (hasard() * 2 - 1) * 0.3,
      lerp(0.026, 0.105, q * q),
      lerp(0.006, 0.024, q) * (hasard() < 0.22 ? -0.8 : 1),
      cos(angle),
      sin(angle),
      0.55 + 0.6 * hasard(),
    ]);
  }

  return liste;
})();
const relief = (u, v) => {
  const x = u * 0.5;
  const z = v * 0.28;
  let s = 0;
  for (const [X, Z, R, h, c, d, k] of BOSSES) {
    const p = ((x - X) * c + (z - Z) * d) / R;
    const q = ((z - Z) * c - (x - X) * d) / (R * k);
    const m = p * p * p * p + q * q * q * q;
    if (m < 5) {
      s = h > 0 ? max(s, s * 0.55 + h * exp(-m)) : s + h * exp(-m);
    }
  }

  return s - 0.01;
};

/**
 * Le dessus de la terre au-dessus du fond. e : 0 vide, 1 comble ; t : elle glisse vers la roue ; u,
 * v : de −1 à 1.
 */
const dessus = (e, t, u, v, b) => {
  const c = e ** 0.8;
  const d = 0.04 + 0.11 * c;
  const U = u - 0.1;
  const V = v + 0.07;
  const m = 1 - (0.92 * U * U + 0.74 * V * V) + 0.12 * u * u * v * v;
  return -0.06 + 0.25 * c + d * m + b * (0.45 + 0.55 * c) + t * (u * 0.13 - 0.05);
};

const place = (e, t, u, v, k = 0) => {
  const h = max(-0.015, dessus(e, t, u, v, k));
  const a = CAISSE.a - h * CAISSE.arr;
  const b = CAISSE.b + h * CAISSE.av;
  const x = lerp(a, b, u * 0.5 + 0.5);
  const q = Q(x, h);
  return [q[0], q[1], (demi(x, h) + 0.003) * v, h];
};

let modele = null;

function gabarit() {
  if (modele) {
    return modele;
  }

  const macon = new Mason(77);
  const hasard = rng(19);
  const liste = [];
  macon.f = frame(0, 0, 0);
  macon.fin = 0;
  macon.stone(1, WM.EARTH);
  macon.ao = 255;
  for (let j = 0; j <= NV; j++) {
    for (let i = 0; i <= NU; i++) {
      const u = (i / NU) * 2 - 1;
      const v = (j / NV) * 2 - 1;
      const k = max(abs(u) ** 6, abs(v) ** 6);
      macon.ao = 255 * (1 - 0.5 * k);
      macon.v(u, 0, v, 0, 1, 0, 1, 1, 1, 1);
    }
  }

  macon.ao = 255;
  for (let j = 0; j < NV; j++) {
    for (let i = 0; i < NU; i++) {
      const a = j * (NU + 1) + i;
      macon.quadI(a, a + 1, a + NU + 2, a + NU + 1, 0);
    }
  }

  macon.fin = 1;
  for (let i = 0; i < NM; i++) {
    const s = i < 7 ? 0.034 + 0.016 * hasard() : 0.007 + 0.022 * hasard() ** 2.4;
    const u = (hasard() * 2 - 1) * (i < 7 ? 0.7 : 0.94);
    const v = (hasard() * 2 - 1) * (i < 7 ? 0.62 : 0.92);
    const n0 = macon.nv;
    boule(
      macon,
      0,
      0,
      0,
      s * (1 + 0.5 * hasard()),
      s * (0.62 + 0.25 * hasard()),
      s,
      i + 7,
      s > 0.03 ? 11 : s > 0.017 ? 8 : 6,
      s > 0.03 ? 7 : s > 0.017 ? 5 : 4,
      -2,
      0.8,
    );
    liste.push({ a: n0, b: macon.nv, u, v, s, h: relief(u, v), e: hasard() * 0.5 });
  }

  const geo = macon.finish().geo;
  const nombres = new Float32Array((NU + 1) * (NV + 1));
  for (let j = 0, k = 0; j <= NV; j++) {
    for (let i = 0; i <= NU; i++, k++) {
      nombres[k] = relief((i / NU) * 2 - 1, (j / NV) * 2 - 1);
    }
  }

  return (modele = { g: geo, C: liste, L: nombres, P0: geo.attributes.position.array.slice() });
}

/** La terre d'une brouette. mise(e, t) refait son dessus. */
export class Charge {
  constructor(e = 1) {
    const m = gabarit();
    const geo = (this.geo = new THREE.BufferGeometry());
    for (const cle in m.g.attributes) {
      const a = m.g.attributes[cle];
      geo.setAttribute(
        cle,
        cle === 'position' || cle === 'normal'
          ? new THREE.BufferAttribute(a.array.slice(), a.itemSize, a.normalized)
          : a,
      );
    }

    geo.setIndex(m.g.index);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.05, 0.55, 0), 0.8);
    this.mat = matT();
    this.e = -1;
    this.mise(e);
  }

  mise(e, t = 0) {
    e = clamp(e);
    if (abs(e - this.e) < 0.0005 && t === this.t) {
      return this;
    }

    this.e = e;
    this.t = t;
    const m = gabarit();
    const position = this.geo.attributes.position;
    const normal = this.geo.attributes.normal;
    const array = position.array;
    const N = normal.array;
    const W = NU + 1;
    for (let j = 0, k = 0; j <= NV; j++) {
      for (let i = 0; i <= NU; i++, k++) {
        const q = place(e, t, (i / NU) * 2 - 1, (j / NV) * 2 - 1, m.L[k]);
        array[k * 3] = q[0];
        array[k * 3 + 1] = q[1];
        array[k * 3 + 2] = q[2];
      }
    }

    for (let j = 0, k = 0; j <= NV; j++) {
      for (let i = 0; i <= NU; i++, k++) {
        const a = (j * W + max(0, i - 1)) * 3;
        const b = (j * W + min(NU, i + 1)) * 3;
        const c = (max(0, j - 1) * W + i) * 3;
        const d = (min(NV, j + 1) * W + i) * 3;
        const ux = array[b] - array[a];
        const uy = array[b + 1] - array[a + 1];
        const uz = array[b + 2] - array[a + 2];
        const vx = array[d] - array[c];
        const vy = array[d + 1] - array[c + 1];
        const vz = array[d + 2] - array[c + 2];
        const x = uz * vy - uy * vz;
        const y = ux * vz - uz * vx;
        const z = uy * vx - ux * vy;
        const l = 127 / (sqrt(x * x + y * y + z * z) || 1);
        N[k * 4] = x * l;
        N[k * 4 + 1] = y * l;
        N[k * 4 + 2] = z * l;
      }
    }

    for (const c of m.C) {
      const q = place(e, t, c.u, c.v, c.h);
      const on = q[3] > 0.012 && e > c.e * 0.5;
      const k = on ? 1 : 0;
      for (let i = c.a; i < c.b; i++) {
        array[i * 3] = q[0] + m.P0[i * 3] * k;
        array[i * 3 + 1] = q[1] + c.s * 0.18 * k + m.P0[i * 3 + 1] * k - (1 - k) * 0.05;
        array[i * 3 + 2] = q[2] + m.P0[i * 3 + 2] * k;
      }
    }

    position.needsUpdate = true;
    normal.needsUpdate = true;
    return this;
  }

  /** Rend sa mémoire à la carte graphique (les attributs partagés restent). */
  ote() {
    this.geo.dispose();
  }
}
/** Hauteur du dessus de la terre, au milieu, dans le repère de la brouette. */
export const hautCharge = (e) => place(e, 0, 0, 0)[1];
