import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import hypervisor from '../../tools/browser-hypervisor/index.js';

const demo = '/examples/xtend-motion/index.html';
const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const mime = { html: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json' };

async function serve(directory, request, response) {
  const { pathname } = new URL(request.url, 'http://127.0.0.1');
  if (pathname === '/favicon.ico') return response.writeHead(204).end();
  if (directory === root && !/^\/(examples\/xtend-motion|xtend-motion|xtend-animation-engine|xtendrmt|rmt-kernel)\/[\w./-]+\.(js|mjs|css|html|json)$/.test(pathname)) {
    return response.writeHead(404).end();
  }
  try {
    const file = await realpath(path.join(directory, decodeURIComponent(pathname)));
    if (!file.startsWith(directory + path.sep)) return response.writeHead(404).end();
    const data = await readFile(file);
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
export async function browser(t, { directory, entry = demo } = {}) {
  const { driverPath, browserBinary } = hypervisor.providerOptions();
  const driver = hypervisor.findExecutable('chromedriver', driverPath, { explicitOnly: Boolean(driverPath) });
  assert.ok(driver, 'ChromeDriver is required for the Motion browser tests');
  const base = directory ? await realpath(directory) : root;
  const server = createServer((req, res) => serve(base, req, res)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port + entry;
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
