/** Narrow renderer-owned capability: no HTML, DOM nodes or template children. */
export interface RmtTextCarrierPort {
  createTextCarrier(text: unknown, attributes?: Readonly<Record<string, string | number | boolean>>): unknown;
}
export interface RmtRichTextAdapter {
  projectSegment(segment: unknown, ports: RmtTextCarrierPort): unknown;
}
/** Optional XTend RichText projection; validation and commit remain with the renderer. */
export function createRmtRichTextAdapter(): RmtRichTextAdapter;
declare const api: Readonly<{ createRmtRichTextAdapter: typeof createRmtRichTextAdapter }>;
export default api;
