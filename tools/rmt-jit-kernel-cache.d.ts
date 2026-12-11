export interface RmtJitKernelArtifacts {
  key: string;
  artifacts: Record<string, { ok: boolean; content: string; [key: string]: unknown }>;
  cacheStatus: 'hit' | 'miss' | 'unavailable';
  architectureChecks: number;
  diagnostics: ReadonlyArray<{ code: string; severity: string; message: string }>;
}
export declare function prepareRmtJitKernelCache(options?: {
  rootDir?: string;
  cacheDir?: string;
  /** Assert rmt-kernel/package.json's source version; mismatches are rejected. */
  version?: string;
}): Promise<RmtJitKernelArtifacts>;
