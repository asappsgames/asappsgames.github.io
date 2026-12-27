// The sea of clouds of the sky needles: a real volume, marched in smoke's own small buffer after the world, so that stone and machines sink into it softly.
// Its shape and its light come from one picture (sea.pic.bin, dev/canyon-sniper/needles/sea.py). On top of that it can carry waves, a bulge, hollows, lights that glow inside it, and one great hole.
import * as THREE from 'three';
import { clamp, damp, f1, sstep } from './core.js';
import { DEPTH_GLSL } from './post.js';
import { PREMUL } from './fx.js';

export const SEA = 300;                      // the middle of the clouds, metres. The rifle lies 152 m above it
const TILE = 2400, AMP = 84;                 // width of the picture in the world, height from its deepest hollow to its highest top
const RINGS = 5, GLOWS = 8, SWELLS = 4;

/** sun: direction to the sun. pic: the picture (picture() in game.js) */
export function createCloudSea(G, own, pic, sun) {
  const { core, fx } = G, { U, tier } = core, { DEPTH } = G.post;
  // the picture is laid so that its light comes from the sun
  const l = Math.hypot(sun.x, sun.z), ax = { x: -sun.z / l, z: sun.x / l }, ay = { x: -sun.x / l, z: -sun.z / l };
  const heights = pic.mini;      // the same heights for the game: a small copy
  const tex = (() => {
    const n = pic.width, [a, b, c] = pic.tex.map((value) => ({ value }));
    const out = own.once(n, n, 'uniform sampler2D ta, tb, tc; void main() { vec2 u = vec2(vUv.x, clamp(vUv.y, .0006, .9994)); o = vec4(texture(ta, u).r, texture(tb, u).r, texture(tc, u).r, 1.); }', { ta: a, tb: b, tc: c }, { anisotropy: 1 });
    pic.free();
    return out;
  })();
  const v4s = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4(0, 0, 1, 0)) }), v3s = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector3()) });
  const u = {
    uSea: { value: tex }, uInv: { value: new THREE.Matrix4() }, uFwd: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector4() }, uSteps: { value: 28 }, uRing: v4s(RINGS), uSwell: v4s(SWELLS), uGlowP: v4s(GLOWS), uGlowC: v3s(GLOWS), uHole: { value: new THREE.Vector4(0, 0, 0, 200) },
    // colours of the clouds: free tops under the sky, light from below in the crevices, the sun itself, and what shines through towards the eye
    uFlat: { value: new THREE.Vector4() }, uTop: { value: new THREE.Vector3() }, uDeep: { value: new THREE.Vector3() }, uGold: { value: new THREE.Vector3() }, uThin: { value: new THREE.Vector3() }, uCalm: { value: 1 }
  };
  const mat = own.shader({
    ...PREMUL, depthTest: false, uniforms: { ...DEPTH, ...u }, vertexShader: 'uniform mat4 uInv; out vec3 vD; void main() { vec4 w = uInv * vec4(position.xy, 1., 1.); vD = w.xyz / w.w - uCam; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: DEPTH_GLSL + /* glsl */`
    uniform sampler2D uSea; uniform vec3 uFwd, uTop, uDeep, uGold, uThin; uniform vec4 uDrift, uHole, uRing[${RINGS}], uSwell[${SWELLS}], uGlowP[${GLOWS}]; uniform vec3 uGlowC[${GLOWS}]; uniform vec4 uFlat; uniform float uSteps; in vec3 vD;
    float n1(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    // x: height over the middle of the sea, y: light of the sun, z: how open it lies
    vec3 surf(vec2 p, float lod, float near) {
      vec2 q = vec2(dot(p, vec2(${f1(ax.x)}, ${f1(ax.z)})), dot(p, vec2(${f1(ay.x)}, ${f1(ay.z)})));
      vec4 A = textureLod(uSea, (q + uDrift.xy) / ${f1(TILE)}, lod), B = textureLod(uSea, (q + uDrift.zw) / 811. + .37, lod + 1.56); float big = textureLod(uNoise, q / 5900. + .2, 0.).r;
      float h = (A.r - .5) * ${f1(AMP)} + (B.r - .5) * 17. + (big - .5) * 62.;
      if (uFlat.z > 0.) h = mix(h, uFlat.w + (A.r - .5) * 13. + (B.r - .5) * 15., smoothstep(uFlat.z * 1.5, uFlat.z * .5, distance(p, uFlat.xy)));      // a smooth place: x, z, how wide, how high
      if (near > 0.) h += (textureLod(uNoise, q / 61. + uTime * .004, 0.).r - .5) * 15. * near + (textureLod(uNoise, q.yx / 23. - uTime * .006, 0.).r - .5) * 7. * near;
      float L = A.g * .72 + B.g * .28, O = A.b * .7 + B.b * .3;
      if (near > 0.) { vec4 C = textureLod(uSea, q.yx / 233. + .61, lod + 3.36); h += (C.r - .5) * 9. * near; O = mix(O, C.b, .30 * near); }
      for (int i = 0; i < ${RINGS}; i++) if (uRing[i].w != 0.) { vec2 d = p - uRing[i].xy; float r = length(d) - uRing[i].z, w = 26. + uRing[i].z * .10, k = r / w, e = exp(-k * k) * uRing[i].w; h += e; L += clamp(-dot(d, vec2(${f1(ay.x)}, ${f1(ay.z)})) / (uRing[i].z + 30.) * k * e * .05, -.3, .4); }
      for (int i = 0; i < ${SWELLS}; i++) if (uSwell[i].w != 0.) { vec2 d = (p - uSwell[i].xy) / uSwell[i].z; float e = exp(-dot(d, d) * 1.6); h += e * uSwell[i].w; L += clamp(-dot(d, vec2(${f1(ay.x)}, ${f1(ay.z)})) * e * uSwell[i].w * .006, -.35, .4); }
      return vec3(h, L, O);
    }
    void main() {
      vec3 rd = normalize(vD); float D = eyeDepth(ivec2(gl_FragCoord.xy * uDep.z)) / max(dot(rd, uFwd), .05), top = ${f1(SEA + AMP * .5 + 30)}, low = ${f1(SEA - 74)};
      for (int i = 0; i < ${SWELLS}; i++) top = max(top, ${f1(SEA + 30)} + uSwell[i].w * 1.15);
      float t = 0.; if (uCam.y > top) { if (rd.y > -.0004) discard; t = (top - uCam.y) / rd.y; }
      float end = min(D, rd.y < -1e-4 ? (low - uCam.y) / rd.y : 2.6e4); end = min(end, 2.6e4); if (t >= end) discard;
      float j = n1(gl_FragCoord.xy), a = 0., px = uPix * uDep.z, s = 0.; vec3 sum = vec3(0.); float down = max(-rd.y, .012), tw = 0.; vec2 lo = vec2(0.);
      float dt = 0.; t += (2. + t * .004) * j;
      for (float i = 0.; i < uSteps; i++) {
        if (t > end || a > .985) break;
        vec3 p = uCam + rd * t; float soft = 4.2 + t * .0040; vec3 q = surf(p.xz, max(log2(t * px / 2.34 + .02), 0.), smoothstep(1000., 200., t)); float d = p.y - ${f1(SEA)} - q.x;
        float k = 1. - smoothstep(-soft * 1.7, soft, d);
        if (uHole.w < 1e5 && uHole.z > 0.) k *= smoothstep(uHole.z, uHole.z + uHole.w, length(p.xz - uHole.xy) + (q.z - .5) * uHole.w * 1.1);
        dt = max(max(d, 0.) * .62 / (down + .34), soft * mix(.95, .62, k) + t * .0016);
        if (k > 0.) { float o_ = 1. - pow(1. - k * .82, dt / (soft * 1.25)); o_ *= smoothstep(0., soft * 2.4, D - t); float w = (1. - a) * o_; sum += vec3(q.y, q.z, clamp(q.x / ${f1(AMP)} + .5, 0., 1.)) * w; tw += t * w; a += w; }
        t += dt;
      }
      if (a < .004) discard;
      sum /= a; tw /= a; vec3 p = uCam + rd * tw; float g = toSun(rd);
      // inside a cloud a shadow has no edge: five looks at the sun, spread out
      float sun = 0.; vec3 across = normalize(vec3(uSun.z, 0., -uSun.x)) * (7. + tw * .006), q0 = p + vec3(0., 7., 0.); for (float i = -2.; i < 2.5; i++) { vec3 s_ = (uShS * vec4(q0 + across * (i + (j - .5) * .5), 1.)).xyz, e_ = abs(s_ - .5); sun += max(max(e_.x, e_.y), e_.z) < .497 ? pcf(uShST, s_, uShK.y * (10. + tw * .009)) : 1.; } sun *= .2;
      { vec3 s_ = (uShD * vec4(q0, 1.)).xyz, e_ = abs(s_ - .5); if (max(max(e_.x, e_.y), e_.z) < .49) sun *= mix(1., .5 * (pcf(uShDT, s_, uShK.w * 6.) + pcf(uShDT, s_ + vec3(4., 7., 0.) * uShK.w * (j - .5), uShK.w * 12.)), .8); }   // what moves throws its shadow too
      float L = sum.x * mix(.30, 1., sun), O = smoothstep(-.15, 1.05, sum.y);
      float ahead = pow(max(dot(rd, uSun), 0.), 6.);
      vec3 c = mix(vec3(.60, .58, .84), vec3(1.), sun) * (uTop * (.28 + .72 * O) * (.60 + .75 * sum.z) + uDeep * (1. - O * .8) * (1.25 - .7 * sum.z) * (.55 + .75 * g * g) + uGold * L * L * (.42 + .80 * g * g) + uThin * ahead * (.30 + .9 * L));
      for (int i = 0; i < ${GLOWS}; i++) if (uGlowP[i].w > 0.) { vec3 e = (p - uGlowP[i].xyz) / uGlowP[i].w; c += uGlowC[i] * exp(-dot(e, e) * 2.2) * (.30 + 1.0 * (1. - O)); }
      c += bang(p, vec3(0., 1., 0.)) * (.4 + .6 * O);
      a *= smoothstep(2.6e4, 1.7e4, tw); o = vec4(haze(c, p) * a, a);
    }
  `
  });
  const mesh = new THREE.Mesh(core.quad.geometry, mat);   // only its corners are borrowed for drawing; nothing here ever frees them
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = -10;
  fx.air.add(mesh);

  const rings = [], glows = [], drift = u.uDrift.value;
  const sea = {
    mesh, u, SEA, AMP,
    /** height of the clouds, roughly: for things that float on them and for splashes */
    at(x, z) {
      const q0 = x * ax.x + z * ax.z, q1 = x * ay.x + z * ay.z, { n, h } = heights, i = Math.floor(((q0 + drift.x) / TILE % 1 + 1) % 1 * n) % n, j = Math.floor(((q1 + drift.y) / TILE % 1 + 1) % 1 * n) % n;
      let y = SEA + (h[j * n + i] / 255 - 0.5) * AMP;
      const f = u.uFlat.value;
      if (f.z) y += (SEA + f.w + (h[j * n + i] / 255 - 0.5) * 13 - y) * sstep(f.z * 1.5, f.z * 0.5, Math.hypot(x - f.x, z - f.y));
      for (const s of u.uSwell.value) if (s.w) y += s.w * Math.exp(-(((x - s.x) / s.z) ** 2 + ((z - s.y) / s.z) ** 2) * 1.6);
      return y;
    },
    /** shade 0..1: something great stands before the sun */
    colours(L, shade = 0) {
      const M = { uTop: [0.22, 0.20, 0.32], uDeep: [0.26, 0.22, 0.52], uGold: [0.07, 0.07, 0.09], uThin: [0.60, 0.46, 0.40] };
      for (const k in M) u[k].value.set(...['x', 'y', 'z'].map((c, i) => L.sea[k][c] * (1 + (M[k][i] - 1) * shade)));
    },
    /** something fell in: a ring that runs outwards. k: height in metres, v: speed */
    ring(x, z, k = 18, v = 60, life = 7, r0 = 10) {
      if (rings.length >= RINGS) rings.shift();
      rings.push({ x, z, k, v, life, r0, t: 0 });
    },
    /** light inside the clouds. c: colour, r: how far it shines, life: seconds (0 = until you take it away) -> the light itself, move it with p */
    glow(p, r, c, life = 0, { grow = 0, flicker = 0 } = {}) {
      if (glows.length >= GLOWS) glows.splice(glows.findIndex((g) => g.life) < 0 ? 0 : glows.findIndex((g) => g.life), 1);
      const g = { p: p.clone(), r, c, life, grow, flicker, t: 0, k: 1 };
      glows.push(g);
      return g;
    },
    out(g) {
      const i = glows.indexOf(g);
      if (i >= 0) glows.splice(i, 1);
    },
    swell(i, x, z, r, h) { u.uSwell.value[i].set(x, z, Math.max(r, 1), h); },
    hole(x, z, r, soft = 160) { u.uHole.value.set(x, z, r, soft); },
    /** for the last picture of c11: no rings any more, and a smooth place around x, z, r wide, h over the middle of the sea */
    calm(x, z, r, h) { rings.length = 0; u.uFlat.value.set(x, z, r, h); },
    clear() {
      rings.length = glows.length = 0;
      u.uFlat.value.set(0, 0, 0, 0);
      for (const s of u.uSwell.value) s.set(0, 0, 1, 0);
      u.uHole.value.set(0, 0, 0, 200);
    },
    step(w) {
      drift.x += w * 2.2;
      drift.y += w * 1.1;
      drift.z += w * 5.0;
      drift.w -= w * 1.6;
      for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].t += w) > rings[i].life) rings.splice(i, 1);
      for (let i = glows.length - 1; i >= 0; i--) {
        const g = glows[i];
        g.t += Math.max(w, 0.002);
        g.r += g.grow * w;
        if (g.life && g.t > g.life) glows.splice(i, 1);
      }
    },
    /** once a picture */
    look(inv) {
      u.uInv.value.copy(inv);
      const e = core.cam.matrixWorld.elements;
      u.uFwd.value.set(-e[8], -e[9], -e[10]);
      u.uSteps.value = tier.name === 'high' ? 46 : tier.name === 'medium' ? 30 : 22;
      for (let i = 0; i < RINGS; i++) {
        const r = rings[i], v = u.uRing.value[i];
        if (r) v.set(r.x, r.z, r.r0 + r.v * r.t, r.k * Math.min(1, r.t * 2.5) * (1 - r.t / r.life) ** 1.4);
        else v.w = 0;
      }
      for (let i = 0; i < GLOWS; i++) {
        const g = glows[i], v = u.uGlowP.value[i];
        if (!g) { v.w = 0; continue; }
        const f = (g.life ? Math.min(1, g.t * 9) * (1 - g.t / g.life) ** 1.6 : 1) * g.k * (g.flicker ? 1 - g.flicker * (0.5 + 0.5 * Math.sin(g.t * 23) * Math.sin(g.t * 37 + 1)) : 1);
        v.set(g.p.x, g.p.y, g.p.z, g.r);
        u.uGlowC.value[i].set(g.c[0] * f, g.c[1] * f, g.c[2] * f);
      }
    },
    dispose() { fx.air.remove(mesh); },
  };
  return sea;
}
