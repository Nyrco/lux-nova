import * as THREE from 'three';
import { litMaterial } from '../gfx/pipeline.js';
import { T as TX } from '../gfx/materials.js';
import { clamp, lerp } from '../core/util.js';
const { PI, sin, cos, sqrt, abs, min, max, floor, hypot, atan2, random } = Math;

// Un pigeon biset, comme il en niche dans les trous d'échafaudage. Un seul maillage, deux poses
// (posé, en vol) que l'on mêle ;
// les ailes plient au poignet, la tête tourne par à-coups.
const GRIS = [0.3, 0.318, 0.362];
const CLAIR = [0.43, 0.448, 0.492];
const SOMBRE = [0.092, 0.092, 0.108];
const COL = [0.15, 0.176, 0.178];
const PIED = [0.52, 0.13, 0.1];
const INCL = 0.62;
const mel = (liste, b, k) => liste.map((v, i) => lerp(v, b[i], k));
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Corps couché, le long de z : recul, hauteur, demi-largeur, demi-hauteur. */
const CORPS = [
  [-0.192, -0.004, 0.034, 0.0035], [-0.15, -0.002, 0.03, 0.006], [-0.108, 0.002, 0.025, 0.013],
  [-0.074, 0.003, 0.036, 0.03], [-0.035, 0.0, 0.05, 0.047], [0.008, -0.003, 0.0565, 0.0555],
  [0.046, -0.003, 0.0545, 0.0555], [0.078, 0.003, 0.043, 0.047], [0.1, 0.012, 0.03, 0.036],
  [0.116, 0.022, 0.012, 0.016],
];
const profil = (z) => {
  let i = 0;
  while (i < CORPS.length - 2 && CORPS[i + 1][0] < z) {
    i++;
  }

  const a = CORPS[i];
  const b = CORPS[i + 1];
  const k = clamp((z - a[0]) / (b[0] - a[0]));
  return [1, 2, 3].map((j) => lerp(a[j], b[j], k));
};

/** Pose debout : le corps se redresse, les pattes touchent le sol à y = 0. */
const debout = ([x, y, z]) => {
  const cosinus = cos(INCL);
  const sinus = sin(INCL);
  return [x, 0.112 + y * cosinus + z * sinus, z * cosinus - y * sinus];
};

const vol = ([x, y, z]) => [x, y + 0.1, z];

function forme() {
  const liste = [];
  const liste2 = [];
  const liste3 = [];
  const liste4 = [];
  const I = [];
  const pt = (p, v, c, s) => {
    liste.push(...p);
    liste2.push(...v);
    liste3.push(...c);
    liste4.push(...s);
    return liste.length / 3 - 1;
  };

  /* tube : f(i, j) → [pose debout, pose de vol, couleur, réglages] ; m rangs, n quartiers */
  const tube = (m, nombre, action, b0 = 0, b1 = 0) => {
    const o = liste.length / 3;
    for (let i = 0; i <= m; i++) {
      for (let j = 0; j <= nombre; j++) {
        pt(...action(i / m, (j / nombre) * 2 * PI));
      }
    }

    for (let i = 0; i < m; i++) {
      for (let j = 0; j < nombre; j++) {
        const a = o + i * (nombre + 1) + j;
        const b = a + nombre + 1;
        I.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }

    for (const [k, i] of [[b0, 0], [b1, m]]) {
      if (k) {
        const q = o + i * (nombre + 1);
        for (let j = 1; j < nombre - 1; j++) {
          I.push(...(i ? [q, q + j, q + j + 1] : [q, q + j + 1, q + j]));
        }
      }
    }
  };

  tube(
    22,
    14,
    (u, angle) => {
      const z = lerp(-0.192, 0.116, u);
      const [y, rx, ry] = profil(z);
      const p = [cos(angle) * rx, y + sin(angle) * ry, z];
      const h = sin(angle);
      let c = mel(GRIS, CLAIR, 0.35 * (1 - h) * 0.5 + (z < -0.06 && z > -0.1 && h > 0 ? 0.55 : 0));
      c = mel(c, COL, sm(0.055, 0.1, z) * 0.9);
      c = mel(c, SOMBRE, sm(-0.158, -0.168, z) * (1 - sm(-0.182, -0.19, z)) * 0.85);
      return [debout(p), vol(p), c, [0, 0, 0, 0]];
    },
    1,
    1,
  );
  // cou et crâne
  const E0 = [
    [0.15, 0.052], [0.186, 0.066], [0.214, 0.074], [0.236, 0.08], [0.254, 0.084], [0.268, 0.084],
    [0.276, 0.082],
  ];
  const E1 = [
    [0.104, 0.08], [0.119, 0.106], [0.133, 0.126], [0.142, 0.144], [0.148, 0.158], [0.15, 0.17],
    [0.15, 0.177],
  ];
  const ER = [0.04, 0.0325, 0.0245, 0.0205, 0.0195, 0.013, 0.0008];
  const ep = (E, u) => {
    const q = u * 6;
    const i = min(5, floor(q));
    const k = q - i;
    return [lerp(E[i][0], E[i + 1][0], k), lerp(E[i][1], E[i + 1][1], k)];
  };

  const rr = (u) => {
    const q = u * 6;
    const i = min(5, floor(q));
    const k = q - i;
    return lerp(ER[i], ER[i + 1], k);
  };

  tube(
    14,
    12,
    (u, angle) => {
      const e = 1e-2;
      const k = rr(u);
      const F = (E) => {
        const [y, z] = ep(E, u);
        const A = ep(E, max(0, u - e));
        const B = ep(E, min(1, u + e));
        const dy = B[0] - A[0];
        const dz = B[1] - A[1];
        const distance = hypot(dy, dz) || 1;
        const ny = -dz / distance;
        const nz = dy / distance;
        return [cos(angle) * k, y + ny * sin(angle) * k * 1.06, z + nz * sin(angle) * k * 1.06];
      };

      const c = mel(COL, GRIS, sm(0.34, 0.52, u));
      return [
        F(E0),
        F(E1),
        mel(c, SOMBRE, 0.12),
        [0, u < 0.45 ? 1 - u * 2.2 : 0, sm(0.05, 0.42, u), 0],
      ];
    },
    1,
    0,
  );
  const H0 = [0, 0.258, 0.086];
  const H1 = [0, 0.148, 0.16];
  const boule = (rayon, dx, dy, dz, c, n = 8, k = [1, 1, 1]) =>
    tube(6, n, (u, angle) => {
      const t = u * PI;
      const q = [
        sin(t) * cos(angle) * rayon * k[0] + dx, cos(t) * rayon * k[1] + dy,
        sin(t) * sin(angle) * rayon * k[2] + dz,
      ];
      return [q.map((v, i) => v + H0[i]), q.map((v, i) => v + H1[i]), c, [0, 0, 1, 0]];
    });
  boule(0.0212, 0, 0, 0, mel(GRIS, SOMBRE, 0.15), 12, [0.95, 0.98, 1.14]);
  boule(0.005, 0, 0.0045, 0.0235, [0.78, 0.76, 0.72], 6);
  for (const s of [-1, 1]) {
    boule(0.0053, s * 0.0172, 0.0032, 0.0092, [0.62, 0.21, 0.035], 7, [0.55, 1, 1]);
    boule(0.003, s * 0.0193, 0.0032, 0.0098, [0.006, 0.006, 0.007], 6, [0.55, 1, 1]);
  }

  tube(4, 6, (u, angle) => {
    const rayon = lerp(0.0052, 0.0009, u);
    const q = [
      cos(angle) * rayon, sin(angle) * rayon * 0.9 - 0.0015 - 0.006 * u * u, 0.019 + 0.026 * u,
    ];
    return [
      q.map((v, i) => v + H0[i]),
      q.map((v, i) => v + H1[i]),
      mel(SOMBRE, [0.3, 0.28, 0.27], u * 0.4),
      [0, 0, 1, 0],
    ];
  });
  // pattes : repliées sous le ventre en vol
  for (const s of [-1, 1]) {
    const os = (a, b, r0, r1) =>
      tube(2, 5, (u, t) => {
        const rayon = lerp(r0, r1, u);
        const q = [0, 1, 2].map((i) => lerp(a[i], b[i], u));
        const h = abs(b[1] - a[1]) > 0.02;
        const p = [
          q[0] + cos(t) * rayon,
          q[1] + (h ? 0 : sin(t) * rayon),
          q[2] + (h ? sin(t) * rayon : 0),
        ];
        return [
          p, [p[0] * 0.8, 0.058 + p[1] * 0.1, -0.03 - p[1] * 0.5 + p[2] * 0.3], PIED, [0, 0, 0, 0],
        ];
      });
    os([s * 0.022, 0.078, -0.004], [s * 0.024, 0.006, 0.004], 0.0062, 0.0036);
    for (const d of [-0.55, 0, 0.55]) {
      os(
        [s * 0.024, 0.0035, 0.004],
        [s * 0.024 + sin(d) * 0.03, 0.0025, 0.004 + cos(d) * 0.03],
        0.0034,
        0.0018,
      );
    }

    os([s * 0.024, 0.0035, 0.004], [s * 0.024, 0.0025, -0.014], 0.0032, 0.0016);
  }

  // ailes : s le long du bras, c du bord d'attaque au bord de fuite
  for (const sd of [-1, 1]) {
    const o = liste.length / 3;
    const m = 14;
    const nombre = 7;
    for (let i = 0; i <= m; i++) {
      for (let j = 0; j <= nombre; j++) {
        const s = i / m;
        const c = j / nombre;
        const le =
          0.052 +
          0.03 * sin(min(1, s / 0.42) * PI) * (s < 0.42 ? 1 : 0) -
          0.118 * max(0, (s - 0.42) / 0.58) ** 1.55;
        const co =
          (0.128 + 0.012 * sin(s * 5)) *
          (s < 0.42 ? 1 : sqrt(max(0.0, 1 - ((s - 0.42) / 0.6) ** 2.2)));
        const doigt = s > 0.5 ? 0.006 * sin(c * 20 + s * 30) * c : 0;
        const v = [
          sd * (0.036 + s * 0.292), 0.12 + 0.01 * sin(c * PI) * (1 - s * 0.7), le - c * co + doigt,
        ];
        const z = 0.062 - s * 0.212 - c * 0.022 * (1 - s);
        const [y0, rx, ry] = profil(max(-0.1, z));
        const hauteur = lerp(0.8, -0.62, c ** 0.9 * (1 - 0.75 * s));
        const hy = lerp(hauteur, 0.55, sm(0.45, 1, s));
        const x =
          rx * sqrt(max(0.02, 1 - min(0.98, abs(hy)) ** 2)) +
          0.0055 +
          0.004 * (1 - s) -
          0.012 * sm(0.62, 1, s);
        const p = debout([sd * max(0.006, x), y0 + hy * ry + 0.002, z]);
        const bar = (q) =>
          sm(q - 0.055, q - 0.03, c) * (1 - sm(q + 0.03, q + 0.055, c)) * (1 - sm(0.4, 0.52, s));
        let k = mel(CLAIR, GRIS, 0.3 * c);
        k = mel(k, SOMBRE, max(bar(0.6), bar(0.86)));
        k = mel(k, mel(SOMBRE, GRIS, 0.3), sm(0.44, 0.6, s) * (0.55 + 0.45 * c));
        pt(p, v, k, [s, 0, 0, sd]);
      }
    }

    for (let i = 0; i < m; i++) {
      for (let j = 0; j < nombre; j++) {
        const a = o + i * (nombre + 1) + j;
        const b = a + nombre + 1;
        I.push(...(sd > 0 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1]));
      }
    }
  }

  const N = (L) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    return g.attributes.normal;
  };

  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(liste, 3));
  geometrie.setAttribute('normal', N(liste));
  geometrie.setAttribute('aV', new THREE.Float32BufferAttribute(liste2, 3));
  geometrie.setAttribute('aM', N(liste2));
  geometrie.setAttribute('aC', new THREE.Float32BufferAttribute(liste3, 3));
  geometrie.setAttribute('aS', new THREE.Float32BufferAttribute(liste4, 4));
  geometrie.setIndex(I);
  geometrie.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.12, 0), 0.5);
  return geometrie;
}

let GEO = null;
const VERT = /* glsl */ `
in vec3 position, normal, aV, aM, aC;
in vec4 aS;
uniform float uVol, uT;
uniform vec2 uF;
out vec3 vP, vN, vC, vL;
out vec2 vS;
void main() {
  vec3 q = aV, n = aM, p = position, m = normal;
  if (aS.w!=0.) {
    float L = abs(q.x)-.036, W = .118, a = uF.x, b = uF.x+uF.y, k = smoothstep(W-.03, W+.03, L), t = mix(a, b, k);
    vec2 e = min(L, W)*vec2(cos(a), sin(a))+max(L-W, 0.)*vec2(cos(b), sin(b));
    q = vec3(aS.w*(.036+e.x), q.y+e.y, q.z-.02*abs(uF.y)*k);
    n = vec3(n.x*cos(t)-aS.w*n.y*sin(t), n.y*cos(t)+aS.w*n.x*sin(t), n.z);
  }
  if (aS.z>0.) {
    float a = uT*aS.z, c = cos(a), s = sin(a);
    p.z -= .074;
    p.xz = vec2(c*p.x+s*p.z, -s*p.x+c*p.z);
    p.z += .074;
    m.xz = vec2(c*m.x+s*m.z, -s*m.x+c*m.z);
  }
  vec3 w = mix(p, q, uVol);
  vL = position;
  vC = aC;
  vS = vec2(aS.y, abs(aS.w));
  vN = mat3(modelMatrix)*normalize(mix(m, n, uVol));
  vec4 P = modelMatrix*vec4(w, 1.);
  vP = P.xyz;
  gl_Position = projectionMatrix*viewMatrix*P;
}
`;
const FRAG = /* glsl */ `
in vec3 vP, vN, vC, vL;
in vec2 vS;
uniform sampler2D tNoise;
void main() {
  vec3 V = normalize(cameraPosition-vP), N = normalize(vN);
  if (dot(N, V)<0.)N = -N;
  vec4 n = texture(tNoise, vL.zy*7.), f = texture(tNoise, vL.zx*vec2(23., 41.));
  vec3 a = vC*(.84+.26*n.x+.16*(f.y-.5));
  float F = pow(1.-max(0., dot(N, V)), 2.);
  a = mix(a, mix(vec3(.10, .19, .15), vec3(.23, .13, .22), smoothstep(.12, .62, F+.5*(n.y-.5)+.25*sin(vL.y*90.))), vS.x*.62);
  Surf s;
  s.P = vP;
  s.N = normalize(N+(f.xyz-.5)*.18);
  s.Ng = N;
  s.V = V;
  s.alb = a;
  s.rough = .62-.18*vS.x;
  s.f0 = .045;
  s.metal = 0.;
  s.ao = 1.;
  s.trans = .10*vS.y;
  s.emis = vec3(0.);
  vec4 c = shade(s);
  c.rgb = applyFog(c.rgb, vP);
  oCol = c;
}
`;

const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();
const vecteur = new THREE.Vector3();
const vecteur2 = new THREE.Vector3();
export class Pigeon {
  /** p : où il est posé (sous ses pattes) ; a : vers où il regarde. */
  constructor(recit, p, a) {
    this.Q = recit;
    this.p = [...p];
    this.a = a;
    this.k = 1.12;
    this.vol = 0;
    this.v = 0;
    this.ph = 0;
    this.tl = 0;
    this.tv = 0;
    this.n = 0.6;
    this.tg = 0;
    this.rl = 0;
    this.u = { uVol: { value: 0 }, uT: { value: 0 }, uF: { value: new THREE.Vector2() } };
    const o = (this.m = new THREE.Mesh(
      (GEO ||= forme()),
      litMaterial({
        name: 'pigeon',
        side: THREE.DoubleSide,
        uniforms: { tNoise: TX.noise, ...this.u },
        vert: VERT,
        frag: FRAG,
      }),
    ));
    o.matrixAutoUpdate = false;
    o.matrixWorldAutoUpdate = false;
    o.ws = new THREE.Sphere(new THREE.Vector3(), 0.8);
    recit.monde.rendu.add(o, { shadow: [0] });
    recit.choses.push(this);
    this.stop = recit.chaque((dt) => this.maj(dt));
    this.maj(0);
  }

  pt() {
    return [this.p[0], this.p[1] + 0.2 * this.k, this.p[2]];
  }

  /** Tourne la tête (radians). */
  regarde(v) {
    this.tv = v;
    this.n = 1.2;
    return this;
  }

  maj(dt) {
    if (this.mort) {
      return;
    }

    this.v = clamp(this.v + (this.vol ? dt * 9 : -dt * 5));
    if ((this.n -= dt) < 0 && !this.vol) {
      this.n = 0.45 + random() * 1.5;
      this.tv = (random() - 0.5) * 2.3;
    }

    this.tl += clamp((this.vol ? 0 : this.tv) - this.tl, -dt * 11, dt * 11);
    if (this.vol) {
      this.ph += dt * 52;
    }

    this.u.uVol.value = this.v * this.v * (3 - 2 * this.v);
    this.u.uT.value = this.tl;
    this.u.uF.value.set(0.18 + 0.92 * sin(this.ph), -0.1 - 0.95 * max(0, cos(this.ph)));
    const w = this.v;
    euler.set(-this.tg * w, this.a, -this.rl * w, 'YXZ');
    this.m.matrixWorld.compose(
      vecteur.set(this.p[0], this.p[1] - (0.02 * sin(this.ph) + 0.03) * w, this.p[2]),
      quaternion.setFromEuler(euler),
      vecteur2.set(this.k, this.k, this.k),
    );
    this.m.ws.center.set(...this.p);
  }

  montre(b) {
    this.m.visible = b;
    return this;
  }

  /** S'envole le long d'une ligne de points, en s secondes. */
  async envole(L, s = 1.7) {
    this.vol = 1;
    this.Q.jeu.son('ailes');
    const liste = [[...this.p], ...L];
    const n = liste.length - 1;
    let avancee = 0;
    await this.Q.anime(
      s,
      (u) => {
        const q = u * n;
        const i = min(n - 1, floor(q));
        const f = q - i;
        const A = liste[max(0, i - 1)];
        const B = liste[i];
        const C = liste[i + 1];
        const D = liste[min(n, i + 2)];
        const h = (j) =>
          0.5 *
          (2 * B[j] +
            (C[j] - A[j]) * f +
            (2 * A[j] - 5 * B[j] + 4 * C[j] - D[j]) * f * f +
            (3 * B[j] - A[j] - 3 * C[j] + D[j]) * f * f * f);
        const N = [0, 1, 2].map(h);
        const dx = N[0] - this.p[0];
        const dy = N[1] - this.p[1];
        const dz = N[2] - this.p[2];
        const distance = hypot(dx, dz);
        const dt = max(1e-3, (u - avancee) * s);
        avancee = u;
        if (distance > 0.002) {
          const angle = atan2(dx, dz);
          const e = ((((angle - this.a + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI;
          this.a += e * min(1, dt * 12);
          this.rl = lerp(this.rl, clamp((-e / dt) * 0.1, -0.9, 0.9), 0.15);
          this.tg = lerp(this.tg, clamp(atan2(dy, distance), -0.8, 0.8) * 0.7, 0.2);
        }

        this.p = N;
      },
      false,
    );
    this.montre(false);
    this.vol = 0;
    return this;
  }

  /** Le voilà posé quelque part. */
  revient(p, a) {
    this.p = [...p];
    if (a != null) {
      this.a = a;
    }

    this.vol = 0;
    this.montre(true);
    return this;
  }

  ote() {
    this.Q.monde.rendu.remove(this.m);
    this.stop();
    this.mort = true;
  }
}
