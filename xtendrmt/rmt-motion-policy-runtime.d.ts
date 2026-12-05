export type RmtMotionMode = 'full' | 'auto' | 'reduced';
export interface RmtMotionPolicySnapshot {
  readonly schema: 'xtend.rmt.motion-policy-snapshot.v1';
  readonly mode: RmtMotionMode;
  readonly effectiveMotion: 'full' | 'reduced';
  readonly reduced: boolean;
  readonly reason: 'system' | 'user' | 'none' | 'unavailable' | 'critical-frame-pressure' | 'sustained-frame-pressure';
  readonly changedAt: number;
  readonly visible: boolean;
  readonly systemReduced: boolean;
  readonly disposed: boolean;
  readonly capabilities: Readonly<{ autoAvailable: boolean }>;
  readonly frameCount: number;
  readonly history: ReadonlyArray<Readonly<{ at: number; mode: RmtMotionMode; effectiveMotion: string; reason: string }>>;
}
export interface RmtMotionPolicyReadPort {
  getSnapshot(): RmtMotionPolicySnapshot;
  subscribe(listener: (snapshot: RmtMotionPolicySnapshot) => void): () => void;
}
export interface RmtMotionPolicyRuntime extends RmtMotionPolicyReadPort {
  setMode(mode: RmtMotionMode): RmtMotionPolicySnapshot;
  dispose(): void;
}
export interface RmtMotionPolicyHostPort {
  now(): number;
  requestFrame(callback: () => void): unknown;
  cancelFrame(handle: unknown): void;
  readEnvironment(): { visible: boolean; systemReduced: boolean; autoAvailable: boolean };
  subscribeEnvironment(listener: () => void): () => void;
  subscribeSignals(listener: (sample: { durationMs: number }) => void): () => void;
}
export interface RmtMotionPolicyOptions {
  mode?: RmtMotionMode;
  windowTarget?: Window | null;
  documentTarget?: Document | null;
  hostPort?: RmtMotionPolicyHostPort;
  performancePort?: { subscribeBrowserSignals(listener: (sample: { nativeEntryType: string; durationMs: number; metadata?: { startTime?: number } }) => void): () => void };
  publishDiagnostic?: (snapshot: RmtMotionPolicySnapshot) => void;
}
export function createRmtMotionPolicyRuntime(options?: RmtMotionPolicyOptions): RmtMotionPolicyRuntime;
