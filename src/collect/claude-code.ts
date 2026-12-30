/* Claude Code: settings (managed > local > user), state file (only projects, MCP servers, connector traces,
   account email as fingerprint), instruction files, sub-agents and skills, user level and per project. */
import { agentsInInstructions } from './agents-in-instructions.ts';
import { claudeAddresses } from './endpoints.ts';
import { RUN_ANYWAY, commandFieldsFrom, hooksFrom } from './hooks.ts';
import { enabledPlugins, plugins, toolList } from './plugins.ts';
import { commandName, header, skill } from './skills.ts';
import type { SkillSource } from './skills.ts';
import type { Builder } from './builder.ts';
import { filesUnder, imported, instruction } from './instructions.ts';
import type { Doc, InstructionKind } from './instructions.ts';
import { safeHost, safeRule } from './safe.ts';
import { SYNC_NAME, basename, claimsReadOnly, claudeDir, dirname, fileSize, frontmatter, installedVersion, instructionSignals, isDir, isFile, join, list, obj, onNetwork, read, readJson, strs, tilde, untilde } from './util.ts';

import { connectorKey, mcpRule } from '../engine/engine.ts';
import { ruleEffect, ruleParts } from '../engine/permissions.ts';

const SRC = 'claude-code';
/* auto: a model reviews the actions; dontAsk: what is not allowed beforehand is refused; manual: another name of default. */
const MODES: Record<string, string> = { default: 'ask', manual: 'ask', acceptEdits: 'accept-edits', plan: 'plan', auto: 'filtered', bypassPermissions: 'bypass', dontAsk: 'listed' };
/* From the most open to the most closed, as the engine weighs them. */
const WORST = ['bypass', 'auto', 'unknown', 'filtered', 'accept-edits', 'listed', 'ask', 'plan'];
/* The tools every installation has (docs/clients.md): the ones the catalog describes. PowerShell is on by default on
   Windows, elsewhere a variable turns it on. */
const TOOLS = ['Bash', 'Edit', 'Glob', 'Grep', 'Monitor', 'NotebookEdit', 'Read', 'WebFetch', 'WebSearch', 'Write'];
const older = (v: string, than: number[]) => { const x = v.split('.').map(n => parseInt(n, 10) || 0); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== than[i]) return (x[i] ?? 0) < than[i]; return false; };

export function claudeCode(b: Builder) {
  const { env, cov } = b;
  const dir = claudeDir(env);
  // Managed settings on Windows sit under Program Files; Claude Code no longer reads the old ProgramData path.
  const managedDir = env.os === 'windows' ? join(env.programFiles, 'ClaudeCode') : env.os === 'macos' ? '/Library/Application Support/ClaudeCode' : '/etc/claude-code';
  const legacy = env.os === 'windows' ? join(env.programData, 'ClaudeCode', 'managed-settings.json') : '';
  if (legacy && isFile(legacy)) cov.log(SRC, legacy, 'skipped', 'old path of the managed settings: Claude Code no longer reads it');
  const files = [join(managedDir, 'managed-settings.json'), join(dir, 'settings.local.json'), join(dir, 'settings.json')];
  const [managed, local, user] = files.map(f => readJson(cov, SRC, f));
  // The state file next to the home folder, or inside a folder moved with CLAUDE_CONFIG_DIR when it is there.
  const statePath = env.claudeDir && isFile(join(env.claudeDir, '.claude.json')) ? join(env.claudeDir, '.claude.json') : join(env.home, '.claude.json');
  const state = readJson(cov, SRC, statePath);
  if (!managed && !user && !local && !state && !isDir(dir)) return;

  const id = 'claude-code';
  const settings = [managed, local, user].filter((x): x is Record<string, unknown> => !!x);
  [managed, local, user].forEach((s, i) => { if (s) b.settingsSecrets(id, s.env, files[i]); });
  const allow: string[] = [], deny: string[] = [], ask: string[] = [];
  /* Every place that sets a mode, in the order the files win: managed, local, user; in a project, local over shared. */
  const modes: { file: string; raw: string; project?: string }[] = [];
  // Where the approval mode and the rules that skip it or force it come from: the report cites file and key (C3).
  const permEvidence: { file: string; key: string; value: string }[] = [];
  const autoMcp: { file: string; key: string; value: string }[] = [];
  /* Deny and ask rules of a project settings file hold in that project only. The platform is one node, so they count
     for it only when every project listed has them; allows and modes of any project count everywhere (conservative). */
  const projectRules: { file: string; deny: string[]; ask: string[] }[] = [];
  const addPerms = (p: Record<string, unknown>, file: string, project?: string) => {
    // A rule holds the command as it was approved, with any password in it: its credentials are named (R12), and only its
    // safe form (program, subcommand, options, host, path, wildcard) is kept.
    for (const k of ['allow', 'deny', 'ask']) b.permissionSecrets(id, `permissions.${k}`, strs(p[k]), file);
    const rules = { allow: strs(p.allow).map(safeRule), deny: strs(p.deny).map(safeRule), ask: strs(p.ask).map(safeRule) };
    allow.push(...rules.allow);
    if (project) { const r = projectRules.find(x => x.file === project) ?? (projectRules.push({ file: project, deny: [], ask: [] }), projectRules[projectRules.length - 1]); r.deny.push(...rules.deny); r.ask.push(...rules.ask); }
    else { deny.push(...rules.deny); ask.push(...rules.ask); }
    if (typeof p.defaultMode === 'string') modes.push({ file, raw: p.defaultMode, ...(project ? { project } : {}) });
    // The rules that let something leave or change without asking, and the ones that ask for every use of a tool.
    for (const a of [...new Set(rules.allow)].filter(a => { const e = ruleEffect(a, true); return e.out || e.act || mcpRule(a); })) permEvidence.push({ file: tilde(env, file), key: 'permissions.allow', value: a });
    for (const a of [...new Set(rules.ask)].filter(a => { const { spec } = ruleParts(a); return !spec || /^\*+$/.test(spec); })) permEvidence.push({ file: tilde(env, file), key: 'permissions.ask', value: a });
    // MCP tools allowed without asking (2.4): a whole server (mcp__name) or every tool of one (mcp__name__*).
    for (const a of rules.allow.filter(a => /^mcp__[^_].*?(__\*)?$/.test(a) && (!/__/.test(a.slice(5)) || a.endsWith('__*')))) autoMcp.push({ file: tilde(env, file), key: 'permissions.allow', value: a });
  };
  const autoAll = (s: Record<string, unknown>, file: string) => { if (s.enableAllProjectMcpServers === true) autoMcp.push({ file: tilde(env, file), key: 'enableAllProjectMcpServers', value: 'true' }); };
  [managed, local, user].forEach((s, i) => { if (s) { addPerms(obj(s.permissions), files[i]); autoAll(s, files[i]); } });
  const sb = obj(settings.find(s => s.sandbox)?.sandbox);
  const sbFs = obj(sb.filesystem), sbNet = obj(sb.network);
  const enabled = sb.enabled === true;

  const configFiles = cov.searched.filter(x => x.source === SRC && x.status === 'found').map(x => x.location);
  // Version (1.8): native installer (versioned folders) or the npm package, wherever it is installed.
  const npmRoots = env.os === 'windows' ? [join(env.appData, 'npm', 'node_modules')] : ['/usr/local/lib/node_modules', '/opt/homebrew/lib/node_modules', join(env.home, '.npm-global', 'lib', 'node_modules')];
  const version = installedVersion(cov, SRC, [{ dirs: join(env.home, '.local', 'share', 'claude', 'versions') },
    ...npmRoots.map(r => ({ package: join(r, '@anthropic-ai', 'claude-code', 'package.json') }))]);
  const client: Record<string, unknown> = { id, kind: 'claude-code', label: 'Claude Code', ...(version ? { version } : {}), config_files: [] as string[] };

  // Identity: the account email, only as a salted fingerprint.
  const email = obj(state?.oauthAccount).emailAddress;
  if (typeof email === 'string') {
    b.identities.push({ id: 'id-claude-code-account', kind: 'web-account', label: 'Claude account used by Claude Code', fingerprint: b.fp(email.trim().toLowerCase()) });
    client.identity = 'id-claude-code-account';
  }

  /* Servers and connectors turned off: for everyone (deniedMcpServers, by name, address or command) or in every project
     listed (disabledMcpServers). One turned off in some projects only still runs in the others: it counts. */
  const denied = settings.flatMap(s => (Array.isArray(s.deniedMcpServers) ? s.deniedMcpServers : []).map(obj));
  const offLists = Object.entries(obj(state?.projects)).filter(([p]) => isDir(p)).map(([, x]) => strs(obj(x).disabledMcpServers).map(connectorKey));
  const everywhere = (n: string) => offLists.length > 0 && offLists.every(l => l.includes(connectorKey(n)));
  const address = (pattern: string, url: unknown) => typeof url === 'string' && new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(url);
  const turnedOff = (n: string, raw?: unknown) => everywhere(n) || denied.some(d => (typeof d.serverName === 'string' && connectorKey(d.serverName) === connectorKey(n))
    || (typeof d.serverUrl === 'string' && address(d.serverUrl, obj(raw).url)) || (Array.isArray(d.serverCommand) && JSON.stringify(strs(d.serverCommand)) === JSON.stringify([obj(raw).command, ...strs(obj(raw).args)])));
  const servers: string[] = [];
  const addServer = (n: string, raw: unknown, scope: 'user' | 'project', file: string, off = false) => {
    if (off || turnedOff(n, raw)) { cov.log(SRC, file, 'skipped', `server "${n}" turned off in the settings: not counted`); return; }
    servers.push(b.mcp(id, n, raw, scope, file));
  };
  const pending: Record<string, unknown>[] = [];
  for (const [n, raw] of Object.entries(obj(state?.mcpServers)).sort()) addServer(n, raw, 'user', statePath);
  const instr: string[] = [], skills: string[] = [], hooks: Record<string, unknown>[] = [];
  // Instruction texts stay in memory only, to recognise the agents they define; they are never written out.
  const docs: Doc[] = [];
  const addInstruction = (file: string, scope: 'user' | 'project' | 'managed', store?: string, kind: InstructionKind = 'claude-md') => {
    const iid = instruction(b, id, file, kind, scope, store, kind === 'memory' ? undefined : docs);
    if (iid === undefined || instr.includes(iid)) return;
    instr.push(iid);
    // What the file imports with @path is read with it.
    if (kind === 'claude-md') for (const f of imported(b, file, docs.at(-1)!.text)) addInstruction(f, scope, b.storeOf(f), /AGENTS\.md$/.test(f) ? 'agents-md' : 'other');
  };
  /* The instruction files of one level: CLAUDE.md, the rules folder, the commands (they are skills). */
  const quiet = managed?.allowManagedPermissionRulesOnly === true, still = settings.some(s => s.disableSkillShellExecution === true);
  const addSkill = (file: string, name: string, source: SkillSource, whole: boolean, store?: string) => {
    const k = skill(b, id, file, name, source, { store, whole, quiet, still, vars: source === 'project' && store ? { CLAUDE_PROJECT_DIR: untilde(env, String(b.stores.find(s => s.id === store)?.location ?? '')) } : {} });
    skills.push(k.id); hooks.push(...k.hooks);
  };
  const addCommands = (folder: string, source: 'user' | 'project', store?: string) => filesUnder(folder, /\.md$/i).forEach(file => addSkill(file, commandName(file), source, false, store));
  const addAgents = (folder: string, origin: 'user' | 'project', store?: string) => {
    for (const file of filesUnder(folder, /\.md$/i)) {
      const f = basename(file);
      let fm: Record<string, string> = {}, body = '';
      try { body = read(file); fm = frontmatter(body); cov.log(SRC, file, 'found'); } catch { cov.log(SRC, file, 'unreadable'); continue; }
      const tools = fm.tools ? toolList(fm.tools) : undefined, without = fm.disallowedTools ? toolList(fm.disallowedTools) : undefined;
      const signals = instructionSignals(body);
      b.agents.push({ id: b.ids.make('ag', fm.name || f.replace(/\.md$/, '')), client: id, name: fm.name || f.replace(/\.md$/, ''),
        defined_by: 'subagent-file', origin, path: tilde(env, file), ...(store ? { store } : {}), ...(tools ? { tools } : {}), ...(without ? { denied_tools: without } : {}),
        ...(fm.permissionMode ? { permission_mode: MODES[fm.permissionMode] ?? 'unknown' } : {}), ...(claimsReadOnly(body) ? { claims_read_only: true } : {}), ...(signals.length ? { signals } : {}), digest: b.print(body) });
      hooks.push(...hooksFrom(b, file, header(body), origin, {}, `agent ${fm.name || commandName(file)}`));
    }
  };
  const addSkills = (folder: string, source: SkillSource, store?: string) => list(folder).filter(d => isFile(join(folder, d, 'SKILL.md'))).forEach(d => addSkill(join(folder, d, 'SKILL.md'), d, source, true, store));

  // Policy of the machine and user level.
  if (isFile(join(managedDir, 'CLAUDE.md'))) addInstruction(join(managedDir, 'CLAUDE.md'), 'managed');
  addSkills(join(managedDir, '.claude', 'skills'), 'managed');
  addInstruction(join(dir, 'CLAUDE.md'), 'user');
  filesUnder(join(dir, 'rules'), /\.md$/i).forEach(f => addInstruction(f, 'user', undefined, 'rules'));
  addAgents(join(dir, 'agents'), 'user');
  addSkills(join(dir, 'skills'), 'user');
  addCommands(join(dir, 'commands'), 'user');
  // Automatic memory: notes Claude Code writes and reads again at every session, on unless a setting turns it off.
  if (!settings.some(s => s.autoMemoryEnabled === false || /^(1|true)$/i.test(String(obj(s.env).CLAUDE_CODE_DISABLE_AUTO_MEMORY ?? '')))) {
    const own = settings.map(s => s.autoMemoryDirectory).find((x): x is string => typeof x === 'string');
    for (const f of (own ? [join(own.replace(/^~(?=[\\/])/, env.home), 'MEMORY.md')] : list(join(dir, 'projects')).map(p => join(dir, 'projects', p, 'memory', 'MEMORY.md'))).filter(isFile)) addInstruction(f, 'user', undefined, 'memory');
  }
  hooks.unshift(...hooksFrom(b, files[0], managed, 'managed', {}), ...hooksFrom(b, files[1], local, 'user', {}), ...hooksFrom(b, files[2], user, 'user', {}),
    ...commandFieldsFrom(b, managed, 'managed', {}), ...commandFieldsFrom(b, local, 'user', {}), ...commandFieldsFrom(b, user, 'user', {}));
  const allSettings: (Record<string, unknown> | undefined)[] = [...settings];
  // The variables of the settings, managed first, to find the addresses the sessions are sent to.
  const sends: Parameters<typeof claudeAddresses>[2] = [managed, local, user].flatMap((s, i) => (s ? [{ env: obj(s.env), file: files[i], scope: i ? 'user' as const : 'managed' as const }] : []));

  // Projects: only the folders Claude Code lists, never a disk walk.
  const working: string[] = [];
  for (const [p, rawProj] of Object.entries(obj(state?.projects)).sort()) {
    const proj = obj(rawProj);
    if (!cov.folder(SRC, p, 'project folder listed by Claude Code no longer exists')) {
      // It works there all the same, whatever its settings say: a space it reads and writes.
      if (onNetwork(p)) { working.push(tilde(env, p)); b.store(p); }
      continue;
    }
    working.push(tilde(env, p));
    const store = b.store(p);
    const offHere = strs(proj.disabledMcpServers).map(connectorKey);
    for (const [n, raw] of Object.entries(obj(proj.mcpServers)).sort()) addServer(n, raw, 'project', statePath, offHere.includes(connectorKey(n)));
    // Each value keeps the file it was read from: settings.json is shared with the repository, settings.local.json is not.
    const projFiles = ['settings.json', 'settings.local.json'].map(f => join(p, '.claude', f)).map(file => ({ file, s: readJson(cov, SRC, file) })).filter((x): x is { file: string; s: Record<string, unknown> } => !!x.s);
    const projSettings = projFiles.map(x => x.s);
    if (!projectRules.some(x => x.file === p)) projectRules.push({ file: p, deny: [], ask: [] });
    projFiles.forEach(({ file, s }) => { addPerms(obj(s.permissions), file, p); autoAll(s, file); b.settingsSecrets(id, s.env, file); });
    b.sharedDeny.set(store, strs(obj(projFiles.find(x => x.file.endsWith('settings.json'))?.s.permissions).deny).map(r => ruleParts(r)).filter(r => !mcpRule(r.tool) && (!r.spec || /^\*+$/.test(r.spec))).map(r => r.tool));
    projFiles.forEach(({ file, s }) => hooks.push(...hooksFrom(b, file, s, 'project', { CLAUDE_PROJECT_DIR: p }), ...commandFieldsFrom(b, s, 'project', { CLAUDE_PROJECT_DIR: p })));
    projFiles.forEach(({ file, s }) => sends.push({ env: obj(s.env), file, scope: 'project' }));
    allSettings.push(...projSettings);
    // Project servers in .mcp.json run only once approved: configured is not enabled.
    const mcpFile = join(p, '.mcp.json');
    const mcp = readJson(cov, SRC, mcpFile);
    const all = [...settings, ...projSettings].some(s => s.enableAllProjectMcpServers === true);
    const ok = new Set([...strs(proj.enabledMcpjsonServers), ...[...settings, ...projSettings].flatMap(s => strs(s.enabledMcpjsonServers))]);
    const off = new Set([...strs(proj.disabledMcpjsonServers), ...[...settings, ...projSettings].flatMap(s => strs(s.disabledMcpjsonServers))]);
    for (const [n, raw] of Object.entries(obj(mcp?.mcpServers)).sort()) {
      if (off.has(n) || !(all || ok.has(n))) { cov.log(SRC, mcpFile, 'skipped', `server "${n}" configured but not approved`); pending.push(b.pending(id, n, raw, mcpFile)); continue; }
      addServer(n, raw, 'project', mcpFile, offHere.includes(connectorKey(n)));
    }
    // CLAUDE.md of the project, with its other names; AGENTS.md only when none of them is there.
    const own = [join(p, '.claude', 'CLAUDE.md'), join(p, 'CLAUDE.local.md')].filter(isFile);
    addInstruction(join(p, 'CLAUDE.md'), 'project', store);
    own.forEach(f => addInstruction(f, 'project', store));
    if (!own.length && !isFile(join(p, 'CLAUDE.md')) && isFile(join(p, 'AGENTS.md'))) addInstruction(join(p, 'AGENTS.md'), 'project', store, 'agents-md');
    // The folders above the project are read at the start too, up to the root of the disk.
    for (let up = dirname(p), last = p; up !== last; last = up, up = dirname(up)) for (const f of ['CLAUDE.md', 'CLAUDE.local.md'].map(n => join(up, n)).filter(isFile)) addInstruction(f, 'project', b.storeOf(f));
    filesUnder(join(p, '.claude', 'rules'), /\.md$/i).forEach(f => addInstruction(f, 'project', store, 'rules'));
    addAgents(join(p, '.claude', 'agents'), 'project', store);
    addSkills(join(p, '.claude', 'skills'), 'project', store);
    addCommands(join(p, '.claude', 'commands'), 'project', store);
  }

  agentsInInstructions(b, id, docs);
  const fromPlugins = plugins(b, id, enabledPlugins(allSettings), still);
  servers.push(...fromPlugins.servers); skills.push(...fromPlugins.skills); hooks.push(...fromPlugins.hooks);
  // Hooks turned off, or only those of the administrator: the others do not run. The HTTP ones only towards the addresses
  // a list allows, when there is one.
  const off = [managed, local, user].findIndex((s, i) => !!s && (typeof s.disableAllHooks === 'boolean' || (i === 0 && s.allowManagedHooksOnly === true)));
  const onlyManaged = off >= 0 && ([managed, local, user][off]!.disableAllHooks === true || (off === 0 && managed!.allowManagedHooksOnly === true));
  const running = hooks.filter(h => !onlyManaged || h.origin === 'managed' || RUN_ANYWAY.has(String(h.event)));
  const lists = allSettings.filter(s => Array.isArray(s?.allowedHttpHookUrls)).map(s => strs(s!.allowedHttpHookUrls)), before = b.addresses.length;
  b.addresses = b.addresses.filter(a => a.kind !== 'events' || ((!onlyManaged || a.scope === 'managed') && (!lists.length || lists.flat().some(u => address(u, a.url)))));
  const stopped = hooks.length - running.length + before - b.addresses.length;
  if (stopped) cov.log(SRC, files[Math.max(0, off)], 'skipped', `${stopped} hooks turned off in the settings: not counted`);
  claudeAddresses(b, id, [...sends, ...(env.vars ? [{ env: env.vars, scope: 'environment' as const }] : [])]);

  // Connectors of the claude.ai account ever connected from this machine: a trace, not the current state.
  const noConnectors = settings.some(s => s.disableClaudeAiConnectors === true || /^(0|false)$/i.test(String(obj(s.env).ENABLE_CLAUDEAI_MCP_SERVERS ?? '')));
  b.connectorOff = n => noConnectors || turnedOff(n);
  const ever = strs(state?.claudeAiMcpEverConnected).sort(), traces = ever.filter(n => !b.connectorOff(n));
  if (ever.length > traces.length) cov.log(SRC, statePath, 'skipped', `${ever.length - traces.length} account connectors turned off in the settings: not counted`);
  if (traces.length) client.account_connectors = traces.map(name => ({ name, evidence: 'trace' }));
  if (pending.length) client.pending_mcp = pending;

  // Project deny and ask rules: kept for the platform only when every listed project has them; the others are logged.
  const common = (k: 'deny' | 'ask') => projectRules.length ? projectRules.map(r => new Set(r[k])).reduce((a, s) => new Set([...a].filter(x => s.has(x)))) : new Set<string>();
  const [cDeny, cAsk] = [common('deny'), common('ask')];
  deny.push(...cDeny); ask.push(...cAsk);
  for (const r of projectRules) {
    const only = [...new Set([...r.deny.filter(x => !cDeny.has(x) && !deny.includes(x)), ...r.ask.filter(x => !cAsk.has(x) && !ask.includes(x))])];
    if (only.length) cov.log(SRC, join(r.file, '.claude', 'settings.json'), 'found', `${only.length} deny or ask rules hold in this project only: not counted for the whole platform`);
  }

  /* Sessions (5a, 5b): how long transcripts are kept (cleanupPeriodDays: managed, then local, then user settings;
     default 30 days), whether writing them is turned off, how many there are and whether the folder is synced or in a
     repository. Names, counts and sizes only: the transcripts are never opened. */
  const sessionDir = join(dir, 'projects');
  if (isDir(dir)) {
    const levels: [Record<string, unknown> | undefined, string][] = [[managed, files[0]], [local, files[1]], [user, files[2]]];
    const ret = levels.find(([s]) => !!s && Number.isInteger(s.cleanupPeriodDays) && (s.cleanupPeriodDays as number) >= 0);
    const off = levels.find(([s]) => !!s && /^(1|true|yes|on)$/i.test(String(obj(s.env).CLAUDE_CODE_SKIP_PROMPT_HISTORY ?? '')));
    let transcripts = 0, bytes = 0;
    for (const p of list(sessionDir)) for (const f of list(join(sessionDir, p)).filter(f => f.endsWith('.jsonl'))) {
      const n = fileSize(join(sessionDir, p, f));
      if (n !== undefined) { transcripts++; bytes += n; }
    }
    const count = (d: string) => list(join(dir, d)).length;
    const segs = sessionDir.replace(/\\/g, '/').split('/');
    const synced = segs.find(x => SYNC_NAME.test(x));
    const repo = [dir, sessionDir].find(d => isDir(join(d, '.git')));
    if (isDir(sessionDir)) cov.log(SRC, sessionDir, 'found', `${transcripts} session transcripts: counted, never opened`);
    client.session_data = { folder: tilde(env, sessionDir), retention_days: ret ? ret[0]!.cleanupPeriodDays : 30,
      ...(ret ? { retention_set_in: { file: tilde(env, ret[1]), key: 'cleanupPeriodDays' } } : {}),
      persist: !off, ...(off ? { persist_set_in: { file: tilde(env, off[1]), key: 'env.CLAUDE_CODE_SKIP_PROMPT_HISTORY' } } : {}),
      transcripts, bytes, history: isFile(join(dir, 'history.jsonl')), file_history: count('file-history'), paste_cache: count('paste-cache'),
      ...(synced ? { synced } : {}), ...(repo ? { git_repo: tilde(env, repo) } : {}) };
  }

  /* The mode sessions start with. One set in the files of the user (or of the machine) holds everywhere; a project can
     set its own, but not auto or bypassPermissions, which have no effect there. Without any, the installed version
     decides: auto, or a confirmation of each action on the versions before it and when auto mode is turned off. The
     platform is one: it takes the most open mode among the projects. */
  const turned = (key: string) => settings.some(s => s[key] === 'disable' || obj(s.permissions)[key] === 'disable');
  const noAuto = turned('disableAutoMode'), noBypass = turned('disableBypassPermissionsMode');
  const start = noAuto || (version && older(version, env.os === 'windows' ? [2, 1, 233] : [2, 1, 228])) ? 'ask' : 'filtered';
  const modeOf = (raw: string) => (raw === 'auto' && noAuto) || (raw === 'bypassPermissions' && noBypass) ? 'ask' : MODES[raw] ?? 'unknown';
  const general = modes.find(m => !m.project), fixed = general?.file === files[0];
  for (const m of modes.filter(m => m.project && /^(?:auto|bypassPermissions)$/.test(m.raw))) cov.log(SRC, m.file, 'found', `permissions.defaultMode = "${m.raw}" has no effect in a project file: not counted`);
  const byProject = fixed ? [] : projectRules.map(r => modes.filter(m => m.project === r.file && !/^(?:auto|bypassPermissions)$/.test(m.raw)).at(-1)).filter((m): m is typeof modes[0] => !!m);
  const inForce = [...(general ? [general] : []), ...byProject];
  const mode = [...inForce.map(m => modeOf(m.raw)), ...(general ? [] : [start])].sort((a, c) => WORST.indexOf(a) - WORST.indexOf(c))[0];
  const setters = inForce.filter(m => modeOf(m.raw) === mode);
  permEvidence.unshift(...setters.map(m => ({ file: tilde(env, m.file), key: 'permissions.defaultMode', value: m.raw })));
  const kept = new Set(ask);
  const shell = settings.map(s => obj(s.env).CLAUDE_CODE_USE_POWERSHELL_TOOL).find(x => x !== undefined);
  /* The network of the commands is limited when no command can leave the sandbox by itself and a site out of the list is
     refused or asked to a person. The socket of a container engine is a way out of it. */
  const excluded = strs(sb.excludedCommands).map(c => (c.includes('*') ? c : `${c} *`));
  const sockets = sbNet.allowAllUnixSockets === true || strs(sbNet.allowUnixSockets).some(x => /docker|podman|containerd/i.test(x));
  const closed = !sockets && (sbNet.strictAllowlist === true || mode !== 'bypass');
  Object.assign(client, {
    config_files: configFiles,
    ...(working.length ? { working_folders: working } : {}),
    ...(autoMcp.length ? { auto_approved_mcp: autoMcp } : {}),
    builtin_tools: [...TOOLS, ...((env.os === 'windows' ? !/^(0|false)$/i.test(String(shell ?? '')) : /^(1|true)$/i.test(String(shell ?? ''))) ? ['PowerShell'] : [])].sort(),
    permissions: { mode, mode_source: setters.length ? 'file' : 'default', allow: [...new Set(allow)].sort(), deny: [...new Set(deny)].sort(), ask: [...new Set(ask)].sort(), ...(permEvidence.length ? { evidence: permEvidence.filter(e => e.key !== 'permissions.ask' || kept.has(e.value)) } : {}) },
    sandbox: {
      present: Object.keys(sb).length > 0, enabled: Object.keys(sb).length ? enabled : false,
      ...(Object.keys(sbFs).length ? { filesystem: {
        ...(strs(sbFs.allowRead).length ? { allow_read: strs(sbFs.allowRead).map(p => tilde(env, p)) } : {}),
        ...(strs(sbFs.denyRead).length ? { deny_read: strs(sbFs.denyRead).map(p => tilde(env, p)) } : {}),
        ...(strs(sbFs.allowWrite).length ? { allow_write: strs(sbFs.allowWrite).map(p => tilde(env, p)) } : {}),
        ...(strs(sbFs.denyWrite).length ? { deny_write: strs(sbFs.denyWrite).map(p => tilde(env, p)) } : {}),
      } } : {}),
      // Commands can leave the sandbox unless allowUnsandboxedCommands is false: only then is the network a boundary.
      network: { restricted: !enabled ? false : sb.allowUnsandboxedCommands === false ? closed : null,
        ...(strs(sbNet.allowedDomains).length ? { allowed_domains: strs(sbNet.allowedDomains).map(safeHost) } : {}) },
      ...(excluded.length ? { excluded_commands: excluded.map(c => safeRule(`Bash(${c})`).slice(5, -1)) } : {}),
    },
    ...(servers.length ? { mcp_servers: servers } : {}),
    ...(instr.length ? { instructions: instr } : {}),
    ...(skills.length ? { skills } : {}),
    ...(running.length ? { hooks: running } : {}),
  });
  b.clients.push(client);
}
