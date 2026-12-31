import * as THREE from 'three';
import { Chose, porter, prises, quat } from './objets.js';
import { mains } from './mouvement.js';
import { TOIT, plancher } from './pierres.js';
import { pierreMain } from '../world/pool.js';
import { ladderGeo } from '../world/works.js';
import { G } from '../gfx/pipeline.js';
import { FRAG_LIT } from '../gfx/glsl.js';
import { clamp, lerp, rng } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, ceil, round, atan2, sign } = Math;

// Le trajet d'une pierre, du tréteau au mur : brute, puis droite, posée par terre, reprise à deux
// mains, portée à pied, et mise à sa place.
// Ici, la pierre qu'on porte (sa vraie forme), la marque de sa place, et les planches où l'on
// marche là-haut.

const vecteur = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const vecteur2 = new THREE.Vector3(1, 1, 1);

// ── La pierre ────────────────────────────────────────────────────────────────
/**
 * Sort une pierre brute du bloc : F, la pierre à venir (Carriere.porte) ; k : les coups de ciseau
 * déjà donnés. Ce qui n'est pas taillé déborde de travers ; ce qui l'est est droit.
 */
const RESTE = [1, 0.34, -0.32];
const TRONCONS = 9;
const COTES = 16;
export function ebauche(F, k) {
  const [X, Y, Z] = F.demi;
  const hasard = rng(311 + F.s * 17);
  const h = () => hasard() - 0.5;
  const liste = [];
  const liste2 = [];
  const liste3 = [];
  const liste4 = [];
  const c = RESTE[k];
  const fin = k ? round(((c + 1) / 2) * TRONCONS) : TRONCONS;
  const code = (v) => clamp(round(v * 16383.75), 0, 65535);
  // une face : trois coins, de quel côté elle regarde, ses distances aux arêtes, et l'ombre de ses
  // creux
  const face = (A, B, C, vers, action, om) => {
    const u = B.map((v, i) => v - A[i]);
    const w = C.map((v, i) => v - A[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const distance = hypot(...n);
    if (distance < 1e-9) {
      return;
    }

    const sens = n[0] * vers[0] + n[1] * vers[1] + n[2] * vers[2] < 0 ? -1 : 1;
    const V = sens > 0 ? [A, B, C] : [A, C, B];
    const a = n.map(abs);
    const d = a[0] > a[1] && a[0] > a[2] ? 0 : a[1] > a[2] ? 1 : 2;
    const i1 = (d + 1) % 3;
    const i2 = (d + 2) % 3;
    for (const p of V) {
      liste.push(...p);
      for (let i = 0; i < 3; i++) {
        liste2.push(round((n[i] / distance) * sens * 127));
      }

      liste2.push(0);
      liste3.push(
        ...(action ? action(p) : [1.6 + p[i1] * 1.5, 1.6 + p[i2] * 1.5, 3.9, 3.9]).map(code),
      );
      liste4.push(F.info[0], F.info[1], om ? clamp(round(om(p)), 40, 255) : F.info[2], F.info[3]);
    }
  };

  // la peau de carrière : des anneaux de travers, plus larges que la pierre ; de grandes bosses, et
  // des éclats
  const S = [];
  const b = Array.from({ length: 5 }, () => [
    h() * 2, hasard() * 2 * PI, 0.5 + hasard() * 0.8, h() * 0.13,
  ]);
  const creux = (p) => 150 + 520 * (max(abs(p[1]) / Y, abs(p[2]) / Z) - 1.08);
  for (let i = 0; i <= TRONCONS; i++) {
    const t = (i / TRONCONS) * 2 - 1;
    const e = 1 - 0.2 * abs(t) ** 7;
    const L = [];
    for (let j = 0; j < COTES; j++) {
      const angle = ((j + 0.5 + h() * 0.55) / COTES) * 2 * PI;
      const u = cos(angle);
      const v = sin(angle);
      const q = (abs(u) ** 5 + abs(v) ** 5) ** (-1 / 5);
      let g = 1.12 + h() * 0.085;
      for (const [x, y, f, w] of b) {
        g += w * cos((angle - y) * 2 * f + t * 3) * (1 - 0.4 * abs(t - x));
      }

      g = max(1.03, g) * e;
      L.push([
        t * X * 1.05 + h() * (i % TRONCONS ? 0.055 : 0.07),
        v * q * (Y * g + 0.008),
        u * q * (Z * g + 0.008),
      ]);
    }

    S.push(L);
  }

  for (let i = 0; i < fin; i++) {
    for (let j = 0; j < COTES; j++) {
      const n = (j + 1) % COTES;
      const A = S[i][j];
      const B = S[i][n];
      const C = S[i + 1][n];
      const D = S[i + 1][j];
      const v = [0, A[1] + C[1], A[2] + C[2]];
      if (hasard() < 0.5) {
        face(A, B, C, v, null, creux);
        face(A, C, D, v, null, creux);
      } else {
        face(A, B, D, v, null, creux);
        face(B, C, D, v, null, creux);
      }
    }
  }

  for (const [L, s] of [[S[0], -1], [S[fin], 1]]) {
    const m = [0, 1, 2].map((a) => L.reduce((total, valeur) => total + valeur[a], 0) / COTES);
    m[0] += s * 0.018;
    for (let j = 0; j < COTES; j++) {
      face(m, L[j], L[(j + 1) % COTES], [s, 0, 0], null, () => 190);
    }
  }

  // ce que le ciseau a déjà mis droit
  if (k) {
    const a = S[fin][0][0] - 0.06;
    const B = [[a, X], [-Y, Y], [-Z, Z]];
    for (let d = 0; d < 3; d++) {
      for (const s of [0, 1]) {
        const u = (d + 1) % 3;
        const v = (d + 2) % 3;
        const q = (i, j) => {
          const o = [];
          o[d] = B[d][s];
          o[u] = B[u][i];
          o[v] = B[v][j];
          return o;
        };

        const n = [0, 0, 0];
        const loin = (w, p, i) => abs(p[w] - B[w][i]) + (w === 0 && !i ? 1.5 : 0);
        n[d] = s ? 1 : -1;
        const ar = (p) => [loin(u, p, 0), loin(v, p, 0), loin(u, p, 1), loin(v, p, 1)];
        face(q(0, 0), q(1, 0), q(1, 1), n, ar);
        face(q(0, 0), q(1, 1), q(0, 1), n, ar);
      }
    }
  }

  const geometrie = new THREE.BufferGeometry();
  const n = liste.length / 3;
  geometrie.setAttribute('position', new THREE.BufferAttribute(new Float32Array(liste), 3));
  geometrie.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(liste2), 4, true));
  geometrie.setAttribute('aEdge', new THREE.BufferAttribute(new Uint16Array(liste3), 4, true));
  geometrie.setAttribute('aInfo', new THREE.BufferAttribute(new Uint8Array(liste4), 4));
  geometrie.setIndex(Array.from({ length: n }, (_, i) => i));
  geometrie.computeBoundingSphere();
  geometrie.computeBoundingBox();
  return geometrie;
}

/**
 * Comment on la tient : par les deux bouts, contre le ventre, assez bas pour voir où l'on marche.
 */
function tenue([x, y, z]) {
  const g = (s) => ({ g: [x * s, -y * 0.3, z * 0.25], ax: [0, 0, 1], dn: [-s, 0.1, 0] });
  return {
    ouv: 1,
    lourd: 1,
    p: [0, -0.37 - y, max(0.54, 0.4 + z)],
    r: [0.06, 0, 0],
    d: g(1),
    g: g(-1),
  };
}

/** Une pierre qu'on manie. coups : les coups de ciseau reçus ; au troisième, c'est elle. */
export class Pierre extends Chose {
  constructor(M, F, coups = 3) {
    super(M, coups < 3 ? ebauche(F, coups) : F.g, pierreMain(F.graine));
    this.F = F;
    this.s = F.s;
    this.demi = F.demi;
    this.coups = coups;
    this.tenue = tenue(F.demi);
    this.couchee = F.demi[1] > 3 * max(F.demi[0], F.demi[2]); // une colonnette ne tient pas debout toute seule : on la couche
  }

  /** Sa moitié de hauteur, là où elle repose. */
  get bas() {
    const b = this.m.geometry.boundingBox.min;
    return -(this.couchee ? b.x : b.y);
  }

  get pied() {
    return -this.m.geometry.boundingBox.min.y;
  }

  get haute() {
    return this.demi[this.couchee ? 0 : 1] * 2;
  }

  pose(x, y, z, a = 0, rx = 0, rz = 0) {
    return super.pose(x, y, z, a, rx, rz + (this.couchee ? PI / 2 : 0));
  }

  /** Comment elle est tournée, là où elle repose. */
  get cap() {
    return quat(0, this.a, 0).multiply(
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 0, 1),
        this.couchee ? PI / 2 : 0,
      ),
    );
  }

  ote() {
    super.ote();
    this.m.geometry.dispose();
  }
}
/**
 * Du sol aux bras, ou d'une place à une autre : (A, qA, eA) vers (B, qB, eB), k de 0 à 1 ; h : de
 * combien elle passe au-dessus.
 */
export function mene(o, A, qA, eA, B, qB, eB, k, h = 0) {
  const e = lerp(eA, eB, k);
  o.oriente(
    lerp(A[0], B[0], k),
    lerp(A[1], B[1], k) + h * sin(k * PI),
    lerp(A[2], B[2], k),
    quaternion.slerpQuaternions(qA, qB, k),
    vecteur.set(e, e, e).clone(),
  );
  return o;
}

/** Où la pierre se tient quand on la porte : sa place et son cap, à l'instant. */
export function enBras(joueur, o, dt = 0) {
  o.k = 1;
  porter(joueur, o, dt);
  const matrixWorld = o.m.matrixWorld;
  const vecteur3 = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const vecteur4 = new THREE.Vector3();
  matrixWorld.decompose(vecteur3, q, vecteur4);
  return { p: vecteur3.toArray(), q };
}

/** On se baisse, on la prend, on se relève. */
export async function souleve(R, o) {
  const joueur = R.joueur;
  const A = [o.x, o.y, o.z];
  const cap = o.cap;
  let avancee = 0;
  R.jeu.son('prend');
  R.mainsScene = mains((dt) => {
    const H = enBras(joueur, o, dt);
    mene(o, A, cap, 1, H.p, H.q, 1, avancee, 0.05);
    return prises(o);
  });
  try {
    await R.anime(0.36, (v) => {
      avancee = v;
    });
  } finally {
    R.mainsScene = null;
  }

  R.tenu = o;
  joueur.porte = o.tenue;
  o.k = 1;
}

// ── Sa place ─────────────────────────────────────────────────────────────────
let mMarque = null;
/** La place d'une pierre, marquée dans le mur : sa forme, en clair, qu'on voit de loin. */
const marqueM = () =>
  (mMarque ||= new THREE.RawShaderMaterial({
    name: 'marque',
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...G },
    vertexShader: `
precision highp float;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
in vec3 position;
in vec4 normal, aEdge;
out vec3 vP, vN;
out vec4 vE;
void main() {
  vec4 w = modelMatrix*vec4(position, 1.);
  vP = w.xyz;
  vN = mat3(modelMatrix)*normal.xyz;
  vE = aEdge*4.;
  gl_Position = projectionMatrix*viewMatrix*w;
}
`,
    fragmentShader:
      FRAG_LIT +
      /* glsl */ `
in vec3 vP, vN;
in vec4 vE;
void main() {
  vec3 v = cameraPosition-vP;
  float l = length(v);
  vec3 n = normalize(vN);
  float e = min(min(vE.x, vE.y), min(vE.z, vE.w)), w = max(.014, l*.0035), b = 1.-smoothstep(w*.55, w, e);
  vec3 c = ambientAt(vP, n).rgb*1.25+uSunCol*sunFast(vP)*(.22+.30*max(dot(n, uSunDir), 0.));
  float a = mix(.30+.06*sin(uTime*2.6), .92, b);
  oCol = vec4(c*vec3(1., .95, .82)*a, a);
}
`,
  }));
export class Marque {
  constructor(monde, C, s) {
    this.monde = monde;
    const F = C.forme(s);
    const m = (this.m = new THREE.Mesh(F.g, marqueM()));
    const o = C.U[s];
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
    m.matrixWorld.compose(vecteur.set(...o.c), quat(0, F.a, 0), vecteur2);
    m.ws = F.g.boundingSphere.clone().applyMatrix4(m.matrixWorld);
    m.renderOrder = 55;
    monde.rendu.add(m);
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

// ── Les planches ─────────────────────────────────────────────────────────────
/** Le tour de l'échafaudage, travée par travée, du midi au couchant en passant par le levant. */
const TOUR = [4, 3, 2, 1, 0, 5];
const PLUS = 0.07;
const BORD = 1.2;
/** Un point d'une travée : u le long du mur, r en s'en éloignant. */
export const en = (point, u, rayon, y) => [
  point.x + cos(point.a) * u + sin(point.a) * rayon, y,
  point.z - sin(point.a) * u + cos(point.a) * rayon,
];
const seg = (x, z, A, B) => {
  const dx = B[0] - A[0];
  const dz = B[1] - A[1];
  const k = clamp(((x - A[0]) * dx + (z - A[1]) * dz) / (dx * dx + dz * dz || 1));
  return hypot(x - A[0] - dx * k, z - A[1] - dz * k);
};

/**
 * Les planchers de la chapelle : où l'on marche, à l'étage k, et le chemin d'un point à un autre.
 */
export class Planches {
  constructor(recit, Q, C) {
    this.recit = recit;
    this.Q = Q;
    this.C = C;
    this.k = 0;
    this.L = [];
    const nombre = TOUR.length;
    const xz = (q, u, r) => {
      const p = en(q, u, r, 0);
      return [p[0], p[2]];
    };

    // d'une travée à l'autre : tout droit devant un contrefort, et par un coin autour du bout du
    // mur
    this.liens = TOUR.map((b, i) => {
      const q = Q[b];
      const s = Q[TOUR[(i + 1) % nombre]];
      const A = xz(q, q.L / 2 - 0.1, 0.62);
      const B = xz(s, -s.L / 2 + 0.1, 0.62);
      const west = b === 5 || TOUR[(i + 1) % nombre] === 5;
      if (!west) {
        return [A, B];
      }

      const z = sign((b === 5 ? B : A)[1]);
      return [A, [42.08, z * 4.66], B];
    });
    this.fil = TOUR.flatMap((b, i) => {
      const q = Q[b];
      return [xz(q, -q.L / 2 + 0.3, 0.6), xz(q, q.L / 2 - 0.3, 0.6), ...this.liens[i].slice(1, -1)];
    });
    const fil = this.fil;
    const cum = (this.cum = [0]);
    for (let i = 0; i < fil.length; i++) {
      cum.push(
        cum[i] +
          hypot(fil[(i + 1) % fil.length][0] - fil[i][0], fil[(i + 1) % fil.length][1] - fil[i][1]),
      );
    }

    this.pied = [42.08 - 0.38, 4.66 + 0.3];
    this.dir = [-0.8, 0.6];
  }

  /** Le dessus du plancher de l'étage k. */
  haut(k = this.k) {
    return plancher(k) + PLUS;
  }

  /** Sur les planches ? j : d'un pas, on enjambe le jour qui les sépare du mur. */
  tour(x, z, j = 0, m = 0) {
    for (const b of TOUR) {
      const q = this.Q[b];
      const dx = x - q.x;
      const dz = z - q.z;
      const cosinus = cos(q.a);
      const sinus = sin(q.a);
      const u = cosinus * dx - sinus * dz;
      const r = sinus * dx + cosinus * dz;
      if (abs(u) < q.L / 2 + 0.05 + m && r > 0.02 - m - (b === 5 ? 0 : j) && r < BORD + m) {
        return true;
      }
    }

    for (const liste of this.liens) {
      for (let i = 1; i < liste.length; i++) {
        if (seg(x, z, liste[i - 1], liste[i]) < 0.4 + m) {
          return true;
        }
      }

      for (const p of [liste[0], liste[liste.length - 1]]) {
        if (hypot(x - p[0], z - p[1]) < 0.66 + m) {
          return true;
        }
      } // on coupe un peu le coin
    }

    return false;
  }

  /** L'étage k est monté : ses passerelles entre les travées, et l'échelle. */
  dresse(k) {
    if (k === this.k && this.L.length) {
      return;
    }

    const recit = this.recit;
    for (const o of this.L) {
      recit.jette(o);
    }

    this.L = [];
    this.k = k;
    if (!k) {
      return;
    }

    const y = this.haut(k) - 0.05;
    for (const liste of this.liens) {
      for (let i = 1; i < liste.length; i++) {
        const [A, B] = [liste[i - 1], liste[i]];
        const distance = hypot(B[0] - A[0], B[1] - A[1]);
        const angle = atan2(-(B[1] - A[1]), B[0] - A[0]);
        const nombre = max(1, ceil((distance + 0.1) / 1.24));
        const e = (distance + 0.16) / nombre;
        for (let j = 0; j < nombre; j++) {
          const u = (j + 0.5) / nombre;
          this.L.push(
            recit
              .chose('claie')
              .oriente(
                lerp(A[0], B[0], u),
                y + 0.008 * (i + j),
                lerp(A[1], B[1], u),
                quat(0, angle, 0),
                new THREE.Vector3(max(0.55, e / 1.2), 1, 1.02),
              ),
          );
        }
      }
    }

    const h = this.haut(k) - this.sol(...this.bas(k));
    const l = h + 1.0;
    const o = recit.suit(new Chose(recit.monde, ladderGeo(l / cos(0.22), 0.46).geo));
    const [x, z] = this.bas(k);
    o.oriente(x, this.sol(x, z) - 0.04, z, quat(0.22, atan2(-this.dir[0], -this.dir[1]), 0));
    this.L.push(o);
  }

  sol(x, z) {
    return this.recit.monde.habitants.ground(x, z);
  }

  /** Le pied de l'échelle, et là où l'on arrive. */
  bas(k = this.k) {
    const d = 0.224 * (plancher(k) - plancher(0) + PLUS);
    return [this.pied[0] + this.dir[0] * d, this.pied[1] + this.dir[1] * d];
  }

  get arrivee() {
    return [42.35, 4.55];
  }

  /** Le tour du mur, d'un point du plancher à un autre, par le plus court. */
  chemin(x, z, X, Z) {
    const fil = this.fil;
    const nombre = fil.length;
    const cum = this.cum;
    const travail = cum[nombre];
    const pr = (x, z) => {
      let b = 0;
      let bs = 1e9;
      for (let i = 0; i < nombre; i++) {
        const A = fil[i];
        const B = fil[(i + 1) % nombre];
        const dx = B[0] - A[0];
        const dz = B[1] - A[1];
        const k = clamp(((x - A[0]) * dx + (z - A[1]) * dz) / (dx * dx + dz * dz));
        const distance = hypot(x - A[0] - dx * k, z - A[1] - dz * k);
        if (distance < bs) {
          bs = distance;
          b = cum[i] + k * (cum[i + 1] - cum[i]);
        }
      }

      return b;
    };

    const a = pr(x, z);
    const b = pr(X, Z);
    let d = (b - a + travail) % travail;
    let s = 1;
    if (d > travail / 2) {
      d = travail - d;
      s = -1;
    }

    const liste = [];
    for (let i = 0; i < nombre; i++) {
      const u = ((cum[i] - a) * s + 2 * travail) % travail;
      if (u > 0.05 && u < d - 0.05) {
        liste.push([u, fil[i]]);
      }
    }

    liste.sort((premier, second) => premier[0] - second[0]);
    return [...liste.map((p) => p[1]), [X, Z]];
  }

  // ── Sur la tête des murs, la voûte et le toit ─────────────────────────────
  /**
   * Le relief de ce qui est déjà bâti là-haut : le dessus des murs, le bois du cintre, les
   * voûtains, les dalles.
   */
  releve(nombre) {
    const C = this.C;
    if (this.nr !== nombre) {
      this.doux = null;
    }

    if (this.relief && this.nr <= nombre) {
      for (; this.nr < nombre; this.nr++) {
        this.couvre(C.suite[this.nr]);
      }

      return;
    }

    this.relief = new Float32Array(NX * NZ).fill(-9);
    this.nr = 0;
    for (const f of C.F) {
      if (f.w && f.genre === 'voute' && f.w.tenu > 0.5) {
        this.trace(f.w.m.geometry, C.L[f.i].p, null);
      }
    }

    this.releve(nombre);
  }

  couvre(s) {
    const C = this.C;
    const u = C.U[s];
    if (u.hi[1] > 8) {
      this.trace(C.L[u.i].part.geo, C.L[u.i].p, C.T[s]);
    }
  }

  trace(geo, p, liste) {
    const relief = this.relief;
    const array = geo.attributes.position.array;
    const I = geo.index.array;
    const cosinus = cos(p.ang);
    const sinus = sin(p.ang);
    const w = (v) => [
      cosinus * array[v * 3] + sinus * array[v * 3 + 2] + p.x, array[v * 3 + 1] + p.y,
      cosinus * array[v * 3 + 2] - sinus * array[v * 3] + p.z,
    ];
    const nombre = liste ? liste.length : I.length / 3;
    for (let t = 0; t < nombre; t++) {
      const o = liste ? liste[t] : t * 3;
      const a = w(I[o]);
      const b = w(I[o + 1]);
      const c = w(I[o + 2]);
      if (max(a[1], b[1], c[1]) < 6) {
        continue;
      }

      const D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (abs(D) < 1e-9) {
        continue;
      }

      const i1 = min(NX - 1, (max(a[0], b[0], c[0]) - X0) / PAS);
      const j0 = max(0, ceil((min(a[2], b[2], c[2]) - Z0) / PAS));
      const j1 = min(NZ - 1, (max(a[2], b[2], c[2]) - Z0) / PAS);
      for (let i = max(0, ceil((min(a[0], b[0], c[0]) - X0) / PAS)); i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const x = X0 + i * PAS;
          const z = Z0 + j * PAS;
          const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / D;
          const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / D;
          if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) {
            continue;
          }

          const y = u * a[1] + v * b[1] + (1 - u - v) * c[1];
          if (y > relief[j * NX + i]) {
            relief[j * NX + i] = y;
          }
        }
      }
    }
  }

  /**
   * Ce que sentent les pieds : le même relief, adouci. D'un voûtain à l'autre il y a des marches
   * d'une demi-coudée où l'on resterait pris.
   */
  adoucit() {
    const relief = this.relief;
    const doux = (this.doux = new Float32Array(relief));
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++) {
        const h = relief[j * NX + i];
        if (h < 8 || h > 10.6) {
          continue;
        }

        let s = 0;
        let compte = 0;
        for (let b = max(0, j - 2); b <= min(NZ - 1, j + 2); b++) {
          for (let a = max(0, i - 2); a <= min(NX - 1, i + 2); a++) {
            const v = relief[b * NX + a];
            if (v > 8 && v < 10.6) {
              s += v;
              compte++;
            }
          }
        }

        doux[j * NX + i] = s / compte;
      }
    }

    return doux;
  }

  dessus(x, z, H = this.relief) {
    const i = clamp((x - X0) / PAS, 0, NX - 1.001);
    const j = clamp((z - Z0) / PAS, 0, NZ - 1.001);
    const a = i | 0;
    const b = j | 0;
    const u = i - a;
    const v = j - b;
    const liste = [H[b * NX + a], H[b * NX + a + 1], H[(b + 1) * NX + a], H[(b + 1) * NX + a + 1]];
    const m = max(...liste);
    if (m < 0) {
      return -9;
    }

    const [p, r, s, t] = liste.map((h) => (h < m - 0.5 ? m : h));
    return lerp(lerp(p, r, u), lerp(s, t, u), v);
  }

  /**
   * La planche qui mène de la tête du mur au sommet de la voûte, du côté c (1 : le midi, -1 : le
   * nord, 0 : aucune).
   */
  passe(c, fin = 0.95) {
    this.pl = c ? { c, z1: fin } : null;
    for (const o of this.P || []) {
      this.recit.jette(o);
    }

    this.P = [];
    if (!c) {
      return;
    }

    const a = 2.78;
    const nombre = 2;
    const e = (a - fin) / nombre;
    const t = atan2(this.rampe(fin) - this.rampe(a), a - fin);
    for (let i = 0; i < nombre; i++) {
      const z = a - (i + 0.5) * e;
      this.P.push(
        this.recit
          .chose('claie')
          .oriente(
            RAMPE,
            this.rampe(z) - 0.04,
            c * z,
            new THREE.Quaternion()
              .setFromEuler(new THREE.Euler(c * t, 0, 0))
              .multiply(quat(0, PI / 2, 0)),
            new THREE.Vector3((e + 0.1) / 1.24, 1, 1.05),
          ),
      );
    }
  }

  rampe(z) {
    return lerp(8.56, 9.2, clamp((2.7 - z) / 1.75));
  }

  /**
   * Le sol de là-haut, tel que marche.js le connaît (joueur.niveau). large : on sort de
   * l'échafaudage, sur les murs et la voûte.
   */
  niveau(large = false) {
    const y = this.haut();
    if (!large) {
      return { y, bois: 1, etage: this.k, sol: (x, z, m = 0) => this.tour(x, z, 0, m) };
    }

    const surPl = (x, z, m = 0) =>
      this.pl &&
      abs(x - RAMPE) < 0.36 + m &&
      z * this.pl.c > this.pl.z1 - 0.02 &&
      z * this.pl.c < 2.85;
    return {
      y,
      bois: 1,
      seul: 1,
      large: 1,
      etage: this.k,
      sol: (x, z, m = 0) => {
        if (this.tour(x, z, 0, m) || surPl(x, z, m)) {
          return true;
        }

        if (this.tour(x, z, 0.55)) {
          return this.dessus(x, z) < 9;
        }

        if (x < 43.98) {
          return false;
        }

        const h = this.dessus(x, z);
        return h > 8.3 && h < 10.6;
      },
      h: (x, z) =>
        surPl(x, z, 0.09)
          ? this.rampe(z * this.pl.c)
          : this.tour(x, z, 0, 0.09)
            ? max(y, min(this.dessus(x, z, this.doux || this.adoucit()), y + 0.1))
            : max(
                this.dessus(x, z, this.doux || this.adoucit()),
                this.tour(x, z, 0.55) ? 8.47 : -9,
              ),
    };
  }

  ote() {
    for (const o of [...this.L, ...(this.P || [])]) {
      if (!o.mort) {
        this.recit.jette(o);
      }
    }

    this.L = [];
    this.P = [];
  }
}
/**
 * Un échafaudage tout droit, devant un seul pan de mur (pans.js). q : son bout d'échafaudage ;
 * sol(k) : la hauteur de l'étage k ; up : où est la potence ; acces : là où commencent les
 * échelles, quand c'est trop haut pour une seule.
 */
export class Passerelle {
  constructor(recit, { q, sol }, { up = 0, acces = null }) {
    this.recit = recit;
    this.q = q;
    this.niv = sol;
    this.s = up < 0 ? 1 : -1;
    this.acces = acces;
    this.k = 0;
    this.L = [];
    this.ue = this.s * (q.L / 2 - 0.42);
    this.dir = [sin(q.a), cos(q.a)];
  }

  haut(k = this.k) {
    return this.niv(k) + PLUS;
  }

  tour(x, z, j = 0, m = 0) {
    const q = this.q;
    const dx = x - q.x;
    const dz = z - q.z;
    const cosinus = cos(q.a);
    const sinus = sin(q.a);
    const u = cosinus * dx - sinus * dz;
    const r = sinus * dx + cosinus * dz;
    return abs(u) < q.L / 2 + 0.05 + m && r > 0.02 - m - j && r < BORD + m;
  }

  sol(x, z) {
    return this.recit.monde.habitants.ground(x, z);
  }

  /** L'échelle : sa hauteur, son pied, et là où l'on arrive. */
  get monte() {
    return this.acces ? this.acces[2] : this.haut() - this.sol(...this.tete) + 1;
  }

  get tete() {
    const p = en(
      this.q,
      this.acces ? this.acces[0] : this.ue,
      this.acces ? this.acces[1] : BORD + 0.05,
      0,
    );
    return [p[0], p[2]];
  }

  bas() {
    const [x, z] = this.tete;
    const d = 0.224 * (this.acces ? this.monte : this.haut() - this.sol(x, z));
    return [x + this.dir[0] * d, z + this.dir[1] * d];
  }

  get arrivee() {
    const p = en(this.q, this.ue, 0.72, 0);
    return [p[0], p[2]];
  }

  chemin(x, z, X, Z) {
    return [[X, Z]];
  }

  dresse(k) {
    if (k === this.k && this.L.length) {
      return;
    }

    const recit = this.recit;
    this.ote();
    this.k = k;
    if (!k) {
      return;
    }

    const t = atan2(-this.dir[0], -this.dir[1]);
    const met = (x, y, z, l) =>
      this.L.push(
        recit
          .suit(new Chose(recit.monde, ladderGeo(l / cos(0.22), 0.46).geo))
          .oriente(x, y, z, quat(0.22, t, 0)),
      );
    const [x, z] = this.bas();
    met(x, this.sol(x, z) - 0.04, z, this.monte);
    if (!this.acces) {
      return;
    }

    const p = en(this.q, this.ue, BORD + 0.05 + 0.224 * 2.6, this.haut() - 2.6);
    met(...p, 3.6); /* la dernière, celle par où l'on arrive */
  }

  niveau() {
    const y = this.haut();
    return { y, bois: 1, etage: this.k, sol: (x, z, m = 0) => this.tour(x, z, 0, m) };
  }

  ote() {
    for (const o of this.L) {
      if (!o.mort) {
        this.recit.jette(o);
      }
    }

    this.L = [];
  }
}
const X0 = 42.4;
const Z0 = -4.65;
const PAS = 0.15;
const NX = 37;
const NZ = 63;
const RAMPE = 44.32;
