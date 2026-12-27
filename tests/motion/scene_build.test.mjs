import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { buildMaracaMotionBundle, demo, ports, rootDir } from '../../examples/xtend-motion/build.mjs';
import { bindings } from '../../examples/xtend-motion/bindings.mjs';
import { validateMotionScenePlan } from '../../xtend-motion/scene-plan.js';

const orbit = readFileSync(join(rootDir, demo, 'orbit.motion.json'), 'utf8');
const rmt = readFileSync(join(rootDir, demo, 'orbit.rmt'), 'utf8');
const hash = data => createHash('sha256').update(data).digest('hex');
function fixture(t) {
  const temp = mkdtempSync(join(rootDir, '.motion-build-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const file = join(temp, 'input.json'), out = join(temp, 'out');
  const source = relative(rootDir, file);
  const target = join(out, 'xtend.motion.scene-plan.json'), report = join(out, 'xtend.motion.report.json');
  function build(text = orbit, patch = {}, grants = bindings) {
    writeFileSync(file, text);
    return buildMaracaMotionBundle(ports, {
      sourceText: rmt, virtualSourcePath: 'orbit.rmt', out, profile: 'debug', lazy: 'none',
      css: 'external', kernel: 'strict', orchestration: 'strict', hydration: 'strict',
      validation: 'off', transitions: 'off', ...patch
    }, { rootDir, source, bindings: grants });
  }
  return { file, source, out, target, report, build };
}

test('real Maraca build publishes deterministic, separate plan and bindings with exact byte counts', async t => {
  const f = fixture(t);
  const first = await f.build();
  assert.equal(first.ok, true, JSON.stringify(first.diagnostics));
  const raw = readFileSync(f.target);
  const plan = JSON.parse(raw);
  assert.deepEqual(plan, validateMotionScenePlan(JSON.parse(orbit)));
  assert.equal(first.motion.plan.sha256, hash(raw));
  assert.equal(first.motion.plan.bytes, raw.length);
  assert.doesNotMatch(raw.toString(), /surfaceId|orbit\.dial|kernel|lane|preset|server/);
  const manifest = JSON.parse(readFileSync(f.report));
  assert.deepEqual(manifest.bindings, bindings);
  assert.deepEqual(manifest.references, {});
  assert.equal(manifest.files.reduce((sum, file) => sum + file.bytes, 0), first.maraca.bundleReport.bytes);
  for (const asset of manifest.files) assert.equal(asset.sha256, hash(readFileSync(join(f.out, asset.fileName))));
  const repeat = await f.build();
  assert.deepEqual(repeat.motion, first.motion);
  assert.deepEqual(readFileSync(f.target), raw);
  const edit = await f.build(orbit.replace('"to": 180', '"to": 181'));
  assert.equal(edit.ok, true);
  assert.notEqual(edit.motion.buildId, first.motion.buildId);
  assert.notEqual(edit.motion.plan.sha256, first.motion.plan.sha256);
  const config = await f.build(orbit, { profile: 'production' });
  assert.equal(config.ok, true, JSON.stringify(config.diagnostics));
  assert.notEqual(config.motion.buildId, first.motion.buildId);
  assert.equal(config.motion.plan.sha256, first.motion.plan.sha256);
});

test('failed rebuilds remove the preview and retain the original UTF-16 range', async t => {
  const f = fixture(t);
  assert.equal((await f.build()).ok, true);
  const bad = orbit.replace('"deg"', '"px"').replaceAll('\n', '\r\n');
  const result = await f.build(bad);
  assert.equal(result.ok, false);
  assert.equal(result.motion, null);
  const [issue] = result.diagnostics;
  assert.equal(issue.code, 'xtend.motion.invalid_unit');
  assert.equal(issue.sourceRef.filePath, f.source);
  assert.equal(issue.pointer, '/scenes/0/tracks/0/unit');
  assert.equal(bad.slice(issue.range.startOffset, issue.range.endOffset), '"px"');
  assert.equal(issue.range.start.line, bad.slice(0, bad.indexOf('"px"')).split('\n').length - 1);
  assert.equal(existsSync(f.target) || existsSync(f.report), false);
  for (const [text, code] of [[orbit.replace('.v1', '.v2'), 'unsupported_schema'],
    [orbit.replace('"to": 180', '"to": 90, "to": 180'), 'duplicate_field']]) {
    const invalid = await f.build(text);
    assert.equal(invalid.diagnostics[0].code, 'xtend.motion.' + code);
    assert.ok(invalid.diagnostics[0].range);
    assert.equal(existsSync(f.target), false);
  }
  assert.equal((await f.build()).ok, true);
  const failed = await f.build(orbit, { sourceText: 'template {' });
  assert.equal(failed.ok, false);
  assert.ok(failed.diagnostics.length);
  assert.equal(existsSync(f.target) || existsSync(f.report), false);
});

test('bind only to actual Surface declarations and reject conflicts across scenes', async t => {
  const f = fixture(t);
  const grants = structuredClone(bindings);
  grants.orbit.angle.surfaceId = 'orbit.unknown';
  const invalid = await f.build(orbit, {}, grants);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].pointer, '/bindings/orbit/targets/angle/surfaceId');
  const doc = JSON.parse(orbit);
  doc.scenes.push({ ...doc.scenes[0], id: 'another' });
  const result = await f.build(JSON.stringify(doc), {}, { ...bindings, another: bindings.orbit });
  assert.equal(result.ok, false);
  assert.match(result.diagnostics[0].message, /Two scenes/);
  assert.equal(existsSync(f.target), false);
});

test('explicit preset resolution follows the actual compiler and invalidates transitive identity', async t => {
  const f = fixture(t);
  const declaration = `
  animation orbit.fade {
    preset fade
    durationMs 260
    easing "linear"
    keyframe enter {
      opacity 0.1
      offset 0
    }
    keyframe enter {
      opacity 1
      offset 1
    }
    reducedMotion instant
  }`;
  const sourceText = rmt.replace(/}\s*$/, declaration + '\n}');
  const doc = JSON.parse(orbit);
  const track = doc.scenes[0].tracks[1];
  delete track.frames;
  delete track.easing;
  track.preset = 'orbit.fade';
  const text = JSON.stringify(doc);
  const initial = await f.build(text, { sourceText });
  assert.equal(initial.ok, true, JSON.stringify(initial.diagnostics));
  assert.deepEqual(Object.keys(initial.motion.references), ['orbit.fade']);
  const compiled = JSON.parse(readFileSync(f.target)).scenes[0].tracks.find(t => t.target === 'glow');
  assert.equal(compiled.frames[0].value, 0.1);
  assert.equal(Object.hasOwn(compiled, 'preset'), false);
  const changed = await f.build(text, { sourceText: sourceText.replace('opacity 0.1', 'opacity 0.2') });
  assert.equal(changed.ok, true);
  assert.notEqual(changed.motion.buildId, initial.motion.buildId);
  assert.notDeepEqual(changed.motion.references, initial.motion.references);
  assert.notEqual(changed.motion.plan.sha256, initial.motion.plan.sha256);
  const unsupported = sourceText.replace('"linear"', '"ease-out"');
  const unused = await f.build(orbit, { sourceText: unsupported });
  assert.equal(unused.ok, true);
  assert.deepEqual(unused.motion.references, {});
  for (const [input, code] of [[unsupported, 'unsupported_preset'], [rmt, 'unknown_preset']]) {
    const blocked = await f.build(text, { sourceText: input });
    assert.equal(blocked.ok, false);
    const [issue] = blocked.diagnostics;
    assert.equal(issue.code, 'xtend.motion.' + code);
    assert.equal(text.slice(issue.range.startOffset, issue.range.endOffset), '"orbit.fade"');
    assert.equal(existsSync(f.target), false);
  }
});

test('sourceContent, deleted files, concurrent edits and unrelated files fail safely', async t => {
  const f = fixture(t);
  const inline = { sourceText: undefined, sourceContent: rmt };
  const initial = await f.build(orbit, inline);
  assert.equal(initial.ok, true, JSON.stringify(initial.diagnostics));
  rmSync(f.file);
  const missing = await buildMaracaMotionBundle(ports, { out: f.out }, { rootDir, source: f.source, bindings });
  assert.equal(missing.ok, false);
  assert.equal(existsSync(f.target) || existsSync(f.report), false);
  const pending = f.build();
  writeFileSync(f.file, orbit + '\n');
  const stale = await pending;
  assert.equal(stale.ok, false);
  assert.match(stale.diagnostics[0].message, /changed during/);
  assert.equal(existsSync(f.target) || existsSync(f.report), false);
  const syntax = await f.build('{');
  assert.equal(syntax.ok, false);
  assert.equal(syntax.diagnostics[0].sourceRef.filePath, f.source);
  assert.ok(syntax.diagnostics[0].range);
  writeFileSync(f.target, 'local file');
  const conflict = await f.build();
  assert.equal(conflict.ok, false);
  assert.equal(readFileSync(f.target, 'utf8'), 'local file');
});
