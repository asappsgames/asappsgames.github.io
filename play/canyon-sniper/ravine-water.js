// The water of the ravine: lake and river, the falls, the mist they throw and the mist that lies in the valley, shafts of sun, and the ring of water that runs over the lake when something very heavy moves in it.
// Everything soft lives in fx.air (smoke's own small buffer), so it costs little and never cuts a hard line into the rock.
import * as THREE from 'three';
import { TAU, clamp, rng, sstep } from './core.js';
import { PREMUL, SPRAY } from './fx.js';
import { DEPTH_GLSL } from './post.js';

export const LEVEL = 1.2;

/** falls: [{ x, z, ax, az (which way it leaps, unit), top, foot, wide, reach (metres it leaps out), thin 0..1 }] */
export function createWaters(G, own, { land, falls, mists, beams, ground }) {
  const { core, fx } = G, { U, tier } = core, { shader, keep } = own, DEPTH = G.post.DEPTH, r = rng(23), GR = land.data.ground, [gnx, gnz] = GR.shape;

  // ================================================================ lake and river: one sheet of water, the rock stands in it
  const shoreTex = (() => {   // height of the ground, for the shallow water near the shore
    const d = new Uint8Array(gnx * gnz);
    for (let i = 0; i < gnx; i++) for (let j = 0; j < gnz; j++) d[j * gnx + i] = GR.a[i * gnz + j];
    const t = keep(new THREE.DataTexture(d, gnx, gnz, THREE.RedFormat));
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  })();
  const uRings = { value: Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, -1, 0)) }, uFoot = { value: falls.filter((f) => f.foot < 6).slice(0, 5).map((f) => new THREE.Vector4(f.x + f.ax * f.reach, f.z + f.az * f.reach, f.wide * 0.55 + 10, 1)) };
  while (uFoot.value.length < 5) uFoot.value.push(new THREE.Vector4(0, 9999, 1, 0));
  const lakeMat = shader({
    uniforms: { ...G.post.mirror, uShore: { value: shoreTex }, uMap: { value: new THREE.Vector4(GR.org[0], GR.org[1], 1 / (GR.cell * gnx), 1 / (GR.cell * gnz)) }, uUnit: { value: GR.unit * 255 }, uRings, uFoot },
    vertexShader: 'out vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`
    uniform sampler2D uMirror, uShore; uniform mat4 uMirrorM; uniform float uMirrorOn, uUnit; uniform vec4 uMap, uRings[3], uFoot[5];
    in vec3 vP;
    void main() {
      vec3 V = vP - uCam; float D = length(V), px = D * uPix; vec3 d = V / D; vec2 p = vP.xz; float t = uTime;
      vec4 a = texture(uNoise, p / 71. + vec2(t * .010, t * .006)), b = texture(uNoise, p / 23. - vec2(t * .021, -t * .013)), c = texture(uNoise, p / 6.1 + vec2(-t * .05, t * .035));
      float fine = 1. - smoothstep(.15, 1.1, px);
      vec2 s = (a.ba - .5) * .10 + (b.ba - .5) * .12 + (c.ba - .5) * .10 * fine;
      float foam = 0., stir = 0.;
      for (int i = 0; i < 5; i++) {   // where the falls come down the water boils and runs off in rings
        vec2 q = p - uFoot[i].xy; float l = length(q), k = exp(-max(l - uFoot[i].z * .5, 0.) / (uFoot[i].z * .9)) * uFoot[i].w; stir += k; foam += k * smoothstep(.62 - k * .42, .86 - k * .36, c.r * .5 + b.r * .5);
        s += q / max(l, 1.) * sin(l * .42 - t * 3.4) * exp(-l / 90.) * .12 * uFoot[i].w;
      }
      for (int i = 0; i < 3; i++) if (uRings[i].w > 0.) {   // the note of the disc, or something heavy, runs over it
        vec2 q = p - uRings[i].xy; float l = length(q), k = (uRings[i].z - l) / 15.; if (k > -1.) { float e = exp(-abs(k) * .5) * uRings[i].w; s += q / max(l, 1.) * sin(k * 2.6) * e * .55; foam += e * smoothstep(1.2, .0, abs(k)) * smoothstep(.42, .60, b.r * .5 + c.r * .5) * .8; }
      }
      vec3 n = normalize(vec3(-s.x, 1., -s.y)); float nv = max(dot(n, -d), .02), F = .02 + .98 * pow(1. - nv, 5.);
      float h = texture(uShore, (p - uMap.xy) * uMap.zw).r * uUnit - 8., shore = smoothstep(-6., 3., h + (b.r - .5) * 5.), sh = sunAt(vP, vec3(0., 1., 0.), 1.) * cloudShade(vP);
      vec3 deep = mix(vec3(.006, .072, .066), vec3(.030, .205, .150), shore * .8 + .25 * a.r + stir * .4) * (uAmbSky * .95 + uSunCol * (.05 + .34 * sh) + uAmbLow);
      vec3 q3 = reflect(d, n); q3.y = abs(q3.y) + .02;
      // what stands around it: green walls below, light between them above
      float wall = smoothstep(.62, .30, q3.y + (texture(uNoise, vec2(atan(q3.x, -q3.z) * .6, .3)).r - .5) * .5); vec3 sky = mix(skyGrad(q3), (uAmbSky * vec3(.10, .16, .11) + uBounce * vec3(.05, .07, .04)), wall * .92);
      if (uMirrorOn > .5) { vec4 m = uMirrorM * vec4(vP + vec3(s.x, 0., s.y) * min(D * .10, 34.), 1.); vec2 u = m.xy / m.w; float in_ = smoothstep(0., .03, min(min(u.x, u.y), min(1. - u.x, 1. - u.y))); if (m.w > 0.) sky = mix(sky, min(texture(uMirror, clamp(u, .002, .998)).rgb, 6.), in_); F = min(F * 1.2 + .06, 1.); }
      vec3 col = mix(deep, sky, F); vec3 H = normalize(uSun - d); col += uSunCol * sh * min(pow(max(dot(n, H), 0.), 300.) * 5., 5.);
      float lap = smoothstep(.72, .98, shore) * smoothstep(.45, .62, c.r * .6 + b.r * .4 + .10 * sin(t * .8 + p.x * .05)); foam = clamp(foam + lap * .55, 0., 1.);
      col = mix(col, vec3(.62, .70, .68) * (uSunCol * (.10 + .42 * sh) + uAmbSky * .75), foam * .85);
      col += bang(vP, vec3(0., 1., 0.)) * .10;
      o = vec4(haze(col, vP), 1.);
    }
  `
  });
  const lake = (() => {
    const g = keep(new THREE.PlaneGeometry(1640, 1760, 1, 1));
    g.rotateX(-Math.PI / 2);
    g.translate(10, LEVEL, -700);
    const m = own.add(new THREE.Mesh(g, lakeMat), 4);
    return m;
  })();

  // ================================================================ falls: sheets that tear into falling plumes
  const fallGeo = (() => {
    const P = [], A = [], B = [], I = [];
    falls.forEach((f, k) => {
      const cols = Math.max(2, Math.round(f.wide / 9)), rows = 26, b0 = P.length / 3, H = f.top - f.foot, sx = -f.az, sz = f.ax;
      for (const layer of f.thin > 0.7 ? [0] : [0, 1]) {
        const base = P.length / 3;
        for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
          const t = i / rows, u = j / cols * 2 - 1, lip = 1 - 0.30 * u * u, out = (f.reach * Math.sqrt(t) + (t > 0 ? 0 : -9)) * lip + layer * (1.5 + 5 * t), w = f.wide * 0.5 * (1 + (f.spread ?? 0.16) * t);
          P.push(f.x + f.ax * out + sx * u * w, f.top - H * t + (i ? 0 : 1.2), f.z + f.az * out + sz * u * w);
          A.push(t, u, H, k * 0.37 + layer * 0.19);
          B.push(f.wide, f.thin + layer * 0.16);
          if (i < rows && j < cols) { const q = base + i * (cols + 1) + j; I.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1); }
        }
      }
      f.first = b0;
    });
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aF', new THREE.Float32BufferAttribute(A, 4));
    g.setAttribute('aG', new THREE.Float32BufferAttribute(B, 2));
    g.setIndex(I);
    return g;
  })();
  own.add(new THREE.Mesh(fallGeo, shader({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: 'in vec4 aF; in vec2 aG; out vec4 vF; out vec2 vG; out vec3 vP; void main() { vF = aF; vG = aG; vP = position; vP.x += sin(uTime * 1.3 + aF.x * 9.) * aF.x * .5; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: /* glsl */`
    in vec4 vF; in vec2 vG; in vec3 vP;
    void main() {
      float t = vF.x, H = vF.z, s = sqrt(t + .004) * H, x = vF.y * vG.x * .5, T = uTime, px = length(vP - uCam) * uPix;
      x += (texture(uNoise, vec2(vF.w, s / 90. - T * .11)).r - .5) * 9. * t;
      float a = texture(uNoise, vec2(x / 41. + vF.w, s / 210. - T * .135)).r, b = texture(uNoise, vec2(x / 13. + vF.w * 3., s / 105. - T * .235)).r, c = texture(uNoise, vec2(x / 4.3, s / 46. - T * .52)).r;
      float th = a * .44 + b * .36 + c * .20, rim = 1. - abs(vF.y), need = mix(.24, .505, clamp(t * 1.05 * (.45 + vG.y) + vG.y * .42, 0., 1.)) + .34 * pow(max(1. - rim * 1.15, 0.), 3.);
      float k = smoothstep(need, need + mix(.10, .17, t), th) * smoothstep(0., vG.y > .17 && vG.y < .5 ? .16 : .05, t + .02) * smoothstep(0., .10, rim) * mix(1., .72, t) * smoothstep(1., .965, t);
      if (k < .004) discard;
      vec3 V = normalize(vP - uCam); float sh = sunAt(vP, vec3(0., 1., 0.), 1.), back = pow(max(dot(V, uSun), 0.), 2.), body = smoothstep(need, need + .30, th);
      vec3 grey = vec3(dot(uAmbSky, vec3(.34))); vec3 col = mix(uAmbSky, grey, .45) * (.62 + .30 * body) + uSunCol * sh * (.13 + .30 * body + .55 * back * (1. - body * .4)) + uAmbLow; col *= mix(vec3(.62, .86, .88), vec3(1.), body);
      o = vec4(haze(col + bang(vP, vec3(0., 1., 0.)) * .5, vP), k);
    }
  `
  })), 8);

  // ================================================================ mist: soft banks that drift, and what rises where water falls. kind 0 bank, 1 rising from a fall, 2 shaft of sun
  const list = [];
  for (const f of falls) {   // each fall stands in its own cloud
    const n = Math.round(clamp(f.wide / 16, 2, 7));
    for (let i = 0; i < n; i++) list.push([f.x + f.ax * (f.reach + 8) + (i - (n - 1) / 2) * f.wide / n * -f.az * 1.5, f.foot + 10, f.z + f.az * (f.reach + 12) + (i - (n - 1) / 2) * f.wide / n * f.ax * 1.5, 26 + f.wide * 0.34, f.thin > 0.6 ? 0.30 : 0.95 - 0.30 * f.thin, r(), 1, 1]);
  }
  for (const m of mists) list.push([m[0], m[1], m[2], m[3], m[4], r(), 0, m[5] ?? 0.34]);
  const mistGeo = keep(new THREE.InstancedBufferGeometry());
  mistGeo.setAttribute('position', new THREE.Float32BufferAttribute([1, 1, 0, -1, 1, 0, -1, -1, 0, 1, -1, 0], 3));
  mistGeo.setIndex([0, 1, 2, 0, 2, 3]);
  mistGeo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((m) => m.slice(0, 4))), 4));
  mistGeo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((m) => m.slice(4, 8))), 4));
  mistGeo.instanceCount = list.length;
  const uMist = { value: 1 };
  const mist = new THREE.Mesh(mistGeo, shader({
    ...PREMUL, depthTest: false, uniforms: { ...DEPTH, uMist }, vertexShader: /* glsl */`
    in vec4 iA, iB; out vec3 vP; out vec2 vQ; flat out vec4 vB; flat out float vS, vSun;   // iB: strength, number, kind, height over width
    void main() {
      vec3 c = iA.xyz; float rise = 0., life = 1., s = iA.w;
      if (iB.z > .5) { rise = fract(uTime * .045 + iB.y); life = smoothstep(0., .18, rise) * smoothstep(1., .45, rise); c.y += rise * iA.w * 1.5; s *= .55 + .85 * rise; }
      else { c.x += sin(uTime * .021 + iB.y * 40.) * iA.w * .28; c.y += sin(uTime * .034 + iB.y * 17.) * 5.; life = .72 + .28 * sin(uTime * .05 + iB.y * 23.); }
      vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Up = normalize(mix(vec3(0., 1., 0.), vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), iB.z > .5 ? .5 : .15));
      vP = c + R * position.x * s + Up * position.y * s * iB.w; vQ = position.xy; float D = length(c - uCam);
      vB = vec4(iB.x * life * smoothstep(s * .35, s * 1.5, D), iB.yz, rise); vS = s; vSun = sunAt(c + uSun * s * .3 + vec3(0., s * .2, 0.), vec3(0., 1., 0.), 1.) * .8 + .2 * sunAt(c + vec3(0., s * .6, 0.), vec3(0., 1., 0.), 1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: DEPTH_GLSL + /* glsl */`
    uniform float uMist; in vec3 vP; in vec2 vQ; flat in vec4 vB; flat in float vS, vSun;
    void main() {
      float l = dot(vQ, vQ); if (l > 1.) discard; float z = -(viewMatrix * vec4(vP, 1.)).z, near = sat((eyeDepth(ivec2(gl_FragCoord.xy * uDep.z)) - z + vS * .12) / (vS * .42)); if (near <= 0.) discard;
      vec2 q = vQ * vec2(.42, .30) + vB.y * 9.; vec2 w = vec2(texture(uNoise, q * .7 + uTime * .0045).r, texture(uNoise, q.yx * .7 + .37 - uTime * .004).r) - .5;
      float n = texture(uNoise, q + w * .30 + vec2(uTime * .006, -vB.w * .35)).r * .62 + texture(uNoise, q * 2.6 - w * .4 - vec2(uTime * .011, vB.w * .8)).r * .38, body = pow(1. - l, 1.4);
      float a = smoothstep(.34, .78, n * .72 + body * .42) * body * vB.x * near * uMist; if (a < .003) discard;
      vec3 d = normalize(vP - uCam); float back = pow(max(dot(d, uSun) * .5 + .5, 0.), 5.);
      vec3 col = uAmbSky * .78 + uAmbLow * .8 + uSunCol * vSun * (.10 + .62 * back) * (.55 + .75 * n) + uGlow * back * .4 * vSun;
      o = vec4(haze(col, vP) * a, a);
    }
  `
  }));
  mist.frustumCulled = false;
  mist.matrixAutoUpdate = false;
  mist.renderOrder = -3;
  fx.air.add(mist);

  // ================================================================ shafts of sun through the leaves: long soft quads along the light, dust drifting in them. beams: [x, y, z (where it lands), width, length, strength]
  const uBeam = { value: 1 }, beamGeo = keep(new THREE.InstancedBufferGeometry());
  beamGeo.setAttribute('position', mistGeo.attributes.position);
  beamGeo.setIndex(mistGeo.index);
  beamGeo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(beams.flatMap((b) => b.slice(0, 4))), 4));
  beamGeo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(beams.flatMap((b) => [b[4], b[5], r()])), 3));
  beamGeo.instanceCount = beams.length;
  const beam = new THREE.Mesh(beamGeo, shader({
    ...PREMUL, depthTest: false, side: THREE.DoubleSide, uniforms: { ...DEPTH, uBeam }, vertexShader: /* glsl */`
    in vec4 iA; in vec3 iB; out vec2 vQ; out float vZ, vL; flat out vec3 vB; out vec3 vP;
    void main() {
      float t = position.y * .5 + .5; vec3 c = iA.xyz + uSun * t * iB.x, v = c - uCam, s = normalize(cross(uSun, v)); vP = c + s * position.x * iA.w * (1. - .35 * t);
      vQ = vec2(position.x, t); vB = iB; vL = t * iB.x; vZ = -(viewMatrix * vec4(vP, 1.)).z; float D = length(iA.xyz + uSun * iB.x * .3 - uCam), face = abs(dot(normalize(v), uSun)); vB.y *= smoothstep(iA.w * 2., iA.w * 11., D) * smoothstep(1., .85, face) * (.75 + .25 * sin(uTime * .13 + iB.z * 30.));
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: DEPTH_GLSL + /* glsl */`
    uniform float uBeam; in vec2 vQ; in float vZ, vL; flat in vec3 vB; in vec3 vP;
    void main() {
      float near = sat((eyeDepth(ivec2(gl_FragCoord.xy * uDep.z)) - vZ) / 70.), e = 1. - vQ.x * vQ.x, stripes = texture(uNoise, vec2(vQ.x * .34 + vB.z * 7., vB.z + uTime * .004)).r * .6 + texture(uNoise, vec2(vQ.x * 1.1 + vB.z * 3., vB.z * 2. - uTime * .006)).r * .4, dust = texture(uNoise, vP.xy / 47. + vec2(uTime * .010, uTime * .004)).r;
      float a = e * e * smoothstep(.33, .70, stripes) * smoothstep(0., .34, vQ.y) * smoothstep(1., .55, vQ.y) * (.80 + .35 * dust) * near * vB.y * uBeam;
      vec3 d = normalize(vP - uCam); o = vec4(uSunCol * a * (.35 + .9 * pow(max(dot(d, uSun) * .5 + .5, 0.), 2.)), 0.);
    }
  `
  }));
  beam.frustumCulled = false;
  beam.matrixAutoUpdate = false;
  beam.renderOrder = -2;
  fx.air.add(beam);

  // ================================================================ the ring of water: a wall that runs outwards from a point of the lake
  const N1 = 120, N2 = 18, ringGeo = keep(new THREE.BufferGeometry()), uWave = { value: new THREE.Vector4(0, 0, 0, 0) }, uAge = { value: 0 };
  {
    const P = new Float32Array((N1 + 1) * N2 * 3), I = [];
    for (let i = 0; i <= N1; i++) for (let j = 0; j < N2; j++) {
      const k = (i * N2 + j) * 3;
      P[k] = i / N1 * TAU;
      P[k + 1] = j / (N2 - 1);
      if (i < N1 && j < N2 - 1) { const q = i * N2 + j; I.push(q, q + N2, q + 1, q + 1, q + N2, q + N2 + 1); }
    }
    ringGeo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    ringGeo.setIndex(I);
  }
  const wave = own.add(new THREE.Mesh(ringGeo, shader({
    side: THREE.DoubleSide, uniforms: { uWave, uAge }, vertexShader: /* glsl */`
    uniform vec4 uWave; uniform float uAge; out vec3 vP, vN; out vec3 vH;   // uWave: middle x, z, radius of the crest, height
    float high(float a, float x) {   // x metres outside the crest
      float n = texture(uNoise, vec2(cos(a), sin(a)) * .21 + uAge * .02).r - .5, m = texture(uNoise, vec2(cos(a), sin(a)) * .9 + uAge * .05).r - .5; x += n * 16.; float f = x > 0. ? exp(-x * x / 60.) : .60 * exp(x / 26.) + .40 * exp(x / 90.);
      return uWave.w * f * (1. + n * 1.1 + m * .5);
    }
    void main() {
      float a = position.x, x = mix(-118., 24., pow(position.y, .62)), R = uWave.z + x, h = high(a, x), hx = high(a, x + 1.5), ha = high(a + .03, x); R = max(R, 0.);
      vec3 e = vec3(cos(a), 0., sin(a)), s = vec3(-e.z, 0., e.x); float lean = .34 * h * smoothstep(-20., 4., x);
      vP = vec3(uWave.x, ${LEVEL.toFixed(1)}, uWave.y) + e * (R + lean) + vec3(0., h - .4, 0.); vN = normalize(cross(s * R * .03 + vec3(0., ha - h, 0.), e * 1.5 + vec3(0., hx - h, 0.))); if (vN.y < 0.) vN = -vN;
      vH = vec3(h, x, a * uWave.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform vec4 uWave; in vec3 vP, vN, vH;
    void main() {
      vec3 V = normalize(uCam - vP); vec4 a = texture(uNoise, vec2(vH.z / 37., vH.y / 26. - uTime * .3)), b = texture(uNoise, vec2(vH.z / 11., vH.y / 9. - uTime * .6)), c = texture(uNoise, vec2(vH.z / 3.7, vH.y / 3.9 - uTime));
      vec3 N = normalize(vN + vec3(a.b - .5, 0., a.a - .5) * .6 + vec3(b.b - .5, 0., b.a - .5) * .6); float nv = max(dot(N, V), .03), F = .02 + .98 * pow(1. - nv, 5.), sh = sunAt(vP + vec3(0., 2., 0.), vec3(0., 1., 0.), 1.), nl = max(dot(N, uSun), 0.), tall = sat(vH.x / 16.), thru = pow(max(dot(-V, uSun), 0.), 2.);
      vec3 col = mix(vec3(.010, .085, .075), vec3(.040, .23, .17), tall * .7 + a.r * .3) * (uAmbSky + uSunCol * (.08 + .4 * nl) * sh) + vec3(.06, .24, .15) * uSunCol * tall * (thru * .8 + .12) * sh; vec3 q = reflect(-V, N); q.y = abs(q.y); col = mix(col, skyGrad(q) * .6 + uAmbSky * .1, F * .8);
      float foam = smoothstep(.60 - .26 * tall * smoothstep(-30., 2., vH.y), .74 - .20 * tall, a.r * .45 + b.r * .33 + c.r * .22 + .14 * smoothstep(-6., 5., vH.y) * tall); col = mix(col, vec3(.70, .78, .76) * (uSunCol * (.12 + .5 * nl) * sh + uAmbSky * (.6 + .3 * N.y)) * (.55 + .7 * c.r), foam * .92);
      float edge = smoothstep(.25, 1.3, vH.x); if (edge < .5) discard; o = vec4(haze(col, vP), 1.);
    }
  `
  })), 4);
  wave.visible = false;
  const W = { on: false, t: 0, x: 0, z: 0, size: 1, spray: 0 }, rings = uRings.value.map(() => ({ t: 99, k: 0, v: 60 }));
  /** drops and torn water that stand up around whatever fell in */
  function crown(x, z, k) {
    for (let i = 0; i < 26 * k * tier.many; i++) {
      const a = r() * TAU, d = 6 + r() * 22 * k;
      fx.blow(x + Math.cos(a) * d, 3 + r() * 6, z + Math.sin(a) * d, Math.cos(a) * (5 + r() * 14), 20 + r() * 34 * Math.sqrt(k), Math.sin(a) * (5 + r() * 14), 3 + r() * 4.5 * k, 5 + 2.5 * k, 2.6 + r() * 1.8, SPRAY, { fall: 13, drag: 0.35, alpha: 0.95, heat: -0.55 });
    }
    for (let i = 0; i < 90 * k; i++) {
      const a = r() * TAU, d = 6 + r() * 26 * k;
      fx.spark(x + Math.cos(a) * d, 4, z + Math.sin(a) * d, Math.cos(a) * (6 + r() * 24), 22 + r() * 44 * Math.sqrt(k), Math.sin(a) * (6 + r() * 24), 1.8 + r() * 2, 0.3 + r() * 0.4, 2);
    }
  }

  /** a tower of water: for a second it stands higher than the trees */
  function column(x, z, k) {
    for (let i = 0; i < 44 * k * tier.many; i++) {
      const a = r() * TAU, d = r() * r() * 20 * k, up = (34 + r() * 48) * Math.sqrt(k) * (1 - d / (34 * k));
      fx.blow(x + Math.cos(a) * d, 2 + r() * 8, z + Math.sin(a) * d, Math.cos(a) * (2 + r() * 7), up, Math.sin(a) * (2 + r() * 7), 2.2 + r() * 3 * k, 3.4 + 1.6 * k, 2.6 + r() * 2.0, SPRAY, { fall: 16, drag: 0.18, alpha: 0.85, heat: -0.6 });
    }
    for (let i = 0; i < 190 * k; i++) {
      const a = r() * TAU, d = r() * 22 * k;
      fx.spark(x + Math.cos(a) * d, 4, z + Math.sin(a) * d, Math.cos(a) * (3 + r() * 22), 30 + r() * 62 * Math.sqrt(k), Math.sin(a) * (3 + r() * 22), 2.2 + r() * 2.8, 0.35 + r() * 0.55, 2);
    }
  }

  return {
    lake, mist, beam, uMist, uBeam, uRings, W, crown, column, count: list.length,
    /** a thin ring runs over the water from x, z. k: how strong */
    ring(x, z, k = 1, v = 60) {
      let j = 0;
      rings.forEach((q, i) => { if (q.t > rings[j].t) j = i; });
      Object.assign(rings[j], { t: 0, k, v });
      uRings.value[j].set(x, z, 0, k);
    },
    /** something enormous falls into the lake */
    splash(x, z, size = 1) {
      crown(x, z, size);
      if (!W.on || size > W.size * 0.6) Object.assign(W, { on: true, t: 0, x, z, size, spray: 0 });
      this.ring(x, z, size, 44);
    },
    step(w) {
      rings.forEach((q, i) => {
        if (q.t > 20) return;
        q.t += w;
        const u = uRings.value[i];
        u.z = q.t * q.v;
        u.w = q.k * Math.exp(-q.t * 0.28) * sstep(20, 14, q.t);
      });
      if (!W.on || w <= 0) return;
      W.t += w;
      const R = 14 + 46 * W.t, h = W.size * 21 * sstep(0, 0.7, W.t) * Math.exp(-W.t * 0.42);
      uWave.value.set(W.x, W.z, R, h);
      uAge.value = W.t;
      wave.visible = h > 0.5;
      if (!wave.visible) { W.on = false; return; }
      if ((W.spray -= w) < 0 && h > 3) {
        W.spray = 0.05;
        for (let i = 0; i < 2; i++) {
          const a = r() * TAU, x = W.x + Math.cos(a) * R, z = W.z + Math.sin(a) * R;
          if (ground(x, z) > 3) continue;
          fx.blow(x, h * 0.7, z, Math.cos(a) * 26, 6 + r() * h * 0.6, Math.sin(a) * 26, 4 + h * 0.3, 8, 2.4 + r(), SPRAY, { fall: 8, drag: 0.5, alpha: 0.75, heat: -0.7 });
        }
      }
    },
    reset() { W.on = false; wave.visible = false; rings.forEach((q, i) => { q.t = 99; uRings.value[i].w = 0; }); },
    dispose() { fx.air.remove(mist, beam); },
  };
}
