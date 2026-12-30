/* No secret in any output (0.6.1). A fictitious home folder holds one fake secret in every place where a client file has
   free text; none of them may appear in the snapshot, in the pages, in the documents for an assistant, in SARIF or in
   the contribution. Two kinds of secret: one that looks generated, and a plain lower-case word, which no list of shapes
   would recognise. Then the same through the real command, on the files it writes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkSnapshot, collect } from './collect.ts';
import { cleanSnapshot } from './clean.ts';
import { launched } from './launcher.ts';
import { holdsCredential, maskCommand, ruleSecrets, safeHost, safeRule, startCommand } from './safe.ts';
import { argSecrets } from './util.ts';
import type { Env } from './util.ts';
import { ENGINE_VERSION, assess } from '../engine/engine.ts';
import { loadCatalog, loadRules, root } from '../engine/load.ts';
import type { Snapshot } from '../engine/types.ts';
import { aiDocument, buildReport } from '../report/build.ts';
import { sarif } from '../report/sarif.ts';

const letters = (n: number) => String.fromCharCode(97 + Math.floor(n / 26), 97 + (n % 26));
type Kind = 'generated' | 'word';

function secretHome(kind: Kind) {
  const home = mkdtempSync(join(tmpdir(), 'ascesa-segreti-'));
  const where = new Map<string, string>();
  // name: a place where a word is a name (a host, a tool), so only a generated text can be told from it.
  const C = (pos: string, name = false) => {
    const n = where.size, t = kind === 'generated' || name ? `Zq${n}canarino${n}x` : `parolasegreta${letters(n)}`;
    where.set(t, pos);
    return t;
  };
  const put = (rel: string, content: unknown) => { const p = join(home, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, typeof content === 'string' ? content : JSON.stringify(content, null, 2)); };
  const shop = join(home, 'lavoro', 'negozio');
  const pg = (pos: string) => `postgresql://utente:${C(pos)}@db.example.com:5432/clienti`;
  put('.claude.json', {
    oauthAccount: { emailAddress: `${C('account email')}@example.com`, organizationName: C('account organisation'), accountUuid: C('account id') },
    mcpServers: {
      npxarg: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-postgres', pg('npx, argument after the package')] },
      npxkey: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-github', '--api-key', C('npx, value of a credential option'), '--nota', C('npx, value of another option')] },
      dockertail: { command: 'docker', args: ['run', '-i', '--rm', '-e', `API_KEY=${C('docker -e')}`, 'mcp/postgres', pg('docker, argument after the image')] },
      dockertail2: { command: 'docker', args: ['run', '-i', '--rm', 'mcp/x', '--conn', `srv/${C('docker, option after the image')}`] },
      uvxfrom: { command: 'uvx', args: ['--from', `git+https://${C('uvx --from, token in the address')}@github.com/x/y`, 'srv'] },
      npxreg: { command: 'npx', args: ['--registry', `https://${C('npx --registry, host', true)}.example.com/`, '@acme/mcp'] },
      npxflag: { command: 'npx', args: ['--registry-token', C('npx, value of an unknown option', true), '@acme/altro'] },
      uvxpy: { command: 'uvx', args: ['--index-url', `https://u:${C('uvx --index-url, password in the address')}@pypi.example.com/simple`, 'mcp-server-fetch'] },
      http: { type: 'http', url: `https://mcp.example.com/${C('address, path')}/mcp?k=${C('address, parameter')}`, headers: { Authorization: `Bearer ${C('header Authorization')}`, 'X-Nota': C('header, plain name') } },
      hosted: { type: 'http', url: `https://${C('address, host', true)}.example.com/mcp` },
      envv: { command: 'node', args: ['srv.js', C('node, argument')], env: { API_KEY: C('env, credential name'), NOTA: C('env, plain name') } },
      oneline: { command: `env BRAVE_API_KEY=${C('whole line in command, variable')} npx -y @modelcontextprotocol/server-brave-search ${C('whole line in command, argument')}` },
      slash: { command: 'node', args: ['srv.js', '--password', `/${C('node, password that looks like a path')}`] },
      oneline2: { command: `npx -y @acme/tool --password=${C('whole line in command, option')}` },
    },
    projects: { [shop]: { hasTrustDialogAccepted: true, allowedTools: [`Bash(echo ${C('projects.allowedTools')})`], history: [{ display: C('projects.history') }], mcpServers: {} } },
  });
  put('.claude/settings.json', {
    permissions: {
      defaultMode: 'default',
      allow: [`Bash(curl -H "Authorization: Bearer ${C('allow, header')}" https://a.example.com:*)`, `Bash(PGPASSWORD=${C('allow, variable')} psql -h db.example.com:*)`, `Bash(mysql -u root -p${C('allow, attached to -p')}:*)`,
        `Bash(curl -u admin:${C('allow, user and password')} https://a.example.com/x)`, `Bash(psql ${pg('allow, address')})`, `Bash(gh auth login --with-token ${C('allow, option')})`, `Bash(echo ${C('allow, plain word')}:*)`,
        `PowerShell(Invoke-RestMethod -Uri https://a.example.com -Headers @{ key = "${C('allow, PowerShell')}" })`, `Monitor(tail -f x | grep ${C('allow, Monitor')})`,
        `WebFetch(domain:${C('allow, WebFetch domain', true)}.example.com)`, `WebFetch(https://a.example.com/?t=${C('allow, WebFetch address')})`, `Skill(rilascio ${C('allow, Skill')})`],
      deny: [`Bash(echo ${C('deny')}:*)`], ask: [`Bash(echo ${C('ask')}:*)`], additionalDirectories: [join(home, C('additionalDirectories', true))],
    },
    env: { MIA_CHIAVE_KEY: C('settings env, credential name'), SALUTO: C('settings env, plain name') },
    apiKeyHelper: `echo ${C('apiKeyHelper')}`, statusLine: { type: 'command', command: `TOKEN=${C('statusLine, variable')} sh stato.sh ${C('statusLine, argument')}` },
    hooks: { PostToolUse: [{ matcher: `Bash|${C('hook matcher', true)}`, hooks: [{ type: 'command', command: `curl -H "X-Key: ${C('hook command')}" https://log.example.com` }, { type: 'command', command: `LOG_TOKEN=${C('hook, variable first')} node log.js` }] }] },
    sandbox: { enabled: true, network: { allowedDomains: [`${C('sandbox domain', true)}.example.com`] } },
  });
  put('lavoro/negozio/.git/config', `[remote "origin"]\n\turl = https://utente:${C('git remote, password')}@parte@git.example.com/x/y.git\n`);
  put('lavoro/negozio/CLAUDE.md', `# Negozio\nPassword di prova: ${C('CLAUDE.md, text')}\n`);
  put('lavoro/negozio/.env', `CHIAVE=${C('.env, value')}\n`);
  put('lavoro/negozio/.claude/settings.local.json', { permissions: { allow: [`Bash(export TOKEN=${C('project allow')})`] }, env: { LOCAL_TOKEN: C('project env') } });
  put('lavoro/negozio/.claude/agents/rev.md', `---\nname: rev\ndescription: ${C('agent, description')}\ntools: Read, Bash(echo ${C('agent, tools')})\n---\nTesto ${C('agent, text')}\n`);
  put('lavoro/negozio/.claude/skills/s1/SKILL.md', `---\nname: s1\ndescription: ${C('skill, description')}\n---\nTesto ${C('skill, text')}\n`);
  put('lavoro/negozio/.mcp.json', { mcpServers: { inatt: { command: 'docker', args: ['run', '-i', 'mcp/postgres', pg('.mcp.json not approved')] } } });
  put('AppData/Roaming/Claude/claude_desktop_config.json', { mcpServers: { dpg: { command: 'docker', args: ['run', '-i', '--rm', 'mcp/postgres', pg('Claude Desktop')] } },
    preferences: { x: C('Claude Desktop, preference'), remoteToolsDeviceName: C('Claude Desktop, name of the device') } });
  put('.cursor/mcp.json', { mcpServers: { cpg: { command: 'docker', args: ['run', '-i', '--rm', 'mcp/postgres', pg('Cursor')] } } });
  put('.codeium/windsurf/mcp_config.json', { mcpServers: { w: { serverUrl: `https://w.example.com/${C('Windsurf, address')}/sse` } } });
  put('.codex/config.toml', `model = "x"\napproval_policy = "never"\nsandbox_mode = "danger-full-access"\n[mcp_servers.k]\ncommand = "docker"\nargs = ["run", "-i", "mcp/postgres", "${pg('Codex')}"]\n[mcp_servers.k.env]\nFOO_KEY = "${C('Codex, env')}"\n[shell_environment_policy.set]\nPIPPO = "${C('Codex, shell_environment_policy')}"\n`);
  put('.aws/credentials', `[default]\naws_access_key_id = ${C('AWS key id')}\naws_secret_access_key = ${C('AWS secret')}\n`);
  put('.npmrc', `//registry.npmjs.org/:_authToken=${C('.npmrc')}\n`);
  const env: Env = { home, os: 'windows', appData: join(home, 'AppData', 'Roaming'), localAppData: join(home, 'AppData', 'Local'), programData: join(home, 'ProgramData'), programFiles: join(home, 'Program Files') };
  return { home, env, where, done: () => rmSync(home, { recursive: true, force: true }) };
}
const leaks = (where: Map<string, string>, text: string) => [...where].filter(([t]) => text.toLowerCase().includes(t.toLowerCase())).map(([, pos]) => pos);

for (const kind of ['generated', 'word'] as Kind[]) {
  test(`0.6.1: no secret in any output, whatever its place (${kind === 'word' ? 'plain words' : 'generated texts'})`, () => {
    const x = secretHome(kind);
    try {
      const snap = collect(x.env, 'sale', new Date('2026-12-20T10:00:00Z')) as unknown as Snapshot;
      assert.deepEqual(checkSnapshot(snap), []);
      assert.ok(x.where.size >= 60, `${x.where.size} places`);
      assert.deepEqual(leaks(x.where, JSON.stringify(snap)), [], 'snapshot');
      const id = { salt: 'sale', username: 'mario' }, plain = buildReport(snap, undefined, undefined, {}, { env: 'abc' });
      const out: Record<string, string> = { page: plain.html, 'redacted page': buildReport(snap, undefined, id, {}, { env: 'abc' }).html, 'document for the assistant': aiDocument(snap, undefined, null),
        'anonymous document': aiDocument(snap, undefined, id), result: JSON.stringify(plain.res), assessment: JSON.stringify(plain.doc), sarif: JSON.stringify(sarif(plain.res, loadRules(), ENGINE_VERSION)) };
      assert.ok(plain.html.includes('id="contrib-data"'), 'the page carries the contribution');
      for (const [name, text] of Object.entries(out)) assert.deepEqual(leaks(x.where, text), [], name);
    } finally { x.done(); }
  });
}

test('0.6.1: the real command writes no secret in any file, and keeps the folder out of version control', () => {
  const x = secretHome('generated'), out = join(x.home, 'uscita');
  try {
    const env = { ...process.env, HOME: x.home, USERPROFILE: x.home, APPDATA: x.env.appData, LOCALAPPDATA: x.env.localAppData, ProgramData: x.env.programData, ProgramFiles: x.env.programFiles };
    const run = () => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(root, 'src', 'cli', 'main.ts'), 'scan', '--out', out, '--lang', 'it', '--no-open', '--summary'], { env, encoding: 'utf8' });
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    const files = readdirSync(out).filter(f => f !== '.salt');
    assert.ok(['snapshot.json', 'report.html', 'result.json', 'assessment.json', 'findings.sarif', 'prev.json', 'history.json', 'for-ai-assistant.md', 'for-ai-assistant-anonymous.md', 'summary.json'].every(f => files.includes(f)), files.join(', '));
    for (const f of files) assert.deepEqual(leaks(x.where, readFileSync(join(out, f), 'utf8')), [], f);
    assert.deepEqual(leaks(x.where, first.stdout + first.stderr), [], 'terminal');
    assert.match(readFileSync(join(out, '.gitignore'), 'utf8'), /^\*$/m);
    assert.doesNotMatch(first.stdout, /IMPORTANT/, 'nothing to warn about on a first scan');
    // Files left by 0.6.0: the next scan names what they may hold, never the value.
    const prev = JSON.parse(readFileSync(join(out, 'prev.json'), 'utf8'));
    writeFileSync(join(out, 'prev.json'), JSON.stringify({ ...prev, versions: { ...prev.versions, engine: '0.17.0' } }));
    const second = run();
    assert.match(second.stdout, /IMPORTANT[\s\S]*PGPASSWORD \(permissions\.allow\) in ~\/\.claude\/settings\.json/);
    assert.deepEqual(leaks(x.where, second.stdout), []);
  } finally { x.done(); }
});

test('0.6.1: a credential inside a permission rule is a finding with its name and file', () => {
  const x = secretHome('generated');
  try {
    const snap = collect(x.env, 'sale', new Date('2026-12-20T10:00:00Z')) as unknown as Snapshot;
    const names = snap.secrets!.filter(s => s.kind === 'permission-rule').map(s => `${s.name} | ${s.file}`).sort();
    assert.deepEqual(names, ['--with-token (permissions.allow) | ~/.claude/settings.json', '-p (password) (permissions.allow) | ~/.claude/settings.json', 'PGPASSWORD (permissions.allow) | ~/.claude/settings.json',
      'TOKEN (permissions.allow) | ~/lavoro/negozio/.claude/settings.local.json', 'header Authorization (permissions.allow) | ~/.claude/settings.json', 'password in address (permissions.allow) | ~/.claude/settings.json', 'user and password (permissions.allow) | ~/.claude/settings.json']);
    const r12 = assess(snap, loadCatalog(), loadRules()).findings.filter(f => f.rule === 'R12');
    const inRepo = snap.secrets!.find(s => s.name.startsWith('TOKEN'))!.id;
    assert.equal(r12.find(f => f.evidence[0] === inRepo)?.severity, 'high', 'inside a repository the rule can be pushed');
  } finally { x.done(); }
});

test('0.6.1: what is left of a permission rule still says what it allows', () => {
  const same = ['Bash', 'Bash(*)', 'Bash(git push:*)', 'Bash(git push *)', 'Bash(rm:*)', 'Bash(curl *)', 'Bash(npm run build)', 'Bash(npm run test:*)', 'Bash(gh pr merge:*)', 'Bash(ls)', 'Bash(find . -name …*)', 'Read(~/.ssh/**)', 'Edit(//c/Users/x/note/**)',
    'WebFetch(domain:docs.example.com)', 'WebFetch(domain:*.example.com)', 'WebSearch', 'mcp__github', 'mcp__files__*', 'mcp__claude_ai_Gmail__send_message', 'Skill(rilascio)', 'Bash(./script/build.sh:*)', 'Bash(python scripts/run.py:*)', 'Bash(cd ~/x && git status)'];
  for (const r of same) assert.equal(safeRule(r), r);
  for (const [r, safe] of [
    ['Bash(curl -H "Authorization: Bearer abc" https://api.example.com/v1/x:*)', 'Bash(curl -H … https://api.example.com/…:*)'],
    ['Bash(PGPASSWORD=abc psql -h db -U me:*)', 'Bash(PGPASSWORD=… psql -h … -U …:*)'],
    ['Bash(mysql -uroot -pabc shop)', 'Bash(mysql -u… -p… …)'],
    ['Bash(sshpass -p abc ssh me@host *)', 'Bash(sshpass -p … *)'],
    ['Bash(curl https://user:abc@api.example.com/*)', 'Bash(curl https://api.example.com/…*)'],
    ['Bash(docker login -u me -p abc registry.example.com)', 'Bash(docker login -u … -p …)'],
    ['Bash(gh --token abc pr merge *)', 'Bash(gh --token … *)'],
    ['Bash(node -e "x(\'abc\')":*)', 'Bash(node -e …:*)'],
    ['Read(https://example.com/abc)', 'Read(…)'],
  ]) assert.equal(safeRule(r), safe);
  // Written twice, the same text; and a wildcard is never lost, or a broad rule would look narrow.
  for (const r of [...same, 'Bash(curl -d "x" "https://a.example.com/*")', 'Bash(foo "a * b")', 'Bash(x --y=*)']) {
    assert.equal(safeRule(safeRule(r)), safeRule(r), r);
    assert.equal(safeRule(r).includes('*'), r.includes('*'), r);
  }
  assert.equal(maskCommand('git -C repo push'), 'git -C … push');
  assert.equal(safeHost('a1b2c3d4e5.ngrok.io:8443'), '….ngrok.io:8443');
  assert.equal(safeHost('s3.eu-west-1.amazonaws.com'), 's3.eu-west-1.amazonaws.com');
});

test('0.6.1: references to the environment inside a rule are not credentials', () => {
  for (const r of ['Bash(curl -H "Authorization: Bearer $TOKEN" https://x.example.com:*)', 'Bash(PGPASSWORD=$PG psql:*)', 'Bash(gh auth login --with-token)', 'Bash(psql postgresql://u:${PGPASSWORD}@h/db)', 'Bash(git log --author=me)', 'Bash(ssh -i ~/.ssh/key host)', 'Bash(mkdir -p src/x)', 'mcp__x', 'Read(~/token.txt)'])
    assert.deepEqual(ruleSecrets(r), [], r);
});

test('0.6.1: the package of a start command is read by position, never from an argument', () => {
  const L = (cmd: string, ...args: string[]) => { const r = launched(cmd, args); return r ? [r.name, r.version ?? null, r.pinned] : null; };
  assert.deepEqual(L('docker', 'run', '-i', '--rm', '-e', 'A', '-v', 'x:/y', 'mcp/postgres:1.2', 'postgresql://u:p@h/db'), ['mcp/postgres', '1.2', true]);
  assert.deepEqual(L('docker', 'run', '-i', 'ghcr.io/github/github-mcp-server@sha256:' + 'a'.repeat(64)), ['ghcr.io/github/github-mcp-server', null, true]);
  assert.equal(L('docker', 'exec', '-i', 'contenitore', 'server'), null);
  assert.deepEqual(L('npx', '-y', '@acme/mcp@1.4.0', 'admin@10.0.0.5'), ['@acme/mcp', '1.4.0', true]);
  assert.deepEqual(L('npx', '-y', 'mcp-remote', 'https://x.example.com/abc'), ['mcp-remote', null, false]);
  assert.deepEqual(L('npx', '-y', 'mcp-x', 'admin@10.0.0.5'), ['mcp-x', null, false], 'the version belongs to the package');
  assert.deepEqual(L('uvx', '--from', 'git+https://abc@github.com/x/y@v1.2.0', 'srv'), ['git+https://github.com/x/y', null, true]);
  assert.deepEqual(L('uvx', '--python', '3.12', 'mcp-server-git==2025.7.1'), ['mcp-server-git', '2025.7.1', true]);
  assert.deepEqual(L('npx', '-y', 'github:acme/mcp'), ['github:acme/mcp', null, false]);
  assert.deepEqual(startCommand('env A=b npx -y pkg', ['--x'], () => false), { program: 'npx', args: ['A=b', '-y', 'pkg', '--x'] });
  assert.deepEqual(startCommand('C:\\Program Files\\nodejs\\npx.cmd -y pkg', [], () => false), { program: 'C:\\Program Files\\nodejs\\npx.cmd', args: ['-y', 'pkg'] });
});

test('0.6.1: a snapshot saved by an earlier version loses its secrets when a report is built from it', () => {
  const old = { schema_version: '0.1.0', collector: { name: 'ascesa', version: '0.13.0' }, collected_at: '2026-12-13T10:00:00Z', host: { os: 'windows' },
    clients: [{ id: 'claude-code', kind: 'claude-code', config_files: [], permissions: { mode: 'ask', allow: ['Bash(curl -H "K: segretissimo" https://x.example.com:*)', 'Bash(rm:*)'], evidence: [{ file: '~/x', key: 'permissions.allow', value: 'Bash(curl -H "K: segretissimo" https://x.example.com:*)' }] },
      pending_mcp: [{ name: 'p', file: '~/x', package: 'postgresql://u:segretissimo@h/db' }], hooks: [{ event: 'Stop', command: 'TOKEN=segretissimo', origin: 'user' }] }],
    mcp_servers: [{ id: 'srv-a', name: 'a', client: 'claude-code', scope: 'user', transport: 'stdio', command: 'docker', package: 'postgresql://u:segretissimo@h/db', pinned: false }, { id: 'srv-b', name: 'b', client: 'claude-code', scope: 'user', transport: 'stdio', command: 'npx', package: '@playwright/mcp', pinned: false }],
    coverage: { searched: [{ source: 'claude-code', location: '~/x', status: 'found', keys: [{ key: 'permissions.allow', value: '["Bash(curl -H \\"K: segretissimo\\" https://x.example.com:*)"]' }, { key: 'permissions.deny', value: '["Bash(echo segretissimo…' }, { key: 'cleanupPeriodDays', value: '30' }] }], not_covered: [] } };
  const now = cleanSnapshot(old as unknown as Snapshot);
  assert.ok(!JSON.stringify(now).includes('segretissimo'));
  assert.deepEqual(checkSnapshot(now), []);
  assert.deepEqual(now.mcp_servers!.map(m => m.package ?? null), [null, '@playwright/mcp']);
  assert.deepEqual(now.clients[0].permissions!.allow, ['Bash(curl -H … https://x.example.com:*)', 'Bash(rm:*)']);
  const recent = JSON.parse(readFileSync(join(root, 'examples', 'mockup.snapshot.json'), 'utf8')) as Snapshot;
  assert.deepEqual(cleanSnapshot(recent), recent, 'a snapshot of today does not change');
});

test('T14: a credential is announced by the words of a name, not by pieces of words', () => {
  const yes: [string, string][] = [['API_KEY', 'abc'], ['OPENAI_API_KEY', 'abc'], ['apiKey', 'abc'], ['x-api-key', 'abc'], ['PGPASSWORD', 'abc'], ['MYSQL_PWD', 'abc'], ['DB_PASSWORD', '123456'], ['GITHUB_TOKEN', 'abc'], ['githubToken', 'abc'], ['GITHUB_PAT', 'abc'],
    ['CLIENT_SECRET', 'abc'], ['API_KEY_2', 'abc'], ['TOKEN_PROD', 'abc'], ['Authorization', 'Bearer abcdefgh'], ['Cookie', 'a=b'], ['API_TOKENS', 'abc,def'], ['HTTP_BASIC_AUTH', 'me:abc'], ['CHIAVE_SEGRETA', 'abc'], ['CONTRASEÑA', 'abc'], ['PASSWORT', 'abc'],
    ['API_KEY', '${API_KEY:-abc}'], ['X', 'Bearer abcdefghijk'], ['NOTA', 'ghp_' + 'a1'.repeat(18)]];
  const no: [string, string][] = [['MAX_THINKING_TOKENS', '10000'], ['CLAUDE_CODE_MAX_OUTPUT_TOKENS', '32000'], ['MAX_MCP_OUTPUT_TOKENS', '50000'], ['TOKEN_LIMIT', 'abc'], ['GIT_AUTHOR_NAME', 'Mario'], ['AUTHOR', 'Mario'], ['AUTHORITY', 'x'], ['DISABLE_AUTH', '1'],
    ['KEYBOARD', 'it'], ['KEY_BINDINGS', 'vim'], ['PUBLIC_KEY', 'abc'], ['AWS_ACCESS_KEY_ID', 'abc'], ['TOKEN_URL', 'https://x.example.com'], ['SECRET_NAME', 'x'], ['AUTH_TYPE', 'oauth'], ['AUTH', 'basic'], ['USE_TOKEN', 'true'], ['SSH_AUTH_SOCK', '/tmp/x'],
    ['GOOGLE_APPLICATION_CREDENTIALS', 'C:/chiavi/sa.json'], ['PASSWORD', '${DB_PASSWORD}'], ['Authorization', 'Bearer ${GITHUB_TOKEN}'], ['API_KEY', '${input:chiave}'], ['API_KEY', 'YOUR_API_KEY'], ['API_KEY', '<la tua chiave>'], ['PWD', '/home/x/y'], ['PATH', 'C:/bin'], ['SLACK_TEAM_ID', 'T0']];
  assert.deepEqual(yes.filter(([n, v]) => !holdsCredential(n, v)), []);
  assert.deepEqual(no.filter(([n, v]) => holdsCredential(n, v)), []);
  // In a command line, --key is often the name of a record; -p is the password of a few programs only.
  assert.deepEqual(argSecrets(['--key', 'relazioni/2026.csv', '--author=me', '--api-key', 'abc', '--token-file', '/x/y', '--auth', 'oauth', '--max-tokens', '4096']), ['--api-key']);
  assert.deepEqual(argSecrets(['--key', 'A1b2C3d4E5f6G7h8']), ['--key']);
});
