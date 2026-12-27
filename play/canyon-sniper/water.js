// The wave: something enormous falls into the river, a crown of water stands up, and a wall of it runs through the gorge both ways. Its own water replaces the flat river where it passes.
import * as THREE from 'three';
import { TAU, clamp, sstep } from './core.js';
import { SPRAY } from './fx.js';

const wobble = (d, u) => Math.sin(d * 0.024 + u * 1.9) * 8 + Math.sin(d * 0.061 - u * 3.1 + 1) * 4.5;   // the front is no straight line: how far it is ahead at u (-1 .. 1 across)
const STEP = 12, HALF = 58;   // metres between the points of the river line, half its width

export function createWave(G, own) {
  const { fx, R, place } = G, line = place.river, uW = { value: new THREE.Vector4(0, 0, 0, 0) }, uAge = { value: 0 }, uFoam = { value: 0 }, uShore = { value: null }, uFrom = { value: 0 };
  /** the river at s metres along its line: place, and the direction across it */
  const at = (s, out) => {
    const q = clamp(s / STEP, 0, line.length - 1.01), i = q | 0, f = q - i, a = line[i], b = line[i + 1];
    out.x = a[0] + (b[0] - a[0]) * f;
    out.z = a[1] + (b[1] - a[1]) * f;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    out.nx = -(b[1] - a[1]) / l;
    out.nz = (b[0] - a[0]) / l;
    return out;
  };
  const nearest = (x, z) => {
    let best = 0, d0 = 1e9;
    line.forEach(([a, b], i) => { const d = (a - x) ** 2 + (b - z) ** 2; if (d < d0) { d0 = d; best = i; } });
    return best * STEP;
  };

  // a long strip of water, fine enough for a wave; s runs along the river, u across it
  const rows = 250, cols = G.core.tier.slim ? 36 : 64, geo = own.keep(new THREE.BufferGeometry()), pos = new Float32Array(rows * cols * 3),
    aR = new Float32Array(rows * cols * 2), aN = new Float32Array(rows * cols * 2), I = [];
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
    const q = i * cols + j;
    I.push(q, q + 1, q + cols, q + 1, q + cols + 1, q + cols);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aR', new THREE.BufferAttribute(aR, 2));
  geo.setAttribute('aN2', new THREE.BufferAttribute(aN, 2));
  geo.setIndex(I);
  // how high the banks are along that strip: where the water runs up on them it turns white
  const BANK = 64, REACH = 260, banks = new Uint8Array(rows * BANK), shore = uShore.value = own.keep(new THREE.DataTexture(banks, BANK, rows, THREE.RedFormat));
  shore.magFilter = shore.minFilter = THREE.LinearFilter;
  shore.unpackAlignment = 1;
  const mesh = own.add(new THREE.Mesh(geo, own.shader({
    side: THREE.DoubleSide, uniforms: { uW, uAge, uFoam, uShore, uFrom }, vertexShader: /* glsl */`
    uniform vec4 uW; uniform float uAge; in vec2 aR, aN2;
    uniform float uFrom; out vec3 vP, vN; out vec2 vR, vS; out vec3 vH;   // uW: where it fell, front towards the rifle, front the other way, height
    float wobble(float d) { return sin(d * .024 + aR.x * 1.9) * 8. + sin(d * .061 - aR.x * 3.1 + 1.) * 4.5; }   // the same as wobble() below
    float side(float d, float front, float A) {
      // d metres in front of the fall; behind the front the water stands high and sinks back slowly
      float x = front - d;
      if (d < 0.) return 0.;
      x += wobble(d); float face = smoothstep(-9., 5., x);
      return A * face * (.62 * exp(-max(x - 5., 0.) / 34.) + .38 * exp(-max(x, 0.) / 260.));
    }
    float high(vec2 r) {
      float d = uW.x - r.y, h = side(d, uW.y, uW.w) + side(-d, uW.z, uW.w * .7) * step(d, 0.), pit = exp(-pow(d / 46., 2.)) * (1. - exp(-uAge * 1.5)) * exp(-uAge * .55);
      h += pit * uW.w * .5 * cos(uAge * 3.2);
      float n = texture(uNoise, vec2(r.x * .55 + .1, r.y / 70. + uTime * .35)).r - .5, n2 = texture(uNoise, vec2(r.x * 1.3, r.y / 23. - uTime * .6)).r - .5;
      float n3 = texture(uNoise, vec2(r.x * 3.1 + .4, r.y / 11. - uTime * .5)).r - .5;
      return h * (1. - .30 * r.x * r.x) + (n * .55 + n2 * .22 + n3 * .16) * (h * .9 + 1.2);
    }
    void main() {
      float h = high(aR), hx = high(aR + vec2(.05, 0.)), hs = high(aR + vec2(0., 2.5));
      float wide = 62. * 1.0 + max(h, 0.) * 1.15;
      vec3 n = vec3(aN2.x, 0., aN2.y), along = vec3(-n.z, 0., n.x);
      vP = position + n * aR.x * wide + vec3(0., 1.3 + h, 0.);
      vR = aR; vec3 T = n * .05 * wide + vec3(0., hx - h, 0.), B = -along * 2.5 + vec3(0., hs - h, 0.);
      vN = normalize(cross(T, B));
      if (vN.y < 0.) vN = -vN;
      float d = uW.x - aR.y; vH = vec3(h, uW.y - d + wobble(d), d);
      vS = vec2(aR.x * wide / ${REACH.toFixed(1)} + .5, (aR.y - uFrom) / ${(rows * 5.4).toFixed(1)});
      // the crest hangs over a little, more here and less there
      vP += along * h * exp(-pow((vH.y - 5.) / 8., 2.)) * step(0., d) * (.10 + .55 * max(texture(uNoise, vec2(aR.x * .9, aR.y / 90. + uTime * .2)).r - .3, 0.));
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform vec4 uW; uniform float uFoam; uniform sampler2D uShore; in vec3 vP, vN, vH;
    in vec2 vR, vS;
    void main() {
      vec3 V = uCam - vP; float D = length(V), px = D * uPix;
      V /= D; vec2 q = vec2(vR.x * 40., vR.y + uTime * 9.);
      vec4 a = texture(uNoise, q / vec2(31., 47.)), b = texture(uNoise, (q + vec2(3., uTime * 7.)) / vec2(9., 15.)), c = texture(uNoise, (q - vec2(0., uTime * 4.)) / vec2(3.1, 4.7));
      vec3 N = normalize(vN + vec3(a.b - .5, 0., a.a - .5) * .7 + vec3(b.b - .5, 0., b.a - .5) * .6 * smoothstep(1.4, .2, px));
      float nv = max(dot(N, V), .03), F = .02 + .98 * pow(1. - nv, 5.), sh = sunAt(vP + vec3(0., 1., 0.), vec3(0., 1., 0.), 1.) * cloudShade(vP), nl = max(dot(N, uSun), 0.);
      float tall = sat(vH.x / 22.), front = exp(-pow((vH.y - 2.) / 15., 2.)), tear = a.r * .5 + b.r * .32 + c.r * .18;
      vec3 body = mix(vec3(.012, .085, .095), vec3(.040, .205, .185), tall * .7 + a.r * .3) * (.55 + .9 * b.r) * (uAmbSky * .75 + uSunCol * (.10 + .5 * nl) * sh);
      body += vec3(.05, .24, .19) * uSunCol * tall * pow(sat(1. - abs(dot(N, V))), 1.4) * (.10 + .5 * sh);   // light through the crest
      vec3 r = reflect(-V, N); r.y = abs(r.y);
      vec3 sky = mix(skyGrad(r), uBounce * vec3(.13, .15, .2), smoothstep(.6, .2, r.y) * .7);
      vec3 col = mix(body, sky, F * .85);
      float foam = smoothstep(.62 - .16 * front * sat(vH.y / 9. + .6) - .10 * tall - uFoam * .10, .76 - .16 * front - .06 * tall, tear + smoothstep(.62, 1., abs(vR.x)) * .20 + .16 * smoothstep(.62, .98, vH.x / max(uW.w * .92, 1.)));
      // where it runs up on the banks it breaks, and at its foot it pushes a white roll along
      float bank = texture(uShore, vS).r * 127.5 + 3.5, over = vP.y - bank, roll = exp(-pow((vH.y + 9.5) / 2.6, 2.)) * step(0., vH.z) * sat(uW.w / 9.);
      foam = max(foam, smoothstep(.30, .62, smoothstep(10., 1., over) * .62 + (tear - .5) * 1.5) * sat(vH.x / 3.));
      foam = max(foam, smoothstep(.34, .60, roll * .72 + (tear - .5) * 1.3));
      vec3 white = vec3(.50, .56, .60) * (uSunCol * (.10 + .60 * nl) * sh + uAmbSky * (.58 + .4 * N.y) + uBounce * .06) * (.45 + .85 * c.r);
      col = mix(col, white, foam * .92); o = vec4(haze(col, vP), 1.);
    }
  `,
  })), 4);
  mesh.visible = false;

  const W = { on: false, t: 0, s0: 0, front: 0, back: 0, high: 0, size: 1, spray: 0, r: { x: 0, z: 0, nx: 0, nz: 0 } };
  function crown(x, z, k) {
    // the first second: water stands up around whatever fell in
    for (let i = 0; i < 46 * k; i++) {
      const a = R() * TAU, d = 12 + R() * 34 * k, up = 26 + R() * 44 * Math.sqrt(k);
      fx.blow(
        x + Math.cos(a) * d, 4 + R() * 8, z + Math.sin(a) * d, Math.cos(a) * (6 + R() * 16), up, Math.sin(a) * (6 + R() * 16), 9 + R() * 11 * k,
        10 + 6 * k, 3.6 + R() * 2.4, SPRAY, { fall: 13, drag: 0.35, alpha: 0.95, heat: -0.55 }
      );
    }
    for (let i = 0; i < 150 * k; i++) {
      const a = R() * TAU, d = 10 + R() * 40 * k;
      fx.spark(
        x + Math.cos(a) * d, 5, z + Math.sin(a) * d, Math.cos(a) * (8 + R() * 30), 30 + R() * 55 * Math.sqrt(k), Math.sin(a) * (8 + R() * 30),
        2.2 + R() * 2.2, 0.4 + R() * 0.5, 2
      );
    }
  }
  return {
    W, crown, nearest,
    /** water breaks out at x, z; size 1 = the big one */
    start(x, z, size = 1) {
      Object.assign(W, { on: true, t: 0, s0: nearest(x, z), front: 0, back: 0, size, spray: 0 });
      const from = W.s0 - 1020;
      for (let i = 0; i < rows; i++) {
        const s = from + i * 5.4;
        at(s, W.r);
        for (let j = 0; j < cols; j++) {
          const k = i * cols + j;
          pos[k * 3] = W.r.x;
          pos[k * 3 + 1] = 0;
          pos[k * 3 + 2] = W.r.z;
          aN[k * 2] = W.r.nx;
          aN[k * 2 + 1] = W.r.nz;
          aR[k * 2] = j / (cols - 1) * 2 - 1;
          aR[k * 2 + 1] = s;
        }
        for (let j = 0; j < BANK; j++) {
          const u = ((j + 0.5) / BANK - 0.5) * REACH;
          banks[i * BANK + j] = clamp(place.ground(W.r.x + W.r.nx * u, W.r.z + W.r.nz * u) * 2, 0, 255);
        }
      }
      shore.needsUpdate = true;
      uFrom.value = from - 2.7;
      for (const k of ['position', 'aR', 'aN2']) geo.attributes[k].needsUpdate = true;
      place.uGap.value.set(from + 3, from + (rows - 1) * 5.4 - 3);
      mesh.visible = true;
      crown(x, z, size);
    },
    /** another heavy thing falls in while the wave is under way */
    again(x, z, k) {
      crown(x, z, k);
      W.high = Math.max(W.high, 16 * k);
    },
    /** where the crest is now: fills out with x, z */
    crest: (out) => at(W.s0 - W.front, out), step(w) {
      if (!W.on || w <= 0) return;
      W.t += w;
      const t = W.t;
      W.front = 60 * t - 1.5 * t * t * sstep(0, 9, t) - 18 * (1 - Math.exp(-t * 2));
      W.back = 40 * t;
      W.high = W.size * 36 * sstep(0, 1.1, t) * Math.exp(-t * 0.085) * (1 - 0.6 * sstep(9, 18, t));
      uW.value.set(W.s0, W.front, W.back, W.high);
      uAge.value = t;
      uFoam.value = 1 - sstep(4, 16, t);
      if ((W.spray -= w) < 0 && t < 11) {
        // torn water and mist along the crest, drops thrown ahead of it
        W.spray = 0.034;
        const k = W.high / 36;
        for (let i = 0; i < 2; i++) {
          const u = (R() * 2 - 1) * 0.92, d = W.front + wobble(W.front, u) + (R() - 0.5) * 12;
          at(W.s0 - d, W.r);
          const wide = HALF + W.high * 1.1, x = W.r.x + W.r.nx * u * wide, z = W.r.z + W.r.nz * u * wide, y = W.high * (0.55 + 0.3 * R());
          const vx = W.r.nz, vz = -W.r.nx;
          fx.blow(
            x, y, z, vx * 30 + (R() - 0.5) * 9, 9 + R() * 15 * k, vz * 30 + (R() - 0.5) * 9, 7 + R() * 7 * k, 11, 2.8 + R() * 1.6, SPRAY,
            { fall: 7, drag: 0.5, alpha: 0.8, heat: -0.7 }
          );
          for (let j = 0; j < 4; j++) fx.spark(
            x, y, z, vx * (30 + R() * 26), 10 + R() * 26, vz * (30 + R() * 26) + (R() - 0.5) * 14, 1.2 + R() * 1.4, 0.3 + R() * 0.35, 2
          );
        }
        // and where the crest hits the rock on either side it shoots up
        for (const s of [-1, 1, -1, 1]) {
          const d = W.front + wobble(W.front, s * 0.8) + 5 + R() * 12, wide = 62 + W.high * 1.15;
          at(W.s0 - d, W.r);
          let u = 0.3, h = R();
          const run = (54 - 2.4 * t) * (0.86 + R() * 0.2);      // as fast as the wave, or it would be swallowed at once
          while (u < 1.08 && place.ground(W.r.x + W.r.nx * s * u * wide, W.r.z + W.r.nz * s * u * wide) + 4 < W.high * (0.2 + 0.5 * h)) u += 0.04;
          const x = W.r.x + W.r.nx * s * u * wide, z = W.r.z + W.r.nz * s * u * wide, y = W.high * (0.2 + 0.5 * h) + 2, vx = W.r.nz, vz = -W.r.nx, side = -s * (3 + R() * 7);
          fx.blow(
            x, y, z, vx * run + W.r.nx * side, 12 + R() * 18 * k, vz * run + W.r.nz * side, 5 + R() * 5 * k, 10, 1.3 + R() * 1.0, SPRAY,
            { fall: 12, drag: 0.15, alpha: 0.95, heat: -0.7 }
          );
          for (let j = 0; j < 3; j++) fx.spark(
            x, y, z, vx * (12 + R() * 22) + W.r.nx * side * 2, 18 + R() * 30, vz * (12 + R() * 22) + W.r.nz * side * 2, 1.2 + R() * 1.2, 0.3 + R() * 0.4, 2
          );
        }
      }
    },
    reset() {
      W.on = false;
      mesh.visible = false;
      place.uGap.value.set(0, 0);
    },
  };
}
