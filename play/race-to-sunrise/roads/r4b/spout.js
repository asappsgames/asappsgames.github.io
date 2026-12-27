// The waterspout of r4b: a hollow column of whirling water from the sea to the clouds. It crosses the causeway at the moment the car gets there, and the car drives through its eye.
import * as THREE from 'three';
import { AT } from './shape.js';
import { spoutLat } from './live.js';
import { STORM } from '../r4/glsl.js';

const SHAPE = /* glsl */`uniform vec4 uSpout; /* foot x, z, lean x, z */
float wide(float y) { return 8.4 + 9. * exp(-y * .30) + 3.5 * exp(-y * .06) + 30. * pow(y / 340., 1.25) + 100. * pow(y / 340., 2.8); }`;
const VS = STORM + SHAPE + /* glsl */`
out vec3 vP, vN; out vec3 vW;
void main() {
  float a = position.x * 6.2831853, v = position.y, y = pow(v, 1.75) * 360. - 1.5, t = uTime, r = wide(max(y, 0.)) * (1. + .07 * sin(a * 3. + t * 5. - y * .12) + .05 * sin(a * 2. + t * 7.3 + y * .05));
  vec2 ax = uSpout.xy + uSpout.zw * v * v + vec2(sin(v * 6. - t * .9), cos(v * 5. + t * .7)) * 9. * smoothstep(.10, .5, v); vN = vec3(cos(a), .06, sin(a)); vP = vec3(ax.x + vN.x * r - uWrap.y, y, ax.y + vN.z * r - uWrap.z); vW = vec3(position.x, y, v); gl_Position = lay(vP, 2.6);
}`;
const FS = STORM + /* glsl */`
in vec3 vP, vN, vW; in float vH; out vec4 o;
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V), a = vW.x, y = vW.y, t = uTime; V /= D; vec3 N = normalize(vN); float nv = abs(dot(N, V)); bool in_ = dot(N, V) < 0.; if (in_) N = -N;
  vec4 n1 = texture(uNoise, vec2(a * 2. + t * 1.05 - y * .0065, y * .011 - t * .20)), n2 = texture(uNoise, vec2(a * 5. + t * 2.6 - y * .030, y * .034 - t * .5)), n3 = texture(uNoise, vec2(a * 9. + t * 4.4 - y * .09, y * .13 - t));
  float ropes = n1.r * .50 + n2.r * .32 + n3.r * .18, foot = exp(-max(y, 0.) * .11), far = smoothstep(60., 420., D), dens = mix(.50 + 2.4 * smoothstep(.38, .66, ropes), 1.5 + 1.2 * ropes, far) * (.75 + 1.1 * foot), al = 1. - exp(-dens * .62 / max(nv, .16)); al *= smoothstep(.0, mix(.22, .42, far), nv) * (1. - smoothstep(.62, .97, vW.z + (n1.g - .5) * .3)) * smoothstep(1.5, 8., D);
  vec3 L = storm(vP, N), sky = skyBase(vec3(-V.x, abs(V.y) * .5 + .05, -V.z)), am = pale() * 1.25, col = mix(vec3(.030, .055, .062), vec3(.34, .40, .42), smoothstep(.40, .78, n2.r * .6 + n3.r * .4 + .30 * foot));
  float rim = pow(1. - nv, 2.2); col = col * (am * (.35 + .9 * ropes) + L * .75) + sky * (.05 + .75 * rim) * (.35 + 1.1 * ropes) + vec3(.50, .62, 1.0) * uStrike.z * (.10 + .30 * (1. - smoothstep(.3, .8, ropes))) + vec3(.55, .62, .64) * am * foot * smoothstep(.45, .75, n3.r) * .8;
  col = haze(col, vec3(0.), vP); o = vec4(sane(col) * al, al);
}`;

export function buildSpout(place, { put, keep, material, uniforms, OVER }) {
  const na = 56, nr = 46, P = [], I = []; for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) P.push(i / na, j / nr, 0); for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const q = j * (na + 1) + i; I.push(q, q + na + 1, q + 1, q + 1, q + na + 1, q + na + 2); }
  const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const at = place.plain.axes(AT.spout), u = { uSpout: { value: new THREE.Vector4() } }, mesh = put(g, material(VS, FS, { ...uniforms, ...u }, { ...OVER, side: THREE.DoubleSide }), 11.5, true), o = { x: 0, z: 0, far: 1e9, mesh };
  /** s: old metre of the car. Puts the column where it is now; o.x, o.z: its foot. */
  o.pose = (s, t) => { const lat = spoutLat(s) + Math.sin(t * 0.7) * 5 * Math.min(1, Math.abs(s - AT.spout) / 200), [x, z] = at.at(Math.max(0, s - AT.spout) * -0.05, -lat); o.x = x; o.z = z; o.far = Math.abs(s - AT.spout); u.uSpout.value.set(x, z, 70 * at.cos + 40 * at.sin, 70 * at.sin - 40 * at.cos); mesh.visible = s < 5700 && s > 2050; return o; };
  return o;
}
