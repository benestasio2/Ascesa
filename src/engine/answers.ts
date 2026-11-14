/* Questionnaire answers (optional). They are applied to a copy of the snapshot as declared facts, never mixed
   with what was found: declared writers become grantees of kind "other", declared capabilities of cloud agents
   become a "declared" item. Keys are paths and agent names, which stay the same between scans. Pure. */
import type { Context } from './compliance.ts';
import type { Snapshot } from './types.ts';

export type Tri = 'yes' | 'no' | 'unknown';
export type Source = 'web' | 'email' | 'files' | 'other' | 'none' | 'unknown';
export type DataKind = 'personal' | 'third' | 'economic' | 'credentials' | 'none' | 'unknown';
const KNOWN: Source[] = ['web', 'email', 'files', 'other'];
export interface Answers {
  version: 1;
  context?: { use?: 'personal' | 'organisation'; personal_data?: Tri; card_data?: Tri; high_risk_area?: Tri };
  /* By store location. */
  stores?: Record<string, { visibility?: 'public' | 'private' | 'unknown'; other_writers?: ('none' | 'people' | 'cloud' | 'unknown')[];
    /* Kinds of data in the space (M6). */
    data?: DataKind[] }>;
  /* By agent name. */
  /* sources: where the agent reads content written by others, as far as the user knows; 'unknown' = there may be others. */
  agents?: Record<string, { sources?: Source[]; untrusted_input?: Tri; writes?: string[] /* store locations */; is_agent?: Tri }>;
  /* By connector name. */
  connectors?: Record<string, Tri>;
  /* Calibration (M1): questions the scan knows the answer to, answered before seeing the results. Each list holds the
     ids the user believes true; ['unknown'] means "I do not know"; a missing list means not answered. */
  calibration?: Record<string, string[]>;
}

const tri = (v?: Tri) => (v === 'yes' ? true : v === 'no' ? false : undefined);

/* With the snapshot, the spaces declared to hold personal data of other people (M6): the GDPR is then judged on them. */
export function contextOf(a?: Answers, snap?: Snapshot): Context {
  const c = a?.context ?? {};
  const third = (snap?.stores ?? []).filter(s => a?.stores?.[s.location]?.data?.includes('third')).map(s => s.id);
  return { ...(c.use ? { use: c.use } : {}), ...(third.length ? { personal_stores: third } : {}), ...(tri(c.personal_data) !== undefined ? { personal_data: tri(c.personal_data) } : {}),
    ...(tri(c.card_data) !== undefined ? { card_data: tri(c.card_data) } : {}), ...(tri(c.high_risk_area) !== undefined ? { high_risk_area: tri(c.high_risk_area) } : {}) };
}

export function applyAnswers(snap: Snapshot, a?: Answers): Snapshot {
  if (!a) return snap;
  const s: Snapshot = JSON.parse(JSON.stringify(snap));
  const owner = s.clients[0]?.id;
  // Other writers of a store are sources of content the agents did not write: declared, kind "other".
  for (const st of s.stores ?? []) {
    const ans = a.stores?.[st.location];
    const who = (ans?.other_writers ?? []).filter(w => w === 'people' || w === 'cloud');
    if (who.length && owner) (s.grants ??= []).push({ id: `declared-${st.id}`, client: owner, grantee: { kind: 'other', ref: `declared: ${who.join(', ')}` }, folders: [st.location] });
    const onlyMe = !!ans?.other_writers?.length && ans.other_writers.every(w => w === 'none');
    const data = (ans?.data ?? []).filter(d => d !== 'unknown');
    if (onlyMe || data.length) st.declared = { ...(onlyMe ? { only_me: true } : {}), ...(data.length ? { data } : {}) };
  }
  for (const ag of s.agents ?? []) {
    const ans = a.agents?.[ag.name];
    if (!ans) continue;
    if (ag.confidence === 'possible' && ans.is_agent === 'yes') ag.confidence = 'recognised';
    const writes = (ans.writes ?? []).map(loc => s.stores?.find(x => x.location === loc)?.id).filter((x): x is string => !!x);
    const sources = (ans.sources ?? []).filter(x => KNOWN.includes(x));
    const untrusted = sources.length > 0 || ans.untrusted_input === 'yes';
    if (untrusted || writes.length || ans.sources?.includes('unknown')) ag.declared = { ...(untrusted ? { untrusted_input: true } : {}), ...(sources.length ? { sources } : {}),
      ...(ans.sources?.includes('unknown') ? { partial: true } : {}), ...(writes.length ? { writes } : {}) };
  }
  for (const c of s.clients) {
    if (!c.account_connectors) continue;
    c.account_connectors = c.account_connectors.filter(k => a.connectors?.[k.name] !== 'no')
      .map(k => (a.connectors?.[k.name] === 'yes' ? { ...k, evidence: 'declared' } : k));
  }
  return s;
}
