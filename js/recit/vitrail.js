import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { GL, PAL, painter, verriereMaterials } from '../arch/glass.js';
import { Chose, TENUES } from './objets.js';
import { rng, clamp } from '../core/util.js';
const { PI, sin, cos, sqrt, max, min, ceil, hypot } = Math;

// Les verres du récit : la verrière qu'on juge de loin, le panneau qu'on assemble sur la table, la
// feuille qu'on coupe et
// qu'on lève vers le jour. Tout est dessiné en mètres, y vers le haut, comme on le voit du dedans.

/**
 * La grande baie d'un bas-côté : demi-largeur, rayon des arcs, hauteur de leur naissance, hauteur
 * du verre.
 */
export const BAIE = [1.12, 1.568, 3.097, 3.097 + sqrt(1.568 ** 2 - 0.448 ** 2)];
/** Contour d'une robe, moitié droite, de l'encolure à l'ourlet, en centièmes de la taille. */
const ROBE = [
  [5, 85.5], [11, 83], [17, 78], [21, 68], [22.5, 56], [21.5, 40], [23.5, 20], [26.5, 1],
];
const lisse = (liste, nombre = 6) => {
  const liste2 = [];
  for (let i = 0; i < liste.length - 1; i++) {
    const a = liste[max(0, i - 1)];
    const b = liste[i];
    const c = liste[i + 1];
    const d = liste[min(liste.length - 1, i + 2)];
    for (let j = 0; j < nombre; j++) {
      const t = j / nombre;
      liste2.push(
        [0, 1].map(
          (k) =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t),
        ),
      );
    }
  }

  liste2.push(liste[liste.length - 1]);
  return liste2;
};

const CONTOUR = lisse(ROBE);
const trace = (x, liste, ferme = true) => {
  x.beginPath();
  liste.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])));
  if (ferme) {
    x.closePath();
  }
};

/**
 * Le contour en mètres. X, Y : les pieds ; h : la taille ; l : largeur ; s : côté ; e : décalage
 * vers le dehors.
 */
export const bord = (X, Y, h, l = 1, s = 1, e = 0) =>
  CONTOUR.map(([u, v]) => [X + s * (((u * h) / 100) * l + e), Y + (v * h) / 100]);
const tour = (X, Y, h, l, e = 0) => [
  ...bord(X, Y, h, l, 1, e),
  ...bord(X, Y, h, l, -1, e).reverse(),
];

/** Ciel de pièces bleues, taillées à la main. */
function ciel(x, D, r, x0, x1, y0, y1, c = 0.15, cs = ['b1', 'b2', 'b1', 'bd']) {
  const nombre = ceil((x1 - x0) / c);
  const m = ceil((y1 - y0) / c);
  const G = Array.from({ length: m + 1 }, (_, j) =>
    Array.from({ length: nombre + 1 }, (_, i) => [
      x0 + (i + (i % nombre ? (r() - 0.5) * 0.55 : 0) + (j & 1 && i % nombre ? 0.5 : 0)) * c,
      y0 + (j + (j % m ? (r() - 0.5) * 0.45 : 0)) * c,
    ]),
  );
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < nombre; i++) {
      D.poly([G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]], r.pick(cs));
    }
  }
}

/**
 * Personnage debout. o : { robe, filet: 'blanc'|'jaune'|null, loin, eveque, l } ; loin : tel qu'on
 * le voit de l'autre bout du chœur.
 */
function saint(
  x,
  D,
  action,
  X,
  Y,
  h,
  { robe = 'r1', filet = null, loin = 0, eveque = 0, l = 1 } = {},
) {
  const s = h / 100;
  const p = (u, v) => [X + u * s * l, Y + v * s];
  const T = tour(X, Y, h, l);
  const vire = loin && !filet;
  const R = vire ? [112, 26, 158] : robe;
  const lead = D.lead;
  if (loin && filet !== 'blanc') {
    for (const [w, a] of [[9, 0.22], [6, 0.34], [3.4, 0.55]]) {
      trace(x, T);
      x.lineWidth = w * s;
      x.lineJoin = 'round';
      x.strokeStyle = filet ? `rgba(60,160,60,${a})` : `rgba(98,26,176,${a})`;
      x.stroke();
    }
  }

  // la crosse ou le sceptre, à main droite de qui nous regarde
  {
    const u = -27.5;
    const t = eveque ? 98 : 80;
    D.poly([p(u - 1.1, 1), p(u + 1.1, 1), p(u + 1.1, t), p(u - 1.1, t)], 'j', lead * 0.8);
    if (eveque) {
      const liste = [];
      for (let i = 0; i <= 26; i++) {
        const angle = PI - (i / 26) * 9.2;
        const k = 6.6 * (1 - (i / 26) * 0.82);
        liste.push(p(u + 6.6 + cos(angle) * k, t + sin(angle) * k));
      }

      for (const [w, c] of [[2.9 * s, '#000'], [2.9 * s - 2 * lead * 0.8, 'rgb(236,180,48)']]) {
        trace(x, liste, false);
        x.lineCap = 'butt';
        x.lineJoin = 'round';
        x.lineWidth = w;
        x.strokeStyle = c;
        x.stroke();
      }
    } else {
      D.disc(...p(u, t + 3), 3.4 * s, 'j', lead * 0.8);
      D.disc(...p(u, t + 3), 1.5 * s, 'r1', lead * 0.5);
    }
  }

  if (filet) {
    trace(x, T);
    x.lineJoin = 'round';
    x.lineWidth = 4.4 * s + lead * 2;
    x.strokeStyle = '#000';
    x.stroke();
    trace(x, T);
    x.lineWidth = 4.4 * s;
    x.strokeStyle =
      filet === 'blanc' ? 'rgb(228,234,224)' : loin ? 'rgb(70,152,58)' : 'rgb(240,184,46)';
    x.stroke();
    for (let i = 1; i < CONTOUR.length; i += 5) {
      for (const g of [-1, 1]) {
        const [u, v] = CONTOUR[i];
        const w = CONTOUR[i - 1];
        const nx = v - w[1];
        const ny = w[0] - u;
        const distance = hypot(nx, ny) || 1;
        const A = p(g * u, v);
        const B = [A[0] - ((g * nx) / distance) * 2.2 * s, A[1] - (ny / distance) * 2.2 * s];
        D.line([A, B], lead * 0.55, 1);
      }
    }
  }

  trace(x, T);
  x.fillStyle = D.col(R);
  x.fill();
  x.save();
  trace(x, T);
  x.clip();
  {
    const liste = [-2, 14, 30, 46, 60, 73, 90];
    const S = R;
    for (let i = 0; i < liste.length - 1; i++) {
      for (const g of [-1, 1]) {
        const a = 3 + action() * 5;
        const b = -action() * 5;
        D.poly(
          [
            p(0, liste[i]),
            p(g * 34, liste[i] + a),
            p(g * 34, liste[i + 1] + (i < 5 ? a + b * 0.4 : 20)),
            p(0, liste[i + 1] + (i < 5 ? 0 : 20)),
          ],
          S,
          lead * 0.75,
        );
      }
    }
  }

  for (const g of [-1, 1]) {
    for (const [a, b, c] of [[8, 11, 15], [12, 15, 20], [16, 18.5, 24]]) {
      D.line([p(g * a, 70), p(g * (a - 1.5), 46), p(g * b, 24), p(g * c, 1)], 0.55 * s, 0.62);
    }
  }

  D.poly([p(-3.6, 1), p(3.6, 1), p(3.6, 84), p(-3.6, 84)], 'j', lead);
  for (let i = 0; i < 11; i++) {
    D.disc(...p(0, 6 + i * 7.4), 1.7 * s, i & 1 ? 'v' : 'b1', lead * 0.6);
  }

  D.poly([p(-24, 4.5), p(24, 4.5), p(27, 1), p(-27, 1)], 'j', lead);
  x.restore();
  trace(x, T);
  x.lineWidth = lead * 1.25;
  x.strokeStyle = '#000';
  x.stroke();
  // manches et mains : l'une bénit, l'autre tient le bâton
  D.blob([p(-15, 74), p(-23, 62), p(-26, 55), p(-20, 51), p(-13, 58)], R, lead);
  D.disc(...p(-26.5, 55), 3.1 * s, 'f', lead * 0.8);
  D.blob([p(15, 72), p(16, 58), p(9, 53), p(6, 58), p(9, 68)], R, lead);
  D.poly([p(9.5, 52.5), p(6, 57), p(4, 55.4), p(7.4, 50.8)], 'w', lead * 0.7);
  D.blob([p(6.4, 53), p(4, 56), p(1.6, 62), p(3.0, 62.6), p(5.6, 60), p(8, 55)], 'f', lead * 0.8);
  // tête
  D.poly([p(-3.6, 83), p(3.6, 83), p(3.2, 88), p(-3.2, 88)], 'f', lead * 0.7);
  const H = [124, 84, 40];
  if (!eveque) {
    D.disc(...p(0, 92.6), 7.7 * s, H, lead * 0.8);
  }

  D.blob(
    [p(-5.6, 97), p(5.6, 97), p(6.6, 92), p(4.4, 85.6), p(0, 83.4), p(-4.4, 85.6), p(-6.6, 92)],
    'f',
    lead * 0.9,
  );
  if (!eveque) {
    D.blob(
      [p(-5.2, 89.5), p(-2, 88), p(2, 88), p(5.2, 89.5), p(3.8, 83.5), p(0, 80.5), p(-3.8, 83.5)],
      H,
      lead * 0.7,
    );
  }

  for (const g of [-1, 1]) {
    D.line([p(g * 1.3, 93.6), p(g * 2.8, 94.1), p(g * 4.3, 93.4)], 0.5 * s, 0.95);
    D.line([p(g * 1.2, 95.4), p(g * 4.6, 95.6)], 0.55 * s, 0.85);
    x.beginPath();
    x.arc(...p(g * 2.8, 92.9), 0.62 * s, 0, 2 * PI);
    x.fillStyle = 'rgba(20,8,4,.95)';
    x.fill();
  }

  D.line([p(0.2, 95), p(1.0, 91), p(-0.6, 90.4)], 0.5 * s, 0.85);
  D.line([p(-1.9, 87.7), p(0, 87.2), p(1.9, 87.7)], 0.6 * s, 0.9);
  if (eveque) {
    D.poly([p(-7, 96), p(7, 96), p(7.8, 101), p(0, 110), p(-7.8, 101)], 'w', lead);
    D.poly([p(-7.2, 95.4), p(7.2, 95.4), p(7.4, 98), p(-7.4, 98)], 'j', lead * 0.8);
    D.poly([p(-1.1, 98), p(1.1, 98), p(1.1, 107), p(-1.1, 107)], 'j', lead * 0.7);
  } else {
    D.poly(
      [p(-7.4, 97), p(7.4, 97), p(8.2, 105), p(4.2, 101), p(0, 107), p(-4.2, 101), p(-8.2, 105)],
      'j',
      lead,
    );
    for (const u of [-4.4, 0, 4.4]) {
      D.disc(...p(u, 99), 1.0 * s, u ? 'b1' : 'r1', lead * 0.5);
    }
  }
}

/** Deux filets et des carreaux tout autour de la baie. */
export function cadre(x, D, r) {
  const [a, R, ys, H] = BAIE;
  const t = Math.acos((R - a) / R);
  const P = (e) => {
    const liste = [[-a + e, e], [-a + e, ys]];
    for (let i = 1; i <= 14; i++) {
      const w = (t * i) / 14;
      liste.push([R - a - cos(w) * (R - e), ys + sin(w) * (R - e)]);
    }

    return [
      ...liste,
      ...liste
        .slice()
        .reverse()
        .map(([u, v]) => [-u, v]),
    ];
  };

  const T = P(0.075);
  trace(x, T);
  x.lineJoin = 'miter';
  x.lineWidth = 0.17;
  x.strokeStyle = '#000';
  x.stroke();
  for (const [w, c, n] of [
    [0.15, 'r1', 0], [0.15, 'v', [0.11, 0.16]], [0.15, 'j', [0.045, 0.225]],
  ]) {
    trace(x, T);
    x.lineWidth = w;
    x.setLineDash(n || []);
    x.lineDashOffset = c === 'j' ? -0.17 : 0;
    x.strokeStyle = D.col(c);
    x.stroke();
  }

  x.setLineDash([]);
  for (const e of [0.004, 0.15]) {
    trace(x, P(e));
    x.lineWidth = 0.036;
    x.strokeStyle = '#000';
    x.stroke();
    trace(x, P(e));
    x.lineWidth = 0.022;
    x.strokeStyle = D.col('w');
    x.stroke();
  }
}

/** Le sol fleuri sous les pieds. */
const pre = (D, r, x0, x1, y) => {
  for (let i = 0; i < 9; i++) {
    const a = x0 + ((x1 - x0) * i) / 9;
    const b = x0 + ((x1 - x0) * (i + 1)) / 9;
    D.poly(
      [
        [a, -0.05],
        [b, -0.05],
        [b, y + (i & 1 ? 0.05 : 0)],
        [a, y + (i & 1 ? 0 : 0.05)],
      ],
      i & 1 ? 'v' : [60, 150, 60],
    );
  }
};

const etoile = (D, X, Y, q) =>
  D.poly(
    Array.from({ length: 16 }, (_, i) => {
      const angle = (i / 16) * 2 * PI + 0.2;
      const k = i & 1 ? q * 0.42 : q;
      return [X + cos(angle) * k, Y + sin(angle) * k];
    }),
    'j',
  );

/** Taille de l'évêque dans sa fenêtre, et hauteur de ses pieds. */
export const EV = { h: 2.55, y: 0.66 };
export const SUJETS = {
  rois(x, D, r, loin) {
    ciel(x, D, r, -1.2, 1.2, 0, BAIE[3] + 0.1);
    pre(D, r, -1.2, 1.2, 0.5);
    etoile(D, 0, 3.75, 0.17);
    etoile(D, -0.02, 3.2, 0.08);
    saint(x, D, r, -0.5, 0.42, 2.62, { l: 0.74, loin });
    saint(x, D, r, 0.5, 0.42, 2.62, { l: 0.74, loin, filet: 'blanc' });
  },
  eveque(x, D, r, loin, o) {
    ciel(x, D, r, -1.2, 1.2, 0, BAIE[3] + 0.1);
    pre(D, r, -1.2, 1.2, 0.72);
    etoile(D, -0.62, 3.2, 0.11);
    etoile(D, 0.66, 2.9, 0.13);
    etoile(D, 0.0, 3.98, 0.15);
    saint(x, D, r, 0, EV.y, EV.h, { loin, eveque: 1, filet: o.filet });
  },
};
const toile = (largeur, hauteur) => {
  const element = document.createElement('canvas');
  element.width = Math.round(largeur);
  element.height = Math.round(hauteur);
  return [element, element.getContext('2d')];
};

const texture = (c, garde) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  if (!garde) {
    t.onUpdate = () => {
      t.onUpdate = null;
      c.width = c.height = 1;
    };
  }

  return t;
};

/**
 * Une verrière entière dans une baie de bas-côté. ou : milieu de l'appui, dans le plan du verre ; a
 * : 0 au nord, π au midi.
 */
export class Verriere {
  constructor(monde, sujet, [X, Y, Z], a, options = {}) {
    const p = monde.rendu.q.leger ? 150 : 220;
    const [l, , , H] = BAIE;
    const w = 2 * l + 0.08;
    const [c, x] = toile(w * p * 2, H * p);
    for (const k of [0, 1]) {
      x.save();
      x.setTransform(p, 0, 0, -p, w * p * (k + 0.5), H * p);
      x.beginPath();
      x.rect(-w / 2, 0, w, H);
      x.clip();
      x.fillStyle = '#000';
      x.fillRect(-w, -1, 2 * w, 9);
      const hasard = rng(1183);
      const D = painter(x, PAL.bleu, hasard);
      D.lead = 0.012;
      SUJETS[sujet](x, D, hasard, k, options);
      cadre(x, D, hasard);
      x.restore();
    }

    const E = 0.3;
    const geometrie = new THREE.BufferGeometry();
    const liste = [];
    const liste2 = [];
    const nombre = 6;
    for (let j = 0; j <= nombre; j++) {
      for (const s of [-1, 1]) {
        const y = -E + ((H + 2 * E) * j) / nombre;
        liste.push(s * (l + E), y, 0);
        liste2.push(s * (l + E), y);
      }
    }

    const liste3 = [];
    for (let j = 0; j < nombre; j++) {
      const k = j * 2;
      liste3.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }

    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute(liste2, 2));
    geometrie.setIndex(liste3);
    geometrie.computeBoundingSphere();
    this.t = texture(c);
    const m = verriereMaterials(this.t, BAIE);
    this.u = m.u;
    const q = (this.m = new THREE.Mesh(geometrie, m.main));
    q.matrixAutoUpdate = false;
    q.matrixWorldAutoUpdate = false;
    q.matrixWorld.makeRotationY(a).setPosition(X, Y, Z);
    this.g = geometrie;
    this.monde = monde;
    monde.rendu.addGlass(q, m.tint);
    GL.uTrou.value.set(X, Y + H / 2, Z, 2.9);
    this.x = X;
    this.y = Y;
    this.z = Z;
  }

  /** 0 : on est au pied ; 1 : on est à l'autre bout, le bleu a débordé. */
  loin(k) {
    this.u.uLoin.value = clamp(k);
    return this;
  }

  /** Suit la distance de l'œil. */
  suit() {
    const position = this.monde.rendu.camera.position;
    const distance = hypot(position.x - this.x, position.z - this.z);
    return this.loin((distance - 7.5) / 8);
  }

  montre(b) {
    this.m.visible = b;
    return this;
  }

  ote() {
    this.monde.rendu.remove(this.m);
    this.g.dispose();
    this.t.dispose();
    this.m.material.dispose();
    this.m.userData.glassMat.dispose();
    GL.uTrou.value.set(0, 0, 0, 0);
    this.mort = true;
  }
}

/**
 * Image peinte, éclairée comme un objet : le verre posé devant une toile blanche. d : dimensions ;
 * plat : posée sur la table.
 */
const imageMat = (tex, [largeur, hauteur], uv = [0, 0, 1, 1], plat = 0) =>
  litMaterial({
    name: 'peint' + plat,
    side: THREE.DoubleSide,
    uniforms: {
      tNoise: TX.noise,
      tV: { value: tex },
      uD: { value: new THREE.Vector4(1 / largeur, 1 / hauteur, 0, 0) },
      uR: { value: new THREE.Vector4(...uv) },
    },
    vert: `
in vec3 position;
in vec4 normal;
out vec3 vP, vN;
out vec3 vL;
void main() {
  vL = position;
  vec4 p = modelMatrix*vec4(position, 1.);
  vP = p.xyz;
  vN = mat3(modelMatrix)*normal.xyz;
  gl_Position = projectionMatrix*viewMatrix*p;
}
`,
    frag: /* glsl */ `
in vec3 vP, vN, vL;
uniform sampler2D tV, tNoise;
uniform vec4 uD, uR;
void main() {
  vec2 q = ${plat ? 'vec2(vL.x,-vL.z)' : 'vL.xy'}*uD.xy+.5;
  vec3 c = texture(tV, uR.xy+clamp(q, .004, .996)*uR.zw).rgb;
  vec4 n = texture(tNoise, vL.xz*2.3+vL.y);
  c *= c;
  float v = max(c.r, max(c.g, c.b)), pb = 1.-smoothstep(.004, .03, v), verre = smoothstep(.25, .6, (v-min(c.r, min(c.g, c.b)))/max(v, .02));
  Surf s;
  s.P = vP;
  s.Ng = normalize(vN);
  if (!gl_FrontFacing)s.Ng = -s.Ng;
  s.N = normalize(s.Ng+(vec3(n.x, n.y, n.z)-.5)*.10*verre);
  s.V = normalize(cameraPosition-vP);
  s.alb = mix(c*(1.+.35*verre), vec3(.17, .175, .18), pb);
  s.rough = mix(mix(.85, .16, verre), .42, pb);
  s.f0 = mix(mix(.03, .05, verre), .25, pb);
  s.metal = pb*.3;
  s.ao = 1.;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 o = shade(s);
  o.rgb = applyFog(o.rgb, vP);
  oCol = o;
}
`,
  });
const plaque = (largeur, hauteur, plat) => {
  const geometrie = new THREE.BufferGeometry();
  const a = largeur / 2;
  const b = hauteur / 2;
  const P = plat
    ? [-a, 0, b, a, 0, b, a, 0, -b, -a, 0, -b]
    : [-a, -b, 0, a, -b, 0, a, b, 0, -a, b, 0];
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geometrie.setAttribute(
    'normal',
    new THREE.BufferAttribute(
      new Int8Array(
        plat
          ? [0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0]
          : [0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0],
      ),
      4,
      true,
    ),
  );
  geometrie.setIndex([0, 1, 2, 0, 2, 3]);
  geometrie.computeBoundingSphere();
  return geometrie;
};

/**
 * Le panneau de la table : l'évêque à mi-corps, d'abord tracé au charbon, puis pièce après pièce.
 */
export class Panneau {
  static L = 1.04;
  static H = 1.06;
  constructor(monde, x, y, z, a = 0, p = 560) {
    const { L, H } = Panneau;
    this.p = p;
    this.a = a;
    [this.c, this.x_] = toile(L * p, H * p);
    this.t = texture(this.c, true);
    this.bas = EV.y + EV.h * 0.6;
    this.etat = { robe: 0, filet: null, ciel: 0, dit: 0 }; // dit : on a choisi ce qui sépare la robe du ciel
    this.o = new Chose(monde, plaque(L, H, 1), imageMat(this.t, [L, H], [0, 0, 1, 1], 1)).pose(
      x,
      y,
      z,
      a,
    );
    this.x = x;
    this.y = y;
    this.z = z;
    this.monde = monde;
    this.peint();
  }

  /** Dessine tout le sujet sur une toile à part ; pal : couleurs. */
  sujet(pal, filet) {
    const { L, H } = Panneau;
    const p = this.p;
    const [c, x] = toile(L * p, H * p);
    x.setTransform(p, 0, 0, -p, (L * p) / 2, (H + this.bas) * p);
    const hasard = rng(1183);
    const D = painter(x, pal, hasard);
    D.lead = 0.0085;
    ciel(x, D, hasard, -0.75, 0.75, this.bas - 0.1, this.bas + H + 0.1, 0.165);
    saint(x, D, hasard, 0, EV.y, EV.h, { eveque: 1, filet });
    return c;
  }

  peint() {
    const { L, H } = Panneau;
    const p = this.p;
    const x = this.x_;
    const etat = this.etat;
    const craie = (this.craie ||= this.sujet(
      Object.fromEntries(
        Object.entries(PAL.bleu).map(([k, v]) => [
          k,
          v.map((q, i) => q * 0.1 + [232, 224, 204][i] * 0.9),
        ]),
      ),
      null,
    ));
    if (!this.plein || this.f !== etat.filet) {
      this.plein = this.sujet(PAL.bleu, etat.filet);
      this.f = etat.filet;
    }

    x.setTransform(1, 0, 0, 1, 0, 0);
    x.drawImage(craie, 0, 0);
    const M_ = () => x.setTransform(p, 0, 0, -p, (L * p) / 2, (H + this.bas) * p);
    const part = (...F) => {
      x.save();
      M_();
      for (const f of F) {
        x.beginPath();
        f();
        x.clip('evenodd');
      }

      x.setTransform(1, 0, 0, 1, 0, 0);
      x.drawImage(this.plein, 0, 0);
      x.restore();
    };

    const chemin = (liste) => {
      liste.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])));
      x.closePath();
    };

    const T = (e) => tour(0, EV.y, EV.h, 1, e);
    const vide = etat.dit && !etat.filet ? 0 : 0.066;
    const G = 9;
    const ici = (s) => () => x.rect(s < 0 ? -G : 0, -G, G, 3 * G);
    const hors = () => {
      x.rect(-G, -G, 2 * G, 3 * G);
      chemin(T(vide));
    };

    part(ici(-1), hors);
    if (etat.ciel) {
      part(ici(1), hors);
    }

    if (etat.robe) {
      part(() => chemin(T(0)));
    }

    if (etat.filet) {
      part(() => {
        chemin(T(0.066));
        chemin(T(0));
      });
    }

    part(() =>
      chemin(
        [
          [-6.9, 92], [-8.3, 96], [-8.5, 101.4], [0, 111.4], [8.5, 101.4], [8.3, 96], [6.9, 92],
          [4.8, 85.1], [0, 82.9], [-4.8, 85.1],
        ].map(([u, v]) => [(u * EV.h) / 100, EV.y + (v * EV.h) / 100]),
      ),
    );
    this.t.needsUpdate = true;
    return this;
  }

  met(o) {
    Object.assign(this.etat, o);
    return this.peint();
  }

  /** Point du monde pour un point du dessin. */
  au(u, v, dy = 0) {
    const w = Panneau.H / 2 - (v - this.bas);
    const cosinus = cos(this.a);
    const sinus = sin(this.a);
    return [this.x + cosinus * u + sinus * w, this.y + dy, this.z - sinus * u + cosinus * w];
  }

  /** La ligne où le plomb se glisse : le bord droit de la robe, de l'encolure vers le bas. */
  ligne(e = 0.062) {
    return bord(0, EV.y, EV.h, 1, 1, e)
      .filter((q) => q[1] > this.bas + 0.015 && q[0] < Panneau.L / 2 - 0.006)
      .map((q) => this.au(q[0], q[1], 0.006));
  }

  montre(macon) {
    this.o.montre(macon);
    return this;
  }

  ote() {
    this.o.ote();
    this.o.m.geometry.dispose();
    this.t.dispose();
    this.c.width = this.c.height = 1;
    if (this.craie) {
      this.craie.width = 1;
    }

    if (this.plein) {
      this.plein.width = 1;
    }

    this.mort = true;
  }
}

/** La fenêtre du récit : bas-côté sud, au milieu du chœur. */
export const SUD = [15.625, 3.05, 12.62];
/**
 * Remet aux fenêtres ce que le joueur a décidé : les rouges et les bleus chacun de son côté,
 * l'évêque dans la sienne. voile : 1, tout est caché.
 */
export function vitrer(Q, { eveque = true, voile = 0 } = {}) {
  const partie = Q.partie;
  const faits = partie.faits;
  const cote = partie.choix.cote;
  GL.uCote.value.set(...(cote == null ? [0, 0] : cote === 0 || faits['6cote'] ? [1, -1] : [-1, 1]));
  GL.uToile.value.set(voile, voile, voile);
  if (!eveque) {
    return null;
  }

  const v = Q.suit(
    new Verriere(Q.monde, 'eveque', SUD, PI, {
      filet: ['blanc', 'jaune', null][faits['6filet'] ? 0 : (partie.choix.filet ?? 0)],
    }),
  );
  Q.chaque(() => {
    if (!v.mort) {
      v.suit();
    }
  });
  return v;
}

/** Les deux familles de panneaux : 0 rouges et ors, 1 bleus. */
let famT = null;
let famP = null;
let famG = null;
export function famille(M, k) {
  if (!famT || famP !== M.rendu) {
    famP = M.rendu;
    const p = 256;
    const [c, x] = toile(2 * p, p);
    for (const j of [0, 1]) {
      x.save();
      x.setTransform(p, 0, 0, -p, p * (j + 0.5), p / 2);
      x.beginPath();
      x.rect(-0.5, -0.5, 1, 1);
      x.clip();
      const hasard = rng(77 + j);
      const P = j
        ? { ...PAL.bleu, r1: [30, 60, 190], r2: [18, 40, 150], j: [120, 190, 235] }
        : { ...PAL.bleu, b1: [200, 22, 26], b2: [232, 128, 28], bd: [150, 10, 20] };
      const D = painter(x, P, hasard);
      D.lead = 0.012;
      ciel(x, D, hasard, -0.5, 0.5, -0.5, 0.5, 0.125, j ? ['b1', 'bd', 'b2'] : ['b1', 'bd', 'b2']);
      D.disc(0, 0, 0.4, 'w');
      D.disc(0, 0, 0.365, j ? 'bd' : 'r2');
      for (let i = 0; i < 8; i++) {
        const angle = (i * PI) / 4;
        const b = angle + PI / 4;
        D.poly(
          [
            [0, 0], [cos(angle) * 0.34, sin(angle) * 0.34],
            [cos((angle + b) / 2) * 0.36, sin((angle + b) / 2) * 0.36],
            [cos(b) * 0.34, sin(b) * 0.34],
          ],
          i & 1 ? 'b2' : j ? 'c' : 'j',
        );
      }

      D.disc(0, 0, 0.11, j ? 'w' : 'r1');
      for (const u of [-1, 1]) {
        for (const v of [-1, 1]) {
          D.disc(u * 0.5, v * 0.5, 0.17, j ? 'c' : 'j');
        }
      }

      x.restore();
    }

    famT = texture(c);
  }

  const chose = new Chose(
    M,
    (famG ||= plaque(0.66, 0.74, 0)),
    imageMat(famT, [0.66, 0.74], [k * 0.5, 0, 0.5, 1]),
  );
  chose.tenue = {
    ouv: 1,
    p: [0, -0.42, 0.6],
    r: [0.3, 0, 0],
    d: { g: [0.335, -0.06, 0], ax: [0, 1, 0.1], dn: [-0.25, 0.1, -1] },
    g: { g: [-0.335, -0.06, 0], ax: [0, 1, 0.1], dn: [0.25, 0.1, -1] },
  };
  return chose;
}

const TOURNE = `
in vec3 position;
in vec4 normal;
out vec3 vP, vN, vL;
void main() {
  vL = position;
  vec4 p = modelMatrix*vec4(position, 1.);
  vP = p.xyz;
  vN = mat3(modelMatrix)*normal.xyz;
  gl_Position = projectionMatrix*viewMatrix*p;
}
`;
/**
 * Une pièce de verre de couleur, à plat ou levée vers le jour. liste : contour [[u, v]…] en mètres,
 * v vers le haut ; ton : ce qu'elle laisse passer.
 */
export class Vitre extends Chose {
  constructor(M, liste, ton, e = 0.005) {
    const A = liste.reduce((total, valeur, i) => {
      const n = liste[(i + 1) % liste.length];
      return total + valeur[0] * n[1] - n[0] * valeur[1];
    }, 0);
    if (A < 0) {
      liste = liste.slice().reverse();
    }

    const pos = [];
    const nor = [];
    const idx = [];
    const F = THREE.ShapeUtils.triangulateShape(
      liste.map((q) => new THREE.Vector2(...q)),
      [],
    );
    for (const [y, g] of [[e, 1], [0, -1]]) {
      const k = pos.length / 3;
      for (const q of liste) {
        pos.push(q[0], y, -q[1]);
        nor.push(0, 127 * g, 0, 0);
      }

      for (const f of F) {
        idx.push(k + f[0], k + f[g > 0 ? 1 : 2], k + f[g > 0 ? 2 : 1]);
      }
    }

    liste.forEach((q, i) => {
      const n = liste[(i + 1) % liste.length];
      const dx = n[0] - q[0];
      const dy = n[1] - q[1];
      const distance = hypot(dx, dy) || 1;
      const k = pos.length / 3;
      for (const [a, y] of [[q, 0], [n, 0], [n, e], [q, e]]) {
        pos.push(a[0], y, -a[1]);
        nor.push((127 * dy) / distance, 0, (127 * dx) / distance, 0);
      }

      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    });
    const geometrie = new THREE.BufferGeometry();
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometrie.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 4, true));
    geometrie.setIndex(idx);
    geometrie.computeBoundingSphere();
    const un = { tNoise: TX.noise, uTon: { value: new THREE.Vector3(...ton) } };
    const plat = litMaterial({
      name: 'verreplat',
      side: THREE.DoubleSide,
      uniforms: un,
      vert: TOURNE,
      frag: /* glsl */ `
in vec3 vP, vN, vL;
uniform sampler2D tNoise;
uniform vec3 uTon;
void main() {
  vec4 n = texture(tNoise, vL.xz*1.9+.3), m = texture(tNoise, vL.xz*7.);
  Surf s;
  s.P = vP;
  s.Ng = normalize(vN);
  if (!gl_FrontFacing)s.Ng = -s.Ng;
  s.N = normalize(s.Ng+(vec3(n.x, n.y, n.z)-.5)*.13+(m.xyz-.5)*.03);
  s.V = normalize(cameraPosition-vP);
  float ch = 1.-abs(s.Ng.y);
  s.alb = mix(uTon*(.30+.34*n.x), uTon*.8+.10, ch);
  s.rough = .10;
  s.f0 = .055;
  s.metal = 0.;
  s.ao = 1.;
  s.trans = 0.;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`,
    });
    super(M, geometrie, plat);
    this.tenue = TENUES.vitre;
    this.plat = plat;
    this.g = geometrie;
    this.un = un;
  }

  /** Levée, la pièce colore tout ce qu'on voit au travers. */
  leve(b) {
    if (b && !this.clair) {
      this.clair = litMaterial({
        name: 'verreclair',
        side: THREE.FrontSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.DstColorFactor,
        blendDst: THREE.ZeroFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.ZeroFactor,
        uniforms: this.un,
        vert: TOURNE,
        frag: /* glsl */ `
in vec3 vP, vN, vL;
uniform sampler2D tNoise;
uniform vec3 uTon;
void main() {
  vec4 n = texture(tNoise, vL.xz*1.3+.3), m = texture(tNoise, vL.xz*vec2(3., 11.)), q = texture(tNoise, vL.xz*9.);
  float b = smoothstep(.70, .78, q.w*.6+q.x*.5);
  vec3 t = uTon*(.72+.55*n.x)*(.88+.24*m.x);
  t = mix(t, t*1.7+.05, b*.35);
  t *= mix(1., .45, 1.-abs(normalize(vN).y));
  oCol = vec4(t, 0.);
}
`,
      });
    }

    const m = b ? this.clair : this.plat;
    this.m.material = m;
    this.m.userData.mat = m;
    return this;
  }

  ote() {
    super.ote();
    this.g.dispose();
  }
}
/** Ton des verres : ce que chacun laisse passer. */
export const TONS = {
  bleu: [0.05, 0.22, 0.86],
  rouge: [0.64, 0.072, 0.05],
  rose: [0.88, 0.52, 0.4],
  jaune: [0.95, 0.66, 0.1],
  blanc: [0.86, 0.92, 0.86],
};
/** Contour irrégulier, taillé à la pince. */
export const eclat = (liste, action = rng(5), e = 0.004) => {
  const liste2 = [];
  liste.forEach((a, i) => {
    const b = liste[(i + 1) % liste.length];
    const nombre = max(1, Math.round(hypot(b[0] - a[0], b[1] - a[1]) / 0.03));
    for (let j = 0; j < nombre; j++) {
      liste2.push([
        a[0] + ((b[0] - a[0]) * j) / nombre + (action() - 0.5) * e,
        a[1] + ((b[1] - a[1]) * j) / nombre + (action() - 0.5) * e,
      ]);
    }
  });
  return liste2;
};
