# Lezioni dal PoC (novembre 2026)

Cosa ha insegnato il PoC `agent-assessment`, provato su un ecosistema reale (routine cloud, un client locale, chat web). Ogni punto e un requisito per ASCESA.

## Raccolta
1. **Un collettore LLM e fedele ma non deterministico.** Il PoC usava un prompt in Claude Code: ha seguito il copione e trovato cose non richieste, ma la confidenza resta media. In ASCESA il collettore e codice.
2. **Minimizzazione.** "Copia i file citati nei prompt" ha copiato anche dati personali (CSV, log). Si raccolgono solo istruzioni e codice; i file di dati citati si elencano, non si copiano.
3. **Connettori dell'account invisibili in locale.** Posta con invio, archivio documenti e calendario arrivavano dall'account web, non dai file di configurazione. Senza di loro il client locale sembrava senza egress; con loro era il rischio piu alto. Vanno chiesti e dichiarati in copertura.
4. **Percorsi Windows nel JSON** scritti con una sola barra rovesciata: il parser deve tollerarli e segnalare, mai ignorare in silenzio un file non leggibile.
5. **Screenshot**: servono solo se la guida dice esattamente dove andare e cosa deve essere visibile; un'immagine per ogni informazione (rete e variabili separate).
6. **La cartella di lavoro** va creata dove il client puo scrivere: la guida deve dirlo.

## Modello
7. **Piu account della stessa persona.** Una cartella condivisa tra due account dello stesso utente risultava "scrittore esterno" e rendeva lo store non fidato (falso positivo che gonfiava il rischio). L'utente deve poter dire quali account sono suoi.
8. **Rete limitata non vuol dire nessun ingresso.** I domini in allowlist sono contenuto scritto da terzi (U); i gestori di pacchetti sono un ingresso di supply chain. Nel PoC, trattare "limitata" come "chiusa" cancellava l'unico ingresso reale.
9. **Due errori possono compensarsi.** Il falso positivo del punto 7 e l'omissione del punto 8 davano un risultato plausibile per ragioni sbagliate: i test devono controllare i percorsi, non solo il livello finale.
10. **Uso effettivo contro capacita.** Le routine pubblicavano su un repository condiviso, ma il modello lo trattava come semplice capacita. Le istruzioni dell'agente dicono cosa usa davvero.
11. **Le istruzioni sono uno store.** Un repository di note era insieme dati scritti dalle routine e istruzioni di altri agenti, compreso il client locale tramite CLAUDE.md. Il percorso peggiore trovato: web -> routine -> repository -> istruzioni del client locale con posta e rete aperta (regola R6).
12. **Nodi di egress distinti per ambiente.** Un unico nodo "Internet" faceva ereditare alle routine con rete limitata la rete aperta del PC.
13. **Identita e capacita vanno separate.** Le chat girano con lo stesso account delle routine ma non possono scrivere su GitHub: modellarle con la stessa identita creava percorsi falsi.
14. **L'approvazione umana e il controllo compensativo chiave**, ma solo se per azione: la modalita automatica non conta.
15. **Gli agenti di chat non "restano in ascolto"**: esistono quando si apre una sessione; si valutano come parte del client che li esegue (skill -> chat, citazione nel CLAUDE.md -> client locale).
16. **Routine disattivate** con connettori potenti (es. accesso remoto al PC) vanno elencate: riattivarle ripristina l'accesso.

## Report
17. **Due livelli di lettura.** Tutto sullo stesso piano non si capisce; la sintesi deve essere leggibile da chi non e del settore (verdetto, fattori si/no, 3 priorita, niente sigle).
18. **Le intersezioni tra agenti** passano dagli store condivisi: serve una vista dedicata ("chi scrive, chi legge").
19. **Il Play** di un'esecuzione, passo per passo, rende comprensibile il grafo.
20. **Compliance come indicatori**, con applicabilita motivata (dati, contesto) e una lista "da verificare con documenti e persone"; uso personale -> esenzioni.
21. **Inventario Identify** (trovato contro dichiarato, per categoria) e il primo risultato utile anche senza rischi.

## Metodo
22. **Il test reale vale piu di ogni simulazione**: la prova da beta tester ha trovato 8 problemi che la demo non mostrava.
23. **Ogni ipotesi diventa una riga in "lacune e assunzioni"**, con la scelta prudente dichiarata.
24. **Black box.** La prima versione del riconoscimento degli agenti nelle istruzioni cercava nomi di cartella e di colonna presi dal PC dello sviluppatore: su chiunque altro non avrebbe trovato nulla. Ora usa segnali generici, con almeno due segnali indipendenti, e il PC reale serve solo da collaudo alla cieca. I falsi positivi emersi lì (negazioni come "non ha routine", elisioni come "dell'X,") sono diventati fixture fittizie.
