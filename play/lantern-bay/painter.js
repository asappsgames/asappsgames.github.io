// How a frame is painted, in this order:
//   1. light map    the bay seen from above, small: beams and lamps as soft light. Water, fog and rocks read it.
//   2. ripple map   same view: rings on the water, stored as slopes.
//   3. reflection   the whole bay again from under the water.
//   4. main view    to a high-range buffer, then bloom, colour grade and dither to the canvas.
// The painter lives as long as the game; bays come and go (place.js).
import { clamp, ease, lerp, random } from './tools.js';

/** What each picture quality step buys. reflect: size of the reflection. FINE, RICH: detail of stone, wood and turf. thin: grass and needles (2: in the reflection too). low: islets with fewer facets. dim: coarse land in the reflection. lazy: while the camera rests, the reflection is drawn only every other frame; 'rest': only while everything one plays with rests too (bay.rest, game.js). */
export const TIERS = {
  low: { reflect: 0.34, samples: 2, FINE: false, RICH: false, thin: 0, low: true, dim: true, lazy: true, moon: 1024, bloom: 4, motes: 0.5 },
  medium: { reflect: 0.5, samples: 4, FINE: true, RICH: false, thin: 1, low: true, dim: true, lazy: 'rest', moon: 1024, bloom: 5, motes: 1 },
  high: { reflect: 1, samples: 4, FINE: true, RICH: true, thin: 2, low: false, dim: false, moon: 2048, bloom: 6, motes: 1.6 },
};
export const ADD = (THREE) => ({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });

export function makePainter({ THREE, canvas, quality }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.autoClear = false; renderer.info.autoReset = false; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const HALF = THREE.HalfFloatType, V3 = THREE.Vector3, own = [];
  // Colour without alpha fits into 32 bits per pixel instead of 64: half the memory and less to move. Not every phone can draw into it, so ask.
  const SMALL = (() => { const gl = renderer.getContext(); if (!gl.getExtension('EXT_color_buffer_float')) return {}; const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R11F_G11F_B10F, 4, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); gl.deleteFramebuffer(f); gl.deleteTexture(t); return ok ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : {}; })();
  const U = {
    uTime: { value: 0 }, uHaze: { value: new V3() }, uMid: { value: new V3() }, uTop: { value: new V3() }, uWake: { value: 0 }, uClip: { value: -9 }, uWin: { value: 0 }, uWoke: { value: new THREE.Vector4(0, 0, -99, 0) }, uMoonAt: { value: new V3() }, uMoonDir: { value: new V3() }, uHeart: { value: new V3() }, uMap: { value: new THREE.Vector4(0, 0, 1, 1) },
    uLight: { value: null }, uRipple: { value: null }, uShore: { value: null }, uNoise: { value: null }, uReflect: { value: null }, uScreen: { value: new THREE.Vector2(1, 1) }, uStars: { value: 1 }, uWind: { value: 0 }, uTide: { value: 0 }, uStorm: { value: 0 }, uDark: { value: 0 }, uDawn: { value: 0 }, uSunAt: { value: new V3(0, 0.02, -1) }, uMoonSize: { value: 0.037 }, uLift: { value: 0 }, uBolt: { value: new V3(0, -1, 0) },
    uLamps: { value: 0 }, uLampPos: { value: [0, 1, 2, 3].map(() => new V3(0, -50, 0)) }, uLampCol: { value: [0, 1, 2, 3].map(() => new V3()) }, uSeen: { value: null }, uSeenMoon: { value: null }, uBend: { value: new V3() }, uGhost: { value: 0 }, uMoonMap: { value: null }, uMoonMat: { value: new THREE.Matrix4() },
  };
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: HALF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  const keep = (x) => { own.push(x); return x; };
  const quad = keep(new THREE.PlaneGeometry(2, 2)), flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const lightRT = keep(rt(320, 320)), rippleRT = keep(rt(640, 640, { format: THREE.RGFormat })); U.uLight.value = lightRT.texture; U.uRipple.value = rippleRT.texture;

  // Tiling noise, four different channels.
  U.uNoise.value = keep((() => {
    const N = 256, d = new Uint8Array(N * N * 4), r = random(5);
    for (let ch = 0; ch < 4; ch++) {
      const f = new Float32Array(N * N); let sum = 0;
      for (let o = 0, cell = 64, amp = 1; o < 5; o++, cell >>= 1, amp *= 0.55) {
        const m = N / cell, g = Float32Array.from({ length: m * m }, r); sum += amp;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const u = x / cell, v = y / cell, i = u | 0, j = v | 0, a = ease(u - i), b = ease(v - j), i1 = (i + 1) % m, j1 = ((j + 1) % m) * m, j0 = j * m;
          f[y * N + x] += amp * lerp(lerp(g[j0 + i], g[j0 + i1], a), lerp(g[j1 + i], g[j1 + i1], a), b);
        }
      }
      for (let i = 0; i < N * N; i++) d[i * 4 + ch] = clamp((f[i] / sum - 0.5) * 1.7 + 0.5) * 255;
    }
    const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  })());

  // ── the finish ──
  const SCREEN = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
  const post = new THREE.Scene(), full = new THREE.Mesh(quad, null); full.frustumCulled = false; post.add(full);
  const screen = (frag, uniforms) => keep(new THREE.ShaderMaterial({ uniforms, vertexShader: SCREEN, fragmentShader: 'precision highp float; varying vec2 vUv;' + frag, depthTest: false, depthWrite: false }));
  const V2 = () => ({ value: new THREE.Vector2() });
  const down = screen(`uniform sampler2D uTex; uniform vec2 uPx; uniform float uCut; void main() { vec3 c = texture2D(uTex, vUv).rgb * .25; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.); c += texture2D(uTex, vUv + o * uPx).rgb * .125; c += texture2D(uTex, vUv + o.yx * vec2(uPx.x, 0.) * step(0., o.x * o.y) * 1.6 + vec2(0., uPx.y) * o * step(o.x * o.y, 0.) * 1.6).rgb * .0625; }
    c = clamp(c, 0., 14.); if (uCut > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uCut * .55, uCut * 1.9, l); } gl_FragColor = vec4(c, 1.); }`, { uTex: { value: null }, uPx: V2(), uCut: { value: 0 } });
  const up = screen(`uniform sampler2D uTex, uAdd; uniform vec2 uPx; void main() { vec3 c = vec3(0.); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(uTex, vUv + vec2(x, y) * uPx).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); gl_FragColor = vec4(texture2D(uAdd, vUv).rgb + c / 16. * 1.15, 1.); }`, { uTex: { value: null }, uAdd: { value: null }, uPx: V2() });
  const grade = screen(`uniform sampler2D uTex, uBloom; uniform float uTime, uWake, uFlash, uGlow; uniform vec2 uScreen; uniform vec4 uFocus; uniform float uVeil; uniform vec3 uMist[3]; uniform vec2 uFold; uniform sampler2D uNoise;
    // the mist of light between two bays (voyage.js): clouds that drift upwards, or folds like a northern light, with a bright heart
    vec4 veil(vec2 uv) { float t = uFold.y; vec2 p = vec2((uv.x - .5) * uScreen.x / uScreen.y, uv.y); float n = texture2D(uNoise, p * .34 + vec2(t * .015, -t * .05)).r, m = texture2D(uNoise, p * .8 + vec2(n * .22 - t * .02, -t * .10)).g; vec2 h = p - vec2(0., .46); float heart = exp(-dot(h, h) * 4.5);
      float fold = texture2D(uNoise, vec2(p.x * .75 + n * .16 + t * .012, .2 + t * .008 + p.y * .04)).b, v = mix(m, mix(m, smoothstep(.25, .8, fold) * (1.15 - .7 * uv.y), .75), uFold.x); vec3 c = mix(uMist[0], uMist[1], smoothstep(.18, .74, v + heart * .22 - .10 * uv.y)); c = mix(c, uMist[2], smoothstep(.62, 1.25, v * .62 + heart * .78));
      vec2 g = p * 26. + vec2(0., -t * 1.4), id = floor(g), q = fract(g) - .5; float r = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453), tw = max(0., sin(t * (1.5 + 3. * r) + r * 40.)); c += uMist[2] * step(.90, r) * tw * tw * smoothstep(.16, .0, length(q - .3 * vec2(sin(r * 60.), cos(r * 90.)))) * .8; float k = uVeil * 1.7 - .7 * (1. - clamp(v * .8 + heart * .5, 0., 1.)); return vec4(c, uVeil >= 1. ? 1. : smoothstep(0., .8, k)); }
    vec3 film(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main() { vec3 c = texture2D(uTex, vUv).rgb + texture2D(uBloom, vUv).rgb * uGlow; vec2 q = vUv - .5; c *= 1.24 + .10 * uWake + uFlash * .10;
      c *= 1. - dot(q, q) * .62; if (uFocus.w > 0.) c *= 1. - uFocus.w * smoothstep(uFocus.z, uFocus.z * 2.4, length((vUv - uFocus.xy) * vec2(uScreen.x / uScreen.y, 1.))); float l = dot(c, vec3(.22, .68, .10)); c = max(mix(vec3(l), c, 1.12), 0.); c *= .92; float mx = max(c.r, max(c.g, max(c.b, 1e-4))), fm = film(vec3(mx)).r; vec3 hold = mix(c / mx * fm, vec3(fm, fm * .97, fm * .86), smoothstep(1.2, 9., mx) * .85); c = mix(film(c), hold, .62);
      c = mix(c, c * c * (3. - 2. * c), .22); c += vec3(.010, .008, .026) * clamp(1. - l, 0., 1.); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); if (uVeil > 0.) { vec4 f = veil(vUv); c = mix(c, f.rgb, f.a); }
      float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) + fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 37., vec2(39.346, 11.135))) * 24634.6345) - 1.; gl_FragColor = vec4(c + n / 255., 1.); }`,
    { uTex: { value: null }, uBloom: { value: null }, uTime: U.uTime, uWake: U.uWake, uFlash: { value: 0 }, uGlow: { value: 0.075 }, uScreen: U.uScreen, uFocus: { value: new THREE.Vector4(0.5, 0.5, 1, 0) }, uVeil: { value: 0 }, uMist: { value: [new V3(), new V3(), new V3()] }, uFold: { value: new THREE.Vector2() }, uNoise: U.uNoise });
  function pass(m, to) { full.material = m; renderer.setRenderTarget(to); renderer.render(post, flatCam); }

  let picture = null, hdr, mirrorRT, pyramid = [], W = 1, H = 1, D = 1, tier = TIERS[quality];
  const under = new THREE.PerspectiveCamera(), flip = new THREE.Matrix4().makeScale(1, -1, 1), mirror = new THREE.Matrix4(); under.matrixAutoUpdate = false; const seen = new Float32Array(16); let odd = false;          // seen: where the camera stood for the last reflection
  const sized = () => [hdr, mirrorRT, ...pyramid.flatMap((p) => [p.a, p.b])].filter(Boolean);

  function resize(w, h, d) {
    W = w; H = h; D = d; renderer.setPixelRatio(d); renderer.setSize(w, h, false); const pw = Math.max(2, Math.round(w * d)), ph = Math.max(2, Math.round(h * d));
    sized().forEach((t) => t.dispose());
    seen.fill(0); hdr = rt(pw, ph, { ...SMALL, samples: tier.samples, depthBuffer: true }); mirrorRT = rt(pw * tier.reflect, ph * tier.reflect, { ...SMALL, depthBuffer: true });
    pyramid = []; let sum = 0; for (let i = 1; i <= tier.bloom; i++) { pyramid.push({ a: rt(pw >> i, ph >> i, SMALL), b: rt(pw >> i, ph >> i, SMALL) }); sum += 1.15 ** (i - 1); }
    grade.uniforms.uGlow.value = 0.505 / sum; U.uReflect.value = mirrorRT.texture; U.uScreen.value.set(pw, ph);
  }

  /** Which twin of every piece of land is drawn. */
  function choose(lists, thin, low, dim) { for (const { mesh, kind, only, hasLow, hasDim, far } of lists) { const d = dim && hasDim, l = !d && hasLow && (low || only); mesh.visible = kind === 'fine' ? thin && !(far && low) : kind === 'dim' ? d : kind === 'low' ? l : !d && !l; } }
  /** bay: { scene, flat, rings, cam, water, mist, lists: land by kind (place.js), ringCount, dry: what phones do not see again in the water, rest: nothing turns, no beam changes }. fresh: with a new reflection in any case, for pictures that are kept */
  function render(bay, fresh = false) {
    renderer.info.reset(); renderer.setClearColor(0, 0); const { cam } = bay;
    renderer.setRenderTarget(lightRT); renderer.clear(); renderer.render(bay.flat, flatCam);
    renderer.setRenderTarget(rippleRT); renderer.clear(); if (bay.ringCount()) renderer.render(bay.rings, flatCam);
    // the bay from under the water, where there is water
    const view = cam.matrixWorld.elements; let moved = 0; for (let i = 0; i < 16; i++) moved += Math.abs(view[i] - seen[i]); odd = !odd && !fresh && !!tier.lazy && (tier.lazy === true || !!bay.rest) && moved < 0.004;
    if (bay.reflect && !odd) { seen.set(view); under.projectionMatrix.copy(cam.projectionMatrix); under.projectionMatrixInverse.copy(cam.projectionMatrixInverse); under.matrix.copy(mirror.makeScale(1, -1, 1).setPosition(0, 2 * U.uTide.value, 0)).multiply(cam.matrixWorld).multiply(flip); under.updateMatrixWorld(true);
    const dry = tier.low ? bay.dry.filter((o) => o.visible) : []; bay.water.visible = bay.mist.visible = false; for (const o of dry) o.visible = false; choose(bay.lists, tier.thin > 1, tier.low, tier.dim); U.uClip.value = U.uTide.value - 0.02; U.uStars.value = 0.16;
    renderer.setRenderTarget(mirrorRT); renderer.clear(); renderer.render(bay.scene, under); for (const o of dry) o.visible = true; }
    bay.water.visible = bay.mist.visible = true; choose(bay.lists, tier.thin > 0, tier.low, false); U.uClip.value = -9; U.uStars.value = 1;
    renderer.setRenderTarget(hdr); renderer.clear(); renderer.render(bay.scene, cam);
    let from = hdr; pyramid.forEach((p, i) => { down.uniforms.uTex.value = from.texture; down.uniforms.uPx.value.set(1 / from.width, 1 / from.height); down.uniforms.uCut.value = i ? 0 : 0.75; pass(down, p.a); from = p.a; });
    for (let i = pyramid.length - 2; i >= 0; i--) { const lo = i === pyramid.length - 2 ? pyramid[i + 1].a : pyramid[i + 1].b; up.uniforms.uTex.value = lo.texture; up.uniforms.uAdd.value = pyramid[i].a.texture; up.uniforms.uPx.value.set(1 / lo.width, 1 / lo.height); pass(up, pyramid[i].b); }
    grade.uniforms.uTex.value = hdr.texture; grade.uniforms.uBloom.value = pyramid[0].b.texture; pass(grade, null);
  }

  /** Megabytes in textures and buffers, counted from what we made ourselves. */
  function megabytes(geometries) {
    const texel = (t) => (t.texture.type === HALF ? (t.texture.format === THREE.RGFormat ? 4 : 8) : 4); let b = 256 * 256 * 4 * 1.33 + W * H * D * D * 4 * 2;
    for (const t of [...sized(), lightRT, rippleRT]) b += t.width * t.height * (texel(t) * (1 + (t.samples || 0)) + (t.depthBuffer ? 4 * Math.max(1, t.samples || 0) : 0));
    for (const g of geometries) { for (const k in g.attributes) b += g.attributes[k].array.byteLength; b += g.index?.array.byteLength || 0; } return b / 1048576;
  }
  return {
    THREE, renderer, U, quad, flatCam, rt, pass, screen, render, resize, megabytes, get tier() { return tier; }, setFlash: (v) => { grade.uniforms.uFlash.value = v; },
    /** Darkens everything but a round place on the screen: x, y, r in CSS pixels, k 0..1 how much. */
    setFocus: (x, y, r, k) => { grade.uniforms.uFocus.value.set(x / W, 1 - y / H, r / H, k < 0.004 ? 0 : k); },
    /** The mist of light between two bays. k: 0 none, 1 nothing else is seen. mist: three colours; curtain: how much it hangs in folds; t: its own time. */
    setVeil(k, mist, curtain, t) { const u = grade.uniforms; u.uVeil.value = k; if (!mist) return; u.uMist.value.forEach((v, i) => v.set(...mist[i])); u.uFold.value.set(curtain, t); },
    /** A finished picture (a texture) instead of a bay, filling the free part of the canvas: left, top, width, height from 0 to 1. */
    drawPicture(texture, [x, y, w, h]) {
      picture ||= screen('uniform sampler2D uTex; uniform vec4 uPart; void main() { gl_FragColor = vec4(texture2D(uTex, clamp((vUv - uPart.xy) / uPart.zw, 0., 1.)).rgb, 1.); }', { uTex: { value: null }, uPart: { value: new THREE.Vector4() } }); const { width, height } = texture.image, have = w * W / (h * H), is = width / height, [pw, ph] = have > is ? [w, w * W / is / H] : [h * H * is / W, h];
      picture.uniforms.uTex.value = texture; picture.uniforms.uPart.value.set(x + (w - pw) / 2, 1 - y - h + (h - ph) / 2, pw, ph); renderer.info.reset(); pass(picture, null);
    },
    /** Only the mist, while there is no bay. */
    drawVeil() { renderer.info.reset(); grade.uniforms.uTex.value = hdr.texture; grade.uniforms.uBloom.value = pyramid[0].b.texture; pass(grade, null); },
    setQuality(q) { tier = TIERS[q]; }, dispose() { sized().forEach((t) => t.dispose()); own.forEach((x) => x.dispose()); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
