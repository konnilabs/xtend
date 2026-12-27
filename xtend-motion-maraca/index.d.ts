import type { MotionPlan, ProgressSource } from '@ccslabs/xtend-motion';
import type { AnimationStyleProperty } from '@ccslabs/xtend-animation-engine';

export interface MaracaMotionTarget {
  readonly surfaceId: string;
  readonly property: AnimationStyleProperty;
}
interface MaracaMotionOptions {
  readonly id: string;
  readonly targets: Readonly<Record<string, MaracaMotionTarget>>;
  readonly signal?: AbortSignal;
  readonly onChapter?: (id: string) => void;
}
export interface MaracaMotionPlanBinding extends MaracaMotionOptions {
  /** Required for an app scroll root, optional for document scrolling. */
  readonly scrollContainer?: Element;
  /** Required only for a manual scene. */
  readonly manualSource?: ProgressSource;
}
export interface MaracaMotionScene extends MaracaMotionOptions {
  readonly plan: MotionPlan;
  /** Document scrolling defaults to the application root. A nested scroller needs its own content surface. */
  readonly source: ProgressSource
    | { readonly kind: 'scroll'; readonly root: 'document'; readonly containerId?: string }
    | { readonly kind: 'scroll'; readonly root: 'app'; readonly containerId: string };
}
export interface MaracaMotionSnapshot {
  readonly id: string;
  readonly rootId: string;
  readonly status: 'pending' | 'active' | 'suspended' | 'disposed';
  readonly chapter: string | null;
  readonly progress: number | null;
  readonly reductionReason: string | null;
  readonly activeBindings: number;
  readonly jobs: number;
  readonly pendingJobs: number;
  readonly frames: number;
  readonly pendingFrames: number;
  readonly chapterChanges: number;
  readonly updates: number;
  readonly cancellations: number;
}
export interface MaracaMotionBinding {
  readonly ready: Promise<MaracaMotionSnapshot>;
  snapshot(): MaracaMotionSnapshot;
  suspend(): void;
  resume(): Promise<MaracaMotionSnapshot>;
  refresh(): void;
  dispose(): void;
}
export interface MaracaMotionPorts {
  readonly frame?: { requestFrame(callback: () => void): unknown; cancelFrame(handle: unknown): void };
  /** Optional additional host restriction. Cannot extend the renderer's grants. */
  readonly canCommit?: (target: MaracaMotionTarget) => boolean;
  readonly onError?: (error: unknown) => void;
}
export interface MaracaMotionHost<F> {
  readonly createPlanRuntime: F;
  mount(facade: { getSurfaceBoundary(id: string): unknown }, scene: MaracaMotionScene): MaracaMotionBinding;
  /** Validate all scenes before resolving one against the application's explicit grants. */
  mountPlan(facade: { getSurfaceBoundary(id: string): unknown }, document: unknown, spec: MaracaMotionPlanBinding): MaracaMotionBinding;
}
/** The factory retains the original overloads, and is called once by Maraca itself. */
export declare function createMaracaMotionHost<F extends (...args: never[]) => unknown>(
  createPlanRuntime: F, ports?: MaracaMotionPorts
): MaracaMotionHost<F>;
