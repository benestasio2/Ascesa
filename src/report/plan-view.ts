/* Piano di rimedio: the actions as suggestions, a basic decision on each, and the situation the decisions lead to. */
import type { Analysis } from '../engine/analysis.ts';
import type { Risk } from '../engine/risk.ts';
import { esc, notCounted, planOrder, REMEDY_SAYS } from './glossary.ts';
import { EXIT_IT, EXIT_ORDER, list, plural, RL_CLASS, RL_IT, SEV_CLASS, SEV_IT, stat, tentBelow } from './view.ts';
import type { View } from './view.ts';

export function planTab(view: View): string {
  const { an, assets, C, res, t, goto, name, causeTitle, riskTitle, rowLabel, NONE_IT, chokesL, pathsOfCauses, seeGraph } = view;
  const remRows = an.remediation;
  const TREAT: [string, string][] = [['', 'Da decidere'], ['remediated', 'Rimediato'], ['accepted', 'Accettato'], ['not-applicable', 'Non applicabile']];
  const tr = an.treatment, order = planOrder(remRows, an.start?.keys);
  const num = new Map(remRows.map((r, i) => [r.key, i + 1]));
  // Short: rule and component, the full title on hover; the details are one click away.
  const shortLinks = (ids: string[]) => `<ul class="closes">${ids.map(id => { const c = C.find(x => x.id === id)!; return `<li>${goto('causa-' + id, `<span title="${esc(causeTitle(id))}">${esc(c.rule)} · ${esc(list(c.entities.map(name)) || t(c.rule).title)}</span>`)}</li>`; }).join('')}</ul>`;
  const nums = (ks: string[]) => { const ns = ks.map(k => num.get(k)).filter((n): n is number => !!n).sort((x, y) => x - y); return ns.length === 1 ? `all’azione ${ns[0]}` : `alle azioni ${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}`; };
  const lowersText = (r: Analysis['remediation'][0]) => (r.lowers.length ? `abbassa la gravità, senza chiudere:${shortLinks(r.lowers)}` : '');
  const closesText = (r: Analysis['remediation'][0]) => r.kind === 'cause' ? `${REMEDY_SAYS[r.remedy ?? 'manual']}:${shortLinks([r.cause!])}${r.closes.length > 1 ? `chiudono anche:${shortLinks(r.closes.filter(id => id !== r.cause))}` : ''}`
    : r.closes.length ? [r.closesAlone.length ? `da sola:${shortLinks(r.closesAlone)}` : '', r.closesWith.length ? `insieme ${nums(r.after)}:${shortLinks(r.closesWith)}` : '', lowersText(r)].filter(Boolean).join('')
    : r.lowers.length ? lowersText(r) : r.findings > 0 ? `riduce l’esposizione (${plural(r.findings, 'rilievo', 'rilievi')} in meno), non chiude cause` : 'abbassa la gravità dei rilievi, non chiude cause';
  /* Exits a change closes (2026-12-14): removing a tool closes the channels it sends through; the network sandbox
     closes the web. Information only, from the same channels the graph draws. */
  const exitsClosed = (r: Analysis['remediation'][0]) => {
    if (r.kind !== 'change') return [];
    const ch = new Set<string>();
    for (const id of r.ids) {
      if (id.startsWith('sandbox:')) ch.add('web');
      const m = id.match(/^item:([^|]+)\|(.+)$/);
      if (m) res.agents.filter(a => a.client === m[1]).flatMap(a => a.items).filter(it => it.entry === m[2] && it.caps.includes('E')).forEach(it => (it.channels ?? ['unknown']).forEach(x => ch.add(x)));
    }
    return EXIT_ORDER.filter(x => ch.has(x));
  };
  // A long setting name (sandbox.filesystem.denyWrite) goes to a new line after one of its dots, not in the middle of a word.
  const breakable = (html: string) => html.replace(/\w+(?:\.\w+)+/g, k => (k.length > 18 ? k.replace(/\./g, '.<wbr>') : k));
  const planRow = (r: Analysis['remediation'][0], i: number) => {
    const k = r.key, cur = tr?.decisions[k] ?? '';
    const again = assets.prevTreatment?.[k] === 'remediated' ? '<div class="again">Dichiarato rimediato nello scan precedente ma ancora presente.</div>' : '';
    const loss = r.kind === 'cause' ? `Dipende dal rimedio che scegli tra quelli indicati nella ${goto('causa-' + r.cause, 'causa')}.` : esc(r.loss.join(' ')) || '—';
    const notes = [r.counts ? '' : notCounted(r.closes.map(id => C.find(c => c.id === id)!)), r.tentative ? '<b title="Riguarda un elemento non letto nella configurazione (catalogo, traccia o risposta)" tabindex="0">Da confermare prima</b> (elemento non letto)' : '', r.combined ? 'Modifiche da fare insieme' : '', r.avoid ? 'Evita il rischio: toglie uno strumento' : '',
      exitsClosed(r).length ? `Chiude l’uscita: ${esc(list(exitsClosed(r).map(x => EXIT_IT[x])))}` : ''].filter(Boolean);
    const ck = r.kind === 'change' && r.ids.length === 1 ? chokesL.find(x => x.id === r.ids[0]) : undefined;
    const see = ck ? seeGraph([], ck.id) : seeGraph(pathsOfCauses(r.kind === 'cause' ? [r.cause!] : [...r.closes, ...r.lowers]));
    return `<tr data-dec="${cur ? 'yes' : 'no'}"><td class="num">${i + 1}</td><td><b>${breakable(esc(rowLabel(r)))}</b></td>
<td class="desc">${notes.map(x => `<div class="small">${x}</div>`).join('')}${again}${see ? `<div class="small">${see}</div>` : ''}${notes.length || again || see ? '' : '<span class="small">—</span>'}</td>
<td><span class="sev ${SEV_CLASS[r.severity]}">${esc(SEV_IT[r.severity])}</span><div class="small">${closesText(r)}</div></td><td class="small">${loss}</td>
<td><select data-treat="${esc(k)}" aria-label="Gestione del rischio per l’azione ${i + 1}">${TREAT.map(([v, l]) => `<option value="${v}"${cur === v ? ' selected' : ''}>${l}</option>`).join('')}</select></td></tr>`;
  };
  const riskLine = (r: Analysis['treatment']['accepted'][0]) => `<li><span class="sev ${RL_CLASS[r.level]}">${RL_IT[r.level]}</span> ${esc(riskTitle(r as Risk))}${r.above ? ' <span class="small">(sopra la soglia)</span>' : ''}</li>`;
  const lvTxt = (l: string | null, tent: boolean) => (l ? esc(RL_IT[l]) + tentBelow(tent) : NONE_IT);
  const anyRem = !!tr && Object.values(tr.decisions).includes('remediated');
  const accN = tr ? Object.values(tr.decisions).filter(d => d !== 'remediated').length : 0;
  const situation = `<section id="situazione"><h2>Situazione dopo le tue decisioni</h2>
<div class="stats">${stat(lvTxt(an.risk.level, an.risk.tentative), 'rischio oggi', `${an.risk.above} sopra la soglia`, an.risk.level ? RL_CLASS[an.risk.level] : '')}${stat(tr.after.level ? lvTxt(tr.after.level, tr.after.tentative) : `Nessuno${tentBelow(tr.after.tentative)}`, 'rischio dopo i rimedi', anyRem ? `${tr.after.above} sopra la soglia tra i rischi valutati, senza quelli accettati${tr.after.worst_case_level ? `; nel caso peggiore, per i componenti sconosciuti, ${RL_IT[tr.after.worst_case_level].toLowerCase()}` : ''}` : 'nessuna azione segnata come rimediata', tr.after.level ? RL_CLASS[tr.after.level] : '')}${stat(String(tr.accepted.length), tr.accepted.length === 1 ? 'rischio accettato per intero' : 'rischi accettati per intero', `${plural(accN, 'azione accettata', 'azioni accettate')} o non applicabili`)}${stat(String(tr.undecided), tr.undecided === 1 ? 'azione da decidere' : 'azioni da decidere', `su ${remRows.length}`)}</div>
<p class="small basis"><b>Rischi accettati per intero</b>: quelli di cui hai accettato (o segnato non applicabili) tutte le azioni. Restano tali e quali e restano nel registro. Un rischio con anche una sola azione non accettata resta aperto.</p>${tr.accepted.length ? `<ul class="risk-say">${tr.accepted.map(riskLine).join('')}</ul>` : '<p class="small">Nessuno.</p>'}
<p class="small">Situazione ipotetica, come se le azioni segnate «Rimediato» fossero fatte: quella reale la dice la prossima scansione. Il rischio dopo i rimedi non conta i rischi accettati, che però non spariscono. Vale solo per ciò che la scansione ha letto: quello che non ha visto (per esempio connettori dell’account, routine e skill nel cloud) resta fuori, vedi «Cosa non abbiamo visto». Se poggia su azioni «da confermare prima», è da confermare anche la previsione.</p>
<p><button class="btn" type="button" data-treat-save>Salva le decisioni</button> <span class="small" id="treat-msg" role="status"></span></p></section>`;
  return remRows.length ? `<section id="raccomandazioni"><h2>Piano di rimedio: ${plural(remRows.length, 'azione consigliata', 'azioni consigliate')}</h2><p class="lead">Le azioni sono suggerimenti${order ? `, in quest’ordine: ${order}` : ''}. Prima di applicarle guarda cosa cambiano e se vanno bene per come usi gli agenti. Per ogni azione scegli come gestisci il rischio.</p><div class="planbar"><div class="pick" role="group" aria-label="Azioni da mostrare"><span class="small">Mostra:</span><button type="button" data-planf="" aria-pressed="true">Tutte</button><button type="button" data-planf="no" aria-pressed="false">Da decidere (${remRows.filter(r => !tr?.decisions[r.key]).length})</button><button type="button" data-planf="yes" aria-pressed="false">Decise (${remRows.filter(r => tr?.decisions[r.key]).length})</button></div><button class="btn pri" type="button" data-treat-save>Salva decisioni (answers.json)</button></div>
<div class="tablewrap flat"><table class="plan list"><thead><tr><th>#</th><th>Azione</th><th>Descrizione</th><th>Cosa chiude</th><th>Cosa perdi</th><th class="treat">Gestione</th></tr></thead><tbody>${remRows.map(planRow).join('')}</tbody></table></div>
<p class="small"><b>Rimediato</b>: hai fatto la modifica; la prossima scansione lo verifica. <b>Accettato</b>: lasci le cose come stanno e accetti il rischio. <b>Non applicabile</b>: per qualunque motivo l’azione non si può applicare nel tuo caso; indicandolo ti assumi il rischio che resta.</p></section>${situation}`
    : '<section id="raccomandazioni"><h2>Piano di rimedio</h2><p>Nessuna azione da fare: non ci sono cause aperte.</p></section>';
}
