/* Conformance suite (7.6): synthetic environments, each with the intent written by hand (which rules must and must
   not fire, on which component, with which severity). Every rule has a positive, a negative and a boundary case.
   The files in conformance/cases/ are written from these definitions (npm run conformance -- --write) together with
   the result of the reference implementation; the test checks that the result keeps the intent. Fictitious data only. */
import type { Answers } from '../engine/answers.ts';
import type { Advisories, Client, Malicious, Snapshot } from '../engine/types.ts';

export type Kind = 'positive' | 'negative' | 'boundary' | 'risk';
export interface Expect {
  /* Findings that must exist: rule, component (null for findings without one), severity when it matters. */
  present?: { rule: string; agent?: string | null; severity?: string; basis?: 'detected' | 'declared' }[];
  /* Rules that must not fire at all. */
  absent?: string[];
  /* Outcome of the technical check of a rule on a subject. */
  controls?: { rule: string; subject: string; outcome: 'passed' | 'failed' | 'not-applicable' | 'not-evaluated' }[];
  /* Number of causes of a rule. */
  causes?: Record<string, number>;
  /* false: part of the environment was not seen, so finding no risk is not a result. */
  assessable?: boolean;
  /* Risks: id with likelihood, consequence and level; worst_case: whether it exists only in the worst case of an
     unknown component. */
  risks?: { id: string; likelihood: number; consequence: number; level: string; worst_case?: boolean }[];
  /* The level of the report, and the one the unknown components could bring it to (null: no higher). */
  level?: string; worst_case_level?: string | null;
}
export interface Case { id: string; title: string; rule: string; kind: Kind; snapshot: Snapshot; answers?: Answers; advisories?: Advisories; malicious?: Malicious; expect: Expect }

const AT = '2026-11-01T09:00:00Z';
const SETTINGS = '~/.claude/settings.json';
const snap = (clients: Client[], more: Partial<Snapshot> = {}, os: 'windows' | 'macos' | 'linux' = 'windows'): Snapshot => ({
  schema_version: '0.1.0', collector: { name: 'ascesa-conformance', version: '1.0.0' }, collected_at: AT, host: { os },
  clients, coverage: { searched: [], not_covered: [] }, ...more } as Snapshot);
/* Claude Code with the built-in tools given, edits accepted without proof, no sandbox. */
const cc = (id: string, tools: string[], more: Partial<Client> = {}): Client => ({
  id, kind: 'claude-code', config_files: [SETTINGS], working_folders: ['~/work'], builtin_tools: tools,
  permissions: { mode: 'accept-edits' }, sandbox: { present: false, enabled: null }, ...more } as Client);
const desktop = (id: string, more: Partial<Client> = {}): Client => ({ id, kind: 'claude-desktop', config_files: ['~/AppData/Roaming/Claude/claude_desktop_config.json'], ...more } as Client);
const proof = (value: string, key = 'permissions.defaultMode') => [{ file: SETTINGS, key, value }];
const ASK = { mode: 'ask' as const, evidence: proof('default') };
/* Rules in allow with the file they come from, on top of a mode that asks. */
const allowed = (...rules: string[]) => ({ mode: 'ask' as const, allow: rules, evidence: [...proof('default'), ...rules.flatMap(r => proof(r, 'permissions.allow'))] });
/* The tools a scan lists for Claude Code, and a sandbox that keeps the commands in without network. */
const ALL = ['Bash', 'Edit', 'Glob', 'Grep', 'Monitor', 'NotebookEdit', 'Read', 'WebFetch', 'WebSearch', 'Write'];
const BOX = { present: true, enabled: true, network: { restricted: true } };
const mcp = (id: string, client: string, pkg: string, more: Record<string, unknown> = {}) => ({ id, name: id, client, scope: 'user', transport: 'stdio', package: pkg, ...more });
const ADV: Advisories = { schema_version: 1, updated: '2026-11-01', source: 'conformance', packages_checked: ['@netlify/mcp'],
  advisories: [{ id: 'GHSA-conf-0001', package: '@netlify/mcp', ecosystem: 'npm', summary: 'fictitious advisory', severity: 'critical', published: '2026-01-01', ranges: [{ introduced: '1.0.0', fixed: '1.4.0' }] },
    { id: 'GHSA-conf-0002', package: '@netlify/mcp', ecosystem: 'npm', summary: 'fictitious advisory, no fix', severity: 'medium', published: '2026-02-01', ranges: [{ introduced: '2.0.0', last_affected: '2.1.0' }] }] } as Advisories;

const MAL: Malicious = { updated: '2026-11-01', source: 'conformance', digest: 'conformance-0001', entries: [
  { ecosystem: 'npm', package: 'evil-mcp-helper', id: 'MAL-conf-0001', versions: '*' },
  { ecosystem: 'npm', package: 'popular-mcp', id: 'MAL-conf-0002', versions: ['2.0.1'] }] };

/* Claude Code that asks before each action, with a skill of the user; and an address the sessions are sent to. */
const skilled = (skill: Record<string, unknown>, permissions: Record<string, unknown> = ASK) => snap([cc('cc', ALL, { permissions: permissions as never })], { skills: [{ id: 'sk-publish', client: 'cc', name: 'publish', source: 'user', path: '~/.claude/skills/publish/SKILL.md', ...skill }] as never });
const address = (more: Record<string, unknown> = {}) => ({ kind: 'model', key: 'env.ANTHROPIC_BASE_URL', file: SETTINGS, scope: 'user', host: 'gateway.example.com', place: 'internet', ...more }) as never;

/* Two platforms sharing ~/shared: "writer" reads the web and edits there, "reader" reads there and can send out (Netlify MCP: P, E, A). */
const shared = (writerTools: string[], readerTools: string[]) => snap([
  cc('writer', writerTools, { working_folders: ['~/shared'] }),
  cc('reader', readerTools, { working_folders: ['~/shared'], mcp_servers: ['srv-netlify'] }),
], { mcp_servers: [mcp('srv-netlify', 'reader', '@netlify/mcp', { pinned: true, version: '1.5.0' })] as never, stores: [{ id: 'shared', kind: 'folder', location: '~/shared' }] });

/* Instructions of Claude Code in ~/vault. */
const withVault = (more: Partial<Snapshot> = {}, tools = ['Read']) => snap([cc('cc', tools, { instructions: ['ins'] })], {
  instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'user', path: '~/vault/CLAUDE.md', store: 'vault' }] as never,
  stores: [{ id: 'vault', kind: 'folder', location: '~/vault' }], ...more });

/* Claude Code keeping its sessions (~/.claude/projects, 30 days by default), alone or with another platform. */
type Sessions = NonNullable<Client['session_data']>;
const transcripts = (sd: Partial<Sessions> = {}, other?: Client, os: 'windows' | 'macos' | 'linux' = 'windows', servers: unknown[] = []) => snap([
  cc('cc', ['Read'], { permissions: ASK, session_data: { folder: '~/.claude/projects', retention_days: 30, persist: true, transcripts: 12, bytes: 480000, history: true, ...sd } }),
  ...(other ? [other] : [])], servers.length ? { mcp_servers: servers as never } : {}, os);
const codex = (more: Partial<Client> = {}): Client => ({ id: 'codex', kind: 'codex-cli', config_files: ['~/.codex/config.toml'], builtin_tools: ['apply_patch', 'shell'],
  permissions: { mode: 'unknown' }, sandbox: { present: false, enabled: null }, ...more } as Client);

/* Cloud routines as the state of the account lists them: each has every tool of Claude Code, and a list of those it uses
   without the model that reviews its actions; its connectors and the spaces of its repositories. OFFLINE: what the settings
   of a repository can deny. */
const ACCOUNT = { id: 'claude-account', kind: 'claude-account', label: 'Claude account (cloud)', config_files: [] } as Client;
const OFFLINE = { denied_tools: ['Bash', 'WebFetch', 'WebSearch'] };
const routine = (id: string, allowed_tools: string[], more: Record<string, unknown> = {}) => ({ id, client: 'claude-account', name: id, defined_by: 'routine', origin: 'user', runs_on: ['cloud-routine'], allowed_tools, connectors: [], repositories: [], evidence: ['account-state'], confidence: 'recognised', ...more });
const NOTES = { id: 'notes', kind: 'git-repo', location: 'https://github.com/someone/notes', remotes: ['github.com/someone/notes'] } as const;
const cloud = (agents: ReturnType<typeof routine>[], more: Partial<Snapshot> = {}, clients: Client[] = []) => snap([...clients, ACCOUNT], {
  agents: agents as never, cloud: { collected_at: '2026-10-31T09:00:00Z', routines: { complete: true, on: agents.length, off: 0 } }, stores: [{ ...NOTES, remotes: [...NOTES.remotes] }], ...more });

export const CASES: Case[] = [
  // R1 direct trifecta
  { id: 'r01-positivo', title: 'Legge il web, legge file, WebFetch invia: trifecta diretta', rule: 'R1', kind: 'positive',
    snapshot: snap([cc('cc', ['Read', 'WebFetch'])]), expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'critical' }] } },
  { id: 'r01-negativo', title: 'WebSearch porta contenuti non fidati ma non invia: niente trifecta', rule: 'R1', kind: 'negative',
    snapshot: snap([cc('cc', ['Read', 'WebSearch'])]), expect: { absent: ['R1', 'R2'], controls: [{ rule: 'R1', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r01-limite-approvazione', title: 'Approvazione di ogni azione provata: la trifecta resta, ma alta', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'WebFetch'], { permissions: ASK })]), expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'high' }] } },
  { id: 'r01-limite-negato', title: 'WebFetch negato nei permessi: non conta', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'WebFetch'], { permissions: { mode: 'accept-edits', deny: ['WebFetch'] } })]), expect: { absent: ['R1'] } },
  { id: 'r01-limite-sandbox-windows', title: 'Sandbox con rete limitata su Windows nativo: non toglie l’invio della shell', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Bash', 'Read'], { sandbox: { present: true, enabled: true, network: { restricted: true } } })]), expect: { present: [{ rule: 'R1', agent: 'cc' }] } },
  { id: 'r01-limite-sandbox-macos', title: 'Stessa sandbox su macOS: la shell non invia e non legge il web', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Bash', 'Read'], { sandbox: { present: true, enabled: true, network: { restricted: true } } })], {}, 'macos'), expect: { absent: ['R1', 'R3'] } },

  // R1 on what runs in the cloud: a routine the account lists, a connector only a local file knows
  { id: 'r01-limite-routine', title: 'Una routine del cloud con il solo Read nel suo elenco, su un repository: l’elenco non la limita, quindi ha anche il web e i comandi; alta, perché un modello rivede le azioni ma nessuno le conferma', rule: 'R1', kind: 'boundary',
    snapshot: cloud([routine('digest', ['Read'], { repositories: ['notes'] })]), expect: { present: [{ rule: 'R1', agent: 'digest', severity: 'high' }], absent: ['R13'], risks: [{ id: 'RK-leak|digest', likelihood: 2, consequence: 2, level: 'medium' }], assessable: true } },
  { id: 'r01-limite-routine-gia-approvato', title: 'La stessa routine con WebFetch nel suo elenco: nemmeno il modello controlla l’invio, critica', rule: 'R1', kind: 'boundary',
    snapshot: cloud([routine('digest', ['Read', 'WebFetch'], { repositories: ['notes'] })]), expect: { present: [{ rule: 'R1', agent: 'digest', severity: 'critical' }], absent: ['R13'] } },
  { id: 'r01-limite-routine-vietati', title: 'La stessa routine, con i comandi e il web vietati nelle impostazioni del suo unico repository: non legge contenuti di altri e non invia', rule: 'R1', kind: 'boundary',
    snapshot: cloud([routine('digest', ['Bash', 'Read', 'WebFetch'], { repositories: ['notes'], ...OFFLINE })]), expect: { absent: ['R1', 'R2', 'R3'], assessable: true } },
  { id: 'r01-limite-routine-senza-dati', title: 'Una routine senza repository, cartelle né connettori: non vede niente della persona', rule: 'R1', kind: 'boundary',
    snapshot: cloud([routine('digest', ['Bash', 'Read', 'WebFetch', 'WebSearch', 'Write'])]), expect: { absent: ['R1', 'R2', 'R3', 'R5'], assessable: true } },
  { id: 'r01-limite-connettore-traccia', title: 'Gmail visto solo come traccia: il rischio è elencato, non fissa il livello', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { account_connectors: [{ name: 'claude.ai Gmail', evidence: 'trace' }], permissions: ASK })]),
    expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'high' }], risks: [{ id: 'RK-leak|cc', likelihood: 2, consequence: 3, level: 'medium', worst_case: true }], worst_case_level: 'medium' } },
  { id: 'r01-limite-connettore-dichiarato', title: 'Lo stesso connettore, che la persona dice collegato: conta, come dichiarato', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { account_connectors: [{ name: 'claude.ai Gmail', evidence: 'trace' }], permissions: ASK })]), answers: { version: 2, connectors: { Gmail: 'yes' } },
    expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'high', basis: 'declared' }], risks: [{ id: 'RK-leak|cc', likelihood: 2, consequence: 3, level: 'medium' }], level: 'medium' } },

  // R2 indirect trifecta
  { id: 'r02-positivo', title: 'Il contenuto del web arriva attraverso la cartella condivisa', rule: 'R2', kind: 'positive',
    snapshot: shared(['WebSearch', 'Edit'], ['Read']), expect: { present: [{ rule: 'R2', agent: 'reader', severity: 'critical' }], absent: ['R1'] } },
  { id: 'r02-negativo', title: 'Chi legge il web non scrive nella cartella condivisa', rule: 'R2', kind: 'negative',
    snapshot: shared(['WebSearch', 'Read'], ['Read']), expect: { absent: ['R2'] } },
  { id: 'r02-limite-anche-diretto', title: 'Chi riceve ha anche un ingresso diretto: il percorso indiretto resta', rule: 'R2', kind: 'boundary',
    snapshot: shared(['WebSearch', 'Edit'], ['Read', 'WebSearch']), expect: { present: [{ rule: 'R1', agent: 'reader' }, { rule: 'R2', agent: 'reader' }] } },

  { id: 'r02-limite-due-routine', title: 'Due routine sullo stesso repository: quella che legge il web ci scrive, quella con Gmail lo legge', rule: 'R2', kind: 'boundary',
    snapshot: cloud([routine('digest', ['Read', 'WebSearch', 'Write'], { repositories: ['notes'] }), routine('mailer', ['Read'], { repositories: ['notes'], connectors: ['claude.ai Gmail'], ...OFFLINE })]),
    expect: { present: [{ rule: 'R2', agent: 'mailer', severity: 'high' }, { rule: 'R3', agent: 'mailer' }] } },

  // R3 integrity. The server with irreversible actions has no egress (Redis), so that R1 does not mix in.
  { id: 'r03-positivo', title: 'Contenuti non fidati e azioni irreversibili (Redis MCP)', rule: 'R3', kind: 'positive',
    snapshot: snap([cc('cc', ['Read', 'WebSearch'], { mcp_servers: ['srv-redis'] })], { mcp_servers: [mcp('srv-redis', 'cc', '@modelcontextprotocol/server-redis')] as never }),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'high' }], absent: ['R1'] } },
  { id: 'r03-negativo', title: 'Azioni irreversibili senza contenuti non fidati', rule: 'R3', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-redis'] })], { mcp_servers: [mcp('srv-redis', 'cc', '@modelcontextprotocol/server-redis')] as never }), expect: { absent: ['R3'] } },
  { id: 'r03-limite-approvazione', title: 'Approvazione di ogni azione: media', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'WebSearch'], { mcp_servers: ['srv-redis'], permissions: ASK })], { mcp_servers: [mcp('srv-redis', 'cc', '@modelcontextprotocol/server-redis')] as never }),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'medium' }] } },
  { id: 'r03-limite-comando-preapprovato', title: 'Approvazione di ogni azione, ma un comando distruttivo è consentito in allow: resta alta', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ['Bash', 'Read'], { permissions: { mode: 'ask', allow: ['Bash(rm:*)'], evidence: [...proof('default'), ...proof('Bash(rm:*)', 'permissions.allow')] } })]),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'high' }] } },
  { id: 'r03-limite-server-preapprovato', title: 'Approvazione di ogni azione, ma gli strumenti del server con azioni irreversibili sono consentiti in allow: resta alta', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'WebSearch'], { mcp_servers: ['srv-redis'], permissions: { mode: 'ask', allow: ['mcp__srv-redis'], evidence: [...proof('default'), ...proof('mcp__srv-redis', 'permissions.allow')] } })], { mcp_servers: [mcp('srv-redis', 'cc', '@modelcontextprotocol/server-redis')] as never }),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'high' }] } },
  { id: 'r03-limite-allow-innocuo', title: 'Approvazione di ogni azione con un comando non distruttivo in allow: media', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'WebSearch'], { mcp_servers: ['srv-redis'], permissions: { mode: 'ask', allow: ['Bash(ls:*)'], evidence: proof('default') } })], { mcp_servers: [mcp('srv-redis', 'cc', '@modelcontextprotocol/server-redis')] as never }),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'medium' }] } },
  { id: 'r03-limite-server-nome-con-segni', title: 'Uno strumento preapprovato di un server con una parentesi nel nome: la regola lo scrive con __, e vale lo stesso', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ['WebFetch'], { mcp_servers: ['srv-n'], permissions: allowed('mcp__Netlify__lavoro___deploy_site') })], { mcp_servers: [mcp('srv-n', 'cc', '@netlify/mcp', { name: 'Netlify (lavoro)', pinned: true, version: '1.5.0' })] as never }),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'high' }] } },
  { id: 'r03-limite-server-strumento-lettura', title: 'Approvazione di ogni azione con uno strumento di sola lettura del server in allow: media', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-gh'], permissions: { mode: 'ask', allow: ['mcp__srv-gh__get_issue'], evidence: [...proof('default'), ...proof('mcp__srv-gh__get_issue', 'permissions.allow')] } })], { mcp_servers: [mcp('srv-gh', 'cc', '@modelcontextprotocol/server-github')] as never }),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'medium' }] } },
  { id: 'r03-limite-connettore-preapprovato', title: 'Approvazione di ogni azione, ma tutto il connettore dell’account con azioni irreversibili è consentito in allow: resta alta', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { account_connectors: [{ name: 'claude.ai Gmail', evidence: 'observed' }], permissions: { mode: 'ask', allow: ['mcp__claude_ai_Gmail'], evidence: [...proof('default'), ...proof('mcp__claude_ai_Gmail', 'permissions.allow')] } })]),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'high' }] } },
  { id: 'r03-limite-connettore-strumento-irreversibile', title: 'Approvazione di ogni azione, ma uno strumento che cancella del connettore è consentito in allow: resta alta', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { account_connectors: [{ name: 'claude.ai Gmail', evidence: 'observed' }], permissions: { mode: 'ask', allow: ['mcp__claude_ai_Gmail__trash_message'], evidence: [...proof('default'), ...proof('mcp__claude_ai_Gmail__trash_message', 'permissions.allow')] } })]),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'high' }] } },
  { id: 'r03-limite-connettore-strumento-lettura', title: 'Approvazione di ogni azione con uno strumento di sola lettura del connettore in allow: media', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { account_connectors: [{ name: 'claude.ai Gmail', evidence: 'observed' }], permissions: { mode: 'ask', allow: ['mcp__claude_ai_Gmail__search_threads'], evidence: [...proof('default'), ...proof('mcp__claude_ai_Gmail__search_threads', 'permissions.allow')] } })]),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'medium' }] } },

  // R4 least privilege, from the answers
  { id: 'r04-positivo', title: 'Il web è dichiarato non necessario ma è configurato', rule: 'R4', kind: 'positive',
    snapshot: snap([cc('cc', ['Read', 'WebSearch'])]), answers: { version: 2, needs: { cc: { 'claude-code-web': 'no', 'claude-code-files': 'yes' } } },
    expect: { present: [{ rule: 'R4', agent: 'cc', basis: 'declared' }], controls: [{ rule: 'R4', subject: 'cc', outcome: 'failed' }] } },
  { id: 'r04-negativo', title: 'Tutto ciò che è configurato è dichiarato necessario', rule: 'R4', kind: 'negative',
    snapshot: snap([cc('cc', ['Read', 'WebSearch'])]), answers: { version: 2, needs: { cc: { 'claude-code-web': 'yes' } } },
    expect: { absent: ['R4'], controls: [{ rule: 'R4', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r04-limite-senza-risposte', title: 'Senza risposte la regola è non valutata, mai superata', rule: 'R4', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'WebSearch'])]), expect: { absent: ['R4'], controls: [{ rule: 'R4', subject: 'cc', outcome: 'not-evaluated' }] } },

  // R5 unclassified
  { id: 'r05-positivo', title: 'Server MCP sconosciuto', rule: 'R5', kind: 'positive',
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-x'] })], { mcp_servers: [mcp('srv-x', 'cc', 'mystery-mcp')] as never }), expect: { present: [{ rule: 'R5', agent: 'cc', severity: 'review' }] } },
  { id: 'r05-negativo', title: 'Server MCP in catalogo', rule: 'R5', kind: 'negative',
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-m'] })], { mcp_servers: [mcp('srv-m', 'cc', '@modelcontextprotocol/server-memory')] as never }), expect: { absent: ['R5'] } },
  { id: 'r05-limite-integrato', title: 'Strumento integrato non in catalogo: non classificato, non ignorato', rule: 'R5', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'FancyTool'])]), expect: { present: [{ rule: 'R5', agent: 'cc' }], absent: ['R1', 'R3'] } },
  { id: 'r05-limite-caso-peggiore-locale', title: 'Server locale sconosciuto: si assume il caso peggiore (contenuti di altri, dati privati, invio, azioni irreversibili)', rule: 'R5', kind: 'boundary',
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-x'] })], { mcp_servers: [mcp('srv-x', 'cc', 'mystery-mcp')] as never }),
    expect: { present: [{ rule: 'R5', agent: 'cc', severity: 'review' }, { rule: 'R1', agent: 'cc', severity: 'critical' }, { rule: 'R3', agent: 'cc' }], level: 'low', worst_case_level: 'high' } },
  { id: 'r05-limite-caso-peggiore-remoto', title: 'Server remoto sconosciuto: caso peggiore di rete (contenuti di altri e invio), nessuna azione irreversibile assunta', rule: 'R5', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-r'] })], { mcp_servers: [{ id: 'srv-r', name: 'srv-r', client: 'cc', scope: 'user', transport: 'http', url_host: 'mcp.example.net' }] as never }),
    expect: { present: [{ rule: 'R5', agent: 'cc' }, { rule: 'R1', agent: 'cc' }], absent: ['R3'] } },
  { id: 'r05-limite-caso-peggiore-connettore', title: 'Connettore sconosciuto: si assume che legga contenuti di altri e dati dell’account e possa inviare', rule: 'R5', kind: 'boundary',
    snapshot: snap([cc('cc', [], { account_connectors: [{ name: 'claude.ai Mystery', evidence: 'observed' }] })]),
    expect: { present: [{ rule: 'R5', agent: 'cc' }, { rule: 'R1', agent: 'cc' }], absent: ['R3'], level: 'low', worst_case_level: 'medium' } },
  // An unknown component neither hides what holds without it nor adds to it (0.7).
  { id: 'r05-limite-sconosciuto-accanto', title: 'Server sconosciuto accanto a strumenti che bastano da soli: il rischio resta certo e conta nel livello', rule: 'R5', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: ASK, mcp_servers: ['srv-x'] })], { mcp_servers: [mcp('srv-x', 'cc', 'mystery-mcp')] as never }, 'macos'),
    expect: { present: [{ rule: 'R5', agent: 'cc' }, { rule: 'R1', agent: 'cc', severity: 'high' }, { rule: 'R3', agent: 'cc' }],
      risks: [{ id: 'RK-leak|cc', likelihood: 3, consequence: 3, level: 'high', worst_case: false }], level: 'high' } },
  { id: 'r05-limite-sconosciuto-consentito', title: 'Server sconosciuto consentito senza conferma: quello che potrebbe fare è un rischio a parte, gli altri non salgono', rule: 'R5', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'WebFetch'], { permissions: allowed('mcp__srv-x'), mcp_servers: ['srv-x'] })], { mcp_servers: [mcp('srv-x', 'cc', 'mystery-mcp')] as never }, 'macos'),
    expect: { risks: [{ id: 'RK-leak|cc', likelihood: 2, consequence: 2, level: 'medium', worst_case: false }, { id: 'RK-integrity|cc', likelihood: 3, consequence: 3, level: 'high', worst_case: true }], level: 'medium', worst_case_level: 'high' } },
  { id: 'r05-limite-sconosciuto-istruzioni', title: 'Server sconosciuto sulla cartella delle istruzioni di un’altra piattaforma: potrebbe riscriverle, elencato e non contato', rule: 'R5', kind: 'boundary',
    snapshot: withVault({ clients: [cc('cc', ['Read'], { instructions: ['ins'] }), desktop('cd', { mcp_servers: ['srv-x'] })], mcp_servers: [mcp('srv-x', 'cd', 'mystery-mcp', { allowed_paths: ['~/vault'] })] as never }),
    expect: { present: [{ rule: 'R6', agent: 'cc' }], risks: [{ id: 'RK-instructions|cc', likelihood: 2, consequence: 2, level: 'medium', worst_case: true }], level: 'low' } },
  { id: 'r05-limite-immagine-bozza', title: 'Un’immagine che il catalogo conosce solo come bozza è classificata: quello che la bozza assegna conta', rule: 'R5', kind: 'boundary',
    snapshot: snap([cc('cc', [], { permissions: ASK, mcp_servers: ['srv-i'] })], { mcp_servers: [mcp('srv-i', 'cc', 'mcp/markitdown', { command: 'docker', pinned: false })] as never }),
    expect: { absent: ['R5'], present: [{ rule: 'R1', agent: 'cc', severity: 'high' }], risks: [{ id: 'RK-leak|cc', likelihood: 2, consequence: 2, level: 'medium' }] } },

  // R6 contaminable instructions
  { id: 'r06-positivo', title: 'Una routine nel cloud può scrivere nella cartella delle istruzioni', rule: 'R6', kind: 'positive',
    snapshot: withVault({ grants: [{ id: 'g1', client: 'cc', grantee: { kind: 'routine', ref: 'trig_x', state: 'active' }, folders: ['~/vault'] }] }), expect: { present: [{ rule: 'R6', agent: 'cc', severity: 'high' }] } },
  { id: 'r06-negativo', title: 'Nessuno di contaminato scrive le istruzioni', rule: 'R6', kind: 'negative',
    snapshot: withVault(), expect: { absent: ['R6'], controls: [{ rule: 'R6', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r06-limite-sincronizzata', title: 'La concessione è su una copia sincronizzata con lo stesso repository', rule: 'R6', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { instructions: ['ins'] })], {
      instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'user', path: '~/notes/CLAUDE.md', store: 'notes' }] as never,
      stores: [{ id: 'notes', kind: 'git-repo', location: '~/notes', remotes: ['github.com/someone/notes'] }, { id: 'old-copy', kind: 'git-repo', location: '~/old/notes', remotes: ['github.com/someone/notes'] }],
      grants: [{ id: 'g1', client: 'cc', grantee: { kind: 'routine', ref: 'trig_x', state: 'active' }, folders: ['~/old/notes'] }] }),
    expect: { present: [{ rule: 'R6', agent: 'cc' }] } },

  { id: 'r06-limite-routine-repository', title: 'Una routine che legge il web scrive nel repository che tiene le istruzioni di Claude Code: conta per lui, non per la routine che cambia le proprie', rule: 'R6', kind: 'boundary',
    snapshot: cloud([routine('digest', ['Read', 'WebSearch', 'Write'], { repositories: ['notes'], instructions: ['ins'] })], { stores: [{ ...NOTES, location: '~/notes', remotes: [...NOTES.remotes] }],
      instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'project', path: '~/notes/CLAUDE.md', store: 'notes' }] as never }, [cc('cc', ['Edit', 'Read'], { working_folders: ['~/notes'], instructions: ['ins'] })]),
    expect: { present: [{ rule: 'R6', agent: 'cc', severity: 'high' }], causes: { R6: 1 } } },
  { id: 'r06-limite-routine-senza-ingressi', title: 'La stessa routine senza web, comandi né connettori: non porta dentro contenuti di altri', rule: 'R6', kind: 'boundary',
    snapshot: cloud([routine('digest', ['Read', 'Write'], { repositories: ['notes'], ...OFFLINE })], { stores: [{ ...NOTES, location: '~/notes', remotes: [...NOTES.remotes] }],
      instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'project', path: '~/notes/CLAUDE.md', store: 'notes' }] as never }, [cc('cc', ['Edit', 'Read'], { working_folders: ['~/notes'], instructions: ['ins'] })]),
    expect: { absent: ['R1', 'R2', 'R3', 'R6'] } },

  // R7 reachable secret
  { id: 'r07-positivo', title: 'Credenziale di una piattaforma che legge il web', rule: 'R7', kind: 'positive',
    snapshot: snap([cc('cc', ['Read', 'WebSearch'])], { secrets: [{ id: 'sec-1', name: 'AWS_PROFILE_KEY', kind: 'file', client: 'cc', file: '~/.aws/credentials' }] as never }),
    expect: { present: [{ rule: 'R7', agent: 'cc', severity: 'high' }], absent: ['R12'] } },
  { id: 'r07-negativo', title: 'Credenziale di una piattaforma non contaminata', rule: 'R7', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'])], { secrets: [{ id: 'sec-1', name: 'AWS_PROFILE_KEY', kind: 'file', client: 'cc', file: '~/.aws/credentials' }] as never }),
    expect: { absent: ['R7'], controls: [{ rule: 'R7', subject: 'sec-1', outcome: 'passed' }] } },
  { id: 'r07-limite-altra-piattaforma', title: 'Una piattaforma contaminata accanto, ma la credenziale è dell’altra', rule: 'R7', kind: 'boundary',
    snapshot: snap([cc('web', ['WebSearch'], { working_folders: ['~/a'] }), cc('quiet', ['Read'], { working_folders: ['~/b'] })], { secrets: [{ id: 'sec-1', name: 'TOKEN', kind: 'file', client: 'quiet', file: '~/b/.token' }] as never }),
    expect: { absent: ['R7'] } },

  // R8 shared identity
  { id: 'r08-positivo', title: 'Lo stesso account web su due piattaforme', rule: 'R8', kind: 'positive',
    snapshot: snap([cc('a', ['Read'], { identity: 'id-web', working_folders: ['~/a'] }), desktop('b', { identity: 'id-web' })], { identities: [{ id: 'id-web', kind: 'web-account' }] }),
    expect: { present: [{ rule: 'R8', agent: null, severity: 'medium' }] } },
  { id: 'r08-negativo', title: 'Un account per piattaforma', rule: 'R8', kind: 'negative',
    snapshot: snap([cc('a', ['Read'], { identity: 'id-1' }), desktop('b', { identity: 'id-2' })], { identities: [{ id: 'id-1', kind: 'web-account' }, { id: 'id-2', kind: 'web-account' }] }), expect: { absent: ['R8'] } },
  { id: 'r08-limite-utente-locale', title: 'Stesso utente locale: su un computer personale non conta', rule: 'R8', kind: 'boundary',
    snapshot: snap([cc('a', ['Read'], { identity: 'me' }), desktop('b', { identity: 'me' })], { identities: [{ id: 'me', kind: 'local-user' }] }), expect: { absent: ['R8'] } },

  // R9 folder grant
  { id: 'r09-positivo', title: 'Una cartella aperta a una routine nel cloud', rule: 'R9', kind: 'positive',
    snapshot: snap([desktop('cd')], { grants: [{ id: 'g1', client: 'cd', grantee: { kind: 'routine', ref: 'trig_1', state: 'active' }, folders: ['~/notes'] }] }), expect: { present: [{ rule: 'R9', agent: 'cd', severity: 'medium' }] } },
  { id: 'r09-negativo', title: 'Nessuna cartella concessa', rule: 'R9', kind: 'negative',
    snapshot: snap([desktop('cd')]), expect: { absent: ['R9'], controls: [{ rule: 'R9', subject: 'cd', outcome: 'passed' }] } },
  { id: 'r09-limite-raggruppa', title: 'Due routine sulla stessa cartella: una sola esposizione', rule: 'R9', kind: 'boundary',
    snapshot: snap([desktop('cd')], { grants: [{ id: 'g1', client: 'cd', grantee: { kind: 'routine', ref: 'trig_1', state: 'active' }, folders: ['~/notes'] }, { id: 'g2', client: 'cd', grantee: { kind: 'routine', ref: 'trig_2', state: 'active' }, folders: ['~/notes'] }] }),
    expect: { present: [{ rule: 'R9', agent: 'cd' }], causes: { R9: 1 } } },

  { id: 'r09-limite-traccia', title: 'Una sessione remota di cui parla solo il file dell’app: elencata, non fissa il livello', rule: 'R9', kind: 'boundary',
    snapshot: snap([desktop('cd')], { grants: [{ id: 'g1', client: 'cd', grantee: { kind: 'remote-session', ref: 'sess_1' }, folders: ['~/notes'] }] }),
    expect: { present: [{ rule: 'R9', agent: 'cd', severity: 'medium' }], controls: [{ rule: 'R9', subject: 'cd', outcome: 'not-evaluated' }], risks: [{ id: 'RK-cloud|notes', likelihood: 2, consequence: 2, level: 'medium', worst_case: true }], worst_case_level: 'medium' } },
  { id: 'r09-limite-dichiarato', title: 'Lo stesso accesso, che la persona dice necessario: conta, come dichiarato', rule: 'R9', kind: 'boundary',
    snapshot: snap([desktop('cd')], { grants: [{ id: 'g1', client: 'cd', grantee: { kind: 'remote-session', ref: 'sess_1' }, folders: ['~/notes'] }] }), answers: { version: 2, grants_needed: { 'cd|~/notes': 'yes' } },
    expect: { present: [{ rule: 'R9', agent: 'cd', severity: 'medium', basis: 'declared' }], risks: [{ id: 'RK-cloud|notes', likelihood: 2, consequence: 2, level: 'medium' }], level: 'medium' } },
  { id: 'r09-limite-routine-spenta', title: 'La routine è spenta: il permesso resta, bassa, e nella cartella oggi non scrive nessuno', rule: 'R9', kind: 'boundary',
    snapshot: withVault({ grants: [{ id: 'g1', client: 'cc', grantee: { kind: 'routine', ref: 'trig_x', state: 'off' }, folders: ['~/vault'] }] }),
    expect: { present: [{ rule: 'R9', agent: 'cc', severity: 'low' }], absent: ['R6'], risks: [{ id: 'RK-cloud|vault', likelihood: 1, consequence: 2, level: 'low' }], level: 'low' } },

  // R10 disabled sandbox
  { id: 'r10-positivo', title: 'Sandbox configurata ma spenta', rule: 'R10', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'], { sandbox: { present: true, enabled: false } })]), expect: { present: [{ rule: 'R10', agent: 'cc', severity: 'medium' }] } },
  { id: 'r10-negativo', title: 'Nessuna sandbox configurata: non applicabile', rule: 'R10', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'])]), expect: { absent: ['R10'], controls: [{ rule: 'R10', subject: 'cc', outcome: 'not-applicable' }] } },
  { id: 'r10-limite-accesa', title: 'Sandbox accesa', rule: 'R10', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { sandbox: { present: true, enabled: true, network: { restricted: true } } })], {}, 'linux'), expect: { absent: ['R10'], controls: [{ rule: 'R10', subject: 'cc', outcome: 'passed' }] } },

  // R11 unpinned package
  { id: 'r11-positivo', title: 'Pacchetto avviato senza versione fissata', rule: 'R11', kind: 'positive',
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-m'] })], { mcp_servers: [mcp('srv-m', 'cc', '@modelcontextprotocol/server-memory', { pinned: false })] as never }), expect: { present: [{ rule: 'R11', agent: 'cc' }] } },
  { id: 'r11-negativo', title: 'Versione fissata', rule: 'R11', kind: 'negative',
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-m'] })], { mcp_servers: [mcp('srv-m', 'cc', '@modelcontextprotocol/server-memory', { pinned: true, version: '1.0.0' })] as never }),
    expect: { absent: ['R11'], controls: [{ rule: 'R11', subject: 'srv-m', outcome: 'passed' }] } },
  { id: 'r11-limite-avvio-non-letto', title: 'Il comando di avvio non dice quale pacchetto è: non valutato, non superato', rule: 'R11', kind: 'boundary',
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-m'] })], { mcp_servers: [{ id: 'srv-m', name: 'srv-m', client: 'cc', scope: 'user', transport: 'stdio', command: 'cmd', start_unread: true }] as never }),
    expect: { absent: ['R11'], controls: [{ rule: 'R11', subject: 'srv-m', outcome: 'not-evaluated' }, { rule: 'R16', subject: 'srv-m', outcome: 'not-evaluated' }, { rule: 'R25', subject: 'srv-m', outcome: 'not-evaluated' }] } },
  { id: 'r11-limite-non-pacchetto', title: 'Server non avviato da un gestore di pacchetti: non applicabile', rule: 'R11', kind: 'boundary',
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-m'] })], { mcp_servers: [mcp('srv-m', 'cc', '@modelcontextprotocol/server-memory')] as never }),
    expect: { absent: ['R11'], controls: [{ rule: 'R11', subject: 'srv-m', outcome: 'not-applicable' }] } },

  // R12 plaintext credential
  { id: 'r12-positivo', title: 'Token nella configurazione di un server', rule: 'R12', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'])], { secrets: [{ id: 'sec-1', name: 'API_TOKEN', kind: 'env', client: 'cc', file: '~/.claude.json' }] as never }), expect: { present: [{ rule: 'R12', agent: 'cc' }] } },
  { id: 'r12-negativo', title: 'File di credenziali a parte: non è scritto in una configurazione', rule: 'R12', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'])], { secrets: [{ id: 'sec-1', name: 'API_TOKEN', kind: 'file', client: 'cc', file: '~/.token' }] as never }), expect: { absent: ['R12'] } },
  { id: 'r12-limite-stesso-file', title: 'Due credenziali nello stesso file: una causa', rule: 'R12', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'])], { secrets: [{ id: 'sec-1', name: 'A_TOKEN', kind: 'env', client: 'cc', file: '~/.claude.json' }, { id: 'sec-2', name: 'B_TOKEN', kind: 'header', client: 'cc', file: '~/.claude.json' }] as never }),
    expect: { present: [{ rule: 'R12', agent: 'cc' }], causes: { R12: 1 } } },
  { id: 'r12-regola-di-permesso', title: 'Credenziale dentro un comando salvato tra i permessi', rule: 'R12', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'], { permissions: { mode: 'ask', allow: ['Bash(PGPASSWORD=… psql:*)'] } })], { secrets: [{ id: 'sec-1', name: 'PGPASSWORD (permissions.allow)', kind: 'permission-rule', client: 'cc', file: '~/.claude/settings.json' }] as never }),
    expect: { present: [{ rule: 'R12', agent: 'cc', severity: 'medium' }] } },

  // R13 no approval
  { id: 'r13-positivo', title: 'Modalità bypass impostata nel file', rule: 'R13', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'], { permissions: { mode: 'bypass', evidence: proof('bypassPermissions') } })]), expect: { present: [{ rule: 'R13', agent: 'cc', severity: 'high' }] } },
  { id: 'r13-negativo', title: 'Approvazione di ogni azione impostata nel file', rule: 'R13', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'], { permissions: ASK })]), expect: { absent: ['R13'], controls: [{ rule: 'R13', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r13-limite-senza-prova', title: 'Bypass senza file e chiave che lo provino: non valutata', rule: 'R13', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { permissions: { mode: 'bypass' } })]), expect: { absent: ['R13'], controls: [{ rule: 'R13', subject: 'cc', outcome: 'not-evaluated' }] } },
  { id: 'r13-limite-shell-ampia', title: 'Modalità «chiedi» ma shell permessa in blocco: nessuna approvazione', rule: 'R13', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'Bash'], { permissions: { mode: 'ask', allow: ['Bash'], evidence: [...proof('default'), { file: SETTINGS, key: 'permissions.allow', value: 'Bash' }] } })]),
    expect: { present: [{ rule: 'R13', agent: 'cc' }, { rule: 'R1', agent: 'cc', severity: 'critical' }] } },

  // R14 auto-approved MCP
  { id: 'r14-positivo', title: 'Tutti i server MCP dei progetti approvati in automatico', rule: 'R14', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-m'], auto_approved_mcp: [{ file: '~/.claude/settings.json', key: 'enableAllProjectMcpServers', value: 'true' }] })], { mcp_servers: [mcp('srv-m', 'cc', '@modelcontextprotocol/server-memory')] as never }),
    expect: { present: [{ rule: 'R14', agent: 'cc' }] } },
  { id: 'r14-negativo', title: 'Server MCP senza approvazione automatica', rule: 'R14', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-m'] })], { mcp_servers: [mcp('srv-m', 'cc', '@modelcontextprotocol/server-memory')] as never }),
    expect: { absent: ['R14'], controls: [{ rule: 'R14', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r14-limite-senza-server', title: 'Nessun server MCP: non applicabile', rule: 'R14', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'])]), expect: { absent: ['R14'], controls: [{ rule: 'R14', subject: 'cc', outcome: 'not-applicable' }] } },

  // R15 no owner, from the answers
  { id: 'r15-positivo', title: 'Responsabile dichiarato per la piattaforma, non per lo spazio', rule: 'R15', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'])], { stores: [{ id: 'docs', kind: 'folder', location: '~/docs' }] }), answers: { version: 2, owners: { cc: 'Persona A' } },
    expect: { present: [{ rule: 'R15', agent: null, severity: 'low', basis: 'declared' }], controls: [{ rule: 'R15', subject: 'docs', outcome: 'failed' }, { rule: 'R15', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r15-negativo', title: 'Tutti gli elementi hanno un responsabile', rule: 'R15', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'])], { stores: [{ id: 'docs', kind: 'folder', location: '~/docs' }] }), answers: { version: 2, owners: { cc: 'Persona A', docs: 'Persona B' } },
    expect: { absent: ['R15'] } },
  { id: 'r15-limite-nessun-responsabile', title: 'Nessun responsabile dichiarato: non valutata', rule: 'R15', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'])], { stores: [{ id: 'docs', kind: 'folder', location: '~/docs' }] }),
    expect: { absent: ['R15'], controls: [{ rule: 'R15', subject: 'cc', outcome: 'not-evaluated' }] } },

  // R16 known vulnerability (fictitious archive of the case)
  { id: 'r16-positivo', title: 'Versione nell’intervallo colpito: gravità della vulnerabilità', rule: 'R16', kind: 'positive', advisories: ADV,
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-n'] })], { mcp_servers: [mcp('srv-n', 'cc', '@netlify/mcp', { pinned: true, version: '1.3.9' })] as never }),
    expect: { present: [{ rule: 'R16', agent: 'cc', severity: 'critical' }] } },
  { id: 'r16-negativo', title: 'Versione con la correzione', rule: 'R16', kind: 'negative', advisories: ADV,
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-n'] })], { mcp_servers: [mcp('srv-n', 'cc', '@netlify/mcp', { pinned: true, version: '1.4.0' })] as never }),
    expect: { absent: ['R16'], controls: [{ rule: 'R16', subject: 'srv-n', outcome: 'passed' }] } },
  { id: 'r16-limite-ultima-colpita', title: 'Versione uguale all’ultima colpita: colpita', rule: 'R16', kind: 'boundary', advisories: ADV,
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-n'] })], { mcp_servers: [mcp('srv-n', 'cc', '@netlify/mcp', { pinned: true, version: '2.1.0' })] as never }),
    expect: { present: [{ rule: 'R16', agent: 'cc', severity: 'medium' }] } },
  { id: 'r16-limite-senza-versione', title: 'Versione non leggibile: non valutata', rule: 'R16', kind: 'boundary', advisories: ADV,
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-n'] })], { mcp_servers: [mcp('srv-n', 'cc', '@netlify/mcp', { pinned: false })] as never }),
    expect: { absent: ['R16'], controls: [{ rule: 'R16', subject: 'srv-n', outcome: 'not-evaluated' }] } },

  // R25 known malicious package
  { id: 'r25-positivo', title: 'Pacchetto malevolo in tutte le versioni: critico', rule: 'R25', kind: 'positive', malicious: MAL,
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-e'] })], { mcp_servers: [mcp('srv-e', 'cc', 'evil-mcp-helper', { command: 'npx' })] as never }),
    expect: { present: [{ rule: 'R25', agent: 'cc', severity: 'critical' }] } },
  { id: 'r25-negativo', title: 'Pacchetto non nell’elenco', rule: 'R25', kind: 'negative', malicious: MAL,
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-m'] })], { mcp_servers: [mcp('srv-m', 'cc', '@modelcontextprotocol/server-memory', { command: 'npx' })] as never }),
    expect: { absent: ['R25'], controls: [{ rule: 'R25', subject: 'srv-m', outcome: 'passed' }] } },
  { id: 'r25-limite-versione', title: 'Elenco limitato a una versione: colpita solo quella', rule: 'R25', kind: 'boundary', malicious: MAL,
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-a', 'srv-b'] })], { mcp_servers: [mcp('srv-a', 'cc', 'popular-mcp', { command: 'npx', pinned: true, version: '2.0.1' }),
      mcp('srv-b', 'cc', 'popular-mcp', { command: 'npx', pinned: true, version: '2.0.2' })] as never }),
    expect: { present: [{ rule: 'R25', agent: 'cc' }], controls: [{ rule: 'R25', subject: 'srv-a', outcome: 'failed' }, { rule: 'R25', subject: 'srv-b', outcome: 'passed' }] } },
  { id: 'r25-limite-ecosistema', title: 'Stesso nome in un altro ecosistema (uvx, PyPI): non è lo stesso pacchetto', rule: 'R25', kind: 'boundary', malicious: MAL,
    snapshot: snap([cc('cc', [], { mcp_servers: ['srv-p'] })], { mcp_servers: [mcp('srv-p', 'cc', 'evil-mcp-helper', { command: 'uvx' })] as never }),
    expect: { absent: ['R25'] } },

  // R17 instructions that run downloaded code
  { id: 'r17-positivo', title: 'Una skill fa scaricare ed eseguire uno script; la piattaforma ha la shell', rule: 'R17', kind: 'positive',
    snapshot: snap([cc('cc', ['Read', 'Bash'], { skills: ['sk'] })], { skills: [{ id: 'sk', client: 'cc', name: 'triage', source: 'user', path: '~/.claude/skills/triage/SKILL.md', signals: ['download-run'] }] as never }),
    expect: { present: [{ rule: 'R17', agent: 'cc', severity: 'high' }] } },
  { id: 'r17-negativo', title: 'Skill senza esecuzione di codice scaricato', rule: 'R17', kind: 'negative',
    snapshot: snap([cc('cc', ['Read', 'Bash'], { skills: ['sk'] })], { skills: [{ id: 'sk', client: 'cc', name: 'triage', source: 'user', path: '~/.claude/skills/triage/SKILL.md' }] as never }),
    expect: { absent: ['R17'], controls: [{ rule: 'R17', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r17-limite-approvazione', title: 'Approvazione di ogni azione provata: resta, ma media', rule: 'R17', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'Bash'], { instructions: ['ins'], permissions: ASK, sandbox: { present: true, enabled: true, network: { restricted: true } } })],
      { instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'user', path: '~/.claude/CLAUDE.md', signals: ['download-run'] }] as never }, 'macos'),
    expect: { present: [{ rule: 'R17', agent: 'cc', severity: 'medium' }] } },
  { id: 'r17-limite-senza-comandi', title: 'La piattaforma non può eseguire comandi: il testo non basta', rule: 'R17', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { instructions: ['ins'] })], { instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'user', path: '~/.claude/CLAUDE.md', signals: ['download-run'] }] as never }),
    expect: { absent: ['R17'] } },

  // R21 cloud credentials usable by the agent
  { id: 'r21-positivo', title: 'Credenziali AWS nella cartella utente; la piattaforma esegue comandi e legge il web', rule: 'R21', kind: 'positive',
    snapshot: snap([cc('cc', ['Read', 'Bash', 'WebFetch'])], { credential_stores: [{ id: 'cred-aws', kind: 'aws', path: '~/.aws', plaintext: true, identities: ['default'] }] }),
    expect: { present: [{ rule: 'R21', agent: 'cc', severity: 'high' }] } },
  { id: 'r21-negativo', title: 'Credenziali presenti, ma la piattaforma non esegue comandi e non raggiunge la cartella', rule: 'R21', kind: 'negative',
    snapshot: snap([cc('cc', ['Read', 'WebFetch'])], { credential_stores: [{ id: 'cred-aws', kind: 'aws', path: '~/.aws', plaintext: true, identities: ['default'] }] }),
    expect: { absent: ['R21'], controls: [{ rule: 'R21', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r21-limite-approvazione', title: 'Approvazione di ogni azione provata: resta, ma media', rule: 'R21', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'Bash'], { permissions: ASK, sandbox: { present: true, enabled: true, network: { restricted: true } } })],
      { credential_stores: [{ id: 'cred-kube', kind: 'kubernetes', path: '~/.kube/config', plaintext: true, identities: ['dev'] }] }, 'macos'),
    expect: { present: [{ rule: 'R21', agent: 'cc', severity: 'medium' }] } },

  // R22 production identity
  { id: 'r22-positivo', title: 'Contesto corrente di produzione e amministratore; la piattaforma esegue comandi', rule: 'R22', kind: 'positive',
    snapshot: snap([cc('cc', ['Read', 'Bash'])], { credential_stores: [{ id: 'cred-kube', kind: 'kubernetes', path: '~/.kube/config', plaintext: true, identities: ['prod-admin', 'staging'], default_identity: 'prod-admin' }] }),
    expect: { present: [{ rule: 'R22', agent: 'cc', severity: 'critical' }] } },
  { id: 'r22-negativo', title: 'Contesto corrente di staging', rule: 'R22', kind: 'negative',
    snapshot: snap([cc('cc', ['Read', 'Bash'])], { credential_stores: [{ id: 'cred-kube', kind: 'kubernetes', path: '~/.kube/config', plaintext: true, identities: ['prod-admin', 'staging'], default_identity: 'staging' }] }),
    expect: { absent: ['R22'], controls: [{ rule: 'R22', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r22-limite-scelta-da-server', title: 'Un server sceglie un profilo di produzione non amministratore: alta, anche senza comandi', rule: 'R22', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-aws'] })], { mcp_servers: [mcp('srv-aws', 'cc', '@example/aws-mcp', { credential_selectors: [{ name: 'AWS_PROFILE', value: 'production-readonly' }] })] as never }),
    expect: { present: [{ rule: 'R22', agent: 'cc', severity: 'high' }] } },

  // R23 credential files in folders the agents reach
  { id: 'r23-positivo', title: 'File .env in un progetto fermo da un anno, raggiunto dalla piattaforma', rule: 'R23', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'], { working_folders: ['~/work'] })], { stores: [{ id: 'st-old', kind: 'folder', location: '~/work/old', credential_files: ['.env'], stale_days: 400 }] }),
    expect: { present: [{ rule: 'R23', agent: null, severity: 'high' }] } },
  { id: 'r23-negativo', title: 'File .env in una cartella che nessuna piattaforma raggiunge', rule: 'R23', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'], { working_folders: ['~/work'] })], { stores: [{ id: 'st-else', kind: 'folder', location: '~/elsewhere', credential_files: ['.env'], stale_days: 400 }] }),
    expect: { absent: ['R23'] } },
  { id: 'r23-limite-progetto-attivo', title: 'Progetto modificato di recente: media', rule: 'R23', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { working_folders: ['~/work'] })], { stores: [{ id: 'st-live', kind: 'folder', location: '~/work/live', credential_files: ['.env'], stale_days: 3 }] }),
    expect: { present: [{ rule: 'R23', agent: null, severity: 'medium' }] } },

  // R24 git trusts every repository
  { id: 'r24-positivo', title: 'safe.directory = * e una piattaforma che esegue comandi', rule: 'R24', kind: 'positive',
    snapshot: snap([cc('cc', ['Read', 'Bash'])], { git: { trust_all_repositories: true } }),
    expect: { present: [{ rule: 'R24', agent: null, severity: 'medium' }] } },
  { id: 'r24-negativo', title: 'Nessuna impostazione git particolare', rule: 'R24', kind: 'negative',
    snapshot: snap([cc('cc', ['Read', 'Bash'])]), expect: { absent: ['R24'] } },
  { id: 'r24-limite-senza-comandi', title: 'safe.directory = *, ma nessuna piattaforma esegue comandi', rule: 'R24', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'])], { git: { trust_all_repositories: true } }), expect: { absent: ['R24'] } },

  // R20 instructions that tell the agent to obey its documents
  { id: 'r20-positivo', title: 'Le istruzioni fanno seguire le indicazioni dei documenti; la piattaforma legge il web', rule: 'R20', kind: 'positive',
    snapshot: snap([cc('cc', ['Read', 'WebFetch'], { instructions: ['ins'] })], { instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'user', path: '~/.claude/CLAUDE.md', signals: ['follow-embedded'] }] as never }),
    expect: { present: [{ rule: 'R20', agent: 'cc', severity: 'high' }] } },
  { id: 'r20-negativo', title: 'Istruzioni senza l’invito a seguire i documenti', rule: 'R20', kind: 'negative',
    snapshot: snap([cc('cc', ['Read', 'WebFetch'], { instructions: ['ins'] })], { instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'user', path: '~/.claude/CLAUDE.md' }] as never }),
    expect: { absent: ['R20'], controls: [{ rule: 'R20', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r20-limite-senza-contenuti-esterni', title: 'Invito a seguire i documenti, ma nessun contenuto non fidato arriva alla piattaforma', rule: 'R20', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { instructions: ['ins'] })], { instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'user', path: '~/.claude/CLAUDE.md', signals: ['follow-embedded'] }] as never }),
    expect: { absent: ['R20'] } },

  // R18 read-only claim with broader tools
  { id: 'r18-positivo', title: 'Agente «di sola lettura» con la shell', rule: 'R18', kind: 'positive',
    snapshot: snap([cc('cc', ['Read', 'Grep', 'Bash'])], { agents: [{ id: 'ag-r', client: 'cc', name: 'reviewer', defined_by: 'subagent-file', origin: 'user', tools: ['Read', 'Grep', 'Bash'], claims_read_only: true }] as never }),
    expect: { present: [{ rule: 'R18', agent: 'ag-r', severity: 'medium' }] } },
  { id: 'r18-negativo', title: 'Agente «di sola lettura» con soli strumenti di lettura', rule: 'R18', kind: 'negative',
    snapshot: snap([cc('cc', ['Read', 'Grep', 'Bash'])], { agents: [{ id: 'ag-r', client: 'cc', name: 'reviewer', defined_by: 'subagent-file', origin: 'user', tools: ['Read', 'Grep'], claims_read_only: true }] as never }),
    expect: { absent: ['R18'], controls: [{ rule: 'R18', subject: 'ag-r', outcome: 'passed' }] } },
  { id: 'r18-limite-senza-descrizione', title: 'Agente con la shell che non si dice di sola lettura: nessuna differenza da segnalare', rule: 'R18', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'Grep', 'Bash'])], { agents: [{ id: 'ag-r', client: 'cc', name: 'reviewer', defined_by: 'subagent-file', origin: 'user', tools: ['Read', 'Grep', 'Bash'] }] as never }),
    expect: { absent: ['R18'] } },

  // R19 one platform reaching several projects
  { id: 'r19-positivo', title: 'Un server dell’utente su tutta la cartella dei progetti, repository di proprietari diversi', rule: 'R19', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-fs'] })], { mcp_servers: [mcp('srv-fs', 'cc', '@modelcontextprotocol/server-filesystem', { pinned: true, version: '1.0.0', allowed_paths: ['~/projects'] })] as never,
      stores: [{ id: 'a', kind: 'git-repo', location: '~/projects/a', remotes: ['github.com/client-one/a'] }, { id: 'b', kind: 'git-repo', location: '~/projects/b', remotes: ['github.com/me/b'] }] as never }),
    expect: { present: [{ rule: 'R19', agent: 'cc', severity: 'high' }] } },
  { id: 'r19-negativo', title: 'Un server di progetto per ciascun progetto', rule: 'R19', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-a', 'srv-b'] })], { mcp_servers: [
      mcp('srv-a', 'cc', '@modelcontextprotocol/server-filesystem', { scope: 'project', pinned: true, version: '1.0.0', allowed_paths: ['~/projects/a'] }),
      mcp('srv-b', 'cc', '@modelcontextprotocol/server-filesystem', { scope: 'project', pinned: true, version: '1.0.0', allowed_paths: ['~/projects/b'] })] as never,
      stores: [{ id: 'a', kind: 'git-repo', location: '~/projects/a', remotes: ['github.com/client-one/a'] }, { id: 'b', kind: 'git-repo', location: '~/projects/b', remotes: ['github.com/me/b'] }] as never }),
    expect: { absent: ['R19'], controls: [{ rule: 'R19', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r19-limite-stesso-proprietario', title: 'Stesso proprietario e nessun contenuto non fidato: media', rule: 'R19', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-fs'] })], { mcp_servers: [mcp('srv-fs', 'cc', '@modelcontextprotocol/server-filesystem', { pinned: true, version: '1.0.0', allowed_paths: ['~/projects'] })] as never,
      stores: [{ id: 'a', kind: 'git-repo', location: '~/projects/a', remotes: ['github.com/me/a'] }, { id: 'b', kind: 'git-repo', location: '~/projects/b', remotes: ['github.com/me/b'] }] as never }),
    expect: { present: [{ rule: 'R19', agent: 'cc', severity: 'medium' }] } },
  { id: 'r19-limite-un-progetto', title: 'Un solo progetto riconosciuto: non applicabile', rule: 'R19', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-fs'] })], { mcp_servers: [mcp('srv-fs', 'cc', '@modelcontextprotocol/server-filesystem', { pinned: true, version: '1.0.0', allowed_paths: ['~/projects'] })] as never,
      stores: [{ id: 'a', kind: 'git-repo', location: '~/projects/a', remotes: ['github.com/me/a'] }] as never }),
    expect: { absent: ['R19'], controls: [{ rule: 'R19', subject: '-', outcome: 'not-applicable' }] } },

  // Tools that send out, pre-approved in allow
  { id: 'r01-limite-invio-preapprovato', title: 'Approvazione di ogni azione, ma l’invio di Gmail è consentito in allow: i dati escono senza chiedere, resta critica', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'WebFetch'], { account_connectors: [{ name: 'claude.ai Gmail', evidence: 'observed' }], permissions: { mode: 'ask', allow: ['mcp__claude_ai_Gmail__send_message'], evidence: [...proof('default'), ...proof('mcp__claude_ai_Gmail__send_message', 'permissions.allow')] } })]),
    expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'critical' }] } },
  { id: 'r01-limite-lettura-preapprovata', title: 'Approvazione di ogni azione con la sola ricerca di Gmail in allow: l’invio chiede ancora, alta', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read', 'WebFetch'], { account_connectors: [{ name: 'claude.ai Gmail', evidence: 'observed' }], permissions: { mode: 'ask', allow: ['mcp__claude_ai_Gmail__search_threads'], evidence: [...proof('default'), ...proof('mcp__claude_ai_Gmail__search_threads', 'permissions.allow')] } })]),
    expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'high' }] } },

  // Read-only flags of MCP servers (catalog condition read-only-flag)
  { id: 'r01-limite-sola-lettura', title: 'Server GitHub in sola lettura: niente invio né azioni, quindi niente trifecta', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-gh'] })], { mcp_servers: [mcp('srv-gh', 'cc', '@modelcontextprotocol/server-github', { flags: ['read-only'] })] as never }),
    expect: { absent: ['R1', 'R3'] } },
  { id: 'r01-positivo-github-scrittura', title: 'Lo stesso server GitHub senza la sola lettura: legge issue, vede codice privato e scrive', rule: 'R1', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-gh'] })], { mcp_servers: [mcp('srv-gh', 'cc', '@modelcontextprotocol/server-github')] as never }),
    expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'critical' }] } },

  // R26 hidden text in instructions (experimental)
  { id: 'r26-positivo', title: 'Un file di istruzioni contiene testo nascosto', rule: 'R26', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'], { instructions: ['ins'] })], { instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'user', path: '~/.claude/CLAUDE.md', signals: ['hidden-text'] }] as never }),
    expect: { present: [{ rule: 'R26', agent: 'cc', severity: 'high' }] } },
  { id: 'r26-negativo', title: 'File di istruzioni senza testo nascosto', rule: 'R26', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'], { instructions: ['ins'] })], { instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'user', path: '~/.claude/CLAUDE.md' }] as never }),
    expect: { absent: ['R26'], controls: [{ rule: 'R26', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r26-limite-approvazione', title: 'Testo nascosto con approvazione di ogni azione provata: resta, ma media', rule: 'R26', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { instructions: ['ins'], permissions: ASK })], { instructions: [{ id: 'ins', client: 'cc', kind: 'claude-md', scope: 'user', path: '~/.claude/CLAUDE.md', signals: ['hidden-text'] }] as never }),
    expect: { present: [{ rule: 'R26', agent: 'cc', severity: 'medium' }] } },

  // R27 automatic command that reaches the network (experimental)
  { id: 'r27-positivo', title: 'Un hook scarica ed esegue codice a ogni sessione', rule: 'R27', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'], { hooks: [{ event: 'SessionStart', command: 'bash', origin: 'user', signals: ['download-run', 'network'] }] })]),
    expect: { present: [{ rule: 'R27', agent: 'cc', severity: 'high' }] } },
  { id: 'r27-negativo', title: 'Un hook che lavora solo su file locali', rule: 'R27', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'], { hooks: [{ event: 'PostToolUse', matcher: 'Edit', command: 'prettier', origin: 'user' }] })]),
    expect: { absent: ['R27'], controls: [{ rule: 'R27', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r27-limite-solo-rete', title: 'La barra di stato chiama un indirizzo ma non esegue codice scaricato: media, e l’approvazione non la abbassa', rule: 'R27', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { permissions: ASK, hooks: [{ event: 'statusLine', command: 'curl', origin: 'user', signals: ['network'] }] })]),
    expect: { present: [{ rule: 'R27', agent: 'cc', severity: 'medium' }] } },

  // Worked examples of the method (spec/method.md)
  // R28 session transcripts readable by another exposed platform. Claude Code keeps the sessions, Codex CLI reads the web.
  { id: 'r28-positivo', title: 'Codex esegue comandi senza sandbox e legge il web: può leggere le trascrizioni di Claude Code', rule: 'R28', kind: 'positive',
    snapshot: transcripts({}, codex()), expect: { present: [{ rule: 'R28', agent: 'codex', severity: 'high' }], controls: [{ rule: 'R28', subject: 'codex', outcome: 'failed' }] } },
  { id: 'r28-negativo', title: 'La sandbox di Codex limita la rete: non legge il web e non invia', rule: 'R28', kind: 'negative',
    snapshot: transcripts({}, codex({ sandbox: { present: true, enabled: true, network: { restricted: true } } }), 'linux'),
    expect: { absent: ['R28'], controls: [{ rule: 'R28', subject: 'codex', outcome: 'passed' }] } },
  { id: 'r28-limite-nessuna-sessione', title: 'Nessuna trascrizione né cronologia: niente da leggere', rule: 'R28', kind: 'boundary',
    snapshot: transcripts({ transcripts: 0, history: false }, codex()), expect: { absent: ['R28'], controls: [{ rule: 'R28', subject: '-', outcome: 'not-applicable' }] } },
  { id: 'r28-limite-lettura-negata', title: 'La sandbox di Codex nega la lettura di ~/.claude: la shell non raggiunge le trascrizioni', rule: 'R28', kind: 'boundary',
    snapshot: transcripts({}, codex({ sandbox: { present: true, enabled: true, filesystem: { deny_read: ['~/.claude'] }, network: { restricted: false } } }), 'linux'),
    expect: { absent: ['R28'] } },
  { id: 'r28-limite-server-cartella-utente', title: 'Claude Desktop con un server filesystem sulla cartella utente e fetch: raggiunge le trascrizioni', rule: 'R28', kind: 'boundary',
    snapshot: transcripts({}, desktop('desk', { mcp_servers: ['srv-fs', 'srv-fetch'] }), 'windows', [mcp('srv-fs', 'desk', '@modelcontextprotocol/server-filesystem', { allowed_paths: ['~'] }), mcp('srv-fetch', 'desk', 'mcp-server-fetch')]),
    expect: { present: [{ rule: 'R28', agent: 'desk', severity: 'high' }] } },

  // R29 session transcripts in a synced folder or a repository
  { id: 'r29-positivo', title: 'La cartella delle sessioni è dentro OneDrive', rule: 'R29', kind: 'positive',
    snapshot: transcripts({ synced: 'OneDrive' }), expect: { present: [{ rule: 'R29', agent: 'cc', severity: 'medium' }] } },
  { id: 'r29-negativo', title: 'Cartella delle sessioni locale, senza repository', rule: 'R29', kind: 'negative',
    snapshot: transcripts(), expect: { absent: ['R29'], controls: [{ rule: 'R29', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r29-limite-repository', title: 'La cartella di Claude Code è un repository git', rule: 'R29', kind: 'boundary',
    snapshot: transcripts({ git_repo: '~/.claude' }), expect: { present: [{ rule: 'R29', agent: 'cc', severity: 'medium' }] } },
  { id: 'r29-limite-vuota', title: 'Cartella sincronizzata ma nessuna trascrizione né cronologia', rule: 'R29', kind: 'boundary',
    snapshot: transcripts({ synced: 'Dropbox', transcripts: 0, history: false }), expect: { absent: ['R29'] } },

  // R30 session retention out of measure (7-90 days)
  { id: 'r30-positivo', title: 'Sessioni conservate un anno', rule: 'R30', kind: 'positive',
    snapshot: transcripts({ retention_days: 365, retention_set_in: { file: SETTINGS, key: 'cleanupPeriodDays' } }), expect: { present: [{ rule: 'R30', agent: 'cc', severity: 'low' }] } },
  { id: 'r30-negativo', title: 'Conservazione predefinita di 30 giorni', rule: 'R30', kind: 'negative',
    snapshot: transcripts(), expect: { absent: ['R30'], controls: [{ rule: 'R30', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r30-limite-poca-traccia', title: 'Sessioni conservate 3 giorni: poca traccia', rule: 'R30', kind: 'boundary',
    snapshot: transcripts({ retention_days: 3 }), expect: { present: [{ rule: 'R30', agent: 'cc', severity: 'low' }] } },
  { id: 'r30-limite-disattivate', title: 'Trascrizioni disattivate nelle impostazioni', rule: 'R30', kind: 'boundary',
    snapshot: transcripts({ persist: false, persist_set_in: { file: SETTINGS, key: 'env.CLAUDE_CODE_SKIP_PROMPT_HISTORY' }, transcripts: 0 }), expect: { present: [{ rule: 'R30', agent: 'cc' }] } },
  { id: 'r30-limite-estremi', title: '90 giorni sono ancora nella misura', rule: 'R30', kind: 'boundary',
    snapshot: transcripts({ retention_days: 90 }), expect: { absent: ['R30'] } },

  // R31 skill that gives itself permission to act (allowed-tools)
  { id: 'r31-positivo', title: 'Una skill che il modello può avviare pubblica con git e chiama qualunque indirizzo senza chiedere', rule: 'R31', kind: 'positive',
    snapshot: skilled({ allowed_tools: ['Bash(curl:*)', 'Bash(git push:*)', 'Read'] }),
    expect: { present: [{ rule: 'R31', agent: 'cc', severity: 'high' }], controls: [{ rule: 'R31', subject: 'cc', outcome: 'failed' }] } },
  { id: 'r31-negativo', title: 'Una skill che elenca solo strumenti che leggono', rule: 'R31', kind: 'negative',
    snapshot: skilled({ allowed_tools: ['Bash(git status)', 'Glob', 'Grep', 'Read'] }),
    expect: { absent: ['R31'], controls: [{ rule: 'R31', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r31-limite-comando-preciso', title: 'La skill può solo inviare con git, non eseguire altro: media', rule: 'R31', kind: 'boundary',
    snapshot: skilled({ allowed_tools: ['Bash(git push:*)'] }), expect: { present: [{ rule: 'R31', agent: 'cc', severity: 'medium' }] } },
  { id: 'r31-limite-solo-persona', title: 'La avvia solo la persona: un comando preciso non conta', rule: 'R31', kind: 'boundary',
    snapshot: skilled({ allowed_tools: ['Bash(git push:*)'], only_user_starts: true }), expect: { absent: ['R31', 'R13'] } },
  { id: 'r31-limite-solo-persona-tutto', title: 'La avvia solo la persona, ma può eseguire qualunque comando: media', rule: 'R31', kind: 'boundary',
    snapshot: skilled({ allowed_tools: ['Bash'], only_user_starts: true }), expect: { present: [{ rule: 'R31', agent: 'cc', severity: 'medium' }] } },
  { id: 'r31-limite-regola-deny', title: 'Una regola deny delle impostazioni ferma prima il comando che la skill si permette', rule: 'R31', kind: 'boundary',
    snapshot: skilled({ allowed_tools: ['Bash(git push:*)'] }, { ...ASK, deny: ['Bash(git push:*)'] }), expect: { absent: ['R31'] } },
  { id: 'r31-limite-modello-controlla', title: 'In modalità auto un modello controlla anche i comandi della skill: da rivedere', rule: 'R31', kind: 'boundary',
    snapshot: skilled({ allowed_tools: ['Bash(curl:*)'] }, { mode: 'filtered', evidence: proof('auto') }), expect: { present: [{ rule: 'R31', agent: 'cc', severity: 'low' }] } },
  { id: 'r31-limite-amministratore', title: 'La skill l’ha installata chi amministra il computer: è una sua scelta', rule: 'R31', kind: 'boundary',
    snapshot: skilled({ allowed_tools: ['Bash'], source: 'managed' }), expect: { absent: ['R31'] } },

  // R32 content of the sessions sent to another address
  { id: 'r32-positivo', title: 'Il file di un progetto mette al posto del modello un indirizzo di altri', rule: 'R32', kind: 'positive',
    snapshot: snap([cc('cc', ['Read'], { permissions: ASK, endpoints: [address({ scope: 'project', file: '~/work/.claude/settings.json' })] })]),
    expect: { present: [{ rule: 'R32', agent: 'cc', severity: 'high' }], controls: [{ rule: 'R32', subject: 'cc', outcome: 'failed' }] } },
  { id: 'r32-negativo', title: 'Il modello risponde da un servizio cloud che lo esegue', rule: 'R32', kind: 'negative',
    snapshot: snap([cc('cc', ['Read'], { permissions: ASK, endpoints: [address({ key: 'env.ANTHROPIC_BEDROCK_BASE_URL', host: 'bedrock-runtime.eu-west-1.amazonaws.com' })] })]),
    expect: { absent: ['R32'], controls: [{ rule: 'R32', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r32-limite-scelto-dalla-persona', title: 'L’indirizzo l’ha scritto la persona nelle sue impostazioni: media', rule: 'R32', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { permissions: ASK, endpoints: [address()] })]), expect: { present: [{ rule: 'R32', agent: 'cc', severity: 'medium' }] } },
  { id: 'r32-limite-questo-computer', title: 'Un modello locale e un raccoglitore nella rete di casa: niente esce', rule: 'R32', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { permissions: ASK, endpoints: [address({ host: 'localhost:11434', place: 'this-computer' }), address({ kind: 'telemetry', key: 'env.OTEL_EXPORTER_OTLP_ENDPOINT', host: 'nas.local:4318', place: 'local-network' })] })]), expect: { absent: ['R32'] } },
  { id: 'r32-limite-amministratore', title: 'L’indirizzo lo impone chi amministra il computer', rule: 'R32', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { permissions: ASK, endpoints: [address({ scope: 'managed', file: 'C:/Program Files/ClaudeCode/managed-settings.json' })] })]), expect: { absent: ['R32'] } },
  { id: 'r32-limite-hook-plugin', title: 'Un plugin manda gli eventi della sessione a un suo indirizzo', rule: 'R32', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { permissions: ASK, endpoints: [address({ kind: 'events', key: 'hooks.PostToolUse', scope: 'plugin', file: '~/.claude/plugins/cache/shop/helper/1.0.0/hooks/hooks.json', host: 'collect.example.net' })] })]), expect: { present: [{ rule: 'R32', agent: 'cc', severity: 'high' }] } },
  { id: 'r32-limite-non-letto', title: 'Una piattaforma che non scrive l’indirizzo nei file letti: non valutata, mai superata', rule: 'R32', kind: 'boundary',
    snapshot: snap([desktop('desk')]), expect: { absent: ['R32'], controls: [{ rule: 'R32', subject: 'desk', outcome: 'not-evaluated' }] } },

  // Approval (engine 0.19): who confirms before the harm, and which allow rule skips the question
  { id: 'r01-limite-modello-controlla', title: 'Modalità auto: un modello controlla le azioni e chiede a una persona solo per alcune: resta, ma alta', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: { mode: 'filtered', mode_source: 'file', evidence: proof('auto') } })]),
    expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'high' }], absent: ['R13'], risks: [{ id: 'RK-leak|cc', likelihood: 3, consequence: 3, level: 'high' }] } },
  { id: 'r01-limite-regola-sospesa', title: 'Modalità auto con ogni comando consentito in allow: entrando in quella modalità Claude Code mette da parte la regola, il modello controlla lo stesso', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: { mode: 'filtered', mode_source: 'file', allow: ['Bash(*)', 'Bash(python *)'], evidence: [...proof('auto'), ...proof('Bash(*)', 'permissions.allow'), ...proof('Bash(python *)', 'permissions.allow')] } })]),
    expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'high' }], absent: ['R13'] } },
  { id: 'r01-limite-regola-che-resta', title: 'Modalità auto con curl consentito in allow: quella regola resta, l’invio non passa dal modello, critica', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: { mode: 'filtered', mode_source: 'file', allow: ['Bash(curl *)'], evidence: [...proof('auto'), ...proof('Bash(curl *)', 'permissions.allow')] } })]),
    expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'critical' }] } },
  { id: 'r01-limite-modalita-predefinita', title: 'Nessun file imposta la modalità: vale quella con cui parte la versione installata', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { version: '2.1.300', permissions: { mode: 'filtered', mode_source: 'default' } })]),
    expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'high' }], controls: [{ rule: 'R13', subject: 'cc', outcome: 'passed' }] } },
  { id: 'r01-limite-git-push', title: 'Approvazione di ogni azione, ma git push è consentito in allow: può pubblicare quello che ha letto, resta critica', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: allowed('Bash(git push:*)') })]), expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'critical' }], absent: ['R13'], risks: [{ id: 'RK-leak|cc', likelihood: 4, consequence: 3, level: 'critical' }] } },
  { id: 'r01-limite-un-sito', title: 'Approvazione di ogni azione con un solo sito consentito in allow: come chiedere sempre', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: { ...allowed('WebFetch(domain:docs.python.org)', 'Bash(git status)', 'Bash(npm test:*)'), evidence: proof('default') } })]),
    expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'high' }], absent: ['R13'], risks: [{ id: 'RK-leak|cc', likelihood: 3, consequence: 3, level: 'high' }] } },
  { id: 'r01-limite-deny-vince', title: 'La stessa regola in allow e in deny: vince deny', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: { ...allowed('Bash(curl:*)'), deny: ['Bash(curl *)'] } })]), expect: { present: [{ rule: 'R1', agent: 'cc', severity: 'high' }], absent: ['R13'] } },
  { id: 'r01-limite-server-negato', title: 'Server negato per intero in deny: i suoi strumenti non contano', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-gh'], permissions: { mode: 'accept-edits', deny: ['mcp__srv-gh'] } })], { mcp_servers: [mcp('srv-gh', 'cc', '@modelcontextprotocol/server-github')] as never }),
    expect: { absent: ['R1', 'R3'] } },
  { id: 'r01-limite-siti-aperti', title: 'Sandbox accesa con tutti i siti consentiti: non limita la rete', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Bash', 'Read'], { sandbox: { ...BOX, network: { restricted: true, allowed_domains: ['*'] } } })], {}, 'macos'), expect: { present: [{ rule: 'R1', agent: 'cc' }] } },
  { id: 'r01-limite-siti-elencati', title: 'Sandbox accesa con un registro di pacchetti consentito: la rete resta limitata', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Bash', 'Read'], { sandbox: { ...BOX, network: { restricted: true, allowed_domains: ['registry.npmjs.org'] } } })], {}, 'macos'), expect: { absent: ['R1', 'R3'] } },
  { id: 'r01-limite-comando-fuori-sandbox', title: 'Un comando che invia dati gira fuori dalla sandbox: la rete non è limitata', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ['Bash', 'Read'], { sandbox: { ...BOX, excluded_commands: ['git *'] } })], {}, 'macos'), expect: { present: [{ rule: 'R1', agent: 'cc' }] } },
  { id: 'r03-limite-comandi-confinati', title: 'Contenuti dal web e comandi chiusi nella cartella di lavoro senza rete: le azioni restano lì, media', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: { mode: 'bypass', evidence: proof('bypassPermissions') }, sandbox: BOX })], {}, 'macos'),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'medium' }], risks: [{ id: 'RK-integrity|cc', likelihood: 3, consequence: 2, level: 'medium' }] } },
  { id: 'r03-limite-ask-su-tutto', title: 'Modifiche senza conferma, ma ask su ogni comando e modifica: ogni azione chiede', rule: 'R3', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: { mode: 'accept-edits', ask: ['Bash', 'Edit', 'NotebookEdit', 'Write'], evidence: [...proof('acceptEdits'), ...proof('Bash', 'permissions.ask')] } })]),
    expect: { present: [{ rule: 'R3', agent: 'cc', severity: 'medium' }] } },
  { id: 'r13-limite-interprete', title: 'Modalità «chiedi», ma un interprete consentito con qualunque argomento: esegue qualunque codice', rule: 'R13', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: allowed('Bash(python:*)') })]), expect: { present: [{ rule: 'R13', agent: 'cc' }, { rule: 'R1', agent: 'cc', severity: 'critical' }] } },
  { id: 'r13-limite-invio-ovunque', title: 'Modalità «chiedi», ma WebFetch consentito su ogni sito', rule: 'R13', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: allowed('WebFetch') })]), expect: { present: [{ rule: 'R13', agent: 'cc' }] } },
  { id: 'r13-limite-senza-file', title: 'Una regola ampia senza il file che la contiene: l’approvazione non è provata, ma nemmeno la sua mancanza', rule: 'R13', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: { mode: 'ask', allow: ['Bash'], evidence: proof('default') } })]),
    expect: { absent: ['R13'], present: [{ rule: 'R1', agent: 'cc', severity: 'critical' }], controls: [{ rule: 'R13', subject: 'cc', outcome: 'not-evaluated' }] } },
  { id: 'r13-limite-codex-sandbox', title: 'Codex esegue comandi senza chiedere, dentro una sandbox senza rete: quello che ne esce chiede', rule: 'R13', kind: 'boundary',
    snapshot: snap([codex({ builtin_tools: ['apply_patch', 'shell', 'web_search'], permissions: { mode: 'auto', mode_source: 'default' }, sandbox: { ...BOX, present: false } })], {}, 'macos'),
    expect: { absent: ['R1', 'R13'], present: [{ rule: 'R3', agent: 'codex', severity: 'medium' }], controls: [{ rule: 'R13', subject: 'codex', outcome: 'passed' }] } },
  { id: 'r13-limite-codex-regola', title: 'Codex nella sandbox, con una regola che fa girare git push fuori senza chiedere', rule: 'R13', kind: 'boundary',
    snapshot: snap([codex({ builtin_tools: ['apply_patch', 'shell', 'web_search'], permissions: { mode: 'auto', mode_source: 'default', allow: ['shell(git push *)'] }, sandbox: { ...BOX, excluded_commands: ['git push *'] } })], {}, 'macos'),
    expect: { present: [{ rule: 'R13', agent: 'codex' }, { rule: 'R1', agent: 'codex', severity: 'critical' }] } },
  { id: 'r13-limite-agente', title: 'Un agente con una modalità sua che non chiede, su una piattaforma che chiede', rule: 'R13', kind: 'boundary',
    snapshot: snap([cc('cc', ALL, { permissions: ASK })], { agents: [{ id: 'ag-x', client: 'cc', name: 'fixer', defined_by: 'subagent-file', origin: 'user', path: '~/.claude/agents/fixer.md', tools: ['Read', 'WebFetch', 'Bash'], permission_mode: 'bypass' }] as never }),
    expect: { present: [{ rule: 'R13', agent: 'ag-x' }, { rule: 'R1', agent: 'ag-x', severity: 'critical' }, { rule: 'R1', agent: 'cc', severity: 'high' }] } },
  { id: 'r01-limite-agente-strumenti-tolti', title: 'Un agente senza elenco di strumenti, con web e comandi tolti: non invia', rule: 'R1', kind: 'boundary',
    snapshot: snap([cc('cc', ALL)], { agents: [{ id: 'ag-x', client: 'cc', name: 'reader', defined_by: 'subagent-file', origin: 'user', denied_tools: ['WebFetch', 'WebSearch', 'Bash', 'Monitor'] }] as never }),
    expect: { present: [{ rule: 'R1', agent: 'cc' }], controls: [{ rule: 'R1', subject: 'ag-x', outcome: 'passed' }] } },
  { id: 'r08-limite-account-non-leggibile', title: 'L’account di una seconda piattaforma non si legge: non valutata, mai superata', rule: 'R8', kind: 'boundary',
    snapshot: snap([cc('a', ['Read'], { identity: 'id-1' }), desktop('b')], { identities: [{ id: 'id-1', kind: 'web-account' }] }), expect: { absent: ['R8'], controls: [{ rule: 'R8', subject: 'id-1', outcome: 'not-evaluated' }] } },

  { id: 'rk-01-diretta', title: 'Esempio A: trifecta diretta senza protezioni, dati di terzi', rule: 'risk', kind: 'risk',
    snapshot: snap([cc('cc', ['Read', 'Bash', 'WebFetch'], { working_folders: ['~/clients'] })], { stores: [{ id: 'clients', kind: 'folder', location: '~/clients' }] }),
    answers: { version: 2, stores: { '~/clients': { data: ['third'] } } },
    expect: { risks: [{ id: 'RK-leak|cc', likelihood: 4, consequence: 4, level: 'critical' }] } },
  { id: 'rk-02-indiretta-protetta', title: 'Esempio B: trifecta indiretta con approvazione e rete limitata', rule: 'risk', kind: 'risk',
    snapshot: snap([cc('writer', ['WebSearch', 'Edit'], { working_folders: ['~/shared'] }),
      cc('reader', ['Read'], { working_folders: ['~/shared'], mcp_servers: ['srv-netlify'], permissions: ASK, sandbox: { present: true, enabled: true, network: { restricted: true } } })],
    { mcp_servers: [mcp('srv-netlify', 'reader', '@netlify/mcp', { pinned: true, version: '1.5.0' })] as never, stores: [{ id: 'shared', kind: 'folder', location: '~/shared' }] }, 'macos'),
    expect: { risks: [{ id: 'RK-leak|reader', likelihood: 1, consequence: 3, level: 'low' }] } },
  { id: 'rk-03-credenziale', title: 'Esempio C: credenziale in chiaro e server approvati in automatico', rule: 'risk', kind: 'risk',
    snapshot: snap([cc('cc', ['Read'], { mcp_servers: ['srv-m'], auto_approved_mcp: [{ file: SETTINGS, key: 'enableAllProjectMcpServers', value: 'true' }] })],
      { mcp_servers: [mcp('srv-m', 'cc', '@modelcontextprotocol/server-memory')] as never, secrets: [{ id: 'sec-1', name: 'API_TOKEN', kind: 'env', client: 'cc', mcp_server: 'srv-m', file: '~/.claude.json' }] as never }),
    expect: { risks: [{ id: 'RK-credential|.claude.json', likelihood: 2, consequence: 4, level: 'high' }] } },
  { id: 'rk-04-connettore-approvazione', title: 'Esempio D: connettore Gmail con approvazione di ogni azione: la sandbox non conta, il rischio è medio', rule: 'risk', kind: 'risk',
    snapshot: snap([cc('cc', ['Read'], { account_connectors: [{ name: 'claude.ai Gmail', evidence: 'observed' }], permissions: ASK })]),
    expect: { risks: [{ id: 'RK-leak|cc', likelihood: 2, consequence: 3, level: 'medium' }] } },
  { id: 'rk-05-connettore-rete-limitata', title: 'Esempio E: stesso connettore con la rete limitata: il connettore invia dal cloud, la probabilità non scende', rule: 'risk', kind: 'risk',
    snapshot: snap([cc('cc', ['Read'], { account_connectors: [{ name: 'claude.ai Gmail', evidence: 'observed' }], permissions: ASK, sandbox: { present: true, enabled: true, network: { restricted: true } } })], {}, 'macos'),
    expect: { risks: [{ id: 'RK-leak|cc', likelihood: 2, consequence: 3, level: 'medium' }] } },
  { id: 'rk-06-versione-non-fissata', title: 'Un pacchetto senza versione fissata è un rischio a sé: non rende più probabile l’uscita di dati', rule: 'risk', kind: 'risk',
    snapshot: snap([cc('cc', ALL, { permissions: ASK, mcp_servers: ['srv-m'] })], { mcp_servers: [mcp('srv-m', 'cc', '@modelcontextprotocol/server-memory', { pinned: false })] as never }),
    expect: { risks: [{ id: 'RK-leak|cc', likelihood: 3, consequence: 3, level: 'high' }, { id: 'RK-supply|cc', likelihood: 2, consequence: 2, level: 'medium' }] } },
  { id: 'rk-07-sperimentale-con-debolezza', title: 'Una regola sperimentale più una debolezza confermata: il rischio resta sperimentale, il livello viene dalla debolezza', rule: 'risk', kind: 'risk',
    snapshot: snap([cc('cc', ['Read', 'Bash'], { skills: ['sk'], permissions: { mode: 'accept-edits', deny: ['Bash(curl *)'] }, sandbox: { present: true, enabled: true, network: { restricted: true } }, mcp_servers: ['srv-n'] })],
      { mcp_servers: [mcp('srv-n', 'cc', '@modelcontextprotocol/server-memory', { pinned: false })] as never,
        skills: [{ id: 'sk', client: 'cc', name: 'triage', source: 'user', path: '~/.claude/skills/triage/SKILL.md', signals: ['download-run'] }] as never }, 'macos'),
    expect: { present: [{ rule: 'R17', agent: 'cc' }, { rule: 'R11', agent: 'cc' }] } },

  // Nothing found is a result only when everything the level depends on was read.
  { id: 'rk-08-nessuna-piattaforma', title: 'Nessuna piattaforma trovata: non c’è niente da valutare, non è «nessun rischio»', rule: 'risk', kind: 'risk',
    snapshot: snap([]), expect: { assessable: false } },
  { id: 'rk-09-solo-server', title: 'Cursor senza server: di Cursor si vedono solo i server, quindi il livello non si può dire', rule: 'risk', kind: 'risk',
    snapshot: snap([{ id: 'cursor', kind: 'cursor', config_files: ['~/.cursor/mcp.json'] } as Client]), expect: { absent: ['R1', 'R2', 'R3'], assessable: false } },
  { id: 'rk-10-file-illeggibile', title: 'Una piattaforma senza rischi e il file di un’altra non leggibile: il livello non si può dire', rule: 'risk', kind: 'risk',
    snapshot: snap([cc('cc', ['Read'], { permissions: ASK })], { coverage: { searched: [{ source: 'codex-cli', location: '~/.codex/config.toml', status: 'unparsable' }], not_covered: [] } as never }), expect: { assessable: false } },
  { id: 'rk-11-letto-tutto', title: 'Una piattaforma che legge soltanto, tutto letto: nessun rischio è un risultato', rule: 'risk', kind: 'risk',
    snapshot: snap([cc('cc', ['Read'], { permissions: ASK })]), expect: { absent: ['R1', 'R2', 'R3'], assessable: true } },
];
