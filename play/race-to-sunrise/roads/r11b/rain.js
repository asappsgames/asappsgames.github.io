// The rain, seen by somebody as small as a beetle: drops as large as cars. They fall where one can see them, never on the player, and burst into a crown of water; the fine rain between them is that of effects.js.
import * as THREE from 'three';
import { V3, rng } from '../../util.js';
import { OVER } from '../../place.js';
import { STORM } from './wet.js';

const FALL = 0.62, CROWN = 0.62, HIGH = 78, MANY = 30;
/* a drop on its way down: a long shining body with a light rim. iA: place of the ground below it, seconds of its life; iB: how large */
const DROP_VS = /* glsl */`in vec4 iA, iB; out vec2 vQ; out float vK, vD; void main() { float u = clamp(iA.w / ${FALL.toFixed(2)}, 0., 1.); vec3 p = iA.xyz + vec3(0., ${HIGH.toFixed(1)} * (1. - u * (.55 + .45 * u)), 0.); vec4 v = viewMatrix * vec4(p, 1.); vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; vec2 a = normalize(up.xy + 1e-5), s = vec2(a.y, -a.x); vD = length(v.xyz); vQ = position.xy; v.xy += s * position.x * iB.x * .62 + a * (position.y * iB.x * 2.6 + iB.x * 1.2); vK = step(iA.w, ${FALL.toFixed(2)}) * step(0., iA.w) * smoothstep(3., 12., vD) * exp(-vD * .003); vH = 1.; gl_Position = vK > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.); }`;
const DROP_FS = STORM + /* glsl */`in vec2 vQ; in float vK, vD; out vec4 o; void main() { float y = vQ.y, w = y > -.45 ? mix(1., .0, pow((y + .45) / 1.45, 1.3)) : sqrt(max(0., 1. - pow((y + .45) / .55, 2.))), x = vQ.x / max(w, .02); if (abs(x) > 1.) discard; float rim = pow(abs(x), 3.), hi = smoothstep(.30, .0, length((vQ - vec2(-.32 * w, -.42)) * vec2(1.6, 3.2))); vec3 c = mix(vec3(.10, .15, .20), vec3(.55, .74, .95), rim) * (uAmb * 1.6 + .10) + vec3(.8, .92, 1.) * hi * (.5 + uStorm.y * 2.) + vec3(1., .70, .36) * .10 * smoothstep(.2, 1., -x) + FLASH * uStorm.y * (.3 + rim); float a = (.22 + .55 * rim + .3 * hi) * vK * smoothstep(1., .6, y); o = vec4(sane(c * vK * (.35 + .65 * smoothstep(1., .3, y))), a); }`;
/* the crown it leaves: a wall of water that opens and falls back. position: x the way round (0..1), y from the foot to the edge */
const CROWN_VS = /* glsl */`in vec4 iA, iB; out vec2 vQ; out vec3 vP, vN; out float vK; void main() { float u = clamp((iA.w - ${FALL.toFixed(2)}) / ${CROWN.toFixed(2)}, 0., 1.), an = position.x * 6.2832, tooth = .80 + .20 * cos(an * 7. + iB.y * 40.), R = iB.x * (.7 + 1.9 * sqrt(u)), h = iB.x * 1.7 * 4. * u * (1. - u) * tooth; vec3 d = vec3(cos(an), 0., sin(an)); vP = iA.xyz + d * (R + position.y * position.y * iB.x * .9) + vec3(0., position.y * h + .05, 0.); vN = normalize(d + vec3(0., .5, 0.)); vQ = position.xy; vK = step(${FALL.toFixed(2)}, iA.w) * (1. - u * u); gl_Position = vK > 0. ? lay(vP, iA.y) : vec4(2., 2., 2., 1.); }`;
const CROWN_FS = STORM + /* glsl */`in vec2 vQ; in vec3 vP, vN; in float vK, vH; out vec4 o; void main() { if (uMir > .5 && vH < 0.) discard; vec3 V = normalize(uCam - vP); float rim = pow(1. - abs(dot(V, normalize(vN))), 2.), n = texture(uNoise, vec2(vQ.x * 2., vQ.y * .22 - uTime * .4)).r, D = length(uCam - vP), a = vK * (.10 + .34 * rim + .40 * smoothstep(.70, 1., vQ.y)) * smoothstep(.34 + .20 * vQ.y, .60 + .10 * vQ.y, n + .22 * (1. - vQ.y)) * smoothstep(5., 16., D); vec3 c = vec3(.62, .80, .95) * (uAmb * 1.9 + .10 + vec3(.17, .24, .37) * uMoon.w + FLASH * uStorm.y * 1.4) * (.5 + .7 * n); o = vec4(sane(c * a * exp(-length(uCam - vP) * .0025)), a * .75); }`;

export class Rain {
  constructor(place, { put, keep, material }, U, heightAt) {
    this.place = place; this.heightAt = heightAt; this.r = rng(303); this.p = new V3(); const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.A = attr(MANY); this.B = attr(MANY); for (let i = 0; i < MANY; i++) this.A.setXYZW(i, 0, -999, 0, 9);
    const inst = (g0) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = g0.index; g.setAttribute('position', g0.attributes.position); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.instanceCount = MANY; g.boundingSphere = new THREE.Sphere(new V3(), 1); return g; }, quad = keep(new THREE.PlaneGeometry(2, 2)), ring = keep(new THREE.PlaneGeometry(1, 1, 40, 3)); { const p = ring.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + 0.5, p.getY(i) + 0.5, 0); }
    this.drops = put(inst(quad), material(DROP_VS, DROP_FS, U, OVER), 14, false); this.crowns = put(inst(ring), material(CROWN_VS, CROWN_FS, U, { ...OVER, side: THREE.DoubleSide }), 13, true); this.age = new Float32Array(MANY).fill(9); this.wait = new Float32Array(MANY); for (let i = 0; i < MANY; i++) this.wait[i] = this.r() * 1.2;
  }
  /** h: seconds, s: OLD metre of the car, lat: its place in old metres, v: speed, hard: how hard it rains, 0 to 1. */
  move(h, s, lat, v, hard) {
    const { r, A, B, place } = this, { fx, plain: course } = place; let any = false; for (let i = 0; i < MANY; i++) {
      if (this.age[i] >= FALL + CROWN) {
        this.wait[i] -= h; if (this.wait[i] > 0 || h <= 0) { A.setW(i, 9); continue; } if (r() > hard) { this.wait[i] = 0.15 + 0.3 * r(); A.setW(i, 9); continue; }
        // where it falls: ahead, where the car will be in a moment and further; on the road or beside it, but not on the line the car takes
        const far = v * FALL + 14 + 150 * r() ** 1.5, q = s - far, hw = course.hw(q); let l = (r() < 0.6 ? 1 : 2.4) * hw * (2 * r() - 1); if (far < v * (FALL + 0.5) + 16 && Math.abs(l - lat) < 5) l = lat + (l < lat ? -1 : 1) * (5 + 3 * r()); course.place(q, l, 0, this.p); const y = Math.abs(l) < course.edge(q, Math.sign(l) || 1) ? this.p.y : this.heightAt(q, l); A.setXYZW(i, this.p.x, y, this.p.z, 0); B.setXYZW(i, 0.9 + 0.9 * r(), r(), 0, 0); this.age[i] = 0; this.hit = 0; this.wait[i] = 0.05 + (1 - hard) * 1.4 * r();
      }
      const was = this.age[i]; this.age[i] += h; A.setW(i, this.age[i]); any = true; if (was < FALL && this.age[i] >= FALL && fx && h > 0) { const x = A.getX(i), y = A.getY(i), z = A.getZ(i), b = B.getX(i); for (let k = 0; k < 7; k++) { const a = fx.fx() * 6.283, w = 4 + 8 * fx.fx(); fx.spark(x + Math.cos(a) * b, y + 0.4, z + Math.sin(a) * b, Math.cos(a) * w, 6 + 9 * fx.fx(), Math.sin(a) * w, 0.6 + 0.4 * fx.fx(), y, 0.05 + 0.05 * fx.fx(), 1); } }
    }
    A.needsUpdate = B.needsUpdate = true; this.drops.visible = this.crowns.visible = any;
  }
  clear() { this.age.fill(9); }
}
