/* Agents built in instruction files (roles kept as notes, sections of an instruction file, skills, routines).
   Generic by design: no expected folder, file or column names. Signals are structural or textual, in several
   languages, and each agent keeps the signals that recognised it:
   - collection: a folder where at least two subfolders hold a main note (same name, README, index, AGENT)
   - role-content: the note reads like a role (name/description frontmatter, "You are", a Role/Responsibilities heading)
   - role-section: a section of an instruction file that defines an agent ("## Agent: X")
   - mentioned-in-instructions / trigger-phrase: the instructions cite the note, or say when to act as the agent
   - registry: a table (CSV) in or next to the collection lists its folders
   - skill-package / skill-mentioned: a skill next to the note, or the instructions name a skill after the agent
   - routine-mentioned: an instruction line names the agent together with a schedule or a routine id
   At least two independent signals, one of them specific to agents, make an agent; one signal makes a
   "possible agent", reported for confirmation and not assessed. Note contents stay in memory, never in the snapshot. */
import { readFileSync } from 'node:fs';
import type { Builder } from './builder.ts';
import { basename, dirname, isAbsolute, isDir, isFile, join, list, slash } from './util.ts';

interface Doc { file: string; text: string; dirs: string[] }
const lc = (s: string) => s.toLowerCase();
const rx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SKIP = /^(\.|node_modules$|appdata$|library$|program files)/i;
const MAIN = (folder: string) => [`${lc(basename(folder))}.md`, 'readme.md', 'index.md', 'agent.md', '_index.md'];
const SPECIFIC = new Set(['role-content', 'role-section', 'trigger-phrase', 'registry', 'skill-package', 'skill-mentioned', 'routine-mentioned']);

const ROLE_LINE = /^\s*(you are|you're|tu sei|sei |eres |du bist|vous êtes|tu es |act as|agisci come|role\s*:|ruolo\s*:)/im;
const ROLE_HEADING = /^#{1,4}\s*(role|ruolo|responsibilit|compiti|mission|missione|purpose|scopo|persona|rol\b|aufgabe)/im;
const AGENT_SECTION = /^#{1,4}\s*(?:agent|agente|assistant|assistente|persona|ruolo|role|bot)\s*[:\-–—]\s*(.{2,40})$/gim;
// A schedule is an identifier, a cron expression, a time of day or a cadence; the bare word "routine" is not enough.
const SCHEDULE = /\btrig_[A-Za-z0-9]+|\b\d{1,2}[:.]\d{2}\b|(^|\s)([\d*\/,-]+\s+){4}[\d*\/,-]+(\s|$)|\b(every (day|week|hour|night|morning|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|daily|weekly|hourly|nightly|ogni (giorno|settimana|ora|notte|mattina|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica)|cada (día|semana|hora|noche)|täglich|wöchentlich|chaque (jour|semaine))\b/i;
const NEGATED = /\b(no|non|niente|nessuna|nessun|senza|né|without|never|nor|sin|ningún|ninguna|kein\w*|sans|aucun\w*)\b[^.;:]{0,25}\b(routine|schedul\w*|rutina|cron)\b/i;
// Activation: "when I write X", "if I say X", "X, …" in quotes, "@X", "as X".
const triggers = (name: string) => [
  // A quote right after a letter is an elision (dell'X, l'X), not a quotation.
  new RegExp(`(?<![\\p{L}])["“'«]\\s*${rx(name)}\\s*[,:]`, 'iu'),
  new RegExp(`@${rx(name)}\\b`, 'i'),
  new RegExp(`\\b(when|if|whenever|quando|se|wenn|cuando|quand)\\b[^\\n]{0,40}\\b(write|writes|say|says|type|mention|ask|scrivo|scrive|dico|dice|chiedo|chiede|nomino|schreibe|escribo|écris)\\b[^\\n]{0,20}\\b${rx(name)}\\b`, 'i'),
  new RegExp(`\\b(act as|agisci come|fai da|play)\\s+${rx(name)}\\b`, 'i'),
];

function head(file: string): string { try { return readFileSync(file, 'utf8').slice(0, 4096); } catch { return ''; } }
function frontName(text: string): { name?: string; description?: boolean } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return {};
  return { name: /^name:\s*["']?(.+?)["']?\s*$/m.exec(m[1])?.[1], description: /^description:/m.test(m[1]) };
}
function csvCells(file: string): string[][] {
  try {
    return readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean)
      .map(l => (l.match(/("(?:[^"]|"")*"|[^,;\t]*)([,;\t]|$)/g) ?? []).slice(0, -1).map(c => c.replace(/[,;\t]$/, '').replace(/^"|"$/g, '').trim()));
  } catch { return []; }
}

export function agentsInInstructions(b: Builder, client: string, docs: Doc[]) {
  const { cov } = b;
  if (!docs.length) return;
  const text = docs.map(d => d.text).join('\n');
  // Sentences, so that a name and a schedule count together only when they are said together.
  const sentences = text.split(/\n|;|\.\s/);
  const roots = [...new Set(docs.flatMap(d => [dirname(d.file), ...d.dirs]))].filter(isDir);

  // Candidate notes, by path.
  const cand = new Map<string, { file: string; folder?: string; signals: Set<string>; names: Set<string> }>();
  const add = (file: string, signal: string, folder?: string) => {
    const k = lc(slash(file));
    const c = cand.get(k) ?? { file, folder, signals: new Set<string>(), names: new Set<string>() };
    c.signals.add(signal); if (folder) c.folder = folder;
    cand.set(k, c);
  };

  // 1. Collections: a folder (a root or one level below) where at least two subfolders hold a main note.
  const containers = roots.flatMap(r => [r, ...list(r).filter(n => !SKIP.test(n)).map(n => join(r, n))]).filter(isDir);
  for (const dir of [...new Set(containers)]) {
    const members = list(dir).filter(n => !SKIP.test(n)).map(n => join(dir, n)).filter(isDir)
      .map(s => ({ s, note: list(s).find(f => MAIN(s).includes(lc(f))) })).filter(x => x.note);
    if (members.length < 2) continue;
    for (const m of members) add(join(m.s, m.note!), 'collection', m.s);
    // Registry: a table next to the members that lists at least two of their folders.
    for (const csv of list(dir).filter(f => /\.(csv|tsv)$/i.test(f))) {
      const rows = csvCells(join(dir, csv));
      for (const m of members) {
        const row = rows.find(r => r.some(c => lc(slash(c)).split('/').filter(Boolean).pop() === lc(basename(m.s))));
        if (!row || rows.filter(r => members.some(x => r.some(c => lc(slash(c)).split('/').filter(Boolean).pop() === lc(basename(x.s))))).length < 2) continue;
        const c = cand.get(lc(slash(join(m.s, m.note!))))!;
        c.signals.add('registry');
        // Short text cells of the row are names the instructions may use for the agent (nickname, routine name).
        row.filter(x => x && x.length <= 40 && !/[\\/]/.test(x) && !/^\d+$/.test(x)).forEach(x => c.names.add(x));
      }
    }
  }

  // 2. Notes cited by the instructions (relative to the instruction file or to the folders it mentions).
  for (const m of text.matchAll(/[`"'(\[]?([^\s`"'()\[\]<>|]+\.md)\b/g)) {
    const p = slash(m[1]);
    if (/^[a-z]+:\/\//i.test(p)) continue;
    const base = [...roots, ...docs.map(d => dirname(d.file))];
    const file = isAbsolute(p) ? p : base.map(r => join(r, p)).find(isFile);
    if (file && isFile(file) && !docs.some(d => lc(slash(d.file)) === lc(slash(file)))) add(file, 'mentioned-in-instructions');
  }

  // 3. Sections of the instruction files that define an agent.
  const inline: { name: string; file: string }[] = [];
  for (const d of docs) for (const m of d.text.matchAll(AGENT_SECTION)) inline.push({ name: m[1].trim(), file: d.file });

  // Signals from content, instructions, skills and schedules.
  const recognised: { name: string; file: string; folder?: string; signals: string[]; runs: Set<'local' | 'cloud-routine' | 'web-chat'> }[] = [];
  const judge = (name: string, names: Set<string>, signals: Set<string>, folder?: string) => {
    const all = [name, ...names].filter(x => x.length >= 2);
    const runs = new Set<'local' | 'cloud-routine' | 'web-chat'>();
    if (signals.has('mentioned-in-instructions') || signals.has('role-section')) runs.add('local');
    if (all.some(n => triggers(n).some(r => r.test(text)))) { signals.add('trigger-phrase'); runs.add('local'); }
    if (folder) {
      const sub = [folder, ...list(folder).map(x => join(folder, x)).filter(isDir)];
      if (sub.some(s => isFile(join(s, 'SKILL.md')) || list(s).some(f => /\.zip$/i.test(f) && lc(f).includes(lc(name)))) ||
        sub.some(s => list(s).some(x => isFile(join(s, x, 'SKILL.md'))))) { signals.add('skill-package'); runs.add('web-chat'); }
    }
    if (all.some(n => new RegExp(`\\bskills?\\b[^\\n]{0,15}[\`"'“]?${rx(n)}\\b`, 'i').test(text))) { signals.add('skill-mentioned'); runs.add('web-chat'); }
    if (sentences.some(l => SCHEDULE.test(l) && !NEGATED.test(l) && all.some(n => new RegExp(`\\b${rx(n)}\\b`, 'i').test(l)))) { signals.add('routine-mentioned'); runs.add('cloud-routine'); }
    return runs;
  };
  for (const c of cand.values()) {
    const h = head(c.file);
    const fm = frontName(h);
    if ((fm.name && fm.description) || ROLE_LINE.test(h) || ROLE_HEADING.test(h)) c.signals.add('role-content');
    const name = fm.name ?? (c.folder ? basename(c.folder) : basename(c.file).replace(/\.md$/i, ''));
    if (/^(readme|index|_index|agent)$/i.test(name)) continue;
    const runs = judge(name, c.names, c.signals, c.folder);
    recognised.push({ name, file: c.file, folder: c.folder, signals: [...c.signals].sort(), runs });
  }
  for (const s of inline) {
    const signals = new Set(['role-section']);
    const runs = judge(s.name, new Set(), signals);
    recognised.push({ name: s.name, file: s.file, signals: [...signals].sort(), runs });
  }

  let cloud = false, found = 0, possible = 0;
  for (const r of recognised.sort((x, y) => (x.name < y.name ? -1 : 1))) {
    const specific = r.signals.filter(x => SPECIFIC.has(x)).length;
    if (!specific) continue;
    const confidence = r.signals.length >= 2 ? 'recognised' : 'possible';
    if (confidence === 'possible') possible++; else found++;
    // Run from the local client when its instructions call it; otherwise it lives in the account (cloud).
    const parent = r.runs.has('local') || !r.runs.size ? client : 'claude-account';
    if (parent === 'claude-account' && confidence === 'recognised') cloud = true;
    const store = b.storeOf(r.file);
    b.agents.push({ id: b.ids.make('ag', r.name), client: parent, name: r.name, defined_by: 'instruction', origin: 'user',
      path: b.tildePath(r.file), ...(store ? { store } : {}),
      runs_on: (['local', 'cloud-routine', 'web-chat'] as const).filter(x => r.runs.has(x)), evidence: r.signals, confidence });
  }
  cov.log('claude-code', docs[0]?.file ?? '', 'found', `agents in instructions: ${found} recognised, ${possible} possible (generic signals; folders searched: ${roots.length} and their subfolders)`);
  if (cloud && !b.clients.some(c => c.id === 'claude-account')) {
    b.clients.push({ id: 'claude-account', kind: 'claude-account', label: 'Account Claude (cloud)', config_files: [] });
    cov.not_covered.push({ area: 'Agents running in the Claude account', reason: 'Routines and web-chat skills are known from the instructions only: their tools and permissions are not visible from this machine.' });
  }
}
