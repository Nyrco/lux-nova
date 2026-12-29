import * as THREE from 'three';
import { prises, TENUES, Corde, quat } from './objets.js';
import { OEIL } from './marche.js';
import { SOL_ROUE } from './engins.js';
import { fil } from './mouvement.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, hypot, atan2, abs, min, max } = Math;
// Gestes de métier vus par les yeux du maître : chaque toucher de l'écran donne un vrai mouvement des mains.

export const tactile = () => matchMedia('(pointer: coarse)').matches;
/** Les deux gestes du joueur, dits une fois : marcher, regarder. N'arrête rien. */
export const marcher = Q => { (async () => { await Q.lecon(['toucher', 'marche'], tactile() ? 'Touchez l’herbe où vous voulez aller.' : 'Cliquez pour regarder avec la souris. Marchez avec les touches Z, Q, S, D.'); await Q.attend(2.2); if (tactile()) await Q.lecon('regard', 'Glissez le doigt pour regarder autour de vous.', .7); })().catch(() => { }); };
/** Place l'œil devant un point, à une distance donnée, du côté où se tient le joueur. libre : son regard reste à lui. */
export function devant(R, x, y, z, d = .9, o = {}) { const m = R.Ma; let a = o.a ?? atan2(m.x - x, m.z - z); const X = x + sin(a) * d, Z = z + cos(a) * d, g = o.sol ?? R.M.C.ground(X, Z); m[o.libre ? 'poste' : 'fige']([X, g + (o.h ?? OEIL), Z], [x, y, z], o.t ?? .5); return { a: atan2(X - x, Z - z), x: X, z: Z, g }; }

/** Frappe un pieu au maillet : n coups. */
export async function enfonce(R, pieu, n, txt, { y0 = 1.12, pas = .13 } = {}) {
  const M = R.M, g = M.C.ground(pieu.x, pieu.z), q = devant(R, pieu.x, g + .86, pieu.z, .92, { libre: 1 }), a = q.a, fx = -sin(a), fz = -cos(a), rx = cos(a), rz = -sin(a), mt = R.chose('maillet'); let u = 0, top = y0; R.but(txt);
  R.mainsScene = () => { const th = lerp(1.35, -.10, u), h = [lerp(.40, .33, u), lerp(.42, .085, u)], hx = pieu.x - fx * h[0] + rx * .05 * (1 - u), hz = pieu.z - fz * h[0] + rz * .05 * (1 - u); mt.pose(hx, g + top + h[1], hz, a, -(PI / 2 - th)); return { d: prises(mt).d, g: { g: [pieu.x - fx * .02, g + top - .42, pieu.z - fz * .02], ax: [0, 1, 0] } }; };
  for (let i = 0; i < n; i++) { await R.toc('Frapper'); await R.anime(.09, k => { u = -.10 * sin(k * PI); }); await R.anime(.09, k => { u = k; }, false); R.J.son('maillet'); R.M.shake = .10; top -= pas; pieu.pose(pieu.x, pieu.y - pas, pieu.z, pieu.a); await R.anime(.22, k => { u = 1 - k; }); }
  R.mainsScene = null; R.jette(mt); R.but(null); R.Ma.defige(q.x, q.z);
}
const SOLS = { terre: { p: .36, t: .30, s: 'terre' }, argile: { p: .13, t: .62, s: 'argile' }, gravier: { p: .012, t: .07, s: 'gravier' }, eau: { p: .30, t: .4, s: 'eau' } };
/** Sonde le sol à la barre : elle entre plus ou moins selon ce qu'il y a dessous. */
export async function sonde(R, x, z, sol, n, txt, o = {}) {
  const M = R.M, g = o.y ?? M.C.ground(x, z), b = o.barre || R.chose('barre'), q = devant(R, x, g + .92, z, .68, { libre: 1, ...o }), S = SOLS[sol]; let y = g - .06, dy = 0; R.but(txt); const a = q.a;
  R.mainsScene = () => { b.pose(x, y + dy, z, a + PI, .02); return prises(b, SONDER); };
  for (let i = 0; i < n; i++) { if (y < g - 1.0) y = g - .3; await R.toc('Enfoncer', 'frappe'); await R.anime(.15, k => { dy = .20 * k; }); const y0 = y; await R.anime(.09, k => { dy = .20 * (1 - k); }, false); R.J.son(S.s); if (sol === 'gravier') R.M.shake = .22; await R.anime(S.t * .6, k => { y = y0 - S.p * k; }); await R.attend(.04); }
  R.but(null); if (!o.garde) { R.mainsScene = null; if (!o.barre) R.jette(b); R.Ma.defige(q.x, q.z); } return { b, q };
}
// repère de l'outil planté devant soi : +z s'éloigne du joueur, +x est à sa gauche
const SONDER = { d: { g: [-.16, 1.45, 0], ax: [1, 0, 0], dn: [.15, -.30, 1] }, g: { g: [.16, 1.45, 0], ax: [-1, 0, 0], dn: [-.15, -.30, 1] } };
/** Tend la main vers un point et l'y promène. */
export async function touche(R, x, y, z, n, s = 1.6, ax = [0, 1, 0]) { const m = R.Ma, E = R.M.P.camera.position, d = m.dir, c = cos(m.a), si = sin(m.a), dep = [E.x + c * .28 + d[0] * .2, E.y - .55, E.z - si * .28 + d[2] * .2]; let k = 0, t = 0; R.mainsScene = dt => { t += dt; const p = [lerp(dep[0], x, k), lerp(dep[1], y + .05 * sin(t * 1.7) * k, k), lerp(dep[2], z, k)]; return { d: { g: p, ax, dn: [n[0], .15, n[1]], ouv: 1 } }; }; await R.anime(.45, q => { k = q; }); R.J.son('prend'); await R.attend(s * .7); await R.anime(.35, q => { k = 1 - q; }); R.mainsScene = null; }
/** Coup de bêche : la lame entre, la motte se lève. */
export async function beche(R, x, z, txt, n = 1) { const M = R.M, g = M.C.ground(x, z), b = R.chose('beche'), q = devant(R, x, g + .34, z, .84, { h: 1.44, libre: 1 }), a = q.a; let k = 0, r = 0; R.but(txt); R.mainsScene = () => { b.pose(x + sin(a) * r * .10, g + .14 - .22 * k + r * .26, z + cos(a) * r * .10, a + PI, -.30 - .30 * sin(PI * r)); return prises(b, BECHER); }; for (let i = 0; i < n; i++) { await R.toc('Bêcher'); let dit = 0; await R.anime(.84, v => { k = fil(v, [[0, 0], [.16, -.4], [.32, 1, 'i'], [.76, 1], [1, 0]]); r = fil(v, [[0, 0], [.40, 0], [.74, 1], [1, 0]]); if (dit < 1 && v > .31) { dit = 1; R.J.son('terre'); } if (dit < 2 && v > .70) { dit = 2; M.fx.puff(x, g + .1, z, .5, [.30, .22, .13], [0, .3, 0], 1.2); } }, false); } R.but(null); R.mainsScene = null; R.jette(b); R.Ma.defige(q.x, q.z); }
const BECHER = { d: { g: [0, 1.12, 0], ax: [1, 0, 0], dn: [.1, -.35, 1] }, g: { g: [0, .80, 0], ax: [0, 1, 0], gl: .24 } };
/** Un maillet en main droite : bat(P) frappe un point du monde par-dessus. gauche() donne la place de l'autre main. */
export function maillet(R, q, gauche = null, type = 'maillet') {
  const mt = R.chose(type), a = q.a, fx = -sin(a), fz = -cos(a), rx = cos(a), rz = -sin(a); let u = 0, v = 0, P = null, P0 = null; const pt = () => P0 ? [0, 1, 2].map(i => lerp(P0[i], P[i], v)) : P;
  R.mainsScene = () => { if (!P) { mt.montre(false); return { g: gauche?.() }; } mt.montre(true); const p = pt(), th = lerp(1.35, -.10, u), h = [lerp(.40, .33, u), lerp(.42, .085, u)]; mt.pose(p[0] - fx * h[0] + rx * .05 * (1 - u), p[1] + h[1], p[2] - fz * h[0] + rz * .05 * (1 - u), a, -(PI / 2 - th)); return { d: prises(mt).d, g: gauche?.() }; };
  return { vers(p, s = .18) { P0 = P ? pt() : null; P = p; v = P0 ? 0 : 1; return P0 ? R.anime(s, k => { v = k; }) : Promise.resolve(); }, async bat(coup, son = 'maillet') { await R.anime(.09, k => { u = -.10 * sin(k * PI); }); await R.anime(.09, k => { u = k; }, false); R.J.son(son); R.M.shake = .08; coup?.(); await R.anime(.20, k => { u = 1 - k; }); }, ote() { R.mainsScene = null; R.jette(mt); } };
}
/** n coups de maillet au même endroit. fn(i) après chaque coup. */
export async function coups(R, P, n, txt, { nom = 'Frapper', d = .95, h = 1.5, a, sol, son, fn, garde, type } = {}) { const q = devant(R, P[0], P[1], P[2], d, { h, a, sol, libre: 1 }), m = maillet(R, q, null, type); R.but(txt); m.vers(P); for (let i = 0; i < n; i++) { await R.toc(nom); await m.bat(() => fn?.(i), son); } R.but(null); m.ote(); if (!garde) R.Ma.defige(q.x, q.z); return q; }
const TRUELLE = { d: { g: [0, .005, .075], ax: [0, 0, -1], dn: [-.55, -.75, -.2] } };
/** Étale un lit de mortier à la truelle : n passes. */
export async function etale(R, lit, n, txt, o = {}) { const q = devant(R, lit.x, lit.y + .04, lit.z, o.d ?? .80, { h: o.h ?? 1.02, a: o.a, libre: 1 }), t = R.chose('truelle'), c = cos(q.a), s = sin(q.a), W = (o.w ?? .34); let u = 1, v = 0; R.but(txt); lit.haut(0); R.mainsScene = () => { const lx = u * W, lz = .10 + .05 * (1 - v); t.pose(lit.x + c * lx + s * lz, lit.y + .055 + .13 * (1 - v), lit.z - s * lx + c * lz, q.a - u * .5, -.22 * (1 - v), -u * .18); return prises(t, TRUELLE); }; for (let i = 0; i < n; i++) { const g = i % 2 ? 1 : -1; await R.toc('Étaler', 'main'); await R.anime(.09, k => { v = k; }); R.J.son('truelle'); await R.anime(.32, k => { u = -g * (1 - 2 * k) * (g > 0 ? 1 : 1); lit.haut(lerp(i / n, (i + 1) / n, k) * .55 + .45, lerp(i / n, (i + 1) / n, k) * .35 + .65); }); await R.anime(.09, k => { v = 1 - k; }); } R.but(null); R.mainsScene = null; R.jette(t); if (!o.garde) R.Ma.defige(q.x, q.z); return q; }
/** Met une pierre de niveau : on frappe du côté trop haut jusqu'à ce que le fil à plomb tombe au milieu. e : pente de départ. */
export async function niveler(R, b, { e = .11, ht = .4, d = 1.25, h = 1.42, a, pas = .036, tol = .021, demi = .36, txt = 'Le fil penche du côté bas. Frappez le côté haut.', garde } = {}) {
  const q = devant(R, b.x, b.y + ht + .14, b.z, d, { h, a }), c = cos(q.a), s = sin(q.a), nv = R.chose('niveau'), pl = R.chose('plomb'), M = R.M; let w = 0, wv = .5, n = 0; const pt = (x, y, z = 0) => { const X = x * cos(e) - y * sin(e), Y = x * sin(e) + y * cos(e); return [b.x + c * X + s * z, b.y + Y, b.z - s * X + c * z]; };
  const fil = R.chaque(dt => { for (let i = 0; i < 3; i++) { wv += (-w * 30 - wv * 1.5) * dt / 3; w += wv * dt / 3; } b.pose(b.x, b.y, b.z, q.a, 0, e); R.pente = e; nv.pose(...pt(0, ht), q.a, 0, e); pl.pose(...pt(0, ht + .50, .022), q.a, 0, w); }), m = maillet(R, q, () => ({ g: pt(-.215, ht + .19, .01), ax: [c * .5, .86, -s * .5] })); R.but(txt);
  for (; ;) { const k = await R.parmi([{ nom: 'Frapper à gauche', cle: -1 }, { nom: 'Frapper à droite', cle: 1 }]); n++; await m.vers(pt(k * demi, ht), .22); const e0 = e, e1 = clamp(e - k * pas * (abs(e) < pas * 1.4 ? .75 : 1), -.17, .17); await m.bat(() => { wv += k * 1.1; R.anime(.10, v => { e = lerp(e0, e1, v); }, false); }); await R.attend(.06); if (abs(e) < tol) break; }
  R.but(null); m.vers(null); await R.quand(() => abs(w) < .03 && abs(wv) < .15); R.J.son('fini'); await R.attend(.35); m.ote(); fil(); R.jette(nv); R.jette(pl); b.pose(b.x, b.y, b.z, q.a, 0, 0); if (!garde) R.Ma.defige(q.x, q.z); return n;
}
const VERSER = { ouv: 1, d: { g: [.155, .13, .03], ax: [0, 1, 0], dn: [-.15, .1, -1] }, g: { g: [-.155, .13, .03], ax: [0, 1, 0], dn: [.15, .1, -1] } };
/** Un seau pris au tas A et vidé en B. verse(k) suit la matière qui tombe. */
export async function verse(R, type, A, B, q, ton, vide) { const o = R.chose(type), v = R.chose('seau').montre(false), c = cos(q.a), s = sin(q.a), sg = (A[0] - B[0]) * c - (A[2] - B[2]) * s < 0 ? -1 : 1; let k = 0, t = 0, ob = o; const px = B[0] + c * sg * .24, pz = B[2] - s * sg * .24; R.mainsScene = () => { ob.pose(lerp(A[0], px, k), lerp(A[1], B[1] + .34, k) + .20 * sin(k * PI), lerp(A[2], pz, k), q.a, 0, sg * t); return prises(ob, VERSER); }; R.J.son('prend'); await R.anime(.34, x => { k = x; }); R.J.son('sable'); const n = R.chaque(() => { if (Math.random() < .7) R.M.fx.puff(B[0], B[1] + .16, B[2], .34, ton, [0, .1, 0], .7); }); await R.anime(.26, x => { t = 1.95 * x; vide?.(x); }); n(); o.montre(false); v.montre(true); ob = v; await R.anime(.26, x => { k = 1 - x; t = 1.95 * (1 - x); }); R.mainsScene = null; R.jette(o); R.jette(v); }
export const HOUER = { d: { g: [0, .74, 0], ax: [0, 1, 0], gl: .26 }, g: { g: [0, 1.12, 0], ax: [0, 1, 0], gl: .24 } };
/** Gâche au rabot : n va-et-vient dans l'auge. fn(k) suit le mélange, de 0 à 1. */
export async function gache(R, x, y, z, q, n, txt, fn) { const h = R.chose('houe'), c = cos(q.a), s = sin(q.a); let u = 0, l = 0; R.but(txt); R.mainsScene = () => { const lz = lerp(-.24, .20, u); h.pose(x + s * lz, y + .10 + l * .14, z + c * lz, q.a + .44, .92 + .14 * (1 - u)); return prises(h, HOUER); }; for (let i = 0; i < n; i++) { await R.toc('Gâcher', 'main'); R.J.son('gachis'); await R.anime(.24, k => { u = k; fn?.((i + k) / n); }); await R.anime(.07, k => { l = k; }); await R.anime(.18, k => { u = 1 - k; }); await R.anime(.06, k => { l = 1 - k; }); } R.but(null); R.mainsScene = null; R.jette(h); }
/** Fait descendre une pierre pendue : on fait signe tant qu'on appuie. y1 : hauteur du lit. */
export async function descendre(R, b, el, cd, poulie, y1, txt, { ht = .4, nom = 'Descendez !', v = .95, demi = .47, av = 0, plat = 0 } = {}) {
  let vy = 0, t = 0, bal = .05, on = false, k = 0, gr = 0; const E = R.M.P.camera.position, m = R.Ma; R.but(txt); const y0 = b.y, x0 = b.x, z0 = b.z;
  R.mainsScene = dt => { k = clamp(k + (on ? dt : -dt) * 4); const c = cos(m.a), s = sin(m.a), bas = plat ? b.y + ht < E.y - .36 : b.y < E.y - .55; if (bas && plat) { const y = b.y + ht + .012, X = b.x + s * av, Z = b.z + c * av; return { d: { g: [X + c * demi, y, Z - s * demi], ax: [-c, 0, s], dn: [-s, -.06, -c], ouv: 1 }, g: { g: [X - c * demi, y, Z + s * demi], ax: [c, 0, -s], dn: [-s, -.06, -c], ouv: 1 } }; } if (bas) { const L = [c * demi, -s * demi], y = b.y + ht * .55, X = b.x + s * av, Z = b.z + c * av; return { d: { g: [X + L[0], y, Z + L[1]], ax: [0, .3, 0], dn: [-s, .2, -c], ouv: 1 }, g: { g: [X - L[0], y, Z - L[1]], ax: [0, .3, 0], dn: [-s, .2, -c], ouv: 1 } }; } const f = [-s * .5, -c * .5], r = .16, dy = -.20 - .10 * k * (1 + sin(t * 7)) * .5 + .10 * (1 - k); return { d: { g: [E.x + f[0] + c * r, E.y + dy, E.z + f[1] - s * r], ax: k > .5 ? [-c, 0, s] : [0, 1, 0], dn: k > .5 ? [-s, 0, -c] : [0, .9, -.1], ouv: 1 } }; };
  await R.tiens(nom, 'corde', (dt, p) => { on = p; t += dt; const r = b.y - y1, vm = p ? min(v, .10 + r * .9) : 0; vy += (vm - vy) * min(1, dt * (p ? 3 : 7)); b.y = max(y1, b.y - vy * dt); bal *= 1 - dt * .12; const w = Math.sqrt(9.8 / max(.8, poulie[1] - b.y)), q = bal * sin(t * w) * clamp(r * .8), q2 = bal * .6 * cos(t * w * 1.03) * clamp(r * .8); b.pose(x0 + q * .5, b.y, z0 + q2 * .5, b.a, 0, 0); el?.pose(b.x, b.y + ht, b.z, b.a); cd?.tend(poulie, [b.x, b.y + ht + .66, b.z], 0); if (m.fixe) m.fixe.v = [m.fixe.v[0], m.fixe.v[1] + (max(y1 + .15, b.y + .25) - m.fixe.v[1]) * min(1, dt * 2.6), m.fixe.v[2]]; if (vy > .05 && (gr -= dt) < 0) { gr = .5; R.J.son('grince'); } return r < .004; }); R.J.son('choc'); R.M.shake = .16; R.but(null); await R.attend(.5); R.mainsScene = null;
}
/** Des pierres tombent de P, dispersées sur r. Rend de quoi les laisser où elles sont. */
export function eboule(R, P, r, n = 10, t0 = .4) {
  const M = R.M, al = q => (Math.random() - .5) * q, L = Array.from({ length: n }, (_, i) => ({ o: R.chose(i % 3 ? 'voussoir' : 'bloc').montre(false), x: P[0] + al(2 * r[0]), y: P[1] + al(1.2), z: P[2] + al(2 * r[1]), v: 0, t: -t0 - i * .17, r: Math.random() * 6, w: al(5) }));
  return R.chaque(dt => { for (const q of L) { q.t += dt; if (q.t < 0 || q.fini) continue; q.v += 9.8 * dt; q.y -= q.v * dt; q.r += q.w * dt; const g = M.C.ground(q.x, q.z) + .13; if (q.y < g) { q.y = g; q.fini = 1; R.J.son('chute'); M.shake = .4; for (let j = 0; j < 4; j++) M.fx.puff(q.x, g + .2, q.z, .8 + Math.random() * .6, [.72, .67, .57], [al(1.6), .5, al(1.6)], 2.6); } q.o.montre(true).pose(q.x, q.y, q.z, q.r, q.fini ? 0 : q.r * .7, q.fini ? 0 : q.r); } });
}
/** Descend ou monte une échelle. haut : vrai pour monter. fin : { x, z, niv } à l'arrivée. */
export async function grimpe(R, E, haut, fin = {}) {
  const m = R.Ma, [dx, dz] = E.dir, a = atan2(-dx, -dz), y0 = E.bas[1], y1 = E.haut[1], D = .50, px = -dz, pz = dx, oeil = y => { const p = E.au(min(y - .35, y1 + .75)); return [p[0] - dx * D, y, p[2] - dz * D]; }, vue = (p, k) => [p[0] + dx * 1.1, p[1] + k, p[2] + dz * 1.1], bas = y0 + OEIL, top = y1 + OEIL - .12, sol = [E.haut[0] + dx * (fin.pas ?? .62), y1 + OEIL, E.haut[2] + dz * (fin.pas ?? .62)]; let y = haut ? bas : top, prise = 0;
  const main = (d, s) => { const q = (y - .28) / .58 + d, f = Math.floor(q), r = q - f, h = y0 + ((f + clamp((r - .55) / .4) - d) * .58), g = Math.round((h - y0) / .29) * .29 + y0, hh = lerp(h, g, clamp(1 - abs(r - .75) * 5)), p = E.au(min(hh, y1 + .9)); return { g: [p[0] + px * s * .15, p[1] + .01, p[2] + pz * s * .15], ax: [-px * s, 0, -pz * s], dn: [dx * .8, .35, dz * .8] }; };
  R.but(null); if (haut) { if (fin.vue) { m.fige(oeil(bas), vue(oeil(bas), .35), .01); await R.attend(.3); R.ui.voile(false); } else { m.fige(oeil(bas), vue(oeil(bas), .35), .45); await R.attend(.45); } } else { m.fige(sol, [E.haut[0] - dx, y1 + .2, E.haut[2] - dz], .45); await R.attend(.45); m.fige([sol[0], sol[1], sol[2]], [sol[0] + dx * 2, y1 + 1.0, sol[2] + dz * 2], .5); await R.attend(.5); m.fige(oeil(top), vue(oeil(top), -.5), .5); await R.attend(.5); }
  R.mainsScene = () => ({ d: main(0, 1), g: main(.5, -1) }); const H = top - bas, v = 2.0, pas = n => { const i = Math.floor(n / .29); if (i !== prise) { prise = i; R.J.son('pasBois'); } }; await R.anime(max(.9, H / v), k => { y = haut ? lerp(bas, top, k) : lerp(top, bas, k); const p = oeil(y), w = vue(p, haut ? .42 * (1 - k) : -.5 + .3 * k); m.fixe.p = p; m.fixe.v = w; m.fixe.d = .001; pas(y - y0); });
  if (fin.garde) return; R.mainsScene = null; if (haut) { m.fige(sol, [sol[0] + dx * 3, y1 + 1.3, sol[2] + dz * 3], .5); await R.attend(.5); } if ('niv' in fin) { m.niv = fin.niv; m.releve(); } const o = haut ? sol : oeil(bas); m.defige(fin.x ?? o[0], fin.z ?? o[2]); m.y = m.hauteur(m.x, m.z);
}

/** Verse de l'eau sur une pierre posée à hauteur d'appui (x, y du dessus, z). suit(k) : l'eau qui tombe, de 0 à 1. */
export async function arrose(R, x, y, z, txt, { a, d = 1.0, h = 1.62, s = 1.9, suit } = {}) {
  const q = devant(R, x, y - .12, z, d, { a, h }), o = R.chose('seauEau'), f = R.suit(new Corde(R.M, .013, 9, 'eauRonde')), c = cos(q.a), sn = sin(q.a); let k = 0, t = 0, w = 0; f.montre(false); R.but(txt);
  R.mainsScene = dt => { w += dt; const X = lerp(.36, .30, k), Z = lerp(.42, .10, k), bx = x + c * X + sn * Z, by = y + lerp(-.02, .33, k), bz = z - sn * X + c * Z; o.pose(bx, by, bz, q.a, 0, t); if (t > .85) { const lx = -.150 * cos(t) - .250 * sin(t), ly = -.150 * sin(t) + .250 * cos(t), v = .05 + .05 * (t - .85), P = [bx + c * lx, by + ly, bz - sn * lx]; f.montre(true); f.r = .010 + .004 * sin(w * 23); f.tend(P, [P[0] - c * v, y + .004, P[2] + sn * v], -.02); } else f.montre(false); return { d: prises(o, VERSER).d }; };
  await R.anime(.35, v => { k = v; }); await R.toc('Verser', 'main'); R.J.son('eau'); await R.anime(.28, v => { t = 1.02 * v; }); let n = 0; await R.anime(s, v => { t = 1.02 + .30 * v; suit?.(v); if (v > (n + 1) * .34) { n++; R.J.son('eau'); } }, false); await R.anime(.32, v => { t = 1.32 * (1 - v); }); R.but(null); await R.anime(.28, v => { k = 1 - v; }); R.mainsScene = null; R.jette(o); R.jette(f); return q;
}
/** Fait rouler une pierre par quarts de tour. Rend la position où le joueur la pose : 0 feuilles debout de profil, 1 debout de face, 2 à plat. b : la chose ; (x, y, z) : le milieu de son lit. */
export async function tourne(R, b, x, y, z, txt, { a, d = 1.12, h = 1.52, e = .87, depart = 0 } = {}) {
  const q = devant(R, x, y + .16, z, d, { a, h }), c = cos(q.a), s = sin(q.a), E = new THREE.Vector3(e, e, e), r = .23 * e, base = quat(0, q.a, 0), pas = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)], sg = [1, -1, 1], cur = [quat(0, 0, PI / 2), quat(PI / 2, 0, 0), new THREE.Quaternion()][depart].clone(), dq = new THREE.Quaternion(), Q = new THREE.Quaternion(); let n = depart, th = 0, lev = 0, t = 0;
  const met = () => { dq.setFromAxisAngle(pas[n], th * sg[n]); Q.copy(base).multiply(dq).multiply(cur); const H = n ? r * (abs(cos(th)) + abs(sin(th))) : r; b.oriente(x, y + H + lev, z, Q, E); }; met(); R.mainsScene = dt => { t += dt; met(); const w = r * (1 + .32 * sin(2 * th)) + .02, o = .10 * sin(2 * th), g = k => ({ g: [x + c * w * k + s * .04, b.y + (k > 0 ? o : -o) - .02, z - s * w * k + c * .04], ax: [0, 1, 0], dn: [-s * .9 - c * k * .3, .1, -c * .9 + s * k * .3], ouv: 1 }); return { d: g(1), g: g(-1) }; };
  for (; ;) { R.bonRang = n === 2 ? 1 : 0; const k = await R.parmi([{ nom: 'Tourner', cle: 't' }, { nom: 'Poser', cle: 'p' }], txt); if (k === 'p') break; R.J.son('grince'); await R.anime(.40, v => { th = v * PI / 2; }); met(); cur.premultiply(dq.setFromAxisAngle(pas[n], PI / 2 * sg[n])).normalize(); th = 0; n = (n + 1) % 3; R.J.son('choc'); R.M.shake = .07; await R.attend(.04); }
  R.bonRang = null; R.but(null); R.mainsScene = null; return { n, q, Q: base.clone().multiply(cur), E, r };
}
/** Tient le soufflet : le fer F rougit tant qu'on souffle. On lâche quand il est à point. Rend vrai si la couleur est bonne. */
export async function souffle(R, S, F, txt, { bas = .46, haut = .75, feu } = {}) {
  const m = R.Ma, [px, , pz] = S.bout(), c = cos(m.a), s = sin(m.a); let ph = PI, t = F.t, off = 0, bon = true, br = 0; R.but(txt); R.bonTenu = () => t < (bas + haut) / 2; const lev = () => .13 + .27 * (.5 - .5 * cos(ph)); S.ouvre(lev());
  R.mainsScene = () => { const p = S.bout(.86); return { d: { g: p, ax: [-s, sin(S.k) * .6, -c], dn: [-c * .35, -1, s * .35] } }; };
  await R.tiens('Souffler', 'main', (dt, p) => { const p0 = Math.floor(ph / (2 * PI)); if (p) { ph += dt * 4.1; off = 0; } else { ph = lerp(ph, Math.round((ph - PI) / (2 * PI)) * 2 * PI + PI, min(1, dt * 3)); off += dt; } if (Math.floor(ph / (2 * PI)) > p0 || p && br === 0) { R.J.son('soufflet'); br = 1; } S.ouvre(lev()); t = clamp(t + dt * (p ? .118 : -.016)); F.chauffe(t); feu?.(p ? 1 : 0, t); if (t > .97) { bon = false; return true; } if (t > bas && off > .32) { bon = t <= haut; return true; } return false; });
  R.bonTenu = null; R.but(null); await R.attend(.25); R.mainsScene = null; return bon;
}

/** Amène une chose, des mains jusqu'à un endroit précis. */
export async function amene(R, o, P, a, s = .6, { rx = 0, rz = 0, arc = .12 } = {}) {
  const p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = quat(rx, a, rz), q = new THREE.Quaternion(); o.m.matrixWorld.decompose(p0, q0, new THREE.Vector3()); o.montre(true);
  await R.anime(s, k => { q.slerpQuaternions(q0, q1, k); o.oriente(lerp(p0.x, P[0], k), lerp(p0.y, P[1], k) + arc * sin(k * PI), lerp(p0.z, P[2], k), q); }); return o.pose(P[0], P[1], P[2], a, rx, rz);
}
/** Deux mains sur une corde. loin() : d'où elle vient. coup(fn) : une brassée, d'un seul mouvement ; fn(k) suit ce qu'elle entraîne. */
export function brassee(R, cd, loin, cote = 0) {
  const m = R.Ma, E = R.M.P.camera.position, queue = R.suit(new Corde(R.M, cd.r, 10)); let u = 0, l = 0;
  R.mainsScene = () => { const D = loin(), c = cos(m.a), s = sin(m.a), g = E.y - OEIL, z = lerp(.62, .30, u), P = q => [E.x - s * q + c * (.06 + cote), g + 1.17 - .10 * u + (q - .4) * .22, E.z - c * q - s * (.06 + cote)], A = P(z + .10 + l * .16), B = P(z - .20 + l * .10), d = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], L = hypot(...d), ax = d.map(v => v / L); cd.tend(D, A, min(.4, L * .012) * (1 - u)); queue.tend(B, [E.x + c * .42 + s * .25, g + .02, E.z - s * .42 + c * .25], .10); const h = (p, k) => ({ g: p, ax, dn: [-c * k * .85 - s * .3, .25, s * k * .85 - c * .3] }); return { d: h(A, 1), g: h(B, -1) }; };
  return { async coup(fn, s = .58) { R.J.son('tendue'); await R.anime(s, k => { u = fil(k, [[0, 0], [.55, 1], [1, 0]]); l = fil(k, [[0, 0], [.55, 0], [.76, 1], [1, 0]]); fn(fil(k, [[0, 0], [.58, 1], [1, 1]])); }, false); }, fin() { R.mainsScene = null; R.jette(queue); } };
}
/** Tire une corde à deux mains, une brassée par toucher. loin() : d'où vient la corde ; fn(k) : ce qu'elle entraîne, de 0 à 1. */
/** cote : de combien les mains s'écartent du milieu de la vue, pour que la corde ne cache pas la charge. */
export async function hisse(R, cd, loin, n, txt, fn, { nom = 'Tirer', dit, cote = 0 } = {}) {
  R.but(txt); const B = brassee(R, cd, loin, cote); for (let i = 0; i < n; i++) { await R.toc(nom, 'corde'); dit?.(i); await B.coup(k => fn((i + k) / n), .66); } R.but(null); return { fin: B.fin };
}
/** Marche dans la grande roue. W : { t: la roue, x, y, z } ; vise() : ce qu'on regarde ; leve(k) : la charge, 1 à la bonne hauteur ; dit(i) : ce qu'on crie d'en haut. */
export async function roue(R, W, txt, { vise, leve, dit, long = 2.5, dz = .12 } = {}) {
  const m = R.Ma, P = [W.x + .30, W.y - SOL_ROUE + OEIL, W.z + dz]; let v = 0, h = 0, ph = 0, i = 0, w = 0, rec = 0, der = 0; m.fige(P.slice(), vise(), .6); await R.attend(.6); R.but(txt); R.bonTenu = () => h < .99;
  const suit = R.chaque(dt => { const V = vise(), f = m.fixe; if (!f) return; const k = min(1, dt * 3); f.v = f.v.map((q, j) => q + (V[j] - q) * k); f.p = [P[0], P[1] + .028 * abs(sin(ph * PI)), P[2] + .012 * cos(ph * PI)]; f.d = .001; });
  R.mainsScene = () => { m.mu = clamp(abs(v) / 1.3); m.ph = ph; return {}; };
  await R.tiens('Marcher', 'marche', (dt, p) => {
    const vm = rec > 0 ? -1.7 : p ? (h > .84 ? .80 : 1.35) : 0; v += (vm - v) * min(1, dt * (p || rec > 0 ? 2.2 : 5)); W.tourne(v * dt / SOL_ROUE); h = max(0, h + v * dt * .32 / long); const p0 = Math.floor(ph); ph += abs(v) * dt / .72; if (Math.floor(ph) !== p0 && abs(v) > .15) R.J.son('pasBois'); if ((der -= dt) < 0 && abs(v) > .3) { der = 1.5 + Math.random(); R.J.son('grince'); }
    leve(h); if (rec > 0) { rec -= dt; if (rec <= 0) w = 0; return false; } for (const [q, j] of [[.02, 0], [.50, 1], [.84, 2], [1, 3]]) if (h > q && i <= j) { i = j + 1; dit?.(j); }
    if (h > 1.15) { R.J.son('choc'); R.M.shake = .35; rec = 1.5; i = 2; dit?.(4); return false; } return h > .985 && v < .05;
  }); R.bonTenu = null; R.but(null); suit(); R.mainsScene = null; return h;
}
/** Chasse deux coins opposés sous un étai : un coup d'un côté, un coup de l'autre. C : [coin du bas, coin du haut] ; coup(i, côté) après chaque coup ; faux(n) quand on frappe deux fois du même côté. */
export async function chasse(R, P, C, n, txt, { a, d = 1.42, h = 1.28, coup, faux } = {}) {
  const q = devant(R, P[0], P[1] + .22, P[2], d, { a, h }), c = cos(q.a), s = sin(q.a), mt = R.chose('maillet'), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), B = new THREE.Matrix4(), Q = new THREE.Quaternion(), dep = [0, 0], y0 = C.map(o => o.y); let sd = 1, u = 0, v = 0, der = 0, i = 0, f = 0, fin = 0;
  const met = () => C.forEach((o, j) => { const e = j ? 1 : -1; o.pose(P[0] + c * e * dep[j], y0[j] - (dep[0] + dep[1]) * .06 * j, P[2] - s * e * dep[j], o.a, 0, o.rz); }); met();
  // le maillet balaie à plat, de l'extérieur vers le coin
  R.mainsScene = () => { const T = [sd * lerp(.30, .70 - (sd > 0 ? dep[0] : dep[1]), v), P[1] + lerp(.52, sd > 0 ? .19 : .33, v), lerp(.34, .02, v)], w = sd * lerp(1.15, -.02, u) * v + sd * .25 * (1 - v), fx = Math.sin(w), fz = -cos(w), L = .60, pv = [T[0] + sd * .05, T[1], T[2] + L], o = [pv[0] + fx * (L - .29), pv[1] + .10 * (1 - u) * v, pv[2] + fz * (L - .29)], W = (x, z) => [c * x + s * z, -s * x + c * z], F = W(fx, fz), E = W(-fz * sd, fx * sd), O = W(o[0], o[2]); Y.set(F[0], -.06, F[1]).normalize(); Z.set(E[0], 0, E[1]).normalize(); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); Q.setFromRotationMatrix(B.makeBasis(X, Y, Z)); mt.oriente(P[0] + O[0], o[1], P[2] + O[1], Q); const g = prises(mt).d; g.dn = [-c * sd * .55 - s * .5, -.35, s * sd * .55 - c * .5]; return sd > 0 ? { d: g } : { g }; };
  R.but(txt); while (i < n) {
    R.bonRang = der > 0 ? 0 : 1; const k = await R.parmi([{ nom: 'À gauche', cle: -1 }, { nom: 'À droite', cle: 1 }]); if (k !== sd) { await R.anime(.10, x => { v = min(v, 1 - x); }); sd = k; } await R.anime(.14, x => { v = max(v, x); u = 0; }); await R.anime(.09, x => { u = x; }, false); R.J.son('maillet'); R.M.shake = .10;
    if (k === der) { f++; R.J.son('grince'); await faux?.(f, k); } else { const j = k > 0 ? 0 : 1, d0 = dep[j]; der = k; i++; R.anime(.10, x => { dep[j] = d0 + .055 * x; met(); }, false); fin = coup?.(i, k); } await R.anime(.18, x => { u = 1 - x; }); if (fin) break;
  } R.bonRang = null; R.but(null); await R.anime(.2, x => { v = 1 - x; }); R.mainsScene = null; R.jette(mt); return { q, f };
}
