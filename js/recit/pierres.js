import * as THREE from 'three';
import { GND } from '../world/terrain.js';
import { Mason } from '../arch/builder.js';
import { clamp } from '../core/util.js';
const { PI, cos, sin, min, max, hypot, floor, round, atan2 } = Math;
const vecteur = new THREE.Vector3(0, 1, 0);

// Un ouvrage, pierre par pierre : lesquelles, et dans quel ordre. Une pierre posée par le joueur,
// c'est une pierre de plus dans le mur, à sa place exacte, et rien d'autre.
// Le modèle retient à quelle pierre appartient chaque sommet (Mason.suivi). Ici, on range ces
// pierres : par étages d'échafaudage, puis lit par lit, en faisant le tour ;
// ensuite les nervures de la voûte, ses voûtains, et les dalles du toit. Ce qui n'est pas une
// pierre à part (une moulure taillée dans un bloc, le blocage entre deux parements) vient avec sa
// voisine.

/** Hauteur d'un étage d'échafaudage (works.js). */
export const ETAGE = 1.9;
/** Le plancher de l'étage k ; 0 : le sol. */
export const plancher = (k) => GND + k * ETAGE;
/** Jusqu'où l'on pose sans monter plus haut : le lit arrive à la poitrine. */
export const portee = (k) => plancher(k) + 1.4;
/** L'étage le plus haut dont on ait besoin. */
export const HAUT = 5;
export const MUR = 0;
export const NERF = 1;
export const VOUTAIN = 2;
export const TOIT = 3;
/** Ce que l'ordre des pierres occupe dans l'avancement du modèle (0 à 1). */
const TOUT = 0.98;
/**
 * Une pierre se porte à deux bras : sa plus grande longueur (m), et son volume (m³). Les plus
 * grosses reprennent leur vraie taille en entrant dans le mur.
 */
const LONG = 0.8;
const VOLUME = 0.07;
/** Ce qu'est une pierre, d'après le moment où le maçon du modèle la pose. */
const famille = (key, t) =>
  /^ambWall/.test(key) || t < 8.99 ? MUR : t < 11.1 ? NERF : t < 15.9 ? VOUTAIN : TOIT;

/**
 * Les départs de la voûte sont pris dans le mur : taillés avec lui, on ne les pose pas. Pour chaque
 * pièce, la pierre noyée k et les blocs [pièce, pierre] qui la tiennent : ceux du mur ou, pour un
 * voûtain, ceux des nervures.
 */
function noyees(liste) {
  const X = liste.map((it) => {
    const { p, part } = it;
    const array = part.geo.attributes.position.array;
    const I = part.geo.index.array;
    const id = part.sid;
    const cosinus = cos(p.ang);
    const sinus = sin(p.ang);
    const T = part.loc.map((element) => ({
      fam: famille(p.key, element.t),
      t: [],
      lo: [1e9, 1e9, 1e9],
      hi: [-1e9, -1e9, -1e9],
    }));
    for (let t = 0; t < I.length; t += 3) {
      const u = T[id[I[t]]];
      const liste2 = [];
      for (let j = 0; j < 3; j++) {
        const v = I[t + j] * 3;
        const w = [
          cosinus * array[v] + sinus * array[v + 2] + p.x, array[v + 1] + p.y,
          cosinus * array[v + 2] - sinus * array[v] + p.z,
        ];
        liste2.push(w);
        for (let a = 0; a < 3; a++) {
          if (w[a] < u.lo[a]) {
            u.lo[a] = w[a];
          }

          if (w[a] > u.hi[a]) {
            u.hi[a] = w[a];
          }
        }
      }

      u.t.push(liste2);
    }

    return T;
  });
  const M = X.flatMap((element, i) =>
    element
      .map((u, rang) => ({ i, k: rang, u }))
      .filter((element2) => element2.u.fam <= NERF && element2.u.t.length),
  );
  const D = [0.3131, 0.8123, 0.4919];
  const vec = (a, b) => [
    a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
  ];
  const sca = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const moins = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dans = (q, u) => {
    for (let a = 0; a < 3; a++) {
      if (q[a] < u.lo[a] || q[a] > u.hi[a]) {
        return false;
      }
    }

    let compte = 0;
    for (const [a, b, c] of u.t) {
      const A = moins(a, q);
      const e = moins(b, a);
      const g = moins(c, a);
      const h = vec(D, g);
      const d = sca(e, h);
      if (d > -1e-9 && d < 1e-9) {
        continue;
      }

      const w = -sca(A, h) / d;
      if (w < 0 || w > 1) {
        continue;
      }

      const k = vec(e, A);
      const v = sca(D, k) / d;
      if (v < 0 || w + v > 1) {
        continue;
      }

      if (sca(g, k) / d > 0) {
        compte++;
      }
    }

    return compte & 1;
  };

  return X.map((element) => {
    const table = new Map();
    element.forEach((u, rang) => {
      if ((u.fam !== NERF && u.fam !== VOUTAIN) || !u.t.length) {
        return;
      }

      let A = 0;
      let B = 0;
      const qui = new Set();
      const pres = M.filter(
        ({ u: m }) =>
          m.fam < u.fam && m.lo.every((v, rang2) => v < u.hi[rang2] && m.hi[rang2] > u.lo[rang2]),
      );
      for (const [a, b, c] of u.t) {
        const n = vec(moins(b, a), moins(c, a));
        const distance = hypot(...n);
        if (distance < 0.004) {
          continue;
        }

        const q = [0, 1, 2].map((j) => (a[j] + b[j] + c[j]) / 3 + (n[j] / distance) * 0.012);
        const m = pres.filter((element2) => dans(q, element2.u));
        A += distance;
        if (m.length) {
          B += distance;
          for (const x of m) {
            qui.add(x);
          }
        }
      }

      if (A && B > 0.8 * A) {
        table.set(
          rang,
          [...qui].map((element2) => [element2.i, element2.k]),
        );
      }
    });
    return table;
  });
}

/** Trop petite, trop mince, ou taillée dans une autre : elle vient avec sa voisine. */
const seule = (q) => {
  const d = [q.s1 - q.s0, q.y1 - q.y0, q.d1 - q.d0];
  return !q.lie && min(...d) >= 0.03 && d[0] * d[1] * d[2] >= 0.009;
};

/** Les pierres de chaque pièce, et leur boîte dans le chantier. */
const boites = (liste, fam) =>
  liste.map(({ p, part }, i) => {
    const array = part.geo.attributes.position.array;
    const id = part.sid;
    const cosinus = cos(p.ang);
    const sinus = sin(p.ang);
    const Q = part.loc.map((element, rang) => ({
      i,
      k: rang,
      q: element,
      lo: [1e9, 1e9, 1e9],
      hi: [-1e9, -1e9, -1e9],
      fam: fam(p.key, element.t),
      ouest: /^ambWall/.test(p.key),
    }));
    for (let v = 0; v < id.length; v++) {
      const o = Q[id[v]];
      const x = array[v * 3];
      const z = array[v * 3 + 2];
      const w = [
        cosinus * x + sinus * z + p.x, array[v * 3 + 1] + p.y, cosinus * z - sinus * x + p.z,
      ];
      for (let a = 0; a < 3; a++) {
        if (w[a] < o.lo[a]) {
          o.lo[a] = w[a];
        }

        if (w[a] > o.hi[a]) {
          o.hi[a] = w[a];
        }
      }
    }

    for (const o of Q) {
      o.c = o.lo.map((v, rang) => (v + o.hi[rang]) / 2);
    }

    return Q;
  });
/**
 * Met G à la suite de liste : la plus proche d'abord, sans jamais laisser un lit en retard de plus
 * de pas ; on fait le tour, puis on revient par-dessus.
 */
const enfile = (liste, G, pas, der) => {
  while (G.length) {
    let bas = 1e9;
    let b = 0;
    let bs = 1e9;
    for (const o of G) {
      bas = min(bas, o.lo[1]);
    }

    for (let i = 0; i < G.length; i++) {
      const o = G[i];
      const h = o.lo[1] - bas;
      if (h > pas) {
        continue;
      }

      const s = hypot(o.c[0] - der[0], o.c[2] - der[2]) + h * 3;
      if (s < bs) {
        bs = s;
        b = i;
      }
    }

    const o = G.splice(b, 1)[0];
    der = o.c;
    o.rang = liste.length;
    liste.push(o);
  }

  return der;
};

/**
 * Une moulure vient avec le bloc où elle est taillée ; le blocage, quand tous les parements qui le
 * touchent sont là. Rend de[i][k], le rang de chaque pierre du modèle.
 */
function attache(liste, U, suivent, noyes) {
  const de = liste.map(({ part }) => new Int32Array(part.loc.length).fill(-1));
  for (const o of U) {
    de[o.i][o.k] = o.rang;
  }

  const ecart = (a, b) =>
    hypot(...[0, 1, 2].map((v) => max(0, a.lo[v] - b.hi[v], b.lo[v] - a.hi[v])));
  const P = liste.map((_, i) => U.filter((element) => element.i === i));
  suivent.sort((premier, second) => premier.fam - second.fam);
  for (const s of suivent) {
    let r = noyes?.[s.i].get(s.k);
    if (r) {
      de[s.i][s.k] = max(...r.map(([i, k]) => de[i][k]));
      if (de[s.i][s.k] >= 0) {
        continue;
      }
    }

    if (s.q.hote != null) {
      const trouve = P[s.i].find((element) => element.k === s.q.hote);
      if (trouve) {
        de[s.i][s.k] = trouve.rang;
        continue;
      }
    }

    r = -1;
    if (!s.q.lie) {
      for (const o of P[s.i]) {
        if (o.rang > r && o.fam === s.fam && o.lo[1] < s.hi[1] - 0.03 && ecart(s, o) < 0.05) {
          r = o.rang;
        }
      }
    }

    if (r < 0) {
      let bs = 1e9;
      for (const o of P[s.i]) {
        const e =
          ecart(s, o) * 6 +
          hypot(o.c[0] - s.c[0], o.c[1] - s.c[1], o.c[2] - s.c[2]) +
          (o.fam === (s.q.lie === 2 ? NERF : s.fam) ? 0 : 3);
        if (e < bs) {
          bs = e;
          r = o.rang;
        }
      }
    }

    de[s.i][s.k] = r;
  }

  return de;
}

/** Range les pierres de quelques pièces : L = [{ p: sa place dans le plan, part: sa géométrie suivie }].
 *  Rend U, les pierres à poser dans l'ordre ({ i: pièce, k: pierre, lo, hi, c: son milieu, fam, etage }), et de[i][k], le rang de chaque pierre du modèle. */
export function ranger(L) {
  const noyes = noyees(L);
  const vraies = [];
  const suivent = [];
  for (const Q of boites(L, famille)) {
    for (const o of Q) {
      (seule(o.q) && !noyes[o.i].has(o.k) ? vraies : suivent).push(o);
    }
  }

  for (const vraie of vraies) {
    let k = 0;
    if (vraie.fam) {
      k = HAUT;
    } else {
      while (k < HAUT && vraie.lo[1] >= portee(k)) {
        k++;
      }

      const f = vraie.q.f;
      if (!vraie.ouest && !f.ox && !f.oz && f.sx === 1) {
        k = max(k, 1);
      } // les colonnettes portent sur le sol de la chapelle, qu'on ne dame qu'une fois le premier tour fermé
    }

    vraie.etage = k;
  }

  const liste = [];
  let der = [44, 0, 4.2];
  const suite = (G, pas) => {
    der = enfile(liste, G, pas, der);
  };

  for (let k = 0; k <= HAUT; k++) {
    for (const ouest of k & 1 ? [true, false] : [false, true]) {
      suite(
        vraies.filter((vraie) => !vraie.fam && vraie.etage === k && vraie.ouest === ouest),
        0.3,
      );
    }
  }

  for (const [fam, pas] of [[NERF, 0.35], [VOUTAIN, 0.3], [TOIT, 0.1]]) {
    suite(
      vraies.filter((vraie) => vraie.fam === fam),
      pas,
    );
  }

  return { U: liste, de: attache(L, liste, suivent, noyes), suivent };
}

// ── Un pan dans un grand mur ─────────────────────────────────────────────────
/**
 * Taille une pièce du plan pour le joueur seul, pierre par pierre. dans(c, b, q, F) : la pierre est
 * déjà là (-1), à poser (0), ou pour plus tard (1), et alors on ne la garde pas. cl : ce qu'on a
 * répondu pour chacune.
 */
export function sienne(p, dans) {
  const suivi = Mason.suivi;
  Mason.suivi = true;
  let part;
  try {
    part = p.make().finish();
  } finally {
    Mason.suivi = suivi;
  }

  const { geo, sid, loc } = part;
  const array = geo.attributes.position.array;
  const I = geo.index.array;
  const liste = loc.map(() => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
  for (let v = 0; v < sid.length; v++) {
    const b = liste[sid[v]];
    for (let a = 0; a < 3; a++) {
      const w = array[v * 3 + a];
      if (w < b[a]) {
        b[a] = w;
      }

      if (w > b[a + 3]) {
        b[a + 3] = w;
      }
    }
  }

  const cl = loc.map((element, rang) => {
    if (!element || liste[rang][0] > 1e8) {
      return 1;
    }

    const h = element.hote != null && loc[element.hote] ? element.hote : rang;
    const b = liste[h];
    return dans(
      [0, 1, 2].map((a) => (b[a] + b[a + 3]) / 2),
      b,
      loc[h],
      part.forms,
    );
  });
  const rg = new Int32Array(loc.length).fill(-1);
  const liste2 = [];
  cl.forEach((c, rang) => {
    if (c < 1) {
      rg[rang] = liste2.length;
      liste2.push({ ...loc[rang], cl: c });
    }
  });
  for (const q of liste2) {
    if (q.hote != null) {
      q.hote = rg[q.hote] < 0 ? null : rg[q.hote];
    }
  }

  // seulement les sommets et les faces des pierres qu'on garde
  const m = new Int32Array(sid.length).fill(-1);
  let compte = 0;
  for (let v = 0; v < sid.length; v++) {
    if (rg[sid[v]] >= 0) {
      m[v] = compte++;
    }
  }

  const liste3 = [];
  for (let t = 0; t < I.length; t += 3) {
    if (m[I[t]] >= 0) {
      liste3.push(m[I[t]], m[I[t + 1]], m[I[t + 2]]);
    }
  }

  const geometrie = new THREE.BufferGeometry();
  const id = new Uint32Array(compte);
  for (let v = 0; v < m.length; v++) {
    if (m[v] >= 0) {
      id[m[v]] = rg[sid[v]];
    }
  }

  for (const cle in geo.attributes) {
    const a = geo.attributes[cle];
    const itemSize = a.itemSize;
    const constructor = new a.array.constructor(compte * itemSize);
    for (let v = 0; v < m.length; v++) {
      if (m[v] >= 0) {
        for (let c = 0; c < itemSize; c++) {
          constructor[m[v] * itemSize + c] = a.array[v * itemSize + c];
        }
      }
    }

    geometrie.setAttribute(cle, new THREE.BufferAttribute(constructor, itemSize, a.normalized));
  }

  geometrie.setIndex(
    new THREE.BufferAttribute(
      compte > 65535 ? Uint32Array.from(liste3) : Uint16Array.from(liste3),
      1,
    ),
  );
  geometrie.computeBoundingSphere();
  geometrie.computeBoundingBox();
  return {
    ...part,
    geo: geometrie,
    done: geometrie,
    coarse: geometrie,
    mid: null,
    panes: [],
    sid: id,
    loc: liste2,
  };
}

/**
 * Range les pierres d'un pan. etage(o) : d'où on la pose ; depart : le point d'où l'on commence.
 * vieux : celles qui sont déjà là.
 */
export function rangerPan(L, { etage, depart }) {
  const vraies = [];
  const suivent = [];
  const vieux = [];
  for (const Q of boites(L, () => MUR)) {
    for (const o of Q) {
      (o.q.cl < 0 ? vieux : seule(o.q) ? vraies : suivent).push(o);
    }
  }

  let der = depart;
  let h = 0;
  for (const vraie of vraies) {
    h = max(h, (vraie.etage = etage(vraie)));
  }

  const liste = [];
  for (let k = 0; k <= h; k++) {
    der = enfile(
      liste,
      vraies.filter((vraie) => vraie.etage === k),
      0.3,
      der,
    );
  }

  return { U: liste, de: attache(L, liste, suivent), suivent, vieux };
}

/**
 * Le milieu de la chapelle, et la ligne des échafaudages : de là partent les rayons où l'on se
 * tient.
 */
const MILIEU = [43.49, 0];
const ANNEAU = 4.17;
const COUCHANT = 42.08;
/**
 * Autour d'une pierre de voûte : reculs et hauteurs de l'œil essayés, du plus commode au moins
 * commode.
 */
const AUTOUR = [
  [0.95, 1.2], [0.95, 1.55], [0.95, 0.9], [0.6, 1.35], [1.05, 0.5], [0.6, 1.8], [1.3, 1.6],
  [1.15, 0.1], [0.35, 1.5], [1.4, 0.8], [1.1, -0.3],
];
const PRES = 0.32;

/** Carré de la distance de l'origine à la face posée en a, de côtés b et e. */
function loin(ax, ay, az, bx, by, bz, ex, ey, ez) {
  const bb = bx * bx + by * by + bz * bz;
  const be = bx * ex + by * ey + bz * ez;
  const ee = ex * ex + ey * ey + ez * ez;
  const ab = ax * bx + ay * by + az * bz;
  const ae = ax * ex + ay * ey + az * ez;
  const D = bb * ee - be * be;
  const d2 = (u, v) => {
    const x = ax + u * bx + v * ex;
    const y = ay + u * by + v * ey;
    const z = az + u * bz + v * ez;
    return x * x + y * y + z * z;
  };

  if (D > 1e-12) {
    const u = (be * ae - ee * ab) / D;
    const v = (be * ab - bb * ae) / D;
    if (u >= 0 && v >= 0 && u + v <= 1) {
      return d2(u, v);
    }
  }

  const c = bb - 2 * be + ee;
  const w = c > 0 ? clamp((ab + bb - ae - be) / c, 0, 1) : 0;
  return min(
    d2(bb > 0 ? clamp(-ab / bb, 0, 1) : 0, 0),
    d2(0, ee > 0 ? clamp(-ae / ee, 0, 1) : 0),
    d2(1 - w, w),
  );
}

/** D'où l'on pose la pierre o : l'œil (p), un bon mètre devant elle, du côté du vide, les pieds sur le plancher de son étage (y).
 *  Pour la voûte, on est dessus, debout sur le cintre ; pour le toit, sur les dalles déjà posées. */
export function poste(o) {
  const [x, y, z] = o.c;
  const dx = x - MILIEU[0];
  const dz = z - MILIEU[1];
  const distance = hypot(dx, dz);
  const angle = distance > 0.25 ? atan2(dx, dz) : 1.57;
  const ux = sin(angle);
  const uz = cos(angle);
  const en = (e, h, s = 1) => {
    const p = [x + ux * e * s, y + h, z + uz * e * s];
    return { p, y: p[1] - 1.6, v: [x, y, z], a: atan2(p[0] - x, p[2] - z) };
  };

  if (o.fam === TOIT) {
    return en(0.95, 1.25);
  }

  if (o.fam) {
    return en(0.85, 1.2, -1);
  }

  const s = plancher(o.etage);
  const part = clamp(o.hi[1] + 0.72, s + 1.1, s + (o.etage === HAUT ? 2.7 : 1.75));
  if (o.ouest) {
    return {
      p: [min(x - 1.25, COUCHANT) - (o.etage ? 0 : 0.3), part, z],
      y: s,
      v: [x, y, z],
      a: -Math.PI / 2,
    };
  }

  const g = max(o.hi[0] - o.lo[0], o.hi[1] - o.lo[1], o.hi[2] - o.lo[2]);
  const r = clamp(distance + 1.15 + 0.4 * max(0, g - 0.6), ANNEAU, o.etage ? 5.2 : 5.8); // les grosses, on les pose de plus loin
  return { p: [MILIEU[0] + ux * r, part, MILIEU[1] + uz * r], y: s, v: [x, y, z], a: angle };
}

/**
 * Les cintres dont ces pierres ont besoin : pour chaque arc du modèle, le rang de la première
 * pierre qui passe sa naissance.
 */
export function cintres(L, U) {
  return L.flatMap(({ p, part }, i) =>
    part.forms.map((form) => {
      const q = (o) =>
        o.i === i &&
        (form.kind === 'voute'
          ? o.fam === NERF
          : !o.fam &&
            o.q.f.ox === form.f.ox &&
            o.q.f.oz === form.f.oz &&
            o.q.f.sx === form.f.sx &&
            o.q.s1 > form.A.s - form.A.a - 0.5 &&
            o.q.s0 < form.A.s + form.A.a + 0.5 &&
            o.q.y1 > form.A.ys + 0.05 &&
            o.q.y0 < form.A.apex + 0.7);
      const rang = U.findIndex(q);
      const cosinus = cos(p.ang);
      const sinus = sin(p.ang);
      const [x, y, z] =
        form.kind === 'voute'
          ? [form.key.x, form.ys + 1, form.key.z]
          : [form.f.ox + form.f.sx * form.A.s, form.A.ys, form.f.oz + form.f.sz * form.A.s];
      return {
        f: form,
        i,
        r: rang,
        genre: form.kind === 'voute' ? 'voute' : form.A.a > 1 ? 'arc' : 'baie',
        c: [cosinus * x + sinus * z + p.x, y + p.y, cosinus * z - sinus * x + p.z],
        a: form.kind === 'voute' ? 0 : form.A.a,
      };
    }),
  ).sort((premier, second) => premier.r - second.r);
}

/** Les pierres d'un ouvrage du monde : on en prend une, on la pose, et elle se voit. */
export class Carriere {
  /**
   * o : un pan de mur (pan.js) : ses pièces L, déjà taillées pour lui, d'où l'on pose (poste), et
   * ce qu'il faut pour ranger. Rien : tout l'ouvrage id.
   */
  constructor(monde, id, o = null) {
    this.monde = monde;
    this.id = id;
    const batiment = monde.batiment;
    const liste = (this.L = o ? o.L : batiment.by[id]);
    if (!o) {
      for (const it of liste) {
        if (it.part.serre) {
          batiment.refais(it.part, it.p);
        }
      }
    } /* une pièce resserrée se retaille */

    const { U, de, suivent, vieux = [] } = o ? rangerPan(liste, o) : ranger(liste);
    const N = (this.N = U.length);
    this.poste = o?.poste || poste;
    this.U = U;
    this.suite = U.map((_, i) => i);
    this.n = 0;
    this.pris = new Set();
    this.la = new Uint8Array(N);
    this.F = cintres(liste, U);
    if (o) {
      this.F = this.boise(o);
    }

    for (const c of this.F) {
      c.w = monde.echafaudages.forms.find((form) => form.it === liste[c.i] && form.une === c.f);
    }

    // à chaque pierre ses sommets et ses faces
    /*
     * en main : la pierre et ses moulures ; le blocage qu'elle enferme se met en place avec elle,
     * mais ne se porte pas
     */
    const enMain = liste.map((element) => new Uint8Array(element.part.loc.length));
    for (const o of U) {
      enMain[o.i][o.k] = 1;
    }

    for (const s of suivent) {
      const o = U[de[s.i][s.k]];
      if (
        o.i !== s.i ||
        o.fam !== s.fam ||
        min(s.q.s1 - s.q.s0, s.q.y1 - s.q.y0, s.q.d1 - s.q.d0) < 0.03
      ) {
        continue;
      }

      if (
        s.q.hote === o.k ||
        s.lo.every((v, rang) => v > o.lo[rang] - 0.09 && s.hi[rang] < o.hi[rang] + 0.09)
      ) {
        enMain[s.i][s.k] = 1;
      }
    }

    const liste2 = [];
    this.V = U.map(() => []);
    this.T = U.map(() => []);
    this.tM = U.map(() => []);
    liste.forEach((element, i) => {
      const geo = element.part.geo;
      const id = element.part.sid;
      const array = geo.index.array;
      for (let v = 0; v < id.length; v++) {
        const s = de[i][id[v]];
        if (s < 0) {
          geo.attributes.aOrder.array[v] = 1;
        } // déjà là
        else {
          this.V[s].push(i, v);
        }
      }

      for (let t = 0; t < array.length; t += 3) {
        const k = id[array[t]];
        const s = de[i][k];
        if (s < 0) {
          if ((liste2[i] ||= new Map()).has(k)) {
            liste2[i].get(k).push(t);
          } else {
            liste2[i].set(k, [t]);
          }

          continue;
        }

        if (U[s].i !== i) {
          continue;
        }

        this.T[s].push(t);
        if (enMain[i][k]) {
          this.tM[s].push(t);
        }
      }
    });
    this.ordonne(0, N - 1);
    /* celles d'avant, tout autour : elles peuvent cacher la vue */
    this.vieux = vieux
      .filter((element) =>
        U.some((u) =>
          element.lo.every(
            (v, rang) => v < u.hi[rang] + 1.6 && element.hi[rang] > u.lo[rang] - 1.6,
          ),
        ),
      )
      .map((element) => ({
        i: element.i,
        lo: element.lo,
        hi: element.hi,
        T: liste2[element.i]?.get(element.k) || [],
      }));
    this.fond = vieux.length > 0;
  }

  /**
   * Dresse les cintres d'un pan, à la place de ceux de l'ouvrage : un par arc que le joueur ferme ;
   * ensemble : un seul pour des arcs l'un dans l'autre ; tot : avant la première pierre.
   */
  boise({ ensemble, tot, bois }) {
    const echafaudages = this.monde.echafaudages;
    let liste = this.F.filter((element) => element.r >= 0 && (!bois || bois(element.f)));
    this.autres = echafaudages.forms.filter((form) => this.L.includes(form.it));
    for (const autre of this.autres) {
      autre.tenu = 0;
    }

    const nombre = echafaudages.forms.length;
    this.L.forEach((element, i) => {
      const G = liste.filter((element2) => element2.i === i).map((element2) => element2.f);
      element.part.forms = ensemble ? G.sort((premier, second) => premier.A.a - second.A.a) : G;
      element.part.ensemble = !!ensemble;
      if (G.length) {
        echafaudages.addForm(element);
      }
    });
    this.miens = echafaudages.forms.slice(nombre);
    if (ensemble && liste.length) {
      liste = [
        {
          ...liste.find((element) => element.f === this.L[liste[0].i].part.forms[0]),
          r: min(...liste.map((element) => element.r)),
          a: max(...liste.map((element) => element.a)),
          genre: 'arc',
        },
      ];
    }

    if (tot) {
      for (const f of liste) {
        f.r = 0;
      }
    }

    return liste;
  }

  /** Écrit dans le modèle la place des pierres de rang a à b. */
  ordonne(a, b) {
    const ensemble = new Set();
    for (let r = a; r <= b; r++) {
      const liste = this.V[this.suite[r]];
      const o = round(((r + 0.5) / this.N) * TOUT * 65535);
      for (let q = 0; q < liste.length; q += 2) {
        this.L[liste[q]].part.geo.attributes.aOrder.array[liste[q + 1]] = o;
        ensemble.add(liste[q]);
      }
    }

    for (const i of ensemble) {
      this.L[i].part.geo.attributes.aOrder.needsUpdate = true;
    }
  }

  /** Ce qui porte la pierre s : celles de dessous. */
  dessous(s) {
    const o = this.U[s];
    if (!o.sous) {
      o.sous = [];
      for (let u = 0; u < s; u++) {
        const q = this.U[u];
        if (
          q.hi[0] > o.lo[0] + 0.02 &&
          q.lo[0] < o.hi[0] - 0.02 &&
          q.hi[2] > o.lo[2] + 0.02 &&
          q.lo[2] < o.hi[2] - 0.02 &&
          q.lo[1] < o.lo[1] &&
          q.hi[1] > o.lo[1] - 0.12
        ) {
          o.sous.push(u);
        }
      }
    }

    return o.sous;
  }

  /** Les n premières sont déjà en place. */
  commence(nombre) {
    this.n = nombre;
    for (let p = 0; p < nombre; p++) {
      this.la[this.suite[p]] = 1;
    }
  }

  /** Peut-on poser la pierre s : ce qui la porte est-il là ? */
  tient(s) {
    return this.dessous(s).every((u) => this.la[u]);
  }

  /**
   * Prend la prochaine pierre à poser, avant le rang fin. loin : [x, z], là où quelqu'un travaille
   * déjà ; on en choisit une un peu plus loin.
   */
  prend(fin, loin = null) {
    const suite = this.suite;
    const libre = (p) => !this.pris.has(suite[p]);
    const porte = (p) => {
      const D = this.dessous(suite[p]);
      for (let q = this.n; q < p; q++) {
        if (D.includes(suite[q])) {
          return false;
        }
      }

      return true;
    };

    let b = -1;
    for (let p = this.n; p < min(fin, this.n + (loin ? 22 : 5)); p++) {
      if (libre(p) && porte(p)) {
        if (b < 0) {
          b = p;
        }

        const c = this.U[suite[p]].c;
        if (!loin || hypot(c[0] - loin[0], c[2] - loin[1]) > 1.9) {
          b = p;
          break;
        }
      }
    }

    if (b < 0) {
      for (let p = this.n; p < fin && b < 0; p++) {
        if (libre(p)) {
          b = p;
        }
      }
    }

    if (b < 0) {
      return -1;
    }

    this.pris.add(suite[b]);
    return suite[b];
  }

  rend(s) {
    this.pris.delete(s);
  }

  /**
   * D'où l'on pose la pierre s : là où rien ne la cache, ni un mur, ni le bois d'un cintre, au plus
   * près de la place der qu'on quitte.
   */
  oeil(s, der = null) {
    const G = this.cherche(s, der);
    for (;;) {
      const r = G.next();
      if (r.done) {
        return r.value;
      }
    }
  }

  /** La même chose, une place à la fois : entre deux, on rend la main. */
  *cherche(s, der = null) {
    const o = this.U[s];
    const Q = this.poste(o);
    const [x, y, z] = o.c;
    const liste = [Q.p];
    const sol = o.fam ? 0 : Q.y;
    const distance = hypot(Q.p[0] - x, Q.p[2] - z);
    const a0 = Q.a;
    const tour = (angle, l, h) => liste.push([x + sin(angle) * l, y + h, z + cos(angle) * l]);
    if (o.fam) {
      for (const [l, h] of AUTOUR) {
        for (const a of [0, 0.8, -0.8, 1.57, -1.57, 2.4, -2.4, 3.14]) {
          tour(a0 + a, l, h);
        }
      }
    } else {
      for (const [a, h] of [
        [0.45, 0], [-0.45, 0], [0, 0.35], [0.45, 0.35], [-0.45, 0.35], [0.9, 0.1], [-0.9, 0.1],
        [0, 0.7], [0.9, 0.5], [-0.9, 0.5],
      ]) {
        tour(a0 + a, distance, min(Q.p[1] - y + h, sol + 2.75 - y));
      }
    }

    let b = Q.p;
    let bs = 1e9;
    const W = liste
      .map((p, i) => [
        p,
        i * 0.04 + (der ? min(3, hypot(p[0] - der[0], p[1] - der[1], p[2] - der[2])) * 0.35 : 0),
      ])
      .sort((premier, second) => premier[1] - second[1]);
    for (const [p, l] of W) {
      if (l >= bs) {
        break;
      }

      const n = this.gene(p, o, (bs - l) / 3);
      if (l + n * 3 < bs) {
        bs = l + n * 3;
        b = p;
      }

      yield;
    }

    return b === Q.p ? Q : { ...Q, p: b, a: atan2(b[0] - x, b[2] - z) };
  }

  /**
   * Les faces d'une pierre, dans le chantier : centre, normale, aire ; les plus grandes d'abord.
   */
  faces(s) {
    if (this.fs === s) {
      return this.fF;
    }

    const it = this.L[this.U[s].i];
    const geo = it.part.geo;
    const array = geo.attributes.position.array;
    const I = geo.index.array;
    const cosinus = cos(it.p.ang);
    const sinus = sin(it.p.ang);
    const M = (v) => [cosinus * v[0] + sinus * v[2], v[1], cosinus * v[2] - sinus * v[0]];
    const liste = [];
    for (const t of this.T[s]) {
      const [a, b, c] = [0, 1, 2].map((k) => {
        const v = I[t + k] * 3;
        return [array[v], array[v + 1], array[v + 2]];
      });
      const u = b.map((v, i) => v - a[i]);
      const w = c.map((v, i) => v - a[i]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const distance = hypot(...n);
      if (distance < 0.004) {
        continue;
      }

      const m = M([0, 1, 2].map((i) => (a[i] + b[i] + c[i]) / 3));
      liste.push({
        c: [m[0] + it.p.x, m[1] + it.p.y, m[2] + it.p.z],
        n: M(n.map((v) => v / distance)),
        a: distance / 2,
      });
    }

    this.fs = s;
    return (this.fF = liste.sort((premier, second) => second.a - premier.a).slice(0, 24));
  }

  /**
   * Ce qui est à portée de regard autour de la pierre o : les pierres déjà posées, et du bois des
   * cintres les seules faces proches.
   */
  autour(o) {
    if (this.as === o.rang && this.an === this.n) {
      return this.aL;
    }

    const R = 2.2;
    const liste = [];
    for (let r = 0; r < this.n; r++) {
      const u = this.U[this.suite[r]];
      if (o.c.every((v, i) => u.lo[i] < v + R && u.hi[i] > v - R)) {
        liste.push({ u, geo: this.L[u.i].part.geo, T: this.T[this.suite[r]] });
      }
    }

    for (const u of this.vieux) {
      if (o.c.every((v, i) => u.lo[i] < v + R && u.hi[i] > v - R)) {
        liste.push({ u, geo: this.L[u.i].part.geo, T: u.T });
      }
    }

    for (const f of this.F) {
      if (f.w?.tenu > 0.01) {
        const { p } = this.L[f.i];
        const cosinus = cos(p.ang);
        const sinus = sin(p.ang);
        const geo = f.w.m.geometry;
        const array = geo.attributes.position.array;
        const I = geo.index.array;
        const dx = o.c[0] - p.x;
        const dz = o.c[2] - p.z;
        const q = [cosinus * dx - sinus * dz, o.c[1] - p.y, cosinus * dz + sinus * dx];
        const liste2 = [];
        liste2.i = f.i;
        for (let t = 0; t < I.length; t += 3) {
          let ok = 1;
          for (let a = 0; a < 3 && ok; a++) {
            const x = array[I[t] * 3 + a];
            const y = array[I[t + 1] * 3 + a];
            const z = array[I[t + 2] * 3 + a];
            if (min(x, y, z) > q[a] + R || max(x, y, z) < q[a] - R) {
              ok = 0;
            }
          }

          if (ok) {
            liste2.push(t);
          }
        }

        if (liste2.length) {
          liste.push({ geo, T: liste2 });
        }
      }
    }

    this.as = o.rang;
    this.an = this.n;
    return (this.aL = liste);
  }

  /**
   * Ce qui gêne la vue de p vers la pierre o : jusqu'à 3 selon la part cachée des faces qu'elle
   * nous tourne, 2 par chose collée au visage. On s'arrête à assez.
   */
  gene(p, o, assez = 1e9) {
    const liste = this.faces(o.rang)
      .filter(
        (element) =>
          (p[0] - element.c[0]) * element.n[0] +
            (p[1] - element.c[1]) * element.n[1] +
            (p[2] - element.c[2]) * element.n[2] >
          0.25 * hypot(p[0] - element.c[0], p[1] - element.c[1], p[2] - element.c[2]),
      )
      .slice(0, 6)
      .map((element) => element.c);
    const pas = 3 / liste.length;
    if (!liste.length) {
      return 3;
    }

    const lo = [0, 1, 2].map((i) => min(p[i], ...liste.map((b) => b[i])));
    const hi = [0, 1, 2].map((i) => max(p[i], ...liste.map((b) => b[i])));
    const vu = liste.map(() => 0);
    let n = 0;
    const V = this.L.map((element) => {
      const cosinus = cos(element.p.ang);
      const sinus = sin(element.p.ang);
      const v = (x, y, z) => [cosinus * x - sinus * z, y, cosinus * z + sinus * x];
      return {
        q: v(p[0] - element.p.x, p[1] - element.p.y, p[2] - element.p.z),
        D: liste.map((b) => v(b[0] - p[0], b[1] - p[1], b[2] - p[2])),
      };
    });
    /** Un solide, donné par ses faces : touche-t-il l'œil ? coupe-t-il les regards ? */
    const solide = (geo, T, { q, D }) => {
      const array = geo.attributes.position.array;
      const I = geo.index.array;
      const nombre = T ? T.length : I.length / 3;
      let pres = 0;
      for (let u = 0; u < nombre; u++) {
        const t = T ? T[u] : u * 3;
        const a = I[t] * 3;
        const b = I[t + 1] * 3;
        const e = I[t + 2] * 3;
        const ax = array[a] - q[0];
        const ay = array[a + 1] - q[1];
        const az = array[a + 2] - q[2];
        const bx = array[b] - array[a];
        const by = array[b + 1] - array[a + 1];
        const bz = array[b + 2] - array[a + 2];
        const ex = array[e] - array[a];
        const ey = array[e + 1] - array[a + 1];
        const ez = array[e + 2] - array[a + 2];
        if (!pres && loin(ax, ay, az, bx, by, bz, ex, ey, ez) < PRES * PRES) {
          pres = 1;
          n += 2;
        }

        for (let j = 0; j < D.length; j++) {
          if (!vu[j]) {
            const [dx, dy, dz] = D[j];
            const hx = dy * ez - dz * ey;
            const hy = dz * ex - dx * ez;
            const hz = dx * ey - dy * ex;
            const det = bx * hx + by * hy + bz * hz;
            if (det > -1e-9 && det < 1e-9) {
              continue;
            }

            const f = 1 / det;
            const w = -(ax * hx + ay * hy + az * hz) * f;
            if (w < 0 || w > 1) {
              continue;
            }

            const gx = az * by - ay * bz;
            const gy = ax * bz - az * bx;
            const gz = ay * bx - ax * by;
            const v = (dx * gx + dy * gy + dz * gz) * f;
            if (v < 0 || w + v > 1) {
              continue;
            }

            const l = (ex * gx + ey * gy + ez * gz) * f;
            if (l > 0 && l < 0.96) {
              vu[j] = 1;
              n += pas;
            }
          }
        }

        if (n >= assez) {
          return;
        }
      }
    };

    for (const { u, geo, T } of this.autour(o)) {
      if (n >= assez) {
        break;
      }

      let ok = 1;
      if (u) {
        for (let i = 0; i < 3; i++) {
          if (u.lo[i] > hi[i] + PRES || u.hi[i] < lo[i] - PRES) {
            ok = 0;
          }
        }
      }

      if (ok) {
        solide(geo, T, V[u ? u.i : T.i]);
      }
    }

    return n;
  }

  /** La pierre s est à sa place. */
  pose(s) {
    const rang = this.suite.indexOf(s);
    this.pris.delete(s);
    this.la[s] = 1;
    if (rang > this.n) {
      this.suite.splice(rang, 1);
      this.suite.splice(this.n, 0, s);
      this.ordonne(this.n, rang);
    }

    this.n++;
  }

  /** Montre ce qui est posé ; k < 1 : la dernière descend encore à sa place. */
  montre(k = 1) {
    const N = this.N;
    const v = ((this.n - (1 - k) * 0.5) / N) * TOUT;
    for (const it of this.L) {
      it.pas = k < 1 ? (0.5 / N) * TOUT : 1e-5;
    }

    this.monde.batiment.tiens(this.id, (it) =>
      this.L.includes(it) ? (this.n ? v : this.fond ? (0.2 / N) * TOUT : 0) : undefined,
    );
  }

  /**
   * La pierre s toute seule, autour de son milieu, pour la tenir en main ; a : le cap de sa pièce.
   */
  forme(s) {
    const o = this.U[s];
    const it = this.L[o.i];
    const geo = it.part.geo;
    const array = geo.index.array;
    const table = new Map();
    const liste = [];
    for (const t of this.tM[s]) {
      for (let k = 0; k < 3; k++) {
        const v = array[t + k];
        let j = table.get(v);
        if (j == null) {
          table.set(v, (j = table.size));
        }

        liste.push(j);
      }
    }

    const geometrie = new THREE.BufferGeometry();
    const V = [...table.keys()];
    for (const q of ['position', 'normal', 'aEdge', 'aInfo']) {
      const a = geo.attributes[q];
      const itemSize = a.itemSize;
      const constructor = new a.array.constructor(V.length * itemSize);
      V.forEach((v, j) => {
        for (let c = 0; c < itemSize; c++) {
          constructor[j * itemSize + c] = a.array[v * itemSize + c];
        }
      });
      geometrie.setAttribute(q, new THREE.BufferAttribute(constructor, itemSize, a.normalized));
    }

    const p = it.p;
    const cosinus = cos(p.ang);
    const sinus = sin(p.ang);
    const X = o.c[0] - p.x;
    const Z = o.c[2] - p.z;
    const c = [cosinus * X - sinus * Z, o.c[1] - p.y, cosinus * Z + sinus * X];
    const P = geometrie.attributes.position.array;
    const gr = it.m.matrixWorld.elements[9];
    for (let i = 0; i < P.length; i++) {
      P[i] -= c[i % 3];
    }

    {
      const aInfo = geometrie.attributes.aInfo;
      for (let i = 0; i < V.length; i++) {
        aInfo.array[i * aInfo.itemSize] = floor(
          ((aInfo.array[i * aInfo.itemSize] / 255 + gr * 7.137) % 1) * 255,
        );
      }
    } // la même teinte que dans le mur

    geometrie.setIndex(liste);
    geometrie.computeBoundingSphere();
    geometrie.computeBoundingBox();
    return { g: geometrie, a: p.ang, graine: gr };
  }

  /**
   * La pierre s comme on la porte : bien d'aplomb, en long devant soi, pas plus grosse que deux
   * bras n'en tiennent. demi : ses demi-côtés ; q, p, e : le cap, la place et l'agrandissement qui
   * la remettent dans le mur.
   */
  porte(s) {
    const o = this.U[s];
    const F = this.forme(s);
    const geometrie = F.g;
    const position = geometrie.attributes.position;
    const normal = geometrie.attributes.normal;
    const ang = new THREE.Quaternion().setFromAxisAngle(vecteur, F.a);
    const T = ang.clone();
    const v = new THREE.Vector3();
    if (o.fam) {
      /* un voûtain, une dalle : on les porte à plat */ const L = this.faces(s);
      const r = L[0].n;
      const vecteur3 = new THREE.Vector3();
      for (const f of L) {
        if (f.n[0] * r[0] + f.n[1] * r[1] + f.n[2] * r[2] > 0.7) {
          vecteur3.add(v.set(...f.n).multiplyScalar(f.a));
        }
      }

      vecteur3.normalize();
      if (vecteur3.y < 0) {
        vecteur3.negate();
      }

      T.premultiply(new THREE.Quaternion().setFromUnitVectors(vecteur3, vecteur));
    }

    const liste = [];
    for (let i = 0; i < position.count; i++) {
      liste.push(v.fromBufferAttribute(position, i).applyQuaternion(T).toArray());
    }

    let b = null;
    let bs = 1e9;
    for (let k = 0; k < 60; k++) {
      const t = (k * PI) / 60;
      const cosinus = cos(t);
      const i = sin(t);
      const lo = [1e9, 1e9, 1e9];
      const hi = [-1e9, -1e9, -1e9];
      for (const [x, y, z] of liste) {
        const w = [cosinus * x + i * z, y, cosinus * z - i * x];
        for (let a = 0; a < 3; a++) {
          if (w[a] < lo[a]) {
            lo[a] = w[a];
          }

          if (w[a] > hi[a]) {
            hi[a] = w[a];
          }
        }
      }

      const A = (hi[0] - lo[0]) * (hi[2] - lo[2]);
      if (A < bs - 1e-6) {
        bs = A;
        b = { t, lo, hi };
      }
    }

    if (b.hi[0] - b.lo[0] < b.hi[2] - b.lo[2]) {
      const { t, lo, hi } = b;
      b = { t: t + PI / 2, lo: [lo[2], lo[1], -hi[0]], hi: [hi[2], hi[1], -lo[0]] };
    }

    const B = new THREE.Quaternion().setFromAxisAngle(vecteur, b.t).multiply(T);
    const D = [0, 1, 2].map((a) => b.hi[a] - b.lo[a]);
    const vecteur2 = new THREE.Vector3(...[0, 1, 2].map((a) => (b.hi[a] + b.lo[a]) / 2));
    const e = min(1, LONG / max(...D), Math.cbrt(VOLUME / (D[0] * D[1] * D[2])));
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyQuaternion(B).sub(vecteur2).multiplyScalar(e);
      position.setXYZ(i, v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyQuaternion(B);
      normal.setXYZ(i, v.x, v.y, v.z);
    }

    geometrie.computeBoundingSphere();
    geometrie.computeBoundingBox();
    const q = ang.multiply(B.clone().invert());
    return {
      s,
      g: geometrie,
      graine: F.graine,
      info: [...geometrie.attributes.aInfo.array.slice(0, 4)],
      demi: D.map((d) => (d * e) / 2),
      q,
      p: vecteur2
        .applyQuaternion(q)
        .add(v.set(...o.c))
        .toArray(),
      e: 1 / e,
    };
  }

  /** On rend tout au chantier. */
  lache() {
    const { echafaudages: W, batiment: B, rendu } = this.monde;
    for (const it of this.L) {
      delete it.pas;
    }

    for (const f of this.F) {
      if (f.w) {
        f.w.tenu = null;
      }
    }

    if (this.miens) {
      for (const mien of this.miens) {
        rendu.remove(mien.m);
      }

      W.forms = W.forms.filter((form) => !this.miens.includes(form));
      for (const autre of this.autres) {
        autre.tenu = null;
      }
    }

    B.tiens(this.id, null);
    if (this.miens) {
      for (const it of this.L) {
        B.prete(it);
      }
    }
  }
}
