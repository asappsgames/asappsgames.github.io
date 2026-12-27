// r6, Fire mountain: the mountain itself, its cloud with the lightning in it, and all steam of this road (the same rendered cloud, small and white).
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, rng } from '../../util.js';
import { FIRE } from './glsl.js';

const HILL_VS = /* glsl */`uniform vec4 uPeak, uPeakT; out vec3 vP, vL; out vec2 vU; void main() { vec3 p = position * vec3(uPeakT.x, uPeakT.y, uPeakT.x); vL = position; vU = vec2(position.x, position.z) / 2600. + .5; float c = cos(uPeak.w), s = sin(uPeak.w); vP = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + uPeak.xyz; gl_Position = lay(vP, uPeakT.z); }`;
const HILL_FS = FIRE + /* glsl */`
uniform sampler2D uMountT; uniform vec4 uPeak, uPeakT; in vec3 vP, vL; in vec2 vU; in float vH; out vec4 o;          // uPeak: where it stands and how it is turned. uPeakT: size, height, height of the mirror, how strong it breaks out
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec4 m = texture(uMountT, vU); vec2 k = m.rg * 2. - 1.; float c = cos(uPeak.w), s = sin(uPeak.w); vec3 N = normalize(vec3(c * k.x - s * k.y, sqrt(max(1. - dot(k, k), .04)) * .8, s * k.x + c * k.y)); float r = length(vL.xz), h = vL.y, a = atan(vL.z, vL.x); vec4 n = texture(uNoise, vL.xz / 230.), f = texture(uNoise, vL.xz / 47.);
  vec3 alb = mix(vec3(.018, .016, .019), vec3(.060, .052, .055), n.r * .6 + f.r * .4); alb = mix(alb, vec3(.13, .040, .024), smoothstep(.50, .72, n.g + f.r * .2 - .1) * .7); float snow = smoothstep(150., 330., h + (n.r - .5) * 170. + (f.r - .5) * 60.) * smoothstep(.40, .78, N.y + (f.r - .5) * .35) * smoothstep(96., 150., r) * (1. - smoothstep(.02, .22, m.b)); alb = mix(alb, vec3(.42, .43, .52), snow * .62);
  float run = texture(uNoise, vec2(a * 2.6, r / 170. - uNow * .030)).r, run2 = texture(uNoise, vec2(a * 7., r / 61. - uNow * .06)).r, power = uHill.z, lava = m.b, wide = mix(.62, .22, clamp(uPeakT.w, 0., 1.)); lava = smoothstep(wide * .55, wide + .28, lava * (.72 + .6 * run)); vec3 g = hot((.48 + .36 * run2 + .22 * (1. - r / 1300.) + .10 * uPeakT.w) * (.62 + .38 * lava)) * lava * power * .95 + vec3(1.05, .17, .022) * smoothstep(.02, .7, m.b) * (.5 + .5 * run) * power * .26;
  float top = smoothstep(210., 60., r) * smoothstep(250., 440., h); g += vec3(1.7, .36, .05) * top * power * (.10 + .55 * smoothstep(118., 70., r)) * (.8 + .2 * sin(uNow * 2.)) + alb * vec3(3.2, .75, .12) * smoothstep(620., 90., r) * power * (.35 + uPeakT.w * 1.1);
  vec3 L = uAmb * (.30 + .70 * N.y) + uSunCol * sat(dot(N, uSun)) * .60 + uSunCol * .05 * smoothstep(100., 420., h); o = vec4(sane(haze(alb * L * 1.5 + g, vec3(0.), mix(vP, uCam + (vP - uCam) * .62, .8))), uMir > .5 ? max(vH, 1.) : 1.);
}`;

const CLOUD_VS = /* glsl */`
in vec4 iA, iB, iC; out vec2 vU; out vec3 vP; flat out vec4 vB, vC; out float vS;                       // iA: foot, height. iB: width / height, seed, how full it is (0..1), speed of its billows. iC: light of the fire below, whiteness, softness, 1: mirrored light side
void main() { vec3 e = vec3(uCam.x - iA.x, 0., uCam.z - iA.z); e /= max(length(e), .01); vec3 sd = vec3(e.z, 0., -e.x); float w = iA.w * iB.x; vec3 p = iA.xyz + sd * position.x * w * .5 + vec3(0., (position.y * .5 + .5) * iA.w, 0.); vP = p; vU = position.xy * .5 + .5; vB = iB; vC = iC; vS = dot(sd.xz, uSunXZ); gl_Position = iB.z > .001 ? lay(p, iC.w) : vec4(2., 2., 2., 1.); }`;
const CLOUD_FS = FIRE + /* glsl */`
uniform sampler2D uPlumeT; uniform vec4 uFlash; in vec2 vU; in vec3 vP; flat in vec4 vB, vC; in float vS; in float vH; out vec4 o;        // uFlash: strength, seed, middle, height
vec4 puff(vec2 u) { return texture(uPlumeT, vec2(clamp(u.x, .002, .998), clamp(1. - u.y, .002, .998))); }
void main() {
  if (uMir > .5 && vH < 0.) discard; float grow = vB.z, t = uTime * vB.w + vB.y * 17., y = vU.y, x = vU.x - .5, lit = vS > 0. ? 1. : -1.; vec4 n = texture(uNoise, vec2(vU.x * .55 + vB.y, vU.y * .8 - t * .11)); vec2 wob = (n.ba - .5) * .10 * (.25 + y);
  // the billows climb: two copies of the cloud, half a step apart, each fades out before it jumps back
  float p1 = fract(t * .23), p2 = fract(t * .23 + .5), k = abs(p1 * 2. - 1.), climb = .11; float e = mix(1.45, 1., grow); vec2 u = vec2(x * e * lit, y / max(grow, .05)); if (u.y > 1. || abs(u.x) > .5) discard; vec2 s1 = vec2(u.x * (1. + .10 * (p1 - .5)) + .5, u.y - climb * (p1 - .5) * (.3 + u.y)) + wob, s2 = vec2(u.x * (1. + .10 * (p2 - .5)) + .5, u.y - climb * (p2 - .5) * (.3 + u.y)) + wob; vec4 c = mix(puff(s1), puff(s2), k);
  float a = c.a * smoothstep(0., .03 + .05 * vC.z, y) * smoothstep(.5, .44, abs(u.x)); a *= mix(1., smoothstep(.10, .62, n.r * .7 + c.b * .4 + .12 * (1. - u.y)), vC.z); a *= smoothstep(1., .975 - .62 * vC.z, u.y); if (a < .004) discard;
  vec3 alb = mix(vec3(.17, .15, .17), vec3(.86, .85, .88), vC.y), amb = mix(uAmb, vec3(dot(uAmb, vec3(.36, .40, .24))) * vec3(1.06, .98, 1.02), vC.y * .75), col = alb * (amb * (.25 + 1.15 * c.b) + uSunCol * (c.g * mix(.32, .30, vC.y) + .055 * vC.y * c.b) + uSkyHor * .16 * vC.y * c.b); col += vec3(2.6, .60, .085) * c.r * c.r * vC.x * exp(-u.y * mix(1.6, 4., vC.y)) + vec3(.9, .13, .012) * vC.x * .20 * exp(-u.y * 3.);
  if (uFlash.x > .01 && vB.y < .001) { float q = length((vU - vec2(uFlash.z, uFlash.w)) * vec2(1., .8)), path = vU.x - uFlash.z - (texture(uNoise, vec2(vU.y * .55 + uFlash.y, uFlash.y)).r - .5) * .30 - (texture(uNoise, vec2(vU.y * 2.9 + uFlash.y, .3)).r - .5) * .06, in_ = smoothstep(uFlash.w - .30, uFlash.w - .26, vU.y) * smoothstep(uFlash.w + .20, uFlash.w + .10, vU.y); col += vec3(.62, .50, 1.25) * uFlash.x * (exp(-q * q * 26.) * (.25 + c.b * 1.1) + in_ * (.0011 / (abs(path) + .0009)) * 1.6); }
  o = vec4(sane(haze(col, vec3(0.), mix(vP, uCam + (vP - uCam) * .6, step(vB.y, .001) * .8))) * a, a); if (uMir > .5) o.a = a;
}`;

/** The clouds of this road at the same time: the mountain's own, then the nearest vents and geysers. */
export const CLOUDS = 26;

export function buildPeak(place, { put, keep, material, uniforms, OVER }) {
  const T = (i) => { const t = place.light.skies[i]; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; }, crust = T(2); crust.wrapS = crust.wrapT = THREE.RepeatWrapping; crust.anisotropy = 8; uniforms.uCrust.value = crust;
  const U = { ...uniforms, uMountT: { value: T(3) }, uPlumeT: { value: T(4) }, uPeak: { value: new THREE.Vector4() }, uPeakT: { value: new THREE.Vector4(1, 1, 0, 0) }, uFlash: { value: new THREE.Vector4() } }, hill = put(place.props.geo.mount, material(HILL_VS, HILL_FS, U), 8, true);
  const quad = keep(new THREE.PlaneGeometry(2, 2)), g = keep(new THREE.InstancedBufferGeometry()), A = {}; g.index = quad.index; g.setAttribute('position', quad.attributes.position); for (const k of ['iA', 'iB', 'iC']) { A[k] = new THREE.InstancedBufferAttribute(new Float32Array(CLOUDS * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, A[k]); } g.instanceCount = 0; const cloud = put(g, material(CLOUD_VS, CLOUD_FS, U, { ...OVER, side: THREE.DoubleSide }), 9.5, true);
  const near = [], r = rng(5); let n = 0;
  return { U, hill, cloud,
    begin() { near.length = 0; },
    /** One cloud: foot, height, width / height, seed, how full, speed, fire, white, soft, height of the mirror. */
    add(x, y, z, H, wide, seed, full, speed, fireK, white, soft, base, cam) { if (full > 0.01) near.push([Math.hypot(x - cam.x, z - cam.z), x, y, z, H, wide, seed, full, speed, fireK, white, soft, base]); },
    end() { near.sort((a, b) => b[0] - a[0]); n = Math.min(CLOUDS, near.length); const from = near.length - n; for (let i = 0; i < n; i++) { const q = near[from + i]; A.iA.setXYZW(i, q[1], q[2], q[3], q[4]); A.iB.setXYZW(i, q[5], q[6], q[7], q[8]); A.iC.setXYZW(i, q[9], q[10], q[11], q[12]); } g.instanceCount = n; cloud.visible = n > 0; for (const k in A) { A[k].clearUpdateRanges(); A[k].addUpdateRange(0, n * 4); A[k].needsUpdate = true; } } };
}
export { V3, clamp, lerp, sstep };
