# Native Masonry: Persistenzanforderung API1

`save-positions` aktiviert im Native-Profil einen eigenen Model-Intent. Die Komponente verwendet dafür weder `localStorage` noch den Classic-State noch einen Host-Speicherport. Die Anwendung entscheidet mit einer separaten `RMT.On`-Action, ob und wie sie die bestätigte Reihenfolge speichert.

Das neue Ereignis `masonry-persist-requested` besitzt ausschließlich diesen Detailvertrag:

```ts
{
  schema: 'xtend.rmt.native-masonry-persist-request.v1',
  apiVersion: '1.0.0',
  order: readonly (string | number)[]
}
```

Alle Felder sind erforderlich. Die Reihenfolge enthält sichere vollständige typisierte Elementschlüssel; `1` und `"1"` bleiben verschieden. Der DTO ist eine Persistenzanforderung und kein Speichererfolgsbeleg. Der bestehende `masonry-change-requested`-DTO und der Legacy-`masonry-layout`-DTO bleiben unverändert. Insbesondere wird dessen historische Stringreihenfolge nicht umgedeutet.

Nur eine tatsächliche Benutzerumordnung durch die verwalteten Move-/Drop-Steuerungen kann eine Anforderung vormerken. Das boolesche Flag wird wie andere Native-Flags über Attributpräsenz ausgewertet. Initiale Layouts, Collapse allein und unabhängige Props-Projektionen erzeugen keinen Persistenz-Intent.

Die Bestätigung benötigt gemeinsam:

- den tatsächlichen freigeschalteten Dispatcheraufruf der gebundenen `masonry-change-requested`-Action;
- deren privaten, synchron abgegrenzten tatsächlichen Model-/View-Commit mit exakt der geänderten typisierten Reihenfolge und unveränderten Item-Referenzen;
- sämtliche erfolgreichen lokalen Projektoren und den tatsächlichen erfolgreichen Actionabschluss;
- dieselbe lebende Native-Instanz, Ownergeneration und ursprüngliche Aktivität sowie weiterhin aktives `save-positions`.

Der neue optionale Dispatch-Receipt-Subport API1 verändert weder Context2-DTOs noch den Rückgabevertrag von `emit`. Seine Tickets und Projektionsclaims sind private WeakMap-Marken. JSON-Kopien, andere Dispatches, fremde Komponenten, frühere Aktivitäten und nachträgliche Props können keine Bestätigung liefern. Der injizierte Producerport und der Komponentencontext müssen derselben tatsächlichen CJS-Bridge entstammen.

Die Planruntime grenzt ausschließlich den tatsächlichen synchronen `stateDomCommit` der ursprünglichen Action ein. Callbackfehler und Thenables schließen diese Abgrenzung immer. Ein inzwischen abgelöster Caller verhindert den autoritativen Model-/View-Commit nicht; er widerruft nur die optionale Persistenzbestätigung.

Eine fehlende oder ausgeschaltete Reorder-`RMT.On`, ein fehlgeschlagener Projektor beziehungsweise Actionabschluss, Suspend/Dispose, Rekreation oder eine inzwischen ersetzte Reihenfolge erzeugen keinen Persistenz-Intent. Eine fehlende Persistenz-`RMT.On` startet keine Speicherung und wird durch spätere Props nicht nachgeholt. Bestätigungen werden einmalig verbraucht und können keine Layout-/Persistenzschleife bilden.

Beispiel einer expliziten Modelbindung:

```tsx
<RMT.Action id="reorder">
  <RMT.Input name="order" type="array" />
  <RMT.Input name="collapsed" type="array" />
  <RMT.Reduce state="ui" path="order" value={input.order} />
  <RMT.Reduce state="ui" path="collapsed" value={input.collapsed} />
</RMT.Action>
<RMT.Action id="rememberOrder">
  <RMT.Input name="schema" type="string" />
  <RMT.Input name="apiVersion" type="string" />
  <RMT.Input name="order" type="array" />
  <RMT.Reduce state="ui" path="savedOrder" value={input.order} />
</RMT.Action>
<RMT.Component tag="x-masonry" attributes={{"save-positions": true}}
  properties={{items: model.ui.items, order: model.ui.order, collapsed: model.ui.collapsed}}>
  <RMT.On event="masonry-change-requested" action="reorder"
    payload={{order: "detail.order", collapsed: "detail.collapsed"}} />
  <RMT.On event="masonry-persist-requested" action="rememberOrder"
    payload={{schema: "detail.schema", apiVersion: "detail.apiVersion", order: "detail.order"}} />
  {/* Hier stehen die ausdrücklich referenzierten Renderer-Kinder. */}
</RMT.Component>
```

Das bestehende Classic-Speicherverhalten bleibt erhalten. Die neue Native-Ereignisdeklaration erscheint ausschließlich in der versionierten Native-Capture und den ergänzenden Definitionstypen; die Classic-Ereignisform wird nicht erweitert.
