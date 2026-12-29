import * as THREE from 'three';
import { fichier, enJson } from '../core/reseau.js';

// Matières photographiées sur de vrais murs et de vrais chemins (Poly Haven, domaine public ; voir assets/matieres/SOURCES.md).
// Toutes tiennent dans une seule texture à étages, deux étages par matière, dans l'ordre de cette liste (le nuanceur suit le même : glsl.js, PHOTO).
export const MATIERES = ['chemin', 'terre', 'pierre', 'bois', 'pave', 'moellon', 'chaume', 'enduit', 'fer', 'manche'];
const DOS = 'assets/matieres/', ASTC = 'WEBGL_compressed_texture_astc', ETAGES = MATIERES.length * 2;
const octets = s => { const b = atob(s), n = b.length, o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = b.charCodeAt(i); return o; };

const BLOCS = { 5: THREE.RGBA_ASTC_5x5_Format, 6: THREE.RGBA_ASTC_6x6_Format };
/** Pour les téléphones : la matière arrive déjà serrée, et le reste une fois sur la carte graphique (dix fois moins de mémoire). par : étages dans un fichier. */
export async function serrees(fichiers, par, fait) {
  let L = null, J = null; await Promise.all(fichiers.map(async (f, k) => {
    const j = await fichier(f, enJson), b = octets(j.d); j.d = null; const taille = i => { const w = Math.ceil(Math.max(1, j.n >> i) / j.bloc); return w * w * 16; };
    J = j; L ||= Array.from({ length: j.niveaux }, (_, i) => ({ data: new Uint8Array(taille(i) * par * fichiers.length), width: Math.max(1, j.n >> i), height: Math.max(1, j.n >> i) }));
    for (let e = 0, p = 0; e < par; e++) for (let i = 0; i < j.niveaux; i++) { const t = taille(i); L[i].data.set(b.subarray(p, p + t), (k * par + e) * t); p += t; } fait?.();
  }));
  const t = new THREE.CompressedArrayTexture(L, J.n, J.n, par * fichiers.length, BLOCS[J.bloc], THREE.UnsignedByteType); t.onUpdate = () => { t.onUpdate = null; t.mipmaps = []; }; return t;
}
/** Une image ordinaire, ramenée à n × h points. */
const lire = async (f, n, h) => { const im = await fichier(f, b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })), c = document.createElement('canvas'); c.width = n; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, n, h); im.close(); const d = g.getImageData(0, 0, n, h).data; c.width = c.height = 1; return d; };
/** Pour les autres : des images ordinaires, une pour la teinte, une pour le relief (x, y et hauteur l'un sous l'autre). */
async function images(n, fait) {
  const D = new Uint8Array(n * n * 4 * ETAGES);
  await Promise.all(MATIERES.map(async (m, k) => {
    const [t, r] = await Promise.all([lire(DOS + m + '.webp', n, n), lire(DOS + m + '-relief.webp', n, n * 3)]), N = n * n * 4, a = k * 2 * N, b = a + N;
    for (let i = 0; i < N; i += 4) { D[a + i] = t[i]; D[a + i + 1] = t[i + 1]; D[a + i + 2] = t[i + 2]; D[a + i + 3] = r[2 * N + i]; D[b + i] = D[b + i + 1] = D[b + i + 2] = r[i]; D[b + i + 3] = r[N + i]; } fait();
  }));
  const t = new THREE.DataArrayTexture(D, n, n, ETAGES); t.generateMipmaps = true; t.onUpdate = () => { t.onUpdate = null; t.image.data = null; }; return t;
}
/** Une matière unie, le temps que les vraies arrivent, ou si elles ne viennent pas. */
export const neutre = () => { const t = new THREE.DataArrayTexture(new Uint8Array(4 * ETAGES).fill(128), 1, 1, ETAGES); t.needsUpdate = true; return t; };

/** La carte graphique lit-elle les textures serrées ? */
export const lit = g => (g.extensions ? g.extensions.has(ASTC) : !!g.getExtension(ASTC));
let encours = null;
/** Les nuages de beau temps, photographiés (tools/ciel.py) : r, éclairement ; alpha, épaisseur. Le ciel lui-même reste calculé (gfx/sky.js). null : pas arrivés, le jeu garde ses nuages calculés. */
let cielEnRoute = null;
const amorceCiel = (astc, n) => cielEnRoute ||= (astc ? fichier('assets/ciel.json', enJson).then(j => { const b = octets(j.d), L = []; for (let i = 0, p = 0; i < j.niveaux; i++) { const c = Math.max(1, j.n >> i), t = Math.ceil(c / j.bloc) ** 2 * 16; L.push({ data: b.subarray(p, p + t), width: c, height: c }); p += t; } return { n: j.n, L, f: BLOCS[j.bloc] }; })
  : lire('assets/ciel.webp', n, n * 2).then(d => { const D = new Uint8Array(n * n * 4), N = D.length; for (let i = 0; i < N; i += 4) { D[i] = D[i + 1] = D[i + 2] = d[i]; D[i + 3] = d[N + i]; } return { n, D }; })).catch(e => { console.warn('nuages absents', e); return null; });
const finesse = q => q.photo >= 1024 || !q.photo ? 2048 : 1024;
export async function nuages(renderer, q) {
  const o = await amorceCiel(lit(renderer), finesse(q)); cielEnRoute = null; if (!o) return null;
  const t = o.L ? new THREE.CompressedTexture(o.L, o.n, o.n, o.f, THREE.UnsignedByteType) : new THREE.DataTexture(o.D, o.n, o.n, THREE.RGBAFormat); t.generateMipmaps = !o.L; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  t.onUpdate = () => { t.onUpdate = null; if (o.L) t.mipmaps = []; else t.image.data = null; o.L = o.D = null; }; t.needsUpdate = true; return t;
}
export const amorceNuages = (renderer, q) => { amorceCiel(lit(renderer), finesse(q)); };
/** Commence à charger, sans attendre. astc : voir lit() ; n : finesse des images ordinaires ; fait : suit l'avancée. */
export function amorce(astc, n = 1024, fait) {
  const E = encours ||= { k: 0 }, un = () => E.fait?.(++E.k / MATIERES.length); E.fait = fait || E.fait;
  return E.p ||= (astc ? serrees(MATIERES.map(m => DOS + m + '.json'), 2, un) : images(n, un)).catch(e => { console.warn('matières absentes', e); return null; });
}
/** Les matières prêtes à servir. Chaque moteur graphique reçoit la sienne. */
export async function photos(renderer, q, fait) {
  const t = await amorce(lit(renderer), q.photo, fait); encours = null; if (!t) return neutre();
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(Math.max(4, q.aniso), renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
}
