/* Inventory tab (NIST CSF 2.0 Identify): what was found, by category, with its state.
   States say how sure we are: found, configured but not active, trace only, unclassified, possible.
   The "declared" column comes with the questionnaire (discrepancies: declared not found, found not declared). */
import { accessUse } from '../engine/engine.ts';
import type { AccessUse, Result } from '../engine/engine.ts';
import { L, spaceName, words } from '../engine/lang.ts';
import { ADDRESS_IT, addressFrom, CLIENT_IT, detailIt, esc, GRANTEE_IT, PLACE_IT, STORE_IT, writersIt } from './glossary.ts';

type R = Record<string, unknown>;
const arr = (v: unknown) => (Array.isArray(v) ? v as R[] : []);
const STATE = words<Record<string, [string, string]>>({
  found: ['rilevato', 'ok'], inactive: ['configurato, non attivo', 'med'], trace: ['solo traccia', 'med'],
  unclassified: ['non classificato', 'high'], possible: ['possibile, da confermare', 'med'], active: ['permesso presente', 'high'],
  declared: ['conosciuto (dalle risposte)', 'known'], left: ['permesso rimasto', 'med'],
}, {
  found: ['detected', 'ok'], inactive: ['configured, not active', 'med'], trace: ['trace only', 'med'],
  unclassified: ['not classified', 'high'], possible: ['possible, to be confirmed', 'med'], active: ['permission present', 'high'],
  declared: ['declared (from the answers)', 'known'], left: ['permission left behind', 'med'],
});
const RUNS = words<Record<string, string>>({ local: 'su questo PC', 'cloud-routine': 'routine cloud', 'web-chat': 'skill nella chat web' }, { local: 'on this computer', 'cloud-routine': 'cloud routine', 'web-chat': 'skill in the web chat' });

interface Row { item: string; detail: string; state: keyof typeof STATE; platform?: boolean }

export function inventory(snap: R, res: Result): string {
  const name = new Map(res.graph.nodes.map(n => [n.id, n.label]));
  const unclassified = new Set(res.agents.flatMap(a => a.items.filter(i => !i.entry).map(i => i.name)));
  const clients = arr(snap.clients);
  // Product and version of a platform (1.8).
  const product = (id: string) => { const c = clients.find(x => x.id === id); return `${L('piattaforma', 'platform')}${c ? ` ${String(CLIENT_IT[String(c.kind)] ?? c.kind)}${c.version ? ' ' + String(c.version) : ''}` : ''}`; };

  const useOf = (g: R) => accessUse(clients as never, g as never);

  const agents: Row[] = [
    ...res.agents.map(a => ({ item: a.name, state: 'found' as const, platform: !a.parent,
      detail: [a.parent ? `${L('su', 'on')} ${name.get(a.parent) ?? a.parent}` : product(a.client), a.runs_on.filter(r => r !== 'local' || a.parent).map(r => RUNS[r]).join(', ')].filter(Boolean).join(' · ') })),
    // What the answers add about an agent is a row of its own, so detected and known stay apart.
    ...res.agents.flatMap(a => a.items.filter(i => i.entry === 'declared').map(i => ({ item: a.name, detail: i.name.replace(L(/^dichiarato: /, /^declared: /), ''), state: 'declared' as const }))),
    ...res.possible_agents.map(p => ({ item: p.name, detail: p.path, state: 'possible' as const })),
  ];
  const software: Row[] = [
    ...arr(snap.mcp_servers).map(m => ({ item: String(m.name), state: (unclassified.has(String(m.name)) ? 'unclassified' : 'found') as Row['state'],
      detail: [name.get(String(m.client)) ?? m.client, m.package ?? m.url_host ?? m.command, m.provenance].filter(Boolean).join(' · ') })),
    ...arr(snap.skills).map(k => ({ item: `skill ${k.name}`, detail: [name.get(String(k.client)) ?? k.client, k.source, k.provenance].filter(Boolean).join(' · '), state: 'found' as const })),
    ...clients.flatMap(c => arr(c.hooks).map(h => ({ item: `hook ${h.event}`, detail: [name.get(String(c.id)) ?? c.id, h.command, h.script, h.provenance ?? h.origin].filter(Boolean).join(' · '), state: 'found' as const }))),
    ...clients.flatMap(c => Object.entries((c.features ?? {}) as R).filter(([, v]) => v === true).map(([f]) => ({ item: f.replace(/_/g, ' '), detail: L(`funzione della piattaforma ${name.get(String(c.id)) ?? c.id}`, `feature of the platform ${name.get(String(c.id)) ?? c.id}`), state: 'found' as const }))),
  ];
  const external: Row[] = [
    ...clients.flatMap(c => arr(c.account_connectors).map(k => ({ item: String(k.name), detail: L(`connettore dell’account, visto da ${name.get(String(c.id)) ?? c.id}`, `account connector, seen from ${name.get(String(c.id)) ?? c.id}`),
      state: (k.evidence === 'trace' ? 'trace' : k.evidence === 'declared' ? 'declared' : 'found') as Row['state'] }))),
    ...clients.flatMap(c => arr(c.endpoints).map(e => ({ item: String(e.host), detail: `${ADDRESS_IT[String(e.kind)] ?? e.kind} ${L('di', 'of')} ${name.get(String(c.id)) ?? c.id} · ${PLACE_IT[String(e.place)] ?? e.place} · ${addressFrom(e as never)}`, state: 'found' as const }))),
    ...arr(snap.grants).filter(g => (g.grantee as R).kind === 'other').map(g => ({ item: L('altri scrittori', 'other writers'), detail: `${writersIt(String((g.grantee as R).ref))} ${L('scrivono in', 'write in')} ${(g.folders as string[]).join(', ')}`, state: 'declared' as const })),
    // Sessions and routines with the same kind, the same folders and the same state: one row, with their references.
    ...[...arr(snap.grants).filter(g => (g.grantee as R).kind !== 'other').reduce((m, g) => { const k = `${(g.grantee as R).kind}|${useOf(g)}|${(g.folders as string[]).join(', ')}`; m.set(k, [...(m.get(k) ?? []), g]); return m; }, new Map<string, R[]>()).values()]
      .map(gs => { const kind = String((gs[0].grantee as R).kind), lab = GRANTEE_IT[kind] ?? [kind, kind];
        const use = useOf(gs[0]), refs = gs.length > 1 ? ` (${gs.map(g => (g.grantee as R).ref).join(', ')})` : '', on = (gs[0].folders as string[]).join(', '), byAccount = (gs[0].grantee as R).state === 'active';
        const NOW: Record<AccessUse, string> = L({ trace: '; se sia ancora usato non si vede dal PC', left: '; l’account dice che oggi non lo usa nessuno', said: '; hai indicato che serve ancora', seen: byAccount ? '; l’account dice che è in uso' : '' },
          { trace: '; whether it is still used cannot be seen from the computer', left: '; the account says that nobody uses it today', said: '; you said it is still needed', seen: byAccount ? '; the account says it is in use' : '' });
        return { item: gs.length === 1 ? `${lab[0]} ${(gs[0].grantee as R).ref}` : `${gs.length} ${lab[1]}`, detail: L(`${on ? `il permesso consente di lavorare su ${on}` : 'il permesso non dice su quali cartelle'}${NOW[use]}${refs}`, `${on ? `the permission lets them work on ${on}` : 'the permission does not say on which folders'}${NOW[use]}${refs}`), state: (use === 'left' ? 'left' : use === 'trace' ? 'trace' : 'active') as Row['state'] }; }),
  ];
  const touched = (id: string) => new Set(res.graph.edges.filter(e => (e.from === id || e.to === id) && e.type !== 'egress').map(e => (e.from === id ? e.to : e.from))).size;
  const data: Row[] = arr(snap.stores).map(s => ({ item: spaceName(s as never),
    detail: [s.location, s.kind === 'git-repo' ? `repository${arr(s.remotes).length || (s.remotes as string[] | undefined)?.length ? L(', sincronizzato con ', ', in sync with ') + (s.remotes as string[]).join(', ') : ''}` : (STORE_IT[String(s.kind)] ?? STORE_IT.other)[0],
      (s.declared as R | undefined)?.visibility ? L(`repository remoto ${(s.declared as R).visibility === 'public' ? 'pubblico' : 'privato'} (dichiarato da te)`, `remote repository ${(s.declared as R).visibility === 'public' ? 'public' : 'private'} (declared by you)`) : '',
      touched(String(s.id)) > 1 ? L(`usata da ${touched(String(s.id))} agenti o accessi`, `used by ${touched(String(s.id))} agents or grants`) : ''].filter(Boolean).join(' · '), state: 'found' as const }));
  const identity: Row[] = [
    ...arr(snap.identities).map(i => ({ item: detailIt(String(i.label ?? i.id)), detail: i.kind === 'web-account' ? L('account web (impronta, non l’indirizzo)', 'web account (fingerprint, not the address)') : i.kind === 'local-user' ? L('Utente locale (nome non registrato)', 'Local user (name not recorded)') : L('account di servizio', 'service account'), state: 'found' as const })),
    ...arr(snap.secrets).map(s => ({ item: String(s.name), detail: [s.kind === 'env' || s.kind === 'header' ? L('credenziale di un server MCP', 'credential of an MCP server') : s.kind === 'arg' ? L('credenziale nel comando di avvio di un server MCP', 'credential in the start command of an MCP server') : s.kind === 'permission-rule' ? L('credenziale dentro una regola di permesso', 'credential inside a permission rule') : s.kind === 'file' ? L('archivio di credenziali o sessioni', 'store of credentials or sessions') : L('variabile delle impostazioni', 'variable in the settings'), s.file].filter(Boolean).join(' · ') + L(' · valore non conservato', ' · value not kept'), state: 'found' as const })),
  ];
  const cov = (snap.coverage as R) ?? {};
  const lifecycle: Row[] = [
    ...clients.filter(c => (c.sandbox as R | undefined)?.present && (c.sandbox as R).enabled === false).map(c => ({ item: L(`sandbox di ${name.get(String(c.id)) ?? c.id}`, `sandbox of ${name.get(String(c.id)) ?? c.id}`), detail: L('regole scritte ma sandbox spenta', 'rules written, but the sandbox is off'), state: 'inactive' as const })),
    ...arr(cov.searched).filter(x => x.status === 'skipped').map(x => ({ item: detailIt(String(x.detail ?? x.location)), detail: String(x.location), state: 'inactive' as const })),
  ];

  const sections: [string, string, string, Row[]][] = [
    ['ID.AM-02', L('Piattaforme', 'Platforms'), L('Software e account che eseguono gli agenti.', 'Software and accounts that run the agents.'), agents.filter(r => r.platform)],
    ['ID.AM-02', L('Agenti', 'Agents'), L('Sotto-agenti, skill, routine e ruoli definiti nelle istruzioni, e dove girano.', 'Sub-agents, skills, routines and roles defined in the instructions, and where they run.'), agents.filter(r => !r.platform)],
    ['ID.AM-02', L('Software e servizi usati dagli agenti', 'Software and services used by the agents'), L('Server MCP, skill, comandi automatici, funzioni del client.', 'MCP servers, skills, automatic commands, features of the client.'), software],
    ['ID.AM-04', L('Servizi esterni e accessi dal cloud', 'Outside services and access from the cloud'), L('Connettori degli account e accessi concessi a sessioni e routine.', 'Account connectors and access given to sessions and routines.'), external],
    ['ID.AM-07', L('Dati: spazi', 'Data: spaces'), L('Cartelle, repository e database che i componenti leggono o scrivono.', 'Folders, repositories and databases that the components read or write.'), data],
    ['PR.AA-01', L('Identità e credenziali', 'Identities and credentials'), L('Account usati e credenziali raggiungibili (solo il nome).', 'Accounts used and credentials within reach (the name only).'), identity],
    ['ID.AM-08', L('Configurato ma non attivo', 'Configured but not active'), L('Elementi presenti nei file ma spenti o non approvati: non proteggono e non espongono, ma possono confondere.', 'Elements present in the files but turned off or not approved: they neither protect nor expose, but they can confuse.'), lifecycle],
  ];
  const chip = (s: Row['state']) => `<span class="chip ${STATE[s][1]}">${STATE[s][0]}</span>`;
  const total = sections.reduce((n, s) => n + s[3].length, 0);
  const knownN = sections.reduce((n, s) => n + s[3].filter(r => r.state === 'declared').length, 0);
  return `
<p class="lead">${L(`Cosa abbiamo trovato, per categoria. ${total - knownN} elementi <b>rilevati</b> dalla configurazione${knownN ? `, ${knownN} <b>conosciuti</b> dalle tue risposte` : ''}. Lo stato dice quanto ne siamo sicuri.`, `What we found, by category. ${total - knownN} elements <b>detected</b> in the configuration${knownN ? `, ${knownN} <b>declared</b> in your answers` : ''}. The state says how sure we are.`)}</p>
<div class="facts">${sections.slice(0, 6).map(([, t, , rows]) => `<div><b>${rows.length}</b><span>${esc(t.toLowerCase())}</span></div>`).join('')}</div>
${sections.filter(s => s[3].length).map(([, title, lead, rows]) => `
<section><h2>${esc(title)}</h2><p class="small">${esc(lead)}</p>
<div class="tablewrap"><table class="inv"><thead><tr>${L('<th>Elemento</th><th>Dove e cosa</th><th>Stato</th>', '<th>Element</th><th>Where and what</th><th>State</th>')}</tr></thead><tbody>
${rows.map(r => `<tr><td><b>${esc(r.item)}</b></td><td class="small">${esc(r.detail)}</td><td>${chip(r.state)}</td></tr>`).join('')}
</tbody></table></div></section>`).join('')}`;
}
