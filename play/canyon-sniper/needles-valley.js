// What lies under the clouds. Nobody sees it until the very end of c12: a green valley with a river that already mirrors the morning, fields, villages whose lamps still burn, and the feet of the needles that go all the way down.
// Nothing here costs anything while the clouds are closed: show(0) takes it out of the picture.
import * as THREE from 'three';
import { TAU, clamp, f1, rng } from './core.js';

const FLOOR = -345, LOW = 212;   // height of the valley; where the models of the needles end
const VILLAGES = [[-40, -1010, 88], [250, -1330, 74], [-330, -1420, 80], [120, -1760, 96], [-120, -640, 62], [430, -980, 60], [-520, -960, 64], [360, -1900, 70]];

/** needles: { name: [x, z, radius, top] } */
export function createValley(core, own, needles) {
  const uLit = { value: 0 }, uHoleV = { value: new THREE.Vector4(0, -620, 1, 0) };
  const LIGHT = /* glsl */`
    uniform float uLit; uniform vec4 uHoleV;
    // the light that falls through the hole, and the blue shade under the clouds that are left
    vec3 below(vec3 alb, vec3 p, float rise) {
      float d = length(p.xz - uHoleV.xy - vec2(0., (${f1(300)} - p.y) * -.55)), k = smoothstep(uHoleV.z * 1.45 + 220., uHoleV.z * .35, d) * uLit;
      return alb * (vec3(.22, .27, .46) * (.8 + .5 * rise) + vec3(3.9, 2.55, 1.35) * k * (.30 + .80 * rise));
    }
    vec3 mist(vec3 c, vec3 p) { float D = length(p - uCam), f = 1. - exp(-max(D - 500., 0.) * .00026); return mix(c, mix(vec3(.30, .34, .60), vec3(.95, .62, .64), .12 + .24 * uLit), clamp(f, 0., .62)); }
  `;
  const floor = new THREE.Mesh(own.keep(new THREE.PlaneGeometry(7600, 6200).rotateX(-Math.PI / 2).translate(40, FLOOR, -2300)), own.shader({
    uniforms: { uLit, uHoleV }, vertexShader: 'out vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: LIGHT + /* glsl */`
    in vec3 vP;
    float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float river(vec2 p) { float x = 60. + 230. * sin(p.y / 470. + .6) + 84. * sin(p.y / 173. + 1.) + 22. * sin(p.y / 61.); return abs(p.x - x) * .82; }
    void main() {
      vec2 p = vP.xz; float px = length(vP - uCam) * uPix; vec4 a = texture(uNoise, p / 1900.), b = texture(uNoise, p / 420.), c = texture(uNoise, p / 96.), d = texture(uNoise, p / 23.);
      float R = river(p), far = smoothstep(260., 900., R + (a.r - .5) * 700.), hill = a.r * .6 + b.r * .4; vec2 g = (a.ba - .5) * 1.7 * far + (b.ba - .5) * .8 * far; float rise = clamp(.55 + dot(g, vec2(-.4, 1.)), 0., 1.3);
      // fields: long strips that follow the river, each with its own crop, hedges between them
      float turn = floor(a.g * 3. + p.y / 640.) * .55; mat2 M = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)); vec2 q = M * p / vec2(92., 205.); q.x += h1(vec2(floor(q.y), 3.)) * .7; vec2 id = floor(q), f = fract(q); float r = h1(id), r2 = h1(id + 7.3);
      vec3 crop = r < .30 ? vec3(.105, .175, .050) : r < .50 ? vec3(.165, .215, .062) : r < .68 ? vec3(.42, .315, .085) : r < .80 ? vec3(.235, .150, .085) : r < .90 ? vec3(.070, .135, .055) : vec3(.250, .165, .290);
      crop *= .86 + .28 * r2; crop *= .90 + .20 * smoothstep(.3, .7, sin(f.x * 6.283 * floor(5. + r2 * 6.)) * .5 + .5) * smoothstep(3., 1., px); float hedge = smoothstep(.040 + px / 110., .014, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y) * 2.)); crop = mix(crop, vec3(.035, .060, .026), hedge * .8);
      vec3 wood = mix(vec3(.020, .046, .030), vec3(.070, .105, .040), smoothstep(.3, .75, c.r * .6 + d.r * .4)) * (.75 + .5 * d.g), autumn = vec3(.34, .19, .045); wood = mix(wood, autumn, smoothstep(.60, .74, b.r * .5 + c.r * .5) * .7);
      float trees = clamp(far * 1.25 + smoothstep(.58, .66, c.r * .5 + b.g * .5) * .8 - .15, 0., 1.); vec3 alb = mix(crop, wood, trees); alb = mix(alb, vec3(.085, .150, .050), smoothstep(90., 40., R) * .8);
      vec3 glow = vec3(0.);
      // villages: roofs like seeds, gardens between them, a square, and lamps
      ${VILLAGES.map(([x, z, s]) => `{ vec2 v = p - vec2(${f1(x)}, ${f1(z)}); float l = length(v) / ${f1(s)}, n = 1. - smoothstep(.55, 1., l + (c.r - .5) * .7); if (n > .01) { vec2 u = v / 15.; u.x += floor(u.y) * .37; vec2 i = floor(u), w = fract(u) - .5; float k = h1(i + ${f1(x)}), on = step(.34, k) * step(l, .97), roof = smoothstep(.40, .32, max(abs(w.x) * (1. + k * .5), abs(w.y) * 1.35)) * on; alb = mix(alb, mix(vec3(.13, .155, .06), vec3(.36, .30, .26), .4), n * .7); alb = mix(alb, mix(vec3(.46, .20, .15), vec3(.52, .36, .27), fract(k * 7.)) * (w.y > 0. ? 1.15 : .72), roof * n); glow += vec3(4.6, 2.5, .90) * smoothstep(.22, .03, length(w - vec2(.0, -.36))) * step(.52, fract(k * 13.)) * on * n; } }`).join('\n      ')}
      // a road from village to village
      float road = 1e3; ${VILLAGES.slice(1).map(([x, z], i) => `{ vec2 A = vec2(${f1(VILLAGES[i][0])}, ${f1(VILLAGES[i][1])}), B = vec2(${f1(x)}, ${f1(z)}) - A, v = p - A; float t = clamp(dot(v, B) / dot(B, B), 0., 1.); road = min(road, length(v - B * t + vec2(B.y, -B.x) * .07 * sin(t * 6.283))); }`).join(' ')}
      alb = mix(alb, vec3(.40, .34, .28), smoothstep(5.5 + px, 3.5, road) * .8 * smoothstep(20., 30., R));
      vec3 col = below(alb, vP, rise) + glow * (1. - .55 * uLit);
      float w = 25. + 9. * a.g; if (R < w + 8.) {   // the river keeps the sky
        vec3 V = normalize(uCam - vP); float t = texture(uNoise, p / 187. + uTime * .004).r * .6 + texture(uNoise, p.yx / 71. - uTime * .007).r * .4 - .5, s = pow(max(1. - V.y, 0.), 2.); vec3 water = mix(vec3(.10, .17, .28), vec3(1.7, 1.02, .58), clamp(.60 + t * .55 + s, 0., 1.)) * (.45 + .75 * uLit); col = mix(col, water, smoothstep(w + 2. + px, w - 2., R)); col = mix(col, vec3(.55, .47, .36) * (.4 + uLit), smoothstep(5. + px, 0., abs(R - w - 3.)) * .5); }
      // morning mist lies in the hollows
      col = mix(col, vec3(.62, .56, .74) * (.5 + .6 * uLit), smoothstep(.50, .78, texture(uNoise, p / 800. + uTime * .0012).r * .7 + b.r * .3) * .34);
      o = vec4(mist(col, vP), 1.);
    }
  ` }));
  // the feet of the needles: they grow broader and gather gravel around them
  const roots = (() => {
    const P = [], I = [], r = rng(31), m = 26, k = 14;
    for (const n in needles) {
      if (n[0] === 'f') continue;
      const [x, z, rad] = needles[n], b0 = P.length / 3, ph = r() * 9, w = Array.from({ length: m }, (_, j) => 0.94 + 0.13 * Math.sin(j / m * TAU * 3 + ph) + 0.08 * Math.sin(j / m * TAU * 7 + ph * 2) + (r() - 0.5) * 0.10);
      for (let i = 0; i <= k; i++) {
        const t = i / k, y = LOW + 24 - (LOW + 24 - FLOOR + 6) * t, R = rad * (0.92 + 0.85 * t ** 1.8 + 0.75 * t ** 9);
        for (let j = 0; j < m; j++) { const a = j / m * TAU, q = R * (w[j] * (1 - t * 0.3) + t * 0.3 + 0.10 * Math.sin(a * 3 + ph + t * 5)); P.push(x + Math.cos(a) * q, y, z + Math.sin(a) * q); if (i < k) { const e = b0 + i * m + j, f = b0 + i * m + (j + 1) % m; I.push(e, f, e + m, f, f + m, e + m); } }
      }
    }
    const g = own.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    return new THREE.Mesh(g, own.shader({
      side: THREE.DoubleSide, uniforms: { uLit, uHoleV }, vertexShader: 'out vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: LIGHT + /* glsl */`
      in vec3 vP, vN;
      void main() {
        vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; vec2 q = vec2(vP.x + vP.z, vP.y); float n = texture(uNoise, q / vec2(63., 190.)).r * .55 + texture(uNoise, q / vec2(17., 49.)).r * .45, cr = texture(uNoise, q / vec2(41., 120.)).g;
        vec3 alb = mix(vec3(.10, .09, .13), vec3(.27, .24, .29), smoothstep(.3, .7, n)) * mix(.55, 1., smoothstep(0., .2, cr)); float t = smoothstep(${f1(LOW)}, ${f1(FLOOR)}, vP.y); alb = mix(alb, vec3(.060, .095, .038), smoothstep(.62, .98, t + (n - .5) * .55));
        o = vec4(mist(below(alb, vP, clamp(.45 + dot(N, normalize(vec3(.2, .55, -.6))) * .7, 0., 1.2)), vP), 1.);
      }
    ` }));
  })();
  for (const m of [floor, roots]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; own.add(m, 7); }
  return { /** k: 0 hidden .. 1 the light has reached the ground. hole: middle of the opening, r: how wide it stands */ show(k, hole, r = 1) {
    floor.visible = roots.visible = k > 0;
    uLit.value = clamp(k, 0, 1);
    if (hole) uHoleV.value.set(hole.x, hole.z, r, 0);
  } };
}
