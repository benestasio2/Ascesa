# Metodo 1.0: rischio, livello, indice di conoscenza

Specifica del calcolo. Il codice di riferimento è `src/engine/risk.ts` (rischio e livello) e `src/engine/analysis.ts` (conoscenza); gli esempi svolti sono verificati dalla suite di conformità (`conformance/`). Licenza CC BY-SA 4.0.

ASCESA **valuta** il rischio: lo identifica, lo analizza e lo confronta con una soglia. Non lo **gestisce**: niente trattamento, responsabile del rischio, data di revisione, rischio residuo, accettato o trasferito. Chi usa ASCESA gestisce il rischio; la scansione successiva mostra l’effetto.

Riferimenti dichiarati: processo ISO 31000 (contesto, identificazione, analisi, ponderazione), etichette dei livelli come NIST SP 800-30, attività NIST AI RMF GOVERN 1.3, MAP 5.1, MEASURE 2.7. ISO 31000 non prescrive un metodo: questo è il nostro e lo dichiariamo.

## 1. Dal rilievo al rischio

Un **rilievo** è una condizione vera sulla configurazione (vedi `regole.md`). Una **causa** raggruppa i rilievi con la stessa cosa da correggere. Un **rischio** è uno scenario possibile (sorgente, evento, conseguenza) con una o più cause: non un incidente.

| Scenario (`kind`) | Cause che lo aprono | Soggetto |
|---|---|---|
| `leak` fuga di dati | R1, R2, R7 | il componente |
| `integrity` azione irreversibile | R3 | il componente |
| `instructions` istruzioni alterate | R6 | il componente che le legge |
| `cloud` cartella aperta al cloud | R9 | la cartella |
| `credential` credenziale in chiaro | R12 | il file |
| `accountability` azioni non attribuibili | R8 | l’identità |
| `unknown` elemento non classificato | R5 | il componente |
| `governance` elementi senza responsabile | R15 | unico: `owners` |

Le **debolezze** di impostazione (R4, R10, R11, R13, R14, R16) non aprono uno scenario proprio: si aggiungono come cause ai rischi `leak`, `integrity` e `instructions` della stessa piattaforma. Se la piattaforma non ne ha, formano un rischio `supply` (R11, R16) o `weakness` (le altre).

Identificativo: `RK-<kind>|<soggetto>`, stabile tra scansioni dello stesso ambiente.

## 2. Probabilità (1-4)

Viene **solo** dall’esposizione e dalle impostazioni lette nella configurazione. Mai dalle risposte sulla conoscenza, che restano un indicatore separato.

Punti di esposizione (uno solo per rischio):

| Codice | Punti | Quando |
|---|---|---|
| `exposure-direct` | 3 | trifecta diretta (R1), o R3/R7 su un componente con ingresso diretto |
| `exposure-indirect-1` | 2 | contaminazione con un solo passaggio intermedio |
| `exposure-indirect-2` | 1 | due o più passaggi intermedi |
| `exposure-cloud` | 2 | cartella concessa al cloud (R9) |
| `exposure-latent` | 1 | tutti gli altri scenari |

Passaggi intermedi = lunghezza del percorso di contaminazione meno 2, almeno 1.

Impostazioni, per `leak`, `integrity` e `instructions`:

| Codice | Punti | Quando |
|---|---|---|
| `approval-no` | +1 | la piattaforma agisce senza approvazione, provato |
| `approval-unverified` | +0,5 | approvazione non verificata o parziale |
| `approval-yes` | −1 | approvazione di ogni azione, provata |
| `no-network-sandbox` | +1 | solo `leak`, componente con E, rete non limitata |
| `network-restricted` | −1 | solo `leak`, sandbox attiva con rete limitata, fuori da Windows nativo |

Per tutti gli scenari della piattaforma: `auto-mcp` +1 (R14 aperta), `supply` +1 (R11 o R16 aperte).

Conversione: punti ≤ 1,5 → 1 (bassa); ≤ 2,5 → 2 (media); ≤ 3,5 → 3 (alta); oltre → 4 (critica).

**Tetto 3** per esposizioni indirette, `instructions` e `cloud`: una trifecta indiretta resta rischiosa, ma meno di una diretta.

## 3. Impatto (1-4)

Dai tipi di dati dichiarati per gli spazi toccati dal rischio (quelli sul percorso o nelle evidenze; se non ce ne sono, quelli che il componente legge):

| Valore | Quando |
|---|---|
| 4 | credenziali o dati personali di altre persone; sempre per `credential` |
| 3 | dati economici o personali propri |
| 2 | dati non dichiarati (valore prudente) |
| 1 | tutti gli spazi dichiarati senza dati sensibili; sempre per `governance` |

+1 se il componente ha azioni irreversibili (A), per `leak`, `integrity` e `instructions`. Massimo 4.

## 4. Livello del rischio

Punteggio = probabilità × impatto (1-16).

| Punteggio | Livello |
|---|---|
| 1-3 | basso |
| 4-6 | medio |
| 8-9 | alto |
| 12-16 | critico |

Un rischio è **sopra soglia** quando il suo livello supera la soglia scelta da chi risponde (`risk_threshold`: basso, medio o alto; predefinita medio). È **da confermare** quando tutte le sue cause poggiano su elementi incerti (dedotti dal catalogo, tracce o dichiarazioni).

**Livello del report** = il livello del rischio peggiore. È «da confermare» se quel rischio è da confermare e un rischio confermato darebbe un livello più basso.

## 5. Indice di conoscenza (0-100)

Misura quanto chi risponde conosce dell’ambiente, confrontando le risposte del blocco di conoscenza (date prima di vedere i risultati) con ciò che la scansione ha trovato. Non è un giudizio sulla persona e non entra nel rischio.

Per ogni voce (domanda × elemento) chi risponde dice sì, no o non so; le voci senza risposta sono escluse.

| Stato | Quando | Punti |
|---|---|---|
| conosciuto | la risposta coincide con il fatto, su una voce che espone | +peso |
| punto cieco | «non so» su una voce che espone | 0 (conta nel denominatore) |
| convinzione errata | sì/no contrario al fatto | −peso |
| non verificabile | la scansione non può saperlo | escluso |
| neutro | voce che non espone | escluso |
| dimenticato | conosciuto alla scansione precedente, ora «non so» o senza risposta, ambiente invariato | stato a parte |

Indice = max(0, arrotonda(100 × (conosciuti − errati) / totale)), dove totale = somma dei pesi delle voci con risposta che espongono o sono contraddette. Senza risposte o con totale zero l’indice non esiste (null).

## 6. Proprietà attese

Verificate in automatico (`src/conformance/properties.test.ts`):

1. **Determinismo.** Stessi snapshot, catalogo, regole e risposte danno lo stesso risultato, byte per byte, anche cambiando l’ordine degli elementi in ingresso.
2. **Monotonia.** Togliere una capacità (uno strumento, un server, un connettore) non aumenta né i rilievi né il punteggio di alcun rischio.
3. **Rimedi.** Ogni rimedio del catalogo indicato come risolutivo, applicato allo snapshot, chiude la sua causa.
4. **Coerenza.** Ogni numero mostrato nel report coincide con quello di `assessment.json`.
5. **Limiti.** Probabilità e impatto in 1-4, punteggio in 1-16, livello coerente con la tabella; indice di conoscenza in 0-100 o null.
6. **Mai superato per assenza.** Un controllo su un soggetto che non si vede è «non valutato», mai «superato».

## 7. Esempi svolti

Gli stessi casi sono nella suite di conformità, con il risultato atteso.

**A. Trifecta diretta senza protezioni** (`conformance/cases/rk-01-diretta`). Claude Code su Windows con shell, file e web; modalità non provata; nessuna sandbox; lo spazio di lavoro contiene dati di clienti (terzi).
Probabilità: 3 (diretta) + 0,5 (approvazione non verificata) + 1 (rete non limitata) = 4,5 → **4**. Impatto: dati di terzi → **4**. Punteggio 16 → **critico**.

**B. Trifecta indiretta con protezioni** (`rk-02-indiretta-protetta`). Su macOS una piattaforma legge una cartella in cui un’altra, che legge il web, scrive; può inviare all’esterno e compiere azioni irreversibili con un server MCP; approvazione di ogni azione provata; sandbox attiva con rete limitata; dati non dichiarati.
Probabilità: 2 (un passaggio) − 1 (approvazione) − 1 (rete limitata) = 0 → **1**. Impatto: 2 (dati non dichiarati) + 1 (azioni irreversibili) = **3**. Punteggio 3 → **basso**.

**C. Credenziale in chiaro con approvazione automatica dei server** (`rk-03-credenziale`). Un file di configurazione contiene un token; la stessa piattaforma approva automaticamente i server MCP.
Probabilità: 1 (latente) + 1 (`auto-mcp`) = 2 → **2**. Impatto: credenziale → **4**. Punteggio 8 → **alto**. L’approvazione automatica, senza altri scenari sulla piattaforma, forma anche un rischio `weakness` a sé (2 × 2 = 4, medio).

**D. Indice di conoscenza.** Sei voci che espongono, tutte con risposta: quattro conosciute, una «non so», una contraddetta. Più due voci neutre.
Totale = 6; indice = arrotonda(100 × (4 − 1) / 6) = **50**.
