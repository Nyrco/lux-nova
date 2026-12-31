/** Images de l'interface seule : node tools/ui.mjs sortie largeur hauteur etats… */
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [, , out, w, h, ...E] = process.argv;
const port = 9400 + Math.floor(Math.random() * 90);
const srv = await serve(port);
const b = await chromium.launch();
const p = await (
  await b.newContext({
    viewport: { width: +w, height: +h },
    deviceScaleFactor: +(process.env.DPR || 1),
    hasTouch: +w < 900,
    isMobile: +w < 900,
  })
).newPage();
p.on('pageerror', (e) => console.log('[ERREUR]', e.message.slice(0, 300)));
p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 200)));
for (const e of E) {
  await p.goto(`http://localhost:${port}/dev_ui.html?e=${e}&f=${process.env.FOND || ''}`);
  await p.waitForFunction('window.__ready');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}_${e}.png` });
}

await b.close();
srv.close();
