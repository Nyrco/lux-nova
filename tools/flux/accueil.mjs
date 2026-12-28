export default async ({ p, ev, dors, joue, snap, stop, clic, bouton, T }) => {
  await snap('titre', 2); await stop(false); await bouton('Bâtir une cathédrale'); await dors(900); await snap('eglise'); await stop(false); await bouton('Suivant'); await dors(700); await snap('maitre'); await stop(false); await bouton('Suivant'); await dors(700); await snap('marque'); await stop(false);
  await bouton('Commencer en 1163'); await dors(1500); await snap('prologue'); T(await ev('jeu.etat'));
};
