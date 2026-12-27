// Everything made of light: beams, soft sprites, and what the two maps from above show (glows on the water, rings).
// All of it is written fresh every frame into fixed buffers, so nothing is created while playing.
import { ADD } from './painter.js';
import { clamp, ease } from './tools.js';

const BEAMS = 28, SPRITES = 2400, SPOTS = 72, RINGS = 48;
export const SOFT = 0, MOTE = 1, FLARE = 2, MIST = 3, RING = 4, DIAL = 5;           // kinds of sprites

export function makeFx({ painter, mat, mesh, keep, G }) {
  const { THREE, quad } = painter, add = ADD(THREE), live = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const cards = (attributes) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); for (const k in attributes) g.setAttribute(k, attributes[k]); g.instanceCount = 0; return g; };
  const topView = 'uniform vec4 uMap; vec4 top(vec2 p) { return vec4((p - uMap.xy) / uMap.zw * 2. - 1., 0., 1.); }\n';

  const A = live(BEAMS, 3), B = live(BEAMS, 3), C = live(BEAMS, 3), D = live(BEAMS, 4), E = live(BEAMS, 1), beamGeo = cards({ iA: A, iB: B, iC: C, iD: D, iE: E }); let beams = 0;
  mesh(beamGeo, mat(G.BEAM_VERT, G.BEAM_FRAG, { ...add, side: THREE.DoubleSide }), 11);
  const P = live(SPRITES, 4), Q = live(SPRITES, 4), spriteGeo = cards({ iPos: P, iCol: Q }); let sprites = 0;
  mesh(spriteGeo, mat(G.SPRITE_VERT, G.SPRITE_FRAG, { ...add, side: THREE.DoubleSide }), 12);

  // ── seen from above ──
  const flat = new THREE.Scene(), rings = new THREE.Scene(), put = (scene, g, vert, frag) => { const m = new THREE.Mesh(g, mat(topView + vert, frag, { ...add, depthTest: false })); m.frustumCulled = false; scene.add(m); };
  put(flat, beamGeo, `attribute vec3 iA, iB, iC; attribute vec4 iD; attribute float iE; varying vec2 vQ; varying vec3 vC, vEnd; varying float vL;
    void main() { vec2 a = iA.xz, b = iB.xz; float full = length(iB - iA), l = length(b - a); vec2 d = (b - a) / max(l, .001); float t0 = iD.y / full * l, t1 = iD.z / full * l; vL = t1 - t0; vEnd = vec3(floor(iE) * .1 - t0, fract(iE) * 1.0102, 0.);
      float u = position.x > 0. ? vL + 5. : -5.; vQ = vec2(u, position.y * 5.); vec2 p = a + d * (t0 + u) + vec2(-d.y, d.x) * vQ.y; float y = mix(iA.y, iB.y, clamp((t0 + u) / l, 0., 1.)); vC = iC * iD.x * step(.01, vL) * exp(-max(y - 3., 0.) * .32); gl_Position = top(p); }`,
  'varying vec2 vQ; varying vec3 vC, vEnd; varying float vL; void main() { float o = max(max(-vQ.x, vQ.x - vL), 0.), d = length(vec2(o, vQ.y)); gl_FragColor = vec4(vC * (.62 / (1. + d * d * 1.5) + .10 * exp(-d)) * smoothstep(5., 2., d) * (1. - vEnd.y * smoothstep(vEnd.x, vEnd.x + 4.5, vQ.x)), 0.); }');
  const S = live(SPOTS, 4), T = live(SPOTS, 4), spotGeo = cards({ iS: S, iT: T }); let spots = 0;
  put(flat, spotGeo, 'attribute vec4 iS, iT; varying vec2 vQ; varying vec4 vT; void main() { vQ = position.xy; vT = iT * iS.w; gl_Position = top(iS.xy + position.xy * iS.z); }', 'varying vec2 vQ; varying vec4 vT; void main() { float r = length(vQ); gl_FragColor = vT * smoothstep(1., .55, r) / (1. + r * r * 16.); }');
  const R = live(RINGS, 4), ringGeo = cards({ iS: R }), ring = [];
  put(rings, ringGeo, 'attribute vec4 iS; varying vec2 vQ; varying vec2 vK; void main() { float w = iS.z + 1.4; vQ = position.xy * w; vK = iS.zw; gl_Position = top(iS.xy + vQ); }',
    'varying vec2 vQ; varying vec2 vK; void main() { float r = length(vQ), d = r - vK.x, w = .34 + vK.x * .05; gl_FragColor = vec4(vQ / max(r, .05) * cos(d * 5.2) * exp(-d * d / (w * w)) * vK.y * smoothstep(0., .4, r), 0., 1.); }');

  const sparks = [], fx = {
    flat, rings, sparks, get sprites() { return sprites; }, ringCount: () => ring.length,
    begin() { beams = sprites = spots = 0; },
    /** tail and head: which stretch of the way from a to b shines. dye: number of its colour, for the signs that float in it (0: none). from, spent: behind that many metres the light is spent, 0..1: it fades away over four and a half metres. */
    beam(ax, ay, az, bx, by, bz, tint, power, tail, head, width = 1, dye = 0, from = 0, spent = 0) { if (beams >= BEAMS) return; E.setX(beams, Math.floor(from * 10) + Math.min(0.99, spent * 0.99)); A.setXYZ(beams, ax, ay, az); B.setXYZ(beams, bx, by, bz); C.setXYZ(beams, tint[0], tint[1], tint[2]); D.setXYZW(beams++, power, tail, head, width + 4 * dye); },
    sprite(x, y, z, size, c, k, kind, turn = 0) { if (sprites >= SPRITES || k < 0.002) return; const p = P.array, q = Q.array, i = sprites++ * 4; p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = size; q[i] = c[0] * k; q[i + 1] = c[1] * k; q[i + 2] = c[2] * k; q[i + 3] = kind + clamp(turn, 0, 0.99); },
    /** Warm light on the water and the stones around a place. */
    spot(x, z, r, k) { if (spots < SPOTS && k > 0.003) { T.setXYZW(spots, 0, 0, 0, 1); S.setXYZW(spots++, x, z, r, k); } },
    /** The same in colour. */
    glow(x, z, r, c, k) { if (spots < SPOTS && k > 0.003) { T.setXYZW(spots, c[0], c[1], c[2], 0); S.setXYZW(spots++, x, z, r, k); } },
    /** A ring that runs outwards on the water. */
    ripple(x, z, power = 0.5, r = 0.1, speed = 1.7, life = 3.2, wait = 0) { if (ring.length >= RINGS) ring.shift(); ring.push({ x, z, power, r, speed, life, age: -wait }); },
    spark(x, y, z, vx, vy, vz, life, size, c, fall, drag = 0.4) { if (sparks.length < 400) sparks.push({ x, y, z, vx, vy, vz, age: 0, life, size, c, fall, drag }); },
    update(dt) {
      for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.age += dt; if (p.age > p.life || p.y < 0) { sparks[i] = sparks[sparks.length - 1]; sparks.pop(); continue; } const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.fall * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; fx.sprite(p.x, p.y, p.z, p.size * 2.2, p.c, 1.6 * (1 - p.age / p.life), MOTE); }
      for (let i = ring.length - 1; i >= 0; i--) { const r = ring[i]; r.age += dt; if (r.age > r.life) { ring.splice(i, 1); continue; } if (r.age > 0) r.r += r.speed * dt; }
      for (let i = 0; i < ring.length; i++) { const r = ring[i]; R.setXYZW(i, r.x, r.z, r.r, r.age < 0 ? 0 : r.power * ease(r.age / 0.15) * (1 - r.age / r.life) ** 1.6); }
    },
    end() {
      beamGeo.instanceCount = beams; spriteGeo.instanceCount = sprites; spotGeo.instanceCount = spots; ringGeo.instanceCount = ring.length;
      for (const [a, n] of [[A, beams], [B, beams], [C, beams], [D, beams], [E, beams], [P, sprites], [Q, sprites], [S, spots], [T, spots], [R, ring.length]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); if (n) a.needsUpdate = true; }
    },
    clear() { ring.length = sparks.length = 0; },
  };
  return fx;
}
