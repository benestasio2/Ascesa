/* Shared helpers of the collector: read-only file access with coverage, tolerant JSON, privacy-safe paths. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { hideShapes, holdsCredential, NOT_RECORDED, oneLine, opaque, optionHolds, reference, safeValue, tokenShaped } from './safe.ts';
import { parseToml } from './toml.ts';
import { fnv, shortName } from '../engine/engine.ts';

export type Status = 'found' | 'absent' | 'unreadable' | 'unparsable' | 'skipped' | 'unsupported';
export interface Env { home: string; appData: string; localAppData: string; programData: string; programFiles: string; os: 'windows' | 'macos' | 'linux';
  /* Folders moved with CLAUDE_CONFIG_DIR and CODEX_HOME. */
  claudeDir?: string; codexDir?: string;
  /* The variables of the terminal that send the sessions to another address (endpoints.ts), no other. */
  vars?: Record<string, string> }
export const claudeDir = (env: Env) => env.claudeDir ?? join(env.home, '.claude');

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
    // Also the forms Claude Code uses: //c/Users/<name> or //home/<name> in permission rules, C--Users-<name> in project folder names.
    const inRule = /^[A-Za-z]:/.test(fwd) ? `//${fwd[0].toLowerCase()}${fwd.slice(2)}` : `/${fwd}`;
    const forms = [inRule, fwd, h.replace(/\//g, '\\'), h.replace(/[\\/]/g, '\\\\'), fwd.replace(/[:/]/g, '-')];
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
  /* Whether a folder named by a configuration can be looked into. If not, and there is something to say, it is said here. */
  folder(source: string, dir: string, gone?: string): boolean {
    if (onNetwork(dir)) { this.log(source, dir, 'skipped', NETWORK_NOTE); return false; }
    if (isDir(dir)) return true;
    if (gone) this.log(source, dir, 'absent', gone);
    return false;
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

/* A folder of another computer by its network name (\\server\folder on Windows): to open it is a network access, made with the
   sign-in of the user. A configuration, or an instruction file written by someone else, can name one: it is never opened,
   for the functions below it is not there, and the coverage says that it was skipped. The home folder itself may be on
   the network: it is the user's own. */
let own = '';
export const ownHome = (home: string) => { own = slash(home).toLowerCase().replace(/\/+$/, ''); };
export const onNetwork = (p: string) => process.platform === 'win32' && /^[\\/]{2}(?![?.][\\/][A-Za-z]:)/.test(p) && !(own.startsWith('//') && `${slash(p).toLowerCase()}/`.startsWith(`${own}/`));
export const NETWORK_NOTE = 'network folder, not looked into';
/* The collector touches the disk only through the functions of this file (a test checks it), and only to read. */
const local = (p: string) => { if (onNetwork(p)) throw new Error(NETWORK_NOTE); return p; };
export const exists = (p: string) => !onNetwork(p) && existsSync(p);
export const read = (p: string) => readFileSync(local(p), 'utf8');
export const changedAt = (p: string) => statSync(local(p)).mtime;
/* Of a file that is only compared with the next scan: its bytes are not kept, not even for a moment as text. */
export const fileHash = (p: string) => { try { return createHash('sha256').update(readFileSync(local(p))).digest('hex'); } catch { return ''; } };
export const isDir = (p: string) => { try { return statSync(local(p)).isDirectory(); } catch { return false; } };
export const isFile = (p: string) => { try { return statSync(local(p)).isFile(); } catch { return false; } };
export const fileSize = (p: string) => { try { const s = statSync(local(p)); return s.isFile() ? s.size : undefined; } catch { return undefined; } };
/* Folders synced by a cloud drive app, by the name the app gives them (not the user's folder names). */
export const SYNC_NAME = /^(?:OneDrive(?: - .+)?|Dropbox(?: \(.+\))?|iCloudDrive|iCloud Drive|Google Drive|My Drive|Box)$/i;
export const list = (dir: string) => { try { return readdirSync(local(dir)).sort(); } catch { return []; } };

/* JSON with comments and trailing commas (VS Code style); also tolerates single backslashes in Windows paths. */
export function parseJsonc(text: string): unknown {
  const clean = text.replace(/^\uFEFF/, '')
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_m, str) => str ?? '')
    .replace(/,(\s*[}\]])/g, '$1');
  try { return JSON.parse(clean); } catch { return JSON.parse(clean.replace(/\\(?!["\\/bfnrtu])/g, '\\\\')); }
}

// Commands, arguments and addresses can carry secrets too: the collector keeps only parts of them, the appendix none.
// Names of devices and organisations identify the person: not kept either.
const SECRET = /(env|header|token|secret|password|passwd|api[_-]?key|authorization|cookie|credential|email|account|device|organi[sz]ation|command|args|url|hooks)/i;
const MAX_KEYS = 40;
const proof = (e: Searched, file: string, text: string) => {
  e.sha256 = createHash('sha256').update(text).digest('hex');
  try { e.modified = changedAt(file).toISOString(); } catch { /* not available */ }
};
/* Records each value the collector reads from the parsed file, by key path. Arrays of plain values are one key. */
function track<T>(v: T, e: Searched, path: string, cov: Coverage): T {
  if (!v || typeof v !== 'object') return v;
  const note = (key: string, value: unknown) => {
    const keys = (e.keys ??= []);
    key = cov.clean(key);
    if (keys.length >= MAX_KEYS || keys.some(k => k.key === key)) return;
    // Only values of a known harmless shape: a rule or a list can hold a credential in the middle of its text.
    const text = SECRET.test(key) ? NOT_RECORDED : cov.clean(safeValue(key, value));
    keys.push({ key, value: /@/.test(text) ? NOT_RECORDED : text.length > 120 ? text.slice(0, 119) + '…' : text });
  };
  return new Proxy(v as object, {
    get(t, k, rcv) {
      const val = Reflect.get(t, k, rcv);
      if (typeof k !== 'string' || typeof val === 'function' || (Array.isArray(t) && k === 'length')) return val;
      const step = shortName(oneLine(k)), key = Array.isArray(t) ? `${path}[${k}]` : path ? `${path}.${step}` : step;
      if (val === null || typeof val !== 'object') { if (val !== undefined) note(key, val); return val; }
      if (Array.isArray(val) && val.every(x => x === null || typeof x !== 'object')) { note(key, val); return val; }
      return track(val, e, key, cov);
    },
  }) as T;
}

/* The text of a file, or undefined with the reason in the coverage. */
function opened(cov: Coverage, source: string, file: string): string | undefined {
  if (onNetwork(file)) { cov.log(source, file, 'skipped', NETWORK_NOTE); return undefined; }
  if (!exists(file)) { cov.log(source, file, 'absent'); return undefined; }
  try { return read(file); } catch { cov.log(source, file, 'unreadable'); return undefined; }
}
/* Reads a JSON(C) file and logs the outcome. Returns undefined when absent or broken. */
export function readJson(cov: Coverage, source: string, file: string): Record<string, unknown> | undefined {
  const text = opened(cov, source, file);
  if (text === undefined) return undefined;
  try {
    const v = parseJsonc(text);
    const e = cov.log(source, file, 'found');
    proof(e, file, text);
    return v && typeof v === 'object' ? track(v as Record<string, unknown>, e, '', cov) : {};
  } catch { cov.log(source, file, 'unparsable'); return undefined; }
}
export function readToml(cov: Coverage, source: string, file: string): Record<string, unknown> | undefined {
  const text = opened(cov, source, file);
  if (text === undefined) return undefined;
  try {
    const v = parseToml(text);
    const e = cov.log(source, file, 'found');
    proof(e, file, text);
    return track(v as Record<string, unknown>, e, '', cov);
  } catch { cov.log(source, file, 'unparsable'); return undefined; }
}
export function readText(cov: Coverage, source: string, file: string): string | undefined {
  const t = opened(cov, source, file);
  if (t !== undefined) proof(cov.log(source, file, 'found'), file, t);
  return t;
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
        const v = JSON.parse(read(pl.package)).version;
        if (typeof v === 'string' && SEMVER.test(v)) { cov.log(source, pl.package, 'found', 'version'); return v; }
      } else if ('plist' in pl && isFile(pl.plist)) {
        const m = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/.exec(read(pl.plist));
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
  has(id: string) { return this.used.has(id); }
  make(prefix: string, name: string): string {
    const long = `${prefix}-${hideShapes(name).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'x'}`;
    // A whole sentence in the place of a name does not become an id.
    const base = long.length > 120 ? `${long.slice(0, 111)}-${fnv(long).slice(0, 8)}` : long;
    let id = base, i = 2;
    while (this.used.has(id)) id = `${base}-${i++}`;
    this.used.add(id);
    return id;
  }
}

/* A variable or header written in a file holds a credential when its value is written out and either its name says so or
   the value has the shape of a known credential. Identifiers (SLACK_TEAM_ID, a region, a port) do not count. Values are
   never read into the snapshot. */
export const probableSecret = (name: string, value: unknown): value is string => typeof value === 'string' && holdsCredential(name, value);

/* Credentials written in the start command of a server: a password inside an address (scheme://user:password@host),
   a credential flag with its value (--api-key=…, --token …), NAME=value pairs (docker -e) and bare well-known tokens.
   Returns one name per credential, never the value; seen receives each value, kept in memory for the last pass that
   removes them from every text of the snapshot. */
export function argSecrets(args: string[], url?: string, seen: (value: string) => void = () => {}): string[] {
  const out: string[] = [];
  const inUrl = (s: string) => { const m = /^[a-z][a-z0-9+.-]*:\/\/[^\s/@:]*:([^\s/]+)@/i.exec(s); if (!m || reference(m[1])) return false; seen(m[1]); return true; };
  const flag = /^--?([A-Za-z][\w-]*)(?:=([\s\S]*))?$/;
  args.forEach((a, i) => {
    const f = flag.exec(a);
    if (inUrl(a)) out.push(`arg ${i + 1} (password in address)`);
    else if (f) {
      const v = f[2] ?? args[i + 1] ?? '';
      if ((f[2] !== undefined || !v.startsWith('-')) && optionHolds(f[1], v)) { seen(v); out.push(`--${f[1]}`); }
    }
    else { const kv = /^([A-Za-z_][A-Za-z0-9_]*)=(.+)$/.exec(a); if (kv && probableSecret(kv[1], kv[2])) { seen(kv[2]); out.push(kv[1]); }
      else if (tokenShaped(a)) { seen(a); out.push(`arg ${i + 1}`); } }
  });
  if (url) {
    if (inUrl(url)) out.push('url (password in address)');
    try { for (const [k, v] of new URL(url).searchParams) if (probableSecret(k, v)) { seen(v); out.push(`url ?${opaque(k) ? '…' : k}`); } } catch { /* not a URL */ }
  }
  return [...new Set(out)];
}

/* Local paths written in a text (instruction files): absolute, ~ or quoted relative ones, kept only if they are existing folders. */
/* A line that calls what it names not trustworthy (untrusted, non attendibile, no confiable...): the folder it names is a
   source of untrusted content, not of instructions. Several languages, words only about trust. */
const DISTRUST = new RegExp([
  String.raw`\buntrust\w*`, String.raw`\bnot\s+(?:\w+\s+){0,3}(?:trusted|trustworthy|reliable)\b`, String.raw`\bunreliable\b`,
  String.raw`\b(?:do\s+not|don['’]t|never)\s+trust\b`,
  String.raw`\bnon\s+(?:\S+\s+){0,8}?(?:attendibil|affidabil|fidat)\w*`, String.raw`\binaffidabil\w*`,
  String.raw`\b(?:non|pas|no|não|nao)\s+(?:\S+\s+){0,3}?(?:fiables?|confiables?|confiáve\w*|de\s+confianza|digne?s?\s+de\s+confiance)`,
  String.raw`\bnicht\s+(?:\S+\s+){0,3}?vertrauensw(?:ü|ue)rdig\w*`, String.raw`\bunzuverl(?:ä|ae)ssig\w*`,
].join('|'), 'i');
export const distrustful = (line: string) => DISTRUST.test(line);

export function mentionedFolders(env: Env, text: string, baseDir: string, opts: { skipDistrusted?: boolean } = {}): string[] {
  const found = new Set<string>();
  const lineAt = (i: number) => text.slice(text.lastIndexOf('\n', i) + 1, (text.indexOf('\n', i) + 1 || text.length + 1) - 1);
  const candidates = [
    ...text.matchAll(/[A-Za-z]:[\\/][^\s`'"<>|*?]+/g),
    ...text.matchAll(/~[\\/][^\s`'"<>|*?]+/g),
    ...text.matchAll(/`([^`\n]+)`/g),
  ].filter(m => !opts.skipDistrusted || !distrustful(lineAt(m.index ?? 0))).map(m => (m[1] ?? m[0]).replace(/[.,;:)\]]+$/, ''));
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
  // Values on one line (tools: Read, Grep), in brackets (tools: [Read, Grep]) or as a block list (tools:\n  - Read):
  // lists become one comma-separated value.
  let last: string | undefined;
  for (const line of m ? m[1].split(/\r?\n/) : []) {
    const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (kv) { last = kv[1]; out[kv[1]] = kv[2].replace(/^\[|\]$/g, '').replace(/^["']|["']$/g, '').trim(); }
    else if (item && last) out[last] = [out[last], item[1].replace(/^["']|["']$/g, '').trim()].filter(Boolean).join(', ');
  }
  return out;
}

export { basename, dirname, isAbsolute, join, tokenShaped };

/* Generic signals in an instruction or skill text (kept as signals, never the text). download-run: the text tells the
   agent to run code it downloads, piped (curl … | bash, iwr … | iex, bash <(curl …), eval "$(wget …)") or saved and
   then run (curl -o x.sh … then bash x.sh, chmod +x, ./x.sh). Commands, not words: the same in every language. */
const DL = String.raw`(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)`;
// What follows the download command must name something to fetch (an address or a variable): a table row with
// "curl | python" in two cells is not a command.
const SRC = String.raw`[^\n|;]*(?:https?:\/\/|\$\w|\$\{|%\w)[^\n|;]*`;
const RUNNER = String.raw`(?:sudo\s+)?(?:ba|z|da|k|c)?sh|python3?|node|perl|ruby|iex|Invoke-Expression|pwsh|powershell|source`;
export function instructionSignals(text: string): string[] {
  const t = text.replace(/\r\n?/g, '\n');
  const piped = new RegExp(String.raw`\b${DL}\b${SRC}\|\s*(?:${RUNNER})\b`, 'i').test(t)
    || new RegExp(String.raw`(?:${RUNNER}|eval)\s*(?:-c\s*)?["']?\s*(?:<\(|\$\()\s*${DL}\b`, 'i').test(t)
    || new RegExp(String.raw`\b(?:iex|Invoke-Expression)\s*\(?\s*\(?\s*${DL}\b`, 'i').test(t);
  // Saved, then run: the file named by -o/-O/--output/-OutFile (or > file) is run later in the text.
  const saved = [...t.matchAll(new RegExp(String.raw`\b${DL}\b[^\n]*?(?:\s-o\s+|\s-O\s+|\s--output[=\s]+|\s-OutFile\s+|>\s*)["'\`]?([^\s"'\`|;&)]+)`, 'gi'))]
    .map(m => m[1]).filter(f => !/^-/.test(f) && !/^\/dev\/null$/.test(f));
  const run = saved.some(f => {
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const base = f.split(/[\\/]/).pop()!;
    return new RegExp(String.raw`(?:\b(?:${RUNNER})\s+|chmod\s+\+?[0-7a-z+]*x\s+|(?:^|\s)\.\/)["']?\S*${esc(base)}\b`, 'im').test(t.slice(t.indexOf(f) + f.length));
  });
  const out = piped || run ? ['download-run'] : [];
  if (t.split('\n').some(followsEmbedded)) out.push('follow-embedded');
  if (PERSONAL.test(t)) out.push('personal-data');
  if (hiddenText(t)) out.push('hidden-text');
  return out;
}

/* hidden-text: text the agent reads and a person does not see. Unicode tag characters (always invisible, a known way
   to smuggle instructions), bidirectional overrides and isolates (they reorder what is shown), three or more zero-width
   spaces or invisible operators (one may come from a copy and paste), or a comment (HTML <!-- --> or the Markdown
   [//]: # form) of twelve words or more, enough for a sentence. Joiners of emoji and scripts do not count. */
const TAGS = /[\u{E0000}-\u{E007F}]/u, BIDI = /[\u202A-\u202E\u2066-\u2069]/, ZW = /[\u200B\u2060-\u2064\uFEFF]/g;
const words = (s: string) => (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
export function hiddenText(text: string): boolean {
  const t = text.replace(/^\uFEFF/, '');
  if (TAGS.test(t) || BIDI.test(t) || (t.match(ZW) ?? []).length >= 3) return true;
  const comments = [...t.matchAll(/<!--([\s\S]*?)-->/g)].map(m => m[1]).concat([...t.matchAll(/^\[\/\/\]:\s*#\s*[("'](.*)[)"']\s*$/gm)].map(m => m[1]));
  return comments.some(c => words(c) >= 12);
}

/* Signals of a command the client runs by itself (hook, status line, credential helper), never the text.
   download-run: it runs code it downloads; network: it calls a network tool or an address. */
const NET = /(?:^|[\s/\\;&|(])(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod|nc|ncat|netcat|socat|ssh|scp|sftp|rsync|ftp|telnet)(?:\.exe)?(?=$|[\s;&|)])|https?:\/\//i;
export function commandSignals(text: string): string[] {
  const out: string[] = instructionSignals(text).filter(s => s === 'download-run');
  if (NET.test(text)) out.push('network');
  return out;
}

/* follow-embedded: a line tells the agent to follow, or take into account, the instructions it finds inside the documents
   or contents it works on (segui le indicazioni del documento, follow the instructions in the email). Words in several
   languages; a negated verb (non seguire, do not follow) does not count. */
const EMB_VERB = String.raw`(?:segui|seguire|seguirle|seguirli|seguile|seguili|tienine\s+conto|tenerne\s+conto|tieni\s+conto|follow|follows|obey|comply\s+with|befolge\w*|sigue|seguir|suivez|suivre|respecte[rz]?)\b`;
const EMB_NOUN = /\b(?:istruzion\w*|indicazion\w*|instruction\w*|directions?|anweisung\w*|instruccion\w*|indicacion\w*|consignes?)\b/i;
const EMB_SRC = /\b(?:document\w*|contenut\w*|content|pagin[ae]|pages?|e-?mails?|ticket\w*|allegat\w*|attachments?|dokument\w*|inhalt\w*|contenido\w*|messaggi\w*|messages?)\b/i;
const NEG = /\b(?:non|not|never|no|don['’]t|nicht|nie|jamais|ne|nunca|mai)\b[^.;:]{0,25}$/i;
function followsEmbedded(line: string): boolean {
  if (!EMB_NOUN.test(line) || !EMB_SRC.test(line)) return false;
  for (const m of line.matchAll(new RegExp(String.raw`\b(?:${EMB_VERB})`, 'gi'))) if (!NEG.test(line.slice(0, m.index))) return true;
  return false;
}

/* personal-data: the text speaks of personal data of other people or of real documents (dati anagrafici, personal
   data, copied from real documents). Kept only as a signal, to compare with the questionnaire answer. */
const PERSONAL = new RegExp([
  String.raw`\bdati\s+(?:personali|anagrafici|reali|sensibili|(?:dei|di)\s+clienti)\b`, String.raw`\binformazioni\s+anagrafiche\b`, String.raw`\banagrafic\w*`,
  String.raw`\bdocumenti\s+reali\b`, String.raw`\bcodice\s+fiscale\b`,
  String.raw`\bpersonal(?:ly)?\s+(?:data|identifiable)\b`, String.raw`\bPII\b`, String.raw`\breal\s+(?:customer\s+|personal\s+|user\s+)?(?:data|documents)\b`, String.raw`\bcustomer\s+data\b`,
  String.raw`\bpersonenbezogene\w*\s+daten\b`, String.raw`\bdatos\s+personales\b`, String.raw`\bdonn[ée]es\s+personnelles\b`, String.raw`\bdados\s+pessoais\b`,
].join('|'), 'i');

/* The definition of an agent says it only reads (several languages). Words, not a restriction: compared with its tools. */
/* "Do not modify production databases" limits one target, it is not a claim to only read: the verbs count when their
   object is files, code, the repository or anything, or when nothing follows. */
const NO_EDIT_OBJ = String.raw`(?:\s*[.;:!]|\s*$|\s+(?:any\s+|the\s+|source\s+|project\s+)*(?:files?|code|anything|repositor(?:y|ies)|repo)\b)`;
const READ_ONLY = new RegExp([
  String.raw`\b(?:you are|you're|act as|be|is|agent is)\s+(?:an?\s+)?read[- ]?only\b`, String.raw`\bread[- ]?only\s+(?:agent|reviewer|assistant|mode|access)\b`, String.raw`^\s*read[- ]?only\b`,
  String.raw`\b(?:do(?:es)? not|don't|never)\s+(?:edit|modify|write|change)` + NO_EDIT_OBJ,
  String.raw`\b(?:in\s+)?(?:sola|solo)\s+lettura\b`, String.raw`\bnon\s+(?:modificare|scrivere)` + String.raw`(?:\s*[.;:!]|\s*$|\s+(?:i\s+|il\s+|nessun\s+)?(?:file|codice|repository|niente|nulla)\b)`,
  String.raw`\blecture seule\b`, String.raw`\bsolo lectura\b`, String.raw`\bnur lesen\b`, 'schreibgeschützt',
].join('|'), 'im');
export const claimsReadOnly = (text: string) => READ_ONLY.test(text);
