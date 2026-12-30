/* The text of the plan (src/engine/settings.ts) does what the plan promises: on fictitious homes it is written in the
   files the way a person would, the home is scanned again, and the situation is the one the simulation gave. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { homeEnv, references, USER } from '../conformance/levels.ts';
import type { Os } from '../conformance/levels.ts';
import { analyse } from '../engine/analysis.ts';
import type { Analysis, Decision } from '../engine/analysis.ts';
import type { Answers } from '../engine/answers.ts';
import { assess } from '../engine/engine.ts';
import { setLang } from '../engine/lang.ts';
import { loadCatalog, loadRules } from '../engine/load.ts';
import { merged, pasteText } from '../engine/settings.ts';
import type { Paste } from '../engine/settings.ts';
import type { Snapshot } from '../engine/types.ts';
import { checkSnapshot, collect } from './collect.ts';
import { safeHost, safeRule } from './safe.ts';
import { parseToml } from './toml.ts';
import { parseJsonc } from './util.ts';

const catalog = loadCatalog(), rules = loadRules();
type Rec = Record<string, unknown>;
type Put = (rel: string, content: unknown) => void;
const rec = (x: unknown): x is Rec => !!x && typeof x === 'object' && !Array.isArray(x);
const dump = (v: Rec, at = ''): string => [...Object.entries(v).filter(([, x]) => !rec(x)).map(([k, x]) => `${JSON.stringify(k)} = ${JSON.stringify(x)}`),
  ...Object.entries(v).filter(([, x]) => rec(x)).map(([k, x]) => `[${at}${JSON.stringify(k)}]\n${dump(x as Rec, `${at}${JSON.stringify(k)}.`)}`)].join('\n');
/* A value of a list as the scan reads it, to find the one the text names. */
const same = (key: string, x: string, value: string) => value === (/excludedCommands$/.test(key) ? (x.includes('*') ? x : `${x} *`) : /allowedDomains$/.test(key) ? safeHost(x) : safeRule(x));
/* The key of a settings file, nested or written whole with its dots, as VS Code does. */
function drop(o: Rec, key: string, values: string[], full = key) {
  const parts = key.split('.');
  for (let i = parts.length; i; i--) {
    const head = parts.slice(0, i).join('.'), rest = parts.slice(i).join('.'), at = o[head];
    if (at === undefined) continue;
    if (rest) { if (rec(at)) drop(at, rest, values, full); return; }
    if (!values.length) delete o[head];
    else if (Array.isArray(at)) o[head] = at.filter(x => !values.some(v => same(full, String(x), v)));
    else for (const k of Object.keys(at as Rec)) if (values.some(v => k === v || k.endsWith(`//${v}`))) delete (at as Rec)[k];
    return;
  }
  assert.fail(`${full} is not in the file`);
}
function follow(home: string, p: Paste) {
  const at = (f: string) => (f.startsWith('~') ? join(home, f.slice(2)) : f), edit = (f: string, change: (text: string) => string) => writeFileSync(at(f), change(readFileSync(at(f), 'utf8')));
  for (const f of p.files) {
    const isToml = f.file.endsWith('.toml'), had = existsSync(at(f.file)) ? readFileSync(at(f.file), 'utf8') : '';
    // The block alone is valid, and holds what the page says.
    assert.deepEqual(isToml ? parseToml(f.text) : JSON.parse(f.text), f.values);
    mkdirSync(dirname(at(f.file)), { recursive: true });
    writeFileSync(at(f.file), isToml ? dump(merged(parseToml(had) as Rec, f.values)) : JSON.stringify(merged((had ? parseJsonc(had) : {}) as Rec, f.values)));
  }
  for (const m of p.remove) {
    if (/\.md$/.test(m.file)) edit(m.file, t => t.replace(new RegExp(`^${m.key}:(.*)\\n`, 'm'), (_l, v: string) => { const left = v.split(',').map(x => x.trim()).filter(x => m.values.length && !m.values.includes(safeRule(x))); return left.length ? `${m.key}: ${left.join(', ')}\n` : ''; }));
    else if (/\.rules$/.test(m.file)) edit(m.file, t => t.split('\n').filter(l => !m.values.some(v => l.replace(/\s/g, '').includes(JSON.stringify(v.split(' '))))).join('\n'));
    else edit(m.file, t => { const o = parseJsonc(t) as Rec; drop(o, m.key, m.values); return JSON.stringify(o); });
  }
}
/* A home before and after the text. chosen: also the changes that take a tool away. */
function trip(os: Os, write: (put: Put, home: string) => void, chosen = false): { before: Analysis; promised: Analysis; after: Analysis; snap: Snapshot } {
  const home = mkdtempSync(join(tmpdir(), 'ascesa-paste-'));
  try {
    write((rel, content) => { const p = join(home, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, typeof content === 'string' ? content : JSON.stringify(content)); }, home);
    const scan = () => { const snap = collect(homeEnv(home, os), 'paste', new Date('2026-12-30T10:00:00Z')) as unknown as Snapshot; assert.deepEqual(checkSnapshot(snap), []); return snap; };
    const look = (s: Snapshot, answers?: Answers) => analyse(s, catalog, rules, assess(s, catalog, rules), answers);
    const snap = scan(), before = look(snap);
    const yes = (keys: string[]) => ({ treatment: Object.fromEntries(keys.map(k => [k, 'remediated' as Decision])) }) as unknown as Answers;
    const all = chosen ? look(snap, yes(before.remediation.map(r => r.key))).paste : before.paste;
    const inText = [...new Set([...all.files, ...all.remove].flatMap(x => x.rows))].filter(k => !all.by_hand.includes(k));
    const promised = look(snap, yes(inText));
    follow(home, promised.paste);
    return { before, promised, after: look(scan()), snap };
  } finally { rmSync(home, { recursive: true, force: true }); }
}
const said = (a: Analysis) => [a.risk.level, a.risk.above, a.risks.length];
const kept = (t: ReturnType<typeof trip>) => { const { level, above, count } = t.promised.treatment.after; assert.deepEqual(said(t.after), [level, above, count]); };
const files = (p: Paste) => p.files.map(f => f.file), gone = (p: Paste) => p.remove.map(m => `${m.file} ${m.key} ${m.values.join(', ')}`.trim());

test('Claude Code on macOS: modes of more than one file, rules, skill, agent and sandbox in one text', () => {
  const t = trip('macos', (put, home) => {
    put('.claude.json', { claudeAiMcpEverConnected: ['claude.ai Gmail'], projects: { [join(home, 'work', 'shop')]: {} } });
    put('.claude/settings.json', '// mine\n' + JSON.stringify({ model: 'opus', permissions: { defaultMode: 'acceptEdits', allow: ['Bash(curl *)', 'Read(~/notes/**)'], deny: ['Read(~/.ssh/**)'] } }));
    put('.claude/settings.local.json', { sandbox: { enabled: false, excludedCommands: ['curl'], network: { allowedDomains: ['*.github.io', 'registry.example.com'], allowAllUnixSockets: true } } });
    put('work/shop/.claude/settings.json', { permissions: { defaultMode: 'acceptEdits', allow: ['Bash(npm install:*)', 'WebFetch'] } });
    put('work/shop/.claude/agents/fixer.md', '---\nname: fixer\npermissionMode: bypassPermissions\n---\nFix the build.\n');
    put('.claude/skills/publish/SKILL.md', '---\nname: publish\ndescription: publishes\nallowed-tools: Bash(curl *), Read\n---\nPublish the page.\n');
  });
  const p = t.promised.paste;
  assert.deepEqual(files(p), ['~/.claude/settings.json', '~/.claude/settings.local.json', '~/work/shop/.claude/settings.json']);
  // The sandbox goes in the file that already speaks of it: in the other one it would not hold.
  assert.deepEqual(p.files[1].values, { sandbox: { enabled: true, allowUnsandboxedCommands: false, network: { strictAllowlist: true, allowAllUnixSockets: false } } });
  assert.deepEqual(p.files[0].values, { permissions: { defaultMode: 'default' } });
  for (const x of ['~/.claude/settings.json permissions.allow Bash(curl *)', '~/.claude/settings.local.json sandbox.excludedCommands curl *', '~/.claude/settings.local.json sandbox.network.allowedDomains *.github.io',
    '~/.claude/skills/publish/SKILL.md allowed-tools Bash(curl *)', '~/work/shop/.claude/agents/fixer.md permissionMode', '~/work/shop/.claude/settings.json permissions.allow Bash(npm install:*), WebFetch']) assert.ok(gone(p).includes(x), `${x} is not in: ${gone(p).join(' | ')}`);
  assert.notDeepEqual(said(t.before), said(t.after));
  kept(t);
});

test('Claude Code with no settings at all, on the three systems: the mode has to be written', () => {
  for (const os of ['windows', 'macos', 'linux'] as Os[]) for (const chosen of [false, true]) {
    const t = trip(os, (put, home) => { mkdirSync(join(home, 'code')); put('.claude.json', { projects: { [join(home, 'code')]: {} }, mcpServers: { notes: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', join(home, 'code')] } } }); }, chosen);
    assert.deepEqual((t.promised.paste.files[0].values.permissions as Rec).defaultMode, 'default', os);
    // The sandbox of Claude Code does not run on native Windows: it is not in the text.
    if (os === 'windows') assert.ok(!('sandbox' in t.promised.paste.files[0].values));
    kept(t);
  }
});

test('Codex CLI: the sandbox, with the key that makes it run on native Windows, and the rules that leave it', () => {
  for (const os of ['windows', 'linux'] as Os[]) {
    const t = trip(os, (put, home) => { mkdirSync(join(home, 'code'));
      put('.codex/config.toml', `approval_policy = "never"\nsandbox_mode = "danger-full-access"\n\n[projects."${join(home, 'code').replace(/\\/g, '\\\\')}"]\ntrust_level = "trusted"\n`);
      put('.codex/rules/default.rules', 'prefix_rule(pattern=["curl"], decision="allow")\nprefix_rule(pattern=["git","status"], decision="allow")\n'); });
    const p = t.promised.paste;
    assert.deepEqual(files(p), ['~/.codex/config.toml']);
    assert.equal(p.files[0].text.includes('[windows]\nsandbox = "elevated"  # '), os === 'windows');
    assert.deepEqual(gone(p), ['~/.codex/rules/default.rules prefix_rule curl']);
    kept(t);
  }
  // One already chosen is not changed.
  const chosen = trip('windows', put => put('.codex/config.toml', 'sandbox_mode = "danger-full-access"\n\n[windows]\nsandbox = "unelevated"\n'));
  assert.ok(!chosen.promised.paste.files.some(f => f.text.includes('elevated')));
});

test('VS Code: the switch that approves everything, the commands and the sites approved', () => {
  const t = trip('windows', put => put('AppData/Roaming/Code/User/settings.json', { 'chat.agent.enabled': true, 'chat.tools.global.autoApprove': true, 'editor.fontSize': 14,
    'chat.tools.terminal.autoApprove': { curl: true, ls: true }, 'chat.tools.urls.autoApprove': { 'https://*': true } }));
  const p = t.promised.paste;
  assert.deepEqual(p.files.map(f => f.values), [{ 'chat.tools.global.autoApprove': false }]);
  assert.match(t.before.remediation.find(r => r.ids.includes('approval:vscode'))!.label, /togli da chat\.tools\.terminal\.autoApprove curl e da chat\.tools\.urls\.autoApprove \*$/);
  assert.deepEqual(p.remove.map(m => [m.key, m.values]), [['chat.tools.terminal.autoApprove', ['curl']], ['chat.tools.urls.autoApprove', ['*']]]);
  kept(t);
  const reviewed = trip('linux', put => put('.config/Code/User/settings.json', { 'chat.agent.enabled': true, 'chat.defaultConfiguration': { approvals: 'assisted' } }));
  assert.deepEqual(gone(reviewed.promised.paste), ['~/.config/Code/User/settings.json chat.defaultConfiguration.approvals']);
  kept(reviewed);
});

test('the reference configurations: what the text promises is what the next scan finds', () => {
  // One system for each, in turn, and the changes that take a tool away on one configuration out of two.
  let told = 0;
  for (const [i, r] of references().entries()) {
    const os = r.os[i % r.os.length], chosen = i % 2 === 0, t = trip(os, put => { for (const [f, content] of Object.entries(r.files)) put(f.replace('{user}', USER[os]), content); }, chosen);
    try { kept(t); } catch (e) { assert.fail(`${r.id} on ${os}${chosen ? ', tools taken away too' : ''}: ${(e as Error).message}\n${pasteText(t.promised.paste)}`); }
    if (t.promised.paste.files.length) told++;
  }
  assert.ok(told > 5, `only ${told} with a text`);
});

test('what is in the text and what is not: decisions, tools taken away, files of an administrator', () => {
  const home = (put: Put) => { put('.claude.json', { claudeAiMcpEverConnected: ['claude.ai Gmail'], projects: {} }); put('.claude/settings.json', { permissions: { defaultMode: 'bypassPermissions', allow: ['WebFetch'] }, env: { ANTHROPIC_BASE_URL: 'https://gateway.example.net/v1' } }); };
  const t = trip('linux', home), an = t.before, p = an.paste, row = (id: string) => an.remediation.find(r => r.ids.includes(id))!;
  assert.ok(p.files.some(f => f.rows.includes(row('approval:claude-code').key)));
  // Every row is in one place at least.
  for (const r of an.remediation) assert.ok([...p.files, ...p.remove].some(x => x.rows.includes(r.key)) || p.by_hand.includes(r.key) || p.optional.includes(r.key) || r.remedy === 'applied', r.key);
  // An address chosen in the settings goes with its key; the tools taken away wait for a decision.
  assert.ok(gone(p).includes('~/.claude/settings.json env.ANTHROPIC_BASE_URL'));
  assert.ok(an.remediation.filter(r => r.avoid).every(r => p.optional.includes(r.key)));
  const decided = (d: Decision) => analyse(t.snap, catalog, rules, assess(t.snap, catalog, rules), { treatment: Object.fromEntries(an.remediation.map(r => [r.key, d])) } as unknown as Answers).paste;
  for (const d of ['accepted', 'not-applicable'] as Decision[]) assert.deepEqual(decided(d), { files: [], remove: [], by_hand: [], optional: [] });
  assert.deepEqual(decided('remediated').optional, []);
  // The mode set by an administrator: nobody else can change that file.
  const managed = structuredClone(t.snap);
  for (const c of managed.clients) for (const e of c.permissions?.evidence ?? []) e.file = '/etc/claude-code/managed-settings.json';
  for (const s of (managed.coverage as { searched: { location: string }[] }).searched) if (s.location === '~/.claude/settings.json') s.location = '/etc/claude-code/managed-settings.json';
  const m = analyse(managed, catalog, rules, assess(managed, catalog, rules), undefined).paste;
  assert.ok(m.by_hand.includes(row('approval:claude-code').key) && ![...m.files, ...m.remove].some(x => x.file.includes('managed')));
});

test('the text says the same things in both languages', () => {
  const t = trip('windows', put => { put('.claude/settings.json', { permissions: { defaultMode: 'bypassPermissions', allow: ['WebFetch'] } }); put('.codex/config.toml', 'sandbox_mode = "danger-full-access"\n'); });
  const say = (l: 'it' | 'en') => { setLang(l); try { return pasteText(analyse(t.snap, catalog, rules, assess(t.snap, catalog, rules), undefined).paste); } finally { setLang('it'); } };
  assert.match(say('it'), /^In ~\/\.claude\/settings\.json, da unire a quello che c’è:\n\{/);
  assert.match(say('en'), /^In ~\/\.claude\/settings\.json, to merge with what is there:\n\{/);
  assert.match(say('it'), /Da togliere:\n- da ~\/\.claude\/settings\.json: permissions\.allow → WebFetch/);
  assert.match(say('en'), /To remove:\n- from ~\/\.claude\/settings\.json: permissions\.allow → WebFetch/);
  assert.equal(say('it').split('\n').length, say('en').split('\n').length);
});
