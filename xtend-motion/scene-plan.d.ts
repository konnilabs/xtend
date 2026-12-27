import type { MotionChapter, MotionTrack } from './index.js';

export const MOTION_SCENE_PLAN_SCHEMA: 'xtend.motion.scene-plan.v1';
export type ScenePlanSource = { readonly kind: 'manual' } |
  { readonly kind: 'scroll'; readonly root: 'document' | 'app' };
export type ScenePlanTrack = Required<MotionTrack> & (
  | { readonly property: 'rotate'; readonly unit: 'deg' }
  | { readonly property: 'translateX' | 'translateY'; readonly unit: 'px' }
  | { readonly property: 'opacity' | 'scale'; readonly unit: 'number' }
);
export interface MotionSceneDefinition {
  readonly id: string;
  readonly source: ScenePlanSource;
  readonly reducedMotion: 'static';
  readonly targets: readonly string[];
  readonly chapters: readonly MotionChapter[];
  readonly tracks: readonly ScenePlanTrack[];
}
export interface MotionScenePlan {
  readonly schema: typeof MOTION_SCENE_PLAN_SCHEMA;
  readonly scenes: readonly MotionSceneDefinition[];
}
export class MotionScenePlanError extends TypeError {
  constructor(code: string, path: string, message: string);
  readonly code: string;
  /** JSON Pointer into the original input before sorting or endpoint expansion. */
  readonly path: string;
}
/** Returns a deeply frozen JSON document. A track may supply from/to instead of frames on input. */
export function validateMotionScenePlan(value: unknown): MotionScenePlan;
