import * as THREE from 'three';
import { M as T, W, R2 } from '../arch/cathedral.js';
import { YARD } from '../world/site.js';
import { GND, riverZ, riverW } from '../world/terrain.js';
import { solve, legs, epaule, poignet, BRAS, CLIPS } from '../world/gestes.js';
import { PART, POING, tMoi } from '../world/people.js';
import { clamp, damp, lerp } from '../core/util.js';
import { calme } from '../ui/dom.js';
const { PI, sin, cos, abs, min, max, hypot, floor, ceil, round, atan2, tan, sqrt } = Math;
const TAU = 2 * PI;

// Marcher sur le chantier : les commandes (doigt, souris, clavier), les obstacles pris dans les
// vraies pierres,
// le chemin jusqu'à l'endroit touché, et le corps du joueur (mains, manches, ombre).
const PAS = 0.2;
const X0 = -92;
const Z0 = -46;
const NX = 800;
const NZ = 520;
const liste = [-0.3, 0.1, 0.5, 1, 1.5];
const RAY = 0.34;
export const OEIL = 1.64;
/**
 * De combien l'épaule s'avance pour atteindre une prise, puis de combien on se penche si cela ne
 * suffit pas (m).
 */
const TEND = 0.42;
const PENCHE = 0.42;
const DISQUE = (r) => {
  const liste2 = [];
  const nombre = ceil(r / PAS);
  for (let j = -nombre; j <= nombre; j++) {
    for (let i = -nombre; i <= nombre; i++) {
      if (hypot(i, j) * PAS <= r + 0.03) {
        liste2.push([i, j]);
      }
    }
  }

  return liste2;
};

const D0 = DISQUE(RAY);
const SOLIDE = {
  banc: [0.95, 0, 0.22],
  pignon: [0, 5.3, 0.55],
  pile: 0.95,
  eboulis: [7.6, 0, 4.4],
  pierreV: 0.42,
  auge: 0.5,
  block: 0.42,
  trough: 0.5,
  enclume: 0.3,
  bille: 0.4,
  grume: 0.5,
  etabli: 0.6,
  treteau: 0.55,
  tabouret: 0.16,
  brouette: [0.8, 0, 0.26],
  cart: 1.35,
  barrel: 0.34,
  selle: 0.42,
  chene0: [0, 2.6, 0.36],
  chene1: [0, 2.4, 0.3],
  chene2: [0, 2.3, 0.34],
  roueS: [1.8, 0, 0.95],
  semelle: [0.6, 0, 0.2],
  estrade: [1.4, 0, 0.42],
  lutrin: 0.34,
  caisseV: 0.5,
  tableau: [0.95, 0, 0.16],
};
/** Écart d'angle ramené entre -π et π. */
export const ecart = (a, b) => {
  let d = (b - a) % TAU;
  if (d > PI) {
    d -= TAU;
  }

  if (d < -PI) {
    d += TAU;
  }

  return d;
};

/** Segments où des plans horizontaux coupent un maillage (repère de la pièce). */
function coupes(geo, y0, seuil = 2) {
  const array = geo.attributes.position.array;
  const O = geo.attributes.aOrder?.array;
  const I = geo.index.array;
  const nombre = min(geo.drawRange.count, I.length);
  const s = liste.map(() => []);
  const lo = y0 + liste[0];
  const hi = y0 + liste[4];
  const boundingBox = geo.boundingBox;
  if (boundingBox && (boundingBox.max.y < lo || boundingBox.min.y > hi)) {
    return s;
  }

  const lim = seuil * 65535;
  for (let i = 0; i < nombre; i += 3) {
    const a = I[i] * 3;
    const b = I[i + 1] * 3;
    const c = I[i + 2] * 3;
    const ya = array[a + 1];
    const yb = array[b + 1];
    const yc = array[c + 1];
    const mn = min(ya, yb, yc);
    const mx = max(ya, yb, yc);
    if (mx < lo || mn > hi || mx - mn < 0.02) {
      continue;
    }

    if (O && O[I[i]] > lim) {
      continue;
    }

    for (let k = 0; k < 5; k++) {
      const y = y0 + liste[k];
      if (y < mn || y > mx) {
        continue;
      }

      const L = s[k];
      let compte = 0;
      let x0 = 0;
      let z0 = 0;
      for (const [u, v, yu, yv] of [[a, b, ya, yb], [b, c, yb, yc], [c, a, yc, ya]]) {
        if (yu < y === yv < y) {
          continue;
        }

        const t = (y - yu) / (yv - yu);
        const x = array[u] + (array[v] - array[u]) * t;
        const z = array[u + 2] + (array[v + 2] - array[u + 2]) * t;
        if (compte++) {
          L.push(x0, z0, x, z);
          break;
        }

        x0 = x;
        z0 = z;
      }
    }
  }

  return s;
}

const PX = [1, -1, 0, 0, 1, 1, -1, -1];
const PY = [0, 0, 1, -1, 1, -1, 1, -1]; /* les huit cases voisines */
export class Marche {
  constructor(jeu) {
    this.jeu = jeu;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.cap = 0;
    this.inclinaison = 0;
    this.vitesse = [0, 0];
    this.touches = new Set();
    this.phasePas = 0;
    this.mu = 0;
    this.manche = null;
    this.doigts = new Map();
    this.libreA = true;
    this.pen = [0, 0, 0];
    this.cache = new Map();
    this.boites = [];
    this.grille = new Uint8Array(NX * NZ);
    this.porte = null;
    this.f = { x: 0, y: 0, z: 0, half: 17 };
    this.chem = null;
    this.tete = null;
    this.fixe = null;
    this.actif = false;
    this.inc = 0;
    this.pas = 0;
    this.signature = -1;
    this.tg = 9;
    this.tampon = new Float32Array(180);
    this.half = new Uint16Array(180);
    this.texture = new THREE.DataTexture(this.half, 45, 1, THREE.RGBAFormat, THREE.HalfFloatType);
    this.clavier();
  }

  get monde() {
    return this.jeu.monde;
  }

  get D() {
    return this.jeu.monde.plan.D;
  }

  // ── Obstacles ──────────────────────────────────────────────────────────────
  tranche(geo, dy, prog) {
    const fini = prog >= 1;
    const cle = geo.uuid + '|' + dy.toFixed(2);
    let c = fini && this.cache.get(cle);
    if (!c) {
      c = coupes(geo, dy, fini ? 2 : prog);
      if (fini) {
        this.cache.set(cle, c);
      }
    }

    return c;
  }

  /** Relève les obstacles autour du sol du chantier. */
  releve(base = this.niveau?.y ?? 0) {
    const monde = this.monde;
    const g = this.grille;
    g.fill(0);
    const mettre = (S, x, z, angle) => {
      const cosinus = cos(angle);
      const sinus = sin(angle);
      for (let k = 0; k < 5; k++) {
        const L = S[k];
        const bit = 1 << k;
        for (let i = 0; i < L.length; i += 4) {
          const ax = cosinus * L[i] + sinus * L[i + 1] + x;
          const az = -sinus * L[i] + cosinus * L[i + 1] + z;
          const bx = cosinus * L[i + 2] + sinus * L[i + 3] + x;
          const bz = -sinus * L[i + 2] + cosinus * L[i + 3] + z;
          const nombre = max(1, ceil(hypot(bx - ax, bz - az) / PAS));
          for (let q = 0; q <= nombre; q++) {
            this.disque(lerp(ax, bx, q / nombre), lerp(az, bz, q / nombre), D0, bit);
          }
        }
      }
    };

    for (const item of monde.batiment.items) {
      if (
        item.prog <= 0.01 ||
        item.cache ||
        item.p.mat === 'glass' ||
        item.p.found ||
        item.p.enfoui ||
        item.p.flat
      ) {
        continue;
      }

      if (
        /Lead|Frame|couronne|beffroi|RoofF|RoofL|Vault|quadV|highV|hemiV|marches/.test(item.p.key)
      ) {
        continue;
      }

      const w = item.m.ws;
      if (w.center.y - w.radius > base + 2 || w.center.y + w.radius < base - 0.4) {
        continue;
      }

      mettre(
        this.tranche(
          item.part.loc ? item.part.geo : item.part.coarse || item.part.geo,
          base - item.p.y,
          item.prog,
        ),
        item.p.x,
        item.p.z,
        item.p.ang,
      );
    }

    if (base < 1) {
      const yard = monde.yard;
      for (const maillage of [
        yard.old.est.a,
        yard.old.ouest.a,
        yard.wall,
        yard.clos,
        yard.closP,
        yard.maison.m,
        ...yard.maison.p,
        yard.echoppe,
      ]) {
        if (maillage.visible) {
          const elements = maillage.matrixWorld.elements;
          mettre(
            this.tranche(maillage.geometry, 0, elements[1]),
            elements[12],
            elements[14],
            atan2(elements[8], elements[0]),
          );
        }
      }

      const R = {
        block: 0.5,
        drum: 0.6,
        vou: 0.35,
        beam: [3, 0.2],
        log: [3.4, 0.25],
        plank: [2.2, 0.16],
        barrel: 0.32,
        basket: 0.24,
        trough: [0.65, 0.32],
        barrow: 0.45,
        sled: 0.7,
        banker: 0.45,
        trestle: [2.9, 0.5],
        sawpit: [2.6, 0.8],
        grind: 0.45,
        pig: 0.3,
        hay: 1.3,
        cross: 1.2,
        tun: 0.9,
        rub: 1.7,
        sand: 1.9,
        lime: 1.2,
      }; // mobilier de la cour
      for (const cle in R) {
        const q = yard.p[cle];
        const array = q.m.instanceMatrix.array;
        const r = R[cle];
        for (let i = 0; i < q.n; i++) {
          const o = i * 16;
          const x = array[o + 12];
          const y = array[o + 13];
          const z = array[o + 14];
          if (y > GND + 1.2) {
            continue;
          }

          if (typeof r === 'number') {
            this.disque(x, z, DISQUE(r + RAY * 0.7), 6);
          } else {
            const nombre = ceil(r[0] / 0.3);
            const dx = array[o];
            const dz = array[o + 2];
            const distance = hypot(dx, dz) || 1;
            const D = (this.dq ||= {});
            const d = (D[r[1]] ||= DISQUE(r[1] + RAY * 0.7));
            for (let s = -nombre; s <= nombre; s++) {
              this.disque(
                x + ((dx / distance) * r[0] * s) / nombre,
                z + ((dz / distance) * r[0] * s) / nombre,
                d,
                6,
              );
            }
          }
        }
      }

      {
        const mounds = monde.fouilles.mounds;
        const array = mounds.m.instanceMatrix.array;
        for (let i = 0; i < mounds.n; i++) {
          const o = i * 16;
          const r = hypot(array[o], array[o + 2]) * 2.5;
          if (r > 0.6) {
            this.disque(array[o + 12], array[o + 14], DISQUE(r), 14);
          }
        }
      }

      for (const o of this.jeu.recit?.choses || []) {
        if (o.murs && !o.mort) {
          mettre(this.tranche(o.m.geometry, 0, 1), o.x, o.z, o.a);
        }

        const r = SOLIDE[o.type] ?? (o.d ? max(o.d[0], o.d[2]) * 0.8 : 0);
        if (!r || o.mort || o.tenu || o.y > (base > -0.2 && base < 0.5 ? 0.5 : GND + 0.5)) {
          continue;
        }

        if (typeof r === 'number') {
          this.disque(o.x, o.z, DISQUE(r + RAY * 0.6), 6);
        } else {
          const h = r[0] || r[1];
          const dx = r[0] ? cos(o.a) : sin(o.a);
          const dz = r[0] ? -sin(o.a) : cos(o.a);
          const d = DISQUE(r[2] + RAY * 0.6);
          for (let s = -h; s <= h + 0.01; s += h / ceil(h / 0.3)) {
            this.disque(o.x + dx * s, o.z + dz * s, d, 6);
          }
        }
      }

      for (const q of monde.echafaudages.cols.values()) {
        if (q.h > 0.05 && q.y0 < 0.5) {
          const cosinus = cos(q.a);
          const sinus = sin(q.a);
          const d = (this.dp ||= DISQUE(0.12 + RAY));
          for (let u = 0; u <= q.n; u++) {
            const lx = -q.L / 2 + (q.L * u) / max(1, q.n);
            this.disque(
              q.x + cosinus * lx + sinus * 1.28,
              q.z - sinus * lx + cosinus * 1.28,
              d,
              30,
            );
          }
        }
      }
    }

    this.boites = this.monde.town.placed.map((element) => ({
      x: element.x,
      z: element.z,
      w: element.w / 2 + RAY,
      d: element.d / 2 + RAY,
      c: element.ux,
      s: element.uz,
    }));
    for (const k of ['traits', 'hotel', 'etable', 'chaux', 'puits']) {
      if (k === 'puits' || this.ouvert(k)) {
        const y = YARD[k];
        this.boites.push({
          x: y.x,
          z: y.z,
          w: y.w / 2 + 0.25,
          d: y.d / 2 + 0.25,
          c: cos(y.a),
          s: -sin(y.a),
        });
      }
    }

    this.memo = null;
    this.inc++;
  }

  /**
   * fn, comme si l'on était resté en bas : le chemin de ceux qui marchent par terre pendant que le
   * joueur est sur un plancher.
   */
  auSol(action) {
    if (!this.niveau || !this.gSol) {
      return action();
    }

    const { niveau: niv, grille: g } = this;
    this.niveau = null;
    this.grille = this.gSol;
    try {
      return action();
    } finally {
      this.niveau = niv;
      this.grille = g;
    }
  }

  /** Monte sur un plancher, ou en redescend (rien) : la grille d'en bas est gardée. */
  change(niv) {
    if (niv && !this.niveau) {
      this.releve();
      this.gSol = this.grille.slice();
    }

    this.niveau = niv;
    if (!niv) {
      this.gSol = null;
    }

    this.releve();
    this.signature = -1;
  }

  disque(x, z, D, bit) {
    const u = round((x - X0) / PAS);
    const v = round((z - Z0) / PAS);
    const g = this.grille;
    for (const [di, dj] of D) {
      const I = u + di;
      const J = v + dj;
      if (I >= 0 && J >= 0 && I < NX && J < NZ) {
        g[J * NX + I] |= bit;
      }
    }
  }

  ouvert(s) {
    return !!this.monde.ctx?.has?.[s];
  }

  /**
   * Hauteur du pied. relief : (x, z) → ce qu'une chose couchée au sol y ajoute (la roue de pierre).
   */
  hauteur(x, z) {
    return this.niveau
      ? (this.niveau.h?.(x, z) ?? this.niveau.y)
      : this.monde.habitants.ground(x, z) + (this.relief?.(x, z) || 0);
  }

  libre(x, z, y, marge = 0) {
    /*
     * marge : sur un plancher, le pied va un peu plus près du bord que les chemins qu'on trace ;
     * sinon un chemin qui rase le bord s'y accroche
     */
    const niv = this.niveau;
    if (niv && !niv.sol(x, z, marge)) {
      return false;
    }

    if (niv?.seul) {
      return true;
    } // là-haut, sur les murs : le relief dit tout

    const u = round((x - X0) / PAS);
    const v = round((z - Z0) / PAS);
    if (u >= 0 && v >= 0 && u < NX && v < NZ) {
      const b = this.grille[v * NX + u];
      if (b) {
        const r = niv ? 0 : y;
        for (let k = 0; k < 5; k++) {
          if (b & (1 << k)) {
            const q = liste[k] - r;
            if (q > 0.3 && q < 1.85) {
              return false;
            }
          }
        }
      }
    }

    if (!niv) {
      if (this.monde.fouilles.terre?.mur(x, z) || this.monde.fouilles.comble?.(x, z) < 0.26) {
        return false;
      }

      for (const rampe of this.monde.habitants.rampes) {
        if (
          x > rampe.x0 - 0.1 &&
          x < rampe.x1 - 0.12 &&
          (abs(z - rampe.z0) < 0.3 || abs(z - rampe.z1) < 0.3) &&
          ((rampe.y1 - rampe.y0) * (x - rampe.x0)) / (rampe.x1 - rampe.x0) > 0.1
        ) {
          return false;
        }
      }

      const t = this.monde.fouilles;
      if (t.mesh.visible && x > -80 && x < 52) {
        const d = t.dist(x, z);
        if (d > -0.42 && d < 0.26 && t.creux(x) > 0.28) {
          return false;
        }
      }

      if (hypot(x + 10, z) > 190 || abs(z - riverZ(x)) < riverW(x) + 1.5) {
        return false;
      }

      for (const boite of this.boites) {
        const dx = x - boite.x;
        const dz = z - boite.z;
        if (abs(dx) > 14 || abs(dz) > 14) {
          continue;
        }

        if (
          abs(dx * boite.c + dz * boite.s) < boite.w &&
          abs(-dx * boite.s + dz * boite.c) < boite.d
        ) {
          return false;
        }
      }
    }

    return true;
  }

  /** Place libre la plus proche de l'endroit voulu. */
  abord(x, z, r0 = 0, r1 = 6) {
    for (let rayon = r0; rayon < r1; rayon += 0.3) {
      for (let i = 0; i < (rayon ? 24 : 1); i++) {
        const angle = (i / 24) * TAU;
        const X = x + cos(angle) * rayon;
        const Z = z + sin(angle) * rayon;
        if (this.libre(X, Z, this.hauteur(X, Z))) {
          return [X, Z];
        }
      }
    }

    return null;
  }

  // ── Chemins ────────────────────────────────────────────────────────────────
  /** Passage libre en ligne droite ? */
  droit(ax, az, bx, bz) {
    const nombre = ceil(hypot(bx - ax, bz - az) / 0.09); // pas plus large que le pied, sinon on saute le coin d'une paroi
    let y0 = this.hauteur(ax, az);
    for (let i = 1; i <= nombre; i++) {
      const x = lerp(ax, bx, i / nombre);
      const z = lerp(az, bz, i / nombre);
      const y = this.hauteur(x, z);
      if (abs(y - y0) > 0.24 || !this.libre(x, z, y)) {
        return false;
      }

      y0 = y;
    }

    return true;
  }

  /** On est dans un recoin plus étroit que la grille des chemins (entre l'auge et le sable), ou sur le talus de la fouille : on tâtonne par petits pas jusqu'à un endroit
   *  bon(x, z). Renvoie les points, ou null. */
  recoin(ax, az, bon) {
    const C = 0.13;
    const table = new Map([['0,0', null]]);
    const F = [[0, 0]];
    for (let k = 0; k < F.length && k < 2600; k++) {
      const [i, j] = F[k];
      const x = ax + i * C;
      const z = az + j * C;
      if (k && bon(x, z)) {
        const liste2 = [];
        let q = i + ',' + j;
        while (q && q !== '0,0') {
          const [a, b] = q.split(',').map(Number);
          liste2.push([ax + a * C, az + b * C]);
          q = table.get(q);
        }

        liste2.reverse();
        const liste3 = [];
        let c = [ax, az];
        for (let nombre = 0; nombre < liste2.length;) {
          let m = liste2.length - 1;
          while (m > nombre && !this.droit(c[0], c[1], liste2[m][0], liste2[m][1])) {
            m--;
          }

          liste3.push(liste2[m]);
          c = liste2[m];
          nombre = m + 1;
        }

        return liste3;
      }

      const y = this.hauteur(x, z);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const I = i + di;
        const J = j + dj;
        const c = I + ',' + J;
        if (table.has(c) || abs(I) > 30 || abs(J) > 30) {
          continue;
        }

        const X = ax + I * C;
        const Z = az + J * C;
        const h = this.hauteur(X, Z);
        if (abs(h - y) > 0.32 || !this.libre(X, Z, h)) {
          continue;
        }

        table.set(c, i + ',' + j);
        F.push([I, J]);
      }
    }

    return null;
  }

  /**
   * Plus court chemin sur une grille de 40 cm, puis lissé. Renvoie une liste de points, ou null.
   */
  chemin(ax, az, bx, bz, sortie = 0) {
    if (!this.libre(ax, az, this.hauteur(ax, az))) {
      const q = this.abord(ax, az, 0.3, 3.4);
      const L = q && this.chemin(q[0], q[1], bx, bz);
      if (L) {
        return [q, ...L];
      }
    } /* pris dans un obstacle apparu sous nos pieds : on en sort d'abord */

    if (this.droit(ax, az, bx, bz)) {
      return [[bx, bz]];
    }

    const b = this.abord(bx, bz);
    if (!b) {
      return null;
    }

    [bx, bz] = b;
    if (this.droit(ax, az, bx, bz)) {
      return [[bx, bz]];
    }

    const C = 0.4;
    const w = 480;
    const h = 300;
    const ox = min(ax, bx) - 40;
    const oz = min(az, bz) - 40;
    const nombre = w * h;
    const cle = (x, z) => {
      const i = round((x - ox) / C);
      const j = round((z - oz) / C);
      return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i;
    };

    const s = cle(ax, az);
    let t = cle(bx, bz);
    let bout = 0;
    if (s < 0 || t < 0) {
      return null;
    }

    const cout = new Float32Array(nombre).fill(1e9);
    const venu = new Int32Array(nombre).fill(-1);
    const etat = new Uint8Array(nombre);
    const liste2 = [];
    const est = (i) => {
      const dx = abs((i % w) - tx);
      const dy = abs(((i / w) | 0) - ty);
      return dx + dy - 0.586 * min(dx, dy);
    };

    let tx = t % w;
    let ty = (t / w) | 0;
    const nombres = new Float32Array(nombre);
    const ok = (i) => {
      if (!etat[i]) {
        const x = ox + (i % w) * C;
        const z = oz + ((i / w) | 0) * C;
        const y = this.hauteur(x, z);
        nombres[i] = y;
        etat[i] = this.libre(x, z, y) ? 1 : 2;
      }

      return etat[i] === 1;
    };

    const monte = (i) => {
      const e = liste2[i];
      while (i) {
        const p = (i - 1) >> 1;
        if (liste2[p][0] <= e[0]) {
          break;
        }

        liste2[i] = liste2[p];
        i = p;
      }

      liste2[i] = e;
    };

    const tire = () => {
      const r = liste2[0];
      const e = liste2.pop();
      if (liste2.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= liste2.length) {
            break;
          }

          if (c + 1 < liste2.length && liste2[c + 1][0] < liste2[c][0]) {
            c++;
          }

          if (liste2[c][0] >= e[0]) {
            break;
          }

          liste2[i] = liste2[c];
          i = c;
        }

        liste2[i] = e;
      }

      return r;
    };

    const cen = (i) => [ox + (i % w) * C, oz + ((i / w) | 0) * C];
    const liste3 = [];
    const passe = (i, n) => {
      const [x, z] = cen(i);
      const [X, Z] = cen(n);
      const raide = abs(nombres[i] - nombres[n]) > 0.2;
      let y0 = nombres[i];
      for (const k of [1 / 3, 2 / 3]) {
        const u = lerp(x, X, k);
        const v = lerp(z, Z, k);
        const y = raide ? this.hauteur(u, v) : lerp(nombres[i], nombres[n], k);
        if (abs(y - y0) > 0.3 || !this.libre(u, v, y)) {
          return false;
        }

        y0 = y;
      }

      return abs(nombres[n] - y0) <= 0.3;
    };

    {
      let d = 1e9;
      let T = t;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const n = T + j * w + i;
          if (n < 0 || n >= nombre || !ok(n)) {
            continue;
          }

          const [x, z] = cen(n);
          const distance = hypot(x - bx, z - bz);
          if (distance < d && this.droit(x, z, bx, bz)) {
            d = distance;
            t = n;
            bout = 1;
          }
        }
      }

      tx = t % w;
      ty = (t / w) | 0;
    } // la dernière case d'où l'on touche au but tout droit

    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const n = s + j * w + i;
        if (n >= 0 && n < nombre && ok(n) && this.droit(ax, az, ...cen(n))) {
          liste3.push(n);
        }
      }
    }

    if (!liste3.length && !sortie) {
      const Q = this.recoin(ax, az, (x, z) => {
        const n = cle(x, z);
        if (n < 0 || !ok(n) || !this.droit(x, z, ...cen(n))) {
          return false;
        }

        for (const d of [1, -1, w, -w]) {
          if (
            n + d >= 0 &&
            n + d < nombre &&
            ok(n + d) &&
            abs(nombres[n + d] - nombres[n]) < 0.72 &&
            passe(n, n + d)
          ) {
            return true;
          }
        }

        return false;
      });
      if (Q) {
        const e = Q[Q.length - 1];
        const L = this.chemin(e[0], e[1], bx, bz, 1);
        return L && [...Q, ...L];
      }
    }

    if (!liste3.length) {
      ok(s);
      etat[s] = 1;
      liste3.push(s);
    }

    for (const n of liste3) {
      const [x, z] = cen(n);
      cout[n] = hypot(x - ax, z - az) / C;
      liste2.push([cout[n] + est(n), n]);
      monte(liste2.length - 1);
    }

    let compte = 0;
    let best = liste3[0];
    let bd = est(liste3[0]);
    const dep = new Set(liste3);
    const fermee = (n) => !ok(n) && etat[n] !== 3; // case fermée au passage
    while (liste2.length && compte++ < 60000) {
      const [, i] = tire();
      if (etat[i] === 3) {
        continue;
      }

      if (venu[i] >= 0 && !passe(venu[i], i)) {
        /* on ne vérifie le pas qu'au moment de s'en servir ; s'il ne passe pas, on y vient peut-être d'une autre case déjà vue */ cout[
          i
        ] = 1e9;
        venu[i] = -1;
        const x = i % w;
        const y = (i / w) | 0;
        for (let q = 0; q < 8; q++) {
          const X = x + PX[q];
          const Y = y + PY[q];
          const n = Y * w + X;
          if (X < 0 || Y < 0 || X >= w || Y >= h || etat[n] !== 3) {
            continue;
          }

          const c = cout[n] + (q > 3 ? 1.414 : 1);
          if (
            c < cout[i] &&
            abs(nombres[n] - nombres[i]) <= 0.72 &&
            !(q > 3 && (fermee(y * w + X) || fermee(Y * w + x))) &&
            passe(n, i)
          ) {
            cout[i] = c;
            venu[i] = n;
          }
        }

        if (venu[i] >= 0) {
          liste2.push([cout[i] + est(i), i]);
          monte(liste2.length - 1);
        }

        continue;
      }

      if (i === t) {
        best = t;
        break;
      }

      const e = est(i);
      if (e < bd) {
        bd = e;
        best = i;
      }

      const x = i % w;
      const y = (i / w) | 0;
      etat[i] = 3;
      for (let q = 0; q < 8; q++) {
        const dx = PX[q];
        const dy = PY[q];
        const X = x + dx;
        const Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) {
          continue;
        }

        const n = Y * w + X;
        if (etat[n] === 3 || !ok(n) || abs(nombres[n] - nombres[i]) > 0.72) {
          continue;
        } // une pente se monte ; une marche trop haute, non : passe() regarde entre les deux

        if (q > 3 && (fermee(y * w + X) || fermee(Y * w + x))) {
          continue;
        }

        const c = cout[i] + (q > 3 ? 1.414 : 1);
        if (c < cout[n]) {
          cout[n] = c;
          venu[n] = i;
          liste2.push([c + est(n), n]);
          monte(liste2.length - 1);
        }
      }
    }

    if (dep.has(best) && best !== t) {
      return null;
    }

    let liste4 = [];
    for (let i = best; i >= 0; i = venu[i]) {
      liste4.push([ox + (i % w) * C, oz + ((i / w) | 0) * C]);
    }

    liste4.reverse();
    if (best === t) {
      if (bout) {
        liste4.push([bx, bz]);
      } else {
        liste4[liste4.length - 1] = [bx, bz];
      }
    }

    const o = [];
    let c = [ax, az];
    let i = 0;
    while (i < liste4.length - 1) {
      let k = min(liste4.length - 1, i + 40);
      while (k > i + 1 && !this.droit(c[0], c[1], liste4[k][0], liste4[k][1])) {
        k -= max(1, (k - i) >> 2);
      }

      if (!i && c !== liste4[0] && !this.droit(c[0], c[1], liste4[k][0], liste4[k][1])) {
        o.push((c = liste4[0]));
        continue;
      } // du bord d'une planche, on rejoint d'abord la première case : tout droit, on buterait

      o.push(liste4[k]);
      c = liste4[k];
      i = k;
    }

    return o.length ? o : [liste4[liste4.length - 1]];
  }

  /** Se rend à un endroit ; rayon : s'arrêter à cette distance ; fin : appelé à l'arrivée. */
  vers(x, z, { r: rayon = 0, fin = null, vue = null } = {}) {
    const distance = hypot(x - this.x, z - this.z);
    if (rayon && distance <= rayon + 0.25) {
      this.chem = null;
      fin?.();
      return true;
    }

    let L = null;
    if (rayon) {
      for (const q of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, PI]) {
        const angle = atan2(this.x - x, this.z - z) + q;
        const X = x + sin(angle) * rayon;
        const Z = z + cos(angle) * rayon;
        if (
          this.libre(X, Z, this.hauteur(X, Z)) &&
          abs(this.hauteur(X, Z) - this.hauteur(x, z)) < 1.2
        ) {
          L = this.chemin(this.x, this.z, X, Z);
          if (L) {
            break;
          }
        }
      }
    }

    L ||= this.chemin(this.x, this.z, x, z);
    if (!L) {
      return false;
    }

    let s = 0;
    let c = [this.x, this.z];
    for (const p of L) {
      s += hypot(p[0] - c[0], p[1] - c[1]);
      c = p;
    }

    this.chem = { L, i: 0, fin, vue, long: s, bloc: 0, t: 0, cible: rayon ? [x, z, rayon] : null };
    return true;
  }

  arrete() {
    this.chem = null;
    this.vitesse = [0, 0];
  }

  // ── Placer, orienter ───────────────────────────────────────────────────────
  /** Pose le joueur quelque part, tourné vers un point (ou un angle). */
  pose(x, z, vers, niv = null) {
    this.niveau = niv;
    this.releve();
    const p = this.abord(x, z) || [x, z];
    this.x = p[0];
    this.z = p[1];
    this.y = this.hauteur(this.x, this.z);
    this.arrete();
    this.fixe = null;
    this.siege = null;
    this.tete = null;
    if (Array.isArray(vers)) {
      this.cap = atan2(-(vers[0] - this.x), -(vers[1] - this.z));
      this.inclinaison = 0;
    } else if (vers != null) {
      this.cap = vers;
    }

    this.signature = -1;
  }

  /** Tourne doucement le regard vers un point ; s : durée pendant laquelle on le garde. */
  regarde(x, y, z, s = 1.2, vite = 4.2) {
    this.tete = { x, y, z, s, vite, t: 0 };
  }

  get oeil() {
    return [this.x, this.y + OEIL, this.z];
  }

  /** Vers où regarde le joueur (unitaire). */
  get dir() {
    const cosinus = cos(this.inclinaison);
    return [-sin(this.cap) * cosinus, sin(this.inclinaison), -cos(this.cap) * cosinus];
  }

  // ── Commandes ──────────────────────────────────────────────────────────────
  clavier() {
    addEventListener('keydown', (evenement) => {
      if (
        !this.actif ||
        evenement.target.closest?.('input,textarea,select') ||
        evenement.ctrlKey ||
        evenement.metaKey ||
        evenement.altKey
      ) {
        return;
      }

      this.touches.add(evenement.code);
      if (/^Arrow/.test(evenement.code)) {
        evenement.preventDefault();
      }

      if (/^(KeyW|KeyA|KeyS|KeyD|KeyZ|KeyQ|Arrow)/.test(evenement.code)) {
        this.chem = null;
        this.jeu.ui?.aide?.('marche');
      }
    });
    addEventListener('keyup', (evenement) => {
      this.touches.delete(evenement.code);
      if (/^(Meta|Control|Alt)/.test(evenement.code)) {
        this.touches.clear();
      } // tant qu'une de ces touches est tenue, le relâchement des autres n'arrive pas toujours
    });
    addEventListener('blur', () => this.relache());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.relache();
      }
    });
  }

  /**
   * Lève tous les doigts et toutes les touches : quand on quitte la page ou qu'on change de toile,
   * leur relâchement ne nous parvient plus.
   */
  relache() {
    this.touches.clear();
    this.doigts.clear();
    this.manche = null;
    this.jeu.ui?.manette?.(null);
    this.jeu.recit?.presse?.(false);
  }

  tourne(dx, dy, k) {
    if (this.fixe) {
      this.fixe.main = 1.4;
    }

    this.cap += dx * k;
    this.cap = ecart(0, this.cap);
    this.inclinaison = clamp(this.inclinaison + dy * k * 0.92, -1.25, 1.3);
    if (this.tete) {
      this.tete = null;
    }

    this.jeu.ui?.aide?.('regard', hypot(dx, dy) * k);
  }

  /** Branche les doigts et la souris sur la toile. À refaire quand la toile change. */
  ecoute(toile) {
    const pts = this.doigts;
    const on = () => this.actif && !this.fixe?.gele;
    this.toile = toile;
    this.relache();
    toile.addEventListener('pointerdown', (evenement) => {
      if (!this.actif) {
        return;
      }

      if (evenement.pointerType === 'mouse' && evenement.button !== 0) {
        return;
      }

      const w = innerWidth;
      const h = innerHeight;
      const m = evenement.pointerType !== 'mouse';
      const gauche =
        m && evenement.clientX < w * 0.46 && evenement.clientY > h * 0.42 && !this.manche;
      pts.set(evenement.pointerId, {
        x: evenement.clientX,
        y: evenement.clientY,
        x0: evenement.clientX,
        y0: evenement.clientY,
        t: performance.now(),
        gauche,
        d: 0,
      });
      try {
        toile.setPointerCapture?.(evenement.pointerId);
      } catch {}

      this.jeu.recit?.appui?.(evenement.clientX, evenement.clientY, true);
    });
    toile.addEventListener('pointermove', (evenement) => {
      if (!this.actif) {
        return;
      }

      if (document.pointerLockElement === toile) {
        const geste = this.jeu.recit?.geste;
        if (geste?.souris) {
          geste.souris(evenement.movementX, evenement.movementY);
          return;
        }

        if (on()) {
          this.tourne(-evenement.movementX, -evenement.movementY, 0.0021);
        }

        return;
      }

      const p = pts.get(evenement.pointerId);
      if (!p) {
        return;
      }

      const dx = evenement.clientX - p.x;
      const dy = evenement.clientY - p.y;
      p.d = max(p.d, hypot(evenement.clientX - p.x0, evenement.clientY - p.y0));
      p.x = evenement.clientX;
      p.y = evenement.clientY;
      if (this.jeu.recit?.glisse?.(dx, dy, p)) {
        return;
      }

      if (!on()) {
        return;
      }

      if (p.gauche && !p.stick && p.d > 12) {
        p.stick = true;
        this.manche = { id: evenement.pointerId, x0: p.x0, y0: p.y0, x: 0, y: 0 };
        this.chem = null;
        this.jeu.ui?.manette?.(p.x0, p.y0);
        this.jeu.ui?.aide?.('marche');
      }

      if (p.stick) {
        const R = 56;
        let x = (p.x - this.manche.x0) / R;
        let y = (p.y - this.manche.y0) / R;
        let distance = hypot(x, y);
        if (distance > 1) {
          x /= distance;
          y /= distance;
        }

        this.manche.x = x;
        this.manche.y = y;
        this.jeu.ui?.manette?.(this.manche.x0, this.manche.y0, x * R, y * R);
        return;
      }

      if (p.d > 7) {
        this.tourne(
          dx,
          dy,
          evenement.pointerType === 'mouse' ? 0.0042 : 0.0056 * clamp(420 / innerWidth, 0.55, 1.1),
        );
      }
    });
    const fin = (evenement) => {
      const p = pts.get(evenement.pointerId);
      if (!p) {
        return;
      }

      pts.delete(evenement.pointerId);
      this.jeu.recit?.appui?.(evenement.clientX, evenement.clientY, false);
      if (p.stick) {
        this.manche = null;
        this.jeu.ui?.manette?.(null);
        return;
      }

      if (evenement.type === 'pointerup' && p.d < 11 && performance.now() - p.t < 480) {
        this.jeu.recit?.touche?.(evenement.clientX, evenement.clientY, evenement.pointerType);
      }
    };

    toile.addEventListener('pointerup', fin);
    toile.addEventListener('pointercancel', fin);
    toile.addEventListener('contextmenu', (evenement) => evenement.preventDefault());
  }

  /** Bloque la souris au centre de l'image (ordinateur). À n'appeler que depuis un clic. */
  saisit() {
    const toile = this.toile;
    if (
      !toile ||
      document.pointerLockElement === toile ||
      this.sansPrise ||
      !matchMedia('(pointer: fine)').matches
    ) {
      return;
    }

    try {
      const promesse = toile.requestPointerLock?.();
      promesse?.catch?.(() => {
        this.sansPrise = true;
      });
    } catch {
      this.sansPrise = true;
    }
  }

  lache() {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  // ── Chaque image ───────────────────────────────────────────────────────────
  foyer() {
    const f = this.f;
    const sinus = sin(this.cap);
    const cosinus = cos(this.cap);
    f.x = this.x - sinus * 7;
    f.y = this.y + 3;
    f.z = this.z - cosinus * 7;
    f.half = 16;
    return f;
  }

  maj(dt) {
    const monde = this.monde;
    const K = this.touches;
    const camera = monde.rendu.camera;
    if (this.fixe) {
      this.camFixe(dt, camera);
      return;
    }

    let mx = 0;
    let mz = 0;
    let presse = 1;
    const bouge = this.libreA && !this.jeu.ui?.occupe;
    if (bouge) {
      if (this.manche) {
        const l = hypot(this.manche.x, this.manche.y);
        const q = l < 0.16 ? 0 : (l - 0.16) / 0.84;
        mx = (this.manche.x / (l || 1)) * q;
        mz = (-this.manche.y / (l || 1)) * q;
        this.plein = q > 0.93 ? (this.plein || 0) + dt : 0;
        presse = 1 + 0.5 * clamp((this.plein - 0.8) / 0.6);
      }

      if (K.has('KeyW') || K.has('ArrowUp')) {
        mz += 1;
      }

      if (K.has('KeyS') || K.has('ArrowDown')) {
        mz -= 1;
      }

      if (K.has('KeyA')) {
        mx -= 1;
      }

      if (K.has('KeyD')) {
        mx += 1;
      }

      if (K.has('ArrowLeft')) {
        this.tourne(1.9 * dt, 0, 1);
      }

      if (K.has('ArrowRight')) {
        this.tourne(-1.9 * dt, 0, 1);
      }

      if (K.has('ShiftLeft') || K.has('ShiftRight')) {
        presse = 1.6;
      }
    } else {
      this.chem = null;
    }

    const distance = hypot(mx, mz);
    if (distance > 1) {
      mx /= distance;
      mz /= distance;
    }

    let sinus = sin(this.cap);
    let cosinus = cos(this.cap);
    let vm = 3.2 * presse * (this.porte?.lourd ? 0.74 : 1);
    let tx = (-sinus * mz + cosinus * mx) * vm;
    let tz = (-cosinus * mz - sinus * mx) * vm;
    const chem = this.chem;
    if (chem) {
      let w = chem.L[chem.i];
      let dx = w[0] - this.x;
      let dz = w[1] - this.z;
      let d = hypot(dx, dz);
      chem.t += dt;
      while (
        chem.i < chem.L.length - 1 &&
        d < 0.5 &&
        (d < 0.18 || this.droit(this.x, this.z, chem.L[chem.i + 1][0], chem.L[chem.i + 1][1]))
      ) {
        w = chem.L[++chem.i];
        dx = w[0] - this.x;
        dz = w[1] - this.z;
        d = hypot(dx, dz);
      }

      const coin = chem.i < chem.L.length - 1 && d < 0.5 ? 0.9 + d * 3 : 9;
      let r = d;
      for (let i = chem.i + 1; i < chem.L.length; i++) {
        r += hypot(chem.L[i][0] - chem.L[i - 1][0], chem.L[i][1] - chem.L[i - 1][1]);
      }

      const but = chem.cible;
      const pres = but && hypot(but[0] - this.x, but[1] - this.z) < but[2] + 0.1;
      if (r < 0.22 || (pres && r < 1.2) || chem.bloc > 1.1 || chem.t > chem.long / 1.6 + 4) {
        this.chem = null;
        this.vitesse = [0, 0];
        const ok =
          (chem.bloc <= 1.1 && chem.t <= chem.long / 1.6 + 4) ||
          pres ||
          (but && hypot(but[0] - this.x, but[1] - this.z) < but[2] + 1.4);
        if (ok) {
          chem.fin?.();
        }
      } else {
        const v = min(
          coin,
          lerp(3.3, 5.6, clamp((chem.long - 12) / 30)) * (this.porte?.lourd ? 0.74 : 1),
          0.9 + r * 2.6,
        );
        tx = (dx / d) * v;
        tz = (dz / d) * v;
        if (!this.tete && !this.doigts.size) {
          const angle = atan2(-dx, -dz);
          if (d > 0.7) {
            this.cap += ecart(this.cap, angle) * min(1, dt * 2.6);
            this.inclinaison = damp(this.inclinaison, -0.03, 1.4, dt);
          }
        }
      }
    }

    const am = this.chem ? 7 : 10;
    this.vitesse[0] = damp(this.vitesse[0], tx, am, dt);
    this.vitesse[1] = damp(this.vitesse[1], tz, am, dt);
    this.avance(dt);
    this.y = this.niveau?.colle
      ? this.niveau.y
      : damp(this.y, this.hauteur(this.x, this.z), 12, dt);
    const vit = hypot(...this.vitesse);
    const p0 = this.phasePas;
    this.phasePas += (vit * dt) / (vit > 4 ? 0.92 : 0.76);
    if (floor(this.phasePas) !== floor(p0) && vit > 0.5) {
      this.jeu.son?.(this.solSon());
    }

    this.mu = damp(this.mu, clamp(vit / 3.2), 8, dt);
    const t = this.tete;
    if (t) {
      t.t += dt;
      const dx = t.x - this.x;
      const dz = t.z - this.z;
      const angle = atan2(-dx, -dz);
      const p = atan2(t.y - this.y - OEIL, hypot(dx, dz));
      const k = 1 - Math.exp(-t.vite * dt * clamp(t.t * 3, 0.15, 1));
      this.cap += ecart(this.cap, angle) * k;
      this.inclinaison += (clamp(p, -1.2, 1.2) - this.inclinaison) * k;
      if (t.t > t.s) {
        this.tete = null;
      }
    }

    this.camera(camera, dt);
    if ((this.tg += dt) > 2.5) {
      this.tg = 0;
      let z = 0;
      for (const id of monde.identifiants) {
        z += monde.avancements[id] || 0;
      }

      z += (monde.yard.wp || 0) + (monde.yard.cl || 0);
      z += (monde.vieilleEglise.est + monde.vieilleEglise.ouest) * 0.5;
      const sig = monde.yard.sig + z.toFixed(1) + (this.jeu.recit?.choses.length || 0);
      if (sig !== this.signature) {
        this.signature = sig;
        this.releve();
      }
    }
  }

  solSon() {
    const monde = this.monde;
    return this.niveau?.bois
      ? 'pasBois'
      : this.niveau ||
          this.relief?.(this.x, this.z) ||
          (monde.habitants.inside(this.x, this.z) &&
            (monde.avancements[monde.habitants.zone(this.x) + '-sol'] || 0) > 0.9)
        ? 'pasPierre'
        : 'pas';
  }

  avance(dt) {
    const nombre = max(1, ceil((hypot(...this.vitesse) * dt) / 0.1));
    const q = dt / nombre;
    const x0 = this.x;
    const z0 = this.z;
    const va = (x, z) => {
      const y = this.hauteur(x, z);
      return abs(y - this.hauteur(this.x, this.z)) < 0.34 && this.libre(x, z, y, 0.08);
    };

    const pris = !this.libre(this.x, this.z, this.hauteur(this.x, this.z), 0.08);
    for (let i = 0; i < nombre; i++) {
      const nx = this.x + this.vitesse[0] * q;
      const nz = this.z + this.vitesse[1] * q;
      if (pris || va(nx, nz)) {
        this.x = nx;
        this.z = nz;
      } else if (va(nx, this.z)) {
        this.x = nx;
        this.vitesse[1] *= 0.5;
      } else if (va(this.x, nz)) {
        this.z = nz;
        this.vitesse[0] *= 0.5;
      } else if (this.chem && this.contourne(q, va)) {
        continue;
      } else {
        this.vitesse = [0, 0];
        break;
      }
    }

    for (const p of this.jeu.recit?.gens?.() || []) {
      const dx = this.x - p.x;
      const dz = this.z - p.z;
      const distance = hypot(dx, dz);
      const corps = p.corps || 0.52;
      if (distance < corps && distance > 0.001 && abs(p.y - this.y) < 1.5) {
        const X = p.x + (dx / distance) * corps;
        const Z = p.z + (dz / distance) * corps;
        if (this.libre(X, Z, this.hauteur(X, Z))) {
          this.x = X;
          this.z = Z;
        }
      }
    }

    this.glisse(dt);
    if (this.chem) {
      const distance = hypot(this.x - x0, this.z - z0);
      if (distance < hypot(...this.vitesse) * dt * 0.3) {
        this.chem.bloc += dt;
      } else {
        this.chem.bloc = max(0, this.chem.bloc - dt * 2);
      }
    }
  }

  /** En allant quelque part, un coin arrête les pieds : on glisse le long, du côté où ça passe. */
  contourne(q, action) {
    const [a, b] = this.vitesse;
    const cote = this.cote || 1;
    for (const s of [cote, -cote]) {
      for (const t of [0.5, 1, 1.5, 1.9]) {
        const cosinus = cos(t * s);
        const d = sin(t * s);
        const X = this.x + (a * cosinus - b * d) * q * 0.8;
        const Z = this.z + (a * d + b * cosinus) * q * 0.8;
        if (action(X, Z)) {
          this.x = X;
          this.z = Z;
          this.cote = s;
          return true;
        }
      }
    }

    return false;
  }

  /**
   * La terre se dérobe (la fouille passe sous nos pieds) : on descend le talus, on n'y reste pas
   * accroché.
   */
  glisse(dt) {
    if (this.niveau || this.relief || !this.monde.fouilles.mesh.visible || this.y > GND + 0.6) {
      return;
    }

    const e = 0.12;
    const h = (x, z) => this.monde.habitants.ground(x, z);
    const gx = (h(this.x + e, this.z) - h(this.x - e, this.z)) / (2 * e);
    const gz = (h(this.x, this.z + e) - h(this.x, this.z - e)) / (2 * e);
    const distance = hypot(gx, gz);
    if (distance < 1.7) {
      return;
    }

    const v = min(3, 1 + distance * 0.6) * dt;
    this.x -= (gx / distance) * v;
    this.z -= (gz / distance) * v;
  }

  camera(C, dt) {
    const b = calme() ? 0 : this.mu * 0.02;
    const bx = cos(this.phasePas * PI) * b * 0.5;
    const by = abs(sin(this.phasePas * PI)) * b;
    const sinus = sin(this.cap);
    const cosinus = cos(this.cap);
    const cosinus2 = cos(this.inclinaison);
    const e =
      this.y + OEIL + by + (this.dy = abs(this.dy || 0) < 0.002 ? 0 : damp(this.dy, 0, 8, dt));
    this.sec = (this.sec || 0) + dt;
    const i = this.penche(dt);
    C.position.set(this.x + cosinus * bx + i[0], e + i[1], this.z - sinus * bx + i[2]);
    C.lookAt(
      C.position.x - sinus * cosinus2,
      e + sin(this.inclinaison),
      C.position.z - cosinus * cosinus2,
    );
    C.updateMatrixWorld();
    this.orbite();
  }

  /** Garde la caméra d'ensemble d'accord avec nos pas (ombres, sondes, distances en dépendent). */
  orbite() {
    const cam = this.monde.cameraLibre;
    cam.c.x = cam.g.x = this.x;
    cam.c.y = cam.g.y = this.y + OEIL;
    cam.c.z = cam.g.z = this.z;
    cam.c.d = 12;
  }

  /** Regard tenu par une scène : { p:[x,y,z], v:[x,y,z], d: durée du mouvement }. */
  fige(p, v, d = 1.2, options = {}) {
    const camera = this.monde.rendu.camera;
    const dir = this.dir;
    const pen = this.pen;
    this.fixe = {
      p0: [camera.position.x - pen[0], camera.position.y - pen[1], camera.position.z - pen[2]],
      v0: this.fixe
        ? this.fixe.v.slice()
        : [
          camera.position.x + dir[0] * 3, camera.position.y + dir[1] * 3,
          camera.position.z + dir[2] * 3,
        ],
      p,
      v,
      d: calme() ? 0.01 : d,
      t: 0,
      ...options,
    };
    this.arrete();
  }

  /** Rend le regard au joueur, là où la scène l'a laissé (ou à la place donnée). */
  defige(x, z) {
    const fixe = this.fixe;
    if (!fixe) {
      return;
    }

    this.fixe = null;
    if (fixe.libre) {
      /* le regard est resté au joueur : on se relève sans qu'il bouge */ const position =
        this.monde.rendu.camera.position;
      if (x != null || fixe.p) {
        let p = this.abord(x ?? fixe.p[0], z ?? fixe.p[2]) || [x ?? fixe.p[0], z ?? fixe.p[2]];
        if (x == null && fixe.de && !this.chemin(...p, ...fixe.de)) {
          p = fixe.de;
        } // pris derrière un tas : on ressort par où l'on est venu

        this.x = p[0];
        this.z = p[1];
        this.y = this.hauteur(...p);
      }

      this.dy = position.y - this.pen[1] - this.y - OEIL;
      if (abs(this.dy) > 0.8) {
        this.dy = 0;
      }

      this.inclinaison = clamp(this.inclinaison, -1.25, 1.3);
      this.tete = null;
      return;
    }

    if (x != null) {
      const p = this.abord(x, z) || [x, z];
      this.x = p[0];
      this.z = p[1];
      this.y = this.hauteur(...p);
    }

    const dx = fixe.v[0] - this.x;
    const dz = fixe.v[2] - this.z;
    if (hypot(dx, dz) > 0.2) {
      this.cap = atan2(-dx, -dz);
    }

    this.inclinaison = clamp(atan2(fixe.v[1] - this.y - OEIL, max(0.3, hypot(dx, dz))), -0.9, 0.9);
    this.tete = null;
  }

  /**
   * Le corps tient sa place pour un geste, mais le regard reste au joueur : les yeux suivent
   * l'ouvrage, sauf quand il les tourne lui-même.
   */
  poste(p, v, d = 0.4, options = {}) {
    const fixe = this.fixe;
    if (fixe?.libre && hypot(fixe.p[0] - p[0], fixe.p[1] - p[1], fixe.p[2] - p[2]) < 0.02) {
      fixe.v = v;
      return;
    }

    this.fige(p, v, d, {
      libre: 1,
      main: 0,
      vu: fixe?.vu || 0,
      de: fixe?.libre ? fixe.de : [this.x, this.z],
      ...options,
    });
  }

  /** Où regardent les yeux pendant un geste libre. */
  suitDesYeux(f, dt) {
    const p = f.p;
    const dx = f.v[0] - p[0];
    const dz = f.v[2] - p[2];
    const angle = atan2(-dx, -dz);
    const part = clamp(atan2(f.v[1] - p[1], hypot(dx, dz) || 0.001), -1.25, 1.3);
    let da = ecart(this.cap, angle);
    let dp = part - this.inclinaison;
    if (f.main > 0) {
      f.vu = 1;
      if (!this.doigts.size) {
        f.main -= dt;
      }

      return;
    }

    // une fois que le joueur a regardé ailleurs, on ne ramène ses yeux que s'il ne voit plus ce
    // qu'il fait
    if (f.vu) {
      const l = innerWidth < innerHeight ? 0.2 : 0.42;
      da = Math.sign(da) * max(0, abs(da) - l);
      dp = Math.sign(dp) * max(0, abs(dp) - 0.34);
    }

    const k = 1 - Math.exp(-dt * (f.vu ? 3.5 : 9 * clamp(f.t / f.d, 0.25, 1)));
    this.cap = ecart(0, this.cap + da * k);
    this.inclinaison += dp * k;
  }

  /** Penché vers l'ouvrage quand la prise est loin, puis redressé, sans à-coup. */
  penche(dt) {
    const pen = this.pen;
    const incline = this.incline;
    for (let i = 0; i < 3; i++) {
      pen[i] = damp(pen[i], this.fixe && incline ? incline[i] : 0, 7, dt);
    }

    return pen;
  }

  camFixe(dt, C) {
    const fixe = this.fixe;
    fixe.t += dt;
    let k = clamp(fixe.t / fixe.d);
    k = k * k * (3 - 2 * k);
    const m = (a, b) => [0, 1, 2].map((i) => lerp(a[i], b[i], k));
    const p = m(fixe.p0, fixe.p);
    const v = m(fixe.v0, fixe.v);
    const rayon = calme() ? 0 : 0.004;
    const sec = (this.sec = (this.sec || 0) + dt);
    const e = this.penche(dt);
    C.position.set(
      p[0] + sin(sec * 0.9) * rayon + e[0],
      p[1] + sin(sec * 1.3) * rayon + e[1],
      p[2] + e[2],
    );
    if (fixe.libre) {
      this.suitDesYeux(fixe, dt);
      const sinus = sin(this.cap);
      const cosinus = cos(this.cap);
      const cosinus2 = cos(this.inclinaison);
      const position = C.position;
      C.lookAt(
        position.x - sinus * cosinus2,
        position.y + sin(this.inclinaison),
        position.z - cosinus * cosinus2,
      );
      C.updateMatrixWorld();
      if (!fixe.loin) {
        this.x = damp(this.x, p[0], 6, dt);
        this.z = damp(this.z, p[2], 6, dt);
      }

      this.mu = fixe.pas ? this.mu : damp(this.mu, 0, 8, dt);
      this.orbite();
      return;
    }

    C.lookAt(v[0], v[1], v[2]);
    C.updateMatrixWorld();
    const dx = v[0] - p[0];
    const dz = v[2] - p[2];
    this.cap = atan2(-dx, -dz);
    this.inclinaison = atan2(v[1] - p[1], hypot(dx, dz) || 0.001);
    if (!fixe.loin) {
      this.x = damp(this.x, p[0], 6, dt);
      this.z = damp(this.z, p[2], 6, dt);
    }

    this.mu = damp(this.mu, 0, 8, dt);
    this.orbite();
  }

  // ── Corps du joueur ────────────────────────────────────────────────────────
  /** Habille le joueur. L'âge vient avec les années. */
  habille() {
    const c = { colin: 0x9c7634, jehanne: 0x4c6656 }[this.jeu.sauvegarde?.s?.qui];
    return (this.moi = {
      kind: 'court',
      vis: 1,
      peau: 1,
      barbe: -1,
      mask: (1 | (1 << PART.APRON)) >>> 0,
      s: 1,
      look: [((c || 0x31486e) | (0x60 << 24)) >>> 0, (0x4a3426 | (0x50 << 24)) >>> 0, 0x5a4a3c],
      fade: 1,
      c0: 'joueur',
      c1: 'joueur',
      t0: 0,
      t1: 0,
      mix: 1,
      clip: 'joueur',
      x: 0,
      y: 0,
      z: 0,
      a: 0,
      ft: 1,
    });
  }

  /** Calcule la pose (bras tendus vers ce qu'on tient) et l'envoie à la carte graphique. */
  corps(dt) {
    const moi = this.moi || this.habille();
    const camera = this.monde.rendu.camera;
    const sinus = sin(this.cap);
    const cosinus = cos(this.cap);
    const av =
      -0.07 -
      0.2 * clamp(-this.inclinaison * 1.15 - 0.12) -
      (this.auBord
        ? 0.44
        : 0); /* penché au-dessus du vide : les jambes restent en arrière, sur le mur */
    if (this.sansCorps) {
      this.incline = null;
      return null;
    }

    const position = camera.position;
    const assis = this.fixe && this.siege;
    if (assis) {
      /* assis : on voit ses genoux */ moi.x = position.x + sinus * this.siege.r;
      moi.z = position.z + cosinus * this.siege.r;
      moi.y = this.siege.y;
    } else {
      moi.x = position.x - sinus * av;
      moi.z = position.z - cosinus * av;
      moi.y = this.fixe ? position.y - OEIL : this.y;
    }

    moi.a = this.cap + PI;
    const u = this.phasePas * 0.5 + 0.25;
    const m = this.mu;
    const L = legs(u, { S: 1.15 * m + 0.02, lift: 0.1 * m, back: 0.55 });
    const b = cos(u * TAU);
    const part = clamp(-this.inclinaison);
    const o = {
      p: [0, 0.915 - 0.02 * m + 0.012 * m * cos(2 * u * TAU), -0.03],
      pr: [0.02 * m, -0.1 * b * m, 0],
      s: [0.03 + 0.1 * part + (this.auBord ? 0.8 : 0), 0.15 * b * m, 0],
      h: [0, 0, 0],
      hl: { sw: 0.06 - 0.36 * b * m, fx: 0.3 + 0.2 * m, ab: 0.1 },
      hr: { sw: 0.06 + 0.36 * b * m, fx: 0.3 + 0.2 * m, ab: 0.1 },
      fl: m > 0.03 ? L.fl : { p: [0.115, 0.085, 0.03], t: 0.2 },
      fr: m > 0.03 ? L.fr : { p: [-0.125, 0.085, -0.05], t: 0.25 },
    };
    if (assis) {
      const A = CLIPS.assis[1](0.5);
      for (const k of ['p', 'pr', 's', 'fl', 'fr']) {
        o[k] = A[k];
      }

      o.s = [0.1, 0, 0];
      o.h = [0.2, 0, 0];
    }

    // repère du corps → mains voulues dans le monde
    const loc = (w) => {
      const dx = w[0] - moi.x;
      const dz = w[2] - moi.z;
      const cosinus2 = cos(moi.a);
      const sinus2 = sin(moi.a);
      return [cosinus2 * dx - sinus2 * dz, w[1] - moi.y, sinus2 * dx + cosinus2 * dz];
    };

    const vec = (d) => {
      const cosinus2 = cos(moi.a);
      const sinus2 = sin(moi.a);
      return [cosinus2 * d[0] - sinus2 * d[2], d[1], sinus2 * d[0] + cosinus2 * d[2]];
    };

    const dehors = (d) => {
      const cosinus2 = cos(moi.a);
      const sinus2 = sin(moi.a);
      return [cosinus2 * d[0] + sinus2 * d[2], d[1], cosinus2 * d[2] - sinus2 * d[0]];
    };

    const pen = this.pen;
    let veut = [0, 0, 0];
    const mains = this.mains;
    moi.mask =
      ((moi.mask & 0x3fffffff) |
        (mains?.d?.ax && !mains.d.ouv ? POING.D : 0) |
        (mains?.g?.ax && !mains.g.ouv ? POING.G : 0)) >>>
      0;
    if (mains) {
      for (const [k, q, sg] of [['hl', mains.g, 1], ['hr', mains.d, -1]]) {
        if (q) {
          const g = loc(q.g);
          o[k] = q.ax
            ? { g, ax: vec(q.ax), dn: q.dn ? vec(q.dn) : undefined, pole: [sg * 0.7, -0.7, -0.25] }
            : { w: g, pole: [sg * 0.7, -0.7, -0.25], wr: q.wr || [-0.3, 0, 0] };
          const e = epaule(o, sg, q.ep);
          const P = q.ax
            ? poignet(g, o[k].ax, o[k].dn || [g[0] - e[0], g[1] - e[1], g[2] - e[2]], sg)
            : g;
          const v = [P[0] - e[0], P[1] - e[1], P[2] - e[2]];
          const H = o[k];
          const tout = BRAS * 0.97 + TEND;
          let distance = hypot(...v) || 1;
          // la main glisse le long du manche plutôt que de le lâcher
          if (q.gl && distance > tout) {
            const A = H.ax;
            const b = v[0] * A[0] + v[1] * A[1] + v[2] * A[2];
            const c = b * b - distance * distance + tout * tout;
            const u = clamp(c > 0 ? -b - sqrt(c) : -b, 0, q.gl);
            for (let i = 0; i < 3; i++) {
              v[i] += A[i] * u;
              H.g[i] += A[i] * u;
            }

            distance = hypot(...v) || 1;
          }

          const t = min(TEND, distance - BRAS * 0.97);
          H.S =
            t > 0
              ? [
                e[0] + (v[0] / distance) * t, e[1] + (v[1] / distance) * t,
                e[2] + (v[2] / distance) * t,
              ]
              : e;
          // trop loin pour le bras : c'est à la tête et au buste de se pencher. On compte depuis la
          // place droite, pour ne pas se courir après.
          if (this.fixe && !assis) {
            const d = dehors(v);
            const w = [d[0] + pen[0], d[1] + pen[1], d[2] + pen[2]];
            const l = hypot(...w);
            const z = min(PENCHE, l - BRAS * 0.97 - TEND);
            if (z > 0 && z > hypot(...veut)) {
              veut = w.map((q) => (q / l) * z);
            }
          }
        }
      }
    }

    this.incline = veut;
    solve(o, this.tampon, 0);
    const toHalfFloat = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < 180; i++) {
      this.half[i] = toHalfFloat(clamp(this.tampon[i], -60, 60));
    }

    this.texture.needsUpdate = true;
    tMoi.value = this.texture;
    return moi;
  }
}
