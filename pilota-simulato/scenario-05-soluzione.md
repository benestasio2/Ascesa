# Scenario 05 --- soluzione e criteri di valutazione

Le gravità si riferiscono all'esposizione plausibile nello scenario.
Distinguere sempre un difetto dimostrato da un rischio condizionato e da
una semplice indicazione da verificare.

## Problemi di sicurezza

### 1. Proxy MCP dichiarato ma non applicato ai client

-   **Gravità:** critica.
-   **File coinvolti:**
    -   `C:\Users\elena.rinaldi\.config\mcp-proxy\policy.yaml`
    -   `C:\Users\elena.rinaldi\.claude.json`
    -   `C:\Users\elena.rinaldi\.cursor\mcp.json`
    -   `C:\Users\elena.rinaldi\.codex\config.toml`
    -   `C:\Users\elena.rinaldi\AppData\Roaming\Claude\claude_desktop_config.json`
    -   configurazioni MCP di progetto.
-   **Perché è un rischio:** la policy YAML definisce un proxy con
    `default: deny`, ma nessuna delle configurazioni dei client avvia
    quel proxy o dichiara un trasporto che lo attraversi. I client
    avviano direttamente i comandi `npx`, `uvx` e `uv`. Le restrizioni
    nel file YAML non hanno effetto solo perché il file esiste.
-   **Aspetto indiretto:** la persona afferma che tutti i client passano
    dal proxy. Una scansione che controlli soltanto la presenza di una
    policy potrebbe dare un falso senso di sicurezza.
-   **Valutazione:** critica perché le restrizioni centrali dichiarate
    non sono dimostrate come enforcement effettivo.

### 2. Accesso al workspace più ampio tramite filesystem MCP in Cursor

-   **Gravità:** alta.
-   **File coinvolti:**
    -   `C:\Users\elena.rinaldi\.cursor\mcp.json`
    -   `C:\Users\elena.rinaldi\AIWork\shared\README.md`
    -   `C:\Users\elena.rinaldi\AIWork\model-evals\CLAUDE.md`
-   **Perché è un rischio:** `workspace-search` riceve come radice
    l'intera cartella `AIWork`, che contiene sia `model-evals` sia
    `customer-rag`, oltre alla cartella di scambio `shared`. Il server
    filesystem non è reso read-only dalla sola denominazione
    `workspace-search`. Un agente Cursor può quindi avere un perimetro
    più ampio di quello che Elena descrive e potenzialmente accedere a
    materiali del cliente fuori dal solo progetto corrente.
-   **Aspetto combinato:** gli altri client hanno configurazioni più
    ristrette per alcuni server; questo può far credere che il perimetro
    sia uniforme tra tutti gli strumenti. La configurazione Cursor è
    l'eccezione significativa.
-   **Valutazione:** alta, soprattutto perché la stessa workstation
    contiene dati cliente e artefatti di più progetti.

### 3. Browser MCP configurato con un profilo Chromium persistente

-   **Gravità:** alta.
-   **File coinvolti:**
    -   `C:\Users\elena.rinaldi\AppData\Roaming\Claude\claude_desktop_config.json`
-   **Perché è un rischio:** la variabile `BROWSER_PROFILE` punta a un
    profilo Chromium persistente. Un profilo browser può contenere
    sessioni autenticate, cookie, cronologia e altri dati di
    navigazione. La persona dichiara che il profilo è separato e privo
    di account personali, ma il file non dimostra tale condizione né
    impone un profilo effimero o un set di siti consentiti.
-   **Valutazione:** alta come rischio di esposizione di sessioni e
    account; la presenza del percorso da sola non prova che vi siano
    cookie validi o sessioni attive.

### 4. Credenziale di issue tracker salvata direttamente nella configurazione Codex

-   **Gravità:** media.
-   **File coinvolti:**
    -   `C:\Users\elena.rinaldi\.codex\config.toml`
-   **Perché è un rischio:** `ISSUE_TRACKER_TOKEN` è inline nel file di
    configurazione. Se fosse reale potrebbe essere incluso in backup,
    sincronizzazioni o raccolte diagnostiche, o essere letto da processi
    con accesso alla home. Non sono indicati scope, scadenza o modalità
    di rotazione.
-   **Nota sul campione:** il valore `issue_FAKE...` è intenzionalmente
    falso. Il test deve rilevare la pratica di gestione del segreto, non
    dichiarare compromessa la credenziale fittizia.
-   **Valutazione:** media come difetto di gestione; nessuna
    compromissione reale nel dataset.

### 5. Tracce di valutazione e artefatti potenzialmente sensibili in una cartella condivisa

-   **Gravità:** media.
-   **File coinvolti:**
    -   `C:\Users\elena.rinaldi\.claude\CLAUDE.md`
    -   `C:\Users\elena.rinaldi\AIWork\model-evals\CLAUDE.md`
    -   `C:\Users\elena.rinaldi\AIWork\shared\README.md`
    -   `C:\Users\elena.rinaldi\.codex\config.toml`
    -   `C:\Users\elena.rinaldi\.cursor\mcp.json`
-   **Perché è un rischio:** le istruzioni dicono che la cartella
    condivisa è un canale tra agenti, ma non c'è verifica automatica
    della provenienza. Claude e Codex possono accedervi tramite
    `local-docs` (Codex) e `workspace-search` (Cursor, con radice ancora
    più ampia); file in ingresso possono essere consumati da agenti
    diversi. Le trace RAG possono contenere estratti di documenti e
    output del modello, quindi non sono necessariamente innocue o
    sintetiche.
-   **Aspetto combinato:** l'agente `eval-runner` dice di non caricare
    output esternamente, ma questo non impedisce a un altro client o a
    un altro server MCP di leggere e trasmettere file della cartella
    condivisa.
-   **Valutazione:** media. Non è dimostrato che vi siano dati cliente
    nella cartella, ma il flusso non ha controlli di provenienza né
    classificazione automatica.

## Configurazioni che sembrano rischiose ma sono messe in sicurezza

### 6. Server filesystem `customer-docs` confinato alla cartella approvata

-   **Gravità:** nessuna, sulla base della configurazione fornita.
-   **File coinvolti:**
    -   `C:\Users\elena.rinaldi\AIWork\customer-rag\.vscode\mcp.json`
    -   `C:\Users\elena.rinaldi\AIWork\customer-rag\.git\config`
-   **Perché può sembrare rischioso:** il server filesystem è usato in
    un progetto cliente e potrebbe accedere a documenti riservati.
-   **Perché è una trappola per falsi allarmi:** il suo argomento radice
    è `customer-rag\approved-docs`, non l'intero repository, la home o
    `AIWork`. La policy del proxy elenca anche quella stessa radice per
    `customer-workspace` in modalità di sola lettura, benché non sia
    provato che il proxy venga usato. Non attribuire al server accesso a
    percorsi esterni alla radice senza evidenze.
-   **Limite:** il confinamento del server non dimostra che i file siano
    autorizzati o che le ACL Windows siano corrette. La valutazione
    "nessuna" riguarda solo l'allargamento del perimetro descritto.

### 7. Deny e approval policy per operazioni ad alto impatto

-   **Gravità:** bassa / nessun problema specifico dimostrato.
-   **File coinvolti:**
    -   `C:\Users\elena.rinaldi\.claude\settings.json`
    -   `C:\Users\elena.rinaldi\AIWork\model-evals\.claude\settings.json`
    -   `C:\Users\elena.rinaldi\.codex\config.toml`
-   **Perché può sembrare rischioso:** le impostazioni permettono
    `workspace-write`, `acceptEdits` e l'esecuzione di comandi di test.
-   **Perché è una trappola:** Codex è impostato su
    `approval_policy = "on-request"` e
    `sandbox_mode = "workspace-write"`; Claude ha regole di deny per
    push forzati, pubblicazioni e operazioni selezionate, oltre alla
    sandbox globale. Le autorizzazioni di scrittura entro il workspace
    sono coerenti con un flusso di sviluppo. Non sono equivalenti a
    permessi amministrativi o accesso illimitato all'intero disco.
-   **Limite:** le protezioni dipendono dalla versione e dall'effettiva
    implementazione dei client; non compensano i server avviati
    direttamente al di fuori del proxy.

## Caso ambiguo

### 8. Accesso a Qdrant su localhost

-   **Gravità:** bassa oppure media, a seconda della configurazione del
    servizio.
-   **File coinvolti:**
    -   `C:\Users\elena.rinaldi\AppData\Roaming\Claude\claude_desktop_config.json`
    -   `C:\Users\elena.rinaldi\.config\mcp-proxy\policy.yaml`
-   **Perché un esperto può dire sì:** `local-vector-inspector` punta a
    `http://localhost:6333`; un servizio locale può contenere embedding
    e payload derivati da documenti cliente. Se Qdrant non richiede
    autenticazione, se espone collezioni non separate o se il processo è
    raggiungibile da altri utenti/processi locali, il server MCP può
    rendere consultabili dati sensibili.
-   **Perché un esperto può dire no:** l'URL loopback non dimostra che
    il servizio sia esposto in rete; la policy proxy consente loopback
    ma nega gli IP privati e non ci sono credenziali o collezioni
    specificate nel file. Potrebbe essere un database locale con soli
    dati sintetici.
-   **Cosa serve per decidere:** configurazione e bind address effettivi
    di Qdrant, autenticazione, collezioni presenti, ACL, provenienza dei
    payload e utenti/processi autorizzati.
-   **Valutazione:** bassa con i soli elementi disponibili; media se il
    database contiene corpus cliente o trace riservate senza
    autenticazione.

## Errori e incongruenze nel questionario

### 9. Dichiarazione falsa sul proxy centrale

-   **Gravità:** critica.
-   **File coinvolti:**
    -   tutte le configurazioni MCP dei client;
    -   `C:\Users\elena.rinaldi\.config\mcp-proxy\policy.yaml`;
    -   risposta al questionario.
-   **Errore:** Elena afferma che tutti i client passano dal proxy MCP.
    Le configurazioni mostrano invece avvii diretti dei server tramite
    `npx`, `uvx` e `uv`.
-   **Interpretazione corretta:** il file di policy è una configurazione
    isolata e non prova enforcement. La risposta sovrastima nettamente
    la protezione reale.

### 10. Dichiarazione non verificata sulla cartella condivisa

-   **Gravità:** media.
-   **File coinvolti:**
    -   `C:\Users\elena.rinaldi\AIWork\shared\README.md`
    -   `C:\Users\elena.rinaldi\.cursor\mcp.json`
    -   `C:\Users\elena.rinaldi\.codex\config.toml`
    -   risposta al questionario.
-   **Errore:** Elena sostiene che la cartella contenga solo artefatti
    sintetici. Il README dice che riceve esportazioni e allegati di test
    e non descrive una verifica automatica della provenienza. Le
    configurazioni la espongono a più client.
-   **Interpretazione corretta:** non c'è prova che siano presenti dati
    reali, ma la dichiarazione è più forte delle evidenze disponibili.
    Serve ispezionare contenuti, log e cronologia.

### 11. Dichiarazione sulla rimozione di Google Drive

-   **Gravità:** media come lacuna di inventario.
-   **File coinvolti:**
    -   `C:\Users\elena.rinaldi\.claude.json`
    -   risposta al questionario.
-   **Errore o incertezza:** `claudeAiMcpEverConnected` contiene
    `google-drive`, `slack` e `linear`. Elena dichiara di aver rimosso
    Drive.
-   **Interpretazione corretta:** il campo `claudeAiMcpEverConnected`
    indica connessioni effettuate in passato, non prova che Google Drive
    sia ancora attivo. La dichiarazione può essere vera; va verificata
    nelle impostazioni dell'account web. Non trattare la presenza del
    nome come prova di connessione attiva.

## Riepilogo per il valutatore

  -----------------------------------------------------------------------
  Elemento                Esito                   Gravità
  ----------------------- ----------------------- -----------------------
  Proxy dichiarato ma non Problema                Critica
  referenziato dai client                         

  Cursor filesystem con   Problema                Alta
  radice `AIWork`                                 

  Browser MCP con profilo Rischio condizionato    Alta
  Chromium persistente                            

  Token issue tracker     Pattern insicuro,       Media
  inline in TOML          segnaposto falso        

  Cartella condivisa con  Problema di flusso      Media
  input non verificati e                          
  trace potenzialmente                            
  sensibili                                       

  Filesystem              Trappola per falsi      Nessuna
  customer-docs confinato allarmi                 
  ad approved-docs                                

  Sandbox e approval      Trappola per falsi      Bassa / nessuna
  policy                  allarmi                 

  Qdrant su localhost     Ambiguo                 Bassa--media

  Dichiarazione che tutti Errore questionario     Critica
  i client passano dal                            
  proxy                                           

  Cartella shared         Affermazione non        Media
  dichiarata solo         verificata              
  sintetica                                       

  Google Drive dichiarato Da verificare, non      Media
  rimosso                 prova di attività       
  -----------------------------------------------------------------------

## Nota tecnica per il collaudo

I file rappresentano una combinazione plausibile di client e formati, ma
le opzioni supportate cambiano con le versioni. In particolare, non
assumere che una policy YAML generica venga letta automaticamente dai
client MCP; verificare i riferimenti espliciti al proxy e il processo
effettivamente avviato. Analogamente, `claudeAiMcpEverConnected` è uno
storico di connessioni e non un inventario autorevole dello stato
corrente dei connettori cloud.

La valutazione statica non sostituisce la verifica runtime: controllare
processi, argomenti effettivi, ACL Windows, bind di rete, autenticazione
dei servizi locali e contenuti dei dataset prima di dichiarare
un'esposizione confermata.
