import type {NativeComponentMetadataV2} from './native-component-contract-v2';
export interface ManagedNativeOwner {readonly documentId:string;readonly surfaceId:string;readonly controllerId?:string;readonly generation:number}
export interface ManagedNativeLease {readonly element:HTMLElement;readonly owner:ManagedNativeOwner;readonly ref:string;readonly keys:readonly (string|number)[];readonly handle:string;readonly signal:AbortSignal;isCurrent():boolean;isAlive():boolean;isActive():boolean;resolveFile(handle:string):File}
export declare const NATIVE_COMPONENT_INTENT_ORIGIN_API_VERSION:'1.0.0';
export interface NativeComponentIntentOriginV1 {
 readonly schema:'xtend.rmt.native-intent-origin.v1';readonly apiVersion:'1.0.0';
 readonly tag:string;readonly event:string;readonly eventId:string;readonly action:string;
 readonly owner:ManagedNativeOwner;readonly ref:string;readonly keys:readonly (string|number)[];
}
export interface NativeComponentIntentOriginPortV1 {
 readonly schema:'xtend.rmt.native-intent-origin-port.v1';readonly apiVersion:'1.0.0';
 claim(origin:unknown,lease:ManagedNativeLease,action:string):object|null;
 read(claim:object):NativeComponentIntentOriginV1|null;
  readEventPayload?(claim: object): Readonly<{detail:Readonly<Record<string,unknown>>}> | null;
 isCurrent(claim:object):boolean;
 complete(claim:object,event:'after-navigate'|'writer:save'|'writer:export',detail:unknown):boolean;
}
export declare const NATIVE_COMPONENT_INTENT_ORIGIN_PORT_V1:NativeComponentIntentOriginPortV1;
export interface ManagedNativePorts {
  dispatchValidatedIntentWithOriginV1?(action:string,payload:unknown,lease:ManagedNativeLease,origin:NativeComponentIntentOriginV1):unknown;

  isNativeEventEnabled?(eventId:string,lease:ManagedNativeLease):boolean;
  verifyNativeTerminalReceipt?(command:string,rawResult:unknown,lease:ManagedNativeLease):boolean;
  dispatch?(capability:string,args:unknown,lease:ManagedNativeLease):unknown;
  dispatchValidatedIntent?(action:string,payload:unknown,lease:ManagedNativeLease):unknown;
  dispatchComponentCommand?(capability:string,operation:Readonly<{target:string;command:string;args:unknown;invoke():Promise<unknown>}>,lease:ManagedNativeLease):unknown;
  onError?(error:unknown,lease:ManagedNativeLease):void;
}
/** Lifetime and activity are deliberately separate. Model projection only requires lifetime. */
export declare const NATIVE_COMPONENT_PROJECTION_COMMIT_API_VERSION:'1.0.0';
export interface NativeComponentProjectionCommitPortV1 {
 readonly schema:'xtend.rmt.native-projection-commit-port.v1';readonly apiVersion:'1.0.0';
 subscribe(callback:(snapshot:Readonly<{attributes:Readonly<Record<string,unknown>>;properties:Readonly<Record<string,unknown>>}>)=>void):()=>void;
}
export declare const NATIVE_COMPONENT_INTENT_DISPATCH_RECEIPT_API_VERSION:'1.0.0';
/** Opaque proof from an actual allowed Dispatcher call; never a portable/Resume DTO. */
export interface NativeComponentIntentDispatchReceiptPortV1 {
 readonly schema:'xtend.rmt.native-intent-dispatch-receipt-port.v1';readonly apiVersion:'1.0.0';
 dispatch(event:string,payload:unknown):object|null;
 isCurrent(receipt:object):boolean;
 isProjectionOf(receipt:object):boolean;
 isSuccessful(receipt:object):boolean;
 whenSuccessful(receipt:object):Promise<boolean>;
}
/** Injected from the same producer module; a serialized claim cannot delimit a projection. */
export interface NativeComponentIntentDispatchReceiptProviderV1 {
 readonly schema:'xtend.rmt.native-intent-dispatch-receipt-provider.v1';readonly apiVersion:'1.0.0';
 capture(origin:unknown,lease:ManagedNativeLease,action:string):object|null;
 withProjection<T>(claim:object,operation:()=>T):T;
}
export declare const NATIVE_COMPONENT_INTENT_DISPATCH_RECEIPT_PORT_V1:NativeComponentIntentDispatchReceiptProviderV1;
export type NativeIntentDispatchReceiptPortV1=NativeComponentIntentDispatchReceiptPortV1;
export type NativeIntentDispatchReceiptProviderV1=NativeComponentIntentDispatchReceiptProviderV1;
export interface ManagedNativeContext {
 readonly projectionCommitPortV1?:NativeComponentProjectionCommitPortV1;
 readonly intentDispatchReceiptPortV1?:NativeComponentIntentDispatchReceiptPortV1;
 readonly apiVersion:'2.0.0';readonly tag:string;readonly owner:ManagedNativeOwner;readonly ref:string;readonly keys:readonly (string|number)[];
 readonly signal:AbortSignal;readonly activitySignal:AbortSignal;
 isCurrent():boolean;isAlive():boolean;isActive():boolean;isApplyingUpdate():boolean;acceptsEvent(event:string):boolean;
 emit(event:string,payload:unknown):boolean;request(capability:string,args?:unknown):unknown;
 captureFile(file:File):Readonly<{handle:string;name:string;type:string;size:number;lastModified:number}>;
 registerCommand(name:string,handler:(args:unknown,lease:ManagedNativeLease)=>unknown):()=>boolean;
 onCleanup(cleanup:()=>void):()=>boolean;
 registerActivityHooks(hooks:{resume():void;suspend():void}):()=>void;
 onActivation(callback:()=>void):()=>boolean;onDeactivation(callback:()=>void):()=>boolean;
 registerProjectionValidator(callback:(values:{attributes:Readonly<Record<string,unknown>>;properties:Readonly<Record<string,unknown>>})=>void):()=>boolean;
 onProjection(callback:(values:{attributes:Readonly<Record<string,unknown>>;properties:Readonly<Record<string,unknown>>})=>void):()=>boolean;
 connect():void;disconnect():void;
}

export declare const MANAGED_NATIVE_CONTEXT:unique symbol;
export declare const MANAGED_NATIVE_CLASS:unique symbol;
export declare function assertNativeComponentClass(constructor:CustomElementConstructor,descriptor:NativeComponentMetadataV2):CustomElementConstructor;
export declare function prepareNativeComponent(element:HTMLElement,options:{descriptor:NativeComponentMetadataV2;owner:ManagedNativeOwner;ref:string;keys?:readonly (string|number)[];ports?:ManagedNativePorts;signal?:AbortSignal;isCurrent:()=>boolean;isActive?:()=>boolean}):ManagedNativeContext;
export declare function resolveManagedComponent(element:HTMLElement):ManagedNativeContext|null;
export declare function updateNativeComponent(element:HTMLElement,input:{attributes?:Record<string,unknown>;properties?:Record<string,unknown>}):unknown;
export declare function bindNativeComponentEvents(element:HTMLElement,bindings:readonly {event:string;action:string;payload:Record<string,string|readonly string[]>;keyFields?:Record<string,number>;eventId?:string}[]):unknown;
export declare function dispatchNativeComponentCommand(request:{owner:ManagedNativeOwner;target:string;keys?:readonly (string|number)[];command:string;args?:unknown},ports?:ManagedNativePorts):Promise<unknown>;
export declare function suspendNativeComponent(element:HTMLElement):boolean;
export declare function resumeNativeComponent(element:HTMLElement):boolean;
export declare function disposeNativeComponent(element:HTMLElement):boolean;

export declare function synchronizeNativeComponentActivity(element:HTMLElement):boolean;
