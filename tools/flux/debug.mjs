import { partie } from './prep.mjs';
export default async ({ p, ev, dors, joue, snap, stop, clic, bouton, T, w }) => {
  T(await partie(ev, 1165.2, { h: 11 })); await ev('jeu.S.s.ev.next=1e9;jeu.M.force={t:1e9,cover:.25,pluie:0,vent:.7}'); const et = () => ev(`JSON.stringify({e:jeu.eclipse,v:jeu.M.P.sky.voile,h:+jeu.M.h.toFixed(2),lock:jeu.M.lock,sun:jeu.M.P.sky.sunCol.y,key:jeu.M.P.sky.keyCol.y,sh:jeu.M.P.sky.sh[0].y,ex:jeu.M.P.post.expo.u.uE.value.toArray()})`);
  await ev(`jeu.M.lock=12;jeu.fx('eclipse')`); await ev('jeu.M.cam.set({x:6,y:20,z:0,d:80,a:.3,e:.05})'); for (let i = 0; i < 4; i++) { await joue(2.5); T(await et()); } await snap('eclipse', 6); T(await et());
};
