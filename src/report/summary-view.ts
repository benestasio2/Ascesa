/* Sintesi, for whoever decides, in three steps (0.8): the level with the sentence that explains it, what to do first, the
   numbers. Names, never the codes of rules and controls: those are in the other tabs. */
import type { Analysis } from '../engine/analysis.ts';
import type { Risk } from '../engine/risk.ts';
import { foreign, unknownOf } from '../engine/engine.ts';
import { L, list, plural } from '../engine/lang.ts';
import { changesCard } from './changes.ts';
import { esc, few, inputKind, listedSays, REMEDY_START, RISK_KIND } from './glossary.ts';
import { inRoutine, possibleLevel, possibleNote, protects, riskSplit } from './scope.ts';
import { cap1, RL_CLASS, RL_IT, tentBelow, THR_IT, uniqS } from './view.ts';
import type { View } from './view.ts';

export function summaryTab(view: View): string {
  const { an, res, snap, C, answers, byId, goto, name, platforms, subagents, productLine, rowLabel, blank, unseen, ctlRules, fullR, partR, noneR, levelClass, levelWord, levelTent, levelFirst, possible, gaps, company } = view;
  const K = an.knowledge, remRows = an.remediation;
  // The risks in three groups (2026-12-12): the hero says the level with the confirmed risks only. What the report is
  // and is not goes to the AI document and to About, not to the summary.
  const split = riskSplit(an, unseen.length), confirmedOnly = split.confirmedLevel ? RL_IT[split.confirmedLevel].toLowerCase() : L('nessun rischio', 'no risk');
  const above = (an.risks ?? []).filter(r => r.above && !r.experimental && !r.worst_case);
  const ofKind = (k: string) => above.filter(r => r.kind === k);
  const DATA_S: Record<string, string> = L({ credentials: 'credenziali', third: 'dati personali di clienti o di altre persone', economic: 'dati economici', personal: 'dati personali propri' }, { credentials: 'credentials', third: 'personal data of customers or of other people', economic: 'financial data', personal: 'your own personal data' });
  const dataOfRisks = (rs: Risk[]) => [...new Set(rs.flatMap(r => r.consequence.data))].map(d => DATA_S[d]).filter((x): x is string => !!x);
  // Data that leaves because of a hidden instruction, and sessions a setting sends to an address of others: two things.
  const leaving = ofKind('leak'), rests = (r: Risk, rule: RegExp) => r.causes.some(id => rule.test(id)), leakR = leaving.filter(r => rests(r, /^R(?:1|2|7|28)-/)), sentR = leaving.filter(r => rests(r, /^R32-/));
  const sentTo = uniqS(sentR.flatMap(r => (snap.clients.find(c => c.id === r.client)?.endpoints ?? []).filter(foreign).map(e => e.host))), sentBy = uniqS(sentR.map(r => name(r.client)));
  const integR = ofKind('integrity'), instrR = ofKind('instructions'), credR = (an.risks ?? []).filter(r => r.kind === 'credential');
  const entry = uniqS(leakR.concat(integR).flatMap(r => byId.get(r.agent ?? '')?.items.filter(i => i.caps.includes('U')).map(i => inputKind(i.name)) ?? []));
  const what = dataOfRisks(leakR);
  const hasFactor = (rs: Risk[], code: string) => rs.some(r => r.likelihood.factors.some(x => x.code === code));
  // How the actions are confirmed is said once, here: the least controlled among these risks.
  const APPROVAL_SAY: [string, string][] = L([['approval-no', ', senza che nessuno confermi'], ['approval-partial', ', e alcune azioni non chiedono conferma'], ['approval-unverified', ', e dalla configurazione non risulta se le azioni chiedono conferma'],
    ['approval-filtered', ': le azioni le controlla un modello, che chiede a te solo per alcune'], ['approval-yes', ', se chi conferma non legge cosa approva']],
  [['approval-no', ', with nobody confirming'], ['approval-partial', ', and some actions do not ask for confirmation'], ['approval-unverified', ', and the configuration does not say whether actions ask for confirmation'],
    ['approval-filtered', ': a model checks the actions and asks you only about some'], ['approval-yes', ', if whoever confirms does not read what they approve']]);
  const acting = [...leakR, ...integR, ...instrR], said = APPROVAL_SAY.find(([code]) => hasFactor(acting, code)), sayOf = said ? acting.filter(r => hasFactor([r], said[0])) : [];
  // Only in cloud routines: there nobody is asked, whatever a model checks.
  const approvalSay = sayOf.length && sayOf.every(r => inRoutine(res, r.agent)) ? L(', in una routine del cloud dove nessuno conferma le azioni', ', in a cloud routine where nobody confirms the actions') : said?.[1] ?? '';
  // The components of a group of risks, by name: a few of them.
  const whoOf = (rs: Risk[]) => esc(few(uniqS(rs.map(r => name(r.agent ?? r.client ?? r.subject)))));
  const stake = !above.length ? (an.risks.length ? L('Con la configurazione attuale non ci sono rischi sopra la soglia di accettazione.', 'With the present configuration no risk is above your acceptance threshold.') : blank ? L('Nessun rischio in ciò che ASCESA ha potuto leggere.', 'No risk in what ASCESA could read.') : L('Con la configurazione attuale non abbiamo rilevato rischi.', 'With the present configuration we found no risk.'))
    : !acting.length && sentR.length ? L(`Con la configurazione attuale quello che passa nelle sessioni di ${list(sentBy)} (richieste, file letti, risposte) va a ${list(sentTo)}, ${sentTo.length === 1 ? 'un indirizzo che non è' : 'indirizzi che non sono'} di chi fa il prodotto.`, `With the present configuration what passes in the sessions of ${list(sentBy)} (requests, files read, answers) goes to ${list(sentTo)}, ${sentTo.length === 1 ? 'an address that does not belong' : 'addresses that do not belong'} to the maker of the product.`)
    : !acting.length ? L(`Con la configurazione attuale ${above.length === 1 ? 'c’è un rischio' : `ci sono ${above.length} rischi`} sopra la soglia di accettazione: ${list(uniqS(above.map(r => RISK_KIND[r.kind].toLowerCase())))}.`, `With the present configuration ${above.length === 1 ? 'one risk is' : `${above.length} risks are`} above your acceptance threshold: ${list(uniqS(above.map(r => RISK_KIND[r.kind].toLowerCase())))}.`)
    : L(`Con la configurazione attuale, ${entry.length ? `un contenuto scritto da altri (${entry.slice(0, 3).join(', ')})` : 'un contenuto scritto da altri'} può ${[leakR.length ? `far uscire ${what.length ? list(what.slice(0, 2)) : 'i dati che gli agenti vedono'}` : '', integR.length ? 'far compiere azioni che non si annullano' : '', instrR.length && !leakR.length && !integR.length ? 'alterare le istruzioni degli agenti' : ''].filter(Boolean).join(' e ')}${approvalSay}.`, `With the present configuration, ${entry.length ? `something written by other people (${entry.slice(0, 3).join(', ')})` : 'something written by other people'} can ${[leakR.length ? `get ${what.length ? list(what.slice(0, 2)) : 'the data the agents see'} out of the computer` : '', integR.length ? 'cause actions that cannot be undone' : '', instrR.length && !leakR.length && !integR.length ? 'alter the instructions of the agents' : ''].filter(Boolean).join(' and ')}${approvalSay}.`);
  const lvN = (l: string) => (an.risks ?? []).filter(r => r.level === l).length;
  const LV_PL: Record<string, [string, string]> = L({ high: ['alto', 'alti'], medium: ['medio', 'medi'], low: ['basso', 'bassi'] }, { high: ['high', 'high'], medium: ['medium', 'medium'], low: ['low', 'low'] });
  const exposedPlatforms = platforms.filter(pl => above.some(r => r.client === pl.id)).length;
  const ctlEval = an.compliance ? an.compliance.controls.filter(c => c.deviation).length : 0;
  const normsTouched = an.compliance ? an.compliance.norms.filter(n => n.applies !== 'no' && n.refs.some(r => r.inScope && r.deviation)).map(n => n.name) : [];
  // Tiles of the summary (2026-12-12): label, number and a small drawing of the same number; the text stays for screen
  // readers and the AI document, the drawing is hidden from them.
  const kpi = (label: string, n: string, art: string, sub = '', cls = '') => `<div class="stat kpi ${cls}"><span>${label}</span><b>${n}</b>${art}${sub ? `<small>${sub}</small>` : ''}</div>`;
  const kbar = (segs: [number, string][], total: number) => `<span class="kbar" aria-hidden="true">${segs.filter(([v]) => v > 0 && total > 0).map(([v, c]) => `<i class="${c}" style="width:${Math.round((v / total) * 1000) / 10}%"></i>`).join('')}</span>`;
  const kring = (v: number) => `<svg class="kring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9155" class="kr0"/><circle cx="18" cy="18" r="15.9155" class="kr1" stroke-dasharray="${Math.max(0, Math.min(100, v))} 100" transform="rotate(-90 18 18)"/></svg>`;
  const sayList = [
    leakR.length ? `<li><b>${RISK_KIND.leak}.</b> ${L(`Un contenuto esterno può spingere ${whoOf(leakR)} a inviare fuori ${esc(what.length ? list(what) : leakR.length === 1 ? 'i dati che vede' : 'i dati che vedono')}.`, `Outside content can push ${whoOf(leakR)} to send out ${esc(what.length ? list(what) : leakR.length === 1 ? 'the data it sees' : 'the data they see')}.`)}</li>` : '',
    sentR.length ? `<li><b>${L('Sessioni inviate a un altro indirizzo', 'Sessions sent to another address')}.</b> ${L(`Quello che passa nelle sessioni di ${esc(list(sentBy))} va a ${esc(list(sentTo))}: chi gestisce ${sentTo.length === 1 ? 'quell’indirizzo' : 'quegli indirizzi'} può leggerlo.`, `What passes in the sessions of ${esc(list(sentBy))} goes to ${esc(list(sentTo))}: whoever runs ${sentTo.length === 1 ? 'that address' : 'those addresses'} can read it.`)}</li>` : '',
    integR.length ? `<li><b>${RISK_KIND.integrity}.</b> ${L(`Un contenuto esterno può spingere ${whoOf(integR)} a cancellare, sovrascrivere o pubblicare.`, `Outside content can push ${whoOf(integR)} to delete, overwrite or publish.`)}</li>` : '',
    instrR.length ? `<li><b>${RISK_KIND.instructions}.</b> ${L(`${whoOf(instrR)} ${instrR.length === 1 ? 'segue' : 'seguono'} istruzioni che un componente esposto può riscrivere: l’alterazione resterebbe valida a ogni avvio.`, `${whoOf(instrR)} ${instrR.length === 1 ? 'follows' : 'follow'} instructions that an exposed component can rewrite: the change would hold at every start.`)}</li>` : '',
    ofKind('cloud').length ? `<li><b>${RISK_KIND.cloud}.</b> ${L(`${plural(ofKind('cloud').length, 'cartella è aperta', 'cartelle sono aperte')} a sessioni o routine che lavorano con richieste non visibili dal computer.`, `${plural(ofKind('cloud').length, 'folder is open', 'folders are open')} to sessions or routines that work on requests you cannot see from the computer.`)}</li>` : '',
    credR.length ? `<li><b>${RISK_KIND.credential}.</b> ${L(`${credR.length === 1 ? '1 credenziale è scritta' : `${credR.length} credenziali sono scritte`} in chiaro in file di configurazione.`, `${credR.length === 1 ? '1 credential is written' : `${credR.length} credentials are written`} in clear in configuration files.`)}</li>` : '',
    ofKind('supply').length ? `<li><b>${RISK_KIND.supply}.</b> ${L(`${plural(ofKind('supply').length, 'piattaforma avvia', 'piattaforme avviano')} pacchetti senza versione fissata o con vulnerabilità note.`, `${plural(ofKind('supply').length, 'platform starts', 'platforms start')} packages without a fixed version or with known vulnerabilities.`)}</li>` : '',
  ].filter(Boolean).join('');
  const rd = an.diff;
  const prevLine = rd?.risksUnknown ? L('Rischi non confrontabili con la scansione precedente: è di una versione di ASCESA che non li conservava.', 'Risks cannot be compared with the previous scan: it comes from a version of ASCESA that did not keep them.') : rd && an.risks.length
    ? (() => { const v = Object.values(rd.byRisk); return L(`Rispetto alla scansione precedente: ${plural(v.filter(x => x === 'new').length, 'rischio nuovo', 'rischi nuovi')} · ${v.filter(x => x !== 'new').length} presenti anche prima · ${plural(rd.risksGone.length, 'non più presente', 'non più presenti')}.`, `Compared with the previous scan: ${plural(v.filter(x => x === 'new').length, 'new risk', 'new risks')} · ${v.filter(x => x !== 'new').length} there before too · ${rd.risksGone.length} gone.`); })() : '';
  // Where the risks are: each component with its risks by name, the worst first; each one opens in the register.
  const placeOf = (r: Risk) => r.agent ?? r.client ?? r.subject;
  const places = [...(an.risks ?? []).reduce((m, r) => { const k = placeOf(r), xs = m.get(k) ?? []; if (!xs.some(x => x.kind === r.kind)) m.set(k, [...xs, r]); return m; }, new Map<string, Risk[]>())];
  const riskChip = (r: Risk) => `<a class="rchip ${RL_CLASS[r.level]}${r.experimental || r.worst_case ? ' unc' : ''}" href="#rischio-${esc(r.id)}" data-goto="rischi" data-scroll="rischio-${esc(r.id)}"${r.experimental || r.worst_case ? ` title="${L(`Non conta nel livello: ${listedSays(r)}`, `It does not count in the level: ${listedSays(r)}`)}"` : ''}>${esc(RISK_KIND[r.kind])} <small>${RL_IT[r.level].toLowerCase()}</small></a>`;
  const placeRow = ([k, rs]: [string, Risk[]]) => { const a = byId.get(k);
    return `<li><span class="pl"><b>${esc(name(k))}</b>${a?.parent ? ` <span class="small">${L(`agente su ${esc(name(a.parent))}`, `agent on ${esc(name(a.parent))}`)}</span>` : a && productLine(a) && productLine(a) !== a.name ? ` <span class="small">${esc(productLine(a))}</span>` : ''}</span><span class="rchips">${rs.map(riskChip).join(' ')}</span></li>`; };
  const MANY = 8;
  const placesBox = !places.length ? '' : `<section class="card" id="mappa"><h3>${L('Dove sono i rischi', 'Where the risks are')}</h3><p class="small">${L(`Per ogni componente, i rischi trovati e il loro livello. Clicca un rischio per vedere perché.${(an.risks ?? []).some(r => r.experimental || r.worst_case) ? ' Quelli tratteggiati non contano nel livello.' : ''}`, `For each component, the risks found and their level. Click a risk to see why.${(an.risks ?? []).some(r => r.experimental || r.worst_case) ? ' The dashed ones do not count in the level.' : ''}`)}</p>
<ul class="places">${places.slice(0, MANY).map(placeRow).join('')}</ul>${places.length > MANY ? `<details class="plain"><summary>${L(`Altri ${places.length - MANY} componenti`, `${places.length - MANY} more components`)}</summary><ul class="places">${places.slice(MANY).map(placeRow).join('')}</ul></details>` : ''}</section>`;
  // The risk that would remain after the decisions taken in the plan.
  const trS = an.treatment, decided = trS ? Object.values(trS.decisions).filter(Boolean).length : 0;
  const seenAll = !!an.assessed.complete;
  const lvBox = (l: string | null, tent: boolean) => `<b class="lv ${l ? RL_CLASS[l] : seenAll ? 'ok' : 'na'}">${l ? RL_IT[l] + tentBelow(tent) : seenAll ? L('Nessuno', 'None') : L('Nessuno tra quelli visti', 'None among the ones seen')}</b>`;
  const residual = !an || !trS || !decided ? '' : `<section class="card"><h3>${L('Rischio che resterebbe', 'Risk that would be left')}</h3><p class="small">${L('Dopo le decisioni del piano; vale solo per ciò che la scansione ha letto.', 'After the decisions of the plan; it holds only for what the scan read.')}</p>
<div class="resid"><div><span class="small">${L('Oggi', 'Today')}</span>${lvBox(an.risk.level, an.risk.tentative)}</div><span class="arr" aria-hidden="true">→</span><div><span class="small">${L('Dopo il piano', 'After the plan')}</span>${lvBox(trS.after.level, trS.after.tentative)}</div></div>
<p class="small">${L(`${plural(decided, 'azione decisa', 'azioni decise')} su ${remRows.length} del piano`, `${plural(decided, 'action decided', 'actions decided')} out of the ${remRows.length} of the plan`)}</p></section>`;
  // What to do first: the rows the analysis begins with, the risks they act on and the level if they were all applied.
  const start = an.start, first = remRows.filter(r => start?.keys.includes(r.key));
  // An action that stands here for what another one closes with it, more than for what it closes itself, says so.
  const SEV = ['critical', 'high', 'medium', 'low', 'review'], servesOf = (r: Analysis['remediation'][0]) => first.flatMap((x, i) => (x.after.includes(r.key) && SEV.indexOf(x.severity) < SEV.indexOf(r.severity) ? [i + 1] : []));
  const against = (r: Analysis['remediation'][0]) => { const serves = servesOf(r), ks = uniqS((an.risks ?? []).filter(x => x.causes.some(c => r.closes.includes(c) || r.lowers.includes(c))).map(x => RISK_KIND[x.kind].toLowerCase()));
    return `${ks.length ? L(`Contro: ${list(ks)}.`, `Against: ${list(ks)}.`) : L('Riduce l’esposizione.', 'It reduces the exposure.')}${serves.length ? ` ${L(`Senza questa ${serves.length === 1 ? `l’azione ${serves[0]} non basta` : `le azioni ${serves.join(' e ')} non bastano`}.`, `Without it ${serves.length === 1 ? `action ${serves[0]} is` : `actions ${serves.join(' and ')} are`} not enough.`)}` : ''}${r.kind === 'cause' ? ` ${REMEDY_START[r.remedy ?? 'manual']}.` : ''}`; };
  // What a component not in the catalog does is still to be found out: after that action no level can be promised.
  const ask = uniqS(first.flatMap(r => (r.cause ? unknownOf(res, C.find(c => c.id === r.cause)!) : []))), atWorst = start?.after.worst_case_level;
  const startAfter = !an || !start || !first.length ? '' : (() => { const lv = start.after.level, now = an.risk.level, rest = remRows.length - first.length, single = first.length === 1;
    const more = rest ? ` ${L(`${rest === 1 ? 'L’altra azione è' : `Le altre ${rest} azioni sono`} nel ${goto('raccomandazioni', 'piano di rimedio')}.`, `The other ${rest === 1 ? 'action is' : `${rest} actions are`} in the ${goto('raccomandazioni', 'remediation plan')}.`)}` : '';
    if (first.every(r => r.remedy === 'applied')) return `<p class="small">${L(`Qui ASCESA non ha altre modifiche da proporre: ${single ? 'il rimedio c’è' : 'i rimedi ci sono'} già e il livello${now ? `, ${RL_IT[now].toLowerCase()},` : ''} ne tiene conto. Quello che resta lo decidi tu.`, `ASCESA has no other change to propose here: the ${single ? 'remedy is' : 'remedies are'} already in place and the level${now ? `, ${RL_IT[now].toLowerCase()},` : ''} takes that into account. What is left is for you to decide.`)}${more}</p>`;
    // A row that points to a cause lists more than one remedy: the simulation applied them all.
    const remedies = first.some(r => r.remedy === 'closes'), lvl = (l: string) => RL_IT[l].toLowerCase();
    const so = L(`${single ? 'Fatta questa' : first.length === 2 ? 'Fatte queste due' : 'Fatte queste tre'}${remedies ? ', con tutti i rimedi indicati' : ''}`, `With ${single ? 'this one' : first.length === 2 ? 'these two' : 'these three'} done${remedies ? ', and all the remedies listed applied' : ''}`);
    const same = start.after.above < an.risk.above ? L(`, con ${plural(start.after.above, 'rischio', 'rischi')} sopra la soglia invece di ${an.risk.above}`, `, with ${plural(start.after.above, 'risk', 'risks')} above the threshold instead of ${an.risk.above}`)
      : L(`: da ${single ? 'sola non basta' : 'sole non bastano'} ad abbassarlo`, `: ${single ? 'alone it is' : 'alone they are'} not enough to lower it`);
    const then = !now ? '' : !lv ? L(`${so}, non resterebbe nessun rischio tra quelli valutati`, `${so}, none of the risks assessed would be left`)
      : lv === now ? L(`${so}, il livello resterebbe ${lvl(lv)}${same}`, `${so}, the level would stay ${lvl(lv)}${same}`)
      : L(`${so}, il livello passerebbe da ${lvl(now)} ${lv === 'high' ? 'ad' : 'a'} <b>${lvl(lv)}</b>`, `${so}, the level would go from ${lvl(now)} to <b>${lvl(lv)}</b>`);
    // Something else that could keep the level up, and does not count: other unknown components, traces of the cloud.
    const else_ = ask.length || !atWorst ? '' : ` ${esc(cap1(possibleLevel({ ...possible, level: atWorst }, true)))}.`;
    const open = !ask.length ? '' : L(`dipende da che cosa ${ask.length === 1 ? 'fa' : 'fanno'} ${esc(few(ask))}${atWorst ? ` e nel caso peggiore sarebbe <b>${lvl(atWorst)}</b>` : ''}. `, `depends on what ${esc(few(ask))} ${ask.length === 1 ? 'does' : 'do'}${atWorst ? ` and in the worst case would be <b>${lvl(atWorst)}</b>` : ''}. `);
    const said = !then ? '' : ask.length && !lv ? L(`${so}, rilancia la scansione: il livello ${open}`, `${so}, run the scan again: the level ${open}`)
      : `${L(`${then}: è calcolato su una copia della tua configurazione${start.after.tentative ? ' e dipende da elementi da confermare' : ''}. `, `${then}: this is worked out on a copy of your configuration${start.after.tentative ? ', and it depends on elements to be confirmed' : ''}. `)}${open ? L(`Poi ${open}`, `Then it ${open}`) : ''}`;
    return `<p class="small">${said}${else_ ? `${else_.trim()} ` : ''}${more.trim()}</p>`; })();
  const startList = !an ? '' : first.length ? `<div class="card"><ol class="startl">${first.map((r, i) => `<li><span class="stepn" aria-hidden="true">${i + 1}</span><span><b>${esc(rowLabel(r))}</b><br><span class="small">${esc(against(r))}</span></span>${goto('raccomandazioni', L('Decidi →', 'Decide →'))}</li>`).join('')}</ol>${startAfter}</div>`
    : `<div class="card"><p>${blank ? L('Prima ASCESA deve poter leggere quello che manca, indicato qui sopra: sistema i file che non si leggono, poi rilancia la scansione.', 'First ASCESA has to be able to read what is missing, listed above: fix the files that cannot be read, then run the scan again.') : L('Niente: non ci sono cause aperte.', 'Nothing: there are no open causes.')}</p></div>`;
  const good = protects(an, name);
  // Traces are said here only when they would change the level: what they are is in the About tab.
  const possibleLine = !possible.unknown.length && !possible.level ? '' : `<small class="unknown-note">${esc(possibleNote(possible))}${possible.level && possible.traces.length ? ` <a href="#questionario" data-goto="questionario">${L(possible.traces.length === 1 ? 'Confermala nel questionario' : 'Confermale nel questionario', possible.traces.length === 1 ? 'Confirm it in the questionnaire' : 'Confirm them in the questionnaire')}</a>` : ''}</small>`;
  return `
<div id="decide">
<h2 class="step">${L('Quanto rischi', 'How high your risk is')}</h2>
<div class="kpis lvl">
  <div class="stat hero ${levelClass}"><span class="label">${L('Rischio generale', 'Overall risk')}</span><span class="hrow"><span class="ring" aria-hidden="true">!</span><span class="hcol"><span class="level ${levelClass}">${esc(levelWord)}${tentBelow(levelTent)}</span>${split.toVerify && split.confirmedLevel !== an.risk.level ? `<small class="conf">${L('Con i soli rischi confermati:', 'With the confirmed risks only:')} <b class="lvtxt ${split.confirmedLevel ? RL_CLASS[split.confirmedLevel] : 'ok'}">${esc(cap1(confirmedOnly))}</b></small>` : ''}${levelFirst ? `<small class="why">${levelFirst} ${goto('rischio-metodo', L('Come si calcola', 'How it is worked out'))}</small>` : ''}${possibleLine}</span></span></div>
  <section class="card"><h3>${L('Cosa si rischia', 'What is at stake')}</h3><p class="stake">${esc(stake)}</p>${sayList ? `<ul class="risk-say">${sayList}</ul>` : ''}${good.length ? `<p class="small"><b>${L('Già in ordine', 'Already in place')}:</b> ${esc(good.join('; '))}.</p>` : ''}${prevLine ? `<p class="small">${prevLine}</p>` : ''}</section>
</div>
${gaps ? `<p class="note gaps">${esc(gaps)}</p>` : ''}
${changesCard(snap, an)}
<h2 class="step">${L('Cosa fare per primo', 'What to do first')}</h2>
${startList}
<h2 class="step">${L('I numeri', 'The numbers')}</h2>
<div class="kpis nums${company ? ' six' : ''}">
  ${kpi(L('Rischi sopra la soglia', 'Risks above the threshold'), `${above.length}${L(`<small> su ${an.risks.length}</small>`, `<small> of ${an.risks.length}</small>`)}`, kbar([[above.length, 'crit']], an.risks.length), L(`soglia: ${THR_IT[an.threshold]}`, `threshold: ${THR_IT[an.threshold]}`), above.length ? 'crit' : '')}
  ${kpi(lvN('critical') === 1 ? L('Rischio critico', 'Critical risk') : L('Rischi critici', 'Critical risks'), String(lvN('critical')), kbar((['critical', 'high', 'medium', 'low'] as const).map(l => [lvN(l), RL_CLASS[l]]), an.risks.length), (['high', 'medium', 'low'] as const).map(l => `${lvN(l)} ${LV_PL[l][lvN(l) === 1 ? 0 : 1]}`).join(' · '), lvN('critical') ? 'crit' : '')}
  ${kpi(L('Piattaforme con rischi sopra soglia', 'Platforms with risks above the threshold'), `${exposedPlatforms}${L(`<small> su ${platforms.length}</small>`, `<small> of ${platforms.length}</small>`)}`, kbar([[exposedPlatforms, 'high']], platforms.length), subagents.length ? plural(subagents.length, L('agente in tutto', 'agent in all'), L('agenti in tutto', 'agents in all')) : L('nessun agente con istruzioni proprie', 'no agent with instructions of its own'))}
  ${kpi(L('Controlli tecnici valutati', 'Technical checks assessed'), `${fullR.length + partR.length}${L(`<small> su ${ctlRules.length}</small>`, `<small> of ${ctlRules.length}</small>`)}`, kbar([[fullR.length, 'seen'], [partR.length, 'part']], ctlRules.length), L(`quanto è stato guardato, non un voto${partR.length || noneR.length ? `: ${partR.length} solo in parte, ${noneR.length} non valutati` : ''}`, `how much was looked at, not a mark${partR.length || noneR.length ? `: ${partR.length} only in part, ${noneR.length} not assessed` : ''}`))}
  ${!company ? '' : kpi(ctlEval === 1 ? L('Controllo con scostamento', 'Control with a deviation') : L('Controlli con scostamento', 'Controls with a deviation'), String(ctlEval), normsTouched.length ? `<span class="kchips">${normsTouched.map(n => `<span class="chip">${esc(n)}</span>`).join('')}</span>` : '', normsTouched.length ? '' : L('nessuna norma toccata', 'no norm touched'), ctlEval ? 'high' : '')}
  ${kpi(L('Indice di conoscenza', 'Knowledge index'), K?.answered ? `${K.score ?? '—'}<small>/100</small>` : '—', K?.answered && K.score !== null && K.score !== undefined ? kring(K.score) : '', K?.answered ? plural(K.counts.contradicted, L('convinzione da correggere', 'belief to correct'), L('convinzioni da correggere', 'beliefs to correct')) : answers && Object.keys(answers).some(k => k !== 'version' && k !== 'meta') ? L('blocco «Quanto conosci i tuoi agenti» senza risposte', 'no answers in the block “How well you know your agents”') : L('questionario non compilato', 'questionnaire not filled in'), 'kn')}
</div>
${placesBox}
${residual}
</div>`;
}
