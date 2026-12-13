/**
 * Sizes the game for the window. Three arrangements:
 *   phone — the app's portrait screen: status, board, tools, a row of 9 keys;
 *   desk  — wide windows (owner pick 7B): the 3×3 pad with the tools under
 *           it on the left, the board in the centre, the rail (install card +
 *           300 × 600 ad space) on the right, at least 150 px from the game;
 *   land  — short landscape phones: the board left, tools and 3×3 pad right.
 * Everything is derived from the board side, as the app derives its layout
 * from the screen (game_metrics.dart).
 */

export const RAIL_W = 300;
export const RAIL_GAP = 150; // AdSense: content ads ≥ 150 px from a game

/**
 * @param {number} W viewport width (CSS px)
 * @param {number} H viewport height available to the game (below the bar)
 * @returns {object} layout: mode, side, cell, span, disc, kw, kh, colw, rail
 */
export function computeLayout(W, H) {
  const wide = W >= 900 && H >= 521;
  const land = !wide && W > H && H < 521;

  if (wide) {
    // Desk: header above; status 30 + 8 gap above the board.
    const sideByH = H - 30 - 8 - 32;
    const kw = 60;
    const kgap = 14;
    const colw = 3 * kw + 2 * kgap + 24; // pad width + breathing room
    const fixedW = colw + 40 + 48; // left column + column gap + page margins
    const withRail = W - fixedW - RAIL_GAP - 8 - RAIL_W >= 420;
    const sideByW = withRail ? W - fixedW - RAIL_GAP - 8 - RAIL_W : W - fixedW;
    const side = Math.floor(Math.max(380, Math.min(600, sideByH, sideByW)));
    const kh = Math.round(Math.min(84, Math.max(66, side * 0.145)));
    return { mode: 'desk', side, cell: side / 9, span: side, disc: 58, kw, kh, kgap, colw, rail: withRail };
  }

  if (land) {
    const side = Math.floor(Math.max(240, Math.min(H - 30 - 6 - 12, W * 0.55)));
    const kh = Math.round(Math.max(46, Math.min(64, (side - 60 - 2 * 8) / 3 * 0.62)));
    const kw = Math.round(kh * 0.78);
    const kgap = 8;
    const disc = 40;
    const colw = Math.max(3 * kw + 2 * kgap, 4 * (disc + 20));
    return { mode: 'land', side, cell: side / 9, span: side, disc, kw, kh, kgap, colw, rail: false };
  }

  // Phone portrait (also tablets in portrait).
  const keyH = W >= 600 ? 72 : 58;
  const toolsH = W >= 600 ? 84 : 72;
  const fixed = 6 + 30 + 6 + 8 + 12 + toolsH + 8 + keyH + 8;
  const side = Math.floor(Math.max(240, Math.min(W - 12, H - fixed, 620)));
  const span = side >= W - 40 ? side : Math.min(W - 24, side + 80);
  const disc = Math.max(40, Math.min(W >= 600 ? 64 : 54, span * 0.14));
  const kw = Math.min((span / 9) * 0.8, W >= 600 ? 64 : 44);
  const spare = Math.max(0, H - fixed - side);
  return {
    mode: 'phone',
    side,
    cell: side / 9,
    span,
    disc,
    kw,
    kh: keyH,
    kgap: 0,
    colw: 0,
    rail: false,
    gapTop: 6 + spare * 0.3,
    gapMid: 12 + spare * 0.3,
  };
}

/** Writes a layout onto the game element as data-layout + custom properties. */
export function applyLayout(el, L) {
  el.dataset.layout = L.mode;
  const set = (k, v) => el.style.setProperty(k, typeof v === 'number' ? `${+v.toFixed(2)}px` : v);
  set('--side', L.side);
  set('--cell', L.cell);
  set('--span', L.span);
  set('--disc', L.disc);
  set('--kw', L.kw);
  set('--kh', L.kh);
  set('--kgap', L.kgap);
  set('--colw', L.colw);
  if (L.gapTop != null) set('--gap-top', L.gapTop);
  if (L.gapMid != null) set('--gap-mid', L.gapMid);
}
