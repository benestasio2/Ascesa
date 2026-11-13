/* Writes docs/catalog.md, the table of catalog entries. Usage: npm run catalog-doc */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCatalog, root } from '../engine/load.ts';
import type { CatalogEntry } from '../engine/types.ts';

const entries = loadCatalog().sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
const matches = (e: CatalogEntry) => [...(e.match.packages ?? []), ...(e.match.url_hosts ?? []).map(h => 'host ' + h), ...(e.match.names ?? [])].map(x => '`' + x + '`').join(', ');
const caps = (e: CatalogEntry) => [...new Set([...e.capabilities, ...(e.tools ?? []).flatMap(t => t.capabilities),
  ...(e.conditions ?? []).flatMap(k => (k.add ?? []).map(x => x + '*'))])].join(' ');

let s = '# Catalog\n\nGenerated from `catalog/` by `npm run catalog-doc`; do not edit by hand. Capabilities: U untrusted input, P private data, E egress, W write to a shared store, A irreversible action; * = only under a configuration condition.\n\n'
  + 'Package names come from documentation and experience: an entry whose name does not match any real package simply never matches (fail-closed, reported as unclassified).\n\n'
  + '| Entry | Kind | Matches | Capabilities |\n|---|---|---|---|\n';
for (const e of entries) s += `| ${e.title} | ${e.kind} | ${matches(e)} | ${caps(e) || 'none'} |\n`;
writeFileSync(join(root, 'docs', 'catalog.md'), s);
console.log(`docs/catalog.md: ${entries.length} entries`);
