/* Claude Desktop (servers, preferences, folder grants), VS Code and the clients that keep a plain MCP list. */
import type { Builder } from './builder.ts';
import { installedVersion, isDir, join, list, obj, readJson, strs, tilde } from './util.ts';
import type { VersionPlace } from './util.ts';
import type { Env } from './util.ts';

/* Where each product keeps its version (1.8). Windows per-user installs, macOS apps, Linux packages. */
const app = (env: Env, win: string, mac: string, linux: string): VersionPlace[] => env.os === 'windows'
  ? [{ package: join(env.localAppData, 'Programs', win, 'resources', 'app', 'package.json') }]
  : env.os === 'macos' ? [{ package: join('/Applications', mac, 'Contents', 'Resources', 'app', 'package.json') }] : [{ package: join(linux, 'resources', 'app', 'package.json') }];

export function claudeDesktop(b: Builder) {
  const { env, cov } = b;
  const dirs = env.os === 'windows'
    ? [join(env.appData, 'Claude'), ...list(join(env.localAppData, 'Packages')).filter(d => /^Claude_/i.test(d)).map(d => join(env.localAppData, 'Packages', d, 'LocalCache', 'Roaming', 'Claude'))]
    : env.os === 'macos' ? [join(env.home, 'Library', 'Application Support', 'Claude')] : [join(env.home, '.config', 'Claude')];
  const found = dirs.map(d => ({ d, cfg: readJson(cov, 'claude-desktop', join(d, 'claude_desktop_config.json')) })).filter(x => x.cfg);
  if (!found.length) return;
  const { d, cfg } = found[0];
  const file = join(d, 'claude_desktop_config.json');
  const id = 'claude-desktop';
  const pref = obj(cfg!.preferences);
  const flag = (...keys: string[]) => (keys.some(k => pref[k] === true) ? true : keys.some(k => k in pref) ? false : null);

  const servers = Object.entries(obj(cfg!.mcpServers)).sort().map(([n, raw]) => b.mcp(id, n, raw, 'user', file));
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
  const servers = [
    ...Object.entries(obj(obj(settings?.mcp).servers)).sort().map(([n, raw]) => b.mcp(id, n, raw, 'user', settingsFile)),
    ...Object.entries(obj(mcp?.servers)).sort().map(([n, raw]) => b.mcp(id, n, raw, 'user', mcpFile)),
  ];
  // VS Code is an agent only through its extensions or its own MCP list.
  if (!servers.length) return;
  const version = installedVersion(cov, id, app(env, 'Microsoft VS Code', 'Visual Studio Code.app', '/usr/share/code'));
  b.clients.push({ id, kind: 'vscode', label: 'VS Code', ...(version ? { version } : {}), config_files: [settingsFile, mcpFile].filter((_, i) => [settings, mcp][i]).map(f => tilde(env, f)), mcp_servers: servers });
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
  for (const [kind, file] of [['codex-cli', join(env.home, '.codex', 'config.toml')], ['continue', join(env.home, '.continue', 'config.yaml')]]) {
    if (list(join(file, '..')).length) cov.log(kind, file, 'unsupported', 'client found, not read in this version');
    else cov.log(kind, file, 'absent');
  }
}
