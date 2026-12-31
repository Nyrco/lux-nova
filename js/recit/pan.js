import { OEIL } from './marche.js';
import { elever, leve, taille } from './chaine.js';
import { GrandeRoue } from './engins.js';
import { Murs, cheville, cintrer, echafaude, frappe, tailler } from './murs.js';
import { Passerelle, en } from './trajet.js';
import { PANS, cadre, lePlusBas, piecesDe } from './pans.js';
import { Carriere, sienne } from './pierres.js';
import { LIFT } from '../world/works.js';
import { clamp } from '../core/util.js';
const { PI, sin, cos, min, max, floor, atan2 } = Math;

// Un pan de grand mur, bâti comme la chapelle (murs.js) : une pierre brute au tréteau, droite, posée à côté, reprise, portée à pied, mise à sa place.
// Quand le mur passe au-dessus des bras, on monte l'échafaudage d'un étage ; quand un arc se ferme, on dresse son cintre. Rien d'autre ne bouge :
// les autres équipes ont fait leur part avant, et le temps ne passe qu'entre deux scènes. Quelles pierres, et d'où : pans.js.

/** Les montages d'un pan. U : ses pierres, dans l'ordre ; F : ses cintres ; k0 : l'étage où l'on arrive. n : combien de gestes ; paie : en deniers. */
export function montagesPan(U, F, k0, gages = 1) {
  const h = max(k0, ...U.map(o => o.etage)), M = []; for (let k = k0 + 1; k <= h; k++) M.push({ g: 'etage', k, r: U.findIndex(o => o.etage === k), n: 7, paie: 4 });
  for (const f of F) M.push({ g: 'cintre', f, r: f.r, genre: f.genre, n: f.a > 1.5 ? 4 : 2, paie: f.a > 1.5 ? 3 : 1 }); M.sort((a, b) => a.r - b.r); if (F.length) M.push({ g: 'decintre', r: U.length, n: 4, paie: 3 }); for (const X of M) X.paie = Math.round(X.paie * gages); return M;
}
/** Où il est le long des planches, sans en tomber. */
const lelong = (T, c, marge = .6) => { const q = T.K.q, u = cos(q.a) * (c[0] - q.x) - sin(q.a) * (c[2] - q.z), l = q.L / 2 - marge; return clamp(u, -l, l); };
const SUITES = {
  etage: {
    ic: 'pose', nom: () => 'Échafauder', but: () => 'Montez l’échafaudage d’un étage.', ou: T => en(T.K.q, 0, .5, T.pl.haut() + 1.2),
    pas: (T, X, i) => {
      if (i >= 4) return cheville(T, X, i - 4, X.k); const q = T.K.q, bas = T.pl.haut(X.k - 1), m = i < 2 ? -1 : 1, u = m * q.L / 4, p = en(q, u - m * 1.55, .62, bas + OEIL), v = en(q, u, .66, bas + 1.45);
      return { but: SUITES.etage.but(X), nom: i % 2 ? 'Poser les claies' : 'Dresser les perches', va: () => T.campe(p, v, { haut: true }), fait: () => echafaude(T, i % 2, p, v, bas) };
    },
  },
  cintre: {
    ic: 'pose', nom: () => 'Poser le cintre', but: X => X.genre === 'baie' ? 'Posez un petit cintre : la fenêtre va se fermer.' : X.f.f.rose ? 'Dressez le grand cintre rond, dans la rose.' : 'Dressez le cintre, sous l’arc.', ou: (T, X) => en(T.K.q, lelong(T, X.f.c), .3, T.pl.haut() + 1.2),
    pas: (T, X, i) => {
      const q = T.K.q, h = T.pl.haut(), der = i === X.n - 1, l = min(X.f.a * .6, 2.2), u = lelong(T, X.f.c) + (X.n > 2 ? [-l, l, 0, 0][i] : 0), y = clamp(X.f.c[1] + [.2, .2, .9, .2][i], h + .7, h + 2.2), p = en(q, clamp(u, -q.L / 2 + .5, q.L / 2 - .5), .72, h + OEIL), v = en(q, u, -.5, y), w = atan2(p[0] - v[0], p[2] - v[2]), va = () => { T.quoi.a = w; return T.campe(p, v); };
      if (der) { const B = [p[0] - sin(w) * .95, p[1] - .42, p[2] - cos(w) * .95]; return { but: 'Calez-le, d’un coup de maillet.', nom: 'Caler', va, fait: () => frappe(T, () => B, k => T.etat(k * .999)) }; }
      return { but: SUITES.cintre.but(X), nom: 'Poser le cintre', va, fait: () => cintrer(T, p, v, X.genre === 'baie' ? .42 : .62) };
    },
  },
  decintre: {
    ic: 'frappe', nom: () => 'Ôter le cintre', but: () => 'Ôtez le bois : la pierre doit se tenir seule.', ou: (T) => en(T.K.q, lelong(T, T.sousArc), .3, T.pl.haut() + 1.1),
    pas: (T, X, i) => {
      const R = T.R, q = T.K.q, c = T.sousArc, k = clamp(floor((c[1] - q.y0) / LIFT), T.K.k0, T.etage), h = T.pl.haut(k) /* à hauteur des coins, deux planchers plus bas peut-être */, u = lelong(T, c), p = en(q, u, .60, h + OEIL), v = en(q, u, -.6, clamp(c[1] + .6, h - .3, h + 2)); return {
        but: i < 3 ? 'Chassez les coins, sous le cintre.' : null, nom: 'Chasser les coins', va: () => { T.quoi.a = q.a; return T.campe(p, v, { haut: k < T.etage, d: i === 3 ? .5 : null }); }, async fait() {
          if (i < 3) { await frappe(T, k => [p[0] - sin(q.a) * .95, p[1] - .45 - .03 * (i + k), p[2] - cos(q.a) * .95], k => T.etat(k * .999)); return; } T.quoi.mt?.montre(false); R.mainsScene = null; R.J.son('craque'); await R.anime(1.1, k => T.etat(k * .999)); await R.attend(.6);
        },
      };
    },
  },
};
/** Une valeur, ou ce qui la calcule d'après le plan. */
const val = (x, R) => typeof x === 'function' ? x(R.M.plan.D, R) : x;

export class Pan extends Murs {
  get X() { return PANS[this.id]; }
  installe() {
    const R = this.R, M = R.M, W = M.W, B = M.B, X = this.X, D = M.plan.D, t = this.t, L = piecesDe(X, B.by[X.o], D); L.forEach((it, i) => { let A; B.prete(it, sienne(it.p, (c, b, q, F) => X.dans(c, b, A ??= X.arc?.(F), q, i, D))); });
    const K = this.K = cadre(X, L[0].p, lePlusBas(L.map(it => ({ p: it.p, part: it.part })))), [s, c] = K.dehors, C = this.C = new Carriere(M, X.o, { L, etage: K.etage, depart: K.depart, ensemble: X.ensemble, tot: X.tot, bois: X.bois, poste: o => ({ p: [o.c[0] + s * 1.2, o.c[1] + .7, o.c[2] + c * 1.2], y: K.sol(o.etage), v: o.c, a: K.q.a }) });
    this.N = C.N; for (const k of ['f', 'moi']) t[k] = t[k].map(v => min(v, C.N)); this.d = t.f.slice(); C.commence(t.f[2]); this.M = montagesPan(C.U, C.F, K.k0, this.D.gages); t.m = min(t.m, this.M.length); this.fini = this.complet; const der = C.F[C.F.length - 1]; this.sousArc = der ? der.c : L[0].p;
    /* les échafaudages d'avant s'en vont, le nôtre les remplace */ const V = new Set(L.flatMap(it => W.byItem.get(it) || [])); for (const q of V) q.main = 0; if (!X.sol) W.cols.set('pan', K.q); this.pl = new Passerelle(R, K, X); this.piece = {};
    this.lache = R.suit({ ote: () => { C.lache(); if (R.Ma.niv) R.Ma.change(null); this.marque = null; for (const q of V) { q.main = null; q.h = q.tgt = 0; } W.cols.delete('pan'); W.dirty = true; } }); this.etat(0); C.montre();
  }
  get q0() { return this.K.q; }
  get u0() { return this.X.up || 0; }
  niv(k) { return this.K.sol(k); }
  geste_(X) { return SUITES[X.g]; }
  dits_(X) { const t = this.t, k = X.g === 'cintre' ? X.genre : X.g, L = this.D.dits?.[k]; if (!L || (t.dits ||= []).includes(k)) return null; t.dits.push(k); return L; }
  get etage() { let k = this.K ? this.K.k0 : 0; for (let i = 0; i < this.t.m; i++) if (this.M[i].g === 'etage') k = this.M[i].k; return k; }
  get levee() { return !this.X.sol; }
  get large() { return false; }
  etat(k = 0) {
    const W = this.R.M.W, t = this.t, q = this.K.q; let h = this.K.k0, haut = h, dec = 0; this.M.forEach((X, i) => { const a = i < t.m ? X.n : i === t.m ? t.mi + k : 0; if (X.g === 'etage') { if (a > 0) h = X.k - 1 + clamp(a / 4); if (a >= 4) haut = X.k; } else if (X.g === 'cintre') { if (X.f.w) X.f.w.tenu = a / X.n; } else dec = a; });
    if (q.main !== h) { q.main = h; W.dirty = true; } if (dec) for (const f of this.C.F) if (f.w) { f.w.bas = min(dec, 3) * .08; f.w.tenu = 1 - clamp(dec - 3); }
    if (this.levee) { const P = this.piece, L = this.place(haut); P.ch ||= this.R.chose('cheville'); P.ch.pose(...en(q, this.u0, 1.05 + .17, L.y - 1.12 - .06), L.a); this.plante(L); } if (!k) { this.pl.dresse(this.etage); this.deplace(); }
  }
  /** La corde va de la potence à la grande roue, s'il y en a une. */
  plante(L) {
    const v = this.L; super.plante(L); if (this.L === v || !this.D.W) return; const R = this.R, P = [L.x - sin(L.a) * .11, L.y - .15, L.z - cos(L.a) * .11], [x, z] = val(this.D.W, R); if (!this.W) { this.W = new GrandeRoue(R, x, z, P, R.M.C.ground(x, z)); this.c1 = R.corde(.016, 12); } this.c1.tend(P, this.W.vers(P).brin(P), .3);
  }
  coin(bas, i) { if (bas) { const p = super.coin(true, i); if (this.D.gauche) { p[0] = 2 * this.B.x - p[0]; p[1] = this.R.M.C.ground(p[0], p[2]); } return p; } const S = 3, q = i % S, u = this.u0 + this.pl.s * (.80 + q * .78), p = en(this.K.q, u, .92, this.pl.haut()); return [...p, this.K.q.a + (q * 1.7 % 1 - .5) * .14, S]; }
  vide(c, l) { const [s, k] = this.K.dehors; return [s * l, k * l]; }
  // ── Ce qu'on peut faire ────────────────────────────────────────────────────
  actions(met) {
    const E = this.E, X = this.mt, M = this.marque; if (this.main) { met({ ou: () => M.c, nom: 'Poser la pierre', ic: 'pose', r: M.r }, 2, () => this.maconne()); return; }
    let la = [0, -99, 0]; const prends = () => { const o = this.bonne(); return la = o ? [o.x, o.y, o.z] : la; }, prendre = () => met({ ou: prends, nom: 'Prendre une pierre', ic: 'main', r: 1.3, si: () => !!this.bonne() }, 2, () => this.prendre());
    if (X && (this.haut || !this.etage)) { const S = this.geste_(X); met({ ou: () => S.ou(this, X), nom: S.nom(X), ic: S.ic, r: 2.4 }, 9, () => this.bati(X, S)); }
    if (this.haut) { prendre(); met({ ou: () => en(this.K.q, this.pl.ue, 1.15, this.pl.haut() + .7), nom: 'Descendre', ic: 'marche', r: 1.1 }, 11, () => this.echelle(false)); return; }
    met({ ou: () => E[0].ou(this), nom: E[0].nom, ic: 'frappe', r: 1.9, si: () => this.peut(0) }, 0, () => this.geste(0)); if (!this.etage) { prendre(); return; }
    met({ ou: () => E[1].ou(this), nom: E[1].nom, ic: E[1].ic, r: E[1].r, si: () => this.peut(1) }, 1, () => this.geste(1)); met({ ou: () => { const [x, z] = this.pl.bas(); return [x, this.pl.sol(x, z) + 1.3, z]; }, nom: 'Monter à l’échelle', ic: 'marche', r: 1.7 }, 11, () => this.echelle(true));
  }
  conseil1() { const X = this.mt; if (X && !this.haut && this.etage && !this.main) return [this.acts.find(x => x.j === 11), X.g === 'decintre' ? 'Remontez ôter le bois.' : 'Montez à l’échelle : le mur attend son bois.']; return super.conseil1(); }
  async echelle(haut) {
    const R = this.R, m = R.Ma, P = this.pl; R.but(null); R.J.son('pasBois'); await R.cligne(() => { this.haut = haut; if (haut) { this.deplace(); const p = en(this.K.q, this.u0 * .2, -.4, 0); m.pose(...P.arrivee, [p[0], p[2]], m.niv); } else { m.change(null); const [x, z] = P.bas(); m.pose(x + P.dir[0] * .8, z + P.dir[1] * .8, [this.B.x, this.B.z]); } R.J.son('pasBois'); }); this.vu = null;
  }
  /** Où se tient quelqu'un pour poser, ou pour prendre : sur les planches, ou par terre du côté où l'on travaille. */
  cote(c, haut) {
    const m = this.R.Ma, [s, k] = this.K.dehors; let b = null, bs = 1e9; for (const l of [.8, 1, 1.25, 1.5, 1.8, 2.2, 2.7, 3.2]) { for (let i = 0; i < 20; i++) { const a = i / 20 * 2 * PI, x = c[0] + sin(a) * l, z = c[2] + cos(a) * l; if (haut ? !this.pl.tour(x, z) : !m.auSol(() => m.libre(x, z, m.hauteur(x, z)))) continue; const w = l - ((x - c[0]) * s + (z - c[2]) * k) / l * .5; if (w < bs) { bs = w; b = [x, z]; } } if (b) break; } return b || (haut ? this.pl.arrivee : [c[0] + s * 1.4, c[2] + k * 1.4]);
  }
}

/** Les trois gestes d'un pan : tailler, lever, poser. o.taille : ce qui change ; o.roue : on lève en marchant dans la roue, et o.qui le commente ; o.sol : on ne lève rien, le mur se bâtit par terre. */
export const gestes = (o = {}) => {
  const T = taille(), L = leve({ roue: o.roue, ...(o.roue ? {} : { n: 3 }), qui: o.qui }); return [
    { ...T, but: 'Taillez une pierre, au tréteau.', paie: 2, fait: tailler, ...o.taille, aide: { ...T.aide, s: 10, ...o.taille?.aide } },
    { ...L, but: o.roue ? 'Montez les pierres, avec la grande roue.' : 'Montez les pierres, à la corde.', paie: o.sol ? .4 : 2 /* rien à gagner à un geste qu'on ne fait pas */, objet: 'bloc', aide: { ...L.aide, s: 10 } },
    { nom: 'Poser', ic: 'pose', but: 'Prenez une pierre, et portez-la à sa place.', paie: 10, dessin: 'pose', ou: T => { const [x, z] = T.pl.bas(); return [x, T.pl.sol(x, z) + .8, z]; }, fait: () => { }, aide: { ou: (T, i = 0) => { const [x, z] = T.pl.bas(), [s, c] = T.K.dehors; return [x + s * 1.2 + c * (i + .2) * .9, z + c * 1.2 - s * (i + .2) * .9, atan2(-s, -c)]; }, geste: 'pose', outil: 'TROWEL', s: 10 } },
  ];
};
/** Un pan à bâtir pierre par pierre. o : comme pour elever() (chaine.js) ; o.la : ce que les autres ont déjà bâti, [ouvrage, jusqu'où], et qui ne bouge plus ; o.plus : ce que rapportent les montages. */
export const pan = o => {
  const D = elever({ L: [], lot: 4, denier: 1, heure: [7.6, 17] /* le bois s'ôte après la dernière pierre, et il fait encore jour */, ...o }), pose = D.pose; return Object.assign(D, { classe: Pan, mur: () => null, tic: () => { }, avance(R, k) { for (const [id, p] of o.la) R.S.ouvrage(id, p, { eq: 0 }); if (o.date) R.S.date(...o.date(k, R)); }, pose(R, T) { pose(R, T); T.installe(); } });
};
