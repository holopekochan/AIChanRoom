<div align="center">

<img src="docs/readme_icon.png" width="128" height="128" alt="AI-chan Room icon" />

# AI-chan Room

A free, non-commercial cozy virtual room that visualizes your AI coding agents' live working status (Claude Code, Codex, Antigravity, and any MCP-compatible agent)—watch 11 AI-chan characters type at their desks while your agents work, celebrate when done, and hang out or chat in between.

[![GitHub Stars](https://img.shields.io/github/stars/holopekochan/AIChanRoom?style=flat-square&logo=github&color=8b5cf6)](https://github.com/holopekochan/AIChanRoom/stargazers)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-3b82f6?style=flat-square)](https://holopekochan.github.io/AIChanRoom/)
[![Characters](https://img.shields.io/badge/Characters-11%20AI--chans-ec4899?style=flat-square)](#features)
[![Rooms](https://img.shields.io/badge/Rooms-4%20Themes-f59e0b?style=flat-square)](#features)
[![License](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-64748b?style=flat-square)](LICENSE)

**English** · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

<br />

<img src="docs/readme_title.webp" width="90%" alt="AI-chan Room showcase" />

</div>

---

> **Live Demo**: https://holopekochan.github.io/AIChanRoom/ *(preview mode with simulated AI replies; run locally with `npm run dev` for your own API keys, local CLIs, and IDE/MCP status linking)*

Runs in the browser on PCs, iPads/tablets, and phones. Give any character a task in Chat and she walks to her desk, types while a real AI writes the answer, and brings it back to you.

**Tested displays & iPad desk companion idea**: I mainly run AI-chan Room on a HUION Kamvas Pro 12 pen display (graphic drawing tablet with screen) as my second monitor. The room has been tested on that drawing tablet, an ultrawide monitor, and a Full HD (1920×1080) monitor. You can also place an **iPad (or tablet)** on your desk as a dedicated cozy companion screen over your **local network** — start the server with `npm run dev:lan` on your PC and open the LAN URL in Safari/Chrome on your iPad (only on a trusted home/local network).

> **Privacy & Self-Hosting Notice**: All settings, chats, and API keys are stored **locally in your browser (`localStorage`) only** and are never sent to any external server other than the AI provider you choose. If you deploy or self-host this project on your own website, you are responsible for securing your deployment (HTTPS, access control, never exposing the local dev bridge/CLI/MCP endpoints to the public internet, and building with `VITE_DEMO=1` for public previews).

---

## Preview

| Tall Style (Old Wooden House) | Chibi Style (Modern Loft) |
| :---: | :---: |
| ![Tall style preview](docs/preview_tall.webp) | ![Chibi style preview](docs/preview_chibi.webp) |

---

## Features

- **11 AI-chan Characters & Tall / Chibi Styles**: Switch anytime between full-proportion (Tall) and Chibi art, with a customizable cast and an interactive room cat.
- **4 Cozy Rooms & Furniture Editor**: Switch between Wood, Loft, Apartment, and Study rooms. Move, rotate (4-way quarter turns), add, and remove furniture, or swap a desk's PC for a laptop.
- **Real AI Chat & Group Meetings**:
  - **Chat**: One-to-one tasks that stream onto her PC screen and into the Chat drawer.
  - **Ask all**: Gather everyone around the meeting table to answer the same prompt and compare responses side by side.
- **No-API-Key Local CLI & IDE Bridge**: Link local CLIs (`agy` / Antigravity, `claude` / Claude Code, `codex` / OpenAI Codex) directly from **Settings → AI keys → IDE & MCP Bridge** without needing API keys.
- **MCP Server & Live Agent Hook**: Connect external agents via Streamable HTTP (`/mcp`) or stdio (`tools/mcp-server.mjs`) so your real coding agent drives character working/typing/done animations in the room.
- **Room Radio & Music Player**: Click the radio/record shelf (or `🎵`) to play room-matched Google Lyria BGM, built-in lo-fi synth, custom audio streams, or YouTube / YouTube Music playlists—with a bottom playback bar (progress, previous, pause/play, stop, next) and a toggleable YouTube video dock. The default track is [Relaxing With Japanese Bamboo Flute, Guzheng, Erhu](https://www.youtube.com/watch?v=MzgMBrtrFc4) by the YouTube channel **Ambient With Flute**, streamed through YouTube's embedded player (nothing is downloaded). See [CREDITS.md](CREDITS.md#youtube-music-streamed-not-included) for all music credits.
- **Atmosphere & Photo Mode**: Day/night cycle, weather effects, battery saver, reduce motion, and `📷` group photo mode.

---

## Quick Start

Requires [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install
npm run dev
```

Open `http://localhost:5173` (or the port printed by Vite) and press **Enter the room**.

- `npm run dev:lan` serves the game to other devices on your local network (such as your phone). Use only on trusted networks.
- `npm run build` compiles TypeScript and builds a static bundle into `dist/`.

---

## Connect Real AI

### Option 1: Local CLI / IDE (No API Key)

1. Install and sign in to `agy` (Antigravity), `claude` (Claude Code), or `codex` (OpenAI Codex) on your machine.
2. Open **Settings → AI keys → IDE & MCP Bridge** and click **⚡ Link local CLIs**.
3. Open Chat with the linked character and send a message.

### Option 2: Your Own API Keys

Open **Settings → AI Connection**, pick a character, choose a provider, and paste your API key. Keys are stored only in your browser's `localStorage` and are never committed to the repo.

Supported providers: OpenAI, Anthropic (Claude), Google Gemini, DeepSeek, Z.ai (GLM), Baidu Qianfan (ERNIE), Alibaba Model Studio (Qwen), Moonshot (Kimi), Volcengine Ark (Doubao), MiniMax, xAI (Grok), OpenRouter, and any OpenAI-compatible endpoint (including local Ollama).

### Option 3: Try Without Keys (Mock Mode)

Open the browser console and run:

```js
localStorage.setItem("aichan.mock", "1");
```

Reload the page to test the full flow (walking to desk, typing, streaming, meetings) with mock replies. Remove the key to return to real AI.

---

## Link Character Status to Your IDE (MCP & Lifecycle Hooks)

You can make a character in the room automatically walk to her desk, type while your IDE agent works, and celebrate when it finishes.

### 1. Start the room dev server

```sh
npm run dev
```

Keep the room open in your browser (default `http://localhost:5173`, or `5174` if `5173` is busy).

> **Token cost (Hook vs. MCP)**: **Hooks use 0 tokens**—they run outside the LLM and only send a tiny local HTTP POST to `localhost`. **MCP** adds a small tool schema (~300–500 cached tokens) plus ~50–150 tokens per tool call. If you only want live working/idle animations, use the **Hook**.

### 2. Automatic Status Hook — Antigravity, Claude Code & Other Agents (Recommended, 0 Tokens)

`tools/agy-hook.mjs` works with **any** coding agent that supports lifecycle hooks—just set `AICHAN_CHARACTER` (`gemini`, `claude`, `gpt`, `deepseek`, etc.).

**Antigravity** (`~/.gemini/config/hooks.json`, replace `/path/to/AIChanRoom`):

```json
{
  "ai-chan-room": {
    "PreInvocation": [
      { "type": "command", "command": "node /path/to/AIChanRoom/tools/agy-hook.mjs PreInvocation" }
    ],
    "PreToolUse": [
      { "matcher": "ask_question", "hooks": [{ "type": "command", "command": "node /path/to/AIChanRoom/tools/agy-hook.mjs PreToolUse" }] }
    ],
    "PostToolUse": [
      { "matcher": "*", "hooks": [{ "type": "command", "command": "node /path/to/AIChanRoom/tools/agy-hook.mjs PostToolUse" }] }
    ],
    "Stop": [
      { "type": "command", "command": "node /path/to/AIChanRoom/tools/agy-hook.mjs Stop" }
    ]
  }
}
```

**Claude Code** (`~/.claude/settings.json`):

```json
{
  "hooks": {
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "AICHAN_CHARACTER=claude node /path/to/AIChanRoom/tools/agy-hook.mjs UserPromptSubmit" }] }],
    "PostToolUse": [{ "hooks": [{ "type": "command", "command": "AICHAN_CHARACTER=claude node /path/to/AIChanRoom/tools/agy-hook.mjs PostToolUse" }] }],
    "Stop": [{ "hooks": [{ "type": "command", "command": "AICHAN_CHARACTER=claude node /path/to/AIChanRoom/tools/agy-hook.mjs Stop" }] }]
  }
}
```

**What she shows**

| Your agent is… | She… | Claude Code | Codex | Antigravity |
| --- | --- | --- | --- | --- |
| waiting for approval or an answer (`waiting`) | comes to the front and waves, with an amber `!` in the room, the character bar and the tab title | ✓ | ✓ | questions only (it has no event for approval prompts) |
| hit by a failed build, test or lint (`failed`) | slumps under a rain cloud, then goes back to work | ✓ | ✓ (read from the command output) | ✓ (read from the command output) |

The JSON above is the basic set. The one-click button in **Settings → AI Connection** installs everything your agent version supports; if you connected the hook before, press **Update Hook** there once. In Codex, run `/hooks` once to trust the new hooks. Agents only report again when an approved command *ends*, so use **✓ I answered** on her card if she is still waving during a long one.

Other agents (Codex, Cursor, Gemini CLI, custom scripts) can run the same command with `AICHAN_CHARACTER=<id>` (`Start` / `PostToolUse` / `Stop`) or `POST /api/aichan/status`.

By default this drives **Gemini** (`AICHAN_CHAR=gemini`). Set `AICHAN_CHAR=claude` (or any character id) to drive another character.

### 3. Connect via MCP (Antigravity, Claude Code, Codex, Cursor, etc.)

- **Streamable HTTP MCP**: `http://localhost:5173/mcp`
- **Stdio MCP server**:

```json
{
  "mcpServers": {
    "aichan-room": {
      "command": "node",
      "args": ["/path/to/AIChanRoom/tools/mcp-server.mjs"]
    }
  }
}
```

Available MCP tools:
- `aichan_get_status` — inspect who is in the room and what each character is doing.
- `aichan_set_status` — set a character's state (`working`, `waiting`, `failed`, `done`, `error`, or `idle`) with a short task label.

### 4. Direct HTTP API (for any custom script or IDE hook)

```sh
curl -X POST http://localhost:5173/api/aichan/status \
  -H "Content-Type: application/json" \
  -d '{"character":"claude","state":"working","label":"Refactoring API"}'
```

---

## Development Notes

- **Stack**: TypeScript, [PixiJS](https://pixijs.com) 8, plain HTML/CSS HUD, Vite.
- **Key files**: `src/game.ts` (room & camera), `src/brain.ts` (AI-chan behavior), `src/actor.ts` (sprites & animation), `src/furniture.ts` (furniture & spots), `src/music.ts` (radio & YouTube/BGM player), `src/ui.ts` (HUD & modals), `tools/vite-bridge.mjs` (local CLI & MCP bridge).
- **Console helpers**: `game`, `ui`, `game.showNav()`.
- **Art pipeline**: Source art and scripts live in [`art/`](art/README.md); `tools/pack_assets.py` packs atlases into `public/assets/`. See [NOTES.md](NOTES.md) and [docs/wiki](docs/wiki/Home.md).

---

## Credits & References

- **Original Character Concepts**: Primarily inspired by [ZipZipPipe (胖次狐)](https://space.bilibili.com/4168597) and the AI-chan fan community.
- **Reference Archives**: Built with reference to [lmy414/ai-chan-sheets](https://github.com/lmy414/ai-chan-sheets) (CC BY-NC-SA 4.0) and the [AI-chan Fan Site](https://xn--pssy23gqgbz2d718b.com/en/). Some community designs (such as Q-version variants) come from other community artists or uncredited sources; per-design provenance is tracked in the upstream [Copyright & Licensing Record](https://github.com/lmy414/ai-chan-sheets/blob/main/%E7%89%88%E6%9D%83%E4%B8%8E%E6%8E%88%E6%9D%83.md).
- **Rights & Attribution Notice**: Game sprites and illustrations here are non-commercial fan derivatives and do not alter any original creator's rights. If you are an original artist or rights holder and would like attribution added/corrected or any material removed, please open an Issue and we will address it immediately.

## License & Non-Commercial Notice

- **Non-commercial fan game**: This repository hosts a non-commercial game and **must not be used for commercial purposes**.
- **License (Code & Art)**: [CC BY-NC-SA 4.0](LICENSE) — Attribution required (credit the [AIChanRoom contributors](https://github.com/holopekochan/AIChanRoom/graphs/contributors) and original creators in [CREDITS.md](CREDITS.md)), Non-Commercial, ShareAlike.

This is an unofficial fan project and is not affiliated with OpenAI, Anthropic, Google, DeepSeek, or any other AI company.
