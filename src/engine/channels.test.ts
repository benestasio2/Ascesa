/* Exit channels (2026-12-14): how data can leave, from the catalog, never guessed. They are information only:
   findings, ids, risks and levels are the same with or without them. Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyse } from './analysis.ts';
import { assess } from './engine.ts';
import { loadCatalog, loadRules } from './load.ts';
import type { CatalogEntry, Snapshot } from './types.ts';

const catalog = loadCatalog(), rules = loadRules();
/* A person with Claude Code (web tools, shell without sandbox), Gmail and Drive connected, and a server nobody knows. */
const snap = (sandbox = false): Snapshot => ({
  schema_version: '0.1.0', host: { os: 'macos' }, coverage: { searched: [], found: [], failed: [], not_covered: [] },
  clients: [{ id: 'cc', kind: 'claude-code', working_folders: ['~/lavoro'], builtin_tools: ['Bash', 'Read', 'Edit', 'WebFetch'],
    permissions: { mode: 'unknown' }, mcp_servers: ['srv-x'],
    sandbox: sandbox ? { present: true, enabled: true, network: { restricted: true } } : { present: false, enabled: null },
    account_connectors: [{ name: 'claude.ai Gmail', evidence: 'config' }, { name: 'claude.ai Google Drive', evidence: 'config' }] }],
  mcp_servers: [{ id: 'srv-x', name: 'misterioso', client: 'cc', transport: 'stdio', command: 'node', args_count: 1 }],
  stores: [{ id: 'st-lavoro', kind: 'folder', label: 'lavoro', location: '~/lavoro' }],
} as never);
const itemsOf = (s: Snapshot) => assess(s, catalog, rules).agents.find(a => a.id === 'cc')!.items;
const chOf = (s: Snapshot, name: RegExp) => itemsOf(s).filter(i => name.test(i.name)).flatMap(i => i.channels ?? []);

test('channels: Gmail sends messages, Drive shares and notifies, the web tools and the shell reach the web, an unknown server is unknown', () => {
  const s = snap();
  assert.deepEqual(chOf(s, /Gmail/), ['message']);
  assert.deepEqual(chOf(s, /Drive/), ['message', 'share']);
  assert.deepEqual(chOf(s, /web/i), ['web']);
  assert.deepEqual(chOf(s, /shell/i), ['web']);
  assert.deepEqual(chOf(s, /misterioso/), ['unknown']);
  // Only items with E have channels.
  for (const i of itemsOf(s)) assert.equal(!!i.channels, i.caps.includes('E'), i.name);
});

test('channels: with the network sandbox the shell has no exit, the connectors keep theirs', () => {
  const s = snap(true);
  assert.deepEqual(chOf(s, /shell/i), []);
  assert.deepEqual(chOf(s, /Gmail/), ['message']);
});

test('channels: the leak risk names its exits; findings, ids, risks and level do not depend on the channels', () => {
  const s = snap(), res = assess(s, catalog, rules), an = analyse(s, catalog, rules, res, undefined);
  const leak = an.risks.find(r => r.kind === 'leak' && r.agent === 'cc')!;
  assert.deepEqual(leak.channels, ['web', 'message', 'share', 'unknown']);
  // The same scan with a catalog without channels: everything else is identical.
  const bare = catalog.map(e => ({ ...e, channels: undefined, tools: e.tools?.map(t => ({ ...t, channels: undefined })) })) as CatalogEntry[];
  const res2 = assess(s, bare, rules), an2 = analyse(s, bare, rules, res2, undefined);
  assert.deepEqual(res2.findings.map(f => [f.id, f.severity]), res.findings.map(f => [f.id, f.severity]));
  assert.deepEqual(an2.risks.map(r => [r.id, r.score, r.level]), an.risks.map(r => [r.id, r.score, r.level]));
  assert.equal(an2.risk.level, an.risk.level);
  // Without channels in the catalog every exit is unknown, never guessed.
  assert.deepEqual(an2.risks.find(r => r.kind === 'leak' && r.agent === 'cc')!.channels, ['unknown']);
});

test('channels: the report names the exits of the leak risks and the exit each change of the plan closes', async () => {
  const { EXAMPLES, buildExample } = await import('../tools/examples.ts');
  const { html } = buildExample(EXAMPLES.find(e => e.name === 'organizzazione-esteso')!);
  const page = html.slice(0, html.indexOf('<script'));
  assert.match(page, /Da dove escono i dati: [^<]*Web/);
  assert.match(page, /Scollega Gmail da [^<]*<\/b><\/td>\n<td class="desc">.*?Chiude l’uscita: Messaggi a persone</);
  assert.match(page, /Togli github da [^<]*<\/b><\/td>\n<td class="desc">.*?Chiude l’uscita: Messaggi a persone e Condivisione e pubblicazione</);
});
