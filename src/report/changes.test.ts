/* What the report adds since 0.9 around the findings: what changed in the texts the agents obey, what is already in place,
   the text of the plan to paste. The page, the document for an assistant and the anonymous versions say the same. */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { analyse, obeyed, prevOf, printsOf } from '../engine/analysis.ts';
import { assess } from '../engine/engine.ts';
import { setLang } from '../engine/lang.ts';
import { loadCatalog, loadRules } from '../engine/load.ts';
import { pasteText } from '../engine/settings.ts';
import type { Client, Snapshot } from '../engine/types.ts';
import { aiDocument, buildReport } from './build.ts';
import { changesOf, newsLine } from './changes.ts';
import { protects } from './scope.ts';

afterEach(() => setLang('it'));
const catalog = loadCatalog(), rules = loadRules();
const HOOK = { event: 'PostToolUse', matcher: 'Edit|Write', command: 'node', script: '~/.claude/hooks/log.js', origin: 'user', digest: 'h1' };
const cc = (more: Partial<Client> = {}) => ({ id: 'claude-code', kind: 'claude-code', label: 'Claude Code', config_files: ['~/.claude/settings.json'], working_folders: ['~/shop'], builtin_tools: ['Read', 'Edit', 'Bash', 'WebFetch'],
  permissions: { mode: 'ask', evidence: [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'default' }] }, sandbox: { present: false, enabled: null }, hooks: [HOOK], ...more }) as Client;
const codex = { id: 'codex-cli', kind: 'codex-cli', label: 'Codex CLI', config_files: ['~/.codex/config.toml'], working_folders: ['~/shop'] } as Client;
const server = (id: string, more: Record<string, unknown> = {}) => ({ id, name: id, client: 'claude-code', scope: 'user', transport: 'stdio', package: '@modelcontextprotocol/server-memory', version: '1.0.0', pinned: true, ...more });
const base = (o: { texts?: Record<string, string>; salt?: string; client?: Partial<Client>; servers?: object[]; agents?: object[] } = {}): Snapshot => {
  const d = (k: string) => o.texts?.[k] ?? `${k}-1`;
  return { schema_version: '0.3.0', collector: { name: 'test', version: '1.0.0' }, collected_at: '2026-12-30T10:00:00Z', host: { os: 'linux' }, fingerprints: { scheme: 'sha256-salted', salt_id: o.salt ?? 'aaaa1111' },
    clients: [cc(o.client), codex], mcp_servers: o.servers ?? [server('notes')], stores: [{ id: 'st-shop', kind: 'folder', location: '~/shop' }],
    instructions: [{ id: 'ins-1', client: 'claude-code', path: '~/shop/AGENTS.md', kind: 'agents-md', scope: 'project', digest: d('agents') }, { id: 'ins-2', client: 'codex-cli', path: '~/shop/AGENTS.md', kind: 'agents-md', scope: 'project', digest: d('agents') },
      { id: 'ins-3', client: 'claude-code', path: '~/.claude/projects/shop/memory/MEMORY.md', kind: 'memory', scope: 'project' }],
    skills: [{ id: 'sk-ship', client: 'claude-code', name: 'ship', source: 'user', path: '~/.claude/skills/ship/SKILL.md', digest: d('ship') },
      ...(o.texts?.fresh ? [{ id: 'sk-fresh', client: 'claude-code', name: 'fresh', source: 'plugin', provenance: 'tools@market', path: '~/.claude/plugins/cache/market/tools/1.0.0/skills/fresh/SKILL.md', digest: 'fresh-1' }] : [])],
    agents: o.agents ?? [], coverage: { searched: [{ source: 'claude-code', location: '~/.claude/settings.json', status: 'found' }], not_covered: [] } } as unknown as Snapshot;
};
/* The report of the second scan, compared with the first. */
const compared = (before: Snapshot, now: Snapshot, redact?: { salt: string }) => { const res = assess(before, catalog, rules); return buildReport(now, undefined, redact, { prev: prevOf(res, '2026-12-01T10:00:00Z', undefined, before) }); };
const shown = (html: string) => html.slice(0, html.indexOf('<script type="application/json" id="data">'));
const card = (html: string) => { const i = shown(html).indexOf('id="novita"'); return i < 0 ? '' : html.slice(i, html.indexOf('</section>', i)); };
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('changed texts: by file, once for the platforms that read it, with whose hands can write there; nothing without a change', () => {
  const now = base({ texts: { agents: 'agents-2', fresh: 'yes' }, client: { hooks: [{ ...HOOK, digest: 'h2' }] as never } }), r = compared(base(), now), c = changesOf(now, r.an)!;
  assert.deepEqual(c.texts.map(x => [x.kind, x.path ?? x.name, x.change, x.platforms]), [['hook', 'PostToolUse (Edit|Write)', 'changed', ['Claude Code']],
    ['instructions', '~/shop/AGENTS.md', 'changed', ['Claude Code', 'Codex CLI']], ['skill', '~/.claude/plugins/cache/market/tools/1.0.0/skills/fresh/SKILL.md', 'new', ['Claude Code']]]);
  const text = plain(card(r.html));
  assert.match(text, /~\/shop\/AGENTS\.md istruzioni di Claude Code e Codex CLI, in una cartella di progetto/);
  assert.match(text, /PostToolUse \(Edit\|Write\) comando automatico di Claude Code, nella tua cartella personale/);
  assert.match(text, /1 testo che prima non c’era .*arriva da un plugin/);
  assert.ok(!/agents-2|h2|fresh-1/.test(card(r.html)), 'no fingerprint in the page');
  // The level is the one of the configuration: a changed text is a notice.
  const alone = buildReport(now);
  assert.deepEqual([r.an.risk.level, r.res.findings.length], [alone.an.risk.level, alone.res.findings.length]);
  assert.equal(card(alone.html), '', 'nothing to compare with');
  assert.equal(card(compared(now, now).html), '');
  // Where the changes come from is about the configuration, not about the words of a file.
  assert.deepEqual(r.an.diff!.origin ?? {}, {});
});

test('changed texts: not compared when the fingerprints cannot be, the memory never', () => {
  const now = base({ texts: { agents: 'agents-2' } });
  assert.equal(compared(base({ salt: 'bbbb2222' }), now).an.diff!.texts, undefined, 'another salt');
  const { texts: _, salt: __, ...old } = prevOf(assess(base(), catalog, rules), '2026-12-01T10:00:00Z', undefined, base());
  assert.equal(card(buildReport(now, undefined, undefined, { prev: old }).html), '', 'a file written before 0.9');
  assert.ok(!obeyed(now).some(x => x.path?.endsWith('MEMORY.md')));
  // What a skill or an agent runs is in its own text: said once.
  const own = base({ client: { hooks: [HOOK, { ...HOOK, event: 'SkillLoad', provenance: 'skill ship', digest: 's1' }, { ...HOOK, event: 'Stop', matcher: undefined, provenance: 'tools@market', origin: 'plugin', digest: 'p1' }] as never } });
  assert.deepEqual(obeyed(own).filter(x => x.kind === 'hook').map(x => [x.name, x.from]), [['PostToolUse (Edit|Write)', 'user'], ['Stop', 'tools@market']]);
});

test('changed servers: by name and by what changed, never the value; a long list is cut', () => {
  const r = compared(base(), base({ servers: [server('notes', { version: '9.9.9' })] }));
  assert.match(plain(card(r.html)), /notes server MCP di Claude Code, ora con un’altra versione/);
  assert.ok(!card(r.html).includes('9.9.9'));
  const many = Array.from({ length: 11 }, (_, i) => server(`s${i}`)), l = compared(base({ servers: many }), base({ servers: many.map(m => ({ ...m, package: 'other-package' })) }));
  assert.equal((card(l.html).match(/<li>/g) ?? []).length, 11);
  assert.ok(card(l.html).indexOf('<details') < card(l.html).indexOf('<b>s8</b>') && card(l.html).indexOf('<b>s0</b>') < card(l.html).indexOf('<details'), 'after the eighth, on request');
});

test('changed texts: the same in English, in the document for an assistant and without the names', () => {
  const before = base(), now = base({ texts: { agents: 'agents-2', ship: 'ship-2' } }), prev = prevOf(assess(before, catalog, rules), '2026-12-01T10:00:00Z', undefined, before);
  assert.match(aiDocument(now, undefined, null, { prev }), /- ~\/shop\/AGENTS\.md: istruzioni di Claude Code e Codex CLI, in una cartella di progetto/);
  setLang('en');
  const en = plain(card(compared(before, now).html));
  assert.match(en, /What has changed since the last scan/);
  assert.match(en, /~\/shop\/AGENTS\.md instructions of Claude Code and Codex CLI, in a project folder/);
  setLang('it');
  const red = compared(before, now, { salt: 'sale' });
  assert.equal(red.an.diff!.texts!.length, compared(before, now).an.diff!.texts!.length);
  assert.ok(card(red.html).includes('AGENTS.md') && !/shop|ship/.test(card(red.html)), plain(card(red.html)));
  // A name chosen by others is text in the page.
  const odd = newsLine({ kind: 'skill', name: '<img src=x>', from: 'user', platforms: ['Claude Code'], change: 'changed' });
  assert.equal(odd.what, '<img src=x>');
  assert.ok(card(compared(base(), base({ client: { hooks: [{ ...HOOK, matcher: '<img src=x>', digest: 'h9' }] as never } })).html).includes('PostToolUse (&lt;img src=x&gt;)'));
});

test('already in place: what asks, what is closed in, what only reads, what has a fixed version', () => {
  const say = (s: Snapshot) => { const res = assess(s, catalog, rules), an = analyse(s, catalog, rules, res, undefined); return protects(an, id => s.clients.find(c => c.id === id)?.label ?? s.mcp_servers?.find(m => m.id === id)?.name ?? id); };
  const box = { present: true, enabled: true, network: { restricted: true } };
  const good = base({ client: { sandbox: box }, servers: [server('notes'), server('files', { package: '@modelcontextprotocol/server-filesystem', version: '2.0.0' })] });
  assert.deepEqual(say(good), ['Claude Code chiede una conferma prima di ogni azione', 'i comandi di Claude Code girano in un ambiente chiuso, con la rete limitata', 'i 2 server MCP installati come pacchetto hanno la versione fissata']);
  assert.deepEqual(say(base({ servers: [server('notes', { pinned: false, version: undefined }), server('files')] }))[1], '1 server MCP su 2 ha la versione fissata');
  // Nothing is said of what was not read, or of what does not hold.
  const open = base({ client: { permissions: { mode: 'bypass' } }, servers: [server('mine', { package: undefined, pinned: undefined })] });
  assert.deepEqual(say(open), []);
  assert.ok(!shown(buildReport(open).html).includes('Già in ordine'));
  assert.ok(buildReport(good).html.includes('<b>Già in ordine:</b>') && /Già in ordine, letto nella configurazione: /.test(aiDocument(good, undefined, null)));
  setLang('en');
  assert.deepEqual(say(good), ['Claude Code asks for a confirmation before every action', 'the commands of Claude Code run in a closed environment, with a limited network', 'the 2 MCP servers installed as packages have a fixed version']);
});

test('the text to paste: one block for each file with its button, once in the document for an assistant, none when nothing can be written', () => {
  const s = base({ client: { permissions: { mode: 'bypass', allow: ['Bash(curl *)'], evidence: [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'bypassPermissions' }, { file: '~/.claude/settings.json', key: 'permissions.allow', value: 'Bash(curl *)' }] } } });
  const r = buildReport(s), an = r.an, html = shown(r.html), part = html.slice(html.indexOf('<section id="testo-unico">'), html.indexOf('</section>', html.indexOf('<section id="testo-unico">')));
  assert.ok(an.paste.files.length && an.paste.remove.length, pasteText(an.paste));
  const buttons = [...part.matchAll(/data-copy="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(buttons, ['testo-tutto', ...an.paste.files.map((_, i) => `testo-${i}`)]);
  for (const id of buttons) assert.equal(html.split(` id="${id}"`).length, 2, id);
  const unesc = (x: string) => x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  assert.equal(unesc(/<pre id="testo-tutto" hidden>([\s\S]*?)<\/pre>/.exec(part)![1]), pasteText(an.paste));
  const doc = aiDocument(s, undefined, null);
  assert.deepEqual([doc.split('### Testo da unire ai file').length, doc.split('da unire a quello che c’è:').length], [2, 1 + an.paste.files.length], 'the text is in the document once');
  // The prints of the texts are not needed by who receives the page: only the keys of what changed are in the analysis.
  assert.ok(!/"texts":\{/.test(JSON.stringify(an)) && Object.keys(printsOf(s).texts).length > 0);
  // Nothing to write in a file: no section.
  const none = { ...base(), clients: [{ id: 'claude-desktop', kind: 'claude-desktop', label: 'Claude Desktop', config_files: ['~/.config/Claude/claude_desktop_config.json'] }], mcp_servers: [], instructions: [], skills: [] } as unknown as Snapshot;
  assert.ok(!shown(buildReport(none).html).includes('id="testo-unico"') && !aiDocument(none, undefined, null).includes('### Testo da unire'));
});
