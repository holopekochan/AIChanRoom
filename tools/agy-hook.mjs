#!/usr/bin/env node
import fs from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const charId = process.env.AICHAN_CHARACTER || "gemini";
const urls = [process.env.AICHAN_URL, "http://localhost:5173", "http://localhost:5174", "http://localhost:4173"].filter(Boolean);

async function postStatus(payload) {
  await Promise.allSettled(
    urls.map(async (base) => {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 350);
      try {
        await fetch(`${String(base).replace(/\/$/, "")}/api/aichan/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: ctl.signal,
        });
      } finally {
        clearTimeout(t);
      }
    }),
  );
}

function summarizeTool(toolName) {
  const n = String(toolName || "").toLowerCase();
  if (/read|view|open|cat|ls|find|glob|list/.test(n)) return "Reading files…";
  if (/edit|write|replace|patch|create/.test(n)) return "Editing code…";
  if (/grep|search|web/.test(n)) return "Searching…";
  if (/run|bash|shell|exec|command|terminal/.test(n)) return "Running command…";
  if (/browser|click|navigate|screenshot/.test(n)) return "Testing in browser…";
  if (/test|build|lint/.test(n)) return "Building & testing…";
  return `Using ${String(toolName || "tool").slice(0, 22)}…`;
}

function summarizePrompt(raw) {
  const s = String(raw || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  if (/fix|bug|error|broken|issue|wrong/i.test(s)) return "Fixing an issue…";
  if (/add|create|make|build|implement|new/i.test(s)) return "Building new feature…";
  if (/test|verify|check/i.test(s)) return "Testing & checking…";
  if (/refactor|clean|polish|improve|update|change|move/i.test(s)) return "Polishing code…";
  if (/explain|why|how|what/i.test(s)) return "Looking into it…";
  return "Working on task…";
}

const toolOf = (input) => ({ name: input.toolCall?.name || input.tool_name || "tool", args: input.toolCall?.args ?? input.tool_input ?? {} });

/** Which session and tool call this is about, so the room knows when a "needs you" moment is over. */
function callInfo(input) {
  const { name, args } = toolOf(input);
  const sid = input.session_id || input.conversationId;
  return {
    session: sid ? String(sid) : undefined,
    agent: input.agent_id ? String(input.agent_id) : undefined,
    toolKey: createHash("sha1").update(`${name}:${JSON.stringify(args)}`).digest("hex").slice(0, 16),
    elapsedMs: typeof input.duration_ms === "number" ? input.duration_ms : undefined,
  };
}

function askMessage(toolName) {
  const n = String(toolName || "").toLowerCase();
  if (/askuserquestion|ask_question|request_user_input/.test(n)) return "I have a question for you!";
  if (/exitplanmode/.test(n)) return "My plan is ready. Take a look?";
  if (/edit|write|patch/.test(n)) return "Can I edit this file?";
  if (/bash|shell|exec|command|powershell/.test(n)) return "Can I run this command?";
  if (/web|fetch|browser/.test(n)) return "Can I open this page?";
  return `Can I use ${String(toolName || "this tool").slice(0, 40)}?`;
}

const BUILD_TOOL = /^(tsc|jest|vitest|pytest|eslint|ruff|mypy|cmake|ninja|xcodebuild|ctest|rspec|phpunit|tox|webpack|rollup|gcc|g\+\+|clang(\+\+)?|rustc|javac|make)(\s|$)/;
const BUILD_TASK =
  /^(npm|pnpm|yarn|bun|deno|turbo|nx|cargo|go|gradle|mvn|dotnet|swift|flutter|just|bazel|zig|rake|vite|next|playwright|uv|poetry|python3?)\s(.*[\s:])?(build|test|tests|check|lint|compile|typecheck|type-check|clippy|vet|package|verify|tsc|pytest|unittest)([\s:]|$)/;

/** True for commands that build, test or lint. A grep that finds nothing is not a failed build. */
export function isBuildCommand(command) {
  return String(command || "")
    .split(/&&|\|\||[;|\n]/)
    .some((part) => {
      const cmd = part
        .trim()
        .replace(/^((\w+=\S*|sudo|time|env|npx|bunx|pnpm exec|uv run|poetry run|python3? -m)\s+)+/, "")
        .replace(/^\S*\/(?=\S)/, "")
        .replace(/^(gradle|mvn)w/, "$1");
      return BUILD_TOOL.test(cmd) || BUILD_TASK.test(cmd);
    });
}

/** Codex passes on a command's output but not its exit code, so look for how the common tools say "failed". */
const FAILURE_SIGNS = [
  /npm ERR!|npm error|error TS\d+|\bBUILD FAILED\b|error: could not compile/,
  /=+ .*\b[1-9]\d* failed\b|Tests?:? +.*\b[1-9]\d* failed\b/, // pytest, Vitest, Jest
  /^(g?make|ninja)(\[\d+\])?: (\*\*\* |build stopped)/m,
  /\u2716 \d+ problems? \([1-9]\d* errors?/, // ESLint
  /^error during build:|\u2717 Build failed/m, // Vite
  /^(--- )?FAIL\b/m, // Go tests, Jest
  /^\S+\.go:\d+:\d+: /m, // Go compiler and vet
  /^\S+:\d+:\d+: (fatal )?error:/m, // C and C++
];

/** Codex reports the end of a turn through notify, with its details as the last argument instead of stdin. */
function notifyInfo() {
  try {
    return JSON.parse(process.argv[3] ?? "null");
  } catch {
    return null;
  }
}

/** Codex also runs a hidden turn that only names the chat. That is not finished work. */
export function isTitleTurn(note) {
  if (!/\btitle\b/i.test(String(note?.["input-messages"]?.[0] ?? "").slice(0, 200))) return false;
  try {
    return Object.keys(JSON.parse(note["last-assistant-message"])).join() === "title";
  } catch {
    return false;
  }
}

/** Codex and Antigravity report a finished command and its output together, so read the result from there. */
export function commandFailed(input) {
  if (input.error) return true;
  const r = input.tool_response ?? input.result;
  const code = r?.exit_code ?? r?.exitCode ?? r?.metadata?.exit_code;
  if (typeof code === "number") return code !== 0;
  const text = typeof r === "string" ? r : JSON.stringify(r ?? "");
  const m = text.match(/\bexit(?:ed)?(?: with)?(?: (?:code|status))+:? (-?\d+)/i);
  if (m) return m[1] !== "0";
  return FAILURE_SIGNS.some((re) => re.test(text));
}

async function main() {
  let input = {};
  try {
    const raw = fs.readFileSync(0, "utf8").trim();
    if (raw) input = JSON.parse(raw);
  } catch {}
  const ev = input.hookEventName || input.hook_event_name || process.argv[2] || "";
  const source = process.env.AICHAN_SOURCE || (charId === "claude" ? "Claude Code" : charId === "gpt" ? "Codex" : "Antigravity");
  if (ev === "PreInvocation" || ev === "UserPromptSubmit" || ev === "BeforeAgent" || ev === "Start") {
    const rawPrompt = input.lastUserInput ?? input.prompt ?? "";
    const shortMsg = summarizePrompt(rawPrompt) || `Working in ${source}…`;
    await postStatus({
      character: charId,
      status: "working",
      message: shortMsg,
      streamText: `// ${source} turn #${input.invocationNum ?? 1}\n// ${shortMsg}\n`,
      source: source.toLowerCase(),
      session: callInfo(input).session,
      turn: true,
    });
    process.stdout.write("{}\n");
    return;
  }
  const { name: tool, args } = toolOf(input);
  // the agent stopped to ask for approval or an answer (Antigravity only tells us about its question tool)
  if (ev === "PermissionRequest" || ev === "Elicitation" || (ev === "PreToolUse" && /^(ask_question|AskUserQuestion)$/.test(tool))) {
    await postStatus({
      character: charId,
      status: "waiting",
      message: ev === "Elicitation" ? "I need some details from you!" : askMessage(tool),
      source: source.toLowerCase(),
      ...callInfo(input),
    });
    process.stdout.write("{}\n");
    return;
  }
  if (ev === "PostToolUse" || ev === "PostToolUseFailure" || ev === "PreToolUse") {
    const command = args.command ?? args.CommandLine ?? args.cmd;
    const build = ev !== "PreToolUse" && isBuildCommand(Array.isArray(command) ? command.at(-1) : command);
    const failed = build && !input.is_interrupt && (ev === "PostToolUseFailure" || commandFailed(input));
    await postStatus({
      character: charId,
      status: failed ? "failed" : "working",
      message: failed ? "The build broke…" : summarizeTool(tool),
      streamText: `> ${tool}(${JSON.stringify(args).slice(0, 120)})\n`,
      source: source.toLowerCase(),
      ...callInfo(input),
    });
    process.stdout.write("{}\n");
    return;
  }
  if (ev === "Interrupt") {
    await postStatus({ character: charId, status: "idle", source: source.toLowerCase(), session: callInfo(input).session, turn: true });
    process.stdout.write("{}\n");
    return;
  }
  if (ev === "Stop" || ev === "StopFailure" || ev === "AfterAgent" || ev === "SubagentStop") {
    const note = notifyInfo();
    if (isTitleTurn(note)) return;
    const failed = Boolean(input.error);
    await postStatus({
      character: charId,
      status: failed ? "error" : "done",
      message: failed ? `Hit an error in ${source}.` : `Finished in ${source}!`,
      source: source.toLowerCase(),
      session: callInfo(input).session ?? note?.["thread-id"],
      turn: true,
    });
    process.stdout.write(input.hookEventName === "Stop" ? JSON.stringify({ decision: "stop" }) + "\n" : "{}\n");
    return;
  }
  process.stdout.write("{}\n");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // The agent waits for this script, and a port that never answers would keep Node alive for ten seconds: leave once the output is out.
  main()
    .catch(() => process.stdout.write("{}\n"))
    .finally(() => process.stdout.write("", () => process.exit(0)));
}
