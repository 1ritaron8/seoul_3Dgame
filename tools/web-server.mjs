import http from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { buildFiles, buildOptions, buildWeb } from './build-web.mjs';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8' };

export async function createWebServer(directory, options = {}) {
  const base = await realpath(directory);
  const files = buildFiles(options);
  const cache = new Map();
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return; }
    try {
      const raw = decodeURIComponent((req.url ?? '/').split('?')[0]);
      if (!raw.startsWith('/') || raw.includes('\\') || raw.includes('\0') || raw.split('/').some(p => p === '..' || p.startsWith('.'))) {
        res.writeHead(403); res.end('Forbidden'); return;
      }
      if (raw === '/shinyeong/' || raw === '/shinyeong') {
        res.writeHead(308, { Location: '/' }); res.end(); return;
      }
      const wanted = raw === '/' ? 'index.html' : raw.slice(1);
      if (wanted !== 'build.json' && !files.has(wanted)) {
        res.writeHead(404); res.end('Not found'); return;
      }
      const actual = await realpath(path.join(base, wanted));
      const relative = path.relative(base, actual);
      if (relative.startsWith('..') || path.isAbsolute(relative)) { res.writeHead(403); res.end(); return; }
      const meta = await stat(actual);
      if (!meta.isFile()) { res.writeHead(404); res.end(); return; }
      const extension = path.extname(actual);
      const compressed = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') && ['.js', '.mjs', '.css', '.json', '.glb', '.html'].includes(extension);
      const key = `${actual}:${meta.mtimeMs}:${compressed}`;
      let body = cache.get(key);
      if (!body) { body = await readFile(actual); if (compressed) body = gzipSync(body); cache.set(key, body); }
      res.writeHead(200, { 'Content-Type': types[extension] ?? 'application/octet-stream',
        'Content-Length': body.length, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding',
        ...(compressed ? { 'Content-Encoding': 'gzip' } : {}) });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (error) {
      res.writeHead(error instanceof URIError ? 400 : ['ENOENT', 'ENOTDIR'].includes(error.code) ? 404 : 500);
      res.end('Unable to serve this resource');
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = buildOptions(process.argv.slice(2));
  const directory = await buildWeb(options);
  const server = await createWebServer(directory, options);
  const host = options.localDistrict ? '127.0.0.1' : (process.env.HOST || '127.0.0.1');
  const port = Number(process.env.PORT || 4173);
  server.on('error', error => { console.error(`Server failed: ${error.message}`); process.exitCode = 1; });
  server.listen(port, host, () => console.log(`구일 2026 웹: http://${host}:${port}/ (Ctrl+C로 종료)`));
}
