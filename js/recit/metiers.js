import { Tas, prises, quat } from './objets.js';
import { ETATS, auTronc } from './charges.js';
import { brandit, campe, elan, fil, mains, recule, voit } from './mouvement.js';
import { HOUER } from './gestes.js';
import { ecart } from './marche.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, abs, min, max, hypot, random, atan2 } = Math;

// Les gestes de tous les jours, ceux qu'on refait cent fois sur le chantier. Chacun est une suite
// de coups brefs, d'un seul mouvement :
// un appui, un coup ; on reste appuyé, ça continue. « yield 0 » : un coup de plus ; « yield 1 » :
// une unité est faite (voir travail.js).
const PIERRE = [0.8, 0.75, 0.64];
const BOIS = [0.72, 0.56, 0.34];
const MORTIER = [0.8, 0.76, 0.66];
const hasard = (q) => (random() - 0.5) * q;

// ── Au tréteau ───────────────────────────────────────────────────────────────
/** Met sur le tréteau la pierre (ou le tronc) telle qu'elle est après k coups. */
function etat(recit, B, L, k) {
  const o = B.b;
  B.b = recit.chose(L[k]).pose(B.x, o ? o.y : B.y + 0.13, B.z, B.s ?? B.a);
  B.k = k;
  if (o) {
    recit.jette(o);
  }
}

/** Une pierre neuve arrive sur le tréteau, d'à côté. */
function neuf(recit, B, L, y, dx = -0.9) {
  etat(recit, B, L, 0);
  const b = B.b;
  const cosinus = cos(B.a);
  const sinus = sin(B.a);
  recit
    .anime(0.24, (avancee) => {
      if (B.b !== b || b.mort) {
        return;
      }

      const e = 1 - avancee;
      b.pose(
        B.x + cosinus * dx * e,
        y - 0.42 * e + 0.3 * sin(avancee * PI),
        B.z - sinus * dx * e,
        (B.s ?? B.a) + 0.5 * e,
      );
    })
    .catch(() => {});
}

/**
 * Taille une pierre au ciseau, bout par bout. fini : ce qu'elle devient (bloc, ou claveau à
 * feuilles).
 */
export async function* tailler(R, T, j, { fini = 'bloc', D = 0.4, L = ETATS[fini] } = {}) {
  const monde = R.monde;
  const joueur = R.joueur;
  const B = T.B;
  const nombre = L.length;
  const y = B.y + 0.13;
  const q = await campe(R, B.x, y + 0.04, B.z, 0.92, { a: B.a, cotes: 1, h: 1.56 });
  const cosinus = cos(q.a);
  const sinus = sin(q.a);
  const ab = B.a + (abs(ecart(q.a, B.a)) < 1 ? 0 : PI);
  const cosinus2 = cos(ab);
  const sinus2 = sin(ab);
  const HT = 0.3;
  const X = fini === 'bloc' ? [0.15, -0.01, -0.16] : [0.1, 0.13, 0, -0.13];
  if (B.s !== ab) {
    B.s = ab;
    B.b?.pose(B.x, B.b.y, B.z, ab);
  }

  const objet = R.chose('ciseau');
  const mt = R.chose('maillet');
  let u = 0.42;
  let avancee = 0;
  let x = X[B.k || 0];
  const pied = () => {
    const z = fini === 'bloc' ? 0.15 : 0.125;
    return [
      B.x + cosinus2 * x + sinus2 * z, y + 0.125 - avancee * 0.022, B.z - sinus2 * x + cosinus2 * z,
    ];
  };

  R.mainsScene = mains(() => {
    const p = pied();
    objet.pose(p[0], p[1], p[2], q.a, 0.42, -0.52);
    const elements = objet.m.matrixWorld.elements;
    const h = [p[0] + elements[4] * HT, p[1] + elements[5] * HT, p[2] + elements[6] * HT];
    return {
      d: brandit(mt, q, h, u),
      g: {
        g: [p[0] + elements[4] * 0.17, p[1] + elements[5] * 0.17, p[2] + elements[6] * 0.17],
        ax: [elements[4], elements[5], elements[6]],
        dn: [cosinus * 0.8, -0.1, -sinus * 0.8],
      },
    };
  });
  try {
    for (;;) {
      if (!T.engage(j)) {
        return;
      }

      if (B.k >= nombre || !L.includes(B.b?.type)) {
        etat(R, B, L, 0);
      }

      while (B.k < nombre) {
        const k = B.k;
        const x0 = x;
        const x1 = X[k];
        let dit = 0;
        await R.anime(
          D,
          (v) => {
            x = lerp(x0, x1, clamp(v * 3));
            u = elan(v);
            avancee = v < 0.5 ? 0 : max(0, 1 - (v - 0.5) * 5);
            if (v >= 0.5 && !dit) {
              dit = 1;
              const p = pied();
              const w = [sinus * 0.9 + hasard(0.5), 0.9, cosinus * 0.9 + hasard(0.5)];
              R.jeu.son('ciseau');
              monde.shake = 0.035;
              R.eclats('pierre', p[0], p[1] + 0.01, p[2], {
                n: 7,
                v: w,
                e: 0.9,
                t: 0.013,
                sol: q.g,
              });
              monde.fx.puff(
                p[0],
                p[1] + 0.03,
                p[2],
                0.24,
                PIERRE,
                [w[0] * 0.3, 0.4, w[2] * 0.3],
                0.7,
              );
              if (k + 1 < nombre) {
                etat(R, B, L, k + 1);
              }
            }
          },
          false,
        );
        if (k + 1 < nombre) {
          yield 0;
        } else {
          break;
        }
      }

      // finie : elle glisse d'elle-même au tas, et une autre prend sa place
      T.depuis = [[B.x, y, B.z, ab]];
      R.jeu.son('fini');
      neuf(R, B, L, y, 0.9);
      yield 1;
      await R.attend(0.1);
    }
  } finally {
    R.mainsScene = null;
    R.jette(mt);
    R.jette(objet);
    joueur.defige();
  }
}

/** Sculpte un claveau : la même pierre que les autres, avec des feuilles qui sortent une à une. */
export const sculpter = (recit, travail, j) =>
  tailler(recit, travail, j, { fini: 'claveau', D: 0.42 });

/** Équarrit un tronc à la hachette, d'un bout à l'autre, en marchant le long. */
export async function* equarrir(R, T, j) {
  const monde = R.monde;
  const joueur = R.joueur;
  const B = T.B;
  const solive = ETATS.solive;
  const nombre = solive.length;
  const y = B.y + 0.15;
  const angle = atan2(joueur.x - B.x, joueur.z - B.z);
  const cote = abs(ecart(B.a, angle)) > PI / 2 ? -1 : 1;
  const angle2 = B.a + (cote < 0 ? PI : 0);
  const cosinus = cos(B.a);
  const sinus = sin(B.a);
  const at = (k) => {
    const x = auTronc(k) + 0.24;
    const z = 0.1 * cote;
    return [B.x + cosinus * x + sinus * z, y + 0.12, B.z - sinus * x + cosinus * z];
  };

  const ou = (k) => {
    const x = (auTronc(k) + 0.24) * 0.82;
    return [B.x + cosinus * x, y + 0.02, B.z - sinus * x];
  };

  const objet = R.chose('hachette');
  let q = await campe(R, ...ou(B.k || 0), 1.0, { a: angle2, h: 1.56 });
  let u = 0.42;
  let P = at(B.k || 0);
  const gauche = () => ({
    g: [
      P[0] - cos(angle2) * 0.34 + sin(angle2) * 0.1, y + 0.1,
      P[2] + sin(angle2) * 0.34 + cos(angle2) * 0.1,
    ],
    ax: [cos(angle2), 0, -sin(angle2)],
    dn: [0, -1, 0],
    ouv: 1,
  });
  R.mainsScene = mains(() => ({ d: brandit(objet, q, P, u), g: gauche() }));
  try {
    for (;;) {
      if (!T.engage(j)) {
        return;
      }

      if (B.k >= nombre || !solive.includes(B.b?.type)) {
        etat(R, B, solive, 0);
      }

      while (B.k < nombre) {
        const k = B.k;
        const liste = P;
        const P1 = at(k);
        let dit = 0;
        if (k || hypot(P1[0] - liste[0], P1[2] - liste[2]) > 0.1) {
          q = await campe(R, ...ou(k), 1.0, { a: angle2, h: 1.56 });
        }

        await R.anime(
          0.44,
          (v) => {
            const part = clamp(v * 2.4);
            P = liste.map((p, i) => lerp(p, P1[i], part));
            u = elan(v);
            if (v >= 0.5 && !dit) {
              dit = 1;
              R.jeu.son('bois');
              monde.shake = 0.05;
              R.eclats('bois', P[0], P[1] - 0.03, P[2], {
                n: 8,
                v: [sin(angle2) * 1.1, 1.0, cos(angle2) * 1.1],
                e: 1.0,
                t: 0.03,
                sol: q.g,
                dure: 12,
              });
              monde.fx.puff(
                P[0],
                P[1] - 0.05,
                P[2],
                0.2,
                BOIS,
                [sin(angle2) * 0.4, 0.4, cos(angle2) * 0.4],
                0.6,
              );
              if (k + 1 < nombre) {
                etat(R, B, solive, k + 1);
              }
            }
          },
          false,
        );
        if (k + 1 < nombre) {
          yield 0;
        } else {
          break;
        }
      }

      T.depuis = [[B.x, y, B.z, B.a]];
      R.jeu.son('fini');
      neuf(R, B, solive, y, 0);
      yield 1;
      await R.attend(0.14);
    }
  } finally {
    R.mainsScene = null;
    R.jette(objet);
    joueur.defige();
  }
}

// ── À l'auge ─────────────────────────────────────────────────────────────────
/** Gâche le mortier : un va-et-vient du rabot par coup ; au bout de trois, un seau est plein. */
export async function* gacher(R, T, j) {
  const monde = R.monde;
  const joueur = R.joueur;
  const point = T.A;
  const pate = T.pate;
  const gr = T.E[j].gr || 1;
  const q = await campe(
    R,
    point.x - sin(point.a) * 0.3,
    point.y + 0.24,
    point.z - cos(point.a) * 0.3,
    1.62,
    {
      a: point.a,
      h: 1.6,
    },
  );
  const objet = R.chose('houe');
  const cosinus = cos(q.a);
  const sinus = sin(q.a);
  let u = 1;
  let avancee = 0.3;
  R.mainsScene = mains(() => {
    const lz = lerp(-0.24, 0.2, u);
    objet.pose(
      point.x + sinus * lz,
      point.y + 0.16 + avancee * 0.16,
      point.z + cosinus * lz,
      q.a + 0.44,
      0.92 + 0.14 * (1 - u),
    );
    return prises(objet, HOUER);
  });
  try {
    for (;;) {
      if (!T.engage(j)) {
        return;
      }

      const k = T.mel || 0;
      if (!k) {
        pate.mele(0.28, 0, 0.95);
        R.anime(0.22, (v) => pate.haut(0.3 + 0.6 * v)).catch(() => {});
        R.jeu.son('sable');
        monde.fx.puff(point.x, point.y + 0.3, point.z, 0.5, [0.78, 0.72, 0.6], [0, 0.2, 0], 0.9);
      }

      let dit = 0;
      await R.anime(
        0.52,
        (v) => {
          u = fil(v, [[0, 1], [0.38, 0], [0.92, 1], [1, 1]]);
          avancee = fil(v, [[0, 0.3], [0.08, 0.9], [0.36, 0.9], [0.46, 0], [0.9, 0], [1, 0.3]]);
          pate.mele(0.28, (k + v) / gr, 0.95 - (0.35 * (k + v)) / gr);
          if (v > 0.46 && !dit) {
            dit = 1;
            R.jeu.son('gachis');
            R.eclats('mortier', point.x - sinus * 0.05, point.y + 0.28, point.z - cosinus * 0.05, {
              n: 4,
              v: [sinus * 0.7, 0.9, cosinus * 0.7],
              e: 0.5,
              t: 0.01,
              sol: point.y + 0.22,
              dure: 1,
            });
          }
        },
        false,
      );
      if ((T.mel = (k + 1) % gr) === 0) {
        T.depuis = [[point.x, point.y + 0.3, point.z, 0]];
        R.jeu.son('pose');
        R.anime(0.2, (v) => pate.haut(0.9 - 0.72 * v)).catch(() => {});
      }

      yield 1;
    }
  } finally {
    R.mainsScene = null;
    R.jette(objet);
    joueur.defige();
  }
}

/** Le mortier qui part de E et s'étale où il doit, pour de bon : la nappe j du fond de la fosse. */
const VOL = 0.46;
const elance = (E, C) => [
  (C[0] - E[0]) / VOL, (C[1] - E[1]) / VOL + 4.9 * VOL, (C[2] - E[2]) / VOL,
];
const etale = (recit, L, j, t = VOL * 0.8) => {
  const C = L.centre(j);
  recit
    .attend(t)
    .then(() => {
      if (L.mort) {
        return;
      }

      recit.jeu.son('gachis', C);
      recit.monde.fx.puff(C[0], C[1] + 0.15, C[2], 0.45, MORTIER, [0, 0.2, 0], 0.8);
      return recit.anime(
        0.4,
        (avancee) => {
          if (!L.mort) {
            L.etale(j, avancee);
          }
        },
        false,
      );
    })
    .catch(() => {});
};

export function coule(R, L, j, E) {
  const v = elance(E, L.centre(j));
  let avancee = 0;
  R.anime(
    0.2,
    (avancee2) => {
      for (; avancee < avancee2 * 24; avancee++) {
        R.eclats('mortier', E[0] + hasard(0.14), E[1] + hasard(0.08), E[2] + hasard(0.14), {
          n: 1,
          v,
          e: 0.45,
          t: 0.042,
          sol: L.centre(j)[1],
          dure: 0.4,
        });
      }
    },
    false,
  ).catch(() => {});
  etale(R, L, j);
}

/**
 * Verse un seau de mortier du bord, sans s'arrêter de regarder : on penche, la pâte part d'un
 * paquet. Elle va à sa place dans les lits de la fosse, et y reste.
 */
export async function verser(R, o, L) {
  const joueur = R.joueur;
  const j = L.seau();
  const C = L.centre(j);
  const elements = o.m.matrixWorld.elements;
  const p0 = [elements[12], elements[13], elements[14]];
  const pas = recule(joueur, C[0], C[2], 1.0, 2.1);
  const v = R.chose('seau').montre(false);
  R.lache();
  voit(joueur, C[0], C[1] + 0.1, C[2], 0.4);
  let avancee = 0;
  let avancee2 = 0;
  let ob = o;
  let nb = 0;
  const cap = () => atan2(joueur.x - C[0], joueur.z - C[2]);
  const travail = {
    ouv: 1,
    d: { g: [0.158, 0.13, 0], ax: [0, 0.2, 1], dn: [-1, 0.1, 0] },
    g: { g: [-0.158, 0.13, 0], ax: [0, 0.2, 1], dn: [1, 0.1, 0] },
  };
  R.mainsScene = mains(() => {
    const angle = cap();
    const d = 0.5 + 0.15 * avancee;
    const X = [
      joueur.x - sin(angle) * d, joueur.y + 0.95 + 0.1 * sin(min(1, avancee) * PI),
      joueur.z - cos(angle) * d,
    ];
    ob.oriente(
      lerp(p0[0], X[0], avancee2),
      lerp(p0[1], X[1], avancee2),
      lerp(p0[2], X[2], avancee2),
      quat(-avancee * 2.0, angle, 0),
    );
    return prises(ob, travail);
  });
  joueur.libreA = false;
  joueur.vitesse = [0, 0];
  try {
    await R.anime(
      0.46,
      (u) => {
        pas(min(1, u * 1.6));
        avancee2 = min(1, u * 2.6);
        avancee = fil(u, [[0, 0], [0.16, -0.1], [0.6, 1], [1, 0.8]]);
        if (u > 0.34) {
          if (!nb) {
            R.jeu.son('gachis');
            etale(R, L, j, VOL);
          }

          const e = ob.m.matrixWorld.elements;
          const l = [e[12] + e[4] * 0.26, e[13] + e[5] * 0.26, e[14] + e[6] * 0.26];
          for (const q = clamp((u - 0.34) / 0.36) * 30; nb < q; nb++) {
            R.eclats('mortier', l[0] + hasard(0.13), l[1] + hasard(0.06), l[2] + hasard(0.13), {
              n: 1,
              v: elance(l, C),
              e: 0.42,
              t: 0.044,
              sol: C[1],
              dure: 0.4,
            });
          }
        }

        if (u > 0.6 && ob === o) {
          o.montre(false);
          v.montre(true);
          ob = v;
        }
      },
      false,
    );
  } finally {
    R.mainsScene = null;
    joueur.libreA = true;
    R.jette(v);
  }
}

// ── Au bord de la fosse ──────────────────────────────────────────────────────
/**
 * Jette les pierres dans la fosse, l'une après l'autre : on se penche vers la brouette, on lance ;
 * chacune va à sa place.
 */
export async function* jeter(R, T, j) {
  const joueur = R.joueur;
  const L = T.L;
  let V;
  let q;
  let c;
  let s;
  let cote;
  const va = async () => {
    V = T.D.jet(T);
    q = await campe(R, V.vise[0], V.vise[1], V.vise[2], V.d, { a: V.a, sol: V.g });
    c = cos(q.a);
    s = sin(q.a);
    cote = V.cote;
  };

  await va();
  const W = (x, y, z) => [q.x + c * x + s * z, q.g + y, q.z - s * x + c * z];
  let o = null;
  let avancee = 0;
  let avancee2 = 0;
  let n = -1;
  R.mainsScene = mains(() => {
    const P = W(
      lerp(cote * 0.78, 0, avancee),
      lerp(0.7, 1.02, avancee) - 0.06 * avancee2,
      lerp(0.3, -0.62 - 0.28 * avancee2, avancee),
    );
    if (o && !avancee2) {
      o.pose(P[0], P[1], P[2], q.a + (1 - avancee) * 0.6, -0.25 * avancee);
    }

    const w = 0.28 + avancee2 * 0.1;
    const h = (e) => ({
      g: [P[0] + c * w * e, P[1] - 0.05 + avancee2 * 0.12, P[2] - s * w * e],
      ax: [-s, 0, -c],
      dn: [-c * e, 0.1, s * e],
      ouv: 1,
    });
    return { d: h(1), g: h(-1) };
  });
  try {
    for (;;) {
      if (!T.peut(j)) {
        return;
      }

      if (V.loin()) {
        await va();
      }

      if (!T.engage(j)) {
        return;
      }

      n = L.prend();
      o = R.chose(L.ou(n).type);
      avancee = 0;
      avancee2 = 0;
      V.prend();
      const point = o;
      await R.anime(
        0.6,
        (v) => {
          avancee = fil(v, [[0, 0], [0.1, 0], [0.56, 1], [1, 1]]);
          if (v > 0.6 && o) {
            o = null;
            L.lance(n, [point.x, point.y, point.z], { o: point, a: point.a, rx: -0.25 });
            n = -1;
          }

          avancee2 = v < 0.56 ? 0 : max(0.01, sin(clamp((v - 0.56) / 0.44) * PI));
        },
        false,
      );
      yield 1;
    }
  } finally {
    R.mainsScene = null;
    if (o) {
      R.jette(o);
    }

    if (n >= 0) {
      L.rend(n);
    }

    joueur.defige();
  }
}

// ── Là-haut ──────────────────────────────────────────────────────────────────
export const TR = { d: { g: [0, 0.005, 0.075], ax: [0, 0, -1], dn: [-0.55, -0.75, -0.2] } };
export const deux = (l, y = -0.03, z = 0.02) => ({
  ouv: 1,
  d: { g: [l, y, z], ax: [0, 0, 1], dn: [-1, 0.1, 0] },
  g: { g: [-l, y, z], ax: [0, 0, 1], dn: [1, 0.1, 0] },
});
/** Un lit de mortier frais, prêt à recevoir une pierre. */
export const litM = (recit, w, hauteur = 0.045, carre = 1) =>
  recit.suit(
    new Tas(recit.monde, {
      rx: w[0],
      rz: w[1],
      h: hauteur,
      a: [0.44, 0.34, 0.21],
      b: [0.84, 0.81, 0.74],
      carre,
      part: 0.42,
      mele: 0.92,
      seed: 4,
    }),
  );

/** Pose des pierres l'une à côté de l'autre, puis un rang par-dessus : la truelle étale, la pierre vient, un coup de maillet. Tout d'un même élan.
 *  q : l'endroit ({ f, oeil, rang }) ; place(i) → { x, y, rz } : la place de la i-ième pierre, si ce n'est pas le long d'un mur droit ; L : où l'on garde ce qu'on a posé. */
export async function* maconner(
  R,
  T,
  j,
  q,
  {
    type = 'bloc',
    ht = 0.13,
    w = [0.25, 0.17],
    pas = 0.475,
    place = null,
    max: nm = 5,
    L = [],
    t = 0.3,
  } = {},
) {
  const monde = R.monde;
  const joueur = R.joueur;
  const point = q.f;
  const angle = atan2(q.oeil[0] - point.x, q.oeil[2] - point.z);
  const cosinus = cos(angle);
  const sinus = sin(angle);
  const liste = q.rang?.length ? q.rang : [0];
  const liste2 = [];
  if (place) {
    for (let i = 0; i < nm; i++) {
      const p = place(i);
      if (p) {
        liste2.push(p);
      }
    }
  } else {
    for (const x of liste) {
      liste2.push({ x, y: 0 });
    }

    for (let i = 0; i < liste.length - 1; i++) {
      liste2.push({ x: (liste[i] + liste[i + 1]) / 2, y: ht * 2 + 0.018 });
    }

    if (liste.length === 1) {
      liste2.push({ x: 0, y: ht * 2 + 0.018 });
    }

    liste2.length = min(liste2.length, nm);
  }

  const sens = cos(angle - q.a) < 0 ? -1 : 1;
  const W = (x, y, z) => [
    point.x + cosinus * x + sinus * z, point.y + y, point.z - sinus * x + cosinus * z,
  ];
  const va = (p, d = 0.3) => {
    const e = clamp(p.x, -1.4, 1.4) * 0.85;
    joueur.poste(
      [q.oeil[0] + cosinus * e, q.oeil[1] + (p.y || 0) * 0.7, q.oeil[2] - sinus * e],
      W(p.x, (p.y || 0) + 0.06, 0),
      d,
    );
  };

  va({ ...liste2[0], x: liste2[0].x * sens }, t);
  if (t > 0.05) {
    await R.attend(t * 0.8);
  }

  const objet = R.chose('truelle');
  const mt = R.chose('maillet').montre(false);
  let b = null;
  let u = 1;
  let v = 0;
  let avancee = 0;
  let avancee2 = 0.42;
  let ph = 0;
  let P = liste2[0];
  let y1 = 0;
  R.mainsScene = mains(() => {
    if (ph === 0) {
      const p = W(P.x + u * w[0] * 0.8, (P.y || 0) + 0.055 + 0.13 * (1 - v), 0.14 + 0.05 * (1 - v));
      objet.pose(p[0], p[1], p[2], angle - u * 0.5, -0.22 * (1 - v), -u * 0.18);
      return prises(objet, TR);
    }

    if (ph === 1) {
      const A = W(P.x + 0.3, (P.y || 0) - 0.42, 0.62);
      const B = W(P.x, (P.y || 0) + 0.05 + ht, 0);
      b.pose(
        lerp(A[0], B[0], avancee),
        lerp(A[1], B[1], avancee) + 0.2 * sin(avancee * PI),
        lerp(A[2], B[2], avancee),
        angle + 0.3 * (1 - avancee),
        0,
        (P.rz || 0) * avancee,
      );
      return prises(b, deux(w[0] - 0.01));
    }

    return { d: brandit(mt, { a: angle }, W(P.x + 0.02, y1 + ht, 0.02), avancee2) };
  });
  try {
    for (let i = 0; i < liste2.length; i++) {
      if (!T.engage(j)) {
        return;
      }

      P = { ...liste2[i], x: liste2[i].x * sens };
      const li = litM(R, w);
      li.pose(...W(P.x, P.y || 0, 0), angle).haut(0);
      L.push(li);
      if (i) {
        va(P);
      }

      ph = 0;
      u = 1;
      v = 0;
      avancee = 0;
      avancee2 = 0.42;
      objet.montre(true);
      let dit = 0;
      await R.anime(
        1.08,
        (g) => {
          const une = (nombre, at, action) => {
            if (dit < nombre && g >= at) {
              dit = nombre;
              action();
            }
          };

          if (g < 0.34) {
            v = fil(g, [[0, 0], [0.07, 1], [0.28, 1], [0.34, 0]]);
            u = fil(g, [[0, 1], [0.06, 1], [0.29, -1], [0.34, -1]]);
            const part = clamp((g - 0.06) / 0.23);
            li.haut(part ? 0.35 + 0.65 * part : 0, 0.5 + 0.5 * part);
          }

          une(1, 0.06, () => R.jeu.son('truelle'));
          une(2, 0.34, () => {
            objet.montre(false);
            b = R.chose(type);
            L.push(b);
            ph = 1;
          });
          if (ph === 1) {
            avancee = fil(g, [[0.34, 0], [0.68, 1]]);
          }

          une(3, 0.68, () => {
            R.jeu.son('pose');
            const p = W(P.x, (P.y || 0) + 0.06, 0);
            monde.fx.puff(p[0], p[1], p[2], 0.28, MORTIER, [0, 0.1, 0], 0.6);
            R.eclats('mortier', ...W(P.x, (P.y || 0) + 0.05, w[1]), {
              n: 4,
              v: [sinus * 0.5, 0.3, cosinus * 0.5],
              e: 0.4,
              t: 0.012,
              sol: point.y - 0.02,
              dure: 2,
            });
          });
          une(4, 0.72, () => {
            ph = 2;
            mt.montre(true);
          });
          if (ph === 2) {
            avancee2 = elan(clamp((g - 0.72) / 0.28), 0.55);
            y1 = (P.y || 0) + 0.05 + ht - (g > 0.874 ? 0.03 : 0);
            b.pose(...W(P.x, y1, 0), angle, 0, P.rz || 0);
            li.haut(g > 0.874 ? 0.55 : 1, g > 0.874 ? 1.04 : 1);
          }

          une(5, 0.874, () => {
            R.jeu.son('maillet');
            monde.shake = 0.03;
          });
        },
        false,
      );
      mt.montre(false);
      yield 1;
    }
  } finally {
    R.mainsScene = null;
    R.jette(objet);
    R.jette(mt);
  }
}

/**
 * Là-haut : deux pièces de bois se croisent, on y met la cheville, puis on la chasse en trois
 * coups.
 */
export async function* cheviller(R, T, j, q, { t = 0.3, L = [] } = {}) {
  const joueur = R.joueur;
  const point = q.f;
  const angle = atan2(q.oeil[0] - point.x, q.oeil[2] - point.z);
  const cosinus = cos(angle);
  const sinus = sin(angle);
  const W = (x, y, z) => [
    point.x + cosinus * x + sinus * z, point.y + y, point.z - sinus * x + cosinus * z,
  ];
  const objet = R.chose('cheville');
  const mt = R.chose('maillet').montre(false);
  const P = W(0.03, 0.11, 0);
  if (!T.engage(j)) {
    return;
  }

  L.push(R.chose('noeud').pose(point.x, point.y, point.z, angle), objet);
  joueur.poste(q.oeil, [point.x, point.y + 0.12, point.z], t);
  let avancee = 0.26;
  let avancee2 = 0.42;
  let ph = 0;
  R.mainsScene = mains(() => {
    objet.pose(P[0], P[1] + avancee, P[2], angle);
    return ph
      ? { d: brandit(mt, { a: angle }, [P[0], P[1] + avancee + 0.36, P[2]], avancee2) }
      : prises(objet, { d: { g: [0, 0.22, 0], ax: [0, 1, 0], dn: [-0.8, 0, -0.3] } });
  });
  try {
    for (let i = 0; i < 3; i++) {
      const h0 = i ? -0.03 - 0.085 * i : 0.26;
      const h1 = -0.03 - 0.085 * (i + 1);
      let dit = 0;
      if (!i) {
        ph = 0;
        await R.anime(0.26, (k) => {
          avancee = lerp(0.26, -0.03, k);
        });
        R.jeu.son('pose');
        mt.montre(true);
        ph = 1;
      }

      await R.anime(
        0.38,
        (v) => {
          avancee2 = elan(v);
          if (v >= 0.5 && !dit) {
            dit = 1;
            R.jeu.son('bois');
            R.monde.shake = 0.05;
          }

          if (v >= 0.46) {
            avancee = lerp(i ? h0 : -0.03, h1, clamp((v - 0.46) * 9));
          }
        },
        false,
      );
      yield i < 2 ? 0 : 1;
    }
  } finally {
    R.mainsScene = null;
    R.jette(mt);
  }
}

/** Couvre de plomb : une feuille, deux clous, la suivante. */
export async function* plomber(R, T, j, q, { t = 0.3, L = [] } = {}) {
  const joueur = R.joueur;
  const point = q.f;
  const angle = atan2(q.oeil[0] - point.x, q.oeil[2] - point.z);
  const cosinus = cos(angle);
  const sinus = sin(angle);
  const rx = 0.3;
  const W = (x, z, h = 0) => [
    point.x + cosinus * x + sinus * z * cos(rx) + sinus * h * sin(rx),
    point.y - z * sin(rx) + h * cos(rx),
    point.z - sinus * x + cosinus * z * cos(rx) + cosinus * h * sin(rx),
  ];
  const mt = R.chose('marteau').montre(false);
  joueur.poste(q.oeil, [point.x, point.y + 0.02, point.z], t);
  L.push(
    R.chose('voliges').pose(...W(0.9, 0, -0.02), angle, rx),
    R.chose('feuilleP').pose(...W(-0.94, 0), angle, rx),
  );
  let f = null;
  let avancee = 0;
  let ph = 0;
  let avancee2 = 0.42;
  let P = W(0, 0);
  let X = 0;
  R.mainsScene = mains(() => {
    if (ph) {
      return { d: brandit(mt, { a: angle }, P, avancee2) };
    }

    if (!f) {
      return {};
    }

    const A = W(X + 0.2, 0.9, -0.35);
    const B = W(X, 0, 0.004);
    f.pose(
      lerp(A[0], B[0], avancee),
      lerp(A[1], B[1], avancee) + 0.16 * sin(avancee * PI),
      lerp(A[2], B[2], avancee),
      angle + 0.2 * (1 - avancee),
      rx * avancee,
    );
    return prises(f, deux(0.4, 0.02, 0.1));
  });
  try {
    for (let i = 0; i < 3; i++) {
      if (!T.engage(j)) {
        return;
      }

      X = i * 0.93;
      if (i) {
        joueur.poste(
          [q.oeil[0] + cosinus * X * 0.9, q.oeil[1], q.oeil[2] - sinus * X * 0.9],
          W(X, 0, 0.02),
          0.3,
        );
      }

      ph = 0;
      avancee = 0;
      f = R.chose('feuilleP');
      L.push(f);
      await R.anime(0.4, (v) => {
        avancee = v;
      });
      R.jeu.son('mat');
      R.monde.fx.puff(...W(X, 0, 0.03), 0.4, [0.6, 0.6, 0.6], [0, 0.1, 0], 0.5);
      yield 0;
      for (const u of [-0.26, 0.26]) {
        const p = W(X + u, -0.2, 0.012);
        const cl = R.chose('clouP').pose(p[0], p[1] + 0.02, p[2], angle, rx);
        L.push(cl);
        P = [p[0], p[1] + 0.08, p[2]];
        ph = 1;
        mt.montre(true);
        let dit = 0;
        await R.anime(
          0.34,
          (v) => {
            avancee2 = elan(v);
            if (v >= 0.5 && !dit) {
              dit = 1;
              R.jeu.son('clair');
              cl.pose(p[0], p[1] - 0.045, p[2], angle, rx);
            }
          },
          false,
        );
        yield u < 0 ? 0 : 1;
      }

      mt.montre(false);
    }
  } finally {
    R.mainsScene = null;
    R.jette(mt);
  }
}

/** Sous la grande voûte, sur le cintre : le dos de l'arc, et la place de chaque voussoir. */
const dos = (x) => -0.02 + 0.1 * x - 0.05 * x * x;
const siege = (i) => {
  const x = 0.415 * i;
  const s = 0.1 - 0.1 * x;
  const distance = hypot(1, s);
  return i < 4
    ? {
        x: x - (s / distance) * 0.13,
        y: dos(x) + 0.012 + 0.13 / distance - 0.18 + 0.0,
        rz: Math.atan(s),
      }
    : null;
};

const surArc = (type) =>
  async function* (recit, travail, j, q, options = {}) {
    const angle = atan2(q.oeil[0] - q.f.x, q.oeil[2] - q.f.z);
    (options.L ||= []).push(
      recit.chose(q.bas ? 'arceauB' : 'arceau').pose(q.f.x, q.f.y, q.f.z, angle),
    );
    yield* maconner(
      recit,
      travail,
      j,
      { ...q, a: angle },
      { ...options, type, w: [0.19, 0.13], place: siege, max: 4 },
    );
  };

export const voussoyer = surArc('voussoir');
export const claveler = surArc('claveau');

/** Dalle le sol, à genoux : le mortier, la dalle, un coup de maillet. */
export async function* daller(R, T, j) {
  const monde = R.monde;
  const joueur = R.joueur;
  const angle = -PI / 2;
  const cosinus = cos(angle);
  const sinus = sin(angle);
  const objet = R.chose('truelle');
  const mt = R.chose('maillet').montre(false);
  let P = T.D.ici(T.D.libre(T));
  let u = 1;
  let v = 0;
  let avancee = 0;
  let avancee2 = 0.42;
  let ph = 0;
  let d = null;
  let li = null;
  let cote = 1;
  let y = 0;
  let i = -1;
  const vue = () => campe(R, P[0], P[1] + 0.04, P[2], 0.88, { a: angle, h: 1.16 });
  const W = (x, h, z) => [P[0] + cosinus * x + sinus * z, P[1] + h, P[2] - sinus * x + cosinus * z];
  await vue();
  R.mainsScene = mains(() => {
    if (ph === 0) {
      const p = W(u * 0.22, 0.055 + 0.13 * (1 - v), 0.16 + 0.05 * (1 - v));
      objet.pose(p[0], p[1], p[2], angle - u * 0.5, -0.22 * (1 - v), -u * 0.18);
      return prises(objet, TR);
    }

    if (ph === 1) {
      const A = W(cote * 0.75, 0.12, 0.52);
      const B = W(0, 0.075, 0);
      d.pose(
        lerp(A[0], B[0], avancee),
        lerp(A[1], B[1], avancee) + 0.16 * sin(avancee * PI),
        lerp(A[2], B[2], avancee),
        angle + 0.5 * (1 - avancee),
      );
      return prises(d, deux(0.3, 0, 0.04));
    }

    return { d: brandit(mt, { a: angle }, W(0.1, y + 0.04, 0.06), avancee2) };
  });
  try {
    for (;;) {
      if (!T.engage(j)) {
        return;
      }

      i = T.D.prend(T);
      T.D.pile(R, T);
      P = T.D.ici(i);
      cote = T.stock && (T.stock.x - P[0]) * cosinus - (T.stock.z - P[2]) * sinus < 0 ? -1 : 1;
      vue();
      li = litM(R, [0.27, 0.27], 0.04).pose(P[0], P[1], P[2], angle).haut(0);
      ph = 0;
      u = 1;
      v = 0;
      avancee = 0;
      avancee2 = 0.42;
      objet.montre(true);
      let dit = 0;
      await R.anime(
        1.05,
        (g) => {
          const une = (nombre, at, action) => {
            if (dit < nombre && g >= at) {
              dit = nombre;
              action();
            }
          };

          if (g < 0.34) {
            v = fil(g, [[0, 0], [0.07, 1], [0.28, 1], [0.34, 0]]);
            u = fil(g, [[0, 1], [0.06, 1], [0.29, -1], [0.34, -1]]);
            const part = clamp((g - 0.06) / 0.23);
            li.haut(part ? 0.35 + 0.65 * part : 0, 0.5 + 0.5 * part);
          }

          une(1, 0.06, () => R.jeu.son('truelle'));
          une(2, 0.34, () => {
            objet.montre(false);
            d = R.chose('dalle');
            ph = 1;
          });
          if (ph === 1) {
            avancee = fil(g, [[0.34, 0], [0.68, 1]]);
          }

          une(3, 0.68, () => {
            R.jeu.son('pose');
            monde.fx.puff(P[0], P[1] + 0.05, P[2], 0.34, MORTIER, [0, 0.1, 0], 0.6);
          });
          une(4, 0.72, () => {
            ph = 2;
            mt.montre(true);
          });
          if (ph === 2) {
            avancee2 = elan(clamp((g - 0.72) / 0.28), 0.55);
            y = g > 0.874 ? 0.035 : 0.075;
            d.pose(P[0], P[1] + y, P[2], angle);
          }

          une(5, 0.874, () => {
            R.jeu.son('maillet');
            monde.shake = 0.03;
          });
        },
        false,
      );
      mt.montre(false);
      R.jette(d);
      R.jette(li);
      d = li = null;
      T.D.dalle(R, i);
      i = -1;
      yield 1;
    }
  } finally {
    R.mainsScene = null;
    if (i >= 0) {
      T.pris.delete(i);
    }

    for (const o of [objet, mt, d, li]) {
      if (o) {
        R.jette(o);
      }
    }

    joueur.defige();
  }
}
