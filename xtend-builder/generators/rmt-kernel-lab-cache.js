'use strict';

const v8 = require('node:v8');

/** Process-local LRU storage of private values; no caller receives a cached object. */
function createPositiveResultCache(maxEntries, maxBytes) {
  const entries = new Map();
  let bytes = 0;
  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return null;
      entries.delete(key);
      entries.set(key, entry);
      return v8.deserialize(entry.data);
    },
    set(key, value) {
      const data = v8.serialize(value);
      const size = data.byteLength;
      if (size > maxBytes) return;
      if (entries.has(key)) { bytes -= entries.get(key).size; entries.delete(key); }
      entries.set(key, { data, size });
      bytes += size;
      while (entries.size > maxEntries || bytes > maxBytes) {
        const oldest = entries.keys().next().value;
        bytes -= entries.get(oldest).size;
        entries.delete(oldest);
      }
    }
  };
}

module.exports = { createPositiveResultCache };
