// Pure shared definition. Importing this module does not register or bootstrap the component.
import type {NativeMasonryPersistEventsV1} from './native-masonry-persist-request-v1.js';
export type {NativeMasonryPersistRequestV1,NativeMasonryPersistEventsV1} from './native-masonry-persist-request-v1.js';
export {NATIVE_MASONRY_PERSIST_REQUEST_SCHEMA_V1,NATIVE_MASONRY_PERSIST_REQUEST_API_VERSION_V1} from './native-masonry-persist-request-v1.js';
import type {XMasonryElement} from './xmasonry.js';
import type {NativeDefinitionConstructorV2,NativeDefinitionDependenciesV2,NativeWritablePropertiesV2} from './native-managed-types.js';
export * from './xmasonry.js';
export type XMasonry = XMasonryElement & NativeWritablePropertiesV2<"x-masonry"> & NativeMasonryPersistEventsV1;
export declare const XMasonry: NativeDefinitionConstructorV2<"x-masonry",XMasonryElement & NativeMasonryPersistEventsV1>;
export default XMasonry;
export declare const nativeDependencies: NativeDefinitionDependenciesV2;
