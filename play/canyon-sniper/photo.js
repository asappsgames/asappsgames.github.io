// The photo mode: the world stands still, the menus are gone, and the player looks for a picture. Turning goes around what lies in the middle, or, if that is far away, on the spot; coming closer and going back goes along the view.
// No wall is crossed: the map of heights says where the ground is, and before every step the camera feels its way: a tiny picture of the world in the direction it is about to go, of which only the distances count.
// Nothing in here touches the mission. photo(false) puts the camera and the picture back as they were.
import * as THREE from 'three';
import { RAD, clamp, sstep } from './core.js';
import { DEPTH_GLSL } from './post.js';

const N = 16, FAR = 6000, KEEP = 2, FEEL = 64;      // points of the depth picture, metres it can tell, metres to everything; size of the picture it feels with

/** show(): chooses what is in the picture and gathers it, without time going on. show(true): with the rifle, if it was there */
export function createPhoto(G, show) {
  const { S, core, FX, post, reduced } = G, { cam, view, renderer } = core, V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), DIR = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), YUP = new THREE.Vector3(0, 1, 0), M1 = new THREE.Matrix4();
  const at = { eye: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, D: 100, sx: 0, sy: 0 }, want = { yaw: 0, pitch: 0, zoom: 0 }, from = { D: 100, room: 2 }, points = Array.from({ length: N * N }, () => new THREE.Vector3(0, 0, -FAR));
  let feelRt = null, was = null, seenRt = null, seenMat = null, moved = false, sized = false;
  const px = new Uint8Array(N * N * 4);

  // ---------------------------------------------------------------- where the camera is, as a place and two angles
  const dirOf = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const turnOf = (yaw, pitch, out) => { dirOf(yaw, pitch, V2); return out.setFromRotationMatrix(M1.lookAt(V1.set(0, 0, 0), V2, YUP)); };
  function place() {
    cam.position.copy(at.eye);
    turnOf(at.yaw, at.pitch, cam.quaternion).multiply(Q1.setFromAxisAngle(Z, at.roll));
    cam.up.set(0, 1, 0);
    cam.shift.x = at.sx;
    cam.shift.y = at.sy;
  }
  /** height over the ground. A place may have a floor of its own for the camera (the sea of clouds): it counts for whoever starts above it */
  let floor = -1e9;
  const room = (p) => p.y - Math.max(G.place.ground(p.x, p.z), floor);

  // ---------------------------------------------------------------- distances
  /** fills points with what a picture with depth shows, seen with the camera as it stands */
  function measure(rt = post.target) {
    if (!seenRt) {
      seenRt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false });
      seenMat = core.base.post(DEPTH_GLSL + `
        uniform vec2 uRes;
        void main() {
          float d = 1e9; for (int i = 0; i < 9; i++) { vec2 q = (floor(vUv * ${N}.) + .5 + (vec2(i % 3, i / 3) - 1.) * .32) / ${N}.; d = min(d, eyeDepth(ivec2(q * uRes))); }
          vec3 p = fract(min(d / ${FAR}., .99999) * vec3(1., 255., 65025.)); p.xy -= p.yz / 255.; o = vec4(p, 1.);
        }
      `, { ...post.DEPTH, uRes: { value: new THREE.Vector2() } });
    }
    const old = renderer.getRenderTarget(), depth = post.DEPTH.uDepth.value;
    seenMat.uniforms.uDepth.value = rt.depthTexture;
    seenMat.uniforms.uRes.value.set(rt.width, rt.height);
    seenMat.uniforms.uDep.value.x = cam.near;
    seenMat.uniforms.uDep.value.y = cam.far;
    core.pass(seenMat, seenRt);
    post.DEPTH.uDepth.value = depth;
    renderer.readRenderTargetPixels(seenRt, 0, 0, N, N, px);
    renderer.setRenderTarget(old);
    const h = Math.tan(cam.fov * RAD / 2), w = h * cam.aspect;
    for (let i = 0; i < N * N; i++) {
      const d = (px[i * 4] / 255 + px[i * 4 + 1] / 65025 + px[i * 4 + 2] / 16581375) * FAR, x = ((i % N + 0.5) / N * 2 - 1 - cam.shift.x) * w * d, y = (((i / N | 0) + 0.5) / N * 2 - 1 + cam.shift.y) * h * d;
      points[i].set(x, y, -d);      // in front of the camera, metres
    }
  }
  /** distance to what lies in the middle: the nearest thing there that is not just an edge */
  function middle() {
    const l = [];
    for (let y = N / 2 - 2; y < N / 2 + 2; y++) for (let x = N / 2 - 2; x < N / 2 + 2; x++) l.push(-points[y * N + x].z);
    l.sort((a, b) => a - b);
    return l[4];
  }
  /** how much of this step may the camera go (0 .. 1)? It looks along it: nothing may come nearer than KEEP, except what it moves away from */
  function clear(step) {
    const l = step.length();
    if (l < 1e-5) return 1;
    feelRt ||= new THREE.WebGLRenderTarget(FEEL, FEEL, { depthBuffer: true, depthTexture: new THREE.DepthTexture(FEEL, FEEL, THREE.UnsignedIntType) });
    const { fov, near, aspect } = cam, sx = cam.shift.x, sy = cam.shift.y, q = cam.quaternion.clone(), p0 = cam.position.clone();
    cam.position.copy(at.eye);
    cam.quaternion.setFromRotationMatrix(M1.lookAt(V1.set(0, 0, 0), step, Math.abs(step.y) > l * 0.98 ? Z : YUP));
    Object.assign(cam, { fov: 100, near: 0.25, aspect: 1 });
    cam.shift.x = cam.shift.y = 0;
    show();
    renderer.setRenderTarget(feelRt);
    renderer.clear(true, true, false);
    renderer.render(core.world, cam);
    measure(feelRt);
    Object.assign(cam, { fov, near, aspect });
    cam.shift.x = sx;
    cam.shift.y = sy;
    cam.quaternion.copy(q);
    cam.position.copy(p0);
    let far = l;
    for (const p of points) {
      // a tube along the way: where does it touch this point first?
      const side = Math.hypot(p.x, p.y), ahead = -p.z;
      if (side < KEEP) far = Math.min(far, ahead - Math.sqrt(KEEP * KEEP - side * side));
    }
    return clamp(far / l, 0, 1);
  }
  /** goes there, or as far as it may: over the ground it climbs, before a wall it stops */
  function go(to) {
    const step = to.clone().sub(at.eye), n = Math.max(1, Math.ceil(step.length() / 1.5)), p = at.eye.clone(), last = p.clone(), need = Math.min(from.room, Math.max(room(p), 0.3)), part = clear(step);
    if (part < 0.02) return false;
    step.multiplyScalar(part / n);
    for (let i = 0; i < n; i++) {
      p.add(step);
      const low = need - room(p);
      if (low > 0) { if (low > 1.2 + step.length() * 2) { at.eye.copy(last); return i > 0; } p.y += low; }
      last.copy(p);
    }
    at.eye.copy(last);
    return true;
  }

  // ---------------------------------------------------------------- beginning, a picture, the end
  const off = { uSc: 'x', uStreak: 'z', uCone: 'w', uLight: 'w' }, flat = ['uAim', 'uFade', 'uDof'];
  function open() {
    const glass = G.gun.glass();
    was = { p: cam.position.clone(), q: cam.quaternion.clone(), up: cam.up.clone(), fov: cam.fov, near: cam.near, x: cam.shift.x, y: cam.shift.y, sc: S.sc, fx: [...Object.entries(off).map(([k, a]) => [FX[k].value, a, FX[k].value[a]]), ...flat.map((k) => [FX[k], 'value', FX[k].value])] };
    for (const [o, k] of was.fx) o[k] = 0;
    S.sc = 0;
    at.eye.copy(cam.position);
    DIR.set(0, 0, -1).applyQuaternion(cam.quaternion);
    at.yaw = Math.atan2(DIR.x, -DIR.z);
    at.pitch = Math.asin(clamp(DIR.y, -1, 1));
    // what is left of the turn when both angles are taken away: how far the camera leaned
    turnOf(at.yaw, at.pitch, Q1).invert().multiply(cam.quaternion);
    at.roll = 2 * Math.atan2(Q1.z, Q1.w);
    at.sx = cam.shift.x;
    at.sy = cam.shift.y;
    cam.near = 1.2;
    sized = false;
    if (glass) {
      // through the scope: the glass goes away, so the camera flies to where the same piece of the world fills the picture
      const f = S.focus?.on ? S.focus : null, far = f?.dist || S.rangeS || 600, end = at.eye.clone().addScaledVector(DIR, far);
      cam.fov = view.tall ? 52 : 42;
      let D = clamp(far * Math.tan(glass) / Math.tan(cam.fov * RAD / 2) * 1.15, Math.max(14, (f?.r || 3) * 3), far);
      while (room(at.eye.copy(end).addScaledVector(DIR, -D)) < 3 && D < far) D = Math.min(far, D * 1.15);
      at.D = D;
      at.sx = at.sy = 0;
      sized = true;
    }
    floor = -1e9;
    if (G.place.photoFloor < at.eye.y) floor = G.place.photoFloor;
    from.D = at.D;
    from.back = S.cam === 'eye' && !glass ? 1 : 1.6;      // behind the rifle nobody has built the land
    from.room = clamp(room(at.eye) * 0.9, 0.4, 3);
    Object.assign(want, { yaw: 0, pitch: 0, zoom: 0 });
    moved = false;
    place();
    show();
  }
  function close() {
    for (const [o, k, v] of was.fx) o[k] = v;
    S.sc = was.sc;
    cam.position.copy(was.p);
    cam.quaternion.copy(was.q);
    cam.up.copy(was.up);
    cam.fov = was.fov;
    cam.near = was.near;
    cam.shift.x = was.x;
    cam.shift.y = was.y;
    was = null;
    show(true);
  }
  return {
    get on() { return !!was; },
    set(yes) {
      if (!!yes === !!was || !G.mission) return;
      if (yes) open(); else close();
    },
    /** pixels: like a finger that takes hold of the picture */
    move(dx, dy) {
      if (!was) return;
      const near = 1 - sstep(180, 420, at.D), k = (1 - near) * cam.fov * RAD / view.H + near * 200 * RAD / Math.min(760, view.W, view.H);
      want.yaw -= dx * k;
      want.pitch += dy * k;
      moved = true;
    },
    /** how much larger the middle gets: 1.1 is a tenth closer, 0.9 a tenth farther away */
    zoom(k) {
      if (!was || !(k > 0)) return;
      want.zoom += Math.log(k);
      moved = true;
    },
    /** where the small shadow map belongs: around what one looks at */
    shadow(where, r) {
      const p = dirOf(at.yaw, at.pitch, V1).multiplyScalar(at.D).add(at.eye), R = clamp(at.D * 0.6, 40, 170);
      if (p.distanceTo(where) < r * 0.6 && r < R * 2) return r;
      where.copy(p);
      return R;
    },
    /** after a picture has been drawn */
    drawn() { if (was) { measure(); if (!sized || at.D > 420) { at.D = clamp(middle(), 5, 2500); if (!sized) from.D = at.D; sized = true; } } },
    step(dt) {
      const e = 1 - Math.exp(-dt * (reduced ? 30 : 13)), yaw = want.yaw * e, zoom = want.zoom * e;
      let pitch = want.pitch * e;
      want.yaw -= yaw;
      want.pitch -= pitch;
      want.zoom -= zoom;
      // the leaning of a film camera and the shift beside the text go away
      const c = Math.exp(-dt * 5);
      at.sx *= c;
      at.sy *= c;
      if (moved) at.roll *= c;
      if (Math.abs(yaw) + Math.abs(pitch) > 1e-6) {
        const near = 1 - sstep(180, 420, at.D), P = dirOf(at.yaw, at.pitch, new THREE.Vector3()).multiplyScalar(at.D).add(at.eye);
        pitch = clamp(at.pitch + pitch, -85 * RAD, (near > 0.5 ? 25 : 60) * RAD) - at.pitch;
        const to = P.clone().addScaledVector(dirOf(at.yaw + yaw, at.pitch + pitch, V2), -at.D).lerp(at.eye, 1 - near);
        if (near < 0.01 || go(to)) {
          if (near > 0.99) {
            // it may have climbed over a stone: it still looks at the same thing
            DIR.copy(P).sub(at.eye);
            at.D = DIR.length();
            at.yaw = Math.atan2(DIR.x, -DIR.z);
            at.pitch = Math.asin(clamp(DIR.y / at.D, -1, 1));
          } else { at.yaw += yaw; at.pitch += pitch; }
        } else want.yaw = want.pitch = 0;
      }
      if (Math.abs(zoom) > 1e-6) {
        const D = clamp(at.D * Math.exp(-zoom), 3.5, from.D * from.back), old = at.eye.clone(), way = at.D - D;
        if (go(at.eye.clone().addScaledVector(dirOf(at.yaw, at.pitch, DIR), way))) at.D = Math.max(3, at.D - old.distanceTo(at.eye) * Math.sign(way));
        else want.zoom = 0;
      }
      place();
      show();
    },
    dispose() { seenRt?.dispose(); feelRt?.depthTexture.dispose(); feelRt?.dispose(); },
  };
}
