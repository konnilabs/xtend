// SPDX-License-Identifier: Apache-2.0
export const NATIVE_OWNED_IO_API_VERSION: '1.0.0';
export const NATIVE_OWNED_IO_RESOURCE_KIND: 'native-owned-io-v1';
export const NATIVE_OWNED_IO_REQUEST_SCHEMA: 'xtend.maraca.native-owned-io-request.v1';
export const NATIVE_OWNED_IO_HOST_RESULT_SCHEMA: 'xtend.maraca.native-owned-io-host-result.v1';
export type NativeOwnedIOJSON = null | boolean | number | string | readonly NativeOwnedIOJSON[] | {readonly [key: string]: NativeOwnedIOJSON};
export interface NativeOwnedIOOwner {readonly documentId: string; readonly surfaceId: string; readonly controllerId?: string; readonly generation: number}
export interface NativeOwnedIOOrigin {
  readonly schema: 'xtend.rmt.native-intent-origin.v1'; readonly apiVersion: '1.0.0'; readonly tag: string;
  readonly event: string; readonly eventId: string; readonly action: string;
  readonly owner: NativeOwnedIOOwner; readonly ref: string; readonly keys: readonly (string | number)[];
}
export interface NativeOwnedIOLease {
  readonly element: object; readonly owner: NativeOwnedIOOwner; readonly ref: string; readonly keys: readonly (string | number)[];
  readonly signal: AbortSignal; isCurrent(): boolean; isActive(): boolean;
}
export interface NativeOwnedIOContext {
  readonly owner: NativeOwnedIOOwner; readonly ref: string; readonly keys: readonly (string | number)[];
  isCurrent(): boolean; isActive(): boolean;
}
export interface NativeOwnedIOOriginPort {
  readonly schema: 'xtend.rmt.native-intent-origin-port.v1'; readonly apiVersion: '1.0.0';
  claim(origin: unknown, lease: NativeOwnedIOLease, action: string): object | null;
  read(claim: object): NativeOwnedIOOrigin | null; isCurrent(claim: object): boolean;
  /** Original validated event DTO from the private claim; required for resource-bound operation admission. */
  readEventPayload?(claim: object): NativeOwnedIOJSON | null;
  complete(claim: object, event: 'after-navigate' | 'writer:save' | 'writer:export', detail: NativeOwnedIOJSON): boolean;
}
export type NativeOwnedIOOperation = 'navigation' | 'writer.save' | 'writer.export'|'media.picture-in-picture'|'media.fullscreen'|'media.caption' | 'file.download';
export interface NativeOwnedIORequest {
  readonly schema: 'xtend.maraca.native-owned-io-request.v1'; readonly apiVersion: '1.0.0';
  readonly id: string; readonly operation: NativeOwnedIOOperation; readonly action: string; readonly effectId: string;
  readonly origin: NativeOwnedIOOrigin; readonly signal: AbortSignal; isCurrent(): boolean;
}
/** A transport DTO is accepted only as the result of the coordinator's actual observed callback. */
export interface NativeOwnedIOHostResult {
  readonly schema: 'xtend.maraca.native-owned-io-host-result.v1'; readonly apiVersion: '1.0.0'; readonly status: 'success';
  readonly requestId: string; readonly operation: NativeOwnedIOOperation; readonly detail: NativeOwnedIOJSON;
}
declare const ticketBrand: unique symbol;
declare const completionBrand: unique symbol;
export interface NativeOwnedIOTicket {readonly [ticketBrand]: true}
export interface NativeOwnedIOActionCompletion<T = unknown> {readonly [completionBrand]: T}
export interface NativeOwnedIOCompletion {
  readonly schema: 'xtend.maraca.native-owned-io-completion.v1'; readonly apiVersion: '1.0.0';
  readonly status: 'confirmed' | 'delegated' | 'unconfirmed' | 'no-effect' | 'ambiguous' | 'duplicate';
  readonly confirmed: readonly ('after-navigate' | 'writer:save' | 'writer:export')[];
}
export interface NativeOwnedIOCoordinator {
  readonly apiVersion: '1.0.0';
  capture(input: {action: string; payload: NativeOwnedIOJSON; lease: NativeOwnedIOLease; origin: unknown}): NativeOwnedIOTicket | null;
  /** Calls operation once. An unrelated but declared effect receives no I/O request. */
  observe<T>(ticket: NativeOwnedIOTicket, compiledEffect: NativeOwnedIOJSON, operation: (request: NativeOwnedIORequest | undefined) => T | PromiseLike<T>, context?: {readonly signal?: AbortSignal; isCurrent?(): boolean}): Promise<T>;
  observeAction<T>(ticket: NativeOwnedIOTicket, operation: () => T | PromiseLike<T>): Promise<NativeOwnedIOActionCompletion<T>>;
  complete(ticket: NativeOwnedIOTicket, completion: NativeOwnedIOActionCompletion): NativeOwnedIOCompletion;
  unwrapActionCompletion<T>(completion: NativeOwnedIOActionCompletion<T>): T;
  dispose(): void;
}
/** Importable under Node SSR; this helper performs no network, navigation, or file operations. */
export function createNativeOwnedIOCoordinator(options: {
  artifact: object; originPort: NativeOwnedIOOriginPort; resolveManagedContext(element: object): NativeOwnedIOContext | null;
  /** Optional trusted Surface resolver. Without it the exact local Surface ID is required. */
  verifyBinding?(origin: NativeOwnedIOOrigin, lease: NativeOwnedIOLease): boolean;
  /** Trusted current scoped-Surface owner proof; defaults to exact captured owner equality. */
  verifyResourceOwner?(resource: Readonly<{id:string;kind:'native-owned-io-v1';owner:string;source:null;importId:'';dispose:null;adapter:null}>, origin: NativeOwnedIOOrigin, lease: NativeOwnedIOLease): boolean;
  onError?(error: unknown): void;
}): NativeOwnedIOCoordinator;
