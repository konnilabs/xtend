import { createMaracaMotionHost } from '@ccslabs/xtend-motion-maraca';
import { createScrollSource } from '@ccslabs/xtend-motion/scroll';
import { createRmtMotionPolicyRuntime } from '../../xtendrmt/rmt-motion-policy-runtime.js';
import { createRmtSchedulerHostPort } from './.xtend-build/runtime/rmt-scheduler-host.mjs';
import { createMaracaPlanRuntime } from './.xtend-build/runtime/xtend-maraca-plan-runtime.mjs';
import { plan } from './plan.mjs';

// This page explicitly boots one composition. Opt out before importing its entry.
window.XTendMaracaAutoBoot = false;
const { createXtendMaraca } = await import('./.xtend-build/xtend.maraca.mjs');
const motion = createMaracaMotionHost(createMaracaPlanRuntime);
const app = createXtendMaraca({ createPlanRuntime: motion.createPlanRuntime });
const root = document.getElementById('xtend-maraca-root');
const button = document.getElementById('reduce');
const policy = createRmtMotionPolicyRuntime();
const clock = createRmtSchedulerHostPort();
const frame = { requestFrame: clock.requestAnimationFrame, cancelFrame: clock.cancelAnimationFrame };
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
  const scene = motion.mount(app.facade, {
    id: 'orbit', plan, signal,
    // Measure the stable article. Only the two committed surfaces are writable.
    source: createScrollSource({ container: document.getElementById('scene'), frame }),
    targets: {
      angle: { surfaceId: 'orbit.dial', property: 'rotate' },
      glow: { surfaceId: 'orbit.glow', property: 'opacity' }
    },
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
