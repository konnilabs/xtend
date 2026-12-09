// Compatibility composition: the generic renderer has no product-projector dependency.
import __XTEND_RMT_DOM_RENDERER_API__ from './rmt-dom-renderer.js';
import { createRmtRichTextAdapter } from './rmt-rich-text-adapter.js';

const __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__ = (() => {
  const defaultRichTextAdapter = createRmtRichTextAdapter();
  function createRmtDomDescriptorRenderer(deps = {}) {
    return __XTEND_RMT_DOM_RENDERER_API__.createRmtDomDescriptorRenderer({
      ...deps,
      richTextAdapter: deps.richTextAdapter || (deps.renderOptions && deps.renderOptions.richTextAdapter) || defaultRichTextAdapter
    });
  }
  return Object.freeze({ ...__XTEND_RMT_DOM_RENDERER_API__, createRmtDomDescriptorRenderer });
})();

// The historical entry keeps its browser mirror; the generic entry is side-effect free.
if (typeof globalThis !== 'undefined') globalThis.XTendRmtDomDescriptorRenderer = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__;

export const RMT_DOM_DESCRIPTOR_RENDERER_API_VERSION = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.RMT_DOM_DESCRIPTOR_RENDERER_API_VERSION;
export const RMT_DOM_SSR_SHELL_REQUEST_SCHEMA = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.RMT_DOM_SSR_SHELL_REQUEST_SCHEMA;
export const RMT_DOM_ADOPTION_REQUEST_SCHEMA = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.RMT_DOM_ADOPTION_REQUEST_SCHEMA;
export const RMT_DOM_DESCRIPTOR_RENDERER_DIAGNOSTIC_SCHEMA = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.RMT_DOM_DESCRIPTOR_RENDERER_DIAGNOSTIC_SCHEMA;
export const RMT_DOM_DESCRIPTOR_RENDERER_SCHEMA = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.RMT_DOM_DESCRIPTOR_RENDERER_SCHEMA;
export const RMT_DOM_DESCRIPTOR_RENDERER_LEGACY_SCHEMA = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.RMT_DOM_DESCRIPTOR_RENDERER_LEGACY_SCHEMA;
export const RMT_DOM_COMMIT_RESULT_SCHEMA = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.RMT_DOM_COMMIT_RESULT_SCHEMA;
export const RMT_DOM_APPLICATION_BINDING_SCHEMA = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.RMT_DOM_APPLICATION_BINDING_SCHEMA;
export const RMT_DOM_BINDING_SCOPE_SCHEMA = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.RMT_DOM_BINDING_SCOPE_SCHEMA;
export const TRUSTED_DOM_BOUNDARY = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.TRUSTED_DOM_BOUNDARY;
export const createNoManualHtmlGate = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.createNoManualHtmlGate;
export const createRmtDomDescriptorRenderer = __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__.createRmtDomDescriptorRenderer;

export default __XTEND_RMT_DOM_DESCRIPTOR_RENDERER_API__;
