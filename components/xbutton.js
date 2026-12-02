// Native shared-definition closure sha256: f3d32a0853d7e9f29301b941b3732017d3ccf060a0bf860312668f8501fcaede
// Classic bootstrap. Native RMT loads the shared pure definition directly.
import './xtend-state.js';
import './xicon.js';
import { defineManagedComponent } from './native-managed.js';
import { XButton } from "./xbutton.definition.js";
export * from "./xbutton.definition.js";
defineManagedComponent("x-button", XButton);

export { default } from "./xbutton.definition.js";
