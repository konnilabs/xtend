export interface NumericKeyframe {
  readonly offset: number;
  readonly value: number;
}

/** Per segment: linear, cubic smoothstep, or equally spaced samples from 0 to 1 with optional overshoot. */
export type AnimationEasing = 'linear' | 'ease-in-out' | readonly number[];

export interface AnimationSampler<T = number> {
  sample(progress: number): T;
}

export interface AnimationBinding {
  setProgress(progress: number): void;
  release(): void;
}

export interface AnimationOutput {
  write(value: number): void;
  release?(): void;
}

/** Offsets must strictly increase from 0 to 1. Sampling clamps finite progress and rejects non-finite inputs. */
export function createAnimationSampler(
  frames: readonly NumericKeyframe[],
  options?: { readonly easing?: AnimationEasing }
): AnimationSampler<number>;

/** Owns the output until release. Endpoints never finish the binding automatically. */
export function bindAnimation(sampler: AnimationSampler<number>, output: AnimationOutput): AnimationBinding;

export type AnimationStyleProperty = 'opacity' | 'rotate' | 'translateX' | 'translateY' | 'scale';

export interface StyleTarget {
  readonly style: {
    getPropertyValue(name: string): string;
    getPropertyPriority(name: string): string;
    setProperty(name: string, value: string, priority?: string): void;
    removeProperty(name: string): string;
  };
}

/** Rotation uses degrees. Both translation axes use pixels and claim the same CSS translate property. */
export function createStyleOutput(element: StyleTarget, property: AnimationStyleProperty): Required<AnimationOutput>;
