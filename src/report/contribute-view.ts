/* Contribuisci: the anonymous summary the person can send. Shown here, never written by the scan: a file exists only if the
   person downloads it. */
import type { Contribution } from '../engine/contribution.ts';
import { CLIENT_IT, esc, OS_IT } from './glossary.ts';
import { plural, STATUS_IT } from './view.ts';

export const thanks = `<section id="grazie"><h2>Grazie</h2><p class="lead">Grazie per aver usato ASCESA. È un progetto open source e gratuito: ogni riepilogo inviato, segnalazione o strumento aggiunto al catalogo lo rende più preciso per chi lo usa dopo di te.</p></section>`;
// What each part of the anonymous summary says in this scan, and what it is used for (dashboard).
const contribTable = (k: Contribution) => {
  const sum = (o: Record<string, number>) => Object.values(o).reduce((n, x) => n + x, 0);
  const unk = k.unclassified.packages.length + sum(k.unclassified.other);
  const cov = k.coverage.reduce((m, c) => { for (const [s, n] of Object.entries(c.status)) m[s] = (m[s] ?? 0) + n; return m; }, {} as Record<string, number>);
  const qs = k.questionnaire?.questions ?? [], over = qs.reduce((n, q) => n + q.overclaim, 0), under = qs.reduce((n, q) => n + q.underclaim, 0), unv = qs.reduce((n, q) => n + q.unverifiable, 0);
  const rk = k.risk, kt = k.connector_traces, gr = k.grants, pl = k.plan;
  const LV: Record<string, [string, string]> = { critical: ['critico', 'critici'], high: ['alto', 'alti'], medium: ['medio', 'medi'], low: ['basso', 'bassi'] };
  const CF: Record<string, string> = { high: 'alta', medium: 'media', low: 'bassa' };
  const ORDER = ['critical', 'high', 'medium', 'low'];
  const byLv = (o: Record<string, number>) => ORDER.filter(x => o[x]).map(x => `${o[x]} ${LV[x][o[x] === 1 ? 0 : 1]}`).join(', ');
  const GK: Record<string, [string, string]> = { 'remote-session': ['sessione remota', 'sessioni remote'], routine: ['routine', 'routine'] };
  const rows: [string, string, string][] = [
    ['Strumenti che ASCESA non conosce', unk ? `${plural(k.unclassified.packages.length, 'pacchetto pubblico', 'pacchetti pubblici')}${sum(k.unclassified.other) ? `, ${sum(k.unclassified.other)} altri senza nome` : ''}` : 'nessuno', 'scrivere le voci del catalogo che mancano'],
    ['Copertura per fonte', Object.entries(cov).map(([s, n]) => `${n} ${STATUS_IT[s] ?? s}`).join(', ') || '—', 'correggere i punti in cui ASCESA non trova o non legge i file'],
    ['Deduzioni incerte', String(sum(k.uncertain.by_source)), 'capire quali voci del catalogo verificare per prime'],
    ['Rilievi per regola', `${k.findings.reduce((n, x) => n + x.total, 0)} su ${plural(k.findings.length, 'regola', 'regole')}, di cui ${k.findings.reduce((n, x) => n + x.uncertain, 0)} incerti`, 'trovare le regole che segnalano troppo o troppo poco'],
    ...(rk ? [['Rischio', `${rk.level ? LV[rk.level][0] : 'nessuno'}${rk.tentative ? `, da confermare (${rk.confirmed ? LV[rk.confirmed][0] : 'nessuno'} con i soli confermati)` : ''}; ${plural(sum(rk.by_level), 'rischio', 'rischi')}${sum(rk.by_level) ? `: ${byLv(rk.by_level)}; affidabilità ${['low', 'medium', 'high'].filter(x => rk.by_confidence[x]).map(x => `${rk.by_confidence[x]} ${CF[x]}`).join(', ')}` : ''}`, 'capire se il livello che ASCESA dà è tarato bene'] as [string, string, string]] : []),
    ...(kt ? [['Tracce dei connettori', kt.traces || kt.declared_without_trace ? `${plural(kt.traces, 'traccia', 'tracce')}${kt.traces ? `: ${[kt.confirmed && `${plural(kt.confirmed, 'confermata', 'confermate')} dalle risposte`, kt.denied && plural(kt.denied, 'smentita', 'smentite'), kt.unknown && `${kt.unknown} con «non so»`, kt.not_in_answers && `${kt.not_in_answers} senza risposta`].filter(Boolean).join(', ')}` : ''}${kt.declared_without_trace ? `; ${plural(kt.declared_without_trace, 'connettore dichiarato attivo', 'connettori dichiarati attivi')} senza traccia sul computer` : ''}` : 'nessuna traccia e nessun connettore dichiarato', 'decidere quanto pesare un connettore visto solo come traccia'] as [string, string, string]] : []),
    ...(gr ? [['Permessi alle cartelle', gr.total ? `${plural(gr.total, 'permesso', 'permessi')} (${Object.entries(gr.by_kind).map(([x, n]) => `${n} ${(GK[x] ?? [x, x])[n === 1 ? 0 : 1]}`).join(', ')}): ${gr.folder_missing} su cartelle che non esistono più` : 'nessuno', 'capire quanti permessi sono residui, per pesare meglio la regola R9'] as [string, string, string]] : []),
    ...(pl ? [['Decisioni del piano', pl.decided ? `${plural(pl.decided, 'decisione', 'decisioni')} su ${pl.decided + pl.undecided} azioni${pl.by_rule.length ? `: ${pl.by_rule.map(r => `${r.rule} ${[r.remediated && plural(r.remediated, 'risolta', 'risolte'), r.accepted && plural(r.accepted, 'accettata', 'accettate'), r.not_applicable && `${r.not_applicable} non applicabil${r.not_applicable === 1 ? 'e' : 'i'}`].filter(Boolean).join(', ')}`).join('; ')}` : ''}` : 'nessuna decisione presa nel piano', 'le azioni segnate «non applicabile», sommate su molti computer, indicano le regole che fanno falsi allarmi'] as [string, string, string]] : []),
    ['Questionario', k.questionnaire ? `${plural(over, 'risposta sovrastimata', 'risposte sovrastimate')}, ${plural(under, 'sottostimata', 'sottostimate')}${unv ? `, ${unv} non verificabili` : ''}` : 'non compilato', 'trovare le domande che si fraintendono'],
    ['Versioni, sistema e piattaforme', `${OS_IT[k.os] ?? k.os}; ${k.clients.map(c => `${CLIENT_IT[c.kind] ?? c.kind}${c.version ? ' ' + c.version : ''}`).join(', ') || '—'}`, 'sapere dove gira ASCESA e non contare due volte lo stesso computer'],
  ];
  return `<div class="tablewrap"><table class="scale"><thead><tr><th>Cosa contiene</th><th>Nel tuo caso</th><th>A cosa serve</th></tr></thead><tbody>${rows.map(([a, b, c]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(b)}</td><td class="small">${esc(c)}</td></tr>`).join('')}</tbody></table></div>`;
};

export function contributeTab(k: Contribution): string {
  return `${thanks}
<section id="contribuisci" class="card"><h2>Invia un riepilogo anonimo</h2>
<p class="lead">Dice dove ASCESA ha fatto fatica e se i suoi risultati sembrano tarati bene. Nessuna domanda: è preparato dalla scansione, dalle risposte che hai già dato e dalle decisioni prese nel piano.</p>
<p class="small">Niente parte da solo: lo invii tu. Non contiene nomi di cartelle, file, account, connettori, progetti o agenti, né percorsi, contenuti, risposte o segreti. Gli unici nomi in chiaro sono quelli dei pacchetti pubblici che ASCESA non conosce; quelli di un editore sconosciuto (<code>@nome/…</code>) possono essere privati e sono solo contati. Il codice <code>env</code> è anonimo e serve solo a non contare due volte lo stesso computer.</p>
<div class="contrib-actions"><button class="btn pri" type="button" data-contrib="issue">Apri una segnalazione su GitHub</button><button class="btn" type="button" data-contrib="copy">Copia il riepilogo</button><button class="btn" type="button" data-contrib="download">Scarica il file</button><span class="small" id="contrib-msg" role="status"></span></div>
<p class="small">GitHub: serve un account, il modulo si apre già compilato e lo invii tu (se il riepilogo è troppo lungo, viene copiato e basta incollarlo). Copia: da incollare in una mail o in un messaggio. Scarica: <code>contributo.json</code> da allegare.</p></section>
<details class="card contrib-what"><summary><b>Cosa invii</b> <span class="small">· apri per vedere ogni voce e il contenuto esatto</span></summary>
${contribTable(k)}
<details class="plain"><summary>Contenuto esatto del riepilogo</summary><pre class="contrib">${esc(JSON.stringify(k, null, 2))}</pre></details></details>`;
}
