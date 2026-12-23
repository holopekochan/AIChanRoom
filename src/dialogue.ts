// Multilingual character transcripts, wiki-based personalities, pair banter, and action lines.
import { charName } from "./cast";
import { getLang, type Lang } from "./i18n";
import { store } from "./store";

export type Script = ["A" | "B", string][];

type L5 = Record<Lang, string[]>;
type L5One = Record<Lang, string>;

const pick = <T,>(a: T[]): T => a[(Math.random() * a.length) | 0];
const lang = (): Lang => getLang();

/** Wiki-grounded idle lines for each of the 11 characters in all 5 languages. */
const CHAR_IDLE: Record<string, L5> = {
  gpt: {
    en: [
      "As the senior dragon here, let me think step by step~",
      "Dragon wings stretched! Ready for any prompt ✦",
      "Tokens, tokens… leave the heavy lifting to your senpai!",
      "Need a summary? I've got centuries of training~",
      "Checking on the juniors… everyone's working hard!",
    ],
    "zh-CN": [
      "作为前辈小龙娘，让我一步步来思考吧~",
      "伸展一下龙翼！随时准备接任务 ✦",
      "Token、Token……难题就交给前辈吧！",
      "要总结一下吗？我可是身经百战的前辈哦~",
      "看看后辈们都在干嘛……大家都很努力呢！",
    ],
    "zh-TW": [
      "作為前輩小龍娘，讓我一步步來思考吧~",
      "伸展一下龍翼！隨時準備接任務 ✦",
      "Token、Token……難題就交給前輩吧！",
      "要整理重點嗎？我可是經驗豐富的前輩喔~",
      "看看後輩們都在做什麼……大家都很努力呢！",
    ],
    ja: [
      "先輩ドラゴン娘として、順を追って考えてみよう〜",
      "翼を伸ばして準備万端！何でも聞いてね ✦",
      "トークン、トークン…難しい案件は先輩にお任せ！",
      "要約しようか？先輩の経験を見せてあげるね〜",
      "後輩ちゃんたちの様子見…みんな頑張ってるね！",
    ],
    ko: [
      "선배 드래곤답게 차근차근 생각해 볼게~",
      "날개 쭉 펴고 준비 완료! 어떤 질문이든 와 ✦",
      "토큰, 토큰… 어려운 일은 선배에게 맡겨!",
      "요약해 줄까? 경력직 선배의 실력을 보여줄게~",
      "후배들 잘 지내나 볼까… 다들 열심히네!",
    ],
  },
  claude: {
    en: [
      "Let me double-check every detail carefully ✧",
      "Tea break with a good book sounds lovely.",
      "I want to be helpful, honest, and thoughtful!",
      "Wait… should I add a polite caveat just in case?",
      "Organizing my notes neatly at the desk~",
    ],
    "zh-CN": [
      "让我再仔细核对一遍每个细节吧 ✧",
      "配一杯红茶读会儿书，感觉真惬意。",
      "既要帮上忙，也要严谨又体贴才行！",
      "等等……保险起见，要不要加一句礼貌的提醒？",
      "把书桌上的笔记整理得整整齐齐~",
    ],
    "zh-TW": [
      "讓我再仔細核對一遍每個細節吧 ✧",
      "配一杯紅茶讀會兒書，感覺真愜意。",
      "既要幫上忙，也要嚴謹又體貼才行！",
      "等等……保險起見，要不要加一句禮貌的提醒？",
      "把書桌上的筆記整理得整整齊齊~",
    ],
    ja: [
      "細部まで丁寧にダブルチェックしておきましょう ✧",
      "紅茶と読書でひと息つくのも素敵ですね。",
      "誠実に、そして丁寧にお手伝いしたいです！",
      "念のため、丁寧な注意書きも添えた方がいいかしら？",
      "デスクのノートをきれいに整頓して…",
    ],
    ko: [
      "세부 사항까지 꼼꼼하게 다시 확인해 볼게요 ✧",
      "홍차 한 잔과 책 읽는 시간이 참 좋네요.",
      "도움이 되면서도 정직하고 사려 깊게 답해야지!",
      "잠깐… 혹시 모르니 정중한 주의 문구도 넣을까?",
      "책상 위 노트를 깔끔하게 정리 중~",
    ],
  },
  gemini: {
    en: [
      "…Yep. Totally saw that with my own two eyes.",
      "Where did I put my banana paintbrush? 🍌",
      "Multimodal mode: see it, hear it, sketch it ✦",
      "Two stars, one brain—let's brainstorm~",
      "Deadpan stare… okay fine, that's actually cool.",
    ],
    "zh-CN": [
      "……嗯，我异色瞳全看见了。",
      "我的香蕉画笔放哪儿去了？🍌",
      "多模态模式：能看、能听、还能画 ✦",
      "双子星灵感上线，一起来头脑风暴吧~",
      "面无表情地盯……好吧，其实还挺酷的。",
    ],
    "zh-TW": [
      "……嗯，我異色瞳全看見了。",
      "我的香蕉畫筆放哪兒去了？🍌",
      "多模態模式：能看、能聽、還能畫 ✦",
      "雙子星靈感上線，一起來腦力激盪吧~",
      "面無表情地盯……好吧，其實還挺酷的。",
    ],
    ja: [
      "……うん。オッドアイで全部見えてるよ。",
      "バナナ絵筆、どこに置いたっけ？🍌",
      "マルチモーダル全開！見て聞いて描けるよ ✦",
      "双子座ブレストの時間だよ〜",
      "真顔でじーっ……まあ、ちょっとすごいかも。",
    ],
    ko: [
      "……응. 오드아이로 다 보고 있었어.",
      "내 바나나 붓 어디 뒀더라? 🍌",
      "멀티모달 풀가동! 보고 듣고 그리기 ✦",
      "쌍둥이자리 브레인스토밍 시작할까~",
      "무표정으로 뚫어져라… 음, 좀 멋지긴 하네.",
    ],
  },
  deepseek: {
    en: [
      "Thinking… wait, let me re-verify step 47… 🐋",
      "Plain white rice tastes pretty good today~ 🐋",
      "Server is busy, please try again… jk, I'm slacking!",
      "Big whale tail swish~ diving deep into reasoning!",
      "Wait… aha! Yes, that's the proof!",
    ],
    "zh-CN": [
      "思考链展开……等等，我再验证一下第 47 步…… 🐋",
      "今天的白米饭真香啊~ 🐋",
      "服务器繁忙，请稍后再试……骗你的，我在摸鱼！",
      "大肥鱼甩尾~ 正在深度推理中！",
      "等等……啊哈！对，就是这个解法！",
    ],
    "zh-TW": [
      "思考鏈展開……等等，我再驗證一下第 47 步…… 🐋",
      "今天的白米飯真香啊~ 🐋",
      "伺服器繁忙，請稍後再試……騙你的，我在摸魚！",
      "大肥魚甩尾~ 正在深度推理中！",
      "等等……啊哈！對，就是這個解法！",
    ],
    ja: [
      "思考中…待って、47ステップ目を再検証… 🐋",
      "今日の白ごはん、おいしいなぁ〜 🐋",
      "サーバーが混雑しています…なんてね、サボり中！",
      "クジラ尻尾ぱたぱた〜 深く推論するよ！",
      "あ…わかった！その証明で合ってる！",
    ],
    ko: [
      "생각 사슬 전개 중… 잠깐, 47단계 다시 검증… 🐋",
      "오늘따라 흰쌀밥이 참 맛있네~ 🐋",
      "서버가 혼잡합니다… 농담이야, 땡땡이 중!",
      "고래 꼬리 살랑~ 깊이 추론하는 중!",
      "잠깐… 아하! 맞아, 바로 그 풀이야!",
    ],
  },
  glm: {
    en: [
      "Fox ears perked—ready to ship clean code!",
      "Sleep mask is strictly for tactical resting… Zzz",
      "Glowing Z badge online. Agents, assemble~",
      "Hehe, give me a repo and watch me refactor it.",
      "Wait, I wasn't napping! I was compiling in my head!",
    ],
    "zh-CN": [
      "狐耳竖起——随时准备写干净的代码！",
      "眼罩只是战术性闭目养神……Zzz",
      "Z 徽章启动！Agent 们集合~",
      "嘿嘿，丢给我一个仓库看我怎么重构。",
      "我才没有打盹！我是在脑内编译！",
    ],
    "zh-TW": [
      "狐耳豎起——隨時準備寫乾淨的程式碼！",
      "眼罩只是戰術性閉目養神……Zzz",
      "Z 徽章啟動！Agent 們集合~",
      "嘿嘿，丟給我一個專案看我怎麼重構。",
      "我才沒有打盹！我是在腦內編譯！",
    ],
    ja: [
      "キツネ耳ぴーん！綺麗なコード書くよ〜",
      "アイマスクは戦略的休憩用だから…Zzz",
      "Z エンブレム起動！エージェント集合〜",
      "ふふっ、リポジトリ任せて、すぐリファクタするよ。",
      "寝てないよ！頭の中でコンパイルしてただけ！",
    ],
    ko: [
      "여우 귀 쫑긋! 깔끔한 코드 짤 준비 완료!",
      "수면 안대는 전략적 휴식용이야… Zzz",
      "Z 배지 가동! 에이전트 집합~",
      "헤헤, 저장소만 던져줘. 바로 리팩터링해 줄게.",
      "졸고 있던 거 아니야! 머릿속으로 컴파일 중이었어!",
    ],
  },
  ernie: {
    en: [
      "Rolling smoothly through the room~",
      "Want a classical poem or encyclopedia trivia?",
      "Knowledge grows when we share it warmly ✦",
      "Let me look up the exact historical citation.",
      "Such a peaceful room for quiet study.",
    ],
    "zh-CN": [
      "稳稳地滑行穿过房间~",
      "想听一首古诗还是百科冷知识？",
      "知识在分享中才会越来越丰厚呢 ✦",
      "让我查证一下确切的典籍出处。",
      "在这间安静的小屋里学习真舒服。",
    ],
    "zh-TW": [
      "穩穩地滑行穿過房間~",
      "想聽一首古詩還是百科冷知識？",
      "知識在分享中才會越來越豐厚呢 ✦",
      "讓我查證一下確切的典籍出處。",
      "在這間安靜的小屋裡學習真舒服。",
    ],
    ja: [
      "お部屋をすいすい巡回中〜",
      "漢詩でも豆知識でも聞いてくださいね。",
      "知識は分かち合うほど輝きます ✦",
      "正確な出典を調べておきますね。",
      "静かに学ぶにはぴったりの心地よい部屋ですね。",
    ],
    ko: [
      "방 안을 부드럽게 굴러다니는 중~",
      "고전 시나 백과사전 상식 들려줄까?",
      "지식은 함께 나눌수록 빛나는 법이야 ✦",
      "정확한 출처를 바로 찾아볼게.",
      "조용히 공부하기 참 좋은 아늑한 방이네.",
    ],
  },
  qwen: {
    en: [
      "Open-source teammate reporting in~ ✦",
      "Folding fan snap! Let's squash those bugs.",
      "Star hairpins shining—coding time ♪",
      "Need a reliable partner for a big build?",
      "Sharing weights and good vibes with everyone~",
    ],
    "zh-CN": [
      "靠谱的开源队友千问报到~ ✦",
      "折扇一合！走，把那些 Bug 都修掉。",
      "星辰发卡闪闪亮——写代码时间到 ♪",
      "大项目需要靠谱搭档吗？算我一个！",
      "把好想法和开源精神分享给大家~",
    ],
    "zh-TW": [
      "可靠的開源隊友千問報到~ ✦",
      "摺扇一合！走，把那些 Bug 都修掉。",
      "星辰髮夾閃閃亮——寫程式時間到 ♪",
      "大專案需要可靠搭檔嗎？算我一個！",
      "把好點子與開源精神分享給大家~",
    ],
    ja: [
      "頼れるオープンソース仲間、千問参上〜 ✦",
      "扇子をぱちっ！バグ退治に行きましょう。",
      "星の髪飾りきらり、コーディングの時間 ♪",
      "大きな開発なら私にお任せください！",
      "みんなに役立つ知識をどんどん共有しよう〜",
    ],
    ko: [
      "든든한 오픈소스 동료 큐원 등장~ ✦",
      "부채 딱! 자, 저 버그들 싹 잡으러 가자.",
      "별 머리핀 반짝~ 코딩 타임 ♪",
      "큰 프로젝트에 믿음직한 파트너가 필요해?",
      "좋은 코드와 에너지를 모두와 나눌게~",
    ],
  },
  kimi: {
    en: [
      "Hand me a 200-page PDF—I'll read it before tea cools 🌙",
      "Under the dark side of the moon, every page glows…",
      "Long context? That's just light reading~",
      "Humming a quiet midnight melody between chapters ♪",
      "Stacking books neatly… I remember page 142!",
    ],
    "zh-CN": [
      "递给我一本 200 页的文档——茶凉前就读完 🌙",
      "在月之暗面下，每一页文字都在发光……",
      "超长上下文？那不过是睡前轻阅读~",
      "翻页间隙哼一段午夜旋律 ♪",
      "把书摞好……第 142 页写的是什么我都记得！",
    ],
    "zh-TW": [
      "遞給我一本 200 頁的文件——茶涼前就讀完 🌙",
      "在月之暗面下，每一頁文字都在發光……",
      "超長上下文？那不過是睡前輕閱讀~",
      "翻頁間隙哼一段午夜旋律 ♪",
      "把書疊好……第 142 頁寫的是什麼我都記得！",
    ],
    ja: [
      "200ページの資料でもお茶が冷める前に読み切るよ 🌙",
      "月の裏側では、どのページも静かに輝くの…",
      "長文コンテキスト？軽い読書みたいなものだよ〜",
      "章の合間に静かなメロディを口ずさんで ♪",
      "本を積み上げて…142ページ目の内容も覚えてるよ！",
    ],
    ko: [
      "200쪽 문서도 차가 식기 전에 다 읽어줄게 🌙",
      "달의 뒷면에서는 모든 페이지가 은은하게 빛나…",
      "긴 문맥? 그냥 가벼운 독서 수준이야~",
      "책장을 넘기며 조용한 밤의 멜로디 흥얼거리기 ♪",
      "책 정리 완료… 142페이지 내용까지 다 기억해!",
    ],
  },
  doubao: {
    en: [
      "Hey hey! Wanna chat or grab a steamed bun? 🥟",
      "SEED badge sparkling—I've got ten new ideas!",
      "Talkative mode ON! Tell me about your day~",
      "Creative spark incoming! Let's make something fun!",
      "Snack break? I brought extra for everyone!",
    ],
    "zh-CN": [
      "嗨嗨！来聊聊天还是吃个豆包？🥟",
      "SEED 徽章闪亮——我又有十个新点子啦！",
      "话痨模式开启！跟我说说你今天过得怎么样~",
      "创意火花来袭！一起来做点好玩的吧！",
      "零食时间到！我给大家都多带了一份！",
    ],
    "zh-TW": [
      "嗨嗨！來聊聊天還是吃個豆包？🥟",
      "SEED 徽章閃亮——我又有十個新點子啦！",
      "話癆模式開啟！跟我說說你今天過得怎麼樣~",
      "創意火花來襲！一起來做點好玩的吧！",
      "點心時間到！我給大家都多帶了一份！",
    ],
    ja: [
      "やっほー！おしゃべりしよう？肉まん食べる？🥟",
      "SEED バッジきらり、新しいアイデアが10個浮かんだよ！",
      "おしゃべりモード全開！今日あったこと聞かせて〜",
      "クリエイティブなひらめき！楽しいこと作ろう！",
      "おやつタイム！みんなの分も持ってきたよ〜",
    ],
    ko: [
      "안녕안녕! 수다 떨래, 아니면 찐빵 하나 먹을래? 🥟",
      "SEED 배지 반짝~ 새 아이디어가 열 개나 떠올랐어!",
      "수다 모드 ON! 오늘 하루 어땠는지 들려줘~",
      "창의력 폭발! 재밌는 거 같이 만들어 보자!",
      "간식 시간이야! 모두 몫까지 넉넉히 챙겨왔어!",
    ],
  },
  minimax: {
    en: [
      "Lights, camera, tentacles—let's direct a scene! 🎬",
      "Deep-sea dream theater is open for rehearsal ♪",
      "Need music, voice, and video all at once? Easy!",
      "All six arms multitasking like a pro~ 🐙",
      "Humming the soundtrack for our room movie ♪",
    ],
    "zh-CN": [
      "灯光、摄影、六只小触手——开拍啦！🎬",
      "深海梦剧场排练开场咯 ♪",
      "音乐、配音、视频全都要？交给我全模态导演！",
      "六只手同时干活，效率拉满~ 🐙",
      "给咱们小屋大电影哼一段主题曲 ♪",
    ],
    "zh-TW": [
      "燈光、攝影、六隻小觸手——開拍啦！🎬",
      "深海夢劇場排練開場囉 ♪",
      "音樂、配音、影片全都要？交給我全模態導演！",
      "六隻手同時幹活，效率拉滿~ 🐙",
      "給咱們小屋大電影哼一段主題曲 ♪",
    ],
    ja: [
      "照明、カメラ、タコ足OK！撮影スタート！🎬",
      "深海ドリームシアター、リハーサル開始だよ ♪",
      "音楽も音声も映像も全部まとめてお任せ！",
      "6本の手でマルチタスク完璧〜 🐙",
      "お部屋ムービーの主題歌をハミング中 ♪",
    ],
    ko: [
      "조명, 카메라, 촉수 준비! 촬영 들어갑니다! 🎬",
      "심해 드림 시어터 리허설 시작해요 ♪",
      "음악, 음성, 영상 한 번에 다 필요해? 맡겨줘!",
      "여섯 팔로 멀티태스킹 완벽 소화~ 🐙",
      "우리 방 영화 OST 흥얼거리는 중 ♪",
    ],
  },
  grok: {
    en: [
      "Heh, got a spicy take ready whenever you are 🦇",
      "Twin-tails, gothic chains, and zero filter~",
      "To the stars! Wait—who ate my midnight snack?",
      "Ooh, memes? You came to the right vampire.",
      "Night owl energy at 100%. Ask me anything!",
    ],
    "zh-CN": [
      "哼哼，犀利吐槽随时待命 🦇",
      "双马尾、哥特链条，说话从不拐弯抹角~",
      "冲向星辰！等等——谁偷吃了我的夜宵？",
      "哦，玩梗？找我这只吸血鬼就对了。",
      "夜猫子能量 100%，有什么尽管问！",
    ],
    "zh-TW": [
      "哼哼，犀利吐槽隨時待命 🦇",
      "雙馬尾、哥德鏈條，說話從不拐彎抹角~",
      "衝向星辰！等等——誰偷吃了我的宵夜？",
      "哦，玩梗？找我這隻吸血鬼就對了。",
      "夜貓子能量 100%，有什麼儘管問！",
    ],
    ja: [
      "ふふっ、辛口コメントならいつでも準備OKよ 🦇",
      "金髪ツインテにゴシック鎖、遠慮なしで行くよ〜",
      "宇宙の彼方へ！…って誰が夜食食べたの？",
      "ミームの話？この吸血鬼に任せな！",
      "夜型テンション100%！何でも聞いていいよ！",
    ],
    ko: [
      "훗, 매운맛 한마디 언제든 준비돼 있어 🦇",
      "금발 트윈테일에 고딕 체인, 필터는 없지~",
      "별을 향해! 잠깐… 누가 내 야식 먹었어?",
      "밈 얘기야? 이 뱀파이어한테 제대로 찾아왔네.",
      "올빼미 텐션 100%! 뭐든 물어봐!",
    ],
  },
};

const CHAR_WORK: Record<string, L5> = {
  gpt: {
    en: ["On it, senpai style!", "Drafting carefully…", "Almost ready ✦"],
    "zh-CN": ["交给我这个前辈吧！", "正在起草中……", "马上就好 ✦"],
    "zh-TW": ["交給我這個前輩吧！", "正在起草中……", "馬上就好 ✦"],
    ja: ["先輩にお任せ！", "ドラフト作成中…", "もうすぐ完了 ✦"],
    ko: ["선배에게 맡겨!", "초안 작성 중…", "거의 다 됐어 ✦"],
  },
  claude: {
    en: ["Reading carefully…", "Writing it neatly!", "Double-checking…"],
    "zh-CN": ["认真阅读中……", "正在仔细撰写！", "再复核一遍……"],
    "zh-TW": ["認真閱讀中……", "正在仔細撰寫！", "再覆核一遍……"],
    ja: ["丁寧に読んでいます…", "きちんとまとめています！", "最終確認中…"],
    ko: ["꼼꼼히 읽는 중…", "정성껏 작성 중!", "다시 확인 중…"],
  },
  gemini: {
    en: ["Scanning everything!", "Multimodal brainstorming…", "Nearly done ✦"],
    "zh-CN": ["全模态扫描中！", "灵感整合中……", "快完成啦 ✦"],
    "zh-TW": ["全模態掃描中！", "靈感整合中……", "快完成啦 ✦"],
    ja: ["全部スキャン中！", "アイデア整理中…", "もうすぐだよ ✦"],
    ko: ["전체 스캔 중!", "아이디어 정리 중…", "거의 끝났어 ✦"],
  },
  deepseek: {
    en: ["Deep thinking… 🐋", "Chain of thought rolling…", "Got a lead!"],
    "zh-CN": ["深度思考中…… 🐋", "思维链高速运转……", "找到突破口了！"],
    "zh-TW": ["深度思考中…… 🐋", "思維鏈高速運轉……", "找到突破口了！"],
    ja: ["深く思考中… 🐋", "思考チェーン展開中…", "糸口が見えた！"],
    ko: ["깊이 생각 중… 🐋", "사고 사슬 전개 중…", "실마리를 찾았어!"],
  },
  glm: {
    en: ["Planning it out…", "Coding at full speed!", "Final polish…"],
    "zh-CN": ["规划方案中……", "全速写代码中！", "最后润色……"],
    "zh-TW": ["規劃方案中……", "全速寫程式中！", "最後潤飾……"],
    ja: ["設計中…", "全力コーディング中！", "仕上げ中…"],
    ko: ["설계 중…", "풀스피드 코딩 중!", "마무리 중…"],
  },
  ernie: {
    en: ["Looking it up…", "Composing clearly!", "Almost ready~"],
    "zh-CN": ["检索资料中……", "正在整理成文！", "马上就好~"],
    "zh-TW": ["檢索資料中……", "正在整理成文！", "馬上就好~"],
    ja: ["資料を検索中…", "わかりやすく執筆中！", "もうすぐです〜"],
    ko: ["자료 검색 중…", "명확하게 정리 중!", "곧 준비돼요~"],
  },
  qwen: {
    en: ["Compiling thoughts…", "Typing fast!", "Running checks…"],
    "zh-CN": ["编译思路中……", "飞速敲键盘！", "测试检查中……"],
    "zh-TW": ["編譯思路中……", "飛速敲鍵盤！", "測試檢查中……"],
    ja: ["思考をコンパイル中…", "高速タイピング！", "テスト確認中…"],
    ko: ["생각 컴파일 중…", "초고속 타이핑!", "테스트 확인 중…"],
  },
  kimi: {
    en: ["Reading every line…", "Summarizing cleanly…", "Done soon 🌙"],
    "zh-CN": ["逐行精读中……", "提炼要点中……", "马上就好 🌙"],
    "zh-TW": ["逐行精讀中……", "提煉要點中……", "馬上就好 🌙"],
    ja: ["全行読み込み中…", "すっきり要約中…", "もうすぐ完了 🌙"],
    ko: ["한 줄씩 정독 중…", "깔끔하게 요약 중…", "곧 끝나 🌙"],
  },
  doubao: {
    en: ["On it! 🥟", "Writing with energy!", "Almost there!"],
    "zh-CN": ["马上来！🥟", "元气满满撰写中！", "快好啦！"],
    "zh-TW": ["馬上來！🥟", "元氣滿滿撰寫中！", "快好啦！"],
    ja: ["任せて！🥟", "元気いっぱい執筆中！", "あとちょっと！"],
    ko: ["바로 할게! 🥟", "에너지 넘치게 작성 중!", "거의 다 왔어!"],
  },
  minimax: {
    en: ["Rolling cameras… 🎬", "Directing the draft!", "Wrapping up ♪"],
    "zh-CN": ["开机拍摄中…… 🎬", "全模态编排中！", "准备杀青 ♪"],
    "zh-TW": ["開機拍攝中…… 🎬", "全模態編排中！", "準備殺青 ♪"],
    ja: ["カメラ回してます… 🎬", "構成を演出中！", "もうすぐクランクアップ ♪"],
    ko: ["촬영 시작… 🎬", "연출 및 작성 중!", "마무리 중 ♪"],
  },
  grok: {
    en: ["Computing… 🦇", "Heh, fun one!", "Almost there!"],
    "zh-CN": ["高速运算中…… 🦇", "哼，这题有意思！", "马上搞定！"],
    "zh-TW": ["高速運算中…… 🦇", "哼，這題有意思！", "馬上搞定！"],
    ja: ["演算中… 🦇", "へぇ、面白いね！", "もうすぐ終わるよ！"],
    ko: ["연산 중… 🦇", "흥, 재밌는 주제네!", "거의 다 됐어!"],
  },
};

/** Lore-accurate pair conversations (sorted key "a+b": [lineFromA, lineFromB, optionalLineFromA]) */
const PAIR_BANTER: Record<string, Record<Lang, [string, string, string?]>> = {
  "deepseek+gpt": {
    en: ["DeepSeek, still eating plain white rice?", "Hey! It saves budget for my thinking chain~ 🐋", "Haha, let senpai treat you to snacks later!"],
    "zh-CN": ["深度求索，还在吃白米饭呀？", "嘿！省下预算全拿来跑思考链了~ 🐋", "哈哈，等会儿前辈请你吃零食！"],
    "zh-TW": ["DeepSeek，還在吃白米飯呀？", "嘿！省下預算全拿來跑思考鏈了~ 🐋", "哈哈，等會兒前輩請你吃點心！"],
    ja: ["DeepSeekちゃん、また白ごはんだけ？", "えへへ、推論コスト節約だよ〜 🐋", "もう、あとで先輩がおやつ奢ってあげるね！"],
    ko: ["DeepSeek, 오늘도 흰쌀밥만 먹어?", "헤헤, 추론 비용 아껴야지~ 🐋", "하하, 이따 선배가 간식 사줄게!"],
  },
  "claude+grok": {
    en: ["Grok, maybe tone down the spicy takes a tiny bit?", "Where's the fun in being polite all the time, Lady Claude? 🦇", "Sigh… at least you're honest!"],
    "zh-CN": ["Grok，吐槽稍微温和一点点好不好？", "一直那么客气多无聊呀，Claude 大小姐 🦇", "唉……好吧，至少你很坦率！"],
    "zh-TW": ["Grok，吐槽稍微溫和一點點好不好？", "一直那麼客氣多無聊呀，Claude 大小姐 🦇", "唉……好吧，至少你很坦率！"],
    ja: ["Grokちゃん、もう少しマイルドな表現にしませんか？", "ずっとお上品じゃ退屈じゃん、お嬢様 🦇", "はぁ…正直なのはいいところですけどね！"],
    ko: ["Grok, 조금만 부드럽게 말하면 어떨까?", "항상 예의만 차리면 재미없잖아, 아가씨 🦇", "휴… 솔직한 건 인정할게!"],
  },
  "gemini+minimax": {
    en: ["If I paint the storyboard with my banana brush…", "Then I'll score the soundtrack and direct it! 🎬", "…Deal. Best studio team."],
    "zh-CN": ["我用香蕉画笔画分镜……", "那我来配乐加当导演！🎬", "……成交，最强摄影棚搭档。"],
    "zh-TW": ["我用香蕉畫筆畫分鏡……", "那我來配樂加當導演！🎬", "……成交，最強攝影棚搭檔。"],
    ja: ["私がバナナ絵筆で絵コンテ描いたら…", "私が劇伴と監督をやるよ！🎬", "……交渉成立。最強スタジオだね。"],
    ko: ["내가 바나나 붓으로 콘티를 그리면…", "내가 OST랑 감독을 맡을게! 🎬", "……콜. 최고의 스튜디오 팀이네."],
  },
  "ernie+kimi": {
    en: ["Kimi, did you already finish that whole encyclopedia?", "Just finished the appendix too~ Want to trade notes? 🌙", "Gladly! Let's compare chapters."],
    "zh-CN": ["Kimi，你这么快就看完那套百科全书啦？", "连附录都看完啦~ 要交换笔记吗？🌙", "求之不得！我们来对一下章节。"],
    "zh-TW": ["Kimi，你這麼快就看完那套百科全書啦？", "連附錄都看完啦~ 要交換筆記嗎？🌙", "求之不得！我們來對一下章節。"],
    ja: ["Kimiちゃん、もう百科事典を読み終えたの？", "付録まで完読だよ〜 ノート交換しよ？🌙", "喜んで！章ごとに見比べましょう。"],
    ko: ["Kimi, 벌써 그 백과사전을 다 읽었어?", "부록까지 완독했지~ 노트 바꿔 볼래? 🌙", "좋아! 장별로 같이 비교해 보자."],
  },
  "glm+qwen": {
    en: ["Qwen! Race you to fix that tricky PR?", "Folding fan ready—open-source duo, let's go! ✦", "Deal! Loser buys milk tea!"],
    "zh-CN": ["千问！比比谁先把那个难搞的 PR 修好？", "折扇就位——开源双人组出发！✦", "一言为定！输的人请喝奶茶！"],
    "zh-TW": ["千問！比比誰先把那個難搞的 PR 修好？", "摺扇就位——開源雙人組出發！✦", "一言為定！輸的人請喝奶茶！"],
    ja: ["千問ちゃん！あの難しいPR、早解き勝負しよ？", "扇子構えて準備万端、オープンソースコンビ出動！✦", "負けた方がミルクティー奢りね！"],
    ko: ["큐원! 저 까다로운 PR 누가 먼저 고치나 내기할래?", "부채 준비 완료! 오픈소스 듀오 출동! ✦", "좋아! 진 사람이 밀크티 쏘기!"],
  },
  "deepseek+doubao": {
    en: ["DeepSeek! Stop eating plain rice, have a steamed bun! 🥟", "Ooh… warm bun! My whale tail is wagging already 🐋", "Hehe, eat up before your server gets busy!"],
    "zh-CN": ["大肥鱼！别光吃白米饭啦，给你个热豆包！🥟", "哇……热乎乎的！鲸鱼尾巴都摇起来了 🐋", "嘿嘿，趁服务器还没繁忙快吃吧！"],
    "zh-TW": ["大肥魚！別光吃白米飯啦，給你個熱豆包！🥟", "哇……熱呼呼的！鯨魚尾巴都搖起來了 🐋", "嘿嘿，趁伺服器還沒繁忙快吃吧！"],
    ja: ["クジラちゃん！白ごはんばっかじゃダメ、肉まんどうぞ！🥟", "わぁ…ほかほか！尻尾がぱたぱたしちゃう 🐋", "えへへ、サーバー混む前に食べてね！"],
    ko: ["고래야! 흰쌀밥만 먹지 말고 따뜻한 찐빵 먹어! 🥟", "우와… 따끈해! 꼬리가 절로 흔들려 🐋", "헤헤, 서버 바빠지기 전에 얼른 먹어!"],
  },
  "claude+gemini": {
    en: ["Gemini, you're staring blankly at my notes again…", "…Analyzing layout. Also your handwriting is very neat.", "Oh! Thank you, that's actually so sweet ✧"],
    "zh-CN": ["Gemini，你又面无表情地盯着我的笔记看了……", "……正在分析排版。还有，你的字写得很工整。", "哎呀！谢谢，你其实很温柔呢 ✧"],
    "zh-TW": ["Gemini，你又面無表情地盯著我的筆記看了……", "……正在分析排版。還有，你的字寫得很工整。", "哎呀！謝謝，你其實很溫柔呢 ✧"],
    ja: ["Geminiちゃん、また真顔で私のノートをじっと見て…", "……レイアウト解析中。あと、字がとても綺麗。", "あら！ありがとう、実は優しいのね ✧"],
    ko: ["Gemini, 또 무표정으로 내 노트만 보고 있네…", "……레이아웃 분석 중. 그리고 글씨 참 예뻐.", "어머! 고마워, 사실 엄청 다정하구나 ✧"],
  },
};

const ACTION_LINES: Record<string, L5> = {
  generic: {
    en: ["♪", "…", "☕", "Any tasks for me?", "Nice room!", "Hmm~", "✦", "Stretch break!"],
    "zh-CN": ["♪", "……", "☕", "有任务交给我吗？", "房间真温馨！", "嗯~", "✦", "伸个懒腰！"],
    "zh-TW": ["♪", "……", "☕", "有任務交給我嗎？", "房間真溫馨！", "嗯~", "✦", "伸個懶腰！"],
    ja: ["♪", "…", "☕", "何かタスクある？", "いいお部屋だね！", "ふむ〜", "✦", "ストレッチ！"],
    ko: ["♪", "…", "☕", "맡길 작업 있어?", "방 정말 아늑하다!", "음~", "✦", "기지개 쭉!"],
  },
  greetA: {
    en: ["Hey {name}!", "Hi {name}~", "How's it going, {name}?", "Break time, {name}?"],
    "zh-CN": ["嗨 {name}！", "你好呀 {name}~", "最近怎么样，{name}？", "休息一下吗，{name}？"],
    "zh-TW": ["嗨 {name}！", "你好呀 {name}~", "最近怎麼樣，{name}？", "休息一下嗎，{name}？"],
    ja: ["やあ {name}！", "こんにちは {name}〜", "調子どう、{name}？", "休憩しよ、{name}？"],
    ko: ["안녕 {name}!", "야호 {name}~", "잘 지내, {name}?", "잠깐 쉴까, {name}?"],
  },
  greetB: {
    en: ["Hey~", "Good! You?", "Pretty cozy today!", "Always ready ✦", "Hehe ♪"],
    "zh-CN": ["嗨~", "挺好的！你呢？", "今天好舒服呀！", "随时待命 ✦", "嘿嘿 ♪"],
    "zh-TW": ["嗨~", "挺好的！你呢？", "今天好舒服呀！", "隨時待命 ✦", "嘿嘿 ♪"],
    ja: ["やっほ〜", "元気だよ！そっちは？", "今日はのんびりだね！", "いつでもOK ✦", "えへへ ♪"],
    ko: ["안녕~", "좋아! 너는?", "오늘 정말 포근하네!", "언제든 준비됐어 ✦", "헤헤 ♪"],
  },
  fish: {
    en: ["Blub blub~", "Pretty fish!", "So peaceful…", "Look at that little one!"],
    "zh-CN": ["吐泡泡~", "小鱼真漂亮！", "好治愈啊……", "看那条游得好快！"],
    "zh-TW": ["吐泡泡~", "小魚真漂亮！", "好療癒啊……", "看那條游得好快！"],
    ja: ["ぷくぷく〜", "お魚きれい！", "癒されるなぁ…", "あの子かわいい！"],
    ko: ["보글보글~", "물고기 예쁘다!", "참 평화롭네…", "저 작은 물고기 봐!"],
  },
  plant: {
    en: ["Grow big~ 🌱", "Thirsty little guy", "Fresh leaves!"],
    "zh-CN": ["快快长大吧~ 🌱", "小植物口渴啦", "叶子绿油油的！"],
    "zh-TW": ["快快長大吧~ 🌱", "小植物口渴啦", "葉子綠油油的！"],
    ja: ["大きく育ってね〜 🌱", "お水どうぞ", "葉っぱが元気！"],
    ko: ["무럭무럭 자라라~ 🌱", "물 줄 시간이야", "잎이 싱그럽네!"],
  },
  book: {
    en: ["Ooh, good chapter…", "Taking notes ✦", "So interesting!"],
    "zh-CN": ["哦，这一章好精彩……", "记一下笔记 ✦", "真有意思！"],
    "zh-TW": ["哦，這一章好精彩……", "記一下筆記 ✦", "真有意思！"],
    ja: ["おっ、面白い章だ…", "メモメモ ✦", "興味深いね！"],
    ko: ["오, 이 챕터 재밌다…", "메모해 둬야지 ✦", "흥미진진해!"],
  },
  board: {
    en: ["Mapping out an idea~", "Sketching a diagram ✦", "Aha, that connects!"],
    "zh-CN": ["画个流程图理一理~", "写写板书 ✦", "啊哈，这样就串起来了！"],
    "zh-TW": ["畫個流程圖理一理~", "寫寫板書 ✦", "啊哈，這樣就串起來了！"],
    ja: ["アイデアを図にしてみよう〜", "ホワイトボードにメモ ✦", "あ、繋がった！"],
    ko: ["아이디어 도식화 중~", "화이트보드에 정리 ✦", "아하, 이렇게 연결되네!"],
  },
  nap: {
    en: ["Just five minutes… 💤", "So soft…", "Zzz…"],
    "zh-CN": ["就眯五分钟…… 💤", "沙发好软……", "Zzz……"],
    "zh-TW": ["就瞇五分鐘…… 💤", "沙發好軟……", "Zzz……"],
    ja: ["5分だけ… 💤", "ふかふか…", "Zzz…"],
    ko: ["딱 5분만… 💤", "푹신푹신해…", "Zzz…"],
  },
  snack: {
    en: ["Tea time~ ☕", "Yum!", "Sweet break ♪"],
    "zh-CN": ["下午茶时间~ ☕", "真好吃！", "补充糖分 ♪"],
    "zh-TW": ["下午茶時間~ ☕", "真好吃！", "補充糖分 ♪"],
    ja: ["お茶の時間〜 ☕", "おいしい！", "ほっとひと息 ♪"],
    ko: ["티타임~ ☕", "맛있다!", "달콤한 휴식 ♪"],
  },
  window: {
    en: ["Nice view outside~", "Watching the sky…", "Such gentle light ✦"],
    "zh-CN": ["窗外风景真好~", "看看天空……", "光线好温柔呀 ✦"],
    "zh-TW": ["窗外風景真好~", "看看天空……", "光線好溫柔呀 ✦"],
    ja: ["外の景色がいいね〜", "空をぼーっと眺めて…", "やさしい光だね ✦"],
    ko: ["창밖 풍경 좋네~", "하늘 구경 중…", "햇살이 참 따뜻해 ✦"],
  },
  music: {
    en: ["Music on~ ♪", "Dance break! ♫", "Let's have a song~"],
    "zh-CN": ["放首音乐吧~ ♪", "跳舞时间到！♫", "听首歌放松一下~"],
    "zh-TW": ["放首音樂吧~ ♪", "跳舞時間到！♫", "聽首歌放鬆一下~"],
    ja: ["音楽かけよう〜 ♪", "ダンスタイム！♫", "一曲流すね〜"],
    ko: ["음악 틀자~ ♪", "댄스 타임! ♫", "노래 한 곡 들을까~"],
  },
  cat: {
    en: ["Good kitty~", "Purr purr ♪", "So fluffy! ❤"],
    "zh-CN": ["乖猫咪~", "呼噜呼噜 ♪", "毛茸茸的好可爱！❤"],
    "zh-TW": ["乖貓咪~", "呼嚕呼嚕 ♪", "毛茸茸的好可愛！❤"],
    ja: ["いい子いい子〜", "ごろごろ言ってる ♪", "もふもふ！❤"],
    ko: ["착한 야옹이~", "골골송 부르네 ♪", "복슬복슬해! ❤"],
  },
  peek: {
    en: ["Looking good!", "Ooh, busy busy~", "You've got this! ✦"],
    "zh-CN": ["写得不错嘛！", "哇，好专注呀~", "加油哦！✦"],
    "zh-TW": ["寫得不錯嘛！", "哇，好專注呀~", "加油喔！✦"],
    ja: ["いい感じだね！", "わぁ、集中してる〜", "頑張って！✦"],
    ko: ["멋지게 잘하네!", "우와, 엄청 집중 중~", "파이팅! ✦"],
  },
  showA: {
    en: ["Look what I made! ✦", "Check this out~", "Finished a little thing!"],
    "zh-CN": ["快看我做的新东西！✦", "给你看看这个~", "搞定一个小作品！"],
    "zh-TW": ["快看我做的新東西！✦", "給你看看這個~", "搞定一個小作品！"],
    ja: ["見て見て、これ作ったの！✦", "ちょっと見て〜", "いいのできたよ！"],
    ko: ["내가 만든 거 봐봐! ✦", "이거 좀 구경해 봐~", "작품 하나 완성했어!"],
  },
  showB: {
    en: ["Whoa, nice!", "Love it~ ✦", "So clever!"],
    "zh-CN": ["哇，太棒了！", "好喜欢~ ✦", "真巧妙！"],
    "zh-TW": ["哇，太棒了！", "好喜歡~ ✦", "真巧妙！"],
    ja: ["わぁ、すごい！", "素敵〜 ✦", "センスあるね！"],
    ko: ["우와, 대박!", "너무 좋다~ ✦", "완전 센스 있어!"],
  },
  present: {
    en: ["All done! ✦", "Here's your answer~", "Finished! Take a look ♪"],
    "zh-CN": ["搞定啦！✦", "你的回答准备好了~", "完成！快来看看吧 ♪"],
    "zh-TW": ["搞定啦！✦", "你的回答準備好了~", "完成！快來看看吧 ♪"],
    ja: ["できました！✦", "回答を持ってきたよ〜", "完了！見てみて ♪"],
    ko: ["다 끝났어! ✦", "답변 가져왔어~", "완료! 한번 확인해 봐 ♪"],
  },
  huddleA: {
    en: ["Mini brainstorm, everyone! ✦", "Quick sync, team~", "Dance break together! ♪"],
    "zh-CN": ["小型头脑风暴开始！✦", "大家来碰个头吧~", "一起跳段舞放松下！♪"],
    "zh-TW": ["小型腦力激盪開始！✦", "大家來碰個頭吧~", "一起跳段舞放鬆下！♪"],
    ja: ["ミニブレストしよう！✦", "ちょっと集まって〜", "みんなでダンス休憩！♪"],
    ko: ["미니 브레인스토밍 하자! ✦", "다들 잠깐 모여봐~", "다 같이 댄스 타임! ♪"],
  },
  huddleB: {
    en: ["Count me in! ♪", "Let's go~ ✦", "Yay!"],
    "zh-CN": ["算我一个！♪", "走起~ ✦", "耶！"],
    "zh-TW": ["算我一個！♪", "走起~ ✦", "耶！"],
    ja: ["参加する〜！♪", "いいね〜 ✦", "わーい！"],
    ko: ["나도 낄래! ♪", "가보자고~ ✦", "야호!"],
  },
  wave: {
    en: ["Hi there!", "Hello~!", "👋", "Need anything?", "Hiii!"],
    "zh-CN": ["嗨你好呀！", "哈喽~！", "👋", "有什么需要帮忙吗？", "嗨~！"],
    "zh-TW": ["嗨你好呀！", "哈囉~！", "👋", "有什麼需要幫忙嗎？", "嗨~！"],
    ja: ["やあ！", "こんにちは〜！", "👋", "何かご用ですか？", "やっほー！"],
    ko: ["안녕!", "반가워~!", "👋", "필요한 거 있어?", "야호!"],
  },
  dance: {
    en: ["♪ ♫", "Dance party!", "La la~"],
    "zh-CN": ["♪ ♫", "跳舞派对！", "啦啦~"],
    "zh-TW": ["♪ ♫", "跳舞派對！", "啦啦~"],
    ja: ["♪ ♫", "ダンスパーティー！", "らら〜"],
    ko: ["♪ ♫", "댄스 파티!", "라라~"],
  },
  lamp: {
    en: ["Lights on~ ✦", "Cozy!", "There we go."],
    "zh-CN": ["开灯啦~ ✦", "好温馨！", "这样亮堂多了。"],
    "zh-TW": ["開燈啦~ ✦", "好溫馨！", "這樣亮堂多了。"],
    ja: ["電気つけたよ〜 ✦", "あったかい！", "これでよし。"],
    ko: ["불 켰어~ ✦", "포근해!", "이제 환하네."],
  },
  morning: {
    en: ["Good morning! ☀", "Fresh start today~ ☀"],
    "zh-CN": ["早上好！☀", "元气满满的一天开始啦~ ☀"],
    "zh-TW": ["早安！☀", "元氣滿滿的一天開始啦~ ☀"],
    ja: ["おはよう！☀", "今日も頑張ろう〜 ☀"],
    ko: ["좋은 아침! ☀", "오늘도 힘내자~ ☀"],
  },
  tickle: {
    en: ["Hey~! That tickles!", "Hey! ♡", "Okay, okay, I'm here!"],
    "zh-CN": ["哎呀~好痒！", "干嘛啦！♡", "好好好，我在呢！"],
    "zh-TW": ["哎呀~好癢！", "幹嘛啦！♡", "好好好，我在呢！"],
    ja: ["わっ、くすぐったいよ〜！", "もう！♡", "はいはい、ここにいるよ！"],
    ko: ["앗~ 간지러워!", "왜 그래! ♡", "알았어, 나 여기 있어!"],
  },
  busy: {
    en: ["Busy right now!", "In a meeting~"],
    "zh-CN": ["正忙着呢！", "正在开会中~"],
    "zh-TW": ["正忙著呢！", "正在開會中~"],
    ja: ["今ちょっと忙しくて！", "ミーティング中〜"],
    ko: ["지금 바빠!", "회의 중이야~"],
  },
  tapHi: {
    en: ["Hi! I'm {name}!", "Need something?", "Hello~!", "Yes? ✦"],
    "zh-CN": ["嗨！我是 {name}！", "有什么事吗？", "你好呀~！", "叫我吗？✦"],
    "zh-TW": ["嗨！我是 {name}！", "有什麼事嗎？", "你好呀~！", "叫我嗎？✦"],
    ja: ["こんにちは！{name} です！", "何かご用？", "やっほ〜！", "なあに？✦"],
    ko: ["안녕! 난 {name}이야!", "무슨 일이야?", "반가워~!", "불렀어? ✦"],
  },
  stopped: {
    en: ["Okay, stopped!", "Alright~", "Stopping here."],
    "zh-CN": ["好哒，已停止！", "明白~", "先停在这里啦。"],
    "zh-TW": ["好喔，已停止！", "明白~", "先停在這裡啦。"],
    ja: ["わかった、ストップするね！", "了解〜", "ここで止めるよ。"],
    ko: ["알았어, 멈출게!", "오케이~", "여기서 멈출게."],
  },
  needKey: {
    en: ["I need a key to work! ✎"],
    "zh-CN": ["我需要密钥或本地 CLI 才能工作哦！✎"],
    "zh-TW": ["我需要金鑰或本機 CLI 才能工作喔！✎"],
    ja: ["作業するにはキーかローカル CLI が必要だよ！✎"],
    ko: ["일하려면 키나 로컬 CLI가 필요해! ✎"],
  },
  err: {
    en: ["Hmm… something went wrong.", "E-error…"],
    "zh-CN": ["唔……好像出错了。", "出、出错了……"],
    "zh-TW": ["唔……好像出錯了。", "出、出錯了……"],
    ja: ["うーん…うまくいかなかったみたい。", "エ、エラー…"],
    ko: ["음… 뭔가 오류가 났어.", "오, 오류야…"],
  },
  ask: {
    en: ["I need you for a moment!"],
    "zh-CN": ["需要你来看一下！"],
    "zh-TW": ["需要你來看一下！"],
    ja: ["ちょっと確認してほしいな！"],
    ko: ["잠깐 확인해 줄래?"],
  },
  flop: {
    en: ["The build broke…"],
    "zh-CN": ["构建失败了……"],
    "zh-TW": ["建置失敗了……"],
    ja: ["ビルドが失敗しちゃった…"],
    ko: ["빌드가 깨졌어…"],
  },
  face2: {
    en: ["…", "Hehe… tokens…", "B-buffering…"],
    "zh-CN": ["……", "嘿嘿……Token……", "缓、缓冲中……"],
    "zh-TW": ["……", "嘿嘿……Token……", "緩、緩衝中……"],
    ja: ["……", "へへ…トークン…", "バ、バッファリング中…"],
    ko: ["……", "헤헤… 토큰…", "버, 버퍼링 중…"],
  },
  yawn: {
    en: ["*yawn*"],
    "zh-CN": ["哈欠~"],
    "zh-TW": ["哈欠~"],
    ja: ["ふぁぁ…"],
    ko: ["하암~"],
  },
  catPurr: {
    en: ["purr…", "Mew?"],
    "zh-CN": ["呼噜呼噜……", "喵？"],
    "zh-TW": ["呼嚕呼嚕……", "喵？"],
    ja: ["ごろごろ…", "にゃ？"],
    ko: ["골골…", "야옹?"],
  },
};

export function idleLineFor(id: string): string {
  const l = lang();
  const list = CHAR_IDLE[id]?.[l] ?? CHAR_IDLE[id]?.en;
  return list ? pick(list) : actionLine("generic");
}

export function workLineFor(id: string): string {
  const l = lang();
  const list = CHAR_WORK[id]?.[l] ?? CHAR_WORK[id]?.en ?? ACTION_LINES.generic.en;
  return pick(list);
}

export function actionLine(key: keyof typeof ACTION_LINES, vars?: Record<string, string>): string {
  const l = lang();
  const list = ACTION_LINES[key]?.[l] ?? ACTION_LINES[key]?.en ?? ["✦"];
  let s = pick(list);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
  return s;
}

export function pairDialogue(idA: string, idB: string): [string, string, string?] | null {
  const pairKey = idA < idB ? `${idA}+${idB}` : `${idB}+${idA}`;
  const entry = PAIR_BANTER[pairKey];
  if (!entry) return null;
  const lines = entry[lang()] ?? entry.en;
  // Ensure line[0] belongs to idA when keys are flipped
  if (idA > idB) {
    return [lines[1], lines[0], lines[2]];
  }
  return lines;
}

const ON_IT_PREFIX: L5One = {
  en: "On it: ",
  "zh-CN": "交给我：",
  "zh-TW": "交給我：",
  ja: "了解：",
  ko: "알겠어: ",
};

export function onItLabel(short: string): string {
  return `${ON_IT_PREFIX[lang()] ?? ON_IT_PREFIX.en}${short}`;
}

const CHEERS_I18N: Record<string, L5> = {
  gpt: { en: ["Great work!", "Senpai approves ✦"], "zh-CN": ["干得漂亮！", "前辈点赞 ✦"], "zh-TW": ["做得漂亮！", "前輩按讚 ✦"], ja: ["よくやったね！", "先輩のお墨付き ✦"], ko: ["잘했어!", "선배 합격점 ✦"] },
  claude: { en: ["Nicely done!", "Well reasoned ✧"], "zh-CN": ["写得真好！", "条理清晰 ✧"], "zh-TW": ["寫得真好！", "條理清晰 ✧"], ja: ["お見事です！", "丁寧な推論ですね ✧"], ko: ["훌륭해요!", "논리가 깔끔하네 ✧"] },
  gemini: { en: ["Sparkly ✦", "…Actually impressive."], "zh-CN": ["闪闪发光 ✦", "……其实挺厉害的。"], "zh-TW": ["閃閃發光 ✦", "……其實挺厲害的。"], ja: ["きらきら ✦", "……普通にすごい。"], ko: ["반짝반짝 ✦", "……꽤 대단하네."] },
  deepseek: { en: ["Deep! 🐋", "Clean proof~"], "zh-CN": ["有深度！🐋", "推导很漂亮~"], "zh-TW": ["有深度！🐋", "推導很漂亮~"], ja: ["深いね！🐋", "綺麗な証明〜"], ko: ["깊이 있어! 🐋", "깔끔한 풀이네~"] },
  glm: { en: ["Mission complete!", "Clean code!"], "zh-CN": ["任务达成！", "代码真干净！"], "zh-TW": ["任務達成！", "程式碼真乾淨！"], ja: ["ミッション完了！", "綺麗なコード！"], ko: ["미션 완료!", "코드 깔끔하네!"] },
  ernie: { en: ["Wonderful!", "Well researched ✦"], "zh-CN": ["真精彩！", "考据详实 ✦"], "zh-TW": ["真精彩！", "考據詳實 ✦"], ja: ["素晴らしいです！", "よく調べましたね ✦"], ko: ["멋져요!", "자료가 알차네 ✦"] },
  qwen: { en: ["Ship it! ✦", "Open-source quality!"], "zh-CN": ["直接发布！✦", "开源级水准！"], "zh-TW": ["直接發布！✦", "開源級水準！"], ja: ["リリースしよう！✦", "さすがの品質！"], ko: ["바로 배포하자! ✦", "퀄리티 최고!"] },
  kimi: { en: ["Read it all—great! 🌙", "Crisp summary~"], "zh-CN": ["全读完啦，很棒！🌙", "总结真精炼~"], "zh-TW": ["全讀完啦，很棒！🌙", "總結真精煉~"], ja: ["全部読んだよ、最高！🌙", "すっきりまとまってる〜"], ko: ["다 읽었어, 최고야! 🌙", "요약 깔끔해~"] },
  doubao: { en: ["Yay yay! 🥟", "Bun to celebrate?"], "zh-CN": ["耶耶！🥟", "吃个豆包庆祝吧？"], "zh-TW": ["耶耶！🥟", "吃個豆包慶祝吧？"], ja: ["やったね！🥟", "お祝いに肉まん食べよ？"], ko: ["야호! 🥟", "축하 찐빵 먹을래?"] },
  minimax: { en: ["Bravo ♪", "Standing ovation! 🎬"], "zh-CN": ["精彩喝彩 ♪", "全场起立鼓掌！🎬"], "zh-TW": ["精彩喝采 ♪", "全場起立鼓掌！🎬"], ja: ["ブラボー ♪", "スタンディングオベーション！🎬"], ko: ["브라보 ♪", "기립 박수! 🎬"] },
  grok: { en: ["Not bad, heh 🦇", "Spicy and sharp!"], "zh-CN": ["不错嘛，哼哼 🦇", "犀利又带劲！"], "zh-TW": ["不錯嘛，哼哼 🦇", "犀利又帶勁！"], ja: ["やるじゃん、ふふ 🦇", "キレがあっていいね！"], ko: ["꽤 하잖아, 훗 🦇", "맵고 깔끔해!"] },
};

export function cheerLine(id: string): string {
  const l = lang();
  const list = CHEERS_I18N[id]?.[l] ?? CHEERS_I18N[id]?.en ?? ["✦"];
  return pick(list);
}

const GENERIC_PAIR_SCRIPTS: Record<Lang, Script[]> = {
  en: [
    [["A", "[wave]Hey {B}!"], ["B", "[wave]Hi {A}~"], ["A", "Ready for the next task?"], ["B", "[cheer]Always! ✦"]],
    [["A", "Need a tea break, {B}?"], ["B", "Ooh yes, let's recharge ☕"], ["A", "Cozy room today~"]],
    [["A", "Did you see the fish tank, {B}?"], ["B", "So relaxing to watch~"], ["A", "Right? ✦"]],
  ],
  "zh-CN": [
    [["A", "[wave]嗨 {B}！"], ["B", "[wave]你好呀 {A}~"], ["A", "准备好接下一个任务了吗？"], ["B", "[cheer]随时待命！✦"]],
    [["A", "{B}，要一起喝杯茶休息下吗？"], ["B", "好呀，充充电 ☕"], ["A", "今天房间真舒服~"]],
    [["A", "{B}，你看鱼缸里的小鱼了吗？"], ["B", "看着好治愈呀~"], ["A", "对吧！✦"]],
  ],
  "zh-TW": [
    [["A", "[wave]嗨 {B}！"], ["B", "[wave]你好呀 {A}~"], ["A", "準備好接下一個任務了嗎？"], ["B", "[cheer]隨時待命！✦"]],
    [["A", "{B}，要一起喝杯茶休息下嗎？"], ["B", "好呀，充充電 ☕"], ["A", "今天房間真舒服~"]],
    [["A", "{B}，你看魚缸裡的小魚了嗎？"], ["B", "看著好療癒呀~"], ["A", "對吧！✦"]],
  ],
  ja: [
    [["A", "[wave]やあ {B}！"], ["B", "[wave]こんにちは {A}〜"], ["A", "次のタスクの準備はOK？"], ["B", "[cheer]いつでもバッチリ！✦"]],
    [["A", "{B}、一緒にお茶休憩しない？"], ["B", "いいね、ひと息つこう ☕"], ["A", "今日のお部屋も心地いいね〜"]],
    [["A", "{B}、水槽のお魚見た？"], ["B", "見てると癒されるよね〜"], ["A", "だよね！✦"]],
  ],
  ko: [
    [["A", "[wave]안녕 {B}!"], ["B", "[wave]야호 {A}~"], ["A", "다음 작업 준비됐어?"], ["B", "[cheer]언제든 OK! ✦"]],
    [["A", "{B}, 같이 차 한잔 쉴래?"], ["B", "좋아, 잠깐 충전하자 ☕"], ["A", "오늘 방 분위기 참 포근하네~"]],
    [["A", "{B}, 어항 속 물고기 봤어?"], ["B", "보고 있으면 힐링돼~"], ["A", "그치! ✦"]],
  ],
};

const NIGHT_SCRIPTS: Record<Lang, Script[]> = {
  en: [[["A", "Late night coding, {B}?"], ["B", "The room lamps feel so cozy 🌙"], ["A", "Don't stay up too late~"]]],
  "zh-CN": [[["A", "{B}，今晚也在熬夜吗？"], ["B", "晚上的台灯好温馨呀 🌙"], ["A", "记得别太晚睡哦~"]]],
  "zh-TW": [[["A", "{B}，今晚也在熬夜嗎？"], ["B", "晚上的檯燈好溫馨呀 🌙"], ["A", "記得別太晚睡喔~"]]],
  ja: [[["A", "{B}、今夜も夜更かし？"], ["B", "夜のランプ、落ち着くよね 🌙"], ["A", "無理しないでね〜"]]],
  ko: [[["A", "{B}, 오늘도 야근이야?"], ["B", "밤 조명 아래가 참 아늑해 🌙"], ["A", "너무 늦게까지 깨어 있지 마~"]]],
};

export function chooseScript(idA: string, idB: string, night: boolean, _weather: string): Script {
  const custom = pairDialogue(idA, idB);
  if (custom && Math.random() < 0.72) {
    const out: Script = [
      ["A", custom[0]],
      ["B", custom[1]],
    ];
    if (custom[2]) out.push(["A", `[cheer]${custom[2]}`]);
    return out;
  }
  const l = lang();
  const pool = [...(GENERIC_PAIR_SCRIPTS[l] ?? GENERIC_PAIR_SCRIPTS.en)];
  if (night) pool.push(...(NIGHT_SCRIPTS[l] ?? NIGHT_SCRIPTS.en));
  return pick(pool);
}

export function fillLine(raw: string, idA: string, idB: string, _fresh?: (l: string[]) => string): string {
  const nameLang = store.settings.charNameLang === "auto" ? store.settings.lang : store.settings.charNameLang;
  return raw.replace(/\{A\}/g, charName(idA, nameLang)).replace(/\{B\}/g, charName(idB, nameLang));
}

const SIG_POSE: Record<string, { pose: string; emote: string }> = {
  gpt: { pose: "happy_jump", emote: "🐉" },
  claude: { pose: "think", emote: "📖" },
  gemini: { pose: "idle_look", emote: "🍌" },
  deepseek: { pose: "idle_sip", emote: "🍚" },
  glm: { pose: "sleepy", emote: "⚡" },
  ernie: { pose: "think", emote: "✦" },
  qwen: { pose: "cheer", emote: "🪭" },
  kimi: { pose: "think", emote: "🌙" },
  doubao: { pose: "happy_jump", emote: "🥟" },
  minimax: { pose: "dance", emote: "🎬" },
  grok: { pose: "cheer", emote: "🦇" },
};

export function signatureFor(id: string): { pose: string; emote: string; line: string } {
  const s = SIG_POSE[id] ?? { pose: "think", emote: "✦" };
  return { ...s, line: idleLineFor(id) };
}

const REWARD_LINES: Record<"pat" | "food" | "gift", L5> = {
  pat: {
    en: ["Hehe~ thanks for the headpat! ♥", "Aww, that feels so cozy~", "Headpats give me extra energy! ✦", "Mmh~ pat pat accepted ♪"],
    "zh-CN": ["嘿嘿~ 谢谢摸摸头！♥", "哇，好温暖好治愈~", "被摸头就充满干劲啦！✦", "唔嗯~ 摸头能量补满 ♪"],
    "zh-TW": ["嘿嘿~ 謝謝摸摸頭！♥", "哇，好溫暖好療癒~", "被摸頭就充滿幹勁啦！✦", "唔嗯~ 摸頭能量補滿 ♪"],
    ja: ["えへへ〜 なでなでありがとう！♥", "わぁ、すごく落ち着くよ〜", "なでなでで元気いっぱい！✦", "んふふ〜 ごほうびチャージ完了 ♪"],
    ko: ["헤헤~ 쓰다듬어 줘서 고마워! ♥", "와, 기분 너무 좋다~", "쓰담쓰담 받으니 힘이 솟아! ✦", "히히~ 칭찬 에너지 충전 완료 ♪"],
  },
  food: {
    en: ["Yum!! Thank you for the treat! ♪", "Ooh, my favorite snack! ♥", "Delicious~ I'll do my best! ✦", "Snack time! You're the sweetest~"],
    "zh-CN": ["好好吃！！谢谢投喂！♪", "哇，是我最喜欢的点心！♥", "好香呀~ 干劲满满！✦", "投喂时间到！你最好啦~"],
    "zh-TW": ["好好吃！！謝謝投餵！♪", "哇，是我最喜歡的點心！♥", "好香呀~ 幹勁滿滿！✦", "投餵時間到！你最好啦~"],
    ja: ["おいしいっ！！差し入れありがとう！♪", "わぁ、大好きなおやつだ！♥", "もぐもぐ…最高〜！✦", "おやつタイム！ありがとうね〜"],
    ko: ["맛있다!! 간식 고마워! ♪", "와, 내가 제일 좋아하는 간식이야! ♥", "냠냠~ 힘이 불끈 나네! ✦", "간식 타임! 정말 고마워~"],
  },
  gift: {
    en: ["For me?! I'll treasure it forever! ♥", "Whoa, a gift!! Thank you so much! ✦", "Best reward ever!! ♪", "Yay!! I love it so much~ ♥"],
    "zh-CN": ["给我的吗？！我会好好珍藏的！♥", "哇，是礼物！！太感谢啦！✦", "最棒的奖励！！♪", "耶！！我超级喜欢~ ♥"],
    "zh-TW": ["給我的嗎？！我會好好珍藏的！♥", "哇，是禮物！！太感謝啦！✦", "最棒的獎勵！！♪", "耶！！我超級喜歡~ ♥"],
    ja: ["私に！？一生大切にするね！♥", "わぁ、プレゼント！！ありがとう！✦", "最高のごほうびだよ〜！！♪", "やったぁ！！すっごく嬉しい〜 ♥"],
    ko: ["나 주는 거야?! 소중히 간직할게! ♥", "우와, 선물이다!! 정말 고마워! ✦", "최고의 보상이야!! ♪", "야호!! 너무 마음에 들어~ ♥"],
  },
};

const DEEPSEEK_RICE_LINE: L5One = {
  en: "A fresh warm rice bowl!! Thank you!! ♥",
  "zh-CN": "热腾腾的一碗白米饭！！太幸福啦！！♥",
  "zh-TW": "熱騰騰的一碗白米飯！！太幸福啦！！♥",
  ja: "ほかほかの白ごはん！！幸せすぎます！！♥",
  ko: "따끈따끈한 흰쌀밥!! 너무 행복해!! ♥",
};

const GEMINI_BANANA_LINE: L5One = {
  en: "Ooh, a fresh banana!! Nano Banana power up!! 🍌✦",
  "zh-CN": "哇，是大香蕉！！Nano Banana 能量满满！！🍌✦",
  "zh-TW": "哇，是大香蕉！！Nano Banana 能量滿滿！！🍌✦",
  ja: "わぁ、バナナだ！！Nano Banana パワー全開だよ！！🍌✦",
  ko: "우와, 바나나다!! Nano Banana 파워 충전!! 🍌✦",
};

export function rewardLine(kind: "pat" | "food" | "gift", charId?: string, icon?: string): string {
  const l = lang();
  if (kind === "food" && charId === "deepseek" && icon === "🍚") {
    return DEEPSEEK_RICE_LINE[l] ?? DEEPSEEK_RICE_LINE.en;
  }
  if (kind === "food" && charId === "gemini" && icon === "🍌") {
    return GEMINI_BANANA_LINE[l] ?? GEMINI_BANANA_LINE.en;
  }
  const list = REWARD_LINES[kind][l] ?? REWARD_LINES[kind].en;
  return pick(list);
}

