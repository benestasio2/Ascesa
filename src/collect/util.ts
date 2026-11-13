/* Shared helpers of the collector: read-only file access with coverage, tolerant JSON, privacy-safe paths. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

export type Status = 'found' | 'absent' | 'unreadable' | 'unparsable' | 'skipped' | 'unsupported';
export interface Env { home: string; appData: string; localAppData: string; programData: string; os: 'windows' | 'macos' | 'linux' }

/* Everything the collector touched, in order. Paths are stored with ~ for the home folder. */
export class Coverage {
  searched: { source: string; location: string; status: Status; detail?: string }[] = [];
  not_covered: { area: string; reason: string }[] = [];
  private env: Env;
  constructor(env: Env) { this.env = env; }
  log(source: string, file: string, status: Status, detail?: string) {
    this.searched.push({ source, location: tilde(this.env, file), status, ...(detail ? { detail } : {}) });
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

/* Reads a JSON(C) file and logs the outcome. Returns undefined when absent or broken. */
export function readJson(cov: Coverage, source: string, file: string): Record<string, unknown> | undefined {
  if (!existsSync(file)) { cov.log(source, file, 'absent'); return undefined; }
  let text: string;
  try { text = readFileSync(file, 'utf8'); } catch { cov.log(source, file, 'unreadable'); return undefined; }
  try {
    const v = parseJsonc(text);
    cov.log(source, file, 'found');
    return v && typeof v === 'object' ? v as Record<string, unknown> : {};
  } catch { cov.log(source, file, 'unparsable'); return undefined; }
}
export function readText(cov: Coverage, source: string, file: string): string | undefined {
  if (!existsSync(file)) { cov.log(source, file, 'absent'); return undefined; }
  try { const t = readFileSync(file, 'utf8'); cov.log(source, file, 'found'); return t; } catch { cov.log(source, file, 'unreadable'); return undefined; }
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
