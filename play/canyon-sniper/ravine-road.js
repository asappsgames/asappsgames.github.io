// What the digger eats: a green bank with trees that lies along the ridge between the left wall and the hill. cut(s) takes away everything before s metres; trees fall over when the drill reaches them.
import * as THREE from 'three';
import { YUP, clamp, rng, sstep } from './core.js';
import { KIND } from './ravine-plants.js';

const LEAF = [0.10, 0.17, 0.05], SOIL = [0.215, 0.112, 0.058];

export function createRoad(G, own, { layout, jungle, uCut, ground }) {
  const { fx, core } = G, r = rng(9), V3 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), road = { mouth: { x: layout.mouth[0], z: layout.mouth[1] }, dir: { x: layout.pathDir[0], z: layout.pathDir[1] }, y: 139.6, reach: layout.reach };
  const d = road.dir, at = (s, side, y, out) => out.set(road.mouth.x + d.x * s - d.z * side, y, road.mouth.z + d.z * s + d.x * side);
  // ================================================================ the bank: half a barrel of earth with grass on it. Where it is cut one looks at bare earth: the inside of the skin is painted as soil
  const bump = (s, a) => 1 + 0.16 * Math.sin(s * 0.11 + 1) * Math.sin(a * 2.3 + s * 0.05) + 0.10 * Math.sin(s * 0.31 + a * 3) + 0.05 * Math.sin(s * 0.83 + a * 7), S0 = -46, S1 = road.reach + 6, rows = 84, cols = 16, P = [], I = [];
  const high = (s) => 17 * sstep(S0, S0 + 40, s) * (0.86 + 0.20 * Math.sin(s * 0.063 + 0.6)) * (1 - 0.35 * sstep(S1 - 60, S1, s));
  const top = (s, side) => { const u = clamp(side / 24, -1, 1), a = Math.acos(-u); return road.y - 1 + Math.sin(a) * high(s) * bump(s, a); };
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const s = S0 + (S1 - S0) * i / rows, a = Math.PI * j / cols, k = bump(s, a);
    at(s, -Math.cos(a) * 24 * k, road.y - 1.4 + Math.sin(a) * high(s) * k, V3);
    P.push(V3.x, V3.y, V3.z);
    if (i < rows && j < cols) { const q = i * (cols + 1) + j; I.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1); }
  }
  const g = own.keep(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  const uDir = { value: new THREE.Vector4(road.mouth.x, road.mouth.z, d.x, d.z) }, bank = own.add(new THREE.Mesh(g, own.shader({
    side: THREE.DoubleSide, uniforms: { uCut, uDir, uLeaf: { value: jungle.leafTex } }, vertexShader: 'out vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`
    uniform sampler2D uLeaf; uniform float uCut; uniform vec4 uDir; in vec3 vP, vN;
    void main() {
      vec4 a = texture(uNoise, vP.xz / 23. + vP.y / 41.), b = texture(uNoise, vP.xz / 5.3 + vP.y / 7.); float s = dot(vP.xz - uDir.xy, uDir.zw); if (s < uCut + (b.r - .5) * 3.) discard;
      vec3 V = normalize(uCam - vP), G = normalize(vN); if (G.y < 0.) G = -G; bool in_ = dot(G, V) < 0.; float px = length(uCam - vP) * uPix, lf = 1. - smoothstep(.1, .6, px); vec4 L = texture(uLeaf, vP.xz / 13.);
      float edge = in_ ? 1. : smoothstep(uCut + 7., uCut + 1., s + (a.r - .5) * 8.);
      vec3 leaf = mix(vec3(.020, .062, .018), vec3(.125, .215, .036), clamp(mix(.45, L.a * .55 + L.b * .5, lf) * (.6 + .7 * a.g), 0., 1.)) * mix(1., .45 + .8 * L.b, lf), soil = mix(vec3(.105, .056, .034), vec3(.255, .140, .078), a.r * .5 + b.r * .7 - .1); vec3 alb = mix(leaf, soil, edge);
      vec3 N = normalize((in_ ? vec3(uDir.z, .5, uDir.w) * -1. : G) + vec3(L.r - .5, .3, L.g - .5) * -1.3 * lf * (1. - edge) + vec3(b.b - .5, 0., b.a - .5) * edge); float gn = dot(N, uSun), sh = sunAt(vP, G, 1.) * cloudShade(vP), nl = mix(smoothstep(-.25, 1., gn), max(gn, 0.), edge), ao = in_ ? .5 : .62 + .38 * G.y;
      vec3 col = alb * (uSunCol * nl * sh + uAmbSky * ao * (.66 + .5 * N.y) + uBounce * .25 * ao + uAmbLow + bang(vP, N)) + leaf * (1. - edge) * vec3(2.2, 2., .5) * uSunCol * sh * pow(max(dot(-V, uSun), 0.), 3.) * .4;
      o = vec4(haze(col, vP), 1.);
    }
  `
  })), 0.95);

  // ================================================================ trees on it
  const trees = [];
  for (let s = S0 + 14; s < S1 - 6; s += 4.4 + r() * 2.4) {
    const side = (r() * 2 - 1) * 19, big = r(), size = big > 0.72 ? 7.5 + r() * 2.5 : 3.8 + r() * 2.8, kind = big > 0.72 ? (r() < 0.6 ? KIND.ROUND : KIND.TALL) : r() < 0.3 ? KIND.PALM : r() < 0.6 ? KIND.BUSH : r() < 0.8 ? KIND.FLAT : KIND.BLOOM;
    at(s, side, top(s, side) - 0.6, V3);
    const q = new THREE.Quaternion().setFromAxisAngle(YUP, r() * 6.28), i = jungle.add(V3.x, V3.y, V3.z, kind === KIND.TALL ? size * 0.7 : size, kind, { q, rides: 2, sky: 0.95 });
    trees.push({ i, s, side, p: V3.clone(), q, size: kind === KIND.TALL ? size * 0.7 : size, a: 0, v: 0, state: 0, to: (r() - 0.5) * 1.3, axis: new THREE.Vector3() });
  }
  for (const t of trees) t.axis.set(d.z, 0, -d.x).applyAxisAngle(YUP, t.to);   // they fall away from the drill
  Object.assign(road, {
    at, top, trees, bank,
    /** everything before s metres is gone. at once: nothing falls, it is simply not there */
    cut(s, atOnce) {
      uCut.value = s;
      bank.visible = s < S1 - 2;
      for (const t of trees) {
        if (atOnce) {
          const gone = t.s < s + 2;
          Object.assign(t, { a: 0, v: 0, state: gone ? 3 : 0 });
          jungle.set(t.i, t.p.x, t.p.y, t.p.z, t.q, gone ? 0 : t.size);
        } else if (t.state === 0 && t.s < s + 4) { t.state = 1; t.v = 0.25; }
      }
    },
    /** trees that are falling. s: where the drill is */
    step(w, s) {
      for (const t of trees) {
        if (t.state === 0 || t.state === 3 || w <= 0) continue;
        if (t.state === 1) {
          t.v += (0.35 + 1.9 * Math.sin(Math.min(t.a, 1.5))) * w;
          t.a = Math.min(1.42, t.a + t.v * w);
          if (t.a >= 1.42) { t.state = 2; t.v = 0; const h = t.size * 1.6; fx.dust(t.p.x + d.x * h, t.p.y + 1, t.p.z + d.z * h, 3, 2.2, 1, LEAF); }
        }
        let size = t.size;
        if (s > t.s + 9) {   // into the drill with it
          t.v += w * 2.2;
          size = t.size * Math.max(0, 1 - t.v);
          if (size <= 0.02) { t.state = 3; size = 0; }
          if (r() < w * 24) fx.blow(t.p.x + d.x * 6, t.p.y + 5, t.p.z + d.z * 6, (r() - 0.5) * 16, 8 + r() * 10, (r() - 0.5) * 16, 1.6, 3.4, 1.6, LEAF, { heat: -0.8, alpha: 0.9, fall: 6 });
        }
        jungle.set(t.i, t.p.x, t.p.y, t.p.z, Q2.setFromAxisAngle(t.axis, t.a).multiply(t.q), size);
      }
    },
  });
  return road;
}
