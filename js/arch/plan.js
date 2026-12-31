import { Mason, frame, MAT } from './builder.js';
import { dims, P, M, W, R2, GND, HEMI, facing, porteTr } from './cathedral.js';
import { F, TW, levels } from './west.js';
import { Roof } from './roof.js';
import { Floor } from './floor.js';
import { Decor, PORTES, programme } from './portails.js';
import { lerp, clamp } from '../core/util.js';
const { PI, cos, sin } = Math;

// Plan d'ensemble : où va chaque élément, dans quel ouvrage, et dans quel ordre à l'intérieur de
// l'ouvrage.
export function buildPlan(params = {}, art = { sujet: null }) {
  const D = dims(params);
  const list = [];
  let cur = null;
  let seq = [];
  const begin = (id) => {
    cur = id;
    seq = [];
  };

  /**
   * Ajoute un élément. w : rang dans l'ouvrage (les éléments de même rang avancent ensemble), d :
   * durée relative.
   */
  const put = (key, make, x, z, ang, w = 0, d = 1, options = {}) => {
    const p = { o: cur, key, make, x, z, ang, w, d, y: 0, ...options };
    list.push(p);
    seq.push(p);
    return p;
  };

  const end = () => {
    let t1 = 0;
    for (const p of seq) {
      t1 = Math.max(t1, p.w + p.d);
    }

    for (const p of seq) {
      p.a = p.w / t1;
      p.b = (p.w + p.d) / t1;
    }
  };

  const k18 = 2 * Math.tan(PI / 10);
  const Lh = D.hCh + 0.65 * k18;
  const Lc = D.hCh + 0.45 * k18; // les murs du rond-point se rejoignent sur l'arête extérieure
  const at = (ang, rayon, xc = D.xC) => ({
    x: xc + rayon * cos(ang),
    z: rayon * sin(ang),
    ang: facing(-cos(ang), -sin(ang)),
  }); // chevet, +z local vers le centre
  /**
   * On retient chacune de ses pierres : elle se pose à la main, une par une (js/recit/pierres.js).
   */
  const suivi = (action) => () => {
    const a = Mason.suivi;
    Mason.suivi = true;
    try {
      return action();
    } finally {
      Mason.suivi = a;
    }
  };

  const N = 0;
  const S = PI;
  const sides = [[-1, N], [1, S]];

  // Travées droites : i = numéro à partir de la croisée, xm = milieu
  const bays = {
    ch: Array.from({ length: D.choirD * 2 }, (_, i) => W + M * (i + 0.5)),
    n1: Array.from({ length: D.n1 }, (_, i) => -W - M * (i + 0.5)),
    n2: Array.from({ length: D.n2 }, (_, i) => D.xM - M * (i + 0.5)),
  };
  const lines = {
    ch: Array.from({ length: D.choirD * 2 }, (_, i) => W + M * (i + 1)),
    n1: Array.from({ length: D.n1 }, (_, i) => -W - M * (i + 1)),
    n2: Array.from({ length: D.n2 - 1 }, (_, i) => D.xM - M * (i + 1)),
  };
  const strongAt = (x) => Math.abs(((Math.abs(x) - W) / M) % 2) < 0.01; // piles fortes tous les deux entraxes

  for (const z of ['ch', 'n1', 'n2']) {
    const liste = bays[z];
    const L = lines[z];
    const ch = z === 'ch';
    const nombre = liste.length;
    const n5 = HEMI.bays;
    begin(z + '-fond');
    liste.forEach((x, i) =>
      sides.forEach(([s, a]) => {
        const k = ch ? nombre - 1 - i : i;
        put(
          'fondA',
          () => foundation(M + 0.02, 2.0, 0, 4.6, -0.02),
          x,
          s * W,
          a,
          2 + k * 0.8,
          1.4,
          { y: 0, base: -4.6, found: true },
        );
        put('fondB', () => foundation(M + 0.02, 2.6), x, s * R2, a, 1 + k * 0.8, 1.4, {
          found: true,
        });
      }),
    );
    L.forEach((x, i) =>
      sides.forEach(([s, a]) => {
        const k = ch ? nombre - 1 - i : i;
        put('fondC', () => foundation(1.9, 3.4, -1.3), x, s * (R2 + 1.6), a, 1.6 + k * 0.8, 1.2, {
          found: true,
        });
      }),
    );
    if (ch) {
      n5.forEach((a, i) => {
        const p = at(a, D.hR);
        const q = at(a, D.oR);
        const r = at(a, D.oR + 2.0);
        const k = Math.abs(i - 2);
        put(
          'fondH',
          () => foundation(D.hCh + 0.5, 2.0, 0, 4.6, -0.02),
          p.x,
          p.z,
          p.ang,
          0.8 + k * 0.4,
          1.4,
          { found: true },
        );
        if (!k) {
          return;
        } // la chapelle de la pointe a les siennes

        put('fondO', () => foundation(D.oCh + 0.6, 2.6), q.x, q.z, q.ang, 0.4 + k * 0.4, 1.4, {
          found: true,
        });
        put(
          'fondK',
          () => foundation(5.6, 3.6),
          r.x,
          r.z,
          r.ang,
          k > 1 ? 0.8 : 0,
          k > 1 ? 1.4 : 1.8,
          { found: true },
        );
      });
    }

    end();

    begin(z + '-murs'); // murs des bas-côtés, contreforts, chapelles, piles et grandes arcades
    if (ch) {
      n5.forEach((a, i) => {
        const q = at(a, D.oR);
        const k = Math.abs(i - 2);
        if (!k) {
          return;
        }

        put('ambWall', () => P.ambWall(D), q.x, q.z, q.ang, k > 1 ? 1 : 0, k > 1 ? 2.6 : 3.1);
        put('chapel', () => P.chapel(D), q.x, q.z, q.ang, 0.4 + k * 0.5, 3.2);
      });
      [...HEMI.piers, -PI / 2, PI / 2].forEach((a) => {
        const q = at(a, R2);
        put('buttress', () => P.buttress(D), q.x, q.z, q.ang, 0.5 + Math.abs(a) * 0.5, 2.6);
      });
    }

    liste.forEach((x, i) =>
      sides.forEach(([s, a]) => {
        const k = ch ? nombre - 1 - i : i;
        put('aisleWall', () => P.aisleWall(D), x, s * R2, a, 1 + k * 0.8, 2.2);
      }),
    );
    L.forEach((x, i) => {
      if (ch && i === L.length - 1) {
        return;
      }

      sides.forEach(([s, a]) => {
        const k = ch ? nombre - 1 - i : i;
        put('buttress', () => P.buttress(D), x, s * R2, a, 1.2 + k * 0.8, 2.2);
      });
    });
    if (ch) {
      HEMI.piers.forEach((pier, i) => {
        const q = at(pier, W);
        put('pier', () => P.pier(D), q.x, q.z, q.ang, 2.2 + Math.abs(i - 1.5) * 0.4, 1.4);
      });
    }

    L.forEach((x, i) =>
      sides.forEach(([s, a]) => {
        const k = ch ? nombre - 1 - i : i;
        put('pier', () => P.pier(D), x, s * W, a, 2.6 + k * 0.8, 1.4);
      }),
    );
    if (ch) {
      n5.forEach((a, i) => {
        const p = at(a, D.hR);
        put(
          'arcadeH',
          () => P.arcade(D, { L: Lh, a: 1.22, seed: 61 }),
          p.x,
          p.z,
          p.ang,
          4.2 + Math.abs(i - 2) * 0.4,
          1.4,
        );
      });
    }

    if (z === 'n2') {
      for (const s of [-1, 1]) {
        put(
          'pileT',
          () => P.fut(D, { pile: true }),
          D.xN,
          s * W,
          s < 0 ? 0 : PI,
          2.6 + (nombre - 1) * 0.8,
          1.4,
        );
      }
    }

    liste.forEach((x, i) =>
      sides.forEach(([s, a]) => {
        const k = ch ? nombre - 1 - i : i;
        put('arcade', () => P.arcade(D), x, s * W, a, 4.6 + k * 0.8, 1.4);
      }),
    );
    end();

    begin(z + '-vbas');
    if (ch) {
      n5.forEach((a, i) =>
        put('ambVault', () => P.ambVault(D), D.xC, 0, -a, Math.abs(i - 2) * 0.5, 1.5),
      );
    }

    liste.forEach((x, i) =>
      sides.forEach(([s, a]) => {
        const k = ch ? nombre - 1 - i : i;
        put('aisleVault', () => P.aisleVault(D), x, s * (W + M / 2), a, 1 + k * 0.7, 1.5);
        put('tribFloor', () => P.tribFloor(D), x, s * (W + M / 2), a, 2.6 + k * 0.7, 0.6);
      }),
    );
    if (ch) {
      n5.forEach((a, i) =>
        put('ambFloor', () => ambFloor(D), D.xC, 0, -a, 2 + Math.abs(i - 2) * 0.5, 0.6),
      );
    }

    end();

    begin(z + '-trib');
    if (ch) {
      n5.forEach((a, i) => {
        const p = at(a, D.hR);
        const q = at(a, D.oR);
        const k = Math.abs(i - 2) * 0.5;
        put(
          'tribuneH',
          () => P.tribune(D, { L: Lh, a: 1.12, seed: 62 }),
          p.x,
          p.z,
          p.ang,
          0.4 + k,
          1.8,
        );
        put(
          'tribWallH',
          () => P.tribWall(D, { L: D.oCh + 0.14, two: true, seed: 63 }),
          q.x,
          q.z,
          q.ang,
          k,
          1.8,
        );
        put('ambVaultU', () => P.ambVault(D, { upper: true }), D.xC, 0, -a, 2.4 + k, 1.4);
      });
    }

    liste.forEach((x, i) =>
      sides.forEach(([s, a]) => {
        const k = (ch ? nombre - 1 - i : i) * 0.7;
        put('tribune', () => P.tribune(D), x, s * W, a, 1 + k, 1.8);
        put('tribWall', () => P.tribWall(D), x, s * R2, a, 0.8 + k, 1.8);
        put(
          'aisleVaultU',
          () => P.aisleVault(D, { upper: true }),
          x,
          s * (W + M / 2),
          a,
          3 + k,
          1.4,
        );
      }),
    );
    end();

    begin(z + '-haut');
    if (ch) {
      n5.forEach((a, i) => {
        const p = at(a, D.hR);
        const k = Math.abs(i - 2) * 0.5;
        put('triH', () => P.triforium(D, { L: Lh, n: 2, seed: 64 }), p.x, p.z, p.ang, k, 1.3);
        put(
          'cleH',
          () => P.clerestory(D, { L: Lc, cx: k18 / 2, seed: 65 }),
          p.x,
          p.z,
          p.ang,
          1.4 + k,
          2.4,
        );
      });
    }

    if (ch) {
      HEMI.piers.forEach((pier, i) => {
        const q = at(pier, W * 0.995);
        put(
          'shaftW',
          () => P.shafts(D, { strong: false }),
          q.x,
          q.z,
          q.ang,
          0.2 + Math.abs(i - 1.5) * 0.5,
          3,
        );
      });
    }

    liste.forEach((x, i) =>
      sides.forEach(([s, a]) => {
        const k = (ch ? nombre - 1 - i : i) * 0.7;
        put('tri', () => P.triforium(D), x, s * W, a, 0.8 + k, 1.3);
        put('cle', () => P.clerestory(D), x, s * W, a, 2.2 + k, 2.4);
      }),
    );
    L.forEach((x, i) =>
      sides.forEach(([s, a]) => {
        const k = (ch ? nombre - 1 - i : i) * 0.7;
        const st = strongAt(x);
        put(st ? 'shaftS' : 'shaftW', () => P.shafts(D, { strong: st }), x, s * W, a, 1 + k, 3);
      }),
    );
    if (z === 'n2') {
      for (const s of [-1, 1]) {
        put(
          'shaftSi',
          () => P.shafts(D, { strong: true, out: false }),
          D.xN,
          s * W,
          s < 0 ? 0 : PI,
          1 + (nombre - 1) * 0.7,
          3,
        );
      }
    }

    end();

    begin(z + '-arcs');
    if (ch) {
      [...HEMI.piers, -PI / 2, PI / 2].forEach((a, i) => {
        const q = at(a, R2);
        const k = Math.abs(a) * 0.8;
        put('culee', () => P.culee(D), q.x, q.z, q.ang, k, 1.6);
        put('flyer', () => P.flyer(D), q.x, q.z, q.ang, 1.5 + k, 1.6);
      });
    }

    L.forEach((x, i) => {
      if (ch && i === L.length - 1) {
        return;
      }

      sides.forEach(([s, a]) => {
        const k = (ch ? nombre - 1 - i : i) * 0.6 + 1;
        put('culee', () => P.culee(D), x, s * R2, a, k, 1.6);
        put('flyer', () => P.flyer(D), x, s * R2, a, 1.5 + k, 1.6);
      });
    });
    end();

    begin(z + '-vout');
    const nd = nombre / 2;
    if (ch) {
      put('hemiV', () => P.hemiVault(D), D.xC, 0, 0, 0, 2);
    }

    for (let i = 0; i < nd; i++) {
      const xm = ch
        ? W + M * (2 * i + 1)
        : z === 'n1'
          ? -W - M * (2 * i + 1)
          : D.xM - M * (2 * i + 1);
      put(
        'highV',
        () => P.highVault(D),
        xm,
        0,
        ch ? 0 : PI,
        ch ? 1.6 + (nd - 1 - i) * 1.6 : i * 1.6,
        2,
      );
    }

    end();

    begin(z + '-char');
    const cr = { mat: 'craft' };
    if (ch) {
      put('apseFrame', () => Roof.apseFrame(D), D.xC, 0, 0, 0, 2, cr);
      put('apseLead', () => Roof.apseLead(D), D.xC, 0, 0, 3.4, 2, cr);
      n5.forEach((a, i) => {
        const k = Math.abs(i - 2) * 0.3;
        put('ambFrame', () => Roof.ambFrame(D), D.xC, 0, -a, k, 1, cr);
        put('ambLead', () => Roof.ambLead(D), D.xC, 0, -a, 1.2 + k, 1.2, cr);
      });
    }

    const xa = ch ? W : z === 'n1' ? D.xM : D.xN;
    const xb = ch ? D.xC : z === 'n1' ? -W : D.xM;
    const dr = -1;
    put(
      z + 'RoofF',
      () => Roof.frame(D, xa, xb, { dir: dr, seed: 401 }),
      0,
      0,
      0,
      ch ? 1 : 0,
      3,
      cr,
    );
    put(
      z + 'RoofL',
      () => Roof.lead(D, xa, xb, { dir: dr, seed: 405 }),
      0,
      0,
      0,
      ch ? 4 : 2.6,
      2.6,
      cr,
    );
    liste.forEach((x, i) =>
      sides.forEach(([s, a]) => {
        const k = (ch ? nombre - 1 - i : i) * 0.4;
        put('tribFrame', () => Roof.tribFrame(D), x, s * (W + M / 2), a, 0.6 + k, 1, cr);
        put('tribLead', () => Roof.tribLead(D), x, s * (W + M / 2), a, 1.8 + k, 1.2, cr);
      }),
    );
    end();

    begin(z + '-sol');
    const fl = { flat: true };
    if (ch) {
      put('solAmb', () => Floor.ambulatory(D), D.xC, 0, 0, 0, 2, fl);
      put('autel', () => Floor.altar(D), D.xC - 1.6, 0, 0, 2, 1);
      put('autelOr', () => Floor.altarGold(), D.xC - 1.6, 0, 0, 3, 0.6, cr);
      for (const s of [-1, 1]) {
        put(
          'stalles',
          () => Floor.stalls(11),
          W + M * 1.1,
          s * (W - 1.35),
          s > 0 ? 0 : PI,
          2.4,
          1,
          cr,
        );
      }

      n5.forEach((a, i) => {
        const q = at(a, D.oR);
        const k = Math.abs(i - 2);
        const g = ['vierge', 'chasse', 'croix'][k];
        if (!k) {
          return;
        }

        put('autelC', () => Floor.chapelAltar(), q.x, q.z, q.ang, 2 + k * 0.2, 0.7);
        put('parure_' + g, () => Floor.chapelOr(g), q.x, q.z, q.ang, 3 + k * 0.1, 0.4, cr);
      });
    }

    const x0 = ch ? W : z === 'n1' ? D.xM : D.xN;
    const x1 = ch ? D.xC : z === 'n1' ? -W : D.xM;
    put(
      z + 'Sol',
      () => Floor.slabs(x0, x1, -R2 + 0.6, R2 - 0.6, { seed: 520 + nombre }),
      0,
      0,
      0,
      ch ? 0.8 : 0,
      2,
      fl,
    );
    end();
  }

  // ── La chapelle de la pointe ───────────────────────────────────────────────
  // Le premier bâtiment du chantier : la chapelle d'axe, à l'est. Elle se bâtit seule, avant tout
  // le reste, et le chœur viendra s'y appuyer.
  {
    const q = at(0, D.oR);
    const r = at(0, D.oR + 1.9);
    begin('cx-fond');
    put('fondXO', () => foundation(D.oCh + 0.1, 1.7, 0, CX.prof + 0.9), q.x, q.z, q.ang, 0, 1.4, {
      enfoui: true,
    });
    put('fondXK', () => foundation(6.2, 3.7, 0, CX.prof + 0.9), r.x, r.z, r.ang, 0.4, 1.6, {
      enfoui: true,
    });
    end();
    begin('cx-murs');
    put(
      'ambWallX',
      suivi(() => P.ambWall(D, { gros: true })),
      q.x,
      q.z,
      q.ang,
      0,
      2.6,
      { sc: 'ambWallG' },
    );
    put(
      'chapelX',
      suivi(() => P.chapel(D, { gros: true })),
      q.x,
      q.z,
      q.ang,
      0.2,
      3.2,
      { sc: 'chapel' },
    );
    end();
    begin('cx-sol');
    put('autelC', () => Floor.chapelAltar(), q.x, q.z, q.ang, 0, 0.7);
    put('parure_vierge', () => Floor.chapelOr('vierge'), q.x, q.z, q.ang, 0.8, 0.4, {
      mat: 'craft',
    });
    put('vierge', () => Floor.vierge(), q.x, q.z, q.ang, 1, 0.2);
    end();
  }

  // ── Transept ───────────────────────────────────────────────────────────────
  const arms = [[-1, 0], [1, PI]];
  const ew = [[-1, PI / 2], [1, -PI / 2]];
  begin('tr-fond');
  for (const [sx] of ew) {
    for (const [sz] of arms) {
      put('fondX', () => foundation(3.4, 3.4), sx * W, sz * W, 0, 0, 1.4, { found: true });
    }
  }

  for (const [sz, a] of arms) {
    for (const [sx, e] of ew) {
      put(
        'fondA',
        () => foundation(M + 0.02, 2.0, 0, 4.6, -0.02),
        sx * W,
        sz * (W + M / 2),
        e,
        0.8,
        1.4,
        { found: true },
      );
      put('fondB', () => foundation(M + 0.02, 2.6), sx * W, sz * (W + M * 1.5), e, 1.2, 1.4, {
        found: true,
      });
      put('fondX', () => foundation(3.4, 3.4), sx * (W + 0.3), sz * (D.zT + 0.2), 0, 1.8, 1.4, {
        found: true,
      });
    }

    put('fondT', () => foundation(13, 3.0), 0, sz * D.zT, a, 1.8, 1.4, { found: true });
  }

  end();
  begin('tr-murs');
  for (const [sx, e] of ew) {
    for (const [sz, a] of arms) {
      put('xPier', () => P.xPier(D), sx * W, sz * W, 0, 0, 4);
      put('arcade', () => P.arcade(D), sx * W, sz * (W + M / 2), e, 2, 1.4);
      put('transWall', () => P.transWall(D), sx * W, sz * (W + M * 1.5), e, 0.6, 3);
      put('pier', () => P.pier(D), sx * W, sz * R2, e, 0.4, 1.6);
      put('turret', () => P.turret(D), sx * (W + 0.75), sz * (D.zT + 0.55), 0, 0.6, 6.4);
      put('futSi', () => P.fut(D), sx * W, sz * (D.zT - 0.55), e, 2.4, 3);
    }
  }

  for (const [sz, a] of arms) {
    put('transEnd', () => P.transEnd(D), 0, sz * D.zT, a, 1, 6);
    put(
      'tympT',
      () => Decor.tympan({ ...PORTES.transept, ...porteTr(D) }, 'agneau'),
      0,
      sz * D.zT,
      a,
      4.4,
      1.2,
      { prox: 0.5 },
    );
    put(
      'vantT',
      () => Decor.vantaux({ ...PORTES.transept, ...porteTr(D) }, { ouvert: [0, 1.35] }),
      0,
      sz * D.zT,
      a,
      6.4,
      0.6,
      { mat: 'craft', prox: 0.6 },
    );
  }

  end();
  begin('tr-haut');
  for (const [sx, e] of ew) {
    for (const [sz, a] of arms) {
      const z1 = sz * (W + M / 2);
      const z2 = sz * (W + M * 1.5);
      put('tribune', () => P.tribune(D), sx * W, z1, e, 0, 1.6);
      put('tri', () => P.triforium(D), sx * W, z1, e, 1.4, 1.2);
      put('tri', () => P.triforium(D), sx * W, z2, e, 1.2, 1.2);
      put('cle', () => P.clerestory(D), sx * W, z1, e, 2.6, 2);
      put('cle', () => P.clerestory(D), sx * W, z2, e, 2.4, 2);
      put('shaftW', () => P.shafts(D, { strong: false }), sx * W, sz * R2, e, 1, 3);
      put(
        'shaftSi',
        () => P.shafts(D, { strong: true, out: false }),
        sx * W,
        sz * (D.zT - 0.55),
        e,
        1,
        3,
      );
    }
  }

  for (const [sz, a] of arms) {
    put('xArch', () => P.xArch(D), 0, sz * W, a, 3, 1.8);
    put('gable', () => P.gable(D), 0, sz * D.zT, a, 4.4, 1.6);
  }

  for (const [sx, e] of ew) {
    put('xArch', () => P.xArch(D), sx * W, 0, e, 3.4, 1.8);
  }

  end();
  begin('tr-vout');
  put('quadV', () => P.quadVault(D), 0, 0, 0, 2, 2);
  for (const [sz] of arms) {
    put('highVT', () => P.highVault(D), 0, sz * (W + M), sz > 0 ? -PI / 2 : PI / 2, 0, 2.2);
  }

  end();
  const cr = { mat: 'craft' };
  const fl = { flat: true };
  begin('tr-char');
  put(
    'trRoofF',
    () => Roof.frame(D, -D.zT + 0.45, D.zT - 0.45, { seed: 441 }),
    0,
    0,
    PI / 2,
    0,
    3,
    cr,
  );
  put('xRoofF', () => Roof.frame(D, -W, W, { seed: 443, dir: -1 }), 0, 0, 0, 1, 2, cr);
  put(
    'trRoofL',
    () => Roof.lead(D, -D.zT + 0.45, D.zT - 0.45, { seed: 445 }),
    0,
    0,
    PI / 2,
    2.6,
    2.6,
    cr,
  );
  put('xRoofL', () => Roof.lead(D, -W, W, { seed: 447, dir: -1 }), 0, 0, 0, 3, 2, cr);
  end();
  begin('tr-sol');
  put('trSol', () => Floor.slabs(-W, W, -D.zT + 0.8, D.zT - 0.8, { seed: 530 }), 0, 0, 0, 0, 2, fl);
  for (const [sz, a] of arms) {
    put('marchesT', () => Floor.steps(7.4, 5, GND), 0, sz * (D.zT + 1.5), a, 1, 1);
  }

  put('couronne', () => Floor.corona({ y: 7.5, top: D.H - 0.5 }), 0, 0, 0, 2, 0.5, {
    ...cr,
    noShadow: true,
  });
  end();
  begin('fleche');
  put('flecheF', () => Roof.fleche(D), 0, 0, 0, 0, 3, cr);
  put('flecheL', () => Roof.flecheLead(D), 0, 0, 0, 2.6, 3, cr);
  end();

  // ── Massif occidental ──────────────────────────────────────────────────────
  const xm = D.xN - M;
  const zt = W + M;
  const xf = D.xF;
  const WW = -PI / 2;
  const wA = facing(1, 0); // façade ouest : +z local vers l'est
  begin('fa-fond');
  for (const z of [-zt, 0, zt]) {
    put('fondW', () => foundation(TW + 0.1, 5.4, -0.8), xf, z, wA, 0, 1.6, { found: true });
  }

  for (const s of [-1, 1]) {
    put('fondW2', () => foundation(TW + 2, 3.4), xm, s * (zt + M), s < 0 ? 0 : PI, 0.8, 1.6, {
      found: true,
    });
    put('fondW2', () => foundation(TW + 2, 3.4), xm, s * W, s < 0 ? 0 : PI, 1.2, 1.6, {
      found: true,
    });
    put('fondW3', () => foundation(TW, 3.0), D.xN, s * zt, facing(-1, 0), 1.6, 1.4, {
      found: true,
    });
  }

  end();
  begin('fa-port'); // une même élévation d'ouest porte les trois portails
  put('front0', () => F.front0(D), xf, 0, wA, 0.4, 4);
  for (const s of [-1, 1]) {
    put('front0s', () => F.front0(D, { side: true }), xf, s * zt, wA, 0.8, 4);
  }

  for (const z of [-zt - M - 0.3, -W, W, zt + M + 0.3]) {
    put('frontButt', () => F.frontButt(D), xf, z, wA, 0, 9);
  }

  for (const s of [-1, 1]) {
    const a = s < 0 ? 0 : PI;
    put('towerSide', () => F.towerSide(D), xm, s * (zt + M), a, 0.6, 9);
    put('towerInner', () => F.towerInner(D), xm, s * W, a, 1, 9);
    put(
      'towerBack' + s,
      () => F.towerSide(D, { back: true, dec: (-s * M) / 2 }),
      D.xN,
      s * zt,
      facing(-1, 0),
      1,
      9,
    );
    put('futT', () => P.fut(D), xf + 1.0, s * W, a, 0.8, 5);
    put('frontButt', () => F.frontButt(D), D.xN - 0.6, s * (zt + M), a, 0.6, 9);
    put('frontButt', () => F.frontButt(D), xf + 0.6, s * (zt + M), a, 0.6, 9);
  }

  for (const z of [-zt, 0, zt]) {
    put('gal', () => F.gallery(D), xf, z, wA, 4.6, 1.6);
  }

  {
    const centre = PORTES.centre;
    const cote = PORTES.cote;
    const pr = () => programme(art.sujet);
    const cr = { mat: 'craft', prox: 0.6 };
    const sc = { prox: 0.5, loin: 1 };
    put('statC', () => Decor.statues(centre), xf, 0, wA, 5, 3.4, sc);
    put('statN', () => Decor.statues(cote, { axe: -1 }), xf, -zt, wA, 5.6, 3, sc);
    put('statS', () => Decor.statues(cote, { axe: 1 }), xf, zt, wA, 5.8, 3, sc);
    put('tympC', () => Decor.tympan(centre, pr().centre), xf, 0, wA, 5.6, 2.6, sc);
    put('tympN', () => Decor.tympan(cote, pr().nord), xf, -zt, wA, 6, 2.4, sc);
    put('tympS', () => Decor.tympan(cote, pr().sud), xf, zt, wA, 6.2, 2.4, sc);
    put('vantC', () => Decor.vantaux(centre, { ouvert: [1.4, 1.44] }), xf, 0, wA, 9, 1, cr);
    for (const s of [-1, 1]) {
      put('vantL', () => Decor.vantaux(cote), xf, s * zt, wA, 9, 1, cr);
    }
  }

  end();
  begin('fa-rose'); // loin : sans ses moulures, la rose laisserait voir le ciel tout autour du verre
  put('roseWall', () => F.roseWall(D), xf, 0, wA, 0, 3, { loin: 1 });
  for (const s of [-1, 1]) {
    put('lancWall', () => F.lancWall(D), xf, s * zt, wA, 0.2, 3);
  }

  for (const z of [-zt, 0, zt]) {
    put(z ? 'openGalT' : 'openGal', () => F.openGallery(D, { solid: !!z }), xf, z, wA, 3, 1.6);
  }

  for (const s of [-1, 1]) {
    put(
      'openGalS',
      () => F.openGallery(D, { seed: 296, solid: true }),
      xm,
      s * (zt + M),
      s < 0 ? 0 : PI,
      3.2,
      1.6,
    );
    put(
      'openGalS',
      () => F.openGallery(D, { seed: 296, solid: true }),
      D.xN,
      s * zt,
      facing(-1, 0),
      3.4,
      1.6,
    );
    put(
      'openGalS',
      () => F.openGallery(D, { seed: 296, solid: true }),
      xm,
      s * W,
      s < 0 ? PI : 0,
      3.6,
      1.6,
    );
  }

  for (const s of [-1, 1]) {
    put('galCoins', () => F.galCoins(D), xm, s * zt, 0, 3.1, 1.6);
  }

  put('gableW', () => P.gable(D, { seed: 152 }), D.xF + 2.4, 0, wA, 2, 2);
  put(
    'faRoofF',
    () => Roof.frame(D, D.xF + 2.55, D.xN, { dir: -1, seed: 407 }),
    0,
    0,
    0,
    2.6,
    1.4,
    cr,
  );
  put(
    'faRoofL',
    () => Roof.lead(D, D.xF + 2.55, D.xN, { dir: -1, seed: 409 }),
    0,
    0,
    0,
    3.6,
    1.2,
    cr,
  );
  put('highVW', () => P.highVault(D, { mur: true }), xm, 0, PI, 2, 2.4);
  for (const s of [-1, 1]) {
    put(
      'shaftWi',
      () => P.shafts(D, { strong: false, out: false, culot: true, y0: D.yT + 0.14 }),
      xm,
      s * W,
      s < 0 ? 0 : PI,
      0,
      2,
    );
  }

  for (const s of [-1, 1]) {
    put(
      'shaftSi',
      () => P.shafts(D, { strong: true, out: false }),
      D.xF + 1.0,
      s * W,
      s < 0 ? 0 : PI,
      0,
      2,
    );
  }

  {
    const v = levels(D);
    for (const s of [-1, 1]) {
      put('towVault', () => F.towerVault(D), xm, s * zt, 0, 0, 2.2);
      put(
        'towPlan',
        () => Roof.planchers(D, { ys: [D.yT + 0.06, v.g2, v.r1 + 0.06] }),
        xm,
        s * zt,
        0,
        1.6,
        2,
        cr,
      );
    }
  }

  end();
  for (const [id, s] of [['fa-tourN', -1], ['fa-tourS', 1]]) {
    begin(id);
    put('belfry', () => F.belfry(D), xm, s * zt, 0, 0, 3);
    put(
      'towPlanB',
      () => Roof.planchers(D, { ys: [levels(D).g3 + 1.2], w: 5.4, seed: 447 }),
      xm,
      s * zt,
      0,
      0.3,
      0.6,
      cr,
    );
    put('towerCap', () => Roof.towerCap(D), xm, s * zt, 0, 2.9, 0.5, cr);
    end();
  }

  begin('cloches');
  put('beffroi', () => Roof.bells(D), xm, -zt, 0, 0, 3, cr);
  put('beffroi2', () => Roof.bells(D, { k: 1.12, seed: 433 }), xm, zt, 0, 1, 3, cr);
  end();
  begin('fa-sol');
  put('marchesO', () => Floor.steps(34, 5, GND), xf - 2.3, 0, wA, 1, 1.4);
  for (const z of [-zt, 0, zt]) {
    put(
      'solW',
      () => Floor.slabs(-TW / 2, TW / 2, -TW / 2, TW / 2, { seed: 540 }),
      xm,
      z,
      0,
      0,
      2,
      fl,
    );
    put(
      'seuilO',
      () => Floor.slabs(-0.56, 0.56, -1.98, 1.98, { seed: 543 }),
      xf - 0.54,
      z,
      0,
      0,
      1,
      fl,
    );
  }

  end();
  begin('fa-flecN');
  put('spire', () => F.spire(D), xm, -zt, 0, 0, 3);
  end();
  begin('fa-flecS');
  put('spire', () => F.spire(D), xm, zt, 0, 0, 3);
  end();
  return { D, pieces: list, bays, lines, art };
}

/** La fosse de la chapelle de la pointe : profondeur, en mètres. Le gravier y affleure. */
export const CX = { prof: 1.08 };
/** Semelle de fondation : gros libages sur hérisson, jusqu'à 4,6 m sous le sol. */
export function foundation(L, T, off = 0, depth = 4.6, top = GND - 0.1) {
  const macon = new Mason((201 + L * 7) | 0);
  const y0 = GND - depth + 0.9;
  const nombre = 3;
  for (let i = 0; i < nombre; i++) {
    const a = lerp(y0, top, i / nombre);
    const c = lerp(y0, top, (i + 1) / nombre);
    const t = T / 2 + (nombre - 1 - i) * 0.28;
    macon.wall({
      s0: -L / 2,
      s1: L / 2,
      y0: a,
      y1: c,
      d0: -t + off,
      d1: t + off,
      t0: i * 3,
      t1: i * 3 + 3,
      ch: 0.5,
      sl: 1.15,
      mat: MAT.FOUND,
      cs: 200 + i,
      leaf: 0.5,
      left: 0,
      right: 0,
      top: 0,
    });
  }

  return macon;
}

function ambFloor(D) {
  const macon = new Mason(66);
  const a = PI / 10;
  const y = D.yT;
  const m = 6;
  const q = 8;
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < q; j++) {
      macon.stone(i * q + j, MAT.PAVE);
      const rayon0 = lerp(W + 0.5, R2 - 0.5, i / m);
      const rayon1 = lerp(W + 0.5, R2 - 0.5, (i + 1) / m);
      const t0 = lerp(-a, a, j / q);
      const t1 = lerp(-a, a, (j + 1) / q);
      macon.quad(
        rayon0 * cos(t1),
        y,
        rayon0 * sin(t1),
        rayon1 * cos(t1),
        y,
        rayon1 * sin(t1),
        rayon1 * cos(t0),
        y,
        rayon1 * sin(t0),
        rayon0 * cos(t0),
        y,
        rayon0 * sin(t0),
        0,
        1,
        0,
        0,
      );
    }
  }

  return macon;
}
