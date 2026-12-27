import { registerHooks } from 'node:module';

// The two private packages are deliberately outside the publishing workspaces.
// Only the source-level test uses this mapping. The offline pack test uses npm.
const motion = new URL('../../xtend-motion/index.js', import.meta.url);
const hooks = registerHooks({
  resolve(name, context, next) {
    if (context.parentURL === motion.href && name === '@ccslabs/xtend-animation-engine') {
      return next(new URL('../../xtend-animation-engine/index.js', import.meta.url).href, context);
    }
    return next(name, context);
  }
});
export const { createMotionScene, createManualSource } = await import(motion).finally(() => hooks.deregister());
