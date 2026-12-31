// Les objets répétés (maisons, arbres) : on n'en dessine qu'une partie, mais jamais un de moins que
// ce qui se voit.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Semis, dedans, plans, portee } from '../js/world/semis.js';
import { bornes, matrices } from '../js/world/instanced.js';
import { rng } from '../js/core/util.js';
const geo = () => {
  const g = new THREE.BoxGeometry(5, 9, 8);
  g.translate(0, 4.5, 1);
  g.computeBoundingSphere();
  return g;
};

const P = () => ({
  semis: [],
  post: { h: 1000 },
  add(m, { shadow }) {
    for (const i of shadow) {
      m.layers.enable(1 + i);
    }

    return m;
  },
});
const items = (n = 500) => {
  const r = rng(5);
  return Array.from({ length: n }, () => ({
    x: r() * 600 - 300,
    y: r() * 6 - 3,
    z: r() * 600 - 300,
    a: r() * 7,
    s: 0.8 + r() * 0.5,
  }));
};

const lus = (m) => {
  const L = new Set();
  for (let i = 0; i < m.count; i++) {
    L.add(
      m.instanceMatrix.array[i * 16 + 12].toFixed(3) +
        '/' +
        m.instanceMatrix.array[i * 16 + 14].toFixed(3),
    );
  }

  return L;
};

test('la sphère d’un objet posé contient tous ses sommets', () => {
  const g = geo();
  const I = items(40);
  const M = matrices(I);
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();
  I.forEach((o, i) => {
    const [x, y, z, r] = bornes(g, o);
    m.fromArray(M, i * 16);
    m.elements[3] = 0;
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      assert.ok(
        v
          .fromBufferAttribute(p, k)
          .applyMatrix4(m)
          .distanceTo(new THREE.Vector3(x, y, z)) <=
          r + 1e-3,
      );
    }
  });
});
test('en marchant et en tournant, tout ce qui est dans le champ est dessiné, une seule fois', () => {
  for (const [fov, asp] of [[80, 0.54], [60, 1.78]]) {
    const I = items();
    const S = new Semis(P(), geo(), I, {
      loin: geo(),
      shadow: [1, 2],
      material: new THREE.MeshBasicMaterial(),
    });
    const C = new THREE.PerspectiveCamera(fov, asp, 0.12, 9000);
    let refaits = 0;
    let dessines = 0;
    const pl = new Float32Array(24);
    for (let i = 0; i < 700; i++) {
      C.position.set(i * 0.05 - 20, 1.6, i * 0.03);
      C.rotation.set(Math.sin(i * 0.05) * 0.3, i * 0.011 + Math.sin(i * 0.3) * 0.02, 0, 'YXZ');
      C.updateMatrixWorld();
      const v0 = S.vue[0].instanceMatrix.version + S.vue[1].instanceMatrix.version;
      S.vise(C);
      refaits += S.vue[0].instanceMatrix.version + S.vue[1].instanceMatrix.version !== v0;
      plans(C, pl);
      const a = lus(S.vue[0]);
      const b = lus(S.vue[1]);
      assert.equal(a.size + b.size, S.vue[0].count + S.vue[1].count, 'un objet est là deux fois');
      dessines += a.size + b.size;
      I.forEach((o, k) => {
        const q = k * 4;
        const s = S.sph;
        if (dedans(pl, s[q], s[q + 1], s[q + 2], s[q + 3])) {
          const n = Math.fround(o.x).toFixed(3) + '/' + Math.fround(o.z).toFixed(3);
          assert.ok(a.has(n) || b.has(n), `objet ${k} oublié à l’image ${i}`);
        }
      });
    }

    assert.ok(refaits < 500, 'la liste ne se refait pas à chaque image');
    assert.ok(
      dessines / 700 < I.length * (asp < 1 ? 0.28 : 0.42),
      `trop d’objets dessinés : ${(dessines / 700) | 0}`,
    );
    assert.equal(S.vue[0].layers.mask, 1);
    assert.equal(S.omb[1].layers.mask, 1 << 2);
    assert.equal(S.omb[2].layers.mask, 1 << 3);
  }
});
test('les ombres prennent tout ce qui est dans le champ du soleil, même derrière le joueur', () => {
  const I = items();
  const S = new Semis(P(), geo(), I, { shadow: [1], material: new THREE.MeshBasicMaterial() });
  const c = new THREE.OrthographicCamera(-100, 100, 100, -100, 0, 420);
  c.position.set(120, 150, 60);
  c.lookAt(0, 0, 0);
  c.updateMatrixWorld();
  c.updateProjectionMatrix();
  S.ombre(1, c);
  const pl = plans(c);
  const n = I.filter((o, k) => dedans(pl, ...S.sph.subarray(k * 4, k * 4 + 4))).length;
  assert.ok(n > 20 && n < 500);
  assert.equal(S.omb[1].count, n);
  S.ombre(2, c);
});
test('le modèle de loin ne sert que là où il ne se distingue plus', () => {
  assert.ok(Math.abs(portee(0.045, 1080, 60) - 42) < 1);
  assert.ok(portee(0.045, 1065, 80) > 25);
});
