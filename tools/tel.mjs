/**
 * Ouvre la vraie page dans les conditions d'un téléphone et exécute un script : node tools/tel.mjs
 * script.mjs [q] [largeur hauteur dpr] ; FICHE=fichier.json pour poser une partie.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { serve } from './serve.mjs';
import { compteur } from './memoire.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [, , script, q = '', w = 393, h = 852, dpr = 1] = process.argv;
const port = 9200 + (process.pid % 700);
const t0 = Date.now();
const T = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', ...a);
const srv = await serve(port);
const b = await chromium.launch({
  args: [
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc',
  ],
});
const cx = await b.newContext({
  viewport: { width: +w, height: +h },
  deviceScaleFactor: +dpr,
  ...(process.env.SOURIS ? {} : { hasTouch: true, isMobile: true }),
});
const p = await cx.newPage();
p.setDefaultTimeout(150000);
const vu = {};
p.on('pageerror', (e) => {
  const k = (e.stack || e.message).slice(0, 500);
  if (!vu[k]) {
    T('[ERREUR]', k);
  }

  vu[k] = 1;
});
p.on('console', (m) => {
  const t = m.text().slice(0, 600);
  if (/GPU stall|GL Driver Message|ReadPixels/.test(t)) {
    return;
  }

  if ((m.type() === 'error' || process.env.LOG) && !vu[t]) {
    vu[t] = 1;
    T('[' + m.type() + ']', t);
  }
});
await p.addInitScript(compteur);
const page = process.env.PAGE || 'index.html';
const M = await import(path.resolve(script));
const ouvre = async (u = '') => {
  await p.goto(`http://localhost:${port}/${page}?${q ? 'q=' + q : ''}${u}`);
  await p.waitForFunction('window.__ready||/pas pu ouvrir/.test(document.body.innerText)', null, {
    timeout: 150000,
  });
};

const cdp = await cx.newCDPSession(p);
let code = 0;
try {
  await M.default({
    p,
    b,
    cx,
    cdp,
    T,
    ouvre,
    port,
    ev: (c) => p.evaluate(c),
    dors: (ms) => new Promise((r) => setTimeout(r, ms)),
    w: +w,
    h: +h,
    photo: async (f) => {
      fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true });
      await p.screenshot({ path: f, timeout: 90000 });
      T(f);
    },
  });
} catch (e) {
  code = 1;
  T('ÉCHEC', e.message.slice(0, 900));
  await p.screenshot({ path: 'shots/tel_echec.png', timeout: 60000 }).catch(() => {});
}

await b.close();
srv.close();
process.exit(code);
