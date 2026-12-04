import type { NodeSpec, SystemSpec } from './types.js';

/** Grid layout: layers are columns, `row` places a node inside its column. */
export const G = { NW: 176, NH: 58, COLW: 232, ROWH: 116, PX: 22, TOP: 92, BOT: 72 } as const;

export interface Box { x: number; y: number; w: number; cx: number; cy: number }

/** Widest a node gets to fit its name and description. Past this the text is cut short with "…". */
export const NW_MAX = 280;
/**
 * Node widths: each node is G.NW, or wider so its own name and description (tech) fit inside the box (up to
 * NW_MAX). Text widths are estimates from the font sizes the player draws with (name 13px bold,
 * description 10.5px monospace). Nodes sit at the left of their column; lines run outside the column's
 * widest node, so a wide node never has a line drawn through it.
 */
/** Estimated text widths of a node's name (13px bold) and description (10.5px monospace). */
export const NAME_W = { latin: 7.8, cjk: 13.2 }, TECH_W = { latin: 6.4, cjk: 10.6 };
export const textWidth = (s: string, f: { latin: number; cjk: number }) =>
  [...s].reduce((a, c) => a + (c.charCodeAt(0) > 0x2E7F ? f.cjk : f.latin), 0);
/** `s`, cut short with "…" if it is wider than `max`. */
export function fitText(s: string, max: number, f: { latin: number; cjk: number }): string {
  if (textWidth(s, f) <= max) return s;
  let out = '';
  for (const c of s) { if (textWidth(out + c + '…', f) > max) break; out += c; }
  return out + '…';
}
/** Where a node's text starts: after the icon tile, if it has one. */
export const nodeTextX = (n: Pick<NodeSpec, 'icon'>) => (n.icon ? 54 : 14);
export function widthOf(n: Pick<NodeSpec, 'icon' | 'label' | 'tech'>): number {
  const need = nodeTextX(n) + Math.max(textWidth(n.label, NAME_W), textWidth(n.tech ?? '', TECH_W)) + 12;
  return Math.min(NW_MAX, Math.max(G.NW, Math.ceil(need)));
}

/** Distance between columns and between rows. Never below G.COLW / G.ROWH; more room spreads nodes apart. */
export interface Spacing { colW?: number; rowH?: number }
export interface GroupRect { id: string; x: number; y: number; w: number; h: number; depth: number }

/**
 * Space a group box leaves around what it holds. Around nodes it stays inside half the gap between columns
 * and rows, so lines that run through the gaps don't run along a border. A box around another box steps out
 * further, and its top leaves room for its label above the inner box's label.
 */
const PAD_NODE = { side: 8, top: 24, bottom: 8 };
const PAD_GROUP = { side: 12, top: 28, bottom: 12 };

/** Polyline through `pts` with corners rounded by up to `r` (never more than half of either adjoining segment). */
export function roundedPath(pts: [number, number][], r: number): string {
  const f = (v: number) => +v.toFixed(1);
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1];
    const l0 = Math.hypot(x - px, y - py), l1 = Math.hypot(nx - x, ny - y);
    const k = Math.min(r, l0 / 2, l1 / 2);
    if (!k) { d += ` L${f(x)},${f(y)}`; continue; }
    const ax = x - ((x - px) / l0) * k, ay = y - ((y - py) / l0) * k;
    const bx = x + ((nx - x) / l1) * k, by = y + ((ny - y) / l1) * k;
    d += ` L${f(ax)},${f(ay)} Q${f(x)},${f(y)} ${f(bx)},${f(by)}`;
  }
  const [lx, ly] = pts[pts.length - 1];
  return `${d} L${f(lx)},${f(ly)}`;
}

export class Layout {
  readonly W: number;
  readonly H: number;
  readonly maxRow: number;
  /** Ids of the layers (columns) drawn, left to right. */
  readonly layers: string[];
  private col = new Map<string, number>();
  private rowOf = new Map<string, number>();
  private nodes = new Map<string, NodeSpec>();
  private system: SystemSpec;
  readonly colW: number;
  readonly rowH: number;
  /** Widest node of the layout (see widthOf). */
  readonly nw: number;
  /** Widest node of each drawn column. */
  private colMax: number[] = [];
  /** Space between one column's widest node and the next column. */
  readonly gap: number;
  /** Left edge of each drawn column. */
  private colX: number[] = [];

  /**
   * `keep` limits the layout to those nodes: columns with none of them are dropped, and rows that are empty
   * in every remaining column are closed up. Column order and the top-to-bottom order of nodes stay the same.
   */
  constructor(system: SystemSpec, keep?: Iterable<string>, spacing: Spacing = {}) {
    this.system = system;
    // Column widths come from every node of the system, not only the ones kept, so a flow's layout keeps
    // the same columns as the full diagram.
    this.nw = Math.max(G.NW, ...system.nodes.map(widthOf));
    // colW is the pitch of a column of standard-width nodes (G.NW + the gap). A column with a wider node
    // takes that much more room, and only that column: the gap between columns stays the same.
    this.gap = Math.max(G.COLW - G.NW, (spacing.colW ?? G.COLW) - G.NW);
    this.colW = G.NW + this.gap;
    this.rowH = Math.max(G.ROWH, spacing.rowH ?? G.ROWH);
    const only = keep ? new Set(keep) : null;
    const nodes = only ? system.nodes.filter(n => only.has(n.id)) : system.nodes;
    const usedLayers = new Set(nodes.map(n => n.layer));
    this.layers = system.layers.filter(l => !only || usedLayers.has(l.id)).map(l => l.id);
    this.layers.forEach((id, i) => this.col.set(id, i));
    const rows = only ? [...new Set(nodes.map(n => n.row))].sort((x, y) => x - y) : null;
    nodes.forEach(n => { this.nodes.set(n.id, n); this.rowOf.set(n.id, rows ? rows.indexOf(n.row) : n.row); });
    this.maxRow = Math.max(0, ...this.rowOf.values());
    this.colMax = this.layers.map(l => Math.max(G.NW, ...system.nodes.filter(n => n.layer === l).map(widthOf)));
    let x = G.PX;
    this.colX = this.colMax.map(w => { const at = x; x += w + this.gap; return at; });
    this.W = G.PX * 2 + this.columnsWidth + (Math.max(1, this.layers.length) - 1) * this.gap;
    this.H = G.TOP + this.maxRow * this.rowH + G.NH + G.BOT;
  }

  has(id: string) { return this.nodes.has(id); }
  /** Column index of a layer, or -1 when it is not drawn. */
  layerIndex(id: string) { return this.col.get(id) ?? -1; }

  layerX(i: number) { return this.colX[i] ?? G.PX + i * this.colW; }
  /** Total width of the drawn columns (their widest nodes), without the gaps. */
  get columnsWidth() { return this.colMax.reduce((a, w) => a + w, 0) || G.NW; }
  /** Widest node of a drawn column (its lane and the gap after it are measured from this). */
  columnWidth(i: number) { return this.colMax[i] ?? G.NW; }
  /** Width of a node's box. */
  width(id: string) { return widthOf(this.nodes.get(id) ?? this.system.nodes.find(n => n.id === id)!); }

  /**
   * Boxes for the groups that hold at least one node of this layout, outermost first (so inner boxes draw
   * on top). Each box wraps its nodes and inner boxes.
   */
  groups(): GroupRect[] {
    const defs = this.system.groups ?? [];
    const memo = new Map<string, GroupRect | null>();
    const rect = (id: string): GroupRect | null => {
      if (memo.has(id)) return memo.get(id)!;
      memo.set(id, null); // guards against a parent cycle; validate reports it
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, depth = 1;
      const take = (x: number, y: number, w: number, h: number, pad: typeof PAD_NODE) => {
        x0 = Math.min(x0, x - pad.side); y0 = Math.min(y0, y - pad.top);
        x1 = Math.max(x1, x + w + pad.side); y1 = Math.max(y1, y + h + pad.bottom);
      };
      for (const n of this.nodes.values()) if (n.group === id) { const B = this.box(n.id); take(B.x, B.y, B.w, G.NH, PAD_NODE); }
      for (const g of defs) if (g.parent === id) {
        const r = rect(g.id);
        if (r) { take(r.x, r.y, r.w, r.h, PAD_GROUP); depth = Math.max(depth, r.depth + 1); }
      }
      const out = x0 === Infinity ? null : { id, x: x0, y: y0, w: x1 - x0, h: y1 - y0, depth };
      memo.set(id, out);
      return out;
    };
    return defs.map(g => rect(g.id)).filter((r): r is GroupRect => !!r).sort((a, b) => b.depth - a.depth);
  }

  box(id: string): Box {
    const n = this.nodes.get(id)!;
    const x = this.layerX(this.col.get(n.layer)!), y = G.TOP + this.rowOf.get(id)! * this.rowH, w = widthOf(n);
    return { x, y, w, cx: x + w / 2, cy: y + G.NH / 2 };
  }

  private edgePt(A: Box, B: Box) {
    const dx = B.cx - A.cx, dy = B.cy - A.cy;
    const t = Math.min((A.w / 2 + 5) / Math.abs(dx || 1e-6), (G.NH / 2 + 5) / Math.abs(dy || 1e-6));
    return { x: A.cx + dx * t, y: A.cy + dy * t };
  }

  /** True when no node sits at `row` in any column strictly between columns `c0` and `c1`. */
  private rowFree(row: number, c0: number, c1: number): boolean {
    const lo = Math.min(c0, c1), hi = Math.max(c0, c1);
    for (const n of this.nodes.values()) {
      const c = this.col.get(n.layer)!;
      if (c > lo && c < hi && this.rowOf.get(n.id) === row) return false;
    }
    return true;
  }

  /**
   * Path from node a to node b.
   * Adjacent columns: a gentle curve, offset sideways so a request and its response don't overlap.
   * Columns further apart: an orthogonal route that runs vertically only in the gaps between columns and
   * horizontally only along a free row or the gaps between rows, so it never crosses a node.
   * `off = 0` gives the neutral path used for the faint topology lines.
   */
  route(aId: string, bId: string, off = 7): string {
    const a = this.nodes.get(aId)!, b = this.nodes.get(bId)!;
    const ra = this.rowOf.get(aId)!, rb = this.rowOf.get(bId)!;
    const A = this.box(aId), B = this.box(bId);
    const ca = this.col.get(a.layer)!, cb = this.col.get(b.layer)!;
    const span = Math.abs(ca - cb);
    if (span === 0 && Math.abs(ra - rb) > 1) {
      // Same column, rows apart: go round one side, inside the gap to the next column. The rightmost column
      // has only the page margin on its right, so it goes round the left instead; and the detour is kept
      // inside the drawing either way, so the SVG never clips it.
      const fwd = aId < bId, r = 12;
      const shift = off ? (fwd ? -9 : 9) : 0, lift = off ? (fwd ? 0 : 11) : 0;
      const side = ca === this.layers.length - 1 && this.layers.length > 1 ? -1 : 1;
      // Round the column's widest node, leaving each node from its own edge.
      const edge = side > 0 ? A.x + this.columnWidth(ca) : A.x;
      const raw = edge + side * (18 + lift);
      const tx = side > 0 ? Math.min(raw, this.W - 2) : Math.max(raw, 2);
      const xa = (side > 0 ? A.x + A.w : A.x) + side * 4, xb = (side > 0 ? B.x + B.w : B.x) + side * 4;
      const y0 = A.cy + shift / 2, y1 = B.cy + shift / 2, sv = Math.sign(y1 - y0) || 1;
      const k = side * r;
      return `M${xa},${y0} L${tx - k},${y0} Q${tx},${y0} ${tx},${y0 + sv * r} L${tx},${y1 - sv * r} Q${tx},${y1} ${tx - k},${y1} L${xb},${y1}`;
    }
    if (span > 1 || (span === 1 && Math.abs(ra - rb) > 1)) {
      // A request and its response travel in opposite directions; shifting both by a sign tied to the
      // id order keeps them on parallel, separate tracks.
      const s = off ? (aId < bId ? -off : off) * 0.8 : 0;
      const dir = Math.sign(cb - ca);
      // The gap after column c runs from its widest node to the next column; its middle is the track.
      const gapAfter = (c: number) => this.layerX(c) + this.columnWidth(c) + this.gap / 2;
      const xA = dir > 0 ? A.x + A.w + 4 : A.x - 4;          // leave A from the side facing B
      const xB = dir > 0 ? B.x - 4 : B.x + B.w + 4;          // enter B from the side facing A
      const gA = (dir > 0 ? gapAfter(ca) : gapAfter(ca - 1)) + s; // gap right after A's column
      const gB = (dir > 0 ? gapAfter(cb - 1) : gapAfter(cb)) + s; // gap right before B's column
      const yA = A.cy + s, yB = B.cy + s;
      let pts: [number, number][];
      if (this.rowFree(ra, ca, cb)) {
        // Along A's row, then drop into B's row in the gap before B.
        pts = ra === rb ? [[xA, yA], [xB, yB]] : [[xA, yA], [gB, yA], [gB, yB], [xB, yB]];
      } else if (this.rowFree(rb, ca, cb)) {
        pts = [[xA, yA], [gA, yA], [gA, yB], [xB, yB]];
      } else {
        // Both rows are blocked: use the gap between rows closest to the midpoint of the two nodes.
        const gapY = (k: number) => G.TOP + k * this.rowH - (this.rowH - G.NH) / 2;
        const mid = (A.cy + B.cy) / 2;
        let k = 0;
        for (let i = 1; i <= this.maxRow + 1; i++) if (Math.abs(gapY(i) - mid) < Math.abs(gapY(k) - mid)) k = i;
        const ty = gapY(k) + s;
        pts = [[xA, yA], [gA, yA], [gA, ty], [gB, ty], [gB, yB], [xB, yB]];
      }
      return roundedPath(pts, 10);
    }
    const p0 = this.edgePt(A, B), p1 = this.edgePt(B, A);
    const dx = p1.x - p0.x, dy = p1.y - p0.y, L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L;
    const x0 = p0.x + nx * off, y0 = p0.y + ny * off, x1 = p1.x + nx * off, y1 = p1.y + ny * off;
    const cx = (x0 + x1) / 2 + nx * off * 1.6, cy = (y0 + y1) / 2 + ny * off * 1.6;
    const f = (v: number) => v.toFixed(1);
    return `M${f(x0)},${f(y0)} Q${f(cx)},${f(cy)} ${f(x1)},${f(y1)}`;
  }
}
