export declare const RMT_KERNEL_SCHEDULER_SCHEMA: 'xtend.rmt.kernel-scheduler.v1';
export declare const RMT_KERNEL_WORK_REQUEST_SCHEMA: 'xtend.rmt.kernel-work.v1';
export declare const RMT_KERNEL_JOB_SCHEMA: 'xtend.rmt.kernel-job.v1';
export declare const RMT_KERNEL_JOB_EVENT_SCHEMA: 'xtend.rmt.kernel-job-event.v1';

export type RmtSchedulerLane = 'user-blocking' | 'visible' | 'transition' | 'idle' | 'background' | 'diagnostics';
export type RmtSchedulerStrategy = 'microtask' | 'after_paint' | 'idle';
export type RmtSchedulerJobStatus = 'queued' | 'running' | 'waiting' | 'yielded' | 'completed' | 'failed' | 'cancelled' | 'aborted' | 'panic_blocked';

/** Structural cancellation contract; native signal types are inferred from the host port. */
export interface RmtAbortSignal {
  readonly aborted: boolean;
  readonly reason?: unknown;
}
export interface RmtAbortController<S extends RmtAbortSignal = RmtAbortSignal> {
  readonly signal: S;
  abort(reason?: unknown): void;
}
export interface RmtIdleDeadline {
  readonly didTimeout: boolean;
  timeRemaining(): number;
}

export interface RmtKernelWorkRequest {
  readonly schema?: typeof RMT_KERNEL_WORK_REQUEST_SCHEMA;
  readonly id?: string;
  readonly endpointName?: string;
  readonly scope?: string;
  readonly rootId?: string;
  readonly lane?: RmtSchedulerLane;
  readonly priority?: number;
  readonly deadlineMs?: number;
  readonly timeoutMs?: number;
  readonly delayMs?: number;
  readonly budgetClass?: string;
  readonly maxChunkMs?: number;
  readonly coalesceKey?: string;
  readonly strategy?: RmtSchedulerStrategy;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface RmtJobContext<S extends RmtAbortSignal = RmtAbortSignal> {
  readonly schema: 'xtend.rmt.kernel-job-context.v1';
  readonly jobId: string;
  readonly endpointName: string;
  readonly scope: string;
  readonly rootId: string;
  readonly lane: RmtSchedulerLane;
  readonly priority: number;
  readonly deadlineMs: number;
  readonly budgetClass: string;
  readonly maxChunkMs: number;
  readonly signal: S | null;
  readonly metadata: Readonly<Record<string, unknown>>;
  now(): number;
  shouldYield(): boolean;
  yield(reason?: string): Promise<void>;
}

export interface RmtKernelJobSnapshot {
  readonly schema: typeof RMT_KERNEL_JOB_SCHEMA;
  readonly id: string;
  readonly status: RmtSchedulerJobStatus;
  readonly reason: string;
  readonly request: Readonly<RmtKernelWorkRequest>;
  readonly createdAt: number;
  readonly startedAt: number;
  readonly finishedAt: number;
  readonly yieldCount: number;
}
export interface RmtJobHandle<T = unknown, S extends RmtAbortSignal = RmtAbortSignal> extends PromiseLike<T> {
  readonly schema: typeof RMT_KERNEL_JOB_SCHEMA;
  readonly id: string;
  readonly status: RmtSchedulerJobStatus;
  readonly reason: string;
  readonly result: Promise<T>;
  readonly signal: S | null;
  cancel(reason?: string): boolean;
  snapshot(): RmtKernelJobSnapshot;
  catch<TResult = never>(onRejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null): Promise<T | TResult>;
  finally(onFinally?: (() => void) | null): Promise<T>;
}

export interface RmtSchedulerHostPort<S extends RmtAbortSignal = RmtAbortSignal> {
  readonly schema?: string;
  now(): number;
  queueMicrotask(callback: () => void): unknown;
  setTimeout(callback: () => void, delayMs: number): unknown;
  clearTimeout(handle: unknown): void;
  createAbortController(): RmtAbortController<S> | null;
  requestAnimationFrame?(callback: (timestamp: number) => void): unknown;
  cancelAnimationFrame?(handle: unknown): void;
  requestIdleCallback?(callback: (deadline: RmtIdleDeadline) => void, options?: { timeout?: number }): unknown;
  cancelIdleCallback?(handle: unknown): void;
  postTask?(callback: () => void, options?: { priority?: string; signal?: S }): PromiseLike<unknown> | unknown;
}
export interface RmtSchedulerTelemetry {
  readonly scheduled: number;
  readonly completed: number;
  readonly failed: number;
  readonly cancelled: number;
  readonly aborted: number;
  readonly panicBlocked: number;
  readonly yielded: number;
  readonly coalesced: number;
  readonly observerErrors: number;
  readonly diagnosticsDropped: number;
}
export interface RmtKernelSchedulerSnapshot extends Readonly<Record<string, unknown>> {
  readonly schema: typeof RMT_KERNEL_SCHEDULER_SCHEMA;
  readonly disposed: boolean;
  readonly pressureLevel: string;
  readonly activeJobId: string | null;
  readonly pendingJobIds: readonly string[];
  readonly counts: Readonly<Record<RmtSchedulerJobStatus, number>>;
  readonly telemetry: RmtSchedulerTelemetry;
  readonly diagnosticCount: number;
}

export interface RmtKernelSchedulerOptions<S extends RmtAbortSignal = RmtAbortSignal> {
  readonly hostPort: RmtSchedulerHostPort<S>;
  readonly observer?: ((event: Readonly<Record<string, unknown>>) => void) | { onJobEvent(event: Readonly<Record<string, unknown>>): void };
  readonly isBlocked?: (request: Readonly<RmtKernelWorkRequest>) => boolean;
  /** Default 200; nonnegative safe integer or Infinity. Zero disables terminal retention. */
  readonly maxCompletedJobs?: number;
  /** Default 200; FIFO error retention. Zero retains no diagnostics; invalid values use 200. */
  readonly maxDiagnostics?: number;
  /** Default 64 consecutive microtask pumps before yielding through the host timer. */
  readonly maxMicrotaskTurns?: number;
}
export interface RmtKernelScheduler<S extends RmtAbortSignal = RmtAbortSignal> {
  readonly schema: typeof RMT_KERNEL_SCHEDULER_SCHEMA;
  readonly lanes: readonly RmtSchedulerLane[];
  schedule<T>(request: RmtKernelWorkRequest, work: (context: RmtJobContext<S>) => T | PromiseLike<T>): RmtJobHandle<T, S>;
  scheduleEndpoint<T>(endpointName: string, scope: string, work: (context: RmtJobContext<S>) => T | PromiseLike<T>, request?: RmtKernelWorkRequest): RmtJobHandle<T, S>;
  updatePressure(input: string | { level?: string }): string;
  getJob(jobId: string): RmtJobHandle<unknown, S> | null;
  listDiagnostics(): ReadonlyArray<Readonly<Record<string, unknown>>>;
  snapshot(): RmtKernelSchedulerSnapshot;
  dispose(reason?: string): boolean;
}
export declare const RMT_SCHEDULER_LANES: readonly RmtSchedulerLane[];
export declare const RMT_SCHEDULER_JOB_STATUSES: readonly RmtSchedulerJobStatus[];
export declare function createRmtKernelScheduler<S extends RmtAbortSignal = RmtAbortSignal>(options: RmtKernelSchedulerOptions<S>): RmtKernelScheduler<S>;
declare const api: {
  readonly RMT_KERNEL_SCHEDULER_SCHEMA: typeof RMT_KERNEL_SCHEDULER_SCHEMA;
  readonly RMT_KERNEL_WORK_REQUEST_SCHEMA: typeof RMT_KERNEL_WORK_REQUEST_SCHEMA;
  readonly RMT_KERNEL_JOB_SCHEMA: typeof RMT_KERNEL_JOB_SCHEMA;
  readonly RMT_KERNEL_JOB_EVENT_SCHEMA: typeof RMT_KERNEL_JOB_EVENT_SCHEMA;
  readonly RMT_SCHEDULER_LANES: typeof RMT_SCHEDULER_LANES;
  readonly RMT_SCHEDULER_JOB_STATUSES: typeof RMT_SCHEDULER_JOB_STATUSES;
  readonly createRmtKernelScheduler: typeof createRmtKernelScheduler;
};
export default api;
