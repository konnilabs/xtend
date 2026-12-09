import type { RmtKernelWorkRequest as KernelWorkRequest, RmtSchedulerLane } from '@ccslabs/xtend-rmt-kernel';
import type { RmtKernelWorkRequest } from './rmt-kernel-scheduler.js';

export declare function isLegacyRmtSchedulerLane(value: unknown): boolean;
export declare function normalizeRmtSchedulerLane(value: unknown, options?: {
  readonly allowLegacy?: boolean;
  readonly fallback?: RmtSchedulerLane;
}): RmtSchedulerLane;

export declare function normalizeRmtSchedulerRequest(input?: RmtKernelWorkRequest & {
  readonly kind?: string;
  readonly delay?: number;
  readonly budget?: { readonly class?: string };
  readonly chunking?: { readonly maxChunkMs?: number };
}, options?: { readonly allowLegacyLanes?: boolean; readonly defaultPriority?: number }): KernelWorkRequest;
