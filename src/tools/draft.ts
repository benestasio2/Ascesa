/* Draft catalog entries with the help of a language model (developer tool, never used by the scan).
   The model only writes; this module checks. Two steps:
   1. promptFor: the request for the model, built from the documentation of the tool (a local file) and from the
      catalog itself (capabilities, closed list of predicates, reviewed examples). Nothing is sent anywhere.
   2. importAnswer: the model's JSON answer becomes a catalog entry with status draft, only if every capability
      rests on a quote found word for word in the documentation, the entry passes the schema and matches nothing
      already in the catalog. The review sheet lists for the reviewer what to check, including the capabilities the
      draft leaves out: a missing capability lowers the risk, so absence is checked too. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { Document, isScalar, isSeq, visit } from 'yaml';
import { root } from '../engine/load.ts';
import type { CatalogEntry } from '../engine/types.ts';

export const CAPS = ['U', 'P', 'E', 'W', 'A'] as const;
type Cap = typeof CAPS[number];
export const DIRS: Record<CatalogEntry['kind'], string> = { 'mcp-server': 'mcp', 'builtin-tool': 'builtin', 'client-feature': 'features', 'account-connector': 'connectors' };

const schema = () => JSON.parse(readFileSync(join(root, 'schemas', 'catalog-entry.schema.json'), 'utf8'));
const predicates = () => {
  const w = schema().properties.conditions.items.properties.when;
  return { names: w.enum as string[], text: w.description as string };
};

const MEANING: Record<Cap, string> = {
  U: 'untrusted input: reads content that third parties can write (web pages, email, public issues, uploaded files, messages from others).',
  P: 'private data: reads data of the user or of other people that is not public (files, mailboxes, databases, private repositories, accounts).',
  E: 'egress: can make data leave (arbitrary HTTP requests, sending messages or email, public links, writing to places others outside can read).',
  W: 'write to a shared store: writes somewhere another agent or person reads (shared folders, repositories, issues, documents, databases).',
  A: 'irreversible action: deletes, pays, deploys, merges, changes permissions, or does something that cannot simply be undone.',
};

export type DraftInput = { kind: CatalogEntry['kind']; match: CatalogEntry['match']; doc: string; docName: string; tools?: string[] };

/* The examples: reviewed entries with tools and conditions, so the model sees the format and the grain. */
const EXAMPLES = ['mcp/filesystem.yaml', 'connectors/gmail.yaml', 'mcp/github.yaml'];

export function promptFor(inp: DraftInput): string {
  const p = predicates();
  const ex = EXAMPLES.map(f => readFileSync(join(root, 'catalog', f), 'utf8').trim());
  return [
    '# Task',
    `Propose an ASCESA catalog entry for this ${inp.kind}: ${JSON.stringify(inp.match)}.`,
    'ASCESA labels what an AI agent can do with a tool, to find paths where untrusted input meets private data and a way out.',
    'Use only the documentation below. Do not use what you remember about the tool. When the documentation does not say, leave the capability out and write the doubt in "uncertain".',
    '',
    '# Capabilities',
    ...CAPS.map(c => `- ${c} ${MEANING[c]}`),
    'Assign capabilities per tool when tools differ ("tools"); the entry-level "capabilities" apply to tools not listed.',
    'Every E says how data leaves, in "channels": on each group of tools with E, and on the entry for the E of the entry level or of a condition. web: requests to any address (browsers, fetch, shell); message: content delivered to people (email, chat, comments, calls); share: content made readable by others (public links, permissions, publishing).',
    '',
    '# Conditions (closed list)',
    `Capabilities that depend on configuration use "conditions" with "when" taken only from: ${p.names.join(', ')}.`,
    p.text,
    '',
    '# Evidence',
    'For every capability you assign (entry level, tool level, or added by a condition) give at least one item in "evidence":',
    'the capability, the tools it concerns (if any), a quote copied word for word from the documentation (one sentence or less), and why it supports the capability.',
    'Quotes are checked mechanically against the documentation: a quote that is not found word for word rejects the draft.',
    '',
    '# Answer',
    'Answer with one JSON object and nothing else:',
    '{"id": "lowercase-id", "title": "...", "capabilities": [...], "channels": [...], "tools": [{"names": [...], "capabilities": [...], "channels": [...]}], "conditions": [{"when": "...", "add": [...], "remove": [...], "tools": [...], "note": "..."}], "notes": "...", "refs": ["OWASP ASI.."], "evidence": [{"cap": "E", "tools": [...], "quote": "...", "why": "..."}], "uncertain": ["..."]}',
    'Omit "channels", "tools", "conditions" and "refs" when not needed. "kind" and "match" are set by the tool.',
    '',
    '# Examples of reviewed entries (YAML)',
    ...ex.flatMap(e => ['```yaml', e, '```']),
    '',
    inp.tools?.length ? `# Tool list\n${inp.tools.join(', ')}\n` : '',
    `# Documentation: ${inp.docName}`,
    '<documentation>',
    inp.doc,
    '</documentation>',
  ].join('\n');
}

type Evidence = { cap: Cap; tools?: string[]; quote: string; why: string };
type Answer = Partial<CatalogEntry> & { notes?: string; evidence?: Evidence[]; uncertain?: string[] };
export type DraftResult = { entry?: CatalogEntry; yaml?: string; problems: string[]; sheet: string; file?: string };

const norm = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

/* Reads the answer: a JSON object, optionally inside a code fence. */
export function parseAnswer(text: string): Answer {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = (m ? m[1] : text).trim();
  const start = body.indexOf('{'), end = body.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('no JSON object in the answer');
  return JSON.parse(body.slice(start, end + 1)) as Answer;
}

export function importAnswer(inp: DraftInput, ans: Answer, opts: { date: string; source: { kind: 'documentation' | 'code'; name: string; version: string }; catalog: CatalogEntry[] }): DraftResult {
  const problems: string[] = [];
  const doc = norm(inp.doc);
  const ev = Array.isArray(ans.evidence) ? ans.evidence : [];
  const found = ev.map(e => typeof e.quote === 'string' && e.quote.trim().length > 0 && doc.includes(norm(e.quote)));
  ev.forEach((e, i) => { if (!found[i]) problems.push(`quote not found in the documentation (${e.cap}): "${String(e.quote).slice(0, 80)}"`); });

  // Every capability the entry assigns, with the tools it concerns ('*' = entry level).
  const assigned: { cap: Cap; where: string; tools: string[] }[] = [
    ...(ans.capabilities ?? []).map(c => ({ cap: c, where: 'entry', tools: [] as string[] })),
    ...(ans.tools ?? []).flatMap(t => t.capabilities.map(c => ({ cap: c, where: `tools ${t.names.join(', ')}`, tools: t.names }))),
    ...(ans.conditions ?? []).flatMap(k => (k.add ?? []).map(c => ({ cap: c, where: `condition ${k.when}`, tools: k.tools ?? [] }))),
  ];
  for (const a of assigned) {
    const ok = ev.some((e, i) => found[i] && e.cap === a.cap && (!a.tools.length || !e.tools?.length || e.tools.some(t => a.tools.includes(t))));
    if (!ok) problems.push(`no verified quote for ${a.cap} (${a.where})`);
  }
  // Every E says how data leaves.
  const exits = (caps?: string[]) => (caps ?? []).includes('E');
  (ans.tools ?? []).filter(t => exits(t.capabilities) && !t.channels?.length).forEach(t => problems.push(`E without channels (tools ${t.names.join(', ')})`));
  if ((exits(ans.capabilities) || (ans.conditions ?? []).some(k => exits(k.add))) && !ans.channels?.length) problems.push('E without channels (entry)');
  // Tool names must exist in the tool list, when one is given.
  if (inp.tools?.length) {
    const named = [...(ans.tools ?? []).flatMap(t => t.names), ...(ans.conditions ?? []).flatMap(k => k.tools ?? [])];
    for (const n of new Set(named)) if (!inp.tools.includes(n)) problems.push(`tool not in the tool list: ${n}`);
  }

  const criteria: Partial<Record<Cap, string>> = {};
  for (const c of CAPS) {
    const why = [...new Set(ev.filter((e, i) => found[i] && e.cap === c).map(e => e.why?.trim()).filter(Boolean))];
    if (why.length && assigned.some(a => a.cap === c)) criteria[c] = why.join(' ');
  }
  const entry = {
    id: ans.id ?? '', kind: inp.kind, title: ans.title ?? '', match: inp.match,
    capabilities: ans.capabilities ?? [],
    ...(ans.channels?.length ? { channels: ans.channels } : {}),
    ...(ans.tools?.length ? { tools: ans.tools } : {}),
    ...(ans.conditions?.length ? { conditions: ans.conditions } : {}),
    ...(ans.notes ? { notes: ans.notes } : {}),
    ...(Object.keys(criteria).length ? { criteria } : {}),
    ...(ans.refs?.length ? { refs: ans.refs } : {}),
    reviewed: opts.date, status: 'draft' as const, source: opts.source,
  } as CatalogEntry;

  const ajv = new Ajv2020({ allErrors: true, strict: true });
  ajv.addFormat('date', /^\d{4}-\d{2}-\d{2}$/);
  const ok = ajv.compile(schema());
  if (!ok(JSON.parse(JSON.stringify(entry)))) for (const e of ok.errors ?? []) problems.push(`schema: ${e.instancePath || '/'} ${e.message}`);

  // Nothing already in the catalog may match the same thing.
  for (const e of opts.catalog) {
    if (e.id === entry.id) problems.push(`id already in the catalog: ${e.id}`);
    const same = (k: 'packages' | 'url_hosts' | 'names') => (entry.match[k] ?? []).filter(x => (e.match[k] ?? []).some(y => y.toLowerCase() === x.toLowerCase()));
    for (const x of [...same('packages'), ...same('url_hosts')]) problems.push(`${x} is already matched by ${e.id}`);
    if (!entry.match.packages && !entry.match.url_hosts) for (const x of same('names')) problems.push(`${x} is already matched by ${e.id}`);
  }

  const all = new Set(assigned.map(a => a.cap));
  const missing = CAPS.filter(c => !all.has(c));
  const unlisted = inp.tools?.filter(t => !(ans.tools ?? []).some(x => x.names.includes(t))) ?? [];
  const sheet = [
    `# Review sheet: ${entry.id || '(no id)'}`,
    '',
    `Draft prepared on ${opts.date} from "${opts.source.name}" (${opts.source.version}). The scan uses a draft, and the findings that rest on it are shown as not verified.`,
    '',
    '## Capabilities and evidence',
    ...ev.map((e, i) => `- [${found[i] ? 'found' : 'NOT FOUND'}] ${e.cap}${e.tools?.length ? ' (' + e.tools.join(', ') + ')' : ''}: "${e.quote}" — ${e.why ?? ''}`),
    '',
    '## Left out: check that they are really absent',
    'A missing capability lowers the risk. Without this entry the component would get the worst case.',
    ...(missing.length ? missing.map(c => `- ${c} ${MEANING[c]}`) : ['- none']),
    ...(unlisted.length ? ['', '## Tools not listed in the entry (they take the entry-level capabilities)', ...unlisted.map(t => `- ${t}`)] : []),
    ...(ans.uncertain?.length ? ['', '## Doubts of the draft', ...ans.uncertain.map(u => `- ${u}`)] : []),
    '',
    '## To make it reviewed',
    'Check every capability, and every absence, on the source; then set `status: reviewed`, `reviewer`, `reviewed` (date of the check) and the exact `source.version`, and run `npm run validate`.',
    ...(problems.length ? ['', '## Problems (the draft is not written)', ...problems.map(p => `- ${p}`)] : []),
  ].join('\n');

  if (problems.length) return { problems, sheet };
  // Same style as the catalog: short lists on one line.
  const d = new Document(entry);
  visit(d, { Seq: (_, n) => { if (isSeq(n) && n.items.every(isScalar)) n.flow = true; } });
  const yaml = d.toString({ lineWidth: 0, flowCollectionPadding: false });
  return { entry, yaml, problems, sheet, file: join('catalog', DIRS[entry.kind], `${entry.id}.yaml`) };
}
