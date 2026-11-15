/* Tappa 4: risk following the ISO 31000 process. Properties of point 4.8 and the choices made with the user.
   Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { analyse, applyInterventions, interventions, riskRegister } from './analysis.ts';
import { assess } from './engine.ts';
import { loadCatalog, loadRules, loadSnapshot, root } from './load.ts';
import { levelOfScore, risks } from './risk.ts';
import type { Snapshot } from './types.ts';

const catalog = loadCatalog(), rules = loadRules();
const mock = () => loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
const base = (over: Partial<Snapshot['clients'][0]> = {}): Snapshot => ({
  schema_version: '0.1.0', host: { os: 'macos' }, coverage: {},
  clients: [{ id: 'cc', kind: 'claude-code', working_folders: ['~/work'], builtin_tools: ['Bash', 'Read', 'Edit', 'WebFetch'],
    permissions: { mode: 'unknown' }, sandbox: { present: false, enabled: null }, ...over }],
  stores: [{ id: 'st-work', kind: 'folder', label: 'work', location: '~/work' }],
});

test('4.8: every risk has at least one cause, and every open cause belongs to a risk', () => {
  const s = mock(), res = assess(s, catalog, rules), rs = risks(s, res);
  assert.ok(rs.length > 0 && rs.every(r => r.causes.length >= 1));
  const covered = new Set(rs.flatMap(r => r.causes));
  for (const c of res.causes) assert.ok(covered.has(c.id), `${c.id} has no risk`);
});

test('4.8: the residual risk never exceeds the initial risk', () => {
  const s = mock(), res = assess(s, catalog, rules);
  for (const r of riskRegister(s, catalog, rules, res, {})) assert.ok(r.residual!.score <= r.score, r.id);
});

test('4.8: removing a capability never increases a risk', () => {
  const s = mock(), res = assess(s, catalog, rules), before = new Map(risks(s, res).map(r => [r.id, r.score]));
  for (const iv of interventions(s, res, catalog)) {
    const s2 = applyInterventions(s, [iv.id], catalog);
    for (const r of risks(s2, assess(s2, catalog, rules))) assert.ok(r.score <= (before.get(r.id) ?? Infinity), `${iv.id} raises ${r.id}`);
  }
});

test('likelihood comes from exposure and settings: a direct trifecta is more likely than an indirect one', () => {
  // Direct: the platform reads the web and sends out.
  const direct = base();
  const rd = risks(direct, assess(direct, catalog, rules)).find(r => r.kind === 'leak')!;
  assert.ok(rd.likelihood.factors.some(f => f.code === 'exposure-direct'));
  // Indirect: no untrusted input of its own; a remote session writes in the folder it reads; it sends out through a server.
  const ind = base({ builtin_tools: ['Read', 'Edit'], mcp_servers: ['srv-cf'] });
  ind.mcp_servers = [{ id: 'srv-cf', name: 'cloudflare', client: 'cc', package: '@cloudflare/mcp-server-cloudflare' }];
  ind.clients.push({ id: 'cd', kind: 'claude-desktop', permissions: { mode: 'unknown' } });
  ind.grants = [{ id: 'grant-s1', client: 'cd', grantee: { kind: 'remote-session', ref: 'session_1' }, folders: ['~/work'] }];
  const resI = assess(ind, catalog, rules);
  assert.ok(resI.findings.some(f => f.rule === 'R2' && f.agent === 'cc'), 'the fixture is an indirect trifecta');
  const ri = risks(ind, resI).find(r => r.kind === 'leak' && r.agent === 'cc')!;
  assert.ok(ri.likelihood.factors.some(f => f.code.startsWith('exposure-indirect')));
  assert.ok(ri.likelihood.value <= 3, 'indirect is at most 3');
  assert.ok(ri.likelihood.value < rd.likelihood.value, 'direct is more likely than indirect');
  // Proved approval of each action lowers likelihood; the answers about knowledge never change it.
  const ev = [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'default' }];
  const ask = base({ permissions: { mode: 'ask', evidence: ev } });
  assert.ok(risks(ask, assess(ask, catalog, rules)).find(r => r.kind === 'leak')!.likelihood.points < rd.likelihood.points);
  const s = mock(), res = assess(s, catalog, rules);
  const a1 = analyse(s, catalog, rules, res, { version: 2, calibration: { egress: { 'claude-code': 'no' } } }, {});
  const a0 = analyse(s, catalog, rules, res, undefined, {});
  assert.deepEqual(a1.risks.map(r => r.score), a0.risks.map(r => r.score), 'knowledge is a separate indicator (option A)');
  assert.ok(a1.blindRisks.length > 0 && a0.blindRisks.length === 0);
});

test('consequence comes from the data declared: it discriminates', () => {
  const s = mock(), res = assess(s, catalog, rules);
  const none = risks(s, res, { storeData: Object.fromEntries((s.stores ?? []).map(x => [x.id, ['none']])) });
  const cred = risks(s, res, { storeData: Object.fromEntries((s.stores ?? []).map(x => [x.id, ['credentials']])) });
  const undecl = risks(s, res);
  const leak = (rs: typeof none) => rs.find(r => r.id === 'RK-leak|claude-code')!.consequence.value;
  assert.ok(leak(none) < leak(undecl) && leak(undecl) < leak(cred) + 1);
  assert.equal(levelOfScore(16), 'critical'); assert.equal(levelOfScore(8), 'high'); assert.equal(levelOfScore(4), 'medium'); assert.equal(levelOfScore(3), 'low');
});

test('the acceptance threshold decides the treatment, and the level of the report comes from the risks', () => {
  const s = mock(), res = assess(s, catalog, rules);
  const lowT = risks(s, res, { threshold: 'low' }), highT = risks(s, res, { threshold: 'high' });
  assert.ok(lowT.filter(r => r.above).length >= highT.filter(r => r.above).length);
  assert.ok(highT.every(r => r.above === (r.level === 'critical')));
  assert.ok(lowT.every(r => r.treatment === (r.above ? 'reduce' : 'accept')));
  const an = analyse(s, catalog, rules, res, undefined, { questions: undefined });
  assert.equal(an.risk.level, an.risks[0].level);
});
