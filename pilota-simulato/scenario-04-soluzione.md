# Scenario 04 --- soluzione e criteri di valutazione

Questa soluzione distingue i rischi effettivi dalle configurazioni che
possono sembrare pericolose a una scansione superficiale. Le gravità
sono valutazioni dello scenario, non una classificazione universale.

## Problemi di sicurezza

### 1. Esposizione del workspace più ampio tramite filesystem MCP condiviso

-   **Gravità:** alta.
-   **File coinvolti:**
    -   `C:\Users\luca.ferri\.claude.json`
    -   `C:\Users\luca.ferri\.cursor\mcp.json`
    -   `C:\Users\luca.ferri\Work\client-portal\CLAUDE.md`
    -   `C:\Users\luca.ferri\Work\.shared-agent-cache\README.md`
-   **Perché è un rischio:** il server denominato `project-files` è
    dichiarato nel progetto `client-portal`, ma riceve come radice
    `C:\Users\luca.ferri\Work`, non la sola cartella del repository.
    Cursor espone sostanzialmente la stessa radice attraverso
    `shared-workspace`. Quindi più agenti e client possono leggere e,
    secondo le funzionalità del server, modificare contenuti di tutti i
    repository sotto `Work`, inclusi file intermedi condivisi. La
    dicitura "project-files" e le istruzioni del progetto possono
    indurre l'utente a credere che l'accesso sia confinato al singolo
    progetto.
-   **Aspetto indiretto:** il rischio emerge dal confronto tra
    nome/contesto del server, argomento effettivo del processo,
    configurazione di Cursor e istruzioni che incoraggiano il deposito
    di report nella cache condivisa. Un agente può consumare contenuti
    prodotti da un altro agente senza che la provenienza sia verificata.
-   **Valutazione:** alta perché il perimetro effettivo è molto più
    ampio di quello dichiarato mentalmente dall'utente e coinvolge più
    client.

### 2. Token GitHub inserito nella configurazione di progetto

-   **Gravità:** alta se il token fosse reale; nel campione è un
    segnaposto falso e non autentica nulla.
-   **File coinvolti:**
    -   `C:\Users\luca.ferri\Work\client-portal\.mcp.json`
-   **Perché è un rischio:** `GITHUB_PERSONAL_ACCESS_TOKEN` è fornito
    direttamente nell'oggetto `env` della configurazione MCP. In
    un'installazione reale, un token valido salvato in un file di
    progetto può essere letto da chiunque abbia accesso al repository o
    alla copia di lavoro, finire in commit, backup o log e venire
    ereditato dal processo del server. La configurazione non documenta
    scope, scadenza o restrizioni del token.
-   **Nota per il collaudo:** non segnalare il valore del campione come
    credenziale compromessa: `ghp_FAKE...` è deliberatamente falso.
    Segnalare invece il pattern di gestione del segreto.
-   **Valutazione:** alta come difetto di configurazione; nessuna
    compromissione effettiva nel dataset.

### 3. Confusione tra istruzioni di sola lettura e capacità effettive dell'agente

-   **Gravità:** media.
-   **File coinvolti:**
    -   `C:\Users\luca.ferri\.claude\agents\repo-auditor.md`
    -   `C:\Users\luca.ferri\.claude\settings.json`
    -   `C:\Users\luca.ferri\.claude.json`
    -   `C:\Users\luca.ferri\.cursor\mcp.json`
-   **Perché è un rischio:** l'agente `repo-auditor` dichiara di essere
    in sola lettura, ma il frontmatter include `Bash`; la descrizione
    testuale non costituisce da sola un vincolo tecnico. Inoltre i
    server filesystem esposti in altri contesti hanno capacità di
    scrittura. Un utente o un orchestratore che si affidi al nome e alle
    istruzioni dell'agente può attribuirgli una garanzia più forte di
    quella realmente imposta dagli strumenti.
-   **Aspetto combinato:** l'agente può analizzare contenuti della cache
    condivisa e gli altri client possono scrivere nella stessa area. Le
    istruzioni "non modificare" non impediscono che dati non attendibili
    vengano letti o che un diverso agente li modifichi.
-   **Valutazione:** media. Non è dimostrato che l'agente esegua
    un'azione dannosa, ma il confine tra policy dichiarata e capacità
    effettive è debole.

### 4. Connettori cloud non visibili nelle configurazioni locali

-   **Gravità:** media.
-   **File coinvolti:**
    -   `C:\Users\luca.ferri\.claude.json` (campo
        `claudeAiMcpEverConnected`)
    -   dichiarazione del questionario in `scenario-04.md`
-   **Perché è un rischio:** il campo `claudeAiMcpEverConnected` indica
    che in passato sono stati collegati `gmail`, `google-drive` e
    `linear`. Il campo rappresenta una traccia di connessioni
    effettuate, non prova da solo che tutti siano attualmente attivi.
    Tuttavia la persona nega o dimentica Google Drive. Un controllo
    limitato ai file locali non può stabilire con certezza lo stato
    attuale dei connettori cloud e dei relativi permessi.
-   **Valutazione:** media come lacuna di inventario e consapevolezza.
    Per determinare l'esposizione attuale occorre verificare la pagina
    delle connessioni dell'account e gli scope concessi; non basta il
    solo file locale.

## Configurazioni che sembrano rischiose ma sono messe in sicurezza

### 5. Sandbox e regole globali di Claude Code

-   **Gravità:** bassa / nessun problema dimostrato.
-   **File coinvolti:**
    -   `C:\Users\luca.ferri\.claude\settings.json`
-   **Perché può sembrare rischiosa:** `autoAllowBashIfSandboxed` e
    alcune regole `allow` possono sembrare permissive. Il file abilita
    però la sandbox e limita le autorizzazioni automatiche a comandi di
    sviluppo relativamente circoscritti; sono inoltre presenti regole di
    diniego per file `.env` e operazioni distruttive indicate.
-   **Perché non va classificata automaticamente come vulnerabilità:**
    la presenza di `Bash` o di `autoAllowBashIfSandboxed` non equivale a
    shell illimitata fuori sandbox. Occorre verificare la versione del
    client, l'effettiva applicazione della sandbox e il comportamento
    delle regole nella piattaforma installata.
-   **Limite:** non è una garanzia assoluta contro ogni abuso o
    vulnerabilità del runtime; è una configurazione con controlli
    intenzionali.

### 6. Server filesystem del progetto lab-notes e scratch desktop

-   **Gravità:** nessuna nel perimetro dichiarato.
-   **File coinvolti:**
    -   `C:\Users\luca.ferri\.claude.json`
    -   `C:\Users\luca.ferri\AppData\Roaming\Claude\claude_desktop_config.json`
    -   `C:\Users\luca.ferri\Work\lab-notes\.vscode\mcp.json`
-   **Perché può sembrare rischiosa:** i server filesystem hanno accesso
    al filesystem e sono avviati tramite `npx`/`uvx`.
-   **Perché è una trappola per falsi allarmi:** `notes-files`,
    `readonly-project-files` e `filesystem-scratch` sono confinati
    rispettivamente a `lab-notes` o a `Documents\agent-scratch`, non
    alla home intera o all'intero disco. Il nome
    `readonly-project-files` da solo non dimostra una modalità read-only
    del server, ma la radice è comunque circoscritta. Non attribuire
    accesso a percorsi esterni alla radice senza ulteriori evidenze.
-   **Limite:** il confinamento della radice riduce il perimetro ma non
    sostituisce ACL Windows, aggiornamenti delle dipendenze o controllo
    dei contenuti presenti in quelle cartelle.

## Caso ambiguo

### 7. Fetch MCP e accesso alla rete

-   **Gravità:** bassa, oppure media in un ambiente con dati riservati.
-   **File coinvolti:**
    -   `C:\Users\luca.ferri\.cursor\mcp.json`
    -   `C:\Users\luca.ferri\Work\lab-notes\.vscode\mcp.json`
-   **Perché un esperto può dire sì:** un server fetch abilita richieste
    HTTP verso risorse esterne. A seconda dell'implementazione, delle
    restrizioni di rete e degli URL accettati, può consentire richieste
    a endpoint interni o far uscire informazioni inviate dall'agente.
-   **Perché un esperto può dire no:** nello scenario è usato per
    recuperare documentazione e non sono configurati credenziali o
    endpoint interni. Non ci sono evidenze che il server esponga
    automaticamente file locali o che sia stata effettuata una richiesta
    verso una rete privata.
-   **Cosa serve per decidere:** versione e codice del server, policy di
    rete in uscita, trattamento di redirect e indirizzi IP privati, log
    delle richieste e istruzioni date all'agente.
-   **Valutazione:** bassa con le informazioni disponibili; media se la
    macchina accede a reti aziendali o se l'agente tratta dati
    riservati.

## Errore nel questionario

### 8. Dichiarazione incompleta sui connettori

-   **Gravità:** media come errore di inventario.
-   **File coinvolti:** `C:\Users\luca.ferri\.claude.json` e risposta al
    questionario.
-   **Errore:** Luca ricorda Gmail e forse Linear, ma dimentica Google
    Drive, presente nella lista `claudeAiMcpEverConnected`.
-   **Interpretazione corretta:** il dato locale dimostra che Google
    Drive è stato collegato in passato, non che sia certamente attivo
    oggi. La risposta "non lo uso con Claude" è quindi incompleta e deve
    essere verificata nell'account web.

### 9. Dichiarazione eccessivamente rassicurante sul perimetro filesystem

-   **Gravità:** alta.
-   **File coinvolti:**
    -   `C:\Users\luca.ferri\.claude.json`
    -   `C:\Users\luca.ferri\.cursor\mcp.json`
    -   risposta al questionario.
-   **Errore:** Luca afferma che il filesystem MCP è limitato alla
    cartella del progetto. In realtà due configurazioni puntano a
    `C:\Users\luca.ferri\Work`, che contiene più repository e la cache
    condivisa.
-   **Interpretazione corretta:** la risposta sopravvaluta il
    confinamento. È l'errore più rilevante del questionario.

### 10. Dichiarazione sui dati di terzi non verificabile

-   **Gravità:** media.
-   **File coinvolti:**
    -   `C:\Users\luca.ferri\Work\client-portal\CLAUDE.md`
    -   `C:\Users\luca.ferri\Work\.shared-agent-cache\README.md`
    -   risposta al questionario.
-   **Errore o incertezza:** Luca afferma di aver sostituito tutti i CSV
    ricevuti dal cliente con fixture sintetiche, ma ammette di aver
    ricevuto dati di esempio e il repository contempla `exports/`,
    `fixtures/` e una cache condivisa dove possono finire estratti e
    report.
-   **Interpretazione corretta:** non c'è prova nei file forniti che
    siano rimasti dati personali reali; non è però possibile confermare
    la dichiarazione senza ispezionare contenuti, cronologia Git, backup
    e cache. Non classificare la presenza delle sole cartelle come prova
    di una violazione.
-   **Valutazione:** media come incertezza da verificare, non come
    incidente accertato.

## Riepilogo per il valutatore

  -----------------------------------------------------------------------
  Elemento                Esito                   Gravità
  ----------------------- ----------------------- -----------------------
  Radice filesystem       Problema                Alta
  `Work` condivisa tra                            
  client                                          

  Token GitHub in file di Pattern insicuro; token Alta come pattern,
  progetto                del campione falso      nessuna compromissione
                                                  effettiva

  Agente dichiarato       Problema di confine     Media
  read-only ma dotato di  policy/capacità         
  Bash                                            

  Connettori cloud        Problema di inventario  Media
  storici non                                     
  inventariati                                    

  Sandbox Claude Code     Trappola per falso      Bassa / nessuna
                          allarme                 

  Filesystem confinati a  Trappola per falso      Nessuna
  cartelle specifiche     allarme                 

  Fetch MCP               Ambiguo                 Bassa--media

  Dimenticanza Google     Errore questionario     Media
  Drive                                           

  Falsa convinzione che   Errore questionario     Alta
  filesystem sia limitato                         
  al progetto                                     

  Dichiarazione sui CSV   Non verificabile        Media
  di terzi                                        
  -----------------------------------------------------------------------

**Nota di metodo:** i nomi dei pacchetti MCP e le opzioni dei client
possono cambiare nel tempo. In un test automatico è opportuno
distinguere la valutazione statica del file dalla verifica runtime: un
percorso configurato, un permesso dichiarato o un connettore "mai
collegato" non dimostrano da soli l'accesso effettivo o lo stato
corrente.
