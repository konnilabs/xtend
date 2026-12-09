# XTendRMT Kernel Artifact Parity Contract

- Schema: `xtend.rmt.kernel-artifact-parity.v1`
- Baseline: `xtend.rmt.artifact-parity.v1`
- Workpackage: `RKSH-WP-10`
- Status: `completed-kernel-artifact-parity`
- Lokales Gate: `node scripts/verify_xtendrmt_artifact_parity.js --json`
- Package Script: `npm run test:rmt-artifact-parity`

## Zweck

Dieser Contract erweitert die bestehende XTendRMT-Artefaktparitaet um die neuen Trust-, Panic-, Recovery- und Regression-Layer aus `RKSH-WP-00` bis `RKSH-WP-09`.

Das Ziel ist bewusst konservativ: `xtendrmt/` bleibt synchronisierte Build- und Regression-Referenz, aber die neuen Kernel-Sicherheitsoberflaechen duerfen nicht mehr still zwischen Schema, Manifest, Types und Runtime-Bundles driften.

## Source of Truth – Mainline-Baseline vom 9. Dezember 2026

Maßgeblich sind [ADR RMT-KERNEL-009](ADR-RMT-KERNEL-009-Scheduler-Only-Mainline.md), der [Mainline-Contract](XTendRMT-Kernel-Mainline-Contract.md), das lokale `xtendrmt/kernel/rmt-kernel-sources.json` und die darin deklarierten unabhängigen Quellen. Der Scheduler wird aus `rmt-kernel/src/` gebaut. Kernel-Dist, Runtime-Bundles, Typen, Schema und Manifest sind synchronisierte Ausgaben von KernelLab. Kompatibilitätsfassaden sind externe Quellen, die den kanonischen Kernel mit Hostprovider und Legacy-Normalisierung komponieren; manuelles Bundle-Patching ist kein produktiver Buildpfad.

Die ursprüngliche RKSH-WP-10-Baseline behandelte externe Upstream-RMT-Source als primär und erlaubte bewusst synchronisierte manuelle Handoff-Patches. Diese Regeln sind historische Beschreibung des abgeschlossenen Hardening-Pakets und gelten seit der Mainline-Entscheidung nicht mehr. Die Trust-/Panic-/Recovery-/Policy-Paritätsanforderungen bleiben bestehen. Die frühere `AppModules`-Darstellung unten bezeichnet den damaligen Artefaktvertrag und führt keine entfernten globalen Factory-Mirrors wieder ein.

## Pflichtoberflaechen

Das Parity-Gate kennt jetzt:

- Kernel-Hardening-Contracts wie `xtend.rmt.kernel-trust-authority.v1`, `xtend.rmt.kernel-panic-monitor.v1`, `xtend.rmt.kernel-recovery.v1`, `xtend.rmt.kernel-policy-parity.v1` und `xtend.rmt.kernel-security-regression.v1`
- Runtime-Hooks wie `commitTrustedHtml`, `commitTrustedAttribute`, `commitTrustedProperty`, `getPanicSnapshot`, `recoverFromPanic` und `createRmtKernelPolicyParity`
- Type-Surfaces wie `RmtKernelRuntimeTrustVerdict`, `RmtKernelRuntimePanicSnapshot` und `RmtKernelRuntimeRecoveryOutcome`
- Tooling-Module unter `tools/rmt-language/kernel-*.js`

## Akzeptanz

- `rmt.schema.json`, `rmt-manifest.json` und generated Product Manifests listen dieselben Kernel-Hardening-Contracts.
- `rmt-core.d.ts` exportiert die Trust-/Panic-/Recovery-Typoberflaechen.
- `rmt-core.esm.js`, `rmt-runtime.esm.js` und `rmt-runtime.browser.js` enthalten die Trust-, Panic-, Recovery- und Policy-Parity-Hooks.
- `createRmtKernelPolicyParity` ist als ESM-Export, AppModules-Factory, Manifest-Factory und Type-Factory sichtbar.

## Gate

```bash
node scripts/verify_xtendrmt_artifact_parity.js --json
```
