/* What the assessment is and is not, and how to read its level (2026-12-12, after an external review of a report:
   a reader stopped at the word "critico" and took the assessment for a complete audit). One text for the report and
   the document for an assistant, so that the two never say different things. Pure. */
import type { Analysis } from '../engine/analysis.ts';
import type { Result } from '../engine/engine.ts';
import type { Risk, RiskLevel } from '../engine/risk.ts';
import type { RuleSet, Snapshot } from '../engine/types.ts';
import { tracesIn, unknownIn } from '../engine/engine.ts';
import { L, list, plural, words } from '../engine/lang.ts';
import { dateOf, FACTOR_IT, few } from './glossary.ts';

/* What the level leaves out, in one sentence that starts in the middle ("di Cursor vede solo…"): the same in the page, in
   the terminal and in the document for an assistant. Empty when nothing is missing. */
const UNREAD_IT = words<Record<string, string>>({ unreadable: 'non leggibile', unparsable: 'scritto in modo che non si interpreta', unsupported: 'non letto in questa versione' }, { unreadable: 'not readable', unparsable: 'written in a way that cannot be understood', unsupported: 'not read in this version' });
export function gapsOf(a: Analysis['assessed'], name: (id: string) => string): string {
  const of = (gap: string) => list(a.partial.filter(p => p.gap === gap).map(p => name(p.client)));
  const files = a.unread.slice(0, 4).map(f => `${f.location} (${UNREAD_IT[f.status] ?? f.status})`);
  return list([
    of('servers-only') ? L(`di ${of('servers-only')} vede solo i server MCP, non gli strumenti propri, i permessi e la sandbox`, `sees only the MCP servers of ${of('servers-only')}, not its built-in tools, permissions and sandbox`) : '',
    of('connectors') ? L(`di ${of('connectors')} non vede i connettori dell’account (Gmail, Drive…)`, `does not see the account connectors of ${of('connectors')} (Gmail, Drive…)`) : '',
    of('account') ? L(`di ${of('account')} non vede strumenti e permessi`, `does not see the tools and permissions of ${of('account')}`) : '',
    files.length ? L(`non ha potuto leggere ${list(files)}${a.unread.length > 4 ? ` e altri ${a.unread.length - 4}` : ''}`, `could not read ${list(files)}${a.unread.length > 4 ? ` and ${a.unread.length - 4} more` : ''}`) : '',
  ].filter(Boolean));
}
/* The sentence next to the level: not assessable, or a minimum (nothing is higher than critical: there can be more risks). */
export function gapNote(an: Analysis, name: (id: string) => string): string {
  const gaps = gapsOf(an.assessed, name);
  if (an.risk.level) return gaps ? L(`${an.risk.level === 'critical' ? 'I rischi possono essere di più' : 'Il livello può essere più alto'}: ASCESA ${gaps}.`, `${an.risk.level === 'critical' ? 'There can be more risks' : 'The level can be higher'}: ASCESA ${gaps}.`) : '';
  if (!an.assessed.platforms && !gaps) return L('ASCESA non ha trovato nessuna piattaforma di agenti su questo computer: non c’è niente da valutare.', 'ASCESA found no agent platform on this computer: there is nothing to assess.');
  // Risks that do not count (a trace, an experimental rule, an unknown component) are listed all the same.
  const some = an.risks.length > 0;
  return gaps ? L(`ASCESA non ha trovato rischi${some ? ' certi' : ''}, ma ${gaps}: per questo non dice «nessun rischio».`, `ASCESA found no ${some ? 'certain ' : ''}risks, but it ${gaps}: this is why it does not say “no risk”.`) : '';
}

/* A cloud routine: nobody is in front of the screen to confirm what it does. */
export const inRoutine = (res: Result, id: string | null | undefined): boolean => res.agents.some(a => a.id === id && a.runs_on.includes('cloud-routine'));
/* A factor of the likelihood in words. In a routine a model checks the actions, except the changes to files and what its list approves already. */
const FACTOR_ALONE = words<Record<string, string>>({ 'approval-partial': 'nessuno conferma le azioni, e alcune non le controlla nemmeno un modello', 'approval-filtered': 'nessuno conferma le azioni: le controlla un modello' },
  { 'approval-partial': 'nobody confirms the actions, and some are not even checked by a model', 'approval-filtered': 'nobody confirms the actions: a model checks them' });
export const factorSays = (res: Result, r: Risk, code: string): string => (inRoutine(res, r.agent) ? FACTOR_ALONE[code] : undefined) ?? FACTOR_IT[code] ?? code;

/* What does not count in the level and could raise it: the components ASCESA does not know, at their worst, and the traces
   of the cloud, if what they show is still there. level: the one the report would have then, when it is higher. */
export interface Possible { unknown: string[]; traces: string[]; level: RiskLevel | null }
export const possibleOf = (res: Result, an: Analysis): Possible => ({ unknown: unknownIn(res), traces: tracesIn(res), level: an.risk.worst_case_level });
const LEVEL_SAID = words<Record<RiskLevel, string>>({ low: 'basso', medium: 'medio', high: 'alto', critical: 'critico' }, { low: 'low', medium: 'medium', high: 'high', critical: 'critical' });
/* The level it could reach, as the end of a sentence; alone: the sentence says what the traces are, too. */
export function possibleLevel(p: Possible, alone = false): string {
  const lv = p.level && LEVEL_SAID[p.level], one = p.traces.length === 1;
  if (p.unknown.length) return lv ? L(`nel caso peggiore il livello sarebbe ${lv}`, `in the worst case the level would be ${lv}`) : L('anche nel caso peggiore il livello non cambierebbe', 'even in the worst case the level would not change');
  const holds = L(`${alone ? (one ? 'la traccia del cloud ' : 'le tracce del cloud ') : ''}${one ? 'è ancora valida' : 'sono ancora valide'}`, `${alone ? (one ? 'the trace' : 'the traces') + ' of the cloud' : one ? 'it' : 'they'} still ${one ? 'holds' : 'hold'}`);
  return lv ? L(`se ${holds} il livello sarebbe ${lv}`, `if ${holds} the level would be ${lv}`) : L(`anche se ${holds} il livello non cambierebbe`, `even if ${holds} the level would not change`);
}
/* One sentence for the page, the document for an assistant and the terminal. named: also which ones they are. */
export function possibleNote(p: Possible, named = false): string {
  const who = list([p.unknown.length ? `${L(plural(p.unknown.length, 'componente sconosciuto', 'componenti sconosciuti'), plural(p.unknown.length, 'unknown component', 'unknown components'))}${named ? ` (${few(p.unknown, 4)})` : ''}` : '',
    p.traces.length ? `${L(plural(p.traces.length, 'traccia del cloud da confermare', 'tracce del cloud da confermare'), plural(p.traces.length, 'trace of the cloud to confirm', 'traces of the cloud to confirm'))}${named ? ` (${few(p.traces, 4)})` : ''}` : ''].filter(Boolean));
  return who && `${who}: ${possibleLevel(p)}.`;
}
/* What the traces are, and the two ways to confirm them: said where there is room (About, the document for an assistant). */
export const tracesSay = (n: number) => L(`${n === 1 ? 'La conoscono' : 'Le conoscono'} solo i file di questo computer: quello che ${n === 1 ? 'mostra' : 'mostrano'} oggi può non esserci più. Per saperlo rispondi al questionario, oppure raccogli lo stato dell’account con la skill ascesa-cloud per Claude Code.`,
  `Only the files of this computer know ${n === 1 ? 'it' : 'them'}: what ${n === 1 ? 'it shows' : 'they show'} may be gone today. To find out, answer the questionnaire, or collect the state of the account with the ascesa-cloud skill for Claude Code.`);

/* The state of the Claude account the scan was given, in one sentence without its full stop: its date and what it covers. */
export function cloudSaid(c: NonNullable<Snapshot['cloud']>): string {
  const covers = list([c.connectors ? L(plural(c.connectors.connected, 'connettore collegato', 'connettori collegati'), `${plural(c.connectors.connected, 'connector', 'connectors')} linked`) : '',
    ...(c.routines ? [L(plural(c.routines.on, 'routine attiva', 'routine attive'), `${plural(c.routines.on, 'routine', 'routines')} on`), c.routines.off ? L(plural(c.routines.off, 'spenta', 'spente'), `${c.routines.off} off`) : ''] : [])].filter(Boolean));
  return L(`Stato dell’account Claude ${dateOf(new Date(c.collected_at))}, raccolto con la skill ascesa-cloud: ${covers}`, `State of the Claude account ${dateOf(new Date(c.collected_at))}, collected with the ascesa-cloud skill: ${covers}`);
}

/* What is already in place, one sentence each: said next to the level, so that the report is not only what is missing. */
export function protects(an: Analysis, name: (id: string) => string): string[] {
  const { asks, confined, read_only, fixed } = an.defences, names = (ids: string[]) => list(ids.map(name));
  return [asks.length ? L(`${names(asks)} ${asks.length === 1 ? 'chiede' : 'chiedono'} una conferma prima di ogni azione`, `${names(asks)} ${asks.length === 1 ? 'asks' : 'ask'} for a confirmation before every action`) : '',
    confined.length ? L(`i comandi di ${names(confined)} girano in un ambiente chiuso, con la rete limitata`, `the commands of ${names(confined)} run in a closed environment, with a limited network`) : '',
    read_only.length ? L(`${names(read_only)} ${read_only.length === 1 ? 'può' : 'possono'} solo leggere`, `${names(read_only)} can only read`) : '',
    fixed.count ? (fixed.count === fixed.of ? L(fixed.of === 1 ? 'il server MCP installato come pacchetto ha la versione fissata' : `i ${fixed.of} server MCP installati come pacchetto hanno la versione fissata`, fixed.of === 1 ? 'the MCP server installed as a package has a fixed version' : `the ${fixed.of} MCP servers installed as packages have a fixed version`)
      : L(`${fixed.count} server MCP su ${fixed.of} ${fixed.count === 1 ? 'ha' : 'hanno'} la versione fissata`, `${fixed.count} of ${fixed.of} MCP servers ${fixed.count === 1 ? 'has' : 'have'} a fixed version`)) : ''].filter(Boolean);
}

export const SCOPE = words({ is: 'Un’autovalutazione della configurazione degli agenti AI di questo computer, alla data della scansione: dice cosa la configurazione consente, a partire dai file letti.',
  not: 'Non è un penetration test (nessun attacco viene tentato), non osserva cosa fanno davvero gli agenti e non è un audit di conformità né una certificazione.',
  norms: 'Le norme sono indicatori tecnici: se una norma si applica dipende dalle risposte sul contesto (uso personale o professionale, dati di altre persone), non dalla configurazione, e va confermato da chi conosce il contesto.',
  score: 'Livello = probabilità × impatto, ciascuno da 1 a 4: basso 1-3, medio 4-6, alto 8-9, critico 12-16. Un rischio che poggia solo su elementi incerti è «da confermare»; quelli di regole sperimentali, di componenti sconosciuti (caso peggiore) o di tracce del cloud da confermare sono elencati ma non fissano il livello.' },
{ is: 'A self-assessment of the configuration of the AI agents on this computer, at the date of the scan: it says what the configuration allows, starting from the files read.',
  not: 'It is not a penetration test (no attack is attempted), it does not watch what the agents really do, and it is neither a compliance audit nor a certification.',
  norms: 'The norms are technical indicators: whether a norm applies depends on the answers on the context (personal or professional use, data of other people), not on the configuration, and has to be confirmed by someone who knows the context.',
  score: 'Level = likelihood × impact, each from 1 to 4: low 1-3, medium 4-6, high 8-9, critical 12-16. A risk that rests only on uncertain elements is “to be confirmed”; the ones of experimental rules, of unknown components (worst case) or of traces of the cloud to confirm are listed but do not set the level.' });

/* Coverage of the checks: a check is a rule and counts once, not once per element. It is assessed in full when every
   element is, in part when some cannot be seen or have no answer. One count for the page and for the document. */
export function checksOf(res: Result, rules: RuleSet) {
  const all = rules.rules.map(r => { const ks = res.controls.filter(k => k.rule === r.id && k.outcome !== 'not-applicable');
    return { id: r.id, n: ks.length, ev: ks.filter(k => k.outcome === 'passed' || k.outcome === 'failed').length, notes: [...new Set(ks.filter(k => k.outcome === 'not-evaluated').map(k => k.note ?? L('nessuna prova', 'no evidence')))] }; }).filter(r => r.n);
  return { all, full: all.filter(r => r.ev === r.n), part: all.filter(r => r.ev && r.ev < r.n), none: all.filter(r => !r.ev) };
}
/* Every place of the computer the report speaks of, once: the ones the scan looked at, the files with instructions, the
   spaces. */
export function placesOf(snap: Snapshot): { checked: number; read: number } {
  const at = new Map<string, string>(), add = (location: string | undefined, status: string) => { if (location && !at.has(location)) at.set(location, status); };
  ((snap.coverage as { searched?: { location: string; status: string }[] }).searched ?? []).forEach(s => add(s.location, s.status));
  [...(snap.instructions ?? []), ...(snap.agents ?? []), ...(snap.skills ?? [])].forEach(x => add(x.path, 'found'));
  (snap.stores ?? []).forEach(s => add(s.location, 'found'));
  return { checked: at.size, read: [...at.values()].filter(s => s === 'found').length };
}

/* The risks in three groups: confirmed by the configuration, to be verified (uncertain elements, experimental rules,
   worst case of unknown components, traces of the cloud), and what could not be assessed (areas not seen, rules not evaluated). */
export function riskSplit(an: Analysis, unseen: number) {
  const confirmed = an.risks.filter(r => !r.tentative && !r.experimental && !r.worst_case);
  const toVerify = an.risks.length - confirmed.length;
  const order = ['critical', 'high', 'medium', 'low'];
  const confirmedLevel = [...confirmed].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level))[0]?.level ?? null;
  return { confirmed: confirmed.length, toVerify, unseen, confirmedLevel };
}
