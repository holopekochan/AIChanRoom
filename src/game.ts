// The room on screen: layers, camera, day/night, furniture editing, characters and their tasks.
import { Application, Circle, Container, Rectangle, Graphics, type FederatedPointerEvent, Sprite, Text, Texture } from "pixi.js";
import { Actor, type ActorEnv } from "./actor";
import { getIndex, loadChar, loadFurniture, texture, unloadChar, type FurnSheet } from "./assets";
import { Brain, CatBrain, type MeetingMode, type MeetingRound, type MeetingSession, type World } from "./brain";
import { CAST, CAST_BY_ID, charName } from "./cast";
import { actionLine, onItLabel } from "./dialogue";
import { autoWeather, Effects, WallClock, Weather, type WeatherKind } from "./effects";
import { Furniture, glowTexture, specFor, type FurnCtx, type Spot } from "./furniture";
import { CLOCKS, wideSpec, defaultLayout, Floor, NavGrid, newId, ROOMS, WINDOWS, WORLD_H, WORLD_W } from "./room";
import { musicPlayer } from "./music";
import { sound } from "./sound";
import { store, type PlacedFurniture, type Style } from "./store";
import { historyFor, Task } from "./tasks";

type Handler = (data: any) => void;

const MAX_VERTICAL_OVERSCAN = 1.65;
const PET_SIZE: Record<string, number> = { penguin: 1.4 };

export class Game implements World {
  app = new Application();
  world = new Container();
  bg = new Sprite();
  bg2 = new Sprite();
  // floor halves of the wide art (the wall keeps its drawn proportions; only the floor is stretched to fit)
  bgF = new Sprite();
  bg2F = new Sprite();
  frameMask = new Graphics();
  private dayWideTex: Texture | null = null;
  private nightWideTex: Texture | null = null;
  private bgPadX = 0;
  wall = new Container(); // weather outside, wall clock
  floorLayer = new Container();
  shadowLayer = new Container();
  objects = new Container();
  glowLayer = new Container();
  overlay = new Container();
  private clockDragging = false;
  clockTop = new Container(); // the clock is lifted here in edit mode so furniture in front can't hide it from the pointer
  editLayer = new Graphics();
  fx = new Effects();
  weather = new Weather();
  clockFace: WallClock | null = null;

  roomId = "wood";
  style: Style = "chibi";
  floor = new Floor(ROOMS.wood);
  nav!: NavGrid;
  sheet: FurnSheet | null = null;
  furniture: Furniture[] = [];
  brainMap = new Map<string, Brain>();
  cat: CatBrain | null = null;
  catActor: Actor | null = null;
  night = false;
  selected: string | null = null;
  editMode = false;
  editSel: Furniture | null = null;
  tasks = new Set<Task>();
  private externalTasks = new Map<string, Task>();
  meeting: MeetingSession | null = null;
  homeDesk = new Map<string, Furniture>();
  music: { until: number; x: number; y: number } | null = null;
  lampLit = true;
  /** screen space taken by the chat panel, so the room can move out of its way */
  inset = { right: 0, bottom: 0 };

  private handlers = new Map<string, Handler[]>();
  private cam = { s: 1, x: 0, y: 0, panX: 0.5, panY: 0.62, fxX: 0, fxY: 0, tfxX: 0, tfxY: 0 };
  private drag: {
    kind: "pan" | "furn" | "actor";
    id: number;
    sx: number;
    sy: number;
    moved: boolean;
    panX0: number;
    panY0: number;
    f?: Furniture;
    fx0?: number;
    fy0?: number;
    actor?: string;
    lastX?: number;
    lastY?: number;
    wx0?: number;
    wy0?: number;
  } | null = null;
  private glowSprites: { s: Sprite; f: Furniture; kind: "lamp" | "screen" }[] = [];
  private doodles = new Map<Furniture, { g: Graphics; t: number }>();
  private loadingCast = 0;
  private roomToken = 0;
  private fadeBg = 1;
  private clockT = 0;
  private musicCool = 0;
  private time = 0;
  private radioWasPlaying = false;
  private bubbleT = 0;
  private steamT = 0;
  private lampWait = 0;

  get settings() {
    return store.settings;
  }

  on(ev: string, fn: Handler) {
    const l = this.handlers.get(ev) ?? [];
    l.push(fn);
    this.handlers.set(ev, l);
  }
  emit(ev: string, data: unknown) {
    if (ev === "doodle") this.doodle(data as { f: Furniture; color: number });
    for (const fn of this.handlers.get(ev) ?? []) fn(data);
  }

  brains() {
    return [...this.brainMap.values()];
  }

  isNight() {
    return this.night;
  }

  typingClick() {
    sound.click();
  }

  weatherKind(): WeatherKind {
    const w = this.settings.weather;
    return w === "auto" ? autoWeather() : w;
  }

  windowSpot(): [number, number] | null {
    const rects = this.windowRects();
    if (!rects.length) return null;
    for (let i = 0; i < 8; i++) {
      const r = rects[(Math.random() * rects.length) | 0];
      const x = r[0] + (0.25 + Math.random() * 0.5) * (r[2] - r[0]);
      const y = this.floor.walkTop + 16 + Math.random() * 40;
      const taken = this.brains().some((b) => {
        const [bx, by] = b.dest ?? [b.a.x, b.a.y];
        return this.floor.metres(x, y, bx, by) < 0.75 || this.floor.metres(x, y, b.a.x, b.a.y) < 0.75;
      });
      if (this.nav.freeAt(x, y) && !taken) return [x, y];
    }
    return null;
  }

  canStartMusic() {
    return !this.music && !musicPlayer.playing && this.time > this.musicCool;
  }

  startMusic(x: number, y: number) {
    this.music = { until: this.time + 45, x, y };
    this.musicCool = this.time + 45 + 150;
    if (this.settings.music) sound.musicBox(45);
  }

  stopMusic() {
    this.music = null;
    sound.stopMusic();
  }

  onPresent(p: Brain) {
    // up to three friends nearby clap and cheer, and a little confetti
    const fl = this.floor;
    const near = this.brains()
      .filter((b) => b !== p && fl.metres(b.a.x, b.a.y, p.a.x, p.a.y) < 4.5)
      .sort(() => Math.random() - 0.5);
    let n = 0;
    for (const b of near) {
      if (n >= 3) break;
      if (b.applaud(p)) n++;
    }
    this.fx.confetti(p.a.x, p.a.headY() + 10, p.a.color, 46);
  }

  // ---------------------------------------------------------------- setup
  async init(host: HTMLElement) {
    await this.app.init({
      resizeTo: host,
      background: 0x0b0910,
      antialias: true,
      autoDensity: true,
      resolution: this.resolution(),
      preference: "webgl",
    });
    host.appendChild(this.app.canvas);
    this.objects.sortableChildren = true;
    this.floorLayer.sortableChildren = true;
    this.world.addChild(this.bg, this.bgF, this.bg2, this.bg2F, this.wall, this.floorLayer, this.shadowLayer, this.objects, this.glowLayer, this.fx.layer, this.editLayer, this.overlay, this.clockTop);
    this.clockTop.eventMode = "passive";
    // only characters and (in edit mode) furniture take taps; everything else lets them through
    this.wall.eventMode = "passive";
    for (const l of [this.bg, this.bgF, this.bg2, this.bg2F, this.shadowLayer, this.glowLayer, this.fx.layer, this.editLayer, this.overlay]) l.eventMode = "none";
    this.wall.addChild(this.weather.layer);
    this.fx.reduce = () => this.settings.reduceMotion;
    this.bg2.alpha = 0;
    this.bg2F.alpha = 0;
    this.frameMask.rect(0, 0, WORLD_W, WORLD_H).fill(0xffffff);
    this.world.addChild(this.frameMask);
    this.world.mask = this.frameMask;
    this.app.stage.addChild(this.world);
    this.app.stage.eventMode = "static";
    this.app.stage.hitArea = this.app.screen;
    this.app.stage.on("pointerdown", (e) => this.onDown(e));
    this.app.stage.on("globalpointermove", (e) => this.onMove(e));
    this.app.stage.on("pointerup", (e) => this.onUp(e));
    this.app.stage.on("pointerupoutside", (e) => this.onUp(e));
    this.app.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    this.app.canvas.addEventListener("pointercancel", () => (this.drag = null));
    this.app.canvas.addEventListener(
      "wheel",
      (e) => {
        const W = Math.max(50, this.app.screen.width - this.inset.right);
        const H = Math.max(50, this.app.screen.height - this.inset.bottom);
        const totalW = WORLD_W + this.bgPadX * 2;
        const overX = totalW * this.cam.s - W;
        const overY = this.viewH * this.cam.s - H;
        const minX = W * 0.05;
        const minY = H * 0.05;
        let changed = false;
        if (overX > minX && Math.abs(e.deltaX) > 0) {
          this.cam.panX = Math.min(1, Math.max(0, this.cam.panX + e.deltaX / overX));
          this.panTo = null;
          changed = true;
        }
        if (overY > minY && Math.abs(e.deltaY) > 0) {
          this.cam.panY = Math.min(1, Math.max(0, this.cam.panY + e.deltaY / overY));
          this.panToY = null;
          changed = true;
        } else if (overX > minX && e.shiftKey && Math.abs(e.deltaY) > 0) {
          this.cam.panX = Math.min(1, Math.max(0, this.cam.panX + e.deltaY / overX));
          this.panTo = null;
          changed = true;
        }
        if (changed) {
          e.preventDefault();
          this.layoutCamera();
        }
      },
      { passive: false },
    );
    this.app.renderer.on("resize", () => {
      this.applyPerf();
      this.layoutCamera();
    });
    window.addEventListener("resize", () => {
      this.applyPerf();
      this.app.resize();
      this.layoutCamera();
    });
    // Browsers do not always send a plain resize when the window moves to another screen, enters full screen or
    // changes zoom, which can leave part of the window showing an old frame. Lay the scene out again on every
    // signal that the visible area changed, and once more shortly after in case the first size was not final.
    let relayoutTimer = 0;
    const relayout = () => {
      this.applyPerf();
      this.app.resize();
      this.layoutCamera();
      window.clearTimeout(relayoutTimer);
      relayoutTimer = window.setTimeout(() => {
        this.applyPerf();
        this.app.resize();
        this.layoutCamera();
      }, 300);
    };
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(relayout).observe(host);
    window.setInterval(() => {
      if (Math.abs(this.app.screen.width - host.clientWidth) > 1 || Math.abs(this.app.screen.height - host.clientHeight) > 1) relayout();
    }, 1000);
    window.visualViewport?.addEventListener("resize", relayout);
    document.addEventListener("fullscreenchange", relayout);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) relayout();
    });
    const watchDpr = () => {
      const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      mq.addEventListener(
        "change",
        () => {
          relayout();
          watchDpr();
        },
        { once: true },
      );
    };
    watchDpr();
    window.addEventListener("pointermove", (e) => {
      if (!this.settings.windowFx || this.settings.reduceMotion || e.pointerType !== "mouse") return;
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      this.cam.tfxX = (e.clientX / w - 0.5) * 2;
      this.cam.tfxY = (e.clientY / h - 0.5) * 2;
    });
    window.addEventListener("deviceorientation", (e) => {
      if (!this.settings.windowFx || this.settings.reduceMotion || e.gamma == null || e.beta == null) return;
      this.cam.tfxX = Math.max(-1, Math.min(1, e.gamma / 25));
      this.cam.tfxY = Math.max(-1, Math.min(1, (e.beta - 45) / 25));
    });
    this.app.ticker.add((t) => this.tick(Math.min(0.05, t.deltaMS / 1000)));
    this.applyPerf();
    this.layoutCamera();
  }

  private resolution() {
    return this.settings.batterySaver ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  }

  /** battery saver: 30 frames a second and plain resolution */
  applyPerf() {
    this.app.ticker.maxFPS = this.settings.batterySaver ? 30 : 0;
    const r = this.resolution();
    if (this.app.renderer.resolution !== r) {
      this.app.renderer.resolution = r;
      this.app.renderer.resize(this.app.screen.width, this.app.screen.height);
    }
  }

  // ---------------------------------------------------------------- rooms
  async setRoom(id: string) {
    if (!ROOMS[id]) id = "wood";
    const token = ++this.roomToken;
    const idx = getIndex();
    const [day, nightTex, sheet, dayWide, nightWide] = await Promise.all([
      texture(idx.rooms[id].day),
      texture(idx.rooms[id].night),
      loadFurniture(id),
      texture(`rooms/${id}_day_wide.webp`).catch(() => null),
      texture(`rooms/${id}_night_wide.webp`).catch(() => null),
    ]);
    if (token !== this.roomToken) return; // another room was picked while this one loaded
    this.roomId = id;
    this.floor = new Floor(ROOMS[id]);
    this.sheet = sheet;
    this.dayTex = day;
    this.nightTex = nightTex;
    this.dayWideTex = dayWide;
    this.nightWideTex = nightWide;
    this.night = this.computeNight();
    this.lampLit = true;
    this.layoutCamera();
    this.bg2.alpha = 0;
    this.bg2F.alpha = 0;
    this.fadeBg = 1;
    this.stopMusic();
    this.fx.clear();
    const saved = store.layout(id);
    const items = saved && saved.length ? saved : defaultLayout(id);
    // stand everyone up before the furniture changes under them
    for (const b of this.brains()) b.dispose();
    this.cat?.release();
    this.buildFurniture(items);
    for (const b of this.brains()) {
      const p = this.nav.randomFree();
      if (p) [b.a.x, b.a.y] = p;
      b.hardReset();
    }
    if (this.catActor) {
      const p = this.nav.randomFree();
      if (p) [this.catActor.x, this.catActor.y] = p;
    }
    this.setupWall();
    this.rejoinMeeting();
    musicPlayer.updateRoomContext(this.roomId, this.night);
    this.emit("room", id);
  }

  /** weather outside the windows and the wall clock */
  setupWall() {
    this.weather.set(this.weatherKind(), this.windowRects(), this.night, this.settings.reduceMotion);
    this.winKey = this.windowKey();
    this.weather.layer.alpha = this.night ? 0.75 : 1;
    if (this.clockFace) {
      this.clockFace.root.destroy({ children: true });
      this.clockFace = null;
    }
    const c = CLOCKS[this.roomId];
    if (c) {
      this.clockFace = new WallClock(c[0], c[1], c[2], c[3]);
      this.wall.addChild(this.clockFace.root);
      this.placeClock();
      this.syncClockEdit();
      this.clockFace.root.tint = this.night ? 0xa49fcc : 0xffffff;
      for (const ch of this.clockFace.root.children) (ch as Graphics).tint = this.night ? 0xa49fcc : 0xffffff;
    }
  }

  /** Hang the clock on the wall of whichever art is showing: the wide art is stretched by the pad, so map its pixels. */
  private placeClock() {
    const f = this.clockFace;
    if (!f || this.clockDragging) return;
    const wide = this.night ? this.nightWideTex : this.dayWideTex;
    const cw = wideSpec(this.roomId, this.night)?.clock;
    const moved = this.clockSaved()[this.roomId];
    if (this.bgPadX > 0 && wide && cw) {
      const m = this.wideMap(wide);
      const [px, py] = (this.night ? moved?.wideNight : moved?.wide) ?? [cw[0], cw[1]];
      f.root.position.set(m.x0 + px * m.sx, m.y(py));
      // the clock keeps its own shape and its size against the wall's height, even where the picture is stretched sideways
      const k = (cw[2] / f.radius) * (m.wall / m.unit);
      f.root.scale.set(cw[3] * k, k);
    } else {
      const c = CLOCKS[this.roomId];
      if (!c) return;
      const [px, py] = moved?.std ?? [c[0], c[1]];
      f.root.position.set(px, py);
      f.root.scale.set(c[3] * (c[2] / f.radius), c[2] / f.radius);
    }
  }

  /** top of the visible room in world pixels: 0 normally, negative when the wide art needs more height */
  private viewTop = 0;
  private get viewH() {
    return WORLD_H - this.viewTop;
  }

  private winKey = "";
  private windowKey() {
    const wide = this.night ? this.nightWideTex : this.dayWideTex;
    if (!(this.bgPadX > 0 && wide && wideSpec(this.roomId, this.night))) return `${this.roomId}:std`;
    const m = this.wideMap(wide);
    return `${this.roomId}:${this.night ? "n" : "d"}:${m.x0.toFixed(1)}:${m.sx.toFixed(4)}:${m.top.toFixed(1)}`;
  }

  /** Window glass in world coordinates for whichever room art is showing. */
  private windowRects(): number[][] {
    const wide = this.night ? this.nightWideTex : this.dayWideTex;
    const ww = wideSpec(this.roomId, this.night)?.windows;
    if (this.bgPadX > 0 && wide && ww) {
      const m = this.wideMap(wide);
      return ww.map((r) => [m.x0 + r[0] * m.sx, m.y(r[1]), m.x0 + r[2] * m.sx, m.y(r[3])]);
    }
    return WINDOWS[this.roomId] ?? [];
  }

  /**
   * Where the wide art sits in the world. Everything else (weather, clock, camera) derives from this one mapping,
   * so it all moves together when the window or the picture changes.
   * - Across: the art keeps its drawn proportions, centred on the room; it is only stretched when the window is
   *   wider than the art itself.
   * - Down: the wall keeps its drawn proportions and is shifted so its floor line meets the one characters and
   *   furniture stand on; only the floor below that line is stretched to reach the bottom of the room.
   */
  private wideMap(wide: Texture) {
    const unit = WORLD_H / wide.height;
    const spec = wideSpec(this.roomId, wide === this.nightWideTex);
    const backY = ROOMS[this.roomId]?.backY ?? 0;
    // the wall is never shrunk and never leaves a gap above it: it grows a little if its floor line is drawn higher
    const wall = spec ? Math.max(unit, backY / spec.floor) : unit;
    const sx = Math.max(wall, (WORLD_W + this.bgPadX * 2) / wide.width);
    const x0 = WORLD_W / 2 - (wide.width * sx) / 2;
    if (!spec) return { unit, wall, sx, x0, top: 0, split: null as null | number, floorY: 0, floorScale: unit, y: (py: number) => py * unit, yInv: (y: number) => y / unit };
    const f0 = spec.floor;
    const top = backY - f0 * wall;
    const floorScale = (WORLD_H - backY) / (wide.height - f0);
    return {
      unit,
      wall,
      sx,
      x0,
      top,
      split: f0,
      floorY: backY,
      floorScale,
      y: (py: number) => (py <= f0 ? top + py * wall : backY + (py - f0) * floorScale),
      yInv: (y: number) => (y <= backY ? (y - top) / wall : f0 + (y - backY) / floorScale),
    };
  }

  private partTex = new Map<string, Texture>();
  private part(tex: Texture, y0: number, y1: number): Texture {
    const key = `${tex.uid}:${y0}:${y1}`;
    let t = this.partTex.get(key);
    if (!t || t.destroyed || t.source !== tex.source) {
      t = new Texture({ source: tex.source, frame: new Rectangle(tex.frame.x, tex.frame.y + y0, tex.frame.width, y1 - y0) });
      this.partTex.set(key, t);
    }
    return t;
  }

  /** Lay one room picture into a wall sprite and (for the wide art) a floor sprite. */
  private layBg(wallS: Sprite, floorS: Sprite, tex: Texture, isWide: boolean) {
    if (!isWide) {
      wallS.texture = tex;
      wallS.position.set(0, 0);
      wallS.scale.set(WORLD_W / tex.width, WORLD_H / tex.height);
      floorS.visible = false;
      return;
    }
    const m = this.wideMap(tex);
    if (m.split === null) {
      wallS.texture = tex;
      wallS.position.set(m.x0, 0);
      wallS.scale.set(m.sx, m.unit);
      floorS.visible = false;
      return;
    }
    // one row of overlap so no seam shows at the floor line
    wallS.texture = this.part(tex, 0, m.split + 1);
    wallS.position.set(m.x0, m.top);
    wallS.scale.set(m.sx, m.wall);
    floorS.texture = this.part(tex, m.split, tex.height);
    floorS.position.set(m.x0, m.floorY);
    floorS.scale.set(m.sx, m.floorScale);
    floorS.visible = true;
  }

  /** Clock spots the player dragged in edit mode, per room, in pixels of the art they were placed on. */
  private clockSaved(): Record<string, { wide?: [number, number]; wideNight?: [number, number]; std?: [number, number] }> {
    try {
      return JSON.parse(localStorage.getItem("aichan.clock.v1") || "{}") ?? {};
    } catch {
      return {};
    }
  }

  private saveClockSpot() {
    const f = this.clockFace;
    if (!f) return;
    const all = this.clockSaved();
    const cur = all[this.roomId] ?? {};
    const wide = this.night ? this.nightWideTex : this.dayWideTex;
    if (this.bgPadX > 0 && wide && wideSpec(this.roomId, this.night)?.clock) {
      const m = this.wideMap(wide);
      cur[this.night ? "wideNight" : "wide"] = [(f.root.x - m.x0) / m.sx, m.yInv(f.root.y)];
    } else {
      cur.std = [f.root.x, f.root.y];
    }
    all[this.roomId] = cur;
    try {
      localStorage.setItem("aichan.clock.v1", JSON.stringify(all));
    } catch {}
  }

  /** In edit mode the clock can be dragged along the wall like furniture. */
  private syncClockEdit() {
    const f = this.clockFace;
    if (!f) return;
    const r = f.root;
    r.eventMode = this.editMode ? "static" : "none";
    (this.editMode ? this.clockTop : this.wall).addChild(r);
    r.cursor = this.editMode ? "grab" : "default";
    if ((r as any).__drag) return;
    (r as any).__drag = true;
    r.hitArea = new Circle(0, 0, f.radius + 4);
    let off: [number, number] | null = null;
    const move = (e: FederatedPointerEvent) => {
      if (!off) return;
      const [x, y] = this.toWorld(e);
      r.position.set(Math.max(-this.bgPadX, Math.min(WORLD_W + this.bgPadX, x - off[0])), Math.max(this.viewTop + 20, Math.min(WORLD_H * 0.6, y - off[1])));
    };
    const up = () => {
      if (!off) return;
      off = null;
      this.clockDragging = false;
      r.cursor = "grab";
      r.off("globalpointermove", move);
      this.saveClockSpot();
    };
    r.on("pointerdown", (e: FederatedPointerEvent) => {
      if (!this.editMode) return;
      e.stopPropagation();
      const [x, y] = this.toWorld(e);
      off = [x - r.x, y - r.y];
      this.clockDragging = true;
      r.cursor = "grabbing";
      r.on("globalpointermove", move);
      this.app.stage.once("pointerup", up);
      this.app.stage.once("pointerupoutside", up);
    });
  }

  private dayTex: Texture | null = null;
  private nightTex: Texture | null = null;

  computeNight() {
    const t = this.settings.time;
    if (t === "day") return false;
    if (t === "night") return true;
    const h = new Date().getHours() + new Date().getMinutes() / 60;
    return h < 6.5 || h >= 18.5;
  }

  updateTimeOfDay(animate = true) {
    const n = this.computeNight();
    if (n === this.night) return;
    this.night = n;
    const tex = this.bgPadX > 0 && (n ? this.nightWideTex : this.dayWideTex) ? (n ? this.nightWideTex : this.dayWideTex) : (n ? this.nightTex : this.dayTex);
    if (!tex) return;
    if (!animate || this.settings.reduceMotion || this.bgPadX > 0) {
      // the wide day and night pictures are framed differently, so the camera is laid out again for the new one
      this.layoutCamera();
      this.bg2.alpha = 0;
      this.bg2F.alpha = 0;
    } else {
      this.layBg(this.bg2, this.bg2F, tex, this.bgPadX > 0 && tex === (n ? this.nightWideTex : this.dayWideTex));
      this.bg2.alpha = 0;
      this.bg2F.alpha = 0;
      this.fadeBg = 0;
    }
    this.applyTints();
    this.setupWall();
    musicPlayer.updateRoomContext(this.roomId, this.night);
    // dusk: someone walks over and turns the lamp on; morning: someone stretches
    if (animate && n) {
      const lamp = this.furniture.find((f) => f.type === "floor_lamp");
      const idle = this.brains().filter((b) => b.mode === "idle" && !b.away);
      if (lamp && idle.length) {
        const fl = this.floor;
        idle.sort((a, b) => fl.metres(a.a.x, a.a.y, lamp.data.x, lamp.data.y) - fl.metres(b.a.x, b.a.y, lamp.data.x, lamp.data.y));
        if (idle[0].lightLamp(lamp)) {
          this.lampLit = false;
          this.lampWait = 12;
        }
      }
    } else if (animate && !n) {
      const idle = this.brains().filter((b) => b.mode === "idle" && !b.away);
      if (idle.length) idle[(Math.random() * idle.length) | 0].goodMorning();
      this.lampLit = true;
    }
  }

  furnCtx(): FurnCtx {
    const fit = getIndex().desk_fit?.[this.style] ?? {};
    return { sheet: this.sheet!, floor: this.floor, style: this.style, charH: (y) => this.charH(y), fit };
  }

  charH(y: number) {
    return this.floor.ppm(y) * 1.65 * (this.style === "chibi" ? 0.78 : 1) * this.settings.size;
  }

  buildFurniture(items: PlacedFurniture[]) {
    for (const f of this.furniture) f.destroy();
    this.furniture = [];
    for (const g of this.glowSprites) g.s.destroy();
    this.glowSprites = [];
    for (const d of this.doodles.values()) d.g.destroy();
    this.doodles.clear();
    const ctx = this.furnCtx();
    const known = new Set(Object.keys(this.sheet!.items));
    for (const it of items) {
      if (it.type !== "desk" && !known.has(it.type)) continue;
      // beds only stand sideways: the lying-asleep drawings are side views (older layouts get turned)
      if (it.type.startsWith("bed") && it.rot % 2 === 0) it.rot = it.rot === 2 ? 3 : 1;
      const f = new Furniture(it);
      f.build(ctx);
      this.addFurnitureSprites(f);
      this.furniture.push(f);
    }
    this.rebuildNav();
    this.assignHomeDesks();
    this.applyTints();
  }

  /** Rebuild every piece in place (size or style changed): everyone lets go first. */
  rebuildAll() {
    if (!this.sheet) return;
    for (const b of this.brains()) b.dispose();
    this.cat?.release();
    this.buildFurniture(this.furniture.map((f) => f.data));
    for (const b of this.brains()) b.hardReset();
    this.rejoinMeeting();
  }

  private isRadioPiece(f: Furniture) {
    return f.type === "small_bookcase" || f.type === "record_shelf";
  }

  private addFurnitureSprites(f: Furniture) {
    const radio = this.isRadioPiece(f);
    for (const s of f.sprites) {
      s.eventMode = this.editMode || radio ? "static" : "none";
      s.cursor = this.editMode ? "grab" : radio ? "pointer" : "default";
      s.on("pointerdown", (e: FederatedPointerEvent) => this.onFurnDown(e, f));
      this.objects.addChild(s);
    }
    for (const s of f.floorParts) {
      s.eventMode = this.editMode ? "static" : "none";
      s.on("pointerdown", (e: FederatedPointerEvent) => this.onFurnDown(e, f));
      this.floorLayer.addChild(s);
    }
    if (f.glowAt) {
      const s = new Sprite(glowTexture());
      s.anchor.set(0.5);
      s.blendMode = "add";
      s.eventMode = "none";
      const isLamp = f.type === "floor_lamp";
      const ppm = this.floor.ppm(f.data.y);
      s.width = s.height = (isLamp ? 3.2 : 0.7) * ppm;
      s.tint = isLamp ? 0xffc477 : 0x7fb2ff;
      s.position.set(f.glowAt[0], f.glowAt[1]);
      s.alpha = 0;
      this.glowLayer.addChild(s);
      this.glowSprites.push({ s, f, kind: isLamp ? "lamp" : "screen" });
    }
  }

  rebuildNav() {
    const obs = this.furniture.filter((f) => specFor(f.type).obstacle !== false).flatMap((f) => f.footprint);
    this.nav = new NavGrid(this.floor, obs);
    this.markReach();
  }

  /** after furniture moves: flag spots nobody can walk to, and let desks be reached from either side */
  private markReach() {
    const n = this.nav;
    const fl = this.floor;
    const near = (x: number, y: number) => {
      const c = n.nearestFree(x, y);
      if (!c) return Infinity;
      const [cx, cy] = n.center(c[0], c[1]);
      return Math.hypot(cx - x, cy - y);
    };
    for (const f of this.furniture) {
      for (const s of f.spots) {
        const y = s.kind === "relax" || s.kind === "sleep" ? Math.min(fl.walkBottom, f.data.y + 10) : Math.min(fl.walkBottom, s.y);
        s.off = near(s.x, y) > 30;
      }
      const st = f.seat;
      if (!st) continue;
      const [ax, ay] = st.approach;
      if (n.freeAt(ax, ay)) {
        st.off = false;
        continue;
      }
      // try the other side of the chair
      const bx = 2 * st.x - ax;
      if (st.pose !== "type_side" && fl.inside(bx, ay) && n.freeAt(bx, ay)) {
        st.approach = [bx, ay];
        st.off = false;
      } else st.off = near(ax, ay) > 24;
    }
  }

  private assignHomeDesks() {
    this.homeDesk.clear();
    const desks = this.furniture.filter((f) => f.type === "desk");
    this.settings.roster.forEach((id, i) => {
      if (desks.length) this.homeDesk.set(id, desks[i % desks.length]);
    });
  }

  saveLayout() {
    store.saveLayout(
      this.roomId,
      this.furniture.map((f) => f.data),
    );
  }

  applyTints() {
    const ft = this.night ? 0xa49fcc : 0xffffff;
    for (const f of this.furniture) for (const s of [...f.sprites, ...f.floorParts]) (s as Sprite).tint = ft;
    for (const b of this.brains()) b.a.tint = this.night ? 0xd2cdf0 : 0xffffff;
    if (this.catActor) this.catActor.tint = this.night ? 0xd2cdf0 : 0xffffff;
  }

  // ---------------------------------------------------------------- whiteboard doodles
  private doodle({ f, color }: { f: Furniture; color: number }) {
    const old = this.doodles.get(f);
    if (old) old.g.destroy();
    const b = f.bounds;
    const w = b.x1 - b.x0;
    const h = b.y1 - b.y0;
    // the writing area of the board: inside the frame, upper part
    const x0 = b.x0 + w * 0.16;
    const x1 = b.x1 - w * 0.16;
    const y0 = b.y0 + h * 0.1;
    const y1 = b.y0 + h * 0.5;
    const g = new Graphics();
    g.eventMode = "none";
    const k = Math.random();
    const ink = { color, width: Math.max(1.5, w / 160), alpha: 0.9 };
    if (k < 0.33) {
      // a little bar chart
      const n = 4;
      const bw = (x1 - x0) / (n * 1.6);
      g.moveTo(x0, y1).lineTo(x1, y1).stroke(ink);
      for (let i = 0; i < n; i++) {
        const bh = (y1 - y0) * (0.3 + Math.random() * 0.6);
        g.rect(x0 + bw * 0.4 + i * bw * 1.6, y1 - bh, bw, bh).fill({ color, alpha: 0.55 });
      }
    } else if (k < 0.66) {
      // a few lines of notes and a star
      for (let i = 0; i < 4; i++) {
        const yy = y0 + ((y1 - y0) * (i + 0.6)) / 4.5;
        g.moveTo(x0, yy).lineTo(x0 + (x1 - x0) * (0.4 + Math.random() * 0.5), yy).stroke(ink);
      }
      const cx = x1 - (x1 - x0) * 0.12;
      const cy = y0 + (y1 - y0) * 0.2;
      const r = (y1 - y0) * 0.16;
      const pts: number[] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const rr = i % 2 ? r * 0.45 : r;
        pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      g.poly(pts).stroke(ink);
    } else {
      // a tiny flow chart
      const bw = (x1 - x0) * 0.24;
      const bh = (y1 - y0) * 0.3;
      const cy = (y0 + y1) / 2;
      for (let i = 0; i < 3; i++) {
        const bx = x0 + i * (x1 - x0) * 0.38;
        g.roundRect(bx, cy - bh / 2, bw, bh, 4).stroke(ink);
        if (i < 2) g.moveTo(bx + bw, cy).lineTo(bx + (x1 - x0) * 0.38, cy).stroke(ink);
      }
    }
    g.zIndex = f.data.y + 0.05;
    g.alpha = 0;
    this.objects.addChild(g);
    this.doodles.set(f, { g, t: 0 });
  }

  // ---------------------------------------------------------------- characters
  actorEnv(cat = false): ActorEnv {
    return {
      heightAt: (y) => (cat ? this.floor.ppm(y) * 0.34 * (this.style === "chibi" ? 0.95 : 1) * (PET_SIZE[this.settings.petType] ?? 1) : this.charH(y)),
      ppm: (y) => this.floor.ppm(y),
      reduceMotion: () => this.settings.reduceMotion,
      uiScale: () => Math.min(2.2, Math.max(1, 0.62 / this.cam.s)),
    };
  }

  /** Make the people in the room match the roster and style (loads art as needed). */
  refreshNames() {
    const nameLang = this.settings.charNameLang === "auto" ? this.settings.lang : this.settings.charNameLang;
    for (const [id, b] of this.brainMap) b.a.tag.text = charName(id, nameLang);
  }

  async syncCast() {
    const token = ++this.loadingCast;
    const want = this.settings.roster.filter((id) => CAST_BY_ID[id] && getIndex().characters[id]?.[this.style]);
    const sheets = await Promise.all(want.map((id) => loadChar(id, this.style).catch(() => null)));
    if (token !== this.loadingCast) return;
    // remove characters no longer wanted, or drawn in the other style / skin
    for (const [id, b] of this.brainMap) {
      const aMeta = b.a as Actor & { style?: string; skin?: string };
      const wantSkin = id === "minimax" ? this.settings.minimaxSkin : (this.settings.tallSkins[id] ?? "tall");
      const skinChanged = aMeta.skin !== wantSkin;
      if (!want.includes(id) || aMeta.style !== this.style || skinChanged) this.removeBrain(id);
    }
    want.forEach((id, i) => {
      const sheet = sheets[i];
      if (!sheet || this.brainMap.has(id)) return;
      const c = CAST_BY_ID[id];
      const nameLang = this.settings.charNameLang === "auto" ? this.settings.lang : this.settings.charNameLang;
      const a = new Actor(id, sheet, this.actorEnv(), c.color, charName(id, nameLang));
      // tall art is sized by face now, which already makes up for her sitting in the wheelchair
      if (c.wheelchair) a.scaleMul = this.style === "chibi" ? 1.28 : sheet.faceSized ? 1 : 1.15;
      // the curled-up sleeping drawings fill the same height as standing, which makes the head and body far too big
      a.poseScale = c.wheelchair ? {} : { sleep: this.style === "chibi" ? 0.74 : 0.7 };
      (a as Actor & { style?: string; skin?: string }).style = this.style;
      (a as Actor & { style?: string; skin?: string }).skin =
        id === "minimax" ? this.settings.minimaxSkin : (this.settings.tallSkins[id] ?? "tall");
      const prev = this.lastPos.get(id);
      const p = prev && this.nav.freeAt(prev[0], prev[1]) ? prev : this.nav.randomFree();
      if (p) [a.x, a.y] = p;
      a.setPose("stand_front", { fade: false });
      a.tag.visible = this.settings.nameTags;
      a.root.on("pointerdown", (e: FederatedPointerEvent) => this.onActorDown(e, id));
      a.root.on("rightup", (e: FederatedPointerEvent) => {
        if (this.editMode) return;
        e.stopPropagation();
        this.emit("contextMenu", { kind: "char", id, x: e.clientX, y: e.clientY });
      });
      a.root.eventMode = this.editMode ? "none" : "static";
      this.objects.addChild(a.root);
      this.shadowLayer.addChild(a.shadow, a.alertRing, a.ring);
      this.overlay.addChild(a.overlay);
      const b = new Brain(a, this);
      this.brainMap.set(id, b);
      // carry on with work that was running before a style switch
      for (const t of this.tasks) if (t.charId === id && (t.state === "running" || t.state === "queued") && !t.meeting) b.assign(t);
    });
    this.assignHomeDesks();
    this.applyTints();
    this.rejoinMeeting();
    await this.syncCat();
    this.emit("cast", null);
  }

  private lastPos = new Map<string, [number, number]>();

  private removeBrain(id: string) {
    const b = this.brainMap.get(id);
    if (!b) return;
    b.dispose();
    for (const o of this.brains()) if (o.peeker === b) o.peeker = null;
    if (this.cat?.busyWith === id) this.cat.busyWith = null;
    this.lastPos.set(id, [b.a.x, b.a.y]);
    b.a.destroy();
    this.brainMap.delete(id);
    if (this.selected === id) this.select(null);
  }

  async syncCat() {
    const idx = getIndex();
    const want = this.settings.pet && idx.pet && (idx.pet[this.style] || idx.pet.cat || Object.values(idx.pet)[0]);
    if (!want) {
      if (this.catActor) {
        this.cat?.release();
        this.catActor.destroy();
        this.catActor = null;
        this.cat = null;
      }
      return;
    }
    const key =
      this.settings.petType && idx.pet![this.settings.petType]
        ? this.settings.petType
        : idx.pet!.cat
          ? "cat"
          : Object.keys(idx.pet!)[0];
    if (this.catActor && (this.catActor as Actor & { petKey?: string }).petKey === key && (this.catActor as Actor & { style?: string }).style === this.style) return;
    if (this.catActor) {
      this.cat?.release();
      this.catActor.destroy();
      this.catActor = null;
      this.cat = null;
    }
    const petColors: Record<string, string> = {
      cat: "#f0a35e",
      shiba: "#e89c4a",
      bunny: "#f4b4c6",
      fox: "#e87838",
      penguin: "#6fa8dc",
    };
    const petVoices: Record<string, string> = {
      cat: "Mew!",
      shiba: "Woof!",
      bunny: "*hop!*",
      fox: "Yip!",
      penguin: "Noot!",
    };
    try {
      const sheet = await loadChar("pet", key);
      const a = new Actor("cat", sheet, this.actorEnv(true), petColors[key] ?? "#f0a35e", "");
      a.fades = false;
      (a as Actor & { style?: string; petKey?: string }).style = this.style;
      (a as Actor & { style?: string; petKey?: string }).petKey = key;
      const walk = Object.keys(sheet.poses).find((p) => p.startsWith("walk")) ?? "walk";
      a.walkNames = {
        side: sheet.poses.walk_side ? "walk_side" : walk,
        front: sheet.poses.walk_front ? "walk_front" : walk,
        back: sheet.poses.walk_back ? "walk_back" : walk,
      };
      a.tag.visible = false;
      a.sideOnly = true;
      const sit = Object.keys(sheet.poses).find((p) => p.includes("sit")) ?? Object.keys(sheet.poses)[0];
      a.setPose(sit, { fade: false });
      const p = this.nav.randomFree();
      if (p) [a.x, a.y] = p;
      a.root.eventMode = "static";
      a.root.on("pointerdown", (e: FederatedPointerEvent) => {
        if (e.button === 2) return;
        e.stopPropagation();
        if (e.ctrlKey && e.button === 0) {
          this.emit("contextMenu", { kind: "pet", id: key, x: e.clientX, y: e.clientY });
          return;
        }
        a.say(Math.random() < 0.5 ? (petVoices[key] ?? "Mew!") : "♡", 1.6);
        this.fx.hearts(a.x, a.headY() - 6, 2);
        a.hopT = 0.5;
      });
      a.root.on("rightup", (e: FederatedPointerEvent) => {
        if (this.editMode) return;
        e.stopPropagation();
        this.emit("contextMenu", { kind: "pet", id: key, x: e.clientX, y: e.clientY });
      });
      this.objects.addChild(a.root);
      this.shadowLayer.addChild(a.shadow);
      this.overlay.addChild(a.overlay);
      this.catActor = a;
      this.cat = new CatBrain(a, this);
      this.applyTints();
    } catch {
      /* no cat art yet */
    }
  }

  async setStyle(s: Style) {
    const old = this.style;
    this.style = s;
    if (this.sheet) {
      for (const b of this.brains()) b.dispose();
      this.cat?.release();
      this.buildFurniture(this.furniture.map((f) => f.data));
    }
    for (const b of this.brains()) this.removeBrain(b.a.id);
    await this.syncCast();
    // free the other style's pictures (they come back from the cache if needed)
    if (old !== s) for (const id of Object.keys(CAST_BY_ID)) unloadChar(id, old);
  }

  path(ax: number, ay: number, bx: number, by: number) {
    return this.nav.find(ax, ay, bx, by);
  }

  freeDesk(forId: string, near?: [number, number]): Furniture | null {
    const home = this.homeDesk.get(forId);
    if (home && !home.occupant && home.seat && !home.seat.off) return home;
    let best: Furniture | null = null;
    let bd = Infinity;
    for (const f of this.furniture) {
      if (f.type !== "desk" || f.occupant || !f.seat) continue;
      if (f.seat.off) continue;
      const d = near ? Math.hypot(f.seat.x - near[0], f.seat.y - near[1]) : Math.random();
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    return best;
  }

  select(id: string | null) {
    if (this.selected && this.brainMap.get(this.selected)) this.brainMap.get(this.selected)!.a.selected = false;
    this.selected = id;
    if (id && this.brainMap.get(id)) this.brainMap.get(id)!.a.selected = true;
    this.emit("select", id);
  }

  roomSnapshot() {
    return {
      room: this.roomId,
      style: this.style,
      night: this.night,
      music: !!this.music,
      characters: this.brains().map((b) => ({
        id: b.a.id,
        name: b.c.name,
        mode: b.mode,
        activity: b.coName || "idle",
        waitingForUser: this.askingFor(b.a.id),
        pose: b.a.poseName,
        seated: b.seated,
        x: Math.round(b.a.x),
        y: Math.round(b.a.y),
      })),
    };
  }

  /** what this character's coding agent is waiting to hear from the player, if anything */
  askingFor(id: string): string | null {
    return this.externalTasks.get(id)?.asking ?? null;
  }

  applyExternalStatus(ev: { character: string; status: string; message?: string; streamText?: string; chatNote?: string; source?: string }) {
    const charId = ev.character;
    if (!CAST_BY_ID[charId]) return;
    const live = ["working", "thinking", "waiting", "failed"].includes(ev.status);
    if (live && !this.settings.roster.includes(charId)) {
      store.set("roster", [...this.settings.roster, charId]);
    }
    const b = this.brainMap.get(charId);
    const cur = this.externalTasks.get(charId);

    if (live) {
      let t = cur && cur.state === "running" ? cur : null;
      if (!t) {
        t = Task.createExternal(charId, ev.message || `Working (${ev.source || "IDE"})`);
        this.externalTasks.set(charId, t);
        this.tasks.add(t);
        if (ev.status === "waiting") t.waiting = ev.message || actionLine("ask");
        t.on((tt) => {
          if (tt.state === "done" || tt.state === "error") {
            if (this.externalTasks.get(charId) === tt) this.externalTasks.delete(charId);
            setTimeout(() => this.tasks.delete(tt), 30000);
            if (tt.state === "done") sound.chime();
          }
          this.emit("task", tt);
        });
        if (b) {
          b.assign(t);
          this.emit("taskStarted", charId);
        }
        this.emit("task", t);
      }
      const asked = !!cur?.asking;
      t.waiting = ev.status === "waiting" ? ev.message || actionLine("ask") : null;
      if (t.waiting) {
        if (!asked) {
          sound.ask();
          this.emit("asking", charId);
        }
        this.emit("cast", null);
        return;
      }
      if (ev.status === "failed") t.flop = ev.message || actionLine("flop");
      if (ev.streamText) t.feedExternal(ev.streamText);
      else if (ev.message) t.feedExternal(`// ${ev.message}\n`);
      if (ev.message && b && ev.status !== "failed") {
        const msg = ev.message.startsWith("On it: ") ? onItLabel(ev.message.slice(7)) : ev.message;
        b.a.say(msg, 3.2);
      }
      this.emit("cast", null);
      return;
    }

    if (ev.status === "done") {
      if (ev.chatNote) {
        store.pushChat(charId, { role: "assistant", content: ev.chatNote, t: Date.now() });
      }
      if (cur && cur.state === "running") {
        cur.completeExternal(ev.chatNote || ev.message || actionLine("present"));
      } else if (b) {
        this.onPresent(b);
        b.waveHello(ev.message && ev.message !== "Finished! ✓" ? ev.message : actionLine("present"));
      }
      this.emit("cast", null);
      return;
    }

    if (ev.status === "error") {
      if (ev.chatNote) {
        store.pushChat(charId, { role: "assistant", content: ev.chatNote, t: Date.now(), error: true });
      }
      if (cur && cur.state === "running") {
        cur.failExternal(ev.message || "External task error");
      } else if (b) {
        b.a.emote("💦", 1.8);
        b.a.say(ev.message || "Hit a snag…", 3);
      }
      this.emit("cast", null);
      return;
    }

    if (ev.status === "idle") {
      if (cur && cur.state === "running") cur.cancel();
      this.emit("cast", null);
      return;
    }

    if (!b) return;
    if (ev.status === "say" && ev.message) b.a.say(ev.message, 3.5);
    else if (ev.status === "wave") b.waveHello(ev.message || "Hello~!");
    else if (ev.status === "cheer") {
      if (b.a.has("cheer")) b.a.setPose("cheer", { mirror: false });
      if (ev.message) b.a.say(ev.message, 3);
    } else if (ev.status === "dance") {
      if (b.a.has("dance")) b.a.setPose("dance", { mirror: false });
      if (ev.message) b.a.say(ev.message, 3);
    }
  }

  // ---------------------------------------------------------------- tasks and meetings
  giveTask(charId: string, prompt: string): Task | null {
    const b = this.brainMap.get(charId);
    const task = new Task(charId, prompt, historyFor(charId));
    store.pushChat(charId, { role: "user", content: prompt, t: Date.now() });
    this.tasks.add(task);
    task.on((t) => {
      if (t.state === "done" || t.state === "error") {
        if (!(t as Task & { saved?: boolean }).saved) {
          (t as Task & { saved?: boolean }).saved = true;
          if (t.state === "done") store.pushChat(charId, { role: "assistant", content: t.text || "(empty answer)", t: Date.now() });
          else if (t.cancelled) store.pushChat(charId, { role: "assistant", content: t.text ? `${t.text}\n\n*(stopped)*` : "Stopped.", t: Date.now(), error: !t.text });
          else store.pushChat(charId, { role: "assistant", content: t.error, t: Date.now(), error: true });
          setTimeout(() => this.tasks.delete(t), 60000);
          if (t.state === "done") sound.chime();
        }
      }
      this.emit("task", t);
    });
    if (b) {
      b.assign(task);
      this.emit("taskStarted", charId);
    } else void task.start(); // not in the room right now: still do the work
    this.emit("task", task);
    return task;
  }

  /** where everyone stands: the table's spots, then a ring around it */
  private meetingSpots(n: number): (Spot | null)[] {
    const table = this.furniture.find((f) => f.type === "meeting_table");
    const spots: (Spot | null)[] = table ? table.spots.filter((s) => s.kind === "meet" && !s.off) : [];
    const cx = table ? table.data.x : WORLD_W / 2;
    const cy = table ? table.data.y : this.floor.walkTop + 200;
    for (let k = 0; spots.length < n && k < 60; k++) {
      const a = (k / 12) * Math.PI * 2 + (k >= 12 ? 0.26 : 0);
      const r = (k >= 12 ? 2.4 : 1.8) * this.floor.ppm(cy);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.45;
      if (!this.floor.inside(x, y) || !this.nav.freeAt(x, y)) continue;
      spots.push({ x, y, face: Math.abs(x - cx) > r * 0.6 ? (x < cx ? "right" : "left") : y < cy ? "front" : "back", kind: "meet" });
    }
    return spots;
  }

  /** Smart default Chair: strongest synthesizer among participants who have an API key. */
  pickMeetingChair(ids: string[]): string | null {
    const priority = ["claude", "gpt", "gemini", "deepseek", "qwen", "kimi", "grok", "glm", "doubao", "minimax", "ernie"];
    const keyed = ids.filter((id) => store.hasKey(id));
    if (!keyed.length) return null;
    for (const p of priority) if (keyed.includes(p)) return p;
    return keyed[0];
  }

  private roundDone(r: MeetingRound): boolean {
    return [...r.tasks.values()].every((t) => !t || t.state === "done" || t.state === "error");
  }

  isMeetingBusy(s: MeetingSession | null = this.meeting): boolean {
    if (!s || s.ended) return false;
    for (const r of s.rounds) {
      for (const t of r.tasks.values()) if (t && (t.state === "running" || t.state === "queued")) return true;
    }
    if (s.summary && (s.summary.task.state === "running" || s.summary.task.state === "queued")) return true;
    return false;
  }

  private buildTranscript(s: MeetingSession, maxPerMsg = 900): string {
    const parts: string[] = [];
    s.rounds.forEach((r, idx) => {
      const label = r.kind === "initial" ? `Round ${idx + 1} (Initial ideas)` : `Round ${idx + 1} (Discussion)`;
      const lines: string[] = [];
      if (r.userNote) lines.push(`- **User follow-up**: ${r.userNote}`);
      for (const id of s.ids) {
        const t = r.tasks.get(id);
        if (t && t.state === "done" && t.text.trim()) {
          const name = CAST_BY_ID[id]?.name ?? id;
          const body = t.text.trim().slice(0, maxPerMsg);
          lines.push(`- **${name}**: ${body}`);
        }
      }
      if (lines.length) parts.push(`### ${label}\n${lines.join("\n")}`);
    });
    if (s.summary && s.summary.task.state === "done" && s.summary.task.text.trim()) {
      const chairName = CAST_BY_ID[s.summary.chairId]?.name ?? s.summary.chairId;
      parts.push(`### Previous Final Summary (Chair: ${chairName})\n${s.summary.task.text.trim().slice(0, maxPerMsg)}`);
    }
    return parts.join("\n\n");
  }

  startMeeting(question: string, ids: string[], opts: { mode?: MeetingMode; chairId?: string | null } = {}): MeetingSession {
    this.endMeeting();
    const mode: MeetingMode = opts.mode ?? "parallel";
    const chairId = opts.chairId && ids.includes(opts.chairId) && store.hasKey(opts.chairId) ? opts.chairId : this.pickMeetingChair(ids);
    const r1Tasks = new Map<string, Task | null>();
    const r1: MeetingRound = { kind: "initial", tasks: r1Tasks };
    const session: MeetingSession = {
      ended: false,
      mode,
      question,
      ids: [...ids],
      chairId,
      task: new Map(),
      rounds: [r1],
      summary: null,
      autoFlow: mode === "roundtable",
    };

    const keyedCount = ids.filter((id) => store.hasKey(id)).length;
    for (const id of ids) {
      const t = store.hasKey(id) ? new Task(id, question, [], true) : null;
      r1Tasks.set(id, t);
      session.task.set(id, t);
      if (t) {
        t.on((tt) => {
          this.emit("meetingTask", tt);
          if (session.ended || this.meeting !== session) return;
          if (session.autoFlow && session.rounds.length === 1 && this.roundDone(r1)) {
            if (keyedCount >= 2) this.runMeetingDiscussionRound();
            else if (keyedCount === 1) {
              session.autoFlow = false;
              this.runMeetingSummary();
            }
          }
        });
        void t.start();
      }
    }
    this.meeting = session;
    this.rejoinMeeting();
    this.emit("meeting", session);
    return session;
  }

  /** Run a group cross-talk round (optionally steered by a user follow-up comment). */
  runMeetingDiscussionRound(userComment?: string, autoSummarize = false): boolean {
    const s = this.meeting;
    if (!s || s.ended || this.isMeetingBusy(s)) return false;
    const transcript = this.buildTranscript(s, 800);
    if (!transcript) return false;
    const keyedIds = s.ids.filter((id) => store.hasKey(id));
    if (keyedIds.length < 1) return false;

    const note = userComment?.trim() || undefined;
    if (!note && keyedIds.length < 2) return false;
    if (autoSummarize) s.autoFlow = true;

    const roundTasks = new Map<string, Task | null>();
    const round: MeetingRound = { kind: "discuss", tasks: roundTasks, userNote: note };
    s.rounds.push(round);
    const roundNum = s.rounds.length;

    for (const id of s.ids) {
      if (!store.hasKey(id)) {
        roundTasks.set(id, null);
        s.task.set(id, null);
        continue;
      }
      const myName = CAST_BY_ID[id]?.name ?? id;
      const others = keyedIds.filter((o) => o !== id).map((o) => CAST_BY_ID[o]?.name ?? o).join(", ");
      const promptParts = [
        others ? `You are ${myName} in a live roundtable discussion with ${others}.` : `You are ${myName} continuing a meeting with the user.`,
        `Original user question:\n"${s.question}"`,
        `Discussion & summary so far:\n${transcript}`,
      ];
      if (note) {
        promptParts.push(`The user just added this follow-up comment / direction:\n"${note}"`);
        promptParts.push(`Now respond directly to the user's new comment and your teammates' previous points in Round ${roundNum}: address the user's feedback, refine the group's direction, and keep it concise (3–5 sentences or short bullets) in the same language as the user's message.`);
      } else {
        promptParts.push(`Now respond directly to your teammates by name in Round ${roundNum}: build on their strongest points, note any blind spots or trade-offs, and refine toward the best shared answer. Keep it concise (3–5 sentences or short bullets) and answer in the same language as the user's question.`);
      }
      const t = new Task(id, promptParts.join("\n\n"), [], true);
      roundTasks.set(id, t);
      s.task.set(id, t);
      t.on((tt) => {
        this.emit("meetingTask", tt);
        if (s.ended || this.meeting !== s) return;
        if (s.autoFlow && s.rounds[s.rounds.length - 1] === round && this.roundDone(round)) {
          s.autoFlow = false;
          this.runMeetingSummary();
        }
      });
      void t.start();
    }
    this.emit("meeting", s);
    return true;
  }

  /** Have the selected Chair synthesize the entire discussion into a Final Result card. */
  runMeetingSummary(chairOverride?: string): boolean {
    const s = this.meeting;
    if (!s || s.ended || this.isMeetingBusy(s)) return false;
    const chairId = chairOverride && s.ids.includes(chairOverride) && store.hasKey(chairOverride) ? chairOverride : (s.chairId ?? this.pickMeetingChair(s.ids));
    if (!chairId) return false;
    const transcript = this.buildTranscript(s, 900);
    if (!transcript) return false;

    s.chairId = chairId;
    const chairName = CAST_BY_ID[chairId]?.name ?? chairId;
    const names = s.ids.filter((id) => store.hasKey(id)).map((id) => CAST_BY_ID[id]?.name ?? id).join(", ");
    const prompt = [
      `You are ${chairName}, acting as the Chair of this roundtable discussion among ${names}.`,
      `Original user question:\n"${s.question}"`,
      `Full roundtable transcript:\n${transcript}`,
      `Synthesize everyone's ideas into one clear, actionable **Final Conclusion** in the same language as the user's question:\n1. **Consensus / Best Recommendation** combining the strongest points from the group\n2. **Key Trade-offs or Different Perspectives** raised by teammates (briefly credit who raised them)\n3. **Recommended Next Steps**`,
    ].join("\n\n");

    const t = new Task(chairId, prompt, [], true);
    s.summary = { chairId, task: t };
    s.task.set(chairId, t);
    t.on((tt) => {
      if (tt.state === "done") sound.chime();
      this.emit("meetingTask", tt);
    });
    void t.start();
    this.emit("meeting", s);
    return true;
  }

  setMeetingChair(chairId: string) {
    const s = this.meeting;
    if (!s || s.ended || !s.ids.includes(chairId) || !store.hasKey(chairId)) return;
    s.chairId = chairId;
    this.emit("meeting", s);
  }

  /** a member who was busy with a task when the meeting started comes over once she is done */
  joinLiveMeeting(b: Brain): boolean {
    const s = this.meeting;
    if (!s || s.ended || !s.ids.includes(b.c.id)) return false;
    const here = s.ids.filter((id) => this.brainMap.has(id));
    const spots = this.meetingSpots(here.length);
    b.joinMeeting(spots[here.indexOf(b.c.id)] ?? null, s);
    return true;
  }

  /** (re)send meeting members to the table, for example after a room or style change */
  private rejoinMeeting() {
    const s = this.meeting;
    if (!s || s.ended) return;
    const here = s.ids.filter((id) => this.brainMap.has(id));
    const spots = this.meetingSpots(here.length);
    here.forEach((id, i) => {
      const b = this.brainMap.get(id)!;
      if (b.mode === "work") return; // left the meeting for a task
      b.joinMeeting(spots[i] ?? null, s);
    });
  }

  endMeeting() {
    if (this.meeting) {
      const s = this.meeting;
      s.autoFlow = false;
      // stop all answers & summary still being written (they cost tokens)
      for (const r of s.rounds) {
        for (const t of r.tasks.values()) if (t && (t.state === "running" || t.state === "queued")) t.cancel();
      }
      if (s.summary && (s.summary.task.state === "running" || s.summary.task.state === "queued")) s.summary.task.cancel();
      s.ended = true;
      this.meeting = null;
      this.emit("meetingEnded", null);
    }
  }

  // ---------------------------------------------------------------- edit mode
  setEditMode(on: boolean) {
    this.editMode = on;
    this.syncClockEdit();
    for (const f of this.furniture) {
      const radio = this.isRadioPiece(f);
      for (const s of f.sprites) {
        s.eventMode = on || radio ? "static" : "none";
        s.cursor = on ? "grab" : radio ? "pointer" : "default";
      }
      for (const s of f.floorParts) s.eventMode = on ? "static" : "none";
    }
    for (const b of this.brains()) b.a.root.eventMode = on ? "none" : "static";
    if (this.catActor) this.catActor.root.eventMode = on ? "none" : "static";
    if (!on) {
      this.editSel = null;
      this.saveLayout();
      this.emit("editSelect", null);
    }
    this.drawEdit();
  }

  /** the floor point in the middle of what the player can see */
  private viewCentre(): [number, number] {
    const W = this.app.screen.width - this.inset.right;
    const H = this.app.screen.height - this.inset.bottom;
    const p = this.world.toLocal({ x: W / 2, y: H * 0.62 });
    return this.floor.clamp(p.x, p.y);
  }

  addFurniture(type: string) {
    const [cx, cy] = this.viewCentre();
    const c = this.nav.nearestFree(cx, cy);
    const p: [number, number] = c ? this.nav.center(c[0], c[1]) : (this.nav.randomFree() ?? [768, 800]);
    const data: PlacedFurniture = { id: newId(), type, x: p[0], y: p[1], rot: type.startsWith("bed") ? 1 : 0, device: type === "desk" ? "desktop_pc" : undefined };
    if (type === "rug") data.y = Math.max(this.floor.walkTop + 120, p[1]);
    if (specFor(type).onWall) data.y = this.floor.g.backY + 22;
    const f = new Furniture(data);
    f.build(this.furnCtx());
    // look for a nearby spot where it doesn't land on top of something
    if (this.overlapShare(f) > 0.05) {
      const ppm = this.floor.ppm(data.y);
      let found: [number, number] | null = null;
      for (let r = 1; r <= 8 && !found; r++)
        for (let k = 0; k < 12 && !found; k++) {
          const a = (k / 12) * Math.PI * 2;
          const [nx, ny] = this.clampFurniture(f, data.x + Math.cos(a) * r * 0.45 * ppm, data.y + Math.sin(a) * r * 0.3 * ppm);
          if (!this.floor.inside(nx, Math.min(ny, this.floor.walkBottom))) continue;
          if (this.overlapShare(f, nx - data.x, ny - data.y) <= 0.05) found = [nx, ny];
        }
      if (found) {
        data.x = found[0];
        data.y = found[1];
        f.build(this.furnCtx());
      }
    }
    this.addFurnitureSprites(f);
    this.furniture.push(f);
    this.rebuildNav();
    this.assignHomeDesks();
    this.applyTints();
    this.editSel = f;
    this.emit("editSelect", f);
    this.drawEdit();
    this.saveLayout();
  }

  private freeOccupants(f: Furniture) {
    for (const b of this.brains()) {
      if (b.seat === f || (b.spot && f.spots.includes(b.spot))) b.hardReset();
    }
    if (this.cat?.napping && f.spots.includes(this.cat.napping)) this.cat.release();
    f.occupant = null;
  }

  rebuildPiece(f: Furniture) {
    this.freeOccupants(f);
    const glow = this.glowSprites.filter((g) => g.f === f);
    for (const g of glow) g.s.destroy();
    this.glowSprites = this.glowSprites.filter((g) => g.f !== f);
    this.doodles.get(f)?.g.destroy();
    this.doodles.delete(f);
    f.build(this.furnCtx());
    this.addFurnitureSprites(f);
    this.rebuildNav();
    this.applyTints();
    this.drawEdit();
  }

  rotateSelected() {
    const f = this.editSel;
    if (!f) return;
    // beds flip between their two sideways turns only
    f.data.rot = f.type.startsWith("bed") ? (f.data.rot === 1 ? 3 : 1) : (f.data.rot + 1) % 4;
    this.rebuildPiece(f);
    this.saveLayout();
    this.emit("editSelect", f);
  }

  swapDevice() {
    const f = this.editSel;
    if (!f || f.type !== "desk") return;
    f.data.device = f.data.device === "laptop" ? "desktop_pc" : "laptop";
    this.rebuildPiece(f);
    this.saveLayout();
    this.emit("editSelect", f);
  }

  removeSelected() {
    const f = this.editSel;
    if (!f) return;
    this.freeOccupants(f);
    for (const g of this.glowSprites.filter((g) => g.f === f)) g.s.destroy();
    this.glowSprites = this.glowSprites.filter((g) => g.f !== f);
    this.doodles.get(f)?.g.destroy();
    this.doodles.delete(f);
    f.destroy();
    this.furniture = this.furniture.filter((x) => x !== f);
    this.editSel = null;
    this.rebuildNav();
    this.assignHomeDesks();
    this.emit("editSelect", null);
    this.drawEdit();
    this.saveLayout();
  }

  resetLayout() {
    store.resetLayout(this.roomId);
    for (const b of this.brains()) b.dispose();
    this.cat?.release();
    this.buildFurniture(defaultLayout(this.roomId));
    for (const b of this.brains()) b.hardReset();
    this.rejoinMeeting();
    this.editSel = null;
    this.emit("editSelect", null);
    this.drawEdit();
  }

  private drawEdit() {
    const g = this.editLayer;
    g.clear();
    if (!this.editMode) return;
    for (const f of this.furniture) {
      const b = f.bounds;
      const sel = f === this.editSel;
      g.roundRect(b.x0 - 4, b.y0 - 4, b.x1 - b.x0 + 8, b.y1 - b.y0 + 8, 10).stroke({
        color: sel ? 0xffd166 : 0xffffff,
        width: sel ? 4 : 2,
        alpha: sel ? 1 : 0.45,
      });
    }
  }

  /** for checking the walkable floor while developing: window.game.showNav() */
  showNav(on = true) {
    const g = this.editLayer;
    g.clear();
    if (!on) return;
    for (let r = 0; r < this.nav.rows; r++)
      for (let c = 0; c < this.nav.cols; c++) {
        const v = this.nav.blocked[r * this.nav.cols + c];
        if (!v) continue;
        const [x, y] = this.nav.center(c, r);
        g.rect(x - 8, y - 4, 16, 8).fill({ color: v === 2 ? 0xff3355 : 0x3355ff, alpha: 0.35 });
      }
  }

  // ---------------------------------------------------------------- pointer input
  toWorld(e: FederatedPointerEvent): [number, number] {
    const p = this.world.toLocal(e.global);
    return [p.x, p.y];
  }

  rewardChar(id: string, kind: "pat" | "food" | "gift", icon: string) {
    const b = this.brainMap.get(id);
    if (!b) return;
    const pts = kind === "gift" ? 3 : kind === "food" ? 2 : 1;
    store.addAffection(id, pts);
    if (kind === "gift" || kind === "food") sound.chime();
    else sound.click();
    b.reward(kind, icon);
  }

  napChar(id: string) {
    this.brainMap.get(id)?.sleepNow();
  }

  rewardPet(kind: "pat" | "food" | "gift", icon: string) {
    if (!this.cat || !this.catActor) return;
    const key = (this.catActor as Actor & { petKey?: string }).petKey ?? "cat";
    const petVoices: Record<string, string> = {
      cat: "Mew!",
      shiba: "Woof!",
      bunny: "*hop!*",
      fox: "Yip!",
      penguin: "Noot!",
    };
    const pts = kind === "gift" ? 3 : kind === "food" ? 2 : 1;
    store.addAffection(`pet:${key}`, pts);
    if (kind === "gift" || kind === "food") sound.chime();
    else sound.click();
    this.cat.reward(kind, icon, petVoices[key] ?? "Mew!");
  }

  private onActorDown(e: FederatedPointerEvent, id: string) {
    if (e.button === 2) return;
    e.stopPropagation();
    if (e.ctrlKey && e.button === 0) {
      if (!this.editMode) this.emit("contextMenu", { kind: "char", id, x: e.clientX, y: e.clientY });
      return;
    }
    if (this.drag) return;
    this.drag = { kind: "actor", id: e.pointerId, sx: e.global.x, sy: e.global.y, moved: false, panX0: this.cam.panX, panY0: this.cam.panY, actor: id };
  }

  private onFurnDown(e: FederatedPointerEvent, f: Furniture) {
    if (!this.editMode) {
      if (!this.isRadioPiece(f)) return;
      sound.unlock();
      e.stopPropagation();
      if (this.drag) return;
      this.drag = { kind: "pan", id: e.pointerId, sx: e.global.x, sy: e.global.y, moved: false, panX0: this.cam.panX, panY0: this.cam.panY, f };
      return;
    }
    e.stopPropagation();
    if (this.drag) return;
    this.editSel = f;
    this.emit("editSelect", f);
    this.drawEdit();
    const w0 = this.world.toLocal(e.global);
    this.drag = { kind: "furn", id: e.pointerId, sx: e.global.x, sy: e.global.y, moved: false, panX0: this.cam.panX, panY0: this.cam.panY, f, fx0: f.data.x, fy0: f.data.y, lastX: e.global.x, lastY: e.global.y, wx0: w0.x, wy0: w0.y };
  }

  private onDown(e: FederatedPointerEvent) {
    if (e.button === 2) return;
    sound.unlock();
    if (this.drag) return;
    this.drag = { kind: "pan", id: e.pointerId, sx: e.global.x, sy: e.global.y, moved: false, panX0: this.cam.panX, panY0: this.cam.panY };
  }

  private onMove(e: FederatedPointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.global.x - d.sx;
    const dy = e.global.y - d.sy;
    if (!d.moved && Math.hypot(dx, dy) > 8) d.moved = true;
    if (!d.moved) return;
    if (d.kind === "pan" || d.kind === "actor") {
      // a swipe pans the room across whichever axes extend past the viewport
      const W = Math.max(50, this.app.screen.width - this.inset.right);
      const H = Math.max(50, this.app.screen.height - this.inset.bottom);
      const totalW = WORLD_W + this.bgPadX * 2;
      const overX = totalW * this.cam.s - W;
      const overY = this.viewH * this.cam.s - H;
      let changed = false;
      if (overX > W * 0.05) {
        this.cam.panX = Math.min(1, Math.max(0, d.panX0 - dx / overX));
        this.panTo = null;
        changed = true;
      }
      if (overY > H * 0.05) {
        this.cam.panY = Math.min(1, Math.max(0, d.panY0 - dy / overY));
        this.panToY = null;
        changed = true;
      }
      if (changed) this.layoutCamera();
    } else if (d.kind === "furn" && d.f) {
      d.lastX = e.global.x;
      d.lastY = e.global.y;
      this.dragFurniture(d);
    }
  }

  private dragFurniture(d: NonNullable<Game["drag"]>) {
    const f = d.f!;
    // keep the piece under the finger even when the room scrolls
    const now = this.world.toLocal({ x: d.lastX!, y: d.lastY! });
    const [nx, ny] = this.clampFurniture(f, d.fx0! + (now.x - d.wx0!), d.fy0! + (now.y - d.wy0!));
    const ox = nx - f.data.x;
    const oy = ny - f.data.y;
    f.data.x = nx;
    f.data.y = ny;
    for (const s of [...f.sprites, ...f.floorParts]) {
      s.x += ox;
      s.y += oy;
      s.zIndex += oy;
    }
    f.bounds = { x0: f.bounds.x0 + ox, x1: f.bounds.x1 + ox, y0: f.bounds.y0 + oy, y1: f.bounds.y1 + oy };
    const blocked = this.overlapShare(f, nx - d.fx0!, ny - d.fy0!) > 0.3;
    const ft = this.night ? 0xa49fcc : 0xffffff;
    for (const s of f.sprites) (s as Sprite).tint = blocked ? 0xff7a7a : ft;
    this.drawEdit();
  }

  /** how much of this piece's floor space (moved by dx, dy) is taken by other furniture, 0..1 */
  private overlapShare(f: Furniture, dx = 0, dy = 0): number {
    if (specFor(f.type).obstacle === false) return 0;
    let worst = 0;
    for (const o of this.furniture) {
      if (o === f || specFor(o.type).obstacle === false) continue;
      for (const a of f.footprint)
        for (const b of o.footprint) {
          const w = Math.min(a.x1 + dx, b.x1) - Math.max(a.x0 + dx, b.x0);
          const h = Math.min(a.y1 + dy, b.y1) - Math.max(a.y0 + dy, b.y0);
          if (w <= 0 || h <= 0) continue;
          const small = Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0));
          if (small > 0) worst = Math.max(worst, (w * h) / small);
        }
    }
    return worst;
  }

  private clampFurniture(f: Furniture, x: number, y: number): [number, number] {
    const top = this.floor.g.backY + (specFor(f.type).onWall ? 10 : 14);
    const yy = Math.min(1010, Math.max(top, y));
    return [Math.min(WORLD_W - 30, Math.max(30, x)), yy];
  }

  private onUp(e: FederatedPointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    if (d.kind === "furn" && d.f) {
      if (d.moved) {
        this.rebuildPiece(d.f);
        if (this.overlapShare(d.f) > 0.3) {
          // dropped on top of another piece: put it back
          d.f.data.x = d.fx0!;
          d.f.data.y = d.fy0!;
          this.rebuildPiece(d.f);
          this.emit("toast", "Something's already there, so it went back.");
        }
        this.saveLayout();
      }
      return;
    }
    if (d.moved) return;
    if (!this.editMode && d.kind === "pan" && d.f && this.isRadioPiece(d.f)) {
      this.emit("openRadio", d.f);
      return;
    }
    if (d.kind === "actor" && d.actor) {
      const b = this.brainMap.get(d.actor);
      if (!b) return;
      if (this.selected === d.actor) this.emit("openChat", d.actor);
      this.select(d.actor);
      b.greet();
      return;
    }
    // tap on the floor
    if (this.editMode) {
      this.editSel = null;
      this.emit("editSelect", null);
      this.drawEdit();
      return;
    }
    const [wx, wy] = this.toWorld(e);
    if (this.selected) {
      const b = this.brainMap.get(this.selected);
      if (b && this.floor.inside(wx, wy)) {
        const p = this.nav.freeAt(wx, wy) ? [wx, wy] : null;
        if (p && b.moveTo(p[0], p[1])) {
          this.emit("moved", this.selected);
          return;
        }
      }
      this.select(null);
    }
  }

  private applyBgTextures() {
    const tex = this.night ? this.nightTex : this.dayTex;
    const wide = this.night ? this.nightWideTex : this.dayWideTex;
    if (!tex) return;
    // Native 21:9 ultrawide room centered over 0..WORLD_W, or the normal picture
    if (this.bgPadX > 0 && wide) this.layBg(this.bg, this.bgF, wide, true);
    else this.layBg(this.bg, this.bgF, tex, false);
    this.placeClock();
    if (this.roomId && this.winKey && this.windowKey() !== this.winKey) {
      this.weather.set(this.weatherKind(), this.windowRects(), this.night, this.settings.reduceMotion);
      this.winKey = this.windowKey();
    }
  }

  // ---------------------------------------------------------------- camera
  layoutCamera() {
    const W = Math.max(50, this.app.screen.width - this.inset.right);
    const H = Math.max(50, this.app.screen.height - this.inset.bottom);
    const aspect = this.settings.bgAspect ?? "16:9";
    const wide = this.night ? this.nightWideTex : this.dayWideTex;
    const fill = this.settings.view === "fill";
    const wantWide = wide && (aspect === "21:9" || W / H > WORLD_W / WORLD_H + 0.02);
    // The wide art's floor starts lower than the normal art's. Instead of cropping the picture, the view grows
    // upward (viewTop < 0) so the whole picture shows and its floor line sits where everyone stands.
    this.viewTop = wantWide && wide ? Math.min(0, this.wideMap(wide).top) : 0;
    const VH = this.viewH;
    // Match the viewport width at full room height so top & bottom are never cropped on ultrawide or maximized browser windows
    const needPad = Math.max(0, Math.ceil((W / (H / VH) - WORLD_W) / 2));
    const fxPad = fill && this.settings.windowFx && !this.settings.reduceMotion && wantWide ? 18 : 0;
    // "Whole room" on the 21:9 setting keeps a fixed ultrawide frame. "Fill screen" always follows the window itself,
    // so the room still fits exactly when the browser moves to a screen with another shape.
    const minPad = aspect === "21:9" && !fill ? 320 : 0;
    const padX = wantWide ? Math.min(1200, Math.max(minPad, needPad) + fxPad) : 0;
    this.bgPadX = padX;
    this.applyBgTextures();
    const totalW = WORLD_W + padX * 2;
    this.frameMask.clear().rect(-padX, this.viewTop, totalW, VH).fill(0xffffff);

    const fitScale = Math.min(W / totalW, H / VH);
    const fillScale = wantWide
      ? H / VH
      : Math.min(Math.max(W / totalW, H / VH), (H / VH) * MAX_VERTICAL_OVERSCAN);
    let s = fill ? fillScale : fitScale;
    s = Math.max(s, 0.05);
    this.cam.s = s;
    const vw = totalW * s;
    const vh = VH * s;
    if (vw <= W * 1.05) this.cam.panX = 0.5;
    if (vh <= H * 1.05) this.cam.panY = 0.5;
    let x = vw > W ? -(vw - W) * this.cam.panX : (W - vw) / 2;
    let y = vh > H ? -(vh - H) * this.cam.panY : (H - vh) / 2;
    if (vw > W) x = Math.min(0, Math.max(W - vw, x + this.cam.fxX * Math.min(18, (vw - W) / 2)));
    if (vh > H) y = Math.min(0, Math.max(H - vh, y + this.cam.fxY * Math.min(12, (vh - H) / 2)));
    this.world.scale.set(s);
    this.world.position.set(x + padX * s, y - this.viewTop * s);
  }

  /** Move the room out of the way of the chat panel (or back). */
  setInset(right: number, bottom: number) {
    this.inset = { right, bottom };
    this.layoutCamera();
  }

  centerOn(x: number, y?: number) {
    const W = Math.max(50, this.app.screen.width - this.inset.right);
    const H = Math.max(50, this.app.screen.height - this.inset.bottom);
    const vw = (WORLD_W + this.bgPadX * 2) * this.cam.s;
    const vh = this.viewH * this.cam.s;
    if (vw > W) this.panTo = Math.min(1, Math.max(0, ((x + this.bgPadX) * this.cam.s - W / 2) / (vw - W)));
    if (y !== undefined && vh > H) {
      this.panToY = Math.min(1, Math.max(0, ((y - this.viewTop - this.charH(y) * 0.45) * this.cam.s - H * 0.5) / (vh - H)));
    }
  }

  /** while her chat is open, keep her on screen (for example when she sits down at a far desk) */
  keepInView(id: string) {
    const b = this.brainMap.get(id);
    if (!b || this.drag || !b.a.visible) return;
    const W = Math.max(50, this.app.screen.width - this.inset.right);
    const H = Math.max(50, this.app.screen.height - this.inset.bottom);
    const sx = this.world.position.x + b.a.x * this.cam.s;
    const sy = this.world.position.y + (b.a.y - this.charH(b.a.y) * 0.45) * this.cam.s;
    const outX = sx < W * 0.12 || sx > W * 0.88;
    const outY = sy < H * 0.14 || sy > H * 0.86;
    if (outX || outY) this.centerOn(b.a.x, outY ? b.a.y : undefined);
  }

  /** is this floor point (or the body above it) under the dock or another panel on screen? */
  hiddenByUi(x: number, y: number): boolean {
    const s = this.cam.s;
    const sx = this.world.position.x + x * s;
    const sy = this.world.position.y + y * s;
    const hy = sy - this.charH(y) * s * 0.45;
    for (const id of ["dock", "roster", "topright"]) {
      const el = document.getElementById(id);
      if (!el || el.hidden || !el.offsetParent) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      const m = 16;
      const inR = (px: number, py: number) => px > r.left - m && px < r.right + m && py > r.top - m && py < r.bottom + m;
      if (inR(sx, sy) || inR(sx, hy)) return true;
    }
    return false;
  }

  centerOnGroup() {
    const bs = this.brains();
    if (!bs.length) return;
    const xs = bs.map((b) => b.a.x).sort((a, b) => a - b);
    const ys = bs.map((b) => b.a.y).sort((a, b) => a - b);
    this.centerOn(xs[(xs.length / 2) | 0], ys[(ys.length / 2) | 0]);
    if (this.panTo !== null || this.panToY !== null) {
      if (this.panTo !== null) this.cam.panX = this.panTo;
      if (this.panToY !== null) this.cam.panY = this.panToY;
      this.panTo = null;
      this.panToY = null;
      this.layoutCamera();
    }
  }

  get canPan() {
    const W = Math.max(50, this.app.screen.width - this.inset.right);
    const H = Math.max(50, this.app.screen.height - this.inset.bottom);
    const totalW = WORLD_W + this.bgPadX * 2;
    return totalW * this.cam.s > W * 1.05 || this.viewH * this.cam.s > H * 1.05;
  }

  private panTo: number | null = null;
  private panToY: number | null = null;

  // ---------------------------------------------------------------- frame
  private clock = 0;
  /** name tags of people standing close together: move one down a line instead of printing over each other */
  private spreadTags() {
    const tags = this.brains()
      .filter((b) => b.a.visible)
      .map((b) => b.a.tag)
      .sort((a, b) => a.x - b.x || a.y - b.y);
    const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const t of tags) {
      const w = t.width;
      const h = t.height;
      let y = t.y;
      for (let k = 0; k < 4; k++) {
        const hit = placed.find((p) => t.x - w / 2 < p.x1 + 2 && t.x + w / 2 > p.x0 - 2 && y < p.y1 && y + h > p.y0);
        if (!hit) break;
        y = hit.y1 + 1;
      }
      t.y = y;
      placed.push({ x0: t.x - w / 2, x1: t.x + w / 2, y0: y, y1: y + h });
    }
  }

  private tick(dt: number) {
    this.clock += dt;
    this.time += dt;
    if (!this.nav) return;
    for (const b of this.brains()) {
      b.a.alert = this.askingFor(b.a.id);
      b.update(dt);
      b.a.update(dt);
      b.a.tag.visible = this.settings.nameTags;
    }
    if (this.settings.nameTags) this.spreadTags();
    if (this.cat && this.catActor) {
      this.cat.update(dt);
      this.catActor.update(dt);
    }
    for (const f of this.furniture) f.screen?.update(dt);
    this.fx.update(dt);
    this.weather.update(dt);
    if (musicPlayer.playing) {
      this.radioWasPlaying = true;
      const rf = this.furniture.find((x) => x.musicAt);
      const mx = rf?.musicAt?.[0] ?? WORLD_W - 100;
      const my = rf?.musicAt?.[1] ?? 650;
      this.music = { until: this.time + 2, x: mx, y: my };
      if (Math.random() < dt * 2.2) this.fx.note(mx, my);
    } else {
      if (this.radioWasPlaying) {
        this.radioWasPlaying = false;
        this.music = null;
      }
      if (this.music) {
        if (this.time > this.music.until) this.stopMusic();
        else if (Math.random() < dt * 2.2) this.fx.note(this.music.x, this.music.y);
      }
    }
    // bubbles in the fish tank, steam from the teapot now and then
    this.bubbleT -= dt;
    if (this.bubbleT <= 0) {
      this.bubbleT = 0.5;
      for (const f of this.furniture) {
        const t = f.tankAt;
        if (t && Math.random() < 0.8) this.fx.bubble(t[0] + Math.random() * (t[1] - t[0]), t[3], t[3] - t[2], this.floor.ppm(f.data.y) / 200);
      }
    }
    this.steamT -= dt;
    if (this.steamT <= 0) {
      this.steamT = 0.6;
      for (const f of this.furniture) {
        if (f.type !== "meeting_table" || !f.steamAt || Math.random() >= 0.5) continue;
        const [sx, sy] = f.steamAt;
        const blocked = this.brains().some((b) => b.a.visible && b.a.y > f.data.y && Math.abs(b.a.x - sx) < 70);
        if (!blocked) this.fx.steam(sx, sy, 0.65);
      }
    }
    // whiteboard doodles fade in while she writes and fade away after two minutes
    for (const [f, d] of this.doodles) {
      d.t += dt;
      d.g.alpha = d.t < 3 ? d.t / 3 : d.t > 120 ? Math.max(0, 1 - (d.t - 120) / 5) : 1;
      d.g.tint = this.night ? 0xa49fcc : 0xffffff;
      if (d.t > 125) {
        d.g.destroy();
        this.doodles.delete(f);
      }
    }
    // the lamp waits for someone to switch it on at dusk (but not forever)
    if (!this.lampLit) {
      this.lampWait -= dt;
      if (this.lampWait <= 0) this.lampLit = true;
    }
    // night lights: lamps glow, busy screens glow
    for (const g of this.glowSprites) {
      const want = g.kind === "lamp" ? (this.night && this.lampLit ? 0.85 : 0) : g.f.screen?.active ? (this.night ? 0.4 : 0.1) : 0;
      g.s.alpha += (want - g.s.alpha) * Math.min(1, dt * 3);
    }
    if (this.fadeBg < 1) {
      this.fadeBg = Math.min(1, this.fadeBg + dt / 1.2);
      this.bg2.alpha = this.fadeBg;
      this.bg2F.alpha = this.fadeBg;
      if (this.fadeBg >= 1) {
        this.applyBgTextures();
        this.bg2.alpha = 0;
        this.bg2F.alpha = 0;
      }
    }
    // smooth camera: window effect and gentle pans
    let moved = false;
    if (this.panTo !== null) {
      const k = Math.min(1, dt * 4);
      this.cam.panX += (this.panTo - this.cam.panX) * k;
      if (Math.abs(this.panTo - this.cam.panX) < 0.002) {
        this.cam.panX = this.panTo;
        this.panTo = null;
      }
      moved = true;
    }
    if (this.panToY !== null) {
      const k = Math.min(1, dt * 4);
      this.cam.panY += (this.panToY - this.cam.panY) * k;
      if (Math.abs(this.panToY - this.cam.panY) < 0.002) {
        this.cam.panY = this.panToY;
        this.panToY = null;
      }
      moved = true;
    }
    const k = Math.min(1, dt * 2.5);
    const tx = this.settings.windowFx && !this.settings.reduceMotion ? this.cam.tfxX : 0;
    const ty = this.settings.windowFx && !this.settings.reduceMotion ? this.cam.tfxY : 0;
    const nx = this.cam.fxX + (tx - this.cam.fxX) * k;
    const ny = this.cam.fxY + (ty - this.cam.fxY) * k;
    if (Math.abs(nx - this.cam.fxX) > 1e-4 || Math.abs(ny - this.cam.fxY) > 1e-4) {
      this.cam.fxX = nx;
      this.cam.fxY = ny;
      moved = true;
    }
    if (this.drag?.kind === "furn" && this.drag.lastX !== undefined && this.drag.lastY !== undefined) {
      // dragging a piece to the screen edge scrolls the room on either axis
      const W = Math.max(50, this.app.screen.width - this.inset.right);
      const H = Math.max(50, this.app.screen.height - this.inset.bottom);
      const edgeX = this.drag.lastX < 36 ? -1 : this.drag.lastX > W - 36 ? 1 : 0;
      const edgeY = this.drag.lastY < 36 ? -1 : this.drag.lastY > H - 36 ? 1 : 0;
      const overX = WORLD_W * this.cam.s - W;
      const overY = this.viewH * this.cam.s - H;
      let edgeMoved = false;
      if (edgeX && overX > 2) {
        this.cam.panX = Math.min(1, Math.max(0, this.cam.panX + (edgeX * dt * 500) / overX));
        edgeMoved = true;
      }
      if (edgeY && overY > 2) {
        this.cam.panY = Math.min(1, Math.max(0, this.cam.panY + (edgeY * dt * 500) / overY));
        edgeMoved = true;
      }
      if (edgeMoved) {
        this.layoutCamera();
        this.dragFurniture(this.drag);
      }
    }
    if (moved) this.layoutCamera();
    this.clockT -= dt;
    if (this.clockT <= 0) {
      this.clockT = 10;
      this.clockFace?.update();
    }
    if (this.clock > 30) {
      this.clock = 0;
      this.updateTimeOfDay();
    }
  }
}

export { Text, Graphics };
void CAST;
