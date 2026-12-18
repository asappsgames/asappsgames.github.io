// Web Solitaire headless checks (Chrome via CDP, Node 22).
// Usage: node _tools/solitaire-check.mjs <page url> <game> <page script> [width height] [screenshot dir]
//   page script: _tools/solitaire-play.js (a full play-through) or _tools/solitaire-regress.js
//   (the review findings). The page must be opened with ?selftest (added here), which exposes
//   window.__sol (see play/solitaire/js/main.js). Serve the worktree first:
//   node _tools/solitaire-serve.mjs "$PWD" 8461
// Prints PASS / FAIL lines and the console errors; exits 1 on any FAIL or error.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const [base, game, script, W = '390', H = '844', shotDir = ''] = process.argv.slice(2);
if (!base || !game || !script) { console.error('usage: solitaire-check.mjs <url> <game> <script> [w h] [shotDir]'); process.exit(2); }
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9300 + Math.floor(Math.random() * 600);
const prof = mkdtempSync(path.join(tmpdir(), 'solcheck-'));
const p = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
let tabs; for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 300)); try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch {} }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pend = new Map(); const errs = [];
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) errs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errs.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || '')); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 700 });
const url = new URL(base); url.searchParams.set('game', game); url.searchParams.set('selftest', '');
await send('Page.navigate', { url: url.href });
await new Promise((r) => setTimeout(r, 2500));
const code = readFileSync(script, 'utf8');
const { result } = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, timeout: 900000, expression: `(async () => { ${code}; return await selftest(${JSON.stringify(game)}); })()` });
const val = result?.result?.value ?? result?.exceptionDetails;
if (shotDir) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path.join(shotDir, `${path.basename(script, '.js')}-${game}-${W}.png`), Buffer.from(shot.result.data, 'base64'));
}
let fail = !val?.log;
for (const l of (val?.log || [])) { console.log(l.join(' | ')); if (l[0] === 'FAIL') fail = true; }
if (!val?.log) console.log(JSON.stringify(val).slice(0, 2000));
console.log('errors:', JSON.stringify(errs));
ws.close(); p.kill();
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(fail || errs.length ? 1 : 0);
