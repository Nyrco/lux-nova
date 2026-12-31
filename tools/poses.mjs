/**
 * Photographie des regards fixes, pour comparer avant et après : ETATS=a.json POSES="x,z,a,p;…"
 * PRE=avant node tools/tel.mjs tools/poses.mjs legere 360 666 2
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { jouer } from './partie.mjs';
export default async (c) => {
  const { p, T } = c;
  const E = process.env;
  for (const f of E.ETATS.split(',')) {
    const s = JSON.parse(readFileSync(f));
    const W = await jouer(c, { ch: s.ch, sc: s.sc, s });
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
    let i = 0;
    for (const v of E.POSES.split(';')) {
      await p.evaluate(async (V) => {
        const m = jeu.joueur;
        const [x, z, a, q, dy = 1.62] = V;
        const y = jeu.monde.habitants.ground(x, z) + dy;
        m.libreA = false;
        m.poste(
          [x, y, z],
          [x - Math.sin(a) * Math.cos(q), y + Math.sin(q), z - Math.cos(a) * Math.cos(q)],
          0.01,
        );
        await __T.avance(0.3);
        document.getElementById('hud')?.setAttribute('hidden', '');
      }, v.split(',').map(Number));
      await W.photo(`shots/${E.PRE}_${basename(f, '.json').replace('et_', '')}_${i++}.png`, 2);
    }

    T(JSON.stringify(await p.evaluate(() => [__T.err, __T.casse ?? null])));
  }
};
