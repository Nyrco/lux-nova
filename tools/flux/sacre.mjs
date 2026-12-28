import { partie } from './prep.mjs';
/** Consécration du chœur, jouée comme dans une vraie partie : la page, le choix fastueux, puis les quatre plans. */
export default async ({ p, ev, dors, joue, snap, stop, clic, bouton, T }) => {
  T(await partie(ev, 1215, { h: 10, stop: "S=>S.s.works['ch-sol']?.p>=1&&S.s.works['ch-ver']?.p>.5" })); await ev(`jeu.S.s.ev.next=1e9;jeu.S.s.flags.sacre=0;jeu.S.s.now=null;jeu.S.s.or=900;jeu.S.pop('sacre')`); await joue(3.2); await snap('page', 3);
  await ev(`document.querySelector('#fenetre .choix .b').click()`); await dors(120); await ev(`document.querySelector('#fenetre .actions .b').click()`); await dors(400);
  for (let i = 0; i < 4; i++) { await dors(900); await joue(5, .1); await snap('plan' + i, 3); await ev(`(()=>{const J=jeu,P=J.M.P,r=P.render;P.render=()=>{};for(let i=0;i<80;i++)J.image(.1);P.render=r})()`); await dors(150); }
  await dors(1500); await joue(1); await snap('apres', 3); T(await ev('jeu.etat+" b"+jeu.bloque+" sacre "+jeu.S.s.flags.sacre+" "+document.body.className'));
};
