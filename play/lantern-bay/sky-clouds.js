// The sea of clouds: about two hundred cards, far ones first, each with one of eight clouds on it. The pictures know how a cloud looks lit from behind, from above and from the side
// (dev/lantern-bay/sky/clouds.py), so the same cards do for blue dawn, for sunrise, and for the warm light that beams throw on them. Drawn in one go; the wind moves them in the vertex shader.
import { SEA } from './sky-plan.js';
import { random } from './tools.js';

const MOST = 420, TALL = [2.0, 1.62, 2.15, 1.78, 2.1, 1.5, 1.4, 1.6];                 // how high each cloud is in its picture, against half its width of 3.2

export function makeClouds({ THREE, painter: { U }, keep, mat, scene, G, geos }, picture) {
  const t = keep(new THREE.Texture(picture)); t.flipY = picture instanceof Image; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; t.needsUpdate = true; U.uPuffs = { value: t };
  const g = keep(new THREE.InstancedBufferGeometry()), A = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4), C = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, 1, 2, 0, -1, 2, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 5, 5, 2, 3, 5, 3, 4]); g.setAttribute('iA', A); g.setAttribute('iB', B); g.setAttribute('iC', C); g.instanceCount = 0; geos.push(g);
  const m = new THREE.Mesh(g, mat(G.PUFF_VERT, G.PUFF_FRAG, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.renderOrder = 8; m.frustumCulled = false; scene.add(m);

  return {
    get count() { return g.instanceCount; },
    /** wide: which composition. seed: other clouds for every puzzle. storm: thunderheads on the horizon. */
    arrange(wide, seed, storm = false) {
      const r = random(seed * 401 + (wide ? 3 : 0)), list = [], slope = wide ? 0.58 : 0.29, eye = 32;            // slope: half the width of the picture for every step away from the eye (with room for the wind)
      const add = (x, z, w, kind, high, y, X, speed, tower = 0) => list.push([x, y, z, w, kind + (r() < 0.5 ? 8 : 0), high, r(), speed, X, tower]);
      let z = 20; while (z > -150) {                                                       // from row to row: closer together near the eye, wider apart and larger far away
        const far = Math.max(0, (-z - 26) / 120), w = 6.0 + 15 * far ** 1.1 + r() * 1.6, X = Math.max(13, (eye - z) * slope) + w * 1.4, n = Math.max(3, Math.round(2 * X / (w * (z > -30 ? 1.22 : 1.10))));
        for (let i = 0; i < n; i++) { let k = Math.floor(r() * 8); const q = w * (0.82 + 0.36 * r()), top = z > -24 ? -2.1 : z > -44 ? -1.2 : 3 + far * 6; let high = 0.80 + 0.35 * r(); high = Math.min(high, (top - SEA + 0.35) / (TALL[k] * q / 3.2)); if (high < 0.5) { k = 6 + Math.floor(r() * 2); high = 0.62; } add(-X + (i + 0.5 + (r() - 0.5) * 0.7) / n * 2 * X, z + (r() - 0.5) * w * 0.35, q, k, high, SEA - 0.35 - 0.3 * r(), X, 0.10 + 0.05 * r()); }
        z -= w * (z > -30 ? 0.50 : 0.62) * (wide ? 1 : 1.14);                      // phones: every row is an eighth farther from the next, nobody sees a gap
      }
      for (let i = 0; i < (wide ? 13 : 9); i++) { // the great towers on the horizon stand aside for the sun
        const X = wide ? 190 : 105; let x = -X + (i + 0.5 + (r() - 0.5) * 0.6) / (wide ? 13 : 9) * 2 * X; const mid = Math.abs(x + 38) / X, w = (26 + 30 * r()) * (0.55 + 0.75 * Math.min(1, mid * 1.6)); add(x, -215 - 40 * r(), w, [0, 2, 4, 3][Math.floor(r() * 4)], (1.05 + 0.35 * r() * Math.min(1, mid * 2)) * (storm ? wide ? 1.5 : 1.15 : 1), SEA - 4, X + w, 0.25, 1); }
      list.sort((a, b) => a[2] - b[2]); if (list.length > MOST) list.splice(0, list.length - MOST);            // far ones first; too many: leave out the farthest
      list.forEach((c, i) => { A.setXYZW(i, c[0], c[1], c[2], c[3]); B.setXYZW(i, c[4], c[5], c[6], c[7]); C.setXY(i, c[8], c[9]); }); A.needsUpdate = B.needsUpdate = C.needsUpdate = true; g.instanceCount = list.length;
    },
  };
}
