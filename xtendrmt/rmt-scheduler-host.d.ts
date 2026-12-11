import type { RmtSchedulerHostPort as KernelHostPort, RmtIdleDeadline } from '@ccslabs/xtend-rmt-kernel';

export interface RmtSchedulerHostOptions {
  readonly hostPort?: Partial<KernelHostPort<AbortSignal>> & {
    scheduleTimeout?(callback: () => void, delayMs: number): unknown;
    scheduleAnimationFrame?(callback: (timestamp: number) => void): unknown;
    scheduleIdleCallback?(callback: (deadline: RmtIdleDeadline) => void, options?: { timeout?: number }): unknown;
  };
  readonly globalTarget?: unknown;
  readonly preferPostTask?: boolean;
}
export declare function createRmtSchedulerHostPort(options?: RmtSchedulerHostOptions): KernelHostPort<AbortSignal>;
