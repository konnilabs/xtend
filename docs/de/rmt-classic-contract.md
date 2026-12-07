# RMT Classic Compilervertrag

**RMT Classic** bezeichnet die bestehende `.rmt`-Autorensprache. **RMTX** verwendet `.rmtx` und eine deklarative TSX-Grammatik. Beide Frontends verwenden dieselbe geprüfte semantische Backendpipeline. In XTend 0.9.1 sind die Sourceprofile 1–8 und die vereinbarten nativen sowie React-/Vue-Ziele implementiert. [RMTX lernen](./learn-rmtx.md).

## Öffentliche API

```js
const { parseRmtClassicSource } = require('@ccslabs/xtend/rmt-language/classic-parser');
const { compileRmtClassicAst } = require('@ccslabs/xtend/rmt-language/classic-compiler');
const parsed = parseRmtClassicSource({ text: 'state count type number initial 0' });
if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
const core = compileRmtClassicAst(parsed.ast, { contractVersion: '1.0.0' });
```

Der Classic-Compiler veröffentlicht `compileRmtClassicSource`, `compileRmtClassicAst`, `compileRmtClassicAstResult`, `createRmtClassicCompiler`, `validateRmtClassicAst`, `isRmtClassicAst` und `getRmtClassicAstSchema`. Die aktuelle Classic Compiler API ist **4.9.0**, die kompatible vNext API **1.10.0**. Der vollständige AST-Einstieg liefert Diagnosen und abgeleitete Pläne; der bestehende Core-only-/Fehlerrückgabevertrag bleibt erhalten.

## Validierung und Profile

`xtend.rmt.classic.compiler-contract.v1`, Version **1.0.0**, definiert geschlossene Felder und Kindkontexte für 122 AST-Knotentypen. Struktur, Referenzen, sichere Schreibziele, bekannte Initialtypen und Zyklen werden vor der Artefaktausgabe geprüft. Die vollständige AST-Pipeline akzeptiert die ausdrücklich gewählten RMTX-Sourceprofile 1–8. Autorentext gehört in `rmt-language/rmtx-compiler`; der rohe RMTX-Compiler behält Profil 1 als Default. [Sprachreferenz](./rmtx-reference.md).

## Kompatibilität und Ziele

Bestehende technische `vnext-*`-Exporte und AST-/Core-Wirekennungen behalten ihre Bedeutung. Unbekannte Vertragsversionen werden zurückgewiesen und der Compiler verändert seinen Eingang nicht. CSR- und SSR-Einstiege besitzen eigene versionierte Verträge; [SSR und Resume](./rmtx-ssr-resume.md) erklärt Restore, Adoption und Replay. Eine neue Modulversion hebt ältere Profilgrenzen nicht stillschweigend auf.

## Prüfen

```bash
npm run check:rmt-classic-contract
```

Dieser Check erkennt Drift zwischen Schema und Typen. [Gemischte Projekte](./rmtx-projects.md) erklärt den Projektcompiler, die semantische Prüfung und Tooling-Bridge v2. Der [0.9-Funktionsumfang](./release-0-9.md) unterscheidet implementierte Funktionen von der Qualifikation des endgültigen Releasekandidaten.
