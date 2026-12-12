/* Claude Desktop (servers, preferences, folder grants), VS Code and the clients that keep a plain MCP list. */
import { fileURLToPath } from 'node:url';
import type { Builder } from './builder.ts';
import { installedVersion, isDir, isFile, join, list, obj, readJson, readToml, strs, tilde, untilde } from './util.ts';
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
  cov.not_covered.push({ area: 'Connectors of the Claude Desktop account', reason: 'Account connectors are not in the desktop configuration; declare them in the questionnaire.' });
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
    .filter((p): p is string => !!p && isDir(p)).sort();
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
  if (!isDir(wsDir)) cov.not_covered.push({ area: 'VS Code project folders', reason: 'The list of the folders opened in VS Code (workspaceStorage) was not found: .vscode/mcp.json was read only in the project folders of the other platforms; other projects opened only in VS Code were not seen.' });
  // Approval: chat.tools.global.autoApprove (formerly chat.tools.autoApprove) = true runs every tool without asking.
  const auto = (['chat.tools.global.autoApprove', 'chat.tools.autoApprove'] as const).find(k => s[k] === true);
  // Starting permission level of Copilot sessions: "assisted" lets a model decide what to ask, like an auto mode.
  // Other values are not documented by name: logged, not assessed. Manual, the default, does not ask for every tool.
  const level = obj(s['chat.defaultConfiguration']).approvals;
  if (typeof level === 'string' && level !== 'assisted') cov.log('vscode', settingsFile, 'found', `chat.defaultConfiguration approvals = "${level}" is not assessed in this version`);
  const version = installedVersion(cov, id, app(env, 'Microsoft VS Code', 'Visual Studio Code.app', '/usr/share/code'));
  b.clients.push({ id, kind: 'vscode', label: 'VS Code', ...(version ? { version } : {}), config_files: [settingsFile, mcpFile].filter((_, i) => [settings, mcp][i]).map(f => tilde(env, f)),
    // Always explicit: agent mode tools when it is on, none otherwise (an MCP list alone runs no terminal).
    builtin_tools: agentMode ? ['editFiles', 'fetch', 'readFile', 'runInTerminal'] : [],
    permissions: auto ? { mode: 'bypass', evidence: [{ file: tilde(env, settingsFile), key: auto, value: 'true' }] }
      : level === 'assisted' ? { mode: 'auto', evidence: [{ file: tilde(env, settingsFile), key: 'chat.defaultConfiguration.approvals', value: 'assisted' }] } : { mode: 'unknown' },
    ...(working.length ? { working_folders: working } : {}), ...(servers.length ? { mcp_servers: servers } : {}) });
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
   trusted projects, MCP servers. Profiles can override the top level: they are logged, not applied. */
/* No current value asks before every command: on-request and the granular table let the model run commands in the
   sandbox without asking; on-failure is deprecated; untrusted is retired (Codex 0.149: it refuses to start with it). */
const CODEX_APPROVAL: Record<string, string> = { 'on-request': 'auto', 'on-failure': 'auto', granular: 'auto', never: 'bypass' };
export function codexCli(b: Builder) {
  const { env, cov } = b;
  const dir = join(env.home, '.codex'), file = join(dir, 'config.toml');
  const cfg = readToml(cov, 'codex-cli', file);
  if (!cfg) return;
  const id = 'codex-cli', rel = tilde(env, file);
  const servers = Object.entries(obj(cfg.mcp_servers)).sort().map(([n, raw]) => b.mcp(id, n, raw, 'user', file));
  const mode = typeof cfg.sandbox_mode === 'string' ? cfg.sandbox_mode : undefined;
  const ww = obj(cfg.sandbox_workspace_write);
  const roots = strs(ww.writable_roots);
  // Trusted projects ([projects."<path>"] trust_level = "trusted") are where Codex works; writable roots too.
  const projects = Object.keys(obj(cfg.projects)).filter(p => isDir(p)).sort();
  const working = [...new Set([...projects, ...roots.filter(r => isDir(r))])];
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
  b.clients.push({
    id, kind: 'codex-cli', label: 'Codex CLI', config_files: [rel],
    builtin_tools: ['apply_patch', 'shell', ...(web ? ['web_search'] : [])],
    permissions: approval ? { mode: CODEX_APPROVAL[approval] ?? 'unknown', evidence: [{ file: rel, key: 'approval_policy', value: approval }] } : { mode: 'unknown' },
    // Without sandbox_mode the default depends on the folder (read-only, or workspace-write once trusted): not known.
    // On native Windows the Codex sandbox runs only when [windows] sandbox names one (elevated or unelevated).
    sandbox: mode ? { present: true, enabled: mode !== 'danger-full-access' && (env.os !== 'windows' || typeof obj(cfg.windows).sandbox === 'string'),
      ...(mode === 'workspace-write' && roots.length ? { filesystem: { allow_write: roots.map(r => tilde(env, r)) } } : {}),
      network: { restricted: mode === 'read-only' ? true : mode === 'workspace-write' ? ww.network_access !== true : false } } : { present: false, enabled: null },
    ...(working.length ? { working_folders: working.map(p => tilde(env, p)) } : {}),
    ...(servers.length ? { mcp_servers: servers } : {}),
  });
}
