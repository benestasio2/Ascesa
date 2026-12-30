/* Questionnaire driven by the scan (Tappa 3). Every question has a trigger found in the environment and recorded in
   the data; the table of templates is declarative (questions/triggers.yaml), the selectors that look for the triggers
   are the closed list below. Order: gates, knowledge block, targeted questions (up to a cap, by risk), extended.
   Pure and deterministic: same snapshot and answers, same questions in the same order. */
import type { Answers } from './answers.ts';
import type { Result } from './engine.ts';
import { L, platformName, spaceName } from './lang.ts';
import type { Severity, Snapshot } from './types.ts';

export type Level = 'gate' | 'knowledge' | 'targeted' | 'extended';
export type TriggerKind = 'gate' | 'inventory' | 'uncertainty' | 'finding' | 'asset' | 'novelty';
export type Input = 'single' | 'tri' | 'multi' | 'matrix-tri' | 'matrix-text' | 'declared';
export interface Template {
  id: string; trigger?: TriggerKind; on?: string; level?: Level; area?: string; profile?: 'organisation'; norms_only?: string[];
  text: string; why: string; effect?: string; input: Input; options?: [string, string][] | 'stores'; key: string[]; controls?: string[];
  en?: { text: string; why: string; effect?: string; options?: Record<string, string> };
}
export interface QuestionTable { version: string; targeted_cap: number; stale_days: number; gates: Template[]; questions: Template[] }

export interface Question {
  id: string; template: string; level: Level; area?: string;
  /* Why the question exists: the kind of trigger and the elements or findings of this scan it comes from. */
  trigger: { kind: TriggerKind; ref: string[] };
  text: string; why: string; effect?: string; input: Input; options?: [string, string][]; rows?: [string, string][];
  key: string[]; controls: string[]; priority: number;
}
export interface Questionnaire {
  profile: 'personal' | 'organisation' | 'unknown';
  /* Norms switched off by the gates: none of their questions is asked. */
  norms_off: string[];
  questions: Question[];
  counts: Record<Level, number>;
  /* "X questions" for each level the user can choose. */
  size: Record<'base' | 'targeted' | 'extended', { questions: number }>;
}
/* A table question for the knowledge block: built by analysis.ts from the inventory. */
/* trigger: the elements of this scan the question comes from. Options can be more (decoys, so the question does not
   give the answer away), but the trigger is only what was found. */
export interface KnowledgeBlock { id: string; text: string; help: string; options: [string, string][]; trigger: string[] }

const SEV: Severity[] = ['critical', 'high', 'medium', 'low', 'review'];
const TRI = (): [string, string][] => L([['yes', 'Sì'], ['no', 'No'], ['unknown', 'Non so']], [['yes', 'Yes'], ['no', 'No'], ['unknown', 'I don’t know']]);
const DECLARED = (): [string, string][] => L([['yes', 'Sì, attuato'], ['partial', 'In parte'], ['no', 'No'], ['unknown', 'Non so']], [['yes', 'Yes, in place'], ['partial', 'In part'], ['no', 'No'], ['unknown', 'I don’t know']]);
/* A template with the words of the language of the report. */
const inLanguage = (t: Template): Template => (!t.en ? t : L(t, { ...t, ...t.en, options: Array.isArray(t.options) ? t.options.map(([v, l]): [string, string] => [v, t.en!.options?.[v] ?? l]) : t.options }));
const RANK: Record<TriggerKind, number> = { finding: 3, novelty: 3, uncertainty: 2, asset: 1, gate: 0, inventory: 0 };

/* Norms the gates switch off. Personal use: no organisational law (ISO/IEC 42001 stays: it is the reference of ASCESA
   for the management of AI). Organisation: by sector, size and data. */
export function normsOff(ctx: Answers['context'] = {}): string[] {
  const off = new Set<string>();
  if (ctx.use === 'personal') ['gdpr', 'aiact', 'dora', 'nis2'].forEach(n => off.add(n));
  if (ctx.personal_data === 'no') off.add('gdpr');
  if (ctx.card_data === 'no' || (ctx.use === 'personal' && ctx.card_data !== 'yes')) off.add('pci');
  if (ctx.sector && ctx.sector !== 'finance' && ctx.sector !== 'unknown') off.add('dora');
  if (ctx.sector === 'other' || ctx.size === 'micro' || ctx.size === 'small') off.add('nis2');
  return [...off].sort();
}

/* Elements of the environment by id, for "new since the previous scan". */
export function inventoryOf(snap: Snapshot): Record<string, string> {
  const out: Record<string, string> = {};
  snap.clients.forEach(c => { out[c.id] = platformName(c); (c.account_connectors ?? []).forEach(k => { out[`conn:${k.name}`] = k.name; }); });
  (snap.agents ?? []).filter(a => a.confidence !== 'possible').forEach(a => { out[a.id] = a.name; });
  (snap.stores ?? []).forEach(s => { out[s.id] = spaceName(s); });
  (snap.mcp_servers ?? []).forEach(m => { out[m.id] = L(`server MCP ${m.name}`, `MCP server ${m.name}`); });
  (snap.grants ?? []).filter(g => g.grantee.kind !== 'other').forEach(g => g.folders.forEach(f => { out[`grant:${g.client}|${f}`] = L(`accesso cloud su ${f}`, `cloud access to ${f}`); }));
  return out;
}

/* controls: the questions of the common controls that rest on a declaration (extended level, by area). */
export function questionnaire(snap: Snapshot, res: Result, given: QuestionTable, answers: Answers | undefined, blocks: KnowledgeBlock[], prevInventory?: string[],
  controls: (off: string[], profile: string) => { id: string; area: string; text: string; title: string; norms: string[] }[] = () => []): Questionnaire {
  const table = { ...given, gates: given.gates.map(inLanguage), questions: given.questions.map(inLanguage) };
  const ctx = answers?.context ?? {};
  const profile = ctx.use ?? 'unknown';
  const off = normsOff(ctx);
  const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_m, k) => String(v[k] ?? ''));
  const worstOf = (ids: string[]) => { const i = Math.min(99, ...res.findings.filter(f => ids.some(id => f.agent === id || f.path.includes(id) || f.evidence.includes(id))).map(f => SEV.indexOf(f.severity))); return i === 99 ? 0 : 5 - i; };
  const stores = snap.stores ?? [];
  const storeOpts = stores.map(s => [s.location, spaceName(s)] as [string, string]);
  const out: Question[] = [];
  const add = (t: Template, kind: TriggerKind, ref: string[], vars: Record<string, string | number>, extra: Partial<Question> = {}) => {
    out.push({ id: `${t.id}${ref.length ? ':' + ref[0] : ''}`, template: t.id, level: t.level ?? 'targeted', ...(t.area ? { area: t.area } : {}), trigger: { kind, ref },
      text: fill(t.text, vars), why: fill(t.why, vars), ...(t.effect ? { effect: fill(t.effect, vars) } : {}), input: t.input,
      ...(t.input === 'tri' ? { options: TRI() } : t.input === 'declared' ? { options: DECLARED() } : t.options === 'stores' ? { options: storeOpts } : t.options ? { options: t.options } : {}),
      key: t.key.map(k => fill(k, vars)), controls: t.controls ?? [], priority: worstOf(ref) * 10 + RANK[kind], ...extra });
  };

  // 1. Gates: the few questions that decide profile and norms.
  for (const g of table.gates) {
    if (g.profile === 'organisation' && profile !== 'organisation') continue;
    out.push({ id: `gate:${g.id}`, template: g.id, level: 'gate', trigger: { kind: 'gate', ref: [] }, text: g.text, why: g.why, input: g.input,
      options: g.input === 'tri' ? TRI() : g.options as [string, string][], key: g.key, controls: [], priority: 0 });
  }

  // 2. Knowledge block, from the inventory: present with no findings too. New or changed elements first.
  const inv = inventoryOf(snap);
  const fresh = prevInventory ? Object.keys(inv).filter(id => !prevInventory.includes(id)).sort() : [];
  if (fresh.length) out.push({ id: 'knowledge:novelty', template: 'novelty', level: 'knowledge', trigger: { kind: 'novelty', ref: fresh },
    text: L('Questi elementi sono comparsi dopo la scansione precedente: lo sapevi?', 'These elements appeared after the previous scan: did you know?'), why: L(`Perché rispetto alla scansione precedente abbiamo trovato ${fresh.length === 1 ? '1 elemento nuovo' : `${fresh.length} elementi nuovi`}.`, `Because we found ${fresh.length === 1 ? '1 element that was' : `${fresh.length} elements that were`} not there in the previous scan.`),
    input: 'matrix-tri', rows: fresh.map(id => [id, inv[id]]), key: ['calibration', 'novelty'], controls: ['CC-01'], priority: 0 });
  for (const b of blocks) out.push({ id: `knowledge:${b.id}`, template: b.id, level: 'knowledge', trigger: { kind: 'inventory', ref: b.trigger },
    text: b.text, why: b.help, input: 'matrix-tri', rows: b.options, key: ['calibration', b.id], controls: ['CC-01'], priority: 0 });

  // 3. Targeted questions: one selector per kind of trigger.
  const instr = new Set(res.agents.flatMap(a => a.instruction_stores));
  const sel: Record<string, (t: Template) => void> = {
    'folder-grant': t => {
      const groups = new Map<string, number>();
      // The access of a routine that is no longer there needs no question.
      (snap.grants ?? []).filter(g => g.grantee.kind !== 'other' && g.grantee.state !== 'gone').forEach(g => g.folders.forEach(f => groups.set(`${g.client}|${f}`, (groups.get(`${g.client}|${f}`) ?? 0) + 1)));
      for (const [k, n] of [...groups].sort()) {
        const folder = k.slice(k.indexOf('|') + 1), st = stores.find(s => s.location === folder);
        add(t, 'finding', [st?.id ?? folder], { name: (st ? spaceName(st) : folder), n }, { id: `${t.id}:${k}`, key: [...t.key, k] });
      }
    },
    'instruction-store': t => stores.filter(s => instr.has(s.id) || (s.remotes?.length ?? 0) > 0).forEach(s =>
      add(t, res.findings.some(f => f.rule === 'R6' && f.evidence[0] === s.id) ? 'finding' : 'asset', [s.id], { name: spaceName(s), location: s.location })),
    'broad-capability': t => res.agents.filter(a => !a.parent && res.findings.some(f => f.agent === a.id && ['R1', 'R2', 'R3'].includes(f.rule))).forEach(a => {
      const rows = [...new Map(a.items.filter(i => i.entry && i.entry !== 'declared' && (i.caps.includes('E') || i.caps.includes('A'))).map(i => [i.entry!, i.name] as [string, string])).entries()];
      if (rows.length) add(t, 'finding', [a.id], { name: a.name, id: a.id }, { rows });
    }),
    'connector-trace': t => [...new Set(snap.clients.flatMap(c => (c.account_connectors ?? []).filter(k => k.evidence === 'trace').map(k => k.name)))].sort()
      .forEach(n => add(t, 'uncertainty', [`conn:${n}`], { name: n }, { priority: worstOf(snap.clients.filter(c => (c.account_connectors ?? []).some(k => k.name === n)).map(c => c.id)) * 10 + RANK.uncertainty })),
    // Not the routines whose tools the state of the account lists.
    'cloud-agent': t => res.agents.filter(a => a.runs_on.some(r => r !== 'local') && !(snap.agents ?? []).some(x => x.id === a.id && x.defined_by === 'routine')).forEach(a => { if (t.options !== 'stores' || storeOpts.length) add(t, 'uncertainty', [a.id], { name: a.name }); }),
    'possible-agent': t => res.possible_agents.forEach(p => add(t, 'uncertainty', [p.id], { name: p.name })),
    'store': t => stores.forEach(s => add(t, 'asset', [s.id], { name: spaceName(s), location: s.location })),
    'synced-store': t => stores.filter(s => s.remotes?.length).forEach(s => add(t, 'asset', [s.id], { name: spaceName(s), location: s.location })),
    'inventory': t => {
      const rows = [...res.agents.map(a => [a.id, a.parent ? L(`${a.name} (agente)`, `${a.name} (agent)`) : L(`${a.name} (piattaforma)`, `${a.name} (platform)`)] as [string, string]), ...stores.map(s => [s.id, L(`${spaceName(s)} (spazio)`, `${spaceName(s)} (space)`)] as [string, string])];
      if (rows.length) add(t, 'asset', [], { n: rows.length }, { rows, priority: 2 });
    },
    'always': t => add(t, 'gate', [], {}),
  };
  // Extended level: the common controls that rest on a declaration, by area.
  for (const c of controls(off, profile)) out.push({ id: `control:${c.id}`, template: 'control', level: 'extended', area: c.area, trigger: { kind: 'gate', ref: [] },
    text: c.text, why: L(`Perché il controllo ${c.id} (${c.title}) non si vede dalla configurazione e riguarda ${c.norms.length === 1 ? 'una norma attiva' : 'norme attive'}.`, `Because the control ${c.id} (${c.title}) cannot be seen in the configuration and is about ${c.norms.length === 1 ? 'a norm that applies' : 'norms that apply'}.`),
    effect: L('La risposta valuta il controllo per dichiarazione; se la scansione mostra uno scostamento, prevale lo scostamento e la contraddizione si vede.', 'The answer assesses the control on what you say; if the scan shows a deviation, the deviation prevails and the contradiction is shown.'),
    input: 'declared', options: DECLARED(), key: ['declared_controls', c.id], controls: [c.id], priority: 0 });
  for (const t of table.questions) {
    // A norm switched off by a gate asks nothing; what concerns only organisations is asked only of them.
    if (t.profile === 'organisation' && profile !== 'organisation') continue;
    if (t.norms_only?.every(n => off.includes(n))) continue;
    sel[t.on ?? '']?.(t);
  }

  // 4. Cap: the targeted questions by risk; those beyond the cap go to the extended level.
  const order = table.questions.map(t => t.id);
  const targeted = out.filter(q => q.level === 'targeted').sort((a, b) => b.priority - a.priority || order.indexOf(a.template) - order.indexOf(b.template) || (a.id < b.id ? -1 : 1));
  targeted.slice(table.targeted_cap).forEach(q => { q.level = 'extended'; q.area = L('Domande oltre il tetto del livello Mirato', 'Questions beyond the limit of the Targeted level'); });
  const by = (l: Level) => out.filter(q => q.level === l);
  const questions = [...by('gate'), ...by('knowledge'), ...targeted.filter(q => q.level === 'targeted'), ...targeted.filter(q => q.level === 'extended'), ...out.filter(q => q.level === 'extended' && !targeted.includes(q))];
  const cost = (qs: Question[]) => ({ questions: qs.length });
  const base = questions.filter(q => q.level === 'gate' || q.level === 'knowledge');
  return { profile, norms_off: off, questions, counts: { gate: by('gate').length, knowledge: by('knowledge').length, targeted: by('targeted').length, extended: by('extended').length },
    size: { base: cost(base), targeted: cost(questions.filter(q => q.level !== 'extended')), extended: cost(questions) } };
}

/* Answers older than the threshold (days before the scan) are not reused (3.8). */
export function staleAnswers(answers: Answers | undefined, scanAt: string | undefined, days: number): boolean {
  const d = answers?.meta?.date;
  if (!d || !scanAt) return false;
  return (Date.parse(scanAt.slice(0, 10)) - Date.parse(d.slice(0, 10))) / 86400000 > days;
}
