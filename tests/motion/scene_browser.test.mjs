import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import hypervisor from '../../tools/browser-hypervisor/index.js';

const demo = '/examples/xtend-motion/index.html';
const root = new URL('../../', import.meta.url);
const mime = { html: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript' };

async function serve(request, response) {
  const { pathname } = new URL(request.url, 'http://127.0.0.1');
  if (pathname === '/favicon.ico') return response.writeHead(204).end();
  if (!/^\/(examples\/xtend-motion|xtend-motion|xtend-animation-engine|xtendrmt|rmt-kernel)\/[\w./-]+\.(js|mjs|css|html)$/.test(pathname)) {
    return response.writeHead(404).end();
  }
  try {
    const data = await readFile(new URL('.' + pathname, root));
    response.writeHead(200, {
      'Content-Type': mime[pathname.split('.').at(-1)] + '; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'"
    }).end(data);
  } catch {
    response.writeHead(404).end();
  }
}

// Use a local session so changes to the native media preference, history and
// viewport can be exercised independently of the scene's public controls.
async function browser(t) {
  const { driverPath, browserBinary } = hypervisor.providerOptions();
  const driver = hypervisor.findExecutable('chromedriver', driverPath, { explicitOnly: Boolean(driverPath) });
  assert.ok(driver, 'ChromeDriver is required for the Motion browser tests');
  const server = createServer(serve).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port + demo;
  const port = await hypervisor.availablePort();
  const endpoint = hypervisor.parseEndpoint('http://127.0.0.1:' + port);
  const child = spawn(driver, ['--port=' + port], { stdio: 'ignore' });
  await once(child, 'spawn');
  let session;
  t.after(async () => {
    try {
      if (session) await hypervisor.requestJson(endpoint, 'DELETE', session);
    } finally {
      child.kill();
    }
  });
  for (let attempt = 0; ; attempt++) {
    try {
      await hypervisor.requestJson(endpoint, 'GET', '/status');
      break;
    } catch (error) {
      if (child.exitCode !== null || attempt >= 100) throw error;
      await delay(50);
    }
  }
  const config = hypervisor.createCapabilities({
    engine: 'chromium', browserBinary,
    capabilities: { 'goog:loggingPrefs': { browser: 'ALL' } }
  });
  config.capabilities.alwaysMatch['goog:chromeOptions'].args.push('--disable-background-networking', '--disable-dev-shm-usage');
  const { body } = await hypervisor.requestJson(endpoint, 'POST', '/session', config);
  session = '/session/' + body.value.sessionId;
  const command = async (path, data = {}) => (await hypervisor.requestJson(endpoint, 'POST', session + path, data)).body.value;
  const execute = (fn, ...args) => command('/execute/sync', { script: 'return (' + fn.toString() + ')(...arguments)', args });
  const cdp = (cmd, params) => command('/goog/cdp/execute', { cmd, params });
  return { command, cdp, execute, load: query => command('/url', { url: url + query }) };
}

// Runs in the page. Measure the actual rendered property and chapter after
// native scroll dispatch and painting, without invoking any Motion API.
async function snapshot(to) {
  const nested = new URLSearchParams(location.search).get('root') === 'element';
  const viewport = nested ? document.querySelector('#viewport') : document.documentElement;
  const scene = document.querySelector('#scene'), dial = document.querySelector('#dial');
  function geometry() {
    const rect = scene.getBoundingClientRect();
    const top = nested ? viewport.getBoundingClientRect().top + viewport.clientTop : 0;
    return { offset: top - rect.top, range: rect.height - viewport.clientHeight };
  }
  if (typeof to === 'number') {
    const { offset, range } = geometry();
    (nested ? viewport : window).scrollBy({ top: to * range - offset, behavior: 'instant' });
  }
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const { offset, range } = geometry();
  return {
    progress: offset / range, chapter: document.body.dataset.chapter,
    angle: getComputedStyle(dial).rotate, inline: dial.style.rotate,
    glow: getComputedStyle(document.querySelector('#glow')).opacity,
    focus: document.activeElement.id, height: innerHeight
  };
}

function assertMotion(state, expected = state.progress) {
  const details = JSON.stringify(state);
  assert.ok(Math.abs(state.progress - expected) < 0.002, details);
  assert.equal(state.chapter, expected < 0.2 ? 'intro' : expected < 0.6 ? 'product' : 'details', details);
  const angle = 180 * Math.max(0, Math.min(1, (expected - 0.2) / 0.4));
  assert.ok(state.angle.endsWith('deg') && Math.abs(parseFloat(state.angle) - angle) < 1, details);
}

for (const mode of ['', 'root=element', 'host=rmt', 'host=rmt&root=element']) {
  test('native Motion in Chromium: ' + (mode || 'document'), async t => {
    const { command, cdp, execute, load } = await browser(t);
    const inspect = (...args) => execute(snapshot, ...args);
    const integrated = new URLSearchParams(mode).has('host');
    if (!mode) {
      await load('');
      assert.equal((await inspect()).chapter, 'intro');
    }
    await load('?start=0.42' + (mode ? '&' + mode : ''));
    // The optional RMT host is dynamically imported after initial page load.
    const deadline = Date.now() + 5000;
    let initial;
    do { initial = await inspect(); } while (!initial.chapter && Date.now() < deadline);
    const initialLogs = await command('/log', { type: 'browser' });
    assert.deepEqual(initialLogs.filter(entry => entry.level === 'SEVERE'), []);
    assertMotion(initial, 0.42);
    const assets = await execute(() => performance.getEntriesByType('resource').map(e => new URL(e.name).pathname));
    assert.equal(assets.some(path => path.startsWith('/rmt-kernel/')), integrated);
    assert.equal(assets.some(path => path.startsWith('/xtendrmt/')), integrated);
    const end = await inspect(0.85);
    assertMotion(end, 0.85);
    assert.notEqual(initial.glow, end.glow);
    if (!mode) {
      await delay(4000);
      assertMotion(await inspect(), 0.85);
    }
    const back = await inspect(0.42);
    assertMotion(back, 0.42);
    assert.equal(initial.glow, back.glow);
    if (mode === 'root=element') {
      // Native history restores the document but does not generally save the
      // position of an overflow element. Exercise the demo's actual chapter link.
      await execute(() => document.querySelector('nav a[href="#details"]').click());
      assert.equal((await inspect()).chapter, 'details');
      await command('/back');
      assertMotion(await inspect(), 0.42);
    } else {
      // The standalone page uses native restoration. The integrated case
      // deliberately leaves restoration to PageClient for both scroll roots.
      await execute(manual => {
        if (manual) history.scrollRestoration = 'manual';
        history.pushState({}, '', '#test');
      }, integrated);
      assertMotion(await inspect(0.85), 0.85);
      await command('/back');
      assertMotion(await inspect(), 0.42);
    }

    await command('/window/rect', { width: 1060, height: 610 });
    const resized = await inspect();
    assert.notEqual(resized.height, back.height);
    assertMotion(resized);
    assertMotion(await inspect(0.42), 0.42);
    await execute(() => {
      document.querySelector('#dial').style.rotate = '17deg';
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    assertMotion(await inspect(), 0.42);

    const reduce = value => integrated
      ? execute(() => {
        const button = document.querySelector('#reduce');
        button.focus({ preventScroll: true });
        button.click();
      })
      : cdp('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: value ? 'reduce' : 'no-preference' }]
      });
    await reduce(true);
    const reduced = await inspect();
    assert.equal(reduced.inline, '');
    if (integrated) assert.equal(reduced.focus, 'reduce');
    const advanced = await inspect(0.85);
    assert.equal(advanced.inline, '');
    assert.equal(advanced.chapter, 'details');
    await reduce(false);
    const resumed = await inspect();
    assertMotion(resumed);
    if (integrated) assert.equal(resumed.focus, 'reduce');
    assertMotion(await inspect(0.42), 0.42);
    await execute(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
    const released = await inspect(0.85);
    assert.equal(released.inline, '');
    assert.equal(released.chapter, 'product');
    const logs = await command('/log', { type: 'browser' });
    assert.deepEqual(logs.filter(entry => entry.level === 'SEVERE'), []);
  });
}

test('three RMT mounts coalesce frames, keep chapter work sparse and release only owned effects', async t => {
  const { load, execute } = await browser(t);
  await load('?start=0.42');
  const runs = await execute(async () => {
    // Reuse the demo HTML after releasing its initial standalone binding.
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    const { createHost } = await import('./rmt.mjs');
    const { plan } = await import('./plan.mjs');
    const { createMotionScene } = await import('@ccslabs/xtend-motion');
    const { createScrollSource } = await import('@ccslabs/xtend-motion/scroll');
    const { createStyleOutput } = await import('@ccslabs/xtend-animation-engine');
    const container = document.getElementById('scene'), dial = document.getElementById('dial');
    const other = dial.animate([{ color: 'red' }, { color: 'blue' }], { duration: 500, iterations: Infinity });
    const seek = async p => {
      scrollTo(0, p * (container.getBoundingClientRect().height - document.documentElement.clientHeight));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    };
    const results = [];
    for (let i = 0; i < 3; i++) {
      await seek(0.42);
      const host = createHost(document.getElementById('viewport'));
      const chapters = [], pending = new Set();
      let writes = 0;
      const source = createScrollSource({ container, frame: {
        requestFrame(fn) {
          const id = host.frame.requestFrame(time => { pending.delete(id); fn(time); });
          pending.add(id);
          return id;
        },
        cancelFrame(id) { pending.delete(id); host.frame.cancelFrame(id); }
      } });
      const target = (element, name) => () => {
        const output = createStyleOutput(host.styleTarget(element), name);
        return { write(value) { writes++; output.write(value); }, release: output.release };
      };
      const scene = createMotionScene(plan, {
        source, motionPolicy: host.policy, diagnostics: true,
        targets: { angle: target(dial, 'rotate'), glow: target(document.getElementById('glow'), 'opacity') },
        onChapter(id) { chapters.push(id); host.reportChapter(id); }
      });
      await host.attach(scene);
      await seek(0.43);
      const angle = parseFloat(dial.style.rotate);
      for (let j = 0; j < 20; j++) document.dispatchEvent(new Event('scroll'));
      const queued = pending.size;
      host.policy.setMode('reduced');
      const stopped = writes;
      await seek(0.85);
      const quiet = writes === stopped && dial.style.rotate === '';
      host.policy.setMode('full');
      const resumed = dial.style.rotate;
      document.dispatchEvent(new Event('scroll'));
      host.dispose(); // PageClient must release the registered resource.
      const count = writes;
      await seek(0.1);
      results.push({ chapters, angle, queued, quiet, resumed, active: scene.getDiagnostics().activeBindings,
        waiting: pending.size, late: writes - count, inline: dial.style.rotate, other: other.playState });
    }
    other.cancel();
    return results;
  });
  assert.equal(runs.length, 3);
  for (const { angle, ...run } of runs) {
    assert.ok(Math.abs(angle - 103.5) < 1, 'Expected 43% progress within one degree of pixel rounding');
    assert.deepEqual(run, {
      chapters: ['product', 'details'], queued: 1, quiet: true, resumed: '180deg',
      active: 0, waiting: 0, late: 0, inline: '', other: 'running'
    });
  }
});

test('initial reduced motion never writes decorative inline styles', async t => {
  const { cdp, load, execute } = await browser(t);
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.styleWrites = 0;
    new MutationObserver(records => {
      for (const { target } of records) if (target.id === 'dial' || target.id === 'glow') window.styleWrites++;
    }).observe(document, { subtree: true, attributeFilter: ['style'] });
  ` });
  await load('?start=0.42');
  assert.equal((await execute(snapshot)).chapter, 'product');
  assert.equal((await execute(snapshot, 0.85)).chapter, 'details');
  assert.equal(await execute(() => window.styleWrites), 0);
});

test('the initial HTML keeps every chapter and native navigation without JavaScript', async t => {
  const { cdp, load, execute } = await browser(t);
  await cdp('Emulation.setScriptExecutionDisabled', { value: true });
  await load('');
  await cdp('Emulation.setScriptExecutionDisabled', { value: false });
  const state = await execute(() => ({
    mounted: document.body.hasAttribute('data-chapter'),
    chapters: [...document.querySelectorAll('section')].filter(section =>
      section.getBoundingClientRect().height > 0 && section.innerText.trim()
    ).map(section => section.id),
    links: [...document.querySelectorAll('nav a')].filter(a => a.tabIndex === 0).map(a => a.hash)
  }));
  assert.deepEqual(state, {
    mounted: false, chapters: ['intro', 'product', 'details'], links: ['#intro', '#product', '#details']
  });
  await execute(() => document.querySelector('nav a[href="#details"]').click());
  assert.equal(await execute(() => location.hash === '#details' && scrollY > 0), true);
});
