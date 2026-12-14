'use strict';

const XTEND_MATERIAL_MARACA_PRESET_V2_SCHEMA = 'xtend.material.maraca-preset.v2';

function createMaterialMaracaPresetV2(overrides = {}) {
  return Object.freeze({
    schema: XTEND_MATERIAL_MARACA_PRESET_V2_SCHEMA,
    id: 'material.enterprise-shell',
    designKit: '@ccslabs/xtend-material-core',
    cssProvider: 'tailwind',
    cssPreflight: 'disabled',
    cssMode: 'external',
    authoringContract: 'xtm-material-classes-only',
    materialPack: 'enterprise',
    theme: 'light',
    density: 'comfortable',
    nativeFallback: '@ccslabs/xtend-material-core/styles.css',
    runtimeTailwind: false,
    ...overrides
  });
}

module.exports = { XTEND_MATERIAL_MARACA_PRESET_V2_SCHEMA, createMaterialMaracaPresetV2 };
