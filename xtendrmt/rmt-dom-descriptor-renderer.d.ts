import type { RmtRichTextAdapter } from './rmt-rich-text-adapter.js';

export const RMT_DOM_DESCRIPTOR_RENDERER_API_VERSION: '2.7.0';
export const RMT_DOM_SSR_SHELL_REQUEST_SCHEMA: 'xtend.rmt.dom-ssr-shell.v1';
export const RMT_DOM_ADOPTION_REQUEST_SCHEMA: 'xtend.rmt.dom-adoption.v1';
export const RMT_DOM_DESCRIPTOR_RENDERER_DIAGNOSTIC_SCHEMA: 'xtend.epic18.rmt-dom-renderer-diagnostic.v2';
export const RMT_DOM_DESCRIPTOR_RENDERER_SCHEMA: 'xtend.epic18.rmt-dom-descriptor-renderer.v2';
export const RMT_DOM_DESCRIPTOR_RENDERER_LEGACY_SCHEMA: 'xtend.epic18.rmt-dom-descriptor-renderer.v1';
export type RmtRendererSchema = typeof RMT_DOM_DESCRIPTOR_RENDERER_SCHEMA | typeof RMT_DOM_DESCRIPTOR_RENDERER_LEGACY_SCHEMA;
export const RMT_DOM_COMMIT_RESULT_SCHEMA: 'xtend.rmt.dom-commit-result.v1';
export const RMT_DOM_APPLICATION_BINDING_SCHEMA: 'xtend.rmt.dom-application-binding.v1';
export const RMT_DOM_BINDING_SCOPE_SCHEMA: 'xtend.rmt.dom-binding-scope.v1';
export const TRUSTED_DOM_BOUNDARY: 'xtend.rmt.trusted-dom-boundary.explicit';

export interface RmtDomDescriptorSource {
  documentId?: string;
  templateId?: string;
  nodeId?: string;
  pointer?: string;
  line?: number | null;
  column?: number | null;
}

export interface RmtDomDescriptorDiagnostic {
  schema: typeof RMT_DOM_DESCRIPTOR_RENDERER_DIAGNOSTIC_SCHEMA;
  code: string;
  message: string;
  severity: 'info' | 'warning' | 'error';
  source?: RmtDomDescriptorSource;
  sink?: string;
  filePath?: string;
  domain?: RmtDomOwnershipDomain;
  owner?: string;
  reservedOwner?: string;
  phase?: string;
  targetTag?: string;
}

export interface RmtDomDescriptorRendererOptions {
  /** Optional product projector. The historical entry installs the standard adapter. */
  richTextAdapter?: RmtRichTextAdapter;
  /** Legacy contracts are supported through 0.10; removal requires a major release. */
  rendererSchema?: RmtRendererSchema;
  documentTarget?: Document;
  diagnosticsHub?: {
    publish(channel: string, payload: unknown, meta?: Record<string, unknown>): unknown;
  };
  diagnosticChannel?: string;
  componentRegistry?: RmtComponentRegistryLike;
  registry?: RmtComponentRegistryLike;
  trustedDomRenderer?: (descriptor: unknown, context: unknown) => Node | Node[];
  /** @deprecated Use trustedDomRenderer. Removed in 1.0. */
  trustedDom?: (descriptor: unknown, context: unknown) => Node | Node[];
  renderOptions?: RmtDomDescriptorRenderOptions;
}

export interface RmtComponentRegistryLike {
  resolveComponentCapability?(tag: string): unknown;
  validateNativeComponentDescriptor?(descriptor:unknown,context:unknown,values:{attributes:Record<string,unknown>;properties:Record<string,unknown>}):unknown;
  prepareNativeComponent?(element:Element,component:{tag:string},descriptor:unknown,context:unknown):{dispose():unknown};
  updateNativeComponent?(element:Element,descriptor:unknown,context:unknown,values:{attributes:Record<string,unknown>;properties:Record<string,unknown>}):unknown;
  buildComponentDescriptor?(input: Record<string, unknown>, options?: Record<string, unknown>): unknown;
  bindComponentInstance?(element: Element, binding?: Record<string, unknown>, options?: Record<string, unknown>, context?:unknown): unknown;
}

export interface RmtDomDescriptorRenderOptions {
  richTextAdapter?: RmtRichTextAdapter;
  rendererSchema?: RmtRendererSchema;
  model?: Record<string, unknown>;
  selectorValues?: Record<string, unknown>;
  previousContext?: {model: Record<string, unknown>; selectorValues?: Record<string, unknown>; derivedValues?: Record<string, unknown>; item?: unknown};
  components?: Map<string, unknown> | unknown[];
  templates?: Map<string, unknown> | unknown[];
  slots?: Map<string, unknown> | unknown[];
  selectors?: Map<string, unknown> | unknown[];
  componentRegistry?: RmtComponentRegistryLike;
  registry?: RmtComponentRegistryLike;
  componentBindingOptions?: Record<string, unknown>;
  stateBridge?: {
    read?: (key: string) => unknown;
    write?: (key: string, value: unknown) => void;
  };
  refs?: Map<string, Element>;
  source?: RmtDomDescriptorSource;
  dispatchEvent?: (event: unknown) => void;
  trustedDomRenderer?: (descriptor: unknown, context: unknown) => Node | Node[];
  /** @deprecated Use trustedDomRenderer. Removed in 1.0. */
  trustedDom?: (descriptor: unknown, context: unknown) => Node | Node[];
  /** Preserve the focused control's live value during an input-originated async reconcile. */
  preserveActiveInputDraft?: boolean;
  metadata?: unknown;
}

export type RmtTrustedDomPolicyReference =
  | string
  | { ref: string }
  | { id: string }
  | { name: string };

interface RmtTrustedHtmlDescriptorBase {
  type: 'trusted_html';
  trustedBoundary: typeof TRUSTED_DOM_BOUNDARY;
  html?: unknown;
  resource?: string;
  [key: string]: unknown;
}

/**
 * Canonical trusted-HTML descriptor. The referenced policy and
 * trustedDomRenderer boundary are both required before HTML can be materialized.
 */
export type RmtTrustedHtmlDescriptor =
  | (RmtTrustedHtmlDescriptorBase & {
      policyRef: string;
    })
  | (RmtTrustedHtmlDescriptorBase & {
      /** @deprecated Use policyRef. Retained as a 0.6/0.7 compatibility input. */
      policyId: string;
    })
  | (RmtTrustedHtmlDescriptorBase & {
      /** @deprecated Use policyRef. Retained as a 0.6/0.7 compatibility input. */
      trustedPolicy: RmtTrustedDomPolicyReference;
    })
  | (RmtTrustedHtmlDescriptorBase & {
      /** @deprecated Use policyRef. Retained as a 0.6/0.7 compatibility input. */
      policy: RmtTrustedDomPolicyReference;
    });

export type RmtDomSlotContent =
  | string
  | { markup: string; html?: never }
  | { html: string; markup?: never }
  | { descriptor: unknown }
  | { template: string }
  | RmtTrustedHtmlDescriptor;

export type RmtDomOwnershipDomain =
  | 'structure'
  | 'content'
  | 'attributes'
  | 'properties'
  | 'class'
  | 'part'
  | 'styleTokens'
  | 'events'
  | 'visibility'
  | 'validation';

export interface RmtDomOwnershipPolicy {
  /** Omission keeps the 0.6 legacy renderer behavior; supplied policies are validated fail-closed. */
  mode?: 'strict' | 'compatibility';
  strict?: boolean;
  owner?: string;
  writer?: string;
  domains?: Partial<Record<RmtDomOwnershipDomain, string>>;
  owners?: Partial<Record<RmtDomOwnershipDomain, string>>;
  domainOwners?: Partial<Record<RmtDomOwnershipDomain, string>>;
  reservations?: Partial<Record<RmtDomOwnershipDomain, string>>;
  /** Logical writer provenance for domains aggregated into this commit request. */
  claims?: Partial<Record<RmtDomOwnershipDomain, string>>;
  domainClaims?: Partial<Record<RmtDomOwnershipDomain, string>>;
  domainWriters?: Partial<Record<RmtDomOwnershipDomain, string>>;
}

interface RmtDomCommitRequestBase {
  context?: RmtDomDescriptorRenderOptions;
  ownership?: RmtDomOwnershipPolicy;
  metadata?: unknown;
}

export type RmtDomCommitRequest =
  | (RmtDomCommitRequestBase & {
      operation: 'create-node';
      descriptor: unknown;
    })
  | (RmtDomCommitRequestBase & {
      operation: 'replace-children';
      target: ParentNode;
      descriptor: unknown;
    })
  | (RmtDomCommitRequestBase & {
      operation: 'reconcile-children';
      target: ParentNode;
      descriptors: unknown[];
    })
  | (RmtDomCommitRequestBase & {
      operation: 'reconcile-element';
      target: Element;
      descriptor: unknown;
    })
  | (RmtDomCommitRequestBase & {
      operation: 'merge-element';
      target: Element;
      descriptor: unknown;
    });

export interface RmtDomApplicationBindingOptions {
  capture: boolean;
  once: boolean;
  passive: boolean;
}

export interface RmtDomApplicationBindingRecord {
  schema: typeof RMT_DOM_APPLICATION_BINDING_SCHEMA;
  id: string;
  bindingId: string;
  kind: 'application';
  /** Actual listener target. Selectors are resolved before the commit result is returned. */
  target: Element;
  event: string;
  command: string;
  action: string;
  options: Readonly<RmtDomApplicationBindingOptions>;
  governance: Readonly<RmtDomApplicationBindingOptions & {
    preventDefault: boolean;
    stopPropagation: boolean;
    stopImmediatePropagation: boolean;
    retarget: string;
  }>;
  owner: string;
  component: string;
  payload?: unknown;
  payloadContract?: unknown;
  payloadAdapter?: unknown;
  closest?: unknown;
  condition?: unknown;
  guard?: unknown;
  postAction: unknown[];
  commandTarget: unknown;
  lane: unknown;
  scope: string;
}

export interface RmtDomRemovedBindingReference {
  bindingId: string;
  target: Element;
}

export interface RmtDomBindingScope {
  schema: typeof RMT_DOM_BINDING_SCOPE_SCHEMA;
  id: string;
  target: Node | null;
  roots: readonly Node[];
  complete: boolean;
  bindingIds: readonly string[];
  removedBindings: readonly RmtDomRemovedBindingReference[];
}

export interface RmtDomCommitResult {
  schema: typeof RMT_DOM_COMMIT_RESULT_SCHEMA;
  operation: RmtDomCommitRequest['operation'];
  target: Node | null;
  nodes: Node[];
  nodeCount: number;
  changed: boolean;
  structural: boolean;
  bindings: readonly RmtDomApplicationBindingRecord[];
  bindingScope: RmtDomBindingScope;
  /** Inert, Model-derived intent; the Transition owner alone writes visibility. */
  visibilityBindings: readonly Readonly<{id: string; target: Element; previousHidden: boolean; nextHidden: boolean}>[];
  diagnostics: RmtDomDescriptorDiagnostic[];
  metadata: unknown;
}

export interface RmtDomDescriptorTransformExpression {
  op?: 'path' | 'map' | 'filter' | 'reduce' | 'countBy' | 'slice' | 'contains' | 'uppercase' | 'lowercase' | 'replace' | 'concat' | 'interpolate' | 'formatBytes' | 'formatDateShort' | 'formatDuration' | 'fallback' | string;
  operator?: string;
  kind?: string;
  format?: string;
  value?: unknown;
  from?: unknown;
  source?: unknown;
  path?: string;
  expression?: unknown;
  where?: unknown[] | unknown;
  filter?: unknown[] | unknown;
  rules?: unknown[] | unknown;
  values?: unknown[];
  parts?: unknown[];
  separator?: string;
  start?: unknown;
  end?: unknown;
  search?: unknown;
  replacement?: unknown;
  flags?: string;
  fallback?: unknown;
  key?: unknown;
  mode?: string;
}

export interface RmtNoManualHtmlGate {
  schema: 'xtend.epic18.no-manual-html-gate.v1';
  scanText(sourceText: string, options?: { filePath?: string }): RmtDomDescriptorDiagnostic[];
  scanFiles(files: Record<string, string>): RmtDomDescriptorDiagnostic[];
}

export interface NativeSlotPresentationItem {readonly key:string|number;readonly ref:string;readonly keys?:readonly (string|number)[];readonly title?:string;readonly disabled?:boolean;readonly collapsed?:boolean}
export interface NativeSlotPresentation {readonly kind:'tabs'|'masonry';readonly items:readonly NativeSlotPresentationItem[];readonly selectedKey?:string|number|null;readonly order?:readonly (string|number)[];readonly collapsed?:readonly (string|number)[]}
export interface NativePopoverAnchorRequestV1 {schema:'xtend.rmt.native-popover-anchor-request.v1';apiVersion:'1.0.0';ref:string;keys?:readonly(string|number)[];allowMissing?:boolean}
export interface NativePopoverAnchorLeaseV1 {readonly schema:'xtend.rmt.native-popover-anchor-lease.v1';readonly apiVersion:'1.0.0';isCurrent():boolean;measure():ReturnType<NativeTooltipAnchorLease['measure']>;subscribe(handlers:Partial<Record<'click'|'keydown'|'reposition',(event:Readonly<{source:string;key?:string}>)=>void>>):()=>void;release():boolean}
export interface NativeTooltipAnchorLease {isCurrent():boolean;measure():Readonly<{x:number;y:number;left:number;right:number;top:number;bottom:number;width:number;height:number;viewportWidth:number;viewportHeight:number}>;getRect():ReturnType<NativeTooltipAnchorLease['measure']>;describe(text:string):null;subscribe(handlers:Partial<Record<'enter'|'leave'|'mouseenter'|'mouseleave'|'focus'|'blur'|'reposition',(event:{source:string})=>void>>):()=>void;release():boolean}
export interface NativeSlotPresentationLease {linkControl(key:string|number,button:HTMLElement,panel:HTMLElement,slot:HTMLSlotElement):Readonly<{controlId:string;panelId:string;slot:string}>;project(dto:Partial<NativeSlotPresentation>):Readonly<{count:number}>;measure(ref:string,keys?:readonly (string|number)[]):Readonly<{x:number;y:number;width:number;height:number}>;focus(ref:string,keys?:readonly (string|number)[]):null;release():boolean}
export interface RmtDomNativeSsrRequest {
  schema: typeof RMT_DOM_SSR_SHELL_REQUEST_SCHEMA | typeof RMT_DOM_ADOPTION_REQUEST_SCHEMA;
  target: Element;
  /** Already materialized native descriptors; omitted children designate an opaque provider container. */
  descriptors: unknown[];
  context?: RmtDomDescriptorRenderOptions;
  ownership?: RmtDomCommitRequest['ownership'];
  metadata?: unknown;
}

export interface RmtDomDescriptorRenderer {
  createNativeOverlayLease(element:Element,request:{open:boolean;modal:boolean},options:{root:Element;owner:{surfaceId:string};isCurrent():boolean;signal?:AbortSignal}):{release():boolean};
  createNativeOverlayLease(element:Element,request:NativePopoverAnchorRequestV1,options:{root:Element;owner:{surfaceId:string};isCurrent():boolean;signal?:AbortSignal}):NativePopoverAnchorLeaseV1|null;
  focusNativeComponent(element:Element,request:{part?:'root'|'input'|'control'|'editor'|'surface'|'close'|'menu';restore?:boolean;ref?:string;keys?:readonly (string|number)[];operation?:'scroll-past'|'tooltip-anchor';slot?:'default';item?:number;describedBy?:string;allowMissing?:boolean},options:{isCurrent():boolean;signal?:AbortSignal}):null|NativeTooltipAnchorLease;
  createNativeSlotPresentationLease(element:Element,request:NativeSlotPresentation,options:{isCurrent():boolean;signal?:AbortSignal}):NativeSlotPresentationLease;
  schema: typeof RMT_DOM_DESCRIPTOR_RENDERER_SCHEMA;
  trustedDomBoundary: typeof TRUSTED_DOM_BOUNDARY;
  commit(request: RmtDomCommitRequest): RmtDomCommitResult;
  /** Initial server-only shell: metadata validation, no custom-element execution or managed preparation. */
  renderSsrShell(request: RmtDomNativeSsrRequest & {schema: typeof RMT_DOM_SSR_SHELL_REQUEST_SCHEMA}): RmtDomCommitResult;
  /** Authenticate snapshot and restore Model before calling; validates the complete owned native tree before preparation. */
  adoptChildren(request: RmtDomNativeSsrRequest & {schema: typeof RMT_DOM_ADOPTION_REQUEST_SCHEMA}): RmtDomCommitResult;
  /** Pure shared validation; optional for pre-2.3 injected renderer ports. */
  preflight?(request: RmtDomCommitRequest): true;
  dispose(target?: Node, options?: { clearOwnedDom?: boolean }): void;
  render(root: Element, descriptor: unknown, options?: RmtDomDescriptorRenderOptions): {
    schema: 'xtend.epic18.rmt-dom-render-result.v1';
    root: Element;
    nodeCount: number;
    bindings: readonly RmtDomApplicationBindingRecord[];
    bindingScope: RmtDomBindingScope;
    diagnostics: RmtDomDescriptorDiagnostic[];
  };
  renderNode(descriptor: unknown, options?: RmtDomDescriptorRenderOptions): Node | Node[];
  renderKeyed(root: Element, descriptors: unknown[], options?: RmtDomDescriptorRenderOptions): Node[];
  /** @deprecated Use commit({ operation: 'merge-element', ... }). Removed in 1.0. */
  patchElement(element: Element, descriptor: unknown, options?: RmtDomDescriptorRenderOptions): Element;
  resolveClasses(value: unknown, options?: RmtDomDescriptorRenderOptions & { item?: unknown }): string[];
  resolveValue(value: unknown, options?: RmtDomDescriptorRenderOptions & { item?: unknown }): unknown;
  /** Strings are literal unless they use explicit binding/interpolation syntax. */
  resolveAttributeValue(value: unknown, options?: RmtDomDescriptorRenderOptions & { item?: unknown }): unknown;
  createNoManualHtmlGate(options?: unknown): RmtNoManualHtmlGate;
  isUrlAllowed(value: unknown): boolean;
  listDiagnostics(): RmtDomDescriptorDiagnostic[];
}

export interface LegacyRmtDomDescriptorRenderer extends Omit<RmtDomDescriptorRenderer, 'schema'> {
  schema: typeof RMT_DOM_DESCRIPTOR_RENDERER_LEGACY_SCHEMA;
}

export function createNoManualHtmlGate(options?: unknown): RmtNoManualHtmlGate;
export function createRmtDomDescriptorRenderer(options: RmtDomDescriptorRendererOptions & {rendererSchema: typeof RMT_DOM_DESCRIPTOR_RENDERER_LEGACY_SCHEMA}): LegacyRmtDomDescriptorRenderer;
export function createRmtDomDescriptorRenderer(options?: RmtDomDescriptorRendererOptions & {rendererSchema?: typeof RMT_DOM_DESCRIPTOR_RENDERER_SCHEMA}): RmtDomDescriptorRenderer;
export function createRmtDomDescriptorRenderer(options: RmtDomDescriptorRendererOptions): RmtDomDescriptorRenderer | LegacyRmtDomDescriptorRenderer;
