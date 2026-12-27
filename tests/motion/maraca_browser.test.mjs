import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import maraca from '../../xtend-maraca/index.js';
import { browser } from './chromium.mjs';
import { buildOrbit } from '../../examples/xtend-motion/build.mjs';

const rootDir = resolve(import.meta.dirname, '../..');
const fixture = await readFile(join(rootDir, 'tests/rmt-language/fixtures/maraca-transitions-app.rmt'), 'utf8');
// These two hydrated surfaces are outside the contact/issue transition graph.
const targets = ['dial', 'glow'].map(name => `
  state demo.${name} type object preserve {
    initial {
      id "${name}"
      text "${name}"
      hidden false
    }
  }
  selector demo.${name} from state demo.${name} {
    output TransitionStep
  }
  surface demo.${name} kind card component x-status {
    source selector demo.${name}
    key ${name}.id
    portal surface.root
    lane visible weight 80 {
      hydrate ${name} from selector demo.${name}
    }
  }`).join('\n');

const imports = {
  '@ccslabs/xtend-motion-maraca': '/modules/xtend-motion-maraca/index.js',
  '@ccslabs/xtend-motion': '/modules/xtend-motion/index.js',
  '@ccslabs/xtend-motion/scene-plan': '/modules/xtend-motion/scene-plan.js',
  '@ccslabs/xtend-motion/scroll': '/modules/xtend-motion/scroll.js',
  '@ccslabs/xtend-animation-engine': '/modules/xtend-animation-engine/index.js'
};

async function copyMotion(directory, extra = []) {
  const modules = [
    ...Object.values(imports).map(url => url.slice('/modules/'.length)), 'examples/xtend-motion/plan.mjs',
    'examples/xtend-motion/orbit.motion.json', 'xtend-motion-maraca/grants.js',
    ...['runtime', 'model', 'controller', 'browser-adapter'].map(name => `xtendrmt/rmt-motion-policy-${name}.js`),
    ...extra
  ];
  for (const file of modules) {
    const target = join(directory, file);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(rootDir, file), target);
  }
}

async function installMotion(directory) {
  await copyMotion(join(directory, 'modules'));
  const html = await readFile(join(directory, 'index.html'), 'utf8');
  await writeFile(join(directory, 'motion.html'), html.replace('</head>',
    `<script type="importmap">${JSON.stringify({ imports })}</script></head>`));
}

test('production Orbit demo follows native scroll and the Maraca policy button', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'maraca-orbit-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const demo = 'examples/xtend-motion';
  const build = await buildOrbit(join(directory, demo, '.xtend-build'));
  assert.equal(build.ok, true, JSON.stringify(build.diagnostics));
  assert.equal(build.motion.plan.schema, 'xtend.motion.scene-plan.v1');
  await copyMotion(directory, ['maraca.html', 'maraca.mjs', 'bindings.mjs', 'orbit.css'].map(file => demo + '/' + file));
  const { command, execute, load } = await browser(t, { directory, entry: '/' + demo + '/maraca.html' });
  await command('/window/rect', { width: 1100, height: 800 });
  await load('');
  const states = await execute(async () => {
    const button = document.getElementById('reduce');
    const deadline = performance.now() + 5000;
    while (button.hidden && performance.now() < deadline) await new Promise(requestAnimationFrame);
    const dial = document.getElementById('dial');
    async function seek(progress, chapter) {
      const rect = document.getElementById('scene').getBoundingClientRect();
      scrollBy(0, rect.top + progress * (rect.height - document.documentElement.clientHeight));
      const current = () => document.querySelector('nav [aria-current="step"]')?.hash;
      for (let i = 0; i < 60 && current() !== chapter; i++) await new Promise(requestAnimationFrame);
      return [current(), getComputedStyle(dial).rotate, button.getAttribute('aria-pressed')];
    }
    const first = await seek(0.42, '#product'), end = await seek(0.85, '#details');
    const back = await seek(0.42, '#product');
    button.click();
    const reduced = await seek(0.85, '#details');
    button.click();
    return { first, end, back, reduced, resumed: await seek(0.85, '#details'), hidden: button.hidden };
  });
  assert.deepEqual((await command('/log', { type: 'browser' })).filter(row => row.level === 'SEVERE'), []);
  const assets = await execute(() => performance.getEntriesByType('resource').map(e => new URL(e.name).pathname));
  assert.ok(assets.includes('/' + demo + '/.xtend-build/' + build.motion.plan.fileName));
  assert.ok(!assets.some(file => file.endsWith('/plan.mjs') || file.endsWith('/orbit.motion.json')));
  assert.equal(states.hidden, false);
  assert.equal(states.first[0], '#product');
  assert.ok(Math.abs(parseFloat(states.first[1]) - 99) < 1, JSON.stringify(states));
  assert.deepEqual(states.end, ['#details', '180deg', 'false']);
  assert.deepEqual(states.back, states.first);
  assert.deepEqual(states.reduced, ['#details', 'none', 'true']);
  assert.deepEqual(states.resumed, states.end);
});

// Hold the component resolver inside the real boot. A rejected import and a
// successful resolution after app disposal must both leave the facade unbound.
async function interruptedBoot(abort) {
  const { createXtendMaraca } = await import('./xtend.maraca.mjs');
  const { createMaracaPlanRuntime } = await import('./runtime/xtend-maraca-plan-runtime.mjs');
  const { createMaracaMotionHost } = await import('@ccslabs/xtend-motion-maraca');
  const { plan } = await import('./modules/examples/xtend-motion/plan.mjs');
  const pending = Promise.withResolvers(), started = Promise.withResolvers();
  const root = document.getElementById('xtend-maraca-root');
  let lifetime;
  const host = createMaracaMotionHost(options => {
    const runtime = createMaracaPlanRuntime(options);
    lifetime = runtime.getSurfaceBoundary('');
    return runtime;
  });
  const app = createXtendMaraca({ createPlanRuntime: host.createPlanRuntime });
  function bind() {
    try {
      const handle = host.mount(app.facade, {
        id: 'early', plan, source: { kind: 'scroll', root: 'document' },
        targets: { angle: { surfaceId: 'demo.dial', property: 'rotate' }, glow: { surfaceId: 'demo.glow', property: 'scale' } }
      });
      handle.dispose();
      return 'mounted';
    } catch (error) { return error.message; }
  }
  const attempt = app.boot({ root, componentRegistry: {
    ensureTags() { started.resolve(); return pending.promise; }
  } }).then(() => 'promoted', error => error.message);
  await Promise.race([started.promise, attempt]);
  const before = bind();
  if (abort) { app.dispose(); pending.resolve([]); }
  else pending.reject(new Error('Component import failed'));
  const outcome = await attempt;
  const after = bind(), released = lifetime?.disposed;
  app.dispose();
  return { before, after, outcome, released };
}

// Executed in Chromium against the generated entry point and real plan runtime.
async function exercise(enabled) {
  const { createXtendMaraca } = await import('./xtend.maraca.mjs');
  const root = document.getElementById('xtend-maraca-root');
  root.style.minHeight = '320vh';
  let motion, motionPolicy;
  if (enabled) {
    const { createMaracaMotionHost } = await import('@ccslabs/xtend-motion-maraca');
    const { createMaracaPlanRuntime } = await import('./runtime/xtend-maraca-plan-runtime.mjs');
    const { createRmtMotionPolicyRuntime } = await import('./modules/xtendrmt/rmt-motion-policy-runtime.js');
    motion = createMaracaMotionHost(createMaracaPlanRuntime);
    motionPolicy = createRmtMotionPolicyRuntime({ mode: 'full' });
  }
  const app = createXtendMaraca(enabled ? { createPlanRuntime: motion.createPlanRuntime } : {});
  const report = await app.boot({ root, motionPolicy });
  const result = { ok: report.ok, transitions: app.facade.transitionPlan.enabled };
  const dial = document.getElementById('dial'), glow = document.getElementById('glow');
  const styles = () => [dial.style.rotate, glow.style.scale];
  let handle, config;
  // The visible job owns the initial write. Chapter callbacks run in a separate lane.
  async function drain() {
    for (let i = 0; i < 60 && handle?.snapshot().pendingJobs; i++) await new Promise(requestAnimationFrame);
  }
  async function seek(progress) {
    const rect = root.getBoundingClientRect();
    scrollBy(0, rect.top + progress * (rect.height - document.documentElement.clientHeight));
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    await drain();
    return [getComputedStyle(dial).rotate, getComputedStyle(glow).scale];
  }
  await seek(0.42);
  if (enabled) {
    const { plan } = await import('./modules/examples/xtend-motion/plan.mjs');
    result.chapters = [];
    config = {
      id: 'orbit', plan, source: { kind: 'scroll', root: 'document' },
      targets: { angle: { surfaceId: 'demo.dial', property: 'rotate' }, glow: { surfaceId: 'demo.glow', property: 'scale' } },
      onChapter(id) { result.chapters.push(id); }
    };
    const invalid = result.transitions
      ? { surfaceId: 'demo.transitions.contact', property: 'opacity' }
      : { surfaceId: 'demo.unknown', property: 'scale' };
    try {
      const conflict = motion.mount(app.facade, { ...config, targets: { ...config.targets, glow: invalid } });
      await conflict.ready;
      conflict.dispose();
    } catch (error) { result.conflict = error.message; }
    handle = motion.mount(app.facade, config);
    await handle.ready;
    await drain();
    result.initial = styles();
  }
  // Keep the command controls in view so transition focus cannot alter progress.
  await seek(0);
  const stateBeforeCommands = app.facade.snapshot().state;
  const contact = document.getElementById('transitions-contact');
  await app.facade.dispatchCommand('demo.transitions.next', { label: 'Continue' });
  result.hidden = contact.hidden;
  await app.facade.dispatchCommand('demo.transitions.back', { label: 'Back' });
  result.shown = !contact.hidden;
  const stateAfterCommands = app.facade.snapshot().state;
  result.end = await seek(0.85);
  if (enabled) {
    motionPolicy.setMode('reduced');
    result.reduced = styles();
    motionPolicy.setMode('full');
    handle.suspend();
    await seek(0.42);
    result.suspended = styles();
    await handle.resume();
    await drain();
    result.resumed = styles();
    handle.dispose();
    await seek(0.85);
    result.released = handle.snapshot().status;
  }
  result.final = styles();
  // Reuse the same grants and leave the second binding for application disposal.
  if (enabled) {
    handle = motion.mount(app.facade, { ...config, onChapter: undefined });
    await handle.ready;
    result.remounted = styles();
    document.dispatchEvent(new Event('scroll'));
  }
  result.stableState = Boolean(stateBeforeCommands && stateAfterCommands &&
    JSON.stringify(app.facade.snapshot().state) === JSON.stringify(stateAfterCommands));
  app.dispose();
  if (enabled) {
    await seek(0.42);
    result.closed = handle.snapshot();
    result.restored = styles();
  }
  motionPolicy?.dispose();
  result.assets = performance.getEntriesByType('resource').map(e => new URL(e.name).pathname);
  return result;
}

for (const transitions of ['off', 'strict']) {
  for (const enabled of [false, true]) {
    test(`Classic Maraca in Chromium with transitions=${transitions}, Motion=${enabled}`, async t => {
      const directory = await mkdtemp(join(tmpdir(), 'maraca-motion-'));
      t.after(() => rm(directory, { recursive: true, force: true }));
      const build = await maraca.buildMaracaBundleAsync({
        sourceText: fixture.replace(/}\s*$/, targets + '\n}'), virtualSourcePath: 'motion-host.rmt',
        out: directory, profile: 'debug', lazy: 'component', css: 'external', orchestration: 'strict',
        kernel: 'strict', hydration: 'strict', validation: 'off', transitions
      }, { rootDir });
      assert.equal(build.ok, true, JSON.stringify(build.diagnostics));
      const files = await readdir(directory, { recursive: true });
      assert.deepEqual(files.filter(file => file.includes('xtend-motion')), []);
      assert.doesNotMatch(await readFile(join(directory, 'xtend.maraca.mjs'), 'utf8'), /@ccslabs\/xtend-motion/);
      if (enabled) await installMotion(directory);
      const { command, cdp, execute, load } = await browser(t, { directory, entry: enabled ? '/motion.html' : '/index.html' });
      await cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'window.XTendMaracaAutoBoot = false;' });
      await load('');
      const run = await execute(exercise, enabled);
      assert.deepEqual((await command('/log', { type: 'browser' })).filter(row => row.level === 'SEVERE'), []);
      assert.equal(run.ok, true);
      assert.equal(run.transitions, transitions === 'strict');
      assert.equal(run.hidden && run.shown, true);
      assert.equal(run.stableState, true);
      assert.equal(run.assets.some(path => path.includes('xtend-motion')), enabled);
      assert.deepEqual(run.final, ['', '']);
      if (!enabled) return assert.deepEqual(run.end, ['none', 'none']);
      assert.match(run.conflict, run.transitions ? /reserved.*opacity/i : /undeclared.*demo\.unknown/i);
      assert.ok(Math.abs(parseFloat(run.initial[0]) - 99) < 1, JSON.stringify(run));
      assert.equal(run.end[0], '180deg');
      assert.ok(Math.abs(Number(run.initial[1]) - 0.836) < 0.01, JSON.stringify(run.initial));
      assert.ok(Math.abs(Number(run.end[1]) - 0.604) < 0.01, JSON.stringify(run.end));
      assert.deepEqual(run.reduced, ['', '']);
      assert.deepEqual(run.suspended, ['', '']);
      assert.deepEqual(run.resumed, run.initial);
      assert.deepEqual(run.chapters, ['product', 'intro', 'details', 'product']);
      assert.equal(run.released, 'disposed');
      assert.deepEqual(run.remounted, run.end);
      assert.deepEqual(run.restored, ['', '']);
      assert.equal(run.closed.status, 'disposed');
      assert.equal(run.closed.pendingJobs + run.closed.pendingFrames + run.closed.activeBindings, 0);
      if (transitions === 'off') {
        for (const abort of [true, false]) {
          await load('');
          const interrupted = await execute(interruptedBoot, abort);
          assert.match(interrupted.before, /not booted|booted facade/i);
          assert.match(interrupted.after, /not booted|booted facade/i);
          assert.equal(interrupted.released, true, JSON.stringify(interrupted));
          assert.match(interrupted.outcome, abort ? /disposed|superseded|aborted/i : /Component import failed/i);
        }
      }
    });
  }
}
