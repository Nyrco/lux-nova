/**
 * Plan coté du chantier vu par le marcheur : obstacles, fosses, ateliers. node tools/tel.mjs
 * tools/plan.mjs legere ; ETAT='{"works":{...}}' IDS=ch-fond,ch-murs SORTIE=shots/plan.png
 */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
export default async ({ p, ouvre, T }) => {
  await ouvre('');
  const s = JSON.parse(process.env.ETAT || '{}');
  const ids = (process.env.IDS || 'ch-fond').split(',');
  const out = process.env.SORTIE || 'shots/plan.png';
  const d = await p.evaluate(
    async ({ s, ids }) => {
      const J = jeu;
      J.boucle = () => {};
      Object.assign(J.sauvegarde.s, s);
      for (const k in s.works || {}) {
        J.sauvegarde.s.works[k] = { p: 0, d: 0, st: 1, prio: 1, ...s.works[k] };
      }

      J.sauvegarde.date();
      await J.prepare(ids);
      J.fige();
      J.joueur.niveau = null;
      J.joueur.releve();
      const X0 = -72;
      const X1 = 60;
      const Z0 = -26;
      const Z1 = 52;
      const q = 0.25;
      const o = [];
      const W = Math.round((X1 - X0) / q);
      const H = Math.round((Z1 - Z0) / q);
      const a = new Uint8Array(W * H);
      for (let j = 0; j < H; j++) {
        for (let i = 0; i < W; i++) {
          const x = X0 + i * q;
          const z = Z0 + j * q;
          const y = J.joueur.hauteur(x, z);
          a[j * W + i] =
            (J.joueur.libre(x, z, y) ? 0 : 1) | (y < -1.2 ? 2 : 0) | (y > -0.5 ? 4 : 0);
        }
      }

      let b = '';
      for (let i = 0; i < a.length; i++) {
        b += a[i];
      }

      const D = J.monde.plan.D;
      return { W, H, X0, Z0, q, b, D: JSON.parse(JSON.stringify(D)) };
    },
    { s, ids },
  );
  const tmp = (await import('node:os')).tmpdir() + '/lux-nova-plan.json';
  fs.writeFileSync(tmp, JSON.stringify(d));
  T(JSON.stringify(d.D).slice(0, 900));
  const r = spawnSync('python3', ['-I', 'tools/plan.py', tmp, out]);
  T(String(r.stderr).slice(0, 400), out);
};
