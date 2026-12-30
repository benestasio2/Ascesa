/* Accumulates the snapshot sections while client modules read their files. */
import { join } from 'node:path';
import { Coverage, Ids, argSecrets, exists, isAbsolute, isDir, isFile, obj, probableSecret, read, readJson, strs, tilde, untilde } from './util.ts';
import type { Env } from './util.ts';
import { launched, serverArguments, startUnread } from './launcher.ts';
import type { Address } from './endpoints.ts';
import { MASK, oneLine, optionHolds, ruleSecrets, safeHost, safeProgram, startCommand, tokenShaped } from './safe.ts';
import { shortName } from '../engine/engine.ts';
import { HOME_NAME } from '../engine/lang.ts';

type Rec = Record<string, unknown>;
const called = (n: string) => shortName(oneLine(n));

/* Profile folders of the common browsers on Windows, macOS and Linux. */
const BROWSER_PROFILE = /[\\/](?:Google[\\/]Chrome(?: Beta| SxS)?|Chromium|Microsoft[\\/]Edge|BraveSoftware[\\/]Brave-Browser|Vivaldi)[\\/]User Data(?:[\\/]|$)|[\\/]Application Support[\\/](?:Google[\\/]Chrome|Chromium|Microsoft Edge|BraveSoftware[\\/]Brave-Browser|Firefox[\\/]Profiles)(?:[\\/]|$)|[\\/]\.config[\\/](?:google-chrome|chromium|microsoft-edge|BraveSoftware)(?:[\\/]|$)|[\\/]Mozilla[\\/]Firefox[\\/]Profiles(?:[\\/]|$)|[\\/]\.mozilla[\\/]firefox(?:[\\/]|$)/i;

export class Builder {
  env: Env; cov: Coverage; ids = new Ids();
  clients: Rec[] = []; mcp_servers: Rec[] = []; instructions: Rec[] = []; skills: Rec[] = []; agents: Rec[] = [];
  stores: Rec[] = []; grants: Rec[] = []; secrets: Rec[] = []; identities: Rec[] = []; credential_stores: Rec[] = [];
  /* Variables in a client's settings that choose a cloud identity (AWS_PROFILE, KUBECONFIG...), by client. */
  clientSelectors = new Map<string, { name: string; value: string }[]>();
  /* Addresses the content of the sessions is sent to, whole and in memory only: collect() keeps their host. */
  addresses: Address[] = [];
  address(a: Address) { if (a.url.trim()) this.addresses.push({ ...a, ...(a.file ? { file: tilde(this.env, a.file) } : {}) }); }
  /* The tools a repository denies as a whole to every session of Claude Code, those of the cloud included, by space: from the
     settings file kept in it, not from the one of this computer only. */
  sharedDeny = new Map<string, string[]>();
  /* Whether the settings of Claude Code turn off a connector of the account. */
  connectorOff: (name: string) => boolean = () => false;
  /* Values of the credentials met while reading, in memory only: the last pass of collect() removes them from every text
     of the snapshot, wherever they ended up. Never written, never logged. */
  secretValues = new Set<string>();
  /* Salted fingerprint of an account identifier (see collect.ts). */
  fp: (value: string) => string;
  constructor(env: Env, fp: (value: string) => string) { this.env = env; this.cov = new Coverage(env); this.fp = fp; }
  /* Short fingerprint of a text the agents obey (instructions, skills, agents, automatic commands): it tells at the next
     scan that the text changed, without keeping it. Salted: the same text gives another one on another computer. */
  print(text: string): string { return this.fp(`text:${text}`).slice(0, 16); }

  /* A store per folder, deduplicated by path. Git repositories carry their remotes (host and path only). */
  store(path: string, label?: string): string {
    const loc = tilde(this.env, path);
    const k = this.env.os === 'linux' ? loc : loc.toLowerCase();
    const have = this.stores.find(s => ((this.env.os === 'linux' ? s.location : String(s.location).toLowerCase()) === k));
    if (have) return have.id as string;
    const abs = untilde(this.env, loc);
    const remotes = gitRemotes(abs);
    const id = this.ids.make('st', loc.split('/').filter(Boolean).slice(-1)[0] ?? 'home');
    // Label: the folder name, which is what people recognise; the full path stays in location.
    const name = label ?? (loc.split('/').filter(Boolean).slice(-1)[0] ?? loc);
    this.stores.push({ id, kind: remotes ? 'git-repo' : 'folder', label: name === '~' ? HOME_NAME : name, location: loc, ...(remotes?.length ? { remotes } : {}) });
    return id;
  }
  tildePath(p: string): string { return tilde(this.env, p); }

  /* The deepest known store containing a path, if any. */
  storeOf(path: string): string | undefined {
    const p = tilde(this.env, path).toLowerCase();
    return this.stores.map(s => ({ id: s.id as string, loc: String(s.location).toLowerCase() }))
      .filter(s => p === s.loc || p.startsWith(s.loc + '/')).sort((a, b) => b.loc.length - a.loc.length)[0]?.id;
  }

  /* An MCP server entry as found in any client file. Values of args, env and headers are never kept. */
  mcp(client: string, name: string, raw: unknown, scope: 'user' | 'project' | 'managed' | 'extension', file: string): string {
    const r = obj(raw);
    const { args, base, url, host } = startOf(r);
    const cmd = base;
    const type = typeof r.type === 'string' ? r.type : undefined;
    const transport = type === 'http' || type === 'streamable-http' ? 'http' : type === 'sse' ? 'sse' : cmd ? 'stdio' : url ? 'http' : 'unknown';
    const run = base ? launched(base, args) : undefined, unread = !!base && !run && startUnread(base, args);
    // An installed copy: its version is in its own package.json.
    const version = run?.version ?? (run?.dir ? String(readJson(this.cov, client, join(untilde(this.env, run.dir), 'package.json'))?.version ?? '').match(/^\d+\.\d+[\w.+-]*$/)?.[0] : undefined);
    // Folders given to the server, alone or as the value of an option (--root=~/work). The value of a credential option
    // can start with a slash too: it is not a folder.
    const own = base ? serverArguments(base, args) : args, isPath = (a: string) => /^([A-Za-z]:[\\/]|~[\\/]|\/|\.{1,2}[\\/]|\\\\[^\\])/.test(a) && !a.startsWith('//');
    const paths = [...new Set(own.flatMap((a, i) => {
      const [opt, v] = /^--?[\w-]+=/.test(a) ? [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [own[i - 1]?.startsWith('-') ? own[i - 1] : undefined, a];
      return isPath(v) && !(opt && optionHolds(opt, v)) ? [tilde(this.env, v)] : [];
    }))];
    const env = Object.keys(obj(r.env)).sort(), headers = Object.keys(obj(r.headers)).sort();
    const id = this.ids.make('srv', `${client}-${name}`);
    const sel = selectorsOf(this.env, obj(r.env));
    const flags = flagsOf(args, obj(r.env), obj(r.headers), url);
    this.mcp_servers.push({ id, name, client, scope, transport, ...(base ? { command: base } : {}), ...(run ? { package: run.name } : {}),
      ...(version ? { version } : {}), ...(run?.pinned !== undefined ? { pinned: run.pinned } : {}), ...(unread ? { start_unread: true } : {}),
      args_count: args.length, ...(host ? { url_host: host } : {}), ...(paths.length ? { allowed_paths: paths } : {}),
      ...(env.length ? { env_names: env.map(called) } : {}), ...(headers.length ? { header_names: headers.map(called) } : {}), ...(sel.length ? { credential_selectors: sel } : {}), ...(flags.length ? { flags } : {}) });
    this.serverSecrets(client, name, r, file, id);
    for (const p of paths) this.store(untilde(this.env, p));
    return id;
  }

  /* Credentials written in the entry of a server. A variable or header counts when its value is written in the file and
     is probably a credential (by name or by shape); references to the environment and identifiers do not. The value is
     looked at here and never kept. */
  serverSecrets(client: string, name: string, r: Record<string, unknown>, file: string, id?: string) {
    const { args, url } = startOf(r);
    const envVals = obj(r.env), headVals = obj(r.headers), ref = id ? { mcp_server: id } : {};
    const seen = (v: unknown) => { if (typeof v === 'string') this.secretValues.add(v.trim().replace(/^(?:Bearer|Basic|token)\s+/i, '')); };
    for (const n of Object.keys(envVals).sort().filter(n => probableSecret(n, envVals[n]))) {
      seen(envVals[n]);
      this.secrets.push({ id: this.ids.make('sec', n), name: called(n), kind: 'env', client, ...ref, file: tilde(this.env, file) });
    }
    for (const n of Object.keys(headVals).sort().filter(n => probableSecret(n, headVals[n]))) {
      seen(headVals[n]);
      this.secrets.push({ id: this.ids.make('sec', n), name: called(n), kind: 'header', client, ...ref, file: tilde(this.env, file) });
    }
    for (const n of argSecrets(args, url, seen))
      this.secrets.push({ id: this.ids.make('sec', `${name}-${n}`), name: called(n), kind: 'arg', client, ...ref, file: tilde(this.env, file) });
    // A browser profile given to a server (a variable or an argument pointing to it) holds the signed-in sessions and
    // cookies of the person: it counts as a credential store the server can use, even if it never reads a password.
    const values = [...Object.values(envVals), ...args].filter((v): v is string => typeof v === 'string');
    if (values.some(v => BROWSER_PROFILE.test(v)))
      this.secrets.push({ id: this.ids.make('sec', `${name}-browser-profile`), name: `${called(name)}: browser profile (signed-in sessions, cookies)`, kind: 'file', client, ...ref, file: tilde(this.env, file) });
  }

  /* A server configured but not approved: it does not run, so it is not assessed as active; its credentials are still
     written in the file (often inside a repository) and count. Returns what the report shows about it. */
  pending(client: string, name: string, raw: unknown, file: string): Rec {
    const r = obj(raw), { args, base, host } = startOf(r);
    const run = base ? launched(base, args) : undefined;
    this.serverSecrets(client, name, r, file);
    return { name, file: tilde(this.env, file), ...(run ? { package: run.name } : {}), ...(host ? { url_host: host } : {}) };
  }

  /* Credentials written in the headers of an HTTP hook: they go with every event. */
  headerSecrets(client: string, headers: unknown, file: string) {
    for (const [n, v] of Object.entries(obj(headers)).sort()) if (probableSecret(n, v)) {
      this.secretValues.add(v.trim().replace(/^(?:Bearer|Basic|token)\s+/i, ''));
      this.secrets.push({ id: this.ids.make('sec', n), name: called(n), kind: 'header', client, file: tilde(this.env, file) });
    }
  }

  settingsSecrets(client: string, env: unknown, file: string) {
    const vals = obj(env);
    const sel = selectorsOf(this.env, vals);
    if (sel.length) this.clientSelectors.set(client, [...(this.clientSelectors.get(client) ?? []), ...sel]);
    for (const n of Object.keys(vals).sort().filter(n => probableSecret(n, vals[n]))) {
      this.secretValues.add(vals[n] as string);
      this.secrets.push({ id: this.ids.make('sec', n), name: called(n), kind: 'settings-env', client, file: tilde(this.env, file) });
    }
  }

  /* Credentials written inside a permission rule: a client saves the command as it was approved, with whatever it holds.
     One entry per name and file, with the list (allow, deny, ask) it was found in. */
  permissionSecrets(client: string, key: string, rules: string[], file: string) {
    const loc = tilde(this.env, file);
    for (const n of [...new Set(rules.flatMap(ruleSecrets))].sort()) {
      const name = `${n} (${key})`;
      if (this.secrets.some(s => s.client === client && s.file === loc && s.name === name)) continue;
      this.secrets.push({ id: this.ids.make('sec', `${client}-${n}`), name, kind: 'permission-rule', client, file: loc });
    }
  }
}

/* What a server entry starts or calls: program (base name), arguments, address and its host. "command" may hold the whole
   line (env KEY=value npx -y package): it is split first. A host label that looks generated is hidden. */
function startOf(r: Record<string, unknown>): { base?: string; args: string[]; url?: string; host?: string } {
  const own = strs(r.args);
  const url = typeof r.url === 'string' ? r.url : typeof r.serverUrl === 'string' ? r.serverUrl : undefined;
  let host: string | undefined;
  try { host = url ? safeHost(new URL(url).host) : undefined; } catch { host = undefined; }
  if (typeof r.command !== 'string' || !r.command.trim()) return { args: own, ...(url ? { url } : {}), ...(host ? { host } : {}) };
  const s = startCommand(r.command, own, isFile);
  return { base: safeProgram(s.program), args: s.args, ...(url ? { url } : {}), ...(host ? { host } : {}) };
}

/* Variables that choose which cloud or cluster identity a process uses. Their values are names of profiles, contexts
   or subscriptions (or a path), never credentials: they are kept, to tell a production identity from a test one. */
const SELECTOR = /^(AWS_PROFILE|AWS_DEFAULT_PROFILE|KUBECONFIG|K8S_CONTEXT|KUBE_CONTEXT|KUBECONTEXT|KUBECTL_CONTEXT|AZURE_SUBSCRIPTION|AZURE_SUBSCRIPTION_NAME|AZURE_CONFIG_DIR|CLOUDSDK_ACTIVE_CONFIG_NAME|CLOUDSDK_CORE_PROJECT|GOOGLE_CLOUD_PROJECT|DOCKER_CONFIG)$/;
export function selectorsOf(env: Env, vals: Record<string, unknown>): { name: string; value: string }[] {
  return Object.keys(vals).sort().filter(n => SELECTOR.test(n) && typeof vals[n] === 'string' && !/^\$\{|^%|^\$\w/.test(vals[n] as string) && !probableSecret(n, vals[n]))
    .map(n => ({ name: n, value: isAbsolute(vals[n] as string) ? tilde(env, vals[n] as string) : (vals[n] as string) }));
}

/* Known flags that turn off tools, from a closed list: only that the flag is there is kept, never the other arguments,
   the values of variables or headers, or the address. read-only: the --read-only (or --readonly) argument, a
   variable *_READ_ONLY set to 1 or true (GITHUB_READ_ONLY), the X-MCP-Readonly header set to true, or an address
   that ends in /readonly or asks read_only=true. */
const TRUE = /^(1|true|yes)$/i;
function flagsOf(args: string[], env: Record<string, unknown>, headers: Record<string, unknown>, url?: string): string[] {
  let u: URL | undefined;
  try { u = url ? new URL(url) : undefined; } catch { u = undefined; }
  const ro = args.some(a => /^--read-?only(=(true|1))?$/i.test(a))
    || Object.entries(env).some(([k, v]) => /(^|_)READ_?ONLY$/i.test(k) && typeof v === 'string' && TRUE.test(v))
    || Object.entries(headers).some(([k, v]) => /^x-mcp-readonly$/i.test(k) && typeof v === 'string' && TRUE.test(v))
    || (!!u && (/\/readonly\/?$/i.test(u.pathname) || TRUE.test(u.searchParams.get('read_only') ?? '')));
  return ro ? ['read-only'] : [];
}

/* The address of a repository as it is kept: host and path only, user, password and query removed. */
export const cleanRemote = (u: string) => u.trim().replace(/^[a-z+]+:\/\/(?:[^/]*@)?/i, '').replace(/^[^@/]+@([^:/]+):/, '$1/').replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/\.git$/, '')
  .split('/').map(p => (tokenShaped(p) ? MASK : p)).join('/');
/* Remotes from .git/config. */
function gitRemotes(dir: string): string[] | undefined {
  const cfg = join(dir, '.git', 'config');
  if (!isDir(join(dir, '.git')) || !exists(cfg)) return undefined;
  try {
    return [...read(cfg).matchAll(/^\s*url\s*=\s*(\S+)/gm)].map(m => cleanRemote(m[1])).filter(u => !isAbsolute(u)).sort();
  } catch { return []; }
}
