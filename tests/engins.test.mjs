import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self ??= globalThis;
const { GrandeRoue, brin, passe, SOL_ROUE } = await import('../js/recit/engins.js');
const { CLIPS, solve, J } = await import('../js/world/gestes.js');
const Q = {
  chose: () => ({
    pose(...a) {
      this.p = a;
      return this;
    },
  }),
};
const A = new Float64Array(180);
const os = (m, b, v) =>
  [0, 1, 2].map(
    (r) =>
      m[b * 12 + r * 4] * v[0] +
      m[b * 12 + r * 4 + 1] * v[1] +
      m[b * 12 + r * 4 + 2] * v[2] +
      m[b * 12 + r * 4 + 3],
  );
test('la corde quitte le tambour à sa tangente, du côté qui l’enroule', () => {
  for (const s of [1, -1]) {
    for (const P of [[5, 12, 4], [-7, 9, -3], [0.2, 30, 8]]) {
      const B = brin(0, 2.42, 0, s, P);
      const d = [P[0] - B[0], P[1] - B[1]];
      const r = [B[0], B[1] - 2.42];
      const l = Math.hypot(...d);
      assert.ok(Math.abs(d[0] * r[0] + d[1] * r[1]) / l / Math.hypot(...r) < 0.04); // en levant, le bas de la roue recule : le tambour tourne dans le sens des aiguilles vu du sud
      const v = [r[1], -r[0]];
      assert.ok(v[0] * d[0] + v[1] * d[1] < 0, 'la corde se déroule');
    }
  }
});
test('le tambour se met là où la corde ne traverse pas la roue', () => {
  for (const P of [[3, 12, 5], [-6, 9, -5], [8, 6, 1.4], [-8, 18, -5]]) {
    const W = new GrandeRoue(Q, 0, 0, P, 0);
    assert.ok(passe(W.x, W.y, W.z, W.s, P) > 0.3, `${P} : ${passe(W.x, W.y, W.z, W.s, P)}`);
  }
});
test('le pied posé suit le plancher de la roue, dans les deux sens', () => {
  for (const sens of [1, -1]) {
    for (const taille of [0.88, 0.94, 1.05]) {
      const W = new GrandeRoue(Q, 0, 0, [3, 12, 5], 0);
      const H = { p: { s: taille } };
      W.marcheur(H, 0.13);
      let pire = 0;
      let n = 0;
      let a = null;
      for (let i = 0; i < 900; i++) {
        W.tourne((sens * 0.43) / 60);
        const u = ((H.cale() % 1) + 1) % 1;
        solve(CLIPS.roue[1](u), A);
        const t = os(A, 11, [J.toe[0], 0, J.toe[2]]).map((x) => x * taille);
        const z = t[2] + W.th * SOL_ROUE;
        if (t[1] < 0.002) {
          if (a != null) {
            pire = Math.max(pire, Math.abs(z - a));
            n++;
          }

          a ??= z;
        } else {
          a = null;
        }
      }

      assert.ok(n > 300 && pire < 0.016, `glisse de ${(pire * 100).toFixed(1)} cm sur ${n} images`);
    }
  }
});
