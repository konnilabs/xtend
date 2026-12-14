# XTend

**English (primary)** | [Deutsch](#deutsch)

<a id="english"></a>

## English

XTend is a native-first toolkit for building web application shells. Use its Web Components directly in HTML, import just the JavaScript modules you need, or build a declarative application with RMTX and Maraca. You don't need React or Vue to use XTend.

**This repository describes the 0.9.1 source line.** Check [npm](https://www.npmjs.com/package/@ccslabs/xtend) for published versions and the [0.9.1 scope](./docs/en/release-0-9.md) for what the source supports. A version in the repository is not an npm release.

### Choose a starting point

| If you want to … | Start here |
| --- | --- |
| Add browser-native components to an HTML page without an XTend build | [XTend Classic](./docs/en/xtend-classic.md), with `xtend-loader.js` and the component manifest |
| Use selected APIs from JavaScript or TypeScript | [ESM Registry](./docs/en/esm-registry.md), with named imports and explicit startup |
| Build a new declarative application | [RMTX Quick Start](./docs/en/rmtx-quick-start.md), with the XTend CLI and `xt maraca build` |
| Keep existing `.rmt` sources or add React/Vue islands | [RMT Classic](./docs/en/learn-rmt.md) · [XTensions migration and coexistence](./docs/en/xtensions-migration-coexistence-guide.md) |

RMTX uses TSX-style syntax for declarative UI, state and actions; it does not run as React JSX. Maraca builds the application and connects typed AppServices. Start with native components and add framework islands only where you need them. [AppServices](./docs/en/maraca-app-services.md) · [RMTX SSR and resume](./docs/en/rmtx-ssr-resume.md)

### Install a published version

For the current package on npm, use the command below. It installs npm’s default version, not necessarily the source version described here. Use the source checkout for changes that haven’t been published.

```bash
npm install @ccslabs/xtend
```

### Try the source

From a repository checkout, use Node **24.18.0** with npm **11.17.0**. Node **26.5.0** is a separate CI compatibility lane.

```bash
npm ci
npm run dev:local
```

The [Quick Start](./docs/en/quick-start-guide.md) gives working HTML and ESM examples. For a new RMTX app, use the [RMTX Quick Start](./docs/en/rmtx-quick-start.md) with a CLI matching the source version. The Material preset is for RMT Classic; the RMTX starter uses `--design-kit none`.

### Package portfolio

The versions below are the **targets in this source tree**, not an npm availability list.

| Package | Target | What it provides |
| --- | --- | --- |
| `@ccslabs/xtend` | 0.9.1 | Web Components, explicit Classic loader and the main ESM entry |
| `@ccslabs/xtend-rmt-kernel` | 0.9.1 | Standalone scheduler and job contracts |
| `@ccslabs/xtend-rmt` | 0.9.1 | RMT runtime, host integration and SSR adapters |
| `@ccslabs/xtend-fabric` | 0.9.1 | Scheduling lanes, hydration policies and diagnostics |
| `@ccslabs/xtend-compiler` | 0.9.1 | RMT compiler, parser, linter and language server |
| `@ccslabs/xtend-maraca` | 0.9.1 | App planning, ESM builds, AppServices and build evidence |
| `@ccslabs/xtend-cli` | 0.9.1 | The `xt` command for scaffolding, checking and building |
| `@ccslabs/xtend-xsurface-shard` | 0.9.1 | Server-side sharding of remote surfaces |
| `@ccslabs/xtend-material-core` | 0.1.0 | Opt-in styles, tokens and design-kit recipes |
| `@ccslabs/xtend-material-maraca-tailwind` | 0.1.0 | Opt-in Tailwind provider for Maraca, build-time only |
| `@ccslabs/xtend-mcp` | 0.2.1 | Local MCP server with docs, recipes and XTend tooling for editors and agents |

### Documentation and release status

[Developer Center](./docs/en/README.md) · [Components](./docs/en/components.md) · [Changelog](./docs/en/changelog.md) · [Kernel migration](./docs/en/rmt-kernel-mainline-migration.md) · [XScaler protocol](./docs/en/xscaler-protocol.md)

The [release inventory](./scripts/release/inventory.json) is authoritative for registered package names and groups. CI, sealing a specific source commit, and publishing to npm are separate steps. See the [Core release contract](./development/XTend-Core-Only-Release.md) for verification and publication requirements.

To verify the bilingual package READMEs in a checkout, run `npm run test:scoped-package-readmes`.

Full product apps live in [xtend-demos](https://github.com/konnilabs/xtend-demos). Runnable documentation examples, test fixtures and the local XTend MCP package stay in this repository. Demo app results do not gate Core npm publishing.

### Release evidence

Package metadata in `xtend.epic13PackageExportLock` records the public export contract. See [visual snapshot automation](./docs/en/visual-snapshot-automation.md) for visual release evidence and [Trusted DOM and sanitizing](./docs/en/trusted-dom-sanitizing.md) for DOM boundaries.

Offline-safe network evidence contracts are exposed as `xtend.epic13ConditionalNetworkEvidence` (`xtend.epic13.conditional-network-evidence.v1`) and `xtend.epic13ConditionalNetworkEvidenceCi` (`xtend.epic13.conditional-network-evidence-ci.v1`). Check their local structure with `npm run test:epic13-conditional-network-evidence-ci`; Audit/SBOM capture remains an explicit CI or release-owner action.

[Deutsch](#deutsch) · [Apache License 2.0](./LICENSE)

---

<a id="deutsch"></a>

## Deutsch

[English](#english) · **Deutsch**

XTend ist ein Native-First-Toolkit für Web-App-Shells. Du kannst seine Web Components direkt in HTML einbinden, gezielt JavaScript-Module importieren oder mit RMTX und Maraca eine deklarative Anwendung bauen. React und Vue sind dafür keine Voraussetzung.

**Dieses Repository dokumentiert den Quellstand 0.9.1.** Welche Versionen veröffentlicht sind, siehst du auf [npm](https://www.npmjs.com/package/@ccslabs/xtend). Was der Quellstand unterstützt, steht im [Funktionsumfang von 0.9.1](./docs/de/release-0-9.md). Eine Versionsnummer im Repository ist noch kein npm-Release.

### Welcher Einstieg passt?

| Wenn du … | Fang hier an |
| --- | --- |
| Browsernative Komponenten ohne XTend-Build in HTML einbinden willst | [XTend Classic](./docs/de/xtend-classic.md), mit `xtend-loader.js` und dem Komponentenmanifest |
| Einzelne APIs in JavaScript oder TypeScript nutzen willst | [ESM-Registry](./docs/de/esm-registry.md), mit benannten Importen und explizitem Start |
| Eine neue deklarative Anwendung bauen willst | [RMTX-Schnellstart](./docs/de/rmtx-quick-start.md), mit XTend CLI und `xt maraca build` |
| Bestehende `.rmt`-Quellen behalten oder React-/Vue-Inseln einbinden willst | [RMT Classic](./docs/de/learn-rmt.md) · [XTensions-Migration und Koexistenz](./docs/de/xtensions-migration-coexistence-guide.md) |

RMTX nutzt TSX-ähnliche Syntax für deklarative Oberflächen, State und Actions; es wird nicht als React JSX ausgeführt. Maraca baut die Anwendung und bindet typisierte AppServices an. Native Komponenten sind der Einstieg; Framework-Inseln kannst du bei Bedarf ergänzen. [AppServices](./docs/de/maraca-app-services.md) · [RMTX SSR und Resume](./docs/de/rmtx-ssr-resume.md)

### Veröffentlichte Version installieren

Der folgende Befehl installiert die aktuelle Standardversion auf npm, nicht unbedingt den hier beschriebenen Quellstand. Für noch nicht veröffentlichte Änderungen verwende den lokalen Checkout.

```bash
npm install @ccslabs/xtend
```

### Quellstand ausprobieren

Verwende im lokalen Checkout Node **24.18.0** mit npm **11.17.0**. Node **26.5.0** wird separat in der CI auf Kompatibilität geprüft.

```bash
npm ci
npm run dev:local
```

Der [Schnellstart](./docs/de/quick-start-guide.md) zeigt lauffähige HTML- und ESM-Beispiele. Für eine neue RMTX-App folge dem [RMTX-Schnellstart](./docs/de/rmtx-quick-start.md) mit einer zum Quellstand passenden CLI. Das Material-Preset ist für RMT Classic; der RMTX-Einstieg verwendet `--design-kit none`.

### Paketportfolio

Die Versionen sind **Ziele dieses Quellstands**, keine Liste bereits verfügbarer npm-Versionen.

| Paket | Ziel | Einsatzgebiet |
| --- | --- | --- |
| `@ccslabs/xtend` | 0.9.1 | Web Components, expliziter Classic-Loader und zentraler ESM-Einstieg |
| `@ccslabs/xtend-rmt-kernel` | 0.9.1 | Eigenständiger Scheduler und Job-Verträge |
| `@ccslabs/xtend-rmt` | 0.9.1 | RMT-Runtime, Host-Integration und SSR-Adapter |
| `@ccslabs/xtend-fabric` | 0.9.1 | Scheduling-Lanes, Hydration-Regeln und Diagnosen |
| `@ccslabs/xtend-compiler` | 0.9.1 | RMT-Compiler, Parser, Linter und Language Server |
| `@ccslabs/xtend-maraca` | 0.9.1 | App-Planung, ESM-Builds, AppServices und Build-Nachweise |
| `@ccslabs/xtend-cli` | 0.9.1 | Der Befehl `xt` zum Anlegen, Prüfen und Bauen von Apps |
| `@ccslabs/xtend-xsurface-shard` | 0.9.1 | Serverseitige Aufteilung entfernter Surfaces |
| `@ccslabs/xtend-material-core` | 0.1.0 | Optionale Styles, Tokens und Design-Kit-Rezepte |
| `@ccslabs/xtend-material-maraca-tailwind` | 0.1.0 | Optionaler Tailwind-Provider für Maraca, nur zur Build-Zeit |
| `@ccslabs/xtend-mcp` | 0.2.1 | Lokaler MCP-Server mit Doku, Rezepten und XTend-Werkzeugen für Editoren und Agenten |

### Dokumentation und Release-Status

[Developer Center](./docs/de/README.md) · [Komponenten](./docs/de/components.md) · [Changelog](./docs/de/changelog.md) · [Kernel-Migration](./docs/de/rmt-kernel-mainline-migration.md) · [XScaler-Protokoll](./docs/de/xscaler-protocol.md)

Das [Release-Inventar](./scripts/release/inventory.json) definiert die registrierten Paketnamen und Gruppen. CI, das Versiegeln eines konkreten Quellstands und der npm-Publish sind getrennte Schritte. Die Anforderungen stehen im [Core-Release-Vertrag](./development/XTend-Core-Only-Release.md).

Die zweisprachigen Paket-READMEs prüfst du im Checkout mit `npm run test:scoped-package-readmes`.

Die vollständigen Produkt-Apps liegen in [xtend-demos](https://github.com/konnilabs/xtend-demos). Ausführbare Doku-Beispiele, Test-Fixtures und das lokale XTend-MCP-Paket bleiben hier. Prüfungen der Demo-Apps sind keine Voraussetzung für den Core-Publish auf npm.

### Release-Nachweise

Die Paketmetadaten unter `xtend.epic13PackageExportLock` halten den öffentlichen Exportvertrag fest. Die [Visual-Snapshot-Automation](./docs/de/visual-snapshot-automation.md) beschreibt visuelle Release-Nachweise; [Trusted DOM und Sanitizing](./docs/de/trusted-dom-sanitizing.md) erklärt die DOM-Grenzen.

Die offline prüfbaren Verträge für Netzwerknachweise liegen unter `xtend.epic13ConditionalNetworkEvidence` (`xtend.epic13.conditional-network-evidence.v1`) und `xtend.epic13ConditionalNetworkEvidenceCi` (`xtend.epic13.conditional-network-evidence-ci.v1`). Ihre lokale Struktur prüfst du mit `npm run test:epic13-conditional-network-evidence-ci`; Audit-/SBOM-Nachweise werden weiterhin nur ausdrücklich durch CI oder Release-Verantwortliche erfasst.

[English](#english) · [Apache License 2.0](./LICENSE)
