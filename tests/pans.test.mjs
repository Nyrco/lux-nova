// Les pans des chapitres 3 à 9 : chaque pierre posée est une pierre du mur, rien ne se bâtit tout
// seul, et tout tient à tout moment.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self ??= globalThis;
const { buildPlan } = await import('../js/arch/plan.js');
const { Carriere, rangerPan, sienne } = await import('../js/recit/pierres.js');
const { PANS, piecesDe, cadre, lePlusBas } = await import('../js/recit/pans.js');
const { montagesPan } = await import('../js/recit/pan.js');
const { TRAVAUX } = await import('../js/recit/travaux.js');
const { GND } = await import('../js/world/terrain.js');
/** Le pan w, dans une église aux mesures par, comme le jeu le prépare. */
const pan = (w, par = {}) => {
  const { pieces, D } = buildPlan(par);
  const X = PANS[w];
  const L = piecesDe(
    X,
    pieces.filter((p) => p.o === X.o).map((p) => ({ p })),
    D,
  );
  L.forEach((it, i) => {
    let A;
    it.part = sienne(it.p, (c, b, q, F) => X.dans(c, b, (A ??= X.arc?.(F)), q, i, D));
    it.m = { matrixWorld: { elements: new Float32Array(16) } };
  });
  const K = cadre(X, L[0].p, lePlusBas(L));
  const W = { forms: [], pF: null, formSets: [] };
  const o = {
    L,
    etage: K.etage,
    depart: K.depart,
    ensemble: X.ensemble,
    tot: X.tot,
    bois: X.bois,
    poste: () => null,
  };
  const boise = Carriere.prototype.boise;
  let C;
  /* sans écran, les cintres se comptent, ils ne se dressent pas */
  Carriere.prototype.boise = function ({ ensemble, tot, bois }) {
    let F = this.F.filter((f) => f.r >= 0 && (!bois || bois(f.f)));
    if (ensemble && F.length) {
      F = [
        {
          ...F[0],
          r: Math.min(...F.map((f) => f.r)),
          a: Math.max(...F.map((f) => f.a)),
          genre: 'arc',
        },
      ];
    }

    if (tot) {
      for (const f of F) {
        f.r = 0;
      }
    }

    return F;
  };

  try {
    C = new Carriere({ batiment: { by: { [X.o]: L }, tiens() {} }, echafaudages: W }, X.o, o);
  } finally {
    Carriere.prototype.boise = boise;
  }

  return { X, D, L, K, C, U: C.U, M: montagesPan(C.U, C.F, K.k0, TRAVAUX[w].gages) };
};

const G = Object.fromEntries(Object.keys(PANS).map((w) => [w, pan(w)]));

for (const w of Object.keys(PANS)) {
  const { X, L, K, C, U, M } = G[w];
  const D = TRAVAUX[w];
  test(
    w + ' : l’ouvrage compte autant de gestes que le pan a de pierres, et paie ce qu’il annonce',
    () => {
      assert.equal(U.length, D.n);
      assert.equal(
        D.plus || 0,
        M.reduce((s, m) => s + m.paie, 0),
      );
      assert.ok(U.length > 60 && U.length < 220);
    },
  );
  test(w + ' : toute pierre à poser est portée par quelqu’un : rien n’apparaît tout seul', () => {
    let n = 0;
    const { de, suivent } = rangerPan(L, { etage: K.etage, depart: K.depart });
    L.forEach((it, i) => {
      for (const k of new Set(it.part.sid)) {
        const c = it.part.loc[k].cl;
        assert.ok(c === 0 || c === -1);
        if (c === 0) {
          n++;
          assert.ok(de[i][k] >= 0 && de[i][k] < U.length, `pièce ${i}, pierre ${k}`);
        } else {
          assert.ok(de[i][k] < 0);
        }
      }
    });
    assert.equal(n, U.length + suivent.length);
    const ecart = (a, b) =>
      Math.hypot(...[0, 1, 2].map((v) => Math.max(0, a.lo[v] - b.hi[v], b.lo[v] - a.hi[v])));
    assert.ok(
      suivent.filter((s) => ecart(s, U[de[s.i][s.k]]) > 0.45).length <= suivent.length * 0.02,
    );
  });
  test(w + ' : chaque pierre porte sur le sol, sur une pierre, ou sur un cintre', () => {
    const V = [...C.vieux, ...U];
    const N0 = C.vieux.length;
    const sous = (a, b) =>
      a.hi[0] > b.lo[0] + 0.02 &&
      a.lo[0] < b.hi[0] - 0.02 &&
      a.hi[2] > b.lo[2] + 0.02 &&
      a.lo[2] < b.hi[2] - 0.02;
    const vide = [];
    U.forEach((o, n) => {
      if (o.lo[1] < GND + 0.1 || (X.sol && Math.abs(o.lo[1]) < 0.02 && o.hi[2] < 12.1)) {
        return;
      } // par terre, dehors ou dedans

      if (K.q.y0 === 0 && o.lo[1] < U[0].lo[1] + 0.1) {
        return;
      } // sur le chapiteau du pilier

      for (let m = 0; m < N0 + n; m++) {
        if (sous(o, V[m]) && V[m].hi[1] > o.lo[1] - 0.12 && V[m].lo[1] < o.lo[1]) {
          return;
        }
      }

      if (!C.F.some((c) => c.r <= n && Math.hypot(c.c[0] - o.c[0], c.c[2] - o.c[2]) < c.a + 1.2)) {
        vide.push(n);
      }
    });
    assert.deepEqual(vide, []);
  });
  test(w + ' : tout est à portée de bras, et on ne redescend pas d’un étage', () => {
    for (const o of U) {
      if (o.etage) {
        assert.ok(
          o.lo[1] < K.sol(o.etage) + (X.bras || 1.4) && o.lo[1] > K.sol(o.etage) - 1,
          `${o.lo[1]} depuis ${K.sol(o.etage)}`,
        );
      } else {
        assert.ok(X.sol);
      }
    }

    M.forEach((m, i) => assert.ok(m.r >= 0 && (!i || m.r >= M[i - 1].r)));
  });
  test(w + ' : ce qui porte une pierre vient toujours avant elle', () => {
    for (let s = 0; s < C.N; s++) {
      assert.ok(
        C.dessous(s).every((u) => u < s),
        'pierre ' + s,
      );
    }
  });
  test(w + ' : la pierre qu’on porte tient dans deux bras', () => {
    for (let s = 0; s < C.N; s++) {
      const F = C.porte(s);
      assert.ok(
        F.demi.every((d) => d > 0.01 && d < 0.46),
        'pierre ' + s + ' : ' + F.demi,
      );
    }
  });
}

test('quelle que soit l’église qu’on a choisie, le pan est là, et il se bâtit', () => {
  for (const [par, L] of [
    [{ H: 24 }, ['hauts', 'tribunes', 'transept', 'nef', 'couchant', 'rose', 'tours']],
    [{ H: 36 }, ['hauts', 'tribunes', 'transept', 'nef', 'couchant', 'rose', 'tours']],
    [{ naveD: 2 }, ['nef', 'portails', 'tours']],
    [{ rose: 0.62 }, ['rose']],
  ]) {
    for (const w of L) {
      const { C, K, X } = pan(w, par);
      assert.ok(C.N > 60 && C.N < 220, w + ' ' + JSON.stringify(par) + ' : ' + C.N);
      assert.ok(C.F.length >= (/tribunes/.test(w) ? 0 : 1), w);
      for (const o of C.U) {
        assert.ok(o.lo[1] < K.sol(o.etage) + (X.bras || 1.4) && o.lo[1] > K.sol(o.etage) - 1);
      }
    }
  }
});
