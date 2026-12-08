// Little effects drawn in code: confetti, hearts, music notes, tea steam, fish-tank bubbles,
// weather outside the window, and a wall clock showing the real time.
import { Container, Graphics, Text, TextStyle } from "pixi.js";

interface Particle {
  o: Container;
  vx: number;
  vy: number;
  life: number;
  max: number;
  spin: number;
  grav: number;
  sway: number;
  t: number;
  x0: number;
  scale0: number;
  grow: number;
}

const NOTE_STYLE = (color: number) => new TextStyle({ fontSize: 30, fontWeight: "900", fill: color, stroke: { color: 0xffffff, width: 4 } });
const ICON_STYLE = new TextStyle({ fontSize: 28 });

export class Effects {
  layer = new Container();
  private ps: Particle[] = [];
  reduce = () => false;

  constructor() {
    this.layer.eventMode = "none";
  }

  private add(o: Container, p: Partial<Particle> & { life: number }) {
    o.eventMode = "none";
    this.layer.addChild(o);
    this.ps.push({ o, vx: 0, vy: 0, spin: 0, grav: 0, sway: 0, t: 0, x0: o.x, scale0: o.scale.x, grow: 0, max: p.life, ...p });
  }

  confetti(x: number, y: number, color: number, n = 40) {
    if (this.reduce()) n = Math.min(n, 10);
    const colors = [color, 0xffd166, 0x7ee787, 0x79c0ff, 0xff8fab, 0xffffff];
    for (let i = 0; i < n; i++) {
      const g = new Graphics();
      const w = 5 + Math.random() * 6;
      g.rect(-w / 2, -2, w, 4).fill(colors[i % colors.length]);
      g.position.set(x + (Math.random() - 0.5) * 30, y);
      g.rotation = Math.random() * Math.PI;
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const sp = 260 + Math.random() * 260;
      this.add(g, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, grav: 620, spin: (Math.random() - 0.5) * 14, life: 1.4 + Math.random() * 0.8 });
    }
  }

  hearts(x: number, y: number, n = 3) {
    for (let i = 0; i < n; i++) {
      const t = new Text({ text: "♥", style: new TextStyle({ fontSize: 26, fill: 0xff6b9a, stroke: { color: 0xffffff, width: 3 } }) });
      t.anchor.set(0.5);
      t.position.set(x + (i - (n - 1) / 2) * 16, y);
      this.add(t, { vx: (Math.random() - 0.5) * 20, vy: -45 - Math.random() * 20, sway: 10, life: 1.6 + i * 0.25, grow: 0.3 });
    }
  }

  note(x: number, y: number) {
    const t = new Text({ text: Math.random() < 0.5 ? "♪" : "♫", style: NOTE_STYLE([0x9b7bff, 0xff7aa8, 0x4db6ff, 0xffb347][(Math.random() * 4) | 0]) });
    t.anchor.set(0.5);
    t.position.set(x + (Math.random() - 0.5) * 20, y);
    t.scale.set(0.8);
    this.add(t, { vx: (Math.random() - 0.5) * 30, vy: -40 - Math.random() * 15, sway: 14, life: 2.4, grow: 0.25 });
  }

  steam(x: number, y: number, size = 1) {
    const g = new Graphics();
    g.circle(0, 0, 3.8 * size).fill({ color: 0xffffff, alpha: 0.36 });
    g.position.set(x + (Math.random() - 0.5) * 4 * size, y);
    this.add(g, { vy: -14 * size, sway: 3 * size, life: 1.3, grow: 0.85 });
  }

  bubble(x: number, y: number, rise: number, size = 1) {
    const g = new Graphics();
    g.circle(0, 0, 3 * size).stroke({ color: 0xffffff, width: 1.5, alpha: 0.85 });
    g.position.set(x, y);
    const speed = 28 + Math.random() * 18;
    this.add(g, { vy: -speed * size, sway: 3 * size, life: rise / (speed * size) });
  }

  icon(x: number, y: number, text: string) {
    const t = new Text({ text, style: ICON_STYLE });
    t.anchor.set(0.5);
    t.position.set(x, y);
    this.add(t, { vy: -30, life: 1.4, grow: 0.2 });
  }

  zzz(x: number, y: number) {
    const t = new Text({
      text: Math.random() < 0.5 ? "Z" : "z",
      style: new TextStyle({ fontSize: 20 + Math.random() * 6, fontWeight: "900", fill: 0xd8d0ff, stroke: { color: 0x3b2e68, width: 3 } }),
    });
    t.anchor.set(0.5);
    t.position.set(x + (Math.random() - 0.5) * 14, y);
    t.scale.set(0.75);
    this.add(t, { vx: 10 + Math.random() * 8, vy: -26 - Math.random() * 10, sway: 8, life: 2.2, grow: 0.45 });
  }

  clear() {
    for (const p of this.ps) p.o.destroy();
    this.ps = [];
  }

  update(dt: number) {
    const keep: Particle[] = [];
    for (const p of this.ps) {
      p.t += dt;
      p.life -= dt;
      if (p.life <= 0) {
        p.o.destroy();
        continue;
      }
      p.vy += p.grav * dt;
      p.vx *= p.grav ? 0.985 : 1;
      p.x0 += p.vx * dt;
      p.o.x = p.x0 + Math.sin(p.t * 3) * p.sway;
      p.o.y += p.vy * dt;
      p.o.rotation += p.spin * dt;
      const k = p.life / p.max;
      p.o.alpha = Math.min(1, k * 2.5);
      if (p.grow) p.o.scale.set(p.scale0 * (1 + p.grow * (1 - k)));
      keep.push(p);
    }
    this.ps = keep;
  }
}

// ---------------------------------------------------------------- weather outside the windows

export type WeatherKind = "clear" | "rain" | "snow" | "petals" | "leaves";

/** What the "auto" weather setting shows today: by season, with some rainy days. */
export function autoWeather(d = new Date()): WeatherKind {
  const m = d.getMonth(); // 0 = January
  const day = Math.floor(d.getTime() / 86400000);
  const roll = ((day * 9301 + 49297) % 233280) / 233280; // the same all day
  if (m === 11 || m === 0 || m === 1) return roll < 0.55 ? "snow" : "clear";
  if (m === 2 || m === 3) return roll < 0.5 ? "petals" : roll < 0.7 ? "rain" : "clear";
  if (m === 9 || m === 10) return roll < 0.45 ? "leaves" : roll < 0.65 ? "rain" : "clear";
  return roll < 0.25 ? "rain" : "clear";
}

interface Flake {
  g: Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ph: number;
  rect: number[];
}

export class Weather {
  layer = new Container();
  private mask = new Graphics();
  private flakes: Flake[] = [];
  private stars: { g: Graphics; ph: number }[] = [];
  kind: WeatherKind = "clear";
  private rects: number[][] = [];
  private night = false;

  constructor() {
    this.layer.eventMode = "none";
    this.layer.addChild(this.mask);
  }

  set(kind: WeatherKind, rects: number[][], night: boolean, reduce: boolean) {
    this.kind = kind;
    this.rects = rects;
    this.night = night;
    for (const f of this.flakes) f.g.destroy();
    for (const s of this.stars) s.g.destroy();
    this.flakes = [];
    this.stars = [];
    this.mask.clear();
    for (const r of rects) this.mask.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]).fill(0xffffff);
    this.layer.mask = rects.length ? this.mask : null;
    if (!rects.length) return;
    const area = rects.reduce((s, r) => s + (r[2] - r[0]) * (r[3] - r[1]), 0);
    if (night && kind !== "rain") {
      for (let i = 0; i < Math.round(area / 9000); i++) {
        const r = this.pickRect();
        const g = new Graphics();
        g.circle(0, 0, 1 + Math.random() * 1.2).fill(0xffffff);
        g.position.set(r[0] + Math.random() * (r[2] - r[0]), r[1] + Math.random() * (r[3] - r[1]) * 0.6);
        this.layer.addChild(g);
        this.stars.push({ g, ph: Math.random() * 6 });
      }
    }
    if (kind === "clear") return;
    const n = Math.round((area / (kind === "rain" ? 900 : 1700)) * (reduce ? 0.3 : 1));
    for (let i = 0; i < n; i++) {
      const r = this.pickRect();
      const g = new Graphics();
      if (kind === "snow") g.circle(0, 0, 1.4 + Math.random() * 2.2).fill({ color: 0xffffff, alpha: 0.9 });
      else if (kind === "rain") g.rect(-0.6, -9, 1.2, 18).fill({ color: night ? 0x9fb4d8 : 0xdbe7ff, alpha: 0.55 });
      else if (kind === "petals") g.ellipse(0, 0, 4, 2.4).fill({ color: 0xffb7cf, alpha: 0.95 });
      else g.ellipse(0, 0, 4.5, 2.6).fill({ color: [0xe0892f, 0xc8551f, 0xe8b13a][i % 3], alpha: 0.95 });
      const f: Flake = { g, x: 0, y: 0, vx: 0, vy: 0, ph: Math.random() * 6, rect: r };
      this.respawn(f, true);
      this.layer.addChild(g);
      this.flakes.push(f);
    }
  }

  private pickRect() {
    // bigger windows get more
    const tot = this.rects.reduce((s, r) => s + (r[2] - r[0]) * (r[3] - r[1]), 0);
    let k = Math.random() * tot;
    for (const r of this.rects) {
      k -= (r[2] - r[0]) * (r[3] - r[1]);
      if (k <= 0) return r;
    }
    return this.rects[0];
  }

  private respawn(f: Flake, anywhere: boolean) {
    const r = (f.rect = this.pickRect());
    f.x = r[0] + Math.random() * (r[2] - r[0]);
    f.y = anywhere ? r[1] + Math.random() * (r[3] - r[1]) : r[1] - 10;
    if (this.kind === "snow") {
      f.vy = 22 + Math.random() * 26;
      f.vx = -6 + Math.random() * 8;
    } else if (this.kind === "rain") {
      f.vy = 520 + Math.random() * 180;
      f.vx = -40;
    } else {
      f.vy = 30 + Math.random() * 25;
      f.vx = 18 + Math.random() * 20;
    }
  }

  update(dt: number) {
    for (const f of this.flakes) {
      f.ph += dt;
      f.x += (f.vx + (this.kind === "rain" ? 0 : Math.sin(f.ph * 1.7) * 14)) * dt;
      f.y += f.vy * dt;
      if (f.y > f.rect[3] + 10 || f.x < f.rect[0] - 20 || f.x > f.rect[2] + 20) this.respawn(f, false);
      f.g.position.set(f.x, f.y);
      if (this.kind === "petals" || this.kind === "leaves") f.g.rotation = f.ph * 2;
      if (this.kind === "rain") f.g.rotation = 0.08;
    }
    for (const s of this.stars) {
      s.ph += dt;
      s.g.alpha = 0.45 + 0.45 * Math.sin(s.ph * 1.3);
    }
    void this.night;
  }
}

// ---------------------------------------------------------------- a wall clock with the real time

export class WallClock {
  g = new Graphics();
  hands = new Graphics();
  root = new Container();
  private last = -1;
  constructor(x: number, y: number, r: number, squash = 1) {
    this.root.eventMode = "none";
    this.root.position.set(x, y);
    this.root.scale.set(squash, 1);
    this.g.circle(0, 3, r + 2).fill({ color: 0x000000, alpha: 0.18 });
    this.g.circle(0, 0, r).fill(0x6b4a2f);
    this.g.circle(0, 0, r * 0.86).fill(0xfbf6ec);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const l = i % 3 === 0 ? 0.16 : 0.09;
      this.g
        .moveTo(Math.sin(a) * r * 0.78, -Math.cos(a) * r * 0.78)
        .lineTo(Math.sin(a) * r * (0.78 - l), -Math.cos(a) * r * (0.78 - l))
        .stroke({ color: 0x4b3a2f, width: i % 3 === 0 ? 2.4 : 1.4 });
    }
    this.root.addChild(this.g, this.hands);
    this.r = r;
    this.update();
  }
  private r: number;
  get radius() {
    return this.r;
  }
  update() {
    const d = new Date();
    const m = d.getHours() * 60 + d.getMinutes();
    if (m === this.last) return;
    this.last = m;
    const r = this.r;
    const ha = ((m / 60) % 12) / 12 * Math.PI * 2;
    const ma = (d.getMinutes() / 60) * Math.PI * 2;
    const h = this.hands;
    h.clear();
    h.moveTo(0, 0).lineTo(Math.sin(ha) * r * 0.45, -Math.cos(ha) * r * 0.45).stroke({ color: 0x2b2440, width: 3.2, cap: "round" });
    h.moveTo(0, 0).lineTo(Math.sin(ma) * r * 0.68, -Math.cos(ma) * r * 0.68).stroke({ color: 0x2b2440, width: 2, cap: "round" });
    h.circle(0, 0, 2.6).fill(0xd94c4c);
  }
}
