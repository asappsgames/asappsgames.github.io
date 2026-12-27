// Wheat that bends: stalks around the camera, on both sides of the road and, in the sea of wheat, on the road itself. Every car presses its lane into it (a small picture in the coordinates of the road, uTrail),
// it lies for a second and gets up again behind us. All other movement (night wind, rings before the car, a harvester that dives) is sway() in look.js. The field behind is only land with the same wind in it (LAND_FS).
import * as THREE from 'three';
import { V3, rng } from '../../util.js';
import { FARM } from './look.js';
import { AT } from './shape.js';
import { floorAt, wheatAt } from './land.js';

const NS = 128, NL = 32, LEN = 160, WIDE = 32, ALONG = 2.4, ACROSS = 3, BANDS = 14, MOST = 1400;
export const ON = [AT.wheat + 18, AT.wheatEnd - 8];                // between these metres it stands on the road
/** One patch, 2.4 by 3 m. position: right, forward, height 0..1. aE: how far to the side (always towards the eye), chance of the stalk. */
function patch(n, wide, seed) {
  const r = rng(seed), P = [], E = [], I = []; for (let i = 0; i < n; i++) { const x = (r() - 0.5) * ACROSS, y = (r() - 0.5) * ALONG, k = r(), o = P.length / 3, a = 0.010 * wide, b = 0.026 * wide; for (const [t, w] of [[0, -a], [0, a], [0.80, 0], [0.76, 0], [0.85, -b], [0.85, b], [1.02, -b * 0.8], [1.02, b * 0.8], [1.20, 0]]) { P.push(x, y, t); E.push(w, k); } I.push(o, o + 1, o + 2, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6, o + 5, o + 7, o + 6, o + 6, o + 7, o + 8); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 2)); g.setIndex(I); return g;
}
const VS = /* glsl */`
in vec2 aE; in vec4 iA, iB; uniform sampler2D uTrail; uniform float uWay; out vec3 vP, vC; out float vT, vE;
void main() {
  float c = cos(iA.w), s = sin(iA.w), t = position.z, k = aE.y, h = .94 + .30 * k; vec2 o = position.xy, fw = vec2(s, -c), rt = vec2(c, s); vec3 b = vec3(iA.x + rt.x * o.x + fw.x * o.y, iA.y + iB.z * o.y + iB.w * o.x, iA.z + rt.y * o.x + fw.y * o.y); vec2 tr = textureLod(uTrail, vec2((iB.x + o.y) / ${LEN}., (iB.y + o.x) / ${WIDE}. + .5), 0.).rg; float p = tr.r, D = length(uCam - b);
  vec2 w = sway(b.xz), lean = w * (.75 + .3 * k) + (vec2(fract(k * 17.), fract(k * 31.)) - .5) * .30 + fw * (p * 1.05 - tr.g * .55) * uWay + rt * (fract(k * 7.) - .5) * p * .8; float l2 = dot(lean, lean); vec3 q = b + vec3(lean.x, 0., lean.y) * t * t * h * .82; q.y += h * t * (1. - .93 * p) * (1. - .20 * min(l2, 2.) * t);
  vec2 e = normalize(uCam.xz - q.xz + 1e-4); q.xz += vec2(-e.y, e.x) * aE.x * (1. + D * .022) * smoothstep(1.1, 2.4, D); vP = q; vT = t; vE = aE.x / (.026 * max(abs(iB.w) * 0. + 1., 1.));
  vec3 N = normalize(vec3(lean.x * .8, 1.1, lean.y * .8) + vec3(e.x, 0., e.y) * .5), V = normalize(uCam - q); vec3 al = mix(vec3(.36, .235, .085), vec3(.70, .53, .235), fract(k * 5.3)); al = mix(al, vec3(.80, .66, .36), sat(sqrt(l2) * .6 - .1) * .6) * (.90 + .85 * min(crest, 1.4)); float back = pow(sat(dot(-V, uSun)), 3.), ao = mix(.26, 1., sat(t * 1.15 - .1));
  vC = al * ao * (uAmb * .95 + uSunCol * (.22 + .72 * sat(dot(N, uSun) + .2) + back * 1.1) + heads(q, N, .55) * 1.7 + vec3(1., .52, .20) * uFlare * .36); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); vH = 1.; }`;
const FS = 'in vec3 vP, vC; in float vT, vE; out vec4 o; void main() { float g = 1.; if (vT > .76) { float r = abs(fract(vT * 17. - abs(vE) * .55) - .5) * 2.; g = mix(1.30, .62 + .85 * smoothstep(.15, .75, r), exp(-length(vP - uCam) * .05)) * (1. - .22 * smoothstep(.0, .25, .25 - abs(vE))); } else g = .74; o = vec4(sane(haze(vC * g, vec3(0.), vP)), 1.); }';        // the grains of an ear lie in a plait

export class Wheat {
  /** back: the road is driven the other way (r12b), metres fall. farm: what the shaders of the land share (r12b has gusts in it). */
  constructor(place, { put, keep, material }, U, back = false, farm = FARM) {
    this.back = back; this.way = { value: back ? -1 : 1 }; U = { ...U, uWay: this.way };
    this.course = place.course; const n = NS * NL; this.age = new Float32Array(n).fill(99); this.at = new Int32Array(NS).fill(-1e6); this.data = new Uint8Array(n * 4); this.tex = keep(new THREE.DataTexture(this.data, NS, NL, THREE.RGBAFormat)); Object.assign(this.tex, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); U.uTrail.value = this.tex; this.was = [];
    const many = (geo, count) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); for (const k of ['iA', 'iB']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.boundingSphere = new THREE.Sphere(new V3(), 1); g.instanceCount = 0; return g; };
    const mat = material(farm + VS, FS, U, { side: THREE.DoubleSide }); this.near = put(many(keep(patch(104, 1, 5)), MOST), mat, 3.2, false); this.far = put(many(keep(patch(30, 2.0, 6)), MOST), mat, 3.3, false); this.reach = [40, 116]; this.key = null; this.row = {}; this.q = new V3(); this.see = [];
  }
  /** Presses the lanes of the cars and lets old ones rise. cars: [{ s, lat }], jump: the place changed by a leap. */
  press(h, s, cars, jump) {
    const { age, at, data } = this, on = s > AT.wheat - 130 && s < AT.wheatEnd + 30; if (jump || !on) { if (this.live || jump) { age.fill(99); at.fill(-1e6); this.was.length = 0; this.live = false; for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = 0; this.tex.needsUpdate = true; } if (!on) return; } this.live = true;
    const DS = LEN / NS, a = Math.floor((this.back ? s - 124 : s - 34) / DS); for (let k = 0; k < NS; k++) { const c = a + k, i = ((c % NS) + NS) % NS; if (at[i] !== c) { at[i] = c; for (let j = 0; j < NL; j++) age[j * NS + i] = 99; } }
    for (let i = 0; i < age.length; i++) if (age[i] < 9) age[i] += h;
    for (let k = 0; k < cars.length; k++) { const q = cars[k]; if ((this.back ? s - q.s : q.s - s) < -30 || (this.back ? s - q.s : q.s - s) > 120) { this.was[k] = undefined; continue; } const from = this.was[k] !== undefined && Math.abs(q.s - this.was[k]) < 20 ? this.was[k] : q.s, c0 = Math.floor((Math.min(from, q.s) - (this.back ? 1.9 : 2.2)) / DS), c1 = Math.floor((Math.max(this.back ? from : q.s, q.s) + (this.back ? 2.2 : 1.9)) / DS); this.was[k] = q.s; for (let c = c0; c <= c1; c++) { const i = ((c % NS) + NS) % NS; if (at[i] !== c) continue; for (let j = 0; j < NL; j++) { const l = (j + 0.5) / NL * WIDE - WIDE / 2; if (Math.abs(l - q.lat) < 1.5) age[j * NS + i] = 0; } } }
    for (let i = 0; i < age.length; i++) { const t = age[i]; let p = 0, o = 0; if (t < 9) { const u = t - 1.15; if (u < 0) p = 1; else { const w = Math.exp(-2.1 * u) * Math.cos(3.3 * u); p = Math.max(0, w); o = Math.max(0, -w) * 1.6; } } data[i * 4] = 255 * p; data[i * 4 + 1] = Math.min(255, 255 * o); } this.tex.needsUpdate = true;
  }
  /** Puts the patches around the camera. at: its metre. Q: picture quality. dir, planes: what it sees. */
  window(cam, dir, planes, at, back, Q) {
    const { course, row, q } = this, [r1, r2] = this.reach = Q.stretch < 0.8 ? [20, 76] : Q.stretch < 1 ? [30, 100] : [62, 190], lo = this.back ? at - r2 : at - Math.min(back, 14), hi = this.back ? at + Math.min(back, 14) : at + r2, a = Math.floor(lo / ALONG), b = Math.floor(hi / ALONG); this.near.visible = this.far.visible = false; if (hi < ON[0] - 10 || (lo > ON[1] + 20 && hi < 4840)) return;
    const G = [this.near, this.far], N = [0, 0], e = cam.position; for (let i = a; i <= b; i++) {
      const s = (i + 0.5) * ALONG; if (s < ON[0] - 14 || (s > ON[1] + 4 && s < 4836) || s > (this.back ? course.road.to : AT.end) - 12) continue; course.row(s, row); const c = Math.cos(row.th), t = Math.sin(row.th), on = s > ON[0] && s < ON[1], g = (course.y(s + 1) - course.y(s - 1)) / 2;
      for (let k = 0; k < BANDS; k++) {
        const l = (k + 0.5 - BANDS / 2) * ACROSS, d = Math.abs(l) - row.hw, x = row.x + c * l, z = row.z + t * l, dx = x - e.x, dz = z - e.z, D = Math.hypot(dx, dz), v = dx * dir.x + dz * dir.z; if (v < -3 || dx * planes[0].x + dz * planes[0].z < -3.2 || dx * planes[1].x + dz * planes[1].z < -3.2 || D > r2) continue; const wide = d > 0.2; if (wide ? wheatAt(s, Math.sign(l), d) < 0.5 && !(on && d < 2.6) : !on) continue;
        const f = D > r1 ? 1 : 0, y = wide ? floorAt(course, s, Math.sign(l), d, x, z) - 0.82 * wheatAt(s, Math.sign(l), d) : course.place(s, l, 0, q).y, o = N[f]++; if (o >= MOST) { N[f]--; continue; } const A = G[f].geometry.attributes, h = Math.abs(Math.sin((((i % 70) + 70) % 70) * 12.9898 + k * 78.233)) * 0.24 - 0.12; A.iA.setXYZW(o, x, y - 0.04, z, row.th + (h > 0 ? 0 : 0)); A.iB.setXYZW(o, s, l, g, wide ? 0 : -Math.sin(row.bank)); } }
    G.forEach((m, f) => { m.geometry.instanceCount = N[f]; m.visible = N[f] > 0; for (const k of ['iA', 'iB']) { const x = m.geometry.attributes[k]; x.clearUpdateRanges(); x.addUpdateRange(0, N[f] * 4); x.needsUpdate = true; } });
  }
}
