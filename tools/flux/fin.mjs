import { partie } from './prep.mjs';
export default async ({ p, ev, dors, joue, snap, stop, clic, bouton, T }) => {
  await ev(`(()=>{jeu.arret=true;const S=jeu.S;S.s.nom='Notre-Dame';S.s.ville='Aubeval';S.s.mark=[[[.5,.16],[.5,.84]],[[.24,.42],[.76,.42]]];S.s.stats.morts=4;S.s.maitres=[{nom:'Hugues de Noyon'},{nom:'Thibaut de Meaux'}];jeu.partie=true;jeu.jouer();void jeu.fin(S.bilan())})()`);
  for (let i = 0; i < 6; i++) { await dors(850); await joue(5.5, .1); await snap('plan' + i, 2); await ev(`(()=>{const J=jeu,P=J.M.P,r=P.render;P.render=()=>{};for(let i=0;i<80;i++)J.image(.1);P.render=r})()`); await dors(120); }
  await dors(1500); await joue(.3); await snap('epilogue'); await ev(`document.querySelector('#fenetre').scrollTop=9999`); await snap('epilogue2'); await bouton('Visiter librement'); await dors(200); await snap('apres'); T(await ev('jeu.etat+" b"+jeu.bloque+" "+document.body.className'));
};
