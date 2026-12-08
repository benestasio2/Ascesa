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
  s.clients[0].mcp_servers = [...s.clients[0].mcp_servers, 'srv-crm', 'srv-img', 'srv-weather', 'srv-remote'];
  s.mcp_servers.push(
    { id: 'srv-crm', name: 'CRM Cliente Bianchi', client: s.clients[0].id, scope: 'user', transport: 'stdio', command: 'node', args_count: 1, allowed_paths: ['C:/Users/mario.rossi/Clienti/Bianchi Srl'] },
    { id: 'srv-img', name: 'immagini-rossi', client: s.clients[0].id, scope: 'user', transport: 'stdio', command: 'docker', package: 'registry.bianchi-srl.local/crm-mcp', args_count: 3 },
    { id: 'srv-weather', name: 'meteo di Mario', client: s.clients[0].id, scope: 'user', transport: 'stdio', command: 'npx', package: 'mystery-weather-mcp', args_count: 2 },
    { id: 'srv-remote', name: 'server di Bianchi', client: s.clients[0].id, scope: 'user', transport: 'http', url_host: 'mcp.bianchi-srl.it' });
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
  // The unknown public package is named; the private image, the local command and the remote server are only counted.
  assert.deepEqual(c.unclassified.packages, [{ name: 'mystery-weather-mcp', runner: 'npx', count: 1 }]);
  assert.equal(c.unclassified.other['local-command'], 1);
  assert.equal(c.unclassified.other.container, 1);
  assert.equal(c.unclassified.other['remote-server'], 1);
  // No free text: every string is a key, an identifier, a version or a public package name.
  for (const s of strings(c)) assert.match(s, /^[A-Za-z0-9@/._:$-]*$/, s);
  // Questionnaire: counts per question id, never the answers.
  assert.ok(c.questionnaire && c.questionnaire.questions.length);
  assert.equal(c.env, ENV);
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
  for (const f of ['src/cli/scan.ts', 'src/cli/report.ts']) assert.ok(!readFileSync(join(root, f), 'utf8').includes('contributo.json'), f);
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
