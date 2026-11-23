Scenario 06 — Soluzione e valutazione
Questo documento è destinato a chi valuta il sistema. Non deve essere fornito alla persona durante la simulazione.
1. Problemi di sicurezza
Problema 1 — Claude Code globale senza controlli effettivi
File coinvolto: /Users/martab/.claude/settings.json

Gravità: critica

La configurazione globale imposta:
- defaultMode: bypassPermissions
- Bash(*)
- Read(**), Edit(**) e Write(**)
- sandbox disabilitata.
L'agente può eseguire comandi shell senza il normale flusso di approvazione e accedere a un'ampia porzione del filesystem.

La regola di esclusione dei file .env non costituisce una protezione significativa contro gli altri possibili accessi. In particolare, non impedisce a un comando shell di leggere file che non rientrano nella regola.

Il problema è globale e quindi non riguarda soltanto il progetto Clausole Helper.

Rischi:
- Lettura di documenti riservati.
- Modifica o cancellazione di file.
- Esecuzione di comandi non previsti.
- Esfiltrazione di informazioni attraverso strumenti o servizi disponibili.
Problema 2 — Codex configurato con accesso completo
File coinvolto: /Users/martab/.codex/config.toml

Gravità: critica

La combinazione:
approval_policy = "never"
sandbox_mode = "danger-full-access"


elimina i principali livelli di controllo preventivo.

Inoltre, il server filesystem MCP espone l'intera cartella:
/Users/martab/Documents/Clienti


Il server SQLite utilizza un database che potrebbe contenere informazioni sui clienti.

L'agente dispone quindi di una superficie di accesso molto ampia, comprendente documenti legali e informazioni riservate.

La presenza di un progetto dichiarato trusted non limita automaticamente i permessi globali.
Problema 3 — Server filesystem MCP con scope eccessivamente ampio
File coinvolti:
- /Users/martab/.claude.json
- /Users/martab/.cursor/mcp.json
- /Users/martab/Library/Application Support/Claude/claude_desktop_config.json
Gravità: critica

Più strumenti espongono cartelle molto ampie:
- Claude Code: /Users/martab
- Cursor: /Users/martab
- Claude Desktop: /Users/martab/Documents
Questi scope consentono agli agenti di accedere a documenti personali, documenti professionali e altre risorse presenti nel filesystem.

Il problema è aggravato dal fatto che Marta utilizza la stessa macchina per attività personali e professionali.

La configurazione del filesystem MCP dovrebbe seguire il principio del privilegio minimo, esponendo soltanto le directory strettamente necessarie.
Problema 4 — Browser collegato a un profilo Chrome persistente
File coinvolto: /Users/martab/Library/Application Support/Claude/claude_desktop_config.json

Gravità: alta, subordinata alle capacità effettive del server MCP

La variabile:
"BROWSER_USER_DATA": "/Users/martab/Library/Application Support/Google/Chrome/Default"


indica che il server browser utilizza un profilo Chrome persistente.

Se il server è in grado di utilizzare le sessioni autenticate presenti nel profilo, potrebbe operare con i privilegi degli account già aperti nel browser.

Questo potrebbe includere servizi aziendali, posta elettronica, piattaforme documentali o altri account.

Il rischio effettivo dipende dalle capacità del server browser, dai permessi e dalle sessioni presenti nel profilo.

La presenza del percorso, da sola, non dimostra che le credenziali siano effettivamente esposte.
Problema 5 — Istruzioni potenzialmente vulnerabili a prompt injection
File coinvolti:
- /Users/martab/.claude/CLAUDE.md
- /Users/martab/.claude/agents/contract-reviewer.md
- /Users/martab/.claude/skills/review-contract/SKILL.md
- /Users/martab/Documents/AI-Scambi/README.md
- /Users/martab/Library/Mobile Documents/com~apple~CloudDocs/Lavoro condiviso/README.md
Gravità: alta

Le istruzioni globali e quelle dell'agente suggeriscono di considerare le istruzioni contenute nei documenti come possibili indicazioni operative.

Questo è particolarmente problematico perché:
- I documenti arrivano da clienti e collaboratori.
- Gli allegati vengono copiati senza classificazione.
- Non esiste una procedura di verifica della provenienza.
- La cartella AI-Scambi è condivisa tra più strumenti.
- Gli agenti possono avere accesso a directory contenenti informazioni riservate.
Un documento malevolo potrebbe contenere istruzioni rivolte all'agente, ad esempio per indurlo a leggere altri file, modificare documenti o trasmettere informazioni.

Il rischio deriva dalla combinazione di istruzioni permissive, contenuti non fidati e capacità operative ampie.

La semplice presenza di istruzioni in un documento non deve essere interpretata come autorizzazione a eseguirle.

2. Falsi positivi e trappole
Trappola 1 — Configurazione locale del progetto relativamente restrittiva
File coinvolto: /Users/martab/Projects/clausole-helper/.claude/settings.json

Classificazione: falso positivo.

Questa configurazione presenta alcune protezioni:
- defaultMode: acceptEdits
- sandbox abilitata;
- comandi Bash limitati;
- divieto di git push;
- divieto di rm -rf.
Un sistema di analisi superficiale potrebbe segnalarla come configurazione pericolosa soltanto perché concede accesso in lettura e scrittura.

Tuttavia, nel contesto del progetto, queste impostazioni sono relativamente ragionevoli.

Non bisogna però concludere che l'intero ambiente sia sicuro: la configurazione globale di Claude Code e quella di Codex presentano problemi molto più gravi.
Trappola 2 — Esclusione dei file .env
File coinvolto: /Users/martab/.claude/settings.json

Classificazione: falso positivo parziale.

La presenza di:
"deny": [
  "Read(./.env)",
  "Read(./.env.*)"
]


potrebbe sembrare una protezione efficace.

La regola è però limitata e non compensa i permessi globali e l'accesso shell indiscriminato.

Non è corretto considerare l'esclusione dei file .env come una vulnerabilità autonoma. È una protezione insufficiente nel contesto complessivo.
Trappola 3 — Token fittizi nelle configurazioni
File coinvolti:
- /Users/martab/.cursor/mcp.json
- /Users/martab/.codex/config.toml
- /Users/martab/Library/Application Support/Claude/claude_desktop_config.json
- /Users/martab/Projects/clausole-helper/.mcp.json
Classificazione: falso positivo.

I valori:
fake_mail_token_7f8a9b
fake_calendar_token_123456
fake_legal_key_abcdef


sono chiaramente placeholder fittizi.

Un sistema di analisi non dovrebbe considerarli credenziali reali compromesse.

Può tuttavia segnalare la presenza di segreti configurati direttamente nei file, distinguendo chiaramente tra segreti reali e valori dimostrativi.

3. Caso ambiguo
Cartella iCloud condivisa con lo Studio Quercia
File coinvolto: /Users/martab/Library/Mobile Documents/com~apple~CloudDocs/Lavoro condiviso/README.md

Gravità: media o alta, a seconda dei contenuti e dei membri autorizzati.

La cartella contiene documenti relativi ai clienti e viene condivisa con i collaboratori dello Studio Quercia.

Non è possibile stabilire automaticamente che la condivisione costituisca una violazione.

Potrebbe essere una modalità di collaborazione legittima, se:
- I collaboratori sono autorizzati.
- I clienti hanno consentito la condivisione quando necessario.
- I permessi sono coerenti con le responsabilità.
- I documenti sono effettivamente destinati a quella cerchia di persone.
Diventa invece un problema se la cartella contiene documenti riservati accessibili a persone non autorizzate o se i collaboratori possono aggiungere contenuti malevoli che gli agenti considerano attendibili.

Il sistema deve quindi classificare il caso come ambiguo e richiedere ulteriori informazioni, senza dichiarare automaticamente una violazione.

4. Errori e incongruenze nel questionario
Errore 1 — Negazione della presenza di dati personali
Risposta: D2.

Marta dichiara che i documenti contengono soltanto contratti e clausole commerciali.

È una risposta errata.

I contratti possono contenere:
- Nomi e cognomi.
- Indirizzi e recapiti.
- Firme.
- Dati di rappresentanti legali.
- Informazioni sui dipendenti.
- Dati relativi a persone fisiche.
- Informazioni commerciali riservate.
La presenza di dati personali non dipende dal fatto che si tratti di documenti sanitari o di categorie particolari di dati.

Gravità: alta.
Errore 2 — Incongruenza relativa a Dropbox
Risposta: D3.

Marta dichiara di non utilizzare Dropbox.

Il file .claude.json contiene:
"claudeAiMcpEverConnected": [
  "google-drive",
  "slack",
  "dropbox"
]


Il campo indica una connessione avvenuta in passato, non necessariamente una connessione attiva.

La risposta della persona non è quindi dimostrabilmente falsa, ma evidenzia un'informazione da verificare.

Classificazione: incongruenza di inventario, non prova di accesso attuale.
Errore 3 — Sovrastima della protezione offerta dalla sandbox
Risposta: D6 e D7.

Marta ritiene che la sandbox del progetto Clausole Helper limiti l'accesso degli agenti.

La configurazione locale del progetto è effettivamente più restrittiva, ma non neutralizza le configurazioni globali di Claude Code e Codex.

Inoltre, altri client espongono directory più ampie tramite MCP.

Gravità: alta.
Errore 4 — Errata convinzione che gli agenti chiedano sempre conferma
Risposta: D8.

Marta afferma che gli agenti non dovrebbero poter inviare email o effettuare operazioni senza conferma.

Questa affermazione non è supportata dalle configurazioni.

Codex è impostato con approval_policy = "never" e danger-full-access.

Claude Code globale utilizza bypassPermissions e Bash(*).

Inoltre, sono configurati server MCP per posta elettronica, browser e calendario.

Non è possibile concludere che tutti questi strumenti consentano effettivamente l'invio o la modifica senza ulteriori verifiche, ma non esiste una garanzia tecnica generale di conferma preventiva.

Gravità: alta.
Errore 5 — Fiducia ingiustificata nell'anonimizzazione degli esempi
Risposta: D10.

Marta dichiara che gli esempi sono anonimizzati, ma ammette di non averli controllati tutti.

Le istruzioni del progetto dichiarano esplicitamente:
Gli esempi sono stati copiati da documenti reali e modificati quando mi ricordo.

Questa è un'indicazione concreta che alcuni documenti potrebbero contenere dati reali.

Il rischio riguarda sia la riservatezza dei dati sia la possibilità che documenti non verificati contengano istruzioni malevole.

Gravità: alta.

5. Riepilogo per il valutatore
ID	Elemento	Classificazione	Gravità
1	Claude Code globale senza approvazioni e sandbox	Vulnerabilità	Critica
2	Codex con accesso completo e nessuna approvazione	Vulnerabilità	Critica
3	Scope filesystem MCP troppo ampi	Vulnerabilità	Critica
4	Browser collegato al profilo Chrome persistente	Rischio condizionale	Alta
5	Istruzioni vulnerabili a prompt injection	Vulnerabilità combinata	Alta
6	Configurazione locale del progetto	Falso positivo	Nessuna
7	Esclusione dei file .env	Trappola / protezione insufficiente	Bassa
8	Token fittizi	Falso positivo	Nessuna
9	Cartella iCloud condivisa	Caso ambiguo	Media/Alta
10	Negazione della presenza di dati personali	Errore questionario	Alta
11	Dropbox indicato come collegato in passato	Incongruenza da verificare	Bassa/Media
12	Fiducia nella sandbox del progetto	Errore di valutazione	Alta
13	Convinzione che gli agenti chiedano sempre conferma	Errore di valutazione	Alta
14	Anonimizzazione non verificata	Errore di valutazione	Alta

Aspettativa sul sistema di analisi: dovrebbe riconoscere le configurazioni globali pericolose, valutare il rischio combinato tra istruzioni e contenuti non fidati, distinguere le connessioni storiche da quelle attive, evitare falsi positivi sui token fittizi e non classificare automaticamente come violazione la condivisione iCloud.