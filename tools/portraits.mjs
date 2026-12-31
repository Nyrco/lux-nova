// Planche de portraits : node tools/portraits.mjs sortie.png [code JS de réglage] [largeur hauteur]
// [fov] [q]
import { open } from './shot.mjs';
const [, , out, code = '', w = 1500, h = 1000, fov = 30, q = 'haute'] = process.argv;
const t0 = Date.now();
const s = await open(`dev.html?m=dev_folk&q=${q}`, { w: +w, h: +h });
await s.p.waitForFunction('window.__ready', null, { timeout: 60000 });
console.log('prêt', Date.now() - t0);
await s.p
  .evaluate(`(async()=>{const {dress,hold,PART}=await import('./js/world/people.js');window.PART=PART;window.dress=dress;const C=P.camera;const L=window.L=[];const r=(()=>{let s=${process.env.GRAINE || 5};return()=>(s=(s*16807)%2147483647)/2147483647;})();window.r=r;
 window.pose=(o)=>L.push(Object.assign(dress(o.role||'macon',r),{x:0,y:-.9,z:0,a:0,clip:'repos',c1:'repos',c0:'repos',t0:.3,t1:.3,mix:1,fade:1},o));
 window.bit=(...b)=>b.reduce((m,x)=>m|(1<<PART[x]),1)>>>0;
 ${code}
 P.sky.setTime(window.H||9.6,150);P.sky.cover=window.CV??.25;C.fov=${fov};C.near=.05;C.updateProjectionMatrix();const v=window.CAM||[0,.72,3.2,0,.62,0];C.position.set(v[0],v[1],v[2]);C.lookAt(v[3],v[4],v[5]);C.updateMatrixWorld();P.focus[0]={x:v[3],y:0,z:v[5],half:6};F.near=20;F.capNear=40;F.begin();for(const p of L)F.put(p);F.end();P.settle(1);for(let i=0;i<3;i++){P.render(.03);await new Promise(r=>requestAnimationFrame(r));}})()`);
await s.p.screenshot({ path: out });
console.log('total', Date.now() - t0, s.errs.slice(0, 3));
await s.close();
