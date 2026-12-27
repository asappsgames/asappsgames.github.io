// The land of the drowned valley: meadows, pale cliffs, the floor of the lake with the grey ring that the water has left, and the firs. Baked light: sky, light thrown back, hollows, how thick the forest is; and whether the sun of `clear` reaches a point.
import * as THREE from 'three';
import { NOISE, TAU, YUP, clamp, f1, rng, sstep } from './core.js';
import { FAST_GLSL, FULL } from './valley-lake.js';

/** what the water does to a surface, for every material of the place: grey-green film below the old water line, dark and shining where it has just been, a thin line of froth where it stands. p: place, n: normal. Gives how wet (0..1); changes the colour */
export const WET_GLSL = /* glsl */`
    float wetted(inout vec3 alb, vec3 p, vec3 n, float film) {
      if (p.y > max(408., uLake.z) + 3.) return 0.;      // the water has never been here
      vec2 q = mix(vec2(p.x + p.z, p.y), p.xz * 1.1, step(.62, abs(n.y))); vec2 r = vec2(q.x * .8 + q.y * .6, q.y * .8 - q.x * .6), f = mix(vec2(3.1, 9.), vec2(4.3), step(.62, abs(n.y))); vec4 a = texture(uNoise, q / 11.) * .5 + texture(uNoise, r / 31. + .2) * .5, b = texture(uNoise, q / f) * .55 + texture(uNoise, r / f / 1.7 + .3) * .45; a = .5 + (a - .5) * 1.35; b = .5 + (b - .5) * 1.35; float h = p.y - ${f1(FULL)} + (a.r - .5) * 2.4;
      float old = smoothstep(.6, -1.6, h), ring = smoothstep(-26., -2., h) * old;                                                        // where it stood for years
      vec3 silt = mix(vec3(.155, .150, .110), vec3(.085, .105, .055), smoothstep(.38, .62, b.r * .6 + a.g * .4)); silt = mix(silt, vec3(.36, .345, .30), ring * smoothstep(.36, .62, a.r) * .55); alb = mix(alb, silt * (.62 + .75 * b.g), old * film);
      float wet = smoothstep(uLake.z + .5, uLake.z - .8, p.y + (a.g - .5) * 1.6) * smoothstep(uLake.x - .6, uLake.x + .1, p.y); alb *= mix(1., .52, wet);
      return wet;
    }`;

export function createValleyLand(core, own, G, { land, shore }, { uRain }) {
  const { U, cam, tier, shadow } = core, { keep, shader, once } = own, V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), Q1 = new THREE.Quaternion();
  const GR = land.data.ground, [gnx, gnz] = GR.shape, ground = (x, z) => {
    const u = clamp((x - GR.org[0]) / GR.cell, 0, gnx - 1.01), v = clamp((z - GR.org[1]) / GR.cell, 0, gnz - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, q = (a, b) => GR.a[a * gnz + b];
    return ((q(i, j) * (1 - g) + q(i, j + 1) * g) * (1 - f) + (q(i + 1, j) * (1 - g) + q(i + 1, j + 1) * g) * f) * GR.unit + GR.base;
  };
  // limestone: thick beds, upright cracks, hollows washed out by water. RG slope, B height, A crack
  const stone = once(1024, 1024, NOISE + /* glsl */`
    vec2 face(vec2 p) {
      vec2 q = p + (vec2(fb(p, 5.), fb(p + .37, 5.)) - .5) * vec2(.060, .030); float n = 9., y = q.y * n, k = floor(y), t = y - k, w = .3 + .7 * h2(vec2(mod(k, n), 3.)).x, m = 5. + floor(h2(vec2(mod(k, n), 5.)).x * 7.), x = q.x * m + h2(vec2(mod(k, n), 8.)).x * 5., j = floor(x), f = x - j, a = h2(vec2(mod(j, m), mod(k, n))).x;
      float e = min(f, 1. - f) / m * 1.4, d = min(t * .7, 1. - t) / n, c = smoothstep(.0, .0052, min(d, e + .006 * step(.55, a))), pit = smoothstep(.46, .30, vn(p + .4, 26.)) * .22;
      return vec2(a * .34 * w + smoothstep(0., .018, d) * .34 + smoothstep(0., .02, e) * .18 - t * .16 - pit + fb(p + .2, 11.) * .5 + fb(p, 44.) * .22, c);
    }
    void main() { float s = 1. / 1024.; vec2 h = face(vUv); o = vec4(.5 + (face(vUv + vec2(s, 0.)).x - h.x) * 3.2, .5 + (face(vUv + vec2(0., s)).x - h.x) * 3.2, h.x * .5, h.y); }
  `, {}, { anisotropy: 4 });
  const uDetail = { value: 1 }, uniforms = { uQ: { value: land.geo.rock0.userData.q }, uStone: { value: stone }, uDetail, uRain }, rockMat = shader({
    uniforms, vertexShader: 'uniform vec4 uQ; in vec4 aN, aC; out vec3 vP; out vec4 vN, vC; out float vCl; void main() { vP = position * uQ.w + uQ.xyz; vN = aN; vC = aC; vCl = cloudShade(vP); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', fragmentShader: WET_GLSL + FAST_GLSL + /* glsl */`
    uniform sampler2D uStone; uniform float uDetail, uRain; in vec3 vP; in vec4 vN, vC; in float vCl;
    void main() {
      if (drowned(vP) > 4.6) { o = vec4(haze(vec3(0.), vP), 1.); return; }
      vec3 G = normalize(vN.xyz), V = uCam - vP; float D = length(V), px = D * uPix; V /= D; vec3 A = abs(G); A *= A; A *= A; A /= A.x + A.y + A.z; float side = A.x + A.z + 1e-3, h = vP.y - ${f1(FULL)};
      vec4 big = texture(uNoise, vP.xz / 410.), mid = texture(uNoise, vP.xz / 77. + vP.y / 290.), t1 = texture(uNoise, vP.xz / 23.), t2 = texture(uNoise, vP.xz / 5.3);
      float w2 = 1. - smoothstep(.10, .50, px), w3 = (1. - smoothstep(.02, .10, px)) * uDetail, y = vP.y + (big.r - .5) * 30. + (mid.r - .5) * 6. + dot(vP.xz, vec2(.10, .05)); vec2 ux = vec2(vP.z + vP.x * .3, y), uz = vec2(vP.x - vP.z * .3, y);
      float steep = 1. - smoothstep(.52, .76, G.y + (t1.r - .5) * .20);
      vec4 c1 = vec4(.5, .5, .5, 1.), c2 = c1, c3 = c1; if (steep > .01) { c1 = (texture(uStone, ux / 128.) * A.x + texture(uStone, uz / 128. + .37) * A.z) / side; c2 = (texture(uStone, ux / 31. + .2) * A.x + texture(uStone, uz / 31. + .61) * A.z) / side; if (w3 > .01) c3 = (texture(uStone, ux / 7.7 + .4) * A.x + texture(uStone, uz / 7.7 + .1) * A.z) / side; }
      vec2 s = (c1.rg - .5) * 1.3 + (c2.rg - .5) * 1.4 * w2 + (c3.rg - .5) * .9 * w3; vec3 tx = normalize(vec3(G.z, 0., -G.x) + 1e-5), n = normalize(G + (-tx * s.x * sign(dot(tx, vec3(A.z * sign(G.z), 0., -A.x * sign(G.x))) + 1e-5) - vec3(0., 1., 0.) * s.y) * steep * 1.3);
      // cliffs: pale grey and honey, black tears where rain runs down
      vec3 rock = vec3(0.); float tear = 0.; if (steep > .004) { float crack = mix(1., c1.a, .4) * mix(1., c2.a, .55 * w2) * mix(1., c3.a, .4 * w3), bed = texture(uNoise, vec2(.27, y / 118.)).r * .6 + texture(uNoise, vec2(.71, y / 27.)).r * .4, run = texture(uNoise, vec2((vP.x * .8 + vP.z) / 43., vP.y / 330.)).r * .6 + texture(uNoise, vec2((vP.x * .8 + vP.z) / 13., vP.y / 150.)).r * .4;
      rock = mix(vec3(.265, .262, .255), vec3(.47, .435, .37), smoothstep(.36, .64, bed)); rock = mix(rock, vec3(.50, .36, .22), smoothstep(.55, .70, mid.r * .5 + bed * .5) * .5); rock *= (.62 + .75 * mix(c1.b, c2.b, .5 * w2)) * mix(.44, 1., crack); tear = smoothstep(.50, .64, run) * steep; rock *= mix(1., .50, tear * (.75 + .25 * uRain)); }
      // meadows: many greens, strips that were mown, flowers close by; the ground of the woods is dark
      float grass = 1. - steep, wood = smoothstep(.12, .60, vC.a + (t1.r - .5) * .4) * grass; vec3 green = mix(vec3(.060, .120, .022), vec3(.185, .245, .050), t1.r * .45 + t2.r * .30 + big.r * .4 - .08); green = mix(green, vec3(.235, .225, .075), smoothstep(.52, .66, mid.g * .4 + big.g * .6) * .5);
      float mown = step(.5, fract(dot(vP.xz, vec2(.034, .021)) + mid.r * .5)) * smoothstep(.42, .60, big.b); green *= 1. + .16 * (mown - .5) * smoothstep(60., 20., abs(h - 22.));
      if (w3 > .02) { vec2 q = vP.xz * 1.7, c = floor(q); float r = fract(sin(dot(c, vec2(12.98, 78.23))) * 43758.5); green = mix(green, r > .97 ? vec3(.75, .62, .10) : vec3(.72, .70, .74), step(.94, r) * smoothstep(.34, .12, length(fract(q) - .5)) * w3 * smoothstep(.4, .7, t1.g) * step(0., h)); }
      green = mix(green, vec3(.030, .050, .018) * (.7 + .7 * t2.r), wood * .9); green *= .78 + .5 * t2.r * w2;
      // through the glass: tufts, and in them blades that stand along the slope and move in the wind
      if (w3 > .02 && grass > .1) { vec2 q = vec2(vP.x + vP.z * .35, vP.y * 1.5 - vP.z * .5), g = vec2(q.x + sin(uTime * .9 + q.y * .3 + vP.x * .11) * .05, q.y); float tuft = texture(uNoise, g / vec2(2.3, 3.1)).r * .6 + texture(uNoise, g / vec2(.9, 1.6) + .3).r * .4, blade = texture(uNoise, g * vec2(1.9, .36)).g * .6 + texture(uNoise, g * vec2(4.3, .7) + .5).g * .4; green *= mix(1., (.50 + .95 * smoothstep(.34, .66, tuft)) * (.55 + .95 * smoothstep(.30, .70, blade)), w3 * .9); } vec3 alb = mix(rock, green, grass);
      alb = mix(alb, vec3(.62, .66, .72) * (.8 + .3 * t2.r), smoothstep(.50, .62, (h - 330.) / 420. + G.y * .16 + (1. - vC.b) * .28 + mid.r * .22) * smoothstep(240., 330., h) * .9);      // old snow
      // a path of stones along the shore, and what the lake has done to everything below
      alb = mix(alb, mix(vec3(.20, .19, .165), vec3(.40, .38, .33), t2.r) * (.6 + .6 * c2.b), smoothstep(3.4, .8, abs(h - .6) + (t1.r - .5) * 3.) * .75 * (1. - steep * .5)); float wet = wetted(alb, vP, G, .86);
      if (h < -8.) { vec2 q = vP.xz / 3.4; float k = texture(uNoise, q).g; alb *= mix(1., .55 + .45 * smoothstep(.02, .16, k), (1. - smoothstep(.02, .16, px)) * grass); }     // dried mud
      if (vP.y < uLake.x) { vec2 q = vP.xz * .16; float c = 1. - abs(texture(uNoise, q + uTime * .02).r + texture(uNoise, q * 1.3 - uTime * .017).r - 1.) * 5.; alb *= 1. + 1.1 * max(c, 0.) * exp((vP.y - uLake.x) / 7.) * smoothstep(.6, .05, px) * (1. - .8 * uRain); }
      wet = max(wet, uRain * (.35 + .3 * tear));
      float ao = vC.r * mix(1., .55 + .45 * smoothstep(.1, .46, vC.b), .8), gn = dot(n, uSun), soft = grass * .55, nl = mix(max(gn, 0.), smoothstep(-.35, 1., gn), soft), sh = nl > 0. && vN.w > .01 ? min(FAR_SUN(px) ? sunFast(vP, G) : sunAt(vP, G, 1.), vN.w) * vCl : 0.; nl *= mix(smoothstep(-.02, .2, dot(G, uSun)), 1., soft);
      vec3 amb = uAmbSky * ao * (.40 + .60 * ao) * (.68 + .48 * n.y) * 1.2 + uBounce * vC.g * (1.05 - .3 * n.y) + uAmbLow * (.4 + .6 * ao), col = alb * (uSunCol * nl * sh + amb) + alb * bang(vP, n);
      col += green * vec3(1.6, 1.5, .5) * uSunCol * sh * pow(max(dot(-V, uSun), 0.), 3.) * .3 * grass;
      float Fr = .03 + .55 * pow(1. - max(dot(n, V), 0.), 5.); vec3 R = reflect(-V, n); if (wet > .01) col += (skyGrad(vec3(R.x, abs(R.y), R.z)) * Fr * ao * .8 + uSunCol * pow(max(dot(n, normalize(V + uSun)), 0.), 50.) * .5 * sh) * wet * (.35 + .65 * steep + .5 * step(h, -1.));
      o = vec4(haze(col, vP), 1.);
    }`
  });
  const rocks = [], walls = Object.entries(land.geo).filter(([n]) => n.startsWith('rock')).map(([, g]) => g);
  for (const g of walls.flatMap((w) => core.inPieces(w, core.tier.mirror > 0 ? 1500 : 2600).map(keep))) { const m = new THREE.Mesh(g, rockMat); m.matrixAutoUpdate = m.frustumCulled = false; rocks.push(m); own.group.add(m); }

  // the hills again in big steps, only for the mirror on phones
  const coarse = (() => {
    const S = 42, P = [], C = [], I = [], x0 = -520, z0 = -1010, nx = 26, nz = 27; let k = 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = x0 + i * S, z = z0 + j * S, y = ground(x, z), e = 14, sl = Math.hypot(ground(x + e, z) - ground(x - e, z), ground(x, z + e) - ground(x, z - e)) / (2 * e), rock = sstep(1.0, 1.7, sl), w = 0.5 + 0.5 * Math.sin(x * 0.031 + z * 0.043 + Math.sin(x * 0.011) * 3); P.push(x, y, z); C.push(0.055 + 0.30 * rock + 0.05 * w, 0.105 + 0.24 * rock + 0.05 * w, 0.03 + 0.24 * rock); if (i < nx && j < nz) { const a = k, b = k + nz + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } k++; }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    return own.add(new THREE.Mesh(g, shader({ side: THREE.DoubleSide, vertexShader: 'in vec3 aK; out vec3 vP, vK, vN; void main() { vP = position; vK = aK; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'in vec3 vP, vK, vN; void main() { vec3 N = normalize(vN); if (N.y < 0.) N = -N; float t = texture(uNoise, vP.xz / 37. + vP.y / 50.).r; o = vec4(haze(vK * (.55 + .9 * t) * (uSunCol * max(dot(N, uSun), 0.) * .8 + uAmbSky * (.7 + .4 * N.y) * .8), vP), 1.); }' })), 1);
  })();

  // the hills throw their shadow on village and dam with these big steps, twelve metres lower, so that they never darken themselves: their own shadow is baked. (The whole land in the shadow map were 100,000 triangles)
  own.shadowOf(shadow.caster(coarse.geometry, new THREE.Vector4(0, -12, 0, 1)), 'still');

  // ---------------------------------------------------------------- firs
  const plantMat = shader({
    side: THREE.DoubleSide, uniforms: { uQ: { value: new THREE.Vector4() }, uRain }, vertexShader: `
    uniform vec4 uQ; in vec4 aN, aC; out vec3 vP, vN; out vec4 vC; out float vS;
    void main() {
      vec3 p = position * uQ.w + uQ.xyz; vec4 w = instanceMatrix * vec4(p, 1.); float t = fract(sin(dot(instanceMatrix[3].xz, vec2(12.98, 78.23))) * 43758.5); w.x += (sin(uTime * 1.1 + t * 40.) * .4 + .3) * p.y * p.y * .006;
      vP = w.xyz; vN = mat3(instanceMatrix) * aN.xyz; vC = vec4(aC.rgb, t); vec3 m = instanceMatrix[3].xyz + vec3(0., 7., 0.); vS = sunAt(m, vec3(0., 1., 0.), 1.) * cloudShade(m); gl_Position = projectionMatrix * viewMatrix * w;
    }`, fragmentShader: /* glsl */`
    uniform float uRain; in vec3 vP, vN; in vec4 vC; in float vS;
    void main() {
      vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float ao = vC.r; bool larch = vC.a > .80;
      vec3 alb = vC.g > .87 ? vec3(.060, .042, .030) : larch ? mix(vec3(.080, .105, .022), vec3(.185, .200, .045), vC.b) : mix(vec3(.020, .042, .020), vec3(.058, .098, .036), vC.b * .6 + vC.a * .5);
      float nl = smoothstep(-.35, 1., dot(N, uSun)); vec3 c = alb * (uSunCol * nl * vS * (.4 + .6 * ao) + uAmbSky * ao * (.8 + .55 * N.y) * 1.15 + uAmbLow * ao + uBounce * .14 + bang(vP, N)) + alb * uSunCol * vS * pow(max(dot(-V, uSun), 0.), 3.) * .7; c += skyGrad(vec3(0., 1., 0.)) * .012 * uRain * ao;
      o = vec4(haze(c, vP), 1.);
    }`
  });
  const crowd = (g, cap) => { const m = keep(new THREE.InstancedMesh(g, plantMat, cap)); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.onBeforeRender = () => { plantMat.uniforms.uQ.value.copy(g.userData.q); plantMat.uniformsNeedUpdate = true; }; own.group.add(m); return m; };
  const trees = [], sites = land.data.sites.a, r = rng(9);
  for (let i = 0; i < sites.length; i += 4) { const x = sites[i] / 20, y = sites[i + 1] / 30 + FULL, z = sites[i + 2] / 10, s = sites[i + 3] / 1000 * 1.85; trees.push({ x, y, z, s, k: i / 4 & 1, e: new Float32Array(new THREE.Matrix4().compose(V3.set(x, y - 0.5 * s, z), Q1.setFromAxisAngle(YUP, r() * TAU), S3.set(s * (0.85 + r() * 0.3), s * (0.9 + r() * 0.45), s * (0.85 + r() * 0.3))).elements) }); }
  const near = [1, 2].map((i) => crowd(shore.geo['spruce' + i], 70)), far = [1, 2].map((i) => crowd(shore.geo[`spruce${i}_far`], 260)), tiny = crowd(shore.geo.spruce_tiny, 3200), all = [...near, ...far, tiny];
  for (let i = trees.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [trees[i], trees[j]] = [trees[j], trees[i]]; }      // no order, so any part of them is spread evenly
  /** the trees that matter for this view, and how finely */
  function replant(glass) {
    const n = [0, 0, 0, 0, 0], C = cam.position, z = U.uPix.value * core.view.H * core.view.DPR / tier.trees; let every = 0;
    for (const t of trees) {
      const d = Math.hypot(t.x - C.x, t.y - C.y, t.z - C.z), size = t.s * 9 / (d * z);
      if (size < 0.0045 || size < 0.0075 && (every++ & 1) || !core.seen(t, 9 * t.s + 1, glass)) continue;
      const a = size > 0.075 && n[t.k] < 70, b = size > 0.030 && n[2 + t.k] < 260, j = a ? t.k : b ? 2 + t.k : 4, w = all[j];
      if (n[j] < w.instanceMatrix.count) w.instanceMatrix.array.set(t.e, 16 * n[j]++);
    }
    all.forEach((w, i) => { w.count = n[i]; w.visible = n[i] > 0; w.instanceMatrix.clearUpdateRanges(); w.instanceMatrix.addUpdateRange(0, n[i] * 16); w.instanceMatrix.needsUpdate = true; });
  }
  let last = -1, thinned = false;
  return {
    all, ground, rockMat, uniforms, walls, rocks, coarse, plantMat, crowd, trees,
    look(glass, frame) {
      uDetail.value = tier.detail;
      for (const m of rocks) { const b = m.geometry.boundingSphere; m.visible = core.shown(m.geometry, glass); m.renderOrder = 0.1 + Math.max(0, b.center.distanceTo(cam.position) - b.radius) * 1e-4; }
      if (thinned) { for (const m of all) m.count = m.userData.full; thinned = false; }
      if (frame % 7 === 1 || glass !== last) replant(glass);
      last = glass;
      if (G.again && !glass && G.S.sc === 0.5) { for (const m of all) { m.userData.full = m.count; m.count = Math.ceil(m.count * 0.4); } thinned = true; }      // only for the blur around the glass
    },
  };
}
