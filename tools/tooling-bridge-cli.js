#!/usr/bin/env node
'use strict';
// Keep this CLI entry parseable on older hosts so the runtime error survives PHP transport.
const runtimeSupported = Number(process.versions.node.split('.')[0]) >= 24;
let body = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { body += chunk; });
process.stdin.on('end', async () => {
  let envelope = {};
  try {
    envelope = body.trim() ? JSON.parse(body) : {};
    if (!runtimeSupported) throw new Error('XTend tooling bridge requires Node 24 or newer.');
    const { executeToolingBridgeOperation } = require('./tooling-bridge');
    const output = await executeToolingBridgeOperation(envelope, { rootDir: process.cwd() });
    const serialized = JSON.stringify(output);
    if (Buffer.byteLength(serialized) > 16 * 1024 * 1024) throw new Error('Tooling bridge output exceeds 16 MiB.');
    process.stdout.write(`${serialized}\n`);
    if (!output.ok) process.exitCode = 2;
  } catch (error) {
    const payload = envelope && envelope.payload && typeof envelope.payload === 'object' ? envelope.payload : {};
    const options = payload.options || {};
    const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
    const project = (envelope && envelope.schema === 'xtend.compiler.tooling-bridge.v2') || payload.project === true || options.project === true
      || ['sourceSyntax', 'rmtxProvidersFile'].some(key => has(payload, key) || has(options, key))
      || /\.rmtx$/iu.test(payload.filePath || '');
    const schema = project ? 'xtend.compiler.tooling-bridge-response.v2' : 'xtend.compiler.tooling-bridge-response.v1';
    const status = runtimeSupported ? 'bridge-error' : 'bridge-runtime-unsupported';
    const code = runtimeSupported ? 'xtend.compiler.tooling_bridge.failed' : 'xtend.compiler.tooling_bridge.runtime_unsupported';
    const message = runtimeSupported ? error.message : 'XTend tooling bridge requires Node 24 or newer.';
    process.stdout.write(`${JSON.stringify({ schema, ok: false, status, diagnostics: [{ code, severity: 'error', message }] })}\n`);
    process.exitCode = 1;
  }
});
process.stdin.resume();
