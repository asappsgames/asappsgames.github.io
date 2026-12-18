/**
 * The classic confetti — the app's WinConfetti (lib/ui/widgets/
 * win_celebration.dart), what a brand-new app player sees when they win:
 * the `confetti` 0.8.0 package's particle system with the app's settings —
 * an explosive burst from the top centre, 24 pieces at once, then 24 more
 * with a 5 % chance per frame while it emits (1.8 s), gravity 0.25, blast
 * force 8–18, the app's seven rainbow colours. Pieces flip in 3D as the
 * package draws them and leave the screen on their own.
 *
 * The package steps once per frame at 60 fps (kLowLimit); this runs the same
 * step on a fixed 1/60 s clock and interpolates between steps, so a 120 Hz
 * screen neither doubles the bursts nor stutters.
 */

const COLORS = ['#FF4D4D', '#FF9933', '#D8B25C', '#66CC66', '#3399FF', '#CC66FF', '#FF66CC'];
const STEP = 1 / 60;
const EMIT_MS = 1800, PER_BURST = 24, FREQUENCY = 0.05;
const GRAVITY_Y = 0.1 + (5 - 0.1) * 0.25; // lerpDouble(0.1, 5, gravity)
const DRAG = 0.05, MIN_FORCE = 8, MAX_FORCE = 18;

/**
 * @param {() => number} rand uniform [0, 1)
 */
function particle(rand) {
  const rnd = (a, b) => a + (b - a) * rand();
  const dir = (Math.floor(rand() * 359) * Math.PI) / 180; // Random().nextInt(359) degrees
  const force = rnd(MIN_FORCE, MAX_FORCE);
  return {
    color: COLORS[Math.floor(rand() * COLORS.length)],
    w: rnd(20, 30),
    h: rnd(10, 15),
    mass: rnd(1, 11),
    fx: force * Math.cos(dir),
    fy: force * Math.sin(dir),
    x: 0, y: 0, px: 0, py: 0,
    vx: rnd(-3, 3), vy: rnd(-3, 3),
    aVX: rnd(-0.1, 0.1), aVY: rnd(-0.1, 0.1), aVZ: rnd(-0.1, 0.1),
    aX: 0, aY: 0, aZ: 0, pAX: 0, pAY: 0, pAZ: 0,
    rotZ: rand() < 0.5,
    alive: 0,
  };
}

/** One 60 fps step of the package's Particle.update (deltaTimeSpeed = 1). */
function step(p) {
  p.px = p.x; p.py = p.y; p.pAX = p.aX; p.pAY = p.aY; p.pAZ = p.aZ;
  let ax = 0, ay = 0;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 0) {
    const mag = DRAG * speed * speed;
    ax += (-p.vx / speed) * mag / p.mass;
    ay += (-p.vy / speed) * mag / p.mass;
  }
  if (p.alive < 5) {
    ax += p.fx / p.mass;
    ay += p.fy / p.mass;
  }
  if (p.alive < 25) {
    ay += -1 / p.mass; // the package's brief updraft
    p.alive++;
  }
  ay += GRAVITY_Y / p.mass;
  p.vx += ax;
  p.vy += ay;
  p.x += p.vx;
  p.y += p.vy;
  const aa = 0.0001 / p.mass;
  p.aVX += aa;
  p.aX += p.aVX;
  p.aVY += aa;
  p.aY += p.aVY;
  if (p.rotZ) {
    p.aZ += p.aVZ;
    p.aVZ += aa;
  }
}

/**
 * Plays the confetti over the stage. Returns when it is done.
 * @param {HTMLCanvasElement} canvas sized to the stage by the caller
 * @param {{ width: number, height: number, dpr: number, seedRand: () => number, onDone: () => void }} o
 */
export function runConfetti(canvas, o) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const rand = o.seedRand;
  /** @type {ReturnType<typeof particle>[]} */
  let live = [];
  let size = { w: o.width, h: o.height, dpr: o.dpr };
  let clock = 0, stepped = 0, emitting = true, raf = 0, last = 0, stopped = false;

  const burst = () => {
    for (let i = 0; i < PER_BURST; i++) live.push(particle(rand));
  };
  const outside = (p) => {
    const gx = p.x + size.w / 2, gy = p.y; // the emitter sits at the top centre
    return gy >= size.h * 1.1 || gx >= size.w * 1.1 || gx <= size.w - size.w * 1.1;
  };

  const draw = (alpha) => {
    const { dpr } = size;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of live) {
      const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha;
      const aX = p.pAX + (p.aX - p.pAX) * alpha, aY = p.pAY + (p.aY - p.pAY) * alpha;
      const aZ = p.rotZ ? p.pAZ + (p.aZ - p.pAZ) * alpha : 0;
      const cX = Math.cos(aX), sX = Math.sin(aX), cY = Math.cos(aY), sY = Math.sin(aY), cZ = Math.cos(aZ), sZ = Math.sin(aZ);
      // the package's rotation matrix, projected flat (its 0.001 entry is on
      // the z column, which a flat path never reads)
      const a = cY * cZ, b = cX * sZ + sX * sY * cZ, c = -cY * sZ, d = cX * cZ - sX * sY * sZ;
      ctx.setTransform(dpr * a, dpr * b, dpr * c, dpr * d, dpr * (x + size.w / 2), dpr * y);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w, 0, p.w, p.h);
    }
  };

  const tick = (now) => {
    raf = 0;
    if (stopped) return;
    const dt = last ? Math.min(100, now - last) : 0;
    last = now;
    clock += dt;
    while (stepped * STEP * 1000 + STEP * 1000 <= clock) {
      stepped++;
      if (emitting && stepped * STEP * 1000 >= EMIT_MS) emitting = false;
      // the package deactivates pieces that left, then steps the rest
      live = live.filter((p) => !outside(p));
      for (const p of live) step(p);
      if (emitting && rand() < FREQUENCY) burst();
    }
    const alpha = (clock - stepped * STEP * 1000) / (STEP * 1000);
    draw(Math.max(0, Math.min(1, alpha)));
    if (!emitting && live.length === 0) {
      stopped = true;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      o.onDone();
      return;
    }
    raf = requestAnimationFrame(tick);
  };

  burst(); // the first frame always emits
  for (const p of live) { p.px = 0; p.py = 0; }
  raf = requestAnimationFrame(tick);

  return {
    resize(w, h, dpr) {
      size = { w, h, dpr };
    },
    stop() {
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
    get running() {
      return !stopped;
    },
  };
}
