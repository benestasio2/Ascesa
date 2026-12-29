/* The single glossary of the report: one Italian term per concept, used everywhere (texts, evidence, graph).
   Technical identifiers and configuration keys keep their original form. */
import type { Cap, Severity } from '../engine/types.ts';

/* Text in the page: a name read from a file is never markup. */
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/* Products and systems, as their makers write them. */
export const CLIENT_IT: Record<string, string> = { 'claude-code': 'Claude Code', 'claude-desktop': 'Claude Desktop', 'claude-account': 'Account Claude', vscode: 'VS Code', cursor: 'Cursor', cline: 'Cline', windsurf: 'Windsurf', continue: 'Continue', 'gemini-cli': 'Gemini CLI', 'codex-cli': 'Codex CLI', zed: 'Zed', goose: 'Goose', 'lm-studio': 'LM Studio' };
export const OS_IT: Record<string, string> = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };
/* Factors of the likelihood (engine/risk.ts, FACTORS). */
export const FACTOR_IT: Record<string, string> = { 'exposure-direct': 'contenuti non fidati letti direttamente', 'exposure-indirect-1': 'contenuti non fidati attraverso un passaggio',
  'exposure-indirect-2': 'contenuti non fidati attraverso due o più passaggi', 'exposure-cloud': 'accesso dal cloud', 'exposure-latent': 'esposizione latente', 'known-malicious': 'pacchetto malevolo noto',
  'approval-no': 'azioni senza conferma', 'approval-partial': 'alcune azioni non chiedono conferma', 'approval-filtered': 'le azioni le controlla un modello, che chiede a te solo per alcune',
  'approval-unverified': 'conferma delle azioni non letta nella configurazione', 'approval-yes': 'conferma di ogni azione', 'sandbox-confined': 'i comandi restano nella cartella di lavoro, senza rete',
  'no-network-sandbox': 'invio all’esterno senza sandbox di rete', 'auto-mcp': 'strumenti MCP approvati automaticamente',
  supply: 'pacchetti senza versione fissata o con vulnerabilità note' };

export const CAP: Record<Cap, string> = {
  U: 'contenuti non fidati', P: 'dati privati', E: 'invio all’esterno', W: 'scrittura in spazi condivisi', A: 'azioni irreversibili',
};
/* Severity scale (D-2): low and review are shown as Info. */
export const SEV_LABEL: Record<Severity, string> = { critical: 'Critica', high: 'Alta', medium: 'Media', low: 'Info', review: 'Info' };
export const SEV_PLURAL: Record<Severity, [string, string]> = {
  critical: ['critica', 'critiche'], high: ['alta', 'alte'], medium: ['media', 'medie'], low: ['info', 'info'], review: ['info', 'info'],
};
export const LEVEL: Record<Severity, string> = { critical: 'Critico', high: 'Alto', medium: 'Medio', low: 'Info', review: 'Info' };

export const GLOSSARY: [string, string][] = [
  ['Piattaforma', 'Il software o l’account che esegue gli agenti e ne possiede strumenti e permessi: Claude Code, Claude Desktop, VS Code, l’account Claude nel cloud.'],
  ['Agente', 'Un’entità con istruzioni proprie che lavora attraverso una piattaforma: sotto-agenti, skill, routine, ruoli definiti nelle istruzioni.'],
  ['Componente', 'Piattaforma o agente, quando la regola vale per entrambi.'],
  ['Contenuti non fidati', 'Testi che altri possono scrivere: pagine web, email, file e documenti condivisi, messaggi, issue, risultati di ricerca.'],
  ['Dati privati', 'File, posta, documenti e altri dati dell’utente o di terzi che uno strumento può leggere.'],
  ['Invio all’esterno', 'La possibilità di far uscire dati dal computer: richieste web, invio di email, pubblicazione, scrittura su un servizio remoto.'],
  ['Scrittura in spazi condivisi', 'Scrivere in uno spazio letto anche da altri componenti.'],
  ['Azioni irreversibili', 'Cancellare, sovrascrivere, unire, pubblicare.'],
  ['Spazio', 'Una cartella, un repository o un database che i componenti leggono o scrivono.'],
  ['Trifecta', 'Contenuti non fidati, dati privati e invio all’esterno sullo stesso componente: basta un contenuto manipolato per far uscire i dati.'],
  ['Rilievo', 'Un problema trovato da una regola, con il percorso, le evidenze e il rimedio.'],
  ['Rilevato', 'Letto nella configurazione del computer.'],
  ['Dedotto', 'Ricavato dal catalogo, non dalla configurazione (per esempio gli strumenti integrati di una piattaforma).'],
  ['Solo traccia', 'Un file mostra che c’è stato in passato, non che esiste ora.'],
  ['Configurato, non attivo', 'Presente nei file ma spento o non approvato.'],
  ['Conosciuto', 'Dichiarato da te nel questionario. Affianca le evidenze, non le sostituisce.'],
];

/* The kinds of risk in two or three words: the same in the page and in the text for an assistant. */
export const RISK_KIND: Record<string, string> = { leak: 'Uscita di dati', integrity: 'Azioni irreversibili', instructions: 'Istruzioni alterabili', cloud: 'Cartella aperta al cloud', credential: 'Credenziali esposte',
  supply: 'Componenti di terzi', accountability: 'Azioni non attribuibili', unknown: 'Strumento sconosciuto', governance: 'Elementi senza responsabile', weakness: 'Impostazioni non sicure' };

/* The rows of the plan that point to a cause: the action (or what is left to decide, when the remedy is already in place)
   and what the simulation says of its remedies. what: the components to look into, when the action is to find out what
   they do. The same words in the page and in the text for an assistant. */
export const causeAction = (fix: string, names: string, remedy?: string, what: string[] = []) => `${remedy === 'applied' ? 'Decidi se accettare il rischio che resta: il rimedio c’è già' : `${fix}${what.length ? `: ${few(what)}` : ''}`}${names ? ` (${names})` : ''}`;
export const few = (xs: string[], n = 3) => (xs.length > n ? `${xs.slice(0, n).join(', ')} e altri ${xs.length - n}` : xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);
/* Why a row of the plan does not count in the level. */
export const notCounted = (cs: { experimental?: boolean; worst_case?: boolean }[]) => cs.length && cs.every(c => c.worst_case) ? 'Rischio solo possibile, di un componente sconosciuto: non conta nel livello'
  : cs.length && cs.every(c => c.experimental) ? 'Viene da una regola sperimentale: non conta nel livello' : 'Riguarda solo rischi possibili: non cambia il livello';
export const REMEDY_SAYS: Record<string, string> = { closes: 'la chiudono i rimedi indicati, applicati tutti', partial: 'i rimedi indicati la riducono, non la chiudono', none: 'i rimedi indicati non bastano da soli',
  manual: 'se i rimedi indicati la chiudono lo dice la prossima scansione', applied: 'il rimedio c’è già e la gravità ne tiene conto' };

/* The same for the first actions of the summary, where no cause has been named yet. */
export const REMEDY_START: Record<string, string> = { closes: 'I rimedi indicati bastano, se applicati tutti', partial: 'I rimedi indicati riducono il rischio, non lo tolgono', none: 'I rimedi indicati da soli non bastano',
  manual: 'Se basta lo dice la prossima scansione', applied: 'Il rimedio c’è già' };

/* The order of the remediation plan in words, the same in the page and in the document for an assistant: the actions to
   begin with (keys), when they change something; the others by severity; the ones that do not count in the level. Empty
   when there is nothing to order. */
export function planOrder(rows: { key: string; counts: boolean; remedy?: string }[], keys: string[] = []): string {
  const first = rows.filter(r => keys.includes(r.key)), main = rows.filter(r => r.counts).length;
  if (rows.length <= first.length) return '';
  const begin = !first.some(r => r.counts && r.remedy !== 'applied' && r.remedy !== 'none') ? '' : first.length === 1 ? 'quella che abbassa di più il rischio' : `le ${first.length === 2 ? 'due' : 'tre'} che insieme abbassano di più il rischio`;
  const rest = main <= (begin ? first.length : 1) ? '' : begin ? 'le altre, dalla causa più grave alla meno grave' : 'dalla causa più grave alla meno grave';
  return [begin, rest, main && main < rows.length ? 'in fondo quelle che non contano nel livello' : ''].filter(Boolean).join('; ');
}

/* Severity scale (A2): criteria and an example for each level. */
export const SCALE: [string, string, string][] = [
  ['Critica', 'Basta un contenuto manipolato per far uscire i dati privati: contenuti non fidati, dati privati e invio all’esterno sullo stesso componente o lungo lo stesso percorso.', 'Una piattaforma legge pagine web, vede i file del progetto e può fare richieste di rete.'],
  ['Alta', 'Un contenuto manipolato può causare un danno duraturo o irreversibile, senza però un’uscita diretta dei dati.', 'Istruzioni di un agente modificabili da un componente esposto; azioni irreversibili senza conferma.'],
  ['Media', 'Un controllo manca o è più largo del necessario: da solo non basta a un attacco, ma lo rende più facile o più difficile da scoprire.', 'Sandbox scritta ma spenta; una cartella aperta a sessioni cloud.'],
  ['Info', 'Da rivedere: manca un’informazione per giudicare.', 'Uno strumento che non è nel catalogo.'],
];

/* Areas the collector could not cover, in plain Italian; unknown areas are shown as written. */
export const NOT_COVERED_IT: Record<string, string> = {
  'Cloud routines and SaaS agents': 'Routine cloud e agenti online (visti solo dagli accessi alle cartelle)',
  'Instruction files in subfolders': 'File di istruzioni nelle sottocartelle dei progetti: le piattaforme li leggono solo quando lavorano lì',
  'Runtime behaviour': 'Cosa fanno davvero gli agenti mentre lavorano',
  'Effective permissions of credentials': 'Permessi effettivi di token e account (cosa raggiungono, cosa possono fare): non sono scritti nei file',
  'VS Code project folders': 'Cartelle di progetto aperte in VS Code e i loro server MCP',
  Continue: 'Continue (installato, configurazione non letta)',
  'Claude Code plugins': 'Plugin di Claude Code',
  'Claude Desktop extensions': 'Estensioni di Claude Desktop',
  'Connectors of the Claude Desktop account': 'Connettori dell’account di Claude Desktop (Gmail, Drive…)',
  'Connectors of web accounts': 'Connettori degli account web',
  'Tool approvals given in the apps': 'Approvazioni date dalle finestre di Claude Desktop o claude.ai agli strumenti di server e connettori («consenti sempre», «chiedi sempre»): le tiene l’app o l’account, non i file. Per questo ASCESA non vede se un connettore chiede conferma prima di ogni invio, e per quei connettori il piano può proporre solo di scollegarli',
  'Agents running in the Claude account': 'Strumenti e permessi degli agenti che girano nell’account Claude (routine, skill)',
  'Folders around the projects': 'Credenziali in sottocartelle profonde: nelle cartelle raggiunte dagli agenti si guarda un solo livello, e solo nomi e date dei file; le cartelle di altri computer in rete non si aprono',
};

/* Coverage notes written by the collector, in Italian; names and keys stay as they are. */
export const DETAILS: [RegExp, string][] = [
  [/^project folder listed by Claude Code no longer exists$/, 'cartella di progetto elencata da Claude Code ma non più esistente'],
  [/^server "(.+)" configured but not approved$/, 'server "$1" configurato ma non approvato'],
  [/^extension (.+) installed but disabled$/, 'estensione $1 installata ma disattivata'],
  [/^agent extensions: (.*)$/, 'estensioni con agenti: $1'],
  [/^client found, not read in this version$/, 'piattaforma trovata, non letta in questa versione'],
  [/^agents in instructions: (\d+) recognised, (\d+) possible \(generic signals; folders searched: (\d+) and their subfolders\)$/, 'agenti nelle istruzioni: $1 riconosciuti, $2 possibili (segnali generici; cartelle esaminate: $3 e sottocartelle)'],
  [/^marketplace catalogues only: no plugin enabled$/, 'solo cataloghi di marketplace: nessun plugin attivo'],
  [/^plugin (.+) enabled but not found on disk$/, 'plugin $1 attivo ma non trovato sul disco'],
  [/^plugin (.+)$/, 'plugin $1: letto'],
  [/^server "(.+)" turned off in the settings: not counted$/, 'server "$1" spento nelle impostazioni: non conta'],
  [/^(\d+) account connectors turned off in the settings: not counted$/, '$1 connettori dell’account spenti nelle impostazioni: non contano'],
  [/^(\d+) deny or ask rules hold in this project only: not counted for the whole platform$/, '$1 regole deny o ask valgono solo in questo progetto: non contano per tutta la piattaforma'],
  [/^(\d+) session transcripts: counted, never opened$/, '$1 trascrizioni di sessioni: contate, mai aperte'],
  [/^permissions\.defaultMode = "(.+)" has no effect in a project file: not counted$/, 'permissions.defaultMode = "$1" in un file di progetto non ha effetto: non conta'],
  [/^old path of the managed settings: Claude Code no longer reads it$/, 'vecchio percorso delle impostazioni gestite: Claude Code non lo legge più'],
  [/^folder synced by a cloud drive app$/, 'cartella sincronizzata da un’app di cloud'],
  [/^network folder, not looked into$/, 'cartella di rete, non guardata'],
  [/^(\d+) private key\(s\)$/, 'chiavi private: $1'],
  [/^not read by the app: it uses (.+)$/, 'non letto dall’app: usa $1'],
  [/^list of the folders opened in VS Code not found: .*$/, 'elenco delle cartelle aperte in VS Code non trovato: i server in .vscode/mcp.json si vedono solo nelle cartelle di progetto delle altre piattaforme'],
  [/^chat\.defaultConfiguration approvals = "(.+)" is not assessed in this version$/, 'chat.defaultConfiguration con approvals = "$1": non valutato in questa versione'],
  [/^approval_policy = "untrusted" is no longer accepted by Codex .*$/, 'approval_policy = "untrusted" non è più accettato da Codex (ritirato con la 0.149): Codex non parte, la conferma non è valutata'],
  [/^(\d+) profiles can change approval and sandbox when chosen: the top level is assessed$/, '$1 profili possono cambiare conferma e sandbox quando li scegli: valutate le impostazioni generali'],
  [/^version$/, 'versione'],
  [/^Claude account used by (.+)$/, 'Account Claude usato da $1'],
];
export const detailIt = (s: string) => { for (const [re, to] of DETAILS) if (re.test(s)) return s.replace(re, to); return s; };

export const GRANTEE_IT: Record<string, [string, string]> = { 'remote-session': ['sessione remota', 'sessioni remote'], routine: ['routine cloud', 'routine cloud'], extension: ['estensione', 'estensioni'], other: ['altri scrittori', 'altri scrittori'] };
/* The comparison with the previous scan also moves when ASCESA itself changes (new rules, new catalog entries). */
/* OWASP Top 10 for Agentic Applications: identifier, title and a description of our own (never the text of OWASP). */
export const OWASP_ASI: Record<string, [string, string]> = {
  ASI01: ['Agent Goal Hijack', 'Contenuti esterni deviano l’agente dal suo compito.'],
  ASI02: ['Tool Misuse and Exploitation', 'Strumenti legittimi usati in modo dannoso o oltre lo scopo.'],
  ASI03: ['Identity and Privilege Abuse', 'Credenziali, identità e permessi più ampi del necessario o riusati.'],
  ASI04: ['Agentic Supply Chain Vulnerabilities', 'Server, pacchetti e skill di terzi non verificati o vulnerabili.'],
  ASI05: ['Unexpected Code Execution', 'L’agente esegue codice o comandi che non dovrebbe.'],
  ASI06: ['Memory and Context Poisoning', 'Memoria, istruzioni o contesto alterati che influenzano le esecuzioni future.'],
  ASI07: ['Insecure Inter-Agent Communication', 'Agenti che si passano dati o istruzioni senza controlli.'],
  ASI08: ['Cascading Failures', 'Un errore in un agente si propaga agli altri.'],
  ASI09: ['Human-Agent Trust Exploitation', 'La fiducia dell’utente nell’agente sfruttata per far approvare azioni dannose.'],
  ASI10: ['Rogue Agents', 'Agenti che agiscono fuori dal controllo previsto.'],
};

/* OWASP Agentic categories no rule covers: why, in our words. */
export const OWASP_UNCOVERED: Record<string, string> = {
  ASI10: 'Riguarda un agente che a runtime agisce fuori dal controllo previsto: ASCESA legge solo la configurazione e non osserva il comportamento.',
};

export const TOOL_NOTE: Record<string, string> = { same: '',
  changed: ' Attenzione: tra le due scansioni ASCESA è stato aggiornato (motore, regole o catalogo); una parte delle differenze può venire dall’aggiornamento e non da cambiamenti della configurazione.',
  unknown: ' Attenzione: la scansione precedente non registra la versione di ASCESA; se nel frattempo è stato aggiornato, una parte delle differenze può venire dall’aggiornamento e non dalla configurazione.' };
/* "A uses the tools of X", "B uses the tools of X"... become one line per platform. */
const INHERIT = /^(.+) usa gli strumenti di (.+): la sua definizione non li limita\.$/;
export const groupNotes = (notes: string[]) => {
  const by = new Map<string, string[]>();
  for (const n of notes) { const m = INHERIT.exec(n); if (m) by.set(m[2], [...(by.get(m[2]) ?? []), m[1]]); }
  const grouped = [...by].map(([p, as]) => as.length === 1 ? `${as[0]} usa gli strumenti di ${p}: la sua definizione non li limita.`
    : `${as.slice(0, -1).join(', ')} e ${as[as.length - 1]} usano gli strumenti di ${p}: le loro definizioni non li limitano.`);
  return [...grouped, ...notes.filter(n => !INHERIT.test(n))];
};
/* A grantee in plain words: "6 sessioni remote" instead of six ids; declared writers by kind. */
export const granteesIt = (gs: { kind: string; ref: string }[]) => {
  const by = new Map<string, number>();
  gs.forEach(g => by.set(g.kind, (by.get(g.kind) ?? 0) + 1));
  return [...by].map(([k, n]) => k === 'other' ? 'altri scrittori dichiarati nel questionario' : `${n} ${(GRANTEE_IT[k] ?? [k, k])[n === 1 ? 0 : 1]}`).join(', ');
};

/* Italian helpers for generated texts (1.10). */
/* "a" before a name, "ad" before a word starting with a: "ad Assistente vendite", "a Claude Code". */
export const prepA = (s: string) => (/^[aA]/.test(s) ? 'ad ' : 'a ') + s;
/* Date of a scan: "del 13 novembre 2026", "dell’8 novembre 2026", "dell’11 novembre 2026", "del 1° novembre 2026". */
export const dateOf = (d: Date) => {
  const day = d.getUTCDate(), rest = d.toLocaleDateString('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return `${day === 8 || day === 11 ? 'dell’' : 'del '}${day === 1 ? '1°' : day} ${rest}`;
};
/* What kind of space a store is, as a noun with its article. */
export const STORE_IT: Record<string, [string, string]> = {
  folder: ['cartella', 'la cartella'], 'git-repo': ['repository', 'il repository'], database: ['database', 'il database'], mailbox: ['casella di posta', 'la casella di posta'],
  'cloud-drive': ['spazio cloud', 'lo spazio cloud'], web: ['sito', 'il sito'], other: ['spazio', 'lo spazio'],
};
/* The kind of untrusted content a tool brings in, from its name: only what the component really reads (1.9). */
export const inputKind = (tool: string) => /web|fetch|search|browser|http/i.test(tool) ? 'una pagina web'
  : /mail/i.test(tool) ? 'un’email' : /slack|teams|chat|message|discord/i.test(tool) ? 'un messaggio'
  : /github|gitlab|issue|jira|linear/i.test(tool) ? 'una issue o una pull request' : /drive|doc|file|notion|confluence/i.test(tool) ? 'un documento condiviso'
  : /shell|bash|powershell|command/i.test(tool) ? 'l’output di un comando' : 'un contenuto esterno';
