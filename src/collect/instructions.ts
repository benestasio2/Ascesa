/* The files the platforms read as instructions, in the places their documentation names (docs/clients.md, checked on
   2026-12-29). The text stays in memory, to look for generic signals, the folders it names and the agents it defines:
   only the path, those folders and the signals are kept. Each platform is given the files it reads, and no other. */
import type { Builder } from './builder.ts';
import { dirname, fileSize, instructionSignals, isAbsolute, isDir, isFile, join, list, mentionedFolders, readText, strs, tilde, untilde } from './util.ts';

export interface Doc { file: string; text: string; dirs: string[] }
export type InstructionKind = 'claude-md' | 'agents-md' | 'rules' | 'memory' | 'other';

/* The files under a folder with a known ending, a few levels down, in order. */
export function filesUnder(dir: string, ending: RegExp, depth = 4): string[] {
  return list(dir).flatMap(n => {
    const p = join(dir, n);
    if (isFile(p)) return ending.test(n) ? [p] : [];
    return depth > 0 && !n.startsWith('.') && n !== 'node_modules' && isDir(p) ? filesUnder(p, ending, depth - 1) : [];
  });
}

/* One file, read once for each platform. docs: where to keep its text for the search of agents. A memory is written by
   the agent itself: the folders it names are not places it takes instructions from. */
export function instruction(b: Builder, client: string, file: string, kind: InstructionKind, scope: 'user' | 'project' | 'managed', store?: string, docs?: Doc[]): string | undefined {
  const path = tilde(b.env, file), have = b.instructions.find(i => i.client === client && i.path === path);
  if (have) return have.id as string;
  const text = readText(b.cov, client, file);
  if (text === undefined) return undefined;
  const base = dirname(file), named = kind === 'memory' ? [] : mentionedFolders(b.env, text, base);
  // A folder the text calls untrusted is still a space (agents read it), not a source of instructions.
  const mentions = named.length ? mentionedFolders(b.env, text, base, { skipDistrusted: true }) : [];
  named.forEach(m => b.store(untilde(b.env, m)));
  docs?.push({ file, text, dirs: named.map(m => untilde(b.env, m)) });
  // The folder of a project, as Claude Code names it, holds the name of the user: cleaned before it becomes an id.
  const id = b.ids.make('ins', `${client}-${b.cov.clean(path).replace(/^~\/?/, '')}`), signals = instructionSignals(text);
  b.instructions.push({ id, client, kind, scope, path, ...(store ? { store } : {}), ...(mentions.length ? { mentions } : {}), ...(signals.length ? { signals } : {}),
    // A memory is written again at every session: that it changed says nothing.
    ...(kind === 'memory' ? {} : { digest: b.print(text) }) });
  return id;
}

/* Files a CLAUDE.md imports with @path (not inside code), from the folder of the file, four levels deep. */
export function imported(b: Builder, file: string, text: string, depth = 4, seen = new Set<string>()): string[] {
  const plain = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  return [...plain.matchAll(/(?:^|\s)@([^\s'"<>()]+)/g)].flatMap(m => {
    const name = m[1].replace(/[.,:;!?]+$/, ''), p = name.startsWith('~') ? untilde(b.env, name) : isAbsolute(name) ? name : join(dirname(file), name);
    if (seen.has(p) || seen.size >= 20 || (fileSize(p) ?? 1e9) > 1e6) return [];
    seen.add(p);
    return [p, ...(depth > 1 ? imported(b, p, readText(b.cov, 'claude-code', p) ?? '', depth - 1, seen) : [])];
  });
}

/* The other platforms: files of the home folder, and of the project folders. own: only the folders the platform itself
   lists; otherwise the ones any platform works in, where a file made for this platform says that it is used there too.
   also: files common to many platforms, read only in the folders where one of its own was found. */
interface Places { home: string[]; homeDirs?: [string, RegExp][]; files: string[]; dirs?: [string, RegExp][]; also?: string[]; own?: true; first?: true }
const PLACES: Record<string, Places> = {
  // The first one found, in the home folder and in each project: the override replaces AGENTS.md.
  'codex-cli': { home: ['AGENTS.override.md', 'AGENTS.md'], files: ['AGENTS.override.md', 'AGENTS.md'], own: true, first: true },
  vscode: { home: ['.copilot/copilot-instructions.md'], homeDirs: [['.copilot/instructions', /\.instructions\.md$/i]], files: ['.github/copilot-instructions.md', 'AGENTS.md', 'CLAUDE.md'], dirs: [['.github/instructions', /\.instructions\.md$/i]], own: true },
  cursor: { home: [], files: ['.cursorrules'], dirs: [['.cursor/rules', /\.mdc?$/i]], also: ['AGENTS.md'] },
  windsurf: { home: ['.codeium/windsurf/memories/global_rules.md', '.devin/global_rules.md'], homeDirs: [['.devin/rules', /\.md$/i]], files: ['.windsurfrules'], dirs: [['.windsurf/rules', /\.md$/i], ['.devin/rules', /\.md$/i]] },
  'gemini-cli': { home: ['.gemini/GEMINI.md'], files: ['GEMINI.md'] },
};
export function instructionFiles(b: Builder) {
  const known = [...new Set(b.clients.flatMap(c => strs(c.working_folders)))].sort();
  for (const c of b.clients) {
    const at = PLACES[String(c.kind)], id = String(c.id), got: string[] = [];
    if (!at) continue;
    const home = c.kind === 'codex-cli' ? b.env.codexDir ?? join(b.env.home, '.codex') : b.env.home;
    const read = (dir: string, files: string[], dirs: [string, RegExp][] = [], scope: 'user' | 'project', store?: string) => {
      const there = (fs: string[]) => fs.map(f => join(dir, ...f.split('/'))).filter(isFile), found = there(files);
      const its = [...(at.first ? found.slice(0, 1) : found), ...dirs.flatMap(([d, e]) => filesUnder(join(dir, ...d.split('/')), e))];
      for (const f of [...its, ...(its.length && scope === 'project' ? there(at.also ?? []) : [])]) {
        const i = instruction(b, id, f, /AGENTS(?:\.override)?\.md$/.test(f) ? 'agents-md' : /CLAUDE\.md$/.test(f) ? 'claude-md' : /rules/i.test(f) ? 'rules' : 'other', scope, store);
        if (i) got.push(i);
      }
    };
    read(home, at.home, at.homeDirs, 'user');
    for (const p of at.own ? strs(c.working_folders) : known) { const dir = untilde(b.env, p); if (dir !== home) read(dir, at.files, at.dirs, 'project', b.store(dir)); }
    if (got.length) c.instructions = [...new Set([...strs(c.instructions), ...got])];
  }
}
