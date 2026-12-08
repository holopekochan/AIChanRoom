# AI keys

Settings → AI keys → pick a character → choose the service, paste a key, pick a model, Test, Save.

| Service | Typical character |
|---|---|
| OpenAI | GPT-chan |
| Anthropic | Claude-chan |
| Google Gemini | Gemini-chan |
| DeepSeek | DeepSeek-chan |
| Z.ai / Zhipu | GLM-chan |
| Baidu Qianfan | ERNIE-chan |
| Alibaba Model Studio | Qwen-chan |
| Moonshot | Kimi-chan |
| Volcengine Ark / BytePlus | Doubao-chan |
| MiniMax | MiniMax-chan |
| xAI | Grok-chan |
| OpenRouter | anyone (one key for all) |
| Other OpenAI-compatible (e.g. Ollama) | anyone |

- Keys are stored in the browser's localStorage, never in the repo, and are sent only to the service you picked. Errors are shown with keys masked.
- Many services refuse calls straight from a web page. `npm run dev` / `npm run preview` include a small forwarder (`/proxy/<service>`, see `src/proxyTargets.ts` and `vite.config.ts`) that passes calls on and strips cookies. The setting "Send requests through the local helper" turns it on or off.
- A hosted copy (for example a claude.ai page or a static host) cannot reach these services; use the local run for real work.
- Subscriptions (Claude, ChatGPT plans) can't be used from a web page; that would need a helper program on the PC (not built yet, see Roadmap).

## Test mode
`localStorage.setItem("aichan.mock", "1")` and reload: everyone gives pretend, streamed answers. A prompt with "fail" or "error" shows the error path; one with "long" gives a long answer to watch the typing. Builds made with `VITE_DEMO=1` are always in this mode.
