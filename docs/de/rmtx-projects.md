# RMTX und gemischte Projekte

Der Projektcompiler verbindet `.rmt`- und `.rmtx`-Module in einem gemeinsamen Deklarationsgraphen. Die öffentliche Projekt-API ist 1.0.0; Sourceprofile und Tooling-Bridge besitzen eigene Versionsverträge. Nutze Projektprüfung, wenn eine Datei andere deklarative Quellen importiert oder semantische TypeScript-Diagnosen benötigt.

## Imports und Wurzeln

Eine RMTX-Quelle kann eine Classic-Datei mit `RMT.Import path="./shared.rmt"` einbinden. Der Resolver prüft Endungen, Wurzelgrenzen, Symlinks, Zyklen und doppelte Deklarationen. Normale `.tsx`-Provider werden dadurch nicht als deklarative Quellen ausgeführt. Eine fehlende Datei ist ein Fehler an der ursprünglichen Importstelle, kein Anlass für einen stillen Fallback.

## Projekt prüfen

```bash
xt rmt check src/app.rmtx --project --source-syntax rmtx --rmtx-syntax-version 8.0.0 --json
xt rmt watch src/app.rmtx --project --source-syntax rmtx --rmtx-syntax-version 8.0.0 --json
xt maraca build src/app.rmtx --project --source-syntax rmtx --rmtx-syntax-version 8.0.0 --orchestration strict --kernel strict --out dist --json
```

Der Projektdefault ist Profil 8. Gib ihn in reproduzierbaren Beispielen dennoch ausdrücklich an. Compilation Session und Hydrangea unterscheiden Sprache, Dateipfad, Profil und transitive Abhängigkeiten. Änderungen oder Löschungen importierter Dateien invalidieren betroffene Ergebnisse.

## Provider konfigurieren

Die optionale Datei `rmtx.providers.json` an der Projektwurzel verwendet `xtend.maraca.rmtx-providers.v1`. `--rmtx-providers-file` wählt eine andere explizite Datei. Provider-ID, Modul, Export, Interface und gemeinsame Peers werden vor der Ausführung erfasst. Ein TypeScript-Interface allein erteilt keine Laufzeitrechte. [XTensions Authoring](./xtensions-authoring-guide.md) erklärt Props und Intents.

## Editor und MCP

Der Language Server erkennt `.rmtx`, berücksichtigt ungespeicherte Imports und meldet Typfehler auf echte Quellen zurück. Virtuelle TSX-Hilfsdateien sind keine Navigationsziele. CLI und MCP liefern dieselben fachlichen Diagnosen; Projekt-/RMTX-Anfragen verwenden Tooling-Bridge v2. Classic-Reparaturen bleiben Classic-spezifisch. Beginne mit [RMTX lernen](./learn-rmtx.md), wenn noch kein Projekt existiert.
