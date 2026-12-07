# x-button

x-button is a public XTend component reference for third-party developers who need to embed the component without private project context.

## What it solves

x-button is classified as interactive. Use the documented attributes, events and methods as the stable contract. The component is loaded from `components/xbutton.js`, declared through `components/manifest.json` and typed through `components/xbutton.d.ts`. That makes the article a practical contract: a host can see which attributes are safe, which events can be listened to, which methods are callable and which CSS hooks are intended for customization.

Use this page when you are integrating XTend into a product shell, a micro frontend, a CMS-rendered page or an RMT-authored surface. It focuses on the public surface instead of internal implementation details, so it is suitable for teams that only consume the package.

## When to use it

Use `x-button` when you need the behavior described by its `interactive` profile and want a local Web Component that follows XTend theming, accessibility and scheduling conventions. It is especially useful when the host must stay framework-neutral, keep component code local and avoid CDN dependencies.

Third-party teams should prefer the documented attributes, slots, events and methods before wrapping the component. Wrappers are fine for product conventions, but the wrapper should pass through the public API instead of reaching into the shadow DOM.

## Avoid when

Avoid `x-button` when you need behavior that is not represented by the documented API, or when your host cannot load `xtend-loader.js` and `components/manifest.json`. Do not depend on private class names, generated internal nodes or unlisted state keys. If you need a design variant, use tokens, CSS parts or slots before forking the runtime file.

## Load and register

Load the XTend loader once per page. The loader reads the local manifest and resolves `x-button` to `./xbutton.js`. Keep the manifest URL same-origin unless your security policy explicitly allows another source.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-button id="demo-xbutton"
  disabled
  label="Demo"
  variant="primary"
  size="large">
  x-button content
</x-button>
```

## Examples

The integration example shows the host-side pattern: query the element, listen to the first public event when one exists and call a public method only after the element has been upgraded. This keeps hydration and RMT materialization predictable.

```js
const component = document.querySelector('x-button');
component.addEventListener('loading-start', (event) => {
  console.log('loading-start', event.detail);
});
if ('getPerformanceBudget' in component) {
  component.getPerformanceBudget();
}
```

For production screens, keep IDs stable when state keys or diagnostics include `<id>`. Stable IDs make event logs, RMT schedules and browser tests easier to compare across deployments.

## API reference

Attributes:
- `disabled`
- `label`
- `data-label`
- `variant`
- `size`
- `icon`
- `icon-name`
- `icon-pack`
- `loading`
- `overlay`
- `aria-label`
- `aria-busy`

Events:
- `loading-start`
- `loading-end`
- `click`
- `focus`
- `blur`
- `button-interaction`
- `button-performance-measured`
- `xtend-command`

Methods:
- `getPerformanceBudget()`
- `getInteractionBudget()`
- `snapshotPerformance()`
- `setLoading(loading: boolean, options?: { sync?: boolean })`

Slots:
- `default`

CSS parts:
- `button`
- `icon`
- `label`
- `label-fallback`
- `spinner`

CSS custom properties:
- `--xtend-button-surface`
- `--xtend-surface-control`
- `--xtend-surface-panel`
- `--xtend-surface-muted`
- `--xtend-button-text`
- `--button-text-color`
- `--xtend-text-primary`
- `--xtend-text`
- `--xtend-button-primary-surface`
- `--xtend-color-action`
- `--xtend-color-primary`
- `--xtend-button-primary-text`
- `--xtend-text-on-action`
- `--xtend-color-accent`
- `--xtend-button-secondary-surface`
- `--xtend-surface-inset`

## Integration notes

- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.
- RMT schedules: `component.visible.mount`, `component.visible.hydrate`, `ui.user-blocking.interaction`, `a11y.user-blocking.preference`, `diagnostics.snapshot`.

RMT Hosts should treat the component as a Custom Element boundary: pass attributes as component props, bind DOM events to commands and keep scheduling metadata outside the component. Plain HTML hosts can use the same attributes and events without an RMT compiler.

Theming should flow through XTend design tokens first. CSS parts are intended for targeted skinning of exposed controls, while CSS custom properties are better for broader color, spacing, radius and motion changes. Accessibility hooks such as labels, live regions and focus handling should be preserved when composing the component.

## Troubleshooting

- If `x-button` stays unupgraded, confirm that `xtend-loader.js` loaded and that `components/manifest.json` contains `x-button`.
- If events are missing, listen after `customElements.whenDefined('x-button')` and check that the interaction is not disabled or blocked by validation.
- If styling does not apply, prefer documented CSS variables and parts; shadow DOM internals are intentionally not stable.
- If an RMT host renders stale state, check the state key and schedule records listed above before changing component code.

## Next steps

- [Component development](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)

## Icon input safety and updates

Prefer `icon-name` and `icon-pack` for local icons. Legacy `icon` SVG strings use the same geometry allowlist as XIcon; they cannot provide arbitrary HTML, event handlers or external SVG resources. Root presentation attributes such as `fill` and `stroke` remain supported. Legacy image URLs are assigned to a native image element rather than interpolated into HTML. Executable schemes and non-image data URLs are rejected.

The button shell uses native DOM construction. Icon selection is synchronous; unrelated label, variant or busy updates preserve the existing icon, native control and default slot. No delayed icon import may replace a newer selection. Label attributes remain literal text. Public parts, slots, events and RMT command contracts are unchanged.


## Native RMTX integration (profile 8)

`x-button` has the **ui** role in the managed catalog. Values and events remain bound to the actual Surface owner and its generation.

| Area | Admitted members |
| --- | --- |
| Attributes | `label`, `data-label`, `text`, `variant`, `size`, `icon`, `icon-name`, `icon-pack`, `aria-label`, `aria-busy`, `disabled`, `loading`, `overlay` |
| Properties | `title` |
| Events | `loading-start`, `loading-end`, `click`, `focus`, `blur`, `button-interaction` |
| Commands | `focus`, `setLoading` |
| Slots | `default` |
| Host capabilities | `component.command`, `focus.request`, `resource.icon` |

Fragment inside an `RMT.View` with an actual managed host:

```rmtx-fragment
<RMT.Component tag="x-button" ref="view" attributes={{ label: 'Save', variant: 'primary' }} />
```

Controlled fields: `disabled`, `loading`. See [native RMTX components](../rmtx-native-components.md) for host requirements and a complete example.
