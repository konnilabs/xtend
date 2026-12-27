import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import maraca from '@ccslabs/xtend-maraca';
import { createRmtSourceModel } from '@ccslabs/xtend-compiler/rmt-language/source-model';
import { bindings } from './bindings.mjs';

// The private packages are deliberately outside the publishing workspaces.
// In a packed consumer import @ccslabs/xtend-motion-maraca/build directly.
const entry = new URL('../../xtend-motion-maraca/build.js', import.meta.url);
const hooks = registerHooks({
  resolve(name, context, next) {
    return next(context.parentURL === entry.href && name === '@ccslabs/xtend-motion/scene-plan'
      ? new URL('../../xtend-motion/scene-plan.js', import.meta.url).href : name, context);
  }
});
export const { buildMaracaMotionBundle } = await import(entry).finally(() => hooks.deregister());
export const ports = { buildMaracaBundleAsync: maraca.buildMaracaBundleAsync, createRmtSourceModel };
export const rootDir = resolve(import.meta.dirname, '../..');
export const demo = 'examples/xtend-motion';
export function buildOrbit(out = demo + '/.xtend-build') {
  return buildMaracaMotionBundle(ports, {
    source: demo + '/orbit.rmt', out, profile: 'production', lazy: 'none', css: 'external',
    orchestration: 'strict', kernel: 'strict', hydration: 'strict', validation: 'off', transitions: 'off'
  }, { rootDir, source: demo + '/orbit.motion.json', bindings });
}
if (import.meta.main) {
  const result = await buildOrbit();
  if (!result.ok) {
    console.error(result.diagnostics);
    process.exitCode = 1;
  } else console.log(result.motion.plan, result.motion.buildId);
}
