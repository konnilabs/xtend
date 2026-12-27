import { createMaracaMotionHost } from '@ccslabs/xtend-motion-maraca';
import { validateMotionScenePlan } from '@ccslabs/xtend-motion/scene-plan';
import { createRmtMotionPolicyRuntime } from '../../xtendrmt/rmt-motion-policy-runtime.js';
import { createRmtSchedulerHostPort } from './.xtend-build/runtime/rmt-scheduler-host.mjs';
import { createMaracaPlanRuntime } from './.xtend-build/runtime/xtend-maraca-plan-runtime.mjs';
import { bindings } from './bindings.mjs';

// Publish only the validated artifact. A failed rebuild leaves the static page.
const response = await fetch(new URL('./.xtend-build/xtend.motion.scene-plan.json', import.meta.url), { cache: 'no-store' });
if (!response.ok) throw new Error('Missing Motion build. Run node examples/xtend-motion/build.mjs');
const plan = validateMotionScenePlan(await response.json());

// This page explicitly boots one composition. Opt out before importing its entry.
window.XTendMaracaAutoBoot = false;
const { createXtendMaraca } = await import('./.xtend-build/xtend.maraca.mjs');
const clock = createRmtSchedulerHostPort();
const motion = createMaracaMotionHost(createMaracaPlanRuntime, {
  frame: { requestFrame: clock.requestAnimationFrame, cancelFrame: clock.cancelAnimationFrame }
});
const app = createXtendMaraca({ createPlanRuntime: motion.createPlanRuntime });
const root = document.getElementById('xtend-maraca-root');
const button = document.getElementById('reduce');
const policy = createRmtMotionPolicyRuntime();
const lifetime = new AbortController();
const { signal } = lifetime;

function close() {
  if (signal.aborted) return;
  lifetime.abort();
  app.dispose();
  policy.dispose();
  button.hidden = true;
}
window.addEventListener('pagehide', event => { if (!event.persisted) close(); }, { signal });
try {
  const boot = await app.boot({ root, motionPolicy: policy });
  if (!boot.ok) throw new Error('Maraca boot failed');
  const scene = motion.mountPlan(app.facade, plan, {
    id: 'orbit', signal, targets: bindings.orbit,
    scrollContainer: document.getElementById('scene'),
    onChapter(id) {
      for (const link of document.querySelectorAll('nav a')) {
        if (link.hash === '#' + id) link.setAttribute('aria-current', 'step');
        else link.removeAttribute('aria-current');
      }
    }
  });
  await scene.ready;
  if (!signal.aborted) {
    button.hidden = false;
    button.addEventListener('click', () => {
      const reduce = policy.getSnapshot().mode !== 'reduced';
      policy.setMode(reduce ? 'reduced' : 'full');
      button.setAttribute('aria-pressed', String(reduce));
    }, { signal });
  }
} catch (error) {
  close();
  throw error;
}
