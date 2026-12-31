// Essai : les statues.

import { Mason, frame } from './arch/builder.js';
import { figure, assise, menue, pose, statueColonne } from './arch/statuaire.js';
import { Decor, PORTES } from './arch/portails.js';
import { F } from './arch/west.js';
import { dims } from './arch/cathedral.js';
import { craftMaterial } from './gfx/materials.js';
export default async ({ addStone, P, S }) => {
  const q = new URLSearchParams(location.search);
  const l = q.get('l') || 'roi,reine,prophete,apotre,christ,eveque,vierge,ange';
  S.uPaint.value = +(q.get('peint') || 0);
  if (l[0] === 'P') {
    // portail complet : P:centre:majeste
    const [, k, sujet] = l.split(':');
    const D = dims({});
    const C = PORTES[k];
    const parts = [
      [k === 'centre' ? F.front0(D) : F.front0(D, { side: true })],
      [Decor.statues(C, { axe: k === 'centre' ? 0 : 1 })],
      [Decor.tympan(C, sujet)],
      [Decor.vantaux(C), 1],
    ];
    let n = [0, 0, 0];
    for (const [b, craft] of parts) {
      const p = b.finish();
      const m = addStone(p, 0, 0, Math.PI, 2, 0);
      n[0] += p.tris[0];
      n[1] += p.tris[1];
      n[2] += p.tris[3];
      if (craft) {
        m.material = m.userData.mat = craftMaterial();
      }
    }

    window.__info = n.join('/');
    return;
  }

  const b = new Mason(5);
  const L = l.split(',');
  b.f = frame(0, 0, 0);
  L.forEach((t, i) => {
    const x = (i - (L.length - 1) / 2) * 0.78;
    b.stone(1 + i, 7);
    const T = pose([-x, 0, 0], [0, -1], 2.3, {});
    if (t[0] === '*') {
      assise(b, pose([-x, 0, 0], [0, -1], 1.9, {}), t.slice(1), { seed: 3 });
    } else if (t[0] === '-') {
      menue(b, T, { seed: i + 2, couronne: i % 2, nimbe: (i + 1) % 2, geste: i, ailes: i === 2 });
    } else if (t === '+') {
      statueColonne(b, -x, 0, 1, i, 1 + i, { y0: 0, y1: 3.1 });
    } else {
      figure(b, T, t, { seed: 7 + i, maigre: +(q.get('mg') || 0.86) });
    }
  });
  const p = b.finish();
  window.__info = JSON.stringify(p.tris);
  addStone(p, 0, 0, Math.PI, 2, 0);
};
