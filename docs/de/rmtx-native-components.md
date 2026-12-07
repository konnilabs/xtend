# Native RMTX-Komponenten

Profil 8 von XTend 0.9.1 verbindet 46 produktive Rollen und eine getrennte Lifecycle-Demorolle. Der Katalog unterscheidet 36 UI-, sechs Plattform- und vier Dienstrollen. Eine Rolle ist keine pauschale Erlaubnis für beliebige Properties, Events oder Ressourcen.

## UI, Plattform und Dienste

UI-Komponenten werden über `RMT.Component` mit den deklarierten Attributen, Properties und öffentlichen Slots materialisiert. Plattformrollen verbinden Router oder Surface Controller mit tatsächlichen Besitzern. Dienstrollen werden über vertrauenswürdige `nativeServices` delegiert; sie sind keine zusätzlichen UI-Elemente. `createManagedNativeServices` bindet diese Dienste an Root, Owner und Abbruchsignal.

## Werte und Interaktion

Kontrollierte Werte kommen aus RMT Model. `RMT.On` bildet zugelassene Ereignisfelder auf Actioneingaben ab. `RMT.Effect kind="component-command"` ruft einen deklarierten Command mit gebundenem Ziel auf. Private Methoden oder Shadow-DOM-Internas sind keine Integrationsoberfläche. Typisierte Keys und die Besitzer-Generation verhindern, dass alte Instanzen neue Zustände verändern.

```rmtx
import { RMT, model, input } from '@ccslabs/xtend/rmt-language/rmtx';

export default <RMT.Program id="docs.rmtx.action">
  <RMT.State id="message" type="string" initial="Click the button" />
  <RMT.Action id="change">
    <RMT.Input name="text" type="string" />
    <RMT.Reduce state="message" value={input.text} />
  </RMT.Action>
  <RMT.Surface id="main" component="section">
    <RMT.Lane name="visible"><RMT.Mount target="main" /></RMT.Lane>
    <RMT.View>
      <RMT.Component tag="x-button" ref="change" attributes={{ label: 'Change' }}>
        <RMT.On event="button-interaction" action="change" payload={{ text: 'detail.type' }} />
      </RMT.Component>
      <RMT.Element tag="output"><RMT.Text value={model.message} /></RMT.Element>
    </RMT.View>
  </RMT.Surface>
</RMT.Program>;
```

## Katalog

Die verlinkten Referenzen führen die zugelassenen Member der jeweiligen Rolle auf.

| Komponente | Rolle |
| --- | --- |
| [x-alert](./components/xalert.md) | ui |
| [x-button](./components/xbutton.md) | ui |
| [x-calendar](./components/xcalendar.md) | ui |
| [x-cards](./components/xcards.md) | ui |
| [x-checkbox](./components/xcheckbox.md) | ui |
| [x-code](./components/xcode.md) | ui |
| [x-dialog](./components/xdialog.md) | ui |
| [x-drawer](./components/xdrawer.md) | ui |
| [x-footer](./components/xfooter.md) | ui |
| [x-form](./components/xform.md) | ui |
| [x-header](./components/xheader.md) | ui |
| [x-hero](./components/xhero.md) | ui |
| [x-icon](./components/xicon.md) | ui |
| [x-input](./components/xinput.md) | ui |
| [x-keymap](./components/xkeymap.md) | ui |
| [x-lightbox](./components/xlightbox.md) | ui |
| [x-link](./components/xlink.md) | ui |
| [x-masonry](./components/xmasonry.md) | ui |
| [x-menu](./components/xmenu.md) | ui |
| [x-modal](./components/xmodal.md) | ui |
| [x-player](./components/xplayer.md) | ui |
| [x-popover](./components/xpopover.md) | ui |
| [x-progress](./components/xprogress.md) | ui |
| [x-radio](./components/xradio.md) | ui |
| [x-router](./components/xrouter.md) | platform |
| [x-section](./components/xsection.md) | ui |
| [x-select](./components/xselect.md) | ui |
| [x-side-panel](./components/xsidepanel.md) | platform |
| [x-spinner](./components/xspinner.md) | ui |
| [x-status](./components/xstatus.md) | ui |
| [x-summary](./components/xsummary.md) | ui |
| [x-surface-manager](./components/xsurfacemanager.md) | platform |
| [x-surface-portal](./components/xsurfaceportal.md) | platform |
| [x-surface-region](./components/xsurfaceregion.md) | platform |
| [x-surface-window](./components/xsurfacewindow.md) | platform |
| [x-tabs](./components/xtabs.md) | ui |
| [x-textarea](./components/xtextarea.md) | ui |
| [x-theme](./components/xtheme.md) | service |
| [x-toast](./components/xtoast.md) | ui |
| [x-toggle](./components/xtoggle.md) | ui |
| [x-tooltip](./components/xtooltip.md) | ui |
| [x-type](./components/xtype.md) | ui |
| [x-utils](./components/xutils.md) | service |
| [x-writer](./components/xwriter.md) | ui |
| [xtend-i18n](./components/xtend-i18n.md) | service |
| [xtend-state](./components/xtend-state.md) | service |

## Ressourcen und Grenzen

Ein Host muss benötigte Fähigkeiten wie Icons, Highlighting, Medien oder Navigation ausdrücklich bereitstellen. Fehlende Fähigkeiten dürfen nicht in einen Classic-Singleton oder eine fremde Surface ausweichen. Suspend und Dispose widerrufen laufende Rechte und räumen Listener, Timer und Ressourcen auf. Der [Playground](./learn-rmt-playground.md) bietet eine begrenzte native CSR-Umgebung; ein lokales [RMTX-Projekt](./rmtx-projects.md) kann die vollständigen Hostports konfigurieren.
