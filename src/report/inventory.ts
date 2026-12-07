/* Inventory tab (NIST CSF 2.0 Identify): what was found, by category, with its state.
   States say how sure we are: found, configured but not active, trace only, unclassified, possible.
   The "declared" column comes with the questionnaire (discrepancies: declared not found, found not declared). */
import type { Result } from '../engine/engine.ts';
import { detailIt, GRANTEE_IT, STORE_IT } from './glossary.ts';

type R = Record<string, unknown>;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const arr = (v: unknown) => (Array.isArray(v) ? v as R[] : []);
const STATE: Record<string, [string, string]> = {
  found: ['rilevato', 'ok'], inactive: ['configurato, non attivo', 'med'], trace: ['solo traccia', 'med'],
  unclassified: ['non classificato', 'high'], possible: ['possibile, da confermare', 'med'], active: ['permesso presente', 'high'],
  declared: ['conosciuto (dalle risposte)', 'known'],
};
const PRODUCT: Record<string, string> = { 'claude-code': 'Claude Code', 'claude-desktop': 'Claude Desktop', 'claude-account': 'Account Claude', vscode: 'VS Code', cursor: 'Cursor', windsurf: 'Windsurf', 'gemini-cli': 'Gemini CLI', 'lm-studio': 'LM Studio' };
const RUNS: Record<string, string> = { local: 'su questo PC', 'cloud-routine': 'routine cloud', 'web-chat': 'skill nella chat web' };

interface Row { item: string; detail: string; state: keyof typeof STATE; platform?: boolean }

export function inventory(snap: R, res: Result): string {
  const name = new Map(res.graph.nodes.map(n => [n.id, n.label]));
  const unclassified = new Set(res.agents.flatMap(a => a.items.filter(i => !i.entry).map(i => i.name)));
  const clients = arr(snap.clients);
  // Product and version of a platform (1.8).
  const product = (id: string) => { const c = clients.find(x => x.id === id); return c ? `piattaforma ${String(PRODUCT[String(c.kind)] ?? c.kind)}${c.version ? ' ' + String(c.version) : ''}` : 'piattaforma'; };

  const agents: Row[] = [
    ...res.agents.map(a => ({ item: a.name, state: 'found' as const, platform: !a.parent,
      detail: [a.parent ? `su ${name.get(a.parent) ?? a.parent}` : product(a.client), a.runs_on.filter(r => r !== 'local' || a.parent).map(r => RUNS[r]).join(', ')].filter(Boolean).join(' · ') })),
    // What the answers add about an agent is a row of its own, so detected and known stay apart.
    ...res.agents.flatMap(a => a.items.filter(i => i.entry === 'declared').map(i => ({ item: a.name, detail: i.name.replace(/^dichiarato: /, ''), state: 'declared' as const }))),
    ...res.possible_agents.map(p => ({ item: p.name, detail: p.path, state: 'possible' as const })),
  ];
  const software: Row[] = [
    ...arr(snap.mcp_servers).map(m => ({ item: String(m.name), state: (unclassified.has(String(m.name)) ? 'unclassified' : 'found') as Row['state'],
      detail: [name.get(String(m.client)) ?? m.client, m.package ?? m.url_host ?? m.command, m.provenance].filter(Boolean).join(' · ') })),
    ...arr(snap.skills).map(k => ({ item: `skill ${k.name}`, detail: [name.get(String(k.client)) ?? k.client, k.source, k.provenance].filter(Boolean).join(' · '), state: 'found' as const })),
    ...clients.flatMap(c => arr(c.hooks).map(h => ({ item: `hook ${h.event}`, detail: [name.get(String(c.id)) ?? c.id, h.command, h.script, h.provenance ?? h.origin].filter(Boolean).join(' · '), state: 'found' as const }))),
    ...clients.flatMap(c => Object.entries((c.features ?? {}) as R).filter(([, v]) => v === true).map(([f]) => ({ item: f.replace(/_/g, ' '), detail: `funzione della piattaforma ${name.get(String(c.id)) ?? c.id}`, state: 'found' as const }))),
  ];
  const external: Row[] = [
    ...clients.flatMap(c => arr(c.account_connectors).map(k => ({ item: String(k.name), detail: `connettore dell’account, visto da ${name.get(String(c.id)) ?? c.id}`,
      state: (k.evidence === 'trace' ? 'trace' : k.evidence === 'declared' ? 'declared' : 'found') as Row['state'] }))),
    ...arr(snap.grants).filter(g => (g.grantee as R).kind === 'other').map(g => ({ item: 'altri scrittori', detail: `${String((g.grantee as R).ref).replace(/^declared: /, '').replace('people', 'altre persone').replace('cloud', 'routine o automazioni nel cloud')} scrivono in ${(g.folders as string[]).join(', ')}`, state: 'declared' as const })),
    // Sessions and routines with the same kind and the same folders: one row, with their references.
    ...[...arr(snap.grants).filter(g => (g.grantee as R).kind !== 'other').reduce((m, g) => { const k = `${(g.grantee as R).kind}|${(g.folders as string[]).join(', ')}`; m.set(k, [...(m.get(k) ?? []), g]); return m; }, new Map<string, R[]>()).values()]
      .map(gs => { const kind = String((gs[0].grantee as R).kind), lab = GRANTEE_IT[kind] ?? [kind, kind];
        return { item: gs.length === 1 ? `${lab[0]} ${(gs[0].grantee as R).ref}` : `${gs.length} ${lab[1]}`, detail: `il permesso consente di lavorare su ${(gs[0].folders as string[]).join(', ')}; se sia ancora usato non si vede dal PC${gs.length > 1 ? ` (${gs.map(g => (g.grantee as R).ref).join(', ')})` : ''}`, state: 'active' as const }; }),
  ];
  const touched = (id: string) => new Set(res.graph.edges.filter(e => (e.from === id || e.to === id) && e.type !== 'egress').map(e => (e.from === id ? e.to : e.from))).size;
  const data: Row[] = arr(snap.stores).map(s => ({ item: String(s.label ?? s.location),
    detail: [s.location, s.kind === 'git-repo' ? `repository${arr(s.remotes).length || (s.remotes as string[] | undefined)?.length ? ', sincronizzato con ' + (s.remotes as string[]).join(', ') : ''}` : (STORE_IT[String(s.kind)] ?? STORE_IT.other)[0],
      touched(String(s.id)) > 1 ? `usata da ${touched(String(s.id))} agenti o accessi` : ''].filter(Boolean).join(' · '), state: 'found' as const }));
  const identity: Row[] = [
    ...arr(snap.identities).map(i => ({ item: detailIt(String(i.label ?? i.id)), detail: i.kind === 'web-account' ? 'account web (impronta, non l’indirizzo)' : i.kind === 'local-user' ? 'Utente locale (nome non registrato)' : 'account di servizio', state: 'found' as const })),
    ...arr(snap.secrets).map(s => ({ item: String(s.name), detail: [s.kind === 'env' || s.kind === 'header' ? 'credenziale di un server MCP' : s.kind === 'arg' ? 'credenziale nel comando di avvio di un server MCP' : s.kind === 'file' ? 'archivio di credenziali o sessioni' : 'variabile delle impostazioni', s.file].filter(Boolean).join(' · ') + ' · valore non letto', state: 'found' as const })),
  ];
  const cov = (snap.coverage as R) ?? {};
  const lifecycle: Row[] = [
    ...clients.filter(c => (c.sandbox as R | undefined)?.present && (c.sandbox as R).enabled === false).map(c => ({ item: `sandbox di ${name.get(String(c.id)) ?? c.id}`, detail: 'regole scritte ma sandbox spenta', state: 'inactive' as const })),
    ...arr(cov.searched).filter(x => x.status === 'skipped').map(x => ({ item: detailIt(String(x.detail ?? x.location)), detail: String(x.location), state: 'inactive' as const })),
  ];

  const sections: [string, string, string, Row[]][] = [
    ['ID.AM-02', 'Piattaforme', 'Software e account che eseguono gli agenti.', agents.filter(r => r.platform)],
    ['ID.AM-02', 'Agenti', 'Sotto-agenti, skill, routine e ruoli definiti nelle istruzioni, e dove girano.', agents.filter(r => !r.platform)],
    ['ID.AM-02', 'Software e servizi usati dagli agenti', 'Server MCP, skill, comandi automatici, funzioni del client.', software],
    ['ID.AM-04', 'Servizi esterni e accessi dal cloud', 'Connettori degli account e accessi concessi a sessioni e routine.', external],
    ['ID.AM-07', 'Dati: spazi', 'Cartelle, repository e database che i componenti leggono o scrivono.', data],
    ['PR.AA-01', 'Identità e credenziali', 'Account usati e credenziali raggiungibili (solo il nome).', identity],
    ['ID.AM-08', 'Configurato ma non attivo', 'Elementi presenti nei file ma spenti o non approvati: non proteggono e non espongono, ma possono confondere.', lifecycle],
  ];
  const chip = (s: Row['state']) => `<span class="chip ${STATE[s][1]}">${STATE[s][0]}</span>`;
  const total = sections.reduce((n, s) => n + s[3].length, 0);
  const knownN = sections.reduce((n, s) => n + s[3].filter(r => r.state === 'declared').length, 0);
  return `
<p class="lead">Cosa abbiamo trovato, per categoria del NIST CSF 2.0: inventario (Identify, ID.AM) e identità e credenziali (Protect, PR.AA). ${total - knownN} elementi <b>rilevati</b> dalla configurazione${knownN ? `, ${knownN} <b>conosciuti</b> dalle tue risposte` : ''}. Lo stato dice quanto ne siamo sicuri.</p>
<div class="facts">${sections.slice(0, 6).map(([, t, , rows]) => `<div><b>${rows.length}</b><span>${esc(t.toLowerCase())}</span></div>`).join('')}</div>
${sections.filter(s => s[3].length).map(([ref, title, lead, rows]) => `
<section><h2>${esc(title)} <span class="small">${esc(ref)}</span></h2><p class="small">${esc(lead)}</p>
<div class="tablewrap"><table class="inv"><thead><tr><th>Elemento</th><th>Dove e cosa</th><th>Stato</th></tr></thead><tbody>
${rows.map(r => `<tr><td><b>${esc(r.item)}</b></td><td class="small">${esc(r.detail)}</td><td>${chip(r.state)}</td></tr>`).join('')}
</tbody></table></div></section>`).join('')}`;
}
