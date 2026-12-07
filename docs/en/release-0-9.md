# XTend 0.9.1 feature scope and qualification

These docs describe **source version 0.9.1**. **RMTX and XTensions 2.0 are implemented**. A package version does not automatically establish publication; qualification must belong to the final release candidate and its actual execution reports.

## Implemented scope

| Area | Supported path |
| --- | --- |
| RMT Classic | `.rmt`, the shared validated backend pipeline and retained technical exports/wire identifiers |
| RMTX | `.rmtx`, declarative TSX grammar, source profiles 1–8 and mixed Classic/RMTX projects |
| Native components | 46 production roles: 36 UI, six platform and four service roles; a separate lifecycle demo role |
| XTensions 2.0 | Controlled state and Actions, typed instance keys, URL/history, actual Kernel/Fabric orchestration and pinned provider composition |
| Browser and server | Native content and React/Vue with CSR and synchronous Node SSR through a separate SSR/resume entry |
| Tooling | Semantic project checking, CLI/MCP diagnostics, Compilation Session, Hydrangea and RMTX editor support |

The raw RMTX compiler retains source profile 1 as its default. New projects and examples explicitly select profile 8. Lanes express priority; authors still define containers and styles. [Learn RMTX](./learn-rmtx.md) · [Language reference](./rmtx-reference.md).

## SSR, restore and adoption

The separate SSR build binds signed source and project identity through SSR wire 3, resume API 4, composition port 11 and plan runtime 18. Restore precedes DOM adoption and validated provider-intent replay. Native SSR delivers Light DOM and managed host shells; Shadow DOM initialization and resource activation remain client-side.

CSR entries do not gain implicit SSR support. Portable RMTX page output on PHP, additional frameworks, streaming, cross-ownership portals and universal native DOM event replay are separate future profiles. A fresh mount reports fallback and does not claim preserved DOM identity. External assets with actual `import.meta` require the configured entry URL `moduleBaseURL`. [SSR and resume](./rmtx-ssr-resume.md).

## Migration and security update

Existing Classic sources and URLs remain available. Use the [project compiler](./rmtx-projects.md) to check Classic and RMTX modules together. XTensions declare shared business state in RMT Model and bind framework feedback as validated intents to Actions. [Migration and coexistence](./xtensions-migration-coexistence-guide.md).

0.9.1 tightens DOM, style, path, provider and size checks. Newly rejected unsafe inputs must not be readmitted through silent fallback. The separately versioned MCP server is at 0.2.1. The optional shared motion policy extends AnimationEngine, Maraca and Page Client. [Changelog](./changelog.md) · [Security boundaries](./xtensions-security-checklist.md).

## Final candidate qualification

Current qualification must prove the intended Node lanes, actual browser/framework tests, package and artifact parity and joint RMTX/XTensions checks. Historical local or CI reports are not relabelled for changed source. Publication remains a separate step.

```bash
npm run release:sync-versions:check
npm run test:rmtx-joint-release
npm run release:rmtx:readiness
```

[Release verification](./release-verification.md) explains the evidence boundaries. [Native components](./rmtx-native-components.md) and [XTensions authoring](./xtensions-authoring-guide.md) describe product integration without requiring internal development reports.
