// Small static server for local testing: node tools/serve.mjs 8080
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.pdf': 'application/pdf', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
export const serve = (port = 0) => new Promise(ok => {
  const s = http.createServer((q, r) => {
    let p = path.join(ROOT, decodeURIComponent(q.url.split(/[?#]/)[0])); if (p.endsWith(path.sep)) p += 'index.html';
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(r);
  }).listen(port, '127.0.0.1', () => ok({ url: `http://localhost:${s.address().port}/`, close: () => s.close() }));
});
if (process.argv[1] === fileURLToPath(import.meta.url)) serve(+process.argv[2] || 8080).then(s => console.log(s.url));
