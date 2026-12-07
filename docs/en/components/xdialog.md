# x-dialog

x-dialog is a public XTend component reference for third-party developers who need to embed the component without private project context.

## What it solves

x-dialog controls layered UI. Use its open or close API together with focus, Escape handling and stable CSS parts instead of replacing the shadow tree. The component is loaded from `components/xdialog.js`, declared through `components/manifest.json` and typed through `components/xdialog.d.ts`. That makes the article a practical contract: a host can see which attributes are safe, which events can be listened to, which methods are callable and which CSS hooks are intended for customization.

Use this page when you are integrating XTend into a product shell, a micro frontend, a CMS-rendered page or an RMT-authored surface. It focuses on the public surface instead of internal implementation details, so it is suitable for teams that only consume the package.

## When to use it

Use `x-dialog` when you need the behavior described by its `overlay` profile and want a local Web Component that follows XTend theming, accessibility and scheduling conventions. It is especially useful when the host must stay framework-neutral, keep component code local and avoid CDN dependencies.

Third-party teams should prefer the documented attributes, slots, events and methods before wrapping the component. Wrappers are fine for product conventions, but the wrapper should pass through the public API instead of reaching into the shadow DOM.

## Avoid when

Avoid `x-dialog` when you need behavior that is not represented by the documented API, or when your host cannot load `xtend-loader.js` and `components/manifest.json`. Do not depend on private class names, generated internal nodes or unlisted state keys. If you need a design variant, use tokens, CSS parts or slots before forking the runtime file.

## Load and register

Load the XTend loader once per page. The loader reads the local manifest and resolves `x-dialog` to `./xdialog.js`. Keep the manifest URL same-origin unless your security policy explicitly allows another source.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-dialog id="demo-xdialog"
  open
  overlay
  title="demo"
  width="demo">
  x-dialog content
</x-dialog>
```

## Examples

The integration example shows the host-side pattern: query the element, listen to the first public event when one exists and call a public method only after the element has been upgraded. This keeps hydration and RMT materialization predictable.

```js
const component = document.querySelector('x-dialog');
component.addEventListener('dialog-opened', (event) => {
  console.log('dialog-opened', event.detail);
});
if ('open' in component) {
  component.open();
}
```

For production screens, keep IDs stable when state keys or diagnostics include `<id>`. Stable IDs make event logs, RMT schedules and browser tests easier to compare across deployments.

## API reference

Attributes:
- `open`
- `overlay`
- `title`
- `width`
- `height`

Events:
- `dialog-opened`
- `dialog-closed`
- `xtend-command`

Methods:
- `open()`
- `close(options?: { source?: XDialogCloseSource })`
- `snapshot()`

Slots:
- No named slots; use the default content path when the component renders children.

CSS parts:
- `root`
- `overlay-root`
- `backdrop`
- `overlay`
- `surface`
- `overlay-surface`
- `close`
- `control`
- `close-icon`
- `icon`
- `title`
- `content`
- `actions`

CSS custom properties:
- `--xtend-overlay-backdrop`
- `--xtend-overlay-bg`
- `--xtend-overlay-surface`
- `--xtend-surface`
- `--xtend-overlay-text`
- `--xtend-text-inverse`
- `--xtend-color-accent`
- `--xtend-overlay-elevation`
- `--xtend-shadow`
- `--xtend-overlay-radius`
- `--xtend-radius`
- `--xtend-overlay-focus-ring`
- `--xtend-focus-outline`
- `--xtend-overlay-z`
- `--surface-overlay-z`
- `--xdialog-glass-bg`

## Integration notes

- UX profile: `xtend.component.overlay-interaction-ux-profile.v1`.
- State key: `dialog-open-<id>`.
- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.
- RMT schedules: `component.visible.mount`, `component.idle.hydrate`, `overlay.stack.open`, `overlay.stack.close`, `overlay.focus.trap`, `overlay.inert.apply`.

RMT Hosts should treat the component as a Custom Element boundary: pass attributes as component props, bind DOM events to commands and keep scheduling metadata outside the component. Plain HTML hosts can use the same attributes and events without an RMT compiler.

Theming should flow through XTend design tokens first. CSS parts are intended for targeted skinning of exposed controls, while CSS custom properties are better for broader color, spacing, radius and motion changes. Accessibility hooks such as labels, live regions and focus handling should be preserved when composing the component.

Tab navigation includes controls in assigned slots and open shadow roots. Hidden, inert and disabled controls are excluded; Tab and Shift-Tab stay within the open modal surface.

## Troubleshooting

- If `x-dialog` stays unupgraded, confirm that `xtend-loader.js` loaded and that `components/manifest.json` contains `x-dialog`.
- If events are missing, listen after `customElements.whenDefined('x-dialog')` and check that the interaction is not disabled or blocked by validation.
- If styling does not apply, prefer documented CSS variables and parts; shadow DOM internals are intentionally not stable.
- If an RMT host renders stale state, check the state key and schedule records listed above before changing component code.

## Next steps

- [Component development](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)


## Native RMTX integration (profile 8)

`x-dialog` has the **ui** role in the managed catalog. Values and events remain bound to the actual Surface owner and its generation.

| Area | Admitted members |
| --- | --- |
| Attributes | `title`, `width`, `height`, `open`, `overlay` |
| Properties | — |
| Events | `dialog-opened`, `dialog-closed` |
| Commands | `open`, `close`, `snapshot` |
| Slots | `default`, `actions` |
| Host capabilities | `component.snapshot`, `overlay.acquire` |

Fragment inside an `RMT.View` with an actual managed host:

```rmtx-fragment
<RMT.Component tag="x-dialog" ref="view" attributes={{ title: 'Details', open: false }} />
```

Controlled fields: `open`. See [native RMTX components](../rmtx-native-components.md) for host requirements and a complete example.
