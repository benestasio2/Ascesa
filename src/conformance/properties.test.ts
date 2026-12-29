/* 7.7 and spec/method.md §6: properties checked on every conformance case and on the mockup. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyRemedy, knowledge, remedyChecks } from '../engine/analysis.ts';
import type { CalQuestion } from '../engine/analysis.ts';
import { applyAnswers } from '../engine/answers.ts';
import { assess } from '../engine/engine.ts';
import { loadCatalog, loadRules, loadSnapshot, root } from '../engine/load.ts';
import { levelOfScore, risks } from '../engine/risk.ts';
import type { Snapshot } from '../engine/types.ts';
import { buildReport } from '../report/build.ts';
import { CASES } from './cases.ts';
import { runCase } from './run.ts';

const catalog = loadCatalog(), rules = loadRules();
const mock = () => loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
const SEV = ['critical', 'high', 'medium', 'low', 'review'];
const inputs = (): { id: string; snap: Snapshot }[] => [...CASES.map(c => ({ id: c.id, snap: applyAnswers(c.snapshot, c.answers) })), { id: 'mockup', snap: mock() }];
const light = (s: Snapshot) => { const res = assess(s, catalog, rules); return { res, rs: risks(s, res, { catalog }) }; };
const sortedJson = (x: unknown) => JSON.stringify(x, (_k, v) => (Array.isArray(v) ? [...v].sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)) : v));

test('7.7 determinism: same inputs, same bytes; elements in another order, same result', () => {
  for (const c of CASES) {
    const a = runCase(c.snapshot, catalog, rules, c.answers, c.advisories, c.malicious), b = runCase(structuredClone(c.snapshot), catalog, rules, c.answers, c.advisories, c.malicious);
    assert.equal(JSON.stringify(a), JSON.stringify(b), c.id);
    const shuffled = { ...structuredClone(c.snapshot), clients: [...c.snapshot.clients].reverse(), stores: [...(c.snapshot.stores ?? [])].reverse(),
      mcp_servers: [...(c.snapshot.mcp_servers ?? [])].reverse(), secrets: [...(c.snapshot.secrets ?? [])].reverse(), grants: [...(c.snapshot.grants ?? [])].reverse() };
    assert.equal(sortedJson(runCase(shuffled, catalog, rules, c.answers, c.advisories, c.malicious)), sortedJson(a), `${c.id}: order of the elements`);
  }
});

/* Every way to take one capability away: a built-in tool, an MCP server, an account connector, a feature, a grant. */
function removals(s: Snapshot): { what: string; snap: Snapshot }[] {
  const out: { what: string; snap: Snapshot }[] = [];
  s.clients.forEach((c, i) => {
    (c.builtin_tools ?? []).forEach(t => { const x = structuredClone(s); x.clients[i].builtin_tools = c.builtin_tools!.filter(y => y !== t); out.push({ what: `${c.id} tool ${t}`, snap: x }); });
    (c.account_connectors ?? []).forEach(k => { const x = structuredClone(s); x.clients[i].account_connectors = c.account_connectors!.filter(y => y.name !== k.name); out.push({ what: `${c.id} connector ${k.name}`, snap: x }); });
    Object.keys(c.features ?? {}).forEach(f => { const x = structuredClone(s); x.clients[i].features = { ...c.features, [f]: false }; out.push({ what: `${c.id} feature ${f}`, snap: x }); });
  });
  (s.mcp_servers ?? []).forEach(m => { const x = structuredClone(s); x.mcp_servers = s.mcp_servers!.filter(y => y.id !== m.id);
    x.clients = x.clients.map(c => ({ ...c, mcp_servers: (c.mcp_servers ?? []).filter(y => y !== m.id) })); x.secrets = (x.secrets ?? []).filter(y => y.mcp_server !== m.id); out.push({ what: `server ${m.id}`, snap: x }); });
  (s.grants ?? []).forEach(g => { const x = structuredClone(s); x.grants = s.grants!.filter(y => y.id !== g.id); out.push({ what: `grant ${g.id}`, snap: x }); });
  return out;
}

test('7.7 monotonicity: taking a capability away never adds findings or raises a finding, a risk or the level', () => {
  let checked = 0;
  for (const { id, snap } of inputs()) {
    const before = light(snap);
    const sev = new Map(before.res.findings.map(f => [`${f.rule}|${f.agent}`, SEV.indexOf(f.severity)]));
    const score = new Map(before.rs.map(r => [r.id, r.score]));
    const top = Math.max(0, ...before.rs.map(r => r.score)), total = before.rs.reduce((n, r) => n + r.score, 0);
    for (const { what, snap: s2 } of removals(snap)) {
      const after = light(s2);
      checked++;
      assert.ok(after.res.findings.length <= before.res.findings.length, `${id}, without ${what}: more findings`);
      for (const f of after.res.findings) {
        const k = `${f.rule}|${f.agent}`;
        assert.ok(sev.has(k), `${id}, without ${what}: new finding ${k}`);
        assert.ok(SEV.indexOf(f.severity) >= sev.get(k)!, `${id}, without ${what}: ${k} more severe`);
      }
      for (const r of after.rs) {
        if (score.has(r.id)) assert.ok(r.score <= score.get(r.id)!, `${id}, without ${what}: ${r.id} higher`);
        // A weakness left alone becomes a risk of its own when the scenario it joined disappears: never above what was there.
        else assert.ok(['weakness', 'supply'].includes(r.kind) && r.score <= top, `${id}, without ${what}: new risk ${r.id}`);
      }
      assert.ok(Math.max(0, ...after.rs.map(r => r.score)) <= top, `${id}, without ${what}: level higher`);
      assert.ok(after.rs.reduce((n, r) => n + r.score, 0) <= total, `${id}, without ${what}: total higher`);
    }
  }
  assert.ok(checked > 50, `${checked} removals checked`);
});

/* The same for the permissions: a mode that asks less, one more allow rule, one deny rule less, a sandbox off. The rules go
   from the narrow to the wide on the same program: up to 0.6.1 a narrow one could weigh more than the wide one. */
test('7.7 monotonicity: a wider permission never lowers a risk or the level', () => {
  const RULES = ['Read', 'Bash(git status)', 'Bash(npm test:*)', 'WebFetch(domain:docs.python.org)', 'Bash(rm:*)', 'Bash(git clone:*)', 'Bash(git push:*)', 'Bash(git:*)', 'Bash(gh pr merge:*)', 'Bash(gh:*)', 'Bash(curl https://api.example.com/*)',
    'Bash(curl:*)', 'Bash(npm publish:*)', 'Bash(npm:*)', 'Bash(kubectl delete:*)', 'Bash(kubectl:*)', 'Bash(python:*)', 'Bash', 'WebFetch', 'Edit', 'mcp__srv__write_file', 'mcp__srv'];
  // Each mode with the ones that ask less than it.
  const LESS: Record<string, string[]> = { ask: ['accept-edits', 'filtered', 'auto', 'bypass'], listed: ['bypass'], plan: ['accept-edits', 'bypass'], 'accept-edits': ['auto', 'bypass'], filtered: ['auto', 'bypass'], auto: ['bypass'] };
  const make = (mode: string, allow: string[], os: string, deny: string[] = [], boxed = false): Snapshot => ({ schema_version: '0.2.0', collector: { name: 't', version: '0' }, collected_at: '2026-12-29T10:00:00Z', host: { os }, coverage: { searched: [], not_covered: [] },
    mcp_servers: [{ id: 'srv', name: 'srv', client: 'cc', scope: 'user', transport: 'stdio', package: '@modelcontextprotocol/server-filesystem', allowed_paths: ['~/work'] }],
    clients: [{ id: 'cc', kind: 'claude-code', config_files: ['s'], working_folders: ['~/work'], builtin_tools: ['Bash', 'Edit', 'Read', 'WebFetch', 'WebSearch', 'Write'], mcp_servers: ['srv'],
      permissions: { mode, allow, deny, evidence: [{ file: 's', key: 'permissions.defaultMode', value: mode }, ...allow.map(value => ({ file: 's', key: 'permissions.allow', value }))] },
      sandbox: boxed ? { present: true, enabled: true, network: { restricted: true } } : { present: false, enabled: null } }] } as unknown as Snapshot);
  const known = new Map<string, Map<string, number>>();
  const scores = (...x: Parameters<typeof make>) => { const k = JSON.stringify(x); let m = known.get(k); if (!m) { m = new Map(light(make(...x)).rs.map(r => [r.id, r.score])); m.set('level', Math.max(0, ...m.values())); known.set(k, m); } return m; };
  let checked = 0;
  const wider = (a: Parameters<typeof make>, b: Parameters<typeof make>, what: string) => { checked++; const [x, y] = [scores(...a), scores(...b)]; for (const [k, v] of x) assert.ok((y.get(k) ?? 0) >= v, `${what}: ${k} from ${v} to ${y.get(k) ?? 0}`); };
  for (const [os, boxed] of [['windows', false], ['macos', true]] as const) {
    for (const [mode, less] of Object.entries(LESS)) for (const more of less) for (const r of [[], ['Bash(rm:*)'], ['Bash(git push:*)'], ['Edit', 'Bash(npm test:*)']]) wider([mode, r, os, [], boxed], [more, r, os, [], boxed], `${os}: ${mode} to ${more} with ${r.join(', ')}`);
    for (const mode of Object.keys(LESS)) for (const r of RULES) wider([mode, [], os, [], boxed], [mode, [r], os, [], boxed], `${os}, ${mode}: allow ${r}`);
    for (const r of RULES) for (const q of RULES) if (r !== q) wider(['ask', [r], os, [], boxed], ['ask', [r, q], os, [], boxed], `${os}: allow ${r} and then ${q}`);
    for (const d of ['Bash', 'WebFetch', 'mcp__srv', 'Bash(curl:*)']) for (const r of RULES) wider(['ask', [r], os, [d], boxed], ['ask', [r], os, [], boxed], `${os}: deny ${d} taken away with ${r}`);
  }
  for (const mode of Object.keys(LESS)) for (const r of [[], ['Bash'], ['WebFetch']]) wider([mode, r, 'macos', [], true], [mode, r, 'macos', [], false], `${mode}: sandbox off with ${r.join(', ')}`);
  assert.ok(checked > 1000, `${checked} pairs checked`);
});

test('7.7 remedies: every remedy that the analysis says closes its cause does close it when applied', () => {
  for (const { id, snap } of inputs()) {
    const { res } = light(snap);
    const status = remedyChecks(snap, catalog, rules, res);
    for (const c of res.causes) {
      // Regression (R9 on a folder without a store, shell on native Windows): no remedy that leaves the cause as it is.
      // "partial" only where the remedy is a compensating control that lowers the severity (approval of each action).
      assert.notEqual(status[c.id], 'none', `${id}: the remedy of ${c.id} changes nothing`);
      if (status[c.id] === 'partial') assert.ok(rules.rules.find(r => r.id === c.rule)?.reduced_by, `${id}: ${c.id} only partly closed`);
      if (status[c.id] !== 'closes') continue;
      const after = applyRemedy(snap, snap, catalog, rules, res, c);
      assert.ok(after, `${id}: ${c.id} has no applicable remedy`);
      const again = assess(after!, catalog, rules);
      assert.ok(!again.causes.some(x => x.rule === c.rule && x.key === c.key), `${id}: the remedy of ${c.id} does not close it`);
    }
  }
});

test('7.7 coherence: every number in the summary of the report is the one in assessment.json', () => {
  const answers = JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8'));
  const { html, doc } = buildReport(mock(), answers);
  const s = html.slice(html.indexOf('id="tab-sintesi"'), html.indexOf('id="tab-stato"'));
  const stats = [...s.matchAll(/<div class="stat kpi[^"]*"><span>(.*?)<\/span><b>(.*?)<\/b>(.*?)<\/div>/g)].map(m => ({ n: m[2].replace(/<small>|<\/small>/g, ''), label: m[1].toLowerCase(), sub: /<small>([^<]*)<\/small>$/.exec(m[3])?.[1] ?? '' }));
  const get = (label: string) => stats.find(x => x.label.includes(label))!;
  assert.equal(stats.length, 6, 'six tiles besides the level');
  const an = doc.analysis, res = doc.result;
  assert.equal(get('sopra la soglia').n, `${an.risks.filter(r => r.above && !r.experimental && !r.worst_case).length} su ${an.risks.length}`);
  const lv = (l: string) => an.risks.filter(r => r.level === l).length;
  assert.equal(get('critic').n, String(lv('critical')));
  assert.ok(get('critic').sub.startsWith(`${lv('high')} alt`) && get('critic').sub.includes(`${lv('medium')} medi`) && get('critic').sub.includes(`${lv('low')} bass`));
  const plat = res.agents.filter(a => !a.parent);
  assert.equal(get('piattaforme').n, `${plat.filter(p => an.risks.some(r => r.above && !r.experimental && !r.worst_case && r.client === p.id)).length} su ${plat.length}`);
  // A control is a rule: evaluated (in full or in part) over the rules that apply.
  { const rs = [...new Set(res.controls.filter(c => c.outcome !== 'not-applicable').map(c => c.rule))];
    assert.equal(get('controlli tecnici').n, `${rs.filter(r => res.controls.some(c => c.rule === r && (c.outcome === 'passed' || c.outcome === 'failed'))).length} su ${rs.length}`); }
  assert.equal(get('scostamento').n, String(an.compliance!.controls.filter(c => c.deviation).length));
  assert.equal(get('conoscenza').n, `${an.knowledge.score}/100`);
  // The level in words is the one of the worst risk.
  const word: Record<string, string> = { critical: 'Critico', high: 'Alto', medium: 'Medio', low: 'Basso' };
  assert.ok(s.includes(word[an.risk.level!]), 'level of the report');
});

test('7.7 bounds: likelihood and impact in 1-4, score in 1-16, level from the table, knowledge in 0-100', () => {
  for (const { id, snap } of inputs()) for (const r of light(snap).rs) {
    assert.ok(r.likelihood.value >= 1 && r.likelihood.value <= 4 && r.consequence.value >= 1 && r.consequence.value <= 4, id);
    assert.equal(r.score, r.likelihood.value * r.consequence.value);
    assert.equal(r.level, levelOfScore(r.score));
    if (r.likelihood.cap) assert.ok(r.likelihood.value <= r.likelihood.cap);
  }
});

test('the analysis only reads: the snapshot is the same before and after, whatever changes are tried on it', () => {
  const freeze = <T>(x: T): T => { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };
  for (const { snap } of inputs()) { const s = freeze(structuredClone(snap)); buildReport(s); assert.deepEqual(s, snap); }
});

test('7.7 never passed by absence: a component not visible from the computer is not evaluated', () => {
  for (const { id, snap } of inputs()) {
    const res = assess(snap, catalog, rules);
    for (const a of res.agents.filter(x => !x.items.some(it => it.source !== 'declared')))
      for (const c of res.controls.filter(x => x.subject === a.id && ['R1', 'R2', 'R3'].includes(x.rule))) assert.notEqual(c.outcome, 'passed', `${id}: ${c.rule} on ${a.id}`);
  }
});

test('spec/method.md example D: knowledge index 50 with four known, one blind spot, one wrong belief, two neutral', () => {
  const opts = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const q: CalQuestion = { id: 'q', text: 'q', help: '', options: opts.map(o => [o, o]),
    facts: Object.fromEntries(opts.map(o => [o, !['g', 'h'].includes(o)])), exposure: Object.fromEntries(opts.map(o => [o, !['g', 'h'].includes(o)])), weight: {} } as unknown as CalQuestion;
  const k = knowledge([q], { version: 2, calibration: { q: { a: 'yes', b: 'yes', c: 'yes', d: 'yes', e: 'unknown', f: 'no', g: 'no', h: 'no' } } });
  assert.equal(k.score, 50);
  assert.deepEqual([k.states.known, k.states.blind, k.states.wrong, k.states.neutral], [4, 1, 1, 2]);
  assert.equal(knowledge([q], { version: 2, calibration: {} }).score, null, 'no answers, no index');
});
