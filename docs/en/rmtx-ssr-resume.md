# RMTX SSR and resume

XTend 0.9.1 supports native RMTX content and React/Vue providers with CSR and synchronous Node SSR. This SSR path has its own build and browser entry. A successful CSR build does not verify SSR, and a visible fresh mount does not prove adoption of existing DOM nodes.

## Build and server entry

Use `buildMaracaRmtxSSRBundleAsync` for the explicit SSR build. It requires production, `lazy:none`, strict Kernel and strict orchestration. The Node call receives the successful inner `result.build`, a fresh trusted document root, actual Fabric ports and the configured signer. The generated browser export is `createXtendRmtxSSR`.

```js
const { buildMaracaRmtxSSRBundleAsync } = require('@ccslabs/xtend-maraca');
const input = {
  source: 'app.rmtx', sourceSyntax: 'rmtx', rmtxSyntaxVersion: '8.0.0',
  profile: 'production', lazy: 'none', orchestration: 'strict', kernel: 'strict',
  hydration: 'off', validation: 'off', transitions: 'off', out: 'dist-ssr'
};
const result = await buildMaracaRmtxSSRBundleAsync({
  schema: 'xtend.maraca.rmtx-ssr-build-options.v1', input
}, { rootDir });
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
```

## Render and browser handoff

The host supplies a fresh DOM document and root for each request. `fabric` is the actual Fabric instance; `sign` signs canonical response bytes with the server key. Never send that key to the browser. Provider projects additionally supply their admitted `xtensions` grants and exactly one peer loader. The executable React/Vue project in `docs/examples/xtensions` supplies the source and pinned interfaces for such a build.

```js
const { renderMaracaXTensionSSR } = require('@ccslabs/xtend-maraca/xtension-composition');
const response = await renderMaracaXTensionSSR({
  schema: 'xtend.maraca.xtension-ssr-render-options.v3',
  build: result.build, documentTarget, root, fabric,
  generation: requestId, expiresInMs: 60000, sign,
  xtensions: providerOptions // omit for native-only content
});
// Deliver response.html and its response.snapshot as one request-bound handoff.
```

Load the generated browser entry from this SSR build. Insert the server HTML before boot. `verify` verifies the canonical snapshot signature using a trusted public key; the browser receives neither signing authority nor untrusted provider grants from snapshot data.

```js
import { createXtendRmtxSSR } from './dist-ssr/xtend.maraca.mjs';
const app = createXtendRmtxSSR();
await app.boot({
  root, fabric,
  xtensions: {
    ...browserProviderOptions, // trusted grants and one peer loader, or grants:{} for native-only
    ssr: { schema: 'xtend.maraca.xtension-ssr-options.v3', mode: 'client', snapshot, verify }
  }
});
// On route teardown: await app.dispose().
```

## Restore before adoption and replay

The browser checks signature, expiry, source/project identity, composition pins, state, hosts and shell. The actual Model owner restores state and computes selectors before surface and provider work. The renderer adopts native Light DOM; React/Vue adopt their exclusive containers. Only then does the fully validated provider-intent batch replay.

SSR wire 3, resume API 4, composition port 11 and plan runtime 18 belong to this separate contract. Native Source6/7/8 SSR modules have separate API1 entries. Earlier CSR modules retain their exports and versions.

## Fallback, assets and cancellation

The default is `reject`. Explicit `mount` fallback may replace a divergent framework subtree only when identity is otherwise valid and reports `fallback-mounted`. Invalid signatures or owners do not permit successful fallback. Cancellation revokes waiting continuations and ownership rights.

External assets with actual `import.meta` require the configured entry URL `moduleBaseURL`. Do not infer it from a file path. The server rechecks captured JavaScript module bytes; complete asset integrity remains an additional deployment check.

## Limits

Native SSR creates Light DOM and managed host shells; Shadow DOM initialization and resource activation remain client-side. Portable RMTX PHP pages, streaming, additional frameworks, cross-ownership portals and universal native DOM event replay are outside this profile. Use [Node/Laravel Pages](./ssr-pages.md) for existing portable pages and [XTensions authoring](./xtensions-authoring-guide.md) for providers.
