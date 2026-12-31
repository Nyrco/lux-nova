import { Corde, prises, TENUES } from './objets.js';
import { TONS, Vitre, eclat, famille } from './vitrail.js';
import { brandit, campe, elan, fil, mains } from './mouvement.js';
import { clamp, lerp, rng } from '../core/util.js';
const { PI, sin, cos, min, max, floor, hypot, atan2 } = Math;

// Les gestes du verre, à refaire autant de fois qu'il faut. Même façon de faire que dans metiers.js
// : des coups brefs, qui s'enchaînent.

/**
 * La feuille de verre : le trait de craie qui la partage, et ses coins. u vers la droite, v vers le
 * fond de la table.
 */
const trait = (t) => [-0.2 + 0.4 * t, 0.03 + 0.032 * sin((t - 0.12) * 5.4)];
const TRAIT = Array.from({ length: 25 }, (_, i) => trait(i / 24));
const COINS = [[-0.2, -0.24], [0.2, -0.24], [0.2, 0.25], [-0.2, 0.25]];
const place = (point, angle) => {
  const cosinus = cos(angle);
  const sinus = sin(angle);
  return (u, v, h = 0) => [
    point.x + cosinus * u - sinus * v, point.y + h, point.z - sinus * u - cosinus * v,
  ];
};

/**
 * Coupe le verre : le fer rouge suit la craie d'un trait, une goutte d'eau, et la feuille s'ouvre.
 * ton(T) : la couleur du morceau.
 */
export const couper = (ton) =>
  async function* (recit, travail, j) {
    const monde = recit.monde;
    const point = travail.B;
    const angle = point.a;
    const W = place(point, angle);
    const sinus = sin(angle);
    const cosinus = cos(angle);
    const sur = (liste) => liste.map(([x, y]) => W(x, y, 0.007));
    const fer = recit.chose('ferV');
    let liste = [];
    let avancee = 0;
    let avancee2 = 1;
    let g = 0;
    let ph = 0;
    const ote = () => {
      for (const o of liste) {
        recit.jette(o);
      }

      liste = [];
    };

    await campe(recit, point.x, point.y, point.z, 0.7, { a: angle, h: 1.5 });
    recit.mainsScene = mains(() => {
      if (ph) {
        const p = W(-0.19, 0.005, 0.075 + 0.16 * (1 - g));
        const e = 0.14 + 0.12 * (1 - g);
        return {
          d: {
            g: [p[0] + sinus * e, p[1], p[2] + cosinus * e],
            ax: [0.3, 0.75, 0.3],
            dn: [-sinus * 0.12, -0.62, -cosinus],
          },
        };
      }

      const p = W(...trait(avancee), 0.006 + 0.16 * avancee2);
      const i = 0.46;
      const y = -0.022 * cos(i) - 0.375 * sin(i);
      const z = 0.022 * sin(i) - 0.375 * cos(i);
      const b = angle + 0.95 - 0.35 * avancee;
      fer.pose(p[0] - sin(b) * z, p[1] - y, p[2] - cos(b) * z, b, -i);
      return { d: prises(fer, TENUES.ferV).d };
    });
    try {
      for (;;) {
        if (!travail.engage(j)) {
          return;
        }

        const teinte = TONS[ton(travail)];
        const hasard = rng(31 + travail.d[j]);
        const v = (P) => recit.suit(new Vitre(monde, eclat(P, hasard, 0.005), teinte));
        const A = v([COINS[0], COINS[1], ...TRAIT.slice().reverse()]);
        const D = v([COINS[2], COINS[3], ...TRAIT]);
        const cr = recit.suit(new Corde(monde, 0.0024, 24, 'craieF'));
        const fe = recit.suit(new Corde(monde, 0.001, 24, 'craieF')).montre(false);
        liste = [A, D, cr, fe];
        ph = 0;
        avancee = 0;
        avancee2 = 1;
        g = 0;
        fer.montre(true);
        let dit = 0;
        const met = (o, k) => {
          const p = W(0, 0.3 * (1 - k));
          o.pose(p[0], p[1], p[2], angle);
        };

        cr.file(sur(TRAIT), 0).montre(false);
        await recit.anime(
          1.3,
          (k) => {
            const une = (nombre, at, action) => {
              if (dit < nombre && k >= at) {
                dit = nombre;
                action();
              }
            };

            const e = fil(k, [[0, 0], [0.13, 1], [1, 1]]);
            if (e < 1 || dit < 1) {
              met(A, e);
              met(D, e);
            }

            une(1, 0.13, () => {
              met(A, 1);
              met(D, 1);
              cr.montre(true);
              recit.jeu.son('raye');
            });
            avancee2 = fil(k, [[0, 1], [0.15, 0], [0.6, 0], [0.7, 1]]);
            avancee = clamp((k - 0.15) / 0.45);
            if (dit === 1 && avancee > 0) {
              const n = min(23, floor(avancee * 24));
              cr.file(sur(TRAIT.slice(n)), 0);
              if (n > 1) {
                fe.montre(true).file(sur(TRAIT.slice(0, n + 1)), 0);
              }
            }

            une(2, 0.6, () => {
              cr.montre(false);
            });
            une(3, 0.66, () => {
              ph = 1;
              fer.montre(false);
            });
            if (ph) {
              g = fil(k, [[0.66, 0], [0.78, 1], [0.9, 0.2]]);
            }

            une(4, 0.78, () => recit.jeu.son('eau'));
            une(5, 0.84, () => {
              recit.jeu.son('craque');
              recit.jeu.son('verre');
              fe.montre(false);
            });
            if (dit === 5) {
              const q = fil(k, [[0.84, 0], [0.95, 1]]);
              const p = W(0, 0.036 * q);
              D.pose(p[0], p[1], p[2], angle + 0.018 * q);
            }
          },
          false,
        );
        travail.depuis = [[...W(0, 0.15), angle]];
        ote();
        yield 1;
      }
    } finally {
      recit.mainsScene = null;
      ote();
      recit.jette(fer);
      recit.joueur.defige();
    }
  };

/** Un morceau de verre coupé, tel qu'on le range. */
export const morceau =
  (ton, i = 0) =>
  (recit) =>
    new Vitre(
      recit.monde,
      eclat([[-0.1, -0.07], [0.09, -0.09], [0.11, 0.06], [-0.07, 0.08]], rng(40 + i)),
      TONS[ton],
    );

const rond = (rayon, n = 22) =>
  Array.from({ length: n }, (_, i) => [
    cos((i / n) * 2 * PI) * rayon, sin((i / n) * 2 * PI) * rayon,
  ]);
/**
 * Assemble un panneau, en trois temps : le dernier verre, le plomb autour, deux clous. Il reste sur
 * la table comme on l'a laissé. teinte(T) : 0 rouges, 1 bleus.
 */
export const sertir = (teinte) =>
  async function* (recit, travail, j) {
    const monde = recit.monde;
    const point = travail.C;
    const angle = point.a;
    const W = place(point, angle);
    const sinus = sin(angle);
    const cosinus = cos(angle);
    const pose = (o, u, v, hauteur, largeur = 0) => o.pose(...W(u, v, hauteur), angle + largeur);
    let ph = 0;
    let avancee = 0;
    let avancee2 = 0;
    let u = 0.42;
    let P = [0, 0, 0];
    const mt = recit.chose('marteau').montre(false);
    const file = (k) => {
      const n = max(2, Math.round(28 * k));
      S.pb.montre(true).file(
        Array.from({ length: n + 1 }, (_, i) => {
          const w = -PI / 2 + (i / n) * k * 2 * PI;
          return W(cos(w) * 0.088, sin(w) * 0.088, 0.017);
        }),
        0,
      );
    };

    let S = travail.pn;
    const neuf = () => {
      const k = teinte(travail);
      S = travail.pn = {
        k: 0,
        p: recit.suit(famille(monde, k)).pose(...W(0, 0, 0.006), angle, -PI / 2),
        trou: pose(
          recit.suit(new Vitre(monde, rond(0.092), [0.86, 0.8, 0.66], 0.003)),
          0,
          0,
          0.006,
        ),
        v: recit.suit(new Vitre(monde, rond(0.082), TONS[k ? 'blanc' : 'rouge'])).montre(false),
        pb: recit.suit(new Corde(monde, 0.0052, 28, 'plombF')).montre(false),
        cl: [],
      };
      if (travail.t.f[j] % 3) {
        S.k = 1;
        pose(S.v.montre(true), 0, 0, 0.01);
      }

      if (travail.t.f[j] % 3 > 1) {
        S.k = 2;
        file(1);
      }
    };

    const ote = () => {
      for (const o of [S.p, S.trou, S.v, S.pb, ...S.cl]) {
        recit.jette(o);
      }

      travail.pn = null;
    };

    await campe(recit, point.x, point.y, point.z, 0.74, { a: angle, h: 1.52 });
    recit.mainsScene = mains(() => {
      if (ph === 3) {
        return { d: brandit(mt, { a: angle }, P, u) };
      }

      if (ph === 1) {
        const v = S.v;
        pose(
          v,
          lerp(0.32, 0, avancee),
          lerp(-0.42, 0, avancee),
          0.012 + 0.16 * sin((0.25 + 0.75 * avancee) * PI),
          0.5 * (1 - avancee),
        );
        return {
          d: {
            g: [
              v.x + cosinus * 0.07 + sinus * 0.05, v.y + 0.03, v.z - sinus * 0.07 + cosinus * 0.05,
            ],
            ax: [0.2, 0.5, 0.3],
            dn: [-cosinus * 0.5, -0.6, sinus * 0.5],
          },
        };
      }

      if (ph === 2) {
        const w = -PI / 2 + avancee2 * 2 * PI;
        const p = W(cos(w) * 0.088, sin(w) * 0.088, 0.05);
        return {
          d: {
            g: [
              p[0] + sinus * 0.06 + cosinus * 0.03, p[1] + 0.02,
              p[2] + cosinus * 0.06 - sinus * 0.03,
            ],
            ax: [0.2, 0.6, 0.3],
            dn: [-sinus * 0.4, -0.8, -cosinus * 0.4],
          },
        };
      }

      return {};
    });
    try {
      for (;;) {
        if (!travail.engage(j)) {
          return;
        }

        if (!S || S.p.mort) {
          neuf();
        }

        if (S.k === 0) {
          ph = 1;
          avancee = 0;
          S.v.montre(true);
          await recit.anime(0.42, (k) => {
            avancee = k;
          });
          recit.jeu.son('verre');
          pose(S.v, 0, 0, 0.01);
          S.k = 1;
          ph = 2;
          avancee2 = 0;
          yield 1;
        } else if (S.k === 1) {
          ph = 2;
          avancee2 = 0;
          recit.jeu.son('raclage');
          await recit.anime(0.66, (k) => {
            avancee2 = k;
            file(max(0.05, k));
          });
          S.k = 2;
          yield 1;
        } else {
          for (const x of [0.35, -0.35]) {
            const q = W(x, 0.02, 0.005);
            const o = recit.chose('clouP').pose(q[0], q[1] + 0.012, q[2], angle);
            S.cl.push(o);
            P = [q[0], q[1] + 0.09, q[2]];
            ph = 3;
            mt.montre(true);
            let dit = 0;
            await recit.anime(
              0.34,
              (k) => {
                u = elan(k);
                if (k >= 0.5 && !dit) {
                  dit = 1;
                  recit.jeu.son('clair');
                  o.pose(q[0], q[1] - 0.028, q[2], angle);
                }
              },
              false,
            );
            if (x > 0) {
              yield 0;
            }
          }

          mt.montre(false);
          ph = 0;
          recit.jeu.son('fini');
          travail.depuis = [[...W(0, 0, 0.02), angle]];
          ote();
          yield 1;
          if (travail.peut(j)) {
            neuf();
          }
        }
      }
    } finally {
      recit.mainsScene = null;
      recit.jette(mt);
      if (S && S.k === 0 && !S.p.mort) {
        S.v.montre(false);
      }

      recit.joueur.defige();
    }
  };

/**
 * Là-haut, dans la baie : un panneau de verre entre les barres de fer, et deux clavettes pour le
 * tenir.
 */
export async function* sceller(R, T, j, q, { t = 0.3, L = [] } = {}) {
  const monde = R.monde;
  const joueur = R.joueur;
  const point = q.f;
  const k = floor(T.n / T.lot) & 1;
  const angle = atan2(q.oeil[0] - point.x, q.oeil[2] - point.z);
  const cosinus = cos(angle);
  const sinus = sin(angle);
  const W = (x, y, z) => [
    point.x + cosinus * x + sinus * z, point.y + y, point.z - sinus * x + cosinus * z,
  ];
  const met = (x, y, i) => L.push(R.suit(famille(monde, i)).pose(...W(x, y, 0.022), angle));
  L.push(R.chose('armature').pose(point.x, point.y, point.z, angle));
  met(0, -0.79, 1 - k);
  met(-0.71, -0.79, k);
  met(0.71, -0.79, k);
  met(-0.71, 0, 1 - k);
  if (!T.engage(j)) {
    return;
  }

  joueur.poste(q.oeil, [point.x, point.y - 0.02, point.z], t);
  const p = R.suit(famille(monde, k));
  const mt = R.chose('marteau').montre(false);
  L.push(p);
  let avancee = 0;
  let ph = 0;
  let u = 0.42;
  let P = null;
  R.mainsScene = mains(() => {
    if (ph) {
      return { d: brandit(mt, { a: angle }, P, u) };
    }

    p.pose(
      ...W(lerp(0.1, 0, avancee), lerp(-0.62, 0, avancee), lerp(0.42, 0.022, avancee)),
      angle,
      -0.5 * (1 - avancee),
    );
    return prises(p, p.tenue);
  });
  try {
    await R.anime(0.52, (avancee2) => {
      avancee = avancee2;
    });
    R.jeu.son('verre');
    yield 0;
    for (const x of [0.355, -0.355]) {
      const w = W(x, 0.1, 0.055);
      const o = R.chose('clavette').pose(w[0], w[1] + 0.05, w[2], angle);
      L.push(o);
      P = [w[0], w[1] + 0.13, w[2]];
      ph = 1;
      mt.montre(true);
      let dit = 0;
      await R.anime(
        0.36,
        (avancee2) => {
          u = elan(avancee2);
          if (avancee2 >= 0.5 && !dit) {
            dit = 1;
            R.jeu.son('clair');
            o.pose(w[0], w[1] - 0.01, w[2], angle);
          }
        },
        false,
      );
      yield x > 0 ? 0 : 1;
    }
  } finally {
    R.mainsScene = null;
    R.jette(mt);
  }
}
