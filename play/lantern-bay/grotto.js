// Bay 7, the Echo grotto: a cave by the sea with a hole in its roof. Moonlight falls through it on a great crystal, and that is the light of this bay. Black still water doubles everything.
// New here are twin shells (shells.js): light that goes into one comes out of the other. When all lamps burn the shells sing one after the other, the pools of the stair fill with light, a wave runs over the roof and thousands of
// glow-worms (grotto-roof.js) turn it into a night sky, above and below. Something large and gentle passes under the water (grotto-life.js). After the last puzzle it rises.
import { PLANS } from './plan.js';
import { MARKS } from './grotto-marks.js';
import { grottoShaders } from './grotto-shaders.js';
import { shaders } from './shaders.js';
import { makePanes } from './colour.js';
import { NOTE, PAIRS, makeShells } from './shells.js';
import { makeRoof } from './grotto-roof.js';
import { makeLife } from './grotto-life.js';
import { SOFT } from './fx.js';
import { clamp, damp, ease, lin, random } from './tools.js';

const GOLD = lin('#ffe3b0'), WARM = lin('#ffb877'), CHORD = [1, 5 / 4, 3 / 2, 2, 5 / 2, 3];
/** The night tide: puzzle by puzzle the moon goes away from the hole and the sea rises; in the end only what glows by itself is left. dim: 0 moonlight .. 1 none; tide: how much higher the water stands. */
const NIGHT = (n) => ({ dim: clamp(0.30 + 0.70 * (n - 1) / 12), tide: 0.10 + 0.24 * (n - 1) / 19 }), hour = (level) => (level.mood === 'tide' ? NIGHT(+(/\d+$/.exec(level.id)?.[0] ?? 21) - 20) : { dim: 0, tide: 0 });

export default {
  dry: ['mirror_pinion', 'shell_foot', 'shell_fork', 'whirl_ring', 'whirl_left'], id: 'grotto', plan: PLANS.grotto, file: 'grotto.bin', split: true, moonlight: [-0.34, 0.62, -0.62], air: 'grotto', music: 'music-grotto',
  look: { // from the last blue of the evening to deep night
    nights: [{ haze: [.0100, .0190, .0440], mid: [.0140, .0200, .0560], top: [.0090, .0105, .0330] }, { haze: [.0070, .0165, .0390], mid: [.0085, .0180, .0470], top: [.0055, .0090, .0270] }, { haze: [.0062, .0170, .0350], mid: [.0070, .0185, .0400], top: [.0048, .0095, .0240] }, { haze: [.0085, .0140, .0380], mid: [.0115, .0150, .0480], top: [.0075, .0080, .0290] }],
    moon: [.50, .64, .86], core: [1, 0.95, 0.80], beam: lin('#ffd7a0'), gold: GOLD, warm: WARM, asleep: [0.45, 0.68, 1.0], halves: [lin('#ffd2a4'), lin('#ffe4b8'), lin('#ffeed0')], lamps: [lin('#ffc98a'), lin('#ffc078'), lin('#ffcd96'), lin('#ffc684')],
    spectrum: [[1, 0.35, 0.3], [1, 0.75, 0.25], [0.35, 1, 0.6], [0.2, 0.7, 1], [0.75, 0.4, 1]],
  },
  moods: { tide: { nights: [{ haze: [.0060, .0135, .0320], mid: [.0075, .0150, .0400], top: [.0050, .0080, .0240] }, { haze: [.0040, .0125, .0240], mid: [.0048, .0140, .0290], top: [.0032, .0080, .0180] }, { haze: [.0036, .0120, .0215], mid: [.0040, .0140, .0260], top: [.0028, .0080, .0160] }] } },
  lights: { boat: [0, 0.8, 1.0, 1.1] }, lifts: (model, level) => (/gours|nest/.test(model) ? hour(level).tide : null),                 // low pools rise with the tide, or only their rims would look out of the water
  shaders(look) { return grottoShaders(look, shaders(look)); },
  hills(THREE, keep) { const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -9, 0, 0, -9, 0, 0, -9, 0], 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute([0, 0, 0], 1)); g.setIndex([0, 1, 2]); return g; },      // one triangle without a size, for every bay has hills: the walls of the cave are in grotto-roof.js

  things(api, hear) {
    const { fx, bay, painter: { U }, models } = api, roof = makeRoof(api), shells = bay.shells = makeShells(api, hear), n0 = api.scene.children.length, panes = models.pane_glass ? makePanes(api, hear) : null, glass = api.scene.children.slice(n0), life = bay.life = makeLife(api, hear); let flames = [], want = { dim: 0, tide: 0 }, pass = 20;
    return {
      arrange(bay_, level) {
        shells.arrange(); panes?.arrange(); for (const o of glass) o.visible = bay.panes.length > 0; roof.arrange(bay.lay); life.arrange(level); const { plan } = bay.lay; flames = plan.still.flatMap(([model, x, z, turn, k = 1]) => (MARKS[model]?.flame || []).map(([a, b, c]) => [x + (a * Math.cos(turn) + c * Math.sin(turn)) * k, b * k, z + (c * Math.cos(turn) - a * Math.sin(turn)) * k]));
        want = hour(level); U.uTide.value = want.tide; U.uWormUp.value = 0; bay.night7 = want;
      },
      move(t, dt) {
        roof.move(t, dt); shells.move(t, dt); panes?.move(t, dt); life.move(t, dt); U.uDim.value = damp(U.uDim.value, want.dim, 1.2, dt);
        for (const [x, y, z] of flames) { const k = 0.9 + 0.1 * Math.sin(t * 7.3) * Math.sin(t * 4.1); fx.sprite(x, y, z, 1.5, WARM, 0.55 * k, SOFT); fx.spot(x, z, 6, 0.55 * k); }
        for (const l of bay.lamps) if (!l.awake) fx.spot(l.x, l.z, 4.6 * l.size, 0.17 * bay.up * (l.value ? 0.4 : 1));                               // an ember of warmth round every lamp that waits
        if (U.uWake.value > 0.9 && bay.calm && (pass -= dt) < 0) { pass = 26; life.pass(); }                                                            // behind the menus she comes by now and then
      },
      dispose() { panes?.dispose?.(); },
    };
  },

  /** All lamps burn. */
  reward({ U }, place, hear) {
    const { bay } = place, ear = random(77), passed = (at, now, dt) => now >= at && now - dt < at, hub = { x: 0, z: 0 }; let t = -1, awake = 0, full = false, tide = false, choir = [];
    return {
      long: 14.5, short: 3.4, prepare() {}, get time() { return t; },
      begin(all, level) {
        t = 0; full = all; tide = level?.mood === 'tide'; hub.x = bay.last.x; hub.z = bay.last.z;
        // the shells sing in the order in which the light has reached them: those that shine first, then the others
        choir = bay.shells.list.slice().sort((a, b) => (b.on || b.sent.length ? 1 : 0) - (a.on || a.sent.length ? 1 : 0) || a.k - b.k || (a.on ? -1 : 1));
      },
      stop() { t = -1; bay.life?.rest(); U.uWormUp.value = 0; U.uRiver.value = 0; U.uSong.value.w = 0; if (bay.sky0) bay.sky = { ...bay.sky0 }; },
      update(now, dt, calm) {
        const w = U.uWorm.value, lit = bay.lamps.filter((l) => l.awake).length / Math.max(1, bay.lamps.length); bay.calm = calm; awake = damp(awake, t > 0.2 || calm ? 1 : 0, calm ? 1.5 : t < 0 ? 3 : 0.9, dt); U.uWake.value = awake;
        if (t < 0) { // the bay remembers (remember.js): the more puzzles are solved, the more pools and glow-worms stay awake
          U.uWin.value = damp(U.uWin.value, calm ? bay.woke.calm : bay.woke.play, calm ? 1.2 : 3.5, dt); U.uWormK.value = damp(U.uWormK.value, calm ? 0.35 + 0.60 * bay.woke.calm : 0.06 + 0.26 * bay.woke.play + 0.22 * lit, 1.2, dt); w.set(0, -20, damp(w.z, calm ? 160 : 100, 1, dt), 0); return; }
        t += dt; if (passed(0.05, t, dt)) hear.loops?.({ music: 0.6, hum: 0.10 }, 2.5); if (passed(full ? 16 : 7, t, dt)) hear.loops?.({ music: 0.42, harbour: 0.40 }, 4);
        U.uWin.value = Math.max(bay.woke.play, clamp((t - 0.5) / (full ? 3.4 : 2.3)) * 1.10); U.uWormK.value = damp(U.uWormK.value, full ? 1.35 : 1.1, 1.3, dt); w.set(hub.x, hub.z, (t - 0.45) * (full ? 27 : 36), t > 0.45 ? 1 : 0);
        // one after the other; in the long finish they begin once more, higher, all together at the end
        const gap = Math.min(0.42, 2.4 / choir.length), song = (from, high) => choir.forEach((s, i) => { if (passed(from + i * gap, t, dt)) { s.song = 1.5; hear.play('shell-song', { volume: 0.42, rate: 1.5 * CHORD[i % CHORD.length] * high, pan: hear.pan(s.x, s.y, s.z) }); U.uSongTint.value.set(...PAIRS[s.k]); U.uSong.value.set(s.x, s.z, 0, 0.9); for (let k = 0; k < 3; k++) place.fx.ripple(s.x, s.z, 0.55 - 0.12 * k, 0.8, 3.0, 3.4, k * 0.2); } });
        song(0.30, 1); if (full) song(4.2, 1.25); { const s = U.uSong.value; s.z += 9 * dt; s.w = damp(s.w, 0, 1.1, dt); }
        if (passed(0.45, t, dt)) hear.play('glow-wave', { volume: full ? 0.65 : 0.5, rate: full ? 0.8 : 1 }); if (full && passed(3.6, t, dt)) hear.play('glow-wave', { volume: 0.4, rate: 0.6 });
        for (let i = 0; i < (full ? 14 : 8); i++) if (passed(0.6 + (full ? 3.0 : 2.0) * (i / 13) ** 0.85, t, dt)) hear.play('window', { volume: 0.12 + 0.08 * ear(), rate: CHORD[i % 4] * (i > 7 ? 2 : 1), pan: -0.4 + 0.8 * ear() });       // the pools of the stair, one after the other
        if (passed(0.5, t, dt)) { bay.life.wake(full); hear.play('bats', { volume: 0.20, rate: 1.7 }); hear.play('below', { volume: full ? 0.45 : 0.34, rate: 1.1 }); }
        if (!full) return;
        if (tide) { // the end of the night: the glow-worms let go of the roof, fly out and become the river of stars
          U.uWormUp.value = clamp((t - 6.2) / 7.5); U.uRiver.value = ease((t - 9.5) / 4); if (passed(6.2, t, dt)) hear.play('glow-wave', { volume: 0.6, rate: 0.7 }); if (passed(9.6, t, dt)) hear.play('swell', { volume: 0.5 }); return;
        }
        if (passed(6.0, t, dt)) { bay.life.rise(); hear.play('swell', { volume: 0.5 }); hear.play('below', { volume: 0.5, rate: 0.8 }); }
      },
    };
  },
};
