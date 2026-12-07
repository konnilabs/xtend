/** Load the eager catalog or, only on fallback demand, the full-text shards. */
export async function resolveDocsSearchResource(resourceId, { fetch: fetchResource = globalThis.fetch } = {}) {
  const match = String(resourceId || '').match(/^docs\.search\.(compact|fulltext)\.(de|en)$/u);
  if (!match) return [];
  const [, kind, locale] = match;
  const base = '/docs/generated/search/';
  async function read(file, immutable = false) {
    const response = await fetchResource(base + file, { credentials: 'same-origin', cache: immutable ? 'force-cache' : 'no-cache' });
    if (!response.ok) throw new Error(`Search index request failed with ${response.status}.`);
    return response.json();
  }
  const payload = await read(`${locale}.${kind}.json`);
  const schema = kind === 'compact' ? 'xtend.docs.search-index.v1' : 'xtend.docs.search-fulltext-index.v1';
  if (payload?.locale === locale && payload.schema === schema && Array.isArray(payload.entries)) return payload.entries;
  if (kind !== 'fulltext' || payload?.schema !== 'xtend.docs.search-fulltext-manifest.v2' || payload.locale !== locale || !Array.isArray(payload.shards)) {
    throw new Error('Search index contract mismatch.');
  }
  const entries = [];
  const trunks = new Set(), slugs = new Set();
  // Sequential loading bounds JSON parsing and keeps large indices off the
  // initial page path. The search runtime caches the resulting locale corpus.
  for (const shard of payload.shards) {
    if (!/^[a-z-]+$/u.test(shard.trunk) || trunks.has(shard.trunk)
      || !new RegExp(`^${locale}\\.fulltext\\.${shard.trunk}\\.[a-f0-9]{16}\\.json$`, 'u').test(shard.file)) {
      throw new Error('Invalid full-text shard identity.');
    }
    trunks.add(shard.trunk);
    const data = await read(shard.file, true);
    if (data?.schema !== schema || data.locale !== locale || data.trunk !== shard.trunk
      || data.sourceFingerprint !== payload.sourceFingerprint || !Array.isArray(data.entries)
      || data.entries.length !== shard.entryCount || data.entryCount !== shard.entryCount) {
      throw new Error('Full-text shard contract mismatch.');
    }
    for (const entry of data.entries) {
      if (entry.locale !== locale || entry.trunk !== shard.trunk || slugs.has(entry.slug)) throw new Error('Invalid full-text entry.');
      slugs.add(entry.slug); entries.push(entry);
    }
  }
  if (entries.length !== payload.entryCount) throw new Error('Incomplete full-text inventory.');
  return entries;
}
