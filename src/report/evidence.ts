/* What the scan read that makes each finding, in the words of the report: files, keys, names. One sentence for each rule. */
import { accessUse, foreign } from '../engine/engine.ts';
import type { Finding } from '../engine/engine.ts';
import { L, list, plural, words } from '../engine/lang.ts';
import { archive, esc, GRANTEE_IT, prepA } from './glossary.ts';
import { inRoutine } from './scope.ts';
import { ORIGIN_IT, uniqS } from './view.ts';
import type { Agent, View } from './view.ts';

/* Configuration keys of the folder grants, by kind of grantee (Claude Desktop). */
const GRANT_KEY: Record<string, string> = { 'remote-session': 'preferences.remoteSessionFolderGrants', routine: 'preferences.routineFolderGrants' };
/* Where what passes in the sessions goes (Client.endpoints). */
export const SENT_IT = words<Record<string, string>>({ model: 'Il modello risponde da', telemetry: 'La telemetria, con il testo delle richieste, va a', events: 'Un hook manda gli eventi della sessione a' },
  { model: 'The model answers from', telemetry: 'The telemetry, with the text of the requests, goes to', events: 'A hook sends the events of the session to' });
/* The event of an automatic command: the name of the platform, except the one that is ours. */
export const eventName = (e: string) => (e === 'SkillLoad' ? L('Caricamento di una skill', 'Loading of a skill') : e);

export function evidenceOf(view: View): (x: Finding, who?: string[]) => string {
  const { snap, res, rules, clients, grants, grantsOf, byId, name, withCap, edgeOf, approvalWhy, pathText } = view;
  const storeOf = (id: string) => (snap.stores ?? []).find(s => s.id === id);
  // The file of an instruction, a skill or an agent.
  const fileOf = (id: string) => [...(snap.instructions ?? []), ...(snap.skills ?? []), ...(snap.agents ?? [])].find(y => y.id === id)?.path ?? id;
  // Writers: components by name; sessions and routines grouped by kind, their original references in small type.
  const writers = (ids: string[]) => {
    const own = ids.filter(id => !grants.has(id)).map(id => esc(name(id)));
    const kinds = [...new Set(ids.filter(id => grants.has(id)).map(id => grants.get(id)!.grantee.kind))];
    const groups = kinds.map(k => { const gs = ids.filter(id => grants.get(id)?.grantee.kind === k).map(id => grants.get(id)!);
      return k === 'other' ? L('altri scrittori dichiarati nel questionario', 'other writers declared in the questionnaire') : `${gs.length} ${esc((GRANTEE_IT[k] ?? [k, k])[gs.length === 1 ? 0 : 1])} <span class="small">(${gs.map(g => `<code>${esc(g.grantee.ref)}</code>`).join(', ')})</span>`; });
    return list([...own, ...groups]);
  };
  const ACT_IT: Record<string, string> = L({ yes: 'ognuna chiede conferma', filtered: 'le controlla un modello, che chiede a te solo per alcune', partial: 'alcune non chiedono conferma', no: 'nessuna chiede conferma', unverified: 'dalla configurazione non risulta se chiedono conferma' },
    { yes: 'each one asks for confirmation', filtered: 'a model checks them and asks you only about some', partial: 'some do not ask for confirmation', no: 'none asks for confirmation', unverified: 'the configuration does not say whether they ask for confirmation' });
  // In a routine nobody is asked: a model checks the actions, except the changes to files and what its list approves already.
  const ALONE_IT: Record<string, string> = L({ filtered: 'nessuno le conferma, le controlla un modello', partial: 'nessuno le conferma, e alcune non le controlla nemmeno un modello' }, { filtered: 'nobody confirms them, a model checks them', partial: 'nobody confirms them, and some are not even checked by a model' });
  const asked = (a: Agent | undefined) => { const s = a?.approval.act ?? 'unverified'; return (inRoutine(res, a?.id) ? ALONE_IT[s] : undefined) ?? ACT_IT[s]; };
  return (x: Finding, who?: string[]): string => {
    const a = x.agent ? byId.get(x.agent) : undefined, c = a ? clients.get(a.client) : undefined;
    const legsOf = (ag: Agent | undefined) => L(`dati privati: ${esc(list(withCap(ag, 'P')) || '—')}; invio all’esterno: ${esc(list(withCap(ag, 'E')) || '—')}`, `private data: ${esc(list(withCap(ag, 'P')) || '—')}; sending data out: ${esc(list(withCap(ag, 'E')) || '—')}`);
    switch (x.rule) {
      case 'R1': return L(`Contenuti non fidati: ${esc(list(withCap(a, 'U')) || '—')}; ${legsOf(a)}.`, `Untrusted content: ${esc(list(withCap(a, 'U')) || '—')}; ${legsOf(a)}.`);
      case 'R2': return L(`Contenuti non fidati attraverso ${pathText(a?.indirect_path.slice(0, -1) ?? [])}; ${legsOf(a)}.`, `Untrusted content through ${pathText(a?.indirect_path.slice(0, -1) ?? [])}; ${legsOf(a)}.`);
      case 'R3': return L(`Azioni irreversibili: ${esc(list(withCap(a, 'A')))}; ${asked(a)}${a?.confined ? '; la sandbox tiene i comandi nella cartella di lavoro, senza rete' : ''}.`, `Irreversible actions: ${esc(list(withCap(a, 'A')))}; ${asked(a)}${a?.confined ? '; the sandbox keeps the commands in the working folder, without network' : ''}.`);
      case 'R5': return L(`“${esc(name(x.evidence[0]))}” non è nel catalogo.`, `“${esc(name(x.evidence[0]))}” is not in the catalog.`);
      case 'R6': {
        const s = x.evidence[0], hop = x.path[x.path.indexOf(s) - 1], sync = hop && edgeOf(hop, s)?.type === 'syncs';
        return L(`${esc(name(s))} <code>${esc(storeOf(s)?.location ?? '')}</code> dà istruzioni ${esc(prepA(list(who ?? [name(x.agent)])))} e ci può scrivere ${writers(x.evidence.slice(1))}${sync ? ` (attraverso ${esc(name(hop))}, sincronizzata con lo stesso repository remoto)` : ''}.`, `${esc(name(s))} <code>${esc(storeOf(s)?.location ?? '')}</code> gives instructions to ${esc(list(who ?? [name(x.agent)]))} and can be written by ${writers(x.evidence.slice(1))}${sync ? ` (through ${esc(name(hop))}, in sync with the same remote repository)` : ''}.`);
      }
      case 'R7': { const s = (snap.secrets ?? []).find(y => y.id === x.evidence[0]) as { name: string; kind: string; file?: string } | undefined; return s ? L(`Credenziale <code>${esc(s.name)}</code>${s.file ? ` in <code>${esc(s.file)}</code>` : ''}, valore non conservato.`, `Credential <code>${esc(s.name)}</code>${s.file ? ` in <code>${esc(s.file)}</code>` : ''}, value not kept.`) : esc(x.detail); }
      case 'R8': return L(`${plural(x.path.length - 1, 'piattaforma usa', 'piattaforme usano')} lo stesso account: ${esc(name(x.path[0]))}.`, `${plural(x.path.length - 1, 'platform uses', 'platforms use')} the same account: ${esc(name(x.path[0]))}.`);
      case 'R9': {
        const gs = x.evidence.flatMap(grantsOf), g = gs[0], cl = clients.get(x.agent ?? '');
        // Who still uses it: what the account says, or the person. A trace is explained once, under «Da sapere».
        const uses = new Set(gs.map(y => accessUse(snap.clients, y))), one = gs.length === 1;
        const use = uses.size !== 1 ? '' : uses.has('left') ? L(` L’account dice che ${one ? 'la routine è spenta o non c’è più' : 'le routine sono spente o non ci sono più'}: oggi non entra nessuno, ma il permesso resta scritto.`, ` The account says that the ${one ? 'routine is off or no longer there' : 'routines are off or no longer there'}: nobody gets in today, but the permission is still written.`)
          : uses.has('seen') && g?.grantee.state === 'active' ? L(` L’account dice che ${one ? 'la routine è attiva' : 'le routine sono attive'}.`, ` The account says that the ${one ? 'routine is' : 'routines are'} on.`) : '';
        const folder = g?.folders.find(fo => storeOf(x.path[x.path.length - 1])?.location === fo) ?? g?.folders[0] ?? '';
        const key = g && cl?.kind === 'claude-desktop' ? GRANT_KEY[g.grantee.kind] : undefined;
        return L(`${gs.length} ${esc((GRANTEE_IT[g?.grantee.kind ?? ''] ?? ['accesso', 'accessi'])[gs.length === 1 ? 0 : 1])} su <code>${esc(folder)}</code>${key ? `: <code>${esc(cl?.config_files?.[0] ?? '')}</code> → <code>${esc(key)}</code>` : ''}. Riferimenti: ${gs.map(y => `<code>${esc(y.grantee.ref)}</code>`).join(', ')}.${use}${cl?.declared_grants?.[folder] === 'yes' ? ' Hai indicato che serve ancora: accesso voluto.' : ''}`, `${gs.length} ${esc((GRANTEE_IT[g?.grantee.kind ?? ''] ?? ['grant', 'grants'])[gs.length === 1 ? 0 : 1])} on <code>${esc(folder)}</code>${key ? `: <code>${esc(cl?.config_files?.[0] ?? '')}</code> → <code>${esc(key)}</code>` : ''}. References: ${gs.map(y => `<code>${esc(y.grantee.ref)}</code>`).join(', ')}.${use}${cl?.declared_grants?.[folder] === 'yes' ? ' You said it is still needed: intended access.' : ''}`);
      }
      case 'R10': {
        const file = c?.config_files?.[0] ?? '', set = (snap.coverage as { searched?: { location: string; keys?: { key: string; value: string }[] }[] }).searched?.find(s => s.location === file)?.keys?.find(k => k.key === 'sandbox_mode')?.value;
        // Codex CLI has its own key; one that asks for the sandbox is not enough on native Windows.
        if (c?.kind === 'codex-cli') return `<code>${esc(file)}</code> → <code>sandbox_mode</code> = <code>${esc(set ?? 'danger-full-access')}</code>${set && set !== 'danger-full-access' ? L(', ma senza <code>[windows] sandbox</code>: su Windows non risulta attiva', ', but without <code>[windows] sandbox</code>: on Windows it does not appear to be on') : ''}.`;
        const n = Object.values(c?.sandbox?.filesystem ?? {}).flat().length; return `<code>${esc(c?.config_files?.[0] ?? '')}</code> → <code>sandbox.enabled</code> = <code>false</code>${n ? L(`, con ${n} regole sui file scritte`, `, with ${n} rules on files written`) : ''}.`; }
      case 'R11': { const m = (snap.mcp_servers ?? []).find(y => y.id === x.evidence[0]); return L(`Il server <code>${esc(m?.name ?? '')}</code> avvia il pacchetto <code>${esc(m?.package ?? '')}</code> senza una versione fissata.`, `The server <code>${esc(m?.name ?? '')}</code> starts the package <code>${esc(m?.package ?? '')}</code> without a fixed version.`); }
      case 'R12': { const sec = (snap.secrets ?? []).find(y => y.id === x.evidence[0]); return L(`Credenziale <code>${esc(sec?.name ?? '')}</code> scritta in <code>${esc(x.evidence[1] || 'un file di configurazione')}</code>; il valore non viene conservato.${sec?.kind === 'permission-rule' ? ' È dentro un comando salvato tra i permessi.' : ''}`, `Credential <code>${esc(sec?.name ?? '')}</code> written in <code>${esc(x.evidence[1] || 'a configuration file')}</code>; the value is not kept.${sec?.kind === 'permission-rule' ? ' It is inside a command saved among the permissions.' : ''}`); }
      case 'R13': return approvalWhy(a);
      case 'R14': return (c?.auto_approved_mcp ?? []).map(e => `<code>${esc(e.file)}</code> → <code>${esc(e.key)}</code> = <code>${esc(e.value)}</code>`).join('; ') || esc(x.detail);
      case 'R15': return L(`${esc(name(x.path[0]))}: nessun responsabile dichiarato nel questionario.`, `${esc(name(x.path[0]))}: no owner declared in the questionnaire.`);
      case 'R16': { const m = (snap.mcp_servers ?? []).find(y => y.id === x.evidence[0]), ad = rules.advisories?.advisories.find(y => y.id === x.evidence[1]);
        return `<code>${esc(m?.package ?? '')}</code> ${esc(m?.version ?? '')}${L(`: avviso <code>${esc(x.evidence[1])}</code>${ad?.aliases?.length ? ` (${esc(ad.aliases.join(', '))})` : ''}${ad?.ranges[0]?.fixed ? `, corretto dalla versione ${esc(ad.ranges[0].fixed)}` : ''}. Archivio ${esc(archive(rules.advisories?.source))}, aggiornato al ${esc(rules.advisories?.updated ?? '')}.`, `: advisory <code>${esc(x.evidence[1])}</code>${ad?.aliases?.length ? ` (${esc(ad.aliases.join(', '))})` : ''}${ad?.ranges[0]?.fixed ? `, fixed from version ${esc(ad.ranges[0].fixed)}` : ''}. Archive ${esc(archive(rules.advisories?.source))}, updated on ${esc(rules.advisories?.updated ?? '')}.`)}`; }
      case 'R25': { const m = (snap.mcp_servers ?? []).find(y => y.id === x.evidence[0]), e = rules.malicious?.entries.find(y => y.id === x.evidence[1]);
        return `<code>${esc(m?.package ?? '')}</code>${m?.version ? ` ${esc(m.version)}` : ''}${L(`: segnalato come malevolo in <code>${esc(x.evidence[1])}</code>${e ? (e.versions === '*' ? ', in tutte le versioni' : ', in questa versione') : ''}. Elenco ${esc(archive(rules.malicious?.source))}, aggiornato al ${esc(rules.malicious?.updated ?? '')}.`, `: reported as malicious in <code>${esc(x.evidence[1])}</code>${e ? (e.versions === '*' ? ', in every version' : ', in this version') : ''}. List ${esc(archive(rules.malicious?.source))}, updated on ${esc(rules.malicious?.updated ?? '')}.`)}`; }
      case 'R17': { const f = [...(snap.instructions ?? []), ...(snap.skills ?? [])].find(y => y.id === x.evidence[0]); return `<code>${esc(f?.path ?? x.evidence[0])}${L('</code> dice di scaricare codice ed eseguirlo; il testo non è stato conservato.', '</code> says to download code and run it; the text was not kept.')}`; }
      case 'R18': { const ag = (snap.agents ?? []).find(y => y.id === x.agent); return L(`${esc(ag?.name ?? x.agent ?? '')} si descrive di sola lettura, ma ${ag?.tools ? `ha gli strumenti <code>${esc(ag.tools.join(', '))}</code>` : 'ha tutti gli strumenti della piattaforma'}.`, `${esc(ag?.name ?? x.agent ?? '')} describes itself as read-only, but ${ag?.tools ? `has the tools <code>${esc(ag.tools.join(', '))}</code>` : 'has all the tools of the platform'}.`); }
      case 'R4': return L(`Hai dichiarato che “${esc(name(x.evidence[0]))}” non serve, ma è ancora configurato.`, `You said that “${esc(name(x.evidence[0]))}” is not needed, but it is still configured.`);
      case 'R19': {
        const ps = x.path.slice(1), owners = uniqS(ps.flatMap(id => (storeOf(id)?.remotes ?? []).map(r => r.split('/').slice(0, 2).join('/')))), read = !!a && a.ingress !== 'none';
        return L(`Raggiunge ${ps.length} progetti insieme: ${esc(list(ps.map(name)))}${owners.length > 1 ? `; i repository sono di proprietari diversi (${esc(list(owners))})` : ''}${read ? '; la piattaforma legge contenuti non fidati' : ''}.`, `It reaches ${ps.length} projects at once: ${esc(list(ps.map(name)))}${owners.length > 1 ? `; the repositories belong to different owners (${esc(list(owners))})` : ''}${read ? '; the platform reads untrusted content' : ''}.`);
      }
      case 'R20': return `<code>${esc(fileOf(x.evidence[0]))}</code> ${L('dice all’agente di seguire le istruzioni che trova nei documenti su cui lavora; il testo non è stato conservato.', 'tells the agent to follow the instructions it finds in the documents it works on; the text was not kept.')}`;
      case 'R21': { const cs = (snap.credential_stores ?? []).filter(s => x.evidence.includes(s.id));
        return cs.map(s => `<code>${esc(s.path)}</code> ${s.plaintext ? L('(valori scritti nel file)', '(values written in the file)') : L('(valori custoditi da un altro programma)', '(values kept by another program)')}`).join(', ') + '.'; }
      // The words of the engine around names that stay as they are.
      case 'R22': return esc(L(x.detail.replace(/\(default\)/g, '(predefinita)').replace(/\(chosen in the settings\)/g, '(scelta nelle impostazioni)').replace(/\(used by the server /g, '(usata dal server '), x.detail));
      case 'R23': { const s = storeOf(x.path[0]), days = s?.stale_days;
        return `${(s?.credential_files ?? []).map(f => `<code>${esc(f)}</code>`).join(', ')} ${L('in', 'in')} <code>${esc(s?.location ?? '')}</code>${days === undefined ? '' : L(`, ultima modifica ${plural(days, 'giorno', 'giorni')} fa`, `, last changed ${plural(days, 'day', 'days')} ago`)}.`; }
      case 'R24': return `<code>safe.directory</code> = <code>*</code> ${L(`nella configurazione globale di git; ${x.path.length > 2 ? 'eseguono' : 'esegue'} comandi ${esc(list(x.path.slice(1).map(name)))}.`, `in the global configuration of git; commands are run by ${esc(list(x.path.slice(1).map(name)))}.`)}`;
      case 'R26': return `<code>${esc(fileOf(x.evidence[0]))}</code> ${L('contiene testo che una persona non vede: caratteri invisibili o un commento lungo.', 'holds text a person does not see: invisible characters or a long comment.')}`;
      case 'R27': return (c?.hooks ?? []).filter(h => h.signals?.length).map(h => `${esc(eventName(h.event))}${h.matcher ? ` (${esc(h.matcher)})` : ''}: <code>${esc(h.command)}</code>${h.script ? ` <code>${esc(h.script)}</code>` : ''} ${h.signals!.includes('download-run') ? L('scarica ed esegue codice', 'downloads code and runs it') : L('raggiunge la rete', 'reaches the network')} (${esc(h.provenance ?? L(`impostato da ${ORIGIN_IT[h.origin] ?? h.origin}`, `set by ${ORIGIN_IT[h.origin] ?? h.origin}`))})`).join('; ') + '.';
      case 'R28': { const o = snap.clients.find(k => k.id === x.evidence[0]), by = x.evidence.slice(1).filter(id => id !== x.agent).map(name), runs = x.evidence.slice(1).includes(x.agent ?? '');
        const how = list([...(runs ? [L('i comandi che esegue', 'the commands it runs')] : []), ...by]);
        return L(`Può leggere <code>${esc(o?.session_data?.folder ?? '')}</code> (${plural(o?.session_data?.transcripts ?? 0, 'trascrizione', 'trascrizioni')} di ${esc(name(o?.id ?? ''))}) con ${esc(how)}; legge contenuti non fidati e può far uscire dati.`, `It can read <code>${esc(o?.session_data?.folder ?? '')}</code> (${plural(o?.session_data?.transcripts ?? 0, 'transcript', 'transcripts')} of ${esc(name(o?.id ?? ''))}) with ${esc(how)}; it reads untrusted content and can send data out.`); }
      case 'R29': { const d = c?.session_data; return `<code>${esc(d?.folder ?? '')}</code> ${d?.synced ? L(`è in una cartella sincronizzata da ${esc(d.synced)}.`, `is in a folder synced by ${esc(d.synced)}.`) : L(`è nel repository <code>${esc(d?.git_repo ?? '')}</code>; se il repository ignora le trascrizioni non è stato letto.`, `is in the repository <code>${esc(d?.git_repo ?? '')}</code>; whether the repository ignores the transcripts was not read.`)}`; }
      case 'R30': { const d = c?.session_data, w = d?.persist ? d.retention_set_in : d?.persist_set_in, days = d?.retention_days ?? 0;
        return `${!d?.persist ? L('Le trascrizioni sono disattivate: resta poco di quello che gli agenti hanno fatto', 'Transcripts are turned off: little is left of what the agents did') : days > 90 ? L(`Le sessioni restano ${days} giorni: le trascrizioni si accumulano`, `Sessions are kept for ${days} days: the transcripts pile up`)
          : L(`Le sessioni restano ${plural(days, 'giorno', 'giorni')}: resta poco di quello che gli agenti hanno fatto`, `Sessions are kept for ${plural(days, 'day', 'days')}: little is left of what the agents did`)}${w ? ` (<code>${esc(w.file)}</code> → <code>${esc(w.key)}</code>)` : ''}.`; }
      case 'R31': { const k = (snap.skills ?? []).find(y => y.id === x.evidence[0]), its = (x.values ?? []).map(v => `<code>${esc(v)}</code>`).join(', ');
        const who = k?.only_user_starts ? L(' La avvii solo tu.', ' Only you can start it.') : L(' L’agente può avviarla da solo.', ' The agent can start it by itself.'), low = x.severity === 'low' ? L(' Un modello controlla comunque i comandi.', ' A model still checks the commands.') : '';
        return `“${esc(k?.name ?? '')}”${k?.provenance ? L(` (plugin ${esc(k.provenance)})`, ` (plugin ${esc(k.provenance)})`) : ''}: <code>${esc(k?.path ?? '')}</code> → <code>allowed-tools</code>: ${its}.${who}${low}`; }
      case 'R32': return (c?.endpoints ?? []).filter(foreign).map(e => `${SENT_IT[e.kind]} <code>${esc(e.host)}</code> (${e.file ? `<code>${esc(e.file)}</code> → ` : L('variabile del terminale ', 'variable of the terminal ')}<code>${esc(e.key)}</code>)`).join('; ') + '.';
      default: return esc(x.detail);
    }
  };
}
