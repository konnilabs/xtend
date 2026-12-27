import { buildMaracaBundleAsync } from '@ccslabs/xtend-maraca';
import { createRmtSourceModel } from '@ccslabs/xtend-compiler/rmt-language/source-model';
import { buildMaracaMotionBundle } from '../../xtend-motion-maraca/build.js';
import { validateMotionScenePlan } from '@ccslabs/xtend-motion/scene-plan';
import { createManualSource, createMotionScene, type MotionPlan } from '@ccslabs/xtend-motion';
import { createRmtPerformanceRuntime } from '@ccslabs/xtend/rmt';
import { createRmtMotionPolicyRuntime, type RmtMotionPolicyReadPort } from '@ccslabs/xtend/rmt/motion-policy-runtime';
import { createRmtMotionPolicyRuntime as createScopedPolicy } from '@ccslabs/xtend-rmt/motion-policy-runtime';
import type { RmtAnimationEngineRuntimeOptions } from '@ccslabs/xtend/rmt/animation-engine-runtime';
import type { RmtSurfaceTransitionRuntimeOptions } from '@ccslabs/xtend/rmt/surface-transition-runtime';
import type { PageClientOptions } from '@ccslabs/xtend/rmt/page-client';
import { createMaracaPlanRuntime, type MaracaPlanRuntimeOptions } from '../../xtend-maraca/plan-runtime.js';
import { createMaracaBrowserCompositionRoot } from '../../xtend-maraca/browser-composition-runtime.js';
import { createMaracaMotionHost } from '../../xtend-motion-maraca/index.js';
import type { XUtilsUiEffectsInput } from '../../components/xutils.js';

const policy = createRmtMotionPolicyRuntime({ mode: 'auto', performancePort: createRmtPerformanceRuntime() });
const scoped = createScopedPolicy({ mode: 'reduced', windowTarget: null });
const reader: RmtMotionPolicyReadPort = policy;
const consumers: [RmtAnimationEngineRuntimeOptions, RmtSurfaceTransitionRuntimeOptions, Partial<PageClientOptions>, Partial<MaracaPlanRuntimeOptions>] = [
  { motionPolicy: reader }, { transitionPlan: { transitions: [] }, motionPolicy: reader }, { motionPolicy: reader }, { motionPolicy: reader }
];
const effects: XUtilsUiEffectsInput = { onHandle(handle) { handle.finish(); handle.cancel(); handle.release(); } };
// @ts-expect-error Consumers borrow a read-only port; the app controls the mode.
reader.setMode('auto');
// @ts-expect-error Invalid persisted settings must be validated by the app.
policy.setMode('automatic');
policy.dispose(); scoped.dispose(); void consumers; void effects;

// Both forms of the application-owned policy satisfy the portable, read-only contract.
export function bindScenes(plan: MotionPlan, policy: ReturnType<typeof createRmtMotionPolicyRuntime>, reader: RmtMotionPolicyReadPort) {
  const options = { targets: { angle: () => ({ write(value: number) { void value; } }) }, source: createManualSource() };
  return [
    createMotionScene(plan, { ...options, motionPolicy: policy }),
    createMotionScene(plan, { ...options, motionPolicy: reader })
  ];
}

// Check the real overloaded Plan factory and the booted browser facade, without casts.
export async function bindMaraca(plan: MotionPlan, root: HTMLElement, motionPolicy: RmtMotionPolicyReadPort) {
  const host = createMaracaMotionHost(createMaracaPlanRuntime);
  const createPlanRuntime: typeof createMaracaPlanRuntime = host.createPlanRuntime;
  const app = createMaracaBrowserCompositionRoot({}, { createPlanRuntime });
  await app.boot({ root, motionPolicy });
  const handle = host.mount(app.facade, {
    id: 'orbit', plan, source: { kind: 'scroll', root: 'document' },
    targets: {
      angle: { surfaceId: 'demo.dial', property: 'rotate' },
      glow: { surfaceId: 'demo.glow', property: 'scale' }
    }
  });
  await handle.ready;
  return handle;
}

// The optional build entry accepts the real overloaded builder and source model.
export function buildScene() {
  const options = { source: 'hero.motion.json', bindings: {} };
  const ports = { buildMaracaBundleAsync, createRmtSourceModel };
  const result = buildMaracaMotionBundle(ports,
    { source: 'hero.rmt', out: 'dist', profile: 'production', kernel: 'strict' }, options);
  // @ts-expect-error The adapter must preserve the builder's closed profile values.
  void buildMaracaMotionBundle(ports, { source: 'hero.rmt', out: 'dist', profile: 'unknown' }, options);
  return result;
}

export function asPortablePlan(data: unknown): MotionPlan {
  return validateMotionScenePlan(data).scenes[0];
}
