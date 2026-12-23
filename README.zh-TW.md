<div align="center">

<img src="docs/readme_icon.png" width="128" height="128" alt="AI-chan Room 圖示" />

# AI-chan Room（AI 醬的小屋）

一款免費、非商業的溫馨虛擬小屋，用來即時視覺化你的 AI 程式設計代理工作狀態（支援 Claude Code、Codex、Antigravity 及任何相容 MCP 的代理）——看 11 位 AI 醬在代理忙碌時走到桌前寫程式、完工時歡呼慶祝，空閒時陪你聊天互動。

[![GitHub Stars](https://img.shields.io/github/stars/holopekochan/AIChanRoom?style=flat-square&logo=github&color=8b5cf6)](https://github.com/holopekochan/AIChanRoom/stargazers)
[![線上體驗](https://img.shields.io/badge/%E7%B7%9A%E4%B8%8A%E9%AB%94%E9%A9%97-GitHub%20Pages-3b82f6?style=flat-square)](https://holopekochan.github.io/AIChanRoom/)
[![角色數量](https://img.shields.io/badge/%E8%A7%92%E8%89%B2-11%20%E4%BD%8D%20AI%20%E9%86%AC-ec4899?style=flat-square)](#主要功能)
[![房間場景](https://img.shields.io/badge/%E6%88%BF%E9%96%93-4%20%E5%A5%97%E4%B8%BB%E9%A1%8C-f59e0b?style=flat-square)](#主要功能)
[![License](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-64748b?style=flat-square)](LICENSE)

[English](README.md) · [简体中文](README.zh-CN.md) · **繁體中文** · [日本語](README.ja.md) · [한국어](README.ko.md)

<br />

<img src="docs/readme_title.webp" width="90%" alt="AI-chan Room 展示圖" />

</div>

---

> **線上體驗 Demo**：https://holopekochan.github.io/AIChanRoom/ *（線上展示版使用模擬回覆；如需連接自己的 API 金鑰、免金鑰本機 CLI 或 IDE/MCP 狀態連動，建議本機執行 `npm run dev`）*

支援在電腦、iPad／平板與手機瀏覽器中執行。在聊天框給任意角色派發任務，她就會走到書桌前敲鍵盤，由真實的 AI 生成回答，再把結果帶回給你。

**已測試的螢幕 & iPad 桌面伴侶玩法**：我平時主要把 AI-chan Room 放在作為副螢幕的 HUION Kamvas Pro 12 繪圖螢幕（帶螢幕的繪圖板）上使用。已在這台繪圖螢幕、超寬螢幕和 Full HD（1920×1080）螢幕上測試過。你也可以把 **iPad（或平板）**立在桌面上，透過**區域網路**當作專屬桌面伴侶副螢幕——在電腦上執行 `npm run dev:lan`，再於同一區域網路的 iPad 瀏覽器開啟區域網路網址即可（請僅在可信的家庭／區域網路環境中使用）。

> **隱私與自架安全提示**：所有設定、聊天紀錄與 API 金鑰皆**僅儲存在本機瀏覽器（`localStorage`）中**，除了你自行選擇的 AI 服務商外，不會傳送到任何第三方伺服器。若你決定將本專案自行部署至個人網站或公開伺服器，請自行負責站點安全（啟用 HTTPS、存取控制、切勿將本機開發橋接 / CLI / MCP 端點暴露至公網；若用於公開預覽，請使用 `VITE_DEMO=1` 建置）。

---

## 畫面預覽

| 高挑畫風（日式木屋） | Q 版畫風（現代閣樓） |
| :---: | :---: |
| ![高挑畫風預覽](docs/preview_tall_zh-TW.webp) | ![Q 版畫風預覽](docs/preview_chibi_zh-TW.webp) |

---

## 主要功能

- **11 位 AI 醬 & 高挑 / Q 版雙畫風**：隨時在正常比例（Tall）與 Q 版（Chibi）之間切換，支援自訂入住角色與互動小貓。
- **4 套溫馨房間 & 家具編輯器**：支援木屋、閣樓、公寓、書房 4 種場景。可自由移動、四方向旋轉、增刪家具，或將書桌上的桌機切換為筆電。
- **真實 AI 對話 & 全員圓桌會議**：
  - **單人聊天（Chat）**：一對一指派任務，回答會即時串流顯示在她的電腦螢幕與聊天框中。
  - **全員討論（Ask all）**：召集大家圍坐會議桌回答同一個問題，並排比較不同 AI 的回覆。
- **免 API Key 本機 CLI / IDE 橋接**：在 **Settings → AI keys → IDE & MCP Bridge** 中一鍵連結本機已登入的 CLI（`agy` / Antigravity、`claude` / Claude Code、`codex` / OpenAI Codex），無需填寫 API Key。
- **MCP 伺服器 & 外部 Agent 連動**：支援 Streamable HTTP（`/mcp`）與 stdio（`tools/mcp-server.mjs`），讓外部程式 Agent 即時驅動房間內角色的工作／打字／完成動畫。
- **房間電台 & 音樂播放器**：點擊房間裡的唱片架／音響（或右上角 `🎵`），播放為各房間客製的 Google Lyria 背景音樂、內建 Lo-fi 合成器、網路電台串流或 YouTube / YouTube Music 播放清單；底部設有完整播放控制列（進度條、上一首、暫停／播放、停止、下一首）以及可隱藏的 YouTube 影片小窗。
- **氛圍與合影模式**：晝夜交替、天氣效果、省電模式、減弱動態效果，以及 `📷` 全員合影拍照。

---

## 快速開始

需要 [Node.js](https://nodejs.org) 20 或更新版本。

```sh
npm install
npm run dev
```

在瀏覽器開啟 `http://localhost:5173`（或 Vite 顯示的連接埠），點擊 **Enter the room** 即可進入房間。

- `npm run dev:lan`：在區域網路中開放存取（例如用手機開啟），僅建議在受信任的網路中使用。
- `npm run build`：編譯 TypeScript 並建置靜態檔案至 `dist/`。

---

## 連接真實 AI

### 方式一：本機 CLI / IDE（免 API Key）

1. 在本機安裝並登入 `agy`（Antigravity）、`claude`（Claude Code）或 `codex`（OpenAI Codex）。
2. 開啟 **Settings → AI keys → IDE & MCP Bridge**，點擊 **⚡ Link local CLIs**。
3. 開啟對應角色的聊天框發送訊息即可。

### 方式二：使用自己的 API Key

開啟 **Settings → AI keys**，選擇角色與服務商並貼上 API Key。金鑰僅儲存在目前瀏覽器的 `localStorage` 中，不會提交到程式碼庫或傳送至其他地方。

支援的服務商：OpenAI、Anthropic（Claude）、Google Gemini、DeepSeek、Z.ai（GLM）、百度千帆（ERNIE）、阿里雲百煉（Qwen）、Moonshot（Kimi）、火山方舟（Doubao）、MiniMax、xAI（Grok）、OpenRouter，以及任意 OpenAI 相容端點（含本機 Ollama）。

### 方式三：無金鑰試玩（模擬模式）

在瀏覽器主控台執行：

```js
localStorage.setItem("aichan.mock", "1");
```

重新整理頁面後，所有角色都會回傳模擬內容，免費體驗完整流程（走去書桌、打字、串流回覆、圓桌會議）。移除該項目即可恢復真實模式。

---

## 將角色狀態連動到你的 IDE（MCP 與生命週期 Hook）

你可以讓房間裡的角色在你的 IDE Agent 工作時自動走到書桌前敲鍵盤，完成後慶祝提示。

### 1. 啟動房間開發伺服器

```sh
npm run dev
```

保持瀏覽器開啟房間頁面（預設 `http://localhost:5173`，若連接埠被佔用則為 `5174`）。

> **Token 消耗說明（Hook 與 MCP 比較）**：**Hook 消耗 0 Token**——它在模型外部觸發，僅向 `localhost` 傳送極小的本機 HTTP 請求。**MCP** 會在上下文中加入少量工具定義（約 300–500 可快取 Token）以及每次呼叫約 50–150 Token。如果只需要即時工作/空閒動畫，建議使用 **Hook**。

### 2. 自動狀態 Hook — 支援 Antigravity、Claude Code 與其他 Agent（推薦，0 Token）

`tools/agy-hook.mjs` 適用於**任何支援生命週期 Hook 的程式代理**，只需透過 `AICHAN_CHARACTER` 指定角色（如 `gemini`、`claude`、`gpt`、`deepseek` 等）。

**Antigravity**（`~/.gemini/config/hooks.json`，將 `/path/to/AIChanRoom` 替換為本機路徑）：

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

**Claude Code**（`~/.claude/settings.json`）：

```json
{
  "hooks": {
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "AICHAN_CHARACTER=claude node /path/to/AIChanRoom/tools/agy-hook.mjs UserPromptSubmit" }] }],
    "PostToolUse": [{ "hooks": [{ "type": "command", "command": "AICHAN_CHARACTER=claude node /path/to/AIChanRoom/tools/agy-hook.mjs PostToolUse" }] }],
    "Stop": [{ "hooks": [{ "type": "command", "command": "AICHAN_CHARACTER=claude node /path/to/AIChanRoom/tools/agy-hook.mjs Stop" }] }]
  }
}
```

**角色會這樣表現**

| 你的 Agent 正在… | 角色會… | Claude Code | Codex | Antigravity |
| --- | --- | --- | --- | --- |
| 等待批准或回答（`waiting`） | 走到前面揮手，房間、角色列和分頁標題都會出現橘色 `!` | ✓ | ✓ | 僅提問（沒有批准提示事件） |
| 遇到建置、測試或 lint 失敗（`failed`） | 在雨雲下垂頭喪氣，然後繼續工作 | ✓ | ✓（依指令輸出判斷） | ✓（依指令輸出判斷） |

上面的 JSON 是基本設定。**設定 → AI 連線** 裡的一鍵按鈕會安裝你的 Agent 版本支援的全部事件；如果以前連接過 Hook，請在那裡點一次 **更新 Hook**。Codex 需要執行一次 `/hooks` 來信任新的 Hook。Agent 要等已批准的指令*結束*後才會再次回報，如果長指令期間她還在揮手，請點角色卡片上的 **✓ 已回覆**。

其他代理（Codex、Cursor、Gemini CLI 或自訂腳本）也能直接呼叫同一指令並設定 `AICHAN_CHARACTER=<角色ID>`（`Start` / `PostToolUse` / `Stop`），或直接 `POST /api/aichan/status`。

預設驅動 **Gemini**（`AICHAN_CHAR=gemini`），可設定環境變數 `AICHAN_CHAR=claude`（或其他角色 ID）切換連動角色。

### 3. 透過 MCP 連接（Antigravity、Claude Code、Codex、Cursor 等）

- **Streamable HTTP MCP**：`http://localhost:5173/mcp`
- **Stdio MCP 設定**：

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

可用 MCP 工具：`aichan_get_status`（查詢房間狀態）與 `aichan_set_status`（設定角色 `working` / `waiting` / `failed` / `done` / `error` / `idle` 狀態）。

### 4. 直接呼叫 HTTP API（適用於任意自訂腳本或 IDE Hook）

```sh
curl -X POST http://localhost:5173/api/aichan/status \
  -H "Content-Type: application/json" \
  -d '{"character":"claude","state":"working","label":"Refactoring API"}'
```

---

## 開發說明

- **技術棧**：TypeScript、[PixiJS](https://pixijs.com) 8、原生 HTML/CSS 介面、Vite。
- **核心檔案**：`src/game.ts`（房間與鏡頭）、`src/brain.ts`（角色行為）、`src/actor.ts`（精靈與動畫）、`src/furniture.ts`（家具與互動點）、`src/music.ts`（電台與音樂播放器）、`src/ui.ts`（HUD 與彈窗）、`tools/vite-bridge.mjs`（本機 CLI 與 MCP 橋接）。
- **除錯輔助**：主控台可使用 `game`、`ui`、`game.showNav()`。
- **美術管線**：原始素材與腳本位於 [`art/`](art/README.md)，透過 `tools/pack_assets.py` 打包至 `public/assets/`。更多文件請參閱 [NOTES.md](NOTES.md) 與 [docs/wiki](docs/wiki/Home.md)。

---

## 參考與致謝

- **角色原始設定**：主要參考 [ZipZipPipe（胖次狐）](https://space.bilibili.com/4168597) 及 AI 醬同人社群的創作。
- **設定與資料來源**：參考了 [lmy414/ai-chan-sheets](https://github.com/lmy414/ai-chan-sheets)（CC BY-NC-SA 4.0）及 [AI 醬同人站](https://xn--pssy23gqgbz2d718b.com/en/)。部分社群衍生造型（如 Q 版設定等）來自其他畫師或未標註來源，各原作的署名與授權狀態請參閱上游倉庫的 [版權與授權記錄](https://github.com/lmy414/ai-chan-sheets/blob/main/%E7%89%88%E6%9D%83%E4%B8%8E%E6%8E%88%E6%9D%83.md)。
- **版權與署名說明**：本遊戲中的所有角色插畫與動畫素材均為非商業二次創作，不改變原作者對其作品的權利狀態。若您是原作者或權利方，認為內容有不妥之處或需要補上／更正署名，請開啟 Issue，我們會第一時間移除或補上。

## 授權條款與非商業聲明

- **非商業聲明**：本倉庫收錄非商業遊戲，**不可作商業用途**。
- **授權條款（程式碼與美術素材）**：[CC BY-NC-SA 4.0](LICENSE) — 須署名原作者（[本倉庫貢獻者](https://github.com/holopekochan/AIChanRoom/graphs/contributors) 及 [CREDITS.md](CREDITS.md) 中的角色原作者）、非商業性使用、相同方式分享。

本專案為非官方粉絲同人作品，與 OpenAI、Anthropic、Google、DeepSeek 或任何其他 AI 公司無關。
