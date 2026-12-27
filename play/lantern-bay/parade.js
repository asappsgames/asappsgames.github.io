// Many different figures in one drawing: the floats of the procession, and the small guests that watch it. Every figure has a number (aSlot); where it is and how brightly it shines comes from two lists of the shader, so twenty floats cost one draw call.
import { TAU } from './tools.js';

/** slots: [[model, ...], ...]: the models of which each figure is made. paper: they are lanterns, with light inside. -> { put(i, x, y, z, turn, size, light, hue, roll), mesh } */
export function makeChorus({ THREE, models, mat, mesh, keep, geos, G }, slots, paper) {
  const parts = slots.flatMap((list, slot) => list.filter((n) => models[n]).map((n) => [models[n], slot])), count = parts.reduce((n, [d]) => n + d.count, 0), size = parts.reduce((n, [d]) => n + d.index.length, 0); if (!count) return { put() {} };
  const pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), col = new Uint8Array(count * 4), m4 = new Uint8Array(count * 4), slot_ = new Uint8Array(count), idx = new Uint32Array(size); let v = 0, k = 0;
  for (const [d, slot] of parts) { pos.set(d.position, v * 3); nor.set(d.normal, v * 4); col.set(d.color, v * 4); m4.set(d.mat, v * 4); slot_.fill(slot, v, v + d.count); for (let i = 0; i < d.index.length; i++) idx[k + i] = d.index[i] + v; v += d.count; k += d.index.length; }
  const g = keep(new THREE.BufferGeometry()); geos.push(g); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(m4, 4, true)); g.setAttribute('aSlot', new THREE.BufferAttribute(slot_, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const N = slots.length, at = Array.from({ length: N }, () => new THREE.Vector4(0, -50, 0, 0)), how = Array.from({ length: N }, () => new THREE.Vector4(0, 0, 1, 0)), material = mat(G.CHORUS_VERT, G.CHORUS_FRAG, {}, { SLOTS: N, ...(paper ? { PAPER: 1 } : {}) }); material.uniforms = { ...material.uniforms, uAt: { value: at }, uHow: { value: how } };
  return { mesh: mesh(g, material, 5), put(i, x, y, z, turn, size_ = 1, light = 0, hue = 0, roll = 0) { at[i]?.set(x, y, z, turn % TAU); how[i]?.set(light, hue, size_, roll); }, hide(i) { at[i]?.setY(-50); } };
}

/** GLSL. common: the COMMON of the bay's shaders. */
export function chorusShaders(common) {
  return {
    CHORUS_VERT: common + /* glsl */`
attribute vec4 aCol, aMat; attribute float aSlot; uniform vec4 uAt[SLOTS], uHow[SLOTS]; varying vec3 vP, vN, vObj; varying vec4 vCol, vMat; varying vec3 vHow;
void main() {
  int i = int(aSlot + .5); vec4 A = uAt[i], H = uHow[i]; vObj = position; vCol = aCol; vMat = aMat; vHow = vec3(H.x, H.y, aSlot); vec3 p = position * H.z, n = normal; float c = cos(A.w), s = sin(A.w), cr = cos(H.w), sr = sin(H.w);
  p.xy = mat2(cr, sr, -sr, cr) * p.xy; n.xy = mat2(cr, sr, -sr, cr) * n.xy; p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); n = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s); vP = p + A.xyz; vN = n; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`,
    CHORUS_FRAG: common + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat; varying vec3 vHow; uniform vec3 uMoonDir;
void main() {
  if (vP.y < uClip) discard; vec3 N = unit(vN), V = normalize(cameraPosition - vP); float nv = max(dot(N, V), 0.), emit = vMat.z, k = vHow.x, ao = clamp(vCol.a, 0., 1.), up = N.y * .5 + .5; vec3 alb = pow(clamp(vCol.rgb, 0., 1.), vec3(2.2));
  vec4 lm = lightAt(vP.xz); lm /= 1. + .75 * max(luma(lm.rgb), lm.a * .5); vec3 L = mix(vec3(.030, .036, .080), vec3(.080, .120, .230), up * up) * (.4 + .6 * ao) + vec3(.060, .070, .130) * max(dot(N, vec3(.28, .38, .88)), 0.) + MOON * .8 * smoothstep(-.12, 1., dot(N, uMoonDir)) + (lm.rgb * .9 + vec3(1., .56, .24) * lm.a * .3) * exp(-abs(vP.y - 2.6) * .25);
  vec3 c = alb * L * (1. - .5 * vMat.x) + skyBase(reflect(-V, N) * vec3(1., sign(reflect(-V, N).y), 1.)) * vMat.y * (.05 + .4 * pow(1. - nv, 4.));
  #ifdef PAPER
  if (emit > .15 && emit < .35) { // paper over ribs of bamboo: dark when it waits, and when it is lit the light comes from inside, warmest in the middle
    float ribs = mix(.74, 1., smoothstep(.02, .14, abs(fract(vObj.x * 1.9 + vObj.y * .35) - .5))), sheet = .85 + .15 * texture2D(uNoise, vObj.xy * .35 + vHow.z * .13).r, flick = 1. + .05 * sin(uTime * 7. + vHow.z * 3.) * sin(uTime * 3.1 + vHow.z);
    c = c * (.75 + .25 * k) + (alb * 1.55 + vec3(.10, .055, .02)) * (.40 + .95 * pow(nv, .8)) * ribs * sheet * k * flick + vec3(1., .66, .30) * pow(nv, 3.) * .20 * k; }
  else if (emit > .4) c = mix(c, (alb * 2.2 + .25) * (.6 + .8 * nv), clamp(k * 1.2, 0., 1.));
  #else
  if (emit > .4) c += alb * 1.6 * emit;
  c += alb * k * .5;
  #endif
  gl_FragColor = vec4(air(c, vP, .3), 1.);
}`,
  };
}
