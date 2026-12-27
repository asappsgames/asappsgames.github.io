// The three.js scene with the few habits this game needs: nothing is sorted or culled by three.js, and every body says how it takes part in the mirror pass.
import * as THREE from 'three';

/** The same material for the mirror pass: shares every number, but uMir is 1 in it (shaders.js). Made when it is first needed, freed with its original. */
const twin = (m) => { if (m.twin || !m.isShaderMaterial) return m.twin || m; const t = m.twin = new THREE.ShaderMaterial({ glslVersion: m.glslVersion, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, uniforms: m.uniforms, defines: { ...m.defines, MIRROR: 1 }, side: m.side, transparent: m.transparent, depthWrite: m.depthWrite, depthTest: m.depthTest, blending: m.blending, blendSrc: m.blendSrc, blendDst: m.blendDst, blendEquation: m.blendEquation, blendSrcAlpha: m.blendSrcAlpha, blendDstAlpha: m.blendDstAlpha, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits }); m.addEventListener('dispose', () => { t.dispose(); m.twin = null; }); return t; };

export class World {
  constructor() { this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.updateMatrixWorld = () => {}; this.kits = null; this.seen = []; this.own = []; this.ground = new THREE.Vector4(); this.car = new THREE.Vector4(); this.at = new THREE.Vector3(); }                                     // for a mirror that is one picture old. ground: the height of the road (or the sea) near the camera, x * X + y * Z + z. car, at: the player's, x, z and heading as in uCars, and its place
  /** mirror: true (in both passes), false (never mirrored), 'only' (a light copy that is only mirrored). */
  put(geometry, material, order = 0, mirror = true) { if (!geometry.boundingSphere) geometry.computeBoundingSphere(); /* three.js sorts by its centre; later the numbers may be gone (sent() in files.js) */ const o = new THREE.Mesh(geometry, material); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.userData.mirror = mirror; if (mirror === 'only') o.layers.set(1); this.scene.add(o); return o; }
  take(o) { this.scene.remove(o); }
  /** Before and after the mirror pass: swaps who is visible, and with which material. */
  mirrorPass(on) {
    const L = this.scene.children, S = this.seen;
    if (on) for (let i = 0; i < L.length; i++) { const o = L[i], m = o.userData.mirror; S[i] = o.visible; if (m === false || o.userData.dry) o.visible = false; else { if (m === 'only') o.layers.set(0); if (o.visible) { this.own[i] = o.material; o.material = twin(o.material); } } }
    else for (let i = 0; i < L.length; i++) { const o = L[i]; o.visible = S[i]; if (o.userData.mirror === 'only') o.layers.set(1); if (this.own[i]) { o.material = this.own[i]; this.own[i] = null; } }
    this.kits?.mirrorPass(on);
  }
}
