// The weather of the storm fjord: a black ceiling of cloud with one burning slit under its edge, lightning (in the cloud, and bolts that stand on the sea or the mountains), rain, the turning beam of a lighthouse.
// The sky is also drawn into a small panorama every frame: that is what the water, the wet rock and polished metal mirror, lightning included.
import * as THREE from 'three';
import { RAD, TAU, clamp, damp, f1, lerp, rng, sstep } from './core.js';
import { PREMUL } from './fx.js';
import { SKY_AZ, SKY_EL } from './metal.js';
import { SEA } from './fjord-sea.js';

const PANO = [768, 160], BOLT = 260;   // size of the mirrored sky; pieces of a bolt

export function createStorm(core, own, ceilingPic, reduced) {
  const { U, tier, quad, renderer, pass } = core, R = rng(31), V = new THREE.Vector3(), V2 = new THREE.Vector3();
  const ceiling = (() => {
    const n = ceilingPic.width, [a, b, c] = ceilingPic.tex.map((value) => ({ value }));
    const out = own.once(n, n, 'uniform sampler2D ta, tb, tc; void main() { vec2 u = vec2(vUv.x, clamp(vUv.y, .001, .999)); o = vec4(texture(ta, u).r, texture(tb, u).r, texture(tc, u).r, 1.); }', { ta: a, tb: b, tc: c }, { anisotropy: 8 });
    ceilingPic.free();
    return out;
  })();
  const pano = own.keep(new THREE.WebGLRenderTarget(...PANO, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping }));
  pano.bytes = PANO[0] * PANO[1] * 8 * 1.33;
  const shared = own.keep(new THREE.WebGLRenderTarget(512, 112, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping }));
  const uniforms = {
    uPano: { value: pano.texture }, uStrike: { value: 0 }, uSheet: { value: new THREE.Vector4(0, 0, 1, 0) }, uBeamP: { value: new THREE.Vector4(0, 0, 0, 0) }, uBeamD: { value: new THREE.Vector4(0, 0, 1, 0.99) }, uBeamC: { value: new THREE.Vector3(1, 1, 1) }, uCeil: { value: ceiling }, uDrift: { value: 0 }, uSlit: { value: 1 }, uNight: { value: 0 }, uOpen: { value: 0 }, uMist: { value: 0 }, uSun0: { value: new THREE.Vector3(0, 0, -1) }, uSunRed: { value: new THREE.Vector3() }, uSunSky: { value: new THREE.Vector3(0, 0, -1) }
  };
  // for every material of the place: the mirrored sky, and what the turning beam throws on things
  const glsl = /* glsl */`
    uniform sampler2D uPano; uniform float uStrike; uniform vec4 uBeamP, uBeamD; uniform vec3 uBeamC;
    vec3 pano(vec3 d, float lod) { float e = asin(clamp(d.y, 0., 1.)) * .63662; return textureLod(uPano, vec2(atan(d.x, -d.z) * .159155 + .5, sqrt(e)), lod).rgb; }
    vec3 beam(vec3 p, vec3 n) {
      if (uBeamP.w <= 0.) return vec3(0.);
      vec3 d = p - uBeamP.xyz; float l = length(d), c = dot(d / l, uBeamD.xyz), e = 1. - uBeamD.w;
      float k = smoothstep(1. - e, 1. - e * .35, c);
      return uBeamC * k * (uBeamP.w * (.25 + .75 * max(dot(n, -d / l), 0.)) / (1. + l * l * 2.2e-6));
    }
  `;

  // ================================================================ the sky
  const SKY = /* glsl */`
    uniform sampler2D uCeil; uniform vec3 uSun0, uSunRed, uSunSky; uniform vec4 uSheet; uniform float uDrift, uSlit, uNight, uOpen, uMist, uStrike;
    // the ceiling: where the view meets a dome of cloud 950 m over the sea
    vec4 cloudAt(vec3 d, out float dist) {
      const float RR = 52000., HH = 950.; dist = sqrt(RR * RR * d.y * d.y + 2. * RR * HH) - RR * d.y;
      vec2 p = d.xz * dist; vec2 q = p + vec2(uDrift * .35, uDrift);
      vec4 a = texture(uCeil, q / 5200.), b = texture(uCeil, q.yx / 13900. + .37), c = texture(uCeil, q / 1730. + .61);
      return vec4(a.r * .62 + b.r * .38 + (c.r - .5) * .22, a.g * .55 + b.g * .45 + (c.g - .5) * .16, a.b * .5 + b.b * .5, p.y);
    }
    vec3 stormSky(vec3 d, float fine) {
      float az = atan(d.x, -d.z), saz = atan(uSun0.x, -uSun0.z), da = az - saz, el = asin(clamp(d.y, -1., 1.)), e = max(el, 0.);
      // ---- behind the cloud: the slit. White-hot where the sun goes down, then red, and the first blue of the night
      float near = exp(-da * da * 9.), wide_ = exp(-da * da * 2.6);
      vec3 slit = mix(vec3(.030, .034, .060), vec3(.50, .085, .045), wide_) * exp(-e * 7.) + vec3(1.6, .30, .040) * near * exp(-pow((e - .008) * 30., 2.)) + vec3(1.1, .115, .040) * wide_ * exp(-e * 26.);
      slit = mix(slit, vec3(.10, .055, .10) * (.3 + wide_), smoothstep(.05, .17, e));
      slit = mix(slit, mix(vec3(1.5, .62, .24), vec3(.16, .26, .44), smoothstep(.02, .30, e)) * (.35 + .65 * wide_), uOpen * .75);
      float sd = acos(clamp(dot(d, uSunSky), -1., 1.)); slit += vec3(14., 3.6, .55) * smoothstep(.0150, .0120, sd) * smoothstep(-.004, .003, el) + vec3(3.4, .58, .075) * exp(-sd * sd * 700.) + vec3(.80, .13, .025) * exp(-sd * 9.);
      // thin bars of cloud lie across it, their lower edges on fire
      float bar = texture(uNoise, vec2(az * .55 + uDrift * 1e-5, e * 7.5 + .15)).r * .6 + texture(uNoise, vec2(az * 1.9, e * 21.)).r * .4, k = smoothstep(.50, .60, bar) * smoothstep(.034, .062, e);
      slit = mix(slit, mix(vec3(.030, .018, .030), vec3(1.5, .24, .050) * wide_, smoothstep(.60, .51, bar) * .8), k * .85);
      slit *= uSlit;
      slit = mix(slit, vec3(.62, .78, 1.) * dot(slit, vec3(.26, .55, .19)) * .9, uNight);   // the long watch (watch-fjord.js): later in the night the moon stands in the gap
      // ---- the ceiling and its torn edge
      float dist; vec4 c = cloudAt(vec3(d.x, max(d.y, 0.), d.z), dist); float at_ = mix(7600., 3100., uOpen), edge = -c.w - at_ + (c.g - .5) * 3600. + (texture(uNoise, vec2(az * 2.3, .3)).r - .5) * 2400.;
      float cover = 1. - smoothstep(-300., 700., edge), low = max(at_ - dist, 0.), under = exp(-low / mix(900., 2100., uOpen)) * .85 + exp(-max(-edge, 0.) / 800.) * .22, far_ = exp(-low / 3600.);
      vec3 deep = uAmbSky * mix(.07, .62, smoothstep(.20, .84, c.g)) * (.50 + .6 * smoothstep(0., .7, d.y));
      vec3 red = uSunRed * (smoothstep(.35, .95, c.r) * .66 + .02) * (under * (.10 + 1.0 * wide_) + far_ * .050 * wide_) * uSlit;
      // lightning inside the cloud: bright where the cloud is thin, the pouches stay dark against it
      vec2 lp = d.xz * dist - uSheet.xy; float glow = uSheet.w * exp(-dot(lp, lp) / (uSheet.z * uSheet.z)) * (.18 + 1.5 * c.b * c.b) * (.35 + .9 * c.g);
      vec3 cl = deep + red + vec3(.62, .78, 1.12) * glow * 3.4 + vec3(.40, .52, .75) * uSheet.w * .10 * c.g;
      cl = mix(cl, mix(uHazeNear, uHazeFar, .35) * .8 + uGlow * wide_ * .16 * uSlit, smoothstep(3800., 10500., dist) * .66 * (1. - under * .6));
      vec3 col = mix(slit, cl, cover);
      // ---- rain that hangs from the ceiling in front of it, slanting with the wind
      float s1 = az * 3.1 - e * .9 + uDrift * 5e-5, v = textureLod(uNoise, vec2(s1 * .19, .21), 2.).r * .7 + textureLod(uNoise, vec2(s1 * .83 - e * .3, .64), 2.).r * .3, fall = smoothstep(.40, .66, v) * smoothstep(.36, .03, e);
      col = mix(col, uHazeNear * .85 + uGlow * wide_ * .55 * uSlit + vec3(.30, .38, .55) * uSheet.w * .12, fall * .55);
      // ---- mountains beyond the last real rock, each layer paler; they leave the sun a way out to sea
      for (int i = 0; i < 3; i++) {
        float f = float(i), x = az * (1.7 - f * .3) + f * 2.7, open = smoothstep(.055 + f * .02, .30 + f * .04, abs(da + .012 - f * .02)), a = texture(uNoise, vec2(x * .33, .13 + f * .31)).r, b = texture(uNoise, vec2(x * 1.37, .57 + f * .17)).r, g = texture(uNoise, vec2(x * 4.1, .31 + f * .23)).r;
        float h = open * (.022 + (2. - f) * .022 + max(a - .40, 0.) * .34 + (b - .5) * .055 + (g - .5) * .013) - .004;
        float m = smoothstep(uPix * fine, -uPix * fine, el - h);
        vec3 far = mix(uHazeFar, uHazeNear, .40 + f * .25) * (.78 - f * .12) + uGlow * exp(-da * da * 6.) * (.42 - f * .10) * uSlit;
        far *= .86 + .24 * texture(uNoise, vec2(x * 2.7, el * 11. + f)).r + .25 * smoothstep(h - .03, h, el);
        col = mix(col, far, m);
      }
      // a squall closes over the sky as well, thinner towards the zenith
      float s_ = toSun(d); col = mix(col, uHazeFar * .92 + uGlow * s_ * s_ * uAir.w * .92, uMist * mix(1., .50, smoothstep(.12, .75, d.y)));
      col = mix(col, vec3(.004, .020, .022) + uAmbSky * .05, smoothstep(-.004, -.03, el));   // below the horizon there is only sea
      return max(col, 0.);
    }
  `;
  const skyMat = own.shader({
    depthWrite: false, uniforms: { ...uniforms, uInv: { value: new THREE.Matrix4() } }, vertexShader: 'uniform mat4 uInv; out vec3 vD; void main() { vec4 w = uInv * vec4(position.xy, 1., 1.); vD = w.xyz / w.w - uCam; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: SKY + 'in vec3 vD; void main() { o = vec4(stormSky(normalize(vD), 1.), 1.); }'
  });
  const skyMesh = own.add(new THREE.Mesh(quad.geometry, skyMat), 5);
  // the same sky for mirrors, with the walls of the fjord standing in it. uWall: how high the rock stands for each direction, seen from the middle of the water
  const uWall = { value: null };
  const panoMat = own.shader({
    depthTest: false, depthWrite: false, uniforms: { ...uniforms, uWall }, vertexShader: 'out vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: SKY + /* glsl */`
    uniform sampler2D uWall; in vec2 vU;
    void main() {
      float az = (vU.x - .5) * 6.28319, el = vU.y * vU.y * 1.5708; vec3 d = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)), c = stormSky(d, 12.);
      float w = texture(uWall, vec2(vU.x, .5)).r * 1.2, n = texture(uNoise, vec2(az * 2.1, el * 2.3)).r;
      vec3 rock = mix(uHazeNear * .55 + uAmbSky * .10 * n, uHazeFar * .7 + uGlow * .3, smoothstep(.30, .06, w)) + uSunCol * uStrike * .035 * n;
      o = vec4(min(mix(c, rock, smoothstep(.012, -.02, el - w)), 30.), 1.);
    }
  `
  });
  // and once more in the form the shared metal knows: light, light of the sky, -, cover
  const metalMat = own.shader({
    depthTest: false, depthWrite: false, uniforms, vertexShader: 'out vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: SKY + /* glsl */`
    in vec2 vU;
    void main() {
      float az = (vU.x - .5) * ${f1(SKY_AZ)}, el = vU.y * ${f1(SKY_EL)}, dist; vec3 d = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)); vec4 c = cloudAt(d, dist);
      float edge = -c.w - 7600. + (c.g - .5) * 3600., da = az - atan(uSun0.x, -uSun0.z); o = vec4(smoothstep(.3, .95, c.r) * exp(-max(-edge, 0.) / 2600.) * exp(-da * da), c.g, 0., 1. - smoothstep(-300., 900., edge));
    }
  `
  });

  // ================================================================ a bolt: a crooked path from the cloud to the ground with branches
  const boltGeo = own.keep(new THREE.BufferGeometry()), bP = new Float32Array(BOLT * 4 * 3), bT = new Float32Array(BOLT * 4 * 3), bS = new Float32Array(BOLT * 4 * 3), bI = [];
  for (let i = 0; i < BOLT; i++) {
    const q = i * 4;
    bI.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
  }
  for (const [n, a] of [['position', bP], ['aT', bT], ['aS', bS]]) boltGeo.setAttribute(n, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
  boltGeo.setIndex(bI);
  const boltMat = own.shader({
    ...PREMUL, side: THREE.DoubleSide, uniforms: { uK: { value: new THREE.Vector4() } }, vertexShader: /* glsl */`
    in vec3 aT, aS; out vec2 vQ; out float vB;   // aS: side, width, brightness
    void main() {
      vec3 v = position - uCam; float D = length(v), w = max(aS.y * 11., 9. * D * uPix); vec3 s = normalize(cross(normalize(aT), v));
      vQ = vec2(aS.x, aS.y * 1.5 / w); vB = aS.z;
      gl_Position = projectionMatrix * viewMatrix * vec4(position + s * aS.x * w, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform vec4 uK; in vec2 vQ; in float vB;
    void main() {
      float r = abs(vQ.x), core = smoothstep(max(vQ.y, .13), 0., r), halo = pow(1. - r, 3.);
      float along = step(vB, uK.y * 2.);   // the bolt grows down in the first blink
      o = vec4((vec3(26., 30., 40.) * core + vec3(2.6, 3.6, 7.2) * halo * .55) * uK.x * min(vB, 1.) , 0.) * 1.;
    }
  `
  });
  const bolt = own.add(new THREE.Mesh(boltGeo, boltMat), 6);
  bolt.visible = false;
  function drawBolt(from, to) {
    let n = 0;
    const seg = (a, b, w, k) => {
      if (n >= BOLT) return;
      const tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z;
      for (let e = 0; e < 4; e++) {
        const p = e < 2 ? a : b, q = (n * 4 + e) * 3;
        bP[q] = p.x;
        bP[q + 1] = p.y;
        bP[q + 2] = p.z;
        bT[q] = tx;
        bT[q + 1] = ty;
        bT[q + 2] = tz;
        bS[q] = e & 1 ? 1 : -1;
        bS[q + 1] = w;
        bS[q + 2] = k;
      }
      n++;
    };
    const path = (a, b, w, k, depth) => {
      // midpoints pushed aside again and again: the shape real sparks take
      let pts = [a.clone(), b.clone()];
      const L = a.distanceTo(b), levels = depth ? 4 : 6;
      for (let l = 0, s = L * 0.17; l < levels; l++, s *= 0.56) {
        const q = [pts[0]];
        for (let i = 1; i < pts.length; i++) {
          const m = pts[i - 1].clone().lerp(pts[i], 0.42 + R() * 0.16);
          m.x += (R() - 0.5) * s * 1.5;
          m.y += (R() - 0.5) * s * 0.5;
          m.z += (R() - 0.5) * s * 1.5;
          q.push(m, pts[i]);
        }
        pts = q;
      }
      for (let i = 1; i < pts.length; i++) seg(pts[i - 1], pts[i], w * (1 - 0.4 * i / pts.length), k * (depth ? 1 - 0.8 * i / pts.length : 1));
      if (depth < 2) for (let i = 4; i < pts.length * 0.8; i += depth ? 9 : 7) if (R() < 0.62) {
        const p = pts[i], l = L * (0.12 + R() * 0.24) * (depth ? 0.5 : 1), g = V.copy(b).sub(a).normalize(), e = p.clone().addScaledVector(g, l * 0.8);
        e.x += (R() - 0.5) * l * 1.5;
        e.z += (R() - 0.5) * l * 1.5;
        path(p, e, w * 0.45, k * 0.42, depth + 1);
      }
    };
    path(from, to, 2.2, 1, 0);
    boltGeo.setDrawRange(0, n * 6);
    for (const k of ['position', 'aT', 'aS']) boltGeo.attributes[k].needsUpdate = true;
  }

  // ================================================================ when it strikes
  const S = { t: 0, next: 5, k: 0, bolt: 0, strokes: [], from: new THREE.Vector3(), to: new THREE.Vector3(), dir: new THREE.Vector3(), swap: false, sheet: 0, heard: true, auto: true, seen: 0, power: 1 };
  /** at: [x, z] where it stands, y: what it hits (the sea by default); none: a glow in the cloud somewhere ahead. Two strokes, never more: easy on the eyes */
  function strike({ at = null, y = SEA, power = 1, lean = 0 } = {}) {
    S.t = 0;
    S.power = power * (reduced ? 0.45 : 1);
    S.strokes = reduced ? [[0, 0.22, 1]] : [[0, 0.055, 0.85], [0.13 + R() * 0.05, 0.15, 1]];
    S.isBolt = !!at;
    S.heard = false;
    if (at) {
      S.to.set(at[0], y, at[1]);
      S.from.set(at[0] + (R() - 0.5) * 420 + lean, SEA + 900, at[1] + (R() - 0.5) * 300 - 80);
      drawBolt(S.from, S.to);
      S.dir.set(at[0], SEA + 620, at[1]);
    } else {
      const a = (R() - 0.5) * 1.5, d = 1500 + R() * 3600;
      S.dir.set(Math.sin(a) * d, SEA + 950, -Math.cos(a) * d);
    }
    uniforms.uSheet.value.set(S.dir.x, S.dir.z, at ? 1500 : 1900 + R() * 900, 0);
  }
  /** t: seconds of the player (light does not wait for slow motion) */
  function lightningStep(dt) {
    S.t += dt;
    let k = 0;
    for (const [t0, tau, a] of S.strokes) if (S.t >= t0) k = Math.max(k, a * Math.exp(-(S.t - t0) / tau) * sstep(-0.001, 0.02, S.t - t0 + 0.012));
    S.k = k < 0.012 ? 0 : k * S.power;
    if (S.auto && (S.next -= dt) < 0) {
      S.next = 4.5 + R() * 6.5;
      S.seen++;
      if (S.seen % 3 === 0) strike({ at: [(R() - 0.5) * 900, -1700 - R() * 1500], power: 0.75 });
      else strike({ power: 0.45 + R() * 0.3 });
    }
  }

  // ================================================================ rain: streaks in a box of air that goes with the camera, and grows with the glass, so that it looks the same through the scope
  const NR = { low: 1100, medium: 2000, high: 5200 }, rainGeo = own.keep(new THREE.InstancedBufferGeometry()), rA = new Float32Array(NR.high * 4);
  for (let i = 0; i < rA.length; i++) rA[i] = R();
  // copies: freeing the rain frees its buffers, and the shared square needs its own for every full-screen pass
  rainGeo.setIndex(quad.geometry.index.clone());
  rainGeo.setAttribute('position', quad.geometry.attributes.position.clone());
  rainGeo.setAttribute('aA', new THREE.InstancedBufferAttribute(rA, 4));
  const uRain = { value: new THREE.Vector4(1, 0, 1, 1) }, uFall = { value: new THREE.Vector3() }, uVel = { value: new THREE.Vector3(3, -27, 2) };
  const rain = own.add(new THREE.Mesh(rainGeo, own.shader({
    ...PREMUL, side: THREE.DoubleSide, uniforms: { ...uniforms, uRain, uFall, uVel }, vertexShader: /* glsl */`
    uniform vec4 uRain; uniform vec3 uFall, uVel; in vec4 aA; out vec2 vQ; out float vA; out vec3 vP;
    const vec3 B = vec3(23., 17., 23.);
    void main() {
      vec3 q = fract(aA.xyz + uFall * (.8 + .4 * aA.w) - uCam / B) - .5, p = q * B * uRain.x;
      vec3 v = normalize(uVel), s = normalize(cross(v, p + 1e-3)); float D = length(p) + .01, w = max(.0036 * uRain.x, .55 * D * uPix), l = (.16 + .26 * aA.w) * uRain.x;
      vP = uCam + p + s * position.x * w + v * position.y * l; vQ = position.xy;
      vA = smoothstep(2.0, 5., D / uRain.x) * smoothstep(11.4, 8., length(q * B)) * (.30 + .70 * aA.w) * uRain.z * min(1., .0036 * uRain.x / w * 2.2);
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: glsl + /* glsl */`
    in vec2 vQ; in float vA; in vec3 vP;
    void main() {
      float a = (1. - vQ.x * vQ.x) * smoothstep(1., .1, abs(vQ.y)) * vA; vec3 d = normalize(vP - uCam); float s = toSun(d);
      vec3 c = uAmbSky * 4.6 + uGlow * pow(s, 6.) * 1.8 * smoothstep(-.35, .05, d.y) + uSunCol * uStrike * .16 + beam(vP, -d) * .35 + bang(vP, -d) * .5;
      o = vec4(c * a * .60, a * .16);
    }
  `
  })), 12);

  // ================================================================ the beam of a lighthouse: a cone of lit rain
  const beamGeo = own.keep(new THREE.BufferGeometry());
  {
    const P = [], I = [], n = 40, m = 12;
    for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
      P.push(j / n * TAU, i / m, 0);
      if (i < m && j < n) {
        const q = i * (n + 1) + j;
        I.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1);
      }
    }
    beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    beamGeo.setIndex(I);
  }
  const uCone = { value: new THREE.Vector4(1100, 4, 0, 1) };   // length, radius at the lamp, -, brightness
  const beamMesh = own.add(new THREE.Mesh(beamGeo, own.shader({
    ...PREMUL, side: THREE.DoubleSide, uniforms: { ...uniforms, uCone }, vertexShader: /* glsl */`
    uniform vec4 uBeamP, uBeamD, uCone; out vec3 vP, vN; out float vT;
    void main() {
      vec3 d = uBeamD.xyz, r = normalize(cross(d, vec3(0., 1., 0.))), u = cross(r, d); float t = position.y * position.y, k = sqrt(1. - uBeamD.w * uBeamD.w) / uBeamD.w * .62, R = uCone.y + t * uCone.x * k;
      vec3 e = r * cos(position.x) + u * sin(position.x);
      vP = uBeamP.xyz + d * t * uCone.x + e * R; vN = normalize(e - d * k); vT = t;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform vec4 uCone, uBeamD; uniform vec3 uBeamC; in vec3 vP, vN; in float vT;
    void main() {
      vec3 V = normalize(uCam - vP); float e = abs(dot(normalize(vN), V)), n = texture(uNoise, vP.xy / 71. + vec2(uTime * .03, uTime * .21) + vP.z / 130.).r * .6 + texture(uNoise, vP.zy / 23. + vec2(0., uTime * .5)).r * .4;
      e *= 1. - smoothstep(.80, .97, abs(dot(V, uBeamD.xyz)));   // whoever looks along it sees the lamp, not a pipe
      float a = pow(e, 1.7) * pow(1. - vT, 1.6) * (.45 + 1.1 * n) * smoothstep(0., 30., length(uCam - vP));
      o = vec4(uBeamC * a * uCone.w * .064, 0.);
    }
  `
  })), 13);
  beamMesh.visible = false;

  // ================================================================ light of the moment: the base colours of the place, lifted by lightning
  const base = {}, dawn = { uSunCol: new THREE.Vector3(6.4, 2.9, 0.95), uAmbSky: new THREE.Vector3(0.20, 0.235, 0.295), uGlow: new THREE.Vector3(0.62, 0.24, 0.07), uHazeFar: new THREE.Vector3(0.20, 0.15, 0.13), uHorizon: new THREE.Vector3(0.42, 0.24, 0.14) }, now = {}, sun0 = uniforms.uSun0.value;
  const NAMES = ['uSunCol', 'uAmbSky', 'uBounce', 'uAmbLow', 'uZenith', 'uMidSky', 'uHorizon', 'uHazeNear', 'uHazeFar', 'uGlow'];
  const storm = {
    S, uniforms, glsl, strike, uRain, uCone, skyMesh, rain, beam: { on: false, p: new THREE.Vector3(), d: new THREE.Vector3(0, 0, 1), power: 1, half: 4 * RAD, c: new THREE.Vector3(3.4, 2.7, 1.7), show: 1 }, /** 0 clear .. 1 a wall of rain */ wet: 0.75, slit: 1, /** 0 storm .. 1 the cloud has torn open and the last sun comes in */ open: 0, /** how much of the sky the squall hides */ mist: 0, thunder: null, setWall(t) {
      uWall.value = t;
    }, setLight(L) {
      for (const k of NAMES) {
        base[k] = L.colours[k].clone();
        now[k] = L.colours[k].clone();
      }
      sun0.copy(core.sun);
      uniforms.uSunRed.value.copy(base.uSunCol);
      uniforms.uSunSky.value.set(sun0.x, 0.0095, sun0.z).normalize();
      storm.restore();
    }, /** back to the light of the evening, without lightning */ restore() {
      for (const k of NAMES) U[k].value.copy(base[k]);
      core.sun.copy(sun0);
      S.swap = false;
      S.k = 0;
      S.strokes = [];
      uniforms.uStrike.value = 0;
      core.shadow.stale = true;
    }, step(dt, w, wind) {
      lightningStep(dt);
      uniforms.uDrift.value += w * 14;
      const s = uRain.value.x, v = uVel.value, h = Math.sqrt(s);
      v.set(1.5 + wind * 1.9, -27, 2.5);
      uFall.value.x += v.x * w * h / 23 / s;
      uFall.value.y += v.y * w * h / 17 / s;
      uFall.value.z += v.z * w * h / 23 / s;
      if (!S.heard && storm.thunder) {
        S.heard = true;
        storm.thunder(S.isBolt, S.dir, S.power);
      }
    }, /** once a frame, before anything is drawn. The lightning takes the place of the sun for its blink, so that everything throws a hard black shadow */ light() {
      const k = S.k, swap = k > 0.10, open = storm.open;
      for (const n in dawn) now[n].lerpVectors(base[n], dawn[n], open);
      uniforms.uSunRed.value.copy(now.uSunCol);
      uniforms.uOpen.value = open;
      uniforms.uMist.value = storm.mist;
      if (swap !== S.swap) {
        S.swap = swap;
        if (swap) core.sun.copy(V.copy(S.dir).sub(V2.set(0, SEA + 60, -620))).normalize();
        else core.sun.copy(sun0);
        core.shadow.stale = true;
      }
      const back = swap ? 1 : 1 - k * 4;   // the evening sun comes back while the flash dies
      uniforms.uStrike.value = swap ? 1 : 0;
      if (swap) U.uSunCol.value.set(3.9, 4.8, 6.6).multiplyScalar(k);
      else U.uSunCol.value.copy(now.uSunCol).multiplyScalar(clamp(back, 0, 1));
      const lift = (n, a, r, g, b) => { const c = now[n], u = U[n].value; u.set(c.x + r * a * k, c.y + g * a * k, c.z + b * a * k); };
      U.uGlow.value.copy(now.uGlow);
      lift('uAmbSky', 1, 0.42, 0.55, 0.80);
      lift('uHazeNear', 1, 0.10, 0.135, 0.19);
      lift('uHazeFar', 1, 0.16, 0.21, 0.29);
      lift('uHorizon', 1, 0.5, 0.6, 0.8);
      lift('uMidSky', 1, 0.6, 0.75, 1.05);
      lift('uZenith', 1, 0.4, 0.55, 0.8);
      lift('uAmbLow', 1, 0.10, 0.13, 0.18);
      lift('uBounce', 1, 0.10, 0.14, 0.18);
      uniforms.uSheet.value.w = k * 1.15;
      uniforms.uSlit.value = storm.slit;
      bolt.visible = S.isBolt && S.t < 0.55 && k > 0.02;
      boltMat.uniforms.uK.value.set(Math.min(1, k * 1.5), S.t, 0, 0);
      const b = storm.beam;
      uniforms.uBeamP.value.set(b.p.x, b.p.y, b.p.z, b.on ? b.power : 0);
      uniforms.uBeamD.value.set(b.d.x, b.d.y, b.d.z, Math.cos(b.half));
      uniforms.uBeamC.value.copy(b.c);
      uCone.value.w = b.power * b.show;
      uCone.value.y = b.near ?? 4;
      beamMesh.visible = b.on;
      rainGeo.instanceCount = Math.round(NR[tier.name] * clamp(storm.wet * 1.1, 0, 1));
      rain.visible = storm.wet > 0.02;
    }, /** the small mirrored skies; every frame, they cost next to nothing */ mirrorSky() {
      pass(panoMat, pano);
    }, /** the picture of the clouds for the shared metal: drawn once */ metalSky() {
      pass(metalMat, shared);
      U.uSky.value = shared.texture;
    }, sky(inverse) {
      skyMat.uniforms.uInv.value = inverse;
    }, sun0,
  };
  return storm;
}
