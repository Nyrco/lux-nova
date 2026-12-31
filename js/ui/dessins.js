import { creer } from './dom.js';
// Dessins à la plume : un trait qui tremble un peu, des lavis pâles, comme dans un carnet de maître
// d'œuvre.
const { PI, sin, cos, sqrt, max, min, abs, floor } = Math;
const arrondi = (v) => Math.round(v * 10) / 10;
let graine = 1;
const alea = () => {
  graine = (graine * 16807) % 2147483647;
  return graine / 2147483647;
};

/** Trait à main levée passant par des points. */
export function trait(points, tremblement = 0.7, ferme = false) {
  const trace = [];
  for (let i = 0; i < points.length - (ferme ? 0 : 1); i++) {
    const depart = points[i];
    const arrivee = points[(i + 1) % points.length];
    const nombre = max(
      1,
      Math.round(Math.hypot(arrivee[0] - depart[0], arrivee[1] - depart[1]) / 13),
    );
    for (let pas = 0; pas < nombre; pas++) {
      const avance = pas / nombre;
      trace.push([
        depart[0] +
          (arrivee[0] - depart[0]) * avance +
          (pas ? (alea() - 0.5) * tremblement : (alea() - 0.5) * tremblement * 0.5),
        depart[1] +
          (arrivee[1] - depart[1]) * avance +
          (pas ? (alea() - 0.5) * tremblement : (alea() - 0.5) * tremblement * 0.5),
      ]);
    }
  }

  if (!ferme) {
    trace.push(points[points.length - 1]);
  }

  let chemin = `M${arrondi(trace[0][0])} ${arrondi(trace[0][1])}`;
  for (let i = 1; i < trace.length; i++) {
    chemin += `L${arrondi(trace[i][0])} ${arrondi(trace[i][1])}`;
  }

  return chemin + (ferme ? 'Z' : '');
}

const arcDeCercle = (cx, cy, rayon, angleDebut, angleFin, tremblement = 0.6) => {
  const nombre = max(5, Math.round((abs(angleFin - angleDebut) * rayon) / 7));
  const points = [];
  for (let i = 0; i <= nombre; i++) {
    const angle = angleDebut + ((angleFin - angleDebut) * i) / nombre;
    points.push([cx + cos(angle) * rayon, cy - sin(angle) * rayon]);
  }

  return trait(points, tremblement);
};

/** Arc brisé : largeur 2a, naissance y, flèche h. */
const arcBrise = (cx, y, demiLargeur, fleche, tremblement = 0.5) => {
  const rayon = (demiLargeur * demiLargeur + fleche * fleche) / (2 * demiLargeur);
  const points = [];
  for (let i = 0; i <= 12; i++) {
    const x = -demiLargeur + (demiLargeur * i) / 12;
    points.push([cx + x, y - sqrt(max(0, rayon * rayon - (x + demiLargeur - rayon) ** 2))]);
  }

  for (let i = 11; i >= 0; i--) {
    points.push([2 * cx - points[i][0], points[i][1]]);
  }

  return trait(points, tremblement);
};

const encre = (chemin, classe = 'encre', epaisseur = 1.3) =>
  creer('path.' + classe, { d: chemin, 'stroke-width': epaisseur });
const lavis = (chemin, couleur) => creer('path.lavis.' + couleur, { d: chemin });
const hachures = (x0, y0, x1, y1, pas, pente = 1) => {
  let chemin = '';
  for (let x = x0 - abs(y1 - y0); x < x1 + abs(y1 - y0); x += pas) {
    const a = [x, y1];
    const b = [x + (y1 - y0) * pente, y0];
    const borne = (q) => [max(x0, min(x1, q[0])), q[1]];
    if (b[0] < x0 || a[0] > x1) {
      continue;
    }

    const t = (q) => (q - a[0]) / (b[0] - a[0]);
    let A = a;
    let B = b;
    if (A[0] < x0) {
      A = [x0, a[1] + (b[1] - a[1]) * t(x0)];
    }

    if (B[0] > x1) {
      B = [x1, a[1] + (b[1] - a[1]) * t(x1)];
    }

    chemin += trait([A, B], 0.5);
  }

  return chemin;
};

const sol = (y, x0 = 6, x1 = 234) =>
  trait([[x0, y], [x1, y]], 1.1);
const herbe = (y, touffes = 16) => {
  let chemin = '';
  for (let i = 0; i < touffes; i++) {
    const x = 10 + alea() * 220;
    for (const ecart of [-2, 0, 2.4]) {
      chemin += `M${arrondi(x + ecart)} ${arrondi(y)}l${arrondi(ecart * 0.7 + alea() - 0.5)} ${arrondi(-3 - alea() * 4)}`;
    }
  }

  return chemin;
};

const assises = (x0, y0, x1, y1, rangs, longueur = 16) => {
  let chemin = trait([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 0.6, true);
  const hauteurRang = (y1 - y0) / rangs;
  for (let i = 0; i < rangs; i++) {
    const y = y0 + hauteurRang * i;
    if (i) {
      chemin += trait([[x0, y], [x1, y]], 0.6);
    }

    for (
      let x = x0 + longueur * (i % 2 ? 0.5 : 1) + alea() * 3;
      x < x1 - 4;
      x += longueur * (0.85 + alea() * 0.3)
    ) {
      chemin += trait([[x, y], [x, y + hauteurRang]], 0.4);
    }
  }

  return chemin;
};

const VIGNETTES = {
  cordeau: () => [
    lavis(`M78 96a42 42 0 0 1 84 0Z`, 'ocre'),
    encre(arcDeCercle(120, 96, 42, 0, PI), 'rouge', 1.5),
    ...Array.from({ length: 11 }, (_, i) => {
      const angle = ((i + 0.5) / 11) * PI;
      return encre(
        trait(
          [
            [120 + cos(angle) * 49, 96 - sin(angle) * 49],
            [120 + cos(angle) * (62 + (i % 2) * 9), 96 - sin(angle) * (62 + (i % 2) * 9)],
          ],
          0.8,
        ),
        'rouge',
        1.2,
      );
    }),
    encre(sol(96)),
    encre(herbe(96, 9)),
    encre(
      trait([[52, 128], [52, 84], [56, 84], [56, 128]], 0.4) +
        trait([[188, 128], [188, 84], [192, 84], [192, 128]], 0.4),
      'encre',
      1.5,
    ),
    encre(
      trait([[54, 97], [90, 101], [122, 102], [156, 101], [190, 97]], 0.5) +
        trait([[54, 99.5], [122, 104.5], [190, 99.5]], 0.5),
    ),
    encre(herbe(132, 14)),
    encre(sol(133, 20, 220), 'pale'),
  ],
  fouille: () => [
    lavis('M14 46H84V58H70V122H170V58H156V46H226V134H14Z', 'terre'),
    encre(
      trait(
        [[10, 46], [80, 46], [76, 84], [72, 120], [168, 120], [164, 84], [160, 46], [230, 46]],
        0.9,
      ),
      'encre',
      1.6,
    ),
    encre(herbe(46, 8)),
    encre(hachures(14, 50, 68, 70, 7) + hachures(172, 50, 226, 70, 7), 'pale', 1),
    encre(
      trait([[14, 76], [70, 76]], 1.6) +
        trait([[168, 76], [226, 76]], 1.6) +
        trait([[14, 104], [70, 104]], 1.6) +
        trait([[170, 104], [226, 104]], 1.6),
    ),
    ...Array.from({ length: 22 }, (_, i) =>
      encre(
        arcDeCercle((i < 11 ? 20 : 178) + (i % 11) * 4.6, 112 + (i % 3) * 7, 1.7, 0, 6.2, 0.3),
        'encre',
        0.8,
      ),
    ),
    encre(assises(86, 98, 154, 119, 2, 22)),
    encre(
      trait([[100, 98], [108, 38]], 0.5) +
        trait([[110, 98], [118, 38]], 0.5) +
        [0, 1, 2, 3, 4, 5]
          .map((i) =>
            trait([[101.4 + i * 1.3, 88 - i * 9.6], [111.4 + i * 1.3, 88 - i * 9.6]], 0.3),
          )
          .join(''),
    ),
  ],
  mur: () => [
    lavis('M60 40H150V126H60Z', 'pierre'),
    encre(assises(60, 40, 150, 126, 7, 19)),
    encre(sol(126)),
    encre(herbe(126, 8)),
    encre(
      trait([[172, 126], [170, 22]], 0.7) +
        trait([[176, 126], [174, 22]], 0.7) +
        trait([[60, 74], [196, 74]], 0.6) +
        trait([[60, 77], [196, 77]], 0.6) +
        trait([[166, 84], [180, 70]], 0.5) +
        trait([[166, 70], [180, 84]], 0.5),
    ),
    encre(trait( [[48, 32], [66, 32]], 0.3, ) + trait( [[48, 32], [48, 104]], 0.15, ), 'rouge', 1),
    creer('path.plein', { d: 'M45 104h6l-1 8-2 5-2-5Z' }),
  ],
  arc: () => [
    lavis(
      'M70 96A78 78 0 0 1 120 26A78 78 0 0 1 170 96H156A62 62 0 0 0 120 44A62 62 0 0 0 84 96Z',
      'pierre',
    ),
    encre(arcBrise(120, 96, 50, 70) + arcBrise(120, 96, 36, 52)),
    ...[0.16, 0.34, 0.52, 0.7, 0.88].flatMap((t) =>
      [-1, 1].map((s) => {
        const angle = 50;
        const H = 70;
        const R = (angle * angle + H * H) / (2 * angle);
        const r2 = (36 * 36 + 52 * 52) / 72;
        const g = t * Math.asin(H / R);
        const p = (rayon, c) => [120 + s * (c - rayon + rayon * cos(g)), 96 - rayon * sin(g)];
        return encre(trait([p(R, 50), p(r2, 36)], 0.3));
      }),
    ),
    encre(assises(64, 96, 86, 132, 3, 40) + assises(154, 96, 176, 132, 3, 40)),
    encre(
      trait([[86, 100], [154, 100]], 0.5) +
        trait([[120, 100], [120, 52]], 0.5) +
        trait([[90, 100], [116, 62]], 0.5) +
        trait([[150, 100], [124, 62]], 0.5) +
        trait([[96, 100], [96, 132]], 0.5) +
        trait([[144, 100], [144, 132]], 0.5),
      'ocre',
      1.8,
    ),
    encre(sol(132)),
  ],
  voute: () => [
    lavis(
      'M66 132V58A54 54 0 0 1 120 14A54 54 0 0 1 174 58V132H164V60A48 48 0 0 0 120 26A48 48 0 0 0 76 60V132Z',
      'pierre',
    ),
    encre(arcBrise(120, 60, 44, 36) + arcBrise(120, 60, 54, 46)),
    encre(
      trait([[66, 132], [66, 58]], 0.6) +
        trait([[76, 132], [76, 60]], 0.6) +
        trait([[164, 132], [164, 60]], 0.6) +
        trait([[174, 132], [174, 58]], 0.6),
    ),
    encre(
      trait([[58, 40], [120, 2], [182, 40]], 0.8) +
        trait([[70, 40], [170, 40]], 0.6) +
        trait([[92, 40], [120, 6], [148, 40]], 0.5),
      'ocre',
      1.7,
    ),
    encre(
      arcDeCercle(66, 118, 52, PI * 0.55, PI * 0.96) +
        arcDeCercle(174, 118, 52, PI * 0.04, PI * 0.45),
      'encre',
      1.5,
    ),
    encre(assises(8, 84, 24, 132, 4, 40) + assises(216, 84, 232, 132, 4, 40)),
    encre(sol(132, 2, 238)),
  ],
  verre: () => {
    const liste = [];
    [[58, 20], [120, 26], [182, 20]].forEach(([x, w], rang) => {
      const C = [
        ['bleu', 'rouge', 'ocre'], ['rouge', 'bleu', 'vert'], ['ocre', 'bleu', 'rouge'],
      ][rang];
      for (let i = 0; i < 4; i++) {
        const y = 52 + i * 20;
        liste.push(
          lavis(`M${x - w} ${y}h${2 * w}v20h${-2 * w}Z`, C[i % 3] + ' v'),
          lavis(
            `M${x} ${y + 1}l${w * 0.62} 9 ${-w * 0.62} 9 ${-w * 0.62}-9Z`,
            C[(i + 1) % 3] + ' v',
          ),
          encre(
            trait(
              [[x, y + 1], [x + w * 0.62, y + 10], [x, y + 19], [x - w * 0.62, y + 10]],
              0.4,
              true,
            ) +
              trait([[x - w, y + 20], [x + w, y + 20]], 0.4),
          ),
        );
      }

      liste.push(
        lavis(
          `M${x - w} 52A${w * 1.7} ${w * 1.7} 0 0 1 ${x} ${52 - w * 1.45}A${w * 1.7} ${w * 1.7} 0 0 1 ${x + w} 52Z`,
          C[2] + ' v',
        ),
        encre(arcBrise(x, 52, w, w * 1.45), 'encre', 1.8),
        encre(trait( [[x - w, 52], [x - w, 132], [x + w, 132], [x + w, 52]], 0.5, ), 'encre', 1.8),
      );
    });
    return liste;
  },
  plan: () => {
    const liste = [];
    const y = [44, 58, 92, 106];
    liste.push(lavis('M22 44H112V22H140V44H176A31 31 0 0 1 176 106H140V128H112V106H22Z', 'pierre'));
    liste.push(
      encre(
        trait([[22, 44], [112, 44], [112, 22], [140, 22], [140, 44], [178, 44]], 0.6) +
          trait([[22, 106], [112, 106], [112, 128], [140, 128], [140, 106], [178, 106]], 0.6) +
          trait([[22, 44], [22, 106]], 0.6) +
          arcDeCercle(178, 75, 31, -PI / 2, PI / 2),
        'encre',
        2.2,
      ),
    );
    for (let i = 0; i < 8; i++) {
      for (const q of [58, 92]) {
        if (i < 5 || i > 5) {
          liste.push(creer('path.plein', { d: `M${34 + i * 18} ${q - 2.4}h4.8v4.8h-4.8Z` }));
        }
      }
    }

    for (let i = 0; i < 5; i++) {
      liste.push(
        encre(
          trait([[36 + i * 18, 60], [54 + i * 18, 90]], 0.4) +
            trait([[54 + i * 18, 60], [36 + i * 18, 90]], 0.4),
          'rouge',
          0.9,
        ),
      );
    }

    for (const angle of [-1.1, -0.55, 0, 0.55, 1.1]) {
      liste.push(
        creer('path.plein', {
          d: `M${arrondi(178 + cos(angle) * 17 - 2)} ${arrondi(75 + sin(angle) * 17 - 2)}h4v4h-4Z`,
        }),
      );
    }

    return liste;
  },
  facade: () => [
    lavis('M58 134V42H92V60H148V42H182V134Z', 'pierre'),
    encre(
      trait(
        [[58, 134], [58, 8], [92, 8], [92, 60], [148, 60], [148, 8], [182, 8], [182, 134]],
        0.7,
      ),
      'encre',
      1.7,
    ),
    encre(trait( [[58, 60], [182, 60]], 0.5, ) + trait( [[58, 96], [182, 96]], 0.5, )),
    lavis('M105 78a15 15 0 1 0 30 0a15 15 0 1 0-30 0Z', 'bleu v'),
    encre(
      arcDeCercle(120, 78, 15, 0, 6.28) +
        arcDeCercle(120, 78, 5, 0, 6.28) +
        Array.from({ length: 10 }, (_, i) =>
          trait(
            [
              [120 + cos(i * 0.628) * 5, 78 + sin(i * 0.628) * 5],
              [120 + cos(i * 0.628) * 15, 78 + sin(i * 0.628) * 15],
            ],
            0.2,
          ),
        ).join(''),
    ),
    ...[[75, 11], [120, 14], [165, 11]].flatMap(([x, a]) => [
      lavis(`M${x - a} 134V116Q${x - a} 104 ${x} 100Q${x + a} 104 ${x + a} 116V134Z`, 'rouge'),
      encre(
        arcBrise(x, 116, a, a * 1.35) +
          arcBrise(x, 116, a - 3.4, a * 1.35 - 3.6) +
          trait([[x - a, 116], [x - a, 134]], 0.3) +
          trait([[x + a, 116], [x + a, 134]], 0.3),
      ),
    ]),
    ...[68, 82, 158, 172].map((x) =>
      encre(
        arcBrise(x, 28, 4.6, 7) +
          trait([[x - 4.6, 28], [x - 4.6, 52]], 0.3) +
          trait([[x + 4.6, 28], [x + 4.6, 52]], 0.3),
      ),
    ),
    encre(sol(134)),
  ],
  cloche: () => [
    encre(
      trait([[66, 132], [84, 18], [156, 18], [174, 132]], 0.7) +
        trait([[72, 132], [90, 26]], 0.7) +
        trait([[168, 132], [150, 26]], 0.7) +
        trait([[62, 26], [178, 26]], 0.6) +
        trait([[62, 34], [178, 34]], 0.6),
      'ocre',
      2,
    ),
    lavis('M102 46C102 74 96 88 86 100H154C144 88 138 74 138 46Q120 36 102 46Z', 'ocre'),
    encre(
      trait(
        [
          [86, 100], [92, 92], [98, 80], [101, 64], [102, 48], [110, 42], [120, 40], [130, 42],
          [138, 48], [139, 64], [142, 80], [148, 92], [154, 100],
        ],
        0.5,
        true,
      ),
      'encre',
      1.8,
    ),
    encre(trait( [[100, 72], [140, 72]], 0.4, ) + trait( [[94, 88], [146, 88]], 0.4, )),
    creer('path.plein', { d: 'M115 100h10l1 9a6 6 0 1 1-12 0Z' }),
    encre(trait( [[120, 34], [120, 40]], 0.2, ), 'encre', 3),
    encre(
      arcDeCercle(120, 78, 52, -0.4, 0.3) +
        arcDeCercle(120, 78, 60, -0.35, 0.25) +
        arcDeCercle(120, 78, 52, PI - 0.3, PI + 0.4) +
        arcDeCercle(120, 78, 60, PI - 0.25, PI + 0.35),
      'rouge',
      1.1,
    ),
  ],
  eglise: () => [
    lavis('M22 128V74H52V52H150V74A26 30 0 0 1 178 128Z', 'pierre'),
    encre(
      trait([[22, 128], [22, 38], [30, 12], [38, 38], [38, 128]], 0.6) +
        trait([[40, 128], [40, 38], [48, 12], [56, 38], [56, 74]], 0.6),
      'encre',
      1.6,
    ),
    encre(
      trait([[56, 56], [62, 40], [158, 40], [166, 56]], 0.7) + hachures(60, 41, 160, 55, 6),
      'ocre',
      1.2,
    ),
    encre(
      trait([[56, 56], [166, 56]], 0.5) +
        trait([[56, 88], [186, 88]], 0.5) +
        trait([[186, 88], [192, 100], [192, 128]], 0.5) +
        trait([[166, 56], [176, 62], [178, 88]], 0.5),
    ),
    encre(trait( [[112, 40], [116, 6], [120, 40]], 0.4, ), 'encre', 1.4),
    ...[66, 78, 90, 102, 128, 140, 152].map((x) =>
      lavis(`M${x - 3} 84V68Q${x - 3} 62 ${x} 60Q${x + 3} 62 ${x + 3} 68V84Z`, 'bleu v'),
    ),
    ...[66, 78, 90, 102, 128, 140, 152].map((x) =>
      encre(
        arcBrise(x, 68, 3, 7) +
          trait([[x - 3, 68], [x - 3, 84], [x + 3, 84], [x + 3, 68]], 0.3),
        'encre',
        1,
      ),
    ),
    ...[64, 80, 96, 132, 148, 164, 180].map((x) =>
      encre(
        arcBrise(x, 108, 4, 8) +
          trait([[x - 4, 108], [x - 4, 122], [x + 4, 122], [x + 4, 108]], 0.3),
        'encre',
        1,
      ),
    ),
    encre(sol(128)),
    encre(herbe(128, 7)),
  ],
};
export function vignette(nom) {
  graine = 7 + nom.length * 131;
  return creer('svg.vignette', { viewBox: '0 0 240 140', 'aria-hidden': 'true' }, VIGNETTES[nom]());
}

/** La manicule : main à l'index tendu, avec sa manchette. Elle montre vers la droite. */
export function manicule(classe = '') {
  return creer(
    'svg.manicule' + classe,
    { viewBox: '0 0 72 44', 'aria-hidden': 'true' },
    creer('path.fond', {
      d: 'M3 12 L17 10.5 L18.5 11.5 C23 9 28 8.2 33 9 C36 7 40.5 7.4 43.5 9.4 L64.5 12.6 C69.5 13.6 69.6 19.4 64.6 19.8 L47.5 19.6 C49.6 21.4 49.4 24.6 46.8 25.8 C48 28 47 30.8 44.4 31.4 C44.8 34 42.8 36 40 35.9 C33 37.6 24.6 37.4 18.6 34.6 L17.4 36 L4 35.4 Z',
    }),
    creer('path.trait', {
      d: 'M3 12 L17 10.5 L17.4 36 L4 35.4 Z M7.6 12 L8 35.4 M12.2 11.4 L12.7 35.8 M18.5 11.5 C23 9 28 8.2 33 9 C36 7 40.5 7.4 43.5 9.4 L64.5 12.6 C69.5 13.6 69.6 19.4 64.6 19.8 L42 19.4 M61 13 C62.6 14.6 62.6 17.4 61.2 19.4 M42 19.4 L47.5 19.6 C49.6 21.4 49.4 24.6 46.8 25.8 L38.6 25.6 M46.8 25.8 C48 28 47 30.8 44.4 31.4 L37.4 31 M44.4 31.4 C44.8 34 42.8 36 40 35.9 C33 37.6 24.6 37.4 18.6 34.6 M33 9 C36.4 11.6 38.4 13.8 38.2 17.4 C36.4 20 33 20.4 30 19',
    }),
  );
}

/** Petits signes en relief pour le sceau. */
export const SIGNES = {
  parle:
    'M4.5 6.2C8 4.6 16 4.6 19.5 6.2C21 8.6 21 12.6 19.5 15C16.6 16.2 13 16.4 10.4 16.2C9.4 18 7.4 19.6 5 20C6.2 18.6 6.6 17 6.4 15.6C5.6 15.4 5 15.2 4.5 15C3 12.6 3 8.6 4.5 6.2ZM7.6 9h8.8M7.6 12.2h6.2',
  main: 'M7.2 12.6V6.8a1.4 1.4 0 0 1 2.8 0V4.9a1.4 1.4 0 0 1 2.8 0v1.3a1.4 1.4 0 0 1 2.8 0v2a1.3 1.3 0 0 1 2.6 0v6.2c0 3.6-2.2 5.8-5.6 5.8-2.8 0-4.2-1.2-5.6-3.6L4.4 12.4c-.8-1.4.9-2.6 2-1.4Z',
  pose: 'M12 3v9.4M8.4 9l3.6 3.8L15.6 9M4.6 15.2h14.8v4.6H4.6ZM9.6 15.2v4.6M14.6 15.2v4.6',
  oeil: 'M2.8 12C6 7.4 9 5.8 12 5.8S18 7.4 21.2 12C18 16.6 15 18.2 12 18.2S6 16.6 2.8 12ZM12 8.8a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4Z',
  frappe: 'M5 5.4h9.6v5.4H5ZM14.6 7l4.6.6v1.2l-4.6.6M9 10.8h2.2V20H9Z',
  beche: 'M8.6 3.4h6.8M12 3.4V12M8 12h8v4.6c0 2.2-1.8 3.8-4 5-2.2-1.2-4-2.8-4-5Z',
  marche:
    'M8.2 4.2c2 0 2.6 2.2 2.2 4.4-.3 1.7-1 2.8-2.4 2.8s-2.4-1.4-2.4-3.4S6.6 4.2 8.2 4.2ZM6.4 13h3.4c0 1.6-.6 2.6-1.8 2.6S6.4 14.6 6.4 13ZM16 8.4c1.8 0 2.6 1.8 2.6 3.6s-1 3.4-2.4 3.4-2.2-1.2-2.4-2.8c-.3-2.2.4-4.2 2.2-4.2ZM14.4 17h3.4c0 1.6-.6 2.6-1.8 2.6s-1.6-1-1.6-2.6Z',
  feu: 'M12.4 2.8C13 6.6 17.8 9 17.8 14.4a5.8 5.8 0 0 1-11.6 0C6.2 11.6 8 10.2 8.6 7.8C10 8.8 10.7 9.8 10.9 11.2C12.2 9 12.8 6 12.4 2.8ZM12 14.4c1.5 1.4 2.1 2.4 2.1 3.5a2.1 2.1 0 0 1-4.2 0c0-1.1.6-2.1 2.1-3.5Z',
  affiche: 'M5.4 4.6l13.4-.8.6 15.6-14 .8ZM12 2.6v3M8.4 9.4l7-.4M8.6 12.6l6.8-.4M8.8 15.8l4.4-.3',
  corde: 'M6 4v16M6 5.4h9.6c3.4 0 3.4 4.6 0 4.6H9c-3.4 0-3.4 4.6 0 4.6h9M18 14.6v5',
};
/**
 * Ce que chacun sait faire, dessiné pour ceux qui ne lisent pas : [tracé, 'trait', épaisseur] ou
 * [tracé, 'lavis', couleur], dans un carré de 96.
 */
const TERRE = 'rgba(128,82,42,.42)';
const PIERRE = 'rgba(150,124,82,.38)';
const BOIS = 'rgba(172,112,52,.40)';
const FER = 'rgba(74,84,98,.46)';
const ROUGE = 'rgba(163,50,42,.46)';
const BLEU = 'rgba(39,74,128,.46)';
const OR = 'rgba(200,150,52,.46)';
const dessinPanier = (x, y, k = 1) => {
  const f = (a, b) => `${arrondi(x + a * k)} ${arrondi(y + b * k)}`;
  return [
    [`M${f(-20, 0)}L${f(-15, 26)}Q${f(0, 32)} ${f(15, 26)}L${f(20, 0)}Z`, 'lavis', BOIS],
    [`M${f(-20, 0)}Q${f(-13, -13)} ${f(0, -12)}Q${f(13, -13)} ${f(20, 0)}Z`, 'lavis', TERRE],
    [`M${f(-21, 0)}Q${f(0, 5)} ${f(21, 0)}L${f(15, 26)}Q${f(0, 32)} ${f(-15, 26)}Z`, 'trait', 2.4],
    [`M${f(-20, 0)}Q${f(-13, -13)} ${f(0, -12)}Q${f(13, -13)} ${f(20, 0)}`, 'trait', 2],
    [
      `M${f(-19, 9)}Q${f(0, 15)} ${f(19, 9)}M${f(-17, 18)}Q${f(0, 24)} ${f(17, 18)}M${f(-9, 3)}L${f(-7, 29)}M${f(8, 3)}L${f(7, 29)}`,
      'trait',
      1.3,
    ],
  ];
};

const dessinBeche = (w, fer) => [
  [`M${48 - w} 46h${2 * w}v16h${-2 * w}Z`, 'lavis', fer ? FER : BOIS],
  [`M${48 - w} 60h${2 * w}v12q${-w} 14 ${-2 * w} 0Z`, 'lavis', FER],
  [`M36 10h24M48 10V46`, 'trait', 3.2],
  [`M${48 - w} 46h${2 * w}v26q${-w} 14 ${-2 * w} 0Z`, 'trait', 2.6],
  [`M${48 - w} ${fer ? 52 : 61}h${2 * w}`, 'trait', 1.6],
];
const dessinMottes = [
  ['M8 86q8-10 17-3q7-8 14 3Z M58 86q9-12 18-4q8-5 12 4Z', 'lavis', TERRE],
  ['M6 87h84M9 86q8-10 16-3q7-8 14 3M58 86q9-12 18-4q8-5 12 4', 'trait', 1.8],
];
const dessinBloc = (x, y, largeur, hauteur) => [
  [`M${x} ${y}h${largeur}v${hauteur}h${-largeur}Z`, 'lavis', PIERRE],
  [`M${x} ${y}h${largeur}v${hauteur}h${-largeur}Z`, 'trait', 2.2],
];
const ENSEIGNES = {
  pelle: [...dessinBeche(14), ...dessinMottes],
  beche: dessinBeche(13),
  beche1: dessinBeche(18),
  beche2: dessinBeche(20, 1),
  panier1: [...dessinPanier(48, 40, 1.55), ['M17 42q-9 4-4 13M79 42q9 4 4 13', 'trait', 3]],
  brouette: [
    ['M22 34h48l-8 20H30Z', 'lavis', BOIS], ['M24 34q12-16 24-13q14-4 21 13Z', 'lavis', TERRE],
    ['M4 40l66 14M22 34h48l-8 20H30ZM24 34q12-16 24-13q14-4 21 13M30 54l-6 22M34 54l-3 22', 'trait', 2.4],
    ['M62 68a12 12 0 1 0 24 0a12 12 0 1 0-24 0M74 56v24M62 68h24M68 53l6 15', 'trait', 2.2],
  ],
  porte: [
    ...dessinPanier(48, 36, 1.25),
    ['M28 36q4-26 20-26q16 0 20 26', 'trait', 3],
    ['M10 88h76M22 80q6-6 12 0M60 82q6-6 13 0', 'trait', 1.8],
  ],
  gache: [
    ['M14 62h68l-9 22H23Z', 'lavis', BOIS], ['M20 62q14-13 28-9q14-6 27 9Z', 'lavis', PIERRE],
    ['M14 62h68l-9 22H23ZM20 62q14-13 28-9q14-6 27 9M46 56L78 12', 'trait', 2.6],
    ['M35 47l17 4l-3 11l-14-6Z', 'trait', 2.4],
  ],
  taille: [
    ...dessinBloc(18, 56, 60, 30),
    ['M52 56l12-24M58 58l12-24M64 32l6 2', 'trait', 2.4],
    ['M56 8h26v14H56Z', 'lavis', BOIS],
    ['M56 8h26v14H56ZM56 15H26', 'trait', 2.6],
    ['M28 66h12M34 74h20M60 70h10', 'trait', 1.3],
  ],
  pose: [
    ...dessinBloc(8, 66, 26, 18),
    ...dessinBloc(36, 66, 30, 18),
    ...dessinBloc(68, 66, 20, 18),
    ...dessinBloc(20, 46, 32, 18),
    ['M58 40l26-20l-4 26Z', 'lavis', FER],
    ['M58 40l26-20l-4 26ZM80 32q8 2 8-8t8-8', 'trait', 2.4],
  ],
  hale: [
    [
      'M30 20a18 18 0 1 0 36 0a18 18 0 1 0-36 0M42 20a6 6 0 1 0 12 0a6 6 0 1 0-12 0M48 2v12M30 22v66M66 22v34',
      'trait',
      2.4,
    ],
    ...dessinBloc(52, 58, 28, 24),
    ['M66 52v6M22 70l8 6l-4 10', 'trait', 2.2],
  ],
  roue: [
    ['M12 46a36 36 0 1 0 72 0a36 36 0 1 0-72 0', 'trait', 3],
    ['M19 46a29 29 0 1 0 58 0a29 29 0 1 0-58 0M48 10v72M12 46h72M23 21l50 50M73 21L23 71', 'trait', 1.6],
    ['M42 46a6 6 0 1 0 12 0a6 6 0 1 0-12 0', 'lavis', BOIS],
    ['M20 90L36 66M76 90L60 66M10 90h76', 'trait', 2.4],
  ],
  hache: [
    ['M22 84L62 22', 'trait', 3.6], ['M54 12q20 0 28 18q-14 10-28 6l-6-8Z', 'lavis', FER],
    ['M54 12q20 0 28 18q-14 10-28 6l-6-8Z', 'trait', 2.6], ['M50 78h38v10H50Z', 'lavis', BOIS],
    ['M50 78h38v10H50ZM56 83h20', 'trait', 2],
  ],
  marteau: [
    ['M44 34L36 88', 'trait', 4], ['M20 18h44l8 8l-8 8H20Z', 'lavis', FER],
    ['M20 18h44l8 8l-8 8H20Z', 'trait', 2.6], ['M66 60v26M62 60h8M80 54v32M76 54h8', 'trait', 2.4],
  ],
  verre: [
    ['M20 84V38q0-24 28-30q28 6 28 30v46Z', 'lavis', OR],
    ['M20 84V52h28v32Z M48 50V10q28 6 28 28v12Z', 'lavis', BLEU],
    ['M48 52h28v32H48Z', 'lavis', ROUGE],
    [
      'M20 84V38q0-24 28-30q28 6 28 30v46ZM48 8v76M20 51h56M34 51l14-20l14 20M34 84l14-20l14 20',
      'trait', 2.2,
    ],
  ],
  outil: [
    ['M24 84L66 20', 'trait', 3.6], ['M54 10l24 16l-8 12L46 22Z', 'lavis', FER],
    ['M54 10l24 16l-8 12L46 22Z', 'trait', 2.6], ['M20 88h60', 'trait', 2],
  ],
};
export const enseigne = (nom) => ENSEIGNES[nom] || ENSEIGNES.outil;
export const affiche = (nom) =>
  creer(
    'svg.croquis',
    { viewBox: '0 0 96 96', 'aria-hidden': 'true' },
    enseigne(nom).map(([chemin, genre, epaisseur]) =>
      genre === 'lavis'
        ? creer('path', { d: chemin, fill: epaisseur })
        : creer('path.encre', { d: chemin, 'stroke-width': epaisseur }),
    ),
  );
export const signe = (nom, classe = '') =>
  creer(
    'svg.signe' + classe,
    { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    creer('path', { d: SIGNES[nom] || SIGNES.main }),
  );
/** Bourse de cuir à cordon. */
export const bourse = () =>
  creer(
    'svg.sac',
    { viewBox: '0 0 32 32', 'aria-hidden': 'true' },
    creer('path.cuir', {
      d: 'M11.4 10.6C5.6 14.4 3.4 19.4 4.4 23.8C5.4 28.4 10 29.6 16 29.6S26.6 28.4 27.6 23.8C28.6 19.4 26.4 14.4 20.6 10.6Z',
    }),
    creer('path.cuir', {
      d: 'M11.6 9.2C9.6 6.8 8.8 5 9 3.4C11 4.6 12.4 3 14 3.4C15.4 4 16.8 2.8 18.2 3.4C19.8 3.8 21.2 4.4 23 3.4C23.2 5 22.4 6.8 20.4 9.2Z',
    }),
    creer('path.ombre', {
      d: 'M8.4 20.6C8.2 24.4 11 26.6 15 27M13.4 11.8C12.6 14 12.4 16 12.8 18M18.8 11.8C19.8 13.6 20.2 15.4 20.2 17',
    }),
    creer('path.lien', {
      d: 'M10.4 10C14 11 18 11 21.6 10M21 10.4C23.4 11.4 24.4 13.4 24 15.6M20.6 10.6C22 12.4 22.2 14.4 21.4 16.4',
    }),
  );
/** Un denier d'argent, frappé d'une croix. */
export const denier = () =>
  creer(
    'svg.denier',
    { viewBox: '0 0 20 20', 'aria-hidden': 'true' },
    creer('path.arg', {
      d: 'M10 1.4C14.8 1.2 18.4 5 18.6 9.8C18.7 14.6 15 18.5 10.2 18.6C5.4 18.8 1.6 15 1.4 10.2C1.3 5.4 5.2 1.6 10 1.4Z',
    }),
    creer('path.croix', { d: 'M10 5.2V14.8M5.2 10H14.8M10 3.4a6.6 6.6 0 1 0 .01 0' }),
  );
/** Le livre fermé à fermoir. */
export const livre = () =>
  creer(
    'svg.livre',
    { viewBox: '0 0 32 32', 'aria-hidden': 'true' },
    creer('path.fond', { d: 'M6 5.5C6 4.4 6.8 4 8 4H25.5V25.5H8.6C6.8 25.5 6 26.4 6 27.4Z' }),
    creer('path.tr', {
      d: 'M6 27.6C6 5.6 6 5.6 6 5.6C6 4.4 6.8 3.8 8.2 3.8H25.6V25.4H8.4C6.6 25.4 6 26.6 6 27.6C6 28.6 6.8 29 8 29H25.6V25.4M9.4 4V25.2M13 9.4h8.6M13 12.8h8.6M13 16.2h5.6M25.6 12.4h2.6v4.6h-2.6',
    }),
  );
/** Petit fleuron qui dit « la suite ». */
export const fleuron = () =>
  creer(
    'svg.fleuron',
    { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    creer('path', {
      d: 'M12 21C11.6 16.4 9 13.4 4.4 12.6C3 9.4 5.4 6.8 8 8C10 8.8 11 10.4 11.6 12.4C11.4 9 11.6 5.4 12 2.6C12.4 5.4 12.6 9 12.4 12.4C13 10.4 14 8.8 16 8C18.6 6.8 21 9.4 19.6 12.6C15 13.4 12.4 16.4 12 21Z',
    }),
  );

/** Lettrine peinte : cadre de couleur, entrelacs, capitale. */
export function lettrine(lettre, fond = 'lapis') {
  graine = lettre.charCodeAt(0) * 91;
  const vrilles = [];
  for (let i = 0; i < 4; i++) {
    const sensX = i % 2 ? -1 : 1;
    const sensY = i > 1 ? -1 : 1;
    const coinX = i % 2 ? 72 : 0;
    const coinY = i > 1 ? 72 : 0;
    vrilles.push(
      creer('path.vrille', {
        d: `M${coinX + sensX * 6} ${coinY + sensY * 34}C${coinX + sensX * 6} ${coinY + sensY * 14} ${coinX + sensX * 16} ${coinY + sensY * 6} ${coinX + sensX * 32} ${coinY + sensY * 6}C${coinX + sensX * 26} ${coinY + sensY * 11} ${coinX + sensX * 22} ${coinY + sensY * 18} ${coinX + sensX * 14} ${coinY + sensY * 17}C${coinX + sensX * 9} ${coinY + sensY * 16} ${coinX + sensX * 10} ${coinY + sensY * 10} ${coinX + sensX * 15} ${coinY + sensY * 11}`,
      }),
      creer('circle.goutte', { cx: coinX + sensX * 23, cy: coinY + sensY * 23, r: 2 }),
    );
  }

  return creer(
    'svg.lettrine.' + fond,
    { viewBox: '0 0 72 72', 'aria-hidden': 'true' },
    creer('rect.cadre', { x: 1.5, y: 1.5, width: 69, height: 69 }),
    creer('rect.champ', { x: 5, y: 5, width: 62, height: 62 }),
    vrilles,
    creer('text', { x: 36, y: 52, 'text-anchor': 'middle' }, lettre),
  );
}

/**
 * Coupe et profil de l'édifice, à la plume : ce qui est bâti est à l'encre et lavé, le reste en
 * pointillé.
 */
export function edifice(ouvrages, dims) {
  graine = 77;
  const avancement = (id) => ouvrages[id]?.p || 0;
  const dessin = [];
  const versX = (x) => 8 + (x - dims.xF + 2) * echelle;
  const echelle = 304 / (dims.xC + 16 - dims.xF + 4);
  const versY = (y) => 118 - y * echelle;
  const rectangle = (x0, y0, x1, y1) =>
    trait(
      [
        [versX(x0), versY(y0)], [versX(x1), versY(y0)], [versX(x1), versY(y1)],
        [versX(x0), versY(y1)],
      ],
      0.5,
      true,
    );
  const corps = (zone, x0, x1) => {
    for (const [id, y0, y1, couleur] of [
      ['fond', -5, -0.9, 'terre'], ['murs', 0, dims.yT, 'pierre'],
      ['trib', dims.yT, dims.yF, 'pierre'], ['haut', dims.yF, dims.yW, 'pierre'],
      ['char', dims.yW, dims.yW + 9, 'ocre'],
    ]) {
      const fait = avancement(zone + '-' + id);
      const contour = rectangle(x0, y0, x1, y1);
      if (fait > 0.02) {
        if (fait < 1) {
          dessin.push(encre(contour, 'pointe', 1));
          dessin.push(
            lavis(rectangle(x0, y0, x1, y0 + (y1 - y0) * fait), couleur),
            encre(rectangle(x0, y0, x1, y0 + (y1 - y0) * fait)),
          );
        } else {
          dessin.push(lavis(contour, couleur), encre(contour));
        }
      } else {
        dessin.push(encre(contour, 'pointe', 1));
      }
    }

    if (avancement(zone + '-haut') > 0.5) {
      for (let x = x0 + 3; x < x1 - 1; x += 6.25) {
        dessin.push(lavis(rectangle(x - 1, dims.yF + 2, x + 1, dims.yW - 1), 'bleu v'));
      }
    }
  };

  corps('n2', dims.xN, dims.xM);
  corps('n1', dims.xM, -6.25);
  corps('ch', 6.25, dims.xC + 12);
  {
    const fait = max(avancement('tr-murs') * 0.5, avancement('tr-haut'));
    const couleur = [-6.25, 6.25];
    const contour = rectangle(-6.25, 0, 6.25, dims.yW);
    const fondation = rectangle(-6.25, -5, 6.25, -0.9);
    dessin.push(
      avancement('tr-fond') > 0.02 ? lavis(fondation, 'terre') : '',
      encre(fondation, avancement('tr-fond') > 0.02 ? 'encre' : 'pointe', 1),
      fait > 0.02 ? lavis(rectangle(-6.25, 0, 6.25, dims.yW * fait), 'pierre') : '',
      encre(contour, fait >= 1 ? 'encre' : 'pointe', 1),
      encre(
        trait(
          [
            [versX(-6.25), versY(dims.yW)], [versX(0), versY(dims.yW + 10)],
            [versX(6.25), versY(dims.yW)],
          ],
          0.5,
        ),
        avancement('tr-char') >= 1 ? 'encre' : 'pointe',
        1,
      ),
    );
    if (avancement('fleche') > 0.5) {
      dessin.push(
        encre(
          trait(
            [
              [versX(-1.5), versY(dims.yW + 10)], [versX(0), versY(70)],
              [versX(1.5), versY(dims.yW + 10)],
            ],
            0.4,
          ),
        ),
      );
    }
  }

  {
    const fait = avancement('fa-port') * 0.5 + avancement('fa-rose') * 0.5;
    const contour = rectangle(dims.xF, 0, dims.xN, 33);
    const contourTours = rectangle(dims.xF, 33, dims.xN, 58);
    const tours = avancement('fa-tourS');
    if (fait > 0.01) {
      dessin.push(lavis(rectangle(dims.xF, 0, dims.xN, 33 * fait), 'pierre'));
    }

    dessin.push(encre(contour, fait >= 1 ? 'encre' : 'pointe', 1));
    if (tours > 0.01) {
      dessin.push(lavis(rectangle(dims.xF, 33, dims.xN, 33 + 25 * tours), 'pierre'));
    }

    dessin.push(encre(contourTours, tours >= 1 ? 'encre' : 'pointe', 1));
    const fl = trait(
      [
        [versX(dims.xF), versY(58)], [versX((dims.xF + dims.xN) / 2), versY(92)],
        [versX(dims.xN), versY(58)],
      ],
      0.5,
    );
    dessin.push(encre(fl, avancement('fa-flecS') >= 1 ? 'encre' : 'pointe', 1));
  }

  dessin.push(encre( trait( [[2, 118], [318, 118]], 1, ), ));
  return creer(
    'svg.edifice',
    {
      viewBox: '0 0 320 142',
      role: 'img',
      'aria-label': 'Profil de la cathédrale. À l’encre, ce qui est bâti.',
    },
    dessin,
  );
}
