/* Snapshot, catalog and rules as the engine reads them.
   Hand-written for v0 (only the fields the engine uses); to be generated from schemas/ later. */

export type Cap = 'U' | 'P' | 'E' | 'W' | 'A';
/* How data can leave (2026-12-14), for tools with E: web = requests to any address (browsers, fetch, shell);
   message = content delivered to people (email, SMS, chat, comments, invitations); share = content made readable by
   others (permissions, public links, publishing a site, a repository or a gist). Set in the catalog, never guessed. */
export type Channel = 'web' | 'message' | 'share';
export type Predicate = 'sandbox-network-unrestricted' | 'sandbox-network-restricted' | 'writes-shared-store' | 'reads-shared-store' | 'no-allowed-paths' | 'read-only-flag';

export interface Client {
  id: string; kind: string; label?: string; identity?: string; version?: string;
  working_folders?: string[]; builtin_tools?: string[];
  /* mode: ask, accept-edits, plan, listed (only what is allowed beforehand runs), filtered (a model reviews the actions),
     auto (it acts without asking), bypass, unknown. mode_source default: no file sets it, the installed version does. */
  permissions?: { mode: string; mode_source?: 'file' | 'default'; allow?: string[]; deny?: string[]; ask?: string[]; evidence?: { file: string; key: string; value: string }[] };
  sandbox?: { present: boolean; enabled: boolean | null; filesystem?: Record<string, string[]>; network?: { restricted: boolean | null; allowed_domains?: string[] }; excluded_commands?: string[] };
  features?: Record<string, boolean | null>;
  /* said_unlinked: from the questionnaire, the user says it is no longer linked. */
  account_connectors?: { name: string; evidence: string; said_unlinked?: boolean }[];
  mcp_servers?: string[]; instructions?: string[]; skills?: string[];
  hooks?: { event: string; matcher?: string; command: string; script?: string; origin: string; provenance?: string; signals?: string[]; digest?: string }[];
  /* Addresses the content of the sessions is sent to: of the model, of the telemetry with the text in it, of the hooks
     that send every event. */
  endpoints?: Endpoint[];
  /* MCP tools approved without asking (2.4): where the configuration says so. */
  auto_approved_mcp?: { file: string; key: string; value: string }[];
  pending_mcp?: { name: string; file: string; package?: string; url_host?: string }[];
  /* Sessions kept by the client (5a, 5b): retention, counts and where they sit; never the content. */
  session_data?: { folder: string; retention_days: number; retention_set_in?: { file: string; key: string }; persist: boolean; persist_set_in?: { file: string; key: string };
    transcripts: number; bytes?: number; history?: boolean; file_history?: number; paste_cache?: number; synced?: string; git_repo?: string };
  /* From the questionnaire: who answers for this platform (3.6); capabilities it really needs, by catalog entry (R4);
     cloud accesses to a folder still needed, by folder. */
  owner?: string; declared_needs?: Record<string, 'yes' | 'no'>; declared_grants?: Record<string, 'yes' | 'no'>;
  credential_selectors?: Selector[];
}
export interface Selector { name: string; value: string }
export interface Endpoint { kind: 'model' | 'telemetry' | 'events'; key: string; file?: string; scope: 'user' | 'project' | 'plugin' | 'managed' | 'environment'; host: string; place: 'this-computer' | 'local-network' | 'internet' }
export interface CredentialStore { id: string; kind: string; path: string; plaintext: boolean; identities: string[]; default_identity?: string; helper?: string }
/* version: of the package, when the configuration fixes it. pinned: true when a version is fixed, false when the
   runner takes whatever is latest at each start; absent when the server is not a package run by a runner (2.2). */
export interface McpServer { id: string; name: string; client: string; scope?: string; command?: string; package?: string; version?: string; pinned?: boolean; start_unread?: true; url_host?: string; allowed_paths?: string[]; flags?: string[]; tools?: string[]; provenance?: string; credential_selectors?: Selector[] }
export interface Instruction { id: string; client: string; path: string; store?: string; mentions?: string[]; signals?: string[]; digest?: string }
/* allowed_tools: what it lets run without asking while it is in use. only_user_starts: the model cannot start it. digest: a
   fingerprint of the text (here and on the other elements), to tell at the next scan that it changed. */
export interface Skill { id: string; client: string; name: string; source?: string; provenance?: string; path?: string; store?: string; signals?: string[]; allowed_tools?: string[]; only_user_starts?: true; digest?: string }
export interface SubAgent { id: string; client: string; name: string; defined_by: string; origin: string; path?: string; store?: string; instructions?: string[]; skills?: string[]; tools?: string[]; denied_tools?: string[]; permission_mode?: string; claims_read_only?: boolean; signals?: string[]; digest?: string; provenance?: string; nickname?: string; runs_on?: ('local' | 'cloud-routine' | 'web-chat')[]; evidence?: string[]; confidence?: 'recognised' | 'possible'; owner?: string;
  /* Of a cloud routine (defined_by routine), from the state of the account: its connectors, the spaces of the repositories
     it clones at every run, and what it does without the model that reviews its actions, as rules. It has every tool of
     Claude Code: that list does not limit it. denied_tools: those the settings of its only repository take away, by the
     copy on this computer. */
  connectors?: string[]; repositories?: string[]; allowed_tools?: string[];
  /* From the questionnaire, for agents whose tools are not visible from the machine. */
  declared?: { untrusted_input?: boolean; sources?: string[]; partial?: boolean; writes?: string[] } }
export interface Store { id: string; kind: string; label?: string; location: string; remotes?: string[]; missing?: boolean; credential_files?: string[]; stale_days?: number;
  /* From the questionnaire (never from the collector): only the user writes here; kinds of data it holds. */
  declared?: { only_me?: boolean; data?: string[]; owner?: string; visibility?: 'public' | 'private' } }
/* state and agent: what the state of the account says of the routine (on, off, no longer there) and its element. Without
   them the grant is a trace: a local file says it, and nobody knows whether the session or the routine still exists. */
export interface Grant { id: string; client: string; grantee: { kind: string; ref: string; state?: 'active' | 'off' | 'gone'; agent?: string }; folders: string[] }
export interface Secret { id: string; name: string; kind: string; client: string; mcp_server?: string; file?: string }
export interface Identity { id: string; kind: string; label?: string }

export interface Snapshot {
  schema_version: string;
  collected_at?: string;
  host: { os: string };
  clients: Client[];
  agents?: SubAgent[]; mcp_servers?: McpServer[]; instructions?: Instruction[]; skills?: Skill[];
  stores?: Store[]; grants?: Grant[]; secrets?: Secret[]; identities?: Identity[];
  credential_stores?: CredentialStore[]; git?: { trust_all_repositories?: boolean };
  /* The state of the Claude account, when the person had it collected (cloud.json): its date and what it covers. A part
     that is missing was not collected; complete false: the list may miss something. */
  cloud?: { collected_at: string; routines?: { complete: boolean; on: number; off: number }; connectors?: { complete: boolean; connected: number } };
  coverage: unknown;
}

export interface CatalogEntry {
  id: string;
  kind: 'mcp-server' | 'builtin-tool' | 'client-feature' | 'account-connector';
  title: string;
  match: { client_kinds?: string[]; names?: string[]; packages?: string[]; url_hosts?: string[] };
  capabilities: Cap[];
  tools?: { names: string[]; capabilities: Cap[]; channels?: Channel[] }[];
  /* Channels of the E of the entry level and of the conditions that add E. */
  channels?: Channel[];
  conditions?: { when: Predicate; add?: Cap[]; remove?: Cap[]; tools?: string[]; note?: string }[];
  refs?: string[];
  reviewed: string;
  /* draft: capabilities proposed, not checked on a source; reviewed: checked on the source named below. */
  status: 'draft' | 'reviewed';
  /* Provenance (2.5): without a source the entry is not verified. */
  source?: { kind: 'documentation' | 'code'; name: string; version: string }; reviewer?: string; criteria?: Partial<Record<Cap, string>>;
}

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'review';
export type Check = 'direct-trifecta' | 'indirect-trifecta' | 'integrity' | 'latent-capability'
  | 'unclassified' | 'contaminable-instructions' | 'reachable-secret' | 'shared-identity' | 'folder-grant' | 'disabled-sandbox'
  | 'unpinned-package' | 'plaintext-credential' | 'no-approval' | 'auto-approved-mcp' | 'no-owner' | 'known-vulnerability' | 'download-and-run' | 'read-only-claim' | 'multi-project-reach' | 'embedded-instructions'
  | 'usable-credentials' | 'production-identity' | 'forgotten-credentials' | 'git-trust-all' | 'known-malicious' | 'hidden-text' | 'networked-hook' | 'reachable-transcripts' | 'synced-transcripts' | 'session-retention' | 'self-approving-skill' | 'foreign-address';
export interface Rule {
  id: string; check: Check; title: string; severity: Severity;
  /* experimental: shown, but it does not set the level of the report until the pilot measures its precision. */
  status?: 'stable' | 'experimental';
  reduced_by?: 'per-action-approval'; reduced_severity?: Severity;
  summary: string; remediation: string; refs?: string[];
  /* Normative text (7.2): condition, evidence required, exceptions, rationale. */
  spec?: { condition: string; evidence: string; exceptions: string; rationale: string };
  /* The same in plain words, for the report: Italian, with the remedies by platform, and English. */
  en?: { title: string; summary: string; remediation: string; fix: string; check: string };
  it?: { title: string; summary: string; remediation: string; fix?: string; effort?: 'low' | 'medium' | 'high'; check?: string;
    fixes?: { clients?: string[]; os?: string[]; docs?: { checked: string; source: string }; file?: string; key?: string; value?: string; block?: string; note: string; note_en?: string; patch?: Patch }[] };
}
/* A remedy as a change of the snapshot (1.3): the engine runs again on it to check that the cause closes. */
export interface Patch { sandbox?: true; deny?: string[]; mode?: 'ask'; revoke_space?: true; remove_egress_items?: true; remove_untrusted_items?: true; remove_irreversible_items?: true; remove_secret?: true;
  pin_packages?: true; remove_unneeded?: true; remove_broad_allow?: true; remove_auto_approve?: true; remove_sandbox_rules?: true; remove_skill_grants?: true; remove_addresses?: true }
/* Known vulnerabilities of packages (2.3): shipped with the tool, updated on purpose, never during a scan. */
export interface Advisory { id: string; aliases?: string[]; package: string; ecosystem: string; summary: string; severity: string; published: string;
  ranges: { introduced: string; fixed?: string; last_affected?: string }[] }
export interface Advisories { schema_version: number; updated: string; source: string; packages_checked: string[]; advisories: Advisory[] }
/* Known malicious packages (OSV MAL- entries): shipped with the tool, updated on purpose. versions "*" = every version. */
export interface MaliciousEntry { ecosystem: string; package: string; id: string; versions: '*' | string[] }
export interface Malicious { updated: string; source: string; digest: string; entries: MaliciousEntry[] }
export interface RuleSet { version: string; rules: Rule[]; advisories?: Advisories; malicious?: Malicious }
