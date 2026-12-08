#!/usr/bin/env node
import fs from "node:fs";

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
    });
    process.stdout.write("{}\n");
    return;
  }
  if (ev === "PostToolUse" || ev === "PreToolUse") {
    const tool = input.toolCall?.name || input.tool_name || "tool";
    const args = input.toolCall?.args ?? input.tool_input ?? {};
    const shortMsg = summarizeTool(tool);
    await postStatus({
      character: charId,
      status: "working",
      message: shortMsg,
      streamText: `> ${tool}(${JSON.stringify(args).slice(0, 120)})\n`,
      source: source.toLowerCase(),
    });
    process.stdout.write("{}\n");
    return;
  }
  if (ev === "Stop" || ev === "AfterAgent" || ev === "SubagentStop") {
    const failed = Boolean(input.error);
    await postStatus({
      character: charId,
      status: failed ? "error" : "done",
      message: failed ? `Hit an error in ${source}.` : `Finished in ${source}!`,
      source: source.toLowerCase(),
    });
    process.stdout.write(input.hookEventName === "Stop" ? JSON.stringify({ decision: "stop" }) + "\n" : "{}\n");
    return;
  }
  process.stdout.write("{}\n");
}

main().catch(() => process.stdout.write("{}\n"));
