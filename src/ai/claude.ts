// Claude-chan's connection: the official Anthropic SDK, streaming, straight from the browser.
import Anthropic from "@anthropic-ai/sdk";

export interface ClaudeRun {
  apiKey: string;
  baseURL: string;
  model: string;
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  onText: (delta: string) => void;
  signal: AbortSignal;
}

// Models that accept server-side refusal fallbacks ("default" routes by refusal category).
const FALLBACK_OK = new Set(["claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1", "claude-fable-5"]);

// Only newer models take the effort setting (Claude Haiku 4.5 and older answer it with a 400).
const takesEffort = (m: string) => /claude-(opus|sonnet|haiku|fable|mythos)-5/.test(m) || /claude-opus-4-[5-9]|claude-sonnet-4-[6-9]/.test(m);
const oldModel = (m: string) => /claude-3|claude-(opus|sonnet)-4-[0-1]\b|claude-(opus|sonnet)-4-20/.test(m);

function client(apiKey: string, baseURL: string) {
  return new Anthropic({ apiKey, baseURL, dangerouslyAllowBrowser: true, maxRetries: 1 });
}

export async function runClaude(r: ClaudeRun): Promise<string> {
  const c = client(r.apiKey, r.baseURL);
  const withFallback = FALLBACK_OK.has(r.model);
  const stream = c.beta.messages.stream(
    {
      model: r.model,
      max_tokens: oldModel(r.model) ? 8192 : 32000,
      system: r.system,
      messages: r.messages,
      ...(takesEffort(r.model) ? { output_config: { effort: "medium" as const } } : {}),
      ...(withFallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    },
    { signal: r.signal },
  );
  stream.on("text", (d) => r.onText(d));
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") {
    throw new Error("Claude declined this request (safety refusal). Try rephrasing it.");
  }
  let out = "";
  for (const b of final.content) if (b.type === "text") out += b.text;
  if (final.stop_reason === "max_tokens") out += "\n\n*(answer was cut off at the length limit)*";
  return out;
}

export async function listClaudeModels(apiKey: string, baseURL: string): Promise<string[]> {
  const c = client(apiKey, baseURL);
  const ids: string[] = [];
  for await (const m of c.models.list()) ids.push(m.id);
  return ids;
}

export function describeClaudeError(e: unknown): string | null {
  if (e instanceof Anthropic.AuthenticationError) return "That Claude key was refused. Check it in Settings → AI keys.";
  if (e instanceof Anthropic.PermissionDeniedError) return "This key can't use that model.";
  if (e instanceof Anthropic.NotFoundError) return "Model not found. Press “Load models” in Settings → AI keys and pick one.";
  if (e instanceof Anthropic.RateLimitError) return "Rate limit reached (or no credit left). Try again in a moment.";
  if (e instanceof Anthropic.APIConnectionError) return null; // let the caller explain network/CORS
  if (e instanceof Anthropic.APIError) return `Claude API error ${e.status ?? ""}: ${e.message}`;
  return null;
}
