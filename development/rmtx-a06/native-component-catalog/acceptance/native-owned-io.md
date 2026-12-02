# Native Owned I/O – explizite Abschlussbelege API1

Stand: **26. November 2026**. Dieser private Zusatzvertrag ergänzt die bestehende verwaltete Native-API2. Er verändert deren Context-/Payloadform und den bisherigen dreiparametrigen Intentcallback nicht. Die produktive Planintegration verwendet den ausdrücklich angebotenen Originport API1.

Ein tatsächliches gebundenes Native-Event kann einen opaken Origin erzeugen. Der Port beansprucht ihn einmal und bindet ihn an die originale Lease, Action, Dokument-/Surface-/Controllergeneration, lokale Referenz und typisierten Elementschlüssel. Eine JSON-Kopie dieses Origins oder eines späteren Tickets ist keine Berechtigung. Die Planruntime trägt die Tickets ausschließlich privat durch die tatsächliche Action- und Commitkette.

Der [Coordinator API1](../../../../xtend-maraca/native-owned-io-runtime.mjs) beobachtet einen tatsächlich aufgerufenen Hostcallback innerhalb derselben Action. Er startet selbst keine Navigation, Dateioperation oder Speicherung. Ein Effect muss seiner erfassten Definition entsprechen und in der ursprünglichen Action referenziert sein. Normale Model-Actions ohne passenden I/O-Effect behalten ihren tatsächlichen Rückgabewert; daraus entsteht keine Abschlussbestätigung.

| Tatsächlicher Ursprung | Deklarierter Effect | Mögliches Abschlussereignis |
| --- | --- | --- |
| `x-link` / `before-navigate` | `navigation` | `after-navigate` |
| `x-writer` / `writer:change`, originales `source: "save"` | `custom`, Resourcequelle `writer.save` | `writer:save` |
| `x-writer` / `writer:change`, originales `source: "export-html"` oder `"export-markdown"` | `custom`, Resourcequelle `writer.export` | `writer:export` |
| `x-player` / `xplayer-pip` | `custom`, Resourcequelle `media.picture-in-picture` | keines; tatsächliche Delegation |
| `x-player` / `xplayer-fullscreen`, originales boolesches `fullscreen` | `custom`, Resourcequelle `media.fullscreen` | keines; tatsächliche Delegation |
| `x-player` / `xplayer-caption` | `custom`, Resourcequelle `media.caption` | keines; tatsächliche Delegation |

Download besitzt einen eigenen Delegationsfall: Nur ein originales Link-DTO mit `navigationKind: "download"` oder ein originales Player-DTO des Ereignisses `player-state-changed` mit `source: "download"` kann den exakt deklarierten Custom-Effekt `sourceKind="resource" source="file.download"` mit ausdrücklich deklarierter Ressource `kind="native-owned-io-v1"` mit einem echten Requestframe versorgen. Der private Originport muss dafür `readEventPayload` bereitstellen. Diese Operation erzeugt kein neues Native-Completionevent; insbesondere wird ein Download nicht zu `after-navigate`. Hosts führen ohne passenden Frame keine solche Downloadoperation aus.

Beide erfassten Resourceinventare müssen denselben eindeutigen Eintrag enthalten. Der Subvertrag verlangt API1-Kind `native-owned-io-v1`, exakten `resource:`-Ref, eine der Operationen `file.download`, `writer.save`, `writer.export`, `media.picture-in-picture`, `media.fullscreen`, `media.caption`, den aktuellen tatsächlichen Surfacebesitzer sowie keine impliziten Adapter/Imports. Wiederholte Surfacebesitzer erfordern die vertrauenswürdige aktuelle Materialisierung einschließlich der typisierten Elementschlüssel.

`x-menu` delegiert ausschließlich das wirkliche kanonische `navigation-requested` mit ursprünglichem `detail.href` an einen deklarierten Navigationseffekt. Ein solcher Abschluss bestätigt nur die reale Hostdelegation und erzeugt kein zusätzliches Native-Event; Aliasereignisse bleiben gewöhnliche Model-Intents.

Die legale Authoringform verwendet die ausdrücklich versionierte Hostressource. Die Resourcequelle eines Custom-Effects wird gegen die beiden erfassten Resourceinventare, deren tatsächlichen Surfacebesitzer und gegebenenfalls die materialisierten typisierten Wiederholungsschlüssel geprüft:

```tsx
<RMT.Resource id="writer.save" kind="native-owned-io-v1" owner="surface.editor" />
// Im zugehörigen RMT.Action:
<RMT.Effect kind="custom" sourceKind="resource" source="writer.save" />
```

Entsprechend sind `writer.export`, `file.download`, `media.picture-in-picture`, `media.fullscreen` und `media.caption` erlaubt. Der Ressourceneintrag enthält keine implizite Import-/Adapter-/Disposequelle. Ein gleichnamiger String, eine unversionierte Ressourcenkategorie oder ein fremder Besitzer genügt nicht. Die tatsächlichen I/O-Ports müssen weiterhin ausdrücklich vom Host bereitgestellt werden.

Die verwaltete [Playersteuerung API1](../../../../components/native-player-controls.js) führt Klicks, Tastatur-/Seek- und Lautstärkeeingaben als Model-Intents durch die bestehende validierte Eventboundary. Sie mutiert dabei weder Wiedergabe-/Lautstärkezustand noch startet sie Fullscreen, PiP oder Caption-I/O. Die neutralen Legacy-Ereignisse `xplayer-fullscreen`, `xplayer-pip` und `xplayer-caption` sind tatsächliche Bedienungsanforderungen. Die zugehörigen Ressourcen erlauben ausschließlich eine korrelierte echte Hostdelegation und erzeugen kein zusätzliches öffentliches Abschlussereignis. Tatsächliche `xplayer-play`/`xplayer-pause` bleiben an die realen Medienereignisse gebunden.

Writer-Buttons unterscheiden ihre ursprünglichen Anforderungen ausdrücklich: Speichern verwendet `writer:change` mit `source: "save"`, Export `source: "export-html"` beziehungsweise `"export-markdown"`. Gewöhnliche Änderungen und `writer:autosave`-/`writer:save`-/`writer:export`-Abschlussbenachrichtigungen berechtigen keinen neuen solchen I/O-Frame. Dadurch wird weder jede Texteingabe zum Export noch ein bestätigter Autosave zu einer erneuten Speicheranforderung. Ohne passenden Frame führt der Host keinen solchen I/O-Aufruf aus.

Der tatsächliche Hostcallback erhält unter `context.nativeOwnedIO` einen Request mit Schema `xtend.maraca.native-owned-io-request.v1`, API `1.0.0`, eindeutiger `id`, `operation`, `action`, `effectId`, dem originalen Origin sowie dessen tatsächlichem Aktivitätssignal und `isCurrent()`-Port. Diese beiden letzten Felder sind Laufzeitfähigkeiten und kein serialisierbarer Resume-/Replayvertrag.

Eine bewusste erfolgreiche Hostoperation kann folgendes DTO zurückgeben. Die Werte `requestId` und `operation` müssen exakt zum erhaltenen Request gehören:

```js
return {
  schema: 'xtend.maraca.native-owned-io-host-result.v1',
  apiVersion: '1.0.0',
  status: 'success',
  requestId: context.nativeOwnedIO.id,
  operation: context.nativeOwnedIO.operation,
  detail: { path: '/products/one' }
};
```

Die Detailfelder entsprechen dem jeweiligen erfassten Native-Abschlussereignis. Für Navigation sind `href`, `path`, `mode`, `state`, `navigationKind`, `fallbackReason` und `source` vorgesehen; für Speichern `status` und `response`, für Export `filename`, `success` und `error`. Unbekannte Felder, Accessoren und nicht endliche beziehungsweise zyklische Werte werden verworfen. Ein explizit fehlgeschlagener Export bestätigt keinen Erfolg.

Das DTO allein ist keine Abschlussautorität: Der Coordinator muss die tatsächliche Callbackausführung und das tatsächliche erfolgreiche Actionresultat privat beobachtet haben. `undefined`, unpassende oder fehlgeschlagene Ergebnisse, widersprüchliche Requestidentitäten, andere Actions/Effects/Tickets und mehrdeutige mehrere I/O-Abschlüsse bestätigen nichts. Wiederholte Completion erzeugt kein zweites Ereignis. Originalergebnis und Fehler der Action bleiben erhalten.

Vor und nach der Hostoperation sowie beim Abschluss müssen dieselbe verwaltete Instanz, Originalgeneration und ursprüngliche Aktivitätslease aktuell sein. Abbruch, Suspend, Austausch oder Disposal widerrufen die Fortsetzung endgültig. Eine spätere Reaktivierung kann einen alten Abschluss nicht wieder zulassen. Das Completionereignis läuft über den tatsächlichen Native-Kontext und dessen bestehende Model-/Kernel-/Fabric-Intentkette.

[Reine Node-Negativfälle](../../../../tests/maraca/native-owned-io-runtime.test.mjs) prüfen diese Grenzen. Die tatsächlichen Native-API- und Planintegrationfälle gehören zusätzlich in die vollständige Rollenabnahme; erfolgreiche Unitfälle allein schließen diese Abnahme nicht.
