# RMTX Sprachreferenz

Diese Referenz beschreibt die geschlossenen Sourceprofile von XTend 0.9.1. Parser-/Compilerfähigkeit, gewähltes Quellprofil, resultierendes Schema und Paketversion sind unabhängige Versionsachsen. Ein höheres Modul-API aktiviert kein höheres Quellprofil automatisch.

## Quellprofile

| Profil | Ergänzung |
| --- | --- |
| 1.0.0 | Deklarative TSX-Grammatik, qualifizierte Operatoren und gemeinsames Classic-Backend; Default des rohen Compilers |
| 2.0.0 | Strukturierte Selektoren und Abhängigkeitsberichte |
| 3.0.0 | Keyed Hosts, Repeat/Presence und Eventguards |
| 4.0.0 | Orchestrierung, Providerkomposition und validierte Actioneingaben |
| 5.0.0 | Native View/Element/Text, Viewbedingungen und native DOM-Wiederholungen |
| 6.0.0 | Native Mount-Zulassung und Lifecyclebedingungen |
| 7.0.0 | Weitere Lifecycleoperationen, ganze Surface-Wiederholungen, native Eventkeys und öffentliche Slots |
| 8.0.0 | Verwalteter nativer Komponentenkatalog mit getrennten UI-, Plattform- und Dienstrollen |

## Compiler verwenden

```js
const { compileRmtxSource } = require('@ccslabs/xtend/rmt-language/rmtx-compiler');
const result = compileRmtxSource({ text: source, filePath: 'src/app.rmtx' }, {
  syntaxVersion: '8.0.0'
});
if (!result.ok) console.error(result.diagnostics);
```

`source` ist der eingelesene Autorentext. Für Imports und semantische Typprüfung verwende den Projektcompiler mit `rmtxSyntaxVersion`, nicht diesen rohen Einzeldateieingang. Erfolgreiche Ergebnisse enthalten `sourceProfile`, `coreDocument`, `coreJson` und abgeleitete Pläne. Fehler behalten Quellbereiche und dürfen keine ungeprüften Artefakte erzeugen.

## Operatoren und Kontexte

`RMT.Program` bildet die Wurzel. `State`, `Selector`, `Action`, `Surface` und `Lane` definieren das Anwendungsmodell. `View`, `Element`, `Text`, `Component` und `Slot` beschreiben native Darstellung. `When` und `Repeat` besitzen profilabhängige Kindkontexte. `On` verbindet freigegebene Events mit Actions. `XTension` benennt einen explizit konfigurierten Provider. Die vollständigen Felder und Kindkontexte kommen aus dem versionierten Operatorprofil des SDK; unbekannte Kombinationen werden abgewiesen.

## Kompatibilität und Zielgrenzen

Profile 1–7 behalten ihre bisherigen Verträge. Neue native Beispiele wählen Profil 8 ausdrücklich. CSR-Einstiege erhalten keine automatische SSR-Freigabe; nutze den eigenen [SSR-/Resume-Einstieg](./rmtx-ssr-resume.md). [Gemischte Projekte](./rmtx-projects.md) können Classic- und RMTX-Quellen verbinden, ohne technische Classic-Wirekennungen umzubenennen.

Der gemeinsame Backendvertrag heißt `xtend.rmt.classic.compiler-contract.v1`. Das vollständige Profilergebnis von Source8 verwendet `xtend.rmtx.compile-result.v8`.
