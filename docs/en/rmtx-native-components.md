# Native RMTX components

Profile 8 in XTend 0.9.1 connects 46 production roles and a separate lifecycle demo role. The catalog distinguishes 36 UI, six platform and four service roles. A role is not blanket permission for arbitrary properties, events or resources.

## UI, platform and services

UI components materialize through `RMT.Component` with declared attributes, properties and public slots. Platform roles connect a router or Surface Controller to actual owners. Service roles delegate through trusted `nativeServices`; they are not additional UI elements. `createManagedNativeServices` binds these services to a root, owner and cancellation signal.

## Values and interaction

Controlled values come from RMT Model. `RMT.On` maps admitted event fields to Action inputs. `RMT.Effect kind="component-command"` invokes a declared command on its bound target. Private methods and Shadow DOM internals are not integration APIs. Typed keys and owner generations prevent old instances from changing new state.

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

## Catalog

Linked references list the admitted members for each role.

| Component | Role |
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

## Resources and limits

A host must explicitly provide required capabilities such as icons, highlighting, media or navigation. Missing capabilities must not fall back to a Classic singleton or foreign surface. Suspend and Dispose revoke active rights and release listeners, timers and resources. The [Playground](./learn-rmt-playground.md) provides a bounded native CSR environment; a local [RMTX project](./rmtx-projects.md) can configure the complete host ports.
