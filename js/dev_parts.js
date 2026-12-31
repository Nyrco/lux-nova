// Essai : les éléments d'architecture, un par un.

import { Mason, frame, MAT } from './arch/builder.js';
import * as A from './arch/shapes.js';
export default async function ({ addStone, P }) {
  const M = 6.25;
  {
    const b = new Mason(1);
    A.base(b, 0, 0, 0.66, 0, 0.9, { t: 0, n: 24 });
    for (let i = 0; i < 9; i++) {
      b.drum(0, 0, 0.66, 0.9 + i * 0.5, 0.9 + (i + 1) * 0.5, {
        t: 1 + i,
        dt: 1,
        n: 24,
        parts: 3,
        shift: i & 1 ? 1 : 0,
      });
    }

    A.capital(b, 0, 0, 0.66, 5.4, 0.9, { t: 11, n: 24, leaves: 12, rows: 2 });
    const p = b.finish();
    console.log('pile', p.stones, p.tris, p.verts);
    window.pier = p;
    addStone(p, -M / 2, 0);
    addStone(p, M / 2, 0);
    addStone(p, 1.5 * M, 0);
  }

  {
    const b = new Mason(2);
    const ar = new A.Arch(0, 6.3, 6.3, 2.4, 1.445);
    b.wall({
      s0: -M / 2,
      s1: M / 2,
      y0: 6.3,
      y1: 10.8,
      d0: -0.65,
      d1: 0.65,
      ops: [ar.hole(0.55)],
      t0: 0,
      t1: 8,
    });
    A.archRing(b, ar, A.profArcade(1.3), { t0: 0, t1: 5, n: 9 });
    A.stringCourse(b, -M / 2, M / 2, 10.8, 0.65, { t0: 8, t1: 9 });
    const p = b.finish();
    console.log('arcade', p.stones, p.tris, p.verts);
    addStone(p, 0, 0);
    addStone(p, M, 0, 0, 2, 0, 0.7);
  }

  {
    const b = new Mason(3);
    const v = A.vault(b, {
      C: [
        { x: -M / 2 + 0.0, z: -0.6 },
        { x: M / 2, z: -0.6 },
        { x: M / 2, z: -5.4 },
        { x: -M / 2, z: -5.4 },
      ],
      key: { x: 0, z: -3, y: 10.2 },
      ys: 6.3,
      edges: [
        { h: 10.05, kind: null },
        { h: 9.8, kind: 'doubleau' },
        { h: 10.05, kind: null },
        { h: 9.8, kind: 'doubleau' },
      ],
    });
    const p = b.finish();
    console.log('voute', p.stones, p.tris, p.verts);
    addStone(p, 0, 0);
  }
}
