<div align="center">

<img src="docs/readme_icon.png" width="128" height="128" alt="AI-chan Room 图标" />

# AI-chan Room（AI 酱的小屋）

一款免费、非商业的温馨虚拟小屋，用来实时可视化你的 AI 编程智能体工作状态（支持 Claude Code、Codex、Antigravity 及任意兼容 MCP 的智能体）——看 11 位 AI 酱在智能体忙碌时走到桌前敲代码、完工时欢呼庆祝，空闲时陪你聊天摸鱼。

[![GitHub Stars](https://img.shields.io/github/stars/holopekochan/AIChanRoom?style=flat-square&logo=github&color=8b5cf6)](https://github.com/holopekochan/AIChanRoom/stargazers)
[![在线体验](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-GitHub%20Pages-3b82f6?style=flat-square)](https://holopekochan.github.io/AIChanRoom/)
[![角色数量](https://img.shields.io/badge/%E8%A7%92%E8%89%B2-11%20%E4%BD%8D%20AI%20%E9%85%B1-ec4899?style=flat-square)](#主要功能)
[![房间场景](https://img.shields.io/badge/%E6%88%BF%E9%97%B4-4%20%E5%A5%97%E4%B8%BB%E9%A2%98-f59e0b?style=flat-square)](#主要功能)
[![License](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-64748b?style=flat-square)](LICENSE)

[English](README.md) · **简体中文** · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

<br />

<img src="docs/readme_title.webp" width="90%" alt="AI-chan Room 展示图" />

</div>

---

> **在线体验 Demo**：https://holopekochan.github.io/AIChanRoom/ *（在线演示版使用模拟回复；如需接入自己的 API 密钥、免密钥本地 CLI 或 IDE/MCP 状态联动，推荐本地运行 `npm run dev`）*

支持在电脑、iPad/平板和手机浏览器中运行。在聊天框给任意角色布置任务，她就会走到书桌前敲键盘，由真实的 AI 生成回答，再把结果带回给你。

**已测试的显示器 & iPad 桌面伴侣玩法**：我平时主要把 AI-chan Room 放在作为副屏的 HUION Kamvas Pro 12 数位屏（带屏幕的绘图板）上使用。已在这块数位屏、带鱼屏（超宽屏）和全高清（1920×1080）显示器上测试过。你也可以把 **iPad（或平板）**立在桌面上，通过**局域网**当作专属桌面伴侣副屏——在电脑上运行 `npm run dev:lan`，然后在同一局域网的 iPad 浏览器中打开局域网地址即可（仅限在可信的家庭/局域网环境中使用）。

> **隐私与自托管安全提示**：所有设置、聊天记录与 API 密钥均**仅保存在本地浏览器（`localStorage`）中**，除你自行选择的 AI 服务商外，不会发送到任何第三方服务器。如果你决定将本项目自行部署到个人网站或公网服务器，请自行负责站点安全（启用 HTTPS、访问控制、切勿将本地开发桥接 / CLI / MCP 接口暴露到公网；若用于公开预览，请使用 `VITE_DEMO=1` 构建）。

---

## 画面预览

| 高挑画风（日式木屋） | Q 版画风（现代阁楼） |
| :---: | :---: |
| ![高挑画风预览](docs/preview_tall_zh-CN.webp) | ![Q 版画风预览](docs/preview_chibi_zh-CN.webp) |

---

## 主要功能

- **11 位 AI 酱 & 高挑 / Q 版双画风**：随时在正常比例（Tall）和 Q 版（Chibi）之间切换，支持自定义入住角色与互动小猫。
- **4 套温馨房间 & 家具编辑器**：支持木屋、阁楼、公寓、书房 4 种场景。可自由移动、四方向旋转、增删家具，或将书桌上的台式机切换为笔记本电脑。
- **真实 AI 对话 & 全员圆桌会议**：
  - **单人聊天（Chat）**：一对一布置任务，回答会实时流式显示在她的电脑屏幕和聊天框中。
  - **全员讨论（Ask all）**：召集大家围坐会议桌回答同一个问题，并排对比不同 AI 的回答。
- **免 API Key 本地 CLI / IDE 桥接**：在 **Settings → AI keys → IDE & MCP Bridge** 中一键连接本机已登录的 CLI（`agy` / Antigravity、`claude` / Claude Code、`codex` / OpenAI Codex），无需配置 API Key。
- **MCP 服务器 & 外部 Agent 联动**：支持 Streamable HTTP（`/mcp`）和 stdio（`tools/mcp-server.mjs`），让外部编程 Agent 实时驱动房间内角色的工作/打字/完成动画。
- **房间电台 & 音乐播放器**：点击房间里的唱片架/音响（或右上角 `🎵`），播放为各房间定制的 Google Lyria 背景音乐、内置 Lo-fi 合成器、网络电台流或 YouTube / YouTube Music 歌单；底部配有完整播放控制栏（进度条、上一首、暂停/播放、停止、下一首）以及可隐藏的 YouTube 视频小窗。
- **氛围与合影模式**：昼夜交替、天气效果、省电模式、减弱动效，以及 `📷` 全员合影拍照。

---

## 快速开始

需要 [Node.js](https://nodejs.org) 20 或更高版本。

```sh
npm install
npm run dev
```

在浏览器中打开 `http://localhost:5173`（或 Vite 显示的端口），点击 **Enter the room** 即可进入房间。

- `npm run dev:lan`：在局域网内共享访问（例如用手机打开），仅建议在受信任的网络中使用。
- `npm run build`：编译 TypeScript 并打包静态文件到 `dist/`。

---

## 接入真实 AI

### 方式一：本地 CLI / IDE（免 API Key）

1. 在本机安装并登录 `agy`（Antigravity）、`claude`（Claude Code）或 `codex`（OpenAI Codex）。
2. 打开 **Settings → AI keys → IDE & MCP Bridge**，点击 **⚡ Link local CLIs**。
3. 打开对应角色的聊天框发送消息即可。

### 方式二：使用自己的 API Key

打开 **Settings → AI keys**，选择角色与服务商并粘贴 API Key。密钥仅保存在当前浏览器的 `localStorage` 中，不会写入仓库或上传至其他地方。

支持的服务商：OpenAI、Anthropic（Claude）、Google Gemini、DeepSeek、智谱 Z.ai（GLM）、百度千帆（文心 ERNIE）、阿里云百炼（通义千问 Qwen）、月之暗面（Kimi）、火山方舟（豆包 Doubao）、MiniMax、xAI（Grok）、OpenRouter，以及任意 OpenAI 兼容接口（含本地 Ollama）。

### 方式三：无密钥体验（模拟模式）

在浏览器控制台运行：

```js
localStorage.setItem("aichan.mock", "1");
```

刷新页面后，所有角色都会使用模拟回复，免费体验完整交互流程（走去书桌、打字、流式回复、圆桌会议）。删除该项即可恢复真实模式。

---

## 将角色状态联动到你的 IDE（MCP 与生命周期 Hook）

你可以让房间里的角色在你的 IDE Agent 工作时自动走到书桌前敲键盘，完成后庆祝提示。

### 1. 启动房间开发服务器

```sh
npm run dev
```

保持浏览器打开房间页面（默认 `http://localhost:5173`，如端口被占用则为 `5174`）。

> **Token 消耗说明（Hook 与 MCP 对比）**：**Hook 消耗 0 Token**——它在模型外部触发，仅向 `localhost` 发送极小的本地 HTTP 请求。**MCP** 会在上下文中加入少量工具定义（约 300–500 可缓存 Token）以及每次调用约 50–150 Token。如果只需要实时工作/空闲动画，推荐使用 **Hook**。

### 2. 自动状态 Hook — 支持 Antigravity、Claude Code 及其他 Agent（推荐，0 Token）

`tools/agy-hook.mjs` 适用于**任何支持生命周期 Hook 的编程 Agent**，只需通过 `AICHAN_CHARACTER` 指定角色（如 `gemini`、`claude`、`gpt`、`deepseek` 等）。

**Antigravity**（`~/.gemini/config/hooks.json`，将 `/path/to/AIChanRoom` 替换为本地路径）：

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

**角色会这样表现**

| 你的 Agent 正在… | 角色会… | Claude Code | Codex | Antigravity |
| --- | --- | --- | --- | --- |
| 等待批准或回答（`waiting`） | 走到前面挥手，房间、角色栏和标签页标题都会出现橙色 `!` | ✓ | ✓ | 仅提问（没有批准提示事件） |
| 遇到构建、测试或 lint 失败（`failed`） | 在雨云下垂头丧气，然后继续工作 | ✓ | ✓（根据命令输出判断） | ✓（根据命令输出判断） |

上面的 JSON 是基础配置。**设置 → AI 连接** 里的一键按钮会安装你的 Agent 版本支持的全部事件；如果以前连接过 Hook，请在那里点一次 **更新 Hook**。Codex 需要运行一次 `/hooks` 来信任新的 Hook。Agent 要等已批准的命令*结束*后才会再次上报，如果长命令期间她还在挥手，请点角色卡片上的 **✓ 已回复**。

其他 Agent（Codex、Cursor、Gemini CLI 或自定义脚本）也可直接调用同一命令并传入 `AICHAN_CHARACTER=<角色ID>`（`Start` / `PostToolUse` / `Stop`），或直接 `POST /api/aichan/status`。

默认驱动 **Gemini**（`AICHAN_CHAR=gemini`），可通过设置环境变量 `AICHAN_CHAR=claude`（或其他角色 ID）切换联动角色。

### 3. 通过 MCP 接入（Antigravity、Claude Code、Codex、Cursor 等）

- **Streamable HTTP MCP**：`http://localhost:5173/mcp`
- **Stdio MCP 配置**：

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

可用 MCP 工具：`aichan_get_status`（读取房间状态）与 `aichan_set_status`（设置角色 `working` / `waiting` / `failed` / `done` / `error` / `idle` 状态）。

### 4. 直接调用 HTTP API（适用于任意自定义脚本或 IDE Hook）

```sh
curl -X POST http://localhost:5173/api/aichan/status \
  -H "Content-Type: application/json" \
  -d '{"character":"claude","state":"working","label":"Refactoring API"}'
```

---

## 开发说明

- **技术栈**：TypeScript、[PixiJS](https://pixijs.com) 8、原生 HTML/CSS 界面、Vite。
- **核心文件**：`src/game.ts`（房间与镜头）、`src/brain.ts`（角色行为）、`src/actor.ts`（精灵与动画）、`src/furniture.ts`（家具与交互点）、`src/music.ts`（电台与音乐播放器）、`src/ui.ts`（HUD 与弹窗）、`tools/vite-bridge.mjs`（本地 CLI 与 MCP 桥接）。
- **调试工具**：控制台可用 `game`、`ui`、`game.showNav()`。
- **美术管线**：原始素材与脚本位于 [`art/`](art/README.md)，通过 `tools/pack_assets.py` 打包至 `public/assets/`。更多文档见 [NOTES.md](NOTES.md) 与 [docs/wiki](docs/wiki/Home.md)。

---

## 参考与致谢

- **角色原始设定**：主要参考 [ZipZipPipe（胖次狐）](https://space.bilibili.com/4168597) 及 AI 酱同人社区的创作。
- **设定与资料来源**：参考了 [lmy414/ai-chan-sheets](https://github.com/lmy414/ai-chan-sheets)（CC BY-NC-SA 4.0）及 [AI 酱同人站](https://xn--pssy23gqgbz2d718b.com/en/)。部分社区衍生造型（如 Q 版设定等）来自其他画师或未标注来源，各原作的署名与授权记录请参见上游仓库的 [版权与授权记录](https://github.com/lmy414/ai-chan-sheets/blob/main/%E7%89%88%E6%9D%83%E4%B8%8E%E6%8E%88%E6%9D%83.md)。
- **版权与署名说明**：本游戏中的所有角色立绘与像素/动画素材均为非商业二次创作，不改变原作者对其作品的权利状态。如您是原作者或权利方，认为内容有不妥之处或需要补全/更正署名，请提交 Issue，我们会第一时间删除或补上。

## 许可协议与非商业声明

- **非商业声明**：本仓库收录非商业游戏，**不可作商业用途**。
- **许可协议（代码与美术素材）**：[CC BY-NC-SA 4.0](LICENSE) — 须署名原作者（[本仓库贡献者](https://github.com/holopekochan/AIChanRoom/graphs/contributors) 及 [CREDITS.md](CREDITS.md) 中的角色原作者）、非商业性使用、相同方式共享。

本项目为非官方粉丝同人作品，与 OpenAI、Anthropic、Google、DeepSeek 或任何其他 AI 公司无关。
