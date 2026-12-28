import { partie } from './prep.mjs';
/** Visite à pied au doigt (TACT=1) : manette, regard, texte de repère, étages. */
export default async ({ p, ev, dors, joue, snap, stop, T, w, h }) => {
  T(await partie(ev, +(process.env.AN || 1172))); await ev('jeu.V.entre()'); await dors(1100); await joue(.4); await snap('aide', 2);
  T(await ev(`(()=>{const m=document.querySelector('.manette'),r=m.getBoundingClientRect(),t=document.querySelector('.reperes')?.getBoundingClientRect();return JSON.stringify({vue:getComputedStyle(m).display,m:[r.left,r.top,r.width,r.height].map(Math.round),t:t&&[t.left,t.top,t.width,t.height].map(Math.round),larg:innerWidth,haut:innerHeight,def:document.documentElement.scrollWidth})})()`));
  const c = await p.context().newCDPSession(p), m = await ev(`(()=>{const r=document.querySelector('.manette').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`), pos = () => ev(`JSON.stringify([jeu.V.x,jeu.V.z,jeu.V.a,jeu.V.p].map(v=>+v.toFixed(2)))`);
  T('avant ' + await pos()); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: m[0], y: m[1], id: 1 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: m[0], y: m[1] - 50, id: 1 }] }); await joue(1.5); T('manette vers le haut, 1,5 s ' + await pos()); await snap('marche', 2);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: m[0], y: m[1] - 50, id: 1 }, { x: w * .7, y: h * .5, id: 2 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: m[0], y: m[1] - 50, id: 1 }, { x: w * .7 - 90, y: h * .5 + 20, id: 2 }] }); await joue(.6); T('deux doigts : marche et regard ' + await pos());
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await joue(.8); const a = await pos(); await joue(.6); T('doigts levés ' + a + ' puis ' + await pos()); await snap('regard', 2);
};
