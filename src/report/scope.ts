/* What the assessment is and is not, and how to read its level (2026-12-12, after an external review of a report:
   a reader stopped at the word "critico" and took the assessment for a complete audit). One text for the report and
   the document for an assistant, so that the two never say different things. Pure. */
import type { Analysis } from '../engine/analysis.ts';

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
