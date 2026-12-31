import { LIFT } from '../world/works.js';
import { GND } from '../world/terrain.js';
const { PI, sin, cos, abs, min, hypot, floor } = Math;

// Les pans de mur que le joueur bâtit lui-même, du chapitre 3 au chapitre 9 : quelles pierres du
// modèle lui reviennent, et d'où il les pose.
// Les autres équipes ont monté le reste avant qu'il arrive. Rien d'autre ne bouge pendant qu'il
// travaille (pan.js).
//
// o       l'ouvrage ;  pieces(D) : ses pièces, [nom dans le plan, x, z] ;  arc(F) : celui de ses
// arcs sur lequel tout se cale { s, a, ys, apex }, car la hauteur de l'église est au choix du
// joueur
// dans    (c, b, A, q, i, D) → la pierre est déjà là (-1), à poser (0), ou pour plus tard (1). c :
// son milieu ; b : sa boîte [x0, y0, z0, x1, y1, z1], dans le repère de la pièce ; A : l'arc ; q :
// ce qu'en dit le modèle ; i : quelle pièce
//   cote    de quel côté de la pièce on travaille (1 ou -1)
//   d       du milieu du mur au bord des planches ;  L : leur longueur
//   pied    d'où monte l'échafaudage. Rien : il est pendu au mur, juste sous la première pierre
// sol     on pose les pieds par terre : ni planches ni corde ;  up : où est la potence le long des
// planches ; l'échelle est à l'autre bout
// acces   l'échafaudage est trop haut pour une échelle : [le long du mur, vers le dehors, hauteur],
// celle par où l'on part, en bas
// ensemble : un seul cintre pour des arcs l'un dans l'autre ;  tot : il est là dès la première
// pierre ;  bois(f) : les seuls arcs qui en ont besoin
const rose = (F) => F.find((element) => element.rose).A;
const mince = (b) => b[5] - b[2] < 0.5;
const disque = (c, A) => hypot(c[0] - A.s, c[1] - A.ys);
export const PANS = {
  // le pied d'une travée du bas-côté et de ses deux contreforts, posé par terre
  murs: {
    o: 'ch-murs',
    pieces: () => [['aisleWall', 21.9, 12.5], ['buttress', 18.75, 12.5], ['buttress', 25, 12.5]],
    cote: -1,
    d: 0.92,
    L: 4.7,
    sol: 1,
    dans: (c, b) => (b[1] < 0.48 ? 0 : 1),
  },
  // la même travée, à la fenêtre : on ferme son arc, et l'on monte encore
  hauts: {
    o: 'ch-murs',
    pieces: () => [['aisleWall', 21.9, 12.5]],
    arc: (F) => F[0].A,
    cote: -1,
    d: 0.92,
    L: 4.7,
    pied: GND,
    up: 1.55,
    dans: (c, b, A) => (b[1] < A.ys + 0.05 ? -1 : b[1] < A.apex + 1.25 ? 0 : 1),
  },
  // le haut du grand mur, entre deux piles : après, il n'y a plus que le ciel
  tribunes: {
    o: 'ch-haut',
    pieces: () => [['cle', 15.6, 6.25]],
    cote: 1,
    d: 1.18,
    L: 5.9,
    up: 2.1,
    acces: [-3.1, 0.5, 6.2],
    dans: (c, b, A, q, i, dims) => (b[1] < dims.yW - 2.75 ? -1 : 0),
  },
  // le mur du bout du transept : la rose se ferme, et cinq rangs passent par-dessus
  transept: {
    o: 'tr-murs',
    pieces: () => [['transEnd', 0, 18.75]],
    arc: rose,
    cote: -1,
    d: 1.05,
    L: 11.4,
    up: 4.4,
    acces: [-4.6, 0.6, 6.2],
    dans: (c, b, acteur) =>
      (mince(b) && disque(c, acteur) < acteur.a + 0.2) || b[1] > acteur.apex + 2.9
        ? 1
        : b[1] < acteur.ys + 2.9 || abs(c[0]) > 2.7
          ? -1
          : 0,
  },
  // une grande arcade de la nef, entière
  nef: {
    o: 'n1-murs',
    pieces: () => [['arcade', -15.6, 6.25]],
    cote: 1,
    d: 1.18,
    L: 5.9,
    pied: 0,
    up: 2.1,
    dans: () => 0,
  },
  // le portail du midi : trois arcs l'un dans l'autre, devant celui de la porte
  portails: {
    o: 'fa-port',
    pieces: (dims) => [['front0s', dims.xF, 12.5]],
    arc: (F) => F[0].A,
    cote: -1,
    d: 2.5,
    L: 8,
    pied: GND,
    up: 2.9,
    bras: 1.6,
    ensemble: 1,
    dans: (c, b, A) =>
      b[1] < A.ys - 0.1
        ? -1
        : c[1] > A.ys + 4.3
          ? 1
          : c[2] > -0.3
            ? abs(c[0]) < 1.15 && c[1] < A.ys + 1.8
              ? 1
              : -1
            : abs(c[0]) > 3.4
              ? c[1] > A.ys + 2.1
                ? 1
                : -1
              : 0,
  },
  // les deux fenêtres de la tour, au-dessus des portes
  couchant: {
    o: 'fa-port',
    pieces: (dims) => [['towerSide', dims.xF + 6.25, 18.75]],
    arc: (liste) => liste.filter((element) => abs(element.A.s) > 1)[0].A,
    cote: -1,
    d: 1.2,
    L: 9.4,
    up: 3.6,
    acces: [-5.2, 0.6, 6.2],
    dans: (c, b, A) =>
      b[1] < A.ys - 0.3 ? -1 : b[1] > A.apex + 0.7 ? 1 : abs(c[0]) > 4.4 ? -1 : 0,
  },
  // la roue de la rose : le moyeu, les rayons, et les cercles
  rose: {
    o: 'fa-rose',
    pieces: (dims) => [['roseWall', dims.xF, 0]],
    arc: rose,
    cote: -1,
    d: 1.2,
    L: 8.6,
    up: 3.4,
    acces: [-5.2, 1.8, 6.2],
    tot: 1,
    bois: (f) => f.rose,
    dans: (c, b, acteur) => (mince(b) && disque(c, acteur) < acteur.a - 0.02 ? 0 : -1),
  },
  // une ouverture du clocher, là où pendront les cloches
  tours: {
    o: 'fa-tourS',
    pieces: (dims) => [['belfry', dims.xF + 6.25, 12.5]],
    arc: (F) => F.find((element) => element.f.oz > 5 && element.A.s < 0).A,
    cote: 1,
    d: 7.45,
    L: 9.4,
    up: 3.6,
    acces: [-5.2, 0.6, 6.2],
    dans: (c, b, A, q) =>
      b[1] < A.ys - 0.2
        ? -1
        : q.f.oz < 5 || abs(q.f.ox) > 0.1 || c[0] < -4.4 || c[0] > 0 || b[1] > A.apex + 1.4
          ? 1
          : 0,
  },
};
/** Les pièces du pan X, parmi celles de son ouvrage : L = [{ p: sa place dans le plan }]. */
export const piecesDe = (X, liste, D) =>
  X.pieces(D).map(
    ([k, x, z]) =>
      liste
        .filter((element) => element.p.key === k)
        .sort(
          (premier, second) =>
            hypot(premier.p.x - x, premier.p.z - z) - hypot(second.p.x - x, second.p.z - z),
        )[0],
  );
/**
 * Le bras levé : jusqu'où l'on pose, au-dessus des planches où l'on se tient ; et jusqu'où l'on se
 * baisse.
 */
const BRAS = 1.4;
const GENOU = 0.45;
/**
 * D'où l'on travaille, quand la plus basse des pierres à poser est en bas : le bout d'échafaudage q
 * (son milieu, son cap vers le dehors, son pied), la hauteur de chaque étage, l'étage k0 où l'on
 * arrive, et celui d'où l'on pose une pierre.
 */
export function cadre(X, p, bas = GND) {
  const angle = p.ang + (X.cote < 0 ? PI : 0);
  const sinus = sin(angle);
  const cosinus = cos(angle);
  const sus = !X.sol && X.pied == null;
  const y0 = X.sol ? GND : sus ? bas - GENOU - LIFT : X.pied;
  const bras = X.bras || BRAS;
  const k0 = X.sol ? 0 : sus ? 1 : floor((bas - bras - y0) / LIFT) + 1;
  const q = {
    x: p.x + sinus * X.d,
    z: p.z + cosinus * X.d,
    a: angle,
    y0,
    L: X.L,
    n: X.L > 7 ? 2 : 1,
    sus,
    it: [],
    h: 0,
    tgt: 0,
    idle: 99,
    D: 1.32,
    main: 0,
  };
  const sol = (k) => y0 + k * LIFT;
  return {
    q,
    sol,
    k0,
    dehors: [sinus, cosinus],
    etage: (o) => {
      let k = k0;
      if (k) {
        while (o.lo[1] >= sol(k) + bras) {
          k++;
        }
      }

      return k;
    },
    depart: [p.x - (cosinus * X.L) / 2, y0, p.z + (sinus * X.L) / 2],
  };
}

/** La plus basse des pierres à poser, dans des pièces déjà triées. */
export const lePlusBas = (liste) =>
  min(
    ...liste.map(({ p, part }) => {
      const array = part.geo.attributes.position.array;
      const id = part.sid;
      let y = 1e9;
      for (let v = 0; v < id.length; v++) {
        if (part.loc[id[v]].cl === 0 && array[v * 3 + 1] < y) {
          y = array[v * 3 + 1];
        }
      }

      return y + p.y;
    }),
  );
