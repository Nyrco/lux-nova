/**
 * Fichiers dont la page a vraiment besoin, en suivant les imports depuis js/main.js : node
 * tools/liste.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
export function liste() {
  const vus = new Set();
  const suit = (f) => {
    f = path.normalize(f);
    if (vus.has(f)) {
      return;
    }

    if (!fs.existsSync(f)) {
      throw new Error('absent : ' + f);
    }

    if (fs.statSync(f).isDirectory()) {
      return;
    }

    vus.add(f);
    if (!f.endsWith('.js') || f.startsWith('vendor')) {
      return;
    }

    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(
      /(?:^|[\s;])(?:import|export)\s[^'"`;]*?from\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)|^import\s*['"](\.[^'"]+)['"]/gm,
    )) {
      suit(path.join(path.dirname(f), m[1] || m[2] || m[3]));
    }

    for (const m of s.matchAll(/['"`]\.?\/?(assets\/[\w./-]+)['"`]/g)) {
      suit(m[1]);
    }

    for (const m of s.matchAll(/new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g)) {
      suit(path.join(path.dirname(f), m[1]));
    }
  };

  suit('js/main.js');
  for (const f of ['index.html', 'css/jeu.css', 'vendor/three.module.min.js']) {
    suit(f);
  }

  for (const f of fs.readdirSync('vendor')) {
    if (/core|licen[cs]e/i.test(f)) {
      vus.add('vendor/' + f);
    }
  }

  const range = (d) => {
    for (const f of fs.readdirSync(d)) {
      const p = d + '/' + f;
      if (fs.statSync(p).isDirectory()) {
        range(p);
      } else if (!f.endsWith('.md')) {
        vus.add(p);
      }
    }
  };

  range('assets');
  return [...vus].sort();
}

if (process.argv[1].endsWith('liste.mjs')) {
  const L = liste();
  console.log(L.join('\n'));
  console.error(
    L.length +
      ' fichiers, ' +
      (L.reduce((s, f) => s + fs.statSync(f).size, 0) / 1048576).toFixed(2) +
      ' Mo',
  );
}
