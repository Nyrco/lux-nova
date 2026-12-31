/**
 * Le réseau coupe pendant qu'on ouvre le jeu : il doit s'ouvrir quand même. CAS=0,1,2,3 node
 * tools/tel.mjs tools/reseau.mjs legere 300 400 .3 (deux moitiés : 0,1,2,3 et 4,5,6,7)
 */
const dodo = (ms) => new Promise((r) => setTimeout(r, ms));
const QUOI = /assets\/(gens|peaux|matieres|ciel)/;
export default async (c) => {
  const { cx, T, port, b } = c;
  await c.p.close();
  let bon = 0;
  let tout = 0;
  const essai = async (nom, prepare, suite) => {
    const x = await b.newContext({ viewport: { width: 300, height: 400 }, deviceScaleFactor: 0.3 });
    const p = await x.newPage();
    const N = {};
    p.on('request', (r) => {
      const k = new URL(r.url()).pathname;
      N[k] = (N[k] || 0) + 1;
    });
    tout++;
    let r;
    try {
      await prepare(p);
      await p.goto(`http://localhost:${port}/index.html?q=${process.env.Q || 'minime'}`, {
        waitUntil: 'commit',
      });
      r = await suite(p, N);
    } catch (e) {
      r = String(e.message).split('\n')[0].slice(0, 120);
    }

    if (r === true) {
      bon++;
    }

    T((r === true ? 'bon  ' : 'NON  ') + nom + (r === true ? '' : ' : ' + JSON.stringify(r)));
    await x.close();
  };

  const ouvert = (p, ms = 16000) =>
    p.waitForFunction(() => window.__ready, null, { timeout: ms }).then(() => true);
  const vu = (p, ms = 9000) =>
    p.waitForSelector('.coupure button', { timeout: ms }).then(() => p.textContent('.coupure p'));
  const touche = (p) => p.evaluate(() => document.querySelector('.coupure button').click());
  const CAS = [
    [
      'les gens manquent trois fois, puis arrivent',
      (p) => {
        let n = 0;
        return p.route(/gens\.json/, (r) => (++n < 4 ? r.abort() : r.continue()));
      },
      async (p) => {
        const t = await vu(p);
        return (/réseau/.test(t) && (await ouvert(p)) && !(await p.$('.coupure'))) || t;
      },
    ],
    [
      'plus de réseau du tout, puis un doigt sur « Réessayer »',
      (p) => {
        p.mort = 1;
        return p.route(QUOI, (r) =>
          p.mort && !/chemin/.test(r.request().url()) ? r.abort() : r.continue(),
        );
      },
      async (p, N) => {
        await vu(p);
        await dodo(7600);
        if (await p.evaluate(() => window.__ready)) {
          return 'ouvert sans réseau';
        }

        p.mort = 0;
        const n = Object.values(N).reduce((a, b) => a + b, 0);
        await dodo(1500);
        if (Object.values(N).reduce((a, b) => a + b, 0) !== n) {
          return 'il insiste sans fin';
        }

        await touche(p);
        await ouvert(p);
        const deux = Object.entries(N).filter(([k, v]) => /chemin/.test(k) && v > 1);
        return !deux.length || deux;
      },
    ],
    [
      'un fichier ne répond jamais',
      (p) => {
        let n = 0;
        return Promise.all([
          p.route(/gens\.json/, (r) => ++n > 1 && r.continue()),
          p.addInitScript(() => {
            window.__silence = 1;
          }),
          p.route(/core\/reseau\.js/, async (r) => {
            const q = await r.fetch();
            await r.fulfill({
              response: q,
              body: (await q.text()).replace('seconde: 1000', 'seconde: 200'),
            });
          }),
        ]);
      },
      (p) => ouvert(p),
    ],
    [
      'un fichier arrive coupé en deux',
      (p) => {
        let n = 0;
        return p.route(/gens\.json/, async (r) => {
          if (++n > 1) {
            return r.continue();
          }

          const q = await r.fetch();
          const t = await q.text();
          await r.fulfill({
            status: 200,
            contentType: 'application/json',
            body: t.slice(0, t.length >> 1),
          });
        });
      },
      (p) => ouvert(p),
    ],
    [
      'un module du jeu se perd',
      (p) => {
        p.mort = 1;
        return p.route(/world\/crowd\.js/, (r) => (p.mort ? r.abort() : r.continue()));
      },
      async (p) => {
        const t = await vu(p);
        p.mort = 0;
        await touche(p);
        return (await ouvert(p)) && /réseau/.test(t);
      },
    ],
    [
      'les polices n’existent pas : on s’en passe',
      (p) => p.route(/fontes\.json/, (r) => r.fulfill({ status: 404, body: '' })),
      (p) => ouvert(p),
    ],
    [
      'les nuages photographiés n’existent pas : ceux du calcul les remplacent',
      (p) => p.route(/assets\/ciel/, (r) => r.fulfill({ status: 404, body: '' })),
      async (p) =>
        (await ouvert(p)) &&
        (await p.evaluate(
          () => jeu.monde.rendu.sky.nuages === false && jeu.monde.rendu.sky.calcul() === 1,
        )),
    ],
    [
      'une matière n’existe pas : on s’en passe',
      (p) => p.route(/matieres\/pave/, (r) => r.fulfill({ status: 404, body: '' })),
      (p) => ouvert(p),
    ],
  ];
  for (const i of (process.env.CAS || '0,1,2,3,4,5,6,7').split(',')) {
    await essai(...CAS[i]);
  }

  T(`${bon} sur ${tout}`);
  void cx;
};
