# XTend 0.9.1 – Funktionsumfang und Qualifikation

Diese Dokumentation beschreibt den **Quellstand 0.9.1**. **RMTX und XTensions 2.0 sind implementiert**. Die Paketversion bezeichnet keine automatische Veröffentlichung; die Qualifikation muss zum endgültigen Releasekandidaten und seinen tatsächlich ausgeführten Berichten gehören.

## Implementierter Umfang

| Bereich | Unterstützter Pfad |
| --- | --- |
| RMT Classic | `.rmt`, gemeinsame geprüfte Backendpipeline und erhaltene technische Exporte/Wirekennungen |
| RMTX | `.rmtx`, deklarative TSX-Grammatik, Sourceprofile 1–8 und gemischte Classic-/RMTX-Projekte |
| Native Komponenten | 46 produktive Rollen: 36 UI-, sechs Plattform- und vier Dienstrollen; eine zusätzliche Lifecycle-Demorolle bleibt getrennt |
| XTensions 2.0 | Kontrollierter State und Actions, typisierte Instanzkeys, URL/History, echte Kernel-/Fabric-Orchestrierung und gepinnte Providerkomposition |
| Browser und Server | Native Inhalte und React/Vue mit CSR sowie synchronem Node-SSR über einen eigenen SSR-/Resume-Einstieg |
| Tooling | Semantische Projektprüfung, CLI-/MCP-Diagnosen, Compilation Session, Hydrangea und RMTX-Editorunterstützung |

Der rohe RMTX-Compiler behält Sourceprofil 1 als Default. Neue Projekte und Beispiele wählen Profil 8 ausdrücklich. Lanes regeln Prioritäten; Autoren bestimmen weiterhin Container und Styles. [RMTX lernen](./learn-rmtx.md) · [Sprachreferenz](./rmtx-reference.md).

## SSR, Restore und Adoption

Der getrennte SSR-Build bindet signierte Quell- und Projektidentität über SSR-Wire 3, Resume-API 4, Composition-Port 11 und Planruntime 18. Restore geschieht vor DOM-Adoption und validiertem Providerintent-Replay. Native SSR liefert Light-DOM und verwaltete Host-Shells; Shadow-DOM-Initialisierung und Ressourcenaktivierung bleiben clientseitig.

CSR-Einstiege erhalten keine implizite SSR-Freigabe. Portable RMTX-Page-Ausgabe unter PHP, weitere Frameworks, Streaming, Cross-Ownership-Portale und universelles natives DOM-Eventreplay sind eigene Folgeprofile. Ein frischer Mount meldet Fallback und behauptet keine erhaltene DOM-Identität. Externe Assets mit tatsächlichem `import.meta` benötigen die konfigurierte Entry-URL `moduleBaseURL`. [SSR und Resume](./rmtx-ssr-resume.md).

## Migration und Sicherheitsupdate

Bestehende Classic-Quellen und URLs bleiben erreichbar. Nutze den [Projektcompiler](./rmtx-projects.md), um Classic- und RMTX-Module gemeinsam zu prüfen. Für XTensions werden gemeinsame fachliche Zustände in RMT Model deklariert und Frameworkrückmeldungen als validierte Intents an Actions gebunden. [Migration und Koexistenz](./xtensions-migration-coexistence-guide.md).

0.9.1 verschärft DOM-, Style-, Dateipfad-, Provider- und Größenprüfungen. Neu abgewiesene unsichere Eingaben dürfen nicht durch einen stillen Fallback wieder zugelassen werden. Der separat versionierte MCP-Server steht auf 0.2.1. Die optionale gemeinsame Motion Policy ergänzt AnimationEngine, Maraca und Page Client. [Changelog](./changelog.md) · [Sicherheitsgrenzen](./xtensions-security-checklist.md).

## Qualifikation des endgültigen Kandidaten

Aktuelle Freigaben müssen die vorgesehenen Node-Lanes, tatsächliche Browser-/Frameworktests, Paket- und Artefaktparität sowie die gemeinsame RMTX-/XTensions-Prüfung belegen. Historische lokale oder CI-Berichte werden nicht auf geänderte Quellen umetikettiert. Veröffentlichungen bleiben ein eigener Schritt.

```bash
npm run release:sync-versions:check
npm run test:rmtx-joint-release
npm run release:rmtx:readiness
```

[Release Verification](./release-verification.md) erklärt die Prüfgrenzen. Die [nativen Komponenten](./rmtx-native-components.md) und [XTensions-Anleitung](./xtensions-authoring-guide.md) beschreiben den produktiven Einsatz ohne interne Entwicklungsberichte vorauszusetzen.
