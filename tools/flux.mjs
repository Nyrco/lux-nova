// Parcours automatiques de la vraie page. Usage : node tools/flux.mjs scenario [largeur hauteur] [q]
import fs from 'node:fs'; import { open } from './shot.mjs';
const [, , nom, w = 1280, h = 720, q = 'essai', ech = .5] = process.argv, t0 = Date.now(); fs.mkdirSync('shots', { recursive: true });
const s = await open(`index.html?q=${q}`, { w: +w, h: +h, log: false }), p = s.p, T = m => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', m); p.setDefaultTimeout(60000);
await p.waitForFunction('window.__ready||/pas pu ouvrir/.test(document.body.innerText)', null, { timeout: 100000 }); if (s.errs.length) { console.log('ERREURS', s.errs.slice(0, 5)); } T('prêt');
await p.evaluate(`(()=>{const P=jeu.M.P;P.resScale=${ech};P.applyScale();jeu.regle=()=>{};})()`); const ev = c => p.evaluate(c), dors = ms => new Promise(r => setTimeout(r, ms)), k = `${nom}${w}`; let n = 0;
/** Fait avancer le jeu image par image, sans attendre l'horloge. */
const joue = async (sec, dt = .05) => ev(`(()=>{const J=jeu,P=J.M.P,r=P.render;P.render=()=>{};const n=Math.round(${sec}/${dt});for(let i=0;i<n;i++)J.image(${dt});P.render=r;})()`);
const snap = async (t, r = 1, pas = .03) => { await ev(`(()=>{jeu.arret=true;for(let i=0;i<${r};i++)jeu.image(${pas});})()`); await dors(120); const f = `shots/${k}_${String(++n).padStart(2, '0')}_${t}.png`; await p.screenshot({ path: f, timeout: 60000 }); T(f); };
const stop = b => ev(`jeu.arret=${b};jeu.t0=0`), clic = async sel => { await p.locator(sel).first().click({ timeout: 20000, noWaitAfter: true }); }, bouton = t => p.getByRole('button', { name: t }).first().click({ timeout: 20000, noWaitAfter: true });
const S = await import(`./flux/${nom}.mjs`); try { await S.default({ p, ev, dors, joue, snap, stop, clic, bouton, T, w: +w, h: +h }); } catch (e) { T('ÉCHEC ' + e.message.slice(0, 600)); await p.screenshot({ path: `shots/${k}_echec.png`, timeout: 60000 }).catch(() => { }); }
if (s.errs.length) console.log('ERREURS', s.errs.slice(0, 12)); await s.close(); T('fin'); process.exit(0);
