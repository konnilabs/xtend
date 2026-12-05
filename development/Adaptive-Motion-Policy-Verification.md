# Adaptive Motion Policy – Implementierung und Verifikation

Stand: 5. Dezember 2026. Implementierung auf Basis von XTend `8f35a82fb2b4e2e0284ccc3b6661cdcaf4bc6a27`.

Die optionale, app-eigene Runtime ist über `@ccslabs/xtend/rmt/motion-policy-runtime` und `@ccslabs/xtend-rmt/motion-policy-runtime` verfügbar. Sie bietet `full`, `auto`, `reduced`, dynamische Systempräferenz, einen lesenden Consumer-Port und explizite App-Steuerung. Maraca und der Page-Client teilen die injizierte Instanz über Seitenwechsel hinweg. Persistenz bleibt in der App. Ohne injizierte Policy wird kein Monitor erzeugt.

KernelLab registriert Model, Controller, Browser-Host-Adapter und Composition mit getrennten Ownership-Domänen. Der Scheduler-Microkernel bleibt unverändert. Die Performance Runtime stellt einen Live-Signal-Port ohne weitere Observer bereit. Die AnimationEngine und der Surface-Fallback verwenden eigene XUtils-Lifecycle-Handles; native und CSS-Übergänge werden genau einmal abgeschlossen und aufgeräumt. Die Demo verwendet ebenfalls ausschließlich eigene Handles.

## Leistungsnachweis mit Produktionsmodulen

Fünf Warmups und 30 Messungen je Fall; 150 ausgewertete Messfenster mit jeweils denselben vier Runden über 3,2 Sekunden. Chromium 156 mit SwiftShader, angeforderte Fenstergröße 1440 × 1100, tatsächlicher Viewport 1440 × 957 bei DPR 1. Im Lastfall teilen sich Chromium und vier begrenzte Worker einen logischen CPU-Kern. Die App enthält keine künstliche Busy-Schleife.

| Fall | Modus | Chromium-CPU-Zeit, Median | Frame-Lieferabstand, gepooltes p95 |
| --- | --- | ---: | ---: |
| 16 Blur-Surfaces, CPU-Konkurrenz | full | 570 ms | 86,9 ms |
| 16 Blur-Surfaces, CPU-Konkurrenz | auto | 250 ms | 21,0 ms |
| 16 Blur-Surfaces, CPU-Konkurrenz | reduced | 170 ms | 20,4 ms |
| 1 Slide-Surface, ohne Zusatzlast | full | 265 ms | 17,0 ms |
| 1 Slide-Surface, ohne Zusatzlast | auto | 280 ms | 17,0 ms |

Damit sind die Ziele erreicht: mindestens 20 % weniger CPU unter Last (gemessen etwa 56 %), Auto-p95 höchstens 1,5 × Reduced und höchstens 5 % p95-Regressionsbudget ohne Zusatzlast. Auto ist kein Versprechen ohne CPU-Overhead; in der unbelasteten Reihe lag die CPU-Zeit um 15 ms pro Fenster höher. Alle Fenster bestanden die Abschluss-/Cleanup-Prüfungen. Es blieben keine nativen Animationen oder aktiven Engine-Records zurück.

Die geprüften Produktionsquellen blieben während der Messreihe unverändert. Der eingecheckte Datensatz `tests/performance/evidence/adaptive-motion-cloud-2026-12-05.json` bindet Source- und Harness-Hashes sowie den Hash der Rohdaten. Vollständige Rohdaten und die maschinenlesbare Qualifikation liegen unter `.xtend-test-results/adaptive-motion/`. Reproduktion: `npm run test:rmt-adaptive-motion:performance`; ein `--quick`-Lauf ist ausdrücklich keine Qualifikation.

## Funktionale und Paketprüfung

Die adaptive Suite umfasst 18 Verhaltenstests plus einen echten TypeScript-Consumer: Root-/Scoped-Exports, Performance-Port und lesender Consumer-Vertrag. Geprüft werden beide Lastpfade, gesunde 60/120Hz-Zustellung, Erholung, Sichtbarkeit, Systempräferenz, fehlende APIs, App-Isolation, native/CSS-Handles, Surface-Gates, Supersession, Dispose und Page-Commits. Die 60/120Hz-Tests sind deterministische Simulationen, keine Gerätefreigabe.

Weitere betroffene Gates: Maraca-Transitions, SSR-Pages einschließlich isoliert gepackter Node-Runtime, Maraca-Package-Exports, KernelLab, Artefakt-Parität, RMT-Type-Exports, AnimationEngine-Dokumentation und Motion/Contrast. Der abschließende Runner-Bericht liegt in `.xtend-test-results/xtend-test-execution.json`.

## Grenzen und offener Shell-Befund

Die Doku-Browserprüfung meldet `Incompatible existing custom element: x-icon`. Der unveränderte Vergleichs-Checkout zeigt dieselben zwei Fehler. Hydration, reservierte Geometrie und Replay waren erfolgreich; dieser bestehende Shell-Konflikt wird durch die Policy-Änderung nicht behoben. Der Smoke-Test erhält seine erste Fehleraufzeichnung und prüft zusätzlich die neue Modusverdrahtung.

Die Cloud-Messung mit Software-Rendering ersetzt keine Hardware-GPU-, mobilen oder physischen 60/120Hz-Tests. Diese bleiben vor einer Produktionsfreigabe erforderlich. Gemessen wurden Frame-Callback-Lieferintervalle und Browser-Prozess-CPU, keine tatsächliche Display-Präsentation, Energieaufnahme oder Feld-INP. Eigenständige Classic-/CSS-Animationen und das erzwungene Beenden beliebiger App-Hooks bleiben außerhalb des Features.
