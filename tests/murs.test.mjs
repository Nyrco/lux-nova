// Les murs de la chapelle : une pierre posée est une pierre du mur, rien ne se bâtit tout seul, et
// tout tient à tout moment.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self ??= globalThis;
const { buildPlan } = await import('../js/arch/plan.js');
const { Carriere, ranger, cintres, plancher, portee, HAUT } =
  await import('../js/recit/pierres.js');
const { PIERRES, PLUS, montages } = await import('../js/recit/murs.js');
const { TRAVAUX } = await import('../js/recit/travaux.js');
const { GND } = await import('../js/world/terrain.js');
const L = buildPlan({})
  .pieces.filter((p) => p.o === 'cx-murs')
  .map((p) => ({ p, part: p.make().finish() }));
const { U, de, suivent } = ranger(L);
const C = cintres(L, U);
const M = montages(U, C);

test('l’ouvrage compte autant de gestes que le mur a de pierres', () => {
  assert.equal(U.length, PIERRES);
  assert.equal(TRAVAUX.pointe.n, PIERRES);
  assert.ok(U.length > 600);
});
test('toute la maçonnerie a sa pierre : rien n’apparaît sans être posé', () => {
  let n = 0;
  L.forEach((it, i) => {
    const vus = new Set(it.part.sid);
    for (const k of vus) {
      assert.ok(de[i][k] >= 0 && de[i][k] < U.length, `pièce ${i}, pierre ${k}`);
      n++;
    }
  });
  assert.equal(n, U.length + suivent.length);
});
test('une pierre ne fait pas pousser le mur : ce qui vient avec elle la touche', () => {
  const ecart = (a, b) =>
    Math.hypot(...[0, 1, 2].map((v) => Math.max(0, a.lo[v] - b.hi[v], b.lo[v] - a.hi[v])));
  const loin = suivent.filter((s) => ecart(s, U[de[s.i][s.k]]) > 0.45);
  assert.ok(loin.length <= suivent.length * 0.02, loin.length + ' restes loin de leur pierre');
});
test('chaque pierre porte sur le sol, sur une pierre déjà posée ou sur un cintre', () => {
  const sous = (a, b) =>
    a.hi[0] > b.lo[0] + 0.02 &&
    a.lo[0] < b.hi[0] - 0.02 &&
    a.hi[2] > b.lo[2] + 0.02 &&
    a.lo[2] < b.hi[2] - 0.02;
  const vide = [];
  U.forEach((o, n) => {
    if (o.fam || o.lo[1] < GND + 0.1) {
      return;
    }

    for (let m = 0; m < n; m++) {
      if (sous(o, U[m]) && U[m].hi[1] > o.lo[1] - 0.12 && U[m].lo[1] < o.lo[1]) {
        return;
      }
    }

    if (
      !C.some(
        (c) =>
          c.r <= n &&
          c.genre !== 'voute' &&
          c.i === o.i &&
          Math.hypot(c.c[0] - o.c[0], c.c[2] - o.c[2]) < c.a + 0.8 &&
          o.lo[1] > c.c[1] - 0.5,
      )
    ) {
      vide.push(n);
    }
  });
  assert.deepEqual(vide, []);
});
test('les premières pierres se posent les pieds par terre, sans échafaudage ni poulie', () => {
  const r = M[0].r;
  assert.ok(r > 80);
  assert.ok(U.slice(0, r).every((o) => o.etage === 0 && o.lo[1] < portee(0)));
  assert.deepEqual(
    M.slice(0, 3).map((m) => m.g),
    ['sol', 'etage', 'poulie'],
  );
  assert.ok(M.slice(0, 3).every((m) => m.r === r));
});
test('on monte d’un étage quand le mur n’est plus à portée de main', () => {
  const E = M.filter((m) => m.g === 'etage');
  assert.deepEqual(
    E.map((m) => m.k),
    [1, 2, 3, 4, 5],
  );
  for (const m of E) {
    for (const o of U.slice(m.r)) {
      if (!o.fam) {
        assert.ok(o.etage >= m.k);
      }
    }
  }

  for (const o of U) {
    if (!o.fam && o.etage) {
      assert.ok(
        (o.lo[1] < portee(o.etage) + 0.01 ||
          o.etage === HAUT) /* le pignon : on le finit debout sur le mur */ &&
          o.lo[1] > plancher(o.etage) - 1.9,
        o.rang + ' bas ' + o.lo[1].toFixed(2) + ' étage ' + o.etage,
      );
    }
  }

  assert.equal(HAUT, 5);
});
test('la pierre qu’on tient en main est entière et de bonne taille', () => {
  for (const it of L) {
    it.m = { matrixWorld: { elements: new Float32Array(16) } };
  }

  const c = new Carriere({ batiment: { by: { x: L }, tiens() {} }, echafaudages: { forms: [] } }, 'x');
  assert.equal(c.N, U.length);
  for (let s = 0; s < c.N; s++) {
    const { g } = c.forme(s);
    const P = g.attributes.position.array;
    const b = g.boundingBox;
    assert.ok(P.length && P.every(Number.isFinite), 'pierre ' + s);
    assert.ok(
      Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) < 2.75,
      'pierre ' + s + ' trop grande',
    );
    g.dispose();
  }
});
test('un cintre avant chaque arc, tous ôtés à la fin', () => {
  assert.deepEqual(C.map((c) => c.genre).sort(), [
    'arc', 'baie', 'baie', 'baie', 'baie', 'baie', 'voute',
  ]);
  const d = M[M.length - 1];
  assert.equal(d.g, 'decintre');
  assert.equal(d.r, U.length);
  assert.ok(M.every((m, i) => !i || m.r >= M[i - 1].r));
});
test('la paie des montages est celle qu’annonce l’ouvrage', () => {
  const D = TRAVAUX.pointe;
  const bois = M.reduce((s, m) => s + m.paie, 0);
  const sansPoulie = (M[0].r * D.etapes[1].paie * D.denier) / D.lot;
  assert.equal(PLUS, bois - Math.ceil(sansPoulie));
});

const carriere = () => {
  for (const it of L) {
    it.m = { matrixWorld: { elements: new Float32Array(16) } };
  }

  return new Carriere({ batiment: { by: { x: L }, tiens() {} }, echafaudages: { forms: [] } }, 'x');
};

test('aucune face ne manque : d’où qu’on la regarde, une pierre est pleine', () => {
  const C = carriere();
  const D = Array.from({ length: 40 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 40;
    const a = i * 2.39996;
    const q = Math.sqrt(1 - y * y);
    return [q * Math.cos(a), y, q * Math.sin(a)];
  });
  const trous = [];
  for (let s = 0; s < C.N; s++) {
    const { g } = C.forme(s);
    const P = g.attributes.position.array;
    const I = g.index.array;
    const b = g.boundingSphere;
    const T = [];
    let dos = 0;
    let n = 0;
    for (let i = 0; i < I.length; i += 3) {
      const [a, c, e] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
      T.push([
        P[a], P[a + 1], P[a + 2], P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2],
        P[e] - P[a], P[e + 1] - P[a + 1], P[e + 2] - P[a + 2],
      ]);
    }

    D.forEach((d, i) => {
      const u = Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0];
      const l = Math.hypot(...u);
      const U = u.map((v) => v / l);
      const V = [d[1] * U[2] - d[2] * U[1], d[2] * U[0] - d[0] * U[2], d[0] * U[1] - d[1] * U[0]];
      for (let j = 0; j < 24; j++) {
        const r = b.radius * 0.9 * Math.sqrt((j + 0.5) / 24);
        const t = j * 2.39996 + i;
        const O = [0, 1, 2].map(
          (k) =>
            b.center.getComponent(k) + d[k] * 5 + U[k] * r * Math.cos(t) + V[k] * r * Math.sin(t),
        );
        let bt = 1e9;
        let f = 0;
        for (const [ax, ay, az, bx, by, bz, ex, ey, ez] of T) {
          const hx = -d[1] * ez + d[2] * ey;
          const hy = -d[2] * ex + d[0] * ez;
          const hz = -d[0] * ey + d[1] * ex;
          const det = bx * hx + by * hy + bz * hz;
          if (Math.abs(det) < 1e-12) {
            continue;
          }

          const tx = O[0] - ax;
          const ty = O[1] - ay;
          const tz = O[2] - az;
          const w = (tx * hx + ty * hy + tz * hz) / det;
          if (w < 0 || w > 1) {
            continue;
          }

          const qx = ty * bz - tz * by;
          const qy = tz * bx - tx * bz;
          const qz = tx * by - ty * bx;
          const v = -(d[0] * qx + d[1] * qy + d[2] * qz) / det;
          if (v < 0 || w + v > 1) {
            continue;
          }

          const k = (ex * qx + ey * qy + ez * qz) / det;
          if (k < bt) {
            bt = k;
            f = det;
          }
        }

        if (bt < 1e8) {
          n++;
          if (f < 0) {
            dos++;
          }
        }
      }
    });
    if (dos > n * 0.01) {
      trous.push(s);
    }

    g.dispose();
  }

  assert.deepEqual(trous, []);
});
test('la pierre qu’on porte tient dans deux bras, et entre exactement à sa place', () => {
  const C = carriere();
  const v = [0, 0, 0];
  for (let s = 0; s < C.N; s++) {
    const F = C.porte(s);
    const G = C.forme(s);
    const a = F.g.attributes.position;
    const b = G.g.attributes.position;
    const o = C.U[s];
    const c = Math.cos(G.a);
    const n = Math.sin(G.a);
    const p = F.p.slice();
    assert.ok(
      F.demi.every((d) => d > 0.01 && d < 0.41),
      'pierre ' + s + ' : ' + F.demi,
    );
    for (let i = 0; i < a.count; i += 11) {
      const w = F.g.boundingSphere.center
        .clone()
        .fromBufferAttribute(a, i)
        .multiplyScalar(F.e)
        .applyQuaternion(F.q);
      v[0] = w.x + p[0];
      v[1] = w.y + p[1];
      v[2] = w.z + p[2];
      const x = b.getX(i);
      const y = b.getY(i);
      const z = b.getZ(i);
      assert.ok(
        Math.hypot(
          v[0] - (c * x + n * z + o.c[0]),
          v[1] - y - o.c[1],
          v[2] - (c * z - n * x + o.c[2]),
        ) < 1e-3,
        'pierre ' + s,
      );
    }

    F.g.dispose();
    G.g.dispose();
  }
});
test('ce qui porte une pierre vient toujours avant elle : on n’attend jamais une pierre pas encore taillée', () => {
  const C = carriere();
  for (let s = 0; s < C.N; s++) {
    assert.ok(
      C.dessous(s).every((u) => u < s),
      'pierre ' + s,
    );
  }
});
