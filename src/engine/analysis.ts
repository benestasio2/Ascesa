/* What the report adds on top of the findings (phase 2): knowledge against evidence (M1), what-if and the plan of
   actions by effect (M3), comparison with the previous scan and accepted risks (M4, M5), weight of the data (M6).
   Pure and deterministic like the engine: it runs on the command line and, for the questionnaire, in the page. */
import type { Answers } from './answers.ts';
import type { Finding, Result } from './engine.ts';
import { assess } from './engine.ts';
import type { CatalogEntry, RuleSet, Severity, Snapshot } from './types.ts';

const SEV: Severity[] = ['critical', 'high', 'medium', 'low', 'review'];
const WEIGHT: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1, review: 1 };
const uniq = <T>(a: T[]) => [...new Set(a)];
const worst = (fs: Finding[]) => fs.map(f => f.severity).sort((a, b) => SEV.indexOf(a) - SEV.indexOf(b))[0];

/* ---------- M1: calibration questions and knowledge ---------- */

export interface CalQuestion { id: string; text: string; help: string; options: [string, string][];
  /* Per option: true or false when the scan can tell, null when it cannot (component not visible from the machine). */
  facts: Record<string, boolean | null>;
  /* Per option: true when the true state is an exposure (it enters the measure), false when it is the safe state. */
  exposure: Record<string, boolean>; weight: Record<string, number> }

/* Components whose tools are visible from this machine. */
export const visibleAgent = (a: Result['agents'][0]) => a.items.some(i => i.entry !== 'declared');

export function calibration(snap: Snapshot, res: Result, catalog: CatalogEntry[]): CalQuestion[] {
  const w = (id: string) => { const s = worst(res.findings.filter(f => f.agent === id)); return s ? WEIGHT[s] : 1; };
  const comps = res.agents.map(a => [a.id, a.parent ? `${a.name} (agente)` : a.name] as [string, string]);
  const cap = (id: string, c: 'U' | 'P' | 'E' | 'A', text: string, help: string): CalQuestion => ({
    id, text, help, options: comps,
    facts: Object.fromEntries(res.agents.map(a => [a.id, visibleAgent(a) ? a.caps.includes(c) : null])),
    exposure: Object.fromEntries(res.agents.map(a => [a.id, a.caps.includes(c)])),
    weight: Object.fromEntries(res.agents.map(a => [a.id, w(a.id)])),
  });
  const qs: CalQuestion[] = [
    cap('untrusted', 'U', 'Quali possono leggere direttamente contenuti scritti da altri?', 'Pagine web, email, documenti o messaggi che altre persone possono scrivere.'),
    cap('private', 'P', 'Quali possono leggere i tuoi file o altri dati privati?', 'File del computer, posta, documenti.'),
    cap('egress', 'E', 'Quali possono inviare dati all’esterno?', 'Richieste web, invio di email, pubblicazione, scrittura su un servizio remoto.'),
    cap('irreversible', 'A', 'Quali possono cancellare, sovrascrivere o pubblicare?', 'Azioni che non si annullano.'),
  ];
  // Folders open to cloud sessions or routines: every space is an option, so the question does not give the answer away.
  const granted = new Set((snap.grants ?? []).filter(g => g.grantee.kind !== 'other').flatMap(g => g.folders));
  const folders = uniq([...(snap.stores ?? []).map(s => s.location), ...granted]);
  const r9w = (loc: string) => { const st = (snap.stores ?? []).find(s => s.location === loc); const s = worst(res.findings.filter(f => f.rule === 'R9' && st && f.path.includes(st.id))); return s ? WEIGHT[s] : 1; };
  if (folders.length) qs.push({ id: 'grants', text: 'Quali cartelle sono aperte a sessioni remote o routine cloud?', help: 'Permessi concessi dalle impostazioni di una piattaforma.',
    options: folders.map(l => [l, (snap.stores ?? []).find(s => s.location === l)?.label ?? l]),
    facts: Object.fromEntries(folders.map(l => [l, granted.has(l)])), exposure: Object.fromEntries(folders.map(l => [l, granted.has(l)])), weight: Object.fromEntries(folders.map(l => [l, r9w(l)])) });
  // Sandbox: asked as "active"; the exposure is the sandbox switched off.
  const sb = snap.clients.filter(c => c.sandbox?.present);
  const r10w = (id: string) => { const s = worst(res.findings.filter(f => f.rule === 'R10' && f.agent === id)); return s ? WEIGHT[s] : 1; };
  if (sb.length) qs.push({ id: 'sandbox', text: 'Su quali piattaforme la sandbox è attiva?', help: 'La sandbox limita cosa possono fare i comandi e dove possono collegarsi.',
    options: sb.map(c => [c.id, c.label ?? c.kind]), facts: Object.fromEntries(sb.map(c => [c.id, c.sandbox?.enabled === true])),
    exposure: Object.fromEntries(sb.map(c => [c.id, c.sandbox?.enabled !== true])), weight: Object.fromEntries(sb.map(c => [c.id, r10w(c.id)])) });
  // Connectors: the ones found plus others from the catalog. Only a connector read in the configuration is verifiable.
  const found = snap.clients.flatMap(c => (c.account_connectors ?? []).map(k => k));
  const short = (n: string) => n.replace(/^claude\.ai /, '');
  const decoys = catalog.filter(e => e.kind === 'account-connector').map(e => short(e.match.names?.[0] ?? e.id));
  const names = uniq([...found.map(k => short(k.name)), ...decoys]).sort();
  if (found.length) qs.push({ id: 'connectors', text: 'Quali connettori sono collegati agli account usati dagli agenti?', help: 'Gmail, Drive, Slack e simili.',
    options: names.map(n => [n, n]),
    facts: Object.fromEntries(names.map(n => { const k = found.find(x => short(x.name) === n); return [n, k && k.evidence !== 'trace' ? true : null]; })),
    exposure: Object.fromEntries(names.map(n => [n, found.some(x => short(x.name) === n && x.evidence !== 'trace')])), weight: Object.fromEntries(names.map(n => [n, 1])) });
  return qs;
}

export type Quadrant = 'confirmed' | 'blind' | 'contradicted' | 'unverifiable' | 'neither' | 'neutral';
export interface Knowledge {
  answered: boolean; score: number | null; known: number; total: number;
  counts: Record<Quadrant, number>;
  items: { q: string; question: string; value: string; label: string; quadrant: Quadrant; weight: number; actual: boolean | null; belief: boolean | null; exposure: boolean }[];
}

/* Score = (sum of weights known - sum of weights contradicted) / (sum of weights of the exposures seen + of the
   contradicted safe states), at least 0. Known: declared and confirmed, or covered by an accepted risk.
   "I do not know" and no answer count 0; a confident wrong belief counts against. */
export function knowledge(qs: CalQuestion[], answers?: Answers, acceptedComponents: string[] = []): Knowledge {
  const cal = answers?.calibration ?? {};
  const items: Knowledge['items'] = [];
  for (const q of qs) {
    const ans = cal[q.id];
    const unknown = !ans || ans.includes('unknown');
    for (const [v, label] of q.options) {
      const actual = q.facts[v], belief = unknown ? null : ans!.includes(v);
      const exposure = actual !== null && q.exposure[v];
      const quadrant: Quadrant = actual === null ? (belief ? 'unverifiable' : 'neither')
        : belief !== null && belief !== actual ? 'contradicted'
        : exposure ? (belief === actual || acceptedComponents.includes(v) ? 'confirmed' : 'blind')
        : 'neutral';
      items.push({ q: q.id, question: q.text, value: v, label, quadrant, weight: q.weight[v] ?? 1, actual, belief, exposure });
    }
  }
  const counts = Object.fromEntries((['confirmed', 'blind', 'contradicted', 'unverifiable', 'neither', 'neutral'] as Quadrant[]).map(k => [k, items.filter(i => i.quadrant === k).length])) as Record<Quadrant, number>;
  const sum = (xs: typeof items) => xs.reduce((n, i) => n + i.weight, 0);
  // Denominator: the exposures the scan sees, plus the safe states the user got wrong.
  const total = sum(items.filter(i => i.exposure || i.quadrant === 'contradicted'));
  const known = sum(items.filter(i => i.quadrant === 'confirmed')), wrong = sum(items.filter(i => i.quadrant === 'contradicted'));
  const answered = Object.keys(cal).length > 0;
  return { answered, score: answered && total ? Math.max(0, Math.round(100 * (known - wrong) / total)) : null,
    known: counts.confirmed, total: items.filter(i => i.exposure).length, counts, items };
}

/* ---------- M3: interventions, what-if and the plan by effect ---------- */

export interface Intervention { id: string; label: string; effort: 'low' | 'medium' | 'high' }
const EFFORT = { low: 1, medium: 2, high: 3 };

/* Changes the user could make, each one a transformation of a copy of the snapshot: nothing on the machine changes. */
export function interventions(snap: Snapshot, res: Result, catalog: CatalogEntry[]): Intervention[] {
  const out: Intervention[] = [];
  const byEntry = new Map(catalog.map(e => [e.id, e]));
  const withFindings = new Set(res.findings.flatMap(f => (f.agent ? [f.agent] : [])));
  for (const c of snap.clients) {
    const a = res.agents.find(x => x.id === c.id);
    if (!a) continue;
    if (c.sandbox?.present || c.kind === 'claude-code') {
      if (!(c.sandbox?.enabled && c.sandbox.network?.restricted)) out.push({ id: `sandbox:${c.id}`, label: `Sandbox attiva con rete limitata su ${a.name}`, effort: 'medium' });
    }
    if (!withFindings.has(c.id) && !res.agents.some(x => x.parent === c.id && withFindings.has(x.id))) continue;
    for (const it of a.items.filter(i => i.entry && (i.caps.includes('U') || i.caps.includes('E')))) {
      const e = byEntry.get(it.entry!);
      if (!e) continue;
      // Shell and file tools are the platform itself: removing them is a high effort.
      const eff = e.kind === 'account-connector' || e.kind === 'mcp-server' || e.kind === 'client-feature' ? 'low' : it.caps.includes('A') ? 'high' : 'medium';
      out.push({ id: `item:${c.id}|${it.entry}`, label: `${e.kind === 'account-connector' ? 'Scollega' : 'Togli'} ${it.name} da ${a.name}`, effort: eff });
    }
  }
  const groups = uniq((snap.grants ?? []).filter(g => g.grantee.kind !== 'other').flatMap(g => g.folders.map(f => `${g.client}|${f}`)));
  for (const k of groups) {
    const [client, folder] = k.split('|');
    const st = (snap.stores ?? []).find(s => s.location === folder);
    out.push({ id: `revoke:${k}`, label: `Revoca gli accessi cloud su ${st?.label ?? folder} (${res.agents.find(a => a.id === client)?.name ?? client})`, effort: 'low' });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

export function applyInterventions(snap: Snapshot, ids: string[], catalog: CatalogEntry[]): Snapshot {
  const s: Snapshot = JSON.parse(JSON.stringify(snap));
  const byEntry = new Map(catalog.map(e => [e.id, e]));
  for (const id of ids) {
    const [kind, rest] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
    if (kind === 'sandbox') {
      const c = s.clients.find(x => x.id === rest);
      if (c) c.sandbox = { ...(c.sandbox ?? {}), present: true, enabled: true, network: { ...(c.sandbox?.network ?? {}), restricted: true } };
    } else if (kind === 'item') {
      const [client, entry] = rest.split('|');
      const c = s.clients.find(x => x.id === client), e = byEntry.get(entry);
      if (!c || !e) continue;
      const names = e.match.names ?? [];
      if (e.kind === 'builtin-tool') c.permissions = { ...(c.permissions ?? { mode: 'unknown' }), deny: uniq([...(c.permissions?.deny ?? []), ...names]) };
      else if (e.kind === 'account-connector') c.account_connectors = (c.account_connectors ?? []).filter(k => !names.includes(k.name));
      else if (e.kind === 'mcp-server') s.mcp_servers = (s.mcp_servers ?? []).filter(m => !(m.client === client && (names.includes(m.name) || (e.match.packages ?? []).includes(m.package ?? ''))));
      else if (e.kind === 'client-feature') c.features = Object.fromEntries(Object.entries(c.features ?? {}).filter(([f]) => !names.includes(f)));
    } else if (kind === 'revoke') {
      const [client, folder] = rest.split('|');
      s.grants = (s.grants ?? []).map(g => (g.client === client && g.grantee.kind !== 'other' ? { ...g, folders: g.folders.filter(f => f !== folder) } : g)).filter(g => g.folders.length);
    }
  }
  return s;
}

/* Exposure of a result: findings weighted by severity and by the impact of the data they touch. */
const exposureOf = (res: Result, impactOf: (f: Finding) => number, skip: Set<string>) =>
  res.findings.filter(f => !skip.has(`${f.rule}|${f.cause}`)).reduce((n, f) => n + WEIGHT[f.severity] * impactOf(f), 0);
const causeKeys = (res: Result) => new Set(res.causes.map(c => `${c.rule}|${c.key}`));

export interface PlanStep { id: string; label: string; effort: Intervention['effort']; closes: string[]; findings: number; reduction: number }

/* Greedy plan: at each step the change that removes the most weighted exposure per unit of effort, applied on top of
   the previous ones. An approximation of the smallest set of changes that cuts the paths (exact is a set cover). */
export function plan(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, res: Result, ivs: Intervention[], skip: Set<string> = new Set(), steps = 5): PlanStep[] {
  const imp = impact(snap, res);
  const impactOf = (f: Finding) => IMPACT_W[imp.byFinding[f.id] ?? 'unknown'];
  const out: PlanStep[] = [];
  let chosen: string[] = [], cur = res;
  for (let k = 0; k < steps; k++) {
    let best: { iv: Intervention; next: Result; gain: number } | null = null;
    for (const iv of ivs.filter(x => !chosen.includes(x.id))) {
      const next = assess(applyInterventions(snap, [...chosen, iv.id], catalog), catalog, rules, { inner: true });
      const gain = (exposureOf(cur, impactOf, skip) - exposureOf(next, f => impactOf(f), skip)) / EFFORT[iv.effort];
      if (gain > 0 && (!best || gain > best.gain)) best = { iv, next, gain };
    }
    if (!best) break;
    const before = causeKeys(cur), after = causeKeys(best.next);
    const closed = res.causes.filter(c => before.has(`${c.rule}|${c.key}`) && !after.has(`${c.rule}|${c.key}`)).map(c => c.id);
    out.push({ id: best.iv.id, label: best.iv.label, effort: best.iv.effort, closes: closed, findings: cur.findings.length - best.next.findings.length, reduction: Math.round(best.gain * EFFORT[best.iv.effort]) });
    chosen = [...chosen, best.iv.id]; cur = best.next;
  }
  return out;
}

/* ---------- M6: weight of the data ---------- */

export type Impact = 'high' | 'low' | 'unknown';
const IMPACT_W: Record<Impact, number> = { high: 1.5, unknown: 1, low: 0.5 };
const SENSITIVE = ['personal', 'third', 'economic', 'credentials'];

/* The spaces a finding touches: those on its path or in its evidence, or, when there are none, those its component reads. */
export function storesOf(f: Finding, res: Result): string[] {
  const ids = new Set(res.graph.nodes.filter(n => n.kind === 'store').map(n => n.id));
  const on = uniq([...f.path, ...f.evidence].filter(x => ids.has(x)));
  return on.length ? on : (res.agents.find(a => a.id === f.agent)?.reads ?? []);
}

export function impact(snap: Snapshot, res: Result): { byFinding: Record<string, Impact>; byCause: Record<string, Impact>; data: Record<string, string[]> } {
  const data = Object.fromEntries((snap.stores ?? []).filter(s => s.declared?.data?.length).map(s => [s.id, s.declared!.data!]));
  const one = (f: Finding): Impact => {
    const st = storesOf(f, res);
    if (st.some(s => (data[s] ?? []).some(d => SENSITIVE.includes(d)))) return 'high';
    return st.length && st.every(s => data[s]?.length && data[s].every(d => d === 'none')) ? 'low' : 'unknown';
  };
  const byFinding = Object.fromEntries(res.findings.map(f => [f.id, one(f)]));
  const byCause = Object.fromEntries(res.causes.map(c => {
    const xs = c.findings.map(id => byFinding[id]);
    return [c.id, xs.includes('high') ? 'high' : xs.length && xs.every(x => x === 'low') ? 'low' : 'unknown'] as [string, Impact];
  }));
  return { byFinding, byCause, data };
}

/* ---------- M4, M5: previous scan, accepted risks, history ---------- */

export interface Previous { at?: string; causes: { id: string; rule: string; key: string; severity: Severity; findings: string[]; entities?: string[] }[] }
export interface Accepted { version: 1; accepted: { cause: string; reason: string; author: string; until: string }[] }
export interface HistoryEntry { at: string; level: string; causes: Record<string, number>; knowledge: number | null }

export type Change = 'new' | 'persistent' | 'worse' | 'better';
export interface Diff { byCause: Record<string, Change>; resolved: Previous['causes']; outcomes: { cause: Previous['causes'][0]; outcome: 'closed' | 'partial' | 'not-applied' }[] }

export const prevOf = (res: Result, at?: string): Previous => ({ ...(at ? { at } : {}), causes: res.causes.map(c => ({ id: c.id, rule: c.rule, key: c.key, severity: c.severity, findings: c.findings, entities: c.entities })) });

export function diff(prev: Previous, res: Result): Diff {
  const k = (c: { rule: string; key: string }) => `${c.rule}|${c.key}`;
  const before = new Map(prev.causes.map(c => [k(c), c]));
  const now = new Map(res.causes.map(c => [k(c), c]));
  const byCause: Record<string, Change> = {};
  for (const c of res.causes) {
    const p = before.get(k(c));
    byCause[c.id] = !p ? 'new' : SEV.indexOf(c.severity) < SEV.indexOf(p.severity) ? 'worse' : SEV.indexOf(c.severity) > SEV.indexOf(p.severity) || c.findings.length < p.findings.length ? 'better' : 'persistent';
  }
  const resolved = prev.causes.filter(c => !now.has(k(c)));
  // Remedies (M5): the next scan says whether each previous cause was closed, partly closed or left as it was.
  const outcomes = prev.causes.map(c => {
    const n = now.get(k(c));
    return { cause: c, outcome: !n ? 'closed' as const : n.findings.length < c.findings.length || SEV.indexOf(n.severity) > SEV.indexOf(c.severity) ? 'partial' as const : 'not-applied' as const };
  });
  return { byCause, resolved, outcomes };
}

/* Accepted risks still valid at the date of the scan (not the date the page is opened: the result stays reproducible). */
export function acceptedNow(acc: Accepted | undefined, res: Result, at?: string): Record<string, Accepted['accepted'][0] & { expired: boolean }> {
  const day = (at ?? '').slice(0, 10);
  const out: Record<string, Accepted['accepted'][0] & { expired: boolean }> = {};
  for (const a of acc?.accepted ?? []) {
    const c = res.causes.find(x => `${x.rule}|${x.key}` === a.cause);
    if (c) out[c.id] = { ...a, expired: !!day && a.until < day };
  }
  return out;
}

/* ---------- Level and the whole analysis ---------- */

/* Level (D-2): the worst open confirmed cause; a worse open cause resting on uncertain elements makes it "to be confirmed".
   Accepted risks still valid are not open. */
export function levelOf(res: Result, accepted: Record<string, { expired: boolean }> = {}) {
  const open = res.causes.filter(c => !accepted[c.id] || accepted[c.id].expired);
  const all = SEV.find(s => open.some(c => c.severity === s)) ?? null;
  const conf = SEV.find(s => open.some(c => c.severity === s && c.confidence === 'confirmed')) ?? null;
  return { severity: all, confirmed: conf, tentative: !!all && all !== conf, open };
}

export interface Context2 { prev?: Previous; accepted?: Accepted; history?: HistoryEntry[] }
export interface Analysis {
  calibration: CalQuestion[]; knowledge: Knowledge; interventions: Intervention[]; plan: PlanStep[];
  impact: ReturnType<typeof impact>; diff?: Diff; accepted: ReturnType<typeof acceptedNow>; history: HistoryEntry[];
  level: ReturnType<typeof levelOf>;
}

/* snap is the snapshot with the answers applied, res its result. */
export function analyse(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, res: Result, answers: Answers | undefined, ctx: Context2 = {}): Analysis {
  const at = (snap as { collected_at?: string }).collected_at;
  const accepted = acceptedNow(ctx.accepted, res, at);
  const valid = Object.entries(accepted).filter(([, a]) => !a.expired).map(([id]) => id);
  const acceptedComponents = uniq(res.causes.filter(c => valid.includes(c.id)).flatMap(c => c.entities));
  const calibration_ = calibration(snap, res, catalog);
  const ivs = interventions(snap, res, catalog);
  const skip = new Set(res.causes.filter(c => valid.includes(c.id)).map(c => `${c.rule}|${c.key}`));
  return {
    calibration: calibration_, knowledge: knowledge(calibration_, answers, acceptedComponents), interventions: ivs,
    plan: plan(snap, catalog, rules, res, ivs, skip), impact: impact(snap, res), ...(ctx.prev ? { diff: diff(ctx.prev, res) } : {}),
    accepted, history: ctx.history ?? [], level: levelOf(res, accepted),
  };
}
