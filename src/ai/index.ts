// Sends a task to the AI service linked to a character, streaming the answer back.
// Keys never leave this browser except to go to the service itself (or through your own local helper).
import { CAST_BY_ID, PRESETS, personaPrompt, type ProviderKind } from "../cast";
import { t } from "../i18n";
import { PROXY_TARGETS } from "../proxyTargets";
import { DEMO, store, type KeyConfig } from "../store";
import { describeClaudeError, listClaudeModels, runClaude } from "./claude";

export interface Msg {
  role: "user" | "assistant";
  content: string;
}

let proxyOk: boolean | null = null;
export async function detectProxy(): Promise<boolean> {
  if (DEMO) return (proxyOk = false);
  if (proxyOk !== null) return proxyOk;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 1500);
    const r = await fetch(`${location.origin}/proxy-ping`, { signal: ctl.signal });
    clearTimeout(t);
    proxyOk = r.ok && (await r.text()).trim() === "ok";
  } catch {
    proxyOk = false;
  }
  return proxyOk;
}
export function proxyAvailable() {
  return !!proxyOk;
}

function viaProxy(url: string): string {
  if (!proxyOk || !store.settings.useProxy) return url;
  try {
    const u = new URL(url);
    for (const [id, origin] of Object.entries(PROXY_TARGETS)) {
      if (u.origin === origin) return `${location.origin}/proxy/${id}${u.pathname}${u.search}`.replace(/\/$/, "");
    }
  } catch {
    /* not a full URL */
  }
  return url;
}

interface Resolved {
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  key: string;
  label: string;
}

export function resolveConfig(charId: string): Resolved | null {
  if (mockMode()) return { kind: "compat", baseUrl: "", model: "test-mode", key: "test", label: "Test mode" };
  const saved = store.keys[charId];
  if (saved && PRESETS[saved.preset]?.kind === "local-cli") {
    const p = PRESETS[saved.preset];
    return { kind: "local-cli", baseUrl: p.baseUrl, model: saved.model || p.model, key: "", label: p.label };
  }
  if (saved && (saved.key || saved.preset === "custom")) {
    const p = PRESETS[saved.preset] ?? PRESETS.custom;
    return { kind: p.kind, baseUrl: saved.baseUrl || p.baseUrl, model: saved.model || p.model, key: saved.key, label: p.label };
  }
  if (store.settings.openrouterForAll && store.openrouterKey) {
    const c = CAST_BY_ID[charId];
    return { kind: "compat", baseUrl: PRESETS.openrouter.baseUrl, model: c.openrouterModel, key: store.openrouterKey, label: "OpenRouter" };
  }
  return null;
}

export function modelLabel(charId: string): string {
  const r = resolveConfig(charId);
  if (!r) return "no key yet";
  if (r.kind === "local-cli") return `${r.baseUrl}${r.model ? ` · ${r.model}` : ""} (local CLI)`;
  return r.model;
}

// ---------------------------------------------------------------- SSE helper

async function* sse(resp: Response): AsyncGenerator<string> {
  const reader = resp.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i: number;
      while ((i = buf.search(/\r?\n\r?\n/)) >= 0) {
        const chunk = buf.slice(0, i);
        buf = buf.slice(i).replace(/^\r?\n\r?\n/, "");
        const data = chunk
          .split(/\r?\n/)
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trimStart())
          .join("\n");
        if (data) yield data;
      }
    }
    if (buf.trim().startsWith("data:")) yield buf.trim().slice(5).trimStart();
  } finally {
    // stopped early (or failed): tell the service to stop generating
    reader.cancel().catch(() => {});
  }
}

/** Remove anything that looks like a key from text we show or save. */
export function redact(text: string, key?: string): string {
  let t = text;
  if (key && key.length >= 8) t = t.split(key).join("•••");
  return t
    .replace(/\b(sk-[A-Za-z0-9_-]{4})[A-Za-z0-9_-]{8,}/g, "$1•••")
    .replace(/\b(AIza)[A-Za-z0-9_-]{10,}/g, "$1•••")
    .replace(/(Bearer\s+)[A-Za-z0-9._-]{8,}/gi, "$1•••");
}

async function httpError(resp: Response, service: string): Promise<Error> {
  let detail = "";
  try {
    const t = await resp.text();
    try {
      const j = JSON.parse(t);
      detail = j.error?.message ?? j.message ?? j.error ?? t;
    } catch {
      detail = t;
    }
  } catch {
    /* ignore */
  }
  detail = String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 300);
  if (resp.status >= 500 && !detail.trim()) return new Error(networkHint(service));
  if (resp.status === 401 || resp.status === 403) return new Error(`${service} refused the key (${resp.status}). Check it in Settings → AI keys. ${detail}`);
  if (resp.status === 404) return new Error(`${service}: model or address not found (404). Press “Load models” in Settings → AI keys. ${detail}`);
  if (resp.status === 429) return new Error(`${service}: rate limit or no credit left (429). ${detail}`);
  return new Error(`${service} error ${resp.status}: ${detail}`);
}

// ---------------------------------------------------------------- providers

async function runOpenAI(r: Resolved, system: string, messages: Msg[], onText: (d: string) => void, signal: AbortSignal) {
  const resp = await fetch(viaProxy(`${r.baseUrl.replace(/\/$/, "")}/responses`), {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${r.key}` },
    body: JSON.stringify({
      model: r.model,
      instructions: system,
      input: messages.map((m) => ({ role: m.role, content: m.content })),
      stream: true,
    }),
  });
  if (!resp.ok) throw await httpError(resp, "OpenAI");
  let out = "";
  for await (const data of sse(resp)) {
    if (data === "[DONE]") break;
    let ev: any;
    try {
      ev = JSON.parse(data);
    } catch {
      continue;
    }
    if (ev.type === "response.output_text.delta" && ev.delta) {
      out += ev.delta;
      onText(ev.delta);
    } else if (ev.type === "response.failed" || ev.type === "error") {
      throw new Error(`OpenAI: ${ev.response?.error?.message ?? ev.message ?? "request failed"}`);
    } else if (ev.type === "response.refusal.delta" && ev.delta) {
      out += ev.delta;
      onText(ev.delta);
    } else if (ev.type === "response.incomplete") {
      const why = ev.response?.incomplete_details?.reason;
      const note = `\n\n*(the answer was cut off${why ? `: ${String(why).replace(/_/g, " ")}` : ""})*`;
      out += note;
      onText(note);
    }
  }
  return out;
}

async function runCompat(r: Resolved, system: string, messages: Msg[], onText: (d: string) => void, signal: AbortSignal) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (r.key) headers.Authorization = `Bearer ${r.key}`;
  if (r.baseUrl.includes("openrouter.ai")) {
    headers["X-Title"] = "AI-chan Room (fan game)";
  }
  const resp = await fetch(viaProxy(`${r.baseUrl.replace(/\/$/, "")}/chat/completions`), {
    method: "POST",
    signal,
    headers,
    body: JSON.stringify({ model: r.model, stream: true, messages: [{ role: "system", content: system }, ...messages] }),
  });
  if (!resp.ok) throw await httpError(resp, r.label);
  const ct = resp.headers.get("content-type") ?? "";
  if (!ct.includes("event-stream")) {
    const j = await resp.json();
    const t = j.choices?.[0]?.message?.content ?? "";
    onText(t);
    return t;
  }
  let out = "";
  for await (const data of sse(resp)) {
    if (data === "[DONE]") break;
    let ev: any;
    try {
      ev = JSON.parse(data);
    } catch {
      continue;
    }
    if (ev.error) throw new Error(`${r.label}: ${ev.error.message ?? JSON.stringify(ev.error)}`);
    const d = ev.choices?.[0]?.delta;
    if (d?.content) {
      out += d.content;
      onText(d.content);
    } else if (d?.reasoning_content || d?.reasoning) {
      onText(""); // still thinking: keep the screen busy
    }
  }
  return out;
}

async function runGemini(r: Resolved, system: string, messages: Msg[], onText: (d: string) => void, signal: AbortSignal) {
  const base = r.baseUrl.replace(/\/$/, "");
  const url = viaProxy(`${base}/v1beta/models/${encodeURIComponent(r.model)}:streamGenerateContent?alt=sse`);
  const resp = await fetch(url, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", "x-goog-api-key": r.key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    }),
  });
  if (!resp.ok) throw await httpError(resp, "Gemini");
  let out = "";
  for await (const data of sse(resp)) {
    let ev: any;
    try {
      ev = JSON.parse(data);
    } catch {
      continue;
    }
    if (ev.error) throw new Error(`Gemini: ${ev.error.message}`);
    if (ev.promptFeedback?.blockReason && !ev.candidates?.length) throw new Error(`Gemini blocked this request (${String(ev.promptFeedback.blockReason).toLowerCase().replace(/_/g, " ")}). Try rephrasing it.`);
    const parts = ev.candidates?.[0]?.content?.parts ?? [];
    for (const p of parts) {
      if (p.text && !p.thought) {
        out += p.text;
        onText(p.text);
      }
    }
    const fr = ev.candidates?.[0]?.finishReason;
    if (fr === "SAFETY" || fr === "PROHIBITED_CONTENT") throw new Error("Gemini blocked this answer for safety reasons.");
  }
  return out;
}

async function runLocalCli(r: Resolved, system: string, messages: Msg[], onText: (d: string) => void, signal: AbortSignal) {
  const resp = await fetch(`${location.origin}/api/aichan/cli`, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", "X-Aichan-Local": "1" },
    body: JSON.stringify({ runner: r.baseUrl, model: r.model, system, messages }),
  });
  if (!resp.ok) throw await httpError(resp, r.label);
  let out = "";
  for await (const data of sse(resp)) {
    let ev: any;
    try {
      ev = JSON.parse(data);
    } catch {
      continue;
    }
    if (ev.type === "delta" && ev.text) {
      out += ev.text;
      onText(ev.text);
    } else if (ev.type === "error") {
      throw new Error(`${r.label}: ${ev.message || "CLI failed"}`);
    } else if (ev.type === "done") {
      break;
    }
  }
  return out;
}

function networkHint(label: string): string {
  const local = proxyAvailable();
  return local
    ? `Couldn't reach ${label}. Check your internet connection and the service address in Settings → AI keys.`
    : `Couldn't reach ${label} from this page. Some services block requests from web pages. Run the game on your PC with “npm run dev” (it includes a local helper that passes requests on), or use an OpenRouter key.`;
}

/** Test mode for play-testing without keys: localStorage["aichan.mock"] = "1" streams a canned answer. */
async function mockRun(charId: string, messages: Msg[], onText: (d: string) => void, signal: AbortSignal): Promise<string> {
  const q = messages[messages.length - 1]?.content ?? "";
  if (/fail|error/i.test(q)) {
    await new Promise((r) => setTimeout(r, 1500));
    throw new Error("Test error: the pretend service said no (this is test mode).");
  }
  const text =
    `Here's my answer from **${CAST_BY_ID[charId].name}** (test mode):\n\n` +
    `1. First, I read your request: *${q.slice(0, 80)}*\n2. Then I thought about it carefully.\n3. Finally I wrote this reply.\n\n` +
    // "long" in the prompt: a longer pretend answer, to watch her type for a while
    (/\blong\b/i.test(q) ? "A little more, line by line, so you can watch the screen fill up.\n\n".repeat(14) : "") +
    "```js\nconsole.log('hello from the AI-chan room');\n```\n\nHope that helps! ✦";
  const delay = 2500 + Math.random() * 2500;
  await new Promise((r) => setTimeout(r, delay * 0.4));
  let out = "";
  for (let i = 0; i < text.length; i += 6) {
    if (signal.aborted) throw new Error("Stopped.");
    const d = text.slice(i, i + 6);
    out += d;
    onText(d);
    await new Promise((r) => setTimeout(r, 40));
  }
  return out;
}

export function mockMode() {
  if (DEMO) return true;
  try {
    return localStorage.getItem("aichan.mock") === "1";
  } catch {
    return false;
  }
}

/** Turn raw HTTP / CLI stderr dumps (like Codex banners or 429 JSON) into a short, clear message. */
function friendlyAiError(raw: string, label: string): string {
  const clean = raw.replace(/\r/g, "").trim();
  const lower = clean.toLowerCase();
  if (/^stopped\.?$/i.test(clean) || /^no_key$/i.test(clean)) return clean;

  // Usage / quota / rate limit (429, Codex usage limit, Gemini RESOURCE_EXHAUSTED, Claude rate_limit)
  if (
    /\b429\b|usage limit|rate[ _-]?limit|resource_exhausted|too many requests|quota exceeded|hit your .*limit/i.test(clean)
  ) {
    const retryMatch =
      clean.match(/try again (?:at|in) [^.\n]+/i) ||
      clean.match(/resets? (?:in|at) [^.\n]+/i) ||
      clean.match(/retry after [^.\n]+/i);
    const urlMatch = clean.match(/https?:\/\/[^\s)]+/i);
    const parts: string[] = [];
    if (retryMatch) parts.push(retryMatch[0].trim());
    if (urlMatch) parts.push(urlMatch[0].replace(/[.,;]+$/, ""));
    const extra = parts.length ? ` (${parts.join(" · ")})` : "";
    return t("err.quota", { label, extra });
  }

  // Billing / insufficient balance (402, insufficient_quota, credit balance)
  if (/\b402\b|insufficient[_ ]?(?:quota|balance|credits?)|credit balance|billing|out of credits/i.test(lower)) {
    return t("err.billing", { label });
  }

  // Auth / API key / CLI login (401, 403, invalid_api_key, expired_secret_key, not logged in)
  if (
    /\b401\b|\b403\b|invalid[_ ]?api[_ ]?key|expired[_ ]?secret[_ ]?key|unauthorized|authentication|not logged in|please log in|permission denied/i.test(lower)
  ) {
    return t("err.auth", { label });
  }

  // Model not found / invalid model
  if (/\b404\b|model[_ ]?not[_ ]?found|unknown model|invalid_value|does not exist|not supported for this/i.test(lower)) {
    return t("err.model", { label });
  }

  // Context length / too many tokens
  if (/\b413\b|context[_ ]?length|maximum context|too many tokens|prompt is too long|token limit/i.test(lower)) {
    return t("err.context", { label });
  }

  // Temporary server error / overloaded
  if (/\b50[0234]\b|\b529\b|overloaded|service unavailable|bad gateway|internal server error/i.test(lower)) {
    return t("err.server", { label });
  }

  // Timeout
  if (/timed? ?out|etimedout/i.test(lower)) {
    return t("err.timeout", { label });
  }

  // Strip noisy CLI banners/headers (e.g. Codex v0.x, workdir, session id, echoed system prompt)
  const errLines = clean
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^error:/i.test(l))
    .map((l) => l.replace(/^error:\s*/i, "").trim());
  if (errLines.length) {
    const uniq = [...new Set(errLines)];
    return `${label}: ${uniq[0]}`;
  }
  const meaningful = clean
    .split("\n")
    .map((l) => l.trim())
    .filter(
      (l) =>
        l &&
        !/^-{4,}$/.test(l) &&
        !/^(workdir|model|provider|approval|sandbox|reasoning|session id|user|assistant):/i.test(l) &&
        !/^OpenAI Codex v/i.test(l) &&
        !/^You are .+, a cute anime-style/i.test(l),
    );
  const summary = meaningful[meaningful.length - 1] || clean;
  return summary.startsWith(label) ? summary.slice(0, 260) : `${label}: ${summary.slice(0, 240)}`;
}

/** Runs one task for a character. Resolves with the full answer text. */
export async function runTask(charId: string, messages: Msg[], onText: (d: string) => void, signal: AbortSignal): Promise<string> {
  if (mockMode()) return mockRun(charId, messages, onText, signal);
  const r = resolveConfig(charId);
  if (!r) throw new Error("NO_KEY");
  const c = CAST_BY_ID[charId];
  const system = personaPrompt(c, store.settings.voice);
  try {
    if (r.kind === "local-cli") return await runLocalCli(r, system, messages, onText, signal);
    if (r.kind === "anthropic") {
      const baseURL = viaProxy(r.baseUrl.replace(/\/$/, ""));
      return await runClaude({ apiKey: r.key, baseURL, model: r.model, system, messages, onText, signal });
    }
    if (r.kind === "openai") return await runOpenAI(r, system, messages, onText, signal);
    if (r.kind === "gemini") return await runGemini(r, system, messages, onText, signal);
    return await runCompat(r, system, messages, onText, signal);
  } catch (e) {
    if (signal.aborted) throw new Error("Stopped.");
    const claudeMsg = r.kind === "anthropic" ? describeClaudeError(e) : null;
    if (claudeMsg) throw new Error(redact(friendlyAiError(claudeMsg, r.label), r.key));
    if (e instanceof TypeError || /Connection error|Failed to fetch|NetworkError|Load failed/i.test(String((e as Error)?.message))) {
      throw new Error(networkHint(r.label));
    }
    throw new Error(redact(friendlyAiError((e as Error)?.message ?? String(e), r.label), r.key));
  }
}

export async function listModels(cfg: KeyConfig): Promise<string[]> {
  try {
    return await listModelsRaw(cfg);
  } catch (e) {
    if (e instanceof TypeError) throw new Error(networkHint(PRESETS[cfg.preset]?.label ?? "the service"));
    throw new Error(redact((e as Error).message ?? String(e), cfg.key));
  }
}

async function listModelsRaw(cfg: KeyConfig): Promise<string[]> {
  const p = PRESETS[cfg.preset] ?? PRESETS.custom;
  if (p.kind === "local-cli") {
    const resp = await fetch(`${location.origin}/api/aichan/cli-models?runner=${encodeURIComponent(p.baseUrl)}`);
    if (!resp.ok) return [...p.models];
    const j = await resp.json();
    return Array.isArray(j.models) && j.models.length ? j.models : [...p.models];
  }
  const base = (cfg.baseUrl || p.baseUrl).replace(/\/$/, "");
  if (p.kind === "anthropic") return (await listClaudeModels(cfg.key, viaProxy(base))).sort();
  if (p.kind === "gemini") {
    const resp = await fetch(viaProxy(`${base}/v1beta/models?pageSize=200`), { headers: { "x-goog-api-key": cfg.key } });
    if (!resp.ok) throw await httpError(resp, "Gemini");
    const j = await resp.json();
    return (j.models ?? [])
      .filter((m: any) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
      .map((m: any) => String(m.name).replace(/^models\//, ""))
      .sort();
  }
  const headers: Record<string, string> = {};
  if (cfg.key) headers.Authorization = `Bearer ${cfg.key}`;
  const resp = await fetch(viaProxy(`${base}/models`), { headers });
  if (!resp.ok) throw await httpError(resp, p.label);
  const j = await resp.json();
  return (j.data ?? j.models ?? []).map((m: any) => m.id ?? m.name).filter(Boolean).sort();
}

/** A tiny request to check that a key works. */
export async function testKey(charId: string): Promise<string> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 45000);
  try {
    const out = await runTask(charId, [{ role: "user", content: "Say hello in five words or fewer." }], () => {}, ctl.signal);
    return out.trim() || "(empty answer)";
  } finally {
    clearTimeout(t);
  }
}
