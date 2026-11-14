/* Updates the archive of known vulnerabilities (advisories/advisories.yaml) from OSV (osv.dev).
   The ONLY part of ASCESA that uses the network, and only when run on purpose: npm run advisories:update
   A scan never calls it: it reads the archive shipped with the tool and declares its date.
   For each package named in the catalog, the advisories of npm and PyPI are asked; only ids, aliases, a summary,
   severity, dates and affected version ranges are kept. No addresses are stored: an id is enough to look one up. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { loadCatalog, root } from '../engine/load.ts';

interface Osv { id: string; aliases?: string[]; summary?: string; published?: string; modified?: string; withdrawn?: string;
  database_specific?: { severity?: string };
  affected?: { package?: { name: string; ecosystem: string }; ranges?: { type: string; events: { introduced?: string; fixed?: string; last_affected?: string }[] }[] }[] }

const SEV: Record<string, string> = { CRITICAL: 'critical', HIGH: 'high', MODERATE: 'medium', MEDIUM: 'medium', LOW: 'low' };
const packages = [...new Set(loadCatalog().flatMap(e => e.match.packages ?? []))].filter(p => !p.includes('/') || p.startsWith('@')).sort();
// A scoped name is npm; a plain one can be either: both are asked.
const queries = packages.flatMap(p => (p.startsWith('@') ? [['npm', p]] : [['npm', p], ['PyPI', p]]));

const out: Record<string, unknown>[] = [];
for (const [ecosystem, name] of queries) {
  const res = await fetch('https://api.osv.dev/v1/query', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ package: { name, ecosystem } }) });
  if (!res.ok) { console.error(`${ecosystem} ${name}: HTTP ${res.status}`); process.exit(1); }
  const vulns = ((await res.json()) as { vulns?: Osv[] }).vulns ?? [];
  for (const v of vulns.filter(x => !x.withdrawn)) {
    const ranges = (v.affected ?? []).filter(a => a.package?.name === name && a.package.ecosystem === ecosystem)
      .flatMap(a => (a.ranges ?? []).filter(r => r.type === 'SEMVER' || r.type === 'ECOSYSTEM').map(r => {
        const ev = Object.assign({}, ...r.events) as { introduced?: string; fixed?: string; last_affected?: string };
        return { introduced: ev.introduced ?? '0', ...(ev.fixed ? { fixed: ev.fixed } : {}), ...(ev.last_affected ? { last_affected: ev.last_affected } : {}) };
      }));
    if (!ranges.length) continue;
    out.push({ id: v.id, ...(v.aliases?.length ? { aliases: [...v.aliases].sort() } : {}), package: name, ecosystem,
      summary: (v.summary ?? '').replace(/https?:\/\/\S+/g, '').trim(), severity: SEV[(v.database_specific?.severity ?? '').toUpperCase()] ?? 'unknown',
      published: (v.published ?? '').slice(0, 10), ranges });
  }
}
out.sort((a, b) => (`${a.package}|${a.id}` < `${b.package}|${b.id}` ? -1 : 1));
const doc = { schema_version: 1, updated: new Date().toISOString().slice(0, 10), source: 'OSV (osv.dev), ecosystems npm and PyPI', packages_checked: packages, advisories: out };
writeFileSync(join(root, 'advisories', 'advisories.yaml'),
  '# Known vulnerabilities of the packages named in the catalog. Written by `npm run advisories:update`; do not edit by hand.\n# Data from OSV (osv.dev), licensed by its sources (GitHub Advisory Database: CC BY 4.0).\n' + stringify(doc, { lineWidth: 0 }));
console.log(`packages: ${packages.length}, advisories: ${out.length}`);
