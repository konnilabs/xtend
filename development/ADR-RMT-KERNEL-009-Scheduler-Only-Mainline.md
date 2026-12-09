# ADR RMT-KERNEL-009: Eigenständiger Scheduler-Kernel und explizite Runtime-Services

- Status: `accepted`; Implementierung und Qualifikation werden getrennt nachgewiesen
- Datum: 2026-12-09
- Paketstand: `0.9.1`; Architekturziel: XTend 1.0
- Vorgänger: [ADR RMT-KERNEL-008](ADR-RMT-KERNEL-008-Single-Scheduler-Microkernel.md)
- Umsetzung: [Mainline-Contract und Arbeitsstand](XTendRMT-Kernel-Mainline-Contract.md)

## Problem

Die mit 0.8 entschiedene einzige Scheduler-Autorität ist vorhanden. Der Begriff „Kernel“ bezeichnete zugleich den Scheduler, große Runtime-Bundles und zahlreiche Hilfsbibliotheken. Der bisherige KernelLab-Pfad kontrollierte den separaten Scheduler, baute ihn aber nicht aus einer eigenständigen Paketquelle. Host-Erkennung, Performance-Berichte, Template-Rendering und fachliche Projektionen erschwerten dadurch die Prüfung einer minimalen Kernel-Abhängigkeit.

## Entscheidung

`@ccslabs/xtend-rmt-kernel` ist das eigenständige Scheduler-Paket. Seine kanonischen Quellen sind `rmt-kernel/src/scheduler.js` und die zugehörigen Deklarationen; KernelLab erzeugt `rmt-kernel/dist/scheduler.js` und `rmt-kernel/dist/scheduler.d.ts`. Das Paket besitzt keine Runtime-Abhängigkeit von XTendRMT, Fabric, UI, Compiler, DOM, Rich Text, Motion, Performance-Reporting oder Produkt-Komposition. Die Paketversion bleibt mit der bestehenden `0.9.1`-Linie synchron; dies erteilt keine Veröffentlichungsfreigabe.

Der Kernel besitzt ausschließlich die Queue, Prioritätsauswahl, Job- und Handle-Lebenszyklen, kooperative Fortsetzungen, Cancellation, Timeout, Coalescing und begrenzte Scheduler-Diagnosen. Ein abstrakter Scheduler-Host-Port liefert Uhr, Microtasks, Timer, Abort und optionale Paint-/Idle-/native Task-Aufrufe. Konkrete Host-Erkennung und Default-Komposition gehören zum externen `scheduler-host`-Adapter.

Alle Hilfsbibliotheken sind Services oder Adapter außerhalb dieses Pakets. Dazu gehören State, Commands, Resources, Templates, DOM-Renderer, Trust/Sanitizing, Panic/Recovery-Policy, Performance-Signalgewinnung und Reporting, Rich-Text-Projektion, Motion, Surface-Lifecycle, Prewarm, Worker/SSR und Maraca-Komposition. Der Scheduler konsumiert deren generische Work-Intents und Signale; er importiert ihre Implementierungen nicht. Panic-Blocking, Cancellation und Fehlerzustände bleiben Teil des Jobvertrags. Die Trust-Entscheidung vor einem DOM-Commit bleibt bei den zuständigen Trust- und Renderer-Services.

Registry, Maraca, Fabric, Browser-/Detached-/Worker-/SSR-Komposition und Kompatibilitätsfassaden verwenden dieselbe explizit injizierte Scheduler-Instanz. Ein Paketimport erzeugt keine Queue und keinen globalen Runtime-Boot. Fabric erhält keine zweite Ausführungsqueue. Optionale Services dürfen weder eine zweite Scheduler-Autorität noch einen ungeprüften DOM-Commit-Pfad eröffnen.

## Kompatibilität und Exporte

Die bisherigen `@ccslabs/xtend-rmt/kernel-scheduler`- und `@ccslabs/xtend/rmt/kernel-scheduler`-Einstiege bleiben delegierende Fassaden. Runtime-Barrels bleiben Runtime-Komposition und werden nicht als Kernel-Quelle verwendet. Weitere eigenständige Einstiegspunkte sind `scheduler-host`, `performance-runtime`, `dom-renderer` und `rich-text-adapter` im RMT-Paket sowie `performance-reporting` im Compiler-Paket. Typen, Package-Exports und installierte Consumer werden gemeinsam geprüft.

Eine Quell- oder Paketverschiebung benennt bestehende serialisierte Records nicht um. Die Legacy-Verträge für Renderer, Portable Render, Page Manifest, Page Response und Page Wire bleiben mindestens während 0.9 und 0.10 unterstützt. Eine Entfernung erfolgt frühestens mit 1.0 nach dokumentierter Migration; 0.11 ist kein automatischer Sunset. Neue inkompatible Formen erhalten neue Schema-IDs. Historische Released-Hashes bleiben erhalten. Siehe [Renderer-/SSR-ADR](ADR-XTend-0.9-Renderer-SSR-Resume.md).

## Source of Truth und Builds

Das lokale Source-Manifest `xtendrmt/kernel/rmt-kernel-sources.json` und die darin deklarierten unabhängigen Quellen sind maßgeblich. Das Microkernel-Ziel verweist auf `rmt-kernel/src/`; Runtime-Service-Ziele bleiben getrennt. Generierte Kernel-, Runtime-, Typ-, Schema-, Manifest- und Kompatibilitätsartefakte sind Ausgaben. Manuelles Bundle-Patching ist kein zulässiger produktiver Buildpfad. Historische externe Upstream-/Patchregeln im RKSH-Artifact-Parity-Contract sind durch diese Entscheidung ersetzt.

KernelLab muss aus einem sauberen Quellstand reproduzierbar dieselben Ausgaben erzeugen und im Check-Modus Drift ablehnen. Statische Importkanten, deklarierte Ports/Capabilities/Ownership, Paketinhalt, Bytebudgets und Consumer-Auflösung werden geprüft. Vorhandene RKFA- und RKSH-Arbeitspakete bleiben geschlossene Historie; neue Lücken werden im Mainline-Contract geführt.

## Konsequenzen und Abnahme

- Ein Scheduler-only-Import und das Kernel-Tarball enthalten keine Hilfsbibliotheken.
- Host-Adapter und Services werden ausdrücklich komponiert; Browser-Optimierungen behalten portable Fallbacks.
- Alte öffentliche Einstiege bleiben nutzbar und lösen auf denselben Kernel-Vertrag auf.
- Source-/Dist-/Typ-/Manifest-/Package-Drift muss den Check blockieren.
- Release-Evidence bindet einen finalen Commit und identische Kandidatenbytes an die gepinnten Node-24-/Node-26-Consumer und die vorgeschriebenen Core-, Browser-Security-, PHP-/Laravel- und MCP-Gates.
- Eine lokale Build- oder Testausführung ist keine vollständige Releasequalifikation. Core-only Authority, FirstRelease-Guard und separate Publish-Freigabe bleiben unverändert.
