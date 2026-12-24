// CHG-029: run one fixed format pattern with a time budget. Legacy PCRE stops a runaway
// match at its backtrack limit and @preg_match_all then gives no hits; Node's regex engine
// has no such limit and cannot be interrupted on the main thread, so the pattern runs in a
// worker thread that is terminated when the budget runs out. Jobs run one at a time; each
// gets the full budget, counted from when the worker is ready to take it.
import { Worker } from "node:worker_threads";

// Evaluated as a CommonJS worker script (eval: true), so it needs no separate build file.
const WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
const re = new RegExp(workerData.source, workerData.flags);
parentPort.on("message", (msg) => {
  const out = [];
  for (const m of msg.text.matchAll(re)) out.push(m[0]);
  parentPort.postMessage({ id: msg.id, out });
});
`;

interface Job {
  id: number;
  text: string;
  resolve: (out: string[]) => void;
  reject: (err: Error) => void;
  timer?: NodeJS.Timeout;
}

export class BudgetedRegex {
  private worker: Worker | null = null;
  private ready = false;
  private running: Job | null = null;
  private readonly queue: Job[] = [];
  private nextId = 1;

  constructor(
    private readonly source: string,
    private readonly flags: string,
    private readonly budgetMs: number,
  ) {}

  /** All full-match strings, in order; [] when the budget runs out (legacy limit-hit result). */
  matchAll(text: string): Promise<string[]> {
    return new Promise((resolve, reject) => {
      this.queue.push({ id: this.nextId++, text, resolve, reject });
      this.pump();
    });
  }

  private spawn(): void {
    const w = new Worker(WORKER_SOURCE, {
      eval: true,
      workerData: { source: this.source, flags: this.flags },
    });
    this.worker = w;
    this.ready = false;
    w.on("online", () => {
      if (this.worker !== w) return;
      this.ready = true;
      this.pump();
    });
    w.on("message", (msg: { id: number; out: string[] }) => {
      if (this.worker === w && this.running && msg.id === this.running.id) this.settle(msg.out);
    });
    // A crash is a detection error, not a limit hit: reject so the caller's error path runs.
    w.on("error", (err) => this.crashed(w, err));
    w.on("exit", (code) => {
      if (this.worker === w) this.crashed(w, new Error(`format worker exited (${code})`));
    });
    this.updateRef();
  }

  // Referenced only while it has work (starting, running or queued), so pending checks keep
  // the process alive and an idle worker never does. Called after the listeners are attached:
  // adding a "message" listener re-references the worker's port.
  private updateRef(): void {
    if (!this.worker) return;
    if (this.running || this.queue.length > 0) this.worker.ref();
    else this.worker.unref();
  }

  private crashed(w: Worker, err: Error): void {
    if (this.worker !== w) return;
    this.worker = null;
    this.ready = false;
    const job = this.running;
    this.running = null;
    if (job) {
      clearTimeout(job.timer);
      job.reject(err);
    }
    this.pump();
  }

  private pump(): void {
    if (this.running || this.queue.length === 0) return;
    if (!this.worker) this.spawn();
    if (!this.ready || !this.worker) return; // resumes on "online"
    const job = this.queue.shift() as Job;
    this.running = job;
    job.timer = setTimeout(() => this.timeout(job), this.budgetMs);
    this.worker.postMessage({ id: job.id, text: job.text });
    this.updateRef();
  }

  private settle(out: string[]): void {
    const job = this.running;
    if (!job) return;
    clearTimeout(job.timer);
    this.running = null;
    job.resolve(out);
    this.pump();
    this.updateRef();
  }

  private timeout(job: Job): void {
    if (this.running !== job) return;
    const w = this.worker;
    this.worker = null; // detach first so its exit event is ignored
    this.ready = false;
    if (w) void w.terminate();
    this.settle([]);
  }
}
