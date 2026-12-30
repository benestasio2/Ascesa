/* Validates the catalog entries and the example snapshots against their schemas,
   then checks what a schema cannot: references between sections, unique ids, ambiguous catalog matches.
   Usage: npm run validate [-- <snapshot.json> ...] */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { parse } from 'yaml';
import { schemaName } from '../engine/schema-name.ts';
import type { CatalogEntry } from '../engine/types.ts';
import { dueSoon, WARN_DAYS } from './review.ts';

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
const historyOk = ajv.compile(readJson('schemas/history.schema.json') as object);
const prevOk = ajv.compile(readJson('schemas/previous.schema.json') as object);
const answersOk = ajv.compile(readJson('schemas/answers.schema.json') as object);
const summaryOk = ajv.compile(readJson('schemas/summary.schema.json') as object);
const contributionOk = ajv.compile(readJson('schemas/contribution.schema.json') as object);
const assessmentOk = ajv.compile(readJson('schemas/assessment.schema.json') as object);
// Pilot study (7.8): the schema compiles; results are written only at the end of the study.
ajv.compile(readJson('schemas/pilot-results.schema.json') as object);
// The state of the Claude account: written by the ascesa-cloud skill, checked by the scan that reads it.
ajv.compile(readJson('schemas/cloud.schema.json') as object);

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
  // Every way an entry gives E says how data leaves (2026-12-14): a tool group with E, or the entry level and the conditions.
  const ce = data as { capabilities: string[]; channels?: string[]; tools?: { names: string[]; capabilities: string[]; channels?: string[] }[]; conditions?: { add?: string[] }[] };
  (ce.tools ?? []).filter(t => t.capabilities.includes('E') && !t.channels).forEach(t => fail(where, `tools ${t.names[0]}…: E without channels`));
  if ((ce.capabilities.includes('E') || (ce.conditions ?? []).some(k => k.add?.includes('E'))) && !ce.channels) fail(where, 'E at the entry level or in a condition without channels');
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
  // Common controls (Tappa 5): every mapping points to a norm and a reference that exist, every rule exists,
  // every reference of ISO/IEC 42001 is covered, every norm has its review sheet.
  type Ctl = { id: string; rules: string[]; question?: string; en?: { area?: string; title?: string; question?: string }; maps: { norm: string; ref: string; why: string; why_en?: string }[] };
  type Nrm = { id: string; en?: { kind?: string; edition?: string }; check?: { note?: string; en?: { source?: string; note?: string } }; refs: { ref: string; title_en?: string; area?: string }[] };
  const ctls = (parse(readFileSync(join(root, 'controls', 'controls.yaml'), 'utf8')) as { controls: Ctl[] }).controls;
  const { norms: nrms, areas_en } = parse(readFileSync(join(root, 'controls', 'norms.yaml'), 'utf8')) as { norms: Nrm[]; areas_en: Record<string, string> };
  const cids = ctls.map(c => c.id);
  cids.filter((x, i) => cids.indexOf(x) !== i).forEach(x => fail('controls/controls.yaml', `duplicate control ${x}`));
  for (const c of ctls) {
    c.rules.filter(r => !rids.includes(r)).forEach(r => fail('controls/controls.yaml', `${c.id}: unknown rule ${r}`));
    for (const m of c.maps) {
      const n = nrms.find(x => x.id === m.norm);
      if (!n) fail('controls/controls.yaml', `${c.id}: unknown norm ${m.norm}`);
      else if (!n.refs.some(r => r.ref === m.ref)) fail('controls/controls.yaml', `${c.id}: ${m.norm} has no reference ${m.ref}`);
      if (!m.why?.trim() || !m.why_en?.trim()) fail('controls/controls.yaml', `${c.id} -> ${m.norm} ${m.ref}: no reason, or not in both languages`);
    }
  }
  // Every text the report shows is there in Italian and in English (0.9).
  const both = (file: string, id: string, ok: unknown) => { if (!ok) fail(file, `${id}: no English`); };
  ctls.forEach(c => both('controls/controls.yaml', c.id, c.en?.area && c.en.title && (!c.question || c.en.question)));
  nrms.forEach(n => both('controls/norms.yaml', n.id, n.en?.kind && n.en.edition && (!n.check || n.check.en?.source && (!n.check.note || n.check.en.note)) && n.refs.every(r => r.title_en && (!r.area || areas_en[r.area]))));
  (rules.rules as { id: string; en?: object; it?: { fixes?: { note_en?: string }[] } }[]).forEach(r => both('rules/rules.yaml', r.id, r.en && (r.it?.fixes ?? []).every(x => x.note_en)));
  type Qst = { id: string; effect?: string; options?: [string, string][] | 'stores'; en?: { text?: string; why?: string; effect?: string; options?: Record<string, string> } };
  const qs = parse(readFileSync(join(root, 'questions', 'triggers.yaml'), 'utf8')) as { gates: Qst[]; questions: Qst[] };
  [...qs.gates, ...qs.questions].forEach(q => both('questions/triggers.yaml', q.id, q.en?.text && q.en.why && (!q.effect || q.en.effect) && (!Array.isArray(q.options) || q.options.every(([v]) => q.en!.options?.[v]))));
  for (const r of nrms.find(n => n.id === 'iso42001')?.refs ?? [])
    if (!ctls.some(c => c.maps.some(m => m.norm === 'iso42001' && m.ref === r.ref))) fail('controls/norms.yaml', `iso42001 ${r.ref} is not covered by any control`);
  for (const n of nrms) {
    try { readFileSync(join(root, 'controls', 'reviews', `${n.id}.yaml`), 'utf8'); } catch { fail('controls/reviews', `no review sheet for ${n.id}`); }
  }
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

// The other files of the specification (7.1), on the examples: answers, previous scan, history, and the complete
// export and the anonymous summary built from the mockup.
// Generated example reports (npm run examples) are not inputs.
for (const f of walk(join(root, 'examples')).filter(x => x.endsWith('.json') && !/[\\/]report[\\/]/.test(x))) {
  const where = relative(root, f), data = JSON.parse(readFileSync(f, 'utf8'));
  if (f.endsWith('.answers.json') && !answersOk(data)) fail(where, errs(answersOk.errors));
  if (f.endsWith('.prev.json') && !prevOk(data)) fail(where, errs(prevOk.errors));
  if (f.endsWith('.history.json') && !historyOk(Array.isArray(data) ? { $schema: schemaName('history', '1.0.0'), schema_version: '1.0.0', entries: data } : data)) fail(where, errs(historyOk.errors));
}
{
  const { buildReport } = await import('../report/build.ts');
  const { summaryOf } = await import('../engine/summary.ts');
  const { contributionOf } = await import('../engine/contribution.ts');
  const ex = (n: string) => JSON.parse(readFileSync(join(root, 'examples', n), 'utf8'));
  const snap = ex('mockup.snapshot.json'), answers = ex('mockup.answers.json');
  const built = buildReport(snap, answers, undefined, { prev: ex('mockup.prev.json'), history: ex('mockup.history.json') });
  if (!assessmentOk(JSON.parse(JSON.stringify(built.doc)))) fail('assessment of the mockup', errs(assessmentOk.errors));
  if (!summaryOk(summaryOf(snap, built.res, built.an, answers, 'abc123def456', 'test'))) fail('summary of the mockup', errs(summaryOk.errors));
  if (!contributionOk(contributionOf(snap, built.res, built.an, answers, 'abc123def456', { ascesa: 'test', report: 'test' }))) fail('contribution of the mockup', errs(contributionOk.errors));
}

console.log(`catalog entries: ${entries.length}, snapshots: ${snapshots.length}`);
// Only a warning: an entry not reviewed in time stays valid, and the report shows its findings as not verified.
const due = dueSoon(entries as unknown as CatalogEntry[], new Date().toISOString().slice(0, 10));
if (due.length) console.log(`to review within ${WARN_DAYS} days: ${due.map(d => `${d.id} (${d.by})`).join(', ')}`);
if (problems.length) { console.error(problems.map(p => '- ' + p).join('\n')); process.exit(1); }
console.log('all valid');
