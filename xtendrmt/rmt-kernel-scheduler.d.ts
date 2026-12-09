import type {
  RmtSchedulerLane as CanonicalLane,
  RmtSchedulerJobStatus as CanonicalStatus,
  RmtJobContext as CanonicalContext,
  RmtJobHandle as CanonicalHandle,
  RmtKernelJobSnapshot as CanonicalSnapshot
} from '@ccslabs/xtend-rmt-kernel';

export declare const RMT_KERNEL_SCHEDULER_SCHEMA: 'xtend.rmt.kernel-scheduler.v1';
export declare const RMT_KERNEL_WORK_REQUEST_SCHEMA: 'xtend.rmt.kernel-work.v1';
export declare const RMT_KERNEL_JOB_SCHEMA: 'xtend.rmt.kernel-job.v1';
export declare const RMT_KERNEL_JOB_EVENT_SCHEMA: 'xtend.rmt.kernel-job-event.v1';

export type RmtSchedulerLane = CanonicalLane;
export type RmtSchedulerJobStatus = CanonicalStatus;

export interface RmtKernelWorkRequest {
  readonly schema?: typeof RMT_KERNEL_WORK_REQUEST_SCHEMA;
  readonly id?: string;
  readonly endpointName?: string;
  readonly endpoint?: string;
  /** @deprecated Compatibility alias for strategy. */
  readonly kind?: string;
  readonly scope?: string;
  readonly rootId?: string;
  readonly lane?: RmtSchedulerLane | string;
  readonly priority?: number;
  readonly deadlineMs?: number;
  readonly timeoutMs?: number;
  readonly delayMs?: number;
  /** @deprecated Compatibility alias for delayMs. */
  readonly delay?: number;
  readonly budgetClass?: string;
  /** @deprecated Compatibility alias for budgetClass. */
  readonly budget?: { readonly class?: string };
  readonly maxChunkMs?: number;
  /** @deprecated Compatibility alias for maxChunkMs. */
  readonly chunking?: { readonly maxChunkMs?: number };
  readonly coalesceKey?: string;
  readonly strategy?: 'microtask' | 'after_paint' | 'idle' | string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface RmtJobContext extends CanonicalContext<AbortSignal> {}

export interface RmtKernelJobSnapshot extends Omit<CanonicalSnapshot, 'request'> {
  readonly request: Readonly<RmtKernelWorkRequest>;
}

export interface RmtJobHandle<T = unknown> extends Omit<CanonicalHandle<T, AbortSignal>, 'snapshot'> {
  snapshot(): RmtKernelJobSnapshot;
}

export interface RmtSchedulerHostPort {
  readonly schema?: string;
  now(): number;
  queueMicrotask?(callback: () => void): unknown;
  setTimeout?(callback: () => void, delayMs: number): unknown;
  clearTimeout?(handle: unknown): void;
  requestAnimationFrame?(callback: FrameRequestCallback): unknown;
  cancelAnimationFrame?(handle: unknown): void;
  requestIdleCallback?(callback: (deadline: IdleDeadline) => void, options?: { timeout?: number }): unknown;
  cancelIdleCallback?(handle: unknown): void;
  postTask?(callback: () => void, options?: { priority?: string; signal?: AbortSignal }): Promise<unknown> | unknown;
  createAbortController?(): AbortController | null;
}

export interface RmtKernelSchedulerOptions {
  readonly hostPort?: RmtSchedulerHostPort;
  readonly host?: RmtSchedulerHostPort;
  readonly observer?: ((event: Readonly<Record<string, unknown>>) => void) | { onJobEvent(event: Readonly<Record<string, unknown>>): void };
  readonly observerPort?: ((event: Readonly<Record<string, unknown>>) => void) | { onJobEvent(event: Readonly<Record<string, unknown>>): void };
  readonly panicMonitor?: { getSnapshot(): Readonly<Record<string, unknown>> };
  readonly isPanicBlocked?: (request: Readonly<RmtKernelWorkRequest>) => boolean;
  /** Canonical admission predicate forwarded by external composition adapters. */
  readonly isBlocked?: (request: Readonly<RmtKernelWorkRequest>) => boolean;
  /** Accepted compatibility option; has no effect on request normalization. */
  readonly strict?: boolean;
  readonly allowLegacyLanes?: boolean;
  readonly preferPostTask?: boolean;
  /** Terminal handles retained by getJob: default 200; nonnegative safe integer or Infinity.
   * Zero retains no terminal history; invalid values use 200. Active jobs and held handles survive eviction. */
  readonly maxCompletedJobs?: number;
  /** Observer errors retained FIFO: default 200; nonnegative safe integer or Infinity.
   * Zero disables retention; invalid values use 200. Cumulative telemetry remains available. */
  readonly maxDiagnostics?: number;
  /** Maximum consecutive microtask pumps before allowing host timers/input to run (default 64). */
  readonly maxMicrotaskTurns?: number;
  readonly globalTarget?: unknown;
}

export interface RmtKernelScheduler {
  readonly schema: typeof RMT_KERNEL_SCHEDULER_SCHEMA;
  readonly lanes: readonly RmtSchedulerLane[];
  schedule<T>(request: RmtKernelWorkRequest, work: (context: RmtJobContext) => T | PromiseLike<T>): RmtJobHandle<T>;
  scheduleEndpoint<T>(endpointName: string, scope: string, work: (context: RmtJobContext) => T | PromiseLike<T>, request?: RmtKernelWorkRequest): RmtJobHandle<T>;
  updatePressure(input: string | { level?: string }): string;
  getJob(jobId: string): RmtJobHandle | null;
  listDiagnostics(): ReadonlyArray<Readonly<Record<string, unknown>>>;
  snapshot(): Readonly<Record<string, unknown>>;
  dispose(reason?: string): boolean;
}

export declare const RMT_SCHEDULER_LANES: readonly RmtSchedulerLane[];
export declare const RMT_SCHEDULER_JOB_STATUSES: readonly RmtSchedulerJobStatus[];
export declare function createRmtKernelScheduler(options?: RmtKernelSchedulerOptions): RmtKernelScheduler;
