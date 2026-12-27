// How the game ends, after k40. The storm has passed, the clouds open once more, and this time it is night down there. One after the other the six bays answer with a light of their own colour, everything that the
// player has woken: harbour, frozen sound, lagoon, ember isle, sunken city, and at last the tower itself. High over the
// tower the six lights meet, and six colours make white: a new star. Then stars fall, and the guests turn round to the one who did all this.
import { FLARE, MOTE, SOFT } from './fx.js';
import { BAYS } from './guests.js';
import { ADD } from './painter.js';
import { TAU, clamp, ease, lin, random } from './tools.js';

/** Where the bays lie in the picture under the clouds (dev/lantern-bay/sky/below.py), in the order of BAYS; the last one is up here. */
const PLACES = [[-42, -300], [98, -408], [62, -232], [27, -352], [-6, -214]], FIRST = 4.6, STEP = 1.05, JOIN = FIRST + STEP * 6 + 0.5, WHITE = lin('#ffffff'), MILK = lin('#fff4dc'), TAIL = lin('#dfeaff');
/** Where they meet: so far above, beside and behind the light of the tower. */
const STAR_AT = { tall: [-2.6, 9.6, -3], wide: [-4.5, 5.6, -4] };
/** A small tune that climbs, one note for each bay. */
const NOTES = [0.75, 1, 1.122, 1.26, 1.498, 1.682];
/** Seconds until the last page of the game may cover the picture. */
export const LONG = JOIN + 5.4;

export function makeFinale({ THREE, painter, fx, bay, mesh, mat, keep, live, G, cam, hear, below }, guests) {
  // rays that climb out of the deep: much longer than a beam, always equally wide on the screen
  const COMMON = G.HILL_FRAG.split('\nvarying')[0], g = keep(new THREE.InstancedBufferGeometry()), A = live(6, 3), B = live(6, 3), C = live(6, 4); g.index = painter.quad.index; g.setAttribute('position', painter.quad.attributes.position); g.setAttribute('iA', A); g.setAttribute('iB', B); g.setAttribute('iC', C); g.instanceCount = 0;
  const m = mesh(g, mat(COMMON + /* glsl */`attribute vec3 iA, iB; attribute vec4 iC; varying vec2 vQ; varying vec4 vC; varying float vS;
    void main() { float u = position.x * .5 + .5, far = length(iB - iA); vec3 d = (iB - iA) / far, p = iA + d * far * iC.w * u; float w = length(cameraPosition - p) * .015; p += normalize(cross(d, cameraPosition - p)) * position.y * w; vQ = vec2(u, position.y); vC = iC; vS = far * iC.w * u; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
  COMMON + /* glsl */`varying vec2 vQ; varying vec4 vC; varying float vS; void main() { float y = abs(vQ.y), pulse = .75 + .55 * pow(.5 + .5 * sin(vS * .11 - uTime * 6.5), 3.), end = smoothstep(1., .985, vQ.x); vec3 c = mix(vC.rgb, vec3(1.), .55) * exp(-y * y * 130.) * 1.5 * pulse + vC.rgb * (exp(-y * y * 16.) * .50 * pulse + exp(-y * 4.5) * .20 * (1. - y)); gl_FragColor = vec4(c * end * smoothstep(0., .02, vQ.x), 0.); }`, { ...ADD(THREE), side: THREE.DoubleSide }), 11); m.visible = false;
  let rnd = random(40), wait = 0; const stars = [], R = new THREE.Vector3(), U = new THREE.Vector3(), F = new THREE.Vector3();
  return {
    LONG, JOIN,
    stop() { m.visible = false; stars.length = 0; rnd = random(40); },
    update(t, dt, passed) {
      const lamp = bay.source, [ax, ay, az] = STAR_AT[bay.lay.kind], s = { x: lamp.x + ax, y: lamp.y + ay, z: lamp.z + az }, deep = -below + 4; let n = 0; if (passed(FIRST - 1.6, dt)) guests.cheer();
      BAYS.forEach(({ colour }, i) => {
        const at = FIRST + STEP * i, u = t - at; if (passed(at, dt)) { hear.play('answer', { volume: 0.50, rate: NOTES[i], pan: PLACES[i] ? clamp(PLACES[i][0] / 160, -0.6, 0.6) : 0 }); guests.wake(i); } if (u < 0) return; const k = ease(u / 0.5), flash = Math.exp(-u * 1.6);
        if (PLACES[i]) { const [x, z] = PLACES[i]; fx.sprite(x, deep, z, 26 + 40 * flash, colour, (1.5 + 1.6 * flash) * k, FLARE, 0.03 + i * 0.13 % 0.8); fx.sprite(x, deep, z, 48, colour, 0.46 * k, SOFT); A.setXYZ(n, x, deep, z); B.setXYZ(n, s.x, s.y, s.z); C.setXYZW(n, colour[0] * k, colour[1] * k, colour[2] * k, Math.max(0.004, ease(clamp(u / 0.95)))); n++; }
        else { fx.sprite(lamp.x, lamp.y, lamp.z, 7 + 10 * flash, colour, 0.8 + flash, FLARE, 0.05); A.setXYZ(n, lamp.x, lamp.y, lamp.z); B.setXYZ(n, s.x, s.y, s.z); C.setXYZW(n, colour[0] * k, colour[1] * k, colour[2] * k, Math.max(0.004, ease(clamp(u / 0.6)))); n++; }
        const hit = u - (PLACES[i] ? 0.85 : 0.5); if (hit > 0) { const f = Math.exp(-hit * 1.5); fx.sprite(s.x, s.y, s.z, 4 + 9 * f, colour, 0.7 + 1.2 * f, FLARE, (i * 0.17 + t * 0.02) % 0.9); if (hit - dt <= 0) for (let q = 0; q < 16; q++) { const a = rnd() * TAU, v = 1.5 + rnd() * 3; fx.spark(s.x, s.y, s.z, Math.cos(a) * v, 1 + rnd() * 2.6, Math.sin(a) * v, 1.1 + rnd(), 0.13, colour, 1.2, 0.8); } }
      });
      g.instanceCount = n; m.visible = n > 0; A.needsUpdate = B.needsUpdate = C.needsUpdate = true;
      if (passed(JOIN, dt)) { hear.play('together', { volume: 0.70 }); guests.cheer(); for (let q = 0; q < 90; q++) { const a = rnd() * TAU, v = 2 + rnd() * 6; fx.spark(s.x, s.y, s.z, Math.cos(a) * v, 2 + rnd() * 6, Math.sin(a) * v, 1.8 + rnd() * 2, 0.16, BAYS[q % 6].colour, 1.6, 0.6); } } const j = t - JOIN; if (j < 0) return false;
      const f = Math.exp(-j * 1.1); fx.sprite(s.x, s.y, s.z, 13 + 34 * f + Math.sin(t * 1.7), MILK, 0.85 + 1.7 * f, FLARE, 0.02); fx.sprite(s.x, s.y, s.z, 10 + 12 * f, WHITE, 0.24 + 0.5 * f, SOFT);
      // falling stars, at first many, then one now and then; they fall in front of everything that is far away
      cam.matrixWorld.extractBasis(R, U, F); if ((wait -= dt) < 0 && j > 0.5) { wait = j < 7 ? 0.10 + 0.22 * rnd() : 1 + 2.5 * rnd(); const D = 190, tan = Math.tan(cam.fov * TAU / 720), x = (rnd() * 2.4 - 1) * tan * cam.aspect * D, y = (0.45 + 0.6 * rnd()) * tan * D; if (stars.length < 14) stars.push({ x: cam.position.x + R.x * x + U.x * y - F.x * D, y: cam.position.y + R.y * x + U.y * y - F.y * D, z: cam.position.z + R.z * x + U.z * y - F.z * D, v: 46 + 40 * rnd(), slope: 0.45 + 0.2 * rnd(), age: 0, life: 0.8 + 0.7 * rnd(), size: 0.7 + 0.8 * rnd() }); if (j < 8 && rnd() < 0.35) hear.play('window', { volume: 0.10, rate: [2, 2.52, 3][Math.floor(rnd() * 3)], pan: rnd() - 0.5 }); }
      for (let i = stars.length - 1; i >= 0; i--) { const q = stars[i]; q.age += dt; const k = q.age / q.life; if (k > 1) { stars[i] = stars.at(-1); stars.pop(); continue; } const e = Math.sin(Math.PI * Math.min(1, k * 1.05)) ** 0.7; q.x -= q.v * dt; q.y -= q.v * q.slope * dt; for (let h = 0; h < 26; h++) { const w = 1 - h / 26; fx.sprite(q.x + h * 0.56, q.y + h * 0.56 * q.slope, q.z, q.size * (0.6 + 1.5 * w), TAIL, 0.85 * e * w * w, MOTE); } fx.sprite(q.x, q.y, q.z, 7 * q.size, TAIL, 0.7 * e, FLARE, 0.02); }
      return true;
    },
  };
}
