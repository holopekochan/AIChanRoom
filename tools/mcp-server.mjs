#!/usr/bin/env node
import readline from "node:readline";

const CANDIDATE_URLS = [
  process.env.AICHAN_URL,
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:4173",
].filter(Boolean);

let cachedEndpoint = null;

async function resolveMcpEndpoint() {
  if (cachedEndpoint) return cachedEndpoint;
  for (const base of CANDIDATE_URLS) {
    const clean = String(base).replace(/\/$/, "");
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 800);
      const r = await fetch(`${clean}/api/aichan/state`, { signal: ctl.signal });
      clearTimeout(t);
      if (r.ok) {
        cachedEndpoint = `${clean}/mcp`;
        return cachedEndpoint;
      }
    } catch {}
  }
  return `${String(CANDIDATE_URLS[0] || "http://localhost:5173").replace(/\/$/, "")}/mcp`;
}

async function handleLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    return;
  }
  const id = msg?.id;
  try {
    const url = await resolveMcpEndpoint();
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(msg),
    });
    if (resp.status === 202 || id === undefined || id === null) return;
    const data = await resp.json();
    process.stdout.write(`${JSON.stringify(data)}\n`);
  } catch (err) {
    cachedEndpoint = null;
    if (id === undefined || id === null) return;
    if (msg?.method === "initialize") {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: msg?.params?.protocolVersion || "2025-03-26",
            capabilities: { tools: {} },
            serverInfo: { name: "ai-chan-room-stdio", version: "0.1.0" },
          },
        })}\n`,
      );
      return;
    }
    if (msg?.method === "tools/call") {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: `AI-chan Room server is not reachable (${err.message}). Start it with 'npm run dev'.` }],
          },
        })}\n`,
      );
      return;
    }
    process.stdout.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id,
        error: { code: -32603, message: `AI-chan Room server is not reachable (${err.message}).` },
      })}\n`,
    );
  }
}

let queue = Promise.resolve();
const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on("line", (line) => {
  queue = queue.then(() => handleLine(line));
});
