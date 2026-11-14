/* Phase 2: knowledge against evidence, effect of the answers, plan by effect, comparison between scans. Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { acceptedNow, analyse, applyInterventions, calibration, diff, interventions, knowledge, plan, prevOf } from './analysis.ts';
import { applyAnswers, contextOf } from './answers.ts';
import type { Answers } from './answers.ts';
import { compliance } from './compliance.ts';
import { assess } from './engine.ts';
import { loadCatalog, loadCompliance, loadRules, loadSnapshot, root } from './load.ts';

const snap = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
const catalog = loadCatalog(), rules = loadRules();
const res = assess(snap, catalog, rules);
const qs = calibration(snap, res, catalog);

test('calibration options never give the answer away: every component and space is offered', () => {
  const q = qs.find(x => x.id === 'egress')!;
  assert.equal(q.options.length, res.agents.length);
  assert.ok(Object.values(q.facts).includes(false) && Object.values(q.facts).includes(true));
  assert.ok(qs.find(x => x.id === 'grants')!.options.length >= (snap.stores ?? []).length);
});

test('knowledge: right +, "I do not know" 0, a confident wrong answer counts against', () => {
  const right = knowledge(qs, { version: 1, calibration: { egress: ['claude-code', 'claude-desktop', 'cursor'] } });
  const unknown = knowledge(qs, { version: 1, calibration: { egress: ['unknown'] } });
  const wrong = knowledge(qs, { version: 1, calibration: { egress: ['vscode'] } });
  assert.ok(right.score! > unknown.score!);
  assert.equal(unknown.score, 0);
  assert.equal(wrong.score, 0, 'never below zero');
  assert.ok(wrong.counts.contradicted >= 4, 'three exposures denied and one safe state claimed');
  assert.equal(knowledge(qs, undefined).score, null, 'no answers, no indicator');
});

test('knowledge: what the scan cannot see is "declared, not verifiable" and stays out of the measure', () => {
  const k = knowledge(qs, { version: 1, calibration: { connectors: ['Slack'] } });
  assert.equal(k.items.find(i => i.q === 'connectors' && i.value === 'Slack')!.quadrant, 'unverifiable');
  assert.equal(k.items.find(i => i.q === 'connectors' && i.value === 'Gmail')!.quadrant, 'contradicted');
});

test('a space declared "only I write here" does not lower a finding when an exposed writer was found', () => {
  const a: Answers = { version: 1, stores: { '~/code/shop': { other_writers: ['none'] } } };
  const r = assess(applyAnswers(snap, a), catalog, rules);
  const r6 = r.findings.find(f => f.rule === 'R6')!;
  assert.equal(r6.declared?.effect, 'contradicted');
  assert.equal(r6.severity, res.findings.find(f => f.rule === 'R6')!.severity);
  assert.equal(r6.confidence, res.findings.find(f => f.rule === 'R6')!.confidence, 'a declaration never raises confidence');
});

test('a connector no longer linked leaves the findings; personal use exempts from the GDPR', () => {
  const name = snap.clients.flatMap(c => c.account_connectors ?? [])[0]?.name;
  assert.ok(name);
  const r = assess(applyAnswers(snap, { version: 1, connectors: { [name]: 'no' } }), catalog, rules);
  assert.ok(!r.findings.some(f => f.evidence.some(e => e.endsWith(':' + name.toLowerCase()))));
  assert.ok(r.findings.length < res.findings.length);
  const c = compliance(res, loadCompliance(), contextOf({ version: 1, context: { use: 'personal' } }));
  assert.equal(c.frameworks.find(f => f.id === 'gdpr')!.applies, 'no');
});

test('GDPR per space: with personal data of others declared in one space, only findings touching it count', () => {
  const a: Answers = { version: 1, context: { use: 'organisation' }, stores: { '~/Shared/crm': { data: ['third'] } } };
  const r = assess(applyAnswers(snap, a), catalog, rules);
  const g = compliance(r, loadCompliance(), contextOf(a, snap)).frameworks.find(f => f.id === 'gdpr')!;
  assert.equal(g.applies, 'yes');
  assert.match(g.reason, /crm/i);
});

test('what-if works on a copy and the plan removes exposure step by step', () => {
  const ivs = interventions(snap, res, catalog);
  assert.ok(ivs.length > 0);
  const before = JSON.stringify(snap);
  const after = assess(applyInterventions(snap, ivs.map(i => i.id), catalog), catalog, rules);
  assert.equal(JSON.stringify(snap), before, 'the snapshot is not changed');
  assert.ok(after.findings.length < res.findings.length);
  const p = plan(snap, catalog, rules, res, ivs);
  assert.ok(p.length > 0 && p[0].closes.length > 0);
  assert.deepEqual(plan(snap, catalog, rules, res, ivs), p, 'deterministic');
});

test('comparison: new, resolved and the outcome of each remedy', () => {
  const prev = prevOf(res);
  const fixed = assess(applyInterventions(snap, [interventions(snap, res, catalog).find(i => i.id.startsWith('sandbox:claude-code'))!.id], catalog), catalog, rules);
  const d = diff(prev, fixed);
  assert.ok(d.outcomes.some(o => o.cause.rule === 'R10' && o.outcome === 'closed'));
  assert.ok(d.outcomes.some(o => o.outcome === 'not-applied'));
  assert.ok(Object.values(diff(prevOf(fixed), res).byCause).includes('new'));
});

test('an accepted risk leaves the level until it expires, at the date of the scan', () => {
  const r10 = res.causes.find(c => c.rule === 'R10')!;
  const acc = { version: 1 as const, accepted: [{ cause: `R10|${r10.key}`, reason: 'esempio', author: 'test', until: '2026-12-31' }] };
  assert.equal(acceptedNow(acc, res, '2026-11-11T09:00:00Z')[r10.id].expired, false);
  assert.equal(acceptedNow(acc, res, '2027-01-02T09:00:00Z')[r10.id].expired, true);
  const an = analyse(snap, catalog, rules, res, undefined, { accepted: acc });
  assert.ok(!an.level.open.some(c => c.id === r10.id));
});
