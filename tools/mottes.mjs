/** Dessine les mottes de la fosse : 252 taches de terre à peu près égales, sans rangées ni carrés. node tools/mottes.mjs > js/world/mottes.js
 *  Ne pas relancer sans raison : une partie en cours retient ses mottes par leur rang dans cette liste. */
const B = [
  [42.1, -4.2], [44.57, -4.2], [46.17, -3.68], [47.82, -1.41], [47.82, 1.41], [46.17, 3.68],
  [44.57, 4.2], [42.1, 4.2],
];
const N = 252;
const { hypot, round, max } = Math;
const L = B.map((p, i) => {
  const q = B[(i + 1) % B.length];
  const dx = q[0] - p[0];
  const dz = q[1] - p[1];
  const l = hypot(dx, dz);
  return [dz / l, -dx / l, -(p[0] * dz - p[1] * dx) / l];
});
const bord = (x, z) => {
  let d = -1e9;
  for (const b of L) {
    d = max(d, b[0] * x + b[1] * z + b[2]);
  }

  return d;
};

let s = 20260;
const r = () => {
  s = (s * 1664525 + 1013904223) >>> 0;
  return s / 2 ** 32;
};

const G = [];
for (let x = 42.1; x < 47.85; x += 0.04) {
  for (let z = -4.2; z < 4.22; z += 0.04) {
    if (bord(x, z) < 0) {
      G.push([x, z]);
    }
  }
}

// des points tirés au hasard, chacun aussi loin que possible des autres, puis poussés vers le
// milieu de ce qui leur revient
const P = [];
while (P.length < N) {
  let b = null;
  let bd = -1;
  for (let k = 0; k < 30; k++) {
    const g = G[Math.floor(r() * G.length)];
    const d = Math.min(9, ...P.map((p) => hypot(p[0] - g[0], p[1] - g[1])));
    if (d > bd) {
      bd = d;
      b = g;
    }
  }

  P.push([...b]);
}

const parts = () => {
  const A = P.map(() => [0, 0, 0]);
  for (const g of G) {
    let b = 0;
    let bd = 9;
    P.forEach((p, i) => {
      const d = hypot(p[0] - g[0], p[1] - g[1]);
      if (d < bd) {
        bd = d;
        b = i;
      }
    });
    A[b][0] += g[0];
    A[b][1] += g[1];
    A[b][2]++;
  }

  return A;
};

for (let t = 0; t < 14; t++) {
  parts().forEach((a, i) => {
    P[i] = [a[0] / a[2], a[1] / a[2]];
  });
}

P.sort((a, b) => round(a[1] / 0.4) - round(b[1] / 0.4) || a[0] - b[0]);
const A = parts().map((a) => a[2] * 0.0016);
console.error(
  'aires',
  Math.min(...A).toFixed(3),
  (A.reduce((a, b) => a + b) / N).toFixed(3),
  max(...A).toFixed(3),
  'total',
  A.reduce((a, b) => a + b).toFixed(2),
);
console.log(
  `// Écrit par tools/mottes.mjs. Le milieu de chaque motte de la fosse, en centimètres depuis (42, -4,2). L'ordre compte : les parties en cours s'y réfèrent.\nexport const MOTTES = [${P.map((p) => [round((p[0] - 42) * 100), round((p[1] + 4.2) * 100)].join()).join(',')}];`,
);
