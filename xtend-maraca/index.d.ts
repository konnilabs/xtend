import type { CssBuildEvidence, CssBuildRequest, CssProviderContract, CssProviderImplementation } from './css-provider';
import type { MaracaServiceBuildPlan, MaracaServiceBuildReport, MaracaServicesConfig } from './service-build-provider';
import type { XTensionStateBindingArtifact } from '@ccslabs/xtend/xtensions/state-binding';

export const MARACA_PACKAGE_SCHEMA: 'xtend.maraca.package-metadata.v1';
/** Productive RMTX v3 source scopes are re-derived before validating host bindings. */
export const MARACA_RMTX_HOST_SCOPE_API_VERSION: '1.0.0';
export const MARACA_BUILD_PLAN_SCHEMA: 'xtend.maraca.build-plan.v4';
export const MARACA_XTENSION_BUILD_PLAN_SCHEMA: 'xtend.maraca.build-plan.v5';
export const LEGACY_MARACA_BUILD_PLAN_SCHEMA: 'xtend.maraca.build-plan.v1';
export const MARACA_BUNDLE_REPORT_SCHEMA: 'xtend.maraca.bundle-report.v1';
export const MARACA_SIZE_BUDGET_REPORT_SCHEMA: 'xtend.maraca.size-budget-report.v1';
export const MARACA_XTENSION_SIZE_BUDGET_REPORT_SCHEMA: 'xtend.maraca.size-budget-report.v2';
export const MARACA_PERFORMANCE_REPORT_SCHEMA: 'xtend.maraca.performance-report.v1';
export const MARACA_ORCHESTRATION_PLAN_SCHEMA: 'xtend.maraca.orchestration-plan.v1';
export const MARACA_KERNEL_PLAN_SCHEMA: 'xtend.maraca.kernel-plan.v1';
export const MARACA_HYDRATION_PLAN_SCHEMA: 'xtend.maraca.hydration-plan.v1';
export const MARACA_WARM_REENTRY_REPORT_SCHEMA: 'xtend.maraca.warm-reentry-report.v1';
export const MARACA_PREWARM_WORKER_RUNTIME_SCHEMA: 'xtend.maraca.prewarm-worker-runtime.v1';
export const MARACA_SUPER_PREWARM_WORKER_EXPERIMENT_SCHEMA: 'xtend.maraca.super-prewarm-worker-experiment.v1';
export const MARACA_UI_COPROCESSOR_PLAN_SCHEMA: 'xtend.maraca.ui-coprocessor-plan.v1';
export const MARACA_WEB_APP_MANIFEST_PLAN_SCHEMA: 'xtend.maraca.web-app-manifest-plan.v1';
export const MARACA_WEB_APP_MANIFEST_REPORT_SCHEMA: 'xtend.maraca.web-app-manifest-report.v1';
export const MARACA_PWA_SERVICE_WORKER_PLAN_SCHEMA: 'xtend.maraca.pwa-service-worker-plan.v1';
export const MARACA_PWA_SERVICE_WORKER_REPORT_SCHEMA: 'xtend.maraca.pwa-service-worker-report.v1';
export const MARACA_VALIDATION_PLAN_SCHEMA: 'xtend.maraca.validation-plan.v1';
export const MARACA_TRANSITION_PLAN_SCHEMA: 'xtend.maraca.transition-plan.v1';
export const MARACA_TEMPLATE_ARTIFACTS_REPORT_SCHEMA: 'xtend.maraca.template-artifacts-report.v1';
export const MARACA_PRODUCTION_BUNDLE_CLOSURE_SCHEMA: 'xtend.maraca.production-bundle-closure.v1';
export const MARACA_BUILD_CONFIG_SCHEMA: 'xtend.maraca.build-config.v4';
export const MARACA_XTENSION_BUILD_CONFIG_SCHEMA: 'xtend.maraca.build-config.v5';
export const LEGACY_MARACA_BUILD_CONFIG_SCHEMA: 'xtend.maraca.build-config.v1';
export const MARACA_TUNE_REPORT_SCHEMA: 'xtend.maraca.tune-report.v1';
export const MARACA_APP_SERVICE_MANIFEST_SCHEMA: 'xtend.maraca.app-services-manifest.v1';
export const MARACA_SERVICE_BUILD_PLAN_SCHEMA: 'xtend.maraca.service-build-plan.v1';
export const MARACA_SERVICE_BUILD_REPORT_SCHEMA: 'xtend.maraca.service-build-report.v1';
export const MARACA_COMPONENT_COMMAND_SCHEMA: 'xtend.rmt.component-command.v1';
export const MARACA_COMPONENT_COMMAND_RESULT_SCHEMA: 'xtend.maraca.component-command-result.v1';

export type MaracaComponentCommandName = 'focus' | 'reset' | 'snapshot';
export interface MaracaComponentCommand {
  schema: typeof MARACA_COMPONENT_COMMAND_SCHEMA;
  command: MaracaComponentCommandName;
  target: {
    kind: 'surface';
    id: string;
    ref: string;
    component: 'x-textarea';
  };
}
export interface MaracaComponentCommandResult<T = unknown> {
  schema: typeof MARACA_COMPONENT_COMMAND_RESULT_SCHEMA;
  command: MaracaComponentCommandName;
  surfaceId: string;
  component: 'x-textarea';
  result: T | null;
}

export type MaracaProfile = 'debug' | 'production' | 'max';
export type MaracaLazyMode = 'route' | 'component' | 'none';
export type MaracaCssMode = 'inline' | 'external';
export type MaracaCssPreflightMode = 'disabled' | 'scoped' | 'enabled';
export type MaracaCssProviderFallback = 'none' | 'native';
export type MaracaOrchestrationMode = 'auto' | 'strict' | 'off';
export type MaracaKernelMode = 'auto' | 'strict' | 'off';
export type MaracaKernelBootMode = 'direct' | 'productSurface';
export type MaracaHydrationMode = 'auto' | 'strict' | 'off' | 'warm' | 'prewarm';
export type MaracaValidationMode = 'auto' | 'strict' | 'off';
export type MaracaTransitionMode = 'auto' | 'strict' | 'off';

export interface MaracaBuildInput {
  xtensionBindings?: XTensionStateBindingArtifact;
  source?: string;
  sourceText?: string;
  sourceContent?: string;
  virtualSourcePath?: string;
  filePath?: string;
  sourcePath?: string;
  config?: string;
  configPath?: string;
  'build-config'?: string;
  out?: string;
  outDir?: string;
  profile?: MaracaProfile;
  lazy?: MaracaLazyMode;
  css?: MaracaCssMode;
  cssProvider?: string;
  'css-provider'?: string;
  cssInput?: string;
  'css-input'?: string;
  cssSources?: string | string[];
  'css-sources'?: string | string[];
  cssPreflight?: MaracaCssPreflightMode;
  'css-preflight'?: MaracaCssPreflightMode;
  cssBudget?: number | string;
  'css-budget'?: number | string;
  cssProviderFallback?: MaracaCssProviderFallback;
  'css-provider-fallback'?: MaracaCssProviderFallback;
  cssProviderImplementation?: CssProviderImplementation;
  vendor?: boolean | string;
  components?: 'document' | 'all';
  componentMode?: 'document' | 'all';
  'component-mode'?: 'document' | 'all';
  stack?: 'plan' | 'runtime' | 'full' | 'none';
  stackMode?: 'plan' | 'runtime' | 'full' | 'none';
  'stack-mode'?: 'plan' | 'runtime' | 'full' | 'none';
  orchestration?: MaracaOrchestrationMode;
  orchestrationMode?: MaracaOrchestrationMode;
  'orchestration-mode'?: MaracaOrchestrationMode;
  kernel?: MaracaKernelMode;
  kernelMode?: MaracaKernelMode;
  'kernel-mode'?: MaracaKernelMode;
  kernelBootMode?: MaracaKernelBootMode;
  kernelBoot?: MaracaKernelBootMode;
  'kernel-boot-mode'?: MaracaKernelBootMode;
  'kernel-boot'?: MaracaKernelBootMode;
  hydration?: MaracaHydrationMode;
  hydrationMode?: MaracaHydrationMode;
  'hydration-mode'?: MaracaHydrationMode;
  validation?: MaracaValidationMode;
  validationMode?: MaracaValidationMode;
  'validation-mode'?: MaracaValidationMode;
  'form-validation'?: MaracaValidationMode;
  transitions?: MaracaTransitionMode;
  transitionMode?: MaracaTransitionMode;
  'transition-mode'?: MaracaTransitionMode;
  'surface-transitions'?: MaracaTransitionMode;
  json?: boolean;
  allowDynamicComponents?: boolean;
  'allow-dynamic-components'?: boolean | string;
  enablePrewarmWorker?: boolean | string;
  'enable-prewarm-worker'?: boolean | string;
  prewarmWorker?: boolean | string;
  enableUiCoprocessor?: boolean | string;
  'enable-ui-coprocessor'?: boolean | string;
  uiCoprocessor?: boolean | string | MaracaUiCoprocessorConfig;
  webAppManifest?: boolean | string | MaracaWebAppManifestConfig;
  'web-app-manifest'?: boolean | string | MaracaWebAppManifestConfig;
  enableWebAppManifest?: boolean | string;
  'enable-web-app-manifest'?: boolean | string;
  manifest?: boolean | string | MaracaWebAppManifestConfig | Record<string, unknown>;
  pwa?: boolean | string | MaracaPwaConfig;
  enablePwa?: boolean | string;
  'enable-pwa'?: boolean | string;
  enableServiceWorker?: boolean | string;
  'enable-service-worker'?: boolean | string;
  policyParityReports?: Array<Record<string, unknown>>;
  policyParityContracts?: Array<Record<string, unknown>>;
  policyParityRuntimeHooks?: string[];
  policyParityRequiredFactories?: string[];
  services?: false | true | MaracaServicesConfig;
  servicesEntry?: string;
  'services-entry'?: string;
  serverServicesEntry?: string;
  'server-services-entry'?: string;
  phpServicesEntry?: string;
  'php-services-entry'?: string;
  serviceTargets?: string | string[];
  'service-targets'?: string | string[];
  write?: boolean | string;
  check?: boolean | string;
  _?: string[];
}

export interface MaracaRunOptions {
  /** Skip bundler discovery for callers that consume only a plan. Defaults to true. */
  inspectToolchain?: boolean;
  /** Validated static artifacts from prepareRmtJitKernelCache; scoped to this synchronous plan. */
  kernelSourceArtifacts?: { key: string; artifacts: Record<string, { ok: boolean; content: string; [key: string]: unknown }> };
  rootDir?: string;
  /** Explicit frontend port. RMTX callers may inject compileRmtxSource; file extensions alone do not select a compiler. */
  compileSource?:(input:{text:string;filePath?:string},options?:Record<string,unknown>)=>ReturnType<typeof import('@ccslabs/xtend/rmt-language/vnext-compiler').compileRmtVNextSource>;
}

/** A06.5 project metadata wraps the existing runtime plan; no new runtime profile is implied. */
export declare const MARACA_PROJECT_API_VERSION:'1.0.0';
export declare const MARACA_PROJECT_CONFIG_SCHEMA:'xtend.maraca.project-config.v1';
export declare const MARACA_PROJECT_BUILD_PLAN_SCHEMA:'xtend.maraca.project-build-plan.v1';
export declare const MARACA_PROJECT_BUILD_RESULT_SCHEMA:'xtend.maraca.project-build-result.v1';
export interface MaracaProjectBuildInput extends MaracaBuildInput {
  project?:true;
  sourceSyntax?:'rmt-vnext'|'rmtx';
  rmtxSyntaxVersion?:'8.0.0';
  rmtxProvidersFile?:string;
}
export interface MaracaProjectRunOptions extends Omit<MaracaRunOptions,'compileSource'> {
  /** Only a genuine session.compileProjectSource for the same root is accepted. The caller owns that session. */
  compileSource?:import('@ccslabs/xtend/rmt-language/compilation-session').RmtCompilationSession['compileProjectSource'];
}
export interface MaracaProjectBuildPlan {
  schema:typeof MARACA_PROJECT_BUILD_PLAN_SCHEMA;
  apiVersion:'1.0.0';ok:boolean;status:string;
  project:ReturnType<typeof import('@ccslabs/xtend/rmt-language/rmt-project').compileRmtProjectSource>['project']|null;
  plan:MaracaBuildPlan|ManagedRmtxBuildPlan12|null;
  diagnostics:ReadonlyArray<MaracaDiagnostic>;
}
export interface MaracaProjectBuildResult {
  schema:typeof MARACA_PROJECT_BUILD_RESULT_SCHEMA;
  apiVersion:'1.0.0';ok:boolean;status:string;
  project:MaracaProjectBuildPlan['project'];
  build:(Omit<ReturnType<typeof buildMaracaBundle>,'plan'>&{plan:MaracaBuildPlan|ManagedRmtxBuildPlan12})|null;
  diagnostics:ReadonlyArray<MaracaDiagnostic>;
}
export function createMaracaProjectBuildPlan(input?:MaracaProjectBuildInput,options?:MaracaProjectRunOptions):MaracaProjectBuildPlan;
export function buildMaracaProjectBundle(input?:MaracaProjectBuildInput,options?:MaracaProjectRunOptions):MaracaProjectBuildResult;
export function buildMaracaProjectBundleAsync(input?:MaracaProjectBuildInput,options?:MaracaProjectRunOptions):Promise<MaracaProjectBuildResult>;
/** Explicit synchronous Node-SSR handoff builder; retained raw compiler/plans remain unchanged. */
export const MARACA_RMTX_SSR_BUILD_API_VERSION:'1.0.0';
export interface MaracaRmtxSSRBuildRequest {
  readonly schema:'xtend.maraca.rmtx-ssr-build-options.v1';
  readonly input:Omit<MaracaProjectBuildInput,'rmtxSyntaxVersion'> & {readonly rmtxSyntaxVersion?:'1.0.0'|'2.0.0'|'3.0.0'|'4.0.0'|'5.0.0'|'6.0.0'|'7.0.0'|'8.0.0'};
}
export interface MaracaRmtxSSRBuildResult extends Omit<MaracaProjectBuildResult,'schema'|'apiVersion'|'build'> {
  readonly schema:'xtend.maraca.rmtx-ssr-build-result.v1';readonly apiVersion:'1.0.0';
  readonly build:(Omit<NonNullable<MaracaProjectBuildResult['build']>,'plan'> & {readonly plan:MaracaComponentBuildPlan|MaracaScopedComponentBuildPlan|MaracaRmtxBuildPlan|NativeRmtxBuildPlan9|LifecycleRmtxBuildPlan10|OrchestratedRmtxBuildPlan11|ManagedRmtxBuildPlan12})|null;
  readonly sourceIdentity:import('./xtension-rmtx-ssr-contract.mjs', {with: {'resolution-mode': 'import'}}).RmtxSSRSourceIdentity|null;
}
export function buildMaracaRmtxSSRBundleAsync(request:MaracaRmtxSSRBuildRequest,options?:MaracaProjectRunOptions):Promise<MaracaRmtxSSRBuildResult>;


export interface MaracaDiagnostic {
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  tag?: string;
  surface?: string;
  event?: string;
  resource?: string;
  target?: string;
  [key: string]: unknown;
}

export interface MaracaKernelFeatureAdoptionReport {
  schema: 'xtend.rmt-kernel-feature-adoption-report.v1';
  contract: 'xtend.rmt-kernel-feature-adoption.v1';
  ok: boolean;
  status: string;
  capabilityKeys: string[];
  capabilityCount: number;
  supportedCount: number;
  activeCount: number;
  degradedCount: number;
  blockedCount: number;
  capabilities: Array<{
    key: string;
    supported: boolean;
    active: boolean;
    status: string;
    runtimeRequired: boolean;
    prodDefault: string;
    diagnosticsRequired: boolean;
    strictFallbackAllowed: boolean;
    requiredFactories: string[];
    missingFactories: string[];
    diagnostics: MaracaDiagnostic[];
    [key: string]: unknown;
  }>;
  diagnostics: MaracaDiagnostic[];
}

export interface MaracaKernelProductSurfaceReport {
  schema: 'xtend.maraca.kernel-product-surface-bootstrap.v1';
  bootMode: MaracaKernelBootMode;
  supported: boolean;
  status: string;
  entryPoints: Array<{ kind: string; name: string; [key: string]: unknown }>;
  entryPointCount: number;
  entryPointNames: string[];
  optionalCompat: Record<string, unknown>;
  runtimeFactories: Record<string, boolean>;
  diagnostics: MaracaDiagnostic[];
}

export interface MaracaPrewarmWorkerRuntimeReport {
  schema: typeof MARACA_PREWARM_WORKER_RUNTIME_SCHEMA;
  enabled: boolean;
  enabledBy?: 'none' | 'prewarmWorker' | 'uiCoprocessor' | string;
  supported: boolean;
  optional: boolean;
  status: string;
  runtimeExpectedStatus: string;
  workerName: string;
  workerType: string;
  topologySchema: 'xtend.rmt.prewarm-worker-topology.v1';
  requiredHostApis: string[];
  topologyFields: string[];
  ownership: Record<string, boolean>;
  fallbackPolicy: Record<string, unknown>;
  coprocessor?: MaracaUiCoprocessorSnapshot;
  diagnostics: MaracaDiagnostic[];
  summary: Record<string, unknown>;
}

export interface MaracaUiCoprocessorConfig {
  enabled?: boolean;
  mode?: 'opportunistic' | 'alwaysOn' | string;
  maxQueueDepth?: number;
  stalePolicy?: 'discard' | string;
  lifecycle?: 'runtime' | 'app' | string;
}

export interface MaracaUiCoprocessorSnapshot extends MaracaUiCoprocessorConfig {
  enabled: boolean;
  mode: 'opportunistic' | 'alwaysOn' | string;
  maxQueueDepth: number;
  stalePolicy: 'discard' | string;
  lifecycle: 'runtime' | 'app' | string;
  queueDepthMax?: number;
  status?: string;
  pendingJobs?: number;
  submittedJobs?: number;
  transferBytes?: number;
  staleResponses?: number;
  supersededResponses?: number;
  stateOwnership?: 'main-thread' | string;
  trustedDomCommit?: 'main-thread' | string;
  clientDetermined?: boolean;
  ssrRoundtripCount?: number;
}

export interface MaracaUiCoprocessorPlan {
  schema: typeof MARACA_UI_COPROCESSOR_PLAN_SCHEMA;
  enabled: boolean;
  supported: boolean;
  optional: boolean;
  status: string;
  runtimeExpectedStatus: string;
  mode: 'opportunistic' | 'alwaysOn' | string;
  lifecycle: 'runtime' | 'app' | string;
  maxQueueDepth: number;
  stalePolicy: 'discard' | string;
  evidenceMode: 'non-blocking' | string;
  eligibility: {
    recordCount: number;
    eligibleRecordCount: number;
    activeRecordCount: number;
    activeRecordIds: string[];
  };
  ownership: Record<string, unknown>;
  lanes: Record<string, string>;
  pwaAttachment: Record<string, unknown>;
  state: Record<string, unknown>;
  ssr: Record<string, unknown>;
  diagnostics: MaracaDiagnostic[];
  summary: Record<string, unknown>;
}

export interface MaracaWebAppManifestConfig {
  enabled?: boolean;
  fileName?: string;
  reportFileName?: string;
  iconDirectory?: string;
  name?: string;
  shortName?: string;
  short_name?: string;
  startUrl?: string;
  start_url?: string;
  scope?: string;
  display?: string;
  backgroundColor?: string;
  background_color?: string;
  themeColor?: string;
  theme_color?: string;
  description?: string;
  icons?: Array<Record<string, unknown>>;
  manifest?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface MaracaWebAppManifestPlan {
  schema: typeof MARACA_WEB_APP_MANIFEST_PLAN_SCHEMA;
  enabled: boolean;
  supported: boolean;
  optional: boolean;
  status: string;
  runtimeExpectedStatus: string;
  manifestRef: string;
  iconDirectory: string;
  brandingMode: string;
  manifest: Record<string, unknown>;
  assets: Array<Record<string, unknown>>;
  manifestIcons: Array<Record<string, unknown>>;
  htmlLinkHints: Array<Record<string, unknown>>;
  replacementPaths: string[];
  files: Record<string, string | null>;
  outputs: Record<string, string | null>;
  diagnostics: MaracaDiagnostic[];
  summary: Record<string, unknown>;
}

/** Portable browser data; the Node build-plan/report v1 retains its filesystem targets. */
export interface MaracaWebAppManifestRuntime1 extends Readonly<Omit<MaracaWebAppManifestPlan, 'schema'|'files'|'outputs'|'diagnostics'|'assets'>> {
  readonly schema:'xtend.maraca.web-app-manifest-runtime.v1'; readonly apiVersion:'1.0.0';
  readonly assets:ReadonlyArray<Readonly<{role?:string;output?:string;sizes?:string;type?:string;purpose?:string;manifestIcon?:boolean;fileName?:string;replacementPath?:string;htmlLink?:Readonly<Record<string,string>>}>>;
}
export interface MaracaPwaServiceWorkerRuntime1 extends Readonly<Omit<MaracaPwaServiceWorkerPlan, 'schema'|'files'|'outputs'|'diagnostics'|'webAppManifest'|'serviceWorker'>> {
  readonly schema:'xtend.maraca.pwa-service-worker-runtime.v1'; readonly apiVersion:'1.0.0';
  readonly webAppManifest?:MaracaWebAppManifestRuntime1;
  readonly serviceWorker:Readonly<{enabled:boolean;fileName:string;ref:string;registrationUrl:string;scope:string;type:string;businessLogicHook:string;businessLogicImport:string}>;
}

export interface MaracaWebAppManifestReport {
  schema: typeof MARACA_WEB_APP_MANIFEST_REPORT_SCHEMA;
  ok: boolean;
  status: string;
  enabled: boolean;
  generated: boolean;
  manifestRef: string;
  iconDirectory: string;
  brandingMode: string;
  manifest: Record<string, unknown>;
  manifestIcons: Array<Record<string, unknown>>;
  htmlLinkHints: Array<Record<string, unknown>>;
  assets: Array<Record<string, unknown>>;
  copiedAssets: Array<Record<string, unknown>>;
  replacementPaths: string[];
  files: Record<string, string | null>;
  diagnostics: MaracaDiagnostic[];
  summary: Record<string, unknown>;
}

export interface MaracaPwaConfig {
  enabled?: boolean;
  strategy?: 'app-shell' | string;
  cacheMode?: 'generated-app-shell' | string;
  updateMode?: 'prompt' | 'auto' | 'manual' | string;
  businessLogicImport?: string;
  serviceWorkerFileName?: string;
  manifestFileName?: string;
  offlineFallback?: boolean;
  offlineFallbackFileName?: string;
  scope?: string;
  startUrl?: string;
  name?: string;
  shortName?: string;
  manifest?: Record<string, unknown> | MaracaWebAppManifestConfig;
  serviceWorker?: {
    enabled?: boolean;
    fileName?: string;
    registrationUrl?: string;
    scope?: string;
    type?: 'classic' | 'module' | string;
    businessLogicImport?: string;
    offlineFallback?: boolean;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface MaracaPwaServiceWorkerPlan {
  schema: typeof MARACA_PWA_SERVICE_WORKER_PLAN_SCHEMA;
  enabled: boolean;
  supported: boolean;
  optional: boolean;
  status: string;
  runtimeExpectedStatus: string;
  strategy: string;
  cacheMode: string;
  updateMode: string;
  businessLogicHook: 'import-script' | string;
  businessLogicImport: string;
  cacheVersion: string;
  manifestRef: string;
  serviceWorkerRef: string;
  offlineEligible: boolean;
  manifest: Record<string, unknown>;
  webAppManifest?: MaracaWebAppManifestPlan;
  serviceWorker: Record<string, unknown>;
  files: Record<string, string | null>;
  outputs: Record<string, string | null>;
  precache: Record<string, unknown>;
  runtimeCaching: Record<string, unknown>;
  boundaries: Record<string, unknown>;
  diagnostics: MaracaDiagnostic[];
  summary: Record<string, unknown>;
}

export interface MaracaPwaServiceWorkerReport {
  schema: typeof MARACA_PWA_SERVICE_WORKER_REPORT_SCHEMA;
  ok: boolean;
  status: string;
  enabled: boolean;
  generated: boolean;
  strategy: string;
  cacheMode: string;
  updateMode: string;
  cacheVersion: string;
  manifestRef: string;
  serviceWorkerRef: string;
  serviceWorkerControlled: boolean;
  offlineEligible: boolean;
  businessLogicHook: string;
  businessLogicImport: string;
  files: Record<string, string | null>;
  webAppManifest?: MaracaWebAppManifestPlan | MaracaWebAppManifestReport | null;
  precacheUrls: string[];
  precacheCount: number;
  bundleFileCount: number;
  runtimeCaching: Record<string, unknown>;
  boundaries: Record<string, unknown>;
  diagnostics: MaracaDiagnostic[];
  summary: Record<string, unknown>;
}

export interface MaracaPanicRecoveryReport {
  schema: 'xtend.maraca.kernel-panic-recovery-report.v1';
  supported: boolean;
  enabled: boolean;
  status: string;
  lane: 'diagnostics' | string;
  runtimeExpectedStatus: string;
  devApis: string[];
  strictDiagnostics: {
    trustVerdict: boolean;
    panicEvent: boolean;
    recoveryOutcome: boolean;
    quarantineScope: boolean;
    safeSnapshot: boolean;
    [key: string]: unknown;
  };
  counters: {
    trustVerdictCount: number;
    blockedTrustVerdictCount: number;
    panicEventCount: number;
    recoveryOutcomeCount: number;
    safeSnapshotCount: number;
    quarantineScopeCount: number;
    [key: string]: unknown;
  };
  diagnostics: MaracaDiagnostic[];
}

export interface MaracaTrustedDomReport {
  schema: 'xtend.maraca.kernel-trusted-dom-report.v1';
  supported: boolean;
  status: string;
  trustBoundary: string;
  sanitizerSchema: string;
  sinkAdapterSchema: string;
  verdictSchema: string;
  panicCandidateSupported: boolean;
  strictDiagnostics: {
    trustVerdict: boolean;
    unsafeHtmlBlocked: boolean;
    panicCandidate: boolean;
    [key: string]: unknown;
  };
  diagnostics: MaracaDiagnostic[];
}

export interface MaracaKernelSecurityReport {
  schema: 'xtend.maraca.kernel-security-report.v1';
  supported: boolean;
  status: string;
  panicRecovery: MaracaPanicRecoveryReport | null;
  trustedDom: MaracaTrustedDomReport | null;
  policyParity: MaracaPolicyParityReport | null;
  diagnostics: MaracaDiagnostic[];
}

export interface MaracaPolicyParityReport {
  schema: 'xtend.rmt.kernel-policy-parity-report.v1';
  paritySchema: 'xtend.rmt.kernel-policy-parity.v1' | string;
  driftSchema?: 'xtend.rmt.kernel-policy-parity-drift.v1' | string;
  status: string;
  ok: boolean;
  compileTimeBlockCount: number;
  appliedPolicyCount: number;
  driftCount: number;
  sourcePolicySchemas: string[];
  runtimeScopes: string[];
  runtimeCapabilities: {
    hooks: string[];
    missingDefaultHooks?: string[];
    [key: string]: unknown;
  };
  compileTimeBlocks: Array<Record<string, unknown>>;
  appliedPolicies: Array<Record<string, unknown>>;
  drift: Array<Record<string, unknown>>;
  requiredFactories: string[];
  missingFactories: string[];
  unsafeTrustSinkCount: number;
  bundleCapabilities: {
    runtimeModules: string[];
    runtimeTrustSinks: Record<string, unknown>;
    surfaceLifecycle: Record<string, unknown>;
    panicRecovery: MaracaPanicRecoveryReport | null;
    trustedDom: MaracaTrustedDomReport | null;
    [key: string]: unknown;
  };
  releaseConstraint: {
    schema: 'xtend.maraca.policy-parity-release-constraint.v1';
    strict: boolean;
    enforced: boolean;
    blocked: boolean;
    reason: string;
    [key: string]: unknown;
  };
  diagnostics: MaracaDiagnostic[];
}

export interface MaracaWorkerPrerenderReport {
  schema: 'xtend.rmt.app-hydration-capability.v1' | string;
  id: 'workerPrerender' | string;
  mode: 'worker_prerender_hydrate' | string;
  supported: boolean;
  degraded: boolean;
  status: 'available' | 'supported' | 'degraded' | string;
  requested: boolean;
  recordCount: number;
  runtimeHooks?: string[];
  fabric?: Record<string, unknown>;
  validation?: Record<string, unknown>;
}

export interface MaracaServerPrerenderReport {
  schema: 'xtend.maraca.server-prerender-interop.v1' | string;
  id: 'serverPrerender' | string;
  mode: 'server_prerender_hydrate' | string;
  supported: boolean;
  degraded: boolean;
  status: 'available' | 'supported' | 'degraded' | string;
  requested: boolean;
  recordCount: number;
  hydrateResponseCompatible: boolean;
  adapterKinds: Array<{
    kind: 'kernel-server-runtime' | 'node-ssr' | 'php-ssr' | string;
    adapterSchema: string;
    supportStatus: string;
    hydrateResponseCompatible: boolean;
    [key: string]: unknown;
  }>;
  evidence?: Record<string, unknown>;
  diagnostics?: MaracaDiagnostic[];
}

export interface MaracaTemplateArtifactsReport {
  schema: typeof MARACA_TEMPLATE_ARTIFACTS_REPORT_SCHEMA;
  ok: boolean;
  status: string;
  supported: boolean;
  trusted: boolean;
  factory: {
    name: string;
    supported: boolean;
    source: string;
  };
  documentIds: string[];
  templateIds: string[];
  documentCount?: number;
  templateCount?: number;
  sourceFingerprint: string;
  artifactBundleFingerprint: string;
  bundleFingerprint?: string | null;
  runtimeProfileHints: string[];
  documents?: Array<Record<string, unknown>>;
  artifactBundle?: Record<string, unknown> | null;
  registration: {
    eligible: boolean;
    enabled: boolean;
    status: string;
    reason?: string;
  };
  sourceToSea: {
    compilerDocumentId?: string | null;
    artifactDocumentIds: string[];
    documentIdsMatchCompiler: boolean;
    compilerTemplateIds?: string[];
    artifactTemplateIds?: string[];
    bundleFileCount?: number;
    bundleFingerprint?: string | null;
  };
  diagnostics: MaracaDiagnostic[];
}

export interface MaracaPerformanceReport {
  schema: typeof MARACA_PERFORMANCE_REPORT_SCHEMA;
  ok: boolean;
  status: string;
  supported: boolean;
  runtimeExpectedStatus: string;
  factory: {
    name: string;
    supported: boolean;
    source: string;
  };
  budgetClasses: string[];
  budgetProfiles?: Array<Record<string, unknown>>;
  budgetSnapshot: Record<string, unknown> | null;
  budgetMissDiagnostics: MaracaDiagnostic[];
  backpressureProfile: Record<string, unknown> | null;
  runReport: Record<string, unknown> | null;
  ciSummary: Record<string, unknown> | null;
  fileArtifact: Record<string, unknown> | null;
  baselineComparison: Record<string, unknown> | null;
  bundleFingerprint?: string | null;
  summary?: Record<string, unknown>;
  diagnostics: MaracaDiagnostic[];
}

export interface MaracaProductionBundleCapability {
  schema: 'xtend.maraca.production-bundle-capability.v1';
  key: string;
  label: string;
  supported: boolean;
  active: boolean;
  optional: boolean;
  requiredInProd: boolean;
  status: string;
  runtimeExpectedStatus: string;
  degraded: boolean;
  blocked: boolean;
  diagnostics: MaracaDiagnostic[];
  sourceToSea: Record<string, unknown>;
  evidence: Record<string, unknown>;
}

export interface MaracaProductionBundleClosureReport {
  schema: typeof MARACA_PRODUCTION_BUNDLE_CLOSURE_SCHEMA;
  ok: boolean;
  status: string;
  profile: MaracaProfile;
  enforced: boolean;
  runtimeExpectedStatus: string;
  capabilityCount: number;
  activeCount: number;
  degradedCount: number;
  blockedCount: number;
  strictFallbackCount: number;
  capabilities: MaracaProductionBundleCapability[];
  capabilityKeys: string[];
  bundleBudget: Record<string, unknown>;
  releaseConstraint: {
    schema: 'xtend.maraca.production-bundle-release-constraint.v1';
    enforced: boolean;
    blocked: boolean;
    reason: string;
    sizeBudgetPass: boolean;
    strictFallbackCount: number;
    blockedCapabilityKeys: string[];
    [key: string]: unknown;
  };
  sourceToSea: {
    source: string;
    sourceFingerprint: string;
    artifactFingerprints: Record<string, unknown>;
    bundle: Record<string, unknown>;
    runtimeFeatureStatus: Array<Record<string, unknown>>;
    tests: string[];
    links: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  diagnostics: MaracaDiagnostic[];
}

export interface MaracaComponentRecord {
  tag: string;
  module: string;
  absolutePath: string;
  importPath?: string;
  known: boolean;
}

/** Additive opt-in extension; the released base build contracts are unchanged. */
export type MaracaAuditedBuildInput = MaracaBuildInput & {htmlSecurity?: false | {sources: string[]}};
export type MaracaAuditedRunOptions = MaracaRunOptions & {htmlSecurity?: false | {sources: string[]}};
export type MaracaAuditedBuildPlan = MaracaBuildPlan & {htmlSecurity?: MaracaHtmlSecurityReport};

export interface MaracaHtmlSecurityReport {
  schema: 'xtend.maraca.html-security-report.v1';
  ok: boolean;
  sources: Array<{file: string; sha256: string}>;
  diagnostics: MaracaDiagnostic[];
}

export interface MaracaBuildPlan {
  xtensionBindings?: XTensionStateBindingArtifact;
  schema: typeof MARACA_BUILD_PLAN_SCHEMA;
  ok: boolean;
  status: string;
  configFingerprint?: string | null;
  source: string;
  sourcePath: string;
  rootDir?: string;
  profile: MaracaProfile;
  lazy: MaracaLazyMode;
  css: MaracaCssMode;
  cssBuild?: {
    schema: 'xtend.maraca.css-build-plan.v1';
    status: string;
    requestedProvider: string;
    resolvedProvider: string;
    fallback: MaracaCssProviderFallback;
    preflight: MaracaCssPreflightMode;
    budgetBytes: number | null;
    contract: CssProviderContract | null;
    request: CssBuildRequest;
    requestFingerprint: string;
    configFingerprint: string;
    evidence: CssBuildEvidence | null;
    diagnostics: MaracaDiagnostic[];
    [key: string]: unknown;
  };
  vendor?: boolean;
  componentMode?: 'document' | 'all';
  stackMode?: 'plan' | 'runtime' | 'full' | 'none';
  orchestrationMode?: MaracaOrchestrationMode;
  kernelMode?: MaracaKernelMode;
  kernelBootMode?: MaracaKernelBootMode;
  hydrationMode?: MaracaHydrationMode;
  enableUiCoprocessor?: boolean;
  validationMode?: MaracaValidationMode;
  transitionsMode?: MaracaTransitionMode;
  outputDir: string;
  diagnostics: MaracaDiagnostic[];
  components: {
    requiredTags: string[];
    selected: MaracaComponentRecord[];
    unknown: string[];
  };
  runtimeModules: string[];
  stackModules?: Array<{
    id: string;
    source: string;
    absolutePath: string;
  }>;
  orchestration?: {
    schema: typeof MARACA_ORCHESTRATION_PLAN_SCHEMA;
    mode: MaracaOrchestrationMode;
    strict: boolean;
    enabled: boolean;
    status: string;
    supported: boolean;
    artifact?: unknown;
    runtimeModules: string[];
    workerPrerender?: MaracaWorkerPrerenderReport | null;
    uiCoprocessor?: MaracaWorkerPrerenderReport | null;
    serverPrerender?: MaracaServerPrerenderReport | null;
    diagnostics: MaracaDiagnostic[];
    summary: Record<string, unknown>;
  };
  templateArtifacts?: MaracaTemplateArtifactsReport;
  performance?: MaracaPerformanceReport;
  kernel?: {
    schema: typeof MARACA_KERNEL_PLAN_SCHEMA;
    mode: MaracaKernelMode;
    bootMode?: MaracaKernelBootMode;
    strict: boolean;
    enabled: boolean;
    status: string;
    supported: boolean;
    artifact?: unknown;
    runtimeModules: string[];
    featureAdoption?: MaracaKernelFeatureAdoptionReport;
    productSurface?: MaracaKernelProductSurfaceReport;
    prewarmWorker?: MaracaPrewarmWorkerRuntimeReport;
    panicRecovery?: MaracaPanicRecoveryReport;
    trustedDom?: MaracaTrustedDomReport;
    policyParity?: MaracaPolicyParityReport;
    security?: MaracaKernelSecurityReport;
    diagnostics: MaracaDiagnostic[];
    summary: Record<string, unknown>;
  };
  hydration?: {
    schema: typeof MARACA_HYDRATION_PLAN_SCHEMA;
    mode: MaracaHydrationMode;
    strict: boolean;
    enabled: boolean;
    status: string;
    supported: boolean;
    artifact?: unknown;
    runtimeModules: string[];
    workerPrerender?: MaracaWorkerPrerenderReport | null;
    uiCoprocessor?: MaracaWorkerPrerenderReport | null;
    serverPrerender?: MaracaServerPrerenderReport | null;
    diagnostics: MaracaDiagnostic[];
    summary: Record<string, unknown>;
  };
  warmReentry?: {
    schema: typeof MARACA_WARM_REENTRY_REPORT_SCHEMA;
    ok: boolean;
    enabled: boolean;
    status: string;
    supported: boolean;
    optional: boolean;
    runtimeExpectedStatus: string;
    supportedFiberKinds: string[];
    observedFiberKinds: string[];
    backpressurePolicy: Record<string, unknown>;
    destroyInvalidation: Record<string, unknown>;
    diagnostics: MaracaDiagnostic[];
    summary: Record<string, unknown>;
  };
  uiCoprocessor?: MaracaUiCoprocessorPlan;
  webAppManifest?: MaracaWebAppManifestPlan;
  pwa?: MaracaPwaServiceWorkerPlan;
  validation?: {
    schema: typeof MARACA_VALIDATION_PLAN_SCHEMA;
    mode: MaracaValidationMode;
    strict: boolean;
    enabled: boolean;
    status: string;
    supported: boolean;
    artifact?: unknown;
    runtimeModules: string[];
    diagnostics: MaracaDiagnostic[];
    summary: Record<string, unknown>;
  };
  transitions?: {
    schema: typeof MARACA_TRANSITION_PLAN_SCHEMA;
    mode: MaracaTransitionMode;
    strict: boolean;
    enabled: boolean;
    status: string;
    supported: boolean;
    artifact?: unknown;
    runtimeModules: string[];
    diagnostics: MaracaDiagnostic[];
    summary: Record<string, unknown>;
  };
  services?: MaracaServiceBuildPlan;
  serviceGraphFingerprint?: string | null;
  outputs: {
    host: string;
    entry: string;
    css: string | null;
    bundleReport: string;
    sizeBudgetReport: string;
    [key: string]: string | null;
  };
  publicNameReservations: string[];
}

export interface MaracaBundleReport {
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA;
  ok: boolean;
  status: string;
  configFingerprint?: string | null;
  source: string;
  outputDir: string;
  profile: MaracaProfile;
  lazy: MaracaLazyMode;
  css: MaracaCssMode;
  cssBuild?: MaracaBuildPlan['cssBuild'];
  vendor?: boolean;
  componentMode?: string;
  stackMode?: string;
  services?: {
    schema: 'xtend.maraca.service-build-report.v1';
    enabled: boolean;
    ok: boolean;
    status: string;
    targets: string[];
    manifest: unknown;
    files: string[];
    diagnostics: MaracaDiagnostic[];
    warnings: Array<Record<string, unknown>>;
    fingerprint: string | null;
  };
  kernelFeatureAdoption?: MaracaKernelFeatureAdoptionReport;
  kernelFeatureAdoptionClosure?: MaracaProductionBundleClosureReport;
  productionClosure?: MaracaProductionBundleClosureReport;
  templateArtifacts?: MaracaTemplateArtifactsReport;
  performance?: MaracaPerformanceReport;
  panicRecovery?: MaracaPanicRecoveryReport;
  trustedDom?: MaracaTrustedDomReport;
  policyParity?: MaracaPolicyParityReport;
  orchestration?: {
    schema: typeof MARACA_ORCHESTRATION_PLAN_SCHEMA;
    mode: MaracaOrchestrationMode;
    enabled: boolean;
    status: string;
    supported: boolean;
    artifactSchema?: string | null;
    runtimeModules: string[];
    workerPrerender?: MaracaWorkerPrerenderReport | null;
    uiCoprocessor?: MaracaWorkerPrerenderReport | null;
    serverPrerender?: MaracaServerPrerenderReport | null;
    summary: Record<string, unknown>;
    diagnostics: MaracaDiagnostic[];
  };
  kernel?: {
    schema: typeof MARACA_KERNEL_PLAN_SCHEMA;
    mode: MaracaKernelMode;
    bootMode?: MaracaKernelBootMode;
    enabled: boolean;
    status: string;
    supported: boolean;
    artifactSchema?: string | null;
    recordsSchema?: string | null;
    runtimeModules: string[];
    featureAdoption?: MaracaKernelFeatureAdoptionReport;
    productSurface?: MaracaKernelProductSurfaceReport;
    prewarmWorker?: MaracaPrewarmWorkerRuntimeReport;
    panicRecovery?: MaracaPanicRecoveryReport;
    trustedDom?: MaracaTrustedDomReport;
    policyParity?: MaracaPolicyParityReport;
    security?: MaracaKernelSecurityReport;
    summary: Record<string, unknown>;
    diagnostics: MaracaDiagnostic[];
  };
  hydration?: {
    schema: typeof MARACA_HYDRATION_PLAN_SCHEMA;
    mode: MaracaHydrationMode;
    enabled: boolean;
    status: string;
    supported: boolean;
    artifactSchema?: string | null;
    runtimeModules: string[];
    workerPrerender?: MaracaWorkerPrerenderReport | null;
    uiCoprocessor?: MaracaWorkerPrerenderReport | null;
    serverPrerender?: MaracaServerPrerenderReport | null;
    summary: Record<string, unknown>;
    diagnostics: MaracaDiagnostic[];
  };
  warmReentry?: {
    schema: typeof MARACA_WARM_REENTRY_REPORT_SCHEMA;
    ok: boolean;
    enabled: boolean;
    status: string;
    runtimeExpectedStatus: string;
    optional: boolean;
    supportedFiberKinds: string[];
    observedFiberKinds: string[];
    backpressurePolicy: Record<string, unknown>;
    destroyInvalidation: Record<string, unknown>;
    summary: Record<string, unknown>;
    diagnostics: MaracaDiagnostic[];
  };
  uiCoprocessor?: MaracaUiCoprocessorPlan;
  webAppManifest?: MaracaWebAppManifestReport;
  pwa?: MaracaPwaServiceWorkerReport;
  validation?: {
    schema: typeof MARACA_VALIDATION_PLAN_SCHEMA;
    mode: MaracaValidationMode;
    enabled: boolean;
    status: string;
    supported: boolean;
    artifactSchema?: string | null;
    runtimeModules: string[];
    summary: Record<string, unknown>;
    diagnostics: MaracaDiagnostic[];
  };
  transitions?: {
    schema: typeof MARACA_TRANSITION_PLAN_SCHEMA;
    mode: MaracaTransitionMode;
    enabled: boolean;
    status: string;
    supported: boolean;
    artifactSchema?: string | null;
    runtimeModules: string[];
    summary: Record<string, unknown>;
    diagnostics: MaracaDiagnostic[];
  };
  entry: string;
  entryBytes?: number;
  bytes: number;
  bundleFiles?: Array<{
    type: string;
    fileName: string;
    path: string;
    bytes: number;
    isEntry?: boolean;
    isDynamicEntry?: boolean;
    imports?: string[];
    dynamicImports?: string[];
    modules?: Array<{ id: string; renderedLength: number; appService: boolean }>;
    appServiceBytes?: number;
    frameworkBytes?: number;
  }>;
}

export interface MaracaSizeBudgetReport {
  schema: typeof MARACA_SIZE_BUDGET_REPORT_SCHEMA;
  ok: boolean;
  status: string;
  baselineBytes: number;
  bundleBytes: number;
  framework?: {
    bytes: number;
    baselineBytes: number;
    withinBudget: boolean;
  };
  appServices?: {
    clientBytes: number;
    clientBudgetBytes: number | null;
    clientWithinBudget: boolean;
    serverBytes: number;
    serverBudgetBytes: number | null;
    serverWithinBudget: boolean;
    withinBudget: boolean;
  };
  css?: {
    provider: string;
    bytes: number;
    budgetBytes: number | null;
    withinBudget: boolean;
    requestFingerprint: string | null;
    configFingerprint: string | null;
    evidenceFingerprint: string | null;
    outputFingerprint: string | null;
    sourceFingerprints: Array<{ path: string; fingerprint: string | null }>;
  };
}

/** Source-bound accounting for regular integrated builds. All listed output files,
 * including the companion build report, remain charged to the framework budget. */
export interface MaracaXTensionSizeBudgetReport extends Omit<MaracaSizeBudgetReport, 'schema'> {
  schema: typeof MARACA_XTENSION_SIZE_BUDGET_REPORT_SCHEMA;
  profile: MaracaProfile; mode: 'strict' | 'warn' | 'off'; ratio: number;
  baseline: { mode: 'legacy-plus-captured-xtension-sources-and-contract'; legacyBytes: number; loaderBytes: number; selectedComponentBytes: number; stackModuleBytes: number; contractPayloadBytes: number; xtensionSourceBytes: number; xtensionContractBytes: number; bytes: number };
  framework: { bytes: number; baselineBytes: number; withinBudget: boolean };
  accounting: { scope: 'listed-bundle-files'; metadataIncluded: true; externalFrameworkPeersIncluded: false; files: Array<{ fileName: string; bytes: number; sha256: string }> };
  xtensions: { enforced: boolean; withinBudget: boolean; baselineBytes: number; sourceBytes: number; contractBytes: number; runtimeBytes: number; runtimeGzipBytes: number; buildEvidenceBytes: number;
    sourceFingerprint: string; contractSha256: string;
    sourceFiles: Array<{ source: string; bytes: number; sha256: string; additional: boolean }>;
    runtimeFiles: Array<{ fileName: string; bytes: number; sha256: string }>;
  };
}

export interface MaracaBuildConfig {
  schema: typeof MARACA_BUILD_CONFIG_SCHEMA;
  source: string;
  sourceFingerprint: string;
  /** Absent/null for no bound AppService graph; a present hash retains source-drift checks. */
  serviceGraphFingerprint?: string | null;
  output: string;
  selected: {
    profile: 'production' | 'max';
    lazy: MaracaLazyMode;
    css: MaracaCssMode;
  };
  locked: Record<string, unknown>;
  options: MaracaBuildInput;
  toolchain: {
    rollup: string | null;
    terser: string | null;
    mode: 'rollup-terser';
  };
  candidateMatrixFingerprint: string;
  configFingerprint: string;
}

export interface MaracaTuneCandidate {
  id: string;
  profile: 'production' | 'max';
  lazy: MaracaLazyMode;
  css: MaracaCssMode;
  accepted: boolean;
  status: string;
  reason: string;
  metrics: {
    frameworkBytes: number;
    appServiceBytes: number;
    serverAppServiceBytes: number;
    eagerBytes: number;
    totalBytes: number;
    cssBytes: number;
    eagerRequests: number;
    chunkCount: number;
  };
  toolchain: string;
  warningCount: number;
  diagnosticCount: number;
  errorCount: number;
}

export interface MaracaTuneReport {
  schema: typeof MARACA_TUNE_REPORT_SCHEMA;
  ok: boolean;
  status: 'planned' | 'written' | 'checked' | 'blocked';
  source?: string;
  sourceFingerprint?: string;
  configPath: string;
  reportPath?: string;
  output?: string;
  candidateMatrixFingerprint?: string;
  candidateCount?: number;
  acceptedCandidateCount?: number;
  candidates: MaracaTuneCandidate[];
  selected?: {
    id: string;
    profile: 'production' | 'max';
    lazy: MaracaLazyMode;
    css: MaracaCssMode;
    metrics: MaracaTuneCandidate['metrics'];
  } | null;
  config?: MaracaBuildConfig | null;
  configMatches?: boolean;
  finalBuild?: {
    status: string;
    bytes: number;
    entry: string;
    toolchain: string;
  } | null;
  diagnostics: MaracaDiagnostic[];
}

export const MARACA_SCOPED_COMPONENT_BUILD_PLAN_SCHEMA:'xtend.maraca.build-plan.v7';
export const MARACA_RMTX_ORCHESTRATION_API_VERSION: '1.0.0';
export const MARACA_RMTX_BUILD_PLAN_SCHEMA: 'xtend.maraca.build-plan.v8';
export const MARACA_RMTX_BUILD_CONFIG_SCHEMA: 'xtend.maraca.build-config.v8';
export interface MaracaRmtxProviderPins {
  readonly schema: 'xtend.maraca.rmtx-providers.v1';
  readonly interfaces: readonly { readonly file: string; readonly sha256: string }[];
}
export interface MaracaRmtxBuildInput extends Omit<MaracaBuildInput, 'xtensionBindings'> {
  rmtxProviders?: MaracaRmtxProviderPins;
  xtensionBindings?: never;
  xtensionComposition?: never;
}
export interface MaracaInlineComponentBuildInput extends MaracaRmtxBuildInput { rmtxProviders: MaracaRmtxProviderPins }
export interface MaracaRmtxRunOptions extends Omit<MaracaRunOptions, 'compileSource'> {
  compileSource: import('@ccslabs/xtend/rmt-language/rmtx-compiler').RmtxCompilerV4['compileSource'];
}
export interface MaracaRmtxBuildPlan extends Omit<MaracaBuildPlan, 'schema' | 'xtensionBindings'> {
  schema: typeof MARACA_RMTX_BUILD_PLAN_SCHEMA;
  xtensionBindings?: import('@ccslabs/xtend/xtensions/state-binding').XTensionProjectionStateBindingArtifact;
}
export interface MaracaInlineComponentBuildPlan extends MaracaRmtxBuildPlan {
  xtensionBindings: import('@ccslabs/xtend/xtensions/state-binding').XTensionProjectionStateBindingArtifact;
  xtensionComposition: import('./xtension-composition-runtime').ProjectionComponentManifest;
}
export interface MaracaRmtxBuildConfig extends Omit<MaracaBuildConfig, 'schema' | 'options'> {
  schema: typeof MARACA_RMTX_BUILD_CONFIG_SCHEMA; options: MaracaRmtxBuildInput;
}
/** Explicit native source7 frontend. Older v10 inputs never infer this contract. */
export const MARACA_RMTX_ORCHESTRATED_API_VERSION: '1.0.0';
export const MARACA_RMTX_ORCHESTRATED_BUILD_PLAN_SCHEMA: 'xtend.maraca.build-plan.v11';
export const MARACA_RMTX_ORCHESTRATED_BUILD_CONFIG_SCHEMA: 'xtend.maraca.build-config.v11';
export interface OrchestratedRmtxBuildInput extends MaracaRmtxBuildInput { rmtxSyntaxVersion: '7.0.0' }
export interface OrchestratedRmtxOnlyBuildInput extends Omit<OrchestratedRmtxBuildInput, 'rmtxProviders' | 'config' | 'configPath' | 'build-config'> {
  rmtxProviders?: never; config?: never; configPath?: never; 'build-config'?: never;
}
export interface OrchestratedRmtxInlineBuildInput extends OrchestratedRmtxBuildInput { rmtxProviders: MaracaRmtxProviderPins }
export interface OrchestratedRmtxRunOptions extends Omit<MaracaRunOptions, 'compileSource'> {
  compileSource?: import('@ccslabs/xtend/rmt-language/rmtx-compiler').RmtxCompilerV7['compileSource'];
}
export interface OrchestratedRmtxBuildPlan11 extends Omit<MaracaBuildPlan, 'schema' | 'xtensionBindings' | 'orchestration'> {
  schema: typeof MARACA_RMTX_ORCHESTRATED_BUILD_PLAN_SCHEMA;
  xtensionBindings?: import('@ccslabs/xtend/xtensions/state-binding').XTensionOrchestratedStateBindingArtifact;
  xtensionComposition?: import('./xtension-composition-runtime').OrchestratedComponentManifest;
  orchestration?: Omit<NonNullable<MaracaBuildPlan['orchestration']>, 'artifact'> & {
    artifact?: ReturnType<typeof import('@ccslabs/xtend/xtensions/native-surface-projection').validateNativeSurfaceViewProgram>;
  };
}
export type OrchestratedRmtxBuildPlan = OrchestratedRmtxBuildPlan11;
export interface OrchestratedRmtxOnlyBuildPlan11 extends Omit<OrchestratedRmtxBuildPlan11, 'xtensionBindings' | 'xtensionComposition'> {
  xtensionBindings?: never; xtensionComposition?: never;
}
export interface OrchestratedRmtxInlineBuildPlan11 extends OrchestratedRmtxBuildPlan11 {
  xtensionBindings: import('@ccslabs/xtend/xtensions/state-binding').XTensionOrchestratedStateBindingArtifact;
  xtensionComposition: import('./xtension-composition-runtime').OrchestratedComponentManifest;
}
export interface OrchestratedRmtxBuildConfig11 extends Omit<MaracaBuildConfig, 'schema' | 'options'> {
  schema: typeof MARACA_RMTX_ORCHESTRATED_BUILD_CONFIG_SCHEMA; options: OrchestratedRmtxBuildInput;
}
export function createMaracaBuildPlan(input: OrchestratedRmtxInlineBuildInput, options?: OrchestratedRmtxRunOptions): OrchestratedRmtxInlineBuildPlan11;
export function createMaracaBuildPlan(input: OrchestratedRmtxOnlyBuildInput, options?: OrchestratedRmtxRunOptions): OrchestratedRmtxOnlyBuildPlan11;
export function createMaracaBuildPlan(input: OrchestratedRmtxBuildInput, options?: OrchestratedRmtxRunOptions): OrchestratedRmtxBuildPlan11;
export function createMaracaBuildPlan(input: MaracaRmtxBuildInput, options: OrchestratedRmtxRunOptions & { compileSource: import('@ccslabs/xtend/rmt-language/rmtx-compiler').RmtxCompilerV7['compileSource'] }): OrchestratedRmtxBuildPlan11;
export function buildMaracaBundleAsync(input: OrchestratedRmtxInlineBuildInput, options?: OrchestratedRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: OrchestratedRmtxInlineBuildPlan11;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaXTensionSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input: OrchestratedRmtxOnlyBuildInput, options?: OrchestratedRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: OrchestratedRmtxOnlyBuildPlan11;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input: OrchestratedRmtxBuildInput, options?: OrchestratedRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: OrchestratedRmtxBuildPlan11;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | MaracaXTensionSizeBudgetReport | null;
}>;
export function createMaracaTuneConfig(input: Record<string, unknown> & { options: OrchestratedRmtxBuildInput }): OrchestratedRmtxBuildConfig11;

/** Explicit native source8 frontend. Older v11 inputs never infer this contract. */
export const MARACA_RMTX_MANAGED_API_VERSION: '1.0.0';
export const MARACA_RMTX_MANAGED_BUILD_PLAN_SCHEMA: 'xtend.maraca.build-plan.v12';
export const MARACA_RMTX_MANAGED_BUILD_CONFIG_SCHEMA: 'xtend.maraca.build-config.v12';
export interface ManagedRmtxBuildInput extends MaracaRmtxBuildInput { rmtxSyntaxVersion: '8.0.0' }
export interface ManagedRmtxOnlyBuildInput extends Omit<ManagedRmtxBuildInput, 'rmtxProviders' | 'config' | 'configPath' | 'build-config'> {
  rmtxProviders?: never; config?: never; configPath?: never; 'build-config'?: never;
}
export interface ManagedRmtxInlineBuildInput extends ManagedRmtxBuildInput { rmtxProviders: MaracaRmtxProviderPins }
export interface ManagedRmtxRunOptions extends Omit<MaracaRunOptions, 'compileSource'> {
  compileSource?: import('@ccslabs/xtend/rmt-language/rmtx-compiler').RmtxCompilerV8['compileSource'];
}
export interface ManagedRmtxBuildPlan12 extends Omit<MaracaBuildPlan, 'schema' | 'xtensionBindings' | 'orchestration'> {
  schema: typeof MARACA_RMTX_MANAGED_BUILD_PLAN_SCHEMA;
  xtensionBindings?: import('@ccslabs/xtend/xtensions/state-binding-managed').XTensionManagedStateBindingArtifact;
  xtensionComposition?: import('./xtension-composition-runtime').ManagedComponentManifest;
  orchestration?: Omit<NonNullable<MaracaBuildPlan['orchestration']>, 'artifact'> & {
    artifact?: ReturnType<typeof import('@ccslabs/xtend/xtensions/native-managed-view-projection').validateNativeManagedViewProgram>;
  };
}
export type ManagedRmtxBuildPlan = ManagedRmtxBuildPlan12;
export interface ManagedRmtxOnlyBuildPlan12 extends Omit<ManagedRmtxBuildPlan12, 'xtensionBindings' | 'xtensionComposition'> {
  xtensionBindings?: never; xtensionComposition?: never;
}
export interface ManagedRmtxInlineBuildPlan12 extends ManagedRmtxBuildPlan12 {
  xtensionBindings: import('@ccslabs/xtend/xtensions/state-binding-managed').XTensionManagedStateBindingArtifact;
  xtensionComposition: import('./xtension-composition-runtime').ManagedComponentManifest;
}
export interface ManagedRmtxBuildConfig12 extends Omit<MaracaBuildConfig, 'schema' | 'options'> {
  schema: typeof MARACA_RMTX_MANAGED_BUILD_CONFIG_SCHEMA; options: ManagedRmtxBuildInput;
}
export function createMaracaBuildPlan(input: ManagedRmtxInlineBuildInput, options?: ManagedRmtxRunOptions): ManagedRmtxInlineBuildPlan12;
export function createMaracaBuildPlan(input: ManagedRmtxOnlyBuildInput, options?: ManagedRmtxRunOptions): ManagedRmtxOnlyBuildPlan12;
export function createMaracaBuildPlan(input: ManagedRmtxBuildInput, options?: ManagedRmtxRunOptions): ManagedRmtxBuildPlan12;
export function createMaracaBuildPlan(input: MaracaRmtxBuildInput, options: ManagedRmtxRunOptions & { compileSource: import('@ccslabs/xtend/rmt-language/rmtx-compiler').RmtxCompilerV8['compileSource'] }): ManagedRmtxBuildPlan12;
export function buildMaracaBundle(input: ManagedRmtxOnlyBuildInput, options?: ManagedRmtxRunOptions): {
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: ManagedRmtxOnlyBuildPlan12;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | null;
};
export function buildMaracaBundleAsync(input: ManagedRmtxInlineBuildInput, options?: ManagedRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: ManagedRmtxInlineBuildPlan12;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaXTensionSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input: ManagedRmtxOnlyBuildInput, options?: ManagedRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: ManagedRmtxOnlyBuildPlan12;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input: ManagedRmtxBuildInput, options?: ManagedRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: ManagedRmtxBuildPlan12;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | MaracaXTensionSizeBudgetReport | null;
}>;
export function createMaracaTuneConfig(input: Record<string, unknown> & { options: ManagedRmtxBuildInput }): ManagedRmtxBuildConfig12;

/** Explicit native source6 frontend. Older v9 inputs never infer this contract. */
export const MARACA_RMTX_LIFECYCLE_API_VERSION: '1.0.0';
export const MARACA_RMTX_LIFECYCLE_BUILD_PLAN_SCHEMA: 'xtend.maraca.build-plan.v10';
export const MARACA_RMTX_LIFECYCLE_BUILD_CONFIG_SCHEMA: 'xtend.maraca.build-config.v10';
export interface LifecycleRmtxBuildInput extends MaracaRmtxBuildInput { rmtxSyntaxVersion: '6.0.0' }
export interface LifecycleRmtxOnlyBuildInput extends Omit<LifecycleRmtxBuildInput, 'rmtxProviders' | 'config' | 'configPath' | 'build-config'> {
  rmtxProviders?: never; config?: never; configPath?: never; 'build-config'?: never;
}
export interface LifecycleRmtxInlineBuildInput extends LifecycleRmtxBuildInput { rmtxProviders: MaracaRmtxProviderPins }
export interface LifecycleRmtxRunOptions extends Omit<MaracaRunOptions, 'compileSource'> {
  compileSource?: import('@ccslabs/xtend/rmt-language/rmtx-compiler').RmtxCompilerV6['compileSource'];
}
export interface LifecycleRmtxBuildPlan10 extends Omit<MaracaBuildPlan, 'schema' | 'xtensionBindings' | 'orchestration'> {
  schema: typeof MARACA_RMTX_LIFECYCLE_BUILD_PLAN_SCHEMA;
  xtensionBindings?: import('@ccslabs/xtend/xtensions/state-binding').XTensionLifecycleStateBindingArtifact;
  xtensionComposition?: import('./xtension-composition-runtime').LifecycleComponentManifest;
  orchestration?: Omit<NonNullable<MaracaBuildPlan['orchestration']>, 'artifact'> & {
    artifact?: import('@ccslabs/xtend/xtensions/native-view-projection').NativeLifecycleViewProgram;
  };
}
export type LifecycleRmtxBuildPlan = LifecycleRmtxBuildPlan10;
export interface LifecycleRmtxOnlyBuildPlan10 extends Omit<LifecycleRmtxBuildPlan10, 'xtensionBindings' | 'xtensionComposition'> {
  xtensionBindings?: never; xtensionComposition?: never;
}
export interface LifecycleRmtxInlineBuildPlan10 extends LifecycleRmtxBuildPlan10 {
  xtensionBindings: import('@ccslabs/xtend/xtensions/state-binding').XTensionLifecycleStateBindingArtifact;
  xtensionComposition: import('./xtension-composition-runtime').LifecycleComponentManifest;
}
export interface LifecycleRmtxBuildConfig10 extends Omit<MaracaBuildConfig, 'schema' | 'options'> {
  schema: typeof MARACA_RMTX_LIFECYCLE_BUILD_CONFIG_SCHEMA; options: LifecycleRmtxBuildInput;
}
export function createMaracaBuildPlan(input: LifecycleRmtxInlineBuildInput, options?: LifecycleRmtxRunOptions): LifecycleRmtxInlineBuildPlan10;
export function createMaracaBuildPlan(input: LifecycleRmtxOnlyBuildInput, options?: LifecycleRmtxRunOptions): LifecycleRmtxOnlyBuildPlan10;
export function createMaracaBuildPlan(input: LifecycleRmtxBuildInput, options?: LifecycleRmtxRunOptions): LifecycleRmtxBuildPlan10;
export function createMaracaBuildPlan(input: MaracaRmtxBuildInput, options: LifecycleRmtxRunOptions & { compileSource: import('@ccslabs/xtend/rmt-language/rmtx-compiler').RmtxCompilerV6['compileSource'] }): LifecycleRmtxBuildPlan10;
export function buildMaracaBundleAsync(input: LifecycleRmtxInlineBuildInput, options?: LifecycleRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: LifecycleRmtxInlineBuildPlan10;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaXTensionSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input: LifecycleRmtxOnlyBuildInput, options?: LifecycleRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: LifecycleRmtxOnlyBuildPlan10;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input: LifecycleRmtxBuildInput, options?: LifecycleRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: LifecycleRmtxBuildPlan10;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | MaracaXTensionSizeBudgetReport | null;
}>;
export function createMaracaTuneConfig(input: Record<string, unknown> & { options: LifecycleRmtxBuildInput }): LifecycleRmtxBuildConfig10;

/** Explicit native source5 frontend. Older v8 inputs never infer this contract. */
export const MARACA_RMTX_NATIVE_API_VERSION: '1.0.0';
export const MARACA_RMTX_NATIVE_BUILD_PLAN_SCHEMA: 'xtend.maraca.build-plan.v9';
export const MARACA_RMTX_NATIVE_BUILD_CONFIG_SCHEMA: 'xtend.maraca.build-config.v9';
export interface NativeRmtxBuildInput extends MaracaRmtxBuildInput { rmtxSyntaxVersion: '5.0.0' }
export interface NativeRmtxOnlyBuildInput extends Omit<NativeRmtxBuildInput, 'rmtxProviders' | 'config' | 'configPath' | 'build-config'> {
  rmtxProviders?: never; config?: never; configPath?: never; 'build-config'?: never;
}
export interface NativeRmtxInlineBuildInput extends NativeRmtxBuildInput { rmtxProviders: MaracaRmtxProviderPins }
export interface NativeRmtxRunOptions extends Omit<MaracaRunOptions, 'compileSource'> {
  compileSource?: import('@ccslabs/xtend/rmt-language/rmtx-compiler').RmtxCompilerV5['compileSource'];
}
export interface NativeRmtxBuildPlan9 extends Omit<MaracaBuildPlan, 'schema' | 'xtensionBindings' | 'orchestration'> {
  schema: typeof MARACA_RMTX_NATIVE_BUILD_PLAN_SCHEMA;
  xtensionBindings?: import('@ccslabs/xtend/xtensions/state-binding').XTensionNativeStateBindingArtifact;
  xtensionComposition?: import('./xtension-composition-runtime').NativeComponentManifest;
  orchestration?: Omit<NonNullable<MaracaBuildPlan['orchestration']>, 'artifact'> & {
    artifact?: import('@ccslabs/xtend/xtensions/native-view-projection').NativeViewProgram;
  };
}
export type NativeRmtxBuildPlan = NativeRmtxBuildPlan9;
export interface NativeRmtxOnlyBuildPlan9 extends Omit<NativeRmtxBuildPlan9, 'xtensionBindings' | 'xtensionComposition'> {
  xtensionBindings?: never; xtensionComposition?: never;
}
export interface NativeRmtxInlineBuildPlan9 extends NativeRmtxBuildPlan9 {
  xtensionBindings: import('@ccslabs/xtend/xtensions/state-binding').XTensionNativeStateBindingArtifact;
  xtensionComposition: import('./xtension-composition-runtime').NativeComponentManifest;
}
export interface NativeRmtxBuildConfig9 extends Omit<MaracaBuildConfig, 'schema' | 'options'> {
  schema: typeof MARACA_RMTX_NATIVE_BUILD_CONFIG_SCHEMA; options: NativeRmtxBuildInput;
}
export function createMaracaBuildPlan(input: NativeRmtxInlineBuildInput, options?: NativeRmtxRunOptions): NativeRmtxInlineBuildPlan9;
export function createMaracaBuildPlan(input: NativeRmtxOnlyBuildInput, options?: NativeRmtxRunOptions): NativeRmtxOnlyBuildPlan9;
export function createMaracaBuildPlan(input: NativeRmtxBuildInput, options?: NativeRmtxRunOptions): NativeRmtxBuildPlan9;
export function createMaracaBuildPlan(input: MaracaRmtxBuildInput, options: NativeRmtxRunOptions & { compileSource: import('@ccslabs/xtend/rmt-language/rmtx-compiler').RmtxCompilerV5['compileSource'] }): NativeRmtxBuildPlan9;
export function buildMaracaBundleAsync(input: NativeRmtxInlineBuildInput, options?: NativeRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: NativeRmtxInlineBuildPlan9;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaXTensionSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input: NativeRmtxOnlyBuildInput, options?: NativeRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: NativeRmtxOnlyBuildPlan9;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input: NativeRmtxBuildInput, options?: NativeRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: NativeRmtxBuildPlan9;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | MaracaXTensionSizeBudgetReport | null;
}>;
export function createMaracaTuneConfig(input: Record<string, unknown> & { options: NativeRmtxBuildInput }): NativeRmtxBuildConfig9;

export function createMaracaBuildPlan(input: MaracaInlineComponentBuildInput, options?: MaracaRunOptions): MaracaInlineComponentBuildPlan;
export function createMaracaBuildPlan(input: MaracaRmtxBuildInput, options: MaracaRmtxRunOptions): MaracaRmtxBuildPlan;
export function buildMaracaBundleAsync(input: MaracaInlineComponentBuildInput, options?: MaracaRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: MaracaInlineComponentBuildPlan;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaXTensionSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input: MaracaRmtxBuildInput, options: MaracaRmtxRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: MaracaRmtxBuildPlan;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | MaracaXTensionSizeBudgetReport | null;
}>;
export function createMaracaTuneConfig(input: Record<string, unknown> & { options: MaracaInlineComponentBuildInput }): MaracaRmtxBuildConfig;
export const MARACA_SCOPED_COMPONENT_BUILD_CONFIG_SCHEMA:'xtend.maraca.build-config.v7';
export type MaracaScopedComponentBuildInput=MaracaBuildInput & {xtensionComposition:import('./xtension-composition-runtime').ScopedComponentManifest};
export interface MaracaScopedComponentBuildPlan extends Omit<MaracaComponentBuildPlan,'schema'|'xtensionComposition'> {schema:typeof MARACA_SCOPED_COMPONENT_BUILD_PLAN_SCHEMA;xtensionComposition:import('./xtension-composition-runtime').ScopedComponentManifest}
export interface MaracaScopedComponentBuildConfig extends Omit<MaracaComponentBuildConfig,'schema'|'options'> {schema:typeof MARACA_SCOPED_COMPONENT_BUILD_CONFIG_SCHEMA;options:MaracaScopedComponentBuildInput}
export function createMaracaBuildPlan(input:MaracaScopedComponentBuildInput,options?:MaracaRunOptions):MaracaScopedComponentBuildPlan;
export function buildMaracaBundleAsync(input:MaracaScopedComponentBuildInput,options?:MaracaRunOptions):Promise<{schema:typeof MARACA_BUNDLE_REPORT_SCHEMA;ok:boolean;status:string;plan:MaracaScopedComponentBuildPlan;bundleReport:MaracaBundleReport|null;sizeBudgetReport:MaracaXTensionSizeBudgetReport|null}>;
export function createMaracaTuneConfig(input:Record<string,unknown>&{options:MaracaScopedComponentBuildInput}):MaracaScopedComponentBuildConfig;
export function createMaracaSizeBudgetReport(input:{plan:MaracaScopedComponentBuildPlan;entryPath:string;entryBytes:number;bundleFiles:Array<Record<string,unknown>>}):MaracaXTensionSizeBudgetReport;

export const MARACA_COMPONENT_BUILD_PLAN_SCHEMA: 'xtend.maraca.build-plan.v6';
export const MARACA_COMPONENT_BUILD_CONFIG_SCHEMA: 'xtend.maraca.build-config.v6';
export type MaracaComponentBuildInput = MaracaBuildInput & { xtensionComposition: import('./xtension-composition-runtime').ComponentXTensionCompositionManifest };
export interface MaracaComponentBuildPlan extends Omit<MaracaBuildPlan, 'schema'> {
  schema: typeof MARACA_COMPONENT_BUILD_PLAN_SCHEMA;
  sourceHash: string;
  xtensionComposition: import('./xtension-composition-runtime').ComponentXTensionCompositionManifest;
}
export interface MaracaComponentBuildConfig extends Omit<MaracaBuildConfig, 'schema' | 'options'> {
  schema: typeof MARACA_COMPONENT_BUILD_CONFIG_SCHEMA;
  options: MaracaComponentBuildInput;
}
export function createMaracaBuildPlan(input: MaracaComponentBuildInput, options?: MaracaRunOptions): MaracaComponentBuildPlan;
export function buildMaracaBundleAsync(input: MaracaComponentBuildInput, options?: MaracaRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: MaracaComponentBuildPlan;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaXTensionSizeBudgetReport | null;
}>;
export function createMaracaTuneConfig(input: Record<string, unknown> & { options: MaracaComponentBuildInput }): MaracaComponentBuildConfig;

export type MaracaComposedBuildInput = MaracaBuildInput & { xtensionComposition: import('./xtension-composition-runtime').AnyXTensionCompositionManifest };
export interface MaracaComposedBuildPlan extends Omit<MaracaBuildPlan, 'schema'> {
  schema: typeof MARACA_XTENSION_BUILD_PLAN_SCHEMA;
  sourceHash: string;
  xtensionComposition: import('./xtension-composition-runtime').AnyXTensionCompositionManifest;
}
export interface MaracaComposedBuildConfig extends Omit<MaracaBuildConfig, 'schema' | 'options'> {
  schema: typeof MARACA_XTENSION_BUILD_CONFIG_SCHEMA;
  options: MaracaComposedBuildInput;
}
export function createMaracaBuildPlan(input: MaracaComposedBuildInput, options?: MaracaRunOptions): MaracaComposedBuildPlan;
export function createMaracaBuildPlan(input: MaracaBuildInput & { config: string }, options?: MaracaRunOptions): MaracaBuildPlan | MaracaComposedBuildPlan | MaracaComponentBuildPlan | MaracaScopedComponentBuildPlan | MaracaRmtxBuildPlan | NativeRmtxBuildPlan9 | LifecycleRmtxBuildPlan10 | OrchestratedRmtxBuildPlan11;
export function createMaracaBuildPlan(input?: string | MaracaBuildInput, options?: MaracaRunOptions): MaracaBuildPlan;
export function invokeMaracaComponentCommand<T = unknown>(
  root: {
    localName?: string;
    getAttribute?(name: string): string | null;
    querySelectorAll?(selector: string): ArrayLike<unknown>;
  } | null,
  command: MaracaComponentCommand,
  options?: { ensureComponent?(component: string): Promise<unknown> | unknown }
): Promise<MaracaComponentCommandResult<T>>;
export function createMaracaServiceBuildPlan(input?: Record<string, unknown>, options?: MaracaRunOptions): MaracaServiceBuildPlan;
export function buildMaracaBundle(input: OrchestratedRmtxOnlyBuildInput, options?: OrchestratedRmtxRunOptions): {
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: OrchestratedRmtxOnlyBuildPlan11;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | null;
};
export function buildMaracaBundle(input: LifecycleRmtxOnlyBuildInput, options?: LifecycleRmtxRunOptions): {
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: LifecycleRmtxOnlyBuildPlan10;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | null;
};
export function buildMaracaBundle(input: NativeRmtxOnlyBuildInput, options?: NativeRmtxRunOptions): {
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: NativeRmtxOnlyBuildPlan9;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | null;
};
export function buildMaracaBundle(input?: string | MaracaBuildInput, options?: MaracaRunOptions): {
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA;
  ok: boolean;
  status: string;
  plan: MaracaBuildPlan;
  bundleReport: MaracaBundleReport | null;
  sizeBudgetReport: MaracaSizeBudgetReport | null;
};
export function buildMaracaBundleAsync(input: MaracaComposedBuildInput, options?: MaracaRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: MaracaComposedBuildPlan;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaXTensionSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input: MaracaBuildInput & { config: string }, options?: MaracaRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA; ok: boolean; status: string; plan: MaracaBuildPlan | MaracaComposedBuildPlan | MaracaComponentBuildPlan | MaracaScopedComponentBuildPlan | MaracaRmtxBuildPlan | NativeRmtxBuildPlan9 | LifecycleRmtxBuildPlan10 | OrchestratedRmtxBuildPlan11 | ManagedRmtxBuildPlan12;
  bundleReport: MaracaBundleReport | null; sizeBudgetReport: MaracaSizeBudgetReport | MaracaXTensionSizeBudgetReport | null;
}>;
export function buildMaracaBundleAsync(input?: string | MaracaBuildInput, options?: MaracaRunOptions): Promise<{
  schema: typeof MARACA_BUNDLE_REPORT_SCHEMA;
  ok: boolean;
  status: string;
  plan: MaracaBuildPlan;
  serviceBuildReport?: MaracaServiceBuildReport;
  bundleReport: MaracaBundleReport | null;
  sizeBudgetReport: MaracaSizeBudgetReport | null;
}>;
export function createMaracaTuneConfig(input: Record<string, unknown> & { options: MaracaComposedBuildInput }): MaracaComposedBuildConfig;
export function createMaracaTuneConfig(input?: Record<string, unknown>): MaracaBuildConfig;
export function tuneMaracaBuild(
  input?: string | MaracaBuildInput,
  options?: MaracaRunOptions
): Promise<MaracaTuneReport>;
export function createMaracaKernelFeatureAdoptionReport(input?: {
  rootDir?: string;
  enabled?: boolean;
  runtimeModules?: string[];
  planFeatureAdoption?: MaracaKernelFeatureAdoptionReport | null;
  kernelApi?: Record<string, unknown> | null;
  activeCapabilities?: Record<string, boolean>;
}): MaracaKernelFeatureAdoptionReport;
export function createMaracaPanicRecoveryReport(input?: {
  rootDir?: string;
  enabled?: boolean;
  runtimeModules?: string[];
}): MaracaPanicRecoveryReport;
export function createMaracaTrustedDomReport(input?: {
  panicRecovery?: MaracaPanicRecoveryReport | null;
  rootDir?: string;
  enabled?: boolean;
  runtimeModules?: string[];
}): MaracaTrustedDomReport;
export function createMaracaPolicyParityReport(input?: {
  rootDir?: string;
  strict?: boolean;
  enabled?: boolean;
  runtimeModules?: string[];
  panicRecovery?: MaracaPanicRecoveryReport | null;
  trustedDom?: MaracaTrustedDomReport | null;
  compileResult?: Record<string, unknown> | null;
  coreDocument?: Record<string, unknown> | null;
  policyParityReports?: Array<Record<string, unknown>>;
  policyParityContracts?: Array<Record<string, unknown>>;
  policyParityRuntimeHooks?: string[] | null;
  policyParityRequiredFactories?: string[] | null;
}): MaracaPolicyParityReport;
export function createMaracaTemplateArtifactsReport(input?: {
  rootDir?: string;
  sourcePath?: string;
  sourceText?: string;
  profile?: MaracaProfile;
  compileResult?: Record<string, unknown> | null;
  coreDocument?: Record<string, unknown> | null;
  status?: string;
  manifest?: Record<string, unknown> | null;
}): MaracaTemplateArtifactsReport;
export function createMaracaPerformanceReport(input?: {
  rootDir?: string;
  sourcePath?: string;
  sourceText?: string;
  profile?: MaracaProfile;
  compileResult?: Record<string, unknown> | null;
  coreDocument?: Record<string, unknown> | null;
  status?: string;
  runtimeExpectedStatus?: string;
  manifest?: Record<string, unknown> | null;
}): MaracaPerformanceReport;
export function createMaracaWebAppManifestPlan(input?: Record<string, unknown>): MaracaWebAppManifestPlan;
export function createMaracaWebAppManifestReport(
  plan: MaracaBuildPlan,
  copiedAssets?: Array<Record<string, unknown>>
): MaracaWebAppManifestReport;
export function createMaracaPwaServiceWorkerPlan(input?: Record<string, unknown>): MaracaPwaServiceWorkerPlan;
export function createMaracaPwaReport(
  plan: MaracaBuildPlan,
  bundleFiles?: Array<Record<string, unknown>>,
  precacheUrls?: string[]
): MaracaPwaServiceWorkerReport;
export function createMaracaProductionBundleClosure(
  plan: MaracaBuildPlan,
  sizeBudgetReport?: MaracaSizeBudgetReport | null,
  options?: Record<string, unknown>
): MaracaProductionBundleClosureReport;
/** A v5 call requires the same plan object and output membership captured by the
 * actual async build; serialized plans/reports cannot replace that provenance. */
export function createMaracaSizeBudgetReport(input: {
  plan: MaracaComponentBuildPlan; entryPath: string; entryBytes: number; bundleFiles: Array<Record<string, unknown>>;
}): MaracaXTensionSizeBudgetReport;
export function createMaracaSizeBudgetReport(input: {
  plan: MaracaComposedBuildPlan; entryPath: string; entryBytes: number; bundleFiles: Array<Record<string, unknown>>;
}): MaracaXTensionSizeBudgetReport;
export function createMaracaSizeBudgetReport(input: {
  plan: MaracaBuildPlan;
  entryPath: string;
  entryBytes: number;
  bundleFiles?: Array<Record<string, unknown>>;
}): MaracaSizeBudgetReport;
export function getMaracaToolchainAvailability(rootDir?: string): {
  rollup: { requested: boolean; available: boolean; mode: string; version?: string };
  terser: { requested: boolean; available: boolean; mode: string; version?: string };
};
