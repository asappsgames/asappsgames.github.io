// What lives in a place by itself: herds on their ledges, birds, small surprises, stones that a bullet loosens, light that wanders. A place says what it has (life-canyon.js and the others) and calls step, look and dispose.
// Nothing here is a target and nothing can be hurt: an animal in the way of a bullet jumps aside while it is still on its way. Random numbers are its own, so no mission plays differently because of a goat.
//   herds: { kind, map (dev/canyon-sniper/life/pack.mjs), n, size, males, young }    birds: { kind, n, size, home, ring, up, seats }    finds: small surprises, { kind, at, step(o, w, life) }
//   struck(p, slope, life): a bullet has met the ground at p    falls: places where something slides by itself now and then    light: { noon: { over: seconds, uSunCol: [r, g, b] ... } } factors of the colours at the end
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rng, sstep } from './core.js';
import { createCritters } from './critters.js';
import { DUST } from './fx.js';
import { V_B } from './rifle.js';

const wrap = (a) => a - TAU * Math.round(a / TAU), hypot = Math.hypot;

/** a piece of ground an animal can stand on: heights taken from the real rock, cell by cell; 0 no footing, 1 hidden from the rifle, 2 in view */
export class Ledge {
  constructor({ x, z, c, n, y, s, d, flat }) {
    // flat: a round piece of a plain, x and z its middle, flat its radius
    if (flat) { c = 1.5; n = Math.ceil(flat * 2 / c); x -= n * c / 2; z -= n * c / 2; s = 1; }
    Object.assign(this, { x, z, c, n });
    const N = n * n, b = flat ? new Uint8Array(N * 2) : Uint8Array.from(atob(d), (q) => q.charCodeAt(0));
    if (flat) for (let i = 0; i < N; i++) if (hypot(i % n + 0.5 - n / 2, ((i / n) | 0) + 0.5 - n / 2) < n / 2) b[N + (i >> 2)] |= 2 << ((i & 3) * 2);
    this.h = Float32Array.from({ length: N }, (_, i) => y + b[i] * s);
    this.m = Uint8Array.from({ length: N }, (_, i) => (b[N + (i >> 2)] >> ((i & 3) * 2)) & 3);
    // beside the footing the height goes on as it was, so that nobody's foot hangs in the air at the edge
    const known = Uint8Array.from(this.m, (m) => m ? 1 : 0);
    for (let turn = 0; turn < 4; turn++) {
      const old = known.slice();
      for (let i = 0; i < N; i++) if (!old[i]) { let sum = 0, k = 0; for (const j of this.near(i)) if (old[j]) { sum += this.h[j]; k++; } if (k) { this.h[i] = sum / k; known[i] = 1; } }
    }
    this.rim = Uint8Array.from({ length: N }, (_, i) => this.m[i] && this.near(i).some((j) => !this.m[j]) ? 1 : 0);
    this.free = [];
    this.cover = [];
    this.m.forEach((m, i) => { if (m === 2 && !this.rim[i]) this.free.push(i); if (m === 1 && !this.rim[i]) this.cover.push(i); });
    const all = this.free.length || 1;
    this.mid = [this.free.reduce((s, i) => s + this.cx(i), 0) / all, this.free.reduce((s, i) => s + this.h[i], 0) / all, this.free.reduce((s, i) => s + this.cz(i), 0) / all];
    this.r = c * n * 0.6;
  }
  near(i) { const n = this.n, x = i % n, z = (i / n) | 0, out = []; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if ((a || b) && x + a >= 0 && x + a < n && z + b >= 0 && z + b < n) out.push(i + a + b * n); return out; }
  cx(i) { return this.x + (i % this.n + 0.5) * this.c; }
  cz(i) { return this.z + (((i / this.n) | 0) + 0.5) * this.c; }
  cell(x, z) { const a = Math.floor((x - this.x) / this.c), b = Math.floor((z - this.z) / this.c); return a < 0 || b < 0 || a >= this.n || b >= this.n ? -1 : a + b * this.n; }
  foot(x, z) { const i = this.cell(x, z); return i < 0 ? 0 : this.m[i]; }
  y(x, z) {
    const n = this.n, u = clamp((x - this.x) / this.c - 0.5, 0, n - 1.001), v = clamp((z - this.z) / this.c - 0.5, 0, n - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, h = this.h, k = i + j * n;
    return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + n] * (1 - f) + h[k + n + 1] * f) * g;
  }
  /** how far it is from everywhere to the nearest of these cells, along the footing */
  way(goals) {
    const d = new Float32Array(this.n * this.n).fill(1e9), open = [];
    for (const i of goals) { d[i] = 0; open.push(i); }
    for (let k = 0; k < open.length; k++) {
      const i = open[k], x = i % this.n;
      for (const j of this.near(i)) {
        if (!this.m[j]) continue;
        const q = d[i] + (j % this.n !== x && Math.abs(j - i) !== 1 ? 1.41 : 1) + this.rim[j] * 1.6 + Math.abs(this.h[j] - this.h[i]) * 0.8;
        if (q < d[j] - 0.01) { d[j] = q; open.push(j); }
      }
    }
    return d;
  }
}

// ================================================================ how they stand, walk and run: angles for the joints named in beasts.js
/** four legs. o: ph (steps), run 0..1, go 0..1 (how much it moves at all), graze, lie, sit, alert, look, nod */
function quad(o, a, n) {
  const g = o.run, T = TAU, A = lerp(0.40, 0.78, g) * o.go, K = lerp(0.62, 1.25, g) * o.go, off = [lerp(0.25, 0.46, g), lerp(0.75, 0.56, g), lerp(0, 0.02, g), lerp(0.5, 0.12, g)], L = o.lie, sit = o.sit || 0;
  for (let i = 0; i < 4; i++) {
    const t = T * (o.ph + off[i]), hip = A * Math.sin(t), lift = K * Math.max(0, -Math.cos(t)), front = i < 2, h = n[['fl', 'fr', 'bl', 'br'][i]], k = n[['fk', 'fq', 'bk', 'bq'][i]];
    a[h] = hip - lift * (front ? 0.35 : 0.1) + (front ? L * -1.25 + sit * (0.55 + 0.1 * i) : L * -0.75 - sit * 0.75) + (front ? -0.10 * o.graze : 0) - o.air * (front ? 0.7 : -0.6);
    a[k] = (front ? lift : -lift * 0.8) + (front ? L * 2.35 - sit * 0.25 : L * 1.75 + sit * 1.45) + o.air * (front ? 0.9 : 0.35);
  }
  a[n.neck] = o.graze * 1.55 - o.alert * 0.16 + g * o.go * 0.42 + Math.sin(T * o.ph * 2) * 0.05 * o.go + o.nod * 0.45 + sit * 0.35;
  a[n.look] = o.look;
  a[n.head] = o.graze * (0.42 + 0.06 * Math.sin(o.t * 7)) - o.alert * 0.02 + o.nod * 0.55 - g * o.go * 0.30 + sit * 0.45;
  if (n.ear !== undefined) a[n.ear] = -0.5 * g * o.go + 0.25 * o.alert + (Math.sin(o.t * 1.7 + o.seed * 9) > 0.93 ? Math.sin(o.t * 40) * 0.4 : 0);
  if (n.horn !== undefined) a[n.horn] = o.horn;
  a[n.tail] = o.tail ?? (-0.3 * g * o.go + (Math.sin(o.t * 0.9 + o.seed * 20) > 0.85 ? Math.sin(o.t * 26) * 0.35 : 0));
  if (n.wag !== undefined) a[n.wag] = Math.sin(o.t * (1.3 + o.seed) + o.seed * 9) * (0.22 + 0.2 * o.go);
  if (n.tip !== undefined) a[n.tip] = Math.sin(o.t * 1.1 + o.seed * 5) * 0.25;
  // the body: down when it lies, bobbing when it runs, sitting up
  o.dy = -L * o.legs * 0.72 + Math.abs(Math.sin(T * o.ph)) * 0.07 * o.go * lerp(0.35, 1.5, g) - sit * 0.075;
  o.nodB = Math.sin(T * o.ph + 0.9) * 0.13 * g * o.go + o.graze * 0.05 - sit * 0.85 - o.air * 0.22;
  o.rollB = Math.sin(T * o.ph) * 0.03 * o.go;
}
/** a seal hobbles on its belly */
function crawl(o, a, n) {
  const s = Math.sin(TAU * o.ph), e = Math.sin(o.t * 0.5 + o.seed * 9);
  a[n.neck] = -0.35 * o.alert - 0.22 * Math.max(0, e) * (1 - o.go) + 0.28 * s * o.go; a[n.look] = o.look; a[n.head] = -0.25 * o.alert + 0.16 * o.go * s; a[n.tail] = -0.18 * o.alert - 0.35 * o.go * Math.max(0, -s); a[n.fin] = -0.35 * Math.max(0, Math.sin(o.t * 0.7 + o.seed * 5)) ** 3;
  a[n.l] = -0.10 + 0.35 * s * o.go + (o.wave || 0); a[n.r] = 0.10 - 0.35 * s * o.go;
  o.dy = 0.05 * Math.max(0, s) * o.go; o.nodB = 0.12 * s * o.go; o.rollB = (o.lie || 0) * 0.5 * Math.sin(o.t * 0.23 + o.seed * 4);
}
/** a penguin waddles, and slides on its belly when it is in a hurry */
function waddle(o, a, n) {
  const s = Math.sin(TAU * o.ph), slide = o.run;
  a[n.look] = o.look + 0.12 * s * o.go; a[n.head] = 0.25 * o.graze - 0.9 * slide; a[n.l] = 0.18 + 0.35 * o.go + 0.55 * slide + 0.5 * o.flap * Math.abs(Math.sin(o.t * 15)); a[n.r] = -a[n.l]; a[n.a] = 0.5 * s * o.go * (1 - slide) + 1.3 * slide; a[n.b] = -0.5 * s * o.go * (1 - slide) + 1.3 * slide;
  o.dy = 0.13 * slide; o.nodB = 0.10 * o.go + slide * 1.42; o.rollB = 0.17 * s * o.go * (1 - slide);
}
/** a meerkat stands in its door; run: gone in it */
function post(o, a, n) { a[n.neck] = 0.15 * o.nod; a[n.look] = o.look; a[n.head] = 0.2 * o.nod - 0.1 * o.alert; a[n.arm] = 0.15 * Math.sin(o.t * 0.8 + o.seed * 9); a[n.tail] = 0; o.dy = -0.62 * sstep(0, 1, o.run); o.nodB = 0; o.rollB = 0; }
/** a bird on its feet */
function stalk(o, a, n) {
  const s = Math.sin(TAU * o.ph);
  a[n.open] = a[n.openr] = o.flap > 0.02 ? o.flap : 0.001; a[n.fold] = 1 - o.flap * 0.8; a[n.l] = 0.5 * Math.sin(o.t * 17) * o.flap + 0.4 * o.flap; a[n.r] = -a[n.l]; a[n.lt] = -0.3 * o.flap; a[n.rt] = 0.3 * o.flap;
  a[n.neck] = o.graze * (o.dip ?? 1.9) + 0.10 * Math.sin(TAU * o.ph * 2) * o.go - 0.12 * o.alert; a[n.look] = o.look; a[n.tail] = 0.1; a[n.legs] = 1; a[n.foot] = 0.10 * s * o.go;
  o.dy = 0; o.nodB = o.graze * 0.12; o.rollB = 0.03 * s * o.go;
}
/** what a kind needs: its way to stand, height of the back, walk and run in metres a second, step length walking and running */
export const WAYS = {
  sheep: { pose: quad, legs: 0.74, walk: 1.0, run: 7.5, step: [1.05, 2.9], eats: 1, rests: 0.35, tall: 1.3, wide: 0.42, long: 0.80 },
  cow: { pose: quad, legs: 0.95, walk: 0.7, run: 4.6, step: [1.25, 2.7], eats: 1, rests: 0.7, tall: 1.55, wide: 0.46, long: 1.05 },
  fox: { pose: quad, legs: 0.32, walk: 1.0, run: 7, step: [0.55, 1.7], eats: 0.35, rests: 0.35, tall: 0.6, wide: 0.17, long: 0.55 },
  monkey: { pose: quad, legs: 0.33, walk: 0.8, run: 5, step: [0.55, 1.5], eats: 0.25, rests: 0.5, sits: true, tall: 0.7, wide: 0.18, long: 0.45 },
  seal: { pose: crawl, legs: 0.1, walk: 0.35, run: 1.8, step: [0.5, 0.9], eats: 0, rests: 1, tall: 0.45, wide: 0.36, long: 1.0 },
  penguin: { pose: waddle, legs: 0.1, walk: 0.38, run: 3.6, step: [0.34, 1.4], eats: 0.2, rests: 0, tall: 0.8, wide: 0.20, long: 0.22 },
  meerkat: { pose: post, legs: 0.1, walk: 0, run: 0, step: [1, 1], eats: 0, rests: 0, tall: 0.55, wide: 0.10, long: 0.14 },
  wader: { pose: stalk, legs: 0.7, walk: 0.5, run: 2.2, step: [0.8, 1.2], eats: 0.8, rests: 0, tall: 1.4, wide: 0.18, long: 0.35 },
};

export function createLife(G, place, def) {
  const SPEED = V_B / 0.24;      // of the bullet on its way, as gun.js flies it: metres in a second of the player
  const { core, S, fx } = G, { U, cam, tier } = core, own = core.scope(), R = rng(def.seed || 41), EP = G.gun.EP, V = new THREE.Vector3(), V2 = new THREE.Vector3(), D = new THREE.Vector3(), M4 = new THREE.Matrix4();
  const cr = createCritters(core, own, def.shapes, def.kinds, def.lift), rand = (a, b) => a + (b - a) * R(), pick = (l) => l[Math.floor(R() * l.length) % l.length];
  let time = 0;
  const film = () => S.cam === 'film' || S.cam === 'flight' || S.cam === 'quiet';
  const life = { G, place, cr, R, tmp: new THREE.Vector3(), rand, pick, own, get time() { return time; }, heard: 1e9, shots: 0, last: new THREE.Vector3(), slide, whirl, film, shed, ground: place.ground, watched, inView };

  // ---------------------------------------------------------------- herds
  const herds = (def.herds || []).map((h, k) => {
    const L = new Ledge(h.map), way = WAYS[h.way || 'sheep'], n = cr.kinds[h.kind].names, zero = cr.kinds[h.kind].zero, H = { ...h, L, W: way, names: n, mood: 'calm', t: 0, nerve: 0, all: [], mid: new THREE.Vector3(...L.mid), r: L.r, awake: 1 };
    H.hide = h.dive ? L.way([...L.m.keys()].filter((i) => L.m[i]).sort((a, b) => L.h[a] - L.h[b]).slice(0, 26)) : L.cover.length > 8 ? L.way(L.cover) : null;      // seals go where it is lowest, and into the water there
    for (let i = 0; i < h.n; i++) {
      const at = pick(L.free), male = i < (h.males ?? 1), young = i >= h.n - (h.young || 0);
      H.all.push({ i, x: L.cx(at) + rand(-0.4, 0.4), z: L.cz(at) + rand(-0.4, 0.4), y: 0, th: rand(-3, 3), v: 0, want: 0, t: rand(0, 9), st: 'eat', next: rand(1, 9), seed: R(), size: (h.size || 1.6) * (young ? rand(0.5, 0.6) : male ? rand(1.02, 1.1) : rand(0.86, 0.96)), horn: young ? 0.12 : male ? 1 : 0.55, young, field: null, ph: R(), run: 0, go: 0, graze: 0, lie: 0, sit: 0, alert: 0, look: 0, nod: 0, air: 0, flap: 0, lag: rand(0.02, 0.45), sunk: 0, hop: 0, hx: 0, hz: 0, up: 0, dy: 0, nodB: 0, rollB: 0, legs: way.legs, sx: 0, sz: 0, a: zero.slice(), gone: false, look0: 0, tail: undefined });
    }
    return H;
  });
  /** somewhere else to be */
  const walkTo = (H, o, goals, st) => { o.field = Array.isArray(goals) ? H.L.way(goals) : goals; o.st = st; o.next = 30; };
  function calm(H, o) {
    const W = H.W, r = R();
    o.look0 = 0;
    if (W === WAYS.meerkat) { o.st = r < 0.25 ? 'down' : 'watch'; o.next = r < 0.25 ? rand(3, 12) : rand(3, 10); return; }
    if (o.st !== 'walk' && r < 0.34 && W.walk) {
      const boss = H.all[0], near = o.young || R() < 0.6 ? H.L.free.filter((i) => hypot(H.L.cx(i) - boss.x, H.L.cz(i) - boss.z) < 9) : H.L.free;
      walkTo(H, o, [pick(near.length ? near : H.L.free)], 'walk');
    } else if (r < 0.34 + 0.5 * W.eats) { o.st = 'eat'; o.next = rand(4, 13); } else if (r < 0.34 + 0.5 * W.eats + 0.3 * W.rests) { o.st = 'rest'; o.next = rand(12, 40); } else { o.st = 'watch'; o.next = rand(2, 6); o.look0 = rand(-0.9, 0.9); }
  }
  /** everybody hears it. from: where the danger is */
  function alarm(H, from, hard) {
    H.from = from.clone();
    H.t = 0;
    if (hard || H.nerve > 1) {
      if (H.mood !== 'flee' && H.mood !== 'gone') {
        H.mood = 'flee';
        H.nerve = 0.6;
        // no cover here: as far from it as the ledge goes
        const field = H.hide || H.L.way([...H.L.free].sort((a, b) => hypot(H.L.cx(b) - from.x, H.L.cz(b) - from.z) - hypot(H.L.cx(a) - from.x, H.L.cz(a) - from.z)).slice(0, 14));
        for (const o of H.all) { o.st = 'start'; o.next = o.lag; o.field = field; }
      }
    } else if (H.mood === 'calm' || H.mood === 'back') {
      H.mood = 'alert';
      for (const o of H.all) { o.st = 'freeze'; o.next = rand(2.4, 5) + o.lag; }
    }
  }
  /** animals notice when somebody looks at them for long: first they look back, then they walk on */
  function feel(H, w) {
    if (!(S.sc > 0.9) || S.cam !== 'eye' || H.mood !== 'calm' || !H.W.walk) return;
    const c = Math.cos(S.ap), ax = Math.sin(S.ay) * c, ay = Math.sin(S.ap), az = -Math.cos(S.ay) * c;
    for (const o of H.all) {
      const x = o.x - EP.x, y = o.y + H.W.tall * o.size * 0.5 - EP.y, z = o.z - EP.z, s = x * ax + y * ay + z * az, off = Math.hypot(x - ax * s, y - ay * s, z - az * s);
      if (H.id) { o.eyed = watched(V.set(o.x, y + EP.y, o.z)) > 0.4 ? (o.eyed || 0) + w / Math.max(S.ts || 1, 0.05) : 0; discover(H.id, o.eyed > 0.9); }
      o.felt = off < H.W.tall * o.size * 0.55 && s > 0 ? (o.felt || 0) + w : Math.max(0, (o.felt || 0) - w * 0.5);
      if (o.felt > 0.6 && o.st !== 'stare' && o.st !== 'walk') { o.st = 'stare'; o.next = rand(1.6, 2.8); H.from = EP; }
    }
  }
  function herdStep(H, w) {
    const { L, W } = H;
    H.t += w;
    H.nerve = Math.max(0, H.nerve - 0.035 * w);
    let busy = 0;
    for (const o of H.all) {
      o.t += w;
      o.next -= w;
      let speed = 0, turn = W.run ? 2.2 : 0, aim = null, eat = 0, lie = 0, alert = 0, look = o.look0;
      const face = H.from ? Math.atan2(H.from.x - o.x, H.from.z - o.z) : 0;
      if (o.st === 'walk') { speed = W.walk * o.size * (o.young ? 1.3 : 1); aim = o.field; if (o.next <= 0) calm(H, o); }
      else if (o.st === 'freeze') { alert = 1; look = clamp(wrap(face - o.th), -1.3, 1.3); if (o.next <= 0) { calm(H, o); H.mood = 'calm'; } }
      else if (o.st === 'stare') { alert = 0.9; look = clamp(wrap(face - o.th), -1.4, 1.4); if (o.next <= 0) { o.felt = -4; walkTo(H, o, [pick(L.free)], 'walk'); } }
      else if (o.st === 'start') { alert = 1; look = clamp(wrap(face - o.th), -1.2, 1.2); if (o.next <= 0) { o.st = 'run'; o.next = 14; if (W !== WAYS.meerkat) o.up = Math.max(o.up, 1.6 * o.size ** 0.5); } }
      else if (o.st === 'run') { speed = W.run * o.size ** 0.6 * (1 - 0.25 * o.seed * o.lag); turn = 6; aim = o.field; if (o.next <= 0) { o.st = 'hid'; o.next = rand(2, 5); } }
      else if (o.st === 'hid') { alert = 0.8; look = clamp(wrap(face - o.th), -1.2, 1.2) + 0.3 * Math.sin(o.t); }
      else if (o.st === 'eat') { eat = o.next > 0.6 ? 1 : 0; if (o.next <= 0) calm(H, o); }
      else if (o.st === 'rest') { lie = 1; look = 0.5 * Math.sin(o.t * 0.4 + o.seed * 9); if (o.next <= 0) calm(H, o); }
      else if (o.st === 'down') { if (o.next <= 0) calm(H, o); }
      else { look = o.look0 + 0.25 * Math.sin(o.t * 0.7); alert = 0.4; if (o.next <= 0) calm(H, o); }
      if (H.mood === 'flee' && (o.st === 'run' || o.st === 'start')) busy++;
      if (o.st === 'dive') { o.sunk = Math.min(1, o.sunk + w * 1.7); if (o.sunk === 1) o.st = 'hid'; } else if (o.sunk && o.st !== 'hid') o.sunk = Math.max(0, o.sunk - w * 0.8);
      // along the way that gets shorter, not through each other
      let th = o.th;
      if (aim) {
        const c = L.cell(o.x, o.z);
        if (c >= 0 && aim[c] < 0.9) { if (o.st === 'run') { o.st = H.dive ? 'dive' : 'hid'; o.next = rand(1, 4); if (H.dive) H.dive(o, life); } else calm(H, o); speed = 0; }
        else if (c >= 0) {
          let best = c, d = aim[c] < 1e8 ? aim[c] : 1e8;
          for (const j of L.near(c)) if (L.m[j] && aim[j] < d) { d = aim[j]; best = j; }
          let dx = L.cx(best) - o.x, dz = L.cz(best) - o.z;
          const l = hypot(dx, dz) || 1;
          dx /= l; dz /= l;
          for (const q of H.all) if (q !== o) { const ax = o.x - q.x, az = o.z - q.z, r = hypot(ax, az), k = 1.1 * (o.size + q.size) * W.long; if (r < k && r > 0.01) { const f = (1 - r / k) * 1.3; dx += ax / r * f; dz += az / r * f; } }
          th = Math.atan2(dx, dz);
        }
      }
      const off = wrap(th - o.th);
      o.th += clamp(off, -turn * w, turn * w);
      speed *= clamp(1.25 - Math.abs(off) * 0.8, 0.12, 1);
      o.v = damp(o.v, speed, speed > o.v ? 5 : 7, w);
      let nx = o.x + Math.sin(o.th) * o.v * w, nz = o.z + Math.cos(o.th) * o.v * w;
      if (o.hop > 0) { o.hop -= o.late; nx += o.hx * o.late; nz += o.hz * o.late; o.late = 0; }
      if (L.foot(nx, nz) || !L.foot(o.x, o.z)) { o.x = nx; o.z = nz; } else if (L.foot(nx, o.z)) o.x = nx; else if (L.foot(o.x, nz)) o.z = nz; else o.v *= 0.5;
      // up in the air for a moment
      if (o.up !== 0 || o.air > 0) { o.up -= 9 * w; o.h = Math.max(0, (o.h || 0) + o.up * w); if (o.h <= 0 && o.up < 0) { o.h = 0; o.up = 0; } o.air = damp(o.air, o.h > 0.05 ? 1 : 0, 14, w); if (o.air < 0.01 && !o.h) o.air = 0; }
      const base = L.y(o.x, o.z), e = 0.5 * o.size;
      o.y = o.y ? damp(o.y, base, 16, w) : base;
      o.sx = damp(o.sx, (L.y(o.x + e, o.z) - L.y(o.x - e, o.z)) / (2 * e), 6, w);
      o.sz = damp(o.sz, (L.y(o.x, o.z + e) - L.y(o.x, o.z - e)) / (2 * e), 6, w);
      const fast = clamp((o.v / o.size ** 0.6 - W.walk * 1.4) / (W.run * 0.6 || 1), 0, 1);
      o.go = damp(o.go, clamp(o.v / (W.walk * 0.6 * o.size || 1), 0, 1), 9, w);
      o.run = W === WAYS.meerkat ? damp(o.run, H.mood === 'flee' && o.st !== 'start' || H.mood === 'gone' || o.st === 'down' ? 1 : 0, o.st === 'run' ? 16 : 7, w) : damp(o.run, fast, 8, w);
      o.ph += o.v / o.size / lerp(W.step[0], W.step[1], o.run) * w;
      const legs = o.go < 0.25;
      o.graze = damp(o.graze, legs ? eat : 0, alert ? 12 : 3.2, w);
      o.lie = damp(o.lie, W.sits ? 0 : lie, alert || aim ? 7 : 2.2, w);
      o.sit = damp(o.sit, W.sits && (lie || o.st === 'watch' || eat) ? 1 : 0, alert || aim ? 8 : 3, w);
      if (W.sits && o.sit > 0.1) o.graze *= 1 - o.sit;
      o.alert = damp(o.alert, alert, 10, w);
      o.look = damp(o.look, legs || alert ? look : 0, alert ? 9 : 2.5, w);
      o.nod = damp(o.nod, 0, 4, w);
    }
    if (H.mood === 'flee' && !busy) { H.mood = 'gone'; H.t = 0; H.wait = H.hide ? rand(11, 20) : rand(4, 8); }
    if (H.mood === 'gone' && H.t > H.wait) {
      H.mood = 'back';
      H.t = 0;
      const boss = pick(L.free);
      for (const o of H.all) { walkTo(H, o, [pick(L.free.filter((i) => hypot(L.cx(i) - L.cx(boss), L.cz(i) - L.cz(boss)) < 8))], 'walk'); if (o.i) { o.st = 'watch'; o.next = o.i * rand(0.5, 1.4); } }
    }
    if (H.mood === 'back' && H.t > 12) H.mood = 'calm';
  }
  /** whoever stands where the bullet goes is gone when it comes: one leap to the nearer side, as long as it is on its way (a few pictures) */
  function dodge(from, to) {
    D.copy(to).sub(from);
    const len = D.length();
    D.divideScalar(len);
    for (const H of herds) for (const o of H.all) {
      const h = H.W.tall * o.size * 0.5;
      V.set(o.x, o.y + h, o.z).sub(from);
      const s = V.dot(D);
      if (s < 10 || s > len + 14) continue;
      V.addScaledVector(D, -s);
      const fx_ = Math.sin(o.th), fz = Math.cos(o.th), flat = hypot(D.z, D.x) || 1, ux = D.z / flat, uz = -D.x / flat, half = Math.abs(fx_ * ux + fz * uz) * H.W.long * o.size + Math.abs(fz * ux - fx_ * uz) * H.W.wide * o.size, side_ = V.x * ux + V.z * uz, gap = Math.abs(side_), free = half + 0.7;
      if (gap > free || Math.abs(V.y) > h + 1) continue;
      // to the side it stands on, seen from the bullet
      const t = clamp(s / SPEED * (G.hand?.drop || 1) * 0.85, 0.045, 0.3), ways = [[1, free - side_ + 0.35], [-1, free + side_ + 0.35]].sort((p, q) => p[1] - q[1]), lands = ([k, go]) => H.L.foot(o.x + ux * k * go, o.z + uz * k * go) && H.L.foot(o.x + ux * k * go * 0.5, o.z + uz * k * go * 0.5);
      const [side, go] = ways.find(lands) || ways[0];
      Object.assign(o, { hop: t, hx: ux * side * go / t, hz: uz * side * go / t, up: 2.6, late: 0 });
      life.dodged = (life.dodged || 0) + 1;
      alarm(H, to, true);
      o.st = 'run'; o.next = 12;
    }
  }

  // ---------------------------------------------------------------- birds: they sit on their seats, or fly around their home; a shot makes them fly up
  const flocks = (def.birds || []).map((b) => {
    // on: a map of footing; everybody gets a place of his own on it, those at the edge first
    if (b.on) { const L = new Ledge(b.on), all = [...L.free].sort((i, j) => (L.y(L.cx(i), L.cz(i)) - L.y(L.cx(j), L.cz(j))) * (b.high ? -1 : 0) || R() - 0.5), out = []; for (const i of all) { if (out.length >= b.n) break; const x = L.cx(i), z = L.cz(i); if (!out.some((s) => hypot(s[0] - x, s[2] - z) < (b.size || 2) * 0.8)) out.push([x, L.h[i], z, rand(-3, 3)]); } b = { ...b, seats: out }; }
    const K = cr.kinds[b.kind], F = { up: 14, ring: 40, pace: 9, beat: 3.2, glide: 0.5, size: 2, roost: 0, ...b, n0: K.names, all: [], t: rand(0, 60), wild: 0, home: new THREE.Vector3(...b.home), at: new THREE.Vector3(...b.home), r: (b.ring || 40) + 30 };
    for (let i = 0; i < b.n; i++) {
      const seat = b.seats ? b.seats[i % b.seats.length] : null, o = { i, p: new THREE.Vector3(...b.home), v: new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).multiplyScalar(F.pace), seat: seat && new THREE.Vector3(seat[0] + rand(-0.6, 0.6) * (i >= b.seats.length ? 1 : 0), seat[1], seat[2]), sits: !!seat, th: seat?.[3] ?? rand(-3, 3), ph: R() * 9, seed: R(), t: rand(0, 20), away: 0, off: new THREE.Vector3(rand(-1, 1), rand(-0.5, 0.5), rand(-1, 1)).multiplyScalar(F.ring * 0.28), roll: 0, nod: 0, beat: 0, open: 0, look: 0, a: K.zero.slice(), size: F.size * rand(0.9, 1.1) };
      if (seat) o.p.copy(o.seat); else o.p.addScaledVector(o.off, 1.5).x += rand(-10, 10);
      F.all.push(o);
    }
    return F;
  });
  const flyUp = (F, from, hard) => {
    F.wild = Math.max(F.wild, hard ? 1 : 0.6);
    for (const o of F.all) {
      const d = o.p.distanceTo(from);
      if (o.sits) { o.start = rand(0, 0.35) + Math.min(d, 80) * 0.006; o.away = rand(9, 17) + 4 * o.seed; }
      else if (hard) { V.copy(o.p).sub(from).normalize(); o.v.addScaledVector(V, F.pace * 0.7); o.v.y += F.pace * 0.35; o.away = Math.max(o.away, rand(4, 9)); }
    }
  };
  function flockStep(F, w) {
    F.t += w;
    F.wild = Math.max(0, F.wild - w * 0.16);
    const g = F.t * F.pace / F.ring * 0.75;
    F.at.set(F.home.x + Math.cos(g) * F.ring, F.home.y + F.up + Math.sin(g * 0.63) * F.up * 0.45, F.home.z + Math.sin(g) * F.ring * (F.flat ?? 0.7));
    for (const o of F.all) {
      o.t += w;
      const n = F.n0, a = o.a;
      if (o.sits) {
        if (o.start != null && (o.start -= w) <= 0) { o.start = null; o.sits = false; o.open = 0; o.v.set(rand(-1, 1) * 3, F.pace * 0.75, rand(-1, 1) * 3); def.leave?.(o, F, life); }
        else {
          // on its seat: turns its head, preens, hops around
          const k = Math.sin(o.t * 0.9 + o.seed * 30);
          o.look = damp(o.look, k > 0.3 ? 0.9 : k < -0.4 ? -0.8 : 0, 14, w);
          if (Math.sin(o.t * 0.37 + o.seed * 50) > 0.985) o.th += w * 5;
          o.open = damp(o.open, 0, 9, w);
          o.nod = damp(o.nod, F.stand ?? -0.55, 8, w); o.roll = 0;
          if (F.wade) {
            // on long legs: some steps, then the head goes down into the water for a while
            if ((o.turn_ = (o.turn_ ?? rand(0, 6)) - w) < 0) { o.turn_ = rand(3, 9); o.dine = R() < 0.62; o.to = o.dine ? null : [o.seat.x + rand(-4, 4), o.seat.z + rand(-4, 4)]; }
            const dx = o.to ? o.to[0] - o.p.x : 0, dz = o.to ? o.to[1] - o.p.z : 0, d = hypot(dx, dz), v = d > 0.4 ? 0.5 * o.size : 0;
            if (v) { o.th += clamp(wrap(Math.atan2(dx, dz) - o.th), -1.4 * w, 1.4 * w); o.p.x += Math.sin(o.th) * v * w; o.p.z += Math.cos(o.th) * v * w; }
            o.step = (o.step || 0) + v / o.size * w * 1.3; o.pace = damp(o.pace || 0, v ? 1 : 0, 6, w); o.dip = damp(o.dip || 0, o.dine && o.start == null ? 1 : 0, 2.6, w);
          }
        }
      }
      if (!o.sits) {
        o.away -= w;
        const home = o.seat && o.away < 0, to = V;
        if (F.form) {
          // a wedge behind the first one, drawn apart while they are frightened
          const sx = -Math.sin(g), sz = Math.cos(g) * (F.flat ?? 0.7), l = hypot(sx, sz) || 1, row = Math.ceil(o.i / 2), side = o.i % 2 ? 1 : -1, back = -row * 2.0 * F.size, off = row * side * 1.55 * F.size;
          to.set(F.at.x + sx / l * (back + 9 * F.size) + sz / l * off, F.at.y - row * 0.25, F.at.z + sz / l * (back + 9 * F.size) - sx / l * off).addScaledVector(o.off, F.wild * 1.3);
        } else if (home) { const d = o.p.distanceTo(o.seat); to.copy(o.seat).setY(o.seat.y + Math.min(d * 0.35, 6)); if (d < 0.5 + o.v.length() * w * 1.5) { o.sits = true; o.start = null; o.p.copy(o.seat); o.th = Math.atan2(o.v.x, o.v.z); continue; } } else to.copy(F.at).addScaledVector(o.off, 1 + F.wild).add(V2.set(Math.sin(o.t * 0.8 + o.seed * 40) * F.ring * 0.12, Math.sin(o.t * 0.6 + o.seed * 20) * F.up * 0.15, Math.cos(o.t * 0.7 + o.seed * 30) * F.ring * 0.12));
        to.sub(o.p);
        const d = to.length(), pace = F.pace * (home ? clamp(d / 9, 0.28, 1) : 0.85 + 0.4 * clamp(d / F.ring, 0, 1) + F.wild * 0.4);
        to.multiplyScalar(pace / (d + 1e-3)).sub(o.v);
        const most = F.pace * (home ? 3.2 : 1.5 + F.wild) * w, l = to.length(), y0 = o.th, vy = o.v.y;
        o.v.addScaledVector(to, Math.min(1, most / (l + 1e-6)));
        o.p.addScaledVector(o.v, w);
        const flat = hypot(o.v.x, o.v.z), low = place.ground(o.p.x, o.p.z) + 2;
        if (!home && o.p.y < low) { o.p.y = low; o.v.y = Math.abs(o.v.y) + 1; }
        if (flat > 0.4) o.th += clamp(wrap(Math.atan2(o.v.x, o.v.z) - o.th), -4 * w, 4 * w);
        const bank = w > 0 ? clamp(-wrap(o.th - y0) / w * 0.55, -1, 1) : o.roll, climb = clamp((o.v.y - vy) / (w + 1e-4) * 0.05 + o.v.y / F.pace * 1.5 + (home && d < 9 ? 1.2 : 0) + F.wild * 0.8, -0.6, 1.4);
        o.roll = damp(o.roll, bank, 5, w);
        o.nod = damp(o.nod, clamp(-Math.atan2(o.v.y, flat + 1) * 0.8, -0.9, 0.8) - (home && d < 5 ? 0.5 : 0), 6, w);
        o.beat = damp(o.beat, clamp(0.45 + climb * 0.6 - F.glide * (Math.sin(o.t * 0.7 + o.seed * 20) > -0.2 ? 1 : 0), 0.06, 1), 4, w);
        o.open = damp(o.open, 1, 12, w);
        o.look = damp(o.look, 0, 5, w);
      }
      o.ph += w * F.beat * TAU * (0.75 + 0.35 * o.beat);
      a[n.open] = a[n.openr] = Math.max(0.001, o.open); a[n.fold] = 1 - 0.75 * o.open; a[n.legs] = lerp(1, F.dangle ?? 0.05, o.open); a[n.foot] = (F.dangle ? 1.3 : 0) * o.open;
      if (F.wade && o.sits) a[n.foot] = 0.16 * Math.sin(o.step * TAU) * (o.pace || 0);
      const s = Math.sin(o.ph), up = 0.12 + 0.10 * (1 - o.beat);
      a[n.l] = up + 0.85 * s * o.beat; a[n.r] = -a[n.l]; a[n.lt] = -0.16 + 0.62 * Math.sin(o.ph - 1.0) * o.beat; a[n.rt] = -a[n.lt];
      a[n.neck] = (F.reach || 0) * o.open + (F.wade && o.sits ? (F.dip ?? 2.2) * (o.dip || 0) + 0.12 * Math.sin((o.step || 0) * TAU * 2) * (o.pace || 0) : 0); a[n.look] = o.look; a[n.tail] = -o.nod * 0.25 * o.open - 0.12 * o.roll;
    }
  }

  // ---------------------------------------------------------------- surprises
  const finds = (def.finds || []).map((f) => ({ size: 1, turn: 0, nod: 0, roll: 0, r: 3, on: true, t: 0, seen: 0, unseen: 0, looks: 0, seed: R(), ...f, p: new THREE.Vector3(...f.at), a: f.kind ? cr.kinds[f.kind].zero.slice() : [], n: f.kind ? cr.kinds[f.kind].names : {} }));
  /** 0..1: how much a point is in the middle of the scope */
  function watched(p, wide = 0.5) {
    const g = G.gun.glass();
    if (!g) return 0;
    V2.copy(p).sub(cam.position);
    const d = V2.length(), e = cam.matrixWorld.elements, c = -(V2.x * e[8] + V2.y * e[9] + V2.z * e[10]) / d;
    return sstep(g * wide, g * wide * 0.6, Math.acos(clamp(c, -1, 1)));
  }
  function inView(p, r) { return core.seen(p, r, G.gun.glass()); }

  // ---------------------------------------------------------------- something slides: a front that runs down the slope and takes along what lies there
  const slides = Array.from({ length: 6 }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3() }));
  const slopeAt = (x, z, out, e = 5) => out.set((place.ground(x + e, z) - place.ground(x - e, z)) / (2 * e), 0, (place.ground(x, z + e) - place.ground(x, z - e)) / (2 * e));
  /** rgb: colour of the dust; stone: 3 pale, 4 red, 0 none; big: metres; long: seconds */
  function slide(p, { rgb = DUST, stone = 4, big = 2.4, long = 2.6, wide = 1, soft = 0.8, fast = 1 } = {}) {
    const o = slides.find((q) => !q.on) || slides[0];
    slopeAt(p.x, p.z, V);
    const l = V.length();
    if (l < 0.25) return false;
    Object.assign(o, { on: true, t: 0, long, big, rgb, stone, wide, soft, fast, next: 0, rock: 0 });
    o.p.copy(p);
    o.v.copy(V).multiplyScalar(-4 / l);
    return true;
  }
  function slidesStep(w) {
    for (const o of slides) {
      if (!o.on) continue;
      o.t += w;
      if (o.t > o.long) { o.on = false; continue; }
      slopeAt(o.p.x, o.p.z, V);
      o.v.addScaledVector(V, -9 * w * o.fast).multiplyScalar(Math.exp(-0.55 * w));
      if (V.length() < 0.2) o.t += w * 2;
      const sp = o.v.length();
      if (sp > 22 * o.fast) o.v.multiplyScalar(22 * o.fast / sp);
      o.p.addScaledVector(o.v, w);
      const g = place.ground(o.p.x, o.p.z);
      o.p.y = Math.max(g, o.p.y - Math.max(4, sp) * 1.4 * w);
      const k = sstep(0, 0.4, o.t) * sstep(o.long, o.long * 0.6, o.t);
      if ((o.next -= w) <= 0) {
        o.next = 0.085 / tier.many;
        const s = o.big * (0.7 + 0.8 * o.t / o.long), side = (R() - 0.5) * o.wide * (2 + 5 * o.t);
        fx.blow(o.p.x - o.v.z / (sp + 1) * side, o.p.y + s * 0.35, o.p.z + o.v.x / (sp + 1) * side, o.v.x * 0.55, 1.2 + R() * 2.2, o.v.z * 0.55, s * (0.8 + R() * 0.6), s * 1.1, 1.8 + R() * 1.6, o.rgb, { alpha: o.soft * k, drag: 1.3, heat: -0.8 });
      }
      if (o.stone && (o.rock -= w) <= 0) { o.rock = 0.16; fx.scrap(o.stone, o.p.x + (R() - 0.5) * 3, o.p.y + 1, o.p.z + (R() - 0.5) * 3, o.v.x * (0.8 + R() * 0.6), 2 + R() * 4, o.v.z * (0.8 + R() * 0.6), (0.25 + R() * 0.55) * o.big * 0.42, 5); }
    }
  }

  /** a whirl of dust that wanders over a plain. o: { t, on, x, z, ... } kept by the caller */
  function whirl(o, w, { from, to, every = 45, lasts = 15, high = 22, rgb = DUST, soft = 0.5 }) {
    o.t = (o.t ?? every * 0.4) + w;
    if (o.t < every || film()) return;
    const k = (o.t - every) / lasts;
    if (k > 1) { o.t = rand(0, every * 0.4); return; }
    if ((o.next = (o.next || 0) - w) > 0) return;
    o.next = 0.10 / tier.many;
    const x = lerp(from[0], to[0], k) + 9 * Math.sin(k * 9), z = lerp(from[1], to[1], k) + 7 * Math.cos(k * 7), g = place.ground(x, z), h = R() ** 1.4, a = o.t * 9 + h * 5, r = 1 + 5 * h, full = sstep(0, 0.12, k) * sstep(1, 0.85, k);
    fx.blow(x + Math.cos(a) * r, g + 1 + h * high * full, z + Math.sin(a) * r, -Math.sin(a) * 9, 5 + 5 * h, Math.cos(a) * 9, 1.2 + 2.6 * h, 2 + 2 * h, 1.6, rgb, { alpha: soft * full * (1 - 0.6 * h), drag: 0.7 });
  }

  // ---------------------------------------------------------------- small things that whirl through the air: leaves, feathers. Shapes of def.shapes
  const loose = [];
  function shed(kind, p, n, { wide = 1.5, up = 5, out = 4, size = 2, lasts = 5, heavy = false } = {}) {
    for (let i = 0; i < Math.ceil(n * Math.min(1, tier.many)); i++) { const a = R() * TAU; loose.push({ kind, p: new THREE.Vector3(p.x + Math.cos(a) * wide * R(), p.y + R() * wide, p.z + Math.sin(a) * wide * R()), v: new THREE.Vector3(Math.cos(a) * out * R(), up * (0.4 + R()), Math.sin(a) * out * R()), t: 0, lasts: lasts * (0.7 + 0.6 * R()), seed: R(), size: size * (0.7 + 0.6 * R()), heavy, a: cr.kinds[kind].zero }); }
    if (loose.length > 40) loose.splice(0, loose.length - 40);
  }
  function looseStep(w) {
    for (let i = loose.length - 1; i >= 0; i--) {
      const o = loose[i], g = place.ground(o.p.x, o.p.z);
      if ((o.t += w) > o.lasts) { loose.splice(i, 1); continue; }
      const s = Math.sin(o.t * 5 + o.seed * 9);
      if (o.p.y < g + 0.1 && o.p.y > g - 6) { o.v.set(0, 0, 0); continue; }
      if (o.heavy) { o.v.y -= 11 * w; o.p.addScaledVector(o.v, w); if (def.meets?.(o, life)) loose.splice(i, 1); continue; }
      o.v.x += (life.wind * 0.6 + s * 2.2 - o.v.x) * Math.min(1, w * 1.8);
      o.v.z += (Math.cos(o.t * 4 + o.seed * 7) * 1.6 - o.v.z) * Math.min(1, w * 1.8);
      o.v.y += (-1.5 + s * 0.6 - o.v.y) * Math.min(1, w * 2.2);
      o.p.addScaledVector(o.v, w);
    }
  }

  // ---------------------------------------------------------------- a shower that passes over: streaks in a box of air that goes along with the camera, and a little less sun meanwhile
  let rain = null;
  if (def.rain) {
    const N = 680, g = own.keep(new THREE.InstancedBufferGeometry()), A = new Float32Array(N * 4).map(() => R());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4));
    const uFall = { value: new THREE.Vector4() }, m = own.add(new THREE.Mesh(g, own.shader({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: { uFall }, vertexShader: /* glsl */`
      in vec4 aA; uniform vec4 uFall; out vec2 vQ; out float vA_;   // uFall: way of the wind, way down, strength
      void main() {
        vec3 b = vec3(27., 17., 27.), p = mod(aA.xyz * b + vec3(uFall.x, -uFall.y, uFall.z) * (.85 + .3 * aA.w) - uCam, b) - b * .5, w = uCam + p, d = normalize(vec3(uWindR, -1., 0.)), s = normalize(cross(d, p));
        float D = length(p), r = max(.009, .75 * D * uPix); w += d * position.y * (.5 + .5 * aA.w) + s * position.x * r;
        vA_ = uFall.w * smoothstep(1.5, 3., D) * smoothstep(13.5, 8., D) * min(1., .016 / r) * .8; vQ = vec2(position.x, position.y); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`.replace('uniform vec4 uFall;', 'uniform vec4 uFall; uniform float uWindR;'), fragmentShader: 'in vec2 vQ; in float vA_; void main() { float a = (1. - vQ.x * vQ.x) * smoothstep(0., .25, vQ.y) * smoothstep(1., .6, vQ.y) * vA_; o = vec4((uAmbSky * 1.5 + uSunCol * .42 + .08) * a, a * .45); }'
    })), 12);
    m.material.uniforms.uWindR = { value: 0 };
    rain = { m, uFall, t: 0, k: 0 };
  }
  function rainStep(w) {
    const r = rain, D = def.rain, t = (r.t += w) % D.every, from = D.every - D.lasts;
    r.k = sstep(from, from + 4, t) * sstep(D.every, D.every - 5, t);
    r.uFall.value.x += life.wind * 0.9 * w; r.uFall.value.y += 24 * w;
    r.m.material.uniforms.uWindR.value = life.wind * 0.03;
  }

  // ---------------------------------------------------------------- what the rifle does
  const ear = { on: false, shots: 0, noises: [], miss: false, bang: 0 };
  const hears = (p, dist, hard) => { for (const l of [herds, flocks]) for (const H of l) ear.noises.push({ t: (l === herds ? H.mid : H.at).distanceTo(p) / 340, H, p: p.clone(), hard: hard(H) }); };
  function listen(w) {
    const s = G.gun.shot, fired = S.shots > ear.shots;
    if (S.shots !== ear.shots) ear.shots = S.shots;
    if (fired) {
      const end = s.on ? s.end : G.flight.fl?.to || s.end, noise = G.hand?.noise ?? 1;
      life.heard = 0;
      life.shots++;
      life.last.copy(end);
      dodge(EP, end);
      hears(EP, 0, (H) => { H.nerve = (H.nerve || 0) + 0.38 * noise * clamp(420 / (H.mid || H.at).distanceTo(EP), 0.35, 1.2); return false; });
      ear.miss = s.on && !s.target;
      ear.fly = s.on;
    }
    if (ear.fly && !s.on) {
      // it has landed
      ear.fly = false;
      const p = life.last;
      if (EP.distanceTo(p) < 1900) {
        hears(p, 0, (H) => (H.mid || H.at).distanceTo(p) < (H.shy || 55));
        if (ear.miss) { slopeAt(p.x, p.z, D); def.struck?.(p, D.length(), life); }
      }
    }
    // a great blast frightens everybody near it
    const b = U.uBangC.value.length();
    if (b > 3 && ear.bang < 3) { V2.set(U.uBang.value.x, U.uBang.value.y, U.uBang.value.z); hears(V2, 0, (H) => (H.mid || H.at).distanceTo(V2) < 260); }
    ear.bang = b;
    for (let i = ear.noises.length - 1; i >= 0; i--) {
      const q = ear.noises[i];
      if ((q.t -= w) > 0) continue;
      ear.noises.splice(i, 1);
      if (q.H.L) alarm(q.H, q.p, q.hard);
      else if (q.H.wild !== undefined) flyUp(q.H, q.p, q.hard);
    }
  }

  // ---------------------------------------------------------------- light that wanders in a long mission. Whoever else sets a colour keeps it: then this one stands back until the place gets its light again
  const sky = { k: 0, t: 0, of: null, mine: {}, free: true };
  function lightStep(w) {
    const L = place.light, to = def.light?.[place.lightName?.() ?? nameOf(L)];
    if (sky.of !== L) { sky.of = L; sky.mine = {}; sky.free = true; sky.t = sky.k = 0; }
    if (!to || !sky.free) return;
    if (S.t < sky.was) sky.t = 0;      // begun again
    sky.was = S.t;
    if (S.play && S.cam === 'eye') sky.t += w;
    const k = sstep(0, 1, sky.t / to.over), next = sky.t === 0 ? 0 : damp(sky.k, k, 1.5, w), wet = rain ? rain.k * (def.rain.dim ?? 0.4) : 0;
    if (Math.abs(next - sky.k) < 1e-5 && sky.k !== 0 && wet === sky.wet) return;
    sky.k = next;
    sky.wet = wet;
    for (const c in to) {
      if (c === 'over') continue;
      const u = U[c].value, m = sky.mine[c] ||= L.colours[c].clone();
      if (u.distanceToSquared(m) > 1e-7) { sky.free = false; return; }
      m.copy(L.colours[c]);
      m.x *= lerp(1, to[c][0], sky.k); m.y *= lerp(1, to[c][1], sky.k); m.z *= lerp(1, to[c][2], sky.k);
      if (wet && /SunCol|Zenith|MidSky|Horizon|HazeFar/.test(c)) m.multiplyScalar(1 - wet * (c === 'uSunCol' ? 1 : 0.35));
      u.copy(m);
    }
  }
  const names = new Map(), nameOf = (L) => { if (!names.has(L)) names.set(L, Object.keys(def.lights || {}).find((k) => def.lights[k] === L)); return names.get(L); };

  let fall = 14;
  const M3 = new THREE.Vector3();
  // the album: whoever has looked at a surprise for a second has found it (the traveller: when he waves back). G.found: ids from before (options.found of load), those are not told again
  const told = new Set();
  function discover(id, yes) { if (!yes || !S.play || S.auto || S.cam !== 'eye' || told.has(id) || G.found?.has(id)) return; told.add(id); G.emit('found', { place: place.id, id }); }
  /** w: seconds of the world */
  function step(w, wind = 0) {
    if (!(w > 0)) return;
    time += w;
    life.wind = wind;
    life.heard += w;
    listen(w);
    const ts = Math.max(S.ts || 1, 0.05), late = w / ts * Math.max(1, 0.75 / ts);      // the leap keeps time with the bullet (shotStep in gun.js), which does not slow down with the world
    for (const H of herds) { feel(H, w); for (const o of H.all) if (o.hop > 0) o.late = Math.min(o.hop, late); herdStep(H, w); }
    for (const F of flocks) flockStep(F, w);
    for (const o of finds) {
      o.t += w;
      const k = o.on && (o.r0 || o.kind) ? watched(o.mid ? M3.copy(o.p).setY(o.p.y + o.mid * o.size) : o.p, o.wide || 0.6) : 0;
      if (k > 0.4) { if (!o.seen) o.looks++; o.seen += w; o.unseen = 0; } else { o.seen = 0; o.unseen += w; }
      if (o.id) { o.eyed = k > 0.4 && o.k !== 0 && (o.rise ?? o.k_ ?? 1) > 0.55 ? (o.eyed || 0) + w / Math.max(S.ts || 1, 0.05) : 0; discover(o.id, o.waves ? o.greets : o.eyed > 0.9); }
      o.step?.(o, w, life);
    }
    slidesStep(w);
    looseStep(w);
    if (rain) rainStep(w);
    if (def.falls && S.play && (fall -= w) <= 0) {
      fall = rand(22, 48);
      const p = pick(def.falls);
      slide(V2.set(p[0], p[1], p[2]), { ...def.fall, big: (def.fall?.big || 3) * (p[3] || 1) });
    }
    def.step?.(life, w);
    lightStep(w);
  }

  const S3 = new THREE.Vector3(), SEE = new THREE.Vector3(), want = {};
  /** once a picture, after the camera is known */
  function look(glass, frame) {
    cr.begin();
    const movie = film(), per = 1 / U.uPix.value, rich = tier.near > 1, least = movie ? 9 : glass ? 3 : rich ? 2.5 : 6, much = rich ? 45 : 80;      // per: dots of the picture for one metre at one metre. least: smaller things are left out, much: larger ones get their fine shape
    for (const k in cr.kinds) want[k] = 0;
    for (const H of herds) {
      const d = H.mid.distanceTo(cam.position), dots = H.W.tall * (H.size || 1.6) * per / d;
      if (dots < least || movie && def.still || !core.seen(H.mid, H.r, glass)) continue;
      if (dots > much && !movie) want[H.kind] = 1;
      for (const o of H.all) {
        if (o.sunk > 0.98) continue;
        const s = o.size;
        S3.set(o.x + Math.sin(o.th) * o.sunk * s * 1.6, o.y + (o.h || 0) - o.sunk * o.sunk * s * 1.9, o.z + Math.cos(o.th) * o.sunk * s * 1.6);
        if (!core.seen(SEE.copy(S3).setY(S3.y + s * 0.6), s * 1.3, glass)) continue;
        H.W.pose(o, o.a, H.names);
        const cs = Math.sin(o.th), cc = Math.cos(o.th), lean = H.W.pose === quad || H.W.pose === crawl ? 0.8 : 0.1, along = o.sx * cs + o.sz * cc, across = o.sx * cc - o.sz * cs;
        cr.add(H.kind, S3.x, S3.y + (o.dy || 0) * s, S3.z, s, o.th, (o.nodB || 0) - Math.atan(along) * lean + o.sunk * 0.8, (o.rollB || 0) + Math.atan(across) * lean * 0.5, o.seed, o.a);
        if (!o.sunk && !(H.W === WAYS.meerkat && o.run > 0.6)) cr.spot(o.x, o.y, o.z, H.W.long * s * (1 - 0.3 * o.sit), H.W.wide * s * (1 - Math.min(0.6, (o.h || 0) * 0.3)), o.th, o.sx, o.sz);
      }
    }
    for (const F of flocks) {
      const d = F.at.distanceTo(cam.position), dots = F.size * 0.6 * per / d;
      if (dots < least * 0.45 || movie && def.still) continue;
      if (dots > much * 0.7 && !movie) want[F.kind] = 1;
      for (const o of F.all) {
        if (!core.seen(o.p, o.size * 1.2, glass)) continue;
        cr.add(F.kind, o.p.x, o.p.y, o.p.z, o.size, o.th, o.nod, o.roll, o.seed, o.a);
        if (F.wade && o.sits) cr.spot(o.p.x, o.p.y, o.p.z, 0.30 * o.size, 0.16 * o.size, o.th);
      }
    }
    for (const o of finds) {
      if (!o.on || !o.kind || o.k === 0 || movie && !o.far) continue;
      const dots = o.size * per / o.p.distanceTo(cam.position);
      if (dots < (glass ? 2 : rich ? 3 : 7) || !core.seen(SEE.copy(o.p).setY(o.p.y + (o.mid || 0) * o.size), o.r * o.size, glass)) continue;
      if (dots > much * 0.55) want[o.kind] = 1;
      cr.add(o.kind, o.p.x, o.p.y, o.p.z, o.size, o.turn, o.nod, o.roll, o.seed, o.a);
      o.more?.(o, cr, life);
      if (o.spot) cr.spot(o.p.x, o.p.y, o.p.z, o.spot[0] * o.size, o.spot[1] * o.size, o.turn);
    }
    for (const o of loose) { const f = Math.min(1, (o.lasts - o.t) * 2); cr.add(o.kind, o.p.x, o.p.y, o.p.z, o.size * f, o.seed * 6 + o.t * (o.seed - 0.5) * 6, Math.sin(o.t * 4 + o.seed * 9) * 1.1, Math.cos(o.t * 3 + o.seed * 5) * 0.9, o.seed, o.a); }
    if (rain) { rain.m.visible = rain.k > 0.01 && !movie; rain.uFall.value.w = rain.k * (glass ? 0.35 : 1); rain.m.geometry.instanceCount = Math.round(680 * Math.min(1, tier.many) * (glass ? 0.3 : 1)); }
    def.look?.(life, glass, frame);
    cr.end(want);
  }
  Object.assign(life, { herds, flocks, finds, sky, rain, step, look, alarm, flyUp, dispose() { own.dispose(); }, bytes: own.bytes });
  { const was = place.own.bytes; place.own.bytes = () => was() + own.bytes(); }      // counted with the place (debug.stats)
  // one step, so that everybody has a place
  for (const H of herds) herdStep(H, 0.001);
  return life;
}
