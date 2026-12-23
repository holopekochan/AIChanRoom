import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createGpuReader } from "./gpu-info.mjs";

const HOOK_SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "agy-hook.mjs");
const MCP_SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "mcp-server.mjs");
const HOOK_FILES = {
  agy: path.join(os.homedir(), ".gemini", "config", "hooks.json"),
  claude: path.join(os.homedir(), ".claude", "settings.json"),
  codex: path.join(os.homedir(), ".codex", "config.toml"),
};
const MCP_FILES = {
  agy: path.join(os.homedir(), ".gemini", "antigravity", "mcp_config.json"),
  claude: path.join(os.homedir(), ".claude.json"),
  codex: path.join(os.homedir(), ".codex", "config.toml"),
};

function readJsonFile(file) {
  try {
    if (!fs.existsSync(file)) return {};
    const raw = fs.readFileSync(file, "utf8").trim();
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function hasHookInstalled(target) {
  try {
    const file = HOOK_FILES[target];
    if (!file || !fs.existsSync(file)) return false;
    return fs.readFileSync(file, "utf8").includes("agy-hook.mjs");
  } catch {
    return false;
  }
}

const CODEX_HOOKS_FILE = path.join(os.homedir(), ".codex", "hooks.json");

let claudeVersion;
/** Claude Code before 2.1.233 can drop every hook in settings.json when it meets an event name it doesn't know. */
function claudeEvents() {
  if (claudeVersion === undefined) {
    claudeVersion = null;
    try {
      const bin = resolveBin("claude");
      const m = bin && execFileSync(bin, ["--version"], { encoding: "utf8", timeout: 8000, env: cliEnv(bin) }).match(/(\d+)\.(\d+)\.(\d+)/);
      if (m) claudeVersion = Number(m[1]) * 1e6 + Number(m[2]) * 1e3 + Number(m[3]);
    } catch {}
  }
  const events = ["UserPromptSubmit", "PostToolUse", "Stop"];
  if (claudeVersion >= 2_000_060) events.push("PermissionRequest", "PostToolUseFailure");
  if (claudeVersion >= 2_001_233) events.push("Elicitation", "StopFailure", "Interrupt");
  return events;
}

const isOurHook = (entry) => [entry, ...(Array.isArray(entry?.hooks) ? entry.hooks : [])].some((h) => String(h?.command || "").includes("agy-hook.mjs"));

/** Antigravity's file holds named groups of hooks, and only one group of each name runs, so ours has its own name. */
const AGY_GROUP = "ai-chan-room";

/** Add our hook to a parsed hooks file, or take it out, leaving everyone else's hooks alone. */
function editHookEvents(data, target, action) {
  const own = target === "agy" ? AGY_GROUP : "hooks";
  for (const name of target === "agy" ? Object.keys(data) : [own]) {
    const group = data[name];
    if (!group || typeof group !== "object") continue;
    let ours = false;
    for (const [ev, list] of Object.entries(group)) {
      if (!Array.isArray(list) || !list.some(isOurHook)) continue;
      ours = true;
      const rest = list.filter((entry) => !isOurHook(entry));
      if (rest.length) group[ev] = rest;
      else delete group[ev];
    }
    if (ours && !Object.values(group).some(Array.isArray)) delete data[name];
  }
  if (action !== "install") return;
  if (!data[own] || typeof data[own] !== "object") data[own] = {};
  const add = (ev, entry) => (data[own][ev] = [...(Array.isArray(data[own][ev]) ? data[own][ev] : []), entry]);
  const command = (ev) => `${target === "agy" ? "" : `AICHAN_CHARACTER=${target === "codex" ? "gpt" : "claude"} `}node ${HOOK_SCRIPT} ${ev}`;
  if (target === "agy") {
    // Antigravity takes plain handlers for turn events, and a matcher with handlers for tool events
    for (const ev of ["PreInvocation", "Stop"]) add(ev, { type: "command", command: command(ev) });
    add("PreToolUse", { matcher: "ask_question", hooks: [{ type: "command", command: command("PreToolUse") }] });
    add("PostToolUse", { matcher: "*", hooks: [{ type: "command", command: command("PostToolUse") }] });
    return;
  }
  // Codex says when a turn ends through its notify setting, so its hooks file has no Stop
  const events = target === "codex" ? ["UserPromptSubmit", "PermissionRequest", "PostToolUse"] : claudeEvents();
  for (const ev of events) add(ev, { hooks: [{ type: "command", command: command(ev) }] });
}

/** Installed by an older version of the room, without the "needs you" and failed-build events. */
function hookIsStale(target) {
  if (!hasHookInstalled(target)) return false;
  const file = target === "codex" ? CODEX_HOOKS_FILE : HOOK_FILES[target];
  const want = target === "agy" ? "PreToolUse" : "PermissionRequest";
  if (target === "claude" && !claudeEvents().includes(want)) return false;
  const list = readJsonFile(file)[target === "agy" ? AGY_GROUP : "hooks"]?.[want];
  return !(Array.isArray(list) && list.some(isOurHook));
}

function staleHooks() {
  return { agy: hookIsStale("agy"), claude: hookIsStale("claude"), codex: hookIsStale("codex") };
}

function hookStatus() {
  return { agy: hasHookInstalled("agy"), claude: hasHookInstalled("claude"), codex: hasHookInstalled("codex") };
}

function hasMcpInstalled(target) {
  try {
    const file = MCP_FILES[target];
    if (!file || !fs.existsSync(file)) return false;
    if (target === "codex") {
      return fs.readFileSync(file, "utf8").includes("[mcp_servers.aichan-room]");
    }
    const data = readJsonFile(file);
    return Boolean(data?.mcpServers?.["aichan-room"]);
  } catch {
    return false;
  }
}

function mcpStatus() {
  return { agy: hasMcpInstalled("agy"), claude: hasMcpInstalled("claude"), codex: hasMcpInstalled("codex") };
}

function installOrRemoveMcp(target, action = "install") {
  const file = MCP_FILES[target];
  if (!file) throw new Error(`Unsupported MCP target: ${target}`);
  if (target === "codex") {
    let raw = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    // Strip any existing [mcp_servers.aichan-room] block
    raw = raw.replace(/\n?# aichan-room MCP \(added by AI-chan Room\)\n\[mcp_servers\.aichan-room\][\s\S]*?(?=\n\[|\n*$)/g, "");
    raw = raw.replace(/\n?\[mcp_servers\.aichan-room\][\s\S]*?(?=\n\[|\n*$)/g, "");
    if (action === "install") {
      const escaped = MCP_SCRIPT.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      const block = `\n# aichan-room MCP (added by AI-chan Room)\n[mcp_servers.aichan-room]\ncommand = "node"\nargs = ["${escaped}"]\n`;
      raw = raw.trimEnd() + "\n" + block;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, raw.trimStart(), "utf8");
    return { file, mcp: mcpStatus() };
  }
  const data = readJsonFile(file);
  if (!data.mcpServers || typeof data.mcpServers !== "object") data.mcpServers = {};
  if (action === "install") {
    data.mcpServers["aichan-room"] = { command: "node", args: [MCP_SCRIPT] };
  } else {
    delete data.mcpServers["aichan-room"];
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8");
  return { file, mcp: mcpStatus() };
}

function installOrRemoveHook(target, action = "install") {
  const file = HOOK_FILES[target];
  if (!file) throw new Error(`Unsupported hook target: ${target}`);
  if (target === "codex") {
    let raw = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    raw = raw.replace(/^notify\s*=\s*\[[^\]]*agy-hook\.mjs[^\]]*\]\r?\n?/gm, "");
    if (action === "install") {
      const escaped = HOOK_SCRIPT.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      const line = `notify = ["env", "AICHAN_CHARACTER=gpt", "node", "${escaped}", "Stop"]\n`;
      // Top-level TOML key must appear before any [table] header
      const firstTable = raw.search(/^\[/m);
      if (firstTable === -1) raw = raw.trimEnd() + (raw.trim() ? "\n" : "") + line;
      else raw = raw.slice(0, firstTable) + line + raw.slice(firstTable);
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, raw, "utf8");
    if (action === "install" || fs.existsSync(CODEX_HOOKS_FILE)) {
      const data = readJsonFile(CODEX_HOOKS_FILE);
      editHookEvents(data, "codex", action);
      fs.writeFileSync(CODEX_HOOKS_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    }
    return { file, hooks: hookStatus() };
  }
  const data = readJsonFile(file);
  editHookEvents(data, target, action);

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8");
  return { file, hooks: hookStatus() };
}

const VALID_CHARS = new Set(["gpt", "claude", "gemini", "deepseek", "glm", "ernie", "qwen", "kimi", "doubao", "minimax", "grok"]);
const VALID_STATUS = new Set(["working", "thinking", "waiting", "failed", "done", "error", "idle", "wave", "cheer", "dance", "say"]);
const ALLOWED_CLIS = new Set(["agy", "claude", "codex"]);

const EXTRA_BIN_DIRS = [
  path.join(os.homedir(), ".local", "bin"),
  path.join(os.homedir(), ".npm-global", "bin"),
  path.join(os.homedir(), ".bun", "bin"),
  path.join(os.homedir(), ".claude", "local"),
  path.join(os.homedir(), "bin"),
  path.dirname(process.execPath),
  "/usr/local/bin",
  "/opt/homebrew/bin",
];

function resolveBin(name) {
  const dirs = [...(process.env.PATH || "").split(path.delimiter), ...EXTRA_BIN_DIRS].filter(Boolean);
  const exts = process.platform === "win32" ? (process.env.PATHEXT || ".EXE;.CMD;.BAT").split(";").filter(Boolean).concat("") : [""];
  for (const dir of dirs) {
    for (const ext of exts) {
      const file = path.join(dir, name + ext);
      try {
        fs.accessSync(file, process.platform === "win32" ? fs.constants.F_OK : fs.constants.X_OK);
        if (fs.statSync(file).isFile()) return file;
      } catch {}
    }
  }
  return null;
}

function hasBin(name) {
  return resolveBin(name) !== null;
}

function cliEnv(bin) {
  const dirs = [path.dirname(bin), path.dirname(process.execPath), process.env.PATH || ""];
  return { ...process.env, PATH: dirs.filter(Boolean).join(path.delimiter), NO_COLOR: "1" };
}

function isLocalRequest(req) {
  const addr = req.socket?.remoteAddress ?? "";
  if (addr !== "127.0.0.1" && addr !== "::1" && addr !== "::ffff:127.0.0.1") return false;
  const origin = req.headers?.origin;
  if (!origin) return true;
  try {
    const u = new URL(origin);
    return u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]";
  } catch {
    return false;
  }
}

function readJson(req, maxBytes = 256_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

export function aichanBridgePlugin() {
  const clients = new Set();
  const readGpu = createGpuReader(resolveBin);
  const activeExternal = new Map();
  /** character -> the questions and approvals her agents are waiting on */
  const waits = new Map();
  /** character -> agent sessions seen working for her */
  const sessions = new Map();
  let latestRoomReport = { room: "wood", style: "full", characters: [] };
  const clis = {
    agy: hasBin("agy"),
    claude: hasBin("claude"),
    codex: hasBin("codex"),
  };

  const broadcast = (event) => {
    const frame = `data: ${JSON.stringify(event)}\n\n`;
    for (const c of clients) {
      try {
        c.write(frame);
      } catch {
        clients.delete(c);
      }
    }
  };

  const pruneExpired = () => {
    const now = Date.now();
    for (const [cid, st] of activeExternal) {
      if (now >= st.expiresAt) {
        activeExternal.delete(cid);
        waits.delete(cid);
        sessions.delete(cid);
        broadcast({ type: "status", character: cid, status: "idle", source: "ttl" });
      }
    }
  };
  const pruneTimer = setInterval(pruneExpired, 10_000);
  pruneTimer.unref?.();

  /**
   * Keep "needs you" up until that question is settled. Other sessions, subagents and tools that were
   * already running may still report in while one approval is open, and must not hide it.
   * Returns the message still waiting, if any.
   */
  const settleWaits = (character, status, message, raw) => {
    const mine = waits.get(character) ?? new Map();
    waits.set(character, mine);
    const session = typeof raw?.session === "string" ? raw.session : "";
    const id = `${session}:${raw?.agent ?? ""}`;
    if (status === "waiting") {
      mine.delete(id);
      mine.set(id, { session, message, toolKey: raw?.toolKey, since: Date.now() });
    } else if (!session) mine.clear();
    else if (raw.turn) {
      for (const [k, w] of mine) if (w.session === session) mine.delete(k);
    } else {
      const w = mine.get(id);
      const startedAt = Date.now() - (Number(raw.elapsedMs) || 0);
      if (w && ((raw.toolKey && raw.toolKey === w.toolKey) || startedAt >= w.since)) mine.delete(id);
    }
    return [...mine.values()].pop()?.message;
  };

  const applyStatus = (raw) => {
    const character = String(raw?.character ?? "gemini").toLowerCase().trim();
    if (!VALID_CHARS.has(character)) {
      throw new Error(`Unknown character "${character}". Valid IDs: ${[...VALID_CHARS].join(", ")}`);
    }
    let status = String(raw?.status ?? "working").toLowerCase().trim();
    if (!VALID_STATUS.has(status)) {
      throw new Error(`Unknown status "${status}". Valid values: ${[...VALID_STATUS].join(", ")}`);
    }
    let message = typeof raw?.message === "string" ? raw.message.slice(0, 280) : undefined;
    const streamText = typeof raw?.streamText === "string" ? raw.streamText.slice(0, 8000) : undefined;
    const chatNote = typeof raw?.chatNote === "string" ? raw.chatNote.slice(0, 20000) : undefined;
    const source = typeof raw?.source === "string" ? raw.source.slice(0, 60) : "mcp";
    const isState = ["working", "thinking", "waiting", "failed", "done", "error", "idle"].includes(status);
    if (isState) {
      const session = typeof raw?.session === "string" ? raw.session : "";
      const known = sessions.get(character) ?? new Set();
      sessions.set(character, known);
      const ending = status === "done" || status === "error" || status === "idle";
      // an unknown session (such as an agent's own background chore) can't finish work that others are doing
      if (ending && session && activeExternal.has(character) && known.size && !known.has(session)) {
        return { character, status, ignored: true };
      }
      if (!session && ending) known.clear();
      else if (ending) known.delete(session);
      else if (session) known.add(session);
      const asking = settleWaits(character, status, message || "I need you for a moment!", raw);
      if (asking) {
        status = "waiting";
        message = asking;
      }
    }
    // people can take a while to come back, so a question stays up for an hour
    const ttlSec = typeof raw?.ttlSec === "number" && raw.ttlSec > 0 ? Math.min(3600, raw.ttlSec) : status === "waiting" ? 3600 : 180;

    if (["working", "thinking", "waiting", "failed"].includes(status)) {
      activeExternal.set(character, {
        character,
        // a failed build is a moment, not a state: she is back at work after it
        status: status === "failed" ? "working" : status,
        message: message ?? "",
        source,
        updatedAt: Date.now(),
        expiresAt: Date.now() + ttlSec * 1000,
      });
    } else if (status === "done" || status === "error" || status === "idle") {
      activeExternal.delete(character);
    }

    const payload = { character, status, message, streamText, chatNote, source, ttlSec };
    broadcast({ type: "status", ...payload });
    return payload;
  };

  const mcpTools = [
    {
      name: "aichan_get_status",
      description:
        "Get the current live state of AI-chan Room: active room, style (full/chibi), music state, connected browser tabs, installed local CLIs, and each character's mode, pose, and desk status.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "aichan_set_status",
      description:
        "Control an AI-chan character's live working status and animation in the AI-chan Room web app. Use status='working' when starting or running work (e.g. Antigravity -> character='gemini') so she walks to her desk and types with live text on her PC monitor; use status='waiting' when you need the user's approval or an answer, so she comes to the front and asks for them until the next status; use 'failed' when a build or test breaks but you carry on; use status='done' when finished so she presents with confetti; use 'idle' to stop quietly or 'error' on failure.",
      inputSchema: {
        type: "object",
        properties: {
          character: {
            type: "string",
            description: "Character ID: gemini, claude, gpt, deepseek, glm, ernie, qwen, kimi, doubao, minimax, or grok.",
            enum: [...VALID_CHARS],
          },
          status: {
            type: "string",
            description: "Target status or animation: working, thinking, waiting, failed, done, error, idle, wave, cheer, dance, or say.",
            enum: [...VALID_STATUS],
          },
          message: { type: "string", description: "Optional short speech bubble or status line shown over the character." },
          streamText: { type: "string", description: "Optional code or progress text to stream onto the character's desk PC monitor while working." },
          chatNote: { type: "string", description: "Optional Markdown summary saved into the character's in-game Chat log." },
          source: { type: "string", description: "Optional caller label such as 'antigravity', 'claude-code', or 'codex'." },
          ttlSec: { type: "number", description: "Seconds before a 'working' status auto-expires if no further update arrives (default 180)." },
        },
        required: ["character", "status"],
      },
    },
  ];

  const handleMcp = async (req, res) => {
    if (!isLocalRequest(req)) return sendJson(res, 403, { error: "Localhost only" });
    if (req.method === "DELETE") {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.method === "GET") {
      res.statusCode = 405;
      res.setHeader("Allow", "POST, DELETE");
      res.end();
      return;
    }
    if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });

    let body;
    try {
      body = await readJson(req);
    } catch (e) {
      return sendJson(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: e.message } });
    }

    const handleOne = (msg) => {
      const id = msg?.id;
      const method = msg?.method;
      if (id === undefined || id === null) return null;
      if (method === "initialize") {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: msg?.params?.protocolVersion || "2025-03-26",
            capabilities: { tools: {} },
            serverInfo: { name: "ai-chan-room", version: "0.1.0" },
          },
        };
      }
      if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
      if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: mcpTools } };
      if (method === "tools/call") {
        const name = msg?.params?.name;
        const args = msg?.params?.arguments ?? {};
        try {
          if (name === "aichan_get_status") {
            pruneExpired();
            const state = {
              connectedBrowserTabs: clients.size,
              installedClis: clis,
              activeExternal: [...activeExternal.values()],
              room: latestRoomReport,
            };
            return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(state, null, 2) }] } };
          }
          if (name === "aichan_set_status") {
            const applied = applyStatus(args);
            return {
              jsonrpc: "2.0",
              id,
              result: { content: [{ type: "text", text: JSON.stringify({ ok: true, connectedBrowserTabs: clients.size, applied }) }] },
            };
          }
          return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
        } catch (e) {
          return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: e.message }] } };
        }
      }
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
    };

    if (Array.isArray(body)) {
      const replies = body.map(handleOne).filter(Boolean);
      if (!replies.length) {
        res.statusCode = 202;
        res.end();
        return;
      }
      return sendJson(res, 200, replies);
    }
    const reply = handleOne(body);
    if (!reply) {
      res.statusCode = 202;
      res.end();
      return;
    }
    return sendJson(res, 200, reply);
  };

  const handleCli = async (req, res) => {
    if (!isLocalRequest(req) || req.headers["x-aichan-local"] !== "1") {
      return sendJson(res, 403, { error: "Local CLI bridge only accepts same-origin requests from the local AI-chan Room UI." });
    }
    if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
    let body;
    try {
      body = await readJson(req);
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
    const runner = String(body?.runner ?? "").trim();
    if (!ALLOWED_CLIS.has(runner)) return sendJson(res, 400, { error: `Unsupported CLI runner: ${runner}` });
    const runnerBin = resolveBin(runner);
    if (!runnerBin) return sendJson(res, 404, { error: `Local CLI '${runner}' was not found on PATH.` });

    const model = typeof body?.model === "string" ? body.model.trim() : "";
    const system = typeof body?.system === "string" ? body.system.trim() : "";
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    const transcript = messages.map((m) => `${m?.role === "assistant" ? "Assistant" : "User"}: ${String(m?.content ?? "")}`).join("\n\n");
    const fullPrompt = system ? `${system}\n\n${transcript}` : transcript;

    let args = [];
    let useStdin = true;
    if (runner === "agy") {
      args = ["--sandbox", "--disable-slash-commands"];
      if (model) args.push("--model", model);
      args.push(`-p=${fullPrompt}`);
      useStdin = false;
    } else if (runner === "claude") {
      args = ["-p", "--tools", ""];
      if (model) args.push("--model", model);
    } else {
      args = ["exec", "--skip-git-repo-check", "-s", "read-only", "-"];
      if (model) args.push("-c", `model=${JSON.stringify(model)}`);
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");

    const child = spawn(runnerBin, args, {
      stdio: [useStdin ? "pipe" : "ignore", "pipe", "pipe"],
      env: cliEnv(runnerBin),
    });
    if (useStdin && child.stdin) {
      child.stdin.write(fullPrompt);
      child.stdin.end();
    }

    let stderr = "";
    let stdoutTail = "";
    let closed = false;
    const sendEvt = (ev) => {
      if (closed) return;
      res.write(`data: ${JSON.stringify(ev)}\n\n`);
    };

    child.stdout?.on("data", (chunk) => {
      const s = chunk.toString("utf8");
      stdoutTail = (stdoutTail + s).slice(-1000);
      sendEvt({ type: "delta", text: s });
    });
    child.stderr?.on("data", (chunk) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-2000);
    });
    child.on("error", (err) => {
      sendEvt({ type: "error", message: err.message });
      if (!closed) {
        closed = true;
        res.end();
      }
    });
    child.on("close", (code) => {
      if (closed) return;
      if (code && code !== 0) sendEvt({ type: "error", message: stderr.trim() || stdoutTail.trim() || `${runner} exited with code ${code}` });
      else sendEvt({ type: "done" });
      closed = true;
      res.end();
    });
    res.on("close", () => {
      closed = true;
      if (!child.killed) child.kill("SIGTERM");
    });
  };

  const attach = (middlewares) => {
    middlewares.use("/proxy-ping", (_req, res) => res.end("ok"));
    middlewares.use("/mcp", (req, res) => void handleMcp(req, res));
    middlewares.use("/api/aichan/events", (req, res) => {
      if (!isLocalRequest(req)) return sendJson(res, 403, { error: "Localhost only" });
      pruneExpired();
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.write(`data: ${JSON.stringify({ type: "init", clis, hooks: hookStatus(), hooksStale: staleHooks(), mcp: mcpStatus(), activeExternal: [...activeExternal.values()] })}\n\n`);
      clients.add(res);
      req.on("close", () => clients.delete(res));
    });
    middlewares.use("/api/aichan/state", (req, res) => {
      if (!isLocalRequest(req)) return sendJson(res, 403, { error: "Localhost only" });
      pruneExpired();
      sendJson(res, 200, { connectedBrowserTabs: clients.size, clis, hooks: hookStatus(), mcp: mcpStatus(), activeExternal: [...activeExternal.values()], room: latestRoomReport });
    });
    middlewares.use("/api/aichan/mcp-install", async (req, res) => {
      if (!isLocalRequest(req)) return sendJson(res, 403, { error: "Localhost only" });
      if (req.method === "GET") return sendJson(res, 200, { mcp: mcpStatus() });
      if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
      try {
        const body = await readJson(req, 16_000);
        const target = body?.target;
        const action = body?.action === "remove" ? "remove" : "install";
        if (target === "all") {
          const targets = [clis.agy ? "agy" : null, clis.claude ? "claude" : null, clis.codex ? "codex" : null].filter(Boolean);
          const files = [];
          for (const t of targets) {
            const r = installOrRemoveMcp(t, action);
            files.push(r.file);
          }
          return sendJson(res, 200, { ok: true, installed: targets, files, mcp: mcpStatus() });
        }
        const result = installOrRemoveMcp(target, action);
        sendJson(res, 200, { ok: true, ...result });
      } catch (e) {
        sendJson(res, 400, { error: e.message });
      }
    });
    middlewares.use("/api/aichan/hook", async (req, res) => {
      if (!isLocalRequest(req)) return sendJson(res, 403, { error: "Localhost only" });
      if (req.method === "GET") return sendJson(res, 200, { hooks: hookStatus() });
      if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
      try {
        const body = await readJson(req, 16_000);
        const target = body?.target;
        const action = body?.action === "remove" ? "remove" : "install";
        if (target === "all") {
          const targets = [clis.agy ? "agy" : null, clis.claude ? "claude" : null, clis.codex ? "codex" : null].filter(Boolean);
          const files = [];
          for (const t of targets) {
            const r = installOrRemoveHook(t, action);
            files.push(r.file);
          }
          return sendJson(res, 200, { ok: true, installed: targets, files, hooks: hookStatus(), hooksStale: staleHooks() });
        }
        const result = installOrRemoveHook(target, action);
        sendJson(res, 200, { ok: true, ...result, hooksStale: staleHooks() });
      } catch (e) {
        sendJson(res, 400, { error: e.message });
      }
    });
    middlewares.use("/api/aichan/room-report", async (req, res) => {
      if (!isLocalRequest(req)) return sendJson(res, 403, { error: "Localhost only" });
      if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
      try {
        latestRoomReport = await readJson(req, 64_000);
        sendJson(res, 200, { ok: true });
      } catch (e) {
        sendJson(res, 400, { error: e.message });
      }
    });
    middlewares.use("/api/aichan/status", async (req, res) => {
      if (!isLocalRequest(req)) return sendJson(res, 403, { error: "Localhost only" });
      if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
      try {
        const body = await readJson(req);
        const applied = applyStatus(body);
        sendJson(res, 200, { ok: true, connectedBrowserTabs: clients.size, applied });
      } catch (e) {
        sendJson(res, 400, { error: e.message });
      }
    });
    middlewares.use("/api/aichan/cli-models", (req, res) => {
      if (!isLocalRequest(req)) return sendJson(res, 403, { error: "Localhost only" });
      const u = new URL(req.url || "/", "http://localhost");
      const runner = (u.searchParams.get("runner") || "").trim();
      if (!ALLOWED_CLIS.has(runner)) return sendJson(res, 400, { error: `Unsupported runner: ${runner}` });
      if (runner === "agy" && clis.agy) {
        try {
          const agyBin = resolveBin("agy");
          const out = execFileSync(agyBin, ["models"], { encoding: "utf8", timeout: 10000, env: cliEnv(agyBin) });
          const models = out
            .split(/\r?\n/)
            .map((l) => l.split("\t"))
            .filter((parts) => parts.length >= 2 && parts[1].trim())
            .map((parts) => parts[1].trim());
          return sendJson(res, 200, { models });
        } catch (e) {
          return sendJson(res, 500, { error: e.message });
        }
      }
      if (runner === "claude") return sendJson(res, 200, { models: ["sonnet", "opus", "haiku"] });
      return sendJson(res, 200, { models: ["gpt-5-codex", "o3"] });
    });
    middlewares.use("/api/aichan/cli", (req, res) => void handleCli(req, res));
    middlewares.use("/api/aichan/gpu", async (req, res) => {
      if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
      try {
        const u = new URL(req.url || "/", "http://localhost");
        sendJson(res, 200, await readGpu({ jobs: u.searchParams.get("jobs") === "1", local: isLocalRequest(req) }));
      } catch (e) {
        sendJson(res, 500, { error: e.message });
      }
    });
  };

  return {
    name: "aichan-bridge",
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}
