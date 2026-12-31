// Essai : le terrain, la ville et le chantier ensemble.

import * as THREE from 'three';
import { buildPlan } from './arch/plan.js';
import { Building } from './arch/building.js';
import { craftMaterial } from './gfx/materials.js';
import { glassMaterials, glassTextures, GL } from './arch/glass.js';
import { Terrain, DIG } from './world/terrain.js';
import { Town, oldChurch, oldRoof } from './world/town.js';
import { Trees } from './world/trees.js';
import { Works } from './world/works.js';
import { Trenches, Yard, Fill } from './world/site.js';
import { loadGens, Folk } from './world/people.js';
import { Crowd } from './world/crowd.js';
import { Fx } from './world/fx.js';
export default async function ({ P, stone, S, G }) {
  const T0 = performance.now();
  const lap = (n) => {
    const t = performance.now();
    console.log(n, Math.round(t - lap.t), 'ms');
    lap.t = t;
  };

  lap.t = T0;
  P.scene.children
    .filter((element) => element.geometry?.type === 'PlaneGeometry')
    .forEach((o) => P.remove(o));
  const d = new THREE.DataTexture(
    new Float32Array(4).fill(1),
    1,
    1,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  d.needsUpdate = true;
  DIG.tDig.value = d;
  const craft = craftMaterial();
  const gm = glassMaterials();
  const mats = { stone, craft, glass: gm.main, tint: gm.tint };
  const [a, b] = glassTextures(P.renderer, 'bleu', 1163);
  GL.tL.value = a;
  GL.tR.value = b;
  window.GL = GL;
  lap('verre');
  if (!/nocath/.test(location.search)) {
    const plan = buildPlan({});
    const B = new Building(P, mats, plan);
    window.B = B;
    await B.generate();
    const ids = [...new Set(B.items.map((i) => i.p.o))];
    window.ids = ids;
    window.all = (p = 1, f = null) => {
      for (const i of ids) {
        if (!f || f(i)) {
          B.set(i, p, 0.02);
        }
      }
    };

    all(1);
    lap('cathédrale');
    S.uLab.value.set(-6.25 * (plan.D.naveD + 2), 0, 5.4, 1);
  }

  window.terrain = new Terrain(P);
  lap('terrain');
  const town = new Town(P, mats);
  for (const _ of town.build()) {
  }

  lap('ville');
  console.log('maisons', town.count);
  const tr = new Trees(P, 1, town.placed);
  lap('arbres');
  console.log('arbres', JSON.stringify(tr.count));
  if (/old/.test(location.search)) {
    for (const [p, x] of [['est', -26], ['ouest', -50]]) {
      addStone(oldChurch(p).finish(), x, 0, 0);
      const m = new THREE.Mesh(oldRoof(p).finish().geo, craft);
      town.fix(m, { geo: m.geometry }, x, 0, 0, 0, 2);
      P.add(m, { shadow: [0, 1, 2] });
    }
  }

  if (/works/.test(location.search)) {
    const W = new Works(P, B, craft);
    window.W = W;
    lap('ouvrages');
    W.wheel = true;
    window.state = (o, goals = [], nombre = 60, sp = 3) => {
      for (const i of ids) {
        B.set(i, o[i] ?? 0, 0.004);
      }

      W.strike = {};
      for (const i of ids) {
        W.strike[i] = o['*' + i] ?? 1;
      }

      for (let i = 0; i < nombre; i++) {
        W.update(0.1, sp, goals);
      }
    };
  }

  if (/site/.test(location.search)) {
    const Q = (window.Q = {
      tr: new Trenches(P, B),
      yard: new Yard(P, B, mats),
      fill: new Fill(P, B.plan.D),
    });
    lap('chantier');
    console.log('fosse', Q.tr.tris);
    window.stock = (v, h = {}) => {
      const has = {
        loge: 1,
        traits: 1,
        charpente: 1,
        forge: 1,
        verrerie: 1,
        chaux: 1,
        hotel: 1,
        etable: 1,
        puits: 1,
        ...h,
      };
      for (let i = 0; i < 40; i++) {
        Q.yard.update(
          0.2,
          { pierre: v, moellon: v, bois: v, chaux: v, sable: v, fer: v, plomb: v, verre: v },
          has,
        );
      }
    };
  }

  if (/foule/.test(location.search)) {
    const F = new Folk(P, await loadGens(), 1);
    const C = (window.C = new Crowd(P, F, { B, W, yard: Q.yard, tr: Q.tr, fill: Q.fill }, 1));
    lap('foule');
    window.people = (o, sec = 0) => {
      const c = {
        works: [],
        has: {
          loge: 1,
          traits: 1,
          charpente: 1,
          forge: 1,
          verrerie: 1,
          chaux: 1,
          hotel: 1,
          etable: 1,
          puits: 1,
        },
        night: 0,
        staff: {},
        carts: 4,
        digs: [],
        open: null,
        ...o,
      };
      cam.update(0.001);
      P.camera.updateMatrixWorld();
      C.update(0.02, { ...c, now: 1 });
      for (let i = 0; i < sec * 20; i++) {
        W.update(0.05, 1, window.goals || []);
        C.update(0.05, c);
      }

      window.crowdCtx = c;
      return [C.A.length, F.count];
    };
  }

  if (/fx/.test(location.search)) {
    window.FX = new Fx(P, town, 1);
    for (const k of ['forge', 'verrerie', 'chaux']) {
      FX.setSmoke(k, 1);
    }

    FX.setSmoke('ville', 0.7);
    window.meteo = (o, n = 0) =>
      FX.update(0.016, { pluie: 0, neige: 0, feuilles: 0, vent: 1, dir: 0.4, ...o }, n);
    meteo({});
    lap('effets');
  }

  G.uSeason.value.set(0, 0, 0, 1);
  window.season = (n, w, au, v) => G.uSeason.value.set(n, w, au, v);
  if (!/noprobe/.test(location.search)) {
    P.initProbes({ min: { x: -76, y: -1.5, z: -27 }, max: { x: 52, y: 47, z: 27 } });
  }
}
