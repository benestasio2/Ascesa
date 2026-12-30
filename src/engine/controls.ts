/* Common controls, gap analysis and impact on the norms (Tappa 5). One set of controls (controls/controls.yaml),
   each mapped once on every norm (controls/norms.yaml). A control is never "implemented" for lack of evidence:
   implemented with evidence needs a positive proof read in the configuration; implemented by declaration needs an
   answer; findings on its rules are a deviation ("scostamento rilevato"), and a declaration contradicted by a
   finding is shown as such. A finding that does not count in the level (experimental rule, unknown component at its
   worst) is not a deviation: it is to be verified. Pure and deterministic. */
import type { Answers } from './answers.ts';
import type { Result } from './engine.ts';
import { networkRestricted } from './engine.ts';
import { L } from './lang.ts';
import type { RuleSet, Snapshot } from './types.ts';

export type Proof = 'approval-each-action' | 'network-restricted' | 'packages-pinned';
export interface NormRef { ref: string; title: string; title_en?: string; area?: string; scope?: 'organisation' | 'high-risk' }
/* check: automatic check of numbering and titles on public sources; it never replaces verified (on the text of the edition). */
export interface NormCheck { date: string; kind: 'official' | 'secondary' | 'none'; source: string; unchecked?: 'all' | 'clauses'; note?: string; en?: { source: string; note?: string } }
export interface Norm { id: string; name: string; kind: string; edition: string; en?: { kind: string; edition: string }; verified: string | null; check?: NormCheck; profile?: 'organisation'; refs: NormRef[] }
export interface CommonControl { id: string; area: string; title: string; rules: string[]; proof?: Proof; declared_from?: 'owners' | 'store-data'; question?: string;
  en?: { area: string; title: string; question?: string }; maps: { norm: string; ref: string; why: string; why_en?: string }[] }
export interface Review { norm: string; edition: string | null; reviewer: string | null; qualification: string | null; scheme: string | null; kind: 'auditor' | 'lawyer' | null;
  author_of_tool: boolean | null; date: string | null; outcome: 'approved' | 'approved-with-notes' | 'rejected' | null; notes: string | null;
  second?: { reviewer: string | null; qualification: string | null; kind: string | null; date: string | null; outcome: string | null };
  mappings?: { control: string; ref: string; outcome: string; note?: string }[] }
/* areas_en: English of the areas of the norms, by their Italian name. */
export interface ControlSet { version: string; norms: Norm[]; controls: CommonControl[]; reviews: Review[]; areas_en?: Record<string, string> }

/* The set with the words of the language of the report only. Its fingerprint is taken on the file, with both. */
const inLanguage = (set: ControlSet): ControlSet => ({ ...set,
  controls: set.controls.map(({ en, ...c }) => ({ ...c, ...L({}, en ?? {}), maps: c.maps.map(({ why_en, ...m }) => ({ ...m, why: L(m.why, why_en ?? m.why) })) })),
  norms: set.norms.map(({ en, check, ...n }) => ({ ...n, ...L({}, en ?? {}), ...(check ? { check: (({ en: e, ...k }) => ({ ...k, ...L({}, e ?? {}) }))(check) } : {}),
    refs: n.refs.map(({ title_en, ...r }) => ({ ...r, title: L(r.title, title_en ?? r.title), ...(r.area ? { area: L(r.area, set.areas_en?.[r.area] ?? r.area) } : {}) })) })) });

/* States of a control (5.2). */
export type CState = 'evidence' | 'declared' | 'partial' | 'absent' | 'not-applicable' | 'not-evaluated';
export interface ControlView {
  id: string; area: string; title: string; state: CState;
  /* A finding on one of its rules: "scostamento rilevato". */
  deviation: boolean; basis: 'configuration' | 'declaration' | 'none';
  causes: string[];
  /* Causes that do not count, as in the level: of experimental rules, or only from what an unknown component could do. */
  to_verify?: string[];
  subjects: { passed: number; failed: number; notEvaluated: number; notApplicable: number };
  proof?: Proof; proofHolds?: boolean; declared?: string;
  /* Declared implemented, but the scan shows a deviation (5.4). */
  contradiction: boolean;
  /* Evaluable only by declaration: the configuration cannot show it (5.3). */
  declarationOnly: boolean;
  refs: { norm: string; ref: string; why: string }[];
}
export type Applies = 'yes' | 'no' | 'limited' | 'voluntary' | 'unknown';
export interface NormView {
  id: string; name: string; kind: string; edition: string; verified: string | null; check?: NormCheck; applies: Applies; reason: string;
  refs: (NormRef & { controls: string[]; state: CState | 'uncovered'; deviation: boolean; inScope: boolean })[];
  counts: { controls: number; evaluated: number; deviations: number };
  review: { status: 'not-validated' | 'auditor' | 'lawyer'; reviewer?: string; qualification?: string; date?: string; authorOfTool?: boolean; second?: boolean; edition?: string };
  /* ISO/IEC 42001 only: "targeted" until the extended level is answered (5.4). */
  gap?: 'targeted' | 'full';
}
/* Context from the questionnaire, as the norms need it. */
export interface Context { use?: 'personal' | 'organisation'; personal_data?: boolean; card_data?: boolean; high_risk_area?: boolean; personal_stores?: string[];
  sector?: string; size?: string; ai_role?: 'deployer' | 'provider' | 'both' }

const ORDER: CState[] = ['absent', 'partial', 'not-evaluated', 'declared', 'evidence', 'not-applicable'];

export function assessControls(snap: Snapshot, res: Result, given: ControlSet, rules: RuleSet, answers: Answers | undefined, ctx: Context): { version: string; controls: ControlView[]; norms: NormView[] } {
  const set = inLanguage(given);
  const visible = res.agents.filter(a => !a.parent && a.items.some(i => i.entry !== 'declared'));
  const proofs: Record<Proof, () => boolean> = {
    'approval-each-action': () => visible.length > 0 && visible.every(a => a.approval.status === 'yes' && a.approval.evidence.length > 0),
    'network-restricted': () => {
      const out = visible.filter(a => a.caps.includes('E'));
      return out.length > 0 && out.every(a => networkRestricted(snap.host.os, snap.clients.find(x => x.id === a.client)));
    },
    'packages-pinned': () => { const ms = (snap.mcp_servers ?? []).filter(m => m.pinned !== undefined); return ms.length > 0 && ms.every(m => m.pinned) && !res.findings.some(f => f.rule === 'R16'); },
  };
  const declaredFrom = (k: CommonControl['declared_from']): CState | null => {
    if (k === 'owners') {
      const own = answers?.owners ?? {};
      const ids = [...snap.clients.map(c => c.id), ...(snap.agents ?? []).filter(a => a.confidence !== 'possible').map(a => a.id), ...(snap.stores ?? []).map(s => s.id)];
      const n = ids.filter(id => own[id]).length;
      return !n ? null : n === ids.length ? 'declared' : 'partial';
    }
    if (k === 'store-data') {
      const st = snap.stores ?? [], n = st.filter(s => (answers?.stores?.[s.location]?.data ?? []).some(d => d !== 'unknown')).length;
      return !st.length ? 'not-applicable' : !n ? null : n === st.length ? 'declared' : 'partial';
    }
    return null;
  };
  const experimental = new Set(rules.rules.filter(r => r.status === 'experimental').map(r => r.id));
  const controls: ControlView[] = set.controls.map(cc => {
    // A deviation is a finding that counts in the level too: the others are to be verified (0.8).
    const ctl = res.controls.filter(k => cc.rules.includes(k.rule) && !experimental.has(k.rule));
    const subjects = { passed: ctl.filter(k => k.outcome === 'passed').length, failed: ctl.filter(k => k.outcome === 'failed').length,
      notEvaluated: ctl.filter(k => k.outcome === 'not-evaluated').length, notApplicable: ctl.filter(k => k.outcome === 'not-applicable').length };
    const found = res.causes.filter(c => cc.rules.includes(c.rule)), causes = found.filter(c => !c.experimental && !c.worst_case).map(c => c.id), toVerify = found.map(c => c.id).filter(id => !causes.includes(id));
    const proofHolds = cc.proof ? proofs[cc.proof]() : undefined;
    const dec = answers?.declared_controls?.[cc.id];
    const fromAnswers = declaredFrom(cc.declared_from);
    const deviation = causes.length > 0;
    const declarationOnly = !cc.proof && !cc.declared_from && !cc.rules.length;
    let state: CState, basis: ControlView['basis'];
    if (deviation) { state = subjects.passed > 0 ? 'partial' : 'absent'; basis = 'configuration'; }
    else if (proofHolds) { state = 'evidence'; basis = 'configuration'; }
    else if (fromAnswers && fromAnswers !== 'not-applicable') { state = fromAnswers; basis = 'declaration'; }
    else if (dec === 'yes') { state = 'declared'; basis = 'declaration'; }
    else if (dec === 'partial') { state = 'partial'; basis = 'declaration'; }
    else if (dec === 'no') { state = 'absent'; basis = 'declaration'; }
    else if (!toVerify.length && (fromAnswers === 'not-applicable' || (cc.rules.length && ctl.length && ctl.every(k => k.outcome === 'not-applicable')))) { state = 'not-applicable'; basis = 'none'; }
    else { state = 'not-evaluated'; basis = 'none'; }
    return { id: cc.id, area: cc.area, title: cc.title, state, deviation, basis, causes, ...(toVerify.length ? { to_verify: toVerify } : {}), subjects, ...(cc.proof ? { proof: cc.proof, proofHolds } : {}),
      ...(dec ? { declared: dec } : {}), contradiction: deviation && (dec === 'yes' || fromAnswers === 'declared'), declarationOnly, refs: cc.maps };
  });

  // Applicability of each norm from the gates (5.6).
  const org = ctx.use === 'organisation', personal = ctx.use === 'personal';
  const label = (id: string) => res.graph.nodes.find(n => n.id === id)?.label ?? id;
  const role = ctx.ai_role === 'provider' || ctx.ai_role === 'both' ? L(' Hai indicato che l’organizzazione è anche fornitore: gli obblighi di chi sviluppa o mette sul mercato un sistema AI sono altri, e ASCESA non li guarda.', ' You said that the organisation is a provider too: who develops an AI system or puts it on the market has other duties, and ASCESA does not look at them.') : '';
  const applies = (n: Norm): [Applies, string] => {
    switch (n.id) {
      case 'gdpr':
        if (personal) return ['no', L('Dichiarato uso solo personale: esenzione domestica. Si applica appena gli agenti trattano dati di altre persone per lavoro.', 'Declared personal use only: household exemption. It applies as soon as the agents process data of other people for work.')];
        if (ctx.personal_stores?.length) return ['yes', L(`Dichiarato: dati personali di altre persone in ${ctx.personal_stores.map(label).join(', ')}.`, `Declared: personal data of other people in ${ctx.personal_stores.map(label).join(', ')}.`)];
        if (ctx.personal_data === true) return ['yes', L('Dichiarato: gli agenti trattano dati personali di altre persone.', 'Declared: the agents process personal data of other people.')];
        if (ctx.personal_data === false) return ['no', L('Dichiarato: gli agenti non trattano dati personali di altre persone.', 'Declared: the agents do not process personal data of other people.')];
        return ['unknown', L('Dipende da cosa trattano gli agenti: si applica se toccano dati di altre persone per lavoro.', 'It depends on what the agents process: it applies if they touch data of other people for work.')];
      case 'aiact':
        if (personal) return ['no', L('Dichiarato uso personale e non professionale: gli obblighi dell’utilizzatore non si applicano.', 'Declared personal, non-professional use: the duties of the deployer do not apply.')];
        // The role adds what ASCESA does not look at: the references mapped are the ones of who uses a system.
        if (org && ctx.high_risk_area === true) return ['yes', L('Dichiarato: uso in un’area ad alto rischio. Valgono anche gli obblighi dell’utilizzatore di un sistema ad alto rischio.', 'Declared: use in a high-risk area. The duties of the deployer of a high-risk system apply too.') + role];
        if (org) return ['limited', L('Uso professionale fuori dalle aree ad alto rischio: valgono alfabetizzazione e trasparenza, non gli obblighi dell’articolo 26.', 'Professional use outside the high-risk areas: AI literacy and transparency apply, not the duties of Article 26.') + role];
        return ['unknown', L('Dipende dall’uso: personale, professionale, o in un’area ad alto rischio.', 'It depends on the use: personal, professional, or in a high-risk area.')];
      case 'dora':
        if (org && ctx.sector === 'finance') return ['yes', L('Dichiarato: organizzazione del settore finanziario.', 'Declared: organisation of the financial sector.')];
        if (personal || (org && ctx.sector && ctx.sector !== 'unknown')) return ['no', L('Riguarda solo le entità finanziarie.', 'It is only about financial entities.')];
        return ['unknown', L('Si applica alle entità del settore finanziario.', 'It applies to the entities of the financial sector.')];
      case 'nis2': {
        const big = ctx.size === 'medium' || ctx.size === 'large', inSector = ctx.sector === 'essential' || ctx.sector === 'important';
        if (org && inSector && big) return ['yes', L('Dichiarato: settore e dimensione rientrano nel perimetro.', 'Declared: sector and size are in scope.')];
        if (personal || (org && ((ctx.sector && ctx.sector !== 'unknown' && !inSector) || ctx.size === 'micro' || ctx.size === 'small'))) return ['no', L('Settore o dimensione fuori dal perimetro.', 'Sector or size out of scope.')];
        return ['unknown', L('Dipende da settore e dimensione dell’organizzazione.', 'It depends on the sector and size of the organisation.')];
      }
      case 'pci':
        if (ctx.card_data === true) return ['yes', L('Dichiarato: dati di carte di pagamento raggiungibili dagli agenti.', 'Declared: the agents can reach payment card data.')];
        if (ctx.card_data === false) return ['no', L('Dichiarato: nessun dato di carte di pagamento raggiungibile.', 'Declared: no payment card data within reach.')];
        return ['unknown', L('Si applica se gli agenti raggiungono dati di carte di pagamento.', 'It applies if the agents can reach payment card data.')];
      case 'iso42001':
        return ['voluntary', L('Norma di riferimento di ASCESA per la gestione dell’AI. Volontaria: vincolante solo se sei certificato o vuoi certificarti.', 'The standard ASCESA takes as a reference for the management of AI. Voluntary: binding only if you are certified or want to be.')];
      default:
        if (n.profile === 'organisation' && personal) return ['no', L('Norma per organizzazioni: fuori dal profilo personale.', 'A standard for organisations: outside the personal profile.')];
        return ['voluntary', L('Norma volontaria: vincolante solo se sei certificato o vuoi certificarti.', 'Voluntary standard: binding only if you are certified or want to be.')];
    }
  };
  const full = answers?.meta?.level === 'extended' && controls.some(c => c.declarationOnly && c.declared);
  const norms: NormView[] = set.norms.map(n => {
    const [ap, reason] = applies(n);
    const refs = n.refs.map(r => {
      const cs = controls.filter(c => c.refs.some(m => m.norm === n.id && m.ref === r.ref));
      const inScope = ap !== 'no' && (r.scope !== 'high-risk' || ap === 'yes');
      const states: CState[] = cs.map(c => c.state).filter(s => s !== 'not-applicable');
      const state: CState | 'uncovered' = !cs.length ? 'uncovered' : !states.length ? 'not-applicable' : ORDER.find(o => states.includes(o))!;
      return { ...r, controls: cs.map(c => c.id), state, deviation: cs.some(c => c.deviation), inScope };
    });
    const mine = controls.filter(c => c.refs.some(m => m.norm === n.id && refs.find(r => r.ref === m.ref)?.inScope));
    const rv = set.reviews.find(x => x.norm === n.id);
    const ok = rv?.outcome === 'approved' || rv?.outcome === 'approved-with-notes';
    return { id: n.id, name: n.name, kind: n.kind, edition: n.edition, verified: n.verified, ...(n.check ? { check: n.check } : {}), applies: ap, reason, refs,
      counts: { controls: mine.length, evaluated: mine.filter(c => (['evidence', 'declared', 'partial', 'absent'] as CState[]).includes(c.state)).length, deviations: mine.filter(c => c.deviation).length },
      review: ok ? { status: rv!.kind === 'lawyer' ? 'lawyer' : 'auditor', ...(rv!.reviewer ? { reviewer: rv!.reviewer } : {}), ...(rv!.qualification ? { qualification: rv!.qualification } : {}),
        ...(rv!.date ? { date: rv!.date } : {}), authorOfTool: !!rv!.author_of_tool, second: !!rv!.second?.outcome, ...(rv!.edition ? { edition: rv!.edition } : {}) } : { status: 'not-validated' },
      // ISO/IEC 42001 and 27001 are used in full: every clause and every control of Annex A, with a gap analysis.
      ...(n.id === 'iso42001' || n.id === 'iso27001' ? { gap: full ? 'full' as const : 'targeted' as const } : {}) };
  });
  // ISO/IEC 42001 first: the norm of reference for the management of AI.
  norms.sort((a, b) => Number(b.id === 'iso42001') - Number(a.id === 'iso42001'));
  return { version: set.version, controls, norms };
}

/* Questions of the extended level for the controls that rest on a declaration (5.3): only for norms not switched off,
   and only in the organisation profile. */
/* Declaration-only controls, asked in the extended level. In every profile: ISO/IEC 42001 is the reference for the
   management of AI also for one person; the gates have already switched off the laws that do not apply. */
export function controlQuestions(set: ControlSet, off: string[], _profile: string) {
  return inLanguage(set).controls.filter(c => c.question && c.maps.some(m => !off.includes(m.norm)))
    .map(c => ({ id: c.id, area: c.area, text: c.question!, title: c.title, norms: [...new Set(c.maps.map(m => m.norm))] }));
}
