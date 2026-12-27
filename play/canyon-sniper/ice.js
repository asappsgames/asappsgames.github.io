// Ice that breaks: big blocks that belong together (glacier front, pillar), icicles and leaning seracs that can be shot down, and the splinters of all of them. Models: ice.bin (dev/canyon-sniper/gorge/ice.sh).
import * as THREE from 'three';
import { TAU, clamp, damp, rng } from './core.js';
import { SMOKE } from './fx.js';
import { POWDER } from './snow.js';

const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), S1 = new THREE.Vector3(), AX = new THREE.Vector3(1, 0, 0);

/** Snow instead of desert sand on a machine of metal.js: same shader, another colour for what lies on it, and more of it */
export function snowy(mat) {
  const was = 'alb = mix(alb, vec3(.60, .38, .23), sand * .55);';
  if (!mat.fragmentShader.includes(was)) console.warn('gorge: metal.js has changed, no snow on machines');
  mat.fragmentShader = mat.fragmentShader.replace(was, 'sand = smoothstep(.22, .55, sand + up * .30 * uSand); alb = mix(alb, vec3(.78, .84, .93), sand * .94);');
  return mat;
}

/** Blocks under one matrix: every block moves by itself. pieces: [null, { c, h }, ...]. bone(i, p, q): i moved by p from its place and turned by q */
/** whole: the same body before it cracked, shown until loosen(true) */
export function iceBlocks(core, own, place, geo, pieces, whole) {
  const n = pieces.length, uBone = { value: Array.from({ length: n * 2 }, (_, i) => new THREE.Vector4(0, 0, 0, i & 1)) }, uPivot = { value: pieces.map((p) => p ? new THREE.Vector4(...p.c, 1) : new THREE.Vector4()) };
  const turn = 'int b = int(aC.a * 255. + .5); vec4 bq = uBone[b * 2 + 1]; vec3 bc = uPivot[b].xyz, bp = uBone[b * 2].xyz; p = p - bc; p += 2. * cross(bq.xyz, cross(bq.xyz, p) + bq.w * p) + bc + bp;';
  const mat = place.landMat({ uQ: { value: geo.userData.q }, uBone, uPivot }, {}, `
    uniform vec4 uQ, uBone[${n * 2}], uPivot[${n}]; in vec4 aN, aC; in vec2 aU; out vec3 vP, vL, vU; out vec4 vN, vC;
    void main() {
      vec3 p = position * uQ.w + uQ.xyz, m = aN.xyz; vL = p; ${turn} m += 2. * cross(bq.xyz, cross(bq.xyz, m) + bq.w * m);
      float far = clamp(length(bp) * .07 + (1. - abs(bq.w)) * 3., 0., 1.);   // once it has moved, the baked light no longer holds
      vP = p; vN = vec4(m, aN.w); vC = vec4(mix(aC.r, .78, far), mix(aC.g, .12, far), aC.b, 1.); vU = vec3(mix(aU.x, .30, far), aU.y, far);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }
  `);
  mat.side = THREE.DoubleSide;
  const mesh = own.add(new THREE.Mesh(geo, mat)), depth = own.keep(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uQ: { value: geo.userData.q }, uBone, uPivot }, vertexShader: `uniform vec4 uQ, uBone[${n * 2}], uPivot[${n}]; in vec4 aC; void main() { vec3 p = position * uQ.w + uQ.xyz; ${turn} gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, fragmentShader: 'precision highp float; out vec4 o; void main() { o = vec4(1.); }'
  }));
  mesh.matrixAutoUpdate = false;
  const caster = (which) => {
    const c = new THREE.Mesh(geo, depth);
    c.frustumCulled = false;
    c.matrixAutoUpdate = false;
    return own.shadowOf(c, which);
  };
  const moves = caster(), rest = own.add(new THREE.Mesh(whole, place.landMat({ uQ: { value: whole.userData.q } }))), lies = own.shadowOf(core.shadow.caster(whole), 'still');
  rest.matrixAutoUpdate = false;
  moves.visible = mesh.visible = false;
  let there = true, loose = false;
  return {
    mesh, rest, mat, pieces, n,
    /** true: it breaks. From now on the blocks are drawn, and the small shadow map has them */
    loosen(yes) { loose = yes; this.see(true); core.shadow.stale = true; },
    show(yes) { there = yes; this.see(yes); core.shadow.stale = true; },
    /** once a picture: is it in it? */
    see(yes) { mesh.visible = yes && there && loose; rest.visible = yes && there && !loose; lies.visible = there && !loose; moves.visible = there && loose; },
    bone(i, p, q) {
      uBone.value[i * 2].set(p.x, p.y, p.z, 0);
      uBone.value[i * 2 + 1].set(q.x, q.y, q.z, q.w);
    },
    /** middle of block i now */
    at: (i, out) => { const b = uBone.value[i * 2], c = pieces[i].c; return out.set(c[0] + b.x, c[1] + b.y, c[2] + b.z); },
    reset() { for (let i = 0; i < n; i++) { uBone.value[i * 2].set(0, 0, 0, 0); uBone.value[i * 2 + 1].set(0, 0, 0, 1); } }
  };
}

/** splinters: broken blocks of blue ice that tumble, bounce and lie still */
export function createShards(G, own) {
  const { core, place, fx } = G, NS = 110, R = rng(91), fine = core.tier.mirror ? 3 : 2, kinds = [3, 4].map((seed) => {
    // a ball cut by planes, flat faces: broken ice. Coarser below high quality, like the stones in fx.js
    const r = rng(seed), g = new THREE.IcosahedronGeometry(1, fine), p = g.attributes.position, cuts = Array.from({ length: 9 }, () => { const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u); return [Math.cos(a) * s, u, Math.sin(a) * s, 0.34 + r() * 0.36]; });
    for (let i = 0; i < p.count; i++) {
      V1.fromBufferAttribute(p, i).normalize();
      let d = 1;
      for (const [x, y, z, h] of cuts) { const c = V1.x * x + V1.y * y + V1.z * z; if (c > 0) d = Math.min(d, h / c); }
      p.setXYZ(i, V1.x * d * 1.15, V1.y * d * 0.8, V1.z * d * 0.7);
    }
    g.computeVertexNormals();
    const n = p.count, o = own.keep(new THREE.BufferGeometry()), N = new Float32Array(n * 4), q = g.attributes.normal;
    for (let i = 0; i < n; i++) N.set([q.getX(i), q.getY(i), q.getZ(i), 1], i * 4);
    o.setAttribute('position', p.clone());
    o.setAttribute('aN', new THREE.BufferAttribute(N, 4));
    g.dispose();
    return o;
  }), mat = place.landMat({}, {}, /* glsl */`
    in vec4 aN; out vec3 vP, vL, vU; out vec4 vN, vC;
    void main() { vec4 w = instanceMatrix * vec4(position, 1.); vP = w.xyz; vL = position * 9. + instanceMatrix[0].xyz * 7.; vN = vec4(normalize(mat3(instanceMatrix) * aN.xyz), 1.); vC = vec4(.85, .10, .42, 1.); vU = vec3(.30, .85, 1.); gl_Position = projectionMatrix * viewMatrix * w; }
  `), sets = kinds.map((g) => {
    const m = new THREE.InstancedMesh(g, mat, NS);
    own.keep(m);
    m.instanceMatrix.array.fill(0);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.visible = false;
    own.add(m);
    m.count = 0;
    m.userData.tiny = true;
    return { m, next: 0, b: Array.from({ length: NS }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(), life: 0, smoke: 0 })) };
  });
  function shard(x, y, z, vx, vy, vz, size, life = 10) {
    const o = sets[R() < 0.5 ? 0 : 1], b = o.b[o.next];
    o.next = (o.next + 1) % NS;
    Object.assign(b, { on: true, life, smoke: size > 2.6 ? 0.05 : 0 });
    b.p.set(x, y, z);
    b.v.set(vx, vy, vz);
    b.w.set((R() - 0.5) * 9, (R() - 0.5) * 9, (R() - 0.5) * 9).multiplyScalar(1 / Math.sqrt(Math.max(size, 0.6)));
    b.q.set(R() - 0.5, R() - 0.5, R() - 0.5, R() - 0.5).normalize();
    b.s.set(size * (0.8 + R() * 0.5), size * (0.8 + R() * 0.5), size * (0.7 + R() * 0.6));
  }
  return {
    shard,
    /** n pieces and a puff of powder from p */
    burst(p, v, n, speed, size, life = 9) {
      n = Math.round(n * core.tier.many);
      for (let i = 0; i < n; i++) { const a = R() * TAU, s = speed * (0.25 + R() * 0.9); shard(p.x + (R() - 0.5) * size * 3, p.y + (R() - 0.5) * size * 3, p.z + (R() - 0.5) * size * 3, v.x + Math.cos(a) * s, v.y + (R() - 0.1) * speed * 0.8, v.z + Math.sin(a) * s, size * (0.35 + R() * R() * 1.3), life); }
    },
    step(w) {
      for (const o of sets) {
        let n = 0;      // only what flies or lies is drawn: the living ones are packed to the front
        for (let i = 0; i < NS; i++) {
          const b = o.b[i];
          if (b.on) {
            b.life -= w;
            b.v.y -= 9.81 * w;
            b.p.addScaledVector(b.v, w);
            const l = b.w.length();
            if (l > 1e-3) b.q.premultiply(Q1.setFromAxisAngle(V1.copy(b.w).multiplyScalar(1 / l), l * w));
            if (b.smoke && b.v.y < -6 && (b.smoke -= w) <= 0) {
              // puffs close enough to be one veil, not a string of beads
              b.smoke = Math.max(0.05, b.s.x * 0.9 / b.v.length());
              fx.blow(b.p.x, b.p.y, b.p.z, b.v.x * 0.5, b.v.y * 0.5, b.v.z * 0.5, b.s.x * 1.3, b.s.x * 1.6, 1.3, POWDER, { alpha: 0.26, drag: 1.0, heat: -0.8 });
            }
            const g = place.ground(b.p.x, b.p.z), r = b.s.y * 0.45;
            if (b.v.y < 0 && b.p.y < g + r && b.p.y > g - 26) { b.p.y = g + r; b.v.y *= -0.26; b.v.x *= 0.62; b.v.z *= 0.62; b.w.multiplyScalar(0.55); if (Math.abs(b.v.y) < 1.2) { b.v.y = 0; b.w.multiplyScalar(0.3); } }
            if (b.life <= 0 || b.p.y < -30) b.on = false;
          }
          if (b.on) o.m.setMatrixAt(n++, M1.compose(b.p, b.q, S1.copy(b.s).multiplyScalar(clamp(b.life * 1.5, 1e-4, 1))));
        }
        o.m.count = n;
        o.m.visible = n > 0;
        if (n) o.m.instanceMatrix.needsUpdate = true;
      }
    },
    clear() { for (const o of sets) { for (const b of o.b) b.on = false; o.m.count = 0; o.m.visible = false; } }
  };
}

// How the ice lets go (deaths.js): it always falls the same way and as fast, only what it takes along differs
const WAYS = { icicle: { heart: ['whole', 'comb'], side: ['screw'], top: ['ring'], low: ['comb'] }, serac: { heart: ['whole', 'slabs'], side: ['slabs'], top: ['powder'], low: ['slabs'] } };
/** Things of ice that hang or lean over the road until somebody shoots through their neck. list: [{ kind: 'icicle' | 'serac', model, s, q, y, turn, size }] */
export function createHanging(G, own, geo, shards, list) {
  const { core, place, fx, play, R } = G, mats = {}, dir = new THREE.Vector3();
  const matFor = (name) => mats[name] ||= place.landMat({ uQ: { value: geo[name].userData.q } }, {}, /* glsl */`
    uniform vec4 uQ; in vec4 aN, aC; in vec2 aU; out vec3 vP, vL, vU; out vec4 vN, vC;
    void main() { vec3 p = position * uQ.w + uQ.xyz; vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz; vL = p + modelMatrix[3].xzx * .37; vN = vec4(normalize(mat3(modelMatrix) * aN.xyz), 1.); vC = vec4(aC.rgb, 1.); vU = vec3(mix(.16, .52, smoothstep(2., -20., p.y)), 0., 1.); gl_Position = projectionMatrix * viewMatrix * w; }
  `);
  const items = list.map((d, i) => {
    const m = new THREE.Mesh(geo[d.model], matFor(d.model)), at = place.roadAt(d.s, d.q, d.y, new THREE.Vector3(), dir), out = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), c = core.shadow.caster(geo[d.model]);
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
    c.matrix = m.matrix;
    c.matrixWorld = m.matrixWorld;
    c.matrixWorldAutoUpdate = false;
    own.add(m);
    own.shadowOf(c);
    const box = geo[d.model].boundingBox, size = d.size || 1;
    // the outer side of the road: a serac leans and falls that way
    return { ...d, i, mesh: m, caster: c, at, out: out.multiplyScalar(-1), yaw: Math.atan2(-dir.x, -dir.z) + (d.turn || 0), size, low: at.y + box.min.y * size, state: 'on', t: 0, y: 0, v: 0, tilt: 0, w: 0, p: at.clone() };
  });
  const pose = (o) => {
    Q1.setFromAxisAngle(V1.set(0, 1, 0), o.yaw + (o.spin_ || 0));
    if (o.tilt) Q1.premultiply(M1Q.setFromAxisAngle(V2.set(o.out.z, 0, -o.out.x), o.tilt));
    o.mesh.matrix.compose(o.p, Q1, S1.setScalar(o.size));
    o.mesh.matrixWorld.copy(o.mesh.matrix);
  }, M1Q = new THREE.Quaternion();
  items.forEach(pose);
  return {
    items,
    /** seconds of the world from the hit until it reaches height y over the sea. An icicle drops, a serac leans over first */
    fallTime(o, y) {
      if (o.kind === 'serac') return 1.55 + Math.sqrt(Math.max(0, 2 * (o.at.y + 14 - y) / 12.5));
      return 0.12 + Math.sqrt(Math.max(0, 2 * (o.low - y) / 12.5));
    },
    /** the neck breaks */
    cut(o, dirB) {
      if (o.state !== 'on') return;
      const D = G.deaths, way = D.way(o.kind, WAYS[o.kind] || WAYS.icicle, D.last.t), s = D.side(D.last.t);
      Object.assign(o, { state: 'crack', t: 0, way, turn_: way === 'screw' ? 5.5 * s : 0 });
      V1.copy(o.at);
      if (o.kind === 'icicle') V1.y -= 1;
      shards.burst(V1, V2.copy(dirB).multiplyScalar(5), 12, 9, 0.8, 7);
      for (let i = 0; i < 9; i++) fx.blow(V1.x, V1.y, V1.z, (R() - 0.5) * 12, (R() - 0.3) * 6, (R() - 0.5) * 12, 1.4, 4.2, 2.4, POWDER, { heat: -0.6, drag: 1.5, alpha: 0.8 });
      for (let i = 0; i < 26; i++) fx.spark(V1.x, V1.y, V1.z, (R() - 0.5) * 22, R() * 12, (R() - 0.5) * 22, 0.5 + R() * 0.7, 0.05, 2);
      G.thud('gorge-crack', V1, 0.9, o.kind === 'serac' ? 0.7 : 1.05 + R() * 0.2);
      if (way === 'comb') {
        // it was the last thing that held the whole row: one after the other, away to both sides, the small ones let go as well
        for (let k = 1; k <= 9; k++) for (const e of [-1, 1]) D.after(0.10 + k * 0.11, () => { V1.copy(o.at).addScaledVector(V2.set(-o.out.z, 0, o.out.x), e * k * 3.4); V1.y += 2 + R() * 2; for (let i = 0; i < 2; i++) shards.shard(V1.x + (R() - 0.5) * 2, V1.y - i * 2, V1.z + (R() - 0.5) * 2, 0, -2 - R() * 3, 0, 0.9 + R() * 1.5, 7); if (k % 2) G.thud('gorge-crack', V1, 0.22, 1.5 + k * 0.06); });
      } else if (way === 'ring') {
        // struck where it is thickest it rings like a glass before it breaks
        G.thud('bell', V1, 0.55, 0.62); G.thud('bell', V1, 0.30, 0.93);
        for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; fx.spark(V1.x, V1.y - 3, V1.z, Math.cos(a) * 17, 1, Math.sin(a) * 17, 0.8, 0.07, 1); }
      } else if (way === 'slabs') for (let k = 0; k < 6; k++) D.after(0.25 + k * 0.22, () => { V1.set((R() - 0.5) * 16, 8 + R() * 30, (R() - 0.5) * 12).applyMatrix4(o.mesh.matrix); for (let i = 0; i < 3; i++) shards.shard(V1.x, V1.y, V1.z, o.out.x * 6 + (R() - 0.5) * 6, -1, o.out.z * 6 + (R() - 0.5) * 6, 1.6 + R() * 2.6, 9); });
      else if (way === 'powder') for (let k = 0; k < 9; k++) D.after(k * 0.12, () => { for (let i = 0; i < 5 * core.tier.many; i++) { V1.set((R() - 0.5) * 22, 42 - k * 4, (R() - 0.5) * 16).applyMatrix4(o.mesh.matrix); fx.blow(V1.x, V1.y, V1.z, o.out.x * 7, -5 - R() * 5, o.out.z * 7, 4, 8, 3, POWDER, { heat: -0.6, drag: 0.7, alpha: 0.85 }); } });
    },
    /** land(o): called where its tip has come to hitY(o), returns true when it met something there */
    step(w, hitY, land) {
      for (const o of items) {
        if (o.state === 'on' || o.state === 'gone') continue;
        o.t += w;
        if (o.kind === 'serac') {
          // it leans over like a felled tree, then it falls, turning
          if (o.tilt < 0.9 && o.y === 0) { o.w += (0.10 + 1.5 * Math.sin(o.tilt + 0.12)) * w; o.tilt += o.w * w; }
          else { o.v += 12.5 * w; o.y -= o.v * w; o.tilt += o.w * 0.75 * w; o.p.copy(o.at).addScaledVector(o.out, -o.y * 0.055).setY(o.at.y + o.y); }
          if (R() < 0.5 * core.tier.many) { V1.set((R() - 0.5) * 20, R() * 40, (R() - 0.5) * 20).applyMatrix4(o.mesh.matrix); fx.blow(V1.x, V1.y, V1.z, o.out.x * 3, -o.v * 0.4, o.out.z * 3, 3, 5, 2.4, POWDER, { heat: -0.6, drag: 0.8, alpha: 0.7 }); }
        } else if (o.t > 0.12) {
          o.v += 12.5 * w;
          o.y -= o.v * w;
          o.p.copy(o.at).setY(o.at.y + o.y);
          o.spin_ = (o.spin_ || 0) + (o.turn_ || 0) * w;
          if (R() < 0.3) fx.blow(o.p.x, o.p.y - 4, o.p.z, 0, -o.v * 0.3, 0, 1.6, 2.6, 1.6, POWDER, { heat: -0.6, drag: 1.2, alpha: 0.5 });
        }
        pose(o);
        const tip = o.kind === 'serac' ? o.p.y + 6 * Math.cos(o.tilt) - 14 * Math.sin(Math.min(o.tilt, 1.57)) : o.low + o.y;
        if (o.state === 'crack' && tip < hitY(o)) { o.state = 'low'; if (land(o, true)) this.shatter(o, tip); }
        if (o.state !== 'gone' && tip < place.RY + 0.5) { land(o, false); this.shatter(o, place.RY); }
      }
    },
    shatter(o, y) {
      const big = o.kind === 'serac';
      o.state = 'gone';
      V1.copy(o.p).setY(y + (big ? 6 : 4));
      if (big) V1.addScaledVector(o.out, 6);
      shards.burst(V1, V2.set(0, big ? 4 : 2, 0).addScaledVector(o.out, big ? 7 : 2), big ? 50 : 26, big ? 26 : 19, big ? 3.2 : 1.9, 12);
      for (let i = 0; i < (big ? 34 : 13) * core.tier.many; i++) { const a = R() * TAU, s = big ? 16 : 9; fx.blow(V1.x + Math.cos(a) * s * 0.5, V1.y - 2 + R() * (big ? 9 : 5), V1.z + Math.sin(a) * s * 0.5, Math.cos(a) * s * (0.5 + R()), 2 + R() * (big ? 11 : 6), Math.sin(a) * s * (0.5 + R()), big ? 6 : 3, big ? 10 : 6, 3.4 + R() * 2, POWDER, { heat: -0.7, drag: 1.0, alpha: 0.85, rise: -1 }); }
      for (let i = 0; i < 40; i++) fx.spark(V1.x, V1.y, V1.z, (R() - 0.5) * 40, R() * 24, (R() - 0.5) * 40, 0.7 + R(), 0.09, 2);
      G.thud('gorge-shatter', V1, big ? 1 : 0.75, big ? 0.62 : 1 + R() * 0.15);
      G.kick(big ? 1.6 : 0.5, R() - 0.5);
    },
    look(visible) { for (const o of items) { o.mesh.visible = o.state !== 'gone' && core.seen(V3.copy(o.p).add(V1.set(0, o.kind === 'serac' ? 22 : -13, 0)), o.kind === 'serac' ? 30 : 18, G.gun.glass()); o.caster.visible = o.state !== 'gone'; } },
    reset(gone) { for (const o of items) { Object.assign(o, { state: gone?.(o) ? 'gone' : 'on', t: 0, y: 0, v: 0, tilt: 0, w: 0, spin_: 0 }); o.p.copy(o.at); pose(o); } }
  };
}
