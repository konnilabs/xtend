# XTend 0.9 release preparation

**RMTX and XTensions 2.0 are required scope for 0.9.0.** The release plan records both features as implemented. Release approval requires complete evidence for the candidate.

## Implemented scope

| Component | Available | Remaining acceptance |
| --- | --- | --- |
| RMT Classic | Renaming, shared compiler and retained `.rmt` contracts | Compatibility at the final release candidate |
| RMTX | Source profiles 1–8, native views and managed catalog, mixed projects, and semantic CLI, MCP, and editor tooling | Role, target, and tooling checks on the release candidate |
| XTensions 2.0 | Controlled state and actions, URL/history, kernel and Fabric, provider chain, and the explicit RMTX handoff for React/Vue SSR | Joint 0.9 qualification on the release candidate |

The [working document](../../development/XTend-0.9-RMTX-und-XTensions-2.0-Bestandsaufnahme.md) tracks overall progress. [A06.5](../../development/rmtx-a06/project-tooling/implementation.md) is implemented and locally tested. The confirmed [A06.6 target decision](../../development/rmtx-a06/release-acceptance/implementation.md) selects native RMTX content and React/Vue with CSR and synchronous Node SSR for 0.9.

## SSR and resume

The RMTX SSR handoff has a separate build and browser entry point at API 1. It binds signed source and project identity through SSR wire 3, resume API 4, composition port 11, and plan runtime 18. Restore precedes DOM adoption and replay of validated provider intents. The test cases cover typed keys, ownership, integrity, fallback, and cancellation. [SSR contract](../../development/rmtx-a06/release-acceptance/rmtx-ssr-contract.md) · [Execution summary](../../development/rmtx-a06/release-acceptance/ssr-execution-summary.md).

Retained CSR entries gain no implicit SSR permission. [A05 SSR v1](../../development/rmtx-a05/README.md) and [scoped/component SSR v2](../../development/rmtx-a06/scoped-components.md) retain their contracts. Native SSR emits Light DOM and stable managed host shells; component internals and resource activation remain client owned. External assets require the actual configured deployed entry URL in the new Node `moduleBaseURL` option.

Native Source6/Source7/Source8 runtimes use separate API1 modules: `@ccslabs/xtend-maraca/native-lifecycle-ssr-runtime`, `native-orchestration-ssr-runtime` and `native-managed-ssr-runtime`. Retained CSR modules preserve their API versions and exact export sets; both paths share private integration ports. [Module boundary](../../development/rmtx-a06/release-acceptance/rmtx-ssr-contract.md#getrennte-native-runtimeeinstiege).

Portable RMTX Node/PHP page output, additional frameworks, streaming, cross-ownership portals and universal native DOM-event replay remain separate follow-up profiles. Authors define containers and styles. Lanes control scheduling priority and byte budgets limit delivery size. The raw compiler continues to default to source profile 1.

## Release checks and next steps

A06.6.3–6 passed full local qualification on snapshot `e04a1873` with Node 24.18.0 and 26.5.0. Each lane covers 47 catalog roles, 120 target combinations across 81 production builds, and all 53 required cases. The release candidate requires a fresh joint run bound to its commit and the original execution reports. [Local evidence](../../development/XTend-0.9-RMTX-und-XTensions-2.0-Bestandsaufnahme.md#9-nachweislage-und-bekannte-prüfgrenzen).

Release plan v3 checks both features, the catalog, and milestones A06.5/A06.6. Tooling acceptance includes current MCP knowledge and real RMTX calls from the packaged VS Code extension. The hosted knowledge service has its own snapshot identity. Preparation and sealing have separate approval from publication. [Release plan](../../scripts/release/feature-scope.json) · [MCP tooling](./xtend-mcp.md).

```sh
npm run check:release-preparation
npm run release:features:plan
npm run release:features:check
```
