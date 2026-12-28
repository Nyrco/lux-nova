/** Vues libres sur la cathédrale finie du titre (ou sur une partie jouée jusqu'à `an`). Liste lue dans shots/cams.json :
 *  { an, stop, vues:[{ nom, p, l, h, j, fov, nuages, js }] } */
import fs from 'node:fs'; import { partie, hauteur } from './prep.mjs';
export default async o => {
  const { p, ev, dors, joue, snap, stop, T } = o; await hauteur(o); const c = JSON.parse(fs.readFileSync(process.env.CAMS || 'shots/cams.json', 'utf8')); await stop(true); if (c.an) T(await partie(ev, c.an, c)); else await ev(`document.querySelector('#accueil').style.display='none'`);
  await ev(`document.body.classList.add('muet-ui');document.body.classList.add('sans-ui')`);
  for (const v of c.vues) { if (v.xf) { const x = await ev('jeu.M.plan.D.xF'); v.p[0] += x; v.l[0] += x; } const r = await ev(`(()=>{const M=jeu.M,C=M.P.camera;M.cam.enabled=false;M.lock=M.h=${v.h ?? 10};M.jourFixe=${v.j ?? null};M.force={t:1e9,cover:${v.nuages ?? .36},pluie:${v.pluie ?? 0},vent:.7};M.cover=${v.nuages ?? .36};C.fov=${v.fov ?? 46};C.updateProjectionMatrix();${v.js || ''};for(let i=0;i<14;i++)M.ciel(.25,jeu.S,1);jeu.cine=()=>{C.position.set(${v.p});C.lookAt(${v.l});C.updateMatrixWorld();const g=M.cam;g.c.x=g.g.x=${v.l[0]};g.c.y=g.g.y=${v.l[1]};g.c.z=g.g.z=${v.l[2]};g.c.d=g.g.d=${Math.max(14,Math.hypot(v.p[0]-v.l[0],v.p[1]-v.l[1],v.p[2]-v.l[2]))}};jeu.cine(0);M.focus();M.P.settle(${v.settle ?? 1});return document.body.className})()`); if (v.joue) { await joue(v.joue); await ev('jeu.M.P.settle(1)'); } await snap(v.nom, v.n || 3); }
};
