// Bay 1, the harbour: a still, moonlit night. Colours, far hills, and what happens when all lamps burn:
// windows wake, paper lanterns rise, and after the last puzzle a whale comes to look.
import { PLANS } from './plan.js';
import { MIST, MOTE, SOFT } from './fx.js';
import { harbourLife } from './harbour-life.js';
import { TAU, clamp, damp, ease, lerp, lin, random, windows } from './tools.js';

const GOLD = lin('#ffd48a'), WARM = lin('#ffab4d'), FOAM = [0.62, 0.90, 0.87], LANTERNS = 44, QUICK = 12;           // QUICK: so many hurry in the finish, from the lamps and the water in front, so that one sees them before the card comes; after six seconds they have gone out again

export default {
  id: 'harbour', plan: PLANS.harbour, file: 'harbour.bin', split: true, moonlight: [-0.55, 0.62, -0.56],
  look: {
    // the night passes from the first puzzle to the last: sky from the horizon up in the evening, at midnight, and before dawn
    nights: [{ haze: [.017, .076, .108], mid: [.010, .034, .088], top: [.009, .009, .054] }, { haze: [.013, .055, .115], mid: [.008, .024, .086], top: [.007, .006, .050] }, { haze: [.058, .062, .116], mid: [.024, .030, .096], top: [.012, .010, .058] }],
    moon: [.80, .98, .86],
    beam: WARM, gold: GOLD, warm: WARM, asleep: [0.30, 0.86, 0.80], halves: [lin('#ff9f7a'), lin('#ffbd5c'), lin('#ffd9a8')], lamps: [lin('#ffb866'), lin('#ffa257'), lin('#ffb25c'), lin('#ffc070')],
    spectrum: [[1, 0.25, 0.2], [1, 0.65, 0.15], [0.4, 1, 0.45], [0.2, 0.7, 1], [0.7, 0.35, 1]],
  },
  /** Where the light of a boat or buoy is, how far it glows, and whether it blinks (blinkers also rock more). */
  lights: { rowboat: [0, 0.8, 1.0, 0.8], cutter: [0.03, 3.2, 0.5, 1.0], buoy: [0, 0.73, 0, 0.7, true] },
  things: harbourLife,
  /** Night tide: the same bay late at night. A storm comes and goes while the moon, large as it only is at a spring tide, sinks; the last puzzle ends in the first light. */
  moods: { tide: { tide: 0.14,
    nights: [{ haze: [.012, .058, .086], mid: [.007, .024, .062], top: [.005, .006, .034] }, { haze: [.020, .042, .060], mid: [.010, .020, .040], top: [.006, .008, .022] }, { haze: [.016, .040, .066], mid: [.008, .017, .044], top: [.005, .006, .026] }, { haze: [.022, .062, .072], mid: [.010, .026, .056], top: [.006, .008, .034] }, { haze: [.090, .074, .092], mid: [.032, .036, .086], top: [.012, .013, .058] }],
    moon: { tall: [[-.116, .052], [-.150, .030]], wide: [[-.155, .062], [-.40, .026]] },
  } },
  /** Three rows of far hills with open sea in the middle. */
  hills(THREE, keep) {
    const pos = [], k = [], idx = [], r = random(8);
    for (const [z, h, l] of [[-300, 21, 1], [-215, 13, 0.5], [-150, 8, 0]]) {
      const n = 120, w = -z * 2.3, o = pos.length / 3, ph = [r() * 9, r() * 9, r() * 9];
      for (let i = 0; i <= n; i++) {
        const u = i / n * 2 - 1, x = u * w, a = u * 1.53, gap = 0.25 + 0.75 * ease(Math.abs(a + 0.02) * (3.2 - l * 1.4) - 0.12);
        const y = h * gap * (0.55 + 0.30 * Math.sin(a * 9 + ph[0]) + 0.17 * Math.sin(a * 23 + ph[1]) + 0.07 * Math.sin(a * 57 + ph[2]) + 0.04 * Math.sin(a * 131));
        pos.push(x, -2, z, x, Math.max(y, -1), z); k.push(l, l); if (i < n) idx.push(o + i * 2, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 3);
      }
    }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(idx); return g;
  },

  /** The reward. place: from openPlace. hear: game sounds. */
  reward(painter, place, hear) {
    const { THREE, U } = painter;
    const { fx, bay, models, G } = place, rnd = random(20), V3 = THREE.Vector3, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new V3(), P0 = new V3(), P1 = new V3(), Z = new V3(0, 0, 1), ear = random(77);
    const lanterns = place.many(place.geometry(models.lantern, { aInst: place.live(LANTERNS, 2) }), place.mat(G.SOLID_VERT, G.LANTERN_FRAG, {}, { INST: 1 }), LANTERNS); lanterns.count = LANTERNS; lanterns.visible = false;
    const whale = place.mesh(place.geometry(models.whale), place.mat(G.SOLID_VERT, G.SOLID_FRAG, {}, { WHALE: 1, PLAIN: 1 })); whale.visible = false; whale.matrixAutoUpdate = false; const whole = whale.geometry, light = models.whale_low ? place.geometry(models.whale_low) : whole;      // fewer facets for phones
    // her calf comes only at the end of the night tide; it bends on its own, so it has a uniform of its own
    const young = place.mesh(whale.geometry, place.mat(G.SOLID_VERT, G.SOLID_FRAG, {}, { WHALE: 1, PLAIN: 1 })); young.visible = false; young.matrixAutoUpdate = false; young.material.uniforms = { ...U, uBend: { value: new V3() } };
    const pod = [{ body: whale, bend: U.uBend, size: 1.28, late: 0, dx: 0, dz: 0, loud: 1, rate: 1 }, { body: young, bend: young.material.uniforms.uBend, size: 0.56, late: 1.5, dx: 7.5, dz: 6.5, loud: 0.55, rate: 1.7 }]; let dawn = false;
    const paper = Array.from({ length: LANTERNS }, () => ({})), puffs = [], tint = [0, 0, 0], sweep = { power: 0, dir: new V3(1, 0, 0) }; let t = -1, full = false, first = false, beat = 0, awake = 0;
    const passed = (at, now, dt) => now >= at && now - dt < at;
    /** Lanterns start from the lamps, the mirrors, and the village. */
    function prepare() {
      const { plan } = bay.lay, v = plan.still[0], homes = [...[[4, 6], [2, 5], [3, 1], [-1, 4], [6, 2]].map(([a, b]) => [v[1] + a, v[2] + b, 3]), [plan.source[0] - 3.5, plan.source[2] + 5, 4], [plan.source[0] + 4, plan.source[2] + 4, 4]], [mx, mz, mw, md] = plan.map;
      paper.forEach((p, i) => {
        // a few from the village and the tower, the rest from anywhere, but only where the whole flight hides neither a thing nor a beam
        for (let k = 0; k < 60; k++) {
          const quick = i < QUICK && !first && k < 40, l = quick && i % 2 ? bay.lamps[(i >> 1) % bay.lamps.length] : null, tall = bay.lay.kind === 'tall', h = l ? [l.x, l.z, 5] : quick ? [tall ? 0 : 3, i % 4 ? -22 : 3, 0] : (i % 3 === 0 || (first && i % 4)) && k < 25 ? homes[Math.floor(rnd() * homes.length)] : null; Object.assign(p, { x: quick && !l ? h[0] + (rnd() - 0.5) * (tall ? 13 : 38) : h ? h[0] + (rnd() - 0.5) * h[2] : mx + 4 + rnd() * (mw - 8), z: quick && !l ? h[1] + (rnd() - 0.5) * 18 : h ? h[1] + (rnd() - 0.5) * h[2] : mz + 4 + rnd() * (md - 14), y: 1.6 + rnd() * 0.8, quick, born: i < QUICK && !first ? 1.1 + i * 0.09 : 0.5 + (i % 9) * 0.16 + Math.floor(i / 9) * (first ? 0.45 : 0.75) + rnd() * 0.5, up: (0.62 + rnd() * 0.42) * (first || i < QUICK ? 1.7 : 1), size: 0.74 + rnd() * 0.36, ph: rnd() * 9, hue: rnd(), out: false });
          p.out = false; for (let a = 0.2; a < (quick ? 5.5 : 24) && !p.out && bay.hides; a += 0.9) { const [x, y, z] = course(p, a); p.out = bay.hides(x, y, z, 0.6 * p.size); } if (!p.out) break;
        }
      });
    }
    /** Where lantern p is, a seconds after it was let go. */
    const course = (p, a) => [p.x + Math.sin(a * 0.5 + p.ph) * 0.35 + a * 0.06, p.y + p.up * (a < 2 ? a * a / 4 + a * 0.2 : a - 1 + 0.4), p.z + Math.cos(a * 0.42 + p.ph) * 0.3 - a * 0.05];
    function fly(now, few, dt) {
      lanterns.visible = true;
      paper.forEach((p, i) => {
        const a = few ? ((now + p.ph * 4 + i * 3.1) % 32) : (now - p.born) % 32, on = p.out || (few && i % 4) ? 0 : ease(a / 0.7);                    // they keep rising, round after round
        if (a <= 0 || !on) { lanterns.setMatrixAt(i, M4.makeScale(0, 0, 0)); return; }
        const [x, y, z] = course(p, a), far = (1 - ease((y - 17) / 8)) * (1 - ease(p.quick && !few ? (a - 4.4) / 1.6 : (a - 26) / 5));
        Q.setFromAxisAngle(Z, Math.sin(a * 0.9 + p.ph) * 0.09); lanterns.setMatrixAt(i, M4.compose(P0.set(x, y, z), Q, S.setScalar(p.size * on * far))); lanterns.geometry.attributes.aInst.setXY(i, on * (0.92 + 0.08 * Math.sin(a * 6 + p.ph)), p.hue);
        fx.sprite(x, y - 0.15, z, 1.75 * p.size, WARM, 0.13 * on * far, SOFT); if (i < 26) fx.spot(x, z, 4, 0.22 * on * far * Math.exp(-Math.max(y - 2, 0) * 0.22));
      });
      lanterns.instanceMatrix.needsUpdate = true; lanterns.geometry.attributes.aInst.needsUpdate = true;
    }
    /** After the very first puzzle the tower greets the bay: its second beam goes once round over the roofs. */
    function greet() {
      const k = clamp((t - 1.6) / 4.6), a = lerp(-3.0, 0.1, ease(k)), src = bay.source; sweep.power = Math.sin(Math.PI * k) ** 0.6; if (sweep.power < 0.01) return; sweep.dir.set(Math.cos(a), 0.10 + 0.05 * Math.sin(k * 5), Math.sin(a) * 0.9).normalize();
      fx.beam(src.x, src.y, src.z, src.x + sweep.dir.x * 90, src.y + sweep.dir.y * 90, src.z + sweep.dir.z * 90, GOLD, 0.55 * sweep.power, 0, 90, 1.5);
    }
    /** The tower opens a second beam over the open sea; it swings round and meets the whale's breath. */
    function swim(dt) {
      const [wx, wz] = bay.lay.plan.whale, src = bay.source, w = (t - 1.7) % 36; sweep.power = ease((t - 1.2) / 1.2) * (1 - 0.35 * ease((t - 12) / 3));
      const aim = Math.atan2(wz + 4.5 - src.z, wx - 8.8 - src.x), swing = lerp(-2.3, 0, ease((t - 1.2) / 3.0)) + 0.10 * Math.sin(Math.max(0, t - 4.2) * 0.45), angle = aim - swing * (t < 4.2 ? 1 : -1); sweep.dir.set(Math.cos(angle), lerp(0.05, -0.24, ease((t - 2.6) / 1.6)) + 0.02 * Math.sin(t * 0.5), Math.sin(angle)).normalize();
      if (sweep.power > 0.01) fx.beam(src.x, src.y, src.z, src.x + sweep.dir.x * 90, src.y + sweep.dir.y * 90, src.z + sweep.dir.z * 90, GOLD, 0.62 * sweep.power, 0, 90, 1.5);
      for (const one of pod) if (one.body === whale || dawn) rise(one, w - one.late, wx + one.dx, wz + one.dz, dt);
    }
    function rise({ body, bend, size, loud, rate: pitch_ }, w, wx, wz, dt) {
      body.geometry = painter.tier.low ? light : whole;
      body.visible = w > 0 && w < 10.6; if (!body.visible) return; const first = (t < 30 ? 1 : 0.45) * loud, side = hear.pan(wx - w * 0.62, 2, wz), k = size / 1.28;
      for (const [at, name, volume, rate] of [[0.85, 'surface', 0.6, 1], [2.1, 'surface', 0.28, 1.7], [3.1, 'whale', 0.8, 1], [9.3, 'surface', 0.32, 0.82]]) if (passed(at, w, dt)) hear.play(name, { volume: volume * first, rate: rate * pitch_, pan: side });       // it comes up, breathes, calls, and slides under
      // rise head first, breathe, lie down on the water, arch, lift the tail and slide away
      const x = wx - w * 0.62 - 7.5 * ease((w - 4.2) / 4.6), z = wz + w * 0.1, up = U.uTide.value + (lerp(-7.5, 1.1, ease(w / 2.3)) - 1.9 * ease((w - 3.4) / 2.2) - 6.5 * ease((w - 7.6) / 2.8)) * k + (k < 1 ? 1.6 * Math.max(0, Math.sin((w - 1.2) * 1.1)) * (w < 4 ? 1 : 0) : 0), pitch = lerp(0.62, 0.34, ease((w - 0.4) / 2.0)) - 0.34 * ease((w - 2.8) / 2.0) - 0.42 * ease((w - 6.0) / 2.4), arch = ease((w - 4.8) / 2.6);
      bend.value.set(0.25 + arch * 0.85, ease((w - 6.6) / 1.9) * 1.2, Math.sin(w * 1.5) * 0.3 * (1 - arch)); body.position.set(x, up, z); body.scale.setScalar(size); body.rotation.set(0, Math.PI + 0.72, 0); body.rotateZ(pitch); body.updateMatrix(); body.matrixWorld.copy(body.matrix);
      beat -= dt; if (w > 0.6 && w < 9.6 && beat <= 0) { beat = 0.34; fx.ripple(x - 6 + rnd() * 12, z + 3 + rnd() * 3, 0.55, 1.2, 2.6, 2.6); }
      if (w > 0.5 && w < 9.4) for (let i = 0; i < 2; i++) { const u = rnd() * 2 - 1; puffs.push({ x: x + u * 9 * k, y: 0.2, z: z - (u * 7 - 2.4) * k, vx: u * 0.8, vy: 0.9 + rnd() * 1.3, vz: 0.4, age: 0, life: 0.8 + rnd() * 0.7, ph: rnd(), foam: true }); }
      if (w > 2.1 && w < 4.1) { P1.set(7.7 * k, 2.2 * k, 0).applyMatrix4(M4.makeRotationFromQuaternion(body.quaternion)).add(body.position); for (let i = 0; i < 3; i++) { const a = rnd() * TAU, lift = (2.5 + 15 * rnd()) * (k < 1 ? 0.55 : 1), v = Math.sqrt(rnd()) * (0.35 + lift * 0.13); puffs.push({ x: P1.x, y: P1.y - 0.2, z: P1.z, vx: Math.cos(a) * v, vy: lift, vz: Math.sin(a) * v * 0.6, age: 0, life: 2.6 + rnd() * 2.8, ph: rnd() }); } }
    }
    function blow(dt) {
      const src = bay.source; for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.age += dt; if (p.age > p.life) { puffs.splice(i, 1); continue; } const k = p.age / p.life; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.foam) { p.vy -= 3 * dt; fx.sprite(p.x, p.y, p.z, 0.7 + k * 1.3, FOAM, 0.085 * (1 - k) * ease(k * 6), MIST, p.ph); continue; }
        p.vy = damp(p.vy, -0.35, 1.6, dt); p.vx = damp(p.vx, 0.30, 0.55, dt); const fade = ease(p.age / 0.07) * (1 - k) ** 1.5;       // the nearer to the great beam, the more golden is a drop
        const ax = p.x - src.x, ay = p.y - src.y, az = p.z - src.z, al = ax * sweep.dir.x + ay * sweep.dir.y + az * sweep.dir.z, off = Math.hypot(ax - sweep.dir.x * al, ay - sweep.dir.y * al, az - sweep.dir.z * al), gold = Math.exp(-off * off / 5) * sweep.power;
        tint[0] = lerp(0.40, 1.0, gold); tint[1] = lerp(0.72, 0.62, gold); tint[2] = lerp(0.76, 0.24, gold); fx.sprite(p.x, p.y, p.z, 0.45 + k * 2.4, tint, (0.055 + 0.17 * gold) * fade, MIST, p.ph);
        if (i % 2 === 0) { const tw = Math.max(0, Math.sin(p.age * (4 + p.ph * 6) + p.ph * 40)) ** 5; fx.sprite(p.x + Math.sin(p.ph * 50) * (0.4 + k * 1.8), p.y + Math.cos(p.ph * 70) * (0.3 + k * 1.2), p.z + 0.4, 0.24, gold > 0.3 ? GOLD : FOAM, (1.0 + 4.0 * gold) * tw * fade, MOTE); }
      }
    }
    return {
      prepare,
      /** all: with the whale (the last puzzle of the bay). */
      begin(all, level) { first = !!level?.first; bay.calm = true; dawn = all && level?.mood === 'tide'; t = 0; full = all; prepare(); },
      stop() { bay.calm = false; t = -1; whale.visible = young.visible = lanterns.visible = false; dawn = false; U.uDawn.value = 0; puffs.length = 0; sweep.power = 0; },
      get time() { return t; },
      /** calm: the picture behind the menus, awake but quiet. */
      update(now, dt, calm) {
        awake = damp(awake, t > 0.2 || calm ? 1 : 0, calm ? 1.5 : t < 0 ? 3 : 0.9, dt); U.uWake.value = awake;
        if (t >= 0) { t += dt; U.uWin.value = windows(bay, t); hear.reward(t, dt, full, passed, ear); fly(t, false, dt); if (full) swim(dt); else if (first) greet(); }
        else { U.uWin.value = damp(U.uWin.value, calm ? bay.woke.calm : bay.woke.play, calm ? 1.2 : 3.5, dt); if (calm) fly(now, true, dt); else lanterns.visible = false; }
        if (dawn && t > 0) { // the storm is over: first light
          const k = ease((t - 2.5) / 9), up = [[.200, .102, .074], [.062, .062, .132], [.018, .026, .092]]; U.uDawn.value = k; U.uSunAt.value.set(bay.lay.kind === 'tall' ? -0.035 : 0.03, lerp(-0.05, 0.030, ease((t - 3) / 14)), -1).normalize(); ['uHaze', 'uMid', 'uTop'].forEach((n, i) => { bay.sky[n] = bay.sky0[n].map((v, j) => lerp(v, up[i][j], k)); });
        }
        blow(dt);
      },
    };
  },
};
