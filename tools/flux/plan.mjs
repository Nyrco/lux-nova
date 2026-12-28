/** Plan des zones où l'on peut marcher, vu de dessus. ZONE='[x0,x1,z0,z1]' PAS=.25 */
export default async ({ ev, stop, T }) => {
  const [x0, x1, z0, z1] = JSON.parse(process.env.ZONE || '[28,47,-16,16]'), P = +(process.env.PAS || .3);
  await stop(true); T('\n' + await ev(`(()=>{const V=jeu.V;V.barre=()=>{};V.bx=V.boites();V.place({id:'sol',nom:'sol'},[0,0,0]);const o=[];for(let z=${z0};z<=${z1};z+=${P}){let l=z.toFixed(1).padStart(6)+' ';for(let x=${x0};x<=${x1};x+=${P}/2)l+=V.libre(x,z,V.hauteur(x,z))?(V.hauteur(x,z)<-.4?',':'.'):'#';o.push(l)}return o.join('\\n')})()`));
};
