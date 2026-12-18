/**
 * The Lively card feel: the numbers and the per-frame pose of every card
 * that moves on its own. Port of lib/game/utils/constants.dart
 * (LivelyMotion :209, AppCurves :301) and
 * lib/game/services/card_animation_service.dart (_flight :808,
 * _drawFlight :1050, releaseCards :401, animateFlipInPlace :621,
 * _performShakeAnimation :702).
 *
 * A flight is described once (`flight()`), then sampled into Web Animations
 * keyframes (`sample()`), so cards fly on the compositor thread and a busy
 * main thread never stutters them.
 */

/** LivelyMotion (constants.dart:209). Times in ms, angles in degrees. */
export const LM = Object.freeze({
  lift: 1.09, liftTablet: 1.05, liftIn: 260,
  leanPerSpeed: 22, leanMaxDeg: 9, followK: 0.0032, followD: 0.075,
  flightLeanDeg: 10, flightLiftAt: 0.30, squash: 0.08, settle: 180,
  returnHome: 380, returnArcFactor: 0.16, returnArcMax: 50, returnWobble: 5,
  flip: 280, flipHop: 0.17, flipSquash: 0.07,
  stackLag: 30,
  dealStagger: 28, dealFlight: 300, dealSpinDeg: -14, dealSquash: 0.06,
  drawFlight: 280, drawStagger: 70, drawSpinDeg: 8,
  autoFirstGap: 110, autoAccel: 0.88, autoMinGap: 42, autoFlight: 280,
  shake: 320, shakeAmplitude: [6, -6, 4, -4, 2, 0], shakeRotateDeg: 3,
});

/** Reduce Motion: every flight is a short straight slide (card_animation_service.dart:228). */
export const CALM_MS = 120;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** LivelyMotion.flight: 150 + 9·√d, clamped 220–400 ms. */
export const flightMs = (d) => clamp(Math.round(150 + 9 * Math.sqrt(Math.max(0, d))), 220, 400);
/** LivelyMotion.arc: 22 % of the distance, 26–70 px. */
export const arcOf = (d) => clamp(Math.max(0, d) * 0.22, 26, 70);
/** LivelyMotion.release: 220 + 4·√d, clamped 240–360 ms. */
export const releaseMs = (d) => clamp(Math.round(220 + 4 * Math.sqrt(Math.max(0, d))), 240, 360);

/** A cubic-bezier easing, as Flutter's Cubic. */
function cubic(x1, y1, x2, y2) {
  const ax = 3 * x1 - 3 * x2 + 1, bx = 3 * x2 - 6 * x1, cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1, by = 3 * y2 - 6 * y1, cy = 3 * y1;
  const fx = (s) => ((ax * s + bx) * s + cx) * s;
  const fy = (s) => ((ay * s + by) * s + cy) * s;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0, hi = 1, s = t;
    for (let i = 0; i < 24; i++) { // bisection: robust, plenty for 60 fps samples
      const x = fx(s);
      if (Math.abs(x - t) < 1e-6) break;
      if (x < t) lo = s; else hi = s;
      s = (lo + hi) / 2;
    }
    return fy(s);
  };
}

/** Flutter's curves, by name (curves.dart). */
export const Curves = Object.freeze({
  linear: (t) => t,
  easeOut: cubic(0.25, 0.1, 0.25, 1.0),
  easeInOut: cubic(0.42, 0.0, 0.58, 1.0),
  easeOutCubic: cubic(0.215, 0.61, 0.355, 1.0),
  easeOutBack: cubic(0.175, 0.885, 0.32, 1.275),
  emphasizedDecelerate: cubic(0.05, 0.7, 0.1, 1.0),
  /** AppCurves.livelyFlight: 1 + 1.9·(t−1)³ + 0.9·(t−1)², a ~3 % overshoot. */
  lively: (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const u = t - 1;
    return 1 + 1.9 * u * u * u + 0.9 * u * u;
  },
});

const out3 = (t) => 1 - Math.pow(1 - t, 3);
const rad = (deg) => (deg * Math.PI) / 180;

/**
 * One card's trip (the app's _Flight). All times in ms on the group's own
 * clock, before the speed setting.
 * @param {object} o
 */
export function flight(o) {
  const f = {
    start: o.start, end: o.end,
    delay: o.delay || 0, travel: o.travel,
    startFace: o.startFace !== false, endFace: o.endFace !== false,
    flipFrom: o.flipFrom ?? 0.25, flipTo: o.flipTo ?? 0.8,
    arc: o.arc || 0, spin: o.spin || 0,
    fromHand: !!o.fromHand, startScale: o.startScale ?? 1, startLean: o.startLean || 0, startLift: o.startLift ?? 1,
    hop: o.hop || 0, squash: o.squash || 0, wobble: o.wobble || 0,
    peakScale: o.peakScale ?? 1, lean: o.lean || 0,
    fadeOut: !!o.fadeOut, curve: o.curve || Curves.lively,
    restScale: o.restScale ?? 1,
  };
  f.landAt = f.delay + f.travel;
  f.settleEnd = f.landAt + (f.squash > 0 ? LM.settle : 0) + (f.wobble > 0 ? 220 : 0);
  return f;
}

/**
 * The Lively flight for a card going from `start` to `end` (_flight, :808).
 * @param {{x:number,y:number}} start
 * @param {{x:number,y:number}} end
 * @param {object} o delay, duration, startFace, endFace, flipFrom, flipTo,
 *   spinDeg, squashScale, arc (bool), arcOverride, flat, stackMember, lift, calm
 */
export function livelyFlight(start, end, o = {}) {
  const d = Math.hypot(end.x - start.x, end.y - start.y);
  const base = { start, end, startFace: o.startFace, endFace: o.endFace };
  if (o.calm) {
    return flight({ ...base, travel: CALM_MS, flipFrom: 0.5, flipTo: 0.5, curve: Curves.easeOut });
  }
  const travel = o.duration ?? flightMs(d);
  if (o.flat) {
    return flight({ ...base, delay: o.delay, travel, flipFrom: o.flipFrom, flipTo: o.flipTo, curve: o.curve || Curves.easeOutCubic, fadeOut: o.fadeOut });
  }
  const lift = o.lift ?? LM.lift;
  const stack = !!o.stackMember;
  return flight({
    ...base, delay: o.delay, travel, flipFrom: o.flipFrom, flipTo: o.flipTo,
    arc: o.arc === false || d < 4 ? 0 : (o.arcOverride ?? arcOf(d) * (stack ? 0.8 : 1)),
    spin: rad(o.spinDeg || 0),
    // a run leans and lifts a little less than one card: it has more weight
    peakScale: stack ? 1 + (lift - 1) * 0.6 : lift,
    lean: d > 40 ? rad(LM.flightLeanDeg) * (stack ? 0.6 : 1) : 0,
    // very quick sequenced flights skip the settle: a squash on every card reads as stutter
    squash: travel < 140 ? 0 : LM.squash * (o.squashScale ?? 1),
  });
}

/**
 * The glide out of the hand (releaseCards, :401): from where the held card is
 * drawn, lifted and leaning, down onto its place — or back home with a small
 * arc and a side-to-side settle when `isReturn`.
 */
export function handFlight(start, end, o) {
  const d = Math.hypot(end.x - start.x, end.y - start.y);
  const calm = !!o.calm;
  return flight({
    start, end,
    delay: calm ? 0 : (o.index || 0) * LM.stackLag,
    travel: calm ? CALM_MS : o.isReturn ? LM.returnHome : releaseMs(d),
    arc: calm || !o.isReturn ? 0 : Math.min(d * LM.returnArcFactor, LM.returnArcMax),
    fromHand: true,
    startScale: o.scale ?? 1,
    startLean: calm ? 0 : o.lean || 0,
    startLift: o.lift ?? 1,
    squash: calm ? 0 : LM.squash,
    wobble: calm || !o.isReturn ? 0 : LM.returnWobble,
    curve: calm ? Curves.easeOut : Curves.lively,
  });
}

/** A card turning over where it lies: it hops, turns and lands with a squash (:621). */
export function flipInPlace(at, o) {
  const calm = !!o.calm;
  return flight({
    start: at, end: at, delay: o.delay || 0,
    travel: calm ? CALM_MS : LM.flip,
    startFace: !o.toUp, endFace: !!o.toUp,
    flipFrom: calm ? 0.5 : 0, flipTo: calm ? 0.5 : 1,
    hop: calm ? 0 : o.ch * LM.flipHop,
    squash: calm ? 0 : LM.flipSquash,
    curve: Curves.easeInOut,
  });
}

/**
 * The pose of flight `f` at time `t` (ms on the group clock): _drawFlight.
 * @returns {{x:number,y:number,angle:number,scale:number,sx:number,sy:number,
 *   lift:number,flip:number,opacity:number}} flip: 0–180° turn of a two-faced
 *   card (start face at 0, end face from 90).
 */
export function pose(f, t) {
  const p = f.travel <= 0 ? 1 : clamp01((t - f.delay) / f.travel);
  const e = f.curve(p);
  let x, y, tangentX = 0;
  if (f.arc > 0) {
    const cx = (f.start.x + f.end.x) / 2;
    const cy = Math.min(f.start.y, f.end.y) - f.arc;
    const o = 1 - e;
    x = f.start.x * o * o + cx * 2 * o * e + f.end.x * e * e;
    y = f.start.y * o * o + cy * 2 * o * e + f.end.y * e * e;
    const tx = 2 * o * (cx - f.start.x) + 2 * e * (f.end.x - cx);
    const ty = 2 * o * (cy - f.start.y) + 2 * e * (f.end.y - cy);
    const len = Math.hypot(tx, ty);
    tangentX = len > 0 ? tx / len : 0;
  } else {
    x = f.start.x + (f.end.x - f.start.x) * e;
    y = f.start.y + (f.end.y - f.start.y) * e;
    const len = Math.hypot(f.end.x - f.start.x, f.end.y - f.start.y);
    tangentX = len > 0 ? (f.end.x - f.start.x) / len : 0;
  }

  let scale, angle, lift;
  if (f.fromHand) {
    scale = f.startScale + (1 - f.startScale) * clamp01(e);
    angle = f.startLean * (1 - out3(p));
    lift = f.startLift * (1 - clamp01((p - 0.45) / 0.55));
  } else {
    const at = LM.flightLiftAt;
    scale = p < at
      ? 1 + (f.peakScale - 1) * out3(p / at)
      : f.peakScale + (1 - f.peakScale) * ((p - at) / (1 - at));
    // a card still waiting its turn (a deal) sits square on the deck
    angle = t < f.delay ? 0 : f.lean * tangentX * (1 - p) + f.spin * (1 - out3(p));
    lift = f.peakScale > 1 ? (p < 0.15 ? p / 0.15 : p > 0.8 ? (1 - p) / 0.2 : 1) : 0;
  }

  // a flip in place hops while it turns
  let rise = 0;
  if (f.hop > 0) {
    const b = Math.sin(Math.PI * p);
    rise = f.hop * b;
    lift = 0.55 * b;
    scale = 1 + 0.03 * b;
  }

  // the turn: the start face until half way, the end face after
  let flip = 0;
  if (f.startFace !== f.endFace) {
    const span = f.flipTo - f.flipFrom;
    const q = span <= 0 ? (p >= f.flipFrom ? 1 : 0) : clamp01((p - f.flipFrom) / span);
    flip = Curves.easeInOut(q) * 180;
  }

  // the landing: height gives, the card spreads a hair, then springs back
  let sx = 1, sy = 1, wobbleX = 0;
  const after = t - f.delay - f.travel;
  if (after > 0 && f.squash > 0) {
    const sp = clamp01(after / LM.settle);
    const a = sp < 0.35 ? out3(sp / 0.35) : 1 - Curves.easeOutBack((sp - 0.35) / 0.65);
    sy = 1 - f.squash * a;
    sx = 1 + f.squash * 0.42 * a;
  }
  if (f.wobble > 0) {
    const w0 = after - (f.squash > 0 ? 60 : 0);
    if (w0 > 0) {
      const wp = clamp01(w0 / 220);
      const k = [1, -1, 0.4, 0];
      const xx = wp * (k.length - 1);
      const i = Math.min(Math.floor(xx), k.length - 2);
      const fr = Curves.easeInOut(xx - i);
      wobbleX = f.wobble * (k[i] + (k[i + 1] - k[i]) * fr);
    }
  }
  const opacity = f.fadeOut ? clamp01(1 - p / 0.45) : 1;
  return { x: x + wobbleX, y: y - rise, angle, scale: scale * f.restScale, sx, sy, lift: clamp01(lift), flip, opacity };
}

const n4 = (v) => Math.round(v * 1e4) / 1e4;
const n2 = (v) => Math.round(v * 100) / 100;

/**
 * The card's transform: lean and lift about its centre, then the landing
 * squash about its bottom edge (the one Matrix4 of _drawFlight), as a CSS
 * matrix with the origin at the card's top-left.
 */
export function matrix(x, y, w, h, angle, scale, sx = 1, sy = 1) {
  const c = Math.cos(angle) * scale, s = Math.sin(angle) * scale;
  const a = c * sx, b = s * sx, cc = -s * sy, d = c * sy;
  // translation: p + (w/2, h/2) + s·R(θ)·(−w·sx/2, h/2 − h·sy)
  const u = (-w * sx) / 2, v = h / 2 - h * sy;
  const e = x + w / 2 + c * u - s * v;
  const f = y + h / 2 + s * u + c * v;
  return `matrix(${n4(a)},${n4(b)},${n4(cc)},${n4(d)},${n2(e)},${n2(f)})`;
}

/** A card at rest. */
export const rest = (x, y) => `matrix(1,0,0,1,${n2(x)},${n2(y)})`;

/**
 * Keyframes for flight `f`, sampled at ~60 per second of real time.
 * @param {object} f a flight
 * @param {number} w card width
 * @param {number} h card height
 * @param {number} speed the duration scale (Slow 1.5, Normal 1, Fast 0.55)
 * @returns {{duration:number, delay:number, card:Keyframe[], lift:Keyframe[],
 *   flip:Keyframe[]|null, fade:Keyframe[]|null}} delay and duration in real ms
 */
export function sample(f, w, h, speed) {
  // the wait before a card leaves is a plain delay: it sits where it starts
  const t0 = f.delay;
  const span = Math.max(1, f.settleEnd - t0);
  const real = span * speed;
  const steps = Math.max(2, Math.ceil(real / 16.67));
  const card = [], lift = [], flip = f.startFace !== f.endFace ? [] : null, fade = f.fadeOut ? [] : null;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const P = pose(f, t0 + k * span);
    card.push({ offset: k, transform: matrix(P.x, P.y, w, h, P.angle, P.scale, P.sx, P.sy) });
    lift.push({ offset: k, opacity: n4(P.lift) });
    if (flip) flip.push({ offset: k, transform: `perspective(833px) rotateY(${n2(P.flip)}deg)` });
    if (fade) fade.push({ offset: k, opacity: n4(P.opacity) });
  }
  return { duration: real, delay: t0 * speed, card, lift, flip, fade };
}

/**
 * The "no move" shake (_performShakeAnimation, :702): a quick side-to-side
 * "no" with a little rock about the run's top centre. Returns the sideways
 * offset (px) and rotation (rad) at controller value `v` (0–1).
 */
export function shakeAt(v) {
  const amp = LM.shakeAmplitude;
  // TweenSequence: 0→6 (weight 1), then each step to the next (weight 2)
  const segs = [[0, amp[0], 1]];
  for (let i = 1; i < amp.length; i++) segs.push([amp[i - 1], amp[i], 2]);
  const total = segs.reduce((s, x) => s + x[2], 0);
  let pos = Curves.easeOut(v) * total;
  let dx = 0;
  for (const [a, b, wgt] of segs) {
    if (pos <= wgt) { dx = a + (b - a) * (pos / wgt); break; }
    pos -= wgt;
    dx = b;
  }
  return { dx, angle: rad(LM.shakeRotateDeg) * (dx / amp[0]) };
}
