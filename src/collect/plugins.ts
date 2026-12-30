/* Claude Code plugins, from the official formats: enabled in settings "enabledPlugins" ("name@marketplace": true). A
   marketplace on disk is only a catalogue: what counts is what is enabled. Each plugin may bring agents, skills,
   commands, MCP servers and hooks. */
import type { Builder } from './builder.ts';
import { hooksFrom } from './hooks.ts';
import { filesUnder } from './instructions.ts';
import { safeRule } from './safe.ts';
import { commandName, skill } from './skills.ts';
import { claudeDir, frontmatter, isDir, isFile, join, list, obj, read, readJson, strs } from './util.ts';

const SRC = 'claude-code';

/* The tools a definition lists (Read, Bash(git log:*)), each in its safe form. Commas inside brackets do not split. */
export const toolList = (tools: string) => (tools.match(/(?:\([^)]*\)|[^,(])+/g) ?? []).map(t => t.trim()).filter(Boolean).map(safeRule);

/* Where an enabled plugin lives: the install record, the cache, or the marketplace folder. */
function pluginRoot(dir: string, name: string, market: string): string | undefined {
  const key = `${name}@${market}`;
  const installed = (() => { try { return JSON.parse(read(join(dir, 'installed_plugins.json'))); } catch { return undefined; } })();
  const found: string[] = [];
  const walk = (v: unknown, k?: string) => {
    if (Array.isArray(v)) v.forEach(x => walk(x, k));
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (k === key && typeof o.installPath === 'string') found.push(o.installPath);
      for (const [kk, x] of Object.entries(o)) walk(x, kk === 'installPath' ? k : kk.includes('@') ? kk : k);
    }
  };
  walk(installed);
  const cache = join(dir, 'cache', market, name);
  const versions = list(cache).filter(v => isDir(join(cache, v))).map(v => join(cache, v));
  return [...found, ...versions.reverse(), cache, join(dir, 'marketplaces', market, 'plugins', name), join(dir, 'marketplaces', market, 'external_plugins', name), join(dir, 'marketplaces', market, name)]
    .find(p => isDir(p) && (isDir(join(p, '.claude-plugin')) || ['agents', 'skills', 'commands', 'hooks'].some(x => isDir(join(p, x))) || isFile(join(p, '.mcp.json'))));
}

/* still: no command runs while a skill is loaded. */
export function plugins(b: Builder, client: string, enabled: string[], still = false) {
  const { env, cov } = b;
  const dir = join(claudeDir(env), 'plugins');
  const servers: string[] = [], skills: string[] = [], hooks: Record<string, unknown>[] = [];
  if (!enabled.length) {
    if (list(join(dir, 'marketplaces')).length) cov.log(SRC, join(dir, 'marketplaces'), 'skipped', 'marketplace catalogues only: no plugin enabled');
    return { servers, skills, hooks };
  }
  for (const key of enabled) {
    const [name, market = ''] = key.split('@');
    const root = pluginRoot(dir, name, market);
    if (!root) { cov.log(SRC, join(dir, 'cache', market, name), 'absent', `plugin ${key} enabled but not found on disk`); continue; }
    cov.log(SRC, root, 'found', `plugin ${key}`);
    const vars = { CLAUDE_PLUGIN_ROOT: root };
    for (const f of list(join(root, 'agents')).filter(f => f.endsWith('.md'))) {
      let fm: Record<string, string> = {}, body = '';
      try { body = read(join(root, 'agents', f)); fm = frontmatter(body); } catch { continue; }
      const tools = fm.tools ? toolList(fm.tools) : undefined, without = fm.disallowedTools ? toolList(fm.disallowedTools) : undefined;
      const n = fm.name || f.replace(/\.md$/, '');
      b.agents.push({ id: b.ids.make('ag', `${name}-${n}`), client, name: n, defined_by: 'subagent-file', origin: 'plugin', provenance: key,
        path: b.tildePath(join(root, 'agents', f)), ...(tools ? { tools } : {}), ...(without ? { denied_tools: without } : {}), digest: b.print(body) });
    }
    const add = (file: string, n: string, whole: boolean) => { const k = skill(b, client, file, n, 'plugin', { provenance: key, vars, whole, still }); skills.push(k.id); hooks.push(...k.hooks); };
    for (const s of list(join(root, 'skills')).filter(s => isFile(join(root, 'skills', s, 'SKILL.md')))) add(join(root, 'skills', s, 'SKILL.md'), s, true);
    for (const f of filesUnder(join(root, 'commands'), /\.md$/i)) add(f, commandName(f), false);
    const manifest = readJson(cov, SRC, join(root, '.claude-plugin', 'plugin.json'));
    const mcpFile = isFile(join(root, '.mcp.json')) ? join(root, '.mcp.json') : undefined;
    const mcp = { ...obj(mcpFile ? readJson(cov, SRC, mcpFile)?.mcpServers : undefined), ...obj(manifest?.mcpServers) };
    for (const [n, raw] of Object.entries(mcp).sort()) {
      const id = b.mcp(client, `${name}:${n}`, raw, 'extension', mcpFile ?? join(root, '.claude-plugin', 'plugin.json'));
      b.mcp_servers[b.mcp_servers.length - 1].provenance = key;
      servers.push(id);
    }
    const hookFile = join(root, 'hooks', 'hooks.json');
    if (isFile(hookFile)) {
      const h = readJson(cov, SRC, hookFile);
      hooks.push(...hooksFrom(b, hookFile, h && 'hooks' in h ? h : { hooks: h }, 'plugin', vars, key));
    }
  }
  return { servers, skills, hooks };
}

export const enabledPlugins = (settings: (Record<string, unknown> | undefined)[]) =>
  [...new Set(settings.flatMap(s => Object.entries(obj(s?.enabledPlugins)).filter(([, v]) => v === true).map(([k]) => k)))].sort();
export { strs };
