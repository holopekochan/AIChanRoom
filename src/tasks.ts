// A real task given to a character: the AI request runs while she walks to her desk and types.
import { runTask, type Msg } from "./ai";
import { store } from "./store";

export type TaskState = "queued" | "running" | "done" | "error";

export class Task {
  id = Math.random().toString(36).slice(2);
  charId: string;
  prompt: string;
  history: Msg[];
  text = "";
  state: TaskState = "queued";
  error = "";
  started = 0;
  finished = 0;
  newChars = 0; // characters arrived since the brain last looked (feeds the PC screen)
  ctl = new AbortController();
  meeting: boolean;
  cancelled = false;
  external = false;
  /** what the agent is asking the player, while it waits for approval or an answer */
  waiting: string | null = null;
  /** a build or test just broke: she reacts once, then carries on */
  flop: string | null = null;
  private listeners: ((t: Task) => void)[] = [];

  static createExternal(charId: string, prompt: string): Task {
    const t = new Task(charId, prompt, [], false);
    t.external = true;
    t.state = "running";
    t.started = performance.now();
    return t;
  }

  /** the open question, if this task is still running */
  get asking(): string | null {
    return this.state === "running" ? this.waiting : null;
  }

  feedExternal(chunk: string) {
    if (this.state !== "running") return;
    this.text += chunk;
    this.newChars += Math.max(4, chunk.length);
    this.emit();
  }

  completeExternal(summary?: string) {
    if (this.state !== "running" && this.state !== "queued") return;
    if (summary) this.text = summary;
    this.state = "done";
    this.finished = performance.now();
    this.emit();
  }

  failExternal(err: string) {
    if (this.state !== "running" && this.state !== "queued") return;
    this.error = err || "External agent error";
    this.state = "error";
    this.finished = performance.now();
    this.emit();
  }

  constructor(charId: string, prompt: string, history: Msg[], meeting = false) {
    this.charId = charId;
    this.prompt = prompt;
    this.history = history;
    this.meeting = meeting;
  }

  on(fn: (t: Task) => void) {
    this.listeners.push(fn);
  }
  private emit() {
    for (const l of this.listeners) l(this);
  }

  async start() {
    if (this.external) return;
    if (this.state !== "queued") return;
    this.state = "running";
    this.started = performance.now();
    this.emit();
    try {
      const msgs: Msg[] = [...this.history, { role: "user", content: this.prompt }];
      const full = await runTask(
        this.charId,
        msgs,
        (d) => {
          this.text += d;
          this.newChars += Math.max(1, d.length);
          this.emit();
        },
        this.ctl.signal,
      );
      if (full && full.length >= this.text.length) this.text = full;
      this.state = "done";
    } catch (e) {
      this.state = "error";
      this.cancelled = this.ctl.signal.aborted;
      this.error = this.cancelled ? "Stopped." : (e as Error).message === "NO_KEY" ? "NO_KEY" : (e as Error).message || String(e);
    }
    this.finished = performance.now();
    this.emit();
  }

  cancel() {
    if (this.state === "queued" || this.external) {
      this.ctl.abort();
      this.state = "error";
      this.cancelled = true;
      this.error = "Stopped.";
      this.finished = performance.now();
      this.emit();
      return;
    }
    this.ctl.abort();
  }
}

/** History sent with a new task: the last few turns of this character's chat. */
export function historyFor(charId: string, turns = 8): Msg[] {
  // keep only clean question/answer pairs, so roles always alternate and start with the player
  const list = store.chat(charId);
  const out: Msg[] = [];
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const next = list[i + 1];
    if (e.role === "user" && next && next.role === "assistant" && !next.error) {
      out.push({ role: "user", content: e.content }, { role: "assistant", content: next.content });
      i++;
    }
  }
  const tail = out.slice(-turns);
  while (tail.length && tail[0].role !== "user") tail.shift();
  return tail;
}
