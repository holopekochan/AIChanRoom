import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const IS_WSL = process.platform === "linux" && /microsoft/i.test(os.release());
const WIN_SMI = "/mnt/c/Windows/System32/nvidia-smi.exe";

function run(bin, args, timeout = 4000) {
  return new Promise((resolve) => {
    execFile(bin, args, { encoding: "utf8", timeout, windowsHide: true }, (err, stdout) => resolve(err ? null : stdout));
  });
}

function findSmi(resolveBin) {
  const found = resolveBin("nvidia-smi");
  if (found) return found;
  const extra = IS_WSL
    ? ["/usr/lib/wsl/lib/nvidia-smi", WIN_SMI]
    : process.platform === "win32"
      ? [path.join(process.env.SystemRoot || "C:\\Windows", "System32", "nvidia-smi.exe"), "C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe"]
      : [];
  return extra.find((f) => fs.existsSync(f)) || null;
}

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};

const GPU_FIELDS = [
  "index",
  "uuid",
  "name",
  "utilization.gpu",
  "memory.used",
  "memory.total",
  "temperature.gpu",
  "power.draw",
  "power.limit",
  "clocks.sm",
  "clocks.max.sm",
  "driver_version",
  "pcie.link.gen.max",
  "fan.speed",
];

async function nvidiaGpus(smi) {
  const out = await run(smi, [`--query-gpu=${GPU_FIELDS.join(",")}`, "--format=csv,noheader,nounits"]);
  if (!out) return null;
  return out
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const c = line.split(",").map((s) => s.trim());
      return {
        index: num(c[0]) ?? 0,
        vendor: "NVIDIA",
        name: c[2],
        util: num(c[3]),
        memUsedMiB: num(c[4]),
        memTotalMiB: num(c[5]),
        tempC: num(c[6]),
        powerW: num(c[7]),
        powerLimitW: num(c[8]),
        clockMHz: num(c[9]),
        clockMaxMHz: num(c[10]),
        driver: c[11],
        pcieGen: num(c[12]),
        fanPct: num(c[13]),
      };
    });
}

let staticCache = null;
async function nvidiaStatic(smi) {
  if (staticCache) return staticCache;
  const [summary, detail] = await Promise.all([run(smi, []), run(smi, ["-q"], 8000)]);
  const cuda = summary?.match(/CUDA (?:UMD )?Version:\s*([\d.]+)/)?.[1] ?? null;
  const archs = [...(detail ?? "").matchAll(/Product Architecture\s*:\s*(.+)/g)].map((m) => m[1].trim());
  const value = { cuda, archs };
  if (summary && detail) staticCache = value;
  return value;
}

function amdGpus() {
  if (process.platform !== "linux" || IS_WSL) return [];
  const gpus = [];
  let cards = [];
  try {
    cards = fs.readdirSync("/sys/class/drm").filter((d) => /^card\d+$/.test(d));
  } catch {
    return [];
  }
  for (const card of cards) {
    const dev = `/sys/class/drm/${card}/device`;
    const read = (f) => {
      try {
        return fs.readFileSync(path.join(dev, f), "utf8").trim();
      } catch {
        return null;
      }
    };
    if (read("vendor") !== "0x1002") continue;
    const busy = read("gpu_busy_percent");
    if (busy == null) continue;
    let tempC = null;
    try {
      const hw = fs.readdirSync(path.join(dev, "hwmon"))[0];
      if (hw) tempC = num(fs.readFileSync(path.join(dev, "hwmon", hw, "temp1_input"), "utf8")) / 1000;
    } catch {}
    const used = num(read("mem_info_vram_used"));
    const total = num(read("mem_info_vram_total"));
    gpus.push({
      index: gpus.length,
      vendor: "AMD",
      name: read("product_name") || "AMD Radeon GPU",
      util: num(busy),
      memUsedMiB: used != null ? used / 1048576 : null,
      memTotalMiB: total != null ? total / 1048576 : null,
      tempC,
      powerW: null,
      powerLimitW: null,
      clockMHz: null,
      clockMaxMHz: null,
      driver: null,
      pcieGen: null,
      fanPct: null,
    });
  }
  return gpus;
}

let clkTck = 100;
let bootTimeMs = null;
function bootTime() {
  if (bootTimeMs != null) return bootTimeMs;
  try {
    const btime = fs.readFileSync("/proc/stat", "utf8").match(/^btime (\d+)/m);
    bootTimeMs = btime ? Number(btime[1]) * 1000 : 0;
  } catch {
    bootTimeMs = 0;
  }
  return bootTimeMs;
}

function procStartMs(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    const ticks = Number(fields[19]);
    const bt = bootTime();
    return bt ? bt + (ticks / clkTck) * 1000 : null;
  } catch {
    return null;
  }
}

function procParent(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    return Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
  } catch {
    return 0;
  }
}

function procCwd(pid) {
  try {
    return fs.readlinkSync(`/proc/${pid}/cwd`);
  } catch {
    return null;
  }
}

function procCmd(pid) {
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").filter(Boolean);
  } catch {
    return [];
  }
}

function usesGpuDevice(pid) {
  try {
    for (const fd of fs.readdirSync(`/proc/${pid}/fd`)) {
      let target = "";
      try {
        target = fs.readlinkSync(`/proc/${pid}/fd/${fd}`);
      } catch {
        continue;
      }
      if (target === "/dev/dxg" || /^\/dev\/(nvidia\d+|nvidia-uvm|dri\/renderD\d+|kfd)$/.test(target)) return true;
    }
  } catch {}
  return false;
}

function argValue(argv, names) {
  for (let i = 0; i < argv.length; i++) {
    for (const n of names) {
      if (argv[i] === n && argv[i + 1]) return argv[i + 1];
      if (argv[i].startsWith(`${n}=`)) return argv[i].slice(n.length + 1);
    }
  }
  return null;
}

const INTERPRETERS = /^(python[\d.]*|node|bun|deno|ruby|java|bash|sh|uv|torchrun|accelerate)$/i;

function describeCmd(argv) {
  if (!argv.length) return { name: "?", detail: null, interpreter: null };
  const exe = path.win32.basename(path.posix.basename(argv[0])).replace(/\.exe$/i, "");
  let name = exe;
  let interpreter = null;
  if (INTERPRETERS.test(exe)) {
    interpreter = exe.replace(/[\d.]+$/, "");
    const mIdx = argv.indexOf("-m");
    const script = mIdx > 0 ? argv[mIdx + 1] : argv.slice(1).find((a) => !a.startsWith("-"));
    if (script) name = mIdx > 0 ? script : path.win32.basename(path.posix.basename(script));
  }
  const outDir = argValue(argv, ["--output-dir", "--output_dir", "--out-dir", "--outdir", "--save-dir", "--save_dir", "--work-dir", "--work_dir", "--run-dir"]);
  return { name, detail: outDir ? path.win32.basename(path.posix.basename(outDir.replace(/[\\/]+$/, ""))) : null, interpreter, outDir };
}

function readTail(file, bytes = 16384) {
  let fd;
  try {
    fd = fs.openSync(file, "r");
    const size = fs.fstatSync(fd).size;
    const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    return buf.toString("utf8");
  } catch {
    return "";
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function trainingProgress(argv, outDir, cwd) {
  const epochsArg = num(argValue(argv, ["--epochs", "--num-epochs", "--num_epochs", "--max-epochs", "--max_epochs"]));
  if (!outDir) return epochsArg ? { epoch: null, epochs: epochsArg, speed: null } : null;
  if (cwd) outDir = path.resolve(cwd, outDir);
  else if (!path.isAbsolute(outDir)) return epochsArg ? { epoch: null, epochs: epochsArg, speed: null } : null;
  let logs = [];
  try {
    logs = fs
      .readdirSync(outDir)
      .filter((f) => /\.(jsonl|txt|log)$/i.test(f))
      .map((f) => path.join(outDir, f))
      .map((f) => ({ f, m: fs.statSync(f).mtimeMs }))
      .sort((a, b) => b.m - a.m)
      .slice(0, 3);
  } catch {
    return epochsArg ? { epoch: null, epochs: epochsArg, speed: null } : null;
  }
  for (const { f } of logs) {
    const lines = readTail(f).trim().split(/\r?\n/).reverse();
    for (const line of lines) {
      const epoch = line.match(/(?<![\w-])"?epoch"?\s*[:=]\s*(\d+)/i);
      if (!epoch) continue;
      const total = line.match(/"?(?:epochs|num_epochs|max_epochs)"?\s*[:=]\s*(\d+)/i);
      const speed = line.match(/"?(images_per_second|img_per_s|samples_per_second|it_per_s|its)"?\s*[:=]\s*([\d.]+)/i);
      return {
        epoch: Number(epoch[1]),
        epochs: epochsArg ?? (total ? Number(total[1]) : null),
        speed: speed ? { value: Number(speed[2]), unit: /image|img/i.test(speed[1]) ? "img/s" : /sample/i.test(speed[1]) ? "samples/s" : "it/s" } : null,
      };
    }
  }
  return epochsArg ? { epoch: null, epochs: epochsArg, speed: null } : null;
}

function linuxGpuProcs(memByPid) {
  if (process.platform !== "linux") return [];
  let pids = [];
  try {
    pids = fs.readdirSync("/proc").filter((d) => /^\d+$/.test(d)).map(Number);
  } catch {
    return [];
  }
  const gpuPids = new Set(pids.filter((p) => p !== process.pid && (memByPid.has(p) || usesGpuDevice(p))));
  const jobs = new Map();
  for (const pid of gpuPids) {
    let root = pid;
    for (let parent = procParent(root); parent > 1 && gpuPids.has(parent); parent = procParent(parent)) root = parent;
    const argv = procCmd(root);
    if (!argv.length) continue;
    const key = argv.join("\0");
    const job = jobs.get(key) ?? { pid: root, argv, memMiB: 0, procs: 0 };
    job.procs += 1;
    job.memMiB += memByPid.get(pid) ?? 0;
    jobs.set(key, job);
  }
  return [...jobs.values()].map((j) => {
    const d = describeCmd(j.argv);
    return {
      pid: j.pid,
      name: d.name,
      detail: d.detail,
      kind: d.interpreter ? `${d.interpreter[0].toUpperCase()}${d.interpreter.slice(1)}` : null,
      startedAt: procStartMs(j.pid),
      memMiB: j.memMiB || null,
      workers: j.procs,
      progress: trainingProgress(j.argv, d.outDir, procCwd(j.pid)),
    };
  });
}

function cpuTimes() {
  let idle = 0;
  let total = 0;
  for (const c of os.cpus()) {
    const t = c.times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
  }
  return { idle, total };
}

export function parseVmStat(text) {
  if (!text) return null;
  const pageSize = Number(text.match(/page size of (\d+) bytes/)?.[1]);
  const pages = (label) => Number(text.match(new RegExp(`^${label}:\\s+(\\d+)`, "m"))?.[1] ?? NaN);
  const anon = pages("Anonymous pages");
  const purgeable = pages("Pages purgeable");
  const wired = pages("Pages wired down");
  const compressed = pages("Pages occupied by compressor");
  if (![pageSize, anon, wired, compressed].every(Number.isFinite)) return null;
  return (anon - (Number.isFinite(purgeable) ? purgeable : 0) + wired + compressed) * pageSize;
}

let lastCpu = cpuTimes();
let lastCpuAt = Date.now();
async function systemStats() {
  if (Date.now() - lastCpuAt > 10000) lastCpu = cpuTimes();
  let now = cpuTimes();
  if (now.total - lastCpu.total < 50) {
    await new Promise((r) => setTimeout(r, 250));
    now = cpuTimes();
  }
  const dTotal = now.total - lastCpu.total;
  const util = dTotal > 0 ? Math.round(Math.max(0, Math.min(100, (1 - (now.idle - lastCpu.idle) / dTotal) * 100))) : null;
  lastCpu = now;
  lastCpuAt = Date.now();
  let totalMiB = os.totalmem() / 1048576;
  let freeMiB = os.freemem() / 1048576;
  if (process.platform === "linux") {
    try {
      const info = fs.readFileSync("/proc/meminfo", "utf8");
      const avail = info.match(/^MemAvailable:\s+(\d+)/m);
      const total = info.match(/^MemTotal:\s+(\d+)/m);
      if (avail) freeMiB = Number(avail[1]) / 1024;
      if (total) totalMiB = Number(total[1]) / 1024;
    } catch {}
  } else if (process.platform === "darwin") {
    const used = parseVmStat(await run("/usr/bin/vm_stat", []));
    if (used != null) freeMiB = totalMiB - used / 1048576;
  }
  const cpus = os.cpus();
  return {
    cpuModel: (cpus[0]?.model || "").trim().replace(/\((R|TM)\)/gi, "").replace(/\s+\d+-Core Processor$/i, "").replace(/\s+/g, " ").trim() || null,
    threads: cpus.length,
    cpuUtil: util,
    memUsedMiB: Math.round(totalMiB - freeMiB),
    memTotalMiB: Math.round(totalMiB),
  };
}

const WSL_POWERSHELL = "/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe";
const WIN_POWERSHELL = IS_WSL
  ? WSL_POWERSHELL
  : process.platform === "win32"
    ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    : null;
const WIN_WORKER_SCRIPT = String.raw`
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$p = Get-CimInstance Win32_Processor
$name = $p[0].Name.Trim()
$threads = ($p | Measure-Object NumberOfLogicalProcessors -Sum).Sum
function Raw { Get-CimInstance Win32_PerfRawData_PerfOS_Processor | Where-Object Name -eq '_Total' }
$prev = Raw
Start-Sleep -Milliseconds 300
while ($null -ne ($line = [Console]::In.ReadLine())) {
  if ($line.StartsWith('procs ')) {
    $ids = @($line.Substring(6).Split(',') | Where-Object { $_ -match '^\d+$' } | ForEach-Object { [int]$_ })
    $list = @()
    if ($ids.Count -gt 0) {
      $filter = ($ids | ForEach-Object { "ProcessId=$_" }) -join ' OR '
      $list = @(Get-CimInstance Win32_Process -Filter $filter | ForEach-Object {
        $start = $null
        if ($_.CreationDate) { $start = [int64](($_.CreationDate.ToUniversalTime() - [datetime]'1970-01-01').TotalMilliseconds) }
        [pscustomobject]@{ pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId; cmd = [string]$_.CommandLine; start = $start }
      })
    }
    [Console]::Out.WriteLine((ConvertTo-Json -Compress -InputObject @($list)))
  } else {
    $cur = Raw
    $dt = [double]$cur.Timestamp_Sys100NS - [double]$prev.Timestamp_Sys100NS
    $cpu = $null
    if ($dt -gt 0) { $cpu = [math]::Round([math]::Max(0, [math]::Min(100, 100 * (1 - ([double]$cur.PercentProcessorTime - [double]$prev.PercentProcessorTime) / $dt)))) }
    $prev = $cur
    $o = Get-CimInstance Win32_OperatingSystem
    [Console]::Out.WriteLine((@{ name = $name; threads = $threads; cpu = $cpu; totalKB = $o.TotalVisibleMemorySize; freeKB = $o.FreePhysicalMemory } | ConvertTo-Json -Compress))
  }
  [Console]::Out.Flush()
}
`;

function createPowerShellWorker() {
  let worker = null;
  let idleTimer = null;
  let broken = !WIN_POWERSHELL || !fs.existsSync(WIN_POWERSHELL);
  let failures = 0;

  function kill(w) {
    if (!w || w.dead) return;
    w.dead = true;
    if (worker === w) worker = null;
    for (const fn of w.waiters.splice(0)) fn(null);
    try {
      w.child.stdin.end();
      w.child.kill();
    } catch {}
  }

  function start() {
    const encoded = Buffer.from(WIN_WORKER_SCRIPT, "utf16le").toString("base64");
    const child = spawn(WIN_POWERSHELL, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    const w = { child, waiters: [], buffer: "", dead: false };
    child.on("error", () => {
      broken = true;
      kill(w);
    });
    child.on("exit", () => kill(w));
    child.stdin.on("error", () => kill(w));
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      w.buffer += chunk;
      let nl;
      while ((nl = w.buffer.indexOf("\n")) >= 0) {
        const line = w.buffer.slice(0, nl).trim();
        w.buffer = w.buffer.slice(nl + 1);
        let value = null;
        try {
          value = JSON.parse(line);
        } catch {}
        w.waiters.shift()?.(value);
      }
    });
    return w;
  }

  return async function request(command) {
    if (broken) return null;
    if (!worker || worker.dead) worker = start();
    const w = worker;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => kill(w), 60000);
    idleTimer.unref?.();
    const result = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        resolve(null);
        kill(w);
      }, 8000);
      w.waiters.push((v) => {
        clearTimeout(timer);
        resolve(v);
      });
      try {
        w.child.stdin.write(`${command}\n`);
      } catch {
        kill(w);
      }
    });
    if (result == null) {
      if (++failures >= 3) broken = true;
      return null;
    }
    failures = 0;
    return result;
  };
}

async function windowsHostStats(request) {
  if (!IS_WSL) return null;
  const result = await request("stats");
  if (!result || typeof result.totalKB !== "number") return null;
  return {
    cpuModel: String(result.name || "").replace(/\((R|TM)\)/gi, "").replace(/\s+\d+-Core Processor$/i, "").replace(/\s+/g, " ").trim() || null,
    threads: Number(result.threads) || 0,
    cpuUtil: typeof result.cpu === "number" ? result.cpu : null,
    memUsedMiB: Math.round((result.totalKB - result.freeKB) / 1024),
    memTotalMiB: Math.round(result.totalKB / 1024),
    scope: "windows",
  };
}

export function splitWindowsCommandLine(line) {
  const args = [];
  let cur = "";
  let quoted = false;
  let started = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\") {
      let n = 0;
      while (line[i] === "\\") {
        n++;
        i++;
      }
      if (line[i] === '"') {
        cur += "\\".repeat(Math.floor(n / 2));
        if (n % 2) cur += '"';
        else {
          quoted = !quoted;
        }
      } else {
        cur += "\\".repeat(n);
        i--;
      }
      started = true;
    } else if (c === '"') {
      quoted = !quoted;
      started = true;
    } else if (!quoted && /\s/.test(c)) {
      if (started) args.push(cur);
      cur = "";
      started = false;
    } else {
      cur += c;
      started = true;
    }
  }
  if (started) args.push(cur);
  return args;
}

export function parseSmiComputePids(table) {
  const pids = [];
  for (const line of (table || "").split(/\r?\n/)) {
    const m = line.match(/^\|\s+\d+\s+\S+\s+\S+\s+(\d+)\s+(C|G|C\+G)\s/);
    if (m && m[2] === "C") pids.push(Number(m[1]));
  }
  return pids;
}

async function windowsGpuProcs(smi, request) {
  const pids = parseSmiComputePids(await run(smi, []));
  if (!pids.length) return [];
  const procs = await request(`procs ${pids.join(",")}`);
  if (!Array.isArray(procs)) return [];
  const byPid = new Map(procs.map((p) => [p.pid, p]));
  const jobs = new Map();
  for (const p of procs) {
    let root = p;
    const seen = new Set([root.pid]);
    while (byPid.has(root.ppid) && !seen.has(root.ppid)) {
      root = byPid.get(root.ppid);
      seen.add(root.pid);
    }
    const job = jobs.get(root.pid) ?? { root, workers: 0 };
    job.workers += 1;
    jobs.set(root.pid, job);
  }
  return [...jobs.values()].map(({ root, workers }) => {
    const argv = splitWindowsCommandLine(root.cmd || "");
    const d = describeCmd(argv);
    return {
      pid: root.pid,
      name: d.name,
      detail: d.detail,
      kind: d.interpreter ? `${d.interpreter[0].toUpperCase()}${d.interpreter.slice(1)}` : null,
      startedAt: typeof root.start === "number" ? root.start : null,
      memMiB: null,
      workers,
      progress: trainingProgress(argv, d.outDir, null),
    };
  });
}

export function parseIoregGpus(text) {
  const gpus = [];
  for (const block of (text || "").split(/\+-o /).slice(1)) {
    const util = block.match(/"Device Utilization %"\s*=\s*(\d+)/);
    if (!util) continue;
    const model = block.match(/"model"\s*=\s*(?:<")?"?([^"\n>]+)"?/);
    const cores = block.match(/"gpu-core-count"\s*=\s*(\d+)/);
    const inUse = block.match(/"In use system memory"\s*=\s*(\d+)/);
    const vramUsed = block.match(/"vramUsedBytes"\s*=\s*(\d+)/);
    const vramTotal = block.match(/"VRAM,totalMB"\s*=\s*(\d+)/);
    const ioClass = block.match(/^(\S+)/);
    const ioName = ioClass?.[1] ?? "";
    const apple = /^AGX/i.test(ioName) || /Apple/i.test(model?.[1] ?? "");
    const unified = apple && !vramTotal;
    gpus.push({
      index: gpus.length,
      vendor: apple ? "Apple" : /AMD|Radeon/i.test(`${ioName} ${model?.[1] ?? ""}`) ? "AMD" : /Intel/i.test(`${ioName} ${model?.[1] ?? ""}`) ? "Intel" : null,
      name: (model?.[1] ?? ioName ?? "GPU").trim(),
      namedByModel: Boolean(model),
      arch: null,
      util: Number(util[1]),
      memUsedMiB: vramUsed ? Number(vramUsed[1]) / 1048576 : inUse ? Number(inUse[1]) / 1048576 : null,
      memTotalMiB: vramTotal ? Number(vramTotal[1]) : unified ? os.totalmem() / 1048576 : null,
      unified,
      cores: cores ? Number(cores[1]) : null,
      tempC: null,
      powerW: null,
      powerLimitW: null,
      clockMHz: null,
      clockMaxMHz: null,
      driver: null,
      pcieGen: null,
      fanPct: null,
    });
  }
  return gpus;
}

let macDisplays = null;
async function macDisplayInfo() {
  if (macDisplays) return macDisplays;
  const out = await run("/usr/sbin/system_profiler", ["SPDisplaysDataType", "-json"], 15000);
  let list = [];
  try {
    list = (JSON.parse(out || "{}").SPDisplaysDataType || []).map((d) => ({
      name: d.sppci_model || d._name || null,
      vendor: /apple/i.test(`${d.spdisplays_vendor} ${d.sppci_model}`) ? "Apple" : /amd|ati|radeon/i.test(`${d.spdisplays_vendor} ${d.sppci_model}`) ? "AMD" : /intel/i.test(`${d.spdisplays_vendor} ${d.sppci_model}`) ? "Intel" : null,
      vramMiB: (() => {
        const m = String(d.spdisplays_vram || d.spdisplays_vram_shared || "").match(/([\d.]+)\s*(GB|MB)/i);
        return m ? Number(m[1]) * (/GB/i.test(m[2]) ? 1024 : 1) : null;
      })(),
    }));
  } catch {}
  if (out) macDisplays = list;
  return list;
}

async function macGpus() {
  if (process.platform !== "darwin") return [];
  const gpus = parseIoregGpus(await run("/usr/sbin/ioreg", ["-r", "-d", "1", "-w", "0", "-c", "IOAccelerator"]));
  if (gpus.some((g) => !g.namedByModel || (!g.unified && g.memTotalMiB == null))) {
    const displays = await macDisplayInfo();
    for (const g of gpus) {
      const d = displays.find((x) => x.vendor && x.vendor === g.vendor) ?? (gpus.length === 1 && displays.length === 1 ? displays[0] : null);
      if (!d) continue;
      if (!g.namedByModel && d.name) g.name = d.name;
      if (!g.unified && g.memTotalMiB == null && d.vramMiB) g.memTotalMiB = d.vramMiB;
    }
  }
  for (const g of gpus) delete g.namedByModel;
  return gpus;
}

async function nvidiaApps(smi) {
  const out = await run(smi, ["--query-compute-apps=pid,process_name,used_memory", "--format=csv,noheader,nounits"]);
  if (!out) return [];
  return out
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(",").map((s) => s.trim());
      const pid = parts[0];
      const mem = parts[parts.length - 1];
      const name = parts.slice(1, -1).join(",");
      return { pid: Number(pid), name, memMiB: num(mem) };
    });
}

export function createGpuReader(resolveBin) {
  let smi;
  const gpuStore = { cache: { at: 0, value: null }, pending: null };
  const jobStore = { cache: { at: 0, value: null }, pending: null };
  const powershell = createPowerShellWorker();

  async function sampleGpus() {
    if (smi === undefined) smi = findSmi(resolveBin);
    let gpus = [];
    let cuda = null;
    if (smi) {
      const [list, stat] = await Promise.all([nvidiaGpus(smi), nvidiaStatic(smi)]);
      gpus = list ?? [];
      cuda = stat.cuda;
      gpus.forEach((g, i) => (g.arch = stat.archs[i] ?? null));
    }
    if (!gpus.length) gpus = amdGpus();
    if (!gpus.length) gpus = await macGpus();
    const system = (await windowsHostStats(powershell)) ?? (await systemStats());
    return { available: gpus.length > 0, host: os.hostname(), platform: IS_WSL ? "wsl" : process.platform, cuda, gpus, system, at: Date.now() };
  }

  async function sampleJobs(hasGpu) {
    if (!hasGpu) return { jobs: [] };
    if (process.platform === "win32") return { jobs: smi ? await windowsGpuProcs(smi, powershell) : [] };
    if (process.platform !== "linux") return { jobs: [] };
    const apps = smi ? await nvidiaApps(smi) : [];
    const memByPid = new Map(apps.filter((a) => a.memMiB != null).map((a) => [a.pid, a.memMiB]));
    return { jobs: linuxGpuProcs(memByPid) };
  }

  function cached(store, ttl, make) {
    if (store.cache.value && Date.now() - store.cache.at < ttl) return Promise.resolve(store.cache.value);
    if (!store.pending) {
      store.pending = make()
        .then((v) => (store.cache = { at: Date.now(), value: v }).value)
        .finally(() => (store.pending = null));
    }
    return store.pending;
  }

  return async function readGpu({ jobs = false, local = true } = {}) {
    const base = await cached(gpuStore, 1500, sampleGpus);
    const out = { ...base, jobs: [] };
    if (jobs) Object.assign(out, await cached(jobStore, 5000, () => sampleJobs(base.available)));
    if (!local) {
      out.host = null;
      out.jobs = out.jobs.map(({ pid, ...j }) => j);
    }
    return out;
  };
}
