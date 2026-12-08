import { BASE } from "./assets";
import { sound } from "./sound";
import { store } from "./store";

export type MusicKind = "bgm" | "synth" | "youtube" | "stream";

export interface MusicTrack {
  id: string;
  title: string;
  subtitle: string;
  kind: MusicKind;
  /** bgm: room id or "auto"; synth: preset; youtube: "video:ID" or "list:ID"; stream: audio URL */
  target: string;
  custom?: boolean;
}

const PLAYLIST_KEY = "aichan.playlist.v1";
const HIDDEN_KEY = "aichan.playlist.hidden.v1";
const STATE_KEY = "aichan.music.state.v1";

export const BUILTIN_TRACKS: MusicTrack[] = [
  {
    id: "yt-default-1",
    title: "Relaxing With Japanese Bamboo Flute , Guzheng, Erhu | Musical Instrument Collection",
    subtitle: "Ambient With Flute · YouTube",
    kind: "youtube",
    target: "video:MzgMBrtrFc4",
  },
  {
    id: "bgm-wood",
    title: "Old Wooden House Afternoon (Google Lyria)",
    subtitle: "Warm acoustic guitar & celesta music box",
    kind: "bgm",
    target: "wood",
  },
  {
    id: "bgm-loft",
    title: "Sunny Tokyo Loft Jazzhop (Google Lyria)",
    subtitle: "Rhodes electric piano & mellow bass",
    kind: "bgm",
    target: "loft",
  },
  {
    id: "bgm-apartment",
    title: "Cozy Apartment Study Lofi (Google Lyria)",
    subtitle: "Soft bells, electric piano & vinyl warmth",
    kind: "bgm",
    target: "apartment",
  },
  {
    id: "bgm-study",
    title: "Magic Study Chamber (Google Lyria)",
    subtitle: "Gentle harp, celesta & warm strings",
    kind: "bgm",
    target: "study",
  },
  {
    id: "synth-tea",
    title: "Afternoon Tea Chords (Synth)",
    subtitle: "Cozy Rhodes synth & soft vinyl crackle",
    kind: "synth",
    target: "tea",
  },
  {
    id: "yt-lofi-hiphop",
    title: "lofi hip hop radio 📚 beats to relax/study to",
    subtitle: "Lofi Girl · YouTube",
    kind: "youtube",
    target: "video:rFZHOHl-L8A",
  },
  {
    id: "yt-synthwave",
    title: "synthwave radio 🌌 beats to chill/game to",
    subtitle: "Lofi Girl · YouTube",
    kind: "youtube",
    target: "video:4xDzrJKXOOY",
  },
];

export function parseMusicInput(raw: string): { kind: "youtube" | "stream"; target: string; label: string } | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) {
    return { kind: "youtube", target: `video:${s}`, label: `YouTube (${s})` };
  }
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = u.pathname.slice(1).split("/")[0];
      if (id) return { kind: "youtube", target: `video:${id}`, label: `YouTube (${id})` };
    }
    if (host.endsWith("youtube.com")) {
      const list = u.searchParams.get("list");
      const v = u.searchParams.get("v");
      if (list && (!v || u.pathname.includes("playlist"))) {
        return { kind: "youtube", target: `list:${list}`, label: `YouTube Playlist (${list.slice(0, 10)}…)` };
      }
      if (v) {
        return { kind: "youtube", target: `video:${v}`, label: `${host.startsWith("music.") ? "YouTube Music" : "YouTube"} (${v})` };
      }
      const embedMatch = /\/embed\/([A-Za-z0-9_-]{11})/.exec(u.pathname);
      if (embedMatch) return { kind: "youtube", target: `video:${embedMatch[1]}`, label: `YouTube (${embedMatch[1]})` };
    }
    if (u.protocol === "https:" || u.protocol === "http:") {
      return { kind: "stream", target: u.toString(), label: u.hostname };
    }
  } catch {
    return null;
  }
  return null;
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export class MusicPlayer {
  customTracks: MusicTrack[] = [];
  current: MusicTrack = BUILTIN_TRACKS[0];
  playing = false;
  paused = false;
  statusText = "Stopped";
  errorText = "";
  roomContext = { room: "wood", night: false };
  private synthStartedAt = 0;

  private listeners: (() => void)[] = [];
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private synthTimer: number | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private fadeEl: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private bgmCheckTimer: number | null = null;
  private crossfading = false;
  private ytPlayer: any = null;
  private ytReady: Promise<any> | null = null;
  private ytHost: HTMLElement | null = null;
  private playToken = 0;
  private wantAutoResume = false;

  constructor() {
    try {
      const raw = localStorage.getItem(PLAYLIST_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.customTracks = parsed.filter((t) => t && typeof t.id === "string" && typeof t.title === "string" && typeof t.target === "string" && t.kind !== "lyria");
        }
      }
    } catch {
      this.customTracks = [];
    }
    try {
      const stRaw = localStorage.getItem(STATE_KEY);
      if (stRaw) {
        const st = JSON.parse(stRaw);
        if (st && typeof st.trackId === "string") {
          const found = [...BUILTIN_TRACKS, ...this.customTracks].find((t) => t.id === st.trackId);
          if (found) this.current = found;
        }
        if (st && st.playing === true) this.wantAutoResume = true;
      }
    } catch {}
  }

  private saveState(playing: boolean) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ playing, trackId: this.current.id }));
    } catch {}
  }

  /** Resume music automatically after the user enters the room if it was playing last session. */
  resumeSaved() {
    if (!this.wantAutoResume || this.playing) return;
    this.wantAutoResume = false;
    void this.play(this.current);
  }

  private hiddenIds: Set<string> = (() => {
    try {
      const raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) || "[]");
      return new Set(Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : []);
    } catch {
      return new Set();
    }
  })();

  tracks(): MusicTrack[] {
    return [...BUILTIN_TRACKS.filter((t) => !this.hiddenIds.has(t.id)), ...this.customTracks];
  }

  on(fn: () => void) {
    this.listeners.push(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  addCustomTrack(title: string, rawUrl: string): MusicTrack | null {
    const parsed = parseMusicInput(rawUrl);
    if (!parsed) return null;
    const t: MusicTrack = {
      id: `custom-${Date.now().toString(36)}`,
      title: title.trim() || parsed.label,
      subtitle: parsed.kind === "youtube" ? "YouTube / YouTube Music" : "Audio stream",
      kind: parsed.kind,
      target: parsed.target,
      custom: true,
    };
    this.customTracks.push(t);
    this.savePlaylist();
    this.emit();
    return t;
  }

  removeCustomTrack(id: string) {
    const wasCurrent = this.current.id === id;
    const before = this.customTracks.length;
    this.customTracks = this.customTracks.filter((t) => t.id !== id);
    if (this.customTracks.length === before) {
      this.hiddenIds.add(id);
      try {
        localStorage.setItem(HIDDEN_KEY, JSON.stringify([...this.hiddenIds]));
      } catch {}
    } else {
      this.savePlaylist();
    }
    if (wasCurrent) {
      this.stop();
      this.current = this.tracks()[0] ?? BUILTIN_TRACKS[0];
    }
    this.emit();
  }

  private savePlaylist() {
    try {
      localStorage.setItem(PLAYLIST_KEY, JSON.stringify(this.customTracks));
    } catch {}
  }

  /** Start the music if a browser autoplay block left it silent (call from a tap or key press). */
  nudge() {
    if (!this.playing && !this.paused) {
      void this.play(this.current);
      return;
    }
    if (this.playing && this.current.kind === "youtube" && this.ytPlayer?.getPlayerState && this.ytPlayer.getPlayerState() !== 1) {
      try {
        this.ytPlayer.playVideo();
      } catch {}
    }
    if (this.playing && this.audioEl?.paused) void this.audioEl.play().catch(() => {});
  }

  setVolume(v: number) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), this.ctx.currentTime, 0.08);
    }
    if (this.audioEl) this.audioEl.volume = Math.max(0, Math.min(1, v));
    if (this.ytPlayer?.setVolume) this.ytPlayer.setVolume(Math.round(Math.max(0, Math.min(1, v)) * 100));
  }

  updateRoomContext(room: string, night: boolean) {
    const changed = this.roomContext.room !== room;
    this.roomContext = { room, night };
    if (changed && this.playing && this.current.kind === "bgm" && this.current.target === "auto") {
      void this.play(this.current);
    }
  }

  attachYoutubeHost(el: HTMLElement) {
    this.ytHost = el;
  }

  private ensureAudio(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext({ sampleRate: 48000 });
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = store.settings.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  async play(track = this.current) {
    sound.stopMusic();
    this.stopInternal(false);
    const token = ++this.playToken;
    this.current = track;
    this.playing = true;
    this.paused = false;
    this.wantAutoResume = false;
    this.saveState(true);
    this.errorText = "";
    this.statusText = "Starting…";
    this.emit();

    if (track.kind === "bgm") {
      const room = track.target === "auto" ? this.roomContext.room : track.target;
      this.startAudio(`${BASE}music/${room}.mp3`, false, "Playing Google Lyria BGM ♪");
      this.startBgmMonitor();
    } else if (track.kind === "synth") {
      this.startSynth(track.target);
    } else if (track.kind === "stream") {
      this.startAudio(track.target, false, "Streaming internet radio ♪");
    } else if (track.kind === "youtube") {
      await this.startYoutube(track.target, token);
    }
  }

  toggle() {
    if (this.playing || this.paused) this.pauseOrResume();
    else void this.play(this.current);
  }

  pauseOrResume() {
    if (!this.playing && !this.paused) {
      void this.play(this.current);
      return;
    }
    if (this.playing) {
      this.playing = false;
      this.paused = true;
      this.saveState(false);
      this.statusText = "Paused";
      if (this.audioEl) this.audioEl.pause();
      if (this.ctx && this.ctx.state === "running") void this.ctx.suspend();
      if (this.ytPlayer?.pauseVideo) {
        try {
          this.ytPlayer.pauseVideo();
        } catch {}
      }
      this.emit();
      return;
    }
    this.playing = true;
    this.paused = false;
    this.saveState(true);
    this.statusText =
      this.current.kind === "bgm"
        ? "Playing Google Lyria BGM ♪"
        : this.current.kind === "synth"
          ? "Playing built-in cozy synth ♪"
          : this.current.kind === "youtube"
            ? "Playing from YouTube ♪"
            : "Streaming internet radio ♪";
    if (this.audioEl && (this.current.kind === "bgm" || this.current.kind === "stream")) {
      void this.audioEl.play().catch(() => {});
    }
    if (this.ctx && this.current.kind === "synth" && this.ctx.state === "suspended") void this.ctx.resume();
    if (this.ytPlayer?.playVideo && this.current.kind === "youtube") {
      try {
        this.ytPlayer.playVideo();
      } catch {}
    }
    this.emit();
  }

  prev() {
    const list = this.tracks();
    const idx = list.findIndex((t) => t.id === this.current.id);
    const prevTrack = list[(idx - 1 + list.length) % list.length];
    void this.play(prevTrack);
  }

  next() {
    const list = this.tracks();
    const idx = list.findIndex((t) => t.id === this.current.id);
    const nextTrack = list[(idx + 1) % list.length];
    void this.play(nextTrack);
  }

  progress(): { current: number; duration: number; seekable: boolean } {
    if ((this.current.kind === "bgm" || this.current.kind === "stream") && this.audioEl) {
      const dur = Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : 0;
      return { current: this.audioEl.currentTime || 0, duration: dur, seekable: dur > 0 };
    }
    if (this.current.kind === "youtube" && this.ytPlayer?.getCurrentTime) {
      try {
        const cur = Number(this.ytPlayer.getCurrentTime()) || 0;
        const dur = Number(this.ytPlayer.getDuration()) || 0;
        return { current: cur, duration: dur, seekable: dur > 0 };
      } catch {
        return { current: 0, duration: 0, seekable: false };
      }
    }
    if (this.current.kind === "synth" && (this.playing || this.paused) && this.ctx) {
      return { current: Math.max(0, this.ctx.currentTime - this.synthStartedAt), duration: 0, seekable: false };
    }
    return { current: 0, duration: 0, seekable: false };
  }

  seek(sec: number) {
    if ((this.current.kind === "bgm" || this.current.kind === "stream") && this.audioEl && Number.isFinite(this.audioEl.duration)) {
      this.audioEl.currentTime = Math.max(0, Math.min(this.audioEl.duration, sec));
    } else if (this.current.kind === "youtube" && this.ytPlayer?.seekTo) {
      try {
        this.ytPlayer.seekTo(Math.max(0, sec), true);
      } catch {}
    }
  }

  stop() {
    this.wantAutoResume = false;
    this.saveState(false);
    this.stopInternal(true);
  }

  private stopInternal(notify: boolean) {
    this.playToken++;
    this.playing = false;
    this.paused = false;
    if (this.synthTimer !== null) {
      clearTimeout(this.synthTimer);
      this.synthTimer = null;
    }
    if (this.noiseNode) {
      try {
        this.noiseNode.stop();
        this.noiseNode.disconnect();
      } catch {}
      this.noiseNode = null;
    }
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.bgmCheckTimer !== null) {
      clearInterval(this.bgmCheckTimer);
      this.bgmCheckTimer = null;
    }
    this.crossfading = false;
    if (this.fadeEl) {
      this.fadeEl.pause();
      this.fadeEl.removeAttribute("src");
      this.fadeEl.load();
      this.fadeEl = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute("src");
      this.audioEl.load();
    }
    if (this.ytPlayer?.stopVideo) {
      try {
        this.ytPlayer.stopVideo();
      } catch {}
    }
    if (notify) {
      this.statusText = "Stopped";
      this.emit();
    }
  }

  private startAudio(url: string, loop: boolean, playingLabel: string) {
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.addEventListener("playing", () => {
        if (this.playing && (this.current.kind === "bgm" || this.current.kind === "stream")) {
          this.statusText = this.current.kind === "bgm" ? "Playing Google Lyria BGM ♪" : "Streaming internet radio ♪";
          this.emit();
        }
      });
      this.audioEl.addEventListener("error", () => {
        if (this.playing && (this.current.kind === "bgm" || this.current.kind === "stream")) {
          this.errorText = "Couldn't play this audio track.";
          this.stopInternal(true);
        }
      });
    }
    this.audioEl.loop = loop;
    this.audioEl.volume = store.settings.volume;
    this.audioEl.src = url;
    this.statusText = playingLabel;
    this.audioEl.play().catch((e) => {
      this.errorText = `Playback blocked or unreachable: ${(e as Error).message}`;
      this.stopInternal(true);
    });
  }

  private startBgmMonitor() {
    if (this.bgmCheckTimer !== null) clearInterval(this.bgmCheckTimer);
    this.bgmCheckTimer = window.setInterval(() => {
      if (!this.playing || this.current.kind !== "bgm" || !this.audioEl || this.crossfading) return;
      const dur = this.audioEl.duration;
      const cur = this.audioEl.currentTime;
      if (Number.isFinite(dur) && dur > 4 && dur - cur <= 2.2) {
        this.crossfadeToNextBgm();
      }
    }, 120);
  }

  private crossfadeToNextBgm() {
    const bgms = this.tracks().filter((t) => t.kind === "bgm");
    if (!bgms.length || !this.audioEl) return;
    this.crossfading = true;
    const idx = bgms.findIndex((t) => t.id === this.current.id);
    const nextTrack = bgms[(idx + 1) % bgms.length];
    const outgoing = this.audioEl;
    this.fadeEl = outgoing;

    const incoming = new Audio();
    const room = nextTrack.target === "auto" ? this.roomContext.room : nextTrack.target;
    incoming.src = `${BASE}music/${room}.mp3`;
    incoming.loop = false;
    incoming.volume = 0;
    incoming.addEventListener("error", () => {
      if (this.playing && this.audioEl === incoming) {
        this.errorText = "Couldn't play this audio track.";
        this.stopInternal(true);
      }
    });
    this.audioEl = incoming;
    this.current = nextTrack;
    this.statusText = "Playing Google Lyria BGM ♪";
    this.emit();

    incoming.play().catch(() => {});
    const targetVol = Math.max(0, Math.min(1, store.settings.volume));
    const startOutVol = outgoing.volume;
    let step = 0;
    const steps = 20;
    if (this.fadeTimer !== null) clearInterval(this.fadeTimer);
    this.fadeTimer = window.setInterval(() => {
      step++;
      const k = Math.min(1, step / steps);
      const v = Math.max(0, Math.min(1, store.settings.volume || targetVol));
      outgoing.volume = Math.max(0, startOutVol * (1 - k));
      incoming.volume = Math.min(1, v * k);
      if (step >= steps) {
        if (this.fadeTimer !== null) clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        outgoing.pause();
        outgoing.removeAttribute("src");
        outgoing.load();
        if (this.fadeEl === outgoing) this.fadeEl = null;
        this.crossfading = false;
      }
    }, 100);
  }

  private startSynth(mode: string) {
    const ctx = this.ensureAudio();
    this.synthStartedAt = ctx.currentTime;
    const out = this.masterGain!;
    this.statusText = "Playing built-in cozy synth ♪";
    this.emit();

    if (mode === "tea") {
      const nBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const nd = nBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * (Math.random() < 0.004 ? 0.18 : 0.012);
      const ns = ctx.createBufferSource();
      ns.buffer = nBuf;
      ns.loop = true;
      const nf = ctx.createBiquadFilter();
      nf.type = "bandpass";
      nf.frequency.value = 1800;
      const ng = ctx.createGain();
      ng.gain.value = 0.08;
      ns.connect(nf).connect(ng).connect(out);
      ns.start();
      this.noiseNode = ns;
    }

    const chords = [
      [349.23, 440.0, 523.25, 659.25],
      [329.63, 392.0, 493.88, 587.33],
      [293.66, 349.23, 440.0, 523.25],
      [261.63, 329.63, 392.0, 493.88],
    ];
    const melody = [523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 659.25];
    let step = 0;
    let t = ctx.currentTime + 0.05;
    const beat = 0.55;

    const tick = () => {
      if (!this.playing || this.current.kind !== "synth") return;
      while (t < ctx.currentTime + 1.2) {
        if (step % 4 === 0) {
          const ch = chords[Math.floor(step / 4) % chords.length];
          for (const freq of ch) {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = "sine";
            o.frequency.value = freq / 2;
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(0.055, t + 0.06);
            g.gain.exponentialRampToValueAtTime(0.0008, t + beat * 3.9);
            o.connect(g).connect(out);
            o.start(t);
            o.stop(t + beat * 4);
          }
        }
        const f = melody[(step + Math.floor(step / 3)) % melody.length];
        if (step % 2 === 0 || Math.random() < 0.45) {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = "sine";
          o.frequency.value = f;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.045, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0008, t + beat * 2.2);
          o.connect(g).connect(out);
          o.start(t);
          o.stop(t + beat * 2.3);
        }
        t += beat;
        step++;
      }
      this.synthTimer = window.setTimeout(tick, 400);
    };
    tick();
  }

  private loadYoutubeApi(): Promise<any> {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (this.ytReady) return this.ytReady;
    this.ytReady = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.onerror = () => {
        this.ytReady = null;
        reject(new Error("Couldn't load YouTube player (check internet connection)."));
      };
      document.head.appendChild(s);
    });
    return this.ytReady;
  }

  private async startYoutube(target: string, token: number) {
    try {
      const YT = await this.loadYoutubeApi();
      if (this.playToken !== token || !this.playing || this.current.kind !== "youtube") return;
      if (!this.ytHost) {
        this.ytHost = document.createElement("div");
        this.ytHost.id = "yt-hidden-host";
        document.body.appendChild(this.ytHost);
      }
      const isList = target.startsWith("list:");
      const id = target.slice(target.indexOf(":") + 1);

      if (this.ytPlayer?.loadVideoById) {
        this.ytPlayer.setVolume(Math.round(store.settings.volume * 100));
        if (isList) this.ytPlayer.loadPlaylist({ list: id, listType: "playlist" });
        else this.ytPlayer.loadVideoById(id);
        this.statusText = "Playing from YouTube ♪";
        this.emit();
        return;
      }

      const mount = document.createElement("div");
      this.ytHost.replaceChildren(mount);
      this.ytPlayer = new YT.Player(mount, {
        width: "280",
        height: "158",
        videoId: isList ? undefined : id,
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          controls: 1,
          ...(isList ? { listType: "playlist", list: id } : {}),
        },
        events: {
          onReady: (e: any) => {
            if (this.playToken !== token || !this.playing || this.current.kind !== "youtube") {
              try {
                e.target.stopVideo();
              } catch {}
              return;
            }
            e.target.setVolume(Math.round(store.settings.volume * 100));
            e.target.playVideo();
            this.statusText = "Playing from YouTube ♪";
            this.emit();
          },
          onStateChange: (e: any) => {
            if (e.data === 1 && this.playing) {
              this.statusText = "Playing from YouTube ♪";
              this.emit();
            }
          },
          onError: () => {
            if (this.playing && this.current.kind === "youtube") {
              this.errorText = "This YouTube video/playlist doesn't allow embedded playback. Try another link or station.";
              this.stopInternal(true);
            }
          },
        },
      });
    } catch (e) {
      this.errorText = (e as Error).message;
      this.stopInternal(true);
    }
  }
}

export const musicPlayer = new MusicPlayer();
