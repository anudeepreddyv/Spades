// Where opponents sit around the table and where their played cards land.
//
// You are always at the bottom (your hand is below the table). Opponents are
// spread evenly clockwise from your left, along the left edge, across the
// top and down the right edge, so the next player to act sits on your left
// and, in a 2v2 game, your partner sits opposite you.
//
// The table starts as a square. If the seats or the played cards would
// overlap, it grows (wider on desktop, taller on phones) until they don't.
// If it reaches the edge of the screen and still doesn't fit, the seats and
// cards switch to their compact size.

export interface Pt { x: number; y: number }

export interface TableLayout {
  w: number;           // table width (px)
  h: number;           // table height (px)
  dense: boolean;      // compact seats (no card fan, short names)
  cardSize: 'table' | 'sm' | 'xs';  // size of the cards played on the table
  topRoom: number;     // space to leave above the table for the top row of seats
  seats: Pt[];         // seat centres, relative to the table's top-left corner
  cards: Pt[];         // played-card centres for each opponent
  me: Pt;              // where your own played card lands
}

interface Dims { seatW: number; seatH: number; cardW: number; cardH: number; dense: boolean; cardSize: TableLayout['cardSize'] }

// Seat sizes measured from the rendered seat (card fan + avatar + name chip).
// Tried in order until everything fits.
const TIERS: Dims[] = [
  { seatW: 100, seatH: 116, cardW: 56, cardH: 80, dense: false, cardSize: 'table' },  // desktop
  { seatW: 48, seatH: 52, cardW: 44, cardH: 64, dense: true, cardSize: 'sm' },        // compact
  { seatW: 48, seatH: 52, cardW: 38, cardH: 54, dense: true, cardSize: 'xs' },        // compact, small cards
];

const GAP = 8;        // gap between a seat and the table edge
const SEP = 6;        // minimum gap between two seats, or two cards
const PAD = 22;       // cards stay this far inside the table edge

function overlaps(a: Pt, b: Pt, w: number, h: number, sep: number) {
  return Math.abs(a.x - b.x) < w + sep && Math.abs(a.y - b.y) < h + sep;
}

function place(n: number, W: number, H: number, d: Dims) {
  const ox = d.seatW / 2 + GAP;
  const oy = d.seatH / 2 + GAP;

  // The ring the seat centres sit on: a rectangle just outside the table,
  // open at the bottom. Walk it clockwise from the bottom centre (you).
  const a1 = W / 2 + ox;        // bottom centre → bottom-left
  const a2 = H + oy;            // up the left side
  const a3 = W + 2 * ox;        // across the top
  const L = 2 * a1 + 2 * a2 + a3;

  // Cards sit on a smaller rectangle inside the table, at the same point
  // along each side as their seat, so each card lands in front of its player.
  const ix0 = PAD + d.cardW / 2, ix1 = W - PAD - d.cardW / 2;
  const iy0 = PAD + d.cardH / 2, iy1 = H - PAD - d.cardH / 2;

  const at = (dist: number): { seat: Pt; card: Pt } => {
    if (dist <= a1) {                       // bottom-left (not normally used)
      const f = dist / a1;
      return { seat: { x: W / 2 - f * a1, y: H }, card: { x: W / 2 - f * (W / 2 - ix0), y: iy1 } };
    }
    dist -= a1;
    if (dist <= a2) {                       // left side, going up
      const f = dist / a2;
      return { seat: { x: -ox, y: H - f * a2 }, card: { x: ix0, y: iy1 - f * (iy1 - iy0) } };
    }
    dist -= a2;
    if (dist <= a3) {                       // top, going right
      const f = dist / a3;
      return { seat: { x: -ox + f * a3, y: -oy }, card: { x: ix0 + f * (ix1 - ix0), y: iy0 } };
    }
    dist -= a3;
    if (dist <= a2) {                       // right side, going down
      const f = dist / a2;
      return { seat: { x: W + ox, y: -oy + f * a2 }, card: { x: ix1, y: iy0 + f * (iy1 - iy0) } };
    }
    dist -= a2;
    const f = Math.min(dist / a1, 1);       // bottom-right (not normally used)
    return { seat: { x: W + ox - f * a1, y: H }, card: { x: ix1 - f * (ix1 - W / 2), y: iy1 } };
  };

  const seats: Pt[] = [];
  const cards: Pt[] = [];
  if (n === 1) {
    const p = at(L / 2);
    seats.push(p.seat); cards.push(p.card);
  } else if (n > 1) {
    // Space everyone (you included) evenly around the ring, but never put a
    // seat low enough to hang below the table, where your hand is.
    const minStart = a1 + d.seatH / 2 + 4;
    const start = Math.max(L / (n + 1), minStart);
    const step = (L - 2 * start) / (n - 1);
    for (let k = 0; k < n; k++) {
      const p = at(start + k * step);
      seats.push(p.seat); cards.push(p.card);
    }
  }
  const me: Pt = { x: W / 2, y: iy1 };
  return { seats, cards, me };
}

function fits(p: { seats: Pt[]; cards: Pt[]; me: Pt }, d: Dims) {
  const { seats, cards, me } = p;
  for (let i = 0; i < seats.length; i++)
    for (let j = i + 1; j < seats.length; j++)
      if (overlaps(seats[i], seats[j], d.seatW, d.seatH, SEP)) return false;
  const all = [...cards, me];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++)
      if (overlaps(all[i], all[j], d.cardW, d.cardH, SEP)) return false;
  return true;
}

/**
 * @param n        number of opponents
 * @param availW   width available for the table and its side seats
 * @param availH   height available for the table and the top row of seats
 * @param compact  phone layout (compact seats and small cards from the start)
 * @param cap      preferred maximum size of the square table
 */
export function computeTableLayout(n: number, availW: number, availH: number, compact: boolean, cap: number): TableLayout {
  const attempt = (d: Dims): TableLayout & { ok: boolean } => {
    const sideRoom = n >= 2 ? 2 * (d.seatW + GAP) : 0;
    const topRoom = d.seatH + GAP + 4;
    const maxW = Math.max(160, availW - sideRoom);
    const maxH = Math.max(160, availH - topRoom);
    let W = Math.max(160, Math.min(maxW, maxH, cap));
    let H = W;
    let p = place(n, W, H, d);
    let guard = 0;
    while (!fits(p, d) && guard++ < 400) {
      const roomW = maxW - W, roomH = maxH - H;
      if (roomW <= 0 && roomH <= 0) break;
      if (roomW >= roomH) W = Math.min(maxW, W + 12);
      else H = Math.min(maxH, H + 12);
      p = place(n, W, H, d);
    }
    return { w: W, h: H, dense: d.dense, cardSize: d.cardSize, topRoom, ...p, ok: fits(p, d) };
  };

  // Phones start with compact seats; desktops with full-size ones
  const tiers = compact ? TIERS.slice(1) : TIERS;
  let last = attempt(tiers[0]);
  for (let i = 1; i < tiers.length && !last.ok; i++) last = attempt(tiers[i]);
  return last;
}
