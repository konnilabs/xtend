# RMTX Authoring Guide

RMTX beschreibt Daten, Nutzerabsicht und Darstellung gemeinsam. `model` liest kontrollierten Zustand; `input` bezeichnet validierte Actioneingaben. Der Compiler akzeptiert nur die Ausdrücke des gewählten Profils. Beliebige Funktionen, Seiteneffekte oder React Hooks sind keine Templateausdrücke.

## Zustand und Actions

`RMT.State` deklariert Initialwerte. Eine Action erhält ihre Eingaben über `RMT.Input` und schreibt mit `RMT.Reduce`. Direkte Mutation eines Models aus einem Komponentenhandler umgeht Validierung und Orchestrierung und gehört nicht zu diesem Vertrag.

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

## Events und Payloadmapping

`RMT.On` benennt ein zugelassenes Komponentenereignis. Im Beispiel wird `detail.type` auf die Actioneingabe `text` abgebildet. Der Event-Datenvertrag des Buttons bestimmt, welche Felder zugänglich sind. DOM-Eventobjekte, Frameworkinstanzen und Callbacks überschreiten diese Grenze nicht.

## Bedingungen, Wiederholung und Identität

Nutze `RMT.When` für eine boolesche Viewbedingung und `RMT.Repeat` mit `keyBy` für stabile Instanzen. Die Zahl `1` und der String `"1"` sind unterschiedliche Keys. Verschachtelte Wiederholungen behalten ihre lexikalischen Item- und Keykontexte. Der [Playground](./learn-rmt-playground.md) enthält beide Beispiele.

## Lifecycle und Zuständigkeit

Eine Surface besitzt ihre nativen Views und Ressourcen. Deklariere Mount, Suspend, Resume und weitere Operationen in einer Lane; Kernel und Fabric führen die tatsächlich kompilierten Aufträge aus. Lanes sind Prioritäten und keine CSS-Container. Die [Sprachreferenz](./rmtx-reference.md) erklärt die Sourceprofile; [native Komponenten](./rmtx-native-components.md) beschreibt Properties, Slots und Commands.
