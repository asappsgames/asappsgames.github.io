// Gamepads, and walking through the menus with a stick or the arrow keys. Costs nothing until somebody connects one.
// While playing, a game says what the buttons do: menus.pad = { a: 'action', lt: 'down', ... } (names of keys, see stage.js), menus.pad.look = true (sticks turn the view like a mouse), menus.pad.steer = true (the left stick is an axis: game.axis(-1..1)).
const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right'], DEAD = 0.18;
const bend = (v) => { const a = Math.abs(v); return a < DEAD ? 0 : Math.sign(v) * ((a - DEAD) / (1 - DEAD)) ** 1.6; }; // calm around the middle, quick at the edge

/** Moves the focus to the nearest button in a direction. Returns false when there is none. */
/** The part of a screen that scrolls up and down, if there is one. */
const roll = (screen) => [...screen.querySelectorAll('.scroll')].find((b) => b.offsetParent && b.scrollHeight > b.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(b).overflowY));
/** Turns a long page by a part of its height. Returns false when there is nothing (more) to see. */
export function turnPage(screen, by) { const b = roll(screen); if (!b) return false; const room = by > 0 ? b.scrollHeight - b.clientHeight - b.scrollTop : b.scrollTop; if (room < 2) return false; b.scrollBy({ top: by * b.clientHeight, behavior: 'smooth' }); return true; }
export function walk(screen, dx, dy) {
  { const e = document.activeElement; if (dx && e?.type === 'range') { dx > 0 ? e.stepUp() : e.stepDown(); e.dispatchEvent(new Event('input', { bubbles: true })); return true; } } // on a slider left and right move it
  const all = [...screen.querySelectorAll('button:not(:disabled), a[href], input')].filter((e) => e.offsetParent && !e.closest('[inert]')); if (!all.length) return false;
  const from = all.includes(document.activeElement) ? document.activeElement : null; if (!from) { (screen.querySelector('[data-main]') || all[0]).focus({ preventScroll: true }); return true; }
  const mid = (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2]; }, [x, y, w, h] = mid(from); let best = null, least = 1e9;
  for (const e of all) { if (e === from) continue; const [a, b, c, d] = mid(e), gx = Math.max(0, Math.abs(a - x) - w - c), gy = Math.max(0, Math.abs(b - y) - h - d), ahead = dx ? (a - x) * dx : (b - y) * dy; if (ahead < 4 || (dx ? Math.abs(a - x) - Math.min(w, c) < 0 : Math.abs(b - y) - Math.min(h, d) < 0)) continue; const cost = (dx ? gx + gy * 3 : gy + gx * 3) + Math.hypot(a - x, b - y) * 0.2; if (cost < least) { least = cost; best = e; } }
  if (dy) { const b = roll(screen), r = b?.contains(from) && from.getBoundingClientRect(), q = r && b.getBoundingClientRect(); if (r && (dy < 0 ? r.bottom < q.top + 8 : r.top > q.bottom - 8)) return turnPage(screen, dy * 0.6); } // what one stands on has been scrolled away: first back to it
  if (!best) return dy ? turnPage(screen, dy * 0.6) : false; best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); return true;
}

/** shell: the menus around the game. */
export function watchPads(shell) {
  let raf = 0, last = 0, held = {}, rep = 0, dir = '', steered = false, turning = false;
  const pads = () => [...(navigator.getGamepads?.() || [])].filter((p) => p?.connected && p.buttons.length > 9), G = () => shell.stage?.game;
  const tabs = (by) => { const t = [...(shell.el?.querySelectorAll('.kinds button, .bays button') || [])], i = t.findIndex((b) => b.classList.contains('on')), n = t[i + by]; if (n) { n.click(); shell.el.querySelector('.kinds .on, .bays .on')?.focus({ preventScroll: true }); } };
  function play(P, dt, now) {
    const g = G(), M = shell.menus.pad || {}; if (!g) return;
    for (const n of NAMES) { const on = P.now[n], was = held[n]; if (on === was || n === 'start') continue; const k = M[n]; if (!k) continue; if (typeof k === 'string') g.key(k, on, false); else k(g, on); }
    if (M.steer) { const x = bend(P.x) || (P.now.right ? 1 : 0) - (P.now.left ? 1 : 0); if (x || steered) { g.axis?.(x); steered = !!x; } }
    if (M.look) { const x = bend(P.x) + bend(P.x2), y = bend(P.y) + bend(P.y2); if (x || y) g.pointer({ type: 'look', dx: x * M.look * dt, dy: y * M.look * dt, id: 900, kind: 'mouse', locked: true, x: 0.5, y: 0.5, px: 0, py: 0 }); const z = (P.now.up ? -1 : 0) + (P.now.down ? 1 : 0); if (z) g.pointer({ type: 'wheel', dy: z * 420 * dt, kind: 'mouse', locked: true, x: 0.5, y: 0.5 }); }
    if (M.choose && now > rep) { const x = Math.abs(P.x) > 0.55 ? Math.sign(P.x) : (P.now.right ? 1 : 0) - (P.now.left ? 1 : 0); if (x) { rep = now + 260; M.choose(g, x); } }
  }
  function menu(P, now) {
    if (shell.state === 'photo') { const g = G(), x = bend(P.x) + bend(P.x2), y = bend(P.y) + bend(P.y2); if (x || y) g.photoMove(-x * 9, -y * 9); if (P.now.rt || P.now.up) g.photoZoom(1.02); if (P.now.lt || P.now.down) g.photoZoom(0.98); if (P.now.a && !held.a) shell.el.querySelector('.phgo').click(); if (P.now.b && !held.b) shell.escape(); return; }
    const tx = bend(P.x2), ty = bend(P.y2), g = G(); if (g?.turn && (tx || ty || turning) && /garage|armoury/.test(shell.state)) { g.turn(tx, ty); turning = !!(tx || ty); } // the right stick turns what is on show
    else if (ty) { const b = roll(shell.el); if (b) b.scrollTop += ty * 16; } // and turns long pages
    const x = Math.abs(P.x) > 0.55 ? Math.sign(P.x) : (P.now.right ? 1 : 0) - (P.now.left ? 1 : 0), y = Math.abs(P.y) > 0.55 ? Math.sign(P.y) : (P.now.down ? 1 : 0) - (P.now.up ? 1 : 0), d = x ? 'x' + x : y ? 'y' + y : '';
    if (d && (d !== dir || now > rep)) { rep = now + (d === dir ? 130 : 380); walk(shell.el, x, x ? 0 : y); } dir = d;
    const fresh = (n) => P.now[n] && !held[n]; if (fresh('a')) { const e = document.activeElement; (shell.el.contains(e) && e.matches('button, a') ? e : shell.el.querySelector('[data-main]'))?.click(); } else if (fresh('b')) shell.escape(); else if (fresh('lb')) tabs(-1); else if (fresh('rb')) tabs(1);
  }
  function look(now) {
    const all = pads(); if (!all.length) { raf = 0; held = {}; shell.root.classList.remove('bypad'); return; } raf = requestAnimationFrame(look); const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; if (document.hidden) return;
    const p = all.sort((a, b) => b.timestamp - a.timestamp)[0], P = { now: {}, x: p.axes[0] || 0, y: p.axes[1] || 0, x2: p.axes[2] || 0, y2: p.axes[3] || 0 }; NAMES.forEach((n, i) => { P.now[n] = !!(p.buttons[i]?.pressed || p.buttons[i]?.value > 0.35); });
    const busy = NAMES.some((n) => P.now[n]) || Math.hypot(P.x, P.y) > 0.3 || Math.hypot(P.x2, P.y2) > 0.3; if (busy && !shell.byPad) { shell.byPad = shell.byKey = true; shell.root.classList.add('bypad'); }
    if (P.now.start && !held.start) { if (shell.state === 'play') shell.pause(); else if (shell.state === 'pause') shell.resume(); else shell.el.querySelector('[data-main]')?.click(); }
    else if (shell.state === 'play') play(P, dt, now); else { if (steered) { G()?.axis?.(0); steered = false; } menu(P, now); }
    held = P.now;
  }
  const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(look); } }; addEventListener('gamepadconnected', start); if (pads().length) start();
}
/** A short shake of the pad itself, where the browser can do it. */
export function shakePad(strength, ms) { for (const p of navigator.getGamepads?.() || []) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: Math.min(1, strength * 1.2) }).catch?.(() => {}); }
