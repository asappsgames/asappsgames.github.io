// Help without words, for people who have never seen a mirror puzzle.
//   A mirror that wants to be turned beckons: it swings a little on its gear and back, the light swings with it, and two arrows of light run round its foot.
//   A lamp that waits for light strikes a small flame that will not catch. Together they say: turn this, light that.
//   A hint is a spark: it flies from the bulb to the mirror it means, and for a moment everything else is darker. (To a raft first, then on to the mooring where it should lie.)
//   What cannot be turned shows on a tap what it does with light: a crystal lets one ray in and two out, a pane sends it on in its colour, a whirl bends it, a gate sends a spark along the thread to the lamp it waits for (and that lamp one back).
//   In the first twelve puzzles somebody who is lost gets help by itself: first the right mirror beckons, later its image of light shows how it should stand. That costs nothing.
import { ADD } from './painter.js';
import { RING, FLARE, MOTE, SOFT } from './fx.js';
import { TAU, clamp, ease, lerp } from './tools.js';
import { DYE } from './colour.js';
import { fromScreen, lookAngle, toScreen, touchArea } from './view.js';

const STEP = TAU / 16, LENGTH = 1.25, SWING = 0.40;                                   // how long a mirror beckons, in seconds, and how far it swings, in steps
/** How long the spark of a hint needs for each part of its way, and how long the rest stays dark after it has landed. */
export const FLY = 0.55; const TAIL = 44, DARK = 0.9, SHOW = 1.8;                                // SHOW: how long a crystal shows its rays
/** What to wait for, in seconds. first: before the first beckoning; again: until the next. NEW: puzzles 1 to 3, YOUNG: 4 to 12 */
const NEW = { first: 0.7, again: 3.6 }, YOUNG = { first: 9, again: 6 }, LOST = { beckon: 20, image: 45 }, AGAIN = { beckon: 6, image: 14 };     // AGAIN: in a puzzle in which an image was needed before

/** game: { THREE, place, phase, level, order (0 = the first puzzle of all; -1 = later than the twelfth, or another bay), advise(), image(mirror advice), sound, pan, eye (where the camera is), focus(x, y, r, k) (painter.setFocus), calm: less motion is wanted, lesson: the hint on the screen, back(): a mirror that has to be turned back } */
export function makeGuide(game) {
  let arrows = null, owner = null, call = null, quiet = 0, wait = 0, since = 0, lost = 0, least = 99, touched = new Set(), rings = 0, given = false, right = new Set(), spark = null, crystal = null;

  /** Two bent arrows, flat, round the brass gear, pointing the way a tap turns the mirror. */
  function build() {
    const { place, THREE } = game; owner = place; const pos = [], tail = [], idx = [], N = 18, arc = 1.75; // radians
    for (const a0 of [0.35, 0.35 + Math.PI]) {
      const o = pos.length / 3; for (let i = 0; i <= N; i++) { const a = a0 + arc * i / N; for (const r of [1.32, 1.54]) { pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); tail.push(i / N); } if (i < N) idx.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2 + 2); }
      const h = pos.length / 3, a = a0 + arc, tip = a + 0.34; for (const [q, r] of [[a, 1.14], [a, 1.72], [tip, 1.45]]) { pos.push(Math.cos(q) * r, 0, Math.sin(q) * r); tail.push(1); } idx.push(h, h + 1, h + 2);
    }
    const g = place.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTail', new THREE.Float32BufferAttribute(tail, 1)); g.setIndex(idx);
    const m = place.mat('attribute float aTail; varying float vT; void main() { vT = aTail; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', 'varying float vT; uniform float uCall; void main() { gl_FragColor = vec4(vec3(1., .74, .34) * uCall * (.12 + .88 * vT * vT) * 2.8, 1.); }', { ...ADD(THREE), side: THREE.DoubleSide }); m.uniforms = { ...m.uniforms, uCall: { value: 0 } };
    arrows = place.mesh(g, m, 11); arrows.visible = false;
  }
  /** Mirrors that light reaches, in the order of its way. */
  const inLight = () => game.place.bay.mirrors.filter((m) => m.incoming !== null);
  function beckon(m, lamps, back = false) { if (!m || m.held) return; stop(); call = { m, age: 0, way: back ? -1 : 1, lamps: lamps.filter((l) => !l.awake) }; }
  function stop() { if (call) { call.m.sway = 0; for (const l of call.lamps) l.call = 0; call = null; } if (arrows) arrows.visible = false; }
  /** The spark of a hint: a bent way over the screen, so it looks the same however far the mirror is. */
  function fly(dt) {
    const { eye, place: { fx, look } } = game, { from, m, to } = spark, a = touchArea(eye, m), b = to && touchArea(eye, to), was = spark.age, t = (spark.age += dt), legs = to ? 2 : 1, end = legs * FLY, unit = clamp(Math.min(eye.w, eye.h) / 390, 0.8, 1.5);
    const stops = [from, [a.x, a.y], ...(b ? [[b.x, b.y]] : [])], e = 0.32 * toScreen(eye, m.x, m.y, m.z)[2], px = e / eye.f * unit;            // e: so near to the eye that nothing hides it
    if (t < end + 0.20) for (let j = 0; j < TAIL; j++) { // the spark and its tail
      const u = t - j * 0.0042; if (u < 0 || u >= end) continue; const i = Math.min(legs - 1, Math.floor(u / FLY)), k = ease(u / FLY - i), [x0, y0] = stops[i], [x1, y1] = stops[i + 1], cx = i ? (x0 + x1) / 2 : lerp(x1, x0, 0.85), cy = i ? Math.min(y0, y1) - 0.18 * Math.abs(x1 - x0) - 16 * unit : lerp(y1, y0, 0.25);
      const x = lerp(lerp(x0, cx, k), lerp(cx, x1, k), k), y = lerp(lerp(y0, cy, k), lerp(cy, y1, k), k), [wx, wy, wz] = fromScreen(eye, x, y, e);
      if (!j) { fx.sprite(wx, wy, wz, 54 * px, look.gold, 2.0, FLARE, (t * 0.3) % 1); fx.sprite(wx, wy, wz, 62 * px, look.warm, 0.8, SOFT); } const w = 1 - j / TAIL; fx.sprite(wx, wy, wz, (8 + 15 * w) * px, look.gold, 1.1 * w * w, MOTE); fx.sprite(wx, wy, wz, (6 + 14 * w) * px, look.warm, 0.32 * w, SOFT);
    }
    for (const [at, q] of to ? [[FLY, m], [end, to]] : [[end, m]]) if (was < at && t >= at) { // it lands
      fx.ripple(q.x, q.z, 0.5, 0.5 * q.size, 2.4, 2.4); for (let i = 0; i < 16; i++) { const v = 0.8 + 1.6 * ((i * 0.618) % 1), w = i * 2.4; fx.spark(q.x, q.y, q.z, Math.cos(w) * v, 0.8 + 1.4 * ((i * 0.37) % 1), Math.sin(w) * v, 0.6 + 0.5 * ((i * 0.77) % 1), 0.09, look.gold, 2.2); }
      if (!to) beckon(m, [], m.back);
    }
    const x = b ? (a.x + b.x) / 2 : a.x, y = b ? (a.y + b.y) / 2 : lerp(a.y, a.foot, 0.35), r = Math.max(46 * unit, 2 * Math.max(a.r, b ? b.r : 0) + (b ? Math.hypot(a.x - b.x, a.y - b.y) / 2 : 0)); game.focus(x, y, r, 0.52 * ease((spark.dim += dt) / 0.35) * (1 - ease((t - end - DARK) / 0.7)));
    if (t > end + DARK + 0.7) land();
  }
  function land() { if (spark) { spark = null; game.focus(0, 0, 1, 0); } }
  function hush() { if (crystal) { crystal.p.shown = null; crystal.p.asked = 0; if (crystal.p.twin) crystal.p.twin.shown = null; if (crystal.lamp) crystal.lamp.call = 0; crystal = null; } }
  /** A gate and its lamp: a spark runs along the thread between them. When it comes from the gate, the lamp strikes a flame that will not catch: this one first. When it comes from the lamp, the stone answers. */
  function thread(dt) {
    const { p: g, lamp: l, back } = crystal, { fx, look } = game.place, was = crystal.age, t = (crystal.age += dt), dx = g.x - l.x, dz = g.z - l.z, far = Math.hypot(dx, dz), a = 0.8 * l.size / far, b = 1 - 0.8 * g.size / far, go = 0.30 + far * 0.045, at = (u) => { const k = back ? lerp(a, b, u) : lerp(b, a, u); return [l.x + dx * k, 0.55 + Math.sin(Math.PI * k), l.z + dz * k]; };       // the same bow as the thread of embers (ember-things.js)
    if (t > go + 1.0) { hush(); return; } g.asked = Math.sin(Math.PI * clamp(t / (go + 1.0))); if (t < go) for (let j = 0; j < 26; j++) { const u = ease(t / go) - j * 0.35 / far; if (u < 0) break; const [x, y, z] = at(u), w = 1 - j / 26; if (!j) { fx.sprite(x, y, z, 1.5, look.gold, 1.5, FLARE, (t * 0.3) % 1); fx.sprite(x, y, z, 1.9, look.warm, 0.6, SOFT); fx.spot(x, z, 4, 0.5); } fx.sprite(x, y, z, 0.12 + 0.24 * w, look.gold, 2.0 * w * w, MOTE); }
    const q = back ? g : l, k = clamp((t - go) / 1.0); if (was < go && t >= go) { game.sound.play('window', { volume: 0.20, rate: back ? 0.75 : 1, pan: game.pan(q.x, q.y, q.z) }); fx.ripple(q.x, q.z, 0.4, 0.8 * q.size, 2.0, 2.4); }
    if (k > 0) { fx.sprite(q.x, q.y - 1.35 * q.size, q.z, (0.7 + 1.9 * ease(k)) * q.size, look.gold, 0.8 * Math.sin(Math.PI * k), RING); if (!back) { const f = Math.max(0, Math.sin(k * 9.4)) * (1 - k); l.call = f; fx.sprite(l.x, l.y, l.z, 1.5 * l.size, look.gold, 0.9 * f, FLARE, 0.03); fx.sprite(l.x, l.y - 0.05 * l.size, l.z, 0.5 * l.size, look.gold, 2.2 * f, MOTE); } }
  }
  /** A shell that stands still: a ray goes into its mouth, a spark runs over the water to its twin (shells.js draws it from p.asked), and the ray comes out there. */
  function echo(dt) {
    const { p } = crystal, q = p.twin, { fx, look, bay } = game.place, t = (crystal.age += dt), over = SHOW + 0.7; if (t > over) { hush(); return; } const a = lookAngle(bay.lay, p), b = lookAngle(bay.lay, q), k = 1.15 * (1 - ease((t - over + 0.6) / 0.6)), go = clamp((t - 0.25) / 0.45), x = p.x + Math.cos(a) * 3.6 * p.size, z = p.z + Math.sin(a) * 3.6 * p.size;
    p.shown = t < over - 0.5 ? a + TAU / 2 : null; p.asked = t < over - 0.5 ? go : 0; q.shown = go >= 1 && t < over - 0.5 ? b : null; fx.beam(x, p.y, z, p.x, p.y, p.z, look.beam, k, 0, 3.6 * p.size * ease(t / 0.25), 1, 0); const out = ease((t - 0.70) / 0.4), l = 5.4 * q.size; if (out > 0) { fx.beam(q.x, q.y, q.z, q.x + Math.cos(b) * l, q.y, q.z + Math.sin(b) * l, look.beam, k, 0, l * out, 1, 0); fx.sprite(q.x + Math.cos(b) * l * out, q.y, q.z + Math.sin(b) * l * out, 1.6 * q.size, look.warm, 0.8 * k, SOFT); }
  }
  /** A ray comes in, as long as a mirror is far, and goes on the way this piece sends it. */
  function split(dt) {
    if (crystal.lamp) { thread(dt); return; } if (crystal.p.kind === 'shell') { echo(dt); return; } const { p, angle: a } = crystal, { fx, look } = game.place, t = (crystal.age += dt); if (t > SHOW) { hush(); return; } p.shown = t < SHOW - 0.5 ? a : null; const s = p.size, k = (1 - ease((t - SHOW + 0.6) / 0.6)) * (p.kind === 'prism' ? 0.85 : 1.15), way = (b, long, u, tint, from, dye = 0) => { const c = Math.cos(b), n = Math.sin(b), x = p.x + (from ? -c * long : 0), z = p.z + (from ? -n * long : 0); if (u > 0) fx.beam(x, p.y, z, x + c * long, p.y, z + n * long, tint, k, 0, long * u, 1, dye); };
    way(a, 3.4 * s, ease(t / 0.22), look.beam, true); const out = ease((t - 0.20) / 0.35); if (p.kind === 'pane') way(a, 5.4 * s, out, DYE[p.value], false, 1 + Math.log2(p.value)); else if (p.kind === 'lens') way(a + p.value * TAU / 8, 5.4 * s, out, look.beam); else { way(a + TAU / 8, 4.4 * s, out, look.halves[0]); way(a - TAU / 8, 4.4 * s, out, look.halves[1]); } if (out > 0 && p.kind !== 'prism') { const [e, l, c] = p.kind === 'pane' ? [a, 5.4, DYE[p.value]] : [a + p.value * TAU / 8, 5.4, look.warm]; fx.sprite(p.x + Math.cos(e) * l * s * out, p.y, p.z + Math.sin(e) * l * s * out, 1.6 * s, c, 0.8 * k, SOFT); fx.sprite(p.x, p.y, p.z, 1.6 * s, c, 0.7 * k * out, FLARE, 0.1); } if (out > 0 && p.kind === 'prism') { fx.sprite(p.x, p.y, p.z, 1.7 * s, look.gold, 0.8 * k * out, FLARE, 0.1); fx.sprite(p.x, p.y, p.z, 1.9 * s, look.gold, 0.35 * k * out, SOFT); }
  }
  const lampsOf = () => game.place.bay.lamps, next = () => { const lit = inLight(); return lit.find((m) => !touched.has(m.n)) || lit.at(-1); };

  return {
    get order() { return game.order; },
    /** A spark is under way, or a crystal shows its ways. */
    get busy() { return !!spark || !!crystal; },
    /** A new bay: its shader is compiled with the others. */
    attach: build,
    /** A new puzzle, or this one from the start. */
    reset() { stop(); land(); hush(); given = false; right.clear(); touched = new Set(); quiet = lost = since = rings = 0; least = 99; wait = 0; },
    /** The player has turned something. fits: the mirror now stands like its image; it keeps a ring of light, so that nobody turns it on by mistake. */
    turned(i, fits) { stop(); if (fits) right.add(i); else right.delete(i); touched.add(i); quiet = wait = 0; const a = game.order < 0 ? null : game.advise(); if (a && a.left < least) { least = a.left; lost = 0; } },
    held: stop,
    /** The bay was arranged anew: the things of before are gone. */
    drop() { stop(); land(); hush(); },
    /** A hint was asked for. from: [x, y] of the bulb on the screen. m: the mirror. to: for a raft, the mooring where it should lie. */
    point(from, m, to = null) { stop(); spark = { from, m, to, age: game.calm ? (to ? 2 : 1) * FLY : 0, dim: 0 }; },          // calm: no flight, it only gets dark round the mirror
    /** A tap on something that cannot be turned. angle: the way light comes to it, or would come. p.rings: the sound of its kind and how fast to play it. */
    crystal(p, angle) { quiet = 0; hush(); crystal = { p, angle, age: 0 }; const [name, rate] = p.rings || ['prism', 1.12]; game.sound.play(name, { volume: 0.26, rate, pan: game.pan(p.x, p.y, p.z) }); },
    /** A tap on a gate, or (back) on the lamp it waits for. */
    gate(p, back = false) { quiet = 0; hush(); crystal = { p, lamp: game.place.bay.lamps[p.value], back, age: 0 }; const q = back ? crystal.lamp : p; game.sound.play(back ? 'window' : 'gate-shut', { volume: back ? 0.14 : 0.20, rate: back ? 0.75 : 1.3, pan: game.pan(q.x, q.y, q.z) }); },
    /** A tap on water, on a rock or on a lamp: show what can be turned. */
    missed(lamp) { quiet = 0; if (game.phase !== 'play') return; if (call && call.age < 0.5) return; const lit = inLight(); beckon(game.order >= 0 && game.order < 3 ? next() : lit[rings++ % Math.max(1, lit.length)], lamp ? [lamp] : []); if (lamp) game.sound.play('window', { volume: 0.12, rate: 0.75, pan: game.pan(lamp.x, lamp.y, lamp.z) }); wait = 0; },
    update(dt) {
      if (owner !== game.place) build(); if (game.phase !== 'play') { if (call) stop(); land(); hush(); return; } if (spark) fly(dt); if (crystal) split(dt);
      quiet += dt; wait += dt; since += dt; lost += dt; const n = game.order;
      if (!call && /^(back|across)$/.test(game.lesson) && quiet > 1.1 && wait > 3.6) { beckon(game.back(), [], true); wait = 0; }       // the sentence speaks of turning back: this is the mirror it means, and the way it goes
      if (!call && n >= 0) {
        const plan = n < 3 ? NEW : YOUNG, late = given ? AGAIN : LOST;
        if (lost > late.image && quiet > 0.4) { const a = game.advise(); if (a) { game.image(a); given = true; lost = 0; since = 0; } }
        else if (lost > late.beckon && quiet > 0.8 && since > 5) { const a = game.advise(); if (a) beckon(game.place.bay.mirrors[a.mirror], n < 3 ? lampsOf() : []); since = wait = 0; }
        else if (quiet > plan.first && wait > (rings || touched.size ? plan.again : plan.first)) { beckon(next(), n < 3 ? lampsOf() : []); if (rings++ < 2 && call) game.sound.play('ratchet', { volume: 0.10, rate: 1.5, pan: game.pan(call.m.x, call.m.y, call.m.z) }); wait = 0; }
      }
      for (const i of right) { const m = game.place.bay.mirrors[i]; game.place.fx.sprite(m.x, m.y - 1.42 * m.size, m.z, 1.62 * m.size, game.place.look.gold, 0.55, RING); }
      if (!call) return; const { m, lamps } = call, k = (call.age += dt) / LENGTH; if (k >= 1) { stop(); return; }
      const go = k < 0.42 ? ease(k / 0.42) : 1 - ease((k - 0.42) / 0.58); m.sway = STEP * SWING * go * call.way; m.touch = Math.max(m.touch, 0.45 * Math.sin(Math.PI * k));
      const s = m.size, y = m.y - (m.kind === 'hub' ? 0.64 : 0.94) * s; arrows.visible = true; arrows.position.set(m.x, y, m.z); arrows.scale.set(s, s, s * call.way); arrows.rotation.y = -(0.55 * ease(k * 1.4) - 0.2) * call.way; arrows.updateMatrix(); arrows.matrixWorld.copy(arrows.matrix); arrows.material.uniforms.uCall.value = Math.sin(Math.PI * clamp(k * 1.05)) ** 0.7; game.place.fx.spot(m.x, m.z, 3.4 * s, 0.30 * Math.sin(Math.PI * k));
      // the flame that will not catch: two sparks, and a ring that runs outwards from the lamp
      for (const l of lamps) { const a = clamp((k - 0.30) / 0.7), f = Math.max(0, Math.sin(a * 9.4)) * (1 - a); l.call = f; game.place.fx.sprite(l.x, l.y - 1.35 * l.size, l.z, (0.7 + 1.9 * ease(a)) * l.size, game.place.look.gold, 0.75 * Math.sin(Math.PI * a), RING); game.place.fx.sprite(l.x, l.y, l.z, 1.5 * l.size, game.place.look.gold, 0.9 * f, FLARE, 0.03); game.place.fx.sprite(l.x, l.y - 0.05 * l.size, l.z, 0.5 * l.size, game.place.look.gold, 2.2 * f, MOTE); }
    },
  };
}
