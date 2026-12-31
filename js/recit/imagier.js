import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX, S as SM } from '../gfx/materials.js';
import { Chose, prises } from './objets.js';
import { Pool, freeStone } from '../world/pool.js';
import { Mason, frame, MAT } from '../arch/builder.js';
import { figure } from '../arch/statuaire.js';
import { GENS } from './acteurs.js';
import { PART } from '../world/people.js';
import { clamp, lerp, rng } from '../core/util.js';
const { PI, sin, cos, atan2, asin, acos, hypot, max, min, abs, exp } = Math;

// L'imagier. Une tête de pierre qui sort de son bloc : la surface est une distance au centre, prise
// sur le vrai visage de la
// personne choisie. Le ciseau la fait descendre par plans, jusqu'à la peau. On ôte, on ne remet
// pas.
export const BLOC = {
  X: 0.113,
  y0: 1.424,
  y1: 1.846,
  ys: 1.802,
  av: 0.085,
  ar: -0.205,
  fond: -0.03,
};
const C = [0, 1.592, -0.004];
const DEV = 5e-6;
const ECH = 1 / 12000;
const NC = 104;
const NM = 86;
const NB = 18;
const COULEURS = {
  peau: [
    [0.8, 0.56, 0.42], [0.7, 0.45, 0.32], [0.72, 0.5, 0.38], [0.84, 0.62, 0.5], [0.76, 0.52, 0.39],
    [0.74, 0.5, 0.38],
  ],
};

/**
 * Triangles de la tête d'une personne, visage et coiffure, dans son repère (mètres, visage vers
 * +z).
 */
function moule(gens, id) {
  const d = GENS[id];
  const l = gens[d.kind][0];
  const visages = gens.visages;
  const n = visages.n;
  const fem = d.vis > 7;
  const B = visages.B;
  const D = visages.D;
  const P = l.P;
  const A = l.A;
  const K = l.C;
  const I = l.I;
  const mask = d.mask;
  const coiffe = !!(mask & ((1 << PART.STRAWHAT) | (1 << PART.CAP)));
  const table = new Map();
  const pt = (i) => {
    let q = table.get(i);
    if (q) {
      return q;
    }

    let x = P[i * 3] * ECH;
    let y = P[i * 3 + 1] * ECH;
    let z = P[i * 3 + 2] * ECH;
    const bit = A[i * 4 + 1];
    const c = K[i];
    if (c) {
      const k = (c & 0x7fff) - 1;
      const f = (fem ? n : 0) + k;
      if (bit === PART.BEARD || (bit === PART.HAIR && coiffe)) {
        const g = bit === PART.BEARD ? (d.barbe ?? 1) : lerp(1, 0.12, clamp((y - 1.655) / 0.025));
        const b = [B[f * 3] * ECH, B[f * 3 + 1] * ECH, B[f * 3 + 2] * ECH];
        x = b[0] + (x - b[0]) * g;
        y = b[1] + (y - b[1]) * g;
        z = b[2] + (z - b[2]) * g;
      }

      const e = [[d.vis, 1.32], [13, 0.1], [14, 0.1]];
      for (const [r, w] of e) {
        const o = (r * n + k) * 3;
        x += D[o] * DEV * w;
        y += D[o + 1] * DEV * w;
        z += D[o + 2] * DEV * w;
      }
    }

    q = [x, y, z, A[i * 4], bit];
    table.set(i, q);
    return q;
  };

  const liste2 = [];
  for (let t = 0; t < I.length; t += 3) {
    const b = A[I[t] * 4 + 1];
    if (
      !((mask >>> b) & 1) ||
      (b >= 12 && b < 28) ||
      b === PART.TRESSE ||
      b === PART.APRON ||
      b === PART.CAPE ||
      (b === 0 && A[I[t] * 4] === 1)
    ) {
      continue;
    }

    const a = pt(I[t]);
    const c = pt(I[t + 1]);
    const e = pt(I[t + 2]);
    if (
      max(a[1], c[1], e[1]) < (b === PART.VEIL || b === PART.GUIMPE ? 1.488 : BLOC.y0 - 0.02) ||
      max(abs(a[0]), abs(c[0]), abs(e[0])) > 0.24
    ) {
      continue;
    }

    liste2.push([a, c, e]);
  }

  return liste2;
}

/** Où sort un rayon parti du centre : le bord du bloc. */
const bord = (dx, dy, dz) =>
  min(
    abs(dx) > 1e-6 ? BLOC.X / abs(dx) : 9,
    dz > 1e-6 ? (BLOC.av - C[2]) / dz : dz < -1e-6 ? (BLOC.ar - C[2]) / dz : 9,
    dy > 1e-6 ? (BLOC.y1 - C[1]) / dy : dy < -1e-6 ? (BLOC.y0 - C[1]) / dy : 9,
  );
/** Colonnes (azimuts) et rangées : serrées sur le visage, calées sur les arêtes du bloc. */
const liste = (() => {
  const liste2 = [];
  const g = acos(0) + atan2(-(BLOC.fond - C[2]), BLOC.X);
  const k = PI / 180;
  for (let i = 0; i <= NC; i++) {
    const u = (i / NC) * 2 - 1;
    liste2.push(g * (u * 0.6 + 0.4 * u * abs(u)));
  }

  const angle = atan2(BLOC.X, BLOC.av - C[2]);
  for (const s of [-1, 1]) {
    let j = 0;
    liste2.forEach((a, i) => {
      if (abs(a - s * angle) < abs(liste2[j] - s * angle)) {
        j = i;
      }
    });
    liste2[j] = s * angle;
  }

  const b = atan2(BLOC.X, BLOC.ar - C[2]);
  const e = 0.35 * k;
  return [-PI, -b, -(g + b) / 2, -g - e, ...liste2, g + e, (g + b) / 2, b, PI];
})();
const nombre = liste.length;
const NR = NB + NM + 5;
const elev = (angle, y) => {
  const s = abs(sin(angle));
  const cosinus = cos(angle);
  const h = min(
    s > 1e-6 ? BLOC.X / s : 9,
    cosinus > 1e-6 ? (BLOC.av - C[2]) / cosinus : cosinus < -1e-6 ? (BLOC.ar - C[2]) / cosinus : 9,
  );
  return atan2(y - C[1], h);
};

const rangees = liste.map((a) => {
  const b = elev(a, BLOC.y0);
  const h = elev(a, BLOC.ys);
  const t = elev(a, BLOC.y1);
  const liste2 = [];
  for (let i = 0; i < NB; i++) {
    liste2.push(lerp(-PI / 2 + 0.02, b, i / NB));
  }

  for (let i = 0; i <= NM; i++) {
    const u = i / NM;
    const w = u + 0.075 * sin(u * 2 * PI) * -1;
    liste2.push(lerp(b, h, clamp(w)));
  }

  liste2.push(h + 0.004, t, lerp(t, PI / 2, 0.5), PI / 2 - 0.01);
  return liste2;
});

const moules = new Map();

/**
 * Relevé d'un visage sur la grille : distance de la pierre finie, matière touchée, couleur, creux.
 */
function releve(gens, id) {
  const cle = id;
  let g = moules.get(cle);
  if (g) {
    return g;
  }

  const T = moule(gens, id);
  const oe = [9, -9, 9, -9];
  for (const t of T) {
    for (const p of t) {
      if (p[3] === 20 && p[0] > 0) {
        oe[0] = min(oe[0], p[0]);
        oe[1] = max(oe[1], p[0]);
        oe[2] = min(oe[2], p[1]);
        oe[3] = max(oe[3], p[1]);
      }
    }
  }

  const nombre2 = nombre * NR;
  const dir = new Float32Array(nombre2 * 3);
  const nombres = new Float32Array(nombre2);
  const rf = new Float32Array(nombre2);
  const mat = new Int8Array(nombre2).fill(-1);
  const brut = new Uint8Array(nombre2);
  for (let j = 0; j < nombre; j++) {
    for (let i = 0; i < NR; i++) {
      const q = j * NR + i;
      const angle = liste[j];
      const e = rangees[j][i];
      const cosinus = cos(e);
      const d = [sin(angle) * cosinus, sin(e), cos(angle) * cosinus];
      dir.set(d, q * 3);
      nombres[q] = bord(...d);
      rf[q] = 0;
      if (i > NB + NM || j < 4 || j > nombre - 5) {
        brut[q] = 1;
      }
    }
  }

  for (const [a, b, c] of T) {
    const az = [a, b, c].map((p) => atan2(p[0], p[2] - C[2]));
    const el = [a, b, c].map((p) => atan2(p[1] - C[1], hypot(p[0], p[2] - C[2])));
    if (max(...az) - min(...az) > PI) {
      continue;
    }

    const a0 = min(...az) - 0.002;
    const a1 = max(...az) + 0.002;
    const e0 = min(...el) - 0.03;
    const e1 = max(...el) + 0.03;
    const E = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const F = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const S = [C[0] - a[0], C[1] - a[1], C[2] - a[2]];
    const Q = [S[1] * E[2] - S[2] * E[1], S[2] * E[0] - S[0] * E[2], S[0] * E[1] - S[1] * E[0]];
    const tn = F[0] * Q[0] + F[1] * Q[1] + F[2] * Q[2];
    for (let j = 4; j < nombre - 4; j++) {
      if (liste[j] < a0) {
        continue;
      }

      if (liste[j] > a1) {
        break;
      }

      const R = rangees[j];
      for (let i = 0; i <= NB + NM; i++) {
        if (R[i] < e0) {
          continue;
        }

        if (R[i] > e1) {
          break;
        }

        const q = j * NR + i;
        const x = dir[q * 3];
        const y = dir[q * 3 + 1];
        const z = dir[q * 3 + 2];
        const px = y * F[2] - z * F[1];
        const py = z * F[0] - x * F[2];
        const pz = x * F[1] - y * F[0];
        const det = E[0] * px + E[1] * py + E[2] * pz;
        if (abs(det) < 1e-12) {
          continue;
        }

        const u = (S[0] * px + S[1] * py + S[2] * pz) / det;
        if (u < -0.004 || u > 1.004) {
          continue;
        }

        const v = (x * Q[0] + y * Q[1] + z * Q[2]) / det;
        if (v < -0.004 || u + v > 1.008) {
          continue;
        }

        const t = tn / det;
        if (t > rf[q]) {
          rf[q] = t;
          mat[q] = a[3];
        }
      }
    }
  }

  /* le cou, plein, jusqu'au bas du bloc */
  {
    const zc = -0.01 - C[2];
    const rc = GENS[id].vis > 7 ? 0.049 : 0.058;
    for (let q = 0; q < nombre2; q++) {
      const x = dir[q * 3];
      const y = dir[q * 3 + 1];
      const z = dir[q * 3 + 2];
      if (brut[q] || y > -0.35) {
        continue;
      }

      const a = x * x + z * z;
      const b = -z * zc;
      const c = zc * zc - rc * rc;
      const D = b * b - a * c;
      if (a < 1e-5 || D < 0) {
        continue;
      }

      const t = (-b + Math.sqrt(D)) / a;
      if (t > rf[q]) {
        rf[q] = t;
        if (mat[q] < 0) {
          mat[q] = 0;
        }
      }
    }
  }

  for (let q = 0; q < nombre2; q++) {
    if (brut[q]) {
      rf[q] = nombres[q];
      continue;
    }

    const y = dir[q * 3 + 1];
    const x = abs(dir[q * 3]);
    const m = min(y < -1e-6 ? (BLOC.y0 - C[1]) / y : 9, x > 1e-6 ? BLOC.X / x : 9);
    if (rf[q] <= 0) {
      rf[q] = nombres[q];
    } else if (rf[q] > m) {
      rf[q] = m;
    }
  }

  /* trous isolés : on prend la moyenne des voisins */
  for (let k = 0; k < 2; k++) {
    for (let j = 5; j < nombre - 5; j++) {
      for (let i = NB; i < NB + NM; i++) {
        const q = j * NR + i;
        const v = [q - 1, q + 1, q - NR, q + NR]
          .map((p) => rf[p])
          .sort((premier, second) => premier - second);
        if (rf[q] > v[3] + 0.02 || rf[q] < v[0] - 0.02) {
          rf[q] = (v[1] + v[2]) / 2;
        }
      }
    }
  }

  for (let k = 0; k < 7; k++) {
    const morceau = rf.slice();
    for (let j = 5; j < nombre - 5; j++) {
      for (let i = 1; i < NB + NM; i++) {
        const q = j * NR + i;
        const m = mat[q];
        if ((m !== 5 && m !== 6 && m !== 7) || (k > 1 && i > NB + 12 && !(m === 7 && k < 5))) {
          continue;
        }

        let v = morceau[q] * 2;
        let compte = 2;
        for (const p of [q - 1, q + 1, q - NR, q + NR]) {
          if (abs(morceau[p] - morceau[q]) < (k > 1 && m !== 7 ? 0.03 : 0.008)) {
            v += morceau[p];
            compte++;
          }
        }

        rf[q] = v / compte;
      }
    }
  }

  /* le bout du nez */
  let nez = null;
  for (let q = 0; q < nombre2; q++) {
    const x = dir[q * 3] * rf[q];
    const y = C[1] + dir[q * 3 + 1] * rf[q];
    const z = C[2] + dir[q * 3 + 2] * rf[q];
    if (abs(x) < 0.012 && y > 1.545 && y < 1.605 && mat[q] === 0 && (!nez || z > nez[2])) {
      nez = [x, y, z];
    }
  }

  const libre = new Uint8Array(nombre2);
  for (let q = 0; q < nombre2; q++) {
    libre[q] = brut[q] || mat[q] < 0 ? 0 : 1;
  }

  g = {
    id,
    dir,
    rb: nombres,
    rf,
    mat,
    brut,
    libre,
    oeil: [(oe[0] + oe[1]) / 2, (oe[2] + oe[3]) / 2],
    nez: nez || [0, 1.578, 0.11],
    N: nombre2,
    fem: GENS[id].vis > 7,
  };
  moules.set(cle, g);
  return g;
}

const couleur = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

/** Couleur peinte de chaque point : chair, poil, coiffe, linge. */
function peinture(g) {
  const d = GENS[g.id];
  const poil = (d.look[1] >>> 24) / 255;
  const H =
    poil < 0.45
      ? [0.26, 0.17, 0.11]
      : poil < 0.7
        ? [0.48, 0.33, 0.2]
        : poil < 0.8
          ? [0.52, 0.29, 0.16]
          : [0.72, 0.7, 0.66];
  const S = COULEURS.peau[d.peau] || COULEURS.peau[0];
  const K = {
    0: S,
    5: H,
    6: [0.9, 0.87, 0.79],
    7: couleur(d.look[1]),
    9: [0.8, 0.66, 0.38],
    1: couleur(d.look[0]),
    20: [0.93, 0.91, 0.86],
    21: [0.85, 0.8, 0.7],
    22: [0.55, 0.2, 0.17],
  };
  const octets = new Uint8Array(g.N * 4);
  for (let q = 0; q < g.N; q++) {
    const m = g.mat[q];
    let c = K[m] || [0.8, 0.72, 0.58];
    if (m === 0) {
      const x = g.dir[q * 3] * g.rf[q];
      const y = C[1] + g.dir[q * 3 + 1] * g.rf[q];
      const z = C[2] + g.dir[q * 3 + 2] * g.rf[q];
      const l = exp(-((x / 0.021) ** 2 + ((y - 1.553) / 0.0075) ** 2) * 1.2) * (z > 0.07 ? 1 : 0);
      const jo = exp(-(((abs(x) - 0.042) / 0.017) ** 2 + ((y - 1.578) / 0.016) ** 2));
      c = [
        lerp(lerp(c[0], 0.74, l * 0.9), 0.84, jo * 0.35),
        lerp(lerp(c[1], 0.25, l * 0.9), 0.42, jo * 0.35),
        lerp(lerp(c[2], 0.22, l * 0.9), 0.34, jo * 0.35),
      ];
    }

    octets[q * 4] = c[0] * 255;
    octets[q * 4 + 1] = c[1] * 255;
    octets[q * 4 + 2] = c[2] * 255;
    octets[q * 4 + 3] = m === 20 ? 255 : g.libre[q] ? 128 : 0;
  }

  return octets;
}

const VERT = /* glsl */ `
in vec3 position;
in vec4 normal, aPeint;
in vec3 aG;
in float aR;
uniform float uE;
#ifndef DEPTH_PASS
out vec3 vP, vN, vL;
out vec4 vC;
out vec3 vK;
#endif
void main() {
  vec3 l = vec3(${C[0].toFixed(4)}, ${C[1].toFixed(4)}, ${C[2].toFixed(4)})+position*aR;
  vec4 w = modelMatrix*vec4(vec3(l.x, l.y-${BLOC.y0.toFixed(4)}, l.z)*uE, 1.);
#ifndef DEPTH_PASS
  vP = w.xyz;
  vL = l;
  vN = mat3(modelMatrix)*normal.xyz;
  vC = aPeint;
  vK = vec3(aR-aG.x, aG.y, aG.z);
#endif
  gl_Position = projectionMatrix*viewMatrix*w;
}
`;
const FRAG = /* glsl */ `
in vec3 vP, vN, vL;
in vec4 vC;
in vec3 vK;
uniform sampler2D tNoise;
uniform float uPaint, uAge, uTon;
uniform vec4 uOeil, uTeinte;
uniform vec3 uYeux;
void main() {
  vec3 V = normalize(cameraPosition-vP), Ng = normalize(cross(dFdx(vP), dFdy(vP)));
  if (dot(Ng, V)<0.)Ng = -Ng;
  vec3 Nl = normalize(vN);
  if (dot(Nl, V)<-.25)Nl = -Nl;
  float fini = (1.-smoothstep(.0006, .0042, vK.x))*(1.-vK.z);
  vec3 N = normalize(mix(Ng, Nl, fini));
  float dist = length(cameraPosition-vP), dl = clamp(1.5-dist*.09, 0., 1.);
  vec2 uv = abs(Ng.y)>.75?vL.xz:abs(Ng.x)>.72?vL.zy:vL.xy;
  uv = uv*1.9+uTon;
  vec4 tx = grain(PIERRE, uv), nz = texture(tNoise, vL.xy*1.7+vL.z*1.3+uTon), n2 = texture(tNoise, vL.xy*7.+vL.zx*5.);
  vec3 a = vec3(.79, .715, .585)*(.92+.16*tx.w)*(.90+.18*uTon)*(.94+.12*nz.x);
  /* coups de ciseau : sillons courts, dont le sens change d'un plan à l'autre */ float b = (1.-fini)*dl;
  if (b>.01) {
    float t = fract(dot(floor(N*3.7+.5), vec3(.37, .61, .23))+.17)*3.1416;
    vec2 d = vec2(cos(t), sin(t));
    float s = dot(uv, d)*62.+n2.x*1.3, f = fract(s)-.5;
    vec2 g = d*sign(f)*(.5-abs(f))*2.*(.6+.6*nz.y);
    N = bump(N, vP, uv, (tx.xy*2.-1.)*.55-g*.62, .55*b);
    a *= 1.+.10*b-(.5-abs(f))*.16*b;
  } else N = bump(N, vP, uv, (tx.xy*2.-1.)*.16, .35*dl);
  if (vK.z>.5)N = bump(N, vP, uv, tx.xy*2.-1., .35*dl);
  float ao = mix(.86+.14*tx.z, vK.y, fini);
  /* peinture : chair, cheveux, linge ; les yeux viennent en dernier */ float pe = max(uPaint, uTeinte.w)*smoothstep(.20, .42, vC.a), oe = smoothstep(.74, .92, vC.a);
  float ro = .84, fw = max(fwidth(vL.y), .0002);
  if (pe>.01) {
    vec3 c = vC.rgb*vC.rgb;
    c = mix(c, c*(.80+.35*n2.w), .5)*mix(.72, 1., vK.y);
    c = mix(c, vec3(.80, .77, .69), oe);
    {
      vec2 o = vec2(abs(vL.x)-uOeil.x, vL.y-uOeil.y);
      if (vL.z>.02&&abs(o.x)<.022&&abs(o.y)<.013) {
        float q = vL.x<0.?uYeux.x:uYeux.y, t = o.x/.0168, e = max(0., 1.-t*t), hi = .0084*e+.0006*t, lo = -.0054*e+.0006*t, rr = length(o-vec2(0., .0011)), ri = .0067*smoothstep(.56, .90, q), rp = .0035*smoothstep(.64, .96, q);
        vec3 bl = vec3(.84, .81, .73)*(.72+.28*smoothstep(0., .005, hi-o.y)), ir = mix(vec3(.105, .058, .024), vec3(.10, .19, .24), uYeux.z);
        if (ri>.0005) {
          bl = mix(bl, ir*(.8+.5*smoothstep(.2, 1., rr/ri)), 1.-smoothstep(ri-fw, ri+fw, rr));
          bl = mix(bl, vec3(.012), 1.-smoothstep(.0004, .0004+1.5*fw, abs(rr-ri)));
        }
        if (rp>.0004)bl = mix(bl, vec3(.006), 1.-smoothstep(rp-fw, rp+fw, rr));
        bl = mix(bl, vec3(.95), (1.-smoothstep(.0008-fw, .0008+fw, length(o-vec2(vL.x<0.?.0017:-.0017, .0030))))*smoothstep(.95, 1., q));
        c = mix(c, bl, smoothstep(-fw, fw, min(hi-o.y, o.y-lo)));
        float rv = smoothstep(0., .10, q*2.3-(t*.5+.5));
        c = mix(c, vec3(.018, .013, .010), rv*step(t, 1.24)*step(-1.05, t)*(1.-smoothstep(.0009, .0009+1.6*fw, abs(o.y-hi-.0003))));
        c = mix(c, vec3(.10, .055, .035), rv*.75*step(abs(t), 1.)*(1.-smoothstep(.0003, .0003+1.6*fw, abs(o.y-lo))));
      }
    }
    a = mix(a, c, pe*.88);
    ro = mix(ro, .62, pe);
  }
  a *= mix(vec3(1.), vec3(.80, .78, .72), uAge*.5*smoothstep(.4, .8, nz.w));
  float up = N.y;
  vec4 am = ambientAt(vP, N);
  float sn = uSeason.x*smoothstep(.55, .85, Ng.y+nz.x*.2-.05)*smoothstep(.45, .75, am.a);
  a = mix(a, vec3(.86, .89, .94), sn);
  Surf s;
  s.P = vP;
  s.N = N;
  s.Ng = Ng;
  s.V = V;
  s.alb = a;
  s.rough = ro;
  s.f0 = .035;
  s.metal = 0.;
  s.ao = ao;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shadeA(s, am);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`;

/**
 * Une tête de pierre. options : { fini (déjà taillée), nez: 'fort'|'casse', peint, yeux, brute }
 */
export class Tete extends Chose {
  constructor(M, id, options = {}) {
    const g = releve(M.gens, id);
    const nombre2 = g.N;
    const nombres = new Float32Array(g.rf);
    const geo = new THREE.BufferGeometry();
    const liste2 = [];
    const nez = g.nez;
    const dir = g.dir;
    if (options.nez !== 'juste') {
      for (let q = 0; q < nombre2; q++) {
        if (!g.brut[q]) {
          const x = dir[q * 3] * nombres[q] - nez[0];
          const y = C[1] + dir[q * 3 + 1] * nombres[q] - nez[1];
          const z = C[2] + dir[q * 3 + 2] * nombres[q];
          if (z > nez[2] - 0.045) {
            nombres[q] += 0.0125 * exp(-((x / 0.0135) ** 2 + ((y - 0.004) / 0.021) ** 2));
          }
        }
      }
    }

    for (let j = 0; j < nombre - 1; j++) {
      for (let i = 0; i < NR - 1; i++) {
        const a = j * NR + i;
        const b = a + 1;
        const c = a + NR;
        const d = c + 1;
        liste2.push(a, c, b, b, c, d);
      }
    }

    const R = new Float32Array(nombre2);
    const G2 = new Float32Array(nombre2 * 3);
    const at = (n, a, k, nm) => geo.setAttribute(n, new THREE.BufferAttribute(a, k, nm));
    at('position', dir, 3);
    at('normal', new Int8Array(nombre2 * 4), 4, true);
    at('aPeint', peinture(g), 4, true);
    at('aG', G2, 3);
    at('aR', R, 1);
    geo.attributes.aR.setUsage(THREE.DynamicDrawUsage);
    geo.setIndex(liste2);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.24, -0.03), 0.36);
    geo.boundingBox = new THREE.Box3(
      new THREE.Vector3(-0.18, 0, -0.24),
      new THREE.Vector3(0.18, 0.48, 0.18),
    );
    const u = {
      uOeil: { value: new THREE.Vector4(g.oeil[0], g.oeil[1], 0, 0) },
      uYeux: {
        value: new THREE.Vector3(
          options.yeux ?? 0,
          options.yeux ?? 0,
          GENS[id].look[1] >>> 24 > 114 ? 1 : 0,
        ),
      },
      uE: { value: options.k ?? 1 },
      uTeinte: { value: new THREE.Vector4(0, 0, 0, options.peint ?? 0) },
      uTon: { value: ((id.charCodeAt(0) * 7 + id.length) % 10) / 10 },
    };
    super(
      M,
      geo,
      litMaterial({
        name: 'tete',
        side: THREE.DoubleSide,
        uniforms: { tNoise: TX.noise, uPaint: SM.uPaint, uAge: SM.uAge, ...u },
        vert: VERT,
        frag: FRAG,
      }),
    );
    this.g = g;
    this.u = u;
    this.rf = nombres;
    this.R = R;
    this.casse = 0;
    this.k = options.k ?? 1;
    this.m.ws.radius *= this.k;
    this.nez = nez;
    this.id = id;
    this.type = 'tete';
    for (let q = 0; q < nombre2; q++) {
      R[q] = g.rb[q];
    }

    if (options.nez === 'casse') {
      this.brise(true);
    }

    this.fixe();
    if (options.fini) {
      this.acheve();
    } else if (!options.brute) {
      this.degrossit();
    }

    this.envoie();
  }

  /** Point de la grille en coordonnées du bloc. */
  pt(q, r = this.R[q]) {
    const dir = this.g.dir;
    const k = this.k;
    return [
      (C[0] + dir[q * 3] * r) * k, (C[1] + dir[q * 3 + 1] * r - BLOC.y0) * k,
      (C[2] + dir[q * 3 + 2] * r) * k,
    ];
  }

  /**
   * Un point de l'œil, en coordonnées du monde. s : -1 celui de gauche pour qui la regarde, 1 celui
   * de droite ; u : vers la tempe, v : vers le haut.
   */
  oeil(s, u = 0, v = 0) {
    const dir = this.g.dir;
    const R = this.R;
    const value = this.u.uOeil.value;
    const X = (value.x + u) * s;
    const Y = value.y + v;
    let b = 0;
    let bd = 9;
    for (let q = 0; q < this.g.N; q++) {
      if (C[2] + dir[q * 3 + 2] * R[q] < 0.02) {
        continue;
      }

      const distance = hypot(C[0] + dir[q * 3] * R[q] - X, C[1] + dir[q * 3 + 1] * R[q] - Y);
      if (distance < bd) {
        bd = distance;
        b = q;
      }
    }

    const p = this.pt(b);
    const cosinus = cos(this.a);
    const n = sin(this.a);
    return [this.x + cosinus * p[0] + n * p[2], this.y + p[1], this.z - n * p[0] + cosinus * p[2]];
  }

  /** Normales, creux et réserve de la pierre finie. */
  fixe() {
    const { g, rf } = this;
    const N = g.N;
    const normal = this.m.geometry.attributes.normal;
    const G2 = this.m.geometry.attributes.aG;
    const p = (q) => {
      const dir = g.dir;
      return [dir[q * 3] * rf[q], dir[q * 3 + 1] * rf[q], dir[q * 3 + 2] * rf[q]];
    };

    const flou = new Float32Array(rf);
    for (let k = 0; k < 5; k++) {
      const morceau = flou.slice();
      for (let j = 1; j < nombre - 1; j++) {
        for (let i = 1; i < NR - 1; i++) {
          const q = j * NR + i;
          flou[q] =
            (morceau[q] * 2 + morceau[q - 1] + morceau[q + 1] + morceau[q - NR] + morceau[q + NR]) /
            6;
        }
      }
    }

    for (let j = 0; j < nombre; j++) {
      for (let i = 0; i < NR; i++) {
        const q = j * NR + i;
        const a = p(max(0, j - 1) * NR + i);
        const b = p(min(nombre - 1, j + 1) * NR + i);
        const c = p(j * NR + max(0, i - 1));
        const d = p(j * NR + min(NR - 1, i + 1));
        const U = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const V = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
        const n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
        const distance = hypot(...n) || 1;
        normal.array[q * 4] = (n[0] / distance) * 127;
        normal.array[q * 4 + 1] = (n[1] / distance) * 127;
        normal.array[q * 4 + 2] = (n[2] / distance) * 127;
        G2.array[q * 3] = rf[q];
        G2.array[q * 3 + 1] = clamp(1.02 - (flou[q] - rf[q]) / 0.0052, 0.3, 1);
        G2.array[q * 3 + 2] = this.cas?.[q] ? 1 : g.brut[q];
      }
    }

    normal.needsUpdate = G2.needsUpdate = true;
  }

  envoie() {
    this.m.geometry.attributes.aR.needsUpdate = true;
  }

  /** Le bloc arrive épannelé : quelques grands plans autour du visage. */
  degrossit(marge = 0.01, seed = 5) {
    const { g, R, rf } = this;
    const dir = g.dir;
    const hasard = rng(seed);
    const PL = [
      [0, 0], [0, -0.75], [0, 0.52], [0.62, -0.1], [-0.62, -0.05], [0.55, 0.5], [-0.55, 0.46],
      [0.52, -0.72], [-0.52, -0.76], [1.12, 0.12], [-1.12, 0.08], [1.05, -0.55], [-1.05, -0.58],
      [1.0, 0.62], [-1.0, 0.66], [0, -1.18],
    ].map(([angle, e]) => {
      angle += (hasard() - 0.5) * 0.1;
      e += (hasard() - 0.5) * 0.08;
      const cosinus = cos(e);
      const n = [sin(angle) * cosinus, sin(e), cos(angle) * cosinus];
      let k = 0;
      for (let q = 0; q < g.N; q++) {
        if (!g.libre[q]) {
          continue;
        }

        const v = (dir[q * 3] * n[0] + dir[q * 3 + 1] * n[1] + dir[q * 3 + 2] * n[2]) * rf[q];
        if (v > k) {
          k = v;
        }
      }

      return [n, k + marge * (0.7 + 0.8 * hasard())];
    });
    for (let q = 0; q < g.N; q++) {
      if (!g.libre[q]) {
        continue;
      }

      let v = min(0.3, dir[q * 3 + 1] < -0.02 ? (BLOC.y0 - C[1]) / dir[q * 3 + 1] : 9);
      for (const [n, k] of PL) {
        const c = dir[q * 3] * n[0] + dir[q * 3 + 1] * n[1] + dir[q * 3 + 2] * n[2];
        if (c > 0.12) {
          v = min(v, k / c);
        }
      }

      R[q] = max(rf[q], v);
    }

    return this;
  }

  acheve() {
    this.R.set(this.rf);
    this.envoie();
    return this;
  }

  /** Point de la grille le plus proche d'une direction. */
  proche(u) {
    const angle = atan2(u[0], u[2]);
    const e = asin(clamp(u[1], -1, 1));
    let j = 0;
    while (j < nombre - 1 && liste[j + 1] <= angle) {
      j++;
    }

    const L = rangees[j];
    let i = 0;
    while (i < NR - 1 && L[i + 1] <= e) {
      i++;
    }

    return j * NR + i;
  }

  /**
   * Un coup de ciseau dans la direction u : un plan qui descend vers la peau. garde : épaisseur
   * laissée.
   */
  coup(u, ray = 0.076, part = 0.66, garde = 0) {
    const { g, R, rf } = this;
    const nombre2 = g.N;
    const q0 = this.proche(u);
    const dir = g.dir;
    const r0 = R[q0];
    const s0 = r0 - rf[q0] - garde;
    const P = [dir[q0 * 3] * r0, dir[q0 * 3 + 1] * r0, dir[q0 * 3 + 2] * r0];
    if (!g.libre[q0]) {
      return 0;
    }

    let ote = 0;
    const array = this.m.geometry.attributes.normal.array;
    const L = [0, 0, 0];
    for (let k = -6; k <= 6; k += 3) {
      for (let i = -6; i <= 6; i += 3) {
        const q = clamp(q0 + k * NR + i, 0, nombre2 - 1) | 0;
        for (let c = 0; c < 3; c++) {
          L[c] += array[q * 4 + c];
        }
      }
    }

    let n = [0, 1, 2].map((c) => dir[q0 * 3 + c]);
    const distance = hypot(...L) || 1;
    n = n.map((v, rang) => v * 0.55 + (L[rang] / distance) * 0.55);
    {
      const h = hypot(...n) || 1;
      n = n.map((v) => v / h);
    }

    const fin = s0 < 0.0105;
    const pas = fin ? 0 : min(0.026, s0 * part);
    const pp = [0, 1, 2].map((c) => P[c] - dir[q0 * 3 + c] * pas);
    const k0 = pp[0] * n[0] + pp[1] * n[1] + pp[2] * n[2];
    const ry = fin ? ray * 0.92 : ray;
    for (let q = 0; q < nombre2; q++) {
      if (!g.libre[q]) {
        continue;
      }

      const b = rf[q] + garde;
      if (R[q] <= b) {
        continue;
      }

      const x = dir[q * 3];
      const y = dir[q * 3 + 1];
      const z = dir[q * 3 + 2];
      const e2 = (x * R[q] - P[0]) ** 2 + (y * R[q] - P[1]) ** 2 + (z * R[q] - P[2]) ** 2;
      if (e2 > ry * ry) {
        continue;
      }

      const w = 1 - e2 / (ry * ry);
      const av = R[q];
      if (fin) {
        const v = b + (av - b) * (1 - min(1, w * 2.1));
        R[q] = v - b < 0.0009 ? b : v;
      } else {
        const dn = x * n[0] + y * n[1] + z * n[2];
        if (dn < 0.25) {
          continue;
        }

        R[q] = max(b, min(av, k0 / dn + (pas * 1.12 * e2) / (ry * ry)));
      }

      ote += av - R[q];
    }

    return ote;
  }

  /**
   * Part de pierre encore à ôter sur la face visible, de 1 à 0, et l'endroit où il en reste le plus
   * près de u.
   */
  reste(u = null) {
    const { g, R, rf } = this;
    const dir = g.dir;
    let compte = 0;
    let compte2 = 0;
    let m = 0;
    let best = -1;
    for (let j = 6; j < nombre - 6; j += 2) {
      for (let i = 4; i < NB + NM; i += 2) {
        const q = j * NR + i;
        if (!g.libre[q]) {
          continue;
        }

        const e = R[q] - rf[q];
        const p = u ? dir[q * 3] * u[0] + dir[q * 3 + 1] * u[1] + dir[q * 3 + 2] * u[2] : 0;
        compte2++;
        if (e > 0.0015) {
          compte++;
        }

        if (u && e > 0.0015) {
          const w = (0.004 + min(e, 0.07)) * (0.35 + max(0, p) ** 2);
          if (w > m) {
            m = w;
            best = q;
          }
        }
      }
    }

    return {
      part: compte2 ? compte / compte2 : 0,
      vers: best < 0 ? null : [dir[best * 3], dir[best * 3 + 1], dir[best * 3 + 2]],
    };
  }

  /** Rencontre d'un rayon du monde avec la pierre : direction depuis le centre, ou null. */
  vise(o, v) {
    const elements = this.m.matrixWorld.elements;
    const inv = (x, y, z, w) => {
      const X = x - (w ? elements[12] : 0);
      const Y = y - (w ? elements[13] : 0);
      const Z = z - (w ? elements[14] : 0);
      return [
        elements[0] * X + elements[1] * Y + elements[2] * Z,
        elements[4] * X + elements[5] * Y + elements[6] * Z,
        elements[8] * X + elements[9] * Y + elements[10] * Z,
      ];
    };

    const O = inv(...o, 1).map((x) => x / this.k);
    const D = inv(...v, 0);
    O[0] -= C[0];
    O[1] -= C[1] - BLOC.y0;
    O[2] -= C[2];
    const distance = hypot(...D);
    for (let c = 0; c < 3; c++) {
      D[c] /= distance;
    }

    let t = max(0, -(O[0] * D[0] + O[1] * D[1] + O[2] * D[2]) - 0.42);
    for (let i = 0; i < 90; i++) {
      const p = [O[0] + D[0] * t, O[1] + D[1] * t, O[2] + D[2] * t];
      const r = hypot(...p);
      const u = p.map((x) => x / r);
      const s = this.R[this.proche(u)];
      if (r < s + 0.002) {
        return u;
      }

      t += max(0.004, (r - s) * 0.6);
      if (t > 9) {
        break;
      }
    }

    return null;
  }

  /** Direction et normale au point visé, dans le monde. */
  versMonde(u) {
    const q = this.proche(u);
    const p = this.pt(q);
    const elements = this.m.matrixWorld.elements;
    return [
      elements[0] * p[0] + elements[4] * p[1] + elements[8] * p[2] + elements[12],
      elements[1] * p[0] + elements[5] * p[1] + elements[9] * p[2] + elements[13],
      elements[2] * p[0] + elements[6] * p[1] + elements[10] * p[2] + elements[14],
    ];
  }

  /** Le nez saute : il reste une cassure à peu près plane, au ras des joues. */
  brise(net = false) {
    const { g, rf, R } = this;
    const dir = g.dir;
    const nez = this.nez;
    const X0 = nez[0];
    const Y0 = nez[1] + 0.009;
    const pt = (q) => [
      dir[q * 3] * rf[q] - X0, C[1] + dir[q * 3 + 1] * rf[q] - Y0, C[2] + dir[q * 3 + 2] * rf[q],
    ];
    const el = (p) => (p[0] / 0.0195) ** 2 + (p[1] / 0.029) ** 2;
    this.cas = this.cas || new Uint8Array(g.N);
    /* surface des joues, prolongée sous le nez : z = a + b·y + c·x² */
    const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (let q = 0; q < g.N; q++) {
      if (!g.libre[q] || dir[q * 3 + 2] < 0.3) {
        continue;
      }

      const p = pt(q);
      const e = el(p);
      if (e < 1 || e > 1.7) {
        continue;
      }

      const b = [1, p[1], p[0] * p[0], p[2]];
      for (let i = 0; i < 3; i++) {
        for (let k = 0; k < 4; k++) {
          A[i][k] += b[i] * b[k];
        }
      }
    }

    for (let i = 0; i < 3; i++) {
      const v = A[i][i] || 1;
      for (let k = i; k < 4; k++) {
        A[i][k] /= v;
      }

      for (let j = 0; j < 3; j++) {
        if (j !== i) {
          const f = A[j][i];
          for (let k = i; k < 4; k++) {
            A[j][k] -= f * A[i][k];
          }
        }
      }
    }

    for (let q = 0; q < g.N; q++) {
      if (!g.libre[q] || dir[q * 3 + 2] < 0.3) {
        continue;
      }

      const p = pt(q);
      const e = el(p);
      if (e > 1) {
        continue;
      }

      const z =
        A[0][3] +
        A[1][3] * p[1] +
        A[2][3] * p[0] * p[0] +
        0.0062 * (1 - e) +
        0.0011 * sin(p[0] * 330 + p[1] * 410) * (1 - e);
      if (p[2] > z) {
        rf[q] = (z - C[2]) / dir[q * 3 + 2];
        if (e < 0.9) {
          this.cas[q] = 1;
        }
      }
    }

    if (!net) {
      R.set(rf);
      this.envoie();
    }

    this.fixe();
    this.casse = 1;
    return this;
  }
}

/** Éclats de pierre qui volent sous le ciseau, puis restent par terre. */
export class Eclats {
  constructor(recit, sol = null, n = 46, forme = 'eclat') {
    const chose = new Chose(recit.monde, forme);
    chose.ote();
    this.Q = recit;
    this.sol = sol;
    this.L = [];
    this.i = 0;
    this.n = n;
    this.p = recit.suit(new Pool(recit.monde.rendu, chose.m.geometry, n, { shadow: [] }));
    this.p.ote = () => {
      recit.monde.rendu.remove(this.p.m);
    };

    this.stop = recit.chaque((dt) => this.maj(dt));
  }

  jaillit(p, n, k = 3) {
    for (let i = 0; i < k; i++) {
      const v = 0.7 + Math.random() * 1.3;
      const alea = () => (Math.random() - 0.5) * 1.3;
      this.L[this.i++ % this.n] = {
        p: [...p],
        v: [n[0] * v + alea(), n[1] * v + 0.5 + Math.random() * 0.8, n[2] * v + alea()],
        a: Math.random() * 6,
        s: 0.07 + Math.random() ** 2 * 0.16,
        w: alea() * 9,
        bas: 0,
      };
    }
  }

  maj(dt) {
    const P = this.p.begin();
    const sol = this.sol;
    for (const e of this.L) {
      if (!e) {
        continue;
      }

      if (!e.bas) {
        e.v[1] -= 9.8 * dt;
        for (let c = 0; c < 3; c++) {
          e.p[c] += e.v[c] * dt;
        }

        e.a += e.w * dt;
        const g = (sol ?? this.Q.monde.habitants.ground(e.p[0], e.p[2])) + 0.006;
        if (e.p[1] < g) {
          e.p[1] = g;
          e.bas = 1;
        }
      }

      P.put(e.p[0], e.p[1], e.p[2], e.a, 1.1, e.s, e.s * 1.3, e.s * 0.8);
    }

    P.end();
  }
}

const nrm = (v) => {
  const distance = hypot(...v) || 1;
  return v.map((x) => x / distance);
};

const X3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
const som = (...L) => [0, 1, 2].map((i) => L.reduce((total, [v, k]) => total + v[i] * k, 0));
const matrice = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
/** Quaternion d'un repère : y donné, z au plus près de la direction voulue. */
const repere = (y, z) => {
  const x = nrm(X3(y, z));
  const w = X3(x, y);
  matrice.makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...w));
  return quaternion.setFromRotationMatrix(matrice).clone();
};

/**
 * Sculpter : le ciseau suit le doigt (ou la souris) ; sinon il va là où il reste le plus de pierre.
 * suit(part) : ce qui reste, de 1 à 0.
 */
export async function taille(
  Q,
  T,
  {
    oeil,
    vers,
    txt = 'Passez le doigt sur la pierre.',
    nom = 'Tailler',
    suit,
    cadence = 5.6,
    t = 1.1,
  } = {},
) {
  const M = Q.monde;
  const joueur = Q.joueur;
  const cam = M.rendu.camera;
  const objet = Q.chose('burin');
  const mt = Q.chose('maillet');
  const eclats = new Eclats(Q);
  const vecteur = new THREE.Vector3();
  joueur.fige(oeil, vers, t);
  Q.but(txt);
  /* on tourne autour de la pierre, du côté où l'on frappe */
  const cx = vers[0];
  const cz = vers[2];
  const distance = hypot(oeil[0] - cx, oeil[2] - cz);
  const angle = atan2(oeil[0] - cx, oeil[2] - cz);
  const morceau = oeil.slice();
  let tour = 0;
  joueur.fixe.p = morceau;
  const place = () => {
    const angle2 = angle + tour;
    morceau[0] = cx + sin(angle2) * distance;
    morceau[2] = cz + cos(angle2) * distance;
  };

  let u = nrm([0.35, 0.5, 0.8]);
  let p = T.versMonde(u);
  let but = p.slice();
  let nor = [0, 0, 1];
  let ph = 1;
  let act = 0;
  let fini = false;
  let cur = [innerWidth / 2, innerHeight / 2];
  let libre = false;
  let frappe = 0;
  const axes = () => {
    const e = cam.matrixWorld.elements;
    return { R: [e[0], e[1], e[2]], U: [e[4], e[5], e[6]], V: [-e[8], -e[9], -e[10]] };
  };

  const elements = T.m.matrixWorld.elements;
  const monde = (d) =>
    nrm([
      elements[0] * d[0] + elements[4] * d[1] + elements[8] * d[2],
      elements[1] * d[0] + elements[5] * d[1] + elements[9] * d[2],
      elements[2] * d[0] + elements[6] * d[1] + elements[10] * d[2],
    ]);
  const rayon = (x, y) => {
    const cadre = joueur.toile.getBoundingClientRect();
    vecteur
      .set(((x - cadre.left) / cadre.width) * 2 - 1, 1 - ((y - cadre.top) / cadre.height) * 2, 0.5)
      .unproject(cam)
      .sub(cam.position)
      .normalize();
    return T.vise(
      [cam.position.x, cam.position.y, cam.position.z],
      [vecteur.x, vecteur.y, vecteur.z],
    );
  };

  Q.mainsScene = (dt) => {
    {
      const part = clamp(atan2(u[0], max(0.25, u[2])) * 0.62, -0.72, 0.72);
      tour = lerp(tour, act > 0.05 ? part : 0, 1 - exp(-dt * (act > 0.05 ? 1.5 : 1.1)));
      place();
    }

    const k = 1 - exp(-dt * 20);
    p = p.map((v, i) => lerp(v, but[i], k));
    nor = nrm(nor.map((v, i) => lerp(v, monde(u)[i], 1 - exp(-dt * 9))));
    const { R, U, V } = axes();
    const s = act * (ph < 0.82 ? sin((ph / 0.82) * PI) : 0);
    const A = nrm(som([nor, 0.5], [V, -0.62], [R, 0.34], [U, 0.3]));
    objet.oriente(
      ...som([p, 1], [A, 0.006 + 0.01 * (1 - act)]),
      repere(
        A,
        V.map((x) => -x),
      ),
    );
    const bt = som([p, 1], [A, 0.238]);
    const y = nrm(som([U, 0.86], [R, -0.4], [V, 0.32]));
    const y1 = nrm(som([y, 1], [A, -(y[0] * A[0] + y[1] * A[1] + y[2] * A[2])]));
    const angle2 = s * 0.85;
    const y2 = nrm(som([y1, Math.cos(angle2)], [A, sin(angle2)]));
    const c = som([bt, 1], [A, 0.066 + s * 0.115]);
    mt.oriente(
      ...som([c, 1], [y2, -0.285]),
      repere(
        y2,
        V.map((x) => -x),
      ),
    );
    return {
      d: prises(mt, { d: { g: [0, 0.02, 0], ax: [0, 1, 0] } }).d,
      g: {
        ...prises(objet, { g: { g: [0, 0.125, 0], ax: [0, 1, 0] } }).g,
        ep: [-0.02, -0.24, 0.02],
      },
    };
  };

  const prom = Q.tiens(nom, 'frappe', (dt, on) => {
    const doigt = [...joueur.doigts.values()][0];
    if (doigt) {
      const tac = matchMedia('(pointer: coarse)').matches;
      cur = [doigt.x, doigt.y - (tac ? 44 : 0)];
      libre = true;
    }

    act = clamp(act + (on ? dt * 7 : -dt * 4));
    if (doigt || (libre && on && document.pointerLockElement)) {
      const r = rayon(...cur);
      if (r) {
        u = r;
        but = T.versMonde(u);
      }
    }

    if (on || ph < 1) {
      ph += dt * cadence;
    }

    if (ph >= 1 && on) {
      ph -= 1;
      frappe++;
      const q = T.coup(u);
      T.envoie();
      but = T.versMonde(u);
      Q.jeu.son('ciseau');
      if (q > 0.02) {
        const n = nor;
        eclats.jaillit(p, n, 2 + ((Math.random() * 3) | 0));
        if (frappe % 3 === 0) {
          M.fx.puff(
            p[0] + n[0] * 0.02,
            p[1],
            p[2] + n[2] * 0.02,
            0.042,
            [0.8, 0.74, 0.62],
            [n[0] * 0.22, -0.1, n[2] * 0.22],
            0.75,
          );
        }
      }

      if (!doigt && !(libre && document.pointerLockElement)) {
        const r = T.reste(u);
        if (r.vers) {
          u = r.vers;
          but = T.versMonde(u);
        }
      }

      const part = T.reste().part;
      suit?.(part);
      if (part < 0.1) {
        fini = true;
      }
    }

    return fini;
  });
  if (Q.geste) {
    Q.geste.doigt = 1;
  }

  if (Q.geste) {
    Q.geste.souris = (dx, dy) => {
      cur = [clamp(cur[0] + dx, 0, innerWidth), clamp(cur[1] + dy, 0, innerHeight)];
      libre = true;
      const r = rayon(...cur);
      if (r) {
        u = r;
        but = T.versMonde(u);
      }
    };
  }

  await prom;
  Q.but(null);
  Q.mainsScene = null;
  const R0 = T.R.slice();
  const tour0 = tour;
  {
    const v = T.versMonde([0, 0, 1]);
    M.fx.puff(v[0], v[1], v[2], 0.16, [0.8, 0.74, 0.62], [0, 0.06, 0], 1.6);
  }

  await Q.anime(0.9, (avancee) => {
    for (let avancee2 = 0; avancee2 < R0.length; avancee2++) {
      T.R[avancee2] = lerp(R0[avancee2], T.rf[avancee2], avancee);
    }

    T.envoie();
    tour = tour0 * (1 - avancee);
    place();
  });
  Q.jette(objet);
  Q.jette(mt);
  return eclats;
}

/**
 * Les deux têtes qui portent l'arc de la porte : { id, nez, yeux } de part et d'autre, à la
 * naissance de la voussure.
 */
export const CONSOLES = { z: 4.26, y: 4.6, x: 2.64, k: 1.55 };
export function tetes(Q, o = {}) {
  const partie = Q.partie;
  const choix = partie.choix;
  const L = [
    [choix.tete, -1, choix.nez ? 'casse' : 'fort'],
    [choix.reine, 1, 'fort'],
  ];
  const w = Q.monde.plan.D.xF;
  const table = {};
  L.forEach(([id, sd, nez], i) => {
    if (!id) {
      return;
    }

    const t = new Tete(Q.monde, id, {
      fini: 1,
      nez,
      k: CONSOLES.k,
      yeux: partie.faits.yeux ? 1 : 0,
      ...o,
    });
    Q.choses.push(t);
    t.pose(w - CONSOLES.x, CONSOLES.y, sd * CONSOLES.z, -PI / 2);
    table[i ? 'reine' : 'tete'] = t;
  });
  return table;
}

const gis = new Map();
/** Statue-colonne couchée sur deux tréteaux, encore sans tête. */
export function gisante(Q, type, x, z, a = 0) {
  const hauteurSol = Q.monde.habitants.ground(x, z);
  const h = 2.36;
  let g = gis.get(type);
  if (!g) {
    const macon = new Mason(300 + type.length);
    macon.f = frame(0, 0, 0);
    macon.stone(0, MAT.SCULPT);
    figure(macon, { o: [0, 0, 0], X: [h, 0, 0], Y: [0, h, 0], Z: [0, 0, h], h }, type, {
      seed: 7 + type.length,
      fin: 0.6,
      casse: true,
    });
    macon.stone(0, MAT.ASHLAR);
    macon.box(-0.17, 0.17, h * 0.885, h * 0.885 + 0.34, -0.15, 0.17, [0, 0, 0, 0, 0, 0]);
    macon.box(-0.19, 0.19, 0, h * 0.97, -0.26, -0.1, [0, 0, 0, 0, 0, 0]);
    macon.box(-0.19, 0.19, -0.16, 0.02, -0.24, 0.24, [0, 0, 0, 0, 0, 0]);
    const f = macon.finish();
    g = f.done || f.geo;
    gis.set(type, g);
  }

  const objet = Q.chose(g, freeStone());
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, a, 0, 'YXZ'));
  for (const u of [0.45, 1.72]) {
    Q.chose('treteau').pose(x - sin(a) * u, hauteurSol, z - Math.cos(a) * u, a);
  }

  objet.oriente(x, hauteurSol + 0.435 + 0.262, z, q);
  objet.d = null;
  return objet;
}

/**
 * Peint les deux yeux d'une tête de pierre, un par toucher : le trait de la paupière, puis la
 * prunelle. Le joueur est fixé devant elle, en E. entre(i) : ce qui se dit après le premier.
 */
export async function yeux(Q, T, E, txt, entre) {
  const angle = T.a;
  const f = [-sin(angle), 0, -cos(angle)];
  const r = [cos(angle), 0, -sin(angle)];
  const at = (u, v, w) => [E[0] + f[0] * w + r[0] * u, E[1] + v, E[2] + f[2] * w + r[2] * u];
  const nor = (h) => {
    const distance = hypot(...h);
    return h.map((v) => v / distance);
  };

  const dir = (u, v, w) => nor([f[0] * w + r[0] * u, v, f[2] * w + r[2] * u]);
  const objet = Q.chose('pinceau');
  const mo = Q.chose('moule');
  const peint = dir(0.62, -0.35, -0.7);
  const trempe = dir(0.55, 0.15, -0.8);
  const doigts = dir(-0.2, 0.8, 0.45);
  const S = at(-0.105, -0.17, 0.4);
  const rep = at(0.045, -0.095, 0.37);
  const noir = [S[0], S[1] + 0.006, S[2]];
  let morceau = rep.slice();
  let avancee = 1;
  let n = 0;
  let k = 0;
  const paume = {
    g: at(-0.105, -0.186, 0.413),
    ax: dir(-0.9, 0, 0.3),
    dn: dir(0.3, 0.62, 0.62),
    ouv: 0.8,
  };
  Q.mainsScene = (dt) => {
    n += dt;
    const H = nor(peint.map((v, i) => lerp(v, trempe[i], avancee)));
    const q = [
      morceau[0] + r[0] * 0.0012 * sin(n * 1.7), morceau[1] + 0.0016 * sin(n * 1.3),
      morceau[2] + r[2] * 0.0012 * sin(n * 1.7),
    ];
    objet.pose(q[0], q[1], q[2], atan2(H[0], H[2]), asin(-H[1]));
    mo.pose(S[0], S[1], S[2], angle + 0.35, 0.72, 0);
    return {
      d: { g: q.map((v, i) => v + H[i] * 0.16), ax: H.map((v) => -v), dn: doigts },
      g: paume,
    };
  };

  const va = (b, s, w, arc = 0) => {
    const c = morceau.slice();
    const h0 = avancee;
    return Q.anime(s, (u) => {
      avancee = lerp(h0, w, u);
      morceau = c.map(
        (v, i) =>
          lerp(v, b[i], u) - f[i] * arc * sin(PI * u) + (i === 1 ? arc * 0.4 * sin(PI * u) : 0),
      );
    });
  };

  const sort = (o) => [o[0] - f[0] * 0.003, o[1], o[2] - f[2] * 0.003];
  Q.but(txt);
  for (const s of [-1, 1]) {
    await Q.toc('Peindre', 'main');
    Q.but(null);
    await va(noir, 0.4, 1, 0.03);
    await Q.attend(0.16);
    const L = [-1, -0.5, 0, 0.5, 1.05].map((t) =>
      sort(T.oeil(s, t * 0.0168, 0.0084 * max(0, 1 - t * t))),
    );
    const O = sort(T.oeil(s, 0, 0.001));
    const value = T.u.uYeux.value;
    const c = s < 0 ? 'x' : 'y';
    await va(L[0], 0.5, 0, 0.05);
    Q.jeu.son('plume');
    let dit = 0;
    await Q.anime(
      2.1,
      (u) => {
        value[c] = u;
        if (u < 0.46) {
          const t = (u / 0.46) * 4;
          const i = min(3, Math.floor(t));
          const e = t - i;
          morceau = L[i].map((v, j) => lerp(v, L[i + 1][j], e));
        } else if (u < 0.58) {
          const e = (u - 0.46) / 0.12;
          morceau = L[4].map((v, j) => lerp(v, O[j], e) - f[j] * 0.012 * sin(PI * e));
          if (!dit++) {
            Q.jeu.son('plume');
          }
        } else {
          const e = (u - 0.58) / 0.42;
          const t = e * 11;
          const rayon = 0.0046 * T.k * (1 - e * 0.6);
          morceau = [
            O[0] + r[0] * cos(t) * rayon, O[1] + sin(t) * rayon, O[2] + r[2] * cos(t) * rayon,
          ];
        }
      },
      false,
    );
    await va(rep, 0.45, 1, 0.03);
    if (!k++) {
      entre?.();
    }
  }

  await Q.anime(0.4, (u) => {
    morceau = rep.map((v, i) => v - (i === 1 ? 0.5 * u * u : 0));
  });
  Q.mainsScene = null;
  Q.jette(objet);
  Q.jette(mo);
}
