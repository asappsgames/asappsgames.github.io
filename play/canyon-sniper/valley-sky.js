// The sky over the drowned valley: a lid of rain cloud that tears open (uOpen 0..1), three ranges of mountains behind the dam, and what hangs in the air: curtains of rain, streaks close to the eye, mist on the water.
import * as THREE from 'three';
import { TAU, f1, rng } from './core.js';
import { PREMUL } from './fx.js';
import { SKY_AZ, SKY_EL } from './metal.js';
import { DEPTH_GLSL } from './post.js';

export function createValleySky(core, own, G, clouds) {
  const { U, tier, quad } = core, { shader, once, keep } = own, r = rng(5);
  const skyTex = once(2048, 448, `
    uniform sampler2D tl, tc, tw;
    void main(){ vec2 u = vec2(vUv.x, clamp(1. - vUv.y, .002, .998)); float x = clamp(u.x, .001, .999) * .5; o = vec4(texture(tl, u).r, texture(tw, vec2(x, u.y)).r, texture(tw, vec2(.5 + x, u.y)).r, texture(tc, u).r); }
  `, { tl: { value: clouds.tex[0] }, tc: { value: clouds.tex[1] }, tw: { value: clouds.tex[2] } }, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 2 });
  clouds.free();
  U.uSky.value = skyTex;
  const uOpen = { value: 0 }, uRain = { value: 1 }, uStars = { value: 0 }, uGap = { value: 0 }, uFlash = { value: new THREE.Vector4(0, 0, 0, 0) }, uBow = { value: 0 }, mat = shader({
    depthWrite: false, uniforms: { uInv: { value: new THREE.Matrix4() }, uOpen, uRain, uStars, uGap, uFlash, uBow }, vertexShader: 'uniform mat4 uInv; out vec3 vD; void main() { vec4 w = uInv * vec4(position.xy, 1., 1.); vD = w.xyz / w.w - uCam; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: /* glsl */`
    uniform sampler2D uSky; uniform float uOpen, uRain, uStars, uGap, uBow; uniform vec4 uFlash; in vec3 vD;      // uFlash: lightning: where, how bright, which bolt, is there a bolt
    float n1(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    float star(vec2 p, float n) { vec2 i = floor(p), f = p - i; float h = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), k = fract(h * 57.3); vec2 c = vec2(.2 + .6 * h, .2 + .6 * k); float r = length(f - c); return step(n, fract(h * 91.7)) * smoothstep(.07, .0, r) * (.3 + 1.7 * k * k * k) * (.75 + .25 * sin(uTime * (1.5 + 3. * h) + h * 60.)); }
    void main() {
      vec3 d = normalize(vD); float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.)), sun = max(dot(d, uSun), 0.);
      vec3 col = vec3(0.); if (uOpen > .001) {      // while the lid is shut nobody sees what is behind it
      col = skyGrad(d) + uSunCol * (pow(sun, 7.) * .10 + pow(sun, 60.) * .2) * uOpen;
      if (uStars > 0.) { vec2 q = vec2(az * cos(el), el); col += vec3(.80, .88, 1.) * (star(q * 58., .78) + star(q * 29. + 7., .88) * 1.7) * uStars * smoothstep(.04, .4, d.y); }
      // fair weather clouds, there when the lid is gone
      vec2 u = vec2(az / ${f1(SKY_AZ)} + .21 + uTime * .00025, el / ${f1(SKY_EL)}); vec4 k = texture(uSky, u); float cover = k.a * smoothstep(.05, .28, u.y) * smoothstep(1., .88, u.y) * smoothstep(2.9, 2.3, abs(az)) * .92;
      vec3 cl = uSunCol * (k.r * k.r * .34 + .02) + uAmbSky * (.40 + .42 * k.g); cl = mix(cl, uHorizon, exp(-max(u.y, 0.) * 5.) * .6); col = mix(col, cl, cover * smoothstep(.0, .5, uOpen)); col = mix(col, uHorizon * .95, k.b * .35 * (1. - cover) * uOpen); }
      // the lid: rolls of cloud seen from below, dark folds, light places where it is thin. It tears where the sun stands first
      float y = max(d.y, 0.) + .09; vec2 p = d.xz / y; vec2 w = vec2(texture(uNoise, p * .021 + uTime * .0011).r, texture(uNoise, p.yx * .019 + .4).r) - .5;
      float a = texture(uNoise, p * vec2(.036, .052) + w * .22 + uTime * vec2(.0022, .0008)).r, b = texture(uNoise, p * .13 + w * .5 + uTime * vec2(.0036, .001)).r, c = texture(uNoise, p * .41 - uTime * .004).r, n = a * .60 + b * .28 + c * .12;
      float hole = smoothstep(.28, .58, n + (1. - uOpen) * .72 - uOpen * .34 - .22 * uOpen * smoothstep(.2, 1., dot(d, normalize(vec3(-.35, .5, -.8))))), thick = smoothstep(.34, .70, n);
      vec3 lid = mix(uAmbSky * 1.12, uAmbSky * vec3(.42, .46, .52), thick) * (.80 + .45 * (1. - smoothstep(0., .6, d.y))) + uSunCol * uSunRay.w * (1. - thick) * .10; lid = mix(lid, uHorizon * .92, exp(-max(el, 0.) * 7.) * mix(.85, .55, uGap));
      // the storm has one window, over the dam: sulphur yellow, with burning edges, and rays of light that fan out of it
      if (uGap > .01) {
        lid *= mix(1., (.70 + .30 * (1. - thick)) * mix(1., .55, smoothstep(.36, .95, el)), uGap); float gx = az - .05, gy = el - .262 - gx * .20 + (w.x + (b - .5) * .8) * .085, wide = smoothstep(.62, .16, abs(gx + (a - .5) * .5)), slit = smoothstep(.078, .012, abs(gy)) * wide * smoothstep(.30, .50, wide * .7 + (1. - c) * .5), edge = exp(-abs(gy) * 11.) * exp(-gx * gx * 7.);
        lid += (vec3(1.10, .60, .16) * edge * (1.15 - thick) + vec3(.30, .19, .06) * exp(-gx * gx * 5.) * exp(-max(el - .13, 0.) * 7.) + vec3(1.05, .66, .22) * exp(-gx * gx * 26.) * smoothstep(.17, .10, el)) * uGap;
        lid = mix(lid, mix(vec3(1.75, .98, .26), vec3(2.9, 2.3, 1.25), smoothstep(.45, 1., slit)), slit * uGap);
      }
      // lightning, far behind the mountains
      if (uFlash.y > .01) {
        float fx = az - uFlash.x; lid += vec3(.62, .74, 1.15) * uFlash.y * exp(-fx * fx * 9.) * (exp(-el * 2.2) * .8 + thick * .35);
        if (uFlash.w > .5) { float j = (texture(uNoise, vec2(el * 1.3 + uFlash.z, .13)).r - .5) * .17 + (texture(uNoise, vec2(el * 6.1 + uFlash.z, .57)).r - .5) * .045, l = abs(fx - j), fork = abs(fx - j - (el - .30) * .7 - .012) + step(.30, el) * 9.; lid += vec3(1.6, 1.8, 2.6) * uFlash.y * (smoothstep(.0045 + uPix, .0008, l) + .5 * smoothstep(.003 + uPix, .0005, fork) + .25 * exp(-l * 70.)) * smoothstep(.56, .46, el); }
      }
      col = mix(col, lid, hole * (1. - .25 * uOpen));
      // the gift at the end: a double rainbow, where physics puts it
      if (uBow > .01) { float g = acos(clamp(dot(d, -uSun), -1., 1.)) * 57.296; if (g > 36. && g < 58.) { vec3 one = exp(-pow((g - vec3(42.6, 41.3, 40.0)) / vec3(.95, .85, .95), vec3(2.))), two = exp(-pow((g - vec3(50.2, 51.9, 53.6)) / vec3(1.25, 1.1, 1.25), vec3(2.))); float sum = clamp(dot(one, vec3(.34)) * 1.25 + dot(two, vec3(.34)) * .5, 0., 1.) * uBow * smoothstep(-.02, .06, el); vec3 hue = (one * 1.25 + two * .55 + .02) * vec3(1.05, .86, 1.12); col = mix(col, hue * uSunCol * .42, sum * .62); } col += (.050 * smoothstep(41.5, 30., g) - .035 * smoothstep(43.5, 45., g) * smoothstep(50., 48., g)) * uBow * uSunCol * .30 * smoothstep(-.02, .06, el); }
      // curtains of rain that hang from it far away and lean in the wind
      float veil = smoothstep(.44, .66, texture(uNoise, vec2(az * 1.1 + el * .55 - uTime * .0025, .37)).r) * smoothstep(.75, .0, el) * uRain; col = mix(col, uHazeFar * .72, veil * .55);
      // three ranges of mountains, each paler; snow on the highest. The valley opens between them, right over the dam
      vec3 front = vec3(0.); float seen = 1.;
      if (el < .34) for (int i = 2; i >= 0; i--) {
        float f = float(i), gap = smoothstep(.02, .55, abs(az + .05)); if (el > (.076 + (2. - f) * .044 * gap + .184 * (.45 + .55 * gap)) * (1. - f * .10) + uPix * 2.) continue;      // no range can be that high here
        float q = az * (2.3 + f * 1.5) + f * 11.7, r1 = texture(uNoise, vec2(q * .13, .11 + f * .23)).r, r2 = texture(uNoise, vec2(q * .43, .51 + f * .17)).r, r3 = texture(uNoise, vec2(q * 1.7, .83)).r, r4 = texture(uNoise, vec2(q * 6.1, .27)).r;
        float ridge = 1. - abs(fract(q * .29 + r1) * 2. - 1.), h = (.030 + (2. - f) * .044 * gap + .115 * pow(ridge, 1.3) * (.45 + .55 * gap) * (.6 + r1) + (r2 - .5) * .055 + (r3 - .5) * .020 + (r4 - .5) * .006) * (1. - f * .10);
        float m = smoothstep(uPix * 1.1, -uPix * 1.1, el - h); if (m < .001) continue;
        float up = clamp(el / max(h, .01), 0., 1.), tex1 = texture(uNoise, vec2(q * .9 + el * 3., el * 7. + f)).r, tex2 = texture(uNoise, vec2(q * 3.1 - el * 5., el * 17.)).r, snow = smoothstep(.56, .70, up * .62 + tex1 * .34 + tex2 * .16) * step(.075, h) * (1. - f * .2), lit = smoothstep(.35, .65, tex1 * .55 + tex2 * .25 + .14 * sin(q * 1.9 + r2 * 6.));
        vec3 body = mix(vec3(.10, .15, .10), vec3(.26, .25, .24), smoothstep(.15, .5, up + (tex2 - .5) * .4)) * (.7 + .6 * tex2); body = mix(body, vec3(.80, .86, .94), snow); body *= uAmbSky * .9 + uSunCol * (.05 + .42 * lit);
        float cloud = smoothstep(.0, .16, h - .085 + (tex1 - .5) * .06) * (1. - uOpen) * smoothstep(.40, .95, up); vec3 air = mix(uHazeNear, uHazeFar, .55 + f * .18); air = mix(air, vec3(1.45, .93, .34), uGap * exp(-az * az * 14.) * .9); body = mix(body, mix(air, lid, .6), cloud);
        front += seen * m * mix(body, air, clamp(.50 + f * .15 + (1. - up) * (1. - up) * .42 + veil * .3, 0., .97)); seen *= 1. - m; if (seen < .001) break;
      }
      vec3 all_ = front + col * seen; all_ = mix(all_, uLakeM, smoothstep(.015, -.05, el));      // below the horizon there is only the mist of the gorge
      o = vec4(all_ + (n1(gl_FragCoord.xy) - .5) * .004, 1.);
    }`
  }), sky = new THREE.Mesh(quad.geometry, mat);
  sky.frustumCulled = false;
  sky.renderOrder = 5;
  sky.userData.mirror = true;
  sky.material.depthWrite = false;
  own.group.add(sky);

  // ---------------------------------------------------------------- rain close to the eye: streaks in a box of air that goes along with the camera
  const N = 900, g = keep(new THREE.InstancedBufferGeometry()), uFall = { value: new THREE.Vector4() }, uLean = { value: 0 };
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(N * 4).map(() => r()), 4));
  const rain = own.add(new THREE.Mesh(g, shader({
    ...PREMUL, side: THREE.DoubleSide, uniforms: { uFall, uLean }, vertexShader: /* glsl */`
    in vec4 aA; uniform vec4 uFall; uniform float uLean; out vec2 vQ; out float vK;
    void main() {
      vec3 b = vec3(34., 21., 34.), p = mod(aA.xyz * b + vec3(uFall.x, -uFall.y, uFall.z) * (.85 + .3 * aA.w) - uCam, b) - b * .5, w = uCam + p, d = normalize(vec3(uLean, -1., 0.)), s = normalize(cross(d, p));
      float D = length(p), r = max(.007 + .004 * aA.w, .70 * D * uPix); w += d * position.y * (.6 + .7 * aA.w) + s * position.x * r;
      vK = uFall.w * smoothstep(1.2, 3., D) * smoothstep(16.5, 9., D) * min(1., .015 / r) * .85; vQ = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`, fragmentShader: 'in vec2 vQ; in float vK; void main() { float a = (1. - vQ.x * vQ.x) * smoothstep(0., .25, vQ.y) * smoothstep(1., .55, vQ.y) * vK; o = vec4((uAmbSky * 1.7 + uHorizon * .25 + uSunCol * .20 * uSunRay.w) * a, a * .5); }'
  })), 12);

  // ---------------------------------------------------------------- mist that lies on the water and hangs in the woods, drawn with the smoke
  const banks = [[-150, 6, -250, 90, 0.34, 0.20], [170, 5, -330, 110, 0.36, 0.18], [-210, 14, -520, 130, 0.42, 0.24], [190, 12, -600, 130, 0.40, 0.24], [0, 5, -690, 190, 0.40, 0.13], [-330, 20, -660, 150, 0.50, 0.26], [0, -36, -965, 260, 0.80, 0.30], [-260, 90, -420, 120, 0.36, 0.34], [270, 110, -520, 130, 0.36, 0.34], [-290, 130, -800, 150, 0.40, 0.34], [300, 120, -860, 150, 0.42, 0.34], [250, 64, -250, 90, 0.30, 0.3]];
  const mg = keep(new THREE.InstancedBufferGeometry()), uMist = { value: 1 }, iA = new THREE.InstancedBufferAttribute(new Float32Array(banks.length * 4), 4);
  iA.setUsage(THREE.DynamicDrawUsage);
  mg.setAttribute('position', new THREE.Float32BufferAttribute([1, 1, 0, -1, 1, 0, -1, -1, 0, 1, -1, 0], 3));
  mg.setIndex([0, 1, 2, 0, 2, 3]);
  mg.setAttribute('iA', iA);
  mg.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(banks.flatMap((b) => [b[4], r(), b[5], 0])), 4));
  mg.instanceCount = banks.length;
  const mist = new THREE.Mesh(mg, shader({
    ...PREMUL, depthTest: false, uniforms: { ...G.post.DEPTH, uMist }, vertexShader: /* glsl */`
    in vec4 iA, iB; out vec3 vP; out vec2 vQ; flat out vec3 vB; flat out float vS;
    void main() { vec3 c = iA.xyz; c.x += sin(uTime * .019 + iB.y * 40.) * iA.w * .3; vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vP = c + R * position.x * iA.w + vec3(0., 1., 0.) * position.y * iA.w * iB.z; vQ = position.xy; float D = length(c - uCam); vB = vec3(iB.x * (.75 + .25 * sin(uTime * .05 + iB.y * 23.)) * smoothstep(iA.w * .5, iA.w * 1.6, D), iB.yz); vS = iA.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    fragmentShader: DEPTH_GLSL + /* glsl */`
    uniform float uMist; in vec3 vP; in vec2 vQ; flat in vec3 vB; flat in float vS;
    void main() {
      float l = dot(vQ, vQ); if (l > 1.) discard; float z = -(viewMatrix * vec4(vP, 1.)).z, near = sat((eyeDepth(ivec2(gl_FragCoord.xy * uDep.z)) - z + vS * .12) / (vS * .42)); if (near <= 0.) discard;
      vec2 q = vQ * vec2(.42, .26) + vB.y * 9., w = vec2(texture(uNoise, q * .7 + uTime * .0045).r, texture(uNoise, q.yx * .7 + .37 - uTime * .004).r) - .5; float n = texture(uNoise, q + w * .30 + vec2(uTime * .006, 0.)).r * .62 + texture(uNoise, q * 2.6 - w * .4 - vec2(uTime * .011, 0.)).r * .38, body = pow(1. - l, 1.4);
      float a = smoothstep(.34, .78, n * .72 + body * .42) * body * vB.x * near * uMist; if (a < .003) discard;
      vec3 d = normalize(vP - uCam); o = vec4(haze(uAmbSky * .86 + uHorizon * .18 + uSunCol * uSunRay.w * (.08 + .22 * pow(max(dot(d, uSun) * .5 + .5, 0.), 4.)), vP) * a, a);
    }`
  }));
  mist.frustumCulled = mist.matrixAutoUpdate = false;
  mist.renderOrder = -3;
  G.fx.air.add(mist);
  // ---------------------------------------------------------------- the ray of sun that wanders over the lake: a soft shaft from the hole in the clouds down to where it falls
  const bp = [], bi = [], bn = 24; for (let i = 0; i <= bn; i++) for (let j = 0; j < 7; j++) { bp.push(i / bn, j / 6, 0); if (i < bn && j < 6) { const a = i * 7 + j; bi.push(a, a + 7, a + 1, a + 1, a + 7, a + 8); } }
  const bg = keep(new THREE.BufferGeometry()); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setIndex(bi);
  const ray = new THREE.Mesh(bg, shader({
    ...PREMUL, depthTest: false, side: THREE.DoubleSide, uniforms: { ...G.post.DEPTH }, vertexShader: 'out vec3 vP, vN; out float vT; void main() { vec3 r = normalize(cross(uSun, vec3(0., 1., 0.))), u = cross(r, uSun); float a = position.x * 6.2832, t = position.y; vec3 e = r * cos(a) + u * sin(a) * uSun.y; vP = vec3(uSunRay.x, 408., uSunRay.y) + uSun * (t * t * 760. / uSun.y * .5) + e * uSunRay.z * mix(.80, .40, t); vN = e; vT = t; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
    fragmentShader: DEPTH_GLSL + 'in vec3 vP, vN; in float vT; void main() { float z = -(viewMatrix * vec4(vP, 1.)).z, near = sat((eyeDepth(ivec2(gl_FragCoord.xy * uDep.z)) - z) / 60.) * smoothstep(60., 190., length(vP - uCam)); vec3 V = normalize(vP - uCam); float e = pow(abs(dot(V, normalize(vN))), 1.3), n = .45 + 1.1 * texture(uNoise, vec2(dot(vP.xz, vec2(.9, .4)) / 90., .3 + vT * .1) + uTime * .004).r; o = vec4(uSunCol * e * n * (1. - uSunRay.w) * near * .030 * smoothstep(1., .55, vT), 0.); }'
  }));
  ray.frustumCulled = ray.matrixAutoUpdate = false; ray.renderOrder = -4; G.fx.air.add(ray);
  const storm = { wait: 5, t: 9, n: 0 };
  /** lightning: two or three beats, thunder after a while. Not for people who asked for less movement */
  function lightning(w) {
    const F = uFlash.value; storm.t += w; F.y = 0; if (uGap.value < 0.5 || G.reduced) return;
    if ((storm.wait -= w) < 0) { storm.wait = 9 + 11 * r(); storm.t = 0; F.x = (r() < 0.5 ? -1 : 1) * (0.10 + 0.32 * r()); F.z = r() * 9; F.w = r() < 0.7 ? 1 : 0; G.place?.voice?.say('valley-thunder', { volume: 0.35 + 0.2 * r(), delay: 2.2 + 2.5 * r(), pan: F.x * 1.5 }); }
    const t = storm.t; if (t < 0.9) F.y = Math.max(Math.exp(-t * 16), t > 0.11 ? 0.8 * Math.exp(-(t - 0.11) * 11) : 0, t > 0.34 ? 0.55 * Math.exp(-(t - 0.34) * 7) : 0);
  }
  return {
    mat, uOpen, uRain, uStars, uMist, uGap, uFlash, uBow,
    step(w, wind, level) { lightning(w); uFall.value.x += wind * 0.8 * w; uFall.value.y += 25 * w; uLean.value = wind * 0.03; banks.forEach((b, i) => iA.array.set([b[0], (i < 6 ? level : 408) + b[1], b[2], b[3]], i * 4)); iA.needsUpdate = true; },
    look(glass) { ray.visible = U.uSunRay.value.w < 0.98 && !glass; const k = uRain.value; rain.visible = k > 0.02; uFall.value.w = k * (glass ? 0.35 : 1); g.instanceCount = Math.round(N * Math.min(1, tier.many) * (glass ? 0.3 : 1)); },
    dispose() { G.fx.air.remove(mist); G.fx.air.remove(ray); },
  };
}
