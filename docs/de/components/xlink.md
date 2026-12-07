# x-link

x-link ist eine öffentliche XTend Komponentenreferenz für Drittanbieter, die die Komponente ohne internes Projektwissen einbinden müssen.

## Was es löst

x-link nimmt an Navigation teil. Route-Zustand, aktive Markierung und Router-Ereignisse bleiben explizit, damit ein Host Verlauf, Fokus und Ansagen synchron halten kann. Die Komponente wird aus `components/xlink.js` geladen, über `components/manifest.json` deklariert und über `components/xlink.d.ts` typisiert. Damit ist diese Seite ein praktischer Vertrag: Ein Host sieht, welche Attribute stabil sind, welche Events abonniert werden können, welche Methoden aufrufbar sind und welche CSS-Hooks zur Anpassung vorgesehen sind.

Nutze diese Seite, wenn du XTend in eine Produktshell, ein Micro Frontend, eine CMS-Seite oder eine RMT Surface integrierst. Der Fokus liegt auf der öffentlichen Oberfläche und nicht auf internen Details; externe Teams können die Hinweise deshalb direkt als Integrationsbasis verwenden.

## Einsatz

Setze `x-link` ein, wenn du das Verhalten aus dem Profil `routing, interactive` brauchst und eine lokale Web Component mit XTend Theming, Accessibility und Scheduling-Konventionen verwenden möchtest. Das passt besonders gut, wenn der Host framework-neutral bleiben, Komponenten lokal laden und CDN-Abhängigkeiten vermeiden soll.

Drittanbieter sollten zuerst die dokumentierten Attribute, Slots, Events und Methoden verwenden. Wrapper sind möglich, sollten die öffentliche API aber durchreichen und nicht in den Shadow DOM greifen.

## Nicht einsetzen, wenn

Vermeide `x-link`, wenn du Verhalten brauchst, das nicht durch die dokumentierte API abgedeckt ist, oder wenn dein Host `xtend-loader.js` und `components/manifest.json` nicht laden kann. Verlasse dich nicht auf private Klassennamen, erzeugte interne Knoten oder nicht gelistete State-Keys. Für Designvarianten sind Tokens, CSS Parts oder Slots stabiler als ein Fork der Laufzeitdatei.

## Laden und registrieren

Lade den XTend Loader einmal pro Seite. Der Loader liest das lokale Manifest und löst `x-link` auf `./xlink.js` auf. Die Manifest-URL sollte same-origin bleiben, sofern deine Sicherheitsrichtlinie keine andere Quelle erlaubt.

```html
<script type="module" src="/xtend-loader.js" data-manifest="/components/manifest.json"></script>
<x-link id="demo-xlink"
  href="/docs/en/readme"
  target="demo"
  rel="demo"
  state="demo">
  x-link content
</x-link>
```

## Beispiele

Das Integrationsbeispiel zeigt das Host-Muster: Element abfragen, das erste öffentliche Event abonnieren, sofern eines existiert, und eine öffentliche Methode erst nach dem Upgrade aufrufen. So bleiben Hydration und RMT-Materialisierung nachvollziehbar.

```js
const component = document.querySelector('x-link');
component.addEventListener('before-navigate', (event) => {
  console.log('before-navigate', event.detail);
});
if ('updateActive' in component) {
  component.updateActive();
}
```

Für produktive Oberflächen sollten IDs stabil bleiben, wenn State-Keys oder Diagnoseeinträge `<id>` enthalten. Stabile IDs machen Ereignisprotokolle, RMT Schedules und Browser-Tests zwischen Deployments vergleichbar.

### Progressive Navigation und SSR

`navigation="auto"` ist der Standard. XLink fragt den nächsten XRouter über dessen Capability-Vertrag, ob die aktuelle URL sicher clientseitig übernommen werden kann. Bei fehlender Runtime, fremder Origin, nicht registrierter Route, Modifier-Taste, `download`, einem anderen Target oder einem Opt-out bleibt die native Dokumentnavigation erhalten. `client` fordert die Router-Navigation an, fällt aber weiterhin sicher auf das Dokument zurück; `document` deaktiviert das Abfangen ausdrücklich.

RMT-/SSR-Hosts können dieselbe Semantik als node-erhaltenden Anchor ausgeben:

```html
<a is-x-link data-xtend-component="x-link"
  navigation="auto" href="/docs/de/manifest">Manifest</a>
```

Damit funktioniert der Link ohne JavaScript und wird nach dem Upgrade nicht durch einen zweiten Linkknoten ersetzt. `before-navigate` und `after-navigate` liefern zusätzlich `navigationKind` (`client` oder `document`) und einen maschinenlesbaren `fallbackReason`.

## API-Referenz

Attribute:
- `href`
- `target`
- `rel`
- `state`
- `active`
- `disabled`
- `navigation` (`auto`, `client`, `document`)

Events:
- `before-navigate`
- `after-navigate`
- `x-navigate`

Methoden:
- `updateActive()`
- `snapshot()`

Slots:
- `default`

CSS Parts:
- `root`
- `link`
- `announcer`

CSS Custom Properties:
- `--xtend-nav-`
- `--xtend-nav-surface`
- `--xtend-nav-text`
- `--xtend-nav-border-color`
- `--xtend-nav-radius`
- `--xtend-nav-gap`
- `--xtend-nav-font-family`
- `--xtend-nav-font-size`
- `--xtend-nav-active-surface`
- `--xtend-nav-active-text`
- `--xtend-nav-current-indicator`
- `--xtend-nav-hover-surface`
- `--xtend-nav-focus-ring`
- `--xtend-nav-disabled-opacity`
- `--xtend-link-display`
- `--xtend-text-primary`

## Integrationshinweise

- UX-Profil: `xtend.component.navigation-routing-ux-profile.v1`.
- State-Key: `xlink-active-<id>`.
- RMT contract: `xtend.rmt.component-contract.v1`.
- Performance profile: `xtend.performance.component-profile.v1`.
- RMT schedules: `component.visible.mount`, `ui.user-blocking.navigation`, `route.visible.render`, `a11y.announce`, `diagnostics.snapshot`.
- Overflow-Sicherheit: Lange Navigationslabels dürfen umbrechen und behalten `aria-current`.

RMT Hosts sollten die Komponente als Custom-Element-Grenze behandeln: Attribute werden als Component Props gesetzt, DOM-Events werden an Commands gebunden, und Scheduling-Metadaten bleiben außerhalb der Komponente. Reine HTML-Hosts verwenden dieselben Attribute und Events ohne RMT Compiler.

Theming sollte zuerst über XTend Design Tokens laufen. CSS Parts sind für gezieltes Skinning freigegebener Controls gedacht, während CSS Custom Properties breitere Anpassungen an Farbe, Abstand, Radius und Bewegung abdecken. Accessibility-Hooks wie Labels, Live-Regionen und Fokusverhalten sollten beim Komponieren erhalten bleiben.

## Fehlerbehebung

- Wenn `x-link` nicht upgradet, prüfe, ob `xtend-loader.js` geladen wurde und `components/manifest.json` `x-link` enthält.
- Wenn Events fehlen, lausche erst nach `customElements.whenDefined('x-link')` und prüfe, ob die Interaktion deaktiviert oder durch Validierung blockiert ist.
- Wenn Styling nicht greift, nutze dokumentierte CSS Variablen und Parts; Shadow-DOM-Interna sind absichtlich nicht stabil.
- Wenn ein RMT Host veralteten Zustand rendert, prüfe zuerst State-Key und Schedule Records aus dieser Seite.

## Nächste Schritte

- [Komponenten-Entwicklung](../components.md)
- [Public Component Types](../public-component-types.md)
- [RMT Component Primitives](../rmt-vnext-component-primitives.md)

## Token-Tabelle und Navigation States

`signatureDesign`: `x-link` ist der kompakte Enterprise-Router-Link mit sichtbarem Current-Indikator und tokenisiertem Active/Disabled-Verhalten. Active/Current/Selected, Hover, Focus und Disabled müssen auch in dichten Headern, Sidebars und Menüs lesbar bleiben.

| Token | Zweck |
| --- | --- |
| `--xtend-nav-surface` | Link-Surface |
| `--xtend-nav-text` | Link-Text |
| `--xtend-nav-border-color` | geteilte Navigationskante |
| `--xtend-nav-radius` | Link-Radius |
| `--xtend-nav-gap` | Abstand zwischen Icon und Label |
| `--xtend-nav-font-family` | Link-Typografie |
| `--xtend-nav-font-size` | Link-Textgröße |
| `--xtend-nav-active-surface` | Active/Current/Selected Fläche |
| `--xtend-nav-active-text` | Active/Current/Selected Text |
| `--xtend-nav-current-indicator` | nicht farb-only Current-Indikator |
| `--xtend-nav-hover-surface` | Hover-Fläche |
| `--xtend-nav-focus-ring` | Tastaturfokus |
| `--xtend-nav-disabled-opacity` | Disabled-Dimmung |

## Keyboard-Verhalten

`Enter` und `Space` aktivieren interne Links über denselben Navigationspfad wie Click. Disabled Links entfernen den internen `href`, setzen `aria-disabled="true"` und sind nicht tastaturaktivierbar. Active/Current wird über `aria-current="page"` gespiegelt; Composite-Navigation kann `aria-selected="true"` auf dem Host ergänzen.

## Fremdtheme

```css
[data-xtend-nav-theme="enterprise-foreign"] x-link {
  --xtend-nav-surface: transparent;
  --xtend-nav-text: #17231f;
  --xtend-nav-border-color: transparent;
  --xtend-nav-radius: 0.3rem;
  --xtend-nav-gap: 0.4rem;
  --xtend-nav-font-family: "Aptos", "Segoe UI", sans-serif;
  --xtend-nav-font-size: 0.96rem;
  --xtend-nav-active-surface: rgba(181, 107, 53, 0.16);
  --xtend-nav-active-text: #173f35;
  --xtend-nav-current-indicator: #b56b35;
  --xtend-nav-hover-surface: rgba(181, 107, 53, 0.1);
  --xtend-nav-focus-ring: 3px solid #b56b35;
  --xtend-nav-disabled-opacity: 0.44;
}
```


## Native RMTX-Integration (Profil 8)

`x-link` hat im verwalteten Katalog die Rolle **ui**. Werte und Events bleiben an den tatsächlichen Surfacebesitzer und dessen Generation gebunden.

| Bereich | Zugelassene Member |
| --- | --- |
| Attribute | `href`, `target`, `rel`, `navigation`, `download`, `active`, `disabled` |
| Properties | `state` |
| Events | `before-navigate`, `after-navigate` |
| Commands | `focus` |
| Slots | `default` |
| Hostfähigkeiten | `file.download`, `focus.request`, `navigation.request` |

Ausschnitt innerhalb einer `RMT.View` mit einem tatsächlichen verwalteten Host:

```rmtx-fragment
<RMT.Component tag="x-link" ref="view" attributes={{ href: '/catalog', navigation: 'router' }} />
```

Kontrollierte Felder: `active`. Weitere Anforderungen und ein vollständiges Beispiel stehen unter [native RMTX-Komponenten](../rmtx-native-components.md).
