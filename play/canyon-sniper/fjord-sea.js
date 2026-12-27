// The black water of the storm fjord: a heavy swell that the game can ask for its height at any place and any moment (ships, mines and the walker ride on the same waves the picture shows),
// drawn as a grid that always covers the screen, so that it is fine enough through the scope as well. Lamps, the lighthouse beam, foam, surf and lights under water are all in one shader.
import * as THREE from 'three';
import { NOISE, TAU, clamp, f1 } from './core.js';

export const SEA = 366;   // height of the calm water; the rifle lies 86 m above it
// way the wave runs (x, z), length, height of the crest over the middle, seconds from crest to crest, how pointed it is, start
export const SWELL = [
  [0.40, 0.92, 126, 4.0, 7.2, 2.4, 0.0], [-0.10, 0.99, 139, 3.4, 7.5, 2.2, 2.1], [-0.58, 0.81, 81, 1.9, 5.7, 1.9, 1.7], [0.78, 0.62, 43, 0.95, 4.1, 1.7, 4.1], [-0.30, 0.95, 26, 0.50, 3.1, 1.6, 0.6],
  [0.52, 0.85, 13.5, 0.24, 2.2, 1.5, 3.3]
].map(([x, z, L, A, T, k, p]) => {
  const l = Math.hypot(x, z);
  let mean = 0;
  for (let i = 0; i < 512; i++) mean += (0.5 + 0.5 * Math.sin((i + 0.5) / 512 * TAU)) ** k / 512;
  return { x: x / l * TAU / L, z: z / l * TAU / L, L, A, w: TAU / T, k, p, mean };
});
export const LAMPS = 14, WAKES = 10, RINGS = 2;

/** rings: waves that run out from where something fell: [x, z, radius, height] */
export function createSwell() {
  const rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 0, 0)), S = { t: 0, calm: 1, rings };
  /** height of the water over SEA, at the time t of the world (now, if left out) */
  S.at = (x, z, t = S.t) => {
    let h = 0;
    for (const w of SWELL) h += 2 * w.A * ((0.5 + 0.5 * Math.sin(w.x * x + w.z * z - w.w * t + w.p)) ** w.k - w.mean);
    h *= S.calm;
    for (const r of rings) if (r.w) {
      const d = Math.hypot(x - r.x, z - r.y), q = (d - r.z) / 26;
      h += r.w * Math.exp(-q * q) * Math.min(1, 160 / Math.max(d, 40));
    }
    return h;
  };
  /** how the water leans there: out.x, out.z = metres up per metre */
  S.lean = (x, z, out, e = 5) => {
    out.x = (S.at(x + e, z) - S.at(x - e, z)) / (2 * e);
    out.z = (S.at(x, z + e) - S.at(x, z - e)) / (2 * e);
    return out;
  };
  /** is there a wave between p and the eye? Only the nearest crests can be. T: seconds from now */
  S.hides = (p, eye, T = 0, lift = 0) => {
    const dx = eye.x - p.x, dy = eye.y - p.y, dz = eye.z - p.z, d = Math.hypot(dx, dy, dz);
    for (let s = 3; s < 110; s += 4) {
      const k = s / d;
      if (SEA + S.at(p.x + dx * k, p.z + dz * k, S.t + T) > p.y + lift + dy * k) return true;
    }
    return false;
  };
  return S;
}

/** GLSL twin of at(): vec3(height, slope x, slope z). fade: how much of each wave is left (small ones vanish far away) */
export const SWELL_GLSL = /* glsl */`
    uniform vec4 uRings[${RINGS}]; uniform float uCalm;
    vec3 wave(vec2 p, vec4 a, vec4 b, float fade) {   // a: direction * wave number, speed, start. b: height, sharpness, mean
      float f = dot(a.xy, p) - a.z * uTime + a.w, s = .5 + .5 * sin(f), q = pow(max(s, 1e-4), b.y);
      return vec3(2. * b.x * (q - b.z), a.xy * (b.x * b.y * q / max(s, 1e-4) * cos(f))) * fade;
    }
    vec3 swell(vec2 p, float cell) {
      vec3 h = vec3(0.);
${SWELL.map((w) => `      h += wave(p, vec4(${[w.x, w.z, w.w, w.p].map(f1).join(', ')}), vec4(${[w.A, w.k, w.mean, 0].map(f1).join(', ')}), 1. - smoothstep(.20, .55, cell / ${f1(w.L)}));`).join('\n')}
      h *= uCalm;
      for (int i = 0; i < ${RINGS}; i++) if (uRings[i].w != 0.) {
        vec2 d = p - uRings[i].xy; float l = length(d), q = (l - uRings[i].z) / 26., k = uRings[i].w * exp(-q * q) * min(1., 160. / max(l, 40.));
        h += vec3(k, d / max(l, 1.) * (-2. * q / 26. * k));
      }
      return h;
    }
  `;

/** own: scope of the place. storm: uniforms of the weather (see fjord-sky.js). shore: { tex, org, cell, size } distance to the rock */
export function createSea(core, own, swell, storm, shore, mirror) {
  const { U, tier } = core;
  const v4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const u = {
    uInvP: { value: new THREE.Matrix4() }, uGrid: { value: new THREE.Vector4() }, uRings: { value: swell.rings }, uCalm: { value: 1 }, uLampP: { value: v4s(LAMPS) }, uLampC: { value: v4s(LAMPS) }, uLampN: { value: 0 }, uWake: { value: v4s(WAKES) }, uWakeN: { value: 0 },
    uShore: { value: shore.tex }, uShoreAt: { value: new THREE.Vector4(shore.org[0], shore.org[1], 1 / (shore.cell * shore.nx), 1 / (shore.cell * shore.nz)) }, uFine: { value: 1 }, ...storm.uniforms, ...mirror
  };
  // foam, one tile: R bubbles and torn sheets, G the thin web that is left when a crest has run through
  const foamTex = own.once(512, 512, NOISE + /* glsl */`
    float web(vec2 p, float n) { return cell(p + (vec2(fb(p, 5.), fb(p + .41, 5.)) - .5) * .12, n); }
    void main() {
      float a = web(vUv, 7.), b = web(vUv + .23, 15.), c = web(vUv + .57, 34.), n = fb(vUv + .11, 6.);
      float lace = max(smoothstep(.16, .0, a), max(smoothstep(.20, .0, b) * .8, smoothstep(.26, .0, c) * .55 * smoothstep(.45, .6, n)));
      o = vec4(clamp(n * .75 + .25 * (1. - c) - .10 * smoothstep(.0, .5, b) + .10, 0., 1.), lace, n, 1.);
    }
  `, {}, { anisotropy: 4 });
  u.uFoam = { value: foamTex };
  const mat = own.shader({
    uniforms: u, vertexShader: SWELL_GLSL + /* glsl */`
    uniform mat4 uInvP; uniform vec4 uGrid;   // lowest row (screen), angle of one row, farthest water, how much wider it is at the bottom
    out vec3 vP; out float vH;
    vec3 ray(vec2 q) { vec4 w = uInvP * vec4(q, 1., 1.); return w.xyz / w.w - uCam; }
    void main() {
      float x = position.x * (1.16 + (1. - position.y) * uGrid.w); vec3 a = ray(vec2(x, 0.)), b = ray(vec2(x, 1.)) - a;
      // the row of the picture where this column meets the horizon
      float far = -(uCam.y - ${f1(SEA)}) / uGrid.z, k = length(a.xz), yh = (far * k - a.y) / max(b.y, 1e-5), y = mix(uGrid.x, min(yh, 1.25), position.y);
      if (yh < uGrid.x) { gl_Position = vec4(0., 0., 2., 1.); return; }
      vec3 d = a + b * y; float t = (${f1(SEA)} - uCam.y) / min(d.y, -1e-5); vec2 p = uCam.xz + d.xz * t;
      float D = length(p - uCam.xz) + 1., cell = D * uGrid.y * max(1., D / max(uCam.y - ${f1(SEA)}, 4.));
      vH = swell(p, cell).x; vP = vec3(p.x, ${f1(SEA)} + vH, p.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); gl_Position.z = min(gl_Position.z, gl_Position.w * .99999);
    }
  `, fragmentShader: SWELL_GLSL + storm.glsl + /* glsl */`
    uniform vec4 uLampP[${LAMPS}], uLampC[${LAMPS}], uWake[${WAKES}], uShoreAt; uniform int uLampN, uWakeN; uniform float uFine;
    uniform sampler2D uShore, uMirror, uFoam; uniform mat4 uMirrorM; uniform float uMirrorOn;
    in vec3 vP; in float vH;
    void main() {
      vec3 V = uCam - vP; float D = length(V); V /= D;
      float px = D * uPix, foot = px / max(V.y, .03), t = uTime; vec2 p = vP.xz;
      vec3 w = swell(p, foot * 1.4);
      // wind on the waves: three sizes of ripples, each gone before it would flicker; what is lost makes the surface rougher
      float f1_ = 1. - smoothstep(6., 22., foot), f2 = 1. - smoothstep(1.6, 6., foot), f3 = (1. - smoothstep(.35, 1.5, foot)) * uFine;
      vec4 a = texture(uNoise, p / 61. + vec2(.013, -.022) * t), b = texture(uNoise, p / 17.3 + vec2(-.031, -.046) * t), c = texture(uNoise, p / 4.7 + vec2(.07, -.11) * t), big = texture(uNoise, p / 420. + vec2(.0, -.004) * t);
      vec2 s = w.yz + (a.ba - .5) * .50 * f1_ + (b.ba - .5) * .52 * f2 + (c.ba - .5) * .55 * f3;
      float rough = .055 + .10 * (1. - f1_) + .07 * (1. - f2) + .045 * (1. - f3);
      vec3 N = normalize(vec3(-s.x, 1., -s.y));
      float nv = dot(N, V); if (nv < .02) { N = normalize(N + V * (.02 - nv)); nv = .02; }
      // ---- what lies on it: foam, dragged into streaks by the wind
      float shore = texture(uShore, (p - uShoreAt.xy) * uShoreAt.zw).r * 127.5, steep = length(w.yz), lift = vH / 9.;
      vec2 wind = vec2(.93, .36), fq = vec2(dot(p, wind), dot(p, vec2(-wind.y, wind.x)));
      vec4 m1 = texture(uFoam, fq / vec2(58., 25.) + vec2(-.010 * t, 0.)), m2 = texture(uFoam, fq / vec2(17., 9.) + (a.ba - .5) * .10 + vec2(-.03 * t, 0.)), m3 = mix(vec4(.5, .25, .5, 0.), texture(uFoam, fq / vec2(5.2, 3.6) + (b.ba - .5) * .12), f3);
      float tear = m1.r * .42 + m2.r * .36 + m3.r * .22, lace = max(m1.g * .75, max(m2.g, m3.g * .8) * f2);
      float fall = smoothstep(-.02, .16, dot(w.yz, vec2(.12, -.99)) * -1. + .02);   // the side of a wave that leans forward
      float crest = smoothstep(.22, .90, lift + (big.r - .5) * 1.7 + (m1.b - .5) * .7) * (.35 + .65 * fall), tail = smoothstep(.10, .85, lift + (big.r - .5) * 2.2 + .15) * .55;
      float surf = smoothstep(19., 0., shore + (m1.r - .5) * 24. + sin(t * .87 + shore * .10 + big.r * 9.) * 6.);
      float stir = 0.;
      for (int i = 0; i < uWakeN; i++) { vec2 d = p - uWake[i].xy; float l = length(d), r = uWake[i].z; stir = max(stir, uWake[i].w * (1. - smoothstep(r * .7, r * 1.9, l + (m2.r - .5) * r * .9))); }
      for (int i = 0; i < 2; i++) { float l = length(p - uRings[i].xy); stir = max(stir, sat(uRings[i].w * .10) * .72 * smoothstep(uRings[i].z + 22., uRings[i].z - 6., l) * smoothstep(uRings[i].z - 90., uRings[i].z - 8., l)); }
      float need = .80 - crest * .46 - surf * .46 - stir * .37, foam = smoothstep(need, need + .11, tear);
      foam = max(foam, lace * sat(crest * .8 + tail * .22 + surf * .8 + stir * 1.1) * .85 * (.25 + .75 * f2));
      // ---- the water itself: black, bottle green where light comes through a crest
      float thin = sat(lift * .55 + .28 + steep * 1.2), back = pow(sat(dot(-V, normalize(uSun + vec3(0., .12, 0.)))), 5.);
      vec3 body = vec3(.0030, .0145, .0155) + vec3(.015, .082, .074) * thin * thin * uAmbSky * 2.4;
      body += (vec3(.010, .019, .010) * back * uSunCol.r * thin * thin * thin + vec3(.010, .060, .052) * uSunCol * uStrike * .7) * thin * thin * smoothstep(.0, .5, 1. - nv);
      // ---- the sky in it
      vec3 R = reflect(-V, N); R.y = abs(R.y) + rough * .30; R = normalize(R);
      float F = min((.02 + .98 * pow(1. - nv, 5.)) * (1.25 - rough * 2.4), 1.);
      vec3 sky = pano(R, rough * 11.);
      if (uMirrorOn > .5) {   // what really stands over the water, broken by the waves
        vec4 m = uMirrorM * vec4(p.x, ${f1(SEA)}, p.y, 1.); vec2 q = m.xy / m.w + vec2(s.x, abs(s.y) * 1.3) * vec2(.16, -.22);
        float in_ = smoothstep(0., .05, min(min(q.x, q.y), min(1. - q.x, 1. - q.y))) * step(0., m.w) * smoothstep(2200., 900., D);
        vec4 mm = textureLod(uMirror, clamp(q, .003, .997), 0.); sky = mix(sky, mm.rgb, in_ * mm.a * .85);
      }
      // the dull red of the clouds would make mud of it: only what really burns keeps its colour in black water
      float glare = max(sky.r, sky.b), k_ = smoothstep(.07, .42, glare); sky = mix(vec3(.62, 1.02, 1.10) * dot(sky, vec3(.3, .5, .2)) * .55, sky, k_);
      vec3 col = mix(body, sky, F);
      // the sun, and the lightning when it takes the sun's place: a road of broken light
      float sh = uStrike > .5 ? sunAt(vP + vec3(0., 1., 0.), vec3(0., 1., 0.), 1.) : 1.; float al = rough * rough * 1.2 + .004, thinner = 1.;
      if (uPix < 4e-4) { vec3 du = dFdx(N), dv = dFdy(N); float wide = min(.10 * (dot(du, du) + dot(dv, dv)), .0060); thinner = al * al / (al * al + wide); al = sqrt(al * al + wide); }   // through the glass: a glint smaller than a pixel would flicker with every breath, so it becomes wider and weaker
      vec3 H = normalize(V + uSun); float nh = max(dot(N, H), 0.), dd = nh * nh * (al * al - 1.) + 1.;
      col += uSunCol * sh * min(al * al / (3.1416 * dd * dd) * (.02 + .98 * pow(1. - max(dot(V, H), 0.), 5.)) * .8, 7.) * mix(1., sqrt(thinner), .8) * (uStrike > .5 ? .55 : 1.);
      vec3 onFoam = uAmbSky * 1.15 + uGlow * .10 + uSunCol * mix(.02 + .30 * max(dot(N, uSun), 0.), .05 + .55 * max(dot(N, uSun), 0.), uStrike) * sh + bang(vP, N) + beam(vP, N) * 1.6;
      // lamps: long broken streaks on the surface, a pool of light on the foam, a green glow from those that went under; a strong one shines through the foam too
      vec3 under = vec3(0.);
      for (int i = 0; i < uLampN; i++) {
        vec3 l = uLampP[i].xyz - vP; float d2 = dot(l, l), d = sqrt(d2), g = uLampP[i].w; vec3 L = l / d;
        if (uLampP[i].y < ${f1(SEA)} + vH) { float deep = ${f1(SEA)} + vH - uLampP[i].y; vec3 u_ = uLampC[i].rgb * mix(vec3(.35, 1., .72), vec3(1.), smoothstep(3., 8., uLampC[i].r)) * exp(-length(l.xz) / (g * 1.6 + deep * .55)) * exp(-deep / 15.) * uLampC[i].a * .11 * (.6 + .8 * a.r); col += u_; under += u_ * smoothstep(3., 8., uLampC[i].r); continue; }
        vec3 h = normalize(V + L); float n_ = max(dot(N, h), 0.), e = al * 1.9 + .0006 * g, q = n_ * n_ * (e * e - 1.) + 1., fall = 1. / (1. + d2 / (g * g * 160.));
        col += uLampC[i].rgb * uLampC[i].a * fall * (min(e * e / (3.1416 * q * q) * (.03 + .97 * pow(1. - max(dot(V, h), 0.), 5.)), 9.) * .60);
        onFoam += uLampC[i].rgb * uLampC[i].a * (.12 + .88 * max(dot(N, L), 0.)) / (1. + d2 / (g * g * 5.)) * 1.2;
      }
      col += beam(vP, N) * (vec3(.012, .035, .036) + .03 * tear);
      float bright = .38 + .62 * smoothstep(.35, .72, tear);
      col = mix(col, vec3(.62, .69, .71) * onFoam * bright, foam * .92) + under * foam * .75;
      o = vec4(haze(col, vP), 1.);
    }
  `
  });
  // rows and columns for each quality step; the grid of the current one is drawn
  const SIZES = { low: [90, 130], medium: [90, 160], high: [210, 290] }, grids = {};
  const grid = (nx, ny) => {
    const P = new Float32Array((nx + 1) * (ny + 1) * 3), I = new Uint32Array(nx * ny * 6);
    for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      P[k++] = i / nx * 2 - 1;
      P[k++] = j / ny;
      P[k++] = 0;
    }
    for (let j = ny - 1, k = 0; j >= 0; j--) for (let i = 0; i < nx; i++) {
      const q = j * (nx + 1) + i;
      I.set([q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1], k);
      k += 6;
    }
    const g = own.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    return g;
  };
  const gridFor = (name) => grids[name] ||= grid(...SIZES[name]);
  mat.side = THREE.DoubleSide;
  const mesh = own.add(new THREE.Mesh(gridFor(tier.name), mat), 4);
  let lamps = 0, wakes = 0;
  return {
    mesh, mat, u, /** before the world is drawn, for this camera. seen: height of the camera over the calm sea */ aim(inverse) {
      const y = U.uCam.value.y - SEA, { value: g } = u.uGrid;
      u.uInvP.value.copy(inverse);
      mesh.geometry = gridFor(tier.name);
      mesh.visible = y > 0.5;
      // close to the water a wave before the lens would show the edge of the grid: it reaches further down and out then
      const more = clamp(26 / Math.max(y, 5), 0, 4);
      g.set(-1.2 - more, U.uPix.value * core.view.H * core.view.DPR / SIZES[tier.name][1], 60000, more * 0.25);
      u.uCalm.value = swell.calm;
      u.uFine.value = tier.detail;
    }, /** lamps seen in the water this frame. size: metres of the lamp, power: how far it reaches. Below the surface they glow green */ lamp(p, size, r, g, b, power = 1) {
      if (lamps >= LAMPS) return;
      u.uLampP.value[lamps].set(p.x, p.y, p.z, size);
      u.uLampC.value[lamps++].set(r, g, b, power);
    }, /** white water around something that stands or moves in the sea */ wake(x, z, r, k) {
      if (wakes < WAKES && k > 0.01) u.uWake.value[wakes++].set(x, z, r, k);
    }, flush() {
      u.uLampN.value = lamps;
      u.uWakeN.value = wakes;
      lamps = wakes = 0;
    },
  };
}
