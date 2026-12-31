import * as THREE from 'three';
import { prises, quat, Corde } from './objets.js';
import { devant } from './gestes.js';
import { GrandeRoue, SOL_ROUE } from './engins.js';
import { OEIL } from './marche.js';
import {
  Cloche,
  gibet,
  PENDUES,
  barre,
  fourches,
  pain,
  table,
  TABLE,
  bati,
  plaqueBrulee,
  potenceB,
  traineau,
} from './bronze.js';
import { Etincelles } from './objets.js';
import { Eclats } from './imagier.js';
import { G } from '../gfx/pipeline.js';
import { freeCraft } from '../world/pool.js';
import { GND } from '../world/terrain.js';
import { clamp, lerp } from '../core/util.js';
const { PI, tan, sin, cos, abs, min, max, hypot, atan2, floor, random } = Math;
const TAU = PI * 2;

// Les gestes du fondeur, vus par les yeux du joueur : frapper le bronze, pousser la planche, poser
// les lettres,
// danser sur la fosse, percer le four, casser la croûte, tenir une corde qui vous soulève.
const vecteur = new THREE.Vector3();
const vecteur2 = new THREE.Vector3();
const vecteur3 = new THREE.Vector3();
const vecteur4 = new THREE.Vector3(0, 1, 0);
const matrice = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
/**
 * Pose un outil par sa tête : tete, où elle est ; w, d'où vient le manche ; l, de la tête à la
 * main.
 */
const parLaTete = (o, tete, w, l) => {
  vecteur2.set(-w[0], -w[1], -w[2]).normalize();
  vecteur.crossVectors(vecteur2, vecteur4).normalize();
  vecteur3.crossVectors(vecteur, vecteur2);
  quaternion.setFromRotationMatrix(matrice.makeBasis(vecteur, vecteur2, vecteur3));
  return o.oriente(
    tete[0] - vecteur2.x * l,
    tete[1] - vecteur2.y * l,
    tete[2] - vecteur2.z * l,
    quaternion,
  );
};

/**
 * n coups de maillet, de côté, sur le flanc de quelque chose qui sonne. P : le point frappé. son :
 * un nom, ou f(i).
 */
export async function tape(
  Q,
  P,
  n,
  txt,
  {
    nom = 'Frapper',
    d = 0.92,
    h = 1.5,
    a,
    sol,
    son,
    fn,
    garde,
    type = 'maillet',
    l = 0.285,
    r = 0.072,
    vue,
    tout,
  } = {},
) {
  const point = devant(Q, ...(vue || P), d, { h, a, sol });
  const objet = Q.chose(type);
  const cosinus = cos(point.a);
  const sinus = sin(point.a);
  let u = 0;
  let avancee = 0;
  const pt = (x, y, z) => [
    P[0] + cosinus * x + sinus * z, P[1] + y, P[2] - sinus * x + cosinus * z,
  ];
  const di = (x, y, z) => [cosinus * x + sinus * z, y, -sinus * x + cosinus * z];
  Q.mainsScene = () => {
    const v = 1 - u;
    parLaTete(
      objet,
      pt(
        r + 0.17 * v + 0.25 * (1 - avancee),
        0.05 * v - 0.35 * (1 - avancee),
        0.03 + 0.16 * v + 0.1 * (1 - avancee),
      ),
      di(lerp(0.62, 0.3, v), -0.38, 0.86),
      l,
    );
    return { d: prises(objet).d };
  };

  Q.but(txt);
  Q.anime(0.4, (v) => {
    avancee = v;
  });
  for (let i = 0; i < n; i++) {
    if (tout && !i) {
      await Q.attend(d * 0.55);
    } else {
      await Q.toc(nom);
    }

    await Q.anime(0.09, (v) => {
      u = -0.16 * sin(v * PI);
    });
    await Q.anime(
      0.09,
      (v) => {
        u = v;
      },
      false,
    );
    if (typeof son === 'function') {
      son(i);
    } else if (son) {
      Q.jeu.son(son);
    }

    Q.monde.shake = 0.05;
    fn?.(i);
    await Q.anime(0.22, (v) => {
      u = 1 - v;
    });
  }

  Q.but(null);
  await Q.anime(0.22, (v) => {
    avancee = 1 - v;
  });
  Q.mainsScene = null;
  Q.jette(objet);
  if (!garde) {
    Q.joueur.defige(point.x, point.z);
  }

  return point;
}

/**
 * Le maillet frappe de face, à plat, ce qui est devant le joueur. v : recul, 0 au contact ; k : 1
 * quand il est levé.
 */
const deFace = (mt, P, angle, v, k, l = 0.285) => {
  const cosinus = cos(angle);
  const sinus = sin(angle);
  const pt = (x, y, z) => [
    P[0] + cosinus * x + sinus * z, P[1] + y, P[2] - sinus * x + cosinus * z,
  ];
  const di = (x, y, z) => [cosinus * x + sinus * z, y, -sinus * x + cosinus * z];
  return parLaTete(
    mt,
    pt(0.1 * v + 0.15 * (1 - k), 0.06 * v - 0.35 * (1 - k), 0.074 + 0.26 * v + 0.15 * (1 - k)),
    di(lerp(0.7, 0.42, v), lerp(-0.42, -0.3, v), lerp(0.48, 0.78, v)),
    l,
  );
};

/**
 * On casse la croûte de terre brûlée. L : [[u, v], …], où l'on frappe ; fn(i) après chaque coup.
 */
export async function decroute(
  Q,
  c,
  L,
  txt,
  { fn, type = 'maillet', nom = 'Frapper', d = 1.02 } = {},
) {
  const joueur = Q.joueur;
  const objet = Q.chose(type);
  const eclats = new Eclats(Q, null, 60, plaqueBrulee());
  const pl = (u, v) => {
    const p = c.peau(u, v);
    const o = c.peau(u, v, 1);
    const angle = atan2(o[0] - p[0], o[2] - p[2]);
    return { p, a: angle, n: [sin(angle), 0, cos(angle)] };
  };

  const vue = (u, v) => {
    const e = c.peau(u, 0, 0);
    const q = pl(u, v);
    return [[e[0] + q.n[0] * d, GND + 1.55, e[2] + q.n[2] * d], [q.p[0], q.p[1] + 0.1, q.p[2]]];
  };

  let [U, V] = L[0];
  let u = 0;
  let avancee = 0;
  joueur.fige(...vue(U, V), 0.8);
  await Q.attend(0.8);
  Q.but(txt);
  Q.mainsScene = () => {
    const q = pl(U, V);
    deFace(objet, q.p, q.a, 1 - u, avancee);
    return { d: prises(objet).d };
  };

  await Q.anime(0.35, (v) => {
    avancee = v;
  });
  for (let i = 0; i < L.length; i++) {
    const [u1, v1] = L[i];
    if (i) {
      const u0 = U;
      const v0 = V;
      await Q.anime(0.55, (avancee2) => {
        U = lerp(u0, u1, avancee2);
        V = lerp(v0, v1, avancee2);
        const w = vue(U, V);
        const fixe = joueur.fixe;
        fixe.p = w[0];
        fixe.v = w[1];
        fixe.d = 0.001;
      });
    }

    await Q.toc(nom);
    await Q.anime(0.09, (v) => {
      u = -0.18 * sin(v * PI);
    });
    await Q.anime(
      0.08,
      (v) => {
        u = v;
      },
      false,
    );
    Q.jeu.son('maillet');
    Q.jeu.son('gravier');
    Q.monde.shake = 0.07;
    const q = pl(U, V);
    c.ecroute(U, V, 0.66);
    for (const [du, dv] of [[0, 0], [0.03, 0.12], [-0.03, -0.1], [0.05, -0.16], [-0.05, 0.15]]) {
      eclats.jaillit(pl(U + du, V + dv).p, [q.n[0] * 0.6, 0.1, q.n[2] * 0.6], 4);
    }

    Q.monde.fx.puff(
      q.p[0],
      q.p[1],
      q.p[2],
      0.5,
      [0.34, 0.26, 0.18],
      [q.n[0] * 0.4, 0.1, q.n[2] * 0.4],
      1.2,
    );
    fn?.(i);
    await Q.anime(0.22, (v) => {
      u = 1 - v;
    });
  }

  Q.but(null);
  await Q.anime(0.25, (v) => {
    avancee = 1 - v;
  });
  Q.mainsScene = null;
  Q.jette(objet);
  const w = vue(U, V)[0];
  return {
    fin() {
      joueur.defige(w[0], w[2]);
    },
  };
}

/**
 * Un coup franc sur la pince de la cloche. son() : ce qu'on entend ; après, on reste là, à écouter.
 */
export async function frappe(
  Q,
  c,
  u,
  { v = 0.13, nom = 'Frapper', txt, son, type = 'maillet', d = 1.02, n = 1, fn } = {},
) {
  const joueur = Q.joueur;
  const objet = Q.chose(type);
  const e = c.peau(u, v);
  const o = c.peau(u, v, 1);
  const angle = atan2(o[0] - e[0], o[2] - e[2]);
  const P = [e[0] + sin(angle) * d, GND + 1.55, e[2] + cos(angle) * d];
  let avancee = 0;
  let avancee2 = 0;
  joueur.fige(P, [e[0], e[1] + 0.3, e[2]], 0.7);
  await Q.attend(0.7);
  if (txt) {
    Q.but(txt);
  }

  Q.mainsScene = () => {
    deFace(objet, e, angle, 1 - avancee, avancee2);
    return { d: prises(objet).d };
  };

  await Q.anime(0.35, (q) => {
    avancee2 = q;
  });
  for (let i = 0; i < n; i++) {
    await Q.toc(nom);
    await Q.anime(0.13, (q) => {
      avancee = -0.3 * sin(q * PI);
    });
    await Q.anime(
      0.09,
      (q) => {
        avancee = q;
      },
      false,
    );
    son?.(i);
    Q.monde.shake = 0.06;
    fn?.(i);
    await Q.anime(0.25, (q) => {
      avancee = 1 - q;
    });
  }

  Q.but(null);
  await Q.anime(0.3, (q) => {
    avancee2 = 1 - q;
  });
  Q.mainsScene = null;
  Q.jette(objet);
  return {
    fin() {
      joueur.defige(P[0], P[2]);
    },
    P,
  };
}

/** La brouette du fondeur : ses deux cloches d'essai balancent aux cahots. */
export class Brouette {
  constructor(recit, x, z, a) {
    this.Q = recit;
    this.b = recit.chose('brouette');
    this.g = recit.chose(gibet(), freeCraft());
    this.c = PENDUES.map(([, , r]) => {
      const cloche = new Cloche(recit.monde, r, { n: 28 });
      recit.choses.push(cloche);
      return cloche;
    });
    this.th = [[0, 0, 0, 0], [0, 0, 0, 0]];
    this.A = null;
    this.tin = 0;
    this.pose(x, z, a);
    this.stop = recit.chaque((dt) => this.maj(dt));
  }

  /** a : cap de la brouette, la roue devant. */
  pose(x, z, a) {
    this.x = x;
    this.z = z;
    this.a = a;
    const o = a - PI / 2;
    this.b.pose(x, GND, z, o);
    this.g.pose(x, GND, z, o);
    const cosinus = cos(o);
    const sinus = sin(o);
    this.c.forEach((element, i) => {
      const [u, y, r] = PENDUES[i];
      const t = this.th[i];
      const q = quat(t[0], o, t[2]);
      const l = 2.14 * r;
      const v = new THREE.Vector3(0, -l, 0).applyQuaternion(q);
      element.oriente(x + cosinus * u + v.x, GND + y + l + v.y, z - sinus * u + v.z, q);
    });
    return this;
  }

  /** Où frapper la cloche i, du côté (sin b, cos b). */
  pt(i, b) {
    const o = this.a - PI / 2;
    const [u, y, rayon] = PENDUES[i];
    return [
      this.x + cos(o) * u + sin(b) * rayon * 0.93, GND + y + rayon * 0.16,
      this.z - sin(o) * u + cos(b) * rayon * 0.93,
    ];
  }

  /** Elle suit celui qui la pousse, ou reste où il la laisse. */
  suit(A) {
    this.A = A;
    if (!A) {
      for (const t of this.th) {
        t[3] += 0.4;
      }
    }

    return this;
  }

  pousse(i, v) {
    this.th[i][1] += v;
  }

  maj(tin) {
    const acteur = this.A;
    const route = acteur?.route;
    if (acteur) {
      const angle = acteur.p.a;
      const u = sin(angle);
      const v = cos(angle);
      this.pose(acteur.x + u * 1.22, acteur.z + v * 1.22, angle);
    }

    if (route && (this.tin -= tin) < 0) {
      this.tin = 0.24 + random() * 0.42;
      const i = random() < 0.5 ? 0 : 1;
      this.th[i][1] += (random() - 0.5) * 1.5;
      this.th[i][3] += (random() - 0.5) * 2.4;
      this.Q.jeu.son_?.sonne(i ? 523.3 : 1174.7, {
        v: 0.2 + random() * 0.2,
        long: 0.22,
        ou: [this.x, GND + 1, this.z],
        portee: 26,
      });
    }

    let vif = acteur;
    this.th.forEach((t, i) => {
      const w = 9.8 / (2.0 * PENDUES[i][2]);
      for (const j of [0, 2]) {
        t[j + 1] += (-w * sin(t[j]) - t[j + 1] * 1.5) * tin;
        t[j] = clamp(t[j] + t[j + 1] * tin, -0.55, 0.55);
        if (abs(t[j]) > 0.002) {
          vif = 1;
        }
      }
    });
    if (vif) {
      this.pose(this.x, this.z, this.a);
    }
  }
}

/**
 * Trois barres d'essai pendues à un portique : la rouge, la dorée, la blanche. Le joueur se tient
 * du côté (sin a, cos a).
 */
export class Barres {
  constructor(recit, x, z, a) {
    Object.assign(this, { Q: recit, x, z, a });
    recit.chose(fourches(), freeCraft()).pose(x, GND, z, a);
    this.b = [-1, 0, 1].map((al) => recit.suit(barre(recit.monde, 0, al)));
    this.t = [[0.02, 0], [-0.015, 0], [0.01, 0]];
    this.pose();
    this.stop = recit.chaque((dt) => this.maj(dt));
  }

  at(i) {
    const u = (i - 1) * 0.4;
    return [this.x + cos(this.a) * u, GND + 1.28, this.z - sin(this.a) * u];
  }

  pt(i) {
    const p = this.at(i);
    return [p[0] + sin(this.a) * 0.02, p[1] - 0.2, p[2] + cos(this.a) * 0.02];
  }

  pousse(i, v) {
    this.t[i][1] += v;
  }

  pose() {
    this.b.forEach((element, i) => {
      const p = this.at(i);
      element.pose(p[0], p[1], p[2], this.a, this.t[i][0]);
    });
  }

  maj(dt) {
    let vif = 0;
    for (const t of this.t) {
      t[1] += (-46 * sin(t[0]) - t[1] * 1.3) * dt;
      t[0] = clamp(t[0] + t[1] * dt, -0.5, 0.5);
      if (abs(t[0]) > 0.001 || abs(t[1]) > 0.01) {
        vif = 1;
      }
    }

    if (vif) {
      this.pose();
    }
  }

  /** La blanche casse : le haut reste pendu, le bas tombe. */
  casse() {
    const recit = this.Q;
    const monde = recit.monde;
    const [x, , z] = this.at(2);
    const sinus = sin(this.a);
    const cosinus = cos(this.a);
    this.b[2].montre(false);
    this.b[2] = recit.suit(barre(monde, 1, 1));
    this.pose();
    this.pousse(2, 3);
    const bas = (this.bas = recit.suit(barre(monde, 2, 1)));
    const y0 = GND + 1.28 - 0.29;
    let son = 0;
    recit.anime(
      0.42,
      (avancee) => {
        const r = (PI / 2) * avancee;
        const y = lerp(y0, GND + 0.025, avancee * avancee);
        const d = 0.3 * avancee + 0.29 * sin(r);
        bas.pose(
          x - sinus * 0.3 * avancee + sinus * 0.29 * sin(r) * 1,
          y + 0.29 * cos(r),
          z - cosinus * 0.3 * avancee + cosinus * 0.29 * sin(r) * 1,
          this.a,
          r,
        );
        void d;
        if (avancee > 0.97 && !son) {
          son = 1;
          recit.jeu.son('clair');
        }
      },
      false,
    );
    return bas;
  }
}

/**
 * Compte à la table : huit pains de cuivre en deux rangs de quatre, et l'étain qu'on pose devant. T
 * : { x, z, a }. Rend le nombre de pains d'étain.
 */
export class Compte {
  constructor(recit, x, z, a) {
    Object.assign(this, { Q: recit, x, z, a, n: 0 });
    this.t = recit.chose(table(), freeCraft()).pose(x, GND, z, a);
    this.t.d = [0.95, 0.8, 0.35];
    this.cu = Array.from({ length: 8 }, (_, i) =>
      recit
        .suit(pain(recit.monde))
        .pose(...this.au(...this.cuivre(i)), a + PI / 2 + 0.05 * sin(i * 5)),
    );
    this.et = Array.from({ length: 5 }, (_, i) =>
      recit.suit(pain(recit.monde, 1)).pose(...this.au(...this.tas(i)), a + 0.06 * sin(i * 7)),
    );
  }

  au(u, y, v) {
    const cosinus = cos(this.a);
    const sinus = sin(this.a);
    return [this.x + cosinus * u + sinus * v, GND + y, this.z - sinus * u + cosinus * v];
  }

  cuivre(i) {
    return [(i - 3.5) * 0.096 + (i < 4 ? -0.03 : 0.03), TABLE + 0.002, -0.02];
  }

  tas(i) {
    return i < 2
      ? [-0.115 + 0.23 * i, TABLE + 0.04, -0.215]
      : [-0.23 + 0.23 * (i - 2), TABLE + 0.002, -0.215];
  }

  devant(i) {
    return [
      [-0.174, 0.174, -0.174, 0.174, 0][i],
      TABLE + (i === 4 ? 0.042 : 0.002),
      [0.15, 0.15, 0.243, 0.243, 0.196][i],
    ];
  }

  async joue(txt) {
    const { Q: recit, a: angle } = this;
    const joueur = recit.joueur;
    const cosinus = cos(angle);
    const sinus = sin(angle);
    const E = this.au(0, OEIL - 0.04, 0.66);
    let g = null;
    let avancee = 0;
    joueur.fige(E, this.au(0, TABLE - 0.04, 0), 0.9);
    await recit.attend(0.9);
    recit.mainsScene = () =>
      g
        ? {
            d: {
              g: [g[0], g[1] + 0.05 + 0.3 * (1 - avancee), g[2]],
              ax: [-cosinus, 0, sinus],
              dn: [-sinus, -0.55, -cosinus],
              ep: 0.05,
            },
          }
        : {};
    const va = async (o, P) => {
      g = [o.x, o.y, o.z];
      await recit.anime(0.22, (v) => {
        avancee = v;
      });
      const liste = [...g];
      recit.jeu.son('prend');
      await recit.anime(0.5, (v) => {
        g = liste.map((q, i) => lerp(q, P[i], v) + (i === 1 ? 0.13 * sin(v * PI) : 0));
        o.pose(...g, angle);
      });
      recit.jeu.son('clair');
      await recit.anime(0.2, (v) => {
        avancee = 1 - v;
      });
      g = null;
    };

    for (;;) {
      const n = this.n;
      const liste = [
        n < 5 && { nom: n ? 'Encore un' : 'Poser un pain', cle: 1 },
        n && { nom: 'En ôter un', cle: -1 },
        n && { nom: 'C’est assez', cle: 0 },
      ].filter(Boolean);
      if (n < 2) {
        recit.bonRang = 0;
      } else {
        recit.bonRang = liste.length - 1;
      }

      const r = n
        ? await recit.parmi(liste, txt)
        : (recit.but(txt), await recit.toc('Poser un pain', 'pose'), 1);
      if (!r) {
        break;
      }

      if (r > 0) {
        await va(this.et[this.rang(n)], this.au(...this.devant(n)));
        this.n++;
      } else {
        this.n--;
        await va(this.et[this.rang(n - 1)], this.au(...this.tas(this.rang(n - 1))));
      }
    }

    recit.bonRang = null;
    recit.but(null);
    await recit.attend(0.3);
    recit.mainsScene = null;
    joueur.defige(...[0, 2].map((i) => this.au(0, 0, 0.95)[i]));
    return this.n;
  }

  /** Quel pain du tas on prend le n-ième : d'abord ceux du dessus. */
  rang(n) {
    return [1, 0, 4, 2, 3][n];
  }
}

/** Deux grands soufflets derrière le four ; un homme debout dessus passe d'un pied sur l'autre. */
export class Soufflerie {
  constructor(recit, fr) {
    this.Q = recit;
    this.fr = fr;
    this.a = fr.a + PI;
    const p = fr.au(-2.24, 0, 0);
    recit.chose(bati(), freeCraft()).pose(p[0], GND, p[2], this.a).d = [1.7, 1.2, 1.0];
    this.s = [-1, 1].map((s) =>
      ['souffletB', 'souffletH', 'souffletC'].map((t) => {
        const objet = recit.chose(t, freeCraft());
        objet.p0 = fr.au(-2.82, 0.42, s * 0.42);
        return objet;
      }),
    );
    this.e = new THREE.Vector3(2.1, 1.8, 1.7);
    this.f = new THREE.Vector3(2.1, 1, 1.7);
    this.ph = 0;
    this.son = 0;
    this.pied = fr.au(-2.82 - 1.12, 0, 0);
    this.pose();
    this.stop = recit.chaque((dt) => {
      const p0 = floor(this.ph / PI);
      this.ph += dt * 2.5;
      if (
        floor(this.ph / PI) !== p0 &&
        hypot(recit.joueur.x - this.pied[0], recit.joueur.z - this.pied[2]) < 9
      ) {
        recit.jeu.son('soufflet');
      }

      this.pose();
    });
  }

  pose() {
    this.s.forEach(([b, h, c], i) => {
      const k = 0.08 + 0.2 * (0.5 + 0.5 * (i ? 1 : -1) * cos(this.ph));
      const [x, y, z] = b.p0;
      if (!this.fixe) {
        b.oriente(x, y - 0.03, z, quat(0, this.a, 0), this.e);
      }

      h.oriente(x, y + 0.02, z, quat(0, this.a, k), this.e);
      this.f.y = tan(k) * 2.1;
      c.oriente(x, y + 0.01, z, quat(0, this.a, 0), this.f);
    });
  }

  /** Celui qui foule les soufflets. */
  monte(A) {
    A.pose(this.pied[0], this.pied[2], this.fr.a, 'roue');
    A.sol = GND + 0.6;
    A.salue = 0;
    A.allure = 0.52;
    return A;
  }
}

/**
 * On pousse la planche à trousser autour de la cloche de terre. tours : jusqu'où ; fn(k) : tours
 * faits.
 */
export async function trousse(Q, T, tours, txt, { fn, vite = 1.9 } = {}) {
  const joueur = Q.joueur;
  const E = GND + OEIL;
  let k = T.k || 0;
  let v = 0;
  let ph = 0;
  let ra = 0;
  const cam = () => {
    const p = T.au(T.rj + 0.06, 0, -0.82);
    const q = T.au(T.rj - 0.72, 0.95, 0.2);
    return [[p[0], E + 0.022 * abs(sin(ph * PI)), p[2]], [q[0], GND + 1.06, q[2]]];
  };

  const c0 = cam();
  joueur.fige(...c0, 0.9);
  await Q.attend(0.95);
  Q.but(txt);
  let on = 0;
  Q.mainsScene = (dt) => {
    on = min(1, on + dt * 4);
    const liste = [cos(T.th), 0, sin(T.th)];
    const t = [-liste[2], -0.42, liste[0]];
    const y = 0.935 - 0.4 * (1 - on);
    joueur.mu = clamp(v / 1.3);
    joueur.phasePas = ph;
    return {
      d: { g: T.au(T.rj - 0.2, y, -0.09), ax: liste, dn: t },
      g: { g: T.au(T.rj + 0.19, y, -0.09), ax: liste.map((q) => -q), dn: t },
    };
  };

  Q.bonTenu = () => true;
  await Q.tiens('Pousser', 'marche', (dt, p) => {
    v += ((p ? vite : 0) - v) * min(1, dt * (p ? 1.9 : 4));
    k = min(tours, k + (v * dt) / (T.rj * TAU));
    T.tourne(k);
    const p0 = floor(ph);
    ph += (v * dt) / 0.74;
    if (floor(ph) !== p0 && v > 0.3) {
      Q.jeu.son('pas');
    }

    if (v > 0.45 && (ra -= dt) < 0) {
      ra = 0.52;
      Q.jeu.son('raclage');
    }

    const c = cam();
    const fixe = joueur.fixe;
    fixe.p = c[0];
    fixe.v = c[1];
    fixe.d = 0.001;
    fn?.(k);
    return k >= tours;
  });
  Q.bonTenu = null;
  Q.but(null);
  await Q.attend(0.2);
  Q.mainsScene = null;
  const p = T.au(T.rj + 0.35, 0, -0.9);
  joueur.defige(p[0], p[2]);
}

/**
 * On appuie des lettres de cire sur le col de la cloche. L : [texte, rang de la lettre à l'envers]
 * ; G : rangs où finit chaque groupe.
 */
export async function lettres(Q, c, L, G, txt, { dit } = {}) {
  const joueur = Q.joueur;
  const r = c.nomme(L[0], L[1], 0);
  const au = (q) => 1 - q;
  const V = 1.415;
  let u0 = null;
  let avancee = 0;
  let avancee2 = 0;
  let P = 0;
  const vue = (u, d) => {
    const p = c.peau(u, V, d);
    return [p[0], p[1] + 0.13, p[2]];
  };

  Q.mainsScene = () => {
    const p = c.peau(P, V - 0.035, lerp(0.2, 0.03, avancee2) + 0.3 * (1 - avancee));
    const n = c.peau(P, V, 0);
    const o = c.peau(P, V, 1);
    const nx = o[0] - n[0];
    const nz = o[2] - n[2];
    const distance = hypot(nx, nz); // la paume vers la cloche, les doigts en l'air
    return {
      d: {
        g: [p[0], p[1] - 0.1 - 0.25 * (1 - avancee), p[2]],
        ax: [-nz / distance, 0.15, nx / distance],
        dn: [(-nx / distance) * 0.35, 1, (-nz / distance) * 0.35],
        ouv: 1,
      },
    };
  };

  for (let i = 0; i < G.length; i++) {
    const a = i ? G[i - 1] : 0;
    const b = G[i];
    const q = (r.X[a] + r.X[Math.min(b, r.X.length) - 1]) / 2;
    const u = au(q);
    if (u0 == null) {
      joueur.fige(vue(u, 0.7), c.peau(u, V, 0), 0.9);
      P = u;
      await Q.attend(0.9);
    } else {
      const s0 = u0;
      await Q.anime(0.9, (k) => {
        const w = lerp(s0, u, k);
        joueur.fixe.p = vue(w, 0.7);
        joueur.fixe.v = c.peau(w, V, 0);
        joueur.fixe.d = 0.001;
        P = w;
      });
    }

    u0 = u;
    if (!i) {
      Q.but(txt);
    }

    await Q.anime(0.25, (k) => {
      avancee = k;
    });
    await Q.toc('Appuyer', 'main');
    const n = b - a;
    Q.jeu.son('prend');
    await Q.anime(
      min(1.5, 0.16 * n),
      (k) => {
        const j = a + Math.ceil(n * k - 1e-6);
        const x = au(r.X[clamp(j - 1, a, b - 1)]);
        if (j !== r.n) {
          r.n = j;
          c.nomme(L[0], L[1], j);
          if (L[0][j - 1] !== ' ') {
            Q.jeu.son('pose');
          }
        }

        P += (x - P) * 0.4;
        avancee2 = 0.5 + 0.5 * abs(sin(k * n * PI));
      },
      false,
    );
    await Q.anime(0.25, (k) => {
      avancee2 = 1 - k;
      avancee = 1 - k;
    });
    await dit?.(i);
  }

  Q.but(null);
  Q.mainsScene = null;
  return u0;
}

/**
 * Une ronde autour d'un point. L : les danseurs, dans l'ordre ; le joueur tient la place zéro tant
 * que moi est vrai.
 */
export class Ronde {
  constructor(Q, C, r, L, th = 0) {
    Object.assign(this, { Q, C, r, L, n: L.length + 1, th, v: 0, y: 0, moi: 1, on: 0 });
    this.stop = Q.chaque((dt) => this.maj(dt));
  }

  place(i) {
    const angle = this.th + (i / this.n) * TAU;
    return [this.C[0] + cos(angle) * this.r, this.C[1] + sin(angle) * this.r, angle];
  }

  /** Chacun gagne sa place, tourné vers le milieu. */
  pose() {
    this.L.forEach((element, i) => {
      const [x, z] = this.place(i + 1);
      element.pose(x, z, this.C);
    });
    return this;
  }

  part() {
    this.on = 1;
    for (const acteur of this.L) {
      acteur.halte();
      acteur.salue = 0;
      acteur.fait('carole');
    }

    return this;
  }

  fini() {
    this.on = 0;
    for (const acteur of this.L) {
      acteur.sol = null;
      acteur.allure = undefined;
      acteur.salue = 1;
      acteur.fait('repos');
    }

    this.stop();
  }

  maj(dt) {
    if (!this.on) {
      return;
    }

    this.th += (this.v * dt) / this.r;
    this.L.forEach((element, i) => {
      const [x, z, angle] = this.place(i + 1);
      const p = element.p;
      const k = min(1, dt * 7);
      p.x += (x - p.x) * k + 0;
      p.z += (z - p.z) * k;
      p.a = element.a1 = atan2(-cos(angle), -sin(angle));
      element.sol = GND + this.y;
      element.allure = max(0.05, this.v / 0.505 / p.s);
    });
  }
}
/** On danse sur la fosse : la terre descend sous les pieds. s : secondes de danse ; fn(k). */
export async function danse(Q, D, s, txt, fn) {
  const joueur = Q.joueur;
  const E = GND + OEIL;
  let t = 0;
  let ph = 0;
  let w = 0;
  const cam = () => {
    const [x, z, a] = D.place(0);
    const b = a + PI + 0.42 + 0.1 * sin(ph * PI);
    const l = 1.6;
    return [
      [x, E + D.y + 0.045 * abs(sin(ph * PI)), z], [x + cos(b) * l, E + D.y - 0.34, z + sin(b) * l],
    ];
  };

  joueur.fige(...cam(), 0.8);
  await Q.attend(0.8);
  D.part();
  Q.but(txt);
  Q.bonTenu = () => true;
  let son = 0;
  const [gx, gz] = [0, 0];
  Q.mainsScene = () => {
    const angle2 = D.place(0)[2];
    const [x, z] = D.place(0);
    const T = [-sin(angle2), cos(angle2)];
    const N = [-cos(angle2), -sin(angle2)];
    const h = (q) => ({
      g: [
        x + T[0] * 0.46 * q + N[0] * 0.2, GND + D.y + 1.06 + 0.03 * sin(ph * PI),
        z + T[1] * 0.46 * q + N[1] * 0.2,
      ],
      ax: [N[0], 0.3, N[1]],
      dn: [T[0] * q, -0.15, T[1] * q],
    });
    return { d: h(-1), g: h(1) };
  };

  await Q.tiens('Danser', 'marche', (dt, p) => {
    if (p && !son) {
      son = 1;
      Q.jeu.son('carole');
    }

    w += ((p ? 1.02 : 0.0) - w) * min(1, dt * (p ? 1.6 : 2.2));
    D.v = w;
    if (w > 0.2) {
      t += dt;
    }

    const p0 = floor(ph);
    ph += (w * dt) / 0.86;
    if (floor(ph) !== p0 && w > 0.3) {
      Q.monde.shake = 0.045;
      const q = D.place((random() * D.n) | 0);
      Q.monde.fx.puff(q[0], GND + 0.05, q[1], 0.5, [0.42, 0.33, 0.22], [0, 0.25, 0], 1.0);
    }

    const c = cam();
    const fixe = joueur.fixe;
    fixe.p = c[0];
    fixe.v = c[1];
    fixe.d = 0.001;
    fn?.(clamp(t / s));
    return t >= s;
  });
  Q.bonTenu = null;
  Q.but(null);
  Q.mainsScene = null;
  const [x, z, angle] = D.place(0);
  D.moi = 0;
  joueur.defige(x + cos(angle) * 1.15, z + sin(angle) * 1.15);
  void gx;
  void gz;
}

/** Pose une barre par sa pointe : p, la pointe ; w, de la pointe vers les mains. */
const parLaPointe = (o, p, w) => {
  vecteur2.set(w[0], w[1], w[2]).normalize();
  vecteur.crossVectors(vecteur2, vecteur4).normalize();
  vecteur3.crossVectors(vecteur, vecteur2);
  quaternion.setFromRotationMatrix(matrice.makeBasis(vecteur, vecteur2, vecteur3));
  return o.oriente(p[0], p[1], p[2], quaternion);
};

const PERCER = { d: { g: [0, 0.98, 0], ax: [0, 1, 0] }, g: { g: [0, 0.64, 0], ax: [0, 1, 0] } };
/** Jette une chose dans le four : elle bascule par-dessus le bord, et le feu répond. */
export async function enfourne(Q, fr, o, { vif = 1, fort = 1, froid } = {}) {
  const position = Q.monde.rendu.camera.position;
  const p0 = [o.x, o.y, o.z];
  const P = [fr.x, GND + 1.62, fr.z];
  Q.lache();
  let avancee = 0;
  Q.mainsScene = () =>
    avancee < 0.55
      ? {
          d: {
            g: [o.x + 0.1, o.y, o.z],
            ax: [0, 1, 0],
            dn: [P[0] - position.x, 0, P[2] - position.z],
            ouv: 1,
          },
        }
      : {};
  await Q.anime(0.55, (v) => {
    avancee = v;
    o.pose(
      lerp(p0[0], P[0], v),
      lerp(p0[1], P[1], v) + 0.3 * sin(v * PI),
      lerp(p0[2], P[2], v),
      o.a + v * 2,
      v * 1.6,
    );
  });
  Q.mainsScene = null;
  await Q.anime(
    0.18,
    (v) => {
      o.pose(P[0], P[1] - 0.45 * v, P[2], o.a + 2, 1.6 + v);
    },
    false,
  );
  Q.jette(o);
  if (froid) {
    froid();
    return Q.attend(0.5);
  }

  Q.jeu.son('flambe');
  Q.monde.shake = 0.06;
  await Q.anime(
    1.0,
    (v) => {
      fr.flammes(vif * (1 + 0.9 * fort * sin(PI * min(1, v * 1.4)) * (1 - v)));
    },
    false,
  );
  fr.flammes(vif);
}

/**
 * On perce le four, puis on laisse courir le bronze. n : coups pour ouvrir. dit(etape) : 'coule',
 * 'mi', 'gronde', 'plein', 'encore', 'deborde'. Rend { bave }.
 */
export async function coule(Q, fr, n, T, dit) {
  const joueur = Q.joueur;
  const objet = Q.chose('barre');
  const liste = fr.au(1, 1, 1).map((v, i) => v - fr.au(0, 0, 0)[i]);
  const dir = (u, y, v) => {
    const a = fr.au(0, 0, 0);
    const b = fr.au(u, y, v);
    return [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  };

  const V = dir(0.62, 0.62, 0.62);
  void liste;
  const distance = hypot(...V);
  const VV = V.map((q) => q / distance);
  let avancee = 0.5;
  let on = 0;
  joueur.fige(fr.au(0.36, OEIL, 1.02), fr.au(0.12, 0.46, 0), 0.9);
  Q.mainsScene = () => {
    parLaPointe(
      objet,
      fr.N.map((q, i) => q + VV[i] * avancee * 0.34),
      VV,
    );
    return prises(objet, PERCER);
  };

  await Q.attend(0.9);
  Q.but(T[0]);
  for (let i = 0; i < n; i++) {
    await Q.toc('Percer');
    await Q.anime(0.16, (v) => {
      avancee = 0.5 + 0.35 * sin((v * PI) / 2);
    });
    await Q.anime(
      0.08,
      (v) => {
        avancee = 0.85 * (1 - v);
      },
      false,
    );
    Q.jeu.son(i < n - 1 ? 'pose' : 'craque');
    Q.monde.shake = 0.1;
    Q.monde.fx.puff(fr.N[0], fr.N[1], fr.N[2], 0.35, [0.5, 0.4, 0.3], [0, 0.3, 0], 0.9);
    if (i < n - 1) {
      await Q.anime(0.3, (v) => {
        avancee = 0.5 * v;
      });
    }
  }

  // il court : tant qu'on tient la barre en arrière, le trou reste ouvert
  Q.but(null);
  const J = Q.suit(new Etincelles(Q));
  J.jaillit(...fr.N);
  fr.b.montre(false);
  let F = 0;
  let k = 0;
  let q = 0;
  let ouv = 1;
  let son = 0;
  let g = 0;
  let e = 0;
  let bave = 0;
  let fin = 0;
  let w = 0.7;
  let et = 0;
  const L = fr.au(1.0, 0.75, 0);
  const value = G.uFeu.value;
  dit?.('coule');
  joueur.fige(fr.au(-0.06, OEIL, 1.02), fr.au(1.55, 0.86, -0.02), 1.3);
  Q.anime(0.3, (v) => {
    avancee = 0.75 * v;
  });
  Q.but(T[1]);
  Q.bonTenu = () => F < 1;
  let pris = 0;
  let seul = 1.6;
  await Q.tiens('Tenir la barre', 'main', (dt, p) => {
    seul -= dt;
    if (p) {
      pris = 1;
    }

    const veut = p || (seul > 0 && !pris);
    ouv = veut && !fin ? 1 : 0;
    avancee += ((ouv ? 0.75 : 0.04) - avancee) * min(1, dt * 9);
    if (ouv) {
      if (q > 0 && q >= k) {
        k = q = 0;
      }

      k = min(1, k + dt * 1.1);
      q = 0;
    } else if (k > 0) {
      q = min(k, q + dt * 1.5);
    }

    const jet = k >= 1 && q < 1 ? 1 : 0;
    fr.coule(k, q, jet, 1);
    if (k <= q) {
      fr.coule(0, 0, 0, 1);
    }

    if (jet) {
      F += dt * 0.105;
      if ((son -= dt) < 0) {
        son = 0.5;
        Q.jeu.son('coule');
      }

      if (F > 0.55 && (g -= dt) < 0) {
        g = 1.15 - 0.45 * F;
        Q.jeu.son('gronde');
        Q.monde.shake = 0.05 + 0.06 * F;
      }
    }

    w += ((k > q ? 2.1 : 0.55 + 0.5 * min(1, F)) - w) * min(1, dt * 3);
    value.set(L[0], L[1], L[2], w);
    fr.monte(clamp((F - 0.84) / 0.16), 0.5 + 0.5 * min(1, F));
    fr.flammes(1 - 0.55 * min(1, F));
    for (const [s, f] of [['mi', 0.22], ['gronde', 0.6], ['plein', 1]]) {
      if (F >= f && e < f) {
        e = f;
        dit?.(s);
      }
    }

    if (F > 1.0 && ouv && (et -= dt) < 0) {
      et = 0.28;
      J.jaillit(fr.px, GND + fr.y1, fr.pz);
    }

    if (F > 1.17 && !fin) {
      fin = 1;
      bave = 1;
      dit?.('deborde');
      Q.jeu.son('flambe');
    }

    if (!ouv && F > 0.25 && F < 0.94 && !on && k <= q) {
      on = 1;
      dit?.('encore');
    }

    if (ouv) {
      on = 0;
    }

    return (F >= 0.94 || fin) && k <= q;
  });
  Q.bonTenu = null;
  Q.but(null);
  fr.b.montre(true).pose(...fr.N, fr.a);
  Q.jeu.son('pose');
  await Q.anime(0.5, (v) => {
    avancee = v;
  });
  Q.mainsScene = null;
  Q.jette(objet);
  return { bave };
}

/**
 * La montée : une potence sortie du beffroi, deux grandes roues au pied de la tour, et la cloche au
 * bout de la corde.
 */
export class Levage {
  /**
   * c : la cloche ; P : la poulie ; L : du fil à plomb au mur ; W : [[x, z], [x, z]], les roues ;
   * face : cap de la cloche.
   */
  constructor(recit, c, P, L, liste, face) {
    Object.assign(this, { Q: recit, c, P, face, h: 0, s: 0, vs: 0, th: 0, on: 0, hommes: [] });
    const monde = recit.monde;
    const R = c.R;
    recit.chose(potenceB(L), freeCraft()).pose(P[0], P[1], P[2], 0);
    this.tr = recit.chose(traineau(R), freeCraft()).pose(P[0], GND, P[2], 0);
    this.tr.d = [1.7 * R, 1, 1.1 * R];
    this.W = liste.map(([x, z], i) => {
      const grandeRoue = new GrandeRoue(recit, x, z, this.poulie(i));
      grandeRoue.tourne(i * 0.4);
      grandeRoue.pied.d = [2.0, 3, 1.5];
      grandeRoue.c = recit.suit(new Corde(monde, 0.02, 3));
      return grandeRoue;
    });
    this.b = [-1, 1].map((s) => {
      const b = recit.suit(new Corde(monde, 0.022, 3));
      b.s = s;
      return b;
    });
    this.g = recit.suit(new Corde(monde, 0.014, 16));
    this.g.montre(false);
    this.pose();
  }

  /** Où la corde de chaque roue passe sur la poulie. */
  poulie(i) {
    const P = this.P;
    return [P[0] + (i ? 0.24 : -0.24), P[1] - 0.02, P[2] + 0.08 * (i * 2 - 1)];
  }

  /** Où elle est : le milieu de la cloche. */
  milieu(k = 0.9) {
    return [this.P[0] + this.s, GND + 0.3 + this.h + k * this.c.R, this.P[2]];
  }

  pose() {
    const { c, P, h, s, W: liste } = this;
    const y = GND + 0.3 + h;
    const R = c.R;
    const X = P[0] + s;
    const t = -s / max(4, P[1] - y);
    c.pose(X, y, P[2], this.face, 0, 0);
    c.pose(X + sin(t) * 0, y, P[2], this.face);
    for (const b of this.b) {
      b.tend(
        [P[0] + b.s * 0.22, P[1] - 0.16, P[2]],
        [X + b.s * 0.05 * R, y + 2.18 * R, P[2] + b.s * 0.02],
        h > 0.02 ? 0 : 0.02,
      );
    }

    liste.forEach((element, i) => {
      const p = this.poulie(i);
      element.c.tend(element.brin(p), p, h > 0.02 ? 0.25 : 0.9);
    });
    return this;
  }

  /** n hommes montent dans les roues. */
  equipe(liste, nombre) {
    const W = this.W;
    this.hommes = liste.slice(0, nombre);
    liste.forEach((element, i) => {
      const dans = i < nombre;
      if (!dans && !element.dedans) {
        return;
      }

      element.la = false;
      element.halte();
      element.dedans = dans;
      if (!dans) {
        element.pose(...element.dehors, [W[0].x, W[0].z]);
        element.sol = null;
        return;
      }

      const w = W[i % 2];
      const j = floor(i / 2);
      const m = Math.ceil(nombre / 2);
      const rang = min(3, m);
      const x = rang < 2 ? 0 : rang < 3 ? [-0.34, 0.34][j % 2] : [0, -0.62, 0.62][j % 3];
      const z = m > 3 ? (j < 3 ? -0.26 : 0.26) : 0;
      element.pose(w.x + x, w.z + 0.06 + z, PI / 2, 'roue');
      element.sol = w.y - Math.sqrt(SOL_ROUE ** 2 - x * x);
      element.salue = 0;
      w.marcheur(element, i * 0.37);
    });
    this.marche(0);
    return this;
  }

  /** Les roues tournent à v radians par seconde ; les hommes marchent au même pas. */
  marche(v) {
    this.v = v;
  }

  tourne(dt) {
    for (const w of this.W) {
      w.tourne(this.v * dt);
    }
  }

  /** On regarde les roues, puis la cloche. juste : -1 trop peu, 0 ce qu'il faut, 1 trop. */
  async essai(juste) {
    const recit = this.Q;
    const joueur = recit.joueur;
    const W = this.W;
    const r0 = this.h;
    let gr = 0;
    const f = recit.chaque((dt) => {
      this.tourne(dt);
      if (abs(this.v) > 0.05 && (gr -= dt * abs(this.v)) < 0) {
        gr = 0.55;
        recit.jeu.son('grince');
      }

      this.pose();
    });
    const [bx, by, bz] = this.milieu(1.2);
    const oeil = [joueur.x, GND + OEIL, joueur.z];
    const fx = W[0].x - 1.5;
    const fz = W[0].z - 5.7;
    void oeil;
    joueur.fige([fx, GND + OEIL, fz], [W[0].x - 0.1, GND + 1.55, W[0].z], 1.0);
    await recit.attend(1.1);
    this.marche(0.55);
    await recit.attend(1.5);
    if (juste < 0) {
      this.marche(0);
      await recit.attend(0.5);
      recit.crie('gilles', 'Elle ne bouge pas. … Ah si. Nous.', 2.8);
      this.marche(-1.3);
      recit.jeu.son('grince');
      recit.anime(1.4, (v) => {
        this.h = r0 + 0.22 * (1 - v);
      });
      await recit.attend(1.5);
      this.marche(-0.6);
      recit.jeu.son('choc');
      recit.monde.shake = 0.12;
      await recit.attend(0.5);
      this.marche(0);
      await recit.attend(0.6);
    } else if (juste > 0) {
      this.marche(1.4);
      await recit.attend(0.5);
      joueur.fige([fx, GND + OEIL, fz], [bx, by + 1.2, bz], 0.5);
      recit.jeu.son('tendue');
      await recit.anime(0.7, (v) => {
        this.h = r0 + 2.6 * v;
        this.s = -0.5 * v;
      });
      recit.monde.shake = 0.16;
      recit.jeu.son('choc');
      for (let i = 0; i < 3; i++) {
        await recit.anime(0.8, (v) => {
          this.s = -0.5 * (1 - i / 3) * Math.cos(v * PI) * (i % 2 ? -1 : 1);
        });
      }

      this.marche(-0.8);
      await recit.anime(2.0, (v) => {
        this.h = r0 + 2.6 * (1 - v);
        this.s *= 0.96;
      });
      this.s = 0;
      this.marche(0);
      recit.jeu.son('choc');
    } else {
      joueur.fige([fx, GND + OEIL, fz], [bx, by, bz], 1.2);
      await recit.anime(1.6, (v) => {
        this.h = r0 + 0.45 * v;
      });
      this.marche(0);
      this.tr.montre(false);
      this.tr.d = null;
      await recit.attend(0.3);
    }

    f();
    this.pose();
  }

  /**
   * On retient la cloche au bout d'une corde pendant qu'elle monte. haut : jusqu'où ; garde : à
   * combien du mur elle touche. fn(quoi). Rend le nombre de fois où elle a touché.
   */
  async guide(oeil, haut, txt, { garde = 1.7, vite = 0.74, fn } = {}) {
    const recit = this.Q;
    const joueur = recit.joueur;
    const R = this.c.R;
    const w = (2 * PI) / 4.4;
    let t = 0;
    let u = 0;
    let compte = 0;
    let e = 0;
    let son = 0;
    const vue = () => {
      const p = this.milieu(0.7);
      return [p[0], p[1], p[2]];
    };

    const att = () => {
      const p = this.milieu(0);
      return [p[0] - R * 0.93, p[1] + 0.06, p[2] - 0.12];
    };

    this.g.montre(true);
    joueur.fige(oeil, vue(), 1.0);
    await recit.attend(1.0);
    recit.but(txt);
    this.vs = 0.1;
    this.marche(0.48);
    recit.bonTenu = () => this.vs > 0.04;
    recit.mainsScene = () => {
      const D = att();
      const angle = atan2(oeil[0] - D[0], oeil[2] - D[2]);
      const cosinus = cos(angle);
      const sinus = sin(angle);
      const z = lerp(0.52, 0.3, u);
      const P = (q) => [
        oeil[0] - sinus * q + cosinus * 0.1, oeil[1] - 0.5 - 0.1 * u + (q - 0.4) * 0.3,
        oeil[2] - cosinus * q - sinus * 0.1,
      ];
      const A = P(z + 0.1);
      const B = P(z - 0.2);
      const liste = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
      const distance = hypot(...liste);
      const ax = liste.map((v) => v / distance);
      const h = (p, k) => ({
        g: p,
        ax,
        dn: [-cosinus * k * 0.85 - sinus * 0.3, 0.25, sinus * k * 0.85 - cosinus * 0.3],
      });
      this.g.tend(D, A, 0.25 + (1 - u) * distance * 0.05);
      return { d: h(A, 1), g: h(B, -1) };
    };

    await recit.tiens('Retenir', 'corde', (dt, p) => {
      t += dt;
      u += ((p ? 1 : 0) - u) * min(1, dt * 7);
      if (p && !son) {
        son = 1;
        recit.jeu.son('tendue');
      }

      if (!p) {
        son = 0;
      }

      const A = Math.min(1, t / 3) * 0.62;
      this.vs += (-w * w * this.s + A * Math.sign(this.vs || 1) * 0.55 - (p ? 1.15 : 0)) * dt;
      this.s += this.vs * dt;
      const lim = garde * 1.02;
      if (this.s > garde && this.vs > 0) {
        this.vs *= -0.45;
        this.s = garde;
        compte++;
        recit.jeu.son('choc');
        recit.jeu.son_?.sonne(recit.scene.f, { v: 0.4, long: 0.3, ou: this.milieu(), portee: 80 });
        recit.monde.shake = 0.12;
        fn?.('touche', compte);
      }

      this.s = clamp(this.s, -lim, lim);
      this.tourne(dt);
      this.h = min(haut, this.h + vite * dt);
      this.pose();
      const V = vue();
      const fixe = joueur.fixe;
      if (fixe) {
        const k = min(1, dt * 4);
        fixe.v = fixe.v.map((q, j) => q + (V[j] - q) * k);
        fixe.p = oeil;
        fixe.d = 0.001;
      }

      for (const [s, q] of [['part', 0.5], ['mi', haut * 0.45], ['haut', haut * 0.85]]) {
        if (this.h > q && !(e & (s === 'part' ? 1 : s === 'mi' ? 2 : 4))) {
          e |= s === 'part' ? 1 : s === 'mi' ? 2 : 4;
          fn?.(s, compte);
        }
      }

      return this.h >= haut;
    });
    recit.bonTenu = null;
    recit.but(null);
    return compte;
  }

  /** Plus personne ne la tient : elle finit seule, et on la suit des yeux. */
  async finit(haut, s) {
    const recit = this.Q;
    const joueur = recit.joueur;
    const h0 = this.h;
    const x0 = this.s;
    recit.mainsScene = null;
    this.g.montre(false);
    let avancee = 0;
    await recit.anime(
      s,
      (v) => {
        const dt = v * s - avancee;
        avancee = v * s;
        this.h = lerp(h0, haut, v);
        this.s = x0 * Math.cos(v * s * 1.4) * (1 - v);
        this.tourne(dt);
        this.pose();
        const fixe = joueur.fixe;
        if (fixe) {
          const p = this.milieu(0.7);
          const k = min(1, dt * 3);
          fixe.v = fixe.v.map((q, j) => q + (p[j] - q) * k);
          fixe.d = 0.001;
        }
      },
      false,
    );
    this.marche(0);
  }
}

/**
 * On sonne : on tire quand la corde descend, on lâche quand elle remonte. V : la cloche dans son
 * joug ; oeil, vise : d'où, vers quoi on regarde ; main : où la corde arrive.
 */
export async function sonner(
  Q,
  V,
  { oeil, vise, main, sol, txt, coups = 6, voix, fn, k = 6.6 } = {},
) {
  const joueur = Q.joueur;
  const cd = Q.suit(new Corde(Q.monde, 0.013, 18));
  let angle = V.th;
  let v = 0;
  let u = 0;
  let on = 0;
  let lift = 0;
  let compte = 0;
  let dir = 0;
  let tb = 0;
  let fini = 0;
  let amp = 0;
  let temps = 0;
  let josse = 0;
  let y0 = main[1];
  joueur.fige(oeil, vise, 0.9);
  await Q.attend(0.9);
  Q.but(txt);
  Q.bonTenu = () => v < -0.02 || (abs(v) < 0.02 && angle > -0.02);
  const bas = V.bout()[1];
  Q.mainsScene = (dt) => {
    on = min(1, on + dt * 3);
    const B = V.bout();
    const dy = clamp((B[1] - bas) * 0.62, -0.62, 0.55);
    const y = y0 + (u > 0.5 ? dy : dy * 0.35) - 0.5 * (1 - on);
    const A = [main[0], y, main[2]];
    const C = [main[0] + 0.015, y - 0.24, main[2] + 0.01];
    const angle2 = joueur.cap;
    const cosinus = cos(angle2);
    const sinus = sin(angle2);
    const dn = (q) => [-cosinus * q * 0.8 - sinus * 0.5, 0.1, sinus * q * 0.8 - cosinus * 0.5];
    cd.tend(B, C, 0.03 + 0.1 * (1 - u));
    return {
      d: { g: [A[0], A[1] + lift, A[2]], ax: [0, 1, 0], dn: dn(1) },
      g: { g: [C[0], C[1] + lift, C[2]], ax: [0, 1, 0], dn: dn(-1) },
    };
  };

  await Q.tiens('Tirer', 'corde', (dt, p) => {
    temps += dt;
    const aide = (temps > 20 && compte < 4) || temps > 44;
    if (temps > 34 && compte < 4 && !josse) {
      josse = 1;
      fn?.('aide', compte);
    } /* qui ne trouve pas la mesure finit par être porté par elle */

    for (let i = 0; i < 2; i++) {
      const d = dt / 2;
      const bon = v < -0.02 || (abs(v) <= 0.02 && angle > -0.02);
      v +=
        (-k * sin(angle) -
          0.035 * v -
          (josse ? (bon ? 0.55 : 0) : !p ? 0 : aide ? (bon ? 0.62 : 0) : v <= 0.02 ? 0.62 : 1.0)) *
        d;
      angle += v * d;
    }

    angle = clamp(angle, -1.25, 1.25);
    u += ((p ? 1 : 0) - u) * min(1, dt * 9);
    const monte = p && v > 0.5 && angle > -0.1;
    lift += ((monte ? min(0.75, 0.55 * v) : 0) - lift) * min(1, dt * (monte ? 3 : 5));
    if (monte && lift > 0.22) {
      fn?.('leve', compte);
    }

    const d1 = Math.sign(v);
    if (dir && d1 && d1 !== dir) {
      amp = abs(angle);
      if (amp > 0.46) {
        compte++;
        voix(min(1, 0.35 + 0.75 * (amp - 0.4)), compte);
        Q.monde.shake = 0.05 + 0.05 * amp;
        fn?.('coup', compte, amp);
        if (compte >= coups && amp > 0.8) {
          fini = 1;
        }
      } else if (p || amp > 0.12) {
        Q.jeu.son('grince');
      }
    }

    if (d1) {
      dir = d1;
    }

    const cible = angle * 0.47;
    tb += (cible - tb) * min(1, dt * 9);
    V.pose(angle, tb);
    const fixe = joueur.fixe;
    if (fixe) {
      fixe.p = [oeil[0], oeil[1] + lift, oeil[2]];
      fixe.v = [vise[0], vise[1] + 0.16 * sin(angle) + lift * 0.7, vise[2]];
      fixe.d = 0.001;
    }

    return fini || fn?.('stop', compte) === true;
  });
  Q.bonTenu = null;
  Q.but(null);
  /* on lâche : elle balance encore, de moins en moins */
  return {
    cd,
    n: compte,
    lache() {
      Q.mainsScene = null;
      cd.tend(V.bout(), [main[0], y0 - 0.9, main[2]], 0.05);
    },
    laisse(sec, fin) {
      let t = 0;
      let d0 = dir;
      const s = Q.chaque((dt) => {
        t += dt;
        for (let i = 0; i < 2; i++) {
          const d = dt / 2;
          v += (-k * sin(angle) - (t > sec ? 0.75 : 0.02) * v) * d;
          angle += v * d;
        }

        const d1 = Math.sign(v);
        if (d0 && d1 && d1 !== d0 && abs(angle) > 0.46) {
          voix(min(1, 0.35 + 0.75 * (abs(angle) - 0.4)), ++compte);
        }

        if (d1) {
          d0 = d1;
        }

        tb += (angle * 0.47 - tb) * min(1, dt * 9);
        V.pose(angle, tb);
        cd.tend(V.bout(), [main[0], y0 - 0.9, main[2]], 0.05);
        if (t > sec && abs(angle) < 0.03 && abs(v) < 0.05) {
          s();
          fin?.();
        }
      });
      return s;
    },
  };
}
