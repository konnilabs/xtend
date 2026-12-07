# Quick Start Guide

Start with named ESM imports, use XTend Classic for buildless HTML, and choose Maraca when delivery requirements call for a compiled RMT app.

## What it covers

This article is written for developers who want to use XTend productively without internal project knowledge.

## Public building blocks

- Local development without a CDN.
- Bilingual documentation.
- Stable public entry points.
- The package-root ESM Registry for browser, bundler and SSR applications.
- XTend Classic as the supported HTML-/JavaScript-first delivery path.
- Maraca as the parallel compiled path for RMT, SSR/hydration, PWA output, and build evidence.
## Minimal ESM app

```js
import { readyXTend, schedule, render, createApp } from '@ccslabs/xtend';

await readyXTend();
const app = createApp();
schedule(() => render(document.querySelector('#app'), {
  type: 'element',
  tag: 'h1',
  children: [{ type: 'text', text: 'Hello XTend' }]
}));
```

The package-root import is side-effect controlled: it does not boot the Classic loader. See the [ESM Registry](./esm-registry.md) for lifecycle configuration, SSR and the complete alias table.

## Minimal Classic HTML

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-section label="Quick Start">
  <h1>Hello XTend</h1>
  <x-button variant="primary">Start</x-button>
</x-section>
```

## Recommended workflow

Use the ESM Registry when your app already has a JavaScript or TypeScript module graph. Run the local server with `npm run dev:local` and use XTend Classic when the host should remain buildless and HTML-first. Choose [XTend Maraca](./xtend-maraca.md) when `.rmt` source should become an optimized ESM bundle with SSR/hydration, PWA policy, or auditable build evidence—not merely because the page grows.

## Check RMT

```bash
xt rmt lint app.rmt
xt rmt lint app.rmt --json
xt rmt lint app.rmt --agent
node tools/rmt-language-server/server.js
```

Use the `rmt-app` snippet when you start a new shell file in your editor.
After that, [RMT Linter](./rmt-linter.md) and
[RMT Language Server](./rmt-language-server.md) provide diagnostics,
completion and Code Actions.

For server-side rendering, use the [RMT Node SSR Adapter](./rmt-node-ssr-adapter.md)
or the [RMT PHP/Laravel SSR Adapter](./rmt-php-ssr-adapter.md).

## Next steps

- [About XTend](./about.md)
- [ESM Registry](./esm-registry.md)
- [XTend Classic](./xtend-classic.md)
- [XTend Maraca](./xtend-maraca.md)
- [Maraca Orchestration](./xtend-maraca-orchestration.md)
- [Enterprise Adoption](./enterprise-adoption.md)

## 0.8.0: local Maraca app and page hosts

Packages require Node >=24. In a framework checkout, the native example runs through a local HTTP server without SSR or resumability:

```sh
node xtend-builder/bin/xt maraca build demos/xtendrmt/maraca-fastpass/app.rmt --out .xtend-build/maraca/fastpass --orchestration strict --kernel strict --hydration auto --css external
node xtend-builder/bin/xt serve --root .xtend-build/maraca/fastpass
```

[FastPass](./maraca-fastpass-abort-boundary.md) prioritizes shell actions. For server-rendered pages, forms and persistent layouts, use the [Node/Laravel page runtime](./ssr-pages.md). When upgrading, read the [0.8 migration](./rmt-kernel-0-8-migration.md) and rebuild existing bundles.


## RMTX in XTend 0.9.1

New declarative applications can start with the RMTX scaffold and source profile 8. The HTML/ESM examples on this page remain separate delivery paths.

[RMTX Quick Start](./rmtx-quick-start.md) · [RMT Playground](./learn-rmt-playground.md)
