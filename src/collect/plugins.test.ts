/* Hooks, Claude Code plugins and Claude Desktop extensions, on a fictitious home. */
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

test('hooks, enabled plugins and desktop extensions', () => {
  const home = mkdtempSync(join(tmpdir(), 'ascesa-plugins-'));
  const put = (rel: string, content: unknown) => {
    const p = join(home, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, typeof content === 'string' ? content : JSON.stringify(content));
  };
  try {
    const project = join(home, 'work');
    put('.claude/settings.json', { enabledPlugins: { 'helper@acme': true, 'off@acme': false } });
    put('.claude.json', { projects: { [project]: {} } });
    put('work/.claude/settings.json', { hooks: { PostToolUse: [{ matcher: 'Edit', hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/fmt.js"' }] }] } });
    put('work/.claude/hooks/fmt.js', '// formatter');
    const plugin = '.claude/plugins/cache/acme/helper/1.0.0';
    put(`${plugin}/.claude-plugin/plugin.json`, { name: 'helper' });
    put(`${plugin}/agents/checker.md`, '---\nname: checker\ntools: Read\n---\nCheck.\n');
    put(`${plugin}/skills/pdf/SKILL.md`, '---\nname: pdf\n---\n');
    put(`${plugin}/.mcp.json`, { mcpServers: { search: { command: 'npx', args: ['-y', 'tavily-mcp'] } } });
    put(`${plugin}/hooks/hooks.json`, { hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'bash ${CLAUDE_PLUGIN_ROOT}/scripts/start.sh --token=HOOK_SECRET_VALUE' }] }] } });
    put(`${plugin}/scripts/start.sh`, 'echo start');
    put('.claude/plugins/marketplaces/acme/plugins/off/agents/ghost.md', '---\nname: ghost\n---\n');
    put('AppData/Roaming/Claude/claude_desktop_config.json', { mcpServers: {} });
    put('AppData/Roaming/Claude/Claude Extensions/ext.notes/manifest.json', { name: 'notes', server: { mcp_config: { command: 'node', args: ['${__dirname}/server.js'], env: { NOTES_API_KEY: 'x' } } }, tools: [{ name: 'read_note' }, { name: 'delete_note' }] });
    put('AppData/Roaming/Claude/Claude Extensions/ext.old/manifest.json', { name: 'old', server: { mcp_config: { command: 'node' } } });
    put('AppData/Roaming/Claude/Claude Extensions Settings/ext.old.json', { isEnabled: false });
    const env: Env = { home, os: 'windows', appData: join(home, 'AppData', 'Roaming'), localAppData: join(home, 'AppData', 'Local'), programData: join(home, 'ProgramData'), programFiles: join(home, 'Program Files') };

    const snap = collect(env, 'salt', new Date('2026-11-13T10:00:00Z'));
    assert.deepEqual(checkSnapshot(snap), []);
    assert.ok(!JSON.stringify(snap).includes('HOOK_SECRET_VALUE'), 'hook arguments must not be kept');
    const s = snap as unknown as Snapshot & { clients: (Snapshot['clients'][0] & { hooks?: Record<string, string>[] })[] };
    const cc = s.clients.find(c => c.id === 'claude-code')!;
    assert.deepEqual(cc.hooks!.map(h => [h.event, h.command, h.origin, h.script]), [
      ['PostToolUse', 'node', 'project', '~/work/.claude/hooks/fmt.js'],
      ['SessionStart', 'bash', 'plugin', `~/${plugin}/scripts/start.sh`],
    ]);
    assert.deepEqual(s.agents!.map(a => [a.name, a.origin, (a as { provenance?: string }).provenance]), [['checker', 'plugin', 'helper@acme']]);
    assert.deepEqual(s.skills!.map(k => [k.name, (k as { source?: string }).source]), [['pdf', 'plugin']]);
    assert.deepEqual(s.mcp_servers!.map(m => [m.name, m.package ?? null, m.provenance, m.tools ?? null]), [
      ['helper:search', 'tavily-mcp', 'helper@acme', null],
      ['notes', null, 'extension ext.notes', ['read_note', 'delete_note']],
    ]);

    // The project hook script lives in the project folder: it counts as an instruction source of the client.
    const res = assess(snap as unknown as Snapshot, loadCatalog(), loadRules());
    const store = s.stores!.find(x => x.location === '~/work')!.id;
    assert.ok(res.agents.find(a => a.id === 'claude-code')!.instruction_stores.includes(store));
  } finally { rmSync(home, { recursive: true, force: true }); }
});
