// La liste des dix chapitres, dans l'ordre, et les notes que le joueur retient dans son carnet.

import ch1 from './ch/ch1.js';
import ch2 from './ch/ch2.js';
import ch3 from './ch/ch3.js';
import ch4 from './ch/ch4.js';
import ch5 from './ch/ch5.js';
import ch6 from './ch/ch6.js';
import ch7 from './ch/ch7.js';
import ch8 from './ch/ch8.js';
import ch9 from './ch/ch9.js';
import ch10 from './ch/ch10.js';
export const CHAPITRES = [ch1, ch2, ch3, ch4, ch5, ch6, ch7, ch8, ch9, ch10];
/** Ce qu'on retient au carnet : t, la chose apprise ; q, qui l'a dite ou montrée. */
export const NOTES = {
  mur: {
    t: 'La vieille église est posée sur la terre brune. Le sol y bouge chaque hiver, et le mur s’est fendu.',
    q: 'Vu avec Colin, au pied du mur',
  },
  gravier: {
    t: 'À trois toises, sous l’argile, il y a un gravier dur. Le fer y chante.',
    q: 'Perrin, au puits',
  },
  pieux: {
    t: 'Sous l’eau, le chêne ne pourrit pas. À l’air, si.',
    q: 'Perrin, au fond de la fosse',
  },
  mortier: {
    t: 'Un bon mortier : trois seaux de sable pour un seau de chaux.',
    q: 'Les galettes d’Aélis',
  },
  gel: {
    t: 'Le gel fait éclater le mortier frais. De la Toussaint aux Rameaux, on ne maçonne pas.',
    q: 'Oudart, au coin du feu',
  },
  dure: {
    t: 'La pierre dure ne boit pas. La tendre boit, et le gel l’ouvre. Le bas d’un mur a toujours les pieds dans l’eau.',
    q: 'Renaud, devant le char de Gobert',
  },
  lit: {
    t: 'Une pierre a des feuilles, comme un livre. On la pose à plat, comme elle dormait dans la carrière.',
    q: 'Renaud, au bout du mur',
  },
  fil: {
    t: 'Le bois a un fil, comme la pierre a ses feuilles. Un fil coupé casse. Un nœud aussi.',
    q: 'Mahaut, devant ses chênes',
  },
  roue: {
    t: 'Un homme qui marche dans la grande roue lève autant que dix hommes.',
    q: 'Colin, au pied de la roue',
  },
  lune: {
    t: 'Le mortier met une lune entière à durcir. Avant, il s’effrite sous le pouce.',
    q: 'Aélis, devant son banc',
  },
  pluie: {
    t: 'La pluie lave le mortier frais. Ce qu’on maçonne sans toit, elle le reprend.',
    q: 'Renaud, devant le socle de l’autel',
  },
  mains: { t: 'En haut, on regarde ses mains. Jamais ses pieds.', q: 'Mahaut, sur le mur' },
  poussee: {
    t: 'Une voûte pousse les murs dehors. On les retient à l’épaule : ni plus bas, ni plus haut.',
    q: 'Oudart, avec Colin et Perrin',
  },
  cotes: {
    t: 'Au nord, le soleil n’entre jamais : on y a froid. Au midi, il entre trop : on n’y voit rien.',
    q: 'Thibaud et Colin, chacun à sa fenêtre',
  },
  verres: {
    t: 'Le verre bleu donne froid. Le verre rouge réchauffe comme une forge.',
    q: 'Colin, derrière les verres d’Héloïse',
  },
  ombre: {
    t: 'Quand une ombre a la taille de son homme, celle d’un mur a la taille du mur.',
    q: 'Colin, au pied du vieux pignon',
  },
  avant: {
    t: 'On sculpte par terre, avant de monter. Une fois la pierre là-haut, c’est trop tard.',
    q: 'Lambert, l’imagier',
  },
  nez: {
    t: 'Une pierre, on en ôte, on n’en remet pas. Un nez se laisse toujours un peu trop grand.',
    q: 'Lambert, devant saint Pierre',
  },
  rouge: {
    t: 'La lumière de la rose marche sur le dallage, vers le chœur. Un pas toutes les vingt cerises.',
    q: 'Jehanne',
  },
  cercle: {
    t: 'Un cercle entier tient tout seul : chaque bout s’appuie sur l’autre. Qu’on l’entame, et il s’ouvre.',
    q: 'Jehanne, avec un cercle de tonneau',
  },
  rose: {
    t: 'Un mur va fermer la nef au couchant. Héloïse y veut un trou, rond comme le soleil du soir. Et très grand.',
    q: 'Héloïse',
  },
  compte: {
    t: 'Six toises de nef mettent trois cents personnes au sec.',
    q: 'Thibaud, sous la pluie de Pâques',
  },
  voix: {
    t: 'Une voix grave porte loin, et les vieilles oreilles la gardent. Une voix claire se sonne d’une seule main.',
    q: 'Le maître, Perrin et Thibaud',
  },
  bronze: {
    t: 'Huit parts de cuivre pour une d’étain, elle tousse. Quatre pour une, elle chante. Deux pour une, elle casse.',
    q: 'Les trois barres de Josse',
  },
  froid: {
    t: 'Le bronze chaud ne veut pas qu’on le presse. Refroidi trop vite, il fait clac.',
    q: 'Aude',
  },
  branle: {
    t: 'Une cloche qui balance pousse à gauche, puis à droite. Le chêne plie. Le mur, non.',
    q: 'Gilles',
  },
  croix: {
    t: 'Douze croix sur les murs, une par apôtre. Chaque année, au même jour, on rallume leurs douze chandelles.',
    q: 'Jehanne',
  },
  cendre: {
    t: 'L’évêque écrit dans la cendre toutes les lettres, de A à Z. Avec elles, on peut écrire tous les noms.',
    q: 'Jehanne',
  },
  filet: {
    t: 'De loin, le bleu déborde sur ce qui le touche. Un filet blanc garde chacun chez soi.',
    q: 'Héloïse, devant ses deux rois',
  },
};
