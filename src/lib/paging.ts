export interface Pacer {
  (signal?: AbortSignal): Promise<void>;
  hold: (ms: number) => void;
}

export function createPacer(intervalMs: number): Pacer {
  const queue: { go: () => void; signal?: AbortSignal }[] = [];
  let last = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const pump = () => {
    timer = null;
    while (queue.length && queue[0].signal?.aborted) queue.shift()!.go();
    if (!queue.length) return;
    const wait = last + intervalMs - Date.now();
    if (wait > 0) {
      timer = setTimeout(pump, wait);
      return;
    }
    last = Date.now();
    queue.shift()!.go();
    if (queue.length) timer = setTimeout(pump, intervalMs);
  };

  const pace = ((signal?: AbortSignal) =>
    new Promise<void>((go) => {
      queue.push({ go, signal });
      if (!timer) pump();
    })) as Pacer;
  pace.hold = (ms) => {
    last = Math.max(last, Date.now() + ms - intervalMs);
  };
  return pace;
}

export async function pool<T>(items: T[], workers: number, run: (item: T) => Promise<void>, stop: () => boolean = () => false): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length && !stop()) await run(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(workers, items.length) }, worker));
}
