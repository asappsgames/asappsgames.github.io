// Solitaire deal data (play/solitaire/data/): the bank (50-deal chunks per
// flavour) and the dailies, produced by _design/parity-solitaire/bin/deals_*.dart
// from the app's own models and solvers. Format: _design/parity-solitaire/FORMAT.md.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const ROOT = new URL('../../play/solitaire/data/', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, ROOT), 'utf8'));
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ID = Object.fromEntries([...CHARS].map((c, i) => [c, i]));

const FLAVOURS = ['k1', 'k3', 'fc', 's1', 's2', 's4'];
const MIN_COUNT = { k1: 300, k3: 300, fc: 300, s1: 300, s2: 300, s4: 1 };
/** Per game: tableau column lengths, stock length, suits used and copies of each. */
const SHAPE = {
  k: { cols: [1, 2, 3, 4, 5, 6, 7], stock: 24, copies: { 0: 1, 1: 1, 2: 1, 3: 1 } },
  fc: { cols: [7, 7, 7, 7, 6, 6, 6, 6], stock: 0, copies: { 0: 1, 1: 1, 2: 1, 3: 1 } },
  s1: { cols: [6, 6, 6, 6, 5, 5, 5, 5, 5, 5], stock: 50, copies: { 3: 8 } },
  s2: { cols: [6, 6, 6, 6, 5, 5, 5, 5, 5, 5], stock: 50, copies: { 3: 4, 0: 4 } },
  s4: { cols: [6, 6, 6, 6, 5, 5, 5, 5, 5, 5], stock: 50, copies: { 0: 2, 1: 2, 2: 2, 3: 2 } },
};
const shapeOf = (flavour) => SHAPE[flavour === 'k1' || flavour === 'k3' ? 'k' : flavour];
/** Line move arity: Klondike toMap 6 keys, Spider 3, FreeCell 6. */
const ARITY = { k1: 6, fc: 6, s1: 3, s2: 3, s4: 3 };

function checkLayout(layout, flavour, where) {
  const shape = shapeOf(flavour);
  assert.ok(Array.isArray(layout.t), `${where}: t is an array`);
  assert.deepEqual(layout.t.map((s) => s.length), shape.cols, `${where}: column lengths`);
  const stock = layout.s ?? '';
  if (shape.stock === 0) assert.ok(!('s' in layout), `${where}: FreeCell has no stock`);
  else assert.equal(stock.length, shape.stock, `${where}: stock length`);
  const counts = new Map();
  for (const ch of layout.t.join('') + stock) {
    assert.ok(ch in ID, `${where}: card char ${ch}`);
    counts.set(ID[ch], (counts.get(ID[ch]) ?? 0) + 1);
  }
  for (let id = 0; id < 52; id++) {
    const want = shape.copies[Math.floor(id / 13)] ?? 0;
    assert.equal(counts.get(id) ?? 0, want, `${where}: copies of card ${id}`);
  }
}

function checkLine(line, flavour, where) {
  assert.ok(Array.isArray(line) && line.length > 0, `${where}: line is a non-empty array`);
  for (const m of line) {
    assert.equal(m.length, ARITY[flavour], `${where}: move arity`);
    assert.ok(m.every((v) => Number.isInteger(v) && v >= -1), `${where}: move ints`);
  }
  if (flavour === 'k1') {
    for (const m of line) assert.ok(m[0] >= 0 && m[0] <= 3, `${where}: klondike type`);
  } else if (flavour === 'fc') {
    for (const m of line) {
      assert.ok(m[0] === 0 || m[0] === 1, `${where}: fc ft`);
      assert.ok(m[2] >= 0 && m[2] <= 2, `${where}: fc tt`);
      assert.ok(m[5] >= 0 && m[5] < 52, `${where}: fc card`);
    }
  } else {
    for (const m of line) {
      if (m[0] === -1) assert.deepEqual(m, [-1, -1, -1], `${where}: spider deal move`);
      else assert.ok(m[0] <= 9 && m[1] >= 0 && m[1] <= 9 && m[2] >= 1 && m[2] <= 13, `${where}: spider move`);
    }
  }
}

describe('bank', () => {
  const index = readJson('bank/index.json');
  test('index lists every flavour with sane counts', () => {
    assert.equal(index.v, 1);
    for (const fl of FLAVOURS) {
      assert.ok(index[fl], `index has ${fl}`);
      assert.ok(index[fl].deals >= MIN_COUNT[fl], `${fl} has at least ${MIN_COUNT[fl]} deals`);
      assert.equal(index[fl].chunks, Math.ceil(index[fl].deals / 50), `${fl}: chunks = ceil(deals/50)`);
    }
  });

  for (const fl of FLAVOURS) {
    test(`${fl}: index matches the chunk files; every deal is well formed`, () => {
      const files = readdirSync(new URL(`bank/${fl}/`, ROOT)).filter((f) => f.endsWith('.json')).sort();
      assert.equal(files.length, index[fl].chunks, 'chunk file count');
      const seeds = new Set();
      let total = 0;
      files.forEach((file, i) => {
        assert.equal(file, `${String(i).padStart(3, '0')}.json`, 'contiguous chunk names');
        const chunk = readJson(`bank/${fl}/${file}`);
        assert.equal(chunk.v, 1);
        assert.equal(chunk.flavour, fl);
        if (i < files.length - 1) assert.equal(chunk.deals.length, 50, `${file}: full chunk`);
        else assert.ok(chunk.deals.length >= 1 && chunk.deals.length <= 50, `${file}: last chunk size`);
        for (const [j, deal] of chunk.deals.entries()) {
          const where = `${fl}/${file}#${j}`;
          assert.ok(Number.isSafeInteger(deal.seed) && deal.seed >= 0, `${where}: seed`);
          assert.ok(!seeds.has(deal.seed), `${where}: duplicate seed ${deal.seed}`);
          seeds.add(deal.seed);
          checkLayout(deal.layout, fl, where);
          if (fl === 'k3') assert.ok(!('line' in deal), `${where}: Draw 3 carries no line`);
          else checkLine(deal.line, fl, where);
        }
        total += chunk.deals.length;
      });
      assert.equal(total, index[fl].deals, 'deal count matches the index');
    });
  }
});

describe('dailies', () => {
  const FIRST = [2026, 12, 1];
  const LAST = [2028, 12, 31]; // required range; later months, if present, are checked too

  /** Every YYYYMMDD from FIRST to LAST inclusive (UTC math, no DST). */
  function dateKeys() {
    const out = [];
    for (let t = Date.UTC(...[FIRST[0], FIRST[1] - 1, FIRST[2]]); t <= Date.UTC(LAST[0], LAST[1] - 1, LAST[2]); t += 864e5) {
      const d = new Date(t);
      out.push(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`);
    }
    return out;
  }

  test('a file for every month covers every date with all four entries', () => {
    const keys = dateKeys();
    assert.equal(keys.length, 762);
    const months = [...new Set(keys.map((k) => `${k.slice(0, 4)}-${k.slice(4, 6)}`))];
    for (const m of months) assert.ok(existsSync(new URL(`daily/${m}.json`, ROOT)), `daily/${m}.json exists`);
    for (const m of months) {
      const file = readJson(`daily/${m}.json`);
      assert.equal(file.v, 1);
      for (const k of keys.filter((x) => x.startsWith(m.replace('-', '')))) {
        assert.ok(file.days[k], `${k} present`);
      }
    }
  });

  test('every day in every daily file is well formed', () => {
    const files = readdirSync(new URL('daily/', ROOT)).filter((f) => /^\d{4}-\d{2}\.json$/.test(f));
    for (const f of files) {
      const { days } = readJson(`daily/${f}`);
      const ym = f.slice(0, 7).replace('-', '');
      for (const [key, day] of Object.entries(days)) {
        assert.ok(key.startsWith(ym), `${key} belongs in ${f}`);
        assert.deepEqual(Object.keys(day).sort(), ['fc', 'k', 's1', 's2'], `${key}: four entries`);
        for (const g of ['k', 's1', 's2', 'fc']) {
          const e = day[g];
          const where = `${key}.${g}`;
          assert.ok(Number.isSafeInteger(e.seed) && e.seed >= 0, `${where}: seed`);
          assert.ok(!('line' in e), `${where}: dailies carry no line`);
          assert.ok(e.u === undefined || e.u === 1, `${where}: u flag`);
          checkLayout(e.layout, g === 'k' ? 'k1' : g, where);
        }
      }
    }
  });

  test('Klondike dailies are the Draw 1 deal of the date seed walk (seed >= dateSeed * 1000003)', () => {
    const { days } = readJson('daily/2026-12.json');
    for (const [key, day] of Object.entries(days)) {
      for (const g of ['k', 's1', 's2', 'fc']) {
        const walk = Number(key) * 1000003;
        assert.ok(day[g].seed >= walk && day[g].seed < walk + 200, `${key}.${g}: seed near walk start`);
      }
    }
  });
});
