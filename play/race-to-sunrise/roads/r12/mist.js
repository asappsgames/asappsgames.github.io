// Bands of mist over the river and the morning meadows: some forty wide soft quads that drift slowly, one draw. They lie still in the world; the car drives through them.
import * as THREE from 'three';
import { V3, rng } from '../../util.js';
import { floorAt } from './land.js';

const VS = /* glsl */`in vec4 iA, iB; out vec2 vQ; out vec2 vS; out float vA; out vec3 vP; void main() { vec3 p = iA.xyz; p.x += sin(uTime * .11 + iB.z * 40.) * 5.; p.z += cos(uTime * .09 + iB.z * 23.) * 5.; vec4 v = viewMatrix * vec4(p, 1.); float D = length(v.xyz); vQ = position.xy; vS = vec2(iB.z * 7., uTime * .012); vA = iB.w * smoothstep(5., 26., D) * smoothstep(420., 220., D); vP = p; v.xy += position.xy * iB.xy; gl_Position = vA < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * v; vH = 1.; }`;
const FS = /* glsl */`uniform vec3 uMist; uniform float uFlare; in vec2 vQ, vS; in float vA; in vec3 vP; out vec4 o; void main() { float e = 1. - dot(vQ, vQ); if (e < 0.) discard; float n = texture(uNoise, vec2(vQ.x * .32, vQ.y * .13) + vS).r * .65 + texture(uNoise, vec2(vQ.x * .9, vQ.y * .30) - vS.yx + vS.x).r * .35, a = vA * e * e * smoothstep(.26, .72, n + e * .16) * smoothstep(-1., -.2, vQ.y); vec3 d = normalize(vP - uCam); vec3 c = mix(uMist, hazeCol(d, vP), .45) + uSunCol * .10 * pow(max(dot(d, uSun), 0.), 6.) + vec3(1., .48, .16) * uFlare * .18; o = vec4(c * a, a); }`;
export class Mist {
  /** spots: [from, to, how many, how thick, highest half height]. */
  constructor(place, { put, keep, material }, U, spots) {
    const r = rng(404), A = [], B = [], { course } = place, row = {}; for (const [a, b, n, k, tall] of spots) for (let i = 0; i < n; i++) { const s = a + (b - a) * (i + r()) / n, sd = i % 2 ? 1 : -1, d = i % 5 === 0 ? -6 : 3 + 60 * r() ** 1.5; course.row(s, row); const l = sd * (row.hw + d), h = tall * (0.5 + 0.7 * r()), y = d < 0 ? row.y : floorAt(course, s, sd, Math.max(0, d)); A.push(row.x + Math.cos(row.th) * l, Math.max(y, 0) + h * 0.55, row.z + Math.sin(row.th) * l, 0); B.push(16 + 22 * r(), h, r(), k * (d < 0 ? 0.5 : 0.7 + 0.5 * r())); }
    const quad = keep(new THREE.PlaneGeometry(2, 2)), g = keep(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); this.all = g.instanceCount = A.length / 4; g.boundingSphere = new THREE.Sphere(new V3(), 1); this.colour = { value: new V3(0.30, 0.42, 0.56) };
    this.m = put(g, material(VS, FS, { ...U, uMist: this.colour }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 13.2, false); this.m.visible = false;
  }
  move(s) { this.m.visible = s > 3720 && s < 5900; }
}
