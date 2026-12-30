/* Phase 2: knowledge against evidence, effect of the answers, plan by effect, comparison between scans. Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { analyse, applyInterventions, calibration, diff, fingerprints, interventions, knowledge, plan, prevOf, printsOf, remedyChecks } from './analysis.ts';
import { applyAnswers, contextOf } from './answers.ts';
import type { Answers } from './answers.ts';
import { assessControls } from './controls.ts';
import { assess } from './engine.ts';
import { loadCatalog, loadControls, loadRules, loadSnapshot, root } from './load.ts';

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
  assert.ok(wrong.counts.contradicted >= 3, 'three exposures denied');
  // VS Code has a tool the catalog does not classify: its "no egress" is not a fact, so claiming egress is not wrong.
  assert.equal(wrong.items.find(i => i.q === 'egress' && i.value === 'vscode')!.quadrant, 'unverifiable');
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

test('a connector declared not linked stays while a trace says it was (pilot 04-06); personal use exempts from the GDPR', () => {
  const k = snap.clients.flatMap(c => c.account_connectors ?? [])[0];
  assert.ok(k);
  // A "no" does not disprove a trace: same findings; a "yes" makes the trace declared, in any spelling.
  const no = assess(applyAnswers(snap, { version: 1, connectors: { [k.name]: 'no' } }), catalog, rules);
  assert.equal(no.findings.length, res.findings.length);
  const spelled = k.name.replace(/[-_ ]/g, m => (m === '-' ? ' ' : '-')).toUpperCase();
  const yes = applyAnswers(snap, { version: 1, connectors: { [spelled]: 'yes' } });
  if (k.evidence === 'trace') assert.equal(yes.clients.flatMap(c => c.account_connectors ?? []).find(x => x.name === k.name)?.evidence, 'declared');
  const c = assessControls(snap, res, loadControls(), rules, undefined, contextOf({ version: 1, context: { use: 'personal' } }));
  assert.equal(c.norms.find(f => f.id === 'gdpr')!.applies, 'no');
});

test('GDPR per space: with personal data of others declared in one space, only findings touching it count', () => {
  const a: Answers = { version: 1, context: { use: 'organisation' }, stores: { '~/Shared/crm': { data: ['third'] } } };
  const r = assess(applyAnswers(snap, a), catalog, rules);
  const g = assessControls(snap, r, loadControls(), rules, a, contextOf(a, snap)).norms.find(f => f.id === 'gdpr')!;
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
  assert.ok(p.steps.length > 0 && p.steps.some(s => s.closes.length > 0));
  assert.deepEqual(plan(snap, catalog, rules, res, ivs), p, 'deterministic');
});

test('1.1 regression: the cause that sets the level gets an action, alone or combined, or the plan says it has none', () => {
  const p = plan(snap, catalog, rules, res, interventions(snap, res, catalog));
  assert.ok(p.levelCause);
  if (p.levelCovered) assert.ok(p.steps.some(s => s.closes.includes(p.levelCause!)));
  else assert.ok(!p.steps.some(s => s.closes.includes(p.levelCause!)));
});

test('the cause of the level is one of the risk that sets it, also when another cause is as serious', async () => {
  const { CASES } = await import('../conformance/cases.ts');
  // A malicious package beside a platform with a direct trifecta: the package is the highest risk.
  const s = CASES.find(c => c.id === 'r28-limite-server-cartella-utente')!.snapshot, r = assess(s, catalog, rules), an = analyse(s, catalog, rules, r, undefined, {});
  assert.ok(an.risk.cause!.causes.includes(an.plan.levelCause!), `${an.risk.cause!.id}: ${an.plan.levelCause}`);
});

test('a level cause that no combination closes does not stop the search on the other risks of that level', async () => {
  const { references, scanFiles } = await import('../conformance/levels.ts');
  // Claude Code as installed on Windows, where it has no sandbox, beside a Cursor that reads the web and writes on GitHub.
  const base = scanFiles(references().find(r => r.id === 'cc-new')!.files, 'windows');
  const on = (name: string, pkg: string) => ({ id: `cursor-${name}`, client: 'cursor', name, transport: 'stdio', command: 'npx', package: pkg, version: '1.0.0', pinned: true });
  const s = { ...base, clients: [...base.clients, { id: 'cursor', kind: 'cursor', label: 'Cursor', builtin_tools: [], permissions: { mode: 'unknown' } }],
    mcp_servers: [on('github', '@modelcontextprotocol/server-github'), on('browser', '@playwright/mcp')] } as unknown as typeof base;
  const r = assess(s, catalog, rules), an = analyse(s, catalog, rules, r, undefined, {});
  const where = (id: string) => r.causes.find(c => c.id === id)!.entities;
  assert.equal(an.plan.levelCovered, false);
  assert.deepEqual(where(an.plan.levelCause!), ['claude-code']);
  const st = an.plan.steps.find(x => x.combined)!;
  assert.deepEqual(st.ids, ['item:cursor|mcp-github', 'item:cursor|mcp-playwright']);
  const high = an.risks.filter(x => x.agent === 'cursor' && x.level === an.risk.level);
  assert.ok(high.length > 0 && high.every(x => x.causes.some(c => st.closes.includes(c))));
});

test('1.1 regression: when only several changes together close the level cause, the plan finds the combination', () => {
  // In the mockup the code assistant sends data out through the shell, the web tools and a connector: no single
  // change closes its trifecta. With no single steps allowed, only a combination can cover it.
  const p = plan(snap, catalog, rules, res, interventions(snap, res, catalog), new Set(), 0);
  assert.equal(p.levelCovered, true);
  assert.equal(p.steps.length, 1);
  assert.ok(p.steps[0].combined && p.steps[0].ids.length >= 2 && p.steps[0].closes.includes(p.levelCause!));
});

test('1.3 regression: every remedy that can be simulated closes or narrows its cause; none is left without effect', () => {
  const st = remedyChecks(snap, catalog, rules, res);
  assert.equal(Object.keys(st).length, res.causes.length);
  for (const c of res.causes) assert.notEqual(st[c.id], 'none', `${c.id}: the remedy must be completed`);
  assert.equal(st[res.causes.find(c => c.rule === 'R10')!.id], 'closes');
  assert.equal(st[res.causes.find(c => c.rule === 'R5')!.id], 'manual');
});

test('1.2 regression: every closed cause is attributed either to the step alone or to the steps before it', () => {
  for (const st of plan(snap, catalog, rules, res, interventions(snap, res, catalog)).steps) {
    assert.deepEqual([...st.closesAlone, ...st.closesWith].sort(), [...st.closes].sort());
  }
});

test('1.4 regression: a tentative change never comes before a confirmed one closing causes of the same severity', () => {
  const steps = plan(snap, catalog, rules, res, interventions(snap, res, catalog)).steps;
  const worst = (ids: string[]) => Math.min(99, ...ids.map(id => ['critical', 'high', 'medium', 'low', 'review'].indexOf(res.causes.find(c => c.id === id)!.severity)));
  steps.forEach((st, i) => { if (st.tentative) steps.slice(i + 1).filter(x => !x.tentative && x.closesAlone.length).forEach(x => assert.notEqual(worst(x.closesAlone), worst(st.closes))); });
});

test('approval of each action: a plan step only where a file sets it, measured by the engine, and it does not remove a tool', () => {
  const base = { schema_version: '0.1', collected_at: '2026-12-01T00:00:00Z', host: { os: 'windows' }, coverage: { searched: [], found: [], failed: [], not_covered: [] } };
  const mk = (kind: string, mode: string, evidence: { file: string; key: string; value: string }[]) => ({ ...base,
    clients: [{ id: kind, kind, label: kind, builtin_tools: ['Read'], account_connectors: [{ name: 'claude.ai Gmail', evidence: 'trace' }], permissions: { mode, evidence } }] }) as never;
  const cc = mk('claude-code', 'auto', [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'auto' }]);
  const r1 = assess(cc, catalog, rules);
  const iv = interventions(cc, r1, catalog).find(i => i.id === 'approval:claude-code')!;
  assert.ok(iv && !iv.avoid && iv.label.includes('permissions.defaultMode = default'));
  const after = assess(applyInterventions(cc, [iv.id], catalog), catalog, rules);
  assert.equal(after.agents.find(a => a.id === 'claude-code')!.approval.status, 'yes');
  const sev = (r: typeof r1) => r.findings.find(f => f.rule === 'R1')?.severity;
  assert.equal(sev(r1), 'critical');
  assert.equal(sev(after), 'high', 'the engine measures the effect: R1 reduced by the approval of each action');
  const st = plan(cc, catalog, rules, r1, interventions(cc, r1, catalog)).steps;
  assert.ok(st[0].ids.includes('approval:claude-code') && !st[0].avoid, 'a mitigation comes before removing the connector');
  // Codex CLI: not proposed until the collector follows the current approval_policy values.
  const cx = mk('codex-cli', 'bypass', [{ file: '~/.codex/config.toml', key: 'approval_policy', value: 'never' }]);
  assert.ok(!interventions(cx, assess(cx, catalog, rules), catalog).some(i => i.id.startsWith('approval:')));
  // Already asking: no step. A client whose approval no file sets (Claude Desktop): no step either.
  const ok = mk('claude-code', 'ask', [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'default' }]);
  assert.ok(!interventions(ok, assess(ok, catalog, rules), catalog).some(i => i.id.startsWith('approval:')));
  const cd = mk('claude-desktop', 'unknown', []);
  assert.ok(!interventions(cd, assess(cd, catalog, rules), catalog).some(i => i.id.startsWith('approval:')));
});

test('comparison: a change of the environment is told from a change of ASCESA', () => {
  const fp = fingerprints(snap, res);
  assert.deepEqual(fingerprints(JSON.parse(JSON.stringify(snap)), res), fp, 'deterministic');
  // Same environment, a cause new only because ASCESA changed (fewer causes before, other rules version).
  const prev = { ...prevOf(res, undefined, undefined, snap) }, by = prev.versions!.collector;
  const fewer = { ...prev, causes: prev.causes.slice(1), versions: { ...prev.versions!, rules: '0.0.1' } };
  const d1 = diff(fewer, res, [], { fingerprints: fp }, by);
  assert.equal(d1.origin![res.causes.find(c => !fewer.causes.some(p => p.key === c.key && p.rule === c.rule))!.id], 'ascesa');
  // Same environment and same ASCESA: neither (for example the answers).
  assert.equal(Object.values(diff({ ...fewer, versions: prev.versions }, res, [], { fingerprints: fp }, by).origin!)[0], 'other');
  // The environment changed: the sandbox turned on in Claude Code; what it closes comes from the environment.
  const fixed = applyInterventions(snap, [interventions(snap, res, catalog).find(i => i.id.startsWith('sandbox:claude-code'))!.id], catalog);
  const res2 = assess(fixed, catalog, rules);
  const d2 = diff(prev, res2, [], { fingerprints: fingerprints(fixed, res2) }, by);
  const r10 = d2.resolved.find(c => c.rule === 'R10')!;
  assert.equal(d2.origin![r10.id], 'environment');
  // A previous scan without fingerprints: no origin, the general note stays.
  assert.equal(diff({ ...prev, fingerprints: undefined }, res2, [], { fingerprints: fingerprints(fixed, res2) }, by).origin, undefined);
  // A collector that reads more changes every fingerprint: nothing is said of where the changes come from.
  assert.equal(diff(prev, res2, [], { fingerprints: fingerprints(fixed, res2) }, '99.0.0').origin, undefined);
});

test('phase D: a server with the same name that now runs another package or version is listed, without the values', () => {
  const prev = prevOf(res, undefined, undefined, snap);
  assert.ok(!JSON.stringify(prev.components).includes((snap.mcp_servers ?? []).find(m => m.package)!.package!), 'values not kept');
  const changed: typeof snap = JSON.parse(JSON.stringify(snap));
  const m = (changed.mcp_servers ?? []).find(x => x.package)!;
  m.version = '9.9.9'; m.package = m.package + '-fork';
  const d = diff(prev, res, [], printsOf(changed, res));
  assert.deepEqual(d.components, [{ id: m.id, fields: ['package', 'version'] }]);
  assert.deepEqual(diff(prev, res, [], printsOf(snap, res)).components, []);
  assert.equal(diff({ ...prev, components: undefined }, res, [], printsOf(changed)).components, undefined);
});

test('comparison: new, resolved and the outcome of each remedy', () => {
  const prev = prevOf(res);
  const fixed = assess(applyInterventions(snap, [interventions(snap, res, catalog).find(i => i.id.startsWith('sandbox:claude-code'))!.id], catalog), catalog, rules);
  const d = diff(prev, fixed);
  assert.ok(d.outcomes.some(o => o.cause.rule === 'R10' && o.outcome === 'closed'));
  assert.ok(d.outcomes.some(o => o.outcome === 'open'));
  assert.ok(Object.values(diff(prevOf(fixed), res).byCause).includes('new'));
});

test('1.7 regression: the trend includes the current scan, with the counts of the comparison and the level', () => {
  const old = { at: '2026-11-01T09:00:00Z', severity: 'high' as const, tentative: false, causes: { critical: 0, high: 2 }, knowledge: null };
  const an = analyse(snap, catalog, rules, res, undefined, { history: [old], prev: prevOf(res) });
  assert.equal(an.history.length, 2);
  const last = an.history[1];
  assert.equal(last.at, (snap as { collected_at?: string }).collected_at);
  assert.equal(last.severity, an.level.severity);
  assert.equal(Object.values(last.causes).reduce((n, v) => n + v, 0), an.level.open.length);
  assert.equal(Object.keys(an.diff!.byCause).length, an.level.open.length);
  // Run twice on the same scan: still one line for it.
  assert.equal(analyse(snap, catalog, rules, res, undefined, { history: an.history }).history.length, 2);
});

test('an assessment is a picture: no accepted risks; a risk found again is "present before", with how its values moved', async () => {
  const { render } = await import('../report/render.ts');
  const an0 = analyse(snap, catalog, rules, res, undefined, {});
  const prev = prevOf(res, '2026-11-01', an0);
  const an = analyse(snap, catalog, rules, res, undefined, { prev });
  assert.ok(Object.values(an.diff!.byRisk).every(v => v === 'persistent'), 'same environment, same risks, same values');
  assert.equal(an.diff!.risksGone.length, 0);
  assert.ok(!('accepted' in an));
  // A fixed environment: the sandbox risk factor goes, the risk is present with lower values or gone.
  const fixed = applyInterventions(snap, [interventions(snap, res, catalog).find(i => i.id.startsWith('sandbox:claude-code'))!.id], catalog);
  const res2 = assess(fixed, catalog, rules), an2 = analyse(fixed, catalog, rules, res2, undefined, { prev });
  assert.ok(Object.values(an2.diff!.byRisk).some(v => v === 'better') || an2.diff!.risksGone.length > 0);
  const html = render(snap as never, res, rules, { css: '', js: '' }, undefined, an);
  // Unchanged risks are not labelled one by one: one sentence says the rest is as before.
  assert.ok(html.includes('Tutti i rischi sono presenti come nella scansione precedente') && !html.includes('presente anche nella scansione precedente, con gli stessi valori') && !html.slice(html.indexOf('id="tab-rischi"'), html.indexOf('id="tab-norme"')).includes('accettat'));
  // Without decisions on the plan nothing is accepted: only the person accepts a risk, in the remediation plan.
  assert.equal(an.treatment.accepted.length, 0);
});
