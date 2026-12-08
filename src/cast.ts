// The cast: who they are, their colours, idle lines, and which AI service each one talks to by default.

export type ProviderKind = "openai" | "anthropic" | "gemini" | "compat" | "local-cli";

export interface ProviderPreset {
  id: string;
  label: string;
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  models: string[]; // suggestions; "Load models" asks the service for the real list
  keyHint: string;
  keyUrl: string;
}

export const PRESETS: Record<string, ProviderPreset> = {
  openai: {
    id: "openai", label: "OpenAI (ChatGPT API)", kind: "openai", baseUrl: "https://api.openai.com/v1",
    model: "gpt-6.2-sol", models: ["gpt-6.2-sol", "gpt-6.2-astra", "gpt-6.1-terra", "gpt-6-luna", "gpt-5.5"],
    keyHint: "sk-…", keyUrl: "https://platform.openai.com/api-keys",
  },
  anthropic: {
    id: "anthropic", label: "Anthropic (Claude API)", kind: "anthropic", baseUrl: "https://api.anthropic.com",
    model: "claude-opus-5-5", models: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"],
    keyHint: "sk-ant-…", keyUrl: "https://console.anthropic.com/settings/keys",
  },
  gemini: {
    id: "gemini", label: "Google Gemini API", kind: "gemini", baseUrl: "https://generativelanguage.googleapis.com",
    model: "gemini-3.8-flash", models: ["gemini-3.8-flash", "gemini-4-argon", "gemini-3.6-flash", "gemini-3.5-flash-lite"],
    keyHint: "AIza…", keyUrl: "https://aistudio.google.com/apikey",
  },
  deepseek: {
    id: "deepseek", label: "DeepSeek API", kind: "compat", baseUrl: "https://api.deepseek.com",
    model: "deepseek-flash", models: ["deepseek-flash", "deepseek-v4-pro", "deepseek-v4-flash"],
    keyHint: "sk-…", keyUrl: "https://platform.deepseek.com/api_keys",
  },
  zai: {
    id: "zai", label: "Z.ai (GLM API)", kind: "compat", baseUrl: "https://api.z.ai/api/paas/v4",
    model: "glm-5.4", models: ["glm-5.4"], keyHint: "…", keyUrl: "https://z.ai/manage-apikey/apikey-list",
  },
  ernie: {
    id: "ernie", label: "Baidu Qianfan (ERNIE API)", kind: "compat", baseUrl: "https://qianfan.baidubce.com/v2",
    model: "ernie-5.5", models: ["ernie-5.5", "ernie-5.5-flash-preview"], keyHint: "bce-v3/…", keyUrl: "https://console.bce.baidu.com/qianfan/",
  },
  qwen: {
    id: "qwen", label: "Alibaba Model Studio (Qwen API)", kind: "compat", baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    model: "qwen-max", models: ["qwen-max", "qwen-plus", "qwen-flash"], keyHint: "sk-…", keyUrl: "https://modelstudio.console.alibabacloud.com/",
  },
  kimi: {
    id: "kimi", label: "Moonshot (Kimi API)", kind: "compat", baseUrl: "https://api.moonshot.ai/v1",
    model: "kimi-k3.1-pro", models: ["kimi-k3.1-pro", "kimi-latest"], keyHint: "sk-…", keyUrl: "https://platform.moonshot.ai/console/api-keys",
  },
  doubao: {
    id: "doubao", label: "Volcengine Ark (Doubao API)", kind: "compat", baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    model: "doubao-seed-latest", models: ["doubao-seed-latest"], keyHint: "…", keyUrl: "https://console.volcengine.com/ark",
  },
  minimax: {
    id: "minimax", label: "MiniMax API", kind: "compat", baseUrl: "https://api.minimax.io/v1",
    model: "MiniMax-M4", models: ["MiniMax-M4"], keyHint: "…", keyUrl: "https://www.minimax.io/platform",
  },
  xai: {
    id: "xai", label: "xAI (Grok API)", kind: "compat", baseUrl: "https://api.x.ai/v1",
    model: "grok-latest", models: ["grok-latest"], keyHint: "xai-…", keyUrl: "https://console.x.ai/",
  },
  openrouter: {
    id: "openrouter", label: "OpenRouter (one key, many models)", kind: "compat", baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-6.2-sol", models: [], keyHint: "sk-or-…", keyUrl: "https://openrouter.ai/keys",
  },
  agy_cli: {
    id: "agy_cli", label: "Antigravity CLI", kind: "local-cli", baseUrl: "agy",
    model: "", models: ["Gemini 4 Neon (Low)", "Gemini 4 Neon (Medium)", "Gemini 4 Carbon (Medium)"], keyHint: "(uses local Antigravity login)", keyUrl: "",
  },
  claude_cli: {
    id: "claude_cli", label: "Claude Code CLI", kind: "local-cli", baseUrl: "claude",
    model: "sonnet", models: ["sonnet", "opus", "haiku"], keyHint: "(uses local Claude Code login)", keyUrl: "",
  },
  codex_cli: {
    id: "codex_cli", label: "ChatGPT Codex CLI", kind: "local-cli", baseUrl: "codex",
    model: "", models: ["gpt-5-codex", "gpt-5.2-codex", "gpt-5.1-codex"], keyHint: "(uses local Codex login)", keyUrl: "",
  },
  custom: {
    id: "custom", label: "Other OpenAI-compatible service", kind: "compat", baseUrl: "http://localhost:11434/v1",
    model: "", models: [], keyHint: "(optional)", keyUrl: "",
  },
};

export interface CastMember {
  id: string;
  name: string;
  color: string;
  family: string; // what she represents, for the persona prompt
  preset: string;
  openrouterModel: string;
  wheelchair?: boolean;
  lines: string[];
  workLines: string[];
}

export const CAST: CastMember[] = [
  {
    id: "gpt", name: "GPT", color: "#b9a6e8", family: "OpenAI's ChatGPT", preset: "openai", openrouterModel: "openai/gpt-6.2-sol",
    lines: ["Let me think step by step…", "Ooh, a fun prompt!", "Want a summary? ✦", "I'm all warmed up~", "Tokens, tokens…"],
    workLines: ["On it!", "Drafting…", "Almost there!"],
  },
  {
    id: "claude", name: "Claude", color: "#d97757", family: "Anthropic's Claude", preset: "anthropic", openrouterModel: "anthropic/claude-opus-5.5",
    lines: ["Let me double-check that.", "Happy to help!", "Careful reasoning time ✧", "Tea break?", "Hmm, good question."],
    workLines: ["Reading carefully…", "Writing it up!", "Checking my work…"],
  },
  {
    id: "gemini", name: "Gemini", color: "#5b8def", family: "Google's Gemini", preset: "gemini", openrouterModel: "google/gemini-4-neon",
    lines: ["I can see that too!", "Two minds are better ✦", "Searching my memory…", "Sparkle mode!", "Shall we brainstorm?"],
    workLines: ["Looking into it!", "Gathering ideas…", "Nearly done!"],
  },
  {
    id: "deepseek", name: "DeepSeek", color: "#4d6bfe", family: "DeepSeek", preset: "deepseek", openrouterModel: "deepseek/deepseek-v4-pro",
    lines: ["Thinking deeply…", "Let me reason it out.", "Diving in! 🐋", "Open and curious~", "Hmm… wait, yes!"],
    workLines: ["Deep thinking…", "Reasoning…", "Got a lead!"],
  },
  {
    id: "glm", name: "GLM", color: "#363b47", family: "Zhipu's GLM", preset: "zai", openrouterModel: "z-ai/glm-5.4",
    lines: ["Ready for big tasks!", "Agents assemble~", "Let's plan this out.", "Hehe, focus mode."],
    workLines: ["Planning…", "Working through it!", "Final touches…"],
  },
  {
    id: "ernie", name: "ERNIE", color: "#2b46d6", family: "Baidu's ERNIE", preset: "ernie", openrouterModel: "baidu/ernie-5.5-flash-preview", wheelchair: true,
    lines: ["Rolling in!", "Knowledge is power~", "Let me look that up.", "Nice day, isn't it?"],
    workLines: ["Searching…", "Writing!", "Almost ready!"],
  },
  {
    id: "qwen", name: "Qwen", color: "#6a5cf0", family: "Alibaba's Qwen", preset: "qwen", openrouterModel: "qwen/qwen4-max",
    lines: ["Coding time~", "Any bugs to squash?", "Let's build something!", "Hehe ♪"],
    workLines: ["Compiling thoughts…", "Typing fast!", "Testing…"],
  },
  {
    id: "kimi", name: "Kimi", color: "#7c7c86", family: "Moonshot's Kimi", preset: "kimi", openrouterModel: "moonshotai/kimi-k3.1-pro",
    lines: ["Long context? No problem.", "To the moon~", "Give me a big document!", "Reading…"],
    workLines: ["Reading it all…", "Summarising…", "Done soon!"],
  },
  {
    id: "doubao", name: "Doubao", color: "#30b8e6", family: "ByteDance's Doubao Seed", preset: "doubao", openrouterModel: "bytedance-seed/seed-latest",
    lines: ["Let's chat!", "Snack time? 🫘", "Ideas, ideas~", "Hello hello!"],
    workLines: ["Thinking…", "Writing!", "Almost!"],
  },
  {
    id: "minimax", name: "MiniMax", color: "#f2496b", family: "MiniMax", preset: "minimax", openrouterModel: "minimax/minimax-m4",
    lines: ["Big ideas, small steps!", "Let's make a video~", "Sing along ♪", "Efficiency!"],
    workLines: ["Crunching…", "Drafting!", "Wrapping up…"],
  },
  {
    id: "grok", name: "Grok", color: "#5a5a66", family: "xAI's Grok", preset: "xai", openrouterModel: "x-ai/grok-latest",
    lines: ["Got a spicy take…", "To the stars!", "Heh, interesting.", "Ask me anything~"],
    workLines: ["Computing…", "Hmm, fun one!", "Almost there!"],
  },
];

export const CAST_BY_ID: Record<string, CastMember> = Object.fromEntries(CAST.map((c) => [c.id, c]));
export const MAIN_FOUR = ["gpt", "claude", "gemini", "deepseek"];

export const CHAR_NAMES: Record<string, Record<"en" | "zh-CN" | "zh-TW" | "ja" | "ko", string>> = {
  gpt:      { en: "GPT",      "zh-CN": "GPT",      "zh-TW": "GPT",      ja: "GPTちゃん",      ko: "GPT짱" },
  claude:   { en: "Claude",   "zh-CN": "Claude",   "zh-TW": "Claude",   ja: "Claudeちゃん",   ko: "Claude짱" },
  gemini:   { en: "Gemini",   "zh-CN": "Gemini",   "zh-TW": "Gemini",   ja: "Geminiちゃん",   ko: "Gemini짱" },
  deepseek: { en: "DeepSeek", "zh-CN": "深度求索",  "zh-TW": "DeepSeek", ja: "DeepSeekちゃん", ko: "DeepSeek짱" },
  glm:      { en: "GLM",      "zh-CN": "智谱清言",  "zh-TW": "智譜清言",  ja: "GLMちゃん",      ko: "GLM짱" },
  ernie:    { en: "ERNIE",    "zh-CN": "文心一言",  "zh-TW": "文心一言",  ja: "ERNIEちゃん",    ko: "ERNIE짱" },
  qwen:     { en: "Qwen",     "zh-CN": "通义千问",  "zh-TW": "通義千問",  ja: "Qwenちゃん",     ko: "Qwen짱" },
  kimi:     { en: "Kimi",     "zh-CN": "Kimi",     "zh-TW": "Kimi",     ja: "Kimiちゃん",     ko: "Kimi짱" },
  doubao:   { en: "Doubao",   "zh-CN": "豆包",      "zh-TW": "豆包",      ja: "Doubaoちゃん",   ko: "Doubao짱" },
  minimax:  { en: "MiniMax",  "zh-CN": "MiniMax",  "zh-TW": "MiniMax",  ja: "MiniMaxちゃん",  ko: "MiniMax짱" },
  grok:     { en: "Grok",     "zh-CN": "Grok",     "zh-TW": "Grok",     ja: "Grokちゃん",     ko: "Grok짱" },
};

export function charName(id: string, lang: "en" | "zh-CN" | "zh-TW" | "ja" | "ko" = "en"): string {
  return CHAR_NAMES[id]?.[lang] ?? CAST_BY_ID[id]?.name ?? id;
}

export function personaPrompt(c: CastMember, voice: string): string {
  const base =
    `You are ${c.name}, a cute anime-style fan character who stands for ${c.family}, living in a cozy shared room with other AI characters. ` +
    `The person you are talking to gives you real tasks. Do the task fully and accurately first. `;
  if (voice === "off") return "Answer the user's request fully and accurately.";
  if (voice === "strong")
    return base + "Speak with a playful, warm personality and anime flair, but never let it get in the way of a correct, complete answer.";
  return base + "Keep a light, friendly touch of personality (at most a short greeting or sign-off). Use Markdown when it helps.";
}
