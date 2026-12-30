/* ASCESA engine: snapshot + catalog + rules -> graph -> taint -> findings.
   Pure and deterministic: no I/O, no clock, no Node APIs, so the same code runs in the CLI and in the report.
   Conservative: inside an agent the context is shared (any input can drive any tool); between agents
   contamination travels only along explicit edges (shared stores, instruction files, delegation, grants).
   Everything configured counts as usable: the snapshot cannot tell what a task actually uses. */
import type { Cap, CatalogEntry, Channel, Check, Client, Endpoint, Grant, Malicious, MaliciousEntry, Predicate, Rule, RuleSet, Severity, Skill, Snapshot, Store, SubAgent } from './types.ts';
import { freeEdits, openSite, ruleEffect, ruleParts, setAside, shellRule } from './permissions.ts';
import type { RuleEffect } from './permissions.ts';
import { sha256 } from './sha256.ts';
import { L, list, platformName, spaceName } from './lang.ts';

export const ENGINE_VERSION = '0.21.0';
/* Egress channels in a fixed order; unknown: a component not in the catalog, or an entry without channels. */
export type ExitChannel = Channel | 'unknown';
export const CHANNELS: ExitChannel[] = ['web', 'message', 'share', 'unknown'];
const CAPS: Cap[] = ['U', 'P', 'E', 'W', 'A'];
const SEVERITY: Severity[] = ['critical', 'high', 'medium', 'low', 'review'];
const IMPLEMENTED: Check[] = ['direct-trifecta', 'indirect-trifecta', 'integrity', 'latent-capability', 'unclassified', 'contaminable-instructions', 'reachable-secret', 'shared-identity', 'folder-grant', 'disabled-sandbox',
  'unpinned-package', 'plaintext-credential', 'no-approval', 'auto-approved-mcp', 'no-owner', 'known-vulnerability',
  'download-and-run', 'read-only-claim', 'multi-project-reach', 'embedded-instructions', 'usable-credentials', 'production-identity', 'forgotten-credentials', 'git-trust-all', 'known-malicious', 'hidden-text', 'networked-hook',
  'reachable-transcripts', 'synced-transcripts', 'session-retention', 'self-approving-skill', 'foreign-address'];
const INTERNET = 'internet';
/* The platforms whose files say where the sessions are sent (src/collect/endpoints.ts). */
const READS_ADDRESSES = ['claude-code', 'codex-cli', 'gemini-cli', 'vscode'];
/* Whether the sandbox of a platform runs. The Claude Code sandbox does not run on native Windows, whatever the settings;
   other platforms (Codex CLI) have their own Windows sandbox, so the exception is not general. */
export const sandboxRuns = (os: string, c?: { kind: string; sandbox?: { enabled?: boolean | null } }) => !!c && c.sandbox?.enabled === true && !(os === 'windows' && c.kind === 'claude-code');
/* What the commands left out of the sandbox can do. */
type Boxed = { kind: string; sandbox?: { enabled?: boolean | null; excluded_commands?: string[]; network?: { restricted?: boolean | null; allowed_domains?: string[] } } };
const outside = (c: Boxed | undefined, key: 'out' | 'act') => (c?.sandbox?.excluded_commands ?? []).some(x => ruleEffect(`Bash(${x})`, true)[key] > 0);
/* The network of the commands is limited when the sandbox runs, limits it, no site it allows can be used by anyone, and
   no command that can send data out runs outside it. */
export const networkRestricted = (os: string, c?: Boxed) =>
  sandboxRuns(os, c) && c!.sandbox!.network?.restricted === true && !(c!.sandbox!.network.allowed_domains ?? []).some(openSite) && !outside(c, 'out');
/* An allow for the tools of an MCP server or account connector: mcp__<server> or mcp__<server>__* (tool null, the whole
   server) or mcp__<server>__<tool>. */
export const mcpRule = (a: string) => { const m = /^mcp__(.+?)(?:__(.+))?$/.exec(a); return m ? { server: m[1], tool: !m[2] || m[2] === '*' ? null : m[2] } : null; };
/* A server name as permission rules write it: claude.ai connectors as claude_ai_<Name>, other characters as _. */
export const ruleKey = (s: string) => s.toLowerCase().replace(/^claude[._ ]ai[._ ]/, '').replace(/[^a-z0-9]+/g, '_');
/* A name written by whoever made a file (server, agent, skill), no longer than a name can be: a longer one is cut, and a
   fingerprint keeps it apart from the others and equal to itself in the permission rules. */
export const shortName = (s: string) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > 80 ? `${t.slice(0, 71)}…${fnv(ruleKey(t)).slice(0, 8)}` : t; };
/* Whether an allow rule is about this server, and which tool (null: all of them). Rules write every sign of a name as _,
   so the name can hold __ itself ("GitHub (work)" is GitHub__work_): the known name says where it ends. A rule that
   takes something away is read more strictly, with mcpRule. */
export const ruleOn = (rule: string, name: string): { tool: string | null } | null => {
  if (!rule.startsWith('mcp__')) return null;
  const t = rule.slice(5), key = ruleKey(name), its = (server: string) => ruleKey(server) === key || ruleKey(shortName(server)) === key;
  if (its(t)) return { tool: null };
  for (let i = t.lastIndexOf('__'); i > 0; i = t.lastIndexOf('__', i - 1)) if (its(t.slice(0, i))) return { tool: /^\*?$/.test(t.slice(i + 2)) ? null : t.slice(i + 2) };
  return null;
};
/* A name written in a deny rule can hold wildcards: mcp__*, *. */
const matches = (pattern: string, name: string): boolean => pattern === name || (pattern.includes('*') && new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/(?:\\\*)+/g, '.*')}$`).test(name));
type RuleItem = { kind: string; name: string; entry: string | null; caps: Cap[] };
const isServer = (it: { kind: string }) => it.kind === 'mcp-server' || it.kind === 'account-connector';
/* Whether an allow rule pre-approves, on a server or connector, tools with the capability cap: the whole server when it
   has it, or one tool the catalog marks with it or does not list (fail-closed). */
export const preApproves = (rule: string, items: RuleItem[], entries: Map<string, CatalogEntry>, cap: Cap): boolean => {
  return items.some(it => { const r = isServer(it) && it.caps.includes(cap) ? ruleOn(rule, it.name) : null;
    return !!r && (r.tool === null || !(entries.get(it.entry ?? '')?.tools ?? []).some(t => t.names.includes(r.tool!) && !t.capabilities.includes(cap))); });
};
/* What an allow rule lets these items do without asking: a rule on a server by its catalog entry, the others by themselves. */
export const allowEffect = (rule: string, items: RuleItem[], entries: Map<string, CatalogEntry>, edits: boolean): RuleEffect => mcpRule(rule)
  ? { out: preApproves(rule, items, entries, 'E') ? 1 : 0, act: preApproves(rule, items, entries, 'A') ? 1 : 0 } : ruleEffect(rule, edits);
/* The catalog entry of an element. All given match criteria must hold. The plan asks for the same elements hundreds of
   times: each answer is kept with its catalog, which is never changed in place. */
const entryMemo = new WeakMap<object, Map<string, CatalogEntry | null>>();
const entryFor = (catalog: CatalogEntry[], kind: CatalogEntry['kind'], client: string, name: string, pkg?: string, host?: string): CatalogEntry | null => {
  let memo = entryMemo.get(catalog);
  if (!memo) entryMemo.set(catalog, memo = new Map());
  const k = JSON.stringify([kind, client, name, pkg, host]), have = memo.get(k);
  if (have !== undefined) return have;
  const found = findEntry(catalog, kind, client, name, pkg, host);
  memo.set(k, found);
  return found;
};
const findEntry = (catalog: CatalogEntry[], kind: CatalogEntry['kind'], client: string, name: string, pkg?: string, host?: string) =>
  catalog.find(e => e.kind === kind
    && (!e.match.client_kinds || e.match.client_kinds.includes(client))
    && (!e.match.names || e.match.names.some(n => kind === 'account-connector' ? connectorKey(n) === connectorKey(name) : lc(n) === lc(name)))
    && (!e.match.packages || (!!pkg && e.match.packages.some(p => lc(p) === lc(pkg))))
    && (!e.match.url_hosts || (!!host && e.match.url_hosts.some(h => lc(h) === lc(host))))
    && !!(e.match.names || e.match.packages || e.match.url_hosts)) ?? null;
/* The makers of the platforms, and the cloud services that run their models: an address of theirs is where the sessions go
   anyway. Not a whole cloud: on amazonaws.com or azure.com anyone can open an address. */
const MAKERS = [/(?:^|\.)(?:anthropic\.com|claude\.com|claude\.ai|openai\.com|chatgpt\.com|githubcopilot\.com)$/, /^(?:[\w-]+\.)*(?:bedrock[\w-]*|aws-external-anthropic)\.[\w.-]*(?:amazonaws\.com(?:\.cn)?|api\.aws)$/,
  /^(?:[\w-]+-)?(?:aiplatform|generativelanguage|cloudcode-pa)\.(?:[\w-]+\.)*googleapis\.com$/, /\.(?:services\.ai|openai|cognitiveservices)\.azure\.(?:com|us|cn)$/];
export const ofMaker = (host: string) => { const h = lc(host).replace(/:\d+$/, ''); return MAKERS.some(re => re.test(h)); };
/* An address on the internet that is not of the makers. What the administrator of the computer sets is a choice of whoever
   answers for it, not something to find out. */
export const foreign = (e: Endpoint) => e.place === 'internet' && e.scope !== 'managed' && !(e.kind === 'model' && ofMaker(e.host));
/* The allow rules of a platform that let data leave or something change without asking: the ones to remove for a
   confirmation of each action. A server the catalog does not know can do anything. */
const itemsOf = (snap: Snapshot, c: Client, catalog: CatalogEntry[]): RuleItem[] => {
  const item = (kind: 'mcp-server' | 'account-connector', name: string, e: CatalogEntry | null): RuleItem => ({ kind, name, entry: e?.id ?? null,
    caps: e && e.status === 'reviewed' ? [...e.capabilities, ...(e.tools ?? []).flatMap(t => t.capabilities), ...(e.conditions ?? []).flatMap(k => k.add ?? [])] : ['U', 'P', 'E', 'W', 'A'] });
  return [...(c.account_connectors ?? []).map(x => item('account-connector', x.name, entryFor(catalog, 'account-connector', c.kind, x.name))),
    ...(snap.mcp_servers ?? []).filter(m => m.client === c.id).map(m => item('mcp-server', m.name, entryFor(catalog, 'mcp-server', c.kind, m.name, m.package, m.url_host)))];
};
export const openRules = (snap: Snapshot, c: Client, catalog: CatalogEntry[]): string[] => {
  const items = itemsOf(snap, c, catalog), entries = new Map(catalog.map(e => [e.id, e]));
  return (c.permissions?.allow ?? []).filter(r => { const e = allowEffect(r, items, entries, false); return e.out || e.act; });
};
/* A cloud routine as the platform it is: a session of Claude Code with its own connectors, where a model reviews the
   actions (documentation of the product, 2026-12-30). Its list of allowed tools says what skips that review. */
export const routineClient = (a: SubAgent): Client => ({ id: a.id, kind: 'claude-code', label: a.name, account_connectors: (a.connectors ?? []).map(name => ({ name, evidence: 'observed' })),
  permissions: { mode: 'filtered', allow: a.allowed_tools ?? [], deny: a.denied_tools ?? [], evidence: (a.allowed_tools ?? []).map(value => ({ file: 'claude.ai/code/routines', key: 'allowed_tools', value })) } });
/* What a routine sends or does on its services without that review: file edits in its own copy never go through it. */
export const openTools = (snap: Snapshot, a: SubAgent, catalog: CatalogEntry[]): string[] => openRules(snap, routineClient(a), catalog).filter(r => !setAside(r) && (shellRule(r) || !!mcpRule(r) || ruleEffect(r).out > 0));
/* The settings kept in a repository hold for a routine that clones that one only: which one it is. */
export const onlyRepository = (snap: Snapshot, a: SubAgent): Store | undefined => {
  const its = (snap.stores ?? []).filter(s => a.repositories?.includes(s.id)), urls = (s: Store) => (s.remotes ?? []).map(lc);
  return its.length === (a.repositories?.length ?? 0) && its.length && urls(its[0]).some(u => its.every(s => urls(s).includes(u))) ? its[0] : undefined;
};
/* A deny or ask rule that covers another rule: the same tool with no limit, the same text, or a shorter prefix. The rules
   on Bash hold for Monitor too. */
const covers = (d: string, a: string): boolean => {
  const x = ruleParts(d), y = ruleParts(a), mx = mcpRule(d), my = mcpRule(a);
  if (mx && my) return ruleKey(mx.server) === ruleKey(my.server) && (mx.tool === null || mx.tool === my.tool);
  if (x.tool !== y.tool && !(x.tool === 'Bash' && y.tool === 'Monitor')) return false;
  if (!x.spec || /^\*+$/.test(x.spec) || x.spec === y.spec) return true;
  const head = /^([^*]+?)(?::\*|\s\*)$/.exec(x.spec)?.[1];
  return !!head && !!y.spec && (y.spec === head || y.spec.startsWith(`${head} `) || y.spec.startsWith(`${head}:`));
};
/* What a skill lets run without asking while it is in use (allowed-tools): only the tools that let data leave or change
   something, without those a deny or ask rule of the platform stops first. */
interface Granted { skill: Skill; rules: { rule: string; e: RuleEffect }[] }
const grantedBy = (snap: Snapshot, c: Client, items: RuleItem[], entries: Map<string, CatalogEntry>, edits: boolean): Granted[] =>
  (snap.skills ?? []).filter(k => k.client === c.id && k.allowed_tools?.length).sort((a, b) => cmp(a.id, b.id)).map(skill => ({ skill,
    rules: skill.allowed_tools!.filter(r => ![...(c.permissions?.deny ?? []), ...(c.permissions?.ask ?? [])].some(d => covers(d, r))).map(rule => ({ rule, e: allowEffect(rule, items, entries, edits || freeEdits(skill.allowed_tools!)) })).filter(x => x.e.out || x.e.act) })).filter(x => x.rules.length);
/* The same for the plan: what has to go from the file of each skill. Those an administrator installed (managed) are apart,
   since the person cannot change them. */
export const skillGrants = (snap: Snapshot, c: Client, catalog: CatalogEntry[], managed = false): { skill: Skill; rules: string[] }[] =>
  grantedBy(snap, c, itemsOf(snap, c, catalog), new Map(catalog.map(e => [e.id, e])), false).filter(x => (x.skill.source === 'managed') === managed).map(x => ({ skill: x.skill, rules: x.rules.map(r => r.rule) }));
/* The skills whose permissions have to go for the platform to ask before every action: those the model can start. */
export const openSkills = (snap: Snapshot, c: Client, catalog: CatalogEntry[]): Skill[] => skillGrants(snap, c, catalog).map(x => x.skill).filter(k => !k.only_user_starts);
const bare = (rules: string[], tool: string) => rules.some(r => { const { tool: t, spec } = ruleParts(r); return (!spec || /^\*+$/.test(spec)) && (matches(t, tool) || (t === 'Bash' && tool === 'Monitor')); });

// JSON with sorted keys: equal content gives equal bytes, hence equal hashes.
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical((v as Record<string, unknown>)[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
/* Fingerprints of catalog and rules (7.10): SHA-256 of the canonical JSON, kept per object since the plan re-runs the
   engine many times on the same catalog and rules. */
const hashes = new WeakMap<object, string>();
const hashOf = (o: object, make: () => unknown) => { let h = hashes.get(o); if (!h) { h = sha256(canonical(make())); hashes.set(o, h); } return h; };
// FNV-1a 64: stable ids and repeatability hashes without crypto APIs. Not a security hash.
// The plan runs the engine hundreds of times on nearly the same findings: what was computed once is kept.
const seenFnv = new Map<string, string>();
export function fnv(s: string): string {
  const have = seenFnv.get(s);
  if (have) return have;
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(s)) h = ((h ^ BigInt(b)) * 0x100000001b3n) & 0xffffffffffffffffn;
  const out = h.toString(16).padStart(16, '0');
  if (seenFnv.size > 20000) seenFnv.clear();
  seenFnv.set(s, out);
  return out;
}
export const causeId = (rule: string, key: string) => `${rule}-${fnv(`${rule}|${key}`).slice(0, 6)}`;
/* What the name of a cloud identity says of it: production, administrator (R22). */
export const PROD_NAME = /(^|[^a-z])prod(?![a-z])|production|(^|[^a-z])prd(?![a-z])/i;
export const ADMIN_NAME = /admin|owner|root|superuser|poweruser|full.?access/i;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const uniq = (a: string[]) => [...new Set(a)].sort(cmp);
const lc = (s: string) => s.toLowerCase();
/* Connector names come in several spellings (claude.ai Google Drive, Google Drive, google-drive, google_drive): one key. */
export const connectorKey = (s: string) => lc(s).replace(/^claude\.ai\s+/, '').replace(/[\s_-]+/g, ' ').trim();
const capsSorted = (s: Set<Cap>) => CAPS.filter(c => s.has(c));

/* Where an item comes from: config = read in the configuration; catalog = deduced from the catalog (built-in tools
   not listed by the collector); trace = a file shows it existed once; declared = questionnaire answer. */
export type Source = 'config' | 'catalog' | 'trace' | 'declared';
export interface Item {
  id: string; client: string; kind: CatalogEntry['kind']; name: string;
  entry: string | null; tools: string[] | null; paths: string[]; caps: Cap[]; source: Source;
  /* Not in the catalog: an MCP server or an account connector gets the worst plausible capabilities, said so. */
  worst?: 'local' | 'remote' | 'connector';
  /* Companion of an item whose catalog entry is a draft (decided 2026-12-12): it holds only the capabilities the
     draft leaves out, at the worst case. What a draft assigns rests on quotes and counts; what it leaves out is not
     believed until a person reviews the entry. */
  draft?: true;
  /* How data can leave through this item: only when it has E. */
  channels?: ExitChannel[];
  /* Known flags of an MCP server (read-only), from the configuration. */
  flags?: string[];
  /* Tools of a server or connector denied one by one. */
  denied?: string[];
  /* Of a cloud routine: what it can do only if its environment reaches the network, which was not read. */
  network?: Cap[];
}
/* Whether a person confirms each action. yes: always; filtered: a model reviews the actions and asks a person only for
   some; partial: some actions run without asking; no: everything can run without asking; unverified: not read. */
export type ApprovalState = 'yes' | 'filtered' | 'partial' | 'unverified' | 'no';
const STATES: ApprovalState[] = ['no', 'partial', 'unverified', 'filtered', 'yes'];
/* out: before data can leave; act: before something that cannot be undone; status: the weaker of the two. source
   default: no file sets the mode, it is the one the installed version starts with. */
export interface Approval { status: ApprovalState; out: ApprovalState; act: ApprovalState; evidence: { file: string; key: string; value: string }[]; source?: 'default' }
export interface AgentResult {
  id: string; client: string; parent: string | null; name: string; origin: string | null;
  caps: Cap[]; ingress: 'direct' | 'indirect' | 'none'; taint_path: string[]; indirect_path: string[];
  reads: string[]; writes: string[]; instruction_stores: string[]; per_action_approval: boolean; approval: Approval;
  /* All its irreversible actions are commands, and the sandbox keeps the commands in the work folder without network. */
  confined?: true;
  /* A sub-agent with all its client's tools: same exposure as the client, so the agent-level rules are reported once, on the client. */
  inherits: boolean; runs_on: string[];
  items: { id: string; name: string; entry: string | null; caps: Cap[]; source: Source; worst_case?: true; channels?: ExitChannel[]; network?: Cap[] }[];
  /* What holds without the components ASCESA does not know, when they would change it at worst: the risks that count are
     computed from these values, the worst case from the ones above. */
  known?: KnownPart;
}
export type KnownPart = Pick<AgentResult, 'caps' | 'ingress' | 'taint_path' | 'indirect_path' | 'reads' | 'approval' | 'confined'>;
/* reaches (agent to a credential it can read) and acts-as (agent to an account shared with other agents) are drawn in the
   graph only (2026-12-12): they are added after the rules ran, so taint and findings do not depend on them. */
export interface Edge { from: string; to: string; type: 'reads' | 'writes' | 'instructs' | 'delegates' | 'egress' | 'syncs' | 'reaches' | 'acts-as' }
export interface Finding {
  id: string; rule: string; title: string; severity: Severity; base_severity: Severity;
  agent: string | null; path: string[]; evidence: string[]; detail: string; remediation: string; refs: string[];
  /* What was read and has to go, when the evidence is a file: the permissions a skill gives itself (R31). */
  values?: string[];
  /* detected: from the configuration alone; declared: it also rests on questionnaire answers (known, not detected). */
  basis: 'detected' | 'declared';
  /* confirmed: it holds with the detected elements alone; uncertain: it rests on deduced, trace or declared elements. */
  confidence: 'confirmed' | 'uncertain';
  /* network: it depends on the sites the environment of a cloud routine can reach, which were not read. */
  uncertain: { item: string; agent: string; source: Source | 'network' }[];
  /* Assumptions the finding rests on, in plain words (inherited tools, untrusted grantees, synced folders). */
  assumptions: string[];
  cause: string;
  /* A declaration about a space the finding goes through (M2): it lowers the severity only when no exposed writer
     was detected there; otherwise the declaration is contradicted by the evidence and the severity stays. */
  declared?: { store: string; effect: 'lowered' | 'contradicted'; writers: string[] };
  /* Catalog entries the finding rests on that have no declared source (2.5): their capabilities are not verified. */
  unverified?: string[];
  /* What the finding would not exist without, and is not certain: components not in the catalog, whose capabilities are
     the worst case, and traces of the cloud. A finding that holds without them does not name them. */
  worst_case?: string[];
  /* Among them, the traces: connectors a platform saw once, accesses of cloud sessions and routines that only a local
     file knows. They may be gone. */
  traces?: string[];
  /* The path in the worst case, when the unknown components would give another one to a finding that holds anyway. */
  worst_path?: string[];
  /* The rule is experimental: the finding is shown but does not set the level of the report. */
  experimental?: true;
}
/* Findings with the same cause (same rule and same thing to fix) grouped; finding ids stay traceable inside. */
export interface Cause {
  id: string; rule: string; key: string; severity: Severity; confidence: 'confirmed' | 'uncertain'; basis: 'detected' | 'declared';
  entities: string[]; findings: string[];
  experimental?: true;
  /* No finding of the cause would exist without the worst case assumed for an unknown component, or without a trace of
     the cloud (traces: only for that): listed with its level, not counted. */
  worst_case?: true; traces?: true;
}
/* The components whose capabilities are assumed at the worst: not in the catalog, or left out by a draft. */
export const unknownIn = (res: Pick<Result, 'agents'>): string[] => uniq(res.agents.flatMap(a => a.items.filter(it => it.worst_case && it.source !== 'trace').map(it => it.name)));
/* What is known of an access given to a session or a routine of the cloud. A local file only says that it was given: a
   trace, not a fact (decided 2026-12-14). It counts once the state of the account (seen) or the person (said) confirms
   it; until then it is only possible, like what a component ASCESA does not know could do. left: the account says that
   the routine is off or gone, so today its permission lets nobody in. */
export type AccessUse = 'seen' | 'left' | 'said' | 'trace';
export const accessUse = (clients: Client[], g: Grant): AccessUse => (g.grantee.kind === 'other' ? 'said' : g.grantee.state === 'active' ? 'seen' : g.grantee.state ? 'left'
  : !['remote-session', 'routine'].includes(g.grantee.kind) ? 'seen' : g.folders.some(f => clients.find(c => c.id === g.client)?.declared_grants?.[f] === 'yes') ? 'said' : 'trace');
/* What only a local file says of the cloud and the assessment would change with: it may be gone, and nobody confirmed it. */
export const tracesIn = (res: Pick<Result, 'findings' | 'agents'>): string[] => uniq([...res.findings.flatMap(f => f.traces ?? []),
  ...res.agents.filter(a => a.known).flatMap(a => a.items.filter(it => it.worst_case && it.source === 'trace').map(it => it.name))]);
/* The components a cause of R5 is about: what to do is to find out what they do, so the action names them. */
export const unknownOf = (res: Pick<Result, 'agents' | 'findings'>, c: Pick<Cause, 'rule' | 'findings'>): string[] => { if (c.rule !== 'R5') return [];
  const ids = new Set(res.findings.filter(f => c.findings.includes(f.id)).flatMap(f => f.evidence)); return uniq(res.agents.flatMap(a => a.items.filter(it => ids.has(it.id)).map(it => it.name))); };
export interface Result {
  meta: { engine_version: string; rules_version: string; snapshot_hash: string; catalog_hash: string; rules_hash: string };
  agents: AgentResult[];
  graph: { nodes: { id: string; kind: 'agent' | 'store' | 'grantee' | 'egress' | 'secret' | 'identity'; label: string; parent?: string; tainted: boolean }[]; edges: Edge[] };
  findings: Finding[];
  causes: Cause[];
  possible_agents: { id: string; name: string; path: string; evidence: string[] }[];
  not_evaluated: { rule: string; title: string; reason: string }[];
  /* Every technical check run (2.1): rule by subject, with its outcome. Without it, no findings would mean nothing. */
  controls: Control[];
  notes: string[];
  summary: Record<Severity, number>;
}

export interface Control { rule: string; subject: string; outcome: 'passed' | 'failed' | 'not-applicable' | 'not-evaluated'; note?: string }

/* Known malicious packages: the ecosystem from the command that starts the server; when the command does not say,
   a scoped name is npm and a plain one is looked up in both. Indexed once per list, not at every run of the engine. */
const NPM_CMD = ['npx', 'npm', 'node', 'bunx', 'bun', 'pnpm', 'pnpx', 'yarn'], PY_CMD = ['uvx', 'uv', 'pip', 'pipx', 'python', 'python3', 'py'];
export const ecosystemsOf = (m: { command?: string; package?: string }): string[] => {
  const c = lc((m.command ?? '').replace(/\.(exe|cmd)$/i, ''));
  return NPM_CMD.includes(c) ? ['npm'] : PY_CMD.includes(c) ? ['PyPI'] : m.package?.startsWith('@') ? ['npm'] : ['npm', 'PyPI'];
};
const malIndex = new WeakMap<object, Map<string, MaliciousEntry[]>>();
const pyName = (n: string) => n.toLowerCase().replace(/[-_.]+/g, '-');
const malKey = (eco: string, name: string) => `${eco}|${eco === 'PyPI' ? pyName(name) : name}`;
const entriesFor = (mal: Malicious, m: { command?: string; package?: string }): MaliciousEntry[] => {
  let idx = malIndex.get(mal);
  if (!idx) { idx = new Map(); for (const e of mal.entries) { const k = malKey(e.ecosystem, e.package); idx.set(k, [...(idx.get(k) ?? []), e]); } malIndex.set(mal, idx); }
  return m.package ? ecosystemsOf(m).flatMap(eco => idx!.get(malKey(eco, m.package!)) ?? []) : [];
};
// A version-specific entry counts only when the configured version is one of those listed.
export const maliciousOf = (mal: Malicious | undefined, m: { command?: string; package?: string; version?: string }): MaliciousEntry[] =>
  !mal ? [] : entriesFor(mal, m).filter(e => e.versions === '*' || (!!m.version && e.versions.includes(m.version)));
/* Only the entries that concern the packages of a snapshot: what the page carries instead of the whole list. */
export const narrowMalicious = (rules: RuleSet, snap: Snapshot): RuleSet => (!rules.malicious ? rules : { ...rules,
  malicious: { ...rules.malicious, entries: [...new Set((snap.mcp_servers ?? []).flatMap(m => entriesFor(rules.malicious!, m)))] } });

/* Version inside a range of an advisory: numeric comparison of the dotted parts, pre-release tags ignored. */
const vparts = (v: string) => v.replace(/^v/, '').split(/[.+-]/).slice(0, 3).map(x => parseInt(x, 10) || 0);
const vcmp = (a: string, b: string) => { const x = vparts(a), y = vparts(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0); return 0; };
export const affects = (version: string, r: { introduced: string; fixed?: string; last_affected?: string }) =>
  vcmp(version, r.introduced) >= 0 && (r.fixed ? vcmp(version, r.fixed) < 0 : r.last_affected ? vcmp(version, r.last_affected) <= 0 : true);

/* State of a catalog entry at the time of the scan (2.5): verified only when reviewed on a declared source in the
   last REVIEW_DAYS days; otherwise draft, no source, or review expired. Deterministic: the date is the snapshot's. */
export const REVIEW_DAYS = 183;
export type EntryState = 'verified' | 'draft' | 'no-source' | 'expired';
export const entryState = (e: CatalogEntry, at?: string): EntryState => {
  if (e.status !== 'reviewed') return 'draft';
  if (!e.source || !e.reviewer) return 'no-source';
  const age = at ? (Date.parse(at.slice(0, 10)) - Date.parse(e.reviewed)) / 86_400_000 : 0;
  return age > REVIEW_DAYS ? 'expired' : 'verified';
};

/* A path as it is compared: forward slashes, no final one, lower case where the system does not tell cases apart. The
   plan runs the engine hundreds of times on the same few paths, so each one is normalised once. */
const pathKeys = [new Map<string, string>(), new Map<string, string>()];
const pathKey = (p: string, caseless: boolean): string => {
  const m = pathKeys[caseless ? 1 : 0];
  let k = m.get(p);
  if (k === undefined) { const s = p.replace(/\\/g, '/').replace(/\/+$/, ''); k = caseless ? s.toLowerCase() : s; if (m.size > 20000) m.clear(); m.set(p, k); }
  return k;
};

/* opts.strict: only what was read in the configuration (no deduced, trace or declared elements); used to tell
   confirmed findings from uncertain ones. opts.known: without the worst case assumed for the components ASCESA does not
   know and without the traces of the cloud. opts.inner: a re-run inside assess or the plan, without the texts and the
   confidence of each finding. */
export function assess(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, opts: { strict?: boolean; inner?: boolean; known?: boolean } = {}): Result {
  const assumes = !opts.strict && !opts.known;
  const caseless = snap.host.os !== 'linux';
  const key = (p: string) => pathKey(p, caseless);
  const overlaps = (a: string, b: string) => { const x = key(a), y = key(b); return x === y || x.startsWith(y + '/') || y.startsWith(x + '/'); };
  const within = (inner: string, outer: string) => { const x = key(inner), y = key(outer); return x === y || x.startsWith(y + '/'); };
  const clients = new Map(snap.clients.map(c => [c.id, c]));
  const stores = [...(snap.stores ?? [])].sort((a, b) => cmp(a.id, b.id));
  /* Stores a path reaches: the ones at or under it. A path inside a larger store reaches only its own part: a server
     limited to one database or sub-folder does not write the rest of the folder around it, nor the instructions kept
     there. Only when no store sits at or under the path (a hand-written snapshot) the stores around it stand in. */
  const under = new Map<string, Store[]>();
  const storesUnder = (paths: string[]): Store[] => {
    if (!paths.length) return [];
    const id = paths.join('\n');
    let r = under.get(id);
    if (!r) {
      const holds = paths.map(p => stores.some(t => within(t.location, p)));
      r = stores.filter(s => paths.some((p, i) => within(s.location, p) || (!holds[i] && overlaps(p, s.location))));
      under.set(id, r);
    }
    return r;
  };
  // Synced cloud folders (and what is inside them): people the folder is shared with write there.
  const synced = (s: Store) => stores.some(c => c.kind === 'cloud-drive' && within(s.location, c.location));
  const entries = new Map(catalog.map(e => [e.id, e]));
  const notes: string[] = [];
  const useOf = (g: Grant) => accessUse(snap.clients, g);
  const grants = [...(snap.grants ?? [])].filter(g => { const u = useOf(g); return opts.strict ? u === 'seen' || u === 'left' : !opts.known || u !== 'trace'; }).sort((a, b) => cmp(a.id, b.id));
  // Cloud routines of the account, whose tools are known. A folder given to one of them is its own reach.
  const routines = (snap.agents ?? []).filter(a => a.defined_by === 'routine').sort((a, b) => cmp(a.id, b.id)), isRoutine = new Set(routines.map(a => a.id));
  const ofRoutine = (g: Grant) => !!g.grantee.agent && isRoutine.has(g.grantee.agent);
  const granteeId = (g: Grant) => (ofRoutine(g) ? g.grantee.agent! : `grant:${g.id}`);

  // 1. Items: what each client can use, matched to the catalog.
  const match = (kind: CatalogEntry['kind'], c: Client, name: string, pkg?: string, host?: string) => entryFor(catalog, kind, c.kind, name, pkg, host);
  const items: Item[] = [];
  const add = (c: Client, kind: CatalogEntry['kind'], name: string, entry: CatalogEntry | null, tools: string[] | null, paths: string[], source: Source = 'config', remote = false, flags?: string[]) => {
    // A server or connector denied as a whole gives no tool; of one denied in part, the other tools stay.
    const off = kind === 'mcp-server' || kind === 'account-connector' ? (c.permissions?.deny ?? []).map(d => (d === '*' ? { server: '*', tool: null } : mcpRule(d))).filter((r): r is { server: string; tool: string | null } => r !== null && matches(r.server.split('*').map(ruleKey).join('*'), ruleKey(name))) : [];
    if (off.some(r => r.tool === null)) { notes.push(L(`${platformName(c)}: gli strumenti di «${name}» sono tutti vietati in permissions.deny, quindi non contano nel rischio.`, `${platformName(c)}: the tools of “${name}” are all denied in permissions.deny, so they do not count in the risk.`)); return; }
    const denied = off.flatMap(r => (r.tool ? [r.tool] : []));
    const wk = kind === 'account-connector' ? 'connector' as const : kind === 'mcp-server' ? (remote ? 'remote' as const : 'local' as const) : undefined;
    const worst = entry ? undefined : wk;
    if ((opts.strict && source !== 'config') || (opts.known && source === 'trace')) return;
    const it: Item = { id: `${c.id}:${entry ? entry.id : lc(name)}`, client: c.id, kind, name, entry: entry?.id ?? null, tools, paths, caps: [], source, ...(worst ? { worst } : {}), ...(flags?.length ? { flags } : {}), ...(denied.length ? { denied } : {}) };
    items.push(it);
    if (entry && wk && assumes && entryState(entry, snap.collected_at) === 'draft') items.push({ ...it, id: `${it.id}~draft`, worst: wk, draft: true });
  };
  for (const c of [...snap.clients].sort((a, b) => cmp(a.id, b.id))) {
    const deny = c.permissions?.deny ?? [];
    let builtins = c.kind === 'claude-account' ? [] : c.builtin_tools;
    const deduced = !builtins;
    if (!builtins) {
      builtins = catalog.filter(e => e.kind === 'builtin-tool' && e.match.client_kinds?.includes(c.kind)).flatMap(e => e.match.names ?? []);
      if (builtins.length) notes.push(L(`${platformName(c)}: gli strumenti integrati non sono elencati nella configurazione; usato l’elenco del catalogo (può essere incompleto per le versioni più recenti).`, `${platformName(c)}: the built-in tools are not listed in the configuration; the list of the catalog was used (it can be incomplete for the most recent versions).`));
    }
    const groups = new Map<string, string[]>();
    for (const t of builtins.filter(t => !bare(deny, t))) {
      const e = match('builtin-tool', c, t);
      if (e) groups.set(e.id, [...(groups.get(e.id) ?? []), t]);
      else add(c, 'builtin-tool', t, null, [t], [], deduced ? 'catalog' : 'config');
    }
    for (const [id, tools] of [...groups].sort((a, b) => cmp(a[0], b[0]))) add(c, 'builtin-tool', entries.get(id)!.title, entries.get(id)!, tools, c.working_folders ?? [], deduced ? 'catalog' : 'config');
    for (const [f, on] of Object.entries(c.features ?? {}).sort((a, b) => cmp(a[0], b[0]))) if (on) add(c, 'client-feature', f, match('client-feature', c, f), null, []);
    for (const ac of c.account_connectors ?? []) add(c, 'account-connector', ac.name, match('account-connector', c, ac.name), null, [], ac.evidence === 'trace' ? 'trace' : ac.evidence === 'declared' ? 'declared' : 'config');
    for (const m of (snap.mcp_servers ?? []).filter(m => m.client === c.id))
      add(c, 'mcp-server', m.name, match('mcp-server', c, m.name, m.package, m.url_host), null, m.allowed_paths ?? [], 'config', !!m.url_host, m.flags);
    // Servers configured but not approved do not run: not assessed, but the report says what approving them would add.
    const CAP_IT: Record<Cap, string> = L({ U: 'contenuti scritti da altri', P: 'lettura di dati privati', E: 'invio all’esterno', W: 'scrittura in spazi condivisi', A: 'azioni irreversibili' }, { U: 'content written by other people', P: 'reading private data', E: 'sending data out', W: 'writing in shared spaces', A: 'irreversible actions' });
    for (const pm of c.pending_mcp ?? []) {
      const e = match('mcp-server', c, pm.name, pm.package, pm.url_host);
      notes.push(L(`${platformName(c)}: il server «${pm.name}» in ${pm.file} è configurato ma non approvato, quindi non è stato valutato come attivo; ${e ? `se lo approvi aggiunge ${e.capabilities.map(x => CAP_IT[x]).join(', ') || 'nessuna capacità rilevante'}` : 'non è nel catalogo: se lo approvi, verifica prima cosa fa'}.`, `${platformName(c)}: the server “${pm.name}” in ${pm.file} is configured but not approved, so it was not assessed as active; ${e ? `if you approve it, it adds ${e.capabilities.map(x => CAP_IT[x]).join(', ') || 'no capability that matters'}` : 'it is not in the catalog: before you approve it, find out what it does'}.`));
    }
  }
  // A cloud routine is a whole session of Claude Code in the cloud (documentation of the product, 2026-12-30): every tool,
  // and every one of its connectors, writes included, on the repositories it clones and the folders given to it. Its list of
  // allowed tools does not limit it: it can only name some more. Its computer runs Linux, so PowerShell is there when named.
  const account: Client = { id: 'claude-account', kind: 'claude-account' }, given = new Map(routines.map(a => [a.id, grants.filter(g => g.grantee.agent === a.id).flatMap(g => g.folders)]));
  for (const a of routines) {
    const c = routineClient(a), deny = a.denied_tools ?? [], groups = new Map<string, string[]>();
    const paths = uniq([...stores.filter(s => a.repositories?.includes(s.id)).map(s => s.location), ...given.get(a.id)!]);
    const its = catalog.filter(e => e.kind === 'builtin-tool' && e.match.client_kinds?.includes(c.kind)).flatMap(e => e.match.names ?? []).filter(t => t !== 'PowerShell');
    for (const t of uniq([...its, ...(a.allowed_tools ?? []).filter(x => !mcpRule(x)).map(x => ruleParts(x).tool)]).filter(t => !bare(deny, t))) {
      const e = match('builtin-tool', c, t) ?? match('builtin-tool', account, t);
      if (e) groups.set(e.id, [...(groups.get(e.id) ?? []), t]);
      else add(c, 'builtin-tool', t, null, [t], []);
    }
    for (const [id, tools] of [...groups].sort((x, y) => cmp(x[0], y[0]))) add(c, 'builtin-tool', entries.get(id)!.title, entries.get(id)!, tools, paths);
    for (const n of uniq(a.connectors ?? [])) add(c, 'account-connector', n, match('account-connector', c, n), null, []);
    const repo = deny.length ? onlyRepository(snap, a) : undefined;
    if (repo) notes.push(L(`La routine «${a.name}» non ha ${list(deny)}: li vieta permissions.deny nel file .claude/settings.json di ${spaceName(repo)}, letto nella copia su questo computer. Vale solo se lo stesso file è anche nel repository.`, `The routine “${a.name}” does not have ${list(deny)}: permissions.deny denies them in the file .claude/settings.json of ${spaceName(repo)}, read in the copy on this computer. It holds only if the same file is in the repository too.`));
  }

  // 2. Reach: which stores each item touches, and which items can write. Independent of capabilities.
  const entryOf = (it: Item) => (it.entry ? entries.get(it.entry)! : null);
  const toolNames = (it: Item) => it.tools ?? entryOf(it)?.tools?.flatMap(t => t.names) ?? [];
  const condApplies = (it: Item, tools?: string[]) => !tools || (it.tools === null && !entryOf(it)?.tools) || toolNames(it).some(n => tools.includes(n));
  // An unknown local server runs with the user's permissions: it is assumed to write where its paths reach.
  const canWrite = (it: Item) => (it.worst === 'local' && assumes) || (entryOf(it)?.conditions ?? []).some(k => k.when === 'writes-shared-store' && condApplies(it, k.tools));
  const reach = (it: Item) => storesUnder(it.paths);
  /* Write limits of Claude Code (2026-12-12): a deny rule Edit(~/path/**) or Write(~/path/**) stops the file tools
     there, never the shell; the shell stops only where an enabled sandbox, where it runs, denies writing. Only the
     home-relative form is read: another form is not resolved, and the place stays writable (never assumed safe). */
  const denyWrite = (c?: Client) => (c?.permissions?.deny ?? []).flatMap(r => { const m = r.match(/^(?:Edit|Write)\((~\/.*?)(?:\/\*\*|\/\*)?\)$/); return m ? [m[1]] : []; });
  const writeBlocked = (it: Item, s: Store) => {
    const c = clients.get(it.client);
    if (it.kind !== 'builtin-tool' || c?.kind !== 'claude-code') return false;
    const tools = it.tools ?? [];
    if (tools.some(t => ['Bash', 'PowerShell', 'Monitor'].includes(t))) return sandboxRuns(snap.host.os, c) && (c.sandbox?.filesystem?.deny_write ?? []).some(p => within(s.location, p));
    return tools.some(t => ['Edit', 'Write', 'NotebookEdit'].includes(t)) && denyWrite(c).some(p => within(s.location, p));
  };
  const writeReach = (it: Item) => reach(it).filter(s => !writeBlocked(it, s));
  // The accesses in use: a permission left over by a routine that is off lets nobody write.
  const inUse = grants.filter(g => useOf(g) !== 'left');
  const once = <T>(f: (s: Store) => T) => { const m = new Map<Store, T>(); return (s: Store): T => { if (!m.has(s)) m.set(s, f(s)); return m.get(s)!; }; };
  const touchers = once((s: Store) => uniq([...items.filter(it => reach(it).includes(s)).map(it => it.client), ...inUse.filter(g => storesUnder(g.folders).includes(s)).map(granteeId)]));
  const writersOf = once((s: Store) => uniq([...items.filter(it => canWrite(it) && writeReach(it).includes(s)).map(it => it.client), ...inUse.filter(g => storesUnder(g.folders).includes(s)).map(granteeId)]));

  // 3. Capabilities: entry or tool level, then the closed list of predicates.
  // offline: a routine whose cloud environment gives no network. Which one it has was not read. The one it starts with
  // reaches sites where anyone can open a space (storage of the clouds, code hosting): deduced, so not in the strict run.
  // A search goes through the service, whatever the network.
  const pred: Record<Predicate, (it: Item, offline?: boolean) => boolean> = {
    'sandbox-network-unrestricted': (it, offline = !!opts.strict) => (isRoutine.has(it.client) ? !offline : !networkRestricted(snap.host.os, clients.get(it.client))),
    'sandbox-network-restricted': (it, offline) => !pred['sandbox-network-unrestricted'](it, offline),
    'writes-shared-store': it => canWrite(it) && writeReach(it).some(s => touchers(s).some(p => p !== it.client)),
    'reads-shared-store': it => reach(it).some(s => writersOf(s).some(p => p !== it.client)),
    'no-allowed-paths': it => it.kind === 'mcp-server' && it.paths.length === 0,
    'read-only-flag': it => (it.flags ?? []).includes('read-only'),
  };
  /* Worst case for a component not in the catalog (decided 2026-12-11): a local server runs with the user's
     permissions (U, P, E, A, and W where it writes a shared space); a remote server reads and sends over the network
     (U, E); an account connector also reaches the account's data (U, P, E). Deduced: never in the runs that keep to what
     is known. */
  const worstOf = (it: Item): Cap[] => !it.worst || !assumes ? []
    : it.worst === 'remote' ? ['E', 'U'] : it.worst === 'connector' ? ['E', 'P', 'U']
    : capsSorted(new Set<Cap>(['U', 'P', 'E', 'A', ...(pred['writes-shared-store'](it) ? ['W' as Cap] : [])]));
  const capsOf = (it: Item, offline = !!opts.strict): Cap[] => {
    const e = entryOf(it);
    if (!e) return worstOf(it);
    if (it.draft) { const own = capsOf({ ...it, worst: undefined, draft: undefined }); return worstOf(it).filter(x => !own.includes(x)); }
    const caps = new Set<Cap>();
    const listed = e.tools ?? [];
    listed.filter(t => (!it.tools || t.names.some(n => it.tools!.includes(n))) && !t.names.every(n => it.denied?.includes(n)) && !(offline && isRoutine.has(it.client) && t.channels?.includes('web'))).forEach(t => t.capabilities.forEach(x => caps.add(x)));
    if (!listed.length || !it.tools || it.tools.some(n => !listed.some(t => t.names.includes(n)))) e.capabilities.forEach(x => caps.add(x));
    for (const k of e.conditions ?? []) {
      if (!condApplies(it, k.tools) || !pred[k.when](it, offline)) continue;
      k.add?.forEach(x => caps.add(x));
      k.remove?.forEach(x => caps.delete(x));
    }
    // A routine works on a computer of its own, empty: without a repository or a folder nothing of the person is there to
    // read. What it deletes in its copy of a repository is still in the repository: for good only in a folder of this computer.
    if (isRoutine.has(it.client) && it.kind === 'builtin-tool') { if (!it.paths.length) caps.delete('P'); if (!given.get(it.client)!.length) caps.delete('A'); }
    return capsSorted(caps);
  };
  items.forEach(it => { it.caps = capsOf(it); });
  for (const it of items) if (isRoutine.has(it.client) && it.kind === 'builtin-tool') { const sure = capsOf(it, true), net = it.caps.filter(c => !sure.includes(c)); if (net.length) it.network = net; }
  /* Egress channels (2026-12-14): the channels of the tools that give E, the entry's own for the E of the entry level
     and of the conditions. A component not in the catalog, the worst-case part of a draft, or a tool without
     channels: unknown. Drawn in the graph and named in risks and plan; findings, levels and ids do not depend on them. */
  const channelsOf = (it: Item): ExitChannel[] | undefined => {
    if (!it.caps.includes('E')) return undefined;
    const e = entryOf(it);
    if (!e || it.worst || it.draft) return ['unknown'];
    const ch = new Set<ExitChannel>();
    const listed = e.tools ?? [];
    listed.filter(t => t.capabilities.includes('E') && (!it.tools || t.names.some(n => it.tools!.includes(n))) && !t.names.every(n => it.denied?.includes(n))).forEach(t => (t.channels ?? ['unknown' as const]).forEach(x => ch.add(x)));
    const entryLevel = (!listed.length || !it.tools || it.tools.some(n => !listed.some(t => t.names.includes(n)))) && e.capabilities.includes('E');
    const byCondition = (e.conditions ?? []).some(k => !!k.add?.includes('E') && condApplies(it, k.tools) && pred[k.when](it));
    if (entryLevel || byCondition) (e.channels ?? ['unknown' as const]).forEach(x => ch.add(x));
    if (!ch.size) ch.add('unknown');
    return CHANNELS.filter(x => ch.has(x));
  };
  items.forEach(it => { const c = channelsOf(it); if (c) it.channels = c; });

  // 4. Agents: each client, plus the agents built inside it, which keep only the tools their definition lists.
  interface Node { id: string; client: Client; parent: string | null; name: string; origin: string | null; items: Item[]; instr: string[]; inherits?: boolean; runs_on?: string[]; dwrites?: string[]; mode?: { mode: string; evidence: Approval['evidence']; byDefault?: true }; rules?: Client['permissions'] }
  const storesAt = (paths: string[]) => storesUnder(paths).map(s => s.id);
  /* The deepest store holding an instruction file: whoever writes that whole store can rewrite the file (a server on
     the home folder reaches ~/.claude/CLAUDE.md). Its writers are exactly those whose path holds the file. */
  const holder = (file?: string) => file ? stores.filter(s => key(file).startsWith(key(s.location) + '/')).sort((a, b) => key(b.location).length - key(a.location).length)[0]?.id : undefined;
  const instrStores = (ids: string[] = [], skillIds: string[] = []) => [
    ...(snap.instructions ?? []).filter(i => ids.includes(i.id)).flatMap(i => [...(i.store ? [i.store] : []), ...(holder(i.path) ? [holder(i.path)!] : []), ...storesAt(i.mentions ?? [])]),
    ...(snap.skills ?? []).filter(k => skillIds.includes(k.id)).flatMap(k => [...(k.store ? [k.store] : []), ...(holder(k.path) ? [holder(k.path)!] : [])])];
  const nodes: Node[] = [...snap.clients].sort((a, b) => cmp(a.id, b.id)).map(c => ({
    id: c.id, client: c, parent: null, name: platformName(c), origin: null,
    // Hook scripts run by themselves on every event: whoever can change them changes what the client does.
    items: items.filter(it => it.client === c.id), instr: uniq([...instrStores(c.instructions, c.skills), ...storesAt((c.hooks ?? []).flatMap(h => (h.script ? [h.script] : [])))]) }));
  // Possible agents (one signal) are listed for confirmation, not assessed.
  const possible_agents = (snap.agents ?? []).filter(a => a.confidence === 'possible').map(a => ({ id: a.id, name: a.name, path: a.path ?? '', evidence: a.evidence ?? [] }));
  for (const a of [...(snap.agents ?? [])].filter(a => a.confidence !== 'possible').sort((x, y) => cmp(x.id, y.id))) {
    const c = clients.get(a.client)!;
    // A routine starts in the mode where a model reviews the actions: no person is there.
    if (isRoutine.has(a.id)) {
      nodes.push({ id: a.id, client: c, parent: c.id, name: a.name, origin: a.origin, items: items.filter(it => it.client === a.id), mode: { mode: 'filtered', evidence: [], byDefault: true }, rules: routineClient(a).permissions, runs_on: a.runs_on ?? ['cloud-routine'], dwrites: a.declared?.writes, instr: uniq(instrStores(a.instructions, a.skills)) });
      continue;
    }
    // An agent that does not run inside its client on this machine (cloud routine, web chat) gets none of its tools.
    const local = !a.runs_on || a.runs_on.includes('local');
    // No list, or a star, is every tool; a tool with a limit in brackets is that tool. What disallowedTools names is taken
    // away, limit or not. Of a server the list can name single tools.
    const all = !a.tools || a.tools.includes('*'), without = a.denied_tools ?? [];
    const own = items.filter(it => local && it.client === c.id).flatMap((it): Item[] => {
      const id = `${a.id}:${it.id.split(':')[1]}`;
      if (it.kind === 'builtin-tool') {
        const keep = (it.tools ?? []).filter(t => (all || a.tools!.some(x => ruleParts(x).tool === t)) && !without.some(x => ruleParts(x).tool === t));
        return keep.length ? [{ ...it, id, tools: keep }] : [];
      }
      const only = all ? [null] : isServer(it) ? a.tools!.flatMap(x => { const r = ruleOn(x, it.name); return r ? [r.tool] : []; }) : [];
      const off = isServer(it) ? without.map(mcpRule).flatMap(r => (r && ruleKey(r.server) === ruleKey(it.name) ? [r.tool] : [])) : [];
      if (!only.length || off.includes(null)) return [];
      return [{ ...it, id, ...(only.includes(null) ? {} : { tools: only as string[] }), ...(off.length ? { denied: [...(it.denied ?? []), ...off as string[]] } : {}) }];
    });
    own.forEach(it => { it.caps = capsOf(it); });
    // Declared in the questionnaire: kept apart from what was found, as an item of its own.
    const SRC_IT: Record<string, string> = L({ web: 'pagine web', email: 'email', files: 'file condivisi', other: 'altre fonti' }, { web: 'web pages', email: 'email', files: 'shared files', other: 'other sources' });
    if (a.declared?.untrusted_input && !opts.strict) own.push({ id: `${a.id}:declared`, client: c.id, kind: 'client-feature', entry: 'declared', tools: null, paths: [], caps: ['U'], source: 'declared',
      name: L(`dichiarato: legge ${(a.declared.sources ?? []).map(x => SRC_IT[x] ?? x).join(', ') || 'contenuti esterni'}${a.declared.partial ? ' (forse altro)' : ''}`, `declared: reads ${(a.declared.sources ?? []).map(x => SRC_IT[x] ?? x).join(', ') || 'outside content'}${a.declared.partial ? ' (perhaps more)' : ''}`) });
    // Its own approval mode counts only when the platform asks: the open modes of the platform win over it.
    const mode = a.permission_mode && !['bypass', 'auto', 'filtered', 'accept-edits'].includes(c.permissions?.mode ?? '') && a.permission_mode !== c.permissions?.mode
      ? { mode: a.permission_mode, evidence: [{ file: a.path ?? a.id, key: 'permissionMode', value: a.permission_mode }] } : undefined;
    nodes.push({ id: a.id, client: c, parent: c.id, name: a.nickname ? `${a.name} (${a.nickname})` : a.name, origin: a.origin, items: own, inherits: local && all && !without.length && !mode, ...(mode ? { mode } : {}), runs_on: a.runs_on ?? ['local'], dwrites: a.declared?.writes,
      instr: uniq([...(a.store ? [a.store] : []), ...(holder(a.path) ? [holder(a.path)!] : []), ...instrStores(a.instructions, a.skills)]) });
  }
  const capsOfNode = (n: Node) => capsSorted(new Set(n.items.flatMap(it => it.caps)));
  const readsOf = (n: Node) => uniq(n.items.filter(it => it.caps.includes('P') || it.caps.includes('U')).flatMap(it => reach(it).map(s => s.id)));
  const writesOf = (n: Node) => uniq([...n.items.filter(canWrite).flatMap(it => writeReach(it).map(s => s.id)), ...(n.dwrites ?? [])]);

  // 5. Graph and taint (breadth-first, so each tainted node keeps its shortest origin).
  const edges: Edge[] = [];
  for (const n of nodes) {
    n.instr.forEach(s => edges.push({ from: s, to: n.id, type: 'instructs' }));
    if (n.parent) edges.push({ from: n.parent, to: n.id, type: 'delegates' });
    // A sub-agent with all its client's tools acts in the client's context: its reads, writes and egress are the client's.
    if (n.inherits) continue;
    readsOf(n).forEach(s => edges.push({ from: s, to: n.id, type: 'reads' }));
    writesOf(n).forEach(s => edges.push({ from: n.id, to: s, type: 'writes' }));
    if (capsOfNode(n).includes('E')) edges.push({ from: n.id, to: INTERNET, type: 'egress' });
  }
  for (const g of grants) storesAt(g.folders).forEach(s => edges.push({ from: granteeId(g), to: s, type: 'writes' }));
  // Folders synced with the same remote repository are one store in two places: what is written in one reaches
  // the other. Assumed both ways, since the machine cannot tell whether sync runs.
  for (const a of stores) for (const b of stores) {
    if (a.id !== b.id && (a.remotes ?? []).some(r => (b.remotes ?? []).map(lc).includes(lc(r)))) edges.push({ from: a.id, to: b.id, type: 'syncs' });
  }
  const key3 = (e: Edge) => [e.from, e.to, e.type].join('|');
  const sorted = [...new Map(edges.map(e => [key3(e), e]))].sort((a, b) => cmp(a[0], b[0])).map(x => x[1]);

  // Sources: agents with untrusted input, grantees (remote sessions and routines: their input is unknown,
  // so treated as untrusted), mailboxes and web stores.
  // Synced cloud folders count only outside the strict run: who they are shared with is not in any file.
  // A routine whose tools are known is a source only when one of them reads content written by others.
  const sources = [...nodes.filter(n => !n.inherits && capsOfNode(n).includes('U')).map(n => n.id), ...inUse.filter(g => !ofRoutine(g)).map(granteeId),
    ...stores.filter(s => s.kind === 'mailbox' || s.kind === 'web' || (!opts.strict && synced(s))).map(s => s.id)];
  const leaving = new Map<string, string[]>();
  for (const e of sorted) if (e.type !== 'egress') { const to = leaving.get(e.from); if (to) to.push(e.to); else leaving.set(e.from, [e.to]); }
  const spread = (from: string[]) => {
    const o = new Map<string, string | null>(), queue = [...from];
    from.forEach(n => o.set(n, null));
    for (let i = 0; i < queue.length; i++) for (const to of leaving.get(queue[i]) ?? []) if (!o.has(to)) { o.set(to, queue[i]); queue.push(to); }
    return o;
  };
  const trace = (o: Map<string, string | null>, n: string) => { const p = [n]; while (o.get(p[0]) != null) p.unshift(o.get(p[0])!); return p; };
  const origin = spread(sources);
  const pathTo = (n: string) => trace(origin, n);
  // Indirect contamination is computed without the agent as a source, so a direct input does not hide
  // a path through a shared store: removing the direct input would leave that path in place.
  const indirect = (id: string) => { const o = spread(sources.filter(x => x !== id)); return o.has(id) && o.get(id) !== null ? trace(o, id) : []; };

  /* Approval of each action, asked twice: before data can leave and before something that cannot be undone. Every state
     needs its proof: the file, key and value that set the mode or the rule, or the known default of the installed
     version. The allow rules come first (they skip the question in every mode), then the mode. An agent with its own tool
     list takes only the part that concerns its tools (1.5): a broad shell allow does not apply to an agent without a
     shell, "accept edits" not to one that cannot edit. */
  const SHELL = ['Bash', 'PowerShell', 'Monitor', 'shell', 'runInTerminal'], EDIT = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'apply_patch', 'editFiles'];
  const MODE_KEY = /(?:defaultMode|permissionMode)$|^chat\.(?:tools\.(?:global\.)?autoApprove|defaultConfiguration\.approvals)$|^(?:approval_policy|sandbox_mode)$/;
  const approvalOf = (n: Node): Approval => {
    const c = n.client, p = n.rules ?? c.permissions, ev = [...(n.mode?.evidence ?? []), ...(p?.evidence ?? [])], mode = n.mode?.mode ?? p?.mode ?? 'unknown';
    const tools = n.parent && !n.inherits ? n.items.flatMap(it => it.tools ?? []) : null;
    const has = (names: string[]) => !tools || tools.some(t => names.includes(t));
    const concerns = (a: string) => { const t = ruleParts(a).tool; return !tools || !!mcpRule(a) || tools.includes(t) || (t === 'Bash' && tools.includes('Monitor')); };
    const reviewed = mode === 'filtered' && ['claude-code', 'claude-account'].includes(c.kind);
    const allow = (p?.allow ?? []).filter(a => concerns(a) && !(reviewed && setAside(a)) && ![...(p?.deny ?? []), ...(p?.ask ?? [])].some(d => covers(d, a)));
    const edits = has(EDIT) && (['bypass', 'auto', 'filtered', 'accept-edits'].includes(mode) || freeEdits(allow));
    const rules = allow.map(rule => ({ rule, e: allowEffect(rule, n.items, entries, edits) }));
    // A skill the model can start by itself opens the same way, as long as it is in use: some actions, never all. Where a
    // model reviews the actions it reviews the commands of a skill too.
    const bySkill = tools ? [] : grantedBy(snap, c, n.items, entries, edits).filter(x => !x.skill.only_user_starts)
      .flatMap(x => x.rules.filter(r => mode !== 'filtered' || !shellRule(r.rule)).map(r => ({ ...r, from: { file: x.skill.path ?? x.skill.id, key: 'allowed-tools', value: r.rule } })));
    const modeEv = n.mode ? n.mode.evidence : ev.filter(e => MODE_KEY.test(e.key)), byDefault = n.mode ? !!n.mode.byDefault : !modeEv.length && p?.mode_source === 'default';
    // In a sandbox that only reads and has no network nothing is changed or sent without leaving it, and leaving it asks.
    const readOnly = c.kind === 'codex-cli' && networkRestricted(snap.host.os, c) && !outside(c, 'act') && c.sandbox?.filesystem?.allow_write?.length === 0;
    const side = (key: 'out' | 'act', cap: Cap): { state: ApprovalState; evidence: Approval['evidence'] } => {
      const evOf = (xs: typeof rules) => ev.filter(e => xs.some(x => x.rule === e.value));
      const broad = rules.filter(x => x.e[key] === 2), some = rules.filter(x => x.e[key] === 1), skills = bySkill.filter(x => x.e[key]).map(x => x.from);
      // A rule without the file it comes from cancels the approval, but does not prove that it is missing.
      if (broad.length) return evOf(broad).length ? { state: 'no', evidence: evOf(broad) } : { state: 'unverified', evidence: [] };
      if (readOnly) return { state: 'yes', evidence: modeEv };
      // A rule in ask on every tool of this kind asks a person in the other modes too (bypass: not stated).
      const its = n.items.filter(it => it.caps.includes(cap)), ask = p?.ask ?? [];
      const asked = (it: Item) => {
        if (isServer(it)) return ask.some(r => { const m = mcpRule(r); return !!m && m.tool === null && ruleKey(m.server) === ruleKey(it.name); });
        // The tools that have the capability; when it belongs to the entry as a whole, all of them.
        const all = it.tools ?? [], those = all.filter(t => (entryOf(it)?.tools ?? []).some(x => x.names.includes(t) && x.capabilities.includes(cap)));
        return all.length > 0 && (those.length ? those : all).every(t => bare(ask, t));
      };
      const always = mode !== 'bypass' && its.length > 0 && its.every(asked);
      const base: ApprovalState = always ? 'yes' : !modeEv.length && !byDefault ? 'unverified' : mode === 'bypass' || mode === 'auto' ? 'no'
        : mode === 'accept-edits' ? (key === 'act' && (has(EDIT) || has(SHELL)) ? 'partial' : 'yes')
        : mode === 'filtered' ? (key === 'act' && has(EDIT) ? 'partial' : 'filtered') : ['ask', 'plan', 'listed'].includes(mode) ? 'yes' : 'unverified';
      if (some.length + skills.length && STATES.indexOf('partial') < STATES.indexOf(base)) return { state: base === 'unverified' ? 'unverified' : 'partial', evidence: base === 'unverified' ? [] : [...modeEv, ...evOf(some), ...skills] };
      return { state: base, evidence: base === 'unverified' ? [] : always ? ev.filter(e => e.key === 'permissions.ask') : modeEv };
    };
    const out = side('out', 'E'), act = side('act', 'A'), status = STATES.find(x => x === out.state || x === act.state)!;
    const evidence = [out, act].filter(x => x.state === status).flatMap(x => x.evidence);
    return { status, out: out.state, act: act.state, evidence: [...new Map(evidence.map(e => [`${e.file}|${e.key}|${e.value}`, e])).values()], ...(byDefault ? { source: 'default' as const } : {}) };
  };
  // The commands of an entry that a network sandbox limits: with it running, what they can do stays in the work folder.
  const boxed = (it: Item) => (entryOf(it)?.conditions ?? []).some(k => k.when === 'sandbox-network-unrestricted' && !!k.add?.includes('E'));
  const closedIn = (c: Client) => networkRestricted(snap.host.os, c) && !outside(c, 'act');
  const confined = (n: Node) => { const its = n.items.filter(it => it.caps.includes('A')); return its.length > 0 && closedIn(n.client) && its.every(boxed); };
  const agents: AgentResult[] = nodes.map(n => {
    const caps = capsOfNode(n), approval = approvalOf(n);
    return {
      id: n.id, client: n.client.id, parent: n.parent, name: n.name, origin: n.origin, caps,
      ingress: caps.includes('U') && !n.inherits ? 'direct' : origin.has(n.id) ? 'indirect' : 'none',
      taint_path: origin.has(n.id) ? pathTo(n.id) : [], indirect_path: indirect(n.id),
      reads: readsOf(n), writes: writesOf(n), instruction_stores: n.instr, per_action_approval: approval.status === 'yes', approval, ...(confined(n) ? { confined: true as const } : {}),
      inherits: !!n.inherits, runs_on: n.runs_on ?? ['local'],
      items: n.items.map(it => ({ id: it.id, name: it.name, entry: it.entry, caps: it.caps, source: it.source, ...((it.worst || it.source === 'trace') && it.caps.length ? { worst_case: true as const } : {}), ...(it.channels ? { channels: it.channels } : {}), ...(it.network ? { network: it.network } : {}) })),
    };
  });

  const servers = [...(snap.mcp_servers ?? [])].sort((a, b) => cmp(a.id, b.id));
  const projectCands = stores.filter(s => s.kind === 'git-repo' || snap.clients.some(c => (c.working_folders ?? []).some(w => key(w) === key(s.location))));
  const projects = projectCands.filter(p => !projectCands.some(q => q.id !== p.id && key(q.location).startsWith(key(p.location) + '/')));
  const advisories = rules.advisories?.advisories ?? [];
  // Credentials of cloud and developer tools (R21-R23). A platform can use them when it runs commands (whatever the
  // folder: the command line reads the home folder) or when one of its tools reaches their path.
  const RUNS = ['Bash', 'PowerShell', 'shell', 'runInTerminal'];
  const nodeOf = (id: string) => nodes.find(n => n.id === id);
  const runsCommands = (id: string) => !!nodeOf(id)?.items.some(it => it.kind === 'builtin-tool' && (it.tools ?? []).some(t => RUNS.includes(t)));
  const credStores = [...(snap.credential_stores ?? [])].sort((a, b) => cmp(a.id, b.id));
  // Session transcripts (R28, R29): platforms that keep them, and how another platform reaches their folder: its commands
  // (unless a running sandbox denies reading the folder) or a tool whose paths cover it. Returns the ids that reach it.
  const keeping = snap.clients.filter(c => c.session_data && (c.session_data.transcripts > 0 || c.session_data.history)).sort((a, b) => cmp(a.id, b.id));
  const transcriptsVia = (id: string, o: Client) => {
    const folder = o.session_data!.folder, c = nodeOf(id)?.client;
    const denied = !!c && sandboxRuns(snap.host.os, c) && (c.sandbox?.filesystem?.deny_read ?? []).some(d => within(folder, d));
    return [...(runsCommands(id) && !denied ? [id] : []), ...(nodeOf(id)?.items ?? []).filter(it => it.kind !== 'builtin-tool' && it.paths.some(p => within(folder, p))).map(it => it.id)];
  };
  const credsOf = (id: string) => credStores.filter(cs => runsCommands(id) || !!nodeOf(id)?.items.some(it => it.paths.some(p => within(cs.path, p))));
  // Which identity of which tool a platform acts with: chosen by a variable of its settings (when it runs commands) or of
  // one of its servers, otherwise the default of a reachable store. Names only.
  const SEL_KIND: [RegExp, string][] = [[/^AWS_/, 'aws'], [/^(K8S|KUBE)/, 'kubernetes'], [/^AZURE_/, 'azure'], [/^(CLOUDSDK|GOOGLE)_/, 'gcloud']];
  const kindOfSel = (n: string) => SEL_KIND.find(([re]) => re.test(n))?.[1];
  const named = (kind: string, value: string) => credStores.find(cs => cs.kind === kind)?.identities.find(i => i === value || i.startsWith(value + ' (')) ?? value;
  const identitiesOf = (id: string) => {
    const n = nodeOf(id), out: { kind: string; name: string; via: string }[] = [];
    if (!n) return out;
    const fromSel = (sel: { name: string; value: string }[] = [], via: string) => sel.forEach(s => {
      if (s.name === 'KUBECONFIG') { const cs = credStores.find(c => c.kind === 'kubernetes' && key(c.path) === key(s.value)); if (cs?.default_identity) out.push({ kind: 'kubernetes', name: named('kubernetes', cs.default_identity), via }); return; }
      const k = kindOfSel(s.name); if (k && !/CONFIG_DIR|DOCKER/.test(s.name)) out.push({ kind: k, name: named(k, s.value), via });
    });
    if (runsCommands(id)) fromSel(n.client.credential_selectors, 'settings');
    for (const it of n.items.filter(i => i.kind === 'mcp-server')) fromSel((snap.mcp_servers ?? []).find(m => m.client === n.client.id && m.name === it.name)?.credential_selectors, `server ${it.name}`);
    if (runsCommands(id)) for (const cs of credsOf(id)) if (cs.default_identity && !out.some(o => o.kind === cs.kind && o.via === 'settings')) out.push({ kind: cs.kind, name: named(cs.kind, cs.default_identity), via: 'default' });
    return out;
  };
  // Texts that tell an agent to follow the instructions inside its documents (R20): instructions and skills act on
  // their platform, an agent definition on that agent.
  const embedded = () => [
    ...[...(snap.instructions ?? []), ...(snap.skills ?? [])].map(x => ({ id: x.id, path: x.path ?? x.id, agent: x.client, signals: x.signals ?? [] })),
    ...(snap.agents ?? []).filter(a => a.confidence !== 'possible').map(a => ({ id: a.id, path: a.path ?? a.id, agent: a.id, signals: a.signals ?? [] })),
  ].filter(x => x.signals.includes('follow-embedded')).sort((a, b) => cmp(a.id, b.id));
  // Elements that need an owner: platforms, agents, spaces.
  const owned = [...snap.clients.map(c => ({ id: c.id, owner: c.owner })), ...(snap.agents ?? []).filter(a => a.confidence !== 'possible').map(a => ({ id: a.id, owner: a.owner })),
    ...stores.map(st => ({ id: st.id, owner: st.declared?.owner }))].sort((a, b) => cmp(a.id, b.id));
  const ownersDeclared = owned.some(o => o.owner);
  // 6. Checks: the closed list named by the rules.
  interface Hit { agent: string | null; path: string[]; evidence: string[]; detail: string; severity?: Severity; values?: string[] }
  const withCap = (a: AgentResult, c: Cap) => a.items.filter(it => it.caps.includes(c)).map(it => it.name);
  const legs = (a: AgentResult) => `untrusted input: ${withCap(a, 'U').join(', ') || 'via ' + a.taint_path.join(' > ')}; private data: ${withCap(a, 'P').join(', ')}; egress: ${withCap(a, 'E').join(', ')}`;
  const ev = (a: AgentResult, caps: Cap[]) => uniq(a.items.filter(it => it.caps.some(c => caps.includes(c))).map(it => it.id));
  const checks: Record<Check, () => Hit[]> = {
    'direct-trifecta': () => agents.filter(a => !a.inherits && ['U', 'P', 'E'].every(c => a.caps.includes(c as Cap)))
      .map(a => ({ agent: a.id, path: [a.id, INTERNET], evidence: ev(a, ['U', 'P', 'E']), detail: legs(a) })),
    'indirect-trifecta': () => agents.filter(a => !a.inherits && a.indirect_path.length && a.caps.includes('P') && a.caps.includes('E'))
      .map(a => ({ agent: a.id, path: [...a.indirect_path, INTERNET], evidence: uniq([...a.indirect_path.slice(0, -1), ...ev(a, ['P', 'E'])]),
        detail: `untrusted content arrives via ${a.indirect_path.join(' > ')}; private data: ${withCap(a, 'P').join(', ')}; egress: ${withCap(a, 'E').join(', ')}` })),
    'integrity': () => agents.filter(a => !a.inherits && a.ingress !== 'none' && a.caps.includes('A'))
      .map(a => ({ agent: a.id, path: a.taint_path, evidence: ev(a, ['A']), detail: `irreversible actions: ${withCap(a, 'A').join(', ')}` })),
    // R4 (least privilege): a capability the user declared not needed. The configuration alone cannot tell what is
    // used, so the rule rests on the answers: without them it is not evaluated, never passed.
    'latent-capability': () => snap.clients.filter(c => c.declared_needs).sort((a, b) => cmp(a.id, b.id)).flatMap(c =>
      items.filter(it => it.client === c.id && it.entry && !it.draft && c.declared_needs![it.entry] === 'no')
        .map(it => ({ agent: c.id, path: [c.id, it.id], evidence: [it.id], detail: `${it.name} not needed (declared), still configured` }))),
    'unclassified': () => items.filter(it => !it.entry)
      .map(it => ({ agent: it.client, path: [it.client, it.id], evidence: [it.id], detail: `${it.kind} "${it.name}" is not in the catalog` })),
    'contaminable-instructions': () => agents.flatMap(a => a.instruction_stores.flatMap(s => {
      // The parent rewriting the file of a sub-agent that runs only inside it is the agent changing itself;
      // it counts when the instructions are also run elsewhere (a cloud routine, a web-chat skill).
      // A sub-agent of the same platform that runs only inside it is the platform too (same session, same files).
      const own = (w: string) => { const x = agents.find(y => y.id === w); return !!x && x.parent === a.id && x.runs_on.every(r => r === 'local') && a.runs_on.every(r => r === 'local'); };
      const self = (w: string) => w === a.id || own(w) || (w === a.parent && a.inherits && a.runs_on.every(r => r === 'local'));
      // What only the agent itself let in, and comes back to it through somebody else, is still the agent changing itself.
      const others = spread(sources.filter(x => !self(x)));
      // Writers of the store itself, or of a folder synced with it (same remote repository).
      const peers = sorted.filter(e => e.type === 'syncs' && e.to === s).map(e => e.from);
      const via = new Map(sorted.filter(e => e.type === 'writes' && [s, ...peers].includes(e.to) && !self(e.from) && others.has(e.from)).map(e => [e.from, e.to]));
      // A writer found in the configuration is shown before one known only from the answers.
      const bad = uniq([...via.keys()]).sort((x, y) => Number(declaredSrc.has(x)) - Number(declaredSrc.has(y)));
      if (!bad.length) return [];
      const hop = via.get(bad[0])!;
      return [{ agent: a.id, path: [...trace(others, bad[0]), ...(hop !== s ? [hop] : []), s, a.id], evidence: [s, ...bad],
        detail: `instruction store ${s} writable by ${bad.join(', ')}${[...via.values()].some(t => t !== s) ? ' (some through a folder synced with the same repository)' : ''}` }];
    })),
    'reachable-secret': () => (snap.secrets ?? []).filter(s => origin.has(s.client)).sort((a, b) => cmp(a.id, b.id))
      .map(s => ({ agent: s.client, path: [...pathTo(s.client), s.id], evidence: [s.id], detail: `${s.name} (${s.kind})` })),
    'shared-identity': () => (snap.identities ?? []).filter(i => i.kind !== 'local-user').sort((a, b) => cmp(a.id, b.id)).flatMap(i => {
      const users = snap.clients.filter(c => c.identity === i.id).map(c => c.id).sort(cmp);
      return users.length > 1 ? [{ agent: null, path: [i.id, ...users], evidence: [i.id, ...users], detail: `${users.length} clients act as ${i.label ?? i.id}` }] : [];
    }),
    // One finding per client, kind of grantee and folder: seven sessions on the same folder are one exposure.
    'folder-grant': () => {
      const groups = new Map<string, typeof grants>();
      // Writers declared in the questionnaire are not access granted by a client.
      for (const g of grants.filter(x => x.grantee.kind !== 'other')) for (const f of g.folders) {
        const k = [g.client, g.grantee.kind, f].join('|');
        groups.set(k, [...(groups.get(k) ?? []), g]);
      }
      return [...groups].sort((a, b) => cmp(a[0], b[0])).map(([k, gs]) => {
        const [client, kind, folder] = k.split('|');
        const store = storesAt([folder])[0];
        // A grant on a folder that no longer exists exposes nothing today: low, and the finding says why it still counts.
        // So does the permission of a routine that the account says is off, or no longer there.
        const gone = stores.find(s => s.id === store)?.missing === true, left = gs.every(g => useOf(g) === 'left');
        return { agent: client, path: [...gs.map(granteeId), store ?? folder], evidence: gs.map(granteeId),
          detail: `${gs.length} ${kind}${gs.length > 1 ? 's' : ''} can work on ${folder}: ${gs.map(g => g.grantee.ref).join(', ')}${gone ? '; the folder does not exist any more' : ''}${left ? '; the account says it is turned off or no longer there' : ''}`,
          ...(gone || left ? { severity: 'low' as Severity } : {}) };
      });
    },
    'disabled-sandbox': () => snap.clients.filter(c => c.sandbox?.present && c.sandbox.enabled === false).sort((a, b) => cmp(a.id, b.id))
      .map(c => ({ agent: c.id, path: [c.id], evidence: [c.id], detail: `sandbox configured${c.sandbox?.filesystem ? ` with ${Object.values(c.sandbox.filesystem).flat().length} filesystem rules` : ''} but disabled${snap.host.os === 'windows' && c.kind === 'claude-code' ? '; on native Windows the sandbox does not run at all' : ''}` })),
    // 2.4: a package run without a fixed version changes under the user at every start.
    'unpinned-package': () => servers.filter(m => m.pinned === false)
      .map(m => ({ agent: m.client, path: [m.client, m.id], evidence: [m.id], detail: `package ${m.package} run without a fixed version` })),
    // 2.4: a credential written in a configuration file, whoever can reach it.
    'plaintext-credential': () => (snap.secrets ?? []).filter(x => ['env', 'header', 'settings-env', 'arg', 'permission-rule'].includes(x.kind)).sort((a, b) => cmp(a.id, b.id))
      // Inside a git repository the file can be committed and pushed with the credential: high.
      .map(x => { const repo = !!x.file && stores.some(s => s.kind === 'git-repo' && key(x.file!).startsWith(key(s.location) + '/'));
        return { agent: x.client, path: [x.client, x.id], evidence: [x.id, x.file ?? ''], detail: `${x.name} (${x.kind}) in ${x.file ?? 'a configuration file'}${repo ? ', inside a git repository' : ''}`, ...(repo ? { severity: 'high' as Severity } : {}) }; }),
    // 2.4: a platform set to act without approval, proved by file and key.
    // The commands a model runs inside a running sandbox do not count: what leaves the sandbox asks a person.
    // In a cloud routine nobody is there to ask, by its nature: it weighs on the severity of its other findings.
    'no-approval': () => agents.filter(a => (!a.parent || (nodeOf(a.id)?.mode && !isRoutine.has(a.id))) && a.approval.status === 'no' && !(nodeOf(a.id)?.client.permissions?.mode === 'auto' && closedIn(nodeOf(a.id)!.client)))
      .map(a => ({ agent: a.id, path: [a.id], evidence: [a.id], detail: a.approval.evidence.map(e => `${e.key} = ${e.value}`).join('; ') })),
    // 2.4: MCP tools approved without asking.
    'auto-approved-mcp': () => snap.clients.filter(c => c.auto_approved_mcp?.length).sort((a, b) => cmp(a.id, b.id))
      .map(c => ({ agent: c.id, path: [c.id], evidence: [c.id], detail: c.auto_approved_mcp!.map(e => `${e.key} = ${e.value}`).join('; ') })),
    // 3.6: an element nobody answers for. Evaluated only once owners are declared: before that it would flag everything.
    'no-owner': () => (ownersDeclared ? owned.filter(o => !o.owner).map(o => ({ agent: null, path: [o.id], evidence: [o.id], detail: `${o.id} has no declared owner` })) : []),
    // 2.3: the version found is inside the affected range of a known vulnerability.
    'known-vulnerability': () => servers.filter(m => m.package && m.version).flatMap(m => advisories.filter(a => lc(a.package) === lc(m.package!) && a.ranges.some(r => affects(m.version!, r)))
      .map(a => ({ agent: m.client, path: [m.client, m.id, a.id], evidence: [m.id, a.id], detail: `${m.package} ${m.version}: ${a.id}${a.aliases?.length ? ` (${a.aliases.join(', ')})` : ''} ${a.summary}`,
        ...(['critical', 'high', 'medium', 'low'].includes(a.severity) ? { severity: a.severity as Severity } : {}) }))),
    // R25: the package of a server is a known malicious package (every version, or the configured one).
    'known-malicious': () => servers.flatMap(m => maliciousOf(rules.malicious, m).map(e => ({ agent: m.client, path: [m.client, m.id], evidence: [m.id, e.id],
      detail: `${m.package}${m.version ? ` ${m.version}` : ''}: ${e.id} (${e.ecosystem}, ${e.versions === '*' ? 'every version' : 'this version'})` }))),
    // R26: an instruction file, a skill or an agent definition holds text a person does not see.
    'hidden-text': () => [...[...(snap.instructions ?? []), ...(snap.skills ?? [])].map(x => ({ id: x.id, path: x.path ?? x.id, agent: x.client, signals: x.signals ?? [] })),
      ...(snap.agents ?? []).filter(a => a.confidence !== 'possible').map(a => ({ id: a.id, path: a.path ?? a.id, agent: a.id, signals: a.signals ?? [] }))]
      .filter(x => x.signals.includes('hidden-text') && agents.some(a => a.id === x.agent)).sort((a, b) => cmp(a.id, b.id))
      .map(x => ({ agent: x.agent, path: [x.agent, x.id], evidence: [x.id], detail: `${x.path} holds text a person does not see (invisible characters or a long comment)` })),
    // R27: a command the platform runs by itself (hook, status line, credential helper) downloads and runs code, or
    // reaches the network: it runs at every event, without approval.
    'networked-hook': () => snap.clients.filter(c => agents.some(a => a.id === c.id)).sort((a, b) => cmp(a.id, b.id)).flatMap(c => {
      const hs = (c.hooks ?? []).filter(h => (h.signals ?? []).length);
      if (!hs.length) return [];
      const dl = hs.some(h => h.signals!.includes('download-run'));
      return [{ agent: c.id, path: [c.id, INTERNET], evidence: [c.id], ...(dl ? {} : { severity: 'medium' as Severity }),
        detail: hs.map(h => `${h.event}${h.matcher ? ` (${h.matcher})` : ''}: ${h.command}${h.script ? ` ${h.script}` : ''} – ${h.signals!.includes('download-run') ? 'runs code it downloads' : 'reaches the network'} (${h.origin})`).join('; ') }]; }),
    // R17: an instruction file or a skill tells the platform to run code it downloads, and the platform can run commands.
    'download-and-run': () => [...(snap.instructions ?? []), ...(snap.skills ?? [])].filter(x => (x.signals ?? []).includes('download-run'))
      .sort((a, b) => cmp(a.id, b.id)).flatMap(x => { const a = agents.find(y => y.id === x.client && !y.parent);
        return a && a.caps.includes('A') ? [{ agent: a.id, path: [a.id, x.id, INTERNET], evidence: [x.id], detail: `${x.path ?? x.id} tells the agent to run code it downloads` }] : []; }),
    // R21: credentials of cloud and developer tools the platform can use. High when untrusted content reaches it.
    // R28: another exposed platform can read the session transcripts of Claude Code (it runs commands, or a tool reaches them).
    'reachable-transcripts': () => keeping.flatMap(o => agents.filter(a => !a.parent && a.client !== o.id && a.caps.includes('E') && origin.has(a.id)).sort((x, y) => cmp(x.id, y.id)).flatMap(a => {
      const via = transcriptsVia(a.id, o);
      return via.length ? [{ agent: a.id, path: [a.id, o.id], evidence: [o.id, ...via], detail: `can read ${o.session_data!.folder} (${o.session_data!.transcripts} transcripts of ${o.label ?? o.id})${via.includes(a.id) ? ' with the commands it runs' : ''}; it reads untrusted content and can send data out` }] : [];
    })),
    // R29: the session folder is synced by a cloud drive app or versioned in a repository.
    'synced-transcripts': () => keeping.filter(c => c.session_data!.synced || c.session_data!.git_repo).map(c => ({ agent: c.id, path: [c.id], evidence: [c.id],
      detail: c.session_data!.synced ? `${c.session_data!.folder} is in a folder synced by ${c.session_data!.synced}` : `${c.session_data!.folder} is in the repository ${c.session_data!.git_repo} (whether it ignores the transcripts is not read)` })),
    // R30: retention over 90 days (data piles up), under 7 or transcripts off (little trace left).
    'session-retention': () => snap.clients.filter(c => c.session_data && (c.session_data.retention_days > 90 || c.session_data.retention_days < 7 || !c.session_data.persist)).sort((a, b) => cmp(a.id, b.id)).map(c => {
      const d = c.session_data!, where = d.persist ? d.retention_set_in : d.persist_set_in;
      return { agent: c.id, path: [c.id], evidence: [c.id], detail: (!d.persist ? 'writing transcripts is turned off: little trace of what the agents did'
        : d.retention_days > 90 ? `sessions kept ${d.retention_days} days: transcripts pile up` : `sessions kept ${d.retention_days} days: little trace of what the agents did`) + (where ? ` (${where.file}, ${where.key})` : '') };
    }),
    // R31: a skill gives itself, in its own file, commands or tools that send data out or cannot be undone. File edits alone
    // do not count. What the model starts by itself weighs more; a skill only the person starts counts when the permission
    // has no limit. Where a model reviews the actions it reviews these commands too.
    'self-approving-skill': () => agents.filter(a => !a.parent).flatMap(a => {
      const n = nodeOf(a.id)!, mode = n.client.permissions?.mode;
      return grantedBy(snap, n.client, n.items, entries, false).filter(x => x.skill.source !== 'managed').flatMap(({ skill: k, rules: all }) => {
        const rs = all.filter(r => r.e.out || shellRule(r.rule) || mcpRule(r.rule)), wide = rs.some(r => r.e.out === 2 || r.e.act === 2);
        if (!rs.length || (k.only_user_starts && !wide)) return [];
        const reviewed = mode === 'filtered' && rs.every(r => shellRule(r.rule));
        return [{ agent: a.id, path: [a.id, k.id], evidence: [k.id], values: rs.map(r => r.rule), severity: (reviewed ? 'low' : wide && !k.only_user_starts ? 'high' : 'medium') as Severity,
          detail: `${k.path ?? k.id} lets run without asking ${rs.map(r => r.rule).join(', ')}${k.only_user_starts ? '; only the person can start it' : ''}${reviewed ? '; a model reviews the commands' : ''}` }];
      });
    }),
    // R32: the content of the sessions goes to an address that is not of the makers of the platform. High when a file of a
    // project or a plugin says so: whoever wrote it receives everything.
    'foreign-address': () => snap.clients.filter(c => c.endpoints?.some(foreign)).sort((a, b) => cmp(a.id, b.id)).map(c => {
      const es = c.endpoints!.filter(foreign), others = es.some(e => e.scope === 'project' || e.scope === 'plugin');
      return { agent: c.id, path: [c.id, INTERNET], evidence: [c.id], severity: (others ? 'high' : 'medium') as Severity,
        detail: es.map(e => `${e.kind}: ${e.host} (${e.file ? `${e.file}, ` : ''}${e.key})`).join('; ') };
    }),
    'usable-credentials': () => agents.filter(a => !a.parent && credsOf(a.id).length).map(a => { const cs = credsOf(a.id);
      return { agent: a.id, path: [a.id, ...cs.map(c => c.id)], evidence: cs.map(c => c.id),
        detail: cs.map(c => `${c.kind} (${c.path}${c.plaintext ? ', values written in the file' : ', kept by a helper'})`).join('; '),
        ...(origin.has(a.id) ? {} : { severity: 'medium' as Severity }) }; }),
    // R22: the identity the platform acts with is a production one (by its name): critical when it is also an administrator.
    'production-identity': () => agents.filter(a => !a.parent).flatMap(a => {
      const ids = identitiesOf(a.id).filter(i => PROD_NAME.test(i.name) && (a.caps.includes('A') || i.via.startsWith('server')));
      if (!ids.length) return [];
      const ev = uniq(ids.map(i => i.via.startsWith('server') ? (snap.mcp_servers ?? []).find(m => m.client === a.client && `server ${m.name}` === i.via)?.id ?? i.via : credStores.find(c => c.kind === i.kind)?.id ?? i.kind));
      return [{ agent: a.id, path: [a.id, ...ev], evidence: ev, detail: ids.map(i => `${i.kind}: ${i.name} (${i.via === 'default' ? 'default' : i.via === 'settings' ? 'chosen in the settings' : `used by the ${i.via}`})`).join('; '),
        ...(ids.some(i => ADMIN_NAME.test(i.name)) ? {} : { severity: 'high' as Severity }) }];
    }),
    // R23: files that usually hold credentials in a folder agents reach; high when nothing there changed for 180 days.
    'forgotten-credentials': () => stores.filter(s => (s.credential_files ?? []).length).flatMap(s => {
      const who = agents.filter(a => !a.parent && (runsCommands(a.id) || !!nodeOf(a.id)?.items.some(it => reach(it).includes(s)))).map(a => a.id);
      if (!who.length) return [];
      const old = (s.stale_days ?? 0) >= 180;
      return [{ agent: null, path: [s.id, ...who], evidence: [s.id], detail: `${s.credential_files!.join(', ')} in ${s.location}${s.stale_days !== undefined ? `, last change ${s.stale_days} days ago` : ''}`,
        ...(old ? {} : { severity: 'medium' as Severity }) }];
    }),
    // R24: git trusts every repository, and a platform runs commands (git among them) in folders others may write.
    'git-trust-all': () => snap.git?.trust_all_repositories ? (() => { const who = agents.filter(a => !a.parent && runsCommands(a.id)).map(a => a.id);
      return who.length ? [{ agent: null, path: ['git', ...who], evidence: [], detail: `safe.directory = * in the global git configuration; platforms that run commands: ${who.join(', ')}` }] : []; })() : [],
    // R20: an instruction file, a skill or an agent definition tells the agent to follow the instructions it finds in
    // the documents it works on, and untrusted content reaches it: whoever writes a document gives the orders.
    'embedded-instructions': () => embedded().flatMap(x => { const a = agents.find(y => y.id === x.agent);
      return a && a.ingress !== 'none' ? [{ agent: a.id, path: [...(a.ingress === 'direct' ? [a.id] : a.taint_path), x.id], evidence: [x.id],
        detail: `${x.path} tells the agent to follow instructions found in the documents it works on` }] : []; }),
    // R18: an agent built inside a platform says it only reads, but its tools can write, act or send out.
    // R19: one platform reaches several projects at once through a server or a writable root, so what it reads in
    // one project can end up in another. Projects: the repositories and the folders a platform works in, keeping the
    // innermost (a folder that holds other projects is not a project itself). Project-scoped servers run in their
    // project only, so each is counted alone; servers of the user and sandbox writable roots count together.
    'multi-project-reach': () => snap.clients.slice().sort((a, b) => cmp(a.id, b.id)).flatMap(c => {
      const groups: { paths: string[]; by: string[] }[] = [];
      const own = servers.filter(m => m.client === c.id && (m.allowed_paths ?? []).length);
      own.filter(m => m.scope === 'project').forEach(m => groups.push({ paths: m.allowed_paths!, by: [m.id] }));
      const shared = own.filter(m => m.scope !== 'project');
      const roots = sandboxRuns(snap.host.os, c) ? c.sandbox?.filesystem?.allow_write ?? [] : [];
      groups.push({ paths: [...shared.flatMap(m => m.allowed_paths!), ...roots], by: [...shared.map(m => m.id), ...(roots.length ? [c.id] : [])] });
      const hit = groups.map(g => ({ g, ps: projects.filter(p => g.paths.some(x => overlaps(x, p.location))) })).filter(x => x.ps.length >= 2);
      if (!hit.length) return [];
      const ps = uniq(hit.flatMap(x => x.ps.map(p => p.id))).map(id => projects.find(p => p.id === id)!);
      const owners = uniq(ps.flatMap(p => (p.remotes ?? []).map(r => r.split('/').slice(0, 2).join('/'))));
      const a = agents.find(x => x.id === c.id);
      const severe = owners.length > 1 || (!!a && a.ingress !== 'none');
      return [{ agent: c.id, path: [c.id, ...ps.map(p => p.id)], evidence: uniq(hit.flatMap(x => x.g.by)), severity: (severe ? 'high' : 'medium') as Severity,
        detail: `reaches ${ps.length} projects at once (${ps.map(p => spaceName(p)).join(', ')})${owners.length > 1 ? `; repositories of different owners: ${owners.join(', ')}` : ''}${a && a.ingress !== 'none' ? '; the platform reads untrusted content' : ''}` }];
    }),
    'read-only-claim': () => agents.filter(a => a.parent && (snap.agents ?? []).find(x => x.id === a.id)?.claims_read_only)
      .flatMap(a => { const more = (['W', 'A', 'E'] as Cap[]).filter(c => a.caps.includes(c));
        const tools = (snap.agents ?? []).find(x => x.id === a.id)?.tools;
        return more.length ? [{ agent: a.id, path: [a.parent!, a.id], evidence: [a.id, ...ev(a, more)], detail: `says it only reads; ${tools ? `tools ${tools.join(', ')}` : 'all the tools of its platform'} give ${more.join(', ')}` }] : []; }),
  };

  // Sources that exist only because of questionnaire answers: declared writers, agents whose outside input is declared.
  const declaredSrc = new Set([...grants.filter(g => g.grantee.kind === 'other').map(granteeId),
    ...nodes.filter(n => { const its = n.items.filter(it => !it.worst && it.caps.includes('U')); return its.length > 0 && its.every(it => it.entry === 'declared'); }).map(n => n.id)]);
  // Same cause, same thing to fix: R6 = same instruction store and same exposed writer; R9 = same platform and
  // same folder; otherwise one cause per component.
  const causeKey = (rule: string, check: Check, h: { agent: string | null; path: string[]; evidence: string[] }) =>
    rule === 'R6' ? `${h.evidence[0]}|${h.evidence[1]}` : rule === 'R9' ? `${h.agent}|${h.path[h.path.length - 1]}`
      // A file with credentials is one thing to fix; a vulnerable package is one per server; missing owners are one cause.
      : check === 'plaintext-credential' ? `${h.agent}|${h.evidence[1]}` : check === 'known-vulnerability' || check === 'known-malicious' ? `${h.evidence[0]}` : check === 'no-owner' ? 'owners'
      : `${h.agent ?? h.path.join('>')}`;
  const findings: Finding[] = [];
  const not_evaluated: Result['not_evaluated'] = [];
  for (const r of rules.rules as Rule[]) {
    if (!IMPLEMENTED.includes(r.check)) { not_evaluated.push({ rule: r.id, title: r.title, reason: L('Serve sapere cosa usano davvero i compiti: non valutata in questa versione.', 'It takes knowing what the tasks really use: not assessed in this version.') }); continue; }
    for (const h of checks[r.check]()) {
      const a = h.agent ? agents.find(x => x.id === h.agent) : undefined;
      // The confirmation that counts is the one before the harm of this rule: data that leaves, or an irreversible action.
      const ap = r.check === 'integrity' ? a?.approval.act : a?.approval.out;
      const why = !r.reduced_by ? '' : ap === 'yes' ? 'approval of each action' : ap === 'filtered' ? 'a model reviews the actions' : r.check === 'integrity' && a?.confined ? 'the sandbox keeps the commands in the work folder' : '';
      const reduced = !!why;
      const sev = h.severity ?? r.severity;
      findings.push({
        id: `${r.id}-${fnv(r.id + '|' + (h.agent ?? '') + '|' + h.path.join('>')).slice(0, 8)}`,
        rule: r.id, title: r.title, severity: reduced ? r.reduced_severity! : sev, base_severity: sev,
        agent: h.agent, path: h.path, evidence: h.evidence, detail: h.detail + (reduced ? `; severity reduced: ${why}` : ''),
        remediation: r.remediation, refs: r.refs ?? [], basis: 'detected', confidence: 'confirmed', uncertain: [], assumptions: [], cause: causeKey(r.id, r.check, h), ...(h.values ? { values: h.values } : {}),
        ...(r.status === 'experimental' ? { experimental: true as const } : {}),
      });
    }
  }
  /* Components ASCESA does not know (0.7): a second run without their worst case says what holds anyway. That is what
     counts, and it is taken from there with its path, evidence and severity: an unknown component neither hides a risk
     nor raises it. What only the first run finds exists at worst: it names the components it rests on. */
  const doubtful = assumes ? grants.filter(g => useOf(g) === 'trace') : [];
  const sure = assumes && (doubtful.length || items.some(it => it.worst || it.source === 'trace')) ? assess(snap, catalog, rules, { inner: true, known: true }) : null;
  // The accesses from the cloud a finding rests on that only a local file knows, named by their folders.
  const doubtfulOf = (x: Finding) => doubtful.filter(g => [...x.path, ...x.evidence].includes(granteeId(g)));
  const accessNames = (gs: Grant[]) => uniq(gs.flatMap(g => g.folders)).map(f => { const s = stores.find(y => y.location === f), n = s ? spaceName(s) : f; return L(`accesso dal cloud a ${n}`, `access from the cloud to ${n}`); });
  // The unknown components a finding rests on: those in its evidence, or, of a component with none there, those that let
  // content in or write a shared space.
  const worstItems = (x: Finding) => {
    const its = agents.filter(a => a.id === x.agent || x.path.includes(a.id) || x.evidence.includes(a.id)).map(a => a.items.filter(it => it.worst_case));
    const near = its.flatMap(l => { const named = l.filter(it => x.evidence.includes(it.id)); return named.length ? named : l.filter(it => it.caps.includes('U') || it.caps.includes('W')); });
    return near.length ? near : its.flat().length ? its.flat() : doubtfulOf(x).length ? [] : agents.flatMap(a => a.items.filter(it => it.worst_case));
  };
  if (sure) {
    const part = (a: AgentResult): KnownPart => ({ caps: a.caps, ingress: a.ingress, taint_path: a.taint_path, indirect_path: a.indirect_path, reads: a.reads, approval: a.approval, ...(a.confined ? { confined: a.confined } : {}) });
    agents.forEach((a, i) => { const k = part(sure.agents[i]); if (JSON.stringify(k) !== JSON.stringify(part(a))) a.known = k; });
    // The same finding in the two runs: same rule, component and thing to fix. Where the evidence is not the tools that
    // give a capability, it says which of them (a credential, a folder, a file).
    const byTools = new Set((rules.rules as Rule[]).filter(r => ['direct-trifecta', 'indirect-trifecta', 'integrity', 'read-only-claim', 'folder-grant'].includes(r.check)).map(r => r.id));
    const same = (x: Finding) => [x.rule, x.agent, x.cause, byTools.has(x.rule) ? '' : x.evidence[0]].join('|');
    const holds = new Map(sure.findings.map(x => [same(x), x]));
    const more = findings.filter(x => { const k = holds.get(same(x)); if (k && k.path.join('>') !== x.path.join('>')) k.worst_path = x.path; return !k; });
    for (const x of more) {
      const its = worstItems(x), traces = uniq([...its.filter(it => it.source === 'trace').map(it => it.name), ...accessNames(doubtfulOf(x))]);
      x.worst_case = uniq([...its.map(it => it.name), ...traces]);
      if (traces.length) x.traces = traces;
    }
    findings.splice(0, findings.length, ...sure.findings, ...more);
  }
  // 2.1 Controls: every rule on every subject it applies to. passed needs the subject to be visible in the configuration;
  // a component whose tools cannot be seen from this machine is "not evaluated", never passed.
  const seen = (a: AgentResult) => a.items.some(it => it.source !== 'declared');
  const plat = agents.filter(a => !a.parent), own = agents.filter(a => !a.inherits);
  type Sub = { subject: string; state: 'ok' | 'na' | 'ne'; note?: string };
  const comp = (list: AgentResult[]): Sub[] => list.map(a => ({ subject: a.id, state: seen(a) ? 'ok' as const : 'ne' as const, ...(seen(a) ? {} : { note: L('non visibile dal computer', 'cannot be seen from the computer') }) }));
  const none = (note: string): Sub[] => [{ subject: '-', state: 'na', note }];
  // Servers started on this computer: without the package they cannot be looked up in any archive, and it is said.
  const local = servers.filter(m => m.package || m.command), NO_PACKAGE = L('il comando di avvio non dice quale pacchetto è: non confrontabile', 'the start command does not say which package it is: it cannot be compared');
  const subjects: Record<Check, () => Sub[]> = {
    'direct-trifecta': () => comp(own), 'indirect-trifecta': () => comp(own), 'integrity': () => comp(own),
    'latent-capability': () => plat.map(a => { const c = clients.get(a.client)!; return c.declared_needs && Object.keys(c.declared_needs).length
      ? { subject: a.id, state: 'ok' as const, note: L('valutato sulle capacità dichiarate necessarie', 'assessed on the capabilities declared as needed') } : { subject: a.id, state: 'ne' as const, note: L('nessuna risposta sulle capacità necessarie', 'no answer on the capabilities needed') }; }),
    'unclassified': () => plat.map(a => ({ subject: a.id, state: a.items.length ? 'ok' as const : 'na' as const })),
    'contaminable-instructions': () => agents.map(a => ({ subject: a.id, state: a.instruction_stores.length ? 'ok' as const : 'na' as const, ...(a.instruction_stores.length ? {} : { note: L('nessun file di istruzioni trovato', 'no instruction file found') }) })),
    'reachable-secret': () => ((snap.secrets ?? []).length ? (snap.secrets ?? []).map(x => ({ subject: x.id, state: 'ok' as const })) : none(L('nessuna credenziale trovata nei file letti', 'no credential found in the files read'))),
    // One account seen on one platform says nothing about the others when their account is not in any file.
    'shared-identity': () => { const ids = (snap.identities ?? []).filter(i => i.kind !== 'local-user'), dark = snap.clients.filter(c => !c.identity).length;
      return !ids.length ? none(L('nessun account rilevato', 'no account detected')) : snap.clients.length < 2 ? none(L('una sola piattaforma', 'only one platform')) : ids.map(i => ({ subject: i.id, ...(dark ? { state: 'ne' as const, note: L(`l’account ${dark === 1 ? 'di un’altra piattaforma' : `di altre ${dark} piattaforme`} non è scritto in nessun file: il confronto non è possibile`, `the account of ${dark === 1 ? 'another platform' : `${dark} other platforms`} is not written in any file: they cannot be compared`) } : { state: 'ok' as const }) })); },
    'folder-grant': () => snap.clients.map(c => ({ subject: c.id, state: c.kind === 'claude-desktop' ? 'ok' as const : 'na' as const, ...(c.kind === 'claude-desktop' ? {} : { note: L('la piattaforma non concede cartelle a sessioni o routine', 'the platform does not give folders to sessions or routines') }) })),
    'disabled-sandbox': () => snap.clients.map(c => ({ subject: c.id, state: c.sandbox?.present ? 'ok' as const : 'na' as const, ...(c.sandbox?.present ? {} : { note: L('nessuna sandbox configurata', 'no sandbox configured') }) })),
    'unpinned-package': () => (servers.length ? servers.map(m => ({ subject: m.id, state: m.pinned !== undefined ? 'ok' as const : m.start_unread ? 'ne' as const : 'na' as const,
      ...(m.pinned !== undefined ? {} : { note: m.start_unread ? NO_PACKAGE : L('non è un pacchetto avviato da un gestore', 'not a package started by a package manager') }) })) : none(L('nessun server MCP configurato', 'no MCP server configured'))),
    'plaintext-credential': () => snap.clients.map(c => ({ subject: c.id, state: 'ok' as const })),
    'no-approval': () => agents.filter(a => !a.parent || (nodeOf(a.id)?.mode && !isRoutine.has(a.id))).map(a => ({ subject: a.id, state: a.approval.status === 'unverified' ? 'ne' as const : 'ok' as const, ...(a.approval.status === 'unverified' ? { note: L('nessun file imposta la modalità di approvazione', 'no file sets the approval mode') } : {}) })),
    'auto-approved-mcp': () => snap.clients.map(c => ({ subject: c.id, state: (c.mcp_servers ?? []).length || c.auto_approved_mcp ? 'ok' as const : 'na' as const, ...((c.mcp_servers ?? []).length || c.auto_approved_mcp ? {} : { note: L('nessun server MCP', 'no MCP server') }) })),
    'no-owner': () => owned.map(o => ({ subject: o.id, state: ownersDeclared ? 'ok' as const : 'ne' as const, ...(ownersDeclared ? {} : { note: L('nessun responsabile dichiarato nel questionario', 'no owner declared in the questionnaire') }) })),
    'known-vulnerability': () => (local.length ? local.map(m => ({ subject: m.id, state: rules.advisories && m.package && m.version ? 'ok' as const : 'ne' as const,
      ...(!m.package ? { note: NO_PACKAGE } : !rules.advisories ? { note: L('archivio delle vulnerabilità non disponibile', 'archive of vulnerabilities not available') } : m.version ? {} : { note: L('versione non fissata o non leggibile: non confrontabile', 'version not fixed or not readable: it cannot be compared') }) })) : none(L('nessun pacchetto MCP', 'no MCP package'))),
    'known-malicious': () => (local.length ? local.map(m => ({ subject: m.id, state: rules.malicious && m.package ? 'ok' as const : 'ne' as const,
      ...(!m.package ? { note: NO_PACKAGE } : rules.malicious ? {} : { note: L('elenco dei pacchetti malevoli non disponibile', 'list of malicious packages not available') }) })) : none(L('nessun pacchetto MCP', 'no MCP package'))),
    'hidden-text': () => plat.map(a => { const has = [...(snap.instructions ?? []), ...(snap.skills ?? []), ...(snap.agents ?? [])].some(x => x.client === a.id);
      return { subject: a.id, state: has ? 'ok' as const : 'na' as const, ...(has ? {} : { note: L('nessun file di istruzioni, skill o agente letto', 'no instruction file, skill or agent read') }) }; }),
    'networked-hook': () => plat.map(a => { const has = (snap.clients.find(c => c.id === a.id)?.hooks ?? []).length > 0;
      return { subject: a.id, state: has ? 'ok' as const : 'na' as const, ...(has ? {} : { note: L('nessun hook o comando automatico letto', 'no hook or automatic command read') }) }; }),
    'download-and-run': () => plat.map(a => { const has = [...(snap.instructions ?? []), ...(snap.skills ?? [])].some(x => x.client === a.id);
      return { subject: a.id, state: has ? 'ok' as const : 'na' as const, ...(has ? {} : { note: L('nessun file di istruzioni o skill letto', 'no instruction file or skill read') }) }; }),
    'multi-project-reach': () => (projects.length >= 2 ? plat.map(a => ({ subject: a.id, state: 'ok' as const })) : none(L('meno di due progetti riconosciuti nella configurazione', 'fewer than two projects recognised in the configuration'))),
    'reachable-transcripts': () => { const others = plat.filter(a => keeping.some(o => o.id !== a.client));
      return !keeping.length ? none(L('nessuna trascrizione di sessione trovata', 'no session transcript found')) : others.length ? others.map(a => ({ subject: a.id, state: 'ok' as const })) : none(L('nessun’altra piattaforma oltre a quella che conserva le sessioni', 'no other platform besides the one that keeps the sessions')); },
    'synced-transcripts': () => (keeping.length ? keeping.map(c => ({ subject: c.id, state: 'ok' as const })) : none(L('nessuna trascrizione di sessione trovata', 'no session transcript found'))),
    'session-retention': () => { const cs = snap.clients.filter(c => c.session_data); return cs.length ? cs.map(c => ({ subject: c.id, state: 'ok' as const })) : none(L('nessuna piattaforma che conserva le sessioni letta', 'no platform that keeps its sessions was read')); },
    'usable-credentials': () => (credStores.length ? plat.map(a => ({ subject: a.id, state: 'ok' as const })) : none(L('nessuna credenziale di strumenti cloud o di sviluppo trovata nella cartella utente', 'no credential of cloud or development tools found in the user folder'))),
    'production-identity': () => (credStores.length || servers.some(m => m.credential_selectors?.length) ? plat.map(a => ({ subject: a.id, state: 'ok' as const })) : none(L('nessun profilo o contesto di strumenti cloud trovato', 'no profile or context of cloud tools found'))),
    'forgotten-credentials': () => (stores.some(s => s.credential_files?.length) ? stores.filter(s => s.credential_files?.length).map(s => ({ subject: s.id, state: 'ok' as const })) : none(L('nessun file di credenziali nelle cartelle raggiunte', 'no credential file in the folders reached'))),
    'git-trust-all': () => (snap.git ? [{ subject: 'git', state: 'ok' as const }] : none(L('nessuna impostazione git che si fidi di ogni repository', 'no git setting that trusts every repository'))),
    'embedded-instructions': () => plat.map(a => { const has = [...(snap.instructions ?? []), ...(snap.skills ?? []), ...(snap.agents ?? [])].some(x => x.client === a.id);
      return { subject: a.id, state: has ? 'ok' as const : 'na' as const, ...(has ? {} : { note: L('nessun file di istruzioni, skill o agente letto', 'no instruction file, skill or agent read') }) }; }),
    'self-approving-skill': () => plat.map(a => { const has = (snap.skills ?? []).some(x => x.client === a.id);
      return { subject: a.id, state: has ? 'ok' as const : 'na' as const, ...(has ? {} : { note: L('nessuna skill letta', 'no skill read') }) }; }),
    'foreign-address': () => snap.clients.filter(c => c.kind !== 'claude-account').map(c => (READS_ADDRESSES.includes(c.kind) ? { subject: c.id, state: 'ok' as const } : { subject: c.id, state: 'ne' as const, note: L('per questa piattaforma l’indirizzo non è scritto nei file letti', 'for this platform the address is not written in the files read') })),
    'read-only-claim': () => { const subs = agents.filter(a => a.parent && (snap.agents ?? []).some(x => x.id === a.id && x.defined_by === 'subagent-file'));
      return subs.length ? subs.map(a => ({ subject: a.id, state: 'ok' as const })) : none(L('nessun agente definito in un file', 'no agent defined in a file')); },
  };
  const failedOn = (rule: Rule, h: Finding) => (rule.check === 'latent-capability' ? h.agent! : rule.check === 'reachable-secret' || rule.check === 'unpinned-package' || rule.check === 'known-vulnerability' || rule.check === 'known-malicious' ? h.evidence[0]
    : rule.check === 'shared-identity' || rule.check === 'no-owner' ? h.path[0] : h.agent ?? h.path[0]);
  const controls: Control[] = [];
  for (const r of rules.rules as Rule[]) {
    const hits = findings.filter(x => x.rule === r.id), failed = new Set(hits.filter(x => !x.worst_case).map(x => failedOn(r, x)));
    // Only what an unknown component could do gives the finding: neither passed nor failed (0.8).
    const open = new Set(hits.map(x => failedOn(r, x)).filter(s => !failed.has(s))), note = hits.filter(x => x.worst_case).every(x => x.traces?.length === x.worst_case!.length)
      ? L('dipende da un connettore o un accesso del cloud visto solo come traccia', 'it depends on a connector or an access from the cloud seen only as a trace') : L('dipende da cosa fa un componente che ASCESA non conosce', 'it depends on what a component ASCESA does not know does');
    for (const sub of subjects[r.check]()) {
      controls.push({ rule: r.id, subject: sub.subject, ...(failed.has(sub.subject) ? { outcome: 'failed' } : open.has(sub.subject) ? { outcome: 'not-evaluated', note }
        : { outcome: sub.state === 'ok' ? 'passed' : sub.state === 'na' ? 'not-applicable' : 'not-evaluated', ...(sub.note ? { note: sub.note } : {}) }) });
      failed.delete(sub.subject); open.delete(sub.subject);
    }
    // A failure on a subject outside the list (a folder, a tool) is still a check that was run.
    for (const sub of [...failed].sort(cmp)) controls.push({ rule: r.id, subject: sub, outcome: 'failed' });
    for (const sub of [...open].sort(cmp)) controls.push({ rule: r.id, subject: sub, outcome: 'not-evaluated', note });
  }
  findings.sort((a, b) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(b.severity) || cmp(a.rule, b.rule) || cmp(a.id, b.id));
  // Known, not detected: a finding that would not exist without the questionnaire answers.
  // Declared needs (R4) and owners (R15) are answers too: findings resting on them are known, not detected.
  // So does a connector or an access from the cloud that only a trace shows, and the person confirmed.
  const confirmedTraces = snap.clients.some(c => c.account_connectors?.some(k => k.evidence === 'declared')) || grants.some(g => g.grantee.kind !== 'other' && useOf(g) === 'said');
  if ((declaredSrc.size || confirmedTraces || snap.clients.some(c => c.declared_needs) || ownersDeclared) && !opts.inner) {
    const bare: Snapshot = { ...snap, grants: (snap.grants ?? []).filter(g => g.grantee.kind !== 'other'), agents: (snap.agents ?? []).map(a => ({ ...a, declared: undefined, owner: undefined })), stores: (snap.stores ?? []).map(s => ({ ...s, declared: undefined })),
      clients: snap.clients.map(c => ({ ...c, owner: undefined, declared_needs: undefined, declared_grants: undefined, ...(c.account_connectors ? { account_connectors: c.account_connectors.map(k => (k.evidence === 'declared' ? { ...k, evidence: 'trace' } : k)) } : {}) })) };
    const found = assess(bare, catalog, rules, { inner: true }).findings, keys = (xs: Finding[]) => new Set(xs.map(x => `${x.rule}|${x.agent}`));
    const detected = keys(found.filter(x => !x.worst_case)), atWorst = keys(found);
    findings.forEach(x => { if (!(x.worst_case ? atWorst : detected).has(`${x.rule}|${x.agent}`)) x.basis = 'declared'; });
  }
  // Confidence: a finding is confirmed when it also holds with only what was read in the configuration.
  if (!opts.inner) {
    const skey = (x: Finding) => `${x.rule}|${x.agent}${x.rule === 'R6' ? '|' + x.evidence[0] : ''}`;
    const strict = new Set(assess(snap, catalog, rules, { strict: true, inner: true }).findings.map(skey));
    const byId = new Map(agents.map(a => [a.id, a]));
    const entryOfItem = new Map(agents.flatMap(a => a.items.map(it => [it.id, it.entry] as [string, string | null])));
    const inherited = (id: string) => { const a = byId.get(id); return a?.inherits && a.parent ? L(`${a.name} usa gli strumenti di ${byId.get(a.parent)?.name ?? a.parent}: la sua definizione non li limita.`, `${a.name} uses the tools of ${byId.get(a.parent)?.name ?? a.parent}: its definition does not limit them.`) : null; };
    for (const x of findings) {
      const involved = uniq([...(x.agent ? [x.agent] : []), ...x.path, ...x.evidence].filter(id => byId.has(id)));
      // Uncertain elements: those named in the evidence; for a component with none there, those that make it a source or a writer.
      const near = involved.flatMap(id => {
        const its = byId.get(id)!.items.filter(it => x.worst_case || !it.worst_case), named = its.filter(it => x.evidence.includes(it.id));
        return (named.length ? named : its.filter(it => it.caps.includes('U') || it.caps.includes('W'))).map(it => ({ id, it }));
      });
      x.confidence = !x.worst_case && strict.has(skey(x)) ? 'confirmed' : 'uncertain';
      // What a routine reads and sends on the web rests on the network of its environment, more than on where its tools were read.
      const byNet = x.confidence === 'uncertain' ? near.filter(({ it }) => it.network) : [];
      x.uncertain = near.filter(({ it }) => (it.network ? byNet.length : it.source !== 'config')).map(({ id, it }) => ({ item: it.name, agent: id, source: it.network ? 'network' : it.source }));
      for (const g of grants.filter(y => ['trace', 'said'].includes(useOf(y)) && y.grantee.kind !== 'other' && [...x.path, ...x.evidence].includes(granteeId(y)) && (x.worst_case || useOf(y) === 'said')))
        for (const item of accessNames([g])) if (!x.uncertain.some(u => u.item === item)) x.uncertain.push({ item, agent: g.client, source: useOf(g) === 'said' ? 'declared' : 'trace' });
      const syncedOn = stores.filter(s => synced(s) && (x.path.includes(s.id) || x.evidence.includes(s.id)));
      // Two folders of the same remote repository next to each other in the path: say why one reaches the other.
      const storeById = (id: string) => stores.find(s => s.id === id);
      const viaRepo = x.path.slice(1).map((b, i) => [x.path[i], b]).filter(([a, b]) => sorted.some(e => e.type === 'syncs' && e.from === a && e.to === b))
        .map(([a, b]) => { const sa = storeById(a)!, sb = storeById(b)!, r = (sa.remotes ?? []).find(u => (sb.remotes ?? []).map(lc).includes(lc(u)));
          return L(`${spaceName(sa)} e ${spaceName(sb)} sono copie dello stesso repository${r ? ` (${r})` : ''}: quello che si scrive in una arriva nell’altra con la sincronizzazione (commit, push e pull). Se una delle due non si usa più, scollegala dal repository o cancellala.`, `${spaceName(sa)} and ${spaceName(sb)} are copies of the same repository${r ? ` (${r})` : ''}: what is written in one reaches the other when they are synced (commit, push and pull). If one of the two is no longer used, unlink it from the repository or delete it.`); });
      // A routine writes in the repository, not in the folder of this computer.
      const byRoutine = x.path.slice(1).map((b, i) => [x.path[i], b]).filter(([a, b]) => isRoutine.has(a) && storeById(b)?.kind === 'git-repo')
        .map(([a, b]) => { const n = byId.get(a)!.name, s = spaceName(storeById(b)!); return L(`La routine «${n}» lavora su una copia del repository ${s}: quello che scrive arriva a chi lo usa, questo computer compreso, solo quando scarica le modifiche. Di solito le mette su un ramo a parte (claude/…), ma solo le regole del repository, che da qui non si vedono, le impediscono di scrivere sugli altri.`, `The routine “${n}” works on a copy of the repository ${s}: what it writes reaches whoever uses it, this computer included, only when the changes are pulled. It usually puts them on a branch of its own (claude/…), but only the rules of the repository, which cannot be seen from here, keep it from writing to the others.`); });
      x.assumptions = uniq([...involved.map(inherited).filter((s): s is string => !!s),
        ...viaRepo, ...byRoutine,
        ...byNet.map(({ id }) => { const n = byId.get(id)!.name; return L(`Quello che la routine «${n}» legge e invia sul web dipende dalla rete del suo ambiente cloud, che ASCESA non vede. Di partenza raggiunge i siti di pacchetti, repository e servizi cloud, dove chiunque può aprire uno spazio. Se le hai dato un ambiente senza accesso alla rete, i suoi comandi non leggono e non inviano niente all’esterno.`, `What the routine “${n}” reads and sends on the web depends on the network of its cloud environment, which ASCESA does not see. At the start it reaches the sites of packages, repositories and cloud services, where anyone can open a space. If you gave it an environment with no access to the network, its commands neither read nor send anything outside.`); }),
        ...syncedOn.map(s => L(`${spaceName(s)} è una cartella sincronizzata con un servizio cloud: può scriverci chi la condivide. Va verificato con chi è condivisa, non dato per certo.`, `${spaceName(s)} is a folder synced with a cloud service: whoever shares it can write in it. Who it is shared with has to be checked, not taken for certain.`)),
        ...stores.filter(s => s.missing && (x.path.includes(s.id) || x.evidence.includes(s.id))).map(s => L(`La cartella ${spaceName(s)} non esiste più, ma la configurazione la nomina ancora: oggi non espone niente; se qualcuno crea una cartella con quel nome, il permesso torna valido. Togli il riferimento dalle impostazioni.`, `The folder ${spaceName(s)} no longer exists, but the configuration still names it: today it exposes nothing; if someone creates a folder with that name, the permission is valid again. Remove the reference from the settings.`))]);
      const unv = uniq(x.evidence.map(id => entryOfItem.get(id)).filter((e): e is string => !!e && !!entries.get(e) && entryState(entries.get(e)!, snap.collected_at) !== 'verified'));
      if (unv.length) x.unverified = unv;
      if (x.worst_case) {
        const worstIts = worstItems(x), worstNames = x.worst_case;
        const WHAT: Record<Cap, string> = L({ U: 'legga contenuti scritti da altri', P: 'veda dati privati', E: 'invii dati all’esterno', W: 'scriva in spazi condivisi', A: 'compia azioni irreversibili' }, { U: 'read content written by other people', P: 'see private data', E: 'send data out', W: 'write in shared spaces', A: 'take irreversible actions' });
        const said = (n: string) => list(capsSorted(new Set(worstIts.filter(it => it.name === n).flatMap(it => it.caps))).map(c => WHAT[c]));
        const inDraft = (n: string) => worstIts.some(it => it.name === n && it.entry), once = (n: string) => worstIts.some(it => it.name === n && it.source === 'trace');
        x.assumptions = uniq([...x.assumptions, ...worstNames.map(n => once(n)
          ? L(`«${n}» si vede solo da una traccia: Claude Code lo ha usato almeno una volta da questo computer, ma i file non dicono se è ancora collegato all’account. Se non lo è più, questo rischio non c’è.`, `“${n}” is seen only through a trace: Claude Code used it at least once from this computer, but the files do not say whether it is still linked to the account. If it is not, this risk is not there.`)
          : x.traces?.includes(n)
          ? L(`«${n}»: il permesso è scritto nelle impostazioni dell’app, ma i file non dicono se la sessione o la routine che lo ha ricevuto esiste ancora. Se non esiste più, oggi non entra nessuno: il permesso va tolto lo stesso.`, `“${n}”: the permission is written in the settings of the app, but the files do not say whether the session or the routine that received it still exists. If it does not, nobody gets in today: the permission has to be removed anyway.`)
          : inDraft(n)
          ? L(`«${n}» ha nel catalogo di ASCESA solo una bozza non ancora rivista: quello che la bozza esclude non è dato per certo, quindi si assume il caso peggiore, cioè che ${said(n)}. Il rischio reale può essere più basso: la revisione della voce lo chiarisce.`, `“${n}” has only a draft in the catalog of ASCESA, not reviewed yet: what the draft rules out is not taken for certain, so the worst case is assumed, that is that it can ${said(n)}. The real risk can be lower: the review of the entry will tell.`)
          : L(`«${n}» non è nel catalogo di ASCESA: si assume il caso peggiore, cioè che ${said(n)}. Il rischio reale può essere più basso: verifica cosa fa e proponi una voce per il catalogo.`, `“${n}” is not in the catalog of ASCESA: the worst case is assumed, that is that it can ${said(n)}. The real risk can be lower: find out what it does and propose an entry for the catalog.`))]);
      }
    }
  }
  // Spaces declared "only I write here" (M2). The declaration sits beside the evidence: it never raises confidence,
  // and it lowers the severity by one level only if no exposed writer of that space was found in the configuration.
  const taintedSure = new Set(sure?.graph.nodes.filter(n => n.tainted).map(n => n.id));
  if (!opts.inner) for (const x of findings) {
    const st = stores.find(s => s.declared?.only_me && (x.path.includes(s.id) || x.evidence.includes(s.id)));
    if (!st) continue;
    // What an unknown component could write at worst does not contradict the declaration.
    const [writes, taints] = sure && !x.worst_case ? [sure.graph.edges, taintedSure] : [sorted, origin];
    const exposed = uniq(writes.filter(e => e.type === 'writes' && e.to === st.id && taints.has(e.from) && !declaredSrc.has(e.from)).map(e => e.from));
    x.declared = { store: st.id, effect: exposed.length ? 'contradicted' : 'lowered', writers: exposed };
    if (!exposed.length) x.severity = SEVERITY[Math.min(SEVERITY.indexOf(x.severity) + 1, SEVERITY.indexOf('low'))];
  }
  findings.sort((a, b) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(b.severity) || cmp(a.rule, b.rule) || cmp(a.id, b.id));
  const causes: Cause[] = [], causeOf = new Map<string, Cause>(), worst = new Set(findings.filter(f => f.worst_case).map(f => f.id));
  for (const x of findings) {
    const k = `${x.rule}|${x.cause}`;
    let c = causeOf.get(k);
    if (!c) { c = { id: causeId(x.rule, x.cause), rule: x.rule, key: x.cause, severity: x.severity, confidence: x.confidence, basis: x.basis, entities: [], findings: [], ...(x.experimental ? { experimental: true as const } : {}) }; causes.push(c); causeOf.set(k, c); }
    if (SEVERITY.indexOf(x.severity) < SEVERITY.indexOf(c.severity)) c.severity = x.severity;
    if (x.confidence === 'confirmed') c.confidence = 'confirmed';
    if (x.basis === 'detected') c.basis = 'detected';
    c.entities = uniq([...c.entities, ...(x.agent ? [x.agent] : [])]);
    c.findings.push(x.id);
  }
  const onlyTraces = new Set(findings.filter(f => f.traces && f.traces.length === f.worst_case?.length).map(f => f.id));
  for (const c of causes) if (c.findings.every(id => worst.has(id))) { c.worst_case = true; if (c.findings.every(id => onlyTraces.has(id))) c.traces = true; }
  causes.sort((a, b) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(b.severity) || cmp(a.rule, b.rule) || cmp(a.id, b.id));

  const graphNodes: Result['graph']['nodes'] = [
    ...agents.map(a => ({ id: a.id, kind: 'agent' as const, label: a.name, ...(a.parent ? { parent: a.parent } : {}), tainted: origin.has(a.id) })),
    ...stores.map(s => ({ id: s.id, kind: 'store' as const, label: spaceName(s), tainted: origin.has(s.id) })),
    ...grants.filter(g => !ofRoutine(g)).map(g => ({ id: granteeId(g), kind: 'grantee' as const, label: `${g.grantee.kind} ${g.grantee.ref}`, tainted: origin.has(granteeId(g)) })),
    ...(sorted.some(e => e.type === 'egress') ? [{ id: INTERNET, kind: 'egress' as const, label: 'Internet', tainted: false }] : []),
  ];
  // Credentials an agent can read (R7) and accounts several agents act as (R8), as nodes of the graph (phase 6).
  const isAgent = new Set(agents.map(a => a.id)), extra: Edge[] = [];
  for (const x of (snap.secrets ?? []).filter(x => isAgent.has(x.client))) {
    graphNodes.push({ id: x.id, kind: 'secret', label: x.name, tainted: origin.has(x.client) });
    extra.push({ from: x.client, to: x.id, type: 'reaches' });
  }
  for (const i of (snap.identities ?? []).filter(i => i.kind !== 'local-user')) {
    const users = snap.clients.filter(c => c.identity === i.id && isAgent.has(c.id)).map(c => c.id);
    if (users.length < 2) continue;
    graphNodes.push({ id: i.id, kind: 'identity', label: i.label ?? i.id, tainted: false });
    users.forEach(u => extra.push({ from: u, to: i.id, type: 'acts-as' }));
  }
  graphNodes.sort((a, b) => cmp(a.id, b.id));
  const graphEdges = [...sorted, ...extra].sort((a, b) => cmp(key3(a), key3(b)));

  return {
    meta: { engine_version: ENGINE_VERSION, rules_version: rules.version, snapshot_hash: opts.inner ? '' : sha256(canonical(snap)), catalog_hash: hashOf(catalog, () => [...catalog].sort((a, b) => cmp(a.id, b.id))), rules_hash: hashOf(rules, () => (rules.malicious ? { ...rules, malicious: { updated: rules.malicious.updated, source: rules.malicious.source, digest: rules.malicious.digest } } : rules)) },
    agents, possible_agents, graph: { nodes: graphNodes, edges: graphEdges }, findings, causes, not_evaluated, controls, notes,
    summary: Object.fromEntries(SEVERITY.map(s => [s, findings.filter(f => f.severity === s).length])) as Record<Severity, number>,
  };
}
