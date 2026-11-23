/* Credentials of cloud and developer tools kept in the home folder (AWS, Kubernetes, Azure, Google Cloud, Docker, git,
   npm, PyPI, netrc, SSH). An agent that can run commands, or a server that can read the home folder, can use them
   without ever seeing a password. Read-only and minimal: only whether the file exists, whether it holds values or
   leaves them to a helper of the system, and the names of profiles, contexts or subscriptions (never keys, tokens or
   fingerprints of the files). The texts stay in memory. */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { Builder } from './builder.ts';
import { isDir, isFile, list, tilde } from './util.ts';

const SRC = 'credentials';
const text = (b: Builder, f: string) => { try { const t = readFileSync(f, 'utf8'); b.cov.log(SRC, f, 'found'); return t; } catch { return undefined; } };
/* INI sections and the keys under each one: names only. */
function ini(t: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  let cur = '';
  for (const line of t.split(/\r?\n/)) {
    const s = /^\s*\[([^\]]+)\]\s*$/.exec(line);
    if (s) { cur = s[1].trim(); out.set(cur, out.get(cur) ?? new Set()); continue; }
    const kv = /^\s*([A-Za-z0-9_.-]+)\s*[=:]/.exec(line);
    if (kv && cur) out.get(cur)!.add(kv[1].toLowerCase());
  }
  return out;
}
/* role_arn = arn:aws:iam::<account>:role/<path>/<Name>: only the role name is kept, not the account. */
function roleNames(t: string): Map<string, string> {
  const out = new Map<string, string>();
  let cur = '';
  for (const line of t.split(/\r?\n/)) {
    const s = /^\s*\[(?:profile\s+)?([^\]]+)\]\s*$/.exec(line);
    if (s) { cur = s[1].trim(); continue; }
    const r = /^\s*role_arn\s*=\s*\S*:role\/(?:.*\/)?([^/\s]+)\s*$/.exec(line);
    if (r && cur) out.set(cur, r[1]);
  }
  return out;
}

export function credentialStores(b: Builder) {
  const h = b.env.home, add = (kind: string, path: string, rec: Record<string, unknown>) =>
    b.credential_stores.push({ id: b.ids.make('cred', kind), kind, path: tilde(b.env, path), ...rec });

  // AWS: static keys in credentials; profiles (and the name of the role they take) in config.
  const awsCred = join(h, '.aws', 'credentials'), awsCfg = join(h, '.aws', 'config');
  if (isFile(awsCred) || isFile(awsCfg)) {
    const c = isFile(awsCred) ? ini(text(b, awsCred) ?? '') : new Map<string, Set<string>>();
    const cfgText = isFile(awsCfg) ? text(b, awsCfg) ?? '' : '';
    const cfg = ini(cfgText), roles = roleNames(cfgText);
    const profiles = [...new Set([...c.keys(), ...[...cfg.keys()].map(k => k.replace(/^profile\s+/, ''))])].sort();
    const keys = [...c.values()].some(k => k.has('aws_access_key_id'));
    add('aws', join(h, '.aws'), { plaintext: keys, identities: profiles.map(p => roles.has(p) ? `${p} (ruolo ${roles.get(p)})` : p),
      ...(profiles.includes('default') ? { default_identity: 'default' } : {}) });
  }
  // Kubernetes: contexts (with their user), the current one, and whether users hold tokens or keys in the file.
  const kube = join(h, '.kube', 'config');
  if (isFile(kube)) {
    let y: Record<string, unknown> = {};
    try { y = (parseYaml(text(b, kube) ?? '') ?? {}) as Record<string, unknown>; } catch { b.cov.log(SRC, kube, 'unparsable'); }
    const arr = (k: string) => (Array.isArray(y[k]) ? y[k] as Record<string, unknown>[] : []);
    const users = arr('users');
    const inFile = users.some(u => { const x = (u.user ?? {}) as Record<string, unknown>; return ['token', 'client-key-data', 'password'].some(k => k in x); });
    const ctx = arr('contexts').map(c => ({ name: String(c.name ?? ''), user: String(((c.context ?? {}) as Record<string, unknown>).user ?? '') })).filter(c => c.name);
    add('kubernetes', kube, { plaintext: inFile, identities: ctx.map(c => c.user ? `${c.name} (utente ${c.user})` : c.name).sort(),
      ...(typeof y['current-context'] === 'string' ? { default_identity: y['current-context'] } : {}) });
  }
  // Azure CLI: subscriptions by name, the default one; cached tokens.
  const az = join(h, '.azure');
  if (isDir(az)) {
    let subs: Record<string, unknown>[] = [];
    try { subs = (JSON.parse((text(b, join(az, 'azureProfile.json')) ?? '{}').replace(/^﻿/, '')).subscriptions ?? []) as Record<string, unknown>[]; } catch { /* no profile */ }
    const tokens = list(az).some(f => /^(msal_token_cache|accessTokens|service_principal_entries)/i.test(f));
    const def = subs.find(s => s.isDefault === true);
    add('azure', az, { plaintext: tokens, identities: subs.map(s => String(s.name ?? '')).filter(Boolean).sort(), ...(def?.name ? { default_identity: String(def.name) } : {}) });
  }
  // Google Cloud SDK: credentials and the active configuration.
  for (const g of [join(h, '.config', 'gcloud'), join(b.env.appData, 'gcloud')]) {
    if (!isDir(g)) continue;
    const creds = ['credentials.db', 'application_default_credentials.json', 'legacy_credentials'].some(f => isFile(join(g, f)) || isDir(join(g, f)));
    const active = (text(b, join(g, 'active_config')) ?? '').trim();
    add('gcloud', g, { plaintext: creds, identities: list(join(g, 'configurations')).map(f => f.replace(/^config_/, '')).sort(), ...(active ? { default_identity: active } : {}) });
    break;
  }
  // Docker: registries with credentials written in the file, unless a helper of the system keeps them.
  const dk = join(h, '.docker', 'config.json');
  if (isFile(dk)) {
    let d: Record<string, unknown> = {};
    try { d = JSON.parse(text(b, dk) ?? '{}'); } catch { /* unreadable */ }
    const auths = (d.auths ?? {}) as Record<string, Record<string, unknown>>, helpers = (d.credHelpers ?? {}) as Record<string, unknown>;
    const written = Object.keys(auths).filter(r => ('auth' in auths[r] || 'identitytoken' in auths[r]) && !d.credsStore && !(r in helpers)).sort();
    add('docker', dk, { plaintext: written.length > 0, identities: Object.keys(auths).sort(), ...(d.credsStore ? { helper: String(d.credsStore) } : {}) });
  }
  // Plain-text stores of tokens for git, npm, PyPI and other hosts.
  const plain: [string, string, (t: string) => boolean][] = [
    ['git', join(h, '.git-credentials'), t => /\S/.test(t)],
    ['netrc', join(h, b.env.os === 'windows' ? '_netrc' : '.netrc'), t => /\bpassword\b/.test(t)],
    ['npm', join(h, '.npmrc'), t => /(_authToken|_auth|_password)\s*=/.test(t)],
    ['pypi', join(h, '.pypirc'), t => /^\s*password\s*[=:]/m.test(t)],
  ];
  for (const [kind, f, holds] of plain) if (isFile(f)) { const t = text(b, f) ?? ''; if (holds(t)) add(kind, f, { plaintext: true, identities: [] }); }
  // SSH private keys (the public halves are not credentials).
  const ssh = join(h, '.ssh');
  const keys = list(ssh).filter(f => /^id_[a-z0-9_]+$/i.test(f) && isFile(join(ssh, f)));
  if (keys.length) { b.cov.log(SRC, ssh, 'found', `${keys.length} private key(s)`); add('ssh', ssh, { plaintext: true, identities: keys }); }
}

/* Git trusting every repository (safe.directory = *): the ownership check that stops a repository written by someone
   else from running its hooks and configuration is off. */
export function gitTrust(b: Builder): boolean {
  const f = join(b.env.home, '.gitconfig');
  if (!isFile(f)) return false;
  const t = text(b, f) ?? '';
  let safe = false;
  for (const line of t.split(/\r?\n/)) {
    const s = /^\s*\[([^\]]+)\]/.exec(line);
    if (s) { safe = s[1].trim().toLowerCase() === 'safe'; continue; }
    if (safe && /^\s*directory\s*=\s*\*\s*$/.test(line)) return true;
  }
  return false;
}

/* Inside the folders the agents reach, one level of subfolders: files that usually hold credentials (.env, Terraform
   state), MCP configurations of projects no platform lists (read like the others: their servers do not run until the
   project is opened), and how long ago the folder was last changed. Names and dates only, never the contents. */
const CRED_FILE = /^(\.env(\.[\w-]+)?|.+\.tfstate(\.backup)?)$/i, NOT_CRED = /\.(example|sample|template|dist|defaults?|test)$/i;
const SKIP = /^(\.|node_modules$|AppData$|Library$|Applications$|Pictures$|Music$|Videos$|Movies$|OneDrive|Dropbox|Google Drive|iCloud)/i;
export function projectsAround(b: Builder, now: Date, readProject: (dir: string) => void) {
  const seen = new Set<string>();
  const roots = b.stores.filter(s => s.kind === 'folder' || s.kind === 'git-repo').map(s => String(s.location));
  for (const loc of roots) {
    const dir = loc === '~' ? b.env.home : join(b.env.home, loc.replace(/^~[\\/]?/, ''));
    if (!loc.startsWith('~') || !isDir(dir)) continue;
    const subs = [dir, ...list(dir).filter(n => !SKIP.test(n)).map(n => join(dir, n)).filter(isDir)];
    for (const d of subs) {
      if (seen.has(d)) continue;
      seen.add(d);
      const names = list(d);
      const creds = names.filter(n => CRED_FILE.test(n) && !NOT_CRED.test(n) && isFile(join(d, n)));
      const hasMcp = [join(d, '.cursor', 'mcp.json'), join(d, '.mcp.json'), join(d, '.vscode', 'mcp.json')].some(isFile);
      if (!creds.length && !hasMcp) continue;
      const newest = Math.max(0, ...names.map(n => { try { return statSync(join(d, n)).mtimeMs; } catch { return 0; } }));
      const id = b.store(d);
      const st = b.stores.find(s => s.id === id)!;
      if (creds.length) st.credential_files = creds.sort();
      if (newest) st.stale_days = Math.max(0, Math.floor((now.getTime() - newest) / 86400000));
      if (hasMcp) readProject(d);
    }
  }
  b.cov.not_covered.push({ area: 'Folders around the projects', reason: 'Inside the folders the agents reach only one level of subfolders is looked at, and only file names and dates: credentials in deeper folders are not seen.' });
}
