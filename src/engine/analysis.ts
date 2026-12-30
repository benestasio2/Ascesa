/* What the report adds on top of the findings (phase 2): knowledge against evidence (M1), what-if and the plan of
   actions by effect (M3), comparison with the previous scan (M4, M5), weight of the data (M6). An assessment is a
   picture of one moment: it does not manage risk (no accepted, transferred or avoided risks).
   Pure and deterministic like the engine: it runs on the command line and, for the questionnaire, in the page. */
import type { Answers, Tri } from './answers.ts';
import { beliefOf } from './answers.ts';
import { inventoryOf, questionnaire } from './questions.ts';
import { LEVELS, riskLevel, risks, SCENARIO } from './risk.ts';
import { assessControls, controlQuestions } from './controls.ts';
import type { ControlSet } from './controls.ts';
import { contextOf } from './answers.ts';
import type { Risk, RiskLevel } from './risk.ts';
import type { KnowledgeBlock, QuestionTable, Questionnaire } from './questions.ts';
import type { Finding, Result } from './engine.ts';
import { assess, connectorKey, entryState, foreign, networkRestricted, onlyRepository, openRules, openSkills, openTools, sandboxRuns, skillGrants } from './engine.ts';
import { askMode, asWritten, leaks, MODE_SET, ownModes, pasteOf } from './settings.ts';
import type { Paste } from './settings.ts';
import { L, list, platformName, spaceName } from './lang.ts';
import type { CatalogEntry, RuleSet, Severity, Snapshot, SubAgent } from './types.ts';

const SEV: Severity[] = ['critical', 'high', 'medium', 'low', 'review'];
const WEIGHT: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1, review: 1 };
const uniq = <T>(a: T[]) => [...new Set(a)];
/* Whether a finding, a cause or a risk counts in the level of the report: not what an experimental rule read, nor what only
   an unknown component at its worst could do. */
const counts = (x: { experimental?: boolean; worst_case?: unknown }) => !x.experimental && !x.worst_case;
const worst = (fs: Finding[]) => fs.map(f => f.severity).sort((a, b) => SEV.indexOf(a) - SEV.indexOf(b))[0];

/* ---------- M1: calibration questions and knowledge ---------- */

export interface CalQuestion { id: string; text: string; help: string; options: [string, string][];
  /* Per option: true or false when the scan can tell, null when it cannot (component not visible from the machine). */
  facts: Record<string, boolean | null>;
  /* Per option: true when the true state is an exposure (it enters the measure), false when it is the safe state. */
  exposure: Record<string, boolean>; weight: Record<string, number>;
  /* Per option: a local trace says the element existed once (a connector ever connected). Not a fact: a "no" against
     it is shown as something to check, without counting as a wrong belief. */
  traces?: Record<string, boolean>;
  /* Per option: a "yes" against a "no" fact is plausible for another reason the scan cannot weigh (the cloud reaching a
     folder through a repository or a synced drive, not through a permission): not verifiable, not a wrong belief. */
  plausible?: Record<string, boolean> }

/* The cloud routines whose tools the state of the account lists. */
export const routinesOf = (snap: Snapshot): Set<string> => new Set((snap.agents ?? []).filter(a => a.defined_by === 'routine').map(a => a.id));
/* Components whose tools are visible from this machine. */
export const visibleAgent = (a: Result['agents'][0]) => a.items.some(i => i.entry !== 'declared');

export function calibration(snap: Snapshot, res: Result, catalog: CatalogEntry[]): CalQuestion[] {
  const routines = routinesOf(snap);
  const w = (id: string) => { const s = worst(res.findings.filter(f => f.agent === id)); return s ? WEIGHT[s] : 1; };
  const comps = res.agents.map(a => [a.id, a.parent ? L(`${a.name} (agente)`, `${a.name} (agent)`) : a.name] as [string, string]);
  const cap = (id: string, c: 'U' | 'P' | 'E' | 'A', text: string, help: string): CalQuestion => ({
    id, text, help, options: comps,
    // A "no" is a fact only when every tool of the component is known: with a tool the catalog does not classify,
    // the capability may be there (fail-closed), so the answer is not verifiable. The worst case assumed for such a
    // tool is not a fact either: only capabilities of known items make a "yes" a fact. Nor is what a cloud routine does on
    // a network that was not read.
    facts: Object.fromEntries(res.agents.map(a => [a.id, !visibleAgent(a) && !routines.has(a.id) ? null : a.items.some(i => !i.worst_case && i.caps.includes(c) && !i.network?.includes(c)) ? true : a.items.some(i => !i.entry || i.worst_case || i.network?.includes(c)) ? null : false])),
    exposure: Object.fromEntries(res.agents.map(a => [a.id, a.caps.includes(c)])),
    weight: Object.fromEntries(res.agents.map(a => [a.id, w(a.id)])),
  });
  const qs: CalQuestion[] = [
    cap('untrusted', 'U', L('Quali possono leggere direttamente contenuti scritti da altri?', 'Which can directly read content written by other people?'), L('Pagine web, email, documenti o messaggi che altre persone possono scrivere.', 'Web pages, email, documents or messages that other people can write.')),
    cap('private', 'P', L('Quali possono leggere i tuoi file o altri dati privati?', 'Which can read your files or other private data?'), L('File del computer, posta, documenti.', 'Files of the computer, mail, documents.')),
    cap('egress', 'E', L('Quali possono inviare dati all’esterno?', 'Which can send data out?'), L('Richieste web, invio di email, pubblicazione, scrittura su un servizio remoto.', 'Web requests, sending email, publishing, writing on a remote service.')),
    cap('irreversible', 'A', L('Quali possono cancellare, sovrascrivere o pubblicare?', 'Which can delete, overwrite or publish?'), L('Azioni che non si annullano.', 'Actions that cannot be undone.')),
  ];
  // Folders open to cloud sessions or routines: every space is an option, so the question does not give the answer away.
  const granted = new Set((snap.grants ?? []).filter(g => g.grantee.kind !== 'other').flatMap(g => g.folders));
  const folders = uniq([...(snap.stores ?? []).map(s => s.location), ...granted]);
  const r9w = (loc: string) => { const st = (snap.stores ?? []).find(s => s.location === loc); const s = worst(res.findings.filter(f => f.rule === 'R9' && st && f.path.includes(st.id))); return s ? WEIGHT[s] : 1; };
  // The question is about the permission in the settings. The cloud can also reach a folder another way (a repository
  // on GitHub that routines clone, a synced cloud drive): a "yes" there is not a wrong belief, only not verifiable.
  const otherWay = (loc: string) => { const st = (snap.stores ?? []).find(s => s.location === loc); return !!st && (!!st.remotes?.length || st.kind === 'cloud-drive'); };
  if (folders.length) qs.push({ id: 'grants', text: L('Quali cartelle hanno, nelle impostazioni dell’app, un permesso per sessioni remote o routine cloud?', 'Which folders have, in the settings of the app, a permission for remote sessions or cloud routines?'),
    help: L('Conta solo il permesso concesso dall’app (oggi Claude Desktop). Se il cloud raggiunge una cartella per un’altra via, per esempio un repository su GitHub o una cartella sincronizzata, qui rispondi per il solo permesso.', 'Only the permission given in the app counts (today Claude Desktop). If the cloud reaches a folder in another way, for example a repository on GitHub or a synced folder, here answer only for the permission.'),
    // A folder that no longer exists keeps its plain name: whether the person remembers deleting it is part of the answer.
    options: folders.map(l => [l, spaceName((snap.stores ?? []).find(s => s.location === l) ?? { location: l })]),
    facts: Object.fromEntries(folders.map(l => [l, granted.has(l)])), exposure: Object.fromEntries(folders.map(l => [l, granted.has(l)])), weight: Object.fromEntries(folders.map(l => [l, r9w(l)])),
    plausible: Object.fromEntries(folders.filter(otherWay).map(l => [l, true])) });
  // Sandbox: asked as "active"; the exposure is a sandbox that does not protect: switched off, or switched on in the
  // settings of native Windows, where it does not run (a common wrong belief).
  const sb = snap.clients.filter(c => c.sandbox?.present);
  const works = (c: Snapshot['clients'][0]) => sandboxRuns(snap.host.os, c);
  const r10w = (id: string) => { const s = worst(res.findings.filter(f => f.rule === 'R10' && f.agent === id)); return s ? WEIGHT[s] : 1; };
  if (sb.length) qs.push({ id: 'sandbox', text: L('Su quali piattaforme la sandbox è attiva e protegge davvero i comandi?', 'On which platforms is the sandbox on and really protecting the commands?'), help: L('La sandbox limita cosa possono fare i comandi e dove possono collegarsi.', 'The sandbox limits what commands can do and where they can connect.'),
    options: sb.map(c => [c.id, platformName(c)]), facts: Object.fromEntries(sb.map(c => [c.id, works(c)])),
    exposure: Object.fromEntries(sb.map(c => [c.id, !works(c)])), weight: Object.fromEntries(sb.map(c => [c.id, r10w(c.id)])) });
  // MCP proxy or gateway: a policy file does not filter anything unless the servers are started through it. Each
  // platform with servers is an option; when every server of it is a known package started directly, no gateway is in
  // the way (a known fact); with a server the catalog does not know, it could be a gateway: not verifiable.
  const withServers = snap.clients.filter(c => (snap.mcp_servers ?? []).some(m => m.client === c.id));
  const known = (m: NonNullable<Snapshot['mcp_servers']>[0]) => res.agents.find(a => a.id === m.client)?.items.some(it => it.name === m.name && it.entry);
  if (withServers.length) qs.push({ id: 'gateway', text: L('Su quali piattaforme i server MCP passano da un proxy o gateway che applica regole?', 'On which platforms do the MCP servers go through a proxy or gateway that applies rules?'),
    help: L('Un proxy filtra strumenti e rete solo se i server vengono avviati attraverso di lui: un file di regole da solo non basta.', 'A proxy filters tools and network only if the servers are started through it: a file with rules is not enough by itself.'),
    options: withServers.map(c => [c.id, platformName(c)]),
    facts: Object.fromEntries(withServers.map(c => [c.id, (snap.mcp_servers ?? []).filter(m => m.client === c.id).every(known) ? false : null])),
    exposure: Object.fromEntries(withServers.map(c => [c.id, true])), weight: Object.fromEntries(withServers.map(c => [c.id, w(c.id)])) });
  // Connectors: the ones found plus others from the catalog, one option per connector whatever its spelling (the
  // catalog name when known). Only a connector read in the configuration is verifiable; a trace is something to check.
  const found = snap.clients.flatMap(c => (c.account_connectors ?? []).map(k => k));
  const conns = catalog.filter(e => e.kind === 'account-connector');
  const short = (n: string) => n.replace(/^claude\.ai /, '');
  const label = (n: string) => { const e = conns.find(x => (x.match.names ?? []).some(m => connectorKey(m) === connectorKey(n))); return short(e?.match.names?.[0] ?? n); };
  const names = uniq([...found.map(k => label(k.name)), ...conns.map(e => short(e.match.names?.[0] ?? e.id))]).sort();
  const of = (n: string) => found.filter(x => connectorKey(label(x.name)) === connectorKey(n));
  if (found.length) qs.push({ id: 'connectors', text: L('Quali connettori sono collegati agli account usati dagli agenti?', 'Which connectors are linked to the accounts the agents use?'), help: L('Gmail, Drive, Slack e simili.', 'Gmail, Drive, Slack and the like.'),
    options: names.map(n => [n, n]),
    facts: Object.fromEntries(names.map(n => [n, of(n).some(x => x.evidence !== 'trace') ? true : null])),
    exposure: Object.fromEntries(names.map(n => [n, of(n).some(x => x.evidence !== 'trace')])), weight: Object.fromEntries(names.map(n => [n, 1])),
    traces: Object.fromEntries(names.filter(n => of(n).length && of(n).every(x => x.evidence === 'trace')).map(n => [n, true])) });
  return qs;
}

export type Quadrant = 'confirmed' | 'blind' | 'contradicted' | 'unverifiable' | 'neither' | 'neutral' | 'unanswered';
/* State of an item over time (3.8): known, blind spot, wrong belief, forgotten (known before, not now, same environment). */
export type KnowState = 'known' | 'blind' | 'wrong' | 'forgotten' | 'unverifiable' | 'neutral' | 'unanswered';
export interface KnowItem { q: string; question: string; value: string; label: string; quadrant: Quadrant; state: KnowState; weight: number;
  actual: boolean | null; belief: Tri | undefined; exposure: boolean;
  /* Declared absent while a local trace says it existed once: to check. */
  check?: true;
  /* What changed since the previous scan: the environment (the fact itself) or only the knowledge of it. */
  change?: 'environment' | 'knowledge' }
export interface Knowledge {
  answered: boolean; score: number | null; known: number; total: number;
  counts: Record<Quadrant, number>; states: Record<KnowState, number>;
  items: KnowItem[];
  /* Elements new since the previous scan (3.5): known, or "new and not known" (also when not answered). */
  novelty: { id: string; label: string; state: 'known' | 'new-unknown' }[];
  /* Answers the texts of the agents put in doubt, to check (not wrong beliefs: the scan cannot see the data).
     personal-data: "no personal data of other people" while instructions speak of personal data or real documents. */
  hints?: { kind: 'personal-data'; files: string[] }[];
}
/* What the previous scan kept of the knowledge block, to tell what changed. */
export interface PrevKnowledge { q: string; value: string; belief?: Tri; actual: boolean | null }

/* Score = (sum of weights known - sum of weights contradicted) / (sum of weights of the answered exposures + of the
   contradicted safe states), at least 0. Known: answered and confirmed.
   Only answered items enter: an item left empty has no value, implicit or not (3.5). "I do not know" is a blind spot:
   it is in the denominator but never subtracts. A confident wrong belief subtracts. */
export function knowledge(qs: CalQuestion[], answers?: Answers, prev?: { knowledge?: PrevKnowledge[]; inventory?: string[] }, inventory: Record<string, string> = {}): Knowledge {
  const items: KnowItem[] = [];
  const before = new Map((prev?.knowledge ?? []).map(k => [`${k.q}|${k.value}`, k]));
  for (const q of qs) for (const [v, label] of q.options) {
    const actual = q.facts[v], belief = beliefOf(answers, q.id, v);
    const exposure = actual !== null && q.exposure[v];
    const b = belief === 'yes' ? true : belief === 'no' ? false : null;
    // A "yes" that is plausible another way: also when the person declared that the cloud writes in that space.
    const otherWay = b === true && actual === false && (q.plausible?.[v] || (q.id === 'grants' && !!answers?.stores?.[v]?.other_writers?.includes('cloud')));
    const quadrant: Quadrant = belief === undefined ? 'unanswered'
      : actual === null || otherWay ? (b ? 'unverifiable' : 'neither')
      : b !== null && b !== actual ? 'contradicted'
      : exposure ? (b === actual ? 'confirmed' : 'blind')
      : 'neutral';
    const p = before.get(`${q.id}|${v}`);
    const envChanged = !!p && p.actual !== actual;
    const knewBefore = !!p && p.actual !== null && (p.belief === 'yes' ? true : p.belief === 'no' ? false : null) === p.actual;
    // Forgotten: same environment, known before, now "I do not know" or not answered.
    const forgotten = !!p && !envChanged && knewBefore && (belief === 'unknown' || belief === undefined) && exposure;
    const state: KnowState = forgotten ? 'forgotten' : quadrant === 'confirmed' ? 'known' : quadrant === 'blind' ? 'blind' : quadrant === 'contradicted' ? 'wrong'
      : quadrant === 'unverifiable' ? 'unverifiable' : quadrant === 'unanswered' ? 'unanswered' : 'neutral';
    const change = envChanged ? 'environment' as const : p && (p.belief ?? null) !== (belief ?? null) ? 'knowledge' as const : undefined;
    // "No" against a local trace: not a wrong belief (the trace does not prove the present), but something to check.
    const check = q.traces?.[v] && belief === 'no' ? { check: true as const } : {};
    items.push({ q: q.id, question: q.text, value: v, label, quadrant, state, weight: q.weight[v] ?? 1, actual, belief, exposure, ...check, ...(change ? { change } : {}) });
  }
  const QS: Quadrant[] = ['confirmed', 'blind', 'contradicted', 'unverifiable', 'neither', 'neutral', 'unanswered'];
  const ST: KnowState[] = ['known', 'blind', 'wrong', 'forgotten', 'unverifiable', 'neutral', 'unanswered'];
  const counts = Object.fromEntries(QS.map(k => [k, items.filter(i => i.quadrant === k).length])) as Record<Quadrant, number>;
  const states = Object.fromEntries(ST.map(k => [k, items.filter(i => i.state === k).length])) as Record<KnowState, number>;
  const sum = (xs: KnowItem[]) => xs.reduce((n, i) => n + i.weight, 0);
  const answeredItems = items.filter(i => i.quadrant !== 'unanswered');
  const total = sum(answeredItems.filter(i => i.exposure || i.quadrant === 'contradicted'));
  const known = sum(items.filter(i => i.quadrant === 'confirmed')), wrong = sum(items.filter(i => i.quadrant === 'contradicted'));
  const answered = answeredItems.length > 0;
  // Novelty: new elements since the previous scan, asked first in the block.
  const fresh = prev?.inventory ? Object.keys(inventory).filter(id => !prev.inventory!.includes(id)).sort() : [];
  const novelty = fresh.map(id => ({ id, label: inventory[id], state: beliefOf(answers, 'novelty', id) === 'yes' ? 'known' as const : 'new-unknown' as const }));
  return { answered, score: answered && total ? Math.max(0, Math.round(100 * (known - wrong) / total)) : null,
    known: counts.confirmed, total: items.filter(i => i.exposure).length, counts, states, items, novelty };
}

/* ---------- M3: interventions, what-if and the plan by effect ---------- */

/* tentative: the change acts on an element not read in the configuration (catalog, trace, declared): confirm it first (1.4).
   loss: what the person gives up with the change, so that remedying and accepting the risk are weighed knowingly.
   avoid: the change removes a tool the person may need (avoiding the risk, not mitigating it): the plan proposes it only
   for what no mitigation closes. Removing a tool the person declared not needed is a mitigation. */
export interface Intervention { id: string; label: string; effort: 'low' | 'medium' | 'high'; tentative?: boolean; loss?: string; avoid?: boolean }
const EFFORT = { low: 1, medium: 2, high: 3 };
/* Where each platform keeps the rules that skip the question. */
const RULES_IN: Record<string, string> = { 'claude-code': 'permissions.allow', vscode: 'chat.tools.terminal.autoApprove', 'codex-cli': '~/.codex/rules' };
/* Those rules as their file writes them. VS Code has a list for the commands and one for the sites: each under its own. */
const rulesText = (c: Snapshot['clients'][0], rules: string[]): string => { const at = (r: string) => (c.kind === 'vscode' ? c.permissions?.evidence?.find(e => e.value === r)?.key : undefined) ?? RULES_IN[c.kind];
  return uniq(rules.map(at)).sort().map(k => `${k} ${some(rules.filter(r => at(r) === k).map(r => asWritten(c, r)))}`).join(L(' e da ', ' and from ')); };
const some = (xs: string[], more = 'altre') => `${xs.slice(0, 3).join(', ')}${xs.length > 3 ? L(` e ${more} ${xs.length - 3}`, ` and ${xs.length - 3} more`) : ''}`;

/* The accesses from the cloud the user said are no longer needed: their revocation opens the plan. */
const unneededGrants = (snap: Snapshot) => snap.clients.flatMap(c => Object.entries(c.declared_grants ?? {}).filter(([, v]) => v === 'no').map(([folder]) => `revoke:${c.id}|${folder}`)).sort();

/* The tools of an entry a rule names to take it away from a cloud routine: its computer runs Linux, and a rule on Bash holds
   for Monitor too. */
const cloudNames = (e: CatalogEntry) => (e.match.names ?? []).filter(n => !(e.match.names!.includes('Bash') && ['PowerShell', 'Monitor'].includes(n)));
/* Changes the user could make, each one a transformation of a copy of the snapshot: nothing on the machine changes. */
export function interventions(snap: Snapshot, res: Result, catalog: CatalogEntry[]): Intervention[] {
  const out: Intervention[] = [];
  const byEntry = new Map(catalog.map(e => [e.id, e]));
  const withFindings = new Set(res.findings.flatMap(f => (f.agent ? [f.agent] : [])));
  for (const c of snap.clients) {
    const a = res.agents.find(x => x.id === c.id);
    if (!a) continue;
    // Not on native Windows: there the Claude Code sandbox does not run, so the change would simulate nothing. Codex CLI
    // without sandbox_mode has a sandbox to turn on too (on Windows, with [windows] sandbox).
    if ((c.sandbox?.present || c.kind === 'claude-code' || c.kind === 'codex-cli') && !(snap.host.os === 'windows' && c.kind === 'claude-code')) {
      const { commands, sites } = leaks(c), without = [sites.length ? L(`i siti consentiti ${some(sites, 'altri')}`, `the allowed sites ${some(sites, 'altri')}`) : '', commands.length ? `${c.kind === 'codex-cli' ? L(`le regole di ${RULES_IN[c.kind]} su`, `the rules of ${RULES_IN[c.kind]} on`) : L('i comandi esclusi', 'the excluded commands')} ${some(commands, 'altri')}` : ''].filter(Boolean);
      if (!networkRestricted(snap.host.os, c)) out.push({ id: `sandbox:${c.id}`, label: L(`Sandbox attiva con rete limitata su ${a.name}${without.length ? `, senza ${without.join(' e senza ')}` : ''}`, `Sandbox on with a limited network on ${a.name}${without.length ? `, without ${without.join(' and without ')}` : ''}`), effort: 'medium',
        loss: L(`I comandi di ${a.name} girano in un ambiente chiuso: per andare in rete o fuori dalle cartelle consentite servirà il tuo permesso, e qualche comando può fermarsi.`, `The commands of ${a.name} run in a closed environment: to reach the network or to leave the allowed folders they will need your permission, and some commands may stop.`) });
    }
    // Approval of each action, where a file sets it and the next scan reads it back: the mode, when it is not the one that
    // asks, and the allow rules that skip the question.
    const turn = askMode(c), skips = RULES_IN[c.kind] ? openRules(snap, c, catalog) : [], own = ownModes(snap, c.id).map(x => x.name).sort(), skills = uniq(openSkills(snap, c, catalog).map(k => k.name));
    const parts = [skips.length ? L(`togli da ${rulesText(c, skips)}`, `remove from ${rulesText(c, skips)}`) : '', own.length ? L(`togli permissionMode ${own.length === 1 ? 'dall’agente' : 'dagli agenti'} ${some(own, 'altri')}`, `remove permissionMode from the ${own.length === 1 ? 'agent' : 'agents'} ${some(own, 'altri')}`) : '',
      skills.length ? L(`togli allowed-tools ${skills.length === 1 ? 'dalla skill' : 'dalle skill'} ${some(skills)}`, `remove allowed-tools from the ${skills.length === 1 ? 'skill' : 'skills'} ${some(skills)}`) : ''].filter(Boolean);
    if ((a.approval.status !== 'yes' && (turn || skips.length || skills.length)) || own.length) out.push({ id: `approval:${c.id}`, label: L(`Conferma di ogni azione su ${a.name}${turn ? ` (${turn.text})` : ''}${parts.length ? `${turn ? ' e' : ':'} ${parts.join(' e ')}` : ''}`, `Confirmation of every action on ${a.name}${turn ? ` (${turn.text})` : ''}${parts.length ? `${turn ? ' and' : ':'} ${parts.join(' and ')}` : ''}`), effort: 'low',
      loss: turn ? L(`${a.name} si fermerà a chiedere il tuo permesso prima di ogni comando, modifica o invio: il lavoro diventa più lento.`, `${a.name} will stop to ask for your permission before every command, edit or sending: work gets slower.`) : L(`${a.name} chiederà il tuo permesso ogni volta che servono.`, `${a.name} will ask for your permission every time they are needed.`) });
    if (!withFindings.has(c.id) && !res.agents.some(x => x.parent === c.id && withFindings.has(x.id))) continue;
    for (const it of a.items.filter(i => i.entry && (i.caps.includes('U') || i.caps.includes('E')))) {
      const e = byEntry.get(it.entry!);
      // A draft entry has a companion item at the worst case: one intervention for both.
      if (!e || out.some(o => o.id === `item:${c.id}|${it.entry}`)) continue;
      // Shell and file tools are the platform itself: removing them is a high effort.
      const eff = e.kind === 'account-connector' || e.kind === 'mcp-server' || e.kind === 'client-feature' ? 'low' : it.caps.includes('A') ? 'high' : 'medium';
      const unneeded = c.declared_needs?.[it.entry!] === 'no';
      // The shell and the file tools are the platform itself: taking them away means not using it, never a plan step.
      if (e.kind === 'builtin-tool' && it.caps.includes('A') && !unneeded) continue;
      const said = e.kind === 'account-connector' ? (c.account_connectors ?? []).filter(k => (e.match.names ?? []).includes(k.name)) : [], unlinked = said.length > 0 && said.every(k => k.said_unlinked);
      out.push({ id: `item:${c.id}|${it.entry}`, label: L(`${e.kind === 'account-connector' ? 'Scollega' : 'Togli'} ${it.name} da ${a.name}${unneeded ? ' (hai indicato che non serve)' : unlinked ? ' (hai indicato che non è più collegato: controllalo nelle impostazioni dell’account)' : ''}`, `${e.kind === 'account-connector' ? 'Unlink' : 'Remove'} ${it.name} from ${a.name}${unneeded ? ' (you said it is not needed)' : unlinked ? ' (you said it is no longer linked: check it in the settings of the account)' : ''}`), effort: eff, ...(it.source !== 'config' ? { tentative: true } : {}), ...(unneeded ? {} : { avoid: true }),
        loss: e.kind === 'account-connector' ? L(`${a.name} non potrà più usare ${it.name}: quello che faceva con questo collegamento andrà fatto a mano o in altro modo.`, `${a.name} will no longer be able to use ${it.name}: what it did with this link will have to be done by hand or in another way.`) : L(`${a.name} non avrà più ${it.name} e quello che permette di fare.`, `${a.name} will no longer have ${it.name} and what it allows.`) });
    }
  }
  // A cloud routine starts with every connector of the account: each of them can be taken away from it alone, also when it
  // only brings content to somebody else. Commands and web are denied in the settings kept in its repository, when it clones
  // one only. What its list lets run without the model that reviews its actions can go back to it.
  const routines = routinesOf(snap), named = new Set(res.findings.flatMap(f => [f.agent ?? '', ...f.path, ...f.evidence]));
  for (const a of res.agents.filter(x => routines.has(x.id) && named.has(x.id))) {
    const r = (snap.agents ?? []).find(x => x.id === a.id)!, repo = onlyRepository(snap, r), skips = openTools(snap, r, catalog);
    if (skips.length) out.push({ id: `approval:${a.id}`, label: L(`Togli ${some(skips)} dagli strumenti già approvati della routine «${a.name}» (/schedule update)`, `Remove ${some(skips)} from the tools already approved for the routine “${a.name}” (/schedule update)`), effort: 'low',
      loss: L('Quello che togli resta disponibile, ma un modello ne controlla ogni uso e può fermarlo.', 'What you remove stays available, but a model reviews every use of it and can stop it.') });
    for (const it of a.items.filter(i => i.entry && (i.caps.includes('U') || i.caps.includes('E')))) {
      const e = byEntry.get(it.entry!), link = e?.kind === 'account-connector', shell = !link && !!e?.capabilities.includes('A');
      if (!e || out.some(o => o.id === `item:${a.id}|${e.id}`) || (!link && !(e.kind === 'builtin-tool' && e.match.client_kinds?.includes('claude-code') && repo))) continue;
      const what = link ? it.name.replace(/^claude\.ai /, '') : list(cloudNames(e));
      out.push({ id: `item:${a.id}|${e.id}`, label: link ? L(`Togli ${what} dalla routine «${a.name}»`, `Remove ${what} from the routine “${a.name}”`)
        : L(`Vieta ${what} alla routine «${a.name}»: permissions.deny nel file .claude/settings.json di ${spaceName(repo!)}`, `Deny ${what} to the routine “${a.name}”: permissions.deny in the file .claude/settings.json of ${spaceName(repo!)}`), effort: link ? 'low' : 'medium', avoid: true, ...(link ? {} : { tentative: true }),
        loss: shell ? L(`La routine «${a.name}» non potrà più eseguire comandi, git compreso.`, `The routine “${a.name}” will no longer be able to run commands, git included.`)
          : L(`La routine «${a.name}» non potrà più usare ${what}: quello che ne ha bisogno andrà fatto in altro modo.`, `The routine “${a.name}” will no longer be able to use ${what}: what needs it will have to be done in another way.`) });
    }
  }
  // Credentials the agents can use (R21, R22): a separate identity with least privilege for the agents, or logged in only
  // when needed and revoked after; never left in a file in clear.
  const evid = new Set(res.findings.flatMap(f => f.evidence));
  for (const cs of (snap.credential_stores ?? []).filter(x => evid.has(x.id)))
    out.push({ id: `cred:${cs.id}`, label: L(`Credenziali ${cs.kind}: dai agli agenti un’identità separata con i soli permessi necessari, oppure fai il login solo quando serve e revocalo dopo${cs.plaintext ? '; non tenerle in un file in chiaro' : ''} (toglile se non le usi)`, `Credentials of ${cs.kind}: give the agents a separate identity with only the permissions they need, or log in only when you need it and revoke it afterwards${cs.plaintext ? '; do not keep them in a file in clear' : ''} (remove them if you do not use them)`), effort: 'low',
      loss: L(`Dovrai gestire un’identità in più per gli agenti, oppure rifare il login a ${cs.kind} ogni volta che ti serve.`, `You will have one more identity to manage for the agents, or you will have to log in to ${cs.kind} every time you need it.`) });
  // Credential files left in a folder the agents reach (R23): moved out of it.
  for (const st of (snap.stores ?? []).filter(x => (x.credential_files ?? []).length && evid.has(x.id)))
    out.push({ id: `credfile:${st.id}`, label: L(`Sposta i file di credenziali (${st.credential_files!.join(', ')}) fuori da ${spaceName(st)}`, `Move the credential files (${st.credential_files!.join(', ')}) out of ${spaceName(st)}`), effort: 'low',
      loss: L('Gli strumenti che li leggevano da lì vanno configurati con la nuova posizione.', 'The tools that read them there have to be configured with the new place.') });
  const groups = uniq((snap.grants ?? []).filter(g => g.grantee.kind !== 'other').flatMap(g => g.folders.map(f => `${g.client}|${f}`)));
  for (const k of groups) {
    const [client, folder] = k.split('|');
    const st = (snap.stores ?? []).find(s => s.location === folder);
    out.push({ id: `revoke:${k}`, label: L(`Revoca gli accessi cloud su ${(st ? spaceName(st) : folder)} (${res.agents.find(a => a.id === client)?.name ?? client}${unneededGrants(snap).includes(`revoke:${k}`) ? '; hai indicato che non servono più' : ''})`, `Revoke the cloud access to ${(st ? spaceName(st) : folder)} (${res.agents.find(a => a.id === client)?.name ?? client}${unneededGrants(snap).includes(`revoke:${k}`) ? '; you said it is no longer needed' : ''})`), effort: 'low',
      loss: L(`Sessioni e routine cloud non potranno più lavorare su ${(st ? spaceName(st) : folder)}.`, `Cloud sessions and routines will no longer be able to work on ${(st ? spaceName(st) : folder)}.`) });
  }
  // Paths through spaces (2026-12-12). Two copies of one repository pass to each other what is written in one of them:
  // detaching one copy from the shared remote (or deleting it, when it is no longer used) cuts the passage. The next
  // scan reads the remotes again. The copy the agents take instructions from is the one in use: when the other copy
  // is not, only the other one is proposed (both when both are, since the tool cannot tell which one is used).
  const instr = new Set(res.graph.edges.filter(x => x.type === 'instructs').map(x => x.from));
  const onPath = new Set(res.findings.flatMap(f => [...f.path, ...f.evidence]));
  const label = (id: string) => { const s = (snap.stores ?? []).find(x => x.id === id); return s ? spaceName(s) : id; };
  for (const e of res.graph.edges.filter(x => x.type === 'syncs' && (onPath.has(x.from) || onPath.has(x.to)))) {
    const st = (snap.stores ?? []).find(x => x.id === e.from);
    if (!st?.remotes?.length || out.some(o => o.id === `unsync:${st.id}`) || (instr.has(st.id) && !instr.has(e.to))) continue;
    out.push({ id: `unsync:${st.id}`, label: L(`Scollega ${label(st.id)} dal repository che condivide con ${label(e.to)}, o cancella la copia se non la usi più`, `Unlink ${label(st.id)} from the repository it shares with ${label(e.to)}, or delete the copy if you no longer use it`), effort: 'low',
      loss: L(`${label(st.id)} e ${label(e.to)} non si scambieranno più le modifiche: tieni la copia che usi.`, `${label(st.id)} and ${label(e.to)} will no longer exchange changes: keep the copy you use.`) });
  }
  // Instructions that a contaminated Claude Code can rewrite (R6): the place in read-only for it. A deny rule stops
  // the file tools; the shell stops only where the sandbox runs and denies writing there: said also when the sandbox is
  // off but can run on this computer, since turning it on alone would leave the place writable by the commands.
  for (const f of res.findings.filter(x => x.rule === 'R6')) {
    const st = (snap.stores ?? []).find(x => x.id === f.evidence[0]);
    if (!st || !st.location.startsWith('~/')) continue;
    for (const w of res.graph.edges.filter(e => e.type === 'writes' && e.to === st.id)) {
      const a = res.agents.find(x => x.id === w.from), c = a && snap.clients.find(x => x.id === a.client);
      if (!a || !c || c.kind !== 'claude-code' || out.some(o => o.id === `readonly:${c.id}|${st.id}`)) continue;
      const box = sandboxRuns(snap.host.os, c), could = sandboxRuns(snap.host.os, { ...c, sandbox: { enabled: true } });
      out.push({ id: `readonly:${c.id}|${st.id}`, label: L(`${label(st.id)} in sola lettura per ${res.agents.find(x => x.id === c.id)?.name ?? c.id}: permissions.deny Edit(${st.location}/**)${box ? ' e sandbox.filesystem.denyWrite' : could ? ' e, se accendi la sandbox, sandbox.filesystem.denyWrite' : ''}`, `${label(st.id)} read-only for ${res.agents.find(x => x.id === c.id)?.name ?? c.id}: permissions.deny Edit(${st.location}/**)${box ? ' and sandbox.filesystem.denyWrite' : could ? ' and, if you turn the sandbox on, sandbox.filesystem.denyWrite' : ''}`), effort: 'low',
        loss: L(`${res.agents.find(x => x.id === c.id)?.name ?? c.id} non potrà più modificare ${label(st.id)}: quelle note le aggiorni tu.`, `${res.agents.find(x => x.id === c.id)?.name ?? c.id} will no longer be able to change ${label(st.id)}: you will update those files yourself.`) });
    }
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/* The allow rules that skip the question taken away, with the approvals of servers they gave and, for Codex, the commands
   they let out of the sandbox. */
function withoutRules(s: Snapshot, c: Snapshot['clients'][0], catalog: CatalogEntry[]) {
  const gone = new Set(openRules(s, c, catalog));
  if (!gone.size || !c.permissions) return;
  c.permissions = { ...c.permissions, allow: (c.permissions.allow ?? []).filter(a => !gone.has(a)), evidence: (c.permissions.evidence ?? []).filter(e => !gone.has(e.value)) };
  if (c.auto_approved_mcp) { c.auto_approved_mcp = c.auto_approved_mcp.filter(e => !gone.has(e.value)); if (!c.auto_approved_mcp.length) delete c.auto_approved_mcp; }
  if (c.kind === 'codex-cli' && c.sandbox?.excluded_commands) c.sandbox = { ...c.sandbox, excluded_commands: c.sandbox.excluded_commands.filter(x => !gone.has(`shell(${x})`)) };
}

/* The permissions the skills of a platform give themselves, taken away. all: also of the skills only the person starts. */
const withoutGrants = (s: Snapshot, c: Snapshot['clients'][0], catalog: CatalogEntry[], all = false) => {
  const its = new Set(openSkills(s, c, catalog).map(k => k.id));
  s.skills = (s.skills ?? []).map(k => (its.has(k.id) || (all && k.client === c.id && k.source !== 'managed') ? { ...k, allowed_tools: undefined } : k));
};
/* A cloud routine whose actions the model reviews one by one, and one whose repository denies some tools. */
const reviewAll = (s: Snapshot, a: SubAgent, catalog: CatalogEntry[]) => { const gone = openTools(s, a, catalog); a.allowed_tools = (a.allowed_tools ?? []).filter(x => !gone.includes(x)); };
const denyTools = (s: Snapshot, a: SubAgent, names: string[]) => { if (onlyRepository(s, a)) a.denied_tools = uniq([...(a.denied_tools ?? []), ...names]).sort(); };
/* A copy to change: platforms and agents are copied, since a change replaces their properties; the lists are replaced whole. */
const copyOf = (snap: Snapshot): Snapshot => ({ ...snap, clients: snap.clients.map(c => ({ ...c })), ...(snap.agents ? { agents: snap.agents.map(a => ({ ...a })) } : {}) });
export function applyInterventions(snap: Snapshot, ids: string[], catalog: CatalogEntry[]): Snapshot {
  const s = copyOf(snap);
  const byEntry = new Map(catalog.map(e => [e.id, e]));
  // The sandbox first: the commands too leave a read-only place alone only where it runs, whatever the order of the changes.
  for (const id of [...ids].sort((a, b) => Number(b.startsWith('sandbox:')) - Number(a.startsWith('sandbox:')))) {
    const [kind, rest] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
    if (kind === 'sandbox') {
      const c = s.clients.find(x => x.id === rest);
      if (!c) continue;
      const { commands, sites } = leaks(c), net = c.sandbox?.network;
      if (c.kind === 'codex-cli' && commands.length) withoutRules(s, c, catalog);
      c.sandbox = { ...(c.sandbox ?? {}), present: true, enabled: true, network: { ...(net ?? {}), restricted: true, ...(net?.allowed_domains ? { allowed_domains: net.allowed_domains.filter(x => !sites.includes(x)) } : {}) },
        ...(c.sandbox?.excluded_commands ? { excluded_commands: c.sandbox.excluded_commands.filter(x => !commands.includes(x)) } : {}) };
    } else if (kind === 'approval') {
      const c = s.clients.find(x => x.id === rest), turn = c && askMode(c), routine = (s.agents ?? []).find(x => x.id === rest && x.defined_by === 'routine');
      if (routine) reviewAll(s, routine, catalog);
      if (!c) continue;
      withoutRules(s, c, catalog);
      withoutGrants(s, c, catalog);
      for (const x of ownModes(s, c.id)) delete x.permission_mode;
      if (turn) c.permissions = { ...(c.permissions ?? {}), mode: 'ask', mode_source: turn.source, evidence: [...(c.permissions?.evidence ?? []).filter(e => !MODE_SET.test(e.key)), ...turn.evidence] };
    } else if (kind === 'item') {
      const [client, entry] = rest.split('|');
      const c = s.clients.find(x => x.id === client), e = byEntry.get(entry), routine = routinesOf(s).has(client) ? s.agents!.find(x => x.id === client) : undefined;
      if (e && routine) {
        if (e.kind === 'builtin-tool') denyTools(s, routine, cloudNames(e));
        else routine.connectors = (routine.connectors ?? []).filter(k => !(e.match.names ?? []).some(n => connectorKey(n) === connectorKey(k)));
        continue;
      }
      if (!c || !e) continue;
      const names = e.match.names ?? [];
      if (e.kind === 'builtin-tool') c.permissions = { ...(c.permissions ?? { mode: 'unknown' }), deny: uniq([...(c.permissions?.deny ?? []), ...names]) };
      else if (e.kind === 'account-connector') c.account_connectors = (c.account_connectors ?? []).filter(k => !names.includes(k.name));
      else if (e.kind === 'mcp-server') s.mcp_servers = (s.mcp_servers ?? []).filter(m => !(m.client === client && (names.includes(m.name) || (e.match.packages ?? []).includes(m.package ?? ''))));
      else if (e.kind === 'client-feature') c.features = Object.fromEntries(Object.entries(c.features ?? {}).filter(([f]) => !names.includes(f)));
    } else if (kind === 'cred') {
      s.credential_stores = (s.credential_stores ?? []).filter(x => x.id !== rest);
    } else if (kind === 'credfile') {
      s.stores = (s.stores ?? []).map(x => (x.id === rest ? { ...x, credential_files: [] } : x));
    } else if (kind === 'unsync') {
      s.stores = (s.stores ?? []).map(x => (x.id === rest ? { ...x, remotes: [] } : x));
    } else if (kind === 'readonly') {
      const [client, store] = rest.split('|');
      const c = s.clients.find(x => x.id === client), st = (s.stores ?? []).find(x => x.id === store);
      if (!c || !st) continue;
      c.permissions = { ...(c.permissions ?? { mode: 'unknown' }), deny: uniq([...(c.permissions?.deny ?? []), `Edit(${st.location}/**)`]) };
      if (sandboxRuns(s.host.os, c)) c.sandbox = { ...c.sandbox!, filesystem: { ...(c.sandbox?.filesystem ?? {}), deny_write: uniq([...(c.sandbox?.filesystem?.deny_write ?? []), st.location]) } };
    } else if (kind === 'revoke') {
      const [client, folder] = rest.split('|');
      s.grants = (s.grants ?? []).map(g => (g.client === client && g.grantee.kind !== 'other' ? { ...g, folders: g.folders.filter(f => f !== folder) } : g)).filter(g => g.folders.length);
    }
  }
  return s;
}

/* The changes tried on copies of the snapshot: the plan and the choke points try the same ones, so each is run once. */
export type Simulate = (ids: string[]) => { snap: Snapshot; res: Result };
export function simulator(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet): Simulate {
  const done = new Map<string, ReturnType<Simulate>>();
  return ids => {
    const k = ids.join('\n'), have = done.get(k);
    if (have) return have;
    const s = applyInterventions(snap, ids, catalog), out = { snap: s, res: assess(s, catalog, rules, { inner: true }) };
    done.set(k, out);
    return out;
  };
}

/* Exposure of a result: findings weighted by severity and by the impact of the data they touch. */
const exposureOf = (res: Result, impactOf: (f: Finding) => number, skip: Set<string>, counted = false) =>
  res.findings.filter(f => !skip.has(`${f.rule}|${f.cause}`) && (!counted || counts(f))).reduce((n, f) => n + WEIGHT[f.severity] * impactOf(f), 0);
const causeKeys = (res: Result) => new Set(res.causes.map(c => `${c.rule}|${c.key}`));

/* One step of the plan: one change, or a few that only together close a cause (1.1). closesAlone: causes the step
   closes applied by itself on the scan; closesWith: causes it closes only on top of the steps before it (1.2). */
export interface PlanStep { ids: string[]; label: string; effort: Intervention['effort']; tentative: boolean; combined: boolean;
  closes: string[]; closesAlone: string[]; closesWith: string[]; findings: number; reduction: number; loss: string[];
  /* The step removes a tool (avoids the risk): proposed only because no mitigation closes what it closes. */
  avoid: boolean;
  /* It takes something away from what counts in the level, not only from what is merely possible. */
  counts: boolean;
  /* Causes it leaves open with a lower severity (confirmation of each action). */
  lowers: string[];
  /* The earlier steps, by key, without which it would not close what it closes with them. */
  needs: string[] }
/* levelCause: the cause that sets the level; levelCovered: some step of the plan closes it. */
export interface Plan { steps: PlanStep[]; levelCause: string | null; levelCovered: boolean }

const EFF_ORDER: Intervention['effort'][] = ['low', 'medium', 'high'];
/* How many combinations of changes are tried for one plan, the cheapest first. */
const COMBOS = 300;
const keyOf = (c: { rule: string; key: string }) => `${c.rule}|${c.key}`;

/* Greedy plan: at each step the change that removes the most weighted exposure per unit of effort, first of what counts in
   the level and then of the rest, applied on top of the previous ones; at equal worst severity closed, a change on a confirmed element comes before a tentative one.
   For the causes that keep the level where it is and are still open, the smallest combination of two or three changes
   that closes each one is added; where there is none, the plan says so. An approximation of the smallest set of changes
   (exact is a set cover).
   first: changes the user already said yes to (an access no longer needed): applied before the others.
   targets: the causes to close to lower the level, the one that sets it first; the most severe that counts comes last. */
export function plan(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, res: Result, ivs: Intervention[], skip: Set<string> = new Set(), steps = 5, sim = simulator(snap, catalog, rules), first: string[] = [], targets: string[] = []): Plan {
  const imp = impact(snap, res);
  const impactOf = (f: Finding) => IMPACT_W[imp.byFinding[f.id] ?? 'unknown'];
  const run = (ids: string[]) => sim(ids).res;
  const closedBy = (from: Result, to: Result) => { const a = causeKeys(from), b = causeKeys(to); return res.causes.filter(c => a.has(keyOf(c)) && !b.has(keyOf(c))).map(c => c.id); };
  const worstOf = (ids: string[]) => Math.min(99, ...ids.map(id => SEV.indexOf(res.causes.find(c => c.id === id)!.severity)));
  const out: PlanStep[] = [];
  const severities = (r: Result) => new Map(r.causes.map(c => [keyOf(c), SEV.indexOf(c.severity)]));
  const taken = (a: Result, b: Result) => ({ gain: exposureOf(a, impactOf, skip) - exposureOf(b, impactOf, skip), counted: exposureOf(a, impactOf, skip, true) - exposureOf(b, impactOf, skip, true) });
  const add = (picked: Intervention[], cur: Result, next: Result) => {
    const ids = picked.map(i => i.id), closes = closedBy(cur, next), { gain, counted } = taken(cur, next);
    const alone = closedBy(res, run(ids)), together = closes.filter(id => !alone.includes(id));
    // Of the steps before it, only the ones it needs: each is left out in turn, and kept only if something stays open.
    let needs = together.length ? [...out] : [];
    for (const st of needs) { const less = needs.filter(x => x !== st), left = causeKeys(run([...less.flatMap(x => x.ids), ...ids])); if (!res.causes.some(c => together.includes(c.id) && left.has(keyOf(c)))) needs = less; }
    const was = severities(cur), is = severities(next);
    out.push({ ids, label: picked.map(i => i.label).join(' + '), effort: EFF_ORDER[Math.max(...picked.map(i => EFF_ORDER.indexOf(i.effort)))],
      tentative: picked.some(i => i.tentative), combined: picked.length > 1, closes, closesAlone: closes.filter(id => alone.includes(id)),
      closesWith: together, needs: needs.map(stepKey), findings: cur.findings.length - next.findings.length, reduction: Math.round(gain), loss: picked.flatMap(i => (i.loss ? [i.loss] : [])), avoid: picked.some(i => !!i.avoid), counts: counted > 0,
      lowers: res.causes.filter(c => (is.get(keyOf(c)) ?? -1) > (was.get(keyOf(c)) ?? 99)).map(c => c.id) });
  };
  let chosen: string[] = [], cur = res;
  for (const iv of ivs.filter(i => first.includes(i.id))) {
    const next = run([...chosen, iv.id]);
    add([iv], cur, next);
    chosen = [...chosen, iv.id]; cur = next;
  }
  // Mitigations first; then, for what they leave open, the removal of a tool, only when it closes a cause.
  const pools = [ivs.filter(i => !i.avoid), ivs.filter(i => i.avoid)];
  for (let k = 0, phase = 0; k < steps && phase < pools.length; k++) {
    const cands = pools[phase].filter(x => !chosen.includes(x.id)).map(iv => {
      const next = run([...chosen, iv.id]), { gain, counted } = taken(cur, next);
      return { iv, next, gain, score: [Math.max(0, counted), gain].map(x => x / EFFORT[iv.effort]), worst: worstOf(closedBy(cur, next)) };
    }).filter(c => c.gain > 0 && (phase === 0 || closedBy(cur, c.next).length > 0));
    if (!cands.length) { phase++; k--; continue; }
    const more = (a: { score: number[] }, b: { score: number[] }) => b.score[0] - a.score[0] || b.score[1] - a.score[1];
    let best = cands.reduce((a, b) => (more(a, b) > 0 ? b : a));
    if (best.iv.tentative) {
      const alt = cands.filter(c => !c.iv.tentative && c.worst === best.worst).sort(more)[0];
      if (alt) best = alt;
    }
    add([best.iv], cur, best.next);
    chosen = [...chosen, best.iv.id]; cur = best.next;
  }
  // The causes that keep the level: the ones given, then the most severe that counts (confirmed first).
  const open = res.causes.filter(c => !skip.has(keyOf(c)) && counts(c));
  const worst = open.filter(c => c.severity === SEV.find(sv => open.some(x => x.severity === sv)));
  const last = worst.find(c => c.confidence === 'confirmed') ?? worst[0];
  const aim = [...new Set([...targets.map(id => open.find(c => c.id === id)), last])].filter(c => !!c);
  const cost = (c: Intervention[]) => c.reduce((n, i) => n + EFFORT[i.effort] + (i.avoid ? 10 : 0), 0) + c.length / 10;
  const name = (c: Intervention[]) => c.map(i => i.id).join();
  let tries = COMBOS;
  for (const c of aim) {
    if (!causeKeys(cur).has(keyOf(c))) continue;
    // Changes that touch the components of that cause: their platform, or the folders open to the cloud.
    const ids = new Set(res.findings.filter(f => c.findings.includes(f.id)).flatMap(f => [f.agent ?? '', ...f.path, ...f.evidence]));
    const clients = new Set(res.agents.filter(a => ids.has(a.id)).flatMap(a => [a.client, a.id]));
    const rel = ivs.filter(iv => !chosen.includes(iv.id) && [...clients].some(k => iv.id.includes(`:${k}`)));
    const shut = (combo: Intervention[]) => { const next = run([...chosen, ...combo.map(i => i.id)]); return causeKeys(next).has(keyOf(c)) ? null : next; };
    // Less taken away never closes more: what all of them together leave open, no combination closes.
    if (rel.length < 2 || !shut(rel)) continue;
    const combos = rel.flatMap((a, i) => rel.slice(i + 1).flatMap((b, j) => [[a, b], ...rel.slice(i + j + 2).map(d => [a, b, d])]));
    for (const combo of combos.sort((a, b) => cost(a) - cost(b) || (name(a) < name(b) ? -1 : 1))) {
      if (tries-- <= 0) break;
      const next = shut(combo);
      if (!next) continue;
      add(combo, cur, next);
      chosen = [...chosen, ...combo.map(i => i.id)]; cur = next;
      break;
    }
  }
  return { steps: out, levelCause: aim[0]?.id ?? null, levelCovered: !aim.length || !causeKeys(cur).has(keyOf(aim[0])) };
}

/* ---------- Paths and choke points (graph, 2026-12-12) ---------- */

/* A dangerous path: a finding whose chain goes from where untrusted content enters to where it does harm, along the
   edges of the graph. R1, R2 and R6 always; R3 and R7 only when their chain crosses at least two nodes of the graph.
   entry: items that bring the untrusted content into the first agent (when the path starts at an agent); exit: items
   that send data out (R1, R2). counted: neither experimental nor resting only on a worst case, like the level. */
export interface AttackPath { id: string; rule: string; severity: Severity; confidence: Finding['confidence']; nodes: string[];
  edges: { from: string; to: string; type: string }[]; entry: string[]; exit: string[]; counted: boolean; experimental?: true; worst_case?: true; traces?: true }
const PATH_RULES = ['R1', 'R2', 'R6'], CHAIN_RULES = ['R3', 'R7'];
export function pathsOf(res: Result): AttackPath[] {
  const nodeIds = new Set(res.graph.nodes.map(n => n.id));
  const agent = (id: string) => res.agents.find(a => a.id === id);
  const itemsWith = (id: string | null, cap: string, worst: boolean) => (agent(id ?? '')?.items ?? []).filter(i => i.caps.includes(cap as never) && (worst || !i.worst_case)).map(i => i.id);
  return res.findings.filter(f => PATH_RULES.includes(f.rule) || (CHAIN_RULES.includes(f.rule) && f.path.filter(id => nodeIds.has(id)).length >= 2)).map(f => {
    const nodes = f.path.filter(id => nodeIds.has(id));
    const edges = nodes.slice(1).flatMap((b, i) => { const a = nodes[i];
      return res.graph.edges.filter(e => (e.from === a && e.to === b) || (e.type === 'syncs' && e.from === b && e.to === a)).map(e => ({ from: e.from, to: e.to, type: e.type })); });
    const first = agent(nodes[0]), worst = !!f.worst_case;
    return { id: f.id, rule: f.rule, severity: f.severity, confidence: f.confidence, nodes, edges,
      entry: first && (worst ? first : first.known ?? first).ingress === 'direct' ? itemsWith(first.id, 'U', worst) : [],
      exit: f.rule === 'R1' || f.rule === 'R2' ? itemsWith(f.agent, 'E', worst) : [],
      counted: !f.experimental && !worst, ...(f.experimental ? { experimental: true as const } : {}), ...(worst ? { worst_case: true as const } : {}), ...(worst && f.traces?.length === f.worst_case!.length ? { traces: true as const } : {}) };
  }).sort((a, b) => SEV.indexOf(a.severity) - SEV.indexOf(b.severity) || (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : a.id < b.id ? -1 : 1));
}

/* A choke point: one change the engine can simulate, with the paths it closes or lowers, the edges of the graph it
   cuts and the level of the report after it. Computed on a copy of the snapshot, like the plan. Sorted by counted paths
   closed, then all paths closed, paths lowered, effort. */
export interface Choke { id: string; label: string; effort: Intervention['effort']; tentative: boolean; avoid: boolean; loss?: string;
  closes: string[]; lowers: string[]; counted: number; cuts: { from: string; to: string; type: string }[]; level: RiskLevel | null }
export function chokes(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, res: Result, ivs: Intervention[], opts: { threshold: RiskLevel; storeData: Record<string, string[]> }, sim = simulator(snap, catalog, rules)): Choke[] {
  const base = pathsOf(sim([]).res);
  const ekey = (e: { from: string; to: string; type: string }) => `${e.from}>${e.to}>${e.type}`;
  const out: Choke[] = [];
  for (const iv of ivs) {
    const { snap: s2, res: r2 } = sim([iv.id]);
    const after = new Map(pathsOf(r2).map(p => [p.id, p]));
    const closes = base.filter(p => !after.has(p.id)), lowers = base.filter(p => after.has(p.id) && SEV.indexOf(after.get(p.id)!.severity) > SEV.indexOf(p.severity));
    if (!closes.length && !lowers.length) continue;
    const left = new Set(r2.graph.edges.map(ekey));
    const reg = risks(s2, r2, { threshold: opts.threshold, storeData: opts.storeData, open: levelOf(r2).open.map(c => c.id), catalog });
    out.push({ id: iv.id, label: iv.label, effort: iv.effort, tentative: !!iv.tentative, avoid: !!iv.avoid, ...(iv.loss ? { loss: iv.loss } : {}),
      closes: closes.map(p => p.id), lowers: lowers.map(p => p.id), counted: closes.filter(p => p.counted).length,
      cuts: res.graph.edges.filter(e => !left.has(ekey(e))).map(e => ({ from: e.from, to: e.to, type: e.type })), level: riskLevel(reg).level });
  }
  return out.sort((a, b) => b.counted - a.counted || b.closes.length - a.closes.length || b.lowers.length - a.lowers.length
    || EFF_ORDER.indexOf(a.effort) - EFF_ORDER.indexOf(b.effort) || Number(a.avoid) - Number(b.avoid) || (a.id < b.id ? -1 : 1));
}

/* The choke points together (2026-12-12): the mitigations among them (not the removal of a tool) applied at once, the
   paths left, the level after them and the risks that keep it there. Only with two mitigations or more. */
export interface ChokesAll { ids: string[]; closes: string[]; left: string[]; level: RiskLevel | null; above: number;
  top: Pick<Risk, 'id' | 'kind' | 'agent' | 'client' | 'subject' | 'causes' | 'level' | 'above'>[] }
export function chokesAll(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, res: Result, cks: Choke[], opts: { threshold: RiskLevel; storeData: Record<string, string[]> }, sim = simulator(snap, catalog, rules)): ChokesAll | undefined {
  const ids = cks.filter(c => !c.avoid).map(c => c.id);
  if (ids.length < 2) return undefined;
  const base = pathsOf(res);
  const { snap: s2, res: r2 } = sim(ids);
  const after = new Set(pathsOf(r2).map(p => p.id));
  const reg = risks(s2, r2, { threshold: opts.threshold, storeData: opts.storeData, open: levelOf(r2).open.map(c => c.id), catalog }), lv = riskLevel(reg);
  return { ids, closes: base.filter(p => !after.has(p.id)).map(p => p.id), left: base.filter(p => after.has(p.id)).map(p => p.id), level: lv.level, above: lv.above,
    top: reg.filter(r => counts(r) && r.level === lv.level).map(r => ({ id: r.id, kind: r.kind, agent: r.agent, client: r.client, subject: r.subject, causes: r.causes, level: r.level, above: r.above })) };
}

/* ---------- 1.3: remedies checked by the engine ---------- */

/* closes: the remedy applied to a copy of the snapshot closes the cause, or leaves only what an unknown component could do;
   partial: it lowers or narrows it; none: the
   cause stays as it is (the remedy must be completed); manual: the remedy, or one of those listed, cannot be expressed as
   a change of the snapshot, the next scan checks it; applied: it is already in place, and the severity already counts it. */
export type RemedyStatus = 'closes' | 'partial' | 'none' | 'manual' | 'applied';

/* The space a finding goes through: the instruction store (R6), the folder (R9), the first space on the path (R2). */
export const spaceOf = (f: Finding, res: Result): string | undefined => {
  const isStore = (id: string) => res.graph.nodes.some(n => n.id === id && n.kind === 'store');
  return f.rule === 'R6' ? f.evidence[0] : f.rule === 'R9' ? f.path[f.path.length - 1] : f.rule === 'R2' ? f.path.find(isStore) : undefined;
};

/* The findings of a cause, what they name, and the platforms it is about. */
const involvedIn = (snap: Snapshot, res: Result, c: Result['causes'][0]) => {
  const fs = res.findings.filter(f => c.findings.includes(f.id)), ids = new Set(fs.flatMap(f => [f.agent ?? '', ...f.path, ...f.evidence]));
  return { fs, ids, clients: uniq([...res.agents.filter(a => ids.has(a.id)).map(a => a.client), ...(snap.grants ?? []).filter(g => ids.has(`grant:${g.id}`)).map(g => g.client)]) };
};
/* The remedies of its rule that fit this system and these platforms: with a patch the simulation can apply them. */
const remediesFor = (snap: Snapshot, rules: RuleSet, res: Result, c: Result['causes'][0]) => {
  const kinds = new Map(snap.clients.map(x => [x.id, x.kind])), { clients } = involvedIn(snap, res, c);
  return (rules.rules.find(r => r.id === c.rule)?.it?.fixes ?? []).filter(fx => (!fx.os || fx.os.includes(snap.host.os)) && (!fx.clients || clients.some(id => fx.clients!.includes(kinds.get(id)!))));
};
/* The remedy of a cause applied on top of base (a copy of the snapshot, possibly already changed by other remedies).
   null: the remedy cannot be expressed as a change of the snapshot. */
export function applyRemedy(base: Snapshot, snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, res: Result, c: Result['causes'][0]): Snapshot | null {
  const kinds = new Map(snap.clients.map(x => [x.id, x.kind]));
  const byEntry = new Map(catalog.map(e => [e.id, e]));
  {
    const { fs, ids, clients } = involvedIn(snap, res, c), fixes = remediesFor(snap, rules, res, c).filter(fx => fx.patch);
    if (!fixes.length) return null;
    // The whole remedy: every applicable patch, on the platforms of the cause and on its space.
    const space = spaceOf(fs[0], res);
    const spaces = space ? uniq([space, ...res.graph.edges.filter(e => e.type === 'syncs' && (e.from === space || e.to === space)).flatMap(e => [e.from, e.to])]) : [];
    // A folder without a store of its own (R9 on a folder nobody else touches) is named by its path.
    const folders = uniq([...(snap.stores ?? []).filter(s => spaces.includes(s.id)).map(s => s.location), ...spaces.filter(x => !(snap.stores ?? []).some(s => s.id === x))]);
    const ivs: string[] = [];
    const s2 = copyOf(base);
    for (const fx of fixes) {
      const targets = clients.filter(id => !fx.clients || fx.clients.includes(kinds.get(id)!));
      const pt = fx.patch!;
      for (const id of targets) {
        const cl = s2.clients.find(x => x.id === id);
        if (!cl) continue;
        if (pt.sandbox) ivs.push(`sandbox:${id}`);
        if (pt.deny) cl.permissions = { ...(cl.permissions ?? { mode: 'unknown' }), deny: uniq([...(cl.permissions?.deny ?? []), ...pt.deny]) };
        if (pt.mode === 'ask') ivs.push(`approval:${id}`);
        if (pt.revoke_space) folders.forEach(f => ivs.push(`revoke:${id}|${f}`));
        if (pt.remove_broad_allow) withoutRules(s2, cl, catalog);
        if (pt.remove_auto_approve) delete cl.auto_approved_mcp;
        if (pt.remove_skill_grants) withoutGrants(s2, cl, catalog, true);
        if (pt.remove_addresses && cl.endpoints) cl.endpoints = cl.endpoints.filter(e => !foreign(e));
        if (pt.remove_sandbox_rules) cl.sandbox = { present: false, enabled: null };
        if (pt.remove_unneeded) for (const [entry, v] of Object.entries(cl.declared_needs ?? {})) if (v === 'no') ivs.push(`item:${id}|${entry}`);
        if (pt.pin_packages) s2.mcp_servers = (s2.mcp_servers ?? []).map(m => (m.client === id && m.pinned === false ? { ...m, pinned: true } : m));
        // On the Claude account the remedy is for the routines of the cause: their own tools and connectors.
        const own = kinds.get(id) === 'claude-account' ? [...routinesOf(snap)].filter(x => ids.has(x)) : [];
        for (const x of (s2.agents ?? []).filter(y => own.includes(y.id))) { if (pt.deny) denyTools(s2, x, pt.deny); if (pt.remove_broad_allow) reviewAll(s2, x, catalog); }
        for (const a of res.agents.filter(x => x.id === id || own.includes(x.id))) for (const it of a.items) {
          const e = it.entry ? byEntry.get(it.entry) : undefined;
          if (!e || !['account-connector', 'mcp-server', 'client-feature'].includes(e.kind)) continue;
          if ((pt.remove_egress_items && it.caps.includes('E')) || (pt.remove_untrusted_items && it.caps.includes('U')) || (pt.remove_irreversible_items && it.caps.includes('A'))) ivs.push(`item:${a.id}|${it.entry}`);
        }
      }
      if (pt.remove_secret) s2.secrets = (s2.secrets ?? []).filter(x => !ids.has(x.id));
    }
    return applyInterventions(s2, uniq(ivs), catalog);
  }
}

export const remedyChecks = (snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, res: Result): Record<string, RemedyStatus> => remediesOf(snap, catalog, rules, res).status;
/* shut: the causes that the whole remedy of a cause closes, itself included. */
export function remediesOf(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, res: Result): { status: Record<string, RemedyStatus>; shut: Record<string, string[]> } {
  const out: Record<string, RemedyStatus> = {}, shut: Record<string, string[]> = {};
  // Causes of one platform often have the same remedy, so the same copy: it is analysed once.
  const done = new Map<string, Result>();
  const analysed = (s: Snapshot) => { const k = JSON.stringify(s), r = done.get(k) ?? assess(s, catalog, rules, { inner: true }); done.set(k, r); return r; };
  for (const c of res.causes) {
    const s2 = applyRemedy(snap, snap, catalog, rules, res, c);
    if (!s2) { out[c.id] = 'manual'; continue; }
    // What is left only because of what an unknown component could do is not the same cause: its certain part is closed.
    const found = new Map(analysed(s2).causes.map(x => [keyOf(x), x])), leftOf = (x: Result['causes'][0]) => { const y = found.get(keyOf(x)); return y && (counts(y) || !counts(x)) ? y : undefined; };
    const after = leftOf(c);
    if (!after) shut[c.id] = res.causes.filter(x => !leftOf(x)).map(x => x.id);
    out[c.id] = !after ? 'closes' : after.findings.length < c.findings.length || SEV.indexOf(after.severity) > SEV.indexOf(c.severity) ? 'partial' : 'none';
    // A cause resting on the worst case assumed for an unknown component: the remedy is to find out what it does
    // (a catalog entry) or to remove it, a choice of the person.
    const fs = res.findings.filter(f => c.findings.includes(f.id));
    if (out[c.id] === 'none' && (fs.every(f => f.worst_case) || remediesFor(snap, rules, res, c).some(fx => !fx.patch))) out[c.id] = 'manual';
    if (out[c.id] === 'none' && fs.every(f => f.severity !== f.base_severity)) out[c.id] = 'applied';
    // What a skill of the administrator lets run stays: only they can change it.
    if (out[c.id] === 'none' && involvedIn(snap, res, c).clients.some(id => skillGrants(snap, snap.clients.find(x => x.id === id)!, catalog, true).length)) out[c.id] = 'manual';
  }
  return { status: out, shut };
}


/* ---------- M6: weight of the data ---------- */

export type Impact = 'high' | 'low' | 'unknown';
const IMPACT_W: Record<Impact, number> = { high: 1.5, unknown: 1, low: 0.5 };
const SENSITIVE = ['personal', 'third', 'economic', 'credentials'];

/* The spaces a finding touches: those on its path or in its evidence, or, when there are none, those its component reads. */
export function storesOf(f: Finding, res: Result): string[] {
  const ids = new Set(res.graph.nodes.filter(n => n.kind === 'store').map(n => n.id));
  const on = uniq([...f.path, ...f.evidence].filter(x => ids.has(x)));
  return on.length ? on : (res.agents.find(a => a.id === f.agent)?.reads ?? []);
}

export function impact(snap: Snapshot, res: Result): { byFinding: Record<string, Impact>; byCause: Record<string, Impact>; data: Record<string, string[]> } {
  const data = Object.fromEntries((snap.stores ?? []).filter(s => s.declared?.data?.length).map(s => [s.id, s.declared!.data!]));
  const one = (f: Finding): Impact => {
    const st = storesOf(f, res);
    if (st.some(s => (data[s] ?? []).some(d => SENSITIVE.includes(d)))) return 'high';
    return st.length && st.every(s => data[s]?.length && data[s].every(d => d === 'none')) ? 'low' : 'unknown';
  };
  const byFinding = Object.fromEntries(res.findings.map(f => [f.id, one(f)]));
  const byCause = Object.fromEntries(res.causes.map(c => {
    const xs = c.findings.map(id => byFinding[id]);
    return [c.id, xs.includes('high') ? 'high' : xs.length && xs.every(x => x === 'low') ? 'low' : 'unknown'] as [string, Impact];
  }));
  return { byFinding, byCause, data };
}

/* ---------- Remediation plan: what the person decides for each action ---------- */

/* Basic treatment of the risk, by plan step (stepKey): remediated (declared: the next scan checks it), accepted, or not
   applicable (the risk is accepted too). No decision: still to decide. A decision lives as long as its step is in the
   plan: when the causes are gone, so is the step, and the decision with it. */
export type Decision = 'remediated' | 'accepted' | 'not-applicable';
export const stepKey = (s: { ids: string[] }) => s.ids.join('+');
export interface Treatment {
  decisions: Record<string, Decision>; undecided: number;
  /* The hypothetical situation: the risks left after the remediated actions, without the accepted ones. worst_case_level:
     the higher level an unknown component still in place could lead to. */
  after: { level: RiskLevel | null; tentative: boolean; above: number; count: number; worst_case_level?: RiskLevel };
  /* Risks accepted (or not applicable): never hidden, listed with their level. */
  accepted: Pick<Risk, 'id' | 'kind' | 'agent' | 'client' | 'subject' | 'causes' | 'level' | 'above'>[];
}
/* The rows of the remediation plan: every change of the plan (simulated), then one row for each open cause no change
   closes, with what the simulation says of its remedies (remedy). First the rows that act on what counts in the level
   (counts), then the others; by severity: the worst cause a row closes or lowers, critical first. A cause that the whole remedy of
   another row closes too has no row of its own. after: the rows a change needs to close what it closes together with
   them. */
export interface RemedyRow { key: string; kind: 'change' | 'cause'; ids: string[]; cause: string | null; label: string; severity: Severity;
  closes: string[]; closesAlone: string[]; closesWith: string[]; after: string[]; loss: string[]; tentative: boolean; avoid: boolean; combined: boolean; findings: number; counts: boolean; lowers: string[]; remedy?: RemedyStatus }
export function remediationRows(res: Result, steps: PlanStep[], remedies: Record<string, RemedyStatus> = {}, first: string[] = [], shut: Record<string, string[]> = {}): RemedyRow[] {
  const wanted = (r: RemedyRow) => Number(r.ids.some(id => first.includes(id)));
  const sevOf = (ids: string[]) => { const cs = res.causes.filter(c => ids.includes(c.id)), main = cs.filter(counts);
    return SEV[Math.min(SEV.length - 1, ...(main.length ? main : cs).map(c => SEV.indexOf(c.severity)))]; };
  const changes: RemedyRow[] = steps.map(s => ({ key: stepKey(s), kind: 'change', ids: s.ids, cause: null, label: s.label, severity: sevOf([...s.closes, ...s.lowers]),
    closes: s.closes, closesAlone: s.closesAlone, closesWith: s.closesWith, after: s.needs, loss: s.loss,
    tentative: s.tentative, avoid: s.avoid, combined: s.combined, findings: s.findings, counts: s.counts, lowers: s.lowers }));
  const closed = new Set(steps.flatMap(s => s.closes));
  const causes: RemedyRow[] = [], left = res.causes.filter(c => !closed.has(c.id)), more = (c: Result['causes'][0]) => (shut[c.id] ?? []).filter(id => id !== c.id && !closed.has(id));
  const reach = new Map(left.map(c => [c.id, more(c).length]));
  for (const c of [...left].sort((a, b) => Number(counts(b)) - Number(counts(a)) || SEV.indexOf(a.severity) - SEV.indexOf(b.severity) || reach.get(b.id)! - reach.get(a.id)!)) {
    if (closed.has(c.id)) continue;
    const closes = [c.id, ...more(c)];
    closes.forEach(id => closed.add(id));
    causes.push({ key: `cause:${c.id}`, kind: 'cause', ids: [], cause: c.id, label: '', severity: c.severity, closes, closesAlone: closes, closesWith: [], after: [], loss: [], tentative: c.confidence !== 'confirmed',
      avoid: false, combined: false, findings: c.findings.length, counts: counts(c), lowers: [], ...(remedies[c.id] ? { remedy: remedies[c.id] } : {}) });
  }
  const order = [...changes, ...causes];
  return order.map((r, i) => ({ r, i })).sort((a, b) => wanted(b.r) - wanted(a.r) || Number(b.r.counts) - Number(a.r.counts) || SEV.indexOf(a.r.severity) - SEV.indexOf(b.r.severity) || (a.r.kind === b.r.kind ? 0 : a.r.kind === 'change' ? -1 : 1)
    || b.r.closes.length - a.r.closes.length || a.i - b.i).map(x => x.r);
}

export function treatment(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, rows: RemedyRow[], register: Risk[], decisions: Record<string, Decision> | undefined,
  opts: { threshold: RiskLevel; storeData: Record<string, string[]>; quick?: boolean }, res?: Result): Treatment {
  const dec = Object.fromEntries(rows.map(r => [r.key, decisions?.[r.key]] as const).filter((x): x is [string, Decision] => !!x[1]));
  const pick = (ok: (d: Decision) => boolean) => rows.filter(r => dec[r.key] && ok(dec[r.key]));
  const remR = pick(d => d === 'remediated'), accR = pick(d => d !== 'remediated');
  const rem = remR.flatMap(r => r.ids), acc = accR.flatMap(r => r.ids);
  // The causes the person dealt with: those closed by the rows remediated or accepted. A remedy that can be simulated is
  // applied to the copy, and what it leaves stays open; one that cannot is trusted. What a change closes only together with
  // others is closed when they are remediated too.
  const applied = remR.filter(r => r.cause && r.remedy && r.remedy !== 'manual'), done = new Set(remR.map(r => r.key));
  const remC = new Set(remR.filter(r => !applied.includes(r)).flatMap(r => (r.after.every(k => done.has(k)) ? r.closes : r.closesAlone))), accC = new Set(accR.flatMap(r => r.closes));
  // A change can leave a cause with another key (fewer components on its path): in the copy it is a new cause, but it
  // is the same one the person dealt with. Same rule and a component in common (or none on both) count as the same.
  const orig = res?.causes ?? [];
  const origIds = new Set(orig.map(c => c.id));
  const dealt = (set: Set<string>) => (c: { id: string; rule: string; entities: string[] }) => set.has(c.id)
    || (!origIds.has(c.id) && orig.some(o => set.has(o.id) && o.rule === c.rule && (o.entities.some(e => c.entities.includes(e)) || (!o.entities.length && !c.entities.length))));
  let reg = register, accepted: Risk[] = [];
  if (remR.length || accR.length) {
    const sR = applied.reduce((s, r) => (res && applyRemedy(s, snap, catalog, rules, res, res.causes.find(c => c.id === r.cause)!)) ?? s, applyInterventions(snap, rem, catalog)), rR = assess(sR, catalog, rules, { inner: opts.quick });
    const open = rR.causes.filter(c => !dealt(remC)(c));
    reg = risks(sR, rR, { ...opts, open: open.map(c => c.id), catalog });
    const left = acc.length ? causeKeys(assess(applyInterventions(sR, acc, catalog), catalog, rules)) : causeKeys(rR);
    const gone = new Set(open.filter(c => !left.has(keyOf(c)) || dealt(accC)(c)).map(c => c.id));
    if (gone.size) accepted = reg.filter(r => r.causes.length > 0 && r.causes.every(c => gone.has(c)));
  }
  const lv = riskLevel(reg.filter(r => !accepted.includes(r)));
  return { decisions: dec, undecided: rows.length - Object.keys(dec).length,
    // A prediction that rests on an action to be confirmed is to be confirmed too.
    after: { level: lv.level, tentative: lv.tentative || remR.some(r => r.tentative), above: lv.above, count: reg.length - accepted.length, ...(lv.worst_case_level ? { worst_case_level: lv.worst_case_level } : {}) },
    accepted: accepted.map(r => ({ id: r.id, kind: r.kind, agent: r.agent, client: r.client, subject: r.subject, causes: r.causes, level: r.level, above: r.above })) };
}

/* ---------- M4, M5: previous scan, history ---------- */

/* What the next scan needs of this one: the causes (comparison, remedies), the knowledge items and the inventory (3.8). */
export interface Previous { at?: string; causes: { id: string; rule: string; key: string; severity: Severity; findings: string[]; entities?: string[] }[];
  knowledge?: PrevKnowledge[]; inventory?: string[]; versions?: { engine: string; rules: string; catalog: string; collector?: string };
  /* For each component, a short fingerprint of its configuration in the snapshot (without the answers): the next scan
     tells a change of the environment from a change of ASCESA (catalog, rules, engine). */
  fingerprints?: Record<string, string>;
  /* For each MCP server, a short fingerprint of package, version, command and address, each on its own: the next scan
     says which of them changed, without keeping the values. */
  components?: Record<string, Partial<Record<ComponentField, string>>>;
  /* For each text the agents obey, and for the commands a platform runs by itself, a short fingerprint. salt: the one they
     were made with; made with another one they say nothing. */
  texts?: Record<string, string>; salt?: string;
  risks?: { id: string; kind: string; agent: string | null; subject: string; score: number; level: string; likelihood: number; consequence: number }[] }
/* One line per scan. level: the label of files written before 0.5 (kept readable). */
export interface HistoryEntry { at: string; severity?: Severity | null; tentative?: boolean; level?: string; causes: Record<string, number>; knowledge: number | null;
  /* Level of the report from the risks, and how many risks are above the threshold (Tappa 4). */
  risk?: RiskLevel | null; above?: number;
  /* No risk found, but something was not seen: not assessable (0.7). */
  assessable?: false }

export type Change = 'new' | 'persistent' | 'worse' | 'better';
/* Causes and risks compared with the previous scan: nothing more than present before or not, and how the values moved. */
export interface Diff { byCause: Record<string, Change>; resolved: Previous['causes']; outcomes: { cause: Previous['causes'][0]; outcome: 'closed' | 'partial' | 'open' }[];
  byRisk: Record<string, Change>; risksGone: NonNullable<Previous['risks']>;
  /* The previous scan did not keep its risks (files before 0.5): nothing is said of new ones and of ones no longer present. */
  risksUnknown?: true;
  /* ASCESA itself between the two scans: same versions, changed, or unknown (a previous scan that did not record them). */
  tool?: 'same' | 'changed' | 'unknown';
  /* Where each change comes from (new, worse or better causes by id; resolved causes by their previous id): the
     configuration of a component it involves changed (environment); nothing it involves changed and ASCESA did
     (ascesa); nothing changed in either, for example the answers (other). Absent when the previous scan has no
     fingerprints. */
  origin?: Record<string, ChangeOrigin>;
  /* MCP servers present in both scans whose package, version, command or address changed (phase D, experimental): the
     same name may now run other code. Only the fields that changed, never the values. */
  components?: { id: string; fields: ComponentField[] }[];
  /* Texts the agents obey (instructions, skills, agents) and automatic commands, changed or not there before. */
  texts?: { key: string; change: 'changed' | 'new' }[] }
export type ChangeOrigin = 'environment' | 'ascesa' | 'other';
export type ComponentField = 'package' | 'version' | 'command' | 'address';

/* Fingerprint of each component: its client entry, its servers, its own definition, the folder grants of its client
   and the folders that configuration names. Configuration only: nothing that comes from the catalog or the rules. */
const h32 = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
const stable = (v: unknown): string => Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v ?? null);
export function componentPrints(snap: Snapshot): Record<string, Partial<Record<ComponentField, string>>> {
  const out: Record<string, Partial<Record<ComponentField, string>>> = {};
  for (const m of snap.mcp_servers ?? []) {
    const v: Partial<Record<ComponentField, string | undefined>> = { package: m.package, version: m.version, command: m.command, address: m.url_host };
    out[m.id] = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, h32(String(x))]));
  }
  return out;
}
/* The texts an agent obeys, and the commands a platform runs by itself, one key each: what it is, the platform and the
   file, or the event. The commands of one event are one text: which comes first says nothing. */
export type TextKind = 'instructions' | 'skill' | 'agent' | 'hook';
export interface Obeyed { key: string; kind: TextKind; client: string; name: string; path?: string; from: string; digest: string }
export function obeyed(snap: Snapshot): Obeyed[] {
  const out: Obeyed[] = [], add = (kind: TextKind, x: { client: string; path?: string; digest?: string }, name: string, from: string) => {
    if (x.digest && x.path) out.push({ key: `${kind}|${x.client}|${x.path}`, kind, client: x.client, name, path: x.path, from, digest: x.digest }); };
  for (const i of snap.instructions ?? []) add('instructions', i, i.path.split('/').pop()!, (i as { scope?: string }).scope ?? 'user');
  for (const k of snap.skills ?? []) add('skill', k, k.name, k.source ?? 'user');
  for (const a of snap.agents ?? []) add('agent', a, a.name, a.origin);
  for (const c of snap.clients) {
    const groups = new Map<string, NonNullable<typeof c.hooks>>();
    // What a skill or an agent of a file already listed runs is part of that text.
    for (const h of (c.hooks ?? []).filter(h => h.digest && !/^(?:skill|agent) /.test(h.provenance ?? ''))) { const k = ['hook', c.id, h.event, h.matcher ?? '*', h.provenance ?? h.origin].join('|'); groups.set(k, [...(groups.get(k) ?? []), h]); }
    for (const [key, hs] of groups) out.push({ key, kind: 'hook', client: c.id, name: `${hs[0].event}${hs[0].matcher ? ` (${hs[0].matcher})` : ''}`, from: hs[0].provenance ?? hs[0].origin, digest: hs.map(h => h.digest!).sort().join('+') });
  }
  return out.sort((a, b) => (a.key < b.key ? -1 : 1));
}
export const textPrints = (snap: Snapshot): Record<string, string> => Object.fromEntries(obeyed(snap).map(x => [x.key, h32(x.digest)]));
export interface Prints { fingerprints: Record<string, string>; components: ReturnType<typeof componentPrints>; texts: Record<string, string>; salt?: string }
export function fingerprints(snap: Snapshot, res?: Result): Record<string, string> {
  const out: Record<string, string> = {}, bare = <T extends object | null>(x: T): T => (x ? { ...x, digest: undefined } : x);
  for (const a of res?.agents ?? [...snap.clients.map(c => ({ id: c.id, client: c.id })), ...(snap.agents ?? [])]) {
    const c = snap.clients.find(x => x.id === a.client);
    // Of the texts, what the engine reads in them: that a text changed is said apart (obeyed).
    // Of a connector its name: that the account confirmed it is not a change of the configuration.
    const base = { client: c ? { ...c, hooks: c.hooks?.map(bare), ...(c.account_connectors ? { account_connectors: c.account_connectors.map(k => k.name) } : {}) } : null, servers: (snap.mcp_servers ?? []).filter(m => m.client === a.client),
      own: bare((snap.agents ?? []).find(x => x.id === a.id) ?? null), grants: (snap.grants ?? []).filter(g => g.client === a.client),
      texts: [...(snap.instructions ?? []), ...(snap.skills ?? [])].filter(x => x.client === a.client).map(bare) };
    // The folders named by that configuration (by path, not by what the engine derives from the catalog).
    const text = stable(base);
    out[a.id] = h32(stable({ ...base, stores: (snap.stores ?? []).filter(st => text.includes(JSON.stringify(st.location).slice(1, -1)) || text.includes(`"${st.id}"`)) }));
  }
  return out;
}

const saltOf = (snap: Snapshot) => (snap as { fingerprints?: { salt_id: string } }).fingerprints?.salt_id;
export const printsOf = (snap: Snapshot, res?: Result): Prints => ({ fingerprints: fingerprints(snap, res), components: componentPrints(snap), texts: textPrints(snap), ...(saltOf(snap) ? { salt: saltOf(snap) } : {}) });
const collectorOf = (snap?: Snapshot) => (snap as { collector?: { version?: string } } | undefined)?.collector?.version;
export const prevOf = (res: Result, at?: string, an?: Pick<Analysis, 'knowledge' | 'inventory'> & Partial<Pick<Analysis, 'risks'>>, snap?: Snapshot): Previous => ({ ...(at ? { at } : {}),
  versions: { engine: res.meta.engine_version, rules: res.meta.rules_version, catalog: res.meta.catalog_hash, ...(collectorOf(snap) ? { collector: collectorOf(snap) } : {}) },
  ...(snap ? printsOf(snap, res) : {}),
  causes: res.causes.map(c => ({ id: c.id, rule: c.rule, key: c.key, severity: c.severity, findings: c.findings, entities: c.entities })),
  ...(an ? { knowledge: an.knowledge.items.filter(i => i.belief !== undefined || i.actual !== null).map(i => ({ q: i.q, value: i.value, ...(i.belief ? { belief: i.belief } : {}), actual: i.actual })),
    inventory: Object.keys(an.inventory).sort(),
    ...(an.risks ? { risks: an.risks.map(r => ({ id: r.id, kind: r.kind, agent: r.agent, subject: r.subject, score: r.score, level: r.level, likelihood: r.likelihood.value, consequence: r.consequence.value })) } : {}) } : {}) });

export function diff(prev: Previous, res: Result, rs: Risk[] = [], prints?: Partial<Prints>, collector?: string): Diff {
  const fps = prints?.fingerprints, comps = prints?.components, texts = prints?.texts;
  const k = (c: { rule: string; key: string }) => `${c.rule}|${c.key}`;
  const before = new Map(prev.causes.map(c => [k(c), c]));
  const now = new Map(res.causes.map(c => [k(c), c]));
  const byCause: Record<string, Change> = {};
  for (const c of res.causes) {
    const p = before.get(k(c));
    byCause[c.id] = !p ? 'new' : SEV.indexOf(c.severity) < SEV.indexOf(p.severity) ? 'worse' : SEV.indexOf(c.severity) > SEV.indexOf(p.severity) || c.findings.length < p.findings.length ? 'better' : 'persistent';
  }
  const resolved = prev.causes.filter(c => !now.has(k(c)));
  // Each previous cause: no longer present, present with lower values, or still present as it was.
  const outcomes = prev.causes.map(c => {
    const n = now.get(k(c));
    return { cause: c, outcome: !n ? 'closed' as const
      : n.findings.length < c.findings.length || SEV.indexOf(n.severity) > SEV.indexOf(c.severity) ? 'partial' as const : 'open' as const };
  });
  // Risks: present before or new; if present, same, lower or higher in their values. Risks no longer present are listed.
  const pr = new Map((prev.risks ?? []).map(r => [r.id, r]));
  const byRisk: Record<string, Change> = !prev.risks ? {} : Object.fromEntries(rs.map(r => { const p = pr.get(r.id); return [r.id, !p ? 'new' : r.score > p.score ? 'worse' : r.score < p.score ? 'better' : 'persistent'] as [string, Change]; }));
  const risksGone = (prev.risks ?? []).filter(r => !rs.some(x => x.id === r.id));
  // A change of engine, rules or catalog changes the result with the same configuration: the comparison says so.
  const v = prev.versions;
  const tool = !v ? 'unknown' as const : v.engine === res.meta.engine_version && v.rules === res.meta.rules_version && v.catalog === res.meta.catalog_hash ? 'same' as const : 'changed' as const;
  // Origin of each change: a component it involves whose configuration changed (or that is new or gone) is the
  // environment; otherwise an update of ASCESA, or neither (the answers, or a part of the snapshot no component holds).
  // A collector that reads more changes every fingerprint: then the origin is not known.
  const pf = v?.collector === collector || !v ? prev.fingerprints : undefined;
  const origin: Record<string, ChangeOrigin> = {};
  if (pf && fps) {
    const of = (ents: string[] | undefined): ChangeOrigin => (ents ?? []).some(e => pf[e] === undefined || fps[e] === undefined || pf[e] !== fps[e]) ? 'environment' : tool === 'changed' ? 'ascesa' : 'other';
    for (const c of res.causes) if (byCause[c.id] !== 'persistent') origin[c.id] = of(c.entities);
    for (const c of resolved) origin[c.id] = of(c.entities);
  }
  // Servers in both scans whose package, version, command or address changed.
  const FIELDS: ComponentField[] = ['package', 'version', 'command', 'address'];
  const components = prev.components && comps ? Object.keys(comps).filter(id => prev.components![id]).sort().map(id => ({ id, fields: FIELDS.filter(f => (prev.components![id][f] ?? null) !== (comps[id][f] ?? null)) })).filter(x => x.fields.length) : undefined;
  return { byCause, resolved, outcomes, byRisk, risksGone, ...(prev.risks ? {} : { risksUnknown: true as const }), tool, ...(pf && fps ? { origin } : {}), ...(components ? { components } : {}),
    ...(prev.texts && texts && prev.salt === prints?.salt ? { texts: Object.keys(texts).filter(k => prev.texts![k] !== texts[k]).sort().map(key => ({ key, change: prev.texts![key] ? 'changed' as const : 'new' as const })) } : {}) };
}

/* ---------- Level and the whole analysis ---------- */

/* What was not seen and could hold a risk (0.7): the platforms of which only the MCP servers are read (the catalog does
   not describe their own tools), the connectors of a desktop account, the tools of the cloud account when its state was not
   collected, the settings that could not be read. With any of these, or with no platform at all, finding nothing is not "no risk": the report says
   that it cannot be assessed. A level that was found stays, as a minimum. */
export type Gap = 'servers-only' | 'connectors' | 'account';
export interface Assessed { complete: boolean; platforms: number; partial: { client: string; gap: Gap }[]; unread: { location: string; status: string }[] }
export function assessedOf(snap: Snapshot, catalog: CatalogEntry[]): Assessed {
  const described = new Set(catalog.filter(e => e.kind === 'builtin-tool' || e.kind === 'client-feature').flatMap(e => e.match.client_kinds ?? []));
  // The state of the account lists the tools of every routine; what runs in the web chat stays out of sight.
  const seen = !!snap.cloud?.routines?.complete && !(snap.agents ?? []).some(a => a.client === 'claude-account' && a.confidence !== 'possible' && a.runs_on?.includes('web-chat'));
  const gapOf = (c: Snapshot['clients'][0]): Gap | undefined => c.kind === 'claude-account' ? (seen ? undefined : 'account') : !described.has(c.kind) ? 'servers-only'
    : c.kind === 'claude-desktop' && !(c.account_connectors ?? []).length ? 'connectors' : undefined;
  const partial = snap.clients.flatMap(c => { const gap = gapOf(c); return gap ? [{ client: c.id, gap }] : []; });
  const unread = ((snap.coverage as { searched?: { location: string; status: string }[] } | undefined)?.searched ?? []).filter(x => ['unreadable', 'unparsable', 'unsupported'].includes(x.status))
    .map(x => ({ location: x.location, status: x.status }));
  const platforms = snap.clients.filter(c => c.kind !== 'claude-account' || seen).length;
  return { complete: platforms > 0 && !partial.length && !unread.length, platforms, partial, unread };
}

/* Level (D-2): the worst open confirmed cause; a worse open cause resting on uncertain elements makes it "to be confirmed".
   Accepted risks still valid are not open. Causes of experimental rules, and causes resting only on the worst case
   assumed for an unknown component, stay open but do not set the level. */
export function levelOf(res: Result) {
  const open = res.causes, counted = open.filter(counts);
  const all = SEV.find(s => counted.some(c => c.severity === s)) ?? null;
  const conf = SEV.find(s => counted.some(c => c.severity === s && c.confidence === 'confirmed')) ?? null;
  return { severity: all, confirmed: conf, tentative: !!all && all !== conf, open };
}

/* stale: the saved answers were older than the threshold and were not applied (3.8). */
/* base: the scan without the answers. The knowledge block and the questions come from it, so that answering never
   changes the questions being answered, and a declaration never confirms itself as knowledge. */
export interface Context2 { prev?: Previous; history?: HistoryEntry[]; questions?: QuestionTable; stale?: boolean; controls?: ControlSet; base?: { snap: Snapshot; res: Result };
  /* The fingerprints of this scan when the snapshot is redacted: taken before, on the real names. */
  prints?: Prints }
export interface Analysis {
  calibration: CalQuestion[]; knowledge: Knowledge; interventions: Intervention[]; plan: Plan;
  impact: ReturnType<typeof impact>; diff?: Diff; history: HistoryEntry[];
  level: ReturnType<typeof levelOf>; remedies: Record<string, RemedyStatus>;
  /* What the level leaves out: with no risk found and something missing, the report is not assessable. */
  assessed: Assessed;
  /* The questions of this scan (Tappa 3) and the elements of the environment by id. */
  questionnaire?: Questionnaire; inventory: Record<string, string>; stale?: boolean;
  /* Common controls and norms (Tappa 5). */
  compliance?: ReturnType<typeof assessControls>;
  /* Register of the risks (Tappa 4) and the level of the report that comes from it (4.5). */
  risks: Risk[]; risk: ReturnType<typeof riskLevel>; threshold: RiskLevel;
  /* The rows of the remediation plan, the decisions on them and the situation they lead to. start: the rows to begin
     with, which open the plan, and the situation if they were all applied (0.8). */
  remediation: RemedyRow[]; treatment: Treatment; start?: { keys: string[]; after: Treatment['after'] };
  /* The rows left to do, as settings to paste; what is already in place (0.9). */
  paste: Paste; defences: Defences;
  /* Risks resting on a component the user has a blind spot or a wrong belief about (4.4, option A): shown, not scored. */
  blindRisks: string[];
  /* The graph (2026-12-12): dangerous paths and the changes that close the most of them. */
  paths: AttackPath[]; chokes: Choke[]; chokes_all?: ChokesAll;
}

/* What already protects the person (0.9): only what the scan read, never what it did not find. asks: platforms, with all
   their agents, where a person confirms each action; confined: platforms whose commands run in the sandbox with a limited
   network; read_only: MCP servers a verified entry of the catalog says can only read; fixed: servers with a fixed version,
   among the ones that are packages. */
export interface Defences { asks: string[]; confined: string[]; read_only: string[]; fixed: { count: number; of: number } }
export function defencesOf(snap: Snapshot, catalog: CatalogEntry[], res: Result): Defences {
  const at = (snap as { collected_at?: string }).collected_at, entry = new Map(catalog.map(e => [e.id, e])), servers = snap.mcp_servers ?? [], packages = servers.filter(m => m.pinned !== undefined);
  const readsOnly = (id: string) => { const its = res.agents.flatMap(a => a.items).filter(i => i.id === id); return its.length > 0 && its.every(i => i.entry && !i.worst_case && entryState(entry.get(i.entry)!, at) === 'verified' && !i.caps.some(c => c === 'W' || c === 'A' || c === 'E')); };
  return { asks: res.agents.filter(a => !a.parent && [a, ...res.agents.filter(x => x.parent === a.id)].every(x => x.approval.status === 'yes')).map(a => a.id).sort(),
    confined: snap.clients.filter(c => networkRestricted(snap.host.os, c)).map(c => c.id).sort(), read_only: servers.filter(m => readsOnly(m.id)).map(m => m.id).sort(), fixed: { count: packages.filter(m => m.pinned).length, of: packages.length } };
}

/* How many actions to begin with, and among how many rows of the plan they are looked for. */
const START = 3, AMONG = 6;
/* Where to begin: the three rows that together lower the level the most, then the risks above the threshold; at the same
   result, the ones that take away fewer tools, then the ones that leave fewer risks. Every group of three is tried among
   the first rows that act on the risks of that level or above the threshold, with the rows they need. An access the person
   said is no longer needed is always one of them. A row that adds nothing to the others is left out, unless it is a
   mitigation. A remedy already in place, or that changes nothing, leaves only a decision: it is listed when there is
   nothing else to do, like what does not count in the level. */
function whereToBegin(rows: RemedyRow[], said: string[], register: Risk[], situation: (rs: RemedyRow[], quick: boolean) => Treatment['after']): { keys: string[]; after: Treatment['after'] } | undefined {
  const wanted = (r: RemedyRow) => r.ids.some(id => said.includes(id)), main = rows.filter(r => r.counts || wanted(r)), todo = main.filter(r => r.remedy !== 'applied' && r.remedy !== 'none');
  if (!todo.length) { const left = (main.length ? main : rows).slice(0, START); return left.length ? { keys: left.map(r => r.key), after: situation(left, false) } : undefined; }
  const { level } = riskLevel(register), high = new Set(register.filter(r => counts(r) && (r.above || r.level === level)).flatMap(r => r.causes));
  const direct = todo.filter(r => wanted(r) || [...r.closes, ...r.lowers].some(id => high.has(id))), helped = new Set(direct.flatMap(r => [r.key, ...r.after]));
  const useful = todo.filter(r => helped.has(r.key)), chosen = new Set(useful.length < START ? [...useful, ...todo.filter(r => !useful.includes(r))].slice(0, START) : useful.slice(0, AMONG)), pool = todo.filter(r => chosen.has(r));
  const value = (rs: RemedyRow[]) => { const a = situation(rs, true); return (a.level ? LEVELS.indexOf(a.level) + 1 : 0) * 1e8 + a.above * 1e5 + rs.filter(r => r.avoid).length * 1e4 + a.count; };
  const groups = pool.length <= START ? [pool] : pool.flatMap((a, x) => pool.slice(x + 1).flatMap((b, y) => pool.slice(x + y + 2).map(c => [a, b, c])));
  const must = pool.filter(wanted).slice(0, START), fit = groups.filter(g => must.every(r => g.includes(r)));
  let best = fit[0], low = value(best);
  for (const g of fit.slice(1)) { const v = value(g); if (v < low) { best = g; low = v; } }
  for (const r of [...best].reverse()) if (best.length > 1 && !wanted(r) && !(r.kind === 'change' && !r.avoid)) { const less = best.filter(x => x !== r); if (value(less) <= low) best = less; }
  return { keys: best.map(r => r.key), after: situation(best, false) };
}
/* The causes to close to lower the level: of every risk that counts at that level, the first being the one that sets it,
   the causes that open the scenario, the most severe first and confirmed first. The weaknesses of the platform only add to
   a risk; they are the ones to close when it is made of them alone. */
export function levelCauses(res: Result, rs: Risk[]): string[] {
  const { level, cause } = riskLevel(rs), of = (id: string) => res.causes.find(c => c.id === id)!;
  const top = rs.filter(r => r.level === level && counts(r));
  return [...new Set((cause ? [cause, ...top] : []).flatMap(r => { const opening = r.causes.filter(id => SCENARIO[of(id).rule]);
    return (opening.length ? opening : r.causes).map(of).sort((a, b) => SEV.indexOf(a.severity) - SEV.indexOf(b.severity) || Number(b.confidence === 'confirmed') - Number(a.confidence === 'confirmed')).map(c => c.id); }))];
}
/* snap is the snapshot with the answers applied, res its result. */
export function analyse(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet, res: Result, answers: Answers | undefined, ctx: Context2 = {}): Analysis {
  const at = (snap as { collected_at?: string }).collected_at;
  const qb = ctx.base ?? { snap, res };
  const calibration_ = calibration(qb.snap, qb.res, catalog);
  const ivs = interventions(snap, res, catalog);
  const inventory = inventoryOf(qb.snap);
  const level = levelOf(res), assessed = assessedOf(snap, catalog), know = knowledge(calibration_, answers, ctx.prev, inventory);
  if (answers?.context?.personal_data === 'no') {
    const files = uniq([...(qb.snap.instructions ?? []), ...(qb.snap.skills ?? []), ...(qb.snap.agents ?? [])]
      .filter(x => (x.signals ?? []).includes('personal-data')).map(x => x.path ?? x.id)).sort();
    if (files.length) know.hints = [{ kind: 'personal-data', files }];
  }
  // The knowledge block comes from the inventory: one table question per kind of fact, present even with no findings.
  // Risks: threshold from the answers (default medium), data of the spaces and owners declared.
  const threshold: RiskLevel = answers?.risk_threshold ?? 'medium';
  const storeData = Object.fromEntries((snap.stores ?? []).filter(st => st.declared?.data?.length).map(st => [st.id, st.declared!.data!]));
  const register = risks(snap, res, { threshold, storeData, open: level.open.map(c => c.id), catalog }), overall = riskLevel(register);
  const blocks: KnowledgeBlock[] = calibration_.map(q => ({ id: q.id, text: q.text, help: q.help, options: q.options,
    trigger: q.id === 'connectors' ? q.options.map(o => o[0]).filter(v => qb.snap.clients.some(c => (c.account_connectors ?? []).some(k => k.name.replace(/^claude\.ai /, '') === v))) : q.options.map(o => o[0]) }));
  // The trend always includes this scan, counted with the same rule as level and bar (1.7).
  const now: HistoryEntry = { at: at ?? '', severity: level.severity, tentative: level.tentative,
    causes: Object.fromEntries(SEV.map(sv => [sv, level.open.filter(c => c.severity === sv).length])), knowledge: know.score,
    risk: overall.level, above: overall.above, ...(!overall.level && !assessed.complete ? { assessable: false as const } : {}) };
  const said = unneededGrants(snap), sim = simulator(snap, catalog, rules), pl = plan(snap, catalog, rules, res, ivs, new Set(), 8, sim, said, levelCauses(res, register)), { status: remedies, shut } = remediesOf(snap, catalog, rules, res), rows = remediationRows(res, pl.steps, remedies, said, shut);
  const start = whereToBegin(rows, said, register, (rs, quick) => treatment(snap, catalog, rules, rows, register, Object.fromEntries(rs.map(r => [r.key, 'remediated' as const])), { threshold, storeData, quick }, res).after);
  // The plan opens with them: the summary and the plan give the same first actions.
  const order = [...rows.filter(r => start?.keys.includes(r.key)), ...rows.filter(r => !start?.keys.includes(r.key))];
  const treated = treatment(snap, catalog, rules, order, register, answers?.treatment, { threshold, storeData }, res), kindOf = new Map(snap.clients.map(c => [c.id, c.kind]));
  const fixesOf = (id: string) => { const c = res.causes.find(x => x.id === id)!, { clients } = involvedIn(snap, res, c);
    return remediesFor(snap, rules, res, c).map(fx => ({ patch: fx.patch, clients: clients.filter(x => !fx.clients || fx.clients.includes(kindOf.get(x)!)) })); };
  const cks = chokes(snap, catalog, rules, res, ivs, { threshold, storeData }, sim), cksAll = chokesAll(snap, catalog, rules, res, cks, { threshold, storeData }, sim);
  return {
    calibration: calibration_, knowledge: know, interventions: ivs,
    plan: pl, remediation: order, treatment: treated, ...(start ? { start } : {}), paste: pasteOf(snap, catalog, order, treated.decisions, fixesOf), defences: defencesOf(snap, catalog, res), impact: impact(snap, res), ...(ctx.prev ? { diff: diff(ctx.prev, res, register, ctx.prints ?? printsOf(qb.snap, qb.res), collectorOf(qb.snap)) } : {}),
    history: [...(ctx.history ?? []).filter(h => h.at !== now.at), now], level, assessed, remedies, inventory,
    ...(ctx.questions ? { questionnaire: questionnaire(qb.snap, qb.res, ctx.questions, answers, blocks, ctx.prev?.inventory, ctx.controls ? (off, profile) => controlQuestions(ctx.controls!, off, profile) : undefined) } : {}),
    ...(ctx.controls ? { compliance: assessControls(snap, res, ctx.controls, rules, answers, contextOf(answers, snap)) } : {}), ...(ctx.stale ? { stale: true } : {}),
    paths: pathsOf(res), chokes: cks, ...(cksAll ? { chokes_all: cksAll } : {}),
    risks: register, risk: overall, threshold, blindRisks: register.filter(r => know.items.some(i => (i.state === 'blind' || i.state === 'wrong') && (i.value === r.agent || i.value === r.client))).map(r => r.id),
  };
}
