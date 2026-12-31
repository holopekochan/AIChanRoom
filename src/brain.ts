// What each character decides to do: wander, chat with friends, use furniture, work on real tasks, join meetings.
import type { Actor, Facing } from "./actor";
import { CAST_BY_ID, type CastMember } from "./cast";
import { actionLine, cheerLine, chooseScript, fillLine, idleLineFor, rewardLine, signatureFor, workLineFor, type Script } from "./dialogue";
import type { Effects } from "./effects";
import type { Furniture, Spot } from "./furniture";
import type { Floor, NavGrid } from "./room";
import type { Settings } from "./store";
import type { Task } from "./tasks";
import { SIDE_TYPE_HANDS_CHIBI, SIDE_TYPE_HANDS_FULL } from "./handfit";

type Co<R = boolean | void> = Generator<void, R, number>;

export interface World {
  /** if a meeting she belongs to is still going, send her to it */
  joinLiveMeeting(b: Brain): boolean;
  /** true when a floor point would put her behind the dock or another on-screen panel */
  hiddenByUi(x: number, y: number): boolean;
  floor: Floor;
  nav: NavGrid;
  furniture: Furniture[];
  brains(): Brain[];
  settings: Settings;
  cat: CatBrain | null;
  fx: Effects;
  path(ax: number, ay: number, bx: number, by: number): [number, number][] | null;
  freeDesk(forId: string, near?: [number, number]): Furniture | null;
  emit(ev: string, data: unknown): void;
  typingClick(): void;
  isNight(): boolean;
  weatherKind(): string;
  /** a window to look out of: a floor point under it */
  windowSpot(): [number, number] | null;
  /** the record player: is music on, and can someone start it now? */
  music: { until: number; x: number; y: number } | null;
  canStartMusic(): boolean;
  startMusic(x: number, y: number): void;
  onPresent(b: Brain): void;
  lampLit: boolean;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]): T => arr[(Math.random() * arr.length) | 0];

export type MeetingMode = "parallel" | "roundtable";

export interface MeetingRound {
  kind: "initial" | "discuss";
  tasks: Map<string, Task | null>;
  userNote?: string;
}

export interface MeetingSession {
  ended: boolean;
  mode: MeetingMode;
  question: string;
  ids: string[];
  chairId: string | null;
  task: Map<string, Task | null>;
  rounds: MeetingRound[];
  summary: { chairId: string; task: Task } | null;
  autoFlow: boolean;
}

interface ChatSession {
  arrived: number;
  script: Script;
  idx: number;
  t: number;
  ended: boolean;
  a: string;
  b: string;
}

export class Brain {
  a: Actor;
  c: CastMember;
  w: World;
  mode: "idle" | "work" | "meeting" = "idle";
  co: Co | null = null;
  coName = "";
  seat: Furniture | null = null;
  /** true once she is actually sitting at the desk (not just walking to it) */
  seated = false;
  spot: Spot | null = null;
  partner: Brain | null = null;
  queue: Task[] = [];
  task: Task | null = null;
  face2Until = 0;
  /** where she is walking to, or standing */
  dest: [number, number] | null = null;
  /** someone peeking at her screen */
  peeker: Brain | null = null;
  away = false;
  private time = 0;
  private lastDesk = -60;
  private recent: string[] = [];

  constructor(a: Actor, w: World) {
    this.a = a;
    this.c = CAST_BY_ID[a.id];
    this.w = w;
    this.a.speed = this.walkSpeed();
    this.a.stride = this.stride();
    this.co = this.wait(rand(0.5, 2.5));
  }

  isChibi() {
    return this.w.settings.style === "chibi";
  }

  /** metres per walk frame: matched to how far apart her feet are drawn, so feet don't slide */
  stride() {
    const hM = 1.65 * (this.isChibi() ? 0.62 : 1) * this.w.settings.size;
    return (this.isChibi() ? 0.081 : 0.105) * hM;
  }

  walkSpeed() {
    const base = this.isChibi() ? 0.8 : 1.25;
    const m = this.w.settings.speed === "slow" ? 0.7 : this.w.settings.speed === "fast" ? 1.4 : 1;
    return base * m * (this.w.settings.size / 0.9);
  }

  get busy() {
    return this.mode !== "idle";
  }

  // ---------------------------------------------------------------- per-frame
  update(dt: number) {
    this.time += dt;
    this.a.speed = this.walkSpeed();
    this.a.stride = this.stride();
    if (!this.co) this.co = this.decide();
    const co = this.co;
    const r = co.next(dt);
    // (a coroutine may hand over to a new one while it runs; keep the new one)
    if (r.done && this.co === co) {
      this.co = null;
      this.coName = "";
    }
  }

  /** Swap the running coroutine, letting the old one tidy up (its finally blocks run). */
  setCo(next: Co | null, name = "") {
    const old = this.co;
    this.co = next;
    this.coName = name;
    if (old && old !== next) {
      try {
        old.return(undefined);
      } catch {
        /* it was the one running: it ends on its own */
      }
    }
  }

  /** Replace whatever she is doing (after tidying up: stand up, free the spot, leave a chat). */
  interrupt(next: Co, name = "") {
    this.setCo(this.sequence(this.cleanup(), next), name);
  }

  /** Furniture changed under her: drop what she was doing at once (no animation) and carry on with any task. */
  hardReset() {
    this.setCo(null);
    this.a.stop();
    this.releaseSeat();
    this.releaseSpot();
    this.leavePartner();
    this.a.lift = 0;
    this.a.zBias = 0;
    this.a.hideProp();
    this.a.visible = true;
    this.away = false;
    this.standPose("front");
    const t = this.task;
    this.task = null;
    this.a.statusIcon.text = "";
    this.mode = "idle";
    if (t) this.assign(t);
  }

  /** She is leaving the room (roster or style change): let go of everything she holds. */
  dispose() {
    this.setCo(null);
    this.a.stop();
    this.releaseSeat();
    this.releaseSpot();
    this.leavePartner();
    if (this.peeker) this.peeker = null;
  }

  private releaseSeat() {
    const d = this.seat;
    if (d) {
      if (d.occupant === this.a.id) d.occupant = null;
      d.screen?.stop();
      if (d.chairSprite) d.chairSprite.visible = true;
    }
    this.seat = null;
    this.seated = false;
  }

  private releaseSpot() {
    if (this.spot && this.spot.taken === this.a.id) this.spot.taken = undefined;
    this.spot = null;
  }

  private leavePartner() {
    const p = this.partner;
    this.partner = null;
    if (p && p.partner === this) p.partner = null;
  }

  private *sequence(...cos: Co[]): Co {
    for (const c of cos) yield* c;
  }

  private *cleanup(): Co {
    this.a.stop();
    this.leavePartner();
    if (this.away) {
      // called back while out for a walk
      this.away = false;
      this.a.visible = true;
      this.a.hopT = 0.5;
    }
    this.releaseSpot();
    if (this.seat) yield* this.standUp();
    else if (this.a.lift > 0) yield* this.slideDown();
    this.a.lift = 0;
    this.a.zBias = 0;
  }

  /** get off a sofa or beanbag smoothly */
  private *slideDown(): Co {
    const l0 = this.a.lift;
    const z0 = this.a.zBias;
    const y0 = this.a.y;
    const y1 = Math.min(this.w.floor.walkBottom, y0 + 0.25 * this.w.floor.ppm(y0) * 0.7);
    this.standPose("front");
    let t = 0;
    while (t < 0.3) {
      t += yield;
      const e = Math.min(1, t / 0.3);
      this.a.lift = l0 * (1 - e);
      this.a.zBias = z0 * (1 - e);
      this.a.y = y0 + (y1 - y0) * e;
    }
  }

  // ---------------------------------------------------------------- primitives
  *wait(sec: number): Co {
    let t = 0;
    while (t < sec) t += yield;
  }

  /** stand still for a while, glancing at anything interesting nearby */
  private *idleWait(sec: number, face: Facing = "front"): Co {
    let t = 0;
    let next = rand(2.5, 5);
    while (t < sec) {
      const dt = yield;
      t += dt;
      next -= dt;
      if (next <= 0) {
        next = rand(3, 6);
        const fl = this.w.floor;
        // standing right on top of someone: step aside
        const crowded = this.w.brains().some((b) => b !== this && b.a.visible && !b.seated && b.a.lift === 0 && fl.metres(b.a.x, b.a.y, this.a.x, this.a.y) < 0.4);
        if (crowded && !this.a.walking && !this.seat && this.a.lift === 0) {
          const p = this.roomyPoint(1.5);
          if (p) yield* this.walk(p[0], p[1], face);
          continue;
        }
        const near = this.w.brains().find((b) => b !== this && (b.coName === "chat" || b.coName === "present" || b.a.poseName.startsWith("dance") || b.a.poseName.startsWith("face2_dance")) && fl.metres(b.a.x, b.a.y, this.a.x, this.a.y) < 3.5);
        if (near && !this.a.walking && !this.seat && this.a.lift === 0) {
          this.standPose(near.a.x > this.a.x ? "right" : "left");
          yield* this.wait(rand(1.2, 2));
          this.standPose(face);
        }
      }
    }
  }

  standPose(face: Facing, fade = true) {
    const a = this.a;
    const f2 = this.face2Active();
    if (face === "front") a.setPose(f2 && a.has("face2_stand_front") ? "face2_stand_front" : "stand_front", { mirror: false, fade });
    else if (face === "back") a.setPose("stand_back", { mirror: false, fade });
    else a.setPose("stand_side_left", { mirror: face === "right", fade });
    a.facing = face;
  }

  face2Active() {
    if (this.a.id !== "gpt") return false;
    const s = this.w.settings.face2;
    if (s === "always") return true;
    if (s === "off") return false;
    return this.time < this.face2Until;
  }

  private lastDance = "";

  private dancePose() {
    return this.face2Active() && this.a.has("face2_dance") ? "face2_dance" : "dance";
  }

  private hasOrLazy(pose: string): boolean {
    return this.a.has(pose) || !!this.a.sheet.hasLazyPose?.(pose);
  }

  private *playRandomDance(dur: number, opts?: { line?: string }): Co {
    const base = this.dancePose();
    const extras = this.face2Active()
      ? ["face2_dance_hop", "face2_dance_spin", "dance_hop", "dance_spin"]
      : ["dance_hop", "dance_spin"];
    const pool = [base, ...extras.filter((p) => this.hasOrLazy(p))];
    const dedup = [...new Set(pool)];
    const nonRepeat = dedup.length > 1 ? dedup.filter((p) => p !== this.lastDance) : dedup;
    let chosen = pick(nonRepeat);

    if (!this.a.has(chosen) && this.a.sheet.hasLazyPose?.(chosen) && this.a.sheet.loadPose) {
      let ready = false;
      void this.a.sheet.loadPose(chosen).then((ok) => {
        ready = ok;
      });
      let waited = 0;
      while (!ready && waited < 0.45) {
        waited += yield;
      }
      if (!ready || !this.a.has(chosen)) chosen = base;
    }

    this.lastDance = chosen;
    yield* this.pose(chosen, dur, opts);
  }

  private typePoseFor(basePose: string) {
    if (basePose === "type_front" && this.face2Active()) {
      if (this.a.has("face2_type_front")) return "face2_type_front";
      if (this.a.has("face2_sit_type_front")) return "face2_sit_type_front";
    }
    return this.a.has(basePose) ? basePose : "type_side";
  }

  private syncWalkPose() {
    if (this.a.id !== "gpt") return;
    const f2Walk = this.face2Active() && this.a.has("face2_walk_side");
    this.a.walkNames.side = f2Walk ? "face2_walk_side" : "walk_side";
  }

  /** someone else already stands (or is heading) right there */
  private crowdedAt(x: number, y: number): boolean {
    const fl = this.w.floor;
    return this.w.brains().some((b) => {
      if (b === this || b === this.partner || !b.a.visible) return false;
      if (fl.metres(x, y, b.a.x, b.a.y) < 0.45) return true;
      return !!b.dest && b.a.walking && fl.metres(x, y, b.dest[0], b.dest[1]) < 0.45;
    });
  }

  *walk(x: number, y: number, endFace: Facing | null = "front", abort?: () => boolean): Co<boolean> {
    // while just hanging out, don't walk onto a spot someone else is using (work and meetings always go)
    if (this.mode === "idle" && this.crowdedAt(x, y)) return false;
    const p = this.w.path(this.a.x, this.a.y, x, y);
    if (!p) return false;
    this.syncWalkPose();
    this.dest = p[p.length - 1];
    this.a.walkTo(p, null);
    while (this.a.walking) {
      if (abort?.()) {
        this.a.stop();
        this.standPose(this.a.facing);
        return false;
      }
      yield;
    }
    if (endFace) this.standPose(endFace);
    return true;
  }

  /** a short straight walk with no path finding (the last steps to a chair) */
  private *step(x: number, y: number): Co {
    this.a.walkTo(
      [
        [this.a.x, this.a.y],
        [x, y],
      ],
      null,
    );
    while (this.a.walking) yield;
  }

  *pose(name: string, sec: number, opts: { mirror?: boolean; line?: string } = {}): Co {
    const ok = this.a.setPose(name, { mirror: opts.mirror ?? false, loop: true });
    if (!ok) return;
    if (opts.line) this.say(opts.line, Math.min(sec, 3.5));
    yield* this.wait(sec);
  }

  say(text: string, sec = 3) {
    if (!this.w.settings.chatter && this.mode === "idle") return;
    this.a.say(text, sec);
  }

  /** pick a line she hasn't said lately */
  fresh(list: string[]): string {
    const ok = list.filter((l) => !this.recent.includes(l));
    const l = pick(ok.length ? ok : list);
    this.recent.push(l);
    if (this.recent.length > 6) this.recent.shift();
    return l;
  }

  idleLine() {
    return Math.random() < 0.8 ? idleLineFor(this.a.id) : actionLine("generic");
  }

  /** measured resting hand of a tall character's side typing drawing, if known */
  private sideHands(st: { pose: string }): [number, number] | null {
    if (st.pose !== "type_side" || this.c.wheelchair || !this.a.has("type_side")) return null;
    const skin = (this.a as Actor & { skin?: string }).skin;
    const id = this.a.id === "minimax" && skin === "classic" ? "minimax_classic" : this.a.id;
    return (this.isChibi() ? SIDE_TYPE_HANDS_CHIBI : SIDE_TYPE_HANDS_FULL)[id] ?? null;
  }

  seatLift(desk: Furniture) {
    const st = desk.seat!;
    if (this.c.wheelchair) return 0;
    const H = this.a.env.heightAt(st.y);
    const chibi = this.isChibi();
    const poseName = this.a.has(st.pose) ? st.pose : "type_side";
    const hands = this.sideHands(st);
    if (hands) {
      // rest the lower hand on the table top, whatever the drawing's seat says
      const s = (H / this.a.sheet.stand) * this.a.scaleMul * this.a.sizeOf(poseName);
      return Math.max(-0.02 * H, Math.min((chibi ? 0.26 : 0.13) * H, (st.keysPx ?? st.topPx) + 0.004 * H - hands[0] * s));
    }
    const pose = this.a.sheet.poses[poseName];
    const f = pose?.frames[0];
    if (!f) return 0;
    const s = (H / this.a.sheet.stand) * this.a.scaleMul * this.a.sizeOf(poseName);
    if (f.hand != null) {
      const byHands = st.topPx + 0.005 * H - f.hand * s;
      const bySeat = f.seat != null ? st.seatPx - f.seat * s : byHands;
      return Math.max(0, Math.min(bySeat + 0.09 * H, byHands));
    }
    const base = chibi ? 0.21 * H : 0.04 * H;
    if (f.seat == null) return base;
    const refSeat = (chibi ? 0.18 : 0.175) * H;
    return Math.max(0, Math.min(base + 0.05 * H, base + (refSeat - f.seat * s) * 0.5));
  }

  *sitAt(desk: Furniture, abort?: () => boolean): Co<boolean> {
    const st = desk.seat;
    if (!st) return false;
    desk.occupant = this.a.id;
    this.seat = desk;
    this.seated = false;
    const [ax, ay] = st.approach;
    const ok = yield* this.walk(ax, ay, null, abort);
    if (!ok || desk.occupant !== this.a.id) {
      if (desk.occupant === this.a.id) desk.occupant = null;
      this.seat = null;
      return false;
    }
    // walk the last steps beside the chair, then sit down into it
    const ppm = this.w.floor.ppm(st.y);
    const H = this.a.env.heightAt(st.y);
    const hands = this.sideHands(st);
    const dir = st.mirror ? -1 : 1;
    // slide along the chair so this drawing's fingertips land on the keyboard
    const targetX =
      this.c.wheelchair && st.pose === "type_side"
        ? st.x + dir * 0.05 * H
        : hands && st.handX != null
          ? st.handX - dir * hands[1] * (H / this.a.sheet.stand) * this.a.scaleMul * this.a.sizeOf("type_side")
          : st.x;
    const targetY = this.c.wheelchair ? st.y + (st.pose === "type_back" ? 0.04 * ppm : st.pose === "type_front" ? -0.025 * ppm : 0) : st.y;
    const dx = ax - targetX;
    const dy = ay - targetY;
    const len = Math.hypot(dx, dy) || 1;
    const near = Math.min(len, 0.14 * ppm);
    const px = targetX + (dx / len) * near;
    const py = targetY + (dy / len) * near;
    this.dest = [targetX, targetY];
    yield* this.step(px, py);
    const pose = this.typePoseFor(st.pose);
    this.a.setPose(pose, { mirror: st.mirror, fade: false });
    this.a.frameF = 0;
    this.a.hold = true;
    const lift = this.seatLift(desk);
    if (this.c.wheelchair && desk.chairSprite) desk.chairSprite.visible = false;
    let t = 0;
    const T = 0.14;
    while (t < T) {
      t += yield;
      const k = Math.min(1, t / T);
      const e = k * k * (3 - 2 * k);
      this.a.x = px + (targetX - px) * e;
      this.a.y = py + (targetY - py) * e;
      this.a.lift = lift * e;
      this.a.zBias = (st.z - targetY) * e;
    }
    this.a.x = targetX;
    this.a.y = targetY;
    this.a.lift = lift;
    this.a.zBias = st.z - targetY;
    this.a.snapDepth();
    this.a.hold = true; // still until typing starts
    this.seated = true;
    return true;
  }

  *standUp(): Co {
    const desk = this.seat;
    if (!desk || !desk.seat) {
      this.seat = null;
      this.seated = false;
      return;
    }
    this.seated = false;
    desk.screen?.stop();
    const st = desk.seat;
    const [ax, ay] = st.approach;
    const ppm = this.w.floor.ppm(st.y);
    const dx = ax - st.x;
    const dy = ay - st.y;
    const len = Math.hypot(dx, dy) || 1;
    const near = Math.min(len, 0.14 * ppm);
    const px = st.x + (dx / len) * near;
    const py = st.y + (dy / len) * near;
    // get up facing the way out: a clean cut to standing beside the chair (a cross-fade here
    // shows two pairs of legs, and sliding a standing figure looks like floating)
    const out: Facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "front" : "back";
    yield;
    this.a.x = px;
    this.a.y = py;
    this.a.lift = 0;
    this.a.zBias = 0;
    this.standPose(out, false);
    this.a.snapDepth();
    yield* this.wait(0.12);
    if (desk.chairSprite) desk.chairSprite.visible = true;
    if (desk.occupant === this.a.id) desk.occupant = null;
    this.seat = null;
    this.lastDesk = this.time;
    yield* this.step(ax, ay);
    this.standPose(out);
  }

  typing(on: boolean) {
    const a = this.a;
    if (!this.seat?.seat) return;
    const pose = this.typePoseFor(this.seat.seat.pose);
    if (on) {
      if (a.poseName !== pose) a.setPose(pose, { mirror: this.seat.seat.mirror });
      a.hold = false;
    } else {
      a.hold = true;
      a.frameF = 0; // pause on the calm first frame
    }
  }

  // ---------------------------------------------------------------- idle life
  private activityMul() {
    const s = this.w.settings.activity;
    return s === "calm" ? 1.7 : s === "lively" ? 0.55 : 1;
  }

  private *decide(): Co {
    // never wander off while still "seated"
    if (this.seat) yield* this.standUp();
    this.releaseSpot();
    if (this.a.lift > 0) yield* this.slideDown();
    this.a.lift = 0;
    this.a.zBias = 0;
    if (this.queue.length && this.mode === "idle") {
      yield* this.work(this.queue.shift()!);
      return;
    }
    // GPT-chan naturally slips into her blank-eyed face2 state pretty often!
    if (this.a.id === "gpt" && this.w.settings.face2 === "sometimes" && this.time >= this.face2Until && Math.random() < 0.35) {
      this.face2Until = this.time + rand(14, 26);
    }
    const w = this.w;
    const hour = new Date().getHours() + new Date().getMinutes() / 60;
    const teaTime = (hour >= 12 && hour < 13.5) || (hour >= 15 && hour < 16);
    const music = w.music && w.floor.metres(w.music.x, w.music.y + 40, this.a.x, this.a.y) < 5;
    const working = w.brains().some((b) => b.mode === "work" && b.seated && !b.peeker && b !== this);
    const opts: [number, () => Co][] = [
      [22, () => this.wander()],
      [8, () => this.fidget()],
      [12, () => this.chatWithFriend()],
      [7, () => this.characterSignature()],
      [4, () => this.groupHuddle()],
      [13, () => this.useFurniture()],
      [this.time - this.lastDesk > 30 ? 8 : 0, () => this.deskSession()],
      [4, () => this.waveAtViewer()],
      [music ? 22 : 5, () => this.special()],
      [teaTime ? 12 : 6, () => this.teaBreak()],
      [4, () => this.gazeWindow()],
      [working ? 8 : 0, () => this.peek()],
      [3, () => this.showAndTell()],
      [w.canStartMusic() ? 3 : 0, () => this.playMusic()],
      [this.c.wheelchair || this.freeSpots(["sleep", "relax"]).length ? (this.w.isNight() ? 14 : 5) : 0, () => this.takeNap()],
    ];
    if (w.cat) opts.push([5, () => this.petCat()]);
    const total = opts.reduce((s, o) => s + Math.max(0, o[0]), 0);
    let r = Math.random() * total;
    for (const [wt, fn] of opts) {
      if (wt <= 0) continue;
      r -= wt;
      if (r <= 0) {
        yield* fn();
        break;
      }
    }
    yield* this.idleWait(rand(2.5, 5.5) * this.activityMul(), this.a.facing);
  }

  /** a free floor point with some personal space, sometimes across the room */
  private roomyPoint(range = 4): [number, number] | null {
    const fl = this.w.floor;
    const others = this.w.brains().filter((b) => b !== this && b.a.visible);
    const space = this.isChibi() ? 0.5 : 0.7;
    let best: [number, number] | null = null;
    let bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      let tx: number;
      let ty: number;
      if (i % 3 === 0) {
        const r = this.w.nav.randomFree();
        if (!r) continue;
        [tx, ty] = r;
      } else {
        const ppm = fl.ppm(this.a.y);
        tx = this.a.x + rand(-range, range) * ppm;
        ty = this.a.y + rand(-range / 2, range / 2) * ppm * 0.7;
      }
      if (!fl.inside(tx, ty) || !this.w.nav.freeAt(tx, ty) || this.w.hiddenByUi(tx, ty)) continue;
      let near = Infinity;
      for (const o of others) {
        const [ox, oy] = o.dest ?? [o.a.x, o.a.y];
        near = Math.min(near, fl.metres(tx, ty, ox, oy), fl.metres(tx, ty, o.a.x, o.a.y));
      }
      if (near < space) continue;
      const score = Math.min(near, 2.5) + Math.random() * 0.8;
      if (score > bestScore) {
        bestScore = score;
        best = [tx, ty];
      }
    }
    return best;
  }

  private *wander(): Co {
    const p = this.roomyPoint();
    if (!p) return yield* this.fidget();
    const face = Math.random() < 0.7 ? "front" : pick(["left", "right", "back"] as Facing[]);
    const ok = yield* this.walk(p[0], p[1], face);
    if (!ok) return;
    yield* this.idleWait(rand(3.5, 8) * this.activityMul(), face);
    if (Math.random() < 0.35) yield* this.fidget();
  }

  private *fidget(): Co {
    const a = this.a;
    const choices: [string, number][] = [
      ["idle_look", 3],
      ["idle_stretch", 2.4],
      ["think", 3],
      ["stand_front", 2],
    ];
    if (a.has("idle_sip")) choices.push(["idle_sip", 3]);
    if (a.has("happy_jump")) choices.push(["happy_jump", 1.6]);
    if (a.has("sleepy") && this.w.isNight()) choices.push(["sleepy", 1.8]);
    // GPT-chan's second face, pretty often
    if (a.id === "gpt" && this.w.settings.face2 === "sometimes" && Math.random() < 0.38) {
      this.face2Until = this.time + rand(14, 24);
      yield* this.pose("face2_stand_front", 2.6, { line: actionLine("face2") });
      this.standPose("front");
      return;
    }
    const [name, sec] = pick(choices);
    let line = Math.random() < 0.3 ? this.idleLine() : undefined;
    if (name === "sleepy") line = actionLine("yawn"); // a quick yawn, never falling asleep
    if (name === "happy_jump") a.hopT = 0.5;
    if (name === "stand_front") {
      this.standPose("front");
      yield* this.idleWait(sec);
    } else yield* this.pose(name, name === "sleepy" ? 1.8 : sec * rand(0.9, 1.4), { line });
    this.standPose("front");
  }

  private *chatWithFriend(showAndTell = false): Co {
    const others = this.w.brains().filter((b) => b !== this && b.mode === "idle" && !b.partner && !b.seat && !b.spot && !b.away && b.a.lift === 0);
    if (!others.length) return yield* this.wander();
    const p = pick(others);
    this.partner = p;
    p.partner = this;
    const fl = this.w.floor;
    let mx = (this.a.x + p.a.x) / 2;
    let my = (this.a.y + p.a.y) / 2;
    const ppm = fl.ppm(my);
    const gap = (this.isChibi() ? 0.38 : 0.5) * ppm;
    const good = () => fl.inside(mx - gap, my) && fl.inside(mx + gap, my) && this.w.nav.freeAt(mx - gap, my) && this.w.nav.freeAt(mx + gap, my) && !this.w.hiddenByUi(mx - gap, my) && !this.w.hiddenByUi(mx + gap, my);
    for (let i = 0; i < 12 && !good(); i++) {
      const r = this.roomyPoint(3);
      if (r) [mx, my] = r;
    }
    if (!good()) {
      // nowhere to stand side by side: maybe later
      this.partner = null;
      p.partner = null;
      return yield* this.wander();
    }
    const meLeft = this.a.x <= p.a.x;
    const script: Script = showAndTell
      ? [
          ["A", `[present]${actionLine("showA")}`],
          ["B", `[cheer]${actionLine("showB")}`],
          ["A", actionLine("greetB")],
        ]
      : chooseScript(this.a.id, p.a.id, this.w.isNight(), this.w.weatherKind());
    const session: ChatSession = { arrived: 0, script, idx: 0, t: 0, ended: false, a: this.a.id, b: p.a.id };
    const mine: [number, number] = meLeft ? [mx - gap, my] : [mx + gap, my];
    const theirs: [number, number] = meLeft ? [mx + gap, my] : [mx - gap, my];
    p.setCo(p.sequence(p.cleanupKeepPartner(), p.chatRole(theirs, !meLeft, session, false)), "chat");
    this.coName = "chat";
    yield* this.chatRole(mine, meLeft, session, true);
  }

  private *cleanupKeepPartner(): Co {
    this.a.stop();
    if (this.seat) yield* this.standUp();
  }

  private *chatRole(at: [number, number], faceRight: boolean, s: ChatSession, leader: boolean): Co {
    const ok = yield* this.walk(at[0], at[1], faceRight ? "right" : "left");
    s.arrived++;
    let waited = 0;
    while (s.arrived < 2 && waited < 12 && ok && this.partner && !s.ended) waited += yield;
    if (!ok || !this.partner || s.arrived < 2 || s.ended) {
      s.ended = true;
      this.leavePartner();
      return;
    }
    const me = leader ? "A" : "B";
    const side: Facing = faceRight ? "right" : "left";
    let shown = -1;
    while (!s.ended) {
      const dt = yield;
      if (!this.partner || this.partner.partner !== this) {
        // the other one was called away: stop talking to nobody
        s.ended = true;
        break;
      }
      if (leader) {
        s.t += dt;
        if (s.t > 2.6) {
          s.t = 0;
          s.idx++;
          if (s.idx >= s.script.length) s.ended = true;
        }
      }
      if (s.idx !== shown && !s.ended) {
        shown = s.idx;
        const [who, raw] = s.script[s.idx];
        if (who === me) {
          const m = /^\[(\w+)\]/.exec(raw);
          const text = fillLine(raw.replace(/^\[\w+\]/, ""), s.a, s.b, (l) => this.fresh(l));
          if (m && this.a.has(m[1])) this.a.setPose(m[1], { mirror: false });
          else {
            this.standPose(side);
            this.a.hopT = 0.25;
          }
          if (this.w.settings.chatter) this.a.say(text, 2.4);
        } else this.standPose(side);
      }
    }
    this.standPose(side);
    if (leader && this.partner) {
      // a little wave before going
      yield* this.wait(0.5);
      this.a.setPose(Math.random() < 0.5 ? "wave" : "idle_look", { mirror: false });
      yield* this.wait(1.1);
    } else yield* this.wait(0.6);
    this.leavePartner();
    this.standPose("front");
  }

  private freeSpots(kinds: string[]): { f: Furniture; s: Spot }[] {
    const out: { f: Furniture; s: Spot }[] = [];
    for (const f of this.w.furniture) {
      for (const s of f.spots) {
        if (s.taken || !kinds.includes(s.kind)) continue;
        if (s.kind === "relax" && !this.a.has("sit_relax") && !this.a.has("read")) continue;
        if (s.off) continue;
        out.push({ f, s });
      }
    }
    return out;
  }

  private *useFurniture(): Co {
    const spots = this.freeSpots(["read", "whiteboard", "plant", "relax", "look"]);
    if (!spots.length) return yield* this.wander();
    yield* this.useSpot(pick(spots));
  }

  private claim(s: Spot) {
    s.taken = this.a.id;
    this.spot = s;
  }

  private *useSpot({ f, s }: { f: Furniture; s: Spot }, forcePose?: string): Co {
    this.claim(s);
    try {
      if (s.kind === "relax") {
        const fl = this.w.floor;
        const fy = f.data.y;
        const ppm = fl.ppm(fy);
        if (this.c.wheelchair) {
          const halfW = (f.bounds.x1 - f.bounds.x0) / 2;
          const trySide = (dir: number): [number, number] => fl.clamp(f.data.x + dir * (halfW + 0.3 * ppm), Math.min(fl.walkBottom, fy + 6));
          const pL = trySide(-1);
          const pR = trySide(1);
          const target = this.w.nav.freeAt(pL[0], pL[1]) ? pL : this.w.nav.freeAt(pR[0], pR[1]) ? pR : null;
          if (!target) return;
          const okW = yield* this.walk(target[0], target[1], "front");
          if (!okW) return;
          const relaxPoseW = forcePose ?? (this.a.has("read") && (Math.random() < 0.5 || !this.a.has("sit_relax")) ? "read" : "sit_relax");
          this.a.setPose(relaxPoseW, { mirror: false });
          if (relaxPoseW === "read" && Math.random() < 0.4) this.say(actionLine("book"), 2.5);
          yield* this.wait(rand(18, 36) * this.activityMul());
          this.standPose("front");
          return;
        }
        const footY = Math.min(fl.walkBottom, fy + 4);
        const ok = yield* this.walk(s.x, footY, "front");
        if (!ok) return;
        const relaxPose = forcePose ?? (this.a.has("read") && (Math.random() < 0.5 || !this.a.has("sit_relax")) ? "read" : "sit_relax");
        this.a.setPose(relaxPose, { mirror: false });
        if (relaxPose === "read" && Math.random() < 0.4) this.say(actionLine("book"), 2.5);
        const H = this.a.env.heightAt(this.a.y);
        const seatShare = this.w.settings.style === "chibi" ? 0.27 : 0.36;
        const maxLift = this.w.settings.style === "chibi" ? 0.18 * H : 0.08 * H;
        const seatPx = s.seatPx ?? 0.42 * ppm;
        const lift = Math.max(0, Math.min(maxLift, seatPx - seatShare * H));
        const zBias = Math.max(0, fy + 3 - this.a.y);
        let t = 0;
        while (t < 0.25) {
          t += yield;
          const e = Math.min(1, t / 0.25);
          this.a.lift = lift * e;
          this.a.zBias = zBias * e;
        }
        this.a.lift = lift;
        this.a.zBias = zBias;
        this.a.snapDepth();
        yield* this.wait(rand(18, 36) * this.activityMul());
        t = 0;
        while (t < 0.2) {
          t += yield;
          const e = 1 - Math.min(1, t / 0.2);
          this.a.lift = lift * e;
          this.a.zBias = zBias * e;
        }
        this.a.lift = 0;
        this.a.zBias = 0;
        this.standPose("front");
        return;
      }
      const ok = yield* this.walk(s.x, s.y, s.face);
      if (!ok) return;
      const a = this.a;
      switch (s.kind) {
        case "read": {
          // browse the shelf, then take a book to a free seat
          yield* this.wait(rand(5, 9) * this.activityMul());
          this.standPose("front");
          yield* this.pose("think", 2.4, { line: Math.random() < 0.4 ? actionLine("book") : undefined });
          const seats = this.freeSpots(["relax"]);
          if (seats.length && a.has("read")) {
            if (s.taken === this.a.id) s.taken = undefined;
            this.spot = null;
            yield* this.useSpot(pick(seats), "read");
            return;
          }
          break;
        }
        case "whiteboard":
          if (((f.data.rot % 4) + 4) % 4 === 0) this.w.emit("doodle", { f, color: this.a.color });
          if (a.has("whiteboard")) {
            yield* this.pose("whiteboard", rand(12, 22) * this.activityMul(), { mirror: false, line: Math.random() < 0.3 ? actionLine("board") : undefined });
          } else {
            yield* this.wait(rand(6, 11) * this.activityMul());
            this.standPose("front");
            yield* this.pose("present", 3.5, { line: Math.random() < 0.5 ? actionLine("board") : undefined });
          }
          break;
        case "plant":
          if (a.has("water")) yield* this.pose("water", rand(8, 14) * this.activityMul(), { mirror: s.face === "right", line: Math.random() < 0.3 ? actionLine("plant") : undefined });
          else yield* this.pose("idle_look", 5);
          break;
        case "look":
          // the fish tank
          yield* this.wait(rand(9, 16) * this.activityMul());
          this.standPose("front");
          if (Math.random() < 0.5) yield* this.pose("idle_look", 2.5, { line: actionLine("fish") });
          break;
        default:
          yield* this.wait(rand(7, 13) * this.activityMul());
      }
      this.standPose("front");
    } finally {
      if (s.taken === this.a.id) s.taken = undefined;
      if (this.spot === s) this.spot = null;
    }
  }

  private *teaBreak(): Co {
    const spots = this.freeSpots(["tea", "snack"]);
    if (!spots.length) return yield* this.fidget();
    const { f, s } = pick(spots);
    this.claim(s);
    try {
      const ok = yield* this.walk(s.x, s.y, s.face);
      if (!ok) return;
      yield* this.wait(1.2);
      this.standPose("front");
      this.a.statusIcon.text = s.kind === "snack" ? "🍪" : "☕";
      const sip = this.a.has("idle_sip");
      const T = rand(10, 18) * this.activityMul();
      let t = 0;
      let puff = 0;
      if (sip) this.a.setPose("idle_sip", { mirror: false });
      if (Math.random() < 0.5) this.say(actionLine("snack"), 2.6);
      while (t < T) {
        const dt = yield;
        t += dt;
        puff -= dt;
        if (puff <= 0) {
          puff = 0.45;
          if (this.a.poseName === "idle_sip") {
            const mugY = this.a.y - (this.a.y - this.a.headY()) * 0.48;
            this.w.fx.steam(this.a.x, mugY, 0.7);
          } else if (f.steamAt) {
            this.w.fx.steam(f.steamAt[0], f.steamAt[1], 0.65);
          }
        }
      }
      this.standPose("front");
    } finally {
      if (this.a.statusIcon.text === "☕" || this.a.statusIcon.text === "🍪") this.a.statusIcon.text = "";
      if (s.taken === this.a.id) s.taken = undefined;
      if (this.spot === s) this.spot = null;
    }
  }

  private *gazeWindow(): Co {
    const p = this.w.windowSpot();
    if (!p) return yield* this.wander();
    const ok = yield* this.walk(p[0], p[1], "back");
    if (!ok) return;
    yield* this.wait(rand(10, 18) * this.activityMul());
    const wk = this.w.weatherKind();
    const lines =
      wk === "snow"
        ? ["Snow! ❄", "It's snowing~"]
        : wk === "rain"
          ? ["Rainy day…", "Pitter patter ☔"]
          : wk === "petals"
            ? ["Blossoms! ✿"]
            : wk === "leaves"
              ? ["Autumn leaves~"]
              : this.w.isNight()
                ? ["The moon's pretty tonight~", "So many stars ✦"]
                : ["Nice weather!", "Blue sky~"];
    this.standPose("front");
    if (Math.random() < 0.6) this.say(actionLine("window"), 2.6);
    yield* this.wait(1.5);
  }

  /** look over the shoulder of someone who is working */
  private *peek(): Co {
    const target = this.w.brains().find((b) => b !== this && b.mode === "work" && b.seated && !b.peeker && b.seat?.seat);
    if (!target || !target.seat?.seat) return yield* this.fidget();
    target.peeker = this;
    try {
      const st = target.seat.seat;
      const ppm = this.w.floor.ppm(st.y);
      const [ax, ay] = st.approach;
      const dx = ax - st.x;
      const dir = dx >= 0 ? 1 : -1;
      const tx = st.x + dir * Math.max(Math.abs(dx), 0.55 * ppm);
      const ok = yield* this.walk(tx, ay + 0.15 * ppm * 0.7, tx > st.x ? "left" : "right");
      if (!ok || !target.seated) return;
      yield* this.pose("think", rand(2.5, 4), { line: actionLine("peek") });
      if (target.seated && Math.random() < 0.6) target.a.say(workLineFor(target.a.id), 2);
      this.standPose("front");
    } finally {
      if (target.peeker === this) target.peeker = null;
    }
  }

  private *showAndTell(): Co {
    if (!this.a.has("present")) return yield* this.fidget();
    yield* this.chatWithFriend(true);
  }

  private *playMusic(): Co {
    const rec = this.freeSpots(["music"]);
    if (!rec.length) return yield* this.fidget();
    const { f, s } = pick(rec);
    this.claim(s);
    try {
      const ok = yield* this.walk(s.x, s.y, "back");
      if (!ok || !f.musicAt) return;
      yield* this.wait(1.5);
      if (!this.w.canStartMusic()) return;
      this.w.startMusic(f.musicAt[0], f.musicAt[1]);
      this.standPose("front");
      this.say(actionLine("music"), 2.6);
      yield* this.wait(0.8);
      if (this.a.has("dance")) yield* this.playRandomDance(rand(9, 15) * this.activityMul());
      this.standPose("front");
    } finally {
      if (s.taken === this.a.id) s.taken = undefined;
      if (this.spot === s) this.spot = null;
    }
  }

  private *deskSession(): Co {
    const desk = this.w.freeDesk(this.a.id, [this.a.x, this.a.y]);
    if (!desk) return yield* this.fidget();
    const ok = yield* this.sitAt(desk);
    if (!ok) return;
    const T = rand(18, 36) * this.activityMul();
    let t = 0;
    desk.screen?.start("browse");
    this.typing(true);
    let pause = rand(3, 6);
    while (t < T) {
      const dt = yield;
      t += dt;
      pause -= dt;
      if (pause <= 0) {
        // little thinking pauses between bursts of typing
        this.typing(false);
        yield* this.wait(rand(0.8, 2));
        this.typing(true);
        pause = rand(3, 7);
      }
      if (Math.random() < dt * 3) this.w.typingClick();
    }
    this.typing(false);
    yield* this.wait(0.5);
    yield* this.standUp();
  }

  /** Right-click 0-token nap trigger. */
  sleepNow() {
    if (this.mode !== "idle" || this.away) return;
    this.interrupt(this.takeNap(true), "nap");
  }

  /** Lie down along a free bed (ERNIE parks her wheelchair beside it first), then get up again. False if no bed can be reached. */
  private *napInBed(force: boolean): Co<boolean> {
    const beds = this.freeSpots(["sleep"])
      // the lying drawings are side views: they only fit a bed turned sideways (seen along its length)
      .filter(({ f }) => f.type.startsWith("bed") && (f.data.rot === 1 || f.data.rot === 3))
      .sort(() => Math.random() - 0.5);
    const fl = this.w.floor;
    for (const { f, s } of beds) {
      if (s.taken) continue;
      const rot = f.data.rot;
      const side = rot === 1 || rot === 3;
      const fy = f.data.y;
      const ppm = fl.ppm(fy);
      const b = f.bounds;
      const midY = Math.min(fl.walkBottom, fy + 6);
      // park at either end of the bed (side view) or beside it (front/back view), close enough to slide across
      const ends: [number, number, boolean][] = [];
      for (const yy of [midY, Math.min(fl.walkBottom, fy + 0.3 * ppm * 0.7)])
        for (const d of [0.32, 0.5, 0.7]) {
          ends.push([...fl.clamp(b.x0 - d * ppm, yy), true] as [number, number, boolean]);
          ends.push([...fl.clamp(b.x1 + d * ppm, yy), false] as [number, number, boolean]);
        }
      if (!side) ends.sort(() => Math.random() - 0.5);
      const reach = ends.find(([px, py]) => this.w.nav.freeAt(px, py) && !!this.w.path(this.a.x, this.a.y, px, py));
      if (!reach) continue;
      const [px, py, leftOfBed] = reach;
      this.claim(s);
      try {
        const ok = yield* this.walk(px, py, leftOfBed ? "right" : "left");
        if (!ok || s.taken !== this.a.id) continue;
        // the empty chair stays where she parked it, seen from the side and facing the bed
        if (this.c.wheelchair) this.a.showProp("chair_empty_side", px, py, leftOfBed);
        const H = this.a.env.heightAt(fy);
        const seatPx = s.seatPx ?? 0;
        // lie on top of the mattress: her lowest point rests on its top front edge (seat height), sunk in just a little
        const backPx = (side ? 0.12 : 0.3) * ppm * 0.7;
        const lift = Math.max(0, Math.min(0.45 * H, seatPx - backPx - 0.015 * H));
        // head toward the pillow end: lying drawings have the head on the left
        const headLeft = rot === 3 ? false : rot === 1 ? true : leftOfBed;
        const tx = f.data.x + (side ? 0 : (headLeft ? 1 : -1) * 0.04 * ppm);
        const ty = fy - backPx;
        const zBias = Math.max(0, fy + 6 - ty);
        this.a.setPose("sleep_lie", { mirror: !headLeft });
        // a bed seen from its foot or head end is narrower than she is long: fit her across the mattress
        const lieW = (this.a.currentFrame?.w ?? 0) * (this.a.env.heightAt(ty) / this.a.sheet.stand) * this.a.scaleMul * this.a.sizeOf("sleep_lie");
        const bedW = b.x1 - b.x0;
        if (!side && lieW > 0) this.a.poseScale = { ...this.a.poseScale, sleep_lie: Math.min(1, (bedW * 0.98) / lieW) };
        const sx0 = this.a.x;
        const sy0 = this.a.y;
        let t = 0;
        while (t < 0.45) {
          t += yield;
          const e = Math.min(1, t / 0.45);
          const k = e * e * (3 - 2 * e);
          this.a.x = sx0 + (tx - sx0) * k;
          this.a.y = sy0 + (ty - sy0) * k;
          this.a.lift = lift * k;
          this.a.zBias = zBias * k;
          if (this.a.prop) this.a.prop.alpha = e;
        }
        this.a.x = tx;
        this.a.y = ty;
        this.a.lift = lift;
        this.a.zBias = zBias;
        if (this.a.prop) this.a.prop.alpha = 1;
        this.a.snapDepth();
        this.say("Zzz…", 2.2);
        const dur = (force ? rand(24, 42) : rand(18, 34)) * this.activityMul();
        let el = 0;
        let zt = 0.6;
        while (el < dur) {
          const dt = yield;
          el += dt;
          zt -= dt;
          if (zt <= 0) {
            zt = rand(1.1, 1.8);
            this.w.fx.zzz(this.a.x + (headLeft ? -0.25 : 0.25) * H, this.a.y - this.a.lift - 0.2 * H);
          }
        }
        // back into the chair
        this.standPose(leftOfBed ? "right" : "left");
        t = 0;
        while (t < 0.4) {
          t += yield;
          const e = Math.min(1, t / 0.4);
          const k = e * e * (3 - 2 * e);
          this.a.x = tx + (px - tx) * k;
          this.a.y = ty + (py - ty) * k;
          this.a.lift = lift * (1 - k);
          this.a.zBias = zBias * (1 - k);
          if (this.a.prop) this.a.prop.alpha = 1 - e;
        }
        this.a.x = px;
        this.a.y = py;
        this.a.lift = 0;
        this.a.zBias = 0;
        this.a.hideProp();
        this.a.snapDepth();
        this.standPose("front");
        return true;
      } finally {
        this.a.hideProp();
        if (this.a.poseScale.sleep_lie !== undefined) {
          const { sleep_lie: _, ...rest } = this.a.poseScale;
          this.a.poseScale = rest;
        }
        if (s.taken === this.a.id) s.taken = undefined;
        if (this.spot === s) this.spot = null;
      }
    }
    return false;
  }

  /** Nap on a bed, nap mat or sofa/beanbag with floating Zzz; never on the floor. */
  private *takeNap(force = false): Co {
    const sleepPose = this.a.has("sleep") ? "sleep" : this.a.has("sleepy") ? "sleepy" : null;
    if (!sleepPose) return yield* this.fidget();
    // ERNIE rolls up to a free bed, parks her wheelchair beside it and lies down; with no bed she dozes in her chair
    if (this.c.wheelchair) {
      if (this.a.has("sleep_lie") && (yield* this.napInBed(force))) return;
      this.a.setPose(sleepPose, { mirror: false });
      this.say("Zzz…", 2.2);
      const dur = (force ? rand(20, 36) : rand(15, 28)) * this.activityMul();
      let el = 0;
      let zt = 0.6;
      while (el < dur) {
        const dt = yield;
        el += dt;
        zt -= dt;
        if (zt <= 0) {
          zt = rand(1.1, 1.8);
          this.w.fx.zzz(this.a.x + 12, this.a.headY() - 4);
        }
      }
      this.standPose("front");
      return;
    }
    // a character with a lying-down drawing lies along a bed; the curled-up nap is for sofas (and beds otherwise)
    if (this.a.has("sleep_lie") && (yield* this.napInBed(force))) return;
    // with a lying drawing, never curl up on a bed: if no bed could be reached, only sofas are left
    const beds = this.a.has("sleep_lie") ? [] : this.freeSpots(["sleep"]);
    const sofas = this.freeSpots(["relax"]);
    // beds first, then sofas; a piece blocked in by other furniture is reached from its ends, or skipped
    const order = [...beds.sort(() => Math.random() - 0.5), ...sofas.sort(() => Math.random() - 0.5)];
    for (const choice of order) {
      const { f, s } = choice;
      if (s.taken) continue;
      const fl = this.w.floor;
      const fy = f.data.y;
      const ppm = fl.ppm(fy);
      const footY = Math.min(fl.walkBottom, fy + 8);
      const tries: [number, number][] = [
        [s.x, footY],
        fl.clamp(f.bounds.x0 - 0.3 * ppm, Math.min(fl.walkBottom, fy + 6)),
        fl.clamp(f.bounds.x1 + 0.3 * ppm, Math.min(fl.walkBottom, fy + 6)),
      ];
      // when other furniture hems it in, stand at the nearest reachable point next to it (within about a metre)
      for (let r = 0.35; r <= 1.2; r += 0.2)
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          tries.push(fl.clamp(s.x + Math.cos(ang) * r * ppm, fy + 6 + Math.abs(Math.sin(ang)) * r * ppm * 0.7));
        }
      const reach = tries.find(([px, py]) => this.w.nav.freeAt(px, py) && !!this.w.path(this.a.x, this.a.y, px, py));
      if (!reach) continue;
      this.claim(s);
      try {
        const ok = yield* this.walk(reach[0], reach[1], "front");
        if (!ok) continue;
        this.a.setPose(sleepPose, { mirror: s.face === "left" });
        const H = this.a.env.heightAt(this.a.y);
        const seatPx = s.seatPx ?? 0;
        const sx0 = this.a.x;
        const sy0 = this.a.y;
        const tx = f.type.startsWith("bed") || f.type === "mat" ? f.data.x : s.x;
        const ty = f.type.startsWith("bed") || f.type === "mat" ? fy : Math.min(sy0, footY);
        const lift = this.c.wheelchair
          ? 0
          : f.type === "mat"
            ? Math.max(0, Math.min(0.10 * H, seatPx * 0.14))
            : f.type.startsWith("bed")
              ? Math.max(0, Math.min(0.20 * H, seatPx * 0.34))
              : Math.max(0, Math.min(0.24 * H, seatPx * 0.55));
        const zBias = Math.max(0, fy + 6 - ty);
        let t = 0;
        while (t < 0.28) {
          t += yield;
          const e = Math.min(1, t / 0.28);
          this.a.x = sx0 + (tx - sx0) * e;
          this.a.y = sy0 + (ty - sy0) * e;
          this.a.lift = lift * e;
          this.a.zBias = zBias * e;
        }
        this.a.x = tx;
        this.a.y = ty;
        this.a.lift = lift;
        this.a.zBias = zBias;
        this.a.snapDepth();
        this.say("Zzz…", 2.2);
        const dur = (force ? rand(24, 42) : rand(18, 34)) * this.activityMul();
        let el = 0;
        let zt = 0.6;
        while (el < dur) {
          const dt = yield;
          el += dt;
          zt -= dt;
          if (zt <= 0) {
            zt = rand(1.1, 1.8);
            this.w.fx.zzz(this.a.x + 12, this.a.headY() - 4);
          }
        }
        t = 0;
        while (t < 0.24) {
          t += yield;
          const e = Math.min(1, t / 0.24);
          this.a.x = tx + (sx0 - tx) * e;
          this.a.y = ty + (sy0 - ty) * e;
          this.a.lift = lift * (1 - e);
          this.a.zBias = zBias * (1 - e);
        }
        this.a.x = sx0;
        this.a.y = sy0;
        this.a.lift = 0;
        this.a.zBias = 0;
        this.standPose("front");
      } finally {
        if (s.taken === this.a.id) s.taken = undefined;
        if (this.spot === s) this.spot = null;
      }
      return;
    }
    // Nobody sleeps on the floor: with no free bed or sofa, just a yawn (or a line when asked to nap)
    if (force) this.say("No free bed or sofa…", 2.2);
    if (this.a.has("sleepy")) yield* this.pose("sleepy", 1.8, { line: force ? undefined : actionLine("yawn") });
    this.standPose("front");
  }

  private *waveAtViewer(): Co {
    for (let i = 0; i < 6; i++) {
      const tx = rand(200, 1336);
      const ty = rand(870, 960);
      if (!this.w.nav.freeAt(tx, ty)) continue;
      yield* this.walk(tx, ty, "front");
      const f2 = this.face2Active() && this.a.has("face2_wave");
      yield* this.pose(f2 ? "face2_wave" : "wave", 2.4, { line: actionLine("wave") });
      this.standPose("front");
      return;
    }
  }

  private *special(): Co {
    const a = this.a;
    const m = this.w.music;
    if (m && a.has("dance") && this.w.floor.metres(m.x, m.y + 40, a.x, a.y) < 5) {
      // dance near the record player while the music plays
      const p = this.roomyPoint(2);
      if (p && this.w.floor.metres(p[0], p[1], m.x, m.y + 40) < 4.5) yield* this.walk(p[0], p[1], "front");
      yield* this.playRandomDance(rand(5, 9), { line: Math.random() < 0.4 ? actionLine("dance") : undefined });
      this.standPose("front");
      return;
    }
    const opts = ["dance", "cheer"].filter((p) => a.has(p));
    if (!opts.length) return yield* this.fidget();
    const p = pick(opts);
    if (p === "dance") yield* this.playRandomDance(rand(4, 7), { line: actionLine("dance") });
    else yield* this.pose(p, 2.5, { line: cheerLine(this.a.id) });
    this.standPose("front");
  }

  private *petCat(): Co {
    const cat = this.w.cat;
    if (!cat || cat.busyWith || cat.napping) return yield* this.fidget();
    cat.busyWith = this.a.id;
    try {
      const ppm = this.w.floor.ppm(cat.a.y);
      const side = this.a.x < cat.a.x ? -1 : 1;
      const ok = yield* this.walk(cat.a.x + side * 0.45 * ppm, cat.a.y + 2, side < 0 ? "right" : "left");
      if (!ok) return;
      cat.react(this.a.x);
      if (this.a.has("pet_cat")) this.a.setPose("pet_cat", { mirror: side > 0 });
      else this.standPose(side < 0 ? "right" : "left");
      this.a.emote("❤", 1.8);
      this.w.fx.hearts(cat.a.x, cat.a.headY() - 10, 3);
      this.say(actionLine("cat"), 2.5);
      yield* this.wait(2.6);
      this.standPose("front");
    } finally {
      if (cat.busyWith === this.a.id) cat.busyWith = null;
    }
  }

  // ---------------------------------------------------------------- reactions the room asks for
  /** cheer for someone presenting a finished task */
  applaud(p: Brain) {
    if (this.mode !== "idle" || this.seat || this.spot || this.partner || this.away || this.a.lift > 0) return false;
    this.interrupt(this.applaudCo(p), "applaud");
    return true;
  }

  private *applaudCo(p: Brain): Co {
    this.standPose(p.a.x > this.a.x ? "right" : "left");
    yield* this.wait(rand(0.2, 0.7));
    const jump = this.a.has("happy_jump") && this.isChibi();
    if (jump) this.a.hopT = 0.5;
    const pose = jump ? "happy_jump" : this.a.has("cheer") ? "cheer" : "wave";
    yield* this.pose(pose, 1.8, { line: Math.random() < 0.7 ? cheerLine(this.a.id) : undefined });
    this.standPose("front");
    yield* this.wait(rand(1, 2));
  }

  /** Wiki-grounded personality signature moment (emote + pose + localized line). */
  private *characterSignature(): Co {
    const sig = signatureFor(this.a.id);
    this.a.emote(sig.emote, 2.6);
    if (sig.pose === "happy_jump") this.a.hopT = 0.5;
    const pose = this.a.has(sig.pose) ? sig.pose : "stand_front";
    if (pose === "stand_front") {
      this.standPose("front");
      this.say(sig.line, 3.2);
      yield* this.wait(2.8);
    } else {
      yield* this.pose(pose, 3.0, { line: sig.line });
    }
    this.standPose("front");
  }

  /** Invite 1-2 nearby idle friends to gather for a quick cheer/dance/brainstorm. */
  private *groupHuddle(): Co {
    const fl = this.w.floor;
    const friends = this.w
      .brains()
      .filter((b) => b !== this && b.mode === "idle" && !b.partner && !b.seat && !b.spot && !b.away && b.a.lift === 0 && fl.metres(b.a.x, b.a.y, this.a.x, this.a.y) < 4.5)
      .slice(0, 2);
    if (!friends.length) return yield* this.characterSignature();
    this.standPose("front");
    this.a.emote("✦", 2.2);
    this.say(actionLine("huddleA"), 2.6);
    for (const f of friends) {
      f.a.emote("♪", 2.2);
      if (f.w.settings.chatter) f.a.say(actionLine("huddleB"), 2.2);
      if (f.a.has("cheer")) f.a.setPose("cheer", { mirror: false });
      else if (f.a.has("wave")) f.a.setPose("wave", { mirror: false });
      f.a.hopT = 0.35;
    }
    if (this.a.has("dance")) yield* this.playRandomDance(2.6);
    else if (this.a.has("cheer")) yield* this.pose("cheer", 2.2);
    else yield* this.wait(2.0);
    this.standPose("front");
  }

  lightLamp(lamp: Furniture) {
    if (this.mode !== "idle" || this.away) return false;
    this.interrupt(this.lampCo(lamp), "lamp");
    return true;
  }

  private *lampCo(lamp: Furniture): Co {
    try {
      const ppm = this.w.floor.ppm(lamp.data.y);
      const ok = yield* this.walk(lamp.data.x - 0.45 * ppm, lamp.data.y + 4, "right");
      if (ok) yield* this.wait(0.8);
      this.w.lampLit = true;
      this.say(actionLine("lamp"), 2.2);
      yield* this.wait(1);
      this.standPose("front");
    } finally {
      this.w.lampLit = true;
    }
  }

  goodMorning() {
    if (this.mode !== "idle" || this.away) return false;
    this.interrupt(this.morningCo(), "morning");
    return true;
  }

  private *morningCo(): Co {
    this.standPose("front");
    yield* this.pose(this.a.has("idle_stretch") ? "idle_stretch" : "wave", 2.4, { line: actionLine("morning") });
    this.standPose("front");
  }

  // ---------------------------------------------------------------- player commands
  private taps: number[] = [];
  greet() {
    const now = this.time;
    this.taps = this.taps.filter((t) => now - t < 2).concat(now);
    if (this.taps.length >= 3) {
      this.taps = [];
      this.a.emote("💢", 1.6);
      this.a.say(actionLine("tickle"), 2);
      return;
    }
    if (this.mode !== "idle" || this.away) {
      this.a.say(this.task ? workLineFor(this.a.id) : actionLine("busy"), 2);
      return;
    }
    this.interrupt(this.greetCo(), "greet");
  }

  private *greetCo(): Co {
    this.standPose("front");
    const f2 = this.face2Active() && this.a.has("face2_wave");
    this.a.setPose(f2 ? "face2_wave" : "wave", { mirror: false });
    this.a.say(actionLine("tapHi", { name: this.a.tag.text }), 2.6);
    yield* this.wait(2.4);
    this.standPose("front");
    yield* this.idleWait(rand(2, 4));
  }

  /** wave at the player with a line (welcome back, and so on) */
  waveHello(line: string) {
    if (this.mode !== "idle" || this.away) return;
    this.interrupt(this.waveCo(line), "greet");
  }

  /** Zero-token reward reaction (pat, snack, or gift). Never calls AI or interrupts active work. */
  reward(kind: "pat" | "food" | "gift", icon: string) {
    const emote = kind === "pat" ? "❤" : icon;
    this.a.emote(emote, 2.8);
    this.a.hopT = 0.5;
    const head = this.a.headY();
    this.w.fx.hearts(this.a.x, head - 8, kind === "gift" ? 6 : kind === "food" ? 5 : 4);
    if (kind === "gift") this.w.fx.confetti(this.a.x, head + 6, this.a.color, 34);
    this.a.say(rewardLine(kind, this.a.id, icon), 3.2);
    if (this.mode === "idle" && !this.away && !this.seat && this.a.lift === 0) {
      this.interrupt(this.rewardCo(kind, icon), "reward");
    }
  }

  private *rewardCo(kind: "pat" | "food" | "gift", icon: string): Co {
    const GIFT_POSES: Record<string, string> = {
      "💐": "gift_flowers",
      "🧸": "gift_plushie",
      "⭐": "gift_star",
      "🎀": "gift_ribbon",
      "🎵": "gift_music_box",
    };
    this.standPose("front");
    const specificGift = kind === "gift" ? GIFT_POSES[icon] : undefined;
    const fallbackGift = this.a.has("gift")
      ? "gift"
      : this.a.has("cheer")
        ? "cheer"
        : this.a.has("happy_jump")
          ? "happy_jump"
          : "wave";
    let pose =
      kind === "pat"
        ? this.a.has("petted")
          ? "petted"
          : this.a.has("happy_jump")
            ? "happy_jump"
            : this.a.has("cheer")
              ? "cheer"
              : "wave"
        : kind === "food"
          ? this.a.has("eat")
            ? "eat"
            : this.a.has("idle_sip")
              ? "idle_sip"
              : this.a.has("cheer")
                ? "cheer"
                : "wave"
          : specificGift && this.a.has(specificGift)
            ? specificGift
            : fallbackGift;

    // If a per-gift animation is declared as lazy-loaded, fetch its WebP on demand (0 KB initial load)
    if (specificGift && !this.a.has(specificGift) && this.a.sheet.hasLazyPose?.(specificGift) && this.a.sheet.loadPose) {
      let ready = false;
      void this.a.sheet.loadPose(specificGift).then((ok) => {
        ready = ok;
      });
      // Wait briefly (up to 0.45s) so fast local/CDN fetches start directly on the specific gift pose
      let waited = 0;
      while (!ready && waited < 0.45) {
        waited += yield;
      }
      if (ready && this.a.has(specificGift)) pose = specificGift;
    }

    this.a.setPose(pose, { mirror: false });
    yield* this.wait(3.2);
    this.standPose("front");
    yield* this.idleWait(rand(1.5, 3));
  }

  private *waveCo(line: string): Co {
    yield* this.wait(0.4);
    this.standPose("front");
    this.a.setPose("wave", { mirror: false });
    this.a.hopT = 0.5;
    this.a.say(line, 3.6);
    yield* this.wait(2.6);
    this.standPose("front");
    yield* this.idleWait(rand(2, 4));
  }

  moveTo(x: number, y: number) {
    if (this.mode !== "idle") return false;
    this.interrupt(this.moveCo(x, y), "move");
    return true;
  }

  private *moveCo(x: number, y: number): Co {
    yield* this.walk(x, y, "front");
    yield* this.idleWait(rand(3, 6));
  }

  // ---------------------------------------------------------------- real work
  assign(task: Task) {
    if (task.cancelled) return;
    if (this.mode === "idle" || (this.mode === "meeting" && !task.meeting)) {
      // a task pulls her out of a meeting too
      this.mode = "work";
      this.interrupt(this.work(task), "work");
    } else this.queue.push(task);
  }

  /** wait, but stop early once `until` is true */
  private *waitUntil(sec: number, until: () => boolean): Co {
    let t = 0;
    while (t < sec && !until()) t += yield;
  }

  /** a free place at the front of the room, not on top of someone else */
  private frontSpot(): [number, number] {
    const fl = this.w.floor;
    let tx = Math.min(fl.xMax(900) - 60, Math.max(fl.xMin(900) + 60, this.a.x));
    let ty = 880 + rand(-25, 40);
    const ppm = fl.ppm(ty);
    for (let k = 0; k < 8; k++) {
      const clash = this.w.brains().some((b) => {
        if (b === this) return false;
        const [bx, by] = b.dest ?? [b.a.x, b.a.y];
        return fl.metres(tx, ty, bx, by) < 0.8;
      });
      if (!clash && this.w.nav.freeAt(tx, ty)) break;
      tx = Math.min(fl.xMax(900) - 60, Math.max(fl.xMin(900) + 60, tx + (k % 2 ? 1 : -1) * (k + 1) * 0.7 * ppm));
    }
    if (!this.w.nav.freeAt(tx, ty)) ty = this.w.nav.randomFree()?.[1] ?? ty;
    return [tx, ty];
  }

  /** Her agent needs approval or an answer: she leaves the desk, comes to the front and waves until it is settled. */
  private *askPlayer(task: Task): Co {
    const settled = () => !task.asking;
    this.typing(false);
    // approvals given right away don't make her get up
    yield* this.waitUntil(1.2, settled);
    if (settled()) return;
    if (this.seat) yield* this.standUp();
    this.coName = "ask";
    yield* this.walk(...this.frontSpot(), "front", settled);
    while (!settled()) {
      this.a.setPose("wave", { mirror: false });
      this.a.hopT = 0.5;
      yield* this.waitUntil(2.4, settled);
      this.standPose("front");
      yield* this.waitUntil(2.2, settled);
      if (!settled()) this.a.setPose("talk", { mirror: false });
      yield* this.waitUntil(2, settled);
    }
    this.standPose("front");
    this.coName = "work";
  }

  /**
   * A build or test broke: a rain cloud and a red screen, then back to it. Where her back or the
   * PC would hide her face, she gets up and turns to the player.
   */
  private *slump(line: string, until: () => boolean): Co {
    const screen = this.seat?.screen;
    this.typing(false);
    if (this.seat?.seat && this.seat.seat.pose !== "type_side") {
      yield* this.standUp();
      screen?.start("fail");
      // someone in front of her: step out to where she can be seen
      const { x, y } = this.a;
      const ppm = this.w.floor.ppm(y);
      const hidden = this.w.brains().some((b) => b !== this && b.a.visible && Math.abs(b.a.x - x) < 0.5 * ppm && b.a.y > y && b.a.y - y < 1.5 * ppm);
      if (hidden) yield* this.walk(...this.frontSpot(), "front", until);
      this.a.setPose("think", { mirror: false });
    } else screen?.start("fail");
    this.a.gloomy = true;
    this.a.say(line, 3.8);
    try {
      yield* this.waitUntil(4.6, until);
    } finally {
      this.a.gloomy = false;
      if (this.seat) screen?.start("code");
      else screen?.stop();
    }
  }

  private *work(task: Task): Co {
    this.mode = "work";
    this.task = task;
    if (task.cancelled) {
      this.task = null;
      this.mode = "idle";
      return;
    }
    this.a.statusIcon.text = "";
    this.say(workLineFor(this.a.id), 2);
    if (task.state === "queued") void task.start();
    let seated = !!this.seat && this.seated;
    const over = () => task.cancelled || task.state === "error";
    const sitDown = function* (this: Brain): Co {
      const desk = this.seat ?? this.w.freeDesk(this.a.id, [this.a.x, this.a.y]);
      if (desk && !seated) seated = yield* this.sitAt(desk, () => over() || !!task.asking);
      this.seat?.screen?.start("code");
      if (seated) this.typing(true);
      else this.a.setPose("think", { mirror: false });
    }.bind(this);
    if (!task.asking) yield* sitDown();
    let t = 0;
    let quiet = 0;
    let lineT = rand(6, 10);
    let f2Shown = false;
    let idea = false;
    while (task.state === "running" || task.state === "queued" || t < 1.2) {
      const dt = yield;
      t += dt;
      if (task.asking) {
        yield* this.askPlayer(task);
        seated = seated && !!this.seat;
        if (task.state === "running") yield* sitDown();
        continue;
      }
      if (task.flop) {
        const line = task.flop;
        task.flop = null;
        yield* this.slump(line, () => over() || !!task.asking);
        seated = seated && !!this.seat;
        if (!task.asking && !over()) yield* sitDown();
        continue;
      }
      const screen = this.seat?.screen;
      if (task.newChars > 0) {
        if (!idea) {
          idea = true;
          this.a.emote("💡", 1.4);
        }
        screen?.feed(task.newChars);
        task.newChars = 0;
        quiet = 0;
        this.w.typingClick();
        if (seated) this.typing(true);
      } else {
        quiet += dt;
        // still thinking: keep typing slowly so the screen never freezes
        screen?.feed(dt * 6);
        if (quiet > 1.2 && seated && Math.random() < dt * 0.4) this.typing(this.a.hold);
        if (Math.random() < dt * 2) this.w.typingClick();
      }
      if (over()) break;
      lineT -= dt;
      if (lineT <= 0 && task.state === "running") {
        this.a.say(workLineFor(this.a.id), 1.8);
        lineT = rand(9, 15);
      }
      // GPT-chan sometimes zones out on long waits
      if (!f2Shown && this.a.id === "gpt" && this.w.settings.face2 !== "off" && t > 20 && seated && this.seat?.seat?.pose === "type_front" && (this.a.has("face2_type_front") || this.a.has("face2_sit_type_front"))) {
        f2Shown = true;
        this.a.setPose(this.a.has("face2_type_front") ? "face2_type_front" : "face2_sit_type_front", { mirror: false });
        this.a.say("…", 1.5);
        yield* this.wait(2.4);
        this.typing(true);
      }
    }
    this.seat?.screen?.feed(40);
    yield* this.wait(0.4);
    this.typing(false);
    this.a.statusIcon.text = "";
    if (this.seat) yield* this.standUp();
    if (task.cancelled) {
      this.say(actionLine("stopped"), 2);
      this.standPose("front");
      this.w.emit("taskShown", task);
    } else if (task.state === "error") {
      this.a.emote("💦", 1.8);
      if (task.error === "NO_KEY") {
        this.say(actionLine("needKey"), 3);
        yield* this.pose("think", 2.5);
      } else if (this.a.id === "gpt" && this.w.settings.face2 !== "off") {
        this.face2Until = this.time + 3;
        yield* this.pose("face2_stand_front", 2.8, { line: actionLine("err") });
      } else {
        this.a.gloomy = true;
        yield* this.pose("think", 2.8, { line: actionLine("err") });
        this.a.gloomy = false;
      }
      this.w.emit("taskShown", task);
    } else {
      // bring the result to the front of the room and present it (not on top of someone else)
      yield* this.walk(...this.frontSpot(), "front");
      this.coName = "present";
      this.w.emit("presenting", this.a.id);
      this.w.onPresent(this);
      this.a.hopT = 0.5;
      yield* this.pose("present", 3.4, { line: actionLine("present") });
      this.w.emit("taskShown", task);
    }
    this.standPose("front");
    this.task = null;
    this.mode = "idle";
    this.coName = "";
    if (this.queue.length) {
      this.mode = "work";
      yield* this.work(this.queue.shift()!);
    } else this.w.joinLiveMeeting(this);
  }

  // ---------------------------------------------------------------- meetings
  joinMeeting(spot: Spot | null, session: MeetingSession) {
    if (this.task) {
      // keep the running task: she picks it up again after the meeting
      this.queue.unshift(this.task);
      this.task = null;
      this.a.statusIcon.text = "";
    }
    this.mode = "meeting";
    this.interrupt(this.meetingCo(spot, session), "meeting");
  }

  private *meetingCo(spot: Spot | null, session: MeetingSession): Co {
    const fl = this.w.floor;
    let face: Facing = "front";
    if (spot) {
      yield* this.walk(spot.x, spot.y, spot.face);
      face = spot.face;
    } else {
      const r = this.w.nav.randomFree();
      if (r) yield* this.walk(r[0], Math.max(r[1], fl.walkTop + 60), "front");
    }
    let lastTask: Task | null = null;
    let spoke = false;
    while (!session.ended) {
      yield;
      const task = session.task.get(this.a.id) ?? null;
      if (task !== lastTask) {
        lastTask = task;
        spoke = false;
      }
      if (task && task.state === "running") {
        if (this.a.poseName !== "think" && face !== "back") this.a.setPose("think", { mirror: false });
        if (task.newChars) task.newChars = 0;
      } else if (task && !spoke && (task.state === "done" || task.state === "error")) {
        spoke = true;
        if (face !== "back") this.a.setPose("talk", { mirror: false });
        if (task.state === "done") this.a.emote("💡", 1.4);
        this.a.say(task.state === "done" ? actionLine("present") : task.cancelled ? actionLine("stopped") : actionLine("err"), 3);
        yield* this.wait(3);
        this.standPose(face);
      } else if (!task && Math.random() < 0.004) {
        this.a.setPose("think", { mirror: false });
      }
    }
    this.standPose("front");
    this.mode = "idle";
  }
}

// ---------------------------------------------------------------- the room cat

export class CatBrain {
  a: Actor;
  w: World;
  co: Co | null = null;
  busyWith: string | null = null;
  napping: Spot | null = null;
  constructor(a: Actor, w: World) {
    this.a = a;
    this.w = w;
    this.a.speed = 0.32;
    this.a.stride = 0.035;
  }
  private poseLike(word: string) {
    const ps = this.a.sheet.poses;
    if (ps[word]) return word;
    return Object.keys(ps).find((p) => p.startsWith(word)) ?? Object.keys(ps).find((p) => p.includes(word)) ?? null;
  }
  update(dt: number) {
    if (!this.co) this.co = this.decide();
    if (this.co.next(dt).done) this.co = null;
  }
  private setCo(next: Co | null) {
    const old = this.co;
    this.co = next;
    if (old && old !== next) {
      try {
        old.return(undefined);
      } catch {
        /* running */
      }
    }
  }
  /** let go of any seat she is napping on (furniture or room changed) */
  release() {
    this.setCo(null);
    if (this.napping && this.napping.taken === "cat") this.napping.taken = undefined;
    this.napping = null;
    this.a.lift = 0;
    this.a.zBias = 0;
    this.a.stop();
  }
  react(fromX: number) {
    if (this.napping) {
      this.a.say(actionLine("catPurr"), 1.5);
      return;
    }
    const sit = this.poseLike("sit");
    if (sit) this.a.setPose(sit, { mirror: fromX > this.a.x });
    this.a.say("♪", 1.5);
    this.setCo(this.waitCo(3));
  }
  /** Zero-token pet reward reaction (pat, treat, or toy). */
  reward(kind: "pat" | "food" | "gift", icon: string, voice: string) {
    const emote = kind === "pat" ? "❤" : icon;
    this.a.emote(emote, 2.6);
    this.a.hopT = 0.5;
    this.w.fx.hearts(this.a.x, this.a.headY() - 6, kind === "gift" ? 5 : 4);
    if (kind === "gift") this.w.fx.confetti(this.a.x, this.a.headY(), this.a.color, 24);
    this.a.say(kind === "pat" ? voice : `${voice} ♥`, 2.4);
    if (!this.napping) {
      const pose = kind === "gift" ? (this.poseLike("stretch") ?? this.poseLike("sit")) : this.poseLike("sit");
      if (pose) this.a.setPose(pose, { mirror: this.a.mirror });
      this.setCo(this.waitCo(2.6));
    }
  }
  private *waitCo(sec: number): Co {
    let t = 0;
    while (t < sec) t += yield;
  }
  private *goTo(x: number, y: number): Co<boolean> {
    const path = this.w.path(this.a.x, this.a.y, x, y);
    if (!path) return false;
    this.a.walkTo(path, null);
    while (this.a.walking) yield;
    return true;
  }
  private sit() {
    const sit = this.poseLike("sit");
    if (sit) this.a.setPose(sit, { mirror: this.a.mirror });
  }
  private *decide(): Co {
    const r = Math.random();
    const a = this.a;
    if (r < 0.32) {
      const p = this.w.nav.randomFree();
      if (p) yield* this.goTo(p[0], p[1]);
      this.sit();
      yield* this.waitCo(rand(3, 8));
    } else if (r < 0.52) {
      yield* this.nap();
    } else if (r < 0.66) {
      // follow someone who is walking by
      const b = this.w.brains().find((x) => x.a.walking && x.a.visible && this.w.floor.metres(x.a.x, x.a.y, a.x, a.y) < 4);
      if (b) {
        for (let i = 0; i < 4 && b.a.walking; i++) {
          const ppm = this.w.floor.ppm(b.a.y);
          yield* this.goTo(b.a.x - (b.a.mirror ? 0.5 : -0.5) * ppm, b.a.y + 4);
        }
        this.sit();
        if (Math.random() < 0.5) a.say(actionLine("catPurr"), 1.4);
      }
      yield* this.waitCo(rand(2, 4));
    } else if (r < 0.76) {
      // watch the fish
      const tank = this.w.furniture.find((f) => f.type === "aquarium" && f.spots.some((s) => s.kind === "look" && !s.taken));
      const s = tank?.spots.find((x) => x.kind === "look");
      if (s && (yield* this.goTo(s.x + 18, s.y + 6))) {
        const back = this.poseLike("turn_back");
        if (back) a.setPose(back, { mirror: false });
        yield* this.waitCo(rand(5, 10));
        this.sit();
      }
      yield* this.waitCo(rand(1, 3));
    } else {
      const st = this.poseLike("stretch");
      if (st) a.setPose(st, { mirror: a.mirror });
      yield* this.waitCo(rand(2, 3.5));
      this.sit();
      yield* this.waitCo(rand(2, 5));
    }
  }
  private *nap(): Co {
    const a = this.a;
    const sleep = this.poseLike("sleep");
    // sometimes on the beanbag or sofa
    const seats: { f: Furniture; s: Spot }[] = [];
    for (const f of this.w.furniture) for (const s of f.spots) if (s.kind === "relax" && !s.taken && s.seatPx) seats.push({ f, s });
    if (seats.length && Math.random() < 0.6) {
      const { f, s } = pick(seats);
      s.taken = "cat";
      this.napping = s;
      try {
        const fl = this.w.floor;
        const ok = yield* this.goTo(s.x, Math.min(fl.walkBottom, f.data.y + 0.25 * fl.ppm(f.data.y) * 0.7));
        if (!ok) return;
        if (sleep) a.setPose(sleep, { mirror: a.mirror });
        const sx = a.x;
        const sy = a.y;
        const lift = Math.max(0, (s.seatPx ?? 0) * 0.72);
        let t = 0;
        while (t < 0.4) {
          t += yield;
          const e = Math.min(1, t / 0.4);
          a.x = sx + (s.x - sx) * e;
          a.y = sy + (s.y - sy) * e;
          a.lift = lift * Math.sin((e * Math.PI) / 2);
          a.zBias = (f.data.y + 2 - s.y) * e;
        }
        yield* this.waitCo(rand(15, 35));
        t = 0;
        while (t < 0.35) {
          t += yield;
          const e = Math.min(1, t / 0.35);
          a.x = s.x + (sx - s.x) * e;
          a.y = s.y + (sy - s.y) * e;
          a.lift = lift * (1 - e);
          a.zBias = (f.data.y + 2 - s.y) * (1 - e);
        }
        this.sit();
      } finally {
        if (s.taken === "cat") s.taken = undefined;
        this.napping = null;
        a.lift = 0;
        a.zBias = 0;
      }
      return;
    }
    if (sleep) a.setPose(sleep, { mirror: a.mirror });
    yield* this.waitCo(rand(10, 25));
  }
}
