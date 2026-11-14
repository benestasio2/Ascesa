/* Compliance indicators: from the findings to the requirements of each framework (rules/compliance.yaml).
   Pure and deterministic like the engine. Applicability needs the context (questionnaire): without it,
   laws are "to be determined" and the mapping is shown without a score, never as a legal verdict. */
import type { Result } from './engine.ts';
import { storesOf } from './analysis.ts';

export interface Mapping {
  version: string;
  frameworks: { id: string; name: string; kind: string;
    requirements: { ref: string; title: string; why: string; rules: string[]; when?: 'high'; proof?: Proof }[];
    verify: { ref: string; title: string }[] }[];
}
/* Positive proofs read in the configuration: without one, a requirement with no findings is "not assessable", never met. */
export type Proof = 'approval-each-action';
/* Context from the questionnaire; every field optional. */
export interface Context { use?: 'personal' | 'organisation'; personal_data?: boolean; card_data?: boolean; high_risk_area?: boolean; personal_stores?: string[] }
export type Applies = 'yes' | 'no' | 'limited' | 'voluntary' | 'unknown';
export type ReqStatus = 'met' | 'not-met' | 'not-assessable' | 'not-checked';

export interface FrameworkView {
  id: string; name: string; kind: string; applies: Applies; reason: string;
  // Counts over the requirements the tool chose as verifiable from the configuration; no percentages (D3).
  counts: { verifiable: number; not_met: number; met: number; not_assessable: number };
  requirements: { ref: string; title: string; why: string; status: ReqStatus; judged: number; failing: string[]; causes: string[]; rules: string[]; not_evaluated: string[] }[];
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
        if (ctx.personal_stores?.length) return ['yes', `Dichiarato: dati personali di altre persone in ${ctx.personal_stores.map(id => res.graph.nodes.find(n => n.id === id)?.label ?? id).join(', ')}. Valutato sui rilievi che toccano questi spazi.`];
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
  // Components whose tools are not visible from this machine (cloud agents, the cloud account) are never judged.
  const visible = new Set(res.agents.filter(a => a.items.some(i => i.entry !== 'declared')).map(a => a.id));
  // GDPR per space (M6): with spaces declared to hold personal data of others, only the findings that touch them count.
  const failingFor = (rules: string[], fw?: string) => {
    const ps = fw === 'gdpr' ? ctx.personal_stores ?? [] : [];
    const fs = res.findings.filter(f => rules.includes(f.rule) && (!ps.length || storesOf(f, res).some(s => ps.includes(s))));
    return { fs, agents: [...new Set(fs.flatMap(f => (f.agent ? [f.agent] : f.path.filter(p => agents.includes(p)))))].sort() };
  };
  const proofs: Record<Proof, () => boolean> = {
    'approval-each-action': () => { const ps = res.agents.filter(a => !a.parent && visible.has(a.id)); return ps.length > 0 && ps.every(a => a.approval.status === 'yes' && a.approval.evidence.length > 0); },
  };

  const frameworks = map.frameworks.map((fw): FrameworkView => {
    const [ap, reason] = applies(fw.id);
    const requirements = ap === 'no' ? [] : fw.requirements.filter(r => !r.when || ctx.high_risk_area).map(r => {
      const evaluable = r.rules.filter(x => !notEval.has(x));
      const { fs, agents: failing } = evaluable.length ? failingFor(evaluable, fw.id) : { fs: [], agents: [] };
      const ids = new Set(fs.map(f => f.id));
      const status: ReqStatus = !evaluable.length ? 'not-checked' : fs.length ? 'not-met' : r.proof && proofs[r.proof]() ? 'met' : 'not-assessable';
      return { ref: r.ref, title: r.title, why: r.why, rules: r.rules, not_evaluated: r.rules.filter(x => notEval.has(x)), status,
        judged: evaluable.length ? visible.size : 0, failing, causes: res.causes.filter(c => c.findings.some(id => ids.has(id))).map(c => c.id) };
    });
    const v = requirements.filter(r => r.status !== 'not-checked');
    const counts = { verifiable: v.length, not_met: v.filter(r => r.status === 'not-met').length, met: v.filter(r => r.status === 'met').length, not_assessable: v.filter(r => r.status === 'not-assessable').length };
    return { id: fw.id, name: fw.name, kind: fw.kind, applies: ap, reason, counts, requirements, verify: ap === 'no' ? [] : fw.verify };
  });
  return { version: map.version, frameworks };
}
