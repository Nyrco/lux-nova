// Rend les sons du jeu hors ligne. Usage : node tools/son.mjs dossier nom:durée… ou
// @scene:durée:{json}
import fs from 'node:fs';
import { open } from './shot.mjs';
const [, , out, ...L] = process.argv;
fs.mkdirSync(out, { recursive: true });
const s = await open('dev_son.html', { w: 200, h: 100 });
await s.p.waitForFunction('window.__ready');
await Promise.all(
  L.map(async (q) => {
    const m = q.match(/^(@?[\w-]+):([\d.]+)(?::(.*))?$/);
    const b = await s.p.evaluate(
      m[1] === '@voix'
        ? `voix(${m[2]},${m[3] || '{}'})`
        : m[1][0] === '@'
          ? `scene(${m[2]},${m[3] || '{}'})`
          : `rend('${m[1]}',${m[2]})`,
    );
    fs.writeFileSync(`${out}/${m[1].replace('@', '_')}.raw`, Buffer.from(b, 'base64'));
  }),
);
if (s.errs.length) {
  console.log('ERREURS', s.errs);
}

await s.close();
process.exit(0);
