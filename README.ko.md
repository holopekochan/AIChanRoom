<div align="center">

<img src="docs/readme_icon.png" width="128" height="128" alt="AI-chan Room 아이콘" />

# AI-chan Room (AI 짱의 방)

Claude Code, Codex, Antigravity 및 모든 MCP 호환 AI 코딩 에이전트의 실시간 작업 상태를 시각화하는 무료 비상업 아늑한 가상 룸—에이전트가 일할 때 11명의 AI 짱이 책상에서 코딩하고, 완료하면 축하하며, 틈틈이 쉬거나 대화할 수 있습니다.

[![GitHub Stars](https://img.shields.io/github/stars/holopekochan/AIChanRoom?style=flat-square&logo=github&color=8b5cf6)](https://github.com/holopekochan/AIChanRoom/stargazers)
[![라이브 데모](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-3b82f6?style=flat-square)](https://holopekochan.github.io/AIChanRoom/)
[![캐릭터](https://img.shields.io/badge/Characters-11%20AI--chans-ec4899?style=flat-square)](#주요-기능)
[![방 테마](https://img.shields.io/badge/Rooms-4%20Themes-f59e0b?style=flat-square)](#주요-기능)
[![License](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-64748b?style=flat-square)](LICENSE)

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · **한국어**

<br />

<img src="docs/readme_title.webp" width="90%" alt="AI-chan Room 프리뷰" />

</div>

---

> **라이브 데모**: https://holopekochan.github.io/AIChanRoom/ *(미리보기 모드에서는 모의 답변을 제공합니다. 본인 API 키, 로컬 CLI, IDE/MCP 연동을 사용하려면 로컬에서 `npm run dev`로 실행하는 것을 권장합니다)*

PC, iPad/태블릿, 스마트폰 브라우저에서 모두 실행됩니다. 채팅으로 작업을 맡기면 책상으로 걸어가 키보드를 치며 실제 AI가 작성한 답변을 가져다줍니다.

**테스트한 디스플레이 & iPad 데스크 컴패니언 활용**: 주로 보조 모니터로 쓰는 HUION Kamvas Pro 12 액정 타블렛(화면이 있는 드로잉 타블렛)에서 AI-chan Room을 사용합니다. 이 액정 타블렛, 울트라와이드 모니터, 풀 HD(1920×1080) 모니터에서 테스트했습니다. 또한 책상 위에 **iPad(또는 태블릿)**를 두고 **로컬 네트워크(LAN)**를 통해 전용 컴패니언 화면으로 활용할 수도 있습니다. PC에서 `npm run dev:lan`으로 실행한 뒤, 같은 로컬 네트워크에 연결된 iPad 브라우저에서 LAN 주소를 열면 됩니다(신뢰할 수 있는 홈/로컬 네트워크에서만 사용해 주세요).

> **개인정보 및 셀프 호스팅 보안 안내**: 모든 설정, 채팅 기록, API 키는 **사용자의 브라우저(`localStorage`)에만 로컬 저장**되며, 직접 선택한 AI 서비스 외의 외부 서버로 전송되지 않습니다. 본 프로젝트를 개인 웹사이트나 서버에 직접 배포·호스팅하는 경우, HTTPS 적용, 접근 제어, 로컬 개발 브리지/CLI/MCP 엔드포인트의 외부 노출 차단 등 보안 관리는 직접 책임져야 합니다(공개 미리보기 용도에는 `VITE_DEMO=1` 빌드를 권장합니다).

---

## 미리보기

| 기본 비율 스타일 (전통 목조 방) | 치비 스타일 (모던 로프트) |
| :---: | :---: |
| ![기본 비율 미리보기](docs/preview_tall_ko.webp) | ![치비 미리보기](docs/preview_chibi_ko.webp) |

---

## 주요 기능

- **11명의 AI 짱 & 기본 / 치비(Chibi) 스타일**: 언제든 일반 비율(Tall)과 치비(Chibi) 스타일을 전환할 수 있으며, 방에 함께 살 멤버와 고양이를 자유롭게 설정할 수 있습니다.
- **4가지 아늑한 방 & 가구 에디터**: 우드, 로프트, 아파트, 서재 4가지 방을 지원합니다. 가구를 이동하고 4방향으로 회전하거나 추가/삭제할 수 있으며, 책상의 데스크톱 PC를 노트북으로 바꿀 수도 있습니다.
- **실제 AI 채팅 & 전체 회의**:
  - **Chat**: 1:1 작업 요청. 답변이 캐릭터의 PC 화면과 채팅창에 실시간으로 스트리밍됩니다.
  - **Ask all**: 모두를 회의 테이블에 모아 같은 질문을 하고 답변을 나란히 비교할 수 있습니다.
- **API 키 없는 로컬 CLI / IDE 브리지**: **Settings → AI keys → IDE & MCP Bridge**에서 로컬 CLI(`agy` / Antigravity, `claude` / Claude Code, `codex` / OpenAI Codex)를 클릭 한 번으로 연결할 수 있습니다.
- **MCP 서버 & 외부 에이전트 연동**: Streamable HTTP(`/mcp`) 및 stdio(`tools/mcp-server.mjs`)를 지원하여 외부 코딩 에이전트가 방 안 캐릭터의 작업/타이핑/완료 애니메이션을 실시간으로 제어합니다.
- **룸 라디오 & 음악 플레이어**: 방 안의 레코드 선반/라디오(또는 `🎵` 버튼)를 클릭해 각 방에 맞춘 Google Lyria BGM, 내장 Lo-fi 신스, 오디오 스트림, YouTube / YouTube Music 재생목록을 재생할 수 있습니다. 하단 재생 바(진행 막대, 이전 곡, 일시정지/재생, 정지, 다음 곡)와 숨기기/보이기 전환이 가능한 YouTube 영상 창을 제공합니다.
- **분위기 연출 & 단체 사진**: 낮/밤 전환, 날씨 효과, 배터리 절약 모드, 모션 줄이기, `📷` 단체 사진 촬영 기능.

---

## 빠른 시작

[Node.js](https://nodejs.org) 20 이상이 필요합니다.

```sh
npm install
npm run dev
```

브라우저에서 `http://localhost:5173`(또는 Vite가 출력한 포트)을 열고 **Enter the room**을 누르세요.

- `npm run dev:lan`: 같은 네트워크의 다른 기기(예: 스마트폰)에서도 접속할 수 있습니다. 신뢰할 수 있는 네트워크에서만 사용하세요.
- `npm run build`: TypeScript를 컴파일하고 `dist/` 폴더에 정적 번들을 생성합니다.

---

## 실제 AI 연결하기

### 방법 1: 로컬 CLI / IDE (API 키 불필요)

1. PC에 `agy`(Antigravity), `claude`(Claude Code) 또는 `codex`(OpenAI Codex)를 설치하고 로그인합니다.
2. **Settings → AI keys → IDE & MCP Bridge**를 열고 **⚡ Link local CLIs**를 클릭합니다.
3. 연결된 캐릭터와 채팅을 열고 메시지를 보냅니다.

### 방법 2: 개인 API 키 사용

**Settings → AI keys**에서 캐릭터와 서비스 제공자를 선택하고 API 키를 붙여 넣습니다. 키는 현재 브라우저의 `localStorage`에만 저장되며 저장소에 커밋되거나 외부로 전송되지 않습니다.

지원 제공자: OpenAI, Anthropic(Claude), Google Gemini, DeepSeek, Z.ai(GLM), Baidu Qianfan(ERNIE), Alibaba Model Studio(Qwen), Moonshot(Kimi), Volcengine Ark(Doubao), MiniMax, xAI(Grok), OpenRouter 및 기타 OpenAI 호환 엔드포인트(로컬 Ollama 포함).

### 방법 3: 키 없이 체험하기 (모의 모드)

브라우저 콘솔에서 다음을 실행하세요:

```js
localStorage.setItem("aichan.mock", "1");
```

페이지를 새로고침하면 모든 캐릭터가 모의 답변을 생성하므로 책상 이동, 타이핑, 스트리밍, 전체 회의 흐름을 무료로 체험할 수 있습니다. 해당 항목을 삭제하면 원래대로 돌아옵니다.

---

## 캐릭터 상태를 IDE와 연동하기 (MCP 및 라이프사이클 훅)

IDE 에이전트가 작업하는 동안 방 안의 캐릭터가 자동으로 책상으로 걸어가 타이핑하고, 완료되면 알려주도록 연동할 수 있습니다.

### 1. 개발 서버 실행

```sh
npm run dev
```

브라우저에서 방 화면을 열어 둡니다 (기본 `http://localhost:5173`, 사용 중이면 `5174`).

> **토큰 비용 안내 (Hook vs. MCP)**: **Hook은 0 토큰**을 사용합니다—LLM 외부에서 실행되며 `localhost`로 가벼운 로컬 HTTP 요청만 보냅니다. **MCP**는 소량의 도구 스키마(약 300–500 캐시 토큰)와 호출당 약 50–150 토큰을 사용합니다. 실시간 작업/대기 애니메이션만 원한다면 **Hook**을 추천합니다.

### 2. 자동 상태 훅 — Antigravity, Claude Code 및 기타 에이전트 지원 (추천, 0 토큰)

`tools/agy-hook.mjs`는 라이프사이클 훅을 지원하는 **모든 코딩 에이전트**에서 사용할 수 있습니다 (`AICHAN_CHARACTER`에 `gemini`, `claude`, `gpt`, `deepseek` 등을 지정).

**Antigravity** (`~/.gemini/config/hooks.json`, `/path/to/AIChanRoom`을 로컬 경로로 변경):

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

**캐릭터 반응**

| 에이전트 상태 | 캐릭터 | Claude Code | Codex | Antigravity |
| --- | --- | --- | --- | --- |
| 승인이나 답변을 기다림 (`waiting`) | 앞으로 나와 손을 흔들고, 방·캐릭터 바·탭 제목에 주황색 `!`가 표시됩니다 | ✓ | ✓ | 질문만 (승인 프롬프트 이벤트가 없음) |
| 빌드·테스트·lint 실패 (`failed`) | 비구름 아래에서 축 처졌다가 다시 일합니다 | ✓ | ✓ (명령 출력으로 판단) | ✓ (명령 출력으로 판단) |

위 JSON은 기본 구성입니다. **설정 → AI 연결**의 원클릭 버튼은 사용 중인 버전이 지원하는 모든 이벤트를 설치합니다. 이전에 훅을 연결했다면 그곳에서 **훅 업데이트**를 한 번 눌러 주세요. Codex에서는 `/hooks`를 한 번 실행해 새 훅을 신뢰해야 합니다. 에이전트는 승인된 명령이 *끝나야* 다시 알리므로, 긴 명령 중에도 손을 흔들고 있으면 카드의 **✓ 답했어요**를 누르세요.

기타 에이전트(Codex, Cursor, Gemini CLI, 커스텀 스크립트)도 같은 명령에 `AICHAN_CHARACTER=<id>` (`Start` / `PostToolUse` / `Stop`)를 지정하거나 `POST /api/aichan/status`로 연동할 수 있습니다.

기본적으로 **Gemini**(`AICHAN_CHAR=gemini`)가 연동되며, `AICHAN_CHAR=claude` 등 환경변수로 다른 캐릭터를 지정할 수 있습니다.

### 3. MCP로 연결 (Antigravity, Claude Code, Codex, Cursor 등)

- **Streamable HTTP MCP**: `http://localhost:5173/mcp`
- **Stdio MCP 설정**:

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

사용 가능한 도구: `aichan_get_status`(방 상태 조회), `aichan_set_status`(캐릭터 상태를 `working` / `waiting` / `failed` / `done` / `error` / `idle`로 설정).

### 4. HTTP API 직접 호출 (커스텀 스크립트 / IDE 훅용)

```sh
curl -X POST http://localhost:5173/api/aichan/status \
  -H "Content-Type: application/json" \
  -d '{"character":"claude","state":"working","label":"Refactoring API"}'
```

---

## 개발 노트

- **기술 스택**: TypeScript, [PixiJS](https://pixijs.com) 8, 순수 HTML/CSS HUD, Vite.
- **주요 파일**: `src/game.ts`(방 및 카메라), `src/brain.ts`(캐릭터 행동), `src/actor.ts`(스프라이트 및 애니메이션), `src/furniture.ts`(가구 및 위치), `src/music.ts`(라디오 및 음악 플레이어), `src/ui.ts`(HUD 및 모달), `tools/vite-bridge.mjs`(로컬 CLI 및 MCP 브리지).
- **콘솔 도우미**: `game`, `ui`, `game.showNav()`.
- **아트 파이프라인**: 원본 아트워크와 스크립트는 [`art/`](art/README.md)에 있으며 `tools/pack_assets.py`로 `public/assets/`에 패킹합니다. 자세한 내용은 [NOTES.md](NOTES.md)와 [docs/wiki](docs/wiki/Home.md)를 참고하세요.

---

## 참고 및 크레딧

- **캐릭터 원안**: 주로 [ZipZipPipe(胖次狐)](https://space.bilibili.com/4168597)님 및 AI 짱 팬 커뮤니티의 창작을 바탕으로 제작되었습니다.
- **참고 자료**: [lmy414/ai-chan-sheets](https://github.com/lmy414/ai-chan-sheets)(CC BY-NC-SA 4.0) 및 [AI 짱 팬 사이트](https://xn--pssy23gqgbz2d718b.com/en/)를 참고했습니다. 치비 버전 등 일부 커뮤니티 디자인은 다른 작가 또는 출처 미표기 자료를 포함하며, 개별 디자인의 출처와 권리 현황은 상위 저장소의 [저작권 및 라이선스 기록](https://github.com/lmy414/ai-chan-sheets/blob/main/%E7%89%88%E6%9D%83%E4%B8%8E%E6%8E%88%E6%9D%83.md)을 따릅니다.
- **권리 및 크레딧 안내**: 이 게임의 모든 스프라이트와 일러스트는 비상업적 2차 창작물이며 원작자의 권리를 변경하지 않습니다. 원작자 또는 권리자께서 크레딧 추가·수정이나 콘텐츠 삭제를 원하시면 Issue를 남겨 주세요. 즉시 조치하겠습니다.

## 라이선스 및 비상업적 이용 안내

- **비상업적 게임**: 이 저장소는 비상업적 팬 게임이며 **상업적 용도로 사용할 수 없습니다**.
- **라이선스 (코드 및 아트 전체)**: [CC BY-NC-SA 4.0](LICENSE) — 저작자 표시 필수 ([AIChanRoom 기여자](https://github.com/holopekochan/AIChanRoom/graphs/contributors) 및 [CREDITS.md](CREDITS.md) 원작자 표기), 비영리, 동일조건변경허락.

이 프로젝트는 비공식 팬 프로젝트이며 OpenAI, Anthropic, Google, DeepSeek 또는 기타 AI 기업과 제휴 관계가 없습니다.
