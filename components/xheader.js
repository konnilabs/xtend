// Native shared-definition closure sha256: 4596f11f9cc63ab8f30bd030ca57c7493bcfa1e37f81f16d7aa6f5d6644d9c25
// Classic bootstrap. Native RMT loads the shared pure definition directly.
import './xtend-state.js';
import { defineManagedComponent } from './native-managed.js';
import { XHeader } from "./xheader.definition.js";
export * from "./xheader.definition.js";
defineManagedComponent("x-header", XHeader);

export { default } from "./xheader.definition.js";
