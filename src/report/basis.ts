/* What a cause rests on, in four kinds: evidence (read in the configuration), inference (deduced from the catalog or seen
   only as a trace), declared (questionnaire answers, not verified) and not available (what cannot be seen from the computer).
   One function for the report and the document for an AI assistant. Pure and deterministic. */
import type { Finding, Result } from '../engine/engine.ts';
import { L, list, words } from '../engine/lang.ts';

export interface Basis { evidence: string[]; inference: string[]; declared: string[]; unavailable: string[] }

const INF = words<Record<string, string>>({ catalog: 'dedotte dal catalogo, perché la configurazione non elenca gli strumenti integrati', trace: 'visti solo come traccia', network: 'secondo la rete dell’ambiente cloud, che da qui non si vede' }, { catalog: 'inferred from the catalog, because the configuration does not list the built-in tools', trace: 'seen only as a trace', network: 'depending on the network of the cloud environment, which cannot be seen from here' });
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
    ...involved.filter(id => !agents.get(id)!.items.some(it => it.source !== 'declared')).map(id => L(`gli strumenti di ${nameOf(id)}, non visibili dal computer`, `the tools of ${nameOf(id)}, which cannot be seen from the computer`)),
    ...(fs.some(f => f.rule === 'R9') ? [L('le richieste che arrivano a sessioni remote e routine, che dal computer non si vedono', 'the requests that reach remote sessions and routines, which cannot be seen from the computer')] : []),
    ...(fs.some(f => f.assumptions.some(a => /sincronizzata con un servizio cloud|synced with a cloud service/.test(a))) ? [L('con chi è condivisa la cartella sincronizzata', 'who the synced folder is shared with')] : [])];
  // A cause on a component alone (approval, sandbox, owner) rests on its settings.
  if (!evidence.length && !inference.length && !declared.length) evidence.push(...involved.map(id => L(`impostazioni di ${nameOf(id)}`, `settings of ${nameOf(id)}`)), ...(involved.length ? [] : ids.map(nameOf)));
  return { evidence, inference, declared, unavailable };
}

/* What to check to confirm a cause that rests on uncertain elements: one action per inferred, declared or unseen
   element. An inference is never shown as a demonstrated vulnerability; the severity stays, the wording says "if". */
export const notProven = () => L('Non è una vulnerabilità dimostrata: è ciò che la configurazione consentirebbe se gli elementi incerti fossero veri. La gravità resta quella che avrebbe se lo fossero.', 'It is not a proven vulnerability: it is what the configuration would allow if the uncertain elements were true. The severity stays the one it would have if they were.');

export function toConfirm(res: Result, fs: Finding[], nameOf: (id: string) => string): string[] {
  const unc = fs.flatMap(f => f.uncertain), linked = (u: { item: string; agent: string }) => !!res.agents.find(a => a.id === u.agent)?.items.some(it => it.name === u.item && it.source === 'trace');
  const byAgent = (s: string) => uniq(unc.filter(u => u.source === s).map(u => u.agent)).map(a => [a, uniq(unc.filter(u => u.source === s && u.agent === a).map(u => u.item)).join(', ')] as const);
  const out = [
    ...byAgent('catalog').map(([a, xs]) => L(`nelle impostazioni di ${nameOf(a)}, che ${xs} siano davvero attivi (lo dice il catalogo, la configurazione non li elenca)`, `in the settings of ${nameOf(a)}, that ${xs} are really active (the catalog says so, the configuration does not list them)`)),
    // A trace is a connector of the platform, among its tools, or an access given to someone in the cloud.
    ...uniq(unc.filter(u => u.source === 'trace').map(u => `${linked(u) ? 'k' : 'g'}|${linked(u) ? u.agent : ''}`)).map(k => { const its = uniq(unc.filter(u => u.source === 'trace' && `${linked(u) ? 'k' : 'g'}|${linked(u) ? u.agent : ''}` === k).map(u => u.item)), a = k.slice(2), n = its.length === 1;
      return k[0] === 'k' ? L(`che ${list(its)} ${n ? 'sia ancora collegato' : 'siano ancora collegati'} all’account che usi in ${nameOf(a)} (visto solo come traccia)`, `that ${list(its)} ${n ? 'is' : 'are'} still linked to the account you use in ${nameOf(a)} (seen only as a trace)`)
        : L(`che chi ha ricevuto l’${list(its)} esista ancora (visto solo come traccia)`, `that whoever was given ${list(its)} still exists (seen only as a trace)`); }),
    ...byAgent('network').map(([a]) => L(`quali siti raggiunge la rete dell’ambiente cloud di ${nameOf(a)}`, `which sites the network of the cloud environment of ${nameOf(a)} reaches`)),
    ...byAgent('declared').map(([, xs]) => L(`le risposte al questionario su ${xs}`, `the answers to the questionnaire on ${xs}`)),
    ...basisOf(res, fs, nameOf).unavailable.map(u => L(`${u} (dal servizio o dall’account)`, `${u} (from the service or the account)`))];
  return uniq(out);
}

/** The four kinds as labelled parts; empty kinds are left out. */
export const basisParts = (b: Basis, max = 6) => [
  [L('Evidenza', 'Evidence'), b.evidence.length > max ? L(`${b.evidence.slice(0, max).join(', ')} e altri ${b.evidence.length - max}`, `${b.evidence.slice(0, max).join(', ')} and ${b.evidence.length - max} more`) : b.evidence.join(', ')],
  [L('Inferenza', 'Inference'), b.inference.join('; ')], [L('Dichiarato', 'Declared'), b.declared.join(', ')], [L('Non disponibile', 'Not available'), b.unavailable.join('; ')],
].filter(([, v]) => v) as [string, string][];
