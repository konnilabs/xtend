export function createComponent({ Vue, componentInterface }) {
  return { inheritAttrs: false, props: [...Object.keys(componentInterface.props), 'xtension'],
    setup(props) {
    return () => Vue.h('label', null, ['Sort ' + props.productId + ' ',
      Vue.h('select', { 'aria-label': 'Sort', value: props.sort,
        onChange(event) { return props.xtension.emit({ type: 'changeSort', payload: { order: event.currentTarget.value } }); } },
      ['recent', 'rating'].map(value => Vue.h('option', { value, key: value }, value))),
      Vue.h('output', null, props.sort)]);
  } };
}
