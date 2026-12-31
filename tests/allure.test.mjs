import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIPS, solve, J } from '../js/world/gestes.js';
import { marche, pivote, APLOMB } from '../js/world/allure.js';
const FOND = 0.38;
/** Le même enchaînement que Folk.animate (people.js), sans l'affichage. */
const anime = (p, dt) => {
  const q = p.clip;
  const c = CLIPS[q];
  if (p.c1 !== q) {
    p.c0 = p.c1 || q;
    p.t0 = p.t1 ?? 0;
    p.c1 = q;
    p.t1 = !c[2] ? (p.ph ?? 0) : CLIPS[p.c0]?.[2] ? p.t0 : p.t0 % 1 < 0.5 ? APLOMB : APLOMB + 0.5;
    p.mix = p.c0 === p.c1 ? 1 : 0;
  }

  const r = p.rate || 1;
  p.t1 = (p.t1 + (dt * r) / c[0]) % 1;
  if (p.mix < 1) {
    p.mix = Math.min(1, p.mix + dt / FOND);
    p.t0 = (p.t0 + (dt * r) / CLIPS[p.c0][0]) % 1;
  }
};

const A = new Float64Array(180);
const B = new Float64Array(180);
const os = (m, b, v) =>
  [0, 1, 2].map(
    (r) =>
      m[b * 12 + r * 4] * v[0] +
      m[b * 12 + r * 4 + 1] * v[1] +
      m[b * 12 + r * 4 + 2] * v[2] +
      m[b * 12 + r * 4 + 3],
  );
/** Talons et pointes dans le monde. */
const pieds = (p) => {
  solve(CLIPS[p.c1][1](p.t1), A);
  solve(CLIPS[p.c0 || p.c1][1](p.t0 || 0), B);
  const k = p.mix * p.mix * (3 - 2 * p.mix);
  return [[11, 1], [14, -1]].flatMap(([b, s]) =>
    [[J.an[0] * s, 0, -0.07], [J.toe[0] * s, 0, J.toe[2]]].map((v) => {
      const a = os(A, b, v);
      const c = os(B, b, v);
      const w = a.map((x, i) => (c[i] + (x - c[i]) * k) * p.s);
      return [w[1], w[2] + p.z];
    }),
  );
};

const trajet = (hz, D, v, clip) => {
  const p = { s: 0.94, clip: 'repos', ph: 0.3, t1: 0.3, z: 0, mix: 1 };
  const dt = 1 / hz;
  for (let i = 0; i < hz; i++) {
    anime(p, dt);
  }

  let t = 0;
  let gl = 0;
  let pic = 0;
  let P = pieds(p);
  let V = [];
  for (; t < 60;) {
    const r = D - p.z;
    if (r < 0.012) {
      break;
    }

    const d = marche(p, r, v, clip, dt);
    p.z += d;
    V.push(d * hz);
    anime(p, dt);
    t += dt;
    const Q = pieds(p);
    let m = 9;
    for (let j = 0; j < 4; j++) {
      if (P[j][0] < 0.012 && Q[j][0] < 0.012) {
        m = Math.min(m, Math.abs(Q[j][1] - P[j][1]));
      }
    }

    if (m < 9) {
      gl += m;
      pic = Math.max(pic, m * hz);
    }

    P = Q;
  }

  const pose = Math.abs((((((p.t1 - APLOMB) * 2) % 1) + 1.5) % 1) - 0.5) / 2;
  return { t, gl, pic, V, z: p.z, pose };
};

test('un pied au moins tient au sol pendant tout le trajet, du départ à l’arrêt', () => {
  for (const hz of [30, 60, 144]) {
    for (const D of [0.8, 2.3, 7.1, 12.6]) {
      for (const [clip, v] of [['va', 1.45], ['marche', 1.02], ['porte', 1.0]]) {
        const r = trajet(hz, D, v, clip);
        assert.ok(Math.abs(r.z - D) < 0.013, `${clip} arrive à ${r.z} pour ${D}`);
        assert.ok(
          r.gl < 0.2 + 0.05 * D,
          `${clip} ${D} m à ${hz} Hz : glisse de ${(r.gl * 100).toFixed(1)} cm`,
        );
      }
    }
  }
});
test('le pied à plat ne bouge pas quand on marche droit', () => {
  for (const clip of ['va', 'marche', 'flane', 'porte', 'seau', 'brouette', 'court']) {
    const [T, f, v] = CLIPS[clip];
    const Z = [];
    for (let i = 0; i < 200; i++) {
      const u = i / 200;
      solve(f(u), A);
      const h = os(A, 11, [J.an[0], 0, -0.07]);
      const t = os(A, 11, [J.toe[0], 0, J.toe[2]]);
      assert.ok(Math.min(h[1], t[1]) > -0.004, `${clip} : le pied entre dans le sol`);
      if (u < 0.5 && h[1] < 0.003 && t[1] < 0.003) {
        Z.push(t[2] + v * T * u);
      }
    }

    assert.ok(
      Z.length > 8 && Math.max(...Z) - Math.min(...Z) < 0.012,
      `${clip} : ${Z.length} ${Math.max(...Z) - Math.min(...Z)}`,
    );
  }
});
test('on part et on s’arrête en douceur, à la même heure à toutes les cadences', () => {
  const T = [30, 60, 90, 144].map((hz) => trajet(hz, 9, 1.45, 'va'));
  for (const r of T) {
    assert.ok(Math.abs(r.t - T[1].t) < 0.06, `${r.t} et ${T[1].t}`);
    assert.ok(
      r.V[0] < 0.6 && r.V.at(-1) < 0.7 && Math.max(...r.V) > 1.44,
      `${r.V[0]} ${r.V.at(-1)}`,
    );
    assert.ok(r.pose < 0.04, `s’arrête le pied en l’air : ${r.pose}`);
  }
});
test('se tourner prend de petits pas, et finit en face', () => {
  for (const hz of [30, 144]) {
    const p = { a: 0 };
    let t = 0;
    let n = 0;
    while (t < 3) {
      if (pivote(p, 2.6 - p.a, 1 / hz)) {
        n++;
      }

      t += 1 / hz;
    }

    assert.ok(Math.abs(p.a - 2.6) < 0.03);
    assert.ok(n / hz > 0.6 && n / hz < 2);
    const q = { a: 0 };
    assert.equal(pivote(q, 0.3, 1 / hz), false);
  }
});
