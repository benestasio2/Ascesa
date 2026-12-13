/* Sessions of Claude Code (5a, 5b): retention, transcripts counted and never opened, synced folder or repository.
   Fictitious home folders in a temporary directory, organised in different ways. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkSnapshot, collect } from './collect.ts';
import type { Env } from './util.ts';
import { assess } from '../engine/engine.ts';
import { loadCatalog, loadRules } from '../engine/load.ts';
import type { Client, Snapshot } from '../engine/types.ts';

const INSIDE = 'TRANSCRIPT_TEXT_THAT_MUST_NOT_BE_READ sk-FAKE-0000';

function home(sub = '') {
  const base = mkdtempSync(join(tmpdir(), 'ascesa-sessions-'));
  const h = sub ? join(base, sub) : base;
  const put = (rel: string, content: unknown) => {
    const p = join(h, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, typeof content === 'string' ? content : JSON.stringify(content));
  };
  const env: Env = { home: h, os: 'windows', appData: join(h, 'AppData', 'Roaming'), localAppData: join(h, 'AppData', 'Local'), programData: join(h, 'ProgramData'), programFiles: join(h, 'Program Files') };
  return { base, h, put, env };
}
const sessions = (snap: Record<string, unknown>) => (snap as unknown as Snapshot).clients.find(c => c.id === 'claude-code')!.session_data;

test('sessions: without settings the default retention applies and nothing is counted', () => {
  const { base, put, env } = home();
  try {
    put('.claude/settings.json', {});
    const snap = collect(env, 'salt', new Date('2026-12-13T10:00:00Z'));
    assert.deepEqual(checkSnapshot(snap), []);
    assert.deepEqual(sessions(snap), { folder: '~/.claude/projects', retention_days: 30, persist: true, transcripts: 0, bytes: 0, history: false, file_history: 0, paste_cache: 0 });
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('sessions: managed settings win, the old ProgramData path is not read, transcripts are counted and never opened', () => {
  const { base, put, env } = home();
  try {
    put('Program Files/ClaudeCode/managed-settings.json', { cleanupPeriodDays: 14 });
    put('ProgramData/ClaudeCode/managed-settings.json', { cleanupPeriodDays: 999 });
    put('.claude/settings.json', { cleanupPeriodDays: 400 });
    put('.claude/settings.local.json', { env: { CLAUDE_CODE_SKIP_PROMPT_HISTORY: '1' } });
    put('.claude/projects/C--work-shop/aaa.jsonl', INSIDE + '\n');
    put('.claude/projects/C--work-shop/bbb.jsonl', INSIDE + '\n' + INSIDE + '\n');
    put('.claude/projects/C--work-shop/notes.txt', 'not a transcript');
    put('.claude/projects/-home-vault/ccc.jsonl', INSIDE);
    put('.claude/history.jsonl', INSIDE);
    put('.claude/file-history/s1/f', 'x');
    put('.claude/file-history/s2/f', 'x');
    put('.claude/.git/HEAD', 'ref: refs/heads/main');
    const snap = collect(env, 'salt', new Date('2026-12-13T10:00:00Z'));
    assert.deepEqual(checkSnapshot(snap), []);
    assert.ok(!JSON.stringify(snap).includes('TRANSCRIPT_TEXT') && !JSON.stringify(snap).includes('sk-FAKE'), 'transcript content leaked');
    const sd = sessions(snap)!;
    assert.equal(sd.retention_days, 14);
    assert.equal(sd.retention_set_in?.key, 'cleanupPeriodDays');
    assert.match(sd.retention_set_in!.file, /Program Files.ClaudeCode.managed-settings\.json$/);
    assert.equal(sd.persist, false);
    assert.equal(sd.persist_set_in?.file, '~/.claude/settings.local.json');
    assert.equal(sd.transcripts, 3);
    assert.equal(sd.history, true);
    assert.equal(sd.file_history, 2);
    assert.equal(sd.git_repo, '~/.claude');
    const cov = (snap as unknown as { coverage: { searched: { location: string; status: string }[] } }).coverage.searched;
    assert.ok(cov.some(x => /ProgramData.ClaudeCode.managed-settings\.json$/.test(x.location) && x.status === 'skipped'), 'old managed path logged as not read');
    // The engine: in a repository (R29), retention fine for R30 but transcripts turned off (little trace).
    const res = assess(snap as unknown as Snapshot, loadCatalog(), loadRules());
    assert.deepEqual(res.findings.filter(f => ['R29', 'R30'].includes(f.rule)).map(f => [f.rule, f.agent]).sort(), [['R29', 'claude-code'], ['R30', 'claude-code']]);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('sessions: a home folder inside a synced folder (by the name of the app) is synced; another name is not', () => {
  for (const [sub, synced] of [[join('Dropbox (Personal)', 'me'), 'Dropbox (Personal)'], [join('Backups', 'me'), undefined]] as const) {
    const { base, put, env } = home(sub);
    try {
      put('.claude/settings.json', { cleanupPeriodDays: 60 });
      put('.claude/projects/p/s.jsonl', INSIDE);
      const sd = sessions(collect(env, 'salt', new Date('2026-12-13T10:00:00Z')))!;
      assert.equal(sd.synced, synced);
      assert.equal(sd.transcripts, 1);
    } finally { rmSync(base, { recursive: true, force: true }); }
  }
});

test('sessions: another platform that runs commands and reads the web can read the transcripts (R28); a sandbox without network cannot', () => {
  const cc: Client = { id: 'claude-code', kind: 'claude-code', permissions: { mode: 'unknown' }, sandbox: { present: false, enabled: null },
    session_data: { folder: '~/.claude/projects', retention_days: 30, persist: true, transcripts: 5, history: true } } as Client;
  const codex = (sandbox: Client['sandbox']): Client => ({ id: 'codex', kind: 'codex-cli', builtin_tools: ['shell', 'web_search'], permissions: { mode: 'unknown' }, sandbox } as Client);
  const run = (c: Client, os: 'windows' | 'linux') => assess({ schema_version: '0.1.0', collector: { name: 't', version: '0' }, collected_at: '2026-12-13T10:00:00Z', host: { os },
    clients: [cc, c], coverage: { searched: [], not_covered: [] } } as Snapshot, loadCatalog(), loadRules()).findings.filter(f => f.rule === 'R28').map(f => f.agent);
  assert.deepEqual(run(codex({ present: false, enabled: null }), 'windows'), ['codex']);
  assert.deepEqual(run(codex({ present: true, enabled: true, network: { restricted: true } }), 'linux'), []);
});
