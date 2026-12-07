# x-calendar

x-calendar is a public XTend component reference for third-party developers who need to embed the component without private project context.

## What it solves

x-calendar is a form-oriented component. Treat validation events, form-associated state and disabled or required attributes as part of the public integration surface. The component is loaded from `components/xcalendar.js`, declared through `components/manifest.json` and typed through `components/xcalendar.d.ts`. That makes the article a practical contract: a host can see which attributes are safe, which events can be listened to, which methods are callable and which CSS hooks are intended for customization.

Use this page when you are integrating XTend into a product shell, a micro frontend, a CMS-rendered page or an RMT-authored surface. It focuses on the public surface instead of internal implementation details, so it is suitable for teams that only consume the package.

## When to use it

Use `x-calendar` when you need the behavior described by its `form, interactive` profile and want a local Web Component that follows XTend theming, accessibility and scheduling conventions. It is especially useful when the host must stay framework-neutral, keep component code local and avoid CDN dependencies.

Third-party teams should prefer the documented attributes, slots, events and methods before wrapping the component. Wrappers are fine for product conventions, but the wrapper should pass through the public API instead of reaching into the shadow DOM.

## Avoid when

Avoid `x-calendar` when you need behavior that is not represented by the documented API, or when your host cannot load `xtend-loader.js` and `components/manifest.json`. Do not depend on private class names, generated internal nodes or unlisted state keys. If you need a design variant, use tokens, CSS parts or slots before forking the runtime file.

## Load and register

Load the XTend loader once per page. The loader reads the local manifest and resolves `x-calendar` to `./xcalendar.js`. Keep the manifest URL same-origin unless your security policy explicitly allows another source.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-calendar id="demo-xcalendar">
  <span slot="label">Demo label</span>
  <span slot="hint">Helpful context</span>
  <span slot="error">Validation message</span>
</x-calendar>
```

## Examples

The integration example shows the host-side pattern: query the element, listen to the first public event when one exists and call a public method only after the element has been upgraded. This keeps hydration and RMT materialization predictable.

```js
const component = document.querySelector('x-calendar');
component.addEventListener('date-select', (event) => {
  console.log('date-select', event.detail);
});
if ('checkValidity' in component) {
  component.checkValidity();
}
```

For production screens, keep IDs stable when state keys or diagnostics include `<id>`. Stable IDs make event logs, RMT schedules and browser tests easier to compare across deployments.

## API reference

Attributes:
- `value` sets the selected calendar date in `YYYY-MM-DD` format.
- `min` and `max` bound the selectable dates in managed mode.
- `locale` controls labels and the first day of the week in managed mode, for example `en-GB`.
- `name`, `disabled`, and `required` control form integration.

Events:
- `date-select`
- `calendar-view-changed` reports calendar navigation with `detail.viewDate`.

Methods:
- `checkValidity()`
- `reportValidity()`
- `reset()`
- `focus()`

Slots:
- `label`
- `hint`
- `error`

CSS parts:
- `previous`
- `control`
- `previous-icon`
- `icon`
- `next`
- `next-icon`

CSS custom properties:
- `--xtend-control-border`
- `--border-color`
- `--xtend-control-radius`
- `--border-radius`
- `--xtend-control-bg`
- `--background-color`
- `--xtend-control-color`
- `--text-color`
- `--text-muted`
- `--day-bg`
- `--hover-bg`
- `--primary-color`
- `--selected-text-color`

## Integration notes

- UX profile: `xtend.component.form-control-ux-profile.v1`.
- State key: `xcalendar-state-<id>`.
- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.
- RMT schedules: `component.visible.mount`, `component.idle.hydrate`, `ui.user-blocking.input`, `a11y.announce`, `diagnostics.snapshot`.

RMT Hosts should treat the component as a Custom Element boundary: pass attributes as component props, bind DOM events to commands and keep scheduling metadata outside the component. Plain HTML hosts can use the same attributes and events without an RMT compiler.

Theming should flow through XTend design tokens first. CSS parts are intended for targeted skinning of exposed controls, while CSS custom properties are better for broader color, spacing, radius and motion changes. Accessibility hooks such as labels, live regions and focus handling should be preserved when composing the component.

## Troubleshooting

- If `x-calendar` stays unupgraded, confirm that `xtend-loader.js` loaded and that `components/manifest.json` contains `x-calendar`.
- If events are missing, listen after `customElements.whenDefined('x-calendar')` and check that the interaction is not disabled or blocked by validation.
- If styling does not apply, prefer documented CSS variables and parts; shadow DOM internals are intentionally not stable.
- If an RMT host renders stale state, check the state key and schedule records listed above before changing component code.

## Next steps

- [Component development](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)


## Native RMTX integration (profile 8)

`x-calendar` has the **ui** role in the managed catalog. Values and events remain bound to the actual Surface owner and its generation.

| Area | Admitted members |
| --- | --- |
| Attributes | `value`, `min`, `max`, `name`, `locale`, `disabled`, `required` |
| Properties | `value`, `viewDate` |
| Events | `date-select`, `calendar-view-changed` |
| Commands | `focus`, `checkValidity`, `reportValidity`, `reset` |
| Slots | — |
| Host capabilities | `component.command`, `component.validity`, `focus.request` |

Fragment inside an `RMT.View` with an actual managed host:

```rmtx-fragment
<RMT.Component tag="x-calendar" ref="view" attributes={{ locale: 'de', min: '2026-01-01' }} properties={{ value: '2026-12-07' }} />
```

Controlled fields: `value`, `viewDate`. See [native RMTX components](../rmtx-native-components.md) for host requirements and a complete example.
