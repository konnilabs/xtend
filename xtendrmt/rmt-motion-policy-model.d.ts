import type { RmtMotionMode, RmtMotionPolicySnapshot } from './rmt-motion-policy-runtime.js';
export type RmtMotionPolicyInput =
  | { type: 'mode'; mode: RmtMotionMode; now: number }
  | { type: 'environment'; visible: boolean; systemReduced: boolean; autoAvailable: boolean; now: number }
  | { type: 'frame' | 'dispose'; now: number }
  | { type: 'signal'; durationMs: number; now: number };
export interface RmtMotionPolicyModelPort {
  apply(input: RmtMotionPolicyInput): boolean;
  getSnapshot(): RmtMotionPolicySnapshot;
  shouldMonitor(): boolean;
}
export function createRmtMotionPolicyModel(options?: { mode?: RmtMotionMode }): RmtMotionPolicyModelPort;
