// The rope between joined mirrors, for any bay whose model file has `pulley`: a wooden rim round the foot of each mirror, and a rope that runs round both of them, straight or crossed, with
// small flags on it. Rope and flags are driven by the angles of the mirrors alone, so what one sees is always what the rules do (pairs.js). A bay calls makePairLook(api) in its things().
//
// The rope is one closed line: straight across to the second wheel, round its far side, back, and round the first. `loopAt` in the shader finds any place on it, for the rope and for the flags.
import { damp } from './tools.js';

const MOST = 4, FLAGS = 24, SEG = 104, SIDES = 5, FOOT = -1.40, GROOVE = 1.05;         // FOOT: height of the rope under the middle of the mirror, GROOVE: radius of the wheel, both for a mirror of size 1
/** Colours of the pairs: rope light, flags. Two pairs in one puzzle never look alike. */
const TINTS = [[[0.86, 0.17, 0.10], [0.95, 0.80, 0.58]], [[0.06, 0.40, 0.42], [0.95, 0.80, 0.58]], [[0.90, 0.50, 0.08], [0.42, 0.14, 0.44]], [[0.42, 0.14, 0.44], [0.95, 0.80, 0.58]]];

const LOOP = /* glsl */`
attribute vec4 iA, iB, iC, iD; attribute vec3 iE;   // iA, iB: the two wheels (x, y, z, radius). iC: 1 straight or -1 crossed (and beyond 1: how deep it hangs, for every metre), how far the rope has run, how hard it swings, warm light on it. iD: colour, how many flags. iE: second colour
float total(out float al, out float len) { float L = length(iB.xz - iA.xz); al = acos(clamp((iC.x > 0. ? iA.w - iB.w : iA.w + iB.w) / L, -1., 1.)); len = sqrt(max(L * L - pow(iC.x > 0. ? iA.w - iB.w : iA.w + iB.w, 2.), .01)); return 2. * len + (iC.x > 0. ? 2. * al : 6.28318 - 2. * al) * iB.w + (6.28318 - 2. * al) * iA.w; }
// s: metres along the rope. dir: which way it runs there. free: 1 in the open, 0 on a wheel
vec3 loopAt(float s, out vec3 dir, out float free) {
  float al, len, all = total(al, len); s = mod(s, all); vec2 u = normalize(iB.xz - iA.xz), n = vec2(-u.y, u.x); float w = iC.x, arcB = (w > 0. ? 2. * al : 6.28318 - 2. * al) * iB.w; vec2 p, d; float y;
  #define RIM(a) (u * cos(a) + n * sin(a))
  vec2 a1 = iA.xz + iA.w * RIM(al), b1 = iB.xz + iB.w * (w > 0. ? RIM(al) : -RIM(al)), a2 = iA.xz + iA.w * RIM(-al), b2 = iB.xz + iB.w * (w > 0. ? RIM(-al) : -RIM(-al)); free = 0.;
  if (s < len) { float k = s / len; p = mix(a1, b1, k); d = b1 - a1; y = mix(iA.y, iB.y, k); free = 4. * k * (1. - k); y += w < 0. ? .055 * free : 0.; }
  else if (s < len + arcB) { float k = (s - len) / iB.w, a = w > 0. ? al - k : al - 3.14159 + k; p = iB.xz + iB.w * RIM(a); d = (w > 0. ? -1. : 1.) * (-u * sin(a) + n * cos(a)); y = iB.y; }
  else if (s < 2. * len + arcB) { float k = (s - len - arcB) / len; p = mix(b2, a2, k); d = a2 - b2; y = mix(iB.y, iA.y, k); free = 4. * k * (1. - k); y -= w < 0. ? .055 * free : 0.; }
  else { float k = (s - 2. * len - arcB) / iA.w, a = -al - k; p = iA.xz + iA.w * RIM(a); d = u * sin(a) - n * cos(a); y = iA.y; }
  y -= free * ((.019 + abs(iC.x) - 1.) * len + iC.z * .10 * sin(uTime * 31. + s * .7)) ; p += vec2(-d.y, d.x) / max(length(d), 1e-4) * free * iC.z * .07 * sin(uTime * 27. + s); dir = normalize(vec3(d.x, 0., d.y)); return vec3(p.x, y, p.y);
}`;

export function makePairLook(api) {
  const { THREE, G, bay, look, sink, prop, mat, live, keep, geos, scene, brassMat } = api, COMMON = G.HILL_FRAG.split('\nvarying')[0], wheel = prop('pulley', brassMat, 12), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const at = { iA: live(MOST, 4), iB: live(MOST, 4), iC: live(MOST, 4), iD: live(MOST, 4), iE: live(MOST, 3) }, make = (pos, extra, idx, vert, frag, o = {}) => { const g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); for (const k in extra) g.setAttribute(k, extra[k]); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(idx); g.instanceCount = 0; geos.push(g); const m = new THREE.Mesh(g, mat(COMMON + LOOP + vert, COMMON + frag, o)); m.renderOrder = 5; m.frustumCulled = false; scene.add(m); return g; };
  const LIGHT = /* glsl */`uniform vec3 uMoonDir;
#ifndef DARK
#define DARK 0.
#endif
vec3 lit(vec3 alb, vec3 N, vec3 p) { vec4 l = lightAt(p.xz); l /= 1. + .75 * max(luma(l.rgb), l.a * .5); float up = N.y * .5 + .5; vec3 L = mix(vec3(.13, .10, .16), vec3(.30, .29, .48), up) * (1. - .5 * DARK) + MOON * (.55 * smoothstep(-.3, 1., dot(N, uMoonDir)) + .22) + l.rgb * .55 + vec3(1., .56, .26) * l.a * .32; return alb * L / (1. + .17 * luma(L)); }`;
  const pos = [], idx = []; for (let i = 0; i <= SEG; i++) for (let j = 0; j < SIDES; j++) pos.push(i / SEG, j / SIDES, 0); for (let i = 0; i < SEG; i++) for (let j = 0; j < SIDES; j++) { const a = i * SIDES + j, b = i * SIDES + (j + 1) % SIDES; idx.push(a, b, b + SIDES, a, b + SIDES, a + SIDES); }
  const rope = make(pos, {}, idx, `varying vec3 vP, vN; varying vec4 vC; varying float vS;
    void main() { float al, len, all = total(al, len), s = position.x * all, free; vec3 d, p = loopAt(s, d, free), side = vec3(-d.z, 0., d.x); float a = position.y * 6.28318, r = .060 * iA.w * (1. + .35 * iC.w); vN = side * cos(a) + vec3(0., 1., 0.) * sin(a); vP = p + vN * r; vS = (s - iC.y) * 5.2 + position.y; vC = vec4(iD.rgb, iC.w); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
  LIGHT + `varying vec3 vP, vN; varying vec4 vC; varying float vS; void main() { vec3 N = normalize(vN); float strand = abs(fract(vS) - .5) * 2.; vec3 alb = mix(vec3(1., .86, .58), vC.rgb, .16) * (.60 + .55 * strand); N = normalize(N + vec3(0., (strand - .5) * .5, 0.)); vec3 c = lit(alb, N, vP) * 1.15 + alb * .10 + mix(vec3(1., .72, .34), vC.rgb, .3) * vC.a * (.09 + .34 * graze(N, normalize(cameraPosition - vP), 1.5)); gl_FragColor = vec4(air(c, vP, .3), 1.); }`);
  // flags: small two-part pennants, all hanging on the same line; position.z is the number of the flag
  const fp = [], fi = []; for (let f = 0; f < FLAGS; f++) { const o = fp.length / 3; fp.push(-1, 0, f, 1, 0, f, -0.62, 0.5, f, 0.62, 0.5, f, 0, 1, f); fi.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 4); }
  const flags = make(fp, {}, fi, `varying vec3 vP, vN; varying vec4 vC; varying float vH;
    void main() { float al, len, all = total(al, len), n = iD.w, s = position.z / n * all + iC.y, free; vec3 d, p = loopAt(s, d, free); float size = .46 * iA.w * step(position.z, n - .5) * mix(.55, 1., smoothstep(0., .25, free)), h = position.y, blow = sin(uTime * 3.1 + position.z * 1.9 + p.x) * .5 + .5; vec3 down = normalize(vec3(.26 + .22 * blow, -1., .16 + .10 * sin(uTime * 2.3 + position.z)));
      vP = p + d * position.x * size * .50 + down * h * size * 1.25 + vec3(.06, 0., .10) * h * h * sin(uTime * 5. + position.z * 2.3) * size - vec3(0., .035, 0.); vN = normalize(cross(d, down)); vC = vec4(mod(position.z, 2.) < .5 ? iD.rgb : iE, iC.w); vH = h; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
  LIGHT + `varying vec3 vP, vN; varying vec4 vC; varying float vH; void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; vec3 c = lit(vC.rgb, N, vP) + vC.rgb * .16 + vC.rgb * MOON * .35 * pow(max(dot(-V, uMoonDir), 0.), 2.) + vC.rgb * vC.a * .8; gl_FragColor = vec4(air(c, vP, .3), 1.); }`, { side: THREE.DoubleSide });
  let ropes = [];

  return {
    arrange() {
      ropes = []; const { pairs } = bay.lay.puzzle; wheel.count = 0; rope.instanceCount = flags.instanceCount = Math.min(MOST, pairs.length); const seen = new Set();
      pairs.slice(0, MOST).forEach(([a, b, way = 1, sag = 0], i) => { const A = bay.mirrors[a], B = bay.mirrors[b], L = Math.hypot(A.x - B.x, A.z - B.z); ropes.push({ a: A, b: B, way: way * (1.001 + sag), i, glow: 0, pluck: 0, flags: Math.min(FLAGS, 2 * Math.round((2 * L + 9) / 1.75 / 2)) }); for (const m of [A, B]) if (!seen.has(m)) { seen.add(m); m.wheel = wheel.count++; } });
      for (const r of ropes) { const [c, d] = TINTS[r.i]; at.iD.setXYZW(r.i, ...c, r.flags); at.iE.setXYZ(r.i, ...d); } at.iD.needsUpdate = at.iE.needsUpdate = true;
    },
    move(t, dt) {
      if (!ropes.length) return; const hand = bay.ropes || [];
      for (const r of ropes) {
        const { a, b, i } = r, own = hand[i], low = Math.max(sink(a), sink(b)), hot = Math.max(a.glow, b.glow, a.chosen, b.chosen, a.touch * 0.8, b.touch * 0.8); r.glow = damp(r.glow, hot, 9, dt); if (own?.pluck) { r.pluck = 1; own.pluck = 0; } r.pluck = damp(r.pluck, Math.min(0.35, Math.abs(a.vel) * 0.10), r.pluck > 0.3 ? 2.6 : 5, dt);
        at.iA.setXYZW(i, a.x, a.y + FOOT * a.size - low, a.z, GROOVE * a.size); at.iB.setXYZW(i, b.x, b.y + FOOT * b.size - low, b.z, GROOVE * b.size); at.iC.setXYZW(i, r.way, -a.angle * GROOVE * a.size, r.pluck, r.glow);
      }
      for (const m of bay.mirrors) if (m.wheel !== undefined && m.joined) { const s = m.size; wheel.setMatrixAt(m.wheel, M.compose(P.set(m.x, m.y + FOOT * s - sink(m), m.z), Q.setFromAxisAngle(Y, Math.PI / 2 - m.angle), S.setScalar(s))); wheel.geometry.attributes.aInst.setXY(m.wheel, 0.30 * Math.max(m.glow, m.chosen, m.touch), 0); }
      at.iA.needsUpdate = at.iB.needsUpdate = at.iC.needsUpdate = true; wheel.instanceMatrix.needsUpdate = true; wheel.geometry.attributes.aInst.needsUpdate = true;
    },
  };
}
