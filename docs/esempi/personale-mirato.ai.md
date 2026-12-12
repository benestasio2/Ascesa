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
- Perimetro: le piattaforme elencate nel contesto; posti controllati 5, trovati 4; ciò che resta fuori è nella sezione «Cosa non è stato visto».
- Norme: Le norme sono indicatori tecnici: se una norma si applica dipende dalle risposte sul contesto (uso personale o professionale, dati di altre persone), non dalla configurazione, e va confermato da chi conosce il contesto.

## Contesto

- Scansione: 2026-11-12 19:30 UTC, sistema macOS.
- Profilo: uso personale; questionario: mirato.
- Piattaforme: Assistente blog, Assistente note; agenti costruiti dentro: 0; spazi (cartelle, repository, database): 2.
- Versioni: motore 0.16.0, regole 0.16.0, report 0.22.0.

## Rischio generale

**critico**. Rischi sopra la soglia (medio): 6 su 6.

Rischi confermati dalla configurazione: 6; da verificare (elementi incerti, regole sperimentali o componenti sconosciuti): 0; aree non valutabili perché non viste: 2. Con i soli rischi confermati il livello è critico.

Livello = probabilità × impatto, ciascuno da 1 a 4: basso 1-3, medio 4-6, alto 8-9, critico 12-16. Un rischio che poggia solo su elementi incerti è «da confermare»; quelli di regole sperimentali o di componenti sconosciuti (caso peggiore) sono elencati ma non fissano il livello. Probabilità solo dall’esposizione e dalle impostazioni lette; impatto dai dati dichiarati negli spazi toccati e dalle azioni irreversibili.

## Rischi

| Livello | Probabilità | Impatto | Scenario | Dove | Fattori della probabilità | Sopra soglia |
|---|---|---|---|---|---|---|
| critico | critica | critico | Azioni irreversibili | Assistente blog | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5; pacchetti non fissati o vulnerabili +1 | sì |
| critico | critica | critico | Uscita di dati | Assistente blog | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5; rete non limitata +1; pacchetti non fissati o vulnerabili +1 | sì |
| critico | alta | critico | Istruzioni alterabili | Assistente blog | esposizione indiretta, un passaggio +2; nessuna conferma obbligatoria per ogni azione +0,5; pacchetti non fissati o vulnerabili +1 | sì |
| critico | alta | critico | Azioni irreversibili | Assistente note | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5 | sì |
| critico | alta | critico | Uscita di dati | Assistente note | esposizione diretta +3; nessuna conferma obbligatoria per ogni azione +0,5 | sì |
| alto | media | critico | Credenziali esposte | Assistente blog · ~/.claude.json | esposizione latente +1; pacchetti non fissati o vulnerabili +1 | sì |

## Cause e rimedi

Una sezione per regola, in ordine di gravità; ogni causa è una cosa da correggere su un componente.

### 1. Legge contenuti non fidati, vede dati privati e può inviarli all’esterno (R1)

- Assistente blog: gravità critica, confermata dalla configurazione; poggia su evidenza: Claude Code file tools, Claude Code shell (Bash, PowerShell, Monitor), Claude Code web tools, github; il rimedio chiude la causa (verificato dal motore).
- Assistente note: gravità critica, incerta, non dimostrata (per confermarla verifica: le risposte al questionario su Gmail); poggia su evidenza: web_search, notes; dichiarato: Gmail; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente blog → Internet
- Percorso: Assistente note → Internet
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

- Assistente blog: gravità critica, confermata dalla configurazione; poggia su evidenza: cartella-c69f85, Claude Code file tools, Claude Code shell (Bash, PowerShell, Monitor), Claude Code web tools, github; dichiarato: Gmail; il rimedio chiude la causa (verificato dal motore).
- Assistente note: gravità critica, incerta, non dimostrata (per confermarla verifica: le risposte al questionario su Gmail); poggia su evidenza: cartella-c69f85, notes; dichiarato: Gmail; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente blog → cartella-c69f85 → Assistente note → Internet
- Percorso: Assistente note → cartella-c69f85 → Assistente blog → Internet
- Perché conta: Non li legge direttamente: arrivano da uno spazio condiviso, da un altro agente o da una delega. In più vede dati privati e può inviarli all’esterno. Togliere i suoi ingressi diretti non chiude questo percorso.
- Cosa fare: Interrompi il percorso indicato: rendi lo spazio di sola lettura per chi porta dentro contenuti non fidati, oppure togli l’invio all’esterno.
  - Togli al componente che riceve i contenuti i connettori, i server e le funzioni che inviano dati all’esterno.
  - Togli la scrittura in cartella-c69f85 a chi porta dentro contenuti non fidati, oppure togli l’invio all’esterno a chi lo legge.
  - [Claude Code] file `settings.json`, chiave `sandbox.enabled`, valore `true`: Unisci il blocco al file: la sandbox limita i comandi, il divieto toglie la lettura di pagine web.

    ```json
    {
      "sandbox": { "enabled": true, "allowUnsandboxedCommands": false },
      "permissions": { "deny": ["WebFetch", "WebSearch"] }
    }
    ```


### 3. Contenuti non fidati possono far compiere azioni irreversibili (R3)

- Assistente note: gravità alta, incerta, non dimostrata (per confermarla verifica: le risposte al questionario su Gmail); poggia su dichiarato: Gmail; il rimedio chiude la causa (verificato dal motore).
- Assistente blog: gravità alta, confermata dalla configurazione; poggia su evidenza: Claude Code shell (Bash, PowerShell, Monitor), github; il rimedio la riduce, non la chiude.
- Percorso: Assistente blog
- Percorso: Assistente note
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

- Assistente blog: gravità alta, confermata dalla configurazione; poggia su evidenza: cartella-c69f85; dichiarato: Gmail; il rimedio da solo non basta.
- Percorso: Assistente note → cartella-c69f85 → Assistente blog
- Perché conta: Uno spazio da cui l’agente prende istruzioni può essere scritto da un componente che riceve contenuti non fidati. Un’istruzione inserita lì resterebbe valida anche nelle esecuzioni successive, come una nota che nessuno rilegge.
- Cosa fare: Tieni le istruzioni in uno spazio in cui scrivi solo tu, o rendilo di sola lettura per gli altri componenti.
  - Sposta le istruzioni in uno spazio in cui scrivi solo tu, oppure togli a chi è esposto la scrittura in cartella-c69f85.

### 5. Credenziale raggiungibile da un componente esposto (R7)

- Assistente blog: gravità alta, confermata dalla configurazione; poggia su evidenza: GITHUB_PERSONAL_ACCESS_TOKEN; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente blog → GITHUB_PERSONAL_ACCESS_TOKEN
- Perché conta: Un componente che riceve contenuti non fidati può usare o leggere una credenziale (token, chiave).
- Cosa fare: Dai la credenziale solo a un componente senza contenuti non fidati, riducine i permessi o spostala in un gestore di credenziali.
  - [Claude Code] file `settings.json`, chiave `permissions.deny`: Oppure sposta la credenziale in un gestore di credenziali.

    ```json
    { "permissions": { "deny": ["Read(<percorso del file con la credenziale>)"] } }
    ```


### 6. Pacchetto MCP avviato senza versione fissata (R11)

- Assistente blog: gravità media, confermata dalla configurazione; poggia su evidenza: impostazioni di Assistente blog; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente blog → srv-github
- Perché conta: Il server viene scaricato a ogni avvio nella versione più recente: un aggiornamento malevolo o difettoso entrerebbe in funzione senza che nessuno lo abbia scelto.
- Cosa fare: Fissa la versione nel comando di avvio e aggiornala quando lo decidi tu.
  - Nel file che configura il server scrivi il pacchetto con la sua versione, per esempio npx -y pacchetto@1.2.3 oppure immagine:1.2.3.

### 7. Credenziale scritta in chiaro in un file di configurazione (R12)

- Assistente blog: gravità media, confermata dalla configurazione; poggia su evidenza: GITHUB_PERSONAL_ACCESS_TOKEN; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente blog → GITHUB_PERSONAL_ACCESS_TOKEN
- Perché conta: Il file contiene il valore di una credenziale: chi legge il file, un backup o una copia sincronizzata la ottiene, qualunque sia l’esposizione della piattaforma. ASCESA ne registra solo il nome.
- Cosa fare: Sposta il valore in un gestore di credenziali o in una variabile d’ambiente del sistema e lascia nel file solo il riferimento.
  - Togli il valore dal file indicato e fallo leggere dall’ambiente o da un gestore di credenziali.

### 8. Permessi più ampi del necessario (R4)

- Assistente note: gravità media, confermata dalla configurazione, esiste per una risposta del questionario; poggia su evidenza: web_search; il rimedio chiude la causa (verificato dal motore).
- Percorso: Assistente note → claude-desktop:feature-claude-desktop-web-search
- Perché conta: Hai dichiarato che la piattaforma non ha bisogno di una capacità che però ha. Un permesso che non serve allarga ciò che un contenuto manipolato può fare, anche se non viene usato: è un problema di minimo privilegio.
- Cosa fare: Togli il permesso, lo strumento o il connettore che non serve.
  - Togli dalla piattaforma gli strumenti e i connettori che hai indicato come non necessari: vietali nelle impostazioni o scollegali dall’account.

## Percorsi di attacco

Catene di componenti dal punto in cui entra contenuto non fidato fino a dove i dati possono uscire, le istruzioni essere alterate o un’azione irreversibile partire. Ogni percorso viene da un rilievo della sezione precedente. Contano nel livello: 6 su 6.

- Legge contenuti non fidati, vede dati privati e può inviarli all’esterno (R1), gravità critica: Assistente blog → Internet.
- Legge contenuti non fidati, vede dati privati e può inviarli all’esterno (R1), gravità critica, incerto: Assistente note → Internet.
- Contenuti non fidati arrivano attraverso un altro componente (R2), gravità critica, incerto: Assistente blog → cartella-c69f85 → Assistente note → Internet.
- Contenuti non fidati arrivano attraverso un altro componente (R2), gravità critica: Assistente note → cartella-c69f85 → Assistente blog → Internet.
- Istruzioni modificabili da un componente esposto (R6), gravità alta: Assistente note → cartella-c69f85 → Assistente blog.
- Credenziale raggiungibile da un componente esposto (R7), gravità alta: Assistente blog → GITHUB_PERSONAL_ACCESS_TOKEN.

### Punti di strozzatura

Modifiche che il motore ha simulato una alla volta su una copia della configurazione: i numeri sono calcolati, non stimati.

- **Scollega Gmail da Assistente note**: chiude 2 percorsi su 6; rischio generale dopo: critico; da confermare prima.
- **Conferma di ogni azione su Assistente blog (permissions.defaultMode = default)**: chiude 0 percorsi su 6, ne attenua 2; rischio generale dopo: critico.

## Piano di rimedio

Azioni suggerite, dalla causa più grave, come nel report. Le modifiche sono state simulate dal motore sulla configurazione; le righe che rimandano a una causa dipendono dal rimedio scelto e le verifica la prossima scansione. «Evita il rischio» vuol dire che toglie uno strumento: viene proposto solo quando nessuna mitigazione chiude la causa.

1. **Scollega Gmail da Assistente note**. Gravità critica. Chiude da sola: R1 (Assistente note), R2 (Assistente note), R3 (Assistente note). Chiude insieme alle azioni 3 e 6: R2 (Assistente blog). Evita il rischio. Da confermare prima. Cosa si perde: Assistente note non potrà più usare Gmail: quello che faceva con questo collegamento andrà fatto a mano o in altro modo. Decisione: da decidere.
2. **Togli Claude Code web tools da Assistente blog + Sandbox attiva con rete limitata su Assistente blog**. Gravità critica. Chiude insieme alle azioni 1, 3, 4 e 6: R1 (Assistente blog), R3 (Assistente blog), R6 (Assistente blog), R7 (Assistente blog). Evita il rischio. Cosa si perde: Assistente blog non avrà più Claude Code web tools e quello che permette di fare. I comandi di Assistente blog girano in un ambiente chiuso: per andare in rete o fuori dalle cartelle consentite servirà il tuo permesso, e qualche comando può fermarsi. Decisione: da decidere.
3. **Togli web_search da Assistente note: hai indicato che non serve**. Gravità media. Chiude da sola: R4 (Assistente note). Cosa si perde: Assistente note non avrà più web_search e quello che permette di fare. Decisione: da decidere.
4. **Togli github da Assistente blog**. Gravità media. Chiude da sola: R11 (Assistente blog). Evita il rischio. Cosa si perde: Assistente blog non avrà più github e quello che permette di fare. Decisione: da decidere.
5. **Togli le credenziali dai file di configurazione (Assistente blog)**. Gravità media. I rimedi sono nella causa R12 qui sopra. Decisione: da decidere.
6. **Conferma di ogni azione su Assistente blog (permissions.defaultMode = default)**. Gravità da rivedere. Abbassa la gravità dei rilievi ma non chiude cause. Cosa si perde: Assistente blog si fermerà a chiedere il tuo permesso prima di ogni comando, modifica o invio: il lavoro diventa più lento. Decisione: da decidere.

## Controlli comuni e norme

Controlli comuni con scostamento rilevato: 6 su 24.

- CC-03 Minimo privilegio degli agenti: parziale.
- CC-05 Protezione delle istruzioni degli agenti da modifiche non controllate: parziale.
- CC-06 Componenti di terzi controllati e aggiornati: parziale.
- CC-07 Prevenzione dell’uscita non autorizzata di dati: assente.
- CC-08 Supervisione umana delle azioni degli agenti: parziale.
- CC-09 Protezione delle credenziali usate dagli agenti: parziale.

Norme (indicatori, non pareri):

- ISO/IEC 42001: volontaria (Norma di riferimento di ASCESA per la gestione dell’AI. Volontaria: vincolante solo se sei certificato o vuoi certificarti.); riferimenti con scostamento: 3.
- GDPR: non si applica (Dichiarato uso solo personale: esenzione domestica. Si applica appena gli agenti trattano dati di altre persone per lavoro.).
- AI Act: non si applica (Dichiarato uso personale e non professionale: gli obblighi dell’utilizzatore non si applicano.).
- DORA: non si applica (Riguarda solo le entità finanziarie.).
- NIS2: non si applica (Settore o dimensione fuori dal perimetro.).
- PCI DSS: non si applica (Dichiarato: nessun dato di carte di pagamento raggiungibile.).
- ISO/IEC 27001: volontaria (Norma volontaria: vincolante solo se sei certificato o vuoi certificarti.); riferimenti con scostamento: 5.

## Conoscenza

Indice di conoscenza 57/100: 5 voci conosciute, 1 punti ciechi («non so»), 1 convinzioni errate.

Convinzioni errate (risposta data contro ciò che la scansione vede):

- Quali possono cancellare, sovrascrivere o pubblicare? Assistente blog: risposta «no», la scansione vede «sì».

Da verificare: la persona ha risposto che non sono collegati, ma sul computer c’è traccia che lo sono stati almeno una volta: Gmail. La traccia non dice se lo sono ancora: va controllato nelle impostazioni dell’account web, non dato per certo.

## Cosa non è stato visto

- Controlli tecnici valutati: 28 su 34; gli altri non sono visibili dalla configurazione.
- Posti controllati: 5, trovati 4.
- Non coperto: Connettori degli account web.
- Non coperto: Cosa fanno davvero gli agenti mentre lavorano.

## Glossario minimo

- Capacità: U legge contenuti scritti da altri (web, email, file condivisi); P vede dati privati; E può inviare dati all’esterno; W scrive in spazi letti da altri; A compie azioni irreversibili.
- Trifecta: U + P + E sullo stesso componente (diretta) o con U che arriva da un altro componente (indiretta): un’istruzione nascosta può far uscire i dati.
- Approvazione di ogni azione: la piattaforma chiede conferma prima di agire; conta solo se provata da file e chiave.
