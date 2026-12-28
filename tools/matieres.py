"""Prépare les matières photographiées (Poly Haven, CC0) pour le jeu. Usage : python tools/matieres.py [essai]
Source : .cache/scans/<nom>/ (Diffuse, nor_gl, arm, Displacement en 2K). Sortie : assets/matieres/.
Chaque matière donne deux couches de 1024 × 1024 :
  A : teinte rapportée à sa moyenne, racine carrée de (albédo × creux / moyenne / 4) ; alpha : hauteur
  B : relief, nx dans r, v, b et ny dans alpha (v vers le bas de l'image) : l'emballage que l'ASTC garde le mieux
La rugosité n'a pas de couche : elle varie peu sur ces matières mates ; le jeu prend la moyenne de chacune, et la hauteur la nuance quand il pleut.
Deux emballages : ASTC 6×6 pour les cartes graphiques qui le lisent (téléphones), WebP pour les autres."""
import base64, io, json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
import astc_encoder as ae
N, SRC, OUT = 1024, '.cache/scans/', 'assets/matieres/'
# nom, dossier, part de l'éclairement large retirée, force du relief
M = [('chemin', 'rocky_trail', .8, 1.), ('terre', 'brown_mud_dry', .75, 1.), ('pierre', 'worn_rock_natural_01', .9, 1.), ('bois', 'rough_wood', .8, 1.),
     ('pave', 'cobblestone_floor_04', .7, 1.), ('moellon', 'medieval_blocks_05', .6, 1.), ('chaume', 'reed_roof_04', .85, 1.), ('enduit', 'medieval_wall_01', .45, 1.), ('fer', 'rust_coarse_01', .95, 1.6), ('manche', 'fine_grained_wood', .9, 1.4)]
lire = lambda p: np.asarray(Image.open(p))
def srgb(x): x = x / 255.; return np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
def moitie(a):
    return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
def taille(a, h, w):  # agrandit ou réduit, bande par bande, en flottants
    return np.stack([np.asarray(Image.fromarray(a[..., i].astype(np.float32), 'F').resize((w, h), Image.LANCZOS)) for i in range(a.shape[2])], 2)
def charge(d):
    alb = srgb(lire(f'{SRC}{d}/Diffuse.jpg')[..., :3].astype(np.float32)); n = lire(f'{SRC}{d}/nor_gl.jpg')[..., :3].astype(np.float32) / 127.5 - 1; arm = lire(f'{SRC}{d}/arm.jpg')[..., :3].astype(np.float32) / 255
    if os.path.exists(f'{SRC}{d}/Displacement.png'): h = lire(f'{SRC}{d}/Displacement.png').astype(np.float32); h = h if h.ndim == 2 else h[..., 0]
    else: h = alb.mean(2); h = gaussian_filter(h, 1, mode='wrap') / gaussian_filter(h, 40, mode='wrap')  # pas de hauteur mesurée : les creux sont sombres
    lo, hi = np.percentile(h, [.5, 99.5]); h = np.clip((h - lo) / (hi - lo), 0, 1); n[..., 1] *= -1  # v descend
    return np.concatenate([alb, n[..., :2], h[..., None], arm[..., :2]], 2)  # r v b, nx ny, hauteur, creux, rugosité
def raccord(a, r0, r1, f):  # garde les lignes r0..r1 et les fait se rejoindre par un fondu de f lignes
    b = a[r0:r1]; L = len(b) - f; k = np.linspace(0, 1, f)[:, None, None]; k = k * k * (3 - 2 * k); o = b[:L].copy(); o[:f] = b[:f] * k + b[L:L + f] * (1 - k); return o
def marteau(n, g=np.random.default_rng(5)):  # coups du marteau taillant : sillons obliques, par passes, et qui se raccordent
    y, x = np.mgrid[0:n, 0:n] / n; bruit = lambda s, g: (lambda q: (q - q.mean()) / q.std())(gaussian_filter(g.standard_normal((n, n)).astype(np.float32), s, mode='wrap'))
    p = x * 71 + y * 93 + bruit(60, g) * .55 + bruit(16, g) * .16; s = p % 1; h = np.minimum(s / .30, (1 - s) / .55); h = np.clip(h, 0, 1); h = h * h * (3 - 2 * h)
    return h * np.clip(.62 + bruit(34, g) * .34, 0, 1) * np.clip(.75 + bruit(9, g) * .25, 0, 1)
VIF = {'pierre': .6, 'enduit': .35, 'moellon': .7, 'chemin': .85, 'fer': .45, 'manche': .8}  # ce qu'on garde des écarts de couleur de la photo
def prepare(nom, d, plat, relief):
    a = charge(d)
    if nom in ('bois', 'manche'): a = a.transpose(1, 0, 2)[..., [0, 1, 2, 4, 3, 5, 6, 7]]  # le fil du bois court le long de u
    if nom == 'chaume': a = taille(raccord(a, 330, 2040, 420), 2048, 2048)
    a = moitie(a) if a.shape[0] == 2 * N else taille(a, N, N); c = np.clip(a[..., :3], 1e-4, 1)
    moy = c.mean((0, 1)); L = gaussian_filter(c.mean(2), N * .11, mode='wrap'); c = c * ((L.mean() / L) ** plat)[..., None]
    if nom == 'fer':  # des plaques de rouille larges, on ne garde que la peau du métal : grain, rayures, piqûres
        c = c / np.clip(np.stack([gaussian_filter(c[..., i], 42, mode='wrap') for i in range(3)], 2), 1e-4, None) * c.mean((0, 1))
    if nom == 'pave':  # l'herbe des joints reprend un ton de terre
        v = np.clip((c[..., 1] / c[..., 0] - .84) * 9, 0, 1) * np.clip((.74 - c[..., 2] / c[..., 1]) * 6, 0, 1); v = gaussian_filter(v, 1.2, mode='wrap')[..., None]; c = c * (1 - v) + c.mean(2)[..., None] * np.array([1.34, .98, .68]) * .92 * v
    if nom == 'pierre':  # la pierre sort de la loge : pas de lichen, mais les coups du marteau taillant
        q = c / moy; v = np.clip((q[..., 1] / q[..., 2] - 1.12) * 6, 0, 1) * np.clip((q[..., 1] / q[..., 0] - .98) * 12, 0, 1); v = gaussian_filter(np.clip(gaussian_filter(v, 3, mode='wrap') * 3, 0, 1), 2, mode='wrap')[..., None]; c = c * (1 - v) + moy * np.clip(q.mean(2), .8, 1.1)[..., None] * v; print('lichen', round(float(v.mean()), 4))
        m = marteau(N); e = 1; dx, dy = (np.roll(m, e, 1) - np.roll(m, -e, 1)), (np.roll(m, e, 0) - np.roll(m, -e, 0)); a[..., 3] = a[..., 3] * .8 + dx * 1.15; a[..., 4] = a[..., 4] * .8 + dy * 1.15
        a[..., 5] = np.clip(a[..., 5] * .6 + m * .4, 0, 1); a[..., 6] *= .86 + .14 * m; c = c * (.90 + .16 * m)[..., None]
    nn = a[..., 3:5] * relief; l = np.sqrt((nn ** 2).sum(2, keepdims=True)); nn = nn / np.maximum(1, l / .96); moy2 = c.mean((0, 1)); c = c / moy2; g = c.mean(2, keepdims=True); c = np.clip(g + (c - g) * VIF.get(nom, 1), 0, None)
    print(f'{nom:8s} moyenne {np.round(moy, 3)}  écart {c.mean(2).std():.2f}  haut {np.percentile(c, 99.9):.2f}  relief {l.mean():.2f}  creux {a[..., 6].mean():.2f}  rugosité {a[..., 7].mean():.2f}±{a[..., 7].std():.2f}')
    return np.concatenate([np.clip(c, 0, 4), a[..., 7:8], nn, a[..., 5:7]], 2)  # linéaire : r v b, rug | nx ny h ao
def code(a):  # met en octets
    A = np.concatenate([np.sqrt(np.clip(a[..., :3], 0, 4) / 4), a[..., 6:7]], 2); B = np.concatenate([a[..., 4:5]] * 3 + [a[..., 5:6]], 2) * .5 + .5; return [np.clip(x * 255 + .5, 0, 255).astype(np.uint8) for x in (A, B)]
def astc(img, bloc, poids=(1, 1, 1, 1), eff=60):
    cf = ae.ASTCConfig(ae.ASTCProfile.LDR, bloc, bloc, 1, eff); 
    for k, v in zip(('cw_r_weight', 'cw_g_weight', 'cw_b_weight', 'cw_a_weight'), poids): setattr(cf, k, v)
    cx = ae.ASTCContext(cf); im = ae.ASTCImage(ae.ASTCType.U8, img.shape[1], img.shape[0], 1, img.tobytes()); sw = ae.ASTCSwizzle.from_str('RGBA'); return cx, cx.compress(im, sw)
def retour(cx, octets, w, h): im = ae.ASTCImage(ae.ASTCType.U8, w, h, 1); cx.decompress(octets, im, ae.ASTCSwizzle.from_str('RGBA')); return np.frombuffer(im.data, np.uint8).reshape(h, w, 4)
psnr = lambda a, b: 10 * np.log10(255 ** 2 / ((a.astype(float) - b) ** 2).mean((0, 1)))
def chaine(a):  # niveaux de réduction, calculés en lumière linéaire
    L = [a]
    while L[-1].shape[0] > 1: L.append(moitie(L[-1]))
    return L
def emballe(k):
    nom = M[k][0]; a = prepare(*M[k]); L = chaine(a); os.makedirs(OUT, exist_ok=True); bloc = 6; suite = []
    for c in (0, 1):
        for i, x in enumerate(L): suite.append(astc(code(x)[c], bloc, eff=98 if i else 90)[1])
    b = b''.join(suite); json.dump({'n': N, 'bloc': bloc, 'niveaux': len(L), 'd': base64.b64encode(b).decode()}, open(f'{OUT}{nom}.json', 'w'), separators=(',', ':'))
    A, B = code(a); Image.fromarray(A[..., :3]).save(f'{OUT}{nom}.webp', quality=80, method=6); Image.fromarray(np.concatenate([B[..., 0], B[..., 3], A[..., 3]], 0)).save(f'{OUT}{nom}-relief.webp', quality=72, method=6)
    print(nom, *(f'{os.path.getsize(OUT + nom + e) // 1024} Ko' for e in ('.json', '.webp', '-relief.webp')))
def peaux(n=512, bloc=5):  # les six peaux des gens (assets/peaux.webp : couleur en haut, poils en bas), serrées de la même façon
    W = np.asarray(Image.open(OUT + '../peaux.webp').convert('RGB')); suite = []; vers = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-6) ** (1 / 2.4) - .055)
    for k in range(6):
        c = W[:n, k * n:(k + 1) * n]; p = W[n:, k * n:(k + 1) * n, :1].astype(np.float32) / 255; L = chaine(np.concatenate([srgb(c.astype(np.float32)), p], 2))
        for i, x in enumerate(L): o = np.concatenate([c, W[n:, k * n:(k + 1) * n, :1]], 2) if i == 0 else np.clip(np.concatenate([vers(x[..., :3]), x[..., 3:]], 2) * 255 + .5, 0, 255).astype(np.uint8); suite.append(astc(o.copy(), bloc, (1, 1, 1, 1.6), 98)[1])
    json.dump({'n': n, 'bloc': bloc, 'niveaux': len(L), 'd': base64.b64encode(b''.join(suite)).decode()}, open(OUT + '../peaux.json', 'w'), separators=(',', ':')); print('peaux', os.path.getsize(OUT + '../peaux.json') // 1024, 'Ko')
if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == 'essai':
        a = prepare(*M[int(sys.argv[2])])
        for i, x in enumerate(code(a)):
            for b in (5, 6): cx, o = astc(x, b); print('AB'[i], b, len(o) // 1024, 'Ko', np.round(psnr(x, retour(cx, o, N, N)), 1))
    elif len(sys.argv) > 2 and sys.argv[1] == 'vue':  # planche : teinte seule, relief éclairé de biais, quatre carreaux côte à côte
        for k in map(int, sys.argv[2].split(',')):
            a = prepare(*M[k]); s = np.array([.55, .35, .75]); s = s / np.linalg.norm(s); z = np.sqrt(np.clip(1 - (a[..., 4:6] ** 2).sum(2), 0, 1)); l = np.clip(a[..., 4] * s[0] + a[..., 5] * s[1] + z * s[2], 0, 1)[..., None]; o = np.clip(a[..., :3] * .30, 0, 1); im = np.concatenate([np.tile(o, (2, 2, 1))[::2, ::2], np.tile(o * l * 1.4, (2, 2, 1))[::2, ::2], (o * l * 1.4)], 1); Image.fromarray((np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{sys.argv[3]}/{M[k][0]}.jpg', quality=88)
    elif sys.argv[1:] == ['peaux']: peaux()
    else:
        for k in (map(int, sys.argv[1].split(',')) if len(sys.argv) > 1 else range(len(M))): emballe(k)
