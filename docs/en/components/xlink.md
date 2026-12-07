# x-link

x-link is a public XTend component reference for third-party developers who need to embed the component without private project context.

## What it solves

x-link participates in navigation. Keep route state, active indicators and router events explicit so a host can synchronize history, focus and announcements. The component is loaded from `components/xlink.js`, declared through `components/manifest.json` and typed through `components/xlink.d.ts`. That makes the article a practical contract: a host can see which attributes are safe, which events can be listened to, which methods are callable and which CSS hooks are intended for customization.

Use this page when you are integrating XTend into a product shell, a micro frontend, a CMS-rendered page or an RMT-authored surface. It focuses on the public surface instead of internal implementation details, so it is suitable for teams that only consume the package.

## When to use it

Use `x-link` when you need the behavior described by its `routing, interactive` profile and want a local Web Component that follows XTend theming, accessibility and scheduling conventions. It is especially useful when the host must stay framework-neutral, keep component code local and avoid CDN dependencies.

Third-party teams should prefer the documented attributes, slots, events and methods before wrapping the component. Wrappers are fine for product conventions, but the wrapper should pass through the public API instead of reaching into the shadow DOM.

## Avoid when

Avoid `x-link` when you need behavior that is not represented by the documented API, or when your host cannot load `xtend-loader.js` and `components/manifest.json`. Do not depend on private class names, generated internal nodes or unlisted state keys. If you need a design variant, use tokens, CSS parts or slots before forking the runtime file.

## Load and register

Load the XTend loader once per page. The loader reads the local manifest and resolves `x-link` to `./xlink.js`. Keep the manifest URL same-origin unless your security policy explicitly allows another source.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-link id="demo-xlink"
  href="/docs/en/readme"
  target="demo"
  rel="demo"
  state="demo">
  x-link content
</x-link>
```

## Examples

The integration example shows the host-side pattern: query the element, listen to the first public event when one exists and call a public method only after the element has been upgraded. This keeps hydration and RMT materialization predictable.

```js
const component = document.querySelector('x-link');
component.addEventListener('before-navigate', (event) => {
  console.log('before-navigate', event.detail);
});
if ('updateActive' in component) {
  component.updateActive();
}
```

For production screens, keep IDs stable when state keys or diagnostics include `<id>`. Stable IDs make event logs, RMT schedules and browser tests easier to compare across deployments.

### Progressive navigation and SSR

`navigation="auto"` is the default. XLink asks its nearest XRouter capability contract whether the current URL can safely be handled on the client. If the runtime is unavailable, the URL is cross-origin, the route is not registered, a modifier is pressed, `download` is present, the target is not `_self`, or navigation is opted out, the native document navigation remains untouched. `client` requests router navigation but still fails safely to the document; `document` explicitly disables interception.

RMT and SSR hosts can emit the same semantics as a node-preserving anchor:

```html
<a is-x-link data-xtend-component="x-link"
  navigation="auto" href="/docs/en/manifest">Manifest</a>
```

The link therefore works without JavaScript and is not replaced by a second link node after upgrade. `before-navigate` and `after-navigate` additionally expose `navigationKind` (`client` or `document`) and a machine-readable `fallbackReason`.

## API reference

Attributes:
- `href`
- `target`
- `rel`
- `state`
- `active`
- `disabled`
- `navigation` (`auto`, `client`, `document`)

Events:
- `before-navigate`
- `after-navigate`
- `x-navigate`

Methods:
- `updateActive()`
- `snapshot()`

Slots:
- `default`

CSS parts:
- `root`
- `link`
- `announcer`

CSS custom properties:
- `--xtend-nav-`
- `--xtend-nav-surface`
- `--xtend-nav-text`
- `--xtend-nav-border-color`
- `--xtend-nav-radius`
- `--xtend-nav-gap`
- `--xtend-nav-font-family`
- `--xtend-nav-font-size`
- `--xtend-nav-active-surface`
- `--xtend-nav-active-text`
- `--xtend-nav-current-indicator`
- `--xtend-nav-hover-surface`
- `--xtend-nav-focus-ring`
- `--xtend-nav-disabled-opacity`
- `--xtend-link-display`
- `--xtend-text-primary`

## Integration notes

- UX profile: `xtend.component.navigation-routing-ux-profile.v1`.
- State key: `xlink-active-<id>`.
- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.
- RMT schedules: `component.visible.mount`, `ui.user-blocking.navigation`, `route.visible.render`, `a11y.announce`, `diagnostics.snapshot`.

RMT Hosts should treat the component as a Custom Element boundary: pass attributes as component props, bind DOM events to commands and keep scheduling metadata outside the component. Plain HTML hosts can use the same attributes and events without an RMT compiler.

Theming should flow through XTend design tokens first. CSS parts are intended for targeted skinning of exposed controls, while CSS custom properties are better for broader color, spacing, radius and motion changes. Accessibility hooks such as labels, live regions and focus handling should be preserved when composing the component.

## Troubleshooting

- If `x-link` stays unupgraded, confirm that `xtend-loader.js` loaded and that `components/manifest.json` contains `x-link`.
- If events are missing, listen after `customElements.whenDefined('x-link')` and check that the interaction is not disabled or blocked by validation.
- If styling does not apply, prefer documented CSS variables and parts; shadow DOM internals are intentionally not stable.
- If an RMT host renders stale state, check the state key and schedule records listed above before changing component code.

## Next steps

- [Component development](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)


## Native RMTX integration (profile 8)

`x-link` has the **ui** role in the managed catalog. Values and events remain bound to the actual Surface owner and its generation.

| Area | Admitted members |
| --- | --- |
| Attributes | `href`, `target`, `rel`, `navigation`, `download`, `active`, `disabled` |
| Properties | `state` |
| Events | `before-navigate`, `after-navigate` |
| Commands | `focus` |
| Slots | `default` |
| Host capabilities | `file.download`, `focus.request`, `navigation.request` |

Fragment inside an `RMT.View` with an actual managed host:

```rmtx-fragment
<RMT.Component tag="x-link" ref="view" attributes={{ href: '/catalog', navigation: 'router' }} />
```

Controlled fields: `active`. See [native RMTX components](../rmtx-native-components.md) for host requirements and a complete example.
