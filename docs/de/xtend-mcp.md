# XTend MCP 0.2.1

XTend MCP macht die kanonische XTend-Dokumentation, das kuratierte RMT AI Developer Kit und die deterministischen RMT-Werkzeuge über das Model Context Protocol verfügbar. Der Server ist eine Zugriffsschicht, keine neue Wahrheitsquelle.

## Wahrheitsquellen

- `docs/de`, `docs/en` und `docs/menu.json` bleiben die Dokumentationsquellen.
- Das generierte AI Developer Kit bleibt die kuratierte RMT-Wissensquelle.
- Compiler, Linter, Repair-Reporter und Maraca definieren ausführbares Verhalten.
- `@ccslabs/xtend-mcp/knowledge` ist die gemeinsame Retrieval- und Kontextimplementierung für MCP und XTend LLM.

Der deterministische Knowledge-Build übernimmt vollständige Markdown-Dateien einschließlich Überschriften und Codeblöcken. Jede Ressource trägt Locale, Slug, Quellpfad und SHA-256. Der verkürzte Browser-Suchindex wird nicht als MCP-Quelle verwendet.

Bei geänderten Eingaben wird vor dem MCP-Knowledge-Build zuerst das kanonische RMT AI Developer Kit neu exportiert. Der Builder prüft seine Artefakte und alle deklarierten Quellhashes. Veraltete Provenienz wird abgewiesen; ein fehlgeschlagener Build erhält das bisherige Bundle. `check:knowledge` verändert keine Quellen.

Für RMT-Authoring-Konventionen und die zugrunde liegende Sprachgrenze folgt der [RMT Classic-Authoring-Guide](rmt-vnext-authoring.md).

## Installation und stdio

XTend MCP benötigt Node.js 24 oder neuer.

```bash
npm install --global @ccslabs/xtend-mcp
xtend-mcp stdio --workspace /pfad/zum/projekt
```

`stdout` ist ausschließlich für MCP-Frames reserviert; Verbindungs- und Fehlerausgaben gehen nach `stderr`. Ohne `--allow-workspace-write` wird das schreibende Repair-Tool nicht registriert.

## VS Code

Die XTendRMT-VSIX bündelt dasselbe npm-Artefakt und registriert den stdio-Server automatisch. Die Einstellungen sind:

- `xtend.mcp.enabled` – standardmäßig aktiv;
- `xtend.mcp.nodePath` – optionaler Pfad zu Node.js 24 oder neuer;
- `xtend.mcp.allowWorkspaceWrites` – standardmäßig deaktiviert.

Für ein global installiertes Binary kann `.vscode/mcp.json` so aussehen:

```json
{
  "servers": {
    "xtend": {
      "type": "stdio",
      "command": "xtend-mcp",
      "args": ["stdio", "--workspace", "${workspaceFolder}"]
    }
  }
}
```

## Ressourcen und Prompts

Der Server veröffentlicht paginierte DE/EN-Kataloge unter `xtend://docs/catalog/{locale}`, kanonisches Markdown unter `xtend://docs/{locale}/{slug}` sowie Manifest, Referenzen, Rezepte und Kompaktdarstellung des AI Kits unter `xtend://rmt/kit/...`. Weitere Katalogseiten werden über den gelieferten `nextUri` gelesen.

Die sechs MCP-Prompts werden aus den sechs Kit-Rezepten abgeleitet. Ihre fachlichen Inhalte werden nicht im Server dupliziert.

## Tools

- `xtend_knowledge_search` und `xtend_knowledge_context` liefern begrenzte Treffer beziehungsweise RAG-Kontext mit Provenienz.
- `xtend_rmt_diagnostics` und `xtend_rmt_compile_check` prüfen RMT-Quellen ohne Build-Ausgabe.
- `xtend_maraca_plan` erzeugt einen deterministischen Plan.
- `xtend_rmt_repair_plan` plant sichere, gehashte Reparaturen.
- `xtend_rmt_apply_safe_repairs` wendet explizit ausgewählte Reparaturen transaktional an, sofern der Server mit Write-Opt-in gestartet wurde und der Host die Ausführung bestätigt.

Quellwerkzeuge akzeptieren genau `source` oder einen workspace-relativen `path`. Absolute Pfade, Traversal und Symlink-Ausbrüche werden abgewiesen. XTend-Anwendungscode wird nicht ausgeführt.

## Lokales Streamable HTTP

```bash
XTEND_MCP_HTTP_TOKEN="ein-langes-zufaelliges-token" \
  xtend-mcp http --port 31415 --workspace /pfad/zum/projekt
```

Der Server bindet ausschließlich an `127.0.0.1`. `/mcp` verlangt ein pro Prozess gültiges Bearer-Token und prüft Host sowie Origin. Ohne Umgebungsvariable wird ein Token sicher erzeugt und einmalig auf `stderr` ausgegeben. Remote-Betrieb und OAuth gehören nicht zu Version 0.1.

Ein separat betriebener Hosted-Knowledge-Service besitzt einen eigenen Read-only-, Token-, Snapshotheader- und Rezept-Paginierungsvertrag. Er ist nicht mit dem Workspace-Server gleichzusetzen. Ein lokaler Stand kann mit `node products/xtend-mcp/scripts/export-local-bundle.mjs --out /absoluter/pfad/bundle` als geprüftes Deployment-Bundle exportiert werden. Der Nachweis bindet kanonische Dokumente, Kit und relevante Backendquellen und enthält keine Zugangsdaten. Die Hosted-Betriebsart bezeichnet diese Herkunft ausdrücklich als lokalen Worktree mit Ausgangscommit und Inhaltsfingerprint; sie behauptet keinen auf GitHub main veröffentlichten Commit und führt keine verdeckte Upstream-Synchronisierung aus.

## XTend-LLM-Catfooding

`XTEND_LLM_KNOWLEDGE_MODE=direct|mcp|shadow` steuert den Knowledge-Zugriff. `direct` verwendet den gemeinsamen Kern im Prozess, `mcp` ausschließlich den gebündelten stdio-Server und `shadow` vergleicht beide Wege, verwendet aber die direkte Antwort. Der Wechsel des Standards auf `mcp` erfolgt erst nach den definierten Paritäts- und Stabilitäts-Gates.

### Anfragegrenzen und Kompatibilität

Jeder Tool-Aufruf hat ein festes Gesamtbudget von **256 Objektschlüsseln und Array-Einträgen**. Es wird rekursiv über alle Argumente einschließlich unbekannter Felder gezählt, bevor Schema-Validierung oder Tool-Ausführung beginnen. Die Grenze gilt für stdio und HTTP. Zu große Aufrufe liefern einen MCP-Tool-Fehler; der Server bleibt verfügbar. Bestehende Feldgrenzen gelten weiterhin, darunter maximal 100 Repair-IDs, zwei Scopes und sechs Domains. Unbekannte verschachtelte Eingaben, die ein Schema bisher verworfen hat, können nun am Gesamtbudget scheitern.

HTTP-POST-Bodies sind auf **4 MiB (4.194.304 UTF-8-Bytes)** begrenzt, einschließlich des gesamten JSON-RPC-Umschlags, Leerraums und JSON-Escapings. Größere Bodies erhalten HTTP 413, mit Content-Length ebenso wie beim Streaming. Host-, Origin- und Bearer-Token-Prüfungen erfolgen vor dem Lesen des Bodys durch das SDK. Die Byte-Grenze ist unabhängig von der Inline-Quelltextgrenze von 2.000.000 JavaScript-String-Codeeinheiten: Mehrbytezeichen oder escapte Zeichen können das Quelltextschema erfüllen und dennoch die HTTP-Grenze überschreiten. Für große Quellen kann ein Workspace-relativer `path` unter den bestehenden Workspace- und Dateischutzregeln verwendet werden. Für stdio gilt das Gesamtbudget der Tool-Argumente, aber nicht diese HTTP-Body-Grenze.

Das Upgrade auf Server-SDK 2.3.0 allein aktiviert dessen optionale Eingabeschutzfunktion nicht. XTend setzt ausdrücklich `maxToolInputElements: 256` und `maxRequestBodySize: 4194304` gegen das in [GHSA-46jr-4wx8-v453](https://github.com/modelcontextprotocol/typescript-sdk/security/advisories/GHSA-46jr-4wx8-v453) beschriebene Speicherallokationsrisiko bei der Validierung. Diese Grenzen garantieren keinen Schutz gegen jede Form der Speichererschöpfung und ändern weder Authentifizierung noch Workspace-Schreibrechte oder Netzwerkfreigaben.


## RMTX und Projekttooling in 0.9.1

Die Projekttools unterstützen `.rmt` und `.rmtx` mit Sourceprofil 8, gemischten Importgraphen und semantischen Diagnosen. Nutze die v2-Ergebnisse für Projektquellen; Dateibereiche zeigen auf die ursprünglichen Quellen. RMTX wird nicht durch Classic-Reparaturen verändert. Konfigurierte Zugangstokens werden nicht protokolliert. [RMTX-Projekte](./rmtx-projects.md) beschreibt dieselben CLI- und Compilergrenzen.
