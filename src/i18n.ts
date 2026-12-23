export type Lang = "en" | "zh-CN" | "zh-TW" | "ja" | "ko";

export const LANG_LIST: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "zh-CN", label: "简体中文" },
  { id: "zh-TW", label: "繁體中文" },
  { id: "ja", label: "日本語" },
  { id: "ko", label: "한국어" },
];

function matchLang(raw: string): Lang | null {
  const s = raw.toLowerCase();
  if (s.startsWith("zh-tw") || s.startsWith("zh-hk") || s.startsWith("zh-mo") || s.includes("hant")) return "zh-TW";
  if (s.startsWith("zh")) return "zh-CN";
  if (s.startsWith("ja")) return "ja";
  if (s.startsWith("ko")) return "ko";
  if (s.startsWith("en")) return "en";
  return null;
}

export function detectLang(): Lang {
  if (typeof navigator !== "undefined") {
    const list = Array.isArray(navigator.languages) && navigator.languages.length ? navigator.languages : [navigator.language];
    for (const item of list) {
      if (!item) continue;
      const m = matchLang(item);
      if (m) return m;
    }
  }
  return "en";
}

function initialLang(): Lang {
  try {
    const raw = localStorage.getItem("aichan.settings.v1");
    if (raw) {
      const parsed = JSON.parse(raw);
      const l = parsed?.lang === "zh" ? "zh-CN" : parsed?.lang;
      if (l === "en" || l === "zh-CN" || l === "zh-TW" || l === "ja" || l === "ko") return l;
    }
  } catch {}
  return detectLang();
}

let currentLang: Lang = initialLang();
if (typeof document !== "undefined") document.documentElement.lang = currentLang;
export function setLang(lang: Lang) {
  currentLang = lang;
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}
export function getLang(): Lang {
  return currentLang;
}

const DICT: Record<string, Record<Lang, string>> = {
  // Title / Loading
  "title.sub": { en: "an unofficial fan game", "zh-CN": "非官方粉丝同人游戏", "zh-TW": "非官方粉絲同人遊戲", ja: "非公式ファンゲーム", ko: "비공식 팬 게임" },
  "title.loading": { en: "Loading…", "zh-CN": "加载中…", "zh-TW": "載入中…", ja: "読み込み中…", ko: "불러오는 중…" },
  "title.opening": { en: "Opening the door…", "zh-CN": "正在推开房门…", "zh-TW": "正在推開房門…", ja: "ドアを開けています…", ko: "문을 여는 중…" },
  "title.setup": { en: "Setting up the room…", "zh-CN": "正在布置房间…", "zh-TW": "正在佈置房間…", ja: "お部屋を準備中…", ko: "방을 꾸미는 중…" },
  "title.waking": { en: "Waking everyone up…", "zh-CN": "正在叫醒大家…", "zh-TW": "正在叫醒大家…", ja: "みんなを起こしています…", ko: "모두를 깨우는 중…" },
  "title.ready": { en: "Ready!", "zh-CN": "准备就绪！", "zh-TW": "準備就緒！", ja: "準備完了！", ko: "준비 완료!" },
  "title.enter": { en: "Enter the room", "zh-CN": "进入房间", "zh-TW": "進入房間", ja: "部屋に入る", ko: "방에 들어가기" },

  // Dock & top-right
  "dock.chat": { en: "Chat", "zh-CN": "聊天", "zh-TW": "聊天", ja: "チャット", ko: "채팅" },
  "dock.askAll": { en: "Ask all", "zh-CN": "问大家", "zh-TW": "問大家", ja: "みんなに聞く", ko: "모두에게" },
  "dock.room": { en: "Room", "zh-CN": "房间", "zh-TW": "房間", ja: "部屋", ko: "방 꾸미기" },
  "dock.settings": { en: "Settings", "zh-CN": "设置", "zh-TW": "設定", ja: "設定", ko: "설정" },
  "top.radio": { en: "Room radio & music", "zh-CN": "房间电台与音乐", "zh-TW": "房間電台與音樂", ja: "ルームラジオ＆音楽", ko: "룸 라디오 및 음악" },
  "top.time": { en: "Day / night", "zh-CN": "昼夜切换", "zh-TW": "晝夜切換", ja: "昼 / 夜", ko: "낮 / 밤" },
  "top.clockTip": { en: "Click to switch 12h / 24h", "zh-CN": "点击切换 12/24 小时制", "zh-TW": "點擊切換 12/24 小時制", ja: "クリックで 12h / 24h 切替", ko: "클릭하여 12/24시간제 전환" },
  "top.style": { en: "Tall or chibi", "zh-CN": "高挑 / Q 版", "zh-TW": "高挑 / Q 版", ja: "等身 / ちび", ko: "기본 / 치비" },
  "top.photo": { en: "Take a photo", "zh-CN": "合影拍照", "zh-TW": "合影拍照", ja: "記念写真", ko: "단체 사진" },

  // Character card
  "card.hint": { en: "Tap the floor to send her somewhere.", "zh-CN": "点击地板让她走到那里。", "zh-TW": "點擊地板讓她走到那裡。", ja: "床をタップするとそこへ歩きます。", ko: "바닥을 누르면 그곳으로 이동합니다." },
  "card.giveTask": { en: "💬 Give a task", "zh-CN": "💬 派发任务", "zh-TW": "💬 指派任務", ja: "💬 タスクを頼む", ko: "💬 작업 맡기기" },
  "card.reward": { en: "🎁 Reward", "zh-CN": "🎁 互动奖励", "zh-TW": "🎁 互動獎勵", ja: "🎁 ごほうび", ko: "🎁 보상하기" },
  "ctx.pat": { en: "✋ Headpat", "zh-CN": "✋ 摸摸头", "zh-TW": "✋ 摸摸頭", ja: "✋ なでなで", ko: "✋ 쓰다듬기" },
  "ctx.petPat": { en: "✋ Pet", "zh-CN": "✋ 抚摸", "zh-TW": "✋ 撫摸", ja: "✋ なでる", ko: "✋ 쓰다듬기" },
  "ctx.food": { en: "🍰 Give snack", "zh-CN": "🍰 投喂零食", "zh-TW": "🍰 投餵點心", ja: "🍰 おやつをあげる", ko: "🍰 간식 주기" },
  "ctx.petFood": { en: "🍖 Give treat", "zh-CN": "🍖 投喂小零食", "zh-TW": "🍖 投餵小零食", ja: "🍖 おやつをあげる", ko: "🍖 간식 주기" },
  "ctx.gift": { en: "🎁 Give gift", "zh-CN": "🎁 送小礼物", "zh-TW": "🎁 送小禮物", ja: "🎁 プレゼントを贈る", ko: "🎁 선물 주기" },
  "ctx.petGift": { en: "🎾 Give toy", "zh-CN": "🎾 给玩具", "zh-TW": "🎾 給玩具", ja: "🎾 おもちゃをあげる", ko: "🎾 장난감 주기" },
  "ctx.freeTag": { en: "0 tokens", "zh-CN": "0 Token", "zh-TW": "0 Token", ja: "0 トークン", ko: "0 토큰" },
  "ctx.switchSkin": { en: "🎨 Switch look", "zh-CN": "🎨 切换形象", "zh-TW": "🎨 切換形象", ja: "🎨 衣装を切替", ko: "🎨 의상 변경" },
  "ctx.skinM4": { en: "M4", "zh-CN": "M4 新版", "zh-TW": "M4 新版", ja: "M4 新版", ko: "M4 신버전" },
  "ctx.skinClassic": { en: "Classic", "zh-CN": "经典版", "zh-TW": "經典版", ja: "クラシック", ko: "클래식" },
  "ctx.skinTall": { en: "Sleek", "zh-CN": "修长版", "zh-TW": "修長版", ja: "スリム", ko: "슬림" },
  "ctx.skinCute": { en: "Cute", "zh-CN": "可爱版", "zh-TW": "可愛版", ja: "キュート", ko: "큐트" },
  "ctx.nap": { en: "💤 Take a nap", "zh-CN": "💤 睡个午觉", "zh-TW": "💤 睡個午覺", ja: "💤 お昼寝する", ko: "💤 낮잠 자기" },
  "card.chat": { en: "💬 Chat", "zh-CN": "💬 聊天", "zh-TW": "💬 聊天", ja: "💬 チャット", ko: "💬 채팅" },
  "card.addKey": { en: "🔑 Add key", "zh-CN": "🔑 添加密钥", "zh-TW": "🔑 新增金鑰", ja: "🔑 キーを追加", ko: "🔑 키 추가" },
  "card.settings": { en: "⚙️ Settings", "zh-CN": "⚙️ 设置", "zh-TW": "⚙️ 設定", ja: "⚙️ 設定", ko: "⚙️ 설정" },
  "card.working": { en: "Working on your task", "zh-CN": "正在处理你的任务", "zh-TW": "正在處理你的任務", ja: "タスクを作業中", ko: "작업 처리 중" },
  "card.waiting": { en: "Needs you: {msg}", "zh-CN": "需要你：{msg}", "zh-TW": "需要你：{msg}", ja: "確認待ち：{msg}", ko: "확인 필요: {msg}" },
  "card.answered": { en: "✓ I answered", "zh-CN": "✓ 已回复", "zh-TW": "✓ 已回覆", ja: "✓ 返事したよ", ko: "✓ 답했어요" },
  "title.asking": { en: "{name} needs you", "zh-CN": "{name} 需要你", "zh-TW": "{name} 需要你", ja: "{name} が待っています", ko: "{name} 확인 필요" },
  "card.meeting": { en: "In a meeting", "zh-CN": "正在开会", "zh-TW": "正在開會", ja: "ミーティング中", ko: "회의 중" },
  "card.away": { en: "Out for a walk (back soon)", "zh-CN": "出门散步去了（马上回来）", "zh-TW": "出門散步去了（馬上回來）", ja: "お散歩中（すぐ戻ります）", ko: "잠시 외출 중 (곧 돌아와요)" },
  "card.ready": { en: "Ready · {model}", "zh-CN": "就绪 · {model}", "zh-TW": "就緒 · {model}", ja: "準備OK · {model}", ko: "준비됨 · {model}" },
  "card.noKey": { en: "Not connected yet: can't work, but can still hang out", "zh-CN": "尚未设置连接：暂时无法干活，但仍可在房内活动", "zh-TW": "尚未設定連接：暫時無法工作，但仍可在房內活動", ja: "未接続：作業はできませんが部屋でくつろぎます", ko: "미연결: 작업은 할 수 없지만 방에서 지낼 수 있어요" },

  // Chat
  "chat.notInRoom": { en: "Working (she isn't in the room right now)…", "zh-CN": "正在处理（她当前不在房间里）…", "zh-TW": "正在處理（她目前不在房間裡）…", ja: "作業中（今は部屋にいません）…", ko: "작업 중 (현재 방에 없음)…" },
  "chat.afterMeeting": { en: "In a meeting; she'll finish this after", "zh-CN": "正在开会，结束后会继续处理", "zh-TW": "正在開會，結束後會繼續處理", ja: "ミーティング中（終了後に続けます）", ko: "회의 중이며 끝난 후 처리합니다" },
  "chat.typing": { en: "Typing the answer…", "zh-CN": "正在输入回答…", "zh-TW": "正在輸入回答…", ja: "回答を入力中…", ko: "답변 입력 중…" },
  "chat.thinking": { en: "Thinking at her desk…", "zh-CN": "正在书桌前思考…", "zh-TW": "正在書桌前思考…", ja: "デスクで考え中…", ko: "책상에서 생각 중…" },
  "chat.heading": { en: "Heading to her desk…", "zh-CN": "正在走向书桌…", "zh-TW": "正在走向書桌…", ja: "デスクへ移動中…", ko: "책상으로 이동 중…" },
  "chat.queued": { en: "Waiting her turn…", "zh-CN": "正在排队等待…", "zh-TW": "正在排隊等待…", ja: "順番待ち中…", ko: "차례를 기다리는 중…" },
  "chat.bringing": { en: "Answer ready ✓ She's bringing it over~", "zh-CN": "回答已就绪 ✓ 她正拿过来~", "zh-TW": "回答已就緒 ✓ 她正拿過來~", ja: "回答完了 ✓ 持ってきています〜", ko: "답변 완료 ✓ 가져오는 중~" },
  "chat.stop": { en: "Stop", "zh-CN": "停止", "zh-TW": "停止", ja: "停止", ko: "중지" },
  "chat.hiReady": { en: "Hi! I'm {name}. Give me a task and I'll go to my desk and work on it!", "zh-CN": "你好！我是 {name}。给我派个任务，我就去书桌前帮你处理！", "zh-TW": "你好！我是 {name}。給我派個任務，我就去書桌前幫你處理！", ja: "こんにちは！{name} です。タスクをお願いしてくれればデスクで作業するよ！", ko: "안녕! 나는 {name}이야. 작업을 맡겨주면 책상에서 처리해 줄게!" },
  "chat.hiNoKey": { en: "Hi! I'm {name}. I don't have a key yet, so I can't work. Add one and I'll get busy!", "zh-CN": "你好！我是 {name}。我还没有配置密钥，暂时不能工作。添加密钥后就可以开工啦！", "zh-TW": "你好！我是 {name}。我還沒有設定金鑰，暫時不能工作。新增金鑰後就能開工囉！", ja: "こんにちは！{name} です。まだキーがないので作業できません。追加してくれたら頑張るよ！", ko: "안녕! 나는 {name}이야. 아직 키가 없어서 일을 못 해. 키를 추가해 주면 바로 시작할게!" },
  "chat.placeholder": { en: "Give {name} a task…", "zh-CN": "给 {name} 派发一个任务…", "zh-TW": "給 {name} 指派一個任務…", ja: "{name} にタスクを依頼…", ko: "{name}에게 작업 맡기기…" },
  "chat.placeholderNoKey": { en: "Add a key to give tasks", "zh-CN": "添加密钥后即可派发任务", "zh-TW": "新增金鑰後即可指派任務", ja: "タスクを依頼するにはキーを追加", ko: "작업을 맡기려면 키를 추가하세요" },
  "chat.waitBusy": { en: "Wait for her current reply to finish, or click Stop.", "zh-CN": "请等待当前回复完成，或点击停止。", "zh-TW": "請等待目前回覆完成，或點擊停止。", ja: "現在の回答が終わるまで待つか、停止を押してください。", ko: "현재 답변이 끝날 때까지 기다리거나 중지를 누르세요." },
  "chat.noKeyShort": { en: "no key yet", "zh-CN": "未配置密钥", "zh-TW": "未設定金鑰", ja: "キー未設定", ko: "키 없음" },
  "chat.clearTip": { en: "Clear this chat", "zh-CN": "清空此聊天", "zh-TW": "清空此聊天", ja: "チャットを消去", ko: "채팅 지우기" },
  "chat.clearConfirm": { en: "Clear?", "zh-CN": "确认清空？", "zh-TW": "確認清空？", ja: "消去しますか？", ko: "지울까요?" },
  "err.quota": {
    en: "⏳ {label}: Usage or rate limit reached{extra}.",
    "zh-CN": "⏳ {label}：已达到使用额度或频率限制{extra}。",
    "zh-TW": "⏳ {label}：已達到使用額度或頻率限制{extra}。",
    ja: "⏳ {label}：利用上限またはレート制限に達しました{extra}。",
    ko: "⏳ {label}: 사용량 또는 요청 한도에 도달했습니다{extra}.",
  },
  "err.auth": {
    en: "🔑 {label}: Authentication failed — check your API key or sign in to the CLI again.",
    "zh-CN": "🔑 {label}：认证失败，请检查 API 密钥或重新登录本地 CLI。",
    "zh-TW": "🔑 {label}：驗證失敗，請檢查 API 金鑰或重新登入本機 CLI。",
    ja: "🔑 {label}：認証に失敗しました。API キーを確認するか CLI に再ログインしてください。",
    ko: "🔑 {label}: 인증에 실패했습니다. API 키를 확인하거나 로컬 CLI에 다시 로그인하세요.",
  },
  "err.model": {
    en: "🤖 {label}: Model unavailable or not found — pick another model in Settings → AI Connection.",
    "zh-CN": "🤖 {label}：当前模型不可用或不存在，请在「设置 → AI 连接」中更换模型。",
    "zh-TW": "🤖 {label}：目前模型無法使用或不存在，請在「設定 → AI 連線」中切換模型。",
    ja: "🤖 {label}：選択されたモデルが見つかりません。「設定 → AI 連携」で別のモデルを選んでください。",
    ko: "🤖 {label}: 모델을 찾을 수 없거나 사용할 수 없습니다. 「설정 → AI 연결」에서 다른 모델을 선택하세요.",
  },
  "err.context": {
    en: "📏 {label}: Message or chat history is too long — clear chat or shorten your prompt.",
    "zh-CN": "📏 {label}：消息或聊天记录过长，请清空对话或缩短输入内容。",
    "zh-TW": "📏 {label}：訊息或聊天紀錄過長，請清空對話或縮短輸入內容。",
    ja: "📏 {label}：メッセージまたは履歴が長すぎます。チャットを消去するか短くしてください。",
    ko: "📏 {label}: 메시지나 대화 기록이 너무 깁니다. 대화를 지우거나 짧게 입력해 주세요.",
  },
  "err.billing": {
    en: "💳 {label}: Insufficient credits or billing issue — check your provider account.",
    "zh-CN": "💳 {label}：账户余额不足或计费异常，请检查服务商账户。",
    "zh-TW": "💳 {label}：帳戶餘額不足或計費異常，請檢查服務商帳戶。",
    ja: "💳 {label}：クレジット残高不足または請求エラーです。アカウントを確認してください。",
    ko: "💳 {label}: 크레딧 부족 또는 결제 오류가 발생했습니다. 계정 상태를 확인하세요.",
  },
  "err.server": {
    en: "☁️ {label}: Service is temporarily busy or unavailable — please try again shortly.",
    "zh-CN": "☁️ {label}：AI 服务暂时繁忙或不可用，请稍后重试。",
    "zh-TW": "☁️ {label}：AI 服務暫時繁忙或無法使用，請稍後再試。",
    ja: "☁️ {label}：サービスが一時的に混雑または利用不可です。少し待ってから再試行してください。",
    ko: "☁️ {label}: 서비스가 일시적으로 혼잡하거나 응답하지 않습니다. 잠시 후 다시 시도해 주세요.",
  },
  "err.timeout": {
    en: "⏱️ {label}: Request timed out — please try again.",
    "zh-CN": "⏱️ {label}：请求超时，请重试。",
    "zh-TW": "⏱️ {label}：請求逾時，請重試。",
    ja: "⏱️ {label}：タイムアウトしました。もう一度お試しください。",
    ko: "⏱️ {label}: 요청 시간이 초과되었습니다. 다시 시도해 주세요.",
  },
  "chat.needsKey": { en: "{name} needs an API key to work.", "zh-CN": "{name} 需要配置 API 密钥或本地 CLI 才能工作。", "zh-TW": "{name} 需要設定 API 金鑰或本機 CLI 才能工作。", ja: "{name} が作業するには API キーまたはローカル CLI が必要です。", ko: "{name}이(가) 작업하려면 API 키 또는 로컬 CLI가 필요합니다." },
  "chat.addKeyBtn": { en: "🔑 Add a key", "zh-CN": "🔑 添加密钥", "zh-TW": "🔑 新增金鑰", ja: "🔑 キーを追加", ko: "🔑 키 추가" },
  "chat.copy": { en: "Copy", "zh-CN": "复制", "zh-TW": "複製", ja: "コピー", ko: "복사" },

  // Meeting / Ask all
  "meet.title": { en: "🗳️ Ask everyone", "zh-CN": "🗳️ 全员圆桌会议", "zh-TW": "🗳️ 全員圓桌會議", ja: "🗳️ みんなに聞く", ko: "🗳️ 모두에게 물어보기" },
  "meet.desc": { en: "They gather around the meeting table, think, and each one answers. Characters without a key come along to listen.", "zh-CN": "大家会围坐会议桌思考并各自作答。没有配置密钥的角色也会一起来旁听。", "zh-TW": "大家會圍坐會議桌思考並各自作答。沒有設定金鑰的角色也會一起來旁聽。", ja: "みんなでテーブルに集まって考え、それぞれ回答します。キーがない子も一緒に聞いてくれます。", ko: "모두 회의 테이블에 모여 생각하고 각자 답변합니다. 키가 없는 캐릭터도 함께 듣습니다." },
  "meet.placeholder": { en: "Ask everyone the same question, then compare their answers side by side…", "zh-CN": "向大家提出同一个问题，并排对比她们的回答…", "zh-TW": "向大家提出同一個問題，並排比較她們的回答…", ja: "みんなに同じ質問をして、回答を並べて比較します…", ko: "모두에게 같은 질문을 하고 답변을 나란히 비교해 보세요…" },
  "meet.willAnswer": { en: "will answer", "zh-CN": "参与回答", "zh-TW": "參與回答", ja: "回答します", ko: "답변 예정" },
  "meet.listens": { en: "listens (no key)", "zh-CN": "旁听（无密钥）", "zh-TW": "旁聽（無金鑰）", ja: "聞くだけ（キーなし）", ko: "듣기만 함 (키 없음)" },
  "meet.start": { en: "Start the meeting", "zh-CN": "开始会议", "zh-TW": "開始會議", ja: "ミーティング開始", ko: "회의 시작" },
  "meet.watch": { en: "Watch the room", "zh-CN": "回到房间观看", "zh-TW": "回到房間觀看", ja: "部屋を見る", ko: "방 구경하기" },
  "meet.stop": { en: "Stop meeting", "zh-CN": "停止会议", "zh-TW": "停止會議", ja: "ミーティング中止", ko: "회의 중지" },
  "meet.end": { en: "End meeting", "zh-CN": "结束会议", "zh-TW": "結束會議", ja: "ミーティング終了", ko: "회의 종료" },
  "meet.done": { en: "✓ done", "zh-CN": "✓ 完成", "zh-TW": "✓ 完成", ja: "✓ 完了", ko: "✓ 완료" },
  "meet.thinking": { en: "thinking…", "zh-CN": "思考中…", "zh-TW": "思考中…", ja: "考え中…", ko: "생각 중…" },
  "meet.modeParallel": { en: "🗳️ Parallel", "zh-CN": "🗳️ 各自作答", "zh-TW": "🗳️ 各自作答", ja: "🗳️ 個別回答", ko: "🗳️ 개별 답변" },
  "meet.modeRoundtable": { en: "💬 Roundtable", "zh-CN": "💬 圆桌讨论", "zh-TW": "💬 圓桌討論", ja: "💬 ラウンドテーブル", ko: "💬 원탁 토론" },
  "meet.descRoundtable": { en: "Round 1: everyone shares initial ideas → Round 2: they read & discuss each other's points → Chair summarizes a Final Result.", "zh-CN": "第 1 轮各自提出想法 → 第 2 轮互相阅读并讨论观点 → 主持人汇总最终结论。", "zh-TW": "第 1 輪各自提出想法 → 第 2 輪互相閱讀並討論觀點 → 主持人彙整最終結論。", ja: "第1ラウンドで各自が提案 → 第2ラウンドでお互いの意見を議論 → 議長が最終結論をまとめます。", ko: "1라운드 각자 아이디어 제안 → 2라운드 서로 의견 토론 → 의장이 최종 결론을 정리합니다." },
  "meet.chair": { en: "👑 Chair", "zh-CN": "👑 主持人", "zh-TW": "👑 主持人", ja: "👑 議長", ko: "👑 의장" },
  "meet.chairHint": { en: "👑 Chair: {name} (click 👑 to switch)", "zh-CN": "👑 主持人：{name}（点 👑 切换）", "zh-TW": "👑 主持人：{name}（點 👑 切換）", ja: "👑 議長：{name}（👑で変更）", ko: "👑 의장: {name} (👑 클릭해 변경)" },
  "meet.chairTip": { en: "Set as Chair (writes the Final Result)", "zh-CN": "设为主持人（负责总结最终结论）", "zh-TW": "設為主持人（負責總結最終結論）", ja: "議長に設定（最終結論をまとめます）", ko: "의장으로 설정 (최종 결론 작성)" },
  "meet.roundInitial": { en: "Round 1 · Initial ideas", "zh-CN": "第 1 轮 · 各自想法", "zh-TW": "第 1 輪 · 各自想法", ja: "第1ラウンド · 最初のアイデア", ko: "1라운드 · 초기 아이디어" },
  "meet.roundDiscuss": { en: "Round {n} · Group discussion", "zh-CN": "第 {n} 轮 · 互相讨论", "zh-TW": "第 {n} 輪 · 互相討論", ja: "第{n}ラウンド · グループ議論", ko: "{n}라운드 · 그룹 토론" },
  "meet.discuss": { en: "💬 Let them discuss", "zh-CN": "💬 开始互相讨论", "zh-TW": "💬 開始互相討論", ja: "💬 みんなで議論", ko: "💬 함께 토론하기" },
  "meet.anotherRound": { en: "💬 Another round", "zh-CN": "💬 再讨论一轮", "zh-TW": "💬 再討論一輪", ja: "💬 もう1ラウンド", ko: "💬 한 라운드 더" },
  "meet.summarize": { en: "✨ Summarize result", "zh-CN": "✨ 总结最终结论", "zh-TW": "✨ 總結最終結論", ja: "✨ 最終結論をまとめる", ko: "✨ 최종 결론 요약" },
  "meet.resummarize": { en: "✨ Re-summarize", "zh-CN": "✨ 重新总结", "zh-TW": "✨ 重新總結", ja: "✨ まとめ直す", ko: "✨ 다시 요약" },
  "meet.finalResult": { en: "✨ Final Result", "zh-CN": "✨ 最终结论", "zh-TW": "✨ 最終結論", ja: "✨ 最終結論", ko: "✨ 최종 결론" },
  "meet.synthesizing": { en: "synthesizing…", "zh-CN": "汇总结论中…", "zh-TW": "彙整結論中…", ja: "結論をまとめ中…", ko: "결론 정리 중…" },
  "meet.followPlaceholder": { en: "Add a comment or follow-up to steer the next discussion round…", "zh-CN": "添加补充意见或追问，让她们继续下一轮讨论…", "zh-TW": "新增補充意見或追問，讓她們繼續下一輪討論…", ja: "コメントや追加の質問を入れて議論を続ける…", ko: "코멘트나 추가 질문을 입력해 다음 토론을 이어가세요…" },
  "meet.followSend": { en: "💬 Continue", "zh-CN": "💬 继续讨论", "zh-TW": "💬 繼續討論", ja: "💬 議論を続ける", ko: "💬 토론 이어가기" },
  "meet.userNote": { en: "Your comment", "zh-CN": "你的补充", "zh-TW": "你的補充", ja: "あなたのコメント", ko: "내 코멘트" },

  // Edit bar
  "edit.title": { en: "✎ Edit room", "zh-CN": "✎ 编辑房间", "zh-TW": "✎ 編輯房間", ja: "✎ 部屋を編集", ko: "✎ 방 편집" },
  "edit.drag": { en: "Drag to move.", "zh-CN": "拖动以移动。", "zh-TW": "拖曳以移動。", ja: "ドラッグで移動。", ko: "드래그하여 이동." },
  "edit.tap": { en: "Tap a piece to select it, drag to move it.", "zh-CN": "点击家具选中，拖动以移动。", "zh-TW": "點擊家具選取，拖曳以移動。", ja: "家具をタップして選択、ドラッグで移動。", ko: "가구를 눌러 선택하고 드래그하여 이동하세요." },
  "edit.add": { en: "＋ Add furniture…", "zh-CN": "＋ 添加家具…", "zh-TW": "＋ 新增家具…", ja: "＋ 家具を追加…", ko: "＋ 가구 추가…" },
  "furn.desk": { en: "Desk set", "zh-CN": "书桌套装", "zh-TW": "書桌套裝", ja: "デスクセット", ko: "책상 세트" },
  "furn.bed": { en: "Wood Bed", "zh-CN": "温馨木床", "zh-TW": "溫馨木床", ja: "木製ベッド", ko: "원목 침대" },
  "furn.bed_pink": { en: "Pink Bed", "zh-CN": "粉红蝴蝶结床", "zh-TW": "粉紅蝴蝶結床", ja: "ピンクベッド", ko: "핑크 침대" },
  "furn.bed_blue": { en: "Sky Blue Bed", "zh-CN": "天蓝云朵床", "zh-TW": "天藍雲朵床", ja: "スカイブルーベッド", ko: "스카이블루 침대" },
  "furn.bed_cat": { en: "Cat-Ear Bed", "zh-CN": "猫耳木床", "zh-TW": "貓耳木床", ja: "猫耳ベッド", ko: "고양이귀 침대" },
  "furn.mat": { en: "Nap mat", "zh-CN": "午睡软垫", "zh-TW": "午睡軟墊", ja: "お昼寝マット", ko: "낮잠 매트" },
  "furn.sofa": { en: "Sofa", "zh-CN": "双人沙发", "zh-TW": "雙人沙發", ja: "ソファ", ko: "소파" },
  "furn.beanbag": { en: "Beanbag", "zh-CN": "懒人沙发", "zh-TW": "懶人沙發", ja: "ビーズクッション", ko: "빈백 소파" },
  "furn.bookshelf": { en: "Bookshelf", "zh-CN": "大书架", "zh-TW": "大書架", ja: "本棚", ko: "책장" },
  "furn.whiteboard": { en: "Whiteboard", "zh-CN": "白板", "zh-TW": "白板", ja: "ホワイトボード", ko: "화이트보드" },
  "furn.plant": { en: "Plant", "zh-CN": "绿植盆栽", "zh-TW": "綠植盆栽", ja: "観葉植物", ko: "화분" },
  "furn.big_plant": { en: "Big plant", "zh-CN": "大型绿植", "zh-TW": "大型綠植", ja: "大きな観葉植物", ko: "큰 화분" },
  "furn.floor_lamp": { en: "Floor lamp", "zh-CN": "落地灯", "zh-TW": "落地燈", ja: "フロアランプ", ko: "플로어 램프" },
  "furn.aquarium": { en: "Aquarium", "zh-CN": "生态鱼缸", "zh-TW": "生態魚缸", ja: "水槽", ko: "어항" },
  "furn.small_bookcase": { en: "Record shelf", "zh-CN": "唱片机柜", "zh-TW": "唱片機櫃", ja: "レコード棚", ko: "레코드 선반" },
  "furn.side_table": { en: "Snack table", "zh-CN": "茶点小桌", "zh-TW": "茶點小桌", ja: "サイドテーブル", ko: "다과 테이블" },
  "furn.rug": { en: "Rug", "zh-CN": "地毯", "zh-TW": "地毯", ja: "ラグ", ko: "러그" },
  "furn.coat_rack": { en: "Coat rack", "zh-CN": "衣帽架", "zh-TW": "衣帽架", ja: "コート掛け", ko: "옷걸이" },
  "furn.meeting_table": { en: "Meeting table", "zh-CN": "长会议桌", "zh-TW": "長會議桌", ja: "ミーティング卓", ko: "회의 테이블" },
  "break.minUnit": { en: "m", "zh-CN": "分", "zh-TW": "分", ja: "分", ko: "분" },
  "edit.rotate": { en: "⟳ Rotate", "zh-CN": "⟳ 旋转", "zh-TW": "⟳ 旋轉", ja: "⟳ 回転", ko: "⟳ 회전" },
  "edit.front": { en: "Front", "zh-CN": "前", "zh-TW": "前", ja: "前", ko: "앞" },
  "edit.left": { en: "Left", "zh-CN": "左", "zh-TW": "左", ja: "左", ko: "좌" },
  "edit.back": { en: "Back", "zh-CN": "后", "zh-TW": "後", ja: "後", ko: "뒤" },
  "edit.right": { en: "Right", "zh-CN": "右", "zh-TW": "右", ja: "右", ko: "우" },
  "edit.usePc": { en: "🖥️ Use PC", "zh-CN": "🖥️ 换台式机", "zh-TW": "🖥️ 換桌機", ja: "🖥️ PC に変更", ko: "🖥️ 데스크톱" },
  "edit.useLaptop": { en: "💻 Use laptop", "zh-CN": "💻 换笔记本", "zh-TW": "💻 換筆電", ja: "💻 ノートPC に変更", ko: "💻 노트북" },
  "edit.remove": { en: "🗑 Remove", "zh-CN": "🗑 移除", "zh-TW": "🗑 移除", ja: "🗑 削除", ko: "🗑 삭제" },
  "edit.reset": { en: "↺ Reset", "zh-CN": "↺ 重置", "zh-TW": "↺ 重設", ja: "↺ リセット", ko: "↺ 초기화" },
  "edit.resetConfirm": { en: "Reset this room to its starting layout?", "zh-CN": "要将此房间重置为初始布局吗？", "zh-TW": "要將此房間重設為初始佈局嗎？", ja: "この部屋のレイアウトを初期状態に戻しますか？", ko: "이 방을 기본 배치로 초기화할까요?" },
  "edit.done": { en: "✓ Done", "zh-CN": "✓ 完成", "zh-TW": "✓ 完成", ja: "✓ 完了", ko: "✓ 완료" },

  // Settings header & tabs
  "settings.title": { en: "⚙️ Settings", "zh-CN": "⚙️ 设置", "zh-TW": "⚙️ 設定", ja: "⚙️ 設定", ko: "⚙️ 설정" },
  "settings.tab.look": { en: "🎨 Look", "zh-CN": "🎨 外观", "zh-TW": "🎨 外觀", ja: "🎨 表示", ko: "🎨 화면" },
  "settings.tab.cast": { en: "👭 Characters", "zh-CN": "👭 角色", "zh-TW": "👭 角色", ja: "👭 キャラクター", ko: "👭 캐릭터" },
  "settings.tab.keys": { en: "🔌 AI Connection", "zh-CN": "🔌 AI 连接", "zh-TW": "🔌 AI 連線", ja: "🔌 AI 連携", ko: "🔌 AI 연결" },
  "settings.tab.room": { en: "🛋️ Room", "zh-CN": "🛋️ 房间", "zh-TW": "🛋️ 房間", ja: "🛋️ 部屋", ko: "🛋️ 방" },
  "settings.tab.break": { en: "☕ Break", "zh-CN": "☕ 休息提醒", "zh-TW": "☕ 休息提醒", ja: "☕ 休憩", ko: "☕ 휴식" },
  "settings.tab.about": { en: "ℹ️ About", "zh-CN": "ℹ️ 关于", "zh-TW": "ℹ️ 關於", ja: "ℹ️ 情報", ko: "ℹ️ 정보" },

  // Look tab
  "set.language": { en: "Language", "zh-CN": "语言", "zh-TW": "語言", ja: "言語", ko: "언어" },
  "set.style": { en: "Character style", "zh-CN": "角色画风", "zh-TW": "角色畫風", ja: "キャラの頭身", ko: "캐릭터 스타일" },
  "set.tall": { en: "🧍 Tall", "zh-CN": "🧍 高挑", "zh-TW": "🧍 高挑", ja: "🧍 等身", ko: "🧍 기본" },
  "set.chibi": { en: "🧸 Chibi", "zh-CN": "🧸 Q 版", "zh-TW": "🧸 Q 版", ja: "🧸 ちび", ko: "🧸 치비" },
  "set.time": { en: "Time of day", "zh-CN": "时间", "zh-TW": "時間", ja: "時間帯", ko: "시간대" },
  "set.timeAuto": { en: "🕒 My clock", "zh-CN": "🕒 跟随系统", "zh-TW": "🕒 跟隨系統", ja: "🕒 自動", ko: "🕒 자동" },
  "set.timeDay": { en: "☀️ Day", "zh-CN": "☀️ 白天", "zh-TW": "☀️ 白天", ja: "☀️ 昼", ko: "☀️ 낮" },
  "set.timeNight": { en: "🌙 Night", "zh-CN": "🌙 夜晚", "zh-TW": "🌙 夜晚", ja: "🌙 夜", ko: "🌙 밤" },
  "set.size": { en: "Character size", "zh-CN": "角色大小", "zh-TW": "角色大小", ja: "キャラの大きさ", ko: "캐릭터 크기" },
  "set.uiScale": { en: "UI & text size", "zh-CN": "界面与文字大小", "zh-TW": "介面與文字大小", ja: "UI・文字サイズ", ko: "UI 및 글자 크기" },
  "set.small": { en: "Small", "zh-CN": "小", "zh-TW": "小", ja: "小", ko: "작게" },
  "set.normal": { en: "Normal", "zh-CN": "中", "zh-TW": "中", ja: "中", ko: "보통" },
  "set.big": { en: "Big", "zh-CN": "大", "zh-TW": "大", ja: "大", ko: "크게" },
  "set.view": { en: "View", "zh-CN": "画面适配", "zh-TW": "畫面適配", ja: "表示モード", ko: "화면 보기" },
  "set.viewFill": { en: "Fill screen", "zh-CN": "铺满屏幕", "zh-TW": "鋪滿螢幕", ja: "画面に合わせる", ko: "화면 채우기" },
  "set.viewWhole": { en: "Whole room", "zh-CN": "完整房间", "zh-TW": "完整房間", ja: "部屋全体", ko: "방 전체 보기" },
  "set.viewHelp": { en: "Drag or scroll to look around when zoomed.", "zh-CN": "放大时可拖动或滚轮平移视角。", "zh-TW": "放大時可拖曳或滾輪平移視角。", ja: "ズーム時はドラッグやスクロールで視点を動かせます。", ko: "확대 상태에서는 드래그나 스크롤로 이동할 수 있습니다." },
  "set.nameTags": { en: "Name tags", "zh-CN": "显示名字标签", "zh-TW": "顯示名字標籤", ja: "名前ラベル", ko: "이름표 표시" },
  "set.chatter": { en: "Chatter bubbles", "zh-CN": "日常气泡对话", "zh-TW": "日常氣泡對話", ja: "つぶやき吹き出し", ko: "일상 말풍선" },
  "set.chatterHelp": { en: "Little lines they say while hanging out.", "zh-CN": "角色闲逛时说的小台词。", "zh-TW": "角色閒逛時說的小台詞。", ja: "部屋でくつろいでいる時のちょっとしたセリフ。", ko: "방에서 지낼 때 나누는 짧은 대사들." },
  "set.windowFx": { en: "Window effect", "zh-CN": "视差窗景效果", "zh-TW": "視差窗景效果", ja: "ウィンドウ効果", ko: "창문 시차 효과" },
  "set.windowFxHelp": { en: "The room shifts slightly as you move the mouse or tilt your phone.", "zh-CN": "移动鼠标或倾斜手机时画面轻微偏移。", "zh-TW": "移動滑鼠或傾斜手機時畫面輕微偏移。", ja: "マウス移動や端末の傾きで部屋がわずかに動きます。", ko: "마우스 이동이나 기기 기울기에 따라 방이 살짝 움직입니다." },
  "set.weather": { en: "Weather outside", "zh-CN": "窗外天气", "zh-TW": "窗外天氣", ja: "外の天気", ko: "바깥 날씨" },
  "set.wAuto": { en: "🗓️ By season", "zh-CN": "🗓️ 随季节", "zh-TW": "🗓️ 隨季節", ja: "🗓️ 季節", ko: "🗓️ 계절별" },
  "set.wClear": { en: "☀️ Clear", "zh-CN": "☀️ 晴朗", "zh-TW": "☀️ 晴朗", ja: "☀️ 晴れ", ko: "☀️ 맑음" },
  "set.wRain": { en: "🌧️ Rain", "zh-CN": "🌧️ 下雨", "zh-TW": "🌧️ 下雨", ja: "🌧️ 雨", ko: "🌧️ 비" },
  "set.wSnow": { en: "❄️ Snow", "zh-CN": "❄️ 下雪", "zh-TW": "❄️ 下雪", ja: "❄️ 雪", ko: "❄️ 눈" },
  "set.wPetals": { en: "🌸 Petals", "zh-CN": "🌸 落樱", "zh-TW": "🌸 落櫻", ja: "🌸 桜吹雪", ko: "🌸 벚꽃" },
  "set.sounds": { en: "Sounds", "zh-CN": "音效", "zh-TW": "音效", ja: "効果音", ko: "효과음" },
  "set.soundsHelp": { en: "Soft key clicks while they type, a chime when a task is done, and the record player.", "zh-CN": "打字声、任务完成提示音以及唱片机音效。", "zh-TW": "打字聲、任務完成提示音以及唱片機音效。", ja: "タイピング音、完了チャイム、レコード再生音。", ko: "타이핑 소리, 작업 완료 알림음, 레코드 재생음." },
  "set.volume": { en: "Volume", "zh-CN": "音量", "zh-TW": "音量", ja: "音量", ko: "음량" },
  "set.music": { en: "Record player music", "zh-CN": "唱片机音乐", "zh-TW": "唱片機音樂", ja: "レコード音楽", ko: "레코드 음악" },
  "set.musicHelp": { en: "A little music-box tune when someone puts a record on (needs Sounds).", "zh-CN": "角色放唱片时播放八音盒旋律（需开启音效）。", "zh-TW": "角色放唱片時播放音樂盒旋律（需開啟音效）。", ja: "レコードをかけるとオルゴールが流れます（効果音が必要）。", ko: "레코드를 틀면 오르골 멜로디가 재생됩니다 (효과음 필요)." },
  "set.notify": { en: "Tell me when a task is done", "zh-CN": "任务完成标签提示", "zh-TW": "任務完成分頁提示", ja: "完了時にタブへ通知", ko: "작업 완료 시 탭 알림" },
  "set.notifyHelp": { en: "Shows ✓ in the browser tab title while you're in another tab.", "zh-CN": "切换到其他标签页时在标题栏显示 ✓。", "zh-TW": "切換到其他分頁時在標題列顯示 ✓。", ja: "別タブを見ている時にタブ名へ ✓ を表示します。", ko: "다른 탭을 볼 때 브라우저 탭 제목에 ✓를 표시합니다." },
  "set.battery": { en: "Battery saver", "zh-CN": "省电模式", "zh-TW": "省電模式", ja: "省電力モード", ko: "배터리 절약" },
  "set.batteryHelp": { en: "30 frames a second and plain resolution. Good for phones and laptops.", "zh-CN": "30 FPS 与标准分辨率，适合手机与笔记本。", "zh-TW": "30 FPS 與標準解析度，適合手機與筆電。", ja: "30 FPS・標準解像度で動作します（スマホ・ノートPC向け）。", ko: "30 FPS와 기본 해상도로 실행합니다 (모바일/노트북 추천)." },
  "set.reduceMotion": { en: "Reduce motion", "zh-CN": "减弱动效", "zh-TW": "減弱動態效果", ja: "モーションを減らす", ko: "모션 줄이기" },
  "set.reduceMotionHelp": { en: "No breathing, cross-fades, window effect, and less weather.", "zh-CN": "关闭呼吸动画、过渡渐变、窗景视差并减少天气粒子。", "zh-TW": "關閉呼吸動畫、過渡漸變、窗景視差並減少天氣粒子。", ja: "呼吸・フェード・ウィンドウ効果を抑え、天気演出を軽くします。", ko: "호흡, 페이드, 창문 효과를 끄고 날씨 효과를 줄입니다." },
  "set.clock": { en: "Show clock", "zh-CN": "显示时钟", "zh-TW": "顯示時鐘", ja: "時計を表示", ko: "시계 표시" },
  "set.fps": { en: "Show FPS", "zh-CN": "显示 FPS", "zh-TW": "顯示 FPS", ja: "FPS を表示", ko: "FPS 표시" },
  "break.enable": { en: "Break timer (rest reminder)", "zh-CN": "定时休息提醒（Break Timer）", "zh-TW": "定時休息提醒（Break Timer）", ja: "休憩タイマー（リマインダー）", ko: "휴식 타이머 (휴식 알림)" },
  "break.enableHelp": { en: "Reminds you to stretch and rest your eyes on a schedule.", "zh-CN": "按设定间隔提醒你起身伸懒腰、放松眼睛。", "zh-TW": "按設定間隔提醒你起身伸懶腰、放鬆眼睛。", ja: "設定した間隔でストレッチや目の休憩をお知らせします。", ko: "설정한 간격마다 스트레칭과 눈 휴식을 알려줍니다." },
  "break.interval": { en: "Work interval", "zh-CN": "工作间隔", "zh-TW": "工作間隔", ja: "作業間隔", ko: "작업 간격" },
  "break.duration": { en: "Break length", "zh-CN": "休息时长", "zh-TW": "休息時長", ja: "休憩時間", ko: "휴식 시간" },
  "break.dueTitle": { en: "☕ Time for a short break!", "zh-CN": "☕ 休息时间到啦！", "zh-TW": "☕ 休息時間到啦！", ja: "☕ ひと息つきましょう！", ko: "☕ 잠깐 쉬어갈 시간이에요!" },
  "break.dueSub": { en: "Stand up, stretch your shoulders, drink water, and rest your eyes~", "zh-CN": "站起来伸个懒腰、喝口水、让眼睛休息一下吧~", "zh-TW": "站起來伸個懶腰、喝口水、讓眼睛休息一下吧~", ja: "立ち上がって肩を回し、お水を飲んで目を休めましょう〜", ko: "일어나서 기지개를 켜고 물 한 잔 마시며 눈을 쉬어주세요~" },
  "break.snooze": { en: "Snooze +5m", "zh-CN": "推迟 5 分钟", "zh-TW": "延後 5 分鐘", ja: "+5分スヌーズ", ko: "5분 미루기" },
  "break.skip": { en: "Back to work", "zh-CN": "结束休息", "zh-TW": "結束休息", ja: "作業に戻る", ko: "작업으로 돌아가기" },
  "break.startNow": { en: "Take break now", "zh-CN": "立即休息", "zh-TW": "立即休息", ja: "今すぐ休憩", ko: "지금 쉬기" },
  "break.pause": { en: "Pause", "zh-CN": "暂停", "zh-TW": "暫停", ja: "一時停止", ko: "일시정지" },
  "break.resume": { en: "Resume", "zh-CN": "继续", "zh-TW": "繼續", ja: "再開", ko: "재개" },
  "break.reset": { en: "Reset", "zh-CN": "重置", "zh-TW": "重設", ja: "リセット", ko: "초기화" },
  "break.charLine": { en: "Break time! Stretch & rest your eyes~ ☕", "zh-CN": "休息时间到！起来伸个懒腰吧~ ☕", "zh-TW": "休息時間到！起來伸個懶腰吧~ ☕", ja: "休憩時間だよ！ストレッチして目を休めよう〜 ☕", ko: "휴식 시간이야! 기지개 켜고 눈 좀 쉬어~ ☕" },

  // Cast tab
  "cast.desc": { en: "Choose who lives in the room. Characters without a key still walk around and hang out.", "zh-CN": "选择住在房间里的角色。没有密钥的角色也会自由活动。", "zh-TW": "選擇住在房間裡的角色。沒有金鑰的角色也會自由活動。", ja: "部屋に住むメンバーを選びます。キーがない子も自由に過ごします。", ko: "방에 함께 살 캐릭터를 선택하세요. 키가 없어도 자유롭게 활동합니다." },
  "cast.main4": { en: "Main four", "zh-CN": "主力四人", "zh-TW": "主力四人", ja: "メイン 4 人", ko: "기본 4명" },
  "cast.everyone": { en: "Everyone", "zh-CN": "全员入住", "zh-TW": "全員入住", ja: "全員", ko: "모두 선택" },
  "cast.keyAdded": { en: "✅ Connected", "zh-CN": "✅ 已连接", "zh-TW": "✅ 已設定", ja: "✅ 連携済み", ko: "✅ 연결됨" },
  "cast.noKey": { en: "no key", "zh-CN": "未配置", "zh-TW": "未設定", ja: "未設定", ko: "키 없음" },
  "cast.face2": { en: "GPT's second face", "zh-CN": "GPT 的第二表情", "zh-TW": "GPT 的第二表情", ja: "GPT の別表情", ko: "GPT의 두 번째 표정" },
  "cast.off": { en: "Off", "zh-CN": "关闭", "zh-TW": "關閉", ja: "オフ", ko: "끄기" },
  "cast.sometimes": { en: "Sometimes", "zh-CN": "偶尔", "zh-TW": "偶爾", ja: "ときどき", ko: "가끔" },
  "cast.always": { en: "Always", "zh-CN": "总是", "zh-TW": "總是", ja: "常に", ko: "항상" },
  "cast.voice": { en: "Character voice in answers", "zh-CN": "回复角色语气", "zh-TW": "回覆角色語氣", ja: "回答のキャラ口調", ko: "답변 캐릭터 말투" },
  "cast.plain": { en: "Plain", "zh-CN": "普通", "zh-TW": "普通", ja: "標準", ko: "일반" },
  "cast.light": { en: "Light", "zh-CN": "轻度", "zh-TW": "輕度", ja: "軽め", ko: "가볍게" },
  "cast.strong": { en: "Strong", "zh-CN": "浓郁", "zh-TW": "濃郁", ja: "強め", ko: "강하게" },
  "cast.activity": { en: "Activity", "zh-CN": "活跃度", "zh-TW": "活躍度", ja: "活動頻度", ko: "활동성" },
  "cast.calm": { en: "Calm", "zh-CN": "安静", "zh-TW": "安靜", ja: "静か", ko: "차분함" },
  "cast.lively": { en: "Lively", "zh-CN": "活泼", "zh-TW": "活潑", ja: "にぎやか", ko: "활발함" },
  "cast.speed": { en: "Walking speed", "zh-CN": "行走速度", "zh-TW": "行走速度", ja: "歩く速さ", ko: "걷기 속도" },
  "cast.slow": { en: "Slow", "zh-CN": "慢", "zh-TW": "慢", ja: "遅い", ko: "느림" },
  "cast.fast": { en: "Fast", "zh-CN": "快", "zh-TW": "快", ja: "速い", ko: "빠름" },
  "cast.pet": { en: "Room pet", "zh-CN": "房间宠物", "zh-TW": "房間寵物", ja: "部屋のペット", ko: "방 반려동물" },
  "cast.petType": { en: "Pet kind", "zh-CN": "宠物种类", "zh-TW": "寵物種類", ja: "ペットの種類", ko: "반려동물 종류" },
  "pet.cat": { en: "🐱 Cat", "zh-CN": "🐱 小猫", "zh-TW": "🐱 小貓", ja: "🐱 猫", ko: "🐱 고양이" },
  "pet.shiba": { en: "🐶 Shiba", "zh-CN": "🐶 柴犬", "zh-TW": "🐶 柴犬", ja: "🐶 柴犬", ko: "🐶 시바견" },
  "pet.bunny": { en: "🐰 Bunny", "zh-CN": "🐰 兔兔", "zh-TW": "🐰 兔兔", ja: "🐰 うさぎ", ko: "🐰 토끼" },
  "pet.fox": { en: "🦊 Fox", "zh-CN": "🦊 狐狸", "zh-TW": "🦊 狐狸", ja: "🦊 キツネ", ko: "🦊 여우" },
  "pet.penguin": { en: "🐧 Penguin", "zh-CN": "🐧 企鹅", "zh-TW": "🐧 企鵝", ja: "🐧 ペンギン", ko: "🐧 펭귄" },
  "cast.catName": { en: "Pet's name", "zh-CN": "宠物名字", "zh-TW": "寵物名字", ja: "ペットの名前", ko: "반려동물 이름" },
  "cast.nameLang": { en: "Character name language", "zh-CN": "角色名字语言", "zh-TW": "角色名字語言", ja: "キャラ名の言語", ko: "캐릭터 이름 언어" },
  "cast.followUi": { en: "Follow UI language", "zh-CN": "跟随界面语言", "zh-TW": "跟隨介面語言", ja: "UI 言語に合わせる", ko: "UI 언어 따르기" },

  // Keys tab
  "keys.localTitle": { en: "🔌 IDE, Hook & MCP Bridge", "zh-CN": "🔌 IDE、Hook 与 MCP 桥接", "zh-TW": "🔌 IDE、Hook 與 MCP 橋接", ja: "🔌 IDE・Hook・MCP ブリッジ", ko: "🔌 IDE · Hook · MCP 브리지" },
  "keys.connected": { en: "Connected", "zh-CN": "已连接", "zh-TW": "已連線", ja: "接続済み", ko: "연결됨" },
  "keys.offline": { en: "Offline", "zh-CN": "离线", "zh-TW": "離線", ja: "オフライン", ko: "오프라인" },
  "keys.linkClis": { en: "⚡ Link local CLIs", "zh-CN": "⚡ 一键连接本地 CLI", "zh-TW": "⚡ 一鍵連結本機 CLI", ja: "⚡ ローカル CLI を連携", ko: "⚡ 로컬 CLI 연결" },
  "keys.service": { en: "Service", "zh-CN": "服务商", "zh-TW": "服務商", ja: "サービス", ko: "서비스" },
  "keys.address": { en: "Address", "zh-CN": "接口地址", "zh-TW": "介面位址", ja: "アドレス", ko: "주소" },
  "keys.model": { en: "Model", "zh-CN": "模型", "zh-TW": "模型", ja: "モデル", ko: "모델" },
  "keys.apiKey": { en: "API key", "zh-CN": "API 密钥", "zh-TW": "API 金鑰", ja: "API キー", ko: "API 키" },
  "keys.loadModels": { en: "Load models", "zh-CN": "加载模型列表", "zh-TW": "載入模型清單", ja: "モデル読込", ko: "모델 불러오기" },
  "keys.removeKey": { en: "Remove key", "zh-CN": "移除密钥", "zh-TW": "移除金鑰", ja: "キーを削除", ko: "키 삭제" },
  "keys.saveTest": { en: "Save & test", "zh-CN": "保存并测试", "zh-TW": "儲存並測試", ja: "保存してテスト", ko: "저장 및 테스트" },
  "keys.save": { en: "Save", "zh-CN": "保存", "zh-TW": "儲存", ja: "保存", ko: "저장" },
  "keys.orSummary": { en: "One key for everyone (OpenRouter)", "zh-CN": "全员共用密钥（OpenRouter）", "zh-TW": "全員共用金鑰（OpenRouter）", ja: "全員共通キー（OpenRouter）", ko: "모두 함께 쓰는 키 (OpenRouter)" },
  "keys.noteHead": { en: "Your keys stay in this browser. ", "zh-CN": "你的密钥仅保留在当前浏览器中。", "zh-TW": "你的金鑰僅保留在目前瀏覽器中。", ja: "キーはこのブラウザ内のみに保存されます。", ko: "API 키는 현재 브라우저에만 저장됩니다." },
  "keys.noteBody": {
    en: "They are saved only on this device and sent only to the AI service you pick.",
    "zh-CN": "仅保存在本机，且只会发送到你所选的 AI 服务。",
    "zh-TW": "僅儲存在本機，且只會傳送到你所選的 AI 服務。",
    ja: "この端末にのみ保存され、選択した AI サービス以外には送信されません。",
    ko: "이 기기에만 저장되며 선택한 AI 서비스로만 전송됩니다.",
  },
  "keys.proxyOn": {
    en: "✓ Local helper is on, so every service works from here.",
    "zh-CN": "✓ 本地转发助手已启用，所有服务均可正常连接。",
    "zh-TW": "✓ 本機轉發助手已啟用，所有服務皆可正常連線。",
    ja: "✓ ローカルヘルパーが有効なため、すべてのサービスが利用できます。",
    ko: "✓ 로컬 헬퍼가 켜져 있어 모든 서비스를 바로 사용할 수 있습니다.",
  },
  "keys.proxyOff": {
    en: "Some services block direct browser calls. Run locally with npm run dev or use one OpenRouter key below.",
    "zh-CN": "部分服务会拦截网页直接请求。请使用 npm run dev 在本地运行，或在下方配置一个 OpenRouter 密钥。",
    "zh-TW": "部分服務會阻擋網頁直接請求。請使用 npm run dev 在本機執行，或在下方設定一個 OpenRouter 金鑰。",
    ja: "ブラウザからの直接通信を拒否するサービスがあります。npm run dev でローカル実行するか、下の OpenRouter キーをご利用ください。",
    ko: "일부 서비스는 브라우저 직접 요청을 차단합니다. npm run dev로 로컬 실행하거나 아래 OpenRouter 키를 사용하세요.",
  },
  "keys.useProxy": { en: "Send requests through the local helper", "zh-CN": "通过本地助手转发请求", "zh-TW": "透過本機助手轉發請求", ja: "ローカルヘルパー経由で送信", ko: "로컬 헬퍼를 통해 요청 전송" },
  "keys.mcpDesc": {
    en: "Recommended: install a 0-token Status Hook so your coding agent drives character working animations automatically. You can also link local CLIs (no API key) or connect via MCP.",
    "zh-CN": "推荐：一键安装 0 Token 状态 Hook，让你的编程 Agent 自动驱动角色工作动画；也可绑定免 API Key 的本地 CLI 或通过 MCP 连接。",
    "zh-TW": "推薦：一鍵安裝 0 Token 狀態 Hook，讓你的程式代理自動驅動角色工作動畫；也可綁定免 API Key 的本機 CLI 或透過 MCP 連接。",
    ja: "おすすめ：0 トークンのステータス Hook をワンクリック導入すると、エージェントの稼働に合わせてキャラが自動で作動します。ローカル CLI や MCP 連携にも対応。",
    ko: "추천: 0토큰 상태 훅을 원클릭으로 설치하면 코딩 에이전트 작업에 맞춰 캐릭터 애니메이션이 자동 연동됩니다. 로컬 CLI나 MCP 연결도 지원합니다.",
  },
  "keys.hooksTitle": {
    en: "🪝 0-Token Status Hooks (detected: {list}):",
    "zh-CN": "🪝 0 Token 自动状态 Hook（已检测：{list}）：",
    "zh-TW": "🪝 0 Token 自動狀態 Hook（已偵測：{list}）：",
    ja: "🪝 0 トークン自動ステータス Hook（検出済み：{list}）：",
    ko: "🪝 0토큰 자동 상태 훅 (감지됨: {list}):",
  },
  "keys.installAllHooks": { en: "⚡ Connect all detected hooks", "zh-CN": "⚡ 一键连接全部已检测 Hook", "zh-TW": "⚡ 一鍵連接全部已偵測 Hook", ja: "⚡ 検出済み Hook を一括接続", ko: "⚡ 감지된 모든 훅 일괄 연결" },
  "keys.installAgyHook": { en: "+ Install Antigravity Hook", "zh-CN": "+ 一键安装 Antigravity Hook", "zh-TW": "+ 一鍵安裝 Antigravity Hook", ja: "+ Antigravity Hook を追加", ko: "+ Antigravity 훅 설치" },
  "keys.installClaudeHook": { en: "+ Install Claude Code Hook", "zh-CN": "+ 一键安装 Claude Code Hook", "zh-TW": "+ 一鍵安裝 Claude Code Hook", ja: "+ Claude Code Hook を追加", ko: "+ Claude Code 훅 설치" },
  "keys.installCodexHook": { en: "+ Install Codex Hook", "zh-CN": "+ 一键安装 Codex Hook", "zh-TW": "+ 一鍵安裝 Codex Hook", ja: "+ Codex Hook を追加", ko: "+ Codex 훅 설치" },
  "keys.hookOn": { en: "✓ {name} Hook active (click to remove)", "zh-CN": "✓ {name} Hook 已启用（点击移除）", "zh-TW": "✓ {name} Hook 已啟用（點擊移除）", ja: "✓ {name} Hook 有効（クリックで解除）", ko: "✓ {name} 훅 활성화됨 (클릭해 제거)" },
  "keys.hookUpdate": { en: "⬆ Update {name} Hook", "zh-CN": "⬆ 更新 {name} Hook", "zh-TW": "⬆ 更新 {name} Hook", ja: "⬆ {name} Hook を更新", ko: "⬆ {name} 훅 업데이트" },
  "keys.codexTrust": { en: "In Codex, run /hooks once and trust the new hooks", "zh-CN": "请在 Codex 中运行一次 /hooks 并信任新的 Hook", "zh-TW": "請在 Codex 執行一次 /hooks 並信任新的 Hook", ja: "Codex で一度 /hooks を実行し、新しい Hook を信頼してください", ko: "Codex에서 /hooks를 한 번 실행해 새 훅을 신뢰해 주세요" },
  "keys.detected": { en: "Detected local CLIs: {list}", "zh-CN": "已检测到本地 CLI：{list}", "zh-TW": "已偵測到本機 CLI：{list}", ja: "検出されたローカル CLI: {list}", ko: "감지된 로컬 CLI: {list}" },
  "keys.copyMcp": { en: "Copy mcp_config.json", "zh-CN": "复制 mcp_config.json", "zh-TW": "複製 mcp_config.json", ja: "mcp_config.json をコピー", ko: "mcp_config.json 복사" },
  "keys.installMcp": { en: "⚡ 1-click Add MCP", "zh-CN": "⚡ 一键添加 MCP", "zh-TW": "⚡ 一鍵加入 MCP", ja: "⚡ ワンクリックで MCP 追加", ko: "⚡ 원클릭 MCP 추가" },
  "keys.removeMcp": { en: "✓ MCP added (click to remove)", "zh-CN": "✓ MCP 已添加（点击移除）", "zh-TW": "✓ MCP 已加入（點擊移除）", ja: "✓ MCP 追加済み（クリックで解除）", ko: "✓ MCP 추가됨 (클릭해 제거)" },
  "keys.orDesc": {
    en: "Characters without their own key use this one, each with her own family's model.",
    "zh-CN": "未单独配置密钥的角色将使用此密钥，并自动匹配各自对应的模型。",
    "zh-TW": "未單獨設定金鑰的角色將使用此金鑰，並自動對應各自的模型。",
    ja: "個別キーがないキャラクターはこのキーを使い、それぞれのモデルで応答します。",
    ko: "개별 키가 없는 캐릭터는 이 키를 사용해 각자의 모델로 응답합니다.",
  },
  "keys.orToggle": { en: "Use it for characters without a key", "zh-CN": "对未配置密钥的角色启用", "zh-TW": "對未設定金鑰的角色啟用", ja: "キー未設定のキャラに使用する", ko: "키가 없는 캐릭터에 사용" },
  "keys.whereKey": { en: "Where do I get a key?", "zh-CN": "在哪里获取密钥？", "zh-TW": "在哪裡取得金鑰？", ja: "キーの取得先", ko: "키 발급 방법" },
  "keys.suggested": { en: "Not set", "zh-CN": "未配置", "zh-TW": "未設定", ja: "未設定", ko: "미설정" },
  "keys.demoHead": {
    en: "🔒 Demo mode — API keys disabled",
    "zh-CN": "🔒 演示模式 — 已禁用 API 密钥",
    "zh-TW": "🔒 示範模式 — 已停用 API 金鑰",
    ja: "🔒 デモモード — API キーは無効です",
    ko: "🔒 데모 모드 — API 키 비활성화됨",
  },
  "keys.demoBody": {
    en: "This hosted preview uses simulated replies only. API keys, OpenRouter, and IDE/MCP hooks are disabled here so you never enter secrets on a public demo. Run locally with npm run dev to use your own keys or coding agents.",
    "zh-CN": "当前在线预览仅提供模拟回复。为防止在公开网页输入密钥，API 密钥、OpenRouter 与 IDE/MCP 桥接已在此禁用。请在本地运行 npm run dev 以使用自己的密钥或编程智能体。",
    "zh-TW": "目前線上預覽僅提供模擬回覆。為避免在公開網頁輸入金鑰，API 金鑰、OpenRouter 與 IDE/MCP 橋接已在此停用。請在本機執行 npm run dev 以使用自己的金鑰或程式代理。",
    ja: "このオンラインプレビューはシミュレーション応答のみです。公開デモで秘密鍵を入力しないよう、API キー・OpenRouter・IDE/MCP 連携は無効化されています。ご自身のキーやエージェントを使うにはローカルで npm run dev を実行してください。",
    ko: "이 호스팅 미리보기는 가상 응답만 제공합니다. 공개 데모에 키를 입력하지 않도록 API 키, OpenRouter, IDE/MCP 연동이 비활성화되어 있습니다. 본인 키나 코딩 에이전트를 쓰려면 로컬에서 npm run dev로 실행하세요.",
  },
  "demo.badge": { en: "DEMO", "zh-CN": "演示", "zh-TW": "示範", ja: "デモ", ko: "데모" },

  // Room tab
  "room.style": { en: "Room style", "zh-CN": "房间风格", "zh-TW": "房間風格", ja: "部屋のスタイル", ko: "방 스타일" },
  "room.name.wood": { en: "Old wooden house", "zh-CN": "日式木屋", "zh-TW": "日式木屋", ja: "古民家・木造部屋", ko: "전통 목조 방" },
  "room.name.loft": { en: "Modern loft", "zh-CN": "现代阁楼", "zh-TW": "現代閣樓", ja: "モダンロフト", ko: "모던 로프트" },
  "room.name.apartment": { en: "Cozy apartment", "zh-CN": "温馨公寓", "zh-TW": "溫馨公寓", ja: "居心地よいアパート", ko: "아늑한 아파트" },
  "room.name.study": { en: "Magic study", "zh-CN": "魔法书房", "zh-TW": "魔法書房", ja: "魔法の書斎", ko: "마법 서재" },
  "room.bgAspect": { en: "Background resolution / aspect", "zh-CN": "背景比例 / 分辨率", "zh-TW": "背景比例 / 解析度", ja: "背景比率・解像度", ko: "배경 비율 / 해상도" },
  "room.bgAspectHelp": {
    en: "Match common PC monitors (16:9 1080p/1440p/4K, 16:10, 21:9 ultrawide) with no dark side bars.",
    "zh-CN": "适配常见电脑显示器（16:9、16:10、21:9 带鱼屏），消除两侧黑边。",
    "zh-TW": "適配常見電腦螢幕（16:9、16:10、21:9 超寬螢幕），消除兩側黑邊。",
    ja: "一般的な PC モニター（16:9 / 16:10 / 21:9 ウルトラワイド）に合わせて左右の黒帯をなくします。",
    ko: "일반 PC 모니터(16:9, 16:10, 21:9 울트라와이드)에 맞춰 좌우 검은 여백을 없앱니다.",
  },
  "room.edit": { en: "🛋️ Edit furniture", "zh-CN": "🛋️ 编辑家具", "zh-TW": "🛋️ 編輯家具", ja: "🛋️ 家具を編集", ko: "🛋️ 가구 편집" },
  "room.reset": { en: "↺ Reset layout", "zh-CN": "↺ 重置布局", "zh-TW": "↺ 重設佈局", ja: "↺ レイアウト初期化", ko: "↺ 배치 초기화" },
  "room.help": { en: "In edit mode you can move, rotate (quarter turns), add and remove furniture. Desks rotate as a set, and the character sits facing her screen. Each room remembers its own layout.", "zh-CN": "在编辑模式中可移动、四方向旋转、增删家具。书桌会整套旋转，角色会自动面向屏幕就座。每个房间独立记忆布局。", "zh-TW": "在編輯模式中可移動、四方向旋轉、增刪家具。書桌會整套旋轉，角色會自動面向螢幕就座。每個房間獨立記憶佈局。", ja: "編集モードでは家具の移動・90度回転・追加・削除ができます。デスクは一式で回転し、各部屋のレイアウトは個別に保存されます。", ko: "편집 모드에서 가구를 이동, 90도 회전, 추가, 삭제할 수 있습니다. 책상은 세트로 회전하며 각 방의 배치가 개별 저장됩니다." },

  // About tab
  "about.p1": {
    en: "AI-chan Room is a free, unofficial non-commercial fan project. It is not made by or connected with OpenAI, Anthropic, Google, DeepSeek, or any other AI company.",
    "zh-CN": "AI-chan Room 是一款免费、非官方、非商业的粉丝同人作品，不可作商业用途，与 OpenAI、Anthropic、Google、DeepSeek 或任何其他 AI 公司无关。",
    "zh-TW": "AI-chan Room 是一款免費、非官方、非商業的粉絲同人作品，不可作商業用途，與 OpenAI、Anthropic、Google、DeepSeek 或任何其他 AI 公司無關。",
    ja: "AI-chan Room は無料・非公式・非商用のファン作品です（商用利用不可）。OpenAI、Anthropic、Google、DeepSeek などの AI 企業とは一切関係ありません。",
    ko: "AI-chan Room은 무료 비공식 비상업 팬 프로젝트입니다(상업적 이용 불가). OpenAI, Anthropic, Google, DeepSeek 등 AI 기업과 무관합니다.",
  },
  "about.p2": {
    en: "Licensed under CC BY-NC-SA 4.0 (Non-Commercial, Attribution required: credit the AIChanRoom contributors, ZipZipPipe, lmy414, and original creators in CREDITS.md).",
    "zh-CN": "本项目代码与美术素材均采用 CC BY-NC-SA 4.0 协议（禁止商业用途，须署名本仓库贡献者、ZipZipPipe、lmy414 及 CREDITS.md 中原作者）。",
    "zh-TW": "本專案程式碼與美術素材均採用 CC BY-NC-SA 4.0 授權（禁止商業用途，須署名本倉庫貢獻者、ZipZipPipe、lmy414 及 CREDITS.md 中原作者）。",
    ja: "本プロジェクトのコードとアートは CC BY-NC-SA 4.0 ライセンスです（商用利用不可・本リポジトリ貢献者、ZipZipPipe、lmy414 ほか CREDITS.md の原作者クレジット必須）。",
    ko: "본 프로젝트의 코드와 아트는 모두 CC BY-NC-SA 4.0 라이선스입니다 (상업적 이용 금지, 저장소 기여자·ZipZipPipe·lmy414 및 CREDITS.md 원작자 표기 필수).",
  },
  "about.local": {
    en: "Everything you set here (keys, chats, room layouts) is saved in this browser only.",
    "zh-CN": "你在此处的所有设置（密钥、聊天记录、房间布局）仅保存在当前浏览器本地。",
    "zh-TW": "你在此處的所有設定（金鑰、聊天紀錄、房間佈局）僅儲存在目前瀏覽器本機。",
    ja: "キー・チャット履歴・部屋のレイアウトなどはすべてこのブラウザ内にのみ保存されます。",
    ko: "키, 채팅 기록, 방 배치 등 모든 설정은 현재 브라우저에만 저장됩니다.",
  },
  "about.export": { en: "⬇️ Export settings & rooms", "zh-CN": "⬇️ 导出设置与房间", "zh-TW": "⬇️ 匯出設定與房間", ja: "⬇️ 設定と部屋を書き出す", ko: "⬇️ 설정 및 방 내보내기" },
  "about.import": { en: "⬆️ Import settings & rooms", "zh-CN": "⬆️ 导入设置与房间", "zh-TW": "⬆️ 匯入設定與房間", ja: "⬆️ 設定と部屋を読み込む", ko: "⬆️ 설정 및 방 가져오기" },
  "about.delete": { en: "Delete all my data", "zh-CN": "删除全部本地数据", "zh-TW": "刪除全部本機資料", ja: "すべてのデータを削除", ko: "모든 데이터 삭제" },

  // Radio & Music bar
  "radio.title": { en: "📻 Room Radio & Music", "zh-CN": "📻 房间电台与音乐", "zh-TW": "📻 房間電台與音樂", ja: "📻 ルームラジオ＆音楽", ko: "📻 룸 라디오 및 음악" },
  "radio.play": { en: "▶ Play", "zh-CN": "▶ 播放", "zh-TW": "▶ 播放", ja: "▶ 再生", ko: "▶ 재생" },
  "radio.pause": { en: "⏸ Pause", "zh-CN": "⏸ 暂停", "zh-TW": "⏸ 暫停", ja: "⏸ 一時停止", ko: "⏸ 일시정지" },
  "radio.resume": { en: "▶ Resume", "zh-CN": "▶ 继续", "zh-TW": "▶ 繼續", ja: "▶ 再開", ko: "▶ 계속" },
  "radio.stop": { en: "Stop", "zh-CN": "停止", "zh-TW": "停止", ja: "停止", ko: "정지" },
  "radio.prev": { en: "Previous", "zh-CN": "上一首", "zh-TW": "上一首", ja: "前へ", ko: "이전" },
  "radio.next": { en: "Next", "zh-CN": "下一首", "zh-TW": "下一首", ja: "次へ", ko: "다음" },
  "radio.hideVideo": { en: "Hide video", "zh-CN": "隐藏视频", "zh-TW": "隱藏影片", ja: "動画を隠す", ko: "영상 숨기기" },
  "radio.showVideo": { en: "Show video", "zh-CN": "显示视频", "zh-TW": "顯示影片", ja: "動画を表示", ko: "영상 보이기" },
  "radio.addSummary": {
    en: "＋ Add YouTube / YouTube Music playlist or stream",
    "zh-CN": "＋ 添加 YouTube / YouTube Music 歌单或电台流",
    "zh-TW": "＋ 新增 YouTube / YouTube Music 播放清單或串流",
    ja: "＋ YouTube / YouTube Music プレイリストやストリームを追加",
    ko: "＋ YouTube / YouTube Music 재생목록 또는 스트림 추가",
  },
  "set.gpu": { en: "Show PC monitor (GPU, CPU, RAM)", "zh-CN": "显示电脑监控（GPU、CPU、内存）", "zh-TW": "顯示電腦監控（GPU、CPU、記憶體）", ja: "PC モニターを表示（GPU・CPU・メモリ）", ko: "PC 모니터 표시 (GPU, CPU, 메모리)" },
  "set.gpuHelp": {
    en: "GPU usage, VRAM, temperature and the jobs running on it, plus CPU and RAM. Live numbers need the game running on your PC (npm run dev); otherwise only the GPU name is shown.",
    "zh-CN": "显示 GPU 使用率、显存、温度和正在运行的任务，以及 CPU 和内存。实时数据需在你的电脑上运行游戏（npm run dev），否则只显示显卡名称。",
    "zh-TW": "顯示 GPU 使用率、VRAM、溫度與正在執行的工作，以及 CPU 與記憶體。即時數據需在你的電腦上執行遊戲（npm run dev），否則只顯示顯示卡名稱。",
    ja: "GPU 使用率・VRAM・温度と実行中のジョブ、CPU とメモリを表示します。リアルタイム値は PC でゲームを実行（npm run dev）した場合のみ。それ以外は GPU 名だけ表示されます。",
    ko: "GPU 사용률, VRAM, 온도와 실행 중인 작업, CPU와 메모리를 보여줍니다. 실시간 수치는 PC에서 게임을 실행(npm run dev)할 때만 표시되고, 그 외에는 GPU 이름만 표시됩니다.",
  },
  "gpu.pc": { en: "This PC", "zh-CN": "这台电脑", "zh-TW": "這台電腦", ja: "この PC", ko: "이 PC" },
  "gpu.wsl": { en: "(inside WSL)", "zh-CN": "（WSL 内）", "zh-TW": "（WSL 內）", ja: "（WSL 内）", ko: "(WSL 내부)" },
  "gpu.cpu": { en: "CPU", "zh-CN": "CPU", "zh-TW": "CPU", ja: "CPU", ko: "CPU" },
  "gpu.ram": { en: "RAM", "zh-CN": "内存", "zh-TW": "記憶體", ja: "メモリ", ko: "메모리" },
  "gpu.threads": { en: "{n} threads", "zh-CN": "{n} 线程", "zh-TW": "{n} 執行緒", ja: "{n} スレッド", ko: "{n} 스레드" },
  "gpu.cores": { en: "{n} GPU cores", "zh-CN": "{n} 个 GPU 核心", "zh-TW": "{n} 個 GPU 核心", ja: "GPU {n} コア", ko: "GPU 코어 {n}개" },
  "gpu.fp32": { en: "{n} TFLOPS FP32", "zh-CN": "{n} TFLOPS FP32", "zh-TW": "{n} TFLOPS FP32", ja: "{n} TFLOPS FP32", ko: "{n} TFLOPS FP32" },
  "gpu.powerHelp": { en: "Peak FP32 speed from the maker's specs (cores × clock)", "zh-CN": "厂商规格的 FP32 峰值算力（核心数 × 频率）", "zh-TW": "廠商規格的 FP32 峰值算力（核心數 × 頻率）", ja: "メーカー仕様の FP32 ピーク性能（コア数 × クロック）", ko: "제조사 사양의 FP32 최대 성능 (코어 수 × 클럭)" },
  "gpu.unified": { en: "GPU mem", "zh-CN": "GPU 内存", "zh-TW": "GPU 記憶體", ja: "GPU メモリ", ko: "GPU 메모리" },
  "gpu.title": { en: "GPU monitor", "zh-CN": "GPU 监控", "zh-TW": "GPU 監控", ja: "GPU モニター", ko: "GPU 모니터" },
  "gpu.live": { en: "LIVE", "zh-CN": "实时", "zh-TW": "即時", ja: "ライブ", ko: "실시간" },
  "gpu.usage": { en: "GPU", "zh-CN": "GPU", "zh-TW": "GPU", ja: "GPU", ko: "GPU" },
  "gpu.vram": { en: "VRAM", "zh-CN": "显存", "zh-TW": "VRAM", ja: "VRAM", ko: "VRAM" },
  "gpu.temp": { en: "Temp", "zh-CN": "温度", "zh-TW": "溫度", ja: "温度", ko: "온도" },
  "gpu.power": { en: "Power", "zh-CN": "功耗", "zh-TW": "功耗", ja: "電力", ko: "전력" },
  "gpu.clock": { en: "Clock", "zh-CN": "频率", "zh-TW": "時脈", ja: "クロック", ko: "클럭" },
  "gpu.fan": { en: "Fan", "zh-CN": "风扇", "zh-TW": "風扇", ja: "ファン", ko: "팬" },
  "gpu.driver": { en: "Driver", "zh-CN": "驱动", "zh-TW": "驅動", ja: "ドライバー", ko: "드라이버" },
  "gpu.now": { en: "Running now", "zh-CN": "正在运行", "zh-TW": "正在執行", ja: "実行中", ko: "실행 중" },
  "gpu.host": { en: "on {host}", "zh-CN": "在 {host}", "zh-TW": "在 {host}", ja: "{host} 上", ko: "{host}에서" },
  "gpu.running": { en: "running {time}", "zh-CN": "已运行 {time}", "zh-TW": "已執行 {time}", ja: "{time} 実行中", ko: "{time} 실행 중" },
  "gpu.epoch": { en: "Epoch {n} / {total}", "zh-CN": "第 {n} / {total} 轮", "zh-TW": "第 {n} / {total} 輪", ja: "エポック {n} / {total}", ko: "에포크 {n} / {total}" },
  "gpu.idle": { en: "No jobs on the GPU right now.", "zh-CN": "GPU 上暂时没有任务。", "zh-TW": "GPU 上目前沒有工作。", ja: "いま GPU で動いているジョブはありません。", ko: "지금 GPU에서 실행 중인 작업이 없습니다." },
  "gpu.browserOnly": {
    en: "Usage, temperature and running jobs show up when the game runs on this PC with npm run dev.",
    "zh-CN": "在这台电脑上用 npm run dev 运行游戏时，会显示使用率、温度和正在运行的任务。",
    "zh-TW": "在這台電腦上用 npm run dev 執行遊戲時，會顯示使用率、溫度與正在執行的工作。",
    ja: "この PC で npm run dev でゲームを起動すると、使用率・温度・実行中のジョブが表示されます。",
    ko: "이 PC에서 npm run dev로 게임을 실행하면 사용률, 온도, 실행 중인 작업이 표시됩니다.",
  },
};

export function t(key: string, vars?: Record<string, string | number>): string {
  let out = DICT[key]?.[currentLang] ?? DICT[key]?.en ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) out = out.replace(`{${k}}`, String(v));
  }
  return out;
}
