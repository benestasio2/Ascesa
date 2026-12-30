/* The local collector: reads the clients' configuration and returns a snapshot. Read-only, offline:
   it starts nothing, never keeps secret values or file contents, and logs every place it looked. */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, platform, release } from 'node:os';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { Builder } from './builder.ts';
import { claudeCode } from './claude-code.ts';
import { cloudState } from './cloud.ts';
import type { CloudFile } from './cloud.ts';
import { claudeDesktop, codexCli, plainMcpClients, vscode } from './desktop-and-others.ts';
import { SYNC_NAME, exists, isDir, isFile, list, obj, onNetwork, ownHome, readJson, tilde, untilde } from './util.ts';
import { credentialStores, gitTrust, projectsAround } from './credentials.ts';
import { ADDRESS_VARS, endpointOf } from './endpoints.ts';
import { instructionFiles } from './instructions.ts';
import { isName, readable, sweeper } from './safe.ts';
import type { Env } from './util.ts';
import { shortName } from '../engine/engine.ts';
import { root } from '../engine/load.ts';

export const COLLECTOR_VERSION = '0.15.0';

export function currentEnv(): Env {
  const home = homedir(), vars = Object.fromEntries(Object.entries(process.env).filter((x): x is [string, string] => ADDRESS_VARS.test(x[0]) && !!x[1]));
  const os = platform() === 'win32' ? 'windows' : platform() === 'darwin' ? 'macos' : 'linux';
  return { home, os, appData: process.env.APPDATA ?? join(home, 'AppData', 'Roaming'),
    localAppData: process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), programData: process.env.ProgramData ?? 'C:\\ProgramData',
    programFiles: process.env.ProgramFiles ?? 'C:\\Program Files',
    ...(process.env.CLAUDE_CONFIG_DIR ? { claudeDir: process.env.CLAUDE_CONFIG_DIR } : {}), ...(process.env.CODEX_HOME ? { codexDir: process.env.CODEX_HOME } : {}), vars };
}

/* The salt is random, created once and kept in the output folder (<out>/.salt), the only place ASCESA writes:
   fingerprints compare between scans saved in the same folder, not across users, and cannot be reversed by guessing. */
export function localSalt(dir: string): string {
  const file = join(dir, '.salt');
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  mkdirSync(dir, { recursive: true });
  const salt = randomBytes(32).toString('hex');
  writeFileSync(file, salt + '\n', { mode: 0o600 });
  return salt;
}

/* given: the state of the Claude account, when the person had it collected (cloud.ts). */
export function collect(env: Env, salt: string, now: Date, given?: CloudFile): Record<string, unknown> {
  const sha = (s: string) => createHash('sha256').update(s).digest('hex');
  const b = new Builder(env, v => sha(salt + ':' + v));
  ownHome(env.home);
  claudeCode(b);
  claudeDesktop(b);
  // Codex before VS Code: VS Code also reads .vscode/mcp.json in the project folders the other platforms list.
  codexCli(b);
  vscode(b);
  plainMcpClients(b);
  instructionFiles(b);
  syncedFolders(b);
  // Projects around the reached folders: credential files by name, and MCP configurations no platform lists, kept as
  // configured but not running (their credentials written in the file still count).
  const KIND_OF: [string[], string, string][] = [[['.cursor', 'mcp.json'], 'cursor', 'mcpServers'], [['.mcp.json'], 'claude-code', 'mcpServers'], [['.vscode', 'mcp.json'], 'vscode', 'servers']];
  projectsAround(b, now, dir => {
    for (const [parts, client, key] of KIND_OF) {
      const f = join(dir, ...parts), loc = tilde(env, f);
      if (b.cov.searched.some(s => s.location === loc)) continue;
      const c = b.clients.find(x => x.kind === client);
      const cfg = isFile(f) ? readJson(b.cov, 'projects-around', f) : undefined;
      if (!c || !cfg) continue;
      for (const [n, raw] of Object.entries(obj(cfg[key])).sort()) c.pending_mcp = [...((c.pending_mcp as unknown[]) ?? []), b.pending(String(c.id), n, raw, f)];
    }
  });
  credentialStores(b);
  const gitTrustAll = gitTrust(b);
  const cloud = cloudState(b, given);
  for (const c of b.clients) { const sel = b.clientSelectors.get(String(c.id)); if (sel?.length) c.credential_selectors = sel; }
  // The addresses the sessions are sent to: once each, and only their host.
  if (env.vars) b.cov.log('environment', 'environment variables', Object.keys(env.vars).length ? 'found' : 'absent', 'addresses of the model and of the telemetry: no other variable is read');
  for (const c of b.clients) {
    const its = b.addresses.filter(a => a.client === c.id).map(endpointOf).filter(x => !!x);
    if (its.length) c.endpoints = [...new Map(its.map(x => [JSON.stringify(x), x])).entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(x => x[1]);
  }
  // A folder named by a configuration that is not on disk any more (a grant left behind after the folder was deleted):
  // nothing is exposed today, but whoever creates a folder with that name gets the grant back.
  for (const s of b.stores) if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(String(s.location)) && !onNetwork(untilde(env, String(s.location))) && !exists(untilde(env, String(s.location)))) s.missing = true;
  // Folders with the same name (Obsidian Vault, Obsidian_vault) get their parent folder in the label.
  const norm = (s: unknown) => String(s).toLowerCase().replace(/[\s_-]+/g, '');
  const dup = b.stores.filter(s => b.stores.filter(x => norm(x.label) === norm(s.label)).length > 1);
  for (const s of dup) s.label = `${s.label} (${String(s.location).split('/').filter(Boolean).slice(-2, -1)[0] ?? '~'})`;
  b.cov.not_covered.push(
    cloud?.routines ? { area: 'Cloud sessions and agents of other services', reason: 'No tool says whether a cloud session that was given a folder is still there; agents of other online services are not seen. Of a routine, neither the text nor the network of its environment is collected.' }
      : { area: 'Cloud routines and SaaS agents', reason: 'Seen only through the folder grants of local clients. The ascesa-cloud skill for Claude Code collects their real state.' },
    { area: 'Instruction files in subfolders', reason: 'Instruction files (CLAUDE.md, AGENTS.md, GEMINI.md) inside the subfolders of a project are read by the platforms only when they work there: they were not looked for.' },
    { area: 'Runtime behaviour', reason: 'What agents actually do needs red teaming; this tool reads configuration only.' },
    // "Always allow" given in an app window is kept by the app or the account: only the allow rules in files are read.
    ...(b.clients.some(c => c.kind === 'claude-desktop' || (c.account_connectors as unknown[] | undefined)?.length) ? [{ area: 'Tool approvals given in the apps', reason: '"Always allow" and "always ask" choices made in the windows of Claude Desktop or claude.ai for the tools of servers and connectors are kept by the app or the account, not in local files: only the allow rules written in the settings files were read. Whether a connector asks before each send is not seen, so for those connectors the plan can only propose to disconnect them.' }] : []),
    // Credentials are found by where they are written, never tried: what they can do is not in any file.
    ...(b.secrets.length ? [{ area: 'Effective permissions of credentials', reason: 'Scopes of tokens, the accounts, organisations and repositories they reach, database privileges and limits of chat workspaces are not written in the configuration. A credential is reported as written in a file or reachable, never as valid, compromised or limited.' }] : []));
  const nonEmpty = (k: string, v: unknown[]) => (v.length ? { [k]: v } : {});
  // Last pass on every text: the home folder in any form a client writes it (permission rules, encoded project
  // folders) becomes ~, so the snapshot never holds the user name. It also leaves plain objects, not the read trackers.
  // Then the second barrier against secrets: known credential shapes and the values met in the files, wherever they are.
  // Names come from whoever wrote the file, also from a cloned repository: one line, no longer than a name.
  const sweep = sweeper(b.secretValues), clean = (t: string) => readable(t, x => sweep(b.cov.clean(x)));
  const scrub = (v: unknown, at = ''): unknown => typeof v === 'string' ? (b.ids.has(v) ? v : isName(at) ? shortName(clean(v)) : clean(v))
    : Array.isArray(v) ? v.map(x => scrub(x, at)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [clean(k), scrub(x, `${at}.${k}`)])) : v;
  return scrub({
    schema_version: '0.3.0',
    collector: { name: 'ascesa', version: COLLECTOR_VERSION },
    collected_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    host: { os: env.os, os_version: release() },
    fingerprints: { scheme: 'sha256-salted', salt_id: sha(salt).slice(0, 8) },
    clients: b.clients,
    ...nonEmpty('agents', b.agents), ...nonEmpty('mcp_servers', b.mcp_servers), ...nonEmpty('instructions', b.instructions),
    ...nonEmpty('skills', b.skills), ...nonEmpty('stores', b.stores), ...nonEmpty('grants', b.grants),
    ...nonEmpty('secrets', b.secrets), ...nonEmpty('identities', b.identities), ...nonEmpty('credential_stores', b.credential_stores),
    ...(gitTrustAll ? { git: { trust_all_repositories: true } } : {}), ...(cloud ? { cloud } : {}),
    coverage: { searched: b.cov.searched, not_covered: b.cov.not_covered },
  }) as Record<string, unknown>;
}

/* Folders synced by a cloud drive app (iCloud Drive, OneDrive, Dropbox, Google Drive, Box) in their standard places.
   Only the ones a store already reaches (inside it, or holding it) become stores of kind cloud-drive: whoever the folder
   is shared with writes there, and the machine cannot tell who that is. Names of the apps, not of the user's folders. */
const SYNC_LABEL = (n: string) => /^icloud/i.test(n) || n === 'com~apple~CloudDocs' ? 'iCloud Drive' : n.replace(/^(OneDrive|Dropbox|GoogleDrive|Box)[-\s].*$/i, '$1').replace(/^GoogleDrive$/i, 'Google Drive');
function syncedFolders(b: Builder) {
  const h = b.env.home, src = 'cloud-sync';
  const cands: string[] = [];
  for (const n of list(h)) if (SYNC_NAME.test(n) && isDir(join(h, n))) cands.push(join(h, n));
  if (b.env.os === 'macos') {
    const icloud = join(h, 'Library', 'Mobile Documents', 'com~apple~CloudDocs');
    if (isDir(icloud)) cands.push(icloud);
    const cs = join(h, 'Library', 'CloudStorage');
    for (const n of list(cs)) if (isDir(join(cs, n))) cands.push(join(cs, n));
  }
  const key = (p: string) => (b.env.os === 'linux' ? p : p.toLowerCase());
  const locs = b.stores.map(s => key(String(s.location)));
  for (const c of cands.sort()) {
    const loc = key(tilde(b.env, c));
    if (!locs.some(l => l === loc || loc.startsWith(l + '/') || l.startsWith(loc + '/'))) continue;
    b.cov.log(src, c, 'found', 'folder synced by a cloud drive app');
    const id = b.store(c, SYNC_LABEL(c.replace(/\\/g, '/').split('/').pop()!));
    const st = b.stores.find(s => s.id === id)!;
    if (st.kind === 'folder') st.kind = 'cloud-drive';
  }
}

/* Fail-closed: a snapshot that does not match its schema is not assessed. */
export function checkSnapshot(snap: unknown): string[] {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  ajv.addFormat('date-time', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/);
  ajv.addFormat('date', /^\d{4}-\d{2}-\d{2}$/);
  const ok = ajv.compile(JSON.parse(readFileSync(join(root, 'schemas', 'snapshot.schema.json'), 'utf8')));
  return ok(snap) ? [] : (ok.errors ?? []).map(e => `${e.instancePath || '/'} ${e.message}`);
}
