// Shadows of the lamps and of the moon. Lamps and islets stand elsewhere in every puzzle, but they do not move while it is played,
// so once per puzzle each lamp looks round itself (five small depth pictures), the moon looks down once, and then every corner of every
// model is asked what it can see. The answers go into two small textures that the vertex shader reads: soft shadows for the price of one look-up.
const WIDE = 1024, FACE = 256, NEAR = 0.35, REACH = 26;

/** moon: size of the moon's depth picture. */
export function makeShade({ THREE, renderer, U, moon: MOONMAP }) {
  const own = [], keep = (x) => { own.push(x); return x; };
  const depth = (w, h) => { const t = keep(new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType })); t.depthTexture = keep(new THREE.DepthTexture(w, h, THREE.UnsignedIntType)); return t; };
  const lampRT = depth(FACE * 5, FACE * 4), moonRT = depth(MOONMAP, MOONMAP); let seen = null; U.uMoonMap.value = moonRT.depthTexture;
  const black = keep(new THREE.ShaderMaterial({ vertexShader: 'void main() { vec4 w = vec4(position, 1.);\n#ifdef USE_INSTANCING\n w = instanceMatrix * w;\n#endif\n gl_Position = projectionMatrix * viewMatrix * modelMatrix * w; }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }', side: THREE.DoubleSide }));
  const T = Math.tan(46 * Math.PI / 180), cam = new THREE.PerspectiveCamera(92, 1, NEAR, REACH), sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 220), faces = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];
  // One dot per corner, drawn into the texel that belongs to it.
  const ask = keep(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { uBase: { value: 0 }, uRows: { value: 1 }, uWhere: { value: new THREE.Matrix4() }, uDepth: { value: lampRT.depthTexture }, uMoonDepth: { value: moonRT.depthTexture }, uMoonMat: U.uMoonMat, uLampPos: U.uLampPos, uLamps: U.uLamps, uMoonDir: U.uMoonDir },
    vertexShader: `uniform float uBase, uRows; uniform mat4 uWhere; out vec3 vP, vN;
      void main() { vec4 w = uWhere * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(uWhere) * normal); int at = int(uBase) + gl_VertexID; gl_PointSize = 1.; gl_Position = vec4((vec2(at & ${WIDE - 1}, at >> 10) + .5) / vec2(${WIDE}., uRows) * 2. - 1., 0., 1.); }`,
    fragmentShader: `precision highp float; precision highp sampler2D; in vec3 vP, vN; uniform sampler2D uDepth, uMoonDepth; uniform mat4 uMoonMat; uniform vec3 uLampPos[4], uMoonDir; uniform int uLamps;
      layout(location = 0) out vec4 oLamps; layout(location = 1) out vec4 oMoon;
      vec2 spiral(int i, float n) { float a = float(i) * 2.399963, r = sqrt((float(i) + .5) / n); return vec2(cos(a), sin(a)) * r; }
      float lamp(int k) {
        vec3 d = vP + vN * .06 - uLampPos[k]; if (length(d) > ${REACH - 1}.) return 1.; vec3 a = abs(d); float face, f; vec2 q;
        if (a.y > a.x && a.y > a.z) { if (d.y > 0.) return 1.; face = 4.; f = a.y; q = vec2(d.x, -d.z); }
        else if (a.x > a.z) { face = d.x > 0. ? 0. : 1.; f = a.x; q = vec2(d.x > 0. ? d.z : -d.z, d.y); }
        else { face = d.z > 0. ? 2. : 3.; f = a.z; q = vec2(d.z > 0. ? -d.x : d.x, d.y); }
        q = q / f / ${T.toFixed(5)} * .5 + .5; float open = 0.;
        for (int i = 0; i < 24; i++) { vec2 u = clamp(q + spiral(i, 24.) * .030, .004, .996); float z = texture(uDepth, vec2((u.x + face) / 5., (u.y + float(k)) / 4.)).r * 2. - 1.; float far = 2. * ${NEAR} * ${REACH}. / (${REACH}. + ${NEAR} - z * (${REACH}. - ${NEAR})); open += step(f - .10 - f * .015, far); }
        return open / 24.; }
      void main() {
        vec4 v = vec4(1.); for (int k = 0; k < 4; k++) if (k < uLamps) v[k] = lamp(k); oLamps = v;
        vec4 m = uMoonMat * vec4(vP + vN * .10, 1.); float open = 0.; for (int i = 0; i < 16; i++) open += step(m.z - .0016, texture(uMoonDepth, m.xy + spiral(i, 16.) * .0028).r); oMoon = vec4(open / 16. * smoothstep(-.2, .05, dot(vN, uMoonDir)));
      }`,
  }));
  const dots = new THREE.Points(new THREE.BufferGeometry(), ask), board = new THREE.Scene(), flat = new THREE.Camera(); dots.frustumCulled = false; board.add(dots); board.matrixWorldAutoUpdate = false;

  return {
    /** scene: everything that throws shadows. parts: [{ dots: geometry without index, base, where: Matrix4 }]. corners: how many in all. middle, size: what the moon looks at. */
    bake(scene, parts, corners, middle, size) {
      const rows = Math.ceil(corners / WIDE);
      if (!seen || seen.height < rows) { seen?.dispose(); seen = new THREE.WebGLRenderTarget(WIDE, rows, { count: 2, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); U.uSeen.value = seen.textures[0]; U.uSeenMoon.value = seen.textures[1]; }
      const was = scene.overrideMaterial; scene.overrideMaterial = black; renderer.setClearColor(0, 0);
      lampRT.scissorTest = true; const n = U.uLamps.value;
      for (let k = 0; k < n; k++) for (let i = 0; i < 5; i++) {
        lampRT.viewport.set(i * FACE, k * FACE, FACE, FACE); lampRT.scissor.copy(lampRT.viewport); renderer.setRenderTarget(lampRT); renderer.clear();
        cam.position.copy(U.uLampPos.value[k]); cam.up.set(0, i === 4 ? 0 : 1, i === 4 ? -1 : 0); cam.lookAt(cam.position.x + faces[i][0], cam.position.y + faces[i][1], cam.position.z + faces[i][2]); cam.updateMatrixWorld(); renderer.render(scene, cam);
      }
      sun.left = -size; sun.right = size; sun.top = size; sun.bottom = -size; sun.updateProjectionMatrix(); sun.position.copy(U.uMoonDir.value).multiplyScalar(110).add(middle); sun.up.set(0, 1, 0); sun.lookAt(middle); sun.updateMatrixWorld();
      renderer.setRenderTarget(moonRT); renderer.clear(); renderer.render(scene, sun); scene.overrideMaterial = was;
      ask.uniforms.uMoonMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(sun.projectionMatrix).multiply(sun.matrixWorldInverse); ask.uniforms.uRows.value = seen.height;
      renderer.setRenderTarget(seen); for (const p of parts) { dots.geometry = p.dots; ask.uniforms.uBase.value = p.base; ask.uniforms.uWhere.value.copy(p.where); ask.uniformsNeedUpdate = true; renderer.render(board, flat); }
      renderer.setRenderTarget(null);
    },
    megabytes: () => (FACE * FACE * 20 * 8 + MOONMAP * MOONMAP * 8 + (seen ? WIDE * seen.height * 8 : 0)) / 1048576,
    dispose() { own.forEach((x) => x.dispose()); seen?.dispose(); },
  };
}
