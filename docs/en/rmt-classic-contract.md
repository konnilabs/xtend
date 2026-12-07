# RMT Classic compiler contract

**RMT Classic** names the existing `.rmt` authoring language. **RMTX** uses `.rmtx` and declarative TSX grammar. Both frontends use the same validated semantic backend pipeline. XTend 0.9.1 implements source profiles 1–8 and the agreed native and React/Vue targets. [Learn RMTX](./learn-rmtx.md).

## Public API

```js
const { parseRmtClassicSource } = require('@ccslabs/xtend/rmt-language/classic-parser');
const { compileRmtClassicAst } = require('@ccslabs/xtend/rmt-language/classic-compiler');
const parsed = parseRmtClassicSource({ text: 'state count type number initial 0' });
if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
const core = compileRmtClassicAst(parsed.ast, { contractVersion: '1.0.0' });
```

The Classic compiler exports `compileRmtClassicSource`, `compileRmtClassicAst`, `compileRmtClassicAstResult`, `createRmtClassicCompiler`, `validateRmtClassicAst`, `isRmtClassicAst` and `getRmtClassicAstSchema`. The current Classic Compiler API is **4.9.0**, and the compatible vNext API is **1.10.0**. The complete AST entry returns diagnostics and derived plans; the existing Core-only/throwing contract remains supported.

## Validation and profiles

`xtend.rmt.classic.compiler-contract.v1`, version **1.0.0**, defines closed fields and child contexts for 122 AST node types. Structure, references, safe write targets, known initial types and cycles are checked before producing artifacts. The complete AST pipeline accepts explicitly selected RMTX source profiles 1–8. Authoring text belongs in `rmt-language/rmtx-compiler`; the raw RMTX compiler retains profile 1 as its default. [Language reference](./rmtx-reference.md).

## Compatibility and targets

Existing technical `vnext-*` exports and AST/Core wire identifiers retain their meaning. Unknown contract versions are rejected and compilation does not mutate its input. CSR and SSR entries have separate version contracts; [SSR and resume](./rmtx-ssr-resume.md) explains restore, adoption and replay. A new module version does not silently expand older profiles.

## Verification

```bash
npm run check:rmt-classic-contract
```

This check detects schema/type drift. [Mixed projects](./rmtx-projects.md) explains the project compiler, semantic checking and tooling-bridge v2. [0.9 feature scope](./release-0-9.md) distinguishes implemented features from qualification of the final release candidate.
