// Lotus flowers that open: many of one kind in one drawing. The petals are bent in the vertex shader (LOTUS_VERT in lagoon-shaders.js), so a flower costs one matrix and four numbers a frame.

/** rows: [[row 0 inner .. 1 outer, petals], ...], across and along: how finely each petal is cut. defines: LAMP or DULL for the shader. */
export function makeLotus({ THREE, geos, keep, live, scene, mat, G }, most, rows, across, along, seed = 1, defines = {}) {
  const pos = [], pet = [], idx = []; let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  rows.forEach(([row, n], k) => {
    const turn = rnd() * 6.28; for (let i = 0; i < n; i++) {
      const o = pos.length / 3, az = turn + (i + (rnd() - 0.5) * 0.18) / n * Math.PI * 2, r = rnd();
      for (let j = 0; j <= along; j++) for (let a = 0; a <= across; a++) { pos.push(a / across * 2 - 1, (j / along) ** 0.92, row); pet.push(az, r, k); }
      for (let j = 0; j < along; j++) for (let a = 0; a < across; a++) { const q = o + j * (across + 1) + a; idx.push(q, q + 1, q + across + 2, q, q + across + 2, q + across + 1); }
    }
  });
  const g = keep(new THREE.BufferGeometry()); geos.push(g); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPetal', new THREE.Float32BufferAttribute(pet, 3)); g.setAttribute('aBloom', live(most, 4)); g.setIndex(idx);
  const mesh = new THREE.InstancedMesh(g, mat(G.LOTUS_VERT, G.LOTUS_FRAG, { side: THREE.DoubleSide }, defines), most); mesh.count = 0; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(mesh);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  return {
    mesh, get count() { return mesh.count; }, set count(n) { mesh.count = Math.min(n, most); },
    /** i: the place in the drawing. open 0..1.1, light 0..2, hue 0..1: the shade of pink. id: which flower it is, when it does not keep its place. */
    put(i, x, y, z, size, turn, open, light, hue = 0.3, lean = 0, id = i) { if (i >= most) return; mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, turn).multiply(Q2.setFromAxisAngle(X, lean)), S.setScalar(size))); g.attributes.aBloom.setXYZW(i, open, light, hue, id * 0.37 % 1); },
    done() { mesh.instanceMatrix.needsUpdate = g.attributes.aBloom.needsUpdate = true; },
  };
}
/** A flower that opens has weight: a soft spring that goes a little too far and settles. b: { open, vel } */
export function unfold(b, goal, dt, stiff = 9, damping = 4.2) { const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n; for (let i = 0; i < n; i++) { b.vel += ((goal - b.open) * stiff - b.vel * damping) * h; b.open += b.vel * h; } if (b.open < 0) { b.open = 0; b.vel = Math.max(b.vel, 0); } return b.open; }
