# Formato dei risultati dello studio pilota 1.0

Un file `pilota-risultati.json` (schema `schemas/pilot-results.schema.json`) e una pagina di sintesi scritta dall’autore. Contiene solo dati aggregati e codici dei partecipanti: niente nomi, percorsi, identificativi o testi liberi che possano identificare qualcuno.

## Struttura

- `protocol_version`, `ascesa_version`, `period` (prima e ultima data).
- `sample`: numero di partecipanti invitati, che hanno completato la sessione 1, la sessione 2; profili (personale, organizzazione); **limiti dichiarati** del campione (testo).
- `participants`: una voce per partecipante, con `code` (P0, P1…), `known_to_tool` (vero solo per P0) e:
  - `findings`: totali, corretti, errati, dubbi;
  - `false_negatives`: voci attese, vere e non mostrate; `out_of_scope`: quelle fuori perimetro;
  - `coverage`: controlli valutati / applicabili (da `summary.json`);
  - `comprehension`: il riassunto coincide con il livello del report (vero/falso), giudizio sul livello;
  - `minutes`: questionario, sintesi, report;
  - `knowledge`: indice alle due sessioni, accordo per voce, ambiente invariato (vero/falso).
- `by_rule`: per regola, rilievi corretti, errati e dubbi, e falsi negativi, **escluso P0**.
- `estimates`: mediana e intervallo dei tassi, **escluso P0**, con `n`.
- `defects`: per ogni falso positivo o negativo riprodotto, il caso della suite di conformità che lo copre e lo stato della correzione.

## Regole di presentazione

- P0 sempre in una colonna o sezione separata, mai nelle stime.
- Ogni tasso con il suo `n` («2 su 31 rilievi»), mai solo la percentuale.
- Sotto 10 partecipanti: nessuna generalizzazione; si scrive «nel campione».
- I limiti del campione (convenienza, dimensione, partecipanti consapevoli) compaiono nella prima pagina, non in fondo.
