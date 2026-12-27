// The lights of the giant tree over the finish: strings that wind round it and change their pattern, seen from the top of the ski jump on. One draw call.
import * as THREE from 'three';
import { V3, rng } from '../../util.js';
import { LAMPS } from '../r10/look.js';
import { AT, TREE } from './shape.js';

/* iA: height 0..1, angle, seed, kind (0 string, 1 ball). uTree: foot */
const VS = LAMPS + /* glsl */`in vec4 iA; uniform vec3 uTree; uniform float uBeat; out vec2 vQ; out vec3 vC; void main() { float h = iA.x, a = iA.y, k = iA.z, y = 4.6 + 50. * h, r = 23.6 * pow(1. - h, .92) + 1.3 + .5 * sin(a * 18.); vec3 p = uTree + ${TREE.toFixed(2)} * vec3(cos(a) * r, y - 1.2 * (1. - h) * (.5 + .5 * cos(a * 18.)), sin(a) * r); const vec3 G = vec3(1., .62, .24), R = vec3(1., .12, .16), T = vec3(.10, .80, .90), C = vec3(1., .88, .70);
  float ph = fract(uBeat / 20.) * 4., n = floor(ph), w; vec3 c; if (n < 1.) { w = fract(h * 7. + a / 6.2832 - uBeat * .35); c = w < .33 ? G : w < .66 ? R : C; w = 1.; } else if (n < 2.) { w = .35 + .65 * step(.6, fract(sin(k * 91.) * 43.7 + uBeat * .6)); c = mix(C, T, step(.7, k)); } else if (n < 3.) { w = fract(h * 2.5 - uBeat * .45); c = mix(R, G, w); w = .3 + .9 * smoothstep(.5, 1., w); } else { w = .5 + .5 * sin(a * 4. + uBeat * 2.2); c = mix(T, G, step(.5, w)); w = .55 + .5 * w; }
  float size = .48; if (iA.w > .5) { size = 1.4; c = k < .3 ? R : k < .55 ? G : k < .8 ? T : vec3(1., .3, .62); w = .9; } vec4 v = viewMatrix * vec4(p, 1.); float D = length(v.xyz); vec3 e = uCam - p; float face = smoothstep(-.35, .10, dot(normalize(vec3(cos(a), .35, sin(a))), normalize(e))); vQ = position.xy; vC = c * w * 1.7 * face * mix(.35, 1., lampOn(k * 77.)) * smoothstep(3., 14., D) * exp(-D * .00035); vH = 1.; if (uMir > .5) { p.y = 2. * (uTree.y) - p.y; v = viewMatrix * vec4(p, 1.); } v.xy += position.xy * (size + D * .0032); gl_Position = vC.r + vC.g < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * v; if (uMir > .5) gl_Position.y = -gl_Position.y; }`;
const FS = 'in vec2 vQ; in vec3 vC; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; float k = 1. - r; o = vec4(vC * (k * k * .42 + 3.4 * smoothstep(.44, .16, r)), 0.); }';

export class Tree {
  constructor(place, { put, keep, material }, uniforms) {
    const r = rng(1225), quad = keep(new THREE.PlaneGeometry(2, 2)), g = keep(new THREE.InstancedBufferGeometry()), L = [], foot = place.plain.place(AT.finish, 0, 0, new V3()), th = place.plain.th(AT.finish); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    const clear = (h, a, R) => { const x = Math.cos(a) * R * Math.cos(th) + Math.sin(a) * R * Math.sin(th); return Math.abs(x) > 13 || h * 50 + 4.6 > 14.5; }; for (let i = 0; i < 1300; i++) { const h = 1 - Math.sqrt(1 - i / 1300 * 0.985), a = h * 62 + i * 0.0001, R = 23.6 * (1 - h) ** 0.92; if (clear(h, a, R)) L.push(h, a % 6.28319, r(), 0); } for (let i = 0; i < 190; i++) { const h = 1 - Math.sqrt(1 - r() * 0.96), a = r() * 6.28319; if (clear(h, a, 23.6 * (1 - h) ** 0.92)) L.push(h, a, r(), 1); }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(L), 4)); g.instanceCount = L.length / 4; g.boundingSphere = new THREE.Sphere(new V3(), 1); this.foot = foot.clone(); this.u = { uTree: { value: foot.clone() }, uBeat: { value: 0 } }; this.m = put(g, material(VS, FS, { ...uniforms, ...this.u }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), 12.7, true); this.place = place;
  }
  move(t, s, wrap) { this.u.uBeat.value = t * (this.place.calm ? 0.35 : 1); this.u.uTree.value.copy(this.foot); this.u.uTree.value.x -= wrap.y; this.u.uTree.value.z -= wrap.z; this.m.visible = s < 1000 && s > AT.finish - 60; }
}
