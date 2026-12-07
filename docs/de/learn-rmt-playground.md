# RMT Playground

Der RMT Playground startet mit RMTX-Profil 8 und einer nativen CSR-Vorschau. Die Sprachauswahl bietet weiterhin RMT Classic; beide Editorstände bleiben während der Sitzung erhalten. Editor, Diagnosen, Core-JSON und Vorschau verwenden die gemeinsame XTend-Toolingpipeline.

## Ausprobieren

Der interaktive Playground wird unter diesem Artikel gerendert. Ändere die Quelle, danach läuft der Compiler nach einem kurzen Debounce. Diagnosen zeigen Zeilen- und Spaltenbereiche, wenn der Compiler sie bereitstellt.

```rmt
template learn.rmt.playground {
  state preview.message type object preserve {
    initial {
      id "hello"
      text "Hello from the playground"
      tone "success"
    }
  }

  selector preview.message from state preview.message {
    output PreviewMessage
  }

  surface preview.card kind card component x-status {
    source selector preview.message
    key message.id

    lane visible weight 80 {
      hydrate preview-card from selector preview.message
    }
  }
}
```

## Sicherheitsmodell

Der Compile-Endpunkt akzeptiert nur POST-Anfragen, begrenzt die Quellgröße und liefert JSON-Diagnosen plus Core-Ausgabe. Die Preview-Surface rendert eine strukturierte Zusammenfassung mit DOM-APIs, nicht mit `innerHTML`.

## Maraca Runtime Preview

Der Playground sendet erfolgreiche Quellen zusätzlich mit `playgroundMode: "maraca-preview"` an `docs/index.php?xtend-rmt-playground=compile`. Die Antwort enthält weiter `coreJson` und `preview`, ergänzt aber `maraca.schema = "xtend.docs.rmt-playground.maraca-preview.v1"` mit Feature-Status für `orchestration`, `kernel`, `hydration`, `validation` und `transitions`.

Wähle im Preset-Menü `Customer Service Kernel`, um die App aus `tools/rmt-language/fixtures/kernel-orchestration-contract.rmt` im Browser zu starten. Die Preview lädt nur die whitelisted Runtime-Module aus `DOCS_RMT_PLAYGROUND_MARACA_RUNTIME_MODULES`, materialisiert die Surfaces in einem isolierten Root, routet DOM-Events an RMT-Actions, patcht Validation-Gates wie `product.service.nextContact` und protokolliert Transition-Events wie `xtend-maraca:surface-transition-start`.

Für Browser-Smokes steht `window.xtendDocsRmtPlaygroundLastMaraca` bereit. Ein erfolgreicher Snapshot enthält Kernel-, Validation- und Transition-Zähler; die lokale Gate-Prüfung ist `node scripts/run_xtend_tests.js rmt-playground-docs rmt-playground-security --json`.

## Vom Playground Zum Bundle

Nutze den Playground für schnelle Syntax- und Modelltests, aber verlasse dich für produktive App-Orchestrierung auf Maraca. Kopiere ein funktionierendes Beispiel in eine `.rmt` Datei, ergänze echte Portals, Validation und Transitions und baue es danach mit `xt maraca build`. So prüfst du denselben RMT-Ausdruck gegen Bundle-Report, Kernel-Plan und Browser Bridge statt nur gegen die Preview-Ausgabe.

## Nächster Schritt

Schließe den Lernpfad mit [Nächste Schritte](./learn-rmt-next-steps.md) ab.

## Aktueller Quellstand und Compiler-Backend

Der Playground hält höchstens einen Compile-/Diagnose-Request gleichzeitig aktiv und merkt sich je Operation nur den neuesten wartenden Stand. Automatisches Kompilieren wartet 300 ms, Diagnose 160 ms; Run führt den neuesten Stand ohne weitere Debounce aus. Veraltete Antworten, Preset-Ladevorgänge und Preview-Boots dürfen keinen neueren Stand überschreiben. Beim Verlassen werden Fetch, Scheduler und Preview-Runtime freigegeben. Eine neue Vorschau bootet weiterhin vollständig; es gibt keinen Live-DOM-Patch.

Das Backend ist standardmäßig `legacy`. Hosts können [Hydrangea JIT](./rmt-jit-hydrangea.md) explizit aktivieren, um Compile, Safe Preview und Maraca-Vorbereitung in einem Node-Prozess zu bündeln und verifizierte Framework-Artefakte wiederzuverwenden. Request-Koordination und Generationsschutz gelten unabhängig von diesem Backend-Schalter.


## Native RMTX-Vorschau

Die vier Presets zeigen Text, State/Action/Event, eine bedingte Ansicht und Komponenten mit typisierten Repeat-Keys. Ein Klick auf den Button liefert ein validiertes Event an eine Action; der Modelcommit aktualisiert die native Darstellung. Es wird kein aus dem Editor erzeugtes JavaScript ausgeführt.

Die begrenzte Browserumgebung erlaubt native Container und `x-button`, `x-header`, `x-status`, `x-alert`, `x-progress` und `x-spinner`. Benötigte zusätzliche Hostdienste, weitere Komponenten, Frameworkprovider, Dateisystemimporte und Effects gehören in ein [lokales RMTX-Projekt](./rmtx-projects.md). Der Quelltext bleibt auf 64 KiB begrenzt; eine konservative Repeat-Prüfung begrenzt die native Vorschau auf 1000 Knoten.

Compile- und Diagnoseanfragen enthalten Sprache und Profil. Native RMTX-Anfragen verwenden Antwortvertrag v2 und Tooling-Bridge v2; ältere Anfragen ohne Sprachangabe bleiben Classic v1. Hydrangea nutzt dieselbe RMTX-Projektpipeline. Sprach-, Preset- und Routenwechsel verwerfen alte Antworten und geben native Owner, Controller und Fabricressourcen frei. [RMTX Authoring](./rmtx-authoring.md) erklärt die Syntax.
