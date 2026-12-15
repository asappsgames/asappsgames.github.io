// The landscape-phone arrangement (layout.js 'land'): the status row spans
// the board and the column, so the tools and pad stand beside the board
// alone and must never be taller than it, or the game outgrows the window.
//  - the column (tools + gap + 3 rows of keys) fits beside the board;
//  - the column is as wide as the tool row really is (gaps included; they
//    close on narrow windows before landscape gives up);
//  - the game fits the window's height wherever the board is above its floor;
//  - landscape is taken only where it gives a bigger board than portrait
//    (a near-square window keeps portrait), or where portrait has no room;
//  - a short window keeps landscape with a smaller board rather than
//    dropping to a portrait arrangement that overflows it.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { computeLayout } from '../../play/sudoku/js/ui/layout.js';

const TOOLS_H = 76; // the tallest a tool gets in landscape: badge 5 px above the 40 px disc + 4 + two caption lines
const toolsW = (tools, gap = 6) => tools * 60 + (tools - 1) * gap;
// the portrait arrangement's board for a window (layout.js), before its 240 px floor
const portraitSide = (W, H) => Math.min(W - 12, H - (78 + (W >= 600 ? 84 + 72 : 72 + 58)), 620);

// Every window here is under 521 px tall, so the page's wide query (min-height: 521px) never matches: wide is false.
function* landscapeWindows() {
  for (const tools of [4, 5]) {
    for (let H = 200; H < 521; H += 3) {
      for (let W = H + 1; W <= 1400; W += 7) yield { W, H, tools };
    }
  }
}

describe('landscape phones', () => {
  test('the tools and pad are never taller than the board', () => {
    let land = 0;
    for (const { W, H, tools } of landscapeWindows()) {
      const L = computeLayout(W, H, { tools, wide: false });
      if (L.mode !== 'land') continue;
      land++;
      const col = TOOLS_H + L.sgap + 3 * L.kh + 2 * L.kgap;
      assert.ok(col <= L.side, `${W}×${H}, ${tools} tools: column ${col} > board ${L.side}`);
      assert.ok(L.sgap >= 8 && L.kgap >= 6 && L.kh >= 41 && L.kw >= 32, `${W}×${H}, ${tools} tools: sgap ${L.sgap} kgap ${L.kgap} kh ${L.kh} kw ${L.kw}`);
    }
    assert.ok(land > 1000, `only ${land} landscape layouts checked`);
  });

  test('the column is as wide as the tool row, and board + column fit the window', () => {
    for (const { W, H, tools } of landscapeWindows()) {
      const L = computeLayout(W, H, { tools, wide: false });
      if (L.mode !== 'land') continue;
      assert.ok(L.tgap >= 0 && L.tgap <= 6, `${W}×${H}: tool gap ${L.tgap}`);
      assert.ok(L.colw >= toolsW(tools, L.tgap), `${W}×${H}: colw ${L.colw} < tool row ${toolsW(tools, L.tgap)}`);
      assert.ok(L.colw >= 3 * L.kw + 2 * L.kgap, `${W}×${H}: colw ${L.colw} narrower than the pad`);
      assert.ok(L.side + 24 + L.colw + 16 <= W, `${W}×${H}: ${L.side} + 24 + ${L.colw} + 16 > ${W}`);
    }
  });

  test('the game fits the window height wherever the board is above its 220 px floor', () => {
    for (const { W, H, tools } of landscapeWindows()) {
      const L = computeLayout(W, H, { tools, wide: false });
      if (L.mode !== 'land' || L.side <= 220) continue;
      assert.ok(6 + 30 + L.side + 12 <= H, `${W}×${H}: 6 + 30 + ${L.side} + 12 > ${H}`);
    }
  });

  test('a short window with room for the 220 px board and the tools (gaps closed) stays landscape', () => {
    for (const { W, H, tools } of landscapeWindows()) {
      if (W < 220 + 24 + toolsW(tools, 0) + 16 || portraitSide(W, H) >= 240) continue;
      assert.equal(computeLayout(W, H, { tools, wide: false }).mode, 'land', `${W}×${H}, ${tools} tools`);
    }
  });

  test('landscape only where its board is bigger than portrait\'s, or portrait has no room', () => {
    for (const { W, H, tools } of landscapeWindows()) {
      const L = computeLayout(W, H, { tools, wide: false });
      if (L.mode !== 'land') continue;
      const p = portraitSide(W, H);
      assert.ok(L.side > p || p < 240, `${W}×${H}, ${tools} tools: landscape board ${L.side}, portrait ${p}`);
    }
    const square = computeLayout(510, 505, { tools: 4 });
    assert.equal(square.mode, 'phone');
    assert.equal(square.side, 297);
  });

  test('the gaps between tools close before the board gives way', () => {
    const L = computeLayout(640, 500, { tools: 4 }); // the board's share of the width (352) needs the gaps closed to 2 px
    assert.equal(L.mode, 'land');
    assert.equal(L.side, 352);
    assert.equal(L.tgap, 2);
  });

  test('roomy landscape keeps the full gaps and keys', () => {
    const L = computeLayout(780, 314, { tools: 4 });
    assert.equal(L.mode, 'land');
    assert.equal(L.sgap, 16);
    assert.equal(L.kgap, 8);
    assert.equal(L.kh, 44);
    assert.equal(L.tgap, 6);
  });

  test('a 568 px wide phone with Undo on keeps landscape, the tool gaps closing first', () => {
    const L = computeLayout(568, 274, { tools: 5 }); // the old layout dropped this window to an overflowing portrait
    assert.equal(L.mode, 'land');
    assert.equal(L.side, 226);
    assert.equal(L.tgap, 0);
  });
});
