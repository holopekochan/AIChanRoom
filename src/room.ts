// Room geometry (perspective floor), walk areas, path finding, and default furniture layouts.
import type { PlacedFurniture } from "./store";

export const WORLD_W = 1536;
export const WORLD_H = 1024;

export interface RoomGeom {
  id: string;
  name: string;
  backY: number; // where the back wall meets the floor
  ppm0: number; // pixels per metre at the back wall
  backL: number; // back wall x-range (side walls outside it)
  backR: number;
  ramp: number; // how many px below backY the side walls reach
}

export const ROOMS: Record<string, RoomGeom> = {
  wood: { id: "wood", name: "Old wooden house", backY: 548, ppm0: 570 / 2.7, backL: 205, backR: 1330, ramp: 60 },
  loft: { id: "loft", name: "Modern loft", backY: 578, ppm0: 600 / 3.0, backL: 130, backR: 1410, ramp: 45 },
  apartment: { id: "apartment", name: "Cozy apartment", backY: 603, ppm0: 580 / 2.6, backL: 0, backR: 1536, ramp: 1 },
  study: { id: "study", name: "Magic study", backY: 560, ppm0: 580 / 2.72, backL: 70, backR: 1490, ramp: 30 },
};

/** Window glass in each room's picture (x0, y0, x1, y1), for the weather outside. */
export const WINDOWS: Record<string, number[][]> = {
  wood: [[330, 135, 800, 395]],
  loft: [[147, 112, 482, 550], [523, 112, 1019, 550], [1061, 112, 1390, 550]],
  apartment: [[235, 205, 610, 415], [760, 90, 1355, 570]],
  study: [[545, 150, 820, 408]],
};

/** Where the wall clock hangs: x, y, radius, sideways squash (for a clock on a side wall). */
export const CLOCKS: Record<string, [number, number, number, number] | null> = {
  wood: [256, 215, 30, 1],
  loft: [66, 235, 34, 0.62],
  apartment: [1494, 300, 30, 1],
  study: null,
};

/**
 * The wide (ultrawide) room pictures are separate drawings: the day and the night picture of a room do not line up
 * with each other or with the normal picture. So each one carries its own measurements, in its own pixels:
 * floor = the row where the back wall meets the floor, clock = x, y, radius, sideways squash, windows = glass rects.
 */
export interface WideSpec {
  floor: number;
  clock: [number, number, number, number] | null;
  windows: number[][];
}
const WIDE_DAY: Record<string, WideSpec> = {
  wood: { floor: 630, clock: [558, 283, 30, 1], windows: [[644, 216, 1110, 480]] },
  loft: { floor: 630, clock: [280, 330, 34, 0.62], windows: [[400, 126, 784, 600], [824, 126, 1324, 600], [1374, 126, 1760, 600]] },
  apartment: { floor: 593, clock: [1815, 300, 30, 1], windows: [[560, 206, 930, 412], [1060, 82, 1660, 576]] },
  study: { floor: 548, clock: null, windows: [[844, 230, 1136, 416]] },
};
const WIDE_NIGHT: Record<string, WideSpec> = {
  wood: { floor: 565, clock: [573, 152, 23, 1], windows: [[650, 145, 1125, 405]] },
  loft: { floor: 563, clock: [316, 300, 32, 0.62], windows: [[553, 149, 827, 543], [860, 149, 1295, 543], [1337, 149, 1614, 543]] },
  apartment: { floor: 593, clock: [1888, 300, 26, 1], windows: [[655, 235, 1000, 410], [1145, 90, 1785, 500]] },
  study: { floor: 548, clock: null, windows: [[850, 195, 1125, 395]] },
};
export function wideSpec(room: string, night: boolean): WideSpec | null {
  return (night ? WIDE_NIGHT : WIDE_DAY)[room] ?? null;
}

export const FORESHORTEN = 0.7; // 1 m of depth shows as 0.7 of 1 m sideways

export class Floor {
  g: RoomGeom;
  constructor(g: RoomGeom) {
    this.g = g;
  }
  ppm(y: number): number {
    const g = this.g;
    return g.ppm0 * (1 + (0.5 * (y - g.backY)) / (WORLD_H - g.backY));
  }
  get walkTop() {
    return this.g.backY + 18;
  }
  get walkBottom() {
    return 968;
  }
  xMin(y: number) {
    const t = Math.max(0, 1 - (y - this.g.backY) / this.g.ramp);
    return Math.max(28, this.g.backL * t + 22);
  }
  xMax(y: number) {
    const t = Math.max(0, 1 - (y - this.g.backY) / this.g.ramp);
    return Math.min(WORLD_W - 28, WORLD_W - (WORLD_W - this.g.backR) * t - 22);
  }
  inside(x: number, y: number) {
    return y >= this.walkTop && y <= this.walkBottom && x >= this.xMin(y) && x <= this.xMax(y);
  }
  clamp(x: number, y: number): [number, number] {
    const yy = Math.min(this.walkBottom, Math.max(this.walkTop, y));
    return [Math.min(this.xMax(yy), Math.max(this.xMin(yy), x)), yy];
  }
  /** distance in metres between two floor points */
  metres(ax: number, ay: number, bx: number, by: number) {
    const p = this.ppm((ay + by) / 2);
    const dx = (bx - ax) / p;
    const dy = (by - ay) / (p * FORESHORTEN);
    return Math.hypot(dx, dy);
  }
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

// ---------------------------------------------------------------- path finding

const CW = 16; // cell width in px
const CH = 8; // cell height in px

export class NavGrid {
  cols: number;
  rows: number;
  y0: number;
  blocked: Uint8Array;
  floor: Floor;

  constructor(floor: Floor, obstacles: Rect[]) {
    this.floor = floor;
    this.y0 = floor.walkTop;
    this.cols = Math.ceil(WORLD_W / CW);
    this.rows = Math.ceil((floor.walkBottom - this.y0) / CH) + 1;
    this.blocked = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const [x, y] = this.center(c, r);
        if (!floor.inside(x, y)) this.blocked[r * this.cols + c] = 1;
      }
    }
    for (const o of obstacles) this.block(o);
    this.keepLargestArea();
  }

  /** Close off floor pockets that furniture has walled in, so nobody spawns or gets stuck there. */
  private keepLargestArea() {
    const N = this.cols * this.rows;
    const comp = new Int32Array(N).fill(-1);
    let best = -1;
    let bestSize = 0;
    const queue = new Int32Array(N);
    let id = 0;
    for (let i = 0; i < N; i++) {
      if (this.blocked[i] || comp[i] >= 0) continue;
      let qh = 0;
      let qt = 0;
      queue[qt++] = i;
      comp[i] = id;
      while (qh < qt) {
        const cur = queue[qh++];
        const c = cur % this.cols;
        const r = (cur / this.cols) | 0;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nc = c + dc;
          const nr = r + dr;
          if (!this.free(nc, nr)) continue;
          const ni = nr * this.cols + nc;
          if (comp[ni] >= 0) continue;
          comp[ni] = id;
          queue[qt++] = ni;
        }
      }
      if (qt > bestSize) {
        bestSize = qt;
        best = id;
      }
      id++;
    }
    this.sealed = 0;
    for (let i = 0; i < N; i++) {
      if (!this.blocked[i] && comp[i] !== best) {
        this.blocked[i] = 2;
        this.sealed++;
      }
    }
  }

  /** cells closed off because furniture walls them in */
  sealed = 0;

  block(o: Rect) {
    const c0 = Math.max(0, Math.floor(o.x0 / CW));
    const c1 = Math.min(this.cols - 1, Math.floor(o.x1 / CW));
    const r0 = Math.max(0, Math.floor((o.y0 - this.y0) / CH));
    const r1 = Math.min(this.rows - 1, Math.floor((o.y1 - this.y0) / CH));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.blocked[r * this.cols + c] = 1;
  }

  center(c: number, r: number): [number, number] {
    return [c * CW + CW / 2, this.y0 + r * CH + CH / 2];
  }
  cell(x: number, y: number): [number, number] {
    return [
      Math.min(this.cols - 1, Math.max(0, Math.floor(x / CW))),
      Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.y0) / CH))),
    ];
  }
  free(c: number, r: number) {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows && !this.blocked[r * this.cols + c];
  }
  freeAt(x: number, y: number) {
    const [c, r] = this.cell(x, y);
    return this.free(c, r);
  }

  nearestFree(x: number, y: number): [number, number] | null {
    const [c0, r0] = this.cell(x, y);
    if (this.free(c0, r0)) return [c0, r0];
    for (let rad = 1; rad < 40; rad++) {
      let best: [number, number] | null = null;
      let bd = Infinity;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
          const c = c0 + dc;
          const r = r0 + dr;
          if (!this.free(c, r)) continue;
          const d = dc * dc * CW * CW + dr * dr * CH * CH;
          if (d < bd) {
            bd = d;
            best = [c, r];
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** A* over the grid; returns world points (smoothed), ending exactly at the goal if it is free. */
  find(sx: number, sy: number, gx: number, gy: number): [number, number][] | null {
    const s = this.nearestFree(sx, sy);
    const g = this.nearestFree(gx, gy);
    if (!s || !g) return null;
    const N = this.cols * this.rows;
    const start = s[1] * this.cols + s[0];
    const goal = g[1] * this.cols + g[0];
    const gScore = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const heap = new MinHeap();
    const [gxw, gyw] = this.center(g[0], g[1]);
    const h = (i: number) => {
      const [x, y] = this.center(i % this.cols, (i / this.cols) | 0);
      return this.cost(x, y, gxw, gyw);
    };
    gScore[start] = 0;
    heap.push(start, h(start));
    let found = false;
    let iter = 0;
    while (heap.size && iter++ < 60000) {
      const cur = heap.pop();
      if (cur === goal) {
        found = true;
        break;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cc = cur % this.cols;
      const cr = (cur / this.cols) | 0;
      const [cx, cy] = this.center(cc, cr);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = cc + dc;
          const nr = cr + dr;
          if (!this.free(nc, nr)) continue;
          if (dr && dc && (!this.free(cc + dc, cr) || !this.free(cc, cr + dr))) continue;
          const ni = nr * this.cols + nc;
          if (closed[ni]) continue;
          const [nx, ny] = this.center(nc, nr);
          const ng = gScore[cur] + this.cost(cx, cy, nx, ny);
          if (ng < gScore[ni]) {
            gScore[ni] = ng;
            came[ni] = cur;
            heap.push(ni, ng + h(ni));
          }
        }
      }
    }
    if (!found) return null;
    const cells: number[] = [];
    for (let i = goal; i !== -1; i = came[i]) cells.push(i);
    cells.reverse();
    const pts: [number, number][] = cells.map((i) => this.center(i % this.cols, (i / this.cols) | 0));
    if (this.freeAt(gx, gy)) pts[pts.length - 1] = [gx, gy];
    pts[0] = [sx, sy];
    return this.smooth(pts);
  }

  cost(ax: number, ay: number, bx: number, by: number) {
    return this.floor.metres(ax, ay, bx, by);
  }

  lineFree(ax: number, ay: number, bx: number, by: number) {
    const steps = Math.ceil(Math.max(Math.abs(bx - ax) / (CW / 2), Math.abs(by - ay) / (CH / 2)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!this.freeAt(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
    }
    return true;
  }

  smooth(pts: [number, number][]): [number, number][] {
    if (pts.length <= 2) return pts;
    const out: [number, number][] = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.lineFree(pts[i][0], pts[i][1], pts[j][0], pts[j][1])) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  }

  randomFree(rng = Math.random): [number, number] | null {
    for (let k = 0; k < 200; k++) {
      const c = (rng() * this.cols) | 0;
      const r = (rng() * this.rows) | 0;
      if (this.free(c, r)) {
        const [x, y] = this.center(c, r);
        return [x + (rng() - 0.5) * CW * 0.8, y + (rng() - 0.5) * CH * 0.8];
      }
    }
    return null;
  }
}

class MinHeap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.ids.length;
  }
  push(id: number, key: number) {
    const a = this.ids;
    const k = this.keys;
    a.push(id);
    k.push(key);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [a[p], a[i]] = [a[i], a[p]];
      [k[p], k[i]] = [k[i], k[p]];
      i = p;
    }
  }
  pop(): number {
    const a = this.ids;
    const k = this.keys;
    const top = a[0];
    const lastId = a.pop()!;
    const lastK = k.pop()!;
    if (a.length) {
      a[0] = lastId;
      k[0] = lastK;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && k[l] < k[m]) m = l;
        if (r < a.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        [k[m], k[i]] = [k[i], k[m]];
        i = m;
      }
    }
    return top;
  }
}

// ---------------------------------------------------------------- default layouts

let uid = 0;
export function newId(prefix = "f") {
  uid++;
  return `${prefix}${Date.now().toString(36)}${uid}`;
}

/** A pleasant starting layout; positions are feet points on the floor. */
/**
 * The starting furniture for each room. Laid out in bands so everyone can walk everywhere:
 * things against the back wall, a walkway in front of them, a row of desks facing the viewer,
 * a second walkway, then a front row (desks with their backs to us, so their screens show).
 * The lounge (sofa, tea table, rug, record player) takes the right side.
 */
interface RoomPlan {
  aquarium: number;
  bookshelf: number;
  whiteboard: number;
  coat: number;
  lamp: [number, number]; // x, y offset from the back wall
  sofa: number;
  bigPlant: number;
  rowA: number; // y offset of the desks that face us
  rowB: number; // y of the front row
  frontSide?: boolean; // front row turned sideways, facing each other (shallow rooms)
  noSideTable?: boolean;
  plantY?: number;
  plantX?: number;
  aquariumY?: number;
  table: [number, number]; // tea / meeting table x, y offset
}
const PLANS: Record<string, RoomPlan> = {
  wood: { aquarium: 125, bookshelf: 345, whiteboard: 655, coat: 862, lamp: [195, 44], sofa: 1050, bigPlant: 1275, rowA: 200, rowB: 930, table: [1090, 252] },
  loft: { aquarium: 125, bookshelf: 270, whiteboard: 580, coat: 790, lamp: [905, 36], sofa: 1110, bigPlant: 1320, rowA: 180, rowB: 932, table: [1090, 252] },
  apartment: { aquarium: 125, bookshelf: 310, whiteboard: 600, coat: 860, lamp: [970, 36], sofa: 1170, bigPlant: 1410, rowA: 185, rowB: 945, frontSide: true, noSideTable: true, plantY: 9999, plantX: 0, table: [1060, 262] },
  study: { aquarium: 125, bookshelf: 210, whiteboard: 500, coat: 700, lamp: [990, 36], sofa: 1175, bigPlant: 1390, rowA: 190, rowB: 930, table: [1090, 252] },
};

export function defaultLayout(roomId: string): PlacedFurniture[] {
  const g = ROOMS[roomId] ?? ROOMS.wood;
  const p = PLANS[g.id] ?? PLANS.wood;
  const b = g.backY;
  const P = (type: string, x: number, y: number, rot = 0, device?: "desktop_pc" | "laptop"): PlacedFurniture => ({
    id: newId(),
    type,
    x,
    y: Math.round(y),
    rot,
    device,
  });
  const front = Math.min(p.rowB, 968 - 30);
  return [
    P("aquarium", p.aquarium, b + (p.aquariumY ?? 105)),
    P("bookshelf", p.bookshelf, b + 22),
    P("whiteboard", p.whiteboard, b + 26),
    P("coat_rack", p.coat, b + 24),
    P("floor_lamp", p.lamp[0], b + p.lamp[1]),
    P("sofa", p.sofa, b + 44),
    P("big_plant", p.bigPlant, b + 36),
    P("small_bookcase", 1450, b + 145),
    P("rug", p.table[0], b + p.table[1] - 20),
    P("meeting_table", p.table[0], b + p.table[1]),
    ...(p.plantY === 9999 ? [P("beanbag", 1385, front - 16)] : [P("plant", p.plantX ?? 60, Math.min(b + (p.plantY ?? 342), front))]),
    ...(p.noSideTable ? [] : [P("side_table", 1440, Math.min(b + 367, front + 10), 1)]),
    P("desk", 370, b + p.rowA, 0, "desktop_pc"),
    P("desk", 690, b + p.rowA, 0, "laptop"),
    p.frontSide ? P("desk", 220, front, 3, "desktop_pc") : P("desk", 370, front, 2, "desktop_pc"),
    p.frontSide ? P("desk", 700, front, 1, "laptop") : P("desk", 690, front, 2, "laptop"),
  ];
}
