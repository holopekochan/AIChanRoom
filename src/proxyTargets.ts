// Services the local helper (npm run dev / npm run preview) can forward to. Shared by vite.config.ts and the game.
export const PROXY_TARGETS: Record<string, string> = {
  openai: "https://api.openai.com",
  anthropic: "https://api.anthropic.com",
  gemini: "https://generativelanguage.googleapis.com",
  openrouter: "https://openrouter.ai",
  deepseek: "https://api.deepseek.com",
  zai: "https://api.z.ai",
  zhipu: "https://open.bigmodel.cn",
  dashscope: "https://dashscope-intl.aliyuncs.com",
  dashscopecn: "https://dashscope.aliyuncs.com",
  moonshot: "https://api.moonshot.ai",
  moonshotcn: "https://api.moonshot.cn",
  minimax: "https://api.minimax.io",
  xai: "https://api.x.ai",
  ark: "https://ark.cn-beijing.volces.com",
  byteplus: "https://ark.ap-southeast.bytepluses.com",
  qianfan: "https://qianfan.baidubce.com",
};
