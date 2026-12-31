/** Ce que coûte une image, passe par passe et matière par matière : ETATS=a.json,b.json node tools/tel.mjs tools/passes.mjs legere 360 666 2
 *  Compte toute l'image (ombres, sondes, vue, retouches), sur TOURS images, en tournant la tête d'un tour complet. */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { jouer } from './partie.mjs';
export default async (c) => {
  const { T, p } = c;
  const E = process.env;
  const tours = +(E.TOURS || 24);
  for (const f of E.ETATS.split(',')) {
    const s = JSON.parse(readFileSync(f));
    const W = await jouer(c, { ch: s.ch, sc: s.sc, s, propre: !E.SALE });
    await W.entre();
    for (
      let i = 0;
      i < 60 && (await p.evaluate(() => !!jeu.ui.pageOuverte || jeu.recit?.masque));
      i++
    ) {
      await p.evaluate(() => {
        if (jeu.ui.pageOuverte) {
          __T.pas();
        }
      });
      await W.avance(0.2);
      await new Promise((r) => setTimeout(r, 40));
    }

    await W.avance(0.6);
    const R = await p.evaluate(
      async ({ tours, ou }) => {
        const J = jeu;
        const M = J.monde;
        const P = M.rendu;
        const r = P.renderer;
        const m = J.joueur;
        const d = Math.round;
        if (ou) {
          m.libreA = false;
          [m.x, m.z] = ou;
          m.y = m.hauteur(m.x, m.z);
        }

        const passes = {};
        const mat = {};
        const cpu = {};
        const parObj = {};
        let nom = '?';
        const rd = r.render.bind(r);
        const bd = r.renderBufferDirect;
        const cible = () => {
          const t = r.getRenderTarget();
          if (!t) {
            return 'écran';
          }

          if (t === P.post.main) {
            return 'vue';
          }

          const i = P.casc.t.indexOf(t);
          return i >= 0
            ? 'ombre ' + i
            : P.probes && Object.values(P.probes).includes(t)
              ? 'sondes'
              : t.name || `retouches`;
        };

        r.render = (s, c) => {
          nom = s === P.scene ? cible() : 'plein écran';
          const i = r.info.render;
          const a = i.calls;
          const b = i.triangles;
          rd(s, c);
          const o = (passes[nom] ||= [0, 0, 0]);
          o[0]++;
          o[1] += i.calls - a;
          o[2] += i.triangles - b;
        };

        r.renderBufferDirect = function (cam, sc, g, ma, ob, gr) {
          const i = r.info.render;
          const a = i.calls;
          const b = i.triangles;
          bd.call(r, cam, sc, g, ma, ob, gr);
          if (nom === 'vue' || /ombre/.test(nom)) {
            const k = (nom === 'vue' ? '' : 'o ') + (ma.name || ob.name || ma.type);
            const o = (mat[k] ||= [0, 0]);
            o[0] += i.calls - a;
            o[1] += i.triangles - b;
            if (nom === 'vue') {
              const q = (parObj[ob.id] ||= [k, 0, ob]);
              q[1] += i.triangles - b;
            }
          }
        };

        const chrono = (o, k, n) => {
          const f = o[k];
          if (!f) {
            return;
          }

          o[k] = function (...a) {
            const t = performance.now();
            const v = f.apply(this, a);
            (cpu[n] ||= []).push(performance.now() - t);
            return v;
          };
        };

        chrono(M, 'ciel', 'ciel');
        chrono(J.recit, 'maj', 'recit');
        chrono(m, 'maj', 'marche');
        chrono(M, 'chantier', 'chantier');
        chrono(M, 'render', 'envoi');
        chrono(J.son_, 'maj', 'son');
        chrono(P, 'prepare', 'envoi dont lumière');
        chrono(P.post, 'render', 'envoi dont retouches');
        const ms = [];
        const a0 = m.cap;
        m.inclinaison = 0;
        for (let i = 0; i < 4; i++) {
          m.cap = a0 + (i * Math.PI) / 2;
          J.image(1 / 60);
        }

        for (const o of [passes, mat, cpu, parObj]) {
          for (const k in o) {
            delete o[k];
          }
        }

        for (let i = 0; i < tours; i++) {
          m.cap = a0 + (i / tours) * Math.PI * 2;
          const t = performance.now();
          J.image(1 / 60);
          ms.push(performance.now() - t);
          if (i % 8 === 7) {
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        ms.sort((a, b) => a - b);
        const gros = Object.values(parObj)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 16)
          .map(([k, t, o]) => {
            const g = o.geometry;
            if (!g.boundingSphere) {
              g.computeBoundingSphere();
            }

            const s = g.boundingSphere;
            return `${k}#${o.name || o.parent?.name || ''} ${d(t / tours / 1000)}k ×${o.isInstancedMesh || g.isInstancedBufferGeometry ? (g.instanceCount === Infinity ? o.count : (g.instanceCount ?? o.count)) : 1} r${d(s?.radius || 0)} (${s ? [s.center.x, s.center.y, s.center.z].map(d) : ''})`;
          });
        const n = tours;
        const top = Object.entries(mat)
          .sort((a, b) => b[1][1] - a[1][1])
          .slice(0, 14)
          .map(([k, v]) => `${k} ${d(v[0] / n)}/${d(v[1] / n / 1000)}k`);
        const cal = Object.entries(mat)
          .sort((a, b) => b[1][0] - a[1][0])
          .slice(0, 10)
          .map(([k, v]) => `${k} ${d((v[0] / n) * 10) / 10}`);
        return {
          ou: [d(m.x), d(m.z)],
          passes: Object.entries(passes).map(
            ([k, v]) =>
              `${k} ×${(v[0] / n).toFixed(1)} : ${d(v[1] / n)} appels ${d(v[2] / n / 1000)}k tri`,
          ),
          total: [
            d(Object.values(passes).reduce((a, v) => a + v[1], 0) / n),
            d(Object.values(passes).reduce((a, v) => a + v[2], 0) / n / 1000),
          ],
          cpu: Object.entries(cpu).map(([k, v]) => {
            v.sort((a, b) => a - b);
            return `${k} ${v[v.length >> 1].toFixed(2)}/${v[Math.floor(v.length * 0.95)].toFixed(2)}`;
          }),
          gros,
          js: [ms[n >> 1].toFixed(1), ms[Math.floor(n * 0.95)].toFixed(1)],
          top,
          cal,
          prog: r.info.programs.length,
          geo: r.info.memory.geometries,
        };
      },
      { tours, ou: E.OU?.split(',').map(Number) },
    );
    T(
      `■ ${basename(f)} (${R.ou}) total ${R.total[0]} appels, ${R.total[1]}k triangles ; script ${R.js[0]} ms (95 % : ${R.js[1]}) ; ${R.prog} programmes, ${R.geo} géométries\n  ${R.passes.join('\n  ')}\n  calcul ms : ${R.cpu.join(' · ')}\n  triangles : ${R.top.join(' · ')}\n  appels : ${R.cal.join(' · ')}\n  gros : ${R.gros.join(' · ')}`,
    );
  }
};
