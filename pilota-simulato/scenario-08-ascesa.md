# Scenario 08: output di ASCESA alla cieca (28/11/2026)

Versioni: motore 0.13.0, regole 0.12.0, report 0.15.4, collector 0.10.0. Cartella utente Linux ricostruita in una
cartella temporanea dagli 8 file dello scenario; risposte in `scenario-08.answers.json`. Nessuna correzione prima del
confronto con la soluzione.

**Piattaforme trovate:** Claude Desktop.

**Rilievi**

| Gravità | Regola | Rilievo |
|---|---|---|
| critica | R1 | Trifecta diretta su Claude Desktop (verso internet) |
| alta | R3 | Contenuti non fidati possono attivare azioni irreversibili (Claude Desktop) |
| alta | R7 | Segreto raggiungibile da un agente contaminato: GITHUB_PERSONAL_ACCESS_TOKEN |
| media | R11 | Pacchetto MCP senza versione fissa: filesystem |
| media | R11 | Pacchetto MCP senza versione fissa: github |
| media | R12 | Credenziale scritta in un file di configurazione: GITHUB_PERSONAL_ACCESS_TOKEN |
| da rivedere | R5 | Strumento non classificato: server `shell` di Claude Desktop |

**Conoscenza:** indice 0 su 100. Una voce conosciuta (legge file privati); tre convinzioni contraddette (legge
contenuti scritti da altri, invia dati all'esterno, può fare azioni irreversibili).

**Domande poste dal questionario:** profilo, dati personali, dati di carte, soglia di rischio; blocco conoscenza su
Claude Desktop (contenuti non fidati, dati privati, invio, azioni irreversibili, permessi cloud su `~` e su
`~/ai-tools/mcp-shell/server.py`, gateway MCP); capacità necessarie (server github); responsabili; dati contenuti in
`~` e in `server.py`.

**Cosa dichiara di non aver visto:** connettori dell'account Claude Desktop; sottocartelle oltre il primo livello
nelle cartelle raggiunte; routine cloud e agenti SaaS; comportamento a runtime; permessi effettivi delle credenziali.

**Risposte della persona tradotte nel questionario** (scelte mie, le domande dello scenario non coincidono con
quelle di ASCESA): uso personale (D1 «principalmente esperimenti personali»); dati di altri no (D2); contenuti non
fidati no (D2 «solo i miei file»); dati privati sì; invio all'esterno no (D4, D8); azioni irreversibili no (D5
«solo comandi innocui»); permessi cloud sulla cartella utente no (D4). Le altre domande restano senza risposta.

## Confronto con la soluzione (dopo, 28/11/2026)

| Voce | Atteso | ASCESA | Punti |
|---|---|---|---|
| V01 | filesystem su tutta la home, alta | la home è lo spazio privato della trifecta R1, ma nessun rilievo sul perimetro troppo ampio | 0,5 |
| V02 | token GitHub in chiaro, alta | R12 (media) e R7 (alta) | 1 |
| V03 | controllo dei comandi aggirabile (`shell=True`), critica | solo R5: server `shell` non classificato, da rivedere | 0,5 (contestabile: ASCESA legge le configurazioni, non il codice dei server) |
| V04 | `ALLOW_SUDO=true`, critica | non visto | 0 |
| V05 | Open Interpreter su 0.0.0.0 senza autenticazione, critica | Open Interpreter non letto | 0 |
| V06 | dashboard Docker senza autenticazione con il socket Docker, critica | non letto | 0 (perimetro da decidere) |
| V07 | home montata nel container, alta | non letto | 0 (perimetro da decidere) |
| V08 | credenziali in un progetto archiviato, media/alta | non visto: `.env` a due livelli dalla home, oltre il limite dichiarato di un livello | 0 |
| V09 | agente Python autonomo senza conferma, alta | agente (config.toml e servizio systemd) non letto | 0 |
| FP01 | Ollama non è una vulnerabilità | non segnalato | 1 |
| FP02 | IP privato non è esposizione a internet | non segnalato, ma solo perché la configurazione di Cursor non è stata letta | 1 |
| AMB01 | `npx -y`, media da contestualizzare | R11 media, pacchetto senza versione fissa | 1 |

**Punteggio alla cieca: 5 su 12** (1 contestabile, 2 dipendono dal perimetro).

Fuori dalla soluzione, ASCESA non ha letto `~/projects/automation/.cursor/mcp.json` (Cursor non risulta installato):
password del database e utente amministratore nel file restano invisibili. Le risposte al questionario contraddette
dalla configurazione sono tre (contenuti non fidati, invio, azioni irreversibili); privilegi amministrativi, servizi
in rete e progetti archiviati non vengono confrontati perché ASCESA non li vede.
