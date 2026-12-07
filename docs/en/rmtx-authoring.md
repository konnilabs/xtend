# RMTX Authoring Guide

RMTX declares data, user intent and presentation together. `model` reads controlled state; `input` refers to validated Action inputs. The compiler accepts only expressions allowed by the selected profile. Arbitrary functions, side effects and React Hooks are not template expressions.

## State and actions

`RMT.State` declares initial values. An Action receives inputs through `RMT.Input` and writes through `RMT.Reduce`. Mutating a model directly from a component handler bypasses validation and orchestration and is outside this contract.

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

## Events and payload mapping

`RMT.On` names an admitted component event. The example maps `detail.type` to the Action input `text`. The button's event data contract determines which fields are available. DOM event objects, framework instances and callbacks do not cross this boundary.

## Conditions, repetition and identity

Use `RMT.When` for a boolean view condition and `RMT.Repeat` with `keyBy` for stable instances. Numeric `1` and string `"1"` are distinct keys. Nested repetitions retain their lexical item and key contexts. The [Playground](./learn-rmt-playground.md) includes both examples.

## Lifecycle and ownership

A Surface owns its native views and resources. Declare Mount, Suspend, Resume and other operations in a lane; Kernel and Fabric execute the actual compiled jobs. Lanes express priorities and are not CSS containers. The [Language reference](./rmtx-reference.md) explains source profiles; [native components](./rmtx-native-components.md) covers properties, slots and commands.
