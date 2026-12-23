// Soft keyboard clicks, a chime and a little music box, all made on the fly (no audio files).
export class Sound {
  private ctx: AudioContext | null = null;
  private last = 0;
  enabled = false;
  /** master volume, 0..1 */
  master = 0.6;
  private musicTimer: number | null = null;
  private musicGain: GainNode | null = null;

  private get volume() {
    return 0.08 * this.master;
  }

  unlock() {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
    } catch {
      this.ctx = null;
    }
  }

  click() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.last < 0.045 + Math.random() * 0.04) return;
    this.last = now;
    const ctx = this.ctx;
    const len = 0.025;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 2400 + Math.random() * 1600;
    f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.value = this.volume * (0.6 + Math.random() * 0.6);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start();
  }

  chime() {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const [i, fr] of [880, 1318.5].entries()) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = fr;
      g.gain.setValueAtTime(0, t + i * 0.09);
      g.gain.linearRampToValueAtTime(0.1 * this.master, t + i * 0.09 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 0.55);
    }
  }

  /** three soft notes, the last one higher: an agent needs the player */
  ask() {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    for (const [i, fr] of [659.3, 659.3, 987.8].entries()) {
      const t = ctx.currentTime + i * 0.16;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = fr;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12 * this.master, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.32);
    }
  }

  /** a gentle music-box tune for the record player (loops until it stops) */
  musicBox(seconds: number) {
    this.stopMusic();
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0.05 * this.master;
    out.connect(ctx.destination);
    this.musicGain = out;
    // a simple pentatonic tune in two phrases
    const tune = [0, 4, 7, 9, 7, 4, 2, 4, 0, 2, 4, 7, 9, 12, 9, 7];
    const base = 523.25; // C5
    const beat = 0.32;
    const end = ctx.currentTime + seconds;
    let t = ctx.currentTime + 0.05;
    let i = 0;
    const schedule = () => {
      if (!this.musicGain || ctx.currentTime > end) return this.stopMusic();
      while (t < ctx.currentTime + 1.2 && t < end) {
        const semi = tune[i % tune.length];
        const f = base * Math.pow(2, semi / 12);
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "triangle";
        o.frequency.value = f;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(1, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + beat * 2.2);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + beat * 2.3);
        if (i % 4 === 0) {
          // a soft low note on the beat
          const o2 = ctx.createOscillator();
          const g2 = ctx.createGain();
          o2.type = "sine";
          o2.frequency.value = f / 4;
          g2.gain.setValueAtTime(0, t);
          g2.gain.linearRampToValueAtTime(0.6, t + 0.02);
          g2.gain.exponentialRampToValueAtTime(0.001, t + beat * 3.5);
          o2.connect(g2).connect(out);
          o2.start(t);
          o2.stop(t + beat * 3.6);
        }
        t += beat;
        i++;
      }
      this.musicTimer = window.setTimeout(schedule, 400);
    };
    schedule();
  }

  stopMusic() {
    if (this.musicTimer !== null) clearTimeout(this.musicTimer);
    this.musicTimer = null;
    if (this.musicGain && this.ctx) {
      const g = this.musicGain;
      g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      setTimeout(() => g.disconnect(), 1200);
    }
    this.musicGain = null;
  }
}

export const sound = new Sound();
