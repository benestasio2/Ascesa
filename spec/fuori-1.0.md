# Fuori dalla 1.0

Ciò che non c’è nella 1.0, con il motivo. Un punto esce da questo elenco solo con una decisione scritta nel changelog.

| Cosa | Motivo |
|---|---|
| Gestione del rischio: trattamento, responsabile del rischio, scadenze, rischio residuo, accettato, trasferito o evitato | ASCESA è una fotografia: valuta e confronta tra scansioni. Il rischio lo gestisce chi usa lo strumento (decisione del 2026-11-15). |
| Comportamento degli agenti durante l’uso (red teaming, osservazione dal vivo) | Lo strumento legge solo la configurazione; osservare l’esecuzione richiede altri mezzi e un consenso diverso. |
| Avvio di client o server MCP per elencarne gli strumenti | Sola lettura per principio. Una modalità più invasiva potrà arrivare solo come scelta esplicita dell’utente. |
| Agenti scritti in codice dall’utente (LangGraph, CrewAI e simili), piattaforme SaaS oltre ai connettori, IAM cloud | Fuori perimetro: un formato di configurazione per ciascuno, non standard. |
| Raccolta dal cloud (routine, permessi di Drive, collaboratori GitHub) | Richiede rete e consenso esplicito: sarà un plugin facoltativo. Oggi entra solo per dichiarazione. |
| Funzioni per organizzazioni: più postazioni, console centrale, API | Il pubblico della 1.0 è chi valuta il proprio ambiente. L’aggregazione di sintesi anonime (`aggregate`) copre il confronto tra più assessment. |
| Maturità osservata per dominio | Serve una griglia scritta che dica quali controlli valgono quale livello; finché non c’è, la sezione non compare. |
| Pareri sulle norme, conformità certificata | Indicatori, non pareri: il testo delle norme non si riproduce e le schede di revisione da auditor o legali non sono ancora compilate. |
| Uso effettivo contro capacità (un arco «usato» quando le istruzioni lo prevedono) | Leggere le istruzioni per dedurre l’uso è euristico; la 1.0 considera utilizzabile tutto ciò che è configurato e lo dichiara. |
| Validazione statistica di pesi del rischio e indice di conoscenza | Richiede lo studio pilota (`docs/pilota/`); i pesi sono scelte dichiarate. |
| Report in inglese | Rimandato dopo la 1.0 (decisione del 2026-11-18). Schemi, chiavi dei dati, testi base delle regole e README sono già in inglese; una bozza del motore di traduzione è conservata a parte. |
| macOS e Linux verificati su macchine reali | I percorsi ci sono, ma i test sono su Windows e su dati fittizi. |
