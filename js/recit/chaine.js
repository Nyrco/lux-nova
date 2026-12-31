import { OEIL } from './marche.js';
import { LIFT } from '../world/works.js';
import { coule, gacher, jeter, maconner, tailler, verser } from './metiers.js';
import { Lits, LOTS, PAR, PIED } from './lits.js';
import { HAUT_PLATEAU } from './charges.js';
import { Rampe, Tas } from './objets.js';
import { brassee, tactile } from './gestes.js';
import { GrandeRoue, SOL_ROUE } from './engins.js';
import { GND } from '../world/terrain.js';
import { PART, hold } from '../world/people.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, floor, atan2 } = Math;

// Ce que les ouvrages à faire de ses mains ont en commun : trouver où le mur en est, lever une
// charge, monter la poser.

/** Le bord, du côté du midi, de la tranchée qui passe en x au plus près de z0. */
export function tranchee(M, x, z0) {
  const t = M.fouilles;
  let b = z0;
  let bd = 1e9;
  for (let z = 1; z < 23; z += 0.25) {
    if (t.dist(x, z) < -0.45) {
      const e = abs(z - z0);
      if (e < bd) {
        bd = e;
        b = z;
      }
    }
  }

  let e = b;
  for (let z = b; z < 26; z += 0.25) {
    if (t.dist(x, z) < 0) {
      e = z;
    }
  }

  return e;
}

/** Le mur qui monte : l'endroit où l'on pose en ce moment, au plus près de ref. On ne retient que les murs qui ont un échafaudage :
 *  c'est de là qu'on travaille. On y cherche un lit de pierres plat, au bord, que rien ne cache. haut : étage à partir duquel on préfère
 *  aller ailleurs. Rend { it, f: dessus de l'assise, oeil, k: étage, a }. */
export function assise(R, id, ref, { filtre, col, haut = 99, creux = 2.7 } = {}) {
  const monde = R.monde;
  const liste = [];
  const voit = (it, point) => {
    if (filtre && !filtre(it)) {
      return;
    }

    const L = monde.echafaudages.byItem.get(it);
    if (!point || !L?.length) {
      return;
    }

    for (const q of L) {
      if (col && !col(q)) {
        continue;
      }

      const nx = sin(q.a);
      const nz = cos(q.a);
      const tx = nz;
      const tz = -nx;
      const l = q.L * 0.44;
      const u = clamp((point.x - q.x) * tx + (point.z - q.z) * tz, -l, l);
      liste.push({
        s:
          hypot(q.x + tx * u - ref[0], q.z + tz * u - ref[1]) +
          (q.sus ? 6 : 0) +
          (floor((point.y - q.y0) / LIFT) > haut ? 60 : 0),
        it,
        q,
        f: point,
        u,
        l,
        nx,
        nz,
        tx,
        tz,
        creux,
      });
    }
  };

  for (const it of monde.batiment.active(id)) {
    voit(it, monde.batiment.front(it));
  }

  // plus de mur en train de monter (on voûte, on couvre) : on arase un mur qui vient de finir
  if (!liste.length) {
    for (const it of monde.batiment.by[id] || []) {
      if (it.prog >= 1 && it.p.mat !== 'glass') {
        const f = monde.batiment.front(it);
        if (f) {
          f.y = it.p.y + it.part.geo.boundingBox.max.y - 0.1;
        }

        voit(it, f);
      }
    }
  }

  liste.sort((a, second) => a.s - second.s);
  let b = null;
  for (const c of liste.slice(0, 3)) {
    const e = lit(monde, c);
    if (e && (!b || e.s + c.s < b.s)) {
      b = { ...c, ...e, s: e.s + c.s };
    }

    if (b && b.s - b.c0 < 1.2) {
      break;
    }
  }

  if (!b) {
    return null;
  }

  const { q, nx, nz } = b;
  const x = q.x + b.tx * b.uu + nx * b.d;
  const z = q.z + b.tz * b.uu + nz * b.d;
  const k = max(0, floor((b.y - q.y0 + 0.15) / LIFT));
  return {
    it: b.it,
    f: { x, y: b.y, z },
    front: b.f,
    q,
    k,
    rang: b.rang,
    a: q.a,
    oeil: [x + nx * 0.96, max(q.y0 + k * LIFT + 1.05, b.y + 0.74), z + nz * 0.96],
    s: b.s - b.c0,
  };
}

/**
 * Relève le dessus des murs devant un échafaudage, case par case, et y choisit un lit de pierres :
 * { uu, d, y, s }.
 */
const PAS = 0.12;
const LONG = 0.475;

function lit(monde, c) {
  const { q: point, tx, tz, nx, nz, l, u: u0, f } = c;
  const D0 = -c.creux;
  const ND = Math.ceil((c.creux + 1.38) / PAS);
  const nu = Math.ceil((2 * l) / PAS) + 1;
  const H = new Float32Array(nu * ND).fill(-99);
  const G = new Float32Array(nu * ND).fill(-99);
  // G : ce qui se dresse (les faces droites, sans dessus : le joint d'une pierre qui attend sa
  // voisine)
  const dresse = (u0, v0, y0, u1, v1, y1) => {
    const nombre = Math.ceil(hypot(u1 - u0, v1 - v0)) || 1;
    for (let i = 0; i <= nombre; i++) {
      const t = i / nombre;
      const u = Math.round(u0 + (u1 - u0) * t);
      const v = Math.round(v0 + (v1 - v0) * t);
      if (u < 0 || v < 0 || u >= nu || v >= ND) {
        continue;
      }

      const y = y0 + (y1 - y0) * t;
      const h = v * nu + u;
      if (y > G[h]) {
        G[h] = y;
      }
    }
  };

  for (const id in monde.batiment.by) {
    if (!(monde.avancements[id] > 0)) {
      continue;
    }

    for (const it of monde.batiment.by[id]) {
      if (!(it.prog > 0)) {
        continue;
      }

      const p = it.p;
      const geo = it.part.geo;
      const boundingBox = geo.boundingBox;
      if (
        p.mat === 'glass' ||
        !boundingBox ||
        p.y + boundingBox.max.y < f.y - 1.4 ||
        p.y + boundingBox.min.y > f.y + 3
      ) {
        continue;
      }

      const cosinus = cos(p.ang);
      const sinus = sin(p.ang);
      const distance = hypot(
        max(-boundingBox.min.x, boundingBox.max.x),
        max(-boundingBox.min.z, boundingBox.max.z),
      );
      if (hypot(p.x - point.x, p.z - point.z) > distance + l + c.creux) {
        continue;
      }

      // repère de l'échafaudage : a le long du mur, b vers le dehors
      const ax = tx * cosinus - tz * sinus;
      const az = tx * sinus + tz * cosinus;
      const bx = nx * cosinus - nz * sinus;
      const bz = nx * sinus + nz * cosinus;
      const a0 = (p.x - point.x) * tx + (p.z - point.z) * tz + l;
      const b0 = (p.x - point.x) * nx + (p.z - point.z) * nz - D0;
      const attributes = geo.attributes;
      const array = attributes.position.array;
      const O = attributes.aOrder?.array;
      const I = geo.index.array;
      const fin = it.prog >= 1 ? 1e9 : it.prog * 65535;
      const nombre = min(I.length, geo.drawRange.count);
      const y0 = f.y - 1.4 - p.y;
      for (let i = 0; i < nombre; i += 3) {
        const i0 = I[i];
        const i1 = I[i + 1];
        const i2 = I[i + 2];
        if (O && O[i0] > fin) {
          continue;
        }

        const ya = array[i0 * 3 + 1];
        const yb = array[i1 * 3 + 1];
        const yc = array[i2 * 3 + 1];
        if (ya < y0 && yb < y0 && yc < y0) {
          continue;
        }

        const xa = array[i0 * 3];
        const za = array[i0 * 3 + 2];
        const xb = array[i1 * 3];
        const zb = array[i1 * 3 + 2];
        const xc = array[i2 * 3];
        const zc = array[i2 * 3 + 2];
        const ua = (xa * ax + za * az + a0) / PAS;
        const va = (xa * bx + za * bz + b0) / PAS;
        const ub = (xb * ax + zb * az + a0) / PAS;
        const vb = (xb * bx + zb * bz + b0) / PAS;
        const uc = (xc * ax + zc * az + a0) / PAS;
        const vc = (xc * bx + zc * bz + b0) / PAS;
        const e = (ub - ua) * (vc - va) - (uc - ua) * (vb - va);
        if (abs(e) < 1.5) {
          dresse(ua, va, p.y + ya, ub, vb, p.y + yb);
          dresse(ub, vb, p.y + yb, uc, vc, p.y + yc);
          dresse(uc, vc, p.y + yc, ua, va, p.y + ya);
          if (abs(e) < 0.02) {
            continue;
          }
        }

        const U0 = max(0, Math.ceil(min(ua, ub, uc)));
        const U1 = min(nu - 1, floor(max(ua, ub, uc)));
        const V0 = max(0, Math.ceil(min(va, vb, vc)));
        const V1 = min(ND - 1, floor(max(va, vb, vc)));
        for (let u = U0; u <= U1; u++) {
          for (let v = V0; v <= V1; v++) {
            const w1 = ((u - ua) * (vc - va) - (uc - ua) * (v - va)) / e;
            const w2 = ((ub - ua) * (v - va) - (u - ua) * (vb - va)) / e;
            if (w1 < -0.01 || w2 < -0.01 || w1 + w2 > 1.01) {
              continue;
            }

            const y = p.y + ya + (yb - ya) * w1 + (yc - ya) * w2;
            const h = v * nu + u;
            if (y > H[h]) {
              H[h] = y;
            }
          }
        }
      }
    }
  }

  let b = null;
  for (let v = 1; v < ND - 9; v++) {
    for (let u = 3; u < nu - 3; u++) {
      const y = H[v * nu + u];
      if (y < f.y - 1.4) {
        continue;
      }

      const uu = u * PAS - l;
      let s = abs(uu - u0) * 0.1 + abs(y - f.y) * 1.2 - v * PAS * 0.3;
      if (b && s > b.s) {
        continue;
      }

      for (let j = -1; j <= 1; j++) {
        for (let i = -2; i <= 2; i++) {
          const e = abs(H[(v + j) * nu + u + i] - y);
          if (e > 0.05) {
            s += min(e, 0.5) * 2.2;
          }
        }
      }

      if (b && s > b.s) {
        continue;
      }

      for (let j = -1; j <= 10 && v + j < ND; j++) {
        for (let i = -3; i <= 3; i++) {
          const h = (v + j) * nu + u + i;
          const e = max(j < 2 ? -99 : H[h], G[h]) - y - (j > 5 ? 0.35 : 0.08);
          if (e > 0) {
            s += 0.4 + min(e, 0.6) * 2;
          }
        }
      }

      if (!b || s < b.s) {
        b = { s, uu, d: v * PAS + D0, y, u, v };
      }
    }
  }

  if (b) {
    // de chaque côté, jusqu'où l'on peut poser d'autres pierres sur le même lit
    b.c0 = c.s;
    const libre = (u) => {
      for (let j = -1; j <= 6; j++) {
        for (let i = -2; i <= 2; i++) {
          const U = u + i;
          const V = b.v + j;
          if (U < 0 || U >= nu || V >= ND) {
            return false;
          }

          const h = V * nu + U;
          if (
            j < 2
              ? abs(H[h] - b.y) > 0.07 || G[h] > b.y + 0.1
              : max(H[h], G[h]) > b.y + (j > 4 ? 0.35 : 0.1)
          ) {
            return false;
          }
        }
      }

      return true;
    };

    b.rang = [0];
    for (const e of [1, -1]) {
      for (
        let i = 1;
        i < 3 && b.rang.length < 3 && libre(b.u + Math.round((e * i * LONG) / PAS));
        i++
      ) {
        b.rang.push(e * i * LONG);
      }
    }

    b.rang.sort((a, second) => a - second);
  }

  return b;
}

/**
 * Là où il n'y a pas d'échafaudage, toit ou voûte : on travaille à côté de la pièce qui monte, du
 * côté dir.
 */
export function acote(
  R,
  id,
  ref,
  { filtre, dir = [0, 1], monte = 0.85, recul = 0.95, decale } = {},
) {
  const batiment = R.monde.batiment;
  let b = null;
  let bs = 1e9;
  for (const it of batiment.active(id)) {
    if (filtre && !filtre(it)) {
      continue;
    }

    const point = batiment.front(it);
    const s = point ? hypot(point.x - ref[0], point.z - ref[1]) : 1e9;
    if (s < bs) {
      bs = s;
      const v = decale?.(it);
      if (v) {
        point.x += v[0];
        point.y += v[1];
        point.z += v[2];
      }

      b = {
        it,
        f: { ...point },
        front: point,
        q: null,
        k: 9,
        a: Math.atan2(...dir),
        oeil: [point.x + dir[0] * recul, point.y + monte, point.z + dir[1] * recul],
      };
    }
  }

  return b;
}

/**
 * Sous le toit, au bord de la grande voûte : une suite de places libres, d'un côté puis de l'autre.
 * nb : combien de pierres à chacune.
 */
export function surCintre(R, id, ref, { places, nb = 1, bas = 0 }) {
  const travail = R.travail || R.travailEnCours;
  const [x, y, z, dx, dz] = places[floor((travail?.n || 0) / nb) % places.length];
  return {
    it: null,
    bas,
    f: { x, y, z },
    front: { x, y, z },
    q: null,
    k: 9,
    a: Math.atan2(dx, dz),
    oeil: [x + dx * 0.98, y + 0.92, z + dz * 0.98],
  };
}

/** Un tréteau, et la pierre brute qui attend dessus. */
export function banc(R, x, z, a, tronc) {
  const hauteurSol = R.monde.habitants.ground(x, z);
  const cosinus = cos(a);
  const sinus = sin(a);
  const liste = (tronc ? [-0.72, 0.72] : [0]).map((u) =>
    R.chose('treteau').pose(x + cosinus * u, hauteurSol, z - sinus * u, a + (tronc ? PI / 2 : 0)),
  );
  const b = R.chose(tronc ? 'bille' : 'brut').pose(x, hauteurSol + (tronc ? 0.585 : 0.565), z, a);
  return { x, y: hauteurSol + 0.435, z, a, o: liste, b };
}

/** Monte poser ce que la corde a levé : on grimpe une fois, on pose tant qu'il y a de quoi, on change de place d'un battement de paupières,
 *  et l'on redescend quand on s'en va. Au ras du sol, on pose sans monter. */
export const enHaut = (geste = maconner, options = {}) =>
  async function* (recit, travail, j) {
    const joueur = recit.joueur;
    const x0 = joueur.x;
    const z0 = joueur.z;
    const a0 = joueur.cap;
    const p0 = joueur.inclinaison;
    let liste = [];
    let haut = false;
    let q = null;
    let G = null;
    const ote = () => {
      for (const c of liste) {
        recit.jette(c);
      }

      liste = [];
    };

    travail.gel(true);
    try {
      for (;;) {
        if (!travail.peut(j)) {
          if (!q) {
            return;
          }

          yield 0;
          if (!travail.peut(j)) {
            return;
          }
        }

        const deja = q;
        const va = () => {
          ote();
          if (deja) {
            travail.gel(false);
            travail.gel(true);
          }

          q = travail.D.mur(travail, 1);
          if (q) {
            haut ||= q.k > 0 || !!options.haut;
            joueur.poste(q.oeil, [q.f.x, q.f.y + 0.06, q.f.z], 0.01);
            joueur.fixe.vu = 0;
            joueur.fixe.main = 0;
          }
        };

        const u = deja || travail.D.mur(travail, 1);
        if (!u) {
          return;
        }

        if (deja || u.k > 0 || options.haut) {
          if (!deja) {
            recit.jeu.son('pasBois');
          }

          await recit.cligne(va);
        } else {
          q = u;
        }

        if (!q) {
          return;
        }

        G = geste(recit, travail, j, q, { ...options, L: liste, t: haut || deja ? 0.01 : 0.3 });
        for (;;) {
          const r = await G.next();
          if (r.done) {
            break;
          }

          yield r.value;
        }

        G = null;
      }
    } finally {
      if (G) {
        await G.return();
      }

      if (haut) {
        await recit.cligne(() => {
          ote();
          joueur.defige(x0, z0);
          joueur.cap = a0;
          joueur.inclinaison = p0;
          travail.gel(false);
        });
      } else {
        ote();
        joueur.defige(x0, z0);
        travail.gel(false);
      }
    }
  };

// ── Lever ────────────────────────────────────────────────────────────────────
/** Ce qui monte sur le plateau, par trois. Le reste (poutre, panneau) pend à la louve, seul. */
const PLATEAU = {
  bloc: 'bloc',
  voussoir: 'voussoir',
  claveau: 'claveau',
  feuilleP: 'feuilleP',
  mixte: 'mixte',
};
const LONGE = 0.52;
/**
 * La potence debout sur la tête d'un contrefort (elle est à 15,35 m), sa corde devant. x : l'axe du
 * contrefort.
 */
export const CULEE = (x) => [x, 16.3, 0, 18.5];
/** La poulie au bout de sa potence, en haut de l'échafaudage, et le sol en dessous. */
export function poulie(T, q) {
  const monde = T.recit.monde;
  const P = typeof T.D.P === 'function' ? T.D.P(T, q) : T.D.P;
  if (P) {
    const [x, z, angle, y, nu] = P;
    return {
      nu,
      x,
      z,
      a: angle,
      y,
      g: monde.habitants.ground(x, z),
      bx: x - sin(angle) * 1.86,
      bz: z - cos(angle) * 1.86,
    };
  }

  if (!q.q) {
    const hauteurSol = monde.habitants.ground(q.f.x, q.f.z + 2.9); // pas d'échafaudage : le mât est planté en terre
    return {
      x: q.f.x,
      z: q.f.z + 2.9,
      a: 0,
      y: hauteurSol + 2.45,
      g: hauteurSol,
      bx: q.f.x,
      bz: q.f.z + 1.04,
    };
  }

  const nx = sin(q.a);
  const nz = cos(q.a);
  const r =
    q.q.sus && !q.k
      ? -0.85
      : 1.05; /* en haut d'une tour, avant le premier plancher : le mât est debout sur la tête du mur */
  const x = q.q.x + nx * (r + 1.86);
  const z = q.q.z + nz * (r + 1.86);
  return {
    x,
    z,
    a: q.a,
    mat: q.k ? 'matE' : 'mat',
    y: q.q.y0 + q.k * LIFT + 2.45,
    g: monde.habitants.ground(x, z),
    bx: q.q.x + nx * r,
    bz: q.q.z + nz * r,
  };
}

/**
 * Suit le mur : la potence, sa corde, son plateau, et la roue si on en a une. La potence est liée à
 * l'échafaudage : il monte d'abord, elle suit, et il ne redescend pas tant qu'elle y est.
 */
export function treuil(R, T, W) {
  const q = T.D.mur(T);
  if (!q || T.leve) {
    return;
  }

  const L = poulie(T, q);
  const point = T.L;
  if (point && hypot(point.x - L.x, point.z - L.z) < 2.2 && abs(point.y - L.y) < 1) {
    return;
  }

  tient(R, T, q);
  if (q.q && !L.nu && q.q.h < q.k - 0.05) {
    if (point) {
      return;
    }

    q.q.h = q.k;
    R.monde.echafaudages.dirty = true; // on arrive : l'échafaudage est déjà monté
  }

  if (T.ech && T.ech !== T.vise) {
    T.ech.tient = 0;
  }

  T.ech = T.vise;
  T.L = L;
  T.pot ||= R.chose('potence');
  T.cd ||= R.corde(0.016, 12);
  if (PLATEAU[T.E.find((element) => element.treuil).type]) {
    T.plv ||= R.chose('plvide');
  }

  T.pot.pose(L.bx, L.y, L.bz, L.a).montre(!L.nu);
  {
    const mat = L.mat || T.D.mat || 'mat';
    if (T.matN !== mat) {
      if (T.mat) {
        R.jette(T.mat);
      }

      T.mat = R.chose(mat);
      T.matN = mat;
    }
  }

  T.mat.pose(L.bx, L.y, L.bz, L.a).montre(!L.nu);
  repos(R, T);
  if (W) {
    const P = [L.x - sin(L.a) * 0.11, L.y - 0.15, L.z - cos(L.a) * 0.11];
    if (!T.W) {
      T.W = new GrandeRoue(R, W[0], W[1], P, R.monde.habitants.ground(W[0], W[1]));
      T.c1 = R.corde(0.016, 12);
    }

    T.c1.tend(P, T.W.vers(P).brin(P), 0.3);
  }
}

/** Deux échafaudages comptent : celui où la potence est liée (ech), et celui où elle va (vise). */
const tient = (recit, travail, q) => {
  const c = q.q || null;
  travail.lien ||= recit.suit({
    ote() {
      for (const e of [travail.ech, travail.vise]) {
        if (e) {
          e.tient = 0;
        }
      }
    },
  });
  if (travail.vise && travail.vise !== c && travail.vise !== travail.ech) {
    travail.vise.tient = 0;
  }

  travail.vise = c;
  if (c) {
    c.tient = q.k;
  }
};

/** La corde au repos ; h : le plateau vide redescend encore. */
export const repos = (R, travail, h = 0) => {
  const L = travail.L;
  const plv = travail.plv;
  plv?.pose(L.x, L.g + 0.06 + h, L.z, L.a).montre(true);
  travail.cd.tend(
    [L.x, L.y - 0.41, L.z],
    [L.x, plv ? L.g + 0.06 + h + HAUT_PLATEAU : L.g + 1.2, L.z],
    0,
  );
};

/** Une charge pendue à la corde. h : sa hauteur ; q : combien d'objets. */
function charge(recit, travail, type, q = 1, moi = 0) {
  const L = { ...travail.L };
  const pl = PLATEAU[type];
  const liste = travail.charges?.(moi) || null;
  const rg = liste?.length ? surPlateau(liste) : [];
  const b = travail.objet(liste ? 'plvide' : pl ? 'pl' + pl + q : type);
  const lo = pl ? null : recit.chose('louve');
  const geometry = b.m.geometry;
  if (!geometry.boundingBox) {
    geometry.computeBoundingBox();
  }

  const y0 = pl ? 0.06 : -geometry.boundingBox.min.y;
  const y1 = pl ? HAUT_PLATEAU : geometry.boundingBox.max.y;
  let t = 0;
  travail.plv?.montre(false);
  const o = {
    L,
    H: max(1.2, L.y - L.g - (pl ? 1.7 : 2.2)),
    h: 0,
    k: 0,
    met(h, dt = 0) {
      t += dt;
      o.h = h;
      const y = L.g + y0 + h;
      const angle = L.a + 0.5 * sin(t * 0.5) * min(1, h * 0.5);
      b.pose(L.x, y, L.z, angle);
      if (liste) {
        liste.forEach((element, i) => {
          if (!element.mort) {
            element.pose(
              L.x + cos(angle) * rg[i],
              y + 0.05 + element.bas,
              L.z - sin(angle) * rg[i],
              angle + PI / 2,
            );
          }
        });
      }

      lo?.pose(L.x, y + y1, L.z, angle);
      travail.cd.tend([L.x, L.y - 0.41, L.z], [L.x, y + y1 + (pl ? 0 : LONGE), L.z], 0);
    },
    ote(vif) {
      recit.jette(b);
      if (liste) {
        for (const o of liste) {
          if (!o.mort) {
            o.montre(false);
          }
        }
      }

      if (lo) {
        recit.jette(lo);
      }

      travail.ch = null;
      if (!travail.cd || travail.cd.mort) {
        return;
      }

      if (!vif || !travail.plv) {
        return repos(recit, travail);
      }

      const h0 = o.h;
      recit
        .anime(0.34, (avancee) => {
          if (!travail.ch && !travail.cd.mort) {
            repos(recit, travail, h0 * (1 - avancee));
          }
        })
        .catch(() => {});
    },
  };
  travail.ch = o;
  o.met(0);
  return o;
}

/** De vraies pierres côte à côte sur le plateau : où va chacune. */
const surPlateau = (liste) => {
  const W = liste.map((element) => element.demi[2] * 2 + 0.03);
  let u = -W.reduce((total, valeur) => total + valeur, 0) / 2;
  return W.map((w) => (u += w) - w / 2);
};

/** On met sur le plateau ce qui attendait à côté. */
async function mets(recit, travail, liste) {
  if (!liste.length) {
    return;
  }

  const P = travail.L;
  const cosinus = cos(P.a);
  const sinus = sin(P.a);
  const V = !!travail.charges;
  const rg = V && surPlateau(liste);
  const Q = liste.map((point, i) => [
    point,
    point.x,
    point.y,
    point.z,
    point.a,
    V ? rg[i] : (i - (liste.length - 1) / 2) * 0.33,
  ]);
  await recit.anime(0.22, (avancee) => {
    for (const [o, x, y, z, a, u] of Q) {
      o.pose(
        lerp(x, P.x + cosinus * u, avancee),
        lerp(y, V ? P.g + 0.11 + o.bas : P.g + 0.22, avancee) + 0.26 * sin(avancee * PI),
        lerp(z, P.z - sinus * u, avancee),
        lerp(a, P.a + PI / 2, avancee),
      );
    }
  });
  recit.jeu.son('pose');
  if (!V) {
    for (const o of liste) {
      recit.jette(o);
    }
  }
}

/**
 * Le brin que tient quelqu'un qui hale : de la poulie à ses mains, puis lâche jusqu'à terre. Il
 * reste tendu entre deux charges.
 */
function brin(R, travail, acteur) {
  const brins = (travail.brins ||= new Map());
  if (brins.has(acteur)) {
    return;
  }

  const cd = R.corde(0.016, 16);
  brins.set(acteur, cd);
  const st = R.chaque(() => {
    if (cd.mort) {
      st();
      brins.delete(acteur);
      return;
    }

    const point = travail.L;
    const va =
      !!point && acteur.geste === 'hale' && hypot(acteur.x - point.x, acteur.z - point.z) < 6;
    cd.montre(va);
    if (!va) {
      return;
    }

    const sinus = sin(acteur.p.a);
    const cosinus = cos(acteur.p.a);
    const h = acteur.p.s || 1;
    const q = (d, y) => [acteur.x + sinus * d, acteur.y + y * h, acteur.z + cosinus * d];
    cd.file(
      [
        [point.x + cos(point.a) * 0.1, point.y - 0.41, point.z - sin(point.a) * 0.1], q(0.5, 1.21),
        q(0.26, 1.05), q(0.34, 0.03),
      ],
      [0, 0, 0.06],
    );
  });
}

/** Lève à la corde, à la force des bras : une brassée par coup, n brassées par charge. */
export const tirer = ({ type = 'bloc', n: action = 4 } = {}) =>
  async function* (recit, travail, j) {
    const joueur = recit.joueur;
    const L = { ...travail.L };
    const d = 3.0;
    const v = (h) => [L.x, L.g + 0.5 + h * 0.92, L.z];
    travail.seule?.();
    travail.leve = 1;
    joueur.poste([L.x + sin(L.a) * d, L.g + OEIL, L.z + cos(L.a) * d], v(0), 0.35);
    recit.jeu.son('clac');
    await recit.attend(0.22);
    const cd = recit.corde(0.016, 12);
    const B = brassee(recit, cd, () => [L.x + 0.1, L.y - 0.41, L.z], 0.16);
    let c = null;
    let t = 0;
    const st = recit.chaque((dt) => {
      t = dt;
    });
    try {
      for (;;) {
        const g = travail.engage(j);
        if (!g) {
          return;
        }

        await mets(recit, travail, g.L);
        c = charge(recit, travail, type, g.q, 1);
        const nombre = typeof action === 'function' ? action(travail) : action;
        for (let i = 0; i < nombre; i++) {
          const o = c;
          await B.coup((k) => {
            o.met((o.H * (i + k)) / nombre, t);
            if (joueur.fixe) {
              joueur.fixe.v = v(o.h);
            }
          });
          if (i < nombre - 1) {
            yield 0;
          }
        }

        recit.jeu.son('choc');
        c.ote(1);
        c = null;
        if (joueur.fixe) {
          joueur.fixe.v = v(0);
        }

        yield g.q;
      }
    } finally {
      st();
      B.fin();
      recit.jette(cd);
      c?.ote();
      travail.leve = 0;
      joueur.defige();
    }
  };

/**
 * Lève en marchant dans la roue : on garde le doigt appuyé, la charge monte ; en haut, on la
 * décharge, et la suivante part. s : secondes par charge.
 */
export const marcherRoue = ({
  type = 'bloc',
  s = 2.9,
  noms = ['Elle monte.', 'Doucement…', 'C’est bon ! Une autre !'],
  qui,
} = {}) =>
  async function* (recit, travail, j) {
    const joueur = recit.joueur;
    const W = travail.W;
    const L = travail.L;
    const x0 = joueur.x;
    const z0 = joueur.z;
    const VM = 1.75;
    const P = [W.x + 0.3, W.y - SOL_ROUE + OEIL, W.z + 0.12];
    travail.seule?.();
    travail.leve = 1;
    const liste = travail.eq.filter(
      (element) => element.A.sol != null && hypot(element.A.x - W.x, element.A.z - W.z) < 1.4,
    );
    for (const q of liste) {
      q.A.p.ft = 0;
    } /* la roue n'est pas pour deux */

    let c = null;
    let go = 0;
    let v = 0;
    let ph = 0;
    let der = 0.6;
    let i = 0;
    let compte = 0;
    const vise = () => [L.x, L.g + 0.9 + min(c?.h || 0, 9) * 0.9, L.z];
    const dit = (k) => {
      if (compte < 1 && qui && recit.personnages[qui]) {
        recit.crie(qui, noms[k], 1.2);
      }
    };

    joueur.poste(P.slice(), vise(), 0.4, { pas: 1 });
    await recit.attend(0.32);
    const st = recit.chaque((dt) => {
      go -= dt;
      v += ((go > 0 ? VM : 0) - v) * min(1, dt * (go > 0 ? 3.2 : 6));
      W.tourne((v * dt) / SOL_ROUE);
      const f0 = floor(ph);
      ph += (abs(v) * dt) / 0.72;
      if (floor(ph) !== f0 && v > 0.15) {
        recit.jeu.son('pasBois');
      }

      if ((der -= dt) < 0 && v > 0.3) {
        der = 1.6 + Math.random();
        recit.jeu.son('grince');
      }

      joueur.mu = clamp(v / 1.3);
      joueur.phasePas = ph;
      if (c && c.k < 1) {
        c.k = min(1, c.k + (v * dt) / (VM * s));
        c.met(c.H * c.k, dt);
        if (i === 0 && c.k > 0.03) {
          i = 1;
          dit(0);
        }

        if (i === 1 && c.k > 0.74) {
          i = 2;
          dit(1);
        }
      }

      const fixe = joueur.fixe;
      if (fixe) {
        fixe.p = [P[0], P[1] + 0.028 * abs(sin(ph * PI)), P[2] + 0.012 * cos(ph * PI)];
        const V = vise();
        const k = min(1, dt * 5);
        fixe.v = fixe.v.map((q, j) => q + (V[j] - q) * k);
      }
    });
    recit.mainsScene = () => ({});
    try {
      for (;;) {
        const g = travail.engage(j);
        if (!g) {
          return;
        }

        go = max(go, 0.3);
        await mets(recit, travail, g.L);
        c = charge(recit, travail, type, g.q, 1);
        while (c.k < 1) {
          go = 0.36;
          await recit.attend(0.3);
          if (c.k < 1) {
            yield 0;
          }
        }

        recit.jeu.son('choc');
        dit(2);
        compte++;
        c.ote(1);
        c = null;
        yield g.q;
      }
    } finally {
      st();
      recit.mainsScene = null;
      c?.ote();
      travail.leve = 0;
      for (const q of liste) {
        q.A.p.ft = 1;
      }

      await recit.cligne(() => joueur.defige(x0, z0));
    }
  };

/** Radians par seconde d'un homme qui marche dans la roue sans se presser. */
const PAS_ROUE = 0.43;
const ELAN = 0.12;
/** On prend son élan, on marche d'un pas égal, on ralentit. */
const lance = (k) =>
  k < ELAN
    ? (k * k) / (2 * ELAN * (1 - ELAN))
    : k > 1 - ELAN
      ? 1 - (1 - k) ** 2 / (2 * ELAN * (1 - ELAN))
      : (k - ELAN / 2) / (1 - ELAN);
/** La même chose, faite par quelqu'un d'autre : la charge monte pendant s secondes. */
export function monteSeule(R, T, s, type, n) {
  if (T.leve || !T.L) {
    return;
  }

  T.leve = 1;
  const c = charge(R, T, type, n);
  const D = s * 0.92;
  let t = 0;
  let k0 = 0;
  const st = R.chaque((dt) => {
    t += dt;
    const k = lance(min(1, t / D));
    c.met(c.H * k, dt);
    T.W?.tourne((k - k0) * D * PAS_ROUE);
    k0 = k;
    if (t >= D) {
      T.seule?.();
    }
  });
  T.seule = () => {
    T.seule = null;
    st();
    c.ote(1);
    T.leve = 0;
  };
}

// ── Un mur, de la pierre brute à l'assise ────────────────────────────────────
/** Des ouvrages déjà finis, tels qu'on les laisse derrière soi. */
export function finis(R, ids) {
  for (const id of ids) {
    R.sauvegarde.ouvrage(id, 1, {
      eq: 0,
      ...(/fond$/.test(id) ? { d: 1 } : /vout|vbas/.test(id) ? { strike: 1 } : {}),
    });
  }
}

/** Fait monter une suite d'ouvrages [id, de, à] l'un après l'autre. */
export function suite(R, L, k, o) {
  let n = 0;
  const ensemble = new Set();
  const liste = L.map((q) => q[3] ?? 1);
  const W = liste.reduce((total, valeur) => total + valeur, 0);
  L.forEach(([id, a, b, , c], i) => {
    const u = clamp((k * W - n) / liste[i]);
    n += liste[i];
    if (!u && ensemble.has(id)) {
      return;
    }

    ensemble.add(id);
    R.sauvegarde.ouvrage(id, lerp(a, b, u), { ...o, ...c });
  });
}

/** L'ouvrage qui est en train de monter. */
export function enCours(L, k) {
  let n = 0;
  const W = L.reduce((total, valeur) => total + (valeur[3] ?? 1), 0);
  for (const q of L) {
    n += q[3] ?? 1;
    if (k * W < n - 1e-6) {
      return q;
    }
  }

  return L[L.length - 1];
}

/** Des pierres rangées près du tréteau : par rangs de trois, puis les unes sur les autres. */
const empile = (i, dx = 0.6, dz = 0.5, h = 0.27) => {
  const q = i % 6;
  return [(q % 3) * dx + (i > 5 ? 0.12 : 0), floor(q / 3) * dz, floor(i / 6) * h];
};

export const taille = (options = {}) => ({
  nom: 'Tailler',
  ic: 'frappe',
  but: 'Taillez des pierres, au tréteau.',
  paie: 3,
  objet: 'bloc',
  ou: (travail) => [travail.B.x, travail.B.y + 0.3, travail.B.z],
  fait: tailler,
  range: (travail, i) => {
    const point = travail.B;
    const [u, v, h] = empile(i);
    const x = point.x + (options.cote || 1) * (1.45 + u);
    const z = point.z - 0.55 - v;
    return [
      x, travail.recit.monde.habitants.ground(x, z) + 0.13 + h, z, (((i * 1.7) % 1) - 0.5) * 0.3,
    ];
  },
  aide: {
    ou: (travail, i) => [
      travail.B2.x + sin(travail.B2.a) * 0.72, travail.B2.z + cos(travail.B2.a) * 0.72,
      travail.B2.a + PI,
    ],
    geste: 'taille',
    outil: 'MALLET',
    s: 12,
  },
  ...options,
});
const tenez = () => (tactile() ? 'Gardez le doigt appuyé' : 'Gardez la touche E appuyée');
export const leve = (options = {}) => {
  const type = options.type || 'bloc';
  const par = PLATEAU[type] ? 3 : 1;
  const q = { ...options, type };
  return options.roue
    ? {
        treuil: 1,
        perche: 1,
        par,
        pret: (travail) => travail.L && travail.W,
        nom: 'Entrer dans la roue',
        nomG: 'Marcher',
        butG: () => tenez() + ' : la charge monte tant que vous marchez.',
        ic: 'marche',
        but: 'Levez les pierres, avec la grande roue.',
        paie: 4,
        r: 2.4,
        ou: (travail) =>
          travail.W ? [travail.W.x, travail.W.g + 1.2, travail.W.z + 0.5] : [0, -99, 0],
        fait: marcherRoue(q),
        aide: {
          ou: (travail, i) =>
            travail.W ? [travail.W.x + 1.2 + i, travail.W.z + 1.7, PI] : ici(travail),
          perche: (travail, i) =>
            travail.W && {
              x: travail.W.x,
              y: travail.W.y - SOL_ROUE,
              z: travail.W.z + 0.12 + i * 0.3,
              a: PI / 2,
            },
          geste: 'roue',
          s: 11,
          debut: (recit, travail, acteur, n, s) => {
            travail.W.marcheur(acteur, acteur.p.ph || 0);
            monteSeule(recit, travail, s - 0.4, type, n);
          },
        },
        ...q,
      }
    : {
        treuil: 1,
        perche: 1,
        par,
        pret: (travail) => travail.L,
        nom: 'Tirer la corde',
        nomG: 'Tirer',
        ic: 'corde',
        but: 'Levez les pierres, à la corde.',
        paie: 3,
        r: 2.6,
        ou: (travail) => (travail.L ? [travail.L.x, travail.L.g + 1.1, travail.L.z] : [0, -99, 0]),
        fait: tirer(q),
        aide: {
          ou: (travail, i) =>
            travail.L
              ? [
                travail.L.x + sin(travail.L.a) * 2.3 + cos(travail.L.a) * (1.1 + i),
                travail.L.z + cos(travail.L.a) * 2.3 - sin(travail.L.a) * (1.1 + i),
                travail.L.a + PI,
              ]
              : ici(travail),
          geste: 'hale',
          s: 10,
          debut: (recit, travail, A, n, s) => {
            brin(recit, travail, A);
            monteSeule(recit, travail, s - 0.4, type, n);
          },
        },
        ...q,
      };
};

/** Près de l'endroit où l'on travaille, quand la potence n'est pas encore dressée. */
const ici = (travail) =>
  travail.ref ? [travail.ref[0] + 1.4, travail.ref[1] + 4.6, PI] : [20, 24, PI];
export const pose = (options = {}) => ({
  perche: 1,
  pret: (travail) => travail.L && travail.D.mur(travail),
  nom: 'Monter poser',
  nomG: 'Poser',
  ic: 'pose',
  but: 'Montez poser les pierres.',
  paie: 3,
  r: 2.3,
  ou: (travail) => {
    const L = travail.L;
    return L
      ? [L.x + cos(L.a) * 2.2 - sin(L.a) * 0.7, L.g + 0.9, L.z - sin(L.a) * 2.2 - cos(L.a) * 0.7]
      : [0, -99, 0];
  },
  fait: enHaut(options.geste, options),
  aide: {
    ou: (travail, i) => {
      const point = travail.L;
      return point
        ? [
          point.x + cos(point.a) * (2.4 + i * 0.8), point.z - sin(point.a) * (2.4 + i * 0.8),
          point.a + PI,
        ]
        : ici(travail);
    },
    perche: (travail, i) => {
      const q = travail.D.mur(travail);
      if (!q || q.k < 1 || !q.q) {
        return null;
      }

      const nx = sin(q.a);
      const nz = cos(q.a);
      const u = i ? -1.1 : 1.1;
      return {
        x: q.f.x + nx * 1.02 + nz * u,
        y: q.q.y0 + q.k * LIFT + 0.06,
        z: q.f.z + nz * 1.02 - nx * u,
        a: q.a + PI,
      };
    },
    geste: 'pose',
    outil: 'TROWEL',
    s: 13,
  },
  ...options,
});
/** Gâcher : trois coups de rabot font un seau, qu'on range à côté de l'auge. */
export const gacheur = (range, options = {}) => ({
  nom: 'Gâcher',
  ic: 'main',
  but: 'Gâchez du mortier, dans l’auge.',
  paie: 3,
  gr: 3,
  ou: (travail) => [travail.A.x, travail.A.y + 0.5, travail.A.z],
  fait: gacher,
  objet: 'seauMortier',
  range: (travail, i) => {
    const [u, v] = range(i);
    const x = travail.A.x + u;
    const z = travail.A.z + v;
    return [x, travail.recit.monde.habitants.ground(x, z), z, i];
  },
  aide: {
    ou: (travail, i) => [travail.A.x + 0.1 + i, travail.A.z - 0.95, 0],
    geste: 'gache',
    outil: 'HOE',
    s: 10,
  },
  ...options,
});
/**
 * Trois pierres (ou voussoirs, ou feuilles) à la fois, dans la brouette, du tas jusque sous la
 * poulie. g : ce qu'on y met.
 */
export const porteur = (g = 'B', options = {}) => ({
  nom: 'Prendre la brouette',
  nom2: 'Vider la brouette',
  ic: 'main',
  porte: 1,
  par: 3,
  charge: { brouette: g },
  source: (travail) => [
    travail.tas[0],
    travail.recit.monde.habitants.ground(...travail.tas) + 0.8,
    travail.tas[1],
  ],
  but: 'Prenez une brouette de pierres, au tas.',
  but2: 'Videz-la sous la poulie.',
  paie: 2,
  r: 1.9,
  r2: 2.9,
  ou: (travail) =>
    travail.L
      ? [travail.L.x, travail.L.g + 0.3, travail.L.z]
      : [travail.ref[0], GND, travail.ref[1]],
  objet: { B: 'bloc', V: 'voussoir', P: 'feuilleP' }[g],
  range: auPied(1.0),
  aide: {
    ou: (travail) =>
      travail.L
        ? [
          travail.L.x + sin(travail.L.a) * 2.3, travail.L.z + cos(travail.L.a) * 2.3,
          travail.L.a + PI,
        ]
        : travail.ref,
  },
  ...options,
});

/** On travaille dans l'église : la rampe pour y entrer. */
export const interieur = (recit) =>
  recit.suit(new Rampe(recit.monde, { x0: 3.35, x1: 6.55, z0: -1.5, z1: 1.5 }));
/** Range de petites pierres au pied de la poulie. */
export const auPied =
  (d = 1) =>
  (travail, i) => {
    const point = travail.L || { x: travail.ref[0], z: travail.ref[1], a: 0 };
    const q = i % 6;
    const u = d + (q % 2) * 0.5;
    const v = (floor(q / 2) - 1) * 0.44;
    const x = point.x + cos(point.a) * u + sin(point.a) * v;
    const z = point.z - sin(point.a) * u + cos(point.a) * v;
    return [
      x, travail.recit.monde.habitants.ground(x, z) + 0.13 + floor(i / 6) * 0.27, z,
      point.a + (((i * 1.7) % 1) - 0.5) * 0.4,
    ];
  };

/**
 * Si le mur ne montre aucune place où travailler, on pose au pied, pour ne jamais rester bloqué.
 */
/**
 * Rien n'est encore bâti : la première pierre se pose par terre, là où passera le mur, devant
 * l'échafaudage à venir le plus proche.
 */
function premier(travail, id, { filtre, col } = {}) {
  const monde = travail.recit.monde;
  let b = null;
  let bs = 1e9;
  for (const it of monde.batiment.by[id] || []) {
    if (!filtre || filtre(it)) {
      for (const q of monde.echafaudages.byItem.get(it) || []) {
        const distance = hypot(q.x - travail.ref[0], q.z - travail.ref[1]);
        if (!q.sus && distance < bs && (!col || col(q))) {
          bs = distance;
          b = { it, q };
        }
      }
    }
  }

  if (!b) {
    return null;
  }

  const { it, q } = b;
  const nx = sin(q.a);
  const nz = cos(q.a);
  const x = q.x - nx * 0.62;
  const z = q.z - nz * 0.62;
  const y = max(monde.habitants.ground(x, z), q.y0) + 0.02;
  return {
    it,
    f: { x, y, z },
    front: { x, y, z },
    q,
    k: 0,
    a: q.a,
    rang: [-0.475, 0, 0.475],
    oeil: [x + nx * 0.96, y + 1.03, z + nz * 0.96],
  };
}

const secours = (travail) => {
  const [x, z] = travail.ref;
  const y = travail.recit.monde.habitants.ground(x, z) + 0.9;
  return {
    it: null,
    f: { x, y, z },
    front: { x, y, z },
    q: null,
    k: 0,
    a: 0,
    oeil: [x, y + 0.74, z + 0.96],
  };
};

/** Une valeur, ou ce qui la calcule d'après le plan. */
const val = (x, recit) => (typeof x === 'function' ? x(recit.monde.plan.D, recit) : x);
/**
 * Une tâche entière. o.L : ouvrages à monter ; o.B, o.B2 : tréteaux [x, z, a] ; o.W : la roue [x,
 * z] ; o.ref : le coin où l'on travaille.
 */
export function elever(o) {
  const D = {
    heure: [7.6, 18.2],
    ...o,
    avance(recit, k, travail) {
      suite(recit, o.L, k, {
        eq: travail.eq
          .filter((element) => element.a.eq)
          .reduce((total, valeur) => total + valeur.a.eq, 0),
        ...o.etat,
      });
      for (const [id, a, b, k0 = 0, k1 = 1, c] of o.loin || []) {
        if (k >= k0) {
          recit.sauvegarde.ouvrage(id, lerp(a, b, clamp((k - k0) / (k1 - k0))), {
            eq: 0,
            ...(/fond$/.test(id) ? { d: 1 } : 0),
            ...c,
          });
        }
      }

      o.suitk?.(recit, k, travail);
      if (o.date) {
        recit.sauvegarde.date(...o.date(k, recit));
      }
    },
    mur(travail, neuf) {
      const [id] = enCours(o.L, travail.k);
      const monde = travail.recit.monde;
      const w = travail.recit.partie.works[id]?.p;
      if (neuf && w != null && monde.avancements[id] !== w) {
        monde.avancements[id] = w;
        monde.batiment.set(id, w, 0);
      }

      const p = monde.avancements[id];
      const t = travail.recit.jeu.temps;
      const u = travail.mu;
      if (
        u?.q &&
        (u.p === p ||
          (!neuf && (u.n === travail.n || abs(p - (travail.recit.partie.works[id]?.p ?? p)) > 1e-3)))
      ) {
        return u.q;
      }

      if (u && !neuf && t < u.t + 0.25) {
        return u.q;
      }

      const q = (o.cherche || assise)(
        travail.recit,
        id,
        (travail.ref ||= val(o.ref, travail.recit)),
        {
          places: typeof o.places === 'function' ? o.places(travail) : o.places,
          nb: o.nb,
          filtre: o.filtre,
          col: o.col,
          creux: o.creux,
          dir: o.dir,
          monte: o.oeilH,
          recul: o.recul,
          decale: o.decale,
        },
      );
      travail.mu = { p, t, n: travail.n, q: q || travail.mu?.q || null };
      if (!travail.mu.q && !(p > 0)) {
        travail.mu.q = premier(travail, id, o);
      }

      if (!travail.mu.q && (travail.vain = (travail.vain || 0) + 1) > 12) {
        travail.mu.q = secours(travail);
      }

      return travail.mu.q;
    },
    tic(recit, travail) {
      if (travail.E.some((element) => element.treuil)) {
        treuil(recit, travail, (travail.wh ||= val(o.W, recit)));
      }
    },
    pose(recit, travail) {
      const sauvegarde = recit.sauvegarde;
      const partie = recit.partie;
      partie.cour = 0.3;
      partie.bel = 1;
      partie.rude = 0.3;
      partie.grue = false;
      sauvegarde.gens({});
      o.monde?.(recit, travail);
      recit.meteo({ cover: 0.28, pluie: 0, vent: 0.6, ...o.ciel });
      recit.heure(lerp(...D.heure, travail.k), true);
      recit.vitesseHeure = 0;
      recit.pret();
      travail.ref = val(o.ref, recit);
      if (o.B) {
        travail.B = banc(recit, ...val(o.B, recit), o.tronc);
      }

      if (o.B2) {
        travail.B2 = banc(recit, ...val(o.B2, recit), o.tronc);
      }

      o.place?.(recit, travail);
    },
  };
  return D;
}

/** Remplir une fosse de fondation : le mortier, les pierres, et on recommence. Ses gens ont rempli le reste ; il garde un pan, devant lui, où chaque seau et chaque pierre va à sa place et y reste (lits.js).
 *  o.A : l'auge ; o.tas : le sable et la chaux, comptés depuis l'auge ; o.tasP : les tas de pierres ; o.pan : ce pan. x et z0, où trouver le bord de la fosse qui regarde le midi, ou B, ce bord { x, z, a } ;
 *  y : le bas du premier lit ; murs(B) : ce qui est déjà bâti autour, bas : jusqu'où ; k et tient(it) : la pièce de l'ouvrage qu'on arrête à k pour laisser la place, les autres sont finies ;
 *  dedans(x, z) : la fosse, si ce n'est pas une tranchée ; degage : [x, z, r], le tas de terre qu'on a emmené.
 *  Ou bien la fosse est vide, et l'on y bâtit le pied des murs : pan.tour, les coins du bord dont on fait le tour ; pan.y, le gravier. On avance avec l'ouvrage. */
export function fonder(o) {
  const v = (x, R) => val(x, R);
  const g = (travail, x, z) => travail.recit.monde.habitants.ground(x, z);
  const p = o.pan;
  /**
   * Un point près du bord : u le long de la fosse, w en s'en éloignant ; j : là où en sont les
   * seaux (1) ou les pierres (2).
   */
  const pres = (travail, u, w, j = 1) => travail.L.en(travail.L.ici(j) + u, -w);
  const visee = (travail, j) => {
    const q = pres(travail, 0, -0.5, j);
    return [q[0], GND, q[1]];
  };

  /**
   * Sur le tour d'une fosse, la place n'est pas toujours libre devant l'ouvrage (une rampe, un
   * coin, un tas) : on prend la plus proche. L : des [u, w], du meilleur au moins bon.
   */
  const place = (travail, L, j) => {
    const joueur = travail.recit.joueur;
    for (const [u, w] of L) {
      const q = pres(travail, u, w, j);
      if (joueur.libre(...q, g(travail, ...q)) && hypot(q[0] - joueur.x, q[1] - joueur.z) > 0.95) {
        return q;
      }
    }

    return pres(travail, ...L[0], j);
  };

  const COTES = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4];
  const pan = [0, 0.5, -0.5, 1, -1, 1.5, -1.5];
  /** Sur le tour : d'où jeter la prochaine pierre, au plus près de là où l'on est. */
  const poste = (travail) => {
    const joueur = travail.recit.joueur;
    const [cx, , cz] = travail.L.milieu(travail.L.lot(2));
    const b = { s: 1e9 };
    let loin = 0;
    const essaie = (x, z, moi) => {
      const distance = hypot(x - cx, z - cz);
      const y = g(travail, x, z);
      const s = abs(distance - 1.15) * 1.4 + hypot(x - joueur.x, z - joueur.z) * 0.5;
      if (
        distance < 0.75 ||
        distance > 2.4 ||
        s >= b.s ||
        (!moi && !(joueur.libre(x, z, y) && (loin || joueur.droit(joueur.x, joueur.z, x, z))))
      ) {
        return;
      }

      Object.assign(b, { s, P: [x, z], d: distance });
    };

    essaie(joueur.x, joueur.z, 1);
    const bords = () => {
      for (const u of pan) {
        for (const w of [0.45, 0.8]) {
          essaie(...pres(travail, u, w, 2));
        }
      }
    };

    bords();
    if (!b.P) {
      loin = 1;
      bords();
      loin = 0;
    } // il est encore loin : la brouette l'attend là-bas

    for (let i = 0; i < 16; i++) {
      essaie(joueur.x + cos((i * PI) / 8) * 0.6, joueur.z + sin((i * PI) / 8) * 0.6);
    }

    const P = b.P || [joueur.x, joueur.z];
    return { P, but: [cx, cz], a: atan2(P[0] - cx, P[1] - cz), d: hypot(P[0] - cx, P[1] - cz) };
  };

  /** D'où l'on jette, et la brouette de pierres qui attend à côté, la roue vers la fosse. */
  const jet = (travail) => {
    const recit = travail.recit;
    const joueur = recit.joueur;
    const ok = (u) => {
      const P = pres(travail, u, 0.5);
      const y = g(travail, ...P);
      return joueur.libre(...P, y) && joueur.droit(joueur.x, joueur.z, ...P);
    };

    const U = p.tour ? 0 : pan.find(ok) || 0;
    const lot = travail.L.lot(2);
    const S = p.tour
      ? poste(travail)
      : { P: pres(travail, U, 0.5), but: pres(travail, U, -0.95), a: travail.L.B.a, d: 1.5 };
    const { P, a: angle, but } = S;
    const n = [sin(angle), cos(angle)];
    const t = [cos(angle), -sin(angle)];
    const h = g(travail, ...P);
    const Q = (c) => [P[0] + t[0] * c * 0.95 + n[0] * 0.45, P[1] + t[1] * c * 0.95 + n[1] * 0.45];
    const cote =
      travail.bq && hypot(travail.bq.x - Q(-1)[0], travail.bq.z - Q(-1)[1]) < 0.3
        ? -1
        : [1, -1].find((c) => joueur.libre(...Q(c), h)) || 1;
    const [x, z] = Q(cote);
    const w = angle + PI / 2;
    const B = (travail.bq ||= { q: 3, o: recit.chose('brouetteM3').pose(x, h, z, w), x, z });
    if (hypot(B.x - x, B.z - z) > 0.5) {
      const o = B.o;
      const X = B.x;
      const Z = B.z;
      B.x = x;
      B.z = z;
      recit
        .anime(0.3, (avancee) => {
          if (!o.mort) {
            o.pose(lerp(X, x, avancee), h, lerp(Z, z, avancee), w);
          }
        })
        .catch(() => {});
    }

    return {
      vise: [
        but[0],
        (p.tour ? travail.L.bas(travail.L.D.lots[lot].lit) + 0.05 : travail.L.suivant[1]) + 0.1,
        but[1],
      ],
      d: S.d,
      a: angle,
      g: h,
      cote,
      /** La prochaine pierre va plus loin : on fait un pas de côté. */
      loin: () => !!p.tour && travail.L.lot(2) !== lot,
      /** On prend une pierre dans la brouette. Vide, une autre arrive. */
      prend() {
        B.q--;
        const v = B.o;
        B.o = recit.chose(B.q ? 'brouetteM' + B.q : 'brouette').pose(x, h, z, w);
        recit.jette(v);
        if (B.q) {
          return;
        }

        B.q = 3;
        const o = B.o;
        const N = recit.chose('brouetteM3').montre(false);
        B.o = N;
        recit
          .attend(0.25)
          .then(() =>
            recit.anime(0.36, (avancee) => {
              if (N.mort) {
                return;
              }

              const e = 1.7 * (1 - avancee);
              N.montre(true).pose(x + n[0] * e, h, z + n[1] * e, w);
              if (!o.mort) {
                o.pose(x + t[0] * cote * 1.3 * avancee, h, z + t[1] * cote * 1.3 * avancee, w);
              }
            }),
          )
          .then(() => recit.jette(o))
          .catch(() => {});
      },
    };
  };

  return {
    heure: [8.4, 17.2],
    tableau: (travail) => [...pres(travail, 4, 3.55), travail.L.B.a - 1.28],
    ...o,
    jet,
    avance(recit, k, travail) {
      recit.sauvegarde.ouvrage(o.id, lerp(0.95, 0.99, k), { d: 1, eq: 0 });
      recit.sauvegarde.date(...o.date(k, recit));
    },
    pose(recit, travail) {
      const monde = recit.monde;
      const partie = recit.partie;
      partie.bel = 1;
      o.monde(recit, travail);
      recit.meteo({ cover: 0.32, pluie: 0, vent: 0.6, ...o.ciel });
      recit.heure(lerp(8.4, 17.2, travail.k), true);
      recit.vitesseHeure = 0;
      monde.fouilles.plein(p.dedans || ((x, z) => monde.fouilles.dist(x, z)), v(p.degage, recit));
      recit.pret();
      const X = v(p.x, recit);
      const B = p.tour ? null : p.B || { x: X, z: tranchee(monde, X, p.z0), a: 0 };
      monde.batiment.tiens(o.id, (it) => (p.tient(it) ? p.k : 2));
      recit.suit({
        ote() {
          monde.batiment.tiens(o.id);
          monde.fouilles.plein();
          this.mort = true;
        },
      });
      travail.L = recit
        .suit(
          new Lits(recit, {
            B,
            tour: p.tour,
            y: p.y,
            lits: o.n / (PAR * (p.tour ? PIED.tours * PIED.rangs : LOTS)),
            cadre: p.tour ? null : { murs: p.murs(B), haut: GND - 0.1, bas: p.bas },
          }),
        )
        .pose(floor(travail.t.f[1] / PAR), travail.t.f[2]);
      const [x, z] = v(o.A, recit);
      const A = (travail.A = { x, z, a: 0, y: monde.habitants.ground(x, z) });
      const [[sx, sz], [cx, cz]] = o.tas || [[-2.3, -0.3], [2.2, -0.2]];
      recit.chose('auge').pose(x, A.y, z, 0);
      travail.pate = recit.suit(
        new Tas(monde, {
          rx: 0.58,
          rz: 0.3,
          h: 0.2,
          a: [0.44, 0.34, 0.21],
          b: [0.84, 0.81, 0.74],
          carre: 1,
          part: 0.28,
          mele: 1,
          seed: 3,
        }),
      );
      travail.pate.pose(x, A.y + 0.1, z, 0).haut(0.18);
      recit
        .suit(
          new Tas(monde, {
            rx: 0.72,
            rz: 0.64,
            h: 0.52,
            a: [0.44, 0.34, 0.21],
            b: [0.44, 0.34, 0.21],
            seed: 2,
          }),
        )
        .pose(x + sx, A.y, z + sz);
      recit
        .suit(
          new Tas(monde, {
            rx: 0.56,
            rz: 0.52,
            h: 0.38,
            a: [0.84, 0.81, 0.74],
            b: [0.84, 0.81, 0.74],
            part: 1,
            seed: 5,
          }),
        )
        .pose(x + cx, A.y, z + cz);
      travail.P = v(o.tasP, recit).map(([u, w], i) => {
        const hauteurSol = monde.habitants.ground(u, w);
        recit.chose('tasP').pose(u, hauteurSol, w, 0.1 * i);
        return [u, hauteurSol + 0.8, w];
      });
      o.place(recit, travail);
      if (travail.n < travail.N) {
        jet(travail);
      }
    },
    etapes: [
      gacheur((i) => [-1.1 + (i % 4) * 0.52, (-1.25 - floor(i / 4) * 0.5) * (o.seaux || 1)]),
      {
        nom: 'Prendre le seau',
        nom2: 'Verser',
        ic: 'main',
        porte: 1,
        par: PAR,
        but: 'Prenez un seau de mortier.',
        but2: 'Versez-le dans la fosse.',
        paie: 2,
        r: 1.7,
        r2: 2.1,
        ou: visee,
        fait: (recit, travail, P, q) => verser(recit, q, travail.L),
        aide: {
          ou: (travail) =>
            p.tour
              ? [
                  ...place(
                    travail,
                    COTES.map((u) => [u + 0.5, 0.6]),
                    1,
                  ),
                  pres(travail, 0, -0.5),
                ]
              : [...pres(travail, 1.78, -0.25), pres(travail, 0, -0.9)],
          porte: 'BUCKET',
          pose(recit, travail, acteur) {
            hold(acteur.p, PART.BUCKET);
            recit
              .attend(0.38)
              .then(() => hold(acteur.p, 0))
              .catch(() => {});
            coule(recit, travail.L, travail.L.seau(), [
              acteur.x + sin(acteur.p.a) * 0.55, acteur.y + 0.95, acteur.z + cos(acteur.p.a) * 0.55,
            ]);
          },
        },
      },
      {
        nom: 'Jeter une pierre',
        nomG: 'Jeter',
        ic: 'main',
        but: 'Le mortier attend ses pierres. Jetez-les dans la fosse.',
        paie: 2,
        r: 2.1,
        ou: visee,
        fait: jeter,
        aide: {
          par: PAR,
          source: (travail) => {
            const [x, z] = pres(travail, 0, 0, 2);
            let q = travail.P[0];
            let e = 1e9;
            for (const p of travail.P) {
              const distance = hypot(p[0] - x, p[2] - z);
              if (distance < e) {
                e = distance;
                q = p;
              }
            }

            return q;
          },
          charge_: (q) => 'brouetteM' + q,
          ou: (travail) => {
            if (!p.tour) {
              return [...pres(travail, -1.0, 2.7), pres(travail, -1.0, -3)];
            }

            const q = place(
              travail,
              COTES.flatMap((u) => [[u - 1, 2.8], [u - 1, 3.4]]),
              2,
            );
            return [...q, pres(travail, 0, -0.4, 2)];
          },
          /** La brouette bascule : ses pierres roulent l'une après l'autre, chacune à sa place. */
          pose(recit, travail, acteur, q, it) {
            const b = recit.chose('brouette').pose(it.x, it.y, it.z, it.a, 0, it.rz);
            const r = it.rz;
            const sinus = sin(acteur.p.a);
            const cosinus = cos(acteur.p.a);
            recit
              .attend(0.22)
              .then(() =>
                recit.anime(0.3, (avancee) => {
                  if (!b.mort) {
                    b.pose(it.x, lerp(it.y, acteur.y, avancee), it.z, it.a, 0, r * (1 - avancee));
                  }
                }),
              )
              .then(() => recit.jette(b))
              .catch(() => {});
            for (let i = 0; i < q; i++) {
              const j = travail.L.prend();
              const e = (i - (q - 1) / 2) * 0.22;
              const P = [
                acteur.x + sinus * 2.5 + cosinus * e, acteur.y + 0.5 + i * 0.1,
                acteur.z + cosinus * 2.5 - sinus * e,
              ];
              recit
                .attend(i * 0.13)
                .then(() => travail.L.lance(j, P, { a: acteur.p.a + i, saut: 0.16 }))
                .catch(() => {});
            }
          },
        },
      },
    ],
  };
}
