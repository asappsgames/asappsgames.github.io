// Web Solitaire: a no-store static server for headless checks and phone testing.
// Usage: node _tools/solitaire-serve.mjs <worktree root> [port] [host] (host 0.0.0.0 to reach it from a phone on the LAN)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
const [root, port, host] = [process.argv[2], Number(process.argv[3] || 8461), process.argv[4] || '127.0.0.1'];
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.txt': 'text/plain', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = path.join(root, p);
    if (!f.startsWith(root)) { res.writeHead(403).end(); return; }
    let s = await stat(f).catch(() => null);
    if (s && s.isDirectory()) { f = path.join(f, 'index.html'); s = await stat(f).catch(() => null); }
    if (!s) { res.writeHead(404).end('404'); return; }
    const body = await readFile(f);
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch (e) { res.writeHead(500).end(String(e)); }
}).listen(port, host, () => console.log('serving', root, 'on', host + ':' + port));
