import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { createHash } from 'node:crypto';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const here = join(repo, 'tests/performance/adaptive-motion');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const args = new Set(process.argv.slice(2));
const quick = args.has('--quick');
const external = true;
const repetitions = Number(process.env.MOTION_REPETITIONS || (quick ? 1 : 30));
const warmups = quick ? 1 : 5;
const outPath = resolve(repo, process.env.MOTION_OUTPUT || '.xtend-test-results/adaptive-motion/results.json');
await mkdir(dirname(outPath), { recursive: true });
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = new Map();
    ws.addEventListener('message', event => {
      const m = JSON.parse(event.data);
      if (m.id) {
        const request = this.pending.get(m.id); if (!request) return;
        this.pending.delete(m.id); clearTimeout(request.timer);
        m.error ? request.reject(new Error(JSON.stringify(m.error))) : request.resolve(m.result);
      } else for (const listener of this.listeners.get(m.method) || []) listener(m.params);
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
    return new CDP(ws);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 45000);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(event, listener) { this.listeners.set(event, [...(this.listeners.get(event) || []), listener]); }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }
  close() { this.ws.close(); }
}
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    const base = pathname.startsWith('/study/') ? here : repo;
    const relative = pathname.startsWith('/study/') ? pathname.slice(7) : pathname.slice(1);
    const file = resolve(base, relative || 'fixture.html');
    if (!file.startsWith(`${base}/`) || !['.js','.mjs','.json','.html'].includes(extname(file))) { res.writeHead(404).end(); return; }
    const content = await readFile(file);
    res.setHeader('content-type', extname(file) === '.html' ? 'text/html' : extname(file) === '.json' ? 'application/json' : 'text/javascript');
    res.setHeader('cache-control', 'no-store');
    res.end(content);
  } catch (_) { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const profile = await mkdtemp('/tmp/xtend-motion-chrome-');
const chromiumArgs = [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--no-first-run',
  '--no-default-browser-check', '--disable-background-networking',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--window-size=1440,1100', '--force-device-scale-factor=1',
  `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'
];
const allowedCpus = (await readFile('/proc/self/status','utf8')).match(/Cpus_allowed_list:\s*(\S+)/)[1];
const core = allowedCpus.split(/[-,]/)[0];
const chrome = external
  ? spawn('/usr/bin/taskset', ['-c', core, process.env.CHROMIUM_BINARY || '/usr/bin/chromium', ...chromiumArgs], { stdio: ['ignore','ignore','pipe'] })
  : spawn('/usr/bin/chromium', chromiumArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
const hogs = new Set();
function startExternalLoad() {
  for (let i=0;i<4;i++) {
    const child = spawn('/usr/bin/taskset', ['-c', core, process.execPath, '--eval', 'const end=Date.now()+15000;let x=1;while(Date.now()<end){for(let j=0;j<10000;j++)x=Math.sqrt(x+j);}'], { stdio: 'ignore' });
    hogs.add(child);
  }
}
function stopExternalLoad() { for (const child of hogs) child.kill('SIGTERM'); hogs.clear(); }
let stderr = '';
chrome.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-20000); });
let page, browser;
const evidence = { metadata: {}, trials: [], navigation: [], probes: {} };
try {
  let devtools;
  for (let i = 0; i < 100; i++) {
    try { devtools = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n'); break; } catch (_) { await wait(50); }
  }
  if (!devtools) throw new Error(`Chromium startup failed: ${stderr}`);
  const cdpOrigin = `http://127.0.0.1:${devtools[0]}`;
  browser = await CDP.connect(`ws://127.0.0.1:${devtools[0]}${devtools[1]}`);
  const targets = await (await fetch(`${cdpOrigin}/json/list`)).json();
  page = await CDP.connect(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  const sourceHashes = {};
  for (const file of ['rmt-motion-policy-model.js','rmt-motion-policy-controller.js','rmt-motion-policy-browser-adapter.js','rmt-motion-policy-runtime.js','rmt-animation-engine-runtime.js','rmt-surface-transition-runtime.js']) {
    sourceHashes['xtendrmt/'+file] = createHash('sha256').update(await readFile(join(repo,'xtendrmt',file))).digest('hex');
  }
  sourceHashes['components/xutils.definition.js'] = createHash('sha256').update(await readFile(join(repo,'components/xutils.definition.js'))).digest('hex');
  const version = await browser.send('Browser.getVersion');
  const system = await browser.send('SystemInfo.getInfo');
  evidence.metadata = {
    sourceHashes, startedAt: new Date().toISOString(), commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim(),
    node: process.version, browser: version, platform: os.platform(), arch: os.arch(),
    cpus: os.cpus().length, cpuModel: os.cpus()[0].model,
    cpuMax: (await readFile('/sys/fs/cgroup/cpu.max', 'utf8')).trim(),
    requestedWindowSize: { width: 1440, height: 1100, deviceScaleFactor: 1 },
    gpu: system.gpu, chromiumArgs: chromiumArgs.map(a => a.startsWith('--user-data-dir=') ? '--user-data-dir=<temporary>' : a),
    repetitions, order: 'deterministically shuffled within repetition; warmup before measured trials',
    policy: 'production createRmtMotionPolicyRuntime; 32ms sustained / 80ms severe / 5s hold / 2s recovery', warmups,
    load: external
      ? { type: 'four separate CPU workers and all benchmark Chromium processes pinned to one logical CPU', core, workerHardLimitMs: 15000, warmupMs: 850, note: 'controlled one-core contention, no injected main-thread busy loop' }
      : { type: 'main-thread busy loop', burnMs: 32, periodMs: 50, warmupMs: 850 },
    measurement: 'fixed 3200ms requested window, four rounds at 0/700/1400/2100ms; CDP main-thread durations and process CPU sampled at window boundaries',
    modeNote: 'all modes use production MotionPolicy, AnimationEngine, DOM renderer and XUtils; full is explicit full, auto enables monitoring'
  };
  await page.send('Runtime.enable');
  await page.send('Performance.enable');
  await page.send('Runtime.addBinding', { name: '__studyMark' });
  const marks = {};
  page.on('Runtime.bindingCalled', async event => {
    if (event.name !== '__studyMark') return;
    const { id, label } = JSON.parse(event.payload);
    try {
      const metricResult = await page.send('Performance.getMetrics');
      const processes = (await browser.send('SystemInfo.getProcessInfo')).processInfo;
      marks[label] = { metrics: Object.fromEntries(metricResult.metrics.map(m => [m.name, m.value])), processes };
      await page.send('Runtime.evaluate', { expression: `window.__studyResolvers.get(${id})()` });
    } catch (error) { console.error('mark failed', error.message); }
  });
  const errors = [];
  page.on('Runtime.exceptionThrown', e => errors.push(e.exceptionDetails.text));
  let pageRun = 0;
  async function loadPage() {
    const tag = `run=${++pageRun}`;
    await page.send('Page.navigate', { url: `${origin}/study/fixture.html?${tag}` });
    for (let i = 0; i < 100; i++) { if (await page.evaluate(`!!window.studyReady && location.search === '?${tag}'`)) break; await wait(30); }
    if (!await page.evaluate('!!window.studyReady')) throw new Error(`Fixture failed: ${errors.join('; ')}`);
    await page.evaluate(`window.__studyResolvers = new Map(); window.__studyMarkId=0; window.studyMetricsMark = label => new Promise(resolve => {const id=++window.__studyMarkId;window.__studyResolvers.set(id,()=>{window.__studyResolvers.delete(id);resolve();});window.__studyMark(JSON.stringify({id,label}));});`);
  }
  function metricsDelta() {
    const a = marks.start, b = marks.end;
    const result = {};
    for (const key of ['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','LayoutCount','RecalcStyleCount','Timestamp']) {
      result[key] = b.metrics[key] - a.metrics[key];
    }
    const cpu = {};
    for (const process of b.processes) {
      const previous = a.processes.find(p => p.id === process.id);
      if (previous) cpu[process.type] = (cpu[process.type] || 0) + (process.cpuTime - previous.cpuTime);
    }
    result.processCpuSeconds = cpu;
    return result;
  }
  const call = (name, config) => page.evaluate(`window.study.${name}(${JSON.stringify(config)})`);
  await loadPage();
  evidence.metadata.viewport = await page.evaluate('({width:innerWidth,height:innerHeight,deviceScaleFactor:devicePixelRatio,visibility:document.visibilityState})');
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  const configsForRun = [
    ...['full','reduced','auto'].map(mode => ({ mode, load: true, loadKind: 'external', effect: 'fade-blur', count: 16 })),
    ...['full','auto'].map(mode => ({ mode, load: false, effect: 'slide-left', count: 1 }))
  ];
  for (let warmup = 0; warmup < warmups; warmup++) for (const config of configsForRun) {
    await loadPage();
    if (config.load) startExternalLoad();
    try { await call('workload', config); } finally { stopExternalLoad(); }
  }
  console.log(`Completed ${warmups} warmups for each of five cases`);
  let seed = 1205;
  function random() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2**32; }
  for (let rep = 0; rep < repetitions; rep++) {
    const configs = configsForRun.map(c => ({ ...c }));
    for (let i = configs.length - 1; i > 0; i--) { const j = Math.floor(random()*(i+1)); [configs[i],configs[j]]=[configs[j],configs[i]]; }
    for (const config of configs) {
      await loadPage();
      if (config.load) startExternalLoad();
      let result;
      try { result = await call('workload', config); }
      finally { stopExternalLoad(); }
      const row = { rep, ...config, ...result, cdp: metricsDelta() };
      if (row.completed !== config.count*4 || row.active !== 0 || row.nativeRemaining !== 0 || row.diagnostics.length) throw new Error(`Workload integrity failed: ${JSON.stringify(row)}`);
      evidence.trials.push(row);
      console.log(JSON.stringify({ rep, ...config, native: result.counters.nativeStarts, taskMs: +(row.cdp.TaskDuration*1000).toFixed(1), frameP95: +result.frameP95Ms.toFixed(1), queueP95: +result.queueP95Ms.toFixed(1), reduced: result.prePolicy.reduced }));
      await writeFile(outPath, JSON.stringify(evidence, null, 2));
    }
  }
  evidence.probes.pageErrors = errors;
  evidence.metadata.finishedAt = new Date().toISOString();
  await writeFile(outPath, JSON.stringify(evidence, null, 2));
  const percentile = (values,p) => {const a=values.toSorted((a,b)=>a-b);return a[Math.floor((a.length-1)*p)];};
  const median = values => {const a=values.toSorted((a,b)=>a-b);return a.length%2 ? a[(a.length-1)/2] : (a[a.length/2-1]+a[a.length/2])/2;};
  const groups = configsForRun.map(config => {
    const rows = evidence.trials.filter(t=>t.mode===config.mode && t.load===config.load);
    return { ...config, samples: rows.length, processCpuMs: median(rows.map(t=>Object.values(t.cdp.processCpuSeconds).reduce((a,b)=>a+b,0)*1000)),
      frameP95Ms: percentile(rows.flatMap(t=>t.frameIntervalsMs),.95), nativeStarts: rows.map(t=>t.counters.nativeStarts) };
  });
  const cell = (load, mode) => groups.find(g=>g.load===load && g.mode===mode);
  const checks = {
    cpuSavings20Percent: cell(true,'auto').processCpuMs <= cell(true,'full').processCpuMs*.8,
    loadedFrameBudget: cell(true,'auto').frameP95Ms <= cell(true,'reduced').frameP95Ms*1.5,
    idleOverhead5Percent: cell(false,'auto').frameP95Ms <= cell(false,'full').frameP95Ms*1.05,
    cleanLifecycle: evidence.probes.pageErrors.length===0
  };
  const qualification = { schema:'xtend.rmt.adaptive-motion-qualification.v1', qualifying: !quick && repetitions>=30, warmups, repetitions,
    ok:Object.values(checks).every(Boolean), checks, groups, sourceHashes, browser:version.product, gpu:system.gpu.auxAttributes.glRenderer,
    limitations:['Software-rendered Cloud Chromium; no hardware GPU/60Hz/120Hz device qualification','Fixed warm DOM workload, not full product app or field INP'] };
  await writeFile(join(dirname(outPath),'qualification.json'),JSON.stringify(qualification,null,2));
  console.log(JSON.stringify(qualification,null,2));
  console.log(`Saved ${outPath}`);
  if (!qualification.ok && !quick) process.exitCode = 1;
} catch (error) {
  evidence.failure = error.stack;
  await writeFile(outPath, JSON.stringify(evidence, null, 2));
  throw error;
} finally {
  stopExternalLoad();
  page?.close(); browser?.close(); chrome.kill('SIGTERM'); server.closeAllConnections(); server.close();
  await wait(300);
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
}
