export const RMTX_SOURCE_PROFILE = '8.0.0';
export const RMTX_DEFAULT_SOURCE = `import { RMT, model } from '@ccslabs/xtend/rmt-language/rmtx';

export default <RMT.Program id="docs.rmtx.text">
  <RMT.State id="message" type="string" initial="Hello RMTX" />
  <RMT.Surface id="main" component="section">
    <RMT.Lane name="visible"><RMT.Mount target="main" /></RMT.Lane>
    <RMT.View>
      <RMT.Element tag="p"><RMT.Text value={model.message} /></RMT.Element>
    </RMT.View>
  </RMT.Surface>
</RMT.Program>;
`;
export const RMTX_PRESETS = Object.freeze([
  { id: 'rmtx-text', endpoint: 'rmtx-text', labels: { de: 'Textdarstellung', en: 'Text view' } },
  { id: 'rmtx-action', endpoint: 'rmtx-action', labels: { de: 'State, Action und Event', en: 'State, action and event' } },
  { id: 'rmtx-conditional', endpoint: 'rmtx-conditional', labels: { de: 'Bedingte Ansicht', en: 'Conditional view' } },
  { id: 'rmtx-keyed', endpoint: 'rmtx-keyed', labels: { de: 'Komponenten mit stabilen Keys', en: 'Keyed components' } }
].map(Object.freeze));
