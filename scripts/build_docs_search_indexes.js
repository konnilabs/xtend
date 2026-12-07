'use strict';
const { EXPECTED_CANONICAL_SLUG_COUNT } = require('./verify_docs_public_quality');

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(ROOT, 'docs');
const GENERATED_DIR = path.join(DOCS_DIR, 'generated/search');
const COMPACT_SCHEMA = 'xtend.docs.search-index.v1';
const FULLTEXT_SCHEMA = 'xtend.docs.search-fulltext-index.v1';
const FULLTEXT_MANIFEST_SCHEMA = 'xtend.docs.search-fulltext-manifest.v2';
const COMPACT_BUDGET = 25 * 1024;
const FULLTEXT_BUDGET = 150 * 1024;
const LOCALES = Object.freeze(['de', 'en']);

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function articlePath(locale, slug) {
  if (slug === 'readme') return path.join(DOCS_DIR, locale, 'README.md');
  if (slug.startsWith('components-')) {
    return path.join(DOCS_DIR, locale, 'components', `${slug.slice('components-'.length)}.md`);
  }
  return path.join(DOCS_DIR, locale, `${slug}.md`);
}

function stripMarkdown(value) {
  return String(value || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[>*_|~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseArticle(markdown, fallbackTitle) {
  const titleMatch = markdown.match(/^#\s+(.+)$/m);
  const headings = Array.from(markdown.matchAll(/^##+\s+(.+)$/gm))
    .map((match) => stripMarkdown(match[1]))
    .filter(Boolean)
    .slice(0, 12);
  const withoutTitle = markdown.replace(/^#\s+.+$/m, '');
  const paragraphs = withoutTitle
    .split(/\n\s*\n/)
    .map(stripMarkdown)
    .filter((paragraph) => paragraph && paragraph.length >= 24);
  return {
    title: stripMarkdown(titleMatch ? titleMatch[1] : fallbackTitle),
    headings,
    // Keep the eager summary small; headings and the lazy full-text index retain discovery.
    summary: (paragraphs[0] || '').slice(0, 128)
  };
}

function compactBody(markdown, normalizeSearchText) {
  const normalized = stripMarkdown(markdown)
    .normalize('NFKC')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLocaleLowerCase('en');
  const tokens = normalized.match(/[\p{L}\p{N}_.:/-]{2,}/gu) || [];
  const seen = new Set();
  const result = [];
  for (const token of tokens) {
    if (seen.has(token)) continue;
    seen.add(token);
    result.push(token);
    if (result.length >= 520) break;
  }
  // Normalize only after the existing ordered, bounded token selection. Search
  // applies this exact function to body fields anyway; doing it here avoids
  // transferring redundant spellings without changing prefixes or phrases.
  // Do not sort or deduplicate again: both would change the searchable string.
  return normalizeSearchText(result.join(' '));
}

function normalizeArticleReference(reference, locale, canonicalSlugs) {
  let target = String(reference || '').trim();
  if (!target || target.startsWith('#') || /^(?:[a-z]+:|\/\/)/i.test(target)) return '';
  target = target.split(/[?#]/, 1)[0].replace(/\\/g, '/');
  try {
    target = decodeURIComponent(target);
  } catch (_) {
    return '';
  }
  target = target.replace(/^\.\//, '').replace(/^\.\.\//, '').replace(/^\/+/, '');
  target = target.replace(new RegExp(`^(?:docs/)?${locale}/`), '').replace(/^docs\/(?:de|en)\//, '');
  target = target.replace(/\.md$/i, '').replace(/\/$/, '');
  if (target === 'README') target = 'readme';
  if (target.startsWith('components/')) target = `components-${target.slice('components/'.length)}`;
  if (target.includes('/')) target = target.slice(target.lastIndexOf('/') + 1);
  return canonicalSlugs.get(target) || '';
}

function extractRelatedSlugs(markdown, locale, canonicalSlugs, currentSlug) {
  const related = [];
  const seen = new Set([currentSlug]);
  for (const match of String(markdown || '').matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+['"][^'"]*['"])?\)/g)) {
    const slug = normalizeArticleReference(match[1], locale, canonicalSlugs);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    related.push(slug);
  }
  return related;
}

function buildLocale(locale, menu, normalizeSearchText) {
  const compactEntries = [];
  const fulltextEntries = [];
  const sourceParts = [JSON.stringify(menu)];
  const canonicalSlugs = new Map();
  menu.forEach((entry) => {
    canonicalSlugs.set(entry.slug, entry.slug);
    (Array.isArray(entry.aliases) ? entry.aliases : []).forEach((alias) => canonicalSlugs.set(alias, entry.slug));
  });

  menu.forEach((entry) => {
    const filePath = articlePath(locale, entry.slug);
    if (!fs.existsSync(filePath)) throw new Error(`Missing ${locale} article for ${entry.slug}: ${filePath}`);
    const markdown = fs.readFileSync(filePath, 'utf8');
    const parsed = parseArticle(markdown, entry.labels && entry.labels[locale] || entry.label);
    const aliases = Array.isArray(entry.aliases) ? entry.aliases : [];
    const keywords = entry.keywords && Array.isArray(entry.keywords[locale]) ? entry.keywords[locale] : [];
    const common = {
      id: entry.id,
      slug: entry.slug,
      route: `/docs/${locale}/${entry.slug}`,
      title: parsed.title,
      aliases,
      keywords,
      headings: parsed.headings,
      summary: parsed.summary,
      locale,
      parent: entry.parent || null,
      trunk: entry.trunk,
      section: entry.section,
      rank: Number(entry.rank || 0),
      relatedSlugs: extractRelatedSlugs(markdown, locale, canonicalSlugs, entry.slug)
    };
    compactEntries.push(common);
    fulltextEntries.push({ ...common, body: compactBody(markdown, normalizeSearchText) });
    sourceParts.push(`${entry.slug}\0${markdown}`);
  });

  const sourceFingerprint = sha256(sourceParts.join('\n'));
  return {
    compact: {
      schema: COMPACT_SCHEMA,
      locale,
      sourceFingerprint,
      entryCount: compactEntries.length,
      fields: ['title', 'aliases', 'keywords', 'headings', 'summary', 'parent', 'trunk', 'section', 'rank', 'relatedSlugs'],
      entries: compactEntries
    },
    fulltext: {
      schema: FULLTEXT_SCHEMA,
      locale,
      sourceFingerprint,
      entryCount: fulltextEntries.length,
      fields: ['body'],
      entries: fulltextEntries
    }
  };
}

function serialize(value) {
  return `${JSON.stringify(value)}\n`;
}

function artifactRecord(locale, kind, value, budget) {
  const content = serialize(value);
  const gzipBytes = zlib.gzipSync(content, { level: 9 }).length;
  if (gzipBytes > budget) {
    throw new Error(`${locale} ${kind} search index is ${gzipBytes} gzip bytes; budget is ${budget}.`);
  }
  return {
    path: path.join(GENERATED_DIR, `${locale}.${kind}.json`),
    content,
    gzipBytes,
    budget
  };
}

async function main() {
  const { normalizeSearchText } = await import('../xtendrmt/rmt-app-runtime.js');
  const write = process.argv.includes('--write');
  const menu = readJson(path.join(DOCS_DIR, 'menu.json'));
  if (menu.length !== EXPECTED_CANONICAL_SLUG_COUNT) throw new Error(`Expected ${EXPECTED_CANONICAL_SLUG_COUNT} docs entries, received ${menu.length}.`);
  const artifacts = [];
  LOCALES.forEach((locale) => {
    const indexes = buildLocale(locale, menu, normalizeSearchText);
    artifacts.push(artifactRecord(locale, 'compact', indexes.compact, COMPACT_BUDGET));
    const trunks = [...new Set(menu.map(entry => entry.trunk))].sort();
    const shards = trunks.map(trunk => {
      const entries = indexes.fulltext.entries.filter(entry => entry.trunk === trunk);
      const value = { ...indexes.fulltext, trunk, entryCount: entries.length, entries };
      const kind = `fulltext.${trunk}.${sha256(serialize(value)).slice(0, 16)}`;
      const artifact = artifactRecord(locale, kind, value, FULLTEXT_BUDGET);
      artifacts.push(artifact);
      return { trunk, file: path.basename(artifact.path), entryCount: entries.length };
    });
    artifacts.push(artifactRecord(locale, 'fulltext', {
      schema: FULLTEXT_MANIFEST_SCHEMA, locale,
      sourceFingerprint: indexes.fulltext.sourceFingerprint,
      entryCount: indexes.fulltext.entryCount, shards
    }, COMPACT_BUDGET));
  });

  if (write) fs.mkdirSync(GENERATED_DIR, { recursive: true });
  if (write) {
    const expected = new Set(artifacts.map(artifact => path.basename(artifact.path)));
    for (const file of fs.readdirSync(GENERATED_DIR)) {
      if (/^(de|en)\.fulltext\.[a-z-]+\.[a-f0-9]{16}\.json$/u.test(file) && !expected.has(file)) {
        fs.unlinkSync(path.join(GENERATED_DIR, file));
      }
    }
  }
  let drift = false;
  artifacts.forEach((artifact) => {
    if (write) {
      fs.writeFileSync(artifact.path, artifact.content);
    } else if (!fs.existsSync(artifact.path) || fs.readFileSync(artifact.path, 'utf8') !== artifact.content) {
      drift = true;
      process.stderr.write(`Search index drift: ${path.relative(ROOT, artifact.path)}\n`);
    }
    process.stdout.write(`${path.relative(ROOT, artifact.path)} ${artifact.gzipBytes}/${artifact.budget} gzip bytes\n`);
  });
  if (drift) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error}\n`);
    process.exitCode = 1;
  });
}

// Internal producer helpers for corpus-level compatibility regression checks.
module.exports = { buildLocale, compactBody };
