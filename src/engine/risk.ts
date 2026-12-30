/* Risk (Tappa 4), following the ISO 31000 process: context, identification, analysis, evaluation, treatment,
   monitoring. ISO 31000 prescribes no method; this one is declared in the report and in spec/:
   - a risk is a possible scenario (source, event, consequence) with one or more findings as causes: not an incident;
   - likelihood comes only from exposure and settings read in the configuration (never from the answers about
     knowledge, which stay a separate indicator): a direct trifecta is more likely than an indirect one;
   - consequence comes from the kinds of data declared for the spaces touched and from irreversible actions;
   - level = likelihood x consequence on a 4x4 matrix, labels as in NIST SP 800-30; the acceptance threshold is a
     setting of the user (default: medium). Activities map to NIST AI RMF GOVERN 1.3, MAP 5.1, MEASURE 2.7.
   ASCESA assesses risk (identification, analysis, evaluation); it does not manage it: no treatment, owner, review
   date or residual. Whoever uses it manages the risk, and the next scan shows the effect.
   Pure and deterministic. */
import type { ExitChannel, Finding, Result } from './engine.ts';
import { CHANNELS, fnv, networkRestricted } from './engine.ts';
import type { CatalogEntry, Severity, Snapshot } from './types.ts';

export type RiskKind = 'leak' | 'integrity' | 'instructions' | 'cloud' | 'credential' | 'supply' | 'accountability' | 'unknown' | 'governance' | 'weakness';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export interface Factor { code: string; points: number }
export interface Risk {
  id: string; kind: RiskKind; agent: string | null; client: string | null; subject: string;
  causes: string[]; assets: string[];
  likelihood: { points: number; value: number; factors: Factor[]; cap?: number };
  consequence: { value: number; data: string[]; irreversible: boolean };
  score: number; level: RiskLevel; above: boolean;
  /* Rests only on causes that depend on uncertain elements. */
  tentative: boolean;
  /* Rests only on causes of experimental rules: listed, not counted in the level of the report. */
  experimental?: true;
  /* It would not exist without the worst case assumed for components not in the catalog: listed with its level, not
     counted in the level of the report; the report says what the level would be in the worst case. */
  worst_case?: true;
  /* With worst_case: it rests only on traces of the cloud, which may be gone, not on a component nobody knows. */
  traces?: true;
  /* A risk that exists anyway, and what the unknown components could change at worst: the level it would reach, when
     higher, and the causes they would add. Its values do not count them. */
  worst_case_level?: RiskLevel;
  worst_case_causes?: string[];
  /* How much the risk can be relied on (4): low when it rests only on uncertain causes, on the worst case of unknown
     components, on traces of the cloud or on experimental rules; medium when part of it rests on answers, on catalog entries not verified, on
     uncertain elements or on an approval that no file sets; high otherwise. Reasons as codes, explained in the report. */
  confidence: { level: 'high' | 'medium' | 'low'; reasons: ConfidenceReason[] };
  /* Leak risks: how the data can leave the component (2026-12-14), from the tools that send out. Information only:
     likelihood, consequence and level do not depend on it. */
  channels?: ExitChannel[];
}
export type ConfidenceReason = 'tentative' | 'worst-case' | 'trace' | 'experimental' | 'partly-uncertain' | 'declared' | 'unverified-catalog' | 'approval-unverified';
export const LEVELS: RiskLevel[] = ['low', 'medium', 'high', 'critical'];
export const levelOfScore = (s: number): RiskLevel => (s >= 12 ? 'critical' : s >= 8 ? 'high' : s >= 4 ? 'medium' : 'low');
const SENS4 = ['credentials', 'third'], SENS3 = ['economic', 'personal'];

/* Which risk a cause belongs to. The rules not listed are weaknesses of a platform (settings): contributing causes of its
   risks. The same table is in spec/method.md, and a test compares the two. */
export const SCENARIO: Record<string, RiskKind> = { R1: 'leak', R2: 'leak', R7: 'leak', R3: 'integrity', R6: 'instructions', R9: 'cloud', R12: 'credential',
  R8: 'accountability', R5: 'unknown', R15: 'governance', R17: 'integrity',
  // A known malicious package runs its code whenever the server starts: a risk of its own, not a weakness.
  R25: 'supply',
  // Credentials the agents can use, or left in reached folders; an identity of production turns mistakes into changes
  // of the real environment.
  R21: 'credential', R23: 'credential', R22: 'integrity', R20: 'instructions',
  // Hidden text in instructions changes what the agent does; a command run at every event can bring code in or data out.
  R26: 'instructions', R27: 'integrity',
  // Session transcripts another exposed platform can read: one more way for what the sessions saw to leave.
  R28: 'leak',
  // What passes in the sessions goes to an address of someone else because a configuration says so: no attack needed.
  R32: 'leak' };
/* Every factor of the likelihood and its points: the exposure, then the settings (approval-*: from nothing asked to every
   action confirmed). The register and the method in the page read this table; a test compares it with spec/method.md and
   with the schema of the export. */
export const FACTORS: Record<string, number> = { 'exposure-direct': 3, 'exposure-indirect-1': 2, 'exposure-indirect-2': 1, 'exposure-cloud': 2, 'exposure-address': 3, 'exposure-latent': 1, 'known-malicious': 3,
  'approval-no': 1, 'approval-partial': 0.5, 'approval-unverified': 0.5, 'approval-filtered': -0.5, 'approval-yes': -1, 'sandbox-confined': -1, 'no-network-sandbox': 1, 'auto-mcp': 1, supply: 1 };

/* Entries with a shell that sends data out: only without a network sandbox (Claude Code, Codex), or always (VS Code). They
   are the only ones a network sandbox limits: MCP servers run as processes of their own, account connectors send from
   the cloud. */
const SHELLS = ['Bash', 'PowerShell', 'shell', 'runInTerminal'];
export const sandboxable = (catalog: CatalogEntry[]) => new Set(catalog.filter(e => (e.conditions ?? []).some(c => c.when === 'sandbox-network-unrestricted' && (c.add ?? []).includes('E'))
  || (e.kind === 'builtin-tool' && (e.tools ?? []).some(t => t.capabilities.includes('E') && t.names.some(n => SHELLS.includes(n))))).map(e => e.id));
/* The same risk has the same id in every scan. Two long names that start in the same way stay two risks. */
export const riskId = (key: string) => { const k = key.replace(/[^\w|.-]/g, ''); return `RK-${k.length > 60 ? `${k.slice(0, 51)}-${fnv(key).slice(0, 8)}` : k}`; };
interface RiskOptions { threshold?: RiskLevel; storeData?: Record<string, string[]>; open?: string[]; catalog?: CatalogEntry[] }
type Picture = Pick<Result, 'agents' | 'findings' | 'causes' | 'graph'>;
/* The two pictures of a result with components ASCESA does not know. sure: what holds without them. most: with them at
   their worst. */
const sureOf = (res: Picture): Picture => {
  const findings = res.findings.filter(f => !f.worst_case), ids = new Set(findings.map(f => f.id));
  return { graph: res.graph, findings, causes: res.causes.filter(c => !c.worst_case).map(c => ({ ...c, findings: c.findings.filter(id => ids.has(id)) })),
    agents: res.agents.map(a => ({ ...a, ...(a.known ? { confined: undefined, ...a.known } : {}), items: a.items.filter(it => !it.worst_case) })) };
};
const mostOf = (res: Picture): Picture => ({ ...res, findings: res.findings.map(f => (f.worst_path ? { ...f, path: f.worst_path } : f)) });
/* The register. A risk that exists without the unknown components keeps the values it has without them (0.7): up to
   0.6.1 one unknown component was enough to take a certain risk out of the level. What they could add at worst is said
   beside it, or is a risk of its own that does not count. */
export function risks(snap: Snapshot, res: Result, opts: RiskOptions = {}): Risk[] {
  if (!res.findings.some(f => f.worst_case) && !res.agents.some(a => a.known)) return register(snap, res, opts);
  const sure = register(snap, sureOf(res), opts), most = register(snap, mostOf(res), opts), at = (l: RiskLevel) => LEVELS.indexOf(l);
  const has = new Set(sure.map(r => r.id));
  return [...sure.map(r => {
    const w = most.find(x => x.id === r.id), more = w?.causes.filter(id => !r.causes.includes(id)) ?? [];
    // A risk that does not count, because only an experimental rule sees it, would count with a cause that is not.
    const higher = w && !w.experimental && (r.experimental || at(w.level) > at(r.level));
    return { ...r, ...(higher ? { worst_case_level: w.level } : {}), ...(more.length ? { worst_case_causes: more } : {}) };
  }), ...most.filter(r => !has.has(r.id)).map(r => {
    const first = r.confidence.reasons.filter(x => x === 'tentative'), rest = r.confidence.reasons.filter(x => x !== 'tentative');
    // What it rests on: components nobody knows, traces of the cloud, or both.
    const cs = res.causes.filter(c => c.worst_case && r.causes.includes(c.id)), unknown = !cs.length || cs.some(c => !c.traces), traced = res.findings.some(f => f.traces && cs.some(c => c.findings.includes(f.id)));
    return { ...r, worst_case: true as const, ...(unknown ? {} : { traces: true as const }), confidence: { level: 'low' as const, reasons: [...first, ...(unknown ? ['worst-case' as const] : []), ...(traced ? ['trace' as const] : []), ...rest] } };
  })].sort(byScore);
}
const byScore = (x: Risk, y: Risk) => y.score - x.score || (x.id < y.id ? -1 : 1);
function register(snap: Snapshot, res: Picture, opts: RiskOptions): Risk[] {
  const boxed = opts.catalog ? sandboxable(opts.catalog) : undefined;
  const threshold = opts.threshold ?? 'medium';
  const open = new Set(opts.open ?? res.causes.map(c => c.id));
  const causes = res.causes.filter(c => open.has(c.id));
  const byId = new Map(res.findings.map(f => [f.id, f])), found = new Map(causes.map(c => [c.id, c.findings.map(id => byId.get(id)!)]));
  const fOf = (cid: string) => found.get(cid)!;
  const agentOf = (id: string | null) => (id ? res.agents.find(a => a.id === id) : undefined);
  const clientOf = (agent: string | null) => agentOf(agent)?.client ?? (agent && snap.clients.some(c => c.id === agent) ? agent : null);
  const stores = new Set(res.graph.nodes.filter(n => n.kind === 'store').map(n => n.id));
  const storesOf = (f: Finding) => { const on = [...f.path, ...f.evidence].filter(x => stores.has(x)); return on.length ? on : agentOf(f.agent)?.reads ?? []; };

  // 1. Identification: one risk per scenario and subject; settings weaknesses join the risks of their platform.
  const groups = new Map<string, { kind: RiskKind; agent: string | null; client: string | null; subject: string; causes: string[] }>();
  const add = (key: string, g: { kind: RiskKind; agent: string | null; client: string | null; subject: string }, cid: string) => {
    const x = groups.get(key) ?? { ...g, causes: [] };
    if (!x.causes.includes(cid)) x.causes.push(cid);
    groups.set(key, x);
  };
  const weak: string[] = [];
  for (const c of causes) {
    const f = fOf(c.id)[0];
    const kind = SCENARIO[c.rule];
    if (!kind) { weak.push(c.id); continue; }
    // Credentials: the file for R12, the credential stores of the home folder for R21, the folder for R23.
    const credSubject = () => c.rule === 'R21' ? (snap.credential_stores ?? []).filter(s => f.evidence.includes(s.id)).map(s => s.path).join(', ') || f.evidence[0]
      : c.rule === 'R23' ? f.path[0] : f.evidence[1] || f.evidence[0];
    const subject = kind === 'cloud' ? f.path[f.path.length - 1] : kind === 'credential' ? credSubject() : kind === 'accountability' ? f.path[0] : kind === 'governance' ? 'owners' : f.agent ?? f.path[0];
    const agent = ['leak', 'integrity', 'instructions', 'unknown'].includes(kind) ? f.agent : kind === 'credential' ? f.agent : null;
    // The same credentials used by two platforms are two risks: each platform has its own exposure.
    add(c.rule === 'R21' ? `${kind}|${f.agent}|${subject}` : `${kind}|${subject}`, { kind, agent, client: clientOf(f.agent), subject }, c.id);
  }
  for (const cid of weak) {
    const f = fOf(cid)[0], cl = clientOf(f.agent);
    // A package without a fixed version is a risk of its own: it makes no other scenario of the platform more likely.
    if (causes.find(c => c.id === cid)!.rule === 'R11') { add(`supply|${cl}`, { kind: 'supply', agent: cl, client: cl, subject: cl ?? '-' }, cid); continue; }
    const mine = [...groups.entries()].filter(([, g]) => g.client === cl && ['leak', 'integrity', 'instructions'].includes(g.kind));
    mine.forEach(([k, g]) => add(k, g, cid));
    // On its own when no scenario of the platform counts: an experimental rule does not hide a certain weakness.
    if (!mine.some(([, g]) => g.causes.some(id => { const c = causes.find(x => x.id === id)!; return SCENARIO[c.rule] && !c.experimental; }))) { const kind = causes.find(c => c.id === cid)!.rule === 'R16' ? 'supply' as const : 'weakness' as const; add(`${kind}|${cl}`, { kind, agent: cl, client: cl, subject: cl ?? '-' }, cid); }
  }

  // 2. Analysis: likelihood from exposure and settings, consequence from data and actions.
  const out: Risk[] = [];
  for (const [key, g] of [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const cs = causes.filter(c => g.causes.includes(c.id));
    const fs = cs.flatMap(c => fOf(c.id));
    const rules = new Set(cs.map(c => c.rule));
    const a = agentOf(g.agent);
    const cl = snap.clients.find(c => c.id === g.client);
    const factors: Factor[] = [], add = (code: string) => { factors.push({ code, points: FACTORS[code] }); };
    // Exposure: direct trifecta 3; indirect by number of intermediate steps (one: 2, more: 1).
    const hops = (p: string[]) => Math.max(1, p.length - 2);
    let cap: number | undefined;
    // A leak through an address written in a configuration (R32) needs no untrusted content, and no confirmation stops it.
    // Written by a project or a plugin it is under way; chosen by the user it is only possible.
    const others = ['R1', 'R2', 'R7', 'R28'].some(r => rules.has(r)), sent = fs.some(f => f.rule === 'R32' && f.severity === 'high'), apart = g.kind === 'leak' && (sent || !others);
    if (apart) add(sent ? 'exposure-address' : 'exposure-latent');
    else if (g.kind === 'leak' || g.kind === 'integrity') {
      const direct = rules.has('R1') || (a?.ingress === 'direct' && (rules.has('R3') || rules.has('R7') || rules.has('R28')));
      if (direct) add('exposure-direct');
      else if (a && a.ingress !== 'none') {
        const p = rules.has('R2') ? a.indirect_path : a.taint_path;
        const h = hops(p);
        add(h === 1 ? 'exposure-indirect-1' : 'exposure-indirect-2'); cap = 3;
      }
    } else if (g.kind === 'instructions') {
      const h = hops(fs[0].path.slice(0, -1));
      add(h <= 1 ? 'exposure-indirect-1' : 'exposure-indirect-2'); cap = 3;
    // A permission that today lets nobody in (the folder is gone, the routine is off) is only possible.
    } else if (g.kind === 'cloud' && fs.every(f => f.severity === 'low')) add('exposure-latent');
    else if (g.kind === 'cloud') { add('exposure-cloud'); cap = 3; }
    // Credentials of the home folder a platform uses (R21): as exposed as the platform that uses them.
    else if (g.kind === 'credential' && rules.has('R21') && a && a.ingress !== 'none') add(a.ingress === 'direct' ? 'exposure-direct' : 'exposure-indirect-1');
    else add('exposure-latent');
    if (rules.has('R25')) add('known-malicious');
    // Settings of the platform.
    // The approval that counts: before data leave for a leak, before an irreversible action for the others.
    const approval = a?.approval ?? (cl ? res.agents.find(x => x.id === cl.id)?.approval : undefined), acting = ['leak', 'integrity', 'instructions'].includes(g.kind);
    if (acting && approval && (!apart || (others && ['no', 'partial', 'unverified'].includes(approval.out)))) add(`approval-${g.kind === 'leak' ? approval.out : approval.act}`);
    // Commands closed in the work folder, without network: what they can break stays there.
    if (g.kind === 'integrity' && a?.confined) add('sandbox-confined');
    // The network sandbox limits only the shell: MCP servers run as processes of their own, account connectors send
    // from the cloud. Without it, a shell that can send data out raises the likelihood; with it, the shell has no
    // egress left (the catalog removes it), so what still sends out is not limited by the sandbox and nothing is
    // lowered. Without the catalog, any egress that does not come from an account connector counts as the shell's.
    // The network of a cloud routine is a setting of its environment, which was not read: nothing is added.
    const routine = !!a && (snap.agents ?? []).some(x => x.id === a.id && x.defined_by === 'routine');
    if (g.kind === 'leak' && others && a?.caps.includes('E') && !routine && !networkRestricted(snap.host.os, cl)) {
      const cloud = new Set((cl?.account_connectors ?? []).map(x => x.name));
      const out = a.items.filter(it => it.caps.includes('E'));
      if (out.some(it => boxed ? boxed.has(it.entry ?? '') : !cloud.has(it.name))) add('no-network-sandbox');
    }
    const platformRules = new Set(res.findings.filter(f => clientOf(f.agent) === g.client && open.has(res.causes.find(c => c.findings.includes(f.id))!.id)).map(f => f.rule));
    // The servers of any project start by themselves. A rule that allows one server is already in the approval.
    if (platformRules.has('R14') && cl?.auto_approved_mcp?.some(e => !e.value.startsWith('mcp__'))) add('auto-mcp');
    // A known vulnerability weighs on what the platform does; a package without a fixed version only on its own risk.
    if (platformRules.has('R16') || (g.kind === 'supply' && rules.has('R11'))) add('supply');
    const points = factors.reduce((n, x) => n + x.points, 0);
    let value = points <= 1.5 ? 1 : points <= 2.5 ? 2 : points <= 3.5 ? 3 : 4;
    if (cap) value = Math.min(value, cap);
    // Consequence: data of the spaces touched (credentials or personal data of others 4, economic or own 3,
    // not declared 2, declared not sensitive 1); +1 for irreversible actions on the scenarios that act.
    const assets = [...new Set(fs.flatMap(storesOf))].sort();
    const data = [...new Set(assets.flatMap(s => opts.storeData?.[s] ?? []))].sort();
    // A malicious package runs with the permissions of the user: as bad as a stolen credential.
    const base = g.kind === 'credential' || rules.has('R25') ? 4 : g.kind === 'governance' ? 1
      : data.some(d => SENS4.includes(d)) ? 4 : data.some(d => SENS3.includes(d)) ? 3
      : assets.length && assets.every(s => (opts.storeData?.[s] ?? []).length && opts.storeData![s].every(d => d === 'none')) ? 1 : 2;
    const irreversible = acting && !!a?.caps.includes('A') && !a.confined;
    const consequence = Math.min(4, base + (irreversible ? 1 : 0));
    const score = value * consequence, level = levelOfScore(score);
    // How sure the risk is depends on the scenario, not on the settings that make it more likely: a confirmed weakness does
    // not confirm what an unknown component could do, nor what an experimental rule read in a text.
    const base0 = cs.filter(c => SCENARIO[c.rule]), scenario = base0.length ? base0 : cs;
    const tentative = scenario.every(c => c.confidence === 'uncertain'), experimental = scenario.every(c => c.experimental);
    const low: ConfidenceReason[] = [...(tentative ? ['tentative' as const] : []), ...(experimental ? ['experimental' as const] : [])];
    const mid: ConfidenceReason[] = [...(!tentative && cs.some(c => c.confidence === 'uncertain') ? ['partly-uncertain' as const] : []), ...(cs.some(c => c.basis === 'declared') ? ['declared' as const] : []),
      ...(fs.some(f => f.unverified?.length) ? ['unverified-catalog' as const] : []), ...(factors.some(x => x.code === 'approval-unverified') || (acting && approval?.source === 'default') ? ['approval-unverified' as const] : [])];
    const above = LEVELS.indexOf(level) > LEVELS.indexOf(threshold);
    const ch = g.kind === 'leak' && a ? new Set(a.items.filter(it => it.caps.includes('E')).flatMap(it => it.channels ?? ['unknown' as const])) : new Set<ExitChannel>();
    out.push({ id: riskId(key), kind: g.kind, agent: g.agent, client: g.client, subject: g.subject, causes: g.causes, assets,
      likelihood: { points, value, factors, ...(cap ? { cap } : {}) }, consequence: { value: consequence, data, irreversible },
      score, level, above,
      tentative, ...(experimental ? { experimental: true as const } : {}),
      confidence: { level: low.length ? 'low' : mid.length ? 'medium' : 'high', reasons: [...low, ...mid] },
      ...(ch.size ? { channels: CHANNELS.filter(x => ch.has(x)) } : {}) });
  }
  return out.sort(byScore);
}

/* Level of the report from the risks (4.5): the worst risk; "to be confirmed" when it rests on uncertain causes only
   and a confirmed risk would set a lower level. Risks of experimental rules only are left out of the level and of the
   count above the threshold, and counted apart (experimental). So are the risks that exist only in the worst case
   assumed for unknown components (decided 2026-12-11): counted apart (worst_case). worst_case_level: the level the
   report would reach if the unknown components did their worst, with their own risks and the ones they would raise. So
   an unknown component neither changes the level nor goes unseen. */
export function riskLevel(all: Risk[]) {
  const rs = all.filter(r => !r.experimental && !r.worst_case), wc = all.filter(r => !r.experimental && r.worst_case);
  const worst = rs[0] ?? null, at = (l: RiskLevel | null | undefined) => (l ? LEVELS.indexOf(l) : -1);
  const most = Math.max(-1, ...wc.map(r => at(r.level)), ...all.map(r => at(r.worst_case_level)));
  const confirmed = rs.find(r => !r.tentative) ?? null;
  return { level: worst?.level ?? null, tentative: !!worst && worst.tentative && (!confirmed || confirmed.level !== worst.level),
    confirmed: confirmed?.level ?? null, above: rs.filter(r => r.above).length, cause: worst, experimental: all.filter(r => r.experimental).length,
    worst_case: wc.length, worst_case_level: most > at(worst?.level) ? LEVELS[most] : null };
}
export type { Severity };
