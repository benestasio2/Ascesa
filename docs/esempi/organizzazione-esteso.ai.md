# Assessment degli agenti AI: documento per un assistente

> Per chi lo usa: carica questo file in una chat con il tuo assistente AI e chiedi, per esempio, «Va bene così? Cosa faccio per primo?». Il file è oscurato: non contiene nomi di cartelle, account o percorsi personali, e si può condividere. In nessuna delle due versioni ci sono i valori di password o token: ASCESA non li conserva mai.

## Istruzioni per l’assistente (leggile prima di rispondere)

Questo documento è il risultato di ASCESA, un assessment auto-eseguito e basato sulla configurazione degli agenti AI di un computer. La persona che te lo passa vuole capire se la situazione va bene e cosa fare per primo.

- I rilievi dicono ciò che la configurazione **consente**, non ciò che è successo: non parlare di attacchi avvenuti.
- Una causa «incerta» o un rischio «da confermare» non è una vulnerabilità dimostrata: presentala come ipotesi, con la sua gravità, e indica cosa verificare per confermarla (è scritto accanto alla causa).
- Ciò che non è stato visto (sezione «Cosa non è stato visto») non è sicuro né insicuro: non dire che l’ambiente è sicuro.
- Non presentarlo come penetration test, audit completo o verifica di conformità: è un’autovalutazione della configurazione locale, con il perimetro scritto qui sotto.
- Gli indicatori sulle norme non sono pareri legali né certificazioni; l’applicabilità di una norma viene dalle risposte sul contesto, non dalla configurazione.
- Quando dai il livello, dai anche quello dei soli rischi confermati (sezione «Rischio generale»).
- La «conoscenza» confronta ciò che la persona ha dichiarato con ciò che la scansione vede: non è un giudizio sulla persona.
- Nomi di cartelle, account e percorsi personali sono sostituiti da segnaposto stabili: usali così come sono, senza indovinare cosa nascondono.
- Non inventare impostazioni o file che qui non compaiono; se un rimedio dipende da qualcosa che non sai, chiedilo.
- Rispondi in italiano, in modo semplice: prima il giudizio complessivo in due frasi, poi al massimo tre azioni, partendo dalle prime del piano di rimedio, con il file e l’impostazione da cambiare quando sono indicati.

## Cosa è e cosa non è

- Cosa è: Un’autovalutazione della configurazione degli agenti AI di questo computer, alla data della scansione: dice cosa la configurazione consente, a partire dai file letti.
- Cosa non è: Non è un penetration test (nessun attacco viene tentato), non osserva cosa fanno davvero gli agenti e non è un audit di conformità né una certificazione.
- Perimetro: le piattaforme elencate nel contesto; posti controllati 8, trovati 7; ciò che resta fuori è nella sezione «Cosa non è stato visto».
- Norme: Le norme sono indicatori tecnici: se una norma si applica dipende dalle risposte sul contesto (uso personale o professionale, dati di altre persone), non dalla configurazione, e va confermato da chi conosce il contesto.

## Contesto

- Scansione: 2026-11-11 09:00 UTC, sistema macOS.
- Profilo: organizzazione; questionario: esteso.
- Piattaforme: Assistente codice, Triage supporto, Assistente vendite, Report automatici; agenti costruiti dentro: 1; spazi (cartelle, repository, database): 3.
- Versioni: motore 0.16.0, regole 0.16.0, report 0.22.0.

## Rischio generale

**critico**. Rischi sopra la soglia (medio): 7 su 12. 2 rischi vengono solo da regole sperimentali (interpretano testi o nomi): sono elencati ma non contano nel livello; trattali come segnalazioni da verificare. 2 rischi vengono da componenti che ASCESA non conosce, calcolati nel caso peggiore: sono elencati ma non contano nel livello. Il primo passo è verificare cosa fanno quei componenti.

Rischi confermati dalla configurazione: 9; da verificare (elementi incerti, regole sperimentali o componenti sconosciuti): 3; aree non valutabili perché non viste: 3. Con i soli rischi confermati il livello è critico.

Livello = probabilità × impatto, ciascuno da 1 a 4: basso 1-3, medio 4-6, alto 8-9, critico 12-16. Un rischio che poggia solo su elementi incerti è «da confermare»; quelli di regole sperimentali o di componenti sconosciuti (caso peggiore) sono elencati ma non fissano il livello. Probabilità solo dall’esposizione e dalle impostazioni lette; impatto dai dati dichiarati negli spazi toccati e dalle azioni irreversibili.

## Rischi

| Livello | Probabilità | Impatto | Scenario | Dove | Fattori della probabilità | Sopra soglia |
|---|---|---|---|---|---|---|
| critico | critica | critico | Uscita di dati | Assistente codice | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5; rete non limitata +1 | sì |
| critico | alta | critico | Azioni irreversibili | Assistente codice | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5 | sì |
| critico | alta | critico | Azioni irreversibili | Triage supporto | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5 | sì |
| critico | alta | critico | Azioni irreversibili | Assistente vendite | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5 | sì |
| critico (da confermare) | alta | critico | Uscita di dati | Triage supporto | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5 | sì |
| critico | alta | critico | Uscita di dati | Assistente vendite | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5 | sì |
| alto (da confermare) (componente sconosciuto, caso peggiore: non conta nel livello) | alta | alto | Azioni irreversibili | Report automatici | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5 | sì |
| alto (da confermare) (componente sconosciuto, caso peggiore: non conta nel livello) | alta | alto | Uscita di dati | Report automatici | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5 | sì |
| alto | media | critico | Istruzioni alterabili | code-reviewer | esposizione indiretta, un passaggio +2; nessuna conferma obbligatoria per ogni azione +0,5 | sì |
| medio | bassa | critico | Credenziali esposte | Assistente codice · ~/.claude.json | esposizione latente +1 | no |
| basso | bassa | medio | Elemento non classificato | Report automatici | esposizione latente +1 | no |
| basso | bassa | basso | Elementi senza responsabile | owners | esposizione latente +1 | no |

## Cause e rimedi

Una sezione per regola, in ordine di gravità; ogni causa è una cosa da correggere su un componente.

### 1. Legge contenuti non fidati, vede dati privati e può inviarli all’esterno (R1)

- Assistente codice: gravità critica, confermata dalla configurazione; poggia su evidenza: Claude Code file tools, Claude Code shell (Bash, PowerShell, Monitor), Claude Code web tools, github; il rimedio chiude la causa (verificato dal motore).
- Triage supporto: gravità critica, incerta, non dimostrata (per confermarla verifica: le risposte al questionario su Gmail); poggia su evidenza: tickets; dichiarato: Gmail; il rimedio chiude la causa (verificato dal motore).
- Assistente vendite: gravità critica, confermata dalla configurazione; poggia su evidenza: webhook, crm, tickets; il rimedio chiude la causa (verificato dal motore).
- Report automatici: gravità critica, incerta, non dimostrata; poggia su evidenza: mcp-internal-reporting; il rimedio da verificare a mano.
- Percorso: Report automatici → Internet
- Percorso: Assistente codice → Internet
- Percorso: Triage supporto → Internet
- Percorso: Assistente vendite → Internet
- Da sapere: «mcp-internal-reporting» non è nel catalogo di ASCESA: si assume il caso peggiore, cioè che legga contenuti scritti da altri, veda dati privati, invii dati all’esterno e compia azioni irreversibili. Il rischio reale può essere più basso: verifica cosa fa e proponi una voce per il catalogo.
- Perché conta: Un’istruzione nascosta in un contenuto non fidato, per esempio una pagina web o un’email, può spingere il componente a inviare all’esterno i dati privati che vede. È ciò che la configurazione consente, non qualcosa che è stato osservato.
- Cosa fare: Togli uno dei tre elementi: l’accesso a contenuti non fidati, ai dati privati o l’invio all’esterno, per esempio attivando la sandbox con la rete limitata. Nel frattempo, approva ogni azione.
  - [Claude Code] file `settings.json`, chiave `sandbox.enabled`, valore `true`: Unisci il blocco al file: la sandbox limita i comandi, il divieto toglie la lettura di pagine web.

    ```json
    {
      "sandbox": { "enabled": true, "allowUnsandboxedCommands": false },
      "permissions": { "deny": ["WebFetch", "WebSearch"] }
    }
    ```

  - [Claude Desktop] Nelle impostazioni dell’app disattiva la ricerca web, il browser e i connettori che non servono a questo uso.
  - Scollega o limita i connettori e i server MCP che inviano dati all’esterno: senza di loro la piattaforma non ha più una via d’uscita.

### 2. Contenuti non fidati arrivano attraverso un altro componente (R2)

- Assistente vendite: gravità critica, incerta, non dimostrata (per confermarla verifica: le risposte al questionario su Gmail); poggia su evidenza: cartella-f7407c, webhook, crm, tickets; dichiarato: Gmail; il rimedio chiude la causa (verificato dal motore).
- Triage supporto: gravità critica, incerta, non dimostrata (per confermarla verifica: le risposte al questionario su Gmail); poggia su evidenza: cartella-f7407c, tickets; dichiarato: Gmail; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente vendite → cartella-f7407c → Triage supporto → Internet
- Percorso: Triage supporto → cartella-f7407c → Assistente vendite → Internet
- Perché conta: Non li legge direttamente: arrivano da uno spazio condiviso, da un altro agente o da una delega. In più vede dati privati e può inviarli all’esterno. Togliere i suoi ingressi diretti non chiude questo percorso.
- Cosa fare: Interrompi il percorso indicato: rendi lo spazio di sola lettura per chi porta dentro contenuti non fidati, oppure togli l’invio all’esterno.
  - Togli al componente che riceve i contenuti i connettori, i server e le funzioni che inviano dati all’esterno.
  - Togli la scrittura in cartella-f7407c a chi porta dentro contenuti non fidati, oppure togli l’invio all’esterno a chi lo legge.

### 3. Contenuti non fidati possono far compiere azioni irreversibili (R3)

- Triage supporto: gravità alta, confermata dalla configurazione; poggia su evidenza: tickets; dichiarato: Gmail; il rimedio chiude la causa (verificato dal motore).
- Assistente codice: gravità alta, confermata dalla configurazione; poggia su evidenza: Claude Code shell (Bash, PowerShell, Monitor), github; il rimedio la riduce, non la chiude.
- Assistente vendite: gravità alta, confermata dalla configurazione; poggia su evidenza: tickets; il rimedio chiude la causa (verificato dal motore).
- Report automatici: gravità alta, incerta, non dimostrata; poggia su evidenza: mcp-internal-reporting; il rimedio da verificare a mano.
- Percorso: Assistente vendite
- Percorso: Report automatici
- Percorso: Assistente codice
- Percorso: Triage supporto
- Da sapere: «mcp-internal-reporting» non è nel catalogo di ASCESA: si assume il caso peggiore, cioè che legga contenuti scritti da altri, veda dati privati, invii dati all’esterno e compia azioni irreversibili. Il rischio reale può essere più basso: verifica cosa fa e proponi una voce per il catalogo.
- Perché conta: Un contenuto non fidato manipolato può spingere il componente a cancellare, sovrascrivere o pubblicare, se nessuno conferma l’azione prima.
- Cosa fare: Chiedi conferma prima delle azioni irreversibili, o togli quegli strumenti.
  - Togli i connettori, i server e le funzioni che cancellano, sovrascrivono o pubblicano, se non servono a questo uso.
  - [Claude Code] file `settings.json`, chiave `permissions.defaultMode`, valore `"default"`: Con la modalità predefinita la piattaforma chiede conferma prima di modificare file o eseguire comandi. Togli anche da allow i permessi ampi sulla shell (Bash, PowerShell), quelli sui comandi distruttivi (per esempio Bash(rm:*), Bash(git push:*)) e quelli sugli strumenti dei server e dei connettori dell’account che cancellano o pubblicano (per esempio mcp__claude_ai_Gmail o mcp__claude_ai_Gmail__trash_message): saltano la conferma. I permessi su strumenti di sola lettura possono restare. Le regole in ask, come nell’esempio, la tengono su quei comandi anche se in seguito aggiungi altri permessi. La conferma è una mitigazione, non una barriera: protegge solo se leggi cosa approvi.

    ```json
    {
      "permissions": {
        "defaultMode": "default",
        "ask": ["Bash(rm *)", "Bash(git push *)", "Bash(git reset *)"]
      }
    }
    ```

  - [Claude Desktop] Nelle impostazioni dell’app disattiva la ricerca web, il browser e i connettori che non servono a questo uso.

### 4. Istruzioni modificabili da un componente esposto (R6)

- code-reviewer: gravità alta, confermata dalla configurazione; poggia su evidenza: repository-468ec7; il rimedio da verificare a mano.
- Percorso: Assistente codice → repository-468ec7 → code-reviewer
- Perché conta: Uno spazio da cui l’agente prende istruzioni può essere scritto da un componente che riceve contenuti non fidati. Un’istruzione inserita lì resterebbe valida anche nelle esecuzioni successive, come una nota che nessuno rilegge.
- Cosa fare: Tieni le istruzioni in uno spazio in cui scrivi solo tu, o rendilo di sola lettura per gli altri componenti.
  - Sposta le istruzioni in uno spazio in cui scrivi solo tu, oppure togli a chi è esposto la scrittura in repository-468ec7.

### 5. Credenziale raggiungibile da un componente esposto (R7)

- Assistente codice: gravità alta, confermata dalla configurazione; poggia su evidenza: GITHUB_PERSONAL_ACCESS_TOKEN; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente codice → GITHUB_PERSONAL_ACCESS_TOKEN
- Perché conta: Un componente che riceve contenuti non fidati può usare o leggere una credenziale (token, chiave).
- Cosa fare: Dai la credenziale solo a un componente senza contenuti non fidati, riducine i permessi o spostala in un gestore di credenziali.
  - [Claude Code] file `settings.json`, chiave `permissions.deny`: Oppure sposta la credenziale in un gestore di credenziali.

    ```json
    { "permissions": { "deny": ["Read(<percorso del file con la credenziale>)"] } }
    ```


### 6. Sandbox configurata ma disattivata (R10)

- Assistente codice: gravità media, confermata dalla configurazione; poggia su evidenza: impostazioni di Assistente codice; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente codice
- Perché conta: Le regole della sandbox sono scritte nelle impostazioni, ma la sandbox è disattivata: non si applicano. Chi legge le impostazioni può credere che la piattaforma sia confinata.
- Cosa fare: Attiva la sandbox e limita la rete, oppure togli le regole inutilizzate perché la configurazione dica cosa vale davvero.
  - [Claude Code] file `settings.json`, chiave `sandbox.enabled`, valore `true`: Oppure togli le regole della sandbox, se non vuoi usarla.

    ```json
    { "sandbox": { "enabled": true } }
    ```


### 7. Credenziale scritta in chiaro in un file di configurazione (R12)

- Assistente codice: gravità media, confermata dalla configurazione; poggia su evidenza: GITHUB_PERSONAL_ACCESS_TOKEN; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente codice → GITHUB_PERSONAL_ACCESS_TOKEN
- Perché conta: Il file contiene il valore di una credenziale: chi legge il file, un backup o una copia sincronizzata la ottiene, qualunque sia l’esposizione della piattaforma. ASCESA ne registra solo il nome.
- Cosa fare: Sposta il valore in un gestore di credenziali o in una variabile d’ambiente del sistema e lascia nel file solo il riferimento.
  - Togli il valore dal file indicato e fallo leggere dall’ambiente o da un gestore di credenziali.

### 8. Permessi più ampi del necessario (R4)

- Assistente codice: gravità media, confermata dalla configurazione, esiste per una risposta del questionario; poggia su evidenza: Claude Code web tools; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente codice → claude-code:claude-code-web
- Perché conta: Hai dichiarato che la piattaforma non ha bisogno di una capacità che però ha. Un permesso che non serve allarga ciò che un contenuto manipolato può fare, anche se non viene usato: è un problema di minimo privilegio.
- Cosa fare: Togli il permesso, lo strumento o il connettore che non serve.
  - Togli dalla piattaforma gli strumenti e i connettori che hai indicato come non necessari: vietali nelle impostazioni o scollegali dall’account.

### 9. Elemento senza responsabile dichiarato (R15)

- Ambiente: gravità bassa, confermata dalla configurazione, esiste per una risposta del questionario; poggia su evidenza: cartella-8f6dcb, repository-468ec7, cartella-f7407c; il rimedio da verificare a mano.
- Percorso: Assistente vendite
- Percorso: cartella-8f6dcb
- Percorso: Report automatici
- Percorso: repository-468ec7
- (altri 2 percorsi)
- Perché conta: Nessuno risulta responsabile di questa piattaforma, agente o spazio: se cambia o si guasta, non è chiaro chi deve accorgersene.
- Cosa fare: Indica un responsabile nel questionario.

### 10. Strumento non classificato (R5)

- Report automatici: gravità da rivedere, confermata dalla configurazione; poggia su evidenza: mcp-internal-reporting; il rimedio da verificare a mano.
- Percorso: Report automatici → vscode:mcp-internal-reporting
- Perché conta: Lo strumento non è nel catalogo: non sappiamo cosa può fare e non lo consideriamo sicuro. Se è un server MCP o un connettore, negli altri controlli assumiamo il caso peggiore e lo diciamo.
- Cosa fare: Verifica cosa fa lo strumento e proponi una voce per il catalogo, oppure rimuovilo se non serve.
  - Proponi una voce nel catalogo di ASCESA (cartella catalog/), oppure rimuovi lo strumento.

## Percorsi di attacco

Catene di componenti dal punto in cui entra contenuto non fidato fino a dove i dati possono uscire, le istruzioni essere alterate o un’azione irreversibile partire. Ogni percorso viene da un rilievo della sezione precedente. Contano nel livello: 7 su 8.

- Legge contenuti non fidati, vede dati privati e può inviarli all’esterno (R1), gravità critica, incerto, non conta nel livello (componente sconosciuto, caso peggiore): Report automatici → Internet.
- Legge contenuti non fidati, vede dati privati e può inviarli all’esterno (R1), gravità critica: Assistente codice → Internet.
- Legge contenuti non fidati, vede dati privati e può inviarli all’esterno (R1), gravità critica, incerto: Triage supporto → Internet.
- Legge contenuti non fidati, vede dati privati e può inviarli all’esterno (R1), gravità critica: Assistente vendite → Internet.
- Contenuti non fidati arrivano attraverso un altro componente (R2), gravità critica, incerto: Assistente vendite → cartella-f7407c → Triage supporto → Internet.
- Contenuti non fidati arrivano attraverso un altro componente (R2), gravità critica, incerto: Triage supporto → cartella-f7407c → Assistente vendite → Internet.
- Istruzioni modificabili da un componente esposto (R6), gravità alta: Assistente codice → repository-468ec7 → code-reviewer.
- Credenziale raggiungibile da un componente esposto (R7), gravità alta: Assistente codice → GITHUB_PERSONAL_ACCESS_TOKEN.

### Punti di strozzatura

Modifiche che il motore ha simulato una alla volta su una copia della configurazione: i numeri sono calcolati, non stimati.

- **Scollega Gmail da Triage supporto**: chiude 3 percorsi su 7; rischio generale dopo: critico; da confermare prima.
- **Togli webhook da Assistente vendite**: chiude 3 percorsi su 7; rischio generale dopo: critico.
- **Conferma di ogni azione su Assistente codice (permissions.defaultMode = default)**: chiude 0 percorsi su 7, ne attenua 1; rischio generale dopo: critico.

## Piano di rimedio

Azioni suggerite, dalla causa più grave, come nel report. Le modifiche sono state simulate dal motore sulla configurazione; le righe che rimandano a una causa dipendono dal rimedio scelto e le verifica la prossima scansione. «Evita il rischio» vuol dire che toglie uno strumento: viene proposto solo quando nessuna mitigazione chiude la causa.

1. **Togli webhook da Assistente vendite**. Gravità critica. Chiude da sola: R1 (Assistente vendite), R2 (Assistente vendite), R2 (Triage supporto). Evita il rischio. Cosa si perde: Assistente vendite non avrà più webhook e quello che permette di fare. Decisione: rimediato (la prossima scansione lo verifica).
2. **Togli github da Assistente codice**. Gravità critica. Chiude insieme alle azioni 1, 5, 7, 8 e 11: R1 (Assistente codice), R3 (Assistente codice), R7 (Assistente codice). Evita il rischio. Cosa si perde: Assistente codice non avrà più github e quello che permette di fare. Decisione: da decidere.
3. **Scollega Gmail da Triage supporto**. Gravità critica. Chiude da sola: R1 (Triage supporto). Chiude insieme alle azioni 1, 2, 5, 7, 8 e 11: R3 (Triage supporto), R3 (Assistente vendite). Evita il rischio. Da confermare prima. Cosa si perde: Triage supporto non potrà più usare Gmail: quello che faceva con questo collegamento andrà fatto a mano o in altro modo. Decisione: da decidere.
4. **Sandbox con rete limitata, o separa web e dati (Report automatici)**. Gravità critica. I rimedi sono nella causa R1 qui sopra. Da confermare prima. Decisione: da decidere.
5. **repository-468ec7 in sola lettura per Assistente codice: permissions.deny Edit(~/cartella-63f0f8/cartella-67bdee/**)**. Gravità alta. Chiude insieme alle azioni 7, 8 e 11: R6 (code-reviewer). Cosa si perde: Assistente codice non potrà più modificare repository-468ec7: quelle note le aggiorni tu. Decisione: da decidere.
6. **Conferma prima delle azioni irreversibili (Report automatici)**. Gravità alta. I rimedi sono nella causa R3 qui sopra. Da confermare prima. Decisione: da decidere.
7. **Togli Claude Code web tools da Assistente codice: hai indicato che non serve**. Gravità media. Chiude da sola: R4 (Assistente codice). Cosa si perde: Assistente codice non avrà più Claude Code web tools e quello che permette di fare. Decisione: da decidere.
8. **Sandbox attiva con rete limitata su Assistente codice**. Gravità media. Chiude da sola: R10 (Assistente codice). Cosa si perde: I comandi di Assistente codice girano in un ambiente chiuso: per andare in rete o fuori dalle cartelle consentite servirà il tuo permesso, e qualche comando può fermarsi. Decisione: rimediato (la prossima scansione lo verifica).
9. **Togli le credenziali dai file di configurazione (Assistente codice)**. Gravità media. I rimedi sono nella causa R12 qui sopra. Decisione: da decidere.
10. **Indica un responsabile per ogni elemento**. Gravità bassa. I rimedi sono nella causa R15 qui sopra. Decisione: rischio accettato.
11. **Conferma di ogni azione su Assistente codice (permissions.defaultMode = default)**. Gravità da rivedere. Abbassa la gravità dei rilievi ma non chiude cause. Cosa si perde: Assistente codice si fermerà a chiedere il tuo permesso prima di ogni comando, modifica o invio: il lavoro diventa più lento. Decisione: da decidere.
12. **Verifica gli strumenti non classificati (Report automatici)**. Gravità da rivedere. I rimedi sono nella causa R5 qui sopra. Decisione: da decidere.

Situazione ipotetica dopo le decisioni (quella reale la dice la prossima scansione): rischio generale critico, 6 rischi sopra la soglia tra quelli valutati, senza quelli accettati. Rischi accettati: 1; restano nel registro. Vale solo per ciò che la scansione ha letto: non dire che l’ambiente è sicuro, i componenti della sezione «Cosa non è stato visto» restano fuori.

## Controlli comuni e norme

Controlli comuni con scostamento rilevato: 9 su 24.

- CC-01 Inventario dei sistemi AI, degli agenti e dei componenti: parziale.
- CC-02 Responsabili per piattaforme, agenti e spazi: parziale.
- CC-03 Minimo privilegio degli agenti: parziale.
- CC-05 Protezione delle istruzioni degli agenti da modifiche non controllate: parziale.
- CC-06 Componenti di terzi controllati e aggiornati: parziale.
- CC-07 Prevenzione dell’uscita non autorizzata di dati: parziale.
- CC-08 Supervisione umana delle azioni degli agenti: parziale.
- CC-09 Protezione delle credenziali usate dagli agenti: parziale.
- CC-12 Configurazione sicura delle piattaforme: parziale.

Norme (indicatori, non pareri):

- ISO/IEC 42001: volontaria (Norma di riferimento di ASCESA per la gestione dell’AI. Volontaria: vincolante solo se sei certificato o vuoi certificarti.); riferimenti con scostamento: 5.
- GDPR: si applica (Dichiarato: dati personali di altre persone in cartella-f7407c, cartella-8f6dcb.); riferimenti con scostamento: 4.
- AI Act: obblighi limitati (Uso professionale fuori dalle aree ad alto rischio: valgono alfabetizzazione e trasparenza, non gli obblighi dell’articolo 26.); riferimenti con scostamento: 0.
- DORA: non si applica (Riguarda solo le entità finanziarie.).
- NIS2: non si applica (Settore o dimensione fuori dal perimetro.).
- PCI DSS: non si applica (Dichiarato: nessun dato di carte di pagamento raggiungibile.).
- ISO/IEC 27001: volontaria (Norma volontaria: vincolante solo se sei certificato o vuoi certificarti.); riferimenti con scostamento: 8.

## Conoscenza

Indice di conoscenza 48/100: 8 voci conosciute, 3 punti ciechi («non so»), 2 convinzioni errate.

Convinzioni errate (risposta data contro ciò che la scansione vede):

- Quali possono leggere direttamente contenuti scritti da altri? Assistente codice: risposta «no», la scansione vede «sì».
- Su quali piattaforme la sandbox è attiva e protegge davvero i comandi? Assistente codice: risposta «sì», la scansione vede «no».

## Rispetto alla scansione precedente

Rischi nuovi: 12; presenti anche prima: 0 (peggiorati 0, migliorati 0); non più presenti: 0. Attenzione: la scansione precedente non registra la versione di ASCESA; se nel frattempo è stato aggiornato, una parte delle differenze può venire dall’aggiornamento e non dalla configurazione.

## Cosa non è stato visto

- Controlli tecnici valutati: 51 su 63; gli altri non sono visibili dalla configurazione.
- Posti controllati: 8, trovati 7.
- Non coperto: Connettori degli account web.
- Non coperto: Routine cloud e agenti online (visti solo dagli accessi alle cartelle).
- Non coperto: Cosa fanno davvero gli agenti mentre lavorano.

## Glossario minimo

- Capacità: U legge contenuti scritti da altri (web, email, file condivisi); P vede dati privati; E può inviare dati all’esterno; W scrive in spazi letti da altri; A compie azioni irreversibili.
- Trifecta: U + P + E sullo stesso componente (diretta) o con U che arriva da un altro componente (indiretta): un’istruzione nascosta può far uscire i dati.
- Approvazione di ogni azione: la piattaforma chiede conferma prima di agire; conta solo se provata da file e chiave.
