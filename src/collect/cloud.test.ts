/* The state of the Claude account (cloud.json) joined to what the local files show, on fictitious homes: what it
   confirms, what it no longer lists, what stays a trace without it. Names, ids and addresses are made up. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { homeEnv } from '../conformance/levels.ts';
import { reports } from '../report/build.ts';
import type { Snapshot } from '../engine/types.ts';
import { checkSnapshot, collect } from './collect.ts';
import { CLOUD_DAYS, readCloud } from './cloud.ts';

const NOW = new Date('2026-12-30T10:00:00Z');
const routine = (id: string, name: string, more: Record<string, unknown> = {}) => ({ id, name, enabled: true, allowed_tools: ['Read', 'Write'], connectors: [], repositories: [], ...more });
const account = (more: Record<string, unknown>) => ({ schema_version: '1.0.0', collected_at: '2026-12-30T09:00:00Z', ...more });
const linked = (...names: string[]) => names.map(name => ({ name, state: 'connected' }));

interface Home { connectors?: string[]; cloud?: unknown; settings?: unknown; shared?: unknown; own?: unknown; grants?: Record<string, unknown> }
/* What the settings kept in the repository can deny to a routine: the commands and the web. */
const OFFLINE = { permissions: { deny: ['Bash', 'WebFetch', 'WebSearch(*)', 'Read(./.env)', 'mcp__claude_ai_Gmail'] } };
/* Claude Code with the folder ~/notes, a clone of github.com/someone/notes with its CLAUDE.md, and Claude Desktop.
   shared, own: the settings kept in that repository, and those of this computer only. */
function scan(h: Home) {
  const home = mkdtempSync(join(tmpdir(), 'ascesa-cloud-'));
  const put = (rel: string, content: unknown) => { const p = join(home, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, typeof content === 'string' ? content : JSON.stringify(content)); return p; };
  try {
    put('.claude/settings.json', h.settings ?? { permissions: { defaultMode: 'default', deny: ['WebFetch', 'WebSearch', 'Bash', 'PowerShell', 'Monitor'] } });
    put('.claude.json', { projects: { [join(home, 'notes')]: {} }, claudeAiMcpEverConnected: h.connectors ?? [] });
    put('notes/CLAUDE.md', 'Keep the notes in order.');
    put('notes/.git/config', '[remote "origin"]\n\turl = https://github.com/Someone/notes.git\n');
    if (h.shared) put('notes/.claude/settings.json', h.shared);
    if (h.own) put('notes/.claude/settings.local.json', h.own);
    if (h.grants) put('AppData/Roaming/Claude/claude_desktop_config.json', { preferences: Object.fromEntries(Object.entries(h.grants).map(([k, v]) => [k, JSON.parse(JSON.stringify(v).replace(/~/g, home.replace(/\\/g, '/')))])) });
    const given = h.cloud === undefined ? undefined : readCloud(put('out/cloud.json', h.cloud), NOW);
    const snap = collect(homeEnv(home, 'windows'), 'cloud', NOW, given) as unknown as Snapshot;
    assert.deepEqual(checkSnapshot(snap), []);
    const { named } = reports(snap, undefined, { salt: 's', username: 'someone' }, false, {}, 'test');
    return { snap, given, res: named.res, an: named.an };
  } finally { rmSync(home, { recursive: true, force: true }); }
}
const connectors = (s: Snapshot) => (s.clients.find(c => c.id === 'claude-code')!.account_connectors ?? []).map(k => [k.name, k.evidence]);
const notes = (s: Snapshot) => (s.coverage as { searched: { source: string; detail?: string }[] }).searched.filter(x => x.source === 'claude-account').map(x => x.detail);
const areas = (s: Snapshot) => (s.coverage as { not_covered: { area: string }[] }).not_covered.map(x => x.area);

test('cloud.json is refused when it is not what the skill writes, too old, or from the future', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ascesa-cloud-'));
  try {
    const read = (x: unknown) => { const f = join(dir, 'cloud.json'); writeFileSync(f, typeof x === 'string' ? x : JSON.stringify(x)); return readCloud(f, NOW); };
    const ok = account({ connectors: { complete: true, items: linked('Gmail') } });
    assert.equal(read(ok).problem, undefined);
    assert.ok(read('\uFEFF' + JSON.stringify(ok)).state, 'a file written with a byte order mark');
    // The text of a routine is never accepted, nor repeated in the message.
    const prompt = read(account({ routines: { complete: true, items: [routine('trig_1', 'Digest', { prompt: 'Read my mail' })] } }));
    assert.match(prompt.problem!, /a field that is not accepted, "prompt"/);
    assert.ok(!prompt.problem!.includes('mail') && !prompt.state);
    assert.match(read(account({ routines: { complete: true, items: [{ id: 'trig_1', name: 'Digest', enabled: true, allowed_tools: [], connectors: [] }] } })).problem!, /repositories/, 'a field left out is not taken for an empty list');
    assert.match(read(account({})).problem!, /not in the format/, 'nothing collected');
    assert.match(read('{ not json').problem!, /JSON/);
    assert.match(readCloud(join(dir, 'nothing.json'), NOW).problem!, /JSON/);
    assert.match(read({ ...ok, collected_at: '2027-01-05T00:00:00Z' }).problem!, /future/);
    assert.match(read({ ...ok, collected_at: '2026-11-20T00:00:00Z' }).problem!, new RegExp(`40 days ago, more than ${CLOUD_DAYS}`));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  // A file that is not used is said, and nothing of it enters the scan.
  const s = scan({ connectors: ['claude.ai Gmail'], cloud: account({ connectors: { complete: true, items: [] }, extra: 1 }) }).snap;
  assert.deepEqual([connectors(s), s.cloud, notes(s).length], [[['claude.ai Gmail', 'trace']], undefined, 1]);
});

test('connectors: linked, to sign in again, no longer there, turned off in the settings', () => {
  const connected = ['claude.ai Gmail', 'claude.ai Google Drive', 'claude.ai Notion', 'claude.ai Slack'];
  // Names as the session shows them: with the prefix of the tools too.
  const items = [...linked('claude_ai_Gmail', 'mcp__claude_ai_Google_Calendar__list_events'), { name: 'Google-Drive', state: 'needs-sign-in' }];
  const s = scan({ connectors: connected, cloud: account({ connectors: { complete: true, items } }) }).snap;
  assert.deepEqual(connectors(s), [['claude.ai Gmail', 'observed'], ['claude.ai Google Calendar', 'observed']]);
  assert.deepEqual(notes(s), ['state of the account on 2026-12-30: 2 connectors linked', '1 connectors have to sign in again: not usable until then, not counted', '2 connectors seen before are no longer linked: not counted']);
  assert.deepEqual(s.cloud, { collected_at: '2026-12-30T09:00:00Z', connectors: { complete: true, connected: 2 } });
  // A list that may be cut confirms what it has and says nothing of the rest.
  assert.deepEqual(connectors(scan({ connectors: connected, cloud: account({ connectors: { complete: false, items } }) }).snap), [['claude.ai Gmail', 'observed'], ['claude.ai Google Calendar', 'observed'], ['claude.ai Notion', 'trace'], ['claude.ai Slack', 'trace']]);
  const off = scan({ connectors: connected, settings: { disableClaudeAiConnectors: true }, cloud: account({ connectors: { complete: true, items } }) }).snap;
  assert.deepEqual(connectors(off), []);
});

test('routines: what they do without a check, connectors, repositories shared with this computer, folders given to them', () => {
  const s = scan({
    grants: { routineFolderGrants: { trig_1: { folders: ['~/a'] }, trig_2: { folders: ['~/b'] }, trig_9: { folders: ['~/c'] } }, remoteSessionFolderGrants: { sess_1: ['~/d'] } },
    cloud: account({ routines: { complete: true, items: [
      routine('trig_1', 'Weekly digest', { allowed_tools: ['WebFetch', 'Read', 'Bash(curl -H "Authorization: Bearer abcdef0123456789abcdef" x)', 'mcp__Gmail__search_threads'], connectors: ['Gmail'], repositories: ['https://github.com/someone/notes', 'https://user:p4ssw0rdp4ssw0rd@github.com/someone/site.git'] }),
      routine('trig_2', 'Old one', { enabled: false }), routine('trig_3', 'Site check', { repositories: ['someone/site'] })] } }) }).snap;
  const agents = s.agents!, digest = agents.find(a => a.name === 'Weekly digest')!, check = agents.find(a => a.name === 'Site check')!;
  assert.deepEqual(agents.map(a => [a.name, a.defined_by, a.client, a.runs_on]), [['Site check', 'routine', 'claude-account', ['cloud-routine']], ['Weekly digest', 'routine', 'claude-account', ['cloud-routine']]]);
  assert.deepEqual([digest.allowed_tools, digest.tools, digest.denied_tools, digest.connectors], [['Bash(curl -H …)', 'Read', 'WebFetch', 'mcp__Gmail__search_threads'], undefined, undefined, ['claude.ai Gmail']]);
  // The clone on this computer is the same space; the other repository is one space for the two routines.
  const store = (id: string) => s.stores!.find(x => x.id === id)!;
  assert.deepEqual(digest.repositories!.map(id => store(id).location).sort(), ['https://github.com/someone/site', '~/notes']);
  assert.deepEqual(check.repositories!.map(id => [store(id).location, store(id).missing]), [['https://github.com/someone/site', undefined]]);
  assert.deepEqual(digest.instructions!.map(id => s.instructions!.find(x => x.id === id)!.path), ['~/notes/CLAUDE.md'], 'the routine obeys the instructions of the repository');
  assert.deepEqual(s.grants!.map(g => [g.grantee.ref, g.grantee.state, g.grantee.agent]).sort(), [['sess_1', undefined, undefined], ['trig_1', 'active', digest.id], ['trig_2', 'off', undefined], ['trig_9', 'gone', undefined]]);
  assert.deepEqual(notes(s), ['state of the account on 2026-12-30: 2 routines on, 1 off']);
  assert.ok(areas(s).includes('Cloud sessions and agents of other services') && !areas(s).includes('Cloud routines and SaaS agents'));
  assert.ok(!/p4ssw0rd|abcdef0123456789|Old one/.test(JSON.stringify(s)), 'no credential, and nothing of a routine that is off');
});

test('a routine on the notes: it has every tool, and the instructions of Claude Code are there', () => {
  const NOTES = 'https://github.com/someone/notes', digest = (allowed_tools: string[], repositories = [NOTES]) => account({ routines: { complete: true, items: [routine('trig_1', 'Weekly digest', { allowed_tools, repositories })] } });
  const of = ({ res }: ReturnType<typeof scan>, rule: string) => res.findings.filter(f => f.rule === rule).map(f => [f.agent, f.severity, f.confidence, f.worst_case]);
  const plain = scan({ cloud: digest(['Read', 'Write']) }), { res, snap } = plain, id = snap.agents![0].id;
  // A model reviews the actions of a routine, nobody confirms them: high instead of critical. That it sends data out rests on
  // the network of its environment, which was not read: to be confirmed, and said. A search needs no network: that content
  // of others comes in is certain.
  assert.deepEqual(of(plain, 'R1'), [[id, 'high', 'uncertain', undefined]]);
  assert.deepEqual(res.findings.find(f => f.rule === 'R1')!.uncertain.map(u => u.source), ['network', 'network']);
  assert.ok(res.findings.find(f => f.rule === 'R1')!.assumptions.some(x => /rete del suo ambiente cloud/.test(x)));
  assert.deepEqual(of(plain, 'R6'), [['claude-code', 'high', 'confirmed', undefined]]);
  assert.deepEqual(of(plain, 'R3'), [], 'what it deletes in its copy is still in the repository');
  assert.deepEqual(res.findings.find(f => f.rule === 'R6')!.path, [id, 'st-notes', 'claude-code']);
  const a = res.agents.find(x => x.id === id)!;
  assert.deepEqual([a.approval.out, a.approval.source, a.runs_on], ['filtered', 'default', ['cloud-routine']]);
  assert.ok(!res.controls.some(c => c.rule === 'R13' && c.subject === id), 'nobody is there to ask: said in the severity, not as a finding of its own');
  // What its list names runs without that review: a site of its choice, not a search or a command of any kind.
  assert.deepEqual(of(scan({ cloud: digest(['Read', 'WebFetch', 'Write']) }), 'R1'), [[id, 'critical', 'uncertain', undefined]]);
  assert.deepEqual(of(scan({ cloud: digest(['Bash', 'Read', 'WebSearch']) }), 'R1'), [[id, 'high', 'uncertain', undefined]]);
  // Without the state of the account nothing of this is seen.
  assert.deepEqual(scan({}).res.findings.filter(f => ['R1', 'R6'].includes(f.rule)), []);
});

test('what the settings kept in the repository deny counts for a routine that clones that one only', () => {
  const NOTES = 'https://github.com/someone/notes', cloud = (...repositories: string[]) => account({ routines: { complete: true, items: [routine('trig_1', 'Weekly digest', { allowed_tools: ['Bash', 'Read', 'WebFetch'], repositories })] } });
  const denied = (h: Home) => { const { snap, res } = scan(h); return [snap.agents![0].denied_tools, res.findings.filter(f => ['R1', 'R3', 'R6'].includes(f.rule)).length > 0]; };
  assert.deepEqual(denied({ shared: OFFLINE, cloud: cloud(NOTES) }), [['Bash', 'WebFetch', 'WebSearch'], false]);
  const { res } = scan({ shared: OFFLINE, cloud: cloud(NOTES) });
  assert.ok(res.notes.some(x => /Weekly digest.*Bash, WebFetch e WebSearch.*Vale solo se lo stesso file è anche nel repository/.test(x)), 'said, since it rests on the copy of this computer');
  // With more than one repository their settings are not read; the ones of this computer only never reach the cloud.
  assert.deepEqual(denied({ shared: OFFLINE, cloud: cloud(NOTES, 'https://github.com/someone/site') }), [undefined, true]);
  assert.deepEqual(denied({ own: OFFLINE, cloud: cloud(NOTES) }), [undefined, true]);
});

test('what only a local file says of the cloud is listed, does not set the level, and goes away when the account says so', () => {
  const items = (state: string) => ({ connectors: { complete: true, items: [{ name: 'Gmail', state }] } });
  const trace = scan({ connectors: ['claude.ai Gmail'] }), seen = scan({ connectors: ['claude.ai Gmail'], cloud: account(items('connected')) }), gone = scan({ connectors: ['claude.ai Gmail'], cloud: account({ connectors: { complete: true, items: [] } }) });
  const r1 = (x: ReturnType<typeof scan>) => x.res.findings.filter(f => f.rule === 'R1').map(f => [f.confidence, f.worst_case, f.traces]);
  assert.deepEqual(r1(trace), [['uncertain', ['claude.ai Gmail'], ['claude.ai Gmail']]]);
  assert.deepEqual(r1(seen), [['confirmed', undefined, undefined]]);
  assert.deepEqual(r1(gone), []);
  assert.equal(trace.res.causes.find(c => c.rule === 'R1')!.traces, true);
  assert.deepEqual([trace.an.risk.level, trace.an.risk.worst_case_level], [null, seen.an.risk.level]);
  assert.deepEqual([seen.an.risk.tentative, gone.an.risk.level, gone.an.risk.worst_case_level], [false, null, null]);
  // The same for the folders given to a routine: on, off, and known only from the settings of the app.
  const grants = { routineFolderGrants: { trig_1: { folders: ['~/notes'] } } }, state = (enabled: boolean) => account({ routines: { complete: true, items: [routine('trig_1', 'Digest', { enabled })] } });
  const r9 = (x: ReturnType<typeof scan>) => x.res.findings.filter(f => f.rule === 'R9').map(f => [f.severity, f.confidence, !!f.worst_case]);
  assert.deepEqual(r9(scan({ grants })), [['medium', 'uncertain', true]]);
  assert.deepEqual(r9(scan({ grants, cloud: state(true) })), [['medium', 'confirmed', false]]);
  assert.deepEqual(r9(scan({ grants, cloud: state(false) })), [['low', 'confirmed', false]], 'left over: to be removed, nobody gets in today');
  // Who writes in the folder: a routine that is there reads the web, one known only from the settings of the app might.
  const r6 = (x: ReturnType<typeof scan>) => x.res.findings.filter(f => f.rule === 'R6').map(f => !!f.worst_case);
  assert.deepEqual([r6(scan({ grants, cloud: state(true) })), r6(scan({ grants, cloud: state(false) })), r6(scan({ grants }))], [[false], [], [true]]);
});
