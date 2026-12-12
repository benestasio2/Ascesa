/* --redact: the report hides personal identifiers (user name, folder and repository names, session and routine
   ids, personal paths) behind stable placeholders derived from the local salt: the same name gives the same
   placeholder in every report written in the same output folder, and the placeholder cannot be reversed by
   guessing. The structure is kept (a folder inside another stays inside it), so the findings do not change.
   Node only: the page receives the snapshot already redacted. */
import { createHash } from 'node:crypto';
import type { Answers } from '../engine/answers.ts';
import type { Snapshot } from '../engine/types.ts';

/* Path segments that are the same on every computer: kept, so the reader still sees which configuration was read. */
const KEEP = new Set(['~', 'Users', 'home', 'Desktop', 'Documents', 'Downloads', 'AppData', 'Roaming', 'Local', 'LocalLow', 'Library', 'Application Support',
  'Programs', '.claude', '.config', '.cursor', '.vscode', '.codeium', '.continue', '.gemini', '.codex', '.lmstudio', '.windsurf', 'Claude', 'Code', 'Cursor',
  'Windsurf', 'User', 'globalStorage', 'extensions', 'projects', 'agents', 'skills', 'commands', 'plugins', 'cache', 'marketplaces', 'scratch-workspaces',
  'settings.json', 'settings.local.json', '.claude.json', 'claude_desktop_config.json', 'mcp.json', 'config.json', 'config.yaml', 'config.toml', '.mcp.json', 'mcp_config.json', 'cline_mcp_settings.json', 'workspaceStorage', 'workspace.json',
  'CLAUDE.md', 'AGENTS.md', 'SKILL.md', '.git', 'config']);
const PATH_KEYS = new Set(['location', 'path', 'config_files', 'working_folders', 'folders', 'mentions', 'allowed_paths', 'file', 'script', 'allow_read', 'deny_read', 'allow_write', 'deny_write']);

export function redactor(salt: string, username?: string) {
  const h = (s: string) => createHash('sha256').update(salt + ':redact:' + s).digest('hex').slice(0, 6);
  const seg = (x: string) => KEEP.has(x) || /^[A-Za-z]:$/.test(x) ? x
    : /^.+\.[A-Za-z0-9]{1,5}$/.test(x) ? `file-${h(x.toLowerCase())}${x.slice(x.lastIndexOf('.'))}` : `cartella-${h(x.toLowerCase())}`;
  const seen = new Map<string, string>();
  const path = (p: string) => {
    const out = p.split(/([\\/])/).map(part => (part === '/' || part === '\\' || part === '' ? part : seg(part))).join('');
    if (p.length > 3) seen.set(p, out);
    return out;
  };
  const user = username && username.length > 2 ? new RegExp(username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi') : null;
  // Free text (coverage notes, commands): known paths replaced, longest first, then the user name.
  const text = (s: string) => {
    let out = s;
    // Also with the other separator: a configuration key can name a folder with backslashes ("projects.~\\Folder.x").
    [...seen.keys()].sort((a, b) => b.length - a.length).forEach(k => { const v = seen.get(k)!;
      for (const [x, y] of [[k, v], [k.replace(/\//g, '\\'), v.replace(/\//g, '\\')], [k.replace(/\\/g, '/'), v.replace(/\\/g, '/')]]) out = out.split(x).join(y); });
    return user ? out.replace(user, 'utente') : out;
  };
  return { h, path, text };
}

export function redactSnapshot(snap: Snapshot, salt: string, username?: string): Snapshot {
  const r = redactor(salt, username);
  const s = JSON.parse(JSON.stringify(snap)) as Snapshot & Record<string, unknown>;
  // Ids that carry a personal name are replaced everywhere they are referenced.
  const ids = new Map<string, string>();
  (s.stores ?? []).forEach(x => { ids.set(x.id, `st-${r.h(x.id)}`); x.label = `${x.kind === 'git-repo' ? 'repository' : 'cartella'}-${r.h(x.label ?? x.location)}`; if (x.remotes) x.remotes = x.remotes.map(m => `repo-${r.h(m.toLowerCase())}`); });
  (s.grants ?? []).forEach(g => { ids.set(g.id, `grant-${r.h(g.id)}`); if (g.grantee.kind !== 'other') g.grantee.ref = `${g.grantee.kind === 'routine' ? 'routine' : 'sessione'}-${r.h(g.grantee.ref)}`; });
  (s.instructions ?? []).forEach(i => ids.set(i.id, `ins-${r.h(i.id)}`));
  (s.skills ?? []).forEach(k => ids.set(k.id, `sk-${r.h(k.id)}`));
  const walk = (v: unknown, key: string): unknown => {
    if (typeof v === 'string') return ids.get(v) ?? (PATH_KEYS.has(key) ? r.path(v) : v);
    if (Array.isArray(v)) return v.map(x => walk(x, key));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
    return v;
  };
  const out = walk(s, '') as Record<string, unknown>;
  // Second pass, after every path has been seen: any text that may quote them or the user name (permission rules, notes, commands).
  const free = (v: unknown): unknown => {
    if (typeof v === 'string') return r.text(v);
    if (Array.isArray(v)) return v.map(free);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, free(x)]));
    return v;
  };
  return free(out) as Snapshot;
}

/* Answers about stores are keyed by path: the same placeholders, so they still apply. */
export function redactAnswers(a: Answers | undefined, salt: string): Answers | undefined {
  if (!a?.stores && !a?.treatment && !a?.grants_needed) return a;
  const r = redactor(salt);
  // Keys that hold a folder or a space: "client|folder" (cloud access) and the plan steps that revoke it, unlink or protect a space.
  const cf = (k: string) => { const i = k.indexOf('|'); return i < 0 ? k : `${k.slice(0, i)}|${r.path(k.slice(i + 1))}`; };
  const step = (k: string) => k.split('+').map(id => (id.startsWith('revoke:') ? `revoke:${cf(id.slice(7))}` : id.startsWith('credfile:') ? `credfile:st-${r.h(id.slice(9))}`
    : id.startsWith('unsync:') ? `unsync:st-${r.h(id.slice(7))}` : id.startsWith('readonly:') && id.includes('|') ? `readonly:${id.slice(9, id.indexOf('|'))}|st-${r.h(id.slice(id.indexOf('|') + 1))}` : id)).join('+');
  return { ...a, ...(a.stores ? { stores: Object.fromEntries(Object.entries(a.stores).map(([k, v]) => [r.path(k), v])) } : {}),
    ...(a.grants_needed ? { grants_needed: Object.fromEntries(Object.entries(a.grants_needed).map(([k, v]) => [cf(k), v])) } : {}),
    ...(a.treatment ? { treatment: Object.fromEntries(Object.entries(a.treatment).map(([k, v]) => [step(k), v])) } : {}) };
}
