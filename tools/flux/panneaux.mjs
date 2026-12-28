export default async ({ p, ev, dors, joue, snap, stop, clic, bouton, T }) => {
  await ev(`(async()=>{const M=jeu.M;jeu.arret=true;const {Sim}=await import('./js/game/sim.js');window.Sim=Sim;const {conseil,agir}=await import('./js/game/actions.js');const S=new Sim({mode:'compagnon',seed:42,par:M.par,nom:'Notre-Dame',ville:'Aubeval',mark:[[[.5,.16],[.5,.84]]]},M.info);
    let g=0;while(S.s.t<1169.45&&g++<90000){S.step(1/360,.05);if(S.s.now){const e=S.s.now;let i=0;while(e.choix?.[i]?.off)i++;S.choose(i);}if(g%30===0){const c=conseil(S);if(c?.act&&!['panneau','voir','clef'].includes(c.act.k)){if(c.act.k==='decintrer')S.strike(c.act.id,.8);else agir(S,c.act);}}}
    jeu.S=S;jeu.brancher();jeu.partie=true;M.vp={};M.jour=S.s.t%1*365;M.lock=null;M.h=9.6;M.force=null;for(let i=0;i<12;i++)M.ciel(.25,S,1);M.chantier(.05,S,1,true);jeu.jouer();M.cam.set({x:4,y:9,z:0,d:92,a:.5,e:.3});M.P.settle(1);return S.s.t+' '+S.s.or})()`).then(T);
  await joue(1.5); await snap('hud'); for (const n of ['ouvrages', 'equipe', 'reserves', 'ateliers', 'tresor', 'livre']) { await ev(`jeu.panneau('${n}')`); await snap(n); }
};
