# x-writer

x-writer is a public XTend component reference for third-party developers who need to embed the component without private project context.

## What it solves

x-writer is a form-oriented component. Treat validation events, form-associated state and disabled or required attributes as part of the public integration surface. The component is loaded from `components/xwriter.js`, declared through `components/manifest.json` and typed through `components/xwriter.d.ts`. That makes the article a practical contract: a host can see which attributes are safe, which events can be listened to, which methods are callable and which CSS hooks are intended for customization.

Use this page when you are integrating XTend into a product shell, a micro frontend, a CMS-rendered page or an RMT-authored surface. It focuses on the public surface instead of internal implementation details, so it is suitable for teams that only consume the package.

## When to use it

Use `x-writer` when you need the behavior described by its `form, stateful` profile and want a local Web Component that follows XTend theming, accessibility and scheduling conventions. It is especially useful when the host must stay framework-neutral, keep component code local and avoid CDN dependencies.

Third-party teams should prefer the documented attributes, slots, events and methods before wrapping the component. Wrappers are fine for product conventions, but the wrapper should pass through the public API instead of reaching into the shadow DOM.

## Avoid when

Avoid `x-writer` when you need behavior that is not represented by the documented API, or when your host cannot load `xtend-loader.js` and `components/manifest.json`. Do not depend on private class names, generated internal nodes or unlisted state keys. If you need a design variant, use tokens, CSS parts or slots before forking the runtime file.

## Load and register

Load the XTend loader once per page. The loader reads the local manifest and resolves `x-writer` to `./xwriter.js`. Keep the manifest URL same-origin unless your security policy explicitly allows another source.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-writer id="demo-xwriter"
  storage-key="demo"
  api="demo"
  method="demo"
  autosave="demo">
  <span slot="label">Demo label</span>
  <span slot="hint">Helpful context</span>
  <span slot="error">Validation message</span>
</x-writer>
```

## Examples

The integration example shows the host-side pattern: query the element, listen to the first public event when one exists and call a public method only after the element has been upgraded. This keeps hydration and RMT materialization predictable.

```js
const component = document.querySelector('x-writer');
component.addEventListener('writer:change', (event) => {
  console.log('writer:change', event.detail);
});
if ('getHTML' in component) {
  component.getHTML();
}
```

For production screens, keep IDs stable when state keys or diagnostics include `<id>`. Stable IDs make event logs, RMT schedules and browser tests easier to compare across deployments.

## API reference

Attributes:
- `storage-key`
- `api`
- `method`
- `autosave`

Events:
- `writer:change`
- `writer:save`
- `writer:error`
- `writer:autosave`
- `writer:export`

Methods:
- `getHTML()`
- `getText()`
- `getMarkdown()`
- `reset()`
- `focus()`
- `exportMarkdown()`
- `exportHTML()`
- `save(isAutosave?: boolean)`

Slots:
- `label`
- `hint`
- `error`

CSS parts:
- No public CSS parts detected in the current runtime.

CSS custom properties:
- `--form-background`
- `--text-color`
- `--primary-color`
- `--editor-bg`

## Integration notes

- UX profile: `xtend.component.form-control-ux-profile.v1`.
- State key: `xwriter-content`.
- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.
- RMT schedules: `component.visible.mount`, `component.idle.hydrate`, `ui.user-blocking.input`, `a11y.announce`, `diagnostics.snapshot`.

RMT Hosts should treat the component as a Custom Element boundary: pass attributes as component props, bind DOM events to commands and keep scheduling metadata outside the component. Plain HTML hosts can use the same attributes and events without an RMT compiler.

Theming should flow through XTend design tokens first. CSS parts are intended for targeted skinning of exposed controls, while CSS custom properties are better for broader color, spacing, radius and motion changes. Accessibility hooks such as labels, live regions and focus handling should be preserved when composing the component.

## Troubleshooting

- If `x-writer` stays unupgraded, confirm that `xtend-loader.js` loaded and that `components/manifest.json` contains `x-writer`.
- If events are missing, listen after `customElements.whenDefined('x-writer')` and check that the interaction is not disabled or blocked by validation.
- If styling does not apply, prefer documented CSS variables and parts; shadow DOM internals are intentionally not stable.
- If an RMT host renders stale state, check the state key and schedule records listed above before changing component code.

## Next steps

- [Component development](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)


## Native RMTX integration (profile 8)

`x-writer` has the **ui** role in the managed catalog. Values and events remain bound to the actual Surface owner and its generation.

| Area | Admitted members |
| --- | --- |
| Attributes | — |
| Properties | `value` |
| Events | `writer:change`, `writer:save`, `writer:error`, `writer:autosave`, `writer:export`, `writer:link-requested` |
| Commands | `focus`, `reset`, `save`, `exportHTML`, `exportMarkdown`, `getHTML`, `getText`, `getMarkdown` |
| Slots | — |
| Host capabilities | `component.command`, `component.snapshot`, `focus.request`, `html.sanitize`, `writer.export`, `writer.markdown`, `writer.save`, `writer.storage`, `resource.image` |

Fragment inside an `RMT.View` with an actual managed host:

```rmtx-fragment
<RMT.Component tag="x-writer" ref="view" properties={{ value: 'Draft text' }} />
```

Controlled fields: `value`. See [native RMTX components](../rmtx-native-components.md) for host requirements and a complete example.
