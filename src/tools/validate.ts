/* Validates the catalog entries and the example snapshots against their schemas,
   then checks what a schema cannot: references between sections, unique ids, ambiguous catalog matches.
   Usage: npm run validate [-- <snapshot.json> ...] */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { parse } from 'yaml';

const root = fileURLToPath(new URL('../../', import.meta.url));
const readJson = (p: string): unknown => JSON.parse(readFileSync(join(root, p), 'utf8'));
const walk = (dir: string): string[] => readdirSync(dir).sort().flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

const ajv = new Ajv2020({ allErrors: true, strict: true });
// Formats checked by pattern, to avoid one more dependency.
ajv.addFormat('date-time', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/);
ajv.addFormat('date', /^\d{4}-\d{2}-\d{2}$/);
const snapshotOk = ajv.compile(readJson('schemas/snapshot.schema.json') as object);
const entryOk = ajv.compile(readJson('schemas/catalog-entry.schema.json') as object);
const rulesOk = ajv.compile(readJson('schemas/rules.schema.json') as object);
const resultOk = ajv.compile(readJson('schemas/result.schema.json') as object);

const problems: string[] = [];
const fail = (where: string, msg: string) => problems.push(`${where}: ${msg}`);
const errs = (e: typeof entryOk.errors) => (e ?? []).map(x => `${x.instancePath || '/'} ${x.message}`).join('; ');

// Catalog
type Entry = { id: string; kind: string; match: { client_kinds?: string[]; names?: string[]; packages?: string[] } };
const entries: Entry[] = [];
for (const file of walk(join(root, 'catalog')).filter(f => /\.ya?ml$/.test(f))) {
  const where = relative(root, file);
  let data: unknown;
  try { data = parse(readFileSync(file, 'utf8')); } catch (e) { fail(where, 'not valid YAML: ' + (e as Error).message.split('\n')[0]); continue; }
  if (!entryOk(data)) { fail(where, errs(entryOk.errors)); continue; }
  entries.push(data as Entry);
}
const seen = new Map<string, string>();
for (const e of entries) {
  const keys = [`id:${e.id}`,
    ...(e.match.packages ?? []).map(p => `package:${p.toLowerCase()}`),
    ...(e.match.names ?? []).flatMap(n => (e.match.client_kinds ?? ['*']).map(k => `name:${k}:${n.toLowerCase()}`))];
  for (const k of keys) {
    if (seen.has(k)) fail(`catalog/${e.id}`, `${k} also matched by ${seen.get(k)}`);
    else seen.set(k, e.id);
  }
}

// Rules
try {
  const rules = parse(readFileSync(join(root, 'rules', 'rules.yaml'), 'utf8')) as { rules?: { id: string }[] };
  if (!rulesOk(rules)) fail('rules/rules.yaml', errs(rulesOk.errors));
// The documented export (result.json) checked on the golden result.
const golden = readJson('tests/golden/mockup.result.json');
if (!resultOk(golden)) fail('tests/golden/mockup.result.json', errs(resultOk.errors));
  // The archive of known vulnerabilities shipped with the tool.
  const advOk = ajv.compile(readJson('schemas/advisories.schema.json') as object);
  const adv = parse(readFileSync(join(root, 'advisories', 'advisories.yaml'), 'utf8'));
  if (!advOk(adv)) fail('advisories/advisories.yaml', errs(advOk.errors));
  const rids = (rules.rules ?? []).map(r => r.id);
  rids.filter((x, i) => rids.indexOf(x) !== i).forEach(x => fail('rules/rules.yaml', `duplicate rule ${x}`));
} catch (e) { fail('rules/rules.yaml', 'not valid YAML: ' + (e as Error).message.split('\n')[0]); }

// Snapshots
type Snap = Record<string, Array<Record<string, unknown>> | unknown>;
const snapshots = process.argv.slice(2).length ? process.argv.slice(2) : walk(join(root, 'examples')).filter(f => f.endsWith('.snapshot.json'));
for (const file of snapshots) {
  const where = relative(root, file) || file;
  const s = JSON.parse(readFileSync(file, 'utf8')) as Snap;
  if (!snapshotOk(s)) { fail(where, errs(snapshotOk.errors)); continue; }
  const list = (k: string) => (Array.isArray(s[k]) ? s[k] : []) as Array<Record<string, unknown>>;
  const ids = (k: string) => new Set(list(k).map(x => x.id as string));
  const sections = ['clients', 'agents', 'mcp_servers', 'instructions', 'skills', 'stores', 'grants', 'secrets', 'identities'];
  const all = sections.flatMap(k => list(k).map(x => x.id as string));
  all.filter((x, i) => all.indexOf(x) !== i).forEach(x => fail(where, `duplicate id ${x}`));
  const must = (from: string, key: string, to: string) => list(from).forEach(x => {
    const v = x[key];
    for (const r of (Array.isArray(v) ? v : v == null ? [] : [v]) as string[]) if (!ids(to).has(r)) fail(where, `${from} ${x.id}: ${key} "${r}" not in ${to}`);
  });
  must('clients', 'identity', 'identities'); must('clients', 'mcp_servers', 'mcp_servers');
  must('clients', 'instructions', 'instructions'); must('clients', 'skills', 'skills');
  for (const k of ['agents', 'mcp_servers', 'instructions', 'skills', 'grants', 'secrets']) must(k, 'client', 'clients');
  must('instructions', 'store', 'stores'); must('skills', 'store', 'stores'); must('agents', 'store', 'stores');
  must('agents', 'instructions', 'instructions'); must('agents', 'skills', 'skills'); must('secrets', 'mcp_server', 'mcp_servers');
  // Each server must be listed by the client it names, and the other way round.
  list('mcp_servers').forEach(m => {
    const c = list('clients').find(x => x.id === m.client);
    if (c && !((c.mcp_servers as string[] | undefined) ?? []).includes(m.id as string)) fail(where, `mcp_server ${m.id} not listed by client ${m.client}`);
  });
}

console.log(`catalog entries: ${entries.length}, snapshots: ${snapshots.length}`);
if (problems.length) { console.error(problems.map(p => '- ' + p).join('\n')); process.exit(1); }
console.log('all valid');
