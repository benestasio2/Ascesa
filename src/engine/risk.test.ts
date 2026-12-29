/* Tappa 4: risk following the ISO 31000 process. Properties of point 4.8 and the choices made with the user.
   Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { analyse, applyInterventions, interventions, levelOf } from './analysis.ts';
import { assess, entryState } from './engine.ts';
import { loadCatalog, loadRules, loadSnapshot, root } from './load.ts';
import { levelOfScore, riskLevel, risks } from './risk.ts';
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
  const covered = new Set(rs.flatMap(r => [...r.causes, ...(r.worst_case_causes ?? [])]));
  for (const c of res.causes) assert.ok(covered.has(c.id), `${c.id} has no risk`);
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

test('the acceptance threshold decides what is above it, and the level of the report comes from the risks', () => {
  const s = mock(), res = assess(s, catalog, rules);
  const lowT = risks(s, res, { threshold: 'low' }), highT = risks(s, res, { threshold: 'high' });
  assert.ok(lowT.filter(r => r.above).length >= highT.filter(r => r.above).length);
  assert.ok(highT.every(r => r.above === (r.level === 'critical')));
  assert.ok(lowT.every(r => !('treatment' in r) && !('residual' in r)), 'assessment only: no treatment, no residual');
  const an = analyse(s, catalog, rules, res, undefined, { questions: undefined });
  assert.equal(an.risk.level, an.risks[0].level);
});

test('experimental rules: their causes stay listed but do not set the level, and are counted apart', () => {
  const s = mock();
  const as = (status: 'stable' | 'experimental') => ({ ...rules, rules: rules.rules.map(r => ({ ...r, status })) });
  const res = assess(s, catalog, as('experimental')), rs = risks(s, res);
  assert.ok(res.causes.length > 0 && res.causes.every(c => c.experimental));
  assert.ok(rs.length > 0 && rs.every(r => r.experimental));
  const lv = riskLevel(rs);
  assert.equal(lv.level, null);
  assert.equal(lv.above, 0);
  assert.equal(lv.experimental, rs.length);
  assert.equal(levelOf(res).severity, null);
  assert.equal(levelOf(res).open.length, res.causes.length, 'experimental causes stay open');
  const st = assess(s, catalog, as('stable'));
  assert.ok(st.causes.every(c => !c.experimental));
  assert.notEqual(riskLevel(risks(s, st)).level, null);
});

test('an experimental rule does not hide a certain weakness of its platform (0.7)', () => {
  // A hook that reaches the network (R27, experimental) joins the integrity risk; the sandbox turned off (R10) is certain.
  const s = base({ builtin_tools: ['Read'], sandbox: { present: true, enabled: false }, hooks: [{ event: 'PreToolUse', command: 'curl', origin: 'user', signals: ['network'] }] } as never);
  const rs = risks(s, assess(s, catalog, rules)), rule = (id: string) => id.split('-')[0];
  assert.deepEqual(rs.filter(r => r.experimental).map(r => r.causes.map(rule).sort()), [['R10', 'R27']]);
  assert.deepEqual(rs.filter(r => !r.experimental).map(r => [r.kind, r.causes.map(rule)]), [['weakness', ['R10']]]);
  assert.equal(riskLevel(rs).level, rs.find(r => r.kind === 'weakness')!.level);
});

test('unknown components: what they could add to a risk is said beside it, and only their own risks are counted apart (0.7)', () => {
  // The web reads, an unknown server could send and act: the leak exists only with it.
  const mystery = (over: Partial<Snapshot['clients'][0]>): Snapshot => ({ ...base({ mcp_servers: ['m'], ...over }), mcp_servers: [{ id: 'm', name: 'mystery', client: 'cc' }] });
  const of = (s: Snapshot) => { const res = assess(s, catalog, rules), rs = risks(s, res); return { res, rs, lv: riskLevel(rs) }; };
  const only = of(mystery({ builtin_tools: ['Read'] }));
  assert.ok(only.rs.filter(r => ['leak', 'integrity'].includes(r.kind)).every(r => r.worst_case && r.confidence.reasons.includes('worst-case')));
  assert.equal(only.lv.worst_case, 2);
  assert.equal(only.lv.experimental, 0, 'an unknown component is not an experimental rule');
  // Approval of each action, and the unknown server allowed: the known tools still ask.
  const ask = { mode: 'ask' as const, allow: ['mcp__mystery'], evidence: [{ file: 's', key: 'permissions.defaultMode', value: 'default' }, { file: 's', key: 'permissions.allow', value: 'mcp__mystery' }] };
  const both = of(mystery({ permissions: ask })), alone = of(base({ permissions: { ...ask, allow: [], evidence: ask.evidence.slice(0, 1) } }));
  assert.equal(both.lv.level, alone.lv.level);
  for (const r of alone.rs) { const n = both.rs.find(x => x.id === r.id)!; assert.deepEqual([n.score, n.worst_case, n.likelihood], [r.score, undefined, r.likelihood], r.id); }
  assert.equal(both.rs.find(r => r.kind === 'leak')!.worst_case_level, 'critical');
  assert.equal(both.lv.worst_case_level, 'critical');
});

test('catalog entries: verified only when reviewed on a declared source in the last 183 days at the time of the scan', () => {
  const e = { ...catalog[0], source: undefined, reviewer: undefined };
  const src = { source: { kind: 'documentation' as const, name: 'README', version: '1.0.0' }, reviewer: 'tester' };
  assert.equal(entryState({ ...e, status: 'draft' }, '2026-03-01T00:00:00Z'), 'draft');
  assert.equal(entryState({ ...e, ...src, status: 'draft' }, '2026-03-01T00:00:00Z'), 'draft');
  assert.equal(entryState({ ...e, status: 'reviewed' }, '2026-03-01T00:00:00Z'), 'no-source');
  assert.equal(entryState({ ...e, ...src, status: 'reviewed', reviewed: '2026-01-01' }, '2026-03-01T00:00:00Z'), 'verified');
  assert.equal(entryState({ ...e, ...src, status: 'reviewed', reviewed: '2026-01-01' }, '2026-07-03T00:00:00Z'), 'verified');
  assert.equal(entryState({ ...e, ...src, status: 'reviewed', reviewed: '2026-01-01' }, '2026-07-04T00:00:00Z'), 'expired');
  // Findings name the entries they rest on that are not verified; once all are verified, none.
  // A scan long after every review makes all entries expired, whatever the catalog holds today.
  const s = mock(), at = s.collected_at!.slice(0, 10);
  assert.ok(assess({ ...s, collected_at: '2099-01-01T00:00:00Z' }, catalog, rules).findings.some(f => f.unverified?.length));
  const ok = catalog.map(x => ({ ...x, ...src, status: 'reviewed' as const, reviewed: at }));
  assert.ok(assess(s, ok, rules).findings.every(f => !f.unverified));
});

test('4: confidence of each risk: high when everything was read, medium when the approval is not set in a file, low when to be confirmed', () => {
  const conf = (s: Snapshot) => { const res = assess(s, catalog, rules); return risks(s, res).find(r => r.kind === 'leak')!.confidence; };
  // Approval of each action proved in a file, everything read: high.
  assert.deepEqual(conf(base({ permissions: { mode: 'ask', evidence: [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'default' }] } })), { level: 'high', reasons: [] });
  // No file sets the mode: the likelihood is estimated.
  assert.deepEqual(conf(base()), { level: 'medium', reasons: ['approval-unverified'] });
  // Egress only from a connector seen as a trace: the risk is to be confirmed.
  const trace = conf(base({ builtin_tools: ['Read', 'WebSearch'], account_connectors: [{ name: 'claude.ai Gmail', evidence: 'trace' }] }));
  assert.equal(trace.level, 'low');
  assert.ok(trace.reasons.includes('tentative'));
  // Every risk of the example has one, and the reasons agree with the level.
  const m = mock(), all = risks(m, assess(m, catalog, rules));
  for (const r of all) {
    const low = ['tentative', 'worst-case', 'experimental'].some(x => r.confidence.reasons.includes(x as never));
    assert.equal(r.confidence.level, low ? 'low' : r.confidence.reasons.length ? 'medium' : 'high', r.id);
  }
});
