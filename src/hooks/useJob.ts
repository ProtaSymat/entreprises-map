import { useEffect, useRef, useState } from "react";
import type { Task, TaskResult } from "../lib/analysisTasks";
import { compute } from "../lib/workerClient";

export interface Job<T extends Task, R> {
  task: T;
  finish: (result: TaskResult<T>) => R;
}

export function useJob<T extends Task, R>(job: Job<T, R> | null): { result: R | null; busy: boolean } {
  const [state, setState] = useState<{ result: R | null; busy: boolean }>({ result: null, busy: false });
  const latest = useRef(0);

  useEffect(() => {
    const id = ++latest.current;
    if (!job) {
      setState({ result: null, busy: false });
      return;
    }
    setState((s) => ({ result: s.result, busy: true }));
    compute(job.task)
      .then((r) => {
        if (id === latest.current) setState({ result: job.finish(r), busy: false });
      })
      .catch(() => {
        if (id === latest.current) setState({ result: null, busy: false });
      });
  }, [job]);

  return state;
}
