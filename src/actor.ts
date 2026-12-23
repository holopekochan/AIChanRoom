// A character (or the cat) on screen: sprite, shadow, name tag, speech bubble, animation and walking.
import { Container, Graphics, Sprite, Text, TextStyle } from "pixi.js";
import type { CharSheet, Frame, Pose } from "./assets";

export type Facing = "front" | "back" | "left" | "right";

export interface ActorEnv {
  /** standing height in px at floor y for this actor */
  heightAt(y: number): number;
  ppm(y: number): number;
  reduceMotion(): boolean;
  /** extra scale for name tags and bubbles so they stay readable when the room is drawn small */
  uiScale?(): number;
}

// Loops drawn as a few key poses: play them slower and cross-fade between frames.
// Low-frame action loops (2–4 frames) get slower playback + gentle fade; 6+ frame loops play at their native smooth fps.
const KEY_POSES: Record<string, { fps: number; fade: number }> = {
  dance: { fps: 3.6, fade: 0.06 },
  cheer: { fps: 3.4, fade: 0.05 },
  whiteboard: { fps: 3.2, fade: 0.07 },
  water: { fps: 3.2, fade: 0.07 },
  read: { fps: 1.8, fade: 0.1 },
};

const ALERT = 0xffa51f;
const UNIT = 50; // shadows and rings are drawn once at this radius, then scaled

const BUBBLE_STYLE = new TextStyle({
  fontFamily: "Nunito, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif",
  fontSize: 22,
  fontWeight: "700",
  fill: 0x2b2440,
  wordWrap: true,
  wordWrapWidth: 260,
  align: "center",
});

const TAG_STYLE = new TextStyle({
  fontFamily: "Nunito, 'Segoe UI', sans-serif",
  fontSize: 17,
  fontWeight: "800",
  fill: 0xffffff,
  stroke: { color: 0x2b2440, width: 4 },
});

export class Actor {
  id: string;
  sheet: CharSheet;
  env: ActorEnv;
  color: number;
  root = new Container(); // depth-sorted, holds body + ghost
  body = new Sprite();
  ghost = new Sprite();
  shadow = new Graphics();
  ring = new Graphics();
  overlay = new Container(); // name tag + bubble, drawn above everything
  tag: Text;
  tagBg = new Graphics();
  bubble = new Container();
  bubbleText: Text;
  bubbleBg = new Graphics();
  bubbleTimer = 0;
  statusIcon: Text;
  emoteBox = new Container();
  emoteCloud = new Graphics();
  emoteIcon = new Graphics();
  emoteText: Text;
  emoteT = 0;
  emoteDur = 1.6;
  /** what she needs from the player: shown with a badge and a bubble that stay until it is settled */
  alert: string | null = null;
  alertRing = new Graphics();
  private alertBadge = new Container();
  private alertT = 0;
  private shownAlert: string | null = null;
  private bubbleW = 0;
  private bubbleH = 0;
  /** a failed build: she slumps under a little rain cloud */
  gloomy = false;
  private gloom = 0;
  private gloomT = 0;
  private cloud = new Container();
  private rain = new Graphics();
  private fadeLen = 0.16;
  private lastIdx = -1;
  private shownZ = 0;

  x = 0;
  y = 0;
  z = 0;
  zBias = 0;
  lift = 0; // px raised above the floor point (sitting on furniture)
  facing: Facing = "front";
  mirror = false;
  poseName = "";
  pose: Pose | null = null;
  frameF = 0; // fractional frame index
  loop = true;
  hold = false; // static pose without animation
  poseTime = 0;
  fade = 1;
  path: [number, number][] = [];
  speed = 1.0; // metres per second
  stride = 0.1; // metres per animation frame
  walking = false;
  walkMode: "side" | "front" | "back" = "side";
  onArrive: (() => void) | null = null;
  breathe = Math.random() * 10;
  visible = true;
  selected = false;
  tint = 0xffffff;
  scaleMul = 1;
  hopT = 0;
  tieBreak = Math.random() * 0.01;
  /** cross-fade between poses (off for the cat, whose drawings differ too much) */
  fades = true;

  /** show her at her true depth right away (after sitting down or standing up) */
  snapDepth() {
    this.shownZ = this.y + this.zBias;
    this.root.zIndex = this.shownZ + this.tieBreak;
  }
  walkNames = { side: "walk_side", front: "walk_front", back: "walk_back" };
  sideOnly = false;

  constructor(id: string, sheet: CharSheet, env: ActorEnv, color: string, label: string) {
    this.id = id;
    this.sheet = sheet;
    this.env = env;
    this.color = parseInt(color.replace("#", ""), 16);
    this.root.addChild(this.ghost, this.body);
    this.ghost.alpha = 0;
    this.tag = new Text({ text: label, style: TAG_STYLE });
    this.tag.anchor.set(0.5, 0);
    this.tag.alpha = 0.95;
    this.bubbleText = new Text({ text: "", style: BUBBLE_STYLE });
    this.bubbleText.anchor.set(0.5, 1);
    this.bubble.addChild(this.bubbleBg, this.bubbleText);
    this.bubble.visible = false;
    this.statusIcon = new Text({ text: "", style: new TextStyle({ fontSize: 26 }) });
    this.statusIcon.anchor.set(0.5, 1);
    this.emoteText = new Text({ text: "", style: new TextStyle({ fontSize: 22 }) });
    this.emoteText.anchor.set(0.5, 0.5);
    this.emoteText.position.set(0, -24);
    this.drawThoughtCloud();
    this.emoteBox.addChild(this.emoteCloud, this.emoteIcon, this.emoteText);
    this.emoteBox.visible = false;
    this.drawAlertBadge();
    this.drawRainCloud();
    this.overlay.addChild(this.tag, this.cloud, this.bubble, this.statusIcon, this.emoteBox, this.alertBadge);
    this.overlay.eventMode = "none";
    this.root.eventMode = "static";
    this.root.cursor = "pointer";
    // floor shadow and selection ring: drawn once, then moved and scaled each frame
    this.shadow.ellipse(0, 0, UNIT, UNIT * 0.28).fill({ color: 0x1a1020, alpha: 1 });
    this.ring.ellipse(0, 0, UNIT * 1.35, UNIT * 0.4).stroke({ color: this.color, width: 4, alpha: 0.9 });
    this.alertRing.ellipse(0, 0, UNIT * 1.35, UNIT * 0.4).stroke({ color: ALERT, width: 6 });
    this.alertRing.eventMode = "none";
    this.alertRing.visible = false;
    this.shadow.eventMode = "none";
    this.ring.eventMode = "none";
    this.ring.visible = false;
  }

  private drawAlertBadge() {
    const g = new Graphics();
    g.circle(0, 0, 19).fill(0xffffff).circle(0, 0, 16).fill(ALERT);
    g.roundRect(-2.6, -10, 5.2, 12, 2.6).fill(0xffffff).circle(0, 7, 2.9).fill(0xffffff);
    this.alertBadge.addChild(g);
    this.alertBadge.visible = false;
  }

  private drawRainCloud() {
    const g = new Graphics();
    const puffs: [number, number, number][] = [
      [-24, -16, 12],
      [-9, -24, 16],
      [10, -22, 14],
      [25, -15, 11],
      [0, -13, 13],
    ];
    for (const [x, y, r] of puffs) g.circle(x, y, r + 2.5).fill(0x4a4a66);
    for (const [x, y, r] of puffs) g.circle(x, y, r).fill(0x8788a6);
    g.circle(-11, -28, 8).circle(9, -26, 6).fill({ color: 0xa9aac4, alpha: 0.8 });
    this.cloud.addChild(this.rain, g);
    this.cloud.visible = false;
  }

  /** Draw a fluffy anime thought bubble cloud + two tiny trailing dots toward her head. */
  private drawThoughtCloud() {
    const g = this.emoteCloud;
    g.clear();
    const puffs: [number, number, number][] = [
      [-13, -22, 11],
      [-5, -31, 12],
      [7, -30, 12],
      [14, -21, 10.5],
      [5, -14, 10],
      [-6, -14, 10],
    ];
    // outer colored silhouette first, then inner white puffs -> seamless cloud outline
    for (const [cx, cy, r] of puffs) g.circle(cx, cy, r + 2.4).fill({ color: this.color, alpha: 0.92 });
    g.circle(-18, -3, 5.4).fill({ color: this.color, alpha: 0.92 });
    g.circle(-25, 5, 3.6).fill({ color: this.color, alpha: 0.92 });
    for (const [cx, cy, r] of puffs) g.circle(cx, cy, r).fill({ color: 0xffffff, alpha: 0.97 });
    g.circle(-18, -3, 3.6).fill({ color: 0xffffff, alpha: 0.97 });
    g.circle(-25, 5, 2.2).fill({ color: 0xffffff, alpha: 0.97 });
  }

  /** Draw a cute blue-and-white porcelain rice bowl with fluffy white rice (DeepSeek palette). */
  private drawRiceBowl() {
    const g = this.emoteIcon;
    g.clear();
    // heaped fluffy white rice mound
    g.ellipse(0, -28.5, 10.5, 7.8).fill(0xffffff).stroke({ color: 0xc2d4ec, width: 1.4 });
    // soft rice grain specks
    g.moveTo(-4, -31).lineTo(-2.5, -29.8).moveTo(2, -32.2).lineTo(3.8, -31.2).moveTo(-1, -27.8).lineTo(1, -27.2).stroke({ color: 0xb9cde8, width: 1.2, cap: "round" });
    // porcelain white bowl with DeepSeek blue rim, stripe, and foot
    g.moveTo(-11.5, -26.5)
      .bezierCurveTo(-11.5, -17.5, -6, -15, 0, -15)
      .bezierCurveTo(6, -15, 11.5, -17.5, 11.5, -26.5)
      .closePath()
      .fill(0xf4f8ff)
      .stroke({ color: 0x2f52d6, width: 1.6, join: "round" });
    // blue porcelain accent band & rim
    g.moveTo(-10.8, -25.2).lineTo(10.8, -25.2).stroke({ color: 0x4d6bfe, width: 2.2, cap: "round" });
    g.moveTo(-8.2, -20.8).quadraticCurveTo(0, -18.8, 8.2, -20.8).stroke({ color: 0x4d6bfe, width: 1.8, cap: "round" });
    // bowl foot
    g.roundRect(-4.6, -15.4, 9.2, 2.6, 1).fill(0x2f52d6);
  }

  /** a little thought-cloud icon that pops up beside her head (💡, 💦, ❤, 🍚…) */
  emote(icon: string, seconds = 1.6) {
    if (icon === "🍚") {
      this.emoteText.visible = false;
      this.drawRiceBowl();
      this.emoteIcon.visible = true;
    } else {
      this.emoteIcon.clear();
      this.emoteIcon.visible = false;
      this.emoteText.text = icon;
      this.emoteText.visible = true;
    }
    this.emoteBox.visible = true;
    this.emoteT = seconds;
    this.emoteDur = seconds;
  }

  has(pose: string) {
    return !!this.sheet.poses[pose];
  }

  /** Change pose. Static poses breathe gently; loops animate at their fps unless driven by walking. */
  setPose(name: string, opts: { mirror?: boolean; loop?: boolean; restart?: boolean; fade?: boolean } = {}) {
    const p = this.sheet.poses[name];
    if (!p) return false;
    const mirror = opts.mirror ?? this.mirror;
    if (name === this.poseName && mirror === this.mirror && !opts.restart) return true;
    const prevTex = this.body.texture;
    const changed = name !== this.poseName || mirror !== this.mirror;
    const prevName = this.poseName;
    const brief = this.poseTime < 0.06;
    this.poseName = name;
    this.pose = p;
    this.mirror = mirror;
    this.loop = opts.loop ?? true;
    this.hold = p.frames.length <= 1;
    this.frameF = 0;
    this.poseTime = 0;
    if (changed) {
      const walkNow = name.startsWith("walk") || name.includes("_walk_");
      if (opts.fade === false || !this.fades || this.env.reduceMotion() || !prevTex || !this.body.visible) this.fade = 1;
      // never blend two walk drawings (or a walk with a pose shown for a single frame): that shows extra legs
      else if (walkNow && (prevName.startsWith("walk") || prevName.includes("_walk_") || brief)) this.fade = 1;
      // short cross-fade so pose changes never pop (keep a fade that is still running)
      else if (this.fade >= 0.6) this.startGhost(prevTex, 0.16);
    }
    this.lastIdx = -1;
    this.applyFrame();
    return true;
  }

  private startGhost(tex: import("pixi.js").Texture, len: number) {
    this.ghost.texture = tex;
    this.ghost.anchor.copyFrom(this.body.anchor);
    this.ghost.scale.copyFrom(this.body.scale);
    this.ghost.position.copyFrom(this.body.position);
    this.ghost.alpha = 1;
    this.fade = 0;
    this.fadeLen = len;
  }

  private frame(): Frame | null {
    if (!this.pose) return null;
    const n = this.pose.frames.length;
    const i = this.loop ? Math.floor(this.frameF) % n : Math.min(n - 1, Math.floor(this.frameF));
    return this.pose.frames[i];
  }

  private applyFrame() {
    const f = this.frame();
    if (!f) return;
    const idx = this.pose ? this.pose.frames.indexOf(f) : 0;
    const key = KEY_POSES[this.poseName];
    const lowFrame = (this.pose?.frames.length ?? 0) <= 4;
    if (key && lowFrame && key.fade > 0 && this.fades && idx !== this.lastIdx && this.lastIdx >= 0 && !this.env.reduceMotion() && this.fade >= 1) {
      // low-frame key-pose loops: melt one pose into the next instead of snapping
      this.startGhost(this.body.texture, key.fade);
    }
    this.lastIdx = idx;
    if (this.body.texture !== f.tex) this.body.texture = f.tex;
    this.body.anchor.set(f.ax / f.w, f.ay / f.h);
  }

  get currentFrame() {
    return this.frame();
  }

  /** a still drawing of hers left on the floor at (x, y), e.g. ERNIE's empty wheelchair parked beside a bed */
  prop: Sprite | null = null;
  showProp(pose: string, x: number, y: number, mirror = false) {
    const f = this.sheet.poses[pose]?.frames[0];
    const parent = this.root.parent;
    if (!f || !parent) return;
    this.hideProp();
    const sp = new Sprite(f.tex);
    sp.anchor.set(f.ax / f.w, f.ay / f.h);
    const k = (this.env.heightAt(y) / this.sheet.stand) * this.scaleMul * this.sizeOf(pose);
    sp.scale.set(mirror ? -k : k, k);
    sp.position.set(x, y);
    sp.zIndex = y;
    sp.eventMode = "none";
    sp.alpha = 0;
    parent.addChild(sp);
    this.prop = sp;
  }
  hideProp() {
    this.prop?.destroy();
    this.prop = null;
  }

  /** Poses drawn at a different size from the standing pose, scaled so the head matches the standing one. */
  poseScale: Record<string, number> = {};

  scale() {
    return (this.env.heightAt(this.y) / this.sheet.stand) * this.scaleMul * this.sizeOf(this.poseName) * (this.poseScale[this.poseName] ?? 1);
  }

  /** the art's own size factor for a pose (drawings whose face came out bigger or smaller than her standing one) */
  sizeOf(pose: string) {
    return this.sheet.poseScale?.[pose] ?? 1;
  }

  /** height of the sprite top above the floor point, in world px */
  headY() {
    const f = this.frame();
    const s = this.scale();
    return this.y - this.lift - (f ? f.ay * s : this.env.heightAt(this.y));
  }

  say(text: string, seconds = 3.2) {
    if (!text) return;
    this.bubbleText.text = text;
    const w = Math.max(44, this.bubbleText.width + 28);
    const h = this.bubbleText.height + 18;
    const g = this.bubbleBg;
    g.clear();
    const edge = this.alert ? ALERT : this.color;
    this.bubbleW = w;
    this.bubbleH = h;
    g.roundRect(-w / 2, -h - 4, w, h, 16).fill({ color: 0xffffff, alpha: 0.96 }).stroke({ color: edge, width: this.alert ? 4 : 3 });
    g.poly([-9, -5.5, 9, -5.5, 0, 10]).fill({ color: 0xffffff, alpha: 0.96 });
    g.moveTo(-9, -4).lineTo(0, 10).lineTo(9, -4).stroke({ color: edge, width: this.alert ? 4 : 3, join: "round" });
    this.bubbleText.position.set(0, -13);
    this.bubble.visible = true;
    this.bubble.alpha = 0;
    this.bubbleTimer = seconds;
  }

  walkTo(path: [number, number][], onArrive: (() => void) | null) {
    this.path = path.slice(1);
    this.onArrive = onArrive;
    this.walking = this.path.length > 0;
    if (!this.walking && onArrive) {
      this.onArrive = null;
      onArrive();
    }
  }

  stop() {
    this.path = [];
    this.walking = false;
    this.onArrive = null;
  }

  update(dt: number) {
    this.poseTime += dt;
    // walking: move along the path and drive the walk cycle by distance (no foot sliding)
    if (this.walking && this.path.length) {
      const [tx, ty] = this.path[0];
      const ppm = this.env.ppm(this.y);
      const dxm = (tx - this.x) / ppm;
      const dym = (ty - this.y) / (ppm * 0.7);
      const dist = Math.hypot(dxm, dym);
      const step = this.speed * dt;
      // choose side/front/back walk with hysteresis
      const ax = Math.abs(dxm);
      const ay = Math.abs(dym);
      if (this.sideOnly) {
        if (ax > 0.02) this.walkMode = "side";
      } else if (this.walkMode === "side" ? ay > ax * 1.5 : ax > ay * 1.1) this.walkMode = ax > ay ? "side" : dym < 0 ? "back" : "front";
      else if (this.walkMode !== "side") this.walkMode = dym < 0 ? "back" : "front";
      const wantPose = this.walkNames[this.walkMode];
      const pose = this.has(wantPose) ? wantPose : this.walkNames.side;
      const mirror = this.walkMode === "side" ? (Math.abs(dxm) > 0.01 ? dxm > 0 : this.mirror) : false;
      if (this.poseName !== pose || this.mirror !== mirror) this.setPose(pose, { mirror });
      this.facing = this.walkMode === "side" ? (dxm > 0 ? "right" : "left") : this.walkMode;
      const moved = Math.min(step, dist);
      if (dist > 1e-6) {
        this.x += (dxm / dist) * moved * ppm;
        this.y += (dym / dist) * moved * ppm * 0.7;
      }
      const n = this.pose?.frames.length ?? 8;
      // front and back walks have only 4 drawings: step them a little quicker so they don't look slow
      const quick = this.walkMode !== "side" && n <= 4 ? 0.65 : 1;
      const perFrame = ((this.stride * 8) / Math.max(4, n)) * quick;
      this.frameF += moved / perFrame;
      if (dist <= step + 1e-4) {
        this.x = tx;
        this.y = ty;
        this.path.shift();
        if (!this.path.length) {
          this.walking = false;
          const cb = this.onArrive;
          this.onArrive = null;
          cb?.();
        }
      }
    } else if (this.pose && !this.hold) {
      const lowFrame = this.pose.frames.length <= 4;
      const fps = lowFrame ? (KEY_POSES[this.poseName]?.fps ?? this.pose.fps) : this.pose.fps;
      this.frameF += dt * fps;
    }
    this.applyFrame();

    // place sprite
    const s = this.scale();
    let sx = s;
    let sy = s;
    let rot = 0;
    let extraY = 0;
    const motion = !this.env.reduceMotion();
    if (motion) {
      this.breathe += dt;
      if (this.hold) {
        const b = Math.sin(this.breathe * 2.1);
        sy = s * (1 + 0.007 * b);
        sx = s * (1 - 0.002 * b);
      } else if (this.poseName === "dance" || this.poseName === "face2_dance") {
        const beat = this.poseTime * 6.4;
        const bounce = Math.abs(Math.sin(beat));
        extraY = bounce * 0.032 * this.env.heightAt(this.y);
        sy = s * (1 + 0.022 * Math.sin(beat * 2 - 0.4));
        sx = s * (1 - 0.015 * Math.sin(beat * 2 - 0.4));
        rot = Math.sin(beat * 0.5) * 0.045;
      } else if (this.poseName === "cheer") {
        const beat = this.poseTime * 6.0;
        const bounce = Math.abs(Math.sin(beat));
        extraY = bounce * 0.04 * this.env.heightAt(this.y);
        sy = s * (1 + 0.028 * Math.sin(beat * 2));
        sx = s * (1 - 0.018 * Math.sin(beat * 2));
      } else if (this.poseName === "read") {
        const b = Math.sin(this.poseTime * 1.8);
        sy = s * (1 + 0.008 * b);
        rot = Math.sin(this.poseTime * 1.1) * 0.014;
      } else if (this.poseName === "water") {
        rot = Math.sin(this.poseTime * 3.2) * 0.028 * (this.mirror ? 1 : -1);
        sy = s * (1 + 0.009 * Math.sin(this.poseTime * 3.2));
      } else if (this.poseName === "whiteboard") {
        extraY = Math.sin(this.poseTime * 5.2) * 0.006 * this.env.heightAt(this.y);
        rot = Math.sin(this.poseTime * 2.6) * 0.014;
      }
    }
    // a failed build: head down, leaning toward the desk, with a slow shake
    this.gloom += ((this.gloomy ? 1 : 0) - this.gloom) * Math.min(1, dt * 5);
    if (this.gloom > 0.01) {
      const side = this.poseName.includes("side") ? (this.mirror ? 1 : -1) : 0;
      sy *= 1 - 0.07 * this.gloom;
      sx *= 1 + 0.02 * this.gloom;
      rot += this.gloom * (side * 0.09 + (motion ? 0.022 * Math.sin(this.gloomT * 5) : 0));
    }
    let hop = 0;
    if (this.hopT > 0) {
      this.hopT = Math.max(0, this.hopT - dt);
      hop = Math.sin((1 - this.hopT / 0.5) * Math.PI) * 0.08 * this.env.heightAt(this.y);
    }
    this.body.scale.set(this.mirror ? -sx : sx, sy);
    this.body.rotation = rot;
    this.body.position.set(0, -this.lift - hop - extraY);
    this.ghost.scale.set(this.mirror ? -sx : sx, sy);
    this.ghost.rotation = rot;
    this.ghost.position.set(0, -this.lift - hop - extraY);
    this.root.position.set(this.x, this.y);
    // depth order with a little hysteresis, so two people side by side don't flicker in front of each other
    const z = this.y + this.zBias;
    if (Math.abs(z - this.shownZ) > 2.5 || this.zBias !== 0) this.shownZ = z;
    this.root.zIndex = this.shownZ + this.tieBreak;
    this.root.visible = this.visible;
    this.body.tint = this.tint;
    this.ghost.tint = this.tint;
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeLen);
      this.ghost.alpha = 1 - this.fade;
      this.body.alpha = Math.min(1, 0.35 + this.fade);
    } else {
      this.ghost.alpha = 0;
      this.body.alpha = 1;
    }

    // shadow and selection ring on the floor
    const ppm = this.env.ppm(this.y);
    const rw = 0.28 * ppm * (this.env.heightAt(this.y) / (1.65 * ppm));
    this.shadow.visible = this.visible;
    this.shadow.position.set(this.x, this.y - 2);
    this.shadow.scale.set(rw / UNIT);
    this.shadow.alpha = this.lift > 0 ? 0.12 : 0.22;
    this.ring.visible = this.selected && this.visible;
    if (this.ring.visible) {
      const pulse = 1 + 0.06 * Math.sin(this.poseTime * 5);
      this.ring.position.set(this.x, this.y - 2);
      this.ring.scale.set((rw / UNIT) * pulse);
    }

    this.alertT = this.alert ? this.alertT + dt : 0;
    this.alertRing.visible = !!this.alert && this.visible;
    if (this.alertRing.visible) {
      // ripples spreading over the floor, easy to spot from across the desk
      const k = motion ? (this.alertT * 0.8) % 1 : 0.2;
      this.alertRing.position.set(this.x, this.y - 2);
      this.alertRing.scale.set((rw / UNIT) * (1 + k * 1.3));
      this.alertRing.alpha = 1 - k;
    }

    // overlay: name tag under the feet, bubble and status above the head
    const head = this.headY();
    const us = this.env.uiScale?.() ?? 1;
    this.tag.scale.set(us);
    this.bubble.scale.set(us);
    this.statusIcon.scale.set(us);
    this.tag.position.set(this.x, this.y + 4);
    this.statusIcon.position.set(this.x + 0.22 * ppm, head + 0.12 * ppm);
    this.cloud.visible = this.gloom > 0.03;
    if (this.cloud.visible) {
      this.gloomT += dt;
      this.cloud.scale.set(us * (0.9 + 0.6 * this.gloom));
      this.cloud.alpha = this.gloom;
      this.cloud.position.set(this.x + (motion ? Math.sin(this.gloomT * 1.6) * 3 : 0), head + 4);
      this.rain.clear();
      for (let i = 0; i < 6; i++) {
        const k = (this.gloomT * 1.7 + i * 0.37) % 1;
        const rx = -23 + i * 9.2;
        this.rain.moveTo(rx, -4 + k * 26).lineTo(rx - 1.5, 3 + k * 26);
      }
      this.rain.stroke({ color: 0x6fb1ff, width: 2.6, cap: "round" });
    } else this.gloomT = 0;
    this.bubble.position.set(this.x, head - 6 - (this.cloud.visible ? 62 * us * this.gloom : 0));
    if (this.alert !== this.shownAlert) {
      this.shownAlert = this.alert;
      if (this.alert) this.say(this.alert, Infinity);
      else this.bubbleTimer = Math.min(this.bubbleTimer, 0.25);
    } else if (this.alert && this.bubbleTimer <= 0.05) this.say(this.alert, Infinity); // back after another line
    this.alertBadge.visible = !!this.alert;
    if (this.alert) {
      const pop = Math.min(1, this.alertT * 5);
      const beat = motion ? 0.1 * Math.max(0, Math.sin(this.alertT * 5)) : 0;
      this.alertBadge.scale.set(us * pop * (1.1 + beat));
      this.alertBadge.position.set(this.x - (this.bubbleW / 2 - 4) * us, this.bubble.y - (this.bubbleH + 2) * us);
    }
    if (this.emoteT > 0) {
      this.emoteT -= dt;
      const elapsed = Math.max(0, this.emoteDur - this.emoteT);
      const pop = Math.min(1, elapsed * 6);
      const bob = Math.sin(elapsed * 4) * 2.2 * us;
      const k = us * (0.62 + 0.38 * pop + 0.1 * Math.sin(Math.min(1, pop) * Math.PI));
      this.emoteBox.scale.set(k);
      this.emoteBox.alpha = Math.min(1, this.emoteT * 3);
      // Place beside upper-right of head; when speech bubble is showing, sit below bubble bottom (head - 6) so it never blocks text
      const ex = this.x + Math.max(0.36 * ppm, 38 * us);
      const ey = (this.bubble.visible ? head + 44 * us : head + 12 * us) + bob;
      this.emoteBox.position.set(ex, ey);
      if (this.emoteT <= 0) this.emoteBox.visible = false;
    }
    if (this.bubbleTimer > 0) {
      this.bubbleTimer -= dt;
      this.bubble.alpha = Math.min(1, this.bubble.alpha + dt * 6);
      if (this.bubbleTimer <= 0.25) this.bubble.alpha = Math.max(0, this.bubbleTimer * 4);
      if (this.bubbleTimer <= 0) this.bubble.visible = false;
    }
    this.overlay.visible = this.visible;
  }

  destroy() {
    this.root.destroy({ children: true });
    this.shadow.destroy();
    this.ring.destroy();
    this.alertRing.destroy();
    this.overlay.destroy({ children: true });
  }
}
