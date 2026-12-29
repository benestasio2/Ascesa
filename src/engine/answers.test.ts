/* Questionnaire answers applied to a fictitious snapshot. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAnswers, contextOf } from './answers.ts';
import type { Answers } from './answers.ts';
import { assessControls } from './controls.ts';
import { assess } from './engine.ts';
import { loadCatalog, loadControls, loadRules } from './load.ts';
import type { Snapshot } from './types.ts';

const snap: Snapshot = {
  schema_version: '0.1.0', host: { os: 'windows' }, coverage: {},
  clients: [
    { id: 'cc', kind: 'claude-code', builtin_tools: ['Read'], permissions: { mode: 'ask' }, instructions: ['ins'] },
    { id: 'claude-account', kind: 'claude-account' },
  ],
  instructions: [{ id: 'ins', client: 'cc', path: '~/work/CLAUDE.md', mentions: ['~/vault'] }],
  agents: [{ id: 'ag-nightly', client: 'claude-account', name: 'Nightly', defined_by: 'instruction', origin: 'user', store: 'vault', runs_on: ['cloud-routine'] }],
  stores: [{ id: 'vault', kind: 'git-repo', location: '~/vault', remotes: ['github.com/someone/vault'] }],
};
const run = (a?: Answers) => assess(applyAnswers(snap, a), loadCatalog(), loadRules());

test('without answers, a cloud agent is not visible enough to contaminate anything', () => {
  assert.deepEqual(run().findings.map(f => f.rule), []);
});

test('a cloud routine declared to read outside content and write the vault contaminates the local instructions', () => {
  const f = run({ version: 1, agents: { Nightly: { untrusted_input: 'yes', writes: ['~/vault'] } } }).findings.find(x => x.rule === 'R6' && x.agent === 'cc');
  assert.ok(f);
  assert.deepEqual(f.path, ['ag-nightly', 'vault', 'cc']);
});

test('declared other writers of a repository are a source, not a client grant', () => {
  const res = run({ version: 1, stores: { '~/vault': { other_writers: ['cloud'] } } });
  // The vault holds the instructions of both: whoever else writes it reaches both.
  assert.deepEqual(res.findings.map(f => `${f.rule}:${f.agent}`).sort(), ['R6:ag-nightly', 'R6:cc']);
});

test('context answers decide which laws apply', () => {
  const res = run();
  const personal = assessControls(snap, res, loadControls(), loadRules(), undefined, contextOf({ version: 1, context: { use: 'personal' } }));
  assert.equal(personal.norms.find(f => f.id === 'gdpr')!.applies, 'no');
  const work = assessControls(snap, res, loadControls(), loadRules(), undefined, contextOf({ version: 1, context: { use: 'organisation', personal_data: 'yes', card_data: 'no' } }));
  assert.deepEqual(work.norms.filter(f => f.id === 'gdpr' || f.id === 'pci').map(f => f.applies), ['yes', 'no']);
});

test('answers never change the original snapshot', () => {
  const before = JSON.stringify(snap);
  applyAnswers(snap, { version: 1, agents: { Nightly: { untrusted_input: 'yes' } }, stores: { '~/vault': { other_writers: ['people'] } } });
  assert.equal(JSON.stringify(snap), before);
});

test('known sources, possibly incomplete, and the basis of each finding', () => {
  const res = run({ version: 1, agents: { Nightly: { sources: ['web', 'unknown'], writes: ['~/vault'] } } });
  const nightly = res.agents.find(a => a.id === 'ag-nightly')!;
  assert.deepEqual(nightly.items.map(i => i.name), ['dichiarato: legge pagine web (forse altro)']);
  const f = res.findings.find(x => x.rule === 'R6' && x.agent === 'cc')!;
  assert.equal(f.basis, 'declared');
  assert.ok(run().findings.every(x => x.basis === 'detected'));
});

test('"may read others I do not know" alone is not a declared outside input', () => {
  const res = run({ version: 1, agents: { Nightly: { sources: ['unknown'] } } });
  assert.deepEqual(res.findings.map(f => f.rule), []);
});
