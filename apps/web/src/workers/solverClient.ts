import {
  DEFAULT_PACK_OPTIONS,
  packLoadPlan,
  type CargoItemInput,
  type ContainerSpec,
  type PackOptions,
  type PackResult,
} from '@loadcraft/engine';
import type { SolverWorkerRequest, SolverWorkerResponse } from './solver.worker';

export class SupersededError extends Error {
  readonly isSuperseded = true as const;

  constructor(message = 'Solve request superseded by a newer request') {
    super(message);
    this.name = 'SupersededError';
  }
}

export function isSupersededError(err: unknown): err is SupersededError {
  return (
    err instanceof SupersededError ||
    (typeof err === 'object' &&
      err !== null &&
      'isSuperseded' in err &&
      (err as { isSuperseded?: unknown }).isSuperseded === true)
  );
}

export interface WorkerLike {
  onmessage: ((event: MessageEvent<SolverWorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror?: ((event: MessageEvent<unknown>) => void) | null;
  postMessage(message: SolverWorkerRequest): void;
  terminate(): void;
}

interface PendingRequest {
  id: number;
  resolve: (result: PackResult) => void;
  reject: (reason: Error) => void;
}

let workerInstance: WorkerLike | null = null;
let customWorkerFactory: (() => WorkerLike) | null = null;
let sequenceId = 0;
let activeRequestId = 0;
const pendingRequests = new Map<number, PendingRequest>();

export function setWorkerFactoryForTests(factory: (() => WorkerLike) | null): void {
  terminate();
  customWorkerFactory = factory;
}

function rejectAllPending(error: Error): void {
  const entries = Array.from(pendingRequests.values());
  pendingRequests.clear();
  for (const entry of entries) {
    entry.reject(error);
  }
}

function attachWorkerHandlers(instance: WorkerLike): void {
  instance.onmessage = (event: MessageEvent<SolverWorkerResponse>): void => {
    const msg = event.data;
    if (!msg || typeof msg.id !== 'number') {
      return;
    }

    const pending = pendingRequests.get(msg.id);
    if (!pending) {
      // Stale or already-superseded response: discard silently
      return;
    }
    pendingRequests.delete(msg.id);

    if (msg.id !== activeRequestId) {
      pending.reject(new SupersededError());
      return;
    }

    if (msg.ok) {
      pending.resolve(msg.result);
    } else {
      pending.reject(new Error(msg.error || 'Solver worker failed'));
    }
  };

  instance.onerror = (event: ErrorEvent): void => {
    const message = event?.message || 'Unhandled error inside solver Web Worker';
    const broken = workerInstance;
    workerInstance = null;
    try {
      broken?.terminate();
    } catch {
      // ignore teardown failure
    }
    rejectAllPending(new Error(message));
  };

  instance.onmessageerror = (): void => {
    rejectAllPending(new Error('Failed to deserialize message from solver Web Worker'));
  };
}

function getOrCreateWorker(): WorkerLike | null {
  if (workerInstance) {
    return workerInstance;
  }

  if (customWorkerFactory) {
    workerInstance = customWorkerFactory();
    attachWorkerHandlers(workerInstance);
    return workerInstance;
  }

  if (typeof Worker !== 'undefined') {
    const realWorker = new Worker(new URL('./solver.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerInstance = realWorker as unknown as WorkerLike;
    attachWorkerHandlers(workerInstance);
    return workerInstance;
  }

  return null;
}

export function solveAsync(
  container: ContainerSpec,
  items: CargoItemInput[],
  options: Partial<PackOptions> = DEFAULT_PACK_OPTIONS,
): Promise<PackResult> {
  const requestId = ++sequenceId;
  activeRequestId = requestId;

  // Reject any stale in-flight requests so rapid UI edits never race
  if (pendingRequests.size > 0) {
    const stale = Array.from(pendingRequests.values());
    pendingRequests.clear();
    for (const req of stale) {
      req.reject(new SupersededError());
    }
  }

  const normalizedOptions: PackOptions = {
    ...DEFAULT_PACK_OPTIONS,
    ...options,
  };

  const worker = getOrCreateWorker();
  if (!worker) {
    // Non-browser fallback (e.g. Node unit checks without Worker global)
    return new Promise<PackResult>((resolve, reject) => {
      pendingRequests.set(requestId, { id: requestId, resolve, reject });
      queueMicrotask(() => {
        const current = pendingRequests.get(requestId);
        if (!current) {
          return;
        }
        pendingRequests.delete(requestId);
        if (requestId !== activeRequestId) {
          current.reject(new SupersededError());
          return;
        }
        try {
          const result = packLoadPlan(container, items, normalizedOptions);
          current.resolve(result);
        } catch (err: unknown) {
          current.reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    });
  }

  return new Promise<PackResult>((resolve, reject) => {
    pendingRequests.set(requestId, { id: requestId, resolve, reject });
    try {
      worker.postMessage({
        id: requestId,
        container,
        items,
        options: normalizedOptions,
      });
    } catch (err: unknown) {
      pendingRequests.delete(requestId);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

export function terminate(): void {
  activeRequestId = ++sequenceId;
  const active = workerInstance;
  workerInstance = null;
  if (active) {
    try {
      active.terminate();
    } catch {
      // ignore termination errors
    }
  }
  if (pendingRequests.size > 0) {
    rejectAllPending(new SupersededError('Solver worker terminated'));
  }
}

export const solverClient = {
  solveAsync,
  terminate,
  SupersededError,
  isSupersededError,
};
