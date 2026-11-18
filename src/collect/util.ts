/* Shared helpers of the collector: read-only file access with coverage, tolerant JSON, privacy-safe paths. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

export type Status = 'found' | 'absent' | 'unreadable' | 'unparsable' | 'skipped' | 'unsupported';
export interface Env { home: string; appData: string; localAppData: string; programData: string; os: 'windows' | 'macos' | 'linux' }

/* Everything the collector touched, in order. Paths are stored with ~ for the home folder. */
/* For each file read (M7): its fingerprint, when it was last modified and the keys the collector used, so that a third
   party can check the report against the same files. Values of keys that may hold a secret or an address are not kept. */
export interface Searched { source: string; location: string; status: Status; detail?: string; sha256?: string; modified?: string; keys?: { key: string; value: string }[] }
export class Coverage {
  searched: Searched[] = [];
  not_covered: { area: string; reason: string }[] = [];
  private env: Env;
  constructor(env: Env) { this.env = env; }
  /* Home folder written as ~ in any text (slashes, backslashes, escaped backslashes): no user name in the snapshot. */
  clean(text: string): string {
    const h = this.env.home.replace(/[\\/]+$/, '');
    const fwd = h.replace(/\\/g, '/');
    // Also the forms Claude Code uses: //c/Users/<name> in permission rules, C--Users-<name> in project folder names.
    const forms = [fwd, h.replace(/\//g, '\\'), h.replace(/[\\/]/g, '\\\\'), fwd.replace(/^([A-Za-z]):/, (_m, d: string) => '//' + d.toLowerCase()), fwd.replace(/[:/]/g, '-')];
    const flags = this.env.os === 'linux' ? 'g' : 'gi';
    return forms.reduce((t, f) => t.replace(new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags), '~'), text);
  }
  log(source: string, file: string, status: Status, detail?: string): Searched {
    const e: Searched = { source, location: tilde(this.env, file), status, ...(detail ? { detail } : {}) };
    // The same file read twice (a project folder listed by two settings) is one place checked, not two.
    const same = this.searched.find(x => x.source === e.source && x.location === e.location && x.status === e.status && x.detail === e.detail);
    if (same) return same;
    this.searched.push(e);
    return e;
  }
}

export const slash = (p: string) => p.replace(/\\/g, '/');
/* Home-relative path with forward slashes: no user name in the snapshot. */
export function tilde(env: Env, p: string): string {
  const s = slash(p), h = slash(env.home).replace(/\/+$/, '');
  const cmpS = env.os === 'linux' ? s : s.toLowerCase(), cmpH = env.os === 'linux' ? h : h.toLowerCase();
  return cmpS === cmpH ? '~' : cmpS.startsWith(cmpH + '/') ? '~' + s.slice(h.length) : s;
}
export const untilde = (env: Env, p: string) => (p === '~' || p.startsWith('~/') || p.startsWith('~\\') ? join(env.home, p.slice(1)) : p);

export const isDir = (p: string) => { try { return statSync(p).isDirectory(); } catch { return false; } };
export const isFile = (p: string) => { try { return statSync(p).isFile(); } catch { return false; } };
export const list = (dir: string) => { try { return readdirSync(dir).sort(); } catch { return []; } };

/* JSON with comments and trailing commas (VS Code style); also tolerates single backslashes in Windows paths. */
export function parseJsonc(text: string): unknown {
  const clean = text.replace(/^\uFEFF/, '')
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_m, str) => str ?? '')
    .replace(/,(\s*[}\]])/g, '$1');
  try { return JSON.parse(clean); } catch { return JSON.parse(clean.replace(/\\(?!["\\/bfnrtu])/g, '\\\\')); }
}

// Commands, arguments and addresses can carry secrets too: the collector keeps only parts of them, the appendix none.
const SECRET = /(env|header|token|secret|password|passwd|api[_-]?key|authorization|cookie|credential|email|account|command|args|url|hooks)/i;
const MAX_KEYS = 40;
const proof = (e: Searched, file: string, text: string) => {
  e.sha256 = createHash('sha256').update(text).digest('hex');
  try { e.modified = statSync(file).mtime.toISOString(); } catch { /* not available */ }
};
/* Records each value the collector reads from the parsed file, by key path. Arrays of plain values are one key. */
function track<T>(v: T, e: Searched, path: string, cov: Coverage): T {
  if (!v || typeof v !== 'object') return v;
  const note = (key: string, value: unknown) => {
    const keys = (e.keys ??= []);
    key = cov.clean(key);
    if (keys.length >= MAX_KEYS || keys.some(k => k.key === key)) return;
    const text = cov.clean(Array.isArray(value) ? JSON.stringify(value) : String(value));
    keys.push({ key, value: SECRET.test(key) || /@/.test(text) ? '(non registrato)' : text.length > 120 ? text.slice(0, 119) + '…' : text });
  };
  return new Proxy(v as object, {
    get(t, k, rcv) {
      const val = Reflect.get(t, k, rcv);
      if (typeof k !== 'string' || typeof val === 'function' || (Array.isArray(t) && k === 'length')) return val;
      const key = Array.isArray(t) ? `${path}[${k}]` : path ? `${path}.${k}` : k;
      if (val === null || typeof val !== 'object') { if (val !== undefined) note(key, val); return val; }
      if (Array.isArray(val) && val.every(x => x === null || typeof x !== 'object')) { note(key, val); return val; }
      return track(val, e, key, cov);
    },
  }) as T;
}

/* Reads a JSON(C) file and logs the outcome. Returns undefined when absent or broken. */
export function readJson(cov: Coverage, source: string, file: string): Record<string, unknown> | undefined {
  if (!existsSync(file)) { cov.log(source, file, 'absent'); return undefined; }
  let text: string;
  try { text = readFileSync(file, 'utf8'); } catch { cov.log(source, file, 'unreadable'); return undefined; }
  try {
    const v = parseJsonc(text);
    const e = cov.log(source, file, 'found');
    proof(e, file, text);
    return v && typeof v === 'object' ? track(v as Record<string, unknown>, e, '', cov) : {};
  } catch { cov.log(source, file, 'unparsable'); return undefined; }
}
export function readText(cov: Coverage, source: string, file: string): string | undefined {
  if (!existsSync(file)) { cov.log(source, file, 'absent'); return undefined; }
  try { const t = readFileSync(file, 'utf8'); proof(cov.log(source, file, 'found'), file, t); return t; } catch { cov.log(source, file, 'unreadable'); return undefined; }
}

/* Installed version of a product (1.8), from the first place that has it: a package.json, a macOS Info.plist, or a
   folder of versioned folders (app-1.2.3, 1.2.3). Read only when present; the place found is logged in the coverage. */
export type VersionPlace = { package: string } | { plist: string } | { dirs: string; prefix?: string };
const SEMVER = /^(\d+)\.(\d+)\.(\d+)/;
const newer = (a: string, b: string) => { const x = SEMVER.exec(a)!, y = SEMVER.exec(b)!; for (let i = 1; i < 4; i++) if (+x[i] !== +y[i]) return +x[i] > +y[i]; return false; };
export function installedVersion(cov: Coverage, source: string, places: VersionPlace[]): string | undefined {
  for (const pl of places) {
    try {
      if ('package' in pl && isFile(pl.package)) {
        const v = JSON.parse(readFileSync(pl.package, 'utf8')).version;
        if (typeof v === 'string' && SEMVER.test(v)) { cov.log(source, pl.package, 'found', 'version'); return v; }
      } else if ('plist' in pl && isFile(pl.plist)) {
        const m = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/.exec(readFileSync(pl.plist, 'utf8'));
        if (m && SEMVER.test(m[1])) { cov.log(source, pl.plist, 'found', 'version'); return m[1]; }
      } else if ('dirs' in pl && isDir(pl.dirs)) {
        const vs = list(pl.dirs).filter(d => d.startsWith(pl.prefix ?? '')).map(d => d.slice((pl.prefix ?? '').length)).filter(v => SEMVER.test(v));
        if (vs.length) { cov.log(source, pl.dirs, 'found', 'version'); return vs.reduce((a, b) => (newer(b, a) ? b : a)); }
      }
    } catch { /* unreadable: try the next place */ }
  }
  return undefined;
}

export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
export const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/* Unique ids that satisfy the snapshot pattern. */
export class Ids {
  private used = new Set<string>();
  make(prefix: string, name: string): string {
    const base = `${prefix}-${name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'x'}`;
    let id = base, i = 2;
    while (this.used.has(id)) id = `${base}-${i++}`;
    this.used.add(id);
    return id;
  }
}

/* Names of variables whose value is probably a secret. Values are never read into the snapshot. */
export const SECRET_NAME = /(TOKEN|KEY|SECRET|PASSWORD|PASSWD|PAT|CREDENTIAL|AUTH)/i;

/* Local paths written in a text (instruction files): absolute, ~ or quoted relative ones, kept only if they are existing folders. */
export function mentionedFolders(env: Env, text: string, baseDir: string): string[] {
  const found = new Set<string>();
  const candidates = [
    ...text.matchAll(/[A-Za-z]:[\\/][^\s`'"<>|*?]+/g),
    ...text.matchAll(/~[\\/][^\s`'"<>|*?]+/g),
    ...text.matchAll(/`([^`\n]+)`/g),
  ].map(m => (m[1] ?? m[0]).replace(/[.,;:)\]]+$/, ''));
  for (const c of candidates) {
    if (/^[a-z]+:\/\//i.test(c) || c.length > 260) continue;
    const p = c.startsWith('~') ? untilde(env, c) : isAbsolute(c) ? c : resolve(baseDir, c);
    const dir = isDir(p) ? p : isFile(p) ? dirname(p) : null;
    // Drive roots and the home folder are not stores: they would overlap everything.
    if (dir && dir !== baseDir && dirname(dir) !== dir && tilde(env, dir) !== '~') found.add(tilde(env, dir));
  }
  return [...found].sort();
}

/* Minimal frontmatter reader for agent and skill files: only flat key: value lines. */
export function frontmatter(text: string): Record<string, string> {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const out: Record<string, string> = {};
  for (const line of m ? m[1].split(/\r?\n/) : []) {
    const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]] = kv[2].replace(/^["']|["']$/g, '').trim();
  }
  return out;
}

export { basename, dirname, isAbsolute, join };
