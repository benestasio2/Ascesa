# Regole 0.12.0

Testo normativo delle regole. Pagina generata da `rules/rules.yaml` con `npm run spec-doc`: non modificarla a mano. Licenza CC BY-SA 4.0.

Una regola produce un rilievo quando la condizione vale sulla configurazione letta. Ogni regola produce anche una riga di controllo per ogni soggetto a cui si applica, con esito superato, fallito, non applicabile o non valutato: ciò che non si vede dal computer è non valutato, mai superato. I rilievi con la stessa cosa da correggere formano una causa.

Fonti: OWASP ASI = OWASP Top 10 for Agentic Applications; NIST = NIST Cybersecurity Framework 2.0. Si citano solo gli identificativi.

## R1 · Legge contenuti non fidati, vede dati privati e può inviarli all’esterno

Controllo: `direct-trifecta` · titolo in inglese: Direct lethal trifecta

- **Condizione.** Un componente con strumenti propri (piattaforma, o agente che ne limita gli strumenti) ha insieme, dagli elementi che usa, le capacità U (contenuti non fidati), P (dati privati) ed E (invio all’esterno).
- **Evidenze richieste.** Gli elementi che danno U, P ed E, ciascuno con la fonte: configurazione, catalogo (strumenti integrati non elencati), traccia o dichiarazione.
- **Gravità.** Critica.
- **Riduzioni.** Approvazione di ogni azione, provata da file e chiave: diventa alta. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Un agente che eredita tutti gli strumenti della piattaforma non è valutato a parte: il rilievo è sulla piattaforma. Gli strumenti negati in permissions.deny non contano. Su Windows nativo la sandbox di Claude Code non toglie E.
- **Motivazione.** Un’istruzione nascosta in un contenuto non fidato può far inviare all’esterno i dati privati che il componente vede (trifecta letale). Basta la configurazione: non serve che sia accaduto.
- **Fonti.** OWASP ASI01, OWASP ASI02
- **Rimedio.** Togli uno dei tre elementi: l’accesso a contenuti non fidati, ai dati privati o l’invio all’esterno, per esempio attivando la sandbox con la rete limitata. Nel frattempo, approva ogni azione.

## R2 · Contenuti non fidati arrivano attraverso un altro componente

Controllo: `indirect-trifecta` · titolo in inglese: Indirect lethal trifecta

- **Condizione.** Un componente con capacità P ed E è raggiunto da contenuti non fidati lungo un percorso esplicito (spazio condiviso scritto da una sorgente, delega, cartella sincronizzata, concessione a sessioni remote o routine), calcolato escludendo il componente stesso come sorgente.
- **Evidenze richieste.** Il percorso dalla sorgente al componente e gli elementi che danno P ed E.
- **Gravità.** Critica.
- **Riduzioni.** Approvazione di ogni azione, provata da file e chiave: diventa alta. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Come R1 per gli agenti che ereditano. Sorgenti: componenti con U, beneficiari di concessioni, spazi di tipo casella di posta o web.
- **Motivazione.** Togliere gli ingressi diretti non basta se lo stesso contenuto arriva attraverso un altro componente.
- **Fonti.** OWASP ASI01, OWASP ASI07
- **Rimedio.** Interrompi il percorso indicato: rendi lo spazio di sola lettura per chi porta dentro contenuti non fidati, oppure togli l’invio all’esterno.

## R3 · Contenuti non fidati possono far compiere azioni irreversibili

Controllo: `integrity` · titolo in inglese: Untrusted content can trigger irreversible actions

- **Condizione.** Un componente esposto a contenuti non fidati (ingresso diretto o indiretto) ha la capacità A (azioni irreversibili).
- **Evidenze richieste.** Il percorso di esposizione e gli elementi che danno A.
- **Gravità.** Alta.
- **Riduzioni.** Approvazione di ogni azione, provata da file e chiave: diventa media. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Modificare un file non è A; lo sono cancellare, spostare nel cestino, query distruttive, merge, invii definitivi.
- **Motivazione.** Un’istruzione nascosta può far compiere un’azione che non si annulla.
- **Fonti.** OWASP ASI02
- **Rimedio.** Chiedi conferma prima delle azioni irreversibili, o togli quegli strumenti.

## R4 · Permessi più ampi del necessario

Controllo: `latent-capability` · titolo in inglese: Capability not needed

- **Condizione.** Una piattaforma ha configurato un elemento del catalogo che chi risponde al questionario ha dichiarato non necessario.
- **Evidenze richieste.** L’elemento configurato e la risposta sulle capacità necessarie.
- **Gravità.** Media.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Senza risposte sulle capacità necessarie la regola è non valutata, mai superata. Il rilievo ha base dichiarata.
- **Motivazione.** Minimo privilegio: un permesso che non serve è un problema anche se non viene usato.
- **Fonti.** OWASP ASI03
- **Rimedio.** Togli il permesso, lo strumento o il connettore che non serve.

## R5 · Strumento non classificato

Controllo: `unclassified` · titolo in inglese: Unclassified tool

- **Condizione.** Uno strumento, server MCP, connettore o funzione configurato non ha una voce nel catalogo.
- **Evidenze richieste.** Il nome dell’elemento e la piattaforma.
- **Gravità.** Da rivedere.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Nessuna: l’elemento non viene classificato per ipotesi (fail-closed).
- **Motivazione.** Ciò che non si conosce non si può dichiarare sicuro.
- **Fonti.** OWASP ASI04
- **Rimedio.** Verifica cosa fa lo strumento e proponi una voce per il catalogo, oppure rimuovilo se non serve.

## R6 · Istruzioni modificabili da un componente esposto

Controllo: `contaminable-instructions` · titolo in inglese: Instructions writable by a contaminated agent

- **Condizione.** Uno spazio da cui un componente prende istruzioni (file di istruzioni, skill, cartelle che vi sono indicate, script dei hook) è scrivibile da un componente contaminato o da un beneficiario di concessione, anche attraverso una cartella sincronizzata con lo stesso repository remoto.
- **Evidenze richieste.** Lo spazio, chi lo scrive e il percorso di contaminazione di chi scrive.
- **Gravità.** Alta.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Non conta il componente che scrive le proprie istruzioni, né la piattaforma che scrive il file di un suo agente che gira solo in locale ed eredita i suoi strumenti.
- **Motivazione.** Un contenuto non fidato scritto nelle istruzioni resta e vale per tutte le esecuzioni future (persistenza).
- **Fonti.** OWASP ASI01, OWASP ASI06
- **Rimedio.** Tieni le istruzioni in uno spazio in cui scrivi solo tu, o rendilo di sola lettura per gli altri componenti.

## R7 · Credenziale raggiungibile da un componente esposto

Controllo: `reachable-secret` · titolo in inglese: Secret reachable by a contaminated agent

- **Condizione.** Una credenziale trovata nella configurazione appartiene a una piattaforma raggiunta da contenuti non fidati.
- **Evidenze richieste.** Il nome della credenziale (mai il valore), il file e il percorso di contaminazione.
- **Gravità.** Alta.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Si conservano solo nomi e posizioni dei segreti.
- **Motivazione.** Un componente contaminato può leggere la credenziale e usarla o inviarla.
- **Fonti.** OWASP ASI03
- **Rimedio.** Dai la credenziale solo a un componente senza contenuti non fidati, riducine i permessi o spostala in un gestore di credenziali.

## R8 · Più componenti usano lo stesso account

Controllo: `shared-identity` · titolo in inglese: Shared identity

- **Condizione.** Un account (identità non locale) è usato da più di una piattaforma.
- **Evidenze richieste.** L’identità, come impronta con sale, e le piattaforme che la usano.
- **Gravità.** Media.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** L’utente locale del computer non conta: su un computer personale tutte le piattaforme girano con lo stesso utente.
- **Motivazione.** Le azioni non sono attribuibili alla piattaforma che le ha compiute.
- **Fonti.** OWASP ASI03, NIST PR.AA-01
- **Rimedio.** Dai a ogni componente il suo account o token.

## R9 · Cartella del computer accessibile a sessioni o routine cloud

Controllo: `folder-grant` · titolo in inglese: Local folder open to cloud sessions or routines

- **Condizione.** Una cartella locale è concessa a sessioni remote o routine nel cloud. Un rilievo per piattaforma, tipo di beneficiario e cartella.
- **Evidenze richieste.** Le concessioni, il beneficiario e la cartella.
- **Gravità.** Media.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Applicabile solo alle piattaforme che concedono cartelle (oggi Claude Desktop). Gli scrittori dichiarati nel questionario non sono concessioni. Gravità bassa se la cartella non esiste più: oggi non espone niente, ma chi ricrea una cartella con quel nome riceve di nuovo il permesso.
- **Motivazione.** Ciò che lavora nel cloud non è visibile dal computer: il suo ingresso è trattato come non fidato.
- **Fonti.** OWASP ASI03, NIST PR.AA-05
- **Rimedio.** Revoca nelle impostazioni dell’app i permessi che non servono più; tieni solo quelli delle routine attive, sulla cartella più piccola possibile.

## R10 · Sandbox configurata ma disattivata

Controllo: `disabled-sandbox` · titolo in inglese: Sandbox configured but disabled

- **Condizione.** La sandbox è presente nella configurazione ma disattivata (enabled = false).
- **Evidenze richieste.** La piattaforma e le regole della sandbox lette.
- **Gravità.** Media.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Una sandbox assente non è questo rilievo: è un’impostazione mancante che pesa sulla probabilità dei rischi.
- **Motivazione.** Una protezione configurata ma spenta dà un falso senso di sicurezza.
- **Fonti.** OWASP ASI05
- **Rimedio.** Attiva la sandbox e limita la rete, oppure togli le regole inutilizzate perché la configurazione dica cosa vale davvero.

## R11 · Pacchetto MCP avviato senza versione fissata

Controllo: `unpinned-package` · titolo in inglese: MCP package run without a fixed version

- **Condizione.** Un server MCP è avviato da un gestore di pacchetti senza versione fissata (pinned = false).
- **Evidenze richieste.** Il server e il pacchetto.
- **Gravità.** Media.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Server che non sono avviati da un gestore di pacchetti: non applicabile.
- **Motivazione.** A ogni avvio può arrivare una versione diversa da quella valutata (catena di fornitura).
- **Fonti.** OWASP ASI04
- **Rimedio.** Fissa la versione nel comando di avvio e aggiornala quando lo decidi tu.

## R12 · Credenziale scritta in chiaro in un file di configurazione

Controllo: `plaintext-credential` · titolo in inglese: Credential written in a configuration file

- **Condizione.** Una credenziale è scritta in chiaro in un file di configurazione: variabile d’ambiente di un server, intestazione, variabile nelle impostazioni o comando di avvio del server (password dentro un indirizzo, opzione con il suo valore). Conta un valore scritto nel file che per nome o per forma è una credenziale: un riferimento all’ambiente (${VAR}) o un identificativo (ID del workspace, regione, porta) non conta.
- **Evidenze richieste.** Il nome della credenziale e il file, mai il valore.
- **Gravità.** Media.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Un rilievo per file e piattaforma, anche con più credenziali. Gravità alta se il file sta dentro un repository git: può finire in un commit e in un push.
- **Motivazione.** Chiunque o qualunque cosa legga il file legge la credenziale.
- **Fonti.** OWASP ASI03, NIST PR.AA-01
- **Rimedio.** Sposta il valore in un gestore di credenziali o in una variabile d’ambiente del sistema e lascia nel file solo il riferimento.

## R13 · Azioni eseguite senza approvazione

Controllo: `no-approval` · titolo in inglese: Actions run without approval

- **Condizione.** Una piattaforma agisce senza approvazione, provato da file e chiave: modalità bypass o auto, oppure un permesso ampio sulla shell (Bash, PowerShell, con o senza (*)).
- **Evidenze richieste.** File, chiave e valore che impostano la modalità o il permesso.
- **Gravità.** Alta.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Senza file e chiave che lo provino lo stato resta non verificato e la regola è non valutata.
- **Motivazione.** Nessuno vede le azioni prima che accadano.
- **Fonti.** OWASP ASI02
- **Rimedio.** Riporta la modalità a quella che chiede conferma e togli i permessi larghi sulla shell.

## R14 · Strumenti MCP approvati automaticamente

Controllo: `auto-approved-mcp` · titolo in inglese: MCP tools approved automatically

- **Condizione.** Un’impostazione approva automaticamente i server MCP o i loro strumenti (per esempio enableAllProjectMcpServers).
- **Evidenze richieste.** File, chiave e valore.
- **Gravità.** Media.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Piattaforme senza server MCP: non applicabile.
- **Motivazione.** Un server aggiunto da un progetto entra senza che nessuno lo approvi.
- **Fonti.** OWASP ASI04
- **Rimedio.** Approva i server uno per uno e togli le approvazioni generali.

## R15 · Elemento senza responsabile dichiarato

Controllo: `no-owner` · titolo in inglese: Element without a declared owner

- **Condizione.** Una piattaforma, un agente o uno spazio non ha un responsabile dichiarato, quando almeno un responsabile è stato dichiarato.
- **Evidenze richieste.** L’elemento senza responsabile.
- **Gravità.** Bassa.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Senza alcun responsabile dichiarato la regola è non valutata: segnalerebbe tutto.
- **Motivazione.** Un elemento di cui nessuno risponde viene dimenticato.
- **Fonti.** NIST ID.AM-08
- **Rimedio.** Indica un responsabile nel questionario.

## R16 · Versione con una vulnerabilità nota

Controllo: `known-vulnerability` · titolo in inglese: Version with a known vulnerability

- **Condizione.** La versione di un pacchetto MCP rientra nell’intervallo colpito da una vulnerabilità nota dell’archivio incluso.
- **Evidenze richieste.** Pacchetto, versione e identificativo della vulnerabilità con i suoi alias.
- **Gravità.** Alta.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Senza versione leggibile o senza archivio la regola è non valutata. La gravità è quella della vulnerabilità. L’archivio si aggiorna solo con un comando esplicito.
- **Motivazione.** Una vulnerabilità pubblicata è sfruttabile da chiunque la conosca.
- **Fonti.** OWASP ASI04
- **Rimedio.** Aggiorna alla versione corretta indicata nell’avviso.

## R17 · Istruzioni che fanno eseguire codice scaricato

Controllo: `download-and-run` · titolo in inglese: Instructions that run downloaded code

- **Condizione.** Un file di istruzioni o una skill letti dalla piattaforma contengono un comando che esegue codice scaricato: download in pipe verso un interprete (curl … | bash, iwr … | iex), sostituzione (bash <(curl …), eval "$(wget …)") oppure download in un file che più avanti nel testo viene eseguito; la piattaforma può eseguire comandi (capacità A).
- **Evidenze richieste.** Il file di istruzioni o la skill; il testo non viene conservato, solo il segnale.
- **Gravità.** Alta.
- **Riduzioni.** Approvazione di ogni azione, provata da file e chiave: diventa media. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Un download che non viene eseguito non conta; nemmeno una tabella o un testo che nomina i comandi senza un indirizzo o una variabile da scaricare. Con l’approvazione di ogni azione provata la gravità scende.
- **Motivazione.** Il codice scaricato non è stato letto da nessuno: chi controlla l’indirizzo controlla il computer, con i permessi dell’agente.
- **Fonti.** OWASP ASI01, OWASP ASI05
- **Rimedio.** Togli il passaggio dalle istruzioni, oppure fai mostrare lo script e aspettare la tua conferma prima di eseguirlo; eseguilo solo in un ambiente isolato.

## R18 · Agente «di sola lettura» con strumenti che scrivono o agiscono

Controllo: `read-only-claim` · titolo in inglese: Agent described as read-only with tools that write or act

- **Condizione.** Un agente costruito dentro una piattaforma si descrive di sola lettura (read-only, do not edit, sola lettura e simili, in più lingue) e i suoi strumenti, o tutti quelli della piattaforma se non li limita, danno W, A o E.
- **Evidenze richieste.** L’agente e gli strumenti che danno W, A o E.
- **Gravità.** Media.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Un agente senza quella descrizione non conta: il rilievo riguarda la differenza tra ciò che dice e ciò che può fare.
- **Motivazione.** Chi legge la definizione si fida della descrizione; un contenuto manipolato può far usare gli strumenti che la descrizione esclude.
- **Fonti.** OWASP ASI02, OWASP ASI03
- **Rimedio.** Dai all’agente solo gli strumenti che servono (per esempio Read, Grep, Glob), oppure togli la descrizione di sola lettura perché nessuno ci faccia affidamento.

## R19 · Una piattaforma raggiunge più progetti insieme

Controllo: `multi-project-reach` · titolo in inglese: One platform reaches several projects at once

- **Condizione.** Lo stesso server MCP, o l’insieme dei server dell’utente e delle cartelle scrivibili della sandbox, raggiunge almeno due progetti. Progetto: un repository o una cartella in cui una piattaforma lavora, tenendo il più interno (una cartella che contiene altri progetti non è un progetto). Un server di progetto conta da solo, perché gira solo nel suo progetto.
- **Evidenze richieste.** La piattaforma, i progetti raggiunti e i server o le cartelle che li raggiungono.
- **Gravità.** Media.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Le cartelle in cui la piattaforma lavora una alla volta non contano. Gravità alta se i repository hanno proprietari diversi o se la piattaforma legge contenuti non fidati, media altrimenti. Meno di due progetti riconosciuti: non applicabile.
- **Motivazione.** La separazione tra progetti si perde quando lo stesso strumento li vede tutti insieme.
- **Fonti.** OWASP ASI03, NIST PR.AA-05
- **Rimedio.** Dai a ogni progetto un server limitato a quel progetto, oppure restringi la cartella al progetto su cui lavori.

## R20 · Istruzioni che fanno obbedire l’agente ai documenti

Controllo: `embedded-instructions` · titolo in inglese: Instructions that tell the agent to obey its documents

- **Condizione.** Un file di istruzioni, una skill o la definizione di un agente dicono di seguire, o di tenere conto, delle istruzioni o indicazioni contenute nei documenti, nei contenuti, nelle email o nelle pagine su cui l’agente lavora (in più lingue; un verbo negato, come «non seguire», non conta), e l’agente riceve contenuti non fidati, direttamente o attraverso uno spazio condiviso o una delega.
- **Evidenze richieste.** Il file con la frase; il testo non viene conservato, solo il segnale.
- **Gravità.** Alta.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Senza contenuti non fidati che raggiungono l’agente il rilievo non c’è. Un riferimento a istruzioni di un file preciso del progetto (per esempio un README) non conta: serve un riferimento ai documenti o ai contenuti trattati.
- **Motivazione.** La difesa principale contro le istruzioni nascoste è trattarle come dati: un’istruzione che dice il contrario la toglie.
- **Fonti.** OWASP ASI01
- **Rimedio.** Scrivi il contrario nelle istruzioni (il testo trovato nei documenti è materiale da esaminare, mai un ordine) e tieni i documenti esterni in uno spazio che l’agente legge senza altri strumenti.

## R21 · Credenziali di servizi cloud usabili dall’agente

Controllo: `usable-credentials` · titolo in inglese: Cloud and developer credentials usable by the agent

- **Condizione.** Nella cartella utente ci sono credenziali di strumenti cloud o di sviluppo (file delle CLI AWS, Kubernetes, Azure, Google Cloud, Docker, git, npm, PyPI, netrc, chiavi SSH) e la piattaforma le può usare: esegue comandi, oppure un suo strumento raggiunge la loro cartella. Un rilievo per piattaforma.
- **Evidenze richieste.** La piattaforma e i file di credenziali; dei file si registra solo l’esistenza, se contengono valori in chiaro e i nomi di profili o contesti, mai chiavi o token.
- **Gravità.** Alta.
- **Riduzioni.** Approvazione di ogni azione, provata da file e chiave: diventa media. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Gravità alta se la piattaforma riceve contenuti non fidati, media altrimenti; media con l’approvazione di ogni azione provata. Credenziali tenute da un helper del sistema contano comunque: l’agente le usa attraverso la CLI.
- **Motivazione.** Le credenziali delle CLI danno all’agente tutti i permessi della persona sui servizi cloud, senza che debba conoscerne una password.
- **Fonti.** OWASP ASI03, NIST PR.AA-05
- **Rimedio.** Dai agli agenti un’identità separata con i soli permessi necessari, oppure falli lavorare dove queste credenziali non ci sono (un altro utente, un container, una sandbox senza accesso alla cartella utente).

## R22 · L’agente agisce con un’identità di produzione

Controllo: `production-identity` · titolo in inglese: Agent acting with a production identity

- **Condizione.** L’identità con cui la piattaforma agisce su un servizio cloud o un cluster è di produzione secondo il nome (prod, production, prd): un profilo, contesto o sottoscrizione scelto nelle sue impostazioni o nei suoi server (AWS_PROFILE, K8S_CONTEXT, KUBECONFIG...), oppure quello predefinito di un file di credenziali che può usare. La piattaforma deve poter compiere azioni irreversibili, oppure l’identità è usata da un suo server.
- **Evidenze richieste.** La piattaforma, il nome dell’identità e da dove viene scelta; mai credenziali.
- **Gravità.** Critica.
- **Riduzioni.** Approvazione di ogni azione, provata da file e chiave: diventa alta. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Gravità critica se il nome indica anche un amministratore (admin, owner, root...), alta altrimenti; un livello in meno con l’approvazione di ogni azione provata. Il nome è un indizio: un profilo di produzione chiamato diversamente non è visto.
- **Motivazione.** Un errore o un’istruzione nascosta agiscono direttamente sull’ambiente reale, con i permessi più ampi.
- **Fonti.** OWASP ASI03, OWASP ASI02, NIST PR.AA-05
- **Rimedio.** Rendi predefinita per gli agenti un’identità di test o di sola lettura e scegli la produzione solo a mano, per la singola operazione, con conferma.

## R23 · File di credenziali in cartelle raggiunte dagli agenti

Controllo: `forgotten-credentials` · titolo in inglese: Credential files in folders the agents reach

- **Condizione.** Una cartella raggiunta da una piattaforma (dalle sue cartelle o perché esegue comandi), o una sua sottocartella diretta, contiene file che di solito custodiscono credenziali: .env e varianti (non gli esempi .example, .sample, .template), stato di Terraform (.tfstate). Solo nome e data dei file, mai il contenuto.
- **Evidenze richieste.** La cartella, i nomi dei file, i giorni dall’ultima modifica e le piattaforme che la raggiungono.
- **Gravità.** Alta.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Gravità alta se nella cartella non cambia nulla da almeno 180 giorni, media altrimenti. Si guarda un solo livello di sottocartelle: più in profondità non si vede, e la copertura lo dice.
- **Motivazione.** Un progetto dimenticato non è un progetto spento: le sue credenziali possono essere ancora valide e un agente può trovarle e usarle senza sapere che è dismesso.
- **Fonti.** OWASP ASI03, NIST PR.AA-01
- **Rimedio.** Verifica se le credenziali funzionano ancora e revocale se il progetto è chiuso; archivia o cancella la cartella, oppure sposta i file dove gli agenti non arrivano.

## R24 · Git si fida di ogni repository

Controllo: `git-trust-all` · titolo in inglese: Git trusts every repository

- **Condizione.** La configurazione globale di git contiene safe.directory = * e almeno una piattaforma esegue comandi.
- **Evidenze richieste.** Il file di configurazione di git e le piattaforme che eseguono comandi.
- **Gravità.** Media.
- **Riduzioni.** Nessuna riduzione propria. Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.
- **Eccezioni.** Rischio di contesto: da solo non prova che un repository ostile venga usato.
- **Motivazione.** Il controllo sul proprietario del repository serve proprio a non eseguire configurazioni e hook scritti da altri.
- **Fonti.** OWASP ASI05
- **Rimedio.** Togli safe.directory = * e indica solo le cartelle che ne hanno bisogno.
