/* ASCESA reads and never calls: no network from the collector, the engine, the report or the command, and no folder of
   another computer opened because a configuration names it. Checked on the sources and on a scan. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { homeEnv } from '../conformance/levels.ts';
import { root } from '../engine/load.ts';
import { isDir, isFile, list, onNetwork, ownHome } from './util.ts';

const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
// What a person runs: everything but the tests and the tools of who develops ASCESA.
const sources = walk(join(root, 'src')).filter(f => /\.(ts|js)$/.test(f) && !/\.test\.ts$/.test(f) && !/[\\/]src[\\/]tools[\\/]/.test(f)).map(f => ({ f: relative(root, f).replace(/\\/g, '/'), text: fs.readFileSync(f, 'utf8') }));

test('no source can call the network or start a program, apart from opening the report', () => {
  const allowed = new Set(['node:fs', 'node:path', 'node:os', 'node:crypto', 'node:url', 'node:zlib', 'node:module', 'ajv', 'ajv/dist/2020.js', 'yaml']);
  assert.ok(sources.length > 40, `${sources.length} sources`);
  for (const { f, text } of sources) {
    for (const m of text.matchAll(/(?:^import\s[^;]*?from\s*|^import\s*|\bimport\()'([^']+)'/gm)) {
      const from = m[1];
      if (from.startsWith('.') || allowed.has(from) || (from === 'node:child_process' && f === 'src/cli/scan.ts')) continue;
      assert.fail(`${f} imports ${from}`);
    }
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const re of [/(?<![.\w'"`(])fetch\(/, /\bnew (?:XMLHttpRequest|WebSocket|EventSource)\b/, /\bsendBeacon\(/, /\brequire\(/, /\bimport\((?!'\.\/)/]) assert.ok(!re.test(code), `${f}: ${re}`);
  }
  // The one program started is the one that opens the page that was just written.
  const scan = sources.find(x => x.f === 'src/cli/scan.ts')!.text;
  assert.equal(scan.match(/\bspawn\w*\(/g)!.length, 1);
});

test('the workflows run fixed versions of the actions, with no more than they need', () => {
  const dir = join(root, '.github', 'workflows');
  for (const f of fs.readdirSync(dir)) {
    const text = fs.readFileSync(join(dir, f), 'utf8').replace(/\r/g, ''), uses = [...text.matchAll(/^\s*-?\s*uses:\s*(\S+)(.*)$/gm)];
    assert.ok(uses.length, f);
    for (const m of uses) assert.match(m[1] + m[2], /^[\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `${f}: ${m[1]}`);
    assert.match(text, /^permissions:\n  contents: read$/m, f);
    assert.ok(!/pull_request_target|secrets\./.test(text), f);
  }
});

test('the pages forbid any connection', () => {
  for (const f of ['src/report/render.ts', 'src/cli/aggregate.ts']) assert.match(sources.find(x => x.f === f)!.text, /Content-Security-Policy" content="default-src 'none'/, f);
});

test('the collector touches the disk only through its own functions', () => {
  for (const { f, text } of sources.filter(x => x.f.startsWith('src/collect/') && !['src/collect/util.ts', 'src/collect/collect.ts'].includes(x.f))) assert.ok(!/from 'node:fs'/.test(text), f);
  // collect.ts: the salt in the output folder and its own schemas.
  assert.equal(sources.find(x => x.f === 'src/collect/collect.ts')!.text.match(/\b(?:readFileSync|writeFileSync|mkdirSync|existsSync)\(/g)!.length, 5);
});

test('a network path is recognised, and is not there for the functions that read', { skip: process.platform !== 'win32' }, () => {
  ownHome('C:/Users/x');
  for (const p of ['\\\\server\\share', '//server/share/a.md', '\\\\localhost\\c$\\Windows', '\\\\wsl.localhost\\Ubuntu\\home\\x', '\\\\?\\UNC\\server\\share']) {
    assert.ok(onNetwork(p), p);
    assert.deepEqual([isDir(p), isFile(p), list(p)], [false, false, []], p);
  }
  for (const p of ['C:\\Users\\x', '/c/Users', '\\\\?\\C:\\Users\\x', 'relative\\x']) assert.ok(!onNetwork(p), p);
  ownHome('\\\\files\\home\\x');
  assert.ok(!onNetwork('\\\\files\\home\\x\\.claude\\settings.json') && onNetwork('\\\\files\\home\\xavier') && onNetwork('\\\\other\\x'));
});

/* An instruction file of a repository cloned from someone else can name a folder of their computer: opening it would send
   them the sign-in of the user. Every function that reads the disk is watched during a scan full of such names. */
test('no scan opens a network path, whoever wrote it', { skip: process.platform !== 'win32' }, async () => {
  const home = fs.mkdtempSync(join(tmpdir(), 'ascesa-net-')), p = join(home, 'work', 'shop'), far = '\\\\ascesa.invalid\\share';
  const put = (rel: string, v: unknown) => { const f = join(home, rel); fs.mkdirSync(dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); };
  const servers = { files: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', `${far}\\files`, '//ascesa.invalid/other'] }, own: { command: `${far}\\bin\\server.exe`, args: ['-c', `${far}\\conf.json`] }, node: { command: 'node', args: [`${far}\\node_modules\\some-mcp\\index.js`] } };
  put('.claude.json', { projects: { [p]: { mcpServers: servers }, [`${far}\\project`]: {}, '//ascesa.invalid/project2': {} }, mcpServers: servers });
  put('.claude/settings.json', { permissions: { defaultMode: 'default', additionalDirectories: [`${far}\\extra`], allow: [`Read(${far}\\**)`] }, hooks: { Stop: [{ hooks: [{ type: 'command', command: `powershell -File ${far}\\hook.ps1` }] }] }, statusLine: { type: 'command', command: `${far}\\status.cmd` }, enabledPlugins: { 'x@y': true }, sandbox: { enabled: true, filesystem: { allowWrite: [far] } } });
  put('.claude/plugins/installed_plugins.json', { plugins: { 'x@y': [{ installPath: `${far}\\plugin` }] } });
  put('work/shop/CLAUDE.md', `See @${far}\\notes.md and @//ascesa.invalid/more.md\nWork in \`${far}\\data\` and ${far}\\else.\n`);
  put('work/shop/.claude/agents/a.md', `---\nname: a\n---\nRead \`${far}\\in\`.\n`);
  put('.codex/config.toml', `sandbox_mode = "workspace-write"\n[sandbox_workspace_write]\nwritable_roots = ['${far}\\root']\n[projects.'${far}\\cx']\ntrust_level = "trusted"\n`);
  put('AppData/Roaming/Code/User/settings.json', { 'chat.agent.enabled': true });
  put('AppData/Roaming/Code/User/workspaceStorage/a/workspace.json', { folder: 'file://ascesa.invalid/share/code' });
  put('AppData/Roaming/Claude/claude_desktop_config.json', { mcpServers: servers, preferences: { routineFolderGrants: { r: { folders: [`${far}\\granted`] } } } });
  const asked: string[] = [], real: Record<string, unknown> = {}, api = fs as unknown as Record<string, unknown>;
  for (const k of ['readFileSync', 'statSync', 'lstatSync', 'existsSync', 'readdirSync', 'openSync', 'opendirSync', 'accessSync', 'realpathSync', 'readlinkSync']) {
    const f = api[k] as (...a: unknown[]) => unknown;
    real[k] = f;
    api[k] = (path: unknown, ...a: unknown[]) => { if (/^[\\/]{2}(?![?.])/.test(String(path))) { asked.push(`${k} ${path}`); throw new Error('network'); } return f(path, ...a); };
  }
  syncBuiltinESMExports();
  try {
    const { checkSnapshot, collect } = await import('./collect.ts');
    const snap = collect(homeEnv(home, 'windows'), 'net', new Date('2026-12-29T10:00:00Z')) as { coverage: { searched: { location: string; status: string; detail?: string }[] }; clients: { id: string; working_folders?: string[] }[] };
    assert.deepEqual(asked, []);
    assert.deepEqual(checkSnapshot(snap as never), []);
    const said = snap.coverage.searched.filter(x => x.detail === 'network folder, not looked into');
    assert.ok(said.length >= 5 && said.every(x => x.status === 'skipped'), JSON.stringify(said));
    // The platform works there all the same: the folder is known, not what it holds.
    assert.ok(snap.clients.find(c => c.id === 'claude-code')!.working_folders!.includes('//ascesa.invalid/share/project'));
  } finally {
    Object.assign(api, real); syncBuiltinESMExports();
    fs.rmSync(home, { recursive: true, force: true });
  }
});
