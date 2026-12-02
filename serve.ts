// A tiny static server for game/ (Node 22, standard library only), so the
// entry can be played locally without a build step:
//   node serve.ts            serves game/ on http://localhost:8080
//   node serve.ts --port 9000
// It sends the MIME types a browser game needs and refuses any path outside
// game/. A development convenience, not a web server for the internet.
//
// It also takes screenshot uploads back from the game itself: a page loaded
// with ?autosave=<name>.png posts its canvas to POST /shot?name=<name>.png
// and the server writes it under shots-raw/. That is how the entry's
// screenshots are captured — the pixels are the game's own render, sent back
// by the browser that drew them.
import { createReadStream, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const shotsDir = resolve(fileURLToPath(new URL('./shots-raw', import.meta.url)));
const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const requested = portIndex === -1 ? 8080 : Number(args[portIndex + 1]);
const port = Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (request.method === 'POST' && url.pathname === '/shot') {
    const name = url.searchParams.get('name') ?? '';
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.png$/.test(name)) {
      response.writeHead(400).end('bad shot name');
      return;
    }
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      mkdirSync(shotsDir, { recursive: true });
      const bytes = Buffer.concat(chunks);
      writeFileSync(join(shotsDir, name), bytes);
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ saved: name, bytes: bytes.length }));
    });
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(root, normalize(pathname)));
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403).end('forbidden');
    return;
  }
  let size;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a file');
    size = stats.size;
  } catch {
    response.writeHead(404).end('not found');
    return;
  }
  response.writeHead(200, {
    'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': size,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}).listen(port, '0.0.0.0', () => {
  console.log(`game/ is on http://localhost:${port}`);
});
