import * as THREE from 'three';
import { Folk, dress, hold, PART, beastLook } from './people.js';
import { CLIPS } from './gestes.js';
import { marche as marcheVers, pivote } from './allure.js';
import { Pool, freeCraft } from './pool.js';
import { Props, YARD } from './site.js';
import { GND, ROADS, height } from './terrain.js';
import { M, W, R2 } from '../arch/cathedral.js';
import { LIFT } from './works.js';
import { clamp, lerp, damp, smooth, rng, noise2 } from '../core/util.js';
const { PI, cos, sin, hypot, abs, max, min, floor, round, atan2 } = Math;
const TAU = PI * 2;
const dA = (a, b) => {
  let d = (b - a) % TAU;
  if (d > PI) {
    d -= TAU;
  }

  if (d < -PI) {
    d += TAU;
  }

  return d;
};

// La vie du chantier : chaque ouvrage ouvert, chaque atelier, chaque engin crée des postes ; les
// gens s'y rendent à pied,
// montent aux échelles, travaillent, repartent. Autour : porteurs, attelages, chanoines, marchands,
// passants.
/** Ligne souple rééchantillonnée tous les `st` mètres (x, y, z, direction). */
function trail(pts, st = 1.5, closed = false) {
  const nombre = pts.length;
  const P = (i) => (closed ? pts[(i + nombre) % nombre] : pts[clamp(i, 0, nombre - 1)]);
  const liste = [];
  const m = closed ? nombre : nombre - 1;
  for (let i = 0; i < m; i++) {
    const a = P(i - 1);
    const b = P(i);
    const c = P(i + 1);
    const d = P(i + 2);
    const distance = hypot(c[0] - b[0], c[1] - b[1]);
    const k = max(2, round(distance / st));
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (q) =>
        0.5 *
        (2 * b[q] +
          (c[q] - a[q]) * t +
          (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 +
          (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
      liste.push([f(0), f(1)]);
    }
  }

  if (!closed) {
    liste.push(pts[nombre - 1].slice());
  }

  let L = 0;
  const s = [0];
  for (let i = 1; i < liste.length; i++) {
    s.push((L += hypot(liste[i][0] - liste[i - 1][0], liste[i][1] - liste[i - 1][1])));
  }

  if (closed) {
    L += hypot(liste[0][0] - liste[liste.length - 1][0], liste[0][1] - liste[liste.length - 1][1]);
  }

  return { p: liste, s, L, closed, y: liste.map((q) => height(q[0], q[1])) };
}

function along(T, s) {
  if (T.closed) {
    s = ((s % T.L) + T.L) % T.L;
  } else {
    s = clamp(s, 0, T.L - 0.001);
  }

  let a = 0;
  let b = T.s.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (T.s[m] <= s) {
      a = m;
    } else {
      b = m;
    }
  }

  if (T.closed && s >= T.s[T.s.length - 1]) {
    a = T.s.length - 1;
    b = 0;
  }

  const s0 = T.s[a];
  const s1 = b === 0 ? T.L : T.s[b];
  const t = (s - s0) / max(1e-4, s1 - s0);
  const p = T.p[a];
  const q = T.p[b];
  const distance = hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return {
    x: lerp(p[0], q[0], t),
    z: lerp(p[1], q[1], t),
    y: lerp(T.y[a], T.y[b], t),
    dx: (q[0] - p[0]) / distance,
    dz: (q[1] - p[1]) / distance,
  };
}

/** Ce qu'on fait à genoux, assis ou sur une machine : là, on ne se tourne pas en piétinant. */
const SOL = /^(prie|cheville|assis|roue|treuil|grimpe|scie)/;
const GATES = [-34, -23.2, -17.8, -11.4, 9.6, 16.8, 22.3, 35.4, 53];
const SHAFT = {
  taille: 'MALLET',
  pelle: 'SHOVEL',
  pioche: 'PICK',
  gache: 'HOE',
  pose: 'TROWEL',
  equarrit: 'AXE',
  forge: 'HAMMER',
  cheville: 'HAMMER',
};

export class Crowd {
  constructor(rendu, folk, env, q = 1) {
    this.rendu = rendu;
    this.F = folk;
    this.env = env;
    this.D = env.B.plan.D;
    this.q = q;
    this.r = rng(1163);
    this.A = [];
    this.perso = [];
    this.rampes = [];
    this.by = new Map();
    this.t = 0;
    this.next = 0;
    const mk = (g, c) => new Pool(rendu, g, c, { shadow: [0] });
    this.pp = {
      saw: mk(Props.saw(), 3),
      bucher: mk(Props.bucher(), 1),
      trait: mk(Props.trait(), 1),
      bayart: mk(Props.bayart(), 10),
      bayartV: mk(Props.bayartV(), 10),
      barrow: mk(Props.barrowM(), 12),
      cart: mk(Props.cart(), 9),
      cartPierre: mk(Props.cartPierre(), 6),
      cartBois: mk(Props.cartBois(), 6),
      cartFut: mk(Props.cartFut(), 6),
    };
    const gw = Props.cartWheel();
    const roues = (n) =>
      Array.from({ length: n }, () => {
        const maillage = new THREE.Mesh(gw, freeCraft());
        maillage.matrixAutoUpdate = false;
        maillage.matrixWorldAutoUpdate = false;
        maillage.ws = new THREE.Sphere(new THREE.Vector3(), 1);
        maillage.visible = false;
        rendu.add(maillage, { shadow: [0] });
        return maillage;
      });
    this.wheels = roues(16);
    this.jante = roues(2);
    // itinéraires des attelages : carrière et port, en boucle
    const go = [[74, 104], [68, 72], [44, 59], [20, 57.5]];
    const bk = [[8, 60], [6, 66], [16, 69], [44, 66], [72, 76], [79, 104]];
    this.loops = [
      {
        T: trail(
          [
            [332, 146],
            [290, 140.5],
            [210, 126.5],
            [130, 110.5],
            ...go,
            ...bk,
            [130, 114.5],
            [210, 130],
            [290, 144],
            [334, 152],
            [346, 156],
            [344, 147],
          ],
          2,
          true,
        ),
        load: 'cartPierre',
        at: [20, 57.5],
      },
      {
        T: trail(
          [
            [30, 189], [45, 188], [62, 150], [71, 106], [63, 73], [28, 60], [-16, 57.5], [-36, 54],
            [-48, 57], [-44, 63], [-16, 63], [30, 66], [72, 74], [77, 108], [68, 152], [50, 196],
            [30, 195],
          ],
          2,
          true,
        ),
        load: 'cartBois',
        at: [-36, 54],
      },
    ];
    for (const loop of this.loops) {
      let b = 1e9;
      loop.T.p.forEach((p, i) => {
        const distance = hypot(p[0] - loop.at[0], p[1] - loop.at[1]);
        if (distance < b) {
          b = distance;
          loop.su = loop.T.s[i];
        }
      });
    }

    this.carts = [];
    this.roads = ROADS.map(([liste, w, t]) => ({
      T: trail(
        liste.filter((q) => abs(q[0]) < 340 && abs(q[1]) < 330),
        3,
      ),
      w,
      t,
    })).filter((element, i) => element.T.p.length > 6 && i !== 4 && i !== 3);
    this.town = [];
    this.clergy = [];
    const c = [-34, -44];
    const g = 11;
    this.cloister = trail(
      [
        [c[0] - g, c[1] - g], [c[0], c[1] - g], [c[0] + g, c[1] - g], [c[0] + g, c[1]],
        [c[0] + g, c[1] + g], [c[0], c[1] + g], [c[0] - g, c[1] + g], [c[0] - g, c[1]],
      ],
      1.5,
      true,
    );
    this.cloister.y = this.cloister.y.map(() => GND);
    this.populate();
  }

  spawn(role, x, y, z, a = 0, fade = 0) {
    const p = Object.assign(dress(role, this.r), {
      role,
      x,
      y,
      z,
      a,
      clip: 'repos',
      fade,
      ft: 1,
      ph: this.r(),
      t1: this.r(),
      rate: 1,
      al: 0.93 + this.r() * 0.14,
      path: null,
      idle: 0,
      jit: this.r() - 0.5,
    });
    return p;
  }

  // ── Ville : passants, groupes, chanoines ───────────────────────────────────
  populate() {
    const alea = this.r;
    const nombre = round(58 * this.q);
    const roads = this.roads;
    const W8 = [5, 3, 1.5, 2, 1.2, 1, 0.7, 0.8, 0.8, 0.7, 0.6, 0.4, 0.4, 1];
    const tot = roads.reduce((total, _, i) => total + (W8[i] || 0.5), 0);
    const pick = () => {
      let k = alea() * tot;
      for (let i = 0; i < roads.length; i++) {
        k -= W8[i] || 0.5;
        if (k <= 0) {
          return roads[i];
        }
      }

      return roads[0];
    };

    for (let i = 0; i < nombre; i++) {
      const R = pick();
      const k = alea();
      const role =
        k < 0.3
          ? 'femme'
          : k < 0.36
            ? 'enfant'
            : k < 0.44
              ? 'bourgeois'
              : k < 0.49
                ? 'moine'
                : 'manant';
      const p = this.spawn(role, 0, 0, 0, 0, 1);
      p.road = R;
      p.s0 = alea() * R.T.L;
      p.dir = alea() < 0.5 ? 1 : -1;
      p.lat = (alea() - 0.5) * R.w * 0.62;
      const m = alea();
      if (role === 'manant') {
        if (m < 0.16) {
          hold(p, PART.BASKET);
          p.walk = 'porte';
        } else if (m < 0.26) {
          hold(p, PART.SACK);
          p.walk = 'porte';
        } else if (m < 0.36) {
          hold(p, PART.STAFF);
          p.walk = 'baton';
        }
      } else if (role === 'femme' && m < 0.4) {
        hold(p, PART.BUCKET);
        p.walk = 'seau';
      }

      p.walk ||= role === 'enfant' ? 'presse' : m > 0.75 ? 'flane' : 'marche';
      if (role === 'enfant') {
        p.rate = 1.35;
      }

      this.town.push(p);
    }

    // conversations : parvis et grande rue
    const groups = [
      [-86, -13], [-93, 9], [-97, -8], [-88, 17], [-103, 3], [-120, 5], [-140, 8.5], [-168, 9],
      [-101, 30], [-97, 70], [-60, 142], [2, 190], [40, 188], [-96, -40], [-20, 186],
    ];
    for (const [x, z] of groups.slice(0, round(15 * this.q))) {
      const k = 2 + floor(alea() * 2);
      const a0 = alea() * TAU;
      for (let i = 0; i < k; i++) {
        const angle = a0 + (i / k) * TAU;
        const px = x + sin(angle) * 0.62;
        const pz = z + cos(angle) * 0.62;
        const p = this.spawn(
          alea() < 0.4 ? 'femme' : alea() < 0.4 ? 'bourgeois' : 'manant',
          px,
          height(px, pz),
          pz,
          angle + PI,
          1,
        );
        p.fix = 1;
        p.clip = alea() < 0.55 ? 'parle' : 'repos';
        this.town.push(p);
      }
    }

    for (let i = 0; i < 6; i++) {
      const p = this.spawn(i < 4 ? 'moine' : 'clerc', 0, GND, 0, 0, 1);
      p.s0 = (i * this.cloister.L) / 6 + alea() * 5;
      p.walk = i % 3 === 0 ? 'procession' : 'flane';
      if (i % 3 === 0) {
        p.mask &= ~(1 << PART.CANDLE);
      }

      p.dir = 1;
      p.lat = (alea() - 0.5) * 1.2;
      this.clergy.push(p);
    }
  }

  // ── Terrain praticable ─────────────────────────────────────────────────────
  zone(x) {
    const dims = this.D;
    return x > W ? 'ch' : x > -W ? 'tr' : x > dims.xM ? 'n1' : x > dims.xN ? 'n2' : 'fa';
  }

  inside(x, z) {
    const dims = this.D;
    const az = abs(z);
    return (
      x > dims.xF &&
      (abs(x) < W + 0.2
        ? az < dims.zT
        : x > dims.xC
          ? hypot(x - dims.xC, z) < R2 || this.chapelle(x - dims.xC, z)
          : az < R2 + (x < dims.xN ? M : 0))
    );
  }

  /** Une des cinq chapelles rayonnantes : cercle de 2,9 m, de 36° en 36° autour du rond-point. */
  chapelle(x, z) {
    const angle = (clamp(round((atan2(z, x) / PI) * 5), -2, 2) * PI) / 5;
    const rayon = this.D.oR + 0.35;
    return hypot(x - cos(angle) * rayon, z - sin(angle) * rayon) < 2.9;
  }

  /** Dans la chapelle de la pointe, ou sous l'arc qui y mène. */
  pointe(x, z) {
    const dims = this.D;
    const u = x - dims.xC - dims.oR;
    return u > -0.72 && ((u < 0.8 && abs(z) < 2.32) || hypot(u - 0.35, z) < 2.9);
  }

  ground(x, z) {
    const dims = this.D;
    const fill = this.env.fill;
    for (const rampe of this.rampes) {
      if (x >= rampe.x0 && x <= rampe.x1 && z >= rampe.z0 && z <= rampe.z1) {
        return lerp(
          rampe.y0,
          rampe.y1,
          clamp(
            rampe.ax
              ? (z - rampe.z0) / (rampe.z1 - rampe.z0)
              : (x - rampe.x0) / (rampe.x1 - rampe.x0),
          ),
        );
      }
    }

    if (this.inside(x, z)) {
      const k = fill
        ? fill.y.cx > 0 && this.pointe(x, z)
          ? max(fill.y.cx, fill.y.ch)
          : fill.y[this.zone(x)]
        : 1;
      return lerp(GND, 0, smooth(0, 1, k)) - this.env.tr.depth(x, z);
    }

    const az = abs(z);
    if (abs(x) < 4 && az < dims.zT + 3.7 && fill?.y.tr > 0.9) {
      return lerp(0, GND, clamp((az - dims.zT - 1.75) / 1.75));
    }

    if (x < dims.xF && x > dims.xF - 5 && az < 18 && fill?.y.fa > 0.9) {
      return lerp(0, GND, clamp((dims.xF - x - 2.55) / 1.75));
    }

    if (abs(x) < 95 && az < 95) {
      return GND - this.env.tr.depth(x, z);
    }

    return height(x, z);
  }

  // ── Cheminement ────────────────────────────────────────────────────────────
  route(point, macon, j = 0) {
    const liste = [];
    const dims = this.D;
    const ia = this.inside(point.x, point.z);
    const ib = this.inside(macon.x, macon.z);
    const door = this.ctx?.open;
    let c = { x: point.x, z: point.z };
    const to = (x, z) => {
      liste.push([x, z]);
      c = { x, z };
    };

    const lane = 21.3 + abs(j) * 0.8;
    const cor = 29 + j;
    const sgn = (p) => (p.z >= 0 ? 1 : -1);
    if (ia && ib) {
      if (abs(c.x - macon.x) > 2.5) {
        to(c.x, j * 2);
        to(macon.x, j * 2);
      }

      return liste;
    }

    if (ia) {
      const s = sgn(macon);
      to(c.x, j * 2);
      if (door != null) {
        to(door + j, j * 2);
        to(door + j, s * lane);
      } else if (macon.x < dims.xF) {
        to(dims.xF - 6, j * 3);
      } else {
        to(j * 2, j * 2);
        to(j * 2, s * lane);
      }
    }

    const goal = ib ? { x: door ?? 0, z: sgn(c) * lane } : macon;
    const sc = c.x < -76 ? 0 : sgn(c);
    const sg = goal.x < -76 ? 0 : sgn(goal);
    if (sc && sg && sc !== sg) {
      const w = c.x + goal.x < -10;
      const X = w ? -81 + j * 2 : 60 + j * 2;
      if (abs(c.z) > 23) {
        this.leave(c, to, lane, cor);
      }

      to(X, sc * lane);
      to(X, sg * lane);
    } else if (sc !== sg && sc) {
      if (abs(c.z) > 23) {
        this.leave(c, to, lane, cor);
      }

      to(-79, sc * lane);
    } else if (sc !== sg) {
      to(-79, sg * lane);
    }

    if (goal.z > 0 && goal.x > -76) {
      // cour sud : passages entre les piles de pierre
      const far = c.z > 26;
      const fg = goal.z > 26;
      if (far && c.z > 39.5) {
        to(c.x, 39.6 + j);
        to(5.6 + j, 39.6 + j);
      }

      if (far && fg) {
        if (abs(c.x - goal.x) > 3) {
          to(c.x, cor);
          to(goal.z > 39.5 ? 5.6 + j : goal.x, cor);
        }
      } else if (far !== fg) {
        const t = far ? goal : c;
        let g = GATES[0];
        for (const q of GATES) {
          if (abs(q - t.x) < abs(g - t.x)) {
            g = q;
          }
        }

        if (far) {
          to(c.x, cor);
          to(g + j * 0.6, cor);
          to(g + j * 0.6, lane);
          to(goal.x, lane);
        } else {
          to(c.x, lane);
          to(g + j * 0.6, lane);
          to(g + j * 0.6, cor);
          to(goal.z > 39.5 ? 5.6 + j : goal.x, cor);
        }
      } else if (abs(c.x - goal.x) > 3) {
        to(c.x, lane);
        to(goal.x, lane);
      }

      if (goal.z > 39.5) {
        to(5.6 + j, 39.6 + j);
        to(goal.x, 39.6 + j);
      }
    } else if (goal.z < 0 && goal.x > -76 && abs(c.x - goal.x) > 3) {
      to(c.x, -lane);
      to(goal.x, -lane);
    }

    if (ib) {
      const s = sgn(goal);
      if (door != null) {
        to(door + j, s * lane);
        to(door + j, j * 2);
      } else {
        to(j * 2, s * lane);
        to(j * 2, j * 2);
      }

      to(macon.x, j * 2);
    }

    return liste;
  }

  leave(point, action, lane, cor) {
    if (point.z > 26) {
      if (point.z > 39.5) {
        action(point.x, 39.6);
        action(5.6, 39.6);
      }

      let g = GATES[0];
      for (const q of GATES) {
        if (abs(q - point.x) < abs(g - point.x)) {
          g = q;
        }
      }

      action(point.x, cor);
      action(g, cor);
      action(g, lane);
    } else {
      action(point.x, Math.sign(point.z) * lane);
    }
  }

  // ── Postes de travail ──────────────────────────────────────────────────────
  posts(c) {
    const liste = [];
    const { B, W: Wk, tr } = this.env;
    const dims = this.D;
    const day = c.night < 0.55;
    const add = (k, role, x, y, z, a, clip, options = {}) => {
      liste.push({ k, role, x, y, z, a, clip, tool: SHAFT[clip], ...options });
    };

    if (!day) {
      for (const [i, x, z] of [[0, 4, 29], [1, -40, 30], [2, -78, 6]]) {
        add('garde' + i, 'garde', x, GND, z, i * 2, i === 1 ? 'chauffe' : 'repos', {
          tool: i === 1 ? null : 'STAFF',
        });
      }

      if (c.sacred) {
        for (let i = 0; i < 8; i++) {
          add(
            'matines' + i,
            'moine',
            W + M * (0.35 + (i % 4) * 0.55),
            0.02,
            (i < 4 ? -1 : 1) * 4.0,
            i < 4 ? 0 : PI,
            'procession',
            { tool: 'CANDLE', still: 1, tele: 1 },
          );
        }
      }

      return liste;
    }

    // ouvrages
    for (const work of c.works) {
      const id = work.id;
      const crew = work.crew;
      const sp = Wk.spots(id);
      let compte = 0;
      if (/-ver$/.test(id)) {
        continue;
      }

      if (sp.length) {
        const st = max(1, sp.length / max(1, crew / 2));
        for (let u = 0; u < sp.length && compte < crew; u += st) {
          const q = sp[floor(u)];
          const k = floor(q.h + 0.001);
          const y = k > 0 ? q.y0 + k * LIFT + 0.08 : q.sus ? q.y0 + 0.12 : null;
          const cosinus = cos(q.a);
          const sinus = sin(q.a);
          const at = (lx, lz) => [q.x + cosinus * lx + sinus * lz, q.z - sinus * lx + cosinus * lz];
          const foot = q.sus || q.y0 > 3 ? null : at(-0.05 * q.L, 1.02);
          for (let i = 0; i < 2 && compte < crew; i++, compte++) {
            const [x, z] = at(
              (i ? 1 : -1) * min(1.5, q.L * 0.24) + ((compte % 3) - 1) * 0.15,
              k > 0 || q.sus ? 0.6 : 0.75,
            );
            const yy = y ?? this.ground(x, z);
            add(
              `${id}|${q.x.toFixed(1)}|${q.z.toFixed(1)}|${i}`,
              'macon',
              x,
              yy,
              z,
              q.a + PI + (i ? 0.15 : -0.15),
              i === 0 ? 'pose' : compte % 4 === 1 ? 'guide' : compte % 4 === 3 ? 'gache' : 'taille',
              {
                climb: k > 0 && foot ? [foot[0], foot[1], q.a + PI, q.y0] : null,
                tele: !foot,
                plat: 1,
              },
            );
          }
        }
      } else {
        const items = B.active(id);
        const craft = items[0]?.p.mat === 'craft';
        const sol = /-sol$/.test(id);
        const fond = /-fond$/.test(id);
        const vout = /-vout|-vbas/.test(id);
        const st = max(1, items.length / max(1, crew / 2));
        for (let u = 0; u < items.length && compte < crew; u += st) {
          const it = items[floor(u)];
          const point = B.front(it);
          if (!point) {
            continue;
          }

          const k = `${id}|${it.i}`;
          if (vout) {
            const hi = point.y > 12;
            const y = hi ? dims.yS - 0.22 : /U/.test(it.p.key) ? dims.yT + 0.05 : 0;
            const cx = hi ? it.p.x : lerp(point.x, it.p.x, 0.5);
            const cz = hi ? it.p.z : point.z * 0.96;
            const distance = hypot(point.x - cx, point.z - cz) || 1;
            const m = min(distance * 0.55, 2.6);
            const x = cx + ((point.x - cx) / distance) * m;
            const z = cz + ((point.z - cz) / distance) * m;
            const angle = atan2(point.x - x, point.z - z);
            for (let i = 0; i < 2 && compte < crew; i++, compte++) {
              add(
                k + i,
                'macon',
                x + cos(angle) * (i ? 0.8 : -0.8),
                y,
                z - sin(angle) * (i ? 0.8 : -0.8),
                angle,
                i ? 'guide' : 'pose',
                { tele: hi },
              );
            }
          } else if (craft) {
            for (let i = 0; i < 2 && compte < crew; i++, compte++) {
              add(
                k + i,
                'charpentier',
                point.x + (i ? 0.9 : -0.7),
                point.y + 0.12,
                point.z + (i ? 0.25 : -0.2),
                i ? PI * 0.5 : -PI * 0.5,
                'cheville',
                { tele: 1 },
              );
            }
          } else if (fond) {
            for (let i = 0; i < 2 && compte < crew; i++, compte++) {
              const sens = i ? 1 : -1;
              const x = point.x + sens * 0.8;
              const z = point.z + 0.15 * sens;
              add(
                k + i,
                i ? 'manoeuvre' : 'macon',
                x,
                min(point.y + 0.05, GND),
                z,
                sens > 0 ? -PI / 2 : PI / 2,
                i ? 'gache' : 'pose',
                { tele: 1 },
              );
            }
          } else if (sol) {
            for (let i = 0; i < 2 && compte < crew; i++, compte++) {
              add(
                k + i,
                'macon',
                point.x + 0.5 + i * 0.9,
                0.0,
                point.z + (i ? 0.8 : -0.6),
                -PI / 2,
                'cheville',
                {},
              );
            }
          } else {
            for (let i = 0; i < 2 && compte < crew; i++, compte++) {
              const x = point.x + (i ? 0.8 : -0.8);
              const z = point.z + (it.p.z > 0 ? 1.1 : -1.1);
              add(
                k + i,
                'macon',
                x,
                point.y > 3 ? point.y - 1 : this.ground(x, z),
                z,
                it.p.z > 0 ? PI : 0,
                i ? 'guide' : 'pose',
                { tele: point.y > 3 },
              );
            }
          }
        }
      }
    }

    // terrassiers
    for (const d of c.digs || []) {
      const zi = tr.zones[d.zone];
      const Lz = zi[0] - zi[1];
      const xf = zi[0] - Lz * d.dug;
      if (d.dug <= 0 || d.dug >= 1) {
        continue;
      }

      let compte = 0;
      const ZS =
        d.zone === 'tr'
          ? [-18.5, -12.5, -6.2, 6.2, 12.5, 18.5]
          : d.zone === 'fa'
            ? [-18.7, -12.5, -6.2, 6.2, 12.5, 18.7]
            : [-12.8, -6.2, 6.2, 12.8];
      for (let i = 0; i < 26 && compte < d.crew; i++) {
        const x = xf + 0.9 + (i % 3) * 2.3 + 0.7 * noise2(i, 3);
        const z = ZS[i % ZS.length] + 0.8 * noise2(i, 9);
        if (tr.dist(x, z) > -0.5) {
          continue;
        }

        add(
          `dig${d.zone}${i}`,
          'terrassier',
          x,
          GND,
          z,
          -PI / 2 + noise2(i, 5) * 0.7,
          i % 2 ? 'pelle' : 'pioche',
          { sink: 1 },
        );
        compte++;
      }

      for (let i = 0; i < min(5, d.crew / 2); i++) {
        const z = ZS[(i * 2 + 1) % ZS.length];
        const sens = z > 0 ? 1 : -1;
        add(`terre${d.zone}${i}`, 'manoeuvre', 0, 0, 0, 0, 'porte', {
          loop: [
            { x: xf + 5 + i, z },
            { x: xf + 4 - i * 1.5, z: sens * 20.6 },
          ],
          load: 'BASKET',
          direct: 1,
        });
      }
    }

    // engins
    Wk.cranes.forEach((crane, i) => {
      if (!crane.goal || crane.vis < 0.95) {
        return;
      }

      const cth = cos(crane.th);
      const sth = sin(crane.th);
      const pos = crane.pos;
      if (crane.wheel && crane.wc) {
        const sens = (crane.mv || 0) >= -0.01 ? 1 : -1;
        const angle = atan2(cth * sens, -sth * sens);
        const mv = abs(crane.mv || 0) > 0.05;
        for (let j = 0; j < 2; j++) {
          const o = j ? 0.26 : -0.26;
          add(
            `roue${i}${j}`,
            'manoeuvre',
            crane.wc[0] + sth * o,
            crane.wc[1],
            crane.wc[2] + cth * o,
            angle,
            mv ? 'roue' : 'repos',
            { snap: 1, tele: 1 },
          );
        }
      } else {
        for (let j = 0; j < 2; j++) {
          const sens = j ? 1 : -1;
          const lx = -1.05 - 0.5;
          const lz = sens * 0.68;
          add(
            `treuil${i}${j}`,
            'manoeuvre',
            pos.x + cth * lx + sth * lz,
            pos.y + 0.54,
            pos.z - sth * lx + cth * lz,
            atan2(cth, -sth),
            abs(crane.mv || 0) > 0.05 ? 'treuil' : 'repos',
            { snap: 1, tele: 1 },
          );
        }
      }

      const goal = crane.goal;
      const pick = goal.pick;
      add(
        `elingue${i}`,
        'manoeuvre',
        pick[0] + 0.75,
        pick[1],
        pick[2] + 0.2,
        -PI / 2,
        crane.ph <= 1 ? 'guide' : 'repos',
        { tele: pick[1] > 1 },
      );
      if (pos.y > 2) {
        add(
          `signal${i}`,
          'macon',
          pos.x + 1.9 * sth,
          pos.y + 0.54,
          pos.z + 1.9 * cth,
          crane.th + PI / 2,
          'montre',
          { tele: 1 },
        );
      }
    });
    // ateliers
    const Y = YARD;
    const staff = c.staff || {};
    const has = c.has;
    if (has.loge) {
      const nombre = min(12, staff.tailleurs ?? 8);
      for (let i = 0; i < nombre; i++) {
        const x = Y.loge.x - 7.2 + (i % 6) * 2.9;
        const z = Y.loge.z + (i < 6 ? -1.7 : 1.6);
        const sens = i < 6 ? 1 : -1;
        add(
          'taille' + i,
          'tailleur',
          x,
          GND,
          z + sens * 0.66,
          sens > 0 ? PI : 0,
          i % 5 === 4 ? 'table' : 'taille',
        );
      }

      if ((staff.sculpteurs ?? 1) > 0) {
        for (let i = 0; i < min(2, staff.sculpteurs ?? 1); i++) {
          add(
            'sculpte' + i,
            'sculpteur',
            Y.loge.x - 8.6 + i * 17.6,
            GND,
            Y.loge.z - 5.4,
            0.3 - i * 0.6,
            'taille',
          );
        }
      }
    }

    if (has.charpente) {
      const n = min(6, staff.charpentiers ?? 4);
      const charpente = Y.charpente;
      for (let i = 0; i < min(4, n); i++) {
        add(
          'hache' + i,
          'charpentier',
          charpente.x - 5.4 + (i % 2) * 7.6 + 0.4,
          GND,
          charpente.z - 1.7 + floor(i / 2) * 3.2 + (i < 2 ? -0.62 : 0.62),
          i < 2 ? 0 : PI,
          'equarrit',
        );
      }

      if (n > 2) {
        const angle = PI / 2 + 0.1;
        const sx = -39.5;
        const sz = 33;
        this.sawOn = 1;
        for (const [j, y, cl] of [[0, GND + 2.26, 'sciehaut'], [1, GND, 'sciebas']]) {
          add(
            'scie' + j,
            'charpentier',
            sx + cos(angle) * -0.04,
            y,
            sz - sin(angle) * -0.04,
            atan2(cos(angle), -sin(angle)),
            cl,
            { sync: 1, tele: !j },
          );
        }
      }
    } else {
      this.sawOn = 0;
    }

    if (!((staff.charpentiers ?? 4) > 2)) {
      this.sawOn = 0;
    }

    if (has.forge && (staff.forgerons ?? 1) > 0) {
      const forge = Y.forge;
      add('forge0', 'forgeron', forge.x - 0.28, GND, forge.z + 0.85, PI, 'forge');
      add('forge1', 'forgeron', forge.x + 1.9, GND, forge.z + 0.3, 1.1, 'repos');
    }

    if (has.verrerie && (staff.verriers ?? 1) > 0) {
      const verrerie = Y.verrerie;
      add('verre0', 'verrier', verrerie.x - 2.0, GND, verrerie.z + 1.62, PI, 'table');
      add('verre1', 'verrier', verrerie.x - 3.1, GND, verrerie.z - 0.52, 0, 'table');
      add('verre2', 'verrier', verrerie.x + 1.5, GND, verrerie.z - 1.5, 0, 'guide');
    }

    if (has.chaux) {
      add('chaux0', 'manoeuvre', 48.6, GND, 37.2, 0.6, 'pelle');
      if (!c.cold) {
        for (let i = 0; i < 2; i++) {
          add('mortier' + i, 'manoeuvre', 33.5 + i * 4.4, GND, 24.6 - 1.0, 0, 'gache');
        }
      }
    }

    if (has.traits) {
      add('trace0', 'clerc', -31, GND, 30.3, 0.4, 'parle');
    }

    if (!c.recit) {
      add(
        'maitre',
        'maitre',
        c.look ? c.look[0] : -3,
        GND,
        c.look ? c.look[1] : 24.6,
        PI,
        'montre',
        { tool: 'ROD' },
      );
    }

    if (!c.recit) {
      add(
        'clerc0',
        'clerc',
        (c.look ? c.look[0] : -3) + 1.3,
        GND,
        (c.look ? c.look[1] : 24.6) + 0.3,
        PI + 0.5,
        'repos',
        { tool: null },
      );
    }

    if (c.cold && !c.recit) {
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * TAU;
        add(
          'feu' + i,
          'manoeuvre',
          3.6 + sin(angle) * 1.25,
          GND,
          31.5 + cos(angle) * 1.25,
          angle + PI,
          'chauffe',
        );
      }
    }

    if (has.hotel) {
      for (let i = 0; i < 4; i++) {
        add(
          'repas' + i,
          i === 3 ? 'femme' : 'manoeuvre',
          3 + i * 2.6,
          GND,
          41.3 + (i % 2) * 0.4,
          i % 2 ? 0.5 : -0.4,
          i === 3 ? 'parle' : 'assis',
        );
      }
    }

    if (has.puits && !c.recit) {
      add('puits', 'femme', -20.5, GND, 31.4, PI, 'corde', { tool: null });
    }

    // porteurs
    const T = c.works
      .filter((work) => !/-ver$|-sol$/.test(work.id) || 1)
      .map((work) => this.target(work.id))
      .filter(Boolean);
    if (T.length && !c.still) {
      const nombre = min(14, staff.manoeuvres ?? 8);
      for (let i = 0; i < nombre; i++) {
        const t = T[i % T.length];
        const from = [[14, 24.9], [25, 24.9], [39, 26], [-15, 24.9], [44, 34], [33.5, 26.6]][i % 6];
        const b = { x: t.x + ((i % 5) - 2) * 1.1, z: t.z + (t.z > 0 ? 1 : -1) * (i % 3) * 0.5 };
        const kind =
          c.bois && i % 3 === 0 ? 'BEAM' : i % 4 === 0 ? 'SACK' : i % 4 === 1 ? 'BUCKET' : 'BASKET';
        if (i % 4 === 2 && !c.barrows) {
          add('duo' + i, 'manoeuvre', 0, 0, 0, 0, 'bayart', {
            loop: [{ x: from[0], z: from[1] }, b],
            duo: 1,
            load: 'bayart',
          });
        } else if (i % 4 === 2 || (c.barrows && i % 4 === 3)) {
          add('roule' + i, 'manoeuvre', 0, 0, 0, 0, 'brouette', {
            loop: [{ x: from[0], z: from[1] }, b],
            load: 'barrow',
          });
        } else {
          add('porte' + i, 'manoeuvre', 0, 0, 0, 0, kind === 'BUCKET' ? 'seau' : 'porte', {
            loop: [kind === 'BEAM' ? { x: -44 + i, z: 28.6 } : { x: from[0], z: from[1] }, b],
            load: kind,
          });
        }
      }
    }

    // fidèles et clergé dans la partie consacrée
    if (c.sacred) {
      const x0 = W + 3.7;
      for (let i = 0; i < 12; i++) {
        add(
          'fidele' + i,
          i % 3 === 0 ? 'femme' : i % 5 === 1 ? 'bourgeois' : 'manant',
          x0 + (i % 4) * 1.5,
          0.02,
          (i % 2 ? 1 : -1) * (1.1 + floor(i / 4) * 1.15),
          PI / 2,
          i % 4 === 2 ? 'repos' : 'prie',
          { tele: 1 },
        );
      }

      add('pretre', 'clerc', dims.xC - 3.4, 0.5, 0, PI / 2, 'benit', { tool: null, tele: 1 });
      for (let i = 0; i < 8; i++) {
        add(
          'chanoine' + i,
          'moine',
          W + M * (0.55 + (i % 4) * 0.42),
          0.24,
          (i < 4 ? -1 : 1) * 4.62,
          i < 4 ? 0 : PI,
          i % 3 ? 'repos' : 'procession',
          { still: 1, tool: null, tele: 1 },
        );
      }
    }

    return liste;
  }

  /** Où livrer les matériaux d'un ouvrage. */
  target(id) {
    const B = this.env.B;
    const L = B.active(id);
    if (!L.length) {
      return null;
    }

    let x = 0;
    let compte = 0;
    let zz = 0;
    for (const it of L) {
      x += it.p.x;
      zz += it.p.z;
      compte++;
    }

    x /= compte;
    const dims = this.D;
    const sud = 1;
    if (/^fa|cloches/.test(id)) {
      return { x: dims.xF - 6, z: 9 };
    }

    if (/^tr/.test(id)) {
      return { x: x + 5.5, z: 21.4 * sud };
    }

    return { x: clamp(x, dims.xF + 4, 40), z: 18.9 * sud };
  }

  // ── Affectation ────────────────────────────────────────────────────────────
  refresh(ctx, instant = false) {
    this.ctx = ctx;
    const want = this.posts(ctx).slice(0, round(190 * this.q));
    const keys = new Set(want.map((element) => element.k));
    for (const p of this.A) {
      if (p.key && !keys.has(p.key)) {
        if (!p.up && p.y > this.ground(p.x, p.z) + 0.7) {
          p.gone = 1;
        }

        this.by.delete(p.key);
        p.key = null;
        p.post = null;
        p.loop = null;
        p.idle = 0;
        if (p.mate) {
          p.mate.gone = 1;
          p.mate = null;
        }

        p.carry = null;
        hold(p);
      }
    }

    if (instant) {
      this.A = this.A.filter((element) => element.key || element.lead?.key);
    }

    for (const w of want) {
      let p = this.by.get(w.k);
      if (p) {
        const post = p.post;
        p.post = w;
        if (!w.loop && !p.path) {
          const distance = hypot(w.x - post.x, w.y - post.y, w.z - post.z);
          if (w.snap) {
            /* suit sa machine */
          } else if (distance > 3.2) {
            this.send(p, w, false);
          } else if (hypot(w.x - p.x, w.z - p.z) > 0.22 && abs(w.y - p.y) < 0.5 && !w.tele) {
            this.decale(p, w);
          }
        } else if (w.loop) {
          p.loop = w.loop;
        }

        continue;
      }

      let bd = 70;
      if (!instant && !w.tele) {
        for (const q of this.A) {
          if (!q.key && !q.gone && q.role === w.role) {
            const distance = hypot(q.x - w.x, q.z - w.z);
            if (distance < bd) {
              bd = distance;
              p = q;
            }
          }
        }
      }

      if (!p) {
        const point = instant || w.tele ? w : { x: YARD.hotel.x - 5 + this.r() * 8, y: GND, z: 41 };
        p = this.spawn(w.role, point.x, point.y, point.z, w.a || 0, instant ? 1 : 0);
        if (w.loop && instant) {
          const t = this.r();
          const A = w.loop[0];
          const C = w.loop[1];
          p.x = lerp(A.x, C.x, t);
          p.z = lerp(A.z, C.z, t);
          p.y = this.ground(p.x, p.z);
        }

        this.A.push(p);
      }

      p.key = w.k;
      p.post = w;
      p.gone = 0;
      p.ft = 1;
      this.by.set(w.k, p);
      hold(p);
      if (w.loop) {
        p.loop = w.loop;
        p.leg = instant && this.r() < 0.5 ? 1 : 0;
        this.leg(p);
      } else if (instant || w.tele) {
        this.place(p, w);
      } else {
        this.send(p, w);
      }
    }
  }

  place(p, w) {
    p.x = w.x;
    p.y = w.sink ? this.ground(w.x, w.z) : w.y;
    p.z = w.z;
    p.a = w.a;
    p.path = null;
    p.up = w.climb || null;
    this.pose(p, w);
  }

  pose(p, w) {
    p.clip = w.clip;
    p.rate = p.al;
    p.vm = 0;
    hold(p, w.tool ? PART[w.tool] : 0);
    p.still = w.still;
    if (w.sync) {
      p.rate = 1;
      p.t1 = this.saw || 0;
      p.c1 = p.c0 = p.clip;
      p.mix = 1;
    }
  }

  /** Son ouvrage s'est un peu déplacé : il y va à pied, sans quitter son plancher. */
  decale(p, w) {
    p.path = [{ x: w.x, z: w.z, y: w.sink ? undefined : w.y }];
    p.upNext = p.up;
    p.walk = 'marche';
    p.clip = 'repos';
    hold(p, w.tool ? PART[w.tool] : 0);
  }

  send(p, w) {
    const liste = [];
    if (p.up) {
      liste.push({ x: p.up[0], z: p.up[1], y: p.y });
      liste.push({ x: p.up[0], z: p.up[1], y: p.up[3] < 0 ? GND : p.up[3], climb: 1, a: p.up[2] });
    }

    const from = p.up ? { x: p.up[0], z: p.up[1] } : p;
    const foot = w.climb ? { x: w.climb[0], z: w.climb[1] } : w;
    for (const q of this.route(from, foot, p.jit)) {
      liste.push({ x: q[0], z: q[1] });
    }

    if (w.climb) {
      liste.push({ x: foot.x, z: foot.z });
      liste.push({ x: foot.x, z: foot.z, y: w.y, climb: 1, a: w.climb[2] });
      liste.push({ x: w.x, z: w.z, y: w.y });
    } else {
      liste.push({ x: w.x, z: w.z, y: w.plat ? w.y : undefined });
    }

    p.path = liste;
    p.upNext = w.climb || null;
    p.walk = 'marche';
    hold(p);
  }

  /** Étape suivante d'un va-et-vient de porteur. */
  leg(p) {
    const loop = p.loop;
    const point = loop[p.leg];
    const full = p.leg === 1;
    const post = p.post;
    p.up = null;
    const liste = post.direct ? [] : this.route(p, point, p.jit);
    p.path = liste.map((q) => ({ x: q[0], z: q[1] }));
    p.path.push({ x: point.x + p.jit, z: point.z + p.jit * 0.6 });
    p.wait = 0;
    p.full = full;
    if (post.duo) {
      p.carry = full ? 'bayart' : 'bayartV';
      p.walk = 'bayart';
      if (!p.mate) {
        const m = this.spawn(
          'manoeuvre',
          p.x - sin(p.a) * 1.96,
          p.y,
          p.z - cos(p.a) * 1.96,
          p.a,
          p.fade,
        );
        m.lead = p;
        p.mate = m;
        this.A.push(m);
      }
    } else if (post.load === 'barrow') {
      p.carry = 'barrow';
      p.walk = 'brouette';
    } else {
      p.carry = null;
      hold(p, full ? PART[post.load] : 0);
      p.walk = full ? (post.load === 'BUCKET' ? 'seau' : 'porte') : 'marche';
    }
  }

  // ── Mouvement ──────────────────────────────────────────────────────────────
  step(p, dt, k) {
    if (p.lead) {
      const lead = p.lead;
      if (p.gone || lead.gone || lead.mate !== p) {
        p.lead = null;
        p.key = null;
        p.gone = 1;
      } else {
        const dx = p.x - lead.x;
        const dz = p.z - lead.z;
        const distance = hypot(dx, dz) || 1;
        const q = 1.96;
        p.x = lead.x + (dx / distance) * q;
        p.z = lead.z + (dz / distance) * q;
        p.y = damp(p.y, this.ground(p.x, p.z), 8, dt);
        p.a = atan2(-dx, -dz);
        p.clip = lead.clip;
        p.rate = lead.rate;
        p.ft = 1;
        return;
      }
    }

    if (p.path) {
      const w = p.path[0];
      if (!w) {
        p.path = null;
        if (p.loop) {
          p.wait = 1.1 + this.r() * 0.8;
          p.clip =
            p.carry === 'bayart' || p.carry === 'bayartV'
              ? 'bayart'
              : p.carry === 'barrow'
                ? 'repos'
                : 'pose';
          if (!p.carry) {
            hold(p);
          }

          p.clip = p.carry ? 'repos' : 'gache';
        } else if (p.post) {
          p.up = p.upNext;
          p.a += 0;
          this.pose(p, p.post);
        }

        return;
      }

      if (w.climb) {
        p.clip = 'grimpe';
        p.a += dA(p.a, w.a) * min(1, dt * 9);
        const v = 1.05 * dt * k;
        p.x = damp(p.x, w.x, 6, dt);
        p.z = damp(p.z, w.z, 6, dt);
        p.y += clamp(w.y - p.y, -v, v);
        if (abs(w.y - p.y) < 0.02) {
          p.path.shift();
        }

        return;
      }

      const dx = w.x - p.x;
      const dz = w.z - p.z;
      const distance = hypot(dx, dz);
      const nombre = p.path.length;
      const clip = p.walk || 'marche';
      const angle = atan2(dx, dz);
      const t = distance > 0.02 ? dA(p.a, angle) : 0;
      let reste = distance;
      for (let i = 1; i < nombre && reste < 4; i++) {
        const point = p.path[i - 1];
        const b = p.path[i];
        if (b.climb) {
          break;
        }

        reste += hypot(b.x - point.x, b.z - point.z);
      }

      p.a += t * min(1, dt * 7);
      const m = marcheVers(
        p,
        reste,
        CLIPS[clip][2] * p.s * p.al * (abs(t) > 1.2 ? 0.45 : 1),
        clip,
        dt * k,
      );
      if (distance <= m + (nombre > 1 ? 0.06 : 0.004)) {
        p.x = w.x;
        p.z = w.z;
        p.path.shift();
      } else {
        p.x += (dx / distance) * m;
        p.z += (dz / distance) * m;
      }

      const gy = w.y ?? this.ground(p.x, p.z);
      p.y = abs(gy - p.y) > 2.2 ? gy : damp(p.y, gy, 9, dt);
      return;
    }

    if (p.wait > 0) {
      p.wait -= dt * k;
      if (p.wait <= 0 && p.loop) {
        p.leg = 1 - p.leg;
        this.leg(p);
      }

      return;
    }

    const post = p.post;
    if (post) {
      if (post.snap) {
        p.x = post.x;
        p.y = post.y;
        p.z = post.z;
        p.a += dA(p.a, post.a) * min(1, dt * 6);
        p.clip = post.clip;
        return;
      }

      const y = post.sink ? this.ground(p.x, p.z) : post.y;
      p.x = damp(p.x, post.x, 2, dt);
      p.z = damp(p.z, post.z, 2, dt);
      p.y = damp(p.y, y, 3, dt);
      if (pivote(p, dA(p.a, post.a), dt, 5) && !SOL.test(post.clip)) {
        p.clip = 'pietine';
        p.rate = 1;
        return;
      }

      if (p.clip !== post.clip) {
        this.pose(p, post);
      }

      return;
    }

    // sans ouvrage : il souffle un moment, puis rentre
    p.idle += dt * k;
    if (p.up) {
      p.path = [
        { x: p.up[0], z: p.up[1], y: p.y },
        { x: p.up[0], z: p.up[1], y: p.up[3] < 0 ? GND : p.up[3], climb: 1, a: p.up[2] },
      ];
      p.up = null;
      p.upNext = null;
      return;
    }

    p.clip = 'repos';
    if (p.idle > 5 + p.ph * 9) {
      p.gone = 1;
    }
  }

  update(dt, ctx, k = 1) {
    this.t += dt;
    if (this.t >= this.next || ctx.now) {
      this.refresh(ctx, !!ctx.now);
      this.next = this.t + 0.5;
    }

    const F = this.F;
    const pp = this.pp;
    const still = k <= 0 ? 0 : 1;
    const sd = dt * still;
    const K = max(0.6, k);
    for (const cle in pp) {
      pp[cle].begin();
    }

    F.begin();
    if (this.moi) {
      const q = this.moi(dt);
      if (q) {
        F.put(q);
      }
    }

    this.saw = ((this.saw || 0) + (sd * K) / CLIPS.sciehaut[0]) % 1;
    const night = ctx.night > 0.55;
    for (let i = this.A.length - 1; i >= 0; i--) {
      const p = this.A[i];
      if (sd) {
        this.step(p, sd, K);
      }

      const ft = p.gone ? 0 : p.ft;
      p.fade = clamp(p.fade + clamp(ft - p.fade, -sd * 2.2, sd * 2.2));
      if (p.gone && p.fade <= 0) {
        this.A.splice(i, 1);
        if (p.key) {
          this.by.delete(p.key);
        }

        continue;
      }

      this.vie?.(p, dt);
      F.animate(p, p.still ? 0 : sd * K);
      F.put(p);
      if (p.carry && p.fade > 0.5) {
        if (p.mate) {
          const mate = p.mate;
          const angle = atan2(p.x - mate.x, p.z - mate.z);
          pp[p.carry].put(
            (p.x + mate.x) / 2,
            (p.y + mate.y) / 2,
            (p.z + mate.z) / 2,
            angle - PI / 2,
            1.1,
          );
        } else if (p.carry === 'barrow') {
          pp.barrow.put(p.x + sin(p.a) * 1.22, p.y, p.z + cos(p.a) * 1.22, p.a - PI / 2, 1.1);
        }
      }
    }

    if (this.sawOn && !night) {
      const t = 0.5 + 0.5 * cos(this.saw * TAU);
      const angle = PI / 2 + 0.1;
      pp.saw.put(
        -39.5 + cos(angle) * 0.3,
        GND + lerp(1.05, 1.6, t) - 0.02,
        33 - sin(angle) * 0.3,
        angle,
        1.1,
      );
    }

    for (const p of this.town) {
      if (night) {
        p.fade = max(0, p.fade - dt * 0.6);
      } else {
        p.fade = min(1, p.fade + dt * 0.6);
      }

      if (p.fade <= 0) {
        continue;
      }

      if (!p.fix) {
        const c = CLIPS[p.walk];
        p.clip = p.walk;
        p.rate = p.al * min(K, 2);
        p.s0 += c[2] * p.s * p.rate * p.dir * sd;
        const L = p.road.T.L;
        if (p.s0 > L || p.s0 < 0) {
          p.dir *= -1;
          p.s0 = clamp(p.s0, 0.01, L - 0.01);
        }

        const q = along(p.road.T, p.s0);
        p.x = q.x - q.dz * p.lat;
        p.z = q.z + q.dx * p.lat;
        p.y = height(p.x, p.z);
        const angle = atan2(q.dx * p.dir, q.dz * p.dir);
        p.a += dA(p.a, angle) * min(1, dt * 4 + (p.init ? 0 : 1));
        p.init = 1;
      }

      this.vie?.(p, dt);
      F.animate(p, sd);
      F.put(p);
    }

    for (const p of this.clergy) {
      p.fade = 1;
      const c = CLIPS[p.walk];
      p.clip = p.walk;
      p.s0 += c[2] * p.s * sd;
      const q = along(this.cloister, p.s0);
      p.x = q.x - q.dz * p.lat;
      p.z = q.z + q.dx * p.lat;
      p.y = GND;
      p.a += dA(p.a, atan2(q.dx, q.dz)) * min(1, dt * 4 + (p.init ? 0 : 1));
      p.init = 1;
      F.animate(p, sd);
      F.put(p);
    }

    for (const p of this.perso) {
      p.tic(dt);
      const q = p.p;
      if (q.fade > 0) {
        F.animate(q, dt);
        F.put(q);
      }
    }

    this.haul(sd, ctx, K, night);
    if (this.cortege) {
      this.march(sd, K);
    }

    if (this.ronde) {
      this.danse(dt);
    }

    F.end();
    for (const cle in pp) {
      pp[cle].end();
    }
  }

  // ── Attelages ──────────────────────────────────────────────────────────────
  haul(dt, ctx, K, night) {
    const want = night ? 0 : clamp(ctx.carts ?? 3, 0, 8);
    while (this.carts.length < want) {
      const i = this.carts.length;
      const l = this.loops[i % 2];
      const alea = this.r;
      const liste = [0, 1].map(() =>
        Object.assign(beastLook('boeuf', alea), {
          fade: 0,
          ph: alea(),
          t1: alea(),
          clip: 'boeuf:marche',
          rate: 1,
        }),
      );
      const d = this.spawn('manant', 0, 0, 0, 0, 0);
      hold(d, PART.ROD);
      d.clip = 'toucheur';
      d.ft = 1;
      this.carts.push({
        l,
        s: l.su - 14 - (floor(i / 2) * l.T.L) / 3.4 + (i % 2) * 40,
        ox: liste,
        d,
        fade: 0,
        roll: alea() * 6,
        wait: 0,
        load: i % 4 === 3 ? 'cartFut' : l.load,
        full: true,
      });
    }

    let wi = 0;
    this.carts.forEach((cart, i) => {
      const on = i < want;
      cart.fade = clamp(cart.fade + (on ? dt : -dt) * 1.2);
      if (cart.fade <= 0) {
        return;
      }

      const T = cart.l.T;
      const v = 0.62 * 1.45 * min(K, 2.2);
      const pre = (((cart.s - cart.l.su) % T.L) + T.L) % T.L;
      let mv = v * dt;
      if (cart.wait > 0) {
        cart.wait -= dt * K;
        mv = 0;
        if (cart.wait <= 0) {
          cart.full = false;
        }
      } else if (cart.full && pre + mv >= T.L - 0.2 && pre > T.L * 0.5) {
        cart.wait = 9;
      }

      if (!cart.full && pre > T.L * 0.48 && pre < T.L * 0.52) {
        cart.full = true;
      }

      cart.s += mv;
      cart.roll += mv / 0.76;
      const point = along(T, cart.s);
      const b = along(T, cart.s + 3.5);
      const angle = atan2(b.x - point.x, b.z - point.z);
      const sx = cos(angle);
      const sz = -sin(angle);
      const y = point.y;
      const f = cart.fade > 0.5 ? 1.1 : 0;
      if (f) {
        this.pp.cart.put(point.x, y, point.z, angle - PI / 2, f);
        if (cart.full) {
          this.pp[cart.load].put(point.x, y, point.z, angle - PI / 2, f);
        }
      }

      for (const s of [-1, 1]) {
        const m = this.wheels[wi++];
        if (!m) {
          break;
        }

        m.visible = f > 0;
        this.roue(
          m,
          point.x + sx * s * 0.74,
          y + 0.76,
          point.z + sz * s * 0.74,
          angle - PI / 2,
          cart.roll,
        );
      }

      cart.ox.forEach((element, j) => {
        const sens = j ? 1 : -1;
        element.x = b.x + sx * sens * 0.43;
        element.z = b.z + sz * sens * 0.43;
        element.y = height(element.x, element.z);
        element.a = angle + dA(angle, atan2(b.dx, b.dz)) * 0.5;
        element.fade = cart.fade;
        element.clip = mv > 0 ? 'boeuf:marche' : 'boeuf:attente';
        element.rate = mv > 0 ? 1.45 : 1;
        this.F.animate(element, dt * min(K, 2.2));
        this.F.put(element);
      });
      const d = cart.d;
      d.x = b.x + sx * 1.45 + b.dx * 0.6;
      d.z = b.z + sz * 1.45 + b.dz * 0.6;
      d.y = height(d.x, d.z);
      d.a = angle;
      d.fade = cart.fade;
      d.clip = mv > 0 ? 'toucheur' : 'repos';
      d.rate = 1.25;
      this.F.animate(d, dt * min(K, 2));
      this.F.put(d);
    });
    for (; wi < this.wheels.length; wi++) {
      this.wheels[wi].visible = false;
    }
  }

  /** Place une roue : essieu, cap et angle déjà roulé. */
  roue(m, x, y, z, angle, roll) {
    const elements = m.matrixWorld.elements;
    const cosinus = cos(-roll);
    const sinus = sin(-roll);
    const cosinus2 = cos(angle);
    const sinus2 = sin(angle);
    elements[0] = cosinus2 * cosinus;
    elements[1] = sinus;
    elements[2] = -sinus2 * cosinus;
    elements[3] = 0;
    elements[4] = -cosinus2 * sinus;
    elements[5] = cosinus;
    elements[6] = sinus2 * sinus;
    elements[7] = 0;
    elements[8] = sinus2;
    elements[9] = 0;
    elements[10] = cosinus2;
    elements[11] = 0;
    elements[12] = x;
    elements[13] = y;
    elements[14] = z;
    elements[15] = 1;
    m.ws.center.set(x, y, z);
  }

  // ── Cortèges : pose de la première pierre, dédicace ────────────────────────
  procession(pts, { bishop = true, n: nombre = 16, lay = 10, speed = 1, char = 0 } = {}) {
    for (const m of this.jante) {
      m.visible = false;
    }

    const T = trail(pts, 1.2);
    const liste = [];
    const add = (role, tool, clip, back, lat) => {
      const p = this.spawn(role, 0, 0, 0, 0, 0);
      hold(p, ...(tool || []).map((t) => PART[t]));
      if (role === 'eveque') {
        p.mask |= 1 << PART.CROZIER;
      }

      p.walk = clip;
      p.back = back;
      p.lat = lat;
      liste.push(p);
    };

    add('clerc', ['STAFF'], 'procession', 0, 0);
    let b = 1.5;
    for (let i = 0; i < nombre; i++) {
      add(i % 3 ? 'moine' : 'clerc', ['CANDLE'], 'procession', b, i % 2 ? 0.62 : -0.62);
      if (i % 2) {
        b += 1.5;
      }
    }

    if (bishop) {
      b += 0.8;
      add('eveque', [], 'crosse', b, 0);
      for (const s of [-1, 1]) {
        add('clerc', null, 'flane', b + 0.9, s * 0.8);
      }

      b += 2.4;
    }

    if (char) {
      b += 1.2;
      for (let i = 0; i < 14; i++) {
        add(
          ['noble', 'femme', 'bourgeois', 'tailleur', 'manant', 'femme', 'noble', 'macon'][i % 8],
          [],
          'tire',
          b,
          i % 2 ? 0.52 : -0.52,
        );
        if (i % 2) {
          b += 1.22;
        }
      }

      b += 2.6;
      char = b;
      b += 4;
    }

    for (let i = 0; i < lay; i++) {
      add(
        i % 4 === 0 ? 'bourgeois' : i % 3 === 0 ? 'femme' : i % 5 === 1 ? 'maitre' : 'manant',
        [],
        'flane',
        b,
        ((i % 3) - 1) * 0.85 + this.r() * 0.2,
      );
      if (i % 3 === 2) {
        b += 1.35;
      }
    }

    this.cortege = { T, L: liste, s: 0, speed, len: b, char };
    return this.cortege;
  }

  // ── Fêtes : une carole autour du feu ───────────────────────────────────────
  /** Ronde de n danseurs qui se tiennent par la main ; les autres battent la mesure autour. */
  carole(x, z, nombre = 16) {
    const R = (nombre * 1.17) / TAU;
    const liste = [];
    const r = this.r;
    const W1 = [
      'femme', 'tailleur', 'femme', 'macon', 'femme', 'manant', 'bourgeois', 'femme', 'charpentier',
    ];
    for (let i = 0; i < nombre; i++) {
      const p = this.spawn(W1[i % W1.length], x, GND, z);
      hold(p);
      p.mask &= ~(1 << PART.ROD);
      p.th = (i / nombre) * TAU;
      p.rate = 1;
      p.t1 = p.ph = (i % 2) * 0.04;
      p.clip = 'carole';
      liste.push(p);
    }

    for (let i = 0; i < 26; i++) {
      const angle = (i / 26) * TAU + r() * 0.16;
      const q = R + 1.7 + r() * 1.1 + (i % 3) * 0.75;
      const p = this.spawn(
        i % 7 === 3
          ? 'enfant'
          : r.pick(['femme', 'manant', 'tailleur', 'macon', 'bourgeois', 'manoeuvre', 'moine']),
        x + cos(angle) * q,
        GND,
        z + sin(angle) * q,
      );
      hold(p);
      p.a = atan2(-cos(angle), -sin(angle)) + (r() - 0.5) * 0.5;
      p.fix = i % 3 ? 'frappe' : i % 2 ? 'parle' : 'repos';
      p.clip = p.fix;
      p.rate = p.fix === 'frappe' ? 1 : p.rate;
      p.ph = p.t1 = p.fix === 'frappe' ? r() * 0.05 : r();
      liste.push(p);
    }

    this.ronde = { x, z, R, L: liste, t: 0, out: 0 };
    return this.ronde;
  }

  danse(dt) {
    const ronde = this.ronde;
    ronde.t += dt;
    this.pp.bucher.put(
      ronde.x,
      GND,
      ronde.z,
      0,
      ronde.out && ronde.L.every((element) => element.fade < 0.5) ? 0 : 1.1,
    );
    for (const p of ronde.L) {
      p.fade = clamp(p.fade + (ronde.out ? -dt * 0.8 : dt * 0.9));
      if (p.fade <= 0) {
        continue;
      }

      if (p.th !== undefined) {
        p.th += (CLIPS.carole[2] / ronde.R) * dt;
        p.x = ronde.x + cos(p.th) * ronde.R;
        p.z = ronde.z + sin(p.th) * ronde.R;
        p.a = atan2(-cos(p.th), -sin(p.th));
      }

      this.F.animate(p, dt);
      this.F.put(p);
    }

    if (ronde.out && ronde.L.every((element) => element.fade <= 0)) {
      this.ronde = null;
    }
  }

  march(dt, K) {
    const cortege = this.cortege;
    const v = 0.5 * cortege.speed;
    cortege.s = min(cortege.T.L, cortege.s + v * dt * K);
    const end = cortege.s >= cortege.T.L - 0.01;
    for (const p of cortege.L) {
      const s = cortege.s - p.back;
      if (cortege.out) {
        p.fade = max(0, p.fade - dt);
      } else {
        p.fade = clamp(p.fade + (s > 0 ? dt : -dt) * 1.4);
      }

      if (p.fade <= 0) {
        continue;
      }

      const q = along(cortege.T, max(0, s));
      const x = q.x - q.dz * p.lat;
      const z = q.z + q.dx * p.lat;
      p.x = x;
      p.z = z;
      const hauteurSol = this.ground(x, z);
      p.y = p.init ? damp(p.y, hauteurSol, 8, dt) : hauteurSol;
      p.a += dA(p.a, atan2(q.dx, q.dz)) * min(1, dt * 4 + (p.init ? 0 : 1));
      p.init = 1;
      p.clip = p.walk;
      const st = end && p.walk !== 'crosse';
      if (end) {
        p.clip =
          p.role === 'eveque'
            ? 'benit'
            : p.walk === 'procession'
              ? 'procession'
              : p.ph < 0.5
                ? 'prie'
                : 'repos';
      }

      this.F.animate(
        p,
        end && p.walk === 'procession'
          ? 0
          : ((dt * v) / (CLIPS[p.walk][2] || 0.5) / p.s) * (end ? 1.4 : 1) * (st ? 1 : 1),
      );
      this.F.put(p);
    }

    if (cortege.char) {
      // le chariot de pierre, tiré à bras d'hommes
      const s = cortege.s - cortege.char;
      const on = s > 0 && !cortege.out;
      const point = along(cortege.T, max(0, s));
      const q = along(cortege.T, max(0, s) + 3);
      const angle = atan2(q.x - point.x, q.z - point.z);
      const sx = cos(angle);
      const sz = -sin(angle);
      const y = this.ground(point.x, point.z);
      const f = on ? 1.1 : 0;
      if (on) {
        this.pp.cart.put(point.x, y, point.z, angle - PI / 2, f);
        this.pp.cartPierre.put(point.x, y, point.z, angle - PI / 2, f);
        this.pp.trait.put(point.x, y, point.z, angle - PI / 2, f);
      }

      if (!end) {
        cortege.roll = (cortege.roll || 0) + (v * dt * K) / 0.76;
      }

      this.jante.forEach((element, i) => {
        element.visible = on;
        const sens = i ? 1 : -1;
        this.roue(
          element,
          point.x + sx * sens * 0.74,
          y + 0.76,
          point.z + sz * sens * 0.74,
          angle - PI / 2,
          cortege.roll || 0,
        );
      });
    }

    if (cortege.out && cortege.L.every((element) => element.fade <= 0)) {
      this.cortege = null;
      for (const m of this.jante) {
        m.visible = false;
      }
    }
  }
}
