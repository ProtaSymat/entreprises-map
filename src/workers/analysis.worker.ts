import { runTask, transferablesOf, type Task } from "../lib/analysisTasks";

interface WorkerScope {
  onmessage: ((e: MessageEvent<{ id: number; task: Task }>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (e) => {
  const { id, task } = e.data;
  try {
    const result = runTask(task);
    scope.postMessage({ id, result }, transferablesOf(result));
  } catch (err) {
    scope.postMessage({ id, error: err instanceof Error ? err.message : String(err) }, []);
  }
};
