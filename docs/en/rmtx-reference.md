# RMTX language reference

This reference describes the closed source profiles in XTend 0.9.1. Parser/compiler capability, selected source profile, result schema and package version are independent version axes. A higher module API does not automatically enable a higher source profile.

## Source profiles

| Profile | Addition |
| --- | --- |
| 1.0.0 | Declarative TSX grammar, qualified operators and the shared Classic backend; raw compiler default |
| 2.0.0 | Structured selectors and dependency reports |
| 3.0.0 | Keyed hosts, Repeat/Presence and event guards |
| 4.0.0 | Orchestration, provider composition and validated Action inputs |
| 5.0.0 | Native View/Element/Text, view conditions and native DOM repetition |
| 6.0.0 | Native Mount admission and lifecycle conditions |
| 7.0.0 | Remaining lifecycle operations, whole-surface repetition, native event keys and public slots |
| 8.0.0 | Managed native component catalog with distinct UI, platform and service roles |

## Use the compiler

```js
const { compileRmtxSource } = require('@ccslabs/xtend/rmt-language/rmtx-compiler');
const result = compileRmtxSource({ text: source, filePath: 'src/app.rmtx' }, {
  syntaxVersion: '8.0.0'
});
if (!result.ok) console.error(result.diagnostics);
```

`source` is the authoring text read by the host. For imports and semantic typechecking use the project compiler with `rmtxSyntaxVersion`, rather than this raw single-file entry. Successful results contain `sourceProfile`, `coreDocument`, `coreJson` and derived plans. Failures retain source ranges and must not emit unchecked artifacts.

## Operators and contexts

`RMT.Program` is the root. `State`, `Selector`, `Action`, `Surface` and `Lane` define the application model. `View`, `Element`, `Text`, `Component` and `Slot` describe native presentation. `When` and `Repeat` have profile-dependent child contexts. `On` connects admitted events to Actions. `XTension` names an explicitly configured provider. Complete fields and child contexts come from the SDK's versioned operator profile; unknown combinations are rejected.

## Compatibility and targets

Profiles 1–7 retain their existing contracts. New native examples explicitly select profile 8. CSR entries do not gain automatic SSR support; use the separate [SSR/resume entry](./rmtx-ssr-resume.md). [Mixed projects](./rmtx-projects.md) connect Classic and RMTX sources without renaming technical Classic wire identifiers.

The shared backend contract is `xtend.rmt.classic.compiler-contract.v1`. A complete Source8 result uses `xtend.rmtx.compile-result.v8`.
