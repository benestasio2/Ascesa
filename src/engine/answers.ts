/* Questionnaire answers (optional). They are applied to a copy of the snapshot as declared facts, never mixed
   with what was found: declared writers become grantees of kind "other", declared capabilities of cloud agents
   become a "declared" item. Keys are paths and agent names, which stay the same between scans. Pure. */
import type { Context } from './controls.ts';
import type { Snapshot } from './types.ts';

export type Tri = 'yes' | 'no' | 'unknown';
export type Source = 'web' | 'email' | 'files' | 'other' | 'none' | 'unknown';
export type DataKind = 'personal' | 'third' | 'economic' | 'credentials' | 'none' | 'unknown';
const KNOWN: Source[] = ['web', 'email', 'files', 'other'];
// Same key as the engine's connectorKey (kept here so that answers do not import the engine).
const connectorKey = (s: string) => s.toLowerCase().replace(/^claude\.ai\s+/, '').replace(/[\s_-]+/g, ' ').trim();
/* Version 2 (Tappa 3): an explicit answer for every item of the knowledge block, owners, needs, date and responder.
   Version 1 files are still read (lists in calibration: listed = yes, others = no). */
export interface Answers {
  $schema?: string;
  version: 1 | 2;
  /* Who answered and when (3.6, 3.8); level chosen; locked: the knowledge block was closed before the targeted questions. */
  meta?: { date?: string; responder?: string; level?: 'base' | 'targeted' | 'extended'; locked?: boolean; env?: string };
  context?: { use?: 'personal' | 'organisation'; personal_data?: Tri; card_data?: Tri; high_risk_area?: Tri;
    sector?: 'finance' | 'essential' | 'important' | 'other' | 'unknown'; size?: 'micro' | 'small' | 'medium' | 'large' | 'unknown'; ai_role?: 'deployer' | 'provider' | 'both' | 'unknown' };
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
  calibration?: Record<string, string[] | Record<string, Tri>>;
  /* Capabilities a platform really needs (R4): by platform id, then catalog entry. */
  needs?: Record<string, Record<string, Tri>>;
  /* Owner of each platform, agent or space, by id (3.6). */
  owners?: Record<string, string>;
  /* Cloud access on a folder still needed, by "client|folder". */
  grants_needed?: Record<string, Tri>;
  /* Controls the configuration cannot show, answered by declaration (extended level). */
  declared_controls?: Record<string, 'yes' | 'partial' | 'no' | 'unknown'>;
  /* Acceptance threshold of risks (4.5): risks above it need treatment. Default: medium. */
  risk_threshold?: 'low' | 'medium' | 'high';
  /* Remediation plan: the decision on each action, by step key (the ids of its changes joined by "+"). */
  treatment?: Record<string, 'remediated' | 'accepted' | 'not-applicable'>;
}

/* The answer the user gave about one item of a knowledge question: yes, no, unknown, or undefined when not answered.
   Version 1 lists: an answered list makes every item yes or no; ["unknown"] makes every item unknown. */
export function beliefOf(a: Answers | undefined, q: string, item: string): Tri | undefined {
  const v = a?.calibration?.[q];
  if (!v) return undefined;
  if (Array.isArray(v)) return v.includes('unknown') ? 'unknown' : v.includes(item) ? 'yes' : 'no';
  return v[item];
}

const tri = (v?: Tri) => (v === 'yes' ? true : v === 'no' ? false : undefined);

/* With the snapshot, the spaces declared to hold personal data of other people (M6): the GDPR is then judged on them. */
export function contextOf(a?: Answers, snap?: Snapshot): Context {
  const c = a?.context ?? {};
  const third = (snap?.stores ?? []).filter(s => a?.stores?.[s.location]?.data?.includes('third')).map(s => s.id);
  return { ...(c.use ? { use: c.use } : {}), ...(third.length ? { personal_stores: third } : {}), ...(c.sector ? { sector: c.sector } : {}), ...(c.size ? { size: c.size } : {}), ...(tri(c.personal_data) !== undefined ? { personal_data: tri(c.personal_data) } : {}),
    ...(c.ai_role && c.ai_role !== 'unknown' ? { ai_role: c.ai_role } : {}), ...(tri(c.card_data) !== undefined ? { card_data: tri(c.card_data) } : {}), ...(tri(c.high_risk_area) !== undefined ? { high_risk_area: tri(c.high_risk_area) } : {}) };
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
    const seen = ans?.visibility === 'public' || ans?.visibility === 'private' ? ans.visibility : undefined;
    if (onlyMe || data.length || seen) st.declared = { ...(onlyMe ? { only_me: true } : {}), ...(data.length ? { data } : {}), ...(seen ? { visibility: seen } : {}) };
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
  // Owners and needs: declared facts on the elements, kept apart from what was read (3.6, R4).
  const own = a.owners ?? {};
  for (const c of s.clients) {
    if (own[c.id]) c.owner = own[c.id];
    const nd = a.needs?.[c.id];
    if (nd) c.declared_needs = Object.fromEntries(Object.entries(nd).filter(([, v]) => v === 'yes' || v === 'no')) as Record<string, 'yes' | 'no'>;
    // Cloud access to a folder still needed or not, by folder.
    const gn = Object.entries(a.grants_needed ?? {}).filter(([k, v]) => k.startsWith(`${c.id}|`) && (v === 'yes' || v === 'no')).map(([k, v]) => [k.slice(c.id.length + 1), v]);
    if (gn.length) c.declared_grants = Object.fromEntries(gn) as Record<string, 'yes' | 'no'>;
  }
  for (const ag of s.agents ?? []) if (own[ag.id]) ag.owner = own[ag.id];
  for (const st of s.stores ?? []) if (own[st.id]) st.declared = { ...(st.declared ?? {}), owner: own[st.id] };
  // Connectors: the answer is matched whatever the spelling (google-drive, Google Drive). A "yes" makes a trace a
  // declared connector; a "no" does not remove it: a trace on the machine is not disproved by a declaration, it stays
  // as an uncertain element and the plan asks to check the web account. What the account itself says needs no answer.
  const said = (n: string) => Object.entries(a.connectors ?? {}).find(([k]) => connectorKey(k) === connectorKey(n))?.[1];
  for (const c of s.clients) {
    if (!c.account_connectors) continue;
    c.account_connectors = c.account_connectors.map(k => (k.evidence !== 'trace' ? k : said(k.name) === 'yes' ? { ...k, evidence: 'declared' } : said(k.name) === 'no' ? { ...k, said_unlinked: true } : k));
  }
  return s;
}
