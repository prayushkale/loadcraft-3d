import {
  DEFAULT_PACK_OPTIONS,
  packLoadPlan,
  type CargoItemInput,
  type ContainerSpec,
  type PackOptions,
  type PackResult,
} from '@loadcraft/engine';

export interface SolverWorkerRequest {
  id: number;
  container: ContainerSpec;
  items: CargoItemInput[];
  options: PackOptions;
}

export type SolverWorkerResponse =
  | { id: number; ok: true; result: PackResult }
  | { id: number; ok: false; error: string };

interface WorkerGlobalTarget {
  onmessage: ((event: MessageEvent<SolverWorkerRequest>) => void) | null;
  postMessage(message: SolverWorkerResponse): void;
}

const workerScope = self as unknown as WorkerGlobalTarget;

workerScope.onmessage = (event: MessageEvent<SolverWorkerRequest>): void => {
  const payload = event.data;
  if (!payload || typeof payload.id !== 'number') {
    return;
  }

  try {
    const mergedOptions: PackOptions = {
      ...DEFAULT_PACK_OPTIONS,
      ...payload.options,
    };
    const result = packLoadPlan(payload.container, payload.items, mergedOptions);
    workerScope.postMessage({ id: payload.id, ok: true, result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    workerScope.postMessage({ id: payload.id, ok: false, error: message });
  }
};
