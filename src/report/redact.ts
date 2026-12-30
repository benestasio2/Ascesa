/* --redact and the document to share: every name that a person or a company can have chosen is replaced by a placeholder.
   The rule is the other way round from a list of what to hide: only what is the same for everybody is kept (products, public
   packages and tools of the catalog, programs and their subcommands, configuration keys, technical words), and every other
   word becomes nome1a2b3c (name1a2b3c in English). A name ASCESA has never thought of is hidden, not shown.
   A word gives the same placeholder everywhere, whatever is around it, so what the engine compares still matches (a rule on
   the tools of a server and the server, a folder inside another, a site and its subdomains), and the assessment of the
   redacted snapshot is the same as the real one. Placeholders come from the local salt: the same in every report written in
   the same output folder, and not reversible by guessing.
   Node only: the page receives everything already redacted. */
import { createHash } from 'node:crypto';
import { NOT_RECORDED } from '../collect/safe.ts';
import type { Answers } from '../engine/answers.ts';
import { printsOf } from '../engine/analysis.ts';
import type { Previous, Prints } from '../engine/analysis.ts';
import { ADMIN_NAME, PROD_NAME, causeId } from '../engine/engine.ts';
import type { Result } from '../engine/engine.ts';
import { words as inWords } from '../engine/lang.ts';
import { loadCatalog, loadRules } from '../engine/load.ts';
import { programWords, ruleEffect, ruleParts } from '../engine/permissions.ts';
import { riskId } from '../engine/risk.ts';
import type { Snapshot } from '../engine/types.ts';
import { DETAILS, NOT_COVERED_IT } from './glossary.ts';

const words = (s: string) => s.split(/\s+/).filter(Boolean);
/* Path segments that are the same on every computer: kept, so the reader still sees which configuration was read. */
const KEEP = new Set(words(`~ Users home Desktop Documents Downloads AppData Roaming Local LocalLow Library ProgramData Programs OneDrive Dropbox
  .claude .config .cursor .vscode .codeium .continue .gemini .codex .lmstudio .windsurf .devin .github .copilot Claude Code ClaudeCode Cursor Windsurf User globalStorage extensions projects agents
  skills commands plugins cache marketplaces scratch-workspaces workspaceStorage rules instructions prompts hooks memory memories output-styles .claude-plugin managed-settings.d
  settings.json settings.local.json managed-settings.json .claude.json claude_desktop_config.json mcp.json config.json config.yaml config.toml requirements.toml hooks.json .mcp.json mcp_config.json
  cline_mcp_settings.json workspace.json plugin.json installed_plugins.json default.rules CLAUDE.md CLAUDE.local.md AGENTS.md AGENTS.override.md GEMINI.md SKILL.md MEMORY.md copilot-instructions.md .cursorrules
  .windsurfrules .git config .gitconfig .git-credentials .aws credentials .kube .azure gcloud gh hosts.yml .docker .npmrc .netrc _netrc .pypirc .ssh .env .salt package.json`).concat('Application Support', 'Program Files', 'Program Files (x86)'));

/* Words that say nothing about who uses them. Programs, their subcommands and the public sites come from the engine
   (permissions.ts), products, packages and tools from the catalog. */
const COMMON = words(`
  ag srv sec cred conn
  claude ai code desktop codex cli vs vscode cursor cline windsurf continue gemini zed goose lm studio copilot chat openai anthropic microsoft google amazon apple llama ollama mistral
  chatgpt githubcopilot bedrock runtime mantle amazonaws aiplatform generativelanguage cloudcode googleapis cognitiveservices services foundry vertex north south east west central northeast southeast global
  provider providers model models telemetry otel otlp exporter endpoint gateway base log load enable
  mcp server servers local remote stdio http https sse ws ssh ftp tcp localhost api sdk app apps web site www com net org io dev it eu uk de fr es ch us int gov edu info cloud example invalid test internal lan
  prod production prd staging stage preprod qa uat sandbox demo default main master trunk develop development origin upstream head tags release latest stable beta alpha next
  admin administrator owner owners root superuser poweruser full access readonly read write only user users utente ruolo role guest system service account accounts identity profile profiles context region
  key keys token tokens secret secrets password passwd pass pwd auth oauth authorization bearer basic credential credentials cookie session sessions id ids client personal pat pgpassword username login private public
  url uri host hostname address port path paths file files folder folders dir home work project projects workspace repo repository repositories src scripts script lib db database data sql table store storage bucket queue topic
  env var vars args arg command commands cmd type name names value values header headers config settings setting preferences options option mode status line version enabled disabled enable disable
  permissions permission allow deny ask bypass accept edits plan auto approve approval approvals policy autoapprove confirm request requests reviewer review never always granular untrusted trusted trust level
  filesystem network domain domains allowed denied excluded unsandboxed strict allowlist roots writable workspacewrite danger outside inside
  hooks hook pre post tool tools use stop start end prompt submit notification compact subagent subagents matcher event events status statusline helper refresh export
  plugin plugins marketplace extension extensions agent agents skill skills routine routines grant grants scheduled tasks task remotes device connector connectors connected ever browser cowork ccd
  instructions rule rules memory memories cleanup period days history skip persist transcripts bytes synced transcript nonessential traffic
  terminal shell console screen window global urls fetch find grep glob notebook monitor web_search search query list get set add create update delete remove read send open close run exec build deploy install push pull
  json yaml yml toml md txt csv log pdf docx xlsx pptx html css js mjs cjs ts tsx jsx py rb go rs java kt swift php sh bash zsh ps1 bat cmd exe dll sqlite pem key crt cer pfx p12 ppk kdbx rsa ed25519 ecdsa dsa gpg asc
  x64 x86 arm64 amd64 win32 win64 darwin windows macos linux ubuntu wsl utf8 sha256 md5 aws gcp azure gcloud kube kubernetes k8s eks iam arn lambda ec2 rds dynamodb docker podman npm pypi node python
  access_token refresh_token api_key apikey pg my postgres postgresql mysql mariadb mongo mongodb redis elastic kafka rabbitmq firebase supabase vercel netlify heroku stripe twilio sendgrid slack discord telegram whatsapp
  github gitlab bitbucket jira confluence trello asana notion linear figma canva zapier make gmail calendar drive outlook teams sharepoint onedrive dropbox box icloud
  cartella file repository copia nome persona ultimo
  true false null none yes no on off all any other the of to in at by from with and or not for a an is as per
  npmjs pythonhosted readthedocs githubusercontent crates rust golang rubygems debian stackoverflow stackexchange wikipedia developer developers learn api-docs
  registry index proxy cert ca bundle timeout retry limit max min size count total debug verbose quiet silent force dry amend verify signoff no-verify inline print eval encodedcommand help info detach interactive rm tty
  frontend backend fullstack infra ops devops security research report reports docs doc documentation note notes todo readme license changelog reviewer writer reader coder tester assistant helper bot
  used seen found missing unknown assessed same catalog yet`);
/* Names chosen by nobody: from the catalog, and the programs and sites the engine knows. */
const split = (s: string) => s.match(/[\p{L}\p{N}]+/gu) ?? [];
const humps = (s: string) => s.match(/\p{Lu}?\p{Ll}+|\p{Lu}+(?!\p{Ll})|\p{N}+/gu) ?? [];
let known: { words: Set<string>; packages: Set<string>; hosts: Set<string> } | undefined;
function publicNames() {
  if (known) return known;
  const catalog = loadCatalog(), m = (k: string) => catalog.flatMap(e => ((e.match as Record<string, unknown>)[k] ?? []) as string[]);
  const packages = [...m('packages'), ...(loadRules().advisories?.packages_checked ?? [])];
  const texts = [...COMMON, ...programWords(), ...catalog.map(e => e.id), ...m('names'), ...packages, ...m('url_hosts'), ...catalog.flatMap(e => (e.tools ?? []).flatMap(t => t.names))];
  const all = texts.flatMap(split);
  return (known = { words: new Set([...all, ...all.flatMap(humps)].map(x => x.toLowerCase())), packages: new Set(packages.map(x => x.toLowerCase())), hosts: new Set(m('url_hosts')) });
}

/* Placeholders already placed are left alone. */
const PLACED = '(?:cartella|folder|file|repository|persona|person|sessione|session|routine|st|ins|sk|grant)-[0-9a-f]{6,}(?![\\p{L}\\p{N}])';
const NAMED = /^(?:nome|name)[0-9a-f]{6,}$/i;
const WORD = inWords<Record<'name' | 'folder' | 'person' | 'session' | 'user', string>>({ name: 'nome', folder: 'cartella', person: 'persona', session: 'sessione', user: 'utente' }, { name: 'name', folder: 'folder', person: 'person', session: 'session', user: 'user' });

export interface Redaction { snapshot: Snapshot; answers: (a: Answers | undefined, raw?: () => Result) => Answers | undefined; previous: (p: Previous | undefined) => Previous | undefined; prints: Prints }

/* extra: names that are public though not in the catalog (packages of the list of malicious ones). */
export function redaction(original: Snapshot, salt: string, username?: string, extra: string[] = []): Redaction {
  // Two names with the same placeholder would become one thing: with a clash, longer placeholders for all.
  for (const size of [6, 12, 32]) { const r = attempt(original, salt, username, extra, size); if (r) return r; }
  throw new Error('no placeholders without a clash');
}
function attempt(original: Snapshot, salt: string, username: string | undefined, extra: string[], size: number): Redaction | undefined {
  const pub = publicNames(), packages = new Set([...pub.packages, ...extra.map(x => x.toLowerCase())]);
  const given = new Map<string, string>();
  let clash = false;
  const h = (s: string) => {
    const out = createHash('sha256').update(salt + ':redact:' + s).digest('hex').slice(0, size);
    if ((given.get(out) ?? s) !== s) clash = true;
    given.set(out, s);
    return out;
  };
  const plain = (w: string) => /^\d{1,4}$/.test(w) || NAMED.test(w) || (/^[\x21-\x7e]{1,2}$/.test(w)) || pub.words.has(w.toLowerCase());
  const isPublic = (w: string) => { const p = humps(w); return plain(w) || (p.length > 1 && p.every(x => /^\d{1,4}$/.test(x) || pub.words.has(x.toLowerCase()))); };
  const hide = (w: string) => { const p = `${WORD.name}${h(w.toLowerCase())}`; return /\p{Lu}/u.test(w) && w === w.toUpperCase() ? p.toUpperCase() : p; };
  const TOKEN = new RegExp(`${PLACED}|[\\p{L}\\p{N}]+`, 'gu');
  const user = username && username.length > 2 ? new RegExp(`(?<![\\p{L}\\p{N}])${username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu') : null;
  /* Any text: every word that is not public. */
  const strict = (s: string) => (user ? s.replace(user, WORD.user) : s).replace(TOKEN, w => (w.includes('-') || isPublic(w) ? w : hide(w)));

  const seg = (x: string) => (KEEP.has(x) || /^[A-Za-z]:?$|^\.{1,2}$/.test(x) ? x : x.includes('*') || x.includes('…') ? strict(x)
    : /^.+\.[A-Za-z0-9]{1,5}$/.test(x) ? `file-${h(x.toLowerCase())}${x.slice(x.lastIndexOf('.'))}` : `${WORD.folder}-${h(x.toLowerCase())}`);
  const seen = new Map<string, string>();
  const path = (p: string) => {
    const out = p.split(/([\\/])/).map(part => (part === '/' || part === '\\' || part === '' ? part : seg(part))).join('');
    if (p.length > 3) seen.set(p, out);
    return out;
  };
  /* A sentence or a configuration key: the paths it quotes first, with either separator, then every word. */
  const text = (s: string) => {
    let out = s;
    for (const k of [...seen.keys()].sort((a, b) => b.length - a.length)) { const v = seen.get(k)!;
      for (const [x, y] of [[k, v], [k.replace(/\//g, '\\'), v.replace(/\//g, '\\')], [k.replace(/\\/g, '/'), v.replace(/\\/g, '/')]]) if (out.includes(x)) out = out.split(x).join(y); }
    return strict(out);
  };
  const host = (x: string) => (pub.hosts.has(x) ? x : x.replace(/(?<![\w.])\d{1,3}(?:\.\d{1,3}){3}(?![\w.])/g, ip => `${WORD.name}${h(ip)}`).replace(TOKEN, w => (isPublic(w) ? w : hide(w))));
  const pack = (x: string) => (packages.has(x.toLowerCase()) ? x : strict(x));
  /* The name of a cloud identity: whether it says production or administrator stays readable (R22). */
  const identity = (x: string) => x.replace(TOKEN, w => (isPublic(w) ? w : `${hide(w)}${PROD_NAME.test(w) ? '-prod' : ''}${ADMIN_NAME.test(w) ? '-admin' : ''}`));
  /* An id, or a key made of ids, paths and names. The ids of spaces, instruction files, skills and grants come from the
     names of folders, where a common word is a name too: hidden whole. */
  const WHOLE = /^(st|ins|sk|grant)-[\s\S]+$/;
  const SEPARATE = /([|>]|\+(?=[a-z][\w-]*:))/;
  const ref = (x: string): string => {
    const m = WHOLE.exec(x), kind = /^([a-z][\w-]+):([\s\S]+)$/.exec(x);
    // The writers a person declared for a space take the id of the space (answers.ts).
    if (x.startsWith('declared-')) return `declared-${ref(x.slice(9))}`;
    if (SEPARATE.test(x)) return x.split(SEPARATE).map(p => (/^[|>+]$/.test(p) || !p ? p : ref(p))).join('');
    return m ? `${m[1]}-${h(x)}`
      : kind ? `${kind[1]}:${ref(kind[2])}` : /^(?:~|\/|[A-Za-z]:[\\/])/.test(x) ? path(x) : strict(x);
  };
  /* A permission rule: the tool, then what it is about. What it lets a platform do must not change. */
  const rule = (r: string): string => {
    const { tool, spec } = ruleParts(r), t = strict(tool);
    if (spec === undefined) return tool === r.trim() ? t : text(r);
    const inner = /^(?:Read|Edit|Write|MultiEdit|NotebookEdit|Glob|Grep)$/.test(tool) ? path(spec) : /^WebFetch$/.test(tool) ? host(spec) : text(spec);
    const out = `${t}(${inner})`, same = (x: string) => [false, true].every(e => { const a = ruleEffect(r, e), b = ruleEffect(x, e); return a.out === b.out && a.act === b.act; });
    return same(out) ? out : [`${t}(${hide(spec)})`, `${t}(${hide(spec)} *)`, `${t}(git clone *)`, `${t}(git push *)`, `${t}(*)`].find(same) ?? out;
  };
  const isRule = (key: string) => /(?:^|\.)permissions\.(?:allow|ask|deny)$|^prefix_rule$|autoApprove|excludedCommands$/i.test(key);
  /* The value of a configuration key: a list is written as JSON, and can be cut. */
  const value = (key: string, v: string): string => {
    if (v === NOT_RECORDED) return v;
    const one = (x: unknown) => (typeof x !== 'string' ? x : isRule(key) ? rule(x) : /^(?:~|\/|[A-Za-z]:[\\/])/.test(x) ? path(x) : text(x));
    if (v.startsWith('[')) try { return JSON.stringify((JSON.parse(v) as unknown[]).map(one)); } catch { return text(v); }
    return String(one(v));
  };
  /* A note of the coverage: the sentence is ours, the names in it are not. */
  const detail = (s: string) => {
    for (const [re] of DETAILS) { const m = re.exec(s); if (m) return m.slice(1).filter(Boolean).reduce((t, g) => t.split(g).join(/^[~/]|^[A-Za-z]:[\\/]/.test(g) ? path(g) : text(g)), s); }
    return text(s);
  };

  /* What to do with each text of the snapshot, by its place. A place not listed here is read word by word. */
  const same = (x: string) => x;
  const BY_PLACE: Record<string, (x: string, o: Record<string, unknown>) => string> = {};
  const put = (places: string, f: (x: string, o: Record<string, unknown>) => string) => words(places).forEach(p => { BY_PLACE[p] = f; });
  put(`schema_version collector.name collector.version collected_at host.os host.os_version clients.kind clients.version clients.permissions.mode clients.permissions.mode_source clients.account_connectors.evidence
    clients.hooks.origin clients.hooks.signals clients.hooks.digest clients.endpoints.kind clients.endpoints.scope clients.endpoints.place mcp_servers.scope mcp_servers.transport mcp_servers.version mcp_servers.flags instructions.kind instructions.scope instructions.signals instructions.digest skills.source skills.signals skills.digest
    stores.kind grants.grantee.kind secrets.kind credential_stores.kind identities.kind identities.fingerprint agents.defined_by agents.origin agents.permission_mode agents.signals agents.digest agents.runs_on agents.evidence
    agents.confidence grants.grantee.state cloud.collected_at fingerprints.scheme fingerprints.salt_id coverage.searched.source coverage.searched.status coverage.searched.sha256 coverage.searched.modified`, same);
  put(`clients.id clients.identity clients.mcp_servers clients.instructions clients.skills mcp_servers.id mcp_servers.client instructions.id instructions.client instructions.store skills.id skills.client skills.store
    stores.id grants.id grants.client secrets.id secrets.client secrets.mcp_server credential_stores.id identities.id agents.id agents.client agents.store agents.instructions agents.skills agents.repositories grants.grantee.agent`, ref);
  put(`clients.config_files clients.working_folders clients.permissions.evidence.file clients.sandbox.filesystem.allow_read clients.sandbox.filesystem.deny_read clients.sandbox.filesystem.allow_write
    clients.sandbox.filesystem.deny_write clients.auto_approved_mcp.file clients.session_data.folder clients.session_data.retention_set_in.file clients.session_data.persist_set_in.file clients.session_data.git_repo
    clients.pending_mcp.file clients.hooks.script clients.endpoints.file mcp_servers.allowed_paths instructions.path instructions.mentions skills.path stores.location grants.folders secrets.file credential_stores.path agents.path
    coverage.searched.location`, path);
  put('clients.permissions.allow clients.permissions.deny clients.permissions.ask agents.tools agents.denied_tools agents.allowed_tools skills.allowed_tools', rule);
  put('clients.sandbox.network.allowed_domains mcp_servers.url_host clients.pending_mcp.url_host clients.endpoints.host', host);
  put('mcp_servers.package clients.pending_mcp.package', pack);
  put('credential_stores.identities credential_stores.default_identity', identity);
  // A variable that chooses an identity holds its name, or the file it is in (KUBECONFIG).
  put('clients.credential_selectors.value mcp_servers.credential_selectors.value', x => (/^(?:~|\/|[A-Za-z]:[\\/])/.test(x) ? path(x) : identity(x)));
  put('clients.sandbox.excluded_commands', x => { const r = rule(`Bash(${x})`); return r.slice(5, -1); });
  put('clients.permissions.evidence.value clients.auto_approved_mcp.value coverage.searched.keys.value', (x, o) => value(String(o.key ?? ''), x));
  put('coverage.searched.detail', detail);
  put('coverage.not_covered.area', x => (Object.hasOwn(NOT_COVERED_IT, x) ? x : text(x)));
  put('coverage.not_covered.reason', (x, o) => (Object.hasOwn(NOT_COVERED_IT, String(o.area)) ? x : text(x)));
  put('stores.label', (x, o) => (o.location === '~' ? x : `${o.kind === 'git-repo' ? 'repository' : WORD.folder}-${h(x.toLowerCase())}`));
  put('stores.remotes', x => x.split('/').map((p, i) => (i ? `${WORD.name}${h(p.toLowerCase())}` : host(p))).join('/'));
  put('grants.grantee.ref', (x, o) => (o.kind === 'other' ? x : `${o.kind === 'routine' ? 'routine' : WORD.session}-${h(x)}`));

  const walk = (v: unknown, at: string, parent: Record<string, unknown>): unknown => {
    if (typeof v === 'string') return (BY_PLACE[at] ?? text)(v, parent);
    if (Array.isArray(v)) return v.map(x => walk(x, at, parent));
    if (v && typeof v === 'object') { const o = v as Record<string, unknown>; return Object.fromEntries(Object.keys(o).map(k => [k, walk(o[k], at ? `${at}.${k}` : k, o)])); }
    return v;
  };
  // Every path first, so that the texts that quote one get its placeholder; what other tools add is left out.
  const { extensions: _, ...s } = structuredClone(original) as Snapshot & { extensions?: unknown };
  const paths = (v: unknown, at: string): void => {
    if (typeof v === 'string') { if (BY_PLACE[at] === path) path(v); } else if (Array.isArray(v)) v.forEach(x => paths(x, at));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => paths(x, at ? `${at}.${k}` : k));
  };
  paths(s, '');
  const snapshot = walk(s, '', {}) as Snapshot;

  const keys = <T>(o: Record<string, T> | undefined, f: (k: string) => string, g: (v: T) => T = v => v) => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [f(k), g(v)])) : undefined);
  const person = (x: string) => `${WORD.person}-${h(x.toLowerCase())}`;
  /* The answers are written by element: the same placeholders, so they still apply. A decision on a cause is kept under the
     id of the cause, which comes from the names: raw gives the assessment with the real ones. */
  const answers: Redaction['answers'] = (a, raw) => {
    if (!a) return a;
    const causes = Object.keys(a.treatment ?? {}).some(k => k.startsWith('cause:')) ? new Map((raw?.().causes ?? []).map(c => [`cause:${c.id}`, `cause:${causeId(c.rule, ref(c.key))}`])) : undefined;
    const parts: Partial<Answers> = {
      meta: a.meta && { ...a.meta, ...(a.meta.responder ? { responder: person(a.meta.responder) } : {}) },
      stores: keys(a.stores, path), connectors: keys(a.connectors, strict), needs: keys(a.needs, ref), owners: keys(a.owners, ref, v => (v ? person(v) : v)), grants_needed: keys(a.grants_needed, ref),
      agents: keys(a.agents, strict, v => ({ ...v, ...(v.writes ? { writes: v.writes.map(path) } : {}) })),
      calibration: keys(a.calibration, x => x, v => (Array.isArray(v) ? v.map(ref) : keys(v, ref)!)),
      treatment: keys(a.treatment, k => causes?.get(k) ?? ref(k)),
    };
    return { ...a, ...Object.fromEntries(Object.entries(parts).filter(([, v]) => v !== undefined)) };
  };
  // The fingerprints that tell what changed since the previous scan are taken on the real names, in both scans, and hidden.
  const print = (x: string) => createHash('sha256').update(salt + ':print:' + x).digest('hex').slice(0, 12);
  const hiddenPrints = (p: Partial<Prints>): Partial<Prints> => ({ ...(p.fingerprints ? { fingerprints: keys(p.fingerprints, ref, print)! } : {}), ...(p.components ? { components: keys(p.components, ref, v => keys(v as Record<string, string>, x => x, print)!)! } : {}),
    ...(p.texts ? { texts: keys(p.texts, ref, print)! } : {}), ...(p.salt ? { salt: print(p.salt).slice(0, 8) } : {}) });
  const previous: Redaction['previous'] = p => p && {
    ...(p.at ? { at: p.at } : {}), ...(p.versions ? { versions: p.versions } : {}), ...hiddenPrints(p),
    causes: p.causes.map(c => ({ ...c, id: causeId(c.rule, ref(c.key)), key: ref(c.key), findings: c.findings.map(f => `${c.rule}-${print(f).slice(0, 8)}`), ...(c.entities ? { entities: c.entities.map(ref) } : {}) })),
    ...(p.knowledge ? { knowledge: p.knowledge.map(k => ({ ...k, value: ref(k.value) })) } : {}), ...(p.inventory ? { inventory: p.inventory.map(ref).sort() } : {}),
    ...(p.risks ? { risks: p.risks.map(r => {
      // The id of a risk is its kind with what it is about, without some signs: made again from the hidden parts.
      const keyOf = (agent: string | null, subject: string) => [`${r.kind}|${subject}`, `${r.kind}|${agent}|${subject}`, `${r.kind}|${agent}`];
      const agent = r.agent && ref(r.agent), subject = r.kind === 'credential' ? r.subject.split(', ').map(ref).join(', ') : ref(r.subject), i = keyOf(r.agent, r.subject).findIndex(k => riskId(k) === r.id);
      return { ...r, id: i < 0 ? `RK-${r.kind}|${print(r.id)}` : riskId(keyOf(agent, subject)[i]), agent, subject };
    }) } : {}),
  };
  const prints = hiddenPrints(printsOf(original)) as Prints;
  return clash ? undefined : { snapshot, answers, previous, prints };
}

export const redactSnapshot = (snap: Snapshot, salt: string, username?: string): Snapshot => redaction(snap, salt, username).snapshot;
