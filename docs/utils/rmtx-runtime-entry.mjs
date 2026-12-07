// Closed framework-owned modules only. User RMTX is compiled to data, never JS.
export { createMaracaNativeManagedRuntime } from '../../xtend-maraca/native-managed-runtime.mjs';
import nativeProjection from '../../tools/xtensions/native-managed-view-projection.js';
import fabric from '../../fabric/xtend-fabric.js';
export const nativeViewRuntimePort = nativeProjection.NATIVE_MANAGED_VIEW_RUNTIME;
export const createNativeFabric = fabric.createXtendFabric;
