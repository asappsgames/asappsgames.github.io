// Aiming and shooting: what fingers, mouse and keys do, how the scope behaves, where a bullet goes and what it meets.
// Angles: yaw to the right, pitch up, in radians, seen from EP, the eye behind the scope. S is the state of the run (see game.js).
import * as THREE from 'three';
import { RAD, TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { PIVOT, V_B } from './rifle.js';

const LEAD = 0.24;   // the lead ring uses a quarter of the honest flight time, and so does the bullet: the full lead would lie outside the glass
const TAP = 0.26;
const TURN = 0.0012;   // radians of the wide view for a pixel of the mouse
const GLASS = 0.95, THUMB = 1.30;   // pixels on the glass for a pixel of the mouse, of a finger
export const LOOK = { left: -1.15, right: 1.30, down: -0.62, up: 0.55 };

export function createGun(G) {
  const { S, core, FX, fx, rifle, play, R } = G, { cam, view } = core, V3 = new THREE.Vector3(), V4 = new THREE.Vector3();
  const EP = PIVOT.clone().add(new THREE.Vector3(0, G.scopeY, 0)), OCULAR = new THREE.Vector3(0, G.scopeY, 0.412);
  const dirOf = (y, p, out) => out.set(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  const yawOf = (v) => Math.atan2(v.x - EP.x, -(v.z - EP.z)), pitchOf = (v) => Math.atan2(v.y - EP.y, Math.hypot(v.x - EP.x, v.z - EP.z));
  // the bullet: how far it falls and drifts on the way
  const hand = G.hand;   // the numbers of the rifle in use, always the same object (gear.js)
  const dropAt = (d) => 4.9 * hand.drop * (d / V_B) ** 2, driftAt = (d, wind = S.wind) => hand.drift * wind * (d / V_B) ** 2;
  /** does the wind have to be read here? Where it does not, the scope takes care of it, as it does of the fall of the bullet everywhere: it lands where the middle of the cross points */
  const windy = () => G.level.windMarks ?? G.mission.windMarks;
  /** where the bullet lands, as an angle from the middle of the cross, for something at distance d */
  const landing = (d, wind = S.wind) => [windy() ? Math.atan2(driftAt(d, wind), d) : 0, 0];
  /** seconds of the world until a bullet fired now arrives */
  const airTime = (d) => {
    const flow = Math.max(0.05, S.flow);
    return d / V_B * LEAD * hand.drop * flow / Math.max(1, 0.75 / flow);
  };
  const errorTo = (t) => {
    const [y, p] = landing(t.dist);
    return [t.ay - S.ay - y, t.ap - S.ap - p];
  };

  /**
   * HONEST MARKS: the white ring is exactly as large as what counts. The dot in the ring is a hit, the dot beside it is none, whoever shoots and with whatever.
   * It lies close around the thing, a little wider where the mission is meant to be easy (help), a little closer in a hard shot, wider for a newcomer's first hits. The bullet of the day has its own measure (daily.js)
   */
  const ringK = () => G.level.exact ? 1.25 : 1.15 * (1 + (G.mission.help * (G.level.help ?? 1) - 1) * 0.35) * (1 + (hand.help - 1) * 0.25) * ease();
  /** half its angle. Never smaller than one can see: 0.045 of the glass */
  const ringOf = (t) => t.hidden ? t.r * 1.25 / t.dist : Math.max(t.r * ringK() / t.dist, 0.045 * Math.tan(S.zoom));
  /** a newcomer (first.js): a wider ring for his first shot, a little wider for the next two, and after a lost try all of them are a little wider. Never in hard shots, never for the bullet of the day */
  const novice = () => !!G.novice && !G.level.isHard && !G.level.exact;
  const ease = () => novice() ? (S.hits ? S.hits < 3 ? 1.12 : 1.05 : 1.2) * (1 + 0.12 * Math.min(G.fails || 0, 2)) : 1;

  // ================================================================ which target matters now
  /** t: { on, pos, vel, r, kind, rank, hidden, follow(T, out) }; adds dist, aim, ay, ap */
  let focus = null;
  function findTargets() {
    let best = null, score = 1e9;
    S.left = 0;
    for (const t of G.mission.targets) {
      if (!t.on) continue;
      t.dist = t.pos.distanceTo(EP);
      const T = airTime(t.dist);
      if (t.follow) t.follow(T, t.aim);
      else t.aim.copy(t.pos).addScaledVector(t.vel, T);
      t.ay = yawOf(t.aim);
      t.ap = pitchOf(t.aim);
      if (t.hidden) continue;
      clock(t);
      S.left++;
      const s = (t.rank || 0) * 10 + Math.hypot(t.ay - S.yaw, t.ap - S.pitch) * (t === focus ? 0.7 : 1);
      if (s < score) {
        score = s;
        best = t;
      }
    }
    if (S.sc > 0.4) {
      // while aiming, the one nearest to where the bullet lands wins
      let e0 = 9;
      for (const t of G.mission.targets) if (t.on && !t.hidden) {
        const [y, p] = errorTo(t), e = Math.hypot(y, p);
        if (e < e0 && e < S.zoom * 1.3) {
          e0 = e;
          best = t;
        }
      }
    }
    focus = S.focus = best;
  }
  /** how much the glass shows of a target when it opens. What moves gets more room: it shall not cross half the glass in less than a second */
  const zoomFor = (t) => Math.max(clamp(Math.atan((t.view || 14) / t.dist), 1.0 * RAD, 2.9 * RAD), Math.min((runs.get(t)?.v || 0) * 1.35, 3.8 * RAD)) * hand.field;
  /** how fast each target goes by, in radians for a second of the world */
  const runs = new WeakMap();
  function clock(t) {
    let r = runs.get(t);
    if (!r) runs.set(t, r = { y: t.ay, p: t.ap, w: S.w, v: 0, vy: 0, vp: 0 });
    const w = S.w - r.w;
    if (w < 0.05) return;
    if (w < 0.4) {
      r.v += (Math.min(0.2, Math.hypot(t.ay - r.y, t.ap - r.p) / w) - r.v) * 0.35;
      r.vy += ((t.ay - r.y) / w - r.vy) * 0.35;
      r.vp += ((t.ap - r.p) / w - r.vp) * 0.35;
    } else r.v = r.vy = r.vp = 0;      // it was away
    r.y = t.ay;
    r.p = t.ap;
    r.w = S.w;
  }
  /** how much the glass shows: set when it opens (S.base), then only the player changes it, with the wheel, two fingers, C, or Shift for a closer look */
  const zoomTo = (z) => clamp(z, 0.7 * RAD * Math.min(1, hand.field), 4.4 * RAD * Math.max(1, hand.field)), zoomGoal = () => zoomTo(S.base * S.userZoom) * (S.lean ? 0.78 : 1);

  // ================================================================ hands
  const inp = {
    hold: false, id: null, x: 0, y: 0, t0: 0, look: false, still: 0, cancel: false, fingers: new Map(), left: false, right: false,
    space: false, toggle: false, peek: 0, shift: false, keys: {}, vx: 0, vy: 0, turn: 0, mouse: G.touch ? false : true, locked: false, mx: null, my: null, ex: 0, ey: 0, et: 0,
    queue: 0, used: 0
  };
  const wants = () => inp.hold && !inp.look || inp.left || inp.right || inp.space || inp.toggle || inp.peek > 0 || S.auto && pilot.up;

  /**
   * The surprise under the finger, or in the middle of the view: whatever life.js keeps in life.finds, and what belongs in the album from its herds, if one can see it just now. y, p: where he pressed, k: radians for a pixel.
   * -> { ay, ap, R: half its size in radians, off: pixels from its middle, edge: pixels from its outline }
   */
  function surprise(y, p, k) {
    const life = G.place.life; let best = null;
    const ask = (x, h, z, half) => {
      V3.set(x, h, z);
      const d = V3.distanceTo(EP), ay = yawOf(V3), ap = pitchOf(V3), R = Math.atan(half / d), off = Math.hypot(ay - y, ap - p) / k, edge = Math.max(0, off - Math.min(R / k, 130));
      if (ap < LOOK.down || ap > LOOK.up || ay < LOOK.left || ay > LOOK.right) return;      // the rifle cannot be turned that far
      if (R / k < 2.5 || edge > 0 && off > 34 || best && best.edge + off * 0.1 <= edge + off * 0.1) return;
      // is there rock before it?
      for (let s = 50; s < Math.min(d - 30, 1300); s += 14) { const u = s / d; if (G.place.ground(EP.x + (x - EP.x) * u, EP.z + (z - EP.z) * u) > EP.y + (h - EP.y) * u + half + 2) return; }
      best = { ay, ap, R, off, edge };
    };
    for (const o of life?.finds || []) if (o.on && o.k !== 0 && (o.rise ?? o.k_ ?? 1) > 0.3 && (o.kind || o.r0)) ask(o.p.x, o.p.y + (o.mid || 0) * o.size, o.p.z, (o.r || 1) * o.size * 0.75);
    for (const H of life?.herds || []) if (H.id) for (const o of H.all) if (!(o.sunk > 0.5)) ask(o.x, o.y + (o.h || 0) + o.size * 0.5, o.z, o.size * 0.7);
    return best;
  }
  /** the finger says roughly where, the nearest target says exactly; a mouse opens the scope exactly where it looks. From here on nothing but the player turns it (dev/canyon-sniper/still-test.mjs) */
  function openScope(px, py) {
    if (S.sc > 0.05) return;
    S.follow = 0;
    if (inp.mouse) turn();      // what the mouse did before the click still belongs to the wide view
    let y = S.yaw, p = S.pitch, best = null, see = null, e0 = 0.20;
    circle.shift = 0;
    if (px != null) {
      const k = 2 * Math.tan(cam.fov * RAD / 2) / view.H;
      y = S.yaw + Math.atan((px - view.W / 2) * k);
      p = S.pitch - Math.atan((py - view.H / 2) * k);
    }
    for (const t of G.mission.targets) if (t.on && !t.hidden) {
      const e = Math.hypot(t.ay - y, t.ap - p);
      if (e < e0) {
        e0 = e;
        best = t;
      }
    }
    if (px != null) {
      // who sees a golden bell and presses on it means the bell
      const k = 2 * Math.tan(cam.fov * RAD / 2) / view.H;
      for (const t of G.mission.targets) if (t.kind === 'bell' && t.on && !behindRock(t)) {
        const e = Math.hypot(t.ay - y, t.ap - p);
        if (e < Math.min(e0, 34 * k)) {
          e0 = e;
          best = t;
        }
      }
      // the same for a surprise, a whale, a kite, the tin traveller: whoever presses on it wants to look at it. A machine that is clearly nearer to the finger still wins
      see = surprise(y, p, k);
      if (see && best) {
        const at = Math.hypot(best.ay - y, best.ap - p) / k, rim = Math.max(0, at - Math.min(best.r / best.dist / k, 30));
        if (rim < 20 && at < see.off || rim < see.edge * 0.6) see = null;
      }
      if (see) best = null;
      // a newcomer does not know yet that he should press on the thing itself: wherever his thumb lies, the glass opens at it
      if (!best && !see && novice() && focus?.on && Math.hypot(focus.ay - S.yaw, focus.ap - S.pitch) < 1.2) best = focus;
      const m = G.state.marker;
      // a press on the arrow at the edge means the target it points to
      if (m.on && m.off && focus?.on && !see && Math.hypot(px - m.x * view.W, py - m.y * view.H) < 90) best = focus;
      if (best) {
        // it opens beside the target, so that the last bit of aiming belongs to the player and leads towards the middle of the screen
        const z = zoomTo(zoomFor(best) * S.userZoom), [ly, lp] = landing(best.dist), near = novice() && !S.hits ? 0.4 : 1;
        y = best.ay - ly + (px < view.W / 2 ? -0.5 : 0.5) * z * near;
        p = best.ap - lp + (py < view.H * 0.5 ? 0.3 : -0.3) * z * near;
        // a strong wind must not push it out of the glass
        const far = Math.hypot(best.ay - y, best.ap - p) / (0.8 * z);
        if (far > 1) { y = best.ay - (best.ay - y) / far; p = best.ap - (best.ap - p) / far; }
      }
      if (see) { y = see.ay; p = see.ap; }
      // the glass moves out from under the finger
      const c = circle, near = Math.hypot(px - c.x0, py - c.y0);
      // upwards only: the distance stands below it
      if (near < c.r * 0.8 && view.tall) c.shift = clamp(py - c.r * 0.86, c.min, c.y0) - c.y0;
    }
    if (px == null) {
      // mouse and keys: the glass opens exactly where one looks, only how much it shows goes by what stands there
      const k = 2 * Math.tan(cam.fov * RAD / 2) / view.H;
      see = surprise(y, p, k);
      if (see && best && Math.hypot(best.ay - y, best.ap - p) / k < see.off) see = null;
      if (see) best = null;
    }
    S.base = best ? zoomFor(best) : see ? clamp(see.R * 1.7, 1.0 * RAD, 4.2 * RAD) * hand.field : 2.4 * RAD * hand.field;
    S.looks = !!see;      // it was opened to look at something: letting go without a target in the glass is no shot
    S.lean = false;
    S.zoom = zoomGoal();
    S.ay = clamp(y, LOOK.left, LOOK.right);
    S.ap = clamp(p, LOOK.down, LOOK.up);
    S.up = true;
    S.raised = S.t;
    inp.vx = inp.vy = 0;
  }
  const active = () => S.cam === 'eye' && S.play && !S.paused;
  const release = () => {
    inp.cancel = false;
    // a newcomer who has only rock in his glass and lets go did not mean to shoot
    if (novice() && S.hits < 3 && !(focus?.on && Math.hypot(...errorTo(focus)) < S.zoom * 1.1)) return;
    if (S.looks && !(focus?.on && Math.hypot(...errorTo(focus)) < S.zoom * 1.1)) return;
    if (S.sc > 0.88) trigger();
    // and one who only taps sees what would have happened: the rifle comes up, and he is told to hold
    else if (novice() && !S.hits) {
      inp.peek = 1.15;
      G.hint('hold');
    }
  };

  function pointer(e) {
    if (e.kind === 'mouse') {
      mouse(e);
      return;
    }
    inp.mouse = false;
    inp.used = S.t;
    if (e.type === 'down') {
      inp.fingers.set(e.id, { x: e.px, y: e.py });
      if (!active()) return;
      if (inp.hold) return;      // a second finger zooms
      inp.hold = true;
      inp.id = e.id;
      inp.x = e.px;
      inp.y = e.py;
      inp.t0 = S.t;
      inp.look = false;
      inp.travel = 0;
      inp.still = 0;
      inp.cancel = false;
      openScope(e.px, e.py);
    } else if (e.type === 'move') {
      const f = inp.fingers.get(e.id);
      if (!f) return;
      const dx = e.px - f.x, dy = e.py - f.y;
      f.x = e.px;
      f.y = e.py;
      if (!inp.hold || !active()) return;
      if (e.id !== inp.id) {
        // the second finger is a slider, wherever it lies: up for a closer look, down for more of the world
        zoomBy(Math.exp(dy / view.H * 3.2));
        return;
      }
      inp.travel += Math.hypot(dx, dy);
      inp.still = 0;
      // a quick swipe looks around instead
      if (!inp.look && S.sc < 0.4 && S.t - inp.t0 < 0.17 && inp.travel > 13) inp.look = true;
      inp.vx += dx;
      inp.vy += dy;
      const m = 16;
      inp.cancel = !inp.look && S.sc > 0.5 && (e.px < m || e.px > view.W - m || e.py < m || e.py > view.H - m);
    } else if (e.type === 'up') {
      inp.fingers.delete(e.id);
      if (e.id !== inp.id) return;
      if (e.cancel) inp.cancel = true;                    // the phone took the finger away (home swipe, a call): that is no shot
      const was = inp.hold && !inp.look && !inp.cancel;
      inp.hold = false;
      inp.id = null;
      if (was && active()) release();
      inp.cancel = inp.look = false;
    }
  }
  const zoomBy = (k) => {
    // never further than the glass can go: behind its end the wheel would turn for nothing, and as long again on the way back
    S.userZoom = clamp(zoomTo(S.base * clamp(S.userZoom * k, 0.45, 2.4)) / S.base, 0.45, 2.4);
    S.zoomed = true;
  };

  /**
   * A wheel turns in clicks, a trackpad sends a stream of small steps that goes on by itself when the fingers have long left it. So: a click of a wheel is always the same step,
   * a stream zooms by its way, at most by half in one go, and what only rolls out (it gets smaller and smaller) counts no more
   */
  const wh = { t: -9, from: 0, peak: 0, sum: 0, last: 0 };
  function wheel(dy, pinch) {
    const a = Math.abs(dy), tooth = a >= 100 || a > 3.9 && !Number.isInteger(a) && Math.abs(a / 4.000244140625 - Math.round(a / 4.000244140625)) < 1e-4;
    if (!dy) return;
    if (pinch) return zoomBy(Math.exp(clamp(dy, -30, 30) * 0.012));
    if (S.t - wh.t > 0.16 || tooth || Math.sign(dy) !== Math.sign(wh.last)) Object.assign(wh, { from: S.t, peak: 0, sum: 0 });
    const rolls = a < wh.peak * 0.7 && a <= Math.abs(wh.last) && S.t - wh.from > 0.10, k = tooth ? 0.13 : Math.min(a * 0.0042, 0.10, 0.42 - wh.sum);
    Object.assign(wh, { t: S.t, last: dy, peak: Math.max(wh.peak, a) });
    if (rolls || k <= 0) return;
    wh.sum += tooth ? 0 : k;
    zoomBy(Math.exp(Math.sign(dy) * k));
  }
  /** is an uncaught mouse at the edge of the picture? */
  const edge = (x, y, m) => {
    const ex = x < m ? -1 : x > view.W - 1 - m ? 1 : 0, ey = y < m ? -1 : y > view.H - 1 - m ? 1 : 0;
    if (ex !== inp.ex || ey !== inp.ey) inp.et = 0;
    inp.ex = ex;
    inp.ey = ey;
  };
  function mouse(e) {
    inp.mouse = true;
    if (e.type === 'down' || e.dx || e.dy) inp.keyed = false;
    if (e.type !== 'wheel') inp.locked = !!e.locked;
    if (e.type === 'look') {
      inp.vx += e.dx;
      inp.vy += e.dy;
      if (e.dx || e.dy) inp.used = S.t;
      inp.mx = null;
      return;
    }
    if (e.type === 'hover' || e.type === 'move') {
      if (inp.mx != null) {
        inp.vx += e.px - inp.mx;
        inp.vy += e.py - inp.my;
        inp.used = S.t;
      }
      inp.mx = e.px;
      inp.my = e.py;
      edge(e.px, e.py, 3);
      return;
    }
    if (e.type === 'leave') {
      if (inp.mx != null) edge(inp.mx, inp.my, 40);
      inp.mx = null;
      return;
    }
    if (e.type === 'wheel') {
      if (active()) wheel(e.dy, e.pinch);
      return;
    }
    if (e.type === 'down') {
      inp.used = S.t;
      inp.mx = e.px;
      inp.my = e.py;
      if (!active()) return;
      if (e.button === 2) button('right', true);
      else if (e.button === 0) {
        if (S.up && S.sc > 0.9) trigger();      // not before: the second half of a double click is no shot
        else {
          inp.left = true;
          inp.t0 = S.t;
          openScope();
        }
      }
    } else if (e.type === 'up') {
      if (e.button === 2) button('right', false);
      else if (e.button === 0 && inp.left) {
        inp.left = false;
        if (S.t - inp.t0 < TAP) inp.toggle = true;
        else if (active()) release();
      }
    }
  }
  /** right mouse button and space: hold for the scope, or tap to keep it up */
  function button(name, down) {
    if (down) {
      inp[name] = true;
      inp['t' + name] = S.t;
      inp['was' + name] = inp.toggle;
      if (active() && !inp.toggle) openScope();
      return;
    }
    if (!inp[name]) return;
    inp[name] = false;
    inp.toggle = S.t - inp['t' + name] < TAP ? !inp['was' + name] : false;
  }
  function key(name, down) {
    if (name === 'shift') inp.shift = down;
    else if (['left', 'right', 'up', 'down'].includes(name)) {
      inp.keys[name] = down;
      if (down) {
        inp.used = S.t;
        inp.keyed = true;
      }
    } else if (name === 'action') button('space', down);
    else if (!down || !active()) return;
    else if (name === 'enter') {
      if (S.up) {
        if (S.sc > 0.9) trigger();
      } else {
        inp.toggle = true;
        openScope();
      }
    } else if (name === 'reload') reload();
    else if (name === 'camera') zoomBy(S.userZoom < 0.62 ? 2.2 / S.userZoom : 0.66);
    else if (name === 'next') nextTarget();
  }
  /** Tab: turns to the next target, for playing with keys alone */
  function nextTarget() {
    const list = G.mission.targets.filter((t) => t.on && !t.hidden).sort((a, b) => a.ay - b.ay);
    if (!list.length) return;
    const from = S.sc > 0.5 ? S.ay : S.yaw, t = list.find((q) => q.ay > from + 0.02) || list[0];
    const [y, p] = landing(t.dist), z = S.sc > 0.5 ? S.zoom : zoomFor(t);
    // Arrow keys cannot follow what moves: Tab turns to where it will come by in a moment, there one waits for the ring and presses Enter
    const r = runs.get(t), ahead = S.sc > 0.5 ? 0.95 : 1.9;
    S.turnTo = r?.v > 0.012 ? { y: t.ay - y + clamp(r.vy * ahead, -0.2, 0.2), p: t.ap - p + clamp(r.vp * ahead, -0.2, 0.2), t: 0 } : { y: t.ay - y + z * 0.45, p: t.ap - p - z * 0.3, t: 0 };
  }

  // ================================================================ pulling the trigger
  const shot = { on: false, s: 0, t: 0, dir: new THREE.Vector3(), dist: 0, target: null, blocked: false, end: new THREE.Vector3(), cold: 9 };
  const trigger = () => {
    if (S.cam === 'flight') return;      // a tap that leaves the bullet camera is no shot
    inp.queue = 0.3;
  };
  function reload() {
    if (S.reload < 0 && S.bullets < hand.clip && S.ready <= 0 && S.stock !== 0) {
      S.reload = 0;
      play('bolt', { volume: 0.5, rate: 0.8 });
      play('bolt', { volume: 0.5, rate: 0.92, delay: 1.15 });
    }
  }
  /** the rifle works after a shot: each in its own voice */
  const say_ = () => { const [name, volume, rate, delay] = rifle.voice; play(G.ctx.sound.info?.[name] || name === 'bolt' ? name : 'bolt', { volume, rate, delay }); };
  function fire() {
    S.ready = hand.bolt;
    S.bullets--;
    if (S.stock != null) S.stock--;
    S.shots++;
    S.follow = 1.1;
    rifle.fired();
    G.kick(5.2 * hand.kick, (R() - 0.5) * 3 * hand.kick);
    Object.assign(blow, { t: 0, k: hand.kick * (G.reduced ? 0.2 : 1), side: R() < 0.5 ? -1 : 1 });
    play('shot', { volume: 0.95, rate: 0.98 + R() * 0.05 });
    let hit = null, best = 1, hole = [0, 0];
    for (const t of G.mission.targets) {
      if (!t.on || behindRock(t)) continue;
      const [y, p] = errorTo(t), reach = ringOf(t), e = Math.hypot(y, p) / reach;
      if (e < best) {
        best = e;
        hit = t;
        hole = [+(-y / reach).toFixed(3), +(p / reach).toFixed(3)];
      }
    }
    const dir = shot.dir, side = (d) => V4.set(-d.z, 0, d.x).normalize();
    if (hit) {
      const d = hit.dist;
      shot.end.copy(hit.aim);
      dir.copy(hit.aim).sub(EP);
      dir.addScaledVector(side(dir), -driftAt(d));
      dir.y += dropAt(d);
      dir.normalize();
      shot.dist = d;
      shot.close = best;
      shot.hole = hole;
    } else {
      // the scope has raised the barrel for what stands in the glass, or for the rock behind the cross; from there on the bullet flies as it must
      dirOf(S.ay, S.ap, dir);
      const [ly] = landing(1000), end = shot.end, clear = (s) => end.y < G.place.ground(end.x, end.z) || s > 2600;
      let s = 80;
      if (focus?.on && Math.hypot(...errorTo(focus)) < S.zoom) s = focus.dist;
      else for (; ; s += 6) if (end.copy(EP).addScaledVector(dir, s), clear(s)) break;
      end.copy(EP).addScaledVector(dir, s);
      dir.copy(end).sub(EP);
      dir.addScaledVector(side(dir), ly ? 0 : -driftAt(s));
      dir.y += dropAt(s);
      dir.normalize();
      side(dir);
      for (s = 80; ; s += 6) {
        end.copy(EP).addScaledVector(dir, s).addScaledVector(V4, driftAt(s));
        end.y -= dropAt(s);
        if (clear(s)) break;
      }
      shot.dist = s;
    }
    shot.on = true;
    shot.s = 26;
    shot.t = 0;
    shot.target = hit;
    shot.cold = 0;
    shot.blocked = !!hit?.guard?.(airTime(hit.dist));
    // who shoots a breath too early or too late still gets through: 0.03 seconds of the world, less than one sees. A heavy bullet breaks through more of the edge (hand.edge)
    if (shot.blocked) { const T = airTime(hit.dist), e = 0.03 + (hand.edge || 0); shot.blocked = !!(hit.guard(T + e) && hit.guard(Math.max(0, T - e))); }
    const u = rifle.trailMat.uniforms;
    u.uFrom.value.copy(EP);
    u.uDir.value.copy(dir);
    u.uGo.value.set(26, S.wind, 0, 1);
    G.emit('shot', { left: S.bullets });
    // astray: a mission may want to follow a shot that meets nothing
    const lost = !hit && G.mission.astray?.(shot);
    // whatever else has the dot in its ring just now, and nothing before it, is hit by the same bullet
    shot.also = hit && !shot.blocked && !hit.ghost ? G.mission.targets.find((t) => t !== hit && t.on && !t.ghost && t.kind !== 'armour' && !(t.hidden && !t.bell) && !t.guard?.(airTime(t.dist)) && Math.hypot(...errorTo(t)) < ringOf(t) && !behindRock(t)) || null : null;
    const ride = lost ? lost.ride : hit && !shot.blocked && !hit.ghost && G.flight.worth(hit, shot.also);
    // a shot in style (game.js): it is decided now, and said when it has hit
    const plain = G.level.isRange || G.level.isWatch || G.level.id === 'daily' || !hit || shot.blocked || hit.bell || hit.ghost;
    shot.styles = plain ? [] : [G.flight.gapOf(hit) < 1 && 'gap', hit.dist > Math.max(650, (G.level.distance || 1e9) * 0.88, S.longest) && 'far', S.t - (S.raised ?? -9) < 1.25 && !S.auto && 'snap', S.stock === 0 && 'lastBullet'].filter(Boolean);
    if (ride) {
      shot.on = false;
      G.flight.start(hit || lost.target, ride, best, hole, shot.also);
    } else say_();
  }
  /** is there rock between the eye and the target? The height grid is coarse, so only a clear hill counts */
  function behindRock(t) {
    for (let s = 60; s < t.dist - 40; s += 14) {
      const k = s / t.dist, x = EP.x + (t.aim.x - EP.x) * k, z = EP.z + (t.aim.z - EP.z) * k, y = EP.y + (t.aim.y - EP.y) * k;
      if (G.place.ground(x, z) > y + 9) return true;
    }
    return false;
  }
  function arrive() {
    const t = shot.target, d = shot.dist, p = shot.end;
    shot.on = false;
    if (t?.ghost) {
      // a picture made of air: the bullet flies through it
      S.misses++;
      G.mission.ghosted?.(t, p);
      G.emit('miss', {});
      return;
    }
    if (t && shot.blocked) {
      S.misses++;
      S.stop = 0.03;
      G.mission.blocked?.(t, shot.dir, p);
      for (let i = 0; i < 26; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 40, R() * 22, (R() - 0.2) * 34, 0.4 + R() * 0.6, 0.07);
      play('clang', { volume: 0.7, rate: 1.3 });
      G.emit('miss', { blocked: true });
      return;
    }
    if (t) {
      S.hitT = 0;
      S.misses = 0;
      S.stop = heavy(t) ? 0.09 : 0.055;
      G.kick(1.2, 0);
      jolt(heavy(t) ? 1.4 : 1);
      G.score(t, d, shot.close, shot.hole);
      G.mission.hit(t, shot.dir, d);
      if (!G.level.isRange && !t.bell && !/gift|lever|points|ding/.test(t.kind)) G.deaths.skirt(p, heavy(t) ? 15 : 12);
      stylish();
      second(shot.also, shot.dir, d);
      play(t.sound || 'clang', { volume: 0.55, rate: t.rate || 1.1 });
      return;
    }
    S.misses++;
    G.emit('miss', {});
    if (d > 2500) return;
    if (G.place.splash) {
      G.place.splash(p);
      return;
    }
    fx.dust(p.x, p.y, p.z, 8, 1.7, 1.6);
    for (let i = 0; i < 12; i++) fx.spark(p.x, p.y + 0.5, p.z, (R() - 0.5) * 16, 5 + R() * 12, (R() - 0.5) * 16, 0.4 + R() * 0.5, 0.05);
    for (let i = 0; i < 4; i++) fx.scrap(4, p.x, p.y + 1, p.z, (R() - 0.5) * 9, 6 + R() * 9, 4 + R() * 6, 0.3 + R() * 0.5, 6);
  }
  const WORTH = { gap: 40, far: 30, snap: 20, lastBullet: 60 };
  const stylish = () => { for (const k of shot.styles || []) G.style(k, WORTH[k]); shot.styles = []; };
  /** the same bullet goes on to another one: a moment later, as far as that one stands behind the first */
  function second(t, dir, d0) {
    if (!t) return;
    const way = dir.clone(), d = t.dist;
    G.deaths.after(Math.max(0.02, (d - d0) / V_B * LEAD), () => {
      if (!t.on || !S.play) return;
      G.score(t, d, 0.5, [0, 0]);
      G.mission.hit(t, way, d);
      play(t.sound || 'clang', { volume: 0.45, rate: (t.rate || 1.1) * 1.2 });
      G.style('two', 100);
    });
  }
  function shotStep(dt) {
    const g = rifle.trailMat.uniforms.uGo.value;
    if (shot.on && S.cam === 'eye') {
      const q = dt * Math.max(1, 0.75 / Math.max(S.ts, 0.01));
      shot.t += q / LEAD;
      shot.s += V_B / LEAD / hand.drop * q;
      const s = Math.min(shot.s, shot.dist), at = rifle.glowMat.uniforms;
      g.x = s;
      g.z = shot.t;
      at.uAt.value.copy(EP).addScaledVector(shot.dir, s).addScaledVector(V3.set(-shot.dir.z, 0, shot.dir.x).normalize(), driftAt(s));
      at.uAt.value.y -= dropAt(s);
      at.uK.value.set(6, 3.4, 1.4, 0.28);
      if (shot.s >= shot.dist) arrive();
    } else {
      shot.cold += dt;
      g.z += dt * 1.6;
    }
    if (S.cam === 'eye') rifle.glow.visible = shot.on && S.sc > 0.5;
    rifle.trail.visible = S.cam === 'eye' && g.x > 30 && shot.cold < 2.5;
  }

  // ================================================================ a good player, for tests, trailers and posters
  const pilot = { t: 0, st: 'rest', wait: 1.2, up: false };
  function pilotStep(dt) {
    if (!S.auto) {
      pilot.up = false;
      return;
    }
    pilot.t += dt;
    const t = G.mission.pick?.() || focus;
    if (S.cam !== 'eye' || !S.play) {
      pilot.st = 'rest';
      pilot.up = false;
      pilot.t = 0;
      pilot.wait = 0.8;
      return;
    }
    if (pilot.st === 'rest') {
      if (pilot.t < pilot.wait || !t?.on || S.sc > 0 || shot.on || S.reload >= 0 || G.mission.ready?.(t) === false) return;
      pilot.st = 'aim';
      pilot.last = null;
      pilot.t = 0;
      pilot.up = true;
      pilot.target = t;
      const a = R() * TAU, z = zoomFor(t), [y, p] = landing(t.dist);
      S.ay = t.ay - y + Math.cos(a) * z * 0.7;
      S.ap = t.ap - p + Math.sin(a) * z * 0.6;
      S.base = z;
      S.zoom = zoomGoal();
      S.up = true;
      circle.shift = 0;
    } else if (pilot.st === 'aim') {
      const q = pilot.target;
      if (!q.on || G.mission.hide?.()) {
        pilot.up = false;
        pilot.st = 'rest';
        pilot.t = 0;
        pilot.wait = 0.5;
        return;
      }
      if (pilot.last === q) {
        // the glass goes along with it, as it does for a player
        S.ay += q.ay - pilot.ay;
        S.ap += q.ap - pilot.ap;
      }
      pilot.last = q;
      pilot.ay = q.ay;
      pilot.ap = q.ap;
      const [ey, ep] = errorTo(q), hold = q.slow || 1.15, k = 1 - Math.exp(-dt * lerp(0.4, 8, sstep(0.25, hold, pilot.t)));
      S.ay += ey * k;
      S.ap += ep * k;
      if (pilot.t > hold + 0.15 && Math.hypot(ey, ep) < q.r / q.dist * 0.45 && S.sc > 0.95 && S.ready <= 0 && !q.guard?.(airTime(q.dist)) && !q.wait?.(airTime(q.dist))) {
        trigger();
        pilot.st = 'watch';
        pilot.t = 0;
      }
    } else if (pilot.t > 1.05 && !shot.on) {
      pilot.up = false;
      pilot.st = 'rest';
      pilot.t = 0;
      pilot.wait = G.mission.pause ?? 0.9;
    }
  }

  // ================================================================ one step of aiming
  function step(dt) {
    findTargets();
    pilotStep(dt);
    const t = focus;
    S.ready = Math.max(0, S.ready - dt);
    S.follow = Math.max(0, S.follow - dt);
    S.hitT += dt;
    if (S.reload >= 0) {
      S.reload += dt / hand.reload;
      if (S.reload >= 1) {
        S.reload = -1;
        S.bullets = Math.min(hand.clip, S.stock ?? hand.clip);
      }
    } else if (S.bullets <= 0 && S.ready <= 0 && !shot.on && S.stock !== 0) reload();
    if (inp.peek > 0) inp.peek -= dt;
    if (inp.queue > 0) {
      inp.queue -= dt;
      if (S.sc > 0.88 && S.ready <= 0 && S.reload < 0 && S.bullets > 0 && active()) {
        inp.queue = 0;
        fire();
      }
    }
    if (inp.hold && inp.look && (inp.still += dt) > 0.32 && active()) {
      inp.look = false;
      openScope(inp.fingers.get(inp.id)?.x, inp.fingers.get(inp.id)?.y);
    }
    const want = S.play && (wants() || S.follow > 0 || shot.on) ? 1 : 0, was = S.sc;
    // it comes up without a new press: a button still held after a film, or pressed again while it went down
    if (want && !S.up && !S.auto) {
      if (was > 0.05) S.up = true;
      else openScope();
    }
    if (!want) S.up = false;
    // With a mouse and with keys it stays up, after a hit and after a miss, until the player lowers it. When nothing is left in it, a tip says how
    S.lost = S.up && inp.mouse && !S.auto && S.sc > 0.9 && !(t && Math.hypot(...errorTo(t)) < S.zoom * 1.5) ? (S.lost || 0) + dt : 0;
    if (S.lost > (S.hitT < 5 ? 1.2 : 3)) G.hint(inp.toggle ? 'lower' : 'letgo');
    else if (!S.up) { G.hintDone('lower'); G.hintDone('letgo'); }
    S.sc = clamp(S.sc + (want ? dt / hand.raise : -dt / 0.30), 0, 1);
    if (want && was === 0) {
      play('scope', { volume: 0.5 });
      play('breath', { volume: 0.15, delay: 0.15 });
    }
    S.zoomIn = damp(S.zoomIn, S.sc > 0.5 ? 0 : 1, S.sc > 0.5 ? 9 : 20, dt);
    if (S.sc > 0.5 && S.zoomIn < 0.002) S.zoomIn = 0;
    S.cancel = damp(S.cancel, inp.cancel ? 1 : 0, 14, dt);
    // The breath is held by itself as soon as the glass is up, with every way of playing, and the world runs slower meanwhile (game.js). After a shot one breathes in quickly; when it is used up, one breathes first and then holds it again
    const firing = shot.on || S.follow > 0;
    if (S.breath < 0.02) S.gasp = true;
    else if (S.breath > 0.95) S.gasp = false;
    const hold = S.sc > 0.7 && !S.gasp && !firing;
    if (hold) S.breath = Math.max(0, S.breath - dt * hand.sway / (4.2 * (hand.breath ?? 1)));
    else S.breath = Math.min(1, S.breath + dt / (firing ? 1.0 : 2.0));
    S.hush = damp(S.hush, hold ? 1 : 0, 6, dt);
    S.lean = inp.shift && S.sc > 0.7;      // Shift: a closer look for as long as it is held
    // the distance: to the target when it is in the glass, else to the rock in the middle of it
    const away = !t || (S.sc > 0.5 && Math.hypot(...errorTo(t)) > S.zoom * 1.3), reach = away ? rock() : t.dist;
    S.open = away && !!rock.open;
    if (!t || S.hitT > 0.9) S.rangeS = damp(S.rangeS, reach, 7, dt);
    const goal = zoomGoal();
    S.zoom = Math.abs(S.zoom - goal) < goal * 1e-3 ? goal : damp(S.zoom, goal, 11, dt);
    keysStep(dt);
    if (S.turnTo) {
      const q = S.turnTo, k = 1 - Math.exp(-dt * 11);
      q.t += dt;
      if (S.sc > 0.5) {
        S.ay += (q.y - S.ay) * k;
        S.ap += (q.p - S.ap) * k;
      } else {
        S.yaw += (q.y - S.yaw) * k;
        S.pitch += (q.p - S.pitch) * k;
      }
      if (q.t > 0.5) S.turnTo = null;
    }
    if (!active() && !S.auto) inp.vx = inp.vy = 0;      // in a film or a ride the hand moves nothing that would jump afterwards
    if (S.up) scoped(t);
    else unscoped(dt);
    inp.vx = inp.vy = 0;
    blow.t += dt; blow.hit += dt;
    S.rec = pulse(blow.t, 0.035, 0.24) * blow.k * 0.145;
    S.kickV += (-S.kick * 190 - S.kickV * 17) * dt;
    S.kick += S.kickV * dt;
    S.rollV += (-S.roll * 150 - S.rollV * 13) * dt;
    S.roll += S.rollV * dt;
  }
  function keysStep(dt) {
    // arrows: slow at first, quicker while they are held
    const K = inp.keys, x = (K.right ? 1 : 0) - (K.left ? 1 : 0), y = (K.down ? 1 : 0) - (K.up ? 1 : 0);
    if (!x && !y) {
      inp.turn = 0;
      return;
    }
    inp.turn = Math.min(1, inp.turn + dt * 1.1);
    const v = (S.up ? lerp(90, 420, inp.turn * inp.turn) : lerp(90, 900, inp.turn * inp.turn) * 0.0021 / TURN) * dt;
    inp.vx += x * v;
    inp.vy += y * v;
    inp.used = S.t;
  }
  /** pixels on the glass for one pixel of the hand */
  const pace = () => (inp.mouse ? GLASS : THUMB) * S.aimK;
  /** THE RULE: while the glass is up its direction changes here and only here, by what the hand did (and by Tab). Nothing follows, nothing draws, nothing sways */
  function scoped(t) {
    let k = Math.tan(S.zoom) / circle.r * pace();
    // close to the target a finger works a little finer. A mouse never: its way is the angle, always
    if (!inp.mouse && t && (inp.vx || inp.vy)) k *= lerp(0.55, 1, sstep(0.10, 0.80, Math.hypot(...errorTo(t)) / S.zoom));
    S.ay = clamp(S.ay + inp.vx * k, LOOK.left, LOOK.right);
    S.ap = clamp(S.ap - inp.vy * k, LOOK.down, LOOK.up);
    S.lookV = S.lookPV = 0;
    if (!inp.mouse && S.sc < 0.45) return;      // under a finger it opens beside the target: the wide view does not jump there before the glass covers it
    S.yaw = S.ay;
    S.pitch = S.ap - (inp.mouse ? 0 : 0.015);
  }
  /** the hand turns the wide view */
  function turn() {
    if (!inp.vx && !inp.vy) return;
    if (inp.mouse || inp.look) {
      const k = inp.mouse ? TURN * S.aimK : 2 * Math.tan(cam.fov * RAD / 2) / view.H * 1.5;
      S.yaw = clamp(S.yaw + inp.vx * k, LOOK.left, LOOK.right);
      S.pitch = clamp(S.pitch - inp.vy * k, LOOK.down, LOOK.up);
      S.lookV = S.lookPV = 0;
    }
    inp.vx = inp.vy = 0;
  }
  function unscoped(dt) {
    // With a mouse the view stays where it is put. Only when something new begins, the rifle is down and the hand has rested for a second, it turns there once
    const stage = G.mission.stage, now = inp.vx || inp.vy;
    if (stage !== news.stage) Object.assign(news, { on: news.stage != null && inp.mouse, stage, t: 0 });
    if (now && news.t > 0 || S.sc > 0) news.on = false;
    const show = news.on && !S.auto && S.t - inp.used > 1 && active();
    const free = inp.mouse && !show || inp.look || S.t - inp.used < 2.2 && inp.travel > 13 && !inp.mouse;
    turn();
    // a mouse that is not caught ends at the edge of the window: there the view goes on turning, for a while
    if (inp.mouse && !inp.locked && (inp.ex || inp.ey) && S.sc === 0 && active() && (inp.et += dt) < 2.5) {
      const v = 0.95 * S.aimK * sstep(0, 0.25, inp.et) * dt;
      S.yaw = clamp(S.yaw + inp.ex * v, LOOK.left, LOOK.right);
      S.pitch = clamp(S.pitch - inp.ey * v * 0.6, LOOK.down, LOOK.up);
    }
    if (S.sc > 0) {      // the glass goes down: what is still seen in it is what the wide view looks at
      S.ay = S.yaw;
      S.ap = S.pitch + (inp.mouse ? 0 : 0.015);
    }
    if (free && !S.auto || S.sc > 0.3) return;
    // nobody turns it: the view drifts to where something happens
    const f = G.mission.frame(), w = 1.9;
    S.lookV = clamp(S.lookV + ((f.y - S.yaw) * w * w - 2 * w * S.lookV) * dt, -0.62, 0.62);
    S.yaw += S.lookV * dt;
    S.lookPV += ((f.p - S.pitch) * w * w - 2 * w * S.lookPV) * dt;
    S.pitch += S.lookPV * dt;
    if (show && ((news.t += dt) > 3.5 || Math.hypot(f.y - S.yaw, f.p - S.pitch) < 0.02 && news.t > 0.5)) news.on = false;
  }
  const news = { on: false, stage: null, t: 0 };
  /** distance to the rock in the middle of the glass, measured a few times a second */
  const rock = () => {
    if (S.t - (rock.t || -9) < 0.12) return rock.d;
    rock.t = S.t;
    dirOf(S.ay, S.ap, V3);
    let s = 60;
    for (; s < 1800; s += 14) if (EP.y + V3.y * s < G.place.ground(EP.x + V3.x * s, EP.z + V3.z * s)) break;
    rock.open = s >= 1800;
    return rock.d = s;
  };

  // ================================================================ the blow
  /** the own shot (t, how hard, which way it rolls) and what is felt of a hit far away (hit, hard, x, y). Both are over after a fixed time, to the last bit: nothing remains that could turn the aim */
  const blow = { t: 9, k: 1, side: 1, hit: 9, hard: 1, x: 0, y: 0 };
  /** 0 to 1 within `up` seconds and back within `back`, once a little too far, then exactly 0 */
  const pulse = (t, up, back) => { if (t < up) return Math.sin(t / up * Math.PI / 2); const u = (t - up) / back; return u >= 1 ? 0 : (1 - u) ** 2 * Math.cos(u * Math.PI * 1.3); };
  /** something has been hit: rim, light and what lies around the glass jerk, the picture and the cross do not (the owner's word) */
  const jolt = (hard) => { const a = R() * TAU; Object.assign(blow, { hit: 0, hard: hard * (G.reduced ? 0.25 : 1), x: Math.cos(a), y: Math.sin(a) }); };
  const heavy = (t) => t.r >= 4.5 || (t.worth || 0) >= 170;
  function rimJumps(on, r, W, H, DPR) {
    const u = FX.uRim.value, s = on ? pulse(blow.t, 0.03, 0.24) * blow.k : 0, h = on ? pulse(blow.hit, 0.02, 0.16) * blow.hard : 0, x = h * blow.x * r * 0.030, y = (h * blow.y * 0.030 - s * 0.080) * r, z = 1 + 0.06 * s + 0.010 * Math.max(0, h);
    u.set(x * DPR, y * DPR, z, s * blow.side * 0.8 * RAD + h * blow.x * 0.35 * RAD);
    FX.uSoftOff.value.x -= x / W; FX.uSoftOff.value.y -= y / H; FX.uSoftOff.value.z /= z;
    FX.uBlow.value.set(on ? 0.22 * Math.max(0, 1 - blow.t / 0.05) * blow.k : 0, blow.t, on ? 0.15 * Math.min(1, blow.k) * sstep(0.02, 0.10, blow.t) * sstep(1.1, 0.3, blow.t) : 0);
  }

  // ================================================================ where the eye is
  let baseFov = 60, eye = new THREE.Vector3();
  const circle = { x: 0, y: 0, r: 100, x0: 0, y0: 0, min: 0, shift: 0 };
  function layout() {
    // both pictures are composed on purpose: a phone looks over the rifle, a wide screen has it low on the right, clear of the bridge
    const { W, H, safe } = view, a = W / H;
    view.tall = a < 0.8;
    baseFov = view.tall ? 60 : lerp(56, 47, sstep(0.8, 1.6, a));
    if (view.tall) eye.set(-0.105, 0.285, 0.63);
    else eye.set(lerp(-0.16, -0.315, sstep(0.8, 1.6, a)), 0.335, 0.70);
    const fw = W - safe.left - safe.right, fh = H - safe.top - safe.bottom;
    circle.r = view.tall ? Math.min(fw * 0.465, fh * 0.36) : Math.min(fh * 0.365, W * 0.235);                                        // the distance stands beside it
    circle.x0 = safe.left + fw / 2;
    circle.y0 = view.tall ? Math.max(H * 0.44, safe.top + circle.r * 1.18) : H * 0.5;
    circle.min = Math.min(circle.y0, safe.top + circle.r * 1.14);
  }
  function eyeCam() {
    const u = S.sc, a = sstep(0, 0.5, u), T = S.t, calm = G.reduced ? 0.3 : 1, off = 3.2 * RAD * (1 - a),
      swy = (Math.sin(T * 0.83) * 0.55 + Math.sin(T * 1.9 + 1) * 0.25) * calm,
      swp = (Math.sin(T * 0.67 + 2) * 0.6 + Math.sin(T * 1.7) * 0.2) * calm;
    circle.x = circle.x0;
    circle.y = circle.y0 + circle.shift;
    if (u <= 0.5) { wideEye(a, off, swy, swp); rimJumps(false, 1, 1, 1, 1); }
    else glassEye(sstep(0.5, 1, u), T, swy, swp);
    FX.uHit.value.x = u > 0.5 ? sstep(0.55, 0.12, S.hitT) : 0;
    FX.uHit.value.y = sstep(0, 0.12, S.hitT);
    fx.view.glass = u > 0.5 ? 1 : 0;
  }
  function wideEye(a, off, swy, swp) {
    // over the rifle; while the scope comes up the eye moves into it
    const br = 0.0016 * (1 - a), y = S.yaw + swy * br * 1.4, p = S.pitch + swp * br * 1.6, pt = p + off, rig = rifle.rig;
    rig.rotation.set(p + off + S.kick * 0.013, -y, S.roll * 0.004);
    V3.copy(eye).lerp(OCULAR, a);
    V4.set(V3.x, V3.y * Math.cos(pt) - V3.z * Math.sin(pt) * a, V3.z * Math.cos(pt * a) + V3.y * Math.sin(pt) * a);
    if (a < 1) V4.y = lerp(V3.y, V3.y * Math.cos(pt) - V3.z * Math.sin(pt), a);
    cam.position.copy(V4).applyAxisAngle(YUP, -y).add(PIVOT);
    cam.rotation.set(p + off * a + S.kick * 0.006, -y, S.roll * 0.003, 'YXZ');
    cam.fov = lerp(baseFov, baseFov * 0.92, a);
    cam.near = 2;
    cam.shift.x = cam.shift.y = 0;
    FX.uSc.value.x = 0;
    FX.uStreak.value.set(0.5, 0.5, a * a * 0.05, 0.16 * (1 - a * 0.5));
    FX.uAim.value = inp.mouse && S.play && !S.auto && S.cam === 'eye' ? 1 - a : 0;
  }
  function glassEye(b, T, swy, swp) {
    // through the glass. The breath and the heart move the shadow at its rim, never the picture in it
    const lean = (0.030 + 0.030 * (1 - S.hush)) * (S.breath < 0.03 ? 1.7 : 1) * hand.sway, heart = (G.mission.pulse?.(T) || 0) * 0.030;
    const zoom = S.zoom * (1 + 1.9 * S.zoomIn), { W, H, DPR } = view,
      r0 = 0.0222 / (OCULAR.z - 0.32) / Math.tan(baseFov * 0.92 * RAD / 2) * H / 2, r = lerp(r0, circle.r, b), cx = lerp(W / 2, circle.x, b),
      cy = lerp(H / 2, circle.y, b);
    cam.position.copy(EP);
    cam.rotation.set(S.ap + S.rec * zoom * 0.9, -S.ay, 0, 'YXZ');      // only the own shot throws it up, and it comes back to exactly where it was
    cam.fov = 2 * Math.atan(Math.tan(zoom) * (H / 2) / r) / RAD;
    cam.near = 12;
    cam.shift.x = (cx / W - 0.5) * 2;
    cam.shift.y = (cy / H - 0.5) * 2;
    FX.uSc.value.set(1, cx * DPR, (H - cy) * DPR, r * DPR);
    FX.uStreak.value.z = 0;
    FX.uDim.value = b;
    FX.uCancel.value = S.cancel;
    // marks on the glass, all of them true: where the bullet lands (the middle), what the wind does to it, where the target will be
    const tz = Math.tan(zoom), n = (y, p) => [Math.tan(y) / tz, Math.tan(p) / tz], wind = windy();
    FX.uDot.value.set(0, 0, 0.0125, sstep(0.6, 1, b) * (wind && novice() ? 0.4 : 1));      // a newcomer looks for the brightest mark: with wind that is the one on the scale
    const one = Math.tan(Math.atan2(driftAt(S.rangeS, 1), S.rangeS)) / tz;
    FX.uTick.value.set(Math.max(one, 0.004), 0, wind ? sstep(0.6, 1, b) * sstep(0.012, 0.022, one) : 0, wind > 0.5 ? S.wind : 99);
    FX.uMkA.value = 0;
    FX.uEye.value.set(swy * lean + S.roll * 0.012, swp * lean + heart - S.kick * 0.06 + (1 - b) * 0.10);
    FX.uSoftOff.value.set(-swy * 0.004, S.kick * 0.01 + swp * 0.004, 0.94 - 0.05 * b);
    rimJumps(true, r, W, H, DPR);
    const t = focus, L = FX.uLead.value;
    if (t && b > 0.2) {
      const l = n(t.ay - S.ay, t.ap - S.ap), q = Math.hypot(l[0], l[1]);
      L.set(l[0], l[1], ringOf(t) / tz, sstep(1.0, 0.86, q) * sstep(0.2, 0.8, b) * (t.ring ?? 0.9) * Math.min(1.6, hand.help));
      FX.uTo.value.set(l[0] / (q || 1), l[1] / (q || 1), sstep(0.88, 1.05, q) * sstep(0.4, 1, b));
    } else {
      L.w = 0;
      FX.uTo.value.z = 0;
    }
    FX.uBreath.value = S.sc > 0.9 ? S.breath : 0;
    FX.uShim.value = G.reduced ? 0 : 0.0011 * (G.place.heat ?? 1) * sstep(300, 1200, S.rangeS);      // the air trembles over hot stone, not over ice, sea or clouds
  }

  /** the bullet camera: what stood in front of the eye before a ride comes back exactly as it was, if nobody let it go meanwhile. Under a finger the shot has lowered it */
  let kept = null;
  const keep = () => {
    kept = inp.mouse && !S.auto && S.up && wants() ? { ay: S.ay, ap: S.ap, zoom: S.zoom, base: S.base } : null;
  };
  const back = () => {
    const k = kept;
    kept = null;
    if (!k || !wants()) return false;
    Object.assign(S, k, { up: true, sc: 1, zoomIn: 0, yaw: k.ay, pitch: k.ap, follow: 0, rec: 0, recV: 0 });
    return true;
  };
  S.aimK ??= 1;
  return { EP, inp, shot, second, stylish, circle, feel: jolt, pace, windy, ringOf, keep, back, turn: TURN, pointer, key, step, shotStep, eyeCam, layout, dirOf, yawOf, pitchOf, landing, errorTo, zoomFor, driftAt, dropAt, airTime, openScope, behindRock, get focus() {
    return focus;
  },
  get fov() {
    return baseFov;
  },
  /** half angle of the glass, 0 in the wide view */
  glass: () => S.cam === 'eye' && S.sc > 0.5 ? Math.atan(FX.uSc.value.w / view.DPR * Math.tan(cam.fov * RAD / 2) / (view.H / 2)) : 0, reset() {
    Object.assign(S, {
      sc: 0, up: false, lean: false, gasp: false, zoomIn: 1, zoom: 2.4 * RAD, base: 2.4 * RAD, userZoom: 1, rec: 0, recV: 0, breath: 1, hush: 0, follow: 0, ready: 0, reload: -1, bullets: Math.min(hand.clip, S.stock ?? hand.clip), bulletsMax: hand.clip,
      kick: 0, kickV: 0, roll: 0, rollV: 0, hitT: 9, misses: 0, stop: 0, lookV: 0, lookPV: 0, cancel: 0, turnTo: null
    });
    shot.on = false;
    shot.cold = 9;
    blow.t = blow.hit = 9;
    focus = null;
    rock.t = -9;
    news.stage = null;
    news.on = false;
    Object.assign(inp, { queue: 0, hold: false, id: null, look: false, left: false, right: false, space: false, toggle: false, peek: 0, cancel: false, vx: 0, vy: 0, travel: 0, ex: 0, ey: 0 });
    inp.fingers.clear();
    pilot.st = 'rest';
    pilot.t = 0;
    pilot.up = false;
    pilot.wait = 1.2;
    rifle.reset();
  },
  /** hands off: what was held is forgotten (pause, film) */
  drop() {
    Object.assign(inp, { hold: false, id: null, look: false, left: false, right: false, space: false, toggle: false, peek: 0, shift: false, queue: 0, cancel: false });
    inp.fingers.clear();
    inp.keys = {};
  }, };
}
