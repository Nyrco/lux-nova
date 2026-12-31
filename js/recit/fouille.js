import * as THREE from 'three';
import { Travail } from './travail.js';
import { Charge, hautCharge } from '../world/brouette.js';
import { Terre, FOSSE, NMOTTES, auBord, motteGeo, combleGeo, terreLibre } from '../world/terre.js';
import { Chose, prises, quat } from './objets.js';
import { OEIL, ecart } from './marche.js';
import { fil, recule, voit } from './mouvement.js';
import { hold } from '../world/people.js';
import { GND } from '../world/terrain.js';
import { clamp, damp, lerp } from '../core/util.js';
import { REGLAGES_OUTILS } from '../reglages-outils.js';
const { PI, sin, cos, abs, min, max, hypot, atan2, random, floor } = Math;

// Creuser à la main. Un coup de bêche ôte une motte de terre, là où l'on regarde ; elle vole dans
// le panier, et le panier se vide sur le tas.
// Chaque coup prend peu, mais vite, et le regard reste libre : on garde le bouton appuyé, et l'on
// creuse où l'on pose les yeux.
// On ouvre ainsi toute la fosse de la chapelle, lit par lit. Le métier ne change pas : ce sont les
// outils qui deviennent meilleurs, puis les bras plus nombreux.

const LETTRES = [
  '', '', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze', 'Douze',
  'Treize', 'Quatorze', 'Quinze', 'Seize',
];
const mottes = (n) => `${n === 1 ? 'Une' : LETTRES[n] || n} motte${n > 1 ? 's' : ''}`;
/** Ce que dure un coup de bêche, en secondes, quand rien ne l'accélère. */
const COUP = 0.95;
/** Combien de mottes font un denier : quatre creusées, ou quatre versées. */
export const LOT = 4;
/**
 * Les outils du taillandier, d'après js/reglages-outils.js. n : mottes par coup de bêche, ou mottes
 * par panier ; v : durée d'un coup, 1 = COUP.
 */
export function outillage(r) {
  const nb = (v, a, b) => clamp(+v || a, a, b);
  const prix = (o) => Math.round(nb(o.prix, 1, 9999));
  const n = (o, m) => Math.round(nb(o.mottes, 1, m));
  const v = (o) => nb(o.secondes, 0.5, 10) / COUP;
  const vite = (o, avant) => (v(o) < v(avant) ? ', et plus vite.' : '.');
  const beche = (type, nom, o, avant) => ({
    type,
    n: n(o, 12),
    v: v(o),
    prix: prix(o),
    nom,
    dit: `${mottes(n(o, 12))} de terre d’un coup${vite(o, avant)}`,
  });
  return {
    beche: [
      { type: 'beche', n: n(r.beche, 12), v: v(r.beche) },
      beche('beche1', 'Bêche au fer large', r.becheFerLarge, r.beche),
      beche('beche2', 'Bêche au fer trempé', r.becheFerTrempe, r.becheFerLarge),
    ],
    panier: [
      { type: 'panier', n: n(r.panier, 200) },
      {
        type: 'panier1',
        n: n(r.grandeCorbeille, 200),
        prix: prix(r.grandeCorbeille),
        nom: 'Grande corbeille',
        dit: `${mottes(n(r.grandeCorbeille, 200))} de terre à chaque voyage.`,
      },
      {
        type: 'brouette',
        n: n(r.brouette, 200),
        prix: prix(r.brouette),
        nom: 'Brouette',
        dit: `${mottes(n(r.brouette, 200))}, et une roue pour les porter.`,
      },
    ],
  };
}

export const OUTILS = outillage(REGLAGES_OUTILS);
export const outil = (recit, k) => OUTILS[k][recit.partie.outils?.[k] || 0];
/**
 * Ceux qu'on engage : ce qu'ils mettent dans leur panier, ce qu'ils ôtent d'une pelletée, et leur
 * entrain.
 */
const AIDE = { panier: 24, coup: 3, vite: 1.92 };
const BIAIS = 0.46;
const POUSSE = [0.3, 0.22, 0.13];
const quaternion = new THREE.Quaternion();
const vecteur = new THREE.Vector3(0, 1, 0);
const vecteur2 = new THREE.Vector3();
let gM = null;
let gB = null;
const table = {};
/**
 * La terre dans un panier : c, son échelle ; o, sa place ; h, ce dont elle baisse quand il est vide
 * ; r, sa largeur au fond ; bord, la hauteur où elle tombe.
 */
const DANS = {
  panier: { c: [1, 1, 1], o: [0, 0, 0], h: 0.175, r: 0.8, bord: 0.25, larg: 0.2 },
  panier1: { c: [1.32, 1.32, 1.32], o: [0, 0, 0], h: 0.24, r: 0.8, bord: 0.33, larg: 0.28 },
  brouette: { bord: 0.6, larg: 0.3 },
};
const comble = (k) =>
  (table[k] ||= (() => {
    const geometrie = combleGeo();
    const position = geometrie.attributes.position;
    const d = DANS[k];
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(
        i,
        position.getX(i) * d.c[0] + d.o[0],
        position.getY(i) * d.c[1] + d.o[1],
        position.getZ(i) * d.c[2] + d.o[2],
      );
    }

    geometrie.computeBoundingSphere();
    geometrie.computeBoundingBox();
    return geometrie;
  })());

/** Remet la terre comme on l'a laissée. */
/** plein : la fosse est finie de creuser (1), ou la terre y est remise (2). */
export function terrain(R, plein = 0) {
  const fosse = R.partie.fosse;
  const t = R.suit(
    new Terre(
      R.monde,
      plein > 1 ? '' : plein ? '9'.repeat(999) : fosse?.l || '',
      plein > 1 ? 0 : plein ? NMOTTES : fosse?.v || 0,
    ),
  );
  if (plein > 1) {
    t.remet();
  }

  R.terre = t;
  R.chaque((dt) => t.maj(min(dt, 0.05)));
  return t;
}

const PELLE = (l) => ({
  d: { g: [0, 1.12, 0], ax: [1, 0, 0], dn: [0.1, -0.35, 1] },
  g: {
    g: [0, lerp(0.8, 0.56, l), 0],
    ax: [0, 1, 0],
    gl: 1.0 - lerp(0.8, 0.56, l) /* elle remonte le manche quand on va loin */,
  },
});

/** La bêche en main, et la motte qu'elle porte. */
class Beche {
  constructor(recit, type, gros = 1) {
    this.recit = recit;
    this.type = type;
    this.gros = gros;
    this.o = recit.chose(type);
    this.mo = recit.suit(
      new Chose(
        recit.monde,
        (gM ||= motteGeo(9, 0.116, 0.066, 0.13, 14, 9, -0.55, 1.6)),
        terreLibre(),
      ),
    );
    this.mo.montre(false);
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.a = 0;
    this.rx = -0.3;
    this.ro = 0;
    this.l = 0;
    this.k = 0;
    this.bas = 1;
    this.pret = false;
    this.sert = 0;
  }

  /**
   * La pointe en (x, y, z), le manche vers le joueur : a, l'angle ; rx, la pente ; ro, le tour du
   * manche.
   */
  met(x, y, z, a, rx, ro = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.a = a;
    this.rx = rx;
    this.ro = ro;
    this.pret = true;
  }

  pose() {
    const o = this.o;
    const q = quat(this.rx, this.a + PI, 0).multiply(quaternion.setFromAxisAngle(vecteur, this.ro));
    o.montre(true).oriente(this.x, this.y, this.z, q);
    if (this.k > 0.01) {
      const elements = o.m.matrixWorld.elements;
      const u = 0.165;
      const v = 0.062;
      const g = this.k * this.gros;
      this.mo
        .montre(true)
        .oriente(
          elements[12] + elements[4] * u + elements[8] * v,
          elements[13] + elements[5] * u + elements[9] * v,
          elements[14] + elements[6] * u + elements[10] * v,
          q.multiply(quaternion.setFromAxisAngle(vecteur2.set(1, 0, 0), PI / 2)),
          vecteur2.set(g, g, g),
        );
    } else {
      this.mo.montre(false);
    }

    return prises(o, PELLE(this.l));
  }

  cache() {
    this.o.montre(false);
    this.mo.montre(false);
    this.pret = false;
    this.sert = 0;
  }

  ote() {
    this.recit.jette(this.o);
    this.recit.jette(this.mo);
  }
}

/** Le panier que l'on remplit : l'osier, ou la brouette, et la terre qui monte dedans. */
class Panier {
  constructor(recit, type, e = 0) {
    this.recit = recit;
    this.type = type;
    this.d = DANS[type];
    this.p = recit.chose(type);
    this.ch = type === 'brouette' ? new Charge(e) : null;
    this.t = recit.suit(
      this.ch
        ? new Chose(recit.monde, this.ch.geo, this.ch.mat)
        : new Chose(recit.monde, comble(type), terreLibre()),
    );
    this.e = e;
    this.x = this.y = this.z = this.a = 0;
  }

  pose(x, y, z, a = this.a) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.a = a;
    return this.oriente(x, y, z, quat(0, a, 0));
  }

  oriente(x, y, z, q, pente = 0) {
    const part = clamp(this.e);
    const d = this.d;
    this.p.oriente(x, y, z, q);
    if (this.ch) {
      this.ch.mise(part, pente);
      this.t.montre(part > 0.004).oriente(x, y, z, q);
      return this;
    }

    const point = vecteur2.set(0, 1, 0).applyQuaternion(q);
    const b = -(1 - part) * d.h - 0.012 * (1 - part);
    const l = lerp(d.r, 1, part);
    this.t
      .montre(part > 0.02)
      .oriente(x + point.x * b, y + point.y * b, z + point.z * b, q, vecteur2.set(l, 1, l));
    return this;
  }

  niveau(e) {
    this.e = e;
    return this.pose(this.x, this.y, this.z, this.a);
  }

  get haut() {
    return this.y + (this.ch ? hautCharge(this.e) : this.d.bord * (0.25 + 0.75 * this.e));
  }

  ote() {
    this.recit.jette(this.p);
    this.recit.jette(this.t);
    this.ch?.ote();
  }
}

/** Un panier plein, qu'on pose, qu'on prend, qu'on porte. q : les mottes qu'il contient. */
class Plein extends Chose {
  constructor(M, type, q) {
    super(M, type);
    this.q = q;
    this.t =
      type === 'brouette'
        ? new Chose(M, (gB ||= new Charge(1)).geo, gB.mat)
        : new Chose(M, comble(type), terreLibre());
    this.t.m.matrixWorld = this.m.matrixWorld;
    this.t.m.ws = this.m.ws;
  }

  montre(b) {
    this.t.montre(b);
    return super.montre(b);
  }

  ote() {
    this.t.ote();
    super.ote();
  }
}

/** Une motte lancée vers un panier : elle y tombe. */
const lance = (t, x, y, z, pan, s, travail = 0.5) => {
  const angle = random() * 6.28;
  const rayon = random() * pan.d.larg * 0.6;
  const X = pan.x + cos(angle) * rayon;
  const Z = pan.z + sin(angle) * rayon;
  const haut = pan.haut;
  t.jette(x, y, z, (X - x) / travail, (haut - y) / travail + 4.9 * travail, (Z - z) / travail, s, {
    x: pan.x,
    z: pan.z,
    r: pan.d.larg + 0.06,
    y: haut,
  });
};

// ── Un coup de bêche ─────────────────────────────────────────────────────────
/**
 * Ôte les mottes L d'un seul geste : la lame entre, on tire le manche, et la terre part vers le
 * panier. pan : ce panier, rempli de e0 à e1.
 */
async function coup(recit, B, L, pan, e0, e1_, v) {
  const monde = recit.monde;
  const joueur = recit.joueur;
  const t = recit.terre;
  const [x, z] = t.milieu(L);
  const g = GND + t.haut(x, z);
  const angle = atan2(joueur.x - x, joueur.z - z);
  const sinus = sin(angle);
  const cosinus = cos(angle);
  const op = t.enleve(L, angle);
  const pas = recule(joueur, x, z, 0.78, 1.15);
  const travail = COUP * v;
  voit(joueur, x, g, z);
  const o = { x: B.x, y: B.y, z: B.z, rx: B.rx, ro: B.ro, l: B.l };
  const a0 = B.a;
  const a1 = a0 + ecart(a0, angle + BIAIS);
  const P = [pan.x, pan.haut, pan.z];
  const ab = atan2(joueur.x - P[0], joueur.z - P[2]);
  const a2 = a1 + clamp(ecart(a1, ab), -0.75, 0.75);
  const gx = lerp(x, P[0], 0.42);
  const gz = lerp(z, P[2], 0.42);
  const dit = [0, 0, 0];
  const fait = (i, u, w, action) => {
    if (!dit[i] && u >= w) {
      dit[i] = 1;
      action();
    }
  };

  let avancee = 0;
  joueur.libreA = false;
  joueur.vitesse = [0, 0];
  B.sert = 1;
  try {
    await recit.anime(
      travail,
      (u) => {
        pas(min(1, u * 3));
        B.a = fil(u, [[0, a0], [0.2, a1], [0.52, a1 + 0.1], [0.86, a2], [1, a2]]);
        B.x = fil(u, [
          [0, o.x], [0.2, x + sinus * 0.07], [0.38, x + sinus * 0.03], [0.6, x + sinus * 0.04],
          [0.88, gx], [1, gx],
        ]);
        B.z = fil(u, [
          [0, o.z], [0.2, z + cosinus * 0.07], [0.38, z + cosinus * 0.03],
          [0.6, z + cosinus * 0.04], [0.88, gz], [1, gz],
        ]);
        B.y = fil(u, [
          [0, o.y], [0.1, max(o.y, g + 0.1)], [0.22, g + 0.02], [0.38, g - 0.19, 'i'],
          [0.56, g - 0.08], [0.8, max(g, P[1]) + 0.3], [1, max(g, P[1]) + 0.22],
        ]);
        B.rx = fil(u, [
          [0, o.rx], [0.22, -0.36], [0.38, -0.44], [0.58, -1.02], [0.8, -1.22], [1, -1.05],
        ]);
        B.ro = fil(u, [[0, o.ro], [0.2, 0], [0.74, 0], [0.92, 1.25], [1, 1.25]]);
        B.l = fil(u, [[0, o.l], [0.22, 0], [0.4, 0.1], [0.72, 1], [1, 0.6]]);
        fait(0, u, 0.24, () => {
          recit.jeu.son('enfonce');
          monde.shake = 0.014;
        });
        fait(1, u, 0.42, () => {
          recit.jeu.son('motte');
          monde.fx.puff(x, g + 0.04, z, 0.26 + 0.04 * L.length, POUSSE, [0, 0.14, 0], 0.8);
        });
        op.va(clamp((u - 0.34) / 0.36));
        B.k = clamp((u - 0.4) * 9) * (1 - clamp((u - 0.78) * 9));
        // la motte se défait en l'air, et tombe dans le panier
        if (u > 0.74) {
          const elements = B.o.m.matrixWorld.elements;
          for (
            const nombre = clamp((u - 0.74) / 0.16) * (9 + L.length * 4);
            avancee < nombre;
            avancee++
          ) {
            const w = 0.04 + random() * 0.24;
            const r = (random() - 0.5) * 0.14;
            lance(
              t,
              elements[12] + elements[4] * w + elements[0] * r,
              elements[13] + elements[5] * w + 0.03,
              elements[14] + elements[6] * w + elements[2] * r,
              pan,
              0.014 + random() ** 1.5 * 0.034,
              0.2 + random() * 0.08,
            );
          }
        }

        if (u > 0.86) {
          pan.niveau(lerp(e0, e1_, clamp((u - 0.86) / 0.14)));
        }

        fait(2, u, 0.9, () => recit.jeu.son('jetee'));
      },
      false,
    );
  } finally {
    op.fini();
    B.k = 0;
    B.sert = 0;
    pan.niveau(e1_);
    joueur.libreA = true;
  }
}

/** Une place pour le panier : près de soi, sur un sol plat, hors du chemin de la bêche. */
function place(recit, x, z, r) {
  const joueur = recit.joueur;
  const t = recit.terre;
  const angle = atan2(joueur.x - x, joueur.z - z);
  let b = null;
  let bs = 1e9;
  for (const u of [-0.8, 0.8, -1.05, 1.05, -1.4, 1.4, -1.8, 1.8]) {
    for (const d of [0.8 + r, 0.95 + r, 1.1 + r]) {
      const X = joueur.x - sin(angle + u) * d;
      const Z = joueur.z - cos(angle + u) * d;
      const h = t.haut(X, Z);
      const pl =
        abs(t.haut(X + 0.2, Z) - t.haut(X - 0.2, Z)) + abs(t.haut(X, Z + 0.2) - t.haut(X, Z - 0.2));
      const e = r > 0.1 ? 0.8 : 0.55;
      if (hypot(X - x, Z - z) < e) {
        continue;
      }

      const s =
        abs(h - (joueur.y - GND)) * 1.5 +
        pl * 4 +
        abs(u) * 0.3 +
        (d - 0.8) * 0.5 +
        (u > 0 ? 0.06 : 0);
      if (s < bs) {
        bs = s;
        b = [X, GND + h, Z];
      }
    }
  }

  return b || [joueur.x + cos(angle) * 0.9, joueur.y, joueur.z - sin(angle) * 0.9];
}

// ── Vider ────────────────────────────────────────────────────────────────────
/**
 * Vide un panier, ou une brouette, d'un seul geste, sans bouger de là : le tas monte pendant qu'on
 * s'en retourne. o : ce qu'on porte.
 */
async function verser(recit, o) {
  const monde = recit.monde;
  const joueur = recit.joueur;
  const t = recit.terre;
  const roue = o.type === 'brouette';
  const gr = o.type === 'panier1' ? 1.32 : 1;
  const [x, z] = t.flanc(joueur.x, joueur.z);
  const n = o.q;
  const elements = o.m.matrixWorld.elements;
  const p0 = [elements[12], elements[13], elements[14]];
  const pan = new Panier(recit, o.type, 1);
  const pas = recule(joueur, x, z, roue ? 2.2 : 0.8, roue ? 2.7 : 1.4);
  const dessus = GND + t.haut(x, z);
  recit.lache();
  recit.jette(o);
  voit(joueur, x, dessus + 0.3, z, 0.35);
  let avancee = 0;
  let avancee2 = 0;
  let nb = 0;
  const cap = () => atan2(joueur.x - x, joueur.z - z);
  recit.mainsScene = roue
    ? () => {
        const angle = cap();
        const sinus = sin(angle);
        const cosinus = cos(angle);
        const r = 0.06 + 0.34 * avancee;
        const sol = joueur.y;
        const w = [joueur.x - sinus * 2.65, sol + 0.27, joueur.z - cosinus * 2.65];
        const dx = -0.93 * cos(r) + -0.27 * sin(r);
        const dy = 0.93 * sin(r) - 0.27 * cos(r);
        pan.oriente(
          w[0] - sinus * dx,
          w[1] + dy,
          w[2] - cosinus * dx,
          quat(0, angle + PI / 2, -r),
          avancee,
        ); // elle bascule sur sa roue, la terre glisse devant
        return prises(pan.p, {
          d: { g: [-1.22, 0.628, 0.303], ax: [1, 0, 0], dn: [0, 1, 0] },
          g: { g: [-1.22, 0.628, -0.303], ax: [1, 0, 0], dn: [0, 1, 0] },
        });
      }
    : () => {
        const angle = cap();
        const sinus = sin(angle);
        const cosinus = cos(angle);
        const u = [joueur.x - sinus * 0.56, joueur.y + 0.98, joueur.z - cosinus * 0.56];
        pan.oriente(
          lerp(p0[0], u[0], avancee2),
          lerp(p0[1], u[1], avancee2),
          lerp(p0[2], u[2], avancee2),
          quat(-avancee * 2.0, angle, 0),
        );
        const g = 0.215 * gr;
        const h = 0.19 * gr;
        return prises(pan.p, {
          ouv: 1,
          d: { g: [g, h, 0], ax: [0, 0.2, 1], dn: [-1, 0.1, 0] },
          g: { g: [-g, h, 0], ax: [0, 0.2, 1], dn: [1, 0.1, 0] },
        });
      };

  const op = t.verse(x, z, n);
  const N = 34;
  joueur.vitesse = [0, 0];
  recit.jeu.son('versee');
  try {
    await recit.anime(
      0.34,
      (u) => {
        pas(min(1, u * 1.6));
        avancee2 = min(1, u * 3);
        avancee = fil(u, [[0, 0], [0.55, 1], [1, 0.9]]);
        const v = clamp((u - 0.22) / 0.5);
        pan.e = 1 - v;
        op.va(v);
        if (v > 0) {
          const e = pan.p.m.matrixWorld.elements;
          const l = roue
            ? [
              e[12] + e[0] * 0.64 + e[4] * 0.66, e[13] + e[1] * 0.64 + e[5] * 0.66,
              e[14] + e[2] * 0.64 + e[6] * 0.66,
            ]
            : [e[12] + e[4] * 0.24 * gr, e[13] + e[5] * 0.24 * gr, e[14] + e[6] * 0.24 * gr];
          for (const q = v * N; nb < q; nb++) {
            const travail = 0.2 + random() * 0.12;
            const X = x + (random() - 0.5) * 0.5;
            const Z = z + (random() - 0.5) * 0.5;
            const w = 0.22 * gr;
            t.jette(
              l[0] + (random() - 0.5) * w,
              l[1] + (random() - 0.5) * 0.1,
              l[2] + (random() - 0.5) * w,
              (X - l[0]) / travail,
              (dessus + 0.05 - l[1]) / travail + 4.9 * travail,
              (Z - l[2]) / travail,
              0.014 + 0.036 * random() ** 2,
            );
          }
        }
      },
      false,
    );
    monde.fx.puff(x, dessus + 0.1, z, 0.42, POUSSE, [0, 0.16, 0], 1);
  } finally {
    op.fini();
    recit.mainsScene = null;
    pan.ote();
  }
}

// ── La fosse, d'un bout à l'autre ────────────────────────────────────────────
const [TX, TZ] = FOSSE.tas;
export class Fouille extends Travail {
  constructor(recit, id, D) {
    super(recit, id, D);
    this.suite = 1; // d'un coup de bêche au suivant, la tablette ne bouge pas
    const F = (this.F = recit.partie.fosse ||= { l: '', v: 0, b: 0 });
    let n = 0;
    for (const c of F.l) {
      n += +c || 0;
    }

    F.v = min(F.v, n);
    F.b = min(F.b, n - F.v);
    this.t.f = [n, F.v];
    this.d = [n, F.v];
  }

  get cap() {
    return outil(this.recit, 'panier').n;
  }

  /** Combien de mottes attendent, dans des paniers pleins. */
  get pleins() {
    return this.st[0].reduce((total, valeur) => total + valeur.q, 0);
  }

  peut(j) {
    if (j) {
      return this.st[0].length > 0;
    }

    return (
      this.t.f[0] < this.N &&
      this.recit.terre.bloc(TX, TZ) >= 0 &&
      this.pleins + this.F.b < max(4 * this.cap, 96)
    );
  }

  /**
   * Ce qu'on doit au joueur : un denier dès que quatre mottes sont faites, sans jamais rien perdre
   * du reste.
   */
  paye(j, q) {
    const n = this.t.moi[j];
    const k = floor(n / LOT) - floor((n - q) / LOT);
    if (k > 0) {
      this.recit.paie(this.gage(this.E[j]) * k);
    }
  }

  pose() {
    const recit = this.recit;
    const ouvrage = this.D;
    ouvrage.pose(recit, this);
    let q = this.t.f[0] - this.F.v - this.F.b;
    for (let i = 0; q > 0; i++) {
      const n = min(q, this.cap);
      const x = 41.3;
      const z = 3.4 - i * 0.8;
      q -= n;
      this.pose1(new Plein(recit.monde, outil(recit, 'panier').type, n), x, z, i);
    }

    for (const id of this.t.eq) {
      const trouve = ouvrage.aides.find((aide) => aide.id === id);
      if (trouve) {
        this.loge(trouve);
      }
    }

    this.reste();
  }

  pose1(o, x, z, a = 0) {
    this.recit.suit(o);
    o.pose(x, GND + this.recit.terre.haut(x, z), z, a);
    this.st[0].push(o);
    this.sale = 1;
    return o;
  }

  loge(a) {
    const A = this.recit.qui(a.id);
    const i = this.eq.length;
    const p = a.j ? [TX - 2.2 + i, TZ - 3.4] : [43.6 + i * 1.6, 5.2];
    A.la = false;
    A.pose(p[0], p[1], [45, 0]);
    A.salue = 0;
    this.eq.push({ a, A });
    return A;
  }

  /** Ce qui suit le sol : les paniers posés descendent avec lui. */
  suis(dt) {
    const t = this.recit.terre;
    if (!t || t.mort) {
      return;
    }

    for (const o of this.st[0]) {
      const y = GND + t.haut(o.x, o.z);
      if (abs(y - o.y) > 0.004) {
        o.pose(o.x, damp(o.y, y, 9, dt), o.z, o.a);
      }
    }

    const pan = this.pan;
    if (pan && !this.occ) {
      const y = GND + t.haut(pan.x, pan.z);
      if (abs(y - pan.y) > 0.004) {
        pan.pose(pan.x, damp(pan.y, y, 9, dt), pan.z);
      }
    }
  }

  // ── Ce que le joueur peut faire ────────────────────────────────────────────
  /** Près de la fosse, et les mains libres. */
  get surPlace() {
    const joueur = this.recit.joueur;
    return auBord(joueur.x, joueur.z) < 1.7;
  }

  /** Les mottes que la bêche prendrait maintenant : devant soi, à portée. */
  vise(px, pz) {
    const joueur = this.recit.joueur;
    const t = this.recit.terre;
    const dir = joueur.dir;
    const distance = hypot(dir[0], dir[2]) || 1e-3;
    if (px == null) {
      const part = clamp(dir[1] < -0.05 ? (OEIL / -dir[1]) * distance : 9, 0.7, 1.15);
      px = joueur.x + (dir[0] / distance) * part;
      pz = joueur.z + (dir[2] / distance) * part;
    }

    const o = outil(this.recit, 'beche');
    const pan = this.pan;
    const liste = this.eq
      .filter((element) => !element.a.j && element.c)
      .map((element) => [element.c[0], element.c[1], 0.5]);
    const S = [
      ...(pan ? [[pan.x, pan.z, pan.d.larg + 0.3]] : []),
      ...this.st[0].map((point) => [point.x, point.z, 0.5]),
      ...liste,
    ];
    const prix = (c) => {
      const q = hypot(c[0] - joueur.x, c[1] - joueur.z);
      return q > 1.75 ? 99 : q < 0.5 ? 0.9 : 0;
    };

    let sauf = S;
    let b = t.bloc(px, pz, { sauf, prix, loin: 1.5 });
    if (b < 0) {
      sauf = liste;
      b = t.bloc(px, pz, { sauf, prix, loin: 1.5 });
    }

    return b < 0 ? null : t.groupe(b, min(o.n, this.cap - this.F.b), joueur.x, joueur.z, sauf);
  }

  /** L'endroit à creuser le plus près d'un point, s'il faut y aller. */
  loin(x, z) {
    const b = this.recit.terre.bloc(x, z);
    return b < 0 ? null : this.recit.terre.centre(b);
  }

  porteur() {
    return this.eq.some((element) => element.a.j === 1);
  }

  /** Le panier qu'on vient de remplir, tant qu'on est à côté et que personne ne le porte. */
  get frais() {
    const neuf = this.neuf;
    const joueur = this.recit.joueur;
    return neuf &&
      !neuf.mort &&
      this.st[0].includes(neuf) &&
      !this.porteur() &&
      hypot(neuf.x - joueur.x, neuf.z - joueur.z) < 2.6
      ? neuf
      : null;
  }

  actions(met) {
    const travail = this;
    const recit = this.recit;
    const joueur = recit.joueur;
    const devant = () => {
      const dir = joueur.dir;
      const distance = hypot(dir[0], dir[2]) || 1;
      return [
        joueur.x + (dir[0] / distance) * 0.9, joueur.y + 0.1, joueur.z + (dir[2] / distance) * 0.9,
      ];
    };

    if (this.main) {
      met(
        {
          ou: () => {
            const [x, z] = recit.terre.flanc(joueur.x, joueur.z);
            return [x, GND + 0.35 + recit.terre.haut(x, z), z];
          },
          nom: this.main.o.type === 'brouette' ? 'Vider la brouette' : 'Vider le panier',
          ic: 'pose',
          r: this.main.o.type === 'brouette' ? 2.6 : 2.0,
        },
        1,
        () => this.vide(),
      );
      return;
    }

    met(
      {
        ou: () =>
          this.surPlace
            ? devant()
            : this.loin(joueur.x, joueur.z)
              ? [...this.loin(joueur.x, joueur.z)].reduce(
                  (total, v, i) => (i ? [total[0], GND + 0.2, v] : [v]),
                  [],
                )
              : [0, -99, 0],
        nom: 'Bêcher',
        ic: 'beche',
        r: 2.4,
        si: () => this.peut(0) && !this.frais && !this.autre(),
      },
      0,
      () => this.beche(),
    );
    met(
      {
        ou: () => {
          const frais = this.frais || this.proche(0);
          return frais ? [frais.x, frais.y + 0.2, frais.z] : [0, -99, 0];
        },
        get nom() {
          return (travail.frais || travail.proche(0))?.type === 'brouette'
            ? 'Prendre la brouette'
            : 'Prendre le panier';
        },
        ic: 'main',
        r: 2.0,
        large: () => !!this.frais,
        si: () => this.peut(1),
      },
      1,
      () => this.saisit(),
    );
  }

  /** Regarde-t-on autre chose que la terre : un panier, le tableau, quelqu'un ? */
  autre() {
    const recit = this.recit;
    const joueur = recit.joueur;
    const dir = joueur.dir;
    const distance = hypot(dir[0], dir[2]) || 1;
    for (const cible of recit.cibles) {
      if (cible.j === 0 || (cible.si && !cible.si())) {
        continue;
      }

      const p = recit.centre(cible);
      const x = p[0] - joueur.x;
      const z = p[2] - joueur.z;
      const h = hypot(x, z);
      if (
        h < cible.r + 0.5 &&
        Math.acos(clamp((x * dir[0] + z * dir[2]) / (h * distance || 1), -1, 1)) < 0.42
      ) {
        return true;
      }
    }

    return false;
  }

  /** Un doigt sur la terre : on y va, et l'on bêche là. */
  touche(q) {
    if (this.main || auBord(q[0], q[1]) > 0.3 || !this.peut(0)) {
      return false;
    }

    const joueur = this.recit.joueur;
    const distance = hypot(q[0] - joueur.x, q[1] - joueur.z);
    if (distance < 1.5) {
      this.decide?.(() => this.beche(q));
      return true;
    }

    const c = this.loin(q[0], q[1]);
    if (!c) {
      return false;
    }

    return joueur.vers(c[0], c[1], {
      r: 1.0,
      fin: () => this.decide?.(() => this.beche(c)),
      vue: 1,
    });
  }

  async beche(ou = null) {
    const recit = this.recit;
    const joueur = recit.joueur;
    const t = recit.terre;
    const F = this.F;
    let suite = null;
    let compte = 0;
    const marche = () =>
      joueur.manche ||
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown'].some((k) => joueur.touches.has(k));
    recit.geste = {
      act: { nom: 'Bêcher', ic: 'beche' },
      agis: () => {
        suite ||= 1;
      },
      touche: (x, y) => {
        const p = recit.solVise(x, y);
        if (p && auBord(p[0], p[1]) < 0.3) {
          suite = p;
        }
      },
    };
    this.occ = true;
    try {
      for (;;) {
        let L = ou ? this.vise(ou[0], ou[1]) || this.vise() : this.vise();
        ou = null;
        // plus rien à portée : on fait les quelques pas qui manquent
        if (!L?.length) {
          const dir = joueur.dir;
          const distance = hypot(dir[0], dir[2]) || 1;
          const c = this.loin(joueur.x + dir[0] / distance, joueur.z + dir[2] / distance);
          if (!c || !joueur.vers(c[0], c[1], { r: 1.0 })) {
            return;
          }

          await recit.quand(() => !joueur.chem);
          L = this.vise(c[0], c[1]) || this.vise();
          if (!L?.length) {
            return;
          }
        }

        t.montre(null);
        joueur.arrete();
        const o = outil(recit, 'beche');
        const pn = outil(recit, 'panier');
        const c = t.milieu(L);
        const r = pn.type === 'brouette' ? 0.35 : 0;
        const B = this.B;
        B.gros = 1 + 0.16 * (o.n - 1);
        // le panier suit, s'il est resté loin ou s'il gêne
        {
          const pan = this.pan;
          const ici = !pan || pan.type !== pn.type;
          const d = pan ? hypot(pan.x - joueur.x, pan.z - joueur.z) : 9;
          const g = pan ? hypot(pan.x - c[0], pan.z - c[1]) : 9;
          const an = pan
            ? abs(
                ecart(
                  atan2(joueur.x - pan.x, joueur.z - pan.z),
                  atan2(joueur.x - c[0], joueur.z - c[1]),
                ),
              )
            : 0;
          if (ici || d > 1.6 + r || d < 0.5 + r || an > 2.2 || g < pan.d.larg + 0.3) {
            const b = place(recit, c[0], c[1], r);
            const b0 = this.pan;
            if (ici) {
              b0?.ote();
              this.pan = new Panier(recit, pn.type, F.b / pn.n).pose(...b, joueur.cap + 0.4);
            } else {
              const A = [pan.x, pan.y, pan.z];
              recit.anime(0.28, (avancee) =>
                pan.pose(
                  lerp(A[0], b[0], avancee),
                  lerp(A[1], b[1], avancee) + 0.16 * sin(avancee * PI),
                  lerp(A[2], b[2], avancee),
                ),
              );
            }
          }
        }

        this.d[0] += L.length;
        await coup(recit, B, L, this.pan, F.b / pn.n, (F.b + L.length) / pn.n, o.v);
        F.b += L.length;
        F.l = t.texte;
        this.reste();
        this.acheve(0, 1, L.length);
        this.paye(0, L.length);
        if (F.b >= pn.n) {
          this.ferme();
        }

        if (
          this.fini ||
          !(suite || (recit.appuie && !marche())) ||
          !this.peut(0) ||
          this.frais ||
          this.annonce()
        ) {
          return;
        }

        if (++compte % 6 === 0) {
          recit.garde();
        }

        if (Array.isArray(suite)) {
          ou = suite;
        }

        suite = null;
      }
    } finally {
      recit.geste = null;
      this.occ = false;
    }
  }

  /** Le panier est plein : il attend qu'on le porte. */
  ferme() {
    const pan = this.pan;
    const F = this.F;
    if (!pan || !F.b) {
      return;
    }

    const neuf = this.pose1(new Plein(this.recit.monde, pan.type, F.b), pan.x, pan.z, pan.a);
    F.b = 0;
    pan.ote();
    this.pan = null;
    this.neuf = neuf;
  }

  /** Quand il n'y a plus de terre à prendre, un panier à moitié plein part aussi. */
  reste() {
    const recit = this.recit;
    if ((this.F.b && this.t.f[0] >= this.N && !this.occ) || (this.F.b && !this.pan && !this.occ)) {
      const pn = outil(recit, 'panier');
      if (!this.pan) {
        const joueur = recit.joueur;
        const z = this.surPlace ? [joueur.x + 0.8, joueur.z] : [41.3, 4.4];
        this.pan = new Panier(recit, pn.type, this.F.b / pn.n).pose(
          z[0],
          GND + recit.terre.haut(...z),
          z[1],
          0.4,
        );
      }

      if (this.t.f[0] >= this.N) {
        this.ferme();
      }
    }
  }

  async saisit() {
    const recit = this.recit;
    const frais = this.frais;
    const o = frais
      ? this.st[0].splice(this.st[0].indexOf(frais), 1)[0]
      : this.sors(0, recit.joueur.x, recit.joueur.z);
    if (!o) {
      return;
    }

    this.neuf = null;
    this.d[1] += o.q;
    recit.tient(o);
    this.main = { j: 1, o };
  }

  async vide() {
    const recit = this.recit;
    const { o } = this.main;
    const q = o.q;
    this.main = null;
    await verser(recit, o);
    this.F.v += q;
    this.acheve(1, 1, q);
    this.paye(1, q);
  }

  // ── À chaque image ─────────────────────────────────────────────────────────
  tic(dt) {
    super.tic(dt);
    const recit = this.recit;
    const joueur = recit.joueur;
    const t = recit.terre;
    if (!t || t.mort || this.fini) {
      this.B?.cache();
      return;
    }

    this.suis(dt);
    this.reste();
    const ot = outil(recit, 'beche');
    if (this.B?.type !== ot.type) {
      this.B?.ote();
      this.B = new Beche(recit, ot.type);
    }

    const B = this.B;
    const sert =
      this.occ || (!this.main && !recit.ui.occupe && this.surPlace && this.t.f[0] < this.N);
    if (!sert) {
      t.montre(null);
      if (recit.mainsScene === this.mains) {
        recit.mainsScene = null;
      }

      B.cache();
      return;
    }

    if (!this.occ) {
      t.montre(this.peut(0) && !this.frais && !joueur.chem ? this.vise() : null);
    }

    this.mains ||= (dt) => {
      const B = this.B;
      if (!B.sert) {
        const angle = joueur.cap;
        const fx = -sin(angle);
        const fz = -cos(angle);
        const px = joueur.x + fx * 0.85;
        const pz = joueur.z + fz * 0.85;
        const g = GND + t.haut(px, pz);
        const k = joueur.mu;
        const y = max(g + 0.1, joueur.y + 0.08) + 0.22 * k;
        const w = B.pret ? 1 - Math.exp(-14 * dt) : 1;
        B.met(
          lerp(B.x, px - fx * (0.05 + 0.12 * k), w),
          lerp(B.y, y, w),
          lerp(B.z, pz - fz * (0.05 + 0.12 * k), w),
          angle + BIAIS,
          damp(B.rx, -0.52 - 0.2 * k, 10, dt),
          damp(B.ro, 0, 10, dt),
        );
        B.l = damp(B.l, 0.25 * k, 8, dt);
        B.k = 0;
      }

      return B.pose();
    };

    if (!recit.mainsScene) {
      recit.mainsScene = this.mains;
    }
  }

  conseil1() {
    const recit = this.recit;
    const joueur = recit.joueur;
    const acts = this.acts;
    const pris = this.porteur();
    if (this.main) {
      const b = this.main.o.type === 'brouette';
      return [
        acts[0],
        b ? 'Videz la brouette sur le tas de terre.' : 'Videz le panier sur le tas de terre.',
      ];
    }

    const trouve = acts.find((x) => x.j === 1);
    if (this.peut(1) && !pris && (this.frais || !this.peut(0) || this.pleins >= this.cap)) {
      return [
        trouve,
        (this.frais || this.proche(0))?.type === 'brouette'
          ? 'La brouette est pleine : poussez-la jusqu’au tas.'
          : 'Le panier est plein : portez-le au tas de terre.',
      ];
    }

    if (this.peut(0)) {
      return [
        this.surPlace ? 1 : acts.find((x) => x.j === 0),
        this.t.f[0]
          ? 'Creusez toute la fosse, entre les traits, jusqu’au gravier.'
          : 'Bêchez où vous voulez, entre les traits de chaux.',
      ];
    }

    if (this.peut(1)) {
      return [trouve, 'Portez les derniers paniers au tas de terre.'];
    }

    return null;
  }

  // ── Ceux qu'on engage ──────────────────────────────────────────────────────
  async vie(q) {
    if (q.a.j) {
      return this.porte(q);
    }

    return this.creuse(q);
  }

  /** Une place d'où creuser ce bloc : de plain-pied, à un bon mètre. */
  poste(point, c) {
    const joueur = this.recit.joueur;
    const t = this.recit.terre;
    const h0 = t.haut(c[0], c[1]);
    let b = null;
    let bs = 1e9;
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * 2 * PI;
      const x = c[0] + sin(angle) * 0.98;
      const z = c[1] + cos(angle) * 0.98;
      const y = GND + t.pied(x, z);
      if (abs(y - GND - h0) > 0.42 || !joueur.libre(x, z, y)) {
        continue;
      }

      const s =
        hypot(x - point.x, z - point.z) +
        (hypot(x - joueur.x, z - joueur.z) < 0.8 ? 4 : 0) +
        this.eq.reduce(
          (total, valeur) =>
            total + (valeur.A !== point && hypot(x - valeur.A.x, z - valeur.A.z) < 0.9 ? 4 : 0),
          0,
        ) +
        (auBord(x, z) < 0 ? 0 : 0.3);
      if (s < bs) {
        bs = s;
        b = [x, z];
      }
    }

    return b;
  }

  /**
   * Un terrassier : il creuse le lit d'en haut avant de descendre, quelques mottes à chaque
   * pelletée, et pose ses paniers pleins derrière lui.
   */
  async creuse(q) {
    const recit = this.recit;
    const acteur = q.A;
    const t = recit.terre;
    const fin = () =>
      this.fini || recit.travail !== this || t.mort || recit.personnages[q.a.id] !== acteur;
    let n = 0;
    let pan = null;
    const range = () => {
      if (!pan) {
        return;
      }

      const o = n && this.pose1(new Plein(recit.monde, 'panier', n), pan.x, pan.z, pan.a);
      if (o) {
        o.y = pan.y;
      }

      pan.ote();
      pan = null;
      n = 0;
    };

    try {
      while (!fin()) {
        const joueur = recit.joueur;
        const sauf = [
          [joueur.x, joueur.z, 0.75],
          ...(this.pan ? [[this.pan.x, this.pan.z, 0.5]] : []),
          ...(pan ? [[pan.x, pan.z, 0.4]] : []),
          ...this.eq
            .filter((element) => element !== q && element.c)
            .map((element) => [element.c[0], element.c[1], 0.8]),
          ...this.st[0].map((point) => [point.x, point.z, 0.42]),
        ];
        const ch = {
          sauf,
          prix: (c, i) =>
            t.lit(i) * 5 +
            t.serre(i) * 0.3 +
            max(0, 1.1 - hypot(c[0] - acteur.x, c[1] - acteur.z)) * 0.6,
        };
        let b = this.t.f[0] < this.N ? t.bloc(acteur.x, acteur.z, ch) : -1;
        if (b < 0 && this.t.f[0] < this.N && this.t.f[0] > this.N - 56) {
          b = t.bloc(acteur.x, acteur.z);
        }

        if (b < 0 || this.pleins > 240) {
          q.c = null;
          if (n && t.bloc(TX, TZ) < 0) {
            range();
          }

          if (this.t.f[0] >= this.N) {
            range();
            if (hypot(acteur.x - 41, acteur.z - 5.6) > 2 && !acteur.route) {
              await acteur.va(40.6, 5.6, { a: [45, 0] });
            }
          }

          acteur.allure = 1;
          acteur.fait('repos');
          await recit.attend(0.6);
          continue;
        }

        const c = (q.c = t.centre(b));
        const distance = hypot(c[0] - acteur.x, c[1] - acteur.z);
        if (
          distance < 0.72 ||
          distance > 1.22 ||
          abs(t.pied(acteur.x, acteur.z) - t.haut(c[0], c[1])) > 0.5
        ) {
          const p = this.poste(acteur, c);
          if (!p) {
            q.c = null;
            await recit.attend(0.5);
            continue;
          }

          if (pan && hypot(p[0] - pan.x, p[1] - pan.z) > 2.2) {
            range();
          }

          await acteur.va(p[0], p[1], { a: c });
          if (fin()) {
            return;
          }

          if (!t.libre(b)) {
            continue;
          }
        }

        acteur.tourne(c);
        acteur.allure = AIDE.vite;
        if (acteur.p.clip !== 'pelle') {
          acteur.fait('pelle', 'SHOVEL');
          await recit.attend(0.25);
        }

        if (!pan) {
          const angle = atan2(c[0] - acteur.x, c[1] - acteur.z);
          const w = [[0.85, 1.05], [0.85, -1.05], [0.95, 1.7], [0.95, -1.7]]
            .map(([rayon, u]) => [
              acteur.x + sin(angle + u) * rayon, acteur.z + cos(angle + u) * rayon,
            ])
            .sort(
              (u, v) =>
                abs(t.pied(...u) - t.pied(acteur.x, acteur.z)) -
                abs(t.pied(...v) - t.pied(acteur.x, acteur.z)),
            )[0];
          pan = new Panier(recit, 'panier', n / AIDE.panier).pose(
            w[0],
            GND + t.haut(...w),
            w[1],
            angle,
          );
        }

        // la pelle plonge, la motte part, la terre vole dans le panier
        const u = () => (acteur.p.clip === 'pelle' && acteur.p.c1 === 'pelle' ? acteur.p.t1 : 0);
        const pres = () => hypot(recit.joueur.x - acteur.x, recit.joueur.z - acteur.z) < 14;
        await recit.quand(() => fin() || u() < 0.17);
        await recit.quand(() => fin() || u() >= 0.17);
        if (fin()) {
          return;
        }

        if (!t.libre(b)) {
          continue;
        }

        const L = t.groupe(b, min(AIDE.coup, AIDE.panier - n), acteur.x, acteur.z, sauf);
        this.d[0] += L.length;
        const op = t.enleve(L, atan2(acteur.x - c[0], acteur.z - c[1]));
        if (pres()) {
          recit.jeu.son('enfonce', [acteur.x, acteur.y, acteur.z]);
        }

        await recit.quand(() => {
          const k = u();
          op.va(clamp((k - 0.17) / 0.3));
          return fin() || k > 0.6 || k < 0.17;
        });
        op.fini();
        this.F.l = t.texte;
        if (fin()) {
          return;
        }

        if (!pan) {
          continue;
        }

        for (let i = 0; i < 9; i++) {
          t.jette(
            pan.x + (random() - 0.5) * 0.3,
            pan.haut + 0.42 + random() * 0.15,
            pan.z + (random() - 0.5) * 0.3,
            (random() - 0.5) * 0.3,
            -0.3,
            (random() - 0.5) * 0.3,
            0.01 + random() * 0.018,
            { x: pan.x, z: pan.z, r: 0.22, y: pan.haut },
          );
        }

        pan.pose(pan.x, GND + t.haut(pan.x, pan.z), pan.z);
        pan.niveau((n += L.length) / AIDE.panier);
        this.acheve(0, 0, L.length);
        if (n >= AIDE.panier) {
          range();
        }
      }
    } catch (x) {
      if (!x?.fin) {
        throw x;
      }
    }
  }

  /** Quelqu'un qui porte : le panier plein le plus proche, jusqu'au tas, et retour. */
  async porte(q) {
    const recit = this.recit;
    const acteur = q.A;
    const t = recit.terre;
    const fin = () =>
      this.fini || recit.travail !== this || t.mort || recit.personnages[q.a.id] !== acteur;
    try {
      while (!fin()) {
        if (!this.st[0].length) {
          const [x, z] = [TX - 2.6, TZ - 2.9];
          if (hypot(acteur.x - x, acteur.z - z) > 1.5) {
            await acteur.va(x, z, { a: [45, 0], vite: 1 });
          }

          acteur.fait('repos');
          await recit.quand(() => fin() || this.st[0].length > 0);
          await recit.attend(0.3);
          continue;
        }

        const it = this.sors(0, acteur.x, acteur.z);
        this.d[1] += it.q;
        if (it === this.neuf) {
          this.neuf = null;
        }

        const b = recit.joueur.abord(it.x, it.z, 0.55, 2.4) || [it.x, it.z];
        await acteur.va(b[0], b[1], { a: [it.x, it.z], vite: 1 });
        if (fin()) {
          return;
        }

        const roue = it.type === 'brouette';
        const [x, z] = t.flanc(acteur.x, acteur.z);
        const angle = atan2(x - TX, z - TZ);
        const D = roue ? 1.9 : 0.85;
        const P = recit.joueur.abord(x + sin(angle) * D, z + cos(angle) * D) || [x, z];
        const va = acteur.va(P[0], P[1], { a: [TX, TZ], porte: roue ? 'BROUETTE' : 'BEAM' });
        hold(acteur.p, 0);
        const suit = recit.chaque(() => {
          const sinus = sin(acteur.p.a);
          const cosinus = cos(acteur.p.a);
          if (roue) {
            it.pose(
              acteur.x + sinus * 1.5,
              acteur.y,
              acteur.z + cosinus * 1.5,
              acteur.p.a - PI / 2,
              0,
              0,
            );
          } else {
            it.pose(
              acteur.x + sinus * 0.38,
              acteur.y + 0.8 * acteur.p.s,
              acteur.z + cosinus * 0.38,
              acteur.p.a,
            );
          }
        });
        await va;
        suit();
        if (fin()) {
          return;
        }

        await this.renverse(acteur, it);
        if (fin()) {
          return;
        }

        this.F.v += it.q;
        this.acheve(1, 0, it.q);
      }
    } catch (x) {
      if (!x?.fin) {
        throw x;
      }
    }
  }

  async renverse(acteur, it) {
    const recit = this.recit;
    const t = recit.terre;
    const roue = it.type === 'brouette';
    const gr = it.type === 'panier1' ? 1.32 : 1;
    const n = it.q;
    const type = it.type;
    recit.jette(it);
    const pan = new Panier(recit, type, 1);
    const [hx, hz] = t.flanc(acteur.x, acteur.z);
    const angle = atan2(TX - acteur.x, TZ - acteur.z);
    const sinus = sin(angle);
    const cosinus = cos(angle);
    const op = t.verse(hx, hz, n);
    let avancee = 0;
    acteur.tourne(angle);
    if (!roue) {
      acteur.fait('pose');
    }

    const mets = (b) => {
      const q = acteur.p.a;
      const S = sin(q);
      const C = cos(q);
      if (roue) {
        pan.oriente(
          acteur.x + S * (1.5 + 0.1 * b),
          acteur.y + 0.3 * b,
          acteur.z + C * (1.5 + 0.1 * b),
          quat(0, q - PI / 2, -0.42 * b),
          b,
        );
      } else {
        pan.oriente(
          acteur.x + S * 0.44,
          acteur.y + 0.74 * acteur.p.s,
          acteur.z + C * 0.44,
          quat(2.15 * b, q, 0),
        );
      }
    };

    mets(0);
    await recit.anime(0.25, (avancee2) => mets(0.4 * avancee2));
    if (hypot(recit.joueur.x - acteur.x, recit.joueur.z - acteur.z) < 14) {
      recit.jeu.son('versee', [acteur.x, acteur.y, acteur.z]);
    }

    await recit.anime(
      0.6,
      (u) => {
        const b = 0.4 + 0.6 * u;
        const v = clamp(u * 1.15 - 0.1);
        pan.e = 1 - v;
        mets(b);
        op.va(v);
        const e = roue
          ? [acteur.x + sinus * 2.3, acteur.y + 0.8, acteur.z + cosinus * 2.3]
          : [lerp(acteur.x, hx, 0.75), acteur.y + 0.74 * gr, lerp(acteur.z, hz, 0.75)];
        for (const m = v * 34; avancee < m; avancee++) {
          t.jette(
            e[0] + (random() - 0.5) * 0.22,
            e[1],
            e[2] + (random() - 0.5) * 0.22,
            sinus * 0.5,
            -0.4,
            cosinus * 0.5,
            0.009 + 0.024 * random() ** 2,
          );
        }
      },
      false,
    );
    op.fini();
    pan.ote();
  }
}
