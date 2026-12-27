import { createRmtSchedulerHostPort } from '../../xtendrmt/rmt-scheduler-host.js';
import { createRmtKernelScheduler } from '../../xtendrmt/rmt-kernel-scheduler.js';
import { createRmtMotionPolicyRuntime } from '../../xtendrmt/rmt-motion-policy-runtime.js';
import { createRmtDomDescriptorRenderer } from '../../xtendrmt/rmt-dom-descriptor-renderer.js';
import { createPageClient } from '../../xtendrmt/page-client.mjs';
import { PAGE_RESPONSE_SCHEMA } from '../../xtendrmt/page-contract.mjs';

// This demo app owns the services. The portable scene only borrows a clock,
// a policy reader and two explicitly approved property writers.
export function createHost(root) {
  const clock = createRmtSchedulerHostPort();
  const scheduler = createRmtKernelScheduler({ hostPort: clock });
  const policy = createRmtMotionPolicyRuntime({ mode: 'full' });
  const renderer = createRmtDomDescriptorRenderer({ documentTarget: document });
  const button = document.getElementById('reduce');
  const page = {
    schema: PAGE_RESPONSE_SCHEMA, kind: 'page', version: '1', contextKey: 'example',
    page: 'orbit', url: location.href, props: {}, head: [], layout: 'instrument'
  };
  // Local history navigation reuses the same static HTML, without a backend.
  const client = createPageClient({
    initialPage: page, root, renderer, motionPolicy: policy, links: false,
    fetch: async () => Response.json(page), render() {}
  });
  const toggle = () => {
    const reduced = policy.getSnapshot().mode !== 'reduced';
    policy.setMode(reduced ? 'reduced' : 'full');
    button.setAttribute('aria-pressed', String(reduced));
  };
  button.hidden = false;
  button.addEventListener('click', toggle);

  const allowed = new Map([[root.querySelector('#dial'), 'rotate'], [root.querySelector('#glow'), 'opacity']]);
  const ports = new WeakMap();
  function styleTarget(target) {
    if (ports.has(target)) return ports.get(target);
    if (!allowed.has(target) || target.style.getPropertyPriority(allowed.get(target))) {
      throw new Error('Motion needs a dedicated, unprioritized style slot');
    }
    const write = (name, value) => {
      if (!root.contains(target) || allowed.get(target) !== name) throw new Error('Unowned motion style');
      renderer.commit({
        operation: 'merge-element', target,
        descriptor: { type: 'element', tag: target.localName, attributes: { style: { [name]: value } } }
      });
    };
    const port = { style: {
      getPropertyValue: name => target.style.getPropertyValue(name),
      getPropertyPriority: name => target.style.getPropertyPriority(name),
      setProperty: write,
      removeProperty: name => write(name, '')
    } };
    ports.set(target, port);
    return port;
  }

  return {
    policy, styleTarget,
    frame: { requestFrame: clock.requestAnimationFrame, cancelFrame: clock.cancelAnimationFrame },
    reportChapter(id) {
      // Only a chapter change schedules app work. Scroll samples stay local.
      scheduler.schedule({ scope: 'orbit', rootId: root.id, lane: 'visible', coalesceKey: 'chapter' }, () => {
        client.remember('chapter', id);
      });
    },
    attach(scene) {
      const stop = client.subscribe(({ type }) => {
        if (type === 'restore' || type === 'resume') scene.refresh();
      });
      client.registerResource(() => { stop(); scene.release(); }, { layout: true });
      return client.start();
    },
    dispose() {
      button.removeEventListener('click', toggle);
      client.dispose();
      scheduler.dispose();
      renderer.dispose?.();
      policy.dispose();
    }
  };
}
