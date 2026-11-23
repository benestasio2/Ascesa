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
