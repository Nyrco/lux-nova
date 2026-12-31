import * as THREE from 'three';
import { prises, TENUES, Corde, quat } from './objets.js';
import { OEIL } from './marche.js';
import { SOL_ROUE } from './engins.js';
import { fil } from './mouvement.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, hypot, atan2, abs, min, max } = Math;
// Gestes de métier vus par les yeux du maître : chaque toucher de l'écran donne un vrai mouvement
// des mains.

export const tactile = () => matchMedia('(pointer: coarse)').matches;
/** Les deux gestes du joueur, dits une fois : marcher, regarder. N'arrête rien. */
export const marcher = (recit) => {
  (async () => {
    await recit.lecon(
      ['toucher', 'marche'],
      tactile()
        ? 'Touchez l’herbe où vous voulez aller.'
        : 'Cliquez pour regarder avec la souris. Marchez avec les touches Z, Q, S, D.',
    );
    await recit.attend(2.2);
    if (tactile()) {
      await recit.lecon('regard', 'Glissez le doigt pour regarder autour de vous.', 0.7);
    }
  })().catch(() => {});
};

/**
 * Place l'œil devant un point, à une distance donnée, du côté où se tient le joueur. libre : son
 * regard reste à lui.
 */
export function devant(R, x, y, z, d = 0.9, o = {}) {
  const joueur = R.joueur;
  let angle = o.a ?? atan2(joueur.x - x, joueur.z - z);
  const X = x + sin(angle) * d;
  const Z = z + cos(angle) * d;
  const sol = o.sol ?? R.monde.habitants.ground(X, Z);
  joueur[o.libre ? 'poste' : 'fige']([X, sol + (o.h ?? OEIL), Z], [x, y, z], o.t ?? 0.5);
  return { a: atan2(X - x, Z - z), x: X, z: Z, g: sol };
}

/** Frappe un pieu au maillet : n coups. */
export async function enfonce(R, pieu, n, txt, { y0 = 1.12, pas = 0.13 } = {}) {
  const monde = R.monde;
  const hauteurSol = monde.habitants.ground(pieu.x, pieu.z);
  const point = devant(R, pieu.x, hauteurSol + 0.86, pieu.z, 0.92, { libre: 1 });
  const angle = point.a;
  const fx = -sin(angle);
  const fz = -cos(angle);
  const rx = cos(angle);
  const rz = -sin(angle);
  const objet = R.chose('maillet');
  let u = 0;
  let top = y0;
  R.but(txt);
  R.mainsScene = () => {
    const th = lerp(1.35, -0.1, u);
    const h = [lerp(0.4, 0.33, u), lerp(0.42, 0.085, u)];
    const hx = pieu.x - fx * h[0] + rx * 0.05 * (1 - u);
    const hz = pieu.z - fz * h[0] + rz * 0.05 * (1 - u);
    objet.pose(hx, hauteurSol + top + h[1], hz, angle, -(PI / 2 - th));
    return {
      d: prises(objet).d,
      g: { g: [pieu.x - fx * 0.02, hauteurSol + top - 0.42, pieu.z - fz * 0.02], ax: [0, 1, 0] },
    };
  };

  for (let i = 0; i < n; i++) {
    await R.toc('Frapper');
    await R.anime(0.09, (avancee) => {
      u = -0.1 * sin(avancee * PI);
    });
    await R.anime(
      0.09,
      (avancee) => {
        u = avancee;
      },
      false,
    );
    R.jeu.son('maillet');
    R.monde.shake = 0.1;
    top -= pas;
    pieu.pose(pieu.x, pieu.y - pas, pieu.z, pieu.a);
    await R.anime(0.22, (avancee) => {
      u = 1 - avancee;
    });
  }

  R.mainsScene = null;
  R.jette(objet);
  R.but(null);
  R.joueur.defige(point.x, point.z);
}

const SOLS = {
  terre: { p: 0.36, t: 0.3, s: 'terre' },
  argile: { p: 0.13, t: 0.62, s: 'argile' },
  gravier: { p: 0.012, t: 0.07, s: 'gravier' },
  eau: { p: 0.3, t: 0.4, s: 'eau' },
};
/** Sonde le sol à la barre : elle entre plus ou moins selon ce qu'il y a dessous. */
export async function sonde(R, x, z, sol, n, txt, o = {}) {
  const monde = R.monde;
  const g = o.y ?? monde.habitants.ground(x, z);
  const barre = o.barre || R.chose('barre');
  const point = devant(R, x, g + 0.92, z, 0.68, { libre: 1, ...o });
  const S = SOLS[sol];
  let y = g - 0.06;
  let dy = 0;
  R.but(txt);
  const a = point.a;
  R.mainsScene = () => {
    barre.pose(x, y + dy, z, a + PI, 0.02);
    return prises(barre, SONDER);
  };

  for (let i = 0; i < n; i++) {
    if (y < g - 1.0) {
      y = g - 0.3;
    }

    await R.toc('Enfoncer', 'frappe');
    await R.anime(0.15, (avancee) => {
      dy = 0.2 * avancee;
    });
    const y0 = y;
    await R.anime(
      0.09,
      (avancee) => {
        dy = 0.2 * (1 - avancee);
      },
      false,
    );
    R.jeu.son(S.s);
    if (sol === 'gravier') {
      R.monde.shake = 0.22;
    }

    await R.anime(S.t * 0.6, (avancee) => {
      y = y0 - S.p * avancee;
    });
    await R.attend(0.04);
  }

  R.but(null);
  if (!o.garde) {
    R.mainsScene = null;
    if (!o.barre) {
      R.jette(barre);
    }

    R.joueur.defige(point.x, point.z);
  }

  return { b: barre, q: point };
}

// repère de l'outil planté devant soi : +z s'éloigne du joueur, +x est à sa gauche
const SONDER = {
  d: { g: [-0.16, 1.45, 0], ax: [1, 0, 0], dn: [0.15, -0.3, 1] },
  g: { g: [0.16, 1.45, 0], ax: [-1, 0, 0], dn: [-0.15, -0.3, 1] },
};
/** Tend la main vers un point et l'y promène. */
export async function touche(R, x, y, z, n, s = 1.6, ax = [0, 1, 0]) {
  const joueur = R.joueur;
  const position = R.monde.rendu.camera.position;
  const dir = joueur.dir;
  const cosinus = cos(joueur.cap);
  const sinus = sin(joueur.cap);
  const dep = [
    position.x + cosinus * 0.28 + dir[0] * 0.2, position.y - 0.55,
    position.z - sinus * 0.28 + dir[2] * 0.2,
  ];
  let avancee = 0;
  let t = 0;
  R.mainsScene = (dt) => {
    t += dt;
    const p = [
      lerp(dep[0], x, avancee), lerp(dep[1], y + 0.05 * sin(t * 1.7) * avancee, avancee),
      lerp(dep[2], z, avancee),
    ];
    return { d: { g: p, ax, dn: [n[0], 0.15, n[1]], ouv: 1 } };
  };

  await R.anime(0.45, (avancee2) => {
    avancee = avancee2;
  });
  R.jeu.son('prend');
  await R.attend(s * 0.7);
  await R.anime(0.35, (avancee2) => {
    avancee = 1 - avancee2;
  });
  R.mainsScene = null;
}

/** Coup de bêche : la lame entre, la motte se lève. */
export async function beche(R, x, z, txt, n = 1) {
  const monde = R.monde;
  const hauteurSol = monde.habitants.ground(x, z);
  const objet = R.chose('beche');
  const point = devant(R, x, hauteurSol + 0.34, z, 0.84, { h: 1.44, libre: 1 });
  const angle = point.a;
  let avancee = 0;
  let avancee2 = 0;
  R.but(txt);
  R.mainsScene = () => {
    objet.pose(
      x + sin(angle) * avancee2 * 0.1,
      hauteurSol + 0.14 - 0.22 * avancee + avancee2 * 0.26,
      z + cos(angle) * avancee2 * 0.1,
      angle + PI,
      -0.3 - 0.3 * sin(PI * avancee2),
    );
    return prises(objet, BECHER);
  };

  for (let i = 0; i < n; i++) {
    await R.toc('Bêcher');
    let dit = 0;
    await R.anime(
      0.84,
      (v) => {
        avancee = fil(v, [[0, 0], [0.16, -0.4], [0.32, 1, 'i'], [0.76, 1], [1, 0]]);
        avancee2 = fil(v, [[0, 0], [0.4, 0], [0.74, 1], [1, 0]]);
        if (dit < 1 && v > 0.31) {
          dit = 1;
          R.jeu.son('terre');
        }

        if (dit < 2 && v > 0.7) {
          dit = 2;
          monde.fx.puff(x, hauteurSol + 0.1, z, 0.5, [0.3, 0.22, 0.13], [0, 0.3, 0], 1.2);
        }
      },
      false,
    );
  }

  R.but(null);
  R.mainsScene = null;
  R.jette(objet);
  R.joueur.defige(point.x, point.z);
}

const BECHER = {
  d: { g: [0, 1.12, 0], ax: [1, 0, 0], dn: [0.1, -0.35, 1] },
  g: { g: [0, 0.8, 0], ax: [0, 1, 0], gl: 0.24 },
};
/**
 * Un maillet en main droite : bat(P) frappe un point du monde par-dessus. gauche() donne la place
 * de l'autre main.
 */
export function maillet(R, q, gauche = null, type = 'maillet') {
  const objet = R.chose(type);
  const angle = q.a;
  const fx = -sin(angle);
  const fz = -cos(angle);
  const rx = cos(angle);
  const rz = -sin(angle);
  let u = 0;
  let v = 0;
  let P = null;
  let P0 = null;
  const pt = () => (P0 ? [0, 1, 2].map((i) => lerp(P0[i], P[i], v)) : P);
  R.mainsScene = () => {
    if (!P) {
      objet.montre(false);
      return { g: gauche?.() };
    }

    objet.montre(true);
    const p = pt();
    const th = lerp(1.35, -0.1, u);
    const h = [lerp(0.4, 0.33, u), lerp(0.42, 0.085, u)];
    objet.pose(
      p[0] - fx * h[0] + rx * 0.05 * (1 - u),
      p[1] + h[1],
      p[2] - fz * h[0] + rz * 0.05 * (1 - u),
      angle,
      -(PI / 2 - th),
    );
    return { d: prises(objet).d, g: gauche?.() };
  };

  return {
    vers(p, s = 0.18) {
      P0 = P ? pt() : null;
      P = p;
      v = P0 ? 0 : 1;
      return P0
        ? R.anime(s, (avancee) => {
            v = avancee;
          })
        : Promise.resolve();
    },
    async bat(coup, son = 'maillet') {
      await R.anime(0.09, (avancee) => {
        u = -0.1 * sin(avancee * PI);
      });
      await R.anime(
        0.09,
        (avancee) => {
          u = avancee;
        },
        false,
      );
      R.jeu.son(son);
      R.monde.shake = 0.08;
      coup?.();
      await R.anime(0.2, (avancee) => {
        u = 1 - avancee;
      });
    },
    ote() {
      R.mainsScene = null;
      R.jette(objet);
    },
  };
}

/** n coups de maillet au même endroit. fn(i) après chaque coup. */
export async function coups(
  R,
  P,
  n,
  txt,
  { nom = 'Frapper', d = 0.95, h = 1.5, a, sol, son, fn, garde, type } = {},
) {
  const point = devant(R, P[0], P[1], P[2], d, { h, a, sol, libre: 1 });
  const m = maillet(R, point, null, type);
  R.but(txt);
  m.vers(P);
  for (let i = 0; i < n; i++) {
    await R.toc(nom);
    await m.bat(() => fn?.(i), son);
  }

  R.but(null);
  m.ote();
  if (!garde) {
    R.joueur.defige(point.x, point.z);
  }

  return point;
}

const TRUELLE = { d: { g: [0, 0.005, 0.075], ax: [0, 0, -1], dn: [-0.55, -0.75, -0.2] } };
/** Étale un lit de mortier à la truelle : n passes. */
export async function etale(R, lit, n, txt, o = {}) {
  const point = devant(R, lit.x, lit.y + 0.04, lit.z, o.d ?? 0.8, {
    h: o.h ?? 1.02,
    a: o.a,
    libre: 1,
  });
  const t = R.chose('truelle');
  const cosinus = cos(point.a);
  const sinus = sin(point.a);
  const W = o.w ?? 0.34;
  let u = 1;
  let v = 0;
  R.but(txt);
  lit.haut(0);
  R.mainsScene = () => {
    const lx = u * W;
    const lz = 0.1 + 0.05 * (1 - v);
    t.pose(
      lit.x + cosinus * lx + sinus * lz,
      lit.y + 0.055 + 0.13 * (1 - v),
      lit.z - sinus * lx + cosinus * lz,
      point.a - u * 0.5,
      -0.22 * (1 - v),
      -u * 0.18,
    );
    return prises(t, TRUELLE);
  };

  for (let i = 0; i < n; i++) {
    const sens = i % 2 ? 1 : -1;
    await R.toc('Étaler', 'main');
    await R.anime(0.09, (avancee) => {
      v = avancee;
    });
    R.jeu.son('truelle');
    await R.anime(0.32, (avancee) => {
      u = -sens * (1 - 2 * avancee) * (sens > 0 ? 1 : 1);
      lit.haut(
        lerp(i / n, (i + 1) / n, avancee) * 0.55 + 0.45,
        lerp(i / n, (i + 1) / n, avancee) * 0.35 + 0.65,
      );
    });
    await R.anime(0.09, (avancee) => {
      v = 1 - avancee;
    });
  }

  R.but(null);
  R.mainsScene = null;
  R.jette(t);
  if (!o.garde) {
    R.joueur.defige(point.x, point.z);
  }

  return point;
}

/**
 * Met une pierre de niveau : on frappe du côté trop haut jusqu'à ce que le fil à plomb tombe au
 * milieu. e : pente de départ.
 */
export async function niveler(
  R,
  b,
  {
    e = 0.11,
    ht = 0.4,
    d = 1.25,
    h = 1.42,
    a,
    pas = 0.036,
    tol = 0.021,
    demi = 0.36,
    txt = 'Le fil penche du côté bas. Frappez le côté haut.',
    garde,
  } = {},
) {
  const point = devant(R, b.x, b.y + ht + 0.14, b.z, d, { h, a });
  const cosinus = cos(point.a);
  const sinus = sin(point.a);
  const objet = R.chose('niveau');
  const pl = R.chose('plomb');
  const monde = R.monde;
  let w = 0;
  let wv = 0.5;
  let compte = 0;
  const pt = (x, y, z = 0) => {
    const X = x * cos(e) - y * sin(e);
    const Y = x * sin(e) + y * cos(e);
    return [b.x + cosinus * X + sinus * z, b.y + Y, b.z - sinus * X + cosinus * z];
  };

  const fil = R.chaque((dt) => {
    for (let i = 0; i < 3; i++) {
      wv += ((-w * 30 - wv * 1.5) * dt) / 3;
      w += (wv * dt) / 3;
    }

    b.pose(b.x, b.y, b.z, point.a, 0, e);
    R.pente = e;
    objet.pose(...pt(0, ht), point.a, 0, e);
    pl.pose(...pt(0, ht + 0.5, 0.022), point.a, 0, w);
  });
  const m = maillet(R, point, () => ({
    g: pt(-0.215, ht + 0.19, 0.01),
    ax: [cosinus * 0.5, 0.86, -sinus * 0.5],
  }));
  R.but(txt);
  for (;;) {
    const k = await R.parmi([
      { nom: 'Frapper à gauche', cle: -1 },
      { nom: 'Frapper à droite', cle: 1 },
    ]);
    compte++;
    await m.vers(pt(k * demi, ht), 0.22);
    const e0 = e;
    const part = clamp(e - k * pas * (abs(e) < pas * 1.4 ? 0.75 : 1), -0.17, 0.17);
    await m.bat(() => {
      wv += k * 1.1;
      R.anime(
        0.1,
        (v) => {
          e = lerp(e0, part, v);
        },
        false,
      );
    });
    await R.attend(0.06);
    if (abs(e) < tol) {
      break;
    }
  }

  R.but(null);
  m.vers(null);
  await R.quand(() => abs(w) < 0.03 && abs(wv) < 0.15);
  R.jeu.son('fini');
  await R.attend(0.35);
  m.ote();
  fil();
  R.jette(objet);
  R.jette(pl);
  b.pose(b.x, b.y, b.z, point.a, 0, 0);
  if (!garde) {
    R.joueur.defige(point.x, point.z);
  }

  return compte;
}

const VERSER = {
  ouv: 1,
  d: { g: [0.155, 0.13, 0.03], ax: [0, 1, 0], dn: [-0.15, 0.1, -1] },
  g: { g: [-0.155, 0.13, 0.03], ax: [0, 1, 0], dn: [0.15, 0.1, -1] },
};
/** Un seau pris au tas A et vidé en B. verse(k) suit la matière qui tombe. */
export async function verse(R, type, A, B, q, ton, vide) {
  const objet = R.chose(type);
  const v = R.chose('seau').montre(false);
  const cosinus = cos(q.a);
  const sinus = sin(q.a);
  const sens = (A[0] - B[0]) * cosinus - (A[2] - B[2]) * sinus < 0 ? -1 : 1;
  let avancee = 0;
  let avancee2 = 0;
  let ob = objet;
  const px = B[0] + cosinus * sens * 0.24;
  const pz = B[2] - sinus * sens * 0.24;
  R.mainsScene = () => {
    ob.pose(
      lerp(A[0], px, avancee),
      lerp(A[1], B[1] + 0.34, avancee) + 0.2 * sin(avancee * PI),
      lerp(A[2], pz, avancee),
      q.a,
      0,
      sens * avancee2,
    );
    return prises(ob, VERSER);
  };

  R.jeu.son('prend');
  await R.anime(0.34, (x) => {
    avancee = x;
  });
  R.jeu.son('sable');
  const n = R.chaque(() => {
    if (Math.random() < 0.7) {
      R.monde.fx.puff(B[0], B[1] + 0.16, B[2], 0.34, ton, [0, 0.1, 0], 0.7);
    }
  });
  await R.anime(0.26, (x) => {
    avancee2 = 1.95 * x;
    vide?.(x);
  });
  n();
  objet.montre(false);
  v.montre(true);
  ob = v;
  await R.anime(0.26, (x) => {
    avancee = 1 - x;
    avancee2 = 1.95 * (1 - x);
  });
  R.mainsScene = null;
  R.jette(objet);
  R.jette(v);
}

export const HOUER = {
  d: { g: [0, 0.74, 0], ax: [0, 1, 0], gl: 0.26 },
  g: { g: [0, 1.12, 0], ax: [0, 1, 0], gl: 0.24 },
};
/** Gâche au rabot : n va-et-vient dans l'auge. fn(k) suit le mélange, de 0 à 1. */
export async function gache(R, x, y, z, q, n, txt, fn) {
  const objet = R.chose('houe');
  const cosinus = cos(q.a);
  const sinus = sin(q.a);
  let u = 0;
  let avancee = 0;
  R.but(txt);
  R.mainsScene = () => {
    const lz = lerp(-0.24, 0.2, u);
    objet.pose(
      x + sinus * lz,
      y + 0.1 + avancee * 0.14,
      z + cosinus * lz,
      q.a + 0.44,
      0.92 + 0.14 * (1 - u),
    );
    return prises(objet, HOUER);
  };

  for (let i = 0; i < n; i++) {
    await R.toc('Gâcher', 'main');
    R.jeu.son('gachis');
    await R.anime(0.24, (avancee2) => {
      u = avancee2;
      fn?.((i + avancee2) / n);
    });
    await R.anime(0.07, (avancee2) => {
      avancee = avancee2;
    });
    await R.anime(0.18, (avancee2) => {
      u = 1 - avancee2;
    });
    await R.anime(0.06, (avancee2) => {
      avancee = 1 - avancee2;
    });
  }

  R.but(null);
  R.mainsScene = null;
  R.jette(objet);
}

/** Fait descendre une pierre pendue : on fait signe tant qu'on appuie. y1 : hauteur du lit. */
export async function descendre(
  R,
  b,
  el,
  cd,
  poulie,
  y1,
  txt,
  { ht = 0.4, nom = 'Descendez !', v = 0.95, demi = 0.47, av = 0, plat = 0 } = {},
) {
  let vy = 0;
  let t = 0;
  let bal = 0.05;
  let on = false;
  let k = 0;
  let gr = 0;
  const position = R.monde.rendu.camera.position;
  const joueur = R.joueur;
  R.but(txt);
  const y0 = b.y;
  const x0 = b.x;
  const z0 = b.z;
  R.mainsScene = (dt) => {
    k = clamp(k + (on ? dt : -dt) * 4);
    const cosinus = cos(joueur.cap);
    const sinus = sin(joueur.cap);
    const bas = plat ? b.y + ht < position.y - 0.36 : b.y < position.y - 0.55;
    if (bas && plat) {
      const y = b.y + ht + 0.012;
      const X = b.x + sinus * av;
      const Z = b.z + cosinus * av;
      return {
        d: {
          g: [X + cosinus * demi, y, Z - sinus * demi],
          ax: [-cosinus, 0, sinus],
          dn: [-sinus, -0.06, -cosinus],
          ouv: 1,
        },
        g: {
          g: [X - cosinus * demi, y, Z + sinus * demi],
          ax: [cosinus, 0, -sinus],
          dn: [-sinus, -0.06, -cosinus],
          ouv: 1,
        },
      };
    }

    if (bas) {
      const L = [cosinus * demi, -sinus * demi];
      const y = b.y + ht * 0.55;
      const X = b.x + sinus * av;
      const Z = b.z + cosinus * av;
      return {
        d: { g: [X + L[0], y, Z + L[1]], ax: [0, 0.3, 0], dn: [-sinus, 0.2, -cosinus], ouv: 1 },
        g: { g: [X - L[0], y, Z - L[1]], ax: [0, 0.3, 0], dn: [-sinus, 0.2, -cosinus], ouv: 1 },
      };
    }

    const f = [-sinus * 0.5, -cosinus * 0.5];
    const r = 0.16;
    const dy = -0.2 - 0.1 * k * (1 + sin(t * 7)) * 0.5 + 0.1 * (1 - k);
    return {
      d: {
        g: [position.x + f[0] + cosinus * r, position.y + dy, position.z + f[1] - sinus * r],
        ax: k > 0.5 ? [-cosinus, 0, sinus] : [0, 1, 0],
        dn: k > 0.5 ? [-sinus, 0, -cosinus] : [0, 0.9, -0.1],
        ouv: 1,
      },
    };
  };

  await R.tiens(nom, 'corde', (dt, p) => {
    on = p;
    t += dt;
    const r = b.y - y1;
    const vm = p ? min(v, 0.1 + r * 0.9) : 0;
    vy += (vm - vy) * min(1, dt * (p ? 3 : 7));
    b.y = max(y1, b.y - vy * dt);
    bal *= 1 - dt * 0.12;
    const racine = Math.sqrt(9.8 / max(0.8, poulie[1] - b.y));
    const q = bal * sin(t * racine) * clamp(r * 0.8);
    const q2 = bal * 0.6 * cos(t * racine * 1.03) * clamp(r * 0.8);
    b.pose(x0 + q * 0.5, b.y, z0 + q2 * 0.5, b.a, 0, 0);
    el?.pose(b.x, b.y + ht, b.z, b.a);
    cd?.tend(poulie, [b.x, b.y + ht + 0.66, b.z], 0);
    if (joueur.fixe) {
      joueur.fixe.v = [
        joueur.fixe.v[0],
        joueur.fixe.v[1] + (max(y1 + 0.15, b.y + 0.25) - joueur.fixe.v[1]) * min(1, dt * 2.6),
        joueur.fixe.v[2],
      ];
    }

    if (vy > 0.05 && (gr -= dt) < 0) {
      gr = 0.5;
      R.jeu.son('grince');
    }

    return r < 0.004;
  });
  R.jeu.son('choc');
  R.monde.shake = 0.16;
  R.but(null);
  await R.attend(0.5);
  R.mainsScene = null;
}

/** Des pierres tombent de P, dispersées sur r. Rend de quoi les laisser où elles sont. */
export function eboule(R, P, r, n = 10, t0 = 0.4) {
  const monde = R.monde;
  const al = (q) => (Math.random() - 0.5) * q;
  const L = Array.from({ length: n }, (_, i) => ({
    o: R.chose(i % 3 ? 'voussoir' : 'bloc').montre(false),
    x: P[0] + al(2 * r[0]),
    y: P[1] + al(1.2),
    z: P[2] + al(2 * r[1]),
    v: 0,
    t: -t0 - i * 0.17,
    r: Math.random() * 6,
    w: al(5),
  }));
  return R.chaque((dt) => {
    for (const q of L) {
      q.t += dt;
      if (q.t < 0 || q.fini) {
        continue;
      }

      q.v += 9.8 * dt;
      q.y -= q.v * dt;
      q.r += q.w * dt;
      const g = monde.habitants.ground(q.x, q.z) + 0.13;
      if (q.y < g) {
        q.y = g;
        q.fini = 1;
        R.jeu.son('chute');
        monde.shake = 0.4;
        for (let j = 0; j < 4; j++) {
          monde.fx.puff(
            q.x,
            g + 0.2,
            q.z,
            0.8 + Math.random() * 0.6,
            [0.72, 0.67, 0.57],
            [al(1.6), 0.5, al(1.6)],
            2.6,
          );
        }
      }

      q.o.montre(true).pose(q.x, q.y, q.z, q.r, q.fini ? 0 : q.r * 0.7, q.fini ? 0 : q.r);
    }
  });
}

/** Descend ou monte une échelle. haut : vrai pour monter. fin : { x, z, niv } à l'arrivée. */
export async function grimpe(R, E, haut, fin = {}) {
  const joueur = R.joueur;
  const [dx, dz] = E.dir;
  const angle = atan2(-dx, -dz);
  const y0 = E.bas[1];
  const y1 = E.haut[1];
  const D = 0.5;
  const px = -dz;
  const pz = dx;
  const oeil = (y) => {
    const p = E.au(min(y - 0.35, y1 + 0.75));
    return [p[0] - dx * D, y, p[2] - dz * D];
  };

  const vue = (p, k) => [p[0] + dx * 1.1, p[1] + k, p[2] + dz * 1.1];
  const bas = y0 + OEIL;
  const top = y1 + OEIL - 0.12;
  const sol = [E.haut[0] + dx * (fin.pas ?? 0.62), y1 + OEIL, E.haut[2] + dz * (fin.pas ?? 0.62)];
  let y = haut ? bas : top;
  let prise = 0;
  const main = (d, s) => {
    const q = (y - 0.28) / 0.58 + d;
    const f = Math.floor(q);
    const r = q - f;
    const h = y0 + (f + clamp((r - 0.55) / 0.4) - d) * 0.58;
    const g = Math.round((h - y0) / 0.29) * 0.29 + y0;
    const hauteur = lerp(h, g, clamp(1 - abs(r - 0.75) * 5));
    const p = E.au(min(hauteur, y1 + 0.9));
    return {
      g: [p[0] + px * s * 0.15, p[1] + 0.01, p[2] + pz * s * 0.15],
      ax: [-px * s, 0, -pz * s],
      dn: [dx * 0.8, 0.35, dz * 0.8],
    };
  };

  R.but(null);
  if (haut) {
    if (fin.vue) {
      joueur.fige(oeil(bas), vue(oeil(bas), 0.35), 0.01);
      await R.attend(0.3);
      R.ui.voile(false);
    } else {
      joueur.fige(oeil(bas), vue(oeil(bas), 0.35), 0.45);
      await R.attend(0.45);
    }
  } else {
    joueur.fige(sol, [E.haut[0] - dx, y1 + 0.2, E.haut[2] - dz], 0.45);
    await R.attend(0.45);
    joueur.fige([sol[0], sol[1], sol[2]], [sol[0] + dx * 2, y1 + 1.0, sol[2] + dz * 2], 0.5);
    await R.attend(0.5);
    joueur.fige(oeil(top), vue(oeil(top), -0.5), 0.5);
    await R.attend(0.5);
  }

  R.mainsScene = () => ({ d: main(0, 1), g: main(0.5, -1) });
  const H = top - bas;
  const v = 2.0;
  const pas = (n) => {
    const i = Math.floor(n / 0.29);
    if (i !== prise) {
      prise = i;
      R.jeu.son('pasBois');
    }
  };

  await R.anime(max(0.9, H / v), (avancee) => {
    y = haut ? lerp(bas, top, avancee) : lerp(top, bas, avancee);
    const p = oeil(y);
    const w = vue(p, haut ? 0.42 * (1 - avancee) : -0.5 + 0.3 * avancee);
    joueur.fixe.p = p;
    joueur.fixe.v = w;
    joueur.fixe.d = 0.001;
    pas(y - y0);
  });
  if (fin.garde) {
    return;
  }

  R.mainsScene = null;
  if (haut) {
    joueur.fige(sol, [sol[0] + dx * 3, y1 + 1.3, sol[2] + dz * 3], 0.5);
    await R.attend(0.5);
  }

  if ('niv' in fin) {
    joueur.niveau = fin.niv;
    joueur.releve();
  }

  const o = haut ? sol : oeil(bas);
  joueur.defige(fin.x ?? o[0], fin.z ?? o[2]);
  joueur.y = joueur.hauteur(joueur.x, joueur.z);
}

/**
 * Verse de l'eau sur une pierre posée à hauteur d'appui (x, y du dessus, z). suit(k) : l'eau qui
 * tombe, de 0 à 1.
 */
export async function arrose(R, x, y, z, txt, { a, d = 1.0, h = 1.62, s = 1.9, suit } = {}) {
  const q = devant(R, x, y - 0.12, z, d, { a, h });
  const objet = R.chose('seauEau');
  const f = R.suit(new Corde(R.monde, 0.013, 9, 'eauRonde'));
  const cosinus = cos(q.a);
  const sinus = sin(q.a);
  let avancee = 0;
  let avancee2 = 0;
  let w = 0;
  f.montre(false);
  R.but(txt);
  R.mainsScene = (dt) => {
    w += dt;
    const X = lerp(0.36, 0.3, avancee);
    const Z = lerp(0.42, 0.1, avancee);
    const bx = x + cosinus * X + sinus * Z;
    const by = y + lerp(-0.02, 0.33, avancee);
    const bz = z - sinus * X + cosinus * Z;
    objet.pose(bx, by, bz, q.a, 0, avancee2);
    if (avancee2 > 0.85) {
      const lx = -0.15 * cos(avancee2) - 0.25 * sin(avancee2);
      const ly = -0.15 * sin(avancee2) + 0.25 * cos(avancee2);
      const v = 0.05 + 0.05 * (avancee2 - 0.85);
      const P = [bx + cosinus * lx, by + ly, bz - sinus * lx];
      f.montre(true);
      f.r = 0.01 + 0.004 * sin(w * 23);
      f.tend(P, [P[0] - cosinus * v, y + 0.004, P[2] + sinus * v], -0.02);
    } else {
      f.montre(false);
    }

    return { d: prises(objet, VERSER).d };
  };

  await R.anime(0.35, (v) => {
    avancee = v;
  });
  await R.toc('Verser', 'main');
  R.jeu.son('eau');
  await R.anime(0.28, (v) => {
    avancee2 = 1.02 * v;
  });
  let n = 0;
  await R.anime(
    s,
    (v) => {
      avancee2 = 1.02 + 0.3 * v;
      suit?.(v);
      if (v > (n + 1) * 0.34) {
        n++;
        R.jeu.son('eau');
      }
    },
    false,
  );
  await R.anime(0.32, (v) => {
    avancee2 = 1.32 * (1 - v);
  });
  R.but(null);
  await R.anime(0.28, (v) => {
    avancee = 1 - v;
  });
  R.mainsScene = null;
  R.jette(objet);
  R.jette(f);
  return q;
}

/**
 * Fait rouler une pierre par quarts de tour. Rend la position où le joueur la pose : 0 feuilles
 * debout de profil, 1 debout de face, 2 à plat. b : la chose ; (x, y, z) : le milieu de son lit.
 */
export async function tourne(
  R,
  b,
  x,
  y,
  z,
  txt,
  { a, d = 1.12, h = 1.52, e = 0.87, depart = 0 } = {},
) {
  const q = devant(R, x, y + 0.16, z, d, { a, h });
  const cosinus = cos(q.a);
  const sinus = sin(q.a);
  const vecteur = new THREE.Vector3(e, e, e);
  const r = 0.23 * e;
  const base = quat(0, q.a, 0);
  const pas = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)];
  const sg = [1, -1, 1];
  const cur = [quat(0, 0, PI / 2), quat(PI / 2, 0, 0), new THREE.Quaternion()][depart].clone();
  const quaternion = new THREE.Quaternion();
  const Q = new THREE.Quaternion();
  let n = depart;
  let avancee = 0;
  let lev = 0;
  let t = 0;
  const met = () => {
    quaternion.setFromAxisAngle(pas[n], avancee * sg[n]);
    Q.copy(base).multiply(quaternion).multiply(cur);
    const H = n ? r * (abs(cos(avancee)) + abs(sin(avancee))) : r;
    b.oriente(x, y + H + lev, z, Q, vecteur);
  };

  met();
  R.mainsScene = (dt) => {
    t += dt;
    met();
    const w = r * (1 + 0.32 * sin(2 * avancee)) + 0.02;
    const o = 0.1 * sin(2 * avancee);
    const g = (k) => ({
      g: [
        x + cosinus * w * k + sinus * 0.04,
        b.y + (k > 0 ? o : -o) - 0.02,
        z - sinus * w * k + cosinus * 0.04,
      ],
      ax: [0, 1, 0],
      dn: [-sinus * 0.9 - cosinus * k * 0.3, 0.1, -cosinus * 0.9 + sinus * k * 0.3],
      ouv: 1,
    });
    return { d: g(1), g: g(-1) };
  };

  for (;;) {
    R.bonRang = n === 2 ? 1 : 0;
    const k = await R.parmi(
      [
        { nom: 'Tourner', cle: 't' },
        { nom: 'Poser', cle: 'p' },
      ],
      txt,
    );
    if (k === 'p') {
      break;
    }

    R.jeu.son('grince');
    await R.anime(0.4, (v) => {
      avancee = (v * PI) / 2;
    });
    met();
    cur.premultiply(quaternion.setFromAxisAngle(pas[n], (PI / 2) * sg[n])).normalize();
    avancee = 0;
    n = (n + 1) % 3;
    R.jeu.son('choc');
    R.monde.shake = 0.07;
    await R.attend(0.04);
  }

  R.bonRang = null;
  R.but(null);
  R.mainsScene = null;
  return { n, q, Q: base.clone().multiply(cur), E: vecteur, r };
}

/**
 * Tient le soufflet : le fer F rougit tant qu'on souffle. On lâche quand il est à point. Rend vrai
 * si la couleur est bonne.
 */
export async function souffle(R, S, F, txt, { bas = 0.46, haut = 0.75, feu } = {}) {
  const joueur = R.joueur;
  const [px, , pz] = S.bout();
  const cosinus = cos(joueur.cap);
  const sinus = sin(joueur.cap);
  let ph = PI;
  let t = F.t;
  let off = 0;
  let bon = true;
  let br = 0;
  R.but(txt);
  R.bonTenu = () => t < (bas + haut) / 2;
  const lev = () => 0.13 + 0.27 * (0.5 - 0.5 * cos(ph));
  S.ouvre(lev());
  R.mainsScene = () => {
    const p = S.bout(0.86);
    return {
      d: { g: p, ax: [-sinus, sin(S.k) * 0.6, -cosinus], dn: [-cosinus * 0.35, -1, sinus * 0.35] },
    };
  };

  await R.tiens('Souffler', 'main', (dt, p) => {
    const p0 = Math.floor(ph / (2 * PI));
    if (p) {
      ph += dt * 4.1;
      off = 0;
    } else {
      ph = lerp(ph, Math.round((ph - PI) / (2 * PI)) * 2 * PI + PI, min(1, dt * 3));
      off += dt;
    }

    if (Math.floor(ph / (2 * PI)) > p0 || (p && br === 0)) {
      R.jeu.son('soufflet');
      br = 1;
    }

    S.ouvre(lev());
    t = clamp(t + dt * (p ? 0.118 : -0.016));
    F.chauffe(t);
    feu?.(p ? 1 : 0, t);
    if (t > 0.97) {
      bon = false;
      return true;
    }

    if (t > bas && off > 0.32) {
      bon = t <= haut;
      return true;
    }

    return false;
  });
  R.bonTenu = null;
  R.but(null);
  await R.attend(0.25);
  R.mainsScene = null;
  return bon;
}

/** Amène une chose, des mains jusqu'à un endroit précis. */
export async function amene(R, o, P, a, s = 0.6, { rx = 0, rz = 0, arc = 0.12 } = {}) {
  const vecteur = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const q1 = quat(rx, a, rz);
  const q = new THREE.Quaternion();
  o.m.matrixWorld.decompose(vecteur, quaternion, new THREE.Vector3());
  o.montre(true);
  await R.anime(s, (avancee) => {
    q.slerpQuaternions(quaternion, q1, avancee);
    o.oriente(
      lerp(vecteur.x, P[0], avancee),
      lerp(vecteur.y, P[1], avancee) + arc * sin(avancee * PI),
      lerp(vecteur.z, P[2], avancee),
      q,
    );
  });
  return o.pose(P[0], P[1], P[2], a, rx, rz);
}

/**
 * Deux mains sur une corde. loin() : d'où elle vient. coup(fn) : une brassée, d'un seul mouvement ;
 * fn(k) suit ce qu'elle entraîne.
 */
export function brassee(R, cd, loin, cote = 0) {
  const joueur = R.joueur;
  const position = R.monde.rendu.camera.position;
  const queue = R.suit(new Corde(R.monde, cd.r, 10));
  let u = 0;
  let avancee = 0;
  R.mainsScene = () => {
    const D = loin();
    const cosinus = cos(joueur.cap);
    const sinus = sin(joueur.cap);
    const g = position.y - OEIL;
    const z = lerp(0.62, 0.3, u);
    const P = (q) => [
      position.x - sinus * q + cosinus * (0.06 + cote), g + 1.17 - 0.1 * u + (q - 0.4) * 0.22,
      position.z - cosinus * q - sinus * (0.06 + cote),
    ];
    const A = P(z + 0.1 + avancee * 0.16);
    const B = P(z - 0.2 + avancee * 0.1);
    const liste = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
    const distance = hypot(...liste);
    const ax = liste.map((v) => v / distance);
    cd.tend(D, A, min(0.4, distance * 0.012) * (1 - u));
    queue.tend(
      B,
      [
        position.x + cosinus * 0.42 + sinus * 0.25, g + 0.02,
        position.z - sinus * 0.42 + cosinus * 0.25,
      ],
      0.1,
    );
    const h = (p, k) => ({
      g: p,
      ax,
      dn: [-cosinus * k * 0.85 - sinus * 0.3, 0.25, sinus * k * 0.85 - cosinus * 0.3],
    });
    return { d: h(A, 1), g: h(B, -1) };
  };

  return {
    async coup(action, s = 0.58) {
      R.jeu.son('tendue');
      await R.anime(
        s,
        (avancee2) => {
          u = fil(avancee2, [[0, 0], [0.55, 1], [1, 0]]);
          avancee = fil(avancee2, [[0, 0], [0.55, 0], [0.76, 1], [1, 0]]);
          action(fil(avancee2, [[0, 0], [0.58, 1], [1, 1]]));
        },
        false,
      );
    },
    fin() {
      R.mainsScene = null;
      R.jette(queue);
    },
  };
}

/**
 * Tire une corde à deux mains, une brassée par toucher. loin() : d'où vient la corde ; fn(k) : ce
 * qu'elle entraîne, de 0 à 1.
 */
/**
 * cote : de combien les mains s'écartent du milieu de la vue, pour que la corde ne cache pas la
 * charge.
 */
export async function hisse(R, cd, loin, n, txt, fn, { nom = 'Tirer', dit, cote = 0 } = {}) {
  R.but(txt);
  const B = brassee(R, cd, loin, cote);
  for (let i = 0; i < n; i++) {
    await R.toc(nom, 'corde');
    dit?.(i);
    await B.coup((k) => fn((i + k) / n), 0.66);
  }

  R.but(null);
  return { fin: B.fin };
}

/**
 * Marche dans la grande roue. W : { t: la roue, x, y, z } ; vise() : ce qu'on regarde ; leve(k) :
 * la charge, 1 à la bonne hauteur ; dit(i) : ce qu'on crie d'en haut.
 */
export async function roue(R, W, txt, { vise, leve, dit, long = 2.5, dz = 0.12 } = {}) {
  const joueur = R.joueur;
  const P = [W.x + 0.3, W.y - SOL_ROUE + OEIL, W.z + dz];
  let v = 0;
  let h = 0;
  let ph = 0;
  let i = 0;
  let w = 0;
  let rec = 0;
  let der = 0;
  joueur.fige(P.slice(), vise(), 0.6);
  await R.attend(0.6);
  R.but(txt);
  R.bonTenu = () => h < 0.99;
  const suit = R.chaque((dt) => {
    const V = vise();
    const fixe = joueur.fixe;
    if (!fixe) {
      return;
    }

    const k = min(1, dt * 3);
    fixe.v = fixe.v.map((q, j) => q + (V[j] - q) * k);
    fixe.p = [P[0], P[1] + 0.028 * abs(sin(ph * PI)), P[2] + 0.012 * cos(ph * PI)];
    fixe.d = 0.001;
  });
  R.mainsScene = () => {
    joueur.mu = clamp(abs(v) / 1.3);
    joueur.phasePas = ph;
    return {};
  };

  await R.tiens('Marcher', 'marche', (dt, p) => {
    const vm = rec > 0 ? -1.7 : p ? (h > 0.84 ? 0.8 : 1.35) : 0;
    v += (vm - v) * min(1, dt * (p || rec > 0 ? 2.2 : 5));
    W.tourne((v * dt) / SOL_ROUE);
    h = max(0, h + (v * dt * 0.32) / long);
    const p0 = Math.floor(ph);
    ph += (abs(v) * dt) / 0.72;
    if (Math.floor(ph) !== p0 && abs(v) > 0.15) {
      R.jeu.son('pasBois');
    }

    if ((der -= dt) < 0 && abs(v) > 0.3) {
      der = 1.5 + Math.random();
      R.jeu.son('grince');
    }

    leve(h);
    if (rec > 0) {
      rec -= dt;
      if (rec <= 0) {
        w = 0;
      }

      return false;
    }

    for (const [q, j] of [[0.02, 0], [0.5, 1], [0.84, 2], [1, 3]]) {
      if (h > q && i <= j) {
        i = j + 1;
        dit?.(j);
      }
    }

    if (h > 1.15) {
      R.jeu.son('choc');
      R.monde.shake = 0.35;
      rec = 1.5;
      i = 2;
      dit?.(4);
      return false;
    }

    return h > 0.985 && v < 0.05;
  });
  R.bonTenu = null;
  R.but(null);
  suit();
  R.mainsScene = null;
  return h;
}

/**
 * Chasse deux coins opposés sous un étai : un coup d'un côté, un coup de l'autre. C : [coin du bas,
 * coin du haut] ; coup(i, côté) après chaque coup ; faux(n) quand on frappe deux fois du même côté.
 */
export async function chasse(R, P, C, n, txt, { a, d = 1.42, h = 1.28, coup, faux } = {}) {
  const q = devant(R, P[0], P[1] + 0.22, P[2], d, { a, h });
  const cosinus = cos(q.a);
  const sinus = sin(q.a);
  const objet = R.chose('maillet');
  const vecteur = new THREE.Vector3();
  const vecteur2 = new THREE.Vector3();
  const vecteur3 = new THREE.Vector3();
  const matrice = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const dep = [0, 0];
  const y0 = C.map((element) => element.y);
  let sd = 1;
  let u = 0;
  let v = 0;
  let der = 0;
  let i = 0;
  let compte = 0;
  let fin = 0;
  const met = () =>
    C.forEach((element, j) => {
      const sens = j ? 1 : -1;
      element.pose(
        P[0] + cosinus * sens * dep[j],
        y0[j] - (dep[0] + dep[1]) * 0.06 * j,
        P[2] - sinus * sens * dep[j],
        element.a,
        0,
        element.rz,
      );
    });
  met();
  // le maillet balaie à plat, de l'extérieur vers le coin
  R.mainsScene = () => {
    const T = [
      sd * lerp(0.3, 0.7 - (sd > 0 ? dep[0] : dep[1]), v),
      P[1] + lerp(0.52, sd > 0 ? 0.19 : 0.33, v),
      lerp(0.34, 0.02, v),
    ];
    const w = sd * lerp(1.15, -0.02, u) * v + sd * 0.25 * (1 - v);
    const fx = Math.sin(w);
    const fz = -cos(w);
    const L = 0.6;
    const pv = [T[0] + sd * 0.05, T[1], T[2] + L];
    const o = [pv[0] + fx * (L - 0.29), pv[1] + 0.1 * (1 - u) * v, pv[2] + fz * (L - 0.29)];
    const W = (x, z) => [cosinus * x + sinus * z, -sinus * x + cosinus * z];
    const F = W(fx, fz);
    const E = W(-fz * sd, fx * sd);
    const O = W(o[0], o[2]);
    vecteur2.set(F[0], -0.06, F[1]).normalize();
    vecteur3.set(E[0], 0, E[1]).normalize();
    vecteur.crossVectors(vecteur2, vecteur3).normalize();
    vecteur3.crossVectors(vecteur, vecteur2);
    quaternion.setFromRotationMatrix(matrice.makeBasis(vecteur, vecteur2, vecteur3));
    objet.oriente(P[0] + O[0], o[1], P[2] + O[1], quaternion);
    const g = prises(objet).d;
    g.dn = [-cosinus * sd * 0.55 - sinus * 0.5, -0.35, sinus * sd * 0.55 - cosinus * 0.5];
    return sd > 0 ? { d: g } : { g };
  };

  R.but(txt);
  while (i < n) {
    R.bonRang = der > 0 ? 0 : 1;
    const k = await R.parmi([
      { nom: 'À gauche', cle: -1 },
      { nom: 'À droite', cle: 1 },
    ]);
    if (k !== sd) {
      await R.anime(0.1, (x) => {
        v = min(v, 1 - x);
      });
      sd = k;
    }

    await R.anime(0.14, (x) => {
      v = max(v, x);
      u = 0;
    });
    await R.anime(
      0.09,
      (x) => {
        u = x;
      },
      false,
    );
    R.jeu.son('maillet');
    R.monde.shake = 0.1;
    if (k === der) {
      compte++;
      R.jeu.son('grince');
      await faux?.(compte, k);
    } else {
      const j = k > 0 ? 0 : 1;
      const d0 = dep[j];
      der = k;
      i++;
      R.anime(
        0.1,
        (x) => {
          dep[j] = d0 + 0.055 * x;
          met();
        },
        false,
      );
      fin = coup?.(i, k);
    }

    await R.anime(0.18, (x) => {
      u = 1 - x;
    });
    if (fin) {
      break;
    }
  }

  R.bonRang = null;
  R.but(null);
  await R.anime(0.2, (x) => {
    v = 1 - x;
  });
  R.mainsScene = null;
  R.jette(objet);
  return { q, f: compte };
}
