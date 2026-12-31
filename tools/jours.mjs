// Cherche les jours sous les appuis : assise coupée alors qu'elle commence sous l'appui de la baie.

import { Mason } from '../js/arch/builder.js';
import { buildPlan } from '../js/arch/plan.js';
const w = Mason.prototype.wall;
let cle = '';
let vus = new Map();
Mason.prototype.wall = function (o) {
  const C = this.courses(o.y0, o.y1, o.ch ?? 0.36, o.cs ?? 7).slice();
  const q0 = this.quad;
  const noms = [];
  const ys = new Set();
  this.quad = function (xa, ya, da, xb, yb2, db, xc, yc, dc, xd, yd, dd, ...r) {
    if (Math.abs(r[2]) === 1) {
      ys.add(ya.toFixed(4));
      ys.add(yc.toFixed(4));
    }

    return q0.call(this, xa, ya, da, xb, yb2, db, xc, yc, dc, xd, yd, dd, ...r);
  };

  const res = w.call(this, o);
  this.quad = q0;
  for (const op of o.ops || []) {
    for (const [n, y] of [['appui', op.y0], ['sommet', op.y1]]) {
      if (y > o.y0 + 0.02 && y < o.y1 - 0.02) {
        let d = 9;
        for (const v of ys) {
          d = Math.min(d, Math.abs(v - y));
        }

        if (d > 0.004) {
          noms.push(`${n} ${y.toFixed(2)} écart ${d.toFixed(2)}`);
        }
      }
    }
  }

  if (noms.length) {
    vus.set(cle, [...(vus.get(cle) || []), ...noms]);
  }

  return res;
};

for (const H of [24, 30, 36]) {
  const P = buildPlan({ H });
  const L = P.pieces || P.items || P;
  const vuCle = new Set();
  vus = new Map();
  for (const it of L) {
    const k = it.key;
    if (!k || vuCle.has(k)) {
      continue;
    }

    vuCle.add(k);
    cle = k;
    try {
      it.make();
    } catch (e) {
      console.log('KO', k, e.message);
    }
  }

  console.log('H', H, vuCle.size, 'pièces');
  for (const [k, v] of vus) {
    console.log('  ', k, [...new Set(v)].join(' ; '));
  }
}
