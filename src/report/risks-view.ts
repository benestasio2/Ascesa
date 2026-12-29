/* Rischi (Tappa 4): the matrix, with one numbered point per risk, and the register in the same order. */
import type { Risk } from '../engine/risk.ts';
import { levelOfScore } from '../engine/risk.ts';
import { esc, FACTOR_IT } from './glossary.ts';
import { cap1, EXIT_IT, IL_IT, list, PL_IT, plural, pts, RL_CLASS, RL_IT, THR_IT } from './view.ts';
import type { View } from './view.ts';

const DATA_IT: Record<string, string> = { credentials: 'credenziali', third: 'dati personali di altre persone', economic: 'dati economici', personal: 'dati personali propri', none: 'nessun dato sensibile' };
// Confidence of each risk (4): how much it can be relied on, with the reasons in plain words.
const CONF_IT: Record<string, [string, string]> = { high: ['Alta', 'hi'], medium: ['Media', 'med'], low: ['Bassa', 'low'] };
const CREASON_IT: Record<string, string> = { tentative: 'poggia solo su elementi non letti nella configurazione (capacità dal catalogo, tracce, risposte)',
  'worst-case': 'viene da un componente sconosciuto, con le capacità supposte nel caso peggiore', experimental: 'viene solo da regole sperimentali, che interpretano testi o nomi',
  'partly-uncertain': 'una parte delle cause poggia su elementi non letti nella configurazione', declared: 'una parte poggia sulle risposte al questionario',
  'unverified-catalog': 'usa voci del catalogo non ancora verificate', 'approval-unverified': 'la modalità di conferma non è impostata in un file: vale quella predefinita della piattaforma, o una stima' };

export function risksTab(view: View): string {
  const { an, answers, C, goto, name, riskTitle, pathsOfCauses, seeGraph } = view, d = an.diff;
  const riskStory = (r: Risk) => ({
    leak: 'Un contenuto scritto da altri contiene un’istruzione nascosta; il componente legge dati privati e li invia all’esterno.',
    integrity: 'Un contenuto scritto da altri spinge il componente a cancellare, sovrascrivere o pubblicare.',
    instructions: 'Un componente esposto scrive nelle istruzioni dell’agente; a ogni avvio l’agente le segue.',
    cloud: 'Sessioni remote o routine lavorano sulla cartella con richieste che dal computer non si vedono.',
    credential: (r.causes ?? []).some(c => c.startsWith('R21-')) ? 'Un comando del componente, anche suggerito da un contenuto non fidato, usa le credenziali della persona sui servizi cloud.'
      : 'Chi legge il file, una sua copia o un backup ottiene la credenziale.',
    supply: 'Un pacchetto aggiornato senza controllo o con una vulnerabilità nota entra in funzione.',
    accountability: 'Un’azione dannosa non si può attribuire né revocare per un solo componente.',
    unknown: 'Uno strumento di cui non si conoscono le capacità agisce senza che nessuno lo abbia valutato.',
    governance: 'Un cambiamento o un guasto passa inosservato perché nessuno ne risponde.',
    weakness: 'Impostazioni non sicure rendono più facile qualunque abuso della piattaforma.' } as Record<string, string>)[r.kind];
  const confWhy = (r: Risk) => (r.confidence.reasons.length ? cap1(r.confidence.reasons.map(x => CREASON_IT[x] ?? x).join('; ')) : 'Tutto ciò su cui poggia è stato letto nella configurazione, con voci del catalogo verificate') + '.';
  const rsk = an.risks ?? [];
  // Comparison with the previous scan (a picture of each moment): present before or new, and how the values moved.
  const RISK_CH: Record<string, string> = { new: 'nuovo rispetto alla scansione precedente', persistent: '',
    better: 'presente anche nella scansione precedente, con valori più bassi', worse: 'presente anche nella scansione precedente, con valori più alti' };
  const chs = [...new Set(rsk.map(r => d?.byRisk[r.id]).filter(Boolean))], sameCh = rsk.length > 1 && chs.length === 1 && rsk.every(r => d?.byRisk[r.id]) ? chs[0] : '';
  // Matrix with one numbered point per risk, and the register in the same order (dashboard).
  const rskSorted = [...rsk].sort((a, b) => b.score - a.score);
  const rnum = new Map(rskSorted.map((r, i) => [r.id, i + 1]));
  const dotMx = `<div class="dotmx" role="img" aria-label="Matrice dei rischi: ${esc(rskSorted.map(r => `${rnum.get(r.id)} ${riskTitle(r)}, probabilità ${PL_IT[r.likelihood.value]}, impatto ${IL_IT[r.consequence.value]}`).join('; '))}">${[4, 3, 2, 1].map(pv => `<span class="ax">${cap1(PL_IT[pv])}</span>${[1, 2, 3, 4].map(cv => { const lv = levelOfScore(pv * cv), here = rskSorted.filter(r => r.likelihood.value === pv && r.consequence.value === cv);
    return `<span class="cell ${RL_CLASS[lv]}" title="Probabilità ${PL_IT[pv]}, impatto ${IL_IT[cv]}: livello ${RL_IT[lv].toLowerCase()}">${here.map(r => `<a class="dotr ${RL_CLASS[r.level]}" href="#rischio-${esc(r.id)}" data-scroll="rischio-${esc(r.id)}" title="${rnum.get(r.id)}. ${esc(riskTitle(r))}">${rnum.get(r.id)}</a>`).join('')}</span>`; }).join('')}`).join('')}<span></span>${[1, 2, 3, 4].map(cv => `<span class="ax">${cap1(IL_IT[cv])}</span>`).join('')}</div><div class="axl"><span>↑ probabilità</span><span>impatto →</span></div>`;
  const ruleLinks = (ids: string[]) => ids.map(id => goto('causa-' + id, esc(C.find(c => c.id === id)!.rule))).join(', ');
  const regRow = (r: Risk) => `<tr id="rischio-${esc(r.id)}"><td class="num">${rnum.get(r.id)}</td><td><b>${esc(riskTitle(r))}</b>${pathsOfCauses(r.causes).length ? `<div class="small">${seeGraph(pathsOfCauses(r.causes))}</div>` : ''}${r.assets.length ? `<div class="small">Beni: ${esc(list(r.assets.map(name)))}</div>` : ''}${r.channels?.length ? `<div class="small">Da dove escono i dati: ${esc(list(r.channels.map(x => EXIT_IT[x])))}</div>` : ''}${an.blindRisks.includes(r.id) ? '<div><span class="chip deduced">angolo cieco o convinzione errata su questo componente</span></div>' : ''}
<details class="plain why"><summary>Perché</summary><div class="small"><p>${esc(riskStory(r))}</p>
<p><b>Probabilità ${PL_IT[r.likelihood.value]}</b>: ${r.likelihood.factors.map(x => `${esc(FACTOR_IT[x.code] ?? x.code)} ${pts(x.points)}`).join('; ')}${r.likelihood.cap && r.likelihood.points > r.likelihood.cap ? ` (al massimo ${r.likelihood.cap}: esposizione indiretta)` : ''}</p>
<p><b>Impatto ${IL_IT[r.consequence.value]}</b>: ${r.consequence.data.length ? esc(list(r.consequence.data.map(d => DATA_IT[d] ?? d))) : r.kind === 'credential' ? 'credenziale' : 'dati non dichiarati'}${r.consequence.irreversible ? ', azioni irreversibili possibili' : ''}</p>
<p><b>Affidabilità ${CONF_IT[r.confidence.level][0].toLowerCase()}</b>: ${esc(confWhy(r))}</p>
<p>Cause: ${ruleLinks(r.causes)}${r.worst_case_causes ? `; nel caso peggiore di un componente sconosciuto anche ${ruleLinks(r.worst_case_causes)}` : ''}</p></div></details></td>
<td>${esc(name(r.agent ?? r.client ?? r.subject))}</td><td class="nowrap">${r.likelihood.value}×${r.consequence.value} = <b>${r.score}</b></td>
<td class="lvl"><span class="sev ${RL_CLASS[r.level]}">${RL_IT[r.level]}</span><div class="small">${r.above ? 'sopra la soglia' : 'entro la soglia'}</div><div class="small">affidabilità <span class="conf-lv ${CONF_IT[r.confidence.level][1]}" title="${esc(confWhy(r))}" tabindex="0">${CONF_IT[r.confidence.level][0].toLowerCase()}</span></div>${r.worst_case_level ? `<div class="small" title="Se il componente che ASCESA non conosce facesse il peggio: non conta nel livello del report">nel caso peggiore: ${RL_IT[r.worst_case_level].toLowerCase()}</div>` : ''}${r.tentative ? '<span class="chip deduced">da confermare</span>' : ''}${r.experimental ? '<span class="chip deduced" title="Regola sperimentale: elencato, non conta nel livello">sperimentale</span>' : ''}${r.worst_case ? '<span class="chip deduced" title="Componente che ASCESA non conosce: livello calcolato nel caso peggiore, non conta nel livello del report">componente sconosciuto</span>' : ''}${!sameCh && d?.byRisk[r.id] && RISK_CH[d.byRisk[r.id]] ? `<div class="small">${esc(RISK_CH[d.byRisk[r.id]])}</div>` : ''}</td></tr>`;
  return `
<section class="card"><p class="small">Rischi possibili, ciascuno con i rilievi che lo causano, analizzati e confrontati con la tua soglia di accettazione. La gestione del rischio resta a te: la prossima scansione mostrerà se si è ridotto.${d?.risksUnknown ? ' Con la scansione precedente i rischi non sono confrontabili: è di una versione di ASCESA che non li conservava.' : d ? ` ${sameCh === 'new' ? 'Tutti i rischi sono nuovi rispetto alla scansione precedente.' : sameCh === 'persistent' ? 'Tutti i rischi sono presenti come nella scansione precedente, con gli stessi valori.' : 'Rispetto alla scansione precedente sono segnati solo i rischi nuovi o con valori cambiati; gli altri sono presenti come prima.'}` : ''}</p>
<p class="small"><b>Soglia di accettazione:</b> ${THR_IT[an.threshold]}${answers?.risk_threshold ? ' (dalle tue risposte)' : ' (predefinita)'}. ${plural(an.risk.above, 'rischio è', 'rischi sono')} sopra la soglia. Come si calcola: ${goto('rischio-metodo', 'metodo di rischio')}.</p></section>
<div class="dgrid rk">
<section class="card" id="rischi"><h2>Matrice dei rischi</h2><p class="small">Probabilità × impatto. Ogni punto è un rischio del registro: passaci sopra o cliccalo.</p>${dotMx}</section>
<section class="card"><h2>Registro</h2><p class="small">${plural(rsk.length, 'rischio', 'rischi')}, dal punteggio più alto. «Perché» apre scenario, probabilità, impatto e cause. L’affidabilità dice quanto ci si può fidare: alta se tutto è stato letto nella configurazione, media se una parte poggia su risposte o su elementi non letti, bassa se poggia solo su questi.</p>
<div class="tablewrap flat"><table class="list reg"><thead><tr><th>#</th><th>Rischio</th><th>Su</th><th title="Probabilità per impatto, ciascuno da 1 a 4">P×I</th><th>Livello</th></tr></thead><tbody>${rskSorted.map(regRow).join('')}</tbody></table></div></section>
</div>`;
}
