/** Additive Native-only intent. The application owns every persistence effect. */
export declare const NATIVE_MASONRY_PERSIST_REQUEST_SCHEMA_V1:'xtend.rmt.native-masonry-persist-request.v1';
export declare const NATIVE_MASONRY_PERSIST_REQUEST_API_VERSION_V1:'1.0.0';
export interface NativeMasonryPersistRequestV1 {
 readonly schema:typeof NATIVE_MASONRY_PERSIST_REQUEST_SCHEMA_V1;
 readonly apiVersion:typeof NATIVE_MASONRY_PERSIST_REQUEST_API_VERSION_V1;
 readonly order:readonly (string|number)[];
}
export declare function createNativeMasonryPersistRequestV1(order:readonly (string|number)[]):NativeMasonryPersistRequestV1;
export interface NativeMasonryPersistEventsV1 {
 addEventListener(type:'masonry-persist-requested',listener:(event:CustomEvent<NativeMasonryPersistRequestV1>)=>void,options?:boolean|AddEventListenerOptions):void;
}
