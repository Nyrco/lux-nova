// Relecture automatique des chapitres : noms, gestes, sons, objets, et longueur des phrases (le
// joueur ne doit jamais avoir trop à lire).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHAPITRES, NOTES } from '../js/recit/chapitres.js';
import { GENS } from '../js/recit/acteurs.js';
import { FORMES } from '../js/recit/objets.js';
import { Props } from '../js/world/site.js';
import { CLIPS } from '../js/world/gestes.js';
import { PART } from '../js/world/people.js';
import { SIGNES } from '../js/ui/dessins.js';
import { TRAVAUX } from '../js/recit/travaux.js';
import { gage, prixDe, seul, Travail } from '../js/recit/travail.js';
import { OUTILS, outillage } from '../js/recit/fouille.js';
import { REGLAGES_OUTILS, REGLAGES_OUVRIERS } from '../js/reglages-outils.js';
import { POINTE, enMottes, migre, neuf } from '../js/recit/etat.js';
import { MOTTES } from '../js/world/mottes.js';
import { NMOTTES, auBord } from '../js/world/terre.js';
import { LOTS, PAN, PAR, PIED, bord, dispose, semelle } from '../js/recit/lits.js';
import { LAISSE, etape, passe, reprend } from '../js/recit/passe.js';
const { floor } = Math;
const lit = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
/** Enlève les commentaires d'un code, sans toucher aux textes entre guillemets. */
const sansCommentaires = (code) =>
  code.replace(
    /('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)|\/\*[\s\S]*?\*\/|(^|[\s;,{}()])\/\/.*$/gm,
    (tout, texte, avant) => texte ?? avant ?? '',
  );

/**
 * Le code d'un fichier, ramené à une forme unique : la mise en page et le nom donné au récit ne
 * changent rien à la relecture.
 */
const propre = (f, n) => ({
  n,
  s: sansCommentaires(lit(f))
    .replace(/\b(?:R|Q|recit)\s*\./g, 'Q.')
    .replace(/([([])\s+/g, '$1')
    .replace(/,?\s+([)\]])/g, '$1')
    .replace(/(\w):\s*\n\s*/g, '$1: '),
});
const src = CHAPITRES.map((_, i) => propre(`js/recit/ch/ch${i + 1}.js`, 'ch' + (i + 1)));
const sons = new Set([...lit('js/audio/son.js').matchAll(/case '(\w+)'/g)].map((m) => m[1]));
const dessins = lit('js/ui/dessins.js');
const foule = new Set([
  'manant', 'femme', 'enfant', 'bourgeois', 'moine', 'clerc', 'tailleur', 'macon', 'manoeuvre',
  'charpentier', 'terrassier', 'forgeron', 'verrier', 'eveque', 'garde',
]);
/* les travaux payés parlent au même moteur */
for (const n of [
  'fouille', 'echoppe', 'travaux', 'travaux2', 'chaine', 'metiers', 'metiers2', 'mouvement',
  'travail', 'murs', 'pan',
]) {
  src.push(propre(`js/recit/${n}.js`, n));
}

const tous = (s, re) => [...s.matchAll(re)];
const STR = "'((?:[^'\\\\]|\\\\.)*)'";
const chaque = (nom, f) =>
  test(nom, () => {
    const L = [];
    for (const { n, s } of src) {
      for (const p of f(s, n)) {
        L.push(n + ' : ' + p);
      }
    }

    assert.deepEqual(L, []);
  });

test('chaque chapitre a un titre, un dessin, des scènes', () => {
  CHAPITRES.forEach((c, i) => {
    assert.ok(c.titre.rang && c.titre.nom && c.texte, 'chapitre ' + (i + 1));
    assert.match(
      dessins,
      new RegExp(`(^|[\\s,{])${c.titre.image}(\\(|:)`, 'm'),
      'dessin ' + c.titre.image,
    );
    assert.ok(c.ouvrages.length && c.scenes.length >= 3);
    c.scenes.forEach((q, j) => {
      assert.ok(typeof (q.joue || q) === 'function', `scène ${j + 1}`);
      if (j && q.joue) {
        assert.ok(q.avant, `chapitre ${i + 1}, scène ${j + 1} : page de chronique absente`);
      }
    });
  });
});
chaque('les personnes existent', (s) =>
  [
    ...tous(s, /\bQ\.(?:dit|crie|rejoint|choix|cause|qui|sort)\(\s*'(\w+)'/g).map((m) => m[1]),
    ...tous(s, /\bQ\.personnages\.(\w+)/g).map((m) => m[1]),
    ...tous(s, new RegExp(`\\[\\s*'(\\w+)',\\s*${STR}`, 'g'))
      .filter((m) => / /.test(m[2]))
      .map((m) => m[1]),
  ].filter((k) => !GENS[k] && !foule.has(k) && !/^[a-z]\d+$/.test(k)),
);
chaque('les apparences existent', (s) =>
  tous(s, /\bQ\.qui\(\s*'\w+',\s*'(\w+)'/g)
    .map((m) => m[1])
    .filter((k) => !GENS[k] && !foule.has(k)),
);
chaque('les gestes existent', (s) =>
  [
    ...tous(s, /\bgeste: '([\w:]+)'/g),
    ...tous(s, /\.fait\('([\w:]+)'/g),
    ...tous(s, /\.pose\([^;]*?,\s*'([a-z]+)'(?:,\s*'[A-Z]+')?\)/g),
  ]
    .map((m) => m[1])
    .filter((k) => !CLIPS[k] && !/^boeuf|^(hachette|maillet|clair)$/.test(k)),
);
/* la brouette ne se tient pas : on la pousse (acteurs.js) */
chaque('les outils existent', (s) =>
  tous(s, /'([A-Z]{3,})'/g)
    .map((m) => m[1])
    .filter((k) => PART[k] == null && k !== 'BROUETTE'),
);
chaque('les sons existent', (s) =>
  [...tous(s, /\bson\('(\w+)'/g), ...tous(s, /\bson: '(\w+)'/g)]
    .map((m) => m[1])
    .filter((k) => !sons.has(k)),
);
chaque('les objets existent', (s) =>
  tous(s, /\bQ\.chose\('(\w+)'/g)
    .map((m) => m[1])
    .filter((k) => !FORMES[k] && !Props[k]),
);
chaque('les signes existent', (s) =>
  tous(s, /\bic: '(\w+)'/g)
    .map((m) => m[1])
    .filter((k) => !SIGNES[k]),
);
chaque('les notes existent', (s) =>
  tous(s, /\bapprend\('(\w+)'/g)
    .map((m) => m[1])
    .filter((k) => !NOTES[k]),
);
chaque('une réplique reste courte', (s) =>
  [
    ...tous(s, new RegExp(`\\b(?:dit|crie)\\('\\w+',\\s*${STR}`, 'g')).map((m) => m[1]),
    ...tous(s, new RegExp(`\\[\\s*'\\w+',\\s*${STR}`, 'g')).map((m) => m[1]),
  ]
    .filter((t) => t.length > 112)
    .map((t) => t.length + ' ' + t),
);
chaque('un but tient en une ligne ou deux', (s) =>
  [
    ...tous(s, new RegExp(`\\bbut\\(${STR}`, 'g')).map((m) => m[1]),
    ...tous(s, new RegExp(`\\b(?:rejoint)\\('\\w+',\\s*${STR}`, 'g')).map((m) => m[1]),
    ...tous(s, new RegExp(`\\bbut: ${STR}`, 'g')).map((m) => m[1]),
  ]
    .filter((t) => t.length > 78)
    .map((t) => t.length + ' ' + t),
);
chaque('pas plus de trois répliques sans agir', (s) =>
  tous(s, /\bQ\.dits\((\[[\s\S]*?\])\);/g)
    .filter((m) => (m[1].match(/\[\s*'\w+',/g) || []).length > 3)
    .map((m) => m[1].slice(0, 90)),
);
chaque('pas plus de trois réponses à une question', (s) =>
  tous(
    s,
    new RegExp(
      `\\bchoix\\((?:'\\w+'|null),\\s*[^\\[]*?\\[((?:\\s*${STR.replace(/\((?!\?)/g, '(?:')},?)+)\\]`,
      'g',
    ),
  )
    .filter(
      (m) =>
        tous(m[1], new RegExp(STR, 'g')).length > 3 ||
        tous(m[1], new RegExp(STR, 'g')).some((q) => q[1].length > 48),
    )
    .map((m) => m[1].slice(0, 120)),
);
chaque('typographie', (s) =>
  tous(s, new RegExp(STR, 'g'))
    .map((m) => m[1])
    .filter(
      (t) =>
        / /.test(t) &&
        /[a-zéè]/.test(t) &&
        (/\\'|—|\.\.\.|  | [!?;:](?<! [!?;:])/.test(t) || /[a-zé][!?;](?!=)/.test(t)),
    )
    .slice(0, 5),
);
test('une note du carnet reste courte', () => {
  for (const k in NOTES) {
    assert.ok(NOTES[k].t.length <= 150, k + ' ' + NOTES[k].t.length);
    assert.ok(NOTES[k].q, k);
  }
});

// ── Les travaux payés ────────────────────────────────────────────────────────
const lances = () =>
  CHAPITRES.flatMap((C) => [...C.scenes, C].flatMap((c) => [c.travail ?? []].flat()));
test('chaque travail est lancé une fois, et une seule', () => {
  assert.deepEqual([...lances()].sort(), Object.keys(TRAVAUX).sort());
});
test('un travail se fait seul, de bout en bout', () => {
  for (const id in TRAVAUX) {
    const D = TRAVAUX[id];
    const lots = D.n / (D.lot || 1);
    assert.ok(
      D.classe || (lots >= 5 && lots <= 14 && lots % 1 === 0),
      id + ' n ' + D.n + ' lot ' + D.lot,
    );
    assert.ok(D.etapes.length >= 1 && D.etapes.length <= 4, id);
    for (const e of D.etapes) {
      assert.ok(e.but && e.but.length <= 78, id + ' ' + e.but);
      assert.ok(e.paie > 0, id + ' : une étape sans paie');
      assert.ok(typeof e.fait === 'function' || e.porte, id + ' ' + e.nom);
      assert.ok(e.nom.length <= 20, id + ' ' + e.nom);
    }
  }
});
test('un travail commencé avant les petits gestes reprend au même point', () => {
  for (const id in TRAVAUX) {
    const D = TRAVAUX[id];
    if (D.classe) {
      continue;
    }

    const L = D.lot || 1;
    const s = {
      travail: {
        id,
        f: D.etapes.map((_, j) => 4 - j),
        moi: D.etapes.map(() => 1),
        eq: [],
        vus: [],
      },
    };
    const T = new Travail({ partie: s }, id, D);
    assert.deepEqual(
      T.t.f,
      D.etapes.map((_, j) => (4 - j) * L),
      id,
    );
    assert.deepEqual(new Travail({ partie: s }, id, D).t.f, T.t.f, id + ' : une seule fois');
    assert.ok(Math.abs(T.k - (5 - D.etapes.length) / (D.n / L)) < 1e-9, id);
  }
});
test('les aides : qui, à quelle étape, à quel prix', () => {
  for (const id in TRAVAUX) {
    const D = TRAVAUX[id];
    assert.ok(D.aides.length >= 2 && D.aides.length <= 5, id);
    for (const a of D.aides) {
      assert.ok(GENS[a.id], id + ' ' + a.id);
      assert.ok(D.etapes[a.j]?.aide, id + ' ' + a.id + ' ne sait pas quoi faire');
      const q = prixDe(id, a.id);
      assert.ok(Number.isInteger(q) && q >= 1, id + ' ' + a.id + ' : ' + q);
      for (const t of [a.dit, a.oui]) {
        assert.ok(t.length <= 112, a.id + ' ' + t.length + ' ' + t);
      }
    }

    assert.equal(new Set(D.aides.map((a) => a.id)).size, D.aides.length, id);
  }
});
test('en partant de rien, le premier aide se paie bien avant la fin', () => {
  for (const id in TRAVAUX) {
    const D = TRAVAUX[id];
    const u = seul(D);
    const p = prixDe(id, D.aides[0].id);
    assert.ok(p <= u * 0.6, `${id} : ${u} pour tout le travail, premier aide à ${p}`);
    assert.ok(
      p >= Math.min(u * 0.2, 150) && p >= 60,
      `${id} : un aide à ${p} pour ${u}, c'est trop peu`,
    );
  }
});
test('les outils du taillandier : on peut tous les acheter avant la fin de la fosse', () => {
  const D = TRAVAUX.fosse;
  const u = seul(D);
  let t = 0;
  for (const k in OUTILS) {
    let p = 0;
    let n = 0;
    for (const o of OUTILS[k]) {
      assert.ok(FORMES[o.type], o.type);
      assert.ok(o.n > n, o.type);
      n = o.n;
      if (o.prix) {
        assert.ok(o.prix > p, o.type);
        p = o.prix;
        t += p;
        assert.ok(o.nom.length <= 24 && o.dit.length <= 48, o.type);
      }
    }
  }

  assert.ok(t < u * 0.5, `${t} d'outils pour ${u} de paie`);
  assert.ok(
    Math.min(OUTILS.beche[1].prix, OUTILS.panier[1].prix) < prixDe('fosse', D.aides[0].id) / 2,
    'les outils viennent avant les bras',
  );
});
test('les outils suivent le fichier de réglages, et leurs phrases aussi', () => {
  const R = REGLAGES_OUTILS;
  const a = outillage(R);
  assert.deepEqual(a, OUTILS);
  assert.deepEqual(
    [a.beche[1].prix, a.beche[1].n, a.beche[2].prix, a.panier[1].prix, a.panier[2].n],
    [
      R.becheFerLarge.prix, R.becheFerLarge.mottes, R.becheFerTrempe.prix, R.grandeCorbeille.prix,
      R.brouette.mottes,
    ],
  );
  const b = outillage({
    ...R,
    becheFerLarge: { prix: 55, mottes: 5, secondes: 0.5 },
    becheFerTrempe: { prix: 90, mottes: 1, secondes: 4 },
    brouette: { prix: 200, mottes: 40 },
  });
  assert.deepEqual(
    [b.beche[1].prix, b.beche[1].n, b.beche[1].dit],
    [55, 5, 'Cinq mottes de terre d’un coup, et plus vite.'],
  );
  assert.ok(b.beche[1].v < b.beche[0].v);
  assert.equal(b.beche[2].dit, 'Une motte de terre d’un coup.');
  assert.equal(b.panier[2].dit, '40 mottes, et une roue pour les porter.');
  const c = outillage({
    ...R,
    beche: { mottes: 0, secondes: 0 },
    becheFerLarge: { prix: -3, mottes: 99, secondes: 50 },
    panier: {},
    brouette: { prix: 'x', mottes: 2.6 },
  });
  for (const k in c) {
    for (const o of c[k]) {
      assert.ok(Number.isInteger(o.n) && o.n >= 1, o.type);
      if (o.v != null) {
        assert.ok(o.v > 0.4 && o.v < 11, o.type);
      }

      if (o.nom) {
        assert.ok(Number.isInteger(o.prix) && o.prix >= 1, o.type);
      }
    }
  }

  assert.equal(c.beche[1].n, 12);
});
test('les ouvriers suivent le fichier de réglages : chacun y a son prix, et rien de trop', () => {
  assert.deepEqual(Object.keys(REGLAGES_OUVRIERS).sort(), Object.keys(TRAVAUX).sort());
  for (const id in TRAVAUX) {
    assert.deepEqual(
      Object.keys(REGLAGES_OUVRIERS[id]),
      TRAVAUX[id].aides.map((a) => a.id),
      id,
    );
    assert.ok(
      TRAVAUX[id].aides.every((a) => a.prix == null),
      id + ' : un prix hors du fichier',
    );
  }

  const t = { fosse: { gontier: 120, odon: -4, ermengarde: 1e6 } };
  assert.equal(prixDe('fosse', 'gontier', t, 100), 120);
  assert.equal(prixDe('fosse', 'gontier', t, 150), 180);
  assert.equal(prixDe('fosse', 'odon', t, 100), 1);
  assert.equal(prixDe('fosse', 'ermengarde', t, 100), 9999);
  const f = lit('js/reglages-outils.js');
  const L = [...f.matchAll(/Fait seul : (\d+) deniers\.\n  (\w+): \{/g)];
  assert.equal(L.length, Object.keys(TRAVAUX).length);
  for (const [, u, id] of L) {
    const D = TRAVAUX[id];
    assert.equal(+u, seul(D), id + ' : le repère écrit dans le fichier n’est plus juste');
  }
});
test('les mottes de la fosse : 252 par lit, toutes au-dedans, et l’on peut toujours continuer', () => {
  const P = [];
  for (let i = 0; i < MOTTES.length; i += 2) {
    P.push([42 + MOTTES[i] / 100, MOTTES[i + 1] / 100 - 4.2]);
  }

  assert.equal(P.length, 252);
  assert.equal(NMOTTES, 1008);
  const V = P.map((p, i) =>
    P.map((_, k) => k).filter((k) => k !== i && Math.hypot(P[k][0] - p[0], P[k][1] - p[1]) < 0.6),
  );
  P.forEach((p, i) => {
    assert.ok(auBord(...p) < -0.08, 'motte ' + i);
    assert.ok(
      V[i].length >= 2 && V[i].length <= 9,
      'motte ' + i + ' : ' + V[i].length + ' voisines',
    );
    assert.ok(
      V[i].every((k) => Math.hypot(P[k][0] - p[0], P[k][1] - p[1]) > 0.28),
      'motte ' + i + ' trop serrée',
    );
  });
  let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let e = 0; e < 4; e++) {
    const L = P.map(() => 0);
    let n = 0;
    for (;;) {
      const J = P.map((_, i) => i).filter((i) => L[i] < 4 && V[i].every((k) => L[k] >= L[i]));
      if (!J.length) {
        break;
      }

      L[J[Math.floor(r() * J.length)]]++;
      n++;
      for (const [i, W] of V.entries()) {
        for (const k of W) {
          assert.ok(Math.abs(L[i] - L[k]) <= 1);
        }
      }
    }

    assert.equal(n, 1008, 'une fosse qu’on ne peut pas finir');
  }
});
test('une fosse commencée en carrés se retrouve en mottes, aussi avancée', () => {
  for (const [l, v] of [
    ['1'.repeat(39) + '0'.repeat(45), 30], ['2'.repeat(20) + '1'.repeat(64), 90],
    ['3'.repeat(84), 250], ['3'.repeat(84), 252],
  ]) {
    const n0 = [...l].reduce((a, c) => a + +c, 0);
    const s = {
      ...neuf(),
      fosse: { l, v, b: 1 },
      travail: { id: 'fosse', f: [n0, v], moi: [20, 8], eq: [], vus: [] },
    };
    migre(s);
    const n = [...s.fosse.l].reduce((a, c) => a + +c, 0);
    assert.equal(s.fosse.l.length, 252);
    assert.match(s.fosse.l, /^[0-4]+$/);
    assert.ok(Math.abs(n / 1008 - n0 / 252) < 0.06, `${n0}/252 → ${n}/1008`);
    assert.deepEqual(s.travail.f, [n, s.fosse.v]);
    assert.ok(s.fosse.v <= n);
    assert.deepEqual(s.travail.moi, [80, 32]);
    const t = JSON.stringify(s);
    enMottes(s);
    assert.equal(JSON.stringify(s), t, 'une seule fois');
  }

  const a = neuf();
  enMottes(a);
  assert.deepEqual(a, neuf());
});
test('une partie d’avant la chapelle reprend au bon endroit', () => {
  const a = { ...neuf(), cx: undefined, ch: 3, sc: 1 };
  migre(a);
  assert.equal(a.works['cx-murs'].p, 1);
  assert.ok(a.faits.t_fosse && a.faits.t_pointe);
  const b = {
    ...neuf(),
    cx: undefined,
    ch: 0,
    sc: 4,
    choix: { fond: 1 },
    val: { solide: -1, lumiere: 0, coeur: 0, temps: 0 },
    travail: { id: 'fouille' },
  };
  migre(b);
  assert.deepEqual([b.sc, b.travail, b.val.solide, b.choix.fond], [4, null, 0, undefined]);
  const c = neuf();
  migre(c);
  assert.deepEqual(c, neuf());
});
test('passer l’intro laisse la partie au premier coup de bêche, avec ce qu’elle aurait appris', async () => {
  const { neuf } = await import('../js/recit/etat.js');
  const C = CHAPITRES[0];
  const s = neuf();
  C.intro(s);
  assert.equal(s.sc, C.scenes.length - 1);
  assert.equal(s.bourse, 0, 'aucun denier sans geste');
  assert.ok(s.flags.passe);
  for (const k of s.su) {
    assert.ok(NOTES[k], k);
  }

  const L = [...lit('js/recit/ch/ch1.js').matchAll(/apprend\('(\w+)'\)/g)].map((m) => m[1]);
  assert.deepEqual([...s.su].sort(), L.sort());
  C.intro(s);
  assert.equal(s.su.length, L.length, 'rien en double');
});

// ── Remplir les fosses ───────────────────────────────────────────────────────
test('chaque pierre a sa place dans la fosse, chaque seau son lit', () => {
  const lits = 4;
  const { lots, pierres } = dispose({ lits });
  const { L, P } = PAN;
  assert.equal(lots.length, lits * LOTS);
  assert.equal(pierres.length, lits * LOTS * PAR);
  pierres.forEach((p, i) => {
    const o = lots[p.lot];
    assert.equal(p.lot, floor(i / PAR), 'un seau, puis ses pierres');
    assert.equal(p.lit, o.lit);
    assert.ok(
      p.u - p.l / 2 >= o.u0 - 1e-6 && p.u + p.l / 2 <= o.u1 + 1e-6,
      `la pierre ${i} déborde de son mortier`,
    );
    assert.ok(
      p.v - p.p / 2 > -0.03 && p.v + p.p / 2 < P + 0.03 && Math.abs(p.u) + p.l / 2 <= L / 2 + 1e-6,
      `la pierre ${i} sort du pan`,
    );
    assert.ok(p.l > 0.28 && p.p > 0.38, `la pierre ${i} est trop petite`);
    for (const q of pierres.slice(0, i)) {
      if (q.lit === p.lit) {
        assert.ok(
          Math.abs(q.u - p.u) >= (q.l + p.l) / 2 - 1e-6 ||
            Math.abs(q.v - p.v) >= (q.p + p.p) / 2 - 1e-6,
          `deux pierres au même endroit : ${i}`,
        );
      }
    }
  });
  for (let b = 0; b < lits; b++) {
    const s = lots
      .filter((o) => o.lit === b)
      .reduce((a, o) => a + (o.u1 - o.u0) * (o.v1 - o.v0), 0);
    assert.ok(Math.abs(s - L * P) < 1e-6, 'un lit de mortier couvre tout le pan');
  }
});
test('la première fosse est vide, et le pied des murs en fait tout le tour', () => {
  const D = TRAVAUX.socle;
  const T = bord(D.pan.tour);
  const lits = D.n / (PIED.tours * PIED.rangs * PAR);
  const { lots, pierres } = semelle({ L: T.L, lits });
  assert.ok(!D.pan.murs, 'rien n’est bâti avant qu’on arrive');
  assert.equal(lits, 2);
  assert.equal(pierres.length, D.n);
  assert.equal(lots.length * PAR, D.n);
  const coin = (p) =>
    [
      [-1, -1], [1, -1], [1, 1], [-1, 1],
    ].map(([a, b]) => T.en(p.u + (a * p.l) / 2, p.v + (b * p.p) / 2));
  pierres.forEach((p, i) => {
    const o = lots[p.lot];
    assert.equal(p.lot, floor(i / PAR));
    assert.ok(
      p.u - p.l / 2 >= o.u0 - 1e-6 && p.u + p.l / 2 <= o.u1 + 1e-6,
      `la pierre ${i} déborde de son mortier`,
    );
    assert.ok(p.l > 0.45 && p.l < 0.95 && p.p > 0.36, `la pierre ${i} : ${p.l} sur ${p.p}`);
    for (const [x, z] of [...coin(p), T.en(p.u, p.v)]) {
      const d = auBord(x, z);
      assert.ok(d < 0.04 && d > -1.12, `la pierre ${i} sort du pied du mur : ${d}`);
    }

    for (const q of pierres.slice(0, i)) {
      if (q.lit === p.lit) {
        assert.ok(
          Math.abs(q.u - p.u) >= (q.l + p.l) / 2 - 1e-6 ||
            Math.abs(q.v - p.v) >= (q.p + p.p) / 2 - 1e-6,
          `deux pierres au même endroit : ${i}`,
        );
      }
    }
  });
  for (let b = 0; b < lits; b++) {
    assert.ok(
      Math.abs(
        lots.filter((o) => o.lit === b).reduce((a, o) => a + (o.u1 - o.u0) * (o.v1 - o.v0), 0) -
          T.L * PIED.P,
      ) < 1e-6,
      'un lit fait tout le tour',
    );
  }

  for (let i = PIED.rangs; i < lots.length; i++) {
    const m = (o) => (o.u0 + o.u1) / 2;
    assert.ok(
      Math.abs(m(lots[i]) - m(lots[i - PIED.rangs])) < 2.9,
      'on avance de proche en proche',
    );
  }
});
test('les fosses se remplissent par lits entiers', () => {
  for (const id of ['fondations', 'facade']) {
    const D = TRAVAUX[id];
    assert.equal(D.n % (LOTS * PAR), 0, id);
    assert.equal(D.lot % PAR, 0, id);
    assert.ok(D.pan, id);
  }
});

// ── Passer un chapitre ───────────────────────────────────────────────────────
test('on peut passer tous les chapitres, un par un', () => {
  assert.equal(LAISSE.length, CHAPITRES.length);
  const s = neuf();
  CHAPITRES.forEach((C, i) => {
    s.travail = { id: 'x' };
    s.sc = 1;
    passe(s, C);
    assert.equal(s.ch, i + 1);
    assert.equal(s.sc, 0);
    assert.equal(s.travail, null);
  });
  assert.deepEqual(
    Object.keys(TRAVAUX).filter((w) => !s.faits['t_' + w]),
    [],
  );
  assert.equal(s.refaire, undefined, 'les choix par défaut sont ceux de l’église de départ');
  assert.equal(s.bourse, 0);
  assert.deepEqual(
    s.su.filter((k) => !NOTES[k]),
    [],
  );
  assert.equal(new Set(s.su).size, s.su.length);
  assert.equal(s.flags.portail, 'jugement');
  assert.ok(POINTE.every((id) => s.works[id].p === 1));
});
test('ce que laisse une scène passée vient bien d’elle', () => {
  CHAPITRES.forEach((C, i) => {
    assert.equal(LAISSE[i].length, C.scenes.length, 'chapitre ' + (i + 1));
    const { s } = src[i];
    C.scenes.forEach((c, j) => {
      const t = String(c.joue || c);
      const l = LAISSE[i][j];
      const ou = `chapitre ${i + 1}, scène ${j + 1} : `;
      assert.equal(!!c.si, !!l.fixe, ou + 'réparation');
      for (const k in { ...l.choix, ...l.fixe }) {
        assert.ok(
          t.includes('choix.' + k) ||
            (s.split('choix.' + k + ' = ').length > 1 &&
              !C.scenes.some((o) => String(o.joue || o).includes(`choix.${k} = `))),
          ou + k,
        );
      }

      for (const k of (l.su || '').split(' ').filter(Boolean)) {
        assert.ok(
          t.includes(`apprend('${k}')`) ||
            (!C.scenes.some((o) => String(o.joue || o).includes(`apprend('${k}')`)) &&
              s.includes(`apprend('${k}')`)),
          ou + 'note ' + k,
        );
      }

      for (const k of (l.faits || '').split(' ').filter(Boolean)) {
        const n = k.replace(/^\d+/, '');
        assert.ok(
          new RegExp(`['.]${k}\\b|\\b${n}\\b`).test(s) || s.includes(`'${k.slice(0, -1)}'`),
          ou + 'fait ' + k,
        );
      }
    });
    const pris = [...s.matchAll(/choix\.(\w+) = /g)].map((m) => m[1]);
    const dits = LAISSE.flat().flatMap((l) => Object.keys({ ...l.choix, ...l.fixe }));
    assert.deepEqual(
      [...new Set(pris)].filter((k) => !dits.includes(k) && !['pieux', 'tombe'].includes(k)),
      [],
      'chapitre ' + (i + 1) + ' : un choix que personne ne prend à la place du joueur',
    );
  });
});
test('étape par étape, on arrive au même point qu’en passant les chapitres', () => {
  const a = neuf();
  const b = neuf();
  let n = 0;
  const doit = (C) =>
    [(C.scenes[a.sc] || C).travail || []]
      .flat()
      .find((w) => !a.faits['t_' + w] && !(TRAVAUX[w].si && !TRAVAUX[w].si({ partie: a })));
  for (const C of CHAPITRES) {
    for (let w; (w = doit(C)) || a.sc < C.scenes.length;) {
      const sc = a.sc;
      a.travail = w ? { id: w } : null;
      etape(a, C, w);
      n++;
      assert.equal(a.travail, null);
      assert.ok(w ? a.sc === sc && a.faits['t_' + w] : a.sc > sc);
      if (a.sc < C.scenes.length) {
        assert.ok(!C.scenes[a.sc].si, 'une scène de réparation, sans rien à réparer');
      }
    }

    a.ch++;
    a.sc = 0;
    passe(b, C);
    assert.deepEqual(a, b, 'après le chapitre ' + a.ch);
  }

  assert.ok(n > 60, n + ' étapes');
});
test('passer la fouille ne passe que la fouille', () => {
  const s = neuf();
  const C = CHAPITRES[0];
  C.intro(s);
  s.bourse = 7;
  s.travail = { id: 'fosse', f: [40, 12] };
  const su = [...s.su];
  etape(s, C, 'fosse');
  assert.equal(s.ch, 0);
  assert.equal(s.sc, 4);
  assert.equal(s.faits.t_fosse, 1);
  assert.ok(!s.faits.t_socle && !s.faits.t_pointe && s.choix.fond == null);
  assert.equal(s.travail, null);
  assert.equal(s.bourse, 7);
  assert.deepEqual(s.su, su);
});
test('une scène de réparation, passée, répare', () => {
  const s = neuf();
  s.ch = 7;
  s.sc = 3;
  s.choix.rose = 2;
  etape(s, CHAPITRES[7]);
  assert.equal(s.sc, 4);
  etape(s, CHAPITRES[7]);
  assert.equal(s.choix.rose, 1);
  assert.equal(s.choix.casse, 1);
  const t = neuf();
  t.ch = 8;
  t.sc = 4;
  t.choix.bronze = 0;
  etape(t, CHAPITRES[8]);
  assert.equal(t.sc, 5);
  etape(t, CHAPITRES[8]);
  assert.equal(t.faits['9refonte'], 1);
  const u = neuf();
  u.ch = 8;
  u.sc = 4;
  u.choix.bronze = 1;
  etape(u, CHAPITRES[8]);
  assert.equal(u.sc, 6);
  assert.ok(!u.faits['9refonte']);
  const v = neuf();
  v.ch = 4;
  v.sc = 3;
  v.choix.arc = 2;
  etape(v, CHAPITRES[4]);
  assert.deepEqual(v.refaire, { arc: 1 });
  v.par.arc = 1;
  delete v.refaire;
  etape(v, CHAPITRES[4]);
  assert.equal(v.refaire, undefined);
  etape(v, CHAPITRES[4]);
  assert.deepEqual(v.refaire, { arc: 0 });
  assert.equal(v.faits['5arc'], 1);
});
test('passer n’efface rien de ce qu’on vient de dire ou de gagner', () => {
  const g = neuf();
  const v = neuf();
  v.choix.poche = 1;
  v.su.push('mortier');
  v.par.H = 24;
  v.bourse = 30;
  v.outils.beche = 2;
  v.bel = 0.1;
  const a = reprend(JSON.stringify(g), v, true);
  assert.equal(a.choix.poche, 1);
  assert.equal(a.par.H, 24);
  assert.equal(a.bourse, 30);
  assert.equal(a.outils.beche, 2);
  assert.equal(a.bel, 1);
  assert.ok(a.choix !== v.choix);
  const b = reprend(JSON.stringify(g), v);
  assert.equal(b.bourse, 0);
  const d = neuf();
  d.ch = 9;
  d.sc = 1;
  d.choix.dit = [1, 2];
  etape(d, CHAPITRES[9]);
  assert.deepEqual(d.choix.dit, [1, 2, 0, 0, 0]);
});
test('passer garde les choix déjà faits', () => {
  const s = neuf();
  s.ch = 2;
  s.choix.haut = 24;
  s.choix.pierre = 0;
  s.su.push('lit');
  passe(s, CHAPITRES[2]);
  assert.equal(s.choix.haut, 24);
  assert.equal(s.choix.pierre, 0);
  assert.deepEqual(s.refaire, { H: 24 });
  assert.equal(s.su.filter((k) => k === 'lit').length, 1);
  const t = neuf();
  t.ch = 4;
  t.choix.arc = 2;
  t.par.arc = 1;
  passe(t, CHAPITRES[4]);
  assert.equal(t.faits['5arc'], 1);
  assert.deepEqual(t.refaire, { arc: 0 });
  const u = neuf();
  u.ch = 6;
  u.choix.long = 0;
  passe(u, CHAPITRES[6]);
  assert.deepEqual(u.refaire, { naveD: 2 });
});
