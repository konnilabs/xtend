import type { MotionPolicyReader, ProgressSource } from './index.js';

export interface ScrollSource extends ProgressSource {
  readonly motionPolicy: MotionPolicyReader;
}

export interface ScrollSourceOptions {
  /** Stable outer wrapper containing the sticky scene. */
  readonly container: HTMLElement;
  /** Defaults to the wrapper's document. */
  readonly root?: Document | HTMLElement;
  /** Optional borrowed host clock. Only outstanding source requests are cancelled. */
  readonly frame?: {
    requestFrame(callback: () => void): unknown;
    cancelFrame(handle: unknown): void;
  };
}

export function createScrollSource(options: ScrollSourceOptions): ScrollSource;
