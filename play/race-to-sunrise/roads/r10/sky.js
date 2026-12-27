// Fireworks over the sea: up to eight shells at once, each of 120 points of light in one draw call. A point is reckoned from the age of its shell, so it looks the same at every frame rate and in slow motion.
// The first ones rise when the lamps on the pier begin to go out, the great ones over the finish. Their light falls on everything (uFlash).
import * as THREE from 'three';
import { V3, lin, lerp, sstep, rng } from '../../util.js';
import { AT } from './shape.js';

const SHELLS = 8, STARS = 150, LIFE = 3.4, RISE = 0.9;
/* iA: direction of the star, seed. iB: number of the shell, number of the star. uShell: middle of the burst, age. uKind: colour, how wide. uForm: 0 ball, 1 ring, 2 willow, 3 heart */
const VS = /* glsl */`in vec4 iA; in vec2 iB; uniform vec4 uShell[${SHELLS}], uKind[${SHELLS}]; uniform vec2 uForm[${SHELLS}]; out vec2 vQ; out vec3 vC; void main() {
  int k = int(iB.x + .5); vec4 S = uShell[k], K = uKind[k]; vec2 F = uForm[k]; float age = S.w, seed = iA.w; vec3 p, v; float w, on; vQ = position.xy; vC = vec3(0.); vH = 1.; if (age < 0. || age > ${(RISE + LIFE).toFixed(2)}) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (age < ${RISE.toFixed(2)}) { if (iB.y > 5.5) { gl_Position = vec4(2., 2., 2., 1.); return; } float t = age / ${RISE.toFixed(2)} - iB.y * .035; p = S.xyz - vec3(0., (S.y + 4.) * (1. - t) * (1. - t), 0.); v = vec3(0., 9. * (1.05 - t), 0.); w = .55; on = step(0., t) * (1. - iB.y * .15); vC = vec3(3.2, 1.7, .7) * on; }
  else { float a = age - ${RISE.toFixed(2)}, late = seed * .5; vec3 d = iA.xyz; if (F.x > 2.5) { float q = iB.y / ${STARS}. * 6.28319, x = pow(sin(q), 3.); d = vec3(x * uSunXZ.y * -1., (13. * cos(q) - 5. * cos(2. * q) - 2. * cos(3. * q) - cos(4. * q)) / 16., x * uSunXZ.x) * .95; } else if (F.x > .5 && F.x < 1.5) { float q = iB.y / ${STARS}. * 6.28319; d = normalize(vec3(cos(q), sin(q) * .35 + .3 * cos(q), sin(q))); } else d *= .55 + .45 * seed;
    float drag = F.x > 1.5 && F.x < 2.5 ? 1.1 : 1.9, e = 1. - exp(-a * drag), fall = F.x > 1.5 && F.x < 2.5 ? 7.5 : 3.6; p = S.xyz + d * K.w * e - vec3(0., fall * a * a * .5, 0.); v = d * K.w * drag * exp(-a * drag) * .10 - vec3(0., fall * a * .10, 0.); w = .62 + .5 * seed; float end = ${LIFE.toFixed(2)} - .7 - late * 1.4; on = smoothstep(end + .5, end - .5, a) * (.55 + 1.6 * exp(-a * 2.6)) * (a > 1.2 ? .55 + .45 * sin(uTime * 31. + seed * 90.) : 1.); vC = mix(K.rgb, vec3(1.7, 1.35, .9), .75 * exp(-a * 3.4)) * 5.2 * on; }
  float D = length(p - uCam); w = max(w, D * .0026); vec3 e2 = normalize(uCam - p), dv = normalize(v + 1e-4), sd = normalize(cross(dv, e2)); vec3 q = p + dv * position.y * (length(v) + w) + sd * position.x * w; vC *= exp(-D * .0007); gl_Position = lay(q, 0.); }`;
const FS = 'in vec2 vQ; in vec3 vC; in float vH; out vec4 o; void main() { if (uMir > .5 && vH < 0.) discard; float r = length(vQ); if (r > 1.) discard; float k = 1. - r; o = vec4(vC * (k * k * .8 + 2.2 * smoothstep(.45, .0, r)), 0.); }';
const TONES = ['#ff5a3a', '#ffd34a', '#39d6c0', '#ff5aa0', '#fff0d0', '#7a9cff'].map((c) => lin(c));

/** When on the way a shell goes up: metre of the car, [ahead, to the right, how high], how wide, form, colour. */
/** The first ones are single and far away; they stand over the road ahead of the place where they start. */
const EARLY = 4000, SHOW = [[300, 620, 90, 170, 80, 1, 3], [560, 700, -150, 190, 86, 2, 4], [1010, 700, 40, 120, 80, 0, 3], [1420, 620, -90, 130, 78, 0, 2], [2170, 760, 60, 170, 90, 1, 1], [2600, 640, -80, 180, 84, 2, 1], [2850, 800, 60, 130, 90, 0, 3], [3300, 620, 90, 140, 80, 0, 5], [3760, 560, -70, 130, 78, 1, 3], [4170, 350, -85, 88, 58, 0, 1], [4300, 340, 90, 92, 60, 1, 3], [4420, 350, -80, 96, 64, 0, 0], [4440, 390, 105, 84, 54, 0, 2], [4560, 350, 78, 104, 76, 2, 1], [4680, 350, -88, 96, 64, 1, 2], [4700, 390, 80, 108, 66, 0, 3], [4820, 360, -72, 106, 80, 2, 4], [4930, 350, 84, 94, 66, 0, 0], [4950, 390, -64, 106, 62, 0, 5], [5060, 420, 0, 118, 74, 3, 3], [5170, 340, -92, 92, 66, 0, 1], [5190, 380, 96, 108, 74, 2, 1], [5300, 350, 64, 98, 64, 1, 2], [5320, 360, -72, 104, 68, 0, 3], [5430, 350, 30, 114, 80, 2, 4], [5550, 330, 60, 104, 68, 0, 0], [5570, 350, -60, 110, 72, 0, 4], [5680, 380, 110, 116, 84, 2, 1], [5690, 380, -110, 116, 84, 2, 1], [5698, 440, 0, 128, 80, 3, 3]];

export class Fireworks {
  constructor(place, { put, keep, material }, uniforms) {
    const quad = keep(new THREE.PlaneGeometry(2, 2)), g = keep(new THREE.InstancedBufferGeometry()), r = rng(1010), A = [], B = []; g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    for (let n = 0; n < STARS; n++) for (let k = 0; k < SHELLS; k++) { const i = n * 2 < STARS ? n * 2 : n * 2 - STARS + 1;                            // every second star first: on low only those are drawn
      const z = 1 - 2 * (i + 0.5) / STARS, a = i * 2.39996 + r() * 0.3, q = Math.sqrt(1 - z * z); A.push(Math.cos(a) * q, z, Math.sin(a) * q, r()); B.push(k, i); }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 2)); g.instanceCount = SHELLS * STARS; g.boundingSphere = new THREE.Sphere(new V3(), 1);
    const V = (n) => Array.from({ length: SHELLS }, () => (n === 4 ? new THREE.Vector4(0, 0, 0, -1) : new THREE.Vector2())); this.u = { uShell: { value: V(4) }, uKind: { value: V(4) }, uForm: { value: V(2) } }; this.place = place; this.axes = place.course.axes(AT.finish); this.early = SHOW.map(([m]) => (m < EARLY ? place.course.axes(m) : null));
    this.m = put(g, material(VS, FS, { ...uniforms, ...this.u }, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), 15, true); this.fired = SHOW.map(() => null); this.r = rng(5); this.last = 0; this.flash = new V3();
  }
  few(on) { this.m.geometry.instanceCount = SHELLS * STARS * (on ? 0.5 : 1); }
  /** A jump of the replay: everything that has gone up before metre s is as old as it would be. */
  jump(t, s) { SHOW.forEach(([m], i) => (this.fired[i] = s >= m ? t - (s - m) / 76 : null)); this.last = Math.floor(t); }
  move(t, h, s, N, wrap, after) {
    const { u, place, axes } = this, F = N.uFlash.value; let n = 0; this.flash.set(0, 0, 0); let bright = 0; this.m.visible = !(s > AT.mouth && s < AT.ghostEnd - 60);
    const show = (born, a, lat, y, wide, form, tone, boom, from = axes) => {
      const age = t - born; if (n >= SHELLS || age < 0 || age > RISE + LIFE) return; const S = u.uShell.value[n], K = u.uKind.value[n], c = TONES[tone % TONES.length]; const [x, z] = from.at(a, lat); S.set(x - wrap.y, y, z - wrap.z, age); K.set(c.x, c.y, c.z, wide); u.uForm.value[n++].set(form, 0);
      const k = age > RISE ? Math.exp(-(age - RISE) * 3.2) * sstep(RISE, RISE + 0.05, age) : 0; if (k > 0.01) { this.flash.addScaledVector(c, k); bright += k; } if (boom && h > 0 && age >= RISE && age - h < RISE) place.say?.('storm-thunder', { volume: from === axes ? 0.30 : 0.14, rate: 1.5 + 0.3 * this.r() });
    };
    SHOW.forEach(([m, d, lat, y, wide, form, tone], i) => { if (this.fired[i] === null && s >= m) this.fired[i] = t; if (this.fired[i] !== null && s < m) this.fired[i] = null; if (this.fired[i] !== null && t - this.fired[i] < 6) { if (this.early[i]) show(this.fired[i], d, lat, y, wide, form, tone, true, this.early[i]); else show(this.fired[i], m + d - AT.finish, lat, y, wide, form, tone, true); } });
    // after the finish one goes up every 1.1 seconds, where the camera looks
    if (after > 0) for (let k = Math.floor(t / 1.1), i = 0; i < 4; i++, k--) { const q = rng(k * 77 + 3), b = k * 1.1; if (b < t - after + 0.6) break; if (!this.spot || !this.spot[k % 4] || this.spot[k % 4].k !== k) { (this.spot ||= [])[k % 4] = { k, a: s - AT.finish + wrap.x + 260 + 160 * q(), l: (q() - 0.5) * 420, y: 95 + 70 * q(), w: 46 + 30 * q(), f: Math.floor(q() * 3.4), c: Math.floor(q() * 6) }; } const o = this.spot[k % 4]; show(b, o.a, o.l, o.y, o.w, o.f, o.c, after < 12); }
    for (let i = n; i < SHELLS; i++) u.uShell.value[i].w = -1; if (!n) this.m.visible = false; const soft = place.calm ? 0.35 : 1; if (bright > 0.01) F.set(this.flash.x / bright, this.flash.y / bright, this.flash.z / bright, Math.min(0.9, bright * 0.55) * soft); else F.w = 0;
  }
}
