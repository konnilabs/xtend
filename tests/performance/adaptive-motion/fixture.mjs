import { XUtils } from '/components/xutils.definition.js';
import { createRmtAnimationEngineRuntime } from '/xtendrmt/rmt-animation-engine-runtime.js';
import { createRmtSurfaceTransitionRuntime } from '/xtendrmt/rmt-surface-transition-runtime.js';
import { createRmtDomDescriptorRenderer } from '/xtendrmt/rmt-dom-descriptor-renderer.js';
import { createRmtMotionPolicyRuntime } from '/xtendrmt/rmt-motion-policy-runtime.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const percentile = (values, p) => {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) * p)] : 0;
};
function startLoad(burnMs = 32, periodMs = 50) {
  let timer;
  let running = true;
  let busyMs = 0;
  let turns = 0;
  function turn() {
    if (!running) return;
    const start = performance.now();
    while (performance.now() - start < burnMs) Math.sqrt(turns + performance.now());
    busyMs += performance.now() - start;
    turns++;
    timer = setTimeout(turn, Math.max(0, periodMs - (performance.now() - start)));
  }
  timer = setTimeout(turn, periodMs);
  return { snapshot: () => ({ busyMs, turns }), stop() { running = false; clearTimeout(timer); } };
}
function startMeasure() {
  const gaps = [];
  const queueDelays = [];
  const longTasks = [];
  const loaf = [];
  let last = 0, raf = 0;
  const tick = () => { const now = performance.now(); if (last) gaps.push(now - last); last = now; raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);
  const observers = [];
  for (const [type, sink] of [['longtask', longTasks], ['long-animation-frame', loaf]]) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
    const o = new PerformanceObserver(list => sink.push(...list.getEntries().map(e => e.duration)));
    o.observe({ type, buffered: false });
    observers.push(o);
  }
  // Independent worker pulses measure main-thread message delivery delay.
  // This is a responsiveness proxy, not a field INP measurement.
  const blob = new Blob([`let i=0; const gaps=[17,23,11,29,19,31,13]; function pulse(){postMessage(performance.timeOrigin+performance.now());setTimeout(pulse,gaps[i++%gaps.length]);} pulse();`], { type: 'text/javascript' });
  const url = URL.createObjectURL(blob);
  const worker = new Worker(url);
  worker.onmessage = event => queueDelays.push(Math.max(0, performance.timeOrigin + performance.now() - event.data));
  return {
    stop() {
      cancelAnimationFrame(raf);
      worker.terminate(); URL.revokeObjectURL(url);
      observers.forEach(o => o.disconnect());
      return {
        frameIntervalsMs: gaps, frameCount: gaps.length, frameP95Ms: percentile(gaps, .95), frameMaxMs: Math.max(0,...gaps),
        slowFrameRatio: gaps.filter(n => n > 25).length / Math.max(1, gaps.length),
        queueP95Ms: percentile(queueDelays, .95), queueSamples: queueDelays.length,
        longTaskCount: longTasks.length, longTaskTotalMs: longTasks.reduce((a,b) => a+b,0),
        longAnimationFrameCount: loaf.length
      };
    }
  };
}
function setup(mode, criticalFrameMs = 0) {
  const counters = { fullRequests: 0, reducedRequests: 0, finishedEarly: 0, nativeStarts: 0 };
  const policy = createRmtMotionPolicyRuntime({ mode, windowTarget: window });
  const adapter = { runUiTransition(input) { counters.fullRequests++; return XUtils.runUiTransition({ ...input, body: false }); } };
  const renderer = createRmtDomDescriptorRenderer({ documentTarget: document });
  const engine = createRmtAnimationEngineRuntime({ animationPlan: { transitions: [] }, domRenderer: renderer, xUtils: adapter, motionPolicy: policy, strict: true });
  const nativeAnimate = Element.prototype.animate;
  Element.prototype.animate = function(...args) { counters.nativeStarts++; return nativeAnimate.apply(this, args); };
  return {
    counters, policy, engine, renderer,
    dispose() { engine.dispose(); policy.dispose(); renderer.dispose(undefined, { clearOwnedDom: false }); Element.prototype.animate = nativeAnimate; }
  };
}
function fillCards(count) {
  const root = document.querySelector('#grid');
  root.hidden = false;
  document.querySelector('#nav').hidden = true;
  root.replaceChildren(...Array.from({ length: count }, (_, i) => {
    const card = document.createElement('article');
    card.className = 'card';
    const title = document.createElement('h2'); title.textContent = `Surface ${i + 1}`; card.append(title);
    for (let j = 0; j < 5; j++) {
      const p = document.createElement('p'); p.textContent = 'XTend RMT · Aufträge, Fortschritt und Status einer Anwendung';
      const bar = document.createElement('div'); bar.className = 'bar'; bar.style.width = `${50 + (i * 13 + j * 7) % 50}%`;
      card.append(p, bar);
    }
    return card;
  }));
  return [...root.children];
}

window.study = {
  async workload({ mode, load = false, loadKind = 'main-thread', criticalFrameMs = 0, effect = 'slide-left', count = 1, durationMs = 280, rounds = 4, windowMs = 3200 }) {
    const cards = fillCards(count);
    await wait(100);
    const s = setup(mode, criticalFrameMs);
    const loadControl = load && loadKind !== 'external' ? startLoad() : null;
    await wait(850);
    const prePolicy = s.policy.getSnapshot();
    await window.studyMetricsMark?.('start');
    const burnBefore = loadControl?.snapshot() || { busyMs: 0, turns: 0 };
    const measure = startMeasure();
    const start = performance.now();
    const roundPromises = [];
    const transition = { id: 'study.motion', effect, durationMs, easing: 'ease-out', reducedMotion: 'instant', interrupt: 'replace' };
    for (let r = 0; r < rounds; r++) {
      roundPromises.push((async () => {
        await wait(r * 700);
        return Promise.all(cards.map(target => s.engine.runTransition({ target, transition, phase: r % 2 ? 'exit' : 'enter' })));
      })());
    }
    await wait(windowMs);
    const ended = performance.now();
    const metrics = measure.stop();
    const burnAfter = loadControl?.snapshot() || { busyMs: 0, turns: 0 };
    loadControl?.stop();
    await window.studyMetricsMark?.('end');
    const results = (await Promise.all(roundPromises)).flat();
    const result = {
      ...metrics, windowMs: ended - start, prePolicy, policy: s.policy.getSnapshot(), counters: s.counters,
      busyMs: burnAfter.busyMs - burnBefore.busyMs, loadTurns: burnAfter.turns - burnBefore.turns,
      completed: results.filter(r => ['complete', 'fallback'].includes(r.status)).length,
      active: s.engine.listActiveAnimations().length, diagnostics: s.engine.listDiagnostics(),
      nativeRemaining: document.getAnimations().length,
      viewport: { width: innerWidth, height: innerHeight, deviceScaleFactor: devicePixelRatio, visibility: document.visibilityState }
    };
    s.dispose();
    return result;
  }
};
window.studyReady = true;
