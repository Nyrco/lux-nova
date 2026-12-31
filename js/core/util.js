// Utilitaires communs : mathématiques, hasard reproductible, bruit.
export const TAU = Math.PI * 2;
export const PI = Math.PI;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const mod = (a, n) => ((a % n) + n) % n;

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
export function rng(seed = 1) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(f.range(a, b + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  f.gauss = () => {
    let u = 0;
    let v = 0;
    while (!u) {
      u = f();
    }

    while (!v) {
      v = f();
    }

    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
  };

  return f;
}

export function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Bruit de valeur 2D lissé, -1..1 */
export function noise2(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  return (
    lerp(
      lerp(hash2(xi, yi), hash2(xi + 1, yi), u),
      lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u),
      v,
    ) *
      2 -
    1
  );
}

export function fbm2(x, y, oct = 4, lac = 2.03, gain = 0.5) {
  let a = 0.5;
  let s = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x, y);
    x = x * lac + 17.3;
    y = y * lac - 9.1;
    a *= gain;
  }

  return s;
}

/** Distance d'un point à un segment (2D) ; renvoie {d,t}. */
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2) : 0;
  return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t };
}

export function polyDist(px, pz, pts) {
  let best = 1e9;
  let bt = 0;
  let acc = 0;
  let tot = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const distance = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const r = segDist(px, pz, a[0], a[1], b[0], b[1]);
    if (r.d < best) {
      best = r.d;
      bt = acc + r.t * distance;
    }

    acc += distance;
  }

  tot = acc;
  return { d: best, s: bt, total: tot };
}

export function pointAlong(pts, s) {
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const distance = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= acc + distance || i === pts.length - 2) {
      const t = clamp((s - acc) / distance);
      return {
        x: lerp(a[0], b[0], t),
        z: lerp(a[1], b[1], t),
        dx: (b[0] - a[0]) / distance,
        dz: (b[1] - a[1]) / distance,
      };
    }

    acc += distance;
  }
}

export const polyLen = (pts) => {
  let L = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    L += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  }

  return L;
};

const ROM = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];
export const roman = (n) => {
  let s = '';
  n = Math.max(1, Math.round(n));
  for (const [v, r] of ROM) {
    while (n >= v) {
      s += r;
      n -= v;
    }
  }

  return s;
};

export const fmt = (n) =>
  Math.round(n)
    .toLocaleString('fr-FR')
    .replace(/\u202f/g, '\u00a0');
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Laisse le navigateur respirer (affichage de la progression au chargement). */
export const breathe = () =>
  new Promise((r) => {
    if (typeof document === 'undefined' || document.hidden) {
      return setTimeout(r, 0);
    }

    requestAnimationFrame(() => setTimeout(r, 0));
  });
