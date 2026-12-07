# x-icon

x-icon is a public XTend component reference for third-party developers who need to embed the component without private project context.

## What it solves

x-icon shapes visible layout or media. Prefer attributes, slots and tokens over DOM rewrites so responsive layout and rendering measurements stay predictable. The component is loaded from `components/xicon.js`, declared through `components/manifest.json` and typed through `components/xicon.d.ts`. That makes the article a practical contract: a host can see which attributes are safe, which events can be listened to, which methods are callable and which CSS hooks are intended for customization.

Use this page when you are integrating XTend into a product shell, a micro frontend, a CMS-rendered page or an RMT-authored surface. It focuses on the public surface instead of internal implementation details, so it is suitable for teams that only consume the package.

## When to use it

Use `x-icon` when you need the behavior described by its `display, iconography` profile and want a local Web Component that follows XTend theming, accessibility and scheduling conventions. It is especially useful when the host must stay framework-neutral, keep component code local and avoid CDN dependencies.

Third-party teams should prefer the documented attributes, slots, events and methods before wrapping the component. Wrappers are fine for product conventions, but the wrapper should pass through the public API instead of reaching into the shadow DOM.

## Avoid when

Avoid `x-icon` when you need behavior that is not represented by the documented API, or when your host cannot load `xtend-loader.js` and `components/manifest.json`. Do not depend on private class names, generated internal nodes or unlisted state keys. If you need a design variant, use tokens, CSS parts or slots before forking the runtime file.

## Load and register

Load the XTend loader once per page. The loader reads the local manifest and resolves `x-icon` to `./xicon.js`. Keep the manifest URL same-origin unless your security policy explicitly allows another source.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-icon id="demo-xicon"
  name="demo"
  pack="demo"
  src="/docs/assets/rmt-stack-topography.svg"
  label="Demo">
  x-icon content
</x-icon>
```

## Examples

The integration example shows the host-side pattern: query the element, listen to the first public event when one exists and call a public method only after the element has been upgraded. This keeps hydration and RMT materialization predictable.

```js
const component = document.querySelector('x-icon');
component.addEventListener('icon-ready', (event) => {
  console.log('icon-ready', event.detail);
});
if ('snapshot' in component) {
  component.snapshot();
}
```

For production screens, keep IDs stable when state keys or diagnostics include `<id>`. Stable IDs make event logs, RMT schedules and browser tests easier to compare across deployments.

## API reference

Attributes:
- `name`
- `pack`
- `src`
- `label`
- `size`
- `stroke-width`
- `color`
- `decorative`

Events:
- `icon-ready`
- `icon-missing`
- `icon-pack-registered`

Methods:
- `snapshot()`

Slots:
- No named slots; use the default content path when the component renders children.

CSS parts:
- `root`

CSS custom properties:
- `--xtend-icon-size`
- `--xtend-icon-color`
- `--xtend-icon-stroke-width`

## Integration notes

- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.
- RMT schedules: `component.visible.mount`, `component.visible.hydrate`, `diagnostics.snapshot`.

RMT Hosts should treat the component as a Custom Element boundary: pass attributes as component props, bind DOM events to commands and keep scheduling metadata outside the component. Plain HTML hosts can use the same attributes and events without an RMT compiler.

Theming should flow through XTend design tokens first. CSS parts are intended for targeted skinning of exposed controls, while CSS custom properties are better for broader color, spacing, radius and motion changes. Accessibility hooks such as labels, live regions and focus handling should be preserved when composing the component.

## Troubleshooting

- If `x-icon` stays unupgraded, confirm that `xtend-loader.js` loaded and that `components/manifest.json` contains `x-icon`.
- If events are missing, listen after `customElements.whenDefined('x-icon')` and check that the interaction is not disabled or blocked by validation.
- If styling does not apply, prefer documented CSS variables and parts; shadow DOM internals are intentionally not stable.
- If an RMT host renders stale state, check the state key and schedule records listed above before changing component code.

## Next steps

- [Component development](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)

## Native icon materialization

The private shadow shell is constructed with DOM APIs. No `innerHTML` setter is used. Pack SVG strings are parsed as inert XML and rebuilt from supported geometry and attributes; script, event handlers, embedded HTML, external image nodes, DTDs and external paint URLs are not materialized. URL icons use a native image element and reject executable schemes and non-image data URLs. Prefer node-based local packs to avoid parsing entirely.

Maraca still owns the host view and state through the existing RMT contract. This component change does not introduce another renderer or router. The internal icon root remains stable across updates.


## Native RMTX integration (profile 8)

`x-icon` has the **ui** role in the managed catalog. Values and events remain bound to the actual Surface owner and its generation.

| Area | Admitted members |
| --- | --- |
| Attributes | `name`, `pack`, `src`, `label`, `size`, `stroke-width`, `color`, `decorative` |
| Properties | `name` |
| Events | `icon-ready`, `icon-missing`, `icon-pack-registered` |
| Commands | `snapshot`, `setIcon` |
| Slots | — |
| Host capabilities | `component.snapshot`, `resource.icon` |

Fragment inside an `RMT.View` with an actual managed host:

```rmtx-fragment
<RMT.Component tag="x-icon" ref="view" attributes={{ name: 'home', pack: 'core', label: 'Home' }} />
```

Controlled fields: —. See [native RMTX components](../rmtx-native-components.md) for host requirements and a complete example.
