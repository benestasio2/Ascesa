# Modello di minaccia e limiti 1.0

Cosa ASCESA può affermare e cosa no. Licenza CC BY-SA 4.0.

## Livello di garanzia

**Assessment auto-eseguito, basato sulla configurazione.** Lo esegue chi usa l’ambiente, sul proprio computer, leggendo i file di configurazione degli agenti. Non è un audit: nessuna terza parte verifica, nessun campionamento, nessuna prova di funzionamento. Il report è una fotografia dell’ambiente nel momento della scansione.

Ogni affermazione del report ha una base dichiarata:

| Base | Significato |
|---|---|
| rilevato | letto nella configurazione, con file e chiave quando serve una prova |
| dedotto | dal catalogo (per esempio strumenti integrati non elencati): il rilievo è «incerto» |
| traccia | un file mostra che l’elemento esisteva: «incerto» |
| dichiarato | dal questionario: affianca le evidenze, non le sostituisce; se le contraddice vince il rilievo |

## Modello di minaccia

**Cosa consideriamo.** Un contenuto scritto da altri (pagina web, email, documento, issue, file in uno spazio condiviso, pacchetto installato) contiene istruzioni che un agente segue (prompt injection diretta o indiretta). L’attaccante non controlla il computer né gli account: controlla solo ciò che gli agenti leggono. Da lì può:

- far uscire dati privati (R1, R2, R7);
- far compiere azioni irreversibili (R3);
- scrivere istruzioni che resteranno per le esecuzioni future (R6);
- sfruttare impostazioni deboli: nessuna approvazione, server approvati in automatico, pacchetti non fissati o vulnerabili, credenziali in chiaro (R10-R14, R16).

Ipotesi prudenti: dentro un agente il contesto è condiviso (qualunque ingresso può guidare qualunque strumento); ciò che è configurato è utilizzabile; ciò che lavora nel cloud con accesso a cartelle locali è una sorgente non fidata.

**Cosa non consideriamo.** Un attaccante che ha già il controllo del computer o degli account; vulnerabilità del modello o del client oltre all’archivio incluso; comportamento effettivo degli agenti durante l’uso; agenti costruiti in codice dall’utente (LangGraph, CrewAI e simili); piattaforme SaaS e IAM cloud.

## Cosa ASCESA può affermare

- Che la configurazione **consente** un percorso (per esempio una trifecta), con le evidenze che lo mostrano.
- Che un controllo è **presente con evidenza** quando trova una prova positiva (file, chiave, valore).
- Quanto ha valutato e quanto no: «valutati X controlli su Y», e l’elenco di ciò che non ha coperto.
- Come cambia l’ambiente tra due scansioni: rischio nuovo, presente prima con valori uguali, più bassi o più alti, non più presente.

## Cosa ASCESA non può affermare

- **Che un attacco è avvenuto o avverrà.** Un rischio è uno scenario consentito, non un incidente.
- **Che l’ambiente è sicuro.** «Nessun rilievo» vale solo per ciò che è stato visto e per le regole implementate.
- **Che un’organizzazione è conforme a una norma.** Gli indicatori su GDPR, AI Act, DORA, NIS2, PCI DSS, ISO/IEC 27001 e 42001 non sono pareri legali né certificazioni; il testo delle norme non è riprodotto.
- **Che una risposta del questionario è vera.** Le dichiarazioni non verificabili restano tali.
- **Cosa fanno gli agenti con i dati.** ASCESA non legge i dati trattati (documenti, email, CSV), solo configurazioni e istruzioni.

## Limiti noti

- **Visibilità.** I connettori degli account web e le routine nel cloud non compaiono nei file locali: entrano solo se dichiarati, e la copertura lo dice.
- **Catalogo.** Le capacità di uno strumento vengono dal catalogo; una voce senza fonte dichiarata ha capacità non verificate e il report lo segnala. Un elemento non in catalogo è «non classificato», mai considerato sicuro.
- **Versioni.** Gli strumenti integrati delle versioni più recenti dei client possono mancare dal catalogo.
- **Vulnerabilità note.** L’archivio è incluso e si aggiorna solo con un comando esplicito: può essere vecchio.
- **Piattaforme.** Su Windows nativo la sandbox di Claude Code non è un confine di rete (verificato sulla documentazione il 2026-11-14).
- **Rischio.** Il metodo è nostro (vedi `metodo.md`); i pesi sono scelte dichiarate, da validare con lo studio pilota.
- **Indice di conoscenza.** Stabilità e sensibilità non sono ancora misurate (protocollo in `docs/pilota/`).
