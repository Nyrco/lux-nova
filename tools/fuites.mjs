/** Cherche les jours dans une pièce : tire des rayons depuis l'intérieur et liste ceux qui sortent sans toucher une face visible.
 *  node tools/fuites.mjs chapel  → rapport par zone (y, angle), avec la face cachée la plus proche sur le chemin. */
import { P, dims } from '../js/arch/cathedral.js';
import { floorQ } from './fuites_aide.mjs';
const nom = process.argv[2] || 'chapel';
const D = dims({ H: +(process.argv[3] || 30), naveD: 3 });
const b = P[nom](D);
const f = b.finish();
const pos = f.geo.attributes.position.array;
const tri = (g) => {
  const I = g.index.array;
  const n = Math.min(I.length, g.drawRange.count === Infinity ? I.length : g.drawRange.count);
  return I.subarray(0, n);
};

const vis = tri(f.done);
const tout = tri(f.geo);
const hit = (o, d, I, face) => {
  let t = 1e9;
  let k = -1;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3;
    const b = I[i + 1] * 3;
    const c = I[i + 2] * 3;
    const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
    const e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const p = [
      d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0],
    ];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (face ? det < 1e-9 : Math.abs(det) < 1e-9) {
      continue;
    }

    const q = [o[0] - pos[a], o[1] - pos[a + 1], o[2] - pos[a + 2]];
    const u = (q[0] * p[0] + q[1] * p[1] + q[2] * p[2]) / det;
    if (u < 0 || u > 1) {
      continue;
    }

    const r = [
      q[1] * e1[2] - q[2] * e1[1], q[2] * e1[0] - q[0] * e1[2], q[0] * e1[1] - q[1] * e1[0],
    ];
    const v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / det;
    if (v < 0 || u + v > 1) {
      continue;
    }

    const s = (e2[0] * r[0] + e2[1] * r[1] + e2[2] * r[2]) / det;
    if (s > 0.01 && s < t) {
      t = s;
      k = i;
    }
  }

  return [t, k];
};

await floorQ({ nom, D, hit, vis, tout, b, f });
