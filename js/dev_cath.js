// Essai : l'église seule, à n'importe quel moment de sa construction.

import { buildPlan } from './arch/plan.js';
import { Building } from './arch/building.js';
import { craftMaterial } from './gfx/materials.js';
import { glassMaterials, glassTextures, GL } from './arch/glass.js';
export default async function ({ P, stone, S }) {
  let t = performance.now();
  const [a, b] = glassTextures(P.renderer, 'bleu', 1163);
  GL.tL.value = a;
  GL.tR.value = b;
  window.GL = GL;
  console.log('cartons', Math.round(performance.now() - t), 'ms');
  t = performance.now();
  const gm = glassMaterials();
  const plan = buildPlan({});
  const B = new Building(P, { stone, craft: craftMaterial(), glass: gm.main, tint: gm.tint }, plan);
  window.B = B;
  await B.generate();
  console.log('génération', Math.round(performance.now() - t), 'ms', JSON.stringify(B.stats()));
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
  S.uLab.value.set(-W0(plan), 0, 5.4, 1);
  if (!/noprobe/.test(location.search)) {
    P.initProbes({ min: { x: -76, y: -1.5, z: -27 }, max: { x: 52, y: 47, z: 27 } });
  }
}

const W0 = (plan) => 6.25 + 6.25 * (plan.D.naveD + 1);
