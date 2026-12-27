// The snow storm over the frozen sound at night (chapter sound-night), and what the snowflakes become after the last puzzle: the Great Bear and her cub, made of light, walking through the sky.
// Every flake is one small card whose way is worked out in the vertex shader; the same flakes later fly up and take their places in the bears.
import { TAU, clamp, damp, ease, lerp, random } from './tools.js';

/** How strong the storm is in s21 to s40: it rises, sleeps, comes back stronger, and is at its worst just before the end. */
const FORCE = [0.22, 0.35, 0.50, 0.60, 0.62, 0.50, 0.35, 0.22, 0.30, 0.45, 0.60, 0.70, 0.55, 0.35, 0.25, 0.45, 0.65, 0.85, 1.0, 0.9];
const GREAT = 700, SMALL = 440, FLAKES = 2000, CUB = 0.42;                                              // CUB: size of the little one, of the great one

/** The bear as points of light, seen from the side, walking to the right; feet at y = 0, about 11 long. -> [x, y, z, part, tone] with part 0 body, 1 head and neck, 2..5 legs (hind, fore; far, near). */
export function bearPoints(count, seed = 5) {
  const rnd = random(seed), along = (pts, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const s = i / n * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(s)), f = s - k, g = f * f * (3 - 2 * f); return pts[k].map((v, j) => lerp(v, pts[k + 1][j], j === 2 ? g : f)); });
  const body = along([[-4.5, 3.4, 1.0], [-3.7, 3.7, 1.55], [-2.2, 3.85, 1.74], [-0.4, 3.62, 1.62], [1.3, 3.7, 1.55], [2.5, 3.85, 1.18]]), neck = along([[2.0, 4.0, 1.12], [3.2, 4.1, 0.86], [4.1, 4.15, 0.70], [4.7, 4.02, 0.60], [5.4, 3.72, 0.40], [5.95, 3.52, 0.26]]), ears = [[3.95, 4.88, 0.24], [4.30, 4.86, 0.21]], tail = [[-5.35, 3.15, 0.26]];
  const leg = (x, fore) => (fore ? along([[x, 3.2, 1.05], [x + 0.1, 1.7, 0.76], [x + 0.02, 0.66, 0.60], [x + 0.18, 0.42, 0.42], [x + 0.74, 0.28, 0.28]], 30) : along([[x, 3.1, 1.40], [x + 0.30, 1.75, 0.88], [x - 0.12, 0.72, 0.60], [x + 0.06, 0.42, 0.42], [x + 0.66, 0.28, 0.28]], 30));
  const groups = [[body, 0], [tail, 0], [neck, 1], [ears, 1], [leg(-3.75, false), 2], [leg(2.15, true), 3], [leg(-3.35, false), 4], [leg(1.65, true), 5]], still = [...body, ...neck, ...ears, ...tail], inside = (x, y, list, by) => list.some(([a, b, r]) => Math.hypot(x - a, y - b) < r - by), rim = [], fill = [];
  for (const [list, part] of groups) for (const [x, y, r] of list) for (let k = 0; k < 44; k++) {
    const a = rnd() * TAU, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r, z = part > 3 ? 0.7 : part > 1 ? -0.7 : 0; if (py < 0.02) continue;
    if (!inside(px, py, list, 0.03) && !inside(px, py, still, part > 1 ? 0.25 : 0.03)) rim.push([px, py, z, part, 0.75 + 0.25 * rnd()]); if (k < 3 && part !== 2 && part !== 3) { const q = Math.sqrt(rnd()) * 0.85; fill.push([x + Math.cos(a) * r * q, y + Math.sin(a) * r * q, z + (rnd() - 0.5) * r, part, 0.18 + 0.30 * rnd()]); } }
  // evenly: always the point that is farthest from those already taken would be slow, so drop what lies too close
  const out = [], take = (list, n, gap) => { let left = n; for (let g = gap; left > 0 && g > 0.02; g *= 0.82) for (let i = list.length - 1; i >= 0 && left > 0; i--) { const p = list[i]; if (out.every((q) => q[3] !== p[3] || Math.hypot(q[0] - p[0], q[1] - p[1]) > g)) { out.push(p); list.splice(i, 1); left--; } } }; const mix = (l) => l.map((p) => [rnd(), p]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  out.push([4.62, 4.22, 0.3, 1, 2.6], [5.98, 3.55, 0.1, 1, 2.2]); for (const [x, y, part] of [[4.12, 5.1, 1], [2.4, 5.0, 0], [-0.4, 5.22, 0], [-2.3, 5.58, 0], [-4.7, 4.35, 0], [-5.5, 3.2, 0], [0.4, 2.1, 0], [2.6, 0.2, 5], [2.9, 0.2, 3], [-2.6, 0.2, 4], [-3.0, 0.2, 2]]) out.push([x, y, 0, part, 2.3]); take(mix(rim), Math.round(count * 0.72), 0.30); take(mix(fill), count - out.length, 0.6); return out.slice(0, count);                   // eye and nose first: they are the brightest
}

export const stormShaders = (COMMON) => ({
  FLAKE_VERT: COMMON + /* glsl */`
attribute vec4 iS, iT; attribute vec3 iU;      // iS: place in the box of air, number. iT: place in the bear, part. iU: brightness there, when it sets off, which bear
uniform vec4 uWindNow, uBear; uniform vec3 uGait;   // uWindNow: speed to the right, speed of falling, how long the streaks are, how far the flakes have become stars. uBear: where she stands, her size. uGait: where in her step, how long her steps, how far she lowers her head
varying vec2 vQ; varying vec3 vC; varying float vStar;
vec2 turn(vec2 p, vec2 at, float a) { float c = cos(a), s = sin(a); p -= at; return vec2(p.x * c - p.y * s, p.x * s + p.y * c) + at; }
void main() {
  float k = iS.w, t = uTime, form = uWindNow.w; vec3 box = vec3(54., 21., 46.), p;
  p.x = cameraPosition.x + (fract(iS.x + uBlow.x * (.80 + .4 * k) / box.x) - .5) * box.x; p.y = fract(iS.y - uBlow.y * (.75 + .5 * fract(k * 7.)) / box.y) * box.y - .3; p.z = cameraPosition.z - 2.5 - fract(iS.z + t * .004) * box.z;
  p.x += sin(t * (.6 + k) + k * 60.) * .35; p.y += sin(t * (.8 + k * .5) + k * 90.) * .25;
  float shown = smoothstep(uSnow * 1.05 + .02, uSnow * 1.05 - .06, k) * smoothstep(2.5, 7., distance(p, cameraPosition));
  // its place in the bear
  bool cub = iU.z > .5; float s = uBear.w * (cub ? ${CUB.toFixed(2)} : 1.), w = uGait.x * (cub ? 1.7 : 1.) + (cub ? 1.3 : 0.), part = iT.w; vec2 b = iT.xy;
  if (part > 1.5) { bool fore = part == 3. || part == 5.; float off = part == 2. ? 0. : part == 3. ? 1.57 : part == 4. ? 3.14 : 4.71, a = w + off, swing = sin(a) * .40 * uGait.y, bend = max(0., cos(a)) * (fore ? -.75 : .55) * uGait.y; vec2 knee = fore ? vec2(iT.w > 4. ? 1.75 : 2.25, 1.7) : vec2(iT.w > 3. ? -3.05 : -3.45, 1.75), hip = fore ? vec2(iT.w > 4. ? 1.65 : 2.15, 3.3) : vec2(iT.w > 3. ? -3.35 : -3.75, 3.3); if (b.y < knee.y) b = turn(b, knee, bend * smoothstep(knee.y, knee.y - .5, b.y)); b = turn(b, hip, swing * smoothstep(3.6, 2.6, b.y)); }
  if (part == 1.) b = turn(b, vec2(2.4, 4.0), (-.05 + .05 * sin(w * 2. + 1.) * uGait.y - uGait.z * (cub ? -.35 : 1.)) * smoothstep(2.0, 3.6, b.x)); b.y += .10 * sin(w * 2.) * uGait.y + .05 * sin(t * 1.3) * (1. - uGait.y);
  vec3 star = uBear.xyz + vec3(b * s, iT.z * s); if (cub) star.x -= uBear.w * mix(8.6, 6.4, 1. - uGait.y); float e = clamp(form * 1.7 - iU.y * .7, 0., 1.); e = e * e * (3. - 2. * e);
  float arc = sin(e * 3.1416); vec3 q = mix(p, star, e) + vec3(sin(k * 40. + e * 7.) * 16., 10., cos(k * 40. + e * 7.) * 9.) * arc; float d = distance(q, cameraPosition), size = mix((.036 + .060 * fract(k * 13.) * fract(k * 13.)) * (1. + .35 * uSnow), (.34 + .40 * iU.x) * uBear.w / 7. * (cub ? .72 : 1.), e * e), px = max(size, d * .0011);
  // streaks lie along the wind
  vec2 dir = normalize(vec2(uWindNow.x, -uWindNow.y) + 1e-4), side = vec2(-dir.y, dir.x); float len = 1. + uWindNow.z * (1. - e); vec4 v = viewMatrix * vec4(q, 1.); v.xy += (dir * position.x * len + side * position.y) * px * 2.4;
  vec4 l = lightAt(p.xz); vec3 near = l.rgb * .9 + vec3(1., .62, .30) * l.a * .7; near /= 1. + .8 * luma(near); float twinkle = .72 + .28 * sin(t * (1.5 + 3. * k) + k * 70.);
  vec3 flake = (vec3(.20, .27, .36) + uAurA * .10 + near * exp(-abs(p.y - 3.) * .4)) * (.62 + .30 * uSnow), lit = mix(vec3(.62, .86, 1.), mix(uAurA, uAurB, .5 + .5 * sin(k * 30.)) * .5 + .5, .5) * iU.x * twinkle * 1.35;
  vC = mix(flake * shown * min(1., pow(size / px, 1.5)) / (1. + .25 * (len - 1.)), lit * (1. + 2.2 * arc) * min(1., size / px), smoothstep(0., .25, form) * max(e, .15 * smoothstep(0., .3, form))); if (form < .001 && shown < .01) vC = vec3(0.); vQ = position.xy; vStar = e; gl_Position = (uClip > -1. && form < .001) || (form < .001 && shown < .01) ? vec4(2., 2., 2., 1.) : projectionMatrix * v;           // nobody sees flakes in the mirror of the ice, only the bears
}`,
  FLAKE_FRAG: COMMON + /* glsl */`
varying vec2 vQ; varying vec3 vC; varying float vStar;
void main() { float r = dot(vQ, vQ); if (r > 1.) discard; float a = mix(exp(-r * 4.5) * (1. - r), exp(-r * 30.) * 2.6 + exp(-r * 7.) * .34 * (1. - r), vStar); gl_FragColor = vec4(vC * a, 1.); }`,
});

/** api: from place.js. -> { arrange(level), move(t, dt), calm, bears } */
export function makeStorm(api, hear) {
  const { THREE, painter, bay, mat, mesh, keep, G } = api, { U, quad } = painter, rnd = random(83), V4 = THREE.Vector4; Object.assign(U, { uSnow: { value: 0 }, uBlow: { value: new THREE.Vector2() }, uWindNow: { value: new V4(1, 1, 0, 0) }, uBear: { value: new V4(0, 40, -230, 7) }, uGait: { value: new THREE.Vector3() } });
  const great = bearPoints(GREAT), small = bearPoints(SMALL, 9).map(([x, y, z, part, tone]) => (part === 1 ? [(x - 2.4) * 1.12 + 2.2, (y - 4) * 1.28 + 4.05, z, part, tone] : [x * 0.92, y > 2.6 ? (y - 2.6) * 1.10 + 2.6 : y, z, part, tone])), /* the little one: a larger head, a rounder back */ S = [], T = [], P = [], order = Array.from({ length: FLAKES }, (_, i) => i).map((i) => [rnd(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  for (const i of order) { const cub = i >= GREAT, p = i >= GREAT + SMALL ? [0, 4, 0, 0, 0] : cub ? small[i - GREAT] : great[i];             /* more flakes than stars: the rest goes out */ S.push(rnd(), rnd(), rnd(), S.length / 4 / FLAKES); T.push(p[0], p[1], p[2], p[3]); P.push(p[4], clamp(0.15 + 0.6 * (p[0] + 5.4) / 11.4 + 0.25 * rnd()) * (cub ? 0.75 : 0.7) + (cub ? 0.25 : 0), cub ? 1 : 0); }
  const g = keep(new THREE.InstancedBufferGeometry()), buffer = (a, k) => new THREE.InstancedBufferAttribute(new Float32Array(a), k); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('iS', buffer(S, 4)); g.setAttribute('iT', buffer(T, 4)); g.setAttribute('iU', buffer(P, 3)); g.instanceCount = 0;
  const cards = mesh(g, mat(G.FLAKE_VERT, G.FLAKE_FRAG, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide }), 12.5); cards.visible = false;
  let force = 0, on = false; const storm = {
    /** What the reward asks for: hush 0..1 (the wind holds its breath), form 0..1 (flakes become stars), walk 0..1, bow 0..1 (she looks down to us), x: how far she has come. */
    want: { hush: 0, form: 0, walk: 1, bow: 0, x: 0 }, get on() { return on; }, get force() { return force; },
    arrange(level) { on = level.mood === 'tide'; force = on ? FORCE[+(/^s(\d+)$/.exec(level.id)?.[1] ?? 24) - 21] ?? 0.5 : 0; storm.rest(); },
    rest() { Object.assign(storm.want, { hush: 0, form: 0, walk: 1, bow: 0, x: 0 }); U.uWindNow.value.w = 0; },
    move(t, dt) {
      const w = storm.want, v = U.uWindNow.value, gust = 0.72 + 0.28 * Math.sin(t * 0.31) * Math.sin(t * 0.13 + 1) + 0.12 * Math.sin(t * 0.9), here = force * (1 - w.hush), snow = Math.max(force * (1 - 0.35 * w.hush), w.form > 0 ? 0.6 * (1 - w.form) : 0); U.uSnow.value = damp(U.uSnow.value, w.form > 0.02 ? 0 : snow * (w.hush > 0.5 ? 0.45 : 1), w.hush > 0 ? 0.9 : 0.7, dt); U.uWind.value = damp(U.uWind.value, here * gust * 0.62, 1.2, dt);
      v.x = damp(v.x, (1.2 + 15 * here * gust) * (1 - 0.96 * w.hush), w.hush ? 1.3 : 0.9, dt); v.y = damp(v.y, (1.3 + 1.6 * here) * (1 - 0.97 * w.hush), 1.3, dt); v.z = damp(v.z, 5.5 * here * gust, 1.6, dt); v.w = w.form; const b = U.uBlow.value; b.x += v.x * dt; b.y += v.y * dt;
      cards.visible = on || w.form > 0; const most = Math.round(FLAKES * Math.min(1, 0.22 + 0.48 * painter.tier.motes)); g.instanceCount = w.form > 0 ? FLAKES : most; const L = bay.lay.plan.bear, G_ = U.uGait.value; G_.x += dt * 1.55 * (0.15 + 0.85 * w.walk); G_.y = damp(G_.y, w.walk, 1.6, dt); G_.z = damp(G_.z, w.bow * 0.34, 1.4, dt); U.uBear.value.set(L[0] + w.x, L[1] + 0.8 * Math.sin(t * 0.5), L[2], L[3]);
      if (on || storm.sang) { storm.sang = on; hear.loop?.('blizzard', on ? (0.05 + 0.40 * force * gust) * (1 - w.hush) : 0, 1.2); }
    },
    dispose() { U.uWind.value = 0; U.uSnow.value = 0; },
  };
  return storm;
}
