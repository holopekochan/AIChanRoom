// Settings, keys, chats and room layouts, saved in this browser only (localStorage).

/** the hosted preview build: no AI services can be reached from it, so everyone gives pretend answers */
export const DEMO = import.meta.env.VITE_DEMO === "1";
function mockOn() {
  try {
    return localStorage.getItem("aichan.mock") === "1";
  } catch {
    return false;
  }
}
import { setMinimaxSkin, setTallSkins } from "./assets";
import { CAST, MAIN_FOUR, PRESETS } from "./cast";
import { detectLang, setLang, type Lang } from "./i18n";

export type Style = "full" | "chibi";
export type TimeMode = "day" | "night" | "auto";
export type PetType = "cat" | "shiba" | "bunny" | "fox" | "penguin";
const PET_TYPES: readonly PetType[] = ["cat", "shiba", "bunny", "fox", "penguin"];
export type MinimaxSkin = "m4" | "classic";
export type TallSkin = "tall" | "cute";

function detectBgAspect(): "16:9" | "16:10" | "21:9" {
  if (typeof window === "undefined") return "16:9";
  const r = (window.screen?.width || window.innerWidth) / Math.max(1, window.screen?.height || window.innerHeight);
  if (r >= 2.0) return "21:9";
  if (r <= 1.68) return "16:10";
  return "16:9";
}

export interface Settings {
  style: Style;
  room: string;
  time: TimeMode;
  roster: string[];
  face2: "off" | "sometimes" | "always";
  voice: "off" | "light" | "strong";
  activity: "calm" | "normal" | "lively";
  speed: "slow" | "normal" | "fast";
  size: 0.78 | 0.9 | 1;
  uiScale: 0.85 | 1 | 1.15;
  nameTags: boolean;
  chatter: boolean;
  windowFx: boolean;
  sounds: boolean;
  reduceMotion: boolean;
  pet: boolean;
  petType: PetType;
  minimaxSkin: MinimaxSkin;
  tallSkins: Record<string, TallSkin>;
  view: "fill" | "whole";
  bgAspect: "16:9" | "16:10" | "21:9";
  showFps: boolean;
  showClock: boolean;
  showGpu: boolean;
  clock24h: boolean;
  useProxy: boolean;
  openrouterForAll: boolean;
  lang: Lang;
  charNameLang: "auto" | Lang;
  volume: number; // 0..1
  weather: "auto" | "clear" | "rain" | "snow" | "petals";
  batterySaver: boolean;
  catName: string;
  notify: boolean;
  music: boolean;
  breakEnabled: boolean;
  breakIntervalMin: number;
  breakDurationMin: number;
}

export const DEFAULT_SETTINGS: Settings = {
  style: "chibi",
  room: "wood",
  time: "auto",
  roster: [...MAIN_FOUR],
  face2: "sometimes",
  voice: "light",
  activity: "normal",
  speed: "normal",
  size: 0.9,
  uiScale: 1,
  nameTags: true,
  chatter: true,
  windowFx: true,
  sounds: false,
  reduceMotion: false,
  pet: true,
  petType: "cat",
  minimaxSkin: "m4",
  tallSkins: {},
  view: "whole",
  bgAspect: detectBgAspect(),
  showFps: false,
  showClock: true,
  showGpu: true,
  clock24h: true,
  useProxy: true,
  openrouterForAll: false,
  lang: detectLang(),
  charNameLang: "en",
  volume: 0.6,
  weather: "auto",
  batterySaver: false,
  catName: "Mochi",
  notify: true,
  music: true,
  breakEnabled: false,
  breakIntervalMin: 30,
  breakDurationMin: 5,
};

export interface KeyConfig {
  preset: string;
  baseUrl: string;
  model: string;
  key: string;
}

export interface ChatEntry {
  role: "user" | "assistant";
  content: string;
  t: number;
  error?: boolean;
}

export interface PlacedFurniture {
  id: string;
  type: string; // furniture item id, or "desk"
  x: number;
  y: number;
  rot: number; // 0 front, 1 left, 2 back, 3 right
  device?: "desktop_pc" | "laptop";
}

const K = {
  settings: "aichan.settings.v1",
  keys: "aichan.keys.v1",
  chats: "aichan.chats.v1",
  layout: (room: string) => `aichan.layout.v2.${room}`,
  orKey: "aichan.openrouter.v1",
  affection: "aichan.affection.v1",
};

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
function save(key: string, v: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(v));
    return true;
  } catch {
    /* storage full or blocked: the game still runs */
    return false;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Keep only saved settings that have the right type, so a damaged save can't stop the game loading. */
function cleanSettings(raw: unknown): Partial<Settings> {
  if (!isObj(raw)) return {};
  const out: Record<string, unknown> = {};
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    const v = raw[k];
    if (v === undefined) continue;
    if (Array.isArray(def)) {
      if (Array.isArray(v)) out[k] = v.filter((x) => typeof x === "string");
    } else if (typeof v === typeof def) out[k] = v;
  }
  if (out.petType && !PET_TYPES.includes(out.petType as PetType)) delete out.petType;
  if (out.minimaxSkin && out.minimaxSkin !== "m4" && out.minimaxSkin !== "classic") delete out.minimaxSkin;
  if (isObj(raw.tallSkins)) {
    const cleanMap: Record<string, TallSkin> = {};
    for (const [id, v] of Object.entries(raw.tallSkins)) {
      if (v === "tall" || v === "cute") cleanMap[id] = v;
    }
    out.tallSkins = cleanMap;
  } else if (raw.claudeSkin === "cute") {
    out.tallSkins = { claude: "cute" };
  } else {
    delete out.tallSkins;
  }
  if (typeof out.breakIntervalMin === "number") out.breakIntervalMin = Math.max(1, Math.min(240, Math.round(out.breakIntervalMin)));
  if (typeof out.breakDurationMin === "number") out.breakDurationMin = Math.max(1, Math.min(60, Math.round(out.breakDurationMin)));
  return out as Partial<Settings>;
}

function cleanKeys(raw: unknown): Record<string, KeyConfig> {
  if (!isObj(raw)) return {};
  const out: Record<string, KeyConfig> = {};
  for (const [id, v] of Object.entries(raw)) {
    if (!isObj(v)) continue;
    const str = (x: unknown) => (typeof x === "string" ? x : "");
    out[id] = { preset: str(v.preset), baseUrl: str(v.baseUrl), model: str(v.model), key: str(v.key) };
  }
  return out;
}

function cleanChats(raw: unknown): Record<string, ChatEntry[]> {
  if (!isObj(raw)) return {};
  const out: Record<string, ChatEntry[]> = {};
  for (const [id, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    out[id] = list.filter((e): e is ChatEntry => isObj(e) && (e.role === "user" || e.role === "assistant") && typeof e.content === "string");
  }
  return out;
}

const MAX_ENTRY = 40000; // characters kept per chat message

type Listener = (s: Settings, changed: (keyof Settings)[]) => void;

class Store {
  settings: Settings;
  keys: Record<string, KeyConfig>;
  chats: Record<string, ChatEntry[]>;
  openrouterKey: string;
  affection: Record<string, number>;
  private listeners: Listener[] = [];

  /** Set when old chat messages had to be dropped because the browser's storage is full. */
  storageWarn: (() => void) | null = null;

  constructor() {
    this.settings = { ...DEFAULT_SETTINGS, ...cleanSettings(load<unknown>(K.settings, {})) };
    if ((this.settings.lang as string) === "zh") this.settings.lang = "zh-CN";
    if ((this.settings.bgAspect as string) === "auto") this.settings.bgAspect = detectBgAspect();
    setLang(this.settings.lang);
    setMinimaxSkin(this.settings.minimaxSkin);
    setTallSkins(this.settings.tallSkins);
    this.settings.roster = this.settings.roster.filter((id) => CAST.some((c) => c.id === id));
    this.keys = DEMO ? {} : cleanKeys(load<unknown>(K.keys, {}));
    this.chats = cleanChats(load<unknown>(K.chats, {}));
    const or = DEMO ? "" : load<unknown>(K.orKey, "");
    this.openrouterKey = typeof or === "string" ? or : "";
    const aff = load<unknown>(K.affection, {});
    this.affection = {};
    if (isObj(aff)) {
      for (const [id, v] of Object.entries(aff)) if (typeof v === "number" && Number.isFinite(v) && v >= 0) this.affection[id] = Math.floor(v);
    }
  }

  affectionOf(id: string): number {
    return this.affection[id] ?? 0;
  }

  addAffection(id: string, delta: number): number {
    const next = Math.max(0, (this.affection[id] ?? 0) + delta);
    this.affection[id] = next;
    save(K.affection, this.affection);
    return next;
  }

  on(fn: Listener) {
    this.listeners.push(fn);
  }

  set<KK extends keyof Settings>(key: KK, value: Settings[KK]) {
    if (JSON.stringify(this.settings[key]) === JSON.stringify(value)) return;
    this.settings[key] = value;
    if (key === "lang") setLang(this.settings.lang);
    if (key === "minimaxSkin") setMinimaxSkin(this.settings.minimaxSkin);
    if (key === "tallSkins") setTallSkins(this.settings.tallSkins);
    save(K.settings, this.settings);
    for (const l of this.listeners) l(this.settings, [key]);
  }

  keyFor(id: string): KeyConfig {
    const c = CAST.find((m) => m.id === id)!;
    const saved = this.keys[id];
    if (saved) return saved;
    const p = PRESETS[c.preset];
    return { preset: p.id, baseUrl: p.baseUrl, model: p.model, key: "" };
  }

  setKey(id: string, cfg: KeyConfig) {
    if (DEMO) return;
    this.keys[id] = cfg;
    save(K.keys, this.keys);
    for (const l of this.listeners) l(this.settings, []);
  }

  removeKey(id: string) {
    if (DEMO) return;
    delete this.keys[id];
    save(K.keys, this.keys);
    for (const l of this.listeners) l(this.settings, []);
  }

  setOpenrouterKey(k: string) {
    if (DEMO) return;
    this.openrouterKey = k;
    save(K.orKey, k);
    for (const l of this.listeners) l(this.settings, []);
  }

  hasKey(id: string): boolean {
    if (DEMO || mockOn()) return true;
    const k = this.keys[id];
    if (k && (k.key || k.preset === "custom" || PRESETS[k.preset]?.kind === "local-cli")) return true;
    return this.settings.openrouterForAll && !!this.openrouterKey;
  }

  chat(id: string): ChatEntry[] {
    return (this.chats[id] ??= []);
  }

  pushChat(id: string, e: ChatEntry) {
    const list = this.chat(id);
    if (e.content.length > MAX_ENTRY) e = { ...e, content: e.content.slice(0, MAX_ENTRY) + "\n\n*(cut here to save space)*" };
    list.push(e);
    if (list.length > 80) list.splice(0, list.length - 80);
    this.saveChats();
  }

  /** Save all chats; when the browser's storage is full, drop the oldest messages until it fits. */
  saveChats() {
    if (save(K.chats, this.chats)) return;
    let trimmed = false;
    for (let i = 0; i < 200; i++) {
      // the oldest message across all chats goes first
      let oldest: [string, number] | null = null;
      for (const [id, list] of Object.entries(this.chats)) if (list.length > 2 && (!oldest || list[0].t < oldest[1])) oldest = [id, list[0].t];
      if (!oldest) break;
      this.chats[oldest[0]].splice(0, 2);
      trimmed = true;
      if (save(K.chats, this.chats)) break;
    }
    if (trimmed) this.storageWarn?.();
  }

  clearChat(id: string) {
    this.chats[id] = [];
    save(K.chats, this.chats);
  }

  layout(room: string): PlacedFurniture[] | null {
    return load<PlacedFurniture[] | null>(K.layout(room), null);
  }

  saveLayout(room: string, items: PlacedFurniture[]) {
    save(K.layout(room), items);
  }

  resetLayout(room: string) {
    localStorage.removeItem(K.layout(room));
  }

  resetAll() {
    for (const k of Object.keys(localStorage)) if (k.startsWith("aichan.")) localStorage.removeItem(k);
  }

  /** Export settings, room layouts, and music playlist as JSON (API keys excluded for safety). */
  exportBackup(): string {
    const layouts: Record<string, unknown> = {};
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith("aichan.layout.v2.")) {
        layouts[k.slice("aichan.layout.v2.".length)] = load(k, null);
      }
    }
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: this.settings,
        layouts,
        playlist: load("aichan.playlist.v1", []),
        hiddenPlaylist: load("aichan.playlist.hidden.v1", []),
      },
      null,
      2,
    );
  }

  /** Import a backup JSON exported by exportBackup(). Returns true on success. */
  importBackup(raw: string): boolean {
    try {
      const data = JSON.parse(raw);
      if (!isObj(data)) return false;
      if (isObj(data.settings)) {
        this.settings = { ...DEFAULT_SETTINGS, ...cleanSettings(data.settings) };
        if ((this.settings.lang as string) === "zh") this.settings.lang = "zh-CN";
    if ((this.settings.bgAspect as string) === "auto") this.settings.bgAspect = detectBgAspect();
        setLang(this.settings.lang);
    setMinimaxSkin(this.settings.minimaxSkin);
    setTallSkins(this.settings.tallSkins);
        save(K.settings, this.settings);
      }
      if (isObj(data.layouts)) {
        for (const [room, items] of Object.entries(data.layouts)) {
          if (Array.isArray(items)) save(K.layout(room), items);
        }
      }
      if (Array.isArray(data.playlist)) save("aichan.playlist.v1", data.playlist);
      if (Array.isArray(data.hiddenPlaylist)) save("aichan.playlist.hidden.v1", data.hiddenPlaylist);
      return true;
    } catch {
      return false;
    }
  }
}

export const store = new Store();
