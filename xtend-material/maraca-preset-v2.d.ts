export interface MaterialMaracaPresetV2 {
  schema: 'xtend.material.maraca-preset.v2';
  id: string;
  designKit: '@ccslabs/xtend-material-core';
  cssProvider: 'tailwind';
  cssPreflight: 'disabled';
  cssMode: 'external';
  authoringContract: 'xtm-material-classes-only';
  materialPack: 'enterprise' | 'utility';
  theme: 'light' | 'dark' | 'high-contrast' | 'forced-colors';
  density: 'comfortable' | 'compact' | 'dense';
  nativeFallback: '@ccslabs/xtend-material-core/styles.css';
  runtimeTailwind: false;
}
export declare const XTEND_MATERIAL_MARACA_PRESET_V2_SCHEMA: 'xtend.material.maraca-preset.v2';
export declare function createMaterialMaracaPresetV2(overrides?: Partial<MaterialMaracaPresetV2>): Readonly<MaterialMaracaPresetV2>;
