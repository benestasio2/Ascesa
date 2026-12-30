/* The state of the Claude account (cloud.json), when the person had it collected with the ascesa-cloud skill (decided
   2026-12-14). The skill copies what the official tools of Claude Code answer, without judging it; here the file is
   checked against its schema, read offline and joined to what the local files show. What it confirms is certain, with its
   date; what only a local file shows stays a trace; what it no longer lists is gone. */
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { cleanRemote } from './builder.ts';
import type { Builder } from './builder.ts';
import { read } from './util.ts';
import { safeRule } from './safe.ts';
import { ruleKey } from '../engine/engine.ts';
import { ACCOUNT_NAME } from '../engine/lang.ts';
import { root } from '../engine/load.ts';

interface Routine { id: string; name: string; enabled: boolean; allowed_tools: string[]; connectors: string[]; repositories: string[] }
export interface CloudState { collected_at: string; routines?: { complete: boolean; items: Routine[] }; connectors?: { complete: boolean; items: { name: string; state: 'connected' | 'needs-sign-in' }[] } }
/* What the scan was given: the file, with its state or the reason it is not used. */
export interface CloudFile { file: string; state?: CloudState; problem?: string }

/* Connectors and routines change often: after this many days the file no longer says how things are. */
export const CLOUD_DAYS = 30;
const DAY = 86_400_000;

export function readCloud(file: string, now: Date): CloudFile {
  let x: CloudState & { schema_version?: string };
  try {
    const text = read(file);
    if (text.length > 2e6) return { file, problem: 'too large' };
    x = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch { return { file, problem: 'cannot be read as JSON' }; }
  const ajv = new Ajv2020({ strict: true });
  ajv.addFormat('date-time', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/);
  const ok = ajv.compile(JSON.parse(read(join(root, 'schemas', 'cloud.schema.json'))));
  // The name of a field that should not be there says what the file holds too much of; its value is never repeated.
  if (!ok(x)) { const e = ok.errors![0], extra = (e.params as { additionalProperty?: string }).additionalProperty; return { file, problem: `not in the format of the skill: ${e.instancePath || '/'} ${extra ? `has a field that is not accepted, ${JSON.stringify(extra.slice(0, 40))}` : e.message}` }; }
  const age = (now.getTime() - Date.parse(x.collected_at)) / DAY;
  if (!(age > -1)) return { file, problem: 'its date is in the future' };
  if (age > CLOUD_DAYS) return { file, problem: `collected ${Math.floor(age)} days ago, more than ${CLOUD_DAYS}: collect it again` };
  return { file, state: { ...x, collected_at: new Date(x.collected_at).toISOString().replace(/\.\d{3}Z$/, 'Z') } };
}

type Rec = Record<string, unknown>;
const lc = (s: string) => s.toLowerCase();
const uniq = (xs: string[]) => [...new Set(xs)].sort();
/* A connector as Claude Code names it, also when the file has the prefix of its tools: mcp__claude_ai_Google_Drive__search. */
const named = (n: string) => `claude.ai ${n.replace(/^mcp__/, '').replace(/^claude[._ ]ai[._ ]+/i, '').replace(/__[a-z0-9_]*$/, '').replace(/_/g, ' ').trim()}`;
const same = (a: string, b: string) => ruleKey(a) === ruleKey(b);

export function cloudState(b: Builder, given: CloudFile | undefined): Rec | undefined {
  const s = given?.state;
  if (!given) return undefined;
  if (!s) { b.cov.log('claude-account', given.file, 'skipped', `state of the account not used: ${given.problem}`); return undefined; }
  const note = (text: string) => b.cov.log('claude-account', given.file, 'found', text), day = s.collected_at.slice(0, 10);
  const out: Rec = { collected_at: s.collected_at };

  // Connectors: the platform is Claude Code, whose session the skill saw. One turned off in the settings stays off.
  const cc = b.clients.find(c => c.kind === 'claude-code');
  if (s.connectors && cc) {
    const traces = (cc.account_connectors ?? []) as { name: string; evidence: string }[], items = s.connectors.items.map(k => ({ ...k, name: traces.find(t => same(t.name, k.name))?.name ?? named(k.name) }));
    const on = uniq(items.filter(k => k.state === 'connected' && !b.connectorOff(k.name)).map(k => k.name)), signIn = items.filter(k => k.state === 'needs-sign-in').length;
    const others = traces.filter(t => !on.some(n => same(n, t.name))), gone = s.connectors.complete ? others.filter(t => !items.some(k => same(k.name, t.name))).length : 0;
    const all = [...on.map(name => ({ name, evidence: 'observed' })), ...(s.connectors.complete ? [] : others.filter(t => !items.some(k => same(k.name, t.name))))].sort((x, y) => (x.name < y.name ? -1 : 1));
    if (all.length) cc.account_connectors = all; else delete cc.account_connectors;
    out.connectors = { complete: s.connectors.complete, connected: on.length };
    note(`state of the account on ${day}: ${on.length} connectors linked${s.connectors.complete ? '' : ' (the list may be cut)'}`);
    if (signIn) note(`${signIn} connectors have to sign in again: not usable until then, not counted`);
    if (gone) note(`${gone} connectors seen before are no longer linked: not counted`);
  }

  if (s.routines) {
    const { items, complete } = s.routines, on = items.filter(r => r.enabled).sort((x, y) => (`${x.name}|${x.id}` < `${y.name}|${y.id}` ? -1 : 1)), ids = new Map<string, string>();
    if (on.length && !b.clients.some(c => c.id === 'claude-account')) b.clients.push({ id: 'claude-account', kind: 'claude-account', label: ACCOUNT_NAME, config_files: [] });
    for (const r of on) {
      // A repository with a copy on this computer is that space; otherwise it is a space of its own, which other routines may share.
      const remotes = uniq(r.repositories.map(cleanRemote).filter(Boolean).map(u => (/^[^./]+\/[^/]+$/.test(u) ? `github.com/${u}` : u)));
      const spaces = uniq(remotes.flatMap(u => {
        const copies = b.stores.filter(x => ((x.remotes ?? []) as string[]).some(y => lc(y) === lc(u))).map(x => String(x.id));
        if (copies.length) return copies;
        const name = u.split('/').pop()!, id = b.ids.make('st', name);
        b.stores.push({ id, kind: 'git-repo', label: name, location: `https://${u}`, remotes: [u] });
        return [id];
      }));
      // The instruction files and the skills kept in the repository are part of the clone: the routine obeys them too.
      const inSpace = (x: Rec) => spaces.includes(String(x.store)), instructions = b.instructions.filter(inSpace).map(x => String(x.id)), skills = b.skills.filter(x => inSpace(x) && x.source === 'project').map(x => String(x.id));
      // The settings kept in the repository count when it is the only one: what they deny is read in the copy on this
      // computer (with more copies, what all of them deny).
      const denied = remotes.length === 1 ? spaces.map(x => b.sharedDeny.get(x) ?? []).reduce((all, x) => all.filter(t => x.includes(t))) : [];
      const id = b.ids.make('ag', r.name);
      ids.set(r.id, id);
      b.agents.push({ id, client: 'claude-account', name: r.name, defined_by: 'routine', origin: 'user', runs_on: ['cloud-routine'], allowed_tools: uniq(r.allowed_tools.map(t => safeRule(t.trim()))), ...(denied.length ? { denied_tools: uniq(denied) } : {}), connectors: uniq(r.connectors.map(named)), repositories: spaces,
        ...(instructions.length ? { instructions: uniq(instructions) } : {}), ...(skills.length ? { skills: uniq(skills) } : {}), evidence: ['account-state'], confidence: 'recognised' });
    }
    // The folders given to a routine: whether it is still there, and which one it is.
    for (const g of b.grants) {
      const to = g.grantee as { kind: string; ref: string; state?: string; agent?: string }, r = items.find(x => x.id === to.ref);
      if (to.kind !== 'routine' || (!r && !complete)) continue;
      to.state = !r ? 'gone' : r.enabled ? 'active' : 'off';
      if (r?.enabled) to.agent = ids.get(r.id);
    }
    out.routines = { complete, on: on.length, off: items.length - on.length };
    note(`state of the account on ${day}: ${on.length} routines on, ${items.length - on.length} off${complete ? '' : ' (the list may be cut)'}`);
    // What the routines can do is known now; what the agents of the web chat can do is not.
    const chat = b.agents.some(a => a.client === 'claude-account' && a.confidence === 'recognised' && (a.runs_on as string[] | undefined)?.includes('web-chat'));
    b.cov.not_covered = b.cov.not_covered.flatMap(x => (x.area !== 'Agents running in the Claude account' ? [x] : chat ? [{ area: 'Agents of the web chat', reason: 'The skills used in the web chat are known from the instructions only: their tools and permissions are not visible from this machine.' }] : []));
  }
  return out;
}
