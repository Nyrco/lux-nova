// Captures d'écran sans tête. Usage : node tools/shot.mjs page.html sortie.png "code JS à évaluer"
// [largeur hauteur] [frames]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
export async function open(
  page,
  { w = 1280, h = 720, dpr = 1, log = true, port = 8100 + Math.floor(Math.random() * 800) } = {},
) {
  const srv = await serve(port);
  const b = await chromium.launch({
    args: [
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required',
    ],
  });
  const p = await b.newPage({
    viewport: { width: w, height: h },
    deviceScaleFactor: dpr,
    ...(process.env.TACT ? { hasTouch: true, isMobile: true } : {}),
  });
  const errs = [];
  p.on('console', (m) => {
    const t = m.text();
    if (/GPU stall|GL Driver Message|ReadPixels/.test(t)) {
      return;
    }

    if (m.type() === 'error') {
      errs.push(t);
    }

    if (log) {
      console.log('[' + m.type() + ']', t.slice(0, 2500));
    }
  });
  p.on('pageerror', (e) => {
    errs.push(e.message);
    console.log('[pageerror]', (e.stack || e.message).slice(0, 1500));
  });
  await p.goto(`http://localhost:${port}/${page}`);
  return {
    p,
    b,
    srv,
    errs,
    close: async () => {
      await b.close();
      srv.close();
    },
  };
}

if (process.argv[1].endsWith('shot.mjs')) {
  const [, , page, out, code, w, h] = process.argv;
  const t0 = Date.now();
  const s = await open(page, { w: +w || 1280, h: +h || 720 });
  await s.p.waitForFunction('window.__ready', null, { timeout: 100000 });
  const t1 = Date.now();
  if (code) {
    const r = await s.p.evaluate(code);
    if (r !== undefined) {
      console.log(typeof r === 'string' ? r : JSON.stringify(r));
    }
  }

  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  await s.p.screenshot({ path: out, timeout: 240000 });
  console.log('chargement', t1 - t0, 'ms ; total', Date.now() - t0, 'ms');
  await s.close();
}
