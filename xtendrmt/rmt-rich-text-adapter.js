// Optional product projection. The generic DOM renderer never imports this adapter.
const __XTEND_RMT_RICH_TEXT_ADAPTER_API__ = (function createRmtRichTextAdapterModule() {
  function clampString(value, fallback = '') {
    const normalized = String(value == null ? '' : value).trim();
    return normalized || fallback;
  }
  function toArray(value) {
    return Array.isArray(value) ? value : (value == null ? [] : [value]);
  }
  function objectRecord(value) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }
  function segmentChildren(record) {
    if (Object.prototype.hasOwnProperty.call(record, 'children')) return record.children;
    if (Object.prototype.hasOwnProperty.call(record, 'segments')) return record.segments;
    if (Object.prototype.hasOwnProperty.call(record, 'content')) return record.content;
    return null;
  }

  function createRichTextContainerDescriptor(record, tag, fallbackText = '') {
    const descriptor = {
      type: 'element',
      tag,
      class: record.class || record.className || record.classes || '',
      attributes: {
        'data-rmt-rich-segment': record.kind || record.type || tag,
        ...(record.attributes || record.attrs || {})
      }
    };
    const children = segmentChildren(record);
    if (children) {
      descriptor.children = [{
        type: 'rich-text',
        segments: toArray(children)
      }];
    } else {
      descriptor.text = Object.prototype.hasOwnProperty.call(record, 'text')
        ? record.text
        : fallbackText;
    }
    return descriptor;
  }

  function projectRichTextSegment(segment, ports) {
    const record = objectRecord(segment);
    const kind = clampString(record.kind || record.type, 'text');
    if (kind === 'code') {
      return {
        type: 'component',
        tag: 'x-code',
        component: 'x-code',
        class: record.class || record.className || '',
        attributes: {
          id: record.id || undefined,
          lang: record.lang || record.language || 'text',
          'fallback-class': record.fallbackClass || record['fallback-class'] || undefined,
          'data-xtend-llm-code-block': record.codeBlock || record['code-block'] || undefined,
          'data-insular-hydration': record.insularHydration || undefined,
          'data-streaming': record.streaming || undefined,
          'data-rmt-rich-segment': 'code'
        },
        children: [
          ports.createTextCarrier(record.text || record.code || '', { 'data-x-code-mode': 'text' }),
          {
            type: 'element',
            tag: 'pre',
            class: record.fallbackClass || record['fallback-class'] || 'xtend-rmt-code-fallback',
            children: [{
              type: 'element',
              tag: 'code',
              text: record.text || record.code || ''
            }]
          }
        ]
      };
    }
    if (kind === 'citation') {
      return {
        type: 'element',
        tag: 'a',
        class: ['xtend-rmt-citation', record.class || record.className],
        attributes: {
          href: record.href || record.url || '#',
          rel: record.rel || 'noreferrer',
          target: record.target || '_blank',
          'data-rmt-rich-segment': 'citation'
        },
        text: record.label || record.title || record.text || 'source'
      };
    }
    if (kind === 'paragraph' || kind === 'p') return createRichTextContainerDescriptor(record, 'p');
    if (kind === 'heading' || kind === 'h') {
      const depth = Math.min(6, Math.max(1, Number(record.depth || record.level || 3)));
      return createRichTextContainerDescriptor(record, `h${depth}`);
    }
    if (kind === 'quote' || kind === 'blockquote') return createRichTextContainerDescriptor(record, 'blockquote');
    if (kind === 'inline-code' || kind === 'code-inline') return createRichTextContainerDescriptor(record, 'code');
    if (kind === 'strong' || kind === 'bold') return createRichTextContainerDescriptor(record, 'strong');
    if (kind === 'em' || kind === 'emphasis' || kind === 'italic') return createRichTextContainerDescriptor(record, 'em');
    if (kind === 'delete' || kind === 'del' || kind === 'strike') return createRichTextContainerDescriptor(record, 'del');
    if (kind === 'link') {
      return {
        type: 'element',
        tag: 'a',
        class: record.class || record.className || '',
        attributes: {
          href: record.href || record.url || '#',
          rel: record.rel || 'noreferrer',
          target: record.target || '_blank',
          'data-rmt-rich-segment': 'link'
        },
        children: segmentChildren(record) ? [{ type: 'rich-text', segments: toArray(segmentChildren(record)) }] : undefined,
        text: segmentChildren(record) ? undefined : record.label || record.title || record.text || record.href || ''
      };
    }
    if (kind === 'list' || kind === 'ul' || kind === 'ol') {
      const tag = record.ordered || kind === 'ol' ? 'ol' : 'ul';
      return {
        type: 'element',
        tag,
        class: record.class || record.className || '',
        attributes: {
          'data-rmt-rich-segment': 'list'
        },
        children: toArray(record.items).map((item) => ({
          type: 'element',
          tag: 'li',
          children: [{
            type: 'rich-text',
            segments: Array.isArray(item) ? item : toArray(item && item.children || item && item.segments || item)
          }]
        }))
      };
    }
    if (kind === 'sources' || kind === 'source-panel') {
      return {
        type: 'element',
        tag: 'details',
        class: record.class || record.className || 'xtend-rmt-sources',
        attributes: {
          open: record.open || undefined,
          'data-rmt-rich-segment': 'sources'
        },
        children: [
          {
            type: 'element',
            tag: 'summary',
            class: record.summaryClass || 'xtend-rmt-sources-summary',
            text: record.summary || record.label || 'Sources'
          },
          {
            type: 'element',
            tag: 'div',
            class: record.listClass || 'xtend-rmt-sources-list',
            children: toArray(record.sources || record.items).map((source) => ({
              type: 'element',
              tag: 'a',
              class: source.class || record.itemClass || 'xtend-rmt-source',
              attributes: {
                id: source.id || undefined,
                href: source.href || source.url || '#',
                target: source.target || '_blank',
                rel: source.rel || 'noreferrer',
                'data-source-index': source.index || source.id || ''
              },
              children: [
                {
                  type: 'element',
                  tag: 'span',
                  class: source.markerClass || record.markerClass || 'xtend-rmt-source-marker',
                  text: source.marker || source.label || `[${source.index || ''}]`
                },
                {
                  type: 'element',
                  tag: 'span',
                  class: source.copyClass || record.copyClass || 'xtend-rmt-source-copy',
                  children: [
                    {
                      type: 'element',
                      tag: 'span',
                      class: source.titleClass || record.titleClass || 'xtend-rmt-source-title',
                      text: source.title || source.url || source.href || 'source'
                    },
                    {
                      type: 'element',
                      tag: 'span',
                      class: source.metaClass || record.metaClass || 'xtend-rmt-source-meta',
                      text: source.meta || ''
                    },
                    {
                      type: 'element',
                      tag: 'span',
                      class: source.snippetClass || record.snippetClass || 'xtend-rmt-source-snippet',
                      attributes: {
                        hidden: { op: 'not', source: source.snippet || '' }
                      },
                      text: source.snippet || ''
                    }
                  ]
                }
              ]
            }))
          }
        ]
      };
    }
    if (kind === 'fragment') {
      return {
        type: 'fragment',
        children: [{
          type: 'rich-text',
          segments: toArray(segmentChildren(record))
        }]
      };
    }
    return {
      type: 'element',
      tag: 'span',
      class: record.class || record.className || '',
      attributes: {
        'data-rmt-rich-segment': kind
      },
      children: segmentChildren(record) ? [{ type: 'rich-text', segments: toArray(segmentChildren(record)) }] : undefined,
      text: segmentChildren(record) ? undefined : record.text || ''
    };
  }

  function createRmtRichTextAdapter() {
    return Object.freeze({
      projectSegment(segment, ports) {
        if (!ports || typeof ports.createTextCarrier !== 'function') {
          throw new TypeError('Rich-text projection requires a renderer-owned text-carrier port.');
        }
        return projectRichTextSegment(segment, ports);
      }
    });
  }
  return Object.freeze({ createRmtRichTextAdapter });
})();

export const createRmtRichTextAdapter = __XTEND_RMT_RICH_TEXT_ADAPTER_API__.createRmtRichTextAdapter;
export default __XTEND_RMT_RICH_TEXT_ADAPTER_API__;
