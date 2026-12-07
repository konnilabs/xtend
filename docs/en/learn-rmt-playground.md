# RMT Playground

The RMT Playground starts with RMTX profile 8 and a native CSR preview. The language selector also offers RMT Classic; both drafts survive language switches during the session. Editor, diagnostics, Core JSON and preview use the shared XTend tooling pipeline.

## Try It

The interactive playground is rendered below this article. Change the source and the compiler runs after a short debounce. Diagnostics show line and column ranges when the compiler can provide them.

```rmt
template learn.rmt.playground {
  state preview.message type object preserve {
    initial {
      id "hello"
      text "Hello from the playground"
      tone "success"
    }
  }

  selector preview.message from state preview.message {
    output PreviewMessage
  }

  surface preview.card kind card component x-status {
    source selector preview.message
    key message.id

    lane visible weight 80 {
      hydrate preview-card from selector preview.message
    }
  }
}
```

## Safety Model

The compile endpoint accepts POST requests only, limits source size and returns JSON diagnostics plus core output. The preview surface renders a structured summary with DOM APIs, not `innerHTML`.

## Maraca Runtime Preview

Successful sources are also sent with `playgroundMode: "maraca-preview"` to `docs/index.php?xtend-rmt-playground=compile`. The response still contains `coreJson` and `preview`, and adds `maraca.schema = "xtend.docs.rmt-playground.maraca-preview.v1"` with feature status for `orchestration`, `kernel`, `hydration`, `validation` and `transitions`.

Choose the `Customer Service Kernel` preset to run the app from `tools/rmt-language/fixtures/kernel-orchestration-contract.rmt` in the browser. The preview loads only the whitelisted runtime modules from `DOCS_RMT_PLAYGROUND_MARACA_RUNTIME_MODULES`, materializes surfaces in an isolated root, routes DOM events to RMT actions, patches validation gates such as `product.service.nextContact` and records transition events such as `xtend-maraca:surface-transition-start`.

Browser smokes can read `window.xtendDocsRmtPlaygroundLastMaraca`. A successful snapshot includes kernel, validation and transition counters; the local gate is `node scripts/run_xtend_tests.js rmt-playground-docs rmt-playground-security --json`.

## From Playground To Bundle

Use the playground for quick syntax and model tests, but rely on Maraca for production app orchestration. Copy a working example into a `.rmt` file, add real portals, validation and transitions, then build it with `xt maraca build`. That checks the same RMT expression against the bundle report, kernel plan and browser bridge instead of only the preview output.

## Next Step

Finish the guided path with [Next Steps](./learn-rmt-next-steps.md).

## Current source and compiler backend

The Playground keeps at most one compile/diagnostics request active and retains only the latest pending source per operation. Automatic compile waits 300 ms and diagnostics 160 ms; Run flushes the latest source without further debounce. Stale responses, preset loads and preview boots cannot replace newer state. Leaving releases fetch, scheduler and preview-runtime resources. A new preview still performs a full boot; there is no live DOM patch.

The default backend is `legacy`. Hosts may explicitly enable [Hydrangea JIT](./rmt-jit-hydrangea.md) to combine compile, safe preview and Maraca preparation in one Node process and reuse verified framework artifacts. Request coordination and generation guards apply independently of that backend switch.


## Native RMTX preview

The four presets cover text, state/action/event, a conditional view and components with typed repeat keys. Clicking a button delivers a validated event to an Action; the Model commit updates native presentation. The editor never produces executable JavaScript.

The bounded browser host admits native containers and `x-button`, `x-header`, `x-status`, `x-alert`, `x-progress` and `x-spinner`. Additional host services, other components, framework providers, filesystem imports and effects belong in a [local RMTX project](./rmtx-projects.md). Source remains limited to 64 KiB; conservative repeat preflight bounds the native preview to 1000 nodes.

Compile and diagnostics requests include language and profile. Native RMTX requests use response contract v2 and tooling-bridge v2; older requests without a language remain Classic v1. Hydrangea uses the same RMTX project pipeline. Language, preset and route changes discard old responses and release native owners, Controller and Fabric resources. [RMTX authoring](./rmtx-authoring.md) explains the syntax.
