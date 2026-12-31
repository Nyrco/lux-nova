/** Suite de memoire.mjs : le parcours d'un joueur, pour voir ce qui n'est jamais rendu. */
export default async ({ p, etat, T }) => {
  const reb = async (nom, par) => {
    await p.evaluate(`jeu.rebatir(${JSON.stringify(par)})`);
    await etat(nom);
  };

  const B = { H: 30, naveD: 3, fleche: true, fleches: true, verre: 'bleu' };
  await reb('choix 24 m', { ...B, H: 24 });
  await reb('choix 2 travées', { ...B, H: 24, naveD: 2 });
  await reb('choix rubis', { ...B, H: 24, naveD: 2, verre: 'rubis' });
  await reb('même choix', { ...B, H: 24, naveD: 2, verre: 'rubis' });
  await p.evaluate(
    `(()=>{const J=jeu;J.arret=true;J.etat='prologue';J.partie=true;J.sauvegarde.s.fini=0;J.jouer();const P=J.monde.rendu,r=P.render;P.render=()=>{};for(let i=0;i<30;i++)J.image(.05);P.render=r;J.image(.03);J.image(.03);J.arret=false;})()`,
  );
  await etat('partie');
  await p.evaluate('jeu.quitter()');
  await etat('retour au titre', 40);
};
