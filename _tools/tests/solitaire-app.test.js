// Web Solitaire app-layer modules: store, settings, daily streak, bank.
// Run: node --test _tools/tests/*.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Store, memoryStorage } from '../../play/solitaire/js/app/store.js';
import { Settings, DEFAULTS, animationDurationScale } from '../../play/solitaire/js/app/settings.js';
import { DailyBook, dateString, parseDateString, calendarDaysBetween, dailyFlavour } from '../../play/solitaire/js/app/daily.js';
import { Bank, flavourOf } from '../../play/solitaire/js/app/bank.js';

const mem = () => new Store(memoryStorage());

describe('store', () => {
  test('round trip and fallback', () => {
    const s = mem();
    assert.equal(s.get('x', 7), 7);
    s.set('x', { a: 1 });
    assert.deepEqual(s.get('x'), { a: 1 });
    s.remove('x');
    assert.equal(s.get('x'), null);
  });
  test('throwing storage never throws out', () => {
    const bad = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } };
    const s = new Store(bad);
    assert.equal(s.get('k', 'fb'), 'fb');
    assert.equal(s.set('k', 1), false);
    s.remove('k');
  });
  test('corrupt JSON falls back', () => {
    const m = memoryStorage();
    m.setItem('asapps.solitaire.k', '{oops');
    assert.equal(new Store(m).get('k', 3), 3);
  });
});

describe('settings', () => {
  test('app defaults', () => {
    const s = new Settings(mem());
    assert.equal(s.get('musicEnabled'), false);
    assert.equal(s.get('soundEffectsEnabled'), true);
    assert.equal(s.get('drawMode'), 1);
    assert.equal(s.get('spiderDifficulty'), 0);
    assert.equal(s.get('table'), 'classic');
    assert.deepEqual(Object.keys(DEFAULTS).sort(), Object.keys(s.v).sort());
  });
  test('rejects bad values, persists good ones, notifies', () => {
    const store = mem();
    const s = new Settings(store);
    const seen = [];
    s.onChange((keys) => seen.push(...keys));
    s.set({ drawMode: 2, table: 'purple', musicEnabled: 'yes' });
    assert.deepEqual(seen, []);
    s.set({ drawMode: 3, table: 'midnight' });
    assert.deepEqual(seen.sort(), ['drawMode', 'table']);
    assert.equal(new Settings(store).get('drawMode'), 3);
  });
  test('animation scale matches the app', () => {
    assert.equal(animationDurationScale(0), 1.5);
    assert.equal(animationDurationScale(1), 1.0);
    assert.equal(animationDurationScale(2), 0.55);
  });
});

describe('daily', () => {
  const clock = (d) => { const c = { d }; return { c, now: () => new Date(c.d) }; };

  test('dates', () => {
    assert.equal(dateString(new Date(2026, 11, 7)), '20261207');
    assert.equal(parseDateString('20261307'), null);
    assert.equal(parseDateString('2026127'), null);
    assert.equal(calendarDaysBetween(new Date(2026, 11, 31), new Date(2027, 0, 1)), 1);
    // DST-proof (spring forward in many zones)
    assert.equal(calendarDaysBetween(new Date(2027, 2, 13), new Date(2027, 2, 15)), 2);
  });

  test('streak: consecutive days grow, a missed day resets to 1', () => {
    const { c, now } = clock(new Date(2026, 11, 17, 9));
    const store = mem();
    let b = new DailyBook(store, now);
    assert.equal(b.status('klondike', false), 'new');
    b.attempt('klondike');
    assert.equal(b.status('klondike', false), 'inProgress');
    let r = b.complete('klondike', { timeSeconds: 200, moves: 120, score: 500 });
    assert.deepEqual(r, { first: true, streak: 1, newBestStreak: true });
    assert.equal(b.status('klondike', false), 'won');
    // same day again: not first, streak unchanged, bests kept
    r = b.complete('klondike', { timeSeconds: 300, moves: 100, score: 400 });
    assert.equal(r.first, false);
    assert.equal(b.rec('klondike').bestTime, 200);
    assert.equal(b.rec('klondike').bestMoves, 100);
    // next day
    c.d = new Date(2026, 11, 18, 23, 59);
    b = new DailyBook(store, now);
    assert.equal(b.status('klondike', false), 'new');
    assert.equal(b.streak('klondike'), 1);
    assert.equal(b.complete('klondike', { timeSeconds: 1, moves: 1, score: 1 }).streak, 2);
    // skip a day: the streak shows 0 until the next win, which makes it 1
    c.d = new Date(2026, 11, 20, 8);
    b = new DailyBook(store, now);
    assert.equal(b.streak('klondike'), 0);
    assert.equal(b.complete('klondike', { timeSeconds: 1, moves: 1, score: 1 }).streak, 1);
    assert.equal(b.bestStreak('klondike'), 2);
  });

  test('games keep separate records', () => {
    const { now } = clock(new Date(2026, 11, 17));
    const b = new DailyBook(mem(), now);
    b.complete('spider', { timeSeconds: 5, moves: 5, score: 5 });
    assert.equal(b.status('spider', false), 'won');
    assert.equal(b.status('freecell', true), 'inProgress');
    assert.equal(b.status('klondike', false), 'new');
  });

  test('flavours', () => {
    assert.equal(dailyFlavour('klondike', 2), 'k');
    assert.equal(dailyFlavour('freecell', 0), 'fc');
    assert.equal(dailyFlavour('spider', 0), 's1');
    assert.equal(dailyFlavour('spider', 1), 's2');
    assert.equal(dailyFlavour('spider', 2), 's2'); // app caps dailies at 2 suits
  });
});

describe('bank', () => {
  const fakeFetch = (files) => async (url) => {
    const key = Object.keys(files).find((k) => url.endsWith(k));
    if (!key) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => files[key] };
  };

  test('flavours', () => {
    assert.equal(flavourOf('klondike', { drawMode: 3 }), 'k3');
    assert.equal(flavourOf('klondike', {}), 'k1');
    assert.equal(flavourOf('spider', { spiderDifficulty: 2 }), 's4');
    assert.equal(flavourOf('freecell'), 'fc');
  });

  test('takes unplayed deals, prefetches, remembers', async () => {
    const deals = (base) => Array.from({ length: 3 }, (_, i) => ({ seed: base + i, layout: { t: [] } }));
    const prev = globalThis.fetch;
    globalThis.fetch = fakeFetch({
      'bank/index.json': { v: 1, k1: { chunks: 2, deals: 6 } },
      'bank/k1/000.json': { deals: deals(100) },
      'bank/k1/001.json': { deals: deals(200) },
    });
    try {
      let i = 0;
      const seq = [0.1, 0.0, 0.9, 0.0, 0.1, 0.5, 0.9, 0.9, 0.1, 0.9];
      const store = mem();
      const bank = new Bank('/d/', store, () => seq[i++ % seq.length]);
      const seen = new Set();
      for (let n = 0; n < 6; n++) {
        const d = await bank.take('k1');
        assert.ok(!seen.has(d.seed), `deal ${d.seed} repeated`);
        seen.add(d.seed);
      }
      assert.equal(seen.size, 6);
      assert.equal(store.get('recentDeals').k1.length, 6);
    } finally {
      globalThis.fetch = prev;
    }
  });
});

import { initialRoute } from '../../play/solitaire/js/app/router.js';

describe('router', () => {
  test('plain visit → Home; ?game= skips Home', () => {
    assert.deepEqual(initialRoute(''), { screen: 'home' });
    assert.deepEqual(initialRoute('?game=spider'), { screen: 'game', game: 'spider', mode: 'normal' });
    assert.deepEqual(initialRoute('?game=spider&daily'), { screen: 'game', game: 'spider', mode: 'daily' });
    assert.deepEqual(initialRoute('?game=FreeCell'), { screen: 'game', game: 'freecell', mode: 'normal' });
    assert.deepEqual(initialRoute('?game=klondike-solitaire&x=1'), { screen: 'game', game: 'klondike', mode: 'normal' });
    assert.deepEqual(initialRoute('?game=tripeaks'), { screen: 'home' });
    assert.deepEqual(initialRoute('?game=%E0%A4%A'), { screen: 'home' });
  });
});
