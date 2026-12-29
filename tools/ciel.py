"""Tire d'un ciel photographié (Poly Haven, CC0) une couche de nuages sans le bleu : le jeu garde son ciel calculé, son heure et son soleil. Usage : python tools/ciel.py [essai]
Source : .cache/ciel/*.hdr (https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky, HDR 4K, 4096 × 2048). Sortie : assets/ciel.json (ASTC, téléphones) et assets/ciel.webp (les autres).
Le ciel est rangé en hémisphère déplié en carré (hemiOct, js/gfx/glsl.js), 2048 de côté, le soleil du jeu vers +x.
  Deux grandeurs : éclairement du nuage (racine carrée, rapporté au plus clair de sa région du ciel), et épaisseur (0 : ciel nu, 1 : opaque)."""
import base64, glob, io, json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes, gaussian_filter, label, map_coordinates, maximum_filter
N, SRC, OUT = 2048, '.cache/ciel/', 'assets/'
def rgbe(f):
    b = open(f, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); w = b[i:j].split(); H, W = int(w[1]), int(w[3]); p = j + 1; o = np.zeros((H, W, 4), np.uint8); a = np.frombuffer(b, np.uint8)
    for y in range(H):
        p += 4
        for c in range(4):
            x = 0; r = o[y, :, c]
            while x < W:
                n = int(a[p]); p += 1
                if n > 128: n -= 128; r[x:x + n] = a[p]; p += 1
                else: r[x:x + n] = a[p:p + n]; p += n
                x += n
    return o[..., :3].astype(np.float32) * np.ldexp(1., o[..., 3].astype(int) - 136)[..., None].astype(np.float32)
def lis():
    f = sorted(glob.glob(SRC + '*.hdr'))[0]; c = f[:-4] + '.npy'
    if os.path.exists(c): return np.load(c)
    E = rgbe(f); np.save(c, E); return E
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def dirs(n):  # le même dépliage que hemiOctDir
    u = (np.arange(n) + .5) / n * 2 - 1; ex, ey = np.meshgrid(u, u); x, z = (ex + ey) / 2, (ex - ey) / 2; y = 1 - abs(x) - abs(z); d = np.stack([x, y, z], 2); return d / np.linalg.norm(d, axis=2, keepdims=True)
def deplie(E, n, tourne=0.):
    H, W = E.shape[:2]; L = E[:H // 2].sum(2); sy, sx = np.unravel_index(gaussian_filter(np.minimum(L, 3000), 6, mode='wrap').argmax(), L.shape); az = (sx + .5) / W * 2 * np.pi; el = np.pi / 2 - (sy + .5) / H * np.pi
    d = dirs(n); u = (np.arctan2(d[..., 2], d[..., 0]) + az + tourne) / (2 * np.pi) % 1 * W - .5; v = (np.pi / 2 - np.arcsin(d[..., 1])) / np.pi * H - .5
    return d, np.stack([map_coordinates(E[..., c], [v, u], order=1, mode='grid-wrap') for c in range(3)], 2), np.array([np.cos(el) * np.cos(tourne), np.sin(el), -np.cos(el) * np.sin(tourne)])
def separe(d, c, s, n):
    """Le ciel nu ne dépend que de la hauteur et de la distance au soleil : on relève sa couleur là où il n'y a pas de nuage, et le reste est nuage."""
    r = c[..., 0] / np.maximum(c[..., 2], 1e-4); L = c @ np.array([.2126, .7152, .0722]); h = np.degrees(np.arcsin(np.clip(d[..., 1], 0, 1))); g = np.degrees(np.arccos(np.clip(d @ s, -1, 1)))
    ih = np.clip((h / 5).astype(int), 0, 17); ig = np.clip((g / 10).astype(int), 0, 17); R0 = np.full((18, 18), np.nan); L0 = R0.copy(); L1 = R0.copy()
    for i in range(18):
        for j in range(18):
            m = (ih == i) & (ig == j)
            if m.sum() < 200: continue
            q = r[m]; t = np.percentile(q, 8); R0[i, j] = t; L0[i, j] = np.median(L[m][q < t + .03]); w = q > max(.72, t + .15); L1[i, j] = np.percentile(L[m][w], 96) if w.sum() > 150 else np.nan
    def plein(a, s_):  # comble et adoucit
        k = np.isfinite(a).astype(float); return gaussian_filter(np.nan_to_num(a) * k, s_) / np.maximum(gaussian_filter(k, s_), 1e-6)
    lit = lambda a, s_: map_coordinates(plein(a, s_), [np.clip(h / 5 - .5, 0, 17), np.clip(g / 10 - .5, 0, 17)], order=1, mode='nearest')
    r0, l0, l1 = lit(R0, .7), lit(L0, .7), lit(L1, 2.)
    a = np.clip((r - r0 - .035) / np.maximum(.86 - r0, .10), 0, 1); a = a ** .85; a *= smooth(.5, 5., h)
    # Un nuage à contre-jour est gris bleu en son milieu, presque de la couleur du ciel : ce n'est pas un trou. On remplit l'intérieur des contours.
    plein_ = binary_fill_holes(gaussian_filter(a, n / 1500) > .30); coeur = gaussian_filter(np.minimum(gaussian_filter(plein_.astype(np.float32), n / 260) * 2 - 1, 1).clip(0, 1), n / 700); a = a + (np.maximum(a, .94) - a) * smooth(.1, .8, coeur) * smooth(8., 14., h)
    e = np.clip(np.clip((L - l0 * (1 - a)) / np.maximum(a, .12), 0, None) / np.maximum(l1, 1e-3), 0, 1.25); w = smooth(62., 34., g); m = np.maximum(gaussian_filter(a, n / 90), 1e-2); e = e ** (1 - .5 * w); v = (e - gaussian_filter(e * a, n / 90) / m) * smooth(.3, .8, a); e = np.clip(e - .06 * w + w * .30 * np.tanh(v / .22), 0, 1.25)  # et moins sombre, mais modelé : dans le jeu, le soleil est ailleurs
    # Le nuage qui touchait le soleil de la photo est noyé d'éblouissement : on n'en garde que le bout éloigné, au bord rongé par le grain d'un autre morceau de ciel. Les nuages voisins restent entiers.
    N, _ = label(a > .22); pres = np.unique(N[(g < 13) & (a > .22)]); lui = np.isin(N, pres[pres > 0]) & (h > 14); v = np.rot90(a * e, 1); v = gaussian_filter(v, n / 260) - gaussian_filter(v, n / 26)
    ici = gaussian_filter(maximum_filter(lui.astype(np.float32), int(n / 90)), n / 200) * (g < 60); t = smooth(45., 33., g + 60 * v) * ici; t = np.maximum(t, smooth(13., 9., g)); b = np.clip((a - t) / np.maximum(1 - t, 1e-3), 0, 1)
    N, k = label(b > .1); T = np.bincount(N.ravel()); miette = (T < (n / 14) ** 2)[N] & (N > 0) & (ici > .3); b *= 1 - gaussian_filter(maximum_filter(miette.astype(np.float32), 5), 2).clip(0, 1); b[miette] = 0
    return b, np.minimum(e, 1 + .25 * smooth(18., 30., g)) / 1.25
def libre(a):
    """De combien tourner la couche pour que le soleil du jeu, à toute hauteur, reste dans le bleu, vent compris (12 degrés de part et d'autre)."""
    n = len(a); h = np.radians(np.arange(9, 66, 1.5)); Z = np.radians(np.arange(-180, 180, 2)); C = []
    for z in Z: x, y, w = np.cos(h) * np.cos(z), np.sin(h), np.cos(h) * np.sin(z); q = abs(x) + y + abs(w); x, w = x / q, w / q; C.append(a[((x - w) * .5 * n + n / 2).astype(int), ((x + w) * .5 * n + n / 2).astype(int)].mean())
    P = np.array([max(C[(i + k) % len(C)] for k in range(-6, 7)) for i in range(len(C))]); k = np.argmin(P + abs(Z) * .02); print('soleil dégagé en tournant de', round(np.degrees(Z[k])), 'degrés ; nuage devant lui, au pire :', P[k].round(3)); return Z[k]
def astc(E, A, bloc, eff):
    import astc_encoder as ae
    im = np.dstack([E, E, E, A]); cf = ae.ASTCConfig(ae.ASTCProfile.LDR, bloc, bloc, 1, eff); cx = ae.ASTCContext(cf); w = ae.ASTCSwizzle.from_str('RGBA'); o = cx.compress(ae.ASTCImage(ae.ASTCType.U8, len(A), len(A), 1, im.tobytes()), w)
    r = ae.ASTCImage(ae.ASTCType.U8, len(A), len(A), 1); cx.decompress(o, r, w); r = np.frombuffer(r.data, np.uint8).reshape(im.shape); return o, [round(float(10 * np.log10(255 ** 2 / np.mean((r[..., c].astype(float) - im[..., c]) ** 2))), 1) for c in (0, 3)]
if __name__ == '__main__':
    n = 1024 if 'essai' in sys.argv else N; E = lis(); d, c, s = deplie(E, 1024); z = libre(separe(d, c, s, 1024)[0]); d, c, s = deplie(E, n, z); a, e = separe(d, c, s, n); print('couvert', a.mean().round(3), 'éclairement', np.percentile(e[a > .6], [2, 25, 50, 75, 98]).round(2))
    if 'essai' in sys.argv:
        t = lambda x: (np.clip(x, 0, 1) * 255).astype(np.uint8); rgb = np.clip(c * .45, 0, 1) ** (1 / 2.2); Image.fromarray(np.concatenate([t(rgb), t(np.repeat(a[..., None], 3, 2)), t(np.repeat(e[..., None], 3, 2))], 1)).resize((1536, 512)).save('shots/_x.png'); sys.exit()
    f = lambda x: np.clip(x * 255 + .5, 0, 255).astype(np.uint8); g = gaussian_filter(e * a, 6) / np.maximum(gaussian_filter(a, 6), 1e-3); e = np.sqrt(e * smooth(0, .15, a) + g * (1 - smooth(0, .15, a)))  # là où il n'y a rien, l'éclairement du nuage voisin : pas de liseré
    im = io.BytesIO(); Image.fromarray(np.concatenate([f(e), f(a)])).convert('L').save(im, 'WEBP', quality=86, method=6); open(OUT + 'ciel.webp', 'wb').write(im.getvalue()); print('webp', len(im.getvalue()) // 1024, 'Ko')
    bloc, D, k = 6, b'', 0
    while True:
        o, p = astc(f(e), f(a), bloc, 85); D += o; k += 1; print(len(a), len(o) // 1024, 'Ko', p) if k < 3 else None
        if len(a) == 1: break
        a, e = ((x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4 for x in (a, e))
    json.dump({'n': n, 'bloc': bloc, 'niveaux': k, 'd': base64.b64encode(D).decode()}, open(OUT + 'ciel.json', 'w')); print('json', os.path.getsize(OUT + 'ciel.json') // 1024, 'Ko')
