/* Remediation plan: a basic decision on each action (remediated, accepted, not applicable) and the hypothetical
   situation it leads to. Accepted risks are never hidden. Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyse } from './analysis.ts';
import type { Answers } from './answers.ts';
import { assess } from './engine.ts';
import { loadCatalog, loadRules, loadSnapshot, root } from './load.ts';
import type { Snapshot } from './types.ts';
import { references, scanFiles } from '../conformance/levels.ts';
import { aiDocument, buildReport } from '../report/build.ts';
import { planOrder } from '../report/glossary.ts';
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
  // Every open cause is in the plan once: closed by a change or by the remedy of a row; after the actions to begin with,
  // the rows that count in the level and then the others, each group from the most severe.
  const closed = rows.flatMap(r => r.closes);
  assert.deepEqual([...closed].sort(), res.causes.map(c => c.id).sort());
  const SEV = ['critical', 'high', 'medium', 'low', 'review'], place = (r: (typeof rows)[0]) => (r.counts ? 0 : 10) + SEV.indexOf(r.severity);
  const begin = an0.start!.keys.length, others = rows.slice(begin);
  assert.deepEqual(rows.slice(0, begin).map(r => r.key), an0.start!.keys);
  for (const part of [rows.slice(0, begin), others]) for (let i = 1; i < part.length; i++) assert.ok(place(part[i - 1]) <= place(part[i]), 'ordered by what counts and by severity');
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

test('plan: a tool of a connector that sends without asking is one of the rules to remove', () => {
  const s = loadSnapshot(join(root, 'conformance', 'cases', 'r01-limite-invio-preapprovato', 'snapshot.json'));
  const a = analyse(s, catalog, rules, assess(s, catalog, rules), undefined, {}), turn = a.plan.steps.find(x => x.ids.includes('approval:cc'));
  assert.match(turn?.label ?? '', /mcp__claude_ai_Gmail__send_message/);
  assert.ok(turn!.lowers.some(id => id.startsWith('R1')));
});

/* A cloud routine (0.9): what the person can change on it, and only what the simulation can show. */
test('plan of a cloud routine: its connectors, what its repository denies, what the model does not review', () => {
  const repo = (id: string) => ({ id, kind: 'git-repo', label: id, location: `https://github.com/someone/${id}`, remotes: [`github.com/someone/${id}`] });
  const cloud = (allowed_tools: string[], more: object = {}): Snapshot => ({ ...snap, mcp_servers: [], skills: [], instructions: [], grants: [], secrets: [], credential_stores: [], stores: [repo('notes'), repo('site')], cloud: { collected_at: snap.collected_at, routines: { complete: true, on: 1, off: 0 } },
    clients: [{ id: 'claude-account', kind: 'claude-account', label: 'Claude account (cloud)' }],
    agents: [{ id: 'digest', client: 'claude-account', name: 'Digest', defined_by: 'routine', origin: 'user', runs_on: ['cloud-routine'], allowed_tools, connectors: [], repositories: ['notes'], evidence: ['account-state'], ...more }] }) as never;
  const go = (s: Snapshot) => { const r = assess(s, catalog, rules); return analyse(s, catalog, rules, r, undefined, {}); }, ids = (s: Snapshot) => go(s).plan.steps.map(x => x.ids);
  // Commands and web together: only what takes both away closes the leak, in the settings of its only repository.
  const plain = go(cloud(['Read'])), [step] = plain.plan.steps;
  assert.deepEqual([step.ids, step.closes.length, step.avoid, step.tentative], [['item:digest|claude-code-shell', 'item:digest|claude-code-web'], 1, true, true]);
  assert.match(step.label, /Vieta Bash alla routine «Digest»: permissions\.deny nel file \.claude\/settings\.json di notes/);
  assert.ok(step.loss.some(x => /git compreso/.test(x)), 'what the person gives up');
  assert.deepEqual(plain.paste.files, [], 'to do in the repository, not in a file of this computer');
  // With two repositories their settings are not read: what is left is the review of the model.
  assert.deepEqual(ids(cloud(['Read', 'WebFetch'], { repositories: ['notes', 'site'] })), [['approval:digest']]);
  const two = go(cloud(['Bash', 'Edit', 'Read', 'WebFetch', 'mcp__Gmail__send_message'], { connectors: ['claude.ai Gmail'], repositories: ['notes', 'site'] })), turn = two.plan.steps.find(x => x.ids[0] === 'approval:digest')!;
  assert.match(turn.label, /Togli WebFetch, mcp__Gmail__send_message dagli strumenti già approvati della routine «Digest»/, 'neither the shell, set aside there, nor the edits of its copy');
  assert.ok(two.plan.steps.some(x => x.ids.includes('item:digest|connector-gmail')));
});

/* What a row that points to a cause may promise: only what the simulation of its remedies shows (0.7). */
test('plan: a row that points to a cause says what its remedies do, and marking it done leaves what they leave', () => {
  const box = (os: string, mode: string, more: object = {}): Snapshot => ({ ...snap, host: { os }, mcp_servers: [], agents: [], skills: [], instructions: [], stores: [], grants: [], secrets: [], credential_stores: [],
    clients: [{ id: 'claude-code', kind: 'claude-code', label: 'Claude Code', permissions: { mode, mode_source: 'file', allow: [], deny: [], ask: [], evidence: [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: mode }] }, builtin_tools: ['Bash', 'Edit', 'PowerShell', 'Read', 'WebFetch', 'WebSearch', 'Write'], ...more }] }) as never;
  const go = (s: Snapshot, t?: Answers['treatment']) => { const r = assess(s, catalog, rules); return analyse(s, catalog, rules, r, t ? { version: 2, treatment: t } : undefined, {}); };
  // Windows: no sandbox runs there, so no change closes the leak; the remedies of the cause do, all together, and with the
  // leak they close the irreversible actions too: one row, and the level after it is the one computed on the copy.
  const win = go(box('windows', 'ask')), leak = win.remediation[0];
  assert.deepEqual([leak.kind, leak.remedy, win.remediation.length], ['cause', 'closes', 1]);
  assert.deepEqual(leak.closes.map(id => id.slice(0, 2)).sort(), ['R1', 'R3']);
  assert.ok(!win.remediation.some(r => r.ids.some(id => id.startsWith('sandbox:'))));
  assert.deepEqual(go(box('windows', 'ask'), { [leak.key]: 'remediated' }).treatment.after, win.start!.after);
  assert.equal(go(box('windows', 'ask'), { [leak.key]: 'accepted' }).treatment.accepted.length, win.risks.length, 'a row accepted accepts what it closes');
  // A Codex closed in its sandbox: the remedy is in place, saying it is done changes nothing, and what is left can be accepted.
  const shut = scanFiles(references().find(r => r.id === 'codex-new')!.files, 'macos'), codex = go(shut), act = codex.remediation[0];
  assert.deepEqual([act.kind, act.remedy], ['cause', 'applied']);
  assert.equal(go(shut, { [act.key]: 'remediated' }).treatment.after.level, codex.risk.level);
  assert.equal(go(shut, { [act.key]: 'accepted' }).treatment.accepted.length, 1);
  assert.deepEqual(codex.start!.keys, [act.key], 'with nothing else to do, the decision is what is left');
  // macOS: the sandbox runs, the change is simulated and comes first.
  assert.equal(go(box('macos', 'ask')).remediation[0].kind, 'change');
});

/* 0.8: the first actions are the ones that count, and what follows them is said without promises. */
const page = (s: Snapshot) => { const { html, an } = buildReport(s), a = html.indexOf('id="tab-sintesi"'), b = html.indexOf('id="tab-piano"'); const words = (x: string) => x.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  return { an, summary: words(html.slice(a, b)), plan: words(html.slice(b, html.indexOf('id="situazione"'))) }; };

test('with an unknown component the first action is to find out what it does, and no level is promised after it', async () => {
  const { CASES } = await import('../conformance/cases.ts');
  const { an, summary, plan } = page(CASES.find(c => c.id === 'r05-positivo')!.snapshot);
  assert.deepEqual([an.start!.keys.length, an.remediation[0].closes[0].slice(0, 2), an.start!.keys[0]], [1, 'R5', an.remediation[0].key]);
  assert.ok(summary.includes('Verifica gli strumenti non classificati: srv-x'));
  assert.ok(summary.includes('il livello dipende da che cosa fa srv-x e nel caso peggiore sarebbe alto'), summary.match(/Fatta questa.{120}/)?.[0]);
  // What it could do at worst comes after, and says that it does not count.
  const rest = an.remediation.slice(1);
  assert.ok(rest.length > 0 && rest.every(r => !r.counts));
  assert.ok(plan.includes('Rischio solo possibile, di un componente sconosciuto: non conta nel livello'));
});

test('a remedy that leaves only what an unknown component could do closes the certain part', () => {
  const s = scanFiles(references().find(r => r.id === 'cc-unknown-server')!.files, 'macos'), { an } = buildReport(s);
  const leak = an.remediation.find(r => r.cause?.startsWith('R1'))!;
  assert.equal(leak.remedy, 'closes');
  const after = analyse(s, catalog, rules, assess(s, catalog, rules), { version: 2, treatment: { [leak.key]: 'remediated' } }, {}).treatment.after;
  assert.ok(after.level === 'low' && after.worst_case_level === 'high', JSON.stringify(after));
});

test('a change that lowers a cause says which one and stands where that cause is', () => {
  const { an, summary, plan } = page(scanFiles(references().find(r => r.id === 'vscode-assisted')!.files, 'windows')), first = an.remediation[0];
  assert.deepEqual([first.ids, first.severity, first.closes, first.lowers.map(id => id.slice(0, 2))], [['approval:vscode'], 'high', [], ['R3']]);
  // The remedy of that cause is the same change: it is not a second thing to do first.
  assert.deepEqual(an.start!.keys, [first.key]);
  assert.ok(plan.includes('abbassa la gravità, senza chiudere: R3'));
  assert.ok(summary.includes('Fatta questa, il livello resterebbe alto, con 1 rischio sopra la soglia invece di 2'), summary.match(/Fatta questa.{100}/)?.[0]);
});

test('with the remedies already in place the summary asks for a decision, not for more changes', () => {
  const { an, summary } = page(scanFiles(references().find(r => r.id === 'codex-new')!.files, 'macos'));
  assert.ok(an.remediation.every(r => r.remedy === 'applied'));
  assert.ok(summary.includes('Qui ASCESA non ha altre modifiche da proporre') && !summary.includes('resterebbe'));
});

test('a remedy that cannot be simulated is not called insufficient', () => {
  const s = loadSnapshot(join(root, 'examples', 'personale.snapshot.json')), r = assess(s, catalog, rules), an = analyse(s, catalog, rules, r, undefined, {});
  const c = r.causes.find(x => x.rule === 'R6')!;
  assert.equal(an.remedies[c.id], 'manual', 'moving the instructions is a remedy the copy cannot show');
});

/* The plan of an example, with a function that gives the situation after some of its rows. */
const example = (file: string, answers?: string) => {
  const read = (f: string) => JSON.parse(readFileSync(join(root, 'examples', f), 'utf8')), s = read(file) as Snapshot, a = answers ? read(answers) as Answers : undefined;
  const go = (treatment?: Answers['treatment']) => buildReport(s, { ...(a ?? { version: 2 }), ...(treatment ? { treatment } : {}) } as Answers).an;
  const an = go();
  return { an, after: (keys: string[]) => go(Object.fromEntries(keys.map(k => [k, 'remediated' as const]))).treatment.after };
};
const ORDER = ['low', 'medium', 'high', 'critical'];

test('what a change closes only together with others stays open when it is the only one done', () => {
  const { an, after } = example('personale.snapshot.json'), joint = an.remediation.find(r => r.closesWith.length && !r.closesAlone.length)!;
  assert.ok(joint.after.length > 1, 'it names the actions it needs');
  assert.deepEqual([after([joint.key]).level, after([joint.key]).tentative], [an.risk.level, an.risk.tentative], 'alone it does not lower the level');
  const all = after([joint.key, ...joint.after]);
  assert.ok(ORDER.indexOf(all.level!) < ORDER.indexOf(an.risk.level!) && all.above < after(joint.after).above, 'with them it does');
});

test('the actions to begin with are the three that together lower the level the most', () => {
  for (const answers of [undefined, 'personale.mirato.answers.json']) {
    const { an, after } = example('personale.snapshot.json', answers), rows = an.remediation, value = (a: typeof an.treatment.after) => (ORDER.indexOf(a.level!) + 1) * 100 + a.above;
    assert.deepEqual(rows.slice(0, an.start!.keys.length).map(r => r.key), an.start!.keys, 'they open the plan');
    assert.deepEqual([an.start!.after.level, an.start!.after.above], ['medium', 0]);
    assert.ok(ORDER.indexOf(an.risk.level!) >= ORDER.indexOf('high'));
    const best = value(an.start!.after);
    rows.forEach((a, x) => rows.slice(x + 1).forEach((b, y) => rows.slice(x + y + 2).forEach(c => assert.ok(value(after([a, b, c].map(r => r.key))) >= best, 'no other three do better'))));
  }
});

test('an action that is there because another one needs it says so, and a long setting name wraps after a dot', () => {
  const read = (f: string) => JSON.parse(readFileSync(join(root, 'examples', f), 'utf8')), snap = read('personale.snapshot.json') as Snapshot, answers = read('personale.mirato.answers.json') as Answers;
  const { html, an } = buildReport(snap, answers), text = html.slice(html.indexOf('id="tab-sintesi"'), html.indexOf('id="tab-piano"')), items = text.split('<li><span class="stepn"').slice(1);
  const at = an.start!.keys.findIndex(k => k.includes('mcp-github')), needs = an.start!.keys.findIndex(k => k.includes('sandbox'));
  assert.ok(items[at].includes(`Senza questa l’azione ${needs + 1} non basta.`));
  assert.equal(items.filter(x => x.includes('non basta.')).length, 1, 'only where the action does less by itself');
  const plan = html.slice(html.indexOf('id="tab-piano"'), html.indexOf('id="tab-stato"')), md = aiDocument(snap, answers, null);
  assert.ok(plan.includes('(permissions.<wbr>defaultMode = default)'));
  assert.ok(md.includes('permissions.defaultMode = default') && !md.includes('wbr') && !md.includes('permissions. defaultMode'));
});

test('at the same result a mitigation comes before taking a tool away', () => {
  const { an, after } = example('personale.snapshot.json'), other = an.remediation.find(r => r.avoid && !an.start!.keys.includes(r.key) && r.ids[0].includes('github'))!;
  const mitigation = an.remediation.find(r => an.start!.keys.includes(r.key) && !r.avoid)!, swapped = after([...an.start!.keys.filter(k => k !== mitigation.key), other.key]);
  assert.equal(mitigation.key, 'approval:claude-code');
  assert.deepEqual([swapped.level, swapped.above], [an.start!.after.level, an.start!.after.above], 'taking GitHub away gives the same level');
});

test('the plan says in which order the actions are, and says nothing when there is no order', () => {
  const row = (key: string, counts = true, remedy?: string) => ({ key, counts, ...(remedy ? { remedy } : {}) });
  assert.equal(planOrder([row('a'), row('b'), row('c'), row('d'), row('e', false)], ['a', 'b', 'c']), 'le tre che insieme abbassano di più il rischio; le altre, dalla causa più grave alla meno grave; in fondo quelle che non contano nel livello');
  assert.equal(planOrder([row('a'), row('b', false)], ['a']), 'quella che abbassa di più il rischio; in fondo quelle che non contano nel livello');
  assert.equal(planOrder([row('a'), row('b')], ['a', 'b']), '');
  assert.equal(planOrder([row('a', true, 'applied'), row('b', true, 'applied'), row('c', true, 'none'), row('d', true, 'applied')], ['a', 'b', 'c']), 'dalla causa più grave alla meno grave', 'nothing to change: only the severity orders them');
  assert.equal(planOrder([row('a', false), row('b', false)], ['a']), '');
});
