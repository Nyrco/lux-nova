export default async ({ p, ev, dors, joue, snap, stop, bouton, T }) => {
  await snap('titre', 2); await stop(false); await bouton('Bâtir une cathédrale'); await stop(true); await joue(3.6); await snap('atelier', 2);
  await ev(`[...document.querySelectorAll('.atelier .champ button')].find(b=>/^24/.test(b.textContent)).click()`); for (let i = 0; i < 60 && (await ev('jeu.M.par.H')) !== 24; i++) await dors(300); await dors(900); await stop(true); await snap('atelier24', 2); T('H ' + await ev('jeu.M.par.H+" fini="+jeu.S.s.fini'));
  await ev(`[...document.querySelectorAll('.atelier button')].find(b=>b.textContent==='Suivant').click()`); await joue(3.6); await snap('maitre', 2); await ev(`[...document.querySelectorAll('.atelier button')].find(b=>b.textContent==='Suivant').click()`); await ev(`[...document.querySelectorAll('.atelier button')].find(b=>b.textContent==='Étoile').click()`); await snap('marque', 1);
};
