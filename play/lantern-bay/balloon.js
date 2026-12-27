// The lamps of the sky harbour: silk balloons that hang asleep over their brass ring until light finds them; then they fill, lift, and glow like paper lanterns.
// One drawing for all of them; the cloth is bent in the vertex shader (BALLOON_VERT in sky-shaders.js), so a balloon costs one matrix and eight numbers a frame.
export function makeBalloons({ THREE, geos, keep, live, scene, mat, G }, most = 4, round = 48, up = 14) {
  const pos = [], idx = []; for (let j = 0; j <= up; j++) for (let i = 0; i <= round; i++) pos.push(i / round, j / up, 0); for (let j = 0; j < up; j++) for (let i = 0; i < round; i++) { const q = j * (round + 1) + i; idx.push(q, q + 1, q + round + 2, q, q + round + 2, q + round + 1); }
  const g = keep(new THREE.BufferGeometry()); geos.push(g); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('aFill', live(most, 4)); g.setAttribute('aSilk', live(most, 3));
  const mesh = new THREE.InstancedMesh(g, mat(G.BALLOON_VERT, G.BALLOON_FRAG, { side: THREE.DoubleSide }), most); mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(mesh); const M = new THREE.Matrix4();
  return {
    mesh, set count(n) { mesh.count = Math.min(n, most); },
    /** full 0..1.1, light 0..2, silk 0..3: which pair of colours, wish: colour of the light it waits for, if any */
    put(i, x, y, z, size, full, light, silk, wish) { mesh.setMatrixAt(i, M.makeScale(size, size, size).setPosition(x, y, z)); g.attributes.aFill.setXYZW(i, full, light, silk, i * 0.37 % 1); g.attributes.aSilk.setXYZ(i, ...(wish || NONE)); },
    done() { mesh.instanceMatrix.needsUpdate = g.attributes.aFill.needsUpdate = g.attributes.aSilk.needsUpdate = true; },
  };
}
const NONE = [0, 0, 0];
