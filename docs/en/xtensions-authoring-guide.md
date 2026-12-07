# XTensions Authoring Guide

For new RMTX projects, start with **XTensions 2.0: controlled state and providers** below and the executable React/Vue example. The HostController sections describe the supported adapter integrations.

An XTension connects an existing framework or library island to an XTend or RMT app through an explicit boundary. Use one when a team must retain a React, Vue, Three.js, OpenUI5, Angular or imperative surface. Native Web Components remain the simpler default for new XTend-owned UI.

The kernel never receives framework objects. It works with serializable lifecycle, capability, signal, event and diagnostic records. A HostController translates between those records and the concrete runtime.

## Prerequisites

Before implementing an adapter, decide:

- which host element and surface the adapter owns;
- who provides the external runtime;
- which props or signals the island accepts;
- which events it emits upstream;
- how listeners, timers, observers, workers and render loops stop;
- which fallback remains visible without the framework runtime.

Framework packages are classified as external or host-provided peers. They are not hidden root dependencies or vendored copies inside XTend.

## Implement the HostController

A HostController exposes a small lifecycle. This example demonstrates the shape rather than a framework implementation:

```js
const controller = {
  mount(target, initialProps) {
    return { status: 'mounted', target, initialProps };
  },
  update(signal) {
    return { status: 'updated', signal };
  },
  suspend(reason) {
    return { status: 'suspended', reason };
  },
  resume(reason) {
    return { status: 'resumed', reason };
  },
  reportError(error) {
    return { status: 'error', message: error.message };
  },
  unmount(reason) {
    return { status: 'unmounted', reason };
  },
  snapshot() {
    return { status: 'ready' };
  }
};
```

After a successful `mount()`, the controller owns the host element. `unmount()` must remove every side effect created during the lifecycle. An adapter must not rely on a full shell reload after an error.

## Describe the manifest and capabilities

The project-local Maraca manifest names identity, version, entry, integrity, runtime dependencies, required host capabilities and fallback. Runtime Capability Registry decides whether the XTension starts as `ready`, `degraded` or `policy-blocked`.

```js
const adapterRecord = {
  id: 'customer.react.dashboard',
  framework: 'react',
  version: '1.2.0',
  entry: {
    module: './customer/react-dashboard-adapter.js',
    exportName: 'createDashboardAdapter',
    dynamicImport: true
  },
  dependencies: [
    {
      name: 'react',
      versionRange: '18.x || 19.x',
      classification: 'host-provided',
      bundled: false
    }
  ],
  fallback: {
    mode: 'native-placeholder',
    message: 'Dashboard runtime unavailable'
  }
};
```

A manifest is provenance and policy input. It does not fetch an unknown runtime from the network by itself.

## Connect signals and events

Downstream communication travels as KernelSignal records on Fabric lanes. Upstream communication is published as a SurfaceEvent with owner, direction, payload schema and trust boundary. Do not pass framework contexts, DOM events or class instances across that boundary.

Choose a lane based on user impact. Visible input may require `user-blocking`; diagnostic export or preloading belongs on a background lane. Framework schedulers may provide hints, but they do not own kernel priority.

## Handle errors and fallback

When a peer runtime, capability, integrity value or policy is missing, the host does not partially mount the island. It emits a Diagnostic Record and displays the declared fallback. Other surfaces, navigation and kernel work must remain usable.

Errors inside the island flow through `reportError()`. Retain framework stacks only where redaction policy permits them. The serialized XTend diagnostic contains a stable error class, surface, lifecycle phase and correlation, but no secrets.

## Verify the adapter

Run shared contracts first, followed by the suite for your adapter:

```bash
node scripts/run_xtend_tests.js xtensions-host-controller xtensions-signal-bridge xtensions-runtime-capability-registry --json
node scripts/run_xtend_tests.js xtensions-security-integrity-gate --json
```

React and Vue have additional host-adapter suites. Imperative Canvas or WebGL hosts also need a browser smoke proving that render loops, resize observers and GPU resources have stopped after `unmount()`.

The expected result is a `ready` adapter with complete cleanup. A missing peer must reproducibly produce `degraded` or `policy-blocked` without blocking the shell.

## Troubleshooting

If an adapter remains `blocked`, inspect dependency classification, host capabilities, integrity and fallback first. A dependency with `bundled: true` violates the boundary for a host-provided runtime.

If listeners remain active after `unmount()`, route all registrations through an adapter-owned cleanup stack. Do not rely on the framework when the host created additional observers or Fabric subscriptions.

If events are not received, compare direction, owner, payload schema and lane. A direct global event bus between framework islands is outside the XTensions contract.

## Next steps

- [XTensions Migration and Coexistence](./xtensions-migration-coexistence-guide.md)
- [XTensions Security Checklist](./xtensions-security-checklist.md)
- [XTend Fabric](./xtend-fabric.md)
- [Supply Chain Checks](./supply-chain-gates.md)


## XTensions 2.0: controlled state and providers

In XTend 0.9.1 RMT Model owns controlled business state. A provider receives DTO props and sends validated intents back to declared Actions. Private framework state may retain strictly local UI responsibilities. Numeric `1` and string `"1"` are distinct instance keys; repeat, owner and generation boundaries remain valid for delayed responses.

`RMT.XTension` names the provider, owning Surface, lane, props and intent mapping. `rmtx.providers.json` uses `xtend.maraca.rmtx-providers.v1`; the build checks module, export, interface, transitive sources and shared exact peers. Ordinary provider TSX is executable provider code, not a declarative RMTX module. The [project guide](./rmtx-projects.md) shows the regular CLI path.

## URL, scheduling and cleanup

URL/history restore may change only explicitly admitted Model paths. Validated intents run as business Actions through the Model owner. Kernel and Fabric schedule actual admitted operations; an adapter does not promise universal preemption of a private framework scheduler. Suspend, cancellation and unmount revoke ownership rights and release fetches, listeners, timers and render loops.

## Migration, SSR and limits

Move shared state into declared Model slices first. Then replace direct framework communication with props and typed intents, and check missing peers, wrong keys, stale replies and cleanup. React/Vue and native content support the separate synchronous Node SSR path with restore before adoption and replay. [SSR and resume](./rmtx-ssr-resume.md) explains signature, fallback and identity. This does not grant corresponding SSR support to Angular, OpenUI5 or Three.js.

Use [RMTX authoring](./rmtx-authoring.md) for complete native examples. Existing HostController contracts remain valid for their documented integrations; they do not replace the controlled state/provider contract of XTensions 2.0.


## Executable React/Vue project

`docs/examples/xtensions/app.rmtx` connects a React gallery and Vue sort control to one controlled Model. Provider files and interfaces live beside the pinned `rmtx.providers.json`. Props flow into providers; `selectImage` and `changeSort` flow back as DTO intents to Actions.

Run these commands from the repository. Peer installation belongs to this example; the framework does not hide these dependencies inside its packages.

```bash
cd docs/examples/xtensions
npm install
npm run check
npm run build
```

This example delivers CSR. Synchronous SSR requires the separate [SSR build contract](./rmtx-ssr-resume.md), including a signer, actual peers and restore/replay. Changes to provider bytes or interfaces require updated explicit hash pins.

Then start a static HTTP server at the repository root, for example `php -S 127.0.0.1:8080`, and open `/docs/examples/xtensions/index.html`. The example loads locally built peers and displays both controlled providers without CDN imports.
