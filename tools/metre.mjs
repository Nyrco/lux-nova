// Métré hors navigateur, mis en cache pour les essais de la simulation.
import fs from 'node:fs';
export async function metreNode(par) {
  const f = `.cache/metre_${par.H}_${par.naveD}.json`;
  fs.mkdirSync('.cache', { recursive: true });
  if (fs.existsSync(f)) {
    return JSON.parse(fs.readFileSync(f));
  }

  globalThis.document ??= undefined;
  const { buildPlan } = await import('../js/arch/plan.js');
  const { Building } = await import('../js/arch/building.js');
  const { metre } = await import('../js/game/info.js');
  const P = { scene: { add() {} }, add() {}, addGlass() {} };
  const B = new Building(P, { stone: null, craft: null, glass: null, tint: null }, buildPlan(par));
  await B.generate();
  const o = metre(B);
  fs.writeFileSync(f, JSON.stringify(o));
  return o;
}

if (process.argv[1].endsWith('metre.mjs')) {
  const [H, n] = process.argv.slice(2).map(Number);
  console.log(JSON.stringify(await metreNode({ H, naveD: n })));
}
