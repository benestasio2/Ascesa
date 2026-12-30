/* The changes of the plan as text (0.9): for each file one block with all the settings to add, and what has to go, by file
   and key. Only what the simulation of the plan changed, in the file where the collector will read it: the text does what
   the plan promises (settings.test.ts applies it to a computer made up for the test and scans it again). ASCESA writes
   nothing in those files. Pure. */
import { foreign, openRules, skillGrants } from './engine.ts';
import { L } from './lang.ts';
import { openSite, ruleEffect, ruleParts } from './permissions.ts';
import type { CatalogEntry, Patch, Snapshot } from './types.ts';

type Client = Snapshot['clients'][0];
type Rec = Record<string, unknown>;
const uniq = <T>(a: T[]) => [...new Set(a)];
export const MODE_SET = /defaultMode$|^chat\.(?:tools\.(?:global\.)?autoApprove|defaultConfiguration\.approvals)$/;
/* The change that makes a platform ask before each action, as the collector reads it back at the next scan. Undefined when
   it already asks, or when it has no such mode (Codex CLI: only its rules and its sandbox can change). */
export function askMode(c: Client): { text: string; source: 'file' | 'default'; evidence: { file: string; key: string; value: string }[] } | undefined {
  const mode = c.permissions?.mode ?? 'unknown';
  if (['ask', 'plan', 'listed'].includes(mode)) return undefined;
  if (c.kind === 'claude-code') return { text: 'permissions.defaultMode = default', source: 'file', evidence: [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'default' }] };
  const set = c.kind === 'vscode' ? (c.permissions?.evidence ?? []).find(e => MODE_SET.test(e.key)) : undefined;
  return set && { text: set.value === 'true' ? `${set.key} = false` : L(`togli ${set.key}`, `remove ${set.key}`), source: 'default', evidence: [] };
}
/* The agents of a platform that start with a mode of their own that asks less. */
export const ownModes = (s: Snapshot, client: string) => (s.agents ?? []).filter(x => x.client === client && ['bypass', 'auto', 'accept-edits', 'filtered', 'unknown'].includes(x.permission_mode ?? 'ask'));
/* The commands left out of the sandbox that can send data out, and the sites it allows where anyone can receive data. */
export const leaks = (c: Client) => ({ commands: (c.sandbox?.excluded_commands ?? []).filter(x => ruleEffect(`Bash(${x})`, true).out), sites: (c.sandbox?.network?.allowed_domains ?? []).filter(openSite) });

/* set: settings to add to a file. remove: what has to go; without a value, the whole key. rest: part of the change is in
   a file only an administrator can write. */
interface Change { set: { file: string; values: Rec }[]; remove: { file: string; key: string; value?: string }[]; rest?: true }
const MANAGED = /(?:^|\/)managed-settings[^/]*\.json$/, folderOf = (f: string) => f.slice(0, f.lastIndexOf('/') + 1);
/* The settings file of the user, for each platform that has one ASCESA reads. */
const homeOf = (c: Client) => ((c as { config_files?: string[] }).config_files ?? []).find(f => /(?:^|\/)(?:settings\.json|config\.toml)$/.test(f))
  ?? ({ 'claude-code': '~/.claude/settings.json', 'codex-cli': '~/.codex/config.toml' } as Record<string, string>)[c.kind];
/* What the scan read in the files of a platform: file, key and, when harmless, value. */
const readIn = (snap: Snapshot, c: Client): { file: string; key: string; value: string }[] => ((snap.coverage as { searched?: { source: string; location: string; keys?: { key: string; value: string }[] }[] } | undefined)?.searched ?? [])
  .filter(s => s.source === c.kind).flatMap(s => (s.keys ?? []).map(k => ({ file: s.location, key: k.key, value: k.value })));

/* A rule as its file writes it: Claude Code keeps it whole, the others only the command or the site. */
export const asWritten = (c: Client, rule: string): string => (c.kind === 'claude-code' ? rule : (ruleParts(rule).spec ?? rule).replace(/^domain:/, '').replace(/\s\*$/, ''));
const allowRules = (snap: Snapshot, c: Client, catalog: CatalogEntry[], home: string): Change['remove'] => openRules(snap, c, catalog).flatMap(rule => {
  const at = (c.permissions?.evidence ?? []).filter(e => e.value === rule);
  return (at.length ? at : [{ file: home, key: 'permissions.allow' }]).map(e => ({ file: e.file, key: e.key, value: asWritten(c, rule) }));
});
const grants = (snap: Snapshot, c: Client, catalog: CatalogEntry[], all: boolean): Change['remove'] =>
  skillGrants(snap, c, catalog).filter(x => all || !x.skill.only_user_starts).flatMap(x => x.rules.map(value => ({ file: x.skill.path ?? x.skill.id, key: 'allowed-tools', value })));

function sandboxOf(snap: Snapshot, c: Client, catalog: CatalogEntry[], home: string): Change | undefined {
  const { commands, sites } = leaks(c), read = readIn(snap, c);
  if (c.kind === 'codex-cli') return { set: [{ file: home, values: { sandbox_mode: 'workspace-write', sandbox_workspace_write: { network_access: false },
    // Without this key the sandbox is not known to run on native Windows. One already chosen stays.
    ...(snap.host.os === 'windows' && !read.some(k => k.key === 'windows.sandbox') ? { windows: { sandbox: 'elevated' } } : {}) } }], remove: commands.length ? allowRules(snap, c, catalog, home) : [] };
  if (c.kind !== 'claude-code') return undefined;
  // One file sets the sandbox: the first that speaks of it. The socket of a container engine is a way out of it.
  const box = read.filter(k => k.key.startsWith('sandbox.')), file = box[0]?.file ?? home, value = (key: string) => box.find(k => k.key === key)?.value ?? '';
  const wide = value('sandbox.network.allowAllUnixSockets') === 'true', sockets = /docker|podman|containerd/i.test(value('sandbox.network.allowUnixSockets'));
  return { set: [{ file, values: { sandbox: { enabled: true, allowUnsandboxedCommands: false, network: { strictAllowlist: true, ...(wide ? { allowAllUnixSockets: false } : {}) } } } }],
    remove: [...sites.map(value => ({ file, key: 'sandbox.network.allowedDomains', value })), ...commands.map(value => ({ file, key: 'sandbox.excludedCommands', value })), ...(sockets ? [{ file, key: 'sandbox.network.allowUnixSockets' }] : [])] };
}
function approvalOf(snap: Snapshot, c: Client, catalog: CatalogEntry[], home: string): Change {
  const turn = askMode(c), at = (c.permissions?.evidence ?? []).filter(e => MODE_SET.test(e.key)), out: Change = { set: [], remove: [] };
  if (turn && c.kind === 'claude-code') {
    // Every file that sets a mode that asks less, projects included. Without one of the user, the version installed decides.
    const written = [...at, ...readIn(snap, c).filter(k => k.key === 'permissions.defaultMode')];
    const files = uniq([...(written.some(k => folderOf(k.file) === folderOf(home) || MANAGED.test(k.file)) ? [] : [home]), ...written.filter(k => !/^(?:default|manual|plan|dontAsk)$/.test(k.value)).map(k => k.file)]);
    out.set = files.map(file => ({ file, values: { permissions: { defaultMode: 'default' } } }));
  } else if (turn) {
    out.set = at.filter(e => e.value === 'true').map(e => ({ file: e.file, values: { [e.key]: false } }));
    out.remove = at.filter(e => e.value !== 'true').map(e => ({ file: e.file, key: e.key }));
  }
  out.remove.push(...allowRules(snap, c, catalog, home), ...ownModes(snap, c.id).map(x => ({ file: x.path ?? x.id, key: 'permissionMode' })), ...grants(snap, c, catalog, false));
  return out;
}
/* A change of the plan (analysis.ts, interventions) as settings. Undefined when it is not a matter of settings: a
   connector to unlink, a file to move, an access to revoke. */
function changeOf(snap: Snapshot, catalog: CatalogEntry[], id: string): Change | undefined {
  const kind = id.slice(0, id.indexOf(':')), [client, what] = id.slice(id.indexOf(':') + 1).split('|');
  const c = snap.clients.find(x => x.id === client), home = c && homeOf(c);
  if (!c || !home) return undefined;
  if (kind === 'sandbox') return sandboxOf(snap, c, catalog, home);
  if (kind === 'approval') return approvalOf(snap, c, catalog, home);
  const st = kind === 'readonly' ? (snap.stores ?? []).find(x => x.id === what) : undefined, e = kind === 'item' ? catalog.find(x => x.id === what) : undefined;
  if (c.kind === 'claude-code' && e?.kind === 'builtin-tool') return { set: [{ file: home, values: { permissions: { deny: (e.match.names ?? []).filter(n => !c.builtin_tools || c.builtin_tools.includes(n)) } } }], remove: [] };
  if (c.kind === 'claude-code' && st) return { set: [{ file: home, values: { permissions: { deny: [`Edit(${st.location}/**)`] } } },
    // The shell leaves the place alone only in the sandbox, which on native Windows does not run.
    ...(snap.host.os === 'windows' ? [] : [{ file: readIn(snap, c).find(k => k.key.startsWith('sandbox.'))?.file ?? home, values: { sandbox: { filesystem: { denyWrite: [st.location] } } } }])], remove: [] };
  return undefined;
}
/* The only remedy of a cause, on one platform: its patch as settings. Undefined when part of it is not. */
const IN_FILES = ['sandbox', 'deny', 'mode', 'remove_broad_allow', 'remove_auto_approve', 'remove_sandbox_rules', 'remove_skill_grants', 'remove_addresses'];
function patchOf(snap: Snapshot, catalog: CatalogEntry[], pt: Patch, client: string): Change | undefined {
  const c = snap.clients.find(x => x.id === client), home = c && homeOf(c);
  if (!c || !home || !Object.keys(pt).every(k => IN_FILES.includes(k)) || (pt.deny && c.kind !== 'claude-code')) return undefined;
  const mcp = pt.remove_auto_approve ? c.auto_approved_mcp ?? [] : [], box = readIn(snap, c).find(k => k.key.startsWith('sandbox.'))?.file ?? home;
  const parts: (Change | undefined)[] = [...(pt.sandbox ? [sandboxOf(snap, c, catalog, home)] : []), ...(pt.mode || pt.remove_broad_allow ? [approvalOf(snap, c, catalog, home)] : []),
    { set: [...(pt.deny ? [{ file: home, values: { permissions: { deny: pt.deny } } }] : []), ...mcp.filter(e => e.value === 'true').map(e => ({ file: e.file, values: { [e.key]: false } }))],
      remove: [...mcp.filter(e => e.value !== 'true').map(e => ({ file: e.file, key: e.key, value: e.value })), ...(pt.remove_sandbox_rules ? [{ file: box, key: 'sandbox' }] : []), ...(pt.remove_skill_grants ? grants(snap, c, catalog, true) : []),
        // A hook sends to its address next to others on the same event: only that one goes.
        ...(pt.remove_addresses ? (c.endpoints ?? []).filter(foreign).map(e => ({ file: e.file ?? '', key: e.key, ...(e.kind === 'events' ? { value: e.host } : {}) })) : [])] }];
  return parts.every(p => !!p) ? { set: parts.flatMap(p => p!.set), remove: parts.flatMap(p => p!.remove) } : undefined;
}
/* What only an administrator can change is left out. */
const ownFiles = (c: Change | undefined): Change | undefined => c && { set: c.set.filter(x => !MANAGED.test(x.file)), remove: c.remove.filter(x => !MANAGED.test(x.file)), ...([...c.set, ...c.remove].some(x => MANAGED.test(x.file)) ? { rest: true as const } : {}) };

/* Settings of more than one change in one block: lists together, the rest key by key. */
const isRec = (x: unknown): x is Rec => !!x && typeof x === 'object' && !Array.isArray(x);
export const merged = (a: Rec, b: Rec): Rec => Object.entries(b).reduce((o, [k, v]) => ({ ...o, [k]: Array.isArray(v) && Array.isArray(o[k]) ? uniq([...(o[k] as unknown[]), ...v]) : isRec(v) && isRec(o[k]) ? merged(o[k] as Rec, v) : v }), { ...a });
/* TOML for the few settings of Codex CLI: values first, then the tables. */
const toml = (v: Rec): string => {
  const note = (k: string) => (k === 'windows.sandbox' ? `  # ${L('oppure "unelevated", se nessuno può approvare l’installazione come amministratore', 'or "unelevated", when nobody can approve the setup as administrator')}` : '');
  const line = (k: string, x: unknown, at = '') => `${k} = ${JSON.stringify(x)}${note(at + k)}`, rows = Object.entries(v);
  return [rows.filter(([, x]) => !isRec(x)).map(([k, x]) => line(k, x)).join('\n'), ...rows.filter(([, x]) => isRec(x)).map(([k, x]) => [`[${k}]`, ...Object.entries(x as Rec).map(([n, y]) => line(n, y, `${k}.`))].join('\n'))].filter(Boolean).join('\n\n');
};

/* The text to paste. rows: the rows of the plan each part comes from, by key. */
export interface Paste {
  files: { file: string; values: Record<string, unknown>; text: string; rows: string[] }[];
  /* values empty: the whole key goes. file empty: a variable of the terminal. */
  remove: { file: string; key: string; values: string[]; rows: string[] }[];
  /* Rows with something to do outside these files, or with a remedy to choose. */
  by_hand: string[];
  /* Rows that take a tool away: in the text only when the person chooses them. */
  optional: string[];
}
interface Row { key: string; ids: string[]; cause: string | null; avoid: boolean; remedy?: string }
/* fixes: the remedies of a cause that fit this computer, with the platforms each one is for. */
export function pasteOf(snap: Snapshot, catalog: CatalogEntry[], rows: Row[], decisions: Record<string, string | undefined>, fixes: (cause: string) => { patch?: Patch; clients: string[] }[]): Paste {
  const out: Paste = { files: [], remove: [], by_hand: [], optional: [] };
  for (const r of rows) {
    const said = decisions[r.key];
    if (said === 'accepted' || said === 'not-applicable' || r.remedy === 'applied') continue;
    if (r.avoid && said !== 'remediated') { out.optional.push(r.key); continue; }
    const its = r.cause ? fixes(r.cause) : [], one = its.length === 1 && its[0].patch && r.remedy !== 'none' ? its[0] : undefined;
    const changes = (r.cause ? (one ? one.clients.map(c => patchOf(snap, catalog, one.patch!, c)) : []) : r.ids.map(id => changeOf(snap, catalog, id))).map(ownFiles);
    if (!changes.length || changes.some(c => !c || c.rest || !(c.set.length + c.remove.length))) out.by_hand.push(r.key);
    for (const c of changes.filter((x): x is Change => !!x)) {
      for (const s of c.set) {
        const f = out.files.find(x => x.file === s.file);
        if (f) { f.values = merged(f.values, s.values); f.rows = uniq([...f.rows, r.key]); } else out.files.push({ file: s.file, values: s.values, text: '', rows: [r.key] });
      }
      for (const m of c.remove) {
        const x = out.remove.find(y => y.file === m.file && y.key === m.key), values = m.value === undefined ? [] : [m.value];
        if (x) { x.values = values.length && x.values.length ? uniq([...x.values, ...values]).sort() : []; x.rows = uniq([...x.rows, r.key]); } else out.remove.push({ file: m.file, key: m.key, values, rows: [r.key] });
      }
    }
  }
  out.files.sort((a, b) => (a.file < b.file ? -1 : 1));
  out.remove.sort((a, b) => (`${a.file}|${a.key}` < `${b.file}|${b.key}` ? -1 : 1));
  for (const f of out.files) f.text = f.file.endsWith('.toml') ? toml(f.values) : JSON.stringify(f.values, null, 2);
  return out;
}
/* One line for each thing to remove, and the whole of it as one text: for the person to paste, or for an assistant. */
export const removeLine = (m: Paste['remove'][0]): string => `${m.file ? L(`da ${m.file}`, `from ${m.file}`) : L('dalle variabili del terminale', 'from the variables of the terminal')}: ${m.values.length ? `${m.key} → ${m.values.join(', ')}` : L(`la voce ${m.key}`, `the entry ${m.key}`)}`;
export const pasteText = (p: Paste): string => [
  ...p.files.map(f => `${L(`In ${f.file}, da unire a quello che c’è`, `In ${f.file}, to merge with what is there`)}:\n${f.text}`),
  ...(p.remove.length ? [`${L('Da togliere', 'To remove')}:\n${p.remove.map(m => `- ${removeLine(m)}`).join('\n')}`] : []),
].join('\n\n');
