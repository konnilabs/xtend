# x-masonry

x-masonry is a public XTend component reference for third-party developers who need to embed the component without private project context.

## What it solves

x-masonry shapes visible layout or media. Prefer attributes, slots and tokens over DOM rewrites so responsive layout and rendering measurements stay predictable. The component is loaded from `components/xmasonry.js`, declared through `components/manifest.json` and typed through `components/xmasonry.d.ts`. That makes the article a practical contract: a host can see which attributes are safe, which events can be listened to, which methods are callable and which CSS hooks are intended for customization.

Use this page when you are integrating XTend into a product shell, a micro frontend, a CMS-rendered page or an RMT-authored surface. It focuses on the public surface instead of internal implementation details, so it is suitable for teams that only consume the package.

## When to use it

Use `x-masonry` when you need the behavior described by its `display` profile and want a local Web Component that follows XTend theming, accessibility and scheduling conventions. It is especially useful when the host must stay framework-neutral, keep component code local and avoid CDN dependencies.

Third-party teams should prefer the documented attributes, slots, events and methods before wrapping the component. Wrappers are fine for product conventions, but the wrapper should pass through the public API instead of reaching into the shadow DOM.

## Avoid when

Avoid `x-masonry` when you need behavior that is not represented by the documented API, or when your host cannot load `xtend-loader.js` and `components/manifest.json`. Do not depend on private class names, generated internal nodes or unlisted state keys. If you need a design variant, use tokens, CSS parts or slots before forking the runtime file.

## Load and register

Load the XTend loader once per page. The loader reads the local manifest and resolves `x-masonry` to `./xmasonry.js`. Keep the manifest URL same-origin unless your security policy explicitly allows another source.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-masonry id="demo-xmasonry"
  columns="demo"
  gap="demo"
  save-positions="demo">
  x-masonry content
</x-masonry>
```

## Examples

The integration example shows the host-side pattern: query the element, listen to the first public event when one exists and call a public method only after the element has been upgraded. This keeps hydration and RMT materialization predictable.

```js
const component = document.querySelector('x-masonry');
component.addEventListener('masonry-layout', (event) => {
  console.log('masonry-layout', event.detail);
});
if ('snapshot' in component) {
  component.snapshot();
}
```

For production screens, keep IDs stable when state keys or diagnostics include `<id>`. Stable IDs make event logs, RMT schedules and browser tests easier to compare across deployments.

## API reference

Attributes:
- `columns`
- `gap`
- `save-positions`

Events:
- `masonry-layout`

Methods:
- `snapshot()`

Slots:
- No named slots; use the default content path when the component renders children.

CSS parts:
- `root`
- `grid`
- `toggle-icon`
- `control`
- `icon`

CSS custom properties:
- `--masonry-reserved-block-size`
- `--xtend-layout-reserved-block-size`
- `--masonry-columns`
- `--masonry-gap`
- `--xtend-layout-gap`
- `--card-bg`
- `--xtend-layout-surface`
- `--card-border`
- `--xtend-layout-border-color`
- `--card-padding`
- `--xtend-layout-spacing`
- `--card-shadow`
- `--xtend-layout-elevation`
- `--card-shadow-hover`
- `--xtend-layout-elevation-hover`
- `--border-radius`

## Integration notes

- UX profile: `xtend.component.layout-display-media-ux-profile.v1`.
- State key: `xmasonry-state-<id>`.
- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.

RMT Hosts should treat the component as a Custom Element boundary: pass attributes as component props, bind DOM events to commands and keep scheduling metadata outside the component. Plain HTML hosts can use the same attributes and events without an RMT compiler.

Theming should flow through XTend design tokens first. CSS parts are intended for targeted skinning of exposed controls, while CSS custom properties are better for broader color, spacing, radius and motion changes. Accessibility hooks such as labels, live regions and focus handling should be preserved when composing the component.

## Troubleshooting

- If `x-masonry` stays unupgraded, confirm that `xtend-loader.js` loaded and that `components/manifest.json` contains `x-masonry`.
- If events are missing, listen after `customElements.whenDefined('x-masonry')` and check that the interaction is not disabled or blocked by validation.
- If styling does not apply, prefer documented CSS variables and parts; shadow DOM internals are intentionally not stable.
- If an RMT host renders stale state, check the state key and schedule records listed above before changing component code.

## Next steps

- [Component development](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)


## Native RMTX integration (profile 8)

`x-masonry` has the **ui** role in the managed catalog. Values and events remain bound to the actual Surface owner and its generation.

| Area | Admitted members |
| --- | --- |
| Attributes | `columns`, `gap`, `save-positions` |
| Properties | `items`, `order`, `collapsed` |
| Events | `masonry-layout`, `masonry-change-requested`, `masonry-persist-requested` |
| Commands | `snapshot` |
| Slots | `default` |
| Host capabilities | `component.snapshot`, `layout.measure`, `layout.bind` |

Fragment inside an `RMT.View` with an actual managed host:

```rmtx-fragment
<RMT.Component tag="x-masonry" ref="view" attributes={{ columns: '2', gap: '1rem' }} properties={{ items: [] }} />
```

Controlled fields: `items`, `order`, `collapsed`. See [native RMTX components](../rmtx-native-components.md) for host requirements and a complete example.
