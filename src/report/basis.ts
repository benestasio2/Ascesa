/* What a cause rests on, in four kinds: evidence (read in the configuration), inference (deduced from the catalog or seen
   only as a trace), declared (questionnaire answers, not verified) and not available (what cannot be seen from the computer).
   One function for the report and the document for an AI assistant. Pure and deterministic. */
import type { Finding, Result } from '../engine/engine.ts';

export interface Basis { evidence: string[]; inference: string[]; declared: string[]; unavailable: string[] }

const INF: Record<string, string> = { catalog: 'dedotte dal catalogo, perché la configurazione non elenca gli strumenti integrati', trace: 'visti solo come traccia' };
const uniq = (a: string[]) => [...new Set(a)];

export function basisOf(res: Result, fs: Finding[], nameOf: (id: string) => string): Basis {
  const agents = new Map(res.agents.map(a => [a.id, a]));
  const items = new Map(res.agents.flatMap(a => a.items.map(it => [it.id, it] as const)));
  const nodes = new Set(res.graph.nodes.map(n => n.id));
  const unc = fs.flatMap(f => f.uncertain);
  const ids = uniq(fs.flatMap(f => [...f.path, ...f.evidence])).filter(id => id && id !== 'internet' && !agents.has(id));
  const evidence = uniq(ids.flatMap(id => { const it = items.get(id); return it ? (it.source === 'config' ? [it.name] : []) : nodes.has(id) ? [nameOf(id)] : []; }));
  const inference = Object.entries(INF).flatMap(([s, l]) => { const xs = uniq(unc.filter(u => u.source === s).map(u => u.item)); return xs.length ? [`${xs.join(', ')} (${l})`] : []; });
  const declared = uniq(unc.filter(u => u.source === 'declared').map(u => u.item));
  // Components whose tools cannot be seen from the computer, and folders shared through a cloud service.
  const involved = uniq(fs.flatMap(f => [...(f.agent ? [f.agent] : []), ...f.path, ...f.evidence]).filter(id => agents.has(id)));
  const unavailable = [
    ...involved.filter(id => !agents.get(id)!.items.some(it => it.source !== 'declared')).map(id => `gli strumenti di ${nameOf(id)}, non visibili dal computer`),
    ...(fs.some(f => f.rule === 'R9') ? ['le richieste che arrivano a sessioni remote e routine, che dal computer non si vedono'] : []),
    ...(fs.some(f => f.assumptions.some(a => a.includes('sincronizzata con un servizio cloud'))) ? ['con chi è condivisa la cartella sincronizzata'] : [])];
  // A cause on a component alone (approval, sandbox, owner) rests on its settings.
  if (!evidence.length && !inference.length && !declared.length) evidence.push(...involved.map(id => `impostazioni di ${nameOf(id)}`), ...(involved.length ? [] : ids.map(nameOf)));
  return { evidence, inference, declared, unavailable };
}

/* What to check to confirm a cause that rests on uncertain elements: one action per inferred, declared or unseen
   element. An inference is never shown as a demonstrated vulnerability; the severity stays, the wording says "if". */
export const NOT_PROVEN = 'Non è una vulnerabilità dimostrata: è ciò che la configurazione consentirebbe se gli elementi incerti fossero veri. La gravità resta quella che avrebbe se lo fossero.';

export function toConfirm(res: Result, fs: Finding[], nameOf: (id: string) => string): string[] {
  const unc = fs.flatMap(f => f.uncertain);
  const byAgent = (s: string) => uniq(unc.filter(u => u.source === s).map(u => u.agent)).map(a => [a, uniq(unc.filter(u => u.source === s && u.agent === a).map(u => u.item)).join(', ')] as const);
  const out = [
    ...byAgent('catalog').map(([a, xs]) => `nelle impostazioni di ${nameOf(a)}, che ${xs} siano davvero attivi (lo dice il catalogo, la configurazione non li elenca)`),
    ...byAgent('trace').map(([a, xs]) => `che ${xs} sia ancora installato o in uso in ${nameOf(a)} (visto solo come traccia)`),
    ...byAgent('declared').map(([, xs]) => `le risposte al questionario su ${xs}`),
    ...basisOf(res, fs, nameOf).unavailable.map(u => `${u} (dal servizio o dall’account)`)];
  return uniq(out);
}

/** The four kinds as labelled parts; empty kinds are left out. */
export const basisParts = (b: Basis, max = 6) => [
  ['Evidenza', b.evidence.length > max ? `${b.evidence.slice(0, max).join(', ')} e altri ${b.evidence.length - max}` : b.evidence.join(', ')],
  ['Inferenza', b.inference.join('; ')], ['Dichiarato', b.declared.join(', ')], ['Non disponibile', b.unavailable.join('; ')],
].filter(([, v]) => v) as [string, string][];
