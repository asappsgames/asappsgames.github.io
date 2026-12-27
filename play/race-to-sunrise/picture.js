// From the 3D world to the finished picture: the mirror of the wet road, the world itself, bloom, speed blur, sun shafts, film curve.
// Works in linear light with half floats; the alpha of the picture says how much of the speed blur a pixel takes (the player's car: none).
import * as THREE from 'three';
import { FULL_VS } from './shaders.js';
import { lerp } from './util.js';

/** What each quality step spends. mirror, smooth, every: size of the mirror of the road, its smooth edges (they keep it calm), how often it is drawn (2: every second picture). samples: smooth edges (half of them where two pixels of the screen share one of the page). levels: steps of the bloom. taps: steps of the speed blur. stretch: how far things are drawn. close: how far the houses keep all their small things. crowd: share of particles. fine: extra detail in the shaders (0, 1, 2). */
export const QUALITY = {
  low: { samples: 2, mirror: 0.30, smooth: 2, every: 2, glow: 0.25, levels: 5, taps: 4, stretch: 0.7, close: 0.35, crowd: 0.45, fine: 0 },
  medium: { samples: 4, mirror: 0.40, smooth: 4, every: 2, glow: 0.25, levels: 5, taps: 5, stretch: 0.9, close: 0.5, crowd: 0.8, fine: 1 },
  high: { samples: 4, mirror: 0.75, smooth: 2, every: 1, glow: 0.5, levels: 6, taps: 8, stretch: 1.6, close: 1.5, crowd: 1.6, fine: 2 },
};
export const THIN = { format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' };                                 // half the size where no alpha is needed
const HEAD = 'precision highp float; in vec2 vUv; out vec4 o;\n', v2 = () => new THREE.Vector2();

export class Picture {
  /** touch: a phone or a tablet. Their pixels are so small that two samples for each are enough also in high quality; four would be 100 MB more on an iPad. */
  constructor(canvas, light, touch = false) {
    this.touch = touch; this.light = light; this.made = []; this.now = new THREE.Matrix4(); this.was = new THREE.Vector3();
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }); if (!r.extensions.has('EXT_color_buffer_float')) for (const k in THIN) delete THIN[k];   /* a chip that cannot draw into the thin format would lose all glow */
    // which corner of a triangle gives it its flat values: WebGL says the last, Apple's chips the first. Without this, WebKit writes every list of corners anew for every drawing, and a phone holds 90 MB of such copies. All flat values here belong to a whole thing; where they do not (roads/r3b/fields.js), first says which corner counts
    const corner = r.getContext().getExtension('WEBGL_provoking_vertex'); if (corner) corner.provokingVertexWEBGL(corner.FIRST_VERTEX_CONVENTION_WEBGL); this.first = !!corner;
    r.autoClear = false; r.info.autoReset = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.PlaneGeometry(2, 2); this.post = new THREE.Scene(); this.full = new THREE.Mesh(this.quad); this.full.frustumCulled = false; this.post.add(this.full);
    this.frame = { calls: 0, tris: 0 }; this.#materials();
  }
  /** Draws one material over a whole target (null: the screen). */
  pass(material, to) { this.full.material = material; this.renderer.setRenderTarget(to); this.renderer.render(this.post, this.flatCam); }
  draw(scene, to) { this.renderer.setRenderTarget(to); this.renderer.render(scene, this.flatCam); }

  #materials() {
    const m = (fs, u) => { const x = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL_VS, fragmentShader: HEAD + fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false }); this.made.push(x); return x; };
    // the mirror at the small size of its long blurs, every pixel of it counted (otherwise small windows flicker). uOld > .5: the mirror is one picture old, so each thing is looked up where it was then: uAt the road (or the sea) as the camera sees it, uEye the camera, uMirVP the old camera, uMirCar and uMirMove the player's car, which came along
    // Towards the lower edge of the screen it has no glaring light: a lamp that passes overhead would flash there for one picture, when it comes out from behind our own car
    this.small = m(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float uOld; uniform vec4 uAt, uMirCar, uLens; uniform vec3 uMirMove; uniform mat4 uMirVP, uEye;
void main() {
  vec2 u = vUv; if (uOld > .5) {
    vec2 n = vUv * 2. - 1.; vec3 r = vec3((n.x + uLens.z) * uLens.x, (uLens.w - n.y) * uLens.y, -1.); float q = max(dot(uAt.xyz, r), .002);
    for (int i = 0; i < 2; i++) { float h = texture(t, clamp(u, .001, .999)).a; vec3 X = (uEye * vec4(r * (h > 900. ? 4e3 : (uAt.w + max(h, 0.)) / q), 1.)).xyz; vec2 e = X.xz - uMirCar.xy; if (h < 1.6 && abs(dot(e, uMirCar.wz)) < 1.25 && abs(dot(e, vec2(uMirCar.z, -uMirCar.w))) < 2.7) X -= uMirMove; vec4 c = uMirVP * vec4(X, 1.); u = vec2(c.x, -c.y) / c.w * .5 + .5; }
  }
  float top = mix(.4, 24., pow(smoothstep(.0, .36, 1. - vUv.y), 2.)); vec4 s = vec4(0.); for (int i = 0; i < 8; i++) { vec4 c = texture(t, u + (vec2(i & 1, i >> 1) - vec2(.5, 1.5)) * px); s += vec4(min(c.rgb, vec3(top)), c.a); } o = s / 8.;
}`, { t: null, px: v2(), uOld: 0, uAt: new THREE.Vector4(), uLens: new THREE.Vector4(), uEye: new THREE.Matrix4() }); for (const k of ['uMirVP', 'uMirCar', 'uMirMove']) this.small.uniforms[k] = this.light.R[k];
    // long upright blur of the mirrored world; far less where a thing is close to the road it stands on.
    this.streak = m('uniform sampler2D t; uniform vec2 d; uniform float k, uGain; void main() { vec4 s = vec4(0.); float w = 0.; for (int i = -6; i <= 6; i++) { float x = float(i), g = exp(-x * x * .075); vec2 p = vUv + vec2(i % 2 == 0 ? d.x : -d.x, d.y * x); vec4 c = texture(t, p); if (k > .9) c.rgb *= 1. + uGain * smoothstep(.2, 2.4, max(c.r, max(c.g, c.b))); g *= mix(1., smoothstep(-1., 3., c.a - abs(x) * .12) + .25, k); s += c * g; w += g; } o = s / w; }', { t: null, d: v2(), k: 0, uGain: 2.2 });
    this.bright = m('uniform sampler2D t; uniform vec2 px; void main() { vec3 s = vec3(0.); for (int i = 0; i < 4; i++) { vec3 c = clamp(texture(t, vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * px).rgb, 0., 40.); if (!(c.r < 41. && c.g < 41. && c.b < 41.)) c = vec3(0.); float l = max(c.r, max(c.g, c.b)); s += c * smoothstep(.75, 2.6, l) / (1. + l * .05); } o = vec4(s * .25, 1.); }', { t: null, px: v2() });
    // every smaller picture of the bright parts at once, each one smoothed (a cubic spline of four soft samples). Few passes that wait for each other matter more here than few samples
    this.spread = m('uniform sampler2D t; uniform int n; vec3 soft(float l, vec2 z) { vec2 p = vUv * z - .5, f = fract(p), g = 1. - f; p -= f; vec2 a = g * g * g / 6., b = (4. - 3. * f * f * (2. - f)) / 6., c = (4. - 3. * g * g * (2. - g)) / 6., d = f * f * f / 6., s0 = a + b, s1 = c + d, o0 = (p - .5 + b / s0) / z, o1 = (p + 1.5 + d / s1) / z; return (textureLod(t, o0, l).rgb * s0.x + textureLod(t, vec2(o1.x, o0.y), l).rgb * s1.x) * s0.y + (textureLod(t, vec2(o0.x, o1.y), l).rgb * s0.x + textureLod(t, o1, l).rgb * s1.x) * s1.y; } void main() { vec3 s = vec3(0.); float w = 1.; for (int i = 0; i < n; i++) { s += soft(float(i), vec2(textureSize(t, i))) * w; w *= 1.05; } o = vec4(s, 1.); }', { t: null, n: 5 });
    // speed blur in two steps: a short one at half size, then eight of those in the last pass. Alpha keeps the player's car out of it
    this.rushM = m('uniform sampler2D t; uniform vec2 uVan; uniform float uRush; void main() { vec2 e = vUv - uVan; float k = smoothstep(.20, .66, length(e * vec2(1.15, .95))) * uRush; vec4 s = vec4(0.); for (int i = 0; i < 7; i++) { vec4 c = min(texture(t, vUv - e * k * (.0240 / 7.) * (float(i) + .5)), vec4(3.5)); c.a = clamp(c.a, 0., 1.) + .001; s += vec4(c.rgb * c.a, c.a); } o = s / 7.; }', { t: null, uVan: v2(), uRush: 0 });
    // light that streams out of the low sun
    this.shaft = m('uniform sampler2D t; uniform vec2 c; uniform float uAsp; void main() { vec2 d = (c - vUv) / 22. * .9; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec2 p = vUv + d * j; vec3 s = vec3(0.); float w = 1.; for (int i = 0; i < 22; i++) { vec2 e = (p - c) * vec2(uAsp, 1.); s += min(texture(t, p).rgb, 4.) * w * exp(-dot(e, e) * 16.); w *= .95; p += d; } o = vec4(s / 13., 1.); }', { t: null, c: v2(), uAsp: 1 });
    // uVeil: a cloud the camera flies through (flight.js): its colour as the screen shows it, and how much of the picture it covers; uDeep: how far through it (0..1), so that it comes towards us. uOld, uOldK: a kept picture and how much of it still stands
    this.last = m(/* glsl */`uniform sampler2D t, b, r2, sh, uFog, uOld; uniform vec4 uVeil; uniform float uOldK; uniform float uDeep, uSum, uExp, uRush, uBend, uFlash, uAsp, uWarm, uTime, uSat, uFlare, uDim; uniform int uTaps; uniform vec2 uVan, uSunS;
#define sat(x) clamp(x, 0., 1.)
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  vec2 uv = vUv, d = uv - uVan; d.x *= uAsp; float r = length(d) / max(1., uAsp); uv = uVan + (uv - uVan) * (1. - uBend * .16 * smoothstep(.1, .95, r) * r);          // nitro bends the picture outwards
  vec2 e = uv - uVan; vec4 c0 = texture(t, uv); float k = smoothstep(.20, .66, length(e * vec2(1.15, .95))) * uRush * sat(c0.a); vec3 c = c0.rgb;
  if (k > .01) { float j = ign(gl_FragCoord.xy) * .6; vec3 a = vec3(0.); float w = 0.; float f = .171 / float(uTaps); for (int i = 0; i < uTaps; i++) { float q = (float(i) + j) * f * k; vec4 s1 = texture(r2, uv - e * q * (1. + .35 * uBend)); if (uBend > .02) { vec4 s2 = texture(r2, uv - e * q * (1. - .25 * uBend)); a += vec3(s1.r, mix(s1.g, s2.g, .5), s2.b); } else a += s1.rgb; w += s1.a; } c = mix(c, a / max(w, .01), min(1., k * 2.6) * smoothstep(.0, .12, w)); }
  vec3 bl = texture(b, uv).rgb * uSum; c += bl * (.085 + .03 * uFlash) + vec3(1., .74, .46) * uFlash * .19; vec2 se = (vUv - uSunS) * vec2(uAsp, 1.);
  if (uFlare > .01) { vec2 rp = .8 / vec2(textureSize(sh, 0)); vec3 ry = texture(sh, uv + rp).rgb + texture(sh, uv - rp).rgb + texture(sh, uv + vec2(rp.x, -rp.y)).rgb + texture(sh, uv + vec2(-rp.x, rp.y)).rgb; c += ry * vec3(1., .80, .56) * uFlare * .050 + vec3(1., .52, .20) * uFlare * exp(-dot(se, se) * 9.) * .10; }
  vec2 q = vUv - .5; c *= uExp * uDim * (1. - .62 * smoothstep(.25, .95, length(q * vec2(.85, 1.))));
  c = max(c, 0.); float mx = max(c.r, max(c.g, c.b)); vec3 a = 1. - exp(-c * 1.12), h = c / max(mx, 1e-4) * (1. - exp(-mx * 1.12)); c = mix(a, mix(h, vec3(1.), smoothstep(1.4, 9., mx) * .75), .45);                                     // neon keeps its colour, only the core goes white
  float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uSat); c = mix(c, c * c * (3. - 2. * c), .34 + .14 * uWarm); c += (vec3(.004, .007, .024) * (1. - uWarm) + vec3(.020, .008, .018) * uWarm) * (1. - l); c *= mix(vec3(1.), vec3(1.03, 1., .95), uWarm * smoothstep(.3, 1., l));
  c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  if (uOldK > .002) c = mix(c, texture(uOld, vUv).rgb, uOldK);
  if (uVeil.a > .002) { vec2 w = (vUv - .5) * vec2(uAsp, 1.) * .5; vec2 up = vec2(.03, .055); float z = exp(-uDeep * 1.15), y = exp(-uDeep * 1.75);
    #define FOG(q) (texture(uFog, (q) * .34 * z + .3).r * .74 + texture(uFog, (q) * 1.05 * y + .1).r * .26)
    float m = FOG(w), lit = clamp(.5 + (m - FOG(w + up)) * 2.4 + vUv.y * .5 - .25, 0., 1.); c = mix(c, mix(uVeil.rgb * .80, min(uVeil.rgb * 1.20 + .05, vec3(1.)), lit), smoothstep(1.02 - uVeil.a * 1.45, 1.22 - uVeil.a * 1.35, m)); } float n = ign(gl_FragCoord.xy + fract(uTime) * 57.) + ign(gl_FragCoord.yx + 17.3 + fract(uTime) * 31.) - 1.; o = vec4(c + n * (1.2 + 2.2 * (1. - l)) / 255., 1.);
}`, { t: null, b: null, r2: null, sh: null, uSum: 1, uExp: 1, uRush: 0, uBend: 0, uFlash: 0, uAsp: 1, uWarm: 0, uTime: 0, uSat: 1.12, uVan: v2(), uSunS: v2(), uFlare: 0, uDim: 1, uTaps: 8, uFog: null, uVeil: new THREE.Vector4(0, 0, 0, 0), uDeep: 0, uOld: null, uOldK: 0 });
    // a picture that was kept (copy()), as it was on the screen
    this.same = m('uniform sampler2D t; void main() { o = vec4(texture(t, vUv).rgb, 1.); }', { t: null });
  }

  resize(w, h, dpr, quality) { this.seen = null;
    const Q = this.Q = QUALITY[quality], r = this.renderer; r.setPixelRatio(dpr); r.setSize(w, h, false); this.free(); this.targets = [];
    const W = Math.max(8, Math.round(w * dpr)), H = Math.max(8, Math.round(h * dpr)), mk = (a, b, o) => { const t = new THREE.WebGLRenderTarget(Math.max(2, Math.round(a)), Math.max(2, Math.round(b)), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o }); this.targets.push(t); return t; };
    this.last.uniforms.uTaps.value = Q.taps; this.last.uniforms.uSum.value = 6.8 / ((1.05 ** Q.levels - 1) / 0.05); this.main = mk(W, H, { samples: (dpr >= 1.6 && quality !== 'high') || (this.touch && quality === 'high') ? Math.min(2, Q.samples) : Q.samples, depthBuffer: true, resolveDepthBuffer: false, storeMultisampledDepthBuffer: false }); { const k = this.touch ? Math.min(Q.mirror, 0.55) : Q.mirror; this.mirror = mk(W * k, H * k, { samples: Q.smooth, depthBuffer: true, resolveDepthBuffer: false, storeMultisampledDepthBuffer: false }); } this.m0 = mk(W / 4, H / 8); this.m1 = mk(W / 4, H / 8); this.m2 = mk(W / 6, H / 16); for (const t of [this.main, this.mirror]) this.#slim(t);
    this.rushT = mk(W / 2, H / 2); this.rayT = mk(W / 5, H / 5); this.glow = mk(W * Q.glow, H * Q.glow, { ...THIN, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.bloom = mk(W * Q.glow, H * Q.glow, THIN); this.spread.uniforms.n.value = Q.levels;
    const R = this.light.R; R.uM0.value = this.mirror.texture; R.uM1.value = this.m1.texture; R.uM2.value = this.m2.texture; R.uScreen.value.set(W, H); this.light.U.uFine.value = Q.fine; this.last.uniforms.uAsp.value = this.shaft.uniforms.uAsp.value = w / h; this.pixel = 1 / H;
  }
  /** three.js gives a target with samples a second depth buffer, for its finished picture. Nobody ever draws into that one, so it goes (5 MB on a phone). */
  #slim(t) {
    const r = this.renderer; r.initRenderTarget(t); const p = r.properties.get(t), gl = r.getContext(); if (!t.samples || !p.__webglDepthbuffer || !p.__webglMultisampledFramebuffer) return;
    r.state.bindFramebuffer(gl.FRAMEBUFFER, p.__webglFramebuffer); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null); gl.deleteRenderbuffer(p.__webglDepthbuffer); p.__webglDepthbuffer = null; r.setRenderTarget(null);
  }
  free() { for (const t of this.targets || []) t.dispose(); this.targets = []; }
  /** Bytes of all targets, with their samples and depth. */
  bytes() { return this.targets.reduce((n, t) => n + t.width * t.height * ((t.texture.internalFormat ? 4 : 8) * (1 + t.samples) + (t.depthBuffer ? 4 * Math.max(1, t.samples) : 0)), 0); }

  /** The world upside down, for the wet road (or the sea below a jump). */
  #reflect(world, cam) {
    const r = this.renderer; world.mirrorPass(true); this.mirroring = true; r.setRenderTarget(this.mirror); r.setClearColor(0, 0); r.clear(); r.render(world.scene, cam); this.mirroring = false; world.mirrorPass(false);
    this.light.R.uMirVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.was.copy(world.at);
  }
  /** Its long blurs, new for every picture. old: the mirror itself is from the picture before. */
  #streaks(world, cam, old) {
    const { mirror, m0, m1, m2 } = this, u = this.small.uniforms, s = this.streak.uniforms, run = (from, to, x, y, k) => { s.t.value = from.texture; s.d.value.set(x, y); s.k.value = k; this.pass(this.streak, to); };
    u.t.value = mirror.texture; u.px.value.set(0.5 / m0.width, 0.25 / m0.height); u.uOld.value = old ? 1 : 0; if (old) {
      const g = world.ground, e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements, x = -g.x, z = -g.y; u.uAt.value.set(-(x * e[0] + e[1] + z * e[2]), -(x * e[4] + e[5] + z * e[6]), -(x * e[8] + e[9] + z * e[10]), Math.max(0.1, e[13] + x * e[12] + z * e[14] - g.z));
      u.uLens.value.set(1 / p[0], 1 / p[5], p[8], p[9]); u.uEye.value.copy(cam.matrixWorld); }
    s.uGain.value = lerp(2.2, 0, this.light.U.uDawn.value); this.pass(this.small, m0); run(m0, m1, 0.7 / m1.width, 1.6 / m1.height, 1); run(m1, m2, 0.6 / m2.width, 2.4 / m2.height, 0.5);                     // the zigzag of the steps softens them sideways too, so two passes are enough
  }
  /** world: World in world.js. hidden: into a small target instead of the screen, with every pass (warming up while the game loads). to: a target of copy() instead of the screen. */
  render(world, cam, hidden = false, to = null) {
    const r = this.renderer, U = this.light.U; r.info.reset();
    // the mirror is drawn anew every second picture (high: every one): the picture in between looks each reflection up where it was when the mirror was drawn (here for the long blurs, MIRROR_UV in shaders.js for the sharp mirror). Always after a cut, a change of size, or when the mirror changes its height
    const last = this.seen ||= { p: new THREE.Vector3(1e9, 0, 0), n: 0, sea: -1 }, far = last.p.distanceToSquared(cam.position) > 30, turn = this.Q.every < 2 || hidden || far || last.sea !== U.uMirW.value || last.n % this.Q.every === 0; if (turn) last.n = 0; last.n++; last.p.copy(cam.position); last.sea = U.uMirW.value;
    if (!turn) this.now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const old = !turn && !this.now.equals(this.light.R.uMirVP.value); this.light.R.uMirOld.value = old ? 1 : 0; this.light.R.uMirCar.value.copy(world.car); this.light.R.uMirMove.value.subVectors(world.at, this.was);
    if (this.light.R.uWet.value > 0.01 || U.uMirW.value > 0.5) { if (turn) this.#reflect(world, cam); this.#streaks(world, cam, old); }                                        // a dry road needs no mirror
    r.setRenderTarget(this.main); r.setClearColor(0, 1); r.clear(); r.render(world.scene, cam);
    const { main, glow, bloom } = this, k = Math.max(0.5, main.width / glow.width / 4);
    this.bright.uniforms.t.value = main.texture; this.bright.uniforms.px.value.set(k / main.width, k / main.height); this.pass(this.bright, glow);
    const L = this.last.uniforms; if (hidden || L.uRush.value > 0.01) { const u = this.rushM.uniforms; u.t.value = main.texture; u.uVan.value.copy(L.uVan.value); u.uRush.value = L.uRush.value; this.pass(this.rushM, this.rushT); }
    if (hidden || L.uFlare.value > 0.01) { this.shaft.uniforms.t.value = glow.texture; this.shaft.uniforms.c.value.copy(L.uSunS.value); this.pass(this.shaft, this.rayT); }
    this.spread.uniforms.t.value = glow.texture; this.pass(this.spread, bloom);
    L.t.value = main.texture; L.b.value = bloom.texture; L.r2.value = this.rushT.texture; L.sh.value = this.rayT.texture; this.pass(this.last, hidden ? this.m2 : to); this.frame.calls = r.info.render.calls; this.frame.tris = r.info.render.triangles;
  }
  /** An empty target for a picture as it is on the screen. */
  copy() { return new THREE.WebGLRenderTarget(this.main.width, this.main.height, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); }
  /** Puts a kept picture on the screen. */
  show(target) { this.same.uniforms.t.value = target.texture; this.pass(this.same, null); }
  dispose() { this.free(); for (const m of this.made) m.dispose(); this.quad.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
