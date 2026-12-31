// Rien ne flotte : la potence a toujours les pieds quelque part, et une nappe de terre descend
// jusqu'à l'herbe.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self ??= globalThis;
const [{ poulie, CULEE }, { talus }, { GND }, { LIFT }] = await Promise.all(
  ['recit/chaine', 'world/site', 'arch/cathedral', 'world/works'].map(
    (f) => import(`../js/${f}.js`),
  ),
);
const MAT = 3.3;
const T = { D: {}, recit: { monde: { habitants: { ground: () => GND } } } };
const pied = (L) => L.y - MAT;

test('sans échafaudage, le mât de la potence est planté en terre', () => {
  const L = poulie(T, { q: null, k: 0, f: { x: 46, y: 0, z: 4 } });
  assert.ok(pied(L) < GND - 0.3, `pied à ${pied(L)}`);
  assert.ok(L.y > GND + 1.8, 'la poulie reste au-dessus des têtes');
  const M = poulie(T, { q: { x: 44, z: 4, a: 0.3, y0: GND }, k: 0, a: 0.3, f: {} });
  assert.ok(pied(M) < GND - 0.3);
});
test('avec un échafaudage, le mât est debout sur le plancher', () => {
  for (const k of [1, 2, 5, 12]) {
    const L = poulie(T, { q: { x: 44, z: 4, a: 0.3, y0: GND }, k, a: 0.3, f: {} });
    const deck = GND + k * LIFT;
    const p = L.y - 2.56;
    assert.equal(L.mat, 'matE');
    assert.ok(p < deck && p > deck - 0.2, `étage ${k} : pied à ${p}, plancher à ${deck}`);
  }
});
test('en haut d’une tour, avant le premier plancher, le mât est sur le mur et non devant', () => {
  const q = { x: -50, z: 19.95, a: 0, y0: 38.4, sus: 1 };
  const L = poulie(T, { q, k: 0, a: 0, f: {} });
  const H = poulie(T, { q, k: 1, a: 0, f: {} });
  assert.ok(L.bz < 19.75 && L.bz > 17.75, `mât à ${L.bz}`);
  assert.ok(L.z > 20.4, 'la corde passe devant le mur');
  assert.ok(pied(L) < 38.4);
  assert.ok(H.bz > q.z);
});
test('le bord d’une nappe de terre descend sous l’herbe, dans l’épaisseur du mur, et regarde dehors', () => {
  for (const pts of [
    [[0, 0], [8, 0], [8, 5], [4, 2.5], [0, 5]], [[0, 5], [4, 2.5], [8, 5], [8, 0], [0, 0]],
  ]) {
    const { pos, no, id } = talus(pts);
    const P = (i) => pos.slice(i * 3, i * 3 + 3);
    let bas = 0;
    let loin = 0;
    for (let i = 0; i < pos.length / 3; i++) {
      const [x, y, z] = P(i);
      bas = Math.min(bas, y);
      loin = Math.max(loin, -x, x - 8, -z, z - 5);
    }

    assert.ok(-0.07 + bas < GND, 'le pied est sous l’herbe');
    assert.ok(loin < 0.75, `déborde de ${loin}`);
    for (let i = 0; i < id.length; i += 3) {
      const [a, b, c] = [P(id[i]), P(id[i + 1]), P(id[i + 2])];
      const u = b.map((v, k) => v - a[k]);
      const v = c.map((w, k) => w - a[k]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const m = no.slice(id[i] * 3, id[i] * 3 + 3);
      assert.ok(n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > -1e-6, 'face à l’envers');
    }
  }
});
test('sur un contrefort, le mât est posé sur la pierre, et la corde passe devant', () => {
  for (const x of [12.5, -12.5]) {
    const L = poulie({ D: { P: CULEE(x) }, recit: T.recit }, {});
    assert.equal(L.bx, x);
    assert.ok(pied(L) < 15.35 && pied(L) > 15, `pied à ${pied(L)}`);
    assert.ok(L.bz > 12.7 && L.bz < 14.75, 'dans l’épaisseur du contrefort');
    assert.ok(L.z > 15.6, 'corde devant');
  }
});
