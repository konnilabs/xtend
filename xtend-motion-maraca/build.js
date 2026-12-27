// Explicit Node build composition. Maraca owns its bundle, budgets and caches.
// This adapter owns only the two Motion files and their independent identity.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { MOTION_SCENE_PLAN_SCHEMA, MotionScenePlanError, validateMotionScenePlan } from '@ccslabs/xtend-motion/scene-plan';
import { motionChannel, validateMotionGrants } from './grants.js';
import { resolveMotionPreset } from './presets.js';

const schema = 'xtend.motion.maraca-build.v1';
const planName = 'xtend.motion.scene-plan.json', reportName = 'xtend.motion.report.json';
const digest = data => createHash('sha256').update(data).digest('hex');
const json = value => JSON.stringify(value) + '\n';
const active = new Set();

function local(root, path) {
  const file = realpathSync(resolve(root, path));
  const name = relative(realpathSync(root), file);
  if (!name || name === '..' || name.startsWith('..' + sep) || isAbsolute(name)) {
    throw new TypeError('Expected a file inside the declared root');
  }
  return file;
}

function checkKeys(node, path = '') {
  if (node.type === 'array') node.elements.forEach((element, index) => checkKeys(element, path + '/' + index));
  if (node.type !== 'object') return;
  const seen = new Set();
  for (const { key, node: child } of node.entries) {
    const pointer = path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1');
    if (seen.has(key)) throw new MotionScenePlanError('duplicate_field', pointer, 'Duplicate JSON field');
    seen.add(key);
    checkKeys(child, pointer);
  }
}

// Only source tracks explicitly naming a compiled animation opt into conversion.
// No preset, host binding or compiler-specific source reference reaches the wire.
function compile(input, artifact) {
  const references = new Map();
  input.scenes.forEach((scene, i) => {
    if (!Array.isArray(scene?.tracks)) return;
    scene.tracks.forEach((track, j) => {
      if (!track || !Object.hasOwn(track, 'preset')) return;
      const path = '/scenes/' + i + '/tracks/' + j + '/preset';
      const preset = artifact.animationEngine?.animations?.find(item => item.id === track.preset);
      if (!preset || typeof track.preset !== 'string') throw new MotionScenePlanError('unknown_preset', path, 'Unknown animation');
      if (['from', 'to', 'frames', 'easing'].some(key => Object.hasOwn(track, key))) {
        throw new MotionScenePlanError('ambiguous_preset', path, 'A preset supplies all keyframes and easing');
      }
      try { Object.assign(track, resolveMotionPreset(preset, track.property)); }
      catch (error) { throw new MotionScenePlanError('unsupported_preset', path, error.message); }
      references.set(preset.id, digest(json(preset)));
      delete track.preset;
    });
  });
  return { document: validateMotionScenePlan(input), references: Object.fromEntries([...references].sort()) };
}

function checkBindings(document, bindings, plan, artifact) {
  const declared = artifact.surfaces?.length ? artifact.surfaces : plan.surfaces;
  const scope = { surfaces: new Set(declared.map(s => s.id)), transitions: plan.transitions?.enabled === true };
  const names = new Set(document.scenes.map(scene => scene.id));
  const claims = new Set(), result = Object.create(null);
  if (!bindings || Reflect.ownKeys(bindings).some(name => !names.has(name))) throw new TypeError('Expected bindings for declared scenes');
  for (const scene of document.scenes) {
    const grants = Object.getOwnPropertyDescriptor(bindings, scene.id)?.value;
    try {
      const targets = validateMotionGrants(scene, grants, scope);
      for (const { surfaceId, property } of Object.values(targets)) {
        const claim = JSON.stringify([surfaceId, motionChannel(property, scope.transitions)]);
        if (claims.has(claim)) throw new TypeError('Two scenes claim the same Surface property');
        claims.add(claim);
      }
      result[scene.id] = targets;
    } catch (error) {
      throw new MotionScenePlanError('invalid_binding', '/bindings/' + scene.id + (error.path || ''), error.message);
    }
  }
  return result;
}

function diagnostic(error, model, source) {
  const pointer = error instanceof MotionScenePlanError ? error.path : '';
  const entry = { code: error instanceof MotionScenePlanError ? error.code : 'xtend.motion.build_failed',
    severity: 'error', message: error.message, pointer };
  if (!model || pointer.startsWith('/bindings/')) return entry;
  let at = pointer, range;
  do {
    range = model.findJsonPointerRange(at)?.range;
    if (range || !at) break;
    at = at.slice(0, at.lastIndexOf('/'));
  } while (true);
  return { ...entry, range, sourceRef: { filePath: source, pointer, range } };
}

function publish(file, text) {
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(temp, text, { flag: 'wx' });
    renameSync(temp, file);
  } finally { rmSync(temp, { force: true }); }
}

// Only retire files from a previous successful publication in this directory.
// In particular, never unlink a user file that happens to have a reserved name.
function invalidate(target, report, inputs) {
  if (!existsSync(report) && !existsSync(target)) return;
  for (const file of [target, report]) {
    if (existsSync(file) && (!lstatSync(file).isFile() ||
        inputs.some(input => existsSync(input) && realpathSync(input) === realpathSync(file)))) {
      throw new Error('Motion output conflicts with a source or a non-regular file');
    }
  }
  const { buildId, ...prior } = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : {};
  if (prior.schema !== schema || prior.plan?.fileName !== planName ||
      digest(json(prior)) !== buildId ||
      (existsSync(target) && digest(readFileSync(target)) !== prior.plan.sha256)) {
    throw new Error('Motion output already exists and is not an unmodified build artifact');
  }
  rmSync(target, { force: true });
  rmSync(report, { force: true });
}

/** Build a single Classic CSR application. A missing plan disables the preview. */
export async function buildMaracaMotionBundle({ buildMaracaBundleAsync, createRmtSourceModel }, input, options) {
  const { rootDir = process.cwd(), source, bindings } = options;
  if (typeof input.out !== 'string' || !input.out.trim()) throw new TypeError('Motion needs an explicit Maraca output directory');
  const output = resolve(rootDir, input.out);
  if (active.has(output)) throw new Error('A Motion build already owns this output directory');
  active.add(output);
  const target = join(output, planName), report = join(output, reportName);
  let maraca, model;
  const failure = diagnostics => ({ schema, ok: false, diagnostics, maraca, motion: null });
  try {
    // Invalidate the preview before parsing, resolving presets or running Maraca.
    const inline = typeof input.sourceText === 'string' ? input.sourceText : input.sourceContent;
    const inputs = [source, input.source, input.src, input.app, input.config].filter(v => typeof v === 'string');
    invalidate(target, report, inputs.map(file => resolve(rootDir, file)));
    const path = local(rootDir, source);
    const text = readFileSync(path, 'utf8');
    model = createRmtSourceModel({ filePath: path, text });
    const parsed = model.parseJson();
    if (!parsed.ok) return failure(parsed.diagnostics.map(item => ({ ...item, pointer: item.pointer ?? '',
      sourceRef: { filePath: source, pointer: item.pointer ?? '', range: item.range } })));
    checkKeys(parsed.tree);
    const needsPresets = parsed.value?.schema === MOTION_SCENE_PLAN_SCHEMA && Array.isArray(parsed.value.scenes) &&
      parsed.value.scenes.some(s => Array.isArray(s?.tracks) && s.tracks.some(t => t && Object.hasOwn(t, 'preset')));
    const portable = needsPresets ? null : validateMotionScenePlan(parsed.value);

    maraca = await buildMaracaBundleAsync(input, { rootDir });
    const { plan, bundleReport } = maraca;
    if (!maraca.ok) return failure(plan.diagnostics?.length ? plan.diagnostics : [
      { code: 'xtend.motion.maraca_failed', severity: 'error', message: maraca.status }
    ]);
    if (plan.outputDir !== output || plan.schema !== 'xtend.maraca.build-plan.v4' ||
        !plan.orchestration?.enabled || !plan.kernel?.enabled || plan.pwa?.enabled) {
      throw new TypeError('Expected a Classic CSR build with orchestration and kernel enabled and no PWA precache');
    }
    const artifact = plan.orchestration.artifact;
    const { document, references } = portable ? { document: portable, references: {} } : compile(parsed.value, artifact);
    const grants = checkBindings(document, bindings, plan, artifact);
    const payload = json(document);
    const files = bundleReport.bundleFiles.map(({ fileName, bytes: expected, sha256 }) => {
      const bytes = readFileSync(local(output, fileName));
      const actual = digest(bytes);
      if (expected !== bytes.length || (sha256 && actual !== sha256)) throw new Error('Changed Maraca asset: ' + fileName);
      return { fileName, bytes: bytes.length, sha256: actual };
    }).sort((a, b) => a.fileName < b.fileName ? -1 : a.fileName > b.fileName ? 1 : 0);
    if (readFileSync(local(rootDir, source), 'utf8') !== text ||
        digest(typeof inline === 'string' ? inline : readFileSync(plan.sourcePath, 'utf8')) !== plan.sourceHash) {
      throw new Error('Source changed during the Motion build');
    }
    const manifest = {
      schema, profile: plan.profile, buildSchema: plan.schema, compilerSchema: plan.rmt.compilerSchema,
      source: plan.source, sourceHash: plan.sourceHash, configFingerprint: plan.configFingerprint,
      motionSource: relative(rootDir, path).split(sep).join('/'), motionSourceHash: digest(text),
      plan: { schema: document.schema, fileName: planName, bytes: Buffer.byteLength(payload), sha256: digest(payload) },
      bindings: grants, references, files
    };
    const motion = { ...manifest, buildId: digest(json(manifest)) };
    publish(report, json(motion));
    try { publish(target, payload); }
    catch (error) { rmSync(report, { force: true }); throw error; }
    return { schema, ok: true, diagnostics: [], maraca, motion };
  } catch (error) {
    return failure([diagnostic(error, model, source)]);
  } finally {
    active.delete(output);
  }
}
