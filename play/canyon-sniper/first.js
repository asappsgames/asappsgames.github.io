// What only a newcomer gets (G.novice: the page says so until the mission has been won once): a sign around the thing he should shoot at, and the right words at the right moment.
// The hands help him in gun.js (search for novice), the missions decide what is shown when.
import * as THREE from 'three';
import { damp, sstep } from './core.js';

export function createFirst(G, own) {
  const { S, core } = G, { cam, view } = core, at = new THREE.Vector3(), u = { uAt: { value: at }, uSize: { value: 1 }, uK: { value: 0 }, uT: { value: 0 } };
  const mesh = own.add(new THREE.Mesh(own.keep(new THREE.PlaneGeometry(2, 2)), own.shader({
    transparent: true, depthWrite: false, depthTest: false, uniforms: u, vertexShader: 'uniform vec3 uAt; uniform float uSize; out vec2 vU; void main() { vU = position.xy; vec4 p = viewMatrix * vec4(uAt, 1.); p.xy += position.xy * uSize; gl_Position = projectionMatrix * p; }', fragmentShader: /* glsl */`
    uniform float uK, uT, uSize; in vec2 vU;
    // four arcs that turn slowly, and a ring that runs in onto the target, again and again
    void main() {
      float r = length(vU), px = fwidth(r), a = atan(vU.y, vU.x) + uT * .5, gap = smoothstep(.62, .74, abs(fract(a / 1.5708) - .5) * 2.), run = 1. - fract(uT * .8), w = .035 + px;
      float arc = (1. - smoothstep(w, w + px * 1.5, abs(r - .56))) * (1. - gap), in_ = (1. - smoothstep(w * .5, w * .5 + px * 1.5, abs(r - mix(.56, .97, run)))) * (1. - run) * .85;
      float dark = (1. - smoothstep(w, w + .07, abs(r - .56))) * (1. - gap * .8) * .42, c = max(arc, in_), k = uK;
      if (r > 1. || max(c, dark) < .01) discard;
      o = vec4(mix(vec3(.05, .02, .01), vec3(2.6, 1.75, .62), c), max(c, dark) * k);
    }
  ` })), 13);
  mesh.visible = false;
  let mark = null, k = 0, idle = 0;
  const first = {
    /** is the sign on something right now? */
    get marked() { return k > 0.3 && !!mark; },
    /** t: a target, or null */
    show(t) { if (t !== mark) { if (t) k = Math.min(k, 0.2); mark = t; } },
    /** says a line even if it has been said before */
    say(key) { G.emit('hint', { key }); },
    /** once a picture, dt: seconds of the player */
    step(dt, always = false) {
      const on = !!mark?.on && (always || S.play && S.cam === 'eye' && S.sc < 0.35);
      k = damp(k, on ? 1 : 0, on ? 6 : 14, dt);
      u.uT.value += dt;
      mesh.visible = k > 0.02 && !!mark;
      if (!mesh.visible) return;
      at.copy(mark.pos);
      // never smaller than a fingertip, so that a far thing can be found too
      const d = at.distanceTo(cam.position), px = 2 * Math.tan(cam.fov * Math.PI / 360) / view.H;
      u.uSize.value = Math.max(mark.r * 2.6, d * px * (view.tall ? 46 : 52)) * (1 + 0.6 * (1 - sstep(0.1, 0.9, k)));
      u.uK.value = k;
    },
    /** seconds since he last did anything that led somewhere */
    waiting(dt, busy) { idle = busy ? 0 : idle + dt; return idle; },
    reset() { mark = null; k = 0; idle = 0; mesh.visible = false; },
  };
  return first;
}
