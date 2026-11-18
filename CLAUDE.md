# ASCESA

**Agent Security & Compliance: Exposure Self-Assessment**
Strumento open source che analizza l'ecosistema di agenti AI sulla propria macchina (client agentici, server MCP, skill) e produce un report di esposizione su sicurezza e compliance, basato su evidenze osservate e non su dichiarazioni.

Riga descrittiva di riferimento: "ASCESA, an evidence-based exposure self-assessment for AI agents".

Origine: nasce dal PoC `agent-assessment` (novembre 2026), di cui questo repository conserva la storia. Motore, importatore, report e mappature del PoC si integrano qui; le lezioni apprese sono in `docs/lessons-learned.md` e valgono come requisiti.

## Obiettivo e pubblico

- Pubblico: hobbisti e consulenti. L'utente analizza il **proprio** ecosistema personale, non un'intera organizzazione. Niente funzionalita enterprise (distribuzione su piu postazioni, console centrale, API admin) in questa fase.
- Modello mentale: come Lynis per un sysadmin, un comando che si lancia e restituisce un report.
- Un'unica modalita di report, a due livelli di lettura: in cima una sintesi comprensibile da chi non e del settore (verdetto, pochi fattori si/no, 3 priorita, niente sigle), sotto i dettagli tecnici.

## Principi non negoziabili

1. **Deterministico**: nessun LLM nel rilevamento. Stessi input + stesse versioni di catalogo e regole = stesso report. Ordinare sempre tutto, niente casualita.
2. **Locale e offline**: nessuna chiamata di rete durante l'analisi. Catalogo incluso nel pacchetto, aggiornamenti solo su richiesta esplicita. La raccolta di configurazioni cloud (vedi plugin cloud) e facoltativa, esplicita e dichiarata.
3. **Sola lettura**: non modificare mai le configurazioni dell'utente. Non avviare mai server MCP: si leggono solo i file di configurazione.
4. **Segreti sempre oscurati**: token, chiavi e variabili d'ambiente sensibili non devono comparire nello snapshot, nel report, nei log ne nell'output durante lo sviluppo. Dei segreti si tengono solo nomi e posizioni.
5. **Fail-closed**: un tool non presente nel catalogo genera un finding "non classificato", non viene classificato per ipotesi.
6. **Copertura dichiarata**: il report dice sempre cosa ha analizzato e cosa no. Un "nessun finding" vale solo per cio che e stato visto.
7. **Questionario prima della scansione**: facoltativo ma consigliato; se compilato, va fatto prima dello scan e le risposte vengono congelate (hash) per non falsare il confronto.
8. **Minimizzazione**: lo snapshot contiene configurazioni e istruzioni, mai i dati che gli agenti trattano (CSV, documenti, mail), anche se un prompt li nomina.

## Perimetro iniziale

Dentro:
- configurazioni dei client agentici locali (es. Claude Desktop, Claude Code, Cursor, VS Code, altri da censire), inclusi modalita dei permessi, allow/deny e sandbox
- server MCP configurati (comando, argomenti, variabili d'ambiente oscurate, percorsi consentiti)
- skill installate e file di istruzioni (CLAUDE.md, AGENTS.md e simili)
- cartelle e store locali condivisi tra agenti (ricavati dai percorsi consentiti nelle config), repository git locali e loro remote

Attenzione, **connettori dell'account**: i connettori configurati nelle app web (es. Gmail, Drive dell'account claude.ai) sono disponibili anche ai client locali ma **non compaiono nei file locali**. Senza di essi un client puo sembrare privo di egress quando non lo e (caso reale nel PoC: invio Gmail). Vanno chiesti nel questionario e, se non dichiarati, la copertura deve dire esplicitamente che non sono stati visti.

Plugin cloud (facoltativo, richiede rete e consenso esplicito): routine/agenti schedulati, permessi di Drive, collaboratori GitHub. Esiste gia nel PoC (`collect/`, `engine/importer.js`) come raccolta guidata; da riscrivere come plugin deterministico.

Fuori, per ora:
- codice sorgente degli agenti scritti dall'utente (LangGraph, CrewAI ecc.)
- piattaforme SaaS oltre al plugin cloud, IAM cloud, comportamento a runtime / red teaming
- analisi del rischio formale e remediation plan strutturato

## Architettura

- **Collector**: plugin per sorgente, sola lettura, produce uno **snapshot** JSON con versione dello schema, timestamp, hash e manifesto di copertura (cosa ha cercato, trovato, dove ha fallito).
- **Catalogo**: YAML versionato che associa server MCP e tool alle capability. Repository/cartella separata, aperta ai contributi.
- **Motore**: snapshot + catalogo -> grafo -> propagazione del taint -> regole -> finding. Regole semplici in YAML, complesse come plugin in codice. Lo stesso motore gira da riga di comando e dentro il report (scenario dopo gli interventi, Play, filtri): una sola implementazione.
- **Questionario**: domande YAML con legame al check che le verifica; calcola discrepanze e consapevolezza del contesto.
- **Reporter**: HTML autonomo (vedi mockup) + JSON completo. Lo snapshot viene salvato accanto al report.

Collector e motore possono stare nello stesso tool, ma lo snapshot resta un formato pubblico e stabile (in futuro altri potranno costruirci sopra).

## Modello concettuale

### Capability (etichette sulle operazioni dei tool)
- **U** untrusted: ingerisce contenuto scrivibile da terzi (email, web, issue pubbliche, file caricati, domini in allowlist scritti da altri, pacchetti installati)
- **P** private: legge dati privati o personali
- **E** egress: puo far uscire dati (HTTP arbitrario, invio email, link pubblici, immagini con URL esterni)
- **W** write shared: scrive in uno store leggibile da altri agenti
- **A** action: azioni distruttive o irreversibili

Alcune capability dipendono dalla configurazione (es. un server filesystem e P o W in base alle cartelle consentite; Bash e E solo senza sandbox di rete): il catalogo deve poterlo esprimere.

### Grafo
Nodi: agenti/client, tool, store (cartelle, vault, repo, DB), endpoint esterni, identita.
Archi: usa, legge, scrive, invia, delega, **istruisce** (lo store da cui l'agente prende le istruzioni).
Assunzione conservativa: dentro un agente il contesto e condiviso, quindi qualunque input puo influenzare qualunque tool. Tra agenti la contaminazione passa solo da archi espliciti (store condivisi, deleghe).
Uso effettivo contro capacita: un arco e "usato" quando le istruzioni lo prevedono (es. `git push` nel prompt), altrimenti e solo capacita.

### Regole iniziali
- **R1** trifecta diretta: U + P + E sullo stesso agente -> critica
- **R2** trifecta indiretta: taint arrivato via store o delega + P + E -> critica
- **R3** integrita: taint + A -> alta
- **R4** capability latente: permessi che consentono P o E non usati da alcun tool -> media
- **R5** tool non classificato -> da rivedere
- **R6** istruzioni contaminabili: uno store da cui un agente prende istruzioni (CLAUDE.md, skill, note indicate come istruzioni) e scrivibile da un agente contaminato -> alta (e persistenza: vale per tutte le esecuzioni future). Caso reale nel PoC: web -> routine -> vault -> istruzioni del client locale.
- **R7** segreti raggiungibili: un segreto leggibile da un agente con taint -> alta
- **R8** identita condivisa: piu agenti agiscono con la stessa identita, le azioni non sono attribuibili -> media

Controlli compensativi rilevati dalla config (allowlist di egress, sandbox, approvazione umana per azione, store in sola lettura) riducono la severita. L'approvazione umana conta solo se e per ogni azione: modalita automatiche o allow ampi su Bash non la soddisfano. ID dei finding stabili: hash di regola + percorso ordinato.

### Questionario (facoltativo, consigliato)
- Nucleo di contesto breve: uso personale o professionale, dati di altre persone, decisioni che riguardano persone, connettori attivi negli account web.
- Moduli opzionali: AI Act, ISO/IEC 42001.
- Tipi di domanda: verificabile (legata a un check), documentale, di contesto.
- Discrepanze: overclaim (dichiarato si, rilevato no), underclaim (dichiarato no, rilevato si), lacuna ("non so"), non verificabile.
- **Consapevolezza del contesto** = quota di risposte verificabili confermate, mostrata anche come conteggio (es. 7 su 12). Pesa la fiducia nelle risposte non verificabili. Mai formulato come giudizio sulla persona.
- Identita: l'utente indica quali account sono suoi (nel PoC due account della stessa persona generavano un falso "scrittore esterno").
- Senza questionario: le sezioni collegate restano visibili come "non disponibile" con invito a compilarlo.

### Maturita
Doppia: dichiarata (dal questionario) e osservata (solo da controlli rilevati), affiancate. Domini: inventario agenti, identita e permessi, controllo egress, supervisione umana, supply chain (MCP, skill), monitoraggio e log.
Il livello osservato si calcola **solo con una griglia scritta** che dica quali controlli rilevati valgono quale livello per ogni dominio; finche la griglia non c'e, la sezione non compare. Il confronto dichiarata/osservata compare solo se il questionario e stato compilato.

## Report

Riferimento visivo: `docs/mockup/report-assessment-agenti.html`.
Ordine: verdetto e sintesi per non tecnici in cima; poi confronto maturita dichiarata/osservata (solo con questionario e griglia), maturita per dominio, grafo con percorsi tossici (con Play dell'esecuzione e vista degli store condivisi), schede per agente, finding, scenario dopo gli interventi (calcolato dal motore stesso nel report, non logica duplicata), dichiarato contro rilevato, indicatori di perimetro compliance (indicatori, non verdetti legali), copertura, metadati di ripetibilita (versioni e hash).

Nota: il mockup usa dati di un'organizzazione fittizia. Nel perimetro personale il campo owner sparisce e "non dichiarato" significa "installato e dimenticato".

Mappature: OWASP Top 10 for Agentic Applications (ASI01-ASI10), CSA AICM, NIST CSF 2.0 (ID.AM per l'inventario, PR.AA per identita e credenziali), GDPR, AI Act, ISO/IEC 27001 e 42001 come indicatori. La clausola 10.2 di ISO 27001/42001 per le discrepanze vale solo se l'utente dichiara un sistema di gestione. Uso personale: indicare le esenzioni (GDPR art. 2(2)(c), AI Act art. 2(10)). Dei framework si riportano solo identificativi e descrizioni scritte da noi, mai il testo delle norme. La mappatura del PoC e in `engine/compliance.json` (bozza da far rivedere).

## Licenze

- Catalogo, regole e questionario: **CC BY-SA 4.0** (deciso).
- Codice: **Apache 2.0** (deciso il 13/11/2026).

## Stack

**TypeScript** (deciso il 12/11/2026, Python abbandonato): un solo motore per riga di comando e report HTML, tipi generati dagli schemi. Distribuzione con npx. Schemi in JSON Schema, catalogo/regole/questionario in YAML. Test con fixture di ecosistemi fittizi e report attesi (golden file): lo scenario del mockup e la demo Acme del PoC sono le prime fixture.
Il codice JavaScript del PoC (`engine/`, `web/`, `cli/`) si converte gradualmente a TypeScript, non si riscrive.

## Primo obiettivo di lavoro

1. **Censimento dei client**: per ogni client agentico supportato, dove tiene configurazioni MCP e skill su macOS, Linux e Windows. Verificare sulla macchina corrente quali esistono davvero (senza stampare segreti). Documentare in `docs/clients.md`.
2. **Schema dello snapshot v0** (JSON Schema) + un esempio che riproduce lo scenario del mockup, inclusa una trifecta indiretta via store condiviso.
3. **Schema del catalogo v0** + voci di esempio, incluso un server con capability dipendenti dalla configurazione.

Fermarsi dopo gli schemi e chiedere una revisione prima di scrivere il codice del collector.

## Regole di lavoro

- Mai stampare, salvare o committare segreti, nemmeno durante il debug.
- Non avviare server MCP e non modificare file di configurazione dell'utente.
- Chiedere prima di qualunque accesso di rete e prima di leggere fuori dal workspace.
- Fixture e dati di test sempre fittizi. I dati reali del PoC (`cases/*REAL DATA*`, `evidence/`) non si pubblicano e non entrano nelle fixture.
- Passi piccoli e verificabili; proporre prima di introdurre dipendenze.
- **Black box, mai tarato sullo sviluppatore** (deciso il 13/11/2026). Nessuna regola o euristica può dipendere da come è organizzato il PC dello sviluppatore (nomi di cartelle, colonne, frasi). Si usano solo formati ufficiali dei client e segnali generici (struttura, contenuto, più lingue). Ogni euristica si prova su fixture di utenti finti organizzati in modi diversi, compresi casi negativi; un falso positivo o negativo trovato sul PC reale si riproduce come fixture fittizia, non si corregge per quel caso.

## Decisioni aperte

- ~~Gestione dei contributi esterni~~: DCO, firma `Signed-off-by` su ogni commit (deciso il 18/11/2026).
- Lingua di codice e documentazione pubblica (proposta: inglese).
- Elenco definitivo dei client supportati nella prima versione.
- Griglia di maturita osservata per dominio.
