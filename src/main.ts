import "./style.css";
import { BASE, getIndex, loadChar, loadFurniture, loadIndex, texture } from "./assets";
import { connectBridge } from "./bridge";
import { Game } from "./game";
import { t } from "./i18n";
import { musicPlayer } from "./music";
import { sound } from "./sound";
import { DEMO, store } from "./store";
import { UI } from "./ui";

async function boot() {
  const bar = document.getElementById("load-bar")!;
  const msg = document.getElementById("load-msg")!;
  const start = document.getElementById("start-btn") as HTMLButtonElement;
  const sub = document.querySelector("#loading .sub");
  if (sub) sub.textContent = t("title.sub");
  start.textContent = t("title.loading");
  const setP = (p: number, m?: string) => {
    bar.style.width = `${Math.round(p * 100)}%`;
    if (m) msg.textContent = m;
  };
  try {
    setP(0.05, t("title.opening"));
    const idx = await loadIndex();
    const titleArts = [idx.title || "title.webp", "title_loft.webp", "title_apartment_2.webp", "title_study.webp"];
    const titleImg = document.getElementById("title-img") as HTMLImageElement;
    let titleIdx = Math.floor(Math.random() * titleArts.length);
    const setTitleArt = (i: number, fade = false) => {
      titleIdx = ((i % titleArts.length) + titleArts.length) % titleArts.length;
      const nextSrc = BASE + titleArts[titleIdx];
      if (!fade) {
        titleImg.src = nextSrc;
        return;
      }
      const pre = new Image();
      pre.onload = () => {
        titleImg.classList.add("fading");
        setTimeout(() => {
          titleImg.src = nextSrc;
          titleImg.classList.remove("fading");
        }, 380);
      };
      pre.src = nextSrc;
    };
    titleImg.onerror = () => {
      if (titleIdx !== 0) setTitleArt(0);
    };
    setTitleArt(titleIdx);
    const titleTimer = window.setInterval(() => setTitleArt(titleIdx + 1, true), 6000);
    const s = store.settings;
    if (!idx.rooms[s.room]) store.set("room", Object.keys(idx.rooms)[0]);
    const game = new Game();
    (window as unknown as { game: Game }).game = game;
    await game.init(document.getElementById("stage")!);
    setP(0.25, t("title.setup"));
    game.style = s.style;
    await Promise.all([loadFurniture(s.room), texture(idx.rooms[s.room].day), texture(idx.rooms[s.room].night)]);
    await game.setRoom(s.room);
    setP(0.45, t("title.waking"));
    let done = 0;
    const ids = s.roster.filter((id) => idx.characters[id]?.[s.style]);
    await Promise.all(
      ids.map((id) =>
        loadChar(id, s.style)
          .catch(() => null)
          .then(() => setP(0.45 + (0.5 * ++done) / Math.max(1, ids.length))),
      ),
    );
    await game.syncCast();
    const ui = new UI(game);
    ui.init();
    connectBridge(game, () => {
      if (!document.getElementById("settings")?.hidden) ui.renderSettings();
    });
    (window as unknown as { ui: UI }).ui = ui;
    document.documentElement.style.setProperty("--ui-scale", String(s.uiScale));
    sound.enabled = s.sounds;
    sound.master = s.volume;
    store.storageWarn = () => ui.toast("Your browser's storage is full, so the oldest chat messages were removed.");

    store.on(async (st, changed) => {
      for (const k of changed) {
        if (k === "room") {
          await game.setRoom(st.room);
          ui.renderSettings();
        } else if (k === "style") {
          await game.setStyle(st.style);
          ui.refreshTopRight();
        } else if (k === "roster") await game.syncCast();
        else if (k === "time") {
          game.updateTimeOfDay();
          ui.refreshTopRight();
        } else if (k === "size") {
          game.rebuildAll();
        } else if (k === "uiScale") {
          document.documentElement.style.setProperty("--ui-scale", String(st.uiScale));
        } else if (k === "lang" || k === "charNameLang") {
          game.refreshNames();
          ui.renderRoster();
        } else if (k === "view" || k === "windowFx" || k === "bgAspect") game.layoutCamera();
        else if (k === "reduceMotion") {
          game.layoutCamera();
          game.setupWall();
        } else if (k === "weather") game.setupWall();
        else if (k === "batterySaver") game.applyPerf();
        else if (k === "volume") {
          sound.master = st.volume;
          musicPlayer.setVolume(st.volume);
        }
        else if (k === "music" && !st.music) sound.stopMusic();
        else if (k === "sounds") {
          sound.enabled = st.sounds;
          sound.unlock();
      // background music on by default; the Enter click lets the browser play it
      if (store.settings.music && !musicPlayer.playing) void musicPlayer.play(musicPlayer.current);
      // the YouTube player loads after the click, so the browser may still block it: try again on the next tap or key
      const once = () => {
        window.removeEventListener("pointerdown", once);
        window.removeEventListener("keydown", once);
        if (store.settings.music) musicPlayer.nudge();
      };
      setTimeout(() => {
        window.addEventListener("pointerdown", once);
        window.addEventListener("keydown", once);
      }, 1500);
          if (!st.sounds) sound.stopMusic();
        } else if (k === "pet" || k === "petType") await game.syncCat();
        else if (k === "minimaxSkin" || k === "claudeSkin") {
          await game.syncCast();
          ui.renderRoster();
          if (k === "minimaxSkin" && game.selected === "minimax") ui.renderCard("minimax");
          if (k === "claudeSkin" && game.selected === "claude") ui.renderCard("claude");
        }
      }
    });

    // refresh day/night when the clock passes sunset or sunrise
    setInterval(() => game.updateTimeOfDay(), 60_000);
    let last = performance.now();
    let frames = 0;
    game.app.ticker.add(() => {
      frames++;
      const now = performance.now();
      if (now - last > 1000) {
        ui.setFps((frames * 1000) / (now - last));
        frames = 0;
        last = now;
        ui.tickStatus();
      }
    });
    setP(1, t("title.ready"));
    start.disabled = false;
    start.textContent = t("title.enter");
    const enter = () => {
      window.clearInterval(titleTimer);
      sound.unlock();
      musicPlayer.resumeSaved();
      document.getElementById("loading")!.classList.add("gone");
      setTimeout(() => document.getElementById("loading")?.remove(), 700);
      game.centerOnGroup();
      // look again once everyone has stepped in (on phones the first look can land on an empty corner)
      setTimeout(() => game.centerOnGroup(), 1500);
      ui.welcome();
      if (DEMO) setTimeout(() => ui.toast(`${t("keys.demoHead")} — ${t("keys.demoBody")}`, () => ui.openSettings("keys")), 2000);
      if (!store.settings.roster.some((id) => store.hasKey(id))) {
        setTimeout(() => ui.toast("Tip: tap a character to say hi. Add AI keys in Settings to give them real work."), 900);
      }
    };
    start.onclick = enter;
    void getIndex;
  } catch (e) {
    console.error(e);
    msg.textContent = `Something went wrong while loading: ${(e as Error).message}`;
  }
}

void boot();
