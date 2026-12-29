/* What may leave the collector. The configuration files hold free text written by people and by the clients (permission
   rules, start commands, addresses, hook patterns), and a credential can be anywhere in it. So nothing is copied as it
   is: only the parts with a known harmless shape are kept (program, subcommand, option names, host, path, wildcard) and
   everything else becomes "…". A list of what secrets look like would always miss one; here what is not recognised is
   hidden. A last pass on the whole snapshot (sweep) removes known credential shapes and the values found in the files. */
import { isAbsolute } from 'node:path';

export const MASK = '…';

/* A text as a person reads it: on one line, without the signs that are not seen but that a terminal or a model reads
   (control codes, marks of direction, zero-width and variation characters, Unicode tags). A single joiner or emoji style
   belongs to a script or to a symbol and stays. */
export const oneLine = (s: string) => s.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').replace(/[\u00ad\u034f\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0d\ufeff\u{e0000}-\u{e0fff}]|[\u200c\u200d]{2,}|[\ufe0e\ufe0f]{2,}/gu, '');

/* Shapes of well-known credentials (GitHub, Slack, OpenAI and similar, AWS, Google, GitLab, Hugging Face, npm, JWT). */
const SHAPES = String.raw`gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|xox[abeprs]-[\w-]{10,}|xapp-[\w-]{10,}|sk-[\w-]{16,}|[srp]k_(?:live|test)_\w{16,}|(?:AKIA|ASIA)[0-9A-Z]{16}|AIza[\w-]{30,}|ya29\.[\w-]{20,}|gl(?:pat|ptt|dt|rt)-[\w-]{20,}|hf_[A-Za-z0-9]{20,}|npm_[A-Za-z0-9]{30,}|pypi-[\w-]{30,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}`;
const TOKEN_SHAPE = new RegExp(`^(?:${SHAPES})$`), TOKEN_ANY = new RegExp(`(?<![A-Za-z0-9])(?:${SHAPES})`, 'g');
export const tokenShaped = (v: string) => TOKEN_SHAPE.test(v.trim().replace(/^Bearer\s+/i, ''));

/* Looks generated, not written by a person: a run of eight or more letters and digits mixed (parts of an id, a key, a
   random subdomain), ten or more digits, or thirty-two letters in a row. */
export const opaque = (s: string) => (s.match(/[A-Za-z0-9]+/g) ?? []).some(r => (r.length >= 8 && /\d/.test(r) && /[A-Za-z]/.test(r)) || /^\d{10,}$/.test(r) || r.length >= 32);

/* Splits a command line respecting quotes; an unclosed quote takes the rest. */
export function words(text: string): string[] {
  return (text.match(/(?:"(?:\\.|[^"\\])*(?:"|$)|'[^']*(?:'|$)|\\\s|[^\s"'])+/g) ?? []);
}
const bare = (t: string) => t.replace(/^(["'])([\s\S]*)\1$/, '$2');

/* Host of an address: labels that look generated are hidden (a random subdomain can be the key to a service). */
export function safeHost(host: string): string {
  const m = /^(\[[0-9a-f:.]+\]|[^:]+)(:(?:\d{1,5}|\*))?$/i.exec(host.trim());
  if (!m) return MASK;
  if (m[1].startsWith('[')) return host.trim();
  if (!/^[\p{L}\p{N}.*_-]+$/u.test(m[1])) return MASK;
  return m[1].split('.').map(l => (opaque(l) && !/^xn--/i.test(l) ? MASK : l)).join('.') + (m[2] ?? '');
}
/* scheme://host/…: no user, no password, no path, no query. The star of a wildcard is kept. */
export function safeAddress(t: string): string {
  const m = /^([a-z][a-z0-9+.-]*):\/\/(?:[^/?#]*@)?([^/?#]*)([\s\S]*)$/i.exec(t);
  if (!m) return MASK;
  return `${m[1]}://${safeHost(m[2])}${m[3] ? `/${MASK}${m[3].includes('*') ? '*' : ''}` : ''}`;
}

/* Paths. A name of a folder is not a secret; a part that has the shape of a credential is hidden anyway. */
const EXT = String.raw`\.(?:js|jsx|ts|tsx|mjs|cjs|py|sh|bash|zsh|ps1|psm1|bat|cmd|exe|rb|pl|php|go|rs|java|kt|cs|c|cpp|h|json|jsonc|yaml|yml|toml|xml|md|mdx|txt|csv|tsv|html|css|scss|sql|cfg|ini|conf|lock|log|pdf|docx|xlsx|pptx|png|jpg|svg|zip|tar|gz|db|sqlite)`;
const FILE_LIKE = new RegExp(String.raw`^[\w@+.* -]+(?:[\\/][\w@+.* -]+)*${EXT}$`, 'i');
export const pathLike = (t: string) => /^(?:[A-Za-z]:[\\/]|~(?:[\\/]|$)|\/|\.{1,2}(?:[\\/]|$))/.test(t) && !/[\n\r"'`;|<>]|:\/\//.test(t);
const safePath = (t: string) => t.split(/([\\/])/).map(p => (tokenShaped(p) ? MASK : p)).join('');

/* Programs whose first words say what they do (git push, gh pr merge): how many plain words may follow the name. Every
   other word after a program is hidden, also when it looks harmless: it may be a value. */
const SUBCOMMANDS: Record<string, number> = { git: 1, gh: 2, glab: 2, npm: 2, pnpm: 2, yarn: 2, bun: 2, deno: 2, uv: 2, pip: 1, pip3: 1, pipx: 2, poetry: 2, pdm: 2, rye: 2, hatch: 2, conda: 1, cargo: 1, go: 1, dotnet: 1, mvn: 1, gradle: 1, make: 1,
  docker: 2, podman: 2, 'docker-compose': 1, kubectl: 1, helm: 2, terraform: 2, tofu: 2, pulumi: 1, ansible: 0, aws: 2, az: 3, gcloud: 3, vercel: 1, netlify: 1, wrangler: 1, supabase: 2, firebase: 1, heroku: 1, fly: 1, flyctl: 1,
  brew: 1, apt: 1, 'apt-get': 1, dnf: 1, yum: 1, pacman: 0, choco: 1, winget: 1, scoop: 1, systemctl: 1, openssl: 1, service: 0, claude: 2, codex: 1, gemini: 1, ollama: 1, code: 0, cursor: 0, stripe: 2, sentry: 0, op: 1, vault: 1 };
/* Programs that run another one: what follows is a program again (for npx and similar, the name of a package). */
const PREFIX = new Set(['sudo', 'env', 'time', 'nohup', 'xargs', 'command', 'builtin', 'exec', 'nice', 'stdbuf', 'timeout', 'winpty', 'doas', 'npx', 'bunx', 'pnpx', 'uvx']);
const OPERATOR = /^(?:&&|\|\|?|;;?|&|>>?|<|2>&1|[12&]>|\(|\)|\{|\}|!)$/;
/* Options written with one dash and a whole word; any other longer one may be a letter with its value attached (-pvalue). */
const LONG_SHORT = new Set(['-name', '-iname', '-path', '-type', '-exec', '-execdir', '-maxdepth', '-mindepth', '-print', '-delete', '-jar', '-version', '-help', '-File', '-Command', '-NoProfile', '-ExecutionPolicy', '-Recurse', '-Force', '-Path', '-Filter', '-Uri', '-Method', '-OutFile', '-Headers', '-Body']);
const star = (t: string) => (t.includes('*') ? '*' : '');

const programName = (t: string) => {
  if (pathLike(t)) return /\s/.test(t) ? `"${safePath(t)}"` : safePath(t);
  return /^[A-Za-z_@][\w.+@-]{0,40}\*?$/.test(t) && !tokenShaped(t) && !(t.length >= 20 && opaque(t)) ? t : `${MASK}${star(t)}`;
};
const optionName = (t: string) => {
  const long = /^(--[A-Za-z][\w-]{0,40})(=[\s\S]*)?$/.exec(t);
  if (long) return opaque(long[1]) ? `--${MASK}` : long[1] + (long[2] ? `=${MASK}${star(long[2])}` : '');
  if (/^-(?:[A-Za-z*]{1,3}|\d{1,4}|-)$/.test(t) || LONG_SHORT.has(t)) return t;
  return `${t.slice(0, 2)}${MASK}${star(t)}`;
};

/* A command line with only the program, its subcommand, the names of the options, hosts, paths and wildcards. */
export function maskCommand(text: string): string {
  const out: string[] = [];
  const push = (t: string) => { if (t !== MASK || out.at(-1) !== MASK) out.push(t); };
  let prog = true, subs = 0, afterOption = false, base = '', before = '';
  for (const raw of words(text)) {
    const t = bare(raw), last = before;
    before = t;
    if (OPERATOR.test(t)) { out.push(t); prog = true; afterOption = false; continue; }
    if (/^\*+$/.test(t)) { push(t); prog = false; afterOption = false; continue; }
    const kv = /^([A-Za-z_]\w{0,60})=([\s\S]*)$/.exec(t);
    if (prog) {
      if (kv) { push(`${kv[1]}=${MASK}`); continue; }
      if (t.startsWith('-')) { push(optionName(t)); continue; }
      // Of a wrapper: how long (timeout 60), and the value of an option (sudo -u name).
      if (PREFIX.has(base) && /^\d{1,4}[smhd]?$/.test(t)) { push(t); continue; }
      if (PREFIX.has(base) && /^-[ugnIkPLsCpr]$/.test(last)) { push(MASK); continue; }
      const name = programName(t);
      push(name);
      base = t.replace(/\\/g, '/').split('/').pop()!.replace(/\.(exe|cmd|bat)$/i, '').toLowerCase();
      prog = PREFIX.has(base); subs = SUBCOMMANDS[base] ?? 0; afterOption = false;
      continue;
    }
    // git -C folder: the subcommand comes after it.
    if (base === 'git' && /^-[Cc]$/.test(last)) { push(!pathLike(t) ? MASK : /\s/.test(t) ? `"${safePath(t)}"` : safePath(t)); afterOption = false; continue; }
    // python -m module, cmd /c command: a program again.
    if ((t === '-m' && /^(?:python[\d.]*|py|pypy3?)$/.test(base)) || (base === 'cmd' && /^\/[ck]$/i.test(t))) { push(t); prog = true; continue; }
    if (t.startsWith('-')) { push(optionName(t)); afterOption = !t.includes('='); continue; }
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) push(safeAddress(t));
    else if (pathLike(t)) push(/\s/.test(t) ? `"${safePath(t)}"` : safePath(t));
    else if (kv) push(`${kv[1]}=${MASK}${star(kv[2])}`);
    // A word after an option may be its value: hidden. A file name with a known extension is kept.
    else if (afterOption) push(`${MASK}${star(t)}`);
    else if (subs > 0 && /^[a-z][a-z0-9:_-]{0,24}\*?$/.test(t) && !opaque(t)) { push(t); subs--; continue; }
    else if (FILE_LIKE.test(t) && !opaque(t)) push(/\s/.test(t) ? `"${t}"` : t);
    else if (/^\$\{?\w{1,40}\}?$/.test(t) || /^[;)}]+$/.test(t)) push(t);
    else if (/^(?:[\p{L}\p{N}-]+\.)+[a-z]{2,}(?::\d+)?\/[\s\S]*$/iu.test(t)) push(`${safeHost(t.slice(0, t.indexOf('/')))}/${MASK}${star(t)}`);
    else push(`${MASK}${star(t)}`);
    subs = 0; afterOption = false;
  }
  return out.join(' ');
}

/* A permission rule (Bash(git push:*), Read(~/x/**), WebFetch(domain:host), mcp__server__tool): the tool, and of its
   content only what maskCommand, a path or a host leave. Applied twice it gives the same text. */
const FILE_TOOLS = /^(?:Read|Edit|Write|MultiEdit|NotebookEdit|NotebookRead|Glob|Grep|LS)$/i, SHELL_TOOLS = /^(?:Bash|PowerShell|Monitor|Shell|runInTerminal)$/i;
export function safeRule(rule: string): string {
  const m = /^\s*([^()\s]+)\s*(?:\(([\s\S]*)\)\s*)?$/.exec(rule);
  if (!m) return MASK;
  const tool = /^[A-Za-z_*][\w.*:-]{0,160}$/.test(m[1]) && !tokenShaped(m[1]) ? m[1] : MASK;
  if (m[2] === undefined) return tool;
  const spec = m[2].trim();
  if (/^\**$/.test(spec)) return `${tool}(${spec})`;
  if (SHELL_TOOLS.test(tool)) { const any = /:\*$/.test(spec); return `${tool}(${maskCommand(any ? spec.slice(0, -2) : spec)}${any ? ':*' : ''})`; }
  if (FILE_TOOLS.test(tool)) return `${tool}(${/[\n\r"'`;|<>=]|:\/\//.test(spec) || spec.length > 260 ? MASK + star(spec) : safePath(spec)})`;
  const dom = /^(domain:)\s*(\S+)$/i.exec(spec);
  if (dom) return `${tool}(${dom[1]}${safeHost(dom[2])})`;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(spec)) return `${tool}(${safeAddress(spec)})`;
  return `${tool}(${/^[\w.:@*/-]{1,80}$/.test(spec) && !opaque(spec) ? spec : MASK + star(spec)})`;
}

/* The pattern of a hook (Edit|Write, mcp__.*__write.*): alternatives made of tool names and wildcards. */
export const safeMatcher = (m: string) => m.split('|').map(p => (/^[\w.*+?^$()[\]\\-]{1,80}$/.test(p.trim()) && !opaque(p) ? p : MASK)).join('|');

/* A value in the list of the keys read (appendix of the evidence): numbers, switches, single plain words, paths, and the
   lists of rules and hosts in their safe form. Anything else is not recorded. */
export const NOT_RECORDED = '(non registrato)';
export function safeValue(key: string, value: unknown): string {
  if (Array.isArray(value)) {
    const xs = value.map(v => safeValue(key, v));
    return xs.includes(NOT_RECORDED) && xs.every(x => x === NOT_RECORDED) ? (xs.length ? NOT_RECORDED : '[]') : JSON.stringify(xs);
  }
  if (typeof value !== 'string') return String(value);
  if (/permissions\.(?:allow|deny|ask)$|allowedTools$/.test(key)) return safeRule(value);
  if (/allowedDomains$|deniedDomains$/.test(key)) return safeHost(value);
  if (pathLike(value)) return safePath(value);
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return safeAddress(value);
  // Connector names (claude.ai Google Drive), modes, versions: a few plain words.
  return /^[\p{L}\p{N}][\p{L}\p{N}._ -]{0,60}$/u.test(value) && !opaque(value) && !tokenShaped(value) ? value : NOT_RECORDED;
}

/* A start command written as one line in "command" (env KEY=value npx -y package): the program and its arguments. An
   assignment before the program goes with the arguments, where the credentials are looked for. */
export function startCommand(command: string, args: string[], isFile: (p: string) => boolean): { program: string; args: string[] } {
  const c = command.trim();
  if (!/\s/.test(c) || (isAbsolute(c) && isFile(c))) return { program: c, args };
  const exe = /^"?((?:[A-Za-z]:[\\/]|\/|~[\\/]|\.{1,2}[\\/])[^"]*?\.(?:exe|cmd|bat|sh|ps1))"?(?:\s+([\s\S]+))?$/i.exec(c);
  const all = exe ? [exe[1], ...words(exe[2] ?? '').map(bare)] : words(c).map(bare);
  const vars: string[] = [];
  while (all.length > 1 && (/^[A-Za-z_]\w*=/.test(all[0]) || all[0] === 'env')) { const v = all.shift()!; if (v !== 'env') vars.push(v); }
  return { program: all[0], args: [...vars, ...all.slice(1), ...args] };
}
/* Base name of an executable, or … when it does not look like one. */
export const safeProgram = (p: string) => {
  const base = p.replace(/\\/g, '/').split('/').pop()!.replace(/\.(exe|cmd|bat)$/i, '');
  return /^[\w.+@ -]{1,60}$/.test(base) && !/^\w+=/.test(base) && !tokenShaped(base) && !(base.length >= 20 && opaque(base)) ? base : MASK;
};

/* Whether the name of a variable, an option, a header or a parameter announces a credential. Read by words, not by pieces
   of words: API_KEY and PGPASSWORD do; MAX_THINKING_TOKENS counts tokens, AUTHOR is not AUTH, KEYBOARD is not KEY, and a
   name that ends with FILE, URL, ID or TYPE says where or how, not the value. */
const wordsOf = (n: string) => n.replace(/([a-z0-9])([A-Z])/g, '$1 $2').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const PASSWORD_WORD = /(?:password|passwd|passphrase|passcode|passwort|kennwort|contrasena|senha)$|^pwd$/;
const CREDENTIAL_WORD = /(?:secrets?|credentials?|apikey|accesskey|token|authorization)$|^(?:cookies?|pat|jwt|bearer|segreto|chiave|clave|chave|schlussel)$/;
const ABOUT = new Set(('file path dir directory folder url uri endpoint host hostname domain server name type method mode enabled disabled enable disable ttl expiry expiration expires timeout interval length limit '
  + 'count size budget max min helper command cmd script provider store storage manager header prefix suffix region version stdin id ids arn user username algorithm alg format scope scopes audience issuer env var usage').split(' '));
const SWITCH = new Set('max min num no disable enable skip use has is allow require'.split(' '));
export function credentialName(name: string): boolean {
  const w = wordsOf(name);
  // A number or the name of an environment at the end changes nothing (API_KEY_2, TOKEN_PROD).
  while (w.length > 1 && /^(?:\d+|prod|production|dev|staging|test|live|old|new|backup|default|main)$/.test(w.at(-1)!)) w.pop();
  const last = w.at(-1) ?? '';
  if (!last || ABOUT.has(last) || (w.length > 1 && SWITCH.has(w[0]))) return false;
  return w.some(x => PASSWORD_WORD.test(x) || CREDENTIAL_WORD.test(x)) || last === 'auth'
    || (last === 'tokens' && w.some(x => /^(?:api|access|auth|secret|refresh|bearer|bot|personal)$/.test(x)))
    || (last === 'key' && !/^(?:public|publishable|primary|foreign|partition|sort|cache|hot|shortcut|idempotency)$/.test(w.at(-2) ?? ''));
}

/* A value that is not written here: it points to the environment or to another command, or is still to be filled in. */
export const reference = (v: string) => /^\s*$|^["']?(?:(?:Bearer|Basic|token)\s+)?(?:\$\{[^}]*\}|\$[A-Za-z_]\w*|\$env:\w+|\$\([^)]*\)|%[^%\s]+%|\{env:[^}]+\}|<[^>]*>|\*+|…\**|x{4,}|(?:your|insert|replace)[ _-][\w -]*)["']?$/i.test(v.trim());
/* The value of a name that announces a credential can still be a mode (AUTH=basic), a switch, a number of tokens, or the
   path of the file that holds it. For a password only a switch and a path are ruled out. */
const MODE = /^(?:true|false|yes|no|on|off|null|none|basic|oauth2?|bearer|digest|ntlm|kerberos|sso|jwt|token|api[-_]?key|password|cookie|default|auto|env|keychain|keyring|required|optional)$/i;
const elsewhere = (v: string) => pathLike(v) && /^~|^[A-Za-z]:|[\\/].*[\\/]|\.\w{1,6}$/.test(v);
const credentialValue = (name: string, v: string) => !elsewhere(v) && (wordsOf(name).some(x => PASSWORD_WORD.test(x)) ? !/^(?:true|false)$/i.test(v) : !MODE.test(v) && !/^\d{1,9}$/.test(v));
/* A name with its value holds a credential when the value is written out and either the name announces it or the value has
   the shape of one. A default is a written value too (${API_KEY:-value}). */
export function holdsCredential(name: string, value: string): boolean {
  const v = /^\s*\$\{\w+:-([^}]*)\}\s*$/.exec(value)?.[1] ?? value;
  return !reference(v) && (tokenShaped(v) || /^(?:Bearer|Basic)\s+\S{8,}$/i.test(v.trim()) || (credentialName(name) && credentialValue(name, v.trim())));
}
/* An option: a bare --key is as often the key of a record, so there the value must look generated. */
export const optionHolds = (name: string, value: string) => holdsCredential(name, value) && (!/^-*key$/i.test(name) || opaque(value));

/* Names of the credentials written inside a permission rule, never the value: a variable (PGPASSWORD=…), an option
   (--token …), a header (Authorization: …), user and password of curl, the password attached to -p, a password inside an
   address, a bare token of a known shape. */
export function ruleSecrets(rule: string): string[] {
  const m = /^\s*(?:Bash|PowerShell|Monitor|Shell|runInTerminal)\s*\(([\s\S]*)\)\s*$/i.exec(rule);
  if (!m) return [];
  const ts = words(m[1].replace(/:\*$/, '')).map(bare), out: string[] = [];
  ts.forEach((t, i) => {
    const kv = /^(?:--?)?([A-Za-z_][\w-]*)=([\s\S]+)$/.exec(t), next = ts[i + 1] ?? '';
    const header = /^([\w-]+)\s*:\s*([\s\S]+)$/.exec(kv ? bare(kv[2]) : t);
    const flag = /^--?([A-Za-z][\w-]*)$/.exec(t);
    const inAddress = /^[a-z][a-z0-9+.-]*:\/\/[^\s/@:]*:([^\s/]+)@/i.exec(kv ? bare(kv[2]) : t);
    if (inAddress) { if (!reference(inAddress[1])) out.push('password in address'); }
    else if (kv && !header && (t.startsWith('-') ? optionHolds : holdsCredential)(kv[1], kv[2])) out.push(t.startsWith('-') ? `--${kv[1]}` : kv[1]);
    else if (header && holdsCredential(header[1], header[2])) out.push(`header ${header[1]}`);
    else if (flag && !next.startsWith('-') && optionHolds(flag[1], next)) out.push(`--${flag[1]}`);
    else if (/^(?:-u|--user)$/.test(t) && /^[^\s:$*]+:[^\s$*]+$/.test(next)) out.push('user and password');
    else if (/^-p\S{4,}$/.test(t) && !reference(t.slice(2)) && /^(?:mysql\w*|mariadb\w*|sshpass|mongo\w*)$/i.test(ts.find(x => !/=/.test(x))?.split(/[\\/]/).pop() ?? '')) out.push('-p (password)');
    else if (/^-p$/.test(t) && /^sshpass$/i.test(ts[i - 1] ?? '') && !reference(next)) out.push('-p (password)');
    else if (tokenShaped(t)) out.push('token');
  });
  return [...new Set(out)];
}

/* Known credential shapes inside a text. "sk-" followed by plain words is a name (sk-claude-code-review), not a key. */
export const hideShapes = (text: string) => text.replace(TOKEN_ANY, m => (/^(?:sk|pypi|xapp|xox\w)-/.test(m) && !opaque(m) ? m : MASK));

/* Last pass on every text of the snapshot: known credential shapes, a password inside an address, and the values of the
   credentials met in the files, wherever they ended up. Values that may be ordinary words are left alone. */
/* The last cleaning of a text: the credentials, then the signs that are not seen, which can also split a credential in two. */
export const readable = (text: string, sweep: (t: string) => string) => { const a = sweep(text), b = oneLine(a); return b === a ? a : sweep(b); };
/* The texts of the snapshot that are names, by the list they are in: never longer than a name. */
export const isName = (at: string) => /(?:^|\.)(?:mcp_servers|skills|agents|account_connectors|pending_mcp)\.(?:name|provenance)$/.test(at);
export function sweeper(values: Iterable<string>): (text: string) => string {
  const known = [...new Set(values)].filter(v => v.length >= 8 && !elsewhere(v) && (opaque(v) || !/^\w[\w .-]*$/.test(v))).sort((a, b) => b.length - a.length);
  return text => {
    let t = hideShapes(text).replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@"']*:[^\s/"']*@/gi, '$1');
    for (const v of known) if (t.includes(v)) t = t.split(v).join(MASK);
    return t;
  };
}
