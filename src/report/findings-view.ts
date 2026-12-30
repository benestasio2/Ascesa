/* Rilievi: one row per cause, with what it means, how it could happen, what it rests on and the exact setting that fixes it;
   then the outcome of every control. */
import type { Finding } from '../engine/engine.ts';
import type { Severity } from '../engine/types.ts';
import { LEVELS } from '../engine/risk.ts';
import { L, list, plural, words } from '../engine/lang.ts';
import { basisOf, basisParts, notProven, toConfirm } from './basis.ts';
import { esc, GRANTEE_IT, groupNotes, prepA, SEV_PLURAL } from './glossary.ts';
import { chip, ORIG_IT, RL_IT, SEV, SEV_CLASS, SEV_IT, uniqS } from './view.ts';
import type { Agent, View } from './view.ts';

const SIGNAL_IT = words<Record<string, string>>({ collection: 'in una raccolta di agenti', registry: 'in un elenco di agenti', 'routine-mentioned': 'citato come routine', 'skill-mentioned': 'citato come skill', 'skill-package': 'pacchetto di skill', 'role-content': 'descrive un ruolo', 'role-section': 'sezione di ruolo', 'trigger-phrase': 'frase di attivazione' },
  { collection: 'in a collection of agents', registry: 'in a list of agents', 'routine-mentioned': 'mentioned as a routine', 'skill-mentioned': 'mentioned as a skill', 'skill-package': 'skill package', 'role-content': 'describes a role', 'role-section': 'section about a role', 'trigger-phrase': 'trigger phrase' });
/* Configuration keys of the folder grants, by kind of grantee (Claude Desktop). */
const GRANT_KEY: Record<string, string> = { 'remote-session': 'preferences.remoteSessionFolderGrants', routine: 'preferences.routineFolderGrants' };
const OUTC = words<Record<string, [string, string]>>({ passed: ['superato', 'ok'], failed: ['fallito', 'crit'], 'not-applicable': ['non applicabile', 'info'], 'not-evaluated': ['non valutato', 'med'] }, { passed: ['passed', 'ok'], failed: ['failed', 'crit'], 'not-applicable': ['not applicable', 'info'], 'not-evaluated': ['not assessed', 'med'] });
const CH_IT = words<Record<string, [string, string]>>({ new: ['nuova', 'crit'], worse: ['peggiorata', 'high'], persistent: ['persistente', 'info'], better: ['migliorata', 'ok'] }, { new: ['new', 'crit'], worse: ['worse', 'high'], persistent: ['still there', 'info'], better: ['better', 'ok'] });
const REMEDY_IT = words<Record<string, [string, string]>>({ closes: ['rimedio verificato: chiude la causa', 'ok'], partial: ['parziale: riduce, non chiude', 'med'],
  none: ['non chiude nella simulazione: va completato', 'crit'], manual: ['effetto non calcolabile in anticipo: applica il rimedio e rilancia la scansione per verificarlo', 'info'],
  applied: ['rimedio già applicato: la gravità mostrata ne tiene conto', 'ok'] },
{ closes: ['remedy checked: it closes the cause', 'ok'], partial: ['partial: it reduces, it does not close', 'med'],
  none: ['it does not close in the simulation: something is missing', 'crit'], manual: ['the effect cannot be worked out in advance: apply the remedy and run the scan again to check it', 'info'],
  applied: ['remedy already applied: the severity shown takes it into account', 'ok'] });

export function findingsTab(view: View): string {
  const { snap, res, rules, an, f, C, byId, clients, grants, t, name, goto, withCap, edgeOf, reasoning, approvalWhy, pathText, originOf, scenarios, pathsOfCauses, seeGraph, platforms, ctlRules, fullR, partR, noneR } = view;
  const d = an.diff, ctl = res.controls;
  const fromAnswers = C.filter(c => c.basis === 'declared').length;
  const storeOf = (id: string) => (snap.stores ?? []).find(s => s.id === id);
  const spaceOf = (x: Finding) => x.rule === 'R6' ? x.evidence[0] : x.rule === 'R9' ? x.path[x.path.length - 1] : x.rule === 'R2' ? x.path.find(p => storeOf(p)) : undefined;
  const bySev = Object.fromEntries(SEV.map(s => [s, C.filter(c => c.severity === s).length])) as Record<Severity, number>;
  // Low and review are both "info": one segment for the two.
  const shown = SEV.filter(s => bySev[s] && !(s === 'review' && bySev.low));
  const nOf = (s: Severity) => bySev[s] + (s === 'low' ? bySev.review : 0);
  const bar = C.length ? `<div class="sevbar" role="img" aria-label="${esc(shown.map(s => `${nOf(s)} ${SEV_PLURAL[s][nOf(s) === 1 ? 0 : 1]}`).join(', '))}">${shown.map(s => `<span class="${SEV_CLASS[s]}" style="flex:${nOf(s)}"><b>${nOf(s)}</b> ${SEV_PLURAL[s][nOf(s) === 1 ? 0 : 1]}</span>`).join('')}</div>` : '';
  const entities = new Set(C.flatMap(c => c.entities)).size;
  const uncertainC = C.filter(c => c.confidence === 'uncertain').length;
  const deducedOn = platforms.filter(p => p.items.some(i => i.source === 'catalog'));
  const cnt = (rid: string | null, o: string) => ctl.filter(k => (!rid || k.rule === rid) && k.outcome === o).length;
  const whyNot = [...ctlRules.reduce((m, r) => { r.notes.forEach(n => m.set(n, [...(m.get(n) ?? []), r.id])); return m; }, new Map<string, string[]>())].map(([n, ids]) => `${n} (${ids.join(', ')})`);
  const coverageLine = L(`${plural(ctlRules.length, 'controllo applicabile', 'controlli applicabili')}: ${fullR.length} valutati per intero, ${partR.length} in parte, ${noneR.length} non valutati.${whyNot.length ? ` Dove manca la valutazione: ${esc(whyNot.join('; '))}.` : ''}`, `${plural(ctlRules.length, 'check applies', 'checks apply')}: ${fullR.length} assessed in full, ${partR.length} in part, ${noneR.length} not assessed.${whyNot.length ? ` Where the assessment is missing: ${esc(whyNot.join('; '))}.` : ''}`);
  const scenarioIdx = new Map(scenarios.map((s, i) => [s.cause, i] as [string, number]));
  const severityBox = C.length ? `<p class="small basis">${L(`${plural(C.length, 'causa da sistemare', 'cause da sistemare')} · ${plural(entities, 'componente coinvolto', 'componenti coinvolti')} · ${plural(f.length, 'rilievo', 'rilievi')} in tutto · <span class="chip observed">confermate</span> ${C.length - uncertainC} · <span class="chip deduced">dipendono da elementi incerti</span> ${uncertainC}`, `${plural(C.length, 'cause to fix', 'causes to fix')} · ${plural(entities, 'component involved', 'components involved')} · ${plural(f.length, 'finding', 'findings')} in all · <span class="chip observed">confirmed</span> ${C.length - uncertainC} · <span class="chip deduced">rest on uncertain elements</span> ${uncertainC}`)}${fromAnswers ? ` · <span class="chip known"${L(' title="Esistono solo per le tue risposte al questionario">dalle tue risposte</span>', ' title="They exist only because of your answers to the questionnaire">from your answers</span>')} ${fromAnswers}` : ''}</p>${bar}
${deducedOn.length ? `<p class="small basis deduced-note">${L(`Le capacità di ${esc(list(deducedOn.map(pl => pl.name)))} sono <b>dedotte dal catalogo</b>: i suoi strumenti integrati non sono elencati nei file di configurazione. I rilievi che ne dipendono sono marcati “dipendono da elementi incerti”.`, `What ${esc(list(deducedOn.map(pl => pl.name)))} can do is <b>inferred from the catalog</b>: the built-in tools are not listed in the configuration files. The findings that rest on this are marked “rest on uncertain elements”.`)}</p>` : ''}` : '';
  // Parallel accesses (C5): several sources on one destination are a list, not a chain.
  const parallel = (x: Finding): [string[], string] | null => x.rule === 'R9' ? [x.path.slice(0, -1), x.path[x.path.length - 1]] : x.rule === 'R8' ? [x.path.slice(1), x.path[0]] : null;
  const pathView = (x: Finding) => {
    const pl = parallel(x);
    return pl ? `<ul class="ents">${pl[0].map(s => `<li><b>${esc(name(s))}</b> → <b>${esc(name(pl[1]))}</b></li>`).join('')}</ul>` : `<span class="path">${pathText(x.path)}</span>`;
  };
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
  const evidenceIt = (x: Finding, who?: string[]): string => {
    const a = x.agent ? byId.get(x.agent) : undefined, c = a ? clients.get(a.client) : undefined;
    const legsOf = (ag: Agent | undefined) => L(`dati privati: ${esc(list(withCap(ag, 'P')) || '—')}; invio all’esterno: ${esc(list(withCap(ag, 'E')) || '—')}`, `private data: ${esc(list(withCap(ag, 'P')) || '—')}; sending data out: ${esc(list(withCap(ag, 'E')) || '—')}`);
    switch (x.rule) {
      case 'R1': return L(`Contenuti non fidati: ${esc(list(withCap(a, 'U')) || '—')}; ${legsOf(a)}.`, `Untrusted content: ${esc(list(withCap(a, 'U')) || '—')}; ${legsOf(a)}.`);
      case 'R2': return L(`Contenuti non fidati attraverso ${pathText(a?.indirect_path.slice(0, -1) ?? [])}; ${legsOf(a)}.`, `Untrusted content through ${pathText(a?.indirect_path.slice(0, -1) ?? [])}; ${legsOf(a)}.`);
      case 'R3': return L(`Azioni irreversibili: ${esc(list(withCap(a, 'A')))}; ${ACT_IT[a?.approval.act ?? 'unverified']}${a?.confined ? '; la sandbox tiene i comandi nella cartella di lavoro, senza rete' : ''}.`, `Irreversible actions: ${esc(list(withCap(a, 'A')))}; ${ACT_IT[a?.approval.act ?? 'unverified']}${a?.confined ? '; the sandbox keeps the commands in the working folder, without network' : ''}.`);
      case 'R5': return L(`“${esc(name(x.evidence[0]))}” non è nel catalogo.`, `“${esc(name(x.evidence[0]))}” is not in the catalog.`);
      case 'R6': {
        const s = x.evidence[0], hop = x.path[x.path.indexOf(s) - 1], sync = hop && edgeOf(hop, s)?.type === 'syncs';
        return L(`${esc(name(s))} <code>${esc(storeOf(s)?.location ?? '')}</code> dà istruzioni ${esc(prepA(list(who ?? [name(x.agent)])))} e ci può scrivere ${writers(x.evidence.slice(1))}${sync ? ` (attraverso ${esc(name(hop))}, sincronizzata con lo stesso repository remoto)` : ''}.`, `${esc(name(s))} <code>${esc(storeOf(s)?.location ?? '')}</code> gives instructions to ${esc(list(who ?? [name(x.agent)]))} and can be written by ${writers(x.evidence.slice(1))}${sync ? ` (through ${esc(name(hop))}, in sync with the same remote repository)` : ''}.`);
      }
      case 'R7': { const s = (snap.secrets ?? []).find(y => y.id === x.evidence[0]) as { name: string; kind: string; file?: string } | undefined; return s ? L(`Credenziale <code>${esc(s.name)}</code>${s.file ? ` in <code>${esc(s.file)}</code>` : ''}, valore non conservato.`, `Credential <code>${esc(s.name)}</code>${s.file ? ` in <code>${esc(s.file)}</code>` : ''}, value not kept.`) : esc(x.detail); }
      case 'R8': return L(`${plural(x.path.length - 1, 'piattaforma usa', 'piattaforme usano')} lo stesso account: ${esc(name(x.path[0]))}.`, `${plural(x.path.length - 1, 'platform uses', 'platforms use')} the same account: ${esc(name(x.path[0]))}.`);
      case 'R9': {
        const gs = x.evidence.map(id => grants.get(id)!).filter(Boolean), g = gs[0], cl = clients.get(x.agent ?? '');
        const folder = g?.folders.find(fo => storeOf(x.path[x.path.length - 1])?.location === fo) ?? g?.folders[0] ?? '';
        const key = g && cl?.kind === 'claude-desktop' ? GRANT_KEY[g.grantee.kind] : undefined;
        return L(`${gs.length} ${esc((GRANTEE_IT[g?.grantee.kind ?? ''] ?? ['accesso', 'accessi'])[gs.length === 1 ? 0 : 1])} su <code>${esc(folder)}</code>${key ? `: <code>${esc(cl?.config_files?.[0] ?? '')}</code> → <code>${esc(key)}</code>` : ''}. Riferimenti: ${gs.map(y => `<code>${esc(y.grantee.ref)}</code>`).join(', ')}.${cl?.declared_grants?.[folder] === 'yes' ? ' Hai indicato che serve ancora: accesso voluto.' : ''}`, `${gs.length} ${esc((GRANTEE_IT[g?.grantee.kind ?? ''] ?? ['grant', 'grants'])[gs.length === 1 ? 0 : 1])} on <code>${esc(folder)}</code>${key ? `: <code>${esc(cl?.config_files?.[0] ?? '')}</code> → <code>${esc(key)}</code>` : ''}. References: ${gs.map(y => `<code>${esc(y.grantee.ref)}</code>`).join(', ')}.${cl?.declared_grants?.[folder] === 'yes' ? ' You said it is still needed: intended access.' : ''}`);
      }
      case 'R10': { const n = Object.values(c?.sandbox?.filesystem ?? {}).flat().length; return `<code>${esc(c?.config_files?.[0] ?? '')}</code> → <code>sandbox.enabled</code> = <code>false</code>${n ? L(`, con ${n} regole sui file scritte`, `, with ${n} rules on files written`) : ''}.`; }
      case 'R11': { const m = (snap.mcp_servers ?? []).find(y => y.id === x.evidence[0]); return L(`Il server <code>${esc(m?.name ?? '')}</code> avvia il pacchetto <code>${esc(m?.package ?? '')}</code> senza una versione fissata.`, `The server <code>${esc(m?.name ?? '')}</code> starts the package <code>${esc(m?.package ?? '')}</code> without a fixed version.`); }
      case 'R12': { const sec = (snap.secrets ?? []).find(y => y.id === x.evidence[0]); return L(`Credenziale <code>${esc(sec?.name ?? '')}</code> scritta in <code>${esc(x.evidence[1] || 'un file di configurazione')}</code>; il valore non viene conservato.${sec?.kind === 'permission-rule' ? ' È dentro un comando salvato tra i permessi.' : ''}`, `Credential <code>${esc(sec?.name ?? '')}</code> written in <code>${esc(x.evidence[1] || 'a configuration file')}</code>; the value is not kept.${sec?.kind === 'permission-rule' ? ' It is inside a command saved among the permissions.' : ''}`); }
      case 'R13': return approvalWhy(a);
      case 'R14': return (c?.auto_approved_mcp ?? []).map(e => `<code>${esc(e.file)}</code> → <code>${esc(e.key)}</code> = <code>${esc(e.value)}</code>`).join('; ') || esc(x.detail);
      case 'R15': return L(`${esc(name(x.path[0]))}: nessun responsabile dichiarato nel questionario.`, `${esc(name(x.path[0]))}: no owner declared in the questionnaire.`);
      case 'R16': { const m = (snap.mcp_servers ?? []).find(y => y.id === x.evidence[0]), ad = rules.advisories?.advisories.find(y => y.id === x.evidence[1]);
        return `<code>${esc(m?.package ?? '')}</code> ${esc(m?.version ?? '')}${L(`: avviso <code>${esc(x.evidence[1])}</code>${ad?.aliases?.length ? ` (${esc(ad.aliases.join(', '))})` : ''}${ad?.ranges[0]?.fixed ? `, corretto dalla versione ${esc(ad.ranges[0].fixed)}` : ''}. Archivio ${esc(rules.advisories?.source ?? '')}, aggiornato al ${esc(rules.advisories?.updated ?? '')}.`, `: advisory <code>${esc(x.evidence[1])}</code>${ad?.aliases?.length ? ` (${esc(ad.aliases.join(', '))})` : ''}${ad?.ranges[0]?.fixed ? `, fixed from version ${esc(ad.ranges[0].fixed)}` : ''}. Archive ${esc(rules.advisories?.source ?? '')}, updated on ${esc(rules.advisories?.updated ?? '')}.`)}`; }
      case 'R25': { const m = (snap.mcp_servers ?? []).find(y => y.id === x.evidence[0]), e = rules.malicious?.entries.find(y => y.id === x.evidence[1]);
        return `<code>${esc(m?.package ?? '')}</code>${m?.version ? ` ${esc(m.version)}` : ''}${L(`: segnalato come malevolo in <code>${esc(x.evidence[1])}</code>${e ? (e.versions === '*' ? ', in tutte le versioni' : ', in questa versione') : ''}. Elenco ${esc(rules.malicious?.source ?? '')}, aggiornato al ${esc(rules.malicious?.updated ?? '')}.`, `: reported as malicious in <code>${esc(x.evidence[1])}</code>${e ? (e.versions === '*' ? ', in every version' : ', in this version') : ''}. List ${esc(rules.malicious?.source ?? '')}, updated on ${esc(rules.malicious?.updated ?? '')}.`)}`; }
      case 'R17': { const f = [...(snap.instructions ?? []), ...(snap.skills ?? [])].find(y => y.id === x.evidence[0]); return `<code>${esc(f?.path ?? x.evidence[0])}${L('</code> dice di scaricare codice ed eseguirlo; il testo non è stato conservato.', '</code> says to download code and run it; the text was not kept.')}`; }
      case 'R18': { const ag = (snap.agents ?? []).find(y => y.id === x.agent); return L(`${esc(ag?.name ?? x.agent ?? '')} si descrive di sola lettura, ma ${ag?.tools ? `ha gli strumenti <code>${esc(ag.tools.join(', '))}</code>` : 'ha tutti gli strumenti della piattaforma'}.`, `${esc(ag?.name ?? x.agent ?? '')} describes itself as read-only, but ${ag?.tools ? `has the tools <code>${esc(ag.tools.join(', '))}</code>` : 'has all the tools of the platform'}.`); }
      default: return esc(x.detail);
    }
  };
  // Concrete remedies (F1): the platform's file, key, value and block; the space involved by name.
  const kindOf = (id: string | null) => { if (!id) return undefined; const a = byId.get(id), g = grants.get(id); return a ? clients.get(a.client)?.kind : g ? clients.get(g.client)?.kind : clients.get(id)?.kind; };
  const fileFor = (file: string, kinds: string[] | undefined) => snap.clients.filter(c => !kinds || kinds.includes(c.kind)).flatMap(c => (clients.get(c.id)?.config_files ?? [])).find(p => p.endsWith(file)) ?? file;
  const shownFix = new Map<string, [string, string]>();
  const remedy = (rid: string, fs: Finding[], cid: string, again = '') => {
    const kinds = new Set(fs.flatMap(x => [x.agent, ...x.path, ...x.evidence]).map(kindOf).filter((k): k is string => !!k));
    const rs = an.remedies[cid];
    const all = t(rid).fixes ?? [];
    const fixes = all.filter(fx => (!fx.os || fx.os.includes(snap.host.os)) && (!fx.clients || fx.clients.some(k => kinds.has(k))));
    const docs = (fx: (typeof all)[0]) => !fx.key ? '' : fx.docs ? ` <span class="small" title="${esc(fx.docs.source)}">${L(`(verificata sulla documentazione il ${esc(fx.docs.checked)})`, `(checked against the documentation on ${esc(fx.docs.checked)})`)}</span>` : ` <span class="small">${L('(non verificata sulla documentazione)', '(not checked against the documentation)')}</span>`;
    const space = spaceOf(fs[0]);
    const note = (fx: (typeof all)[0]) => esc(L(fx.note, fx.note_en ?? fx.note)).replace(/\{spazio\}/g, space ? `<b>${esc(name(space))}</b>` : L('lo spazio indicato', 'the space shown'));
    return `${L('<dt>Cosa fare</dt>', '<dt>What to do</dt>')}<dd>${rs ? `${chip(REMEDY_IT[rs])} ` : ''}${again ? L(`Come per ${again}.`, `As for ${again}.`) : esc(t(rid).remediation)}${fixes.length ? `<ul class="fixes">${[...new Set(fixes.map(fx => { const sig = [fx.file, fx.key, fx.value, fx.note, fx.block].join('|'), seen = shownFix.get(sig);
      // Only a change with a file, a key or a block is pointed to; a one-line advice is shorter than the pointer.
      // A cause of a rule met again already points to the first one: its one-line advice is not repeated.
      if (seen && again && !fx.key && !fx.block) return '';
      if (seen && (fx.key || fx.block)) return `<li class="small">${L(`Stessa modifica descritta in ${goto('causa-' + seen[1], seen[0])}${fx.key ? `: chiave <code>${esc(fx.key)}</code>` : ''}.`, `Same change described in ${goto('causa-' + seen[1], seen[0])}${fx.key ? `: key <code>${esc(fx.key)}</code>` : ''}.`)}</li>`;
      if (!seen) shownFix.set(sig, [`${rid} (${list([...new Set(fs.map(x => name(x.agent)))])})`, cid]); return `<li>${fx.file ? `File <code>${esc(fileFor(fx.file, fx.clients))}</code>` : ''}${fx.key ? `${fx.file ? ' · ' : ''}${L('chiave', 'key')} <code>${esc(fx.key)}</code>` : ''}${fx.value ? ` = <code>${esc(fx.value)}</code>` : ''}${docs(fx)}${fx.file || fx.key ? '<br>' : ''}${note(fx)}${fx.block ? `<pre class="block"><code>${esc(fx.block.trimEnd())}</code></pre>` : ''}</li>`; }))].join('')}</ul>` : ''}</dd>
${space ? `${L('<dt>Spazio coinvolto</dt>', '<dt>Space involved</dt>')}<dd><b>${esc(name(space))}</b> <code>${esc(storeOf(space)?.location ?? '')}</code></dd>` : ''}`;
  };
  // Each list of tools is spelled out once in the tab, the first time (the worst cause); later sentences point back to it.
  const saidOnce = new Set<string>();
  const ruleFirst = new Map<string, [string, string]>();
  const once = (s: string) => { if (!saidOnce.has(s)) { saidOnce.add(s); return s; } const [w, cut] = L([/ con /, / con .*?(?= e può |\.$)/g], [/ with /, / with .*?(?= and can |\.$)/g]); return w.test(s) ? s.replace(cut, '').replace(/\.$/, L(' (strumenti elencati sopra).', ' (tools listed above).')) : s; };
  // What every cause rests on: evidence, inference, declared, not available. Grants by kind, not one by one.
  const basisName = (id: string) => { const g = grants.get(id); return g ? (g.grantee.kind === 'other' ? L('altri scrittori dichiarati nel questionario', 'other writers declared in the questionnaire') : L(`permessi a ${(GRANTEE_IT[g.grantee.kind] ?? [g.grantee.kind, g.grantee.kind])[1]}`, `grants to ${(GRANTEE_IT[g.grantee.kind] ?? [g.grantee.kind, g.grantee.kind])[1]}`)) : name(id); };
  const basisLine = (fs: Finding[]) => { const html = basisParts(basisOf(res, fs, basisName)).map(([k, v]) => `<b>${k}:</b> ${esc(v)}`).join('<br>');
    if (saidOnce.has(html)) return L('Gli stessi elementi della causa sopra.', 'The same elements as the cause above.'); saidOnce.add(html); return html; };
  // An uncertain cause is never presented as a demonstrated vulnerability: it says so first, and what to check.
  const tbcBlock = (fs: Finding[]) => { const xs = toConfirm(res, fs, basisName);
    return `${L('<dt class="tbc">Da confermare</dt>', '<dt class="tbc">To be confirmed</dt>')}<dd class="tbc">${esc(notProven())} ${xs.length ? L(`Per confermarla verifica: ${esc(xs.join('; '))}.`, `To confirm it, check: ${esc(xs.join('; '))}.`) : L('Per confermarla verifica gli elementi indicati in «Su cosa poggia».', 'To confirm it, check the elements listed under “What it rests on”.')}</dd>\n`; };
  // One line on why, from the evidence of the first finding, for the row of the cause (the full text is inside).
  const shortWhy = (x: Finding) => { const s = evidenceIt(x).replace(/<br>/g, ' · ').replace(/<[^>]+>/g, ''); return s.length > 160 ? s.slice(0, s.lastIndexOf(' ', 157)).replace(/&[a-z#0-9]*$/i, '') + '…' : s; };
  // Severity of the rule against the level of the risk it causes: different when likelihood or impact move it.
  const riskOf = (cid: string) => (an.risks ?? []).flatMap(r => (r.causes.includes(cid) ? [r.level] : r.worst_case_causes?.includes(cid) ? [r.worst_case_level ?? r.level] : [])).sort((a, b) => LEVELS.indexOf(b) - LEVELS.indexOf(a))[0];
  const levelNote = (c: typeof res.causes[0]) => { const level = riskOf(c.id);
    return level && level !== c.severity ? `<span class="small risklv" ${L(`title="Gravità: quanto è seria in sé questa combinazione. Rischio: quanto è probabile qui e quanto danno farebbe, ed è ciò che conta nel livello del report">rischio ${esc(RL_IT[level].toLowerCase())}`, `title="Severity: how serious this combination is in itself. Risk: how likely it is here and how much harm it would do, and it is what counts in the level of the report">risk ${esc(RL_IT[level].toLowerCase())}`)}</span>` : ''; };
  const findings = res.causes.map(c => {
    const fs = f.filter(x => c.findings.includes(x.id));
    const asm = groupNotes([...new Set(fs.flatMap(x => x.assumptions))]);
    const ents = c.entities.map(name);
    const pl = parallel(fs[0]);
    const who = (GRANTEE_IT[grants.get(fs[0].path[0])?.grantee.kind ?? ''] ?? ['', L('sessioni remote e routine cloud', 'remote sessions and cloud routines')])[1];
    const why = fs[0].rule === 'R9' && pl ? [L(`Le ${who} ricevono richieste da fuori, che da questo PC non si vedono: per questo sono trattate come ingresso di contenuti non fidati. ${name(pl[1])} è raggiungibile perché il permesso consente loro di lavorarci.`, `The ${who} receive requests from outside, which cannot be seen from this computer: this is why they are treated as a way in for untrusted content. ${name(pl[1])} can be reached because the permission lets them work on it.`)]
      : pl ? [] : reasoning(fs[0].path);
    const ch = d?.byCause[c.id], imp = an.impact.byCause[c.id], sc = scenarioIdx.get(c.id);
    const first = ruleFirst.get(c.rule), again = first ? goto('causa-' + first[1], first[0]) : '';
    if (!first) ruleFirst.set(c.rule, [`${c.rule} (${list(ents)})`, c.id]);
    const storyOrWhy = sc !== undefined ? `${L('<dt>Come potrebbe succedere</dt>', '<dt>How it could happen</dt>')}<dd><ol class="story">${scenarios[sc].steps.map(st => `<li>${esc(once(st.t))}</li>`).join('')}</ol><a class="btn" href="#grafo" data-goto="stato" data-agent="${esc(scenarios[sc].agent)}" data-scenario="${sc}">${L('▶ Guarda nel grafo', '▶ Watch it in the graph')}</a></dd>`
      : why.length ? `${L('<dt>Perché</dt>', '<dt>Why</dt>')}<dd>${esc(why.map(once).join(' '))}</dd>` : '';
    const restates = (c.rule === 'R1' || c.rule === 'R2') && !!storyOrWhy;
    const IMP_IT: Record<string, [string, string]> = L({ high: ['impatto alto: dati sensibili', 'high'], low: ['impatto basso: nessun dato sensibile', 'ok'] }, { high: ['high impact: sensitive data', 'high'], low: ['low impact: no sensitive data', 'ok'] });
    // What rests on the answers (M2): declared items, declared writers, the effect of a declaration on a space.
    // Declared items are in "Su cosa poggia": here only declared writers and the effect of a declaration.
    const decl = [...[...new Set(fs.flatMap(x => x.path))].filter(id => grants.get(id)?.grantee.kind === 'other').map(id => esc(name(id))),
      ...fs.filter(x => x.declared).slice(0, 1).map(x => x.declared!.effect === 'lowered'
        ? L(`Hai dichiarato che in ${esc(name(x.declared!.store))} scrivi solo tu e la configurazione non mostra altri scrittori esposti: gravità abbassata da ${esc(SEV_IT[x.base_severity].toLowerCase())} a ${esc(SEV_IT[x.severity].toLowerCase())}.`, `You said that only you write in ${esc(name(x.declared!.store))} and the configuration shows no other exposed writer: severity lowered from ${esc(SEV_IT[x.base_severity].toLowerCase())} to ${esc(SEV_IT[x.severity].toLowerCase())}.`)
        : L(`Hai dichiarato che in ${esc(name(x.declared!.store))} scrivi solo tu, ma la configurazione mostra che ci possono scrivere ${esc(list(x.declared!.writers.map(name)))}: la gravità resta.`, `You said that only you write in ${esc(name(x.declared!.store))}, but the configuration shows that ${esc(list(x.declared!.writers.map(name)))} can write there: the severity stays.`))];
    return `
<details class="${SEV_CLASS[c.severity]} cause" id="causa-${esc(c.id)}" data-ents="${esc(uniqS(fs.map(x => x.agent ?? '')).filter(Boolean).join(' '))}"><summary class="crow"><span><span class="sev ${SEV_CLASS[c.severity]}">${SEV_IT[c.severity]}</span>${levelNote(c) ? `<br>${levelNote(c)}` : ''}</span><span class="title"><b>${esc(c.rule)}</b> ${esc(t(c.rule).title)}</span><span>${esc(list(ents))}</span><span class="small cwhy">${shortWhy(fs[0])}</span><span class="small">${c.confidence === 'confirmed' ? L('confermato', 'confirmed') : L('da confermare', 'to be confirmed')}${c.basis === 'declared' ? `<br><span class="chip known" ${L('title="Esiste solo per le tue risposte al questionario">dalle tue risposte', 'title="It exists only because of your answers to the questionnaire">from your answers')}</span>` : ''}${c.experimental ? `<br><span class="chip deduced" ${L('title="Regola sperimentale: elencata, non conta nel livello finché non se ne è misurata la precisione">sperimentale', 'title="Experimental rule: listed, it does not count in the level until its precision has been measured">experimental')}</span>` : ''}${fs.some(x => x.worst_case?.length) ? `<br><span class="chip deduced" title="${c.worst_case ? L('Componente che ASCESA non conosce: gravità nel caso peggiore, non conta nel livello del report', 'A component ASCESA does not know: severity in the worst case, it does not count in the level of the report') : L('In parte si basa sul caso peggiore assunto per un componente che ASCESA non conosce', 'Part of it rests on the worst case assumed for a component ASCESA does not know')}">${L('componente sconosciuto', 'unknown component')}</span>` : ''}${ch ? `<br>${chip(CH_IT[ch])}${originOf(c.id) && originOf(c.id) !== 'environment' ? ` <span class="small" title="${esc(ORIG_IT[originOf(c.id)!][1])}">${esc(ORIG_IT[originOf(c.id)!][0])}</span>` : ''}` : ''}${imp && IMP_IT[imp] ? `<br>${chip(IMP_IT[imp])}` : ''}</span></summary>
<div class="body"><dl>
${c.confidence === 'uncertain' ? tbcBlock(fs) : ''}${L('<dt>Cosa significa</dt>', '<dt>What it means</dt>')}<dd>${again ? `<span class="small">${L(`Come per ${again}.`, `As for ${again}.`)}</span>` : esc(t(c.rule).summary)}</dd>
<dt>${fs.length > 1 ? L('Componenti coinvolti', 'Components involved') : pl ? L('Accessi', 'Access') : L('Percorso', 'Path')}</dt><dd>${fs.length > 1 ? `<ul class="ents">${fs.map(x => `<li><b>${esc(name(x.agent))}</b>: ${pathView(x)}</li>`).join('')}</ul>` : pathView(fs[0])}${pathsOfCauses([c.id]).length ? `<div class="small">${seeGraph(pathsOfCauses([c.id]))}</div>` : ''}</dd>
${storyOrWhy}
${L('<dt>Su cosa poggia</dt>', '<dt>What it rests on</dt>')}<dd class="small">${basisLine(fs)}</dd>
${restates ? '' : `${L('<dt class="obs">Dalla scansione</dt>', '<dt class="obs">From the scan</dt>')}<dd class="obs">${c.rule === 'R6' ? evidenceIt(fs[0], fs.map(x => name(x.agent))) : fs.map(x => evidenceIt(x)).join('<br>')}</dd>`}
${asm.length ? `${L('<dt>Da sapere</dt>', '<dt>Good to know</dt>')}<dd>${asm.map(esc).join('<br>')}</dd>` : ''}
${decl.length ? `${L('<dt class="decl">Dalle tue risposte</dt>', '<dt class="decl">From your answers</dt>')}<dd class="decl">${decl.join('<br>')}</dd>` : ''}
${remedy(c.rule, fs, c.id, again)}
${t(c.rule).check && !again ? `${L('<dt>Quando non è più presente</dt>', '<dt>When it is gone</dt>')}<dd class="small">${esc(t(c.rule).check!)}</dd>` : ''}
${fs.some(x => x.severity !== x.base_severity) ? L(`<dt>Gravità</dt><dd>ridotta da ${SEV_IT[fs[0].base_severity].toLowerCase()} perché approvi ogni azione</dd>`, `<dt>Severity</dt><dd>lowered from ${SEV_IT[fs[0].base_severity].toLowerCase()} because you approve every action</dd>`) : ''}
${L('<dt>Riferimenti</dt>', '<dt>References</dt>')}<dd>${esc(fs[0].refs.join(', '))}</dd>
</dl><details class="plain tech">${L(`<summary>Identificativi tecnici</summary><p class="small">Causa <code>${esc(c.id)}</code> · regola ${esc(c.rule)} · rilievi`, `<summary>Technical identifiers</summary><p class="small">Cause <code>${esc(c.id)}</code> · rule ${esc(c.rule)} · findings`)} ${fs.map(x => `<code>${esc(x.id)}</code>`).join(', ')}${L('<br>Componenti: ', '<br>Components: ')}${[...new Set(fs.flatMap(x => [...(x.agent ? [x.agent] : []), ...x.path]))].map(id => `<code>${esc(id)}</code>`).join(' ')}</p></details></div></details>`;
  }).join('');
  // Controls run (2.1): every rule with the outcome on each subject. No findings means something only next to this list.
  const adv = rules.advisories;
  const controlsBox = `<section id="controlli">${L(`<h2>Controlli eseguiti</h2><p class="lead">${coverageLine} I controlli falliti sono le cause elencate sopra. “Superato” vale solo per ciò che la configurazione mostra; un componente non visibile dal computer è “non valutato”, mai superato.</p>`, `<h2>Checks run</h2><p class="lead">${coverageLine} The checks that failed are the causes listed above. “Passed” holds only for what the configuration shows; a component that cannot be seen from the computer is “not assessed”, never passed.</p>`)}
<p class="small">${adv ? L(`Vulnerabilità note: archivio ${esc(adv.source)}, aggiornato al ${esc(adv.updated)}, ${plural(adv.advisories.length, 'avviso', 'avvisi')} per ${plural(adv.packages_checked.length, 'pacchetto', 'pacchetti')} del catalogo. Un avviso pubblicato dopo quella data non è nel confronto.`, `Known vulnerabilities: archive ${esc(adv.source)}, updated on ${esc(adv.updated)}, ${plural(adv.advisories.length, 'advisory', 'advisories')} for ${plural(adv.packages_checked.length, 'package', 'packages')} of the catalog. An advisory published after that date is not in the comparison.`) : L('Archivio delle vulnerabilità note non disponibile: il confronto delle versioni non è stato fatto.', 'The archive of known vulnerabilities is not available: versions were not compared.')} ${rules.malicious ? L(`Pacchetti malevoli noti: elenco ${esc(rules.malicious.source)}, aggiornato al ${esc(rules.malicious.updated)}, controllato su tutti i pacchetti dei server, anche fuori dal catalogo.`, `Known malicious packages: list ${esc(rules.malicious.source)}, updated on ${esc(rules.malicious.updated)}, checked against all the packages of the servers, also the ones outside the catalog.`) : L('Elenco dei pacchetti malevoli non disponibile: il controllo non è stato fatto.', 'The list of malicious packages is not available: the check was not made.')}</p>
<details class="plain">${L('<summary>Esito di ogni controllo</summary>', '<summary>Outcome of every check</summary>')}<div class="tablewrap"><table class="scale"><thead><tr>${L('<th>Regola</th><th>Controllo</th><th>Esito per elemento</th>', '<th>Rule</th><th>Check</th><th>Outcome for each element</th>')}</tr></thead><tbody>${rules.rules.map(r => {
    const mine = ctl.filter(k => k.rule === r.id);
    const groups = new Map<string, { o: string; note?: string; subs: string[] }>();
    for (const k of mine) { const key = `${k.outcome}|${k.note ?? ''}`, g = groups.get(key) ?? { o: k.outcome, note: k.note, subs: [] }; if (k.subject !== '-') g.subs.push(name(k.subject)); groups.set(key, g); }
    return `<tr><td><b>${esc(r.id)}</b></td><td class="small">${esc(t(r.id).title)}<br>${(['failed', 'passed', 'not-evaluated', 'not-applicable'] as const).filter(o => cnt(r.id, o)).map(o => `${cnt(r.id, o)} ${OUTC[o][0]}`).join(' · ')}</td><td class="small">${[...groups.values()].map(g => `${chip(OUTC[g.o])} ${esc(list(g.subs))}${g.note ? ` <span class="small">(${esc(g.note)})</span>` : ''}`).join('<br>')}</td></tr>`;
  }).join('')}</tbody></table></div></details></section>`;
  // Said once for all the causes: uncertain elements, catalog entries without a source, how declarations count.
  const allUnc = [...new Map(f.flatMap(x => x.uncertain).filter(u => u.source !== 'declared').map(u => [`${u.item}|${u.source}`, u] as [string, typeof u])).values()];
  const allUnver = [...new Set(f.flatMap(x => x.unverified ?? []))];
  const uncBy = (s: string) => allUnc.filter(u => u.source === s).map(u => u.item);
  const onceNote0 = [allUnc.length ? `${L('<b>Elementi incerti</b>, da cui dipendono le cause marcate così: ', '<b>Uncertain elements</b>, which the causes marked like this rest on: ')}${[['catalog', L('dedotti dal catalogo', 'inferred from the catalog')], ['trace', L('visti solo come traccia', 'seen only as a trace')], ['config', L('rilevati', 'detected')]].filter(([s]) => uncBy(s).length).map(([s, l]) => `${l}: ${esc(list(uncBy(s)))}`).join('; ')}.` : '',
    allUnver.length ? `${L('<b>Voci del catalogo non verificate</b> (bozze, senza fonte dichiarata o con la revisione più vecchia di sei mesi), da confermare sulla documentazione dello strumento: ', '<b>Catalog entries not verified</b> (drafts, without a stated source or with a review older than six months), to be confirmed in the documentation of the tool: ')}${allUnver.map(e => `<code>${esc(e)}</code>`).join(', ')}.` : '',
    f.some(x => x.uncertain.some(u => u.source === 'declared') || x.declared) || [...grants.values()].some(g => g.grantee.kind === 'other') ? L('Le tue risposte al questionario affiancano le evidenze: non ne alzano la confidenza.', 'Your answers to the questionnaire stand next to the evidence: they do not raise its confidence.') : '']
    .filter(Boolean).map(s => `<p class="small">${s}</p>`).join('');
  const onceNote = onceNote0 ? `<details class="plain">${L('<summary>Elementi incerti e voci da confermare</summary>', '<summary>Uncertain elements and entries to be confirmed</summary>')}${onceNote0}</details>` : '';
  const expand = `<p class="expand"><button class="btn" type="button" ${L('data-expand="open">Espandi tutti</button> <button class="btn" type="button" data-expand="close">Comprimi tutti</button>', 'data-expand="open">Expand all</button> <button class="btn" type="button" data-expand="close">Collapse all</button>')}</p>`;
  const compIds = uniqS(f.map(x => x.agent ?? '').filter(Boolean));
  const compFilter = compIds.length > 1 ? `<label class="small cfsel">${L('Componente: <select data-compf><option value="">Tutti</option>', 'Component: <select data-compf><option value="">All</option>')}${compIds.map(id => `<option value="${esc(id)}">${esc(name(id))}</option>`).join('')}</select></label>` : '';
  // Filter by severity (dashboard): the choice sits on the body, so it survives a redraw.
  const SEVF_PL: Record<string, string> = L({ crit: 'Critiche', high: 'Alte', med: 'Medie', info: 'Info' }, { crit: 'Critical', high: 'High', med: 'Medium', info: 'Info' });
  const sevPresent = uniqS(C.map(c => SEV_CLASS[c.severity]));
  const sevFilter = sevPresent.length > 1 ? `<div class="pick" role="group" ${L('aria-label="Filtra per gravità"><span class="small">Gravità:</span><button type="button" data-sevf="" aria-pressed="true">Tutte</button>', 'aria-label="Filter by severity"><span class="small">Severity:</span><button type="button" data-sevf="" aria-pressed="true">All</button>')}${sevPresent.map(k => `<button type="button" data-sevf="${k}" aria-pressed="false">${SEVF_PL[k]} (${C.filter(c => SEV_CLASS[c.severity] === k).length})</button>`).join('')}</div>` : '';
  return `
<section id="rilievi-cause">${L(`<h2>Rilievi</h2><p class="lead">${plural(res.causes.length, 'causa', 'cause')} (${plural(f.length, 'rilievo', 'rilievi')}), dalla più grave. I rilievi con la stessa causa sono raggruppati; clicca una riga per il dettaglio.</p>`, `<h2>Findings</h2><p class="lead">${plural(res.causes.length, 'cause', 'causes')} (${plural(f.length, 'finding', 'findings')}), from the most severe. Findings with the same cause are grouped; click a row for the details.</p>`)}${severityBox}<div class="filters">${sevFilter}${compFilter}</div>${onceNote}${expand}${findings ? `<div class="chead">${L('<span title="Gravità della combinazione in sé; sotto, quando è diverso, il livello del rischio che ne deriva qui">Gravità</span><span>Rilievo</span><span>Componente</span><span>Perché</span><span>Certezza</span>', '<span title="Severity of the combination in itself; below, when it is different, the level of the risk it causes here">Severity</span><span>Finding</span><span>Component</span><span>Why</span><span>Certainty</span>')}</div>${findings}` : L('<p>Nessuno.</p>', '<p>None.</p>')}</section>
${controlsBox}
${res.possible_agents.length ? `<section>${L('<h2>Possibili agenti</h2><p class="lead">Un solo segnale: non li abbiamo valutati. Se sono agenti, confermalo nel questionario.</p>', '<h2>Possible agents</h2><p class="lead">One signal only: we did not assess them. If they are agents, confirm it in the questionnaire.</p>')}<ul>${res.possible_agents.map(pa => `<li><b>${esc(pa.name)}</b> <code>${esc(pa.path)}</code> <span class="small">${esc(pa.evidence.map(e => SIGNAL_IT[e] ?? e).join(', '))}</span></li>`).join('')}</ul></section>` : ''}`;
}
