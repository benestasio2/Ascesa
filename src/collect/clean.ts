/* A snapshot written by an earlier version, in the form this one writes. Until 0.6.0 permission rules, package names,
   hook patterns and allowed domains were kept as they were in the files, credentials included: a report built today from
   a saved snapshot must hold no more than a new scan would. Applied to a recent snapshot it changes nothing. */
import { shortName } from '../engine/engine.ts';
import type { Snapshot } from '../engine/types.ts';
import { safePackage } from './launcher.ts';
import { NOT_RECORDED, isName, readable, safeHost, safeMatcher, safeProgram, safeRule, safeValue, sweeper } from './safe.ts';

type Rec = Record<string, any>;
const uniq = (xs: string[]) => [...new Set(xs)].sort();

export function cleanSnapshot(snap: Snapshot): Snapshot {
  const s = structuredClone(snap) as unknown as Rec;
  const server = (m: Rec) => {
    if (typeof m.package === 'string') { const p = safePackage(m.package); if (p) m.package = p; else { delete m.package; delete m.version; delete m.pinned; } }
    if (typeof m.command === 'string') m.command = safeProgram(m.command);
    if (typeof m.url_host === 'string') m.url_host = safeHost(m.url_host);
  };
  for (const c of (s.clients ?? []) as Rec[]) {
    const p = c.permissions as Rec | undefined;
    for (const k of ['allow', 'deny', 'ask']) if (p?.[k]) p[k] = uniq((p[k] as string[]).map(safeRule));
    for (const e of [...(p?.evidence ?? []), ...(c.auto_approved_mcp ?? [])] as Rec[]) if (e.key === 'permissions.allow') e.value = safeRule(e.value);
    for (const h of (c.hooks ?? []) as Rec[]) { if (h.matcher) h.matcher = safeMatcher(h.matcher); h.command = safeProgram(h.command); }
    if (c.sandbox?.network?.allowed_domains) c.sandbox.network.allowed_domains = (c.sandbox.network.allowed_domains as string[]).map(safeHost);
    ((c.pending_mcp ?? []) as Rec[]).forEach(server);
  }
  ((s.mcp_servers ?? []) as Rec[]).forEach(server);
  for (const a of (s.agents ?? []) as Rec[]) for (const k of ['tools', 'allowed_tools']) if (a[k]) a[k] = (a[k] as string[]).map(safeRule);
  for (const k of (s.skills ?? []) as Rec[]) if (k.allowed_tools) k.allowed_tools = uniq((k.allowed_tools as string[]).map(safeRule));
  // Values of the keys read: a list is written as JSON, cut when long; a cut one cannot be checked and is dropped.
  for (const f of (s.coverage?.searched ?? []) as Rec[]) for (const k of (f.keys ?? []) as Rec[]) {
    if (k.value === NOT_RECORDED || k.value === '(non registrato)') { k.value = NOT_RECORDED; continue; }
    let v: unknown = k.value;
    if (String(k.value).startsWith('[')) try { v = JSON.parse(k.value); } catch { v = undefined; }
    k.value = v === undefined ? NOT_RECORDED : safeValue(k.key, v);
  }
  const sweep = sweeper([]);
  const walk = (v: unknown, key = ''): unknown => typeof v === 'string' ? (/(?:^|\.)(?:id|client|store|identity|mcp_server)$/.test(key) ? v : isName(key) ? shortName(readable(v, sweep)) : readable(v, sweep))
    : Array.isArray(v) ? v.map(x => walk(x, key)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, `${key}.${k}`)])) : v;
  return walk(s) as Snapshot;
}
