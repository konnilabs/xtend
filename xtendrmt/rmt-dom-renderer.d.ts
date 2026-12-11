/** Generic safe DOM renderer; rich-text requires an explicitly injected adapter. */
export * from './rmt-dom-descriptor-renderer.js';
export { createRmtDomDescriptorRenderer as createRmtDomRenderer } from './rmt-dom-descriptor-renderer.js';
declare const api: Readonly<Omit<typeof import('./rmt-dom-descriptor-renderer.js'), 'default'> & { createRmtDomRenderer: typeof import('./rmt-dom-descriptor-renderer.js').createRmtDomDescriptorRenderer }>;
export default api;
