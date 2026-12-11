# XTendRMT Kernel Mainline Contract

- Contract: `xtend.rmt.kernel-mainline.v1`
- Stand: 2026-12-09
- Status: `implemented-local-qualification`; abschließende Releasequalifikation ausstehend
- Architektur: [ADR RMT-KERNEL-009](ADR-RMT-KERNEL-009-Scheduler-Only-Mainline.md)
- Paketlinie: `0.9.1`; Zielarchitektur für XTend 1.0
- Migration: [Deutsch](../docs/de/rmt-kernel-mainline-migration.md) · [English](../docs/en/rmt-kernel-mainline-migration.md)

## Geltungsbereich

Der Microkernel ist das Paket `@ccslabs/xtend-rmt-kernel`. Es besitzt Scheduling-Mechanismus und den generischen Jobvertrag. Hilfsbibliotheken liegen außerhalb des Pakets und werden über explizite Ports komponiert. Auslagerung bedeutet eine überprüfte Quellen-, Import-, Typ-, Artefakt- und Paketgrenze; allein ein optionales Featureflag genügt nicht.

Kanonisch sind `rmt-kernel/src/scheduler.js`/`scheduler.d.ts`, die Servicequellen im lokalen `xtendrmt/kernel/rmt-kernel-sources.json` und die externen Compat-Factories. `rmt-kernel/dist/` und Runtime-Bundles sind generierte Ausgaben. Die alten Scheduler-Einstiege komponieren den kanonischen Kernel mit Hostprovider und Legacy-Normalisierung. Es gibt keinen produktiven manuellen Bundle-Patchpfad.

## Verbindliche Invarianten

1. Der Kernel importiert keine RMT-/XTend-/Fabric-/UI-/Compiler-/Browser-/Serviceimplementierung. Keine DOM-, CSS-, Template-, Rich-Text-, Motion-, Performance-Reporting-, Prewarm-, Worker- oder SSR-Logik gehört in sein Paket.
2. Scheduler-Host-Fähigkeiten kommen über den generischen Host-Port. Konkrete Hosts und Default-Erkennung sind externe Adapter. Es entsteht keine zweite Queue durch Adapter oder Kompatibilität.
3. Ein Composition Root injiziert genau eine Scheduler-Instanz. Ein Import bootet keine Runtime. Kernel-, Root- und RMT-Einstiege liefern denselben Job-/Handle-Vertrag.
4. Queueauswahl, Fortsetzung, Yield, Cancellation, Timeout, Dispose, Fehler, Panic-Blocking und begrenzte History bleiben konsistent. Kooperative Cancellation beendet kein beliebiges laufendes JavaScript zwangsweise.
5. Trust-, Panic-/Recovery-, Capability- und Ownership-Verträge bleiben End-to-End erhalten. Ein ausgelagerter Service erhält keine implizite Commit-, State- oder Scheduling-Autorität.
6. Performance-Laufzeitsignale und Build-/CI-Reporting sind getrennte Dienste. Rich Text wird nur über einen ausdrücklichen Adapter projiziert; der DOM-Renderer besitzt keine versteckte Markdown-Produktfunktion.
7. Kanonische Quellen, Dist, Typen, Wrapper, Runtime-Bundles, Schema, Manifest und Package-Inhalte sind reproduzierbar und driftgeprüft. Tatsächliche Imports werden zusätzlich zu deklarierten MVC-/Portkanten betrachtet.
8. Bisherige öffentliche Verträge bleiben unterstützt, soweit keine explizite neue Version mit Migration beschlossen ist. Für Renderer-/Page-Legacy gilt die zugesagte Unterstützung mindestens in 0.9/0.10; entfernte Implementierungsorte ändern keine Wire-ID.

## Arbeitspakete dieser Welle

Dies ist die neue Mainline-Welle. Die Statuswerte beschreiben den lokalen Implementierungsstand und keine Releasefreigabe. Die abschließende Qualifikation wird aus tatsächlichen Berichten abgeleitet und hier nicht aus historischen grünen Gates übernommen.

| WP | Ergebnis | Status / verbleibender Nachweis |
| --- | --- | --- |
| WP01 | Zielcontract, Kernel-/Servicegrenze, Kompatibilitäts-ADR und Migration | Implementiert; neue API und erhaltene Compat-Signaturen durch direkte und installierte Type-/Verhaltenstests geprüft |
| WP02 | Gemeinsame Grenzen- und Regression-Gates für Quellen, Imports, Typen, Artefakte und Consumer | Implementiert; gemeinsame Snapshot-/AST-/Layer-Gates, Source-only-Builds, Drift-/Import-/Symlink-Negative geprüft |
| WP03 | Eigenes Kernel-Paket mit kanonischen Quellen und reproduzierbarem KernelLab-Build | Implementiert; Dist-/Package-/Wrapper-Parität, deterministische Hashes und 32/8-KiB-Budgets geprüft |
| WP04 | Consumer-Cutover für Root, RMT, Registry, Fabric, Maraca und Hostpfade | Implementiert; echte isolierte Kernel-Consumer beider Node-Pins, generierte native Importclosure und borrowed-Ownership geprüft |
| WP05 | Job-, Host-, Trust-/Panic-/Recovery-, Capability- und Ownership-Vertragslücken schließen | Implementiert; strikte neue Requests, permissive Altadapter, begrenzte Diagnosen, Timeout-Alias und Scheduling-Authority geprüft |
| WP06 | Hilfsbibliotheken auslagern, Performance-Laufzeit/Reporting und Rich Text/DOM trennen | Implementiert; produktive Service-Importclosure, Reporting-Parität und sichere Rich-Text-Projektion geprüft |
| WP07 | Gemeinsame Qualifikation | Implementiert: gemeinsame Lifecycle-, Host-, Paket-, Consumer- und Messläufe. Lokale Abschlussberichte müssen an den geprüften Commit und dieselben Kandidatenbytes gebunden sein; eine Releasefreigabe bleibt davon getrennt. |
| WP08 | Topographie, Migration, Paket-/Releaseintegration und Statushistorie | Implementiert; deterministischer Quellgraph-Generator und DE/EN-Inventarparität, Paket-/Typ-/Export-/Releaseintegration; Knowledge- und Quellnachweise werden am Abschlussstand erzeugt |

## Kompatibilitätsmatrix

| Alter Einstieg / Verhalten | Mainline-Verhalten |
| --- | --- |
| `@ccslabs/xtend-rmt/kernel-scheduler` | Fassadenpfad zum neuen Kernel mit externem Default-Host |
| `@ccslabs/xtend/rmt/kernel-scheduler` | Erhaltener Root-Fassadenpfad mit demselben Kernel-Vertrag |
| `@ccslabs/xtend-rmt` und `@ccslabs/xtend/rmt` | Runtime-Komposition, kein Scheduler-only-Import |
| Browser-Host-Erkennung im Scheduler-Modul | Externer RMT-`scheduler-host`-Adapter über Host-Port |
| Performance-Runtime mit Reports | RMT-`performance-runtime` und Compiler-`performance-reporting`; vorhandene Runtime-Fassade bleibt kompatibel |
| Rich-Text-/Markdown-Projektion im DOM-Renderer | Expliziter RMT-`rich-text-adapter`; allgemeiner RMT-`dom-renderer` bleibt getrennt |
| Renderer/Portable/Page-Legacy-Records | Bestehende IDs und Semantik mindestens in 0.9/0.10; keine Umbenennung durch Paketverschiebung |

## Geschlossene Historie

RKFA-00 bis RKFA-13 im [Feature-Adoption-Backlog](BACKLOG-RMT-Kernel-Feature-Adoption.md) und RKSH-WP-00 bis RKSH-WP-11 im [Security-Backlog](XTendRMT-Kernel-Sicherheits-Hardening-Backlog.md) bleiben abgeschlossen. Die frühere offline-only App ist Herkunft einiger Services, aber kein Grund, diese ohne Consumerprüfung zu entfernen. Die neue Welle prüft die tatsächliche Paketgrenze und verbleibende Vertragslücken.

## Release- und Evidence-Grenze

Das zusätzliche Kernel-Paket gehört in die Core-Release-Inventur und die exakte Abhängigkeitsclosure. Paketversionen, installierte Consumer, Source-Provenienz und Kandidatenbytes müssen zusammenpassen. Core-only benötigt weiterhin reviewed Authority-/Projection-Evidence, einen sauberen committed Quellstand, immutable Kandidaten und die gepinnten Runtimes. Ein neuer Paketpfad, ein aktualisierter Lock oder ein lokaler Test darf weder veröffentlichte Hashes erfinden noch den FirstRelease-Guard entfernen. Vollständige Bedingungen stehen im [Core-only-Releasevertrag](XTend-Core-Only-Release.md).

## Verifikation und Abschluss

Die konkreten ausführbaren Commands und Report-Schemas folgen dem aktuellen KernelLab- und Testkatalog. Mindestens erforderlich sind Analyze ohne Writes, wiederholter Clean-Build mit identischen Bytes, Check gegen alle generierten Ausgaben, Kernel-/Host-/Consumer-/Service-/Type-/Export-/Artifact-Gates sowie die vollständige vorgeschriebene Releasequalifikation. Fehlende Browser-, Worker-, SSR- oder Release-Evidence wird als fehlend berichtet; erfolgreiche Teilprüfungen ersetzen sie nicht.
