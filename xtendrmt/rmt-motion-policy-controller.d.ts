import type { RmtMotionPolicyModelPort } from './rmt-motion-policy-model.js';
import type { RmtMotionPolicyHostPort, RmtMotionPolicyRuntime, RmtMotionPolicySnapshot } from './rmt-motion-policy-runtime.js';
export type RmtMotionPolicyControlPort = RmtMotionPolicyRuntime;
export function createRmtMotionPolicyController(options: {
  model: RmtMotionPolicyModelPort;
  host: RmtMotionPolicyHostPort;
  publishDiagnostic?: (snapshot: RmtMotionPolicySnapshot) => void;
}): RmtMotionPolicyControlPort;
