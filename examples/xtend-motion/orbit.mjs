import { createStyleOutput } from '@ccslabs/xtend-animation-engine';
import { createMotionScene } from '@ccslabs/xtend-motion';
import { createScrollSource } from '@ccslabs/xtend-motion/scroll';
import { plan } from './plan.mjs';

const params = new URLSearchParams(location.search);
const container = document.getElementById('scene');
const viewport = document.getElementById('viewport');
const root = params.get('root') === 'element' ? viewport : document;
if (root === viewport) {
  viewport.classList.add('region');
  viewport.tabIndex = 0;
  viewport.setAttribute('data-xtend-scroll', 'orbit');
}
const host = params.get('host') === 'rmt' ? (await import('./rmt.mjs')).createHost(viewport) : null;
const source = createScrollSource({ container, root, frame: host?.frame });
const initial = Number(params.get('start'));
if (params.has('start') && Number.isFinite(initial)) {
  const box = container.getBoundingClientRect();
  const top = root === document ? window.scrollY + box.top : 0;
  (root === document ? window : root).scrollTo(0, top + initial * (box.height - (root === document ? document.documentElement : viewport).clientHeight));
}

function style(id, name) {
  const element = document.getElementById(id);
  return () => createStyleOutput(host ? host.styleTarget(element) : element, name);
}
const scene = createMotionScene(plan, {
  source, motionPolicy: host?.policy, diagnostics: true,
  targets: { angle: style('dial', 'rotate'), glow: style('glow', 'opacity') },
  onChapter(id) {
    document.body.dataset.chapter = id;
    for (const link of document.querySelectorAll('nav a')) {
      if (link.hash === '#' + id) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    }
    host?.reportChapter(id);
  }
});
await host?.attach(scene);

// The standalone demo owns its nested viewport. Save it on chapter navigation
// only. The browser owns document scroll and PageClient owns the RMT case.
const lifetime = new AbortController();
if (!host && root === viewport) {
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey || !event.target.closest?.('a[href^="#"]')) return;
    history.replaceState({ ...history.state, orbitScrollTop: viewport.scrollTop }, '');
  }, { signal: lifetime.signal });
  window.addEventListener('popstate', event => {
    const top = event.state?.orbitScrollTop;
    if (Number.isFinite(top)) viewport.scrollTop = top;
  }, { signal: lifetime.signal });
}
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  lifetime.abort();
  scene.release();
  host?.dispose();
}, { signal: lifetime.signal });
