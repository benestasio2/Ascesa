/* What the collector reads of each platform, checked on fictitious homes: the mode with nothing written, the tools listed,
   the servers turned off, the sub-agents and the instruction files. The facts and their date are in docs/clients.md. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { homeEnv } from '../conformance/levels.ts';
import type { Os } from '../conformance/levels.ts';
import { assess } from '../engine/engine.ts';
import { loadCatalog, loadRules } from '../engine/load.ts';
import type { Client, Snapshot } from '../engine/types.ts';
import { checkSnapshot, collect } from './collect.ts';
import { commandsOf, prefixRules } from './desktop-and-others.ts';
import { launched, serverArguments, startUnread } from './launcher.ts';
import type { Env } from './util.ts';

const catalog = loadCatalog(), rules = loadRules();
type Put = (rel: string, content: unknown) => void;
/* A scan of a home written for the occasion. env: what changes in the environment, with the home folder at hand. */
function scan(write: (put: Put, home: string) => void, os: Os = 'windows', env: (home: string) => Partial<Env> = () => ({})): Snapshot & { clients: (Client & { config_files?: string[] })[] } {
  const home = mkdtempSync(join(tmpdir(), 'ascesa-plat-'));
  try {
    write((rel, content) => { const p = join(home, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, typeof content === 'string' ? content : JSON.stringify(content)); }, home);
    const snap = collect({ ...homeEnv(home, os), ...env(home) }, 'plat', new Date('2026-12-29T10:00:00Z'));
    assert.deepEqual(checkSnapshot(snap), []);
    return snap as never;
  } finally { rmSync(home, { recursive: true, force: true }); }
}
const cc = (s: Snapshot) => s.clients.find(c => c.id === 'claude-code')!;
const notes = (s: Snapshot) => (s.coverage as { searched: { detail?: string }[] }).searched.map(x => x.detail ?? '');
const installed = (put: Put, version: string) => put('AppData/Roaming/npm/node_modules/@anthropic-ai/claude-code/package.json', { version });

test('Claude Code with no mode written: the one its version starts with, and who set it', () => {
  const mode = (settings: unknown, version?: string) => { const c = cc(scan(put => { put('.claude/settings.json', settings); if (version) installed(put, version); })); return [c.permissions!.mode, c.permissions!.mode_source]; };
  assert.deepEqual(mode({}), ['filtered', 'default'], 'version not known: the most recent');
  assert.deepEqual(mode({}, '2.1.290'), ['filtered', 'default']);
  assert.deepEqual(mode({}, '2.1.200'), ['ask', 'default'], 'before auto mode');
  assert.deepEqual(mode({ disableAutoMode: 'disable' }), ['ask', 'default']);
  assert.deepEqual(mode({ permissions: { defaultMode: 'bypassPermissions', disableBypassPermissionsMode: 'disable' } }), ['ask', 'file']);
  assert.deepEqual(mode({ permissions: { defaultMode: 'dontAsk' } }), ['listed', 'file']);
  assert.deepEqual(mode({ permissions: { defaultMode: 'something-new' } }), ['unknown', 'file']);
  // auto and bypassPermissions in a file of a project have no effect; acceptEdits has.
  const inProject = (m: string) => scan((put, home) => { put('.claude.json', { projects: { [join(home, 'p')]: {} } }); put('.claude/settings.json', { permissions: { defaultMode: 'default' } }); put('p/.claude/settings.json', { permissions: { defaultMode: m } }); });
  assert.equal(cc(inProject('bypassPermissions')).permissions!.mode, 'ask');
  assert.ok(notes(inProject('bypassPermissions')).some(x => /has no effect in a project file/.test(x)));
  assert.equal(cc(inProject('acceptEdits')).permissions!.mode, 'accept-edits');
});

test('the built-in tools listed for Claude Code are the ones the catalog describes', () => {
  const names = catalog.filter(e => e.kind === 'builtin-tool' && e.match.client_kinds?.includes('claude-code')).flatMap(e => e.match.names ?? []);
  const listed = (os: Os, env = {}) => cc(scan(put => put('.claude/settings.json', { env }), os)).builtin_tools!;
  for (const t of listed('windows')) assert.ok(names.includes(t), `${t} is not in the catalog`);
  assert.ok(listed('windows').includes('PowerShell') && !listed('macos').includes('PowerShell') && listed('linux', { CLAUDE_CODE_USE_POWERSHELL_TOOL: '1' }).includes('PowerShell'));
  assert.ok(!listed('windows', { CLAUDE_CODE_USE_POWERSHELL_TOOL: '0' }).includes('PowerShell'));
});

test('servers and connectors turned off do not count, and the coverage says so', () => {
  const connectors = { claudeAiMcpEverConnected: ['claude.ai Gmail', 'claude.ai Slack'], mcpServers: { web: { command: 'uvx', args: ['mcp-server-fetch'] }, notes: { type: 'http', url: 'https://notes.example.com/mcp' } } };
  const read = (settings: unknown, state: Record<string, unknown> = {}) => { const s = scan((put, home) => { put('.claude/settings.json', settings); mkdirSync(join(home, 'p')); put('.claude.json', { ...connectors, projects: { [join(home, 'p')]: state } }); });
    return { servers: (s.mcp_servers ?? []).map(m => m.name).sort(), accounts: (cc(s).account_connectors ?? []).map(x => x.name), said: notes(s).filter(x => /turned off/.test(x)).length }; };
  assert.deepEqual(read({}), { servers: ['notes', 'web'], accounts: ['claude.ai Gmail', 'claude.ai Slack'], said: 0 });
  assert.deepEqual(read({ deniedMcpServers: [{ serverName: 'web' }, { serverUrl: 'https://notes.example.com/*' }, { serverName: 'claude.ai Gmail' }] }), { servers: [], accounts: ['claude.ai Slack'], said: 3 });
  assert.deepEqual(read({ deniedMcpServers: [{ serverCommand: ['uvx', 'mcp-server-fetch'] }] }).servers, ['notes']);
  assert.deepEqual(read({ disableClaudeAiConnectors: true }).accounts, []);
  assert.deepEqual(read({ env: { ENABLE_CLAUDEAI_MCP_SERVERS: 'false' } }).accounts, []);
  assert.deepEqual(read({}, { disabledMcpServers: ['web', 'claude.ai Slack'] }), { servers: ['notes'], accounts: ['claude.ai Gmail'], said: 2 });
});

test('sub-agents: tools taken away, a mode of their own, files in subfolders', () => {
  const s = scan(put => {
    put('.claude/settings.json', { permissions: { defaultMode: 'default' } });
    put('.claude/agents/team/reader.md', '---\nname: reader\ndisallowedTools: WebFetch, WebSearch, Bash, PowerShell, Monitor\n---\nReads.\n');
    put('.claude/agents/fixer.md', '---\nname: fixer\ntools: Read, WebFetch, Bash(git *)\npermissionMode: bypassPermissions\n---\nFixes.\n');
  });
  assert.deepEqual(s.agents!.map(a => [a.name, a.tools ?? null, a.denied_tools ?? null, a.permission_mode ?? null]), [['fixer', ['Read', 'WebFetch', 'Bash(git *)'], null, 'bypass'], ['reader', null, ['WebFetch', 'WebSearch', 'Bash', 'PowerShell', 'Monitor'], null]]);
  const res = assess(s, catalog, rules), of = (n: string) => res.agents.find(a => a.name === n)!;
  assert.deepEqual([of('reader').caps.includes('E'), of('reader').caps.includes('U'), of('reader').inherits], [false, false, false]);
  assert.deepEqual([of('fixer').approval.out, of('fixer').approval.act], ['no', 'no']);
  assert.ok(res.findings.some(f => f.rule === 'R13' && f.agent === of('fixer').id) && !res.findings.some(f => f.rule === 'R13' && f.agent === 'claude-code'));
});

/* Every place the documentation names, on a home where every platform is present and works in the same project. */
test('instruction files of every platform, each given to the platforms that read it', () => {
  const text = 'Notes for the agent.\n';
  const s = scan((put, home) => {
    const p = join(home, 'work', 'shop');
    put('.claude.json', { projects: { [p]: {} } }); put('.claude/settings.json', { autoMemoryEnabled: true });
    put('.codex/config.toml', `[projects.'${p}']\ntrust_level = "trusted"\n`);
    put('AppData/Roaming/Code/User/settings.json', { 'chat.agent.enabled': true });
    put('AppData/Roaming/Code/User/workspaceStorage/a/workspace.json', { folder: `file:///${p.replace(/\\/g, '/')}` });
    put('.cursor/mcp.json', { mcpServers: {} }); put('.gemini/settings.json', {}); put('.codeium/windsurf/mcp_config.json', { mcpServers: {} });
    for (const f of ['.claude/CLAUDE.md', '.claude/rules/style.md', '.claude/commands/deploy.md', '.claude/projects/x/memory/MEMORY.md', '.codex/AGENTS.md', '.gemini/GEMINI.md',
      'work/CLAUDE.md', 'work/shop/CLAUDE.md', 'work/shop/CLAUDE.local.md', 'work/shop/.claude/rules/db/sql.md', 'work/shop/.claude/commands/release.md', 'work/shop/AGENTS.md', 'work/shop/GEMINI.md',
      'work/shop/.github/copilot-instructions.md', 'work/shop/.github/instructions/tests.instructions.md', 'work/shop/.cursor/rules/base.mdc', 'work/shop/.cursorrules', 'work/shop/docs/more.md']) put(f, f === 'work/shop/CLAUDE.md' ? `${text}See @docs/more.md\n` : text);
  });
  const by = (c: string) => (s.instructions ?? []).filter(i => i.client === c).map(i => i.path!.replace('~/work/shop/', './')).sort();
  assert.deepEqual(by('claude-code'), ['./.claude/rules/db/sql.md', './CLAUDE.local.md', './CLAUDE.md', './docs/more.md', '~/.claude/CLAUDE.md', '~/.claude/projects/x/memory/MEMORY.md', '~/.claude/rules/style.md', '~/work/CLAUDE.md']);
  assert.deepEqual((s.skills ?? []).filter(k => k.client === 'claude-code').map(k => k.name), ['deploy', 'release'], 'commands are skills');
  assert.ok(by('codex-cli').includes('~/.codex/AGENTS.md') && by('codex-cli').includes('./AGENTS.md') && !by('codex-cli').includes('./CLAUDE.md'));
  for (const f of ['./.github/copilot-instructions.md', './.github/instructions/tests.instructions.md', './AGENTS.md']) assert.ok(by('vscode').includes(f), `VS Code reads ${f}: ${by('vscode').join(', ')}`);
  for (const f of ['./.cursor/rules/base.mdc', './.cursorrules', './AGENTS.md']) assert.ok(by('cursor').includes(f), `Cursor reads ${f}: ${by('cursor').join(', ')}`);
  for (const f of ['~/.gemini/GEMINI.md', './GEMINI.md']) assert.ok(by('gemini-cli').includes(f), `Gemini CLI reads ${f}: ${by('gemini-cli').join(', ')}`);
  assert.ok(!JSON.stringify(s).includes('Notes for the agent'), 'the text is never kept');
});

test('AGENTS.md is read by Claude Code only without a CLAUDE.md; a moved configuration folder is followed', () => {
  const agentsMd = (withClaude: boolean) => (scan((put, home) => { put('.claude.json', { projects: { [join(home, 'p')]: {} } }); put('p/AGENTS.md', 'x\n'); if (withClaude) put('p/CLAUDE.md', 'x\n'); }).instructions ?? []).map(i => i.path);
  assert.deepEqual(agentsMd(false), ['~/p/AGENTS.md']);
  assert.deepEqual(agentsMd(true), ['~/p/CLAUDE.md']);
  const moved = scan(put => { put('elsewhere/settings.json', { permissions: { defaultMode: 'plan' } }); put('elsewhere/CLAUDE.md', 'x\n'); put('.claude/settings.json', { permissions: { defaultMode: 'bypassPermissions' } }); }, 'linux', home => ({ claudeDir: join(home, 'elsewhere') }));
  assert.equal(cc(moved).permissions!.mode, 'plan');
  assert.deepEqual(moved.instructions!.map(i => i.path), ['~/elsewhere/CLAUDE.md']);
  const codex = scan(put => put('cx/config.toml', 'sandbox_mode = "danger-full-access"\n'), 'linux', home => ({ codexDir: join(home, 'cx') }));
  assert.equal(codex.clients.find(c => c.kind === 'codex-cli')!.sandbox!.enabled, false);
});

test('projects outside the home folder: the same names and dates are read there', () => {
  const out = mkdtempSync(join(tmpdir(), 'ascesa-out-'));
  try {
    mkdirSync(join(out, 'app', '.cursor'), { recursive: true });
    writeFileSync(join(out, 'app', '.env'), 'X=made-up'); writeFileSync(join(out, 'app', '.cursor', 'mcp.json'), JSON.stringify({ mcpServers: { web: { command: 'uvx', args: ['mcp-server-fetch'] } } }));
    const s = scan(put => { put('.claude.json', { projects: { [out]: {}, '\\\\server\\share\\old': {} } }); put('.claude/settings.json', {}); });
    const st = s.stores!.find(x => x.label === 'app')!;
    assert.deepEqual(st.credential_files, ['.env']);
    // Two backslashes are the name of another computer only on Windows.
    if (process.platform === 'win32') assert.ok(notes(s).includes('network folder, not looked into'));
    assert.ok(assess(s, catalog, rules).findings.some(f => f.rule === 'R23' && f.path.includes(st.id)));
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test('commands named by the approval lists of VS Code and by the rules of Codex', () => {
  const table: Record<string, string[]> = { 'git status': ['git status *'], '/^git (log|diff)\\b/': ['git diff *', 'git log *'], '/^git (status|show\\b.*)$/': ['git show *', 'git status'], '/^Get-ChildItem\\b/i': ['Get-ChildItem *'],
    '/git/': ['*'], '/^git(hub)?\\b/': ['*'], '/^(?:ls|cat)\\s+/': ['cat *', 'ls *'], '/^echo.*$/': ['echo*'], '/^\\.\\/scripts\\/check\\.sh$/': ['./scripts/check.sh'], '/.*/': ['*'] };
  for (const [key, want] of Object.entries(table)) assert.deepEqual(commandsOf(key), want, key);
  assert.deepEqual(prefixRules('prefix_rule(\n    pattern = ["git", ["fetch", "pull"]],\n    decision = "allow",\n    justification = "x (y)",\n)\n# prefix_rule(pattern=["rm"])\nprefix_rule(pattern=["rm"], decision="prompt")\nprefix_rule(pattern=["gh","pr","view"])\n'), ['git fetch', 'git pull', 'gh pr view']);
  // Turned off as a whole, the list of the terminal gives nothing.
  const vs = (more: object) => scan(put => put('AppData/Roaming/Code/User/settings.json', { 'chat.agent.enabled': true, 'chat.tools.terminal.autoApprove': { curl: true, rm: false }, ...more })).clients.find(c => c.id === 'vscode')!.permissions!;
  assert.deepEqual([vs({}).allow, vs({}).ask], [['runInTerminal(curl *)'], ['runInTerminal(rm *)']]);
  assert.equal(vs({ 'chat.tools.terminal.enableAutoApprove': false }).allow, undefined);
});

/* The start commands found in the documentation of servers and clients, on every system. */
test('the package of a server is read whatever starts it, and what cannot be read is said', () => {
  const read = (line: string) => { const [c, ...a] = line.split(' '), r = launched(c, a); return [r?.name ?? null, r?.version ?? null, r?.pinned ?? null]; };
  const table: Record<string, [string | null, string | null, boolean | null]> = {
    'npx -y @scope/server-a': ['@scope/server-a', null, false], 'npx -y @scope/server-a@1.2.3': ['@scope/server-a', '1.2.3', true], 'npx --yes --package=@scope/server-a server-a': ['@scope/server-a', null, false],
    'npm exec -y -- @scope/server-a@1.2.3': ['@scope/server-a', '1.2.3', true], 'npm x --package=server-a -- run-it': ['server-a', null, false], 'pnpm dlx server-a': ['server-a', null, false], 'pnpm --silent dlx server-a': ['server-a', null, false],
    'yarn dlx server-a': ['server-a', null, false], 'bunx server-a': ['server-a', null, false], 'bun x server-a@2.0.0': ['server-a', '2.0.0', true], 'deno run -A npm:@scope/server-a@1.0.0/cli': ['@scope/server-a', '1.0.0', true],
    'cmd /c npx -y server-a': ['server-a', null, false], 'cmd.exe /d /s /c npx.cmd -y server-a@1.0.0': ['server-a', '1.0.0', true], 'env -u HOME A=b npx -y server-a': ['server-a', null, false], 'op run --env-file=x -- npx -y server-a': ['server-a', null, false],
    'uvx server-b': ['server-b', null, false], 'uv tool run server-b==1.0.0': ['server-b', '1.0.0', true], 'uv --quiet tool run --from server-b run-it': ['server-b', null, false], 'uv run --with server-b server-b': ['server-b', null, false],
    'uv run --with server-b==1.0.0 --with other python -m server_b': ['server-b', '1.0.0', true], 'uv run --python 3.12 --with mcp server.py': [null, null, null], 'uv --directory /srv/app run app': [null, null, null], 'pipx run server-b': ['server-b', null, false],
    'python -m mcp_server_fetch': ['mcp-server-fetch', null, null], 'python3.12 -u -m mcp_server_git --repository x': ['mcp-server-git', null, null], 'py -3 -m mcp_server_time': ['mcp-server-time', null, null], 'python -m server': [null, null, null], 'python server.py': [null, null, null],
    'node C:/srv/node_modules/@scope/server-a/dist/index.js --x': ['@scope/server-a', null, null], 'node /srv/a/node_modules/x/node_modules/server-a/index.js': ['server-a', null, null], 'node node_modules/server-a/index.js': ['server-a', null, null], 'node ./index.js': [null, null, null],
    'docker run -i --rm mcp/time': ['mcp/time', null, false], 'docker run -i docker.io/mcp/time:latest': ['mcp/time', null, false], 'docker container run mcp/time:1.0.0': ['mcp/time', '1.0.0', true], 'podman run -i mcp/time': ['mcp/time', null, false],
  };
  for (const [line, want] of Object.entries(table)) assert.deepEqual(read(line), want, line);
  assert.equal(launched('sh', ['-c', 'npx -y server-a@1.0.0 --flag "a b"'])?.version, '1.0.0');
  // The folder of an installed copy is looked into only by its full path: a relative one starts from a place nobody knows.
  assert.deepEqual(['C:/srv/', '/srv/', '~/srv/', 'srv/', './', ''].map(at => launched('node', [`${at}node_modules/server-a/index.js`])?.dir), ['C:/srv/node_modules/server-a', '/srv/node_modules/server-a', '~/srv/node_modules/server-a', undefined, undefined, undefined]);
  assert.equal(launched('powershell', ['-NoProfile', '-Command', 'npx -y server-a'])?.name, 'server-a');
  // Read by nobody: said, not passed in silence.
  for (const [c, a] of [['sh', ['-c', 'cd /x && npx -y server-a']], ['bash', ['-lc', 'npx -y $PKG']], ['npx', ['-y', '--unknown']], ['docker', ['mcp', 'gateway', 'run']], ['docker', ['compose', 'run', 'x']], ['cmd', ['/c', 'start.bat & x']], ['uvx', []], ['deno', ['run', 'jsr:@a/b']], ['op', ['run', 'npx', 'x']]] as [string, string[]][]) {
    assert.equal(launched(c, a), undefined, `${c} ${a.join(' ')}`); assert.ok(startUnread(c, a), `${c} ${a.join(' ')}`);
  }
  for (const [c, a] of [['node', ['server.js']], ['python', ['server.py']], ['C:/tools/my-server.exe', []], ['uv', ['run', 'server.py']]] as [string, string[]][]) assert.ok(!startUnread(c, a), `${c} is the person's own program`);
});

test('an installed server: its version from its own folder, and the checks that need a package say when there is none', () => {
  const s = scan((put, home) => {
    put('srv/node_modules/@scope/server-a/package.json', { name: '@scope/server-a', version: '3.4.5' });
    put('.claude.json', { mcpServers: { a: { command: 'node', args: [join(home, 'srv', 'node_modules', '@scope', 'server-a', 'dist', 'index.js')] }, gateway: { command: 'docker', args: ['mcp', 'gateway', 'run'] }, mine: { command: 'node', args: ['server.js'] }, far: { type: 'http', url: 'https://mcp.example.com/mcp' } } });
  });
  const of = (n: string) => s.mcp_servers!.find(m => m.name === n)!;
  assert.deepEqual([of('a').package, of('a').version, of('a').pinned, of('gateway').start_unread, of('mine').start_unread], ['@scope/server-a', '3.4.5', undefined, true, undefined]);
  const res = assess(s, catalog, rules), out = (rule: string) => Object.fromEntries(res.controls.filter(c => c.rule === rule).map(c => [s.mcp_servers!.find(m => m.id === c.subject)?.name, c.outcome]));
  assert.deepEqual(out('R11'), { a: 'not-applicable', far: 'not-applicable', gateway: 'not-evaluated', mine: 'not-applicable' });
  assert.deepEqual(out('R16'), { a: 'passed', gateway: 'not-evaluated', mine: 'not-evaluated' });
  assert.deepEqual(out('R25'), { a: 'passed', gateway: 'not-evaluated', mine: 'not-evaluated' });
});

/* A server is given what it is told to work on, not the place of its own program: a script in a project would make the
   project look within its reach. */
test('the folders of a server: its arguments, not the ones of what starts it; of a container, what it mounts', () => {
  const own = (line: string) => { const [c, ...a] = line.split(' '); return serverArguments(c, a).join(' '); };
  const table: Record<string, string> = {
    'npx -y @scope/files /a /b': '/a /b', 'npx --prefix /p -y files /a': '/a', 'npx -y --package files run-files /a': '/a', 'cmd /c npx -y files C:/a': 'C:/a', 'npm exec -y files -- /a': '-- /a', 'pnpm dlx files /a': '/a', 'bun x files /a': '/a',
    'uvx --from /src files --root /a': '--root /a', 'uv --directory /src run server.py /a': '/a', 'uv run --directory /src python server.py /a': '/a', 'uv run --project /src python -m server /a': '/a', 'uv tool run files /a': '/a', 'pipx run files /a': '/a',
    'node /src/index.js /a': '/a', 'node --require /src/x.js /src/index.js --db=/a': '--db=/a', 'node C:/src/index.js': '', 'python /src/server.py /a': '/a', 'python -m server /a': '/a', 'python -u -m server /a': '/a', 'java -jar /src/x.jar /a': '/a', 'deno run -A /src/x.ts /a': '/a', 'bun run /src/x.ts /a': '/a',
    'docker run -i --rm -v /a:/data:ro --mount type=bind,src=/b,dst=/x -v cache:/c mcp/files /data': '/a /b cache', 'docker run --volume=C:/a:/data mcp/files /data': 'C:/a', 'docker mcp gateway run': '', '/bin/files /a --x': '/a --x',
  };
  for (const [line, want] of Object.entries(table)) assert.equal(own(line), want, line);
  const s = scan((put, home) => {
    const p = (x: string) => join(home, 'work', x);
    for (const x of ['tool-a', 'tool-b', 'data', 'mounted', 'root']) { put(`work/${x}/.git/config`, ''); put(`work/${x}/index.js`, ''); }
    put('.claude.json', { mcpServers: { a: { command: 'node', args: [join(p('tool-a'), 'index.js')] }, b: { command: 'node', args: [join(p('tool-b'), 'index.js'), p('data')] }, c: { command: 'docker', args: ['run', '-i', '-v', `${p('mounted')}:/data`, 'mcp/filesystem', '/data'] }, d: { command: 'uvx', args: ['files', `--root=${p('root')}`, '--token=/9f3Kq0ZxT1bVw8Lm2'] } } });
  });
  const of = (n: string) => s.mcp_servers!.find(m => m.name === n)!.allowed_paths;
  assert.deepEqual([of('a'), of('b'), of('c'), of('d')], [undefined, ['~/work/data'], ['~/work/mounted'], ['~/work/root']]);
  assert.ok(!(s.stores ?? []).some(x => /tool-|index\.js/.test(x.location)), 'the program of a server is not a space');
});
