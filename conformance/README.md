# Suite di conformità 1.0

Ambienti sintetici con il risultato atteso, per verificare un’implementazione di ASCESA, compresa una scritta da altri. Dati fittizi. Licenza CC BY-SA 4.0.

## Contenuto

Una cartella per caso in `cases/`:

| File | Contenuto |
|---|---|
| `case.json` | L’intento, scritto a mano: quali regole devono e non devono scattare, su quale componente, con quale gravità; esito di alcuni controlli; rischi con probabilità, impatto e livello. Schema: `schemas/conformance-case.schema.json`. |
| `snapshot.json` | L’ambiente. Schema: `schemas/snapshot.schema.json`. |
| `answers.json` | Risposte al questionario, quando il caso ne ha bisogno (R4, R15, dati degli spazi). |
| `advisories.json` | Archivio delle vulnerabilità del caso (R16). Gli altri casi si valutano **senza** archivio. |
| `expected.json` | Il risultato dell’implementazione di riferimento: rilievi (regola, componente, gravità, base, confidenza), cause per regola, esito di ogni controllo tecnico, rischi, livello. Schema: `schemas/conformance-expected.schema.json`. |

Ogni regola ha almeno un caso positivo (scatta), uno negativo (non scatta) e uno al limite (la condizione cambia per un dettaglio: approvazione provata, strumento negato, sistema operativo, versione uguale all’ultima colpita…). I casi `rk-*` sono gli esempi svolti di `spec/metodo.md`.

## Come si usa

1. Leggi la specifica: `spec/regole.md` (condizioni), `spec/metodo.md` (rischio), `spec/formati.md` (file).
2. Per ogni caso: applica le risposte allo snapshot, valuta con il catalogo (`catalog/`) e le regole (`rules/rules.yaml`, senza l’archivio delle vulnerabilità del pacchetto; con `advisories.json` se c’è).
3. **Conformità all’intento** (obbligatoria): ogni requisito di `case.json` vale sul tuo risultato.
4. **Conformità al risultato** (piena): il tuo risultato, ridotto ai campi di `expected.json`, coincide con esso. Gli elenchi si confrontano come insiemi se il tuo ordine è diverso.

`expected.json` dichiara la versione delle regole e l’impronta del catalogo con cui è stato calcolato: con un catalogo o regole diversi il risultato può cambiare, l’intento no.

Con l’implementazione di riferimento: `npm run conformance` esegue tutti i casi; `npm run conformance -- --write` li riscrive da `src/conformance/cases.ts` (rivedere il diff prima di salvare).

## Proprietà

Oltre ai casi, `src/conformance/properties.test.ts` verifica su tutti i casi e sull’esempio pubblico: determinismo (anche cambiando l’ordine degli elementi), monotonia (togliere una capacità non aumenta rilievi né rischi), rimedi (ogni rimedio dichiarato risolutivo chiude la sua causa; nessun rimedio lascia la causa com’era), coerenza tra i numeri del report e `assessment.json`, limiti dei valori, «mai superato per assenza».

## Proporre un caso

Un caso nuovo descrive un comportamento atteso, non il comportamento attuale: scrivi prima `case.json` con l’intento e la motivazione nel titolo, poi aggiungilo a `src/conformance/cases.ts`. Se l’implementazione di riferimento non lo rispetta, è un difetto da correggere (vedi `CONTRIBUTING.md`).
