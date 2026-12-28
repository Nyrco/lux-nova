// Les premières minutes : le songe du chœur sur la prairie, puis les fondations.
export default async ({ p, ev, dors, joue, snap, stop, T, w }) => {
  await stop(true); await ev(`jeu.G.axe=async()=>{jeu.S.axe(1)}`); await ev(`void jeu.commencer({nom:'Saint-Étienne',ville:'Aubeval',mode:'compagnon',par:{...jeu.M.par},mark:[[[.5,.16],[.5,.84]]],maitre:{nom:'Hugues de Noyon',age:38,trait:'geometre'}})`); await joue(7); await p.addStyleTag({ content: '.prologue p{opacity:1!important;animation:none!important}.prologue::before{animation:none!important}' }); await snap('prologue', 2);
  await ev(`[...document.querySelectorAll('#accueil button')].pop().click()`); await dors(400); await joue(3); await snap('songe', 5, .2); await ev('clearTimeout(jeu.ts0);jeu.voir("ch-fond")'); await joue(2.4); await snap('fond', 4, .2); T(await ev('jeu.etat+" "+jeu.M.gid+" b"+jeu.bloque'));
};
