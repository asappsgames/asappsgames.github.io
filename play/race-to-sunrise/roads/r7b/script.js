// Light, sights and sounds of r7b by metres of its street: from the deep night on the water to the sunrise in the hills. And its own moment: the lanterns of paper that rise from market and church square all night long.
import * as THREE from 'three';
import { V3, clamp, lin, sstep, rng, keyed } from '../../util.js';
import { TOWN } from '../r7/glsl.js';
import { NOW } from '../r7/live.js';
import { AT, CUT } from './shape.js';

const night = {
  uSkyTop: lin('#050a20', 0.8), uSkyMid: lin('#0c1740', 0.88), uSkyHor: lin('#22346c', 0.95), uSkySun: lin('#3a4a80', 0.95), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0, 0, 0), uCloudAmb: lin('#1a2446', 0.3),
  uHazeA: lin('#263470', 0.55), uHazeB: lin('#4a3450', 0.5), uAmb: lin('#4a5cac', 0.64), density: 0.0010, height: 60, far: 0.75,
};
const lane = { ...night, uHazeA: lin('#3a3660', 0.42), uHazeB: lin('#5a3c3c', 0.36), uAmb: lin('#5058a0', 0.58), density: 0.0034, height: 30, far: 0.2 };
const blue = {
  ...night, uSkyTop: lin('#0c1a4c', 0.9), uSkyMid: lin('#1e3a80', 0.95), uSkyHor: lin('#4a6cb0', 0.95), uSkySun: lin('#8c80ac', 1.0), uCloudAmb: lin('#2c3c78', 0.42), uHazeA: lin('#34508c', 0.6), uHazeB: lin('#4a4880', 0.55), uAmb: lin('#5a70c4', 0.92), density: 0.0013, height: 60, far: 0.8,
};
const violet = {
  uSkyTop: lin('#1a2c6c', 0.92), uSkyMid: lin('#4a4f9c', 0.95), uSkyHor: lin('#9474a8', 0.95), uSkySun: lin('#e08c80', 1.05), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(1.1, 0.34, 0.30), uCloudAmb: lin('#4a4e94', 0.5),
  uHazeA: lin('#645c98', 0.56), uHazeB: lin('#6c5490', 0.52), uAmb: lin('#6a70bc', 0.98), density: 0.0016, height: 60, far: 0.7,
};
const under = { ...lane, uHazeA: lin('#a06a34', 0.14), uHazeB: lin('#8a5228', 0.13), uAmb: lin('#6a5650', 0.36), density: 0.003, height: 900, far: 0 };
const rose = {
  uSkyTop: lin('#24407e', 0.95), uSkyMid: lin('#6e74b4', 1.0), uSkyHor: lin('#c48c9c', 1.0), uSkySun: lin('#ffa060', 1.35), uSunCol: new V3(0.9, 0.32, 0.12), uCloudLit: new V3(2.6, 0.84, 0.42), uCloudAmb: lin('#6a68a8', 0.62),
  uHazeA: lin('#a07c9c', 0.68), uHazeB: lin('#8c74a0', 0.62), uAmb: lin('#8088c4', 1.06), density: 0.0016, height: 50, far: 0.75,
};
const first = {
  uSkyTop: lin('#3a64ac', 1.0), uSkyMid: lin('#98a0cc', 1.05), uSkyHor: lin('#f0b08c', 1.08), uSkySun: lin('#ffb052', 1.95), uSunCol: new V3(4.6, 2.0, 0.66), uCloudLit: new V3(3.5, 1.4, 0.62), uCloudAmb: lin('#8a86b8', 0.7),
  uHazeA: lin('#e8a47c', 0.95), uHazeB: lin('#c49494', 0.88), uAmb: lin('#8e92c4', 1.10), density: 0.00062, height: 50, far: 0.95,
};
const gold = {
  uSkyTop: lin('#3f78c0', 1.0), uSkyMid: lin('#9ab0d8', 1.02), uSkyHor: lin('#f4bc88', 1.06), uSkySun: lin('#ffb04c', 1.95), uSunCol: new V3(5.4, 2.55, 0.86), uCloudLit: new V3(3.8, 1.7, 0.76), uCloudAmb: lin('#a09cc0', 0.75),
  uHazeA: lin('#eab07c', 0.98), uHazeB: lin('#c8a090', 0.88), uAmb: lin('#989cc8', 1.14), density: 0.00042, height: 50, far: 1,
};
export const LOOKS = [night, lane, blue, violet, under, rose, first, gold], KEYS = [[0, 0], [AT.quay3 - 20, 0], [AT.nets + 20, 0.8], [AT.stairs, 1], [AT.top, 1.5], [AT.roofs + 60, 1.9], [AT.ramp, 2.2], [AT.land, 2.7], [AT.squareTurn + 40, 3], [AT.tunnel - 4, 3.1], [AT.tunnel + 26, 4], [AT.out - 44, 4], [AT.out + 6, 5], [AT.quiet, 5.05], [AT.palace, 5.5], [AT.palace + 120, 5.95], [AT.arch + 20, 6.2], [AT.gate + 220, 6.8], [AT.finish, 7]];
export const SCRIPT = {
  sun: [[AT.quietTurn, 0], [AT.oven + 40, 0.35], [AT.palace + 20, 0.8], [AT.arch - 40, 1]], high: [[AT.quiet, 86], [AT.palace, 74], [AT.palace + 140, 68], [AT.arch - 40, 60], [AT.arch + 60, 40]], slope: [[AT.quiet, 0.34], [AT.palace, 0.36], [AT.arch, 0.30], [AT.gate + 120, 0.10], [AT.finish, 0.12]],
  lit: [[AT.lip, 1], [AT.out, 0.92], [AT.quiet, 0.7], [AT.palace + 40, 0.4], [AT.arch + 40, 0.14]], cloud: [[AT.roofs, 0], [AT.lip, 0.4], [AT.tunnel, 0.7], [AT.out, 0.9], [AT.palace, 1]], disc: [[AT.palace, 0.5], [AT.palace + 120, 1]], dust: [[AT.palace, 0], [AT.palace + 60, 0.9], [AT.arch, 0.4], [AT.arch + 40, 0]],
};
export const FIRE = [[AT.oven, new V3(4.0, 1.2, 0.44)], [AT.palace + 100, new V3(5.0, 1.7, 0.56)], [AT.arch, new V3(5.0, 1.9, 0.64)], [AT.gate + 200, new V3(5.0, 2.2, 0.80)], [AT.finish, new V3(5.0, 2.4, 0.92)]];
export const shows = (s) => ({ sea: s < AT.tunnel, far: s < AT.porch, hills: s > AT.oven + 40, reach: s > AT.arch - 300 ? 1200 : s > AT.top - 30 && s < AT.roofs3 ? 700 : 640 });
export const walls = (s) => ((s > AT.nets && s < AT.stairs) || (s > AT.hall && s < AT.arch) ? 1 : s > AT.footTurn && s < AT.ramp ? 0.5 : 0), rough = (s) => (s < AT.quay3Turn ? 0.5 : s > AT.arch ? 0.6 : 1);
export function hear(place, s, by) {
  if (by(56) || by(AT.quay + 24)) place.say('r7-gulls', { volume: 0.4 }); if (by(AT.lip - 40) || by(AT.squareTurn + 30) || by(AT.porch)) place.say('r7-bell', { volume: 0.8 }); if (by(AT.needle - 60)) place.hint?.('narrow'); if (by(AT.needle + 60)) place.hintDone?.('narrow');
  if (by(CUT.from - 150)) place.hint?.('roofs'); if (by(CUT.from + 30)) place.hintDone?.('roofs');
}

/* ------------------------------------------------------------------ the paper lanterns: one body, hundreds of places, nothing to remember. iA where it was let go and at which moment of its journey it is now; iB speed upwards, size, a number of its own, how high it goes */
const PAPER_VS = /* glsl */`
in vec2 aKey; in vec4 iA, iB; uniform vec3 uPaper; out vec3 vP; out vec4 vG;
void main() {
  float P = iB.w / iB.x, f = fract(uTime / P + iA.w), h = f * iB.w, a = iB.z * 40.; vec3 c = iA.xyz + vec3(.30 * h + 1.6 * sin(h * .06 + a), h, .10 * h * sin(a) + 1.6 * cos(h * .05 + a * 1.7)); float D = max(length(c - uCam), 1.), px = D * uPaper.x, S = iB.y * smoothstep(0., .015, f) * smoothstep(1., .93, f), S2 = max(S, px * smoothstep(0., .02, f) * smoothstep(1., .93, f));
  float sw = sin(uTime * .8 + a) * .14; vec3 p = position * S2; p.x += p.y * sw; vP = c + p; vG = vec4(aKey.y, pow(clamp(S / max(S2, 1e-3), 0., 1.), .75), .82 + .18 * sin(uTime * (5. + 3. * iB.z) + a) * sin(uTime * 2.3 + a), smoothstep(.8, 1., f)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); vH = 1.; if (S2 < 1e-3) gl_Position = vec4(2., 2., 2., 1.);
}`;
const PAPER_FS = TOWN + 'out vec4 o;\n' + /* glsl */`in vec3 vP; in vec4 vG; uniform vec3 uPaper; void main() { float b = vG.x; vec3 c = mix(vec3(5.2, 2.05, .46), vec3(1.75, .36, .055), smoothstep(.0, .95, b)) * vG.y * vG.z * uPaper.y * (1. - .7 * vG.w); o = vec4(sane(haze(vec3(.02) * uAmb, c, vP)), 1.); }`;

/* the windows and street lamps of the town as one sees them from the water: points that never get smaller than a pixel. Close by they give way to the real lamps */
const GLOW_VS = /* glsl */`in vec4 aGlow; uniform float uGlowPx; uniform float uLit; out vec3 vC; void main() { vec4 v = viewMatrix * vec4(position, 1.); float D = length(v.xyz), px = uGlowPx * aGlow.x * 620. / D; vC = mix(vec3(1.0, .46, .13), vec3(1.0, .72, .38), aGlow.y) * uLit * smoothstep(150., 330., D) * (1.5 + 1.1 * aGlow.x) * min(1., px * px * .3) * (.86 + .14 * sin(uTime * 2. + aGlow.y * 90.)); gl_PointSize = clamp(px, 1.8, 9.) * 1.6; gl_Position = projectionMatrix * v; vH = 1.; }`, GLOW_FS = /* glsl */`in vec3 vC; out vec4 o; void main() { float r = length(gl_PointCoord * 2. - 1.); o = vec4(vC * smoothstep(1., .15, r), 0.); }`;

export function more(place, { put, keep, mat, many, own, props }) {
  const T = place.town, r = rng(2412), L = [], H = own.hollow, let_go = (x, y, z, high, k = 1) => L.push([x, y, z, r(), (1.3 + 1.1 * r()) * k, 0.95 + 0.5 * r(), r(), high * (0.8 + 0.4 * r())]), C = place.plain, q = {};
  for (let i = 0; i < 84; i++) { const b = (r() < 0.5 ? -1 : 1) * (9 + 26 * r()), [x, z] = H.at(6 + (H.long - 12) * r(), b); let_go(x, H.y + 1.5, z, 150); }                                      // from the market: the car flies through them
  for (let i = 0; i < 62; i++) { const b = (r() < 0.5 ? -1 : 1) * (7.5 + 17 * r()), [x, z] = H.at(10 + (H.long - 14) * r(), b); let_go(x, H.y + 1.5, z, 44, 0.6); }                                                          // these hang around the height of the flight
  const ax = C.axes(AT.squareTurn), y = own.square[2]; for (let i = 0; i < 130; i++) { const t = r() * 6.283, R = 62 * Math.sqrt(r()), [x, z] = ax.at(Math.cos(t) * R, 84 + Math.sin(t) * R); let_go(x, y + 2, z, 270); }                              // from the church square
  for (let i = 0; i < 70; i++) { const h = own.far.homes[Math.floor(r() * own.far.homes.length)]; let_go(h.x + 6 * r() - 3, h.top + 2, -h.n, 170); }                                                                                                     // from the roofs
  for (let i = 0; i < 46; i++) { const s = AT.stairs + (AT.top - AT.stairs) * r(), sd = r() < 0.5 ? -1 : 1, p = C.row(s, q), l = sd * (17 + 14 * r()); let_go(p.x + Math.cos(p.th) * l, p.y + 7, p.z + Math.sin(p.th) * l, 120); }                               // from the gardens beside the stairs
  for (let i = 0; i < 60; i++) { const s = AT.mole2 + (AT.quay3 - AT.mole2) * r(), p = C.row(s, q), l = -(14 + 70 * r() ** 1.5); let_go(p.x + Math.cos(p.th) * l, 1.2, p.z + Math.sin(p.th) * l, 140, 0.8); }                                          // from the boats
  for (let i = 0; i < 44; i++) { const s = -400 + 420 * r(), p = C.row(s, q), l = (r() < 0.5 ? -1 : 1) * (18 + 120 * r()); let_go(p.x + Math.cos(p.th) * l, 1.2, p.z + Math.sin(p.th) * l, 110, 0.7); }                                                                // out at sea, behind the start: the menu looks that way
  const e = C.axes(AT.finish), far = L.length; for (let i = 0; i < 60; i++) { const [x, z] = e.at(-900 + 2300 * r(), (r() - 0.5) * 760); let_go(x, C.y(AT.finish) + 30 + 40 * r(), z, 150, 0.7); }                                          // the last ones drift ahead into the morning
  const g = many(props.geo.paper, L.length, [['iA', 4], ['iB', 4]]); L.forEach((v, i) => { g.attributes.iA.array.set(v.slice(0, 4), i * 4); g.attributes.iB.array.set(v.slice(4), i * 4); }); T.paper = { value: new V3(0.002, 1, 0) }; T.lanterns = put(g, mat(PAPER_VS, PAPER_FS, { uPaper: T.paper }), 4, false); T.lanternsAll = L.length; T.lanternsFar = far;
  { const L2 = own.far.glow, g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(L2.flatMap((v) => v.slice(0, 3)), 3)); g2.setAttribute('aGlow', new THREE.Float32BufferAttribute(L2.flatMap((v) => [v[3], v[4], 0, 0]), 4)); keep(g2); T.glowPx = { value: 2 }; const P = T.windows = new THREE.Points(g2, mat(GLOW_VS, GLOW_FS, { uGlowPx: T.glowPx }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })); P.frustumCulled = false; P.matrixAutoUpdate = false; P.renderOrder = 9.4; P.userData.mirror = false; place.world.scene.add(P); place.meshes.push(P); }
  const l = place.plan?.list.lighthouse?.[0] || own.mason.plan.list.lighthouse[0]; T.beacon = [l.x, l.y + 18.5, l.z];
}
const P = new V3();
export function frame(place, { t, s, eye }) {
  const T = place.town, R = place.light.R?.uScreen?.value, cam = place.camera || place.world.camera, tall = R?.y || 900, f = cam?.projectionMatrix?.elements[5] || 1.7; T.paper.value.set(2.3 * Math.max(1, tall / 1000) * 2 / (f * tall), keyed([[AT.out, 1], [AT.arch, 0.8], [AT.finish, 0.62]], s), 0); T.lanterns.visible = s < AT.tunnel + 6 || s > AT.out - 60; T.glowPx.value = 1.5 * Math.max(1, tall / 1000); T.windows.visible = s < AT.porch;
  // the lit town lies in the water of the harbour; behind the car the lighthouse turns
  const h = T.own.far, dx = h.x + 40 - eye.x, dz = -(h.n + 240) - eye.z, d = Math.hypot(dx, dz); T.glint.value.set(dx / d, dz / d, clamp(560 / d, 0.2, 0.95), 1 - sstep(AT.mole3Turn, AT.quay, s)); const on = place.beams.visible = s < AT.mole3; if (on) for (let i = 0; i < 2; i++) { const a = t * 0.55 + i * Math.PI, b = T.beacon; place.beam(i, b[0], b[1], b[2], P.set(b[0] + Math.sin(a) * 230, b[1] - 5, b[2] - Math.cos(a) * 230), 230, 9); }
  // sounds that belong to a stretch of the street
  const L = place.loop, me = NOW.race?.me; if (L) { const v = clamp((me?.v || 0) / 45, 0, 1.3), roof = me?.cut && !me.air ? 0.6 * v : 0, feast = 0.5 * (sstep(AT.roofs3, AT.lip - 20, s) - sstep(AT.porch, AT.tunnel, s)); if (roof > 0.01 || T.wasRoof) L('town-tiles', roof, 0.8 + 0.3 * v); T.wasRoof = roof > 0.01; if (feast > 0.01 || T.wasFeast) L('town-feast', feast, 1); T.wasFeast = feast > 0.01; }
}
