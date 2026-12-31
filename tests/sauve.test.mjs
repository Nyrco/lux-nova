// La partie racontée, gardée dans le navigateur et dans l'espace privé du joueur. Les anciens
// chantiers ne doivent jamais être touchés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { neuf } from '../js/recit/etat.js';

class Reserve {
  m = new Map();
  get length() {
    return this.m.size;
  }

  key(i) {
    return [...this.m.keys()][i];
  }

  getItem(k) {
    return this.m.get(k) ?? null;
  }

  setItem(k, v) {
    this.m.set(k, String(v));
  }

  removeItem(k) {
    this.m.delete(k);
  }
}

const base = () => {
  const D = new Map();
  return {
    D,
    use: async (k) =>
      k === 'db'
        ? {
            collection: (p) => {
              assert.equal(p, 'data/users/u_1');
              return {
                limit: () => ({
                  get: async () => ({
                    docs: [...D].map(([id, x]) => ({
                      id,
                      exists: true,
                      data: () => Object.freeze(x),
                    })),
                  }),
                }),
                doc: (id) => ({
                  set: async (x) => {
                    assert.ok(JSON.stringify(x).length < 256 * 1024, 'fiche trop lourde');
                    D.set(id, structuredClone(x));
                  },
                }),
              };
            },
          }
        : k === 'user'
          ? { id: async () => 'u_1' }
          : null,
  };
};

const appareil = async (i) => {
  globalThis.localStorage = new Reserve();
  return { L: globalThis.localStorage, m: await import(`../js/game/sauve.js?${i}`) };
};

const dort = () => new Promise((r) => setTimeout(r, 5));

test('la partie reprend sur un autre appareil', async () => {
  const B = base();
  globalThis.claude = B;
  const a = await appareil('a');
  await a.m.nuage.ouvre();
  const s = neuf();
  s.ch = 2;
  s.sc = 1;
  s.faits['3lit'] = 1;
  a.m.recits.garde(JSON.stringify(s), true);
  await dort();
  assert.equal(B.D.get('recit').ch, 2);
  const b = await appareil('b');
  assert.equal(b.m.recits.charge(), null);
  assert.equal(await b.m.nuage.ouvre(), true);
  const r = b.m.recits.charge();
  assert.equal(r.s.ch, 2);
  assert.equal(r.s.sc, 1);
  assert.equal(r.s.faits['3lit'], 1);
});
test('la plus récente des deux parties l’emporte', async () => {
  const B = base();
  globalThis.claude = B;
  B.D.set('recit', { v: 3, le: 1000, partie: JSON.stringify({ ...neuf(), ch: 1 }) });
  const a = await appareil('c');
  const s = neuf();
  s.ch = 4;
  a.m.recits.garde(JSON.stringify(s));
  await a.m.nuage.ouvre();
  assert.equal(a.m.recits.charge().s.ch, 4);
});
test('les anciens chantiers restent où ils sont', async () => {
  const B = base();
  globalThis.claude = B;
  const vieux = {
    v: 1,
    le: 5,
    bati: 40,
    partie: JSON.stringify({ v: 1, seed: 7, works: {}, par: {} }),
  };
  B.D.set('p7', structuredClone(vieux));
  const a = await appareil('d');
  await a.m.nuage.ouvre();
  a.m.recits.garde(JSON.stringify(neuf()), true);
  await dort();
  assert.deepEqual(B.D.get('p7'), vieux);
  assert.ok(B.D.get('recit'));
});
test('sans base ni réserve, le jeu continue', async () => {
  globalThis.claude = undefined;
  const a = await appareil('e');
  assert.equal(await a.m.nuage.ouvre(), false);
  a.m.recits.garde(JSON.stringify(neuf()), true);
  globalThis.localStorage = {
    getItem() {
      throw new Error('refusé');
    },
    setItem() {
      throw new Error('refusé');
    },
    removeItem() {},
    key() {},
    length: 0,
  };
  assert.doesNotThrow(() => a.m.recits.garde(JSON.stringify(neuf())));
});
