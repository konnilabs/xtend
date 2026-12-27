import type { MotionScenePlan } from '@ccslabs/xtend-motion/scene-plan';
import type { MaracaMotionTarget } from './index.js';

type Grants = Readonly<Record<string, Readonly<Record<string, MaracaMotionTarget>>>>;
export interface MotionBuildDiagnostic {
  readonly code: string;
  readonly severity: string;
  readonly message: string;
  readonly pointer?: string;
  readonly range?: {
    readonly start: { line: number; character: number };
    readonly end: { line: number; character: number };
    readonly startOffset: number;
    readonly endOffset: number;
  };
  readonly sourceRef?: { filePath: string; pointer: string; range?: MotionBuildDiagnostic['range'] };
}
interface Asset { fileName: string; bytes: number; sha256: string }
export interface MotionBuildReport {
  readonly schema: 'xtend.motion.maraca-build.v1';
  readonly buildId: string;
  readonly profile: string;
  readonly buildSchema: string;
  readonly compilerSchema: string;
  readonly source: string;
  readonly sourceHash: string;
  readonly configFingerprint: string | null;
  readonly motionSource: string;
  readonly motionSourceHash: string;
  readonly plan: Asset & { schema: MotionScenePlan['schema'] };
  readonly bindings: Grants;
  readonly references: Readonly<Record<string, string>>;
  readonly files: readonly Asset[];
}
/** Inject the existing async Maraca builder and the RMT compiler's source model. */
export function buildMaracaMotionBundle<Input, Result>(
  ports: {
    buildMaracaBundleAsync(input: Input, options: { rootDir: string }): Promise<Result>;
    createRmtSourceModel(input: { filePath: string; text: string }): unknown;
  },
  input: Input & { out: string },
  options: { rootDir?: string; source: string; bindings: Grants }
): Promise<{
  schema: MotionBuildReport['schema'];
  diagnostics: readonly MotionBuildDiagnostic[];
} & ({ ok: true; motion: MotionBuildReport; maraca: Result } |
     { ok: false; motion: null; maraca?: Result })>;
