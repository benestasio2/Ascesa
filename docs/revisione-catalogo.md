# Revisione del catalogo: fonti (11/12/2026)

Prima passata sulle fonti delle 61 voci, preparata con l'aiuto di un modello linguistico (fase A di `ROADMAP.md`).
**Tutte le voci restano `status: draft`**: passano a `reviewed` solo dopo il controllo di una persona, che aggiunge
`reviewer` e conferma la data in `reviewed`.

Fonti lette: README dei pacchetti sui registri npm e PyPI (ultima versione alla data), README dei repository GitHub
quando il pacchetto non elenca i tool, il riferimento degli strumenti di Claude Code. Le capacità si confrontano con i
tool documentati; dove la fonte non li elenca, la voce resta senza `source`.

## Esito

| Esito | Voci |
|---|---|
| Confermate sulla fonte (fonte aggiunta) | 27 |
| Corrette sulla fonte (fonte aggiunta) | 9 |
| Senza fonte utilizzabile (nessuna fonte aggiunta) | 25 |

### Corrette

| Voce | Cosa è cambiato | Perché |
|---|---|---|
| mcp-filesystem | `append_file` e `copy_file` tra i tool che scrivono (W se lo spazio è condiviso) | nuovi tool nella 2.4.3 |
| mcp-git | `git_merge` tra i tool che scrivono, `git_remote` tra quelli che leggono | nuovi tool |
| mcp-github | 24 tool di scrittura (E, W) e 6 irreversibili (A, W) in più: rami, repository, gist, revisioni, Copilot, cancellazione di repository, chiusura degli avvisi di sicurezza | server ufficiale v2.3.0 |
| mcp-sqlite | `describe-table` (il nome reale ha il trattino), `append_insight` | nomi della documentazione |
| mcp-obsidian | `delete_file` è irreversibile (A); W solo sui tool che scrivono | tool documentati |
| mcp-everything | `gzip-file-as-resource` legge qualunque URL pubblico: U ed E | prima era senza capacità |
| mcp-exa | `web_fetch_exa` legge qualunque URL: E | prima solo U |
| mcp-tavily | `tavily-extract` e `tavily-crawl` leggono gli URL dati: E | prima solo U |
| claude-code-shell | `Monitor` esegue comandi come la shell | nuovo strumento di Claude Code |

Effetto sui risultati: nessun caso di conformità cambia, salvo il nome della voce della shell nei dettagli.

### Confermate

mcp-aws-kb, mcp-azure, mcp-brave-search, mcp-browsermcp, mcp-cloudflare, mcp-context7, mcp-desktop-commander, mcp-fetch,
mcp-firecrawl, mcp-gdrive, mcp-gitlab, mcp-hubspot, mcp-memory, mcp-netlify, mcp-playwright, mcp-postgres,
mcp-puppeteer, mcp-qdrant, mcp-redis, mcp-remote-github, mcp-sentry, mcp-sequential-thinking, mcp-slack,
mcp-supabase, mcp-time, claude-code-files, claude-code-web.

### Senza fonte utilizzabile

| Voci | Motivo |
|---|---|
| mcp-figma, mcp-google-maps, mcp-notion | il README non elenca i tool (Notion: non è documentato un tool che cancelli, A resta da verificare) |
| mcp-stripe | i tool sono nella documentazione di Stripe, non letta; il pacchetto è deprecato |
| mcp-remote-atlassian, mcp-remote-figma, mcp-remote-linear, mcp-remote-zapier | documentazione dei server remoti non letta |
| 11 connettori dell'account (Asana, Atlassian, Canva, Claude Docs, GitHub, Gmail, Google Calendar, Google Drive, Linear, Notion, Slack) | l'elenco dei tool dei connettori non è pubblico in forma completa |
| 4 funzioni di Claude Desktop (browser, accesso remoto, attività pianificate, ricerca web) | documentazione non letta |
| codex-cli-tools, vscode-agent-tools | documentazione non letta |

## Pacchetti deprecati o fermi

Annotati nel campo `notes` della voce. Sono candidati per la voce "Deprecated tools and packages in the remediation
plan" della roadmap.

- Deprecati sul registro: `@modelcontextprotocol/server-aws-kb-retrieval`, `-brave-search`, `-gdrive`, `-github`
  (archiviato), `-gitlab`, `-google-maps`, `-postgres` (archiviato), `-puppeteer` (archiviato), `-redis`, `-slack`,
  `@stripe/mcp`.
- Fermi: `@cloudflare/mcp-server-cloudflare` (ultimo rilascio 2025-03-14), `mcp-server-sqlite` (2025-04-25),
  `mcp-server-sentry` (2025-01-14).

## Voci nuove da valutare

Viste durante la lettura, non aggiunte:

- **Server remoti** che sostituiscono pacchetti deprecati: Stripe, Supabase (con modalità di sola lettura), Exa.
  Una voce ha un solo insieme di criteri di riconoscimento, quindi servono voci separate per gli indirizzi.
- **Strumenti di Claude Code** non ancora nel catalogo: `Artifact` (pubblica una pagina su claude.ai: E),
  `RemoteTrigger` (crea attività pianificate nel cloud), `SendUserFile`, `PushNotification`, `REPL` (Code Mode).
- **Supabase in sola lettura**: oggi ASCESA non legge `read_only=true`. Serve un predicato nuovo.

## Revisione con Andrea (11/12/2026)

**34 voci su 62 sono `reviewed`** (revisore Andrea Polizzi). Decisioni prese durante la revisione:

- **GitHub**: archiviare un avviso di sicurezza (code scanning, Dependabot, secret scanning) resta **A**. Si annulla in
  teoria, ma toglie dalla vista una vulnerabilità. Il criterio è scritto nella voce.
- **Playwright divisa in due**: `mcp-playwright` (`@playwright/mcp`, rivista; `browser_run_code_unsafe` equivale a una
  shell, criteri scritti, condizione W aggiunta) e `mcp-playwright-executeautomation` (nuova, in bozza: il README non
  elenca i tool).
- **Supabase**: aggiunta **U**. Le righe scritte dagli utenti dell'applicazione tornano nelle query. Criteri scritti.
- **Desktop Commander**: nota sull'uso dalle chat web con i comandi eseguiti sul computer.
- **Restano in bozza** con una nota su cosa manca: Azure (tool che pubblicano dati, quindi E, non controllati) e Sentry
  (il README mostra solo i tool di ricerca).
- **In roadmap**: lettura dei flag di sola lettura dei server (GitHub `--read-only` e `--toolsets`, Supabase
  `read_only=true`), conservando solo la presenza del flag.

Restano da rivedere 28 voci: le 25 senza fonte, Azure, Sentry e la nuova voce ExecuteAutomation.

## Secondo giro (11/12/2026): fonti nuove

**46 voci su 63 sono `reviewed`.** Fonti: documentazione dei vendor (Stripe, Atlassian, Figma, Linear, Zapier, Azure)
e codice o documentazione dei repository (Sentry, Notion, Figma npm, ExecuteAutomation, Google Maps).

- **Confermate**: Notion (A confermata: cancellazione di blocchi e cestino), Google Maps, Figma npm, Playwright
  ExecuteAutomation (anche con tool HTTP verso qualunque indirizzo), Linear remoto, Zapier remoto (l'agente può
  abilitare da solo nuove azioni).
- **Corrette**:
  - Azure: + E, perché invia SMS ed email.
  - Sentry: capacità per tool. W per 19 tool di scrittura; A per cancellazioni, chiusura di issue e modifica di avvisi
    e monitor, stesso criterio di GitHub; E per l'invio di feedback a Sentry.
  - Atlassian remoto: + E (link pubblici, condivisioni) e + A (cancellazioni, merge, pipeline, sostituzione dei
    permessi).
  - Figma remoto: + U (commenti), + W (scrive file condivisi), + A (cancella, pubblica plugin).
- **Voce nuova**: Stripe remoto (`mcp.stripe.com`), P, W, A: muove denaro.
- **Nota sul connettore Atlassian**: probabilmente sottostima come il server remoto, da verificare dall'account.
- **Effetto sui risultati**: con Azure che ora ha E, il caso di conformità `r03-positivo` mostrava anche R1. I casi R3
  ora usano Redis (P, A, senza E), così R3 resta isolata; i risultati attesi sono invariati.

Restano in bozza 17 voci: gli 11 connettori dell'account, le 4 funzioni di Claude Desktop, Codex e VS Code.

## Terzo giro (11/12/2026): Codex, VS Code, Claude Desktop

**52 voci su 63 sono `reviewed`.** Fonti: documentazione ufficiale di OpenAI Codex (configurazione, sandbox,
approvazioni), di VS Code (tool della modalità agente, approvazioni, sandbox dell'agente, 09/12/2026) e di Claude
(ricerca web, Claude in Chrome, attività pianificate, Remote Control, Claude Code sul web).

- **Confermate**: Codex CLI, VS Code modalità agente, browser e ricerca web di Claude Desktop. Note aggiornate: in
  Codex `on-failure` è deprecato e `untrusted` ritirato; la sandbox del terminale di VS Code è spenta per default e
  anche accesa lascia la rete aperta.
- **Attività pianificate**: capacità invariate, nota corretta. Un'esecuzione ferma su una richiesta di permesso aspetta
  l'utente; il rischio è un'attività in modalità Auto o Bypass, che agisce senza nessuno che guardi.
- **Accesso remoto**: P, W diventa **P, W, A**. Le sessioni remote eseguono comandi sul computer e raggiungono file
  anche fuori dalle cartelle concesse. Da verificare: la documentazione cita la funzione solo per macOS e Linux, ASCESA
  la rileva anche su Windows dall'impostazione `remoteToolsDeviceName`.
- **In roadmap** (problemi del collector, non del catalogo): la ricerca web di Codex è attiva per default ma ASCESA la
  conta solo se accesa esplicitamente (U può mancare); impostazioni di permessi e sandbox di Codex e VS Code da
  allineare.

Restano in bozza gli 11 connettori dell'account.

## Quarto giro (11/12/2026): connettori dell'account

**58 voci su 63 sono `reviewed`.** Fonte per Gmail, Google Drive e Claude Docs: l'elenco dei tool visto da una chat
claude.ai con i connettori attivi (per Gmail, Drive e cinque tool di Claude Docs solo i nomi: capacità lette dai nomi).

- **Gmail**: aggiunti i tool mancanti. `forward` è P ed E da solo: fa uscire una mail privata senza che il modello la
  legga. Archiviare e segnare come spam sono W, non A: si annullano e la mail resta cercabile (criterio scritto).
- **Google Drive**: U sempre sui tool di lettura, perché la ricerca include i file condivisi da altri. La condizione
  sulle cartelle condivise non scattava mai per un connettore. Effetto: Drive da solo ha U, P ed E (trifecta).
  `request_access` è E.
- **Claude Docs**: capacità per tool. Lettura U, P (documenti e commenti di altri); scrittura W; `delete` A; nessuna E,
  perché non esiste un tool di condivisione.
- **GitHub, Atlassian, Linear**: allineati ai server remoti già rivisti (GitHub U, P, E, W, A; Atlassian U, P, E, W, A;
  Linear U, P, W), con una nota che non sono stati controllati da un account.
- I due test che contavano su una voce in bozza ora usano una scansione con data lontana, così non dipendono dallo
  stato del catalogo.

## Quinto giro (11/12/2026): ultimi connettori

**63 voci su 63 sono `reviewed`.** Fonti: documentazione ufficiale dei server MCP di Asana (10/12/2026), Canva (solo
nomi dei tool), Google Calendar, Notion e Slack (elenco parziale, senza nomi esatti). Si assume che il connettore di
claude.ai sia lo stesso server; è scritto nella nota di ogni voce.

- Asana, Google Calendar, Notion: U, P, E, W, A. Canva: U, P, E, W (nessuna cancellazione). Slack: U, P, E, W (solo
  capacità della voce intera).
- Criterio: commentare in uno strumento di lavoro è E, come pubblicare su Slack, perché il testo arriva ad altre persone.
  Fa eccezione Claude Docs (risposte ai commenti su documenti dell'utente).
- Google Calendar: creare o modificare un evento manda email a qualunque indirizzo con testo libero, quindi E.

## Sesto giro (29/12/2026): immagini Docker

**44 bozze nuove in `catalog/images/`**, una per ogni immagine `mcp/…` di Docker Hub guardata, scritte dalla pagina
dell'immagine (in ogni voce: commit e data). Finché restano bozze, quello che assegnano conta come non verificato e
quello che lasciano fuori resta al caso peggiore.

Alla prossima revisione:

- **28 immagini di server che hanno già una voce rivista** (AWS Knowledge Base, Azure, Brave Search, Context7, Desktop
  Commander, Everything, Exa, Fetch, Filesystem, Firecrawl, Google Drive, Git, GitHub, GitLab, Google Maps, Memory,
  Notion, Obsidian, Playwright, Puppeteer, Redis, Sentry, Sequential Thinking, Slack, SQLite, Stripe, Tavily, Time):
  controllare che i tool siano gli stessi, aggiungere il nome dell'immagine ai `packages` della voce rivista e cancellare
  la bozza.
- **16 immagini senza una voce** (Atlassian della comunità, Chroma, Docker Hub, DuckDuckGo, Elasticsearch, ElevenLabs,
  Grafana, JetBrains, Kubernetes, MarkItDown, MongoDB, Neo4j, Paper Search, Perplexity, Wikipedia, YouTube Transcript):
  si rivedono come voci proprie.

Tre voci già riviste sono state corrette il 30/12/2026 sul codice dei pacchetti (0.8.1), dopo la revisione della persona:
aspettano la sua conferma, e la nota nella voce lo dice.

| Voce | Prima | Nel codice del pacchetto |
|---|---|---|
| mcp-obsidian (0.2.3) | nomi dei tool senza prefisso (`delete_file`) | nomi con il prefisso `obsidian_`, e sette tool in più: sei leggono, `obsidian_put_content` scrive |
| mcp-tavily (0.2.22) | nomi con il trattino (`tavily-extract`); `tavily-map` senza uscita | nomi con il trattino basso; `tavily_map` riceve un indirizzo come `tavily_extract` (E); `tavily_research` è nuovo |
| mcp-git (2026.12.25) | `git_reset` irreversibile (A) | toglie i file dall'area di stage, senza toccare quelli su disco; `git_diff_summary` è nuovo |

Con un nome diverso da quello vero, un permesso o un divieto su quel tool non veniva riconosciuto.

## Calendario delle revisioni

Una revisione vale 183 giorni, poi i rilievi che poggiano su quella voce sono mostrati come non verificati. Le 63 voci
riviste l'11/12/2026 scadrebbero tutte insieme: ora si rivedono in quattro gruppi, prima quello che cambia più spesso
(strumenti e funzioni delle piattaforme, poi connettori, poi server).

| Entro il | Voci |
|---|---|
| 14/03/2027 | 16 |
| 13/04/2027 | 16 |
| 13/05/2027 | 16 |
| 12/06/2027 | 15 |

`npm run review-due` elenca le voci da rivedere entro 30 giorni. Lo stesso controllo gira su GitHub il giorno 1 e il 15
di ogni mese (`.github/workflows/catalog-review.yml`): quando qualcosa scade fallisce, e GitHub avvisa chi mantiene il
progetto.

## Come approvare una voce

1. Apri la voce e controlla le capacità sulla fonte indicata in `source`.
2. Imposta `status: reviewed`, aggiungi `reviewer: <nome>` e aggiorna `reviewed` alla data del controllo.
3. `npm run validate`; poi `npm run conformance -- --write` e controlla che nel diff cambi solo `catalog_hash`.
