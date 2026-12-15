import { t } from "./i18n";
import { gpuPower } from "./gpuPower";

export interface GpuStat {
  index: number;
  vendor: string;
  name: string;
  arch?: string | null;
  util: number | null;
  memUsedMiB: number | null;
  memTotalMiB: number | null;
  tempC: number | null;
  powerW: number | null;
  powerLimitW: number | null;
  clockMHz: number | null;
  clockMaxMHz: number | null;
  driver: string | null;
  pcieGen: number | null;
  fanPct: number | null;
  unified?: boolean;
  cores?: number | null;
}

export interface GpuJob {
  pid: number;
  name: string;
  detail: string | null;
  kind: string | null;
  startedAt: number | null;
  memMiB: number | null;
  workers: number;
  progress: { epoch: number | null; epochs: number | null; speed: { value: number; unit: string } | null } | null;
}

export interface GpuReport {
  available: boolean;
  host: string;
  platform: string;
  cuda: string | null;
  gpus: GpuStat[];
  jobs: GpuJob[];
  system?: SystemStat;
  at: number;
}

export interface SystemStat {
  cpuModel: string | null;
  threads: number;
  cpuUtil: number | null;
  memUsedMiB: number;
  memTotalMiB: number;
  scope?: string;
}

interface BrowserGpu {
  name: string;
  vendor: string | null;
  arch: string | null;
}

const HISTORY_MS = 60000;
const RETRY_MS = 30000;
const POLL_OPEN_MS = 2000;
const POLL_CLOSED_MS = 5000;

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const pct = (v: number | null, max: number | null) => (v == null || !max ? 0 : Math.max(0, Math.min(100, (v / max) * 100)));

function gb(mib: number | null) {
  return mib == null ? "–" : (mib / 1024).toFixed(1);
}

function memSize(mib: number | null) {
  if (mib == null) return null;
  const g = mib / 1024;
  return `${g >= 10 ? Math.round(g) : g.toFixed(1)} GB`;
}

function since(ms: number | null) {
  if (!ms) return null;
  const s = Math.max(0, (Date.now() - ms) / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
}

function shortName(name: string) {
  return name.replace(/^NVIDIA\s+/i, "").replace(/^GeForce\s+/i, "").replace(/^AMD\s+/i, "");
}

export function cleanRenderer(raw: string): string | null {
  let s = raw.trim();
  const angle = s.match(/^ANGLE \((.*)\)$/);
  if (angle) {
    const parts = angle[1].split(/,\s*/);
    s = parts.length > 1 ? parts[1] : parts[0];
  }
  s = s
    .replace(/^ANGLE Metal Renderer:\s*/i, "")
    .replace(/\s*\(0x[0-9a-f]+\).*$/i, "")
    .replace(/\s+(Direct3D|OpenGL|Vulkan|D3D)\b.*$/i, "")
    .replace(/\((R|TM)\)/gi, "")
    .replace(/\/PCIe.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return s || null;
}

async function detectBrowserGpu(): Promise<BrowserGpu | null> {
  let name: string | null = null;
  let vendor: string | null = null;
  let arch: string | null = null;
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ info?: { vendor?: string; architecture?: string; description?: string } } | null> } };
    const adapter = await nav.gpu?.requestAdapter();
    const info = adapter?.info;
    if (info) {
      vendor = info.vendor || null;
      arch = info.architecture || null;
      if (info.description) name = info.description;
    }
  } catch {}
  if (!name) {
    try {
      const gl = document.createElement("canvas").getContext("webgl");
      const ext = gl?.getExtension("WEBGL_debug_renderer_info");
      if (gl && ext) {
        const raw = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "");
        name = cleanRenderer(raw);
        if (!vendor) vendor = String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || "") || null;
      }
    } catch {}
  }
  if (name && /swiftshader|llvmpipe|software|basic render/i.test(name)) name = null;
  if (vendor && /^google/i.test(vendor)) vendor = null;
  if (!name) return null;
  return { name, vendor, arch };
}

export class GpuPanel {
  readonly pill: HTMLButtonElement;
  private card: HTMLDivElement;
  private report: GpuReport | null = null;
  private browserGpu: BrowserGpu | null = null;
  private history: { at: number; v: number }[] = [];
  private noServer = false;
  private timer = 0;
  private open = false;
  private enabled = false;
  private serverFails = 0;

  constructor() {
    this.pill = document.createElement("button");
    this.pill.className = "gpu-pill";
    this.pill.id = "btn-gpu";
    this.pill.hidden = true;
    this.pill.onclick = (e) => {
      e.stopPropagation();
      this.toggleCard();
    };
    this.card = document.createElement("div");
    this.card.className = "gpu-card";
    this.card.hidden = true;
    this.card.onclick = (e) => {
      const btn = (e.target as HTMLElement).closest("[data-act]") as HTMLElement | null;
      if (btn?.dataset.act === "close") this.close();
      e.stopPropagation();
    };
    document.body.append(this.card);
    document.addEventListener("click", () => this.open && this.close());
    document.addEventListener("keydown", (e) => e.key === "Escape" && this.open && this.close());
    document.addEventListener("visibilitychange", () => this.enabled && this.schedule(0));
    window.addEventListener("resize", () => this.open && this.place());
    void detectBrowserGpu().then((g) => {
      this.browserGpu = g;
      this.render();
    });
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) {
      this.pill.hidden = true;
      this.close();
      window.clearTimeout(this.timer);
      return;
    }
    this.render();
    this.schedule(0);
  }

  close() {
    this.open = false;
    this.card.hidden = true;
    this.pill.classList.remove("on");
  }

  refresh() {
    this.render();
  }

  private toggleCard() {
    if (this.open) return this.close();
    this.open = true;
    this.pill.classList.add("on");
    this.render();
    this.card.hidden = false;
    this.place();
    this.schedule(0);
  }

  private place() {
    const r = this.pill.getBoundingClientRect();
    const w = Math.min(430, window.innerWidth - 20);
    this.card.style.width = `${w}px`;
    const left = Math.max(10, Math.min(window.innerWidth - w - 10, r.left + r.width / 2 - w / 2));
    this.card.style.left = `${left}px`;
    this.card.style.top = `${r.bottom + 12}px`;
    this.card.style.setProperty("--arrow-x", `${Math.max(18, Math.min(w - 18, r.left + r.width / 2 - left))}px`);
  }

  private schedule(delay: number) {
    window.clearTimeout(this.timer);
    if (!this.enabled) return;
    this.timer = window.setTimeout(() => void this.poll(), delay);
  }

  private async poll() {
    if (document.hidden || this.noServer) return;
    let next = this.open ? POLL_OPEN_MS : POLL_CLOSED_MS;
    try {
      const r = await fetch(`${location.origin}/api/aichan/gpu${this.open ? "?jobs=1" : ""}`, { cache: "no-store" });
      const ct = r.headers.get("content-type") || "";
      if (!ct.includes("json")) {
        this.noServer = true;
        this.report = null;
      } else if (r.ok) {
        const prev = this.report;
        this.report = (await r.json()) as GpuReport;
        if (!this.open && prev) this.report.jobs = prev.jobs;
        this.serverFails = 0;
        const g = this.report.gpus[0];
        if (g?.util != null) {
          const now = Date.now();
          this.history.push({ at: now, v: g.util });
          while (this.history.length && now - this.history[0].at > HISTORY_MS) this.history.shift();
        }
      } else throw new Error(String(r.status));
    } catch {
      this.serverFails += 1;
      if (this.serverFails >= 3) {
        this.report = null;
        next = RETRY_MS;
      }
    }
    this.render();
    if (!this.noServer) this.schedule(next);
  }

  private live(): GpuReport | null {
    return this.report && (this.report.available || this.report.system) ? this.report : null;
  }

  private render() {
    if (!this.enabled) return;
    const live = this.live();
    const g = live?.gpus[0];
    const sys = live?.system;
    const sysText = sys ? `<span class="t pc">· CPU ${sys.cpuUtil ?? "–"}% · RAM ${Math.round(pct(sys.memUsedMiB, sys.memTotalMiB))}%</span>` : "";
    if (g) {
      const temp = g.tempC != null ? `<span class="t">${Math.round(g.tempC)}°C</span>` : "";
      this.pill.innerHTML = `🎮 <b>GPU</b> <span class="mini"><i style="width:${pct(g.util, 100)}%"></i></span> ${g.util ?? "–"}% ${temp}${sysText}`;
      this.pill.title = g.name;
    } else if (sys) {
      this.pill.innerHTML = `💻 <b>CPU</b> <span class="mini"><i style="width:${pct(sys.cpuUtil, 100)}%"></i></span> ${sys.cpuUtil ?? "–"}% <span class="t">RAM ${Math.round(pct(sys.memUsedMiB, sys.memTotalMiB))}%</span>`;
      this.pill.title = sys.cpuModel ?? "CPU";
    } else if (this.browserGpu) {
      this.pill.innerHTML = `🎮 <b>GPU</b> <span class="t">${esc(shortName(this.browserGpu.name).slice(0, 22))}</span>`;
      this.pill.title = this.browserGpu.name;
    } else if (this.noServer || this.serverFails >= 3) {
      this.pill.hidden = true;
      return;
    } else {
      this.pill.innerHTML = `🎮 <b>GPU</b>`;
    }
    this.pill.hidden = false;
    this.pill.setAttribute("aria-label", t("gpu.title"));
    if (this.open) this.card.innerHTML = live ? this.liveHtml(live) : this.browserHtml();
  }

  private head(name: string, badge: string, icon = "🎮") {
    return `<div class="gpu-head"><b>${icon} ${esc(name)}</b>${badge}<button class="icon-btn" data-act="close" aria-label="Close">✕</button></div>`;
  }

  private chips(items: (string | null | undefined | false)[]) {
    const list = items.filter(Boolean) as string[];
    return list.length ? `<div class="gpu-chips">${list.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : "";
  }

  private power(name: string | null | undefined, cores?: number | null) {
    const p = gpuPower(name, cores);
    if (!p) return "";
    const items = [
      p.tflops ? `⚡ ${t("gpu.fp32", { n: p.tflops })}` : null,
      p.aiTops ? `${p.aiTops} AI TOPS` : null,
      p.npuTops ? t("gpu.npu", { n: p.npuTops }) : null,
    ].filter(Boolean) as string[];
    return items.length ? `<div class="gpu-chips gpu-power" title="${esc(t("gpu.powerHelp"))}">${items.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : "";
  }

  private row(label: string, v: number, text: string, warm = false) {
    return `<div class="gpu-row"><span class="k">${esc(label)}</span><div class="gpu-bar${warm ? " warm" : ""}"><i style="width:${v.toFixed(1)}%"></i></div><span class="v">${esc(text)}</span></div>`;
  }

  private spark() {
    if (this.history.length < 2) return "";
    const w = 360;
    const hgt = 44;
    const now = Date.now();
    const xs = this.history.map((p) => Math.max(0, w - ((now - p.at) / HISTORY_MS) * w));
    const pts = this.history.map((p, i) => `${xs[i].toFixed(1)},${(hgt - 3 - (p.v / 100) * (hgt - 8)).toFixed(1)}`);
    const line = `M${pts.join(" L")}`;
    const off = xs[0];
    const end = xs[xs.length - 1];
    return `<div class="gpu-spark"><small>${esc(t("gpu.last", { s: HISTORY_MS / 1000 }))}</small><svg viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none"><path d="${line} L${end.toFixed(1)},${hgt} L${off.toFixed(1)},${hgt} Z" class="fill"/><path d="${line}" class="line"/></svg></div>`;
  }

  private liveHtml(r: GpuReport) {
    const host = !r.host || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? "" : `<span class="gpu-host">${esc(t("gpu.host", { host: r.host }))}</span>`;
    const parts = r.gpus.map((g, i) => {
      const head = i === 0 ? this.head(g.name, `<span class="gpu-live">● ${esc(t("gpu.live"))}</span>`) : `<div class="gpu-sub">🎮 ${esc(g.name)}</div>`;
      const chips = this.chips([
        g.arch,
        g.cores ? t("gpu.cores", { n: g.cores }) : null,
        memSize(g.memTotalMiB),
        g.powerLimitW ? `${Math.round(g.powerLimitW)} W` : null,
        g.pcieGen ? `PCIe ${g.pcieGen}.0` : null,
        g.driver ? `${t("gpu.driver")} ${g.driver}` : null,
        i === 0 && r.cuda ? `CUDA ${r.cuda}` : null,
      ]);
      const rows = [
        g.util != null ? this.row(t("gpu.usage"), g.util, `${g.util} %`) : "",
        i === 0 ? this.spark() : "",
        g.memTotalMiB ? this.row(t(g.unified ? "gpu.unified" : "gpu.vram"), pct(g.memUsedMiB, g.memTotalMiB), `${gb(g.memUsedMiB)} / ${gb(g.memTotalMiB)} GB`) : "",
        g.tempC != null ? this.row(t("gpu.temp"), pct(g.tempC, 100), `${Math.round(g.tempC)} °C`, true) : "",
        g.powerW != null ? this.row(t("gpu.power"), pct(g.powerW, g.powerLimitW), g.powerLimitW ? `${Math.round(g.powerW)} / ${Math.round(g.powerLimitW)} W` : `${Math.round(g.powerW)} W`, true) : "",
        g.clockMHz != null ? this.row(t("gpu.clock"), pct(g.clockMHz, g.clockMaxMHz), `${g.clockMHz} MHz`) : "",
        g.fanPct != null ? this.row(t("gpu.fan"), g.fanPct, `${g.fanPct} %`) : "",
      ].join("");
      return head + chips + this.power(g.name, g.cores) + rows;
    });
    const jobs = r.jobs.length
      ? r.jobs
          .map((j) => {
            const p = j.progress;
            const meta = [j.kind, since(j.startedAt) && t("gpu.running", { time: since(j.startedAt)! }), p?.speed ? `${p.speed.value} ${p.speed.unit}` : null, j.memMiB ? `${gb(j.memMiB)} GB` : null]
              .filter(Boolean)
              .join(" · ");
            const prog =
              p?.epoch != null && p.epochs
                ? `<div class="gpu-prog"><span>${esc(t("gpu.epoch", { n: p.epoch, total: p.epochs }))}</span><div class="gpu-bar"><i style="width:${pct(p.epoch, p.epochs)}%"></i></div><span>${Math.round(pct(p.epoch, p.epochs))} %</span></div>`
                : "";
            return `<div class="gpu-task"><b>${esc(j.name)}${j.detail ? ` · ${esc(j.detail)}` : ""}</b><div class="sub">${esc(meta)}</div>${prog}</div>`;
          })
          .join("")
      : `<div class="gpu-empty">${esc(t("gpu.idle"))}</div>`;
    const sys = r.system;
    const pc = sys
      ? `${r.gpus.length ? `<div class="gpu-sec">${esc(t("gpu.pc"))}${r.platform === "wsl" && sys.scope !== "windows" ? `<span class="gpu-host">${esc(t("gpu.wsl"))}</span>` : ""}</div>` : this.head(sys.cpuModel ?? "CPU", "", "💻")}${this.chips([
          r.gpus.length ? sys.cpuModel : null,
          sys.threads ? t("gpu.threads", { n: sys.threads }) : null,
          memSize(sys.memTotalMiB) && `${memSize(sys.memTotalMiB)} RAM`,
        ])}${sys.cpuUtil != null ? this.row(t("gpu.cpu"), sys.cpuUtil, `${sys.cpuUtil} %`) : ""}${this.row(t("gpu.ram"), pct(sys.memUsedMiB, sys.memTotalMiB), `${gb(sys.memUsedMiB)} / ${gb(sys.memTotalMiB)} GB`)}`
      : "";
    const running = r.gpus.length && (r.platform === "linux" || r.platform === "wsl" || r.platform === "win32") ? `<div class="gpu-sec">${esc(t("gpu.now"))}${host}</div>${jobs}` : "";
    return `${parts.join("")}${pc}${running}`;
  }

  private browserHtml() {
    const b = this.browserGpu;
    const head = this.head(b?.name ?? "GPU", "");
    const nav = navigator as Navigator & { deviceMemory?: number };
    const chips = this.chips([
      b?.vendor && !b.name.toLowerCase().includes(b.vendor.toLowerCase()) ? b.vendor : null,
      b?.arch,
      navigator.hardwareConcurrency ? t("gpu.threads", { n: navigator.hardwareConcurrency }) : null,
      nav.deviceMemory ? `${nav.deviceMemory}+ GB RAM` : null,
    ]);
    return `${head}${chips}${this.power(b?.name)}<div class="gpu-empty">${esc(t("gpu.browserOnly"))}</div>`;
  }
}
