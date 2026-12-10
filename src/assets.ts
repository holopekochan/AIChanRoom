// Loads the packed art: character atlases, furniture atlases, rooms, portraits.
import { Assets, Rectangle, Texture } from "pixi.js";

export const BASE = `${import.meta.env.BASE_URL}assets/`;

export interface Frame {
  tex: Texture;
  w: number;
  h: number;
  ax: number;
  ay: number;
  seat: number | null;
  hand: number | null;
  hx: number | null;
}

export interface Pose {
  frames: Frame[];
  fps: number;
}

export interface CharSheet {
  stand: number;
  poses: Record<string, Pose>;
  /** per-pose size factors from the art data, so every pose shows the same face size (tall style) */
  poseScale: Record<string, number>;
  /** true when `stand` was set from her face size rather than her height */
  faceSized: boolean;
}

export interface FurnFrame {
  tex: Texture;
  w: number;
  h: number;
  top?: number;
  seat?: number;
  screen?: number[];
}

export interface FurnSheet {
  items: Record<string, Record<string, FurnFrame>>;
}

export interface Index {
  characters: Record<string, Record<string, string>>;
  rooms: Record<string, { furniture: string; day: string; night: string }>;
  portraits: Record<string, Record<string, string>>;
  title: string | null;
  pet: Record<string, string> | null;
  desk_fit?: Record<string, Record<string, number>>;
}

let index: Index | null = null;
let minimaxSkin: "m4" | "classic" = "m4";
let tallSkins: Record<string, "tall" | "cute"> = {};
export function setMinimaxSkin(s: "m4" | "classic") {
  minimaxSkin = s;
}
export function setTallSkins(skins: Record<string, "tall" | "cute">) {
  tallSkins = { ...skins };
}
export function hasCuteLook(id: string): boolean {
  return !!index?.characters[`${id}_cute`]?.full;
}
function resolveCharId(id: string): string {
  if (id === "minimax" && minimaxSkin === "classic") return "minimax_classic";
  if (tallSkins[id] === "cute" && index?.characters[`${id}_cute`]?.full) return `${id}_cute`;
  return id;
}
const charCache = new Map<string, Promise<CharSheet>>();
const furnCache = new Map<string, Promise<FurnSheet>>();
const texCache = new Map<string, Promise<Texture>>();

export async function loadIndex(): Promise<Index> {
  if (index) return index;
  const r = await fetch(`${BASE}index.json`);
  index = (await r.json()) as Index;
  return index;
}

export function getIndex(): Index {
  if (!index) throw new Error("index not loaded");
  return index;
}

export function texture(path: string): Promise<Texture> {
  let p = texCache.get(path);
  if (!p) {
    p = Assets.load<Texture>(`${BASE}${path}`);
    texCache.set(path, p);
  }
  return p;
}

type RawFrame = [number, number, number, number, number, number, number, number | null, number | null, (number | null)?];

const charPages = new Map<string, string[]>();

/** Free a character's pictures for one style (after switching styles). */
export function unloadChar(id: string, style: string) {
  const key = `${id}/${style}`;
  const pages = charPages.get(key);
  if (!pages) return;
  charCache.delete(key);
  charPages.delete(key);
  for (const pg of pages) {
    texCache.delete(pg);
    void Assets.unload(`${BASE}${pg}`).catch(() => {});
  }
}

export function loadChar(id: string, style: string): Promise<CharSheet> {
  const rid = resolveCharId(id);
  const key = `${rid}/${style}`;
  let p = charCache.get(key);
  if (!p) {
    p = (async () => {
      const idx = await loadIndex();
      const rel = rid === "pet" ? idx.pet?.[style] : idx.characters[rid]?.[style];
      if (!rel) throw new Error(`no art for ${key}`);
      const dir = rel.slice(0, rel.lastIndexOf("/") + 1);
      const data = (await (await fetch(`${BASE}${rel}`)).json()) as {
        pages: string[];
        stand: number;
        poseScale?: Record<string, number>;
        faceSized?: boolean;
        frames: Record<string, RawFrame>;
        poses: Record<string, { frames: string[]; fps: number }>;
      };
      const pages = await Promise.all(data.pages.map((pg) => texture(dir + pg)));
      if (rid !== "pet") charPages.set(key, data.pages.map((pg) => dir + pg));
      const frames = new Map<string, Frame>();
      for (const [name, f] of Object.entries(data.frames)) {
        const [pg, x, y, w, h, ax, ay, seat, hand, hx] = f;
        const tex = new Texture({ source: pages[pg].source, frame: new Rectangle(x, y, w, h) });
        frames.set(name, { tex, w, h, ax, ay, seat, hand, hx: hx ?? null });
      }
      const poses: Record<string, Pose> = {};
      for (const [name, pz] of Object.entries(data.poses)) {
        poses[name] = { frames: pz.frames.map((n) => frames.get(n)!).filter(Boolean), fps: pz.fps };
      }
      return { stand: data.stand, poses, poseScale: data.poseScale ?? {}, faceSized: !!data.faceSized };
    })();
    charCache.set(key, p);
  }
  return p;
}

export function loadFurniture(room: string): Promise<FurnSheet> {
  let p = furnCache.get(room);
  if (!p) {
    p = (async () => {
      const idx = await loadIndex();
      const rel = idx.rooms[room].furniture;
      const dir = rel.slice(0, rel.lastIndexOf("/") + 1);
      const data = (await (await fetch(`${BASE}${rel}`)).json()) as {
        pages: string[];
        frames: Record<string, { f: number[]; top?: number; seat?: number; screen?: number[] }>;
        items: Record<string, Record<string, string>>;
      };
      const pages = await Promise.all(data.pages.map((pg) => texture(dir + pg)));
      const items: FurnSheet["items"] = {};
      for (const [item, views] of Object.entries(data.items)) {
        items[item] = {};
        for (const [view, fname] of Object.entries(views)) {
          const e = data.frames[fname];
          const [pg, x, y, w, h] = e.f;
          items[item][view] = {
            tex: new Texture({ source: pages[pg].source, frame: new Rectangle(x, y, w, h) }),
            w,
            h,
            top: e.top,
            seat: e.seat,
            screen: e.screen,
          };
        }
      }
      return { items };
    })();
    furnCache.set(room, p);
  }
  return p;
}

export function portraitUrl(id: string, expr = "smile"): string {
  const idx = index;
  const rid = resolveCharId(id);
  const p = idx?.portraits[rid] ?? idx?.portraits[id];
  if (!p) return "";
  return BASE + (p[expr] ?? p.smile ?? Object.values(p)[0]);
}
