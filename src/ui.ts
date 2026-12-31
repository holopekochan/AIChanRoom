// Everything drawn in HTML on top of the room: character chips, chat, meetings, settings, edit bar, toasts.
import { detectProxy, listModels, modelLabel, proxyAvailable, testKey } from "./ai";
import { getIndex, hasCuteLook, portraitUrl } from "./assets";
import { GpuPanel } from "./gpu";
import { bridgeState } from "./bridge";
import { CAST, CAST_BY_ID, charName, MAIN_FOUR, PRESETS } from "./cast";
import { specFor, type Furniture } from "./furniture";
import type { Game } from "./game";
import { renderMarkdown } from "./markdown";
import { LANG_LIST, t, type Lang } from "./i18n";
import { musicPlayer } from "./music";
import { ROOMS } from "./room";
import { sound } from "./sound";
import { DEMO, store, type KeyConfig, type Settings } from "./store";
import type { Task } from "./tasks";

type Attrs = Record<string, unknown>;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = String(v);
    else if (k === "style") el.setAttribute("style", String(v));
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "html") el.innerHTML = String(v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  for (const c of kids) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(c));
  return el;
}

const $ = (id: string) => document.getElementById(id)!;

export class UI {
  g: Game;
  chatId: string | null = null;
  liveTask = new Map<string, Task>();
  private settingsTab = "look";
  private keyOpen: string | null = null;

  constructor(g: Game) {
    this.g = g;
  }

  init() {
    this.buildDock();
    this.renderRoster();
    this.g.on("cast", () => this.renderRoster());
    this.g.on("select", (id: string | null) => this.renderCard(id));
    this.g.on("openChat", (id: string) => this.openChat(id));
    this.g.on("task", (t: Task) => this.onTask(t));
    this.g.on("taskShown", (t: Task) => {
      const c = CAST_BY_ID[t.charId];
      if (this.chatId !== t.charId && !t.cancelled) {
        this.toast(t.state === "done" ? `${c.name} finished your task. Tap to read it.` : `${c.name} hit a problem. Tap to see.`, () => this.openChat(t.charId));
      }
      if (t.state === "done" && store.settings.notify && document.hidden) this.flashTitle(`✓ ${c.name} finished!`);
    });
    this.g.on("taskStarted", (id: string) => this.follow(id));
    this.g.on("asking", (id: string) => this.follow(id));
    this.g.on("presenting", (id: string) => this.follow(id));
    this.g.on("editSelect", (f: Furniture | null) => this.renderEditBar(f));
    this.g.on("toast", (msg: string) => this.toast(msg));
    this.g.on("meeting", () => {
      if (!this.meetingHidden && !$("meeting").hidden) this.buildMeetingResults();
    });
    this.g.on("meetingTask", () => this.scheduleMeetingUpdate());
    this.g.on("meetingEnded", () => this.refreshDock());
    this.g.on("openRadio", () => this.openRadio());
    this.g.on("contextMenu", (info: { kind: "char" | "pet"; id: string; x: number; y: number }) => this.openContextMenu(info));
    this.initContextMenu();
    musicPlayer.attachYoutubeHost($("yt-dock"));
    this.buildMusicBar();
    musicPlayer.on(() => this.syncRadioUi());
    window.setInterval(() => this.tickMusicBar(), 250);
    window.setInterval(() => {
      this.tickBreakTimer();
      this.syncClock();
    }, 1000);
    this.syncBreakPill();
    this.syncClock();
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) document.title = this.restTitle();
    });
    store.on((_, changed) => {
      this.renderRoster();
      if (changed.includes("breakEnabled") || changed.includes("breakIntervalMin")) {
        this.resetBreakTimer();
      }
      if (changed.includes("showClock") || changed.includes("clock24h") || changed.includes("lang")) {
        this.syncClock();
      }
      if (changed.includes("showGpu")) this.gpu.setEnabled(store.settings.showGpu);
      if (changed.includes("lang")) this.gpu.refresh();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.closeAll();
    });
    this.initTopbar();
    void detectProxy();
  }

  /** on narrow screens the top bar scrolls sideways: fade the edge that has more, and let a mouse wheel move it */
  private initTopbar() {
    const row = $("topbar-row");
    const sync = () => {
      const max = row.scrollWidth - row.clientWidth;
      row.classList.toggle("more-l", row.scrollLeft > 4);
      row.classList.toggle("more-r", row.scrollLeft < max - 4);
    };
    row.addEventListener("scroll", sync, { passive: true });
    const ro = new ResizeObserver(sync);
    for (const el of [row, $("roster"), $("topright")]) {
      ro.observe(el);
      el.addEventListener("scroll", () => this.gpu.close(), { passive: true }); // its card points at the pill
      el.addEventListener(
        "wheel",
        (e) => {
          if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
          if (!["auto", "scroll"].includes(getComputedStyle(el).overflowX)) return;
          e.preventDefault();
          el.scrollLeft += e.deltaY;
        },
        { passive: false },
      );
    }
  }

  private baseTitle = document.title;
  private askTitle = "";
  /** the tab's normal title, or who is waiting for the player */
  private restTitle() {
    return this.askTitle || this.baseTitle;
  }
  private syncAskTitle() {
    const who = store.settings.roster.find((id) => this.g.askingFor(id));
    const next = who ? `❗ ${t("title.asking", { name: this.nameOf(who) })}` : "";
    if (next === this.askTitle) return;
    this.askTitle = next;
    document.title = this.restTitle();
  }
  private flashTitle(text: string) {
    document.title = text;
  }

  /** on narrow screens, glide the room over to a character who starts or finishes something */
  private follow(id: string) {
    const b = this.g.brainMap.get(id);
    if (!b || !this.g.canPan) return;
    if (this.chatId && this.chatId !== id) return;
    if (this.g.selected && this.g.selected !== id && !this.chatId) return;
    this.g.centerOn(b.a.x, b.a.y);
  }

  /** a hello when the player comes back (once a day) */
  welcome() {
    const today = new Date().toDateString();
    let last: string | null = null;
    try {
      last = localStorage.getItem("aichan.lastVisit");
      localStorage.setItem("aichan.lastVisit", today);
    } catch {
      /* private mode */
    }
    const bs = this.g.brains();
    if (!bs.length || last === today) return;
    const days = last ? Math.round((new Date(today).getTime() - new Date(last).getTime()) / 86400000) : 0;
    const h = new Date().getHours();
    const hello = h < 11 ? "Good morning!" : h < 17 ? "Hello!" : "Good evening!";
    const line = !last ? `${hello} Welcome to our room ✦` : days > 1 ? `Welcome back! It's been ${days} days~` : `${hello} Welcome back~`;
    const b = bs[(Math.random() * bs.length) | 0];
    setTimeout(() => b.waveHello(line), 1200);
  }

  // ---------------------------------------------------------------- dock and roster
  private buildDock() {
    const dock = $("dock");
    dock.replaceChildren(
      h(
        "button",
        {
          class: "dock-btn",
          title: "Chat",
          "aria-label": "Chat",
          onclick: () => {
            const id = this.g.selected ?? this.chatId ?? store.settings.roster[0];
            if (!id) return this.toast("Nobody is in the room. Add characters in Settings → Characters.", () => this.openSettings("cast"));
            this.openChat(id);
          },
        },
        h("span", { class: "ico" }, "💬"),
        h("span", { class: "lbl" }, t("dock.chat")),
      ),
      h("button", { class: "dock-btn", id: "btn-meeting", title: t("dock.askAll"), "aria-label": t("dock.askAll"), onclick: () => this.openMeeting() }, h("span", { class: "ico" }, "🗳️"), h("span", { class: "lbl" }, t("dock.askAll"))),
      h("button", { class: "dock-btn", title: t("dock.room"), "aria-label": t("dock.room"), onclick: () => this.toggleEdit(true) }, h("span", { class: "ico" }, "🛋️"), h("span", { class: "lbl" }, t("dock.room"))),
      h("button", { class: "dock-btn", title: t("dock.settings"), "aria-label": t("dock.settings"), id: "btn-settings", onclick: () => this.openSettings() }, h("span", { class: "ico" }, "⚙️"), h("span", { class: "lbl" }, t("dock.settings"))),
    );
    const tr = $("topright");
    tr.replaceChildren(
      ...(DEMO
        ? [
            h(
              "button",
              {
                class: "demo-pill",
                title: t("keys.demoHead"),
                "aria-label": t("keys.demoHead"),
                onclick: () => this.openSettings("keys"),
              },
              `🔒 ${t("demo.badge")}`,
            ),
          ]
        : []),
      this.gpu.pill,
      h("button", { class: "break-pill", id: "btn-break", hidden: !store.settings.breakEnabled, title: t("break.enable"), onclick: () => this.openBreakModal() }, "☕ 30:00"),
      h(
        "button",
        {
          class: "clock-pill",
          id: "btn-clock",
          hidden: !store.settings.showClock,
          title: t("top.clockTip"),
          "aria-label": t("top.clockTip"),
          onclick: () => store.set("clock24h", !store.settings.clock24h),
        },
        "🕒 --:--",
      ),
      h("button", { class: "round-btn", title: t("top.radio"), "aria-label": t("top.radio"), id: "btn-radio", onclick: () => this.openRadio() }, "🎵"),
      h("button", { class: "round-btn", title: t("top.time"), "aria-label": t("top.time"), id: "btn-time", onclick: () => this.cycleTime() }, this.timeIcon()),
      h("button", { class: "round-btn", title: t("top.style"), "aria-label": t("top.style"), id: "btn-style", onclick: () => store.set("style", store.settings.style === "full" ? "chibi" : "full") }, store.settings.style === "full" ? "🧍" : "🧸"),
      h("button", { class: "round-btn", title: t("top.photo"), "aria-label": t("top.photo"), id: "btn-photo", onclick: () => void this.photo() }, "📷"),
      h("span", { id: "fps", class: "fps" }),
    );
    this.lastClockText = "";
    this.syncClock();
    this.gpu.setEnabled(store.settings.showGpu);
  }

  private refreshDock() {
    document.getElementById("btn-meeting")?.classList.toggle("live", !!this.g.meeting);
  }

  /** a snapshot of the room: everyone looks at the camera, flash, then save or share */
  async photo() {
    this.closeAll();
    const bs = this.g.brains().filter((b) => b.mode === "idle" && !b.away);
    for (const b of bs) b.waveHello(["Cheese~!", "✌", "Say AI~!", "📸"][(Math.random() * 4) | 0]);
    for (const n of ["3", "2", "1"]) {
      this.toast(n);
      await new Promise((r) => setTimeout(r, 650));
    }
    const flash = h("div", { class: "flash" });
    document.body.append(flash);
    setTimeout(() => flash.remove(), 600);
    let url = "";
    try {
      const canvas = this.g.app.renderer.extract.canvas(this.g.app.stage) as HTMLCanvasElement;
      // date stamp in the corner
      const c2 = document.createElement("canvas");
      c2.width = canvas.width;
      c2.height = canvas.height;
      const x = c2.getContext("2d")!;
      x.drawImage(canvas, 0, 0);
      const fs = Math.max(14, Math.round(c2.height / 40));
      x.font = `800 ${fs}px Nunito, sans-serif`;
      x.textAlign = "right";
      x.fillStyle = "rgba(255,255,255,0.92)";
      x.strokeStyle = "rgba(40,30,60,0.7)";
      x.lineWidth = fs / 5;
      const label = `AI-chan Room · ${new Date().toLocaleDateString()}`;
      x.strokeText(label, c2.width - fs, c2.height - fs);
      x.fillText(label, c2.width - fs, c2.height - fs);
      const blob: Blob | null = await new Promise((r) => c2.toBlob(r, "image/png"));
      if (!blob) throw new Error("no image");
      const file = new File([blob], `ai-chan-room-${Date.now()}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
      if (matchMedia("(pointer:coarse)").matches && nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "AI-chan Room" }).catch(() => {});
        return;
      }
      url = URL.createObjectURL(blob);
      const a = h("a", { href: url, download: file.name });
      document.body.append(a);
      a.click();
      a.remove();
      this.toast("📷 Photo saved");
    } catch {
      this.toast("Couldn't take the photo here.");
    } finally {
      if (url) setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }

  private timeIcon() {
    const t = store.settings.time;
    return t === "day" ? "☀️" : t === "night" ? "🌙" : "🕒";
  }

  private cycleTime() {
    const order: Settings["time"][] = ["auto", "day", "night"];
    const next = order[(order.indexOf(store.settings.time) + 1) % 3];
    store.set("time", next);
    this.toast(next === "auto" ? t("set.timeAuto") : next === "day" ? t("set.timeDay") : t("set.timeNight"));
  }

  refreshTopRight() {
    $("btn-time").textContent = this.timeIcon();
    $("btn-style").textContent = store.settings.style === "full" ? "🧍" : "🧸";
  }

  renderRoster() {
    const el = $("roster");
    this.syncAskTitle();
    el.replaceChildren(
      ...store.settings.roster.map((id) => {
        const c = CAST_BY_ID[id];
        const b = this.g.brainMap.get(id);
        const working = !!b?.task || [...this.g.tasks].some((t) => t.charId === id && t.state === "running");
        const key = store.hasKey(id);
        const ask = this.g.askingFor(id);
        return h(
          "button",
          {
            class: `chip${this.g.selected === id ? " sel" : ""}${ask ? " asking" : working ? " working" : ""}`,
            style: `--c:${c.color}`,
            title: ask ? `${c.name}: ${ask}` : `${c.name}${key ? "" : " (no key yet)"}`,
            onclick: () => {
              this.g.select(id);
              const b2 = this.g.brainMap.get(id);
              if (b2) this.g.centerOn(b2.a.x, b2.a.y);
            },
            ondblclick: () => this.openChat(id),
            oncontextmenu: (e: MouseEvent) => {
              e.preventDefault();
              this.openContextMenu({ kind: "char", id, x: e.clientX, y: e.clientY });
            },
          },
          h("img", { src: portraitUrl(id, working ? "serious" : "smile"), alt: "" }),
          h("span", { class: "nm" }, this.nameOf(id)),
          h("i", { class: `dot ${key ? "on" : "off"}` }),
          ask ? h("i", { class: "ask" }, "!") : "",
        );
      }),
    );
  }

  // ---------------------------------------------------------------- character card
  private nameOf(id: string) {
    const lang = store.settings.charNameLang === "auto" ? store.settings.lang : store.settings.charNameLang;
    return charName(id, lang);
  }

  renderCard(id: string | null) {
    const card = $("card");
    this.renderRoster();
    if (!id) {
      card.hidden = true;
      return;
    }
    const c = CAST_BY_ID[id];
    const key = store.hasKey(id);
    const status = this.cardStatus(id);
    card.replaceChildren(
      h("img", { class: "card-img", src: portraitUrl(id, "smile"), alt: "" }),
      h("div", { class: "card-body" }, h("b", { style: `color:${c.color}` }, this.nameOf(id)), h("small", { id: "card-status" }, status)),
      h(
        "div",
        { class: "card-btns" },
        this.g.askingFor(id) ? h("button", { class: "btn primary", onclick: () => this.answered(id) }, t("card.answered")) : "",
        key
          ? h("button", { class: "btn primary", onclick: () => this.openChat(id) }, t("card.giveTask"))
          : h("button", { class: "btn primary", onclick: () => this.openSettings("keys", id) }, t("card.settings")),
        h(
          "button",
          {
            class: "btn",
            "aria-haspopup": "menu",
            title: `${t("card.reward")} (${t("ctx.freeTag")})`,
            onclick: (e: MouseEvent) => {
              const btn = e.currentTarget as HTMLElement;
              const r = btn.getBoundingClientRect();
              this.openContextMenu({ kind: "char", id, x: r.left, y: r.top, sourceEl: btn });
            },
          },
          t("card.reward"),
        ),
        h("button", { class: "btn ghost", "aria-label": "Close", onclick: () => this.g.select(null) }, "✕"),
      ),
    );
    card.hidden = false;
  }

  private cardStatus(id: string) {
    const b = this.g.brainMap.get(id);
    const key = store.hasKey(id);
    const ask = this.g.askingFor(id);
    if (ask) return t("card.waiting", { msg: ask });
    if (b?.task) return this.chatStatus(id) || t("card.working");
    if (b?.mode === "meeting") return t("card.meeting");
    if (b?.away) return t("card.away");
    return key ? t("card.ready", { model: modelLabel(id) }) : t("card.noKey");
  }

  /** The player already answered in the agent's own window; agents only report again once the approved step ends. */
  private answered(id: string) {
    this.g.applyExternalStatus({ character: id, status: "working" });
    this.renderCard(id);
    void fetch(`${location.origin}/api/aichan/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ character: id, status: "working" }),
    }).catch(() => {});
  }

  // ---------------------------------------------------------------- chat
  openChat(id: string | undefined | null) {
    if (!id) return;
    this.closeModals();
    const was = this.chatId;
    this.chatId = id;
    $("chat").hidden = false;
    document.body.classList.add("chat-open");
    this.renderChat(was === id);
    this.updateInset();
    const b = this.g.brainMap.get(id);
    if (b) this.g.centerOn(b.a.x, b.a.y);
    // on phones, don't pop the keyboard up over the chat
    if (!matchMedia("(pointer:coarse)").matches) setTimeout(() => ($("chat-input") as HTMLTextAreaElement | null)?.focus(), 50);
  }

  closeChat() {
    $("chat").hidden = true;
    document.body.classList.remove("chat-open");
    this.chatId = null;
    this.updateInset();
  }

  /** move the room out from under the chat panel */
  private updateInset() {
    const el = $("chat");
    if (el.hidden) return this.g.setInset(0, 0);
    const r = el.getBoundingClientRect();
    if (r.width < window.innerWidth * 0.8) this.g.setInset(Math.max(0, window.innerWidth - r.left), 0);
    else this.g.setInset(0, Math.max(0, window.innerHeight - r.top));
  }

  private chatStatus(id: string): string {
    const b = this.g.brainMap.get(id);
    const tsk = this.liveTask.get(id);
    if (tsk && tsk.state === "running") {
      if (!b) return t("chat.notInRoom");
      if (b.mode === "meeting") return t("chat.afterMeeting");
      if (b.seated) return tsk.text ? t("chat.typing") : t("chat.thinking");
      return t("chat.heading");
    }
    if (tsk && tsk.state === "queued") return t("chat.queued");
    if (b?.task && b.task.state === "done") return t("chat.bringing");
    return "";
  }

  /** the status line under the chat (spinner, text, Stop) */
  private statusLine(id: string) {
    const status = this.chatStatus(id);
    const live = this.liveTask.get(id);
    const el = h("div", { class: status ? "chat-status" : "chat-status empty", id: "chat-status" });
    if (status) {
      el.append(h("span", { class: "spin" }), h("span", { class: "st-text" }, status));
      if (live && (live.state === "running" || live.state === "queued")) el.append(h("button", { class: "link", onclick: () => live.cancel() }, t("chat.stop")));
    }
    return el;
  }

  renderChat(keepDraft = true) {
    const id = this.chatId;
    if (!id) return;
    const old = document.getElementById("chat-input") as HTMLTextAreaElement | null;
    const draft = keepDraft && old && old.dataset.for === id ? old.value : "";
    const hadFocus = !!old && document.activeElement === old;
    const c = CAST_BY_ID[id];
    const key = store.hasKey(id);
    const panel = $("chat");
    const tabs = h(
      "div",
      { class: "chat-tabs" },
      ...store.settings.roster.map((rid) =>
        h(
          "button",
          { class: `tab-face${rid === id ? " on" : ""}`, title: CAST_BY_ID[rid].name, onclick: () => this.openChat(rid), style: `--c:${CAST_BY_ID[rid].color}` },
          h("img", { src: portraitUrl(rid, "smile"), alt: CAST_BY_ID[rid].name }),
        ),
      ),
    );
    const log = h("div", { class: "chat-log", id: "chat-log" });
    const entries = store.chat(id);
    if (!entries.length) {
      log.append(
        h(
          "div",
          { class: "msg them" },
          h("img", { class: "face", src: portraitUrl(id, "smile"), alt: "" }),
          h("div", { class: "bubble" }, key ? t("chat.hiReady", { name: this.nameOf(id) }) : t("chat.hiNoKey", { name: this.nameOf(id) })),
        ),
      );
    }
    for (const e of entries) {
      if (e.role === "user") log.append(h("div", { class: "msg me" }, h("div", { class: "bubble", html: renderMarkdown(e.content) })));
      else
        log.append(
          h(
            "div",
            { class: `msg them${e.error ? " err" : ""}` },
            h("img", { class: "face", src: portraitUrl(id, e.error ? (e.content === "Stopped." ? "calm" : "upset") : pickExpr(e.content)), alt: "" }),
            h("div", { class: e.content === "Stopped." ? "bubble stopped" : "bubble", html: e.error ? errorHtml(e.content) : renderMarkdown(e.content) }),
            !e.error && h("button", { class: "copy", title: "Copy", onclick: () => copy(e.content, this) }, "⧉"),
          ),
        );
    }
    const live = this.liveTask.get(id);
    if (live && live.state === "running") {
      log.append(
        h(
          "div",
          { class: "msg them live" },
          h("img", { class: "face", src: portraitUrl(id, "serious"), alt: "" }),
          h("div", { class: "bubble", id: "live-bubble", html: live.text ? renderMarkdown(live.text) : '<span class="dots"><i></i><i></i><i></i></span>' }),
        ),
      );
    }
    const input = h("textarea", {
      id: "chat-input",
      "data-for": id,
      rows: "2",
      placeholder: key ? t("chat.placeholder", { name: this.nameOf(id) }) : t("chat.placeholderNoKey"),
      disabled: !key,
      onkeydown: (e: KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          send();
        }
      },
    }) as HTMLTextAreaElement;
    input.value = draft;
    const send = () => {
      const v = input.value.trim();
      if (!v) return;
      const busy = this.liveTask.get(id);
      if (busy && (busy.state === "running" || busy.state === "queued")) {
        this.toast(t("chat.waitBusy"));
        return;
      }
      input.value = "";
      const tsk = this.g.giveTask(id, v);
      if (tsk) this.liveTask.set(id, tsk);
      this.renderChat(false);
    };
    panel.replaceChildren(
      h(
        "div",
        { class: "chat-head", style: `--c:${c.color}` },
        h("img", { src: portraitUrl(id, "smile"), alt: "" }),
        h("div", {}, h("b", {}, this.nameOf(id)), h("small", {}, key ? modelLabel(id) : t("chat.noKeyShort"))),
        h("span", { class: "grow" }),
        h(
          "button",
          {
            class: "icon-btn",
            title: t("chat.clearTip"),
            onclick: (e: Event) => {
              if (confirmInline(e.target as HTMLElement, t("chat.clearConfirm"))) {
                store.clearChat(id);
                this.renderChat();
              }
            },
          },
          "🧹",
        ),
        h("button", { class: "icon-btn", title: "Close", "aria-label": "Close chat", onclick: () => this.closeChat() }, "✕"),
      ),
      tabs,
      log,
      this.statusLine(id),
      !key
        ? h("div", { class: "nokey" }, t("chat.needsKey", { name: this.nameOf(id) }), h("button", { class: "btn primary", onclick: () => this.openSettings("keys", id) }, t("chat.addKeyBtn")))
        : "",
      h("div", { class: "chat-input" }, input, h("button", { class: "btn primary send", disabled: !key, onclick: send, "aria-label": "Send" }, "➤")),
    );
    log.scrollTop = log.scrollHeight;
    if (hadFocus) input.focus();
  }

  private onTask(t: Task) {
    if (t.meeting || t.external) return;
    if (t.state === "running" || t.state === "queued") this.liveTask.set(t.charId, t);
    if (t.state === "done" || t.state === "error") {
      if (this.liveTask.get(t.charId) === t) this.liveTask.delete(t.charId);
      this.renderRoster();
    }
    if (this.chatId === t.charId) {
      const bub = document.getElementById("live-bubble");
      if (bub && t.state === "running") {
        bub.innerHTML = t.text ? renderMarkdown(t.text) : bub.innerHTML;
        const log = $("chat-log");
        if (log.scrollHeight - log.scrollTop - log.clientHeight < 160) log.scrollTop = log.scrollHeight;
        this.tickStatus();
      } else this.renderChat();
    }
  }

  tickStatus() {
    // refresh walking/typing status text in the open chat, and the character card
    if (this.chatId) {
      this.g.keepInView(this.chatId);
      const st = document.getElementById("chat-status");
      const want = this.chatStatus(this.chatId);
      const txt = st?.querySelector(".st-text");
      if (st && (!!want !== !st.classList.contains("empty") || (txt && txt.textContent !== want))) {
        if (want && txt) txt.textContent = want;
        else st.replaceWith(this.statusLine(this.chatId));
      }
    }
    if (this.g.selected) {
      const cs = document.getElementById("card-status");
      const want = this.cardStatus(this.g.selected);
      if (cs && cs.textContent !== want) this.renderCard(this.g.selected);
    }
  }

  // ---------------------------------------------------------------- ask everyone
  private meetingIds: string[] = [];
  private meetingQ = "";
  private meetingMode: "parallel" | "roundtable" = "roundtable";
  private meetingHidden = false;
  private meetingRaf = 0;
  private meetingCols = new Map<string, { body: HTMLElement; small: HTMLElement; img: HTMLImageElement; copy: HTMLElement; shown: string }>();
  private meetingSummaryEl: { body: HTMLElement; small: HTMLElement; img: HTMLImageElement; copy: HTMLElement; shown: string } | null = null;
  private meetingDiscussBtn: HTMLButtonElement | null = null;
  private meetingSummarizeBtn: HTMLButtonElement | null = null;
  private meetingFollowInput: HTMLInputElement | null = null;
  private meetingFollowBtn: HTMLButtonElement | null = null;
  private meetingEndBtn: HTMLElement | null = null;
  private meetingEndTimer = 0;

  openMeeting() {
    // a meeting is still going: show its answers again
    if (this.g.meeting) {
      this.closeChat();
      this.meetingHidden = false;
      this.buildMeetingResults();
      return;
    }
    this.closeAll();
    const m = $("meeting");
    const roster = store.settings.roster;
    if (!roster.length) return this.toast("Nobody is in the room. Add characters in Settings → Characters.", () => this.openSettings("cast"));

    let chosenChair = this.g.pickMeetingChair(roster);
    const descEl = h("p", { class: "muted" }, this.meetingMode === "roundtable" ? t("meet.descRoundtable") : t("meet.desc"));
    const chairHint = h("span", { class: "meet-chair-hint" });
    const chairBtns = new Map<string, HTMLButtonElement>();
    const checkboxes = new Map<string, HTMLInputElement>();

    const syncChairButtons = () => {
      const activeKeyed = roster.filter((id) => checkboxes.get(id)?.checked && store.hasKey(id));
      if (!chosenChair || !activeKeyed.includes(chosenChair)) {
        chosenChair = this.g.pickMeetingChair(activeKeyed);
      }
      for (const [id, btn] of chairBtns) {
        const show = this.meetingMode === "roundtable" && !!checkboxes.get(id)?.checked && store.hasKey(id);
        btn.hidden = !show;
        btn.classList.toggle("on", id === chosenChair);
      }
      const showHint = this.meetingMode === "roundtable" && !!chosenChair;
      chairHint.style.visibility = showHint ? "visible" : "hidden";
      if (showHint && chosenChair) {
        chairHint.textContent = t("meet.chairHint", { name: CAST_BY_ID[chosenChair]?.name ?? chosenChair });
      }
    };

    const btnPar = h("button", { type: "button", class: this.meetingMode === "parallel" ? "on" : "" }, t("meet.modeParallel"));
    const btnRnd = h("button", { type: "button", class: this.meetingMode === "roundtable" ? "on" : "" }, t("meet.modeRoundtable"));
    const setMode = (mode: "parallel" | "roundtable") => {
      this.meetingMode = mode;
      btnPar.classList.toggle("on", mode === "parallel");
      btnRnd.classList.toggle("on", mode === "roundtable");
      descEl.textContent = mode === "roundtable" ? t("meet.descRoundtable") : t("meet.desc");
      syncChairButtons();
    };
    btnPar.onclick = () => setMode("parallel");
    btnRnd.onclick = () => setMode("roundtable");

    const checks = roster.map((id) => {
      const key = store.hasKey(id);
      const cb = h("input", { type: "checkbox", checked: true, value: id, onchange: () => syncChairButtons() }) as HTMLInputElement;
      checkboxes.set(id, cb);
      const chairBtn = h(
        "button",
        {
          type: "button",
          class: "pick-chair",
          title: t("meet.chairTip"),
          onclick: (e: Event) => {
            e.preventDefault();
            e.stopPropagation();
            chosenChair = id;
            syncChairButtons();
          },
        },
        "👑",
      ) as HTMLButtonElement;
      chairBtns.set(id, chairBtn);
      return h(
        "label",
        { class: "pick", style: `--c:${CAST_BY_ID[id].color}` },
        cb,
        h("img", { src: portraitUrl(id, "smile"), alt: "" }),
        h("span", {}, CAST_BY_ID[id].name, h("small", {}, key ? t("meet.willAnswer") : t("meet.listens"))),
        chairBtn,
      );
    });
    syncChairButtons();

    const q = h("textarea", { rows: "3", placeholder: t("meet.placeholder") }) as HTMLTextAreaElement;
    m.replaceChildren(
      h(
        "div",
        { class: "modal-card wide" },
        h("div", { class: "modal-head" }, h("b", {}, t("meet.title")), h("span", { class: "grow" }), h("button", { class: "icon-btn", onclick: () => (m.hidden = true), "aria-label": "Close" }, "✕")),
        h("div", { class: "meet-mode-row" }, h("div", { class: "seg meet-mode-seg" }, btnPar, btnRnd)),
        descEl,
        q,
        h("div", { class: "picks" }, ...checks),
        h(
          "div",
          { class: "meet-foot" },
          chairHint,
          h(
            "button",
            {
              class: "btn primary",
              onclick: () => {
                const ids = checks.map((c) => c.querySelector("input")!).filter((i) => i.checked).map((i) => i.value);
                if (!q.value.trim() || !ids.length) return;
                this.meetingIds = ids;
                this.meetingQ = q.value.trim();
                this.meetingHidden = false;
                this.g.startMeeting(this.meetingQ, ids, { mode: this.meetingMode, chairId: chosenChair });
                this.refreshDock();
                this.buildMeetingResults();
              },
            },
            t("meet.start"),
          ),
        ),
      ),
    );
    m.hidden = false;
    if (!matchMedia("(pointer:coarse)").matches) setTimeout(() => q.focus(), 50);
  }

  /** the answers side by side across rounds + pinned Final Result card */
  private buildMeetingResults() {
    const s = this.g.meeting;
    const m = $("meeting");
    if (!s) return;
    this.meetingCols.clear();
    this.meetingSummaryEl = null;

    const keyedIds = s.ids.filter((id) => store.hasKey(id));
    const chairBar =
      keyedIds.length > 0
        ? h(
            "div",
            { class: "meet-chair-bar" },
            h("span", {}, `${t("meet.chair")}:`),
            ...keyedIds.map((id) =>
              h(
                "button",
                {
                  type: "button",
                  class: `meet-chair-pill${s.chairId === id ? " on" : ""}`,
                  title: t("meet.chairTip"),
                  onclick: () => this.g.setMeetingChair(id),
                },
                h("img", { src: portraitUrl(id, "smile"), alt: "" }),
                CAST_BY_ID[id].name,
              ),
            ),
          )
        : null;

    const scrollKids: HTMLElement[] = [];

    // Pinned Final Result card (when summarizing or finished)
    if (s.summary) {
      const cid = s.summary.chairId;
      const c = CAST_BY_ID[cid];
      const img = h("img", { src: portraitUrl(cid, "serious"), alt: "" }) as HTMLImageElement;
      const small = h("small", {}, "");
      const body = h("div", { class: "md" });
      const copy = h("button", { class: "link", hidden: true, onclick: () => copy2(s.summary?.task.text ?? "", this) }, t("chat.copy"));
      this.meetingSummaryEl = { body, small, img, copy, shown: "\u0000" };
      scrollKids.push(
        h(
          "div",
          { class: "meet-summary", style: `--c:${c.color}` },
          h("div", { class: "answer-head" }, img, h("span", { class: "meet-badge" }, t("meet.finalResult")), h("b", {}, `👑 ${c.name}`), small),
          body,
          copy,
        ),
      );
    }

    // Render rounds (latest round first if multiple? Chronological Round 1 -> Round 2 reads like a real conversation!)
    s.rounds.forEach((round, rIdx) => {
      if (s.rounds.length > 1 || s.mode === "roundtable" || s.summary) {
        const label = rIdx === 0 ? t("meet.roundInitial") : t("meet.roundDiscuss", { n: rIdx + 1 });
        scrollKids.push(h("div", { class: "meet-round-head" }, label));
      }
      if (round.userNote) {
        scrollKids.push(h("div", { class: "meet-user-note" }, h("b", {}, `🧑 ${t("meet.userNote")}:`), round.userNote));
      }
      const cols = s.ids.map((id) => {
        const c = CAST_BY_ID[id];
        const img = h("img", { src: portraitUrl(id, "serious"), alt: "" }) as HTMLImageElement;
        const small = h("small", {}, "");
        const body = h("div", { class: "md" });
        const key = `${rIdx}:${id}`;
        const copy = h("button", { class: "link", hidden: true, onclick: () => copy2(round.tasks.get(id)?.text ?? "", this) }, t("chat.copy"));
        this.meetingCols.set(key, { body, small, img, copy, shown: "\u0000" });
        return h("div", { class: "answer", style: `--c:${c.color}` }, h("div", { class: "answer-head" }, img, h("b", {}, s.chairId === id ? `👑 ${c.name}` : c.name), small), body, copy);
      });
      scrollKids.push(h("div", { class: "answers" }, ...cols));
    });

    this.meetingDiscussBtn =
      keyedIds.length >= 2
        ? (h(
            "button",
            {
              class: "btn",
              onclick: () => {
                if (this.g.meeting) this.g.meeting.autoFlow = false;
                this.g.runMeetingDiscussionRound();
              },
            },
            s.rounds.length > 1 ? t("meet.anotherRound") : t("meet.discuss"),
          ) as HTMLButtonElement)
        : null;

    this.meetingSummarizeBtn =
      keyedIds.length >= 1
        ? (h(
            "button",
            {
              class: "btn",
              onclick: () => {
                if (this.g.meeting) this.g.meeting.autoFlow = false;
                this.g.runMeetingSummary();
              },
            },
            s.summary ? t("meet.resummarize") : t("meet.summarize"),
          ) as HTMLButtonElement)
        : null;

    this.meetingEndBtn = h("button", { class: "btn primary", onclick: () => this.endMeeting() }, t("meet.stop"));

    const sendFollowUp = () => {
      const txt = this.meetingFollowInput?.value.trim() ?? "";
      if (!txt) return;
      if (this.meetingFollowInput) this.meetingFollowInput.value = "";
      this.g.runMeetingDiscussionRound(txt, true);
    };

    this.meetingFollowInput =
      keyedIds.length >= 1
        ? (h("input", {
            type: "text",
            placeholder: t("meet.followPlaceholder"),
            onkeydown: (e: KeyboardEvent) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendFollowUp();
              }
            },
          }) as HTMLInputElement)
        : null;
    this.meetingFollowBtn =
      keyedIds.length >= 1
        ? (h("button", { type: "button", class: "btn primary", onclick: sendFollowUp }, t("meet.followSend")) as HTMLButtonElement)
        : null;

    m.replaceChildren(
      h(
        "div",
        { class: "modal-card full" },
        h("div", { class: "modal-head" }, h("b", { class: "q" }, s.mode === "roundtable" ? "💬 " : "🗳️ ", this.meetingQ), h("span", { class: "grow" }), h("button", { class: "icon-btn", "aria-label": "Close", onclick: () => this.endMeeting() }, "✕")),
        ...(chairBar ? [chairBar] : []),
        h("div", { class: "meet-scroll" }, ...scrollKids),
        ...(this.meetingFollowInput && this.meetingFollowBtn ? [h("div", { class: "meet-followup" }, this.meetingFollowInput, this.meetingFollowBtn)] : []),
        h(
          "div",
          { class: "row end" },
          h("button", { class: "btn", onclick: () => this.watchMeeting() }, t("meet.watch")),
          ...(this.meetingDiscussBtn ? [this.meetingDiscussBtn] : []),
          ...(this.meetingSummarizeBtn ? [this.meetingSummarizeBtn] : []),
          this.meetingEndBtn,
        ),
      ),
    );
    m.hidden = false;
    this.updateMeetingResults();
  }

  private scheduleMeetingUpdate() {
    if (this.meetingRaf) return;
    this.meetingRaf = requestAnimationFrame(() => {
      this.meetingRaf = 0;
      this.updateMeetingResults();
    });
  }

  private updateMeetingResults() {
    const s = this.g.meeting;
    if (!s) return;
    const busy = this.g.isMeetingBusy(s);
    const allDone = !busy && !s.autoFlow;
    if (allDone && this.meetingHidden) this.autoEndMeeting();
    if (this.meetingHidden || $("meeting").hidden) return;

    // Update Summary card
    if (s.summary && this.meetingSummaryEl) {
      const tsk = s.summary.task;
      const cid = s.summary.chairId;
      const key = `${tsk.state}:${tsk.text.length}`;
      if (key !== this.meetingSummaryEl.shown) {
        this.meetingSummaryEl.shown = key;
        if (tsk.state === "error") this.meetingSummaryEl.body.innerHTML = `<div class="err">${errorHtml(tsk.cancelled ? t("chat.stop") : tsk.error)}</div>`;
        else this.meetingSummaryEl.body.innerHTML = tsk.text ? renderMarkdown(tsk.text) : '<span class="dots"><i></i><i></i><i></i></span>';
        this.meetingSummaryEl.small.textContent = tsk.state === "done" ? t("meet.done") : tsk.state === "error" ? (tsk.cancelled ? t("chat.stop") : "error") : t("meet.synthesizing");
        const expr = tsk.state === "done" ? "smile" : tsk.state === "error" ? "upset" : "serious";
        if (!this.meetingSummaryEl.img.src.endsWith(portraitUrl(cid, expr))) this.meetingSummaryEl.img.src = portraitUrl(cid, expr);
        this.meetingSummaryEl.copy.hidden = tsk.state !== "done";
      }
    }

    // Update every round's participant cards
    s.rounds.forEach((round, rIdx) => {
      for (const id of s.ids) {
        const col = this.meetingCols.get(`${rIdx}:${id}`);
        if (!col) continue;
        const tsk = round.tasks.get(id) ?? null;
        const key = !tsk ? "none" : `${tsk.state}:${tsk.text.length}`;
        if (key === col.shown) continue;
        col.shown = key;
        if (!tsk) col.body.innerHTML = `<div class="muted">${t("meet.listens")}</div>`;
        else if (tsk.state === "error") col.body.innerHTML = `<div class="err">${errorHtml(tsk.error === "NO_KEY" ? "No key." : tsk.cancelled ? t("chat.stop") : tsk.error)}</div>`;
        else col.body.innerHTML = tsk.text ? renderMarkdown(tsk.text) : '<span class="dots"><i></i><i></i><i></i></span>';
        col.small.textContent = tsk ? (tsk.state === "done" ? t("meet.done") : tsk.state === "error" ? (tsk.cancelled ? t("chat.stop") : "error") : t("meet.thinking")) : "";
        const expr = tsk?.state === "done" ? "smile" : tsk?.state === "error" ? "upset" : "serious";
        if (!col.img.src.endsWith(portraitUrl(id, expr))) col.img.src = portraitUrl(id, expr);
        col.copy.hidden = tsk?.state !== "done";
      }
    });

    const hasAnyAnswer = s.rounds.some((r) => [...r.tasks.values()].some((t) => t && t.state === "done" && t.text.trim()));
    if (this.meetingDiscussBtn) this.meetingDiscussBtn.disabled = busy || !hasAnyAnswer;
    if (this.meetingSummarizeBtn) this.meetingSummarizeBtn.disabled = busy || !hasAnyAnswer;
    if (this.meetingFollowInput) this.meetingFollowInput.disabled = busy || !hasAnyAnswer;
    if (this.meetingFollowBtn) this.meetingFollowBtn.disabled = busy || !hasAnyAnswer;
    if (this.meetingEndBtn) this.meetingEndBtn.textContent = allDone ? t("meet.end") : t("meet.stop");
  }

  /** hide the answers and look at the meeting table; Ask all brings them back */
  private watchMeeting() {
    this.meetingHidden = true;
    $("meeting").hidden = true;
    const table = this.g.furniture.find((f) => f.type === "meeting_table");
    if (table) this.g.centerOn(table.data.x, table.data.y);
    this.toast("Tap Ask all to see the answers again.");
    this.updateMeetingResults();
  }

  /** once every answer is in and nobody is reading them, everyone goes back to what they were doing */
  private autoEndMeeting() {
    if (this.meetingEndTimer) return;
    const s = this.g.meeting;
    this.meetingEndTimer = window.setTimeout(() => {
      this.meetingEndTimer = 0;
      if (this.g.meeting === s && this.meetingHidden) this.g.endMeeting();
    }, 25000);
  }

  private endMeeting() {
    this.g.endMeeting();
    $("meeting").hidden = true;
    this.meetingHidden = false;
    this.refreshDock();
  }

  // ---------------------------------------------------------------- edit mode
  toggleEdit(on: boolean) {
    this.closeFurnMenu();
    this.closeAll();
    this.g.select(null);
    this.g.setEditMode(on);
    document.body.classList.toggle("editing", on);
    this.renderEditBar(null);
  }

  private closeFurnMenu() {
    const m = document.getElementById("furn-menu") as (HTMLElement & { hidePopover?: () => void }) | null;
    if (!m) return;
    if (typeof m.hidePopover === "function" && m.matches(":popover-open")) {
      try {
        m.hidePopover();
      } catch {}
    }
    if (!Object.hasOwn(HTMLElement.prototype, "popover")) m.hidden = true;
  }

  private openFurnMenu(btn: HTMLElement, items: string[]) {
    const m = document.getElementById("furn-menu") as (HTMLElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!m) return;
    if (typeof m.hidePopover === "function" && m.matches(":popover-open")) {
      this.closeFurnMenu();
      return;
    }
    const icons: Record<string, string> = {
      desk: "🖥️",
      bed: "🛏️",
      bed_pink: "🎀",
      bed_blue: "☁️",
      bed_cat: "🐱",
      mat: "🛌",
      sofa: "🛋️",
      beanbag: "🫘",
      bookshelf: "📚",
      whiteboard: "📋",
      plant: "🪴",
      big_plant: "🌿",
      large_plant: "🌿",
      floor_lamp: "💡",
      aquarium: "🐠",
      small_bookcase: "📻",
      record_shelf: "📻",
      side_table: "🍵",
      snack_table: "🍵",
      rug: "🧶",
      coat_rack: "🧥",
      meeting_table: "🪑",
    };
    const labelOf = (k: string) => {
      const tr = t(`furn.${k}`);
      return tr !== `furn.${k}` ? tr : specFor(k).label;
    };
    m.replaceChildren(
      h("div", { class: "furn-head" }, t("edit.add")),
      h(
        "div",
        { class: "furn-grid" },
        ...items.map((k) =>
          h(
            "button",
            {
              type: "button",
              class: "furn-item",
              role: "menuitem",
              onclick: () => {
                this.g.addFurniture(k);
                this.closeFurnMenu();
              },
            },
            h("span", { class: "furn-ico" }, icons[k] ?? "🪑"),
            h("span", { class: "furn-lbl" }, labelOf(k)),
          ),
        ),
      ),
    );
    if (typeof m.showPopover === "function") m.showPopover();
    else m.hidden = false;
    const br = btn.getBoundingClientRect();
    const mr = m.getBoundingClientRect();
    const pad = 10;
    const left = Math.min(Math.max(pad, br.left + br.width / 2 - mr.width / 2), Math.max(pad, window.innerWidth - mr.width - pad));
    const top = Math.max(pad, br.top - mr.height - 10);
    m.style.left = `${left}px`;
    m.style.top = `${top}px`;
  }

  private renderEditBar(f: Furniture | null) {
    const bar = $("edit-bar");
    if (!this.g.editMode) {
      bar.hidden = true;
      return;
    }
    const items = ["desk", ...Object.keys(this.g.sheet?.items ?? {}).filter((k) => !["work_table", "chair", "desktop_pc", "laptop", "drink"].includes(k))];
    const add = h(
      "button",
      {
        type: "button",
        class: "btn furn-add-btn",
        "aria-haspopup": "menu",
        onclick: (e: MouseEvent) => this.openFurnMenu(e.currentTarget as HTMLElement, items),
      },
      t("edit.add"),
      h("span", { class: "furn-caret" }, "▴"),
    );
    bar.replaceChildren(
      h("b", {}, f ? `✎ ${specFor(f.type).label}` : t("edit.title")),
      h("small", { class: "muted" }, f ? t("edit.drag") : t("edit.tap")),
      add,
      f
        ? h(
            "button",
            { class: "btn", onclick: () => this.g.rotateSelected(), title: t("edit.rotate") },
            `${t("edit.rotate")} (${[t("edit.front"), t("edit.left"), t("edit.back"), t("edit.right")][((f.data.rot % 4) + 4) % 4]})`,
          )
        : "",
      f?.type === "desk" ? h("button", { class: "btn", onclick: () => this.g.swapDevice() }, f.data.device === "laptop" ? t("edit.usePc") : t("edit.useLaptop")) : "",
      f ? h("button", { class: "btn danger", onclick: () => this.g.removeSelected() }, t("edit.remove")) : "",
      h("button", {
        class: "btn",
        onclick: (e: Event) => {
          if (confirmInline(e.target as HTMLElement, t("edit.resetConfirm"))) this.g.resetLayout();
        },
      }, t("edit.reset")),
      h("button", { class: "btn primary", onclick: () => this.toggleEdit(false) }, t("edit.done")),
    );
    bar.hidden = false;
  }

  // ---------------------------------------------------------------- settings
  openSettings(tab?: string, keyFor?: string) {
    this.closeAll();
    if (tab) this.settingsTab = tab;
    if (keyFor) this.keyOpen = keyFor;
    $("settings").hidden = false;
    this.renderSettings();
  }

  renderSettings() {
    const m = $("settings");
    const tabs: [string, string][] = [
      ["look", t("settings.tab.look")],
      ["cast", t("settings.tab.cast")],
      ["keys", t("settings.tab.keys")],
      ["room", t("settings.tab.room")],
      ["break", t("settings.tab.break")],
      ["about", t("settings.tab.about")],
    ];
    const body = h("div", { class: "set-body" });
    if (this.settingsTab === "look") this.lookTab(body);
    else if (this.settingsTab === "cast") this.castTab(body);
    else if (this.settingsTab === "keys") this.keysTab(body);
    else if (this.settingsTab === "room") this.roomTab(body);
    else if (this.settingsTab === "break") this.breakTab(body);
    else this.aboutTab(body);
    m.replaceChildren(
      h(
        "div",
        { class: "modal-card settings" },
        h("div", { class: "modal-head" }, h("b", {}, t("settings.title")), h("span", { class: "grow" }), h("button", { class: "icon-btn", "aria-label": "Close settings", onclick: () => (m.hidden = true) }, "✕")),
        h(
          "div",
          { class: "set-tabs" },
          ...tabs.map(([id, label]) =>
            h("button", { class: `set-tab${this.settingsTab === id ? " on" : ""}`, onclick: () => ((this.settingsTab = id), this.renderSettings()) }, label),
          ),
        ),
        body,
      ),
    );
  }

  private seg<K extends keyof Settings>(label: string, key: K, options: [Settings[K], string][], help?: string) {
    const cur = store.settings[key];
    return h(
      "div",
      { class: "set-row" },
      h("div", { class: "set-label" }, label, help ? h("small", {}, help) : null),
      h(
        "div",
        { class: "seg" },
        ...options.map(([v, l]) =>
          h("button", { class: JSON.stringify(cur) === JSON.stringify(v) ? "on" : "", onclick: () => (store.set(key, v), this.renderSettings()) }, l),
        ),
      ),
    );
  }

  private toggle(label: string, key: keyof Settings, help?: string) {
    const cur = !!store.settings[key];
    return h(
      "div",
      { class: "set-row" },
      h("div", { class: "set-label" }, label, help ? h("small", {}, help) : null),
      h("button", { class: `switch${cur ? " on" : ""}`, role: "switch", "aria-checked": String(cur), "aria-label": label, onclick: () => (store.set(key, !cur as never), this.renderSettings()) }, h("i")),
    );
  }

  private lookTab(b: HTMLElement) {
    const langSel = h(
      "select",
      {
        "aria-label": t("settings.language"),
        onchange: (e: Event) => {
          store.set("lang", (e.target as HTMLSelectElement).value as Lang);
          this.buildDock();
          this.buildMusicBar();
          this.syncRadioUi();
          this.renderSettings();
        },
      },
      ...LANG_LIST.map((l) => h("option", { value: l.id, selected: l.id === store.settings.lang }, l.label)),
    );
    b.append(
      h("div", { class: "set-row" }, h("div", { class: "set-label" }, t("set.language")), langSel),
      this.seg(t("set.style"), "style", [["full", t("set.tall")], ["chibi", t("set.chibi")]]),
      this.seg(t("set.time"), "time", [["auto", t("set.timeAuto")], ["day", t("set.timeDay")], ["night", t("set.timeNight")]]),
      this.seg(t("set.size"), "size", [[0.78, t("set.small")], [0.9, t("set.normal")], [1, t("set.big")]]),
      this.seg(t("set.uiScale"), "uiScale", [[0.85, t("set.small")], [1, t("set.normal")], [1.15, t("set.big")]]),
      this.seg(t("set.view"), "view", [["fill", t("set.viewFill")], ["whole", t("set.viewWhole")]], t("set.viewHelp")),
      this.toggle(t("set.nameTags"), "nameTags"),
      this.toggle(t("set.chatter"), "chatter", t("set.chatterHelp")),
      this.toggle(t("set.windowFx"), "windowFx", t("set.windowFxHelp")),
      this.seg(t("set.weather"), "weather", [["auto", t("set.wAuto")], ["clear", t("set.wClear")], ["rain", t("set.wRain")], ["snow", t("set.wSnow")], ["petals", t("set.wPetals")]]),
      this.toggle(t("set.sounds"), "sounds", t("set.soundsHelp")),
      this.slider(t("set.volume"), "volume"),
      this.toggle(t("set.music"), "music", t("set.musicHelp")),
      this.toggle(t("set.notify"), "notify", t("set.notifyHelp")),
      this.toggle(t("set.battery"), "batterySaver", t("set.batteryHelp")),
      this.toggle(t("set.reduceMotion"), "reduceMotion", t("set.reduceMotionHelp")),
      this.toggle(t("set.clock"), "showClock"),
      this.toggle(t("set.gpu"), "showGpu", t("set.gpuHelp")),
      this.toggle(t("set.fps"), "showFps"),
    );
  }

  private breakTab(b: HTMLElement) {
    const minsRow = (label: string, key: "breakIntervalMin" | "breakDurationMin", presets: number[], min: number, max: number) => {
      const cur = store.settings[key];
      const isCustom = !presets.includes(cur);
      const inp = h("input", {
        type: "number",
        min: String(min),
        max: String(max),
        value: String(cur),
        class: "seg-num-input",
        "aria-label": `${label} (${t("break.minUnit")})`,
        onchange: (e: Event) => {
          const n = Math.max(min, Math.min(max, Math.round(Number((e.target as HTMLInputElement).value) || cur)));
          store.set(key, n);
          this.renderSettings();
        },
      });
      return h(
        "div",
        { class: "set-row" },
        h("div", { class: "set-label" }, label),
        h(
          "div",
          { class: "seg" },
          ...presets.map((v) =>
            h("button", { type: "button", class: cur === v ? "on" : "", onclick: () => (store.set(key, v), this.renderSettings()) }, `${v}${t("break.minUnit")}`),
          ),
          h("label", { class: `seg-custom${isCustom ? " on" : ""}`, title: label }, "✎", inp, h("span", { class: "seg-unit" }, t("break.minUnit"))),
        ),
      );
    };
    b.append(
      this.toggle(t("break.enable"), "breakEnabled", t("break.enableHelp")),
      minsRow(t("break.interval"), "breakIntervalMin", [20, 30, 45, 60], 1, 240),
      minsRow(t("break.duration"), "breakDurationMin", [2, 5, 10], 1, 60),
      h(
        "div",
        { class: "note", style: "display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:8px" },
        h("b", {}, `${this.breakMode === "break" ? "🌿" : "☕"} ${this.fmtClock(this.breakLeftSec)}`),
        h(
          "div",
          { class: "row" },
          h("button", { class: "btn primary", onclick: () => (this.closeModals(), this.startBreakNow()) }, t("break.startNow")),
          h(
            "button",
            {
              class: "btn",
              onclick: () => {
                this.breakPaused = !this.breakPaused;
                this.syncBreakPill();
                this.renderSettings();
              },
            },
            this.breakPaused ? t("break.resume") : t("break.pause"),
          ),
          h("button", { class: "btn", onclick: () => (this.resetBreakTimer(), this.renderSettings()) }, t("break.reset")),
        ),
      ),
    );
  }

  private slider(label: string, key: "volume") {
    const inp = h("input", {
      type: "range",
      min: "0",
      max: "1",
      step: "0.05",
      value: String(store.settings[key]),
      "aria-label": label,
      onchange: (e: Event) => store.set(key, Number((e.target as HTMLInputElement).value)),
    });
    return h("div", { class: "set-row" }, h("div", { class: "set-label" }, label), inp);
  }

  private textSetting(label: string, key: "catName", max: number) {
    const inp = h("input", {
      type: "text",
      value: store.settings[key],
      maxlength: String(max),
      "aria-label": label,
      onchange: (e: Event) => store.set(key, (e.target as HTMLInputElement).value.trim().slice(0, max) || "Mochi"),
    });
    return h("div", { class: "set-row" }, h("div", { class: "set-label" }, label), inp);
  }

  private castTab(b: HTMLElement) {
    const roster = new Set(store.settings.roster);
    const grid = h(
      "div",
      { class: "cast-grid" },
      ...CAST.map((c) => {
        const on = roster.has(c.id);
        return h(
          "button",
          {
            class: `cast-card${on ? " on" : ""}`,
            style: `--c:${c.color}`,
            onclick: () => {
              const r = store.settings.roster.filter((x) => x !== c.id);
              if (!on) r.push(c.id);
              store.set("roster", CAST.map((m) => m.id).filter((id) => r.includes(id)));
              this.renderSettings();
            },
          },
          h("img", { src: portraitUrl(c.id, on ? "smile" : "calm"), alt: "" }),
          h("b", {}, this.nameOf(c.id)),
          h("small", {}, store.hasKey(c.id) ? t("cast.keyAdded") : t("cast.noKey")),
          h("i", { class: "tick" }, on ? "✓" : "+"),
        );
      }),
    );
    const nameLangSel = h(
      "select",
      {
        "aria-label": t("cast.nameLang"),
        onchange: (e: Event) => {
          store.set("charNameLang", (e.target as HTMLSelectElement).value as "auto" | Lang);
          this.g.refreshNames();
          this.renderRoster();
          if (this.g.selected) this.renderCard(this.g.selected);
          this.renderSettings();
        },
      },
      h("option", { value: "auto", selected: store.settings.charNameLang === "auto" }, t("cast.followUi")),
      ...LANG_LIST.map((l) => h("option", { value: l.id, selected: store.settings.charNameLang === l.id }, l.label)),
    );
    b.append(
      h("p", { class: "muted" }, t("cast.desc")),
      h("div", { class: "set-row" }, h("div", { class: "set-label" }, t("cast.nameLang")), nameLangSel),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: () => (store.set("roster", [...MAIN_FOUR]), this.renderSettings()) }, t("cast.main4")), h("button", { class: "btn", onclick: () => (store.set("roster", CAST.map((c) => c.id)), this.renderSettings()) }, t("cast.everyone"))),
      grid,
      this.seg(t("cast.face2"), "face2", [["off", t("cast.off")], ["sometimes", t("cast.sometimes")], ["always", t("cast.always")]]),
      this.seg(t("cast.voice"), "voice", [["off", t("cast.plain")], ["light", t("cast.light")], ["strong", t("cast.strong")]]),
      this.seg(t("cast.activity"), "activity", [["calm", t("cast.calm")], ["normal", t("set.normal")], ["lively", t("cast.lively")]]),
      this.seg(t("cast.speed"), "speed", [["slow", t("cast.slow")], ["normal", t("set.normal")], ["fast", t("cast.fast")]]),
      this.toggle(t("cast.pet"), "pet"),
      this.seg(t("cast.petType"), "petType", [
        ["cat", t("pet.cat")],
        ["shiba", t("pet.shiba")],
        ["bunny", t("pet.bunny")],
        ["fox", t("pet.fox")],
        ["penguin", t("pet.penguin")],
      ]),
      this.textSetting(t("cast.catName"), "catName", 20),
    );
  }

  private keysTab(b: HTMLElement) {
    if (DEMO) {
      b.append(
        h(
          "div",
          { class: "note demo-banner" },
          h("b", {}, t("keys.demoHead")),
          h("br"),
          h("span", {}, t("keys.demoBody")),
        ),
      );
    }
    const wrap = DEMO ? h("div", { class: "demo-disabled", "aria-disabled": "true", inert: true }) : b;
    if (DEMO) b.append(wrap);
    const proxy = proxyAvailable();
    wrap.append(
      h(
        "div",
        { class: "note" },
        h("b", {}, t("keys.noteHead")),
        t("keys.noteBody"),
        h("br"),
        proxy
          ? h("span", { class: "ok" }, t("keys.proxyOn"))
          : h("span", {}, t("keys.proxyOff")),
      ),
    );
    if (proxy) wrap.append(this.toggle(t("keys.useProxy"), "useProxy"));
    const mcpSnippet = JSON.stringify(
      {
        mcpServers: {
          "ai-chan-room": {
            url: `${location.origin}/mcp`,
          },
        },
      },
      null,
      2,
    );
    const cliBadges = [
      bridgeState.clis.agy ? "Antigravity (agy)" : null,
      bridgeState.clis.claude ? "Claude Code (claude)" : null,
      bridgeState.clis.codex ? "ChatGPT Codex (codex)" : null,
    ].filter(Boolean);
    const linkDetectedClis = (onlyMissing: boolean) => {
      const links: [string, boolean, KeyConfig][] = [
        ["gemini", bridgeState.clis.agy, { preset: "agy_cli", baseUrl: "agy", model: "", key: "" }],
        ["claude", bridgeState.clis.claude, { preset: "claude_cli", baseUrl: "claude", model: "sonnet", key: "" }],
        ["gpt", bridgeState.clis.codex, { preset: "codex_cli", baseUrl: "codex", model: "", key: "" }],
      ];
      for (const [id, found, cfg] of links) if (found && !(onlyMissing && store.hasKey(id))) store.setKey(id, cfg);
      this.renderRoster();
    };
    const toggleHook = async (target: "agy" | "claude" | "codex" | "all", label: string) => {
      const action = target === "all" ? "install" : bridgeState.hooks[target] && !bridgeState.hooksStale[target] ? "remove" : "install";
      try {
        const r = await fetch(`${location.origin}/api/aichan/hook`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target, action }),
        });
        const data = await r.json();
        if (!r.ok || !data.ok) throw new Error(data.error || "Failed");
        if (data.hooks) bridgeState.hooks = data.hooks;
        if (data.hooksStale) bridgeState.hooksStale = data.hooksStale;
        if (target === "all") linkDetectedClis(true);
        this.renderSettings();
        if (target === "all") {
          const list = Array.isArray(data.installed) && data.installed.length ? data.installed.join(", ") : "none";
          this.toast(`✓ Hooks connected: ${list}`);
        } else {
          this.toast(action === "install" ? `✓ ${label} Hook installed (${data.file})` : `${label} Hook removed`);
        }
        const codexNow = target === "codex" || (target === "all" && data.installed?.includes("codex"));
        if (action === "install" && codexNow) this.toast(t("keys.codexTrust"));
      } catch (e) {
        this.toast(`Hook error: ${(e as Error).message}`);
      }
    };
    const detectedHookNames = [
      bridgeState.clis.agy ? "Antigravity" : null,
      bridgeState.clis.claude ? "Claude Code" : null,
      bridgeState.clis.codex ? "Codex" : null,
    ].filter(Boolean) as string[];
    const mcpTargets = (["agy", "claude", "codex"] as const).filter((k) => bridgeState.clis[k]);
    const mcpAdded = mcpTargets.length > 0 && mcpTargets.every((k) => bridgeState.mcp[k]);
    wrap.append(
      h(
        "details",
        { class: "or-box", open: (!DEMO && bridgeState.connected) || undefined },
        h("summary", {}, `${t("keys.localTitle")} · ${bridgeState.connected ? t("keys.connected") : t("keys.offline")}`),
        h("p", { class: "muted", style: "margin:6px 0 2px;font-size:12.5px" }, t("keys.mcpDesc")),
        h(
          "div",
          { class: "bridge-list" },
          detectedHookNames.length
            ? h(
                "div",
                { class: "bridge-item" },
                h(
                  "div",
                  { class: "bridge-info" },
                  h("b", {}, "🪝 0-Token Status Hook"),
                  h("small", {}, t("keys.detected", { list: detectedHookNames.join(", ") })),
                ),
                h(
                  "div",
                  { class: "bridge-actions" },
                  h(
                    "button",
                    {
                      class: "btn primary",
                      disabled: DEMO || !bridgeState.connected || undefined,
                      onclick: () => void toggleHook("all", "All"),
                    },
                    t("keys.installAllHooks"),
                  ),
                ),
              )
            : null,
          cliBadges.length
            ? h(
                "div",
                { class: "bridge-item" },
                h(
                  "div",
                  { class: "bridge-info" },
                  h("b", {}, "💻 Local CLI"),
                  h("small", {}, t("keys.detected", { list: cliBadges.join(", ") })),
                ),
                h(
                  "div",
                  { class: "bridge-actions" },
                  h(
                    "button",
                    {
                      class: "btn primary",
                      disabled: DEMO || undefined,
                      onclick: () => {
                        linkDetectedClis(false);
                        this.renderSettings();
                        this.toast("Linked detected local CLIs (no API key needed)!");
                      },
                    },
                    t("keys.linkClis"),
                  ),
                ),
              )
            : null,
          h(
            "div",
            { class: "bridge-item" },
            h(
              "div",
              { class: "bridge-info" },
              h("b", {}, "🔌 MCP Server"),
              h("code", {}, `${location.origin}/mcp`),
            ),
            h(
              "div",
              { class: "bridge-actions" },
              detectedHookNames.length
                ? h(
                    "button",
                    {
                      class: mcpAdded ? "btn" : "btn primary",
                      disabled: DEMO || !bridgeState.connected || undefined,
                      onclick: async () => {
                        const action = mcpAdded ? "remove" : "install";
                        try {
                          const r = await fetch(`${location.origin}/api/aichan/mcp-install`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ target: "all", action }),
                          });
                          const data = await r.json();
                          if (!r.ok || !data.ok) throw new Error(data.error || "Failed");
                          if (data.mcp) bridgeState.mcp = data.mcp;
                          this.renderSettings();
                          const list = Array.isArray(data.installed) && data.installed.length ? data.installed.join(", ") : "none";
                          this.toast(action === "install" ? `✓ MCP added (${list})` : `MCP removed (${list})`);
                        } catch (e) {
                          this.toast(`MCP error: ${(e as Error).message}`);
                        }
                      },
                    },
                    mcpAdded ? t("keys.removeMcp") : t("keys.installMcp"),
                  )
                : null,
              h("button", { class: "btn", disabled: DEMO || undefined, onclick: () => copy(mcpSnippet, this) }, t("keys.copyMcp")),
            ),
          ),
        ),
      ),
    );
    const orKey = h("input", { type: "password", placeholder: "sk-or-…", value: store.openrouterKey, autocomplete: "off", disabled: DEMO || undefined }) as HTMLInputElement;
    wrap.append(
      h(
        "details",
        { class: "or-box", open: (!DEMO && store.settings.openrouterForAll) || undefined },
        h("summary", {}, t("keys.orSummary")),
        h("p", { class: "muted" }, t("keys.orDesc")),
        h("div", { class: "row" }, orKey, h("button", { class: "btn", disabled: DEMO || undefined, onclick: () => (store.setOpenrouterKey(orKey.value.trim()), this.toast("Saved")) }, t("keys.save"))),
        this.toggle(t("keys.orToggle"), "openrouterForAll"),
      ),
    );
    const connSummary = (cid: string, cfg: KeyConfig) => {
      const isLocal = PRESETS[cfg.preset]?.kind === "local-cli";
      const hasConn = !DEMO && (isLocal || !!cfg.key);
      const hookOn =
        !DEMO &&
        ((cid === "gemini" && bridgeState.hooks.agy) ||
          (cid === "claude" && bridgeState.hooks.claude) ||
          (cid === "gpt" && bridgeState.hooks.codex));
      const mcpOn =
        !DEMO &&
        ((cid === "gemini" && bridgeState.mcp.agy) ||
          (cid === "claude" && bridgeState.mcp.claude) ||
          (cid === "gpt" && bridgeState.mcp.codex));
      const parts: string[] = [];
      if (hookOn) parts.push("🪝 Hook");
      if (mcpOn) parts.push("🔌 MCP");
      if (hasConn) {
        const icon = isLocal ? "💻" : "🔑";
        const lbl = PRESETS[cfg.preset]?.label ?? "custom";
        parts.push(`${icon} ${lbl}${cfg.model ? ` · ${cfg.model}` : ""}`);
      }
      return parts.length ? parts.join(" · ") : t("keys.suggested");
    };
    for (const c of CAST) {
      const k = store.keyFor(c.id);
      const open = !DEMO && this.keyOpen === c.id;
      let headInfo: HTMLElement | undefined;
      const row = h(
        "div",
        { class: `key-row${open ? " open" : ""}`, style: `--c:${c.color}` },
        h(
          "button",
          { class: "key-head", disabled: DEMO || undefined, onclick: () => ((this.keyOpen = open ? null : c.id), this.renderSettings()) },
          h("img", { src: portraitUrl(c.id, "smile"), alt: "" }),
          h("b", {}, this.nameOf(c.id)),
          (headInfo = h("small", {}, connSummary(c.id, k))),
          h("span", { class: "grow" }),
          h("span", {}, open ? "▴" : "▾"),
        ),
      );
      if (open) row.append(this.keyEditor(c.id, k, headInfo, toggleHook));
      wrap.append(row);
    }
  }

  private keyEditor(
    id: string,
    k: KeyConfig,
    headInfo?: HTMLElement,
    toggleHook?: (target: "agy" | "claude" | "codex" | "all", label: string) => Promise<void>,
  ) {
    const presetSel = h(
      "select",
      { class: "sel" },
      ...Object.values(PRESETS).map((p) => h("option", { value: p.id, selected: p.id === k.preset || undefined }, p.label)),
    ) as HTMLSelectElement;
    const base = h("input", { type: "text", value: k.baseUrl, spellcheck: "false" }) as HTMLInputElement;
    const model = h("input", { type: "text", value: k.model, spellcheck: "false", placeholder: "(default)", hidden: true }) as HTMLInputElement;
    const modelSel = h("select", { class: "sel", style: "flex:1" }) as HTMLSelectElement;
    const populateModels = (list: string[], selectedVal: string) => {
      const uniq = [...new Set(list.filter(Boolean))];
      if (selectedVal && !uniq.includes(selectedVal)) uniq.unshift(selectedVal);
      modelSel.replaceChildren(
        ...uniq.map((m) => h("option", { value: m, selected: m === selectedVal || undefined }, m)),
        h("option", { value: "__custom__" }, "Custom…"),
      );
      if (selectedVal) modelSel.value = selectedVal;
      else if (uniq.length) {
        modelSel.value = uniq[0];
        model.value = uniq[0];
      }
      model.hidden = modelSel.value !== "__custom__";
    };
    modelSel.onchange = () => {
      if (modelSel.value === "__custom__") {
        model.hidden = false;
        model.focus();
      } else {
        model.hidden = true;
        model.value = modelSel.value;
      }
    };
    const key = h("input", { type: "password", value: k.key, placeholder: PRESETS[k.preset]?.keyHint ?? "", autocomplete: "off", spellcheck: "false" }) as HTMLInputElement;
    const out = h("div", { class: "test-out" });
    const link = h("a", { href: PRESETS[k.preset]?.keyUrl || "#", target: "_blank", rel: "noopener noreferrer", class: "link" }, t("keys.whereKey"));
    const addrLabel = h("label", {}, t("keys.address"), base);
    const keyLabel = h("label", {}, t("keys.apiKey"), h("div", { class: "row" }, key, h("button", { class: "btn ghost", onclick: () => (key.type = key.type === "password" ? "text" : "password") }, "👁")));
    const cfg = (): KeyConfig => ({
      preset: presetSel.value,
      baseUrl: base.value.trim(),
      model: (modelSel.value === "__custom__" ? model.value : modelSel.value).trim(),
      key: key.value.trim(),
    });
    let loadSeq = 0;
    const autoLoadModels = async (showStatus = false) => {
      const p = PRESETS[presetSel.value];
      if (!p) return;
      if (p.kind !== "local-cli" && !key.value.trim()) return;
      const seq = ++loadSeq;
      if (showStatus) out.textContent = "Loading models…";
      try {
        const ids = await listModels(cfg());
        if (seq !== loadSeq) return;
        if (ids.length) populateModels(ids, model.value.trim() || p.model);
        if (showStatus) out.textContent = `${ids.length} models loaded.`;
      } catch (e) {
        if (showStatus && seq === loadSeq) out.textContent = (e as Error).message;
      }
    };
    const syncLocalVisibility = () => {
      const local = PRESETS[presetSel.value]?.kind === "local-cli";
      addrLabel.hidden = local;
      keyLabel.hidden = local;
      link.hidden = local;
    };
    syncLocalVisibility();
    populateModels(PRESETS[k.preset]?.models ?? [], k.model || PRESETS[k.preset]?.model || "");
    void autoLoadModels(false);
    presetSel.onchange = () => {
      const p = PRESETS[presetSel.value];
      // never send one service's key to another: the key box empties when the service changes
      const saved = store.keys[id];
      key.value = saved && saved.preset === presetSel.value ? saved.key : "";
      base.value = p.baseUrl;
      const nextModel = presetSel.value === "openrouter" ? CAST_BY_ID[id].openrouterModel : p.model;
      model.value = nextModel;
      key.placeholder = p.keyHint;
      populateModels(p.models, nextModel);
      link.setAttribute("href", p.keyUrl || "#");
      syncLocalVisibility();
      void autoLoadModels(false);
    };
    const save = () => {
      store.setKey(id, cfg());
      this.toast(`Saved ${CAST_BY_ID[id].name}'s setup`);
      this.renderRoster();
      const c = cfg();
      const isLocal = PRESETS[c.preset]?.kind === "local-cli";
      const hookOn =
        (id === "gemini" && bridgeState.hooks.agy) ||
        (id === "claude" && bridgeState.hooks.claude) ||
        (id === "gpt" && bridgeState.hooks.codex);
      const mcpOn =
        (id === "gemini" && bridgeState.mcp.agy) ||
        (id === "claude" && bridgeState.mcp.claude) ||
        (id === "gpt" && bridgeState.mcp.codex);
      if (headInfo) {
        const parts: string[] = [];
        if (hookOn) parts.push("🪝 Hook");
        if (mcpOn) parts.push("🔌 MCP");
        if (isLocal || c.key) parts.push(`${isLocal ? "💻" : "🔑"} ${PRESETS[c.preset]?.label ?? "custom"}${c.model ? ` · ${c.model}` : ""}`);
        headInfo.textContent = parts.length ? parts.join(" · ") : t("keys.suggested");
      }
    };
    const hookTarget: "agy" | "claude" | "codex" | null = id === "gemini" ? "agy" : id === "claude" ? "claude" : id === "gpt" ? "codex" : null;
    const hookLabel = hookTarget === "agy" ? "Antigravity" : hookTarget === "claude" ? "Claude Code" : "Codex";
    const hookBtn =
      hookTarget && toggleHook && bridgeState.connected
        ? h(
            "div",
            { class: "row", style: "margin-top:4px" },
            h(
              "button",
              {
                class: bridgeState.hooks[hookTarget] && !bridgeState.hooksStale[hookTarget] ? "btn" : "btn primary",
                disabled: DEMO || undefined,
                onclick: () => void toggleHook(hookTarget, hookLabel),
              },
              bridgeState.hooksStale[hookTarget]
                ? t("keys.hookUpdate", { name: hookLabel })
                : bridgeState.hooks[hookTarget]
                ? t("keys.hookOn", { name: hookLabel })
                : hookTarget === "agy"
                  ? t("keys.installAgyHook")
                  : hookTarget === "claude"
                    ? t("keys.installClaudeHook")
                    : t("keys.installCodexHook"),
            ),
          )
        : null;
    return h(
      "div",
      { class: "key-edit" },
      hookBtn,
      h("label", {}, t("keys.service"), presetSel),
      addrLabel,
      h(
        "label",
        {},
        t("keys.model"),
        h(
          "div",
          { class: "row" },
          modelSel,
          h(
            "button",
            {
              class: "btn ghost",
              title: t("keys.loadModels"),
              "aria-label": t("keys.loadModels"),
              onclick: () => void autoLoadModels(true),
            },
            "↻",
          ),
        ),
        model,
      ),
      keyLabel,
      h(
        "div",
        { class: "row" },
        link,
        h("span", { class: "grow" }),
        h(
          "button",
          {
            class: "btn",
            onclick: () => {
              store.removeKey(id);
              this.toast(`Removed ${CAST_BY_ID[id].name}'s key`);
              this.renderSettings();
              this.renderRoster();
            },
          },
          t("keys.removeKey"),
        ),
        h(
          "button",
          {
            class: "btn",
            onclick: async () => {
              save();
              out.textContent = "Testing…";
              try {
                const r = await testKey(id);
                out.textContent = `✓ It works! ${CAST_BY_ID[id].name} says: “${r.slice(0, 120)}”`;
              } catch (e) {
                out.textContent = `✗ ${(e as Error).message === "NO_KEY" ? "Add a key first." : (e as Error).message}`;
              }
            },
          },
          t("keys.saveTest"),
        ),
        h("button", { class: "btn primary", onclick: save }, t("keys.save")),
      ),
      out,
    );
  }

  private roomTab(b: HTMLElement) {
    const idx = getIndex();
    b.append(
      this.seg(
        t("room.bgAspect"),
        "bgAspect",
        [
          ["16:9", "16:9 (1080p/2K/4K)"],
          ["16:10", "16:10 (1200p/1600p)"],
          ["21:9", "21:9 (Ultrawide)"],
        ],
        t("room.bgAspectHelp"),
      ),
      h("div", { class: "set-label" }, t("room.style")),
      h(
        "div",
        { class: "room-grid" },
        ...Object.values(ROOMS)
          .filter((r) => idx.rooms[r.id])
          .map((r) =>
            h(
              "button",
              { class: `room-card${store.settings.room === r.id ? " on" : ""}`, onclick: () => (store.set("room", r.id), this.renderSettings()) },
              h("img", { src: `${import.meta.env.BASE_URL}assets/${idx.rooms[r.id].day}`, alt: "", loading: "lazy" }),
              h("b", {}, t(`room.name.${r.id}`)),
            ),
          ),
      ),
      h(
        "div",
        { class: "row", style: "justify-content:center" },
        h("button", { class: "btn primary", onclick: () => this.toggleEdit(true) }, t("room.edit")),
        h(
          "button",
          {
            class: "btn",
            onclick: (e: Event) => {
              if (confirmInline(e.target as HTMLElement, t("edit.resetConfirm"))) {
                this.g.resetLayout();
                this.toast("Room reset");
              }
            },
          },
          t("room.reset"),
        ),
      ),
      h("p", { class: "muted" }, t("room.help")),
    );
  }

  private aboutTab(b: HTMLElement) {
    b.append(
      h("p", {}, t("about.p1")),
      h("p", {}, t("about.p2")),
      h("p", { class: "muted" }, t("about.local")),
      h(
        "div",
        { class: "row" },
        h(
          "button",
          {
            class: "btn",
            onclick: () => {
              const blob = new Blob([store.exportBackup()], { type: "application/json" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = `ai-chan-room-backup-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              this.toast("Backup exported (API keys excluded).");
            },
          },
          t("about.export"),
        ),
        h(
          "button",
          {
            class: "btn",
            onclick: () => {
              const inp = document.createElement("input");
              inp.type = "file";
              inp.accept = "application/json,.json";
              inp.onchange = async () => {
                const f = inp.files?.[0];
                if (!f) return;
                const ok = store.importBackup(await f.text());
                if (ok) location.reload();
                else this.toast("Could not read that backup file.");
              };
              inp.click();
            },
          },
          t("about.import"),
        ),
        h(
          "button",
          {
            class: "btn danger",
            onclick: (e: Event) => {
              if (confirmInline(e.target as HTMLElement, "Delete all saved keys, chats and layouts on this device?")) {
                store.resetAll();
                location.reload();
              }
            },
          },
          t("about.delete"),
        ),
      ),
    );
  }

  private ytHidden = false;

  private buildMusicBar() {
    const bar = $("music-bar");
    const prog = h("input", {
      type: "range",
      class: "music-prog",
      id: "mb-prog",
      min: "0",
      max: "100",
      value: "0",
      "aria-label": "Playback progress",
      oninput: (e: Event) => {
        const p = musicPlayer.progress();
        if (p.seekable && p.duration > 0) {
          musicPlayer.seek((Number((e.target as HTMLInputElement).value) / 100) * p.duration);
        }
      },
    });
    bar.replaceChildren(
      h(
        "div",
        { class: "mb-top" },
        h("button", { class: "mb-title", id: "mb-title", title: "Open Room Radio", onclick: () => this.openRadio() }, h("span", { class: "mb-marquee", id: "mb-title-txt" }, "🎵")),
        h("span", { class: "mb-time", id: "mb-time" }, "0:00"),
      ),
      prog,
      h(
        "div",
        { class: "mb-btns" },
        h(
          "div",
          { class: "mb-left" },
          h(
            "button",
            {
              class: "mb-btn mb-vid",
              id: "mb-vid",
              hidden: true,
              title: "Hide / show YouTube video",
              "aria-label": "Toggle YouTube video",
              onclick: () => {
                this.ytHidden = !this.ytHidden;
                this.syncRadioUi();
              },
            },
            t("radio.hideVideo"),
          ),
        ),
        h(
          "div",
          { class: "mb-center" },
          h("button", { class: "mb-btn", title: "Previous", "aria-label": "Previous track", onclick: () => musicPlayer.prev() }, "⏮"),
          h("button", { class: "mb-btn primary", id: "mb-pause", title: "Pause / Play", "aria-label": "Pause or play", onclick: () => musicPlayer.pauseOrResume() }, "⏸"),
          h("button", { class: "mb-btn", title: "Stop", "aria-label": "Stop music", onclick: () => musicPlayer.stop() }, "⏹"),
          h("button", { class: "mb-btn", title: "Next", "aria-label": "Next track", onclick: () => musicPlayer.next() }, "⏭"),
        ),
        h(
          "div",
          { class: "mb-right" },
          h("span", { class: "mb-vol-ico", "aria-hidden": "true" }, "🔊"),
          h("input", {
            type: "range",
            id: "mb-vol",
            class: "mb-vol",
            min: "0",
            max: "1",
            step: "0.02",
            value: String(store.settings.volume),
            "aria-label": "Volume",
            oninput: (e: Event) => store.set("volume", Number((e.target as HTMLInputElement).value)),
          }),
        ),
      ),
    );
  }

  private tickMusicBar() {
    const bar = $("music-bar");
    const active = musicPlayer.playing || musicPlayer.paused;
    bar.hidden = !active;
    if (!active) return;
    const p = musicPlayer.progress();
    const prog = document.getElementById("mb-prog") as HTMLInputElement | null;
    const tm = document.getElementById("mb-time");
    const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
    if (prog) {
      prog.disabled = !p.seekable;
      if (p.seekable && p.duration > 0) prog.value = String(Math.round((p.current / p.duration) * 100));
      else prog.value = musicPlayer.playing ? "100" : "0";
    }
    if (tm) tm.textContent = p.duration > 0 ? `${fmt(p.current)} / ${fmt(p.duration)}` : p.current > 0 ? fmt(p.current) : "LIVE";
  }

  openRadio() {
    this.closeAll();
    $("radio").hidden = false;
    this.renderRadio();
  }

  private syncRadioUi() {
    document.getElementById("btn-radio")?.classList.toggle("live", musicPlayer.playing);
    const ytActive = (musicPlayer.playing || musicPlayer.paused) && musicPlayer.current.kind === "youtube";
    const ytDock = $("yt-dock");
    ytDock.hidden = !ytActive;
    ytDock.classList.toggle("video-hidden", ytActive && this.ytHidden);
    this.ensureYtResizeHandle(ytDock);
    const titleBtn = document.getElementById("mb-title");
    const titleSpan = document.getElementById("mb-title-txt");
    const pauseEl = document.getElementById("mb-pause");
    const vidEl = document.getElementById("mb-vid") as HTMLButtonElement | null;
    if (titleSpan && titleBtn) {
      const baseTxt = `🎵 ${musicPlayer.current.title}`;
      if (titleSpan.dataset.base !== baseTxt) {
        titleSpan.dataset.base = baseTxt;
        titleSpan.classList.remove("scrolling");
        titleSpan.textContent = baseTxt;
        requestAnimationFrame(() => {
          const overflow = titleSpan.scrollWidth - titleBtn.clientWidth;
          if (overflow > 6) {
            const gap = "\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0";
            titleSpan.textContent = `${baseTxt}${gap}${baseTxt}${gap}`;
            titleSpan.style.setProperty("--mq-dur", `${Math.max(12, Math.round(titleSpan.scrollWidth / 38))}s`);
            titleSpan.classList.add("scrolling");
          }
        });
      }
    }
    if (pauseEl) pauseEl.textContent = musicPlayer.playing ? "⏸" : "▶";
    if (vidEl) {
      vidEl.hidden = !ytActive;
      vidEl.textContent = this.ytHidden ? t("radio.showVideo") : t("radio.hideVideo");
    }
    this.tickMusicBar();
    if (!$("radio").hidden) this.updateRadioInPlace();
  }

  private ensureYtResizeHandle(ytDock: HTMLElement) {
    if (ytDock.querySelector(".yt-resize")) return;
    const moveBar = h("div", { class: "yt-move", title: "Drag to move video" }, "⋮⋮");
    let mStartX = 0;
    let mStartY = 0;
    let origLeft = 14;
    let origTop = 0;
    moveBar.addEventListener("pointerdown", (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = ytDock.getBoundingClientRect();
      mStartX = e.clientX;
      mStartY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      ytDock.style.left = `${origLeft}px`;
      ytDock.style.top = `${origTop}px`;
      ytDock.style.bottom = "auto";
      ytDock.classList.add("resizing");
      moveBar.setPointerCapture(e.pointerId);
    });
    moveBar.addEventListener("pointermove", (e: PointerEvent) => {
      if (!moveBar.hasPointerCapture(e.pointerId)) return;
      const rect = ytDock.getBoundingClientRect();
      const nx = Math.max(8, Math.min(window.innerWidth - rect.width - 8, origLeft + (e.clientX - mStartX)));
      const ny = Math.max(8, Math.min(window.innerHeight - rect.height - 8, origTop + (e.clientY - mStartY)));
      ytDock.style.left = `${Math.round(nx)}px`;
      ytDock.style.top = `${Math.round(ny)}px`;
    });
    const endMove = (e: PointerEvent) => {
      if (moveBar.hasPointerCapture(e.pointerId)) moveBar.releasePointerCapture(e.pointerId);
      ytDock.classList.remove("resizing");
    };
    moveBar.addEventListener("pointerup", endMove);
    moveBar.addEventListener("pointercancel", endMove);

    const handle = h("div", { class: "yt-resize", title: "Drag to resize video" });
    let startX = 0;
    let startY = 0;
    let startW = 320;
    handle.addEventListener("pointerdown", (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      startX = e.clientX;
      startY = e.clientY;
      startW = ytDock.getBoundingClientRect().width || 320;
      ytDock.classList.add("resizing");
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener("pointermove", (e: PointerEvent) => {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      const dx = e.clientX - startX;
      const dy = startY - e.clientY;
      const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy * (16 / 9);
      const maxW = Math.max(320, Math.floor(window.innerWidth * 0.72));
      const nextW = Math.max(180, Math.min(maxW, Math.round(startW + delta)));
      ytDock.style.width = `${nextW}px`;
    });
    const end = (e: PointerEvent) => {
      if (handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId);
      ytDock.classList.remove("resizing");
    };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
    ytDock.append(moveBar, handle);
  }

  private updateRadioInPlace() {
    const m = $("radio");
    if (m.hidden || !m.firstElementChild) return;
    const cur = musicPlayer.current;
    const titleEl = m.querySelector("#radio-title");
    const statusEl = m.querySelector("#radio-status");
    const playBtn = m.querySelector("#radio-toggle");
    const errEl = m.querySelector("#radio-err") as HTMLElement | null;
    if (titleEl) titleEl.textContent = cur.title;
    if (statusEl) statusEl.textContent = musicPlayer.errorText || musicPlayer.statusText;
    if (playBtn) playBtn.textContent = musicPlayer.playing ? "⏸ Pause" : musicPlayer.paused ? "▶ Resume" : "▶ Play";
    if (errEl) {
      errEl.textContent = musicPlayer.errorText;
      errEl.hidden = !musicPlayer.errorText;
    }
    const items = m.querySelectorAll<HTMLElement>(".radio-item");
    if (items.length !== musicPlayer.tracks().length) {
      this.renderRadioList();
      return;
    }
    for (const row of items) {
      const active = row.dataset.id === cur.id;
      row.classList.toggle("on", active);
      const st = row.querySelector(".radio-state");
      if (st) st.textContent = active && musicPlayer.playing ? "🔊" : "▶";
    }
  }

  private renderRadioList() {
    const list = $("radio").querySelector("#radio-list");
    if (!list) return;
    const cur = musicPlayer.current;
    const kindBadge = (k: string) =>
      k === "bgm" || k === "synth" ? "🎵 BGM" : k === "youtube" ? "▶️ YouTube" : "📻 Stream";
    const all = musicPlayer.tracks();
    const groups: { label: string; items: typeof all }[] = [
      { label: "🎵 BGM", items: all.filter((t) => t.kind === "bgm" || t.kind === "synth") },
      { label: "▶️ YouTube", items: all.filter((t) => t.kind === "youtube") },
      { label: "📻 Streams", items: all.filter((t) => t.kind === "stream") },
    ].filter((g) => g.items.length > 0);
    const nodes: Node[] = [];
    for (const g of groups) {
      nodes.push(h("div", { class: "radio-group" }, g.label));
      for (const t of g.items) {
        const active = t.id === cur.id;
        nodes.push(
          h(
            "div",
            { class: `radio-item${active ? " on" : ""}`, "data-id": t.id },
            h(
              "button",
              {
                class: "radio-pick",
                onclick: () => void musicPlayer.play(t),
              },
              h("span", { class: "radio-badge" }, kindBadge(t.kind)),
              h("span", { class: "radio-meta" }, h("b", {}, t.title), h("small", {}, t.subtitle)),
              h("span", { class: "radio-state" }, active && musicPlayer.playing ? "🔊" : "▶"),
            ),
            t.custom || t.kind === "youtube"
              ? h(
                  "button",
                  {
                    class: "icon-btn",
                    title: "Remove from playlist",
                    "aria-label": "Remove track",
                    onclick: () => musicPlayer.removeCustomTrack(t.id),
                  },
                  "✕",
                )
              : null,
          ),
        );
      }
    }
    list.replaceChildren(...nodes);
  }

  renderRadio() {
    const m = $("radio");
    if (m.hidden) return;
    const cur = musicPlayer.current;

    const addTitle = h("input", { type: "text", placeholder: "Station / song title (optional)" }) as HTMLInputElement;
    const addUrl = h("input", {
      type: "text",
      placeholder: "YouTube / YouTube Music video or playlist URL, or MP3 radio stream…",
    }) as HTMLInputElement;

    const volSlider = h("input", {
      type: "range",
      min: "0",
      max: "1",
      step: "0.05",
      value: String(store.settings.volume),
      "aria-label": "Music volume",
      oninput: (e: Event) => {
        const v = Number((e.target as HTMLInputElement).value);
        store.set("volume", v);
        musicPlayer.setVolume(v);
      },
    });

    m.replaceChildren(
      h(
        "div",
        { class: "modal-card settings" },
        h(
          "div",
          { class: "modal-head" },
          h("b", {}, t("radio.title")),
          h("span", { class: "grow" }),
          h("button", { class: "icon-btn", "aria-label": "Close radio", onclick: () => (m.hidden = true) }, "✕"),
        ),
        h(
          "div",
          { class: "radio-now" },
          h(
            "div",
            { class: "radio-now-info" },
            h("b", { id: "radio-title" }, cur.title),
            h("small", { id: "radio-status" }, musicPlayer.errorText || musicPlayer.statusText),
          ),
          h(
            "div",
            { class: "radio-bar" },
            h("div", { class: "radio-bar-spacer" }),
            h(
              "div",
              { class: "radio-bar-center" },
              h("button", { class: "btn", onclick: () => musicPlayer.prev(), title: "Previous station" }, "⏮"),
              h(
                "button",
                { class: "btn primary", id: "radio-toggle", onclick: () => musicPlayer.toggle() },
                musicPlayer.playing ? t("radio.pause") : musicPlayer.paused ? t("radio.resume") : t("radio.play"),
              ),
              h("button", { class: "btn", onclick: () => musicPlayer.stop(), title: "Stop" }, "⏹"),
              h("button", { class: "btn", onclick: () => musicPlayer.next(), title: "Next station" }, "⏭"),
            ),
            h("div", { class: "radio-bar-vol" }, h("span", { "aria-hidden": "true" }, "🔊"), volSlider),
          ),
        ),
        h("div", { class: "nokey", id: "radio-err", hidden: !musicPlayer.errorText }, musicPlayer.errorText),
        h("div", { class: "radio-list", id: "radio-list" }),
        h(
          "details",
          { class: "or-box" },
          h("summary", {}, t("radio.addSummary")),
          h(
            "div",
            { class: "key-edit", style: "padding:8px 0 2px" },
            addTitle,
            addUrl,
            h(
              "div",
              { class: "row end" },
              h(
                "button",
                {
                  class: "btn primary",
                  onclick: () => {
                    const added = musicPlayer.addCustomTrack(addTitle.value, addUrl.value);
                    if (!added) {
                      this.toast("Paste a valid YouTube / YouTube Music link or audio stream URL.");
                      return;
                    }
                    addTitle.value = "";
                    addUrl.value = "";
                    this.renderRadioList();
                    void musicPlayer.play(added);
                  },
                },
                "Add & Play",
              ),
            ),
          ),
        ),
      ),
    );
    this.renderRadioList();
  }

  // ---------------------------------------------------------------- context menu (0-token rewards)
  private ctxFallbackOpen = false;

  private initContextMenu() {
    const menu = document.getElementById("ctx-menu");
    if (!menu) return;
    if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
      menu.hidden = true;
      document.addEventListener("pointerdown", (e) => {
        if (this.ctxFallbackOpen && !menu.contains(e.target as Node)) this.closeContextMenu();
      });
    }
    menu.addEventListener("keydown", (e) => {
      const items = [...menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      if (!items.length) return;
      const idx = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        items[(idx + 1 + items.length) % items.length].focus();
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length].focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === "End") {
        e.preventDefault();
        items[items.length - 1].focus();
      } else if (e.key === "Escape") {
        e.preventDefault();
        this.closeContextMenu();
      }
    });
  }

  closeContextMenu() {
    const menu = document.getElementById("ctx-menu") as (HTMLElement & { hidePopover?: () => void }) | null;
    if (!menu) return;
    if (typeof menu.hidePopover === "function" && menu.matches(":popover-open")) {
      try {
        menu.hidePopover();
      } catch {}
    }
    if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
      menu.hidden = true;
      this.ctxFallbackOpen = false;
    }
  }

  openContextMenu(info: { kind: "char" | "pet"; id: string; x: number; y: number; sourceEl?: HTMLElement }) {
    const menu = document.getElementById("ctx-menu") as (HTMLElement & { showPopover?: (opts?: { source?: Element }) => void; hidePopover?: () => void }) | null;
    const anchor = document.getElementById("ctx-anchor");
    if (!menu || !anchor) return;
    this.closeContextMenu();

    const isPet = info.kind === "pet";
    const petEmoji: Record<string, string> = { cat: "🐱", shiba: "🐶", bunny: "🐰", fox: "🦊", penguin: "🐧" };
    const affKey = isPet ? `pet:${info.id}` : info.id;
    const hearts = store.affectionOf(affKey);
    const title = isPet ? `${petEmoji[info.id] ?? "🐾"} ${store.settings.catName || "Mochi"}` : this.nameOf(info.id);
    const accent = isPet ? "#f0a35e" : (CAST_BY_ID[info.id]?.color ?? "#7c5cff");

    const foods = isPet
      ? [
          ["🐟", "Fish"],
          ["🦴", "Treat"],
          ["🥕", "Carrot"],
          ["🍓", "Berry"],
          ["🥛", "Milk"],
        ]
      : info.id === "deepseek"
        ? [
            ["🍚", "Rice bowl"],
            ["🍰", "Cake"],
            ["🍵", "Tea"],
            ["🍙", "Onigiri"],
            ["🍓", "Strawberry"],
          ]
        : info.id === "gemini"
          ? [
              ["🍌", "Banana"],
              ["🍰", "Cake"],
              ["🍵", "Tea"],
              ["🍙", "Onigiri"],
              ["🍓", "Strawberry"],
            ]
          : [
              ["🍰", "Cake"],
              ["🍵", "Tea"],
              ["🍙", "Onigiri"],
              ["🍓", "Strawberry"],
              ["🍌", "Banana"],
            ];

    const gifts = isPet
      ? [
          ["🧶", "Yarn"],
          ["🎾", "Ball"],
          ["🔔", "Bell"],
          ["🎀", "Ribbon"],
        ]
      : [
          ["💐", "Flowers"],
          ["🧸", "Plushie"],
          ["⭐", "Star"],
          ["🎀", "Ribbon"],
          ["🎵", "Music box"],
        ];

    const fire = (kind: "pat" | "food" | "gift", icon: string) => {
      if (isPet) this.g.rewardPet(kind, icon);
      else this.g.rewardChar(info.id, kind, icon);
      this.closeContextMenu();
    };

    const head = h(
      "div",
      { class: "ctx-head" },
      !isPet ? h("img", { src: portraitUrl(info.id, "smile"), alt: "", class: "ctx-ava" }) : null,
      h("b", { style: `color:${accent}` }, title),
      h("span", { class: "ctx-hearts" }, `♥ ${hearts}`),
    );

    const patBtn = h(
      "button",
      {
        type: "button",
        class: "ctx-item",
        role: "menuitem",
        onclick: () => fire("pat", "❤"),
      },
      h("span", {}, isPet ? t("ctx.petPat") : t("ctx.pat")),
      h("span", { class: "ctx-pts" }, "+1 ♥"),
    );

    const BLUE_BOWL_SVG =
      '<svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true">' +
      '<ellipse cx="14" cy="11.5" rx="9.2" ry="6.8" fill="#fff" stroke="#c2d4ec" stroke-width="1.4"/>' +
      '<path d="M10.5 9.2l1.4 1M15.8 8.3l1.5.9M13.2 12l1.6.5" stroke="#b9cde8" stroke-width="1.2" stroke-linecap="round"/>' +
      '<path d="M3.5 13.5C3.5 21.5 8.5 23.8 14 23.8S24.5 21.5 24.5 13.5Z" fill="#f4f8ff" stroke="#2f52d6" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<line x1="4.4" y1="14.8" x2="23.6" y2="14.8" stroke="#4d6bfe" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M6.6 18.6Q14 20.5 21.4 18.6" fill="none" stroke="#4d6bfe" stroke-width="1.7" stroke-linecap="round"/>' +
      '<rect x="9.6" y="23.4" width="8.8" height="2.4" rx="1" fill="#2f52d6"/></svg>';

    const foodGroup = h(
      "div",
      { class: "ctx-section" },
      h("div", { class: "ctx-label" }, h("span", {}, isPet ? t("ctx.petFood") : t("ctx.food")), h("span", { class: "ctx-pts" }, "+2 ♥")),
      h(
        "div",
        { class: "ctx-pills" },
        ...foods.map(([ico, lbl]) =>
          ico === "🍚"
            ? h("button", { type: "button", class: "ctx-pill", role: "menuitem", title: lbl, "aria-label": lbl, html: BLUE_BOWL_SVG, onclick: () => fire("food", ico) })
            : h("button", { type: "button", class: "ctx-pill", role: "menuitem", title: lbl, "aria-label": lbl, onclick: () => fire("food", ico) }, ico),
        ),
      ),
    );

    const giftGroup = h(
      "div",
      { class: "ctx-section" },
      h("div", { class: "ctx-label" }, h("span", {}, isPet ? t("ctx.petGift") : t("ctx.gift")), h("span", { class: "ctx-pts" }, "+3 ♥")),
      h(
        "div",
        { class: "ctx-pills" },
        ...gifts.map(([ico, lbl]) =>
          h("button", { type: "button", class: "ctx-pill", role: "menuitem", title: lbl, "aria-label": lbl, onclick: () => fire("gift", ico) }, ico),
        ),
      ),
    );

    const napBtn = !isPet
      ? h(
          "button",
          {
            type: "button",
            class: "ctx-item",
            style: "margin-top:8px",
            role: "menuitem",
            onclick: () => {
              this.g.napChar(info.id);
              this.closeContextMenu();
            },
          },
          h("span", {}, t("ctx.nap")),
          h("span", { class: "ctx-pts" }, "Zzz"),
        )
      : null;

    const skinBtn =
      !isPet && info.id === "minimax"
        ? h(
            "button",
            {
              type: "button",
              class: "ctx-item",
              style: "margin-top:8px",
              role: "menuitem",
              onclick: () => {
                store.set("minimaxSkin", store.settings.minimaxSkin === "m4" ? "classic" : "m4");
                this.closeContextMenu();
              },
            },
            h("span", {}, t("ctx.switchSkin")),
            h("span", { class: "ctx-pts" }, store.settings.minimaxSkin === "m4" ? t("ctx.skinClassic") : t("ctx.skinM4")),
          )
        : !isPet && store.settings.style === "full" && hasCuteLook(info.id)
          ? h(
              "button",
              {
                type: "button",
                class: "ctx-item",
                style: "margin-top:8px",
                role: "menuitem",
                onclick: () => {
                  const cur = store.settings.tallSkins[info.id] ?? "tall";
                  store.set("tallSkins", { ...store.settings.tallSkins, [info.id]: cur === "tall" ? "cute" : "tall" });
                  this.closeContextMenu();
                },
              },
              h("span", {}, t("ctx.switchSkin")),
              h("span", { class: "ctx-pts" }, (store.settings.tallSkins[info.id] ?? "tall") === "tall" ? t("ctx.skinCute") : t("ctx.skinTall")),
            )
          : null;

    menu.setAttribute("aria-label", title);
    menu.style.setProperty("--ctx-c", accent);
    menu.replaceChildren(head, patBtn, foodGroup, giftGroup, ...(napBtn ? [napBtn] : []), ...(skinBtn ? [skinBtn] : []));

    const useAnchor = CSS.supports("position-area: block-end span-inline-end") && CSS.supports("anchor-name: --a");
    anchor.style.left = `${info.x}px`;
    anchor.style.top = `${info.y}px`;

    if (typeof menu.showPopover === "function") {
      menu.style.removeProperty("left");
      menu.style.removeProperty("top");
      try {
        menu.showPopover({ source: anchor });
      } catch {
        menu.showPopover();
      }
    } else {
      menu.hidden = false;
      this.ctxFallbackOpen = true;
    }

    if (!useAnchor) {
      const r = menu.getBoundingClientRect();
      const pad = 10;
      const x = Math.min(Math.max(pad, info.x), Math.max(pad, window.innerWidth - r.width - pad));
      const y = Math.min(Math.max(pad, info.y), Math.max(pad, window.innerHeight - r.height - pad));
      menu.style.left = `${x}px`;
      menu.style.top = `${y}px`;
    }
    requestAnimationFrame(() => menu.querySelector<HTMLButtonElement>("button")?.focus());
  }

  // ---------------------------------------------------------------- break timer (0-token rest reminder)
  private breakMode: "work" | "break" = "work";
  private breakPaused = false;
  private breakLeftSec = store.settings.breakIntervalMin * 60;

  private fmtClock(sec: number) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  private resetBreakTimer() {
    this.breakMode = "work";
    this.breakPaused = false;
    this.breakLeftSec = store.settings.breakIntervalMin * 60;
    const ov = document.getElementById("break-overlay");
    if (ov) ov.hidden = true;
    this.syncBreakPill();
  }

  private startBreakNow() {
    this.breakMode = "break";
    this.breakPaused = false;
    this.breakLeftSec = store.settings.breakDurationMin * 60;
    sound.chime();
    if (document.hidden && store.settings.notify) this.flashTitle(t("break.dueTitle"));
    const idle = this.g.brains().filter((b) => b.mode === "idle" && !b.away);
    if (idle.length) {
      const b = idle[(Math.random() * idle.length) | 0];
      b.waveHello(t("break.charLine"));
    }
    this.syncBreakPill();
    this.openBreakModal();
  }

  private snoozeBreak() {
    this.breakMode = "work";
    this.breakPaused = false;
    this.breakLeftSec = 5 * 60;
    $("break-overlay").hidden = true;
    this.syncBreakPill();
  }

  private syncBreakPill() {
    const btn = document.getElementById("btn-break");
    if (!btn) return;
    btn.hidden = !store.settings.breakEnabled;
    if (!store.settings.breakEnabled) return;
    const ico = this.breakPaused ? "⏸" : this.breakMode === "break" ? "🌿" : "☕";
    btn.textContent = `${ico} ${this.fmtClock(this.breakLeftSec)}`;
    btn.classList.toggle("on-break", this.breakMode === "break");
    const clock = document.getElementById("break-clock");
    if (clock) clock.textContent = this.fmtClock(this.breakLeftSec);
  }

  private tickBreakTimer() {
    if (!store.settings.breakEnabled || this.breakPaused) return;
    this.breakLeftSec -= 1;
    if (this.breakLeftSec <= 0) {
      if (this.breakMode === "work") {
        this.startBreakNow();
        return;
      }
      sound.chime();
      this.resetBreakTimer();
      this.toast(t("break.skip"));
      return;
    }
    this.syncBreakPill();
  }

  private openBreakModal() {
    const ov = $("break-overlay");
    const onBreak = this.breakMode === "break";
    ov.replaceChildren(
      h(
        "div",
        { class: "modal-card break-card" },
        h(
          "div",
          { class: "modal-head" },
          h("b", {}, onBreak ? t("break.dueTitle") : `☕ ${t("break.enable")}`),
          h("span", { class: "grow" }),
          h("button", { class: "icon-btn", "aria-label": "Close", onclick: () => (ov.hidden = true) }, "✕"),
        ),
        h("div", { class: "break-clock", id: "break-clock" }, this.fmtClock(this.breakLeftSec)),
        h("p", { class: "muted", style: "text-align:center;margin:0" }, t("break.dueSub")),
        h(
          "div",
          { class: "row", style: "justify-content:center;margin-top:8px;flex-wrap:wrap" },
          onBreak
            ? h("button", { class: "btn", onclick: () => this.snoozeBreak() }, t("break.snooze"))
            : h("button", { class: "btn primary", onclick: () => this.startBreakNow() }, t("break.startNow")),
          h(
            "button",
            {
              class: "btn",
              onclick: () => {
                this.breakPaused = !this.breakPaused;
                this.syncBreakPill();
                this.openBreakModal();
              },
            },
            this.breakPaused ? t("break.resume") : t("break.pause"),
          ),
          onBreak
            ? h("button", { class: "btn primary", onclick: () => this.resetBreakTimer() }, t("break.skip"))
            : h("button", { class: "btn", onclick: () => this.resetBreakTimer() }, t("break.reset")),
        ),
      ),
    );
    ov.hidden = false;
  }

  // ---------------------------------------------------------------- misc
  closeModals() {
    this.closeContextMenu();
    this.closeFurnMenu();
    $("break-overlay").hidden = true;
    $("settings").hidden = true;
    $("radio").hidden = true;
    if (!this.g.meeting) $("meeting").hidden = true;
    else if (!$("meeting").hidden) {
      this.meetingHidden = true;
      $("meeting").hidden = true;
    }
  }

  closeAll() {
    this.closeModals();
    if (this.g.meeting && !$("meeting").hidden) this.watchMeeting();
    else $("meeting").hidden = true;
    if (!$("chat").hidden) this.closeChat();
  }

  toast(text: string, onClick?: () => void) {
    const t = h("div", { class: "toast", onclick: () => (onClick?.(), t.remove()) }, text);
    $("toasts").append(t);
    setTimeout(() => t.classList.add("out"), 3800);
    setTimeout(() => t.remove(), 4300);
  }

  private gpu = new GpuPanel();
  private lastClockText = "";
  private syncClock() {
    const el = document.getElementById("btn-clock");
    if (!el) return;
    el.hidden = !store.settings.showClock;
    if (!store.settings.showClock) return;
    const now = new Date();
    const h24 = now.getHours();
    const mm = String(now.getMinutes()).padStart(2, "0");
    let text: string;
    if (store.settings.clock24h) {
      text = `🕒 ${String(h24).padStart(2, "0")}:${mm}`;
    } else {
      const h12 = h24 % 12 || 12;
      const ap = h24 >= 12 ? "PM" : "AM";
      text = `🕒 ${h12}:${mm} ${ap}`;
    }
    if (text !== this.lastClockText) {
      this.lastClockText = text;
      el.textContent = text;
    }
    let dateStr = "";
    try {
      dateStr = new Intl.DateTimeFormat(store.settings.lang, { weekday: "short", month: "short", day: "numeric" }).format(now);
    } catch {
      dateStr = now.toDateString();
    }
    const tip = `${dateStr} · ${t("top.clockTip")}`;
    if (el.title !== tip) el.title = tip;
  }

  setFps(v: number) {
    const el = document.getElementById("fps");
    if (!el) return;
    el.textContent = store.settings.showFps ? `${Math.round(v)} fps` : "";
  }
}

function pickExpr(text: string): string {
  if (/sorry|unfortunately|can't|cannot/i.test(text.slice(0, 200))) return "shy";
  const r = Math.random();
  return r < 0.55 ? "smile" : r < 0.75 ? "giggle" : r < 0.9 ? "calm" : "serious";
}

function errorHtml(msg: string) {
  return renderMarkdown(msg);
}

function copy2(text: string, ui: UI) {
  copy(text, ui);
}

function copy(text: string, ui: UI) {
  navigator.clipboard?.writeText(text).then(
    () => ui.toast("Copied"),
    () => ui.toast("Couldn't copy"),
  );
}

/** A confirm that works inside sandboxed pages: first click arms the button, second click confirms. */
function confirmInline(el: HTMLElement, question: string): boolean {
  const btn = el.closest("button") ?? el;
  if (btn.dataset.armed === "1") {
    delete btn.dataset.armed;
    return true;
  }
  btn.dataset.armed = "1";
  const old = btn.textContent;
  btn.textContent = `${question} Tap again`;
  setTimeout(() => {
    if (btn.dataset.armed === "1") {
      delete btn.dataset.armed;
      btn.textContent = old;
    }
  }, 3500);
  return false;
}

export { sound };
