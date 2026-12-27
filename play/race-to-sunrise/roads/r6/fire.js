// r6, Fire mountain: everything that flies and burns. Ropes of lava that arch over the bridge, fountains, falling bombs with their smoke, embers and ash in the air.
// All of it is moved by the graphics card from a few numbers: where it starts, how fast, and how many seconds ago.
import * as THREE from 'three';
import { V3, rng, glf } from '../../util.js';
import { AT } from './shape.js';
import { FIRE } from './glsl.js';
import { BOMBS, FLY } from './live.js';

/** Arches of lava over the bridge: metre, side it starts on, how far out it starts and lands, metres over the road at its highest, when it starts (metres before the car gets there). */
export const ARCHES = [{ s: 2812, side: 1, a: 44, b: 40, top: 14.5, lead: 250 }, { s: 2868, side: -1, a: 40, b: 46, top: 16, lead: 240 }, { s: 2922, side: 1, a: 48, b: 38, top: 13.5, lead: 235 }, { s: 2974, side: -1, a: 42, b: 44, top: 16.5, lead: 235 }, { s: 3034, side: 1, a: 45, b: 45, top: 14.5, lead: 250 }, { s: 3088, side: -1, a: 46, b: 40, top: 17, lead: 260 }];
/** Fountains: metre, side, height; the first three stand behind the river, the others in the lake of the crater. */
export const FOUNTAINS = [[292, 58, 21], [452, 62, 28], [606, 58, 23], [2840, 82, 44], [2925, -92, 50], [3050, 96, 40], [3105, -120, 56], [3170, -150, 44], [2770, -62, 36]];
const STRANDS = 3, CROWN = 7, EACH = 84;                              // CROWN: ropes that stand over the mountain when it answers
const ropeVS = (all, smoke) => /* glsl */`
in vec4 iA, iB, iC; uniform float uRope[${all}]; uniform vec4 uBase; out vec4 vQ; out vec3 vP; out float vT;       // iA: start, seconds of its way. iB: end, height. iC: number, radius, seed, 0 rope 1 bomb
void main() {
  float t = uRope[int(iC.x)], T = iA.w, x = position.x, u, r, head = t / T; vec3 a = iA.xyz + uBase.xyz, b = iB.xyz + uBase.xyz; vP = vec3(0.); vQ = vec4(0.); vT = t; gl_Position = vec4(2., 2., 2., 1.); vH = 1.; if (t < 0. || (iC.w < .5 && t > 900.)) return;
  if (iC.w > .5) { ${smoke ? 'u = x * min(head, 1.); float old = t - u * T; if (t > T + 2.6) return; r = iC.y * (1.1 + old * 2.6); vQ.z = smoothstep(2.6, .2, old) * smoothstep(.0, .3, u) * smoothstep(0., .25, old);' : 'if (head > 1.) return; float len = .30 * (1. - x) * (1. - x); u = head - len; if (u < 0.) u = 0.; float back = len * length(b - a) / iC.y; r = iC.y * (back < 1. ? sqrt(max(1. - (1. - back) * (1. - back), 0.)) : mix(1., .12, smoothstep(1., 30., back))); vQ.z = x;'} }
  else { u = x; float front = min(head, 1.); if (u > front) u = front; r = iC.y * (.62 + 1.15 * u) * smoothstep(1., .93, u / max(front, .02)) * (.55 + .45 * smoothstep(0., .12, u)); vQ.z = u; }
  vec3 p = mix(a, b, u); p.y += iB.w * 4. * u * (1. - u); vec3 d = b - a; d.y += iB.w * 4. * (1. - 2. * u); d = normalize(d); vec3 e = normalize(uCam - p), sd = normalize(cross(d, e) + 1e-5);
  ${smoke ? 'p += vec3(sin(u * 19. + iC.z * 9.), sin(u * 13. + iC.z * 5.), cos(u * 17. + iC.z)) * r * .25;' : 'p += (sin(u * 21. + iC.z * 40. - t * 5.) * sd + cos(u * 17. + iC.z * 23. - t * 4.) * vec3(0., 1., 0.)) * r * .30 * step(iC.w, .5);'} p += sd * position.y * r; vP = p; vQ.x = u * length(b - a) / uBase.w; vQ.y = position.y; vQ.w = iC.z; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const ROPE_FS = FIRE + /* glsl */`
uniform vec4 uBase; in vec4 vQ; in vec3 vP; in float vT; in float vH; out vec4 o;
void main() {
  float y = vQ.y, u = vQ.z, flow = vQ.x - vT * 21. / sqrt(uBase.w), a = texture(uNoise, vec2(flow / 15. + vQ.w * 3., y * .11 + vQ.w)).r, b = texture(uNoise, vec2(flow / 4.6 + vQ.w, y * .23 + .4)).r, c = texture(uCrust, vec2(flow / 13. + vQ.w, y * .10 + vQ.w * 5.)).g, body = a * .62 + b * .38, edge = 1. - y * y;
  if (body + edge * .42 < mix(.46, .74, u * u)) discard; float t = .62 + .34 * sqrt(max(edge, 0.)) + (a - .5) * .5 - .20 * u - .22 * smoothstep(.10, .5, c) * (.4 + u); o = vec4(sane(haze(hot(t) * 1.15, vec3(0.), vP)), 1.);
}`;
const BOMB_FS = FIRE + /* glsl */`
in vec4 vQ; in vec3 vP; in float vT; in float vH; out vec4 o;
void main() { float x = vQ.z, e = 1. - vQ.y * vQ.y, n = texture(uNoise, vec2(vQ.x * .11 - vT * 1.9, vQ.y * .3)).r, k = x * x, c = smoothstep(.75, 1., x); vec3 g = hot(.42 + .62 * k * e + .3 * (n - .5)) * e * mix(k * smoothstep(.25, .6, n + x * .5), 1., c); o = vec4(sane(g) * 1.3, c * e * .9); }`;
const SMOKE_FS = FIRE + /* glsl */`
in vec4 vQ; in vec3 vP; in float vT; in float vH; out vec4 o;
void main() { float e = 1. - vQ.y * vQ.y, n = texture(uNoise, vec2(vQ.x * .021 + vQ.w, vQ.y * .16 + vT * .05)).r * .6 + texture(uNoise, vec2(vQ.x * .06, vQ.y * .4 - vT * .09)).r * .4, a = e * e * smoothstep(.34, .68, n + e * .18) * vQ.z * .62; vec3 c = uAmb * .22 + vec3(.030, .019, .016) + fire(vP, vec3(0., -.6, 0.)) * .16; o = vec4(haze(c, vec3(0.), vP) * a, a); }`;

const dropVS = (all) => /* glsl */`
in vec4 iR; in float iE; uniform float uNow; uniform vec4 uJet[${all}], uJetV[${all}], uJetK[${all}]; out vec2 vQ; out vec3 vC;  // uJet: from where, seconds since it began. uJetV: speed, seconds a drop lives. uJetK: spread, size, seconds it goes on, brightness
${FIRE.slice(FIRE.indexOf('/** Colour of lava'), FIRE.indexOf('/** Light of lava'))}
void main() {
  int e = int(iE); vec4 J = uJet[e], v = uJetV[e], K = uJetK[e]; vQ = position.xy; vC = vec3(0.); gl_Position = vec4(2., 2., 2., 1.); vH = 1.; float L = v.w, q = J.w - iR.x * L; if (J.w < 0. || q < 0. || K.w <= 0.) return; float n = floor(q / L), age = q - n * L; if (J.w - age > K.z) return;
  vec4 h = fract(iR * vec4(1., 7.13, 3.77, 5.31) + n * vec4(.0, .377, .619, .823)); float sp = length(v.xyz), a = h.y * 6.2831853, z = h.z * 2. - 1.; vec3 w = v.xyz * (.78 + .34 * h.w) + vec3(cos(a) * sqrt(1. - z * z), z * .55, sin(a) * sqrt(1. - z * z)) * sp * K.x * (.35 + .65 * h.x), p = J.xyz + w * age; p.y -= 4.9 * age * age; w.y -= 9.8 * age; if (p.y < J.y - 6. && w.y < 0.) return;
  float D = length(p - uCam), size = max(K.y * (.45 + .9 * iR.z * iR.z), D * .00115), hot_ = 1. - age / L; vec3 d = normalize(w), sd = normalize(cross(d, normalize(uCam - p)) + 1e-5); p += sd * position.x * size + d * position.y * (size + length(w) * .020); vC = hot(.44 + .56 * hot_ * (.75 + .4 * h.w)) * K.w * smoothstep(1., .82, age / L) * (.55 + .45 * sin(uNow * 17. * iR.w + iR.y * 40.) * step(.6, iR.w)); vec4 c = projectionMatrix * viewMatrix * vec4(p, 1.); gl_Position = c; vC *= exp(-D * uHaze.x * .35);
}`;
const DROP_FS = 'in vec2 vQ; in vec3 vC; in float vH; out vec4 o; void main() { float r = dot(vQ, vQ); if (r > 1.) discard; float k = 1. - r; o = vec4(vC * k * k, k * k * k * .55); }';

const ASH_VS = /* glsl */`
in vec4 iR; uniform vec3 uGo, uShow; uniform float uAsh, uNow; out vec2 vQ; out vec4 vC;
void main() {
  vec3 box = vec3(24., 11., 24.), drift = vec3(uNow * 1.1 + sin(uNow * .7 + iR.x * 40.) * .6, -uNow * (.55 + .6 * iR.y), uNow * .5 + cos(uNow * .9 + iR.z * 40.) * .6), p = (fract(iR.xyz + (drift - uCam - uWrap.yxz * vec3(1., 0., 1.)) / box) - .5) * box; float D = length(p), glow = step(.80, iR.w), size = (.007 + .010 * iR.y) * mix(1., .55, glow), k = smoothstep(12., 7., D) * smoothstep(2.2, 5.0, D) * uAsh; vQ = position.xy; vec3 e = p / max(D, .01), v = uGo * .0042, d = v + vec3(0., .004, 0.); float l = length(d); d /= l; vec3 sd = normalize(cross(d, e) + 1e-5);
  p += uCam + sd * position.x * size + d * position.y * (size + l); vC = vec4(mix(uAmb * 1.5 + vec3(.05, .03, .025), vec3(6.5, 1.7, .22) * uShow.x, glow), mix(.55, 1., glow) * k * size / (size + l * .55)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); vH = 1.; if (k <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`;
const ASH_FS = 'in vec2 vQ; in vec4 vC; in float vH; out vec4 o; void main() { float r = dot(vQ, vQ); if (r > 1.) discard; float a = vC.a * (1. - r); o = vec4(vC.rgb * a, a * .8); }';

/** What burns on r6. arches: ropes over the road, or free ones with from and to: [x, y, z] and height; fountains: [metre, side, height, foot?]; shows: which of them are lit at metre s. */
const SET = { arches: ARCHES, fountains: FOUNTAINS, bombs: BOMBS, fly: FLY, ropes: (s) => (s > 2300 && s < 3500) || s < 700, lit: (i, s) => (FOUNTAINS[i][0] < 1000 ? s < FOUNTAINS[i][0] + 30 : s > 2300 && s < 3500) };
export function buildFire(place, { put, keep, material, uniforms, ADD, OVER }, set = SET) {
  const { arches: ARCHES, fountains: FOUNTAINS, bombs: BOMBS, fly: FLY } = set, NA = ARCHES.length, NF = FOUNTAINS.length, NB = BOMBS.length, SLOT = { arch: 0, fountain: NA, bomb: NA + NF, peak: NA + NF + NB, all: NA + NF + NB + 3 }, ROPE_VS = (smoke) => ropeVS(NA + NF + NB + CROWN, smoke), DROP_VS = dropVS(SLOT.all);       // SLOT: numbers of the emitters: arches, fountains, bombs, top of the mountain
  const { course } = place, land = place.landscape, r = rng(61), U = { ...uniforms, uBase: { value: new THREE.Vector4(0, 0, 0, 1) }, uRope: { value: new Float32Array(NA + NF + NB + CROWN).fill(-9) }, uJet: { value: Array.from({ length: SLOT.all }, () => new THREE.Vector4(0, 0, 0, -9)) }, uJetV: { value: Array.from({ length: SLOT.all }, () => new THREE.Vector4(0, 1, 0, 4)) }, uJetK: { value: Array.from({ length: SLOT.all }, () => new THREE.Vector4(0.2, 0.1, 1e9, 0)) }, uGo: { value: new V3() }, uAsh: { value: 1 } }, TWO = { side: THREE.DoubleSide }, at = (s, lat) => { const q = course.row(s, {}); return [q.x + Math.cos(q.th) * lat, q.y, q.z + Math.sin(q.th) * lat, q.th]; };
  const strip = (n) => { const g = keep(new THREE.InstancedBufferGeometry()), P = [], I = []; for (let i = 0; i <= n; i++) P.push(i / n, -1, 0, i / n, 1, 0); for (let i = 0; i < n; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; }, fill = (g, list) => { for (const [k, w] of [['iA', 4], ['iB', 4], ['iC', 4]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((q) => q[k])), w)); g.instanceCount = list.length; return g; };

  // --- ropes: every arch and every fountain is three strands
  const ropes = [], jet = (i, x, y, z, vx, vy, vz, L, spread, size, bright, dur = 1e9) => { U.uJet.value[i].set(x, y, z, -9); U.uJetV.value[i].set(vx, vy, vz, L); U.uJetK.value[i].set(spread, size, dur, bright); };
  ARCHES.forEach((q, i) => { const a = q.from || at(q.s, q.side * q.a), b = q.to || at(q.s + 6, -q.side * q.b), y = q.from ? a[1] : land.lake - 0.5, y1 = q.to ? b[1] : y, H = q.high || a[1] + q.top - y, T = 2 * Math.sqrt(2 * H / 9.8); for (let k = 0; k < STRANDS; k++) { const j = () => (r() - 0.5) * 7 * (k ? 1 : 0); ropes.push({ iA: [a[0] + j() * 0.2, y, a[2] + j() * 0.2, T], iB: [b[0] + j(), y1, b[2] + j(), H * (k ? 0.90 + r() * 0.14 : 1)], iC: [i, (k ? 0.42 + r() * 0.2 : 0.95) * (q.thick || 1), r(), 0] }); } jet(SLOT.arch + i, a[0], y, a[2], (b[0] - a[0]) / T, 4.9 * T, (b[2] - a[2]) / T, T, 0.10, 0.16, 1.0); });
  FOUNTAINS.forEach(([s, lat, H, foot], i) => { const a = at(s, lat), y = foot ?? (s < 1000 ? land.height(a[0], a[2], s, lat) - 0.5 : land.lake - 0.5), T = 2 * Math.sqrt(2 * H / 9.8); for (let k = 0; k < STRANDS; k++) { const an = k * 2.1 + r(), d = 5 + r() * 5; ropes.push({ iA: [a[0], y, a[2], T], iB: [a[0] + Math.cos(an) * d, y, a[2] + Math.sin(an) * d, H * (k ? 0.62 + r() * 0.3 : 1)], iC: [NA + i, k ? 0.8 : 1.3, r(), 0] }); } jet(SLOT.fountain + i, a[0], y, a[2], 0, 4.9 * T, 0, T, 0.17, 0.22, 1.1); });
  const ropeM = put(fill(strip(44), ropes), material(ROPE_VS(false), ROPE_FS, U, TWO), 5.5, false);

  // --- bombs: they come from the side of the mountain, out of the dark
  const bombs = BOMBS.map((b, i) => { const q = at(b.s, b.lat), dx = land.peak.x - q[0], dz = land.peak.z - q[2], l = Math.hypot(dx, dz), y = q[1]; U.uBomb.value[i].set(q[0], q[2], -9, b.wide / 2); U.uBombR.value[i].set(b.s, b.lat, b.half, y); if (b.up) { jet(SLOT.bomb + i, q[0], y - 0.4, q[2], 0, 11.5, 0, 2.4, 0.30, 0.10, 1.5); return { iA: [q[0], y - 0.6, q[2], 1.7], iB: [q[0] + 1.2, y - 0.6, q[2] + 1.2, b.up], iC: [NA + NF + i, 0.75, r(), 0] }; } if (b.drip) { jet(SLOT.bomb + i, q[0], y + 7.4, q[2], 0, -2, 0, 1.15, 0.5, 0.10, 1.3); return { iA: [q[0], y + 7.6, q[2], 0.9], iB: [q[0], y - 0.4, q[2], 0], iC: [NA + NF + i, 0.55, r(), 0] }; }
    jet(SLOT.bomb + i, q[0], y + 0.4, q[2], 0, 13, 0, 2.0, 0.85, 0.12, 1.8, 0.45); return { iA: [q[0] + dx / l * 250 + (r() - 0.5) * 90, y + 150, q[2] + dz / l * 250 + (r() - 0.5) * 90, FLY], iB: [q[0], y + 0.8, q[2], 16], iC: [NA + NF + i, 1.9, r(), 1] }; }), flying = bombs.filter((b) => b.iC[3] > 0);
  const dripM = put(fill(strip(16), bombs.filter((b) => b.iC[3] < 1)), material(ROPE_VS(false), ROPE_FS, U, TWO), 5.6, false), bombM = put(fill(strip(40), flying), material(ROPE_VS(false), BOMB_FS, U, { ...ADD, ...TWO, blendDst: THREE.OneMinusSrcAlphaFactor }), 13, false), smokeM = put(fill(strip(30), flying), material(ROPE_VS(true), SMOKE_FS, U, { ...OVER, ...TWO }), 12.5, false);

  // --- the crown: long ropes of fire that rise from the top when it answers at the line. Their numbers count from the top of the mountain.
  const crownU = { ...U, uBase: { value: new THREE.Vector4(0, 0, 0, 13) } }, crown = []; for (let i = 0; i < CROWN; i++) { const a = i / CROWN * Math.PI * 2 + 0.4, far = 230 + r() * 260, H = 230 + r() * 230; for (let k = 0; k < 2; k++) crown.push({ iA: [Math.cos(a) * 20, 0, Math.sin(a) * 20, 7 + r() * 2], iB: [Math.cos(a + k * 0.1) * far, -190 - r() * 60, Math.sin(a + k * 0.1) * far, H * (k ? 0.88 : 1)], iC: [NA + NF + NB + i, k ? 8 : 14, r(), 0] }); }
  const crownM = put(fill(strip(44), crown), material(ROPE_VS(false), ROPE_FS, crownU, TWO), 8.5, true); crownM.visible = false;

  // --- drops of lava
  const quad = keep(new THREE.PlaneGeometry(2, 2)), cloud = (n, extra) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); const R = new Float32Array(n * 4); for (let i = 0; i < R.length; i++) R[i] = r(); g.setAttribute('iR', new THREE.InstancedBufferAttribute(R, 4)); if (extra) { const E = new Float32Array(n); for (let i = 0; i < n; i++) E[i] = extra(i); g.setAttribute('iE', new THREE.InstancedBufferAttribute(E, 1)); } g.instanceCount = n; return g; };
  const dropM = put(cloud(SLOT.all * EACH, (i) => Math.floor(i / EACH)), material(DROP_VS, DROP_FS, U, { ...ADD, ...TWO, blendDst: THREE.OneMinusSrcAlphaFactor }), 13.5, false), ashM = put(cloud(520), material(ASH_VS, ASH_FS, U, { ...OVER, ...TWO }), 16, false);
  const start = ARCHES.map(() => -1), last = new V3(), fresh = { on: true };

  return { U, SLOT, dropM, ashM, jet,
    /** The crown over the mountain. E: seconds since it broke out. */
    crown(E, x, y, z) { crownM.visible = E > 0; if (E <= 0) return; crownU.uBase.value.set(x, y, z, 13); for (let i = 0; i < CROWN; i++) U.uRope.value[NA + NF + NB + i] = Math.max(-1, E - 0.15 - ((i * 3) % CROWN) * 0.42); },
    /** t: the clock of the pictures, h: seconds passed (slower in slow motion), s: metre of the car, since: (i) seconds since bomb i, peak: seconds since the mountain broke out (or less than 0). */
    move(t, h, s, since, cam, rate) {
      const R = U.uRope.value, J = U.uJet.value, by = set.ropes(s); ropeM.visible = by; for (let i = 0; i < NA; i++) { const q = ARCHES[i]; if (q.from) { R[i] = J[i].w = by ? 14 + t % 700 + i * 1.7 : -9; continue; } if (s < q.s - q.lead - 40 || s > q.s + 500) start[i] = -1; else if (start[i] < 0) start[i] = s > q.s - q.lead + 6 && s < q.s - 30 ? t - 1.6 : s > q.s - q.lead ? t : -1; R[i] = J[i].w = start[i] < 0 ? -9 : t - start[i]; if (start[i] < 0) R[i] = -9; }
      for (let i = 0; i < NF; i++) { R[NA + i] = J[NA + i].w = set.lit(i, s) ? 20 + t % 700 + i * 3 : -9; } let any = false, drip = false;
      for (let i = 0; i < NB; i++) { const b = BOMBS[i], near = s > b.s - 620 && s < b.s + 60, d = near ? since(i) : -9; if (b.drip) { const on = d > -0.9 && d < 2.4; R[NA + NF + i] = on ? (d < 0 ? d + 0.9 : 20 + d) : -9; J[SLOT.bomb + i].w = near ? t % 700 + 5 : -9; U.uJetK.value[SLOT.bomb + i].w = on ? 1.4 : 0.35; drip ||= on; U.uBomb.value[i].z = near ? (d < 0 ? d : Math.min(d, 1.4) + Math.max(0, d - 2.2) * 3) : -9; continue; } R[NA + NF + i] = near ? d + FLY : -9; any ||= near; J[SLOT.bomb + i].w = near && d > 0 ? d : -9; U.uBomb.value[i].z = near ? d : -9; }
      bombM.visible = smokeM.visible = any; dripM.visible = drip; if (fresh.on || h <= 0) { fresh.on = false; } else { const k = Math.min(1, h * 12); U.uGo.value.x += ((cam.x - last.x) / h * rate - U.uGo.value.x) * k; U.uGo.value.y += ((cam.y - last.y) / h * rate - U.uGo.value.y) * k; U.uGo.value.z += ((cam.z - last.z) / h * rate - U.uGo.value.z) * k; if (U.uGo.value.lengthSq() > 14400) U.uGo.value.setLength(120); } last.copy(cam);
    } };
}
export { AT, glf };
