/* What a skill or a command of Claude Code says of itself in its file (docs/clients.md, checked on 2026-12-30): the tools
   it lets run without asking while it is in use (allowed-tools), who can start it, and the commands it runs by itself, its
   hooks and the ones run while it is loaded (!`command`). The text stays in memory: these parts in their safe form, the
   signals and a fingerprint are all that is kept. */
import { parse as parseYaml } from 'yaml';
import type { Builder } from './builder.ts';
import { hookEntry, hooksFrom, tokens } from './hooks.ts';
import { filesUnder } from './instructions.ts';
import { safeRule } from './safe.ts';
import { basename, dirname, fileHash, fileSize, frontmatter, instructionSignals, obj, readText } from './util.ts';

type Rec = Record<string, unknown>;
export type SkillSource = 'user' | 'project' | 'plugin' | 'managed';

/* The fields at the top of the file. A description with a colon in it is not valid YAML: then one field per line. */
export function header(text: string): Rec {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return {};
  try { return obj(parseYaml(m[1], { logLevel: 'error' })); } catch { return frontmatter(text.replace(/^\uFEFF/, '')); }
}

/* The tools a field lists: a text with spaces or commas between them, or a list. What is in brackets does not split. */
export const grants = (v: unknown): string[] => [...new Set(([v].flat().map(String).join(', ').match(/[^\s,()"'[\]]+(?:\((?:[^()]|\([^()]*\))*\))?/g) ?? []).map(safeRule))].sort();

/* The commands run while the skill is loaded: !`command` at the start of a line or after a space, and ```! blocks. */
const loaded = (text: string): string[] => [...[...text.matchAll(/(?<=^|\s)!`([^`\n]+)`/gm)].map(m => m[1]),
  ...[...text.matchAll(/^```!\s*\n([\s\S]*?)^```/gm)].flatMap(m => m[1].split('\n'))].map(x => x.trim()).filter(Boolean);

/* One fingerprint for all a skill holds, the scripts and documents in its folder included, to tell at the next scan that
   something changed. What a run leaves behind is not part of it. A folder too big is known by the names and sizes of the
   rest. */
const MAX_FILES = 300, MAX_BYTES = 8e6, LEFT_BEHIND = /(?:^|[\\/])(?:__pycache__[\\/].*|\.DS_Store|Thumbs\.db|desktop\.ini|.*\.(?:pyc|log|tmp))$/i;
function folderText(folder: string, main: string): { text: string; files: number } {
  let bytes = MAX_BYTES;
  const others = filesUnder(folder, /./).filter(f => f !== main && !LEFT_BEHIND.test(f.slice(folder.length)));
  const text = others.map((f, i) => { const n = fileSize(f) ?? 0, whole = i < MAX_FILES && n <= bytes; if (whole) bytes -= n; return [f.slice(folder.length).replace(/\\/g, '/'), n, whole ? fileHash(f) : ''].join('|'); }).join('\n');
  return { text, files: others.length };
}

/* Adds one skill to the snapshot, and gives back its id with the commands it runs by itself. whole: the file is the SKILL.md
   of a folder of its own. quiet: the settings of the machine do not let the skills of a person or a project approve
   tools by themselves. still: no command runs while a skill is loaded (disableSkillShellExecution). */
export function skill(b: Builder, client: string, file: string, name: string, source: SkillSource, opts: { store?: string; provenance?: string; vars?: Record<string, string>; whole?: boolean; quiet?: boolean; still?: boolean } = {}): { id: string; hooks: Rec[] } {
  const text = readText(b.cov, client, file) ?? '', fm = header(text), folder = dirname(file);
  const allowed = opts.quiet && (source === 'user' || source === 'project') ? [] : grants(fm['allowed-tools'] ?? []), signals = instructionSignals(text);
  const rest = opts.whole ? folderText(folder, file) : { text: '', files: 0 };
  if (rest.files) b.cov.log(client, folder, 'found', `${rest.files} other files of the skill: compared with the previous scan by fingerprint, not kept`);
  const own = opts.provenance?.split('@')[0], id = b.ids.make('sk', `${own ?? client}-${name}`);
  b.skills.push({ id, client, name, source, path: b.tildePath(file), ...(opts.store ? { store: opts.store } : {}), ...(opts.provenance ? { provenance: opts.provenance } : {}),
    ...(signals.length ? { signals } : {}), ...(allowed.length ? { allowed_tools: allowed } : {}), ...(String(fm['disable-model-invocation']) === 'true' ? { only_user_starts: true } : {}),
    ...(text ? { digest: b.print([text, rest.text].join('\n')) } : {}) });
  const by = `skill ${name}${opts.provenance ? ` (${opts.provenance})` : ''}`, vars = { ...opts.vars, CLAUDE_SKILL_DIR: folder };
  const still = opts.still && source !== 'managed';
  return { id, hooks: [...hooksFrom(b, file, fm, source, vars, by),
    ...(still ? [] : loaded(text)).flatMap(cmd => { const t = tokens(cmd, { HOME: b.env.home, ...vars }); return t.length ? [hookEntry(b, 'SkillLoad', undefined, cmd, t, source, by)] : []; })] };
}
/* The skills of a folder of commands: one per file, named after it. */
export const commandName = (file: string) => basename(file).replace(/\.md$/i, '');
