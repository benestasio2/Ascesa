/* Tappa 5: common controls, gap analysis ISO/IEC 42001, impact on the norms. Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { applyAnswers, contextOf } from './answers.ts';
import type { Answers } from './answers.ts';
import { assessControls } from './controls.ts';
import { assess } from './engine.ts';
import { loadCatalog, loadControls, loadRules, loadSnapshot, root } from './load.ts';
import type { Snapshot } from './types.ts';

const catalog = loadCatalog(), rules = loadRules(), set = loadControls();
const mock = () => loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
const run = (s: Snapshot, a?: Answers) => { const snap = applyAnswers(s, a); return assessControls(snap, assess(snap, catalog, rules), set, a, contextOf(a, snap)); };

test('5.1: one set of controls, each mapped once; the whole ISO/IEC 42001 Annex A and clauses 4-10 covered', () => {
  const n42 = set.norms.find(n => n.id === 'iso42001')!;
  assert.ok(n42.refs.filter(r => r.ref.startsWith('A.')).length >= 38, 'complete Annex A');
  for (const r of n42.refs) assert.ok(set.controls.some(c => c.maps.some(m => m.norm === 'iso42001' && m.ref === r.ref)), r.ref);
  for (const c of set.controls) {
    const keys = c.maps.map(m => `${m.norm}|${m.ref}`);
    assert.equal(new Set(keys).size, keys.length, `${c.id} maps a reference twice`);
  }
});

test('5.2 and 5.3: evidence only with a positive proof; declaration only with an answer; deviation from findings', () => {
  const ev = [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'default' }];
  const s: Snapshot = { schema_version: '0.1.0', host: { os: 'macos' }, coverage: {},
    clients: [{ id: 'cc', kind: 'claude-code', working_folders: ['~/work'], builtin_tools: ['Read', 'Grep'], permissions: { mode: 'ask', evidence: ev }, sandbox: { present: false, enabled: null } }] };
  const r = run(s);
  assert.equal(r.controls.find(c => c.id === 'CC-08')!.state, 'evidence', 'approval of each action proved in the configuration');
  assert.equal(r.controls.find(c => c.id === 'CC-13')!.state, 'not-evaluated', 'a policy cannot be seen in the configuration');
  assert.equal(run(s, { version: 2, declared_controls: { 'CC-13': 'yes' } }).controls.find(c => c.id === 'CC-13')!.state, 'declared');
  // The mockup has findings on the leak paths: deviation, never implemented.
  const m = run(mock()).controls.find(c => c.id === 'CC-07')!;
  assert.ok(m.deviation && (m.state === 'partial' || m.state === 'absent'));
});

test('5.4: a declaration contradicted by the scan is shown, and the finding wins', () => {
  const c = run(mock(), { version: 2, declared_controls: { 'CC-07': 'yes' } }).controls.find(x => x.id === 'CC-07')!;
  assert.equal(c.contradiction, true);
  assert.notEqual(c.state, 'declared');
});

test('5.4: gap analysis "targeted" until the extended level is answered; "full" after', () => {
  const org = { use: 'organisation' as const };
  assert.equal(run(mock(), { version: 2, context: org }).norms.find(n => n.id === 'iso42001')!.gap, 'targeted');
  const full: Answers = { version: 2, context: org, meta: { level: 'extended' }, declared_controls: { 'CC-13': 'yes', 'CC-23': 'partial' } };
  assert.equal(run(mock(), full).norms.find(n => n.id === 'iso42001')!.gap, 'full');
});

test('5.6: gates decide applicability; obligations of the AI Act deployer only for high-risk uses', () => {
  const personal = run(mock(), { version: 2, context: { use: 'personal' } }).norms;
  for (const id of ['gdpr', 'aiact', 'dora', 'nis2']) assert.equal(personal.find(n => n.id === id)!.applies, 'no', id);
  // ISO/IEC 42001 is the reference for the management of AI in every profile, and comes first.
  assert.equal(personal[0].id, 'iso42001');
  assert.equal(personal.find(n => n.id === 'iso42001')!.applies, 'voluntary');
  // ISO/IEC 42001 and 27001 in full: every clause 4-10 and every control of Annex A (93 for 27001), with a gap analysis.
  const i27 = personal.find(n => n.id === 'iso27001')!;
  assert.equal(i27.refs.filter(r => r.ref.startsWith('A.')).length, 93);
  assert.ok(i27.refs.every(r => r.inScope) && i27.gap === 'targeted' && personal.find(n => n.id === 'iso42001')!.gap === 'targeted');
  const limited = run(mock(), { version: 2, context: { use: 'organisation', high_risk_area: 'no' } }).norms.find(n => n.id === 'aiact')!;
  assert.equal(limited.applies, 'limited');
  assert.ok(limited.refs.filter(r => r.scope === 'high-risk').every(r => !r.inScope));
  const high = run(mock(), { version: 2, context: { use: 'organisation', high_risk_area: 'yes' } }).norms.find(n => n.id === 'aiact')!;
  assert.ok(high.refs.every(r => r.inScope));
  assert.equal(run(mock(), { version: 2, context: { use: 'organisation', sector: 'finance' } }).norms.find(n => n.id === 'dora')!.applies, 'yes');
  assert.equal(run(mock(), { version: 2, context: { use: 'organisation', sector: 'essential', size: 'small' } }).norms.find(n => n.id === 'nis2')!.applies, 'no');
});

test('5.7: a mapping without a filled review sheet is "not validated"; a filled one says who and whether the reviewer wrote the tool', () => {
  assert.ok(run(mock()).norms.every(n => n.review.status === 'not-validated'));
  const filled = { ...set, reviews: set.reviews.map(r => (r.norm === 'iso27001' ? { ...r, reviewer: 'Revisore (esempio)', qualification: 'Lead Auditor', kind: 'auditor' as const,
    author_of_tool: true, date: '2026-11-17', outcome: 'approved' as const } : r)) };
  const s = mock(), res = assess(s, catalog, rules);
  const n = assessControls(s, res, filled, undefined, {}).norms.find(x => x.id === 'iso27001')!;
  assert.equal(n.review.status, 'auditor');
  assert.equal(n.review.authorOfTool, true);
  assert.equal(n.review.second, false);
});
