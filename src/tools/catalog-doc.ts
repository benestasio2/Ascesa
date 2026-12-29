/* Writes docs/catalog.md, the table of catalog entries; a test checks that it is up to date. Usage: npm run catalog-doc */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REVIEW_DAYS } from '../engine/engine.ts';
import { loadCatalog, root } from '../engine/load.ts';
import type { CatalogEntry } from '../engine/types.ts';
import { reviewCalendar } from './review.ts';

const matches = (e: CatalogEntry) => [...(e.match.packages ?? []), ...(e.match.url_hosts ?? []).map(h => 'host ' + h), ...(e.match.names ?? [])].map(x => '`' + x + '`').join(', ');
const caps = (e: CatalogEntry) => { const always = new Set([...e.capabilities, ...(e.tools ?? []).flatMap(t => t.capabilities)]);
  return [...always, ...new Set((e.conditions ?? []).flatMap(k => k.add ?? []).filter(x => !always.has(x)).map(x => x + '*'))].join(' '); };

export function catalogDoc(entries: CatalogEntry[] = loadCatalog()): string {
  const by = new Map(reviewCalendar(entries).map(d => [d.id, d.by])), draft = entries.filter(e => e.status === 'draft').length;
  return ['# Catalog', '',
    'Generated from `catalog/` by `npm run catalog-doc`; do not edit by hand. Capabilities: U untrusted input, P private data, E egress, W write to a shared store, A irreversible action; * = only under a configuration condition.', '',
    `${entries.length} entries: ${entries.length - draft} reviewed by a person on the declared source, ${draft} drafts. A review counts for ${REVIEW_DAYS} days; the last column is the day by which it is done again (\`npm run review-due\`). What a draft assigns counts and is shown as not verified; what it leaves out stays at the worst case.`, '',
    'An entry whose name does not match any real package simply never matches: the component is reported as unclassified.', '',
    '| Entry | Kind | Matches | Capabilities | Review by |', '|---|---|---|---|---|',
    ...[...entries].sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.id < b.id ? -1 : 1)).map(e => `| ${e.title} | ${e.kind} | ${matches(e)} | ${caps(e) || 'none'} | ${by.get(e.id) ?? 'draft'} |`), ''].join('\n');
}

if (process.argv[1]?.endsWith('catalog-doc.ts')) {
  writeFileSync(join(root, 'docs', 'catalog.md'), catalogDoc());
  console.log('docs/catalog.md');
}
