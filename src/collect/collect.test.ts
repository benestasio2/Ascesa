/* Collector tests on a fictitious home folder built in a temporary directory. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkSnapshot, collect } from './collect.ts';
import type { Env } from './util.ts';
import { assess } from '../engine/engine.ts';
import { loadCatalog, loadRules } from '../engine/load.ts';
import type { Snapshot } from '../engine/types.ts';

const SECRET_VALUE = 'ghp_FAKE_VALUE_THAT_MUST_NOT_LEAK';

function fakeHome() {
  const home = mkdtempSync(join(tmpdir(), 'ascesa-home-'));
  const put = (rel: string, content: unknown) => {
    const p = join(home, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  };
  const project = join(home, 'work', 'shop');
  put('.claude/settings.json', '// user settings\n' + JSON.stringify({
    permissions: { deny: ['Read(~/.ssh/**)'] },
    sandbox: { enabled: false, filesystem: { allowRead: [join(home, 'work')] } },
    env: { MY_API_TOKEN: 'not-kept', THEME: 'dark' },
  }));
  put('.claude.json', {
    oauthAccount: { emailAddress: 'someone@example.com' },
    claudeAiMcpEverConnected: ['claude.ai Gmail'],
    projects: { [project]: { mcpServers: { github: { command: 'docker', args: ['run', '-i', '--rm', '-e', 'GITHUB_PERSONAL_ACCESS_TOKEN', 'ghcr.io/github/github-mcp-server'], env: { GITHUB_PERSONAL_ACCESS_TOKEN: SECRET_VALUE } } } } },
  });
  put('work/shop/CLAUDE.md', '# Shop\nNotes live in `../../vault`.\nWhen the user writes "Scout, ..." read `agents/Scout/Scout.md` first.\nRoutine "Nightly sync" (trig_fake02).\n');
  put('work/shop/.mcp.json', { mcpServers: { unapproved: { command: 'npx', args: ['-y', 'some-server'] } } });
  put('work/shop/.claude/agents/reviewer.md', '---\nname: reviewer\ntools: Read, Grep\n---\nReview code.\n');
  put('vault/note.md', 'hello');
  // Agents kept as notes: one called from the instructions, one run only by a cloud routine, a folder that is not an agent.
  put('vault/agents/Scout/Scout.md', '# Scout');
  put('vault/agents/Nightly/Nightly.md', '# Nightly');
  put('vault/agents/Archive/readme.md', 'not an agent');
  put('vault/agents/team.csv', 'id,name,folder,routine\nscout,Scout,agents/Scout,\nnightly,Nightly,agents/Nightly,Nightly sync\n');
  put('AppData/Roaming/Claude/claude_desktop_config.json', {
    mcpServers: {},
    preferences: { coworkWebSearchEnabled: true, routineFolderGrants: { trig_fake01: { orgUuid: 'x', accountUuid: 'y', folders: [join(home, 'vault')] } } },
  });
  const env: Env = { home, os: 'windows', appData: join(home, 'AppData', 'Roaming'), localAppData: join(home, 'AppData', 'Local'), programData: join(home, 'ProgramData'), programFiles: join(home, 'Program Files') };
  return { home, env };
}

test('collector: schema-valid snapshot, no secret values, no home path', () => {
  const { home, env } = fakeHome();
  try {
    const snap = collect(env, 'test-salt', new Date('2026-11-12T10:00:00Z'));
    assert.deepEqual(checkSnapshot(snap), []);
    const text = JSON.stringify(snap);
    assert.ok(!text.includes(SECRET_VALUE) && !text.includes('not-kept'), 'secret value leaked');
    assert.ok(!text.includes('someone@example.com'), 'email leaked');
    assert.ok(!text.toLowerCase().includes(home.replace(/\\/g, '/').toLowerCase()) && !text.includes(home), 'home path leaked');
    const s = snap as unknown as Snapshot & { clients: Record<string, unknown>[] };
    const cc = s.clients.find(c => c.id === 'claude-code')!;
    assert.deepEqual(cc.sandbox, { present: true, enabled: false, filesystem: { allow_read: ['~/work'] }, network: { restricted: false } });
    // No file sets the mode: the one the platform starts with, and the report can say so.
    assert.deepEqual([(cc.permissions as { mode: string }).mode, (cc.permissions as { mode_source: string }).mode_source], ['filtered', 'default']);
    assert.deepEqual(s.mcp_servers!.map(m => [m.name, m.package]), [['github', 'ghcr.io/github/github-mcp-server']]);
    assert.deepEqual(s.secrets!.map(x => x.name).sort(), ['GITHUB_PERSONAL_ACCESS_TOKEN', 'MY_API_TOKEN']);
    assert.deepEqual(s.agents!.map(a => [a.name, a.client, a.runs_on ?? null]),
      [['reviewer', 'claude-code', null], ['Nightly', 'claude-account', ['cloud-routine']], ['Scout', 'claude-code', ['local']]]);
    assert.ok(s.clients.some(c => c.id === 'claude-account'));
    assert.ok(s.instructions!.some(i => i.mentions?.includes('~/vault')));
    assert.deepEqual(s.grants!.map(g => [g.grantee.kind, g.folders]), [['routine', ['~/vault']]]);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('Claude Desktop Store build: the virtualised configuration wins, the %APPDATA% one is reported as not used', () => {
  const { home, env } = fakeHome();
  const put = (rel: string, content: unknown) => { const p = join(home, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, JSON.stringify(content)); };
  try {
    put('AppData/Local/Packages/Claude_fake123/LocalCache/Roaming/Claude/claude_desktop_config.json', { mcpServers: { fetch: { command: 'uvx', args: ['mcp-server-fetch'] } }, preferences: {} });
    const snap = collect(env, 'test-salt', new Date('2026-11-12T10:00:00Z')) as unknown as Omit<Snapshot, 'clients' | 'coverage'> & { clients: { id: string; config_files?: string[]; features?: Record<string, unknown> }[]; coverage: { searched: { location: string; status: string; detail?: string }[] } };
    assert.deepEqual(checkSnapshot(snap), []);
    const cd = snap.clients.find(c => c.id === 'claude-desktop')!;
    assert.deepEqual(cd.config_files, ['~/AppData/Local/Packages/Claude_fake123/LocalCache/Roaming/Claude/claude_desktop_config.json']);
    assert.equal(cd.features!.web_search, null, 'preferences of the unused %APPDATA% file are ignored');
    assert.deepEqual(snap.mcp_servers!.filter(m => m.client === 'claude-desktop').map(m => m.name), ['fetch']);
    const skipped = snap.coverage.searched.find(x => x.status === 'skipped' && /Roaming[\\/]Claude[\\/]claude_desktop_config\.json$/.test(x.location) && !x.location.includes('Packages'));
    assert.ok(skipped && /not read by the app/.test(skipped.detail ?? ''), 'unused file listed in the coverage');
    assert.equal(snap.grants?.length ?? 0, 0, 'folder grants of the unused file are ignored');
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('1.8 regression: platform versions read where installed; the user name never in the snapshot', () => {
  const { home, env } = fakeHome();
  const put = (rel: string, content: unknown) => { const p = join(home, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, JSON.stringify(content)); };
  try {
    mkdirSync(join(home, '.local', 'share', 'claude', 'versions', '2.0.9'), { recursive: true });
    mkdirSync(join(home, '.local', 'share', 'claude', 'versions', '2.0.14'), { recursive: true });
    mkdirSync(join(home, 'AppData', 'Local', 'AnthropicClaude', 'app-1.0.734'), { recursive: true });
    // Permission rules and project folders in the forms Claude Code writes them, with the home folder inside: an absolute
    // path starts with two slashes, //c/Users/name on Windows and //home/name elsewhere.
    const fwd = home.replace(/\\/g, '/'), full = /^[A-Za-z]:/.test(fwd) ? `//${fwd[0].toLowerCase()}${fwd.slice(2)}` : `/${fwd}`;
    put('.claude/settings.local.json', { permissions: { deny: [`Read(${full}/secrets/**)`, `Read(${fwd.replace(/[:/]/g, '-')}/x)`] } });
    const snap = collect(env, 'test-salt', new Date('2026-11-12T10:00:00Z')) as unknown as Snapshot & { clients: { id: string; version?: string }[] };
    assert.equal(snap.clients.find(c => c.id === 'claude-code')!.version, '2.0.14', 'highest version, numerically');
    assert.equal(snap.clients.find(c => c.id === 'claude-desktop')!.version, '1.0.734');
    const text = JSON.stringify(snap), user = home.split(/[\\/]/).pop()!;
    assert.ok(!text.includes(user), 'no trace of the home folder name');
    assert.ok(snap.clients.find(c => c.id === 'claude-code')!.permissions!.deny!.includes('Read(~/secrets/**)'), 'the home folder as ~');
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('2.2 and 2.4 regression: package versions, pinning and automatic MCP approvals are read', () => {
  const { home, env } = fakeHome();
  const put = (rel: string, content: unknown) => { const p = join(home, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, JSON.stringify(content)); };
  try {
    put('.claude/settings.local.json', { enableAllProjectMcpServers: true, permissions: { allow: ['mcp__github', 'mcp__files__*', 'mcp__files__read_one', 'Read'] } });
    put('.cursor/mcp.json', { mcpServers: {
      fixed: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem@0.6.2', '/tmp'] },
      loose: { command: 'npx', args: ['-y', 'mcp-obsidian'] },
      image: { command: 'docker', args: ['run', '-i', 'ghcr.io/github/github-mcp-server:latest'] },
      local: { command: 'node', args: ['server.js'] } } });
    const snap = collect(env, 'test-salt', new Date('2026-11-12T10:00:00Z')) as unknown as Snapshot;
    assert.deepEqual(checkSnapshot(snap), []);
    const by = Object.fromEntries(snap.mcp_servers!.filter(m => m.client === 'cursor').map(m => [m.name, [m.version ?? null, m.pinned ?? null]]));
    assert.deepEqual(by, { fixed: ['0.6.2', true], loose: [null, false], image: [null, false], local: [null, null] });
    const auto = snap.clients.find(c => c.id === 'claude-code')!.auto_approved_mcp!.map(e => `${e.key}=${e.value}`).sort();
    assert.deepEqual(auto, ['enableAllProjectMcpServers=true', 'permissions.allow=mcp__files__*', 'permissions.allow=mcp__github']);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('collector + engine: the planted exposures are found', () => {
  const { home, env } = fakeHome();
  try {
    const res = assess(collect(env, 'test-salt', new Date('2026-11-12T10:00:00Z')) as unknown as Snapshot, loadCatalog(), loadRules());
    const got = res.findings.map(f => `${f.rule}:${f.agent}`);
    assert.ok(got.includes('R1:claude-code'), 'trifecta with disabled sandbox');
    assert.ok(got.includes('R6:claude-code'), 'instructions in a folder granted to a routine');
    assert.ok(got.includes('R7:claude-code'), 'token reachable');
    assert.ok(got.some(g => g.startsWith('R6:ag-nightly')), 'routine instructions writable by the exposed local client');
    // Scout's note is still contaminable through the routine grant on the vault, but not because of its own client.
    const scout = res.findings.find(f => f.rule === 'R6' && f.agent === 'ag-scout');
    assert.ok(scout && !scout.evidence.includes('claude-code'), 'a local sub-agent rewritten by its own client is not a separate finding');
    assert.ok(!got.some(g => /^R[123]:ag-/.test(g)), 'sub-agents with the client tools do not repeat its findings');
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('regression: the same file read twice is one place checked (a project listed by two settings)', async () => {
  const { Coverage } = await import('./util.ts');
  const cov = new Coverage({ home: '/home/someone', os: 'linux' } as never);
  cov.log('claude-code', '/home/someone/work/CLAUDE.md', 'found');
  cov.log('claude-code', '/home/someone/work/CLAUDE.md', 'found');
  cov.log('claude-code', '/home/someone/work/.mcp.json', 'absent');
  assert.equal(cov.searched.length, 2);
});
