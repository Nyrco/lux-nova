// Le jeu dans un cadre isolé, avec une politique de sécurité semblable à celle de la page en ligne
// : on y joue vraiment un début de partie. Usage : node tools/stricte.mjs [q]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { jouer } from './partie.mjs';
import { liste } from './liste.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const q = process.argv[2] || 'essai';
const root = path.resolve('.');
const T0 = Date.now();
const T = (...m) => console.log(((Date.now() - T0) / 1000).toFixed(1), ...m);
const ty = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webp': 'image/webp',
};
const bons = new Set(liste());
const dors = (ms) => new Promise((r) => setTimeout(r, ms));
const CSP =
  "default-src 'none'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src data: blob: 'self'; media-src data: blob: 'self'; font-src data: 'self'; connect-src 'self'; worker-src 'self' blob:; form-action 'none'; base-uri 'none'";
const absents = [];
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/cadre') {
    res.writeHead(200, { 'content-type': 'text/html' });
    return res.end(
      `<!DOCTYPE html><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}</style><iframe sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms" src="/index.html?q=${q}"></iframe>`,
    );
  }

  const f = p.slice(1);
  if (!bons.has(f)) {
    if (!/favicon/.test(f)) {
      absents.push(f);
    }

    res.writeHead(404);
    return res.end();
  }

  res.writeHead(200, {
    'content-type': ty[path.extname(f)] || 'text/plain',
    'content-security-policy': CSP,
  });
  fs.createReadStream(path.join(root, f)).pipe(res);
});
await new Promise((r) => srv.listen(0, r));
const port = srv.address().port;
const b = await chromium.launch({
  args: [
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
const c = await b.newContext({ viewport: { width: 400, height: 700 } });
const pg = await c.newPage();
const mots = [];
pg.setDefaultTimeout(90000);
pg.on('console', (m) => {
  if (
    /error|warning/.test(m.type()) &&
    !/GPU stall|GL Driver|favicon|escape its sandboxing/.test(m.text())
  ) {
    mots.push(m.type() + ' ' + m.text().slice(0, 260));
  }
});
pg.on('pageerror', (e) => mots.push('PAGEERROR ' + e.message));
await c.addInitScript(() => {
  addEventListener('securitypolicyviolation', (e) =>
    console.error('CSP ' + e.violatedDirective + ' ' + e.blockedURI),
  );
  if (parent !== self) {
    const D = new Map();
    const hot = {
      snapshot: (f) => {
        self.__photo = f;
      },
      ready: (f) => setTimeout(() => f({}), 30),
    };
    self.claude = {
      hot,
      use: async (k) =>
        k === 'db'
          ? {
              collection: (p) => {
                if (p !== 'data/users/u_x') {
                  throw new Error('collection ' + p);
                }

                return {
                  limit: () => ({
                    get: async () => ({
                      docs: [...D].map(([id, x]) => ({ id, exists: true, data: () => x })),
                    }),
                  }),
                  doc: (id) => ({
                    set: async (x) => {
                      D.set(id, x);
                    },
                  }),
                };
              },
            }
          : k === 'user'
            ? { id: async () => 'u_x' }
            : null,
    };
    self.__D = D;
    for (const k of ['alert', 'confirm', 'prompt', 'print', 'open']) {
      self[k] = () => {
        console.error('appel interdit : ' + k);
      };
    }
  }
});
let fr;
const ouvre = async () => {
  await pg.goto(`http://localhost:${port}/cadre`);
  for (;;) {
    fr = pg.frames().find((f) => /index/.test(f.url()));
    if (fr) {
      break;
    }

    await dors(50);
  }

  await fr.waitForFunction(
    () => window.__ready || /pas pu ouvrir/.test(document.body.innerText),
    null,
    { timeout: 90000 },
  );
  T(
    'prêt :',
    await fr.evaluate(
      `(document.querySelector('#titre')||document.body).innerText.replace(/\\s+/g,' ')`,
    ),
  );
};

const relais = { evaluate: (...a) => fr.evaluate(...a) };
const W = await jouer({
  p: relais,
  ev: (a) => fr.evaluate(a),
  T,
  ouvre,
  dors,
  photo: async (f) => {
    await pg.screenshot({ path: f });
  },
});
await W.entre();
const r = await W.joue({ cond: (e, R, J) => e.sc >= 1 && e.quoi === 'dit', max: 45 });
T('scène suivante atteinte :', r.txt || r.quoi, 'temps', r.t);
await fr.evaluate('jeu.garder(true)');
await dors(400);
T(
  'fiches en ligne :',
  await fr.evaluate(`[...__D].map(([k,v])=>k+' '+JSON.stringify(v).length).join(', ')`),
  '; copie à chaud',
  await fr.evaluate(`JSON.stringify(__photo()).length`),
);
T(
  absents.length
    ? 'FICHIERS ABSENTS ' + [...new Set(absents)]
    : 'tous les fichiers demandés sont dans la liste',
);
T(
  mots.length
    ? 'MESSAGES ' + [...new Set(mots)].slice(0, 12).join('\n  ')
    : 'aucune erreur, aucun blocage',
);
await b.close();
srv.close();
process.exit(mots.length || absents.length ? 1 : 0);
