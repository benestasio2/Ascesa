/* Engine tests. Golden files: tests/golden/<name>.result.json; regenerate with UPDATE_GOLDEN=1 npm test
   and review the diff before committing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assess, unknownIn } from './engine.ts';
import { loadCatalog, loadRules, loadSnapshot, root } from './load.ts';
import type { Snapshot } from './types.ts';

const catalog = loadCatalog(), rules = loadRules();
const run = (s: Snapshot) => assess(s, catalog, rules);
const rulesOf = (s: Snapshot) => run(s).findings.map(f => `${f.rule}:${f.agent}:${f.severity}`);

test('golden: mockup', () => {
  const file = join(root, 'tests', 'golden', 'mockup.result.json');
  const res = run(loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')));
  if (process.env.UPDATE_GOLDEN || !existsSync(file)) writeFileSync(file, JSON.stringify(res, null, 2) + '\n');
  assert.deepEqual(res, JSON.parse(readFileSync(file, 'utf8')));
});

test('same snapshot, same result, ids included', () => {
  const s = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
  assert.equal(JSON.stringify(run(s)), JSON.stringify(run(structuredClone(s))));
});

// A minimal Claude Code: shell, files and web, no sandbox.
const base = (over: Partial<Snapshot['clients'][0]> = {}): Snapshot => ({
  schema_version: '0.1.0', host: { os: 'windows' }, coverage: {},
  clients: [{ id: 'cc', kind: 'claude-code', working_folders: ['~/work'], builtin_tools: ['Bash', 'Read', 'Edit', 'WebFetch'],
    permissions: { mode: 'accept-edits' }, sandbox: { present: false, enabled: null }, ...over }],
});

test('trifecta through the shell without a network sandbox', () => {
  assert.deepEqual(rulesOf(base()), ['R1:cc:critical', 'R3:cc:high']);
});

test('an enabled sandbox with restricted network removes the shell egress', () => {
  const s = base({ builtin_tools: ['Bash', 'Read', 'Edit'], sandbox: { present: true, enabled: true, network: { restricted: true } } });
  s.host.os = 'macos';
  assert.deepEqual(rulesOf(s), []);
});

test('2.6 regression: on native Windows the Claude Code sandbox does not run, so it removes nothing', () => {
  const s = base({ builtin_tools: ['Bash', 'Read', 'Edit'], sandbox: { present: true, enabled: true, network: { restricted: true } } });
  assert.equal(s.host.os, 'windows');
  assert.ok(rulesOf(s).some(r => r.startsWith('R1:')), 'the shell still sends data out');
});

test('2.4 regression: unpinned package, plaintext credential, no approval, auto-approved MCP, known vulnerability', () => {
  const s = base({ permissions: { mode: 'bypass', evidence: [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'bypassPermissions' }] },
    auto_approved_mcp: [{ file: '~/.claude/settings.json', key: 'enableAllProjectMcpServers', value: 'true' }], mcp_servers: ['srv-a', 'srv-b'] });
  s.mcp_servers = [{ id: 'srv-a', name: 'a', client: 'cc', package: 'pkg-a', pinned: false }, { id: 'srv-b', name: 'b', client: 'cc', package: 'pkg-b', version: '1.2.0', pinned: true }];
  s.secrets = [{ id: 'sec-token', name: 'API_TOKEN', kind: 'env', client: 'cc', mcp_server: 'srv-a', file: '~/.claude.json' }];
  const adv = { schema_version: 1, updated: '2026-11-14', source: 'test', packages_checked: ['pkg-b'],
    advisories: [{ id: 'GHSA-test', package: 'pkg-b', ecosystem: 'npm', summary: 'test', severity: 'critical', published: '2026-01-01', ranges: [{ introduced: '1.0.0', fixed: '1.2.1' }] }] };
  const res = assess(s, catalog, { ...rules, advisories: adv });
  const got = new Set(res.findings.map(f => f.rule));
  for (const r of ['R11', 'R12', 'R13', 'R14', 'R16']) assert.ok(got.has(r), r);
  assert.equal(res.findings.find(f => f.rule === 'R16')!.severity, 'critical', 'severity of the advisory');
  // Fixed version: no vulnerability; pinned: no R11 on it.
  s.mcp_servers[1].version = '1.2.1';
  const res2 = assess(s, catalog, { ...rules, advisories: adv });
  assert.ok(!res2.findings.some(f => f.rule === 'R16'));
  assert.deepEqual(res2.findings.filter(f => f.rule === 'R11').map(f => f.evidence[0]), ['srv-a']);
});

test('2.1 regression: every rule leaves a line for every subject, and "passed" needs a visible subject', () => {
  const s = base();
  s.agents = [{ id: 'ag-cloud', client: 'cc', name: 'cloud', defined_by: 'instruction', origin: 'user', runs_on: ['cloud-routine'] }];
  const res = run(s);
  for (const r of rules.rules) assert.ok(res.controls.some(c => c.rule === r.id), `${r.id} has no control line`);
  assert.equal(res.controls.filter(c => c.outcome === 'failed').length >= new Set(res.findings.map(f => f.rule)).size, true);
  assert.equal(res.controls.find(c => c.rule === 'R1' && c.subject === 'ag-cloud')!.outcome, 'not-evaluated', 'not visible is never passed');
  assert.equal(res.controls.find(c => c.rule === 'R4' && c.subject === 'cc')!.outcome, 'not-evaluated');
  assert.equal(res.controls.find(c => c.rule === 'R15' && c.subject === 'cc')!.outcome, 'not-evaluated', 'no owner declared anywhere');
  s.clients[0].owner = 'Mario';
  assert.equal(run(s).controls.find(c => c.rule === 'R15' && c.subject === 'cc')!.outcome, 'passed');
  assert.ok(run(s).findings.some(f => f.rule === 'R15' && f.path[0] === 'ag-cloud'));
});

test('a sandbox present but disabled protects nothing', () => {
  const s = base({ builtin_tools: ['Bash', 'Read', 'Edit'], sandbox: { present: true, enabled: false, network: { restricted: true } } });
  assert.deepEqual(rulesOf(s), ['R1:cc:critical', 'R3:cc:high', 'R10:cc:medium']);
});

const proof = [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'default' }];
test('approval of each action lowers the trifecta, a broad shell allow cancels it', () => {
  assert.deepEqual(rulesOf(base({ permissions: { mode: 'ask', evidence: proof } })), ['R1:cc:high', 'R3:cc:medium']);
  assert.deepEqual(rulesOf(base({ permissions: { mode: 'ask', allow: ['Bash'], evidence: proof } })), ['R1:cc:critical', 'R3:cc:high']);
});

test('a skill that approves its own tools: the confirmation of the platform holds in part, unless a rule stops it first', () => {
  const ask = (more: object = {}) => ({ mode: 'ask' as const, evidence: [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'default' }], ...more });
  const status = (skill: object, permissions = ask()) => { const s = base({ permissions }); s.skills = [{ id: 'sk', client: 'cc', name: 'publish', path: '~/.claude/skills/publish/SKILL.md', source: 'user', ...skill }] as never; const r = run(s);
    return [r.agents.find(a => a.id === 'cc')!.approval.status, r.findings.find(f => f.rule === 'R31')?.severity ?? null]; };
  assert.deepEqual(status({}), ['yes', null]);
  assert.deepEqual(status({ allowed_tools: ['Read', 'Bash(git status *)'] }), ['yes', null]);
  assert.deepEqual(status({ allowed_tools: ['Bash(curl *)'] }), ['partial', 'high']);
  assert.deepEqual(status({ allowed_tools: ['Bash(curl *)'] }, ask({ deny: ['Bash(curl:*)'] })), ['yes', null]);
  assert.deepEqual(status({ allowed_tools: ['Bash(curl *)'] }, ask({ ask: ['Bash'] })), ['yes', null]);
  // Only the person can start it: the confirmation holds; a precise command is theirs to choose, any command is a finding.
  assert.deepEqual(status({ allowed_tools: ['Bash(git push *)'], only_user_starts: true }), ['yes', null]);
  assert.deepEqual(status({ allowed_tools: ['Bash'], only_user_starts: true }), ['yes', 'medium']);
  // Set by an administrator: not a finding for the person, and the confirmation is partial all the same.
  assert.deepEqual(status({ allowed_tools: ['Bash'], source: 'managed' }), ['partial', null]);
  // Names with wildcards approve nothing, as the platform says.
  assert.deepEqual(status({ allowed_tools: ['*', 'mcp__*'] }), ['yes', null]);
});

test('approval without a file and key that prove it is not verified and lowers nothing', () => {
  const res = run(base({ permissions: { mode: 'ask' } }));
  assert.equal(res.agents.find(a => a.id === 'cc')!.approval.status, 'unverified');
  assert.deepEqual(res.findings.map(f => `${f.rule}:${f.severity}`), ['R1:critical', 'R3:high']);
});

test('built-in tools deduced from the catalog make the finding uncertain, and one cause per platform', () => {
  const res = run({ ...base({ builtin_tools: undefined }) });
  const r1 = res.findings.find(f => f.rule === 'R1')!;
  assert.equal(r1.confidence, 'uncertain');
  assert.ok(r1.uncertain.every(u => u.source === 'catalog'));
  assert.equal(run(base()).findings.find(f => f.rule === 'R1')!.confidence, 'confirmed');
  assert.deepEqual(res.causes.map(c => c.rule), ['R1', 'R3']);
});

test('a denied tool is not counted', () => {
  const s = base({ builtin_tools: ['Read', 'WebFetch'], permissions: { mode: 'accept-edits', deny: ['WebFetch'] } });
  assert.deepEqual(rulesOf(s), []);
});

test('a routine grant on the folder holding instructions makes them contaminable', () => {
  const s: Snapshot = {
    ...base({ builtin_tools: ['Read'], instructions: ['ins'] }),
    instructions: [{ id: 'ins', client: 'cc', path: '~/vault/CLAUDE.md', store: 'vault' }],
    stores: [{ id: 'vault', kind: 'folder', location: '~/vault' }],
    grants: [{ id: 'g1', client: 'cc', grantee: { kind: 'routine', ref: 'trig_x' }, folders: ['~/Vault'] }],
  };
  const f = run(s).findings.find(x => x.rule === 'R6');
  assert.ok(f, 'R6 expected');
  assert.deepEqual(f.path, ['grant:g1', 'vault', 'cc']);
});

test('an unknown server is reported, not assumed safe: the worst case is assumed and said so', () => {
  const s: Snapshot = { ...base({ builtin_tools: [], mcp_servers: ['m'] }), mcp_servers: [{ id: 'm', name: 'mystery', client: 'cc' }] };
  const res = run(s);
  assert.ok(res.findings.some(f => f.rule === 'R5' && f.severity === 'review'));
  const r1 = res.findings.find(f => f.rule === 'R1')!;
  assert.ok(r1, 'a local server runs with the permissions of the user: worst case U, P, E');
  assert.deepEqual([r1.confidence, r1.worst_case], ['uncertain', ['mystery']], 'deduced, never confirmed');
  assert.ok(r1.assumptions.some(a => a.includes('caso peggiore')));
  assert.ok(res.agents[0].items.find(i => i.name === 'mystery')!.worst_case);
  // Only what is read in the configuration: no worst case, so nothing beyond R5.
  assert.deepEqual(assess(s, catalog, rules, { strict: true, inner: true }).findings.map(f => f.rule), ['R5']);
});

test('an unknown server beside known tools: what holds without it stays certain, what only it could do is at worst (0.7)', () => {
  const alone = base(), beside: Snapshot = { ...base({ mcp_servers: ['m'] }), mcp_servers: [{ id: 'm', name: 'mystery', client: 'cc' }] };
  const before = run(alone), after = run(beside);
  // Regression: up to 0.6.1 the unknown server in the evidence made the whole finding a guess.
  for (const f of before.findings) assert.deepEqual(after.findings.find(x => x.id === f.id), f, `${f.rule}: the same finding, with the same evidence`);
  assert.deepEqual(after.findings.filter(f => !before.findings.some(x => x.id === f.id)).map(f => f.rule), ['R5']);
  assert.deepEqual(unknownIn(after), ['mystery'], 'still named as unknown');
  // Regression: an unknown component on the folder of the instructions of another platform was counted, because no tool is in the evidence of R6.
  const vault: Snapshot = { ...base({ instructions: ['i'], builtin_tools: ['Read'] }), stores: [{ id: 'vault', kind: 'folder', location: '~/vault' }],
    instructions: [{ id: 'i', client: 'cc', path: '~/vault/CLAUDE.md', store: 'vault' }], mcp_servers: [{ id: 'm', name: 'mystery', client: 'cd', allowed_paths: ['~/vault'] }] };
  vault.clients.push({ id: 'cd', kind: 'claude-desktop', mcp_servers: ['m'] });
  const r6 = run(vault).findings.find(f => f.rule === 'R6')!;
  assert.deepEqual([r6.worst_case, r6.confidence], [['mystery'], 'uncertain']);
  // The rule that allows it without asking does not touch the confirmation of the other tools.
  const allowed = base({ mcp_servers: ['m'], permissions: { mode: 'ask', allow: ['mcp__mystery'], evidence: [{ file: 's', key: 'permissions.defaultMode', value: 'default' }, { file: 's', key: 'permissions.allow', value: 'mcp__mystery' }] } });
  const cc = run({ ...allowed, mcp_servers: beside.mcp_servers }).agents[0];
  assert.deepEqual([cc.approval.out, cc.known?.approval.out], ['partial', 'yes']);
  assert.equal(before.agents[0].known, undefined, 'nothing unknown, nothing to say');
});

test('a draft entry: what it assigns counts, what it leaves out stays at the worst case (decided 2026-12-12)', () => {
  const s: Snapshot = { ...base({ builtin_tools: [], mcp_servers: ['m'] }), mcp_servers: [{ id: 'm', name: 'notes', client: 'cc', package: '@example/notes-mcp' }] };
  const entry = { id: 'mcp-example-notes', kind: 'mcp-server' as const, title: 'Notes', match: { packages: ['@example/notes-mcp'] }, capabilities: ['U' as const, 'P' as const], reviewed: '2026-12-12', status: 'draft' as const };
  const draft = assess(s, [...catalog, entry], rules);
  assert.ok(!draft.findings.some(f => f.rule === 'R5'), 'a draft is in the catalog: not unclassified');
  const items = draft.agents[0].items;
  assert.deepEqual(items.find(i => !i.worst_case)!.caps, ['U', 'P'], 'what the draft assigns');
  assert.deepEqual(items.find(i => i.worst_case)!.caps, ['E', 'A'], 'what it leaves out, at the worst case');
  // The trifecta needs E, which only the worst case gives: listed, not counted in the level, said why.
  const r1 = draft.findings.find(f => f.rule === 'R1')!;
  assert.deepEqual(r1.worst_case, ['notes']);
  assert.ok(r1.assumptions.some(a => a.includes('solo una bozza')));
  assert.ok(draft.causes.filter(c => c.rule === 'R1').every(c => c.worst_case));
  // Reviewed with the same capabilities: nothing at the worst case, so no trifecta at all.
  const rev = assess(s, [...catalog, { ...entry, status: 'reviewed' as const, reviewer: 'tester', source: { kind: 'documentation' as const, name: 'README', version: '1.0.0' } }], rules);
  assert.ok(rev.agents[0].items.every(i => !i.worst_case));
  assert.ok(!rev.findings.some(f => f.rule === 'R1'));
  // A draft that assigns E: the trifecta rests on the draft, counts in the level, marked not verified.
  const withE = assess(s, [...catalog, { ...entry, capabilities: ['U' as const, 'P' as const, 'E' as const] }], rules);
  const r1e = withE.findings.find(f => f.rule === 'R1')!;
  assert.ok(!r1e.worst_case && r1e.unverified?.includes('mcp-example-notes'));
});

test('R4 regression: least privilege rests on the answers; without them it is not evaluated, never passed', () => {
  const s = base();
  assert.deepEqual(run(s).not_evaluated, []);
  assert.equal(run(s).controls.find(c => c.rule === 'R4' && c.subject === 'cc')!.outcome, 'not-evaluated');
  // Declared not needed: a finding, known from the answers; declared needed: passed by declaration.
  s.clients[0].declared_needs = { 'claude-code-web': 'no', 'claude-code-files': 'yes' };
  const res = run(s);
  const r4 = res.findings.filter(f => f.rule === 'R4');
  assert.equal(r4.length, 1);
  assert.equal(r4[0].basis, 'declared', 'it exists only because of the answer');
  assert.equal(res.controls.find(c => c.rule === 'R4' && c.subject === 'cc')!.outcome, 'failed');
  s.clients[0].declared_needs = { 'claude-code-web': 'yes' };
  assert.equal(run(s).controls.find(c => c.rule === 'R4' && c.subject === 'cc')!.outcome, 'passed');
});

test('two folders synced with the same repository: a grant on one reaches the instructions in the other', () => {
  const s: Snapshot = {
    ...base({ builtin_tools: ['Read'], instructions: ['ins'] }),
    instructions: [{ id: 'ins', client: 'cc', path: '~/notes/CLAUDE.md', store: 'notes' }],
    stores: [{ id: 'notes', kind: 'git-repo', location: '~/notes', remotes: ['github.com/someone/notes'] },
      { id: 'old-copy', kind: 'git-repo', location: '~/old/notes', remotes: ['github.com/someone/notes'] }],
    grants: [{ id: 'g1', client: 'cc', grantee: { kind: 'remote-session', ref: 's1' }, folders: ['~/old/notes'] }],
  };
  const f = run(s).findings.find(x => x.rule === 'R6' && x.agent === 'cc');
  assert.ok(f, 'R6 through the synced copy');
  assert.deepEqual(f.path, ['grant:g1', 'old-copy', 'notes', 'cc']);
});

test('1.5 regression: no approval state without evidence; an agent takes only the state of its own tools', () => {
  const ev = [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'acceptEdits' }];
  assert.equal(run(base({ permissions: { mode: 'accept-edits' } })).agents.find(a => a.id === 'cc')!.approval.status, 'unverified');
  const s = base({ permissions: { mode: 'accept-edits', evidence: ev } });
  s.agents = [{ id: 'ag-reader', client: 'cc', name: 'reader', defined_by: 'file', origin: 'user', tools: ['Read'] }];
  const res = run(s);
  assert.equal(res.agents.find(a => a.id === 'cc')!.approval.status, 'partial');
  assert.equal(res.agents.find(a => a.id === 'ag-reader')!.approval.status, 'yes', 'cannot edit: accept-edits does not concern it');
});
