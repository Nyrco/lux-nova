/**
 * Fichiers à renvoyer en ligne : ceux dont l'empreinte diffère de la liste donnée (chemin sha256,
 * une ligne chacun).
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { liste } from './liste.mjs';
const V = new Map(
  fs
    .readFileSync(process.argv[2], 'utf8')
    .trim()
    .split('\n')
    .map((l) => l.split(' ')),
);
const L = liste();
const h = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const ch = L.filter((f) => V.get(f) !== h(f));
const rm = [...V.keys()].filter((f) => !L.includes(f));
console.log(JSON.stringify(ch.map((f) => ({ as: f, path: process.cwd() + '/' + f }))));
console.error(ch.length + ' à envoyer ; à retirer : ' + (rm.join(' ') || 'aucun'));
if (process.argv[3]) {
  fs.writeFileSync(process.argv[3], L.map((f) => f + ' ' + h(f)).join('\n') + '\n');
}
