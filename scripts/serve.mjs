// Minimal local static server for testing the built site.
// Behaves like the production host in the ways that matter: real 404 status for missing
// pages, HEAD support, no directory listings.
//
// Usage: node scripts/serve.mjs [dir] [port]   (defaults: dist 8080)

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'dist');
const port = Number(process.argv[3] ?? 8080);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
};

async function resolveFile(urlPath) {
  const clean = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  let file = path.join(root, clean);
  if (!file.startsWith(root)) return null; // block path traversal
  try {
    const info = await stat(file);
    if (info.isDirectory()) file = path.join(file, 'index.html');
    await stat(file);
    return file;
  } catch {
    return null;
  }
}

function createServer() {
  return http.createServer(async (req, res) => {
    const urlPath = new URL(req.url, 'http://localhost').pathname;
    const file = await resolveFile(urlPath);
    if (!file || path.basename(file) === '_headers') {
      res.writeHead(404, { 'Content-Type': TYPES['.html'] });
      if (req.method === 'HEAD') return res.end();
      return res.end(await readFile(path.join(root, '404.html')).catch(() => 'Not found'));
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    if (req.method === 'HEAD') return res.end();
    res.end(await readFile(file));
  });
}

createServer().listen(port, () => console.log(`Serving ${root} at http://localhost:${port}`));
