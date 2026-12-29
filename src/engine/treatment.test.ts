/* Remediation plan: a basic decision on each action (remediated, accepted, not applicable) and the hypothetical
   situation it leads to. Accepted risks are never hidden. Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyse, stepKey } from './analysis.ts';
import type { Answers } from './answers.ts';
import { assess } from './engine.ts';
import { loadCatalog, loadRules, loadSnapshot, root } from './load.ts';
import type { Snapshot } from './types.ts';
import { buildReport } from '../report/build.ts';
import { redaction } from '../report/redact.ts';

const snap = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
const catalog = loadCatalog(), rules = loadRules();
const res = assess(snap, catalog, rules);
const an0 = analyse(snap, catalog, rules, res, undefined, {});
const steps = an0.plan.steps, rows = an0.remediation;
const withDecisions = (t: Answers['treatment']) => analyse(snap, catalog, rules, res, { version: 2, treatment: t }, {}).treatment;

test('treatment: no decision leaves the situation as it is, every action to decide', () => {
  assert.ok(steps.length > 1, 'the mockup has a plan');
  assert.equal(an0.treatment.undecided, rows.length);
  assert.equal(rows.filter(r => r.kind === 'change').length, steps.length);
  // Every open cause is in the plan: closed by a change or with a row of its own; rows go from the most severe.
  assert.deepEqual(new Set(rows.flatMap(r => r.closes)), new Set(res.causes.map(c => c.id)));
  const SEV = ['critical', 'high', 'medium', 'low', 'review'];
  for (let i = 1; i < rows.length; i++) assert.ok(SEV.indexOf(rows[i - 1].severity) <= SEV.indexOf(rows[i].severity), 'ordered by severity');
  assert.equal(an0.treatment.accepted.length, 0);
  assert.equal(an0.treatment.after.level, an0.risk.level);
  assert.equal(an0.treatment.after.count, an0.risks.length);
  assert.ok(steps.every(s => s.loss.length > 0), 'every action says what the person gives up');
});

test('treatment: remediated actions lower the risk; accepted risks leave the count but stay listed', () => {
  const rem = withDecisions(Object.fromEntries(rows.map(r => [r.key, 'remediated'])));
  assert.equal(rem.undecided, 0);
  // Every row covers its causes: remediating all of them leaves no risk, even when a change leaves a cause with another key.
  assert.equal(rem.after.count, 0);
  assert.equal(rem.after.level, null);
  const acc = withDecisions(Object.fromEntries(rows.map((r, i) => [r.key, i % 2 ? 'not-applicable' : 'accepted'])));
  assert.ok(acc.accepted.length > 0, 'accepting the whole plan accepts some risks');
  assert.equal(acc.after.count + acc.accepted.length, an0.risks.length, 'nothing is remediated: the accepted risks only move aside');
  for (const r of acc.accepted) assert.ok(an0.risks.some(x => x.id === r.id && x.level === r.level), 'an accepted risk keeps its level');
  // A decision on an action no longer in the plan is dropped.
  assert.deepEqual(withDecisions({ 'sandbox:non-esiste': 'accepted' }).decisions, {});
});

test('treatment in the report: its own tab, one decision per action, the note on a remediation not found, the situation', () => {
  const answers = JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8')) as Answers;
  const k = buildReport(snap, answers).an.remediation[0].key;
  const { html, doc } = buildReport(snap, { ...answers, treatment: { [k]: 'remediated' } });
  const tab = html.slice(html.indexOf('id="tab-piano"'), html.indexOf('id="tab-stato"'));
  assert.ok(tab.includes('Piano di rimedio') && tab.includes('Cosa perdi') && tab.includes('Situazione dopo le tue decisioni'));
  for (const v of ['remediated', 'accepted', 'not-applicable']) assert.ok(tab.includes(`value="${v}"`), v);
  assert.ok(tab.includes('Dichiarato rimediato nello scan precedente ma ancora presente'));
  assert.ok(tab.includes('data-treat-save'));
  assert.equal(doc.analysis.treatment.decisions[k], 'remediated');
  // Without a saved decision there is no note.
  const h0 = buildReport(snap, answers).html;
  assert.ok(!h0.slice(h0.indexOf('id="tab-piano"'), h0.indexOf('id="tab-stato"')).includes('Dichiarato rimediato nello scan precedente'));
});

test('treatment: folders in the keys of a redacted page are placeholders', () => {
  const t = { 'revoke:claude-code|C:/Users/mario.rossi/Clienti': 'accepted' as const, 'sandbox:cursor': 'remediated' as const };
  const r = redaction(loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), 'sale').answers({ version: 2, treatment: t })!;
  const keys = Object.keys(r.treatment!).join(' ');
  assert.ok(!keys.includes('mario') && !keys.includes('Clienti') && keys.includes('sandbox:cursor'));
});

test('treatment: unlinking a copy and read-only for an agent keep their decision in a redacted page', () => {
  const s = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), st = s.stores![0];
  const R = redaction(s, 'sale'), red = R.snapshot.stores![0].id;
  const r = R.answers({ version: 2, treatment: { [`unsync:${st.id}`]: 'accepted', [`readonly:claude-code|${st.id}+sandbox:cursor`]: 'remediated' } })!;
  assert.deepEqual(Object.keys(r.treatment!).sort(), [`readonly:claude-code|${red}+sandbox:cursor`, `unsync:${red}`]);
});

test('plan: mitigate before avoiding; credentials are protected, the shell is never taken away', () => {
  const s = loadSnapshot(join(root, 'conformance', 'cases', 'r21-positivo', 'snapshot.json'));
  const r = assess(s, catalog, rules), a = analyse(s, catalog, rules, r, undefined, {});
  const ids = a.plan.steps.flatMap(x => x.ids);
  assert.ok(ids.includes('cred:cred-aws'), 'the credential gets a mitigation');
  assert.ok(!a.interventions.some(i => /shell/i.test(i.label)), 'removing the shell is never proposed');
  // A step that removes a tool comes after every mitigation and is marked as avoiding the risk.
  const first = a.plan.steps.findIndex(x => x.avoid);
  assert.ok(first < 0 || a.plan.steps.slice(first).every(x => x.avoid));
  for (const x of a.plan.steps) assert.equal(x.avoid, x.ids.some(id => a.interventions.find(i => i.id === id)?.avoid === true));
});

/* What a row that points to a cause may promise: only what the simulation of its remedies shows (0.7). */
test('plan: a row that points to a cause says what its remedies do, and marking it done leaves what they leave', () => {
  const box = (os: string, mode: string, more: object = {}): Snapshot => ({ ...snap, host: { os }, mcp_servers: [], agents: [], skills: [], instructions: [], stores: [], grants: [], secrets: [], credential_stores: [],
    clients: [{ id: 'claude-code', kind: 'claude-code', label: 'Claude Code', permissions: { mode, mode_source: 'file', allow: [], deny: [], ask: [], evidence: [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: mode }] }, builtin_tools: ['Bash', 'Edit', 'PowerShell', 'Read', 'WebFetch', 'WebSearch', 'Write'], ...more }] }) as never;
  const go = (s: Snapshot, t?: Answers['treatment']) => { const r = assess(s, catalog, rules); return analyse(s, catalog, rules, r, t ? { version: 2, treatment: t } : undefined, {}); };
  // Windows: no sandbox runs there, so no change closes the leak; the remedies of the cause do, all together.
  const win = go(box('windows', 'ask')), leak = win.remediation[0];
  assert.deepEqual([leak.kind, leak.remedy], ['cause', 'closes']);
  assert.ok(!win.remediation.some(r => r.ids.some(id => id.startsWith('sandbox:'))));
  // Confirmation is already asked: the remedy is in place, and saying it is done changes nothing.
  const act = win.remediation.find(r => r.remedy === 'applied')!;
  assert.equal(act.kind, 'cause');
  assert.equal(go(box('windows', 'ask'), { [act.key]: 'remediated' }).treatment.after.count, win.risks.length);
  const both = go(box('windows', 'ask'), { [leak.key]: 'remediated' }).treatment.after;
  assert.ok(both.count < win.risks.length);
  assert.equal(go(box('windows', 'ask'), { [act.key]: 'accepted' }).treatment.accepted.length, 1, 'what is left can be accepted');
  // macOS: the sandbox runs, the change is simulated and comes first.
  assert.equal(go(box('macos', 'ask')).remediation[0].kind, 'change');
});
