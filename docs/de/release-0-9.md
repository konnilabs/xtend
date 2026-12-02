# XTend 0.9 – Releasevorbereitung

**RMTX und XTensions 2.0 sind verbindlicher Umfang von 0.9.0.** Der Releaseplan führt beide Features als implementiert. Die Freigabe erfordert vollständige Prüfnachweise für den Releasekandidaten.

## Implementierter Stand

| Baustein | Vorhanden | Noch abzunehmen |
| --- | --- | --- |
| RMT Classic | Umbenennung, gemeinsamer Compiler und erhaltene `.rmt`-Verträge | Kompatibilität am finalen Freigabestand |
| RMTX | Sourceprofile 1–8, native Views und verwalteter Katalog, gemischte Projekte sowie semantisches CLI-, MCP- und Editortooling | Rollen-, Ziel- und Toolingprüfung am Releasekandidaten |
| XTensions 2.0 | Kontrollierter State und Actions, URL/History, Kernel und Fabric, Providerkette und expliziter RMTX-Anschluss für React-/Vue-SSR | Gemeinsame 0.9-Qualifikation am Releasekandidaten |

Die [Bestandsaufnahme](../../development/XTend-0.9-RMTX-und-XTensions-2.0-Bestandsaufnahme.md) führt den Gesamtstand. [A06.5](../../development/rmtx-a06/project-tooling/implementation.md) ist implementiert und lokal geprüft. Die bestätigte [A06.6-Zielentscheidung](../../development/rmtx-a06/release-acceptance/implementation.md) wählt native RMTX-Inhalte und React/Vue mit CSR und synchronem Node-SSR für 0.9.

## SSR und Resume

Der SSR-Anschluss für RMTX besitzt einen eigenen Build- und Browsereinstieg API 1. Er bindet signierte Quell- und Projektidentität über SSR-Wire 3, Resume-API 4, Composition-Port 11 und Planruntime 18. Restore geschieht vor der DOM-Übernahme und der Wiedergabe validierter Providerintents. Typisierte Keys, Ownership, Integrität, Fallback und Cancellation sind Teil der Prüffälle. [SSR-Vertrag](../../development/rmtx-a06/release-acceptance/rmtx-ssr-contract.md) · [Ausführungsstand](../../development/rmtx-a06/release-acceptance/ssr-execution-summary.md).

Die erhaltenen CSR-Einstiege erhalten dadurch keine implizite SSR-Freigabe. [A05-SSR v1](../../development/rmtx-a05/README.md) und [Scoped-/Komponenten-SSR v2](../../development/rmtx-a06/scoped-components.md) behalten ihre eigenen Verträge. Native SSR erzeugt Light-DOM und stabile verwaltete Host-Shells; Komponenteninternas und Ressourcenaktivierung bleiben clientseitig. Externe Assets benötigen im neuen Node-Aufruf die konfigurierte tatsächliche Entry-URL `moduleBaseURL`.

Native Source6-/Source7-/Source8-Laufzeiten besitzen eigene API1-Module `@ccslabs/xtend-maraca/native-lifecycle-ssr-runtime`, `native-orchestration-ssr-runtime` und `native-managed-ssr-runtime`. Die bisherigen CSR-Module behalten ihre API-Versionen und exakt ihre bisherigen Exporte; private Integrationsports werden gemeinsam verwendet. [Modulgrenze](../../development/rmtx-a06/release-acceptance/rmtx-ssr-contract.md#getrennte-native-runtimeeinstiege).

Portable RMTX-Page-Ausgabe unter Node/PHP, weitere Frameworks, Streaming, Cross-Ownership-Portale und universelles natives DOM-Eventreplay sind eigene Folgeprofile. Autoren definieren Container und Styles. Lanes regeln die Ausführungspriorität und Bytebudgets die Auslieferungsgröße. Der rohe Compiler verwendet weiterhin Sourceprofil 1 als Default.

## Releaseprüfung und nächste Schritte

A06.6.3–6 bestand die vollständige lokale Prüfung auf Snapshot `e04a1873` unter Node 24.18.0 und 26.5.0. Je Lane sind 47 Katalogrollen, 120 Zielkombinationen in 81 Produktionsbuilds und alle 53 Pflichtfälle belegt. Für den Releasekandidaten werden die gemeinsamen Prüfungen frisch ausgeführt und an dessen Commit sowie die unveränderten Ausführungsberichte gebunden. [Lokale Nachweislage](../../development/XTend-0.9-RMTX-und-XTensions-2.0-Bestandsaufnahme.md#9-nachweislage-und-bekannte-prüfgrenzen).

Der Releaseplan v3 prüft beide Features, den Katalog und die Meilensteine A06.5/A06.6. Zur Toolingabnahme gehören aktuelle MCP-Wissensquellen und echte RMTX-Aufrufe aus der gepackten VS-Code-Erweiterung. Der Hosted-Wissensdienst besitzt eine eigene Snapshotbindung. Der Prepare-/Seal-Ablauf und die Veröffentlichung haben getrennte Freigaben. [Releaseplan](../../scripts/release/feature-scope.json) · [MCP-Tooling](./xtend-mcp.md).

```sh
npm run check:release-preparation
npm run release:features:plan
npm run release:features:check
```
