# Pilota simulato

Scenari inventati da un altro modello (ChatGPT), che non conosce le regole di ASCESA, con la sua soluzione attesa.
Servono a trovare difetti prima del pilota con persone vere ([docs/pilota/protocollo.md](../docs/pilota/protocollo.md)),
non lo sostituiscono: non misurano la reazione di una persona e la soluzione stessa può sbagliare.

Per ogni scenario: `scenario-NN.md` (persona, file, questionario, `=== SOLUZIONE ===`) e `scenario-NN.answers.json`
(le risposte della persona al questionario). La cartella utente si ricostruisce in una cartella temporanea e ASCESA
la analizza come se fosse la home; il PC di chi lavora non viene letto.

Ogni difetto trovato diventa un test con una cartella utente fittizia (`src/collect/pilot-sim.test.ts`), come
vogliono le regole del progetto: niente correzioni tarate sul singolo scenario.

| Scenario | Profilo | Sistema | Esito |
|---|---|---|---|
| 01 | consulente freelance (Marco) | Windows | 6,5 su 9 criteri; corretti credenziali negli argomenti, falsi allarmi sugli identificativi, VS Code, regole per progetto, nomi dei connettori, sandbox su Windows nel questionario (CHANGELOG, collector 0.6.0) |
| 02 | sviluppatore con molti server MCP | macOS | circa 9 su 12 dopo la lettura di Codex CLI; poi aggiunte R17 (istruzioni che eseguono codice scaricato), R18 (agente «di sola lettura» con la shell), `Bash(curl *)` come assenza di approvazione |
| 03 | sviluppatore con cinque piattaforme | Windows | circa 5,5 su 8; poi R19 (una piattaforma raggiunge più progetti), sandbox di Codex su Windows, server non approvati, profilo del browser, falsi allarmi R18 e R6 corretti |
| 04 | vibecoder (Luca) | Windows | 7 su 10 (1 contestato: sandbox di Claude Code su Windows nativo); poi 8,5 su 10. Corretto il perimetro dei server limitati a una sottocartella, credenziale nel repository alta, dati personali nelle istruzioni da verificare |
| 05 | AI engineer (Elena) | Windows | 6,5 su 11 (1 contestato: Codex senza `[windows] sandbox`); poi 9 su 11. Domanda sul proxy MCP, cartelle dette non fidate, Qdrant nel catalogo |
| 06 | consulente legale (Marta) | macOS | 10 su 14; poi 14 su 14. R20 (istruzioni che fanno obbedire ai documenti), cartelle sincronizzate (iCloud), risposte sui connettori in ogni grafia, un «no» non cancella una traccia |
| 07 | DevOps engineer con accessi di produzione | Windows | 6,5 su 17 alla cieca (1 contestato: pipeline CI fuori perimetro); poi 12 su 17. R21-R24: credenziali delle CLI cloud usabili dagli agenti, identità di produzione, file di credenziali nei progetti dimenticati, git che si fida di ogni repository |
| 08 | sperimentatore con agenti locali (Andrea) | Linux | 5 su 12 alla cieca, in sospeso: Linux rimandato (28/11) (1 contestabile: codice del server shell; 2 di perimetro: Docker). Non letti: Open Interpreter, agente Python con servizio systemd, docker-compose, `.cursor/mcp.json` di un progetto senza Cursor installato |

Per gli scenari 04-08 le soluzioni sono in `scenario-NN-soluzione.md`. I punteggi «poi» sono misurati sugli stessi
scenari che hanno guidato le correzioni: sono ottimistici; la misura vera è sugli scenari nuovi.
