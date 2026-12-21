// Minimal local static server for testing the built site.
// Behaves like the production host in the ways that matter: real 404 status for missing
// pages, HEAD support, no directory listings, folder URLs without a trailing slash redirect
// to the version with one, and the rules in `_headers` are applied to responses.
//
// Usage: node scripts/serve.mjs [dir] [port]   (defaults: dist 8080)

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHeaders, headersFor } from './headers.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.asc': 'text/plain; charset=utf-8',
  '.wav': 'audio/wav',
};

async function resolveFile(root, urlPath) {
  const clean = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  let file = path.join(root, clean);
  if (!file.startsWith(root)) return null; // block path traversal
  try {
    const info = await stat(file);
    if (info.isDirectory()) {
      // Hosts redirect "/a/b" to "/a/b/" for folders. Do the same so header rules match.
      if (!urlPath.endsWith('/')) return { redirect: urlPath + '/' };
      file = path.join(file, 'index.html');
    }
    await stat(file);
    return { file };
  } catch {
    return null;
  }
}

export function createServer(dir = 'dist') {
  const root = path.resolve(dir);
  return http.createServer(async (req, res) => {
    const urlPath = new URL(req.url, 'http://localhost').pathname;
    // Read _headers on every request so a rebuild is picked up without restarting
    const rules = parseHeaders(await readFile(path.join(root, '_headers'), 'utf8').catch(() => ''));
    const extra = headersFor(rules, urlPath);

    const found = await resolveFile(root, urlPath);
    if (found?.redirect) {
      res.writeHead(308, { ...extra, Location: found.redirect });
      return res.end();
    }
    if (!found || path.basename(found.file) === '_headers') {
      res.writeHead(404, { ...extra, 'Content-Type': TYPES['.html'] });
      if (req.method === 'HEAD') return res.end();
      return res.end(await readFile(path.join(root, '404.html')).catch(() => 'Not found'));
    }
    res.writeHead(200, { ...extra, 'Content-Type': TYPES[path.extname(found.file)] ?? 'application/octet-stream' });
    if (req.method === 'HEAD') return res.end();
    res.end(await readFile(found.file));
  });
}

// Run when called directly from the command line
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? 'dist';
  const port = Number(process.argv[3] ?? 8080);
  createServer(dir).listen(port, () => console.log(`Serving ${path.resolve(dir)} at http://localhost:${port}`));
}
