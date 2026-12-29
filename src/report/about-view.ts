/* About: what was not seen, the method and the scope (A1, A2), the coverage, the evidence and, for the printed copy, the answers. */
import { FACTORS } from '../engine/risk.ts';
import type { Cap } from '../engine/types.ts';
import { CAP, CLIENT_IT, detailIt, esc, FACTOR_IT, GLOSSARY, OS_IT, SCALE } from './glossary.ts';
import { SCOPE_NOT } from './scope.ts';
import { thanks } from './contribute-view.ts';
import { cap1, list, plural, pts, RL_IT, STATUS_IT, THR_IT } from './view.ts';
import type { View } from './view.ts';

/* The one disclaimer of the report: in the method and in the footer, never repeated in the tabs. */
export const DISCLAIMER = 'ASCESA è un assessment auto-eseguito e basato sulla configurazione: descrive ciò che la configurazione consente, non ciò che è stato osservato. Gli indicatori di compliance sono letture tecniche, non pareri legali.';
const TRI_IT: Record<string, string> = { yes: 'sì', no: 'no', unknown: 'non so', personal: 'solo per me', organisation: 'per lavoro o per un’organizzazione',
  public: 'pubblico', private: 'privato', none: 'nessuno', people: 'altre persone', cloud: 'routine o automazioni nel cloud',
  web: 'pagine web', email: 'email', files: 'file condivisi', other: 'altro', third: 'dati personali di altre persone', economic: 'dati economici', credentials: 'credenziali' };
const CTX_IT: Record<string, string> = { use: 'Uso degli agenti', personal_data: 'Dati personali di altre persone', card_data: 'Dati di carte di pagamento', high_risk_area: 'Decisioni su persone in ambiti sensibili' };

export function aboutTab(view: View): string {
  const { snap, res, rules, assets, answers, an, name, t, goto, platforms, subagents, productLine, when, unseen, hasAnswers, worstNames, wcLevel, gaps, levelFirst } = view, K = an.knowledge;
  const unseenBox = `<section><h2>Cosa non abbiamo visto</h2><p class="small">${esc(unseen.join(' · '))}. Il risultato vale solo per quello che abbiamo letto: ${goto('copertura', 'copertura')}.</p>${hasAnswers ? '<p class="small">Il report tiene conto delle risposte al questionario, segnate come conosciute.</p>' : '<p class="small">Il <a href="#questionario" data-goto="questionario">questionario</a> aggiunge quello che dal PC non si vede: chi altro scrive negli spazi con istruzioni, cosa fanno gli agenti nel cloud, il contesto per le norme.</p>'}</section>`;
  // Coverage (C8): one row per place, with the instruction files and the spaces the findings rest on.
  const rows = new Map<string, { source: string; location: string; status: string; details: string[] }>();
  const addRow = (source: string, location: string, status: string, detail?: string) => {
    if (!location) return;
    const r = rows.get(location) ?? { source, location, status, details: [] };
    if (detail && !r.details.includes(detail)) r.details.push(detail);
    rows.set(location, r);
  };
  snap.coverage.searched.forEach(s => addRow(CLIENT_IT[s.source] ?? s.source, s.location, s.status, s.detail ? detailIt(s.detail) : undefined));
  (snap.instructions ?? []).forEach(i => addRow(name(i.client), i.path, 'found', 'file di istruzioni'));
  (snap.agents ?? []).forEach(a => a.path && addRow(name(a.client), a.path, 'found', `istruzioni dell’agente ${a.name}${a.confidence === 'possible' ? ' (possibile)' : ''}`));
  (snap.skills ?? []).forEach(k => k.path && addRow(name(k.client), k.path, 'found', `skill ${k.name}`));
  (snap.stores ?? []).forEach(s => addRow('spazio', s.location, 'found', `spazio “${s.label ?? s.location}”${s.kind === 'git-repo' ? ', repository' : ''}`));
  const coverage = `<div class="tablewrap"><table><thead><tr><th>Fonte</th><th>Posizione</th><th>Esito</th></tr></thead><tbody>
${[...rows.values()].map(s => `<tr><td>${esc(s.source)}</td><td><code>${esc(s.location)}</code></td><td>${esc(STATUS_IT[s.status] ?? s.status)}${s.details.length ? `<br><span class="small">${esc(s.details.join(' · '))}</span>` : ''}</td></tr>`).join('')}
</tbody></table></div>`;
  // Why the level is that one, in full: the first sentence is also in the summary.
  const rk = an.risk, expN = rk.experimental ?? 0, one = worstNames.length === 1;
  // Experimental rules (shown, not counted): said next to the level so that nobody misses them.
  const expNote = expN ? ` ${plural(expN, 'rischio viene', 'rischi vengono')} da regole sperimentali: ${expN === 1 ? 'è elencato' : 'sono elencati'} ma non ${expN === 1 ? 'conta' : 'contano'} nel livello finché lo studio pilota non ne misura la precisione.` : '';
  const worstNote = worstNames.length ? ` <b>${one ? '1 componente da verificare' : `${worstNames.length} componenti da verificare`}</b> (${esc(list(worstNames.slice(0, 4)))}${worstNames.length > 4 ? ' e altri' : ''}): ASCESA non sa con certezza cosa ${one ? 'fa' : 'fanno'}, quindi ${one ? 'il suo rischio è calcolato' : 'il loro rischio è calcolato'} nel caso peggiore e non conta nel livello. ${wcLevel ? `Nel caso peggiore il livello sarebbe ${RL_IT[wcLevel].toLowerCase()}.` : 'Anche nel caso peggiore il livello non cambierebbe.'} Verifica cosa ${one ? 'fa' : 'fanno'} per avere un livello completo.` : '';
  const levelReason = levelFirst + (rk.cause ? ` ${plural(rk.above, 'rischio è', 'rischi sono')} sopra la soglia di accettazione (${THR_IT[an.threshold]}).${rk.tentative ? ` Il rischio più alto dipende da elementi incerti; con i soli confermati il livello sarebbe ${rk.confirmed ? RL_IT[rk.confirmed].toLowerCase() : 'nessun rischio'}.` : ''}` : '')
    + expNote + worstNote + (gaps ? ` ${esc(gaps)}` : '');
  const found = [...rows.values()].filter(r => r.status === 'found').length;
  const searchedKinds = [...new Set(snap.coverage.searched.map(s => s.source))].filter(k => !snap.clients.some(c => c.kind === k));
  const metodo = `
<section id="metodo"><h2>Metodo e perimetro</h2>
<dl class="method">
<dt>Obiettivo</dt><dd>Capire quanto sono esposti gli agenti AI di questo computer: cosa possono leggere, dove possono scrivere, da dove entrano contenuti non fidati e da dove i dati possono uscire.</dd>
<dt>Perimetro</dt><dd>Computer: ${esc(OS_IT[snap.host.os] ?? snap.host.os)}${snap.host.os_version ? ` ${esc(snap.host.os_version)}` : ''} · utente: Utente locale (nome non registrato)<br>Piattaforme analizzate: ${esc(list(platforms.map(p => productLine(p) && productLine(p) !== p.name ? `${p.name} (${productLine(p)})` : p.name)) || 'nessuna')}${subagents.length ? ` · agenti: ${subagents.length}` : ''}${searchedKinds.length ? `<br>Cercate ma non trovate o non lette: ${esc(list(searchedKinds.map(k => CLIENT_IT[k] ?? k)))}` : ''}</dd>
<dt>Data e ora</dt><dd>${esc(when)}</dd>
<dt>Eseguita da</dt><dd>Utente locale (nome non registrato), con ASCESA in sola lettura: nessun file del computer è stato modificato e nessun dato è stato inviato.</dd>
<dt>Fonti lette</dt><dd>${plural(found, 'posizione letta', 'posizioni lette')}: file di configurazione delle piattaforme, file di istruzioni, definizioni degli agenti e spazi. Elenco completo nella ${goto('copertura', 'copertura')}.</dd>
<dt>Cosa è escluso</dt><dd>Elencato in cima a questa scheda, in «Cosa non abbiamo visto».</dd>
<dt>Cosa non è</dt><dd>${esc(SCOPE_NOT)}</dd>
<dt>Avvertenza</dt><dd>${esc(DISCLAIMER)}</dd>
<dt>Limiti noti</dt><dd><ul class="small"><li>Legge la configurazione, non osserva cosa fanno gli agenti: ogni rilievo dice cosa la configurazione consente.</li><li>Quando la configurazione non elenca gli strumenti integrati, le capacità vengono dal catalogo e possono essere incomplete per le versioni più recenti.</li><li>Gli agenti nel cloud e i connettori degli account si vedono solo in parte dal computer.</li><li>Gli accessi concessi a sessioni e routine restano finché non vengono revocati: dal computer non si vede se sono ancora usati.</li><li>Le capacità di una voce del catalogo sono verificate solo se una persona le ha controllate su una fonte dichiarata negli ultimi sei mesi; le altre voci sono bozze e i rilievi che ne dipendono lo dicono.</li><li>Le regole sperimentali (${esc(rules.rules.filter(r => r.status === 'experimental').map(r => r.id).join(', ') || 'nessuna')}) interpretano testi o nomi: i loro rilievi sono elencati ma non contano nel livello finché lo studio pilota non ne misura la precisione.</li><li>Il risultato vale alla data della scansione.</li></ul></dd>
</dl>
<h3 id="scala">Scala di gravità</h3>
<div class="tablewrap"><table class="scale"><thead><tr><th>Gravità</th><th>Quando</th><th>Esempio</th></tr></thead><tbody>${SCALE.map(([g, crit, ex]) => `<tr><td><b>${esc(g)}</b></td><td class="small">${esc(crit)}</td><td class="small">${esc(ex)}</td></tr>`).join('')}</tbody></table></div>
<p class="small"><b>Gravità dei rilievi</b>: la scala qui sopra classifica le vulnerabilità. Una gravità si riduce solo con la prova, nella configurazione, che ogni azione viene approvata.</p>
<h3 id="rischio-metodo">Metodo di rischio</h3><p class="small">Valutazione del rischio secondo la ISO 31000: contesto (questionario), identificazione (scenari dai rilievi), analisi (probabilità e impatto), ponderazione (soglia di accettazione). Il trattamento lo decide chi usa lo strumento, nel ${goto('raccomandazioni', 'piano di rimedio')}, dove per ogni azione sceglie se rimediare o accettare il rischio; la scansione successiva ne misura l’effetto. ISO 31000 non prescrive un metodo: questo è il metodo di ASCESA. Attività corrispondenti nel NIST AI RMF: GOVERN 1.3, MAP 5.1, MEASURE 2.7. Etichette dei livelli sul modello del NIST SP 800-30.</p>
<p class="small"><b>Probabilità</b> (bassa, media, alta, critica = 1-4), solo da esposizione e impostazioni lette nella configurazione: ogni fattore porta i punti qui sotto, che si sommano. Fino a 1,5 punti = 1, fino a 2,5 = 2, fino a 3,5 = 3, oltre = 4; quando i contenuti non fidati arrivano solo attraverso altri passaggi la probabilità non supera 3. La conoscenza non entra nella probabilità: è un indicatore a parte, segnalato accanto al rischio.</p>
<div class="tablewrap"><table class="scale"><thead><tr><th>Fattore</th><th>Punti</th></tr></thead><tbody>${Object.entries(FACTORS).map(([code, n]) => `<tr><td class="small">${esc(cap1(FACTOR_IT[code]))}</td><td>${pts(n)}</td></tr>`).join('')}</tbody></table></div>
<p class="small"><b>Impatto</b> (basso, medio, alto, critico = 1-4): credenziali, dati personali di altre persone o un pacchetto malevolo 4; dati economici o personali propri 3; dati non dichiarati 2; nessun dato sensibile 1; +1 se il componente può compiere azioni irreversibili, salvo quando la sandbox le tiene nella cartella di lavoro.</p>
<p class="small"><b>Livello</b> = probabilità × impatto: basso 1-3, medio 4-6, alto 8-9, critico 12-16. Il livello del report è quello del rischio più alto.</p>
<p class="small"><b>Incertezza</b>: un rischio che poggia solo su elementi incerti (capacità dedotte dal catalogo, voci non verificate) è «da confermare», e accanto al livello si dice quale sarebbe con i soli rischi confermati. I rischi di regole sperimentali e quelli calcolati nel caso peggiore per componenti sconosciuti sono elencati ma non fissano il livello. Ciò che non è stato visto non entra nel calcolo: non è né sicuro né insicuro.</p>
<p class="small"><b>Affidabilità</b> di ogni rischio, nel registro: <b>alta</b> se tutto ciò su cui poggia è stato letto nella configurazione, con voci del catalogo verificate; <b>media</b> se una parte poggia su risposte al questionario, su voci del catalogo non verificate, su elementi non letti o su un’approvazione che non si legge in un file; <b>bassa</b> se poggia solo su elementi non letti, solo su regole sperimentali o su un componente sconosciuto supposto nel caso peggiore. Non cambia il livello: dice quanto verificarlo prima di agire.</p>
<p class="small"><b>In questo report:</b> ${levelReason}</p>
<h3>Glossario</h3><dl class="gloss">${GLOSSARY.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
<h3 id="legenda">Legenda</h3>
<p class="small">I codici e i simboli che compaiono nelle schede.</p>
<h4>Regole</h4>
<div class="tablewrap"><table class="scale legend-rules"><thead><tr><th>Codice</th><th>Cosa segnala</th></tr></thead><tbody>${rules.rules.map(r => `<tr><td><b>${esc(r.id)}</b></td><td class="small">${esc(t(r.id).title)}${r.status === 'experimental' ? ' <span class="chip">sperimentale: non conta nel livello</span>' : ''}</td></tr>`).join('')}</tbody></table></div>
<h4>Capacità degli strumenti</h4><dl class="gloss legend-dl">${(Object.keys(CAP) as Cap[]).map(k => `<dt>${k}</dt><dd>${esc(CAP[k])}</dd>`).join('')}</dl>
<h4>Simboli del grafo</h4><dl class="gloss legend-dl"><dt>Linea tratteggiata</dt><dd>Un percorso che non conta nel livello: viene da una regola sperimentale o dal caso peggiore di un componente sconosciuto.</dd><dt>× rossa</dt><dd>Un collegamento che la modifica simulata toglie.</dd><dt>da solo</dt><dd>Un agente che lavora nel cloud senza nessuno davanti allo schermo.</dd><dt>Lettere sul nodo</dt><dd>Le capacità della piattaforma o dell’agente, con le lettere qui sopra.</dd><dt>Dove esce</dt><dd>Le uscite dei dati, secondo il catalogo: Web (richieste a qualsiasi indirizzo: browser, fetch, comandi), Messaggi a persone (email, chat, commenti, inviti), Condivisione e pubblicazione (permessi, link pubblici, siti e repository pubblicati). Internet quando il canale non è noto: componente sconosciuto o voce senza canale.</dd></dl>
</section>`;
  type Cov = { location: string; status: string; sha256?: string; modified?: string; keys?: { key: string; value: string }[] };
  const withProof = (snap.coverage.searched as Cov[]).filter(s => s.sha256);
  const appendix = `<section id="appendice"><h2>Appendice delle evidenze</h2>${withProof.length
    ? `<p class="lead">Per ogni file letto: impronta SHA-256, data di modifica e le sole chiavi usate con il loro valore (mai i segreti). Chi ha accesso agli stessi file può verificare senza rifare la scansione.</p><div class="tablewrap"><table class="scale"><thead><tr><th>File</th><th>Impronta e modifica</th><th>Chiavi usate</th></tr></thead><tbody>${withProof.map(s => `<tr><td><code>${esc(s.location)}</code></td><td class="small"><code>${esc(s.sha256!.slice(0, 16))}…</code><br>${esc(s.modified ?? '')}</td><td class="small">${(s.keys ?? []).map(k => `<code>${esc(k.key)}</code> = <code>${esc(k.value)}</code>`).join('<br>') || '—'}</td></tr>`).join('')}</tbody></table></div>`
    : `<p class="small">Questo snapshot viene dal collettore ${esc(snap.collector?.version ?? '')}, che non registra impronte e chiavi dei file letti. Una nuova scansione le aggiunge.</p>`}</section>`;
  // Annex (1.11): the answers the report rests on, so that the printed copy shows them too.
  const v = (x: unknown) => (Array.isArray(x) ? x : [x]).map(y => TRI_IT[String(y)] ?? String(y)).join(', ');
  const ans: [string, string][] = !answers ? [] : [
    // Knowledge block: the answer given for each item, as the knowledge index reads it.
    ...(K?.items ?? []).filter(i => i.belief !== undefined).map(i => [`${i.question} · ${i.label}`, TRI_IT[i.belief!] ?? i.belief!] as [string, string]),
    ...(K?.novelty ?? []).map(x => [`Elemento nuovo: ${x.label}`, x.state === 'known' ? 'lo sapevo' : 'non lo sapevo o nessuna risposta'] as [string, string]),
    ...Object.entries(answers.owners ?? {}).map(([id, o]) => [`Responsabile di ${name(id)}`, o] as [string, string]),
    ...Object.entries(answers.needs ?? {}).flatMap(([p, m]) => Object.entries(m).map(([e, x]) => [`${name(p)} ha bisogno di ${e}`, v(x)] as [string, string])),
    ...(answers.meta?.responder ? [['Chi ha risposto', `${answers.meta.responder}${answers.meta.date ? `, il ${answers.meta.date}` : ''}`] as [string, string]] : []),
    ...Object.entries(answers.context ?? {}).map(([k, x]) => [CTX_IT[k] ?? k, v(x)] as [string, string]),
    ...Object.entries(answers.stores ?? {}).flatMap(([loc, x]) => Object.entries(x).map(([k, y]) => [`${loc}: ${k === 'other_writers' ? 'chi altro scrive' : k === 'visibility' ? 'visibilità' : 'dati contenuti'}`, v(y)] as [string, string])),
    ...Object.entries(answers.agents ?? {}).flatMap(([n, x]) => Object.entries(x).map(([k, y]) => [`${n}: ${k === 'sources' ? 'da dove legge' : k === 'writes' ? 'dove scrive' : k}`, v(y)] as [string, string])),
    ...Object.entries(answers.connectors ?? {}).map(([n, x]) => [`${n}: ancora collegato`, v(x)] as [string, string]),
  ];
  const annex = `<section id="allegato" class="printonly"><h2>Allegato: risposte al questionario</h2>${ans.length ? `<div class="tablewrap"><table class="scale"><thead><tr><th>Domanda</th><th>Risposta</th></tr></thead><tbody>${ans.map(([q, a]) => `<tr><td class="small">${esc(q)}</td><td class="small">${esc(a)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="small">Nessuna risposta: il report si basa solo sulla scansione.</p>'}
</section>`;
  const covCard = `<section><h2>Metodo e copertura</h2><p class="small">${plural(found, 'posizione letta', 'posizioni lette')} su ${rows.size} controllate, in sola lettura: nessun file modificato, nessun dato inviato. ${goto('metodo', 'Metodo e perimetro')} · ${goto('legenda', 'Legenda')} · ${goto('copertura', 'Copertura completa')} · ${goto('appendice', 'Appendice delle evidenze')}</p></section>`;
  return `${assets.contribution ? '' : thanks}
<div class="dgrid">${unseenBox}${covCard}</div>
${metodo}
<section id="copertura"><h2>Copertura</h2><p class="lead">Ogni posizione controllata e il suo esito.</p>${coverage}${res.notes.length ? `<h3 id="note-scansione">Note della scansione</h3><ul class="small">${res.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</section>
${appendix}
${annex}`;
}
