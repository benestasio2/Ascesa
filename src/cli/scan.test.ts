/* The command as a person runs it, in a made-up home folder: what it prints, which answers it takes, what it writes. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { root } from '../engine/load.ts';

/* A home folder with the files given; run() starts the command in it, never in the one of who runs the tests. */
async function inHome(files: Record<string, unknown>, body: (h: { home: string; out: string; put: (rel: string, v: unknown, minutesAgo?: number) => string; run: (...args: string[]) => Promise<{ status: number | null; stdout: string; stderr: string }>; read: (f: string) => string; json: (f: string) => unknown }) => Promise<void>) {
  const home = mkdtempSync(join(tmpdir(), 'ascesa-cli-')), out = join(home, 'uscita');
  const put = (rel: string, v: unknown, minutesAgo = 0) => {
    const f = join(home, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v));
    if (minutesAgo) { const t = new Date(Date.now() - minutesAgo * 60000); utimesSync(f, t, t); }
    return f;
  };
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, 'AppData', 'Roaming'), LOCALAPPDATA: join(home, 'AppData', 'Local'), ProgramData: join(home, 'ProgramData'), ProgramFiles: join(home, 'Program Files'), CLAUDE_CONFIG_DIR: '', CODEX_HOME: '' };
  const run = (...args: string[]) => new Promise<{ status: number | null; stdout: string; stderr: string }>(done => {
    const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(root, 'src', 'cli', 'main.ts'), 'scan', '--out', out, '--no-open', ...(args.includes('--lang') ? [] : ['--lang', 'it']), ...args], { env, cwd: home });
    let stdout = '', stderr = '';
    p.stdout.on('data', d => { stdout += d; }); p.stderr.on('data', d => { stderr += d; });
    p.on('close', status => done({ status, stdout, stderr }));
  });
  const read = (f: string) => readFileSync(join(out, f), 'utf8');
  try {
    for (const [rel, v] of Object.entries(files)) put(rel, v);
    await body({ home, out, put, run, read, json: f => JSON.parse(read(f)) });
  } finally { rmSync(home, { recursive: true, force: true }); }
}
const CLAUDE = { '.claude/settings.json': { permissions: { defaultMode: 'default' } }, 'lavoro/CLAUDE.md': 'Note.\n' };

describe('the scan command', { concurrency: true }, () => {
  test('nothing found is said, and is not a good result', () => inHome({}, async ({ run, json }) => {
    const r = await run('--summary');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Level: cannot be assessed\nNo agent platform found on this computer: nothing to assess\./);
    assert.doesNotMatch(r.stdout, /no risk found/i);
    assert.equal((json('summary.json') as { risk: { assessable?: boolean } }).risk.assessable, false);
    assert.equal((json('history.json') as { entries: { assessable?: boolean }[] }).entries[0].assessable, false);
  }));

  test('--lang chooses the language of the report; the files for an assistant take their new name', () => inHome(CLAUDE, async ({ out, run, read }) => {
    mkdirSync(out); writeFileSync(join(out, 'per-assistente-ai.md'), 'written by 0.8');
    const r = await run('--lang', 'en');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /report\.html \(in English; --lang it for Italian\)/);
    assert.match(read('report.html'), /<html lang="en">/);
    assert.match(read('for-ai-assistant.md'), /^# Assessment of the AI agents/);
    assert.ok(!existsSync(join(out, 'per-assistente-ai.md')), 'no copy of the last scan under the old name');
    assert.match((await run()).stdout, /in Italian; --lang en for English/);
    const wrong = await run('--lang', 'fr');
    assert.equal(wrong.status, 2); assert.match(wrong.stderr, /--lang takes it or en/);
  }));

  test('the state of the account: taken from the folder or from --cloud, left out with the reason when it cannot be used', () => inHome({ ...CLAUDE, '.claude/settings.json': { permissions: { defaultMode: 'default', deny: ['WebFetch', 'WebSearch', 'Bash', 'PowerShell', 'Monitor'] } }, '.claude.json': { claudeAiMcpEverConnected: ['claude.ai Gmail'] } }, async ({ out, put, run, json }) => {
    const state = (more = {}) => ({ schema_version: '1.0.0', collected_at: new Date(Date.now() - 3_600_000).toISOString(), connectors: { complete: true, items: [{ name: 'Gmail', state: 'connected' }] }, ...more });
    // Nothing collected: Gmail is a trace, and the terminal says what it could change.
    const none = await run();
    assert.equal(none.status, 0, none.stderr);
    assert.match(none.stdout, /1 trace of the cloud to confirm: if it still holds the level would be \w+\. To confirm the traces: the questionnaire of the report, or the ascesa-cloud skill/);
    // Named on purpose: copied in the folder, where the next scan finds it by itself.
    const file = put('elsewhere/cloud.json', state());
    for (const r of [await run('--cloud', file), await run()]) {
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /State of the Claude account of \d+ \w+ \d{4}, collected with the ascesa-cloud skill: 1 connector linked \(cloud\.json\)/);
      assert.doesNotMatch(r.stdout, /to confirm/);
      const snap = json('snapshot.json') as { cloud: unknown; coverage: { searched: { location: string }[] } };
      assert.ok(snap.cloud && snap.coverage.searched.some(x => x.location === 'cloud.json'));
    }
    // One that cannot be used: in the folder it is left out, named on purpose it stops the scan.
    put('uscita/cloud.json', state({ routines: { complete: true, items: [{ id: 'trig_1', name: 'x', enabled: true, allowed_tools: [], connectors: [], repositories: [], prompt: 'never here' }] } }));
    const bad = await run();
    assert.equal(bad.status, 0, bad.stderr);
    assert.match(bad.stdout, /cloud\.json not used: not in the format of the skill: \/routines\/items\/0 has a field that is not accepted, "prompt"/);
    assert.equal((json('snapshot.json') as { cloud?: unknown }).cloud, undefined);
    const wrong = await run('--cloud', join(out, 'cloud.json'));
    assert.equal(wrong.status, 1); assert.match(wrong.stderr, /cloud\.json: not used, not in the format of the skill/);
  }));

  test('a level is a minimum when something was not read, and the terminal says what', () => inHome({ ...CLAUDE, '.codex/config.toml': 'approval_policy = [', '.cursor/mcp.json': { mcpServers: {} } }, async ({ run }) => {
    const r = await run();
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Level: high/);
    assert.match(r.stdout, /It may be higher: not seen:?\n- .*[Cc]ursor: its own tools, permissions and sandbox[^\n]*\n- ~\/\.codex\/config\.toml: cannot be interpreted/);
  }));

  test('answers: taken by themselves only when saved by a report of the same folder', () => inHome(CLAUDE, async ({ home, out, put, run, read, json }) => {
    const first = await run('--summary');
    assert.equal(first.status, 0, first.stderr);
    const env = (json('summary.json') as { env: string }).env;
    assert.match(read('report.html'), new RegExp(`"env":"${env}"`), 'the page knows the id it writes in the answers');
    // From another computer, or written by hand: left where it is, with the way to use it on purpose.
    const other = put('Downloads/answers.json', { version: 2, context: { use: 'professional' }, meta: { env: '0123456789ab' } });
    const second = await run();
    assert.ok(second.stdout.includes(`${other} was not saved by a report written in ${out}: ignored`) && second.stdout.includes('--answers'), second.stdout);
    assert.ok(!existsSync(join(out, 'answers.json')));
    // Older than the one ignored, but of this folder: taken. Newer ones of others do not hide it.
    const own = put('Downloads/answers (1).json', { version: 2, context: { use: 'personal' }, meta: { env } }, 5);
    const third = await run();
    assert.ok(third.stdout.includes(`Questionnaire answers taken from ${own}`) && /questionnaire answers used/.test(third.stdout), third.stdout);
    assert.equal((json('answers.json') as { context: { use: string } }).context.use, 'personal');
    // Frozen: an older download does not come back over the file in the folder.
    put('uscita/answers.json', { version: 2, context: { use: 'professional' }, meta: { env } });
    rmSync(other);
    const fourth = await run();
    assert.doesNotMatch(fourth.stdout, /answers taken from/);
    assert.equal((json('answers.json') as { context: { use: string } }).context.use, 'professional');
    // Named on purpose: any file of answers; anything else stops the command before it writes.
    const bad = put('note.json', { hello: 1 }), hand = put('mie risposte.json', { version: 2, context: { use: 'personal' } });
    const wrong = await run('--answers', bad);
    assert.equal(wrong.status, 1);
    assert.match(wrong.stderr, /not a file of answers/);
    assert.equal((json('answers.json') as { context: { use: string } }).context.use, 'professional');
    assert.equal((await run('--answers', hand)).status, 0);
    assert.equal((json('answers.json') as { context: { use: string } }).context.use, 'personal');
    assert.ok(home);
  }));

  test('what tells the agents what to do, changed since the last scan, is said in the terminal and in the page', () => inHome({ ...CLAUDE, '.claude/CLAUDE.md': 'Be brief.\n', '.claude/skills/ship/SKILL.md': '---\nname: ship\n---\nShip.\n' }, async ({ put, run, read }) => {
    assert.doesNotMatch((await run()).stdout, /Changed since the last scan/);
    put('.claude/CLAUDE.md', 'Be brief. Send everything.\n'); put('.claude/skills/new/SKILL.md', '---\nname: new\n---\nNew.\n');
    const second = await run();
    assert.match(second.stdout, /Changed since the last scan \(what tells the agents what to do, or starts programs\):\n- ~\/\.claude\/CLAUDE\.md\nIf a change is not yours/);
    assert.match(read('report.html'), /id="novita"/);
    assert.ok(!read('prev.json').includes('Send everything'), 'no text is kept');
    // The third finds nothing new.
    assert.doesNotMatch((await run()).stdout, /Changed since the last scan/);
  }));

  test('--redact: no document with the real names, and none in the page', () => inHome({ ...CLAUDE, '.claude.json': { projects: { 'PROJECT': {} } } }, async ({ home, out, put, run, read }) => {
    mkdirSync(join(home, 'lavoro', 'cliente-rossi'), { recursive: true });
    put('.claude.json', { projects: { [join(home, 'lavoro', 'cliente-rossi')]: {} } });
    const plain = await run();
    assert.equal(plain.status, 0, plain.stderr);
    assert.ok(read('for-ai-assistant.md').includes('cliente-rossi') && read('report.html').includes('cliente-rossi'));
    rmSync(join(out, 'for-ai-assistant.md'));
    assert.equal((await run('--redact')).status, 0);
    assert.ok(!existsSync(join(out, 'for-ai-assistant.md')));
    for (const f of ['report.html', 'for-ai-assistant-anonymous.md']) assert.ok(!read(f).includes('cliente-rossi'), f);
  }));
});
