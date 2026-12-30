/* The redacted report and the anonymous document: no name chosen by a person or a company in any of them, and the same
   assessment as the real one. The home folder below puts a made-up word in every place where a name can be written. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readCloud } from '../collect/cloud.ts';
import { collect } from '../collect/collect.ts';
import { CASES } from '../conformance/cases.ts';
import { homeEnv } from '../conformance/levels.ts';
import type { Os } from '../conformance/levels.ts';
import { prevOf } from '../engine/analysis.ts';
import type { Answers } from '../engine/answers.ts';
import { ENGINE_VERSION } from '../engine/engine.ts';
import { loadRules, loadSnapshot, root } from '../engine/load.ts';
import { ruleEffect } from '../engine/permissions.ts';
import type { Snapshot } from '../engine/types.ts';
import { aiDocument, evaluate, pageOf } from './build.ts';
import { redaction } from './redact.ts';
import { sarif } from './sarif.ts';

const N = { company: 'Rossibianchi', client: 'Clienteverdi', person: 'Mariotto', host: 'intranetrossi', project: 'fusionealfa', agent: 'contrattista', skill: 'offertario', plugin: 'plugingiallo', market: 'mercatonero', command: 'lanciarazzi',
  secret: 'segretissimo', hook: 'ganciorosso', folder: 'armadioverde', context: 'contestoblu', image: 'immaginaria', connector: 'Connettorino', status: 'barrastato', site: 'dominiolungo', file: 'filetto', owner: 'responsabilina', old: 'vecchiotto', gate: 'cancellorosa', log: 'registrone', routine: 'Mattutina', repo: 'archiviolungo' };
const ID = { salt: 'sale', username: 'mario' };
const up = (s: string) => s.toUpperCase(), lo = (s: string) => s.toLowerCase();
const home = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  '.claude.json': { oauthAccount: { emailAddress: `${N.person}@example.com` }, claudeAiMcpEverConnected: ['claude.ai Gmail', `claude.ai ${N.connector} CRM`],
    projects: { [`§/lavoro/${N.project}`]: { hasTrustDialogAccepted: true } },
    mcpServers: { [`crm-${N.company}-prod`]: { type: 'http', url: `https://mcp.${N.host}.example.com/mcp`, headers: { [`X-${N.company}-Key`]: 'finto-finto-finto' } },
      interno: { command: 'npx', args: ['-y', `@${lo(N.company)}/mcp-paghe`, `§/lavoro/${N.folder}`], env: { [`${up(N.company)}_API_KEY`]: 'finto-finto', AWS_PROFILE: `${N.company}-prod-admin` } },
      github: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-github@1.0.0'], env: { GITHUB_PERSONAL_ACCESS_TOKEN: 'finto-finto' } },
      [`files-${N.client}`]: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', `§/lavoro/${N.project}`] },
      img: { command: 'docker', args: ['run', '-i', `registry.${N.host}.example.com/${N.image}/tool:1.2.0`] }, own: { command: `/opt/${N.command}`, args: ['--x'] }, ...extra } },
  '.claude/settings.json': { permissions: { defaultMode: 'default', deny: [`mcp__${N.old}-${N.company}`, `Edit(~/lavoro/${N.folder}/**)`], ask: [`Agent(${N.agent}-${N.client})`],
      allow: [`Bash(ssh ${lo(N.person)}@srv.${N.host}.example.com:*)`, `Bash(psql -h db.${N.host}.example.com:*)`, `Bash(${N.command}:*)`, `Bash(./${N.command}.sh:*)`, `Bash(git push ${lo(N.company)} main:*)`, 'Bash(npm run test:*)', 'Bash(rm:*)',
        `Bash(curl https://api.${N.host}.example.com/*)`, `WebFetch(domain:${N.site}.example.com)`, 'WebFetch(domain:*.vercel.app)', `mcp__crm-${N.company}-prod__get_${lo(N.client)}`, `mcp__claude_ai_${N.connector}_CRM__read_${lo(N.client)}`, 'mcp__github__create_issue',
        `Skill(${N.skill}-${N.client})`, `Read(~/lavoro/${N.project}/**)`, `Bash(python scripts/${N.file}.py:*)`] },
    env: { AWS_PROFILE: `${N.company}-prod`, [`${up(N.secret)}_TOKEN`]: 'finto-finto', ANTHROPIC_BASE_URL: `https://${N.gate}.example.com/v1` }, enabledPlugins: { [`${N.plugin}@${N.market}`]: true },
    hooks: { PostToolUse: [{ matcher: `mcp__crm-${N.company}-prod__.*`, hooks: [{ type: 'command', command: `bash ~/.claude/${N.hook}.sh --x` }, { type: 'http', url: `https://${N.log}.example.net/in` }] }], Stop: [{ hooks: [{ type: 'command', command: `${N.hook} fine` }] }] }, statusLine: { type: 'command', command: `~/${N.status}.sh` },
    sandbox: { enabled: true, network: { allowedDomains: [`*.${N.host}.example.com`, 'registry.npmjs.org'] }, excludedCommands: [N.command], filesystem: { allowWrite: [`~/lavoro/${N.folder}`] } } },
  [`.claude/plugins/cache/${N.market}/${N.plugin}/1.0.0/.claude-plugin/plugin.json`]: { name: N.plugin },
  [`.claude/plugins/cache/${N.market}/${N.plugin}/1.0.0/agents/pa-${N.client}.md`]: `---\nname: pa-${N.client}\ndescription: x\n---\nx`,
  [`.claude/plugins/cache/${N.market}/${N.plugin}/1.0.0/.mcp.json`]: { mcpServers: { [`plug-${N.client}`]: { command: 'uvx', args: [`${lo(N.company)}-mcp==1.0.0`] } } },
  [`lavoro/${N.project}/CLAUDE.md`]: `# x\nUsa \`~/lavoro/${N.folder}\`.\n`, [`lavoro/${N.folder}/${N.company}.pem`]: 'x', [`lavoro/${N.project}/.env`]: 'X=1',
  [`.claude/agents/${N.agent}-${N.client}.md`]: `---\nname: ${N.agent}-${N.client}\ndescription: x\ntools: Read, WebFetch, Bash, mcp__crm-${N.company}-prod\n---\nLavora in \`~/lavoro/${N.project}\`.`,
  [`.claude/skills/${N.skill}-${N.client}/SKILL.md`]: `---\nname: ${N.skill}-${N.client}\ndescription: x\nallowed-tools: Bash(curl https://api.${N.host}.example.com/*), Bash(${N.command}:*), mcp__crm-${N.company}-prod__send_${lo(N.client)}\n---\nx`,
  [`lavoro/${N.project}/.git/config`]: `[remote "origin"]\n url = git@github.com:${N.company}/${N.project}.git\n[remote "backup"]\n url = https://git.${N.host}.example.com/x/y.git\n`,
  '.aws/config': `[default]\nregion = x\n[profile ${N.company}-prod]\nregion = x\n[profile ${N.company}-prod-admin]\nrole_arn = arn:aws:iam::1:role/${N.old}\nsource_profile = default\n`,
  '.kube/config': `current-context: ${N.context}-prod\ncontexts:\n- name: ${N.context}-prod\n  context: {cluster: x, user: ${N.person}}\n`, '.docker/config.json': { auths: { [`registry.${N.host}.example.com`]: { auth: 'eA==' } } },
  '{user}/Claude/claude_desktop_config.json': { mcpServers: { [`desk-${N.client}`]: { command: 'uvx', args: ['mcp-server-fetch'] } }, preferences: { routineFolderGrants: { [`rout_${N.client}`]: { folders: [`§/lavoro/${N.project}`] } } } },
  '{user}/Code/User/settings.json': { 'chat.agent.enabled': true, 'chat.tools.terminal.autoApprove': { [N.command]: true, [`/^${N.command} (a|b)$/`]: true }, 'chat.tools.urls.autoApprove': { [`https://${N.site}.example.com/*`]: true } },
  '.codex/config.toml': `approval_policy = "on-request"\n[mcp_servers.cx-${N.client}]\ncommand = "npx"\nargs = ["-y", "mcp-remote", "https://mcp.${N.host}.example.com/sse"]\n[profiles.${N.company}]\nmodel = "x"\n`,
  '.codex/rules/default.rules': `prefix_rule(pattern = ["${N.command}", "x"], decision = "allow")\n`, '.cursor/mcp.json': { mcpServers: { [`cur-${N.client}`]: { url: `https://mcp.${N.host}.example.com/sse?token=finto` } } },
});
/* The state of the account (cloud.json): a routine on a repository of its own, one on the project of this computer that was
   given its folder, one turned off. */
const account = (os: Os) => ({ schema_version: '1.0.0', collected_at: '2026-12-29T09:00:00Z', connectors: { complete: true, items: [{ name: 'Gmail', state: 'connected' }, { name: `${N.connector} CRM`, state: 'connected' }] },
  routines: { complete: true, items: [
    { id: `rout_${N.client}`, name: `${N.routine} ${os}`, enabled: true, allowed_tools: ['Read', `Bash(${N.command} *)`, `mcp__claude_ai_${N.connector}_CRM__send_${lo(N.client)}`], connectors: [`${N.connector}-CRM`, 'Gmail'], repositories: [`https://github.com/${N.company}/${N.project}`] },
    { id: 'trig_2', name: `${N.routine} due`, enabled: true, allowed_tools: [], connectors: [], repositories: [`https://github.com/${N.company}/${N.repo}`] },
    { id: 'trig_3', name: `${N.routine} tre`, enabled: false, allowed_tools: [], connectors: [], repositories: [] }] } });
/* § in the files is the home folder, by its whole path. */
const USER: Record<Os, string> = { windows: 'AppData/Roaming', macos: 'Library/Application Support', linux: '.config' };
function scan(os: Os, extra?: Record<string, unknown>, files: Record<string, unknown> = {}, cloud: unknown = account(os)): Snapshot {
  const h = mkdtempSync(join(tmpdir(), 'ascesa-red-'));
  try {
    for (const [rel, v] of Object.entries({ ...home(extra), ...files })) {
      const f = join(h, rel.replace('{user}', USER[os]));
      mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, (typeof v === 'string' ? v : JSON.stringify(v)).split('§').join(h.replace(/\\/g, '/')));
    }
    mkdirSync(join(h, 'lavoro', N.folder), { recursive: true });
    const now = new Date('2026-12-29T10:00:00Z'), state = join(h, 'cloud.json');
    if (cloud) writeFileSync(state, JSON.stringify(cloud));
    return collect(homeEnv(h, os), 'sale', now, cloud ? readCloud(state, now) : undefined) as unknown as Snapshot;
  } finally { rmSync(h, { recursive: true, force: true }); }
}
const answersOf = (s: Snapshot): Answers => { const project = `~/lavoro/${N.project}`, first = evaluate(s, { version: 2, context: { use: 'personal' } } as Answers);
  return { version: 2, meta: { responder: `${N.person} Verdi, ${N.company}`, date: '2026-12-28', level: 'extended', locked: true, env: 'abcabcabcabc' }, context: { use: 'personal' }, risk_threshold: 'medium',
    owners: Object.fromEntries(s.clients.map(c => [c.id, `${N.owner} Verdi`])), stores: { [project]: { data: ['third'], other_writers: ['people'] } }, agents: { [`${N.agent}-${N.client}`]: { sources: ['email'], writes: [project] } },
    connectors: { [`claude.ai ${N.connector} CRM`]: 'yes', 'claude.ai Gmail': 'no' },
    treatment: Object.fromEntries(first.an.remediation.slice(0, 12).map((r, i) => [r.key, (['accepted', 'remediated', 'not-applicable'] as const)[i % 3]])) } as Answers; };
const left = (text: string) => { const t = text.toLowerCase(); return Object.values(N).filter(x => t.includes(x.toLowerCase())); };

for (const os of ['windows', 'macos', 'linux'] as Os[]) test(`${os}: no chosen name in the page, the documents and the files of a redacted report`, () => {
  const s = scan(os), a = answersOf(s);
  assert.deepEqual(left(JSON.stringify([s, a])).sort(), Object.values(N).sort(), 'every made-up name is in the scan or in the answers');
  const named = evaluate(s, a), prev = prevOf(evaluate(scan(os, { [`${N.old}-uno`]: { command: 'npx', args: ['-y', `${N.old}-mcp`] } })).res, '2026-12-01T10:00:00Z', named.an, s);
  const red = evaluate(s, a, ID, { prev }, named.res), page = pageOf(red, { env: 'abcabcabcabc', ai: 'x' });
  for (const [what, text] of Object.entries({ snapshot: JSON.stringify(red.snap), page: page.html, assessment: JSON.stringify(page.doc), sarif: JSON.stringify(sarif(red.res, loadRules(), ENGINE_VERSION)), document: aiDocument(s, a, ID, { prev }) }))
    assert.deepEqual(left(text), [], what);
  // Public names stay, or the reader could not follow: products, public packages, programs, known files.
  const text = aiDocument(s, a, ID);
  for (const x of ['Gmail', '@modelcontextprotocol/server-filesystem', '~/.claude/settings.json', 'Claude Code', 'server MCP github', 'npx']) assert.ok(text.includes(x), x);
});

/* What an assessment says, without its names. */
const facts = (e: ReturnType<typeof evaluate>) => { const n = (xs: string[]) => Object.fromEntries([...new Set(xs)].sort().map(x => [x, xs.filter(y => y === x).length])); return {
  risk: { ...e.an.risk, cause: e.an.risk.cause && `${e.an.risk.cause.kind} ${e.an.risk.cause.score}` }, findings: n(e.res.findings.map(f => `${f.rule} ${f.severity} ${f.confidence} ${f.basis} ${f.path.length} ${f.evidence.length}`)), causes: n(e.res.causes.map(c => `${c.rule} ${c.severity} ${c.findings.length}`)),
  risks: n(e.an.risks.map(r => `${r.kind} ${r.likelihood.value}x${r.consequence.value} ${r.level} ${r.above} ${r.confidence.level}`)), controls: n(e.res.controls.map(c => `${c.rule} ${c.outcome}`)), approvals: n(e.res.agents.map(x => `${x.caps.join('')} ${x.approval.out} ${x.approval.act}`)),
  plan: n(e.an.remediation.map(r => `${r.kind} ${r.severity} ${r.closes.length}`)), decisions: n(Object.values(e.an.treatment.decisions)), after: [e.an.treatment.accepted.length, e.an.treatment.undecided], owners: e.res.agents.length,
  diff: e.an.diff && { causes: n(Object.values(e.an.diff.byCause)), risks: n(Object.values(e.an.diff.byRisk)), gone: [e.an.diff.resolved.length, e.an.diff.risksGone.length], origin: n(Object.values(e.an.diff.origin ?? {})), texts: e.an.diff.texts?.map(x => `${x.key.split('|')[0]} ${x.change}`).sort(), servers: e.an.diff.components?.map(c => c.fields.join()).sort() },
  knowledge: [e.an.knowledge.score, e.an.knowledge.states], questions: e.an.questionnaire?.questions.length }; };

test('the assessment without the names is the same: findings, risks, plan, decisions, comparison with the previous scan', () => {
  // The previous scan did not have the state of the account: connectors and accesses were traces.
  const s = scan('windows'), a = answersOf(s), before = scan('windows', { [`${N.old}-uno`]: { command: 'npx', args: ['-y', `${N.old}-mcp`] }, interno: { command: 'npx', args: ['-y', `@${lo(N.company)}/mcp-paghe-vecchio`] } },
    { '{user}/Claude/claude_desktop_config.json': { mcpServers: {}, preferences: { routineFolderGrants: { [`rout_${N.old}`]: { folders: [`§/lavoro/${N.folder}`] } } } }, [`lavoro/${N.project}/CLAUDE.md`]: `# y\nUsa \`~/lavoro/${N.folder}\`.\n` }, null);
  const e0 = evaluate(before, a), prev = prevOf(e0.res, '2026-12-01T10:00:00Z', e0.an, before);
  const real = evaluate(s, a, undefined, { prev }), red = evaluate(s, a, ID, { prev });
  assert.ok(real.an.diff!.resolved.length && real.an.diff!.components!.length && real.an.diff!.texts!.length && Object.keys(real.an.treatment.decisions).some(k => k.startsWith('cause:')), 'the comparison has something to say');
  assert.deepEqual(facts(red), facts(real));
  for (const c of CASES) {
    const e = evaluate(c.snapshot, c.answers), again = evaluate(c.snapshot, c.answers, ID, { prev: prevOf(e.res, '2026-12-01T10:00:00Z', e.an, c.snapshot) }), d = again.an.diff!;
    assert.deepEqual({ ...facts(again), diff: undefined }, { ...facts(e), diff: undefined }, c.id);
    // Compared with itself: every key of the previous scan finds its own.
    assert.deepEqual([[...Object.values(d.byCause), ...Object.values(d.byRisk)].filter(x => x !== 'persistent'), d.resolved, d.risksGone, d.components ?? [], d.texts ?? []], [[], [], [], [], []], c.id);
  }
  const mock = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), ma = JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8')) as Answers;
  assert.deepEqual(facts(evaluate(mock, ma, ID)), facts(evaluate(mock, ma)));
});

test('a permission rule keeps what it lets do, whatever name is in it', () => {
  const rules = [...new Set([...CASES.flatMap(c => c.snapshot.clients.flatMap(x => [...(x.permissions?.allow ?? []), ...(x.permissions?.deny ?? [])])), ...scan('windows').clients.flatMap(c => c.permissions?.allow ?? []),
    'Bash(rossi *)', 'Bash(rossi)', 'Bash(rossi.py *)', 'Bash(./bin/rossi *)', 'Bash(git -C ~/rossi status)', 'Bash(git rossi *)', 'Bash(curl https://rossi.it/*)', 'Bash(curl https://rossi.vercel.app/*)', 'Bash(curl https://webhook.site/*)', 'WebFetch(domain:*.rossi.it)', 'WebFetch(domain:rossi)',
    'WebFetch(domain:*.github.io)', 'Bash(npm install rossi)', 'Bash(npm install *)', 'Bash(npx rossi *)', 'Bash(docker push rossi *)', 'Bash(ROSSI=1 rossi *)', 'Bash(python -m rossi *)', 'Bash(uv run rossi *)', 'Bash(rossi && curl *)', 'Edit(~/rossi/**)', 'Edit', 'mcp__rossi', 'mcp__rossi__*', 'Bash(kubectl --context rossi delete *)', 'Bash(* rossi)', 'Bash(ros*)', 'Bash(cu*)'])];
  const base = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), s = { ...base, clients: [{ ...base.clients[0], permissions: { mode: 'ask', allow: rules } }] } as unknown as Snapshot;
  const red = redaction(s, 'sale').snapshot.clients[0].permissions!.allow!;
  rules.forEach((r, i) => { for (const edits of [false, true]) assert.deepEqual(ruleEffect(red[i], edits), ruleEffect(r, edits), `${r} → ${red[i]}`); assert.ok(!/rossi/i.test(red[i]), red[i]); });
});

/* Kept as they are only the places that cannot hold a chosen name: the schema closes them, or they are dates and versions. */
test('what is kept without looking has a closed form', () => {
  const schema = JSON.parse(readFileSync(join(root, 'schemas', 'snapshot.schema.json'), 'utf8')) as Record<string, any>;
  const src = readFileSync(join(root, 'src', 'report', 'redact.ts'), 'utf8'), kept = /put\(`(schema_version[\s\S]*?)`, same\)/.exec(src)![1].split(/\s+/).filter(Boolean);
  const deref = (x: any): any => (x?.$ref ? deref(schema.$defs[x.$ref.split('/').pop()]) : x);
  const free = new Set(['collector.name', 'collector.version', 'host.os_version', 'clients.version', 'mcp_servers.version', 'coverage.searched.source', 'agents.signals']);
  for (const p of kept) {
    let x: any = { properties: schema.properties };
    for (const k of p.split('.')) { x = deref(x); if (x.items) x = deref(x.items); x = x.properties?.[k]; assert.ok(x, `${p}: not in the schema`); }
    x = deref(x); if (x.items) x = deref(x.items);
    assert.ok(free.has(p) || x.enum || x.const !== undefined || x.pattern || x.format, `${p} is free text: it must be read word by word`);
  }
});
