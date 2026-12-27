// Pictures made once when the game starts or a road loads: noise, windows, neon signs, and the two pictures of the street's own light.
import * as THREE from 'three';
import { TAU, clamp, sstep, rng, glf } from './util.js';
import { FULL_VS, WALLS } from './shaders.js';
import { THIN } from './picture.js';

const HASH = /* glsl */`vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p, float n) { p *= n; vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h2(mod(i, n)).x, h2(mod(i + vec2(1, 0), n)).x, f.x), mix(h2(mod(i + vec2(0, 1), n)).x, h2(mod(i + 1., n)).x, f.x), f.y); }
float fb(vec2 p, float n) { float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * vn(p, n); a *= .52; n *= 2.; } return s; }
float cell(vec2 p, float n) { p *= n; vec2 i = floor(p), f = p - i; float a = 9.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) { vec2 g = vec2(x, y), q = g + h2(mod(i + g, n)) - f; a = min(a, dot(q, q)); } return sqrt(a); }
`;

/** Runs a fragment shader into a picture. painter: { pass(material, target) } of the last-pass quad. The picture's paint(w, h) makes it anew in another size. */
function once(painter, keep, w, h, fs, opt = {}) {
  const rt = keep(new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4, ...opt }));
  const paint = rt.texture.paint = (a, b) => { rt.setSize(a, b); const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL_VS, fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o;\n' + HASH + fs, depthTest: false }); painter.pass(m, rt); m.dispose(); }; paint(w, h); return rt.texture;
}

/** r clouds of noise, g cells, ba slope of a fine grain. */
export const noisePicture = (painter, keep) => once(painter, keep, 512, 512, 'float H(vec2 p) { return .55 * vn(p, 40.) + .5 * vn(p + .3, 83.) + .35 * vn(p, 161.) + .4 * vn(p, 9.); } void main() { float e = 1. / 512., h = H(vUv); o = vec4(clamp((fb(vUv, 5.) - .5) * 1.5 + .5, 0., 1.), 1. - cell(vUv, 34.), .5 + (H(vUv + vec2(e, 0.)) - h) * 1.6, .5 + (H(vUv + vec2(0., e)) - h) * 1.6); }');

/** Four window patterns: offices, ribbons, tall fins, flats. r light, g cold or warm, b how much wall, a glass. size: 1024 is 5 MB for each of them, 512 a quarter of it. */
export const facadePictures = (painter, keep, size) => [0, 1, 2, 3].map((k) => once(painter, keep, size, size, /* glsl */`
vec4 at(vec2 uv) {
  vec2 q = uv * 32., id = floor(q), f = q - id; float fl = h2(vec2(id.y, ${k}.3)).x, a = h2(id + ${k * 17}.).x, b = h2(id + 41. + ${k * 7}.).y, c = h2(id * 1.7 + 9.).x; vec2 lo = ${['vec2(.14, .24), hi = vec2(.86, .86)', 'vec2(-.1, .34), hi = vec2(1.1, .82)', 'vec2(.24, .06), hi = vec2(.76, .97)', 'vec2(.20, .26), hi = vec2(.80, .80)'][k]};
  vec2 s = smoothstep(lo - .03, lo + .03, f) * smoothstep(hi + .03, hi - .03, f); float win = s.x * s.y, on = step(${['.70', '.66', '.72', '.62'][k]} - .34 * step(.80, fl) + .25 * step(fl, .30), a), v = (f.y - lo.y) / (hi.y - lo.y), u = (f.x - lo.x) / (hi.x - lo.x);
  float room = .45 + .55 * smoothstep(.2, .95, v); room *= mix(1., .35, step(c, .30) * step(.55, v)); room *= 1. - .55 * step(v, .22 + .25 * h2(id + floor(u * 5.)).x) * step(.4, b);
  ${k === 1 ? 'win *= mix(.35, 1., step(.05, fract(f.x * 2.)));' : k === 3 ? 'float rail = step(f.y, .24) * step(.08, f.x) * step(f.x, .92); win *= step(.04, abs(f.x - .5));' : ''}
  float wall = .55 + .35 * vn(uv, 64.) + ${k === 2 ? '.5 * smoothstep(.12, .02, f.x)' : k === 3 ? '.5 * rail' : '.3 * smoothstep(.1, .0, f.y)'}; return vec4(on * win * room * (.35 + .9 * b * b), step(.52, b) * .8 + .1, mix(wall, .1, win), win);
}
void main() { vec2 e = vec2(dFdx(vUv.x), dFdy(vUv.y)); o = e.x < 1. / 1000. ? at(vUv) : (at(vUv + e * vec2(-.25)) + at(vUv + e * vec2(.25, -.25)) + at(vUv + e * vec2(-.25, .25)) + at(vUv + e * .25)) / 4.; }`));          // the small one is the large one halved, so that thin bars between the panes do not get lost

/* The sign sheet: invented marks and plain shapes, drawn once. 16 tall signs (128 x 512), 8 wide ones (512 x 128), 8 square ones (256 x 256).
   Red = tube light, green = second colour, blue = lit panel. No mark is a letter of any script. */
function signSheet(k = 1) {
  const c = document.createElement('canvas'); c.width = 2048 * k; c.height = 1024 * k; const g = c.getContext('2d'), r = rng(77); g.scale(k, k); g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1024); g.lineCap = g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
  const tube = (path, w, col = '#f00', soft = 1) => { for (const [k, a] of [[5.5, 0.10 * soft], [2.8, 0.18 * soft], [1, 1]]) { g.globalAlpha = a; g.lineWidth = w * k; g.strokeStyle = col; g.beginPath(); path(); g.stroke(); } g.globalAlpha = 1; };
  // a mark: rings, arcs, corners and dots, made so that none of them is a letter of any script
  const glyph = (x, y, s, w, col) => { const k = Math.floor(r() * 9), mv = (u, v) => g.moveTo(x + u * s, y + v * s), ln = (u, v) => g.lineTo(x + u * s, y + v * s), arc = (u, v, q, a, b) => { g.moveTo(x + u * s + Math.cos(a) * q * s, y + v * s + Math.sin(a) * q * s); g.arc(x + u * s, y + v * s, q * s, a, b); }, dot = (u, v) => arc(u, v, 0.045, 0, TAU);
    tube(() => {
      if (k === 0) { arc(0, 0, 0.34, 0, TAU); dot(0, 0); } else if (k === 1) { arc(0, 0.12, 0.38, Math.PI * 1.12, Math.PI * 1.88); arc(0, 0.12, 0.20, Math.PI * 1.12, Math.PI * 1.88); dot(0, 0.24); } else if (k === 2) { mv(0, -0.40); ln(0.34, 0); ln(0, 0.40); ln(-0.34, 0); ln(0, -0.40); dot(0, 0); }
      else if (k === 3) { mv(-0.36, 0.02); ln(0, -0.32); ln(0.36, 0.02); dot(0, 0.10); dot(0, 0.34); } else if (k === 4) { mv(-0.38, -0.26); ln(0.08, -0.26); mv(-0.20, 0); ln(0.26, 0); mv(-0.06, 0.26); ln(0.38, 0.26); dot(0.32, -0.26); dot(-0.32, 0.26); } else if (k === 5) { arc(0, -0.08, 0.36, 0.35, Math.PI - 0.35); dot(0, -0.10); dot(0, -0.36); }
      else if (k === 6) { mv(-0.36, -0.06); ln(-0.36, -0.36); ln(-0.06, -0.36); mv(0.36, 0.06); ln(0.36, 0.36); ln(0.06, 0.36); dot(0, 0); } else if (k === 7) { mv(0.05, 0); for (let i = 1; i < 26; i++) { const a = i * 0.42, q = 0.05 + i * 0.0135; ln(Math.cos(a) * q, Math.sin(a) * q); } } else { arc(-0.13, 0, 0.25, 0.4, TAU - 0.4); dot(0.34, -0.20); dot(0.34, 0.20); dot(0.34, 0); }
    }, w, col); };
  const shapes = {
    moon: (x, y, s) => { g.moveTo(x + 0.18 * s, y - 0.40 * s); g.arc(x, y, 0.44 * s, -1.15, 1.15, true); g.arc(x + 0.17 * s, y, 0.40 * s, 1.35, -1.35, true); g.closePath(); }, drop: (x, y, s) => { g.moveTo(x, y - 0.45 * s); g.bezierCurveTo(x + 0.1 * s, y - 0.2 * s, x + 0.34 * s, y, x + 0.30 * s, y + 0.18 * s); g.arc(x, y + 0.16 * s, 0.30 * s, 0.05, Math.PI - 0.05); g.bezierCurveTo(x - 0.34 * s, y, x - 0.1 * s, y - 0.2 * s, x, y - 0.45 * s); },
    fish: (x, y, s) => { g.moveTo(x - 0.44 * s, y); g.quadraticCurveTo(x - 0.05 * s, y - 0.36 * s, x + 0.24 * s, y); g.lineTo(x + 0.44 * s, y - 0.2 * s); g.lineTo(x + 0.44 * s, y + 0.2 * s); g.lineTo(x + 0.24 * s, y); g.quadraticCurveTo(x - 0.05 * s, y + 0.36 * s, x - 0.44 * s, y); g.moveTo(x - 0.2 * s, y - 0.06 * s); g.lineTo(x - 0.19 * s, y - 0.06 * s); },
    wave: (x, y, s) => { for (const v of [-0.22, 0, 0.22]) { g.moveTo(x - 0.44 * s, y + v * s); for (let i = 0; i < 2; i++) { g.quadraticCurveTo(x + (-0.33 + i * 0.44) * s, y + (v - 0.18) * s, x + (-0.22 + i * 0.44) * s, y + v * s); g.quadraticCurveTo(x + (-0.11 + i * 0.44) * s, y + (v + 0.18) * s, x + (i * 0.44) * s, y + v * s); } } }, star: (x, y, s) => { for (let i = 0; i <= 8; i++) { const a = i * TAU / 8 - Math.PI / 2, q = i % 2 ? 0.16 : 0.45; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q * s, y + Math.sin(a) * q * s); } g.closePath(); },
    ring: (x, y, s) => { g.moveTo(x + 0.42 * s, y); g.arc(x, y, 0.42 * s, 0, TAU); g.moveTo(x + 0.22 * s, y); g.arc(x, y, 0.22 * s, 0, TAU); }, leaf: (x, y, s) => { g.moveTo(x, y + 0.45 * s); g.quadraticCurveTo(x - 0.46 * s, y, x, y - 0.45 * s); g.quadraticCurveTo(x + 0.46 * s, y, x, y + 0.45 * s); g.moveTo(x, y + 0.45 * s); g.lineTo(x, y - 0.12 * s); }, peak: (x, y, s) => { g.moveTo(x - 0.45 * s, y + 0.3 * s); g.lineTo(x - 0.12 * s, y - 0.3 * s); g.lineTo(x + 0.08 * s, y + 0.06 * s); g.lineTo(x + 0.2 * s, y - 0.12 * s); g.lineTo(x + 0.45 * s, y + 0.3 * s); g.closePath(); },
  }, names = Object.keys(shapes), panel = (x, y, w, h, a) => { g.globalAlpha = a; g.fillStyle = '#00f'; g.fillRect(x, y, w, h); g.globalAlpha = 1; }, frame = (x, y, w, h, q, lw, col) => tube(() => g.roundRect(x, y, w, h, q), lw, col);
  const clipTo = (x, y, w, h, f) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); f(); g.restore(); };
  for (let i = 0; i < 16; i++) clipTo(i * 128, 0, 128, 512, () => {
    const x = i * 128 + 64, st = i % 4; if (st === 0) { panel(i * 128 + 10, 10, 108, 492, 0.9); frame(i * 128 + 12, 12, 104, 488, 18, 5, '#0f0'); for (let k = 0; k < 4; k++) glyph(x, 84 + k * 114, 78, 9, '#f00'); } else if (st === 1) { panel(i * 128 + 8, 8, 112, 496, 0.35); tube(() => shapes[names[(i * 3) % 8]](x, 74, 92), 8, '#0f0'); for (let k = 0; k < 4; k++) glyph(x, 186 + k * 92, 66, 9, '#f00'); }
    else if (st === 2) { panel(i * 128 + 14, 14, 100, 484, 1); for (let k = 0; k < 3; k++) { glyph(x, 100 + k * 156, 88, 13, '#f00'); if (k < 2) tube(() => { g.moveTo(x - 30, 178 + k * 156); g.lineTo(x + 30, 178 + k * 156); }, 4, '#0f0'); } } else { frame(i * 128 + 14, 14, 100, 484, 46, 7, '#f00'); frame(i * 128 + 27, 27, 74, 458, 34, 3, '#0f0'); for (let k = 0; k < 4; k++) glyph(x, 100 + k * 104, 52, 8, k % 2 ? '#0f0' : '#f00'); }
  });
  for (let i = 0; i < 8; i++) { const X = (i & 1) * 512, Y = 512 + (i >> 1) * 128; clipTo(X, Y, 512, 128, () => { panel(X + 8, Y + 8, 496, 112, i % 3 === 0 ? 1 : 0.4); if (i % 2) frame(X + 12, Y + 12, 488, 104, 20, 5, '#0f0'); tube(() => shapes[names[i]](X + 72, Y + 64, 80), 8, i % 2 ? '#f00' : '#0f0'); for (let k = 0; k < 4; k++) glyph(X + 176 + k * 88, Y + 64, 68, 9, '#f00'); }); }
  for (let i = 0; i < 8; i++) { const X = 1024 + (i & 3) * 256, Y = 512 + (i >> 2) * 256; clipTo(X, Y, 256, 256, () => { panel(X + 6, Y + 6, 244, 244, 0.45); if (i < 3) { for (let k = 0; k < 3; k++) tube(() => { g.moveTo(X + 60 + k * 52, Y + 60); g.lineTo(X + 104 + k * 52, Y + 128); g.lineTo(X + 60 + k * 52, Y + 196); }, 13, k === 2 ? '#f00' : '#0f0', 0.7); } else { frame(X + 18, Y + 18, 220, 220, 110, 7, '#0f0'); tube(() => shapes[names[i]](X + 128, Y + 128, 142), 12, '#f00'); } }); }
  return c;
}
/** small: half the size, for phones: 8 MB less, and a sign is never wider than half their screen. */
export function signPicture(keep, small = false) { const t = keep(new THREE.CanvasTexture(signSheet(small ? 0.5 : 1))); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.onUpdate = () => { const c = t.image; t.onUpdate = null; t.image = null; c.width = c.height = 0; }; return t; }          // the graphics chip has it now: the drawing itself would be 8 MB for nothing

/** Light that reaches the road, as a long narrow picture: along the course by 36 m across. at(s, lat, out) reads it back for spray and rain. */
export function groundPicture(course, lights) {
  const W = 3400, H = 18, S0 = course.S0, F = new Float32Array(W * H * 3), px = course.length / W, py = 36 / H;
  for (const L of lights) {
    const lat = clamp(L.lat, -15.5, 15.5), hh = Math.max(L.h, 0.8), reach = 10 + hh * 2.2 + L.len * 0.6, k = L.k * 0.50, i0 = Math.max(0, Math.floor((L.s - reach - S0) / px)), i1 = Math.min(W - 1, Math.ceil((L.s + reach - S0) / px)), over = L.row === 2;
    for (let i = i0; i <= i1; i++) {
      const ds = Math.max(0, Math.abs(S0 + (i + 0.5) * px - L.s) - L.len * 0.4);
      for (let j = 0; j < H; j++) { const dl = (j + 0.5) * py - 18 - lat, d2 = ds * ds + dl * dl + hh * hh, e = k * (over ? hh : 0.35 * hh + 0.3 * Math.abs(dl) + 0.4) / (d2 * Math.sqrt(d2) * 0.055 + 9) * sstep(reach, reach * 0.55, ds), q = (j * W + i) * 3; F[q] += L.col.x * e; F[q + 1] += L.col.y * e; F[q + 2] += L.col.z * e; }
    }
  }
  const D = new Uint16Array(W * H * 4), h = THREE.DataUtils.toHalfFloat, one = h(1); for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) { const v = F[i * 3 + k]; D[i * 4 + k] = v === 0 ? 0 : h(Math.min(v, 40)); } D[i * 4 + 3] = one; }
  const tex = new THREE.DataTexture(D, W, H, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { tex, at: (s, lat, out) => { const i = clamp(((s - S0) / px) | 0, 0, W - 1), j = clamp(((lat + 18) / py) | 0, 0, H - 1), q = (j * W + i) * 3; out[0] = F[q]; out[1] = F[q + 1]; out[2] = F[q + 2]; return out; } };
}

/** What a mirror beside the road sees: strips for the left wall, the right wall and above, with every light as a soft rectangle where it stands. windows: [from, to] of streets with lit storeys. tunnel: [from, to]. */
export function wallPicture(painter, course, lights, { windows, tunnel }) {
  const { segs, w, row, high, wide } = WALLS, H = segs * 3 * row, span = course.length / segs, S0 = course.S0, rt = new THREE.WebGLRenderTarget(w, H, { type: THREE.HalfFloatType, ...THIN, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const n = lights.length * 2, quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(), A = new Float32Array(n * 4), C = new Float32Array(n * 4); let i = 0; g.index = quad.index; g.setAttribute('position', quad.attributes.position);
  for (const L of lights) {
    const q = (L.s - S0) / span, seg = Math.floor(q), v = L.row === 2 ? L.lat / (2 * wide) + 0.5 : L.h / high; if (v > 1.1) continue; const tall = L.row === 2 ? Math.max(L.tall, 0.8) / (2 * wide) : Math.max(L.tall, 0.5) / high;
    for (const sg of [seg, seg + (q - seg > 0.5 ? 1 : -1)]) { if (sg < 0 || sg >= segs) continue; A.set([q - sg, (sg * 3 + L.row + clamp(v, 0.03, 0.97)) / (segs * 3), Math.max(L.len, 0.5) / span, Math.min(tall, 0.9) / (segs * 3)], i * 4); C.set([L.col.x * L.k * 0.8, L.col.y * L.k * 0.8, L.col.z * L.k * 0.8, sg * 3 + L.row], i * 4); i++; }
  }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4)); g.instanceCount = i;
  const base = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL_VS, depthTest: false, fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o;\n' + HASH + /* glsl */`void main() {
    float line = vUv.y * ${glf(segs * 3)}, part = mod(floor(line), 3.), v = fract(line), s = (floor(line / 3.) + vUv.x) * ${glf(span)} + ${glf(S0)}; vec3 c = vec3(0.);
    if (part < 1.5 && s > ${glf(windows[0])} && s < ${glf(windows[1])}) { vec2 id = vec2(floor(s / 2.4), floor(v * 8.) + part * 9.); float a = h2(id).x, b = h2(id + 5.).y; if (v > .30) c = (b > .4 ? vec3(1.4, .72, .3) : vec3(.35, .8, 1.3)) * step(.70, a) * .20; }       // lit storeys above the shops
    if (s > ${glf(tunnel[0])} && s < ${glf(tunnel[1])}) c = vec3(.10, .045, .015); o = vec4(c, 1.); }` });
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `in vec4 iA, iC; out vec2 vQ; out vec3 vC; flat out vec2 vB; void main() { vQ = position.xy * 1.35; vC = iC.rgb; vB = vec2(iC.a, iC.a + 1.) * ${glf(row)}; vec2 p = iA.xy + position.xy * 1.35 * .5 * (iA.zw + vec2(${glf(1.2 / w)}, ${glf(1.5 / H)})); gl_Position = vec4(p * 2. - 1., 0., 1.); }`,
    fragmentShader: 'precision highp float; in vec2 vQ; in vec3 vC; flat in vec2 vB; out vec4 o; void main() { if (gl_FragCoord.y < vB.x || gl_FragCoord.y > vB.y) discard; vec2 q = abs(vQ); o = vec4(vC * smoothstep(1.35, .85, q.x) * smoothstep(1.35, .75, q.y), 1.); }' });
  painter.pass(base, rt); const sc = new THREE.Scene(), o = new THREE.Mesh(g, m); o.frustumCulled = false; sc.add(o); painter.draw(sc, rt); quad.dispose(); g.dispose(); m.dispose(); base.dispose(); return rt;
}
