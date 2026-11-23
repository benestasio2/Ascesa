/* The local collector: reads the clients' configuration and returns a snapshot. Read-only, offline:
   it starts nothing, never keeps secret values or file contents, and logs every place it looked. */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, platform, release } from 'node:os';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { Builder } from './builder.ts';
import { claudeCode } from './claude-code.ts';
import { claudeDesktop, codexCli, plainMcpClients, vscode } from './desktop-and-others.ts';
import type { Env } from './util.ts';
import { root } from '../engine/load.ts';

export const COLLECTOR_VERSION = '0.8.0';

export function currentEnv(): Env {
  const home = homedir();
  const os = platform() === 'win32' ? 'windows' : platform() === 'darwin' ? 'macos' : 'linux';
  return { home, os, appData: process.env.APPDATA ?? join(home, 'AppData', 'Roaming'),
    localAppData: process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local'), programData: process.env.ProgramData ?? 'C:\\ProgramData' };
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

export function collect(env: Env, salt: string, now: Date): Record<string, unknown> {
  const sha = (s: string) => createHash('sha256').update(s).digest('hex');
  const b = new Builder(env, v => sha(salt + ':' + v));
  claudeCode(b);
  claudeDesktop(b);
  // Codex before VS Code: VS Code also reads .vscode/mcp.json in the project folders the other platforms list.
  codexCli(b);
  vscode(b);
  plainMcpClients(b);
  // Folders with the same name (Obsidian Vault, Obsidian_vault) get their parent folder in the label.
  const norm = (s: unknown) => String(s).toLowerCase().replace(/[\s_-]+/g, '');
  const dup = b.stores.filter(s => b.stores.filter(x => norm(x.label) === norm(s.label)).length > 1);
  for (const s of dup) s.label = `${s.label} (${String(s.location).split('/').filter(Boolean).slice(-2, -1)[0] ?? '~'})`;
  b.cov.not_covered.push(
    { area: 'Cloud routines and SaaS agents', reason: 'Seen only through the folder grants of local clients; the cloud plugin is not part of this version.' },
    { area: 'Runtime behaviour', reason: 'What agents actually do needs red teaming; this tool reads configuration only.' },
    // Credentials are found by where they are written, never tried: what they can do is not in any file.
    ...(b.secrets.length ? [{ area: 'Effective permissions of credentials', reason: 'Scopes of tokens, the accounts, organisations and repositories they reach, database privileges and limits of chat workspaces are not written in the configuration. A credential is reported as written in a file or reachable, never as valid, compromised or limited.' }] : []));
  const nonEmpty = (k: string, v: unknown[]) => (v.length ? { [k]: v } : {});
  // Last pass on every text: the home folder in any form a client writes it (permission rules, encoded project
  // folders) becomes ~, so the snapshot never holds the user name. It also leaves plain objects, not the read trackers.
  const scrub = (v: unknown): unknown => typeof v === 'string' ? b.cov.clean(v)
    : Array.isArray(v) ? v.map(scrub) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [b.cov.clean(k), scrub(x)])) : v;
  return scrub({
    schema_version: '0.1.0',
    collector: { name: 'ascesa', version: COLLECTOR_VERSION },
    collected_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    host: { os: env.os, os_version: release() },
    ...(b.identities.some(i => i.fingerprint) ? { fingerprints: { scheme: 'sha256-salted', salt_id: sha(salt).slice(0, 8) } } : {}),
    clients: b.clients,
    ...nonEmpty('agents', b.agents), ...nonEmpty('mcp_servers', b.mcp_servers), ...nonEmpty('instructions', b.instructions),
    ...nonEmpty('skills', b.skills), ...nonEmpty('stores', b.stores), ...nonEmpty('grants', b.grants),
    ...nonEmpty('secrets', b.secrets), ...nonEmpty('identities', b.identities),
    coverage: { searched: b.cov.searched, not_covered: b.cov.not_covered },
  }) as Record<string, unknown>;
}

/* Fail-closed: a snapshot that does not match its schema is not assessed. */
export function checkSnapshot(snap: unknown): string[] {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  ajv.addFormat('date-time', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/);
  ajv.addFormat('date', /^\d{4}-\d{2}-\d{2}$/);
  const ok = ajv.compile(JSON.parse(readFileSync(join(root, 'schemas', 'snapshot.schema.json'), 'utf8')));
  return ok(snap) ? [] : (ok.errors ?? []).map(e => `${e.instancePath || '/'} ${e.message}`);
}
