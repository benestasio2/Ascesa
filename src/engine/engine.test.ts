/* Engine tests. Golden files: tests/golden/<name>.result.json; regenerate with UPDATE_GOLDEN=1 npm test
   and review the diff before committing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assess } from './engine.ts';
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
  assert.deepEqual(rulesOf(s), []);
});

test('a sandbox present but disabled protects nothing', () => {
  const s = base({ builtin_tools: ['Bash', 'Read', 'Edit'], sandbox: { present: true, enabled: false, network: { restricted: true } } });
  assert.deepEqual(rulesOf(s), ['R1:cc:critical', 'R3:cc:high', 'R10:cc:medium']);
});

test('approval of each action lowers the trifecta, a broad shell allow cancels it', () => {
  assert.deepEqual(rulesOf(base({ permissions: { mode: 'ask' } })), ['R1:cc:high', 'R3:cc:medium']);
  assert.deepEqual(rulesOf(base({ permissions: { mode: 'ask', allow: ['Bash'] } })), ['R1:cc:critical', 'R3:cc:high']);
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

test('an unknown server is reported, not assumed safe', () => {
  const s: Snapshot = { ...base({ builtin_tools: [], mcp_servers: ['m'] }), mcp_servers: [{ id: 'm', name: 'mystery', client: 'cc' }] };
  assert.deepEqual(rulesOf(s), ['R5:cc:review']);
});

test('a non-implemented check is reported as not evaluated', () => {
  assert.deepEqual(run(base()).not_evaluated.map(n => n.rule), ['R4']);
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
