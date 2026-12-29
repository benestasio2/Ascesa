/* Claude Code: settings (managed > local > user), state file (only projects, MCP servers, connector traces,
   account email as fingerprint), instruction files, sub-agents and skills, user level and per project. */
import { readFileSync } from 'node:fs';
import { agentsInInstructions } from './agents-in-instructions.ts';
import { commandFieldsFrom, enabledPlugins, hooksFrom, plugins, toolList } from './plugins.ts';
import type { Builder } from './builder.ts';
import { safeHost, safeRule } from './safe.ts';
import { claimsReadOnly, fileSize, frontmatter, installedVersion, instructionSignals, isDir, isFile, join, list, mentionedFolders, obj, readJson, readText, strs, SYNC_NAME, tilde, untilde } from './util.ts';

import { IRREV_ALLOW, mcpAllowed, NET_ALLOW } from '../engine/engine.ts';

const SRC = 'claude-code';
const MODES: Record<string, string> = { default: 'ask', acceptEdits: 'accept-edits', plan: 'plan', auto: 'auto', bypassPermissions: 'bypass', dontAsk: 'auto' };
const WORST = ['bypass', 'auto', 'accept-edits', 'unknown', 'plan', 'ask'];

export function claudeCode(b: Builder) {
  const { env, cov } = b;
  const dir = join(env.home, '.claude');
  // Managed settings on Windows sit under Program Files; Claude Code no longer reads the old ProgramData path.
  const managedDir = env.os === 'windows' ? join(env.programFiles, 'ClaudeCode') : env.os === 'macos' ? '/Library/Application Support/ClaudeCode' : '/etc/claude-code';
  const legacy = env.os === 'windows' ? join(env.programData, 'ClaudeCode', 'managed-settings.json') : '';
  if (legacy && isFile(legacy)) cov.log(SRC, legacy, 'skipped', 'old path of the managed settings: Claude Code no longer reads it');
  const files = [join(managedDir, 'managed-settings.json'), join(dir, 'settings.local.json'), join(dir, 'settings.json')];
  const [managed, local, user] = files.map(f => readJson(cov, SRC, f));
  const statePath = join(env.home, '.claude.json');
  const state = readJson(cov, SRC, statePath);
  if (!managed && !user && !local && !state && !isDir(dir)) return;

  const id = 'claude-code';
  const settings = [managed, local, user].filter((x): x is Record<string, unknown> => !!x);
  [managed, local, user].forEach((s, i) => { if (s) b.settingsSecrets(id, s.env, files[i]); });
  const allow: string[] = [], deny: string[] = [], ask: string[] = [];
  const modes: string[] = [];
  // Where the approval mode and broad shell allows come from: the report cites file and key (C3).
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
    if (typeof p.defaultMode === 'string') { modes.push(MODES[p.defaultMode] ?? 'unknown'); permEvidence.push({ file: tilde(env, file), key: 'permissions.defaultMode', value: p.defaultMode }); }
    // Broad shell allows, and allows of a network command with any argument (Bash(curl *)): both cancel the approval.
    for (const a of [...new Set(rules.allow)].filter(a => /^(Bash|PowerShell)(\(\*\))?$/.test(a) || NET_ALLOW.test(a) || IRREV_ALLOW.test(a) || mcpAllowed(a) !== null)) permEvidence.push({ file: tilde(env, file), key: 'permissions.allow', value: a });
    // MCP tools allowed without asking (2.4): a whole server (mcp__name) or every tool of one (mcp__name__*).
    for (const a of rules.allow.filter(a => /^mcp__[^_].*?(__\*)?$/.test(a) && (!/__/.test(a.slice(5)) || a.endsWith('__*')))) autoMcp.push({ file: tilde(env, file), key: 'permissions.allow', value: a });
  };
  const autoAll = (s: Record<string, unknown>, file: string) => { if (s.enableAllProjectMcpServers === true) autoMcp.push({ file: tilde(env, file), key: 'enableAllProjectMcpServers', value: 'true' }); };
  [managed, local, user].forEach((s, i) => { if (s) { addPerms(obj(s.permissions), files[i]); autoAll(s, files[i]); } });
  // The mode can be switched in each session: without a configured default it is unknown, not "ask".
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

  const servers: string[] = [];
  const pending: Record<string, unknown>[] = [];
  for (const [n, raw] of Object.entries(obj(state?.mcpServers)).sort()) servers.push(b.mcp(id, n, raw, 'user', statePath));
  const instr: string[] = [], skills: string[] = [];
  // Instruction texts stay in memory only, to recognise the agents they define; they are never written out.
  const docs: { file: string; text: string; dirs: string[] }[] = [];
  const addInstruction = (file: string, scope: 'user' | 'project', store?: string) => {
    const text = readText(cov, SRC, file);
    if (text === undefined) return;
    const base = untilde(env, tilde(env, join(file, '..')));
    const named = mentionedFolders(env, text, base);
    // A folder the text calls untrusted is still a space (agents read it), not a source of instructions.
    const mentions = mentionedFolders(env, text, base, { skipDistrusted: true });
    named.forEach(m => b.store(untilde(env, m)));
    docs.push({ file, text, dirs: named.map(m => untilde(env, m)) });
    const iid = b.ids.make('ins', `${SRC}-${tilde(env, file).replace(/^~\/?/, '')}`);
    const signals = instructionSignals(text);
    b.instructions.push({ id: iid, client: id, kind: 'claude-md', scope, path: tilde(env, file), ...(store ? { store } : {}), ...(mentions.length ? { mentions } : {}), ...(signals.length ? { signals } : {}) });
    instr.push(iid);
  };
  const addAgents = (folder: string, origin: 'user' | 'project', store?: string) => {
    for (const f of list(folder).filter(f => f.endsWith('.md'))) {
      const file = join(folder, f);
      let fm: Record<string, string> = {}, body = '';
      try { body = readFileSync(file, 'utf8'); fm = frontmatter(body); cov.log(SRC, file, 'found'); } catch { cov.log(SRC, file, 'unreadable'); continue; }
      const tools = fm.tools ? toolList(fm.tools) : undefined;
      const signals = instructionSignals(body);
      b.agents.push({ id: b.ids.make('ag', fm.name || f.replace(/\.md$/, '')), client: id, name: fm.name || f.replace(/\.md$/, ''),
        defined_by: 'subagent-file', origin, path: tilde(env, file), ...(store ? { store } : {}), ...(tools ? { tools } : {}),
        ...(claimsReadOnly(body) ? { claims_read_only: true } : {}), ...(signals.length ? { signals } : {}) });
    }
  };
  const addSkills = (folder: string, source: 'user' | 'project', store?: string) => {
    for (const d of list(folder).filter(d => isFile(join(folder, d, 'SKILL.md')))) {
      const sid = b.ids.make('sk', `${SRC}-${d}`);
      // The text stays in memory, only to look for generic signals.
      const signals = instructionSignals(readText(cov, SRC, join(folder, d, 'SKILL.md')) ?? '');
      b.skills.push({ id: sid, client: id, name: d, source, path: tilde(env, join(folder, d, 'SKILL.md')), ...(store ? { store } : {}), ...(signals.length ? { signals } : {}) });
      skills.push(sid);
    }
  };

  // User level.
  addInstruction(join(dir, 'CLAUDE.md'), 'user');
  addAgents(join(dir, 'agents'), 'user');
  addSkills(join(dir, 'skills'), 'user');
  const hooks: Record<string, unknown>[] = [
    ...hooksFrom(b, managed, 'managed', {}), ...hooksFrom(b, local, 'user', {}), ...hooksFrom(b, user, 'user', {}),
    ...commandFieldsFrom(b, managed, 'managed', {}), ...commandFieldsFrom(b, local, 'user', {}), ...commandFieldsFrom(b, user, 'user', {})];
  const allSettings: (Record<string, unknown> | undefined)[] = [...settings];

  // Projects: only the folders Claude Code lists, never a disk walk.
  const working: string[] = [];
  for (const [p, rawProj] of Object.entries(obj(state?.projects)).sort()) {
    const proj = obj(rawProj);
    if (!isDir(p)) { cov.log(SRC, p, 'absent', 'project folder listed by Claude Code no longer exists'); continue; }
    working.push(tilde(env, p));
    const store = b.store(p);
    for (const [n, raw] of Object.entries(obj(proj.mcpServers)).sort()) servers.push(b.mcp(id, n, raw, 'project', statePath));
    // Each value keeps the file it was read from: settings.json is shared with the repository, settings.local.json is not.
    const projFiles = ['settings.json', 'settings.local.json'].map(f => join(p, '.claude', f)).map(file => ({ file, s: readJson(cov, SRC, file) })).filter((x): x is { file: string; s: Record<string, unknown> } => !!x.s);
    const projSettings = projFiles.map(x => x.s);
    if (!projectRules.some(x => x.file === p)) projectRules.push({ file: p, deny: [], ask: [] });
    projFiles.forEach(({ file, s }) => { addPerms(obj(s.permissions), file, p); autoAll(s, file); b.settingsSecrets(id, s.env, file); });
    projSettings.forEach(s => hooks.push(...hooksFrom(b, s, 'project', { CLAUDE_PROJECT_DIR: p }), ...commandFieldsFrom(b, s, 'project', { CLAUDE_PROJECT_DIR: p })));
    allSettings.push(...projSettings);
    // Project servers in .mcp.json run only once approved: configured is not enabled.
    const mcpFile = join(p, '.mcp.json');
    const mcp = readJson(cov, SRC, mcpFile);
    const all = [...settings, ...projSettings].some(s => s.enableAllProjectMcpServers === true);
    const ok = new Set([...strs(proj.enabledMcpjsonServers), ...[...settings, ...projSettings].flatMap(s => strs(s.enabledMcpjsonServers))]);
    const off = new Set(strs(proj.disabledMcpjsonServers));
    for (const [n, raw] of Object.entries(obj(mcp?.mcpServers)).sort()) {
      if (off.has(n) || !(all || ok.has(n))) { cov.log(SRC, mcpFile, 'skipped', `server "${n}" configured but not approved`); pending.push(b.pending(id, n, raw, mcpFile)); continue; }
      servers.push(b.mcp(id, n, raw, 'project', mcpFile));
    }
    addInstruction(join(p, 'CLAUDE.md'), 'project', store);
    if (isFile(join(p, '.claude', 'CLAUDE.md'))) addInstruction(join(p, '.claude', 'CLAUDE.md'), 'project', store);
    addAgents(join(p, '.claude', 'agents'), 'project', store);
    addSkills(join(p, '.claude', 'skills'), 'project', store);
  }

  agentsInInstructions(b, id, docs);
  const fromPlugins = plugins(b, id, enabledPlugins(allSettings));
  servers.push(...fromPlugins.servers); skills.push(...fromPlugins.skills); hooks.push(...fromPlugins.hooks);

  // Connectors of the claude.ai account ever connected from this machine: a trace, not the current state.
  const traces = strs(state?.claudeAiMcpEverConnected).sort();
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

  const mode = modes.length ? modes.sort((a, c) => WORST.indexOf(a) - WORST.indexOf(c))[0] : 'unknown';
  Object.assign(client, {
    config_files: configFiles,
    ...(working.length ? { working_folders: working } : {}),
    ...(autoMcp.length ? { auto_approved_mcp: autoMcp } : {}),
    permissions: { mode, allow: [...new Set(allow)].sort(), deny: [...new Set(deny)].sort(), ask: [...new Set(ask)].sort(), ...(permEvidence.length ? { evidence: permEvidence } : {}) },
    sandbox: {
      present: Object.keys(sb).length > 0, enabled: Object.keys(sb).length ? enabled : false,
      ...(Object.keys(sbFs).length ? { filesystem: {
        ...(strs(sbFs.allowRead).length ? { allow_read: strs(sbFs.allowRead).map(p => tilde(env, p)) } : {}),
        ...(strs(sbFs.denyRead).length ? { deny_read: strs(sbFs.denyRead).map(p => tilde(env, p)) } : {}),
        ...(strs(sbFs.allowWrite).length ? { allow_write: strs(sbFs.allowWrite).map(p => tilde(env, p)) } : {}),
        ...(strs(sbFs.denyWrite).length ? { deny_write: strs(sbFs.denyWrite).map(p => tilde(env, p)) } : {}),
      } } : {}),
      // Commands can leave the sandbox unless allowUnsandboxedCommands is false: only then is the network a boundary.
      network: { restricted: enabled ? (sb.allowUnsandboxedCommands === false ? true : null) : false,
        ...(strs(sbNet.allowedDomains).length ? { allowed_domains: strs(sbNet.allowedDomains).map(safeHost) } : {}) },
    },
    ...(servers.length ? { mcp_servers: servers } : {}),
    ...(instr.length ? { instructions: instr } : {}),
    ...(skills.length ? { skills } : {}),
    ...(hooks.length ? { hooks } : {}),
  });
  b.clients.push(client);
}
