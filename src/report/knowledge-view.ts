/* Conoscenza: what the person knows against what the scan sees, the trend between scans, what changed since the previous one. */
import type { Knowledge, Quadrant } from '../engine/analysis.ts';
import type { Severity } from '../engine/types.ts';
import { esc, LEVEL, SEV_PLURAL, TOOL_NOTE } from './glossary.ts';
import { chip, list, ORIG_IT, plural, RL_IT } from './view.ts';
import type { View } from './view.ts';

const QW: Record<string, string> = { untrusted: 'legge contenuti non fidati', private: 'legge dati privati', egress: 'invia all’esterno', irreversible: 'compie azioni irreversibili', grants: 'aperta a sessioni o routine cloud', sandbox: 'sandbox attiva e funzionante', gateway: 'server MCP filtrati da un proxy', connectors: 'collegato' };
const CH_PL: Record<string, [string, string]> = { new: ['nuova', 'nuove'], worse: ['peggiorata', 'peggiorate'], persistent: ['persistente', 'persistenti'], better: ['migliorata', 'migliorate'] };
const OUT_IT: Record<string, [string, string]> = { closed: ['non più presente', 'ok'], partial: ['presente, con valori più bassi', 'med'], open: ['presente come prima', 'crit'] };
const OUT_ORDER = ['closed', 'partial', 'open'];
const RLV: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
const LVN = ['Nessuno', 'Basso', 'Medio', 'Alto', 'Critico'];
const QD: [Quadrant, string, string][] = [['confirmed', 'Confermate', 'ok'], ['contradicted', 'Contraddette', 'crit'], ['blind', 'Angoli ciechi', 'high'], ['unverifiable', 'Non verificabili dal PC', 'low'], ['neither', 'Senza rischio', 'none']];
const yn = (v: unknown) => v === true || v === 'yes' ? 'sì' : v === 'unknown' ? 'non so' : v === undefined ? '—' : 'no';

export function knowledgeTab(view: View): string {
  const { snap, an, t, name, riskTitle, originOf } = view, d = an.diff;
  const K = an.knowledge;
  const fact = (i: Knowledge['items'][0], v: boolean | null | string | undefined) => `${i.label}: ${v === true || v === 'yes' ? '' : 'non '}${QW[i.q] ?? i.question}`;
  const top = (q: string, n: number) => (K?.items ?? []).filter(i => i.quadrant === q).sort((a, b) => b.weight - a.weight).slice(0, n);
  const knowledgeBox = !an ? '' : !K?.answered
    ? `<section><h2>Conoscenza contro evidenza</h2><p class="small">Le domande “Quanto conosci i tuoi agenti” del <a href="#questionario" data-goto="questionario">questionario</a> misurano quanto quello che sai coincide con quello che la scansione vede. Senza risposte l’indicatore non c’è.</p></section>`
    : `<section class="gap" aria-label="Conoscenza contro evidenza">
<div class="side declared"><span class="label">Quello che sai</span><span class="num">${K.known}<small> su ${K.total}</small></span></div><span class="vs">contro</span>
<div class="side observed"><span class="label">Quello che la scansione vede</span><span class="num">${K.total}</span></div>
<div class="verdict"><p><b>Indice di conoscenza: ${K.score ?? '—'} su 100</b> <span class="small">(pesato per gravità; una risposta sicura ma sbagliata toglie punti, “Non so” no)</span></p>
${K.counts.contradicted ? `<p class="small"><b>Convinzioni da correggere (${K.counts.contradicted})</b>: ${top('contradicted', 5).map(i => `pensavi “${esc(fact(i, i.belief))}”, la scansione vede il contrario`).join(' · ')}${K.items.some(i => i.q === 'sandbox' && i.quadrant === 'contradicted') && snap.host.os === 'windows' ? '. Sulla sandbox: su Windows nativo non funziona anche se è attivata nelle impostazioni.' : ''}</p>` : ''}
${K.counts.blind ? `<p class="small"><b>Angoli ciechi principali (${K.counts.blind})</b>: ${top('blind', 3).map(i => esc(fact(i, i.actual))).join(' · ')}</p>` : ''}
${(K.hints ?? []).filter(h => h.kind === 'personal-data').map(h => `<p class="small"><b>Da verificare</b>: hai risposto che non tratti dati personali di altre persone, ma ${h.files.length === 1 ? 'un testo degli agenti parla' : `${h.files.length} testi degli agenti parlano`} di dati personali, anagrafici o di documenti reali (${esc([...new Set(h.files.map(f => f.split('/').pop() ?? f))].join(', '))}). La scansione non legge i dati: ricontrolla la risposta.</p>`).join('')}
${K.items.some(i => i.check) ? `<p class="small"><b>Da verificare (${K.items.filter(i => i.check).length})</b>: hai risposto che non è collegato, ma sul computer c’è traccia che lo è stato almeno una volta: ${K.items.filter(i => i.check).map(i => esc(i.label)).join(' · ')}. Controlla nelle impostazioni dell’account web; la traccia non dice se è collegato ancora oggi.</p>` : ''}
${K.counts.unverifiable ? `<p class="small"><b>Dichiarazioni non verificabili (${K.counts.unverifiable})</b>: ${top('unverifiable', 5).map(i => esc(fact(i, true))).join(' · ')}</p>` : ''}
${K.states.forgotten ? `<p class="small"><b>Dimenticato (${K.states.forgotten})</b>: lo sapevi alla scansione precedente e l’ambiente non è cambiato: ${K.items.filter(i => i.state === 'forgotten').slice(0, 5).map(i => esc(fact(i, i.actual))).join(' · ')}</p>` : ''}
${K.novelty.length ? `<p class="small"><b>Elementi nuovi dalla scansione precedente (${K.novelty.length})</b>: ${K.novelty.map(x => `${esc(x.label)} (${x.state === 'known' ? 'lo sapevi' : 'novità non conosciuta'})`).join(' · ')}</p>` : ''}
${K.items.some(i => i.change) ? `<p class="small">Cosa è cambiato: ${K.items.filter(i => i.change === 'environment').length} voci per l’ambiente (elemento nuovo, tolto o modificato), ${K.items.filter(i => i.change === 'knowledge').length} solo per la conoscenza.</p>` : ''}
<p class="small">L’indice misura quanto il sistema è documentato e seguito, non la persona. Non dice se esistono politiche o procedure: quelle sono nei controlli. Le voci lasciate senza risposta (${K.counts.unanswered}) non entrano nel calcolo.</p>
</div></section>`;
  const origins = d?.origin ? Object.values(d.origin) : [];
  const originLine = !d?.origin ? '' : !origins.length ? '' : ` Da dove vengono i cambiamenti: ${(['environment', 'ascesa', 'other'] as const).filter(k => origins.includes(k)).map(k => `<span title="${esc(ORIG_IT[k][1])}">${origins.filter(o => o === k).length} ${esc(ORIG_IT[k][0])}</span>`).join(' · ')}.`;
  const changes = d ? `<section><h2>Cosa è cambiato</h2><p class="small">Rispetto alla scansione precedente: ${(['new', 'worse', 'better', 'persistent'] as const).map(k => plural(Object.values(d.byCause).filter(v => v === k).length, CH_PL[k][0], CH_PL[k][1])).join(' · ')} · ${plural(d.resolved.length, 'risolta', 'risolte')}.${d.origin ? originLine : esc(TOOL_NOTE[d.tool ?? 'same'])}</p>
${d.outcomes.length ? `<h3>Cause della scansione precedente</h3><ul class="outcomes">${[...d.outcomes].sort((a, b) => OUT_ORDER.indexOf(a.outcome) - OUT_ORDER.indexOf(b.outcome)).map(o => `<li>${chip(OUT_IT[o.outcome])} <b>${esc(o.cause.rule)} ${esc(t(o.cause.rule).title)}</b>${o.cause.entities?.length ? ` <span class="small">(${esc(list(o.cause.entities.map(name)))})</span>` : ''}${o.outcome === 'closed' && originOf(o.cause.id) && originOf(o.cause.id) !== 'environment' ? ` <span class="small">· ${esc(ORIG_IT[originOf(o.cause.id)!][0])}</span>` : ''}</li>`).join('')}</ul>` : ''}${d.components?.length ? `<h3>Componenti cambiati <span class="chip deduced" title="Controllo sperimentale">sperimentale</span></h3><p class="small">Server MCP con lo stesso nome che ora usano un altro pacchetto, un’altra versione, un altro comando o un altro indirizzo: lo stesso nome può far girare codice diverso. Se il cambiamento non l’hai fatto tu, controlla da dove arriva.</p><ul class="outcomes">${d.components.map(x => `<li><b>${esc(name(x.id))}</b> <span class="small">(${esc(list(x.fields.map(f => ({ package: 'pacchetto', version: 'versione', command: 'comando', address: 'indirizzo' } as Record<string, string>)[f])))})</span></li>`).join('')}</ul>` : ''}${d.risksGone.length ? `<h3>Rischi non più presenti</h3><ul class="outcomes">${d.risksGone.map(r => `<li>${esc(riskTitle(r as never))} <span class="small">(era ${esc(RL_IT[r.level] ?? r.level)}, ${r.score})</span></li>`).join('')}</ul>` : ''}</section>` : '';
  const hist = an.history ?? [];
  const trend = hist.length > 1 ? `<section><h2>Andamento</h2><div class="tablewrap"><table class="scale"><thead><tr><th>Scansione</th><th>Livello</th><th>Rischi sopra soglia</th><th>Cause aperte</th><th>Indice di conoscenza</th></tr></thead><tbody>${hist.map(h => `<tr><td>${esc(h.at.slice(0, 10))}</td><td>${esc(h.risk ? RL_IT[h.risk] : h.risk === null ? (h.assessable === false ? 'Non valutabile' : 'Nessun rischio') : h.severity ? LEVEL[h.severity] + (h.tentative ? ' (da confermare)' : '') : h.severity === null ? 'Nessuna esposizione' : h.level ?? '—')}</td><td>${h.above ?? '—'}</td><td>${(['critical', 'high', 'medium'] as Severity[]).map(s => `${h.causes[s] ?? 0} ${SEV_PLURAL[s][(h.causes[s] ?? 0) === 1 ? 0 : 1]}`).join(', ')}</td><td>${h.knowledge ?? '—'}</td></tr>`).join('')}</tbody></table></div></section>` : '';
  // Trend (6.3, redrawn 2026-12-12): one point per day (the last scan of the day), values written only where they
  // change, a light grid, the level of risk as steps with its scale on the axis. The table keeps every scan.
  // Title, value, label, lower is better, level (steps), top of the scale (null: the highest value).
  const series: [string, (h: typeof hist[0]) => number | null, (v: number) => string, boolean, boolean, number | null][] = [
    ['Livello di rischio', h => (h.risk ? RLV[h.risk] : h.risk === null ? 0 : null), v => LVN[v] ?? '', true, true, 4],
    ['Rischi sopra soglia', h => h.above ?? null, v => String(v), true, false, null],
    ['Cause aperte', h => Object.values(h.causes).reduce((n, x) => n + x, 0), v => String(v), true, false, null],
    ['Indice di conoscenza', h => h.knowledge, v => String(v), false, false, 100],
  ];
  const days = [...new Map(hist.map(h => [h.at.slice(0, 10), h])).values()];
  const mini = ([title, get, fmt, lowerIsBetter, level, top]: typeof series[0]) => {
    const pts = days.map(h => ({ at: h.at.slice(0, 10), v: get(h) })).filter((x): x is { at: string; v: number } => x.v !== null);
    if (pts.length < 2) return '';
    const W = 460, H = 160, L = level ? 58 : 42, R = 14, T = 18, B = 26, n = pts.length - 1;
    // Counts from zero and the index on its whole scale, so that a small change does not look like a big one.
    const lo = 0, hi = top ?? Math.max(1, ...pts.map(p => p.v)), span = hi - lo;
    const x = (i: number) => L + (i * (W - L - R)) / n, y = (v: number) => T + ((hi - v) * (H - T - B)) / span;
    const ticks = level ? [0, 1, 2, 3, 4] : [...new Set([lo, Math.round((lo + hi) / 2), hi])];
    const first = pts[0].v, last = pts[n].v, better = lowerIsBetter ? last < first : last > first, worse = lowerIsBetter ? last > first : last < first;
    // Values only at the first point, the last and every change; one too close to the one before is left out.
    const lab: number[] = [];
    pts.forEach((p, i) => { if (i && i < n && p.v === pts[i - 1].v) return; const prev = lab[lab.length - 1];
      if (prev !== undefined && x(i) - x(prev) < 24) { if (i < n) return; if (prev) lab.pop(); } lab.push(i); });
    const d = level ? pts.map((p, i) => i ? ` H${x(i)} V${y(p.v)}` : `M${x(0)},${y(p.v)}`).join('') : pts.map((p, i) => `${i ? ' L' : 'M'}${x(i)},${y(p.v)}`).join('');
    return `<figure class="tchart"><figcaption><b>${esc(title)}</b> <span class="small ${better ? 'up' : worse ? 'down' : ''}">da ${esc(fmt(first))} a ${esc(fmt(last))}</span></figcaption>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}, un valore per giorno: ${pts.map(pt => `${pt.at} ${fmt(pt.v)}`).join(', ')}">${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="tgrid"/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end" class="tax">${esc(fmt(v))}</text>`).join('')}
<path d="${d}" class="tline"/>${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${lab.includes(i) ? 4 : 2.5}" class="tdot${level ? ` lv${p.v}` : ''}"><title>${p.at}: ${esc(fmt(p.v))}</title></circle>`).join('')}${level ? '' : lab.map(i => `<text x="${x(i)}" y="${y(pts[i].v) - 8}" text-anchor="middle" class="tval">${esc(fmt(pts[i].v))}</text>`).join('')}
<text x="${L}" y="${H - 6}" class="tax">${pts[0].at}</text><text x="${W - R}" y="${H - 6}" text-anchor="end" class="tax">${pts[n].at}</text></svg></figure>`;
  };
  const charts = series.map(mini).join('');
  const trendChart = charts ? `<section id="andamento"><h2>Andamento tra le scansioni</h2><div class="gpanel trends"><div class="minis">${charts}</div><p class="small">Un punto per giorno, l’ultima scansione del giorno${days.length < hist.length ? ` (${days.length} giorni, ${hist.length} scansioni)` : ''}; i valori compaiono dove cambiano. Ogni scansione è nella tabella qui sotto.</p></div></section>`
    : '<section id="andamento"><h2>Andamento tra le scansioni</h2><p class="small">L’andamento compare con le scansioni di almeno due giorni diversi.</p></section>';
  const kTop = !K?.answered ? '' : (() => {
    const sc = K.score ?? 0, C = 2 * Math.PI * 42, maxQ = Math.max(1, ...QD.map(([q]) => K.counts[q] ?? 0));
    const contra = K.items.filter(i => i.quadrant === 'contradicted').sort((a, b) => b.weight - a.weight);
    const byQ = [...new Map(K.items.map(i => [i.q, i.question] as [string, string])).entries()];
    return `<div class="dgrid kn"><section class="card"><h2>Indice di conoscenza</h2><div class="kscore"><svg viewBox="0 0 100 100" class="donut" role="img" aria-label="Indice ${sc} su 100"><circle cx="50" cy="50" r="42" class="trk"/><circle cx="50" cy="50" r="42" class="val" stroke-dasharray="${(sc / 100 * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"/><text x="50" y="50" class="big">${sc}</text><text x="50" y="66" class="sm">su 100</text></svg>
<div class="kbars">${QD.map(([q, l, c]) => `<div class="sevrow"><span class="lbl">${l}</span><span class="sevtrack"><i class="q-${c}" style="width:${((K.counts[q] ?? 0) / maxQ * 100).toFixed(0)}%"></i></span><b>${K.counts[q] ?? 0}</b></div>`).join('')}</div></div>
<p class="small">${K.known} su ${K.total} elementi conosciuti. Pesato per gravità: una risposta sicura ma sbagliata toglie punti, “Non so” no.</p></section>
<section class="card"><h2>Dove la scansione ti contraddice</h2>${contra.length ? `<ul class="contra">${contra.slice(0, 8).map(i => `<li><span class="sev crit">Contraddetta</span><div><b>${esc(i.label)}</b> <span class="small">${esc(QW[i.q] ?? i.question)}</span><br><span class="small">Hai risposto ${yn(i.belief)}, la scansione dice ${yn(i.actual)}.</span></div></li>`).join('')}</ul>${contra.length > 8 ? `<p class="small">E altre ${contra.length - 8}.</p>` : ''}` : '<p class="small">Nessuna: quello che hai dichiarato coincide con quello che la scansione vede, o non è verificabile.</p>'}</section></div>
<section class="card"><h2>Risposte per domanda e componente</h2><p class="small">Ogni voce colorata secondo l’esito: <span class="kq q-ok">confermata</span> <span class="kq q-crit">contraddetta</span> <span class="kq q-high">angolo cieco</span> <span class="kq q-low">non verificabile</span> <span class="kq q-none">senza rischio o senza risposta</span></p>
<div class="kgrid">${byQ.map(([q, text]) => `<div class="kq-row"><div class="kq-q">${esc(text)}</div><div class="kq-a">${K.items.filter(i => i.q === q).map(i => { const c = QD.find(([x]) => x === i.quadrant)?.[2] ?? 'none'; return `<span class="kq q-${c}" title="${esc(i.label)}: risposta ${yn(i.belief)}, scansione ${i.actual === null ? 'non verificabile' : yn(i.actual)}">${esc(i.label)}</span>`; }).join('')}</div></div>`).join('')}</div></section>`;
  })();
  return `<div id="conoscenza">${kTop}<div class="card kbox">${knowledgeBox}</div></div>
${trendChart}
${changes}
${trend}`;
}
