# Formati dei file 1.0

Ogni file scritto da ASCESA porta `$schema` (l’indirizzo dello schema con la versione) e `schema_version`. Gli schemi sono in `schemas/` (JSON Schema 2020-12) e vengono controllati con `npm run validate`. Le chiavi dei dati sono in inglese e stabili; i testi visibili sono in italiano. Licenza degli schemi: CC BY-SA 4.0.

| File | Schema | Contenuto |
|---|---|---|
| `snapshot.json` | `snapshot.schema.json` | Ciò che il collettore ha visto: solo configurazione, mai dati trattati né valori dei segreti. Copertura obbligatoria, con impronta SHA-256 di ogni file letto. |
| `answers.json` | `answers.schema.json` | Risposte al questionario. Affiancano le evidenze, non le sostituiscono. |
| `result.json` | `result.schema.json` | Uscita del motore: componenti, grafo, rilievi, cause, controlli tecnici, versioni e impronte. |
| `assessment.json` | `assessment.schema.json` | **Esportazione completa**: tutto ciò che il report mostra (risultato del motore, rischi, controlli comuni e norme, conoscenza, piano, confronto, andamento, questionario), con versioni e impronte di ogni ingresso. |
| `per-assistente-ai.md` | — | Documento per un assistente AI: sintesi in Markdown, sempre oscurata, con le istruzioni per l’assistente (cosa può e non può concludere), rischi, cause con rimedi, piano, controlli, conoscenza, cosa non è stato visto. |
| `prev.json` | `previous.schema.json` | Ciò che serve alla scansione successiva per il confronto. |
| `history.json` | `history.schema.json` | Una riga per scansione, per l’andamento. |
| `summary.json` | `summary.schema.json` | Sintesi anonima (solo con `--summary`): punteggi, conteggi, data, profilo. |
| `findings.sarif` | SARIF 2.1.0 | Rilievi per gli strumenti che leggono SARIF. |
| `<file>.sig.json` | firma Ed25519 | Firma facoltativa di un report o del manifesto (vedi sotto). |

Schemi dei dati del pacchetto: `catalog-entry.schema.json` (voci del catalogo), `rules.schema.json` (regole con il testo normativo), `advisories.schema.json` (archivio delle vulnerabilità note).

## Rischi e controlli

I rischi (`analysis.risks`) e i controlli comuni con la vista per norma (`analysis.compliance`) sono definiti in `assessment.schema.json` (`$defs/risk`, `$defs/compliance`). Il calcolo è in `metodo.md`. I rischi accettati non esistono: ASCESA valuta, non gestisce (decisione del 2026-11-15).

## Impronte (integrità)

`assessment.json` → `integrity`: SHA-256 del JSON canonico (chiavi ordinate, senza spazi) di snapshot (come raccolto, prima di risposte e oscuramento), catalogo, regole, archivio delle vulnerabilità, controlli, domande e risposte; numero dei file letti con impronta propria. Le impronte dei singoli file letti sono in `snapshot.coverage.searched[].sha256`, con data di modifica e chiavi usate: chi ha accesso agli stessi file può verificare senza rifare la scansione. Il report mostra le impronte nel piè di pagina e l’elenco dei file nel Metodo.

`result.meta`: SHA-256 dello snapshot valutato (risposte applicate), del catalogo e delle regole. Gli identificativi di rilievi e cause usano invece FNV-1a: servono a renderli stabili, non sono un’impronta di sicurezza.

## Firme (facoltative)

`npm run sign -- keygen <nome>` crea una coppia di chiavi Ed25519 (la privata resta a chi firma, mai nel repository). `sign <file> --key <nome>.key.pem` scrive `<file>.sig.json` con impronta SHA-256, chiave pubblica, `key_id` (primi 16 caratteri dell’impronta della chiave pubblica) e firma del messaggio `ascesa-signature-v1\n<nome file>\n<sha256>\n`. `verify <file> --pub <nome>.pub.pem` controlla file e chiave; senza `--pub` controlla solo che il file non sia cambiato.

Per una versione pubblicata: `npm run sign -- manifest` elenca le impronte di catalogo, regole, archivio, controlli, domande e schemi in `MANIFEST.json`; il manifesto firmato accompagna il rilascio e `verify MANIFEST.json` controlla anche ogni file elencato.
