// Runs one 3D game inside a box: canvas, clock, fingers, mouse, keys, picture quality. Shared by the three web games.
// The page around it (menus, in-game display, saving) lives elsewhere and talks to the game only through the contract in dev/BRIEF.md.
import * as THREE from 'three';
import { Sound } from './sound.js';
import { createPace } from './pace.js';

const TIERS = ['low', 'medium', 'high'];
const PIXELS = { low: 1.3e6, medium: 2.4e6, high: 4.2e6 }; // the most pixels we draw per frame, whatever the screen

/** First guess for the picture quality. The clock below corrects it while the game runs. */
export function guessQuality() {
  const touch = matchMedia('(pointer: coarse)').matches, small = Math.min(screen.width, screen.height) < 600;
  if (touch) return small ? 'medium' : 'high'; // phones: small screen, so 'medium' looks the same; iPads get the full picture
  let gpu = ''; try { const gl = document.createElement('canvas').getContext('webgl2'), x = gl?.getExtension('WEBGL_debug_renderer_info'); gpu = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
  if (/SwiftShader|llvmpipe|Basic Render/i.test(gpu)) return 'low';
  if (/Intel/i.test(gpu) && !/Arc/i.test(gpu)) return 'medium';
  return 'high';
}

export class Stage {
  /** box: positioned element for the canvas. opts: { manual, dpr, quality, emit(type, data), keys: true, playing() } */
  constructor(box, opts = {}) {
    this.box = box; this.opts = opts; this.running = false; this.time = 0;
    this.picture = opts.picture || 'auto'; this.quality = opts.quality || (this.picture === 'auto' ? guessQuality() : this.picture); this.pace = createPace(); this.steps = [];
    this.canvas = document.createElement('canvas'); this.canvas.className = 'gcanvas'; this.canvas.tabIndex = -1;
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;-webkit-tap-highlight-color:transparent';
  }
  /** base: folder of the game, with a slash at the end. */
  async open(base) {
    this.box.prepend(this.canvas); this.w = this.box.clientWidth; this.h = this.box.clientHeight; this.scale = 1; this.dpr = this.#sharpness();
    if (this.opts.manual) { this.soundLog = []; this.soundLog.now = () => +this.time.toFixed(2); }
    this.sound = new Sound(base + 'assets/sounds/', this.soundLog); this.sound.load();
    const mod = await import(new URL(base + 'game.js', document.baseURI).href);
    if (this.dead) return;
    this.game = await mod.create({
      THREE, canvas: this.canvas, width: this.w, height: this.h, dpr: this.dpr, quality: this.quality, assets: base + 'assets/', sound: this.sound,
      touch: matchMedia('(pointer: coarse)').matches, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      emit: (type, data) => { this.opts.emit?.(type, data); if (/^(won|end)$/.test(type)) this.freeMouse(); }, // decided: the film may be skipped, and the card has buttons, they need the arrow of the mouse
    });
    if (this.dead) { this.game.dispose(); return; }
    this.#input();
    this.ro = new ResizeObserver(() => this.#resize()); this.ro.observe(this.box);
    this.onVis = () => { this.last = 0; if (document.hidden) this.opts.emit?.('hidden'); }; document.addEventListener('visibilitychange', this.onVis);
  }
  /** lets a caught mouse go. That is no Esc: nobody is told */
  freeMouse() { if (document.pointerLockElement !== this.canvas) return; this.freeing = true; document.exitPointerLock(); }
  #sharpness() {
    const top = this.opts.dpr || Math.min(window.devicePixelRatio || 1, 2), cap = Math.sqrt(PIXELS[this.quality] / (this.w * this.h));
    return this.opts.dpr || Math.max(0.6, Math.min(top, cap) * this.scale);
  }
  #resize() {
    const w = this.box.clientWidth, h = this.box.clientHeight;
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w; this.h = h; this.dpr = this.#sharpness(); this.game.resize(w, h, this.dpr); this.game.render();
  }
  #input() {
    const c = this.canvas, G = this.game, held = new Set();
    const locked = () => document.pointerLockElement === c;
    const send = (type, e, more) => {
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; // 0..1 from the top left
      G.pointer({ type, x, y, px: x * this.w, py: y * this.h, id: e.pointerType === 'mouse' ? 1000 + (type === 'move' ? first : Math.max(0, e.button)) : e.pointerId, kind: e.pointerType, button: e.pointerType === 'mouse' && e.button === 0 && ctrl ? 2 : e.button, locked: locked(), ...more }); // a mouse: 1000, 1001, 1002 for its buttons
    };
    let first = 0, ctrl = false, caught = 0, asked = 0; // the mouse button that began the drag; a click with Ctrl is the right button of a Mac, until it is let go; when the mouse was caught
    /** the way of a caught mouse since the last event. Browsers join several small steps into one event, and some of them name only the last one. The jump some of them invent when they catch the mouse is left out */
    const way = (e) => { const l = e.getCoalescedEvents?.() || []; let dx = e.movementX, dy = e.movementY; if (l.length > 1) { dx = l.reduce((s, q) => s + q.movementX, 0); dy = l.reduce((s, q) => s + q.movementY, 0); } if (performance.now() - caught < 250 && Math.hypot(dx, dy) > 120) return; if (dx || dy) G.pointer({ type: 'look', dx, dy, id: e.pointerId, kind: 'mouse', locked: true, x: 0.5, y: 0.5, px: this.w / 2, py: this.h / 2 }); };
    c.addEventListener('pointerdown', (e) => {
      held.add(e.pointerId); if (e.pointerType === 'mouse') { first = e.button; ctrl = e.button === 0 && e.ctrlKey; } c.focus({ preventScroll: true });
      const was = locked(); if (G.mouseLook && e.pointerType === 'mouse' && !was) try { c.requestPointerLock()?.catch?.(() => {}); } catch {}
      if (!was) try { c.setPointerCapture(e.pointerId); } catch {}
      send('down', e, { locked: was }); e.preventDefault();
    });
    c.addEventListener('pointermove', (e) => {
      // While one mouse button is held, the browser reports every other button as a move whose "button" is 0, 1 or 2.
      if (e.pointerType === 'mouse' && e.button >= 0) { if (locked()) way(e); const down = e.buttons & [1, 4, 2][e.button]; send(down ? 'down' : 'up', e); return; }
      if (e.pointerType === 'mouse' && !e.buttons && held.delete(e.pointerId)) send('up', e, { button: ctrl ? 2 : first, id: 1000 + first }); // let go where nobody saw it
      if (locked()) { way(e); return; }
      // the game has begun with a click on a button of the page: the mouse is caught as soon as it moves over the picture, not only with the first shot
      if (e.pointerType === 'mouse' && G.mouseLook && navigator.userActivation?.isActive && performance.now() - asked > 400) { asked = performance.now(); try { c.requestPointerLock()?.catch?.(() => {}); } catch {} }
      if (held.has(e.pointerId)) send('move', e); else if (e.pointerType === 'mouse') send('hover', e);
    });
    c.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !held.has(e.pointerId)) send('leave', e); });
    const up = (e) => { if (held.delete(e.pointerId)) send('up', e); };
    c.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // iPhone: no swipe back from the edge, no magnifier, no double tap zoom on the picture. The pointer events come all the same
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', (e) => { if (held.delete(e.pointerId)) send('up', e, { cancel: true }); }); c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => { G.pointer({ type: 'wheel', dy: e.deltaMode ? e.deltaY * 30 : e.deltaY, kind: 'mouse', locked: locked(), pinch: e.ctrlKey, x: 0.5, y: 0.5 }); e.preventDefault(); }, { passive: false });
    let wide = 1; for (const t of ['gesturestart', 'gesturechange', 'gestureend']) c.addEventListener(t, (e) => { e.preventDefault(); if (t === 'gesturechange' && !held.size) G.pointer({ type: 'wheel', dy: -Math.log(e.scale / wide) / 0.012, pinch: true, kind: 'mouse', locked: locked(), x: 0.5, y: 0.5 }); wide = t === 'gesturechange' ? e.scale : 1; }, { passive: false }); // two fingers on a trackpad in Safari
    document.addEventListener('pointerlockchange', this.onLock = () => { caught = performance.now(); const self = this.freeing, had = this.had; this.freeing = false; this.had = locked(); if (had && !self && !this.had && this.running) /* only a mouse that was really caught can be let go */ this.opts.emit?.('unlocked'); });
    const KEYS = { arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', ' ': 'action', enter: 'enter', shift: 'shift', r: 'reload', z: 'undo', h: 'hint', c: 'camera', tab: 'next' }; const PLACE = { KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right', KeyZ: 'undo' }; // by their place on the keyboard: on a French one these four are Z Q S D
    this.onKey = (e) => {
      const k = PLACE[e.code] || KEYS[e.key.toLowerCase()], tag = e.target?.tagName || '';
      if (!k || !this.running || /INPUT|TEXTAREA|SELECT/.test(tag) || (tag === 'BUTTON' && /action|enter|next/.test(k)) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === 'next' && !G.usesTab) return; if (this.opts.playing && !this.opts.playing()) { if (e.type === 'keyup') G.key(k, false, e.shiftKey); return; } // in the menus Tab, Enter and the arrows belong to the page
      e.preventDefault(); if (!e.repeat) G.key(k, e.type === 'keydown', e.shiftKey);
    };
    addEventListener('keydown', this.onKey); addEventListener('keyup', this.onKey);
  }
  run() { if (this.running || !this.game || this.dead) return; this.running = true; this.pace.calm(); this.last = 0; this.sound?.resume(); this.raf = requestAnimationFrame((t) => this.#loop(t)); }
  halt() { this.freeMouse(); this.running = false; cancelAnimationFrame(this.raf); if (!this.dead) this.sound?.pause(); }
  #loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame((t) => this.#loop(t));
    if (this.opts.playing && !this.opts.playing()) this.freeMouse(); // whatever else is on the screen needs the mouse
    const raw = this.last ? (now - this.last) / 1000 : 1 / 60; this.last = now;
    const dt = Math.min(raw, 1 / 20); this.time += dt;
    this.game.update(dt); this.game.render(); this.opts.frame?.(dt);
    this.#adapt(raw);
  }
  /** Too slow for a while (pace.js): first fewer pixels, then a simpler picture. If that did not help, back to what it was. */
  #adapt(raw) {
    if (this.opts.dpr || this.picture !== 'auto') return;
    const verdict = this.pace(raw);
    if (!verdict) return;
    if (verdict === 'back') {
      const [scale, quality] = this.steps[0] || [this.scale, this.quality];
      this.steps = []; this.scale = scale; this.setQuality(quality); return;
    }
    const simpler = TIERS[TIERS.indexOf(this.quality) - 1];
    this.steps.push([this.scale, this.quality]); if (this.steps.length > 4) this.steps.shift();
    if (this.scale > 0.75) this.scale -= 0.12; else if (simpler) { this.scale = 1; this.setQuality(simpler); return; } else if (this.scale > 0.5) this.scale -= 0.1; else return;
    this.dpr = this.#sharpness(); this.game.resize(this.w, this.h, this.dpr);
  }
  setQuality(q) { this.quality = q; this.game.setQuality(q); this.dpr = this.#sharpness(); this.game.resize(this.w, this.h, this.dpr); this.opts.emit?.('quality', q); }
  /** The player decides: 'auto', 'high' or 'low'. */
  choosePicture(p) { this.picture = p; this.scale = 1; this.steps = []; this.pace.calm?.(); const q = p === 'auto' ? guessQuality() : p; if (q !== this.quality) this.setQuality(q); else { this.dpr = this.#sharpness(); this.game.resize(this.w, this.h, this.dpr); } this.game.render(); }
  /** Tests only: step without the clock. */
  step(seconds, dt = 1 / 60) { const n = Math.round(seconds / dt); for (let i = 0; i < n; i++) { this.game.update(dt); this.time += dt; this.opts.frame?.(dt); } this.game.render(); }
  dispose() {
    this.dead = true; this.halt(); this.ro?.disconnect();
    if (this.onKey) { removeEventListener('keydown', this.onKey); removeEventListener('keyup', this.onKey); }
    if (this.onVis) document.removeEventListener('visibilitychange', this.onVis); if (this.onLock) document.removeEventListener('pointerlockchange', this.onLock);
    this.sound?.dispose(); if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    try { this.game?.dispose(); } catch (e) { console.warn(e); }
    this.canvas.remove();
  }
}
