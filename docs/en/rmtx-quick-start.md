# RMTX Quick Start

This guide creates a native application for XTend 0.9.1. Install Node >=24 and the XTend CLI. Repository development uses the separately documented pinned Node/npm versions. A new scaffold explicitly selects profile 8; the raw compiler retains profile 1 as its default.

## Create a project

```bash
xt create app --runtime maraca --design-kit none --source-syntax rmtx --out rmtx-app --write --json
```

The Material preset remains a Classic preset. Use `--design-kit none` for this RMTX project. Keep generated provider configuration and peer dependencies under version control.

## Write a view

Save this complete source as `src/app.rmtx`. `RMT.Mount` owns the surface lifecycle; `RMT.View` supplies native presentation. Markup does not imply a hydration operation.

```rmtx
import { RMT, model } from '@ccslabs/xtend/rmt-language/rmtx';

export default <RMT.Program id="docs.rmtx.text">
  <RMT.State id="message" type="string" initial="Hello RMTX" />
  <RMT.Surface id="main" component="section">
    <RMT.Lane name="visible"><RMT.Mount target="main" /></RMT.Lane>
    <RMT.View>
      <RMT.Element tag="p"><RMT.Text value={model.message} /></RMT.Element>
    </RMT.View>
  </RMT.Surface>
</RMT.Program>;
```

## Check and build

```bash
xt rmt check src/app.rmtx --project --source-syntax rmtx --rmtx-syntax-version 8.0.0 --json
xt maraca build src/app.rmtx --project --source-syntax rmtx --rmtx-syntax-version 8.0.0 --orchestration strict --kernel strict --out dist --json
```

Inspect `ok` and diagnostics before delivery. File extension, project root and source profile are part of compiler identity. A failed build must not present an older successful preview as current output.

## Add interaction

Open the example in the [Playground](./learn-rmt-playground.md), or connect a button to an Action in the [Authoring Guide](./rmtx-authoring.md). Use the generated Maraca entry for a production host instead of writing a second boot pipeline.
