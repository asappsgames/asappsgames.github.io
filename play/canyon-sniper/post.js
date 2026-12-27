// The picture: draws the world, then smoke and light shafts in a small buffer of their own, then bloom, the glass of the scope, streaks, film curve, grade and dither.
import * as THREE from 'three';
import { TAU, TIERS } from './core.js';

const HALF = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const v2 = (x = 0, y = 0) => ({ value: new THREE.Vector2(x, y) }), v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }),
  v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
export const DROP_MARKS = [400, 600, 800, 1000, 1200];   // metres; the figures on the glass are hundreds

/** distance along the view from the depth picture. uDep: near, far, small buffer scale, 1 when the soft edges are on */ export const DEPTH_GLSL = /* glsl */`uniform sampler2D uDepth; uniform vec4 uDep;
float eyeDepth(ivec2 p) { float d = texelFetch(uDepth, p, 0).r * 2. - 1.; return 2. * uDep.x * uDep.y / (uDep.y + uDep.x - d * (uDep.y - uDep.x)); }
`;

export function createPost(core) {
  const { renderer, cam, U, base, view, tier, pass, shadow } = core, { post } = base;
  let rt = null, fog = null, shaft = [], chain = [], ups = [], soft = [], size = [0, 0], lean = false, samples = 4, coarse = 2, turn = 0, seenFrom = [0, 0, 0, 0, 0, 0, 0];
  const DEPTH = { uDepth: { value: null }, uDep: v4(2, 30000, 2, 1) };

  // ================================================================ bloom
  const brightMat = post(`
    uniform sampler2D t, uFog; uniform vec2 px;
    void main() {
      vec3 s = vec3(0.);
      for (int i = 0; i < 4; i++) {
        vec2 k = vec2(i & 1, i >> 1) * 2. - 1.;
        vec3 c = clamp(texture(t, vUv + k * px).rgb, 0., 40.);
        vec4 g = texture(uFog, vUv + k * px);
        c = c * (1. - g.a) + clamp(g.rgb, 0., 40.);
        if (!(c.r < 41. && c.g < 41. && c.b < 41.)) c = vec3(0.);
        float l = max(c.r, max(c.g, c.b));
        s += c * smoothstep(1.8, 4.5, l) / (1. + l * .05);
      }
      o = vec4(s * .25, 1.);
    }
  `, { t: { value: null }, uFog: { value: null }, px: v2() });
  const downMat = post(`
    uniform sampler2D t; uniform vec2 px;
    void main() {
      vec3 s = min(texture(t, vUv).rgb, 30.) * 4.;
      for (int i = 0; i < 4; i++) s += min(texture(t, vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * px).rgb, 30.);
      o = vec4(s / 8., 1.);
    }
  `, { t: { value: null }, px: v2() });
  const upMat = post(`
    uniform sampler2D t, b; uniform vec2 px;
    void main() {
      vec3 s = vec3(0.);
      for (int i = 0; i < 4; i++) {
        vec2 q = vec2(i & 1, i >> 1) * 2. - 1.;
        s += texture(t, vUv + q * px * .5).rgb * 2. + texture(t, vUv + (i < 2 ? vec2(q.x, 0.) : vec2(0., q.x)) * px).rgb;
      }
      o = vec4(texture(b, vUv).rgb + s / 12., 1.);
    }
  `, { t: { value: null }, b: { value: null }, px: v2() });
  // the etched glass: fine cross, stepped posts, wind ticks; figures for the drop marks along the bottom row

  // a glow in three passes for phones: a tight one and a wide one instead of the whole pyramid
  const haloMat = post(`
    uniform sampler2D t; uniform vec2 px;
    void main() {
      vec3 s = min(texture(t, vUv).rgb, 30.) * 1.4;
      for (int i = 0; i < 12; i++) {
        float a = float(i) * 1.0472 + (i < 6 ? 0. : .5236), far = i < 6 ? 1. : 2.1;
        s += min(texture(t, vUv + vec2(cos(a), sin(a)) * far * px).rgb, 30.) * (i < 6 ? 1. : .55);
      }
      o = vec4(s / 10.7, 1.);
    }
  `, { t: { value: null }, px: v2() });

  // ================================================================ shafts of light: sunlit air between the shadows of the canyon walls
  const shaftMat = base.shader({
    depthTest: false, depthWrite: false, uniforms: { ...DEPTH, uInv: { value: new THREE.Matrix4() }, uFwd: v3(), uShaft: v3(), uSteps: { value: 10 }, uRes: v2(1, 1), uBow: { value: 0 } }, vertexShader: 'uniform mat4 uInv; out vec3 vD; void main() { vec4 w = uInv * vec4(position.xy, 1., 1.); vD = w.xyz / w.w - uCam; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: DEPTH_GLSL + /* glsl */`
    uniform vec3 uFwd, uShaft; uniform float uSteps, uBow;
    uniform vec2 uRes; in vec3 vD;
    float n1(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main() {
      vec3 d = normalize(vD);
      float D = min(eyeDepth(ivec2(gl_FragCoord.xy * uRes)) / max(dot(d, uFwd), .05), 2600.);
      float s = 0., t0 = 40., j = n1(gl_FragCoord.xy), sum = 0.;
      if (D > t0) for (float i = 0.; i < uSteps; i++) {
        float a = (i + j) / uSteps, t = mix(t0, D, a * a * .5 + a * .5), dt = (D - t0) * (a + .5) / uSteps;
        vec3 p = uCam + d * t, q = (uShS * vec4(p, 1.)).xyz, e = abs(q - .5);
        float lit = max(max(e.x, e.y), e.z) < .497 ? texture(uShST, q) : 1.;
        if (uTaps > .5) lit *= cloudShade(p);
        s += lit * dt * (.05 + 1.15 * exp(-max(p.y - 60., 0.) / 190.));
      }
      float a = toSun(d); o = vec4(uShaft * s * .00042 * (.55 + a * a), 0.);
      if (uBow > 0.) {   // a rainbow in the spray, where physics puts it: a ring of 42 degrees around the point opposite the sun
        float g = acos(clamp(dot(d, -uSun), -1., 1.)) * 57.296;
        vec3 band = exp(-pow((g - vec3(42.3, 41.2, 40.2)) / vec3(.75, .70, .75), vec3(2.)));
        o.rgb += (band * vec3(1.0, .85, 1.1) + .10 * smoothstep(41., 34., g)) * uSunCol * uBow * .15 * smoothstep(120., 420., D) * smoothstep(-.42, -.05, d.y) * smoothstep(.55, .25, d.y);
      }
    }
  `,
  });
  const smoothMat = post(`
    uniform sampler2D t; uniform vec2 px;
    void main() {
      vec4 s = texture(t, vUv) * 2.;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * .7854 + .39; s += texture(t, vUv + vec2(cos(a), sin(a)) * px * (i % 2 == 0 ? 1.1 : 2.3));
      }
      o = s / 10.;
    }
  `, { t: { value: null }, px: v2() });

  // ================================================================ the etched glass: fine cross and stepped posts; figures for the drop marks along the bottom row
  const etchCan = document.createElement('canvas'), N = 1024;
  etchCan.width = N;
  etchCan.height = N + 64;
  /** how the lines on the glass are cut. 0: a fine cross with stepped posts, 1: a ring in the middle, 2: small pearls to count by, 3: two arcs like brows, 4: open in the middle, a gate of two short bars */
  const etch = (style) => {
    const x = etchCan.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, N, N + 64);
    x.translate(512, 512);
    x.fillStyle = x.strokeStyle = '#f00';                 // red channel: dark ink. green: a light core, which only the crosshairs of the armoury have (5 dot, 6 ring, 7 sun, 8 wings)
    if (style > 4) return own(x, style);
    const post_ = [
      [330, -3], [352, -7], [400, -7], [400, -11], [452, -11], [452, -16], [512, -16], [512, 16], [452, 16], [452, 11], [400, 11], [400, 7],
      [352, 7], [330, 3]
    ];
    const from = [26, 92, 26, 60, 112][style];
    for (let k = 0; k < 4; k++) {
      x.save();
      x.rotate(k * Math.PI / 2);
      x.lineWidth = style === 2 ? 1.8 : 2.4;
      x.beginPath();
      x.moveTo(from, 0);
      x.lineTo(style === 2 ? 420 : 330, 0);
      x.stroke();
      x.beginPath();
      if (style !== 2) post_.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p));
      else {
        x.moveTo(420, -4);
        for (const [a, b] of [[512, -10], [512, 10], [420, 4]]) x.lineTo(a, b);
        for (let i = 1; i < 9; i++) { x.moveTo(26 + i * 44 + 5, 0); x.arc(26 + i * 44, 0, i % 4 ? 3.6 : 6, 0, TAU); }
      }
      x.fill();
      x.restore();
    }
    x.lineWidth = 2.6;
    if (style === 1) { x.beginPath(); x.arc(0, 0, 92, 0, TAU); x.stroke(); for (let k = 0; k < 12; k++) { const a = k * TAU / 12; if (k % 3) { x.beginPath(); x.moveTo(Math.cos(a) * 92, Math.sin(a) * 92); x.lineTo(Math.cos(a) * 80, Math.sin(a) * 80); x.stroke(); } } }
    if (style === 3) for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 74, 0, 58, 0, TAU); x.stroke(); x.beginPath(); x.arc(s * 74, 8, 96, -Math.PI / 2 - 0.62 + s * 0.12, -Math.PI / 2 + 0.62 + s * 0.12); x.lineWidth = 5; x.stroke(); x.lineWidth = 2.6; }
    if (style === 4) for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 30, -26); x.lineTo(s * 30, 26); x.moveTo(s * 30, 26); x.lineTo(s * 18, 26); x.moveTo(s * 30, -26); x.lineTo(s * 18, -26); x.stroke(); }
    figures(x);
  };
  /** the rim and the figures that every glass has */
  function figures(x) {
    x.strokeStyle = x.fillStyle = '#f00';
    x.lineWidth = 2;
    x.beginPath();
    x.arc(0, 0, 500, 0, TAU);
    x.stroke();
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.font = '600 44px "Arial Narrow", "Helvetica Neue", system-ui, sans-serif';
    x.textBaseline = 'middle';
    x.textAlign = 'center';
    DROP_MARKS.forEach((m, i) => x.fillText(m / 100, 64 + i * 128, N + 33));
  }
  /** a crosshair of the armoury: every line is drawn twice, a dark edge and a light core, so it can be read on salt and snow and at night */
  function own(x, style) {
    const line = (w, f) => { x.lineCap = 'round'; x.lineJoin = 'round'; for (const [c, k] of [['#f00', w + 7], ['#0f0', w]]) { x.strokeStyle = c; x.lineWidth = k; x.beginPath(); f(); x.stroke(); } }, disc = (px, py, r) => { for (const [c, k] of [['#f00', r + 3.8], ['#0f0', r]]) { x.fillStyle = c; x.beginPath(); x.arc(px, py, k, 0, TAU); x.fill(); } }, four = (f) => { for (let k = 0; k < 4; k++) { x.save(); x.rotate(k * Math.PI / 2); f(k); x.restore(); } };
    if (style === 5) { four(() => { line(3.4, () => { x.moveTo(400, 0); x.lineTo(470, 0); }); disc(250, 0, 3.6); disc(325, 0, 3.6); }); disc(0, 0, 5.5); }
    if (style === 6) { for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; line(3, () => x.arc(0, 0, 118, a + 0.16, a + Math.PI / 2 - 0.16)); line(2.6, () => x.arc(0, 0, 300, a + 0.62, a + Math.PI / 2 - 0.62)); } four(() => { line(3, () => { x.moveTo(118, 0); x.lineTo(176, 0); }); line(3.6, () => { x.moveTo(392, 0); x.lineTo(470, 0); }); }); disc(0, 0, 3.6); }
    if (style === 7) { for (let k = 0; k < 16; k++) { x.save(); x.rotate(k * TAU / 16); const l = k % 4 === 0 ? 178 : k % 2 ? 112 : 136; line(k % 4 === 0 ? 3.4 : 2.6, () => { x.moveTo(82, 0); x.lineTo(l, 0); }); x.restore(); } line(2.8, () => x.arc(0, 0, 62, 0, TAU)); four(() => { line(3.4, () => { x.moveTo(380, 0); x.lineTo(470, 0); }); line(3, () => { x.moveTo(380, -15); x.lineTo(362, 0); x.lineTo(380, 15); }); }); disc(0, 0, 3.6); }
    if (style === 8) { for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) { const y = i * 15, l = 214 - i * 34; line(2.8, () => { x.moveTo(s * (44 + i * 5), y * 0.72); x.quadraticCurveTo(s * (110 + i * 2), y - 26 + i * 6, s * (44 + l), y - 40 + i * 13); }); } line(2.8, () => { x.moveTo(s * 44, 0); x.quadraticCurveTo(s * 50, 34, s * 66, 46); }); line(3.4, () => { x.moveTo(s * 400, 0); x.lineTo(s * 470, 0); }); } line(3, () => { x.moveTo(-15, 40); x.lineTo(0, 24); x.lineTo(15, 40); }); for (const y of [-430, 400]) line(3.4, () => { x.moveTo(0, y); x.lineTo(0, y + 60 * Math.sign(y) * (y < 0 ? 0.6 : 1)); }); disc(0, 0, 3.6); }
    figures(x);
  }
  etch(0);
  const etchTex = (() => {
    const t = base.keep(new THREE.CanvasTexture(etchCan));
    t.colorSpace = THREE.NoColorSpace;
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    t.bytes = N * (N + 64) * 4 * 1.33;
    return t;
  })();

  // ================================================================ the last pass
  const FX = {
    uGlass: v4(1, 1, 1, 1), uLip: v3(0.62, 0.36, 0.115), uLipS: v3(1.6, 1.15, 0.6), uDof: { value: 0 }, uStage: v4(), // uStage: the stage of the armoury (how much of it, where its pool of light lies); tint of the glass and how much it lifts the dark (1 = not), metal of the eyepiece and its shine, blur behind what is shown in the armoury
    uSc: v4(0, 0, 0, 1), uEye: v2(), uDim: { value: 0 }, uSoftOff: v3(), uRim: v4(0, 0, 1, 0), uBlow: v3(), // rim: how far the black rim and what lies in its shadow have jumped (pixels), how much larger, how far turned; the picture and the cross never go with it. blow: light of one's own shot at the lower edge, age and strength of its thread of smoke
    // scope: on, middle x and y, radius in pixels; how the eye sits behind it
       uDot: v4(), uLead: v4(), uTo: v3(), uHit: v2(), uBreath: { value: 0 }, uShim: { value: 0 }, // landing dot, ring where the target will be, arrow, hit cross, ring of breath, shimmer of hot air
       uMk: { value: [0, 0, 0, 0, 0] }, uMkOn: { value: [0, 0, 0, 0, 0] }, uMkA: { value: 0 }, // drop marks: height, glow, all of them
       uTick: v4(), uCancel: { value: 0 }, uAim: { value: 0 }, // wind marks: width of one, height of the row, strength, which one is lit
       uStreak: v4(0.5, 0.5), uShock: v4(0.5, 0.5), uCone: v4(0.5, 0.5), uLight: v4(), uFade: { value: 0 }, uExp: { value: 0.66 }, uCool: v3(0.95, 0.975, 1.08), uWarm: v3(1.02, 1.005, 0.97), uSat: { value: 1.07 }, uInk: { value: 0.045 },
  };
  const finMat = post(DEPTH_GLSL + /* glsl */`
    uniform sampler2D t, b, b2, uFog, uSoft, uEtch, uNoise;
    uniform float uExp, uAsp, uTime, uBreath, uShim, uFade, uDim, uSat, uInk, uCancel, uAim;
    uniform vec4 uSc, uDot, uLead, uStreak, uShock, uCone, uLight, uTick;
    uniform vec4 uRim; uniform vec3 uBlow; uniform vec2 uEye, uHit, uRes, uGlowK; uniform vec3 uTo, uSoftOff, uCool, uWarm;
    uniform float uMk[5], uMkOn[5], uMkA, uDof; uniform vec4 uStage; uniform vec4 uGlass; uniform vec3 uLip, uLipS;
    float n1(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    float sat(float x) { return clamp(x, 0., 1.); }
    vec3 film(vec3 x) {   // straight in the middle, soft toe and shoulder: clean colours at noon
      const float P = 1., a = 1.02, m = .22, l = .38, c = 1.30;
      const float l0 = (P - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a * P / (P - S1);
      vec3 w0 = 1. - smoothstep(0., m, x), w2 = step(m + l0, x), w1 = 1. - w0 - w2;
      return m * pow(x / m, vec3(c)) * w0 + (m + a * (x - m)) * w1 + (P - (P - S1) * exp(-C2 * (x - S0) / P)) * w2;
    }
    // edges inside the glass. Phones draw only two samples for a pixel, so ropes and railings against the sky would crawl with every breath: look along the edge and take the mean there. Everything else stays as sharp as it was
    float lum(vec3 c) { float l = dot(c, vec3(.3, .55, .15)); return l / (1. + l); }
    vec3 tame(vec3 c) { return c / (1. + dot(c, vec3(.3, .55, .15))); }
    vec3 clean(vec2 uv) {
      vec2 q = 1. / uRes; vec3 m = texture(t, uv).rgb; float M = lum(m), a = lum(texture(t, uv + vec2(-q.x, -q.y) * .75).rgb), b_ = lum(texture(t, uv + vec2(q.x, -q.y) * .75).rgb), c = lum(texture(t, uv + vec2(-q.x, q.y) * .75).rgb), d = lum(texture(t, uv + q * .75).rgb);
      float lo = min(M, min(min(a, b_), min(c, d))), hi = max(M, max(max(a, b_), max(c, d))), k = smoothstep(.07, .16, hi - lo); if (k <= 0.) return m;
      vec2 e = vec2((c + d) - (a + b_), (a + c) - (b_ + d)); e = clamp(e / (min(abs(e.x), abs(e.y)) + (a + b_ + c + d) * .03 + .004), -5., 5.) * q;
      vec3 n = (tame(texture(t, uv - e * .17).rgb) + tame(texture(t, uv + e * .17).rgb)) * .5, w = n * .5 + (tame(texture(t, uv - e * .5).rgb) + tame(texture(t, uv + e * .5).rgb)) * .25; float W = dot(w, vec3(.3, .55, .15)); if (W < lo || W > hi) w = n;
      return mix(m, w / max(1. - dot(w, vec3(.3, .55, .15)), .02), k);
    }
    float line(float d, float w, float px) { return smoothstep(w + px, w - px * .2, abs(d)); }
    vec3 glow(vec2 uv) { vec3 g = texture(b, uv).rgb * uGlowK.x; if (uGlowK.y > 0.) g += texture(b2, uv).rgb * uGlowK.y; return g; }
    // smoke and shafts come from a smaller buffer: next to an edge take the small pixel that lies at the same distance, so nothing bleeds over a silhouette
    vec4 fogAt(vec2 uv) {
      vec4 thin = texture(uFog, uv);
      if (uDep.w < .5 || thin.a < .015 || fwidth(thin.a) < .0015) return thin;   // light alone is soft: only smoke needs care at an edge
      ivec2 top = ivec2(uRes) - 1, sz = textureSize(uFog, 0) - 1, i = ivec2(floor(uv * uRes / uDep.z - .5)), best = i;
      float d0 = eyeDepth(clamp(ivec2(uv * uRes), ivec2(0), top)), e0 = 9., e1 = 0.;
      for (int k = 0; k < 4; k++) {
        ivec2 q = i + ivec2(k & 1, k >> 1);
        float e = abs(eyeDepth(clamp(ivec2((vec2(q) + .5) * uDep.z), ivec2(0), top)) - d0) / d0;
        e1 = max(e1, e);
        if (e < e0) { e0 = e; best = q; }
      }
      return e1 < .06 ? thin : texelFetch(uFog, clamp(best, ivec2(0), sz), 0);
    }
    void main() {
      vec2 uv = vUv, fc = gl_FragCoord.xy; vec3 c;
      float vig = 1.;
      if (uShock.w > 0.) {
        vec2 d = (uv - uShock.xy) * vec2(uAsp, 1.);
        float r = length(d), k = exp(-pow((r - uShock.z) / (.012 + uShock.z * .05), 2.));
        uv -= normalize(d + 1e-5) * k * uShock.w * vec2(1. / uAsp, 1.);
      }   // a ring of squeezed air
      if (uCone.w > 0.) {
        vec2 d = (uv - uCone.xy) * vec2(uAsp, 1.);
        float r = length(d) / uCone.z, k = 0.;
        for (int i = 0; i < 4; i++) {
          float q = .55 + float(i) * .62 + fract(uTime * 1.7) * .62;
          k += exp(-pow((r - q) * 6., 2.)) * (1. - q / 3.4) * (i % 2 == 0 ? 1. : -.8);
        }
        uv -= normalize(d + 1e-5) * k * uCone.w * .010 * vec2(1. / uAsp, 1.);
      }   // the wake behind the bullet bends what is seen through it
      if (uSc.x > 0.) {
        vec2 p = fc - uSc.yz, n = p / uSc.w;
        // n: on the picture. m: on the rim, which jumps at the shot and at a hit while the picture stays
        vec2 m = p - uRim.xy; m = vec2(m.x - uRim.w * m.y, m.y + uRim.w * m.x) / (uSc.w * uRim.z);
        float r = length(m), px = 1. / uSc.w;
        if (r < 1.) {
          float e = smoothstep(.60, 1., min(length(n), 1.));
          uv += (vec2(texture(uNoise, fc / uRes.y * 3.1 + vec2(0., -uTime * .11)).r, texture(uNoise, fc / uRes.y * 3.1 + vec2(.4, -uTime * .13)).r) - .5) * uShim;
          vec2 q = n * e * e * uSc.w / uRes * .030;
          uv -= q;
          vec2 f = n * (.0008 + .0052 * e * e) * uSc.w / uRes;
          c = clean(uv); float rim = smoothstep(.7, 1.5, length(f * uRes));   // the hair of colour belongs to the rim: in the middle it is less than a pixel
          if (rim > 0.) c = mix(c, vec3(texture(t, uv + f).r, c.g, texture(t, uv - f).b), rim);
          vec4 g = fogAt(uv);
          c = c * (1. - g.a) + g.rgb + glow(uv);
          c = max(c * 1.12 - uInk, 0.);
          if (uGlass.a != 1.) c = pow(c + 1e-4, vec3(uGlass.a));
          c *= uGlass.rgb;
          // light only reaches the middle: the dark edge leans with the eye
          float lit = smoothstep(1.0, .80, length(m - uEye)) * smoothstep(1., .955, r);
          c *= mix(.02, 1., lit); c = mix(c, c * vec3(.94, 1.0, 1.0), .6);
          // dust, a hair, and the window of the sky curved in the glass
          float dust = smoothstep(.70, .78, texture(uNoise, n * .9 + .2).r * .55 + texture(uNoise, n * 3.7).r * .45);
          vec3 round_ = min(texture(uSoft, uv).rgb, vec3(.5)); float day = smoothstep(.03, .45, dot(round_, vec3(.3, .5, .2)));   // what lies on the glass is lit by the scene: at night and in a storm one hardly sees it
          c += round_ * dust * .11;
          float arc = smoothstep(.022, .0, abs(length(n - vec2(.10, -.22)) - .98)) * smoothstep(.1, .8, dot(n, normalize(vec2(-.62, .72))));
          c += vec3(.55, .72, .95) * arc * mix(.045, .16, day);
          c += vec3(.30, .45, .70) * smoothstep(.75, 1., dot(n, normalize(vec2(-.55, .8)))) * mix(.04, .10, day) * e;
          // etched lines: dark ink with a breath of light around it, so they read on rock and on shadow
          float out_ = length(n); vec2 en = n * min(1., .95 / max(out_ - .05, .01)), eu = vec2(en.x * .5 + .5, (.5 - en.y * .5) * (1024. / 1088.));      // when the rim has jumped the cross reaches as far as one sees
          vec2 ink = texture(uEtch, eu).rg; float halo = textureLod(uEtch, eu, 3.2).r; if (out_ > 1.) { float ax = smoothstep(.017 + px, .017, min(abs(n.x), abs(n.y))); ink = vec2(ax, 0.); halo = 0.; }
          c = mix(c * (1. + halo * .35) + halo * .05, vec3(.012, .016, .022), ink.r * .92);
          c = mix(c, vec3(1.12, 1.02, .80), ink.g * .96);
          vec3 amber = vec3(3.6, 1.45, .20); float hot = 0.;
          if (uMkA > 0.) for (int i = 0; i < 5; i++) {
            float y = uMk[i];
            if (y < .06 || y > .74) continue; float w = .050 - float(i) * .0035, on = uMkOn[i];
            vec2 d = vec2(n.x, -n.y - y); float bar = line(d.y, 1.1 * px, px) * step(abs(d.x), w);
            vec2 g = (d - vec2(w + .050, 0.)) / vec2(.050, .025);
            float num = abs(g.x) < 1. && abs(g.y) < 1. ? texture(uEtch, vec2((64. + float(i) * 128. + g.x * 60.) / 1024., (1057. + g.y * 30.) / 1088.)).r : 0.;
            float k = max(bar, num) * uMkA; c = mix(c, mix(vec3(.012, .016, .022), amber, on), k * .95);
            hot += (exp(-pow(d.y * 60., 2.)) * exp(-pow(max(abs(d.x) - w, 0.) * 40., 2.))) * on * uMkA * .10;
          }
          if (uTick.z > 0.) {   // wind marks on the row where the bullet lands: the third mark is the place for wind three
            vec2 d = vec2(n.x, n.y + uTick.y);
            float i = floor(abs(d.x) / uTick.x + .5), near = abs(abs(d.x) - i * uTick.x), sg = d.x < 0. ? -1. : 1.;
            if (i > .5 && i < 8.5) {
              float on = smoothstep(.75, .1, abs(sg * i - uTick.w)), h = (mod(i, 5.) < .5 ? .040 : mod(i, 2.) < .5 ? .026 : .017) * (1. + on * .7), bar = line(near, (1.1 + 1.2 * on) * px, px) * smoothstep(h + px, h, abs(d.y));
              float up_ = abs(d.y) - h - .014; bar = max(bar, on * smoothstep(-px, px, up_) * smoothstep(px, -px, near - up_ * .62) * smoothstep(px, -px, up_ - .036));   // two small arrows point at the one that counts
              c = mix(c, mix(vec3(.012, .016, .022), amber, on), bar * uTick.z * .95);
              hot += on * exp(-pow(near * 45., 2.)) * exp(-pow(max(abs(d.y) - h, 0.) * 40., 2.)) * .12 * uTick.z;
            }
            c = mix(c, vec3(.012, .016, .022), line(d.y, .55 * px, px) * step(abs(d.x), 8. * uTick.x) * step(uTick.x * .5, abs(d.x)) * uTick.z * .7);
          }
          if (uLead.w > 0.) {
            vec2 d = n - uLead.xy;
            float R = uLead.z, q = length(d), a = atan(d.y, d.x), br = smoothstep(.18, .22, abs(fract(a / 1.5708 + uTime * .06) - .5));
            float k = line(q - R, 1.3 * px, px) * br;
            c = mix(c, vec3(1.05, .97, .82), k * .85 * uLead.w);
            c += vec3(.9, .75, .5) * exp(-pow((q - R) / .018, 2.)) * .10 * uLead.w;
          }   // where the target will be
          {
            vec2 d = n - uDot.xy;
            float q = length(d), k = smoothstep(uDot.z + px, uDot.z - px, q), ring = line(q - uDot.z * 2.3, .9 * px, px);
            c = mix(c, amber * 1.25, max(k, ring * .75) * uDot.w);
            c += amber * exp(-q * q / (uDot.z * uDot.z * 9.)) * .22 * uDot.w;
          }   // where the bullet will land
          c += amber * hot;
          if (uHit.x > 0.) {
            vec2 d = abs(n - uDot.xy);
            float u = (d.x + d.y) * .7071, v = abs(d.x - d.y) * .7071, k = line(v, 1.5 * px, px) * step(.045 + uHit.y * .035, u) * step(u, .100 + uHit.y * .05);
            c = mix(c, vec3(4.2, 3.6, 2.6), k * uHit.x);
          }
          if (uTo.z > 0.) {
            vec2 dn = uTo.xy, d = vec2(dot(n, dn), dot(n, vec2(-dn.y, dn.x)));
            float k = smoothstep(px * 2., 0., abs(d.x - (.82 - abs(d.y) * .8)) - .010) * step(abs(d.y), .050) * step(.7, d.x);
            c = mix(c, amber, k * uTo.z);
          }   // this way
        } else {
          // the eyepiece: a brass lip, black rubber with a soft light on its shoulder, and the world gone soft behind it
          vec2 q = (vUv - .5) * uSoftOff.z + .5 + uSoftOff.xy;
          c = texture(uSoft, q).rgb * mix(.60, .30, uDim);
          n = m;
          vec2 l = normalize(vec2(-.62, .78));
          float k = dot(n / r, l), g = 1.105, w = 1.26;
          float shade = smoothstep(w + .22, w, r);
          c *= 1. - .62 * shade;
          if (r < w) {
            float z = (r - g) / (w - g), nx = cos(z * 3.1416) , up = sqrt(max(1. - nx * nx, 0.));
            float dif = max(-nx * k * .75 + up * .45, 0.), sp = pow(max(-nx * k * .82 + up * .52, 0.), 22.);
            float knurl = .9 + .1 * smoothstep(.2, .5, abs(fract(atan(n.y, n.x) * 26.) - .5));
            vec3 rub = vec3(.030, .032, .037) * (.35 + 1.5 * dif) * knurl + vec3(.60, .70, .85) * sp * .16;
            c = mix(c, rub, smoothstep(w, w - px * 2.5, r));
          }
          if (r < g) {
            float z = (r - 1.) / (g - 1.); vec3 br;
            if (z > .52) {
              float y = (z - .52) / .48, nx = cos(y * 3.1416), up = sqrt(max(1. - nx * nx, 0.));
              float dif = max(-nx * k * .7 + up * .5, 0.), sp = pow(max(-nx * k * .8 + up * .55, 0.), 14.);
              float ti = smoothstep(.035, .0, abs(fract(atan(n.y, n.x) * 11.459) - .5)) * step(abs(y - .5), .26);
              br = uLip * (.16 + 1.25 * dif) + uLipS * sp;
              br *= 1. - .7 * ti;
            } else { float y = z / .52; br = vec3(.012) + vec3(.10, .115, .14) * pow(sat(y), 3.) * (.4 + .6 * sat(-k)); }
            c = mix(c, br, smoothstep(g, g - px * 2.5, r));
          }
          if (uBreath > 0.) {
            float a = atan(-n.x, -n.y) / 6.2832 + .5, k2 = line(r - 1.018, 1.6 * px, px);
            float on = step(a, uBreath); c = mix(c, vec3(.20, .24, .28), k2 * .5);
            c += vec3(.62, 1.35, 1.5) * k2 * on + vec3(.10, .28, .33) * exp(-pow((r - 1.018) * 60., 2.)) * on * .6;
          }   // how long the breath will last
          if (uBlow.z > 0.) {      // a thread of smoke from the muzzle, beside the glass and never in it
            float h = vUv.y, t_ = uBlow.y, x = (vUv.x - .5) * uAsp - uSc.w * 1.42 / uRes.y - .05 * h - .035 * sin(h * 11. - t_ * 5.) * h * 2. - (texture(uNoise, vec2(h * .9 - t_ * .5, .3)).r - .5) * .16 * h, w_ = .007 + .060 * h * (.40 + t_);
            c = mix(c, vec3(.62, .58, .53) * (dot(c, vec3(.3, .55, .15)) * .6 + .28), exp(-x * x / (w_ * w_)) * smoothstep(.10 + .75 * min(t_ * 3., 1.), .02, h) * uBlow.z * smoothstep(1.26, 1.34, r));
          }
        }
      } else {
        c = texture(t, uv).rgb;
        if (uDof > 0. && texelFetch(uDepth, ivec2(fc), 0).r > .0127) {   // the armoury: the world goes soft behind the rifle, and bright points become discs
          vec3 s = vec3(0.); float w = 1e-4, turn = n1(fc) * 6.2832; int N_ = uStage.x > .6 ? 7 : 26;      // before the wall of the armoury hardly anything is left of it
          for (int i = 0; i < N_; i++) {
            float r = sqrt((float(i) + .5) / float(N_)), a = float(i) * 2.39996 + turn; vec2 q = uv + vec2(cos(a), sin(a)) * r * uDof / uRes;
            vec3 e = min(texture(t, q).rgb, 9.); float k = step(.0127, texelFetch(uDepth, clamp(ivec2(q * uRes), ivec2(0), ivec2(uRes) - 1), 0).r) * (1. + dot(e, vec3(.12)));
            s += e * k; w += k;
          }
          c = s / w;
          if (uStage.x > 0.) {   // a stage of its own, the same in every place: a warm wall in the dark, a pool of light behind the rifle, a beam from above with dust in it. Of the world only a faint shape is left
            vec2 p = (vUv - uStage.yz) * vec2(uAsp, 1.) / clamp(uAsp, .60, 1.); float d2 = dot(p * vec2(.85, 1.05), p * vec2(.85, 1.05)), pool = exp(-d2 * 4.4);
            vec4 g1 = texture(uNoise, p * vec2(.22, .34) + .13), g2 = texture(uNoise, p * vec2(.9, 1.5) + g1.r * .06);
            float grain_ = .72 + .38 * g1.r + .28 * (g2.r - .5) + .16 * (g2.g - .5);
            vec3 wall = mix(vec3(.0050, .0028, .0021), vec3(.150, .060, .024), pool) * grain_ + vec3(.22, .112, .046) * exp(-d2 * 15.) * .60;
            vec2 ax = normalize(vec2(.62, -1.)), q = p - vec2(-.60, .86); float along = dot(q, ax), across = abs(dot(q, vec2(-ax.y, ax.x))), ray = smoothstep(.17 + along * .20, .02, across) * smoothstep(-.1, .25, along) * exp(-max(along, 0.) * .85);
            ray *= .72 + .28 * sin(dot(q, vec2(-ax.y, ax.x)) * 46. / (1. + along) + g1.g * 3.);
            float dust = 0.;
            for (int i = 0; i < 3; i++) { float s_ = 15. + float(i) * 11.; vec2 m = p * s_ + vec2(.31 + .12 * float(i), .17) * uTime * (1. - .24 * float(i)) + float(i) * 7.3, k = floor(m), v = fract(m) - .5; float h = n1(k + 3.7), e = length(v - vec2(n1(k + 11.3), n1(k + 5.1)) * .7 + .35); dust += smoothstep(.085, .02, e) * step(.80, h) * (.5 + .5 * sin(uTime * (.7 + h) + h * 50.)); }
            vec3 far = c * uExp; far = mix(far, vec3(1.15, .92, .72) * dot(far, vec3(.3, .55, .15)), .6); far = far / (1. + dot(far, vec3(.3, .55, .15)) * 11.) * .22 * (.35 + pool);
            wall += far + vec3(1., .72, .42) * ray * (.085 + .60 * dust * smoothstep(.10, .55, ray));
            c = mix(c, wall / uExp, uStage.x);
          }
        }
        if (uStreak.z > 0.) {
          vec2 d = uv - uStreak.xy;
          float far = smoothstep(uStreak.w, uStreak.w + .42, length(d * vec2(uAsp, 1.))), j = n1(fc);
          vec3 s = c; float w = 1.;
          for (int i = 1; i < 9; i++) {
            float k = (float(i) - j) / 8.; vec3 e = texture(t, uv - d * k * uStreak.z * far).rgb;
            s += min(e, 12.); w += 1.;
          }
          c = s / w;
        }   // the canyon streaks past
        vec4 g = fogAt(uv) * (1. - uStage.x); c = c * (1. - g.a) + g.rgb + (uStage.x > 0. ? min(glow(uv) * (1. - .75 * uStage.x), vec3(mix(9., .030 / uExp, uStage.x))) : glow(uv));      // a sun that glitters on the salt far behind must not shine through the wall
        vec2 q = vUv - .5;
        q.x *= mix(1., uAsp, .35); vig = 1. - .26 * smoothstep(.34, .95, length(q));
        if (uAim > 0.) {   // where the scope will open: the only aim there is with a mouse or keys
          float r = length(fc - uRes * .5) / uRes.y * 900., w = 900. / uRes.y; vec2 m = abs(fc - uRes * .5) / uRes.y * 900.; float tick = smoothstep(1. + w, 1., min(m.x, m.y)) * smoothstep(17. - w, 17., r) * smoothstep(25. + w, 25., r);
          float k = max(max(line(r - 17., 1.0, w), tick), smoothstep(2.0 + w, 2.0, r)), dark = smoothstep(6., 1., abs(r - 17.)) * .34 + smoothstep(6., 1., r) * .34;
          c = mix(c * (1. - dark * uAim), vec3(1.7, 1.55, 1.3), k * .85 * uAim);
        }
      }
      c += uLight.rgb * uLight.w * (.35 + .65 * smoothstep(.9, 0., length((vUv - vec2(.5, .3)) * vec2(uAsp, 1.))));
      c += vec3(1.4, .8, .35) * uBlow.x * smoothstep(.34, 0., vUv.y);
      c *= uExp * vig;
      c = film(max(c, 0.)); float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, uSat * (1. - .75 * uCancel));
      c = mix(c * uCool, c, smoothstep(0., .34, l));
      c *= mix(vec3(1.), uWarm, smoothstep(.4, 1., l)) * (1. - .35 * uCancel);
      if (uFade > 0.) c = mix(c, vec3(.95, .90, .82), uFade);
      c = clamp(c, 0., 1.);
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
      float n = n1(fc) + n1(fc.yx + 17.3) - 1.;
      o = vec4(c + n / 255., 1.);
    }
  `, { t: { value: null }, b: { value: null }, b2: { value: null }, uGlowK: v2(0.13, 0), uFog: { value: null }, uSoft: { value: null }, uEtch: { value: etchTex }, uNoise: U.uNoise, uTime: U.uTime, uRes: v2(1, 1), uAsp: { value: 1 }, ...DEPTH, ...FX });

  for (const [name, m] of Object.entries({ bright: brightMat, down: downMat, up: upMat, shaft: shaftMat, smooth: smoothMat, halo: haloMat, final: finMat })) m.name = name;      // so that a test can switch one off

  /** a soft copy of the last wide picture: what the other half of the eye still sees around the scope */
  const down = (src, dst) => {
    downMat.uniforms.t.value = src.texture;
    downMat.uniforms.px.value.set(1 / dst.width, 1 / dst.height);
    pass(downMat, dst);
  };
  /** a part of the wide look behind the scope, at a quarter of the size: keepSoft() makes the blur of it */
  let wideRt = null;
  function drawWide(first, before) {
    inverse.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    before(inverse);
    const pix = U.uPix.value;
    U.uPix.value = pix * 4;
    renderer.setRenderTarget(wideRt);
    if (first) renderer.clear(true, true, false);
    renderer.render(core.world, cam);
    U.uPix.value = pix;
  }
  function keepSoft() {
    for (const c of chain) window_(c, 1, false);
    const at = tier.bloomFrom === 2 ? 0 : 1;
    down(wideRt, chain[at]);
    down(chain[at], chain[at + 1]);
    down(chain[at + 1], chain[at + 2]);
    down(chain[at + 2], soft[0]);
    down(soft[0], soft[1]);
    down(soft[1], soft[0]);
    finMat.uniforms.uSoft.value = soft[0].texture;
  }

  // ================================================================ buffers
  const free = () => {
    glassRt?.dispose();
    glassRt = null;
    mirror.uMirrorOn.value = 0;
    rt?.depthTexture?.dispose();
    for (const t of [rt, fog, wideRt, ...shaft, ...chain, ...ups, ...soft]) t?.dispose();
  };
  function resize() {
    const pw = Math.max(2, Math.round(view.W * view.DPR)), ph = Math.max(2, Math.round(view.H * view.DPR));
    renderer.setPixelRatio(view.DPR);
    renderer.setSize(view.W, view.H, false);
    free();
    size = [pw, ph];
    // A dense screen on `high` (more than three million pixels, any Mac): the glow begins one size smaller and small shadows are drawn every other picture. Nobody sees it (less than 1 of 255 on average), and it saves a third of the time: 6.5 instead of 10.7 ms in mission 7 at 1728x1117 on an M1 Max
    const dense = pw * ph > 3e6, plain = TIERS[tier.name];
    tier.bloomFrom = dense ? Math.max(2, plain.bloomFrom) : plain.bloomFrom;
    tier.every = dense ? Math.max(2, plain.every) : plain.every;
    // A slim buffer has half the bytes and no alpha: nothing here needs it. Very dense screens get it on every step, with fewer samples: their pixels are too small to show the difference
    coarse = tier.coarse || (tier.slim && view.DPR > 1.7 ? 3 : tier.puffScale);                          // smoke is soft: on a dense phone screen a third of the pixels is plenty
    lean = !!(tier.slim || pw * ph > 1.9e6) && renderer.extensions.has('EXT_color_buffer_float');
    samples = pw * ph > 3e6 || (tier.slim && view.DPR > 1.7) ? Math.min(2, tier.samples) : tier.samples;
    const slim = lean ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : { type: THREE.HalfFloatType };
    rt = new THREE.WebGLRenderTarget(pw, ph, { ...slim, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    rt.depthTexture = new THREE.DepthTexture(pw, ph, THREE.UnsignedIntType);
    const small = (k, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, Math.ceil(pw / k)), Math.max(2, Math.ceil(ph / k)), { ...HALF, ...o });
    fog = small(coarse);
    wideRt = small(4, { ...slim, depthBuffer: true });
    seenFrom[6] = 0;
    shaft = tier.shaftSteps ? [small(4)] : [];
    soft = [small(16), small(16)];
    chain = [];
    ups = [];
    for (let i = 0, k = tier.bloomFrom - 1, a = pw >> k, b = ph >> k; i < tier.bloom; i++) {
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
      chain.push(new THREE.WebGLRenderTarget(a, b, HALF));
      if (tier.bloomFrom === 1 && i < tier.bloom - 1) ups.push(new THREE.WebGLRenderTarget(a, b, HALF));
    }
    DEPTH.uDepth.value = rt.depthTexture;
    DEPTH.uDep.value.z = coarse;
    finMat.uniforms.uSoft.value = soft[0].texture;
    finMat.uniforms.uAsp.value = view.W / view.H;
    finMat.uniforms.uRes.value.set(pw, ph);
  }
  /** through the scope only the square around the glass is drawn */
  const window_ = (target, k, on) => {
    const g = FX.uSc.value, j = FX.uRim.value, e = Math.max(Math.abs(j.x), Math.abs(j.y)) + g.w * Math.max(0, j.z - 1);      // while the rim jumps one sees a little more at one side
    target.scissorTest = on;
    if (on) target.scissor.set(
      Math.max(0, Math.floor((g.y - g.w - 3 - e) / k)), Math.max(0, Math.floor((g.z - g.w - 3 - e) / k)), Math.ceil((g.w * 2 + 6 + 2 * e) / k) + 1,
      Math.ceil((g.w * 2 + 6 + 2 * e) / k) + 1
    );
    else target.scissor.set(0, 0, target.width, target.height);
  };

  /** the world itself. sky: material that needs the inverse camera */
  const inverse = new THREE.Matrix4(), flat = new THREE.Matrix4();
  function drawWorld(glass, before) {
    inverse.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    before(inverse);
    window_(rt, 1, glass && FX.uSc.value.x > 0);
    renderer.setRenderTarget(rt);
    renderer.clear(true, true, false);
    renderer.render(core.world, cam);
  }
  // ================================================================ the river as a mirror (high quality only): the world once more, from under the water, at half size
  let glassRt = null;
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  const under = new THREE.PerspectiveCamera(), plane = new THREE.Vector4(), corner = new THREE.Vector4(), far = new THREE.Vector3(),
    mirror = { uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } };
  /** level: height of the water. Leaves the shared camera uniforms as they were */
  function drawMirror(level, before) {
    if (!glassRt || glassRt.width !== rt.width >> 1 || glassRt.height !== rt.height >> 1) {
      glassRt?.dispose();
      glassRt = new THREE.WebGLRenderTarget(
        rt.width >> 1, rt.height >> 1,
        { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true }
      );
      mirror.uMirror.value = glassRt.texture;
    }
    // the same eye, turned over at the surface
    const e = cam.matrixWorld.elements;
    under.position.set(cam.position.x, 2 * level - cam.position.y, cam.position.z);
    far.set(cam.position.x - e[8], 2 * level - (cam.position.y - e[9]), cam.position.z - e[10]);
    under.up.set(e[4], -e[5], e[6]).negate();
    under.lookAt(far);
    under.updateMatrixWorld();
    under.projectionMatrix.copy(cam.projectionMatrix);
    under.projectionMatrix.elements[9] *= -1;      // a picture that is moved up or down on the screen (behind the menus) is moved the other way in the mirror, or its lower half would be missing
    flat.copy(under.projectionMatrix).invert();
    mirror.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(under.projectionMatrix).multiply(under.matrixWorldInverse);
    // the near plane becomes the surface, so nothing that lies under water is drawn (E. Lengyel's oblique clipping)
    plane.set(0, 1, 0, -level - 0.2).applyMatrix4(inverse.copy(under.matrixWorldInverse).invert().transpose());
    const p = under.projectionMatrix.elements;
    corner.set((Math.sign(plane.x) + p[8]) / p[0], (Math.sign(plane.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    plane.multiplyScalar(2 / plane.dot(corner));
    p[2] = plane.x;
    p[6] = plane.y;
    p[10] = plane.z + 1;
    p[14] = plane.w;
    under.projectionMatrixInverse.copy(under.projectionMatrix).invert();
    const eye = far.copy(U.uCam.value), pix = U.uPix.value;
    U.uCam.value.copy(under.position);
    U.uPix.value = pix * 2;
    inverse.multiplyMatrices(under.matrixWorld, flat);
    before(inverse);
    mirror.uMirrorOn.value = 0;
    mirror.uMirror.value = blank;   // no water may read the picture that is just being drawn, also not by accident: WebGL calls that an error (1282)
    renderer.setRenderTarget(glassRt);
    renderer.clear(true, true, false);
    renderer.render(core.world, under);
    U.uCam.value.copy(eye);
    U.uPix.value = pix;
    mirror.uMirror.value = glassRt.texture;
    mirror.uMirrorOn.value = 1;
  }
  /** smoke, dust and the light between them. puffs: scene with everything soft */
  function drawAir(puffs, strength, bow = 0) {
    const glass = FX.uSc.value.x > 0;
    DEPTH.uDep.value.w = puffs.visible ? tier.soft : 0;
    DEPTH.uDep.value.x = cam.near;   // light alone is soft: it needs no care at the edges
    DEPTH.uDep.value.y = cam.far;
    window_(fog, coarse, glass);
    renderer.setClearColor(0x000000, 0);
    if (shaft.length && strength.lengthSq() > (glass && tier.slim ? 0.25 : 0)) {                     // the weak light of noon is not worth two passes in the glass of a phone
      const u = shaftMat.uniforms;
      u.uInv.value = inverse;
      u.uFwd.value.set(-cam.matrixWorld.elements[8], -cam.matrixWorld.elements[9], -cam.matrixWorld.elements[10]);
      u.uShaft.value.copy(strength);
      u.uSteps.value = tier.shaftSteps;
      u.uBow.value = bow;
      u.uRes.value.set(rt.width / shaft[0].width, rt.height / shaft[0].height);
      // the light between the walls changes slowly: every second picture is enough, unless the view jumps or turns fast
      const e = cam.matrixWorld.elements, turned = Math.abs(e[8] - seenFrom[3]) + Math.abs(e[9] - seenFrom[4]) + Math.abs(e[10] - seenFrom[5]), moved = Math.hypot(e[12] - seenFrom[0], e[13] - seenFrom[1], e[14] - seenFrom[2]);
      if (tier.mirror || ++turn % (glass ? 4 : 2) === 1 || turned > 0.004 || moved > 1.5 || seenFrom[6] !== cam.fov) {
        window_(shaft[0], 4, glass);
        pass(shaftMat, shaft[0]);
        seenFrom = [e[12], e[13], e[14], e[8], e[9], e[10], cam.fov];
      }
      smoothMat.uniforms.t.value = shaft[0].texture;
      smoothMat.uniforms.px.value.set(1 / shaft[0].width, 1 / shaft[0].height);
      pass(smoothMat, fog);
    } else {
      renderer.setRenderTarget(fog);
      renderer.clear(true, false, false);
    }
    if (puffs.visible) {
      renderer.setRenderTarget(fog);
      renderer.render(puffs, cam);
    }
  }
  /** film: a finish, where most is going on. Phones then do without the widest glow */
  function drawFinal(film) {
    brightMat.uniforms.t.value = rt.texture;
    brightMat.uniforms.uFog.value = fog.texture;
    brightMat.uniforms.px.value.set(tier.bloomFrom / 2 / rt.width, tier.bloomFrom / 2 / rt.height);
    if (tier.bloomFrom === 2) for (const c of chain) window_(c, rt.width / c.width, FX.uSc.value.x > 0);      // outside the glass there is only the soft copy: nothing new can glow there
    pass(brightMat, chain[0]);
    const F = finMat.uniforms;
    F.t.value = rt.texture;
    F.uFog.value = fog.texture;
    if (tier.bloomFrom === 2) {
      const wide = tier.name !== 'low' && !FX.uSc.value.x && !film;         // a weak laptop does without the wide one, and in the glass nobody misses it
      for (const [from, to, r] of wide ? [[0, 1, 1.6], [1, 2, 2.6]] : [[0, 1, 2.2]]) {
        haloMat.uniforms.t.value = chain[from].texture;
        haloMat.uniforms.px.value.set(r / chain[from].width, r / chain[from].height);
        pass(haloMat, chain[to]);
      }
      F.b.value = chain[1].texture;
      F.b2.value = chain[2].texture;
      F.uGlowK.value.set(wide ? 0.17 : 0.34, wide ? 0.30 : 0);
      pass(finMat, null);
      return;
    }
    for (let i = 1; i < chain.length; i++) down(chain[i - 1], chain[i]);
    for (let i = chain.length - 1; i > 0; i--) {
      const u = upMat.uniforms;
      u.t.value = i === chain.length - 1 ? chain[i].texture : ups[i].texture;
      u.b.value = chain[i - 1].texture;
      u.px.value.set(1 / chain[i].width, 1 / chain[i].height);
      pass(upMat, ups[i - 1]);
    }
    F.b.value = ups[0].texture;
    F.uGlowK.value.set(0.13, 0);
    pass(finMat, null);
  }
  /** rough count of what the buffers cost, in bytes */
  function bytes() {
    const px = size[0] * size[1];
    let b = px * ((lean ? 4 : 8) * (samples + 1) + 4 * (samples + 1)) + px * 4;
    for (const t of [fog, wideRt, ...shaft, ...chain, ...ups, ...soft]) b += t.width * t.height * 8;
    for (const k in shadow.maps) b += shadow.maps[k].width ** 2 * 3;
    if (glassRt) b += glassRt.width * glassRt.height * 12;
    return b;
  }
  /** the glass of a scope: tint, gamma below 1 lifts the dark, metal of the eyepiece, cut of the lines */
  function setGlass({ tint = [1, 1, 1], lift = 1, lip = [0.62, 0.36, 0.115], shine = [1.6, 1.15, 0.6], lines = 0 } = {}) {
    FX.uGlass.value.set(...tint, lift);
    FX.uLip.value.set(...lip);
    FX.uLipS.value.set(...shine);
    if (etchCan.style_ === lines) return;
    etchCan.style_ = lines;
    etch(lines);
    etchTex.needsUpdate = true;
  }
  return { etchTex, FX, DEPTH, mirror, setGlass, drawMirror, resize, drawWide, keepSoft, drawWorld, drawAir, drawFinal, bytes, get target() {
    return rt;
  },
  dispose: free };
}
