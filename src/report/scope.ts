/* What the assessment is and is not, and how to read its level (2026-12-12, after an external review of a report:
   a reader stopped at the word "critico" and took the assessment for a complete audit). One text for the report and
   the document for an assistant, so that the two never say different things. Pure. */
import type { Analysis } from '../engine/analysis.ts';

/* What the level leaves out, in one sentence that starts in the middle ("di Cursor vede solo…"): the same in the page, in
   the terminal and in the document for an assistant. Empty when nothing is missing. */
const joined = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] ?? '');
const UNREAD_IT: Record<string, string> = { unreadable: 'non leggibile', unparsable: 'scritto in modo che non si interpreta', unsupported: 'non letto in questa versione' };
export function gapsOf(a: Analysis['assessed'], name: (id: string) => string): string {
  const of = (gap: string) => joined(a.partial.filter(p => p.gap === gap).map(p => name(p.client)));
  const files = a.unread.slice(0, 4).map(f => `${f.location} (${UNREAD_IT[f.status] ?? f.status})`);
  return joined([
    of('servers-only') ? `di ${of('servers-only')} vede solo i server MCP, non gli strumenti propri, i permessi e la sandbox` : '',
    of('connectors') ? `di ${of('connectors')} non vede i connettori dell’account (Gmail, Drive…)` : '',
    of('account') ? `di ${of('account')} non vede strumenti e permessi` : '',
    files.length ? `non ha potuto leggere ${joined(files)}${a.unread.length > 4 ? ` e altri ${a.unread.length - 4}` : ''}` : '',
  ].filter(Boolean));
}
/* The sentence next to the level: not assessable, or a minimum (nothing is higher than critical: there can be more risks). */
export function gapNote(an: Analysis, name: (id: string) => string): string {
  const gaps = gapsOf(an.assessed, name);
  if (an.risk.level) return gaps ? `${an.risk.level === 'critical' ? 'I rischi possono essere di più' : 'Il livello può essere più alto'}: ASCESA ${gaps}.` : '';
  if (!an.assessed.platforms && !gaps) return 'ASCESA non ha trovato nessuna piattaforma di agenti su questo computer: non c’è niente da valutare.';
  return gaps ? `ASCESA non ha trovato rischi, ma ${gaps}: per questo non dice «nessun rischio».` : '';
}

export const SCOPE_IS = 'Un’autovalutazione della configurazione degli agenti AI di questo computer, alla data della scansione: dice cosa la configurazione consente, a partire dai file letti.';
export const SCOPE_NOT = 'Non è un penetration test (nessun attacco viene tentato), non osserva cosa fanno davvero gli agenti e non è un audit di conformità né una certificazione.';
export const SCOPE_NORMS = 'Le norme sono indicatori tecnici: se una norma si applica dipende dalle risposte sul contesto (uso personale o professionale, dati di altre persone), non dalla configurazione, e va confermato da chi conosce il contesto.';
export const SCORE_RULE = 'Livello = probabilità × impatto, ciascuno da 1 a 4: basso 1-3, medio 4-6, alto 8-9, critico 12-16. Un rischio che poggia solo su elementi incerti è «da confermare»; quelli di regole sperimentali o di componenti sconosciuti (caso peggiore) sono elencati ma non fissano il livello.';

/* The risks in three groups: confirmed by the configuration, to be verified (uncertain elements, experimental rules,
   worst case of unknown components), and what could not be assessed (areas not seen, rules not evaluated). */
export function riskSplit(an: Analysis, unseen: number) {
  const confirmed = an.risks.filter(r => !r.tentative && !r.experimental && !r.worst_case);
  const toVerify = an.risks.length - confirmed.length;
  const order = ['critical', 'high', 'medium', 'low'];
  const confirmedLevel = [...confirmed].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level))[0]?.level ?? null;
  return { confirmed: confirmed.length, toVerify, unseen, confirmedLevel };
}
