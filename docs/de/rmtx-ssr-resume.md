# RMTX SSR und Resume

XTend 0.9.1 unterstützt native RMTX-Inhalte und React-/Vue-Provider mit CSR und synchronem Node-SSR. Dieser SSR-Pfad besitzt einen eigenen Build- und Browsereinstieg. Ein erfolgreicher CSR-Build ist kein SSR-Nachweis, und ein sichtbarer frischer Mount ist keine Adoption vorhandener DOM-Knoten.

## Build und Serveraufruf

Verwende `buildMaracaRmtxSSRBundleAsync` für den expliziten SSR-Build. Er verlangt Produktion, `lazy:none` sowie strikten Kernel und strikte Orchestrierung. Der Node-Aufruf erhält das erfolgreiche innere `result.build`, einen frischen vertrauenswürdigen Dokumentroot, reale Fabricports und den konfigurierten Signierer. Der erzeugte Browserexport heißt `createXtendRmtxSSR`.

```js
const { buildMaracaRmtxSSRBundleAsync } = require('@ccslabs/xtend-maraca');
const input = {
  source: 'app.rmtx', sourceSyntax: 'rmtx', rmtxSyntaxVersion: '8.0.0',
  profile: 'production', lazy: 'none', orchestration: 'strict', kernel: 'strict',
  hydration: 'off', validation: 'off', transitions: 'off', out: 'dist-ssr'
};
const result = await buildMaracaRmtxSSRBundleAsync({
  schema: 'xtend.maraca.rmtx-ssr-build-options.v1', input
}, { rootDir });
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
```

## Rendern und Browser-Übergabe

Der Host stellt je Anfrage ein frisches DOM-Dokument und Root bereit. `fabric` ist die tatsächliche Fabric-Instanz; `sign` signiert kanonische Antwortdaten mit dem Serverschlüssel. Dieser Schlüssel bleibt auf dem Server. Providerprojekte liefern zusätzlich zugelassene `xtensions`-Grants und genau einen Peerloader. Das ausführbare React-/Vue-Projekt unter `docs/examples/xtensions` liefert Quellen und gepinnte Interfaces für einen solchen Build.

```js
const { renderMaracaXTensionSSR } = require('@ccslabs/xtend-maraca/xtension-composition');
const response = await renderMaracaXTensionSSR({
  schema: 'xtend.maraca.xtension-ssr-render-options.v3',
  build: result.build, documentTarget, root, fabric,
  generation: requestId, expiresInMs: 60000, sign,
  xtensions: providerOptions // omit for native-only content
});
// Deliver response.html and its response.snapshot as one request-bound handoff.
```

Lade den generierten Browser-Einstieg dieses SSR-Builds und füge das Server-HTML vor dem Boot ein. `verify` prüft die kanonische Snapshot-Signatur mit einem vertrauenswürdigen öffentlichen Schlüssel. Snapshot-Daten erteilen keine Signierberechtigung und keine Provider-Grants.

```js
import { createXtendRmtxSSR } from './dist-ssr/xtend.maraca.mjs';
const app = createXtendRmtxSSR();
await app.boot({
  root, fabric,
  xtensions: {
    ...browserProviderOptions, // trusted grants and one peer loader, or grants:{} for native-only
    ssr: { schema: 'xtend.maraca.xtension-ssr-options.v3', mode: 'client', snapshot, verify }
  }
});
// On route teardown: await app.dispose().
```

## Restore vor Adoption und Replay

Der Browser prüft Signatur, Ablauf, Quell-/Projektidentität, Kompositionspins, State, Hosts und Shell. Der tatsächliche Modelbesitzer restauriert den Zustand und berechnet Selektoren vor Surface- und Providerarbeit. Der Renderer übernimmt native Light-DOM-Strukturen; React/Vue übernehmen ihre exklusiven Container. Erst danach wird der vollständig validierte Providerintent-Batch abgespielt.

SSR-Wire 3, Resume-API 4, Composition-Port 11 und Planruntime 18 gehören zu diesem getrennten Vertrag. Native Source6/7/8-SSR-Module besitzen eigene API1-Einstiege. Die früheren CSR-Module behalten ihre Exporte und Versionen.

## Fallback, Assets und Abbruch

Default ist `reject`. Ein expliziter `mount`-Fallback darf nur einen abweichenden Frameworkunterbaum bei ansonsten gültiger Identität ersetzen und meldet `fallback-mounted`. Falsche Signaturen oder Owner erlauben keinen erfolgreichen Fallback. Cancellation widerruft wartende Fortsetzungen und Besitzerrechte.

Externe Assets mit tatsächlichem `import.meta` benötigen die konfigurierte Entry-URL `moduleBaseURL`. Leite sie nicht aus einem Dateipfad ab. Der Server prüft die erfassten JavaScript-Modulbytes erneut; vollständige Assetintegrität bleibt eine zusätzliche Deploymentprüfung.

## Grenzen

Native SSR erzeugt Light-DOM und verwaltete Host-Shells; Shadow-DOM-Initialisierung und Ressourcenaktivierung bleiben clientseitig. Portable RMTX-PHP-Seiten, Streaming, zusätzliche Frameworks, Cross-Ownership-Portale und universelles natives DOM-Eventreplay gehören nicht zu diesem Profil. Nutze für bestehende portable Seiten [Node/Laravel Pages](./ssr-pages.md) und für Provider [XTensions Authoring](./xtensions-authoring-guide.md).
