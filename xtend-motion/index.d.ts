import type { AnimationEasing, AnimationOutput, NumericKeyframe } from '@ccslabs/xtend-animation-engine';

export interface MotionPolicyState {
  readonly visible: boolean;
  readonly reduced: boolean;
  readonly reason: string;
}

export interface MotionPolicyReader {
  getSnapshot(): MotionPolicyState;
  subscribe(listener: (state: MotionPolicyState) => void): () => void;
}

export interface ProgressSource {
  /** null requests the static presentation, e.g. for an empty scroll range. */
  read(): number | null;
  subscribe(notify: () => void): () => void;
  readonly motionPolicy?: MotionPolicyReader;
}

export interface ManualSource extends ProgressSource {
  read(): number;
  setProgress(progress: number): void;
}

export interface MotionChapter {
  readonly id: string;
  readonly range: readonly [number, number];
}

export interface MotionTrack extends MotionChapter {
  /** Symbolic name for one property on one local target. */
  readonly target: string;
  readonly frames: readonly NumericKeyframe[];
  readonly easing?: AnimationEasing;
}

export interface MotionPlan {
  readonly chapters: readonly MotionChapter[];
  readonly tracks: readonly MotionTrack[];
}

export interface MotionSceneOptions {
  readonly source: ProgressSource;
  /** A fresh, exclusively owned output for each active property. */
  readonly targets: Readonly<Record<string, () => AnimationOutput>>;
  readonly onChapter?: (id: string) => void;
  readonly motionPolicy?: MotionPolicyReader;
  readonly diagnostics?: boolean;
}

export interface MotionScene {
  readonly chapter: string | null;
  setSource(source: ProgressSource): void;
  refresh(): void;
  release(): void;
  getDiagnostics(): Readonly<{
    requests: number;
    updates: number;
    chapterChanges: number;
    activeBindings: number;
    reductionReason: string | null;
  }> | null;
}

export declare function createManualSource(initial?: number): ManualSource;
export declare function createMotionScene(plan: MotionPlan, options: MotionSceneOptions): MotionScene;
