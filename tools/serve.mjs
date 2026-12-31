// Petit serveur statique pour le développement.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};
export function serve(port = 8080) {
  const srv = http.createServer((req, res) => {
    let p;
    try {
      p = decodeURIComponent(req.url.split(/[?#]/)[0]);
    } catch {
      res.writeHead(400);
      return res.end('400');
    }

    let f = path.join(root, p === '/' ? 'index.html' : p);
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      res.writeHead(404);
      return res.end('404');
    }

    res.writeHead(200, {
      'content-type': types[path.extname(f)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(port, () => r(srv)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = +process.argv[2] || 8080;
  await serve(port);
  console.log('http://localhost:' + port);
}
