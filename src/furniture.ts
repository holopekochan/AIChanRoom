// Furniture pieces, including desk sets (table + chair + PC/laptop) that rotate in quarter turns.
import { Container, Graphics, PerspectiveMesh, Rectangle, Sprite, Texture } from "pixi.js";
import type { FurnFrame, FurnSheet } from "./assets";
import { FORESHORTEN, type Floor, type Rect } from "./room";
import type { PlacedFurniture, Style } from "./store";

const partCache = new WeakMap<Texture, Map<number, Texture>>();
/** the same picture from row `cut` down */
function partBelow(tex: Texture, cut: number): Texture {
  let m = partCache.get(tex);
  if (!m) partCache.set(tex, (m = new Map()));
  let t = m.get(cut);
  if (!t || t.destroyed) {
    t = new Texture({ source: tex.source, frame: new Rectangle(tex.frame.x, tex.frame.y + cut, tex.frame.width, tex.frame.height - cut) });
    m.set(cut, t);
  }
  return t;
}

export interface Spec {
  h: number; // height in metres
  d: number; // depth in metres
  label: string;
  obstacle?: boolean;
  flat?: boolean;
  onWall?: boolean;
}

export const SPEC: Record<string, Spec> = {
  desk: { h: 0.76, d: 0.7, label: "Desk set" },
  bookshelf: { h: 1.92, d: 0.42, label: "Bookshelf", onWall: true },
  whiteboard: { h: 1.78, d: 0.45, label: "Whiteboard" },
  plant: { h: 1.12, d: 0.45, label: "Plant" },
  floor_lamp: { h: 1.68, d: 0.32, label: "Floor lamp" },
  sofa: { h: 1.04, d: 0.86, label: "Sofa" },
  bed: { h: 1.15, d: 1.45, label: "Bed" },
  bed_pink: { h: 1.15, d: 1.45, label: "Pink Bed" },
  bed_blue: { h: 1.15, d: 1.45, label: "Sky Blue Bed" },
  bed_cat: { h: 1.15, d: 1.45, label: "Cat-Ear Bed" },
  mat: { h: 0.56, d: 1.25, label: "Nap mat", obstacle: false },
  meeting_table: { h: 0.72, d: 0.9, label: "Meeting table" },
  rug: { h: 0, d: 2.0, label: "Rug", flat: true, obstacle: false },
  // extra pieces from the overnight batch (used when their art exists)
  aquarium: { h: 1.42, d: 0.46, label: "Aquarium" },
  beanbag: { h: 0.78, d: 0.8, label: "Beanbag" },
  side_table: { h: 0.76, d: 0.46, label: "Snack table" },
  snack_table: { h: 0.76, d: 0.46, label: "Snack table" },
  coat_rack: { h: 1.78, d: 0.4, label: "Coat rack" },
  big_plant: { h: 1.68, d: 0.5, label: "Big plant" },
  large_plant: { h: 1.68, d: 0.5, label: "Big plant" },
  record_shelf: { h: 1.2, d: 0.42, label: "Record player shelf" },
  small_bookcase: { h: 1.2, d: 0.42, label: "Record player shelf" },
  drink: { h: 1.15, d: 0.42, label: "Coffee bar" },
};

export function specFor(type: string): Spec {
  return SPEC[type] ?? { h: 1.0, d: 0.5, label: type.replace(/_/g, " ") };
}

export interface FurnCtx {
  sheet: FurnSheet;
  floor: Floor;
  style: Style;
  /** standing character height in px at floor y */
  charH: (y: number) => number;
  fit: Record<string, number>;
}

export interface Seat {
  x: number;
  y: number;
  z: number;
  pose: "type_side" | "type_front" | "type_back";
  mirror: boolean;
  seatPx: number; // seat height in px the figure should sit at
  topPx: number; // table-top height in px (where the keyboard is)
  /** side desks: height in px of the keys the hands rest on */
  keysPx?: number;
  /** side desks: x where the typing fingertips should land (on the keyboard) */
  handX?: number;
  approach: [number, number];
  /** set by the game when no free floor leads to the chair */
  off?: boolean;
}

export interface Spot {
  x: number;
  y: number;
  face: "front" | "back" | "left" | "right";
  kind: string;
  seatPx?: number;
  taken?: string;
  /** set by the game when furniture or walls cut the spot off */
  off?: boolean;
}

const MAX_TABLETOP_ASPECT = 1.6;
const DIR_VIEWS: Record<number, [string, boolean]> = { 0: ["front", false], 1: ["side", false], 2: ["back", false], 3: ["side", true] };

export class Furniture {
  data: PlacedFurniture;
  sprites: Container[] = [];
  floorParts: Container[] = [];
  footprint: Rect[] = [];
  seat: Seat | null = null;
  spots: Spot[] = [];
  screen: ScreenFx | null = null;
  chairSprite: Sprite | null = null;
  bounds: Rect = { x0: 0, y0: 0, x1: 0, y1: 0 };
  glowAt: [number, number] | null = null;
  occupant: string | null = null;
  topY = 0; // for things placed on top
  musicAt: [number, number] | null = null; // record player
  steamAt: [number, number] | null = null; // a cup or teapot
  tankAt: number[] | null = null; // fish tank water: x0, x1, yTop, yBottom

  constructor(data: PlacedFurniture) {
    this.data = data;
  }

  get type() {
    return this.data.type;
  }

  destroy() {
    for (const s of [...this.sprites, ...this.floorParts]) {
      const geo = (s as Container & { geometry?: { destroy(): void } }).geometry;
      s.destroy({ children: true });
      geo?.destroy(); // meshes (the rug) don't free their geometry on their own
    }
    this.sprites = [];
    this.floorParts = [];
    this.screen = null;
  }

  build(ctx: FurnCtx) {
    this.destroy();
    this.footprint = [];
    this.spots = [];
    this.seat = null;
    this.glowAt = null;
    this.chairSprite = null;
    this.musicAt = null;
    this.steamAt = null;
    this.tankAt = null;
    if (this.type === "desk") this.buildDesk(ctx);
    else if (this.type === "rug") this.buildRug(ctx);
    else this.buildGeneric(ctx);
    this.computeBounds();
  }

  private place(frame: FurnFrame, x: number, y: number, heightPx: number, mirror: boolean, z: number): Sprite {
    const s = new Sprite(frame.tex);
    s.anchor.set(0.5, 1);
    const k = heightPx / frame.h;
    s.scale.set(mirror ? -k : k, k);
    s.position.set(x, y);
    s.zIndex = z;
    this.sprites.push(s);
    return s;
  }

  private computeBounds() {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const s of [...this.sprites, ...this.floorParts]) {
      const b = s.getBounds();
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.width);
      y1 = Math.max(y1, b.y + b.height);
    }
    this.bounds = { x0, y0, x1, y1 };
  }

  // ---------------------------------------------------------------- desks
  private buildDesk(ctx: FurnCtx) {
    const { x, y } = this.data;
    const rot = ((this.data.rot % 4) + 4) % 4;
    const it = ctx.sheet.items;
    const H = ctx.charH(y);
    const ppm = ctx.floor.ppm(y);
    const fit = ctx.fit;
    const device = this.data.device ?? "desktop_pc";
    const devK = device === "desktop_pc" ? 0.46 : 0.35;
    const topPx = (ctx.style === "chibi" ? 0.58 : 0.485) * H;
    // side view in chibi: their hands are only ~0.14 of their height above their seat, so the chair has to be higher under the same
    // table or they float above it. (Front and back views hide the seat, and a bigger chair back would hide the sitter.)
    const seatForChair = (f: FurnFrame, side = false) => (side && ctx.style === "chibi" ? 0.725 : f.seat && f.seat > f.h * 0.58 ? 0.55 : 0.6) * topPx;
    const chairFit = (f: FurnFrame, seatPx: number) => (f.h * seatPx) / Math.max(1, f.h - (f.seat ?? f.h * 0.53));
    const depthPx = 0.55 * ppm * FORESHORTEN;
    let chairW = 0;
    let tW = 0;
    if (rot === 1 || rot === 3) {
      const m = rot === 3 ? -1 : 1;
      const ch = it.chair.side_left;
      const seatPx = seatForChair(ch, true);
      const chH = chairFit(ch, seatPx);
      chairW = (ch.w * chH) / ch.h;
      const seatX = x + m * 0.11 * H;
      const chairX = seatX + m * 0.08 * chairW;
      this.chairSprite = this.place(ch, chairX, y - 1, chH, m < 0, y - 1);
      const hx = seatX + m * (fit.type_side_hx ?? -0.23) * H;
      const t = it.work_table.end;
      const tk = topPx / (t.h - (t.top ?? 0));
      tW = t.w * tk;
      const tableX = hx + m * 0.015 * H;
      // The end view shows the table top from slightly above. Layers, back to front: whole table, computer standing on
      // that top, the sitter (so her hands are over the keyboard), then the table again from the top's near edge down
      // (so her legs stay under it).
      const surf = 0.08 * topPx; // how far down the picture the visible top reaches
      this.place(t, tableX, y + 2, t.h * tk, m < 0, y - 2);
      const tableTop = y + 2 - (t.h - (t.top ?? 0)) * tk;
      const cut = Math.round((t.top ?? 0) + surf / tk);
      this.place({ ...t, tex: partBelow(t.tex, cut), h: t.h - cut }, tableX, y + 2, (t.h - cut) * tk, m < 0, y + 2);
      const dv = it[device].side_turned;
      const devX = tableX + m * tW * (device === "desktop_pc" ? 0.04 : 0.02);
      const ds = this.place(dv, devX, tableTop + surf, devK * topPx, m < 0, y - 0.5);
      if (dv.screen) {
        this.screen = new ScreenFx(ds, dv, true);
        this.sprites.push(this.screen.g);
      }
      // the keyboard lies on the top, a little below its far edge
      this.seat = { x: seatX, y, z: y, pose: "type_side", mirror: m < 0, seatPx, topPx, keysPx: topPx - 0.035 * topPx, handX: hx + m * 0.03 * H, approach: [chairX + m * (chairW / 2 + 0.25 * ppm), y + 4] };
      const xa = Math.min(tableX - tW / 2, chairX - chairW / 2);
      const xb = Math.max(tableX + tW / 2, chairX + chairW / 2);
      this.footprint.push({ x0: xa, x1: xb, y0: y - depthPx, y1: y + 6 });
      this.glowAt = [devX, tableTop - devK * topPx * 0.5];
      this.topY = tableTop;
    } else if (rot === 0) {
      const d = 0.075 * ppm;
      const ch = it.chair.front;
      const seatPx = seatForChair(ch);
      const chH = chairFit(ch, seatPx);
      chairW = (ch.w * chH) / ch.h;
      const t = it.work_table.far_side;
      const tk = topPx / (t.h - (t.top ?? 0));
      tW = t.w * tk;
      const seatX = x;
      this.chairSprite = this.place(ch, seatX, y - d, chH, false, y - d);
      this.place(t, x, y, t.h * tk, false, y);
      const tableTop = y - (t.h - (t.top ?? 0)) * tk;
      const dv = it[device].back;
      const devX = x + (device === "desktop_pc" ? tW * 0.04 : 0);
      this.place(dv, devX, tableTop + 3, devK * topPx, false, y + 1);
      this.seat = { x: seatX, y: y - d + 1, z: y - d + 0.5, pose: "type_front", mirror: false, seatPx, topPx, approach: [x - tW / 2 - 0.22 * ppm, y - d] };
      this.footprint.push({ x0: x - tW / 2, x1: x + tW / 2, y0: y - d - depthPx * 0.9, y1: y + 6 });
      this.glowAt = [devX, tableTop - devK * topPx * 0.5];
      this.topY = tableTop;
    } else {
      const dt = 0.28 * ppm * FORESHORTEN;
      const t = it.work_table.sitter_side;
      const tk = topPx / (t.h - (t.top ?? 0));
      tW = t.w * tk;
      this.place(t, x, y - dt, t.h * tk, false, y - dt);
      const tableTop = y - dt - (t.h - (t.top ?? 0)) * tk;
      const dv = it[device].front;
      const devX = x + tW * 0.03;
      const ds = this.place(dv, devX, tableTop + 4, devK * topPx, false, y - dt + 1);
      if (dv.screen) {
        this.screen = new ScreenFx(ds, dv, false);
        this.sprites.push(this.screen.g);
      }
      const ch = it.chair.back;
      const seatPx = seatForChair(ch);
      const chH = chairFit(ch, seatPx);
      chairW = (ch.w * chH) / ch.h;
      const seatX = x;
      this.chairSprite = this.place(ch, seatX, y + 2, chH, false, y + 2);
      this.seat = { x: seatX, y: y + 1, z: y + 1, pose: "type_back", mirror: false, seatPx, topPx, approach: [x - tW / 2 - 0.22 * ppm, y + 3] };
      this.footprint.push({ x0: x - tW / 2, x1: x + tW / 2, y0: y - dt - depthPx * 0.8, y1: y + 6 });
      this.glowAt = [devX, tableTop - devK * topPx * 0.5];
      this.topY = tableTop;
    }
  }

  // ---------------------------------------------------------------- rugs
  private buildRug(ctx: FurnCtx) {
    const f = ctx.sheet.items.rug?.top;
    if (!f) return;
    const { x, y } = this.data;
    const rot = ((this.data.rot % 4) + 4) % 4;
    const side = rot === 1 || rot === 3;
    const ppm = ctx.floor.ppm(y);
    const fs = ctx.style === "chibi" ? 0.95 : 1;
    const wM = (side ? 1.7 : 2.6) * fs;
    const dM = (side ? 2.6 : 1.7) * fs;
    const yBack = y - (dM / 2) * ppm * FORESHORTEN;
    const yFront = y + (dM / 2) * ppm * FORESHORTEN;
    const wBack = wM * ctx.floor.ppm(yBack);
    const wFront = wM * ctx.floor.ppm(yFront);
    const corners: [number, number][] = [
      [x - wBack / 2, yBack],
      [x + wBack / 2, yBack],
      [x + wFront / 2, yFront],
      [x - wFront / 2, yFront],
    ];
    const [c0, c1, c2, c3] = [0, 1, 2, 3].map((i) => corners[(i + rot) % 4]);
    const mesh = new PerspectiveMesh({
      texture: f.tex,
      verticesX: 8,
      verticesY: 8,
      x0: c0[0],
      y0: c0[1],
      x1: c1[0],
      y1: c1[1],
      x2: c2[0],
      y2: c2[1],
      x3: c3[0],
      y3: c3[1],
    });
    mesh.zIndex = yBack;
    this.floorParts.push(mesh);
  }

  // ---------------------------------------------------------------- everything else
  private buildGeneric(ctx: FurnCtx) {
    const { x, y } = this.data;
    const rot = ((this.data.rot % 4) + 4) % 4;
    const views = ctx.sheet.items[this.type];
    if (!views) return;
    const sp = specFor(this.type);
    const ppm = ctx.floor.ppm(y);
    const fs = ctx.style === "chibi" ? 0.88 : 1;
    let view: string;
    let mirror = false;
    if (this.type === "meeting_table") {
      view = rot === 0 ? "long_side" : rot === 2 ? "other_side" : "end";
      mirror = rot === 3;
    } else {
      [view, mirror] = DIR_VIEWS[rot];
    }
    const f = views[view] ?? views.front ?? Object.values(views)[0];
    const front = views.front ?? views.long_side ?? f;
    const tallCrest = this.type === "sofa" && front.w / front.h < 1.4 ? 1.18 : 1;
    const side = rot === 1 || rot === 3;
    const isBed = this.type.startsWith("bed");
    const isMat = this.type === "mat";
    let hPx = sp.h * tallCrest * ppm * fs;
    if (side && (isBed || isMat)) {
      const targetSideW = (isMat ? 1.35 : 1.95) * ppm * fs;
      hPx = Math.min(hPx, targetSideW * (f.h / Math.max(1, f.w)));
    }
    const s = this.place(f, x, y, hPx, mirror, y);
    const widthM = (front.w / front.h) * sp.h * tallCrest * fs;
    const depthM = sp.d * fs;
    const fx = side && (isBed || isMat) ? hPx * (f.w / Math.max(1, f.h)) : (side ? depthM : widthM) * ppm;
    const fy = (side ? widthM : depthM) * ppm * FORESHORTEN;
    this.footprint.push({ x0: x - fx / 2 + 4, x1: x + fx / 2 - 4, y0: y - fy, y1: y + 6 });
    const off = 0.4 * ppm * FORESHORTEN;
    const sideOff = 0.34 * ppm;
    const frontSpot = (kind: string, dx = 0): Spot =>
      rot === 0
        ? { x: x + dx, y: y + off, face: "back", kind }
        : rot === 2
          ? { x: x - dx, y: y - fy - off * 0.8, face: "front", kind }
          : rot === 1
            ? { x: x - fx / 2 - sideOff, y: y - fy * 0.35, face: "right", kind }
            : { x: x + fx / 2 + sideOff, y: y - fy * 0.35, face: "left", kind };
    const topY = y - (f.top !== undefined ? (f.h - f.top) * (hPx / f.h) : hPx);
    this.topY = topY;
    switch (this.type) {
      case "bookshelf":
        this.spots.push(frontSpot("read"));
        break;
      case "record_shelf":
      case "small_bookcase":
        // the record player on top
        this.spots.push(frontSpot("music", -fx * 0.05));
        this.musicAt = [x, topY + hPx * 0.12];
        break;
      case "side_table":
      case "snack_table":
      case "drink":
        this.spots.push({ x: x - fx / 2 - 0.32 * ppm, y: y + 2, face: "right", kind: this.type === "drink" ? "tea" : "snack" });
        this.spots.push({ x: x + fx / 2 + 0.32 * ppm, y: y + 2, face: "left", kind: this.type === "drink" ? "tea" : "snack" });
        this.steamAt = [x, topY + hPx * 0.14];
        break;
      case "coat_rack":
        this.spots.push({ x: x - 0.38 * ppm, y: y + 4, face: "right", kind: "coat" });
        this.spots.push({ x: x + 0.38 * ppm, y: y + 4, face: "left", kind: "coat" });
        break;
      case "whiteboard":
        this.spots.push(frontSpot("whiteboard", -fx * 0.12));
        break;
      case "plant":
      case "big_plant":
      case "large_plant":
        this.spots.push({ x: x - fx / 2 - 0.32 * ppm, y: y + 2, face: "right", kind: "plant" });
        this.spots.push({ x: x + fx / 2 + 0.32 * ppm, y: y + 2, face: "left", kind: "plant" });
        break;
      case "aquarium":
        this.spots.push(frontSpot("look"));
        if (!side) this.tankAt = [x - fx * 0.34, x + fx * 0.34, topY + hPx * 0.14, y - hPx * 0.57];
        else this.tankAt = [x - fx * 0.22, x + fx * 0.22, topY + hPx * 0.14, y - hPx * 0.57];
        break;
      case "sofa":
      case "beanbag":
      case "bed":
      case "bed_pink":
      case "bed_blue":
      case "bed_cat":
      case "mat":
        if (this.type === "beanbag" || this.type.startsWith("bed") || this.type === "mat" || rot === 0) {
          const n = this.type === "sofa" ? 2 : 1;
          const seatPx = f.seat !== undefined ? ((f.h - f.seat) / f.h) * hPx : hPx * (this.type === "mat" ? 0.22 : 0.44);
          const kind = this.type.startsWith("bed") || this.type === "mat" ? "sleep" : "relax";
          const sleepFace = kind === "sleep" ? (rot === 1 ? "left" : rot === 3 ? "right" : "front") : "front";
          for (let i = 0; i < n; i++) {
            const sx = n === 1 ? x : x + (i === 0 ? -1 : 1) * fx * 0.21;
            this.spots.push({ x: sx, y: y - fy * 0.22, face: sleepFace, kind, seatPx });
          }
        }
        break;
      case "meeting_table": {
        const w2 = fx / 2;
        const drinkViews = ctx.sheet.items.drink;
        const drFront = drinkViews?.front;
        const isTabletopDrink = drFront && drFront.h / drFront.w < MAX_TABLETOP_ASPECT;
        if (!side) {
          // stand behind (facing us) and in front (backs to us)
          for (const t of [-0.6, 0, 0.6]) this.spots.push({ x: x + t * w2, y: y - fy - 0.25 * ppm * FORESHORTEN, face: "front", kind: "meet" });
          for (const t of [-0.45, 0.45]) this.spots.push({ x: x + t * w2, y: y + 0.35 * ppm * FORESHORTEN, face: "back", kind: "meet" });
          this.spots.push({ x: x - w2 - 0.35 * ppm, y: y - fy / 2, face: "right", kind: "meet" });
          this.spots.push({ x: x + w2 + 0.35 * ppm, y: y - fy / 2, face: "left", kind: "meet" });
          // a second ring for big meetings
          for (const t of [-0.3, 0.3]) this.spots.push({ x: x + t * w2, y: y - fy - 0.8 * ppm * FORESHORTEN, face: "front", kind: "meet" });
          for (const t of [-0.9, 0, 0.9]) this.spots.push({ x: x + t * w2, y: y + 0.95 * ppm * FORESHORTEN, face: "back", kind: "meet" });
          if (isTabletopDrink) {
            const dr = (rot === 2 ? drinkViews?.back : drinkViews?.front) ?? drFront;
            const dx = x + (rot === 2 ? 1 : -1) * w2 * 0.3;
            const dy = topY + hPx * 0.16;
            const dh = 0.28 * ppm * fs;
            this.place(dr, dx, dy, dh, false, y + 0.5);
            this.steamAt = [dx, dy - dh * 0.45];
            this.spots.push({ x: dx - 0.08 * ppm, y: y + 0.32 * ppm * FORESHORTEN, face: "back", kind: "tea" });
          }
        } else {
          for (const t of [-0.5, 0.5]) {
            this.spots.push({ x: x - fx / 2 - 0.35 * ppm, y: y - fy / 2 + t * fy * 0.6, face: "right", kind: "meet" });
            this.spots.push({ x: x + fx / 2 + 0.35 * ppm, y: y - fy / 2 + t * fy * 0.6, face: "left", kind: "meet" });
          }
          this.spots.push({ x, y: y - fy - 0.25 * ppm * FORESHORTEN, face: "front", kind: "meet" });
          this.spots.push({ x, y: y + 0.35 * ppm * FORESHORTEN, face: "back", kind: "meet" });
          for (const t of [-1, 1]) {
            this.spots.push({ x: x - fx / 2 - 0.95 * ppm, y: y - fy / 2 + t * fy * 0.4, face: "right", kind: "meet" });
            this.spots.push({ x: x + fx / 2 + 0.95 * ppm, y: y - fy / 2 + t * fy * 0.4, face: "left", kind: "meet" });
          }
          if (isTabletopDrink) {
            const dr = drinkViews?.side ?? drFront;
            const dy = topY + hPx * 0.16;
            const dh = 0.28 * ppm * fs;
            this.place(dr, x, dy, dh, rot === 3, y + 0.5);
            this.steamAt = [x, dy - dh * 0.45];
            this.spots.push({ x: x - fx / 2 - 0.35 * ppm, y: y - fy * 0.25, face: "right", kind: "tea" });
          }
        }
        break;
      }
      case "floor_lamp":
        this.glowAt = [x, y - hPx * 0.85];
        break;
    }
    void s;
  }
}

// ---------------------------------------------------------------- the PC screen: code lines appear as the AI answers

const LINE_COLORS = [0x7ee787, 0x79c0ff, 0xd2a8ff, 0xffa657, 0xe6edf3, 0xe6edf3, 0xe6edf3];

export class ScreenFx {
  g: Graphics;
  box: number[];
  lines: { w: number; c: number; indent: number }[] = [];
  active = false;
  mode: "code" | "browse" | "fail" = "code";
  pending = 0;
  cursor = 0;
  private skew: boolean;
  private fadeOut = 0;
  private dirty = true;
  private blink = -1;
  private blocks: { x: number; y: number; w: number; h: number; c: number }[] = [];
  private scrollT = 0;
  constructor(device: Sprite, frame: FurnFrame, skew: boolean) {
    // the screen's box in the device's own pixels, moved so (0,0) is the device's bottom-centre anchor
    const [x0, y0, x1, y1] = frame.screen!;
    this.box = [x0 - frame.w / 2, y0 - frame.h, x1 - frame.w / 2, y1 - frame.h];
    this.g = new Graphics();
    this.g.eventMode = "none";
    this.g.position.copyFrom(device.position);
    this.g.scale.copyFrom(device.scale);
    this.g.zIndex = device.zIndex + 0.01;
    this.skew = skew;
  }
  /** "code" while working on a real task, "browse" while just using the PC, "fail" when a build breaks */
  start(mode: "code" | "browse" | "fail" = "code") {
    this.active = true;
    this.mode = mode;
    this.fadeOut = 0;
    this.g.alpha = 1;
    this.lines = [];
    this.blocks = [];
    this.pending = 0;
    this.dirty = true;
    if (mode === "code") this.newLine();
  }
  stop() {
    if (!this.active) return;
    this.active = false;
    this.fadeOut = 0.6; // dim out instead of snapping back
  }
  feed(chars: number) {
    this.pending += chars;
  }
  private newLine() {
    const indent = Math.random() < 0.4 ? 1 + ((Math.random() * 3) | 0) : 0;
    this.lines.push({ w: 0, c: LINE_COLORS[(Math.random() * LINE_COLORS.length) | 0], indent });
  }
  /** the screen outline: a trapezoid for monitors turned to the side */
  private shape(g: Graphics, inset: number) {
    const [x0, y0, x1, y1] = this.box;
    const bh = y1 - y0;
    if (!this.skew) return g.rect(x0 + inset, y0 + inset, x1 - x0 - inset * 2, bh - inset * 2);
    return g.poly([x0 + inset, y0 + inset, x1 - inset, y0 + bh * 0.08 + inset, x1 - inset, y1 - bh * 0.1 - inset, x0 + inset, y1 - inset]);
  }
  update(dt: number) {
    const g = this.g;
    if (!this.active) {
      if (this.fadeOut > 0) {
        this.fadeOut = Math.max(0, this.fadeOut - dt);
        g.alpha = this.fadeOut / 0.6;
        if (this.fadeOut <= 0) {
          g.clear();
          this.lines = [];
        }
      }
      return;
    }
    const [x0, y0, x1, y1] = this.box;
    const bw = x1 - x0;
    const bh = y1 - y0;
    const top = this.skew ? bh * 0.1 : 0;
    const usableH = bh - top - (this.skew ? bh * 0.1 : 0);
    const lineH = Math.max(6, usableH / 12);
    const pad = bw * 0.07;
    if (this.mode === "browse") {
      // a web page or picture viewer: blocks that scroll up now and then
      this.scrollT -= dt;
      if (this.scrollT <= 0 || !this.blocks.length) {
        this.scrollT = 1.2 + Math.random() * 2.2;
        this.blocks = [];
        let yy = y0 + top + pad;
        const palette = [0xffd6e7, 0xc7e3ff, 0xd8f5c8, 0xfff1b8, 0xe6dcff];
        this.blocks.push({ x: x0 + pad, y: yy, w: bw - pad * 2, h: lineH * 0.8, c: 0x8fb8ff });
        yy += lineH * 1.3;
        while (yy < y0 + top + usableH - lineH * 1.5) {
          const pic = Math.random() < 0.45;
          const h = pic ? lineH * 2.6 : lineH * 0.45;
          this.blocks.push({ x: x0 + pad, y: yy, w: pic ? (bw - pad * 2) * 0.55 : (bw - pad * 2) * (0.5 + Math.random() * 0.5), h, c: pic ? palette[(Math.random() * palette.length) | 0] : 0xb8c2d6 });
          yy += h + lineH * 0.5;
        }
        this.dirty = true;
      }
      if (!this.dirty) return;
      this.dirty = false;
      g.clear();
      this.shape(g, 1).fill({ color: 0xf6f8fc, alpha: 0.96 });
      for (const b of this.blocks) g.rect(b.x, b.y, b.w, b.h).fill({ color: b.c, alpha: 0.95 });
      return;
    }
    if (this.mode === "fail") {
      if (!this.dirty) return;
      this.dirty = false;
      g.clear();
      this.shape(g, 1).fill({ color: 0x4a0f1c, alpha: 0.96 });
      const cx = x0 + bw / 2;
      const cy = y0 + top + usableH * 0.42;
      const r = Math.min(bw, usableH) * 0.2;
      g.moveTo(cx - r, cy - r).lineTo(cx + r, cy + r).moveTo(cx + r, cy - r).lineTo(cx - r, cy + r).stroke({ color: 0xff6b7d, width: r * 0.5, cap: "round" });
      for (const [i, w] of [0.62, 0.4].entries()) g.rect(cx - (bw * w) / 2, y0 + top + usableH * (0.76 + i * 0.1), bw * w, lineH * 0.4).fill({ color: 0xffb3bd, alpha: 0.9 });
      return;
    }
    // pour pending characters into lines, a few per frame so it looks typed
    if (this.pending > 0) {
      const take = Math.min(this.pending, Math.max(1, Math.ceil(this.pending * dt * 3)));
      this.pending -= take;
      let cur = this.lines[this.lines.length - 1];
      const maxW = bw - pad * 2;
      cur.w += take * (bw / 38);
      if (cur.w > maxW * (0.35 + Math.random() * 0.65) - cur.indent * pad) {
        cur.w = Math.min(cur.w, maxW - cur.indent * pad);
        this.newLine();
        cur = this.lines[this.lines.length - 1];
      }
      const maxLines = Math.floor((usableH - pad) / lineH);
      while (this.lines.length > maxLines) this.lines.shift();
      this.dirty = true;
    }
    this.cursor += dt;
    const blink = Math.floor(this.cursor * 2.5) % 2;
    if (blink !== this.blink) {
      this.blink = blink;
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    g.clear();
    this.shape(g, 1).fill({ color: 0x0d1117, alpha: 0.92 });
    this.lines.forEach((ln, i) => {
      const ly = y0 + top + pad * 0.7 + i * lineH;
      const lx = x0 + pad + ln.indent * pad;
      if (ln.w > 0.5) g.rect(lx, ly, ln.w, lineH * 0.5).fill({ color: ln.c, alpha: 0.95 });
      if (i === this.lines.length - 1 && blink === 0) g.rect(lx + ln.w + 2, ly - lineH * 0.05, Math.max(2, lineH * 0.3), lineH * 0.6).fill({ color: 0xffffff, alpha: 0.9 });
    });
  }
}

// ---------------------------------------------------------------- a soft round glow texture for lamps and screens

let glowTex: Texture | null = null;
export function glowTexture(): Texture {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.35, "rgba(255,255,255,0.45)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr;
  x.fillRect(0, 0, 128, 128);
  glowTex = Texture.from(c);
  return glowTex;
}
