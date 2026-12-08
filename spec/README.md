# Specifica di ASCESA 1.0

ASCESA è un assessment auto-eseguito, basato sulla configurazione, dell’esposizione degli agenti AI di un computer: inventario, rilievi tecnici, scostamenti sui controlli comuni (con la gap analysis ISO/IEC 42001), rischi valutati secondo il processo ISO 31000, indicatori sulle norme, e il confronto tra ciò che chi risponde sa e ciò che la scansione vede. Questa cartella è la specifica: chi la segue può scrivere un’implementazione diversa e verificarla con la suite di conformità.

| Documento | Contenuto |
|---|---|
| [regole.md](regole.md) | Testo normativo delle regole R1-R16: condizione, evidenze richieste, gravità, riduzioni, eccezioni, motivazione, fonti. Generato da `rules/rules.yaml`. |
| [metodo.md](metodo.md) | Rischio (probabilità, impatto, livello, soglia), livello del report, indice di conoscenza: formule, proprietà attese, esempi svolti. |
| [formati.md](formati.md) | I file e i loro schemi, l’esportazione completa, le impronte e le firme. |
| [limiti.md](limiti.md) | Modello di minaccia, livello di garanzia, cosa lo strumento può e non può affermare. |
| [fuori-1.0.md](fuori-1.0.md) | Ciò che resta fuori dalla 1.0 e perché. |
| [../conformance/](../conformance/README.md) | Suite di conformità: casi sintetici con l’intento e il risultato atteso. |

Termini: il glossario unico è in `src/report/glossary.ts` e compare nel report. Le parole chiave «deve», «non deve», «può» hanno il significato usuale delle specifiche.

## Componenti e versioni

Ogni componente ha una versione propria, scritta nel report e in `assessment.json`:

| Componente | Dove | Versione attuale |
|---|---|---|
| Specifica | `spec/` | 1.0 |
| Motore | `src/engine/engine.ts` (`ENGINE_VERSION`) | 0.14.1 |
| Regole | `rules/rules.yaml` | 0.12.1 |
| Catalogo | `catalog/` (una voce per file, con data di revisione) | per voce |
| Controlli comuni e norme | `controls/` | 0.4.0 |
| Domande | `questions/triggers.yaml` | 0.2.0 |
| Report | `src/report/render.ts` (`REPORT_VERSION`) | 0.16.13 |
| Schemi dei file | `schemas/` | 1.0.0 (snapshot 0.1.0) |

### Politica di versione

Versionamento semantico per ogni componente:

- **Maggiore**: un risultato diverso a parità di ingressi per una scelta di metodo (una regola che cambia condizione, un peso del rischio, una formula), oppure un campo dei file tolto o cambiato di significato. Richiede una voce nel changelog con il motivo e l’aggiornamento della suite di conformità.
- **Minore**: qualcosa in più che non cambia i risultati esistenti (una regola nuova, un campo nuovo facoltativo, una voce di catalogo).
- **Correzione**: un difetto corretto. Se cambia un risultato, il caso che lo mostra entra nella suite di conformità come test di regressione.

Le versioni 0.x possono ancora cambiare a ogni minore; la 1.0 di ciascun componente fissa la compatibilità. I file scritti da versioni precedenti degli schemi restano leggibili finché la versione maggiore non cambia.

## Come citare

> Polizzi, A. ASCESA: an evidence-based exposure self-assessment for AI agents. Specifica 1.0, motore 0.9.0, regole 0.8.0. https://github.com/benestasio2/ascesa

Per un risultato, citare anche le impronte SHA-256 di `assessment.json` (`integrity`): identificano esattamente snapshot, catalogo, regole e risposte usati. Dati per i gestori di bibliografie in `CITATION.cff`.

## Contribuire

Regole, voci di catalogo e casi di conformità si propongono come descritto in `CONTRIBUTING.md`. Catalogo, regole, controlli, domande, schemi e specifica sono sotto licenza CC BY-SA 4.0; il codice sotto Apache 2.0.
