import { partie } from './prep.mjs';
export default async ({ p, ev, dors, joue, snap, stop, clic, bouton, T, w }) => {
  T(await partie(ev, 1172)); await ev('jeu.V.entre()'); await dors(1100); await joue(.4); await snap('sol', 2); T(await ev(`(()=>{const V=jeu.V;let n=0;for(const b of V.g)if(b)n++;return JSON.stringify({niv:V.niveaux().map(n=>n.id),x:V.x,z:V.z,y:V.y,pris:n,g:V.libre(V.x,V.z,V.y)})})()`));
  const va = async (x, z, a, t, nom) => { await ev(`(()=>{const V=jeu.V;V.x=${x};V.z=${z};V.a=${a};V.p=.12;V.y=V.hauteur(${x},${z});V.v=[0,0];jeu.M.P.settle(1)})()`); if (t) { await p.keyboard.down('KeyW'); await joue(t); await p.keyboard.up('KeyW'); } await snap(nom, 2); T(nom + ' ' + await ev(`JSON.stringify([jeu.V.x,jeu.V.y,jeu.V.z].map(v=>+v.toFixed(2)))`)); };
  await va(4, 0, -1.5708, 2, 'choeur'); await va(20, 9.4, -1.5708, 3, 'bascote'); await va(-8, 29, 0, 0, 'loge'); await va(18, 26, .0, 4, 'mur');
  for (const n of ['trib', 'ech']) { if (await ev(`(()=>{const n=jeu.V.niveaux().find(n=>n.id==='${n}');if(!n)return 0;jeu.V.place(n);return 1})()`)) { await joue(.3); await snap(n, 2); } }
  await p.keyboard.press('Escape'); await dors(900); await joue(.3); await snap('sorti', 2); T(await ev('jeu.etat+" "+document.body.className'));
};
