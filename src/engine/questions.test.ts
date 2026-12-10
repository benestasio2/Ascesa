/* Tappa 3, point 3.9: the questionnaire driven by the scan. Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { analyse, calibration, knowledge, prevOf } from './analysis.ts';
import { applyAnswers } from './answers.ts';
import type { Answers } from './answers.ts';
import { assess } from './engine.ts';
import { loadCatalog, loadControls, loadQuestions, loadRules, loadSnapshot, root } from './load.ts';
import { inventoryOf, normsOff, questionnaire, staleAnswers } from './questions.ts';
import type { Snapshot } from './types.ts';

const catalog = loadCatalog(), rules = loadRules(), table = loadQuestions(), controls = loadControls();
const mock = () => loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
const qnOf = (s: Snapshot, a?: Answers, prevInv?: string[]) => {
  const snap = applyAnswers(s, a), res = assess(snap, catalog, rules);
  return analyse(snap, catalog, rules, res, a, { questions: table, controls, ...(prevInv ? { prev: { causes: [], inventory: prevInv } } : {}) }).questionnaire!;
};
// A clean environment: one platform reading only local files, nothing else.
const clean = (): Snapshot => ({ schema_version: '0.1.0', host: { os: 'macos' }, coverage: {},
  clients: [{ id: 'cc', kind: 'claude-code', working_folders: ['~/work'], builtin_tools: ['Read', 'Grep'], permissions: { mode: 'unknown' }, sandbox: { present: false, enabled: null } }] });

test('3.9: a snapshot with no findings gets only gates and the knowledge block', () => {
  const s = clean();
  assert.equal(assess(s, catalog, rules).findings.length, 0);
  const qn = qnOf(s);
  assert.ok(qn.counts.knowledge >= 4, 'the knowledge block comes from the inventory, not from findings');
  assert.ok(qn.counts.gate > 0);
  assert.equal(qn.questions.filter(q => q.level === 'targeted' && q.trigger.kind === 'finding').length, 0, 'no finding, no finding question');
});

test('3.9: every generated question has a trigger present in the snapshot', () => {
  const s = mock(), qn = qnOf(s);
  const inv = inventoryOf(s), res = assess(s, catalog, rules);
  const known = new Set([...Object.keys(inv), ...res.agents.map(a => a.id), ...(s.stores ?? []).flatMap(x => [x.id, x.location]), ...res.possible_agents.map(p => p.id),
    ...(s.grants ?? []).flatMap(g => g.folders), ...s.clients.flatMap(c => (c.account_connectors ?? []).map(k => k.name.replace(/^claude\.ai /, ''))),
    ...s.clients.flatMap(c => (c.account_connectors ?? []).map(k => `conn:${k.name}`)), ...catalog.map(e => e.id)]);
  for (const q of qn.questions.filter(x => x.level !== 'gate' && x.trigger.kind !== 'gate')) {
    assert.ok(q.why.length > 0, `${q.id} says why`);
    for (const r of q.trigger.ref) assert.ok(known.has(r), `${q.id}: trigger ${r} not in the snapshot`);
  }
});

test('3.9: a norm switched off by a gate generates no questions', () => {
  const s = mock();
  const org = qnOf(s, { version: 2, context: { use: 'organisation' } });
  assert.ok(org.questions.some(q => q.id === 'control:CC-13'), 'organisation: the 42001 question is there');
  const personal = qnOf(s, { version: 2, context: { use: 'personal' } });
  assert.ok(!personal.norms_off.includes('iso42001') && personal.norms_off.includes('nis2') && personal.norms_off.includes('dora'));
  assert.ok(personal.questions.some(q => q.id === 'control:CC-13'), 'personal profile: ISO/IEC 42001 is the reference, its questions stay');
  assert.ok(!personal.questions.some(q => q.template === 'sector'), 'organisation gates are not asked');
  assert.deepEqual(normsOff({ use: 'organisation', sector: 'other' }).filter(n => n === 'dora' || n === 'nis2'), ['dora', 'nis2']);
});

test('3.9: the cap is respected and the questions left out are in the extended level', () => {
  const s = mock();
  // Many spaces: more targeted questions than the cap.
  s.stores = [...(s.stores ?? []), ...Array.from({ length: 20 }, (_, i) => ({ id: `st-x${i}`, kind: 'folder', label: `Cartella ${i}`, location: `~/x${i}` }))];
  const qn = qnOf(s);
  assert.equal(qn.counts.targeted, table.targeted_cap);
  const over = qn.questions.filter(q => q.area === 'Domande oltre il tetto del livello Mirato');
  assert.ok(over.length > 0 && over.every(q => q.level === 'extended'));
  // By risk: no extended question outranks a targeted one.
  const minT = Math.min(...qn.questions.filter(q => q.level === 'targeted').map(q => q.priority));
  assert.ok(over.every(q => q.priority <= minT));
  assert.deepEqual(Object.keys(qn.size.targeted), ['questions']);
});

test('3.9: an item without an answer does not enter the index', () => {
  const s = mock(), res = assess(s, catalog, rules), qs = calibration(s, res, catalog);
  const one = knowledge(qs, { version: 2, calibration: { egress: { 'claude-code': 'yes' } } });
  const answered = one.items.filter(i => i.quadrant !== 'unanswered');
  assert.equal(answered.length, 1);
  assert.equal(one.score, 100, 'one answered exposure, known');
  assert.equal(knowledge(qs, { version: 2 }).score, null);
});

test('3.9: same environment, an answer from "yes" to "I do not know" is "forgotten"', () => {
  const s = mock(), res = assess(s, catalog, rules), qs = calibration(s, res, catalog);
  const first = knowledge(qs, { version: 2, calibration: { egress: { 'claude-code': 'yes' } } });
  const prev = prevOf(res, '2026-11-01', { knowledge: first, inventory: inventoryOf(s) });
  const now = knowledge(qs, { version: 2, calibration: { egress: { 'claude-code': 'unknown' } } }, prev, inventoryOf(s));
  const item = now.items.find(i => i.q === 'egress' && i.value === 'claude-code')!;
  assert.equal(item.state, 'forgotten');
  assert.equal(item.change, 'knowledge');
});

test('3.9: a new element without an answer is "new and not known"', () => {
  const s = mock(), inv = inventoryOf(s), prevInv = Object.keys(inv).filter(id => id !== 'cursor');
  const res = assess(s, catalog, rules), qs = calibration(s, res, catalog);
  const k = knowledge(qs, { version: 2 }, { inventory: prevInv }, inv);
  assert.deepEqual(k.novelty.map(n => [n.id, n.state]), [['cursor', 'new-unknown']]);
  // The novelty question comes first in the knowledge block.
  const qn = qnOf(s, undefined, prevInv);
  assert.equal(qn.questions.find(q => q.level === 'knowledge')!.id, 'knowledge:novelty');
});

test('3.9: same snapshot, same questions in the same order', () => {
  const a = qnOf(mock()), b = qnOf(mock());
  assert.deepEqual(a.questions.map(q => q.id), b.questions.map(q => q.id));
  assert.deepEqual(a, b);
});

test('3.8: answers older than the threshold are not reused', () => {
  assert.equal(staleAnswers({ version: 2, meta: { date: '2026-01-01' } }, '2026-11-11T09:00:00Z', table.stale_days), true);
  assert.equal(staleAnswers({ version: 2, meta: { date: '2026-10-01' } }, '2026-11-11T09:00:00Z', table.stale_days), false);
  assert.equal(staleAnswers({ version: 2 }, '2026-11-11T09:00:00Z', table.stale_days), false, 'no date: not judged stale');
  void questionnaire;
});
