// The photo mode: time stands still, and the player looks for a picture. Far away a pull turns the view round the middle of the bay; the nearer one comes, the more it takes the bay itself along, so that every lamp can be
// looked at from close by. The camera never goes under water or into stone: it climbs over whatever stands there. Nothing in here touches the puzzle; when it is over, the camera is back where it was, to the last digit.
import { clamp, damp, ease } from './tools.js';

const MIDDLE = 2.6, NEAREST = 7.5, AWAY = 1.22, STEEP = -0.98, FLAT = -0.045;           // height one looks at, metres to it at least, how many times further than usual at most, and how steep and how flat one may look

/** game: { place, eye, lay, look(pose) } (game.js) */
export function makePhoto(game) {
  let on = false, was = null, glass = null, home = null, at = null, want = null, blocks = [], room = null, side = 0.7;

  /** What stands in the way: round blocks (place.js), and the still land, which has a map of its own (land.js). */
  function survey() { const { place, lay } = game; room = place.survey(lay.kind); blocks = place.blocks(); side = place.id === 'sound' ? 0.55 : 0.7; }                     // sound: there the northern light has its end
  const ground = (x, z) => { let y = (game.place.sea || 0) + 1.3; const h = room.near(x, z, 1.5); if (h > 0) y = Math.max(y, h + 1.4); for (const [bx, bz, r, top] of blocks) { const d = Math.hypot(x - bx, z - bz) - r; if (d < 2.2) y = Math.max(y, top + 1.3 - 2.4 * ease(d / 2.2) * (d > 0 ? 1 : 0)); } return y; };

  function open() {
    const { eye: p, lay } = game, sp = Math.sin(p.pitch), cp = Math.cos(p.pitch), far = clamp(sp < -0.04 ? (MIDDLE - p.y) / sp : 60, 18, 75); was = { ...p }; glass = { w: p.w, h: p.h, f: p.f }; survey(); const xs = lay.things.map((t) => t.x), zs = lay.things.map((t) => t.z), [, , sz] = lay.plan.source;
    home = { x: p.x - Math.sin(p.yaw) * cp * far, y: p.y + sp * far, z: p.z - Math.cos(p.yaw) * cp * far, yaw: p.yaw, pitch: p.pitch, d: far, box: [Math.min(...xs) - 9, Math.max(...xs) + 9, sz + 4, Math.max(...zs) + 5] }; at = { ...home }; want = { ...home };
  }
  function shoot() {
    const cp = Math.cos(at.pitch), x = at.x + Math.sin(at.yaw) * cp * at.d, z = at.z + Math.cos(at.yaw) * cp * at.d; let y = at.y - Math.sin(at.pitch) * at.d, pitch = at.pitch; const low = ground(x, z); if (low > y) { y = low; pitch = Math.atan2(at.y - y, Math.hypot(x - at.x, z - at.z)); }
    game.look({ ...was, ...glass, x, y, z, yaw: at.yaw, pitch }); game.place.trim();
  }
  return {
    get on() { return on; },
    set(yes) { if (!!yes === on || !game.place || !game.eye) return; on = !!yes; if (on) open(); else { game.look(was); game.place.trim(); } },
    /** The window has another size (a tablet was turned): only the lens changes, nothing is laid out anew. As much is seen as before, at the sides instead of above and below. */
    lens(w, h) { if (!on) return; glass = { w, h, f: glass.f * Math.sqrt(w / glass.w * h / glass.h) }; shoot(); },
    /** The player pulls the picture along by so many pixels. */
    move(dx, dy) {
      if (!on) return; const near = ease(clamp((1 - want.d / home.d) / 0.7)), turn = (1 - 0.72 * near) * 2.0 / Math.min(glass.w, glass.h), k = want.d / glass.f * near, c = Math.cos(want.yaw), s = Math.sin(want.yaw), reach = Math.max(0.35, -Math.sin(want.pitch));
      want.yaw = clamp(want.yaw - dx * turn, home.yaw - side, home.yaw + side); let tilt = -dy * turn; if (tilt < 0 && want.y > home.y) { const down = Math.min(want.y - home.y, -tilt * want.d); want.y -= down; tilt += down / want.d; }          // first down again from where one has looked up to
      const over = want.pitch + tilt - FLAT; if (over > 0) want.y = Math.min(home.y + 13, want.y + over * want.d); want.pitch = clamp(want.pitch + tilt, STEEP, FLAT);
      want.x = clamp(want.x - c * dx * k - s * dy * k / reach, home.box[0], home.box[1]); want.z = clamp(want.z + s * dx * k - c * dy * k / reach, home.box[2], home.box[3]);
    },
    /** 1.1: a tenth closer. */
    zoom(k) { if (on && k > 0) want.d = clamp(want.d / k, NEAREST, home.d * AWAY); },
    step(dt) { for (const n of ['x', 'y', 'z', 'yaw', 'pitch', 'd']) at[n] = Math.abs(want[n] - at[n]) < 1e-5 ? want[n] : damp(at[n], want[n], 13, dt); shoot(); },
  };
}
