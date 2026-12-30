/* Claude Desktop (servers, preferences, folder grants), VS Code and the clients that keep a plain MCP list. */
import { fileURLToPath } from 'node:url';
import type { Builder } from './builder.ts';
import { codexAddresses, geminiAddresses, vscodeAddresses } from './endpoints.ts';
import { ruleEffect } from '../engine/permissions.ts';
import { safeRule } from './safe.ts';
import { installedVersion, isDir, isFile, join, list, obj, readJson, readText, readToml, strs, tilde, untilde } from './util.ts';
import type { VersionPlace } from './util.ts';
import type { Env } from './util.ts';

/* Where each product keeps its version (1.8). Windows per-user installs, macOS apps, Linux packages. */
const app = (env: Env, win: string, mac: string, linux: string): VersionPlace[] => env.os === 'windows'
  ? [{ package: join(env.localAppData, 'Programs', win, 'resources', 'app', 'package.json') }]
  : env.os === 'macos' ? [{ package: join('/Applications', mac, 'Contents', 'Resources', 'app', 'package.json') }] : [{ package: join(linux, 'resources', 'app', 'package.json') }];

/* Claude Desktop folders in the order the app reads them. The Store (MSIX) build keeps its data in the package's
   virtualised folder and reads only that configuration: a %APPDATA%\Claude file next to it is not used. */
export function claudeDesktopDirs(env: Env): string[] {
  if (env.os === 'macos') return [join(env.home, 'Library', 'Application Support', 'Claude')];
  if (env.os === 'linux') return [join(env.home, '.config', 'Claude')];
  const pkgs = join(env.localAppData, 'Packages');
  const store = list(pkgs).filter(d => /^Claude_/i.test(d)).sort().map(d => join(pkgs, d, 'LocalCache', 'Roaming', 'Claude'));
  return [...store, join(env.appData, 'Claude')];
}

/* The configuration file the app actually uses: the first one present in claudeDesktopDirs order. */
export function claudeDesktopConfig(env: Env): { dir: string; file: string; unused: string[] } | undefined {
  const files = claudeDesktopDirs(env).map(dir => ({ dir, file: join(dir, 'claude_desktop_config.json') })).filter(x => isFile(x.file));
  return files.length ? { ...files[0], unused: files.slice(1).map(x => x.file) } : undefined;
}

export function claudeDesktop(b: Builder) {
  const { env, cov } = b;
  const eff = claudeDesktopConfig(env);
  if (!eff) { for (const d of claudeDesktopDirs(env)) cov.log('claude-desktop', join(d, 'claude_desktop_config.json'), 'absent'); return; }
  const { dir: d, file } = eff;
  for (const f of eff.unused) cov.log('claude-desktop', f, 'skipped', `not read by the app: it uses ${tilde(env, file)}`);
  const cfg = readJson(cov, 'claude-desktop', file);
  if (!cfg) return;
  const id = 'claude-desktop';
  const pref = obj(cfg.preferences);
  const flag = (...keys: string[]) => (keys.some(k => pref[k] === true) ? true : keys.some(k => k in pref) ? false : null);

  const servers = Object.entries(obj(cfg.mcpServers)).sort().map(([n, raw]) => b.mcp(id, n, raw, 'user', file));
  // Folder grants to remote sessions and cloud routines: they outlive the session or the routine.
  for (const [sid, folders] of Object.entries(obj(pref.remoteSessionFolderGrants)).sort())
    b.grants.push({ id: b.ids.make('grant', sid), client: id, grantee: { kind: 'remote-session', ref: sid }, folders: strs(folders).map(f => tilde(env, f)) });
  for (const [rid, g] of Object.entries(obj(pref.routineFolderGrants)).sort())
    b.grants.push({ id: b.ids.make('grant', rid), client: id, grantee: { kind: 'routine', ref: rid }, folders: strs(obj(g).folders).map(f => tilde(env, f)) });
  b.grants.filter(g => g.client === id).forEach(g => (g.folders as string[]).forEach(f => b.store(f.startsWith('~') ? join(env.home, f.slice(1)) : f)));

  // Desktop extensions: each folder has a manifest with the server command and the declared tools; a disabled one is skipped.
  const ext = join(d, 'Claude Extensions');
  for (const x of list(ext).filter(x => isDir(join(ext, x)))) {
    const manifestFile = join(ext, x, 'manifest.json');
    const m = readJson(cov, 'claude-desktop', manifestFile);
    if (!m) continue;
    const state = readJson(cov, 'claude-desktop', join(d, 'Claude Extensions Settings', `${x}.json`));
    if (state && state.isEnabled === false) { cov.log('claude-desktop', manifestFile, 'skipped', `extension ${x} installed but disabled`); continue; }
    const name = typeof m.name === 'string' ? m.name : x;
    servers.push(b.mcp(id, name, obj(obj(m.server).mcp_config), 'extension', manifestFile));
    const srv = b.mcp_servers[b.mcp_servers.length - 1];
    srv.provenance = `extension ${x}`;
    const tools = (Array.isArray(m.tools) ? m.tools : []).map(t => obj(t).name).filter((t): t is string => typeof t === 'string');
    if (tools.length) srv.tools = tools;
  }
  const version = installedVersion(cov, id, env.os === 'windows' ? [{ dirs: join(env.localAppData, 'AnthropicClaude'), prefix: 'app-' }]
    : env.os === 'macos' ? [{ plist: '/Applications/Claude.app/Contents/Info.plist' }] : []);
  b.clients.push({
    id, kind: 'claude-desktop', label: 'Claude Desktop', ...(version ? { version } : {}), config_files: [tilde(env, file)],
    permissions: { mode: 'unknown' }, sandbox: { present: false, enabled: null },
    features: {
      browser: flag('chromeExtensionEnabled', 'coworkBrowserToolsEnabled'),
      web_search: flag('coworkWebSearchEnabled'),
      scheduled_tasks: flag('coworkScheduledTasksEnabled', 'ccdScheduledTasksEnabled'),
      remote_access: typeof pref.remoteToolsDeviceName === 'string' ? true : 'remoteToolsDeviceName' in pref ? false : null,
    },
    ...(servers.length ? { mcp_servers: servers } : {}),
  });
  cov.not_covered.push({ area: 'Connectors of the Claude Desktop account', reason: 'Account connectors (Gmail, Drive…) are not in the files of the computer.' });
}

const AGENT_EXTENSIONS: Record<string, string> = {
  'anthropic.claude-code': 'Claude Code (assessed as Claude Code: same settings)',
  'github.copilot-chat': 'GitHub Copilot Chat (agent tools not in the catalog yet)',
  'saoudrizwan.claude-dev': 'Cline', 'continue.continue': 'Continue', 'rooveterinaryinc.roo-cline': 'Roo Code',
};

export function vscode(b: Builder) {
  const { env, cov } = b;
  const userDir = env.os === 'windows' ? join(env.appData, 'Code', 'User') : env.os === 'macos' ? join(env.home, 'Library', 'Application Support', 'Code', 'User') : join(env.home, '.config', 'Code', 'User');
  const settingsFile = join(userDir, 'settings.json'), mcpFile = join(userDir, 'mcp.json');
  const settings = readJson(cov, 'vscode', settingsFile), mcp = readJson(cov, 'vscode', mcpFile);
  const extDir = join(env.home, '.vscode', 'extensions');
  const exts = list(extDir).map(e => e.toLowerCase().replace(/-\d[\w.-]*$/, '')).filter(e => e in AGENT_EXTENSIONS);
  if (!settings && !mcp && !isDir(extDir)) return;
  if (exts.length) cov.log('vscode', extDir, 'found', 'agent extensions: ' + [...new Set(exts)].sort().map(e => AGENT_EXTENSIONS[e]).join('; '));
  const id = 'vscode';
  const s = obj(settings);
  const servers = [
    ...Object.entries(obj(obj(s.mcp).servers)).sort().map(([n, raw]) => b.mcp(id, n, raw, 'user', settingsFile)),
    ...Object.entries(obj(mcp?.servers)).sort().map(([n, raw]) => b.mcp(id, n, raw, 'user', mcpFile)),
  ];
  // Agent mode (chat.agent.enabled): VS Code itself runs tools (terminal, fetch, file edits), with or without servers.
  const agentMode = s['chat.agent.enabled'] === true || (s['chat.agent.enabled'] !== false && exts.includes('github.copilot-chat'));

  // Project folders: VS Code keeps one workspace.json per folder opened, in workspaceStorage. Their .vscode/mcp.json
  // servers run in that folder. Without the list, the project servers are not seen, and the coverage says so.
  const wsDir = join(userDir, 'workspaceStorage');
  const working: string[] = [];
  const folders = list(wsDir).map(h => readJson(cov, 'vscode', join(wsDir, h, 'workspace.json'))).map(w => (w && typeof w.folder === 'string' ? w.folder : undefined))
    .filter((u): u is string => !!u && u.startsWith('file:')).map(u => { try { return fileURLToPath(u); } catch { return undefined; } })
    .filter((p): p is string => !!p && cov.folder('vscode', p)).sort();
  if (!isDir(wsDir)) cov.log('vscode', wsDir, 'absent', 'list of the folders opened in VS Code not found: servers in .vscode/mcp.json seen only in the project folders of the other platforms');
  // Project folders the other platforms already list: their .vscode/mcp.json is read too, when it exists (no disk walk).
  const known = b.clients.flatMap(c => strs(c.working_folders)).map(p => untilde(env, p))
    .filter(p => !folders.some(f => f.toLowerCase() === p.toLowerCase()) && isFile(join(p, '.vscode', 'mcp.json')));
  for (const p of [...new Set([...folders, ...known])].sort()) {
    working.push(tilde(env, p)); b.store(p);
    const f = join(p, '.vscode', 'mcp.json');
    for (const [n, raw] of Object.entries(obj(readJson(cov, 'vscode', f)?.servers)).sort()) servers.push(b.mcp(id, n, raw, 'project', f));
  }

  // Discovery (chat.mcp.discovery.enabled): VS Code also starts the servers configured in other apps. true = every
  // source; an object names them. Read from the same files those apps use.
  const disc = s['chat.mcp.discovery.enabled'];
  const on = (k: string) => disc === true || (typeof disc === 'object' && disc !== null && obj(disc)[k] === true);
  const sources: [string, string, string][] = [
    ['claude-desktop', claudeDesktopConfig(env)?.file ?? join(claudeDesktopDirs(env).at(-1)!, 'claude_desktop_config.json'), 'mcpServers'],
    ['cursor-global', join(env.home, '.cursor', 'mcp.json'), 'mcpServers'],
    ['windsurf', join(env.home, '.codeium', 'windsurf', 'mcp_config.json'), 'mcpServers'],
  ];
  for (const [k, f, key] of sources.filter(x => on(x[0]))) {
    const cfg = readJson(cov, 'vscode', f);
    for (const [n, raw] of Object.entries(obj(cfg?.[key])).sort()) { servers.push(b.mcp(id, n, raw, 'user', f)); b.mcp_servers[b.mcp_servers.length - 1].provenance = `discovered from ${k}`; }
  }

  // VS Code is an agent through agent mode, its extensions or its own MCP list.
  if (!servers.length && !agentMode) return;
  vscodeAddresses(b, id, s, settingsFile);
  if (!isDir(wsDir)) cov.not_covered.push({ area: 'VS Code project folders', reason: 'The list of the folders opened in VS Code (workspaceStorage) was not found: .vscode/mcp.json was read only in the project folders of the other platforms; other projects opened only in VS Code were not seen.' });
  // Approval: chat.tools.global.autoApprove (formerly chat.tools.autoApprove) = true runs every tool without asking.
  const auto = (['chat.tools.global.autoApprove', 'chat.tools.autoApprove'] as const).find(k => s[k] === true);
  // Starting permission level of Copilot sessions: "assisted" lets a model decide what to ask a person. Without it the
  // level is Manual: a person confirms what no rule covers. Other values are not documented by name: logged, not assessed.
  const level = obj(s['chat.defaultConfiguration']).approvals;
  // Commands and addresses that run without asking (true), or that always ask (false).
  const file = tilde(env, settingsFile), rules: { list: 'allow' | 'ask'; key: string; value: string }[] = [];
  const said = (v: unknown, k: string) => (typeof v === 'object' && v !== null ? obj(v)[k] : v);
  if (s['chat.tools.terminal.enableAutoApprove'] !== false) for (const [k, v] of Object.entries(obj(s['chat.tools.terminal.autoApprove'])).sort()) {
    const on = said(v, 'approve');
    if (typeof on === 'boolean') for (const cmd of commandsOf(k)) rules.push({ list: on ? 'allow' : 'ask', key: 'chat.tools.terminal.autoApprove', value: safeRule(`runInTerminal(${cmd})`) });
  }
  const urls = s['chat.tools.urls.autoApprove'];
  if (urls === true) rules.push({ list: 'allow', key: 'chat.tools.urls.autoApprove', value: 'fetch' });
  for (const [k, v] of Object.entries(obj(urls)).sort()) if (said(v, 'approveRequest') === true) rules.push({ list: 'allow', key: 'chat.tools.urls.autoApprove', value: safeRule(`fetch(domain:${k.replace(/^[a-z*]+:\/\//i, '').replace(/[/?#].*$/, '') || '*'})`) });
  const listOf = (l: 'allow' | 'ask') => [...new Set(rules.filter(r => r.list === l).map(r => r.value))].sort();
  const ruled = { ...(listOf('allow').length ? { allow: listOf('allow') } : {}), ...(listOf('ask').length ? { ask: listOf('ask') } : {}) };
  const ruleEv = rules.filter(r => r.list === 'allow' && (e => e.out || e.act)(ruleEffect(r.value, true))).map(r => ({ file, key: r.key, value: r.value }));
  if (typeof level === 'string' && level !== 'assisted') cov.log('vscode', settingsFile, 'found', `chat.defaultConfiguration approvals = "${level}" is not assessed in this version`);
  const version = installedVersion(cov, id, app(env, 'Microsoft VS Code', 'Visual Studio Code.app', '/usr/share/code'));
  b.clients.push({ id, kind: 'vscode', label: 'VS Code', ...(version ? { version } : {}), config_files: [settingsFile, mcpFile].filter((_, i) => [settings, mcp][i]).map(f => tilde(env, f)),
    // Always explicit: agent mode tools when it is on, none otherwise (an MCP list alone runs no terminal).
    builtin_tools: agentMode ? ['editFiles', 'fetch', 'readFile', 'runInTerminal'] : [],
    permissions: auto ? { mode: 'bypass', ...ruled, evidence: [{ file, key: auto, value: 'true' }, ...ruleEv] }
      : level === 'assisted' ? { mode: 'filtered', ...ruled, evidence: [{ file, key: 'chat.defaultConfiguration.approvals', value: 'assisted' }, ...ruleEv] }
      : typeof level === 'string' ? { mode: 'unknown', ...ruled } : { mode: 'ask', mode_source: 'default', ...ruled, ...(ruleEv.length ? { evidence: ruleEv } : {}) },
    ...(working.length ? { working_folders: working } : {}), ...(servers.length ? { mcp_servers: servers } : {}) });
}

/* The commands a key of the VS Code list lets run: a prefix, or a regular expression between slashes. Of an expression
   the words written before the first special character are kept, with the alternatives of a group (^git (log|diff)\b): what
   follows is open. One that can match in the middle of a command lets any command run. */
export function commandsOf(key: string): string[] {
  const re = /^\/([\s\S]*)\/[a-z]*$/.exec(key);
  if (!re) return [`${key} *`];
  if (!re[1].startsWith('^')) return ['*'];
  // Reads the literal characters at the start: the text, whether it is all literal, and what is left.
  const literal = (t: string) => {
    let text = '', k = 0;
    for (;;) {
      const m = /^(?:\\s[+*]?|\\([^\w\s])|([\w :=@,"'/-]))/.exec(t.slice(k));
      if (!m || /^[?*{]/.test(t.slice(k + m[0].length))) return { text, rest: t.slice(k) };
      text += m[1] ?? m[2] ?? ' '; k += m[0].length;
      if (t[k] === '+') return { text, rest: t.slice(k + 1) };
    }
  };
  // The end of the words kept: the end of the command, of a word, or the middle of one (what follows completes it).
  const whole = (text: string, rest: string) => (/^\$/.test(rest) ? text.trim() : /^\\b|^$/.test(rest) || !/\S$/.test(text) ? `${text.trim()} *`.trim()
    : rest.startsWith('.') ? `${text}*` : `${text.replace(/\S+$/, '').trim()} *`.trim());
  const walk = (before: string, t: string): string[] => {
    const { text, rest } = literal(t), so = before + text, group = /^\((?:\?:)?((?:[^()\\]|\\.)*)\)(?![?*+{])/.exec(rest);
    if (!group) return [whole(so, rest)];
    return group[1].split('|').flatMap(alt => { const a = literal(alt); return a.rest ? [whole(so + a.text, a.rest)] : walk(so + a.text, rest.slice(group[0].length)); });
  };
  return [...new Set(walk('', re[1].slice(1)))].sort();
}

/* Clients whose MCP list is a plain { mcpServers: {...} } file. */
export function plainMcpClients(b: Builder) {
  const { env, cov } = b;
  const clients: [string, string, string][] = [
    ['cursor', 'Cursor', join(env.home, '.cursor', 'mcp.json')],
    ['windsurf', 'Windsurf', join(env.home, '.codeium', 'windsurf', 'mcp_config.json')],
    ['gemini-cli', 'Gemini CLI', join(env.home, '.gemini', 'settings.json')],
    ['lm-studio', 'LM Studio', join(env.home, '.lmstudio', 'mcp.json')],
  ];
  for (const [kind, label, file] of clients) {
    const cfg = readJson(cov, kind, file);
    if (!cfg) continue;
    const servers = Object.entries(obj(cfg.mcpServers)).sort().map(([n, raw]) => b.mcp(kind, n, raw, 'user', file));
    if (kind === 'gemini-cli') geminiAddresses(b, kind, cfg, file);
    const version = kind === 'cursor' ? installedVersion(cov, kind, app(env, 'cursor', 'Cursor.app', '/usr/share/cursor')) : undefined;
    b.clients.push({ id: kind, kind, label, ...(version ? { version } : {}), config_files: [tilde(env, file)], permissions: { mode: 'unknown' }, ...(servers.length ? { mcp_servers: servers } : {}) });
  }
  for (const [kind, label, file] of [['continue', 'Continue', join(env.home, '.continue', 'config.yaml')]]) {
    if (list(join(file, '..')).length) {
      cov.log(kind, file, 'unsupported', 'client found, not read in this version');
      cov.not_covered.push({ area: label, reason: `${label} is installed but this version does not read its configuration: its servers and permissions were not seen.` });
    } else cov.log(kind, file, 'absent');
  }
}

/* Codex CLI: ~/.codex/config.toml (or $CODEX_HOME). Approval policy, sandbox (mode, network, writable roots),
   trusted projects, MCP servers. Profiles can override the top level: they are logged, not applied. Without a key Codex
   starts with workspace-write and on-request in a folder under version control, and only reads elsewhere: the more open
   of the two is assessed. */
/* No current value asks before every command: on-request and the granular table let the model run commands in the
   sandbox without asking; on-failure is deprecated; untrusted is retired (Codex 0.149: it refuses to start with it). */
const CODEX_APPROVAL: Record<string, string> = { 'on-request': 'auto', 'on-failure': 'auto', granular: 'auto', never: 'bypass' };
export function codexCli(b: Builder) {
  const { env, cov } = b;
  const dir = env.codexDir ?? join(env.home, '.codex'), file = join(dir, 'config.toml');
  const cfg = readToml(cov, 'codex-cli', file);
  if (!cfg) return;
  const id = 'codex-cli', rel = tilde(env, file);
  const servers = Object.entries(obj(cfg.mcp_servers)).sort().map(([n, raw]) => b.mcp(id, n, raw, 'user', file));
  codexAddresses(b, id, cfg, file);
  const written = typeof cfg.sandbox_mode === 'string' ? cfg.sandbox_mode : undefined, mode = written ?? 'workspace-write';
  const ww = obj(cfg.sandbox_workspace_write);
  const roots = strs(ww.writable_roots);
  // Trusted projects ([projects."<path>"] trust_level = "trusted") are where Codex works; writable roots too.
  const projects = Object.keys(obj(cfg.projects)).filter(p => cov.folder('codex-cli', p)).sort();
  const working = [...new Set([...projects, ...roots.filter(r => cov.folder('codex-cli', r))])];
  working.forEach(p => b.store(p));
  const pol = cfg.approval_policy;
  const approval = typeof pol === 'string' ? pol : pol && typeof pol === 'object' && 'granular' in pol ? 'granular' : undefined;
  if (approval === 'untrusted') cov.log('codex-cli', file, 'found', 'approval_policy = "untrusted" is no longer accepted by Codex (retired in 0.149): Codex does not start with it; the approval is not assessed');
  const profiles = Object.keys(obj(cfg.profiles));
  if (profiles.length) cov.log('codex-cli', file, 'found', `${profiles.length} profiles can change approval and sandbox when chosen: the top level is assessed`);
  // Web search is on by default ("cached": results from an index of pages written by anyone; "live" fetches them).
  // Off only with web_search = "disabled", or, without the top-level key, with an older flag set to false.
  const ws = cfg.web_search, old = [obj(cfg.tools).web_search, cfg.web_search_request, obj(cfg.features).web_search_request];
  const web = typeof ws === 'string' ? ws !== 'disabled' : typeof ws === 'boolean' ? ws : !old.includes(false);
  // Rules (rules/*.rules): a prefix_rule with decision "allow" runs the command outside the sandbox without asking.
  const allow: { file: string; value: string }[] = [];
  for (const f of list(join(dir, 'rules')).filter(f => f.endsWith('.rules')).map(f => join(dir, 'rules', f)))
    for (const p of prefixRules(readText(cov, id, f) ?? '')) allow.push({ file: tilde(env, f), value: safeRule(`shell(${p} *)`) });
  const outside = [...new Set(allow.map(r => r.value))].sort(), loose = allow.filter(r => { const e = ruleEffect(r.value, true); return e.out || e.act; });
  // On native Windows the Codex sandbox runs when [windows] sandbox names one; without it the page does not say.
  const boxed = env.os !== 'windows' || typeof obj(cfg.windows).sandbox === 'string';
  b.clients.push({
    id, kind: 'codex-cli', label: 'Codex CLI', config_files: [rel],
    builtin_tools: ['apply_patch', 'shell', ...(web ? ['web_search'] : [])],
    permissions: { mode: CODEX_APPROVAL[approval ?? 'on-request'] ?? 'unknown', mode_source: approval ? 'file' : 'default', ...(outside.length ? { allow: outside } : {}),
      evidence: [...(approval ? [{ file: rel, key: 'approval_policy', value: approval }] : []), ...(written === 'read-only' ? [{ file: rel, key: 'sandbox_mode', value: written }] : []), ...loose.map(r => ({ file: r.file, key: 'prefix_rule', value: r.value }))] },
    sandbox: { present: written !== undefined, enabled: mode === 'danger-full-access' ? false : boxed ? true : written ? false : null,
      ...(mode === 'read-only' ? { filesystem: { allow_write: [] } } : mode === 'workspace-write' && roots.length ? { filesystem: { allow_write: roots.map(r => tilde(env, r)) } } : {}),
      network: { restricted: mode !== 'danger-full-access' && (mode === 'read-only' || ww.network_access !== true) },
      ...(outside.length ? { excluded_commands: outside.map(r => r.slice('shell('.length, -1)) } : {}) },
    ...(working.length ? { working_folders: working.map(p => tilde(env, p)) } : {}),
    ...(servers.length ? { mcp_servers: servers } : {}),
  });
}

/* The commands a rules file of Codex allows, one per alternative: prefix_rule(pattern = ["git", ["fetch", "pull"]],
   decision = "allow"). allow is the decision when none is written. */
export function prefixRules(text: string): string[] {
  const out: string[] = [], plain = text.replace(/^\s*#.*$/gm, '');
  for (const m of plain.matchAll(/prefix_rule\s*\(([\s\S]*?)\n?\s*\)\s*(?=\n|$)/g)) {
    const list = /pattern\s*=\s*(\[(?:[^[\]]|\[[^\]]*\])*\])/.exec(m[1])?.[1], decision = /decision\s*=\s*["'](\w+)["']/.exec(m[1])?.[1] ?? 'allow';
    if (!list || decision !== 'allow') continue;
    let parts: unknown;
    try { parts = JSON.parse(list.replace(/'/g, '"').replace(/,\s*\]/g, ']')); } catch { continue; }
    let combos = [''];
    for (const p of Array.isArray(parts) ? parts : []) combos = combos.flatMap(c => (Array.isArray(p) ? p : [p]).map(x => `${c} ${String(x)}`.trim())).slice(0, 50);
    out.push(...combos.filter(Boolean));
  }
  return out;
}
