// Plusieurs vues en un seul lancement : node tools/multi.mjs page prefixe "code1" "code2" ...
// (option W=,H=)
import { open } from './shot.mjs';
import fs from 'node:fs';
const [, , page, pre, ...codes] = process.argv;
const s = await open(page, {
  w: +process.env.W || 1280,
  h: +process.env.H || 720,
  dpr: +process.env.DPR || 1,
});
fs.mkdirSync('shots', { recursive: true });
const t0 = Date.now();
await s.p.waitForFunction('window.__ready', { timeout: 300000 });
console.log('prêt en', Date.now() - t0, 'ms');
for (let i = 0; i < codes.length; i++) {
  const t = Date.now();
  try {
    const r = await s.p.evaluate(codes[i]);
    if (r !== undefined && process.env.V) {
      console.log(JSON.stringify(r));
    }
  } catch (e) {
    console.log('ERREUR', e.message.slice(0, 600));
  }

  await s.p.screenshot({ path: `shots/${pre}${i + 1}.png`, timeout: 300000 });
  console.log(`shots/${pre}${i + 1}.png`, Date.now() - t, 'ms');
}

await s.close();
if (s.errs.length) {
  console.log('ERREURS CONSOLE:', s.errs.length);
}
