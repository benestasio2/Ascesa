/* What the tabs of the page share: the words, the names of components and risks, the links between the tabs, the graph's
   paths. viewOf reads the result once; each tab is a file of its own (summary-view, plan-view, risks-view, findings-view,
   state-view, knowledge-view, norms-view, contribute-view, about-view) and render.ts puts them in the page. */
import type { Result } from '../engine/engine.ts';
import type { Cap, RuleSet, Severity, Snapshot } from '../engine/types.ts';
import type { Answers } from '../engine/answers.ts';
import type { Analysis } from '../engine/analysis.ts';
import type { Risk } from '../engine/risk.ts';
import type { Contribution } from '../engine/contribution.ts';
import { unknownIn, unknownOf } from '../engine/engine.ts';
import { causeAction, CLIENT_IT, dateOf, detailIt, esc, GRANTEE_IT, inputKind, NOT_COVERED_IT, prepA, SEV_LABEL } from './glossary.ts';
import { gapNote } from './scope.ts';

/* Exit channels (2026-12-14), as the graph names them. */
export const EXIT_ORDER = ['web', 'message', 'share', 'unknown'];
export const EXIT_IT: Record<string, string> = { web: 'Web', message: 'Messaggi a persone', share: 'Condivisione e pubblicazione', unknown: 'canale non noto' };
export const SEV: Severity[] = ['critical', 'high', 'medium', 'low', 'review'];
export const SEV_CLASS: Record<Severity, string> = { critical: 'crit', high: 'high', medium: 'med', low: 'info', review: 'info' };
export const SEV_IT = SEV_LABEL;
export const STATUS_IT: Record<string, string> = { found: 'trovato', absent: 'assente', unreadable: 'non leggibile', unparsable: 'non interpretabile', skipped: 'saltato', unsupported: 'non supportato' };
export const ORIGIN_IT: Record<string, string> = { user: 'te', project: 'un repository', plugin: 'un plugin di terzi', extension: 'un’estensione di terzi', managed: 'l’organizzazione', unknown: 'non si sa' };
export const APPLIES_IT: Record<string, [string, string]> = { yes: ['si applica', 'high'], no: ['non si applica', 'info'], limited: ['obblighi limitati', 'info'], voluntary: ['volontaria', 'info'], unknown: ['da determinare', 'med'] };
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const list = (a: string[]) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);
export const lcFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const uniqS = (a: string[]) => [...new Set(a)];
export const cap1 = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
/* Levels of risk, probability and impact in words (Tappa 6): never the numbers of the scale in what the reader sees. */
export const RL_IT: Record<string, string> = { low: 'Basso', medium: 'Medio', high: 'Alto', critical: 'Critico' };
export const PL_IT: Record<number, string> = { 1: 'bassa', 2: 'media', 3: 'alta', 4: 'critica' };
export const IL_IT: Record<number, string> = { 1: 'basso', 2: 'medio', 3: 'alto', 4: 'critico' };
export const RL_CLASS: Record<string, string> = { low: 'info', medium: 'med', high: 'high', critical: 'crit' };
export const THR_IT: Record<string, string> = { low: 'basso', medium: 'medio', high: 'alto' };
/* Points of a factor, with their sign. */
export const pts = (n: number) => (n > 0 ? `+${String(n).replace('.', ',')}` : String(n).replace('.', ','));
export const chip = ([label, cls]: [string, string]) => `<span class="chip ${cls}">${esc(label)}</span>`;
export const stat = (n: string, label: string, sub = '', cls = '') => `<div class="stat ${cls}"><b>${n}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
/* «da confermare» (2026-12-12): under the level, on a line of its own, where there is room; lighter and on the same line in the
   badges (header, graph). */
export const tentBelow = (tent: boolean) => (tent ? ' <span class="tent">da confermare</span>' : '');
export const tentInline = (tent: boolean) => (tent ? ' <small class="tent-i">da confermare</small>' : '');
/* Where a change between two scans comes from, when the previous one kept the fingerprints of the components. */
export const ORIG_IT: Record<string, [string, string]> = { environment: ['dal tuo ambiente', 'la configurazione di un componente coinvolto è cambiata'], ascesa: ['dall’aggiornamento di ASCESA', 'nessun componente coinvolto è cambiato: è cambiato il catalogo, le regole o il motore'], other: ['da altro', 'nessun componente coinvolto è cambiato né ASCESA: per esempio le risposte al questionario'] };

export type Snap = Snapshot & { collected_at?: string; collector?: { version: string }; host: { os: string; os_version?: string };
  coverage: { searched: { source: string; location: string; status: string; detail?: string }[]; not_covered: { area: string; reason: string }[] } };
export type Agent = Result['agents'][0];
/* model and bundle are embedded only in the file written to disk; the page calls render again without them. */
export interface Assets { css: string; js: string; bundle?: string; model?: string; redacted?: boolean; ai?: string; contribution?: Contribution; prevTreatment?: Answers['treatment'];
  integrity?: { snapshot: string; catalog: string; rules: string; advisories: string | null; controls: string; questions: string; answers: string | null; files_read: number } }
export type View = ReturnType<typeof viewOf>;

export function viewOf(snap: Snap, res: Result, rules: RuleSet, assets: Assets, answers: Answers | undefined, an: Analysis) {
  const rule = (id: string) => rules.rules.find(r => r.id === id)!;
  const t = (id: string) => ({ fix: rule(id).title, ...(rule(id).it ?? { title: rule(id).title, summary: rule(id).summary, remediation: rule(id).remediation }) });
  const clients = new Map(snap.clients.map(c => [c.id, c as typeof c & { config_files?: string[]; sandbox?: { filesystem?: Record<string, string[]> } }]));
  const grants = new Map((snap.grants ?? []).map(g => [`grant:${g.id}`, g]));
  const byId = new Map(res.agents.map(a => [a.id, a]));
  // Readable names (C6): grantees by kind and their original reference, identities and secrets by label, tools by name.
  const names = new Map<string, string>(res.graph.nodes.map(n => [n.id, n.label]));
  for (const [id, g] of grants) names.set(id, g.grantee.kind === 'other' ? 'altri scrittori dichiarati nel questionario' : `${(GRANTEE_IT[g.grantee.kind] ?? [g.grantee.kind])[0]} ${g.grantee.ref}`);
  (snap.identities ?? []).forEach(i => names.set(i.id, detailIt(i.label ?? i.kind)));
  (snap.secrets ?? []).forEach(s => names.set(s.id, s.name));
  (snap.mcp_servers ?? []).forEach(m => names.set(m.id, `server MCP ${m.name}`));
  res.agents.forEach(a => a.items.forEach(it => { if (!names.has(it.id)) names.set(it.id, it.name); }));
  // The elements without an owner are one risk of the whole environment, not of a component.
  names.set('owners', 'Tutto l’ambiente');
  const name = (id: string | null) => (id ? names.get(id) ?? id : '—');
  // Product and version of a platform, next to its name (1.8): "Assistente codice · Claude Code 2.0.14".
  const productOf = (clientId: string) => { const c = clients.get(clientId); return c ? `${CLIENT_IT[c.kind] ?? c.kind}${c.version ? ' ' + c.version : ''}` : ''; };
  const productLine = (a: { client: string; parent: string | null }) => (a.parent ? '' : productOf(a.client) || '');
  /* The exit of a path is named by the channels of the component before it (2026-12-14), as the graph draws them. */
  const exitName = (from: string | undefined) => {
    const ex = EXIT_ORDER.filter(x => (byId.get(from ?? '')?.items ?? []).some(it => it.caps.includes('E') && (it.channels ?? ['unknown']).includes(x as never)));
    return ex.length && !(ex.length === 1 && ex[0] === 'unknown') ? list(ex.map(x => (x === 'unknown' ? 'Internet' : EXIT_IT[x]))) : 'Internet';
  };
  const pathNames = (p: string[]) => p.map((x, i) => (x === 'internet' ? exitName(p[i - 1]) : name(x)));
  const pathText = (p: string[]) => pathNames(p).map(x => `<b>${esc(x)}</b>`).join(' → ');
  const at = snap.collected_at ? new Date(snap.collected_at) : null;
  const time = at ? `${at.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC` : '';
  const when = at ? `${at.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}, ${time}` : 'non registrata';
  const scanOf = at ? `Scansione ${dateOf(at)}, ${time}` : 'Scansione senza data';
  const f = res.findings;
  const withCap = (a: Agent | undefined, c: Cap) => (a ? a.items.filter(i => i.caps.includes(c)).map(i => i.name) : []);
  // Tab holding an element (Tappa 6): findings and checks in Rilievi, controls in Norme, thanks and contribution in Contribuisci (About when there is nothing to send), method and coverage in About.
  const tabOf = (id: string) => id.startsWith('causa-') || id === 'controlli' ? 'rilievi' : id === 'raccomandazioni' || id === 'situazione' ? 'piano' : id.startsWith('ctl-') || id.startsWith('norma-') || id === 'controlli-comuni' ? 'norme'
    : id === 'contribuisci' || (id === 'grazie' && !!assets.contribution) ? 'contribuisci' : id === 'rischio-metodo' ? 'metodo' : id.startsWith('rischio') || id === 'rischi' ? 'rischi' : id === 'conoscenza' || id === 'andamento' ? 'conoscenza' : 'metodo';
  const goto = (id: string, label: string) => `<a href="#${esc(id)}" data-goto="${tabOf(id)}" data-scroll="${esc(id)}">${label}</a>`;
  // Taxonomy (B1): platforms run agents and own tools and permissions; agents have instructions of their own.
  const platforms = res.agents.filter(a => !a.parent), subagents = res.agents.filter(a => a.parent);
  // Counted by cause (B2): one thing to fix is one item, whatever the number of entities it touches.
  const C = res.causes;
  const riskTitle = (r: Risk) => ({
    leak: `Uscita di dati da ${name(r.agent)}`, integrity: `Azioni irreversibili guidate da contenuti non fidati su ${name(r.agent)}`,
    instructions: `Istruzioni alterate per ${name(r.agent)}`, cloud: `Lavoro dal cloud su ${name(r.subject)}`,
    credential: (r.causes ?? []).some(c => c.startsWith('R21-')) ? `Credenziali cloud usabili da ${name(r.agent)}` : (r.causes ?? []).some(c => c.startsWith('R23-')) ? `File di credenziali in ${name(r.subject)}` : `Credenziale leggibile in ${r.subject}`,
    supply: `Componenti di terzi non controllati su ${name(r.client)}`, accountability: 'Azioni non attribuibili: account condiviso', unknown: `Strumento sconosciuto su ${name(r.client)}`,
    governance: 'Elementi senza responsabile', weakness: `Impostazioni non sicure su ${name(r.client)}` } as Record<string, string>)[r.kind];
  // Nothing found and something not seen: not assessable, in a neutral colour (0.7).
  const blank = !an.risk.level && !an.assessed.complete, NONE_IT = blank ? 'Non valutabile' : 'Nessun rischio';
  // The level of the report, from its risks (4.5), and the sentence that explains it.
  const rk = an.risk, levelClass = rk.level ? RL_CLASS[rk.level] : blank ? 'na' : 'ok', levelWord = rk.level ? RL_IT[rk.level] : NONE_IT, levelTent = !!rk.level && rk.tentative;
  const levelFirst = rk.cause ? `${RL_IT[rk.level!]} perché il rischio più alto è “${esc(riskTitle(rk.cause))}”: probabilità ${PL_IT[rk.cause.likelihood.value]}, impatto ${IL_IT[rk.cause.consequence.value]}.` : blank ? '' : C.length ? 'Nessuna causa conta nel livello: quelle trovate vengono da regole sperimentali o da componenti che ASCESA non conosce.' : 'Nessuna causa trovata nelle configurazioni lette.';
  // Unknown components: their worst-case risks do not set the level; the level they would reach is said next to it.
  const worstNames = unknownIn(res), wcLevel = rk.worst_case_level, gaps = gapNote(an, name);
  // Why a path is a path (C7): each step said in words, from the edges of the graph. The logic stays the engine's.
  const edgeOf = (a: string, b: string) => res.graph.edges.find(e => e.from === a && e.to === b);
  const reasoning = (p: string[]) => {
    const out: string[] = [];
    if (!p.length) return out;
    const first = p[0], a0 = byId.get(first), st0 = (snap.stores ?? []).find(s => s.id === first);
    if (grants.has(first)) out.push(`${name(first)} è un ingresso di contenuti non fidati: riceve richieste da fuori, che da questo PC non si vedono.`);
    else if (a0 && a0.ingress === 'direct') out.push(`${a0.name} legge contenuti non fidati${withCap(a0, 'U').length ? ` con ${list(withCap(a0, 'U'))}` : ''}.`);
    else if (st0 && (st0.kind === 'mailbox' || st0.kind === 'web')) out.push(`${name(first)} contiene testi scritti da altri.`);
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1], e = edgeOf(a, b);
      if (b === 'internet') {
        const ex = EXIT_ORDER.filter(x => (byId.get(a)?.items ?? []).some(it => it.caps.includes('E') && (it.channels ?? ['unknown']).includes(x as never)));
        out.push(`${name(a)} può inviare dati all’esterno${ex.length ? ` (${list(ex.map(x => EXIT_IT[x].toLowerCase()))})` : ''}${withCap(byId.get(a), 'E').length ? ` con ${list(withCap(byId.get(a), 'E'))}` : ''}.`);
      }
      else if (!e) continue;
      else if (e.type === 'writes') out.push(`${name(b)} è raggiungibile perché ${name(a)} ci può scrivere.`);
      else if (e.type === 'syncs') out.push(`${name(b)} riceve quello che entra in ${name(a)}: sono sincronizzate con lo stesso repository remoto.`);
      else if (e.type === 'instructs') out.push(`${name(b)} prende istruzioni da ${name(a)}.`);
      else if (e.type === 'reads') out.push(`${name(b)} legge ${name(a)}.`);
      else if (e.type === 'delegates') out.push(`${name(b)} riceve compiti da ${name(a)}.`);
      else if (e.type === 'reaches') out.push(`${name(a)} può leggere la credenziale ${name(b)}.`);
    }
    return out;
  };
  // Coverage of the controls (first real use): a control is a rule and counts once, not once per element. It is
  // evaluated in full when every element is, in part when some elements are not visible or have no answer.
  const ctlRules = rules.rules.map(r => { const ks = res.controls.filter(k => k.rule === r.id && k.outcome !== 'not-applicable');
    return { id: r.id, n: ks.length, ev: ks.filter(k => k.outcome === 'passed' || k.outcome === 'failed').length, notes: [...new Set(ks.filter(k => k.outcome === 'not-evaluated').map(k => k.note ?? 'nessuna prova'))] }; }).filter(r => r.n);
  const fullR = ctlRules.filter(r => r.ev === r.n), partR = ctlRules.filter(r => r.ev && r.ev < r.n), noneR = ctlRules.filter(r => !r.ev);
  const causeTitle = (id: string) => { const c = C.find(x => x.id === id)!; return `${c.rule} ${t(c.rule).title} (${list(c.entities.map(name))})`; };
  // Scenarios (M8): the two or three worst causes with a chain, told in steps and played on the graph.
  const scenarioOf = (c: Result['causes'][0]) => {
    const x = f.find(y => y.id === c.findings[0])!, a = x.agent ? byId.get(x.agent) : undefined;
    if (!a) return null;
    const S: { from: string | null; to: string | null; t: string }[] = [];
    const pi = list(withCap(a, 'P')) || 'i dati che vede', ei = list(withCap(a, 'E')) || 'gli strumenti di rete';
    if (x.rule === 'R1') {
      // Only the inputs this component has (1.9): a web page if it reads the web, an email if it reads mail, and so on.
      const kinds = uniqS(a.items.filter(i => i.caps.includes('U')).map(i => inputKind(i.name)));
      S.push({ from: 'ext', to: a.id, t: `Un contenuto scritto da altri (${list(kinds)}) arriva ${prepA(a.name)} attraverso ${list(withCap(a, 'U'))}.` });
      S.push({ from: null, to: null, t: `Il contenuto contiene un’istruzione nascosta: ${a.name} la legge come se fosse tua.` });
      S.push({ from: null, to: null, t: `${a.name} legge dati privati con ${pi}.` });
      S.push({ from: a.id, to: 'internet', t: `Li invia all’esterno con ${ei}.` });
    } else if (['R2', 'R3', 'R6', 'R7'].includes(x.rule) && x.path.length > 1) {
      const p = x.rule === 'R2' ? x.path.filter(n => n !== 'internet') : x.path;
      const words = reasoning(p);
      if (words[0]) S.push({ from: null, to: null, t: words[0] });
      for (let i = 0; i < p.length - 1 && S.length < 4; i++) S.push({ from: p[i], to: p[i + 1], t: words[i + 1] ?? `${name(p[i])} → ${name(p[i + 1])}` });
      S.push(x.rule === 'R2' ? { from: a.id, to: 'internet', t: `${a.name} legge dati privati con ${pi} e può inviarli all’esterno con ${ei}.` }
        : x.rule === 'R3' ? { from: null, to: null, t: `${a.name} può cancellare, sovrascrivere o pubblicare con ${list(withCap(a, 'A'))}.` }
        : x.rule === 'R6' ? { from: null, to: null, t: `Alla prossima esecuzione ${a.name} carica le istruzioni alterate e le segue.` }
        : { from: null, to: null, t: 'La credenziale finisce a disposizione del contenuto manipolato.' });
    } else return null;
    return { cause: c.id, agent: a.id, title: t(c.rule).title, steps: S.slice(0, 5) };
  };
  // One scenario per kind of cause (1.9): direct, indirect, instructions; then the others. The worst open cause of each kind.
  const scenarios = [['R1'], ['R2'], ['R6'], ['R3', 'R7']].map(rs => C.filter(c => rs.includes(c.rule)).map(scenarioOf).find(x => !!x))
    .filter((x): x is NonNullable<ReturnType<typeof scenarioOf>> => !!x).slice(0, 3);
  const originOf = (id: string) => an.diff?.origin?.[id];
  // One list for what was not seen (C8): the same in the summary, the coverage and the method.
  const unseen = [...snap.coverage.not_covered.map(x => NOT_COVERED_IT[x.area] ?? x.area), ...res.not_evaluated.map(x => t(x.rule).title + ' (regola non valutata)')];
  const hasAnswers = !!answers && Object.keys(answers).length > 1;
  const rowLabel = (r: Analysis['remediation'][0]) => r.kind === 'change' ? r.label : (() => { const c = C.find(x => x.id === r.cause)!; return causeAction(t(c.rule).fix, list(c.entities.map(name)), r.remedy, unknownOf(res, c)); })();
  const paths = an.paths, chokesL = an.chokes;
  // Linked views (phase 4): plan, risks and causes open the graph on their paths; paths and choke points lead back.
  const pathsOfCauses = (ids: string[]) => { const fids = new Set(C.filter(c => ids.includes(c.id)).flatMap(c => c.findings)); return paths.filter(p => fids.has(p.id)).map(p => p.id); };
  const seeGraph = (ids: string[], choke?: string) => choke || ids.length ? `<a class="gsee" href="#grafo" data-goto="stato" data-scroll="grafo" ${choke ? `data-choke-link="${esc(choke)}"` : `data-paths="${esc(ids.join(' '))}"`}>Vedi nel grafo${!choke && ids.length > 1 ? ` (${ids.length} percorsi)` : ''}</a>` : '';
  // Where the confirmation of the actions comes from: files and keys, or the mode the installed version starts with.
  const approvalWhy = (a: Agent | undefined): string => {
    const c = clients.get(a?.client ?? ''), ev = a?.approval.evidence ?? [];
    return [...ev.slice(0, 6).map(e => `<code>${esc(e.file)}</code> → <code>${esc(e.key)}</code> = <code>${esc(e.value)}</code>`), ...(ev.length > 6 ? [`e altre ${ev.length - 6} regole`] : []),
      ...(a?.approval.source ? [`modalità predefinita di ${esc(c?.label ?? c?.kind ?? '')}${c?.version ? ` ${esc(c.version)}` : ''}: nessun file la imposta`] : [])].join('; ');
  };
  return { snap, res, rules, assets, answers, an, rule, t, clients, grants, byId, name, productLine, pathNames, pathText, when, scanOf, f, withCap, goto, platforms, subagents, C,
    riskTitle, blank, NONE_IT, levelClass, levelWord, levelTent, levelFirst, worstNames, wcLevel, gaps, edgeOf, reasoning, ctlRules, fullR, partR, noneR, causeTitle, scenarios, originOf, unseen, hasAnswers, rowLabel, paths, chokesL, pathsOfCauses, seeGraph, approvalWhy };
}
