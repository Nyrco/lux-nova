// Essai : les habitants et leurs gestes.

import * as THREE from 'three';
import { loadGens, Folk, dress, hold, PART, beastLook } from './world/people.js';
export default async function ({ P, G }) {
  const t0 = performance.now();
  const gens = await loadGens();
  const F = (window.F = new Folk(P, gens, 1));
  console.log('gens', Math.round(performance.now() - t0), 'ms');
  G.uSeason.value.set(0, 0, 0, 1);
  const tool = {
    taille: 'MALLET',
    pelle: 'SHOVEL',
    pioche: 'PICK',
    gache: 'HOE',
    pose: 'TROWEL',
    equarrit: 'AXE',
    forge: 'HAMMER',
    cheville: 'HAMMER',
    porte: 'BASKET',
    seau: 'BUCKET',
    procession: 'CANDLE',
    crosse: 'CROZIER',
    benit: 'CROZIER',
    toucheur: 'ROD',
    baton: 'STAFF',
  };
  window.sheet = (names, nombre = 6, dx = 1.7, dz = 3) => {
    const r = (() => {
      let s = 7;
      return () => (s = (s * 16807) % 2147483647) / 2147483647;
    })();
    window.A = [];
    names.forEach((name, j) => {
      for (let i = 0; i < nombre; i++) {
        const b = name.includes(':');
        const k = b
          ? beastLook(name.split(':')[0], r)
          : dress(
              /crosse|benit/.test(name)
                ? 'eveque'
                : name === 'procession'
                  ? 'moine'
                  : i === 0 && /repos|flane|parle|seau|prie/.test(name)
                    ? 'femme'
                    : name === 'montre'
                      ? 'maitre'
                      : 'macon',
              r,
            );
        const p = {
          ...k,
          x: (i - (nombre - 1) / 2) * (b ? 3.4 : dx),
          y: -0.9,
          z: -j * dz,
          a: 0,
          clip: name,
          c1: name,
          c0: name,
          t1: i / nombre,
          t0: i / nombre,
          mix: 1,
        };
        if (!b && !/crosse|benit/.test(name)) {
          hold(p, PART[tool[name]]);
        }

        A.push(p);
      }
    });
  };

  window.show = async (v) => {
    cam.set(v.cam);
    cam.update(0.001);
    P.camera.updateMatrixWorld();
    F.begin();
    for (const p of A) {
      F.put({ ...p, a: v.turn || 0 });
    }

    F.end();
    return view(v);
  };
}
