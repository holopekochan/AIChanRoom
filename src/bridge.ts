import type { Game } from "./game";
import { DEMO } from "./store";

export interface BridgeState {
  connected: boolean;
  clis: { agy: boolean; claude: boolean; codex: boolean };
  hooks: { agy: boolean; claude: boolean; codex: boolean };
  /** hooks set up by an older version, missing the newer events */
  hooksStale: { agy: boolean; claude: boolean; codex: boolean };
  mcp: { agy: boolean; claude: boolean; codex: boolean };
}

export const bridgeState: BridgeState = {
  connected: false,
  clis: { agy: false, claude: false, codex: false },
  hooks: { agy: false, claude: false, codex: false },
  hooksStale: { agy: false, claude: false, codex: false },
  mcp: { agy: false, claude: false, codex: false },
};

export function connectBridge(game: Game, onUpdate?: () => void) {
  if (DEMO) return;
  let es: EventSource | null = null;
  let retryTimer: number | null = null;

  const sendReport = () => {
    if (!bridgeState.connected) return;
    fetch(`${location.origin}/api/aichan/room-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(game.roomSnapshot()),
    }).catch(() => {});
  };

  const open = () => {
    try {
      es = new EventSource(`${location.origin}/api/aichan/events`);
    } catch {
      return;
    }
    es.onopen = () => {
      bridgeState.connected = true;
      onUpdate?.();
      sendReport();
    };
    es.onmessage = (e) => {
      let msg: any;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (msg.type === "init") {
        if (msg.clis) bridgeState.clis = msg.clis;
        if (msg.hooks) bridgeState.hooks = msg.hooks;
        if (msg.hooksStale) bridgeState.hooksStale = msg.hooksStale;
        if (msg.mcp) bridgeState.mcp = msg.mcp;
        bridgeState.connected = true;
        if (Array.isArray(msg.activeExternal)) {
          for (const st of msg.activeExternal) game.applyExternalStatus(st);
        }
        onUpdate?.();
        sendReport();
      } else if (msg.type === "status") {
        game.applyExternalStatus(msg);
        sendReport();
      }
    };
    es.onerror = () => {
      bridgeState.connected = false;
      onUpdate?.();
      es?.close();
      es = null;
      if (retryTimer === null) {
        retryTimer = window.setTimeout(() => {
          retryTimer = null;
          open();
        }, 4000);
      }
    };
  };

  open();
  window.setInterval(sendReport, 5000);
  game.on("room", sendReport);
  game.on("cast", sendReport);
}
