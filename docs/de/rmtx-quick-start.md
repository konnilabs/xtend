# RMTX Quick Start

Diese Anleitung erstellt eine native Anwendung für XTend 0.9.1. Du benötigst Node >=24 und die XTend CLI. Repositoryentwicklung verwendet die separat dokumentierten gepinnten Node-/npm-Versionen. Ein neuer Scaffold wählt Profil 8 ausdrücklich; der rohe Compiler behält Profil 1 als Default.

## Projekt erstellen

```bash
xt create app --runtime maraca --design-kit none --source-syntax rmtx --out rmtx-app --write --json
```

Der Material-Preset bleibt ein Classic-Preset. Verwende für dieses RMTX-Projekt `--design-kit none`. Behalte erzeugte Providerkonfigurationen und Peer-Abhängigkeiten unter Versionskontrolle.

## Eine View schreiben

Speichere diese vollständige Quelle als `src/app.rmtx`. `RMT.Mount` übernimmt den Surface-Lifecycle; `RMT.View` liefert die native Darstellung. Es wird keine implizite Hydration aus dem Markup abgeleitet.

```rmtx
import { RMT, model } from '@ccslabs/xtend/rmt-language/rmtx';

export default <RMT.Program id="docs.rmtx.text">
  <RMT.State id="message" type="string" initial="Hello RMTX" />
  <RMT.Surface id="main" component="section">
    <RMT.Lane name="visible"><RMT.Mount target="main" /></RMT.Lane>
    <RMT.View>
      <RMT.Element tag="p"><RMT.Text value={model.message} /></RMT.Element>
    </RMT.View>
  </RMT.Surface>
</RMT.Program>;
```

## Prüfen und bauen

```bash
xt rmt check src/app.rmtx --project --source-syntax rmtx --rmtx-syntax-version 8.0.0 --json
xt maraca build src/app.rmtx --project --source-syntax rmtx --rmtx-syntax-version 8.0.0 --orchestration strict --kernel strict --out dist --json
```

Prüfe `ok` und die Diagnosen vor der Auslieferung. Die Dateiendung, die Projektwurzel und das Profil gehören zur Compileridentität. Ein fehlgeschlagener Build darf keine ältere erfolgreiche Vorschau als aktuelles Ergebnis ausgeben.

## Interaktion ergänzen

Öffne das Beispiel im [Playground](./learn-rmt-playground.md) oder verbinde im [Authoring Guide](./rmtx-authoring.md) einen Button mit einer Action. Für den produktiven Host verwende den erzeugten Maraca-Einstieg statt einer selbst geschriebenen zweiten Bootpipeline.
