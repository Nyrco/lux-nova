/** Mémoire graphique réservée par le jeu, mesurée à la source : chaque texImage / texStorage / bufferData / renderbufferStorage et chaque suppression.
 *  node tools/memoire.mjs [q] [largeur hauteur dpr] ; PAR='{"H":24,…}' pour reprendre une partie à cet édifice ; ETAPES=1 pour suivre un aller-retour titre, partie, titre. */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [, , q = 'moyenne', w = 393, h = 852, dpr = 3] = process.argv;
const port = 8900 + Math.floor(Math.random() * 90);
export const compteur = () => {
  const O = {
    RGBA8: 4,
    SRGB8_ALPHA8: 4,
    RGB8: 4,
    RGBA16F: 8,
    RGBA32F: 16,
    R8: 1,
    RG8: 2,
    R16F: 2,
    RG16F: 4,
    R32F: 4,
    RG32F: 8,
    R11F_G11F_B10F: 4,
    RGB10_A2: 4,
    DEPTH_COMPONENT16: 2,
    DEPTH_COMPONENT24: 4,
    DEPTH_COMPONENT32F: 4,
    DEPTH24_STENCIL8: 4,
    R32UI: 4,
    RGBA32UI: 16,
    RGBA8UI: 4,
    RGBA: 4,
    RGB: 4,
    RED: 1,
    ALPHA: 1,
    LUMINANCE: 1,
  };
  const C = WebGL2RenderingContext.prototype;
  const par = {};
  for (const k in O) {
    if (C[k] !== undefined) {
      par[C[k]] = [k, O[k]];
    }
  }

  const M = (window.__mem = { ctx: [], max: 0, tot: 0 });
  const bouge = (R, k, n) => {
    const v = R.get(k) || 0;
    M.tot += n - v;
    R.set(k, n);
    if (M.tot > M.max) {
      M.max = M.tot;
    }
  };

  const vieux = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, a) {
    const g = vieux.call(this, t, a);
    if (g && t === 'webgl2' && !g.__suivi) {
      g.__suivi = 1;
      suivre(g, this);
    }

    return g;
  };

  function suivre(g, cv) {
    const tex = new Map();
    const buf = new Map();
    const ren = new Map();
    const nom = new Map();
    const lie = {};
    const unit = {};
    let au = 0;
    let bv = {};
    let vao = null;
    let rb = null;
    const ibo = new Map();
    M.ctx.push({ g, cv, tex, buf, ren, nom });
    const dis = (n, f) => {
      const o = g[n];
      g[n] = function (...a) {
        const r = o.apply(g, a);
        f(a, r);
        return r;
      };
    };

    const T = (t) =>
      (unit[au] || {})[
        t === g.TEXTURE_2D || t === g.TEXTURE_3D || t === g.TEXTURE_2D_ARRAY
          ? t
          : g.TEXTURE_CUBE_MAP
      ];
    dis('activeTexture', (a) => {
      au = a[0];
    });
    dis('bindTexture', (a) => {
      (unit[au] ||= {})[a[0]] = a[1];
    });
    dis('bindBuffer', (a) => {
      if (a[0] === g.ELEMENT_ARRAY_BUFFER) {
        ibo.set(vao, a[1]);
      } else {
        bv[a[0]] = a[1];
      }
    });
    dis('bindVertexArray', (a) => {
      vao = a[0];
    });
    dis('bindRenderbuffer', (a) => {
      rb = a[1];
    });
    const px = (f, W, H, D = 1) => {
      const p = par[f] || ['?' + f, 4];
      return [p[0], p[1] * W * H * D];
    };

    dis('texStorage2D', (a) => {
      const t = T(a[0]);
      let s = 0;
      let W = a[3];
      let H = a[4];
      let n = '';
      for (let i = 0; i < a[1]; i++) {
        const r = px(a[2], Math.max(1, W >> i), Math.max(1, H >> i));
        const bl = { 0x93b2: 5, 0x93b4: 6, 0x93d2: 5, 0x93d4: 6 }[a[2]];
        n = bl ? `ASTC ${bl}×${bl}` : r[0];
        s += bl
          ? Math.ceil(Math.max(1, W >> i) / bl) * Math.ceil(Math.max(1, H >> i) / bl) * 16
          : r[1];
      }

      nom.set(t, `texture ${n} ${W}×${H}${a[1] > 1 ? ' mip' : ''}`);
      bouge(tex, t, s);
    });
    dis('texStorage3D', (a) => {
      const t = T(a[0]);
      const r = px(a[2], a[3], a[4], a[5]);
      nom.set(t, `texture 3D ${r[0]} ${a[3]}×${a[4]}×${a[5]}${a[1] > 1 ? ' mip' : ''}`);
      let s = r[1] * (a[1] > 1 ? 4 / 3 : 1);
      const bl = { 0x93b2: 5, 0x93b4: 6, 0x93d2: 5, 0x93d4: 6 }[a[2]];
      if (bl) {
        s = 0;
        for (let i = 0; i < a[1]; i++) {
          s +=
            Math.ceil(Math.max(1, a[3] >> i) / bl) *
            Math.ceil(Math.max(1, a[4] >> i) / bl) *
            16 *
            a[5];
        }

        nom.set(t, `texture 3D ASTC ${bl}×${bl} ${a[3]}×${a[4]}×${a[5]} mip`);
      }

      bouge(tex, t, s);
    });
    dis('texImage2D', (a) => {
      const t = T(a[0]);
      let W = a[3];
      let H = a[4];
      if (a.length < 9) {
        const s = a[5];
        W = s?.width || s?.videoWidth || 0;
        H = s?.height || 0;
      }

      const r = px(a[2], W, H);
      if (a[1] === 0) {
        nom.set(t, `texture ${r[0]} ${W}×${H}`);
        bouge(tex, t, r[1]);
      } else {
        bouge(tex, t, (tex.get(t) || 0) + r[1]);
      }
    });
    dis('texImage3D', (a) => {
      const t = T(a[0]);
      const r = px(a[2], a[3], a[4], a[5]);
      nom.set(t, `texture 3D ${r[0]} ${a[3]}×${a[4]}×${a[5]}`);
      bouge(tex, t, r[1]);
    });
    dis('generateMipmap', (a) => {
      const t = T(a[0]);
      if (!/mip/.test(nom.get(t) || '')) {
        bouge(tex, t, ((tex.get(t) || 0) * 4) / 3);
        nom.set(t, (nom.get(t) || '') + ' mip');
      }
    });
    dis('bufferData', (a) => {
      const b = a[0] === g.ELEMENT_ARRAY_BUFFER ? ibo.get(vao) : bv[a[0]];
      let n = typeof a[1] === 'number' ? a[1] : a[1]?.byteLength || 0;
      if (a.length > 4 && a[4]) {
        n = a[4] * a[1].BYTES_PER_ELEMENT;
      }

      nom.set(
        b,
        a[0] === g.ELEMENT_ARRAY_BUFFER ? 'indices' : a[0] === g.UNIFORM_BUFFER ? 'ubo' : 'sommets',
      );
      bouge(buf, b, n);
    });
    dis('renderbufferStorage', (a) => {
      const r = px(a[1], a[2], a[3]);
      nom.set(rb, `cible ${r[0]} ${a[2]}×${a[3]}`);
      bouge(ren, rb, r[1]);
    });
    dis('renderbufferStorageMultisample', (a) => {
      const r = px(a[2], a[3], a[4]);
      nom.set(rb, `cible ${r[0]} ${a[3]}×${a[4]} ×${a[1]} échantillons`);
      bouge(ren, rb, r[1] * Math.max(1, a[1]));
    });
    for (const [n, R] of [
      ['deleteTexture', tex], ['deleteBuffer', buf], ['deleteRenderbuffer', ren],
    ]) {
      dis(n, (a) => {
        if (a[0] && R.has(a[0])) {
          bouge(R, a[0], 0);
          R.delete(a[0]);
          nom.delete(a[0]);
        }
      });
    }
  }

  window.__bilan = (det = 14) =>
    M.ctx.map((c) => {
      const s = (R) => [...R.values()].reduce((a, b) => a + b, 0) / 1048576;
      const L = {};
      for (const R of [c.tex, c.ren]) {
        for (const [k, v] of R) {
          const n = c.nom.get(k) || '?';
          L[n] ||= [0, 0];
          L[n][0]++;
          L[n][1] += v / 1048576;
        }
      }

      const B = {};
      for (const [k, v] of c.buf) {
        const n = c.nom.get(k);
        B[n] = (B[n] || 0) + v / 1048576;
      }

      const cv = (c.cv.width * c.cv.height * 4 * 3) / 1048576;
      return {
        toile: `${c.cv.width}×${c.cv.height}`,
        perdu: c.g.isContextLost(),
        textures: +s(c.tex).toFixed(1),
        cibles: +s(c.ren).toFixed(1),
        tampons: +s(c.buf).toFixed(1),
        toileMo: +cv.toFixed(1),
        total: +(s(c.tex) + s(c.ren) + s(c.buf) + cv).toFixed(1),
        nb: [c.tex.size, c.ren.size, c.buf.size],
        B,
        detail: Object.entries(L)
          .sort((a, b) => b[1][1] - a[1][1])
          .slice(0, det)
          .map(([n, [k, v]]) => `${v.toFixed(1)} Mo : ${k} × ${n}`),
      };
    });
};

if (process.argv[1].endsWith('memoire.mjs')) {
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
    hasTouch: true,
    isMobile: true,
  });
  const p = await cx.newPage();
  const t0 = Date.now();
  const T = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', ...a);
  p.setDefaultTimeout(240000);
  p.on('pageerror', (e) => T('[erreur]', e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') {
      T('[console]', m.text().slice(0, 300));
    }
  });
  await p.addInitScript(compteur);
  const cdp = await cx.newCDPSession(p);
  const etat = async (nom, det = 0) => {
    await p.evaluate('gc()').catch(() => {});
    const r = await p.evaluate(`__bilan(${det || 14})`);
    const t = await cdp.send('Runtime.getHeapUsage');
    const rss = execSync(
      'ps -eo rss,args | grep -E "chrome.*--type=(renderer|gpu-process)" | grep -v grep',
    )
      .toString()
      .trim()
      .split('\n')
      .map((l) => [/gpu-process/.test(l) ? 'gpu' : 'page', Math.round(parseInt(l) / 1024)])
      .filter((x) => x[1] > 120);
    for (const c of r) {
      T(
        nom,
        c.toile,
        'GRAPHIQUE',
        c.total,
        'Mo = textures',
        c.textures,
        '+ cibles',
        c.cibles,
        '+ tampons',
        c.tampons,
        '+ toile',
        c.toileMo,
        '; objets',
        c.nb.join('/'),
        c.perdu ? 'PERDU' : '',
        '; pic',
        Math.round((await p.evaluate('__mem.max')) / 1048576),
      );
      if (det) {
        console.log('   ', JSON.stringify(c.B));
        c.detail.forEach((l) => console.log('    ' + l));
      }
    }

    T(
      '   mémoire de la page : tas',
      Math.round(t.usedSize / 1048576),
      'Mo, tableaux',
      Math.round((t.backingStorageSize || 0) / 1048576),
      'Mo ; processus',
      JSON.stringify(rss),
    );
  };

  await p.goto(`http://localhost:${port}/index.html?q=${q}`);
  await p.waitForFunction('window.__ready||/pas pu ouvrir/.test(document.body.innerText)', null, {
    timeout: 240000,
  });
  await p.evaluate('jeu.regle=()=>{}');
  await etat('titre', 40);
  if (process.env.ETAPES) {
    const { default: suite } = await import('./memoire_suite.mjs');
    await suite({ p, etat, T });
  }

  await b.close();
  srv.close();
  process.exit(0);
}
