/* Anonymous contribution: only what is listed goes in, the scan never writes it, the report offers it. Fictitious data. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSnapshot, root } from './load.ts';
import { buildReport } from '../report/build.ts';
import { aggregateContributions, contributionOf } from './contribution.ts';
import type { Contribution } from './contribution.ts';
import type { Snapshot } from './types.ts';

const ex = (n: string) => JSON.parse(readFileSync(join(root, 'examples', n), 'utf8'));
const ENV = '0123456789ab';
const strings = (v: unknown): string[] => typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...strings(x)]) : [];

/* A person with names everywhere: in platforms, servers, folders, paths, accounts. */
function personal(): Snapshot {
  const s = loadSnapshot(join(root, 'examples', 'personale.snapshot.json')) as unknown as Record<string, any>;
  s.clients[0].label = 'Portatile di Mario Rossi';
  s.clients[0].mcp_servers = [...s.clients[0].mcp_servers, 'srv-crm', 'srv-img', 'srv-weather', 'srv-remote', 'srv-own', 'srv-known'];
  s.mcp_servers.push(
    { id: 'srv-crm', name: 'CRM Cliente Bianchi', client: s.clients[0].id, scope: 'user', transport: 'stdio', command: 'node', args_count: 1, allowed_paths: ['C:/Users/mario.rossi/Clienti/Bianchi Srl'] },
    { id: 'srv-img', name: 'immagini-rossi', client: s.clients[0].id, scope: 'user', transport: 'stdio', command: 'docker', package: 'registry.bianchi-srl.local/crm-mcp', args_count: 3 },
    { id: 'srv-weather', name: 'meteo di Mario', client: s.clients[0].id, scope: 'user', transport: 'stdio', command: 'npx', package: 'mystery-weather-mcp', args_count: 2 },
    { id: 'srv-remote', name: 'server di Bianchi', client: s.clients[0].id, scope: 'user', transport: 'http', url_host: 'mcp.bianchi-srl.it' },
    { id: 'srv-own', name: 'paghe', client: s.clients[0].id, scope: 'user', transport: 'stdio', command: 'npx', package: '@bianchi-srl/mcp-paghe', args_count: 2 },
    { id: 'srv-known', name: 'nuovo', client: s.clients[0].id, scope: 'user', transport: 'stdio', command: 'npx', package: '@modelcontextprotocol/server-zeta', args_count: 2 });
  s.stores[0].label = 'Clienti Bianchi';
  s.stores[0].location = 'C:/Users/mario.rossi/Clienti';
  return s as unknown as Snapshot;
}

test('contribution: no personal name, path or answer, only public package names and counts', () => {
  const snap = personal();
  const { html } = buildReport(snap, ex('personale.mirato.answers.json'), undefined, {}, { env: ENV });
  const c = JSON.parse(html.match(/<script type="application\/json" id="contrib-data">(.*?)<\/script>/)![1]) as Contribution;
  const text = JSON.stringify(c);
  for (const bad of ['Mario', 'Rossi', 'mario.rossi', 'Bianchi', 'bianchi', 'Clienti', 'Portatile', 'meteo', 'immagini', 'C:/Users', '~/', 'Notes', 'Assistente'])
    assert.ok(!text.includes(bad), `contribution contains "${bad}"`);
  // The unknown public packages are named; the private image, the local command and the remote server are only counted.
  assert.deepEqual(c.unclassified.packages, [{ name: '@modelcontextprotocol/server-zeta', runner: 'npx', count: 1 }, { name: 'mystery-weather-mcp', runner: 'npx', count: 1 }]);
  // The scope of an unknown owner can be the name of a company: counted, not named. The same for every name of a redacted page.
  assert.equal(c.unclassified.other['private-package'], 1);
  const red = JSON.parse(buildReport(snap, undefined, { salt: 's' }, {}, { env: ENV }).html.match(/<script type="application\/json" id="contrib-data">(.*?)<\/script>/)![1]) as Contribution;
  assert.deepEqual([red.unclassified.packages, red.unclassified.other['private-package']], [[], 3]);
  assert.equal(c.unclassified.other['local-command'], 1);
  assert.equal(c.unclassified.other.container, 1);
  assert.equal(c.unclassified.other['remote-server'], 1);
  // No free text: every string is a key, an identifier, a version or a public package name.
  for (const s of strings(c)) assert.match(s, /^[A-Za-z0-9@/._:$-]*$/, s);
  // Questionnaire: counts per question id, never the answers.
  assert.ok(c.questionnaire && c.questionnaire.questions.length);
  assert.equal(c.env, ENV);
});

test('contribution: an image is named only when its owner is already in the catalog', () => {
  const s = personal() as unknown as Record<string, any>;
  const add = (id: string, image: string) => { s.clients[0].mcp_servers.push(id); s.mcp_servers.push({ id, name: id, client: s.clients[0].id, scope: 'user', transport: 'stdio', command: 'docker', package: image, args_count: 3 }); };
  // Unknown to the catalog, all of them: one of Docker's own space, one of a company on a public registry, one built here.
  add('a', 'mcp/not-in-the-catalog'); add('b', 'ghcr.io/bianchi-srl/crm-mcp'); add('c', 'crm-interno');
  const c = JSON.parse(buildReport(s as unknown as Snapshot, undefined, undefined, {}, { env: ENV }).html.match(/<script type="application\/json" id="contrib-data">(.*?)<\/script>/)![1]) as Contribution;
  assert.deepEqual(c.unclassified.packages.filter(p => p.runner === 'docker').map(p => p.name), ['mcp/not-in-the-catalog']);
  assert.equal(c.unclassified.other.container, 3);
});

test('contribution: valid for its schema in every example, shown in the report, never written by the scan', async () => {
  const { Ajv2020 } = await import('ajv/dist/2020.js');
  const ok = new Ajv2020({ allErrors: true, strict: true }).compile(JSON.parse(readFileSync(join(root, 'schemas', 'contribution.schema.json'), 'utf8')));
  const { EXAMPLES, buildExample } = await import('../tools/examples.ts');
  for (const e of EXAMPLES) {
    const { html } = buildExample(e);
    const m = html.match(/<script type="application\/json" id="contrib-data">(.*?)<\/script>/);
    assert.ok(m, `${e.name}: contribution in the page`);
    assert.ok(ok(JSON.parse(m![1])), `${e.name}: ${JSON.stringify(ok.errors?.slice(0, 2))}`);
    for (const b of ['data-contrib="copy"', 'data-contrib="issue"', 'data-contrib="download"']) assert.ok(html.includes(b), `${e.name}: ${b}`);
  }
  // Without an environment id (a report built elsewhere) there is no contribution section.
  assert.ok(!/id="contrib-data">{/.test(buildReport(loadSnapshot(join(root, 'examples', 'personale.snapshot.json'))).html));
  // The scan writes no contribution file: it exists only if the person downloads it from the report.
  for (const f of ['src/cli/scan.ts', 'src/cli/report.ts']) assert.ok(!readFileSync(join(root, f), 'utf8').includes('contribution.json'), f);
});

test('contribution: deterministic, and the aggregation counts each computer once', () => {
  const snap = personal(), answers = ex('personale.mirato.answers.json');
  const one = () => { const { res, an } = buildReport(snap, answers); return contributionOf(snap, res, an, answers, ENV, { ascesa: 't', report: 't' }); };
  const a = one();
  assert.deepEqual(one(), a);
  const md = aggregateContributions([a, { ...a, date: '2099-01-01' }, { ...a, env: 'ba9876543210' }]);
  assert.match(md, /3 contributi, 2 computer diversi/);
  assert.match(md, /`npx mystery-weather-mcp`: 2 computer/);
});

/* Version 2: risk, connector traces, folder grants and plan decisions, as counts. Connector names, folders, session
   ids and the decisions' steps never appear. Fictitious person with names in every field. */
test('contribution 2: risk, connector traces, grants and plan decisions are counted, never named', async () => {
  const s = personal() as unknown as Record<string, any>;
  s.clients[0].account_connectors = [{ name: 'claude.ai Gmail', evidence: 'trace' }, { name: 'claude.ai Diario di Mario', evidence: 'trace' }, { name: 'claude.ai Rossi CRM', evidence: 'trace' }];
  s.stores.push({ id: 'old-mario', kind: 'folder', location: 'C:/Users/mario.rossi/Vecchia Bianchi', missing: true });
  s.grants = [
    { id: 'g1', client: s.clients[0].id, grantee: { kind: 'remote-session', ref: 'session_mario1' }, folders: ['C:/Users/mario.rossi/Clienti'] },
    { id: 'g2', client: s.clients[0].id, grantee: { kind: 'remote-session', ref: 'session_mario2' }, folders: ['C:/Users/mario.rossi/Vecchia Bianchi'] },
    { id: 'g3', client: s.clients[0].id, grantee: { kind: 'routine', ref: 'trig_rossi' }, folders: ['C:/Users/mario.rossi/Clienti'] },
    { id: 'g4', client: s.clients[0].id, grantee: { kind: 'other', ref: 'Bianchi' }, folders: ['C:/Users/mario.rossi/Clienti'] }];
  const snap = s as unknown as Snapshot;
  const a0 = ex('personale.mirato.answers.json');
  // Gmail confirmed (spelt differently), the diary denied, the CRM not named; one connector said yes with no trace.
  // The knowledge block said the CRM unknown and Notion active: the CRM stays "not known", Notion has no trace.
  const answers = { ...a0, connectors: { Gmail: 'yes', 'Diario di Mario': 'no', 'Calendario Bianchi': 'yes' }, calibration: { ...(a0.calibration ?? {}), connectors: { 'Rossi CRM': 'unknown', Notion: 'yes', Gmail: 'no' } } };
  const first = buildReport(snap, answers);
  const [r1, r2] = first.an.remediation;
  const withPlan = { ...answers, treatment: { [r1.key]: 'not-applicable', ...(r2 ? { [r2.key]: 'remediated' } : {}) } };
  const { res, an, html } = buildReport(snap, withPlan as never, undefined, {}, { env: ENV });
  const c = contributionOf(snap, res, an, withPlan as never, ENV, { ascesa: 't', report: 't' });
  assert.equal(c.schema_version, 2);
  assert.deepEqual(c.connector_traces, { traces: 3, confirmed: 1, denied: 1, unknown: 1, not_in_answers: 0, declared_without_trace: 2 });
  assert.deepEqual(c.grants, { total: 3, by_kind: { 'remote-session': 2, routine: 1 }, folder_missing: 1 });
  assert.equal(c.risk!.level, an.risk.level);
  assert.equal(Object.values(c.risk!.by_level).reduce((x, y) => x + y, 0), an.risks.length);
  assert.equal(c.plan!.decided, r2 ? 2 : 1);
  const na = c.plan!.by_rule.reduce((t, r) => t + r.not_applicable, 0);
  assert.ok(na >= 1, 'the step marked not applicable is counted on its rules');
  for (const r of c.plan!.by_rule) assert.match(r.rule, /^R\d+$/);
  const text = JSON.stringify(c);
  for (const bad of ['Gmail', 'Diario', 'CRM', 'Calendario', 'Notion', 'Vecchia', 'session_mario', 'trig_rossi', 'Bianchi', 'mario', r1.key]) assert.ok(!text.includes(bad), `contribution contains "${bad}"`);
  const { Ajv2020 } = await import('ajv/dist/2020.js');
  const ok = new Ajv2020({ allErrors: true, strict: true }).compile(JSON.parse(readFileSync(join(root, 'schemas', 'contribution.schema.json'), 'utf8')));
  assert.ok(ok(c), JSON.stringify(ok.errors?.slice(0, 2)));
  // A version 1 contribution (without the new parts, and with the name of the format as an address) is still valid and still joined.
  const { risk: _r, connector_traces: _k, grants: _g, plan: _p, ...rest } = c;
  const v1 = { ...rest, $schema: 'https://ascesa.dev/schemas/contribution/1', schema_version: 1 as const, env: 'ba9876543210' };
  assert.ok(ok(v1), JSON.stringify(ok.errors?.slice(0, 2)));
  const md = aggregateContributions([c, v1]);
  assert.match(md, /2 contributi, 2 computer diversi/);
  assert.match(md, /## Rischio: il livello è calibrato\?\n\n1 computer/);
  assert.match(md, /\| 3 \| 1 \| 1 \| 1 \| 0 \| 2 \|/);
  assert.match(md, /su cartelle che non esistono più: 1 di 3/);
  assert.match(md, /## Piano: decisioni per regola/);
  // The page: buttons first, then "Cosa invii" closed, with the new rows.
  const tab = html.slice(html.indexOf('id="tab-contribuisci"'), html.indexOf('id="tab-metodo"'));
  assert.ok(tab.indexOf('data-contrib="issue"') < tab.indexOf('<details class="card contrib-what">'), 'buttons above the details');
  assert.ok(!/<details class="card contrib-what" open/.test(tab), 'details closed');
  for (const row of ['Rischio', 'Tracce dei connettori', 'Permessi alle cartelle', 'Decisioni del piano', '1 su cartelle che non esistono più', '3 tracce'])
    assert.ok(tab.includes(row), row);
});
