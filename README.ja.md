<div align="center">

<img src="docs/readme_icon.png" width="128" height="128" alt="AI-chan Room アイコン" />

# AI-chan Room（AI ちゃんの部屋）

Claude Code・Codex・Antigravity・MCP 対応エージェントなどの稼働状況をリアルタイムに可視化する、無料・非商用の居心地のよいバーチャルルーム——エージェントの作業中は 11 人の AI ちゃんたちがデスクでタイピングし、完了時には喜び、合間にはのんびり過ごしたりチャットしたりできます。

[![GitHub Stars](https://img.shields.io/github/stars/holopekochan/AIChanRoom?style=flat-square&logo=github&color=8b5cf6)](https://github.com/holopekochan/AIChanRoom/stargazers)
[![オンラインデモ](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-3b82f6?style=flat-square)](https://holopekochan.github.io/AIChanRoom/)
[![キャラクター](https://img.shields.io/badge/Characters-11%20AI--chans-ec4899?style=flat-square)](#主な機能)
[![ルーム](https://img.shields.io/badge/Rooms-4%20Themes-f59e0b?style=flat-square)](#主な機能)
[![License](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-64748b?style=flat-square)](LICENSE)

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · **日本語** · [한국어](README.ko.md)

<br />

<img src="docs/readme_title.webp" width="90%" alt="AI-chan Room プレビュー" />

</div>

---

> **オンラインデモ**：https://holopekochan.github.io/AIChanRoom/ *（プレビュー版では仮の応答を返します。ご自身の API キー、ローカル CLI、IDE/MCP 連携を利用するにはローカルで `npm run dev` を実行してください）*

PC・iPad／タブレット・スマートフォンのブラウザで動作します。チャットでタスクをお願いすると、デスクに向かってキーボードを叩き、本物の AI が書いた回答を持って戻ってきてくれます。

**動作確認済みディスプレイ & iPad デスクコンパニオン活用**：普段はサブモニターとして使っている HUION Kamvas Pro 12 液晶ペンタブレットで AI-chan Room を動かしています。この液タブ、ウルトラワイドモニター、フル HD（1920×1080）モニターで動作確認済みです。また、**iPad（またはタブレット）**をデスクに置いて、**ローカルネットワーク（LAN）**経由で専用のコンパニオン画面として使うのもおすすめです。PC で `npm run dev:lan` を起動し、同じローカルネットワーク上の iPad のブラウザから LAN URL を開くだけで利用できます（信頼できる自宅／ローカルネットワークでのみご使用ください）。

> **プライバシーとセルフホスト時のセキュリティについて**：設定・チャット履歴・API キーはすべて**お使いのブラウザ内（`localStorage`）にのみ保存**され、選択した AI サービス以外の外部サーバーへ送信されることはありません。ご自身の Web サイトやサーバーに公開・セルフホストする場合は、HTTPS 化やアクセス制御、ローカル開発用ブリッジ／CLI／MCP エンドポイントをインターネットへ公開しないなど、ご自身の責任でセキュリティ対策を行ってください（公開プレビュー用途には `VITE_DEMO=1` でのビルドを推奨します）。

---

## プレビュー

| 等身大スタイル（古民家・木造部屋） | ちびキャラスタイル（モダンロフト） |
| :---: | :---: |
| ![等身大プレビュー](docs/preview_tall_ja.webp) | ![ちびキャラプレビュー](docs/preview_chibi_ja.webp) |

---

## 主な機能

- **11 人の AI ちゃん & 等身大 / ちびキャラ切替**：通常等身（Tall）とちびキャラ（Chibi）をいつでも切り替え可能。登場メンバーの編成や、部屋にいる猫とのふれあいも楽しめます。
- **4 種類の部屋 & 家具エディター**：ウッド、ロフト、アパート、書斎の 4 つの部屋に対応。家具の移動、4 方向回転、追加・削除、デスクの PC をノート PC に切り替えることができます。
- **本物の AI チャット & 全員ミーティング**：
  - **Chat**：1 対 1 でタスクを依頼。回答は彼女の PC 画面とチャット欄にリアルタイムでストリーミング表示されます。
  - **Ask all**：テーブルに全員を集めて同じ質問を投げかけ、回答を並べて比較できます。
- **API キー不要のローカル CLI / IDE 連携**：**Settings → AI keys → IDE & MCP Bridge** から、ローカルの CLI（`agy` / Antigravity、`claude` / Claude Code、`codex` / OpenAI Codex）をワンクリックで連携できます。
- **MCP サーバー & 外部エージェント連動**：Streamable HTTP（`/mcp`）および stdio（`tools/mcp-server.mjs`）に対応。外部のコーディングエージェントの動作に合わせて、部屋の中のキャラクターが作業・タイピング・完了アニメーションを行います。
- **ルームラジオ & 音楽プレイヤー**：部屋のレコード棚／ラジオ（または `🎵` ボタン）をクリックすると、各部屋に合わせた Google Lyria BGM、内蔵 Lo-fi シンセ、ネットラジオ、YouTube / YouTube Music プレイリストを再生可能。画面下部に再生バー（シークバー、前へ、一時停止／再生、停止、次へ）と表示切替できる YouTube 動画ドックを備えています。
- **環境演出 & 記念撮影**：昼夜サイクル、天気エフェクト、省電力モード、モーション軽減、`📷` グループ写真撮影に対応。

---

## クイックスタート

[Node.js](https://nodejs.org) 20 以上が必要です。

```sh
npm install
npm run dev
```

ブラウザで `http://localhost:5173`（または Vite が表示したポート）を開き、**Enter the room** を押してください。

- `npm run dev:lan`：自宅 LAN 内の他デバイス（スマホなど）からアクセスできます。信頼できるネットワークのみで使用してください。
- `npm run build`：TypeScript をコンパイルし、`dist/` に静的ファイルをビルドします。

---

## 本物の AI を接続する

### 方法 1：ローカル CLI / IDE（API キー不要）

1. `agy`（Antigravity）、`claude`（Claude Code）、または `codex`（OpenAI Codex）をインストールしてログインします。
2. **Settings → AI keys → IDE & MCP Bridge** を開き、**⚡ Link local CLIs** をクリックします。
3. 連携したキャラクターのチャットを開いてメッセージを送ります。

### 方法 2：自分の API キーを使う

**Settings → AI keys** を開き、キャラクターとプロバイダーを選んで API キーを貼り付けます。キーはこのブラウザの `localStorage` にのみ保存され、リポジトリに含まれたり外部へ送信されたりすることはありません。

対応プロバイダー：OpenAI、Anthropic（Claude）、Google Gemini、DeepSeek、Z.ai（GLM）、Baidu Qianfan（ERNIE）、Alibaba Model Studio（Qwen）、Moonshot（Kimi）、Volcengine Ark（Doubao）、MiniMax、xAI（Grok）、OpenRouter、その他 OpenAI 互換エンドポイント（ローカルの Ollama を含む）。

### 方法 3：キーなしで試す（モックモード）

ブラウザのコンソールで次を実行します：

```js
localStorage.setItem("aichan.mock", "1");
```

リロードすると全キャラクターが仮の回答を返すようになり、デスク移動・タイピング・ストリーミング・ミーティングの一連の流れを無料で体験できます。削除すると通常モードに戻ります。

---

## キャラクターの状態を IDE と連携する（MCP ＆ ライフサイクルフック）

IDE のエージェントが作業している間、部屋の中のキャラクターが自動でデスクに移動してタイピングし、完了時にお知らせするように連携できます。

### 1. 開発サーバーを起動

```sh
npm run dev
```

ブラウザで部屋を開いたままにします（通常は `http://localhost:5173`、使用中の場合は `5174`）。

> **トークン消費について（Hook と MCP の違い）**：**Hook は 0 トークン**です（LLM の外で実行され、`localhost` へ小さなローカル HTTP リクエストを送るだけ）。**MCP** は少量のツール定義（約 300〜500 キャッシュ対象トークン）と呼び出しごとに約 50〜150 トークンを消費します。作業中／待機アニメーションだけが目的なら **Hook** がおすすめです。

### 2. 自動ステータスフック — Antigravity・Claude Code・その他エージェント対応（おすすめ・0 トークン）

`tools/agy-hook.mjs` はライフサイクルフックに対応する**どのエージェントでも**利用できます（`AICHAN_CHARACTER` に `gemini`・`claude`・`gpt`・`deepseek` などを指定）。

**Antigravity**（`~/.gemini/config/hooks.json`、`/path/to/AIChanRoom` をご自身のパスに置換）：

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

**キャラの反応**

| エージェントの状態 | キャラの動き | Claude Code | Codex | Antigravity |
| --- | --- | --- | --- | --- |
| 承認や回答を待っている（`waiting`） | 前に出てきて手を振り、部屋・キャラバー・タブのタイトルにオレンジの `!` が出ます | ✓ | ✓ | 質問のみ（承認プロンプトのイベントがありません） |
| ビルド・テスト・lint が失敗（`failed`） | 雨雲の下でしょんぼりして、また作業に戻ります | ✓ | ✓（コマンド出力から判定） | ✓（コマンド出力から判定） |

上の JSON は基本構成です。**設定 → AI 連携** のワンクリックボタンなら、お使いのバージョンが対応する全イベントを導入します。以前に Hook を接続した方は、そこで一度 **Hook を更新** を押してください。Codex では一度 `/hooks` を実行して新しい Hook を信頼してください。エージェントは承認したコマンドが*終わる*まで次の通知を送らないため、長いコマンドの間も手を振っているときはカードの **✓ 返事したよ** を押してください。

その他のエージェント（Codex・Cursor・Gemini CLI・自作スクリプト）も同じコマンドで `AICHAN_CHARACTER=<id>`（`Start` / `PostToolUse` / `Stop`）を指定するか、`POST /api/aichan/status` を呼び出せます。

デフォルトでは **Gemini**（`AICHAN_CHAR=gemini`）が連動します。環境変数 `AICHAN_CHAR=claude` などで対象キャラを変更できます。

### 3. MCP で接続（Antigravity、Claude Code、Codex、Cursor など）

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

利用可能なツール：`aichan_get_status`（部屋の状態を取得）、`aichan_set_status`（キャラを `working` / `waiting` / `failed` / `done` / `error` / `idle` に設定）。

### 4. HTTP API を直接呼び出す（独自スクリプトやフック向け）

```sh
curl -X POST http://localhost:5173/api/aichan/status \
  -H "Content-Type: application/json" \
  -d '{"character":"claude","state":"working","label":"Refactoring API"}'
```

---

## 開発メモ

- **技術構成**：TypeScript、[PixiJS](https://pixijs.com) 8、プレーン HTML/CSS HUD、Vite。
- **主要ファイル**：`src/game.ts`（部屋・カメラ）、`src/brain.ts`（キャラクター AI）、`src/actor.ts`（スプライト・アニメーション）、`src/furniture.ts`（家具・スポット）、`src/music.ts`（ラジオ・音楽プレイヤー）、`src/ui.ts`（UI・モーダル）、`tools/vite-bridge.mjs`（ローカル CLI・MCP ブリッジ）。
- **コンソール補助**：`game`、`ui`、`game.showNav()`。
- **アートパイプライン**：元素材とスクリプトは [`art/`](art/README.md) にあり、`tools/pack_assets.py` で `public/assets/` へパックします。詳細は [NOTES.md](NOTES.md) と [docs/wiki](docs/wiki/Home.md) を参照してください。

---

## 参考・クレジット

- **キャラクター原案**：主に [ZipZipPipe（胖次狐）](https://space.bilibili.com/4168597) 氏および AI ちゃんファンコミュニティの創作に基づいています。
- **参考資料**：[lmy414/ai-chan-sheets](https://github.com/lmy414/ai-chan-sheets)（CC BY-NC-SA 4.0）および [AI ちゃんファンサイト](https://xn--pssy23gqgbz2d718b.com/en/) を参照しています。ちびキャラなど一部の派生デザインにはコミュニティ作者や出典未記載の作品も含まれており、個別の出典・権利状況は上流の [著作権・ライセンス記録](https://github.com/lmy414/ai-chan-sheets/blob/main/%E7%89%88%E6%9D%83%E4%B8%8E%E6%8E%88%E6%9D%83.md) に準拠します。
- **権利およびクレジットについて**：本ゲーム内のイラストやスプライトは非商用の二次創作であり、原作者の権利を変更するものではありません。原作者または権利者の方でクレジットの追記・修正やコンテンツの削除をご希望の場合は、Issue よりご連絡いただければ速やかに対応いたします。

## ライセンス・非商用利用について

- **非商用限定**：本リポジトリは非商用ゲームであり、**商用利用は禁止**されています。
- **ライセンス（コード・アート共通）**：[CC BY-NC-SA 4.0](LICENSE) — 著作者表示必須（[本リポジトリ貢献者](https://github.com/holopekochan/AIChanRoom/graphs/contributors) および [CREDITS.md](CREDITS.md) の原作者を明記）、非営利、継承。

本プロジェクトは非公式のファン作品であり、OpenAI、Anthropic、Google、DeepSeek その他の AI 企業とは一切関係ありません。
