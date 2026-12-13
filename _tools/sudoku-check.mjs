#!/usr/bin/env node
// Headless check of the web Sudoku page, with nothing to install: serves the
// site from this worktree, drives the local Chrome over the DevTools
// protocol, and for each viewport collects console errors and a screenshot,
// then runs the page's checks (`?selftest`).
//
//   node _tools/sudoku-check.mjs [outDir] [--only=name,name] [--script=file.js] [--keep]
//
// Viewports: small iPhone, iPhone, Android, landscape phone, tablet, laptop, desktop.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, extname, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const OUT = args.find((a) => !a.startsWith('--')) || join(tmpdir(), 'sudoku-check');
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const scriptFile = (args.find((a) => a.startsWith('--script=')) || '').slice(9);
const query = (args.find((a) => a.startsWith('--query=')) || '').slice(8);
const state = (args.find((a) => a.startsWith('--state=')) || '').slice(8);
const pagePath = (args.find((a) => a.startsWith('--path=')) || '--path=/play/sudoku/').slice(7);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export const VIEWPORTS = [
  { name: 'iphone-se', width: 375, height: 548, dpr: 2, mobile: true },
  { name: 'iphone', width: 390, height: 664, dpr: 3, mobile: true },
  { name: 'android', width: 412, height: 780, dpr: 2.625, mobile: true },
  { name: 'phone-land', width: 780, height: 360, dpr: 3, mobile: true },
  { name: 'tablet', width: 820, height: 1100, dpr: 2, mobile: true },
  { name: 'laptop', width: 1280, height: 720, dpr: 2, mobile: false },
  { name: 'desktop', width: 1440, height: 900, dpr: 2, mobile: false },
];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg' };

function serve() {
  const server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(ROOT, path);
    if (!file.startsWith(ROOT) || !existsSync(file)) {
      res.writeHead(404).end('not found');
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(500).end();
    }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

async function launchChrome() {
  const dir = await mkdtemp(join(tmpdir(), 'sdk-chrome-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const ws = await new Promise((ok, fail) => {
    let buf = '';
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf);
      if (m) ok(m[1]);
    });
    setTimeout(() => fail(new Error('chrome did not start')), 15000);
  });
  return { proc, ws };
}

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0;
    this.waiting = new Map();
    this.listeners = [];
    this.ready = new Promise((ok) => this.ws.addEventListener('open', ok));
    this.ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id && this.waiting.has(msg.id)) {
        const { ok, fail } = this.waiting.get(msg.id);
        this.waiting.delete(msg.id);
        if (msg.error) fail(new Error(msg.error.message));
        else ok(msg.result);
      } else if (msg.method) {
        for (const l of this.listeners) l(msg);
      }
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((ok, fail) => this.waiting.set(id, { ok, fail }));
  }
  on(fn) {
    this.listeners.push(fn);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  await mkdir(OUT, { recursive: true });
  const server = await serve();
  const port = server.address().port;
  const { proc, ws } = await launchChrome();
  const cdp = new CDP(ws);
  await cdp.ready;
  const extra = scriptFile ? `const STATE = ${JSON.stringify(state)};\n${await readFile(scriptFile, 'utf8')}` : '';
  const report = [];
  let failed = false;
  for (const vp of VIEWPORTS) {
    if (only.length && !only.includes(vp.name)) continue;
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const logs = [];
    cdp.on((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
      if (m.method === 'Runtime.exceptionThrown') logs.push(`exception: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') logs.push(`log: ${m.params.entry.text} ${m.params.entry.url || ''}`);
    });
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Log.enable', {}, sessionId);
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: vp.dpr, mobile: vp.mobile }, sessionId);
    if (vp.mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, sessionId);
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}${pagePath}${query ? `?${query}` : ''}` }, sessionId);
    let ready = false;
    for (let i = 0; i < 60 && !ready; i++) {
      await sleep(150);
      const r = await cdp.send('Runtime.evaluate', { expression: "document.body.classList.contains('ready') || !!document.getElementById('stage')?.dataset.error || (!document.getElementById('stage') && document.readyState === 'complete')", returnByValue: true }, sessionId);
      ready = r.result.value === true;
    }
    await sleep(700);
    let checks = null;
    if (extra) {
      const r = await cdp.send('Runtime.evaluate', { expression: `(async () => { ${extra} })()`, awaitPromise: true, returnByValue: true }, sessionId);
      checks = r.exceptionDetails ? { error: r.exceptionDetails.exception?.description } : r.result.value;
      await sleep(400);
    }
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
    const file = join(OUT, `${vp.name}${state ? `-${state}` : ''}${pagePath !== '/play/sudoku/' ? pagePath.replace(/\W+/g, '_') : ''}.png`);
    await writeFile(file, Buffer.from(shot.data, 'base64'));
    const bad = logs.filter((l) => !/favicon|gtag|googletagmanager|ERR_NAME_NOT_RESOLVED|net::ERR_/.test(l));
    if (bad.length || (checks && (checks.error || (checks.fail && checks.fail.length)))) failed = true;
    report.push({ viewport: vp.name, size: `${vp.width}x${vp.height}`, ready, screenshot: file, console: bad, checks });
    await cdp.send('Target.closeTarget', { targetId });
  }
  proc.kill();
  server.close();
  console.log(JSON.stringify(report, null, 1));
  process.exit(failed ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(2);
});
