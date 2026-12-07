# XTensions Authoring Guide

Für neue RMTX-Projekte beginne mit **XTensions 2.0: kontrollierter State und Provider** weiter unten sowie dem ausführbaren React-/Vue-Beispiel. Die folgenden HostController-Abschnitte beschreiben weiterhin unterstützte Adapterintegrationen.

Eine XTension bindet eine bestehende Framework- oder Library-Insel kontrolliert an eine XTend- oder RMT-App an. Sie ist sinnvoll, wenn ein Team eine vorhandene React-, Vue-, Three.js-, OpenUI5-, Angular- oder imperative Oberfläche weiterverwenden muss. Für neue XTend-Komponenten bleibt die native Web-Component-Oberfläche der einfachere Standard.

Der Kernel sieht dabei keine Framework-Objekte. Er arbeitet mit serialisierbaren Lifecycle-, Capability-, Signal-, Event- und Diagnostic-Records. Der HostController übersetzt zwischen diesen Records und der konkreten Runtime.

## Voraussetzungen

Bevor du einen Adapter implementierst, kläre:

- welches Host-Element und welche Surface der Adapter besitzt;
- wer die externe Runtime bereitstellt;
- welche Props oder Signale die Insel akzeptiert;
- welche Events sie nach oben meldet;
- wie Listener, Timer, Observer, Worker und Render-Loops beendet werden;
- welcher Fallback ohne Framework-Runtime sichtbar bleibt.

Framework-Pakete werden als externe oder host-provided Peers klassifiziert. Sie gehören nicht als versteckte Root-Dependency oder vendorte Kopie in XTend.

## HostController implementieren

Ein HostController stellt einen kleinen Lifecycle bereit. Das folgende Beispiel zeigt die Form, nicht eine Framework-Implementierung:

```js
const controller = {
  mount(target, initialProps) {
    return { status: 'mounted', target, initialProps };
  },
  update(signal) {
    return { status: 'updated', signal };
  },
  suspend(reason) {
    return { status: 'suspended', reason };
  },
  resume(reason) {
    return { status: 'resumed', reason };
  },
  reportError(error) {
    return { status: 'error', message: error.message };
  },
  unmount(reason) {
    return { status: 'unmounted', reason };
  },
  snapshot() {
    return { status: 'ready' };
  }
};
```

`mount()` besitzt das Host-Element ab dem erfolgreichen Mount. `unmount()` muss jeden im Lifecycle angelegten Seiteneffekt entfernen. Ein Adapter darf nicht voraussetzen, dass die Shell nach einem Fehler neu geladen wird.

## Manifest und Capabilities beschreiben

Das projektlokale Maraca-Manifest benennt Identität, Version, Entry, Integrity, Runtime-Abhängigkeiten, benötigte Host-Capabilities und Fallback. Die Runtime Capability Registry entscheidet, ob die XTension `ready`, `degraded` oder `policy-blocked` startet.

```js
const adapterRecord = {
  id: 'customer.react.dashboard',
  framework: 'react',
  version: '1.2.0',
  entry: {
    module: './customer/react-dashboard-adapter.js',
    exportName: 'createDashboardAdapter',
    dynamicImport: true
  },
  dependencies: [
    {
      name: 'react',
      versionRange: '18.x || 19.x',
      classification: 'host-provided',
      bundled: false
    }
  ],
  fallback: {
    mode: 'native-placeholder',
    message: 'Dashboard runtime unavailable'
  }
};
```

Ein Manifest ist Provenance und Policy-Eingabe. Es lädt nicht eigenmächtig eine unbekannte Runtime aus dem Netz.

## Signale und Events anbinden

Downstream-Kommunikation läuft als KernelSignal über Fabric-Lanes. Upstream-Kommunikation wird als SurfaceEvent mit Owner, Richtung, Payload-Schema und Trust Boundary veröffentlicht. Reiche keine Framework-Contexts, DOM-Events oder Klasseninstanzen über diese Grenze.

Wähle die Lane nach Nutzerwirkung. Eine sichtbare Eingabe kann `user-blocking` benötigen; Diagnoseexport oder Preload gehört in eine Hintergrund-Lane. Framework-Scheduler dürfen Hints liefern, besitzen aber nicht die Kernel-Priorität.

## Fehler und Fallback behandeln

Wenn Peer-Runtime, Capability, Integrity oder Policy fehlt, mountet der Host die Insel nicht halb. Er erzeugt einen Diagnostic Record und zeigt den deklarativen Fallback. Andere Surfaces, Navigation und Kernel-Arbeit müssen bedienbar bleiben.

Fehler innerhalb der Insel laufen über `reportError()`. Bewahre Framework-Stacks nur dort auf, wo die Redaction-Policy sie erlaubt. Der serialisierte XTend-Diagnostic enthält eine stabile Fehlerklasse, Surface, Lifecycle-Phase und Korrelation, aber keine Secrets.

## Adapter prüfen

Führe zuerst die gemeinsamen Contracts aus und danach die Suite deines Adapters:

```bash
node scripts/run_xtend_tests.js xtensions-host-controller xtensions-signal-bridge xtensions-runtime-capability-registry --json
node scripts/run_xtend_tests.js xtensions-security-integrity-gate --json
```

Für React und Vue stehen zusätzliche Host-Adapter-Suiten bereit. Imperative Canvas- oder WebGL-Hosts brauchen außerdem einen Browser-Smoke, der Render-Loop, Resize-Observer und GPU-Ressourcen nach `unmount()` als beendet nachweist.

Das erwartete Ergebnis ist ein `ready`-Adapter mit vollständigem Cleanup. Ein fehlender Peer muss reproduzierbar `degraded` oder `policy-blocked` ergeben, ohne die Shell zu blockieren.

## Fehlerbehebung

Bleibt ein Adapter `blocked`, prüfe zuerst Dependency-Klassifikation, Host-Capabilities, Integrity und Fallback. Eine Framework-Abhängigkeit mit `bundled: true` verletzt bei host-provided Runtimes die Boundary.

Bleiben Listener nach `unmount()` aktiv, führe alle Registrierungen durch einen adaptereigenen Cleanup-Stack. Verlasse dich nicht auf das Framework, wenn der Host zusätzliche Observer oder Fabric-Subscriptions angelegt hat.

Werden Events nicht empfangen, vergleiche Richtung, Owner, Payload-Schema und Lane. Ein direkter globaler Eventbus zwischen zwei Framework-Inseln gehört nicht zum XTensions-Vertrag.

## Nächste Schritte

- [XTensions Migration und Coexistence](./xtensions-migration-coexistence-guide.md)
- [XTensions Security Checklist](./xtensions-security-checklist.md)
- [XTend Fabric](./xtend-fabric.md)
- [Supply Chain Checks](./supply-chain-gates.md)
- [XScaler-Protokoll](./xscaler-protocol.md)


## XTensions 2.0: kontrollierter State und Provider

In XTend 0.9.1 besitzt RMT Model den kontrollierten fachlichen Zustand. Ein Provider erhält DTO-Props und sendet validierte Intents an deklarierte Actions zurück. Privater Frameworkzustand darf ausschließlich lokale UI-Aufgaben behalten. Die Zahl `1` und der String `"1"` sind unterschiedliche Instanzkeys; Repeat-, Owner- und Generationgrenzen bleiben auch bei verzögerten Antworten erhalten.

`RMT.XTension` benennt den Provider, seine owning Surface, Lane, Props und Intentzuordnung. `rmtx.providers.json` verwendet `xtend.maraca.rmtx-providers.v1`; der Build prüft Modul, Export, Interface, transitive Quellen und gemeinsame exakte Peers. Normales Provider-TSX ist ausführbarer Providercode und kein deklaratives RMTX-Modul. Die [Projektanleitung](./rmtx-projects.md) zeigt den regulären CLI-Pfad.

## URL, Scheduling und Cleanup

URL-/History-Restore darf nur ausdrücklich freigegebene Modelpfade verändern. Validierte Intents laufen als Business-Actions über den Modelbesitzer. Kernel und Fabric planen die tatsächlich zugelassenen Operationen; ein Adapter verspricht keine allgemeine Präemption des privaten Framework-Schedulers. Suspend, Cancellation und Unmount widerrufen Besitzerrechte und räumen Fetches, Listener, Timer und Renderloops auf.

## Migration, SSR und Grenzen

Überführe gemeinsam benötigten Zustand zuerst in deklarierte Model-Slices. Ersetze danach direkte Frameworkkommunikation durch Props und typisierte Intents und prüfe fehlende Peers, falsche Keys, veraltete Antworten und Cleanup. React/Vue und native Inhalte unterstützen den getrennten synchronen Node-SSR-Pfad mit Restore vor Adoption und Replay. [SSR und Resume](./rmtx-ssr-resume.md) beschreibt Signatur, Fallback und Identität. Daraus folgt keine entsprechende SSR-Freigabe für Angular, OpenUI5 oder Three.js.

Verwende [RMTX Authoring](./rmtx-authoring.md) für vollständige native Beispiele. Die bestehenden HostController-Verträge bleiben für ihre dokumentierten Integrationen gültig; sie ersetzen nicht den kontrollierten State-/Providervertrag von XTensions 2.0.


## Ausführbares React-/Vue-Projekt

`docs/examples/xtensions/app.rmtx` verbindet eine React-Galerie und eine Vue-Sortierung mit einem gemeinsamen kontrollierten Model. Die Providerdateien und ihre Interfaces liegen neben der gepinnten `rmtx.providers.json`. Props fließen in die Provider; `selectImage` und `changeSort` fließen als DTO-Intents zurück in Actions.

Führe diese Befehle im Repository aus. Die Peerinstallation gehört nur zum Beispiel; das Framework übernimmt diese Abhängigkeiten nicht versteckt.

```bash
cd docs/examples/xtensions
npm install
npm run check
npm run build
```

Das Beispiel liefert CSR. Für synchrones SSR muss der eigene [SSR-Buildvertrag](./rmtx-ssr-resume.md) einschließlich Signierer, tatsächlichen Peers und Restore/Replay verwendet werden. Änderungen an Providerbytes oder Interfaces erfordern aktualisierte explizite Hashpins.

Starte danach im Repository einen statischen HTTP-Server, etwa `php -S 127.0.0.1:8080`, und öffne `/docs/examples/xtensions/index.html`. Das Beispiel lädt die lokal gebauten Peers und zeigt beide kontrollierten Provider. Es benötigt keine CDN-Imports.
