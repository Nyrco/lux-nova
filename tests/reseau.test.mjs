import test from 'node:test';
import assert from 'node:assert/strict';
import { fichier, enJson, reseau } from '../js/core/reseau.js';
Object.assign(reseau, { attentes: [2, 2, 2, 2], seconde: 5, silence: 4 });
const rend = (t, statut = 200) => new Response(t, { status: statut });
const joue = (L) => {
  let n = 0;
  globalThis.fetch = (f, o) => {
    const q = L[Math.min(n++, L.length - 1)];
    return q === 'coupe'
      ? Promise.reject(new TypeError('Failed to fetch'))
      : q === 'muet'
        ? new Promise((_, non) =>
            o.signal.addEventListener('abort', () => non(new DOMException('', 'AbortError'))),
          )
        : Promise.resolve(rend(...q));
  };

  return () => n;
};

test('une coupure se retente, et le joueur le sait puis l’oublie', async () => {
  const D = [];
  reseau.dit = (r) => D.push(!!r);
  const n = joue(['coupe', 'coupe', 'coupe', ['{"a":1}']]);
  assert.deepEqual(await fichier('x', enJson), { a: 1 });
  assert.equal(n(), 4);
  assert.deepEqual(D, [true, false]);
});
test('après cinq essais, il attend un geste', async () => {
  let encore = null;
  reseau.dit = (r) => {
    encore = r;
  };

  const n = joue(['coupe', 'coupe', 'coupe', 'coupe', 'coupe', ['[2]']]);
  const P = fichier('x', enJson);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(n(), 5);
  encore();
  assert.deepEqual(await P, [2]);
  assert.equal(encore, null);
});
test('un fichier abîmé se redemande', async () => {
  const n = joue([['{"a":'], ['{"a":3}']]);
  assert.deepEqual(await fichier('x', enJson), { a: 3 });
  assert.equal(n(), 2);
});
test('un fichier absent finit par une erreur, sans faire attendre', async () => {
  const n = joue([['', 404]]);
  await assert.rejects(fichier('x'), /404/);
  assert.equal(n(), 3);
});
test('on peut s’en passer après quelques essais', async () => {
  reseau.dit = () => assert.fail('rien à dire');
  const n = joue(['coupe']);
  await assert.rejects(fichier('x', enJson, { essais: 2 }));
  assert.equal(n(), 2);
  reseau.dit = null;
});
test('un serveur muet est coupé, puis redemandé', async () => {
  const n = joue(['muet', ['7']]);
  assert.equal(await fichier('x', enJson), 7);
  assert.equal(n(), 2);
});
