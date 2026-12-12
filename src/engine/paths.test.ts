/* The graph (2026-12-12): dangerous paths, choke points and the write limits they rest on. Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { applyInterventions, chokes, chokesAll, interventions, pathsOf } from './analysis.ts';
import { assess } from './engine.ts';
import { loadCatalog, loadRules, loadSnapshot, root } from './load.ts';
import type { Snapshot } from './types.ts';

const catalog = loadCatalog(), rules = loadRules();
const opts = { threshold: 'medium' as const, storeData: {} };

/* Claude Code reads the web and works in a notes folder; a sub-agent takes its instructions from that folder. */
const notes = (os: 'macos' | 'windows', sandbox = false): Snapshot => ({
  schema_version: '0.1.0', host: { os }, coverage: {},
  clients: [{ id: 'cc', kind: 'claude-code', working_folders: ['~/notes'], builtin_tools: ['Read', 'Edit', 'Bash', 'WebFetch'],
    permissions: { mode: 'accept-edits' }, sandbox: sandbox ? { present: true, enabled: true, network: { restricted: false } } : { present: false, enabled: null } }],
  agents: [{ id: 'ag', client: 'cc', name: 'Helper', defined_by: 'file', origin: 'user', store: 'notes', tools: ['Read'] }],
  stores: [{ id: 'notes', kind: 'folder', label: 'notes', location: '~/notes' }],
});

test('paths: R1, R2 and R6 with their chain on the graph; a one-node R3 is not a path', () => {
  const s = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), res = assess(s, catalog, rules);
  const ps = pathsOf(res), ids = new Set(res.graph.nodes.map(n => n.id));
  assert.ok(ps.some(p => p.rule === 'R2') && ps.some(p => p.rule === 'R1'));
  for (const p of ps) {
    assert.ok(p.nodes.every(n => ids.has(n)));
    assert.ok(p.nodes.length < 2 || p.edges.length >= 1, `${p.id}: every step is an edge of the graph`);
  }
  for (const f of res.findings.filter(x => x.rule === 'R3' && x.path.length < 2)) assert.ok(!ps.some(p => p.id === f.id));
  // The direct trifecta names where the untrusted content enters and where the data leave.
  const r1 = ps.find(p => p.rule === 'R1')!;
  assert.ok(r1.entry.length > 0 && r1.exit.length > 0);
});

test('write limits: a deny on Edit stops the file tools, never the shell; the sandbox stops the shell where it runs', () => {
  const writes = (s: Snapshot) => assess(s, catalog, rules).graph.edges.some(e => e.type === 'writes' && e.to === 'notes');
  const deny = (s: Snapshot) => { s.clients[0].permissions!.deny = ['Edit(~/notes/**)']; return s; };
  assert.ok(writes(notes('macos')));
  assert.ok(writes(deny(notes('macos'))), 'the shell still writes');
  const fileOnly = deny(notes('macos')); fileOnly.clients[0].builtin_tools = ['Read', 'Edit', 'WebFetch'];
  assert.ok(!writes(fileOnly), 'only the file tools: the deny stops them');
  const boxed = deny(notes('macos', true)); boxed.clients[0].sandbox!.filesystem = { deny_write: ['~/notes'] };
  assert.ok(!writes(boxed), 'deny plus sandbox: nothing writes there');
  const win = deny(notes('windows', true)); win.clients[0].sandbox!.filesystem = { deny_write: ['~/notes'] };
  assert.ok(writes(win), 'on native Windows the sandbox does not run');
  // Another form of the path is not resolved: the place stays writable, never assumed safe.
  const other = notes('macos'); other.clients[0].builtin_tools = ['Read', 'Edit', 'WebFetch']; other.clients[0].permissions!.deny = ['Edit(//Users/x/notes/**)'];
  assert.ok(writes(other));
});

test('choke points: read-only instructions close the path where the sandbox runs, not on native Windows', () => {
  for (const [os, closes] of [['macos', true], ['windows', false]] as const) {
    const s = notes(os, true), res = assess(s, catalog, rules);
    const r6 = pathsOf(res).find(p => p.rule === 'R6');
    assert.ok(r6, `${os}: R6 expected`);
    const ivs = interventions(s, res, catalog), ro = ivs.find(i => i.id === 'readonly:cc|notes');
    assert.ok(ro, 'the change is offered');
    const ck = chokes(s, catalog, rules, res, ivs, opts).find(c => c.id === ro!.id);
    assert.equal(!!ck?.closes.includes(r6!.id), closes, os);
    if (closes) assert.ok(ck!.cuts.some(e => e.from === 'cc' && e.to === 'notes' && e.type === 'writes'));
    // The next scan reads it back: the change is a deny rule (and a sandbox rule where the sandbox runs).
    const after = applyInterventions(s, [ro!.id], catalog).clients[0];
    assert.ok(after.permissions!.deny!.includes('Edit(~/notes/**)'));
  }
});

test('choke points: detaching one copy of a repository cuts what passes between the two copies', () => {
  const s: Snapshot = {
    schema_version: '0.1.0', host: { os: 'macos' }, coverage: {},
    clients: [{ id: 'cc', kind: 'claude-code', working_folders: ['~/notes'], builtin_tools: ['Read'], permissions: { mode: 'accept-edits' }, sandbox: { present: false, enabled: null }, instructions: ['ins'] }],
    instructions: [{ id: 'ins', client: 'cc', path: '~/notes/CLAUDE.md', store: 'notes' }],
    stores: [
      { id: 'notes', kind: 'git-repo', label: 'notes', location: '~/notes', remotes: ['github.com/example/notes'] },
      { id: 'old', kind: 'git-repo', label: 'old notes', location: '~/old-notes', remotes: ['github.com/example/notes'] }],
    grants: [{ id: 'g1', client: 'cc', grantee: { kind: 'routine', ref: 'trig_x' }, folders: ['~/old-notes'] }],
  };
  const res = assess(s, catalog, rules), r6 = pathsOf(res).find(p => p.rule === 'R6' && p.nodes.includes('old'));
  assert.ok(r6, 'the routine writes the old copy, which passes to the instructions');
  const cs = chokes(s, catalog, rules, res, interventions(s, res, catalog), opts);
  const un = cs.find(c => c.id === 'unsync:old');
  assert.ok(un?.closes.includes(r6!.id));
  assert.ok(un!.cuts.every(e => e.type === 'syncs'));
  // The copy the instructions come from is the one in use: only the other one is proposed.
  assert.ok(!interventions(s, res, catalog).some(i => i.id === 'unsync:notes'));
  // Sorted: most counted paths closed first, then effort.
  for (let i = 1; i < cs.length; i++) assert.ok(cs[i - 1].counted >= cs[i].counted);
  // Together: the mitigations (revoke the cloud access, detach the copy) applied at once close at least what each
  // closes alone, and the level is never higher than after the best of them.
  const mit = cs.filter(c => !c.avoid);
  assert.ok(mit.length >= 2, 'two mitigations at least');
  const all = chokesAll(s, catalog, rules, res, cs, opts)!;
  assert.deepEqual(all.ids, mit.map(c => c.id));
  for (const c of mit) for (const p of c.closes) assert.ok(all.closes.includes(p), p);
  assert.ok(all.left.every(p => !all.closes.includes(p)) && all.closes.length + all.left.length === pathsOf(res).length);
  const LV = ['critical', 'high', 'medium', 'low', null];
  assert.ok(mit.every(c => LV.indexOf(all.level) >= LV.indexOf(c.level)));
  // With fewer than two mitigations there is nothing to combine.
  assert.equal(chokesAll(s, catalog, rules, res, mit.slice(0, 1), opts), undefined);
});

test('phase 6: credentials an exposed agent can read and accounts shared by agents are in the graph; findings do not change', () => {
  const base = notes('macos');
  const s: Snapshot = { ...base,
    clients: [{ ...base.clients[0], identity: 'id-gh' }, { id: 'cd', kind: 'claude-desktop', builtin_tools: [], identity: 'id-gh' }, { id: 'cx', kind: 'claude-desktop', builtin_tools: [], identity: 'id-solo' }],
    secrets: [{ id: 'sec-tok', name: 'EXAMPLE_TOKEN', kind: 'env', client: 'cc', file: '~/.example.json' }],
    identities: [{ id: 'id-local', kind: 'local-user' }, { id: 'id-gh', kind: 'github', label: 'example-account' }, { id: 'id-solo', kind: 'github', label: 'other-account' }] } as Snapshot;
  const res = assess(s, catalog, rules), node = (id: string) => res.graph.nodes.find(n => n.id === id);
  // The credential: a node, read by its component; the reachable-secret finding is now a path of the graph.
  assert.equal(node('sec-tok')?.kind, 'secret');
  assert.ok(res.graph.edges.some(e => e.from === 'cc' && e.to === 'sec-tok' && e.type === 'reaches'));
  const r7 = res.findings.find(f => f.rule === 'R7');
  assert.ok(r7 && pathsOf(res).some(p => p.id === r7.id && p.edges.some(e => e.type === 'reaches')));
  // The shared account: a node with one edge per agent acting as it; an account of one agent, or the local user, is not drawn.
  assert.equal(node('id-gh')?.kind, 'identity');
  assert.deepEqual(res.graph.edges.filter(e => e.type === 'acts-as').map(e => e.from).sort(), ['cc', 'cd']);
  assert.ok(!node('id-solo') && !node('id-local'));
  // The new edges are drawn only: the findings that do not rest on a credential or an account are the same without them.
  const plain = assess({ ...s, secrets: [], identities: [] } as Snapshot, catalog, rules);
  const other = (fs: typeof res.findings) => fs.filter(f => ![...f.path, ...f.evidence].some(id => id.startsWith('sec-') || id.startsWith('id-'))).map(f => f.id);
  assert.deepEqual(other(res.findings), other(plain.findings));
});
