// Ouvre la page et raconte son chargement. Usage : node tools/etat.mjs [secondes] [q]
import { open } from './shot.mjs';
const [, , sec = 40, q = 'essai'] = process.argv;
const s = await open(`index.html?q=${q}`, { w: 640, h: 360, log: true });
const t0 = Date.now();
let avant = '';
while (Date.now() - t0 < sec * 1000) {
  const e = await Promise.race([
    s.p
      .evaluate(
        '(window.__ready?"PRÊT ":"")+(document.querySelector("#chargement,.chargement")||document.body).innerText.slice(0,160).replace(/\\n+/g," | ")',
      )
      .catch((e) => 'err ' + e.message.slice(0, 120)),
    new Promise((r) => setTimeout(() => r('(occupé)'), 4000)),
  ]);
  if (e !== avant) {
    console.log(((Date.now() - t0) / 1000).toFixed(1), e);
  }

  avant = e;
  if (/^PRÊT/.test(e)) {
    break;
  }

  await new Promise((r) => setTimeout(r, 500));
}

if (s.errs.length) {
  console.log(
    'ERREURS',
    s.errs.map((e) => e.slice(0, 1500)),
  );
}

await s.close();
process.exit(0);
