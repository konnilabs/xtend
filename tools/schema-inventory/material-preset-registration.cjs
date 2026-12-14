'use strict';
// Exact, source-bound first registration for the approved Material successor.
// The engine authenticates the provider, scan and reviewed inventory first.
const crypto = require('node:crypto');
const { isDeepStrictEqual: equal } = require('node:util');
const FAMILY = ['xtend', 'material', 'maraca-preset'].join('.');
const LEGACY_ID = FAMILY + '.v1', ID = FAMILY + '.v2';
const HISTORICAL = 'tests/schemas/xtend-schema-inventory.json';
const HISTORICAL_SHA256 = '0c1ca03e989f4c1cfa5e07b2296e163ddda0090fd138677bc410feafce9661f3';
const LEGACY_SOURCES = Object.freeze({
  'xtend-material/maraca-preset.js': 'fa4084273afcc4e5cca380ad87297841295aca041cacba3865947a0ed4ee916b',
  'xtend-material/maraca-preset.d.ts': '4fbc134d3d45b38c3ecc6edc7979fd12182d5167c7a892cd4c9ad7d6ddde7391'
});
const DECLARATION = 'xtend-material/maraca-preset-v2.d.ts';
const VALIDATORS = ['tools/schema-inventory/engine.cjs', 'tools/schema-inventory/material-preset-registration.cjs',
  'tests/schemas/schema_inventory_suite.js', 'tests/material/material_design_kit_contract_suite.js'];
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const sorted = values => [...new Set(values)].sort();
const check = (ok, message) => { if (!ok) throw Error('Material preset registration: ' + message); };
const rename = value => JSON.parse(JSON.stringify(value).replaceAll('@xtend-material/core', '@ccslabs/xtend-material-core'));
const one = (rows, id) => { const matches = rows.filter(row => row.schemaId === id); check(matches.length === 1, 'exact schema membership required: ' + id); return matches[0]; };

function draft({ inventory, scan, readCurrent }) {
  const bytes = readCurrent(HISTORICAL);
  check(hash(bytes) === HISTORICAL_SHA256, 'historical audit changed');
  const historical = JSON.parse(bytes), previous = one(historical.entries, LEGACY_ID);
  check(!historical.entries.some(row => row.schemaId === ID), 'successor must not have historical release facts');
  for (const [file, digest] of Object.entries(LEGACY_SOURCES)) check(hash(readCurrent(file)) === digest, 'original v1 source changed: ' + file);
  const legacy = one(inventory.entries, LEGACY_ID), legacyScan = one(scan.entries, LEGACY_ID);
  for (const field of ['familyId', 'version', 'lifecycle', 'aliasOf', 'replacedBy', 'replacementDecision',
    'releasedFingerprintSetHash', 'history', 'releaseHistory', 'initialAuthorityReview']) {
    check(equal(legacy[field], previous[field]), 'v1 governance changed: ' + field);
  }
  check(equal(legacy.canonicalDefinition, previous.canonicalDefinition)
    && equal(legacyScan.canonicalDefinition, previous.canonicalDefinition)
    && equal(legacy.shapeFingerprints, previous.shapeFingerprints)
    && equal(legacyScan.shapeFingerprints, previous.shapeFingerprints)
    && equal(legacy.shapePolicy, previous.shapePolicy), 'v1 authority, shape or released lock changed');
  check(equal((inventory.releaseRecords || []).filter(row => row.schemaId === LEGACY_ID),
    (historical.releaseRecords || []).filter(row => row.schemaId === LEGACY_ID)), 'v1 release records changed');
  const entry = one(inventory.entries, ID), observed = one(scan.entries, ID);
  const canonical = { path: 'xtend-material/maraca-preset-v2.js', symbol: 'XTEND_MATERIAL_MARACA_PRESET_V2_SCHEMA',
    definitionType: 'constant', role: 'definition', visibility: 'internal' };
  check(entry.familyId === FAMILY && entry.version === 2 && entry.status === 'active'
    && equal(entry.lifecycle, { status: 'active', rollout: 'planned' })
    && entry.aliasOf === null && entry.replacedBy === null && !entry.replacementDecision
    && entry.releasedFingerprintSetHash === null && entry.shapePolicy.releasedFingerprintSetHash === null
    && (!Object.hasOwn(entry, 'history') || equal(entry.history, []))
    && (!Object.hasOwn(entry, 'releaseHistory') || equal(entry.releaseHistory, []))
    && !(inventory.releaseRecords || []).some(row => row.schemaId === ID)
    && !inventory.entries.some(row => row.aliasOf === ID || row.aliasOf === LEGACY_ID), 'v2 must remain unaliased and unreleased');
  check(equal(entry.canonicalDefinition, canonical) && equal(observed.canonicalDefinition, canonical)
    && equal(entry.shapeFingerprints, observed.shapeFingerprints), 'v2 extraction differs from reviewed projection');
  const authorities = observed.shapeFingerprints.filter(row => row.authoritative);
  const oldAuthorities = previous.shapeFingerprints.filter(row => row.authoritative);
  check(authorities.length === 1 && oldAuthorities.length === 1
    && equal(authorities[0].shape, rename(oldAuthorities[0].shape))
    && equal(authorities[0].sourcePaths, [DECLARATION])
    && authorities[0].completeness === 'complete'
    && equal(authorities[0].evidence, [{ authoritative: true, completeness: 'complete', path: DECLARATION,
      symbol: 'MaterialMaracaPresetV2', type: 'declared-type' }]), 'v2 must be exactly the complete name-migrated declaration');
  const fingerprints = sorted(observed.shapeFingerprints.map(row => row.hash));
  const authority = authorities.map(row => row.hash);
  check(equal(entry.shapePolicy.acceptedFingerprints, fingerprints)
    && equal(entry.shapePolicy.authoritativeFingerprints, authority), 'v2 accepted observations or authority differ');
  const expectedFamily = { familyId: FAMILY, currentVersion: 2, activeSchemaId: ID,
    versions: [legacy, entry].map(row => ({ schemaId: row.schemaId, version: row.version,
      lifecycle: row.lifecycle, releasedFingerprintSetHash: row.releasedFingerprintSetHash })),
    tombstones: historical.schemaFamilies.find(row => row.familyId === FAMILY).tombstones };
  const families = inventory.schemaFamilies.filter(row => row.familyId === FAMILY);
  check(families.length === 1 && equal(families[0], expectedFamily)
    && inventory.entries.filter(row => row.familyId === FAMILY).length === 2, 'exact retained v1/current v2 family required');
  const sourcePaths = sorted([...Object.keys(LEGACY_SOURCES), DECLARATION, ...VALIDATORS,
    ...observed.usages.flatMap(row => row.sourcePaths), ...observed.shapeFingerprints.flatMap(row => row.sourcePaths)]);
  return { format: 1, status: 'reviewed-unreleased-material-preset', schemaId: ID, familyId: FAMILY,
    version: 2, released: false, publicationGuardRetired: false, historicalInventorySha256: HISTORICAL_SHA256,
    retainedSchemaId: LEGACY_ID, retainedReleasedFingerprintSetHash: previous.releasedFingerprintSetHash,
    canonicalDefinition: canonical, observedFingerprints: fingerprints, authoritativeFingerprints: authority,
    releasedFingerprintSetHash: null, sources: sourcePaths.map(path => ({ path, sha256: hash(readCurrent(path)) })) };
}
function validate(document, context) {
  check(equal(document, draft(context)), 'review/source/declaration binding differs');
  return Object.freeze({ schemaId: ID, familyId: FAMILY, retainedSchemaId: LEGACY_ID, released: false,
    publicationGuardRetired: false });
}
module.exports = Object.freeze({ FAMILY, LEGACY_ID, ID, draft, validate });
