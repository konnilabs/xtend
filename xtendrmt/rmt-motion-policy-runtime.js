import { createRmtMotionPolicyModel } from './rmt-motion-policy-model.js';
import { createRmtMotionPolicyController } from './rmt-motion-policy-controller.js';
import { createRmtMotionPolicyBrowserAdapter } from './rmt-motion-policy-browser-adapter.js';

/** App-owned optional service; consumers borrow its read port. */
export function createRmtMotionPolicyRuntime(options = {}) {
  return createRmtMotionPolicyController({
    model: createRmtMotionPolicyModel(options),
    host: options.hostPort || createRmtMotionPolicyBrowserAdapter(options),
    publishDiagnostic: options.publishDiagnostic
  });
}
