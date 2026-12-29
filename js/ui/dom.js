// Petits outils d'interface : création d'éléments, typographie française, nombres, polices.
import { fichier, enJson } from '../core/reseau.js';
const NS = 'http://www.w3.org/2000/svg';
const SVG = new Set(['svg', 'g', 'path', 'circle', 'rect', 'line', 'polygon', 'polyline', 'ellipse', 'text', 'defs', 'clipPath', 'linearGradient', 'radialGradient', 'stop', 'use', 'pattern', 'title', 'mask']);

/** Crée un élément : h('button.rubis', { onclick }, 'Texte', enfant). Les textes sont toujours insérés comme du texte. */
export function h(sel, props, ...kids) {
  if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  const [head, ...cls] = sel.split('.'), [tag, id] = head.split('#'), t = tag || 'div', svg = SVG.has(t) && t !== 'title' || (props && props.svg), el = svg ? document.createElementNS(NS, t) : document.createElement(t);
  if (id) el.id = id; if (cls.length) el.setAttribute('class', cls.join(' '));
  for (const k in props) { const v = props[k]; if (v == null || v === false || k === 'svg') continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const s in v) s.startsWith('--') ? el.style.setProperty(s, v[s]) : el.style[s] = v[s]; else if (k === 'data') Object.assign(el.dataset, v); else if (!svg && k in el && !k.startsWith('aria') && k !== 'list' && k !== 'form') el[k] = v; else el.setAttribute(k, v === true ? '' : v); }
  add(el, kids); return el;
}
export function add(el, kids) { for (const k of kids.flat(9)) if (k != null && k !== false) el.append(k.nodeType ? k : fr(String(k))); return el; }
/** Remplace le contenu d'un élément. */
export const put = (el, ...kids) => { el.replaceChildren(); return add(el, kids); };
/** Met à jour un texte seulement s'il change. */
export const say = (el, t) => { t = fr(String(t)); if (el._t !== t) { el._t = t; el.textContent = t; } };
export const $ = (s, r = document) => r.querySelector(s);

/** Espaces fines insécables devant la ponctuation double et à l'intérieur des guillemets. */
export const fr = s => s.replace(/ ?([;!?])(?!\w)/g, (m, c, i, a) => (i && /[\s\u202f]/.test(a[i - 1]) ? '' : '\u202f') + c).replace(/ :/g, '\u00a0:').replace(/« ?/g, '«\u202f').replace(/ ?»/g, '\u202f»').replace(/(\d) (?=\d{3}\b)/g, '$1\u202f').replace(/(\d) (?=(livres?|ans?|mois|m³|m²|t|m|%|jours?|deniers?)\b|%)/g, '$1\u00a0').replace(/'/g, '’');
export const nb = (v, d = 0) => { const s = Math.abs(v).toFixed(d).split('.'); s[0] = s[0].replace(/\B(?=(\d{3})+$)/g, '\u202f'); return (v < 0 && +Math.abs(v).toFixed(d) ? '−' : '') + s.join(','); };
export const pct = v => nb(v * 100) + '\u202f%';
export const signe = (v, d = 0) => (v > 0 ? '+' : '') + nb(v, d);
export function romain(n) { let s = ''; for (const [v, c] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += c; n -= v; } return s; }
/** Durée en années, dite simplement. */
export function duree(a) { if (!isFinite(a) || a > 60) return 'très longtemps'; const m = Math.max(1, Math.round(a * 12)), y = Math.floor(m / 12), r = m % 12; return y ? `${y} an${y > 1 ? 's' : ''}${r ? ` et ${r} mois` : ''}` : `${r} mois`; }
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const de = nom => (/^[aeiouyhàâéèêîïôœ]/i.test(nom) ? 'd’' : 'de ') + nom;

/** Charge les polices embarquées sans passer par une feuille de style (fonctionne hors ligne). */
export async function polices(url = 'assets/fontes.json') {
  try { const L = await fichier(url, enJson, { essais: 3 }); await Promise.all(L.map(async o => { const b = atob(o.d), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); const f = new FontFace(o.f, u.buffer, { weight: String(o.w), style: o.s }); await f.load(); document.fonts.add(f); })); } catch (e) { console.warn('polices', e.message); }
}
let mq = null; export const calme = () => (mq ||= matchMedia('(prefers-reduced-motion: reduce)')).matches;
/** Répète une action tant que le bouton reste enfoncé. */
export function repete(btn, f) { let t = 0, n = 0; const stop = () => { clearTimeout(t); n = 0; }; const go = () => { f(n > 14 ? 5 : 1); n++; t = setTimeout(go, n === 1 ? 420 : n < 8 ? 130 : 70); }; btn.addEventListener('pointerdown', e => { if (btn.disabled || e.button > 0) return; e.preventDefault(); btn.focus({ preventScroll: true }); go(); }); for (const k of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) btn.addEventListener(k, stop); btn.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); f(1); } }); return btn; }
