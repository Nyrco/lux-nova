/** Normales de sommet opposées à la face qui les porte : l'éclairage y bascule d'un pixel à l'autre.
 *  node tools/normales.mjs [H] [naveD] [clef] → par pièce : triangles visibles fautifs, surface, exemple. */
globalThis.document ??= undefined;
const { buildPlan } = await import('../js/arch/plan.js');
const [H, n, clef] = process.argv.slice(2);
const plan = buildPlan({ H: +(H || 30), naveD: +(n || 3) });
const vu = new Set();
const R = [];
let tot = 0;
for (const p of plan.pieces) {
  if (vu.has(p.key) || (clef && p.key !== clef)) {
    continue;
  }

  vu.add(p.key);
  const f = p.make().finish();
  const g = f.geo;
  const P = g.attributes.position.array;
  const N = g.attributes.normal.array;
  const A = g.attributes.aInfo.array;
  const I = g.index.array;
  const m = Math.min(
    I.length,
    f.done.drawRange.count === Infinity ? I.length : f.done.drawRange.count,
  );
  let k = 0;
  let S = 0;
  let ex = null;
  let plus = 0;
  for (let i = 0; i < m; i += 3) {
    const a = I[i] * 3;
    const b = I[i + 1] * 3;
    const c = I[i + 2] * 3;
    const ux = P[b] - P[a];
    const uy = P[b + 1] - P[a + 1];
    const uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a];
    const vy = P[c + 1] - P[a + 1];
    const vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z);
    if (l < 2e-5) {
      continue;
    }

    const d = [I[i], I[i + 1], I[i + 2]].map(
      (q) => (N[q * 4] * x + N[q * 4 + 1] * y + N[q * 4 + 2] * z) / l / 127,
    );
    const q = Math.min(...d);
    if (q < -0.12) {
      k++;
      S += l / 2;
      if (l > plus) {
        plus = l;
        ex = {
          c: [0, 1, 2].map((j) => +((P[a + j] + P[b + j] + P[c + j]) / 3).toFixed(2)),
          d: d.map((v) => +v.toFixed(2)),
          mat: A[I[i] * 4 + 1],
        };
      }
    }
  }

  tot += k;
  if (k) {
    R.push([
      S,
      `${p.o}/${p.key}`.padEnd(26) +
        String(k).padStart(5) +
        ' / ' +
        m / 3 +
        '  ' +
        S.toFixed(2) +
        ' m²  ' +
        JSON.stringify(ex),
    ]);
  }
}

R.sort((a, b) => b[0] - a[0]);
console.log(
  R.slice(0, 40)
    .map((r) => r[1])
    .join('\n'),
);
console.log(vu.size + ' pièces, ' + tot + ' triangles fautifs');
