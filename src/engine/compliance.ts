/* Compliance indicators: from the findings to the requirements of each framework (rules/compliance.yaml).
   Pure and deterministic like the engine. Applicability needs the context (questionnaire): without it,
   laws are "to be determined" and the levels are shown as a benchmark, never as a legal verdict. */
import type { Result } from './engine.ts';

export interface Mapping {
  version: string;
  frameworks: { id: string; name: string; kind: string;
    requirements: { ref: string; title: string; rules: string[]; when?: 'high' }[];
    verify: { ref: string; title: string }[] }[];
}
/* Context from the questionnaire; every field optional. */
export interface Context { use?: 'personal' | 'organisation'; personal_data?: boolean; card_data?: boolean; high_risk_area?: boolean }
export type Applies = 'yes' | 'no' | 'limited' | 'voluntary' | 'unknown';
export type Level = 'aligned' | 'partially' | 'not-aligned' | 'not-checked' | 'not-applicable';

export interface FrameworkView {
  id: string; name: string; kind: string; applies: Applies; reason: string; level: Level; share: number | null;
  requirements: { ref: string; title: string; status: 'met' | 'not-met' | 'not-checked'; agents_ok: number; agents_judged: number; failing: string[]; rules: string[]; not_evaluated: string[] }[];
  verify: { ref: string; title: string }[];
}

export function compliance(res: Result, map: Mapping, ctx: Context = {}): { version: string; frameworks: FrameworkView[] } {
  const agents = res.agents.map(a => a.id);
  const notEval = new Set(res.not_evaluated.map(n => n.rule));
  const personal = ctx.use === 'personal';
  const applies = (id: string): [Applies, string] => {
    switch (id) {
      case 'gdpr':
        if (personal) return ['no', 'Uso solo personale: esenzione domestica, art. 2(2)(c). Si applica appena gli agenti trattano dati di altre persone per lavoro.'];
        if (ctx.personal_data === false) return ['no', 'Dichiarato: gli agenti non trattano dati personali di altre persone.'];
        if (ctx.personal_data) return ['yes', 'Dichiarato: gli agenti trattano dati personali di altre persone.'];
        return ['unknown', 'Dipende da cosa trattano gli agenti: si applica se toccano dati di altre persone per lavoro; per un uso solo personale vale l’esenzione domestica (art. 2(2)(c)).'];
      case 'aiact':
        if (personal) return ['no', 'Uso personale e non professionale: gli obblighi del deployer non si applicano, art. 2(10).'];
        if (ctx.high_risk_area) return ['yes', 'Dichiarato: uso in un’area ad alto rischio (Allegato III). Si applicano gli obblighi dell’art. 26.'];
        if (ctx.high_risk_area === false) return ['limited', 'Uso fuori dalle aree ad alto rischio: restano alfabetizzazione e, se serve, trasparenza.'];
        return ['unknown', 'Dipende dall’uso: personale, professionale, o in un’area ad alto rischio (Allegato III).'];
      case 'pci':
        if (ctx.card_data === false) return ['no', 'Dichiarato: nessun dato di carte di pagamento raggiungibile dagli agenti.'];
        if (ctx.card_data) return ['yes', 'Dichiarato: dati di carte di pagamento raggiungibili dagli agenti.'];
        return ['unknown', 'Si applica se gli agenti raggiungono dati di carte di pagamento.'];
      default:
        return ['voluntary', 'Norma volontaria: vincolante solo se sei certificato o vuoi certificarti. Mostrata come riferimento.'];
    }
  };
  // Agents involved in a finding: its agent, or the agents on its path (shared identity has none).
  const failingFor = (rules: string[]) => [...new Set(res.findings.filter(f => rules.includes(f.rule))
    .flatMap(f => (f.agent ? [f.agent] : f.path.filter(p => agents.includes(p)))))].sort();

  const frameworks = map.frameworks.map((fw): FrameworkView => {
    const [ap, reason] = applies(fw.id);
    const requirements = ap === 'no' ? [] : fw.requirements.filter(r => !r.when || ctx.high_risk_area).map(r => {
      const evaluable = r.rules.filter(x => !notEval.has(x));
      const failing = failingFor(evaluable);
      return { ref: r.ref, title: r.title, rules: r.rules, not_evaluated: r.rules.filter(x => notEval.has(x)),
        status: !evaluable.length ? 'not-checked' as const : failing.length ? 'not-met' as const : 'met' as const,
        agents_ok: evaluable.length ? agents.length - failing.length : 0, agents_judged: evaluable.length ? agents.length : 0, failing };
    });
    const checked = requirements.filter(r => r.status !== 'not-checked');
    const pairs = checked.reduce((n, r) => n + r.agents_judged, 0), good = checked.reduce((n, r) => n + r.agents_ok, 0);
    const share = pairs ? Math.round(100 * good / pairs) : null;
    // All requirement x agent pairs met = aligned, at least half = partially, less = not aligned.
    const level: Level = ap === 'no' ? 'not-applicable' : share === null ? 'not-checked'
      : checked.every(r => r.status === 'met') ? 'aligned' : share >= 50 ? 'partially' : 'not-aligned';
    return { id: fw.id, name: fw.name, kind: fw.kind, applies: ap, reason, level, share, requirements, verify: ap === 'no' ? [] : fw.verify };
  });
  return { version: map.version, frameworks };
}
