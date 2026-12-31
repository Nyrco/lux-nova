// Pinceau doux pour les cartes de terrain. On tamponne des disques flous : ctx.filter n'existe pas
// partout.
const { ceil, hypot, PI, max } = Math;
const cache = new Map();

/** Disque flou : dur = part du rayon à pleine intensité (0 très doux, 1 net). */
function disque(rgb, dur) {
  const k = rgb + '/' + dur;
  let c = cache.get(k);
  if (c) {
    return c;
  }

  c = document.createElement('canvas');
  c.width = c.height = 96;
  const toile = c.getContext('2d');
  const d = toile.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const q = t < dur ? 1 : 1 - (t - dur) / max(1e-3, 1 - dur);
    d.addColorStop(t, `rgba(${rgb},${(q * q * (3 - 2 * q)).toFixed(3)})`);
  }

  toile.fillStyle = d;
  toile.fillRect(0, 0, 96, 96);
  cache.set(k, c);
  return c;
}

/** Tache elliptique, en pixels du canevas. */
export function tache(g, x, y, rx, ry, rgb, dur = 0.35, rot = 0) {
  const s = disque(rgb, dur);
  if (rot) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.drawImage(s, -rx, -ry, rx * 2, ry * 2);
    g.restore();
  } else {
    g.drawImage(s, x - rx, y - ry, rx * 2, ry * 2);
  }
}

/** Trait doux le long d'une ligne brisée. gigue(i) : décalage latéral facultatif. */
export function trait(g, pts, w, rgb, dur = 0.35, gigue = null) {
  let k = 0;
  const st = max(0.7, w * 0.22);
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const distance = hypot(x1 - x0, y1 - y0) || 1e-6;
    const nombre = ceil(distance / st);
    const nx = -(y1 - y0) / distance;
    const ny = (x1 - x0) / distance;
    for (let j = 0; j < nombre; j++) {
      const t = j / nombre;
      const q = gigue ? gigue(k++) : 0;
      tache(g, x0 + (x1 - x0) * t + nx * q, y0 + (y1 - y0) * t + ny * q, w / 2, w / 2, rgb, dur);
    }
  }
}

/** Ligne brisée adoucie (Catmull-Rom), pour des chemins qui serpentent. */
export function courbe(p, n = 8) {
  const liste = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[max(0, i - 1)];
    const b = p[i];
    const c = p[i + 1];
    const d = p[Math.min(p.length - 1, i + 2)];
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const t2 = t * t;
      const t3 = t2 * t;
      liste.push(
        [0, 1].map(
          (k) =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3),
        ),
      );
    }
  }

  liste.push(p[p.length - 1]);
  return liste;
}

export const vide = () => cache.clear();
