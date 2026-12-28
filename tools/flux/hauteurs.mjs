/** Cathédrale finie aux hauteurs de HAUT (24 et 36 par défaut) : façade, porte du transept, chevet, intérieur. */
export default async ({ p, ev, dors, joue, snap, stop, bouton, T }) => {
  await stop(false); await bouton('Bâtir une cathédrale'); await dors(900);
  for (const H of (process.env.HAUT || '24,36').split(',').map(Number)) {
    await stop(false); await ev(`[...document.querySelectorAll('.atelier .champ button')].find(b=>new RegExp('^${H}').test(b.textContent)).click()`);
    for (let i = 0; i < 200 && (await ev('jeu.M.par.H')) !== H; i++) await dors(300); await dors(1500); await stop(true); T('H ' + await ev('jeu.M.par.H'));
    await ev(`document.body.classList.add('muet-ui');document.body.classList.add('sans-ui');document.querySelector('#accueil').style.display='none'`);
    const D = JSON.parse(await ev(`JSON.stringify((({xF,xN,xC,zT,yC,yS,yW})=>({xF,xN,xC,zT,yC,yS,yW}))(jeu.M.plan.D))`)); T(JSON.stringify(D));
    for (const [nom, c, l, fov, h] of [['ouest', [D.xF - 62, 16, 26], [D.xF, H * .85, 0], 52, 17], ['trans', [12, 7, 47], [0, 9, 19], 48, 13], ['chevet', [D.xC + 50, 20, 34], [D.xC, H * .5, 0], 48, 10], ['nef', [D.xN + 3, 3.2, 1.4], [D.xC, H * .47, 0], 62, 11]]) {
      await ev(`(()=>{const M=jeu.M,C=M.P.camera;M.cam.enabled=false;M.lock=M.h=${h};M.jourFixe=150;M.force={t:1e9,cover:.3,pluie:0,vent:.7};M.cover=.3;C.fov=${fov};C.updateProjectionMatrix();for(let i=0;i<14;i++)M.ciel(.25,jeu.S,1);jeu.cine=()=>{C.position.set(${c});C.lookAt(${l});C.updateMatrixWorld();const g=M.cam;g.c.x=g.g.x=${l[0]};g.c.y=g.g.y=${l[1]};g.c.z=g.g.z=${l[2]};g.c.d=g.g.d=${Math.max(14, Math.hypot(c[0] - l[0], c[1] - l[1], c[2] - l[2]))}};jeu.cine(0);M.focus();M.P.settle(${nom === 'nef' ? 3 : 1})})()`);
      await snap(nom + H, 3);
    }
    await ev(`jeu.cine=null;document.body.classList.remove('muet-ui','sans-ui');document.querySelector('#accueil').style.display=''`);
  }
};
