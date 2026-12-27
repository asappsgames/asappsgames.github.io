// Powder snow: plumes that the wind tears off every ridge, curtains that trickle from the hanging ice, flakes close to the eye. Plumes and curtains are soft and big, so they are drawn with the smoke, in the small buffer.
import * as THREE from 'three';
import { rng } from './core.js';
import { DEPTH_GLSL } from './post.js';
import { PREMUL } from './fx.js';

export const POWDER = [0.35, 0.57, 0.90];   // colour of a cloud of snow for fx.blow: bluer than snow is, because the smoke takes the whole red of the low sun
const CURTAINS = 14;

export function createSnow(core, own, G, { crest, lit, uniforms }) {
  const { tier, quad, view } = core, R = rng(21), V = new THREE.Vector3(), gust = { value: 1 }, all = crest.length / 3, n = all + CURTAINS;
  const quads = (cap, names) => {
    const g = own.keep(new THREE.InstancedBufferGeometry()), out = {};
    // copies: freeing this geometry frees its buffers too, and the quad belongs to everybody
    g.setIndex(quad.geometry.index.clone());
    g.setAttribute('position', quad.geometry.attributes.position.clone());
    for (const k of names) {
      const a = out[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
    }
    g.instanceCount = cap;
    return [g, out];
  };
  // ---------------------------------------------------------------- plumes and curtains: aA place and seed, aB direction times length and width, aK kind (0 plume, 1 curtain), strength, -
  const [geo, at] = quads(n, ['aA', 'aB', 'aK']);
  const plumes = new THREE.Mesh(geo, own.shader({
    ...PREMUL, depthTest: false, side: THREE.DoubleSide, uniforms: { ...uniforms, ...G.post.DEPTH, uGust: gust }, vertexShader: /* glsl */`
    in vec4 aA, aB, aK; uniform float uWind, uGust; out vec3 vP; out vec2 vT; flat out vec4 vA, vK; flat out float vS;
    void main() {
      float t = position.x * .5 + .5, v = position.y, k = aK.x; vec3 dir = aB.xyz * mix(uWind * .55 + .35 * sign(uWind), 1., k);
      vec3 m = aA.xyz + dir * t + vec3(0., (1. - k) * aB.w * .22 * t * t, 0.), side = normalize(cross(dir, m - uCam)); if (side.y < 0. && k < .5) side = -side;
      float w = aB.w * mix(.22 + .95 * sqrt(t), .55 + .75 * t, k);
      vP = m + side * w * (v + (1. - k) * .55); vT = vec2(t, v); vA = vec4(aA.w, length(dir), aB.w, 0.); vK = aK;
      vS = sunAt(aA.xyz + vec3(0., 9., 0.), vec3(0., 1., 0.), 1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: DEPTH_GLSL + lit + /* glsl */`
    uniform float uGust; in vec3 vP; in vec2 vT; flat in vec4 vA, vK; flat in float vS;
    void main() {
      float t = vT.x, v = vT.y, L = vA.y, k = vK.x, sp = mix(.16, .11, k), y = t * L;
      vec2 q = vec2(y / 120. - uTime * sp + vA.x * 7., v * .30 + vA.x * 3. + y / 700.);
      float a = texture(uNoise, q).r * .52 + texture(uNoise, q * vec2(2.7, 2.2) + vec2(-uTime * sp * .6, .3)).r * .30 + texture(uNoise, q * vec2(7.1, 5.) - vec2(uTime * sp * 1.3, 0.)).r * .18;
      float edge = 1. - v * v, body = mix(smoothstep(0., .05, t) * pow(1. - t, 1.25), smoothstep(0., .03, t) * pow(1. - t, .8), k), breath = .66 + .34 * sin(uTime * .23 * (1. + vA.x) + vA.x * 40.);
      float al = smoothstep(.36, .72, a + body * .34 - .09 + (edge - 1.) * .30) * body * edge * vK.y * mix(breath * uGust, 1., k);
      if (al < .004) discard;
      float z = -(viewMatrix * vec4(vP, 1.)).z; al *= sat((eyeDepth(ivec2(gl_FragCoord.xy * uDep.z)) - z) / 14.) * smoothstep(30., 90., z);
      vec3 d = normalize(vP - uCam); float ph = .16 + .55 * pow(max(dot(d, uSun), 0.), 3.);
      vec3 c = uSunCol * ph * max(vS, .0) + uAmbSky * .62 + uTwi * .22 + beam(vP, -d) * .55;
      o = vec4(haze(c, vP), 1.) * al;
    }
  `
  }));
  plumes.frustumCulled = false;
  plumes.matrixAutoUpdate = false;
  plumes.renderOrder = -2;
  G.fx.air.add(plumes);
  // the strongest crests first, so that a weak machine keeps the best ones
  const order = Array.from({ length: all }, (_, i) => i).sort((a, b) => crest[b * 3 + 1] - crest[a * 3 + 1]);
  order.forEach((c, k) => {
    const i = CURTAINS + k, f = 0.7 + R() * 0.8;
    at.aA.array.set([crest[c * 3] / 8, crest[c * 3 + 1] / 8 - 2, crest[c * 3 + 2] / 8, R()], i * 4);
    at.aB.array.set([150 * f, -4 - R() * 16, 34 * f, 20 + R() * 22], i * 4);
    at.aK.array.set([0, 0.55 + R() * 0.45, 0, 0], i * 4);
  });
  const streams = Array.from({ length: CURTAINS }, (_, i) => ({ i, k: 0, want: 0 }));
  streams.forEach((s) => at.aK.array.set([1, 0, 0, 0], s.i * 4));
  /** curtain i falls from p, h metres deep, w wide; strength 0..1 */
  const curtain = (i, p, h, w, strength) => {
    const s = streams[i];
    if (!s) return;
    at.aA.array.set([p.x, p.y, p.z, i * 0.137 % 1], s.i * 4);
    at.aB.array.set([3, -h, 1.5, w], s.i * 4);
    s.want = strength;
  };

  // ---------------------------------------------------------------- flakes: a box of air that goes along with the camera
  const NF = 420, [fGeo, fA] = quads(NF, ['aA']);
  for (let i = 0; i < NF * 4; i++) fA.aA.array[i] = R();
  const uGo = { value: new THREE.Vector3() }, uVel = { value: new THREE.Vector3(1, -1, 0) }, flakes = own.add(new THREE.Mesh(fGeo, own.shader({
    ...PREMUL, uniforms: { ...uniforms, uGo, uVel }, vertexShader: lit + /* glsl */`
    uniform vec3 uGo, uVel; in vec4 aA; out vec2 vQ; out float vA; out vec3 vC;
    void main() {
      vec3 b = vec3(34., 20., 34.), p = mod(aA.xyz * b + uGo * (.65 + .7 * aA.w) + vec3(sin(uTime * 1.1 + aA.w * 40.), cos(uTime * .8 + aA.w * 31.), sin(uTime + aA.w * 23.)) * .6 - uCam, b) - b * .5, w = uCam + p;
      vec4 v = viewMatrix * vec4(w, 1.); vec2 m = (viewMatrix * vec4(uVel * .014 * (.6 + aA.w), 0.)).xy; float D = -v.z, r = max(.007 + .015 * aA.w * aA.w, .9 * D * uPix), l = length(m) + 1e-5; vec2 u = m / l, s = vec2(-u.y, u.x);
      vA = smoothstep(.9, 2.2, D) * smoothstep(17., 8., length(p)) * min(1., .020 / r); v.xy += u * position.y * (r + l) + s * position.x * r; vQ = position.xy;
      vC = uSunCol * .42 * sunAt(w, vec3(0., 1., 0.), 1.) + uAmbSky * .75 + beam(w, normalize(uCam - w)) * 1.5; gl_Position = projectionMatrix * v;
    }
  `, fragmentShader: 'in vec2 vQ; in float vA; in vec3 vC; void main() { float r = dot(vQ, vQ); if (r > 1.) discard; float a = (1. - r) * vA; o = vec4(vC * a, a * .5); }'
  })), 12);

  return {
    curtain, /** 0 = calm, 1 = as always, 2 = storm */ gust, /** 0..1: snow is falling thickly */ shower: 0,
    step(w, time, wind) {
      uVel.value.set(wind * 1.5, -1.5, 0.8);
      uGo.value.addScaledVector(uVel.value, w * 0.75);
      let any = false;
      for (const s of streams) {
        const k = s.k + (s.want - s.k) * (1 - Math.exp(-1.6 * w));
        if (Math.abs(k - s.k) > 1e-4) any = true;
        s.k = k;
        at.aK.array[s.i * 4 + 1] = k;
      }
      if (any || time < 1) for (const k in at) at[k].needsUpdate = true;
    },
    look(glass) {
      flakes.visible = !glass && tier.motes > 0;
      fGeo.instanceCount = Math.min(NF, Math.round(tier.motes * 2.6 * (1 + 1.7 * this.shower)));
      plumes.visible = true;
      geo.instanceCount = CURTAINS + Math.round(all * Math.min(1, 0.25 + tier.many * 0.55));
    },
    dispose() { G.fx.air.remove(plumes); }
  };
}
