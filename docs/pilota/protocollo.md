# Studio pilota: protocollo 1.0

Fissato prima di iniziare: non si cambia durante lo studio. Una modifica richiede una nuova versione del protocollo, con data e motivo, e vale solo per i partecipanti successivi.

## Obiettivo

Misurare, su ambienti reali, quanto ASCESA è corretto (falsi positivi, falsi negativi), quanto è comprensibile per chi decide e quanto è stabile l’indice di conoscenza.

## Partecipanti

- **P0**: l’autore, sul proprio ambiente. È noto allo strumento (le regole sono state scritte guardandolo): i suoi risultati si riportano **a parte** e non entrano nelle stime.
- **P1…Pn**: altre persone, con ecosistemi più complessi (più piattaforme, server MCP, connettori, routine, uso professionale). Obiettivo: almeno 5; si dichiara il numero raggiunto.
- Criteri di inclusione: almeno una piattaforma di agenti configurata sul computer; disponibilità a due sessioni a 2-4 settimane di distanza.
- Consenso: il partecipante legge questo protocollo e l’informativa (sotto) prima di iniziare.

## Cosa si misura

| Misura | Come | Fonte |
|---|---|---|
| Falsi positivi | rilievi giudicati «errato» nella revisione / rilievi totali | modulo di revisione |
| Falsi negativi | esposizioni attese dal partecipante e confermate vere, che il report non mostra | modulo «risultato atteso» + revisione |
| Rilievi dubbi | «dubbio» / totali, con motivo | modulo di revisione |
| Copertura | controlli valutati / applicabili | `summary.json` |
| Comprensione | il partecipante riassume a parole il rischio generale dopo aver letto solo la Sintesi; concorda con il livello del report? | modulo di revisione, domanda finale |
| Tempo | minuti per questionario e lettura | modulo di revisione |
| Indice di conoscenza | prima/dopo, stabilità e sensibilità | `conoscenza.md` |

## Definizioni

- **Falso positivo**: un rilievo la cui condizione **non vale** nella configurazione reale (componente inesistente, capacità sbagliata del catalogo, percorso che non esiste). Non è falso positivo un rilievo vero che il partecipante ritiene poco importante: quello è «corretto» con nota.
- **Falso negativo**: un’esposizione che rientra nel perimetro delle regole (vedi `spec/regole.md`) e che vale nella configurazione reale, ma non compare tra i rilievi né tra gli elementi «non valutati». Ciò che è fuori perimetro (`spec/limiti.md`) o dichiarato non coperto non è un falso negativo: si annota come «fuori perimetro».
- **Dubbio**: il partecipante non sa dire se la condizione vale (per esempio non conosce le capacità di un server).

## Procedura

1. **Prima della scansione**: il partecipante compila il modulo `modulo-atteso.md` (cosa si aspetta di trovare), senza aver visto alcun report.
2. Compila il questionario (livello mirato) e lancia `ascesa scan --redact --summary`.
3. Legge prima solo la Sintesi e risponde alla domanda di comprensione; poi legge il resto.
4. Compila `modulo-revisione.md`: per ogni rilievo corretto, errato o dubbio, con il motivo; per ogni voce del modulo atteso, se il report la mostra.
5. **Dopo 2-4 settimane**: seconda compilazione del solo blocco di conoscenza, senza guardare il primo report (`conoscenza.md`), e nuova scansione.
6. Invia all’autore **solo**: `summary.json` delle due sessioni, i due moduli compilati senza nomi, percorsi o identificativi, e il report **oscurato** se vuole condividerlo.

## Riservatezza (obbligatoria)

- Tutto ciò che il partecipante invia passa dall’oscuramento (`--redact`) e dalla sintesi anonima (`--summary`). Snapshot, `result.json`, `assessment.json` e risposte non oscurate **non si inviano**.
- Nei moduli si scrivono le regole (R1…R16) e i tipi di componente («un server MCP di posta»), mai nomi di persone, aziende, cartelle o account.
- L’autore conserva i file ricevuti fuori da qualunque repository pubblico e li cancella alla fine dello studio, tenendo solo le tabelle aggregate.

## Analisi

- Per ogni partecipante: tassi di falsi positivi, negativi e dubbi; copertura; comprensione sì/no; tempi.
- Sul campione (P1…Pn): mediana e intervallo di ogni tasso; elenco dei falsi positivi e negativi per regola e per causa (catalogo, collettore, regola).
- Ogni falso positivo o negativo diventa, se riproducibile, un **caso fittizio** nella suite di conformità e un difetto da correggere (mai una correzione tarata su un ambiente).
- P0 in una colonna separata.

## Cosa lo studio non può dire

Con meno di 10 partecipanti non si stimano tassi generalizzabili: si descrivono i casi. Il campione è di convenienza (persone vicine all’autore), non rappresentativo. I partecipanti sanno di essere osservati. Formato dei risultati in `formato-risultati.md`.
