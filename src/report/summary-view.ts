/* Sintesi, for whoever decides, in three steps (0.8): the level with the sentence that explains it, what to do first, the
   numbers. Names, never the codes of rules and controls: those are in the other tabs. */
import type { Analysis } from '../engine/analysis.ts';
import type { Risk } from '../engine/risk.ts';
import { unknownOf } from '../engine/engine.ts';
import { esc, few, inputKind, REMEDY_START, RISK_KIND } from './glossary.ts';
import { riskSplit } from './scope.ts';
import { cap1, list, plural, RL_CLASS, RL_IT, tentBelow, THR_IT, uniqS } from './view.ts';
import type { View } from './view.ts';

export function summaryTab(view: View): string {
  const { an, res, C, answers, byId, goto, name, platforms, subagents, productLine, rowLabel, blank, unseen, ctlRules, fullR, partR, noneR, levelClass, levelWord, levelTent, levelFirst, worstNames, wcLevel, gaps } = view;
  const K = an.knowledge, remRows = an.remediation;
  // The risks in three groups (2026-12-12): the hero says the level with the confirmed risks only. What the report is
  // and is not goes to the AI document and to About, not to the summary.
  const split = riskSplit(an, unseen.length), confirmedOnly = split.confirmedLevel ? RL_IT[split.confirmedLevel].toLowerCase() : 'nessun rischio';
  const above = (an.risks ?? []).filter(r => r.above && !r.experimental && !r.worst_case);
  const ofKind = (k: string) => above.filter(r => r.kind === k);
  const DATA_S: Record<string, string> = { credentials: 'credenziali', third: 'dati personali di clienti o di altre persone', economic: 'dati economici', personal: 'dati personali propri' };
  const dataOfRisks = (rs: Risk[]) => [...new Set(rs.flatMap(r => r.consequence.data))].map(d => DATA_S[d]).filter((x): x is string => !!x);
  const leakR = ofKind('leak'), integR = ofKind('integrity'), instrR = ofKind('instructions'), credR = (an.risks ?? []).filter(r => r.kind === 'credential');
  const entry = uniqS(leakR.concat(integR).flatMap(r => byId.get(r.agent ?? '')?.items.filter(i => i.caps.includes('U')).map(i => inputKind(i.name)) ?? []));
  const what = dataOfRisks(leakR);
  const hasFactor = (rs: Risk[], code: string) => rs.some(r => r.likelihood.factors.some(x => x.code === code));
  // How the actions are confirmed is said once, here: the least controlled among these risks.
  const APPROVAL_SAY: [string, string][] = [['approval-no', ', senza che nessuno confermi'], ['approval-partial', ', e alcune azioni non chiedono conferma'], ['approval-unverified', ', e dalla configurazione non risulta se le azioni chiedono conferma'],
    ['approval-filtered', ': le azioni le controlla un modello, che chiede a te solo per alcune'], ['approval-yes', ', se chi conferma non legge cosa approva']];
  const acting = [...leakR, ...integR, ...instrR], approvalSay = APPROVAL_SAY.find(([code]) => hasFactor(acting, code))?.[1] ?? '';
  const stake = !above.length ? (an.risks.length ? 'Con la configurazione attuale non ci sono rischi sopra la soglia di accettazione.' : blank ? 'Nessun rischio in ciò che ASCESA ha potuto leggere.' : 'Con la configurazione attuale non abbiamo rilevato rischi.')
    : !acting.length ? `Con la configurazione attuale ${above.length === 1 ? 'c’è un rischio' : `ci sono ${above.length} rischi`} sopra la soglia di accettazione: ${list(uniqS(above.map(r => RISK_KIND[r.kind].toLowerCase())))}.`
    : `Con la configurazione attuale, ${entry.length ? `un contenuto scritto da altri (${list(entry.slice(0, 3))})` : 'un contenuto scritto da altri'} può ${[leakR.length ? `far uscire ${what.length ? list(what.slice(0, 2)) : 'i dati che gli agenti vedono'}` : '', integR.length ? 'far compiere azioni che non si annullano' : '', instrR.length && !leakR.length && !integR.length ? 'alterare le istruzioni degli agenti' : ''].filter(Boolean).join(' e ')}${approvalSay}.`;
  const lvN = (l: string) => (an.risks ?? []).filter(r => r.level === l).length;
  const LV_PL: Record<string, [string, string]> = { high: ['alto', 'alti'], medium: ['medio', 'medi'], low: ['basso', 'bassi'] };
  const exposedPlatforms = platforms.filter(pl => above.some(r => r.client === pl.id)).length;
  const ctlEval = an.compliance ? an.compliance.controls.filter(c => c.deviation).length : 0;
  const normsTouched = an.compliance ? an.compliance.norms.filter(n => n.applies !== 'no' && n.refs.some(r => r.inScope && r.deviation)).map(n => n.name) : [];
  // Tiles of the summary (2026-12-12): label, number and a small drawing of the same number; the text stays for screen
  // readers and the AI document, the drawing is hidden from them.
  const kpi = (label: string, n: string, art: string, sub = '', cls = '') => `<div class="stat kpi ${cls}"><span>${label}</span><b>${n}</b>${art}${sub ? `<small>${sub}</small>` : ''}</div>`;
  const kbar = (segs: [number, string][], total: number) => `<span class="kbar" aria-hidden="true">${segs.filter(([v]) => v > 0 && total > 0).map(([v, c]) => `<i class="${c}" style="width:${Math.round((v / total) * 1000) / 10}%"></i>`).join('')}</span>`;
  const kring = (v: number) => `<svg class="kring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9155" class="kr0"/><circle cx="18" cy="18" r="15.9155" class="kr1" stroke-dasharray="${Math.max(0, Math.min(100, v))} 100" transform="rotate(-90 18 18)"/></svg>`;
  const sayList = [
    leakR.length ? `<li><b>${RISK_KIND.leak}.</b> ${leakR.length === 1 ? '1 piattaforma può essere spinta' : `${leakR.length} piattaforme possono essere spinte`} da un contenuto esterno a inviare fuori ${esc(what.length ? list(what) : 'i dati che vedono')}.</li>` : '',
    integR.length ? `<li><b>${RISK_KIND.integrity}.</b> ${integR.length === 1 ? '1 piattaforma può' : `${integR.length} piattaforme possono`} cancellare, sovrascrivere o pubblicare su istruzione di un contenuto esterno.</li>` : '',
    instrR.length ? `<li><b>${RISK_KIND.instructions}.</b> ${instrR.length === 1 ? '1 agente segue' : `${instrR.length} agenti seguono`} istruzioni che un componente esposto può riscrivere: l’alterazione resterebbe valida a ogni avvio.</li>` : '',
    ofKind('cloud').length ? `<li><b>${RISK_KIND.cloud}.</b> ${plural(ofKind('cloud').length, 'cartella è aperta', 'cartelle sono aperte')} a sessioni o routine che lavorano con richieste non visibili dal computer.</li>` : '',
    credR.length ? `<li><b>${RISK_KIND.credential}.</b> ${credR.length === 1 ? '1 credenziale è scritta' : `${credR.length} credenziali sono scritte`} in chiaro in file di configurazione.</li>` : '',
    ofKind('supply').length ? `<li><b>${RISK_KIND.supply}.</b> ${plural(ofKind('supply').length, 'piattaforma avvia', 'piattaforme avviano')} pacchetti senza versione fissata o con vulnerabilità note.</li>` : '',
  ].filter(Boolean).join('');
  const rd = an.diff;
  const prevLine = rd?.risksUnknown ? 'Rischi non confrontabili con la scansione precedente: è di una versione di ASCESA che non li conservava.' : rd && an.risks.length
    ? (() => { const v = Object.values(rd.byRisk); return `Rispetto alla scansione precedente: ${plural(v.filter(x => x === 'new').length, 'rischio nuovo', 'rischi nuovi')} · ${v.filter(x => x !== 'new').length} presenti anche prima · ${plural(rd.risksGone.length, 'non più presente', 'non più presenti')}.`; })() : '';
  // Where the risks are: each component with its risks by name, the worst first; each one opens in the register.
  const placeOf = (r: Risk) => r.agent ?? r.client ?? r.subject;
  const places = [...(an.risks ?? []).reduce((m, r) => { const k = placeOf(r), xs = m.get(k) ?? []; if (!xs.some(x => x.kind === r.kind)) m.set(k, [...xs, r]); return m; }, new Map<string, Risk[]>())];
  const riskChip = (r: Risk) => `<a class="rchip ${RL_CLASS[r.level]}${r.experimental || r.worst_case ? ' unc' : ''}" href="#rischio-${esc(r.id)}" data-goto="rischi" data-scroll="rischio-${esc(r.id)}"${r.experimental || r.worst_case ? ` title="Non conta nel livello: ${r.experimental ? 'viene da una regola sperimentale' : 'è il caso peggiore di un componente sconosciuto'}"` : ''}>${esc(RISK_KIND[r.kind])} <small>${RL_IT[r.level].toLowerCase()}</small></a>`;
  const placeRow = ([k, rs]: [string, Risk[]]) => { const a = byId.get(k);
    return `<li><span class="pl"><b>${esc(name(k))}</b>${a?.parent ? ` <span class="small">agente su ${esc(name(a.parent))}</span>` : a && productLine(a) && productLine(a) !== a.name ? ` <span class="small">${esc(productLine(a))}</span>` : ''}</span><span class="rchips">${rs.map(riskChip).join(' ')}</span></li>`; };
  const MANY = 8;
  const placesBox = !places.length ? '' : `<section class="card" id="mappa"><h3>Dove sono i rischi</h3><p class="small">Per ogni componente, i rischi trovati e il loro livello. Clicca un rischio per vedere perché.${(an.risks ?? []).some(r => r.experimental || r.worst_case) ? ' Quelli tratteggiati non contano nel livello.' : ''}</p>
<ul class="places">${places.slice(0, MANY).map(placeRow).join('')}</ul>${places.length > MANY ? `<details class="plain"><summary>Altri ${places.length - MANY} componenti</summary><ul class="places">${places.slice(MANY).map(placeRow).join('')}</ul></details>` : ''}</section>`;
  // The risk that would remain after the decisions taken in the plan.
  const trS = an.treatment, decided = trS ? Object.values(trS.decisions).filter(Boolean).length : 0;
  const seenAll = !!an.assessed.complete;
  const lvBox = (l: string | null, tent: boolean) => `<b class="lv ${l ? RL_CLASS[l] : seenAll ? 'ok' : 'na'}">${l ? RL_IT[l] + tentBelow(tent) : seenAll ? 'Nessuno' : 'Nessuno tra quelli visti'}</b>`;
  const residual = !an || !trS || !decided ? '' : `<section class="card"><h3>Rischio che resterebbe</h3><p class="small">Dopo le decisioni del piano; vale solo per ciò che la scansione ha letto.</p>
<div class="resid"><div><span class="small">Oggi</span>${lvBox(an.risk.level, an.risk.tentative)}</div><span class="arr" aria-hidden="true">→</span><div><span class="small">Dopo il piano</span>${lvBox(trS.after.level, trS.after.tentative)}</div></div>
<p class="small">${plural(decided, 'azione decisa', 'azioni decise')} su ${remRows.length} del piano</p></section>`;
  // What to do first: the rows the analysis begins with, the risks they act on and the level if they were all applied.
  const start = an.start, first = remRows.filter(r => start?.keys.includes(r.key));
  // An action that stands here for what another one closes with it, more than for what it closes itself, says so.
  const SEV = ['critical', 'high', 'medium', 'low', 'review'], servesOf = (r: Analysis['remediation'][0]) => first.flatMap((x, i) => (x.after.includes(r.key) && SEV.indexOf(x.severity) < SEV.indexOf(r.severity) ? [i + 1] : []));
  const against = (r: Analysis['remediation'][0]) => { const serves = servesOf(r), ks = uniqS((an.risks ?? []).filter(x => x.causes.some(c => r.closes.includes(c) || r.lowers.includes(c))).map(x => RISK_KIND[x.kind].toLowerCase()));
    return `${ks.length ? `Contro: ${list(ks)}.` : 'Riduce l’esposizione.'}${serves.length ? ` Senza questa ${serves.length === 1 ? `l’azione ${serves[0]} non basta` : `le azioni ${serves.join(' e ')} non bastano`}.` : ''}${r.kind === 'cause' ? ` ${REMEDY_START[r.remedy ?? 'manual']}.` : ''}`; };
  // What a component not in the catalog does is still to be found out: after that action no level can be promised.
  const ask = uniqS(first.flatMap(r => (r.cause ? unknownOf(res, C.find(c => c.id === r.cause)!) : []))), atWorst = start?.after.worst_case_level;
  const startAfter = !an || !start || !first.length ? '' : (() => { const lv = start.after.level, now = an.risk.level, rest = remRows.length - first.length, single = first.length === 1;
    const more = rest ? ` ${rest === 1 ? 'L’altra azione è' : `Le altre ${rest} azioni sono`} nel ${goto('raccomandazioni', 'piano di rimedio')}.` : '';
    if (first.every(r => r.remedy === 'applied')) return `<p class="small">Qui ASCESA non ha altre modifiche da proporre: ${single ? 'il rimedio c’è' : 'i rimedi ci sono'} già e il livello${now ? `, ${RL_IT[now].toLowerCase()},` : ''} ne tiene conto. Quello che resta lo decidi tu.${more}</p>`;
    // A row that points to a cause lists more than one remedy: the simulation applied them all.
    const so = `${single ? 'Fatta questa' : first.length === 2 ? 'Fatte queste due' : 'Fatte queste tre'}${first.some(r => r.remedy === 'closes') ? ', con tutti i rimedi indicati' : ''}`;
    const then = !now ? '' : !lv ? `${so}, non resterebbe nessun rischio tra quelli valutati` : lv === now ? `${so}, il livello resterebbe ${RL_IT[lv].toLowerCase()}${start.after.above < an.risk.above ? `, con ${plural(start.after.above, 'rischio', 'rischi')} sopra la soglia invece di ${an.risk.above}` : `: da ${single ? 'sola non basta' : 'sole non bastano'} ad abbassarlo`}` : `${so}, il livello passerebbe da ${RL_IT[now].toLowerCase()} ${lv === 'high' ? 'ad' : 'a'} <b>${RL_IT[lv].toLowerCase()}</b>`;
    const open = !ask.length ? '' : `dipende da che cosa ${ask.length === 1 ? 'fa' : 'fanno'} ${esc(few(ask))}${atWorst ? ` e nel caso peggiore sarebbe <b>${RL_IT[atWorst].toLowerCase()}</b>` : ''}. `;
    const said = !then ? '' : ask.length && !lv ? `${so}, rilancia la scansione: il livello ${open}` : `${then}: è calcolato su una copia della tua configurazione${start.after.tentative ? ' e dipende da elementi da confermare' : ''}. ${open ? `Poi ${open}` : ''}`;
    return `<p class="small">${said}${more.trim()}</p>`; })();
  const startList = !an ? '' : first.length ? `<div class="card"><ol class="startl">${first.map((r, i) => `<li><span class="stepn" aria-hidden="true">${i + 1}</span><span><b>${esc(rowLabel(r))}</b><br><span class="small">${esc(against(r))}</span></span>${goto('raccomandazioni', 'Decidi →')}</li>`).join('')}</ol>${startAfter}</div>`
    : `<div class="card"><p>${blank ? 'Prima ASCESA deve poter leggere quello che manca, indicato qui sopra: sistema i file che non si leggono, poi rilancia la scansione.' : 'Niente: non ci sono cause aperte.'}</p></div>`;
  const profiled = !!answers?.context?.use, one = worstNames.length === 1;
  return `
<div id="decide">
<h2 class="step">Quanto rischi</h2>
<div class="kpis lvl">
  <div class="stat hero ${levelClass}"><span class="label">Rischio generale</span><span class="hrow"><span class="ring" aria-hidden="true">!</span><span class="hcol"><span class="level ${levelClass}">${esc(levelWord)}${tentBelow(levelTent)}</span>${split.toVerify && split.confirmedLevel !== an.risk.level ? `<small class="conf">Con i soli rischi confermati: <b class="lvtxt ${split.confirmedLevel ? RL_CLASS[split.confirmedLevel] : 'ok'}">${esc(cap1(confirmedOnly))}</b></small>` : ''}${levelFirst ? `<small class="why">${levelFirst} ${goto('rischio-metodo', 'Come si calcola')}</small>` : ''}${worstNames.length ? `<small class="unknown-note">${one ? '1 componente sconosciuto' : `${worstNames.length} componenti sconosciuti`}: ${wcLevel ? `nel caso peggiore il livello sarebbe ${RL_IT[wcLevel].toLowerCase()}` : 'anche nel caso peggiore il livello non cambierebbe'}.</small>` : ''}</span></span></div>
  <section class="card"><h3>Cosa si rischia</h3><p class="stake">${esc(stake)}</p>${sayList ? `<ul class="risk-say">${sayList}</ul>` : ''}${prevLine ? `<p class="small">${prevLine}</p>` : ''}</section>
</div>
${gaps ? `<p class="note gaps">${esc(gaps)}</p>` : ''}
<h2 class="step">Cosa fare per primo</h2>
${startList}
<h2 class="step">I numeri</h2>
<div class="kpis nums">
  ${kpi('Rischi sopra la soglia', `${above.length}<small> su ${an.risks.length}</small>`, kbar([[above.length, 'crit']], an.risks.length), `soglia: ${THR_IT[an.threshold]}`, above.length ? 'crit' : '')}
  ${kpi(lvN('critical') === 1 ? 'Rischio critico' : 'Rischi critici', String(lvN('critical')), kbar((['critical', 'high', 'medium', 'low'] as const).map(l => [lvN(l), RL_CLASS[l]]), an.risks.length), (['high', 'medium', 'low'] as const).map(l => `${lvN(l)} ${LV_PL[l][lvN(l) === 1 ? 0 : 1]}`).join(' · '), lvN('critical') ? 'crit' : '')}
  ${kpi('Piattaforme con rischi sopra soglia', `${exposedPlatforms}<small> su ${platforms.length}</small>`, kbar([[exposedPlatforms, 'high']], platforms.length), subagents.length ? plural(subagents.length, 'agente in tutto', 'agenti in tutto') : 'nessun agente con istruzioni proprie')}
  ${kpi('Controlli tecnici valutati', `${fullR.length + partR.length}<small> su ${ctlRules.length}</small>`, kbar([[fullR.length, 'seen'], [partR.length, 'part']], ctlRules.length), `quanto è stato guardato, non un voto${partR.length || noneR.length ? `: ${partR.length} solo in parte, ${noneR.length} non valutati` : ''}`)}
  ${kpi(ctlEval === 1 ? 'Controllo con scostamento' : 'Controlli con scostamento', String(ctlEval), profiled && normsTouched.length ? `<span class="kchips">${normsTouched.map(n => `<span class="chip">${esc(n)}</span>`).join('')}</span>` : '', !profiled ? 'quali norme ti riguardano lo dicono le risposte sul contesto' : normsTouched.length ? '' : 'nessuna norma toccata', ctlEval ? 'high' : '')}
  ${kpi('Indice di conoscenza', K?.answered ? `${K.score ?? '—'}<small>/100</small>` : '—', K?.answered && K.score !== null && K.score !== undefined ? kring(K.score) : '', K?.answered ? plural(K.counts.contradicted, 'convinzione da correggere', 'convinzioni da correggere') : answers && Object.keys(answers).some(k => k !== 'version' && k !== 'meta') ? 'blocco «Quanto conosci i tuoi agenti» senza risposte' : 'questionario non compilato', 'kn')}
</div>
${placesBox}
${residual}
</div>`;
}
