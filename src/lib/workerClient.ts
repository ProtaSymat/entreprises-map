import { runTask, type Task, type TaskResult } from "./analysisTasks";

interface Waiting {
  task: Task;
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
}

let worker: Worker | null | undefined;
let nextId = 0;
const waiting = new Map<number, Waiting>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === "undefined") return (worker = null);
  try {
    worker = new Worker(new URL("../workers/analysis.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return (worker = null);
  }
  worker.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
    const w = waiting.get(e.data.id);
    if (!w) return;
    waiting.delete(e.data.id);
    if (e.data.error !== undefined) w.reject(new Error(e.data.error));
    else w.resolve(e.data.result);
  };
  worker.onerror = () => {
    worker?.terminate();
    worker = null;
    const left = [...waiting.values()];
    waiting.clear();
    for (const w of left) {
      try {
        w.resolve(runTask(w.task));
      } catch (e) {
        w.reject(e instanceof Error ? e : new Error(String(e)));
      }
    }
  };
  return worker;
}

export function compute<T extends Task>(task: T): Promise<TaskResult<T>> {
  const w = getWorker();
  if (!w) return new Promise((resolve) => resolve(runTask(task)));
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    waiting.set(id, { task, resolve: resolve as (v: unknown) => void, reject });
    w.postMessage({ id, task });
  });
}
