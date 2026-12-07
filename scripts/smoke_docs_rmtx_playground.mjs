#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = path.join(root, '.xtend-test-results/docs-current');
await mkdir(artifacts, { recursive: true });
let server, browser;
async function freePort() {
  return new Promise(resolve => {
    const listener = net.createServer();
    listener.listen(0, '127.0.0.1', () => { const port = listener.address().port; listener.close(() => resolve(port)); });
  });
}
try {
  let base = process.env.XTEND_DOCS_TEST_URL;
  if (!base) {
    const port = await freePort(); base = `http://127.0.0.1:${port}`;
    server = spawn('php', ['-S', `127.0.0.1:${port}`, 'docs/dev-router.php'], { cwd: root, stdio: 'ignore' });
    server.on('error', error => console.error(error.message));
    let ready = false;
    for (let attempt = 0; attempt < 50; attempt++) {
      try { await fetch(base + '/docs/navigation.json'); ready = true; break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, 'PHP Docs host did not start.');
  }
  browser = await chromium.launch({ executablePath: process.env.XTEND_CHROMIUM_BINARY || '/usr/bin/chromium', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // XRouter adopts route hosts into its Shadow DOM. Use the same deep surface
  // boundary as Playwright locators for assertions executed inside the page.
  await page.addInitScript(() => {
    window.__docsTestQueryAll = selector => {
      const found = [];
      const visit = root => {
        found.push(...root.querySelectorAll(selector));
        for (const element of root.querySelectorAll('*')) if (element.shadowRoot) visit(element.shadowRoot);
      };
      visit(document); return found;
    };
    window.__docsTestQuery = selector => window.__docsTestQueryAll(selector)[0] || null;
  });
  const preview = page.locator('[data-rmtx-preview-root]');
  const editor = page.locator('[data-rmt-playground-editor] textarea');
  const language = page.locator('[data-rmt-playground-language] select');
  const presets = page.locator('[data-rmt-playground-preset] select');
  const nativeReady = () => page.locator('[data-native-preview-state="ready"]').waitFor({ timeout: 45000 });
  await page.goto(base + '/docs/en/learn-rmt-playground', { waitUntil: 'networkidle', timeout: 60000 });
  await nativeReady();
  assert.equal(await language.inputValue(), 'rmtx'); assert.match(await preview.innerText(), /Hello RMTX/);
  await presets.selectOption('rmtx-action'); await nativeReady();
  await page.waitForFunction(() => window.__docsTestQuery('[data-rmtx-preview-root] output')?.textContent === 'Click the button');
  await preview.locator('x-button button').click();
  await page.waitForFunction(() => window.__docsTestQuery('[data-rmtx-preview-root] output')?.textContent === 'click');
  await presets.selectOption('rmtx-conditional');
  await page.waitForFunction(() => window.__docsTestQuery('[data-rmtx-preview-root] p')?.textContent === 'This view is conditional');
  await preview.locator('x-button button').click();
  await page.waitForFunction(() => !window.__docsTestQuery('[data-rmtx-preview-root] p'));
  await presets.selectOption('rmtx-keyed');
  await page.waitForFunction(() => window.__docsTestQueryAll('[data-rmtx-preview-root] x-button').length === 2);
  assert.equal(await preview.locator('x-button').count(), 2);
  const source = (await readFile(path.join(root, 'docs/examples/rmtx/action.rmtx'), 'utf8')).replace('Click the button', 'Draft RMTX');
  await editor.fill(source);
  await page.waitForFunction(() => window.__docsTestQuery('[data-rmtx-preview-root] output')?.textContent === 'Draft RMTX');
  const colors = await preview.locator('x-button button').evaluate(button => {
    const style = getComputedStyle(button); return { foreground: style.color, background: style.backgroundColor };
  });
  const luminance = color => {
    const channels = color.match(/[\d.]+/gu).slice(0, 3).map(Number).map(value => value / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const fg = luminance(colors.foreground), bg = luminance(colors.background);
  assert.ok((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) >= 4.5, 'Native preview buttons require readable text contrast.');
  const controlsFit = await presets.evaluate(select => {
    const host = select.getRootNode().host;
    const bar = host.closest('.docs-rmt-playground-template-bar');
    return select.getBoundingClientRect().right <= bar.getBoundingClientRect().right + 1;
  });
  assert.equal(controlsFit, true, 'Language/preset controls remain inside the editor.');
  await language.selectOption('rmt-vnext');
  await page.waitForFunction(() => window.__docsTestQuery('[data-rmt-playground-root]')?.dataset.sourceSyntax === 'rmt-vnext' && window.xtendDocsRmtPlaygroundLastCompile?.ok && !window.__docsTestQuery('[data-rmtx-preview-root]'));
  const classic = await editor.inputValue(); assert.match(classic, /template learn\.rmt/);
  await editor.fill(classic + '\n// Classic draft');
  await language.selectOption('rmtx'); assert.equal(await editor.inputValue(), source);
  await nativeReady();
  await language.selectOption('rmt-vnext'); assert.match(await editor.inputValue(), /Classic draft/);
  await language.selectOption('rmtx');
  await page.waitForFunction(() => window.__docsTestQuery('[data-rmtx-preview-root] output')?.textContent === 'Draft RMTX');
  await page.screenshot({ path: path.join(artifacts, 'playground-en-desktop.png'), fullPage: true });
  const old = await page.locator('[data-rmt-playground-root]').elementHandle();
  await page.evaluate(() => window.__docsTestQuery('a[href="/docs/en/readme"]')?.click());
  await page.waitForFunction(() => !window.__docsTestQuery('[data-rmt-playground-root]'));
  assert.equal(await old.evaluate(root => root.__xtendDocsDisposed), true);
  assert.equal(await old.evaluate(async root => {
    try { await root.__xtendDocsMaracaPlanRuntime.dispatchCommand('change', { text: 'stale' }); return false; } catch { return true; }
  }), true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + '/docs/de/learn-rmt-playground', { waitUntil: 'networkidle', timeout: 60000 });
  await nativeReady(); assert.equal(await language.inputValue(), 'rmtx');
  await language.focus(); assert.equal(await language.evaluate(node => node.getRootNode().activeElement === node), true);
  await page.locator('#theme-toggle').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(artifacts, 'playground-de-mobile-dark.png'), fullPage: true });
  assert.ok(!/RMT[- ]RMT Classic/u.test(await page.locator('body').innerText()));
  for (const locale of ['de', 'en']) {
    await page.goto(base + `/docs/${locale}/rmtx-quick-start`, { waitUntil: 'networkidle', timeout: 60000 });
    await page.locator('.rmtx-operator').first().waitFor();
    assert.ok(await page.locator('.rmtx-operator').count() > 5, 'Article code uses the shared RMTX grammar.');
    for (const query of ['RMTX', 'XTensions 2.0', '0.9.1', 'fallback-mounted']) {
      await page.evaluate(query => {
        const input = window.__docsTestQuery('#search-input');
        input.value = query;
        input.dispatchEvent(new CustomEvent('input-changed', { bubbles: true, composed: true, detail: { value: query } }));
      }, query);
      await page.waitForFunction(query => {
        const history = window.xtendDocsShellRuntime?.searchRuntime?.listHistory() || [];
        const last = history.at(-1);
        return last?.query === query && !last.superseded && window.__docsTestQueryAll('[data-docs-search-result]').length > 0;
      }, query);
    }
    const resources = await page.evaluate(() => performance.getEntriesByType('resource').map(entry => entry.name));
    assert.ok(resources.some(url => /\.fulltext\.[a-z-]+\.[a-f0-9]{16}\.json/u.test(url)), 'Sparse search loads the full-text shards.');
  }
  assert.deepEqual(errors, []);
  console.log('Docs RMTX browser smoke passed: four native presets, Model/DOM interaction, Classic, drafts, route disposal, DE/EN, mobile, article highlighting and sharded search.');
} finally {
  await browser?.close(); server?.kill('SIGTERM');
}
