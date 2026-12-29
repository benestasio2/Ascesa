/* Claude Code hooks and plugins, from the official formats.
   Hooks: settings "hooks": { Event: [ { matcher, hooks: [ { type: "command", command } ] } ] }; only the executable
   name and the script path are kept, never the arguments (they can hold secrets).
   Plugins: enabled in settings "enabledPlugins" ("name@marketplace": true). A marketplace on disk is only a
   catalogue: what counts is what is enabled. Each plugin may bring agents, skills, MCP servers and hooks. */
import { readFileSync } from 'node:fs';
import type { Builder } from './builder.ts';
import { safeMatcher, safeProgram, safeRule } from './safe.ts';
import { claudeDir, commandSignals, frontmatter, isDir, isFile, join, list, obj, readJson, strs } from './util.ts';

const SRC = 'claude-code';
const SCRIPT = /\.(js|mjs|cjs|ts|py|sh|bash|ps1|bat|cmd|rb|pl)$/i;

/* Splits a command line respecting quotes; expands the variables a hook can use for its own location. */
function tokens(cmd: string, vars: Record<string, string>): string[] {
  const out = (cmd.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map(t => t.replace(/^["']|["']$/g, ''));
  return out.map(t => t.replace(/\$\{?(\w+)\}?/g, (m, v) => vars[v] ?? m).replace(/^~(?=[\\/])/, vars.HOME ?? '~'));
}

/* The tools a definition lists (Read, Bash(git log:*)), each in its safe form. Commas inside brackets do not split. */
export const toolList = (tools: string) => (tools.match(/(?:\([^)]*\)|[^,(])+/g) ?? []).map(t => t.trim()).filter(Boolean).map(safeRule);

export function hooksFrom(b: Builder, settings: Record<string, unknown> | undefined, origin: 'user' | 'project' | 'plugin' | 'managed', vars: Record<string, string>, provenance?: string) {
  const out: Record<string, unknown>[] = [];
  for (const [event, groups] of Object.entries(obj(obj(settings).hooks)).sort()) {
    for (const g of Array.isArray(groups) ? groups : []) {
      const matcher = typeof obj(g).matcher === 'string' ? obj(g).matcher as string : undefined;
      for (const h of Array.isArray(obj(g).hooks) ? obj(g).hooks as unknown[] : []) {
        const cmd = obj(h).command;
        if (typeof cmd !== 'string') continue;
        const t = tokens(cmd, { HOME: b.env.home, ...vars });
        if (!t.length) continue;
        out.push(hookEntry(b, event, matcher, cmd, t, origin, provenance));
      }
    }
  }
  return out;
}

/* One command the client runs by itself: the executable name, the script it names, and the signals of the command and
   of the script (read only to look for them, never kept). */
function hookEntry(b: Builder, event: string, matcher: string | undefined, cmd: string, t: string[], origin: string, provenance?: string) {
  const script = [t[0], ...t.slice(1)].find(x => SCRIPT.test(x) && isFile(x));
  let body = '';
  if (script) try { body = readFileSync(script, 'utf8'); } catch { /* unreadable: the command alone */ }
  const signals = [...new Set([...commandSignals(cmd), ...commandSignals(body)])].sort();
  // Variables written before the program (KEY=value node hook.js) are not the program.
  const program = t.find(x => !/^[A-Za-z_]\w*=/.test(x) && x !== 'env') ?? '';
  return { event, ...(matcher ? { matcher: safeMatcher(matcher) } : {}), command: safeProgram(program),
    ...(script ? { script: b.tildePath(script) } : {}), origin, ...(provenance ? { provenance } : {}), ...(signals.length ? { signals } : {}) };
}

/* Other settings that run a command by themselves (Claude Code): the status line and the credential helpers. */
const COMMAND_FIELDS: [string, (s: Record<string, unknown>) => unknown][] = [['statusLine', s => obj(s.statusLine).command], ['apiKeyHelper', s => s.apiKeyHelper],
  ['awsAuthRefresh', s => s.awsAuthRefresh], ['awsCredentialExport', s => s.awsCredentialExport], ['otelHeadersHelper', s => s.otelHeadersHelper]];
export function commandFieldsFrom(b: Builder, settings: Record<string, unknown> | undefined, origin: 'user' | 'project' | 'plugin' | 'managed', vars: Record<string, string>) {
  const out: Record<string, unknown>[] = [];
  for (const [event, get] of COMMAND_FIELDS) {
    const cmd = get(obj(settings));
    if (typeof cmd !== 'string') continue;
    const t = tokens(cmd, { HOME: b.env.home, ...vars });
    if (t.length) out.push(hookEntry(b, event, undefined, cmd, t, origin));
  }
  return out;
}

/* Where an enabled plugin lives: the install record, the cache, or the marketplace folder. */
function pluginRoot(dir: string, name: string, market: string): string | undefined {
  const key = `${name}@${market}`;
  const installed = (() => { try { return JSON.parse(readFileSync(join(dir, 'installed_plugins.json'), 'utf8')); } catch { return undefined; } })();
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

export function plugins(b: Builder, client: string, enabled: string[]) {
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
      let fm: Record<string, string> = {};
      try { fm = frontmatter(readFileSync(join(root, 'agents', f), 'utf8')); } catch { continue; }
      const tools = fm.tools ? toolList(fm.tools) : undefined, without = fm.disallowedTools ? toolList(fm.disallowedTools) : undefined;
      const n = fm.name || f.replace(/\.md$/, '');
      b.agents.push({ id: b.ids.make('ag', `${name}-${n}`), client, name: n, defined_by: 'subagent-file', origin: 'plugin', provenance: key,
        path: b.tildePath(join(root, 'agents', f)), ...(tools ? { tools } : {}), ...(without ? { denied_tools: without } : {}) });
    }
    for (const s of list(join(root, 'skills')).filter(s => isFile(join(root, 'skills', s, 'SKILL.md')))) {
      const sid = b.ids.make('sk', `${name}-${s}`);
      b.skills.push({ id: sid, client, name: s, source: 'plugin', path: b.tildePath(join(root, 'skills', s, 'SKILL.md')), provenance: key });
      skills.push(sid);
    }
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
      hooks.push(...hooksFrom(b, h && 'hooks' in h ? h : { hooks: h }, 'plugin', vars, key));
    }
  }
  return { servers, skills, hooks };
}

export const enabledPlugins = (settings: (Record<string, unknown> | undefined)[]) =>
  [...new Set(settings.flatMap(s => Object.entries(obj(s?.enabledPlugins)).filter(([, v]) => v === true).map(([k]) => k)))].sort();
export { strs };
